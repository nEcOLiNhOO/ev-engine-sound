/* Cabine — listas fixas. Verificadas a 6 dez 2026 a partir de Portugal. Fontes no README. */
window.CabineData = {
  // Rádios portuguesas fixadas: só o ID da Radio Browser. O endereço do stream é sempre lido da API.
  radioPins: [
    { id: 'fd6b0dc7-1684-4677-8a63-0c28d988c4b0', label: 'Antena 1' },
    { id: '033bc3a2-10c6-4946-bccf-b738878863cb', label: 'Antena 2' },
    { id: 'f57789e6-f302-4d4f-b0e5-eae2d4e52cf6', label: 'Antena 3' },
    { id: 'dfe3ebed-08cd-447a-9a58-efb8eebab9f8', label: 'RFM' },
    { id: 'ac843a5b-f7ef-4b89-9491-590bdaf20b4c', label: 'Rádio Comercial' },
    { id: '0602f873-4a47-4536-9039-bbbdee1ecc1d', label: 'M80' },
    { id: '31691688-2a1a-4fea-b67c-ac94980c4c74', label: 'Renascença' },
    { id: 'cc461784-3150-4a34-81c5-2116fe024740', label: 'TSF' },
    { id: '68c6b8fb-5bdb-44ae-b72d-43e90ccd66cd', label: 'Observador' },
    { id: 'd1c00267-9915-4854-8f28-3e486f1c0591', label: 'Cidade FM' }
  ],
  radioGenres: [
    ['pop', 'Pop'], ['rock', 'Rock'], ['news', 'Notícias'], ['jazz', 'Jazz'], ['dance', 'Dance'],
    ['classical', 'Clássica'], ['fado', 'Fado'], ['80s', 'Anos 80'], ['hip hop', 'Hip hop'], ['chillout', 'Chill']
  ],
  radioCountries: [
    ['PT', 'Portugal'], ['ES', 'Espanha'], ['FR', 'França'], ['GB', 'Reino Unido'], ['BR', 'Brasil'],
    ['US', 'EUA'], ['IT', 'Itália'], ['DE', 'Alemanha'], ['CH', 'Suíça'], ['LU', 'Luxemburgo']
  ],

  // TV: hls = stream oficial em HLS; yt = direto oficial do canal no YouTube; site = abre o site oficial.
  // referrerPolicy: só nos HLS da RTP (a CDN recusa um Referer de outro sítio). playPage = ligação de recurso para o RTP Play.
  tv: [
    { id: 'rtp1', name: 'RTP1', group: 'Portugal', kind: 'site', url: 'https://www.rtp.pt/play/direto/rtp1', note: 'Abre no site da RTP' },
    { id: 'rtp2', name: 'RTP2', group: 'Portugal', kind: 'site', url: 'https://www.rtp.pt/play/direto/rtp2', note: 'Abre no site da RTP' },
    { id: 'rtpn', name: 'RTP Notícias', group: 'Portugal', kind: 'hls', url: 'https://streaming-live.rtp.pt/livetvhlsDVR/rtpnHDdvr.smil/playlist.m3u8?DVR', playPage: 'https://www.rtp.pt/play/direto/rtpnoticias', referrerPolicy: 'same-origin', note: 'Em direto' },
    { id: 'rtpm', name: 'RTP Memória', group: 'Portugal', kind: 'hls', url: 'https://streaming-live.rtp.pt/liverepeater/smil:rtpmem.smil/playlist.m3u8', playPage: 'https://www.rtp.pt/play/direto/rtpmemoria', referrerPolicy: 'same-origin', note: 'Em direto' },
    { id: 'artv', name: 'Canal Parlamento', group: 'Portugal', kind: 'hls', url: 'https://playout172.livextend.cloud/liveiframe/_definst_/liveartvabr/playlist.m3u8', note: 'Só quando há emissão' },
    { id: 'eupt', name: 'Euronews PT', group: 'Portugal', kind: 'yt', channel: 'UCUmEPYxmnyQDeRUcFkslmQw', note: 'Direto no YouTube' },
    { id: 'dwen', name: 'DW English', group: 'Internacional', kind: 'hls', url: 'https://dwamdstream102.akamaized.net/hls/live/2015525/dwstream102/index.m3u8' },
    { id: 'dwes', name: 'DW Español', group: 'Internacional', kind: 'hls', url: 'https://dwamdstream104.akamaized.net/hls/live/2015530/dwstream104/index.m3u8' },
    { id: 'aje', name: 'Al Jazeera English', group: 'Internacional', kind: 'hls', url: 'https://live-hls-apps-aje-fa.getaj.net/AJE/index.m3u8' },
    { id: 'f24en', name: 'France 24 English', group: 'Internacional', kind: 'yt', channel: 'UCQfwfsi5VrQ8yKZ-UWmAEFg', note: 'Direto no YouTube' },
    { id: 'f24fr', name: 'France 24 Français', group: 'Internacional', kind: 'yt', channel: 'UCCCPCZNChQdGa9EkATeye4g', note: 'Direto no YouTube' },
    { id: 'euen', name: 'Euronews English', group: 'Internacional', kind: 'yt', channel: 'UCSrZ3UV4jOidv8ppoVuvW9Q', note: 'Direto no YouTube' },
    { id: 'bbg', name: 'Bloomberg', group: 'Internacional', kind: 'yt', channel: 'UCIALMKvObZNtJ6AmdCLP7Lg', note: 'Direto no YouTube' },
    { id: 'sky', name: 'Sky News', group: 'Internacional', kind: 'yt', channel: 'UCoMdktPbSTixAyNGwb-UYkQ', note: 'Direto no YouTube' },
    { id: 'nasa', name: 'NASA', group: 'Internacional', kind: 'yt', channel: 'UCLA_DiR1FfKNvjuUpBHmylQ', note: 'Direto no YouTube' }
  ],

  // YouTube: filas com os vídeos mais recentes de canais públicos (playlist de carregamentos UU…).
  ytRows: [
    { title: 'Notícias', items: [
      { name: 'RTP Notícias', channel: 'UCIM-wfyv9hg2oEiA81mQc2A' },
      { name: 'Euronews PT', channel: 'UCUmEPYxmnyQDeRUcFkslmQw' },
      { name: 'TSF', channel: 'UCeqJQy08OpChI6otdLCS6BQ' },
      { name: 'Observador', channel: 'UCAsikJ9J8IQpIk3EpErwMCA' }
    ] },
    { title: 'Entretenimento', items: [
      { name: 'RTP', channel: 'UCWPpeeDOykyH5ducPITCDPw' },
      { name: 'Rádio Comercial', channel: 'UCAFtSyiazoL-f6ufljgJzzA' }
    ] },
    { title: 'Carros', items: [
      { name: 'Top Gear', channel: 'UCjOl2AUblVmg2rA_cRgZkFg' },
      { name: 'The Grand Tour', channel: 'UCZ1Sc5xjWpUnp_o_lUTkvgQ' },
      { name: 'carwow', channel: 'UCUhFaUpnq31m6TNX2VKVSVA' },
      { name: 'Tesla', channel: 'UC5WjFrtBdufl6CZojX3D8dQ' }
    ] }
  ]
};
