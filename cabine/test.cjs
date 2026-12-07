// Testes da lógica pura da Cabine. Correr: node test.cjs  (código de saída 0 = tudo bem)
'use strict';
const assert = require('assert');
const C = require('./js/core.js');
const fixture = require('./fixtures/radio-pt.json');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('ok   ' + name); } catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + e.message); } }

/* Rádio */
t('parseStations lê a resposta real da API', () => {
  const l = C.parseStations(fixture);
  assert.ok(l.length > 10);
  l.forEach(s => { assert.ok(s.id && s.name && /^https?:\/\//.test(s.url)); assert.strictEqual(s.secure, /^https:/.test(s.url)); });
});
t('httpsOnly remove streams http', () => {
  const all = C.parseStations(fixture), sec = C.parseStations(fixture, { httpsOnly: true });
  assert.ok(sec.length < all.length && sec.length > 0);
  assert.ok(sec.every(s => s.url.startsWith('https://')));
});
t('parseStations aceita texto JSON e ignora lixo', () => {
  assert.deepStrictEqual(C.parseStations('não é json'), []);
  assert.deepStrictEqual(C.parseStations({ a: 1 }), []);
  const l = C.parseStations(JSON.stringify([{ stationuuid: 'a', name: 'X', url_resolved: 'https://x/s.mp3' }, { name: 'sem id', url: 'https://y' }, { stationuuid: 'b', name: 'Y', url: 'ftp://z' }]));
  assert.strictEqual(l.length, 1);
});
t('remove avariadas e duplicadas', () => {
  const raw = [
    { stationuuid: '1', name: 'A', url_resolved: 'https://a/s', lastcheckok: 1, votes: 5 },
    { stationuuid: '2', name: 'A', url_resolved: 'https://a/s', lastcheckok: 1, votes: 9 },
    { stationuuid: '3', name: 'B', url_resolved: 'https://b/s', lastcheckok: 0 }
  ];
  const l = C.parseStations(raw);
  assert.strictEqual(l.length, 1); assert.strictEqual(l[0].id, '1');
});
t('ordena por votos e deteta HLS', () => {
  const l = C.parseStations([
    { stationuuid: '1', name: 'A', url_resolved: 'https://a/s.mp3', votes: 1 },
    { stationuuid: '2', name: 'B', url_resolved: 'https://b/live/playlist.m3u8?x=1', votes: 10, hls: 0 }
  ], { sort: 'votes' });
  assert.strictEqual(l[0].id, '2'); assert.strictEqual(l[0].hls, true); assert.strictEqual(l[1].hls, false);
});
t('favicon http é descartado (conteúdo misto)', () => {
  const [s] = C.parseStations([{ stationuuid: '1', name: 'A', url_resolved: 'https://a', favicon: 'http://x/i.png' }]);
  assert.strictEqual(s.favicon, '');
});
t('buildSearchPath por modo', () => {
  assert.match(C.buildSearchPath('pt'), /countrycode=PT/);
  assert.match(C.buildSearchPath('name', 'Antena 1'), /name=Antena\+1/);
  assert.match(C.buildSearchPath('country', 'es'), /countrycode=ES/);
  assert.match(C.buildSearchPath('country', 'Espanha'), /country=Espanha/);
  assert.match(C.buildSearchPath('tag', 'Rock'), /tag=rock/);
  assert.match(C.buildSearchPath('pt'), /hidebroken=true/);
  assert.throws(() => C.buildSearchPath('xx', 'a'));
});
t('mirrorList junta servidores e espelhos fixos sem duplicar', () => {
  const m = C.mirrorList([{ name: 'de1.api.radio-browser.info' }, { name: 'de1.api.radio-browser.info' }, { name: 'evil.com' }]);
  assert.strictEqual(m[0], 'https://de1.api.radio-browser.info');
  assert.ok(!m.some(x => x.includes('evil')));
  assert.strictEqual(new Set(m).size, m.length);
  assert.ok(C.mirrorList(null).length >= 2);
});

/* Favoritos */
t('favoritos: toggle, has, persistência', () => {
  const mem = C.memoryStorage();
  const s = C.makeStore(mem, 't');
  assert.strictEqual(s.toggle('fav', { id: 'a', name: 'A' }), true);
  assert.ok(s.has('fav', 'a'));
  assert.ok(C.makeStore(mem, 't').has('fav', 'a'), 'lê de novo do armazenamento');
  assert.strictEqual(s.toggle('fav', { id: 'a', name: 'A' }), false);
  assert.ok(!s.has('fav', 'a'));
});
t('favoritos: limite máximo', () => {
  const s = C.makeStore(null, 'x');
  for (let i = 0; i < 5; i++) s.toggle('fav', { id: 'i' + i }, 3);
  assert.deepStrictEqual(s.list('fav').map(x => x.id), ['i2', 'i3', 'i4']);
});
t('recentes: sem repetidos, mais recente primeiro, limite', () => {
  const s = C.makeStore(null, 'r');
  ['a', 'b', 'a', 'c', 'd'].forEach(id => s.pushRecent('rec', { id }, 3));
  assert.deepStrictEqual(s.list('rec').map(x => x.id), ['d', 'c', 'a']);
});
t('armazenamento estragado não rebenta', () => {
  const mem = C.memoryStorage(); mem.setItem('cabine.z.fav', '{estragado');
  const s = C.makeStore(mem, 'z');
  assert.deepStrictEqual(s.list('fav'), []);
  const broken = { getItem() { throw new Error('x'); }, setItem() { throw new Error('cheio'); } };
  const b = C.makeStore(broken, 'b');
  assert.deepStrictEqual(b.list('fav'), []); assert.strictEqual(b.write('k', 1), false);
});
t('cycle: anterior/seguinte circular', () => {
  const l = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  assert.strictEqual(C.cycle(l, 'c', 1).id, 'a');
  assert.strictEqual(C.cycle(l, 'a', -1).id, 'c');
  assert.strictEqual(C.cycle(l, 'zz', 1).id, 'a');
  assert.strictEqual(C.cycle([], 'a', 1), null);
});

/* YouTube */
t('parseYouTube: formatos de link', () => {
  assert.deepStrictEqual(C.parseYouTube('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), { type: 'video', id: 'dQw4w9WgXcQ' });
  assert.deepStrictEqual(C.parseYouTube('youtu.be/dQw4w9WgXcQ?t=1m30s'), { type: 'video', id: 'dQw4w9WgXcQ', start: 90 });
  assert.strictEqual(C.parseYouTube('https://m.youtube.com/shorts/abcdefghijk').id, 'abcdefghijk');
  assert.strictEqual(C.parseYouTube('https://www.youtube.com/live/abcdefghijk?si=x').id, 'abcdefghijk');
  assert.deepStrictEqual(C.parseYouTube('https://www.youtube.com/playlist?list=PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG'), { type: 'playlist', list: 'PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG' });
  assert.deepStrictEqual(C.parseYouTube('dQw4w9WgXcQ'), { type: 'video', id: 'dQw4w9WgXcQ' });
  assert.strictEqual(C.parseYouTube('https://evil.com/watch?v=dQw4w9WgXcQ'), null);
  assert.strictEqual(C.parseYouTube(''), null);
  assert.strictEqual(C.parseYouTube('olá mundo'), null);
});
t('ytEmbedUrl usa youtube-nocookie', () => {
  assert.match(C.ytEmbedUrl({ type: 'video', id: 'dQw4w9WgXcQ' }), /^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ\?/);
  assert.match(C.ytEmbedUrl({ type: 'uploads', channel: 'UCUmEPYxmnyQDeRUcFkslmQw' }), /videoseries\?.*list=UUUmEPYxmnyQDeRUcFkslmQw/);
  assert.match(C.ytEmbedUrl({ type: 'channelLive', channel: 'UCUmEPYxmnyQDeRUcFkslmQw' }), /live_stream\?.*channel=UCUmEPYxmnyQDeRUcFkslmQw/);
  assert.strictEqual(C.uploadsPlaylist('UCknLrEdhRCp1aegoMqRaCZg'), 'UUknLrEdhRCp1aegoMqRaCZg');
  assert.throws(() => C.uploadsPlaylist('xx'));
});

/* 2048 */
t('2048: junta pares uma vez por linha', () => {
  assert.deepStrictEqual(C.slideRow([2, 2, 2, 2]), { row: [4, 4, 0, 0], score: 8 });
  assert.deepStrictEqual(C.slideRow([2, 2, 4, 0]).row, [4, 4, 0, 0]);
  assert.deepStrictEqual(C.slideRow([4, 0, 0, 4]).row, [8, 0, 0, 0]);
  assert.deepStrictEqual(C.slideRow([2, 4, 8, 16]).row, [2, 4, 8, 16]);
  assert.deepStrictEqual(C.slideRow([0, 0, 2, 2]), { row: [4, 0, 0, 0], score: 4 });
});
t('2048: direções e "moved"', () => {
  const g = [[2, 0, 0, 2], [0, 0, 0, 0], [0, 4, 0, 0], [0, 4, 0, 0]];
  assert.deepStrictEqual(C.move2048(g, 'right').grid[0], [0, 0, 0, 4]);
  const up = C.move2048(g, 'up');
  assert.strictEqual(up.grid[0][1], 8); assert.strictEqual(up.score, 8);
  assert.strictEqual(C.move2048(g, 'down').grid[3][1], 8);
  const still = [[2, 4, 8, 16], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
  assert.strictEqual(C.move2048(still, 'left').moved, false);
  assert.strictEqual(C.move2048(still, 'down').moved, true);
});
t('2048: fim de jogo e peça nova', () => {
  const full = [[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [4, 2, 4, 2]];
  assert.strictEqual(C.canMove2048(full), false);
  const g = C.addRandomTile(C.emptyGrid(4), () => 0);
  assert.strictEqual(g.flat().filter(Boolean).length, 1);
  assert.strictEqual(g[0][0], 2);
});

/* 4 em Linha */
function c4(rows) { return rows.map(r => r.split('').map(Number)); }
t('4 em Linha: horizontal, vertical e diagonais', () => {
  const h = C.c4New(); [0, 1, 2, 3].forEach(c => C.c4Drop(h, c, 1));
  assert.strictEqual(C.c4Winner(h), 1);
  const v = C.c4New(); let r; for (let i = 0; i < 4; i++) r = C.c4Drop(v, 6, 2);
  assert.strictEqual(C.c4WinAt(v, r, 6).length, 4);
  const d1 = c4(['0000000', '0000000', '0001000', '0012000', '0122000', '1222000']);
  assert.strictEqual(C.c4Winner(d1), 1);
  const d2 = c4(['0000000', '0000000', '2000000', '1200000', '1120000', '1112000']);
  assert.strictEqual(C.c4Winner(d2), 2);
});
t('4 em Linha: sem vencedor, coluna cheia e empate', () => {
  const b = c4(['0000000', '0000000', '0000000', '0000000', '0000000', '1110222']);
  assert.strictEqual(C.c4Winner(b), 0);
  const col = C.c4New(); for (let i = 0; i < 6; i++) assert.ok(C.c4Drop(col, 0, 1 + (i % 2)) >= 0);
  assert.strictEqual(C.c4Drop(col, 0, 1), -1);
  assert.strictEqual(C.c4Drop(col, 9, 1), -1);
  const full = c4(['1212121', '1212121', '2121212', '2121212', '1212121', '1212121']);
  assert.ok(C.c4Full(full)); assert.strictEqual(C.c4Winner(full), 0);
});

/* Memória e Cobra */
t('Memória: baralho com pares', () => {
  const d = C.memoryDeck(9, () => 0.42);
  assert.strictEqual(d.length, 18);
  for (let i = 0; i < 9; i++) assert.strictEqual(d.filter(x => x === i).length, 2);
});
t('Cobra: anda, come, bate na parede e em si própria', () => {
  let s = { w: 5, h: 5, snake: [[2, 2], [1, 2]], dir: 'right', food: [3, 2], alive: true, score: 0 };
  s = C.snakeStep(s, () => 0);
  assert.strictEqual(s.score, 1); assert.strictEqual(s.snake.length, 3); assert.deepStrictEqual(s.snake[0], [3, 2]);
  s = C.snakeStep(s); assert.ok(s.alive); s = C.snakeStep(s); assert.strictEqual(s.alive, false);
  assert.ok(C.isOpposite('up', 'down')); assert.ok(!C.isOpposite('up', 'left'));
  const self = { w: 5, h: 5, snake: [[2, 2], [2, 3], [1, 3], [1, 2], [1, 1]], dir: 'left', food: [4, 4], alive: true, score: 0 };
  assert.strictEqual(C.snakeStep(self).alive, false);
});

/* HLS referrer (RTP) */
t('hlsLoaderConfig aplica referrerPolicy só quando pedido', () => {
  const plain = C.hlsLoaderConfig({ enableWorker: true, maxBufferLength: 12 });
  assert.strictEqual(plain.enableWorker, true);
  assert.strictEqual(plain.maxBufferLength, 12);
  assert.strictEqual(plain.fetchSetup, undefined);
  assert.strictEqual(plain.xhrSetup, undefined);
  const bad = C.hlsLoaderConfig({}, { referrerPolicy: 'origin' });
  assert.strictEqual(bad.fetchSetup, undefined);
  const cfg = C.hlsLoaderConfig({ enableWorker: true }, { referrerPolicy: 'same-origin' });
  assert.strictEqual(cfg.progressive, true);
  assert.strictEqual(typeof cfg.fetchSetup, 'function');
  assert.strictEqual(typeof cfg.xhrSetup, 'function');
  const req = cfg.fetchSetup({ url: 'https://streaming-live.rtp.pt/liverepeater/x.m3u8' }, {});
  assert.ok(req instanceof Request);
  assert.strictEqual(req.url, 'https://streaming-live.rtp.pt/liverepeater/x.m3u8');
  assert.strictEqual(req.referrerPolicy, 'same-origin');
  const cfg2 = C.hlsLoaderConfig({}, { referrerPolicy: 'no-referrer' });
  assert.strictEqual(cfg2.fetchSetup({ url: 'https://streaming-live.rtp.pt/a' }, {}).referrerPolicy, 'no-referrer');
});

/* Dados */
t('dados: canais TV só https e IDs válidos', () => {
  global.window = {};
  require('./js/data.js');
  const D = global.window.CabineData;
  D.tv.forEach(ch => {
    if (ch.kind === 'yt') assert.match(ch.channel, /^UC[\w-]{22}$/, ch.name);
    else assert.match(ch.url, /^https:\/\//, ch.name);
    if (ch.playPage) assert.match(ch.playPage, /^https:\/\//, ch.name);
  });
  D.ytRows.forEach(r => r.items.forEach(i => assert.match(i.channel, /^UC[\w-]{22}$/, i.name)));
  assert.strictEqual(new Set(D.radioPins.map(p => p.id)).size, D.radioPins.length);
});
t('dados: RTP Notícias e Memória em HLS oficial; RTP1 e RTP2 no site da RTP', () => {
  const D = global.window.CabineData;
  const n = D.tv.find(c => c.id === 'rtpn');
  const m = D.tv.find(c => c.id === 'rtpm');
  const r1 = D.tv.find(c => c.id === 'rtp1');
  const r2 = D.tv.find(c => c.id === 'rtp2');
  assert.strictEqual(n.kind, 'hls');
  assert.strictEqual(n.url, 'https://streaming-live.rtp.pt/livetvhlsDVR/rtpnHDdvr.smil/playlist.m3u8?DVR');
  assert.strictEqual(n.playPage, 'https://www.rtp.pt/play/direto/rtpnoticias');
  assert.strictEqual(n.referrerPolicy, 'same-origin');
  assert.strictEqual(m.kind, 'hls');
  assert.strictEqual(m.url, 'https://streaming-live.rtp.pt/liverepeater/smil:rtpmem.smil/playlist.m3u8');
  assert.strictEqual(m.playPage, 'https://www.rtp.pt/play/direto/rtpmemoria');
  assert.strictEqual(m.referrerPolicy, 'same-origin');
  assert.strictEqual(r1.kind, 'site');
  assert.strictEqual(r1.url, 'https://www.rtp.pt/play/direto/rtp1');
  assert.match(r1.note, /site da RTP/);
  assert.strictEqual(r2.kind, 'site');
  assert.strictEqual(r2.url, 'https://www.rtp.pt/play/direto/rtp2');
  assert.match(r2.note, /site da RTP/);
  D.tv.forEach(ch => {
    const u = (ch.url || '') + (ch.playPage || '');
    assert.ok(!/rtpClean/i.test(u), ch.name + ' não deve usar o caminho DRM rtpClean');
    assert.ok(!/smil:rtp1HD/i.test(u) && !/smil:rtp2(?:HD)?\.smil/i.test(u), ch.name + ' não deve usar fallbacks não documentados da RTP1/2');
  });
});

/* ================= v2: lógica das apps novas ================= */
const L = require('./js/logic.js');
const D2 = require('./js/data2.js');
const fx = n => require('./fixtures/' + n);
function seeded(seed) { let x = seed >>> 0; return () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; }; }

t('parseRoute: hash, aliases, ?tab= antigo e desconhecidos', () => {
  assert.strictEqual(L.parseRoute('#/radio'), 'radio');
  assert.strictEqual(L.parseRoute('#tempo'), 'weather');
  assert.strictEqual(L.parseRoute('#/wikipedia/x'), 'wiki');
  assert.strictEqual(L.parseRoute('', '?tab=games'), 'games');
  assert.strictEqual(L.parseRoute('', '?app=podcasts&x=1'), 'podcasts');
  assert.strictEqual(L.parseRoute('#/nada'), 'home');
  assert.strictEqual(L.parseRoute(''), 'home');
  assert.ok(L.APPS.includes('settings') && L.APPS.includes('tools'));
});
t('texto: entidades, tags e números à portuguesa', () => {
  assert.strictEqual(L.decodeEntities('A &amp; B &#233; &lt;x&gt; &#x41;'), 'A & B é <x> A');
  assert.strictEqual(L.stripTags('<span class="x">Olá</span>  <b>mundo</b>'), 'Olá mundo');
  assert.strictEqual(L.fold('Ação Ç'), 'acao c');
  assert.strictEqual(L.fmtNumber(1234567.5), '1 234 567,5');
  assert.strictEqual(L.fmtNumber(-0.1 - 0.2), '-0,3');
  assert.strictEqual(L.fmtNumber(1 / 0), 'Erro');
  assert.strictEqual(L.fmtNumber(2 / 3, 4), '0,6667');
  assert.strictEqual(L.fmtDuration(3725), '1:02:05');
  assert.strictEqual(L.fmtDuration(65), '1:05');
  assert.strictEqual(L.fmtStopwatch(75430), '1:15,4');
  assert.strictEqual(L.fmtLongDate(new Date(2026, 11, 7)), 'segunda-feira, 7 de dezembro');
});
t('meteorologia: códigos WMO em pt-PT, dia e noite', () => {
  assert.deepStrictEqual(L.wmoInfo(0, 1), { label: 'Céu limpo', icon: 'clear' });
  assert.strictEqual(L.wmoInfo(0, 0).icon, 'moon');
  assert.strictEqual(L.wmoInfo(2, false).icon, 'partly-night');
  assert.strictEqual(L.wmoInfo(95).icon, 'storm');
  assert.strictEqual(L.wmoInfo(12345).label, 'Sem dados');
  assert.strictEqual(L.windDir(0), 'N'); assert.strictEqual(L.windDir(225), 'SO'); assert.strictEqual(L.windDir(350), 'N');
  const u = L.forecastUrl(38.71667, -9.13333);
  assert.ok(u.startsWith('https://api.open-meteo.com/v1/forecast?latitude=38.7167&longitude=-9.1333'));
  assert.ok(/timezone=auto/.test(u) && /forecast_days=7/.test(u));
  assert.ok(L.geocodeUrl('São João').endsWith('name=S%C3%A3o%20Jo%C3%A3o'));
});
t('meteorologia: lê a resposta real do Open-Meteo', () => {
  const f = L.parseForecast(fx('open-meteo-lisboa.json'));
  assert.ok(Number.isFinite(f.current.temp) && f.current.label && f.current.icon);
  assert.strictEqual(f.hours.length, 24);
  assert.strictEqual(f.hours[0].hour, 'Agora');
  assert.match(f.hours[1].hour, /^\d{2}h$/);
  assert.strictEqual(f.days.length, 7);
  assert.strictEqual(f.days[0].name, 'Hoje'); assert.strictEqual(f.days[1].name, 'Amanhã');
  assert.match(f.days[2].name, /^(Dom|Seg|Ter|Qua|Qui|Sex|Sáb) \d+$/);
  f.days.forEach(d => { assert.ok(d.max >= d.min); assert.match(d.sunrise, /^\d{2}:\d{2}$/); });
  assert.throws(() => L.parseForecast({}));
  const g = L.parseGeocode(fx('open-meteo-geocode-porto.json'));
  assert.ok(g.length >= 1 && g[0].name === 'Porto' && Number.isFinite(g[0].lat));
  assert.deepStrictEqual(L.parseGeocode({}), []);
});
t('podcasts: pesquisa e episódios reais do iTunes, sempre em https', () => {
  assert.ok(L.podcastSearchUrl('Rádio Comercial').includes('term=R%C3%A1dio%20Comercial'));
  assert.ok(L.podcastEpisodesUrl(123).includes('entity=podcastEpisode') && L.podcastEpisodesUrl(123).includes('id=123'));
  const s = L.parsePodcasts(fx('itunes-search-expresso.json'));
  assert.ok(s.length >= 3);
  s.forEach(p => { assert.ok(p.id && p.name); assert.ok(!p.art || p.art.startsWith('https://')); });
  assert.strictEqual(new Set(s.map(p => p.id)).size, s.length);
  const e = L.parseEpisodes(fx('itunes-episodes.json'));
  assert.ok(e.podcast && e.podcast.name);
  assert.ok(e.episodes.length >= 3);
  e.episodes.forEach(x => { assert.ok(x.url.startsWith('https://')); assert.ok(x.id && x.title); });
  for (let i = 1; i < e.episodes.length; i++) assert.ok(e.episodes[i - 1].date >= e.episodes[i].date, 'mais recentes primeiro');
  const h = L.parseEpisodes({ results: [{ wrapperType: 'podcastEpisode', trackId: 1, episodeUrl: 'http://x/a.mp3' }, { wrapperType: 'podcastEpisode', trackId: 2, episodeUrl: 'ftp://x' }] });
  assert.strictEqual(h.episodes.length, 1); assert.strictEqual(h.episodes[0].url, 'https://x/a.mp3'); assert.ok(h.episodes[0].wasHttp);
});
t('podcasts: retomar e velocidades', () => {
  assert.strictEqual(L.resumeAt(10, 600), 0);
  assert.strictEqual(L.resumeAt(120, 600), 120);
  assert.strictEqual(L.resumeAt(590, 600), 0);
  assert.strictEqual(L.resumeAt(120, 0), 120);
  assert.strictEqual(L.nextSpeed(1), 1.25); assert.strictEqual(L.nextSpeed(0.75), 1); assert.strictEqual(L.nextSpeed(9), 1);
});
t('wikipédia: pesquisa e artigo reais, sem secções de referências', () => {
  assert.ok(L.wikiSearchUrl('a b').startsWith('https://pt.wikipedia.org/w/api.php?') && L.wikiSearchUrl('x').includes('origin=*'));
  const r = L.parseWikiSearch(fx('wiki-search.json'));
  assert.ok(r.length >= 5 && r.every(x => x.title && !/</.test(x.snippet)));
  const a = L.parseWikiArticle(fx('wiki-artigo.json'));
  assert.ok(/Ponte 25 de Abril/.test(a.title));
  assert.ok(a.blocks.filter(b => b.type === 'p').length > 5);
  assert.ok(!a.blocks.some(b => b.type === 'h' && /refer[êe]ncias|liga[çc][õo]es externas/i.test(b.text)));
  assert.ok(!a.image || a.image.startsWith('https://'));
  const fake = { query: { pages: [{ title: 'X', extract: 'Intro.\n== Ver também ==\nlixo\n== História ==\nTexto.\n== Referências ==\n=== Sub ===\nmais lixo' }] } };
  assert.deepStrictEqual(L.parseWikiArticle(fake).blocks, [{ type: 'p', text: 'Intro.' }, { type: 'h', level: 2, text: 'História' }, { type: 'p', text: 'Texto.' }]);
  assert.strictEqual(L.parseWikiArticle({ query: { pages: [{ title: 'Y', missing: true }] } }), null);
});
t('calculadora: precedência, vírgulas, % e erros (sem eval)', () => {
  assert.strictEqual(L.calc('2+3×4'), 14);
  assert.strictEqual(L.calc('2^3^2'), 512);
  assert.strictEqual(L.calc('-2^2'), -4);
  assert.strictEqual(L.calc('50%×200'), 100);
  assert.strictEqual(L.calc('2(3+1)'), 8);
  assert.strictEqual(L.calc('1,5+1,5'), 3);
  assert.strictEqual(L.calc('10÷4'), 2.5);
  assert.strictEqual(L.calc('7−10'), -3);
  assert.throws(() => L.calc('1÷0'), /divisão por zero/);
  assert.throws(() => L.calc('2+'));
  assert.throws(() => L.calc('(2+3'));
  assert.throws(() => L.calc('alert(1)'));
  assert.throws(() => L.calc(''));
});
t('conversor: unidades do carro e de todos os dias', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' ≈ ' + b);
  near(L.convert('consumo', 'kwh100', 'kmkwh', 16), 6.25);
  near(L.convert('consumo', 'whkm', 'kwh100', 150), 15);
  near(L.convert('velocidade', 'mph', 'kmh', 100), 160.9344);
  near(L.convert('temperatura', 'c', 'f', 100), 212);
  near(L.convert('temperatura', 'f', 'c', 32), 0);
  assert.ok(Math.abs(L.convert('pressao', 'bar', 'psi', 2.9) - 42.061) < 0.001);
  near(L.convert('comprimento', 'mi', 'km', 1), 1.609344);
  near(L.convert('volume', 'gal', 'l', 1), 3.785411784);
  near(L.convert('peso', 'lb', 'kg', '2,5'), 1.133980925);
  assert.throws(() => L.convert('consumo', 'kwh100', 'kmkwh', 'abc'));
  assert.throws(() => L.convert('nada', 'a', 'b', 1));
  Object.keys(L.UNITS).forEach(c => Object.keys(L.UNITS[c].units).forEach(u => near(L.convert(c, u, u, 7), 7)));
});
t('jogo do galo: vencedor, empate e a Cabine difícil nunca perde', () => {
  assert.strictEqual(L.tttWinner(['X', 'X', 'X', '', 'O', 'O', '', '', '']).who, 'X');
  assert.deepStrictEqual(L.tttWinner(['O', '', '', 'O', 'X', '', 'O', 'X', '']).line, [0, 3, 6]);
  assert.strictEqual(L.tttWinner(['X', 'O', 'X', 'X', 'O', 'O', 'O', 'X', 'X']).who, 'draw');
  assert.strictEqual(L.tttWinner(Array(9).fill('')), null);
  assert.strictEqual(L.tttBestMove(['O', 'O', '', 'X', 'X', '', '', '', ''], 'O', 'dificil'), 2);
  assert.strictEqual(L.tttBestMove(['X', 'X', '', '', 'O', '', '', '', ''], 'O', 'dificil'), 2);
  // Joga todas as partidas possíveis contra a Cabine difícil: nunca perde.
  let games = 0;
  (function explore(b) {
    const w = L.tttWinner(b); if (w) { assert.notStrictEqual(w.who, 'X'); games++; return; }
    for (let i = 0; i < 9; i++) if (!b[i]) {
      const nb = b.slice(); nb[i] = 'X';
      if (L.tttWinner(nb)) { assert.notStrictEqual(L.tttWinner(nb).who, 'X'); games++; continue; }
      nb[L.tttBestMove(nb, 'O', 'dificil', () => 0)] = 'O'; explore(nb);
    }
  })(Array(9).fill(''));
  assert.ok(games > 50);
});
t('forca: acentos, hífenes, vitória e derrota', () => {
  let s = L.hmState('Camaleão', ['c', 'a']);
  assert.strictEqual(s.mask, 'Ca_a__ã_'); assert.strictEqual(s.wrongCount, 0);
  s = L.hmState('cavalo-marinho', ['a']);
  assert.ok(s.mask.includes('-'));
  s = L.hmState('pé de', ['p', 'e', 'd']); assert.ok(s.won); assert.strictEqual(s.mask, 'pé de');
  s = L.hmState('sol', ['a', 'b', 'c', 'd', 'e', 'f']); assert.ok(s.lost); assert.strictEqual(s.left, 0);
  assert.strictEqual(L.hmLetter('Ç'), 'c');
});
t('quiz: rondas válidas e respostas baralhadas sem perder a certa', () => {
  const r = L.quizRound(D2.quiz, 10, null, seeded(7));
  assert.strictEqual(r.length, 10);
  r.forEach(q => { const orig = D2.quiz.find(x => x.q === q.q); assert.strictEqual(q.answers[q.correct], orig.a[orig.c]); });
  const pos = new Set(L.quizRound(D2.quiz, 87, null, seeded(3)).map(q => q.correct));
  assert.ok(pos.size >= 3, 'a resposta certa não fica sempre no mesmo sítio');
  const cat = L.quizRound(D2.quiz, 50, 'Portugal', seeded(1));
  assert.ok(cat.length >= 10 && cat.every(q => q.cat === 'Portugal'));
  assert.strictEqual(L.quizVerdict(10, 10), 'Perfeito!');
  assert.strictEqual(L.quizVerdict(0, 10), 'Para a próxima corre melhor.');
});
t('sudoku: gera puzzles com solução única e deteta conflitos', () => {
  ['facil', 'medio', 'dificil'].forEach((lvl, k) => {
    const g = L.sdkGenerate(lvl, seeded(11 + k));
    const clues = g.puzzle.filter(Boolean).length;
    assert.ok(clues <= ({ facil: 40, medio: 32, dificil: 27 })[lvl] + 6, lvl + ' com ' + clues + ' pistas');
    assert.strictEqual(L.sdkCount(g.puzzle, 2), 1, 'solução única');
    assert.deepStrictEqual(L.sdkSolve(g.puzzle), g.solution);
    assert.strictEqual(L.sdkConflicts(g.solution).size, 0);
    assert.ok(L.sdkDone(g.solution, g.solution) && !L.sdkDone(g.puzzle, g.solution));
    g.puzzle.forEach((v, i) => { if (v) assert.strictEqual(v, g.solution[i]); });
  });
  const bad = Array(81).fill(0); bad[0] = 5; bad[8] = 5; bad[40] = 3;
  assert.deepStrictEqual([...L.sdkConflicts(bad)].sort((a, b) => a - b), [0, 8]);
});
t('dados v2: quiz, forca, sugestões e localidades bem formados', () => {
  assert.ok(D2.quiz.length >= 80);
  const seen = new Set();
  D2.quiz.forEach(q => {
    assert.ok(q.q && q.cat && Array.isArray(q.a) && q.a.length === 4, q.q);
    assert.ok(Number.isInteger(q.c) && q.c >= 0 && q.c < 4);
    assert.strictEqual(new Set(q.a).size, 4, 'respostas repetidas: ' + q.q);
    assert.ok(!seen.has(q.q), 'pergunta repetida: ' + q.q); seen.add(q.q);
  });
  const cats = Object.keys(D2.hangman);
  assert.ok(cats.length >= 5);
  cats.forEach(c => { assert.ok(D2.hangman[c].length >= 10); D2.hangman[c].forEach(w => assert.ok(/^[\p{L} -]+$/u.test(w) && L.hmLetter(w).length >= 3, w)); });
  assert.ok(D2.podcastSuggestions.length >= 8);
  D2.weatherQuick.concat([D2.weatherDefault]).forEach(p => { assert.ok(p.name && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180); });
});
t('site: sem eval, só https, vídeo marcado como «só com o carro parado»', () => {
  const fs = require('fs'), path = require('path');
  const js = fs.readdirSync(path.join(__dirname, 'js')).map(f => fs.readFileSync(path.join(__dirname, 'js', f), 'utf8')).join('\n');
  assert.ok(!/\beval\s*\(|new Function\s*\(/.test(js));
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.strictEqual((html.match(/Vídeo só com o carro parado/g) || []).length, 2);
  assert.ok(!/http:\/\/(?!www\.w3\.org)/.test(html + js.replace(/\/\^http:|'http:'|http:\/\/x|\/\^https\?:/g, '')), 'sem endereços http');
  assert.ok(!/passageiro.*(v[íi]deo|override)|bypass|webcodecs/i.test(js), 'nada para contornar o bloqueio de vídeo do Tesla');
  const sw = fs.readFileSync(path.join(__dirname, 'sw.js'), 'utf8');
  assert.ok(/url\.origin !== self\.location\.origin\) return/.test(sw), 'o service worker não interceta streams de outros domínios');
  assert.ok(/headers\.has\('range'\)\) return/.test(sw));
});

console.log(`\n${pass} passaram, ${fail} falharam`);
process.exit(fail ? 1 : 0);
