# Cabine v2

Entretenimento e utilidades grátis para o browser do Tesla (Model 3, ecrã ~1180×800), também em telemóvel e tablet ao alto.
Tudo corre dentro do site: **Rádio**, **Podcasts**, **YouTube**, **TV em direto**, **Meteorologia**, **Wikipédia**, **Jogos** (8) e **Ferramentas** (calculadora, conversor, cronómetro, temporizador, quadro).
Site estático: `index.html` + `css/` + `js/`, sem passo de compilação, sem servidor, sem contas e sem chaves de API.

## O que há de novo na v2

- **Ecrã inicial** com relógio, tempo de agora, «Continuar» (última rádio e último episódio, com um toque) e rádios favoritas; grelha de 9 apps com ícones próprios (SVG, sem emojis).
- **Mini-leitor fixo** em baixo em todas as apps: mostra o que está a tocar (rádio ou podcast), tocar/pausa, anterior/seguinte (na rádio) ou −15 s/+30 s (no podcast), estrela e volume. Tocar no título abre a app. Teclas multimédia e volante (Media Session) também funcionam onde o browser as passa.
- **Navegação por endereço**: `#/radio`, `#/podcasts`, `#/tempo`, `#/wiki`, `#/jogos`, `#/ferramentas`, `#/definicoes`… O botão «voltar» do browser funciona. O antigo `?tab=` continua a abrir a app certa.
- **Definições**: só rádios https, menos animações, que app abre primeiro, apagar os dados (com confirmação) e «Atualizar a app».
- **Funciona sem rede** para o essencial (service worker): a «casca» da app abre e os jogos e ferramentas funcionam; rádios, podcasts, TV e APIs precisam de rede e nunca passam pela cache.
- Transições suaves, foco visível, botões ≥ 56–64 px, respeita «reduzir movimento» do sistema.

## Ficheiros

| Ficheiro | Para quê |
|---|---|
| `index.html` | Página única: início, 9 apps, mini-leitor, ícones SVG |
| `css/app.css` | Tema escuro do Impulso, 1180×800 e telemóvel/tablet ao alto |
| `js/core.js` | Lógica pura da v1 (rádio, favoritos, YouTube, 2048, 4 em Linha, Memória, Cobra) |
| `js/logic.js` | Lógica pura da v2 (rotas, tempo, podcasts, Wikipédia, calculadora, conversor, Galo, Forca, Quiz, Sudoku) |
| `js/data.js` | Rádios fixadas (só IDs), canais de TV, filas do YouTube |
| `js/data2.js` | Sugestões de podcasts, localidades, palavras da Forca (105) e perguntas do Quiz (87), escritas à mão |
| `js/ui.js` | Utilitários: armazenamento, avisos, hls.js, um som de cada vez, mini-leitor, volume, confirmação |
| `js/radio.js` · `js/podcasts.js` · `js/video.js` | Rádio · Podcasts · YouTube e TV |
| `js/weather.js` · `js/wiki.js` | Meteorologia · Wikipédia |
| `js/games.js` · `js/games2.js` | Jogos v1 · Galo, Forca, Quiz e Sudoku |
| `js/tools.js` | Ferramentas |
| `js/settings.js` | Definições e ecrã inicial |
| `js/app.js` | Navegação, arranque e registo do service worker |
| `sw.js` · `manifest.webmanifest` · `icon.svg` | Funcionar sem rede, instalar como app, ícone |
| `vendor/hls.min.js` | Cópia local do hls.js 1.7.4 (Apache-2.0), usada se a CDN falhar |
| `test.cjs` + `fixtures/` | Testes: `node test.cjs` (código de saída 0 = tudo bem). As fixtures são respostas reais das APIs (7 dez 2026) |

Para testar no computador: `python3 -m http.server` na pasta e abrir `http://localhost:8000`.
O YouTube recusa tocar quando a página é aberta como ficheiro (`file://`): é preciso servi-la por http(s).

## Rádio

- Pode tocar em andamento. Favoritas, recentes e anterior/seguinte (entre favoritas) no mini-leitor.

