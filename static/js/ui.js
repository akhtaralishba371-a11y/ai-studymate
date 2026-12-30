(function () {
    'use strict';

    const S = window.SMStore;
    const paths = {
        brand: '<g transform="scale(.6)"><path d="M27 5H16C9.373 5 4 10.373 4 17V23H14V17A2 2 0 0 1 16 15H27Z" fill="currentColor" stroke="none"/><path d="M13 35H24C30.627 35 36 29.627 36 23V17H26V23A2 2 0 0 1 24 25H13Z" fill="currentColor" stroke="none"/><circle cx="33" cy="8" r="3.5" fill="#D4FF3A" stroke="currentColor" stroke-width=".8"/></g>',
        dashboard: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
        courses: '<path d="M4 4h6a3 3 0 0 1 3 3v14a4 4 0 0 0-4-3H4zM13 7a3 3 0 0 1 3-3h5v14h-4a4 4 0 0 0-4 3"/>',
        assignments: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2M9 10h6M9 14h6M9 18h3"/>',
        planner: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18M7 15h2m4 0h2m-8 3h2"/>',
        performance: '<path d="M4 3v17h17M8 15l4-5 4 2 5-7"/>',
        ai: '<path d="m12 3 2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4zM20 2v4m-2-2h4"/>',
        plus: '<path d="M12 5v14M5 12h14"/>',
        chevron: '<path d="m9 5 7 7-7 7"/>',
        left: '<path d="m15 5-7 7 7 7"/>',
        clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
        check: '<path d="m5 12 4 4L19 6"/>',
        close: '<path d="m6 6 12 12M18 6 6 18"/>',
        search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
        edit: '<path d="m16 3 5 5-12 12-6 1 1-6zM13 6l5 5"/>',
        trash: '<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
        sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
        moon: '<path d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10z"/>',
        settings: '<path d="m9 3-1 3-3 1v3l-2 2 2 2v3l3 1 1 3h6l1-3 3-1v-3l2-2-2-2V7l-3-1-1-3z"/><circle cx="12" cy="12" r="3"/>',
        list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
        board: '<rect x="3" y="4" width="7" height="16" rx="1"/><rect x="14" y="4" width="7" height="10" rx="1"/>',
        download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
        upload: '<path d="M12 15V3m-5 5 5-5 5 5M4 16v5h16v-5"/>',
        reset: '<path d="M3 11a9 9 0 1 1 2 7M3 4v7h7"/>',
        send: '<path d="M12 20V4m-6 6 6-6 6 6"/>',
        sidebar: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>',
        info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.01"/>',
        spark: '<path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z"/>'
    };
    const icon = (name, extra = '') => '<svg class="sm-icon ' + extra + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (paths[name] || paths.info) + '</svg>';
    const escape = value => String(value == null ? '' : value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
    const date = (value, options = { weekday: 'short', day: 'numeric', month: 'short' }) => new Intl.DateTimeFormat('en-GB', options).format(new Date(value + (String(value).length === 10 ? 'T12:00:00' : '')));
    const course = id => S.getById('courses', id) || { title: 'Unassigned', code: '', color: S.colors[0] };
    const courseLabel = id => { const c = course(id); return '<span class="sm-course-tag"><span class="sm-course-dot" style="--course-color:' + c.color + '"></span>' + escape(c.title) + '</span>'; };
    const badge = (text, tone = '') => '<span class="sm-badge ' + (tone ? 'sm-badge-' + tone : '') + '">' + escape(text) + '</span>';
    const overdue = item => item.status !== 'Completed' && item.due < S.dateKey(new Date());
    const empty = (kind, title, copy, action = '') => '<div class="sm-empty"><img src="/static/assets/images/empty-' + kind + '.svg" width="120" height="96" alt=""><h3>' + escape(title) + '</h3><p>' + escape(copy) + '</p>' + action + '</div>';

    function toast(message, error = false) {
        const el = document.createElement('div');
        el.className = 'sm-toast' + (error ? ' sm-toast-error' : '');
        el.innerHTML = icon(error ? 'info' : 'check') + '<span>' + escape(message) + '</span>';
        document.getElementById('sm-toasts').append(el);
        setTimeout(() => el.remove(), 4800);
    }

    let modalBusy = false;
    let previousFocus;
    let afterSave;
    const dialog = document.getElementById('sm-modal');
    function closeModal() { if (modalBusy) return; dialog.close(); if (previousFocus && previousFocus.isConnected) previousFocus.focus(); }
    function modal(title, content, onSubmit, options = {}) {
        previousFocus = document.activeElement;
        afterSave = options.afterSave;
        dialog.innerHTML = '<form id="sm-modal-form" novalidate><div class="sm-modal-head"><div><span class="sm-eyebrow">YOUR WORKSPACE</span><h2 id="sm-modal-title">' + escape(title) + '</h2></div><button class="sm-icon-button" type="button" data-close aria-label="Close dialog">' + icon('close') + '</button></div><div class="sm-modal-body">' + content + '<p class="sm-field-error" id="sm-form-error" role="alert"></p></div><div class="sm-modal-foot">' + (options.delete ? '<button type="button" class="sm-button sm-button-danger" id="sm-delete">' + icon('trash') + 'Delete</button>' : '') + '<span class="sm-spacer"></span><button type="button" class="sm-button sm-button-quiet" data-close>Cancel</button><button type="submit" class="sm-button sm-button-primary">' + (options.submit || 'Save changes') + icon('check') + '</button></div></form>';
        dialog.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', closeModal));
        if (options.delete) dialog.querySelector('#sm-delete').addEventListener('click', options.delete);
        dialog.querySelector('form').addEventListener('submit', async event => {
            event.preventDefault();
            if (modalBusy) return;
            const form = event.currentTarget;
            form.querySelectorAll('.sm-field-error').forEach(element => { element.textContent = ''; });
            form.querySelectorAll('[aria-invalid]').forEach(element => element.removeAttribute('aria-invalid'));
            const values = Object.fromEntries(new FormData(form));
            const controls = [...form.querySelectorAll('button, input, select, textarea')];
            modalBusy = true;
            controls.forEach(element => { element.disabled = true; });
            let errors = {}, message = '';
            try { errors = await onSubmit(values) || {}; }
            catch (error) { errors = error.fields || {}; message = error.message || 'The change could not be saved.'; }
            finally { modalBusy = false; controls.forEach(element => { element.disabled = false; }); }
            if (!form.isConnected) return;
            const fields = Object.keys(errors);
            if (fields.length || message) {
                fields.forEach(name => {
                    const error = form.querySelector('[data-error="' + name + '"]');
                    const input = form.querySelector('[name="' + name + '"]');
                    if (error) error.textContent = errors[name];
                    if (input) input.setAttribute('aria-invalid', 'true');
                });
                if (message) form.querySelector('#sm-form-error').textContent = message;
                const first = form.querySelector('[aria-invalid]');
                if (first) first.focus();
            } else {
                closeModal();
                if (afterSave) afterSave();
            }
        });
        if (!dialog.open) dialog.showModal();
        const first = dialog.querySelector('input:not([type=radio]), textarea, select') || dialog.querySelector('button');
        if (first) first.focus();
    }
    dialog.addEventListener('click', event => { if (event.target === dialog) closeModal(); });
    dialog.addEventListener('cancel', event => { event.preventDefault(); closeModal(); });
    dialog.addEventListener('keydown', event => {
        if (event.key !== 'Tab') return;
        const focusable = [...dialog.querySelectorAll('button, input, textarea, select, a[href]')].filter(el => !el.disabled && el.offsetParent !== null);
        if (!focusable.length) { event.preventDefault(); return; }
        const first = focusable[0], last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    });

    function field(name, label, value = '', type = 'text', extra = '') {
        const id = 'sm-field-' + name;
        return '<div class="sm-field"><label for="' + id + '">' + label + '</label>' + (type === 'textarea' ? '<textarea id="' + id + '" name="' + name + '" rows="3" maxlength="2000" ' + extra + '>' + escape(value) + '</textarea>' : '<input id="' + id + '" name="' + name + '" type="' + type + '" value="' + escape(value) + '" ' + extra + '>') + '<span class="sm-field-error" id="sm-error-' + name + '" data-error="' + name + '" aria-live="polite"></span></div>';
    }
    function select(name, label, options, selected = '') {
        return '<div class="sm-field"><label for="sm-field-' + name + '">' + label + '</label><select name="' + name + '" id="sm-field-' + name + '" aria-describedby="sm-error-' + name + '">' + options.map(option => '<option value="' + escape(option.value) + '"' + (String(option.value) === String(selected) ? ' selected' : '') + '>' + escape(option.label) + '</option>').join('') + '</select><span class="sm-field-error" id="sm-error-' + name + '" data-error="' + name + '" aria-live="polite"></span></div>';
    }
    const choices = values => values.map(value => ({ value, label: value }));
    const courseOptions = () => [{ value: '', label: 'Choose a course' }, ...S.getAll('courses').map(c => ({ value: c.id, label: c.title }))];
    async function saveRecord(collection, record, values, label) {
        if (record.id) await S.update(collection, record.id, values); else await S.add(collection, values);
        toast(label + (record.id ? ' updated.' : ' added.'));
    }
    function confirmDelete(collection, record, label) {
        const count = collection === 'courses' ? S.getAll('assignments').filter(a => a.courseId === record.id).length : 0;
        modal('Delete ' + label.toLowerCase() + '?', '<p class="sm-confirm-copy">' + escape(record.title || record.assessment || record.topic || 'This session') + ' will be permanently removed.' + (collection === 'courses' ? ' All linked study sessions, results, and ' + count + ' assignments will also be removed.' : '') + '</p>', async () => { await S.remove(collection, record.id); toast(label + ' deleted.'); }, { submit: 'Delete ' + label.toLowerCase() });
    }

    function editCourse(record = {}) {
        modal(record.id ? 'Edit course' : 'A new area of study.', field('title', 'Course title *', record.title, 'text', 'maxlength="100" required aria-describedby="sm-error-title"') + '<div class="sm-form-grid">' + field('code', 'Course code', record.code, 'text', 'maxlength="24"') + field('instructor', 'Instructor', record.instructor, 'text', 'maxlength="100"') + '</div><fieldset class="sm-swatch-field"><legend>Colour tag</legend><div class="sm-swatches">' + S.colors.map((color, i) => '<label class="sm-swatch" style="--course-color:' + color + '"><input type="radio" name="color" value="' + color + '" aria-label="' + ['Sage', 'Lilac', 'Terracotta', 'Blue', 'Ochre', 'Rose'][i] + '"' + ((record.color || S.colors[0]) === color ? ' checked' : '') + '><span>' + icon('check') + '</span></label>').join('') + '</div></fieldset>' + field('notes', 'Notes', record.notes, 'textarea'), async values => {
            if (!values.title.trim()) return { title: 'Give your course a title.' };
            await saveRecord('courses', record, { ...values, title: values.title.trim() }, 'Course');
        }, { submit: record.id ? 'Save course' : 'Add course', delete: record.id ? () => confirmDelete('courses', record, 'Course') : null });
    }
    function needsCourse() {
        if (S.getAll('courses').length) return false;
        toast('Add your first course to get started.'); editCourse(); return true;
    }
    function editAssignment(record = {}) {
        if (needsCourse()) return;
        modal(record.id ? 'Edit assignment' : 'Make room for what’s due.', field('title', 'Assignment title *', record.title, 'text', 'required maxlength="160" aria-describedby="sm-error-title"') + select('courseId', 'Course *', courseOptions(), record.courseId) + '<div class="sm-form-grid">' + field('due', 'Due date *', record.due || S.relativeDate(1), 'date', 'required aria-describedby="sm-error-due"') + select('priority', 'Priority', choices(['Low', 'Medium', 'High']), record.priority || 'Medium') + '</div>' + select('status', 'Status', choices(['Pending', 'Completed']), record.status || 'Pending') + field('notes', 'Notes', record.notes, 'textarea') + '<p class="sm-hint" id="sm-date-warning"></p>', async values => {
            const errors = {};
            if (!values.title.trim()) errors.title = 'Give your assignment a title.';
            if (!S.getById('courses', values.courseId)) errors.courseId = 'Choose a course.';
            if (!values.due) errors.due = 'Choose a due date.';
            if (Object.keys(errors).length) return errors;
            await saveRecord('assignments', record, { ...values, title: values.title.trim() }, 'Assignment');
            if (values.due < S.dateKey(new Date())) toast('Saved with a past due date. It will be marked overdue.');
        }, { submit: record.id ? 'Save assignment' : 'Add assignment', delete: record.id ? () => confirmDelete('assignments', record, 'Assignment') : null });
        const due = dialog.querySelector('[name=due]');
        const warn = () => { dialog.querySelector('#sm-date-warning').textContent = due.value < S.dateKey(new Date()) ? 'This date is in the past. You can still save this assignment.' : ''; };
        due.addEventListener('change', warn); warn();
    }
    function editSession(record = {}) {
        if (needsCourse()) return;
        modal(record.id ? 'Edit study session' : 'A little time to focus.', select('courseId', 'Course *', courseOptions(), record.courseId) + '<div class="sm-form-grid">' + field('date', 'Date *', record.date || S.dateKey(new Date()), 'date', 'required') + field('start', 'Start time *', record.start || '09:00', 'time', 'required') + '</div>' + field('duration', 'Duration in minutes (15–480)', record.duration || 60, 'number', 'min="15" max="480" step="15" required') + '<input class="sm-range" type="range" aria-label="Session duration" min="15" max="480" step="15" value="' + (record.duration || 60) + '">' + field('topic', 'What will you work on?', record.topic, 'text', 'maxlength="160"'), async values => {
            const errors = {};
            if (!S.getById('courses', values.courseId)) errors.courseId = 'Choose a course.';
            if (!values.date) errors.date = 'Choose a date.';
            if (!values.start) errors.start = 'Choose a start time.';
            const duration = Number(values.duration);
            if (!duration || duration < 15 || duration > 480) errors.duration = 'Choose between 15 and 480 minutes.';
            if (values.start && Number(values.start.slice(0, 2)) * 60 + Number(values.start.slice(3)) + duration > 1440) errors.duration = 'The session must finish before midnight.';
            if (Object.keys(errors).length) return errors;
            await saveRecord('sessions', record, { ...values, duration }, 'Study session');
        }, { submit: record.id ? 'Save session' : 'Add session', delete: record.id ? () => confirmDelete('sessions', record, 'Session') : null });
        const number = dialog.querySelector('[name=duration]'), range = dialog.querySelector('[type=range]');
        number.addEventListener('input', () => { range.value = number.value; });
        range.addEventListener('input', () => { number.value = range.value; });
    }
    function editResult(record = {}) {
        if (needsCourse()) return;
        modal(record.id ? 'Edit result' : 'Every result tells a story.', select('courseId', 'Course *', courseOptions(), record.courseId) + field('assessment', 'Assessment name *', record.assessment, 'text', 'required maxlength="160"') + '<div class="sm-form-grid">' + select('type', 'Assessment type', choices(['Quiz', 'Assignment', 'Midterm', 'Final', 'Other']), record.type || 'Quiz') + field('date', 'Date *', record.date || S.dateKey(new Date()), 'date', 'required') + '</div><div class="sm-form-grid">' + field('obtained', 'Marks obtained *', record.obtained == null ? '' : record.obtained, 'number', 'min="0" step="any" required') + field('total', 'Total marks *', record.total || 100, 'number', 'min="0.01" step="any" required') + '</div><div class="sm-result-preview" id="sm-result-preview">Enter your marks to see your grade.</div>', async values => {
            const errors = {}, obtained = Number(values.obtained), total = Number(values.total);
            if (!S.getById('courses', values.courseId)) errors.courseId = 'Choose a course.';
            if (!values.assessment.trim()) errors.assessment = 'Add an assessment name.';
            if (!values.date) errors.date = 'Choose a date.';
            if (!values.total || total <= 0) errors.total = 'Total marks must be greater than zero.';
            if (values.obtained === '' || obtained < 0 || obtained > total) errors.obtained = 'Marks must be between zero and the total.';
            if (Object.keys(errors).length) return errors;
            await saveRecord('results', record, { ...values, assessment: values.assessment.trim(), obtained, total }, 'Result');
        }, { submit: record.id ? 'Save result' : 'Add result', delete: record.id ? () => confirmDelete('results', record, 'Result') : null });
        function preview() {
            const form = dialog.querySelector('form'), a = Number(form.elements.obtained.value), b = Number(form.elements.total.value);
            dialog.querySelector('#sm-result-preview').textContent = form.elements.obtained.value !== '' && b > 0 && a >= 0 && a <= b ? (a / b * 100).toFixed(1) + '% · Grade ' + S.grade(a / b * 100) : 'Enter valid marks to see your grade.';
        }
        dialog.querySelectorAll('[type=number]').forEach(input => input.addEventListener('input', preview)); preview();
    }

    function applyTheme(theme) {
        document.documentElement.dataset.theme = theme === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : theme;
        const toggle = document.getElementById('sm-theme-toggle');
        toggle.innerHTML = icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon') + '<span>' + (document.documentElement.dataset.theme === 'dark' ? 'Light appearance' : 'Dark appearance') + '</span>';
    }
    function settings() {
        const p = S.preferences();
        modal('Make yourself at home.', field('name', 'Your name', p.name, 'text', 'required maxlength="40"') + select('theme', 'Appearance', choices(['system', 'light', 'dark']), p.theme) + '<div class="sm-settings-data"><span class="sm-eyebrow">YOUR DATA, YOURS TO KEEP</span><p>Everything is saved in the server data folder. Export a backup to move or protect your workspace.</p><div class="sm-data-actions"><button type="button" class="sm-button" id="sm-export">' + icon('download') + 'Export JSON</button><button type="button" class="sm-button" id="sm-import">' + icon('upload') + 'Import JSON</button></div><input id="sm-import-file" class="sm-sr-only" type="file" accept=".json,application/json" aria-label="Import workspace JSON"><p class="sm-field-error" id="sm-import-error" aria-live="polite"></p><button type="button" class="sm-text-button sm-danger" id="sm-reset">Reset demo data</button></div>', async values => {
            if (!values.name.trim()) return { name: 'What should we call you?' };
            await S.setPreferences({ name: values.name.trim(), theme: values.theme }); applyTheme(values.theme); toast('Settings saved.');
        });
        dialog.querySelector('#sm-export').addEventListener('click', async () => {
            try { await S.refresh(); } catch (error) { toast(error.message, true); return; }
            const url = URL.createObjectURL(new Blob([S.exportJSON()], { type: 'application/json' }));
            const link = document.createElement('a'); link.href = url; link.download = 'studymate-' + S.dateKey(new Date()) + '.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); toast('Workspace exported.');
        });
        const file = dialog.querySelector('#sm-import-file');
        dialog.querySelector('#sm-import').addEventListener('click', () => file.click());
        file.addEventListener('change', async () => {
            if (!file.files[0]) return;
            try {
                if (file.files[0].size > 5000000) throw new Error('Choose a JSON file smaller than 5 MB.');
                const source = await file.files[0].text();
                const candidate = JSON.parse(source);
                // Validate without replacing the current workspace until confirmation.
                modal('Replace your workspace?', '<p class="sm-confirm-copy">Importing replaces all current courses, assignments, study sessions, results, and settings. Export a backup first if you want to keep them.</p><p class="sm-field-error" data-error="import" aria-live="polite"></p>', async () => {
                    try { await S.importJSON(JSON.stringify(candidate)); applyTheme(S.preferences().theme); toast('Workspace imported.'); }
                    catch (error) { return { import: error.message }; }
                }, { submit: 'Import workspace' });
            } catch (error) { dialog.querySelector('#sm-import-error').textContent = error.message; }
        });
        dialog.querySelector('#sm-reset').addEventListener('click', () => modal('Start a fresh chapter?', '<p class="sm-confirm-copy">This replaces all your saved data with the demo workspace. Export a backup first to keep your work.</p>', async () => { await S.reset(); applyTheme(S.preferences().theme); toast('Demo workspace reset.'); }, { submit: 'Reset demo data' }));
    }

    function animate() {
        const observer = new IntersectionObserver(entries => entries.forEach(entry => {
            if (entry.isIntersecting) { entry.target.classList.add('sm-visible'); observer.unobserve(entry.target); }
        }), { threshold: 0.06 });
        document.querySelectorAll('[data-reveal]:not(.sm-reveal-ready)').forEach(el => { el.classList.add('sm-reveal-ready'); observer.observe(el); });
        document.querySelectorAll('[data-count]:not([data-counted])').forEach(el => {
            el.dataset.counted = 'true';
            const target = Number(el.dataset.count), suffix = el.dataset.suffix || '', decimals = Number(el.dataset.decimals || 0);
            if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = target.toFixed(decimals) + suffix; return; }
            const start = performance.now();
            function tick(now) { const p = Math.min(1, (now - start) / 750); el.textContent = (target * (1 - Math.pow(1 - p, 3))).toFixed(decimals) + suffix; if (p < 1 && el.isConnected) requestAnimationFrame(tick); }
            requestAnimationFrame(tick);
        });
    }

    const nav = [ ['/', 'dashboard', 'Home'], ['/courses', 'courses', 'Courses'], ['/assignments', 'assignments', 'Assignments'], ['/planner', 'planner', 'Study planner'], ['/performance', 'performance', 'Performance'], ['/ai-assistant', 'ai', 'AI assistant'] ];
    const current = document.body.dataset.page;
    document.getElementById('sm-nav').innerHTML = nav.map(([href, name, label]) => '<a class="sm-nav-link' + (name === current ? ' sm-active' : '') + '" href="' + href + '" aria-label="' + label + '" title="' + label + '"' + (name === current ? ' aria-current="page"' : '') + '>' + icon(name) + '<span>' + label + '</span></a>').join('');
    document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = icon(el.dataset.icon); });
    document.querySelectorAll('[data-add]').forEach(button => button.addEventListener('click', () => ({ course: editCourse, assignment: editAssignment, session: editSession, result: editResult }[button.dataset.add])()));
    document.querySelectorAll('[data-settings]').forEach(button => button.addEventListener('click', settings));
    document.getElementById('sm-theme-toggle').addEventListener('click', async () => { const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; try { await S.setPreferences({ theme }); applyTheme(theme); } catch (error) { toast(error.message, true); } });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (S.preferences().theme === 'system') applyTheme('system'); });

    const mobileNav = matchMedia('(max-width: 768px)');
    const sidebar = document.getElementById('sm-sidebar');
    const shell = document.querySelector('.sm-shell');
    document.body.classList.toggle('sm-sidebar-collapsed', Boolean(S.preferences().sidebarCollapsed));
    function updateSidebar() {
        const open = mobileNav.matches ? document.body.classList.contains('sm-sidebar-open') : !document.body.classList.contains('sm-sidebar-collapsed');
        sidebar.inert = mobileNav.matches && !open;
        shell.inert = mobileNav.matches && open;
        document.querySelectorAll('[data-sidebar-toggle]').forEach(button => {
            button.setAttribute('aria-expanded', String(open));
            button.setAttribute('aria-label', open ? 'Close sidebar' : 'Open sidebar');
        });
    }
    function closeSidebar() {
        const hadFocus = sidebar.contains(document.activeElement);
        document.body.classList.remove('sm-sidebar-open');
        updateSidebar();
        if (mobileNav.matches && hadFocus) document.querySelector('.sm-topbar-toggle').focus();
    }
    document.querySelectorAll('[data-sidebar-toggle]').forEach(button => button.addEventListener('click', async () => {
        if (mobileNav.matches) {
            document.body.classList.toggle('sm-sidebar-open');
            updateSidebar();
            if (document.body.classList.contains('sm-sidebar-open')) sidebar.querySelector('[data-sidebar-toggle]').focus();
            else document.querySelector('.sm-topbar-toggle').focus();
        } else {
            document.body.classList.toggle('sm-sidebar-collapsed');
            try { await S.setPreferences({ sidebarCollapsed: document.body.classList.contains('sm-sidebar-collapsed') }); }
            catch (error) { document.body.classList.toggle('sm-sidebar-collapsed', Boolean(S.preferences().sidebarCollapsed)); toast(error.message, true); }
            updateSidebar();
        }
    }));
    document.querySelector('[data-sidebar-close]').addEventListener('click', closeSidebar);
    mobileNav.addEventListener('change', closeSidebar);
    document.addEventListener('keydown', event => {
        if (!mobileNav.matches || !document.body.classList.contains('sm-sidebar-open') || dialog.open) return;
        if (event.key === 'Escape') { event.preventDefault(); closeSidebar(); }
        if (event.key === 'Tab') {
            const elements = [...sidebar.querySelectorAll('a, button')].filter(el => el.offsetParent !== null);
            const first = elements[0], last = elements[elements.length - 1];
            if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
            if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
        }
    });
    updateSidebar();

    function renderPromptHistory() {
        const root = document.getElementById('sm-ai-history');
        const prompts = S.preferences().prompts;
        root.innerHTML = prompts.length ? prompts.map((prompt, index) => '<button type="button" class="sm-history-item" data-open-prompt="' + index + '" title="' + escape(prompt.text) + '"><span><strong>' + escape(prompt.text) + '</strong></span></button>').join('') : '<p class="sm-history-empty">Your study conversations will appear here.</p>';
        root.querySelectorAll('[data-open-prompt]').forEach(button => button.addEventListener('click', async () => {
            const prompt = S.preferences().prompts[Number(button.dataset.openPrompt)];
            if (current === 'ai') {
                closeSidebar();
                window.dispatchEvent(new CustomEvent('sm:prompt', { detail: prompt }));
            } else {
                try {
                    await S.setPreferences({ draftPrompt: prompt.text, draftMode: prompt.mode, draftCourseId: prompt.courseId || '', draftCount: prompt.count || 5 });
                    window.location.href = S.navigationURL('ai-assistant.html');
                } catch (error) { toast(error.message, true); }
            }
        }));
    }
    renderPromptHistory();
    window.addEventListener('sm:change', renderPromptHistory);
    function updateProfile() {
        const name = S.preferences().name;
        document.querySelectorAll('[data-student-name]').forEach(el => { el.textContent = name; });
        document.querySelectorAll('[data-initial]').forEach(el => { el.textContent = name.slice(0, 1).toUpperCase(); });
        const a = S.getAll('assignments'), completed = a.filter(item => item.status === 'Completed').length;
        const percent = a.length ? Math.round(completed / a.length * 100) : 0;
        document.getElementById('sm-sidebar-progress').innerHTML = '<div><span>A little progress, daily.</span><strong>' + percent + '%</strong></div><div class="sm-progress-track"><span style="width:' + percent + '%"></span></div><p>' + completed + ' of ' + a.length + ' assignments complete</p>';
    }
    updateProfile(); applyTheme(S.preferences().theme);
    window.addEventListener('sm:change', updateProfile);
    document.getElementById('sm-top-date').textContent = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date());
    document.addEventListener('click', event => {
        const link = event.target.closest('a[href]');
        if (!link || link.getAttribute('href').startsWith('#') || !nav.some(item => item[0] === new URL(link.href).pathname) || new URL(link.href).origin !== window.location.origin || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        if (new URL(link.href).pathname === window.location.pathname) {
            event.preventDefault();
            closeSidebar();
            if (current === 'ai' && link.classList.contains('sm-new-chat')) window.dispatchEvent(new CustomEvent('sm:new-chat'));
            else window.scrollTo({ top: 0, behavior: 'auto' });
            return;
        }
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        event.preventDefault();
        try { sessionStorage.setItem('sm-transition', '1'); } catch (error) { /* Navigation also works without session storage. */ }
        document.body.classList.add('sm-leaving');
        setTimeout(() => { window.location.href = link.href; }, 170);
    });
    try { if (sessionStorage.getItem('sm-transition')) { document.body.classList.add('sm-arriving'); sessionStorage.removeItem('sm-transition'); } } catch (error) { /* File navigation needs no shared session. */ }
    document.addEventListener('pointermove', event => {
        if (event.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const button = event.target.closest('.sm-button-primary');
        if (!button) return;
        const rect = button.getBoundingClientRect();
        button.style.translate = ((event.clientX - rect.left - rect.width / 2) * 0.06) + 'px ' + ((event.clientY - rect.top - rect.height / 2) * 0.1) + 'px';
    });
    document.addEventListener('pointerout', event => { const button = event.target.closest('.sm-button-primary'); if (button) button.style.translate = ''; });
    if (!S.isPersistent()) toast('Browser storage is unavailable. Changes will last for this page only; enable local storage to keep your work.', true);
    window.SM = { icon, escape, date, course, courseLabel, badge, overdue, empty, toast, modal, field, select, choices, courseOptions, editCourse, editAssignment, editSession, editResult, animate, settings, renderPromptHistory };
    animate();
}());
