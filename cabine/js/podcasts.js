/* Cabine — Podcasts (iTunes Search API, com CORS, sem chave). Pode tocar em andamento. */
(function () {
  'use strict';
  const L = window.CabineLogic, U = window.CabineUI, D2 = window.CabineData2;
  const { el, icon, store } = U;
  const $ = id => document.getElementById(id);
  const S = { started: false, results: [], show: null, episodes: [], ep: null, wantPlay: false, speed: store.read('pod.speed', 1), lastSave: 0, seeking: false };
  let audio;

  function art(url, cls) {
    const box = el('div', { class: 'art ' + (cls || '') });
    if (url) {
      const img = el('img', { src: url, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' });
      img.addEventListener('error', () => { img.remove(); box.appendChild(U.appIcon('podcasts')); });
      box.appendChild(img);
    } else box.appendChild(U.appIcon('podcasts'));
    return box;
  }
  function slimShow(p) { return { id: p.id, name: p.name, author: p.author, art: p.art }; }

  /* ---- Lista de podcasts ---- */
  function showTile(p) {
    return el('button', { class: 'tile podtile', onclick: () => openShow(p) }, [
      art(p.art, 'sm'),
      el('div', { class: 'tile-wrap' }, [el('div', { class: 't-name', text: p.name }), el('div', { class: 't-sub', text: [p.author, p.genre].filter(Boolean).join(' · ') })])
    ]);
  }
  function renderHome() {
    const box = $('podScroll'); box.textContent = '';
    const recent = store.list('pod.recent');
    if (recent.length) {
      box.appendChild(el('h2', { class: 'rowtitle', text: 'Continuar a ouvir' }));
      const g = el('div', { class: 'grid' });
      recent.slice(0, 6).forEach(e => g.appendChild(epTile(e, true)));
      box.appendChild(g);
    }
    const subs = store.list('pod.subs');
    box.appendChild(el('h2', { class: 'rowtitle', text: 'Podcasts que segues' }));
    if (!subs.length) box.appendChild(el('div', { class: 'empty', text: 'Ainda não segues nenhum. Procura um podcast e toca em «Seguir».' }));
    else { const g = el('div', { class: 'grid' }); subs.forEach(p => g.appendChild(showTile(p))); box.appendChild(g); }
  }
  function renderResults() {
    const box = $('podScroll'); box.textContent = '';
    if (!S.results.length) { box.appendChild(el('div', { class: 'empty', text: 'Não encontrei podcasts.' })); return; }
    const g = el('div', { class: 'grid' }); S.results.forEach(p => g.appendChild(showTile(p))); box.appendChild(g);
  }
  async function search(q) {
    q = String(q || '').trim();
    if (!q) { renderHome(); U.setStatus('podStatus', ''); return; }
    U.setStatus('podStatus', 'A procurar…');
    try {
      S.results = L.parsePodcasts(await U.fetchJson(L.podcastSearchUrl(q), 10000));
      U.setStatus('podStatus', S.results.length ? S.results.length + ' podcasts' : '');
      renderResults();
    } catch (e) {
      U.setStatus('podStatus', 'A pesquisa falhou. Verifica a rede e tenta outra vez.', true);
    }
  }

  /* ---- Episódios ---- */
  function epTile(e, withShow) {
    const pos = store.read('pod.pos', {})[e.id];
    const sub = [withShow ? e.podcastName : L.fmtDate(e.date), e.duration ? L.fmtDuration(e.duration) : ''].filter(Boolean).join(' · ');
    const playing = S.ep && S.ep.id === e.id;
    const kids = [el('div', { class: 't-name', text: e.title }), el('div', { class: 't-sub' }, [e.wasHttp ? el('span', { class: 'badge warn', text: 'HTTP' }) : null, sub])];
    if (pos && e.duration) kids.push(el('div', { class: 'prog' }, [el('i', { style: 'width:' + Math.min(100, Math.round(pos / e.duration * 100)) + '%' })]));
    return el('button', { class: 'tile eptile' + (playing ? ' playing' : ''), 'data-id': e.id, onclick: () => playEp(e) }, [el('div', { class: 'tile-wrap' }, kids)]);
  }
  function renderEpisodes() {
    const box = $('podEpisodes'); box.textContent = '';
    if (!S.episodes.length) { box.appendChild(el('div', { class: 'empty', text: 'Este podcast não tem episódios disponíveis.' })); return; }
    S.episodes.forEach(e => box.appendChild(epTile(e)));
  }
  async function openShow(p) {
    S.show = slimShow(p);
    $('podBrowse').hidden = true; $('podShow').hidden = false;
    $('podShowName').textContent = p.name; $('podShowAuthor').textContent = p.author || '';
    $('podShowArt').replaceWith(Object.assign(art(p.art, 'sm'), { id: 'podShowArt' }));
    updSub();
    $('podEpisodes').textContent = '';
    U.setStatus('podShowStatus', 'A carregar episódios…');
    try {
      const r = L.parseEpisodes(await U.fetchJson(L.podcastEpisodesUrl(p.id), 12000));
      if (S.show.id !== p.id) return;
      S.episodes = r.episodes;
      if (r.podcast && r.podcast.art && !S.show.art) S.show.art = r.podcast.art;
      U.setStatus('podShowStatus', '');
      renderEpisodes();
    } catch (e) {
      U.setStatus('podShowStatus', 'Não consegui carregar os episódios. Tenta outra vez.', true);
    }
  }
  function closeShow() { $('podShow').hidden = true; $('podBrowse').hidden = false; if (!S.results.length) renderHome(); }
  function updSub() {
    const on = !!S.show && store.has('pod.subs', S.show.id);
    const b = $('podSub'); b.setAttribute('aria-pressed', String(on));
    b.lastChild.textContent = on ? ' A seguir' : ' Seguir';
  }

  /* ---- Tocar ---- */
  function savePos(force) {
    if (!S.ep || !audio.currentTime) return;
    const now = Date.now(); if (!force && now - S.lastSave < 5000) return;
    S.lastSave = now;
    const all = store.read('pod.pos', {});
    all[S.ep.id] = Math.floor(audio.currentTime);
    const keys = Object.keys(all); if (keys.length > 80) delete all[keys[0]];
    store.write('pod.pos', all);
  }
  function slimEp(e) { return { id: e.id, title: e.title, url: e.url, duration: e.duration, date: e.date, podcastId: e.podcastId, podcastName: e.podcastName || (S.show && S.show.name) || '', art: e.art || (S.show && S.show.art) || '', wasHttp: e.wasHttp }; }
  async function playEp(e) {
    savePos(true);
    U.claimAudio('podcast');
    S.ep = slimEp(e); S.wantPlay = true;
    store.pushRecent('pod.recent', S.ep, 12);
    audio.src = e.url; audio.playbackRate = S.speed; audio.volume = U.volume.value / 100;
    const at = L.resumeAt(store.read('pod.pos', {})[e.id], e.duration);
    if (at) { const seekOnce = () => { audio.currentTime = at; audio.removeEventListener('loadedmetadata', seekOnce); }; audio.addEventListener('loadedmetadata', seekOnce); }
    renderPlayer('A ligar…');
    markEp();
    try { await audio.play(); if (at) U.toast('A retomar em ' + L.fmtDuration(at), 'info'); }
    catch (err) {
      if (err && err.name === 'AbortError') return;
      S.wantPlay = false;
      renderPlayer(err && err.name === 'NotAllowedError' ? 'Toca em ▶ para ouvir' : null);
    }
  }
  function fail() {
    if (!S.ep) return;
    S.wantPlay = false;
    const msg = S.ep.wasHttp ? 'Este episódio só existe em http e o browser bloqueia-o.' : 'Não consegui tocar este episódio. Experimenta outro.';
    renderPlayer(msg, true); U.toast(msg);
  }
  function toggle() {
    if (!S.ep) { const r = store.list('pod.recent')[0]; if (r) playEp(r); else U.toast('Escolhe primeiro um episódio.', 'info'); return; }
    if (S.wantPlay && !audio.paused) { S.wantPlay = false; audio.pause(); savePos(true); }
    else if (!audio.getAttribute('src')) playEp(S.ep);
    else { U.claimAudio('podcast'); S.wantPlay = true; audio.play().catch(() => { S.wantPlay = false; renderPlayer(); }); }
    renderPlayer();
  }
  function skip(sec) { if (!S.ep || !audio.duration) return; audio.currentTime = Math.max(0, Math.min(audio.duration - 1, audio.currentTime + sec)); savePos(true); renderPlayer(); }
  function stop() { if (S.wantPlay || !audio.paused) { savePos(true); S.wantPlay = false; audio.pause(); renderPlayer(); } }
  function setSpeed() { S.speed = L.nextSpeed(S.speed); store.write('pod.speed', S.speed); audio.playbackRate = S.speed; renderPlayer(); }

  function markEp() { document.querySelectorAll('#view-podcasts .eptile').forEach(t => t.classList.toggle('playing', !!S.ep && t.dataset.id === S.ep.id)); }
  function renderPlayer(msg, err) {
    const e = S.ep, on = S.wantPlay && !audio.paused;
    $('podTitle').textContent = e ? e.title : 'Nenhum episódio';
    $('podShowLine').textContent = msg || (e ? e.podcastName : 'Escolhe um podcast e toca num episódio.');
    $('podShowLine').classList.toggle('err', !!err);
    const a = $('podArt'); a.textContent = '';
    if (e && e.art) { const img = el('img', { src: e.art, alt: '', referrerpolicy: 'no-referrer' }); img.addEventListener('error', () => { img.remove(); a.appendChild(U.appIcon('podcasts')); }); a.appendChild(img); }
    else a.appendChild(U.appIcon('podcasts'));
    ['podRew', 'podPlay', 'podFwd', 'podSpeed', 'podSeek'].forEach(id => { $(id).disabled = !e; });
    const p = $('podPlay'); p.textContent = ''; p.appendChild(icon(S.wantPlay ? 'pause' : 'play')); p.classList.toggle('on', S.wantPlay);
    p.setAttribute('aria-label', S.wantPlay ? 'Pausa' : 'Tocar');
    $('podSpeed').textContent = String(S.speed).replace('.', ',') + '×';
    tick();
    U.bar.update('podcast', e ? { title: e.title, sub: msg || ((on ? 'A tocar' : S.wantPlay ? 'A carregar…' : 'Em pausa') + ' · ' + e.podcastName), err: !!err, playing: S.wantPlay, art: e.art } : null);
    if (window.CabineHome) window.CabineHome.refresh();
  }
  function tick() {
    const d = audio.duration && isFinite(audio.duration) ? audio.duration : (S.ep && S.ep.duration) || 0;
    $('podCur').textContent = L.fmtDuration(audio.currentTime || 0);
    $('podDur').textContent = d ? '-' + L.fmtDuration(Math.max(0, d - (audio.currentTime || 0))) : '0:00';
    if (!S.seeking) $('podSeek').value = d ? Math.round((audio.currentTime || 0) / d * 1000) : 0;
  }

  function init() {
    audio = $('podAudio');
    U.onAudioClaimed('podcast', stop);
    U.volume.on(v => { audio.volume = v; });
    U.bar.register('podcast', { app: 'podcasts', toggle, prev: () => skip(-15), next: () => skip(30) });
    audio.addEventListener('timeupdate', () => { tick(); savePos(false); });
    audio.addEventListener('playing', () => renderPlayer());
    audio.addEventListener('pause', () => renderPlayer());
    audio.addEventListener('waiting', () => S.wantPlay && renderPlayer('A carregar…'));
    audio.addEventListener('error', () => { if (S.wantPlay) fail(); });
    audio.addEventListener('ended', () => {
      S.wantPlay = false;
      if (S.ep) { const all = store.read('pod.pos', {}); delete all[S.ep.id]; store.write('pod.pos', all); }
      renderPlayer('Episódio terminado');
    });
    const seek = $('podSeek');
    seek.addEventListener('input', () => { S.seeking = true; const d = audio.duration || 0; $('podCur').textContent = L.fmtDuration(d * seek.value / 1000); });
    seek.addEventListener('change', () => { S.seeking = false; if (audio.duration) { audio.currentTime = audio.duration * seek.value / 1000; savePos(true); } });
    $('podRew').addEventListener('click', () => skip(-15));
    $('podFwd').addEventListener('click', () => skip(30));
    $('podPlay').addEventListener('click', toggle);
    $('podSpeed').addEventListener('click', setSpeed);
    $('podBack').addEventListener('click', closeShow);
    $('podSub').addEventListener('click', () => {
      if (!S.show) return;
      const on = store.toggle('pod.subs', S.show, 50);
      U.toast(on ? 'A seguir ' + S.show.name : 'Deixaste de seguir ' + S.show.name, 'info'); updSub();
    });
    $('podForm').addEventListener('submit', ev => { ev.preventDefault(); $('podQuery').blur(); search($('podQuery').value); });
    $('podQuery').addEventListener('input', () => { if (!$('podQuery').value) { S.results = []; renderHome(); U.setStatus('podStatus', ''); } });
    const chips = $('podChips');
    D2.podcastSuggestions.forEach(t => chips.appendChild(el('button', { text: t, onclick: () => { $('podQuery').value = t; search(t); } })));
    window.addEventListener('pagehide', () => savePos(true));
    renderPlayer();
  }
  function show() { if (!S.started) { S.started = true; renderHome(); } }
  window.CabinePodcasts = { init, show, stop, toggle, playEp, state: S };
})();
