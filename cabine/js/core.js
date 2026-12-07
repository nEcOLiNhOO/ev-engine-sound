/* Cabine — lógica pura (sem DOM). Funciona no browser (window.CabineCore) e em Node (require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CabineCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- Rádio ---------- */
  function isHttps(url) { return typeof url === 'string' && /^https:\/\//i.test(url.trim()); }
  function isHlsUrl(url) { return typeof url === 'string' && /\.m3u8(\?|$)/i.test(url); }

  // Converte uma estação da Radio Browser API num objeto simples e seguro.
  function normalizeStation(s) {
    if (!s || typeof s !== 'object') return null;
    const url = String(s.url_resolved || s.url || '').trim();
    if (!/^https?:\/\//i.test(url)) return null;
    const name = String(s.name || '').replace(/\s+/g, ' ').trim();
    if (!name || !s.stationuuid) return null;
    const tags = String(s.tags || '').split(',').map(t => t.trim()).filter(Boolean).slice(0, 4);
    return {
      id: String(s.stationuuid),
      name: name.slice(0, 80),
      url,
      secure: isHttps(url),
      hls: s.hls === 1 || s.hls === '1' || s.hls === true || isHlsUrl(url),
      codec: String(s.codec || '').toUpperCase().slice(0, 10),
      bitrate: Number(s.bitrate) || 0,
      country: String(s.countrycode || '').toUpperCase().slice(0, 2),
      tags,
      favicon: isHttps(s.favicon) ? String(s.favicon) : '',
      votes: Number(s.votes) || 0,
      clicks: Number(s.clickcount) || 0,
      ok: s.lastcheckok === undefined ? true : Number(s.lastcheckok) === 1
    };
  }

  // Analisa a resposta da API: normaliza, remove avariadas e duplicados (mesmo nome+url).
  // opts.httpsOnly: remove as que só têm http (o Tesla abre a página em https e bloqueia conteúdo misto).
  function parseStations(json, opts) {
    opts = opts || {};
    let arr = json;
    if (typeof json === 'string') { try { arr = JSON.parse(json); } catch (e) { return []; } }
    if (!Array.isArray(arr)) return [];
    const seen = new Set();
    const out = [];
    for (const raw of arr) {
      const st = normalizeStation(raw);
      if (!st || !st.ok) continue;
      if (opts.httpsOnly && !st.secure) continue;
      const key = st.name.toLowerCase() + '|' + st.url.toLowerCase();
      const key2 = st.url.toLowerCase();
      if (seen.has(key) || seen.has(key2)) continue;
      seen.add(key); seen.add(key2);
      out.push(st);
    }
    if (opts.sort === 'votes') out.sort((a, b) => b.votes - a.votes || b.clicks - a.clicks);
    return out;
  }

  // Constrói o caminho de pesquisa da API (sem servidor).
  function buildSearchPath(mode, query, limit) {
    limit = limit || 60;
    const q = String(query || '').trim();
    const p = new URLSearchParams();
    p.set('hidebroken', 'true');
    p.set('order', 'votes');
    p.set('reverse', 'true');
    p.set('limit', String(limit));
    if (mode === 'pt') p.set('countrycode', 'PT');
    else if (mode === 'name') p.set('name', q);
    else if (mode === 'country') { if (/^[a-z]{2}$/i.test(q)) p.set('countrycode', q.toUpperCase()); else p.set('country', q); }
    else if (mode === 'tag') p.set('tag', q.toLowerCase());
    else throw new Error('modo desconhecido');
    return '/json/stations/search?' + p.toString();
  }

  function mirrorList(serversJson) {
    const base = ['de1.api.radio-browser.info', 'de2.api.radio-browser.info', 'all.api.radio-browser.info'];
    const names = Array.isArray(serversJson) ? serversJson.map(s => s && s.name).filter(n => typeof n === 'string' && /\.api\.radio-browser\.info$/.test(n)) : [];
    return Array.from(new Set(names.concat(base))).map(n => 'https://' + n);
  }

  /* ---------- Armazenamento (favoritos / recentes) ---------- */
  function memoryStorage() {
    const m = new Map();
    return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
  }
  function makeStore(storage, ns) {
    storage = storage || memoryStorage();
    const pre = 'cabine.' + (ns || '') + '.';
    function read(key, def) {
      try { const v = storage.getItem(pre + key); return v == null ? def : JSON.parse(v); } catch (e) { return def; }
    }
    function write(key, val) { try { storage.setItem(pre + key, JSON.stringify(val)); return true; } catch (e) { return false; } }
    return {
      read, write,
      list(key) { const v = read(key, []); return Array.isArray(v) ? v.filter(x => x && x.id) : []; },
      has(key, id) { return this.list(key).some(x => x.id === id); },
      toggle(key, item, max) {
        const l = this.list(key);
        const i = l.findIndex(x => x.id === item.id);
        if (i >= 0) { l.splice(i, 1); write(key, l); return false; }
        l.push(item); if (max && l.length > max) l.splice(0, l.length - max);
        write(key, l); return true;
      },
      pushRecent(key, item, max) {
        max = max || 12;
        const l = this.list(key).filter(x => x.id !== item.id);
        l.unshift(item); if (l.length > max) l.length = max;
        write(key, l); return l;
      },
      remove(key, id) { write(key, this.list(key).filter(x => x.id !== id)); }
    };
  }
  // Próximo/anterior numa lista circular.
  function cycle(list, currentId, dir) {
    if (!list || !list.length) return null;
    const i = list.findIndex(x => x.id === currentId);
    if (i < 0) return dir < 0 ? list[list.length - 1] : list[0];
    return list[(i + (dir < 0 ? -1 : 1) + list.length) % list.length];
  }

  /* ---------- YouTube ---------- */
  // Aceita link, ID de vídeo (11 car.) ou ID de playlist. Devolve {type:'video'|'playlist', id, list?, start?}
  function parseYouTube(input) {
    const s = String(input || '').trim();
    if (!s) return null;
    if (/^[\w-]{11}$/.test(s)) return { type: 'video', id: s };
    if (/^(PL|UU|OL|RD|FL|LL)[\w-]{10,}$/.test(s)) return { type: 'playlist', list: s };
    let u;
    try { u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s); } catch (e) { return null; }
    const host = u.hostname.replace(/^www\.|^m\.|^music\./, '');
    const okHost = ['youtube.com', 'youtu.be', 'youtube-nocookie.com'];
    if (!okHost.includes(host)) return null;
    const list = u.searchParams.get('list');
    const t = u.searchParams.get('t') || u.searchParams.get('start');
    const start = t ? parseTime(t) : 0;
    let id = null;
    if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
    else if (u.pathname === '/watch') id = u.searchParams.get('v');
    else { const m = u.pathname.match(/^\/(?:embed|shorts|live|v)\/([\w-]{11})/); if (m) id = m[1]; }
    if (id && /^[\w-]{11}$/.test(id)) { const r = { type: 'video', id }; if (list) r.list = list; if (start) r.start = start; return r; }
    if (list && /^[\w-]{10,}$/.test(list)) return { type: 'playlist', list };
    return null;
  }
  function parseTime(t) {
    if (/^\d+$/.test(t)) return Number(t);
    const m = String(t).match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
    if (!m) return 0;
    return (Number(m[1]) || 0) * 3600 + (Number(m[2]) || 0) * 60 + (Number(m[3]) || 0);
  }
  const YT_BASE = 'https://www.youtube-nocookie.com/embed/';
  function ytEmbedUrl(p, opts) {
    opts = opts || {};
    const q = new URLSearchParams({ autoplay: '1', rel: '0', modestbranding: '1', playsinline: '1' });
    if (opts.origin) q.set('origin', opts.origin);
    if (p.type === 'video') { if (p.list) q.set('list', p.list); if (p.start) q.set('start', String(p.start)); return YT_BASE + p.id + '?' + q; }
    if (p.type === 'playlist') { q.set('list', p.list); return YT_BASE + 'videoseries?' + q; }
    if (p.type === 'channelLive') { q.set('channel', p.channel); return YT_BASE + 'live_stream?' + q; }
    if (p.type === 'uploads') { q.set('list', uploadsPlaylist(p.channel)); return YT_BASE + 'videoseries?' + q; }
    return null;
  }
  // Playlist de "vídeos carregados" de um canal: UC… -> UU…
  function uploadsPlaylist(channelId) {
    if (!/^UC[\w-]{22}$/.test(channelId || '')) throw new Error('ID de canal inválido');
    return 'UU' + channelId.slice(2);
  }

  /* ---------- 2048 ---------- */
  // Desliza uma linha para a esquerda: [2,2,4,0] -> {row:[4,4,0,0], score:4}
  function slideRow(row) {
    const vals = row.filter(v => v);
    const out = []; let score = 0;
    for (let i = 0; i < vals.length; i++) {
      if (i + 1 < vals.length && vals[i] === vals[i + 1]) { out.push(vals[i] * 2); score += vals[i] * 2; i++; }
      else out.push(vals[i]);
    }
    while (out.length < row.length) out.push(0);
    return { row: out, score };
  }
  function cloneGrid(g) { return g.map(r => r.slice()); }
  function transpose(g) { return g[0].map((_, c) => g.map(r => r[c])); }
  // dir: 'left'|'right'|'up'|'down'. Devolve {grid, score, moved}
  function move2048(grid, dir) {
    let g = cloneGrid(grid);
    const rev = r => r.slice().reverse();
    if (dir === 'up' || dir === 'down') g = transpose(g);
    if (dir === 'right' || dir === 'down') g = g.map(rev);
    let score = 0;
    g = g.map(r => { const s = slideRow(r); score += s.score; return s.row; });
    if (dir === 'right' || dir === 'down') g = g.map(rev);
    if (dir === 'up' || dir === 'down') g = transpose(g);
    const moved = g.some((r, i) => r.some((v, j) => v !== grid[i][j]));
    return { grid: g, score, moved };
  }
  function emptyGrid(n) { return Array.from({ length: n || 4 }, () => Array(n || 4).fill(0)); }
  function addRandomTile(grid, rnd) {
    rnd = rnd || Math.random;
    const cells = [];
    grid.forEach((r, i) => r.forEach((v, j) => { if (!v) cells.push([i, j]); }));
    if (!cells.length) return grid;
    const g = cloneGrid(grid);
    const [i, j] = cells[Math.floor(rnd() * cells.length)];
    g[i][j] = rnd() < 0.9 ? 2 : 4;
    return g;
  }
  function canMove2048(grid) {
    return ['left', 'right', 'up', 'down'].some(d => move2048(grid, d).moved);
  }

  /* ---------- 4 em Linha ---------- */
  const C4_ROWS = 6, C4_COLS = 7;
  function c4New() { return Array.from({ length: C4_ROWS }, () => Array(C4_COLS).fill(0)); }
  // Larga uma peça na coluna; devolve a linha onde caiu ou -1 se cheia. board[0] é o topo.
  function c4Drop(board, col, player) {
    if (col < 0 || col >= C4_COLS) return -1;
    for (let r = C4_ROWS - 1; r >= 0; r--) { if (!board[r][col]) { board[r][col] = player; return r; } }
    return -1;
  }
  // Devolve as 4+ casas vencedoras que passam por (r,c), ou null.
  function c4WinAt(board, r, c) {
    const p = board[r] && board[r][c];
    if (!p) return null;
    const dirs = [[0, 1], [1, 0], [1, 1], [1, -1]];
    for (const [dr, dc] of dirs) {
      const cells = [[r, c]];
      for (const s of [1, -1]) {
        let rr = r + dr * s, cc = c + dc * s;
        while (rr >= 0 && rr < C4_ROWS && cc >= 0 && cc < C4_COLS && board[rr][cc] === p) { cells.push([rr, cc]); rr += dr * s; cc += dc * s; }
      }
      if (cells.length >= 4) return cells;
    }
    return null;
  }
  function c4Winner(board) {
    for (let r = 0; r < C4_ROWS; r++) for (let c = 0; c < C4_COLS; c++) { if (board[r][c] && c4WinAt(board, r, c)) return board[r][c]; }
    return 0;
  }
  function c4Full(board) { return board[0].every(v => v); }

  /* ---------- Memória ---------- */
  function shuffle(arr, rnd) {
    rnd = rnd || Math.random;
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  function memoryDeck(pairs, rnd) {
    const ids = Array.from({ length: pairs }, (_, i) => i);
    return shuffle(ids.concat(ids), rnd);
  }

  /* ---------- Cobra ---------- */
  const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  function isOpposite(a, b) { const x = DIRS[a], y = DIRS[b]; return !!x && !!y && x[0] === -y[0] && x[1] === -y[1]; }
  // state: {w,h,snake:[[x,y]...] (cabeça primeiro), dir, food:[x,y], alive, score}
  function snakeStep(state, rnd) {
    if (!state.alive) return state;
    const d = DIRS[state.dir];
    const head = [state.snake[0][0] + d[0], state.snake[0][1] + d[1]];
    const eat = state.food && head[0] === state.food[0] && head[1] === state.food[1];
    const body = eat ? state.snake : state.snake.slice(0, -1);
    const hitWall = head[0] < 0 || head[1] < 0 || head[0] >= state.w || head[1] >= state.h;
    const hitSelf = body.some(p => p[0] === head[0] && p[1] === head[1]);
    if (hitWall || hitSelf) return Object.assign({}, state, { alive: false });
    const snake = [head].concat(body);
    let food = state.food, score = state.score;
    if (eat) { score += 1; food = placeFood(state.w, state.h, snake, rnd); }
    return Object.assign({}, state, { snake, food, score });
  }
  function placeFood(w, h, snake, rnd) {
    rnd = rnd || Math.random;
    const free = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!snake.some(p => p[0] === x && p[1] === y)) free.push([x, y]);
    return free.length ? free[Math.floor(rnd() * free.length)] : null;
  }


  // Configuração do hls.js. Se referrerPolicy for dado, usa o FetchLoader e aplica-o
  // só a esses pedidos (o XHR não deixa mudar o Referer).
  function hlsLoaderConfig(base, opts) {
    const cfg = Object.assign({ enableWorker: true, maxBufferLength: 20 }, base || {});
    opts = opts || {};
    const policy = opts.referrerPolicy;
    if (policy === 'same-origin' || policy === 'no-referrer') {
      cfg.progressive = true;
      cfg.fetchSetup = function (context, initParams) {
        return new Request(context.url, Object.assign({}, initParams || {}, { referrerPolicy: policy }));
      };
      // xhrSetup existe para a API do hls.js, mas um XHR não pode forçar Referer/referrerPolicy.
      cfg.xhrSetup = function () {};
    }
    return cfg;
  }

  return {
    isHttps, isHlsUrl, hlsLoaderConfig, normalizeStation, parseStations, buildSearchPath, mirrorList,
    memoryStorage, makeStore, cycle,
    parseYouTube, parseTime, ytEmbedUrl, uploadsPlaylist,
    slideRow, move2048, emptyGrid, addRandomTile, canMove2048,
    C4_ROWS, C4_COLS, c4New, c4Drop, c4WinAt, c4Winner, c4Full,
    shuffle, memoryDeck,
    DIRS, isOpposite, snakeStep, placeFood
  };
});
