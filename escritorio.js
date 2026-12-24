'use strict';
let mapa, camadas = new Map(), todas = [], filtradas = [], aberta = null, limite = 100, urls = [], perto = false, historico = [], avisoRede = '';

// `vis` são os problemas do lançamento que passam no filtro.
const piorDaOc = oc => pior(...oc.vis.flatMap(p => [p.nt, p.nc]));

function filtrar() {
  const de = $('#de').value, ate = $('#ate').value, tipo = $('#tipo').value, item = $('#item').value, q = semAcento($('#faz').value.trim());
  filtradas = todas.filter(oc => {
    const d = oc.data.slice(0, 10);
    oc.vis = pontosDe(oc).filter(p => (!tipo || p.tipo === tipo) && (!item || p.itens.includes(item)));
    return oc.vis.length && (!de || d >= de) && (!ate || d <= ate)
      && (!q || talhoesDe(chavesDe(oc.vis)).some(t => t.faz.includes(q) || semAcento(t.nomeFaz).includes(q)));
  });
  aberta = null; limite = 100;
  pintarMapa(); desenhar();
}

// Cada talhão fica com a cor da vistoria mais recente dentro do filtro.
function pintarMapa() {
  const ultimo = new Map();
  perto = mapa.getZoom() >= 13; // de longe o contorno branco esconderia as cores
  for (const oc of filtradas) for (const p of oc.vis) for (const c of p.talhoes) {
    const u = ultimo.get(c);
    if (!u) ultimo.set(c, { oc, n: pior(p.nt, p.nc) });
    else if (u.oc === oc) u.n = pior(u.n, p.nt, p.nc);
  }
  for (const [c, camada] of camadas) {
    const u = ultimo.get(c);
    camada.setStyle(u ? { stroke: perto, color: '#fff', weight: 1.5, fillColor: COR[u.n], fillOpacity: perto ? .75 : 1 } : { stroke: perto, color: '#fff', weight: .6, fillOpacity: perto ? .04 : .3, fillColor: '#fff' });
    camada.oc = u?.oc;
  }
  const area = [...ultimo.keys()].reduce((s, c) => s + (talhoes.get(c)?.area || 0), 0);
  const n = filtradas.reduce((s, oc) => s + oc.vis.length, 0);
  $('#resumo').innerHTML = `<strong>${n.toLocaleString('pt-BR')} ${n === 1 ? 'ocorrência' : 'ocorrências'}</strong><p class="fino">${ultimo.size.toLocaleString('pt-BR')} talhões, ${num(area, 0)} ha</p>${avisoRede ? `<p class="erro">${avisoRede}</p>` : ''}`;
}

function desenhar() {
  $('#lista').innerHTML = filtradas.slice(0, limite).map(oc => `<button class="oc" data-id="${esc(oc.id)}" aria-expanded="${oc.id === aberta}" style="--n:${COR[piorDaOc(oc)]}"><strong>${esc(itensDe(oc.vis).map(rotulo).join(', ') || CATALOGO[oc.vis[0].tipo].nome)}</strong>
    ${porFazenda(chavesDe(oc.vis)).map(x => `<span>${esc(x.nome)}: ${x.ts.length > 1 ? 'talhões' : 'talhão'} ${x.ts.map(t => esc(t.n)).join(', ')}</span>`).join('')}
    <span class="fino">${dataBr(oc.data)}${oc.quem ? ', ' + esc(oc.quem) : ''}${oc.fotos.length ? `, ${oc.fotos.length} foto${oc.fotos.length > 1 ? 's' : ''}` : ''}</span></button>${oc.id === aberta ? '<div class="aberta" id="aberta"></div>' : ''}`).join('')
    + (filtradas.length > limite ? '<div class="aberta"><button data-mais>Mostrar mais</button></div>' : '')
    || '<p style="padding:16px">Nenhuma ocorrência com esses filtros.</p>';
}

