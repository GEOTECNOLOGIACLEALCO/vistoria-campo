'use strict';
// Partes usadas pelas duas telas (campo e escritório).

const CATALOGO = {
  'PLANTAS DANINHAS': { nome: 'Planta daninha', curto: 'Daninha', icone: 'broto', itens: ['Colonião', 'Grama-seda', 'Carrapicho', 'Capim-colchão', 'Braquiária', 'Mamona', 'Corda-de-viola', 'Tiririca', 'Mucuna', 'Amargoso', 'Caruru', 'Cloris', 'Planta Nativa'] },
  'PRAGAS': { nome: 'Praga', curto: 'Praga', icone: 'inseto', itens: ['Sphenophorus', 'Cigarrinha', 'Formigas', 'Cupins', 'Broca', 'Lagarta Elasmo', 'Migdolus'] },
  'DOENÇAS': { nome: 'Doença', curto: 'Doença', icone: 'virus', itens: ['Estria Vermelha', 'Murcha', 'Carvão', 'Ferrugem', 'Raquitismo', 'Podridão Vermelha', 'Escaldadura', 'Mosaico', 'Fusarium spp'] },
  // Mantém o nome usado hoje na base, para o Power BI continuar lendo.
  'ANALISE FAZENDA': { nome: 'Dano na área', curto: 'Dano', icone: 'alerta', itens: ['Erosao', 'Acumulo de vinhaça', 'Gado solto', 'Geada', 'Florescimento', 'Pisoteio fertirrigaçao', 'Pisoteio colheita', 'Equipamento fertirrigaçao', 'Árvore caída', 'Assoreamento', 'Falha de brotação'] },
};
// Como o item aparece na tela e na mensagem (na base fica como sempre foi).
const ROTULO = { 'Erosao': 'Erosão', 'Acumulo de vinhaça': 'Excesso de vinhaça', 'Pisoteio fertirrigaçao': 'Pisoteio da fertirrigação', 'Pisoteio colheita': 'Pisoteio da colheita', 'Equipamento fertirrigaçao': 'Equipamento de fertirrigação', 'Planta Nativa': 'Planta nativa' };
const rotulo = i => ROTULO[i] || i;
const COR_TALHAO = { fillColor: '#b9dd7a' }; // talhão sem destaque no mapa
const COR = { ALTO: '#dc2626', BAIXO: '#f59e0b', AUSENTE: '#2563eb', '': '#94a3b8' };
const NIVEIS = [['ALTO', 'Alto'], ['BAIXO', 'Baixo'], ['AUSENTE', 'Ausente']];
const NIVEIS_TODOS = [...NIVEIS, ['', 'Sem nível']];

