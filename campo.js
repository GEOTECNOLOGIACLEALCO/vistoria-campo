'use strict';
let mapa, camadas = new Map(), marcados = new Set(), fazFoco = null, gps = null, pontoGps = null, centrou = false;
let f = vazio(), fotosApagar = [], ultimaOc = null;
function vazio() { return { id: null, data: null, tipo: '', itens: [], nt: '', nc: '', difs: {}, aerea: '', obs: '', fotos: [], local: null }; }

const estiloTalhao = c => marcados.has(c)
  ? { color: '#fff', weight: 3, fillColor: '#fac624', fillOpacity: .7 }
  : { color: '#fff', weight: 1.2, fillColor: '#fff', fillOpacity: .06 };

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

// ---------- marcar talhões ----------
function pintar(c) { camadas.get(c)?.setStyle(estiloTalhao(c)); }
function alternar(c) {
  marcados.has(c) ? marcados.delete(c) : marcados.add(c);
  fazFoco = talhoes.get(c).faz;
  pintar(c); painel();
}
function marcar(lista) { lista.forEach(c => { marcados.add(c); pintar(c); }); painel(); }
function limpar() { const a = [...marcados]; marcados.clear(); a.forEach(pintar); painel(); return a; }

function painel() {
  const ts = [...marcados].map(c => talhoes.get(c)), faz = fazendas.get(fazFoco);
  $('#contagem').textContent = ts.length ? `${ts.length} ${ts.length > 1 ? 'talhões' : 'talhão'}, ${num(areaDe(ts))} ha` : 'Toque nos talhões com o problema';
  const outras = new Set(ts.map(t => t.faz)).size;
  $('#detalhe').textContent = outras > 1 ? `Em ${outras} fazendas` : faz ? `${faz.nome} (${faz.cod})` : 'Ou busque a fazenda e marque pelo número';
  $('#limpar').hidden = !ts.length;
  $('#continuar').disabled = !ts.length;
  const todos = faz && faz.talhoes.every(t => marcados.has(t.c));
  $('#todos').hidden = !faz || todos;
  $('#fichas').hidden = !faz;
  if (faz) $('#fichas').innerHTML = faz.talhoes.map(t => `<button data-c="${esc(t.c)}" class="${t.centro ? '' : 'sem-mapa'}" aria-pressed="${marcados.has(t.c)}" aria-label="Talhão ${esc(t.n)}">${esc(t.n)}</button>`).join('');
}

function focarFazenda(cod) {
  fazFoco = cod;
  const b = limites(fazendas.get(cod).talhoes);
  painel();
  mapa.invalidateSize();
  if (b) mapa.fitBounds(b, { padding: [24, 24], maxZoom: 16 });
  else avisar('Esta fazenda está sem desenho no mapa. Marque os talhões pelo número.');
}

function buscar() {
  const q = semAcento($('#busca').value.trim()), r = $('#resultados');
  r.hidden = q.length < 2;
  if (r.hidden) return;
  const achou = [...fazendas.values()].filter(x => x.cod.includes(q) || semAcento(x.nome).includes(q)).slice(0, 30);
  r.innerHTML = achou.map(x => `<button data-faz="${esc(x.cod)}">${esc(x.nome)}<br><span class="fino">${esc(x.cod)}, ${x.talhoes.length} ${x.talhoes.length > 1 ? 'talhões' : 'talhão'}</span></button>`).join('') || '<p>Nenhuma fazenda com esse nome ou código.</p>';
}

// ---------- GPS ----------
function iniciarGps() {
  if (!navigator.geolocation) return;
  navigator.geolocation.watchPosition(p => {
    gps = [p.coords.latitude, p.coords.longitude];
    pontoGps ? pontoGps.setLatLng(gps) : pontoGps = L.circleMarker(gps, { radius: 9, color: '#fff', weight: 3, fillColor: '#1b66c9', fillOpacity: 1, interactive: false }).addTo(mapa);
    const t = talhaoEm(...gps), b = $('#aqui');
    b.hidden = !t || marcados.has(t.c);
    if (t) { b.textContent = `Marcar talhão ${t.n}, onde estou`; b.dataset.c = t.c; }
    if (t && !centrou && !marcados.size && !fazFoco) { centrou = true; fazFoco = t.faz; painel(); mapa.setView(gps, 15.5); }
  }, () => { gps = null; }, { enableHighAccuracy: true, maximumAge: 10000 });
}

