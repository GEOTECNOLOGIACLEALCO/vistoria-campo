'use strict';
let mapa, camadas = new Map(), marcados = new Set(), fazFoco = null, gps = null, pontoGps = null, centrou = false;
let f = vazio(), fotosApagar = [], ultimaOc = null;
// marcas: um registro por talhão e item. sel: talhões que recebem o que for marcado (null = todos).
function vazio() { return { id: null, data: null, marcas: new Map(), sel: null, aba: '', aerea: {}, abertos: new Set(), cana: '', obs: '', fotos: [], local: null }; }

// De longe o contorno branco cobria tudo: fica só o preenchimento, e o contorno volta de perto.
let longe = true, muitoLonge = true;
const estiloTalhao = c => marcados.has(c)
  ? { stroke: true, color: longe ? '#1d1d1b' : '#fff', weight: longe ? 1 : 3, fillColor: '#fac624', fillOpacity: longe ? 1 : .7 }
  : { stroke: !longe, color: '#fff', weight: 1.2, ...COR_TALHAO, fillOpacity: muitoLonge ? .95 : longe ? .6 : .12 };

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
  tocado = c;
  marcados.has(c) ? marcados.delete(c) : marcados.add(c);
  fazFoco = talhoes.get(c).faz;
  pintar(c); painel();
}
function marcar(lista) { lista.forEach(c => { marcados.add(c); pintar(c); }); painel(); }
function limpar() { tocado = null; const a = [...marcados]; marcados.clear(); a.forEach(pintar); painel(); return a; }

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
  const u = ultimos.get(tocado);
  $('#ultimo').hidden = !u;
  if (u) $('#ultimo').innerHTML = `<span><strong>Talhão ${esc(talhoes.get(tocado).n)}, lançado em ${dataBr(u.oc.data.slice(0, 10))}</strong><br>${esc(u.pontos.map(textoPonto).join('. '))}</span><u>Ver</u>`;
  if (faz) $('#fichas').innerHTML = faz.talhoes.map(t => `<button data-c="${esc(t.c)}" class="${t.centro ? '' : 'sem-mapa'}${ultimos.has(t.c) ? ' feito' : ''}" style="--n:${corDoUltimo(t.c)}" aria-pressed="${marcados.has(t.c)}" aria-label="Talhão ${esc(t.n)}${ultimos.has(t.c) ? ', já lançado' : ''}">${esc(t.n)}</button>`).join('');
}

