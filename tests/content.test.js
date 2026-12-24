// מוודא שכל תרגיל, הדגמה וטעות אופיינית בקובץ התוכן באמת נותנים במחשבון את מה שכתוב
const test = require('node:test');
const assert = require('node:assert');
const CONTENT = require('../js/content.js');
const { Machine } = require('../js/machine.js');
const Logic = require('../js/logic.js');

const TOL = CONTENT.settings.tolerance;

function simulate(keys, start) {
  const m = new Machine({ angle: start }).run(keys);
  assert.notStrictEqual(m.screen, 'error', `${keys} -> ${m.error}`);
  assert.ok(m.history.length, 'אין תוצאה: ' + keys);
  return m.history;
}
const last = (h) => h[h.length - 1].value;

const groups = Object.entries(CONTENT.units).map(([id, u]) => [id, u.exercises])
  .concat(Object.entries(CONTENT.challenges));

for (const [id, exercises] of groups) {
  test('תרגילים: ' + id, () => {
    assert.ok(exercises.length >= 2, 'צריך לפחות שתי גרסאות');
    exercises.forEach((ex) => {
      const history = simulate(ex.keys, ex.start);
      const target = ex.calc === undefined ? ex.ans : ex.calc;
      assert.ok(Math.abs(last(history) - target) < 1e-4, `${ex.q}\n${ex.keys} -> ${last(history)}, רשום ${target}`);
      assert.strictEqual(Logic.classify(ex, String(ex.ans), history, TOL).kind, 'good', ex.q);
      assert.strictEqual(Logic.classify(ex, String(ex.ans), [], TOL).kind, 'partial', ex.q);
      (ex.traps || []).forEach((trap) => {
        const wrong = last(simulate(trap.keys, ex.start));
        const verdict = Logic.classify(ex, wrong.toFixed(6), [], TOL);
        assert.strictEqual(verdict.kind, 'wrong', `הטעות זהה לתשובה: ${ex.q} / ${trap.keys}`);
        assert.strictEqual(verdict.trap, trap.say, `טעות אחרת נתפסה: ${ex.q} / ${trap.keys}`);
      });
    });
  });
}

test('הדגמות וחידונים', () => {
  Object.entries(CONTENT.units).forEach(([id, u]) => {
    assert.ok(Math.abs(last(simulate(u.demo.keys)) - u.demo.result) < 1e-6, `${id}: ${last(simulate(u.demo.keys))}`);
    assert.ok(u.quiz.options[u.quiz.correct], id);
  });
  CONTENT.basics.cards.forEach((c) => new Machine({ power: !c.off }).run(c.keys));
});

test('כל הנושאים מפנים ליחידות קיימות', () => {
  Object.values(CONTENT.levels).forEach((level) => {
    assert.ok(level.topics.length >= 4 && level.topics.length <= 5);
    level.topics.forEach((t) => {
      t.units.forEach((u) => assert.ok(CONTENT.units[u], u));
      assert.ok(CONTENT.challenges[t.challenge], t.challenge);
    });
  });
});
