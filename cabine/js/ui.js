/* Cabine — utilitários de interface partilhados. */
(function () {
  'use strict';
  const C = window.CabineCore;
  let ls = null;
  try { ls = window.localStorage; ls.setItem('cabine.t', '1'); ls.removeItem('cabine.t'); } catch (e) { ls = null; }
  const store = C.makeStore(ls || C.memoryStorage(), 'v1');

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
  function icon(name, cls) {
    const ns = 'http://www.w3.org/2000/svg';
    const s = document.createElementNS(ns, 'svg'); s.setAttribute('class', 'ic' + (cls ? ' ' + cls : ''));
    const u = document.createElementNS(ns, 'use'); u.setAttribute('href', '#i-' + name); s.appendChild(u); return s;
  }
  let toastT = 0;
  function toast(msg, kind) {
    const t = document.getElementById('toast');
    t.textContent = msg; t.className = 'toast' + (kind === 'info' ? ' info' : ''); t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 4500);
  }
  function setStatus(id, msg, err) {
    const s = document.getElementById(id); if (!s) return;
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
  // Um só "dono" do som de cada vez: rádio, YouTube ou TV.
  const owners = {};
  function claimAudio(who) { Object.keys(owners).forEach(k => { if (k !== who) { try { owners[k](); } catch (e) {} } }); }
  function onAudioClaimed(who, stopFn) { owners[who] = stopFn; }

  window.CabineUI = { store, el, icon, toast, setStatus, fetchJson, loadHls, canNativeHls, claimAudio, onAudioClaimed };
})();
