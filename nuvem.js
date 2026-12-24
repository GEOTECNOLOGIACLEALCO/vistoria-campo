'use strict';
// Ligação com o Supabase: entrada, envio dos lançamentos e leitura no escritório.

const NUVEM = !!(CONFIG.url && CONFIG.chave);
if (/^sb_secret_/.test(CONFIG.chave) || (CONFIG.chave.startsWith('eyJ') && atob(CONFIG.chave.split('.')[1]).includes('service_role'))) {
  document.body.textContent = 'O config.js está com a chave secreta do Supabase. Troque pela chave publicável.';
  throw new Error('chave secreta no navegador');
}
const PRAZO = 60000; // sinal fraco: desiste e tenta de novo depois
const sb = NUVEM ? supabase.createClient(CONFIG.url, CONFIG.chave, { global: { fetch: (u, o = {}) => fetch(u, { ...o, signal: o.signal ?? AbortSignal.timeout(PRAZO) }) } }) : null;

const novaRev = () => crypto.randomUUID();
const pendentes = async () => (await dbLer('oc')).filter(o => o.pend);

// ---------- entrada ----------
async function entrar(email, senha, papel) {
  const { data, error } = await sb.auth.signInWithPassword({ email, password: senha });
  if (error) throw new Error(error.status === 400 ? 'E-mail ou senha não conferem.' : 'Não consegui entrar. Veja a internet e tente de novo.');
  const recusar = async m => { await sb.auth.signOut({ scope: 'local' }); throw new Error(m); };
  const r = await sb.from('equipe').select('nome,papel').eq('user_id', data.user.id).maybeSingle();
  if (r.error) await recusar('Não consegui conferir seu cadastro. Tente de novo.');
  if (!r.data) await recusar('Seu usuário ainda não está na equipe. Peça para o responsável cadastrar.');
  if (papel && r.data.papel !== papel) await recusar('Este usuário é do escritório e não lança vistorias.');
  if (localStorage.uid && localStorage.uid !== data.user.id) {
    if ((await pendentes()).length) await recusar(`Este aparelho tem lançamentos de ${localStorage.quem} para enviar. Entre com esse usuário primeiro.`);
    await dbLimpar(['oc', 'fotos']);
  }
  localStorage.uid = data.user.id;
  localStorage.quem = r.data.nome;
  localStorage.papel = r.data.papel;
}

function telaEntrar(papel) {
  return new Promise(ok => {
    const s = document.createElement('section');
    s.className = 'folha'; s.setAttribute('role', 'dialog'); s.setAttribute('aria-modal', 'true'); s.setAttribute('aria-label', 'Entrar');
    s.innerHTML = `<form class="corpo entrar"><div class="marca"><img src="icone.svg" alt="" width="76" height="76"><h2>Vistoria de campo</h2><p class="fino">Entre com seu e-mail e sua senha</p></div>
      <div class="grupo"><label for="email">E-mail</label><input id="email" type="email" required autocomplete="username" autocapitalize="none"></div>
      <div class="grupo"><label for="senha">Senha</label><input id="senha" type="password" required autocomplete="current-password"></div>
      <p class="erro" role="alert" hidden></p><button class="principal">Entrar</button></form>`;
    document.body.append(s);
    s.querySelector('form').onsubmit = async e => {
      e.preventDefault();
      const b = s.querySelector('button'), p = s.querySelector('.erro');
      b.disabled = true; p.hidden = true;
      try { await entrar(s.querySelector('#email').value.trim(), s.querySelector('#senha').value, papel); s.remove(); ok(); }
      catch (x) { p.textContent = x.message; p.hidden = false; b.disabled = false; }
    };
  });
}

async function sair() {
  await sb.auth.signOut({ scope: 'local' });
  await dbLimpar(['oc', 'fotos', 'base']);
  for (const k of ['uid', 'quem', 'papel', 'ultimo']) localStorage.removeItem(k);
  location.reload();
}

// ---------- base de talhões ----------
async function baixarBase(nome) {
  const lista = await sb.storage.from('vistoria-base').list('', { search: nome });
  const versao = lista.data?.find(x => x.name === nome)?.updated_at;
  if (!versao) return null;
  const local = await dbLer('base', nome);
  if (local?.versao === versao) return local.dados;
  const { data, error } = await sb.storage.from('vistoria-base').download(nome);
  if (error) return null;
  const dados = JSON.parse(await data.text());
  await dbGravar('base', { id: nome, versao, dados });
  return dados;
}
// Abre com a cópia do aparelho e confere em segundo plano se há base nova, que vale na próxima abertura.
async function lerBase(nome) {
  if (!NUVEM) { const r = await fetch('dados/' + nome); return r.ok ? r.json() : null; }
  const local = await dbLer('base', nome);
  if (!local) return baixarBase(nome);
  baixarBase(nome).catch(() => {});
  return local.dados;
}

