/* Cabine — Meteorologia (Open-Meteo, sem chave nem conta). */
(function () {
  'use strict';
  const L = window.CabineLogic, U = window.CabineUI, D2 = window.CabineData2;
  const { el, store } = U;
  const $ = id => document.getElementById(id);
  const TTL = 20 * 60 * 1000;
  const S = { started: false, place: store.read('wx.place', null) || D2.weatherDefault, data: null, loading: null, listeners: [] };

  function key(p) { return Number(p.lat).toFixed(2) + ',' + Number(p.lon).toFixed(2); }
  async function load(force) {
    const p = S.place, k = key(p);
    const c = store.read('wx.cache', null);
    if (!force && c && c.key === k && Date.now() - c.at < TTL) { S.data = c.data; S.at = c.at; return S.data; }
    if (S.loading && S.loading.k === k) return S.loading.p;
    const pr = U.fetchJson(L.forecastUrl(p.lat, p.lon), 10000).then(j => {
      const d = L.parseForecast(j);
      S.data = d; S.at = Date.now();
      store.write('wx.cache', { key: k, at: S.at, data: d });
      return d;
    }).catch(e => {
      if (c && c.key === k) { S.data = c.data; S.at = c.at; return S.data; } // dados antigos são melhores que nada
      throw e;
    }).finally(() => { S.loading = null; });
    S.loading = { k, p: pr };
    return pr;
  }
  function notify() { S.listeners.forEach(f => { try { f(S.data, S.place); } catch (e) {} }); }
  // Para o ecrã inicial.
  function summary(cb) { S.listeners.push(cb); load(false).then(notify).catch(() => cb(null, S.place)); }

  function setPlace(p, quiet) {
    S.place = { id: p.id, name: p.name, region: p.region || '', lat: p.lat, lon: p.lon };
    store.write('wx.place', S.place);
    refresh(true, quiet);
  }
  async function refresh(force, quiet) {
    $('wxName').textContent = S.place.name;
    if (!quiet) U.setStatus('wxStatus', 'A carregar…');
    try {
      await load(force);
      U.setStatus('wxStatus', '');
      render(); notify();
    } catch (e) {
      U.setStatus('wxStatus', 'Não consegui obter a previsão. Verifica a rede.', true);
    }
  }
  function fact(label, val) { return el('div', { class: 'fact' }, [el('span', { text: label }), el('b', { text: val })]); }
  function render() {
    const d = S.data; if (!d) return;
    const c = d.current, today = d.days[0] || {};
    $('wxName').textContent = S.place.name;
    const mins = Math.round((Date.now() - S.at) / 60000);
    $('wxUpdated').textContent = (S.place.region ? S.place.region + ' · ' : '') + (mins < 1 ? 'atualizado agora' : 'há ' + mins + ' min');
    const cur = $('wxCur'); cur.textContent = '';
    cur.append(
      el('div', { class: 'wxbig' }, [U.wIcon(c.icon, 'wxic xl'), el('div', {}, [el('div', { class: 'temp', text: c.temp + '°' }), el('div', { class: 'wxlabel', text: c.label })])]),
      el('div', { class: 'facts' }, [
        fact('Sensação', c.feels + '°'),
        fact('Máx / mín', (today.max != null ? today.max + '° / ' + today.min + '°' : '—')),
        fact('Vento', c.wind + ' km/h ' + c.windDir),
        fact('Humidade', c.humidity + '%'),
        fact('Chuva hoje', (today.rain || 0) + '%'),
        fact('Nascer / pôr', (today.sunrise || '—') + ' / ' + (today.sunset || '—'))
      ])
    );
    const f = $('wxFuture'); f.textContent = '';
    f.appendChild(el('h2', { class: 'rowtitle', text: 'Próximas horas' }));
    const strip = el('div', { class: 'hours' });
    d.hours.forEach(h => strip.appendChild(el('div', { class: 'hour' }, [el('span', { text: h.hour }), U.wIcon(h.icon, 'wxic'), el('b', { text: h.temp + '°' }), el('small', { class: h.rain >= 30 ? 'wet' : '', text: h.rain ? h.rain + '%' : ' ' })])));
    f.appendChild(strip);
    f.appendChild(el('h2', { class: 'rowtitle', text: '7 dias' }));
    const all = d.days.map(x => [x.min, x.max]).flat(); const lo = Math.min.apply(null, all), hi = Math.max.apply(null, all), span = Math.max(1, hi - lo);
    d.days.forEach(x => f.appendChild(el('div', { class: 'day', title: x.label }, [
      el('span', { class: 'dname', text: x.name }), U.wIcon(x.icon, 'wxic'),
      el('small', { class: 'drain' + (x.rain >= 30 ? ' wet' : ''), text: x.rain ? x.rain + '%' : '' }),
      el('span', { class: 'dmin', text: x.min + '°' }),
      el('span', { class: 'dbar' }, [el('i', { style: 'left:' + Math.round((x.min - lo) / span * 100) + '%;right:' + Math.round((hi - x.max) / span * 100) + '%' })]),
      el('b', { class: 'dmax', text: x.max + '°' })
    ])));
    f.appendChild(el('p', { class: 'hint src', text: 'Dados: Open-Meteo.com (CC BY 4.0)' }));
  }
  function renderPlaces(list) {
    const box = $('wxPlaces'); box.textContent = '';
    (list || D2.weatherQuick).forEach(p => box.appendChild(el('button', { text: list ? p.label : p.name, onclick: () => { setPlace(p); renderPlaces(); $('wxQuery').value = ''; } })));
  }
  async function searchPlace(q) {
    q = String(q || '').trim(); if (!q) return;
    U.setStatus('wxStatus', 'A procurar…');
    try {
      const r = L.parseGeocode(await U.fetchJson(L.geocodeUrl(q), 8000));
      if (!r.length) { U.setStatus('wxStatus', 'Não encontrei essa localidade.', true); return; }
      if (r.length === 1) { setPlace(r[0]); return; }
      U.setStatus('wxStatus', 'Escolhe a localidade:');
      renderPlaces(r);
    } catch (e) { U.setStatus('wxStatus', 'A pesquisa falhou. Verifica a rede.', true); }
  }
  function locate() {
    if (!navigator.geolocation) { U.setStatus('wxStatus', 'Este browser não dá a localização. Procura a localidade.', true); return; }
    U.setStatus('wxStatus', 'A obter a localização…');
    navigator.geolocation.getCurrentPosition(pos => {
      const p = { id: 'gps', name: 'Aqui', region: 'localização atual', lat: pos.coords.latitude, lon: pos.coords.longitude };
      setPlace(p);
      // Nome aproximado: localidade mais perto não existe na API grátis sem chave; fica «Aqui».
    }, err => {
      U.setStatus('wxStatus', err && err.code === 1 ? 'Sem permissão para a localização. Procura a localidade.' : 'Não consegui a localização. Procura a localidade.', true);
    }, { timeout: 10000, maximumAge: 10 * 60 * 1000 });
  }
  function init() {
    $('wxForm').addEventListener('submit', e => { e.preventDefault(); $('wxQuery').blur(); searchPlace($('wxQuery').value); });
    $('wxLocate').addEventListener('click', locate);
  }
  function show() {
    if (!S.started) { S.started = true; renderPlaces(); }
    refresh(false);
  }
  window.CabineWeather = { init, show, summary, state: S };
})();
