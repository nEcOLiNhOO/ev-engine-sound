/* Cabine — arranque e navegação entre apps (#/radio, #/tempo…; o antigo ?tab= continua a funcionar). */
(function () {
  'use strict';
  const L = window.CabineLogic, U = window.CabineUI;
  const $ = id => document.getElementById(id);
  const TITLES = { home: 'Início', radio: 'Rádio', podcasts: 'Podcasts', youtube: 'YouTube', tv: 'TV', weather: 'Meteorologia', wiki: 'Wikipédia', games: 'Jogos', tools: 'Ferramentas', settings: 'Definições' };
  const MODS = { home: 'CabineHome', podcasts: 'CabinePodcasts', weather: 'CabineWeather', wiki: 'CabineWiki', games: 'CabineGames', tools: 'CabineTools', settings: 'CabineSettings' };
  const inited = {};
  let cur = null;
  function safe(name, fn) { try { fn(); } catch (e) { console.warn(name, e); U.toast('Houve um problema ao abrir ' + name + '. O resto continua a funcionar.'); } }

  function show(app, fromHash) {
    if (!L.APPS.includes(app)) app = 'home';
    if (app === cur) return;
    const prev = cur; cur = app;
    L.APPS.forEach(a => { const v = $('view-' + a); if (v) { v.hidden = a !== app; v.classList.toggle('enter', a === app && prev !== null); } });
    $('appTitle').textContent = TITLES[app];
    document.body.dataset.app = app;
    $('homeBtn').classList.toggle('here', app === 'home');
    // Ao sair do vídeo, pára-o (não deixa vídeo a tocar escondido).
    if (app !== 'youtube') window.CabineVideo.ytStop();
    if (app !== 'tv') window.CabineVideo.tvStop();
    if (app !== 'games') window.CabineGames.hide();
    const m = window[MODS[app]];
    if (m) {
      if (!inited[app] && m.init && app !== 'games' && app !== 'settings') { inited[app] = true; safe(TITLES[app], () => m.init()); }
      safe(TITLES[app], () => m.show());
    }
    if (app !== 'home' && app !== 'settings') U.store.write('lastApp', app);
    if (!fromHash) {
      const h = app === 'home' ? '#/' : '#/' + app;
      if (location.hash !== h) history.pushState(null, '', h);
    }
    const v = $('view-' + app); if (v && !fromHash) { const f = v.querySelector('h1,[autofocus]'); if (f) f.focus(); }
  }
  U.setRouter(a => show(a));
  window.addEventListener('popstate', () => show(L.parseRoute(location.hash, location.search), true));
  window.addEventListener('hashchange', () => show(L.parseRoute(location.hash, location.search), true));
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-go]'); if (b) show(b.dataset.go); });
  $('homeBtn').addEventListener('click', () => show('home'));
  $('settingsBtn').addEventListener('click', () => show('settings'));

  // Sem rede
  function net() { $('netPill').hidden = navigator.onLine !== false; }
  window.addEventListener('online', net); window.addEventListener('offline', net); net();

  safe('o leitor', () => U.bar.init());
  safe('a Rádio', () => window.CabineRadio.init());
  safe('os Podcasts', () => { window.CabinePodcasts.init(); inited.podcasts = true; });
  safe('o vídeo', () => window.CabineVideo.init());
  safe('os Jogos', () => window.CabineGames.init());
  safe('as Definições', () => window.CabineSettings.init());
  safe('o Início', () => { window.CabineHome.init(); inited.home = true; });

  let start = L.parseRoute(location.hash, location.search);
  if (!location.hash && !/[?&](app|tab)=/.test(location.search)) {
    const pref = U.store.read('set.start', 'home');
    start = pref === 'last' ? L.parseRoute('#/' + U.store.read('lastApp', 'home')) : L.parseRoute('#/' + pref);
  }
  show(start, true);
  if (location.hash !== (start === 'home' ? '' : '#/' + start) && start !== 'home') history.replaceState(null, '', '#/' + start);

  // Funciona sem rede para o essencial (só a "casca" da app; os streams nunca passam pela cache).
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname))) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }
})();
