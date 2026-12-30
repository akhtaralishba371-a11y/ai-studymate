(function () {
    'use strict';
    const S = window.SMStore, U = window.SM;
    const courseFilter = document.getElementById('sm-filter-course'), priority = document.getElementById('sm-filter-priority'), status = document.getElementById('sm-filter-status'), sort = document.getElementById('sm-sort');
    let view = 'list';
    function render() {
        const selected = courseFilter.value;
        courseFilter.innerHTML = '<option value="">All courses</option>' + S.getAll('courses').map(c => '<option value="' + c.id + '">' + U.escape(c.title) + '</option>').join('');
        courseFilter.value = selected;
        const all = S.getAll('assignments');
        const rows = all.filter(a => (!courseFilter.value || a.courseId === courseFilter.value) && (!priority.value || a.priority === priority.value) && (!status.value || a.status === status.value)).sort((a, b) => sort.value === 'latest' ? b.due.localeCompare(a.due) : a.due.localeCompare(b.due));
        document.getElementById('sm-assignment-summary').textContent = all.filter(a => a.status === 'Pending').length + ' to do · ' + all.filter(a => a.status === 'Completed').length + ' completed';
        const root = document.getElementById('sm-assignments-list');
        root.className = view === 'board' && rows.length ? 'sm-board' : 'sm-panel';
        function checkbox(a) { return '<input type="checkbox" data-complete="' + a.id + '" aria-label="' + (a.status === 'Completed' ? 'Reopen ' : 'Complete ') + U.escape(a.title) + '"' + (a.status === 'Completed' ? ' checked' : '') + '>'; }
        if (!rows.length) root.innerHTML = U.empty('assignments', all.length ? 'A clear view.' : 'Space for your next task.', all.length ? 'No assignments match these filters.' : 'Add an assignment to keep your deadlines in sight.');
        else if (view === 'list') root.innerHTML = rows.map(a => '<article class="sm-assignment-row' + (a.status === 'Completed' ? ' sm-complete' : '') + '">' + checkbox(a) + '<div><button class="sm-assignment-name" data-edit="' + a.id + '">' + U.escape(a.title) + '</button>' + U.courseLabel(a.courseId) + (U.overdue(a) ? ' ' + U.badge('Overdue', 'overdue') : '') + '</div><time class="sm-assignment-date" datetime="' + a.due + '">' + U.date(a.due) + '</time>' + U.badge(a.priority, a.priority.toLowerCase()) + '<button class="sm-icon-button" data-edit="' + a.id + '" aria-label="Edit ' + U.escape(a.title) + '">' + U.icon('edit') + '</button></article>').join('');
        else root.innerHTML = ['Pending', 'Completed'].map(state => {
            const items = rows.filter(a => a.status === state);
            return '<section class="sm-board-column"><h2 class="sm-board-header">' + state + '<span class="sm-badge">' + items.length + '</span></h2>' + (items.length ? items.map(a => '<article class="sm-board-card"><div class="sm-board-card-head">' + U.badge(a.priority, a.priority.toLowerCase()) + checkbox(a) + '</div><h3><button class="sm-assignment-name" data-edit="' + a.id + '">' + U.escape(a.title) + '</button></h3>' + U.courseLabel(a.courseId) + '<div class="sm-board-card-foot"><time class="sm-assignment-date" datetime="' + a.due + '">' + U.date(a.due) + '</time>' + (U.overdue(a) ? U.badge('Overdue', 'overdue') : U.badge(state, state.toLowerCase())) + '</div></article>').join('') : '<p class="sm-hint">Nothing here for now.</p>') + '</section>';
        }).join('');
        root.querySelectorAll('[data-edit]').forEach(button => button.addEventListener('click', () => U.editAssignment(S.getById('assignments', button.dataset.edit))));
        root.querySelectorAll('[data-complete]').forEach(input => input.addEventListener('change', () => {
            const completed = input.checked;
            input.disabled = true;
            setTimeout(async () => { try { await S.update('assignments', input.dataset.complete, { status: completed ? 'Completed' : 'Pending' }); U.toast(completed ? 'Assignment complete. One less thing on your mind.' : 'Assignment reopened.'); } catch (error) { input.checked = !completed; input.disabled = false; U.toast(error.message, true); } }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220);
        }));
    }
    [courseFilter, priority, status, sort].forEach(el => el.addEventListener('change', render));
    document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => {
        view = button.dataset.view;
        document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b === button))); render();
    }));
    render(); window.addEventListener('sm:change', render);
}());
