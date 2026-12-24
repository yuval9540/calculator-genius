const test = require('node:test');
const assert = require('node:assert');
const Logic = require('../js/logic.js');
const { Machine } = require('../js/machine.js');

const history = (keys) => new Machine().run(keys).history;
const ex = { ans: 4, keys: '( 18 + 6 ) / 6 =', traps: [{ keys: '18 + 6 / 6 =', say: 'סוגריים' }] };
const classify = (text, keys, e) => Logic.classify(e || ex, text, keys ? history(keys) : [], 0.006);

test('קריאת תשובות', () => {
  assert.deepStrictEqual(Logic.parseAnswer(' 3.5 '), [3.5]);
  assert.deepStrictEqual(Logic.parseAnswer('3,5'), [3.5]);
  assert.deepStrictEqual(Logic.parseAnswer('−7/2'), [-3.5]);
  assert.deepStrictEqual(Logic.parseAnswer('x=4'), [4]);
  assert.deepStrictEqual(Logic.parseAnswer('1,020.29'), [1020.29]);
  assert.deepStrictEqual(Logic.parseAnswer('1,020'), [1.02, 1020]);
  assert.deepStrictEqual(Logic.parseAnswer('שלוש'), []);
  assert.deepStrictEqual(Logic.parseAnswer('1/0'), []);
});

test('טבלת הפידבק', () => {
  assert.strictEqual(classify('').kind, 'empty');
  assert.strictEqual(classify('abc').kind, 'invalid');
  assert.strictEqual(classify('4', '( 18 + 6 ) / 6 =').kind, 'good');
  assert.deepStrictEqual(classify('4'), { kind: 'partial', reason: 'noCalc' });
  assert.deepStrictEqual(classify('4', '4 ='), { kind: 'partial', reason: 'noCalc' }); // הקלדת התשובה אינה חישוב
  assert.deepStrictEqual(classify('4', '5 + 5 ='), { kind: 'partial', reason: 'noCalc' });
  assert.deepStrictEqual(classify('19', '18 + 6 / 6 ='), { kind: 'wrong', trap: 'סוגריים' });
  assert.deepStrictEqual(classify('5', '( 18 + 6 ) / 6 ='), { kind: 'wrong', reason: 'copied' });
  assert.deepStrictEqual(classify('5'), { kind: 'wrong', reason: 'noCalc' });
  assert.deepStrictEqual(classify('5', '2 * 3 ='), { kind: 'wrong', reason: 'otherCalc' });
});

test('חישוב בשלבים ומצב נדרש', () => {
  assert.strictEqual(classify('4', '18 + 6 = / 6 =').kind, 'good');
  const eqn = { ans: 3, mode: 'EQN' };
  assert.strictEqual(classify('3', 'mode 5 3 1 = neg 5 = 6 = =', eqn).kind, 'good');
  assert.deepStrictEqual(classify('3', '6 / 2 =', eqn), { kind: 'partial', reason: 'mode' });
});

test('בחירת התרגיל הבא', () => {
  const list = [{ level: 1 }, { level: 1 }, { level: 2 }];
  assert.strictEqual(Logic.nextExercise(list, 0, false), 1);
  assert.strictEqual(Logic.nextExercise(list, 1, false), 0);
  assert.strictEqual(Logic.nextExercise(list, 0, true), 2);
  assert.notStrictEqual(Logic.nextExercise(list, 2, false), 2);
  assert.strictEqual(Logic.nextExercise([{}, {}], 0, false), 1);
});

test('תנאי סיום', () => {
  const topics = [{ id: 't', units: ['a'] }];
  const progress = { '3:t:a': 1 };
  assert.strictEqual(Logic.isLevelDone(progress, 3, topics, 1), false);
  progress['3:t:challenge'] = 1;
  assert.strictEqual(Logic.isLevelDone(progress, 3, topics, 1), true);
  assert.strictEqual(Logic.isLevelDone(progress, 4, topics, 1), false);
});