// ---------- fotos ----------
// Lê latitude e longitude gravadas no JPEG (drone ou celular). Sem GPS devolve null.
async function gpsDaFoto(arq) {
  const v = new DataView(await arq.slice(0, 262144).arrayBuffer());
  try {
    if (v.getUint16(0) !== 0xFFD8) return null;
    let p = 2;
    while (p < v.byteLength - 10 && !(v.getUint16(p) === 0xFFE1 && v.getUint32(p + 4) === 0x45786966)) p += 2 + v.getUint16(p + 2);
    const b = p + 10, le = v.getUint16(b) === 0x4949, u16 = o => v.getUint16(b + o, le), u32 = o => v.getUint32(b + o, le);
    const campos = o => { const m = {}; for (let i = 0, n = u16(o); i < n; i++) m[u16(o + 2 + i * 12)] = o + 2 + i * 12 + 8; return m; };
    const ponteiro = campos(u32(4))[0x8825];
    if (ponteiro === undefined) return null;
    const g = campos(u32(ponteiro));
    if (!g[2] || !g[4]) return null;
    const grau = (val, ref, neg) => { const o = u32(val), x = i => u32(o + i * 8) / u32(o + i * 8 + 4); return (x(0) + x(1) / 60 + x(2) / 3600) * (String.fromCharCode(v.getUint8(b + ref)) === neg ? -1 : 1); };
    const r = [grau(g[2], g[1], 'S'), grau(g[4], g[3], 'W')];
    return r.every(Number.isFinite) && (r[0] || r[1]) ? r : null;
  } catch { return null; }
}
async function reduzir(arq) {
  const img = await createImageBitmap(arq, { imageOrientation: 'from-image' });
  const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  img.close();
  return new Promise((ok, erro) => c.toBlob(b => b ? ok(b) : erro(new Error('foto')), 'image/jpeg', .82));
}
async function juntarFotos(arquivos) {
  let falhas = 0; const locais = [];
  for (const a of arquivos) {
    try {
      const local = await gpsDaFoto(a), blob = await reduzir(a);
      f.fotos.push({ id: crypto.randomUUID(), blob, url: URL.createObjectURL(blob), nova: true });
      if (local) { locais.push(local); f.local ||= local; }
    } catch { falhas++; }
  }
  desenharFotos();
  if (falhas) avisar(`${falhas} ${falhas > 1 ? 'arquivos não puderam ser abertos' : 'arquivo não pôde ser aberto'} como foto.`);
  return { locais, falhas };
}
function desenharFotos() {
  $('#fotos').innerHTML = f.fotos.map((x, i) => `<figure><img src="${x.url}" alt="Foto ${i + 1}"><button data-i="${i}" aria-label="Tirar a foto ${i + 1}">×</button></figure>`).join('');
}

// ---------- formulário ----------
const seg = (id, valores, atual) => $(id).innerHTML = valores.map(([v, r]) => `<button data-v="${v}" aria-pressed="${v === atual}">${r}</button>`).join('');
const NIVEIS = [['ALTO', 'Alto'], ['BAIXO', 'Baixo'], ['AUSENTE', 'Ausente']];

