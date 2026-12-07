/* Cabine — YouTube (leitor oficial embebido) e TV em direto (HLS oficial / direto oficial no YouTube). */
(function () {
  'use strict';
  const C = window.CabineCore, U = window.CabineUI, D = window.CabineData;
  const { el, icon, store } = U;
  const $ = id => document.getElementById(id);
  const ORIGIN = /^https?:/.test(location.protocol) ? location.origin : '';

  function ytFrame(src, title) {
    return el('iframe', {
      src, title: title || 'YouTube', allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
      allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin', loading: 'eager'
    });
  }
  function placeholder(screenId, msg) {
    const s = $(screenId); s.textContent = ''; s.appendChild(el('div', { class: 'placeholder', text: msg }));
  }

  /* ================= YouTube ================= */
  const YT = { current: null };
  function ytPlay(p, name) {
    const src = C.ytEmbedUrl(p, { origin: ORIGIN });
    if (!src) { U.setStatus('ytStatus', 'Não reconheci esse link do YouTube.', true); return; }
    U.claimAudio('youtube');
    const key = p.type === 'video' ? 'v:' + p.id : p.type === 'playlist' ? 'l:' + p.list : p.type + ':' + p.channel;
    YT.current = { id: key, name: name || (p.type === 'video' ? 'Vídeo ' + p.id : 'Lista ' + (p.list || '')), p };
    const s = $('ytScreen'); s.textContent = ''; s.appendChild(ytFrame(src, YT.current.name));
    $('ytFav').disabled = false; $('ytStop').disabled = false;
    updateFavBtn();
    U.setStatus('ytStatus', 'A ver: ' + YT.current.name);
    if (!name && p.type === 'video') fetchTitle(p.id, key);
  }
  // Título pelo oEmbed público do YouTube; se falhar, fica o nome genérico.
  function fetchTitle(id, key) {
    U.fetchJson('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id), 6000)
      .then(j => { if (YT.current && YT.current.id === key && j && j.title) { YT.current.name = String(j.title).slice(0, 90); U.setStatus('ytStatus', 'A ver: ' + YT.current.name); } })
      .catch(() => {});
  }
  function ytStop() {
    if (!YT.current) return;
    YT.current = null; placeholder('ytScreen', 'Escolhe um canal ou cola um link do YouTube.');
    $('ytFav').disabled = true; $('ytStop').disabled = true; U.setStatus('ytStatus', '');
  }
  function updateFavBtn() {
    const b = $('ytFav'); const on = !!YT.current && store.has('yt.fav', YT.current.id);
    b.textContent = ''; b.append(icon('star'), on ? ' Guardado' : ' Guardar'); b.setAttribute('aria-pressed', String(on));
  }
  function ytTile(name, sub, onclick, favItem) {
    const b = el('button', { class: 'tile', onclick }, [el('div', { class: 't-name', text: name }), el('div', { class: 't-sub', text: sub })]);
    if (favItem) b.appendChild(el('button', { class: 'fav', 'aria-label': 'Remover', 'aria-pressed': 'true', onclick: ev => { ev.stopPropagation(); store.remove('yt.fav', favItem.id); renderYtRows(); updateFavBtn(); } }, [icon('star')]));
    return b;
  }
  function renderYtRows() {
    const box = $('ytRows'); box.textContent = '';
    const favs = store.list('yt.fav');
    box.appendChild(el('h2', { class: 'rowtitle', text: 'Guardados' }));
    const g = el('div', { class: 'grid' });
    if (!favs.length) box.appendChild(el('div', { class: 'empty', text: 'Toca em Guardar enquanto vês um vídeo ou canal.' }));
    favs.forEach(f => g.appendChild(ytTile(f.name, 'Guardado', () => ytPlay(f.p, f.name), f)));
    box.appendChild(g);
    D.ytRows.forEach(row => {
      box.appendChild(el('h2', { class: 'rowtitle', text: row.title }));
      const gg = el('div', { class: 'grid' });
      row.items.forEach(it => gg.appendChild(ytTile(it.name, 'Vídeos recentes', () => ytPlay({ type: 'uploads', channel: it.channel }, it.name))));
      box.appendChild(gg);
    });
  }
  function initYouTube() {
    U.onAudioClaimed('youtube', ytStop);
    $('ytForm').addEventListener('submit', e => {
      e.preventDefault();
      const v = $('ytInput').value; const p = C.parseYouTube(v);
      $('ytInput').blur();
      if (!p) { U.setStatus('ytStatus', 'Não reconheci esse link. Cola um link do YouTube (youtube.com ou youtu.be).', true); return; }
      ytPlay(p); $('ytInput').value = '';
    });
    $('ytStop').addEventListener('click', ytStop);
    $('ytFav').addEventListener('click', () => {
      if (!YT.current) return;
      const on = store.toggle('yt.fav', { id: YT.current.id, name: YT.current.name, p: YT.current.p }, 40);
      U.toast(on ? 'Guardado nos teus vídeos' : 'Removido dos guardados', 'info');
      renderYtRows(); updateFavBtn();
    });
    renderYtRows();
  }

  /* ================= TV ================= */
  const TV = { current: null, hls: null, timer: 0 };
  function tvKindBadge(ch) {
    if (ch.kind === 'hls') return el('span', { class: 'badge ok', text: 'DIRETO' });
    if (ch.kind === 'yt') return el('span', { class: 'badge blue', text: 'YOUTUBE' });
    return el('span', { class: 'badge', text: 'SITE OFICIAL' });
  }
  function playPageLink(ch, cls) {
    if (!ch || !ch.playPage) return null;
    return el('a', { class: cls || 'play-link', href: ch.playPage, target: '_blank', rel: 'noopener' }, ['Abrir no RTP Play']);
  }
  function setPlayPageLink(ch) {
    const a = $('tvPlayPage');
    if (!a) return;
    if (ch && ch.playPage) { a.href = ch.playPage; a.hidden = false; }
    else { a.removeAttribute('href'); a.hidden = true; }
  }
  function tvTile(ch) {
    const kids = [el('div', { class: 't-name', text: ch.name }), el('div', { class: 't-sub' }, [tvKindBadge(ch), ch.note || ''])];
    if (ch.kind === 'site') {
      return el('a', { class: 'tile', href: ch.url, target: '_blank', rel: 'noopener', role: 'button', 'data-id': ch.id }, kids);
    }
    const btn = el('button', { class: 'tile', 'data-id': ch.id, onclick: () => tvPlay(ch) }, kids);
    const link = playPageLink(ch);
    if (!link) return btn;
    return el('div', { class: 'tile-wrap' }, [btn, link]);
  }
  function renderTv() {
    const box = $('tvList'); box.textContent = '';
    ['Portugal', 'Internacional'].forEach(gname => {
      box.appendChild(el('h2', { class: 'rowtitle', text: gname }));
      const g = el('div', { class: 'grid' });
      D.tv.filter(c => c.group === gname).forEach(ch => g.appendChild(tvTile(ch)));
      box.appendChild(g);
    });
  }
  function tvMark() { document.querySelectorAll('#tvList .tile').forEach(t => t.classList.toggle('playing', !!TV.current && t.dataset.id === TV.current.id)); }
  function tvCleanup() {
    clearTimeout(TV.timer);
    if (TV.hls) { try { TV.hls.destroy(); } catch (e) {} TV.hls = null; }
    const v = $('tvScreen').querySelector('video'); if (v) { try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {} }
  }
  function tvStop() {
    if (!TV.current) return;
    tvCleanup(); TV.current = null; placeholder('tvScreen', 'Escolhe um canal.');
    $('tvNow').textContent = 'Nenhum canal'; $('tvStop').disabled = true; U.setStatus('tvStatus', ''); setPlayPageLink(null); tvMark();
  }
  function tvFail(ch, msg) {
    if (TV.current !== ch) return;
    tvCleanup();
    const text = msg || 'Este canal não está disponível agora. Experimenta outro.';
    const s = $('tvScreen'); s.textContent = '';
    const box = el('div', { class: 'placeholder fail' }, [el('div', { text: text })]);
    const link = playPageLink(ch);
    if (link) box.appendChild(link);
    s.appendChild(box);
    U.setStatus('tvStatus', msg || 'O canal ' + ch.name + ' não respondeu.', true);
    setPlayPageLink(ch);
  }
  async function tvPlay(ch) {
    U.claimAudio('tv');
    tvCleanup();
    TV.current = ch; tvMark();
    $('tvNow').textContent = ch.name; $('tvStop').disabled = false;
    setPlayPageLink(ch);
    const s = $('tvScreen'); s.textContent = '';
    if (ch.kind === 'yt') {
      s.appendChild(ytFrame(C.ytEmbedUrl({ type: 'channelLive', channel: ch.channel }, { origin: ORIGIN }), ch.name));
      U.setStatus('tvStatus', ch.name + ' · direto oficial no YouTube. Se aparecer um erro, o canal pode não estar a emitir agora.');
      return;
    }
    const v = el('video', { controls: true, playsinline: true, autoplay: true });
    if (ch.referrerPolicy) v.setAttribute('referrerpolicy', ch.referrerPolicy);
    s.appendChild(v);
    U.setStatus('tvStatus', 'A ligar a ' + ch.name + '…');
    v.addEventListener('playing', () => { clearTimeout(TV.timer); if (TV.current === ch) U.setStatus('tvStatus', ch.name + ' · em direto'); });
    v.addEventListener('error', () => { if (!TV.hls) tvFail(ch); });
    TV.timer = setTimeout(() => { if (TV.current === ch && v.readyState < 2) tvFail(ch, ch.name + ' está a demorar demasiado. Pode não estar a emitir agora.'); }, 20000);
    try {
      let useNative = U.canNativeHls(v);
      let Hls = null;
      try { Hls = await U.loadHls(); } catch (e) { if (!useNative) throw e; }
      if (TV.current !== ch) return;
      if (Hls && Hls.isSupported()) {
        const hlsOpts = C.hlsLoaderConfig({ enableWorker: true, maxBufferLength: 20 }, ch.referrerPolicy ? { referrerPolicy: ch.referrerPolicy } : {});
        const h = new Hls(hlsOpts);
        TV.hls = h; let recovered = false;
        h.on(Hls.Events.ERROR, (_, d) => {
          if (!d || !d.fatal) return;
          if (d.type === Hls.ErrorTypes.MEDIA_ERROR && !recovered) { recovered = true; h.recoverMediaError(); return; }
          tvFail(ch, d.type === Hls.ErrorTypes.NETWORK_ERROR ? ch.name + ' não está a emitir agora ou a rede falhou.' : 'Não consegui reproduzir ' + ch.name + '.');
        });
        h.loadSource(ch.url); h.attachMedia(v);
      } else if (useNative) { v.src = ch.url; }
      else throw new Error('sem HLS');
      v.play().catch(err => { if (err && err.name === 'NotAllowedError') { v.muted = true; v.play().catch(() => {}); U.setStatus('tvStatus', 'Sem som: toca no vídeo para ligar o som.'); } });
    } catch (e) {
      tvFail(ch, 'Este browser não consegue reproduzir este canal.');
    }
  }
  function initTv() {
    U.onAudioClaimed('tv', tvStop);
    $('tvStop').addEventListener('click', tvStop);
    renderTv();
  }

  window.CabineVideo = { init() { initYouTube(); initTv(); }, ytStop, tvStop };
})();
