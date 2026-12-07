/* Cabine v2 — lógica pura das apps novas (sem DOM). Browser: window.CabineLogic · Node: require. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CabineLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ================= Navegação ================= */
  const APPS = ['home', 'radio', 'podcasts', 'youtube', 'tv', 'weather', 'wiki', 'games', 'tools', 'settings'];
  const ALIASES = { tempo: 'weather', meteorologia: 'weather', wikipedia: 'wiki', jogos: 'games', ferramentas: 'tools', definicoes: 'settings', radio: 'radio', inicio: 'home' };
  // Lê '#/radio', '#radio', '?app=radio' ou o antigo '?tab=radio'. Desconhecido → 'home'.
  function parseRoute(hash, search) {
    let id = String(hash || '').replace(/^#\/?/, '').split(/[/?&]/)[0].toLowerCase();
    if (!id && search) {
      const m = String(search).match(/[?&](?:app|tab)=([\w-]+)/i);
      if (m) id = m[1].toLowerCase();
    }
    id = ALIASES[id] || id;
    return APPS.includes(id) ? id : 'home';
  }

  /* ================= Texto e números ================= */
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };
  function decodeEntities(s) {
    return String(s || '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+|#39);/gi, (m, e) => {
      if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; }
      return Object.prototype.hasOwnProperty.call(ENT, e.toLowerCase()) ? ENT[e.toLowerCase()] : m;
    });
  }
  function stripTags(html) { return decodeEntities(String(html || '').replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim(); }
  function fold(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  function fmtNumber(n, maxDec) {
    if (typeof n !== 'number' || !Number.isFinite(n)) return 'Erro';
    if (maxDec == null) maxDec = 10;
    let v = Math.abs(n) >= 1e15 || (Math.abs(n) < 1e-9 && n !== 0) ? n.toExponential(6) : String(parseFloat(n.toFixed(maxDec)));
    if (v === '-0') v = '0';
    const [i, d] = v.split('.');
    if (/e/i.test(v)) return v.replace('.', ',');
    const neg = i.startsWith('-'); const digits = neg ? i.slice(1) : i;
    const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return (neg ? '-' : '') + grouped + (d ? ',' + d : '');
  }
  function fmtDuration(sec) {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    const p = x => String(x).padStart(2, '0');
    return h ? h + ':' + p(m) + ':' + p(s) : m + ':' + p(s);
  }
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const DIAS_LONGOS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  function fmtDate(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return '';
    return d.getDate() + ' ' + MESES[d.getMonth()] + ' ' + d.getFullYear();
  }
  function fmtLongDate(d) { return DIAS_LONGOS[d.getDay()] + ', ' + d.getDate() + ' de ' + ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][d.getMonth()]; }
  // Cronómetro: 75.43 s → "1:15,4"; com horas "1:02:03,4".
  function fmtStopwatch(ms) {
    ms = Math.max(0, Math.floor(Number(ms) || 0));
    const t = Math.floor(ms / 100) % 10, s = Math.floor(ms / 1000);
    return fmtDuration(s) + ',' + t;
  }

  /* ================= Meteorologia (Open-Meteo, sem chave) ================= */
  const WMO = {
    0: ['Céu limpo', 'clear'], 1: ['Pouco nublado', 'partly'], 2: ['Parcialmente nublado', 'partly'], 3: ['Nublado', 'cloud'],
    45: ['Nevoeiro', 'fog'], 48: ['Nevoeiro com geada', 'fog'],
    51: ['Chuvisco fraco', 'drizzle'], 53: ['Chuvisco', 'drizzle'], 55: ['Chuvisco forte', 'drizzle'], 56: ['Chuvisco gelado', 'drizzle'], 57: ['Chuvisco gelado forte', 'drizzle'],
    61: ['Chuva fraca', 'rain'], 63: ['Chuva', 'rain'], 65: ['Chuva forte', 'rain'], 66: ['Chuva gelada', 'rain'], 67: ['Chuva gelada forte', 'rain'],
    71: ['Neve fraca', 'snow'], 73: ['Neve', 'snow'], 75: ['Neve forte', 'snow'], 77: ['Grãos de neve', 'snow'],
    80: ['Aguaceiros fracos', 'showers'], 81: ['Aguaceiros', 'showers'], 82: ['Aguaceiros fortes', 'showers'], 85: ['Aguaceiros de neve', 'snow'], 86: ['Aguaceiros de neve fortes', 'snow'],
    95: ['Trovoada', 'storm'], 96: ['Trovoada com granizo', 'storm'], 99: ['Trovoada com granizo forte', 'storm']
  };
  function wmoInfo(code, isDay) {
    const w = WMO[Number(code)];
    if (!w) return { label: 'Sem dados', icon: 'cloud' };
    let icon = w[1];
    if (isDay === false || isDay === 0) { if (icon === 'clear') icon = 'moon'; else if (icon === 'partly') icon = 'partly-night'; }
    return { label: w[0], icon };
  }
  function forecastUrl(lat, lon) {
    const q = 'latitude=' + Number(lat).toFixed(4) + '&longitude=' + Number(lon).toFixed(4) +
      '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m,precipitation,is_day' +
      '&hourly=temperature_2m,weather_code,precipitation_probability,is_day' +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,uv_index_max' +
      '&timezone=auto&forecast_days=7&wind_speed_unit=kmh';
    return 'https://api.open-meteo.com/v1/forecast?' + q;
  }
  function geocodeUrl(name) { return 'https://geocoding-api.open-meteo.com/v1/search?count=8&language=pt&format=json&name=' + encodeURIComponent(String(name || '').trim()); }
  function parseGeocode(j) {
    const r = j && Array.isArray(j.results) ? j.results : [];
    return r.filter(x => x && Number.isFinite(x.latitude) && Number.isFinite(x.longitude) && x.name).map(x => {
      const region = [x.admin1, x.country].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(', ');
      return { id: String(x.id || (x.latitude + ',' + x.longitude)), name: String(x.name), region, lat: x.latitude, lon: x.longitude, label: x.name + (region ? ' · ' + region : '') };
    });
  }
  function windDir(deg) {
    if (!Number.isFinite(deg)) return '';
    return ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(((deg % 360) + 360) % 360 / 45) % 8];
  }
  function localDate(s) { const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(NaN); }
  function hhmm(s) { const m = String(s || '').match(/T(\d{2}):(\d{2})/); return m ? m[1] + ':' + m[2] : ''; }
  function parseForecast(j) {
    if (!j || !j.current || !j.hourly || !j.daily) throw new Error('resposta inválida');
    const c = j.current, h = j.hourly, d = j.daily;
    const ci = wmoInfo(c.weather_code, c.is_day);
    const current = {
      time: c.time, temp: Math.round(c.temperature_2m), feels: Math.round(c.apparent_temperature),
      humidity: Math.round(c.relative_humidity_2m), wind: Math.round(c.wind_speed_10m), windDir: windDir(c.wind_direction_10m),
      precip: Number(c.precipitation) || 0, code: c.weather_code, isDay: !!c.is_day, label: ci.label, icon: ci.icon
    };
    const nowHour = String(c.time || '').slice(0, 13);
    let start = (h.time || []).findIndex(t => String(t).slice(0, 13) >= nowHour);
    if (start < 0) start = 0;
    const hours = [];
    for (let i = start; i < Math.min(start + 24, (h.time || []).length); i++) {
      const info = wmoInfo(h.weather_code[i], h.is_day ? h.is_day[i] : 1);
      hours.push({ time: h.time[i], hour: i === start ? 'Agora' : String(h.time[i]).slice(11, 13) + 'h', temp: Math.round(h.temperature_2m[i]), rain: h.precipitation_probability ? (h.precipitation_probability[i] || 0) : 0, icon: info.icon, label: info.label });
    }
    const days = (d.time || []).map((t, i) => {
      const info = wmoInfo(d.weather_code[i], 1), dt = localDate(t);
      return {
        date: t, name: i === 0 ? 'Hoje' : i === 1 ? 'Amanhã' : DIAS[dt.getDay()] + ' ' + dt.getDate(),
        max: Math.round(d.temperature_2m_max[i]), min: Math.round(d.temperature_2m_min[i]),
        rain: d.precipitation_probability_max ? (d.precipitation_probability_max[i] || 0) : 0,
        uv: d.uv_index_max ? Math.round(d.uv_index_max[i] || 0) : null,
        sunrise: hhmm(d.sunrise && d.sunrise[i]), sunset: hhmm(d.sunset && d.sunset[i]), icon: info.icon, label: info.label
      };
    });
    return { current, hours, days, timezone: j.timezone || '' };
  }

  /* ================= Podcasts (iTunes Search API, com CORS) ================= */
  function podcastSearchUrl(term) { return 'https://itunes.apple.com/search?media=podcast&entity=podcast&country=PT&limit=30&term=' + encodeURIComponent(String(term || '').trim()); }
  function podcastEpisodesUrl(id) { return 'https://itunes.apple.com/lookup?entity=podcastEpisode&country=PT&limit=60&id=' + encodeURIComponent(String(id)); }
  function httpsUrl(u) { u = String(u || '').trim(); return /^https:\/\//i.test(u) ? u : /^http:\/\//i.test(u) ? u.replace(/^http:/i, 'https:') : ''; }
  function parsePodcasts(j) {
    const r = j && Array.isArray(j.results) ? j.results : [];
    const seen = new Set();
    return r.filter(x => x && (x.kind === 'podcast' || x.wrapperType === 'track') && x.collectionId && x.collectionName).filter(x => {
      if (seen.has(x.collectionId)) return false; seen.add(x.collectionId); return true;
    }).map(x => ({
      id: String(x.collectionId), name: String(x.collectionName).slice(0, 100), author: String(x.artistName || '').slice(0, 80),
      art: httpsUrl(x.artworkUrl600 || x.artworkUrl100 || ''), genre: String(x.primaryGenreName || ''), count: Number(x.trackCount) || 0
    }));
  }
  function parseEpisodes(j) {
    const r = j && Array.isArray(j.results) ? j.results : [];
    const show = r.find(x => x && x.wrapperType === 'track' && x.kind === 'podcast') || {};
    const eps = r.filter(x => x && x.wrapperType === 'podcastEpisode' && x.episodeUrl && x.trackId).map(x => {
      const raw = String(x.episodeUrl);
      return {
        id: String(x.trackId), title: String(x.trackName || 'Episódio').slice(0, 160), date: x.releaseDate || '',
        duration: Math.round((Number(x.trackTimeMillis) || 0) / 1000), url: httpsUrl(raw), wasHttp: /^http:/i.test(raw),
        desc: stripTags(x.description || x.shortDescription || '').slice(0, 400),
        podcastId: String(x.collectionId || show.collectionId || ''), podcastName: String(x.collectionName || show.collectionName || ''),
        art: httpsUrl(x.artworkUrl600 || x.artworkUrl160 || show.artworkUrl600 || '')
      };
    }).filter(e => e.url);
    eps.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    return { podcast: show.collectionId ? { id: String(show.collectionId), name: String(show.collectionName || ''), author: String(show.artistName || ''), art: httpsUrl(show.artworkUrl600 || show.artworkUrl100 || '') } : null, episodes: eps };
  }
  // Onde retomar: só se já ouviu mais de 15 s e faltam mais de 30 s.
  function resumeAt(saved, duration) {
    saved = Number(saved) || 0; duration = Number(duration) || 0;
    if (saved < 15) return 0;
    if (duration && saved > duration - 30) return 0;
    return saved;
  }
  const SPEEDS = [1, 1.25, 1.5, 1.75, 2, 0.75];
  function nextSpeed(cur) { const i = SPEEDS.indexOf(Number(cur)); return SPEEDS[(i + 1) % SPEEDS.length]; }

  /* ================= Wikipédia (pt.wikipedia.org, API com CORS) ================= */
  const WIKI = 'https://pt.wikipedia.org/w/api.php?format=json&formatversion=2&origin=*&';
  const ART = 'action=query&prop=extracts|pageimages&explaintext=1&exsectionformat=wiki&redirects=1&pithumbsize=640&';
  function wikiSearchUrl(q) { return WIKI + 'action=query&list=search&srlimit=20&srprop=snippet|wordcount&srsearch=' + encodeURIComponent(String(q || '').trim()); }
  function wikiArticleUrl(title) { return WIKI + ART + 'titles=' + encodeURIComponent(String(title || '').trim()); }
  function wikiRandomUrl() { return WIKI + ART + 'generator=random&grnnamespace=0&grnlimit=1'; }
  function parseWikiSearch(j) {
    const r = j && j.query && Array.isArray(j.query.search) ? j.query.search : [];
    return r.filter(x => x && x.title).map(x => ({ title: String(x.title), snippet: stripTags(x.snippet).slice(0, 220), words: Number(x.wordcount) || 0 }));
  }
  const SKIP_SECTIONS = ['referencias', 'ligacoes externas', 'bibliografia', 'notas', 'ver tambem', 'notas e referencias', 'leitura adicional', 'fontes', 'galeria'];
  function parseWikiArticle(j) {
    const pages = j && j.query && j.query.pages;
    const list = Array.isArray(pages) ? pages : pages ? Object.keys(pages).map(k => pages[k]) : [];
    const p = list.find(x => x && !x.missing && !x.invalid && typeof x.extract === 'string');
    if (!p) return null;
    const blocks = []; let skipLevel = 0;
    String(p.extract).split('\n').forEach(line => {
      const t = line.trim(); if (!t) return;
      const m = t.match(/^(={2,6})\s*(.+?)\s*\1$/);
      if (m) {
        const level = m[1].length;
        if (skipLevel && level > skipLevel) return;
        skipLevel = 0;
        if (SKIP_SECTIONS.includes(fold(m[2]))) { skipLevel = level; return; }
        blocks.push({ type: 'h', level, text: m[2] });
        return;
      }
      if (skipLevel) return;
      blocks.push({ type: 'p', text: t });
    });
    // tira títulos sem texto debaixo
    const clean = blocks.filter((b, i) => b.type === 'p' || (blocks[i + 1] && (blocks[i + 1].type === 'p' || blocks[i + 1].level > b.level)));
    return { title: String(p.title), image: p.thumbnail && /^https:\/\//.test(p.thumbnail.source) ? p.thumbnail.source : '', blocks: clean };
  }

  /* ================= Calculadora (sem eval) ================= */
  function tokenize(expr) {
    const s = String(expr || '').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/\s+/g, '');
    const out = []; let i = 0;
    while (i < s.length) {
      const ch = s[i];
      if (/[0-9.,]/.test(ch)) {
        let j = i; while (j < s.length && /[0-9.,]/.test(s[j])) j++;
        const raw = s.slice(i, j).replace(',', '.');
        if ((raw.match(/\./g) || []).length > 1 || raw === '.') throw new Error('número inválido');
        out.push({ t: 'n', v: parseFloat(raw) }); i = j; continue;
      }
      if ('+-*/^()%'.includes(ch)) { out.push({ t: ch }); i++; continue; }
      throw new Error('símbolo inválido');
    }
    return out;
  }
  function calc(expr) {
    const toks = tokenize(expr);
    if (!toks.length) throw new Error('vazio');
    let pos = 0;
    const peek = () => toks[pos], take = () => toks[pos++];
    function primary() {
      const t = take();
      if (!t) throw new Error('incompleto');
      if (t.t === 'n') return t.v;
      if (t.t === '(') { const v = add(); if (!take() || toks[pos - 1].t !== ')') throw new Error('parêntese'); return v; }
      if (t.t === '-') return -unary();
      if (t.t === '+') return unary();
      throw new Error('inesperado');
    }
    function postfix() { let v = primary(); while (peek() && peek().t === '%') { take(); v = v / 100; } return v; }
    function unary() { return power(); }
    function power() { const b = postfix(); if (peek() && peek().t === '^') { take(); return Math.pow(b, unaryOrPow()); } return b; }
    function unaryOrPow() { if (peek() && peek().t === '-') { take(); return -unaryOrPow(); } return power(); }
    function mul() {
      let v = power();
      while (peek() && (peek().t === '*' || peek().t === '/' || peek().t === '(' || peek().t === 'n')) {
        const op = peek().t === '(' || peek().t === 'n' ? '*' : take().t;
        const r = power();
        v = op === '*' ? v * r : v / r;
      }
      return v;
    }
    function add() { let v = mul(); while (peek() && (peek().t === '+' || peek().t === '-')) { const op = take().t; const r = mul(); v = op === '+' ? v + r : v - r; } return v; }
    const v = add();
    if (pos !== toks.length) throw new Error('sobra');
    if (!Number.isFinite(v)) throw new Error('divisão por zero');
    return v;
  }

  /* ================= Conversor de unidades ================= */
  function lin(label, f) { return { label, to: v => v * f, from: b => b / f }; }
  const UNITS = {
    comprimento: { label: 'Comprimento', units: { km: lin('quilómetros', 1000), m: lin('metros', 1), cm: lin('centímetros', 0.01), mi: lin('milhas', 1609.344), ft: lin('pés', 0.3048), in: lin('polegadas', 0.0254) } },
    velocidade: { label: 'Velocidade', units: { kmh: lin('km/h', 1), ms: lin('m/s', 3.6), mph: lin('mph', 1.609344), kn: lin('nós', 1.852) } },
    consumo: { label: 'Consumo elétrico', units: {
      kwh100: lin('kWh/100 km', 1), whkm: lin('Wh/km', 0.1),
      kmkwh: { label: 'km/kWh', to: v => 100 / v, from: b => 100 / b },
      mikwh: { label: 'mi/kWh', to: v => 100 / (v * 1.609344), from: b => 100 / (b * 1.609344) }
    } },
    temperatura: { label: 'Temperatura', units: {
      c: { label: '°C', to: v => v, from: b => b },
      f: { label: '°F', to: v => (v - 32) * 5 / 9, from: b => b * 9 / 5 + 32 },
      k: { label: 'K', to: v => v - 273.15, from: b => b + 273.15 }
    } },
    pressao: { label: 'Pressão (pneus)', units: { bar: lin('bar', 1), psi: lin('psi', 0.0689475729), kpa: lin('kPa', 0.01) } },
    peso: { label: 'Peso', units: { kg: lin('quilos', 1), g: lin('gramas', 0.001), t: lin('toneladas', 1000), lb: lin('libras', 0.45359237), oz: lin('onças', 0.028349523125) } },
    volume: { label: 'Volume', units: { l: lin('litros', 1), ml: lin('mililitros', 0.001), m3: lin('m³', 1000), gal: lin('galões (EUA)', 3.785411784) } }
  };
  function convert(cat, from, to, value) {
    const c = UNITS[cat]; if (!c) throw new Error('categoria');
    const a = c.units[from], b = c.units[to]; if (!a || !b) throw new Error('unidade');
    const v = Number(String(value).replace(',', '.'));
    if (!Number.isFinite(v)) throw new Error('valor');
    const r = b.from(a.to(v));
    if (!Number.isFinite(r)) throw new Error('valor');
    return r;
  }

  /* ================= Jogo do Galo ================= */
  const TTT_LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  function tttWinner(b) {
    for (const l of TTT_LINES) if (b[l[0]] && b[l[0]] === b[l[1]] && b[l[0]] === b[l[2]]) return { who: b[l[0]], line: l };
    return b.every(Boolean) ? { who: 'draw', line: null } : null;
  }
  function tttMinimax(b, turn, me, depth) {
    const w = tttWinner(b);
    if (w) return w.who === 'draw' ? 0 : w.who === me ? 10 - depth : depth - 10;
    let best = turn === me ? -Infinity : Infinity;
    for (let i = 0; i < 9; i++) if (!b[i]) {
      b[i] = turn; const s = tttMinimax(b, turn === 'X' ? 'O' : 'X', me, depth + 1); b[i] = '';
      best = turn === me ? Math.max(best, s) : Math.min(best, s);
    }
    return best;
  }
  // level: 'facil' (às vezes joga ao calhas) | 'dificil' (nunca perde)
  function tttBestMove(board, me, level, rnd) {
    rnd = rnd || Math.random;
    const b = board.slice(), free = [];
    for (let i = 0; i < 9; i++) if (!b[i]) free.push(i);
    if (!free.length) return -1;
    if (level === 'facil' && rnd() < 0.45) return free[Math.floor(rnd() * free.length)];
    let best = -Infinity, moves = [];
    for (const i of free) {
      b[i] = me; const s = tttMinimax(b, me === 'X' ? 'O' : 'X', me, 1); b[i] = '';
      if (s > best) { best = s; moves = [i]; } else if (s === best) moves.push(i);
    }
    return moves[Math.floor(rnd() * moves.length)];
  }

  /* ================= Forca ================= */
  function hmLetter(ch) { return fold(ch).replace(/[^a-z]/g, ''); }
  function hmState(word, guessed, maxWrong) {
    maxWrong = maxWrong || 6;
    const g = new Set((guessed || []).map(hmLetter));
    const letters = new Set(Array.from(word).map(hmLetter).filter(Boolean));
    const wrong = Array.from(g).filter(x => x && !letters.has(x));
    const mask = Array.from(word).map(ch => { const l = hmLetter(ch); return !l ? ch : g.has(l) ? ch : '_'; }).join('');
    const won = Array.from(letters).every(l => g.has(l));
    return { mask, wrong, wrongCount: wrong.length, won, lost: !won && wrong.length >= maxWrong, left: Math.max(0, maxWrong - wrong.length) };
  }

  /* ================= Quiz ================= */
  function shuffle(a, rnd) {
    rnd = rnd || Math.random; a = a.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  // Escolhe n perguntas (opcionalmente de uma categoria) e baralha as respostas, guardando a certa.
  function quizRound(questions, n, cat, rnd) {
    const pool = (questions || []).filter(q => q && q.q && Array.isArray(q.a) && q.a.length >= 2 && Number.isInteger(q.c) && q.c >= 0 && q.c < q.a.length && (!cat || q.cat === cat));
    return shuffle(pool, rnd).slice(0, n || 10).map(q => {
      const order = shuffle(q.a.map((_, i) => i), rnd);
      return { q: q.q, cat: q.cat, answers: order.map(i => q.a[i]), correct: order.indexOf(q.c) };
    });
  }
  function quizVerdict(score, total) {
    const r = total ? score / total : 0;
    return r === 1 ? 'Perfeito!' : r >= 0.8 ? 'Excelente!' : r >= 0.6 ? 'Muito bem!' : r >= 0.4 ? 'Nada mal.' : 'Para a próxima corre melhor.';
  }

  /* ================= Sudoku ================= */
  function sdkCandidates(g, i) {
    const r = Math.floor(i / 9), c = i % 9, br = r - r % 3, bc = c - c % 3; let used = 0;
    for (let k = 0; k < 9; k++) { used |= 1 << g[r * 9 + k]; used |= 1 << g[k * 9 + c]; used |= 1 << g[(br + Math.floor(k / 3)) * 9 + bc + k % 3]; }
    return used;
  }
  // Conta soluções até 'limit'. Se 'out' for dado, guarda lá a primeira solução.
  function sdkCount(grid, limit, out, rnd) {
    const g = grid.slice(); let count = 0; limit = limit || 2;
    function solve() {
      let best = -1, bestMask = 0, bestN = 10;
      for (let i = 0; i < 81; i++) if (!g[i]) {
        const used = sdkCandidates(g, i); let n = 0;
        for (let v = 1; v <= 9; v++) if (!(used & (1 << v))) n++;
        if (n === 0) return false;
        if (n < bestN) { bestN = n; best = i; bestMask = used; if (n === 1) break; }
      }
      if (best < 0) { count++; if (out && count === 1) for (let i = 0; i < 81; i++) out[i] = g[i]; return count >= limit; }
      let vals = []; for (let v = 1; v <= 9; v++) if (!(bestMask & (1 << v))) vals.push(v);
      if (rnd) vals = shuffle(vals, rnd);
      for (const v of vals) { g[best] = v; if (solve()) return true; }
      g[best] = 0; return false;
    }
    solve();
    return count;
  }
  function sdkSolve(grid) { const out = new Array(81).fill(0); return sdkCount(grid, 1, out) ? out : null; }
  const SDK_CLUES = { facil: 40, medio: 32, dificil: 27 };
  function sdkGenerate(level, rnd) {
    rnd = rnd || Math.random;
    const solution = new Array(81).fill(0);
    sdkCount(new Array(81).fill(0), 1, solution, rnd);
    const puzzle = solution.slice(); const target = SDK_CLUES[level] || SDK_CLUES.medio;
    let filled = 81;
    for (const i of shuffle(Array.from({ length: 81 }, (_, k) => k), rnd)) {
      if (filled <= target) break;
      const keep = puzzle[i]; puzzle[i] = 0;
      if (sdkCount(puzzle, 2) !== 1) puzzle[i] = keep; else filled--;
    }
    return { puzzle, solution };
  }
  // Índices de células que repetem um número na linha, coluna ou quadrado.
  function sdkConflicts(g) {
    const bad = new Set();
    const groups = [];
    for (let k = 0; k < 9; k++) {
      groups.push(Array.from({ length: 9 }, (_, j) => k * 9 + j));
      groups.push(Array.from({ length: 9 }, (_, j) => j * 9 + k));
      const br = Math.floor(k / 3) * 3, bc = (k % 3) * 3;
      groups.push(Array.from({ length: 9 }, (_, j) => (br + Math.floor(j / 3)) * 9 + bc + j % 3));
    }
    groups.forEach(gr => {
      const seen = {};
      gr.forEach(i => { const v = g[i]; if (!v) return; (seen[v] = seen[v] || []).push(i); });
      Object.keys(seen).forEach(v => { if (seen[v].length > 1) seen[v].forEach(i => bad.add(i)); });
    });
    return bad;
  }
  function sdkDone(g, solution) { for (let i = 0; i < 81; i++) if (g[i] !== solution[i]) return false; return true; }

  return {
    APPS, parseRoute,
    decodeEntities, stripTags, fold, fmtNumber, fmtDuration, fmtDate, fmtLongDate, fmtStopwatch,
    WMO, wmoInfo, forecastUrl, geocodeUrl, parseGeocode, parseForecast, windDir,
    podcastSearchUrl, podcastEpisodesUrl, httpsUrl, parsePodcasts, parseEpisodes, resumeAt, SPEEDS, nextSpeed,
    wikiSearchUrl, wikiArticleUrl, wikiRandomUrl, parseWikiSearch, parseWikiArticle,
    tokenize, calc, UNITS, convert,
    TTT_LINES, tttWinner, tttBestMove,
    hmLetter, hmState,
    shuffle, quizRound, quizVerdict,
    sdkSolve, sdkCount, sdkGenerate, sdkConflicts, sdkDone
  };
});
