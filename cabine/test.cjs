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

console.log(`\n${pass} passaram, ${fail} falharam`);
process.exit(fail ? 1 : 0);
