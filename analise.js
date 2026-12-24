'use strict';
// Contas e gráficos do painel, da comparação e do relatório.

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const METRICAS = { oc: ['Ocorrências', 'ocorrência', 'ocorrências'], tal: ['Talhões', 'talhão', 'talhões'], ha: ['Hectares', 'ha', 'ha'] };
const CLASSE = { ALTO: 'alto', BAIXO: 'baixo', AUSENTE: 'ausente', '': 'sem' };
const inteiro = v => Math.round(v).toLocaleString('pt-BR');
const nivelDe = p => pior(p.nt, p.nc);
const nomeNivel = Object.fromEntries(NIVEIS_TODOS);

// ---------- datas (sempre aaaa-mm-dd) ----------
const emData = d => new Date(d + 'T12:00');
const emTexto = d => d.toISOString().slice(0, 10);
function mover(d, dias, meses = 0) { const x = emData(d); x.setMonth(x.getMonth() + meses); x.setDate(x.getDate() + dias); return emTexto(x); }
const diasEntre = (a, b) => Math.round((emData(b) - emData(a)) / 86400000);
const hoje = () => agora().slice(0, 10);
const curta = d => `${d.slice(8)}/${d.slice(5, 7)}`;
const segunda = d => mover(d, -((emData(d).getDay() + 6) % 7));

const anoAtual = () => +hoje().slice(0, 4), safraAtual = () => anoAtual() - (hoje().slice(5) < '04-01'); // a safra vai de abril a março
const nomeSafra = a => `Safra ${String(a).slice(2)}/${String(a + 1).slice(2)}`;
const PERIODOS = () => [['12m', 'Últimos 12 meses'], ['90d', 'Últimos 90 dias'], ['30d', 'Últimos 30 dias'], ['ano', `Ano ${anoAtual()}`], ['ano-1', `Ano ${anoAtual() - 1}`], ['safra', nomeSafra(safraAtual())], ['safra-1', nomeSafra(safraAtual() - 1)], ['tudo', 'Todo o histórico']];
function datasDe(periodo) {
  const h = hoje(), a = anoAtual(), s = safraAtual(), ate = d => d > h ? h : d;
  return { '12m': [mover(h, 1, -12), h], '90d': [mover(h, -89), h], '30d': [mover(h, -29), h], ano: [`${a}-01-01`, h], 'ano-1': [`${a - 1}-01-01`, `${a - 1}-12-31`],
    safra: [`${s}-04-01`, ate(`${s + 1}-03-31`)], 'safra-1': [`${s - 1}-04-01`, `${s}-03-31`], tudo: [todas.at(-1)?.data.slice(0, 10) || h, todas[0]?.data.slice(0, 10) > h ? todas[0].data.slice(0, 10) : h] }[periodo]; // a data vem do celular, que pode estar adiantado
}
const textoPeriodo = (de, ate) => `${dataBr(de)} a ${dataBr(ate)}`;

// ---------- consulta ----------
// Ocorrências do filtro. `vis` são os problemas que passam, já só com os talhões da fazenda e da unidade pedidas.
function consultar({ de, ate, tipo = '', item = '', unidade = '', faz = '', cods = null }) {
  const q = semAcento(faz.trim()), r = [];
  const serve = c => { const t = talhoes.get(c); return t && (!unidade || t.unidade === unidade) && (!cods || cods.has(t.faz)) && (!q || t.faz.includes(q) || semAcento(t.nomeFaz).includes(q)); };
  for (const oc of todas) {
    const d = oc.data.slice(0, 10);
    if (d < de || d > ate) continue;
    const vis = [];
    for (const p of oc.pts) if ((!tipo || p.tipo === tipo) && (!item || p.itens.includes(item))) { const cs = p.talhoes.filter(serve); if (cs.length) vis.push(cs.length === p.talhoes.length ? p : { ...p, talhoes: cs }); }
    if (vis.length) r.push({ ...oc, vis });
  }
  return r;
}