function focarFazenda(cod) {
  fazFoco = cod; tocado = null;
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

// ---------- já lançado ----------
// Último lançamento de cada talhão, dos dois especialistas, com ou sem internet.
const DIAS_NO_MAPA = 180;
let ultimos = new Map(), tocado = null, pontosNoMapa, urlsUltimo = [];
const corDoUltimo = c => COR[pior(...(ultimos.get(c)?.pontos || []).flatMap(p => [p.nt, p.nc]))];

async function mostrarLancados() {
  const ocs = new Map(NUVEM ? vistoriasRecebidas().map(o => [o.id, o]) : []);
  for (const o of await dbLer('oc')) o.apagada ? ocs.delete(o.id) : ocs.set(o.id, o); // o deste aparelho é o mais novo
  const d = new Date(); d.setDate(d.getDate() - DIAS_NO_MAPA);
  const desde = d.toISOString().slice(0, 10);
  ultimos = new Map();
  for (const oc of [...ocs.values()].filter(o => o.data >= desde).sort((a, b) => a.data.localeCompare(b.data))) {
    const pontos = pontosDe(oc);
    for (const c of chavesDe(pontos)) if (talhoes.has(c)) ultimos.set(c, { oc, pontos: pontos.filter(p => p.talhoes.includes(c)) });
  }
  pontosNoMapa.clearLayers();
  for (const c of ultimos.keys()) {
    const t = talhoes.get(c);
    if (t.centro) pontosNoMapa.addLayer(L.circleMarker(t.centro, { radius: raioDoPonto(), color: '#fff', weight: 1.5, fillColor: corDoUltimo(c), fillOpacity: 1, interactive: false }));
  }
  mapa.numerar(); painel();
}
const raioDoPonto = () => mapa.getZoom() < 11 ? 4 : 6;
// Busca o que mudou no escritório. Sem internet, fica com a cópia do aparelho.
async function buscarLancados() {
  try { if (await receber()) await guardarRecebidas(); } catch { /* sem sinal: tenta no próximo envio */ }
  await mostrarLancados();
}
async function verUltimo() {
  const c = tocado, t = talhoes.get(c), { oc, pontos } = ultimos.get(c);
  $('#tituloUltimo').textContent = `Talhão ${t.n}, ${t.nomeFaz}`;
  $('#quandoUltimo').textContent = `Lançado em ${dataBr(oc.data)}${oc.quem ? ` por ${oc.quem}` : ''}`;
  $('#pontosUltimo').innerHTML = pontos.map(p => `<p><strong>${esc(textoPonto(p))}</strong></p>`).join('') + (oc.obs ? `<p>${esc(oc.obs)}</p>` : '');
  $('#msgUltimo').textContent = mensagem(oc);
  urlsUltimo.forEach(URL.revokeObjectURL); urlsUltimo = [];
  $('#fotosUltimo').innerHTML = oc.fotos.length ? '<p class="fino">Abrindo as fotos…</p>' : '';
  $('#verUltimo').hidden = false; $('#verUltimo .corpo').scrollTop = 0;
  if (!oc.fotos.length) return;
  const fotos = (await Promise.all(oc.fotos.map(x => blobDaFoto(x).catch(() => null)))).filter(Boolean);
  if (tocado !== c || $('#verUltimo').hidden) return;
  urlsUltimo = fotos.map(x => URL.createObjectURL(x));
  $('#fotosUltimo').innerHTML = urlsUltimo.map((u, i) => `<img src="${u}" alt="Foto ${i + 1}">`).join('') + (fotos.length < oc.fotos.length ? '<p class="fino">Algumas fotos só abrem com internet.</p>' : '');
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
const botoes = (valores, atual) => valores.map(([v, r]) => `<button data-v="${v}" aria-pressed="${v === atual}">${r}</button>`).join('');
const seg = (id, valores, atual) => $(id).innerHTML = botoes(valores, atual);
const NIVEIS = [['ALTO', 'Alto'], ['BAIXO', 'Baixo'], ['AUSENTE', 'Ausente']];

const DANINHA = 'PLANTAS DANINHAS', SUGESTOES = ['entrelinha', 'bordadura', 'curvas', 'manchas'];
const chave = (c, tipo, item) => [c, tipo, item].join('|');
const anotar = m => f.marcas.set(chave(m.c, m.tipo, m.item), m);
const selecionados = () => [...marcados].filter(c => !f.sel || f.sel.has(c));
const marcasDe = item => selecionados().map(c => f.marcas.get(chave(c, f.aba, item))).filter(Boolean);
// Itens do tipo aberto que estão em todos os talhões selecionados: são os que aparecem marcados.
const itensDoTipo = () => unicos([...f.marcas.values()].filter(m => m.tipo === f.aba).map(m => m.item));
const itensCheios = () => { const n = selecionados().length; return n ? itensDoTipo().filter(i => marcasDe(i).length === n) : []; };
const comum = l => l.length && l.every(v => v === l[0]) ? l[0] : null; // null = varia
const palavras = s => s.split(',').map(x => x.trim()).filter(Boolean);

// Junta as marcas em problemas: primeiro os talhões com o mesmo item e nível, depois os itens nos mesmos talhões.
function pontosDasMarcas() {
  const porItem = new Map(), juntos = new Map(), ordem = [...marcados];
  for (const { c, tipo, item, nt, nc, det } of f.marcas.values()) {
    const p = { tipo, itens: [item], nt, nc, aerea: tipo === DANINHA && f.aerea[c] || '', det: det.trim(), talhoes: [] }, k = JSON.stringify(p);
    if (!porItem.has(k)) porItem.set(k, p);
    porItem.get(k).talhoes.push(c);
  }
  for (const p of porItem.values()) {
    p.talhoes.sort((a, b) => ordem.indexOf(a) - ordem.indexOf(b));
    const k = JSON.stringify({ ...p, itens: p.itens[0] === 'Outro' });
    juntos.has(k) ? juntos.get(k).itens.push(...p.itens) : juntos.set(k, p);
  }
  return [...juntos.values()];
}
const semProblema = () => { const com = new Set([...f.marcas.values()].map(m => m.c)); return [...marcados].filter(c => !com.has(c)); };

function cartao(item, marcas, titulo) {
  const daninha = f.aba === DANINHA;
  const nivel = (k, nome) => {
    const v = comum(marcas.map(m => m[k]));
    return `<p class="fino">${nome}${v === null && item ? '. Hoje varia por talhão' : ''}</p><div class="segmento" role="group" aria-label="${nome}" data-k="${k}">${botoes(NIVEIS, v)}</div>`;
  };
  let det = '';
  if (item) {
    const v = comum(marcas.map(m => m.det)), aberto = item === 'Outro' || v !== '' || f.abertos.has(item);
    det = aberto
      ? `<p class="fino">${item === 'Outro' ? 'Qual é o problema?' : 'Detalhe'}</p><div class="fichas" data-k="det">${SUGESTOES.map(s => `<button data-v="${s}" aria-pressed="${marcas.every(m => palavras(m.det).includes(s))}">${s}</button>`).join('')}</div><input maxlength="200" autocomplete="off" aria-label="Detalhe de ${esc(rotulo(item))}" value="${esc(v ?? '')}" placeholder="${v === null ? 'Varia por talhão' : ''}">`
      : '<button class="limpo" data-abrir>Pôr detalhe</button>';
  }
  return `<article class="item-lista" data-item="${esc(item)}"><strong>${esc(titulo)}</strong>${nivel('nt', daninha ? 'Nível no talhão' : 'Intensidade (se quiser)')}${daninha ? nivel('nc', 'Nível no carreador') : ''}${det}</article>`;
}

function desenharForm() {
  $('#erroForm').hidden = true;
  const fs = porFazenda([...marcados]), aba = f.aba, cs = selecionados(), varios = marcados.size > 1;
  $('#resumoForm').innerHTML = fs.map(z => `<strong>${esc(z.nome)}</strong><br>${z.ts.length > 1 ? 'Talhões' : 'Talhão'} ${z.ts.map(t => esc(t.n)).join(', ')} (${num(areaDe(z.ts))} ha)`).join('<br>');
  $('#gOnde').hidden = !varios;
  $('#onde').innerHTML = fs.map(z => `${fs.length > 1 ? `<p class="fino">${esc(z.nome)}</p>` : ''}<div class="fichas talhoes">${z.ts.map(t => `<button data-c="${esc(t.c)}" aria-pressed="${cs.includes(t.c)}" aria-label="Talhão ${esc(t.n)}">${esc(t.n)}</button>`).join('')}</div>`).join('')
    + (cs.length < marcados.size ? '<button data-todos>Selecionar todos</button>' : marcados.size > 2 ? '<button data-nenhum>Tirar a seleção</button>' : '');
  $('#tipos').innerHTML = Object.entries(CATALOGO).map(([k, v]) => { const n = new Set([...f.marcas.values()].filter(m => m.tipo === k && cs.includes(m.c)).map(m => m.item)).size; return `<button data-v="${k}" aria-pressed="${k === aba}">${v.nome}${n ? ` (${n})` : ''}</button>`; }).join('');
  $('#gItens').hidden = !aba;
  const cheios = aba ? itensCheios() : [];
  if (aba) {
    const nomes = talhoesDe(cs).sort(ordemTalhao).map(t => t.n);
    $('#rotItens').textContent = `${CATALOGO[aba].nome}: ` + (!varios ? 'qual? Pode marcar mais de um' : !cs.length ? 'selecione os talhões primeiro' : cs.length === 1 ? `só no talhão ${nomes[0]}` : cs.length <= 6 ? `nos talhões ${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}` : `nos ${cs.length} talhões selecionados`);
    $('#itens').innerHTML = unicos([...CATALOGO[aba].itens, 'Outro', ...itensDoTipo()]).map(i => {
      const tem = marcasDe(i), parte = tem.length > 0 && tem.length < cs.length;
      const so = parte ? ` (${tem.length > 2 ? `${tem.length} de ${cs.length}` : textoTalhoes(talhoesDe(tem.map(m => m.c)))})` : '';
      return `<button data-v="${esc(i)}" aria-pressed="${parte ? 'mixed' : tem.length > 0}">${esc(rotulo(i) + so)}</button>`;
    }).join('');
  }
  $('#cartoes').hidden = !cheios.length;
  $('#cartoes').innerHTML = (cheios.length > 1 ? cartao('', cheios.flatMap(marcasDe), `Mesmo nível para ${cheios.map(rotulo).join(', ')}`) : '') + cheios.map(i => cartao(i, marcasDe(i), rotulo(i))).join('');
  $('#gAerea').hidden = aba !== DANINHA || !cheios.length;
  seg('#aerea', [['SIM', 'Sim'], ['NÃO', 'Não']], comum(cs.map(c => f.aerea[c] || '')));
  seg('#cana', [['Cana planta', 'Planta'], ['Cana soca', 'Soca']], f.cana);
  desenharAnotado();
}
function desenharAnotado() {
  const pontos = pontosDasMarcas(), fs = porFazenda([...marcados]), sem = new Set(semProblema()), linha = (ts, texto) => `<p><strong>${esc(textoTalhoes(ts))}:</strong> ${esc(texto)}</p>`;
  $('#gAnotado').hidden = !pontos.length;
  $('#anotado').innerHTML = fs.map(z => (fs.length > 1 ? `<p class="fino">${esc(z.nome)}</p>` : '')
    + pontos.map(p => { const ts = z.ts.filter(t => p.talhoes.includes(t.c)); return ts.length ? linha(ts, textoPonto(p)) : ''; }).join('')
    + (z.ts.some(t => sem.has(t.c)) ? linha(z.ts.filter(t => sem.has(t.c)), 'nada anotado ainda') : '')).join('');
  $('#salvar').textContent = marcados.size > 1 ? `Salvar nos ${marcados.size} talhões` : 'Salvar';
}
function mostrarErro(e) { $('#erroForm').textContent = e; $('#erroForm').hidden = !e; }
function abrirForm() {
  // Talhão desmarcado no mapa sai também do que já estava anotado.
  const antes = f.marcas.size;
  for (const [k, m] of f.marcas) if (!marcados.has(m.c)) f.marcas.delete(k);
  if (f.marcas.size < antes) avisar('Tirei o que estava anotado nos talhões desmarcados.');
  f.sel = null;
  const u = JSON.parse(localStorage.ultimo || 'null')?.itens, b = $('#repetir');
  b.hidden = !u || !!f.id || !!f.marcas.size;
  if (u) {
    b.textContent = `Igual ao último: ${u.map(x => rotulo(x.item)).join(', ')}`;
    b.onclick = () => { for (const c of marcados) for (const { aerea, ...x } of u) { anotar({ c, ...x }); if (aerea) f.aerea[c] = aerea; } f.aba = u[0].tipo; b.hidden = true; desenharForm(); };
  }
  $('#obs').value = f.obs;
  $('#tituloForm').textContent = f.id ? 'Corrigir lançamento' : 'O que você viu?';
  desenharForm(); desenharFotos();
  $('#form').hidden = false; $('#form .corpo').scrollTop = 0;
}

// Procura o que falta e já deixa selecionados os talhões e o tipo onde falta.
function falta() {
  if (!f.marcas.size) return 'Marque pelo menos um problema.';
  const ms = [...f.marcas.values()], incompleta = m => m.item === 'Outro' ? !m.det.trim() : m.tipo === DANINHA && !m.nt && !m.nc;
  const m = ms.find(incompleta) || ms.find(x => x.tipo === DANINHA && !x.nt && !x.nc);
  let cs = semProblema(), e = '';
  if (m) {
    const semDet = incompleta(m) && m.item === 'Outro';
    cs = ms.filter(x => x.tipo === m.tipo && x.item === m.item && (semDet ? !x.det.trim() : !x.nt && !x.nc)).map(x => x.c);
    f.aba = m.tipo;
    e = semDet ? 'escreva qual é o outro problema.' : `marque o nível de ${rotulo(m.item)} no talhão ou no carreador.`;
  } else if (cs.length) e = 'nada anotado. Marque o problema ou tire o talhão no mapa.';
  if (!e) return '';
  f.sel = new Set(cs);
  desenharForm();
  (m ? [...document.querySelectorAll('#cartoes [data-item]')].find(x => x.dataset.item === m.item) : $('#gOnde')).scrollIntoView({ block: 'start' });
  const ts = talhoesDe(cs).sort(ordemTalhao);
  return `${ts.length > 6 ? `${ts.length} talhões` : textoTalhoes(ts)}: ${e}`;
}
async function salvar() {
  f.obs = $('#obs').value.trim();
  const e = falta();
  mostrarErro(e);
  if (e) return;
  const pontos = pontosDasMarcas();
  const perto = gps && marcados.has(talhaoEm(...gps, 300)?.c) ? gps : null;
  const oc = { id: f.id || crypto.randomUUID(), data: f.data || agora(), quem: localStorage.quem || '', tipo: pontos[0].tipo, itens: itensDe(pontos), talhoes: [...marcados].map(c => ({ c })), nt: '', nc: '', aerea: '', pontos, cana: f.cana, obs: f.obs, fotos: f.fotos.map(x => x.id), local: f.local || perto, pend: NUVEM ? 1 : 0, rev: novaRev() };
  $('#salvar').disabled = true;
  try {
    await dbSalvar(oc, f.fotos.filter(x => x.nova).map(({ id, blob }) => ({ id, blob })), fotosApagar);
  } catch {
    mostrarErro('Não consegui salvar. Veja se o aparelho tem espaço livre e toque em Salvar de novo.');
    return;
  } finally { $('#salvar').disabled = false; }
  // Só dá para repetir quando todos os talhões ficaram iguais.
  if (pontos.every(p => p.talhoes.length === marcados.size)) localStorage.ultimo = JSON.stringify({ itens: pontos.flatMap(({ tipo, itens, nt, nc, aerea, det }) => itens.map(item => ({ tipo, item, nt, nc, aerea, det }))) });
  else localStorage.removeItem('ultimo');
  ultimaOc = oc;
  const n = itensDe(pontos).length, ts = marcados.size;
  $('#tituloPronto').textContent = `Salvo: ${n > 1 ? `${n} problemas` : '1 problema'} em ${ts} ${ts > 1 ? 'talhões' : 'talhão'}`;
  $('#msg').textContent = mensagem(oc);
  $('#form').hidden = true; $('#pronto').hidden = false;
  await mostrarLancados();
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
    await abrirLista(); await mostrarLancados(); sincronizar();
    return avisar('Lançamento apagado.', 'Desfazer', async () => { await dbSalvar({ ...oc, pend: NUVEM ? 1 : 0, rev: novaRev() }, fotos); await mostrarLancados(); sincronizar(); if (!$('#lancados').hidden) abrirLista(); });
  }
  recomecar();
  const pontos = pontosDe(oc), marcar1 = oc.talhoes.map(t => t.c).filter(c => talhoes.has(c));
  f = { ...vazio(), id: oc.id, data: oc.data, cana: oc.cana || '', obs: oc.obs, local: oc.local, fotos: fotos.map(x => ({ ...x, url: URL.createObjectURL(x.blob) })) };
  f.aba = pontos[0]?.tipo || '';
  for (const { tipo, itens, nt, nc, aerea, det, talhoes: cs } of pontos) for (const c of cs) for (const item of itens) {
    const ja = f.marcas.get(chave(c, tipo, item)); // mesmo item duas vezes no talhão: junta, para não perder o detalhe
    anotar({ c, tipo, item, nt: pior(nt, ja?.nt), nc: pior(nc, ja?.nc), det: unicos([ja?.det, det].filter(Boolean)).join(', ') });
    if (aerea) f.aerea[c] ||= aerea;
  }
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
$('#ultimo').onclick = verUltimo;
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
aoTocar('#tipos', b => { f.aba = b.dataset.v; desenharForm(); });
// O que se marca vale para os talhões selecionados; o que já estava nos outros não muda.
aoTocar('#itens', b => {
  const item = b.dataset.v, cs = selecionados(), tem = marcasDe(item);
  if (!cs.length) return mostrarErro('Selecione em quais talhões está o problema.');
  $('#repetir').hidden = true;
  if (tem.length === cs.length) {
    const este = f;
    tem.forEach(m => f.marcas.delete(chave(m.c, m.tipo, m.item)));
    f.abertos.delete(item);
    if (tem.some(m => m.nt || m.nc || m.det)) avisar(`${rotulo(item)}: tirei.`, 'Desfazer', () => { if (f === este) { tem.forEach(anotar); desenharForm(); } });
  } else {
    const [nt, nc, det] = ['nt', 'nc', 'det'].map(k => comum(tem.map(m => m[k])) ?? '');
    cs.filter(c => !tem.some(m => m.c === c)).forEach(c => anotar({ c, tipo: f.aba, item, nt, nc, det }));
  }
  desenharForm();
});
const marcasDoCartao = el => { const i = el.closest('[data-item]').dataset.item; return i ? marcasDe(i) : itensCheios().flatMap(marcasDe); };
aoTocar('#cartoes', b => {
  const ms = marcasDoCartao(b), k = b.parentElement.dataset.k, v = b.dataset.v;
  if ('abrir' in b.dataset) f.abertos.add(b.closest('[data-item]').dataset.item);
  else if (k === 'det') { const todas = ms.every(m => palavras(m.det).includes(v)); ms.forEach(m => { const l = palavras(m.det).filter(i => i !== v); m.det = (todas ? l : [...l, v]).join(', '); }); }
  else { const tirar = ms.every(m => m[k] === v); ms.forEach(m => { m[k] = tirar ? '' : v; }); }
  desenharForm();
});
$('#cartoes').addEventListener('input', e => { marcasDoCartao(e.target).forEach(m => { m.det = e.target.value; }); desenharAnotado(); });
aoTocar('#aerea', b => { const cs = selecionados(), v = b.dataset.v, tirar = cs.every(c => f.aerea[c] === v); cs.forEach(c => { f.aerea[c] = tirar ? '' : v; }); desenharForm(); });
aoTocar('#cana', b => { f.cana = f.cana === b.dataset.v ? '' : b.dataset.v; desenharForm(); });
aoTocar('#onde', b => {
  if ('todos' in b.dataset) f.sel = null;
  else if ('nenhum' in b.dataset) f.sel = new Set();
  else { const s = new Set(selecionados()), c = b.dataset.c; s.has(c) ? s.delete(c) : s.add(c); f.sel = s; }
  const y = [...document.querySelectorAll('#onde .talhoes')].map(x => x.scrollTop);
  desenharForm();
  document.querySelectorAll('#onde .talhoes').forEach((x, i) => { x.scrollTop = y[i]; });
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
  if (estado === 'ok' && mapa) buscarLancados();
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
  mapa = criarMapa('mapa', c => ultimos.has(c) ? `<i style="background:${corDoUltimo(c)}">✓</i>` : '');
  pontosNoMapa = L.layerGroup();
  for (const t of talhoes.values()) if (t.centro) camadas.set(t.c, L.polygon(t.g, estiloTalhao(t.c)).on('click', () => alternar(t.c)).addTo(mapa));
  mapa.on('zoomend', () => {
    const z = mapa.getZoom(), antes = longe + muitoLonge;
    longe = z < 13; muitoLonge = z < 11;
    if (longe + muitoLonge !== antes) for (const c of camadas.keys()) pintar(c);
    // De perto o sinal vai junto do número do talhão.
    z < 14 ? pontosNoMapa.addTo(mapa) : pontosNoMapa.remove();
    pontosNoMapa.eachLayer(p => p.setRadius(raioDoPonto()));
  });
  mapa.fitBounds(limites([...talhoes.values()]));
  painel();
  if (NUVEM) await abrirRecebidas().catch(() => {});
  await mostrarLancados();
  navigator.storage?.persist?.();
  if (localStorage.quem) iniciarGps(); else $('#quem').hidden = false;
  sincronizar();
})();
