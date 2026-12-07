/* Cabine — Rádio online (Radio Browser API, sem servidor nem chave). */
(function () {
  'use strict';
  const C = window.CabineCore, U = window.CabineUI, D = window.CabineData;
  const { el, icon, store } = U;
  let audio = document.getElementById('radioAudio');
  const S = {
    mirrors: C.mirrorList(null), mirrorIdx: 0, mode: 'pt', by: 'name',
    pinned: [], list: [], current: null, hls: null, wantPlay: false, retried: false,
    err: '', httpsOnly: store.read('radio.httpsOnly', true), volume: store.read('radio.volume', 80)
  };
  const $ = id => document.getElementById(id);

  /* ---- API com espelhos ---- */
  async function api(path) {
    let lastErr;
    for (let k = 0; k < S.mirrors.length; k++) {
      const i = (S.mirrorIdx + k) % S.mirrors.length;
      try { const j = await U.fetchJson(S.mirrors[i] + path, 10000); S.mirrorIdx = i; return j; }
      catch (e) { lastErr = e; }
    }
    throw lastErr || new Error('sem rede');
  }
  function refreshMirrors() {
    U.fetchJson('https://all.api.radio-browser.info/json/servers', 6000)
      .then(j => { S.mirrors = C.mirrorList(j); }).catch(() => {});
  }

  /* ---- Lista ---- */
  function sub(st) {
    const bits = [];
    if (st.codec) bits.push(st.codec + (st.bitrate ? ' ' + st.bitrate + 'k' : ''));
    if (st.country) bits.push(st.country);
    if (st.tags && st.tags.length) bits.push(st.tags.slice(0, 2).join(', '));
    return bits.join(' · ');
  }
  function tile(st) {
    const fav = store.has('radio.fav', st.id);
    const b = el('button', { class: 'tile' + (S.current && S.current.id === st.id ? ' playing' : ''), 'data-id': st.id, onclick: () => play(st) }, [
      el('div', { class: 't-name', text: st.label || st.name }),
      el('div', { class: 't-sub' }, [st.secure ? null : el('span', { class: 'badge warn', text: 'HTTP' }), sub(st)])
    ]);
    const f = el('button', { class: 'fav', 'aria-label': 'Favorita', 'aria-pressed': String(fav), onclick: ev => { ev.stopPropagation(); toggleFav(st); } }, [icon('star')]);
    b.appendChild(f);
    return b;
  }
  function render(list, target, emptyMsg) {
    const box = $(target); box.textContent = '';
    if (!list.length) { box.appendChild(el('div', { class: 'empty', text: emptyMsg || 'Nada para mostrar.' })); return; }
    list.forEach(st => box.appendChild(tile(st)));
  }
  function visible(list) { return S.httpsOnly ? list.filter(s => s.secure) : list; }
  function renderCurrent() {
    $('radioPinnedWrap').hidden = S.mode !== 'pt';
    $('radioSearch').hidden = S.mode !== 'search';
    if (S.mode === 'pt') { render(visible(S.pinned), 'radioPinned', 'A carregar as rádios portuguesas…'); render(visible(S.list), 'radioList', ''); }
    else if (S.mode === 'fav') render(visible(store.list('radio.fav')), 'radioList', 'Ainda não tens favoritas. Toca na estrela de uma rádio.');
    else if (S.mode === 'recent') render(visible(store.list('radio.recent')), 'radioList', 'Ainda não ouviste nenhuma rádio.');
    else render(visible(S.list), 'radioList', 'Escreve um nome, país ou género e toca em Procurar.');
  }
  async function loadPT() {
    U.setStatus('radioStatus', 'A carregar rádios…');
    const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^radio\s+/, '').replace(/[^a-z0-9]+/g, '');
    const [pins, top] = await Promise.allSettled([
      api('/json/stations/byuuid?uuids=' + D.radioPins.map(p => p.id).join(',')),
      api(C.buildSearchPath('pt', '', 80))
    ]);
    if (pins.status === 'fulfilled') {
      const byId = {};
      C.parseStations(pins.value).forEach(s => { byId[s.id] = s; });
      S.pinned = D.radioPins.map(p => byId[p.id] && Object.assign({}, byId[p.id], { label: p.label })).filter(Boolean);
      if (S.pinned.length) store.write('radio.pinnedCache', S.pinned);
    } else if (!S.pinned.length) {
      S.pinned = store.list('radio.pinnedCache'); // última lista boa (endereços vindos da API)
    }
    if (top.status === 'fulfilled') {
      const pinIds = new Set(S.pinned.map(s => s.id));
      const pinNames = new Set(S.pinned.map(s => norm(s.label)));
      S.list = C.parseStations(top.value, { sort: 'votes' }).filter(s => !pinIds.has(s.id) && !pinNames.has(norm(s.name)));
    }
    if (pins.status === 'rejected' || top.status === 'rejected') {
      U.setStatus('radioStatus', S.pinned.length ? 'O diretório de rádios não respondeu; mostro as rádios guardadas. Toca em Portugal para tentar outra vez.' : 'Não consegui ligar ao diretório de rádios. Verifica a rede e toca em Portugal para tentar outra vez.', true);
    } else U.setStatus('radioStatus', '');
    if (S.mode === 'pt') renderCurrent();
  }
  async function search(q) {
    q = String(q || '').trim();
    if (!q) { U.setStatus('radioStatus', 'Escreve primeiro o que queres procurar.', true); return; }
    U.setStatus('radioStatus', 'A procurar…');
    try {
      const j = await api(C.buildSearchPath(S.by, q, 80));
      S.list = C.parseStations(j, { sort: 'votes' });
      const n = visible(S.list).length;
      U.setStatus('radioStatus', n ? n + ' rádios encontradas' : (S.list.length ? 'Só encontrei rádios sem https. Desliga o filtro para as veres.' : 'Não encontrei nenhuma rádio.'));
    } catch (e) {
      S.list = [];
      U.setStatus('radioStatus', 'A pesquisa falhou. Verifica a rede e tenta outra vez.', true);
    }
    renderCurrent();
  }
  function setMode(m) {
    S.mode = m;
    document.querySelectorAll('#radioModes button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
    U.setStatus('radioStatus', '');
    if (m === 'pt') { S.list = []; renderCurrent(); loadPT(); }
    else { if (m === 'search') S.list = []; renderCurrent(); if (m === 'search') setTimeout(() => $('radioQuery').focus(), 50); }
  }
  function setBy(by) {
    S.by = by;
    document.querySelectorAll('#searchBy button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.by === by)));
    $('radioQuery').placeholder = by === 'name' ? 'Nome da rádio' : by === 'country' ? 'País (ex.: Espanha ou ES)' : 'Género (ex.: rock, jazz)';
    const chips = $('radioChips'); chips.textContent = '';
    const src = by === 'country' ? D.radioCountries : by === 'tag' ? D.radioGenres : [];
    src.forEach(([v, label]) => chips.appendChild(el('button', { onclick: () => { $('radioQuery').value = v; search(v); }, text: label })));
  }

  /* ---- Favoritas ---- */
  function slim(st) { return { id: st.id, name: st.label || st.name, url: st.url, secure: st.secure, hls: st.hls, codec: st.codec, bitrate: st.bitrate, country: st.country, tags: st.tags, favicon: st.favicon }; }
  function toggleFav(st) {
    const on = store.toggle('radio.fav', slim(st), 60);
    U.toast(on ? '★ ' + (st.label || st.name) + ' nas favoritas' : (st.label || st.name) + ' saiu das favoritas', 'info');
    renderCurrent(); updatePlayer();
  }

  /* ---- Tocar ---- */
  function destroyHls() { if (S.hls) { try { S.hls.destroy(); } catch (e) {} S.hls = null; } }
  function stop() {
    S.wantPlay = false; destroyHls();
    audio.pause(); audio.removeAttribute('src'); try { audio.load(); } catch (e) {}
    updatePlayer();
  }
  async function play(st, retry) {
    if (!st) return;
    U.claimAudio('radio');
    const switching = S.current && S.current.id !== st.id && !!audio.getAttribute('src');
    destroyHls();
    freshAudio();
    if (!retry || S.current !== st) S.retried = false;
    S.current = st; S.wantPlay = true; S.err = '';
    store.pushRecent('radio.recent', slim(st), 15);
    updatePlayer('A ligar…');
    markPlaying();
    if (switching || retry) { await new Promise(r => setTimeout(r, retry ? 1500 : 250)); if (S.current !== st || !S.wantPlay) return; }
    let url = st.url;
    if (!st.secure) url = url.replace(/^http:/i, 'https:'); // tenta a versão segura; o Tesla bloqueia http
    try {
      if (st.hls) {
        // hls.js primeiro (mais fiável); HLS nativo do browser só como recurso.
        let Hls = null;
        try { Hls = await U.loadHls(); } catch (e) { Hls = null; }
        if (S.current !== st) return;
        if (Hls && Hls.isSupported()) {
          const h = new Hls({ enableWorker: true, lowLatencyMode: false });
          S.hls = h;
          h.on(Hls.Events.ERROR, (_, d) => { if (d && d.fatal) fail(st); });
          h.loadSource(url); h.attachMedia(audio);
        } else if (U.canNativeHls(audio)) audio.src = url;
        else throw new Error('sem HLS');
      } else {
        audio.src = url;
      }
      audio.volume = S.volume / 100;
      await audio.play();
    } catch (e) {
      if (e && e.name === 'NotAllowedError') { S.wantPlay = false; updatePlayer('Toca em ▶ para tocar'); return; }
      if (e && e.name === 'AbortError') return;
      fail(st);
    }
  }
  function fail(st) {
    if (S.current !== st || !S.wantPlay) return;
    if (!S.retried) { S.retried = true; play(st, true); return; } // uma segunda tentativa automática
    S.wantPlay = false; destroyHls();
    try { audio.pause(); audio.removeAttribute('src'); audio.load(); } catch (e) {}
    const msg = st.secure ? 'Esta rádio não está a emitir agora. Experimenta outra.' : 'Esta rádio só tem ligação não segura (http) e o browser bloqueia-a.';
    S.err = msg;
    updatePlayer();
    U.toast(msg);
  }
  function wire(a) {
    a.addEventListener('playing', () => a === audio && updatePlayer('A tocar'));
    a.addEventListener('waiting', () => a === audio && S.wantPlay && updatePlayer('A carregar…'));
    a.addEventListener('pause', () => a === audio && updatePlayer());
    a.addEventListener('error', () => { if (a === audio && S.current && S.wantPlay && !S.hls) fail(S.current); });
    a.addEventListener('stalled', () => a === audio && S.wantPlay && updatePlayer('Ligação lenta…'));
  }
  // Um elemento <audio> novo para cada rádio: o Chrome bloqueia (ORB) alguns streams quando o mesmo leitor é reutilizado.
  function freshAudio() {
    const old = audio;
    try { old.pause(); old.removeAttribute('src'); old.load(); } catch (e) {}
    const a = document.createElement('audio');
    a.id = 'radioAudio'; a.preload = 'none';
    old.replaceWith(a); audio = a; wire(a);
    return a;
  }
  wire(audio);

  function toggle() {
    if (!S.current) { const f = store.list('radio.fav')[0] || S.pinned[0]; if (f) play(f); else U.toast('Escolhe primeiro uma rádio.', 'info'); return; }
    if (!audio.paused && S.wantPlay) { S.wantPlay = false; audio.pause(); destroyHls(); audio.removeAttribute('src'); updatePlayer(); }
    else play(S.current);
  }
  function step(dir) {
    const favs = store.list('radio.fav');
    const list = favs.length ? favs : S.pinned;
    if (!list.length) { U.toast('Ainda não há favoritas.', 'info'); return; }
    play(C.cycle(list, S.current && S.current.id, dir));
  }
  function setVol(v) {
    S.volume = Math.max(0, Math.min(100, v)); store.write('radio.volume', S.volume);
    audio.volume = S.volume / 100; $('vOut').textContent = S.volume;
  }
  function markPlaying() {
    document.querySelectorAll('#view-radio .tile').forEach(t => t.classList.toggle('playing', !!S.current && t.dataset.id === S.current.id));
  }
  function updatePlayer(msg, err) {
    const st = S.current;
    if (!msg && S.err) { msg = S.err; err = true; }
    const on = S.wantPlay && !audio.paused;
    $('npName').textContent = st ? (st.label || st.name) : 'Nenhuma rádio';
    const s = $('npSub');
    s.textContent = msg || (st ? (on ? 'A tocar' : 'Em pausa') + (sub(st) ? ' · ' + sub(st) : '') : 'Toca numa rádio para começar');
    s.classList.toggle('err', !!err);
    const p = $('pPlay'); p.classList.toggle('on', S.wantPlay); p.textContent = ''; p.appendChild(icon(S.wantPlay ? 'pause' : 'play'));
    p.setAttribute('aria-label', S.wantPlay ? 'Pausa' : 'Tocar');
    $('pFav').setAttribute('aria-pressed', String(!!st && store.has('radio.fav', st.id)));
    $('pFav').disabled = !st;
    // Sem logótipos externos: carregar imagens dos sites das rádios fazia o Chrome bloquear (ORB) streams do mesmo domínio.
    $('npLogo').textContent = st ? (st.label || st.name).replace(/^r[áa]dio\s+/i, '').trim().charAt(0).toUpperCase() : '';
    markPlaying();
    if ('mediaSession' in navigator && st) {
      try { navigator.mediaSession.metadata = new MediaMetadata({ title: st.label || st.name, artist: 'Cabine · Rádio' }); } catch (e) {}
    }
  }

  function init() {
    U.onAudioClaimed('radio', () => { if (S.wantPlay) { S.wantPlay = false; audio.pause(); destroyHls(); updatePlayer(); } });
    document.querySelectorAll('#radioModes button').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
    document.querySelectorAll('#searchBy button').forEach(b => b.addEventListener('click', () => setBy(b.dataset.by)));
    $('radioForm').addEventListener('submit', e => { e.preventDefault(); $('radioQuery').blur(); search($('radioQuery').value); });
    const h = $('httpsOnly'); h.checked = S.httpsOnly;
    h.addEventListener('change', () => { S.httpsOnly = h.checked; store.write('radio.httpsOnly', S.httpsOnly); renderCurrent(); });
    $('pPlay').addEventListener('click', toggle);
    $('pPrev').addEventListener('click', () => step(-1));
    $('pNext').addEventListener('click', () => step(1));
    $('pFav').addEventListener('click', () => S.current && toggleFav(S.current));
    $('vDown').addEventListener('click', () => setVol(S.volume - 10));
    $('vUp').addEventListener('click', () => setVol(S.volume + 10));
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.setActionHandler('play', () => { if (!S.wantPlay) toggle(); });
        navigator.mediaSession.setActionHandler('pause', () => { if (S.wantPlay) toggle(); });
        navigator.mediaSession.setActionHandler('previoustrack', () => step(-1));
        navigator.mediaSession.setActionHandler('nexttrack', () => step(1));
      } catch (e) {}
    }
    setVol(S.volume); setBy('name'); updatePlayer();
    refreshMirrors(); setMode('pt');
  }
  window.CabineRadio = { init, stop, play, state: S };
})();
