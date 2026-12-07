/* Cabine — Definições e ecrã inicial. */
(function () {
  'use strict';
  const L = window.CabineLogic, U = window.CabineUI;
  const { el, store } = U;
  const $ = id => document.getElementById(id);

  /* ---------- Definições ---------- */
  function toggleRow(label, hint, on, onChange) {
    const input = el('input', { type: 'checkbox' }); input.checked = !!on;
    input.addEventListener('change', () => onChange(input.checked));
    return el('label', { class: 'check setrow' }, [input, el('span', {}, [el('b', { text: label }), hint ? el('small', { text: hint }) : null])]);
  }
  function applyMotion() { document.body.classList.toggle('calm', !!store.read('set.calm', false)); }
  function renderSettings() {
    const b = $('settingsBody'); b.textContent = '';
    const R = window.CabineRadio;
    const startSel = el('div', { class: 'chips' });
    const cur = store.read('set.start', 'home');
    [['home', 'Início'], ['last', 'Última app aberta'], ['radio', 'Rádio'], ['podcasts', 'Podcasts'], ['weather', 'Meteorologia']].forEach(([v, l]) =>
      startSel.appendChild(el('button', { 'aria-pressed': String(v === cur), text: l, onclick: () => { store.write('set.start', v); renderSettings(); } })));
    b.append(
      el('h2', { class: 'rowtitle', text: 'Som' }),
      toggleRow('Só rádios seguras (https)', 'O browser do Tesla bloqueia rádios só com http; assim nem aparecem.', R ? R.state.httpsOnly : true, v => R && R.setHttpsOnly(v)),
      el('h2', { class: 'rowtitle', text: 'Ecrã' }),
      toggleRow('Menos animações', 'Desliga transições e efeitos.', store.read('set.calm', false), v => { store.write('set.calm', v); applyMotion(); }),
      el('div', { class: 'setblock' }, [el('b', { text: 'Ao abrir a Cabine, mostrar' }), startSel]),
      el('h2', { class: 'rowtitle', text: 'Dados' }),
      el('div', { class: 'setblock' }, [
        el('p', { class: 'hint', text: 'Favoritas, recentes, podcasts que segues, posições dos episódios, recordes e preferências ficam só neste browser. Nada é enviado para servidores da Cabine (não há servidores).' }),
        el('div', { class: 'row2' }, [
          el('button', { class: 'danger', text: 'Apagar os meus dados', onclick: clearData }),
          el('button', { text: 'Atualizar a app', onclick: updateApp })
        ])
      ]),
      el('h2', { class: 'rowtitle', text: 'Sobre' }),
      el('div', { class: 'setblock about' }, [
        el('p', { text: 'Cabine v2 · grátis, sem contas, sem publicidade.' }),
        el('p', { class: 'hint', text: 'Fontes: Radio Browser (rádios), iTunes Search da Apple (podcasts), Open-Meteo (tempo, CC BY 4.0), Wikipédia em português (CC BY-SA 4.0), RTP (TV), YouTube (vídeo incorporado).' }),
        el('p', { class: 'parkednote', text: 'O vídeo (YouTube e TV) é só para o carro parado. Quando o carro anda, o Tesla bloqueia o vídeo no browser, e a Cabine respeita isso. Rádio e podcasts podem tocar em andamento.' })
      ])
    );
  }
  async function clearData() {
    const ok = await U.confirmBox('Apagar os teus dados?', 'Isto apaga favoritas, recentes, podcasts seguidos, recordes e preferências guardados neste browser. Não dá para desfazer.', 'Apagar tudo');
    if (!ok) return;
    try { window.CabineRadio && window.CabineRadio.stop(); window.CabinePodcasts && window.CabinePodcasts.stop(); } catch (e) {}
    const n = store.clearAll();
    U.toast(n ? 'Dados apagados. A recarregar…' : 'Não havia dados guardados.', 'info');
    setTimeout(() => location.reload(), 900);
  }
  async function updateApp() {
    U.toast('A atualizar…', 'info');
    try {
      if (window.caches) { const ks = await caches.keys(); await Promise.all(ks.filter(k => k.indexOf('cabine') === 0).map(k => caches.delete(k))); }
      if (navigator.serviceWorker) { const rs = await navigator.serviceWorker.getRegistrations(); await Promise.all(rs.map(r => r.update().catch(() => {}))); }
    } catch (e) {}
    setTimeout(() => location.reload(), 400);
  }

  /* ---------- Ecrã inicial ---------- */
  function two(n) { return String(n).padStart(2, '0'); }
  function homeClock() {
    const d = new Date(), t = two(d.getHours()) + ':' + two(d.getMinutes());
    $('clock').textContent = t; $('homeClock').textContent = t;
    const ld = L.fmtLongDate(d); $('homeDate').textContent = ld.charAt(0).toUpperCase() + ld.slice(1);
  }
  function weatherWidget(d, place) {
    const btn = $('homeWeather');
    if (!d) { $('homeTemp').textContent = '--°'; $('homeWx').textContent = 'Tempo indisponível · toca para tentar'; return; }
    const c = d.current, t = d.days[0] || {};
    $('homeTemp').textContent = c.temp + '°';
    $('homeWx').textContent = place.name + ' · ' + c.label + (t.max != null ? ' · ' + t.max + '°/' + t.min + '°' : '');
    U.setUse(btn.querySelector('svg'), 'w-' + (c.icon === 'clear' ? 'sun' : c.icon));
  }
  function contCard(kind, title, sub, onclick, playing) {
    return el('button', { class: 'cont' + (playing ? ' on' : ''), onclick }, [
      el('span', { class: 'cic' }, [U.appIcon(kind === 'radio' ? 'radio' : 'podcasts')]),
      el('span', { class: 'ctx' }, [el('b', { text: title }), el('small', { text: sub })])
    ]);
  }
  let refreshT = 0;
  function refresh() { clearTimeout(refreshT); refreshT = setTimeout(renderHome, 60); }
  function renderHome() {
    const R = window.CabineRadio, P = window.CabinePodcasts;
    const box = $('homeContinue'); box.textContent = '';
    const rs = R && R.state, st = rs && rs.current;
    const lastRadio = st || store.list('radio.recent')[0];
    const ps = P && P.state, ep = (ps && ps.ep) || store.list('pod.recent')[0];
    box.appendChild(el('div', { class: 'rowtitle', text: 'Continuar' }));
    if (lastRadio) box.appendChild(contCard('radio', lastRadio.label || lastRadio.name, rs && rs.wantPlay && st ? 'A tocar · Rádio' : 'Rádio · toca para ouvir', () => { if (rs && rs.wantPlay && st && st.id === lastRadio.id) U.go('radio'); else R.play(lastRadio); }, rs && rs.wantPlay && st));
    if (ep) box.appendChild(contCard('podcast', ep.title, (ps && ps.wantPlay ? 'A tocar · ' : 'Podcast · ') + (ep.podcastName || ''), () => { if (ps && ps.wantPlay) U.go('podcasts'); else P.playEp(ep); }, ps && ps.wantPlay));
    if (!lastRadio && !ep) box.appendChild(el('div', { class: 'empty', text: 'O que ouvires aparece aqui para retomares com um toque.' }));
    const favs = store.list('radio.fav');
    const fr = $('homeFavs'); fr.textContent = '';
    if (favs.length) {
      fr.appendChild(el('div', { class: 'rowtitle', text: 'Rádios favoritas' }));
      const row = el('div', { class: 'chips favchips' });
      favs.slice(0, 12).forEach(f => row.appendChild(el('button', { class: st && st.id === f.id && rs.wantPlay ? 'on' : '', text: f.name, onclick: () => R.play(f) })));
      fr.appendChild(row);
    }
  }
  let wxHooked = false;
  function showHome() {
    renderHome();
    if (!wxHooked && window.CabineWeather) { wxHooked = true; window.CabineWeather.summary(weatherWidget); }
  }

  function init() {
    applyMotion(); homeClock(); setInterval(homeClock, 10000);
    $('homeWeather').addEventListener('click', () => U.go('weather'));
  }
  window.CabineHome = { init, show: showHome, refresh };
  window.CabineSettings = { show: renderSettings, init: applyMotion };
})();