function desenharForm() {
  $('#erroForm').hidden = true;
  const ts = [...marcados].map(c => talhoes.get(c)).sort(ordemTalhao), daninha = f.tipo === 'PLANTAS DANINHAS';
  const fs = porFazenda({ talhoes: ts.map(t => ({ c: t.c })) });
  $('#resumoForm').innerHTML = fs.map(x => `<strong>${esc(x.nome)}</strong><br>${x.ts.length > 1 ? 'Talhões' : 'Talhão'} ${x.ts.map(t => esc(t.n)).join(', ')} (${num(areaDe(x.ts))} ha)`).join('<br>');
  $('#tipos').innerHTML = Object.entries(CATALOGO).map(([k, v]) => `<button data-v="${k}" aria-pressed="${k === f.tipo}">${v.nome}</button>`).join('');
  $('#gItens').hidden = $('#gNivel').hidden = !f.tipo;
  if (f.tipo) $('#itens').innerHTML = [...new Set([...CATALOGO[f.tipo].itens, 'Outro', ...f.itens])].map(i => `<button data-v="${esc(i)}" aria-pressed="${f.itens.includes(i)}">${esc(rotulo(i))}</button>`).join('');
  $('#rotNt').textContent = (daninha ? 'Nível no talhão' : 'Intensidade') + (ts.length > 1 ? ', vale para todos os marcados' : '');
  seg('#nt', NIVEIS, f.nt); seg('#nc', NIVEIS, f.nc);
  $('#rotNc').hidden = $('#nc').hidden = $('#gAerea').hidden = !daninha;
  seg('#aerea', [['SIM', 'Sim'], ['NÃO', 'Não']], f.aerea);
  $('#abrirDif').hidden = ts.length < 2;
  if (ts.length < 2) $('#dif').hidden = true;
  $('#dif').innerHTML = ts.map(t => {
    const d = f.difs[t.c] || {}, linha = (campo, nome) => `<span class="fino">${nome}</span><div class="segmento" data-c="${esc(t.c)}" data-campo="${campo}">${NIVEIS.map(([v, r]) => `<button data-v="${v}" aria-pressed="${(d[campo] ?? f[campo]) === v}">${r}</button>`).join('')}</div>`;
    return `<div class="dif"><strong>Talhão ${esc(t.n)}${fs.length > 1 ? ', ' + esc(t.nomeFaz) : ''}</strong>${linha('nt', daninha ? 'No talhão' : 'Intensidade')}${daninha ? linha('nc', 'No carreador') : ''}</div>`;
  }).join('');
  $('#salvar').textContent = ts.length > 1 ? `Salvar nos ${ts.length} talhões` : 'Salvar';
}
function abrirForm() {
  const u = JSON.parse(localStorage.ultimo || 'null'), b = $('#repetir');
  b.hidden = !u || !!f.tipo;
  if (u) { b.textContent = `Igual ao último: ${u.itens.map(rotulo).join(', ')}`; b.onclick = () => { Object.assign(f, structuredClone(u)); b.hidden = true; desenharForm(); }; }
  $('#obs').value = f.obs; $('#erroForm').hidden = true; $('#dif').hidden = !Object.keys(f.difs).length;
  $('#tituloForm').textContent = f.id ? 'Corrigir lançamento' : 'O que você viu?';
  desenharForm(); desenharFotos();
  $('#form').hidden = false; $('#form .corpo').scrollTop = 0;
}

function falta() {
  if (!f.tipo) return 'Escolha o tipo do problema.';
  if (!f.itens.length) return 'Marque qual é o problema.';
  if (f.itens.includes('Outro') && !f.obs) return 'Escreva na observação qual é o outro problema.';
  if (f.tipo === 'PLANTAS DANINHAS' && !f.nt && !f.nc) return 'Marque o nível no talhão ou no carreador.';
  return '';
}
async function salvar() {
  f.obs = $('#obs').value.trim();
  const e = falta();
  $('#erroForm').hidden = !e; $('#erroForm').textContent = e;
  if (e) return;
  const daninha = f.tipo === 'PLANTAS DANINHAS', nc = daninha ? f.nc : '';
  const ts = [...marcados].map(c => {
    const t = { c }, d = f.difs[c] || {};
    if (d.nt !== undefined && d.nt !== f.nt) t.nt = d.nt;
    if (daninha && d.nc !== undefined && d.nc !== f.nc) t.nc = d.nc;
    return t;
  });
  const perto = gps && [...marcados].includes(talhaoEm(...gps, 300)?.c) ? gps : null;
  const oc = { id: f.id || crypto.randomUUID(), data: f.data || agora(), quem: localStorage.quem || '', tipo: f.tipo, itens: f.itens, talhoes: ts, nt: f.nt, nc, aerea: daninha ? f.aerea : '', obs: f.obs, fotos: f.fotos.map(x => x.id), local: f.local || perto, pend: NUVEM ? 1 : 0, rev: novaRev() };
  $('#salvar').disabled = true;
  try {
    await dbSalvar(oc, f.fotos.filter(x => x.nova).map(({ id, blob }) => ({ id, blob })), fotosApagar);
  } catch {
    $('#erroForm').hidden = false; $('#erroForm').textContent = 'Não consegui salvar. Veja se o aparelho tem espaço livre e toque em Salvar de novo.';
    return;
  } finally { $('#salvar').disabled = false; }
  localStorage.ultimo = JSON.stringify({ tipo: oc.tipo, itens: oc.itens, nt: oc.nt, nc: oc.nc, aerea: oc.aerea });
  ultimaOc = oc;
  $('#tituloPronto').textContent = `Salvo em ${ts.length} ${ts.length > 1 ? 'talhões' : 'talhão'}`;
  $('#msg').textContent = mensagem(oc);
  $('#form').hidden = true; $('#pronto').hidden = false;
  sincronizar();
}
function recomecar() {
  f.fotos.forEach(x => URL.revokeObjectURL(x.url));
  f = vazio(); fotosApagar = []; limpar();
}

