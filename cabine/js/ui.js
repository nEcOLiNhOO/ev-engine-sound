/* Cabine — utilitários de interface partilhados (v2). */
(function () {
  'use strict';
  const C = window.CabineCore;
  let ls = null;
  try { ls = window.localStorage; ls.setItem('cabine.t', '1'); ls.removeItem('cabine.t'); } catch (e) { ls = null; }
  const store = C.makeStore(ls || C.memoryStorage(), 'v1');
  // Apaga tudo o que a Cabine guardou neste browser.
  store.clearAll = function () {
    if (!ls) return 0;
    const keys = [];
    for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k && k.indexOf('cabine.') === 0) keys.push(k); }
    keys.forEach(k => ls.removeItem(k));
    return keys.length;
  };
  const $ = id => document.getElementById(id);

  function el(tag, attrs, kids) {
    const n = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    (kids || []).forEach(c => { if (c != null) n.append(c.nodeType ? c : document.createTextNode(String(c))); });
    return n;
  }
  function svgUse(id, cls) {
    const ns = 'http://www.w3.org/2000/svg';
    const s = document.createElementNS(ns, 'svg'); s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true');
    const u = document.createElementNS(ns, 'use'); u.setAttribute('href', '#' + id); s.appendChild(u); return s;
  }
  function icon(name, cls) { return svgUse('i-' + name, 'ic' + (cls ? ' ' + cls : '')); }
  function appIcon(name, cls) { return svgUse('a-' + name, cls || 'ic'); }
  // Ícones de tempo: clear→sun, restantes com o mesmo nome.
  function wIcon(name, cls) { return svgUse('w-' + (name === 'clear' ? 'sun' : name || 'cloud'), cls || 'wxic'); }
  function setUse(svg, id) { const u = svg && svg.querySelector('use'); if (u) u.setAttribute('href', '#' + id); }

  let toastT = 0;
  function toast(msg, kind) {
    const t = $('toast');
    t.textContent = msg; t.className = 'toast' + (kind === 'info' ? ' info' : ''); t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 4500);
  }
  function setStatus(id, msg, err) {
    const s = $(id); if (!s) return;
    s.textContent = msg || ''; s.classList.toggle('err', !!err);
  }
  async function fetchJson(url, ms) {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const t = setTimeout(() => ctl && ctl.abort(), ms || 8000);
    try {
      const r = await fetch(url, { signal: ctl ? ctl.signal : undefined, cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } finally { clearTimeout(t); }
  }
  // hls.js: CDN com versão fixa; se falhar, cópia local.
  let hlsPromise = null;
  function loadHls() {
    if (window.Hls) return Promise.resolve(window.Hls);
    if (hlsPromise) return hlsPromise;
    const srcs = ['https://cdn.jsdelivr.net/npm/hls.js@1.7.4/dist/hls.min.js', 'vendor/hls.min.js'];
    hlsPromise = new Promise((res, rej) => {
      const tryOne = i => {
        if (i >= srcs.length) { hlsPromise = null; rej(new Error('hls.js indisponível')); return; }
        const s = document.createElement('script'); s.src = srcs[i]; s.async = true;
        s.onload = () => (window.Hls ? res(window.Hls) : tryOne(i + 1));
        s.onerror = () => { s.remove(); tryOne(i + 1); };
        document.head.appendChild(s);
      };
      tryOne(0);
    });
    return hlsPromise;
  }
  function canNativeHls(media) {
    try { return !!media.canPlayType('application/vnd.apple.mpegurl'); } catch (e) { return false; }
  }
  // Um só "dono" do som de cada vez: rádio, podcast, YouTube ou TV.
  const owners = {};
  function claimAudio(who) {
    Object.keys(owners).forEach(k => { if (k !== who) { try { owners[k](); } catch (e) {} } });
    if (bar.sources[who]) bar.active = who;
  }
  function onAudioClaimed(who, stopFn) { owners[who] = stopFn; }

  /* ---------- Volume global (rádio e podcasts) ---------- */
  const volume = {
    value: store.read('volume', store.read('radio.volume', 80)),
    subs: [],
    set(v) {
      this.value = Math.max(0, Math.min(100, Math.round(v / 5) * 5));
      store.write('volume', this.value);
      const o = $('vOut'); if (o) o.textContent = this.value;
      this.subs.forEach(f => { try { f(this.value / 100); } catch (e) {} });
    },
    on(f) { this.subs.push(f); f(this.value / 100); }
  };

  /* ---------- Mini-leitor persistente ----------
     Cada fonte (rádio, podcast) regista {toggle, prev, next, fav, app} e chama bar.update(who, estado). */
  const bar = {
    sources: {}, states: {}, active: null,
    register(who, api) { this.sources[who] = api; },
    update(who, st) {
      this.states[who] = st;
      if (!this.active || (st && st.playing)) this.active = who;
      if (this.active === who) this.render();
    },
    render() {
      const who = this.active, st = this.states[who], api = this.sources[who] || {};
      const title = $('barTitle'); if (!title) return;
      const has = !!(st && st.title);
      title.textContent = has ? st.title : 'Nada a tocar';
      const sub = $('barSub');
      sub.textContent = has ? (st.sub || '') : 'Escolhe uma rádio ou um podcast';
      sub.classList.toggle('err', !!(st && st.err));
      const logo = $('barLogo'); logo.textContent = '';
      if (has && st.letter) logo.textContent = st.letter;
      else logo.appendChild(has && who === 'podcast' ? appIcon('podcasts') : icon('note'));
      const p = $('barPlay'), on = !!(st && st.playing);
      p.classList.toggle('on', on); p.textContent = ''; p.appendChild(icon(on ? 'pause' : 'play'));
      p.setAttribute('aria-label', on ? 'Pausa' : 'Tocar');
      const pv = $('barPrev'), nx = $('barNext'), fv = $('barFav');
      const pod = who === 'podcast';
      pv.textContent = ''; pv.appendChild(icon(pod ? 'rew' : 'prev')); pv.setAttribute('aria-label', pod ? 'Recuar 15 segundos' : 'Favorita anterior');
      nx.textContent = ''; nx.appendChild(icon(pod ? 'fwd' : 'next')); nx.setAttribute('aria-label', pod ? 'Avançar 30 segundos' : 'Favorita seguinte');
      pv.disabled = nx.disabled = pod && !has;
      fv.hidden = !api.fav; fv.disabled = !has;
      fv.setAttribute('aria-pressed', String(!!(st && st.fav)));
      document.body.classList.toggle('is-playing', on);
      if ('mediaSession' in navigator && has) {
        try { navigator.mediaSession.metadata = new MediaMetadata({ title: st.title, artist: 'Cabine · ' + (pod ? 'Podcast' : 'Rádio'), artwork: st.art ? [{ src: st.art, sizes: '600x600' }] : [] }); } catch (e) {}
        try { navigator.mediaSession.playbackState = on ? 'playing' : 'paused'; } catch (e) {}
      }
    },
    call(fn) {
      const api = this.sources[this.active];
      if (api && api[fn]) api[fn]();
      else if (fn === 'toggle') { const r = this.sources.radio; if (r) { this.active = 'radio'; r.toggle(); } }
    },
    init() {
      $('barPlay').addEventListener('click', () => this.call('toggle'));
      $('barPrev').addEventListener('click', () => this.call('prev'));
      $('barNext').addEventListener('click', () => this.call('next'));
      $('barFav').addEventListener('click', () => this.call('fav'));
      $('barOpen').addEventListener('click', () => { const api = this.sources[this.active]; go(api && api.app ? api.app : 'radio'); });
      $('vDown').addEventListener('click', () => volume.set(volume.value - 10));
      $('vUp').addEventListener('click', () => volume.set(volume.value + 10));
      volume.set(volume.value);
      if ('mediaSession' in navigator) {
        const h = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch (e) {} };
        h('play', () => { const s = this.states[this.active]; if (!s || !s.playing) this.call('toggle'); });
        h('pause', () => { const s = this.states[this.active]; if (s && s.playing) this.call('toggle'); });
        h('previoustrack', () => this.call('prev'));
        h('nexttrack', () => this.call('next'));
        h('seekbackward', () => this.active === 'podcast' && this.call('prev'));
        h('seekforward', () => this.active === 'podcast' && this.call('next'));
      }
      this.render();
    }
  };

  /* ---------- Janela de confirmação ---------- */
  function confirmBox(title, text, yesLabel) {
    return new Promise(res => {
      const m = $('modal'), yes = $('modalYes'), no = $('modalNo');
      $('modalTitle').textContent = title; $('modalText').textContent = text || ''; yes.textContent = yesLabel || 'Confirmar';
      const prev = document.activeElement;
      const done = v => { m.hidden = true; yes.onclick = no.onclick = m.onclick = null; document.removeEventListener('keydown', onKey); if (prev && prev.focus) prev.focus(); res(v); };
      const onKey = e => { if (e.key === 'Escape') done(false); };
      yes.onclick = () => done(true); no.onclick = () => done(false);
      m.onclick = e => { if (e.target === m) done(false); };
      document.addEventListener('keydown', onKey);
      m.hidden = false; no.focus();
    });
  }

  // Navegação (definida pelo app.js).
  let router = null;
  function go(app) { if (router) router(app); else location.hash = '#/' + app; }
  function setRouter(f) { router = f; }

  window.CabineUI = { store, el, icon, appIcon, wIcon, setUse, toast, setStatus, fetchJson, loadHls, canNativeHls, claimAudio, onAudioClaimed, volume, bar, confirmBox, go, setRouter };
})();
