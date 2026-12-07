/* Cabine — jogos simples para o ecrã tátil (só com o carro parado). */
(function () {
  'use strict';
  const C = window.CabineCore, U = window.CabineUI;
  const { el, store } = U;
  const $ = id => document.getElementById(id);
  let area, info, current = null;

  function setInfo(rows) {
    info.textContent = '';
    rows.forEach(([label, val, cls]) => info.appendChild(el('div', { class: cls || null }, [label, el('br'), el('b', { text: String(val) })])));
  }
  function pad(onDir) {
    const p = el('div', { class: 'pad' });
    [['u', 'up', '▲'], ['l', 'left', '◀'], ['r', 'right', '▶'], ['d', 'down', '▼']].forEach(([c, d, t]) =>
      p.appendChild(el('button', { class: c, 'aria-label': d, onclick: () => onDir(d), text: t })));
    return p;
  }
  function swipe(node, onDir) {
    let sx = 0, sy = 0, on = false;
    node.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; on = true; });
    node.addEventListener('pointerup', e => {
      if (!on) return; on = false;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 30) return;
      onDir(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
    });
  }

  /* ---------- 2048 ---------- */
  const G2048 = {
    start() {
      this.score = 0; this.over = false; this.best = store.read('g2048.best', 0);
      this.grid = C.addRandomTile(C.addRandomTile(C.emptyGrid(4)));
      area.textContent = '';
      this.board = el('div', { class: 'g2048' });
      swipe(this.board, d => this.move(d));
      area.append(this.board, pad(d => this.move(d)));
      this.draw();
    },
    move(d) {
      if (this.over) return;
      const r = C.move2048(this.grid, d);
      if (!r.moved) return;
      this.grid = C.addRandomTile(r.grid); this.score += r.score;
      if (this.score > this.best) { this.best = this.score; store.write('g2048.best', this.best); }
      if (!C.canMove2048(this.grid)) { this.over = true; U.toast('Fim do jogo! Pontos: ' + this.score, 'info'); }
      this.draw();
    },
    draw() {
      this.board.textContent = '';
      this.grid.forEach(row => row.forEach(v => this.board.appendChild(el('div', { class: 'c' + (v > 512 ? ' big' : ''), 'data-v': String(v), text: v || '' }))));
      setInfo([['Pontos', this.score], ['Recorde', this.best], ['Como jogar', 'Desliza ou usa as setas', 'wide hint2']]);
    },
    key(d) { this.move(d); },
    stop() {}
  };

  /* ---------- 4 em Linha (2 jogadores) ---------- */
  const C4 = {
    start() {
      this.board = C.c4New(); this.turn = 1; this.winner = 0; this.win = null;
      this.wins = this.wins || { 1: 0, 2: 0 };
      area.textContent = '';
      this.grid = el('div', { class: 'c4' });
      area.appendChild(this.grid);
      this.draw();
    },
    drop(col) {
      if (this.winner) return;
      const r = C.c4Drop(this.board, col, this.turn);
      if (r < 0) return;
      const w = C.c4WinAt(this.board, r, col);
      if (w) { this.winner = this.turn; this.win = w; this.wins[this.turn]++; U.toast((this.turn === 1 ? 'Vermelho' : 'Amarelo') + ' ganhou!', 'info'); }
      else if (C.c4Full(this.board)) { this.winner = 3; U.toast('Empate!', 'info'); }
      else this.turn = 3 - this.turn;
      this.draw();
    },
    draw() {
      this.grid.textContent = '';
      const winSet = new Set((this.win || []).map(([r, c]) => r + ',' + c));
      for (let r = 0; r < C.C4_ROWS; r++) for (let c = 0; c < C.C4_COLS; c++) {
        const v = this.board[r][c];
        this.grid.appendChild(el('button', { class: (v ? 'p' + v : '') + (winSet.has(r + ',' + c) ? ' win' : ''), 'aria-label': 'Coluna ' + (c + 1), onclick: () => this.drop(c) }));
      }
      const who = this.winner === 3 ? 'Empate' : this.winner ? (this.winner === 1 ? 'Vermelho ganhou' : 'Amarelo ganhou') : (this.turn === 1 ? 'Vermelho' : 'Amarelo');
      setInfo([[this.winner ? 'Resultado' : 'Vez de', who, 'wide'], ['Vermelho', this.wins[1]], ['Amarelo', this.wins[2]]]);
    },
    stop() {}
  };

  /* ---------- Memória ---------- */
  const SYMBOLS = [['★', '#ffd170'], ['♥', '#fc806d'], ['♦', '#7bd9e7'], ['♣', '#6fe3a1'], ['♠', '#c4f46c'], ['●', '#b99cff'], ['▲', '#ff9fd1'], ['■', '#ffb25a'], ['✚', '#9aafbf']];
  const MEM = {
    start() {
      this.deck = C.memoryDeck(9); this.up = []; this.done = new Set(); this.moves = 0; this.lock = false;
      this.best = store.read('mem.best', 0);
      area.textContent = '';
      this.grid = el('div', { class: 'mem' }); area.appendChild(this.grid);
      this.draw();
    },
    flip(i) {
      if (this.lock || this.done.has(i) || this.up.includes(i)) return;
      this.up.push(i);
      if (this.up.length === 2) {
        this.moves++;
        const [a, b] = this.up;
        if (this.deck[a] === this.deck[b]) { this.done.add(a); this.done.add(b); this.up = []; if (this.done.size === this.deck.length) this.finish(); }
        else { this.lock = true; this.t = setTimeout(() => { this.up = []; this.lock = false; this.draw(); }, 900); }
      }
      this.draw();
    },
    finish() {
      if (!this.best || this.moves < this.best) { this.best = this.moves; store.write('mem.best', this.best); }
      U.toast('Muito bem! ' + this.moves + ' jogadas.', 'info');
    },
    draw() {
      this.grid.textContent = '';
      this.deck.forEach((s, i) => {
        const shown = this.up.includes(i) || this.done.has(i);
        const b = el('button', { class: (shown ? 'up' : '') + (this.done.has(i) ? ' done' : ''), 'aria-label': 'Carta ' + (i + 1), onclick: () => this.flip(i), text: shown ? SYMBOLS[s][0] : '' });
        if (shown) b.style.color = '#0d141b', b.style.background = SYMBOLS[s][1];
        this.grid.appendChild(b);
      });
      setInfo([['Jogadas', this.moves], ['Pares', (this.done.size / 2) + ' / 9'], ['Recorde (jogadas)', this.best || '—', 'wide']]);
    },
    stop() { clearTimeout(this.t); }
  };

  /* ---------- Cobra ---------- */
  const SNAKE = {
    W: 20, H: 14,
    start() {
      this.stop();
      const mid = [Math.floor(this.W / 2), Math.floor(this.H / 2)];
      this.s = { w: this.W, h: this.H, snake: [mid, [mid[0] - 1, mid[1]], [mid[0] - 2, mid[1]]], dir: 'right', food: null, alive: true, score: 0 };
      this.s.food = C.placeFood(this.W, this.H, this.s.snake);
      this.queue = []; this.best = store.read('snake.best', 0); this.paused = false;
      area.textContent = '';
      this.cv = el('canvas', { class: 'snake', width: '600', height: '420' });
      swipe(this.cv, d => this.turn(d));
      this.pauseBtn = el('button', { class: 'big', onclick: () => this.togglePause(), text: 'Pausa' });
      const right = el('div', { style: 'display:flex;flex-direction:column;gap:12px;align-items:center' }, [pad(d => this.turn(d)), this.pauseBtn]);
      area.append(el('div', { class: 'snakewrap' }, [this.cv, right]));
      this.ctx = this.cv.getContext('2d');
      this.draw(); this.timer = setInterval(() => this.tick(), 160);
    },
    turn(d) {
      const last = this.queue.length ? this.queue[this.queue.length - 1] : this.s.dir;
      if (d === last || C.isOpposite(d, last)) return;
      if (this.queue.length < 3) this.queue.push(d);
    },
    togglePause() { if (!this.s.alive) return; this.paused = !this.paused; this.pauseBtn.textContent = this.paused ? 'Continuar' : 'Pausa'; },
    tick() {
      if (this.paused || !this.s.alive) return;
      if (this.queue.length) this.s.dir = this.queue.shift();
      this.s = C.snakeStep(this.s);
      if (!this.s.alive) {
        if (this.s.score > this.best) { this.best = this.s.score; store.write('snake.best', this.best); }
        U.toast('Bateste! Pontos: ' + this.s.score, 'info');
      }
      this.draw();
    },
    draw() {
      const cx = this.ctx, cw = 600 / this.W, ch = 420 / this.H;
      cx.fillStyle = '#0d141b'; cx.fillRect(0, 0, 600, 420);
      if (this.s.food) { cx.fillStyle = '#fc806d'; cx.beginPath(); cx.arc((this.s.food[0] + .5) * cw, (this.s.food[1] + .5) * ch, cw * .38, 0, 7); cx.fill(); }
      this.s.snake.forEach((p, i) => { cx.fillStyle = i ? '#7fb34a' : '#c4f46c'; cx.fillRect(p[0] * cw + 2, p[1] * ch + 2, cw - 4, ch - 4); });
      if (!this.s.alive) { cx.fillStyle = '#000a'; cx.fillRect(0, 0, 600, 420); cx.fillStyle = '#fff'; cx.font = '800 40px system-ui'; cx.textAlign = 'center'; cx.fillText('Fim · toca em Novo jogo', 300, 220); }
      setInfo([['Pontos', this.s.score], ['Recorde', this.best], ['Como jogar', 'Setas ou desliza', 'wide hint2']]);
    },
    key(d) { this.turn(d); },
    stop() { clearInterval(this.timer); this.timer = 0; }
  };

  const GAMES = { g2048: G2048, c4: C4, mem: MEM, snake: SNAKE };
  // Outros ficheiros (games2.js) registam jogos aqui.
  function register(id, game) { GAMES[id] = game; }
  const kit = { get area() { return area; }, setInfo, pad, swipe };
  function select(id) {
    if (current) current.stop();
    if (!GAMES[id]) id = 'g2048';
    current = GAMES[id];
    document.querySelectorAll('#gameMenu button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.game === id)));
    store.write('games.last', id);
    current.start();
  }
  function init() {
    area = $('gameArea'); info = $('gameInfo');
    document.querySelectorAll('#gameMenu button').forEach(b => b.addEventListener('click', () => select(b.dataset.game)));
    $('gameNew').addEventListener('click', () => current && current.start());
    document.addEventListener('keydown', e => {
      if ($('view-games').hidden || !current || !current.key) return;
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      if (current.rawKey && current.rawKey(e)) return;
      const m = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[e.key];
      if (m) { e.preventDefault(); current.key(m); }
    });
  }
  let started = false;
  function show() { if (!started) { started = true; select(store.read('games.last', 'g2048')); } else if (current === SNAKE && SNAKE.s && SNAKE.s.alive && !SNAKE.timer) { SNAKE.paused = true; SNAKE.pauseBtn.textContent = 'Continuar'; SNAKE.timer = setInterval(() => SNAKE.tick(), 160); } }
  function hide() { if (current === SNAKE) SNAKE.stop(); }
  window.CabineGames = { init, show, hide, select, register, kit };
})();
