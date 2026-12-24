/*
 * מנוע החישוב: מקבל רשימת סימנים (tokens) ומחזיר מספר.
 * סדר הפעולות לפי Casio fx-991ES PLUS:
 * חזקה/עצרת/אחוז > שבר > מינוס שלילי > כפל מושמט > nPr/nCr > כפל וחילוק > חיבור וחיסור.
 * אין כאן שום קשר לעיצוב או למסכים.
 */
(function (root) {
  'use strict';

  function CalcError(kind) { this.kind = kind; this.message = kind; }
  CalcError.prototype = Object.create(Error.prototype);
  const syntaxError = () => new CalcError('Syntax ERROR');
  const mathError = () => new CalcError('Math ERROR');

  const VARIABLES = ['A', 'B', 'C_', 'D', 'E_', 'F', 'X', 'Y', 'M'];
  const STAT_VALUES = ['n', 'x̄', 'σx', 'sx', 'Σx', 'Σx²', 'minX', 'maxX'];
  const FUNCTIONS = ['√(', '³√(', 'sin(', 'cos(', 'tan(', 'sin⁻¹(', 'cos⁻¹(', 'tan⁻¹(',
    'log(', 'ln(', 'e^(', '10^(', 'Abs(', 'd/dx(', '∫('];
  const POSTFIX = ['²', '³', '⁻¹', '!', '%', '^(', 'ˣ√('];

  const isDigit = (t) => t !== undefined && /^[0-9.]$/.test(t);

  /* ---------- פונקציות מתמטיות ---------- */

  const ANGLE_TO_RAD = { D: Math.PI / 180, R: 1, G: Math.PI / 200 };

  function finite(x) {
    if (typeof x !== 'number' || !isFinite(x) || Math.abs(x) >= 1e100) throw mathError();
    return x;
  }

  function factorial(n) {
    if (n < 0 || n > 69 || !Number.isInteger(n)) throw mathError();
    let r = 1;
    for (let i = 2; i <= n; i++) r *= i;
    return r;
  }

  function permutations(n, k) {
    if (!Number.isInteger(n) || !Number.isInteger(k) || k < 0 || n < k) throw mathError();
    let r = 1;
    for (let i = 0; i < k; i++) r *= n - i;
    return finite(r);
  }

  function combinations(n, k) {
    if (!Number.isInteger(n) || !Number.isInteger(k) || k < 0 || n < k) throw mathError();
    let r = 1;
    for (let i = 1; i <= Math.min(k, n - k); i++) r = (r * (n - i + 1)) / i;
    return finite(Math.round(r));
  }

  function nthRoot(x, n) {
    if (n === 0) throw mathError();
    if (x < 0) {
      if (Number.isInteger(n) && Math.abs(n % 2) === 1) return -Math.pow(-x, 1 / n);
      throw mathError();
    }
    const r = Math.pow(x, 1 / n);
    const rounded = Math.round(r);
    return Math.pow(rounded, n) === x ? rounded : finite(r);
  }

  function power(base, exponent) {
    if (base === 0 && exponent <= 0) throw mathError();
    if (base < 0 && !Number.isInteger(exponent)) {
      const n = Math.round(1 / exponent);
      if (Math.abs(1 / exponent - n) < 1e-9) return nthRoot(base, n);
      throw mathError();
    }
    return finite(Math.pow(base, exponent));
  }

  const snapZero = (x, eps) => (Math.abs(x) < eps ? 0 : x);

  function trig(name, x, angle) {
    const rad = x * ANGLE_TO_RAD[angle];
    if (name === 'sin(') return snapZero(Math.sin(rad), 1e-13);
    if (name === 'cos(') return snapZero(Math.cos(rad), 1e-13);
    if (Math.abs(Math.cos(rad)) < 1e-13) throw mathError();
    return snapZero(Math.tan(rad), 1e-13);
  }

  function inverseTrig(name, x, angle) {
    if (name !== 'tan⁻¹(' && Math.abs(x) > 1) throw mathError();
    const f = { 'sin⁻¹(': Math.asin, 'cos⁻¹(': Math.acos, 'tan⁻¹(': Math.atan }[name];
    return f(x) / ANGLE_TO_RAD[angle];
  }

  function logarithm(x, base) {
    if (x <= 0 || (base !== undefined && (base <= 0 || base === 1))) throw mathError();
    if (base === undefined || base === 10) return Math.log10(x);
    return Math.log(x) / Math.log(base);
  }

  // נגזרת בנקודה: נוסחת חמש הנקודות
  function derivative(f, a) {
    const h = 1e-3 * Math.max(1, Math.abs(a));
    const d = (f(a - 2 * h) - 8 * f(a - h) + 8 * f(a + h) - f(a + 2 * h)) / (12 * h);
    return snapZero(Number(d.toPrecision(10)), 1e-9);
  }

  // אינטגרל מסוים: גאוס-לז'נדר בחמש נקודות על 200 קטעים
  function integral(f, a, b) {
    const nodes = [0, 0.5384693101056831, -0.5384693101056831, 0.906179845938664, -0.906179845938664];
    const weights = [0.5688888888888889, 0.47862867049936647, 0.47862867049936647, 0.23692688505618908, 0.23692688505618908];
    const parts = 200;
    const half = (b - a) / parts / 2;
    let sum = 0;
    for (let i = 0; i < parts; i++) {
      const mid = a + (2 * i + 1) * half;
      for (let j = 0; j < 5; j++) sum += weights[j] * f(mid + half * nodes[j]);
    }
    return snapZero(Number((sum * half).toPrecision(10)), 1e-11);
  }

  /* ---------- סטטיסטיקה ומשוואות ---------- */

  function statValue(name, data) {
    const n = data.length;
    if (!n) throw mathError();
    const sum = data.reduce((a, b) => a + b, 0);
    const mean = sum / n;
    const squares = data.reduce((a, b) => a + (b - mean) * (b - mean), 0);
    switch (name) {
      case 'n': return n;
      case 'x̄': return mean;
      case 'σx': return Math.sqrt(squares / n);
      case 'sx': if (n < 2) throw mathError(); return Math.sqrt(squares / (n - 1));
      case 'Σx': return sum;
      case 'Σx²': return data.reduce((a, b) => a + b * b, 0);
      case 'minX': return Math.min.apply(null, data);
      default: return Math.max.apply(null, data);
    }
  }

  // a1x+b1y=c1 , a2x+b2y=c2
  function solveSystem(c) {
    const det = c[0] * c[4] - c[1] * c[3];
    if (det === 0) throw mathError();
    return [
      { label: 'X=', value: (c[2] * c[4] - c[1] * c[5]) / det },
      { label: 'Y=', value: (c[0] * c[5] - c[2] * c[3]) / det }
    ];
  }

  // ax²+bx+c=0
  function solveQuadratic(c) {
    const a = c[0], b = c[1], d = b * b - 4 * a * c[2];
    if (a === 0) throw mathError();
    if (d === 0) return [{ label: 'X=', value: -b / (2 * a) }];
    const root = Math.sqrt(Math.abs(d)) / (2 * a);
    const re = -b / (2 * a);
    if (d < 0) {
      return [
        { label: 'X₁=', value: re, imaginary: Math.abs(root) },
        { label: 'X₂=', value: re, imaginary: -Math.abs(root) }
      ];
    }
    return [{ label: 'X₁=', value: re + root }, { label: 'X₂=', value: re - root }];
  }

  /* ---------- מפענח הביטויים ---------- */

  function parse(tokens) {
    let pos = 0;
    const peek = () => tokens[pos];

    function closeBracket() {
      // סוגר שחסר בסוף הביטוי נסגר לבד, כמו במחשבון
      if (pos >= tokens.length) return;
      if (peek() !== ')') throw syntaxError();
      pos++;
    }

    function args(min, max) {
      const list = [sum()];
      while (peek() === ',' && list.length < max) { pos++; list.push(sum()); }
      closeBracket();
      if (list.length < min) throw syntaxError();
      return list;
    }

    function number() {
      let text = '';
      while (isDigit(peek())) text += tokens[pos++];
      if (text === '.' || (text.match(/\./g) || []).length > 1) throw syntaxError();
      if (peek() === 'E') {
        pos++;
        let exp = '';
        if (peek() === 'neg' || peek() === '-') { exp = '-'; pos++; }
        let digits = '';
        while (isDigit(peek()) && peek() !== '.') digits += tokens[pos++];
        if (!digits) throw syntaxError();
        text += 'e' + exp + digits;
      }
      const value = Number(text);
      return () => value;
    }

    const startsValue = (t) => t !== undefined &&
      (isDigit(t) || t === '(' || t === 'Ans' || t === 'π' || t === 'e' ||
        VARIABLES.includes(t) || STAT_VALUES.includes(t) || FUNCTIONS.includes(t));

    function primary() {
      const t = peek();
      if (isDigit(t)) return number();
      if (!startsValue(t)) throw syntaxError();
      pos++;
      if (t === '(') { const inner = sum(); closeBracket(); return inner; }
      if (t === 'π') return () => Math.PI;
      if (t === 'e') return () => Math.E;
      if (t === 'Ans') return (env) => env.ans || 0;
      if (VARIABLES.includes(t)) return (env) => env.vars[t] || 0;
      if (STAT_VALUES.includes(t)) return (env) => statValue(t, env.data || []);
      return fn(t);
    }

    function fn(name) {
      if (name === 'd/dx(' || name === '∫(') {
        const isIntegral = name === '∫(';
        const a = args(isIntegral ? 3 : 2, isIntegral ? 3 : 2);
        return (env) => {
          const f = (x) => a[0](Object.assign({}, env, { vars: Object.assign({}, env.vars, { X: x }) }));
          return finite(isIntegral ? integral(f, a[1](env), a[2](env)) : derivative(f, a[1](env)));
        };
      }
      if (name === 'log(') {
        const a = args(1, 2); // log(x) או log(בסיס,x)
        return (env) => (a.length === 2 ? logarithm(a[1](env), a[0](env)) : logarithm(a[0](env)));
      }
      const arg = args(1, 1)[0];
      return (env) => {
        const x = arg(env);
        switch (name) {
          case '√(': if (x < 0) throw mathError(); return Math.sqrt(x);
          case '³√(': return nthRoot(x, 3);
          case 'ln(': return logarithm(x, Math.E);
          case 'e^(': return finite(Math.exp(x));
          case '10^(': return power(10, x);
          case 'Abs(': return Math.abs(x);
          case 'sin(': case 'cos(': case 'tan(': return trig(name, x, env.angle);
          default: return inverseTrig(name, x, env.angle);
        }
      };
    }

    function postfix() {
      let value = primary();
      while (POSTFIX.includes(peek())) {
        const op = tokens[pos++];
        const base = value;
        if (op === '^(' || op === 'ˣ√(') {
          const arg = args(1, 1)[0];
          value = op === '^('
            ? (env) => power(base(env), arg(env))
            : (env) => nthRoot(arg(env), base(env));
        } else {
          value = (env) => {
            const x = base(env);
            if (op === '²') return finite(x * x);
            if (op === '³') return finite(x * x * x);
            if (op === '!') return factorial(x);
            if (op === '%') return x / 100;
            if (x === 0) throw mathError();
            return 1 / x;
          };
        }
      }
      return value;
    }

    function fraction() {
      const parts = [postfix()];
      while (peek() === '⌟') { pos++; parts.push(postfix()); }
      if (parts.length > 3) throw syntaxError();
      if (parts.length === 1) return parts[0];
      return (env) => {
        const v = parts.map((p) => p(env));
        if (v[v.length - 1] === 0) throw mathError();
        return v.length === 2 ? v[0] / v[1] : v[0] + v[1] / v[2];
      };
    }

    function signed() {
      const t = peek();
      if (t === 'neg' || t === '-') { pos++; const v = signed(); return (env) => -v(env); }
      if (t === '+') { pos++; return signed(); }
      return fraction();
    }

    function impliedProduct() {
      let value = signed();
      while (startsValue(peek()) && !isDigit(peek())) {
        const left = value, right = fraction();
        value = (env) => finite(left(env) * right(env));
      }
      return value;
    }

    function choose() {
      let value = impliedProduct();
      while (peek() === 'nCr' || peek() === 'nPr') {
        const op = tokens[pos++], left = value, right = impliedProduct();
        value = (env) => (op === 'nCr' ? combinations : permutations)(left(env), right(env));
      }
      return value;
    }

    function product() {
      let value = choose();
      while (peek() === '*' || peek() === '/') {
        const op = tokens[pos++], left = value, right = choose();
        value = (env) => {
          const a = left(env), b = right(env);
          if (op === '/' && b === 0) throw mathError();
          return finite(op === '*' ? a * b : a / b);
        };
      }
      return value;
    }

    function sum() {
      let value = product();
      while (peek() === '+' || peek() === '-') {
        const op = tokens[pos++], left = value, right = product();
        value = (env) => {
          const a = left(env), b = right(env), r = op === '+' ? a + b : a - b;
          // מנקה שארית עיגול זעירה, למשל 0.3-0.1-0.2
          return Math.abs(r) < 1e-14 * Math.max(Math.abs(a), Math.abs(b)) ? 0 : finite(r);
        };
      }
      return value;
    }

    const result = sum();
    if (pos < tokens.length) throw syntaxError();
    return result;
  }

  // env: { ans, vars, angle: 'D'|'R'|'G', data }
  function evaluate(tokens, env) {
    if (!tokens.length) throw syntaxError();
    return Number(finite(parse(tokens)(env)).toPrecision(15));
  }

  /* ---------- תצוגת מספרים ---------- */

  const SUPERSCRIPT = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };

  // תצוגת Norm 1: עשר ספרות; מתחת ל-0.01 או מעל 10^10 עוברים לכתיב מדעי
  function formatNumber(x) {
    if (x === 0) return '0';
    const abs = Math.abs(x);
    let text;
    if (abs < 0.01 || Number(abs.toPrecision(10)) >= 1e10) {
      const [m, e] = x.toExponential(9).split('e');
      text = Number(m) + '×10' + String(Number(e)).replace(/./g, (c) => SUPERSCRIPT[c]);
    } else {
      text = String(Number(x.toPrecision(10)));
    }
    return text.replace('-', '−');
  }

  // מחזיר [מונה, מכנה] או null אם אין שבר קצר מתאים
  function toFraction(x) {
    if (Number.isInteger(x)) return null;
    const sign = x < 0 ? -1 : 1, target = Math.abs(x);
    let [h0, h1, k0, k1, rest] = [0, 1, 1, 0, target];
    for (let i = 0; i < 20; i++) {
      const a = Math.floor(rest);
      [h0, h1] = [h1, a * h1 + h0];
      [k0, k1] = [k1, a * k1 + k0];
      if (String(h1).length + String(k1).length > 9) return null;
      if (Math.abs(h1 / k1 - target) < 1e-13 * Math.max(1, target)) return [sign * h1, k1];
      if (rest === a) return null;
      rest = 1 / (rest - a);
    }
    return null;
  }

  function formatFraction(x) {
    const f = toFraction(x);
    return f ? (f[0] + '⌟' + f[1]).replace('-', '−') : null;
  }

  const api = { CalcError, evaluate, formatNumber, toFraction, formatFraction, solveSystem, solveQuadratic };
  root.CalcEngine = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