// ---------- lançados ----------
async function abrirLista() {
  const ocs = (await dbLer('oc')).filter(o => !o.apagada).sort((a, b) => b.data.localeCompare(a.data));
  $('#listaOc').innerHTML = ocs.map(oc => `<article class="item-lista"><div><strong>${esc(oc.itens.map(rotulo).join(', '))}</strong><p class="fino">${dataBr(oc.data)}${oc.fotos.length ? `, ${oc.fotos.length} foto${oc.fotos.length > 1 ? 's' : ''}` : ''}${NUVEM ? (oc.pend ? '. Aguardando envio' : '. Enviado') : ''}</p></div>
    ${porFazenda(oc).map(x => `<p>${esc(x.nome)}: ${x.ts.length > 1 ? 'talhões' : 'talhão'} ${x.ts.map(t => esc(t.n)).join(', ')}</p>`).join('')}
    <div class="fichas"><button class="zap" data-a="zap" data-id="${oc.id}">WhatsApp</button><button data-a="corrigir" data-id="${oc.id}">Corrigir</button><button data-a="apagar" data-id="${oc.id}">Apagar</button></div></article>`).join('') || '<p>Nada lançado ainda. Marque os talhões no mapa para começar.</p>';
  $('#lancados').hidden = false;
}
async function acaoLista(a, id) {
  const oc = await dbLer('oc', id);
  if (a === 'zap') return enviarWhatsApp(oc);
  const fotos = (await Promise.all(oc.fotos.map(x => dbLer('fotos', x)))).filter(Boolean);
  if (a === 'apagar') {
    // Com nuvem, a exclusão também precisa chegar ao escritório: marca e envia.
    if (NUVEM) await dbSalvar({ ...oc, apagada: true, pend: 1, rev: novaRev() }); else await dbApagar(oc);
    await abrirLista(); sincronizar();
    return avisar('Lançamento apagado.', 'Desfazer', async () => { await dbSalvar({ ...oc, pend: NUVEM ? 1 : 0, rev: novaRev() }, fotos); sincronizar(); if (!$('#lancados').hidden) abrirLista(); });
  }
  recomecar();
  f = { ...vazio(), ...oc, difs: Object.fromEntries(oc.talhoes.filter(t => t.nt !== undefined || t.nc !== undefined).map(({ c, ...d }) => [c, d])), fotos: fotos.map(x => ({ ...x, url: URL.createObjectURL(x.blob) })) };
  marcar(oc.talhoes.map(t => t.c));
  $('#lancados').hidden = true;
  focarFazenda(talhoes.get(oc.talhoes[0].c).faz);
  abrirForm();
}