// Desenhos dos ícones (24 x 24, só traço). Vão junto com o app para aparecer também sem internet.
const ICONES = {
  busca: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.3-4.3"/>',
  lista: '<rect x="5" y="4.5" width="14" height="16.5" rx="2.5"/><path d="M9.5 4.5V3h5v1.5M9 10.5h6M9 14h6M9 17.5h3.5"/>',
  alvo: '<circle cx="12" cy="12" r="6.5"/><path d="M12 2v3.5M12 18.5V22M2 12h3.5M18.5 12H22"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/>',
  drone: '<rect x="9" y="9.5" width="6" height="5" rx="1.5"/><path d="M9.3 10 6.8 7.8M14.7 10l2.5-2.2M9.3 14l-2.5 2.2M14.7 14l2.5 2.2"/><circle cx="5" cy="6" r="2.6"/><circle cx="19" cy="6" r="2.6"/><circle cx="5" cy="18" r="2.6"/><circle cx="19" cy="18" r="2.6"/>',
  camera: '<path d="M4.5 8H7l1.8-2.8h6.4L17 8h2.5A1.5 1.5 0 0 1 21 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-8A1.5 1.5 0 0 1 4.5 8z"/><circle cx="12" cy="13.2" r="3.4"/>',
  foto: '<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="8.5" cy="9.8" r="1.6"/><path d="m3.5 17 5-4.5 4 3.5 3.5-3 4.5 4"/>',
  certo: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  fechar: '<path d="M6 6l12 12M18 6 6 18"/>',
  voltar: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  seguir: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  descer: '<path d="m6 9.5 6 6 6-6"/>',
  lixo: '<path d="M4 7h16M9 7V4.5h6V7M6 7l1 13h10l1-13M10 11v5.5M14 11v5.5"/>',
  lapis: '<path d="m4 20 1-4L15.8 5.2a1.9 1.9 0 0 1 2.7 0l.3.3a1.9 1.9 0 0 1 0 2.7L8 19z"/>',
  conversa: '<path d="m4 20 1.3-3.9A8 8 0 1 1 8.2 19z"/><path d="M8.8 10.8h6.4M8.8 13.8h4"/>',
  repetir: '<path d="M4.5 10a8 8 0 0 1 13.8-3L20 9M20 4.5V9h-4.5M19.5 14a8 8 0 0 1-13.8 3L4 15M4 19.5V15h4.5"/>',
  relogio: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.3 2"/>',
  mapa: '<path d="m3.5 6 5.7-2 5.6 2 5.7-2v14l-5.7 2-5.6-2-5.7 2zM9.2 4v14M14.8 6v14"/>',
  painel: '<path d="M4 20h16M7 16.5V12M12 16.5v-10M17 16.5V9.5"/>',
  dividir: '<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><path d="M12 4.5v15"/>',
  documento: '<path d="M7 3h7l4.5 4.5V21H7a1.5 1.5 0 0 1-1.5-1.5v-15A1.5 1.5 0 0 1 7 3zM14 3v4.5h4.5M9 12.5h6M9 16h6"/>',
  baixar: '<path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14"/>',
  tocar: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
  pausar: '<path d="M8.5 5.5v13M15.5 5.5v13"/>',
  casa: '<path d="m4 11 8-6.5 8 6.5M6 9.8V20h12V9.8M10 20v-5.5h4V20"/>',
  area: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M9 9h6v6H9z"/>',
  calendario: '<rect x="4" y="5" width="16" height="15.5" rx="2.5"/><path d="M4 10h16M8 3v4M16 3v4"/>',
  todos: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  broto: '<path d="M12 21v-9.5M12 14.5c0-4.3-2.8-6.8-8-6.8 0 4.3 2.8 6.8 8 6.8zM12 11.5c0-4.3 2.8-7.2 8-7.5 0 4.8-3 7.5-8 7.5z"/>',
  inseto: '<path d="M8 10a4 4 0 0 1 8 0v5a4 4 0 0 1-8 0zM12 6v13M8 10.5H4M8 14.5H4M16 10.5h4M16 14.5h4M9.5 6.8 7.5 4M14.5 6.8l2-2.8"/>',
  virus: '<circle cx="12" cy="12" r="4.8"/><path d="M12 3v4.2M12 16.8V21M3 12h4.2M16.8 12H21M5.7 5.7l3 3M15.3 15.3l3 3M18.3 5.7l-3 3M8.7 15.3l-3 3"/>',
  alerta: '<path d="M10.7 4.7 3 18a1.5 1.5 0 0 0 1.3 2.3h15.4A1.5 1.5 0 0 0 21 18L13.3 4.7a1.5 1.5 0 0 0-2.6 0zM12 9.5v4.5M12 17v.2"/>',
};
const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONES[n]}</svg>`;
document.querySelectorAll('[data-ic]').forEach(e => { e.outerHTML = ic(e.dataset.ic); });

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v, d = 1) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const semAcento = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const ordemTalhao = (a, b) => a.n.localeCompare(b.n, 'pt-BR', { numeric: true });
const dataBr = iso => { const [d, h] = iso.split('T'); const [a, m, x] = d.split('-'); return `${x}/${m}/${a}` + (h && h !== '00:00' ? ` ${h}` : ''); };
const plural = (n, um, varios) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;
const agora = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

// ---------- aviso ----------
let tAviso;
function avisar(texto, botao, acao) {
  clearTimeout(tAviso);
  $('#aviso span').textContent = texto;
  const b = $('#aviso button');
  b.hidden = !botao; b.textContent = botao || '';
  b.onclick = () => { $('#aviso').hidden = true; acao(); };
  $('#aviso').hidden = false;
  tAviso = setTimeout(() => $('#aviso').hidden = true, 7000);
}
// Publicação nova: com nada aberto na tela, oferece trocar na hora.
if (navigator.serviceWorker?.controller) navigator.serviceWorker.addEventListener('controllerchange', () => {
  if (!document.querySelector('.folha:not([hidden])')) avisar('O app foi atualizado.', 'Abrir a versão nova', () => location.reload());
});

// ---------- talhões ----------
const talhoes = new Map();   // chave -> talhão
const fazendas = new Map();  // código -> {cod, nome, talhoes}

async function carregarTalhoes() {
  const base = await lerBase('talhoes.json').catch(() => null);
  if (!base) throw new Error('Não consegui abrir a base de talhões.');
  for (const [c, faz, nomeFaz, n, area, unidade, estagio, variedade, g] of base) {
    const t = { c, faz, nomeFaz, n, area, unidade, estagio, variedade, g, centro: null, caixa: null };
    if (g.length) {
      let s = 90, o = 180, no = -90, l = -180;
      for (const p of g) for (const [y, x] of p[0]) { s = Math.min(s, y); no = Math.max(no, y); o = Math.min(o, x); l = Math.max(l, x); }
      t.caixa = [[s, o], [no, l]];
      t.centro = [(s + no) / 2, (o + l) / 2];
    }
    talhoes.set(c, t);
    if (!fazendas.has(faz)) fazendas.set(faz, { cod: faz, nome: nomeFaz, talhoes: [] });
    fazendas.get(faz).talhoes.push(t);
  }
  for (const f of fazendas.values()) f.talhoes.sort(ordemTalhao);
}

function dentroDoAnel(lat, lng, anel) {
  let d = false;
  for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
    const [yi, xi] = anel[i], [yj, xj] = anel[j];
    if ((yi > lat) !== (yj > lat) && lng < (xj - xi) * (lat - yi) / (yj - yi) + xi) d = !d;
  }
  return d;
}

function metrosAteAnel(lat, lng, anel) {
  const ky = 111320, kx = ky * Math.cos(lat * Math.PI / 180);
  let m = Infinity;
  for (let i = 1; i < anel.length; i++) {
    const ax = (anel[i - 1][1] - lng) * kx, ay = (anel[i - 1][0] - lat) * ky;
    const dx = (anel[i][1] - lng) * kx - ax, dy = (anel[i][0] - lat) * ky - ay;
    const q = dx * dx + dy * dy, k = q ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / q)) : 0;
    m = Math.min(m, Math.hypot(ax + k * dx, ay + k * dy));
  }
  return m;
}

// Talhão que contém o ponto; no carreador, o mais perto até `limite` metros.
function talhaoEm(lat, lng, limite = 60) {
  const folga = limite / 100000;
  let melhor = null, dist = limite;
  for (const t of talhoes.values()) {
    if (!t.caixa || lat < t.caixa[0][0] - folga || lat > t.caixa[1][0] + folga || lng < t.caixa[0][1] - folga || lng > t.caixa[1][1] + folga) continue;
    for (const p of t.g) {
      if (dentroDoAnel(lat, lng, p[0]) && !p.slice(1).some(b => dentroDoAnel(lat, lng, b))) return t;
      const m = metrosAteAnel(lat, lng, p[0]);
      if (m < dist) { dist = m; melhor = t; }
    }
  }
  return melhor;
}

// ---------- armazenamento no aparelho ----------
let _db;
const db = () => _db ??= new Promise((ok, erro) => {
  const r = indexedDB.open('especialistas', 2);
  r.onupgradeneeded = () => { for (const l of ['oc', 'fotos', 'base']) if (!r.result.objectStoreNames.contains(l)) r.result.createObjectStore(l, { keyPath: 'id' }); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => erro(r.error);
});
async function dbLer(loja, id) {
  const l = (await db()).transaction(loja).objectStore(loja);
  const r = id === undefined ? l.getAll() : l.get(id);
  return new Promise((ok, erro) => { r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); });
}
const fimDe = tx => new Promise((ok, erro) => { tx.oncomplete = ok; tx.onerror = tx.onabort = () => erro(tx.error); });
async function dbGravar(loja, obj) { const tx = (await db()).transaction(loja, 'readwrite'); tx.objectStore(loja).put(obj); return fimDe(tx); }
async function dbLimpar(lojas) { const tx = (await db()).transaction(lojas, 'readwrite'); lojas.forEach(l => tx.objectStore(l).clear()); return fimDe(tx); }
// Lê e regrava na mesma transação, para não passar por cima de uma correção feita no meio.
async function dbMudar(loja, id, fn) {
  const tx = (await db()).transaction(loja, 'readwrite'), l = tx.objectStore(loja), r = l.get(id);
  r.onsuccess = () => { if (r.result) l.put(fn(r.result)); };
  return fimDe(tx);
}
// Grava a ocorrência e as fotos juntas: ou entra tudo, ou nada.
async function dbSalvar(oc, fotosNovas = [], fotosApagar = []) {
  const tx = (await db()).transaction(['oc', 'fotos'], 'readwrite');
  tx.objectStore('oc').put(oc);
  fotosNovas.forEach(f => tx.objectStore('fotos').put(f));
  fotosApagar.forEach(id => tx.objectStore('fotos').delete(id));
  return fimDe(tx);
}
async function dbApagar(oc) {
  const tx = (await db()).transaction(['oc', 'fotos'], 'readwrite');
  tx.objectStore('oc').delete(oc.id);
  oc.fotos.forEach(id => tx.objectStore('fotos').delete(id));
  return fimDe(tx);
}

// ---------- ocorrência ----------
// Um lançamento tem vários problemas (pontos), cada um com tipo, nível e talhões próprios.
// Lançamento sem pontos (histórico e versão antiga) vira um ponto por nível.
function pontosDe(oc) {
  if (oc.pontos?.length) return oc.pontos;
  const m = new Map();
  for (const t of oc.talhoes) {
    const nt = t.nt ?? oc.nt, nc = t.nc ?? oc.nc, k = nt + '|' + nc;
    if (!m.has(k)) m.set(k, { tipo: oc.tipo, itens: oc.itens, nt, nc, aerea: oc.aerea || '', det: '', talhoes: [] });
    m.get(k).talhoes.push(t.c);
  }
  return [...m.values()];
}
const pior = (...n) => ['ALTO', 'BAIXO', 'AUSENTE'].find(x => n.includes(x)) || '';
const unicos = l => [...new Set(l)];
const chavesDe = pontos => unicos(pontos.flatMap(p => p.talhoes));
const itensDe = pontos => unicos(pontos.flatMap(p => p.itens));
const talhoesDe = chaves => chaves.map(c => talhoes.get(c)).filter(Boolean);

function porFazenda(chaves) {
  const m = new Map();
  for (const t of talhoesDe(chaves)) { if (!m.has(t.faz)) m.set(t.faz, { cod: t.faz, nome: t.nomeFaz, ts: [] }); m.get(t.faz).ts.push(t); }
  for (const f of m.values()) f.ts.sort(ordemTalhao);
  return [...m.values()];
}
const areaDe = ts => ts.reduce((s, t) => s + t.area, 0);
const localDe = oc => oc.local || talhoesDe(chavesDe(pontosDe(oc))).find(t => t.centro)?.centro || null;

function textoPonto(p) {
  const nivel = p.tipo === 'PLANTAS DANINHAS'
    ? [p.nt && `talhão ${p.nt}`, p.nc && `carreador ${p.nc}`, p.aerea && (p.aerea === 'SIM' ? 'com porte para aérea' : 'sem porte para aérea')].filter(Boolean).join(', ')
    : p.nt && `intensidade ${p.nt}`;
  return p.itens.map(rotulo).join(', ') + (nivel ? ` (${nivel})` : '') + (p.det ? ` - ${p.det}` : '');
}
const textoTalhoes = ts => ts.map(t => 'T' + t.n).join(', ');

// No formato que os especialistas já usam no grupo: a fazenda e um problema por linha.
function mensagem(oc) {
  const pontos = pontosDe(oc), fs = porFazenda(chavesDe(pontos)), l = [];
  fs.forEach((f, i) => {
    if (i) l.push('');
    l.push(`*${f.nome}* - ${f.cod}`);
    if (oc.cana) l.push(oc.cana);
    l.push('');
    for (const p of pontos) {
      const ts = f.ts.filter(t => p.talhoes.includes(t.c));
      if (ts.length) l.push(`• *${textoTalhoes(ts)}:* ${textoPonto(p)}`);
    }
  });
  const obs = (oc.obs || '').split('\n').map(x => x.trim()).filter(Boolean);
  if (obs.length && fs.length > 1) l.push('');
  l.push(...obs.map(x => `• ${x}`));
  const p = localDe(oc);
  if (p) l.push('', `Local: https://maps.google.com/?q=${p[0].toFixed(6)},${p[1].toFixed(6)}`);
  l.push('', dataBr(oc.data) + (oc.quem ? ` - ${oc.quem}` : ''));
  return l.join('\n');
}