// ---------- fotos ----------
const memoriaFotos = new Map();
async function blobDaFoto(id) {
  const local = await dbLer('fotos', id);
  if (local) return local.blob;
  if (!NUVEM) return null;
  if (!memoriaFotos.has(id)) {
    const { data } = await sb.storage.from('vistoria-fotos').download(`${id}.jpg`);
    if (!data) return null;
    memoriaFotos.set(id, data);
  }
  return memoriaFotos.get(id);
}

// ---------- envio do celular ----------
const semRede = e => !navigator.onLine || !e.status && !e.code || e.status >= 500 || e.status === 429;
let enviando = null, denovo = false;
let estadoEnvio = { estado: 'ok', n: 0 }; // ok | enviando | rede | entrar | erro

function sincronizar() {
  if (!NUVEM) return;
  if (enviando) { denovo = true; return enviando; }
  return enviando = enviarPendentes()
    .catch(e => { console.error(e); return 'erro'; })
    .then(async estado => { estadoEnvio = { estado, n: (await pendentes()).length }; window.aoSincronizar?.(estadoEnvio); })
    .finally(() => { enviando = null; if (denovo) { denovo = false; sincronizar(); } });
}

async function enviarPendentes() {
  const fila = await pendentes();
  if (!fila.length) return 'ok';
  window.aoSincronizar?.({ estado: navigator.onLine ? 'enviando' : 'rede', n: fila.length });
  if (!navigator.onLine) return 'rede';
  const { data: { session }, error } = await sb.auth.getSession();
  if (!session) return error && semRede(error) ? 'rede' : 'entrar';
  let estado = 'ok';
  for (const oc of fila) {
    const e = await enviarUma(oc);
    if (!e) continue;
    if (e.status === 401) return 'entrar';
    if (semRede(e)) return 'rede';
    console.error('Lançamento recusado', oc.id, e);
    estado = 'erro'; // segue com os outros
  }
  return estado;
}

async function enviarUma(oc) {
  if (!oc.apagada) for (const id of oc.fotos) {
    const foto = await dbLer('fotos', id);
    if (!foto || foto.enviada) continue;
    const { error } = await sb.storage.from('vistoria-fotos').upload(`${id}.jpg`, foto.blob, { contentType: 'image/jpeg' });
    // "Duplicate": a foto chegou numa tentativa anterior e só a resposta se perdeu.
    if (error && String(error.statusCode) !== '409') return { status: +error.statusCode || error.status, message: error.message };
    await dbMudar('fotos', id, x => ({ ...x, enviada: true }));
  }
  const { id, data, quem, tipo, itens, talhoes, nt, nc, aerea, obs, fotos, local, cana = '' } = oc;
  const r = await sb.from('vistorias').upsert({ id, data, quem, tipo, itens, talhoes, nt, nc, aerea, obs, fotos, local, cana, pontos: pontosDe(oc), apagada: !!oc.apagada });
  if (r.error) return { status: r.status, code: r.error.code, message: r.error.message };
  // Só dá como enviado se não foi corrigido durante o envio.
  if (oc.apagada) { recebidas.delete(id); if ((await dbLer('oc', id))?.rev === oc.rev) await dbApagar(oc); }
  else await dbMudar('oc', id, x => x.rev === oc.rev ? { ...x, pend: 0 } : x);
  return null;
}

// ---------- leitura no escritório ----------
const recebidas = new Map();
let ultimaMudanca = null;
// Traz só o que mudou desde a última leitura. Devolve se veio algo novo.
async function receber() {
  let mudou = false, maior = ultimaMudanca;
  const desde = ultimaMudanca && new Date(Date.parse(ultimaMudanca) - 120000).toISOString(); // folga para gravações simultâneas
  for (let i = 0; ; i += 1000) {
    let q = sb.from('vistorias').select('*').order('atualizado_em').order('id').range(i, i + 999);
    if (desde) q = q.gte('atualizado_em', desde);
    const { data, error, status } = await q;
    if (error) throw Object.assign(new Error(error.message), { status });
    for (const x of data) {
      if (!maior || x.atualizado_em > maior) maior = x.atualizado_em;
      if (recebidas.get(x.id)?.atualizado_em === x.atualizado_em) continue;
      recebidas.set(x.id, { ...x, data: x.data.slice(0, 16) });
      mudou = true;
    }
    if (data.length < 1000) break;
  }
  ultimaMudanca = maior;
  return mudou;
}
// Cópia no aparelho, para o celular mostrar os lançamentos também sem internet.
const guardarRecebidas = () => dbGravar('base', { id: 'recebidas', ultimaMudanca, dados: [...recebidas.values()] });
async function abrirRecebidas() {
  const b = await dbLer('base', 'recebidas');
  if (!b) return;
  ultimaMudanca = b.ultimaMudanca;
  b.dados.forEach(x => recebidas.set(x.id, x));
}
const vistoriasRecebidas = () => [...recebidas.values()].filter(x => !x.apagada);