const contar = (m, k, n = 1) => m.set(k, (m.get(k) || 0) + n);
const maiores = m => [...m].sort((a, b) => b[1] - a[1]);
function resumir(ocs) {
  const r = { n: 0, talhoes: new Set(), fazendas: new Set(), nivel: { ALTO: 0, BAIXO: 0, AUSENTE: 0, '': 0 }, itens: new Map(), tipos: new Map(), ultima: ocs[0]?.data || '', primeira: ocs.at(-1)?.data || '', fotos: 0 };
  for (const oc of ocs) {
    r.fotos += oc.fotos.length;
    for (const p of oc.vis) { r.n++; r.nivel[nivelDe(p)]++; contar(r.tipos, p.tipo); p.itens.forEach(i => contar(r.itens, i)); p.talhoes.forEach(c => r.talhoes.add(c)); }
  }
  r.area = areaDe(talhoesDe([...r.talhoes]));
  r.talhoes.forEach(c => r.fazendas.add(talhoes.get(c).faz));
  r.comNivel = r.n - r.nivel[''];
  return r;
}
const porCento = (a, b) => b ? `${Math.round(a / b * 100)}%` : '0%';
// Quase metade dos registros não tem nível, então a porcentagem diz sobre quantos foi feita.
const sobreNivel = r => r.comNivel ? `${porCento(r.nivel.ALTO, r.comNivel)} ${r.comNivel === 1 ? 'da única' : `das ${inteiro(r.comNivel)}`} com nível` : 'nenhuma com nível';

// Último registro de cada talhão e em quantas vistorias ele apareceu. `ocs` vem do mais novo para o mais antigo.
function porTalhao(ocs) {
  const m = new Map();
  for (const oc of ocs) for (const p of oc.vis) for (const c of p.talhoes) {
    const u = m.get(c), n = nivelDe(p);
    if (!u) m.set(c, { oc, nivel: n, itens: new Set(p.itens), ocs: new Set([oc.id]) });
    else { u.ocs.add(oc.id); if (u.oc === oc) { u.nivel = pior(u.nivel, n); p.itens.forEach(i => u.itens.add(i)); } }
  }
  return m;
}

// ---------- evolução ----------
// Divide o período em meses ou semanas.
function dividir(de, ate, semana) {
  const r = [];
  if (semana) for (let i = segunda(de); i <= ate; i = mover(i, 7)) r.push({ id: i, de: i < de ? de : i, ate: mover(i, 6) > ate ? ate : mover(i, 6), rot: curta(i), nome: `Semana de ${curta(i)} a ${dataBr(mover(i, 6))}` });
  else for (let i = de.slice(0, 7); i <= ate.slice(0, 7); i = mover(i + '-01', 0, 1).slice(0, 7)) {
    const [a, m] = i.split('-'), fim = mover(mover(i + '-01', 0, 1), -1);
    r.push({ id: i, de: i === de.slice(0, 7) ? de : i + '-01', ate: fim > ate ? ate : fim, rot: `${MESES[m - 1].slice(0, 3)}/${a.slice(2)}`, nome: `${MESES[m - 1]} de ${a}` });
  }
  r.semana = semana;
  return r;
}
const parteDe = (partes, data) => partes.semana ? segunda(data.slice(0, 10)) : data.slice(0, 7);
// Valores por nível em cada mês ou semana. Talhão que aparece várias vezes conta uma, com o pior nível.
function evolucao(ocs, partes, metrica) {
  const onde = new Map(partes.map((p, i) => [p.id, i])), r = partes.map(() => ({ ALTO: 0, BAIXO: 0, AUSENTE: 0, '': 0 })), ts = partes.map(() => new Map());
  for (const oc of ocs) {
    const i = onde.get(parteDe(partes, oc.data));
    if (i === undefined) continue;
    for (const p of oc.vis) { const n = nivelDe(p); if (metrica === 'oc') r[i][n]++; else p.talhoes.forEach(c => ts[i].set(c, pior(ts[i].get(c) || '', n))); }
  }
  if (metrica !== 'oc') ts.forEach((m, i) => m.forEach((n, c) => { r[i][n] += metrica === 'ha' ? talhoes.get(c).area : 1; }));
  r.forEach(x => { x.total = x.ALTO + x.BAIXO + x.AUSENTE + x['']; });
  return r;
}
// Meses ou semanas sem nenhum lançamento de nenhum tipo: ali falta dado, não é que o problema sumiu.
function semLancamento(partes) {
  const com = new Set(todas.map(o => parteDe(partes, o.data)));
  return partes.map(p => !com.has(p.id));
}

// Os meses sem lançamento por extenso: "de maio a novembro de 2026".
function textoVazios(de, ate) {
  const ps = dividir(de, ate, false), v = semLancamento(ps), r = [];
  for (let i = 0; i < ps.length; i++) if (v[i]) {
    let f = i; while (v[f + 1]) f++;
    const [m1, a1] = ps[i].nome.split(' de '), [m2, a2] = ps[f].nome.split(' de ');
    r.push(i === f ? `em ${m1} de ${a1}` : `de ${m1}${a1 === a2 ? '' : ` de ${a1}`} a ${m2} de ${a2}`);
    i = f;
  }
  return r.join(', ').replace(/, ([^,]*)$/, ' e $1');
}