// A mensagem como aparece no WhatsApp, com o negrito.
const balao = oc => esc(mensagem(oc)).replace(/\*([^*\n]+)\*/g, '<strong>$1</strong>');

async function enviarWhatsApp(oc) {
  const texto = mensagem(oc);
  const fotos = (await Promise.all(oc.fotos.map(blobDaFoto))).filter(Boolean);
  const files = fotos.map((f, i) => new File([f], `foto-${i + 1}.jpg`, { type: 'image/jpeg' }));
  if (files.length && navigator.canShare?.({ files })) {
    // Alguns aparelhos descartam o texto quando há foto; fica copiado para colar.
    try { await navigator.clipboard.writeText(texto); } catch { /* sem permissão: segue só com o compartilhar */ }
    try { await navigator.share({ files, text: texto }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  window.open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank', 'noopener');
}

// Uma linha por talhão e item, com as mesmas colunas da base usada hoje no Power BI.
function csvPowerBI(ocs) {
  const cab = ['ID', 'Data', 'TipoOcorrencia', 'Fazenda', 'Descricao', 'Localizacao.1', 'Localizacao.2', 'Talhao', 'TipoItem', 'Nivel Infestacao Talhao', 'Nivel Infestacao Carreador', 'Observaçoes', 'Foto', 'Área com porte para aplicação aérea?', 'Chave', 'UNIDADE', 'Área Prod.', 'Especialista'];
  const cel = v => { let s = String(v ?? '').replace(/\r?\n/g, ' '); if (/^[=+@]/.test(s)) s = "'" + s; return /[;"]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const linhas = [cab];
  for (const oc of ocs) {
    const todos = pontosDe(oc);
    for (const p of oc.vis || todos) {
      const id = todos.length > 1 ? `${oc.id}-${(p.i ?? todos.indexOf(p)) + 1}` : oc.id; // na base, cada ID tem um tipo só
      const obs = [p.det, oc.obs].filter(Boolean).join('. ');
      for (const t of talhoesDe(p.talhoes)) for (const item of p.itens)
        linhas.push([id, dataBr(oc.data), p.tipo, t.faz, t.nomeFaz, t.centro?.[0], t.centro?.[1], t.n, item, p.nt, p.nc, obs, oc.fotos.length || '', p.aerea, t.c, t.unidade, String(t.area).replace('.', ','), oc.quem]);
    }
  }
  return '\ufeff' + linhas.map(l => l.map(cel).join(';')).join('\r\n');
}

// ---------- mapa ----------
const satelite = () => L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, maxNativeZoom: 17, attribution: 'Imagem: Esri' });
// `selo` devolve o que aparece junto do número do talhão, de perto.
function criarMapa(id, selo = () => '') {
  const mapa = L.map(id, { preferCanvas: true, renderer: L.canvas({ tolerance: 6, padding: 0.3 }), zoomControl: false, zoomSnap: 0.5 });
  satelite().addTo(mapa);
  mapa.attributionControl.setPrefix(false);
  const numeros = L.layerGroup().addTo(mapa);
  mapa.numerar = () => {
    numeros.clearLayers();
    if (mapa.getZoom() < 14) return;
    const b = mapa.getBounds();
    let n = 0;
    for (const t of talhoes.values()) if (t.centro && b.contains(t.centro) && n++ < 300)
      L.marker(t.centro, { interactive: false, keyboard: false, icon: L.divIcon({ className: 'num-talhao', html: esc(t.n) + selo(t.c), iconSize: [60, 20] }) }).addTo(numeros);
  };
  mapa.on('moveend', mapa.numerar);
  return mapa;
}
const limites = ts => { const c = ts.filter(t => t.caixa).flatMap(t => t.caixa); return c.length ? L.latLngBounds(c) : null; };
