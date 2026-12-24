'use strict';
let mapa, camadas = new Map(), marcados = new Set(), fazFoco = null, gps = null, pontoGps = null, centrou = false;
let f = vazio(), fotosApagar = [], ultimaOc = null;
// pontos: problemas já anotados. b: o que está sendo marcado agora, que pode ter itens de vários tipos nos mesmos talhões.
function vazio() { return { id: null, data: null, pontos: [], b: bloco(), cana: '', obs: '', fotos: [], local: null }; }
function bloco(talhoes = null) { return { talhoes, aba: '', tipos: {} }; } // talhoes null = todos os marcados no mapa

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

const DANINHA = 'PLANTAS DANINHAS', SUGESTOES = ['entrelinha', 'bordadura', 'curvas', 'manchas'];
const doTipo = t => f.b.tipos[t] ||= { itens: [], nt: '', nc: '', aerea: '', det: '' };
const talhoesDoBloco = () => [...marcados].filter(c => !f.b.talhoes || f.b.talhoes.has(c));
const pontosDoBloco = () => Object.entries(f.b.tipos).filter(([, x]) => x.itens.length)
  .map(([tipo, x]) => ({ tipo, ...x, det: x.det.trim(), talhoes: talhoesDoBloco() }));
const palavras = s => s.split(',').map(x => x.trim()).filter(Boolean);

function desenharForm() {
  $('#erroForm').hidden = true;
  const fs = porFazenda([...marcados]), aba = f.b.aba, x = aba ? doTipo(aba) : null, daninha = aba === DANINHA;
  $('#resumoForm').innerHTML = fs.map(z => `<strong>${esc(z.nome)}</strong><br>${z.ts.length > 1 ? 'Talhões' : 'Talhão'} ${z.ts.map(t => esc(t.n)).join(', ')} (${num(areaDe(z.ts))} ha)`).join('<br>');
  $('#gPontos').hidden = !f.pontos.length;
  $('#pontos').innerHTML = f.pontos.map((p, i) => `<article class="item-lista"><div><strong>${esc(textoPonto(p))}</strong>${porFazenda(p.talhoes).map(z => `<p class="fino">${fs.length > 1 ? esc(z.nome) + ': ' : ''}${esc(textoTalhoes(z.ts))}</p>`).join('')}</div><div class="fichas"><button data-a="mudar" data-i="${i}">Corrigir</button><button data-a="tirar" data-i="${i}">Tirar</button></div></article>`).join('');
  const escolhidos = new Set(talhoesDoBloco());
  $('#gOnde').hidden = marcados.size < 2;
  $('#onde').innerHTML = fs.map(z => `${fs.length > 1 ? `<p class="fino">${esc(z.nome)}</p>` : ''}<div class="fichas talhoes">${z.ts.map(t => `<button data-c="${esc(t.c)}" aria-pressed="${escolhidos.has(t.c)}" aria-label="Talhão ${esc(t.n)}">${esc(t.n)}</button>`).join('')}</div>`).join('')
    + (escolhidos.size < marcados.size ? '<button data-todos>Todos os marcados</button>' : '');
  $('#tipos').innerHTML = Object.entries(CATALOGO).map(([k, v]) => { const n = f.b.tipos[k]?.itens.length; return `<button data-v="${k}" aria-pressed="${k === aba}">${v.nome}${n ? ` (${n})` : ''}</button>`; }).join('');
  for (const g of ['#gItens', '#gNivel', '#gDet']) $(g).hidden = !aba;
  $('#gAerea').hidden = !daninha;
  if (aba) {
    $('#rotItens').textContent = `${CATALOGO[aba].nome}: qual? Pode marcar mais de um`;
    $('#itens').innerHTML = unicos([...CATALOGO[aba].itens, 'Outro', ...x.itens]).map(i => `<button data-v="${esc(i)}" aria-pressed="${x.itens.includes(i)}">${esc(rotulo(i))}</button>`).join('');
    $('#rotNt').textContent = daninha ? 'Nível no talhão' : 'Intensidade (se quiser)';
    seg('#nt', NIVEIS, x.nt); seg('#nc', NIVEIS, x.nc);
    $('#rotNc').hidden = $('#nc').hidden = !daninha;
    seg('#aerea', [['SIM', 'Sim'], ['NÃO', 'Não']], x.aerea);
    $('#sugestoes').innerHTML = SUGESTOES.map(s => `<button data-v="${s}" aria-pressed="${palavras(x.det).includes(s)}">${s}</button>`).join('');
    $('#det').value = x.det;
  }
  seg('#cana', [['Cana planta', 'Planta'], ['Cana soca', 'Soca']], f.cana);
  $('#outro').textContent = marcados.size > 1 ? 'Anotar outro problema, em outros talhões' : 'Anotar outro problema';
  const novos = pontosDoBloco().length, n = f.pontos.length + novos, ts = escolhidos.size;
  $('#outro').hidden = !novos;
  $('#salvar').textContent = n > 1 ? `Salvar ${n} problemas` : !f.pontos.length && ts > 1 ? `Salvar nos ${ts} talhões` : 'Salvar';
}
function mostrarErro(e) { $('#erroForm').textContent = e; $('#erroForm').hidden = !e; }
function abrirForm() {
  // Talhão desmarcado no mapa sai também do que já estava anotado.
  const antes = f.pontos.length;
  f.pontos = f.pontos.map(p => ({ ...p, talhoes: p.talhoes.filter(c => marcados.has(c)) })).filter(p => p.talhoes.length);
  if (f.pontos.length < antes) avisar('Tirei o que estava anotado só em talhões desmarcados.');
  if (marcados.size < 2) f.b.talhoes = null;
  const u = JSON.parse(localStorage.ultimo || 'null')?.tipos, b = $('#repetir');
  b.hidden = !u || !!f.id || !!f.pontos.length || !!pontosDoBloco().length;
  if (u) { b.textContent = `Igual ao último: ${Object.values(u).flatMap(x => x.itens).map(rotulo).join(', ')}`; b.onclick = () => { f.b.tipos = structuredClone(u); f.b.aba = Object.keys(u)[0]; b.hidden = true; desenharForm(); }; }
  $('#obs').value = f.obs;
  $('#tituloForm').textContent = f.id ? 'Corrigir lançamento' : 'O que você viu?';
  desenharForm(); desenharFotos();
  $('#form').hidden = false; $('#form .corpo').scrollTop = 0;
}

