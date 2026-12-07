# Cabine v1

Entretenimento grátis para o browser do Tesla (Model 3, ecrã ~1180×800): **Rádio**, **YouTube**, **TV em direto** e **Jogos**.
Site estático: `index.html` + `css/` + `js/`, sem passo de compilação, sem servidor, sem contas e sem chaves de API.
Inspirado no teslaplay.net, mas só com fontes oficiais e gratuitas.

## Ficheiros

| Ficheiro | Para quê |
|---|---|
| `index.html` | Página única, interface em português de Portugal |
| `css/app.css` | Tema escuro, botões grandes (≥ 64 px), mesmo estilo do Impulso |
| `js/core.js` | Lógica pura testável (rádio, favoritos, links YouTube, 2048, 4 em Linha, Memória, Cobra) |
| `js/data.js` | Listas fixas: rádios fixadas (só IDs), canais de TV, filas do YouTube |
| `js/ui.js` | Utilitários (armazenamento, avisos, carregamento do hls.js) |
| `js/radio.js` | Rádio online (Radio Browser API) |
| `js/video.js` | YouTube e TV em direto |
| `js/games.js` | Jogos |
| `js/app.js` | Separadores e arranque |
| `vendor/hls.min.js` | Cópia local do hls.js 1.7.4 (Apache-2.0), usada se a CDN falhar |
| `test.cjs` + `fixtures/` | Testes: `node test.cjs` (código de saída 0 = tudo bem) |

Para testar no computador: `python3 -m http.server` na pasta e abrir `http://localhost:8000`.
O YouTube recusa tocar quando a página é aberta como ficheiro (`file://`): é preciso servi-la por http(s).
Abrir diretamente num separador: `index.html?tab=radio|youtube|tv|games`.

## Rádio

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

## Jogos

2048 (deslizar ou setas), 4 em Linha (2 jogadores), Memória (9 pares), Cobra (setas no ecrã ou deslizar). Escritos de raiz, sem ROMs nem emuladores. Recordes guardados no localStorage.

## Regras do carro

- Vídeo (YouTube e TV) marcado "Vídeo só com o carro parado". Não há truques para contornar o bloqueio de vídeo do Tesla em andamento.
- Só um som de cada vez: começar um vídeo pausa a rádio; sair do separador de vídeo pára o vídeo.
- O som só começa depois de um toque (regra dos browsers).
- Se um módulo falhar (rede, API), os outros continuam e aparece um aviso em português.
