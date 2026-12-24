const test = require('node:test');
const assert = require('node:assert');
const { Machine } = require('../js/machine.js');

const run = (keys, options) => new Machine(options).run(keys);
const value = (keys, options) => {
  const m = run(keys, options);
  assert.notStrictEqual(m.screen, 'error', keys + ' -> ' + m.error);
  return m.history[m.history.length - 1].value;
};
const close = (keys, expected, options) =>
  assert.ok(Math.abs(value(keys, options) - expected) < 1e-8, `${keys} -> ${value(keys, options)} (${expected})`);

test('סדר פעולות וסוגריים', () => {
  close('2 + 3 * 4 =', 14);
  close('( 2 + 3 ) * 4 =', 20);
  close('neg 3 sq =', -9);
  close('( neg 3 ) sq =', 9);
  close('6 / 2 ( 1 + 2 ) =', 1); // כפל מושמט קודם לחילוק
  close('1 / 2 pi =', 1 / (2 * Math.PI));
  close('5 * neg 3 =', -15);
  close('2 pow 3 ) pow 2 ) =', 64);
  close('sqrt 9 + 16 =', 5); // סוגר חסר נסגר בסוף
  close('sqrt 9 ) + 16 =', 19);
});

test('פונקציות', () => {
  close('240 - 15 % =', 239.85);
  close('5 fact =', 120);
  close('5 nCr 2 =', 10);
  close('5 nPr 2 =', 20);
  close('3 root 27 =', 3);
  close('cbrt neg 8 =', -2);
  close('log 2 , 8 =', 3);
  close('log 1000 =', 3);
  close('ln e =', 1);
  close('2 exp neg 3 =', 0.002);
  close('ddx X cube , 2 ) =', 12);
  close('int X sq , 0 , 3 ) =', 9);
  close('1 frac 2 + 1 frac 3 =', 5 / 6);
  close('2 frac 1 frac 2 =', 2.5);
});

test('מעלות ורדיאנים', () => {
  close('sin 30 =', 0.5);
  close('sin 180 =', 0);
  close('setup 4 sin pi / 6 =', 0.5);
  close('asin 0.5 =', 30);
  close('sin 30 =', Math.sin(30), { angle: 'R' });
});

test('שגיאות', () => {
  assert.strictEqual(run('5 / 0 =').error, 'Math ERROR');
  assert.strictEqual(run('sqrt neg 4 =').error, 'Math ERROR');
  assert.strictEqual(run('tan 90 =').error, 'Math ERROR');
  assert.strictEqual(run('5 + * 2 =').error, 'Syntax ERROR');
  const m = run('5 + * 2 = left');
  assert.strictEqual(m.screen, 'expr');
  assert.strictEqual(m.line.tokens.length, 4);
});

test('Ans, זיכרון, היסטוריה ו-CALC', () => {
  close('4 + 5 = * 2 =', 18);
  close('7 = 3 + ans =', 10);
  close('6 * 7 sto neg A + 1 =', 43);
  close('5 = 8 = up up =', 5);
  close('X sq + 1 calc 3 =', 10);
  close('X * Y calc 3 = 4 =', 12);
  close('12 del 5 =', 15);
});

test('EQN', () => {
  const q = run('mode 5 3 1 = neg 5 = 6 = = =');
  assert.deepStrictEqual(q.history.map((h) => h.value), [3, 2]);
  assert.strictEqual(q.history[0].mode, 'EQN');
  const s = run('mode 5 1 1 = 1 = 5 = 1 = neg 1 = 1 = = =');
  assert.deepStrictEqual(s.history.map((h) => h.value), [3, 2]);
  assert.match(run('mode 5 3 1 = 2 = 5 = =').display().value, /i$/);
  assert.strictEqual(run('mode 5 1 1 = 1 = 1 = 1 = 1 = 2 = =').error, 'Math ERROR');
  close('mode 5 3 1 = neg 5 = 6 = = mode 1 2 + 2 =', 4);
});

test('STAT', () => {
  const data = 'mode 3 1 2 = 4 = 4 = 4 = 5 = 5 = 7 = 9 = ac ';
  close(data + 'stat 4 1 =', 8);
  close(data + 'stat 4 2 =', 5);
  close(data + 'stat 4 3 =', 2);
  close(data + 'stat 4 4 =', Math.sqrt(32 / 7));
});

test('תצוגה', () => {
  const shown = (k) => run(k).display().result;
  assert.strictEqual(shown('1 / 3 ='), '0.3333333333');
  assert.strictEqual(shown('1 / 3 = sd'), '1⌟3');
  assert.strictEqual(shown('1 frac 2 + 1 frac 3 ='), '5⌟6');
  assert.strictEqual(shown('1 / 200 ='), '5×10⁻³');
  assert.strictEqual(shown('0.1 + 0.2 ='), '0.3');
  assert.strictEqual(shown('neg 5 ='), '−5');
});
