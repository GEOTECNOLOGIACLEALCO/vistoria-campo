'use strict';
// Partes usadas pelas duas telas (campo e escritório).

const CATALOGO = {
  'PLANTAS DANINHAS': { nome: 'Planta daninha', itens: ['Colonião', 'Grama-seda', 'Carrapicho', 'Capim-colchão', 'Braquiária', 'Mamona', 'Corda-de-viola', 'Tiririca', 'Mucuna', 'Amargoso', 'Caruru', 'Cloris', 'Planta Nativa'] },
  'PRAGAS': { nome: 'Praga', itens: ['Sphenophorus', 'Cigarrinha', 'Formigas', 'Cupins', 'Broca', 'Lagarta Elasmo', 'Migdolus'] },
  'DOENÇAS': { nome: 'Doença', itens: ['Estria Vermelha', 'Murcha', 'Carvão', 'Ferrugem', 'Raquitismo', 'Podridão Vermelha', 'Escaldadura', 'Mosaico', 'Fusarium spp'] },
  // Mantém o nome usado hoje na base, para o Power BI continuar lendo.
  'ANALISE FAZENDA': { nome: 'Dano na área', itens: ['Erosao', 'Acumulo de vinhaça', 'Gado solto', 'Geada', 'Florescimento', 'Pisoteio fertirrigaçao', 'Pisoteio colheita', 'Equipamento fertirrigaçao', 'Árvore caída', 'Assoreamento', 'Falha de brotação'] },
};
// Como o item aparece na tela e na mensagem (na base fica como sempre foi).
const ROTULO = { 'Erosao': 'Erosão', 'Acumulo de vinhaça': 'Excesso de vinhaça', 'Pisoteio fertirrigaçao': 'Pisoteio da fertirrigação', 'Pisoteio colheita': 'Pisoteio da colheita', 'Equipamento fertirrigaçao': 'Equipamento de fertirrigação', 'Planta Nativa': 'Planta nativa' };
const rotulo = i => ROTULO[i] || i;
const COR_TALHAO = { fillColor: '#b9dd7a' }; // talhão sem destaque no mapa
const COR = { ALTO: '#c8102e', BAIXO: '#e8a200', AUSENTE: '#2f74b5', '': '#6b7280' };

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v, d = 1) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const semAcento = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const ordemTalhao = (a, b) => a.n.localeCompare(b.n, 'pt-BR', { numeric: true });
const dataBr = iso => { const [d, h] = iso.split('T'); const [a, m, x] = d.split('-'); return `${x}/${m}/${a}` + (h && h !== '00:00' ? ` ${h}` : ''); };
const agora = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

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
      const id = todos.length > 1 ? `${oc.id}-${todos.indexOf(p) + 1}` : oc.id; // na base, cada ID tem um tipo só
      const obs = [p.det, oc.obs].filter(Boolean).join('. ');
      for (const t of talhoesDe(p.talhoes)) for (const item of p.itens)
        linhas.push([id, dataBr(oc.data), p.tipo, t.faz, t.nomeFaz, t.centro?.[0], t.centro?.[1], t.n, item, p.nt, p.nc, obs, oc.fotos.length || '', p.aerea, t.c, t.unidade, String(t.area).replace('.', ','), oc.quem]);
    }
  }
  return '\ufeff' + linhas.map(l => l.map(cel).join(';')).join('\r\n');
}

// ---------- mapa ----------
// `selo` devolve o que aparece junto do número do talhão, de perto.
function criarMapa(id, selo = () => '') {
  const mapa = L.map(id, { preferCanvas: true, renderer: L.canvas({ tolerance: 6, padding: 0.3 }), zoomControl: false, zoomSnap: 0.5 });
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, maxNativeZoom: 17, attribution: 'Imagem: Esri' }).addTo(mapa);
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
