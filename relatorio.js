'use strict';
// Relatório em folha A4, na linha do NoFly. A tela mostra a folha e o PDF sai pela impressão do navegador.

const LARG = 718; // 190 mm: largura útil da folha, igual na tela e no papel
const FOTO_SATELITE = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile';

// Mapa parado: fotos do satélite e, por cima, os talhões em desenho, que não perde qualidade no PDF.
// `foco` são os talhões que têm de caber; `corDe` devolve a cor de quem tem registro; `numeros` escreve o número de cada um.
const mx = g => (g + 180) / 360, my = g => { const s = Math.sin(g * Math.PI / 180); return .5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };
function moldura(ts) {
  const cs = ts.filter(t => t.caixa).map(t => t.caixa);
  return cs.length ? { x0: Math.min(...cs.map(c => mx(c[0][1]))), x1: Math.max(...cs.map(c => mx(c[1][1]))), y0: Math.min(...cs.map(c => my(c[1][0]))), y1: Math.max(...cs.map(c => my(c[0][0]))), lat: (Math.min(...cs.map(c => c[0][0])) + Math.max(...cs.map(c => c[1][0]))) / 2 } : null;
}
function mapaParado(foco, corDe, w, h, numeros = false) {
  const m0 = moldura(foco);
  if (!m0) return '';
  const { x0, x1, y0, y1, lat } = m0;
  const k = Math.min(w * .92 / (x1 - x0), h * .88 / (y1 - y0), 256 * 2 ** 16.5), z = Math.min(17, Math.ceil(Math.log2(k / 256))), lado = k / 2 ** z, perto = k > 256 * 2 ** 12.5;
  const ox = (x0 + x1) / 2 * k - w / 2, oy = (y0 + y1) / 2 * k - h / 2, px = g => mx(g) * k - ox, py = g => my(g) * k - oy;
  let fotos = '', formas = '', nomes = '';
  for (let i = Math.floor(ox / lado); i * lado < ox + w; i++) for (let j = Math.floor(oy / lado); j * lado < oy + h; j++)
    fotos += `<img alt="" src="${FOTO_SATELITE}/${z}/${j}/${i}" style="left:${(i * lado - ox).toFixed(1)}px;top:${(j * lado - oy).toFixed(1)}px;width:${(lado + .7).toFixed(1)}px;height:${(lado + .7).toFixed(1)}px">`;
  const linha = anel => { let s = '', ux = -9, uy = -9; for (const [la, lo] of anel) { const x = px(lo), y = py(la); if (Math.abs(x - ux) + Math.abs(y - uy) < .7) continue; s += `${s ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`; ux = x; uy = y; } return s + 'z'; };
  for (const t of talhoes.values()) {
    if (!t.caixa || px(t.caixa[1][1]) < 0 || px(t.caixa[0][1]) > w || py(t.caixa[0][0]) < 0 || py(t.caixa[1][0]) > h) continue;
    const cor = corDe(t.c);
    formas += `<path d="${t.g.flat().map(linha).join('')}" fill="${cor || '#b9dd7a'}" fill-opacity="${cor ? (perto ? .78 : 1) : perto ? .12 : .5}"${perto ? ` stroke="#fff" stroke-width="${cor ? 1.4 : .7}"` : cor ? ` stroke="${cor}" stroke-width="1.2"` : ''} fill-rule="evenodd"/>`;
    if (numeros && foco.includes(t)) nomes += `<text x="${px(t.centro[1]).toFixed(1)}" y="${(py(t.centro[0]) + 4).toFixed(1)}">${esc(t.n)}</text>`;
  }
  // Escala: o maior número redondo que cabe em 120 px.
  const metro = k / (Math.cos(lat * Math.PI / 180) * 40075017);
  const m = [100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000].findLast(v => v * metro <= 120) || 100;
  return `<div class="mapa-doc" style="width:${w}px;height:${h}px">${fotos}<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${formas}<g style="font-size:${perto ? 11 : 8.5}px">${nomes}</g><path d="M12 ${h - 18}v6h${(m * metro).toFixed(1)}v-6" fill="none" stroke="#fff" stroke-width="2"/><text x="${12 + m * metro / 2}" y="${h - 18}">${m < 1000 ? `${m} m` : `${m / 1000} km`}</text><path d="M${w - 22} 34v-20m-6 7 6-8 6 8" fill="none" stroke="#fff" stroke-width="2"/><text x="${w - 22}" y="47">N</text><text x="${w - 48}" y="${h - 8}">Imagem: Esri</text></svg></div>`;
}

