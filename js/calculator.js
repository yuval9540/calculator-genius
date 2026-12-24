/*
 * המחשבון על המסך: ציור המקשים והצג, הדגשת מקשים, הדגמות והקלדה מהמקלדת.
 * החישוב עצמו נמצא ב-machine.js.
 */
(function (root) {
  'use strict';
  const { Machine, KEYS, expandKeys } = root.CalcMachine;

  // סדר המקשים כמו במכשיר. שורות עליונות: 6 מקשים, תחתונות: 5
  const SMALL = [
    'frac', 'sqrt', 'sq', 'pow', 'log', 'ln',
    'neg', 'dms', 'hyp', 'sin', 'cos', 'tan',
    'rcl', 'eng', '(', ')', 'sd', 'mplus'
  ];
  const WIDE = ['7', '8', '9', 'del', 'ac', '4', '5', '6', '*', '/', '1', '2', '3', '+', '-', '0', '.', 'exp', 'ans', '='];

  const SPOKEN = { up: 'חץ למעלה', down: 'חץ למטה', left: 'חץ שמאלה', right: 'חץ ימינה', frac: 'שבר', del: 'מחיקת תו', ac: 'ניקוי', sq: 'בריבוע', pow: 'חזקה', sqrt: 'שורש', neg: 'מינוס שלילי', '-': 'חיסור', sd: 'שבר או עשרוני' };

  const KEYBOARD = {
    Enter: '=', '=': '=', Backspace: 'del', Escape: 'ac', ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
    '*': '*', '/': '/', '+': '+', '-': '-', '(': '(', ')': ')', '.': '.', '^': 'pow'
  };

  const escape = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function keyHtml(id, wide) {
    const k = KEYS[id];
    const tops = (k.shift ? `<span class="s">${escape(k.shift.label)}</span>` : '') + (k.alpha ? `<span class="a">${escape(k.alpha.label)}</span>` : '');
    const kind = /^[0-9.]$/.test(id) || id === 'exp' || id === 'ans' ? 'digit'
      : ['del', 'ac', '='].includes(id) ? 'action' : ['shift', 'alpha'].includes(id) ? id : '';
    return `<div class="slot ${wide ? 'wide' : ''}"><div class="tops" aria-hidden="true">${tops}</div>` +
      `<button type="button" class="key ${kind}" data-key="${escape(id)}" aria-label="${escape(SPOKEN[id] || k.label)}">${escape(k.label)}</button></div>`;
  }

  function CalculatorView(texts) {
    this.texts = texts;
    this.machine = new Machine();
    this.element = document.createElement('section');
    this.element.className = 'calculator';
    this.element.tabIndex = 0;
    this.element.setAttribute('aria-label', 'מחשבון');
    const bare = (id) => `<button type="button" class="key" data-key="${id}" aria-label="${SPOKEN[id]}">${KEYS[id].label}</button>`;
    const arrow = (id) => `<div class="slot">${bare(id)}</div>`;
    this.element.innerHTML =
      '<div class="lcd"></div><div class="calc-note" role="status"></div><div class="pad">' +
      keyHtml('shift') + keyHtml('alpha') +
      `<div class="replay">${arrow('left')}<div class="middle">${arrow('up')}${arrow('down')}</div>${arrow('right')}</div>` +
      keyHtml('mode') + keyHtml('on') + keyHtml('calc') + keyHtml('int') + keyHtml('inv') + keyHtml('logb') +
      SMALL.map((k) => keyHtml(k)).join('') + WIDE.map((k) => keyHtml(k, true)).join('') + '</div>';
    this.lcd = this.element.querySelector('.lcd');
    this.note = this.element.querySelector('.calc-note');

    // לחיצת עכבר משאירה את המיקוד במחשבון, כדי ש-Enter תמיד יהיה "="
    this.element.addEventListener('mousedown', (e) => { e.preventDefault(); this.element.focus({ preventScroll: true }); });
    this.element.addEventListener('click', (e) => {
      const button = e.target.closest('[data-key]');
      if (button) this.userPress(button.dataset.key);
    });
    this.element.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key === 'Enter' && e.target !== this.element) return; // Enter על מקש ממוקד מפעיל אותו
      const id = /^[0-9]$/.test(e.key) ? e.key : KEYBOARD[e.key];
      if (!id) return;
      e.preventDefault();
      this.userPress(id);
    });
    this.draw();
  }

  CalculatorView.prototype = {
    reset(options) { this.stop(); this.machine.reset(options || {}); this.mark([]); this.draw(); },

    userPress(id) {
      if (this.timer) this.stop();
      this.machine.press(id);
      this.draw();
    },

    mark(ids, pointed) {
      this.element.querySelectorAll('.marked').forEach((k) => k.classList.remove('marked'));
      this.element.querySelectorAll('.pointed').forEach((k) => k.classList.remove('pointed'));
      ids.forEach((id) => {
        const key = this.element.querySelector(`[data-key="${id}"]`);
        key.classList.add('marked');
        if (pointed) key.closest('.slot').classList.add('pointed');
      });
    },

    // מריץ רצף הקשות לאט. onStep(index) בכל הקשה, onEnd בסיום או בעצירה
    play(sequence, speed, onStep, onEnd) {
      this.stop();
      const keys = expandKeys(sequence);
      let i = 0;
      this.onEnd = onEnd;
      const step = () => {
        if (i >= keys.length) return this.stop();
        this.mark([keys[i]]);
        this.machine.press(keys[i]);
        this.draw();
        if (onStep) onStep(i);
        i++;
        this.timer = setTimeout(step, speed);
      };
      step();
    },

    stop() {
      clearTimeout(this.timer);
      this.timer = null;
      const end = this.onEnd;
      this.onEnd = null;
      if (end) { this.mark([]); end(); }
    },

    draw() {
      const d = this.machine.display();
      this.lcd.classList.toggle('off', !d.on);
      this.note.textContent = this.noteText(d.notice);
      if (!d.on) { this.lcd.innerHTML = ''; return; }
      const flags = [d.shift && 'S', d.alpha && 'A', d.memory && 'M', d.pending && d.pending.toUpperCase(), d.mode !== 'COMP' && d.mode]
        .filter(Boolean).map((f) => `<span>${f}</span>`).join('');
      const line = (cls) => `<div class="${cls}">${escape(d.before)}<i class="cursor"></i>${escape(d.after)}</div>`;
      let body;
      switch (d.type) {
        case 'expr':
          body = (d.result === null ? line('entry') : `<div class="entry">${escape(d.before + d.after)}</div>`) + `<div class="out">${d.result === null ? '' : escape(d.result)}</div>`;
          break;
        case 'menu': body = `<div class="menu">${d.lines.map(escape).join('\n')}</div>`; break;
        case 'error': body = `<div class="entry">${d.error}</div><div class="menu">[AC]   :Cancel\n[◀][▶]:Goto</div>`; break;
        case 'prompt': body = `<div class="entry">${d.name}?  ${d.before || d.after ? '' : d.current}</div>` + line('entry'); break;
        case 'solution': body = `<div class="entry">${d.label}</div><div class="out">${escape(d.value)}</div>`; break;
        default: body = this.tableHtml(d) + (d.before || d.after ? line('cell-entry') : `<div class="cell-entry">${escape(d.values[d.index] || '')}</div>`);
      }
      this.lcd.innerHTML = `<div class="flags">${flags}<span class="unit">${d.angle}</span></div>${body}`;
      const cursor = this.lcd.querySelector('.cursor');
      if (cursor) {
        const box = cursor.parentElement;
        box.scrollLeft = Math.max(0, cursor.offsetLeft - box.offsetLeft - box.clientWidth + 12);
      }
    },

    tableHtml(d) {
      const cell = (i) => `<td class="${i === d.index ? 'here' : ''}">${escape(d.values[i] === undefined ? '' : d.values[i])}</td>`;
      if (d.names) {
        const heads = ['a', 'b', 'c'].map((h) => `<th>${h}</th>`).join('');
        const rows = [];
        for (let r = 0; r < d.values.length; r += 3) rows.push(`<tr>${cell(r)}${cell(r + 1)}${cell(r + 2)}</tr>`);
        return `<table><tr>${heads}</tr>${rows.join('')}</table>`;
      }
      const first = Math.max(0, Math.min(d.index - 1, d.values.length - 1));
      const rows = [first, first + 1].map((i) => `<tr><th>${i <= d.values.length ? i + 1 : ''}</th>${cell(i)}</tr>`).join('');
      return `<table><tr><th></th><th>x</th></tr>${rows}</table>`;
    },

    noteText(notice) {
      if (!notice) return '';
      if (notice === 'na') return this.texts.calcNotNeeded;
      if (notice === 'needStat') return this.texts.calcNeedStat;
      return this.texts.calcStored.replace('{name}', notice.split(':')[1]);
    }
  };

  // הופך רצף הקשות לתוויות להצגה: [{ label, kind, from, to }]
  function keyCaps(sequence) {
    const caps = [];
    const machine = new Machine(); // כדי לדעת אם ספרה היא בחירה בתפריט או חלק ממספר
    let modifier = null, variable = false;
    expandKeys(sequence).forEach((id, i) => {
      const key = KEYS[id], last = caps[caps.length - 1];
      const digit = /^[0-9.]$/.test(id) && !modifier && machine.screen !== 'menu';
      machine.press(id);
      if (id === 'shift' || id === 'alpha') {
        modifier = id;
        caps.push({ label: key.label, kind: id, from: i, to: i });
        return;
      }
      const def = variable ? key.alpha : modifier ? key[modifier] : key;
      if (digit && last && last.number) { last.label += id; last.to = i; return; }
      caps.push({ label: def.label, kind: '', number: digit, from: i, to: i });
      variable = def.do === 'sto' || def.do === 'rcl';
      modifier = null;
    });
    return caps;
  }

  root.CalculatorView = CalculatorView;
  root.keyCaps = keyCaps;
})(window);
