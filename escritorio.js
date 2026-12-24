'use strict';
let todas = [], historico = [], avisoRede = '', visao = '', ocs = [];
const F = { periodo: 'tudo', de: '', ate: '', tipo: '', item: '', unidade: '', faz: '' }; // filtro do painel, do mapa e do relatório
const MODOS = [['nivel', 'Nível'], ['vezes', 'Quantas vezes']], LISTA_METRICAS = Object.entries(METRICAS).map(([k, v]) => [k, v[0]]);

// ---------- peças de tela ----------
const opcoes = (el, lista, atual) => { el.innerHTML = lista.map(([v, r]) => `<option value="${esc(v)}"${v === atual ? ' selected' : ''}>${esc(r)}</option>`).join(''); };
const botoes = (sel, lista, atual) => { $(sel).innerHTML = lista.map(([v, r, i]) => `<button data-v="${esc(v)}" aria-pressed="${v === atual}">${i ? ic(i) : ''}${esc(r)}</button>`).join(''); };
const aoClicar = (sel, dado, fn) => $(sel).addEventListener('click', e => { const b = e.target.closest(`[data-${dado}]`); if (b) fn(b.dataset[dado], b); });
const itensDoTipo = tipo => [['', 'Todos'], ...itensDe(todas.flatMap(o => o.pts).filter(p => !tipo || p.tipo === tipo)).map(i => [i, rotulo(i)]).sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'))];
const TIPOS = [['', 'Todos', 'todos'], ...Object.entries(CATALOGO).map(([k, v]) => [k, v.curto, v.icone])];

// ---------- filtros ----------
function mudar(novo) {
  Object.assign(F, novo);
  if (novo.periodo) semana = null;
  foco = null; parar(); aberta = null; limite = 100; linhas = 40;
  aplicar();
}
const aplicar = () => { filtrar(); desenhar(); };
function filtrar() {
  if (F.periodo !== 'datas') [F.de, F.ate] = datasDe(F.periodo); // refaz sempre: a página pode ficar aberta de um dia para o outro
  ocs = consultar(F);
  botoes('#tipos', TIPOS, F.tipo);
  opcoes($('#periodo'), [...PERIODOS(), ['datas', 'Escolher datas']], F.periodo);
  opcoes($('#item'), itensDoTipo(F.tipo), F.item);
  $('#de').value = F.de; $('#ate').value = F.ate; $('#unidade').value = F.unidade;
  if (document.activeElement !== $('#faz')) $('#faz').value = F.faz;
  $('#limpar').hidden = !(F.tipo || F.item || F.unidade || F.faz || F.periodo !== 'tudo');
  $('#filtros').querySelectorAll('[data-so-datas]').forEach(e => { e.hidden = F.periodo !== 'datas'; });
  $('#resumoFiltro').textContent = [F.periodo === 'datas' ? textoPeriodo(F.de, F.ate) : PERIODOS().find(p => p[0] === F.periodo)[1], F.item && rotulo(F.item), F.unidade, F.faz].filter(Boolean).join(', ');
}
function desenhar() {
  $('#dica').hidden = true;
  const nada = !ocs.length && (visao === 'painel' || visao === 'relatorio' && modelo !== 'comp');
  $('#espera').hidden = !nada; $('#espera').textContent = 'Nenhuma ocorrência com esses filtros.';
  for (const v of Object.keys(TELAS)) $('#v-' + v).hidden = v !== visao || nada && v === 'painel';
  document.body.dataset.visao = visao; document.body.dataset.modelo = modelo;
  TELAS[visao]();
}
function ir(v) {
  if (visao === 'mapa' && v !== 'mapa') parar();
  visao = TELAS[v] ? v : 'painel';
  history.replaceState(null, '', '#' + visao);
  document.querySelectorAll('#abas button').forEach(b => b.dataset.v === visao ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  desenhar();
  $('#conteudo').scrollTop = 0;
}
aoClicar('#abas', 'v', ir);
aoClicar('#tipos', 'v', v => mudar({ tipo: v, item: '' }));
$('#periodo').onchange = e => mudar({ periodo: e.target.value });
$('#de').onchange = e => mudar({ periodo: 'datas', de: e.target.value || F.de, ate: e.target.value > F.ate ? e.target.value : F.ate });
$('#ate').onchange = e => mudar({ periodo: 'datas', ate: e.target.value || F.ate, de: e.target.value && e.target.value < F.de ? e.target.value : F.de });
$('#item').onchange = e => mudar({ item: e.target.value });
$('#unidade').onchange = e => mudar({ unidade: e.target.value });
let tFaz;
$('#faz').oninput = e => { clearTimeout(tFaz); tFaz = setTimeout(() => mudar({ faz: e.target.value }), 250); };
$('#limpar').onclick = () => { $('#faz').value = ''; mudar({ periodo: 'tudo', tipo: '', item: '', unidade: '', faz: '' }); };
$('#verCampos').onclick = e => e.currentTarget.setAttribute('aria-expanded', $('#filtros').classList.toggle('abertos'));

// ---------- painel ----------
let metrica = 'oc', semana = null, tabela = 'faz', linhas = 40;
const ordem = { faz: [2, -1], tal: [3, -1], oc: [0, -1] };
const porSemana = () => semana ?? diasEntre(F.de, F.ate) <= 120; // período curto já abre por semana
const kpi = (icone, nome, valor, sub, cor = '') => `<article class="kpi"${cor ? ` style="--n:var(--${cor})"` : ''}><span>${ic(icone)}${nome}</span><strong>${valor}</strong><em>${sub}</em></article>`;

function desenharPainel() {
  if (!ocs.length) return;
  const r = resumir(ocs), nome = F.tipo || F.item ? nomeDoFiltro(F) : '', partes = dividir(F.de, F.ate, porSemana()), dados = evolucao(ocs, partes, metrica);
  // Compara com o mesmo período do ano anterior, porque o mato e a praga seguem a época do ano.
  const antes = { ...F, de: mover(F.de, 0, -12), ate: mover(F.ate, 0, -12) }, a = diasEntre(F.de, F.ate) <= 366 && antes.ate > todas.at(-1).data ? resumir(consultar(antes)) : null;
  const sub = (v, u = '') => a ? `um ano antes: ${inteiro(v)}${u}` : '&nbsp;', dias = diasEntre(r.ultima.slice(0, 10), hoje());
  $('#kpis').innerHTML = kpi('lista', 'Ocorrências', inteiro(r.n), sub(a?.n)) + kpi('todos', 'Talhões', inteiro(r.talhoes.size), sub(a?.talhoes.size)) + kpi('area', 'Área com problema', `${inteiro(r.area)} ha`, sub(a?.area, ' ha'))
    + kpi('casa', 'Fazendas', inteiro(r.fazendas.size), sub(a?.fazendas.size)) + kpi('alerta', 'Nível alto', inteiro(r.nivel.ALTO), sobreNivel(r), 'alto')
    + kpi('calendario', 'Última vistoria', dataBr(r.ultima.slice(0, 10)), dias < 0 ? 'data à frente de hoje' : !dias ? 'hoje' : dias === 1 ? 'ontem' : `há ${inteiro(dias)} dias`);

  $('#tituloEvo').textContent = `Evolução: ${nome ? nome.toLowerCase() : 'todos os tipos'}`;
  $('#datasEvo').textContent = textoPeriodo(F.de, F.ate);
  botoes('#metrica', LISTA_METRICAS, metrica);
  botoes('#passo', [['mes', 'Mês'], ['semana', 'Semana']], porSemana() ? 'semana' : 'mes');
  $('#evolucao').innerHTML = colunas(partes, dados, { w: $('#evolucao').clientWidth, h: 280, metrica, titulo: `${METRICAS[metrica][0]} ao longo do tempo`, tocavel: true });
  $('#legendaEvo').innerHTML = legendaNiveis(r.nivel);
  $('#numerosEvo').innerHTML = `<table><thead><tr><th>${porSemana() ? 'Semana' : 'Mês'}</th>${NIVEIS_TODOS.map(n => `<th class="n">${n[1]}</th>`).join('')}<th class="n">Total</th></tr></thead><tbody>${partes.map((p, i) => `<tr><td>${p.nome}</td>${NIVEIS_TODOS.map(([k]) => `<td class="n">${inteiro(dados[i][k])}</td>`).join('')}<td class="n"><strong>${inteiro(dados[i].total)}</strong></td></tr>`).join('')}</tbody></table>`;

  const fs = resumoFazendas(ocs);
  $('#tituloRanking').textContent = F.item ? `Fazendas com mais ${rotulo(F.item)}` : 'Problemas mais comuns';
  $('#ranking').innerHTML = F.item ? barras(fs.slice(0, 10).map(x => [x.nome, x.n, undefined, x.cod]), { dado: 'faz' }) : barras(maiores(r.itens).slice(0, 10), { dado: 'item' });

  $('#qLinha').hidden = r.fazendas.size !== 1;
  if (r.fazendas.size === 1) {
    const w = $('#linha').clientWidth, n = unicos(ocs.map(o => o.data.slice(0, 10))).length;
    $('#tituloLinha').textContent = `Linha do tempo: ${fs[0].nome}`;
    $('#linha').innerHTML = linhaDoTempo(ocs, Math.max(w, 138 + n * PASSO_DIA)); $('#legendaLinha').innerHTML = legendaNiveis(r.nivel);
  }

  // Quadros pequenos: escolhem o tipo e, com o tipo escolhido, o problema.
  const base = F.item ? consultar({ ...F, item: '' }) : ocs, series = seriesPorTipo(base, F).slice(0, 8), w4 = innerWidth > 1180 ? 4 : 2;
  $('#tituloQuadros').textContent = F.tipo ? `Evolução por problema: ${CATALOGO[F.tipo].nome.toLowerCase()}` : 'Evolução por tipo';
  $('#dicaQuadros').textContent = 'Toque num quadro para ver só ele. Cada um tem a própria escala.';
  $('#voltarTipo').hidden = !F.tipo;
  $('#quadros').innerHTML = series.map(x => `<button class="mini-quadro" data-v="${esc(x.v)}" aria-pressed="${x.v === F.item}">${miniQuadro(x, partes, Math.floor(($('#quadros').clientWidth || 600) / w4) - (innerWidth > 760 ? 38 : 30))}</button>`).join('');
  desenharTabela(fs);
}
aoClicar('#metrica', 'v', v => { metrica = v; desenharPainel(); });
aoClicar('#passo', 'v', v => { semana = v === 'semana'; foco = null; desenharPainel(); });
aoClicar('#evolucao', 'parte', v => { foco = v; ir('mapa'); });
aoClicar('#quadros', 'v', v => mudar(F.tipo ? { item: v === F.item ? '' : v } : { tipo: v, item: '' }));
$('#voltarTipo').onclick = () => mudar({ tipo: '', item: '' });
aoClicar('#ranking', 'item', escolherItem);
aoClicar('#ranking', 'faz', v => mudar({ faz: v }));
// Problema que só existe num tipo já leva o tipo junto.
function escolherItem(item) { const ts = unicos(todas.flatMap(o => o.pts).filter(p => p.itens.includes(item)).map(p => p.tipo)); mudar({ item, tipo: ts.length === 1 ? ts[0] : F.tipo }); }

// Cada coluna: título, valor para ordenar, é número?, como mostrar.
const TABELAS = {
  faz: { nome: 'Fazendas', colunas: [['Fazenda', x => x.nome, 0, x => `<strong>${esc(x.nome)}</strong> <span class="fino">${esc(x.cod)}</span>`], ['Dias de vistoria', x => x.dias.size, 1], ['Ocorrências', x => x.n, 1], ['Talhões', x => x.cs.size, 1], ['Área (ha)', x => x.area, 1], ['Nível alto', x => x.alto, 1], ['Mais comum', x => rotulo(x.comum)], ['Última', x => x.ultima, 1, x => dataBr(x.ultima.slice(0, 10))]],
    acoes: x => `<button class="mini" data-mapa="${esc(x.cod)}">Mapa</button><button class="mini" data-rel="${esc(x.cod)}">Relatório</button>` },
  tal: { nome: 'Talhões', colunas: [['Fazenda', x => x.t.nomeFaz], ['Talhão', x => x.t.n, 0, x => `<strong>${esc(x.t.n)}</strong>`], ['Área (ha)', x => x.t.area, 1], ['Vistorias', x => x.ocs.size, 1], ['Último nível', x => x.nivel, 0, x => sinal(x.nivel)], ['Problemas da última', x => [...x.itens].map(rotulo).join(', ')], ['Última', x => x.oc.data, 1, x => dataBr(x.oc.data.slice(0, 10))]],
    acoes: x => `<button class="mini" data-talhao="${esc(x.t.c)}">Mapa</button>` },
  oc: { nome: 'Lançamentos', colunas: [['Data', x => x.data, 0, x => dataBr(x.data)], ['Fazenda', x => porFazenda(chavesDe(x.vis)).map(z => z.nome).join(', ')], ['Talhões', x => porFazenda(chavesDe(x.vis)).map(z => faixas(z.ts)).join('; ')], ['Problemas', x => itensDe(x.vis).map(rotulo).join(', ')], ['Nível', x => pior(...x.vis.map(nivelDe)), 0, x => sinal(pior(...x.vis.map(nivelDe)))], ['Quem lançou', x => x.quem || ''], ['Fotos', x => x.fotos.length, 1, x => x.fotos.length || '']],
    acoes: x => `<button class="mini" data-oc="${esc(x.id)}">Mapa</button>` },
};
function desenharTabela(fs = resumoFazendas(ocs)) {
  const t = TABELAS[tabela], [col, sentido] = ordem[tabela], valor = t.colunas[col][1];
  const dados = tabela === 'faz' ? fs : tabela === 'oc' ? [...ocs] : [...porTalhao(ocs)].map(([c, u]) => ({ ...u, t: talhoes.get(c) }));
  dados.sort((a, b) => { const x = valor(a), y = valor(b); return sentido * (typeof x === 'number' ? x - y : x.localeCompare(y, 'pt-BR', { numeric: true })); });
  $('#abasTabela').innerHTML = Object.entries(TABELAS).map(([k, x]) => `<button data-v="${k}" aria-pressed="${k === tabela}">${x.nome}</button>`).join('');
  $('#tabela').innerHTML = `<table><thead><tr>${t.colunas.map(([r, , n], i) => `<th class="${n ? 'n' : ''}"${i === col ? ` aria-sort="${sentido > 0 ? 'ascending' : 'descending'}"` : ''}><button data-ordem="${i}">${r}${i === col ? (sentido > 0 ? ' ↑' : ' ↓') : ''}</button></th>`).join('')}<th></th></tr></thead><tbody>${dados.slice(0, linhas).map(x => `<tr>${t.colunas.map(([, v, n, h]) => `<td class="${n ? 'n' : ''}">${h ? h(x) : n ? inteiro(v(x)) : esc(v(x))}</td>`).join('')}<td class="acoes-tabela">${t.acoes(x)}</td></tr>`).join('')}</tbody></table>${dados.length > linhas ? `<button data-mais>Mostrar mais (${inteiro(dados.length - linhas)})</button>` : ''}`;
}
aoClicar('#abasTabela', 'v', v => { tabela = v; linhas = 40; desenharTabela(); });
aoClicar('#tabela', 'ordem', v => { const o = ordem[tabela], c = +v; ordem[tabela] = o[0] === c ? [c, -o[1]] : [c, TABELAS[tabela].colunas[c][2] ? -1 : 1]; desenharTabela(); });
aoClicar('#tabela', 'mais', () => { linhas += 100; desenharTabela(); });
aoClicar('#tabela', 'rel', v => { modelo = 'faz'; escolhidas = new Set([v]); ir('relatorio'); });
aoClicar('#tabela', 'mapa', v => { foco = null; ir('mapa'); enquadrar(mapas.principal, fazendas.get(v).talhoes); });
aoClicar('#tabela', 'talhao', v => { foco = aberta = null; ir('mapa'); enquadrar(mapas.principal, [talhoes.get(v)]); abrirDoTalhao(v); });
aoClicar('#tabela', 'oc', v => { foco = aberta = null; ir('mapa'); abrir(v); });

// ---------- mapas ----------
const mapas = {}, RAMPA = [[1, '#ec85be', '1 vez'], [2, '#d8499b', '2 ou 3 vezes'], [4, '#a81f6d', '4 a 6 vezes'], [7, '#6b1045', '7 ou mais']];
const corVezes = n => RAMPA.findLast(r => n >= r[0])[1];
function criarMapaDe(nome, id, clique) {
  const m = criarMapa(id), x = mapas[nome] = { m, camadas: new Map(), ocs: [], modo: 'nivel' };
  for (const t of talhoes.values()) if (t.centro) { const c = L.polygon(t.g, { weight: .6 }).addTo(m); if (clique) c.on('click', () => clique(t.c)); x.camadas.set(t.c, c); }
  m.on('zoomend', () => { if (m.getZoom() >= 13 !== x.perto) pintar(x); });
  return x;
}
// Cor da vistoria mais recente ou de quantas vezes o talhão apareceu.
function pintar(x) {
  const ts = porTalhao(x.ocs);
  x.perto = x.m.getZoom() >= 13; // de longe, contorno da própria cor: o branco esconderia o talhão
  for (const [c, l] of x.camadas) {
    const u = ts.get(c);
    const cor = u && (x.modo === 'vezes' ? corVezes(u.ocs.size) : COR[u.nivel]);
    l.setStyle(u ? { stroke: true, color: x.perto ? '#fff' : cor, weight: x.perto ? 1.5 : 2.5, fillColor: cor, fillOpacity: x.perto ? .78 : 1 } : { stroke: x.perto, color: '#fff', weight: .6, fillOpacity: x.perto ? .08 : .45, ...COR_TALHAO });
  }
  return ts;
}
const enquadrar = (x, ts) => { const b = limites(ts); if (b) x.m.fitBounds(b, { padding: [30, 30], maxZoom: 16, animate: false }); };
// Abre mostrando os talhões com registro. Depois, só se mexe quando a fazenda ou a unidade do filtro muda.
function reenquadrar(x, ocs) {
  const q = `${F.faz}|${F.unidade}`, ts = talhoesDe(unicos(ocs.flatMap(o => o.vis.flatMap(p => p.talhoes)))), primeira = x.quadro === undefined;
  if (x.quadro === q || !ts.length && !primeira) return;
  x.quadro = q; enquadrar(x, limites(ts) ? ts : [...talhoes.values()]);
}
const legendaMapa = modo => modo === 'vezes' ? '<strong>Vistorias com problema</strong>' + RAMPA.map(r => `<span><i style="background:${r[1]}"></i>${r[2]}</span>`).join('') : '<strong>Último registro</strong>' + NIVEIS_TODOS.map(([k, r]) => `<span><i style="background:${COR[k]}"></i>${r}</span>`).join('');

let aberta = null, limite = 100, urls = [], foco = null, tocando = 0, noMapa = [];
function desenharMapa() {
  const x = mapas.principal || criarMapaDe('principal', 'mapa', abrirDoTalhao), partes = dividir(F.de, F.ate, porSemana()), parte = partes.find(p => p.id === foco);
  x.m.invalidateSize();
  noMapa = x.ocs = parte ? ocs.filter(o => parteDe(partes, o.data) === foco) : ocs;
  reenquadrar(x, ocs);
  pintar(x);
  const r = resumir(noMapa);
  botoes('#modo', MODOS, x.modo); $('#legenda').innerHTML = legendaMapa(x.modo);
  $('#resumo').innerHTML = `<strong>${plural(r.n, 'ocorrência', 'ocorrências')}</strong><p class="fino">${plural(r.talhoes.size, 'talhão', 'talhões')}, ${inteiro(r.area)} ha, ${plural(r.fazendas.size, 'fazenda', 'fazendas')}</p>`;
  $('#tempo').innerHTML = colunas(partes, evolucao(ocs, partes, 'oc'), { w: $('#tempo').clientWidth, h: 66, mini: true, foco, tocavel: true, titulo: 'Linha do tempo' });
  $('#tempoTitulo').textContent = parte ? parte.nome[0].toUpperCase() + parte.nome.slice(1) : 'Período todo';
  $('#tempoDetalhe').textContent = parte ? plural(r.n, 'ocorrência', 'ocorrências') : 'Toque numa coluna ou no play';
  $('#tempoTodo').hidden = !parte;
  $('#tocar').innerHTML = ic(tocando ? 'pausar' : 'tocar'); $('#tocar').setAttribute('aria-label', tocando ? 'Parar' : 'Passar o tempo no mapa');
  desenharLista();
}
function desenharLista() {
  $('#lista').innerHTML = noMapa.slice(0, limite).map(oc => `<button class="oc" data-id="${esc(oc.id)}" aria-expanded="${oc.id === aberta}" style="--n:${COR[pior(...oc.vis.map(nivelDe))]}"><strong>${esc(itensDe(oc.vis).map(rotulo).join(', ') || CATALOGO[oc.vis[0].tipo].nome)}</strong>
    ${porFazenda(chavesDe(oc.vis)).map(z => `<span>${esc(z.nome)}: ${z.ts.length > 1 ? 'talhões' : 'talhão'} ${esc(faixas(z.ts))}</span>`).join('')}
    <span class="fino">${dataBr(oc.data)}${oc.quem ? ', ' + esc(oc.quem) : ''}${oc.fotos.length ? `, ${plural(oc.fotos.length, 'foto', 'fotos')}` : ''}</span></button>${oc.id === aberta ? '<div class="aberta" id="aberta"></div>' : ''}`).join('')
    + (noMapa.length > limite ? '<div class="aberta"><button data-mais>Mostrar mais</button></div>' : '') || '<p style="padding:16px">Nenhuma ocorrência com esses filtros.</p>';
}
async function abrir(id, irAoMapa = true) {
  aberta = aberta === id ? null : id;
  urls.forEach(URL.revokeObjectURL); urls = [];
  const i = noMapa.findIndex(o => o.id === id);
  if (i >= limite) limite = i + 20;
  desenharLista();
  if (!aberta || i < 0) return;
  const oc = noMapa[i];
  if (irAoMapa) enquadrar(mapas.principal, talhoesDe(chavesDe(oc.vis)));
  const fotos = (await Promise.all(oc.fotos.map(blobDaFoto))).filter(Boolean);
  if (aberta !== id || !$('#aberta')) return;
  urls = fotos.map(x => URL.createObjectURL(x));
  $('#aberta').innerHTML = `${urls.length ? `<div class="fotos">${urls.map((u, n) => `<a href="${u}" target="_blank"><img src="${u}" alt="Foto ${n + 1}"></a>`).join('')}</div>` : ''}<pre class="msg">${balao(oc)}</pre><button class="zap" data-zap>${ic('conversa')}Enviar no WhatsApp</button>`;
  $(`#lista [data-id="${CSS.escape(id)}"]`).scrollIntoView({ block: 'nearest' });
}
function abrirDoTalhao(c) { const u = porTalhao(noMapa).get(c); if (u && aberta !== u.oc.id) abrir(u.oc.id, false); }
aoClicar('#lista', 'id', id => abrir(id));
aoClicar('#lista', 'mais', () => { limite += 100; desenharLista(); });
aoClicar('#lista', 'zap', () => enviarWhatsApp(noMapa.find(o => o.id === aberta)));
aoClicar('#modo', 'v', v => { mapas.principal.modo = v; desenharMapa(); });

// Linha do tempo do mapa: tocar numa coluna mostra só aquele mês; o play passa um por um.
function focar(id) { foco = id; aberta = null; limite = 100; desenharMapa(); }
function parar() { clearTimeout(tocando); tocando = 0; }
aoClicar('#tempo', 'parte', v => { parar(); focar(v === foco ? null : v); });
$('#tempoTodo').onclick = () => { parar(); focar(null); };
$('#tocar').onclick = () => {
  if (tocando) { parar(); return desenharMapa(); }
  const partes = dividir(F.de, F.ate, porSemana()), vazios = semLancamento(partes), fila = partes.filter((p, i) => !vazios[i]).map(p => p.id);
  let i = fila.indexOf(foco);
  if (i === fila.length - 1) i = -1;
  const passo = () => { if (++i >= fila.length) { parar(); return desenharMapa(); } tocando = setTimeout(passo, 1400); focar(fila[i]); };
  passo();
};

// ---------- comparação ----------
const C = { a: { periodo: 'ano', de: '', ate: '', tipo: '', item: '' }, b: { periodo: 'ano-antes', de: '', ate: '', tipo: '=', item: '' } };
let metricaC = 'oc', modoC = 'nivel', copiado = false;
function lados() {
  const { a, b } = C, [de, ate] = a.periodo === 'datas' ? [a.de, a.ate] : datasDe(a.periodo), dias = diasEntre(de, ate) + 1, p = b.periodo, comuns = { unidade: F.unidade, faz: F.faz };
  const [de2, ate2] = p === 'datas' ? [b.de, b.ate] : p === 'igual' ? [de, ate] : p === 'ano-antes' ? [mover(de, 0, -12), mover(ate, 0, -12)] : p === 'anterior' ? [mover(de, -dias), mover(de, -1)] : datasDe(p);
  return [{ de, ate, tipo: a.tipo, item: a.item, ...comuns }, { de: de2, ate: ate2, tipo: b.tipo === '=' ? a.tipo : b.tipo, item: b.tipo === '=' ? a.item : b.item, ...comuns }];
}
function nomePeriodo(de, ate) {
  const a = +de.slice(0, 4);
  if (de === `${a}-01-01` && ate === `${a}-12-31`) return String(a);
  if (de === `${a}-04-01` && ate === `${a + 1}-03-31`) return nomeSafra(a);
  if (de.endsWith('01') && ate === mover(mover(de, 0, 1), -1)) return `${MESES[de.slice(5, 7) - 1]} de ${a}`;
  return `${curta(de)}/${de.slice(2, 4)} a ${curta(ate)}/${ate.slice(2, 4)}`;
}
// O nome de cada lado diz só o que muda entre eles.
function nomesLados([a, b]) {
  const p = [a, b].map(f => nomePeriodo(f.de, f.ate)), t = [a, b].map(nomeDoFiltro);
  return [0, 1].map(i => t[0] === t[1] ? p[i] : p[0] === p[1] ? t[i] : `${t[i]}, ${p[i]}`);
}
function montarMetades() {
  $('#metades').innerHTML = [['a', 'Lado A'], ['b', 'Lado B']].map(([k, t]) => `<article class="metade" data-m="${k}"><div class="linha"><h2><i class="chave"></i>${t}</h2><p class="fino" data-datas></p></div>
    <div class="campos"><label>Período<select data-k="periodo"></select></label><label data-so-datas>De<input type="date" data-k="de"></label><label data-so-datas>Até<input type="date" data-k="ate"></label><label>Tipo<select data-k="tipo"></select></label><label>Problema<select data-k="item"></select></label></div>
    <div class="numeros"></div><div class="area-mapa"><div class="mapa-c" id="mapa-${k}"></div></div><div class="evo"></div><p class="fino" data-vazio></p></article>`).join('');
  $('#metades').addEventListener('change', e => {
    const k = e.target.closest('.metade').dataset.m, campo = e.target.dataset.k, v = e.target.value, l = C[k];
    if (campo === 'periodo' && v === 'datas') { const f = lados()['ab'.indexOf(k)]; l.de = f.de; l.ate = f.ate; }
    if (!v && (campo === 'de' || campo === 'ate')) return desenharComparar();
    l[campo] = v;
    if (campo === 'tipo') l.item = '';
    if (l.de > l.ate) l[campo === 'de' ? 'ate' : 'de'] = v;
    desenharComparar();
  });
  // Um mapa segue o outro.
  const [a, b] = ['a', 'b'].map(k => criarMapaDe(k, `mapa-${k}`)); let mexendo = false;
  for (const [x, y] of [[a, b], [b, a]]) x.m.on('move', () => { if (mexendo || !$('#juntos').checked) return; mexendo = true; y.m.setView(x.m.getCenter(), x.m.getZoom(), { animate: false }); mexendo = false; });
}
function desenharComparar() {
  if (!copiado) { copiado = true; Object.assign(C.a, { tipo: F.tipo, item: F.item }, F.periodo !== 'tudo' && { periodo: F.periodo, de: F.de, ate: F.ate }); montarMetades(); } // abre com o que está filtrado
  const fs = lados(), nomes = nomesLados(fs), xs = fs.map(f => { const o = consultar(f), semanal = diasEntre(f.de, f.ate) <= 120, partes = dividir(f.de, f.ate, semanal); return { f, ocs: o, r: resumir(o), partes, dados: evolucao(o, partes, metricaC) }; });
  const max = Math.max(...xs.flatMap(x => x.dados.map(d => d.total)));
  botoes('#modoC', MODOS, modoC); botoes('#metricaC', LISTA_METRICAS, metricaC);
  xs.forEach((x, i) => {
    const k = 'ab'[i], l = C[k], el = $(`.metade[data-m=${k}]`), campo = c => el.querySelector(`[data-k=${c}]`), m = mapas[k];
    const relativos = [['ano-antes', 'Um ano antes de A'], ['anterior', 'Logo antes de A'], ['igual', 'Igual ao lado A']];
    opcoes(campo('periodo'), [...i ? relativos : [], ...PERIODOS(), ['datas', 'Escolher datas']], l.periodo);
    opcoes(campo('tipo'), [...i ? [['=', 'Igual ao lado A']] : [], ['', 'Todos'], ...Object.entries(CATALOGO).map(([v, c]) => [v, c.nome])], l.tipo);
    opcoes(campo('item'), itensDoTipo(x.f.tipo), x.f.item); campo('item').disabled = l.tipo === '=';
    campo('de').value = l.de; campo('ate').value = l.ate;
    el.querySelectorAll('[data-so-datas]').forEach(e => { e.hidden = l.periodo !== 'datas'; });
    el.querySelector('[data-datas]').textContent = textoPeriodo(x.f.de, x.f.ate);
    el.querySelector('.numeros').innerHTML = `<span><b>${inteiro(x.r.n)}</b> ${x.r.n === 1 ? 'ocorrência' : 'ocorrências'}</span><span><b>${inteiro(x.r.talhoes.size)}</b> ${x.r.talhoes.size === 1 ? 'talhão' : 'talhões'}</span><span><b>${inteiro(x.r.area)}</b> ha</span><span><b>${inteiro(x.r.nivel.ALTO)}</b> nível alto (${sobreNivel(x.r)})</span>`;
    el.querySelector('.evo').innerHTML = colunas(x.partes, x.dados, { w: el.querySelector('.evo').clientWidth, h: 150, metrica: metricaC, max, titulo: `${METRICAS[metricaC][0]}, ${nomes[i]}` });
    const v = textoVazios(x.f.de, x.f.ate); el.querySelector('[data-vazio]').textContent = v && `Não há nenhum lançamento ${v}.`;
    m.m.invalidateSize(); m.ocs = x.ocs; m.modo = modoC; pintar(m);
  });
  reenquadrar(mapas.a, [...xs[0].ocs, ...xs[1].ocs]);
  if (!$('#juntos').checked) reenquadrar(mapas.b, [...xs[0].ocs, ...xs[1].ocs]);

  const [a, b] = xs, x = cruzar(a.r, b.r), grupo = (nome, cs, lado) => `<details${lado ? ` data-m="${lado}"` : ''}><summary><b>${inteiro(cs.length)}</b><span>${lado ? '<i class="chave"></i>' : ''}${esc(nome)}<br><span class="fino">${inteiro(areaDe(talhoesDe(cs)))} ha</span></span></summary><div class="rolar">${porFazenda(cs).sort((p, q) => q.ts.length - p.ts.length).map(z => `<p><strong>${esc(z.nome)}</strong> (${esc(z.cod)}): ${esc(faixas(z.ts))}</p>`).join('')}</div></details>`;
  $('#placar').innerHTML = `<article class="quadro"><h2>Números lado a lado</h2><div class="rolar">${tabelaPares(a.r, b.r, nomes[0], nomes[1])}</div></article>
    <article class="quadro"><h2>Talhões</h2><div class="cruz">${grupo('Aparecem nos dois lados', x.ambos)}${grupo(`Só em ${nomes[0]}`, x.soA, 'a')}${grupo(`Só em ${nomes[1]}`, x.soB, 'b')}</div></article>
    <article class="quadro"><h2>Problemas lado a lado</h2><div class="legenda-linha">${comChave('a', nomes[0])}${comChave('b', nomes[1])}</div>${barrasPares(a.r, b.r)}</article>`;
}
aoClicar('#modoC', 'v', v => { modoC = v; desenharComparar(); });
aoClicar('#metricaC', 'v', v => { metricaC = v; desenharComparar(); });
$('#juntos').onchange = e => { if (e.target.checked && mapas.a) mapas.b.m.setView(mapas.a.m.getCenter(), mapas.a.m.getZoom(), { animate: false }); };
$('#pdfC').onclick = () => { modelo = 'comp'; ir('relatorio'); };

// ---------- relatório ----------
const MAXIMO = 40; // fazendas por PDF, para o navegador dar conta dos mapas
let modelo = 'geral', escolhidas = new Set(), nomePdf = '';
function desenharRelatorio() {
  document.body.dataset.modelo = modelo;
  botoes('#modeloR', [['geral', 'Geral', 'todos'], ['faz', 'Por fazenda', 'casa'], ['comp', 'Comparação', 'dividir']], modelo);
  $('#escolherFaz').hidden = modelo !== 'faz';
  const tem = modelo === 'comp' || ocs.length > 0;
  $('#pdf').disabled = !tem; $('#avisoR').textContent = '';
  if (!tem) return mostrarDocs('');
  if (modelo === 'comp') {
    const fs = lados(), nomes = nomesLados(fs);
    nomePdf = `Vistorias comparação ${nomes.join(' x ')}`;
    $('#avisoR').textContent = 'Os períodos e os tipos vêm da tela Comparar.';
    return mostrarDocs(docComparacao(fs, nomes));
  }
  nomePdf = `Vistorias ${F.de} a ${F.ate}`;
  if (modelo === 'geral') return mostrarDocs(docGeral(F, ocs));
  const fs = resumoFazendas(ocs), tidas = new Set(fs.map(x => x.cod));
  escolhidas = new Set([...escolhidas].filter(c => tidas.has(c)));
  if (!escolhidas.size) escolhidas.add(fs[0].cod);
  const lista = fs.filter(x => escolhidas.has(x.cod)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  if (lista.length === 1) nomePdf = `Vistorias ${lista[0].nome} ${F.de} a ${F.ate}`;
  if (lista.length > MAXIMO) $('#avisoR').textContent = `Vão ${MAXIMO} fazendas por PDF. Esta é a primeira parte das ${lista.length} marcadas.`;
  $('#resumoFaz').textContent = lista.length === 1 ? lista[0].nome : plural(lista.length, 'fazenda', 'fazendas');
  $('#listaFaz').innerHTML = [...fs].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map(x => `<label data-busca="${esc(semAcento(`${x.nome} ${x.cod}`))}"><input type="checkbox" value="${esc(x.cod)}"${escolhidas.has(x.cod) ? ' checked' : ''}><span>${esc(x.nome)} <span class="fino">${esc(x.cod)}</span></span><span class="fino">${plural(x.n, 'ocorrência', 'ocorrências')}</span></label>`).join('');
  buscarFaz();
  mostrarDocs(lista.slice(0, MAXIMO).map(x => docFazenda(x.cod, F, consultar({ ...F, cods: new Set([x.cod]) }))).join(''));
}
function buscarFaz() { const q = semAcento($('#buscaFaz').value.trim()); document.querySelectorAll('#listaFaz label').forEach(l => { l.hidden = !l.dataset.busca.includes(q); }); }
const painelFaz = abre => { $('#painelFaz').hidden = !abre; $('#abrirFaz').setAttribute('aria-expanded', abre); };
const gerarFaz = () => { const cs = [...document.querySelectorAll('#listaFaz input:checked')].map(i => i.value); painelFaz(false); if (cs.length) { escolhidas = new Set(cs); desenharRelatorio(); } };
aoClicar('#modeloR', 'v', v => { modelo = v; painelFaz(false); desenhar(); });
$('#abrirFaz').onclick = () => $('#painelFaz').hidden ? painelFaz(true) : gerarFaz();
$('#prontoFaz').onclick = gerarFaz;
$('#buscaFaz').oninput = buscarFaz;
const marcarFaz = v => document.querySelectorAll('#listaFaz label:not([hidden]) input').forEach(i => { i.checked = v; });
$('#marcarFaz').onclick = () => marcarFaz(true);
$('#limparFaz').onclick = () => marcarFaz(false);
$('#pdf').onclick = () => salvarPdf(nomePdf.replace(/[\\/:*?"<>|]/g, '-'));

$('#exportar').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csvPowerBI(ocs)], { type: 'text/csv' }));
  a.download = `ocorrencias_${hoje()}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};

// ---------- dados ----------
const TELAS = { painel: desenharPainel, mapa: desenharMapa, comparar: desenharComparar, relatorio: desenharRelatorio };
async function juntar() {
  const novas = NUVEM ? vistoriasRecebidas() : await dbLer('oc');
  todas = [...novas, ...historico].map(o => ({ ...o, pts: pontosDe(o).map((p, i) => ({ ...p, i })) })).sort((a, b) => b.data.localeCompare(a.data));
}
async function buscarNovas() {
  let mudou = false;
  try { mudou = await receber(); avisoRede = ''; if (mudou) await guardarRecebidas(); }
  catch (e) { avisoRede = e.status === 401 ? 'Sua entrada venceu. Recarregue a página para entrar de novo.' : 'Sem conexão. Pode haver lançamento novo que não aparece aqui.'; }
  $('#atualizado').textContent = avisoRede || `Atualizado às ${agora().slice(11)}`;
  $('#atualizado').className = avisoRede ? 'erro' : 'fino';
  return mudou;
}
// A cada 30 segundos traz o que chegou do campo, sem fechar o que está aberto nem refazer um relatório na tela.
async function atualizar() {
  if (document.hidden || !(await buscarNovas())) return;
  await juntar();
  if (visao === 'relatorio') { ocs = consultar(F); return avisar('Chegaram lançamentos novos.', 'Refazer o relatório', desenhar); }
  const id = aberta; aberta = null;
  aplicar();
  if (id && visao === 'mapa' && noMapa.some(o => o.id === id)) abrir(id, false);
}

(async () => {
  try {
    if (NUVEM && !(await sb.auth.getSession()).data.session) await telaEntrar('');
    await carregarTalhoes();
    historico = await lerBase('historico.json').catch(() => null) || [];
    if (NUVEM) { await abrirRecebidas().catch(() => {}); await buscarNovas(); }
    else $('#atualizado').textContent = 'Demonstração, sem ligação com a nuvem';
    await juntar();
  } catch (e) { $('#espera').textContent = 'Não consegui abrir os dados: ' + e.message; return; }
  $('#irCampo').hidden = NUVEM && localStorage.papel !== 'campo';
  opcoes($('#unidade'), [['', 'Todas'], ...unicos(todas.flatMap(o => talhoesDe(chavesDe(o.pts))).map(t => t.unidade).filter(Boolean)).sort().map(u => [u, u])], '');
  visao = TELAS[location.hash.slice(1)] ? location.hash.slice(1) : 'painel';
  filtrar(); ir(visao);
  let largura = innerWidth, t;
  addEventListener('resize', () => { if (innerWidth === largura) return; largura = innerWidth; clearTimeout(t); t = setTimeout(() => visao === 'relatorio' ? ajustarDocs() : desenhar(), 200); });
  addEventListener('hashchange', () => { if (location.hash.slice(1) !== visao) ir(location.hash.slice(1)); });
  if (NUVEM) { setInterval(atualizar, 30000); document.addEventListener('visibilitychange', atualizar); }
})();
