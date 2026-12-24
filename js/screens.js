/*
 * תבניות המסכים: מקבלות נתונים ומחזירות HTML. אין כאן מצב ואין החלטות.
 * לחיצות מטופלות ב-app.js לפי data-action.
 */
(function (root) {
  'use strict';
  const { ui, feedback, intro, basics, finish, levels } = CONTENT;

  /* ---------- עיצוב טקסט ---------- */

  const escape = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function math(source) {
    let s = source.replace(/\^\{([^{}]*)\}/g, '<sup>$1</sup>').replace(/_\{([^{}]*)\}/g, '<sub>$1</sub>');
    const fraction = /\[([^[\]|]*)\|([^[\]|]*)\]/;
    while (fraction.test(s)) {
      s = s.replace(fraction, '<span class="fraction"><span>$1</span><span class="sr"> / </span><span>$2</span></span>');
    }
    return `<span class="math">${s}</span>`;
  }

  // `נוסחה` ו-**הדגשה**
  function rich(text) {
    return escape(text)
      .replace(/`([^`]*)`/g, (_, m) => math(m))
      .replace(/\*\*([^*]*)\*\*/g, '<b><bdi>$1</bdi></b>');
  }

  const button = (action, label, kind, value) =>
    `<button type="button" class="button ${kind || ''}" data-action="${action}" ${value === undefined ? '' : `data-value="${value}"`}>${label}</button>`;

  const keysHtml = (sequence) => `<div><p class="keys-title">${ui.keysTitle}</p><div class="keys">` +
    keyCaps(sequence).map((c) => `<span class="cap ${c.kind}" data-from="${c.from}" data-to="${c.to}">${escape(c.label)}</span>`).join('') + '</div></div>';

  const demoButton = () => button('demo', ui.playDemo, 'secondary small');

  /* ---------- כותרת עליונה ---------- */

  function header(level) {
    return `<strong>${ui.appTitle}</strong>${level ? `<span>${levels[level].name}</span>` : ''}
      <nav><button type="button" class="link" data-action="go" data-value="basics">${ui.basics}</button>
      <button type="button" class="link" data-action="go" data-value="intro">${ui.home}</button></nav>`;
  }

  /* ---------- פתיחה ---------- */

  function introScreen(index) {
    const step = intro.steps[index];
    let body = '';
    if (step.text) body += `<p>${rich(step.text)}</p>`;
    if (step.list) body += `<ul>${step.list.map((x) => `<li>${rich(x)}</li>`).join('')}</ul>`;
    if (step.examples) {
      body += `<table class="examples"><tr>${step.columns.map((h) => `<th>${h}</th>`).join('')}</tr>${step.examples.map((e) =>
        `<tr><td>${rich(e.did)}</td><td>${rich(e.instead)}</td><td>${rich(e.cost)}</td></tr>`).join('')}</table>`;
    }
    if (step.note) body += `<p class="note">${step.note}</p>`;
    if (step.levels) body += `<div class="levels">${Object.keys(levels).map((l) => button('level', levels[l].name, '', l)).join('')}</div>`;
    const last = index === intro.steps.length - 1;
    return `<div class="center"><h1 tabindex="-1">${intro.title}</h1><p class="subtitle">${intro.subtitle}</p>
      <div class="panel"><h2>${step.heading}</h2>${body}</div>
      <div class="actions">${last ? '' : button('intro', index ? ui.next : ui.start, '', index + 1)}
      ${index ? button('intro', ui.back, 'secondary', index - 1) : ''}
      ${last ? '' : `<button type="button" class="link" data-action="intro" data-value="${intro.steps.length - 1}">${intro.skip}</button>`}</div></div>`;
  }

  /* ---------- יישור קו ---------- */

  function basicsScreen(index, hasLevel) {
    const card = basics.cards[index], last = index === basics.cards.length - 1;
    return `<div class="basics"><h1 tabindex="-1">${basics.title}</h1>
      <div class="panel card"><h2>${card.title}</h2><p>${rich(card.text)}</p>
      <div class="actions">${last ? button('startTopics', ui.start) : button('basics', ui.next, '', index + 1)}
      ${demoButton()}
      ${index ? button('basics', ui.back, 'secondary small', index - 1) : ''}
      <span class="note">${index + 1} / ${basics.cards.length}</span>
      ${hasLevel && !last ? `<button type="button" class="link" data-action="startTopics">${ui.skipBasics}</button>` : ''}</div></div>
      <div class="calc-host arrows"></div></div>`;
  }

  /* ---------- מסך הנושאים ---------- */

  function topicsScreen(level) {
    return `<div class="workspace"><h1 tabindex="-1">${ui.levelTitle.replace('{level}', levels[level].name)}</h1>
      <nav class="topics" aria-label="${ui.topicsTitle}"></nav>
      <div class="calc-host"></div><section class="panel lesson"></section></div>`;
  }

  // items: [{ id, title, done, current }]
  function topicList(items, allDone) {
    const done = items.filter((t) => t.done).length;
    return `<h2>${ui.topicsTitle}</h2><ul>${items.map((t) =>
      `<li><button type="button" class="topic" data-action="topic" data-value="${t.id}" aria-current="${t.current}">${escape(t.title)}
        <span class="tick ${t.done ? 'done' : ''}">${t.done ? '✓<span class="sr">${ui.done}</span>' : ''}</span></button></li>`).join('')}</ul>
      <p class="note">${ui.progress.replace('{done}', done).replace('{total}', items.length)}</p>
      ${allDone ? button('go', ui.finish, '', 'finish') : ''}`;
  }

  const lessonWelcome = () => `<h2>${ui.pickTopic}</h2><p>${ui.certificateRule}</p>`;

  // steps: [{ title, done, current }]
  const stepsBar = (steps) => `<div class="steps">${steps.map((s, i) =>
    `<button type="button" class="step ${s.done ? 'done' : ''}" data-action="step" data-value="${i}" aria-current="${s.current}">${escape(s.title)}</button>`).join('')}</div>`;

  function learn(steps, unit) {
    return `${stepsBar(steps)}<h2 tabindex="-1">${escape(unit.title)}</h2>
      <ul class="points">${unit.learn.map((x) => `<li>${rich(x)}</li>`).join('')}</ul>
      <div class="example">${rich(unit.example)}</div>${keysHtml(unit.demo.keys)}
      <div class="actions">${button('quiz', ui.next)}${demoButton()}</div>`;
  }

  // picked: האפשרות שנבחרה, או null
  function quiz(steps, unit, picked) {
    const q = unit.quiz, right = picked === q.correct;
    return `${stepsBar(steps)}<h2 tabindex="-1">${ui.quizTitle}</h2><p class="question">${rich(q.q)}</p>
      <div class="options">${q.options.map((o, i) =>
        `<button type="button" class="option ${i === picked ? (right ? 'right' : 'miss') : ''}" data-action="pick" data-value="${i}" ${right ? 'disabled' : ''}>${rich(o)}</button>`).join('')}</div>
      ${picked === null ? '' : `<div class="result ${right ? 'good' : 'wrong'}"><h3>${right ? feedback.quizRight : feedback.quizWrong}</h3>${right ? `<p>${rich(q.why)}</p>` : ''}</div>`}
      <div class="actions">${right ? button('practice', ui.practice) : ''}${button('learn', ui.back, 'secondary')}</div>`;
  }

  function practice(steps, title, exercise) {
    return `${stepsBar(steps)}<h2 tabindex="-1">${escape(title)}</h2><p class="prompt">${ui.beforeExercise}</p>
      <p class="question">${rich(exercise.q)}</p>
      <form class="answer"><div class="field"><label for="answer">${ui.answerLabel}</label>
      <input id="answer" type="text" autocomplete="off" inputmode="text"></div>
      <button class="button" type="submit">${ui.check}</button></form><div class="verdict"></div>`;
  }

  const theWay = (exercise) => `<h3>${ui.theWay}</h3>${keysHtml(exercise.keys)}<div>${demoButton()}</div>`;

  // extra: { hasHarder, topicDone, hasNextTopic, allDone }
  function verdict(result, exercise, extra) {
    if (result.kind === 'empty' || result.kind === 'invalid') return `<p class="result partial">${feedback[result.kind]}</p>`;
    if (result.kind === 'good') {
      const next = extra.allDone ? button('go', ui.finish, '', 'finish')
        : extra.topicDone ? (extra.hasNextTopic ? button('nextTopic', ui.backToTopics) : '')
          : button('nextStep', ui.nextSkill);
      return `<div class="result good"><h3>${feedback.good}</h3><p>${rich(exercise.why)}</p>
        ${extra.topicDone ? `<p><b>${ui.topicDone}</b></p>` : ''}</div>
        <div class="actions">${next}${button('more', extra.hasHarder ? ui.more : ui.moreSame, 'secondary', 1)}</div>`;
    }
    if (result.kind === 'partial') {
      return `<div class="result partial"><h3>${result.reason === 'mode' ? feedback.partialMode : feedback.partialWhy}</h3>${theWay(exercise)}</div>
        <div class="actions">${button('more', ui.understood)}</div>`;
    }
    return `<div class="result wrong"><h3>${ui.calcMistake}</h3><p>${rich(result.trap || feedback[result.reason])}</p>
      <h3>${ui.mathWay}</h3><p>${rich(exercise.why)}</p>${theWay(exercise)}</div>
      <div class="actions">${button('more', ui.understood)}</div>`;
  }

  /* ---------- סיום ---------- */

  function finishScreen() {
    return `<div class="center finish"><h1 tabindex="-1">${finish.title}</h1><p class="subtitle">${finish.text}</p>
      <form class="panel issue"><div class="field"><label for="name">${finish.nameLabel}</label>
      <input id="name" type="text" maxlength="40" autocomplete="off" required></div>
      <p class="note">${finish.namePrivacy}</p><button class="button" type="submit">${finish.issue}</button></form>
      <div class="issued" hidden><canvas class="certificate" role="img"></canvas>
      <div class="actions" style="justify-content:center;margin-top:18px">${button('download', finish.download)}</div></div>
      <div class="actions">${button('go', finish.restart, 'secondary small', 'intro')}</div></div>`;
  }

  root.Screens = { header, introScreen, basicsScreen, topicsScreen, topicList, lessonWelcome, learn, quiz, practice, verdict, finishScreen };
})(window);