// ---------- ligações ----------
const aoTocar = (sel, fn) => $(sel).addEventListener('click', e => { const b = e.target.closest('button'); if (b) fn(b); });
$('#busca').oninput = buscar;
aoTocar('#resultados', b => { $('#resultados').hidden = true; $('#busca').value = ''; $('#busca').blur(); focarFazenda(b.dataset.faz); });
aoTocar('#fichas', b => { const c = b.dataset.c, y = $('#fichas').scrollTop; alternar(c); $('#fichas').scrollTop = y; $(`#fichas [data-c="${c}"]`).focus({ preventScroll: true }); });
$('#todos').onclick = () => marcar(fazendas.get(fazFoco).talhoes.map(t => t.c));
$('#limpar').onclick = () => { const a = limpar(); avisar('Marcação limpa.', 'Desfazer', () => marcar(a)); };
$('#aqui').onclick = e => { const c = e.currentTarget.dataset.c; if (!marcados.has(c)) alternar(c); $('#aqui').hidden = true; };
$('#centrar').onclick = () => gps ? mapa.setView(gps, 16) : avisar('Sem localização. Libere o GPS para este app nas permissões do celular.');
$('#continuar').onclick = abrirForm;
$('#drone').onclick = () => $('#arqDrone').click();
$('#camera').onclick = () => $('#arqCamera').click();
$('#galeria').onclick = () => $('#arqGaleria').click();
for (const id of ['#arqCamera', '#arqGaleria']) $(id).onchange = async e => { const a = [...e.target.files]; e.target.value = ''; await juntarFotos(a); };
$('#arqDrone').onchange = async e => {
  const a = [...e.target.files]; e.target.value = '';
  if (!a.length) return;
  avisar('Lendo as fotos…');
  const { locais, falhas } = await juntarFotos(a);
  if (falhas === a.length) return;
  const achados = [...new Set(locais.map(p => talhaoEm(...p, 150)?.c).filter(Boolean))];
  if (!achados.length) return avisar(locais.length ? 'As fotos foram tiradas fora dos talhões da base. Marque os talhões no mapa.' : 'As fotos vieram sem localização. Marque os talhões no mapa; elas já estão anexadas.');
  marcar(achados); focarFazenda(talhoes.get(achados[0]).faz);
  avisar(`Fotos em ${achados.length} ${achados.length > 1 ? 'talhões' : 'talhão'}. Confira no mapa antes de seguir.`);
};
aoTocar('#fotos', b => { const [x] = f.fotos.splice(+b.dataset.i, 1); URL.revokeObjectURL(x.url); if (!x.nova) fotosApagar.push(x.id); desenharFotos(); });
aoTocar('#tipos', b => { if (f.tipo !== b.dataset.v) { f.tipo = b.dataset.v; f.itens = []; } $('#repetir').hidden = true; desenharForm(); });
aoTocar('#itens', b => { const v = b.dataset.v; f.itens = f.itens.includes(v) ? f.itens.filter(x => x !== v) : [...f.itens, v]; desenharForm(); });
for (const k of ['nt', 'nc', 'aerea']) aoTocar('#' + k, b => { f[k] = f[k] === b.dataset.v ? '' : b.dataset.v; desenharForm(); });
$('#abrirDif').onclick = e => { const d = $('#dif'); d.hidden = !d.hidden; e.currentTarget.setAttribute('aria-expanded', !d.hidden); };
aoTocar('#dif', b => { const { c, campo } = b.parentElement.dataset; (f.difs[c] ||= {})[campo] = b.dataset.v; desenharForm(); });
$('#salvar').onclick = salvar;
$('#zap').onclick = () => enviarWhatsApp(ultimaOc);
$('#novo').onclick = () => { $('#pronto').hidden = true; recomecar(); };
$('#abrirLista').onclick = abrirLista;
aoTocar('#listaOc', b => acaoLista(b.dataset.a, b.dataset.id));
document.querySelectorAll('[data-fechar]').forEach(b => b.onclick = () => { if (!$('#form').hidden) f.obs = $('#obs').value.trim(); b.closest('.folha').hidden = true; });
$('#formQuem').onsubmit = e => { e.preventDefault(); localStorage.quem = $('#nome').value.trim(); $('#quem').hidden = true; iniciarGps(); };

// ---------- envio ----------
const TEXTO_ENVIO = { ok: 'Tudo enviado ao escritório.', enviando: 'Enviando ao escritório…', rede: 'Sem internet. Envio sozinho quando o sinal voltar, com o app aberto.', entrar: 'Entre de novo para enviar.', erro: 'O escritório não recebeu tudo. Avise o responsável pelo app.' };
window.aoSincronizar = ({ estado, n }) => {
  $('#abrirLista').textContent = n ? `Lançados (${n} a enviar)` : 'Lançados';
  document.querySelectorAll('.estado-envio').forEach(p => { p.hidden = false; p.textContent = TEXTO_ENVIO[estado]; p.classList.toggle('erro', estado === 'erro' || estado === 'entrar'); });
  if (!$('#lancados').hidden && estado !== 'enviando') abrirLista();
  if (estado === 'entrar') avisar('Entre de novo para enviar os lançamentos.', 'Entrar', async () => { await telaEntrar('campo'); sincronizar(); });
};
if (NUVEM) {
  addEventListener('online', sincronizar);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sincronizar(); });
  setInterval(async () => { if (!document.hidden && estadoEnvio.estado !== 'entrar' && (await pendentes()).length) sincronizar(); }, 60000);
  $('#sair').hidden = false;
  $('#sair').onclick = async () => (await pendentes()).length ? avisar('Ainda há lançamentos para enviar. Espere o envio antes de sair.') : sair();
}

(async () => {
  navigator.serviceWorker?.register('sw.js');
  if (NUVEM && localStorage.papel !== 'campo') await telaEntrar('campo');
  try {
    await carregarTalhoes();
  } catch (e) { $('#contagem').textContent = e.message; $('#detalhe').textContent = 'Abra uma vez com internet para baixar a base.'; return; }
  mapa = criarMapa('mapa');
  for (const t of talhoes.values()) if (t.centro) camadas.set(t.c, L.polygon(t.g, estiloTalhao(t.c)).on('click', () => alternar(t.c)).addTo(mapa));
  mapa.fitBounds(limites([...talhoes.values()]));
  painel();
  navigator.storage?.persist?.();
  if (localStorage.quem) iniciarGps(); else $('#quem').hidden = false;
  sincronizar();
})();
