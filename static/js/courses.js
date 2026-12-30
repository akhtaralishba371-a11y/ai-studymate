(function () {
    'use strict';
    const S = window.SMStore, U = window.SM;
    const search = document.getElementById('sm-course-search');
    function render() {
        const all = S.getAll('courses');
        const query = search.value.trim().toLowerCase();
        const courses = all.filter(c => [c.title, c.code, c.instructor, c.notes].some(v => String(v || '').toLowerCase().includes(query)));
        document.getElementById('sm-course-count').textContent = String(all.length).padStart(2, '0') + ' courses in your collection';
        document.getElementById('sm-courses-list').innerHTML = courses.length ? '<div class="sm-course-index-head"><span>No.</span><span>Course / Instructor</span><span>Assignments</span><span>Average</span><span class="sm-sr-only">Actions</span></div>' + courses.map((c, i) => {
            const count = S.getAll('assignments').filter(a => a.courseId === c.id).length;
            const average = S.average(S.getAll('results').filter(r => r.courseId === c.id));
            return '<article class="sm-course-row" data-reveal><span class="sm-course-number">' + String(i + 1).padStart(2, '0') + '</span><div><div class="sm-course-name"><span class="sm-course-stripe" style="--course-color:' + c.color + '"></span><div><h2>' + U.escape(c.title) + '</h2><p><span class="sm-mono">' + U.escape(c.code || 'NO CODE') + '</span> · ' + U.escape(c.instructor || 'Independent study') + '</p></div></div>' + (c.notes ? '<p class="sm-course-note">' + U.escape(c.notes) + '</p>' : '') + '</div><span class="sm-course-count">' + String(count).padStart(2, '0') + '</span><span class="sm-course-average">' + (average === null ? '—' : average.toFixed(0) + '<small>%</small>') + '</span><div class="sm-row-actions"><button class="sm-icon-button" data-edit="' + c.id + '" aria-label="Edit ' + U.escape(c.title) + '">' + U.icon('edit') + '</button></div></article>';
        }).join('') : U.empty('courses', query ? 'No courses found.' : 'What will you discover?', query ? 'Try a different title, code, or instructor.' : 'Add your first course. A new chapter starts here.', query ? '' : '<button class="sm-button sm-button-primary" id="sm-empty-add">' + U.icon('plus') + 'Add a course</button>');
        document.querySelectorAll('[data-edit]').forEach(button => button.addEventListener('click', () => U.editCourse(S.getById('courses', button.dataset.edit))));
        const add = document.getElementById('sm-empty-add'); if (add) add.addEventListener('click', () => U.editCourse());
        U.animate();
    }
    search.addEventListener('input', render); window.addEventListener('sm:change', render); render();
}());
