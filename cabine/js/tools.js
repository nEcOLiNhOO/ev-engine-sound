/* Cabine — ferramentas: calculadora, conversor, cronómetro, temporizador e quadro. */
(function () {
  'use strict';
  const L = window.CabineLogic, U = window.CabineUI;
  const { el, store } = U;
  const $ = id => document.getElementById(id);
  let area, current = null, started = false;

  /* ---------- Calculadora ---------- */
  const CALC = {
    expr: '', last: '',
    mount() {
      this.disp = el('div', { class: 'cdisp' }, [this.eLine = el('div', { class: 'cexpr' }), this.rLine = el('div', { class: 'cres', 'aria-live': 'polite' })]);
      const keys = [['C', 'fn'], ['(', 'fn'], [')', 'fn'], ['÷', 'op'], ['7'], ['8'], ['9'], ['×', 'op'], ['4'], ['5'], ['6'], ['−', 'op'], ['1'], ['2'], ['3'], ['+', 'op'], ['%', 'fn'], ['0'], [',', ''], ['=', 'eq'], ['⌫', 'fn wide2'], ['^', 'fn wide2']];
      const pad = el('div', { class: 'ckeys' });
      keys.forEach(([k, c]) => pad.appendChild(el('button', { class: c || '', text: k, 'aria-label': { '⌫': 'Apagar', '÷': 'dividir', '×': 'vezes', '−': 'menos', '^': 'potência' }[k] || k, onclick: () => this.press(k) })));
      const hist = this.hist = el('div', { class: 'chist scroll' });
      area.append(el('div', { class: 'calc' }, [el('div', { class: 'cmain' }, [this.disp, pad]), el('div', { class: 'cside' }, [el('div', { class: 'rowtitle', text: 'Histórico' }), hist])]));
      this.draw(); this.drawHist();
    },
    press(k) {
      if (k === 'C') { this.expr = ''; this.last = ''; }
      else if (k === '⌫') this.expr = this.expr.slice(0, -1);
      else if (k === '=') {
        if (!this.expr) return;
        try {
          const v = L.calc(this.expr), r = L.fmtNumber(v);
          const h = store.read('calc.hist', []); h.unshift(this.expr + ' = ' + r); store.write('calc.hist', h.slice(0, 20));
          this.expr = String(parseFloat(v.toFixed(10))).replace('.', ','); this.last = ''; this.drawHist();
        } catch (e) { this.last = e.message === 'divisão por zero' ? 'Não se pode dividir por zero' : 'Expressão incompleta'; this.draw(true); return; }
      } else {
        if (this.expr.length > 60) return;
        this.expr += k;
      }
      this.last = ''; this.draw();
    },
    draw(err) {
      this.eLine.textContent = this.expr || '0';
      let r = this.last;
      if (!err && this.expr) { try { r = '= ' + L.fmtNumber(L.calc(this.expr)); } catch (e) { r = ''; } }
      this.rLine.textContent = r; this.rLine.classList.toggle('err', !!err);
    },
    drawHist() {
      this.hist.textContent = '';
      const h = store.read('calc.hist', []);
      if (!h.length) this.hist.appendChild(el('div', { class: 'empty', text: 'As contas aparecem aqui.' }));
      h.forEach(line => this.hist.appendChild(el('button', { class: 'hline', text: line, onclick: () => { this.expr = line.split(' = ')[1].replace(/\s/g, ''); this.draw(); } })));
    },
    key(e) {
      const m = { '*': '×', '/': '÷', '-': '−', Enter: '=', '=': '=', Backspace: '⌫', Escape: 'C', '.': ',' }[e.key] || (/^[0-9+()%^,]$/.test(e.key) ? e.key : null);
      if (m) { e.preventDefault(); this.press(m); }
    }
  };

  /* ---------- Conversor ---------- */
  const CONV = {
    cat: store.read('conv.cat', 'consumo'), from: null, value: '1',
    mount() {
      const cats = el('div', { class: 'chips' });
      Object.keys(L.UNITS).forEach(k => cats.appendChild(el('button', { 'aria-pressed': String(k === this.cat), text: L.UNITS[k].label, onclick: () => { this.cat = k; this.from = null; store.write('conv.cat', k); this.redraw(); } })));
      const units = L.UNITS[this.cat].units;
      if (!this.from || !units[this.from]) this.from = Object.keys(units)[0];
      const from = el('div', { class: 'seg units' });
      Object.keys(units).forEach(u => from.appendChild(el('button', { 'aria-pressed': String(u === this.from), text: units[u].label, onclick: () => { this.from = u; this.redraw(); } })));
      this.input = el('input', { type: 'text', inputmode: 'decimal', value: this.value, 'aria-label': 'Valor a converter', class: 'convin' });
      this.input.addEventListener('input', () => { this.value = this.input.value; this.results(); });
      this.out = el('div', { class: 'convout' });
      area.append(el('div', { class: 'conv' }, [cats, el('div', { class: 'convrow' }, [this.input, from]), this.out]));
      this.results();
    },
    redraw() { area.textContent = ''; this.mount(); },
    results() {
      const units = L.UNITS[this.cat].units; this.out.textContent = '';
      Object.keys(units).filter(u => u !== this.from).forEach(u => {
        let txt;
        try { txt = L.fmtNumber(L.convert(this.cat, this.from, u, this.value), 4); } catch (e) { txt = '—'; }
        this.out.appendChild(el('div', { class: 'convres' }, [el('b', { text: txt }), el('span', { text: units[u].label })]));
      });
    }
  };

  /* ---------- Cronómetro (continua a contar fora do ecrã) ---------- */
  const WATCH = {
    run: false, base: 0, startAt: 0, laps: [],
    now() { return this.base + (this.run ? Date.now() - this.startAt : 0); },
    mount() {
      this.disp = el('div', { class: 'bigtime', 'aria-live': 'off' });
      this.go = el('button', { class: 'primary big', onclick: () => this.toggle() });
      this.lap = el('button', { class: 'big', onclick: () => this.doLap() });
      this.list = el('div', { class: 'laps scroll' });
      area.append(el('div', { class: 'watch' }, [el('div', { class: 'watchmain' }, [this.disp, el('div', { class: 'row2' }, [this.go, this.lap])]), this.list]));
      this.draw(); this.loop();
    },
    toggle() { if (this.run) { this.base = this.now(); this.run = false; } else { this.startAt = Date.now(); this.run = true; this.loop(); } this.draw(); },
    doLap() {
      if (this.run) { this.laps.unshift(this.now()); }
      else { this.base = 0; this.laps = []; }
      this.draw();
    },
    loop() { cancelAnimationFrame(this.raf); const f = () => { if (current !== this || !this.disp.isConnected) return; this.disp.textContent = L.fmtStopwatch(this.now()); if (this.run) this.raf = requestAnimationFrame(f); }; f(); },
    draw() {
      this.disp.textContent = L.fmtStopwatch(this.now());
      this.go.textContent = this.run ? 'Parar' : this.base ? 'Continuar' : 'Começar';
      this.go.classList.toggle('danger', this.run);
      this.lap.textContent = this.run ? 'Volta' : 'Zerar';
      this.lap.disabled = !this.run && !this.base;
      this.list.textContent = '';
      this.laps.forEach((t, i) => {
        const prev = this.laps[i + 1] || 0;
        this.list.appendChild(el('div', { class: 'lap' }, [el('span', { text: 'Volta ' + (this.laps.length - i) }), el('span', { class: 'muted', text: '+' + L.fmtStopwatch(t - prev) }), el('b', { text: L.fmtStopwatch(t) })]));
      });
    }
  };

  /* ---------- Temporizador ---------- */
  const TIMER = {
    total: 5 * 60 * 1000, endAt: 0, left: 5 * 60 * 1000, run: false, t: 0,
    mount() {
      this.disp = el('div', { class: 'bigtime' });
      const presets = el('div', { class: 'chips presets' });
      [[1, '1 min'], [3, '3 min'], [5, '5 min'], [10, '10 min'], [15, '15 min'], [20, '20 min'], [30, '30 min'], [45, '45 min']].forEach(([m, l]) => presets.appendChild(el('button', { text: l, onclick: () => this.set(m * 60000) })));
      const adj = el('div', { class: 'row4' }, [
        el('button', { text: '−1 min', onclick: () => this.add(-60000) }), el('button', { text: '+1 min', onclick: () => this.add(60000) }),
        el('button', { text: '−10 s', onclick: () => this.add(-10000) }), el('button', { text: '+10 s', onclick: () => this.add(10000) })
      ]);
      this.go = el('button', { class: 'primary big', onclick: () => this.toggle() });
      this.reset = el('button', { class: 'big', text: 'Repor', onclick: () => { this.stopRun(); this.left = this.total; this.draw(); } });
      this.ring = el('div', { class: 'tring' }, [el('i')]);
      area.append(el('div', { class: 'timer' }, [el('div', { class: 'timermain' }, [this.ring, this.disp, el('div', { class: 'row2' }, [this.go, this.reset])]), el('div', { class: 'timerside' }, [el('div', { class: 'rowtitle', text: 'Escolhe o tempo' }), presets, adj, el('p', { class: 'hint', text: 'Quando chegar ao fim ouves três apitos curtos.' })])]));
      this.draw();
    },
    set(ms) { this.stopRun(); this.total = this.left = ms; this.draw(); },
    add(ms) { if (this.run) { this.endAt = Math.max(Date.now() + 1000, this.endAt + ms); } else { this.left = Math.max(1000, Math.min(99 * 60000, this.left + ms)); this.total = Math.max(this.total, this.left); } this.draw(); },
    toggle() {
      if (this.run) { this.left = Math.max(0, this.endAt - Date.now()); this.stopRun(); }
      else { if (this.left <= 0) this.left = this.total; this.endAt = Date.now() + this.left; this.run = true; this.t = setInterval(() => this.tick(), 250); }
      this.draw();
    },
    stopRun() { this.run = false; clearInterval(this.t); this.t = 0; },
    tick() {
      this.left = Math.max(0, this.endAt - Date.now());
      if (this.left <= 0) { this.stopRun(); beep(); U.toast('O temporizador terminou.', 'info'); }
      if (this.disp && this.disp.isConnected) this.draw();
    },
    draw() {
      const s = Math.ceil(this.left / 1000);
      this.disp.textContent = L.fmtDuration(s);
      this.go.textContent = this.run ? 'Pausa' : this.left < this.total && this.left > 0 ? 'Continuar' : 'Começar';
      this.go.classList.toggle('danger', this.run);
      this.ring.firstChild.style.width = (this.total ? 100 - Math.round(this.left / this.total * 100) : 0) + '%';
    }
  };
  let actx = null;
  function beep() {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      for (let i = 0; i < 3; i++) {
        const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + i * 0.35;
        o.frequency.value = 880; o.type = 'sine';
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.4, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
        o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + 0.3);
      }
    } catch (e) {}
  }

  /* ---------- Quadro (desenho) ---------- */
  const COLORS = ['#f2f6f8', '#c4f46c', '#7bd9e7', '#ffd170', '#fc806d', '#b99cff'];
  const DRAW = {
    color: COLORS[0], size: 8, eraser: false,
    mount() {
      this.cv = el('canvas', { class: 'board', 'aria-label': 'Quadro para desenhar' });
      const tools = el('div', { class: 'drawtools' });
      COLORS.forEach(c => tools.appendChild(el('button', { class: 'swatch', style: 'background:' + c, 'aria-label': 'Cor', 'aria-pressed': String(!this.eraser && c === this.color), onclick: () => { this.color = c; this.eraser = false; this.redrawTools(); } })));
      [[4, 'Fino'], [10, 'Médio'], [22, 'Grosso']].forEach(([s, l]) => tools.appendChild(el('button', { 'aria-pressed': String(s === this.size), text: l, 'data-size': s, onclick: () => { this.size = s; this.redrawTools(); } })));
      tools.appendChild(el('button', { 'aria-pressed': String(this.eraser), text: 'Borracha', 'data-er': '1', onclick: () => { this.eraser = !this.eraser; this.redrawTools(); } }));
      tools.appendChild(el('button', { class: 'danger', text: 'Limpar', onclick: () => this.clear() }));
      this.tools = tools;
      area.append(el('div', { class: 'draw' }, [this.cv, tools]));
      this.fit();
      let last = null;
      const pt = e => { const r = this.cv.getBoundingClientRect(); return [(e.clientX - r.left) * this.dpr, (e.clientY - r.top) * this.dpr]; };
      this.cv.addEventListener('pointerdown', e => { this.cv.setPointerCapture(e.pointerId); last = pt(e); this.line(last, last); });
      this.cv.addEventListener('pointermove', e => { if (!last) return; const p = pt(e); this.line(last, p); last = p; });
      const end = () => { if (last) { last = null; this.saveImg(); } };
      this.cv.addEventListener('pointerup', end); this.cv.addEventListener('pointercancel', end);
    },
    redrawTools() {
      this.tools.querySelectorAll('.swatch').forEach((b, i) => b.setAttribute('aria-pressed', String(!this.eraser && COLORS[i] === this.color)));
      this.tools.querySelectorAll('[data-size]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.size) === this.size)));
      this.tools.querySelector('[data-er]').setAttribute('aria-pressed', String(this.eraser));
    },
    fit() {
      const r = this.cv.getBoundingClientRect(); this.dpr = Math.min(2, window.devicePixelRatio || 1);
      this.cv.width = Math.max(1, Math.round(r.width * this.dpr)); this.cv.height = Math.max(1, Math.round(r.height * this.dpr));
      this.ctx = this.cv.getContext('2d'); this.ctx.lineCap = this.ctx.lineJoin = 'round';
      const img = this.img; if (img) { const im = new Image(); im.onload = () => this.ctx.drawImage(im, 0, 0, this.cv.width, this.cv.height); im.src = img; }
    },
    line(a, b) {
      const c = this.ctx;
      c.globalCompositeOperation = this.eraser ? 'destination-out' : 'source-over';
      c.strokeStyle = this.color; c.lineWidth = this.size * this.dpr * (this.eraser ? 2.5 : 1);
      c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0] + 0.01, b[1]); c.stroke();
    },
    saveImg() { try { this.img = this.cv.toDataURL('image/png'); } catch (e) {} },
    clear() { this.ctx.clearRect(0, 0, this.cv.width, this.cv.height); this.img = null; }
  };

  const TOOLS = { calc: CALC, conv: CONV, watch: WATCH, timer: TIMER, draw: DRAW };
  function select(id) {
    if (!TOOLS[id]) id = 'calc';
    if (current === DRAW) DRAW.saveImg();
    current = TOOLS[id];
    document.querySelectorAll('#toolMenu button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tool === id)));
    store.write('tools.last', id);
    area.textContent = ''; area.className = 'content panel toolarea t-' + id;
    current.mount();
  }
  function init() {
    area = $('toolArea');
    document.querySelectorAll('#toolMenu button').forEach(b => b.addEventListener('click', () => select(b.dataset.tool)));
    document.addEventListener('keydown', e => {
      if ($('view-tools').hidden || !current || !current.key) return;
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      current.key(e);
    });
    let rt = 0;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (current === DRAW && !$('view-tools').hidden) { DRAW.saveImg(); DRAW.fit(); } }, 200); });
  }
  function show() {
    if (!started) { started = true; select(store.read('tools.last', 'calc')); }
    else if (current === WATCH) WATCH.loop();
    else if (current === DRAW) DRAW.fit();
    else if (current === TIMER) TIMER.draw();
  }
  window.CabineTools = { init, show, select };
})();
