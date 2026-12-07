/* Cabine — arranque e separadores. */
(function () {
  'use strict';
  const U = window.CabineUI;
  const tabs = ['radio', 'youtube', 'tv', 'games'];
  function show(tab) {
    if (!tabs.includes(tab)) tab = 'radio';
    tabs.forEach(t => { document.getElementById('view-' + t).hidden = t !== tab; });
    document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
    // Ao sair do vídeo, pára-o (não deixa vídeo a tocar escondido).
    if (tab !== 'youtube') window.CabineVideo.ytStop();
    if (tab !== 'tv') window.CabineVideo.tvStop();
    if (tab === 'games') window.CabineGames.show(); else window.CabineGames.hide();
    U.store.write('tab', tab);
  }
  function clock() {
    const d = new Date();
    document.getElementById('clock').textContent = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function safe(name, fn) { try { fn(); } catch (e) { console.warn(name, e); U.toast('Houve um problema ao abrir ' + name + '. O resto continua a funcionar.'); } }
  document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => show(b.dataset.tab)));
  safe('a Rádio', () => window.CabineRadio.init());
  safe('o vídeo', () => window.CabineVideo.init());
  safe('os Jogos', () => window.CabineGames.init());
  clock(); setInterval(clock, 15000);
  const params = new URLSearchParams(location.search);
  show(params.get('tab') || U.store.read('tab', 'radio'));
})();
