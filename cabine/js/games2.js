/* Cabine — mais jogos: Galo, Forca, Quiz e Sudoku (só com o carro parado não é preciso: não há vídeo). */
(function () {
  'use strict';
  const L = window.CabineLogic, U = window.CabineUI, D2 = window.CabineData2, G = window.CabineGames;
  const { el, store } = U;
  const K = G.kit;
  function seg(options, cur, onPick, cls) {
    const box = el('div', { class: 'seg mini ' + (cls || '') });
    options.forEach(([v, label]) => box.appendChild(el('button', { 'aria-pressed': String(v === cur), text: label, onclick: () => onPick(v) })));
    return box;
  }

  /* ---------- Jogo do Galo ---------- */
  const GALO = {
    mode: store.read('galo.mode', 'facil'),
    start() {
      this.b = Array(9).fill(''); this.turn = 'X'; this.over = null;
      this.score = store.read('galo.score', { you: 0, cab: 0, draw: 0 });
      const area = K.area; area.textContent = '';
      this.grid = el('div', { class: 'ttt', role: 'grid', 'aria-label': 'Tabuleiro do Jogo do Galo' });
      for (let i = 0; i < 9; i++) this.grid.appendChild(el('button', { 'data-i': i, 'aria-label': 'Casa ' + (i + 1), onclick: () => this.play(i) }));
      const side = el('div', { class: 'gside' }, [
        el('div', { class: 'rowtitle', text: 'Adversário' }),
        seg([['facil', 'Cabine fácil'], ['dificil', 'Cabine difícil'], ['2', '2 jogadores']], this.mode, v => { this.mode = v; store.write('galo.mode', v); this.start(); }, 'col'),
        this.msg = el('div', { class: 'gmsg', 'aria-live': 'polite' })
      ]);
      area.append(this.grid, side);
      this.draw();
    },
    play(i) {
      if (this.over || this.b[i]) return;
      if (this.mode !== '2' && this.turn !== 'X') return;
      this.b[i] = this.turn; this.turn = this.turn === 'X' ? 'O' : 'X';
      this.check();
      if (!this.over && this.mode !== '2' && this.turn === 'O') {
        this.draw();
        this.t = setTimeout(() => { const m = L.tttBestMove(this.b, 'O', this.mode); if (m >= 0) { this.b[m] = 'O'; this.turn = 'X'; this.check(); } this.draw(); }, 380);
      }
      this.draw();
    },
    check() {
      const w = L.tttWinner(this.b); if (!w) return;
      this.over = w;
      if (this.mode !== '2') {
        if (w.who === 'X') this.score.you++; else if (w.who === 'O') this.score.cab++; else this.score.draw++;
        store.write('galo.score', this.score);
      }
    },
    draw() {
      Array.from(this.grid.children).forEach((c, i) => {
        c.textContent = this.b[i]; c.className = this.b[i] ? 'm' + this.b[i] : '';
        if (this.over && this.over.line && this.over.line.includes(i)) c.classList.add('win');
        c.disabled = !!this.over && !this.b[i];
      });
      const two = this.mode === '2';
      let m;
      if (this.over) m = this.over.who === 'draw' ? 'Empate!' : two ? 'Ganhou o ' + this.over.who + '!' : this.over.who === 'X' ? 'Ganhaste!' : 'Ganhou a Cabine.';
      else m = two ? 'Vez do ' + this.turn : this.turn === 'X' ? 'A tua vez (X)' : 'A Cabine está a pensar…';
      this.msg.textContent = m;
      K.setInfo(two ? [['Vez', this.over ? '—' : this.turn], ['Modo', '2 jogadores', 'wide hint2']] :
        [['Tu', this.score.you], ['Cabine', this.score.cab], ['Empates', this.score.draw], ['Nível', this.mode === 'facil' ? 'Fácil' : 'Difícil', 'hint2']]);
    },
    stop() { clearTimeout(this.t); }
  };

  /* ---------- Forca ---------- */
  const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  const FORCA = {
    start() {
      const cats = Object.keys(D2.hangman);
      this.cat = this.pickCat || cats[Math.floor(Math.random() * cats.length)];
      const words = D2.hangman[this.cat];
      let w; do { w = words[Math.floor(Math.random() * words.length)]; } while (words.length > 1 && w === this.word);
      this.word = w; this.guessed = [];
      this.stats = store.read('forca.stats', { win: 0, lose: 0 });
      const area = K.area; area.textContent = '';
      this.svg = el('div', { class: 'hmfig' });
      this.mask = el('div', { class: 'hmword', 'aria-live': 'polite' });
      this.kb = el('div', { class: 'hmkb' });
      LETTERS.forEach(l => this.kb.appendChild(el('button', { text: l, 'data-l': l.toLowerCase(), onclick: () => this.guess(l) })));
      const catSel = el('div', { class: 'chips hmcats' });
      [['', 'Qualquer']].concat(cats.map(c => [c, c])).forEach(([v, lab]) => catSel.appendChild(el('button', { 'aria-pressed': String((this.pickCat || '') === v), text: lab, onclick: () => { this.pickCat = v || null; this.start(); } })));
      area.append(el('div', { class: 'hmwrap' }, [el('div', { class: 'hmtop' }, [this.svg, el('div', { class: 'hmright' }, [el('div', { class: 'hmcat', text: 'Categoria: ' + this.cat }), this.mask])]), this.kb, catSel]));
      this.draw();
    },
    guess(l) {
      const s = L.hmState(this.word, this.guessed);
      if (s.won || s.lost) return;
      const k = L.hmLetter(l); if (!k || this.guessed.includes(k)) return;
      this.guessed.push(k);
      const n = L.hmState(this.word, this.guessed);
      if (n.won) this.stats.win++; else if (n.lost) this.stats.lose++;
      if (n.won || n.lost) store.write('forca.stats', this.stats);
      this.draw();
    },
    draw() {
      const s = L.hmState(this.word, this.guessed);
      const parts = ['<circle cx="140" cy="62" r="18"/>', '<path d="M140 80v52"/>', '<path d="M140 94l-24 22"/>', '<path d="M140 94l24 22"/>', '<path d="M140 132l-22 32"/>', '<path d="M140 132l22 32"/>'];
      this.svg.innerHTML = '<svg viewBox="0 0 200 200" aria-hidden="true"><g fill="none" stroke="#5f7486" stroke-width="6" stroke-linecap="round"><path d="M30 186h110M60 186V20h80v24"/></g><g fill="none" stroke="#fc806d" stroke-width="6" stroke-linecap="round">' + parts.slice(0, s.wrongCount).join('') + '</g></svg>';
      this.mask.textContent = '';
      const shown = s.lost ? this.word : s.mask;
      // Uma caixa por palavra, para não partir palavras a meio.
      let w = null;
      Array.from(shown).forEach((ch, i) => {
        if (ch === ' ') { w = null; return; }
        if (!w) { w = el('span', { class: 'hmw' }); this.mask.appendChild(w); }
        w.appendChild(el('span', { class: ch === '-' ? 'dash' : s.lost && s.mask[i] === '_' ? 'miss' : '', text: ch === '_' ? '' : ch.toUpperCase() }));
      });
      this.kb.querySelectorAll('button').forEach(b => {
        const used = this.guessed.includes(b.dataset.l);
        b.disabled = used || s.won || s.lost;
        b.className = used ? (s.wrong.includes(b.dataset.l) ? 'bad' : 'good') : '';
      });
      K.setInfo([['Vidas', s.left], ['Erradas', s.wrong.join(' ').toUpperCase() || '—'],
        ['Ganhos', this.stats.win], ['Perdidos', this.stats.lose],
        [s.won ? 'Boa!' : s.lost ? 'Era…' : 'Dica', s.won ? 'Acertaste!' : s.lost ? this.word : 'Acentos contam como a letra simples', 'wide hint2']]);
    },
    rawKey(e) { if (/^[a-zA-Z]$/.test(e.key)) { this.guess(e.key); return true; } return false; },
    stop() {}
  };

  /* ---------- Quiz ---------- */
  const QUIZ = {
    cat: null,
    start() {
      this.round = L.quizRound(D2.quiz, 10, this.cat); this.i = 0; this.score = 0; this.answered = false;
      this.best = store.read('quiz.best', {});
      const area = K.area; area.textContent = '';
      this.box = el('div', { class: 'quiz' }); area.appendChild(this.box);
      this.draw();
    },
    cats() { return Array.from(new Set(D2.quiz.map(q => q.cat))); },
    draw() {
      const box = this.box; box.textContent = '';
      const bk = this.cat || 'Tudo';
      if (this.i >= this.round.length) {
        const total = this.round.length;
        if (!this.best[bk] || this.score > this.best[bk]) { this.best[bk] = this.score; store.write('quiz.best', this.best); }
        box.append(el('div', { class: 'qend' }, [
          el('div', { class: 'qscore', text: this.score + ' / ' + total }),
          el('div', { class: 'qverdict', text: L.quizVerdict(this.score, total) }),
          el('button', { class: 'primary big', text: 'Jogar outra vez', onclick: () => this.start() })
        ]));
      } else {
        const q = this.round[this.i];
        const answers = el('div', { class: 'qans' });
        q.answers.forEach((a, k) => answers.appendChild(el('button', { text: a, onclick: ev => this.answer(k, ev.currentTarget) })));
        box.append(el('div', { class: 'qhead' }, [el('span', { class: 'badge blue', text: q.cat }), el('span', { text: 'Pergunta ' + (this.i + 1) + ' de ' + this.round.length })]),
          el('div', { class: 'qq', text: q.q }), answers, this.next = el('button', { class: 'primary qnext', hidden: true, text: this.i + 1 < this.round.length ? 'Seguinte' : 'Ver resultado', onclick: () => { this.i++; this.answered = false; this.draw(); } }));
      }
      const chips = el('div', { class: 'chips qcats' });
      [[null, 'Tudo']].concat(this.cats().map(c => [c, c])).forEach(([v, lab]) => chips.appendChild(el('button', { 'aria-pressed': String(this.cat === v), text: lab, onclick: () => { this.cat = v; this.start(); } })));
      box.appendChild(chips);
      K.setInfo([['Pontos', this.score], ['Recorde', this.best[bk] || 0], ['Categoria', bk, 'wide hint2']]);
    },
    answer(k) {
      if (this.answered) return; this.answered = true;
      const q = this.round[this.i], ok = k === q.correct;
      if (ok) this.score++;
      this.box.querySelectorAll('.qans button').forEach((b, j) => { b.disabled = true; if (j === q.correct) b.classList.add('right'); else if (j === k) b.classList.add('wrong'); });
      this.next.hidden = false; this.next.focus();
      K.setInfo([['Pontos', this.score], ['Recorde', this.best[this.cat || 'Tudo'] || 0], [ok ? 'Certo!' : 'Errado', ok ? 'Muito bem.' : 'Era: ' + q.answers[q.correct], 'wide hint2']]);
    },
    stop() {}
  };

  /* ---------- Sudoku ---------- */
  const SUDOKU = {
    level: store.read('sdk.level', 'facil'),
    start(keep) {
      const saved = keep ? store.read('sdk.game', null) : null;
      if (saved && saved.puzzle && saved.level === this.level) Object.assign(this, { puzzle: saved.puzzle, solution: saved.solution, grid: saved.grid, secs: saved.secs || 0, hints: saved.hints || 0 });
      else { const g = L.sdkGenerate(this.level); this.puzzle = g.puzzle; this.solution = g.solution; this.grid = g.puzzle.slice(); this.secs = 0; this.hints = 0; }
      this.sel = -1; this.done = L.sdkDone(this.grid, this.solution);
      const area = K.area; area.textContent = '';
      this.board = el('div', { class: 'sdk', role: 'grid', 'aria-label': 'Sudoku' });
      for (let i = 0; i < 81; i++) {
        const r = Math.floor(i / 9), c = i % 9;
        this.board.appendChild(el('button', { class: (c % 3 === 2 && c < 8 ? 'br ' : '') + (r % 3 === 2 && r < 8 ? 'bb' : ''), 'data-i': i, 'aria-label': 'Linha ' + (r + 1) + ', coluna ' + (c + 1), onclick: () => { this.sel = i; this.draw(); } }));
      }
      const pad = el('div', { class: 'sdkpad' });
      for (let n = 1; n <= 9; n++) pad.appendChild(el('button', { text: String(n), onclick: () => this.put(n) }));
      pad.appendChild(el('button', { class: 'wide', text: 'Apagar', onclick: () => this.put(0) }));
      pad.appendChild(el('button', { class: 'wide', text: 'Ajuda', onclick: () => this.hint() }));
      const side = el('div', { class: 'gside' }, [
        seg([['facil', 'Fácil'], ['medio', 'Médio'], ['dificil', 'Difícil']], this.level, v => { this.level = v; store.write('sdk.level', v); this.start(); }),
        pad
      ]);
      area.append(this.board, side);
      clearInterval(this.timer);
      this.timer = setInterval(() => { if (!this.done && !document.hidden) { this.secs++; if (this.secs % 5 === 0) this.save(); this.info(); } }, 1000);
      this.draw();
    },
    save() { store.write('sdk.game', { level: this.level, puzzle: this.puzzle, solution: this.solution, grid: this.grid, secs: this.secs, hints: this.hints }); },
    put(n) {
      const i = this.sel; if (this.done || i < 0 || this.puzzle[i]) return;
      this.grid[i] = n; this.check(); this.save(); this.draw();
    },
    hint() {
      if (this.done) return;
      let i = this.sel;
      if (i < 0 || this.puzzle[i] || this.grid[i] === this.solution[i]) { i = this.grid.findIndex((v, k) => v !== this.solution[k]); }
      if (i < 0) return;
      this.grid[i] = this.solution[i]; this.sel = i; this.hints++; this.check(); this.save(); this.draw();
    },
    check() {
      if (L.sdkDone(this.grid, this.solution)) {
        this.done = true;
        const best = store.read('sdk.best', {});
        if (!best[this.level] || this.secs < best[this.level]) { best[this.level] = this.secs; store.write('sdk.best', best); }
        store.write('sdk.game', null);
        U.toast('Sudoku resolvido em ' + L.fmtDuration(this.secs) + '!', 'info');
      }
    },
    draw() {
      const bad = L.sdkConflicts(this.grid);
      const sv = this.sel >= 0 ? this.grid[this.sel] : 0;
      const sr = Math.floor(this.sel / 9), sc = this.sel % 9;
      Array.from(this.board.children).forEach((b, i) => {
        const v = this.grid[i], r = Math.floor(i / 9), c = i % 9;
        b.textContent = v ? String(v) : '';
        b.classList.toggle('given', !!this.puzzle[i]);
        b.classList.toggle('sel', i === this.sel);
        b.classList.toggle('peer', this.sel >= 0 && i !== this.sel && (r === sr || c === sc || (Math.floor(r / 3) === Math.floor(sr / 3) && Math.floor(c / 3) === Math.floor(sc / 3))));
        b.classList.toggle('same', !!sv && v === sv && i !== this.sel);
        b.classList.toggle('bad', bad.has(i) && !this.puzzle[i]);
      });
      this.board.classList.toggle('solved', this.done);
      this.info();
    },
    info() {
      const best = store.read('sdk.best', {})[this.level];
      K.setInfo([['Tempo', L.fmtDuration(this.secs)], ['Recorde', best ? L.fmtDuration(best) : '—'], ['Ajudas', this.hints], ['Faltam', this.grid.filter(v => !v).length],
        [this.done ? 'Resolvido!' : 'Como jogar', this.done ? 'Toca em Novo jogo' : 'Toca numa casa e depois num número', 'wide hint2']]);
    },
    rawKey(e) {
      if (/^[1-9]$/.test(e.key)) { this.put(Number(e.key)); return true; }
      if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') { this.put(0); return true; }
      return false;
    },
    key(d) {
      if (this.sel < 0) this.sel = 0;
      const r = Math.floor(this.sel / 9), c = this.sel % 9;
      const m = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] }[d];
      this.sel = Math.max(0, Math.min(8, r + m[0])) * 9 + Math.max(0, Math.min(8, c + m[1])); this.draw();
    },
    stop() { clearInterval(this.timer); this.timer = 0; if (this.grid && !this.done) this.save(); }
  };
  // Ao abrir o Sudoku pela primeira vez, continua o jogo guardado.
  const sdkStart = SUDOKU.start; let sdkFirst = true;
  SUDOKU.start = function (keep) { const k = sdkFirst || keep === true; sdkFirst = false; return sdkStart.call(this, k); };

  G.register('galo', GALO);
  G.register('forca', FORCA);
  G.register('quiz', QUIZ);
  G.register('sudoku', SUDOKU);
})();