// ---------- resumos em linhas ----------
// "1, 2, 3, 5" vira "1 a 3, 5".
function faixas(ts) {
  const r = [];
  for (const { n } of [...ts].sort(ordemTalhao)) { const v = /^\d+$/.test(n) ? +n : NaN, u = r.at(-1); if (u && v === u[1] + 1) u[1] = v; else r.push([n, v]); }
  return r.map(([a, b]) => b - a > 1 ? `${a} a ${b}` : b - a === 1 ? `${a}, ${b}` : a).join(', ');
}
function resumoFazendas(ocs) {
  const m = new Map();
  for (const oc of ocs) for (const p of oc.vis) for (const z of porFazenda(p.talhoes)) {
    let x = m.get(z.cod);
    if (!x) m.set(z.cod, x = { cod: z.cod, nome: z.nome, dias: new Set(), n: 0, alto: 0, cs: new Set(), itens: new Map(), ultima: oc.data });
    x.dias.add(oc.data.slice(0, 10)); x.n++; x.alto += nivelDe(p) === 'ALTO';
    z.ts.forEach(t => x.cs.add(t.c)); p.itens.forEach(i => contar(x.itens, i));
  }
  return [...m.values()].map(x => ({ ...x, area: areaDe(talhoesDe([...x.cs])), comum: maiores(x.itens)[0]?.[0] || '' })).sort((a, b) => b.n - a.n);
}
const sinal = n => `<span class="sinal"><i class="${CLASSE[n]}"></i>${nomeNivel[n]}</span>`;

// ---------- comparação de dois lados (a = esquerda, b = direita) ----------
const cruzar = (ra, rb) => { const a = [...ra.talhoes], b = [...rb.talhoes]; return { ambos: a.filter(c => rb.talhoes.has(c)), soA: a.filter(c => !rb.talhoes.has(c)), soB: b.filter(c => !ra.talhoes.has(c)) }; };
const PARES = [['Ocorrências', r => r.n], ['Talhões com problema', r => r.talhoes.size], ['Área (ha)', r => r.area], ['Fazendas', r => r.fazendas.size], ['Nível alto', r => r.nivel.ALTO]];
const comChave = (k, t) => `<span data-m="${k}"><i class="chave"></i>${esc(t)}</span>`;
function tabelaPares(ra, rb, na, nb) {
  return `<table><thead><tr><th></th><th class="n">${comChave('a', na)}</th><th class="n">${comChave('b', nb)}</th><th class="n">Diferença</th></tr></thead><tbody>${PARES.map(([nome, f]) => {
    const a = Math.round(f(ra)), b = Math.round(f(rb)), d = a - b;
    return `<tr><td>${nome}</td><td class="n"><strong>${inteiro(a)}</strong></td><td class="n"><strong>${inteiro(b)}</strong></td><td class="n">${d > 0 ? '+' : ''}${inteiro(d)}${b && d ? ` (${d > 0 ? '+' : ''}${Math.round(d / b * 100)}%)` : ''}</td></tr>`;
  }).join('')}</tbody></table>`;
}
function barrasPares(ra, rb, quantos = 8) {
  const v = (r, i) => r.itens.get(i) || 0, nomes = maiores(new Map(unicos([...ra.itens.keys(), ...rb.itens.keys()]).map(i => [i, v(ra, i) + v(rb, i)]))).slice(0, quantos).map(x => x[0]);
  const max = Math.max(1, ...nomes.flatMap(i => [v(ra, i), v(rb, i)]));
  return nomes.map(i => `<div class="par-linha"><span>${esc(rotulo(i))}</span><div>${[['a', ra], ['b', rb]].map(([k, r]) => `<span class="trilho"><i class="lado-${k}" style="width:${v(r, i) / max * 100}%"></i></span><b>${inteiro(v(r, i))}</b>`).join('')}</div></div>`).join('') || '<p class="fino">Nenhum problema nos dois lados.</p>';
}

// ---------- gráficos (SVG, para sair nítido no PDF) ----------
const degrau = max => { const p = 10 ** Math.floor(Math.log10(max / 4)); return [1, 2, 2.5, 5, 10].map(k => k * p).find(k => k >= max / 4 && Number.isInteger(k)) || 1; };
const contagem = (v, metrica) => metrica === 'ha' ? `${inteiro(v)} ha` : plural(v, METRICAS[metrica][1], METRICAS[metrica][2]);

