/*
 * "המוח" של המחשבון: מקבל לחיצות מקשים, מנהל מצבים ותפריטים, ורושם היסטוריית חישובים.
 * ללא DOM, ולכן אפשר להריץ כאן כל רצף הקשות גם בבדיקות.
 */
(function (root) {
  'use strict';
  const Engine = root.CalcEngine || require('./engine.js');

  // פריסת המקשים. t = סימן שנכנס לביטוי, do = פעולה, na = קיים במכשיר אך לא נדרש כאן
  const na = (label) => ({ label, do: 'na' });
  const KEYS = {
    shift: { label: 'SHIFT', do: 'shift' },
    alpha: { label: 'ALPHA', do: 'alpha' },
    up: { label: '▲', do: 'up' }, down: { label: '▼', do: 'down' },
    left: { label: '◀', do: 'left' }, right: { label: '▶', do: 'right' },
    mode: { label: 'MODE', do: 'mode', shift: { label: 'SETUP', do: 'setup' } },
    on: { label: 'ON', do: 'on' },
    calc: { label: 'CALC', do: 'calc', shift: na('SOLVE') },
    int: { label: '∫dx', t: '∫(', shift: { label: 'd/dx', t: 'd/dx(' } },
    inv: { label: 'x⁻¹', t: '⁻¹', shift: { label: 'x!', t: '!' } },
    logb: { label: 'log▫', t: 'log(', shift: na('Σ') },
    frac: { label: '▫/▫', t: '⌟' },
    sqrt: { label: '√', t: '√(', shift: { label: '³√', t: '³√(' } },
    sq: { label: 'x²', t: '²', shift: { label: 'x³', t: '³' } },
    pow: { label: 'xʸ', t: '^(', shift: { label: 'ʸ√x', t: 'ˣ√(' } },
    log: { label: 'log', t: 'log(', shift: { label: '10ˣ', t: '10^(' } },
    ln: { label: 'ln', t: 'ln(', shift: { label: 'eˣ', t: 'e^(' } },
    neg: { label: '(−)', t: 'neg', alpha: { label: 'A', t: 'A' } },
    dms: { label: '°ʼʼʼ', do: 'na', alpha: { label: 'B', t: 'B' } },
    hyp: { label: 'hyp', do: 'na', shift: { label: 'Abs', t: 'Abs(' }, alpha: { label: 'C', t: 'C_' } },
    sin: { label: 'sin', t: 'sin(', shift: { label: 'sin⁻¹', t: 'sin⁻¹(' }, alpha: { label: 'D', t: 'D' } },
    cos: { label: 'cos', t: 'cos(', shift: { label: 'cos⁻¹', t: 'cos⁻¹(' }, alpha: { label: 'E', t: 'E_' } },
    tan: { label: 'tan', t: 'tan(', shift: { label: 'tan⁻¹', t: 'tan⁻¹(' }, alpha: { label: 'F', t: 'F' } },
    rcl: { label: 'RCL', do: 'rcl', shift: { label: 'STO', do: 'sto' } },
    eng: { label: 'ENG', do: 'na' },
    '(': { label: '(', t: '(', shift: { label: '%', t: '%' } },
    ')': { label: ')', t: ')', shift: { label: ',', t: ',' }, alpha: { label: 'X', t: 'X' } },
    sd: { label: 'S⇔D', do: 'sd', alpha: { label: 'Y', t: 'Y' } },
    mplus: { label: 'M+', do: 'mplus', shift: { label: 'M−', do: 'mminus' }, alpha: { label: 'M', t: 'M' } },
    7: { label: '7', t: '7' }, 8: { label: '8', t: '8' },
    9: { label: '9', t: '9', shift: { label: 'CLR', do: 'clr' } },
    del: { label: 'DEL', do: 'del' },
    ac: { label: 'AC', do: 'ac', shift: { label: 'OFF', do: 'off' } },
    4: { label: '4', t: '4' }, 5: { label: '5', t: '5' }, 6: { label: '6', t: '6' },
    '*': { label: '×', t: '*', shift: { label: 'nPr', t: 'nPr' } },
    '/': { label: '÷', t: '/', shift: { label: 'nCr', t: 'nCr' } },
    1: { label: '1', t: '1', shift: { label: 'STAT', do: 'stat' } },
    2: { label: '2', t: '2' }, 3: { label: '3', t: '3' },
    '+': { label: '+', t: '+' }, '-': { label: '−', t: '-' },
    0: { label: '0', t: '0' }, '.': { label: '.', t: '.' },
    exp: { label: '×10ˣ', t: 'E', shift: { label: 'π', t: 'π' }, alpha: { label: 'e', t: 'e' } },
    ans: { label: 'Ans', t: 'Ans' },
    '=': { label: '=', do: 'equals' }
  };

  // קיצורים לכתיבת רצפי הקשות בקובץ התוכן
  const ALIASES = {
    '%': 'shift (', ',': 'shift )', X: 'alpha )', Y: 'alpha sd', A: 'alpha neg', B: 'alpha dms',
    pi: 'shift exp', e: 'alpha exp', asin: 'shift sin', acos: 'shift cos', atan: 'shift tan',
    cbrt: 'shift sqrt', root: 'shift pow', cube: 'shift sq', fact: 'shift inv',
    nPr: 'shift *', nCr: 'shift /', ddx: 'shift int', epow: 'shift ln',
    stat: 'shift 1', setup: 'shift mode', sto: 'shift rcl'
  };

  const TOKEN_TEXT = { '*': '×', '/': '÷', neg: '−', '-': '−', E: '×10^', nCr: 'C', nPr: 'P', C_: 'C', E_: 'E' };
  const tokenText = (t) => TOKEN_TEXT[t] || t;

  // "240 * ( 1 - 15 % ) =" -> רשימת מקשים פיזיים
  function expandKeys(sequence) {
    const out = [];
    sequence.trim().split(/\s+/).forEach((word) => {
      if (/^[0-9.]+$/.test(word)) out.push(...word);
      else if (ALIASES[word]) out.push(...ALIASES[word].split(' '));
      else if (KEYS[word]) out.push(word);
      else throw new Error('מקש לא מוכר: ' + word);
    });
    return out;
  }

  const MENUS = {
    mode: { lines: ['1:COMP   2:CMPLX', '3:STAT   4:BASE-N', '5:EQN    6:MATRIX', '7:TABLE  8:VECTOR'], picks: { 1: 'comp', 3: 'statType', 5: 'eqnType' } },
    setup: { lines: ['1:MthIO  2:LineIO', '3:Deg    4:Rad', '5:Gra    6:Fix', '7:Sci    8:Norm'], picks: { 2: 'close', 3: 'deg', 4: 'rad', 5: 'gra' } },
    eqnType: { lines: ['1:anX+bnY=cn', '2:anX+bnY+cnZ=dn', '3:aX²+bX+c=0', '4:aX³+bX²+cX+d=0'], picks: { 1: 'system', 3: 'quadratic' } },
    statType: { lines: ['1:1-VAR  2:A+BX', '3:_+CX²  4:ln X', '5:e^X    6:A·B^X', '7:A·X^B  8:1/X'], picks: { 1: 'oneVar' } },
    stat: { lines: ['1:Type   2:Data', '3:Sum    4:Var', '5:Distr  6:MinMax'], picks: { 1: 'statType', 2: 'statData', 3: 'statSum', 4: 'statVar', 6: 'statMinMax' } },
    statSum: { lines: ['1:Σx²    2:Σx'], picks: { 1: 'insert:Σx²', 2: 'insert:Σx' } },
    statVar: { lines: ['1:n      2:x̄', '3:σx     4:sx'], picks: { 1: 'insert:n', 2: 'insert:x̄', 3: 'insert:σx', 4: 'insert:sx' } },
    statMinMax: { lines: ['1:minX   2:maxX'], picks: { 1: 'insert:minX', 2: 'insert:maxX' } },
    clr: { lines: ['Clear?', '1:Setup  2:Memory', '3:All'], picks: { 1: 'clear', 2: 'clear', 3: 'clear' } }
  };

  const EQN_TYPES = {
    system: { names: ['a₁', 'b₁', 'c₁', 'a₂', 'b₂', 'c₂'], columns: 3, solve: Engine.solveSystem },
    quadratic: { names: ['a', 'b', 'c'], columns: 3, solve: Engine.solveQuadratic }
  };

  // סימנים שממשיכים תוצאה קודמת, ולכן מוסיפים לפניהם Ans
  const CONTINUES_ANS = ['+', '-', '*', '/', '²', '³', '⁻¹', '!', '%', '^(', 'ˣ√(', '⌟', 'nCr', 'nPr'];
  const VARIABLE_TOKENS = ['A', 'B', 'C_', 'D', 'E_', 'F', 'X', 'Y', 'M'];

  function Machine(options) {
    this.reset(options || {});
  }

  Machine.prototype = {
    reset(options) {
      this.power = options.power !== false;
      this.angle = options.angle || 'D';
      this.mode = 'COMP';
      this.vars = {};
      this.ans = 0;
      this.data = [];
      this.eqn = null;
      this.history = []; // { value, tokens, mode, angle } לכל תוצאה שהוצגה
      this.recall = [];
      this.recallIndex = -1;
      this.modifier = null;
      this.pending = null; // 'sto' או 'rcl' – ממתין למקש של משתנה
      this.notice = null;
      this.home();
    },

    home() {
      this.screen = 'expr';
      this.menu = null;
      this.line = { tokens: [], cursor: 0 };
      this.result = null;
      this.error = null;
      this.prompt = null;
      this.asFraction = false;
    },

    env() { return { ans: this.ans, vars: this.vars, angle: this.angle, data: this.data }; },

    run(sequence) { expandKeys(sequence).forEach((k) => this.press(k)); return this; },

    press(id) {
      const key = KEYS[id];
      this.notice = null;
      if (!this.power) { if (id === 'on') { this.power = true; this.home(); } return; }
      if (key.do === 'shift' || key.do === 'alpha') {
        this.modifier = this.modifier === key.do ? null : key.do;
        return;
      }
      const modifier = this.modifier;
      this.modifier = null;
      if (this.pending) return this.useVariable(key, id);
      const def = modifier ? key[modifier] : key;
      if (!def) return;
      if (this.screen === 'menu') return this.pickFromMenu(id);
      if (def.do === 'na') { this.notice = 'na'; return; }
      if (this.screen === 'error') return this.leaveError(def.do);
      if (def.t) this.insert(def.t);
      else this[def.do]();
    },

    /* ----- עריכת הביטוי ----- */

    buffer() {
      if (this.screen === 'prompt') return this.prompt.line;
      if (this.screen === 'eqn' || this.screen === 'data') return this.cell.line;
      return this.line;
    },

    insert(token) {
      if (this.screen === 'solution') return;
      if (this.screen === 'expr' && this.result !== null) {
        this.line = { tokens: CONTINUES_ANS.includes(token) ? ['Ans'] : [], cursor: 0 };
        this.line.cursor = this.line.tokens.length;
        this.result = null;
      }
      const b = this.buffer();
      b.tokens.splice(b.cursor, 0, token);
      b.cursor++;
    },

    del() {
      if (this.screen === 'solution' || this.result !== null) return;
      const b = this.buffer();
      if (b.cursor > 0) { b.tokens.splice(b.cursor - 1, 1); b.cursor--; }
      else b.tokens.splice(0, 1);
    },

    left() { this.moveSideways(-1); },
    right() { this.moveSideways(1); },

    moveSideways(step) {
      if (this.screen === 'solution') return;
      if (this.screen === 'expr' && this.result !== null) {
        this.result = null;
        this.line.cursor = step < 0 ? this.line.tokens.length : 0;
        return;
      }
      const b = this.buffer();
      if ((this.screen === 'eqn') && !b.tokens.length) return this.moveCell(step);
      b.cursor = Math.max(0, Math.min(b.tokens.length, b.cursor + step));
    },

    up() { this.moveVertically(-1); },
    down() { this.moveVertically(1); },

    moveVertically(step) {
      if (this.screen === 'solution') return this.moveSolution(step);
      if (this.screen === 'eqn') return this.moveCell(step * EQN_TYPES[this.eqn.type].columns);
      if (this.screen === 'data') return this.moveCell(step);
      if (this.screen !== 'expr' || !this.recall.length) return;
      const last = this.recall.length - 1;
      this.recallIndex = this.recallIndex < 0 ? last : Math.max(0, Math.min(last, this.recallIndex + step));
      const old = this.recall[this.recallIndex];
      this.line = { tokens: old.tokens.slice(), cursor: old.tokens.length };
      this.result = old.value;
      this.asFraction = old.asFraction;
    },

    on() { this.modeReset(); },
    off() { this.modeReset(); this.power = false; },
    modeReset() { this.home(); this.recall = []; this.recallIndex = -1; },

    ac() {
      if (this.screen === 'solution') { this.openEqn(this.eqn.values); return; }
      if (this.screen === 'eqn') { this.openEqn(); return; }
      this.home();
    },

    leaveError(action) {
      this.screen = this.errorFrom || 'expr';
      this.error = null;
      if (action === 'left' || action === 'right') return; // חזרה לביטוי עם הסמן במקום
      if (this.screen === 'expr') this.home();
      else if (this.screen === 'prompt') this.home();
      else this.cell.line = { tokens: [], cursor: 0 };
    },

    fail(err) {
      if (!(err instanceof Engine.CalcError)) throw err;
      this.errorFrom = this.screen;
      this.error = err.kind;
      this.screen = 'error';
    },

    /* ----- חישוב ----- */

    equals() {
      try {
        if (this.screen === 'prompt') return this.answerPrompt();
        if (this.screen === 'eqn' || this.screen === 'data') return this.storeCell();
        if (this.screen === 'solution') return this.moveSolution(1, true);
        if (!this.line.tokens.length) return;
        this.compute();
      } catch (err) { this.fail(err); }
    },

    compute() {
      const tokens = this.line.tokens.slice();
      const value = Engine.evaluate(tokens, this.env());
      const plain = tokens.every((t) => /^[0-9]$|^[-+*/()⌟]$|^neg$/.test(t));
      this.asFraction = plain && tokens.includes('⌟') && !!Engine.toFraction(value);
      this.result = value;
      this.ans = value;
      this.record(value, tokens);
      this.recall.push({ tokens, value, asFraction: this.asFraction });
      this.recallIndex = -1;
      this.line.cursor = tokens.length;
      return value;
    },

    record(value, tokens, extra) {
      this.history.push(Object.assign({ value, tokens, mode: this.mode, angle: this.angle }, extra));
    },

    sd() {
      if (this.screen === 'solution') {
        const s = this.eqn.solutions[this.eqn.shown];
        if (s.imaginary === undefined && Engine.toFraction(s.value)) this.asFraction = !this.asFraction;
      } else if (this.result !== null && Engine.toFraction(this.result)) this.asFraction = !this.asFraction;
    },

    /* ----- זיכרון ומשתנים ----- */

    sto() { if (this.screen === 'expr') this.pending = 'sto'; },
    rcl() { if (this.screen === 'expr') this.pending = 'rcl'; },

    useVariable(key, id) {
      const action = this.pending;
      this.pending = null;
      const name = id === 'mplus' ? 'M' : key.alpha && key.alpha.t;
      if (!VARIABLE_TOKENS.includes(name)) return;
      if (action === 'rcl') { this.line = { tokens: [name], cursor: 1 }; }
      try {
        const value = this.result !== null && action === 'sto' ? this.result
          : this.line.tokens.length ? this.compute() : this.ans;
        if (action === 'sto') { this.vars[name] = value; this.storedTo = name; this.notice = 'stored:' + tokenText(name); }
      } catch (err) { this.fail(err); }
    },

    mplus() { this.addToMemory(1); },
    mminus() { this.addToMemory(-1); },
    addToMemory(sign) {
      if (this.screen !== 'expr') return;
      try {
        const value = this.result !== null ? this.result : this.compute();
        this.vars.M = (this.vars.M || 0) + sign * value;
        this.notice = 'stored:M';
      } catch (err) { this.fail(err); }
    },

    /* ----- CALC: הצבת ערך במשתנה ----- */

    calc() {
      if (this.screen !== 'expr') return;
      const names = VARIABLE_TOKENS.filter((v) => this.line.tokens.includes(v));
      if (!names.length) return this.equals();
      this.result = null;
      this.prompt = { names, index: 0, line: { tokens: [], cursor: 0 } };
      this.screen = 'prompt';
    },

    answerPrompt() {
      const p = this.prompt, name = p.names[p.index];
      if (p.line.tokens.length) this.vars[name] = Engine.evaluate(p.line.tokens, this.env());
      p.line = { tokens: [], cursor: 0 };
      p.index++;
      if (p.index < p.names.length) return;
      this.screen = 'expr';
      this.prompt = null;
      this.compute();
    },

    /* ----- תפריטים ----- */

    openMenu(name) { this.menu = name; this.screen = 'menu'; },
    setup() { this.returnTo = this.screen; this.openMenu('setup'); },
    clr() { this.openMenu('clr'); },
    stat() {
      if (this.mode !== 'STAT') { this.notice = 'needStat'; return; }
      this.openMenu('stat');
    },

    pickFromMenu(id) {
      const menu = this.menu;
      if (id === 'ac' || id === 'on') { this.closeMenu(); return; }
      if (id === 'mode') { this.openMenu('mode'); return; }
      if (!/^[1-9]$/.test(id)) return;
      const pick = MENUS[menu].picks[id];
      if (!pick) { this.notice = 'na'; return; }
      if (pick.startsWith('insert:')) { this.screen = 'expr'; this.menu = null; this.insert(pick.slice(7)); return; }
      if (MENUS[pick]) { this.openMenu(pick); return; }
      const angles = { deg: 'D', rad: 'R', gra: 'G' };
      if (angles[pick]) this.angle = angles[pick];
      if (pick === 'system' || pick === 'quadratic') { this.mode = 'EQN'; this.eqn = { type: pick }; this.openEqn(); return; }
      if (pick === 'oneVar') { this.mode = 'STAT'; this.data = []; this.openData(); return; }
      if (pick === 'statData') { this.openData(); return; }
      if (pick === 'comp') { this.mode = 'COMP'; this.eqn = null; this.home(); return; }
      if (pick === 'clear') { const h = this.history; this.reset({}); this.history = h; return; }
      this.closeMenu();
    },

    closeMenu() {
      this.menu = null;
      if (this.mode === 'EQN') this.openEqn(this.eqn.values);
      else if (this.returnTo === 'data') this.openData();
      else this.screen = 'expr';
      this.returnTo = null;
    },

    /* ----- עורך הטבלאות של EQN ו-STAT ----- */

    openEqn(values) {
      this.eqn.values = values || EQN_TYPES[this.eqn.type].names.map(() => 0);
      this.eqn.complete = false;
      this.cell = { index: 0, line: { tokens: [], cursor: 0 } };
      this.asFraction = false;
      this.screen = 'eqn';
      this.menu = null;
    },

    openData() {
      this.home();
      this.cell = { index: this.data.length, line: { tokens: [], cursor: 0 } };
      this.screen = 'data';
    },

    moveCell(step) {
      const last = this.screen === 'eqn' ? this.eqn.values.length - 1 : this.data.length;
      const next = this.cell.index + step;
      if (next < 0 || next > last) return;
      this.cell = { index: next, line: { tokens: [], cursor: 0 } };
    },

    storeCell() {
      const tokens = this.cell.line.tokens, i = this.cell.index;
      const list = this.screen === 'eqn' ? this.eqn.values : this.data;
      if (!tokens.length) {
        if (this.screen === 'eqn') this.solve();
        return;
      }
      list[i] = Engine.evaluate(tokens, this.env());
      const last = this.screen === 'eqn' ? list.length - 1 : list.length;
      this.cell = { index: Math.min(i + 1, last), line: { tokens: [], cursor: 0 } };
    },

    solve() {
      this.eqn.solutions = EQN_TYPES[this.eqn.type].solve(this.eqn.values);
      this.eqn.shown = 0;
      this.asFraction = false;
      this.screen = 'solution';
      this.recordSolution();
    },

    moveSolution(step, wrap) {
      const next = this.eqn.shown + step;
      if (next >= this.eqn.solutions.length) { if (wrap) this.openEqn(this.eqn.values); return; }
      if (next < 0) return;
      this.eqn.shown = next;
      this.asFraction = false;
      this.recordSolution();
    },

    recordSolution() {
      const s = this.eqn.solutions[this.eqn.shown];
      if (s.imaginary === undefined) this.record(s.value, ['EQN'], { label: s.label });
    },

    /* ----- מה להציג על הצג ----- */

    display() {
      const base = {
        type: this.screen,
        on: this.power,
        shift: this.modifier === 'shift',
        alpha: this.modifier === 'alpha',
        pending: this.pending,
        memory: !!this.vars.M,
        mode: this.mode,
        angle: this.angle,
        notice: this.notice
      };
      const number = (x) => (this.asFraction && Engine.formatFraction(x)) || Engine.formatNumber(x);
      const text = (line) => ({ before: line.tokens.slice(0, line.cursor).map(tokenText).join(''), after: line.tokens.slice(line.cursor).map(tokenText).join('') });
      if (this.screen === 'expr') return Object.assign(base, text(this.line), { result: this.result === null ? null : number(this.result) });
      if (this.screen === 'menu') return Object.assign(base, { lines: MENUS[this.menu].lines });
      if (this.screen === 'error') return Object.assign(base, { error: this.error });
      if (this.screen === 'prompt') {
        const name = this.prompt.names[this.prompt.index];
        return Object.assign(base, text(this.prompt.line), { name: tokenText(name), current: Engine.formatNumber(this.vars[name] || 0) });
      }
      if (this.screen === 'solution') {
        const s = this.eqn.solutions[this.eqn.shown];
        const im = s.imaginary;
        const value = number(s.value) + (im === undefined ? '' : (im < 0 ? '−' : '+') + Engine.formatNumber(Math.abs(im)) + 'i');
        return Object.assign(base, { label: s.label, value });
      }
      const isEqn = this.screen === 'eqn';
      const values = (isEqn ? this.eqn.values : this.data).map(Engine.formatNumber);
      return Object.assign(base, text(this.cell.line), {
        names: isEqn ? EQN_TYPES[this.eqn.type].names : null,
        values, index: this.cell.index
      });
    }
  };
  // "mode" הוא גם שם של שדה וגם של מקש, לכן הפעולה מוגדרת בנפרד
  Machine.prototype.openModeMenu = function () { this.openMenu('mode'); };
  KEYS.mode.do = 'openModeMenu';

  const api = { Machine, KEYS, expandKeys, tokenText };
  root.CalcMachine = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