async function abrir(id, irAoMapa = true) {
  aberta = aberta === id ? null : id;
  urls.forEach(URL.revokeObjectURL); urls = [];
  const i = filtradas.findIndex(o => o.id === id);
  if (i >= limite) limite = i + 20;
  desenhar();
  if (!aberta) return;
  const oc = filtradas[i], b = limites(talhoesDe(chavesDe(oc.vis)));
  if (irAoMapa && b) mapa.fitBounds(b, { padding: [60, 60], maxZoom: 16 });
  const fotos = (await Promise.all(oc.fotos.map(blobDaFoto))).filter(Boolean);
  if (aberta !== id) return;
  urls = fotos.map(x => URL.createObjectURL(x));
  $('#aberta').innerHTML = `${urls.length ? `<div class="fotos">${urls.map((u, n) => `<a href="${u}" target="_blank"><img src="${u}" alt="Foto ${n + 1}"></a>`).join('')}</div>` : ''}<pre class="msg">${esc(mensagem(oc))}</pre><button class="zap" data-zap>Enviar no WhatsApp</button>`;
  $(`#lista [data-id="${CSS.escape(id)}"]`).scrollIntoView({ block: 'nearest' });
}

function opcoesItem() {
  const antes = $('#item').value, tipo = $('#tipo').value, itens = itensDe(todas.flatMap(pontosDe).filter(p => !tipo || p.tipo === tipo)).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  $('#item').innerHTML = '<option value="">Todos</option>' + itens.map(i => `<option value="${esc(i)}">${esc(rotulo(i))}</option>`).join('');
  $('#item').value = itens.includes(antes) ? antes : '';
}

$('#lista').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if ('mais' in b.dataset) { limite += 100; desenhar(); }
  else if ('zap' in b.dataset) enviarWhatsApp(filtradas.find(o => o.id === aberta));
  else abrir(b.dataset.id);
});
$('#tipo').onchange = () => { opcoesItem(); filtrar(); };
for (const s of ['#de', '#ate', '#item']) $(s).onchange = filtrar;
$('#faz').oninput = filtrar;
$('#exportar').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csvPowerBI(filtradas)], { type: 'text/csv' }));
  a.download = `ocorrencias_${agora().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};

async function juntar() {
  todas = [...NUVEM ? vistoriasRecebidas() : await dbLer('oc'), ...historico].sort((a, b) => b.data.localeCompare(a.data));
}

// A cada 30 segundos traz o que chegou do campo, sem fechar o que está aberto.
async function atualizar() {
  if (document.hidden) return;
  const antes = avisoRede;
  let mudou = false;
  try { mudou = await receber(); avisoRede = ''; }
  catch (e) { avisoRede = e.status === 401 ? 'Sua entrada venceu. Recarregue a página para entrar de novo.' : 'Sem conexão. O que está na tela pode estar desatualizado.'; }
  if (!mudou && antes === avisoRede) return;
  const id = aberta;
  if (mudou) { await juntar(); opcoesItem(); }
  filtrar();
  if (id && filtradas.some(o => o.id === id)) abrir(id, false);
}

(async () => {
  try {
    if (NUVEM && !(await sb.auth.getSession()).data.session) await telaEntrar('');
    await carregarTalhoes();
    historico = await lerBase('historico.json').catch(() => null) || [];
    if (NUVEM) await receber();
    await juntar();
  } catch (e) { $('#resumo').textContent = 'Não consegui abrir os dados: ' + e.message; return; }
  $('#tipo').innerHTML = '<option value="">Todos</option>' + Object.entries(CATALOGO).map(([k, v]) => `<option value="${k}">${v.nome}</option>`).join('');
  opcoesItem();
  $('#de').value = `${new Date().getFullYear()}-01-01`;
  $('#legenda').innerHTML = '<strong>Última vistoria</strong>' + [['ALTO', 'Alto'], ['BAIXO', 'Baixo'], ['AUSENTE', 'Ausente'], ['', 'Sem nível']].map(([k, r]) => `<span><i style="background:${COR[k]}"></i>${r}</span>`).join('');
  mapa = criarMapa('mapa');
  for (const t of talhoes.values()) if (t.centro) {
    const c = L.polygon(t.g, { weight: .6 }).addTo(mapa);
    c.on('click', () => { if (c.oc && aberta !== c.oc.id) abrir(c.oc.id, false); });
    camadas.set(t.c, c);
  }
  mapa.fitBounds(limites([...talhoes.values()]));
  filtrar();
  mapa.on('zoomend', () => { if (mapa.getZoom() >= 13 !== perto) pintarMapa(); });
  if (NUVEM) { setInterval(atualizar, 30000); document.addEventListener('visibilitychange', atualizar); }
})();
