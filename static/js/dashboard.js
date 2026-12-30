(function () {
    'use strict';
    const S = window.SMStore, U = window.SM;
    let nextDue;
    function render() {
        const assignments = S.getAll('assignments'), courses = S.getAll('courses'), results = S.getAll('results');
        const pending = assignments.filter(a => a.status === 'Pending').sort((a, b) => a.due.localeCompare(b.due));
        const completed = assignments.length - pending.length;
        const average = S.average(results);
        const now = new Date(), hour = now.getHours();
        document.getElementById('sm-greeting').textContent = 'Good ' + (hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening') + ', ' + S.preferences().name + '.';
        document.getElementById('sm-greeting-date').textContent = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(now);
        document.getElementById('sm-stats').innerHTML = [
            ['Active courses', courses.length, 'courses', 'A world of things to learn'],
            ['Pending assignments', pending.length, 'assignments', pending.filter(U.overdue).length ? '<strong>' + pending.filter(U.overdue).length + ' overdue</strong> · let’s catch up' : 'You’re right on track'],
            ['Completed tasks', completed, 'check', 'One step closer, every day']
        ].map(([label, value, name, foot]) => '<div class="sm-stat"><div class="sm-stat-head"><span>' + label + '</span>' + U.icon(name) + '</div><span class="sm-stat-number" data-count="' + value + '">' + value + '</span><p class="sm-stat-foot">' + foot + '</p></div>').join('');
        document.getElementById('sm-average').innerHTML = '<div class="sm-stat-head"><span>Overall average</span>' + U.icon('performance') + '</div><span class="sm-stat-number">' + (average === null ? '—' : '<span data-count="' + average + '" data-decimals="1">' + average.toFixed(1) + '</span><small>%</small>') + '</span><p class="sm-stat-foot">' + (average === null ? 'Your story starts with a result' : 'Grade ' + S.grade(average) + ' · keep the momentum') + '</p>';
        const upcoming = pending.filter(a => a.due <= S.relativeDate(7));
        document.getElementById('sm-deadline-count').textContent = String(upcoming.length).padStart(2, '0');
        document.getElementById('sm-deadline-list').innerHTML = upcoming.length ? upcoming.slice(0, 4).map(a => '<div class="sm-deadline-row"><input type="checkbox" data-complete="' + a.id + '" aria-label="Complete ' + U.escape(a.title) + '"><div><button class="sm-deadline-title" data-edit="' + a.id + '">' + U.escape(a.title) + '</button><div class="sm-deadline-meta">' + U.courseLabel(a.courseId) + (U.overdue(a) ? U.badge('Overdue', 'overdue') : '') + '</div></div><div class="sm-deadline-right">' + U.badge(a.priority, a.priority.toLowerCase()) + '<time datetime="' + a.due + '">' + U.date(a.due) + '</time></div></div>').join('') : U.empty('assignments', 'A little breathing room.', 'No deadlines in the next seven days. Make time for your next idea.');
        document.getElementById('sm-deadline-footnote').textContent = upcoming.length > 4 ? 'Showing 4 of ' + upcoming.length + ' upcoming deadlines' : 'A clear view of the next 7 days';
        document.querySelectorAll('[data-complete]').forEach(input => input.addEventListener('change', async () => { input.disabled = true; try { await S.update('assignments', input.dataset.complete, { status: 'Completed' }); U.toast('Assignment complete. Nicely done.'); } catch (error) { input.checked = false; input.disabled = false; U.toast(error.message, true); } }));
        document.querySelectorAll('[data-edit]').forEach(button => button.addEventListener('click', () => U.editAssignment(S.getById('assignments', button.dataset.edit))));
        const monday = new Date(now); monday.setDate(now.getDate() - (now.getDay() + 6) % 7);
        const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(monday); d.setDate(d.getDate() + i); return d; });
        const hours = days.map(d => S.getAll('sessions').filter(s => s.date === S.dateKey(d)).reduce((sum, s) => sum + s.duration / 60, 0));
        const totalHours = hours.reduce((a, b) => a + b, 0);
        document.getElementById('sm-week-total').innerHTML = '<strong>' + Number(totalHours.toFixed(1)) + 'h</strong> planned this week';
        const max = Math.max(...hours, 4);
        document.getElementById('sm-week-chart').innerHTML = days.map((d, i) => '<div class="sm-week-day' + (S.dateKey(d) === S.dateKey(now) ? ' sm-today' : '') + '"><span class="sm-week-value">' + Number(hours[i].toFixed(1)) + 'h</span><div class="sm-week-track"><span class="sm-week-bar" style="--height:' + hours[i] / max * 100 + '%"></span></div><span class="sm-week-day-label">' + new Intl.DateTimeFormat('en', { weekday: 'short' }).format(d) + '</span></div>').join('');
        const progress = assignments.length ? Math.round(completed / assignments.length * 100) : 0;
        document.getElementById('sm-progress-content').innerHTML = '<div class="sm-progress-ring"><svg viewBox="0 0 120 120" role="img" aria-label="' + progress + '% of assignments completed"><circle class="sm-ring-base" cx="60" cy="60" r="50" fill="none" stroke-width="5"/><circle class="sm-ring-value" cx="60" cy="60" r="50" fill="none" stroke-width="5" stroke-linecap="round" stroke-dasharray="314.16" stroke-dashoffset="' + (314.16 * (1 - progress / 100)) + '"/></svg><div class="sm-ring-label">' + progress + '<small>%</small></div></div><div class="sm-progress-legend"><p><span class="sm-legend-square"></span>Completed <strong>' + completed + '</strong></p><p><span class="sm-legend-square sm-pending"></span>To go <strong>' + pending.length + '</strong></p><p>Keep showing up.</p></div>';
        nextDue = pending.find(a => a.due >= S.dateKey(now)) || pending[0];
        document.getElementById('sm-next-deadline').innerHTML = U.icon('clock') + '<span>Next deadline</span><strong>' + (nextDue ? U.escape(nextDue.title) : 'All caught up. Enjoy the quiet.') + '</strong><span class="sm-countdown" id="sm-countdown"></span>';
        countdown(); U.animate();
    }
    function countdown() {
        const el = document.getElementById('sm-countdown');
        if (!el || !nextDue) return;
        const diff = new Date(nextDue.due + 'T23:59:59') - new Date();
        if (diff < 0) { el.textContent = 'Overdue'; return; }
        const seconds = Math.floor(diff / 1000);
        el.textContent = Math.floor(seconds / 86400) + 'd ' + String(Math.floor(seconds % 86400 / 3600)).padStart(2, '0') + 'h ' + String(Math.floor(seconds % 3600 / 60)).padStart(2, '0') + 'm ' + String(seconds % 60).padStart(2, '0') + 's';
    }
    render(); window.addEventListener('sm:change', render); setInterval(countdown, 1000);

    const prompt = document.getElementById('sm-home-prompt');
    document.querySelectorAll('[data-home-suggestion]').forEach(button => button.addEventListener('click', () => {
        prompt.value = button.dataset.homeSuggestion;
        prompt.focus();
    }));
    document.getElementById('sm-home-form').addEventListener('submit', async event => {
        event.preventDefault();
        const error = document.getElementById('sm-home-error');
        if (!prompt.value.trim()) {
            error.textContent = 'Ask a question or paste a little of your study notes.';
            prompt.setAttribute('aria-invalid', 'true');
            prompt.focus();
            return;
        }
        error.textContent = '';
        prompt.removeAttribute('aria-invalid');
        const submit = event.currentTarget.querySelector('[type=submit]');
        submit.disabled = true;
        try {
            await S.setPreferences({ draftPrompt: prompt.value.trim(), draftMode: 'explain', draftCourseId: '' });
            window.location.href = S.navigationURL('ai-assistant.html');
        } catch (failure) { error.textContent = failure.message; submit.disabled = false; }
    });
    prompt.addEventListener('keydown', event => {
        if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
            event.preventDefault();
            document.getElementById('sm-home-form').requestSubmit();
        }
    });
}());
