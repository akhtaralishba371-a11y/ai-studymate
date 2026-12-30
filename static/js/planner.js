(function () {
    'use strict';
    const S = window.SMStore, U = window.SM;
    let offset = 0;
    function render() {
        const monday = new Date(); monday.setHours(12, 0, 0, 0); monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7 + offset * 7);
        const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(monday); d.setDate(d.getDate() + i); return d; });
        const first = S.dateKey(days[0]), last = S.dateKey(days[6]);
        const sessions = S.getAll('sessions').filter(s => s.date >= first && s.date <= last);
        const total = sessions.reduce((sum, s) => sum + s.duration, 0) / 60;
        document.getElementById('sm-week-range').textContent = U.date(first, { day: 'numeric', month: 'short' }) + ' – ' + U.date(last, { day: 'numeric', month: 'short', year: 'numeric' });
        document.getElementById('sm-planner-hours').innerHTML = '<strong>' + Number(total.toFixed(1)) + 'h</strong> planned · ' + sessions.length + ' sessions';
        const minutes = s => Number(s.start.slice(0, 2)) * 60 + Number(s.start.slice(3));
        const startHour = Math.min(8, ...sessions.map(s => Math.floor(minutes(s) / 60)));
        const endHour = Math.max(19, ...sessions.map(s => Math.ceil((minutes(s) + s.duration) / 60)));
        const height = (endHour - startHour) * 60;
        let html = '<div class="sm-calendar"><div class="sm-calendar-head"><div></div>' + days.map(d => '<div class="sm-calendar-day-head' + (S.dateKey(d) === S.dateKey(new Date()) ? ' sm-today' : '') + '"><span>' + new Intl.DateTimeFormat('en', { weekday: 'short' }).format(d) + '</span><strong>' + d.getDate() + '</strong></div>').join('') + '</div><div class="sm-calendar-body"><div class="sm-calendar-times" style="height:' + height + 'px">';
        for (let hour = startHour; hour < endHour; hour++) html += '<span class="sm-calendar-time" style="top:' + (hour - startHour) * 60 + 'px">' + String(hour).padStart(2, '0') + ':00</span>';
        html += '</div>';
        days.forEach(d => {
            const items = sessions.filter(s => s.date === S.dateKey(d)).sort((a, b) => minutes(a) - minutes(b));
            // Connected overlap groups keep simultaneous study blocks individually clickable.
            const groups = [];
            items.forEach(item => {
                const lastGroup = groups[groups.length - 1];
                if (!lastGroup || minutes(item) >= lastGroup.end) groups.push({ items: [item], end: minutes(item) + item.duration });
                else { lastGroup.items.push(item); lastGroup.end = Math.max(lastGroup.end, minutes(item) + item.duration); }
            });
            html += '<div class="sm-calendar-day" style="height:' + height + 'px" aria-label="' + U.date(S.dateKey(d)) + '">';
            groups.forEach(group => group.items.forEach((session, index) => {
                const c = U.course(session.courseId), width = 100 / group.items.length;
                html += '<button class="sm-calendar-session" data-session="' + session.id + '" style="--course-color:' + c.color + ';top:' + (minutes(session) - startHour * 60) + 'px;height:' + Math.max(session.duration - 3, 12) + 'px;left:calc(' + index * width + '% + 3px);width:calc(' + width + '% - 6px)" aria-label="Edit ' + U.escape(c.title + ', ' + session.topic + ', ' + U.date(session.date) + ' at ' + session.start + ', ' + session.duration + ' minutes') + '"><strong>' + U.escape(c.code || c.title) + '</strong><span>' + session.start + ' · ' + session.duration + 'm</span>' + (session.duration >= 60 ? '<p>' + U.escape(session.topic || c.title) + '</p>' : '') + '</button>';
            }));
            html += '</div>';
        });
        html += '</div></div>';
        document.getElementById('sm-calendar').innerHTML = html;
        document.getElementById('sm-planner-empty').innerHTML = sessions.length ? '' : U.empty('planner', 'A week of possibilities.', 'Add a study session to give your ideas a little time.');
        document.querySelectorAll('[data-session]').forEach(button => button.addEventListener('click', () => U.editSession(S.getById('sessions', button.dataset.session))));
        const breakdown = S.getAll('courses').map(c => ({ ...c, hours: sessions.filter(s => s.courseId === c.id).reduce((sum, s) => sum + s.duration, 0) / 60 }));
        document.getElementById('sm-course-breakdown').innerHTML = breakdown.length ? breakdown.map(c => '<div class="sm-breakdown-item" style="--course-color:' + c.color + '"><div>' + U.courseLabel(c.id) + '<span class="sm-mono">' + Number(c.hours.toFixed(1)) + 'h</span></div><div class="sm-progress-track"><span style="width:' + (total ? c.hours / total * 100 : 0) + '%"></span></div></div>').join('') : '<p class="sm-hint">Add a course to plan your study time.</p>';
    }
    document.getElementById('sm-prev-week').addEventListener('click', () => { offset--; render(); });
    document.getElementById('sm-next-week').addEventListener('click', () => { offset++; render(); });
    document.getElementById('sm-this-week').addEventListener('click', () => { offset = 0; render(); });
    render(); window.addEventListener('sm:change', render);
}());
