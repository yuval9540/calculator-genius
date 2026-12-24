/*
 * הלוגיקה הלימודית: בדיקת תשובה, סיווג פידבק, בחירת התרגיל הבא ותנאי סיום.
 * פונקציות טהורות, ללא DOM.
 */
(function (root) {
  'use strict';
  const Machine = (root.CalcMachine || require('./machine.js')).Machine;

  /* ---------- קריאת התשובה ---------- */

  // מחזיר רשימת פירושים אפשריים למספר שהוקלד (1,020 יכול להיות אלף או עשרוני)
  function parseAnswer(text) {
    const clean = String(text).trim()
      .replace(/[\u200e\u200f\u2066-\u2069\s₪°]/g, '')
      .replace(/[−–]/g, '-')
      .replace(/^[a-zA-Z]=/, '');
    const number = (s) => (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN);
    const readings = [];
    const add = (x) => { if (isFinite(x)) readings.push(x); };
    const parts = clean.split('/');
    if (parts.length === 2) add(number(parts[0].replace(',', '.')) / number(parts[1].replace(',', '.')));
    else if (parts.length === 1) {
      add(number(clean.replace(',', '.')));
      if (/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(clean)) add(number(clean.replace(/,/g, '')));
    }
    return readings;
  }

  const near = (a, b, tol) => Math.abs(a - b) <= tol + 1e-12;

  /* ---------- מה קרה במחשבון ---------- */

  // הקלדת מספר בודד ו-= אינה נחשבת חישוב
  const isRealCalculation = (entry) =>
    entry.mode === 'EQN' || entry.tokens.some((t) => !/^([0-9.]|neg|[-+()])$/.test(t)) ||
    entry.tokens.some((t, i) => i > 0 && (t === '+' || t === '-') && /^([0-9.]|\))$/.test(entry.tokens[i - 1]));

  function lastValue(keys, start) {
    const m = new Machine({ angle: start }).run(keys);
    const last = m.history[m.history.length - 1];
    return last ? last.value : NaN;
  }

  /*
   * סיווג התשובה:
   *   empty / invalid – נשארים בתרגיל
   *   good    – תשובה נכונה וחישוב מתאים במחשבון
   *   partial – תשובה נכונה בלי חישוב מתאים  (reason: 'noCalc' | 'mode')
   *   wrong   – תשובה שגויה  (trap: הסבר לטעות מוכרת, או reason: 'copied' | 'noCalc' | 'otherCalc')
   */
  function classify(exercise, text, history, defaultTolerance) {
    if (!String(text).trim()) return { kind: 'empty' };
    const readings = parseAnswer(text);
    if (!readings.length) return { kind: 'invalid' };

    const tol = exercise.tol || defaultTolerance;
    const target = exercise.calc === undefined ? exercise.ans : exercise.calc;
    const calculations = history.filter(isRealCalculation);
    const matching = calculations.filter((h) => near(h.value, target, tol));
    const proper = matching.filter((h) => !exercise.mode || h.mode === exercise.mode);

    if (readings.some((x) => near(x, exercise.ans, tol))) {
      if (proper.length) return { kind: 'good' };
      return { kind: 'partial', reason: matching.length ? 'mode' : 'noCalc' };
    }

    const trap = (exercise.traps || []).find((t) => {
      const value = lastValue(t.keys, exercise.start);
      return readings.some((x) => near(x, value, Math.max(tol, 0.006)));
    });
    if (trap) return { kind: 'wrong', trap: trap.say };
    if (proper.length && exercise.calc === undefined) return { kind: 'wrong', reason: 'copied' };
    return { kind: 'wrong', reason: calculations.length ? 'otherCalc' : 'noCalc' };
  }

  /* ---------- בחירת התרגיל הבא ---------- */

  // harder: אחרי הצלחה עולים רמה; אחרת נשארים באותה רמה עם תרגיל אחר
  function nextExercise(exercises, current, harder) {
    const others = exercises.map((e, i) => i).filter((i) => i !== current);
    if (!others.length) return current;
    const level = (i) => exercises[i].level || 3;
    const after = (list) => list.find((i) => i > current) || list[0];
    const same = others.filter((i) => level(i) === level(current));
    if (harder) {
      const up = others.filter((i) => level(i) > level(current));
      return up.length ? up[0] : after(same.length ? same : others);
    }
    if (same.length) return after(same);
    const down = others.filter((i) => level(i) < level(current));
    return after(down.length ? down : others);
  }

  const hasHarder = (exercises, current) =>
    exercises.some((e) => (e.level || 3) > (exercises[current].level || 3));

  /* ---------- התקדמות ---------- */

  const stepsOf = (topic) => topic.units.concat('challenge');
  const stepKey = (level, topicId, step) => level + ':' + topicId + ':' + step;

  function isStepDone(progress, level, topicId, step, needed) {
    return (progress[stepKey(level, topicId, step)] || 0) >= needed;
  }
  function isTopicDone(progress, level, topic, needed) {
    return stepsOf(topic).every((s) => isStepDone(progress, level, topic.id, s, needed));
  }
  function doneTopics(progress, level, topics, needed) {
    return topics.filter((t) => isTopicDone(progress, level, t, needed)).length;
  }
  const isLevelDone = (progress, level, topics, needed) =>
    doneTopics(progress, level, topics, needed) === topics.length;

  const api = { parseAnswer, classify, nextExercise, hasHarder, stepsOf, stepKey, isStepDone, isTopicDone, doneTopics, isLevelDone };
  root.Logic = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
