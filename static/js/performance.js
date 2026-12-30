(function () {
    'use strict';
    const S = window.SMStore, U = window.SM;
    let sortKey = 'date', direction = -1;
    function render() {
        const results = S.getAll('results'), average = S.average(results);
        document.getElementById('sm-overall-number').innerHTML = average === null ? '—' : '<span data-count="' + average + '" data-decimals="1">' + average.toFixed(1) + '</span><small>%</small>';
        document.getElementById('sm-overall-grade').innerHTML = (average === null ? '' : '<span class="sm-grade-pill">GRADE ' + S.grade(average) + '</span>') + '<span>Across ' + results.length + ' assessments</span>';
        const courses = S.getAll('courses').map(c => ({ ...c, average: S.average(results.filter(r => r.courseId === c.id)) }));
        const ranked = courses.filter(c => c.average !== null).sort((a, b) => b.average - a.average);
        document.getElementById('sm-performance-bars').innerHTML = courses.length ? courses.map(c => '<div class="sm-performance-bar" style="--course-color:' + c.color + '"><div>' + U.courseLabel(c.id) + '<span>' + (c.average === null ? '—' : c.average.toFixed(1) + '%') + '</span></div><div class="sm-progress-track"><span style="width:' + (c.average || 0) + '%"></span></div></div>').join('') : '<p class="sm-hint">Your course averages will appear here.</p>';
        document.getElementById('sm-course-insights').innerHTML = [['Strongest subject', ranked[0], 'Keep doing what’s working.'], ['Room to grow', ranked[ranked.length - 1], 'A little practice goes a long way.']].map(([label, c, note]) => '<div class="sm-course-insight"><span class="sm-eyebrow">' + label + '</span><h3>' + (c ? U.escape(c.title) : 'Your next chapter') + '</h3><strong>' + (c ? c.average.toFixed(1) + '%' : '—') + '</strong><p>' + note + '</p></div>').join('');
        const trend = [...results].sort((a, b) => a.date.localeCompare(b.date));
        if (trend.length) {
            const points = trend.map((r, i) => [20 + i / Math.max(1, trend.length - 1) * 460, 120 - S.percentage(r)]);
            const path = points.map((p, i) => (i ? 'L' : 'M') + p.join(',')).join(' ');
            document.getElementById('sm-trend-chart').innerHTML = '<svg viewBox="0 0 500 145" role="img" aria-label="Assessment percentage trend: ' + trend.map(r => S.percentage(r).toFixed(1) + '%').join(', ') + '"><path d="M20 20H480M20 70H480M20 120H480" fill="none" stroke="var(--sm-line)" stroke-width="1" stroke-dasharray="3 5"/><path d="' + path + ' L' + points[points.length - 1][0] + ',130 L20,130 Z" fill="var(--sm-accent)" opacity=".13"/><path d="' + path + '" fill="none" stroke="var(--sm-ink)" stroke-width="1.5" stroke-linejoin="round"/>' + points.map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="3.5" fill="var(--sm-accent)" stroke="var(--sm-ink)" stroke-width="1"/>').join('') + '</svg><div class="sm-trend-labels"><span>' + U.date(trend[0].date, { day: 'numeric', month: 'short' }) + '</span><span>ASSESSMENT SCORES</span><span>' + U.date(trend[trend.length - 1].date, { day: 'numeric', month: 'short' }) + '</span></div>';
        } else document.getElementById('sm-trend-chart').innerHTML = '<p class="sm-hint">Add a result to begin seeing your progress.</p>';
        const sorted = [...results].sort((a, b) => {
            const av = sortKey === 'percentage' ? S.percentage(a) : sortKey === 'course' ? U.course(a.courseId).title : a[sortKey];
            const bv = sortKey === 'percentage' ? S.percentage(b) : sortKey === 'course' ? U.course(b.courseId).title : b[sortKey];
            return direction * (typeof av === 'number' ? av - bv : String(av).localeCompare(String(bv)));
        });
        const head = (label, key) => '<th scope="col" aria-sort="' + (sortKey === key ? direction === 1 ? 'ascending' : 'descending' : 'none') + '"><button data-sort="' + key + '">' + label + U.icon('chevron') + '</button></th>';
        document.getElementById('sm-results').innerHTML = sorted.length ? '<div class="sm-table-wrap"><table class="sm-results-table"><caption class="sm-sr-only">Assessment results, sortable by assessment, course, date, or score</caption><thead><tr>' + head('Assessment', 'assessment') + head('Course', 'course') + head('Date', 'date') + '<th scope="col">Marks</th>' + head('Score', 'percentage') + '<th scope="col">Grade</th><th scope="col"><span class="sm-sr-only">Edit</span></th></tr></thead><tbody>' + sorted.map(r => '<tr><td class="sm-result-assessment">' + U.escape(r.assessment) + '<small>' + U.escape(r.type) + '</small></td><td>' + U.courseLabel(r.courseId) + '</td><td class="sm-mono">' + U.date(r.date, { day: 'numeric', month: 'short' }) + '</td><td class="sm-mono">' + r.obtained + ' / ' + r.total + '</td><td class="sm-mono">' + S.percentage(r).toFixed(1) + '%</td><td>' + U.badge(S.grade(S.percentage(r)), S.percentage(r) >= 70 ? 'completed' : 'medium') + '</td><td><button class="sm-icon-button" data-result="' + r.id + '" aria-label="Edit ' + U.escape(r.assessment) + '">' + U.icon('edit') + '</button></td></tr>').join('') + '</tbody></table></div>' : U.empty('results', 'More than just a number.', 'Record your first result and see how far you can go.');
        document.querySelectorAll('[data-result]').forEach(button => button.addEventListener('click', () => U.editResult(S.getById('results', button.dataset.result))));
        document.querySelectorAll('[data-sort]').forEach(button => button.addEventListener('click', () => { direction = sortKey === button.dataset.sort ? -direction : 1; sortKey = button.dataset.sort; render(); }));
        document.getElementById('sm-grade-key').innerHTML = S.grades.map((g, i) => '<span><strong>' + g.grade + '</strong> ' + (i === S.grades.length - 1 ? '<45%' : '≥' + g.min + '%') + '</span>').join('');
        U.animate();
    }
    render(); window.addEventListener('sm:change', render);
}());
