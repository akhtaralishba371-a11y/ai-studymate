(function () {
    'use strict';
    const S = window.SMStore, U = window.SM;
    const form = document.getElementById('sm-ai-form'), text = document.getElementById('sm-ai-text');
    const thread = document.getElementById('sm-chat-thread');
    let output, activeTurn;
    const context = document.getElementById('sm-ai-course'), count = document.getElementById('sm-question-count');
    let mode = 'explain', busy = false, generation = 0;
    async function askAI(selectedMode, source, options) {
        const history = [...thread.querySelectorAll('.sm-chat-turn')].filter(turn => turn !== activeTurn).flatMap(turn => {
            const user = turn.querySelector('.sm-user-message');
            const assistant = turn.querySelector('.sm-ai-answer');
            return [user && { role: 'user', content: user.textContent.slice(0, 3000) }, assistant && { role: 'assistant', content: assistant.textContent.slice(0, 3000) }].filter(Boolean);
        }).slice(-4);
        return S.askAI({ mode: selectedMode, text: source, ...options, history });
    }

    function setMode(value) {
        mode = ['explain', 'summarize', 'mcq'].includes(value) ? value : 'explain';
        document.querySelectorAll('[data-mode]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.mode === mode)));
        document.getElementById('sm-question-field').hidden = mode !== 'mcq';
    }

    function updateContext() {
        const selected = context.value;
        context.innerHTML = '<option value="">Any course</option>' + S.getAll('courses').map(course => '<option value="' + course.id + '">' + U.escape(course.title) + '</option>').join('');
        context.value = selected;
    }

    function updateCounter() {
        document.getElementById('sm-character-count').textContent = text.value.length.toLocaleString() + ' / 4,000';
        text.style.height = 'auto';
        text.style.height = Math.min(180, Math.max(72, text.scrollHeight)) + 'px';
    }

    function loadPrompt(prompt) {
        if (busy) return;
        text.value = prompt.text || '';
        context.value = prompt.courseId || '';
        count.value = prompt.count || 5;
        setMode(prompt.mode);
        updateCounter();
        text.focus();
    }

    function createTurn(source) {
        document.body.classList.add('sm-chat-started');
        activeTurn = document.createElement('section');
        activeTurn.className = 'sm-chat-turn';
        const userMessage = document.createElement('div');
        userMessage.className = 'sm-user-message';
        userMessage.textContent = source;
        const assistant = document.createElement('div');
        assistant.className = 'sm-assistant-message';
        assistant.innerHTML = '<div class="sm-message-role">' + U.icon('brand') + '<span>StudyMate</span><small>' + U.escape(S.aiStatus().label) + '</small></div>';
        output = document.createElement('div');
        output.className = 'sm-ai-content';
        output.setAttribute('aria-live', 'polite');
        assistant.append(output);
        activeTurn.append(userMessage, assistant);
        thread.append(activeTurn);
        thread.scrollTop = thread.scrollHeight;
    }

    function renderResponse(response, options, selectedMode) {
        const e = U.escape;
        const target = output;
        const contextNote = options.courseId ? '<p class="sm-eyebrow">' + e(U.course(options.courseId).title) + '</p>' : '';
        let questions = [];
        let html = '<div class="sm-ai-answer">' + contextNote + '<h2>' + e(response.title) + '</h2>';
        if (selectedMode === 'mcq') {
            questions = response.questions.map((question, index) => {
                const rotation = index % 4;
                const answers = question.slice(1, 5).map((value, answerIndex) => ({ value, correct: answerIndex === 0 }));
                return { title: question[0], answers: answers.slice(rotation).concat(answers.slice(0, rotation)), explanation: question[5] };
            });
            html += '<p>Choose an answer to check your understanding.</p>' + questions.map((question, index) => '<section class="sm-mcq"><h3>' + (index + 1) + '. ' + e(question.title) + '</h3>' + question.answers.map((answer, answerIndex) => '<button type="button" data-question="' + index + '" data-answer="' + answerIndex + '"><span>' + 'ABCD'[answerIndex] + '</span>' + e(answer.value) + '</button>').join('') + '<div class="sm-mcq-explanation" aria-live="polite"></div></section>').join('');
        } else if (selectedMode === 'summarize') {
            html += '<p>' + e(response.intro) + '</p><h3>Key takeaways</h3><ul>' + response.points.map(point => '<li>' + e(point) + '</li>').join('') + '</ul><div class="sm-ai-note"><strong>Test your recall</strong><br>' + e(response.practice) + '</div>';
        } else {
            html += '<p>' + e(response.intro) + '</p><div class="sm-ai-note">' + e(response.analogy) + '</div><h3>Break it down</h3><ul>' + response.points.map(point => '<li>' + e(point) + '</li>').join('') + '</ul><h3>Try it yourself</h3><p>' + e(response.practice) + '</p>';
        }
        target.innerHTML = html + '</div>';
        target.querySelectorAll('[data-question]').forEach(button => button.addEventListener('click', () => {
            const question = questions[Number(button.dataset.question)];
            const chosen = Number(button.dataset.answer), card = button.closest('.sm-mcq');
            if (card.dataset.answered) return;
            card.dataset.answered = 'true';
            card.querySelectorAll('button').forEach((answer, index) => {
                answer.setAttribute('aria-disabled', 'true');
                if (question.answers[index].correct) answer.classList.add('sm-correct');
                if (index === chosen && !question.answers[index].correct) answer.classList.add('sm-incorrect');
            });
            card.querySelector('.sm-mcq-explanation').textContent = (question.answers[chosen].correct ? 'Correct. ' : 'Not quite. ') + question.explanation;
        }));
    }

    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (busy) return;
        const error = document.getElementById('sm-ai-input-error');
        error.textContent = '';
        text.removeAttribute('aria-invalid');
        const source = text.value.trim();
        if (!source) {
            error.textContent = 'Ask a question or paste your study notes first.';
            text.setAttribute('aria-invalid', 'true');
            text.focus();
            return;
        }
        if (source.length > 4000) {
            error.textContent = 'Keep your notes under 4,000 characters.';
            return;
        }
        const options = { courseId: context.value, count: Math.max(3, Math.min(10, Number(count.value) || 5)) };
        const selectedMode = mode;
        const request = { text: source, mode: selectedMode, ...options };
        const requestGeneration = ++generation;
        createTurn(source);
        text.value = '';
        updateCounter();
        if (!navigator.onLine) {
            showError('offline', request);
            return;
        }
        busy = true;
        form.querySelectorAll('button, textarea, select, input').forEach(element => { element.disabled = true; });
        output.setAttribute('aria-busy', 'true');
        output.innerHTML = '<div class="sm-ai-loading" role="status"><span></span><span></span><span></span><p>Thinking it through...</p></div>';
        try {
            const response = await askAI(selectedMode, source, options);
            if (requestGeneration !== generation) return;
            if (!response || !Array.isArray(response.points)) throw new Error('api');
            renderResponse(response, options, selectedMode);
            thread.scrollTop = Math.max(0, activeTurn.offsetTop - thread.offsetTop - 20);
        } catch (error) {
            if (requestGeneration === generation) showError(error.message, request);
        } finally {
            if (requestGeneration === generation) {
                busy = false;
                output.removeAttribute('aria-busy');
                form.querySelectorAll('button, textarea, select, input').forEach(element => { element.disabled = false; });
                text.focus({ preventScroll: true });
            }
        }
    });

    function showError(reason, request) {
        const failedTurn = activeTurn;
        const failedOutput = output;
        failedOutput.innerHTML = '<div class="sm-ai-error" role="alert">' + U.icon('info') + '<h3>' + (reason === 'offline' ? 'You are offline.' : 'Let us try that again.') + '</h3><p>' + (reason === 'offline' ? 'Reconnect, then send your question again.' : U.escape(reason || 'The response could not be completed. Your question is still here.')) + '</p><button type="button" class="sm-button" data-retry>Try again</button></div>';
        failedOutput.querySelector('[data-retry]').addEventListener('click', () => {
            if (busy) return;
            loadPrompt(request);
            failedTurn.remove();
            form.requestSubmit();
        });
    }

    document.querySelectorAll('[data-mode]').forEach(button => button.addEventListener('click', () => setMode(button.dataset.mode)));
    document.querySelectorAll('[data-suggestion]').forEach(button => button.addEventListener('click', () => {
        text.value = button.dataset.suggestion;
        updateCounter();
        text.focus();
    }));
    text.addEventListener('input', updateCounter);
    text.addEventListener('keydown', event => {
        if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
            event.preventDefault();
            form.requestSubmit();
        }
    });
    window.addEventListener('sm:prompt', event => loadPrompt(event.detail));
    window.addEventListener('sm:new-chat', () => {
        generation++;
        busy = false;
        thread.replaceChildren();
        document.body.classList.remove('sm-chat-started');
        form.querySelectorAll('button, textarea, select, input').forEach(element => { element.disabled = false; });
        document.getElementById('sm-ai-input-error').textContent = '';
        text.removeAttribute('aria-invalid');
        text.value = '';
        context.value = '';
        count.value = 5;
        setMode('explain');
        updateCounter();
        text.focus();
    });
    window.addEventListener('sm:change', updateContext);
    updateContext();
    updateCounter();

    // A prompt from Home opens directly in this conversation.
    const preferences = S.preferences();
    if (typeof preferences.draftPrompt === 'string' && preferences.draftPrompt.trim()) {
        loadPrompt({ text: preferences.draftPrompt.slice(0, 4000), mode: preferences.draftMode, courseId: preferences.draftCourseId, count: preferences.draftCount });
        S.setPreferences({ draftPrompt: '', draftMode: '', draftCourseId: '' }).then(() => form.requestSubmit()).catch(error => { document.getElementById('sm-ai-input-error').textContent = error.message; });
    }
}());