// Colunas por nível ao longo do tempo. `mini` tira os eixos, para os quadros pequenos.
function colunas(partes, dados, { w, h, metrica = 'oc', mini = false, max = 0, titulo = '', foco = null, tocavel = false }) {
  const topoValor = Math.max(max, 1, ...dados.map(d => d.total)), passo = degrau(topoValor), teto = mini ? topoValor : Math.ceil(topoValor / passo) * passo;
  const esq = mini ? 0 : 40, topo = mini ? 3 : 20, base = h - (mini ? 15 : 22), slot = (w - esq) / partes.length, larg = Math.min(24, Math.max(1.5, slot * .66)), vao = larg > 5 ? 2 : larg > 3 ? 1 : 0;
  const vazios = semLancamento(partes), alt = v => (base - topo) * v / teto, x = i => esq + slot * i + (slot - larg) / 2;
  let s = '';
  if (!mini) for (let v = passo; v <= teto + .001; v += passo) s += `<line class="grade" x1="${esq}" x2="${w}" y1="${base - alt(v)}" y2="${base - alt(v)}"/><text class="eixo" x="${esq - 8}" y="${base - alt(v) + 4}" text-anchor="end">${inteiro(v)}</text>`;
  // Faixa cinza onde não houve lançamento nenhum.
  for (let i = 0; i < partes.length; i++) if (vazios[i]) {
    let f = i; while (vazios[f + 1]) f++;
    const l = slot * (f - i + 1);
    s += `<rect class="vazio" x="${esq + slot * i}" y="${topo}" width="${l}" height="${base - topo}"/>` + (l > (mini ? 82 : 92) ? `<text class="eixo" x="${esq + slot * i + l / 2}" y="${(topo + base) / 2 + 4}" text-anchor="middle">sem lançamentos</text>` : '');
    i = f;
  }
  const maior = dados.reduce((m, d, i) => d.total > dados[m].total ? i : m, 0), ultimo = dados.findLastIndex(d => d.total);
  dados.forEach((d, i) => {
    let y = base;
    const niveis = NIVEIS_TODOS.map(n => n[0]).filter(n => d[n]);
    const apagada = foco && foco !== partes[i].id ? ' apagada' : '';
    niveis.forEach((n, k) => {
      const a = alt(d[n]), fim = k === niveis.length - 1, a2 = Math.max(.8, a - (fim ? 0 : vao)), r = fim ? Math.min(4, larg / 2, a2) : 0;
      s += `<path class="${CLASSE[n]}${apagada}" d="M${x(i)} ${y}V${y - a2 + r}q0 ${-r} ${r} ${-r}H${x(i) + larg - r}q${r} 0 ${r} ${r}V${y}z"/>`;
      y -= a;
    });
    if (!mini && d.total && (i === maior || i === ultimo && Math.abs(i - maior) * slot > 40)) s += `<text class="valor" x="${x(i) + larg / 2}" y="${y - 6}" text-anchor="middle">${inteiro(d.total)}</text>`;
    const dica = [partes[i].nome, contagem(d.total, metrica), ...niveis.map(n => `${nomeNivel[n]}: ${inteiro(d[n])}`)].join('|');
    s += `<rect class="alvo" x="${esq + slot * i}" y="0" width="${slot}" height="${h}" data-dica="${vazios[i] ? `${partes[i].nome}|sem nenhum lançamento` : dica}" data-parte="${partes[i].id}"${tocavel ? ` role="button" aria-label="${partes[i].nome}, ${contagem(d.total, metrica)}"` : ''}/>`;
  });
  const cada = Math.ceil((mini ? 44 : 50) / slot);
  partes.forEach((p, i) => {
    if (mini ? i > 0 && i < partes.length - 1 : i % cada) return;
    const meio = esq + slot * (i + .5), fim = mini ? i > 0 : meio + 18 > w;
    s += `<text class="eixo" x="${fim ? w : mini ? 0 : meio}" y="${h - 3}" text-anchor="${fim ? 'end' : mini ? 'start' : 'middle'}">${p.rot}</text>`;
  });
  return `<svg class="grafico" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(titulo)}">${s}<line class="base" x1="${esq}" x2="${w}" y1="${base}" y2="${base}"/></svg>`;
}
const legendaNiveis = quais => `<div class="legenda-linha">${NIVEIS_TODOS.filter(([k]) => !quais || quais[k]).map(([k, r]) => `<span><i class="${CLASSE[k]}"></i>${r}</span>`).join('')}</div>`;

// Barras deitadas: um nome, uma barra e um número por linha.
function barras(lista, { max = Math.max(1, ...lista.map(l => l[1])), classe = '', dado = '' } = {}) {
  return lista.map(([nome, v, extra, chave = nome]) => { const m = dado ? 'button' : 'div'; return `<${m} class="barra-linha"${dado ? ` data-${dado}="${esc(chave)}"` : ''}><span>${esc(rotulo(nome))}</span><span class="trilho"><i class="${classe}" style="width:${Math.max(.6, v / max * 100)}%"></i></span><b>${inteiro(v)}</b>${extra === undefined ? '' : `<em>${extra}</em>`}</${m}>`; }).join('');
}