// O que falta no que está sendo marcado. Mostra a aba do tipo com problema.
function falta() {
  for (const [tipo, x] of Object.entries(f.b.tipos)) {
    const nome = CATALOGO[tipo].nome;
    const e = !x.itens.length ? (x.nt || x.nc || x.aerea || x.det.trim()) && `${nome}: marque qual é o problema.`
      : !talhoesDoBloco().length ? 'Marque em quais talhões está o problema.'
      : x.itens.includes('Outro') && !x.det.trim() ? `${nome}: escreva no detalhe qual é o outro problema.`
      : tipo === DANINHA && !x.nt && !x.nc && `${nome}: marque o nível no talhão ou no carreador.`;
    if (e) { f.b.aba = tipo; return e; }
  }
  return '';
}
// Passa o que está marcado para a lista de anotados. Devolve se deu certo.
function anotar() {
  const e = falta();
  if (e) { desenharForm(); mostrarErro(e); return false; }
  f.pontos.push(...pontosDoBloco());
  f.b = bloco(marcados.size > 1 ? new Set() : null);
  $('#repetir').hidden = true;
  return true;
}
// Se os problemas são todos nos mesmos talhões, um de cada tipo, devolve no formato do bloco.
function comoBloco(pontos) {
  const mesmos = new Set(pontos.map(p => [...p.talhoes].sort().join())).size === 1;
  if (!mesmos || new Set(pontos.map(p => p.tipo)).size < pontos.length) return null;
  return Object.fromEntries(pontos.map(({ tipo, itens, nt, nc, aerea, det }) => [tipo, { itens, nt, nc, aerea, det }]));
}
async function salvar() {
  f.obs = $('#obs').value.trim();
  const e = falta(), pontos = [...f.pontos, ...pontosDoBloco()];
  if (e) desenharForm();
  mostrarErro(e || (pontos.length ? '' : 'Marque pelo menos um problema.'));
  if (e || !pontos.length) return;
  const perto = gps && marcados.has(talhaoEm(...gps, 300)?.c) ? gps : null;
  const oc = { id: f.id || crypto.randomUUID(), data: f.data || agora(), quem: localStorage.quem || '', tipo: pontos[0].tipo, itens: itensDe(pontos), talhoes: [...marcados].map(c => ({ c })), nt: '', nc: '', aerea: '', pontos, cana: f.cana, obs: f.obs, fotos: f.fotos.map(x => x.id), local: f.local || perto, pend: NUVEM ? 1 : 0, rev: novaRev() };
  $('#salvar').disabled = true;
  try {
    await dbSalvar(oc, f.fotos.filter(x => x.nova).map(({ id, blob }) => ({ id, blob })), fotosApagar);
  } catch {
    mostrarErro('Não consegui salvar. Veja se o aparelho tem espaço livre e toque em Salvar de novo.');
    return;
  } finally { $('#salvar').disabled = false; }
  const tipos = comoBloco(pontos);
  if (tipos) localStorage.ultimo = JSON.stringify({ tipos }); else localStorage.removeItem('ultimo');
  ultimaOc = oc;
  const n = pontos.length, ts = chavesDe(pontos).length;
  $('#tituloPronto').textContent = `Salvo: ${n > 1 ? `${n} problemas` : '1 problema'} em ${ts} ${ts > 1 ? 'talhões' : 'talhão'}`;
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
  $('#listaOc').innerHTML = ocs.map(oc => `<article class="item-lista"><div><strong>${esc(itensDe(pontosDe(oc)).map(rotulo).join(', '))}</strong><p class="fino">${dataBr(oc.data)}${oc.fotos.length ? `, ${oc.fotos.length} foto${oc.fotos.length > 1 ? 's' : ''}` : ''}${NUVEM ? (oc.pend ? '. Aguardando envio' : '. Enviado') : ''}</p></div>
    ${porFazenda(chavesDe(pontosDe(oc))).map(x => `<p>${esc(x.nome)}: ${x.ts.length > 1 ? 'talhões' : 'talhão'} ${x.ts.map(t => esc(t.n)).join(', ')}</p>`).join('')}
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
  const pontos = pontosDe(oc), tipos = comoBloco(pontos), marcar1 = oc.talhoes.map(t => t.c).filter(c => talhoes.has(c));
  f = { ...vazio(), id: oc.id, data: oc.data, cana: oc.cana || '', obs: oc.obs, local: oc.local, fotos: fotos.map(x => ({ ...x, url: URL.createObjectURL(x.blob) })) };
  if (tipos) f.b = { talhoes: pontos[0].talhoes.length < marcar1.length ? new Set(pontos[0].talhoes) : null, aba: pontos[0].tipo, tipos: structuredClone(tipos) };
  else { f.pontos = structuredClone(pontos); f.b = bloco(new Set()); }
  marcar(marcar1);
  $('#lancados').hidden = true;
  if (marcar1.length) focarFazenda(talhoes.get(marcar1[0]).faz);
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
aoTocar('#tipos', b => { f.b.aba = b.dataset.v; desenharForm(); });
aoTocar('#itens', b => { const v = b.dataset.v, x = doTipo(f.b.aba); x.itens = x.itens.includes(v) ? x.itens.filter(i => i !== v) : [...x.itens, v]; $('#repetir').hidden = true; desenharForm(); });
for (const k of ['nt', 'nc', 'aerea']) aoTocar('#' + k, b => { const x = doTipo(f.b.aba); x[k] = x[k] === b.dataset.v ? '' : b.dataset.v; desenharForm(); });
aoTocar('#cana', b => { f.cana = f.cana === b.dataset.v ? '' : b.dataset.v; desenharForm(); });
aoTocar('#onde', b => {
  if ('todos' in b.dataset) f.b.talhoes = null;
  else { const s = new Set(talhoesDoBloco()), c = b.dataset.c; s.has(c) ? s.delete(c) : s.add(c); f.b.talhoes = s; }
  desenharForm();
});
aoTocar('#sugestoes', b => { const v = b.dataset.v, x = doTipo(f.b.aba), l = palavras(x.det); x.det = (l.includes(v) ? l.filter(i => i !== v) : [...l, v]).join(', '); desenharForm(); });
$('#det').oninput = e => { doTipo(f.b.aba).det = e.target.value; };
$('#outro').onclick = () => { if (anotar()) { desenharForm(); $('#gPontos').scrollIntoView({ block: 'start' }); } };
aoTocar('#pontos', b => {
  const i = +b.dataset.i, p = f.pontos[i];
  if (b.dataset.a === 'tirar') { f.pontos.splice(i, 1); desenharForm(); return avisar('Problema tirado.', 'Desfazer', () => { f.pontos.splice(i, 0, p); desenharForm(); }); }
  if (!anotar()) return; // guarda antes o que estava sendo marcado
  f.pontos.splice(i, 1);
  f.b = { talhoes: new Set(p.talhoes), aba: p.tipo, tipos: comoBloco([p]) };
  desenharForm(); $('#gOnde').scrollIntoView({ block: 'start' });
});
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