- Diretório: [Radio Browser](https://www.radio-browser.info/) (grátis, aberto). Usa `all.api.radio-browser.info/json/servers` para a lista de espelhos e tenta `de1`, `de2` e `all` por ordem, com 10 s de limite cada.
- Separadores: Portugal (fixadas + mais votadas, `countrycode=PT`), Favoritas, Recentes, Pesquisar (nome, país ou género).
- As rádios fixadas guardam só o ID da Radio Browser; o endereço do stream é sempre lido da API. A última lista boa fica guardada para quando a API falha.
- Por omissão mostra só streams **https** (o browser bloqueia http numa página https). Desligando o filtro, as http aparecem com a etiqueta HTTP; ao tocar tenta a versão https e, se não existir, avisa.
- Streams HLS (`.m3u8`) tocam com o hls.js.
- Não mostra logótipos das rádios: nos testes, carregar o logótipo de `cdn-images.rtp.pt` fazia o Chrome bloquear (ORB) os streams de `radiocast.rtp.pt` a seguir.

Rádios fixadas (verificadas a 6 dez 2026 a partir de Portugal, todas https e a emitir):

| Rádio | ID Radio Browser | Stream devolvido pela API |
|---|---|---|
| Antena 1 | fd6b0dc7-1684-4677-8a63-0c28d988c4b0 | https://radiocast.rtp.pt/antena180a.mp3 |
| Antena 2 | 033bc3a2-10c6-4946-bccf-b738878863cb | https://radiocast.rtp.pt/antena280a.mp3 |
| Antena 3 | f57789e6-f302-4d4f-b0e5-eae2d4e52cf6 | https://radiocast.rtp.pt/antena380a.mp3 |
| RFM | dfe3ebed-08cd-447a-9a58-efb8eebab9f8 | https://playerservices.streamtheworld.com/api/livestream-redirect/RFMAAC_SC |
| Rádio Comercial | ac843a5b-f7ef-4b89-9491-590bdaf20b4c | https://stream-icy.bauermedia.pt/comercial.mp3 |
| M80 | 0602f873-4a47-4536-9039-bbbdee1ecc1d | https://stream-icy.bauermedia.pt/m80.aac |
| Renascença | 31691688-2a1a-4fea-b67c-ac94980c4c74 | https://22593.live.streamtheworld.com/RADIO_RENASCENCAAAC.aac |
| TSF | cc461784-3150-4a34-81c5-2116fe024740 | https://directo.tsf.pt/tsfdirecto.mp3 |
| Observador | 68c6b8fb-5bdb-44ae-b72d-43e90ccd66cd | https://playerservices.streamtheworld.com/api/livestream-redirect/OBSERVADORAAC.aac |
| Cidade FM | d1c00267-9915-4854-8f28-3e486f1c0591 | https://stream-icy.bauermedia.pt/cidade.mp3 |

## YouTube

- Só o leitor oficial embebido (`www.youtube-nocookie.com/embed/…`). Sem chave de API, sem scraping, sem proxy.
- Colar um link (youtube.com/watch, youtu.be, shorts, live, playlist) ou um ID.
- Filas com os vídeos mais recentes de canais públicos, pela playlist de carregamentos (`list=UU…`, o ID do canal com `UC` trocado por `UU`). Verificado no Chrome sem bloqueio (Euronews PT carregou a lista).
- Guardados: o vídeo ou canal atual fica nos favoritos (localStorage). O título vem do oEmbed público do YouTube.

| Fila | Canal | ID |
|---|---|---|
| Notícias | RTP Notícias | UCIM-wfyv9hg2oEiA81mQc2A |
| Notícias | Euronews em Português | UCUmEPYxmnyQDeRUcFkslmQw |
| Notícias | TSF Rádio Notícias | UCeqJQy08OpChI6otdLCS6BQ |
| Notícias | Observador | UCAsikJ9J8IQpIk3EpErwMCA |
| Entretenimento | RTP | UCWPpeeDOykyH5ducPITCDPw |
| Entretenimento | Rádio Comercial | UCAFtSyiazoL-f6ufljgJzzA |
| Carros | Top Gear | UCjOl2AUblVmg2rA_cRgZkFg |
| Carros | The Grand Tour | UCZ1Sc5xjWpUnp_o_lUTkvgQ |
| Carros | carwow | UCUhFaUpnq31m6TNX2VKVSVA |
| Carros | Tesla | UC5WjFrtBdufl6CZojX3D8dQ |

## TV em direto: fontes

Só emissões oficiais, gratuitas e públicas. Verificado a 6–7 dez 2026 a partir de Portugal: HLS com `curl` (HTTP 200, `#EXTM3U`, variante e segmento a descarregar, cabeçalho CORS) e a tocar no Chrome sem cabeça; YouTube com a página `/live` do canal a mostrar um direto ativo e o oEmbed a responder 200 (incorporação permitida).

| Canal | Tipo | Fonte |
|---|---|---|
| RTP1 | Site oficial (abre noutro separador) | https://www.rtp.pt/play/direto/rtp1 |
| RTP2 | Site oficial (abre noutro separador) | https://www.rtp.pt/play/direto/rtp2 |
| RTP Notícias | HLS oficial, dentro da Cabine | https://streaming-live.rtp.pt/livetvhlsDVR/rtpnHDdvr.smil/playlist.m3u8?DVR (página: https://www.rtp.pt/play/direto/rtpnoticias) |
| RTP Memória | HLS oficial, dentro da Cabine | https://streaming-live.rtp.pt/liverepeater/smil:rtpmem.smil/playlist.m3u8 (página: https://www.rtp.pt/play/direto/rtpmemoria) |
| Canal Parlamento (ARTV) | HLS (não é 24 h) | https://playout172.livextend.cloud/liveiframe/_definst_/liveartvabr/playlist.m3u8 (CDN livextend, a mesma que o canal.parlamento.pt usa) |
| Euronews em Português | YouTube direto | canal UCUmEPYxmnyQDeRUcFkslmQw |
| DW English | HLS | https://dwamdstream102.akamaized.net/hls/live/2015525/dwstream102/index.m3u8 |
| DW Español | HLS | https://dwamdstream104.akamaized.net/hls/live/2015530/dwstream104/index.m3u8 |
| Al Jazeera English | HLS | https://live-hls-apps-aje-fa.getaj.net/AJE/index.m3u8 |
| France 24 English | YouTube direto | canal UCQfwfsi5VrQ8yKZ-UWmAEFg |
| France 24 Français | YouTube direto | canal UCCCPCZNChQdGa9EkATeye4g |
| Euronews English | YouTube direto | canal UCSrZ3UV4jOidv8ppoVuvW9Q |
| Bloomberg Television | YouTube direto | canal UCIALMKvObZNtJ6AmdCLP7Lg |
| Sky News | YouTube direto | canal UCoMdktPbSTixAyNGwb-UYkQ |
| NASA | YouTube direto (vista da ISS) | canal UCLA_DiR1FfKNvjuUpBHmylQ |

YouTube direto usa `youtube-nocookie.com/embed/live_stream?channel=<ID>`: toca o direto que o canal tiver nesse momento.

RTP Notícias e RTP Memória tocam dentro da app com o hls.js. A CDN da RTP (`streaming-live.rtp.pt`) recusa pedidos com um `Referer` de outro sítio (dá 204); por isso, só nesses pedidos, o hls.js usa `referrerPolicy: 'same-origin'` (via `fetchSetup`; o XHR não deixa mudar o Referer). Não se altera a política de referrer do documento, para o YouTube continuar a funcionar. Se o canal falhar, o mosaico e o ecrã de erro têm a ligação «Abrir no RTP Play». O iframe do site rtp.pt não é usado: o RTP Play não permite ser incorporado noutro domínio.


Postos de parte:

| Canal | Porquê |
|---|---|
| RTP1 e RTP2 em HLS | Os streams atuais do RTP Play destes dois canais estão protegidos com DRM (FairPlay / Widevine). Ficam como ligação para o site da RTP. |
| SIC Notícias, CNN Portugal | Sem direto grátis oficial (o canal da CNN Portugal no YouTube não tem direto). |
| France 24 em HLS | A lista oficial aponta para variantes em `http://`, bloqueadas numa página https. Ficou o direto oficial no YouTube. |
| NASA TV em HLS | O endereço antigo (`ntv1.akamaized.net`) dá 404 nas variantes; a NASA TV acabou. Ficou o direto da NASA no YouTube. |
| DW Deutsch | A variante do HLS dá 404. |
| Euronews PT em HLS | O endereço conhecido dá 404. |
| Listas IPTV (iptv-org e semelhantes) | Não usadas: fontes não confirmadas e canais pagos. |

## Podcasts

- Pesquisa: [iTunes Search API](https://performance-partners.apple.com/search-api) (`itunes.apple.com/search?media=podcast&country=PT`), grátis, sem chave, com CORS. Episódios: `lookup?id=…&entity=podcastEpisode` (até 60, mais recentes primeiro).
- O áudio vem diretamente do servidor de cada podcast (Omny, Megaphone, Spreaker…). Endereços `http://` passam a `https://`; se o servidor não tiver https, o episódio aparece com a etiqueta HTTP e avisa que o browser o bloqueia.
- Seguir podcasts, «Continuar a ouvir», posição guardada por episódio (retoma se ouviste mais de 15 s e faltam mais de 30 s), velocidade 0,75–2×, −15 s/+30 s, barra de posição.
- Sugestões em botões (Expresso, Observador, Renascença, TSF…). O top de podcasts da Apple (`rss.marketingtools.apple.com`) dava erro 504 e não é usado.
- Pode tocar em andamento.

## Meteorologia

- [Open-Meteo](https://open-meteo.com/) (grátis, sem chave, CC BY 4.0): agora (temperatura, sensação, vento, humidade), 24 horas e 7 dias, nascer e pôr do sol. Descrições WMO traduzidas para pt-PT; ícones próprios para dia e noite.
- Localização: botão «Aqui» (pede autorização ao browser) ou pesquisa de localidade (`geocoding-api.open-meteo.com`, `language=pt`) e atalhos (Lisboa, Porto, Coimbra, Faro, Braga, Funchal). Por omissão: Lisboa.
- Guarda a última previsão 20 min; sem rede mostra a última que tiver.

## Wikipédia

- Wikipédia em português (`pt.wikipedia.org/w/api.php`, `origin=*`): pesquisa, «Ao calhas» e «Lidos» (últimos 15).
- Leitor com o texto do artigo (sem referências, ligações externas, bibliografia e afins), imagem principal e letra A−/A+.

## Ferramentas

- **Calculadora**: + − × ÷ ^ %, parênteses, vírgula decimal, histórico. Sem `eval` (analisador próprio).
- **Conversor**: consumo elétrico (kWh/100 km, Wh/km, km/kWh, mi/kWh), velocidade, comprimento, temperatura, pressão dos pneus (bar, psi, kPa), peso e volume; mostra todas as unidades de uma vez.
- **Cronómetro** com voltas e **Temporizador** com atalhos (1–45 min) e três apitos curtos no fim (Web Audio). Continuam a contar se mudares de app.
- **Quadro** para desenhar com o dedo (6 cores, 3 espessuras, borracha).

## Jogos

8 jogos escritos de raiz, sem ROMs nem emuladores; recordes no localStorage:
2048 (deslizar ou setas), 4 em Linha (2 jogadores), **Jogo do Galo** (contra a Cabine fácil/difícil ou 2 jogadores; a difícil nunca perde), **Forca** (6 categorias pt-PT, teclado no ecrã, acentos contam como a letra simples), **Quiz** (87 perguntas pt-PT em 7 categorias, 10 por ronda, respostas baralhadas), **Sudoku** (fácil/médio/difícil, sempre com solução única, ajuda, conflitos a vermelho, jogo guardado), Memória (9 pares) e Cobra.

## Regras do carro

- Vídeo (YouTube e TV) marcado «Vídeo só com o carro parado». Não há truques para contornar o bloqueio de vídeo do Tesla em andamento.
- Rádio e podcasts podem tocar em andamento.
- Só um som de cada vez: um podcast pausa a rádio e vice-versa; começar um vídeo pausa os dois; sair da app de vídeo pára o vídeo.
- O som só começa depois de um toque (regra dos browsers).
- Se um módulo falhar (rede, API), os outros continuam e aparece um aviso em português.

## O que pode não funcionar no browser do Tesla

- **Localização («Aqui»)**: depende de o browser do carro dar a localização; se não der, usa a pesquisa de localidade.
- **Funcionar sem rede**: precisa de service workers; se o browser não os suportar, a app funciona na mesma, só não abre sem rede.
- **Podcasts só em http**: bloqueados (aparecem com a etiqueta HTTP).
- **Apito do temporizador**: precisa de Web Audio e de um toque prévio na página (já acontece ao carregar em «Começar»).
- **Teclas do volante**: dependem de o browser passar os comandos multimédia (Media Session) à página.
- **Instalar como app**: o browser do Tesla não instala PWAs; no telemóvel dá para «Adicionar ao ecrã principal».