// Linha do tempo de uma fazenda: uma faixa por tipo e um círculo por dia de vistoria (cor = nível, tamanho = talhões).
// A distância segue o calendário; onde as datas estão coladas, abre o bastante para nenhum círculo cobrir outro.
const PASSO_DIA = 25;
function linhaDoTempo(ocs, w) {
  const tipos = Object.keys(CATALOGO).filter(t => ocs.some(o => o.vis.some(p => p.tipo === t))), dias = unicos(ocs.map(o => o.data.slice(0, 10))).sort(), esq = 116, dir = 28, faixa = 38, topo = 4, h = topo + faixa * tipos.length + 34;
  const total = Math.max(1, diasEntre(dias[0], dias.at(-1))), passo = Math.min(PASSO_DIA, (w - esq - dir) / Math.max(1, dias.length - 1)), x = dias.map(d => dias.length === 1 ? esq : esq + (w - esq - dir) * diasEntre(dias[0], d) / total);
  for (let i = 1; i < x.length; i++) x[i] = Math.max(x[i], x[i - 1] + passo);
  for (let i = x.length - 1, fim = w - dir; i >= 0; i--, fim -= passo) x[i] = Math.min(x[i], fim);
  let s = '';
  tipos.forEach((t, k) => {
    const y = topo + faixa * (k + .5), porDia = new Map();
    s += `<line class="trilha" x1="${esq - 14}" x2="${w - dir + 14}" y1="${y}" y2="${y}"/><text class="faixa" x="0" y="${y + 4}">${CATALOGO[t].nome}</text>`;
    for (const o of ocs) for (const p of o.vis) if (p.tipo === t) { const d = o.data.slice(0, 10), u = porDia.get(d) || { cs: new Set(), n: '', itens: new Set() }; p.talhoes.forEach(c => u.cs.add(c)); p.itens.forEach(i => u.itens.add(rotulo(i))); u.n = pior(u.n, nivelDe(p)); porDia.set(d, u); }
    for (const [d, u] of porDia) {
      const px = x[dias.indexOf(d)], r = Math.min(12, 7 + Math.sqrt(u.cs.size));
      s += `<g data-dica="${esc([dataBr(d), plural(u.cs.size, 'talhão', 'talhões'), nomeNivel[u.n], ...u.itens].join('|'))}"><circle class="ponto ${CLASSE[u.n]}" cx="${px}" cy="${y}" r="${r}"/><text class="no-ponto ${CLASSE[u.n]}" x="${px}" y="${y + 3.5}" text-anchor="middle">${u.cs.size}</text></g>`;
    }
  });
  // Datas em duas alturas, para caber todas.
  dias.forEach((d, i) => { const baixo = i % 2; s += `<line class="base" x1="${x[i]}" x2="${x[i]}" y1="${h - 32}" y2="${h - (baixo ? 14 : 27)}"/><text class="dia" x="${x[i]}" y="${h - (baixo ? 3 : 16)}" text-anchor="middle">${curta(d)}/${d.slice(2, 4)}</text>`; });
  return `<svg class="grafico" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Linha do tempo das vistorias">${s}</svg>`;
}

// ---------- dica ao passar o mouse ou tocar ----------
{
  const el = document.createElement('div'); el.id = 'dica'; el.hidden = true; document.body.append(el);
  const mostrar = e => {
    const alvo = e.target.closest?.('[data-dica]');
    el.hidden = !alvo;
    if (!alvo) return;
    if (el.dono !== alvo) { el.dono = alvo; el.replaceChildren(...alvo.dataset.dica.split('|').map((t, i) => { const l = document.createElement(i === 1 ? 'strong' : 'span'); l.textContent = t; return l; })); }
    el.style.left = Math.min(innerWidth - el.offsetWidth - 8, Math.max(8, e.clientX + 14)) + 'px';
    el.style.top = (e.clientY + 18 + el.offsetHeight > innerHeight ? e.clientY - el.offsetHeight - 12 : e.clientY + 18) + 'px';
  };
  document.addEventListener('pointermove', mostrar);
  document.addEventListener('pointerdown', mostrar); // no celular, aparece ao tocar
  document.addEventListener('pointerleave', () => { el.hidden = true; });
  document.addEventListener('scroll', () => { el.hidden = true; }, true);
}
