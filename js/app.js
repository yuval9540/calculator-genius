/* ניהול המצב והניווט: מחבר בין התוכן, הלוגיקה, המחשבון והמסכים. */
(function () {
  'use strict';
  const { settings, ui, feedback, intro, basics, units, challenges, levels, certificate, finish } = CONTENT;
  const STORAGE_KEY = 'calculator-genius';
  const $ = (selector) => document.querySelector(selector);

  /* ---------- מצב ---------- */

  // נשמר עד סגירת הלשונית בלבד
  const state = Object.assign(
    { screen: 'intro', introStep: 0, basicsStep: 0, level: null, topic: null, step: 0, progress: {} },
    load()
  );
  // מצב השיעור הנוכחי, לא נשמר
  let lesson = { phase: 'learn', picked: null, exercise: 0, answered: false };

  function load() {
    try { return JSON.parse(sessionStorage.getItem(STORAGE_KEY)) || {}; } catch (e) { return {}; }
  }
  function save() {
    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* בלי שמירה הלומדה עדיין עובדת */ }
  }

  const calculator = new CalculatorView(ui);

  /* ---------- עזרים ---------- */

  const topics = () => levels[state.level].topics;
  const topic = () => topics().find((t) => t.id === state.topic);
  const stepIds = () => Logic.stepsOf(topic());
  const stepId = () => stepIds()[state.step];
  const isChallenge = () => stepId() === 'challenge';
  const unit = () => units[stepId()];
  const exercises = () => (isChallenge() ? challenges[topic().challenge] : unit().exercises);
  const exercise = () => exercises()[lesson.exercise];
  const needed = settings.goodAnswersNeeded;
  const allDone = () => !!state.level && Logic.isLevelDone(state.progress, state.level, topics(), needed);

  function say(text, kind) {
    const bubble = $('#bubble');
    bubble.className = kind || '';
    bubble.textContent = text;
  }

  function focusHeading(scope) {
    const heading = (scope || document).querySelector('[tabindex="-1"]');
    if (heading) heading.focus({ preventScroll: true });
  }

  /* ---------- ציור ---------- */

  function render() {
    calculator.stop();
    if (state.screen === 'finish' && !allDone()) state.screen = state.level ? 'topics' : 'intro';
    if (state.screen === 'topics' && !state.level) state.screen = 'intro';
    save();
    $('#header').innerHTML = state.screen === 'intro' ? '' : Screens.header(state.level);
    ({ intro: renderIntro, basics: renderBasics, topics: renderTopics, finish: renderFinish })[state.screen]();
    focusHeading($('#app'));
    window.scrollTo(0, 0);
  }

  function renderIntro() {
    $('#app').innerHTML = Screens.introScreen(state.introStep);
    say(intro.steps[state.introStep].levels ? ui.certificateRule : ui.greeting);
  }

  function renderBasics() {
    const card = basics.cards[state.basicsStep];
    $('#app').innerHTML = Screens.basicsScreen(state.basicsStep, !!state.level);
    $('.calc-host').append(calculator.element);
    calculator.reset({ power: !card.off });
    calculator.mark(card.point, true);
    say(ui.buddyBasics);
  }

  function renderTopics() {
    $('#app').innerHTML = Screens.topicsScreen(state.level);
    $('.calc-host').append(calculator.element);
    renderTopicList();
    renderLesson();
  }

  function renderTopicList() {
    const items = topics().map((t) => ({
      id: t.id, title: t.title, current: t.id === state.topic,
      done: Logic.isTopicDone(state.progress, state.level, t, needed)
    }));
    $('.topics').innerHTML = Screens.topicList(items, allDone());
  }

  function stepItems() {
    return stepIds().map((id, i) => ({
      title: id === 'challenge' ? ui.challenge : units[id].title,
      done: Logic.isStepDone(state.progress, state.level, state.topic, id, needed),
      current: i === state.step
    }));
  }

  function renderLesson() {
    save();
    const box = $('.lesson');
    if (!state.topic) {
      calculator.reset();
      box.innerHTML = Screens.lessonWelcome();
      say(ui.pickTopic);
      return;
    }
    if (isChallenge()) lesson.phase = 'practice'; // תרגיל מסכם אינו כולל הסבר
    if (lesson.phase === 'learn') {
      calculator.reset();
      box.innerHTML = Screens.learn(stepItems(), unit());
      say(ui.buddyLearn);
    } else if (lesson.phase === 'quiz') {
      box.innerHTML = Screens.quiz(stepItems(), unit(), lesson.picked);
      const right = lesson.picked === unit().quiz.correct;
      if (lesson.picked === null) say(ui.buddyQuiz);
      else say(right ? feedback.quizRight : feedback.quizWrong, right ? 'good' : 'wrong');
    } else {
      calculator.reset({ angle: exercise().start });
      lesson.answered = false;
      box.innerHTML = Screens.practice(stepItems(), isChallenge() ? ui.challenge : unit().title, exercise());
      say(ui.beforeExercise);
    }
    focusHeading(box);
  }

  function renderFinish() {
    $('#app').innerHTML = Screens.finishScreen();
    say(ui.buddyFinish, 'good');
  }

  /* ---------- פעולות ---------- */

  function openStep(index) {
    state.step = index;
    lesson = { phase: 'learn', picked: null, exercise: 0, answered: false };
    renderLesson();
  }

  function openTopic(id) {
    state.topic = id;
    renderTopicList();
    const firstOpen = stepItems().findIndex((s) => !s.done);
    openStep(Math.max(0, firstOpen));
  }

  function checkAnswer() {
    if (lesson.answered) return;
    const ex = exercise();
    const result = Logic.classify(ex, $('#answer').value, calculator.machine.history, settings.tolerance);
    const stay = result.kind === 'empty' || result.kind === 'invalid';
    if (!stay) {
      lesson.answered = true;
      $('#answer').readOnly = true;
      $('.answer .button').hidden = true;
    }
    if (result.kind === 'good') {
      const key = Logic.stepKey(state.level, state.topic, stepId());
      state.progress[key] = (state.progress[key] || 0) + 1;
      save();
      renderTopicList();
      $('.steps').children[state.step].classList.add('done');
    }
    $('.verdict').innerHTML = Screens.verdict(result, ex, {
      hasHarder: Logic.hasHarder(exercises(), lesson.exercise),
      topicDone: Logic.isTopicDone(state.progress, state.level, topic(), needed),
      hasNextTopic: !!nextOpenTopic(),
      allDone: allDone()
    });
    say(feedback[result.kind], stay ? 'partial' : result.kind);
    if (stay) $('#answer').focus();
    else {
      const next = $('.verdict .actions .button');
      if (next) next.focus({ preventScroll: true });
      $('.verdict').scrollIntoView({ block: 'nearest' });
    }
  }

  function nextOpenTopic() {
    return topics().find((t) => !Logic.isTopicDone(state.progress, state.level, t, needed));
  }

  function playDemo(trigger) {
    if (trigger.dataset.playing) { calculator.stop(); return; }
    let keys, options = {};
    if (state.screen === 'basics') {
      keys = basics.cards[state.basicsStep].keys;
      options = { power: !basics.cards[state.basicsStep].off };
    } else if (lesson.phase === 'practice') {
      keys = exercise().keys;
      options = { angle: exercise().start };
    } else keys = unit().demo.keys;

    calculator.reset(options);
    trigger.dataset.playing = 'yes';
    trigger.textContent = ui.stopDemo;
    const caps = [...document.querySelectorAll('.cap')];
    if (window.innerWidth <= 760) calculator.element.scrollIntoView({ block: 'center' });
    calculator.play(keys, settings.demoSpeed,
      (i) => caps.forEach((c) => c.classList.toggle('now', i >= +c.dataset.from && i <= +c.dataset.to)),
      () => {
        caps.forEach((c) => c.classList.remove('now'));
        delete trigger.dataset.playing;
        trigger.textContent = ui.playDemo;
      });
  }

  const actions = {
    go(value) { state.screen = value; if (value === 'intro') state.introStep = 0; if (value === 'basics') state.basicsStep = 0; render(); },
    intro(value) { state.introStep = +value; render(); },
    level(value) {
      if (state.level !== value) state.topic = null;
      state.level = value;
      state.screen = 'basics';
      state.basicsStep = 0;
      render();
    },
    basics(value) { state.basicsStep = +value; render(); },
    startTopics() {
      state.screen = state.level ? 'topics' : 'intro';
      if (!state.level) state.introStep = intro.steps.length - 1;
      render();
    },
    topic: openTopic,
    step(value) { openStep(+value); },
    learn() { lesson.phase = 'learn'; renderLesson(); },
    quiz() { lesson.phase = 'quiz'; lesson.picked = null; renderLesson(); },
    pick(value) { lesson.picked = +value; renderLesson(); },
    practice() { lesson.phase = 'practice'; renderLesson(); },
    more(harder) { lesson.exercise = Logic.nextExercise(exercises(), lesson.exercise, !!harder); lesson.phase = 'practice'; renderLesson(); },
    nextStep() {
      const items = stepItems();
      const later = items.findIndex((s, i) => i > state.step && !s.done);
      openStep(later >= 0 ? later : items.findIndex((s) => !s.done));
    },
    nextTopic() { openTopic(nextOpenTopic().id); },
    download() { Certificate.download($('.certificate'), finish.fileName); }
  };

  document.addEventListener('click', (e) => {
    const target = e.target.closest('[data-action]');
    if (!target) return;
    if (target.dataset.action === 'demo') playDemo(target);
    else actions[target.dataset.action](target.dataset.value);
  });

  document.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (e.target.matches('.answer')) { checkAnswer(); return; }
    const name = $('#name').value.trim();
    if (!name) { say(feedback.empty, 'partial'); return; }
    const canvas = $('.certificate');
    await Certificate.draw(canvas, certificate, {
      name, levelName: levels[state.level].name, date: new Date().toLocaleDateString('he-IL')
    });
    canvas.setAttribute('aria-label', `${certificate.title}: ${name}`);
    $('.issued').hidden = false;
    $('.issue').hidden = true;
    $('.issued .button').focus();
  });

  $('#buddy-image').src = ASSETS.character;
  $('#buddy-image').alt = ui.buddyName;
  if (!levels[state.level]) state.level = null;
  if (state.level && state.topic && !topic()) state.topic = null;
  render();
})();
