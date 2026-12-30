(function () {
    'use strict';

    // Jinja provides the first snapshot; every write is confirmed by Flask.
    let snapshot = JSON.parse(document.getElementById('sm-bootstrap').textContent);
    let queue = Promise.resolve();
    const copy = value => JSON.parse(JSON.stringify(value));
    const routes = { 'index.html': '/', 'courses.html': '/courses', 'assignments.html': '/assignments', 'planner.html': '/planner', 'performance.html': '/performance', 'ai-assistant.html': '/ai-assistant' };

    class APIError extends Error {
        constructor(message, fields = {}, status = 0) {
            super(message);
            this.fields = fields;
            this.status = status;
        }
    }

    function accept(next) {
        if (!next || !next.data || next.revision < snapshot.revision) return;
        snapshot = next;
        window.dispatchEvent(new CustomEvent('sm:change'));
    }

    async function request(url, method = 'GET', body, revision = false, timeout = 30000) {
        const abort = new AbortController();
        const timer = setTimeout(() => abort.abort(), timeout);
        const headers = { 'Accept': 'application/json' };
        if (method !== 'GET') {
            headers['Content-Type'] = 'application/json';
            headers['X-CSRF-Token'] = snapshot.csrf;
            if (revision) headers['If-Match'] = String(snapshot.revision);
        }
        try {
            const response = await fetch(url, { method, headers, credentials: 'same-origin', signal: abort.signal, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
            let result;
            try { result = await response.json(); }
            catch (error) { throw new APIError('The server returned an unreadable response. Please try again.', {}, response.status); }
            if (!response.ok) {
                if (result.state) accept(result.state);
                throw new APIError(result.message || 'The change could not be saved.', result.fields || {}, response.status);
            }
            return result;
        } catch (error) {
            if (error instanceof APIError) throw error;
            throw new APIError(error.name === 'AbortError' ? 'The server took too long to respond. Please try again.' : 'The server is not reachable. Keep StudyMate running and try again.');
        } finally {
            clearTimeout(timer);
        }
    }

    function mutate(url, method, body) {
        const operation = queue.catch(() => {}).then(async () => {
            const next = await request(url, method, body, true);
            accept(next);
            return next.record || null;
        });
        queue = operation;
        return operation;
    }

    function getAll(collection) { return copy(snapshot.data[collection] || []); }
    function dateKey(value) {
        const date = value instanceof Date ? value : new Date(value);
        return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
    }
    function relativeDate(days) {
        const date = new Date(); date.setDate(date.getDate() + days); return dateKey(date);
    }
    const preferences = () => getAll('settings')[0];

    window.SMStore = {
        getAll,
        getById: (collection, id) => getAll(collection).find(record => record.id === id),
        add: (collection, values) => mutate('/api/' + collection, 'POST', values),
        update: (collection, id, values) => mutate('/api/' + collection + '/' + encodeURIComponent(id), 'PATCH', values),
        remove: (collection, id) => mutate('/api/' + collection + '/' + encodeURIComponent(id), 'DELETE', {}),
        preferences,
        setPreferences: values => mutate('/api/settings/' + encodeURIComponent(preferences().id), 'PATCH', values),
        reset: () => mutate('/api/reset', 'POST', { confirm: true }),
        importJSON: source => mutate('/api/import', 'POST', { data: JSON.parse(source), confirm: true }),
        exportJSON: () => JSON.stringify(snapshot.data, null, 2),
        exportURL: '/api/export',
        refresh: async () => { await queue.catch(() => {}); accept(await request('/api/state')); },
        askAI: async payload => {
            await queue.catch(() => {});
            const result = await request('/api/ai', 'POST', payload, false, 120000);
            accept(result.state);
            return result.answer;
        },
        aiStatus: () => copy(snapshot.ai),
        summary: () => copy(snapshot.summary),
        colors: copy(snapshot.colors),
        grades: copy(snapshot.grades),
        percentage: result => result.obtained / result.total * 100,
        grade: percentage => snapshot.grades.find(item => percentage >= item.min).grade,
        average: results => results.length ? results.reduce((sum, result) => sum + result.obtained / result.total * 100, 0) / results.length : null,
        generateId: () => crypto.randomUUID(),
        dateKey, relativeDate,
        isPersistent: () => true,
        navigationURL: href => routes[href] || href,
    };
    const theme = preferences().theme;
    document.documentElement.dataset.theme = theme === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : theme;
}());