// ---------- peças da folha ----------
const topoDoc = (titulo, sub) => `<header class="doc-topo"><img src="clealco.png" alt="Clealco"><div><h1>${esc(titulo)}</h1><p>${esc(sub)}</p></div><img src="icone.svg" alt=""></header>`;
const bloco = (icone, titulo, corpo, junto = true) => corpo ? `<section class="bloco${junto ? ' inteiro' : ''}"><h2>${ic(icone)}${esc(titulo)}</h2>${corpo}</section>` : '';
const ficha = pares => `<dl class="ficha">${pares.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
const kpisDoc = l => `<div class="kpis" style="grid-template-columns:repeat(${l.length},1fr)">${l.map(([r, v, s]) => `<div class="kpi"><span>${r}</span><strong>${v}</strong><em>${s || ''}</em></div>`).join('')}</div>`;
const nomeDoFiltro = f => f.item ? rotulo(f.item) : f.tipo ? CATALOGO[f.tipo].nome : 'Todos os tipos';
const emitido = () => `${dataBr(agora())}${localStorage.quem ? ` por ${localStorage.quem}` : ''}`;
const metricasDoc = r => kpisDoc([['Ocorrências', inteiro(r.n)], ['Talhões', inteiro(r.talhoes.size)], ['Área com problema', `${inteiro(r.area)} ha`], ['Nível alto', inteiro(r.nivel.ALTO), sobreNivel(r)]]);
const corDoNivel = ocs => { const ts = porTalhao(ocs); return c => ts.has(c) ? COR[ts.get(c).nivel] : ''; };

function resumoEmTexto(r, ocs, f, onde) {
  const [comum, vezes] = maiores(r.itens)[0], partes = dividir(f.de, f.ate, false), meses = evolucao(ocs, partes, 'oc'), i = meses.reduce((m, x, j) => x.total > meses[m].total ? j : m, 0), vazios = textoVazios(f.de, f.ate);
  return `<p class="texto-resumo">De ${dataBr(f.de)} a ${dataBr(f.ate)} ${r.n === 1 ? 'foi registrada' : 'foram registradas'} <strong>${plural(r.n, 'ocorrência', 'ocorrências')}</strong> em <strong>${plural(r.talhoes.size, 'talhão', 'talhões')}</strong> (${inteiro(r.area)} ha)${onde}.`
    + (r.itens.size > 1 ? ` O problema mais comum foi <strong>${esc(rotulo(comum))}</strong>, em ${inteiro(vezes)} (${porCento(vezes, r.n)}).` : '')
    + (r.comNivel ? ` O nível alto apareceu em ${inteiro(r.nivel.ALTO)}, ${sobreNivel(r)}.` : '')
    + (partes.length > 1 && r.n > 1 ? ` O mês com mais registros foi <strong>${partes[i].nome}</strong> (${inteiro(meses[i].total)}).` : '')
    + (vazios ? ` Não há nenhum lançamento ${vazios}.` : '') + '</p>';
}

// Um quadro pequeno por tipo (ou por problema, quando o tipo já foi escolhido).
function seriesPorTipo(ocs, f) {
  const r = resumir(ocs);
  return f.tipo ? maiores(r.itens).map(([i]) => ({ v: i, nome: rotulo(i), icone: CATALOGO[f.tipo].icone, ocs: recortar(ocs, p => p.itens.includes(i)) }))
    : Object.entries(CATALOGO).map(([k, x]) => ({ v: k, nome: x.nome, icone: x.icone, ocs: recortar(ocs, p => p.tipo === k) })).filter(x => x.ocs.length);
}
const recortar = (ocs, serve) => ocs.map(o => ({ ...o, vis: o.vis.filter(serve) })).filter(o => o.vis.length);
function miniQuadro(x, partes, w) {
  const dados = evolucao(x.ocs, partes, 'oc'), n = dados.reduce((s, d) => s + d.total, 0), i = dados.reduce((m, d, j) => d.total > dados[m].total ? j : m, 0);
  return `<strong>${ic(x.icone)}<span>${esc(x.nome)}</span></strong>${colunas(partes, dados, { w, h: 84, mini: true, titulo: x.nome })}<span class="fino">${plural(n, 'ocorrência', 'ocorrências')}${n ? `, mais em ${partes[i].rot}` : ''}</span>`;
}

// ---------- modelos ----------
function docGeral(f, ocs) {
  const r = resumir(ocs), partes = dividir(f.de, f.ate, false), fs = resumoFazendas(ocs), mostra = fs.slice(0, 25), resto = fs.slice(25), series = seriesPorTipo(ocs, f).slice(0, 8);
  return `<article class="doc">${topoDoc('Relatório de vistorias de campo', `Levantamento geral, ${textoPeriodo(f.de, f.ate)}`)}
    ${ficha([['Período', textoPeriodo(f.de, f.ate)], ['Tipo de problema', nomeDoFiltro(f)], ['Unidade', f.unidade || 'Todas'], ['Fazendas com registro', inteiro(r.fazendas.size)], ['Vistorias', plural(unicos(ocs.map(o => o.data.slice(0, 10))).length, 'dia', 'dias')], ['Emitido em', emitido()]])}
    ${bloco('documento', 'Resumo', resumoEmTexto(r, ocs, f, ` de <strong>${plural(r.fazendas.size, 'fazenda', 'fazendas')}</strong>`) + metricasDoc(r))}
    ${bloco('relogio', 'Linha do tempo', colunas(partes, evolucao(ocs, partes, 'oc'), { w: LARG, h: 190, titulo: 'Ocorrências por mês' }) + legendaNiveis(r.nivel) + '<p class="fino">Ocorrências por mês, pela cor do nível.</p>')}
    ${series.length > 1 ? bloco('painel', f.tipo ? 'Evolução por problema' : 'Evolução por tipo', `<div class="quadros">${series.map(x => `<div class="mini-quadro">${miniQuadro(x, partes, 326)}</div>`).join('')}</div><p class="fino">Cada quadro tem a própria escala.</p>`, false) : ''}
    ${r.itens.size > 1 ? bloco('lista', 'Problemas mais comuns', barras(maiores(r.itens).slice(0, 12).map(([i, v]) => [i, v, porCento(v, r.n)]))) : ''}
    ${bloco('mapa', 'Onde estão', mapaParado(talhoesDe([...r.talhoes]), corDoNivel(ocs), LARG, 430) + legendaNiveis(r.nivel) + '<p class="fino">Cor do último registro de cada talhão no período.</p>')}
    ${bloco('casa', 'Fazendas', `<table><thead><tr><th>Fazenda</th><th class="n">Dias</th><th class="n">Ocorrências</th><th class="n">Talhões</th><th class="n">Área (ha)</th><th class="n">Nível alto</th><th>Mais comum</th><th class="n">Última</th></tr></thead><tbody>${mostra.map(x => `<tr><td>${esc(x.nome)} <span class="fino">${esc(x.cod)}</span></td><td class="n">${x.dias.size}</td><td class="n">${x.n}</td><td class="n">${x.cs.size}</td><td class="n">${inteiro(x.area)}</td><td class="n">${x.alto}</td><td>${esc(rotulo(x.comum))}</td><td class="n">${dataBr(x.ultima.slice(0, 10))}</td></tr>`).join('')}</tbody></table>${resto.length ? `<p class="fino">Mais ${plural(resto.length, 'fazenda', 'fazendas')} com ${plural(resto.reduce((s, x) => s + x.n, 0), 'ocorrência', 'ocorrências')}. A lista completa está no painel.</p>` : ''}`, false)}
  </article>`;
}

// Talhão por data: mostra onde o problema voltou.
const LETRA = { ALTO: 'A', BAIXO: 'B', AUSENTE: '0', '': '•' };
function matriz(ocs) {
  const todos = unicos(ocs.map(o => o.data.slice(0, 10))).sort(), dias = todos.slice(-24), cel = new Map();
  for (const o of ocs) for (const p of o.vis) for (const c of p.talhoes) { const k = c + o.data.slice(0, 10), u = cel.get(k); cel.set(k, u ? { n: pior(u.n, nivelDe(p)), itens: unicos([...u.itens, ...p.itens]) } : { n: nivelDe(p), itens: p.itens }); }
  const ts = talhoesDe(unicos(ocs.flatMap(o => o.vis.flatMap(p => p.talhoes)))).filter(t => dias.some(d => cel.has(t.c + d))).sort(ordemTalhao), anos = unicos(dias.map(d => d.slice(0, 4)));
  return `<table class="matriz"><thead><tr><th rowspan="2">Talhão</th>${anos.map(a => `<th colspan="${dias.filter(d => d.startsWith(a)).length}">${a}</th>`).join('')}</tr><tr>${dias.map(d => `<th>${curta(d)}</th>`).join('')}</tr></thead><tbody>${ts.map(t => `<tr><th>${esc(t.n)}</th>${dias.map(d => { const u = cel.get(t.c + d); return u ? `<td title="${esc(u.itens.map(rotulo).join(', '))}"><i class="${CLASSE[u.n]}">${LETRA[u.n]}</i></td>` : '<td></td>'; }).join('')}</tr>`).join('')}</tbody></table>
    <p class="fino">A = alto, B = baixo, 0 = ausente, • = sem nível.${todos.length > 24 ? ` Mostra as 24 datas mais recentes de ${todos.length}.` : ''}</p>`;
}
function docFazenda(cod, f, ocs) {
  const z = fazendas.get(cod), r = resumir(ocs), partes = dividir(f.de, f.ate, false), dias = unicos(ocs.map(o => o.data.slice(0, 10))), linhas = ocs.flatMap(o => o.vis.map(p => ({ o, p }))), fotos = ocs.flatMap(o => o.fotos.map(id => [id, o.data])).slice(0, 6);
  const nivelCarreador = linhas.some(l => l.p.nc), quem = linhas.some(l => l.o.quem), m = moldura(z.talhoes), alto = m && Math.round(Math.min(480, Math.max(310, LARG * (m.y1 - m.y0) / (m.x1 - m.x0))));
  const porMes = dias.length > 2 && partes.length > 1 ? bloco('painel', 'Ocorrências por mês', colunas(partes, evolucao(ocs, partes, 'oc'), { w: LARG, h: 150, titulo: 'Ocorrências por mês' })) : '';
  const mapaFaz = m ? bloco('mapa', 'Onde estão', mapaParado(z.talhoes, corDoNivel(ocs), LARG, alto, true) + legendaNiveis(r.nivel) + '<p class="fino">Cor do último registro de cada talhão no período.</p>') : '';
  const mapaCabe = alto + 38 * r.tipos.size < 390; // na primeira folha, logo abaixo da linha do tempo
  return `<article class="doc">${topoDoc('Relatório de vistorias de campo', `${z.nome} (${cod})`)}
    ${ficha([['Fazenda', `${z.nome} (${cod})`], ['Unidade', unicos(z.talhoes.map(t => t.unidade).filter(Boolean)).join(', ') || 'Não informada'], ['Área da fazenda', `${num(areaDe(z.talhoes))} ha em ${plural(z.talhoes.length, 'talhão', 'talhões')}`], ['Período', textoPeriodo(f.de, f.ate)], ['Tipo de problema', nomeDoFiltro(f)], ['Emitido em', emitido()]])}
    ${bloco('documento', 'Resumo', resumoEmTexto(r, ocs, f, `, em ${plural(dias.length, 'dia de vistoria', 'dias de vistoria')}`) + metricasDoc(r))}
    ${bloco('relogio', 'Linha do tempo', linhaDoTempo(ocs, LARG) + legendaNiveis(r.nivel) + '<p class="fino">Cada círculo é um dia de vistoria. O número é a quantidade de talhões com registro.</p>')}
    ${mapaCabe ? mapaFaz : ''}${porMes}
    ${bloco('todos', 'Talhão por data', matriz(ocs), false)}
    ${mapaCabe ? '' : mapaFaz}
    ${fotos.length ? bloco('foto', 'Fotos', `<div class="fotos-doc">${fotos.map(([id, d]) => `<figure><img data-foto="${esc(id)}" alt="Foto da vistoria"><figcaption>${dataBr(d)}</figcaption></figure>`).join('')}</div>`, false) : ''}
    ${bloco('lista', 'Todas as ocorrências', `<table><thead><tr><th>Data</th><th>Talhões</th><th>Problema</th><th>Nível</th>${nivelCarreador ? '<th>Carreador</th>' : ''}${quem ? '<th>Quem lançou</th>' : ''}</tr></thead><tbody>${linhas.map(({ o, p }) => `<tr><td class="n">${dataBr(o.data.slice(0, 10))}</td><td>${esc(faixas(talhoesDe(p.talhoes)))}</td><td>${esc(p.itens.map(rotulo).join(', ') || CATALOGO[p.tipo].nome)}${[p.det, o.obs].filter(Boolean).map(x => `<br><span class="fino">${esc(x)}</span>`).join('')}</td><td>${sinal(p.nt)}</td>${nivelCarreador ? `<td>${p.nc ? sinal(p.nc) : ''}</td>` : ''}${quem ? `<td>${esc(o.quem || '')}</td>` : ''}</tr>`).join('')}</tbody></table>`, false)}
  </article>`;
}

function docComparacao([fa, fb], [na, nb]) {
  const lados = [fa, fb].map(f => { const ocs = consultar(f), partes = dividir(f.de, f.ate, false); return { f, ocs, r: resumir(ocs), partes, dados: evolucao(ocs, partes, 'oc') }; }), [a, b] = lados, max = Math.max(...lados.flatMap(l => l.dados.map(d => d.total))), x = cruzar(a.r, b.r), foco = talhoesDe(unicos([...a.r.talhoes, ...b.r.talhoes])), w = (LARG - 14) / 2;
  const nomes = [na, nb], fila = porFazenda(x.ambos).sort((p, q) => q.ts.length - p.ts.length), resto = fila.splice(25), vazios = lados.map((l, i) => { const v = textoVazios(l.f.de, l.f.ate); return v && `Em ${nomes[i]} não há nenhum lançamento ${v}.`; }).filter(Boolean);
  const par = fn => `<div class="lado-doc">${lados.map((l, i) => `<div><h3>${comChave('ab'[i], nomes[i])}</h3>${fn(l, i)}</div>`).join('')}</div>`;
  return `<article class="doc">${topoDoc('Comparação de vistorias de campo', `${na} × ${nb}`)}
    ${ficha([['Lado A', `${nomeDoFiltro(fa)}, ${textoPeriodo(fa.de, fa.ate)}`], ['Lado B', `${nomeDoFiltro(fb)}, ${textoPeriodo(fb.de, fb.ate)}`], ['Emitido em', emitido()], ['Unidade', fa.unidade || 'Todas'], ['Fazenda', fa.faz || 'Todas']])}
    ${bloco('dividir', 'Números lado a lado', tabelaPares(a.r, b.r, na, nb) + (vazios.length ? `<p class="fino">${esc(vazios.join(' '))} Leve isso em conta na diferença.</p>` : ''))}
    ${bloco('todos', 'Talhões', kpisDoc([['Nos dois', inteiro(x.ambos.length), `${inteiro(areaDe(talhoesDe(x.ambos)))} ha`], [`Só em ${esc(na)}`, inteiro(x.soA.length), `${inteiro(areaDe(talhoesDe(x.soA)))} ha`], [`Só em ${esc(nb)}`, inteiro(x.soB.length), `${inteiro(areaDe(talhoesDe(x.soB)))} ha`]]))}
    ${bloco('relogio', 'Linha do tempo', par(l => colunas(l.partes, l.dados, { w, h: 170, max, titulo: 'Ocorrências por mês' })) + legendaNiveis() + '<p class="fino">Ocorrências por mês, os dois na mesma escala.</p>')}
    ${foco.length ? bloco('mapa', 'Mapas', par(l => mapaParado(foco, corDoNivel(l.ocs), w, 330)) + '<p class="fino">Cor do último registro de cada talhão em cada lado.</p>') : ''}
    ${bloco('painel', 'Problemas lado a lado', barrasPares(a.r, b.r, 12))}
    ${fila.length ? bloco('casa', 'Talhões que aparecem nos dois', `<table><thead><tr><th>Fazenda</th><th>Talhões</th><th class="n">Área (ha)</th></tr></thead><tbody>${fila.map(z => `<tr><td>${esc(z.nome)} <span class="fino">${esc(z.cod)}</span></td><td>${esc(faixas(z.ts))}</td><td class="n">${inteiro(areaDe(z.ts))}</td></tr>`).join('')}</tbody></table>${resto.length ? `<p class="fino">Mais ${plural(resto.length, 'fazenda', 'fazendas')} com ${plural(resto.reduce((s, z) => s + z.ts.length, 0), 'talhão', 'talhões')}. A lista completa está na tela Comparar.</p>` : ''}`, false) : ''}
  </article>`;
}

// ---------- na tela e no PDF ----------
let urlsDoc = [];
async function mostrarDocs(html) {
  const d = $('#docs');
  urlsDoc.forEach(URL.revokeObjectURL); urlsDoc = [];
  d.innerHTML = html;
  ajustarDocs();
  for (const i of d.querySelectorAll('[data-foto]')) blobDaFoto(i.dataset.foto).then(b => { if (!b) return i.closest('figure').remove(); const u = URL.createObjectURL(b); urlsDoc.push(u); i.src = u; }).catch(() => i.closest('figure').remove());
}
// No celular a folha encolhe para caber na tela.
function ajustarDocs() { const d = $('#docs'); d.style.zoom = Math.min(1, d.parentElement.clientWidth / 820); }

async function salvarPdf(nome) {
  const b = $('#pdf'), t = b.querySelector('span'), titulo = document.title;
  b.disabled = true; t.textContent = 'Preparando…';
  // Espera os mapas e as fotos por até 30 segundos.
  const falta = () => [...$('#docs').querySelectorAll('img')].some(i => !i.complete || i.dataset.foto && !i.src);
  for (let i = 0; i < 120 && falta(); i++) await new Promise(ok => setTimeout(ok, 250));
  await document.fonts.ready;
  b.disabled = false; t.textContent = 'Salvar em PDF';
  document.title = nome; // vira o nome do arquivo
  addEventListener('afterprint', () => { document.title = titulo; }, { once: true });
  window.print();
}
