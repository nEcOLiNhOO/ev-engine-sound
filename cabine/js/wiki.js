/* Cabine — Wikipédia em português (API pública com CORS). */
(function () {
  'use strict';
  const L = window.CabineLogic, U = window.CabineUI;
  const { el, store } = U;
  const $ = id => document.getElementById(id);
  const S = { started: false, size: store.read('wiki.size', 21), token: 0, title: '' };

  function setReading(on) { $('view-wiki').classList.toggle('reading', !!on); }
  function resultTile(r) {
    return el('button', { class: 'tile wtile', onclick: () => openArticle(r.title) }, [
      el('div', { class: 'tile-wrap' }, [el('div', { class: 't-name', text: r.title }), r.snippet ? el('div', { class: 't-sub wrap', text: r.snippet }) : null])
    ]);
  }
  function renderRecent() {
    const box = $('wikiResults'); box.textContent = '';
    const rec = store.list('wiki.recent');
    box.appendChild(el('h2', { class: 'rowtitle', text: 'Lidos recentemente' }));
    if (!rec.length) { box.appendChild(el('div', { class: 'empty', text: 'Ainda não leste nenhum artigo.' })); return; }
    rec.forEach(r => box.appendChild(resultTile({ title: r.title })));
  }
  async function search(q) {
    q = String(q || '').trim(); if (!q) { renderRecent(); return; }
    U.setStatus('wikiStatus', 'A procurar…');
    try {
      const r = L.parseWikiSearch(await U.fetchJson(L.wikiSearchUrl(q), 9000));
      U.setStatus('wikiStatus', r.length ? '' : 'Sem resultados.');
      const box = $('wikiResults'); box.textContent = '';
      r.forEach(x => box.appendChild(resultTile(x)));
      $('wikiResults').scrollTop = 0;
    } catch (e) { U.setStatus('wikiStatus', 'A pesquisa falhou. Verifica a rede.', true); }
  }
  async function openArticle(title, random) {
    const t = ++S.token;
    setReading(true);
    $('wikiTitle').textContent = random ? 'Ao calhas…' : title;
    const body = $('wikiBody'); body.textContent = ''; body.appendChild(el('div', { class: 'placeholder', text: 'A carregar…' }));
    try {
      const a = L.parseWikiArticle(await U.fetchJson(random ? L.wikiRandomUrl() : L.wikiArticleUrl(title), 10000));
      if (t !== S.token) return;
      if (!a || !a.blocks.length) { body.textContent = ''; body.appendChild(el('div', { class: 'placeholder', text: 'Não encontrei este artigo.' })); return; }
      S.title = a.title;
      $('wikiTitle').textContent = a.title;
      body.textContent = '';
      const art = el('div', { class: 'article' });
      art.appendChild(el('h2', { class: 'atitle', text: a.title }));
      if (a.image) { const img = el('img', { src: a.image, alt: '', class: 'aimg', referrerpolicy: 'no-referrer' }); img.addEventListener('error', () => img.remove()); art.appendChild(img); }
      a.blocks.forEach(b => art.appendChild(b.type === 'h' ? el(b.level <= 2 ? 'h3' : 'h4', { text: b.text }) : el('p', { text: b.text })));
      art.appendChild(el('p', { class: 'hint src', text: 'Texto da Wikipédia em português (CC BY-SA 4.0).' }));
      body.appendChild(art); body.scrollTop = 0;
      store.pushRecent('wiki.recent', { id: a.title, title: a.title }, 15);
      applySize();
    } catch (e) {
      if (t !== S.token) return;
      body.textContent = ''; body.appendChild(el('div', { class: 'placeholder', text: 'Não consegui abrir o artigo. Verifica a rede.' }));
    }
  }
  function applySize() { $('wikiBody').style.fontSize = S.size + 'px'; }
  function size(d) { S.size = Math.max(16, Math.min(32, S.size + d)); store.write('wiki.size', S.size); applySize(); }
  function init() {
    $('wikiForm').addEventListener('submit', e => { e.preventDefault(); $('wikiQuery').blur(); search($('wikiQuery').value); });
    $('wikiRandom').addEventListener('click', () => openArticle('', true));
    $('wikiRecentBtn').addEventListener('click', () => { $('wikiQuery').value = ''; U.setStatus('wikiStatus', ''); renderRecent(); setReading(false); });
    $('wikiBack').addEventListener('click', () => setReading(false));
    $('wikiSmaller').addEventListener('click', () => size(-2));
    $('wikiBigger').addEventListener('click', () => size(2));
    applySize();
  }
  function show() { if (!S.started) { S.started = true; renderRecent(); } }
  window.CabineWiki = { init, show, open: openArticle };
})();
