// Conversa com o Supabase. Tem a mesma forma de api.js (a demonstração): o resto do site não muda.
import { SUPABASE } from './conexao.js';
import { SESSAO } from './config.js';

export const demonstracao = null;
const GUARDA = 'sessao', falha = (status, m, erros) => Object.assign(new Error(m), { status, erros });

/* A sessão fica só nesta aba: fechou a aba, acabou. */
let sessao = null, renovando = null;
function guardar(s) {
  sessao = s && { acesso: s.access_token ?? s.acesso, renovacao: s.refresh_token ?? s.renovacao, vence: s.vence ?? Date.now() + s.expires_in * 1000, uso: Date.now() };
  try { sessao ? sessionStorage.setItem(GUARDA, JSON.stringify(sessao)) : sessionStorage.removeItem(GUARDA); } catch { /* sem armazenamento: vale até recarregar */ }
}
function recuperar() {
  try { sessao = JSON.parse(sessionStorage.getItem(GUARDA)); } catch { sessao = null; }
  if (sessao && Date.now() - sessao.uso > SESSAO.limite * 60_000) { const velha = sessao; guardar(null); encerrar(velha.acesso); }
}

async function pedir(caminho, { token = '', json, ...o } = {}) {
  try {
    return await fetch(SUPABASE.url + caminho, { ...o, body: json ? JSON.stringify(json) : o.body, signal: AbortSignal.timeout(60_000),
      headers: { apikey: SUPABASE.chave, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(json ? { 'Content-Type': 'application/json' } : {}) } });
  } catch { throw falha(0, 'Sem conexão com o servidor. Confira a internet e tente de novo'); }
}
const encerrar = (token, alcance = 'local') => pedir(`/auth/v1/logout?scope=${alcance}`, { method: 'POST', token });

async function abrirSessao(tipo, json) {
  const r = await pedir(`/auth/v1/token?grant_type=${tipo}`, { method: 'POST', json });
  if (r.ok) return guardar(await r.json());
  if (r.status === 429) throw falha(429, 'Muitas tentativas. Espere um minuto e tente de novo');
  if (r.status >= 500) throw falha(r.status, 'O login está fora do ar. Tente de novo em instantes');
  if (tipo === 'refresh_token') guardar(null);
  else if ((await r.json().catch(() => ({}))).error_code === 'email_not_confirmed') throw Object.assign(falha(403, 'Falta confirmar o seu e-mail. Digite o código que enviamos ou peça outro'), { confirmar: json.email });
  throw falha(401, tipo === 'password' ? 'E-mail ou senha incorretos' : 'Sua sessão terminou. Entre de novo');
}
/** Entra com a sessão recém-aberta. Sem permissão para usar o sistema, ela é encerrada na hora. */
async function entrarNaConta() {
  try { return await chamar('GET', '/eu'); } catch (e) { const t = sessao?.acesso; guardar(null); if (t) encerrar(t).catch(() => {}); throw e; }
}
async function tokenAtual() {
  if (!sessao) return '';
  // Vários pedidos ao mesmo tempo esperam a mesma renovação.
  if (sessao.vence - Date.now() < 60_000) await (renovando ??= abrirSessao('refresh_token', { refresh_token: sessao.renovacao }).finally(() => { renovando = null; }));
  return sessao?.acesso ?? '';
}

async function chamar(metodo, rota, corpo) {
  const token = await tokenAtual();
  let o = { method: metodo, token };
  if (metodo !== 'GET') {
    if (corpo?.fotos?.some?.(f => f?.foto instanceof Blob)) {
      const { fotos, ...dados } = corpo, f = new FormData();
      f.append('dados', JSON.stringify(dados));
      for (const x of fotos) { f.append('foto', x.foto, 'foto.jpg'); f.append('mini', x.mini, 'mini.jpg'); }
      o.body = f;
    } else o.json = corpo ?? {};
  }
  // A função roda ao lado do banco, em São Paulo, e não onde a pessoa estiver.
  const r = await pedir(`/functions/v1/api${rota}?forceFunctionRegion=${SUPABASE.regiao}`, o), d = await r.json().catch(() => ({}));
  if (r.ok) { if (sessao) guardar(sessao); return d; }
  if (r.status === 401) guardar(null);
  throw falha(r.status, d.message ?? 'O servidor não respondeu como esperado. Tente de novo', d.erros);
}

export async function api(metodo, rota, corpo) {
  switch (rota) {
    case '/estado': {
      recuperar();
      if (sessao) try { return { usuario: await chamar('GET', '/eu') }; } catch (e) { if (![401, 403].includes(e.status)) throw e; guardar(null); }
      return { usuario: null };
    }
    case '/entrar': {
      guardar(null);
      await abrirSessao('password', { email: String(corpo.email).trim().toLowerCase(), password: corpo.senha });
      return entrarNaConta();
    }
    case '/cadastro/confirmar': {
      guardar(null);
      const r = await pedir('/auth/v1/verify', { method: 'POST', json: { type: 'email', email: corpo.pedido, token: corpo.codigo } });
      if (r.status === 429) throw falha(429, 'Muitas tentativas. Espere um minuto e tente de novo');
      if (r.status >= 500) throw falha(r.status, 'Não foi possível confirmar agora. Tente de novo em instantes');
      if (!r.ok) throw falha(422, 'O e-mail não foi confirmado', { codigo: 'Código incorreto ou vencido. Confira o e-mail mais recente' });
      guardar(await r.json());
      // E-mail confirmado, mas o acesso ainda depende da liberação: o servidor diz o que falta.
      try { return await entrarNaConta(); } catch (e) { if (e.status === 403) return { pendente: true, falta: e.message }; throw e; }
    }
    case '/cadastro/reenviar': {
      const r = await pedir('/auth/v1/resend', { method: 'POST', json: { type: 'signup', email: corpo.pedido } });
      if (r.status === 429) throw falha(429, 'Espere um minuto antes de pedir outro código');
      if (!r.ok) throw falha(r.status, 'Não conseguimos enviar o e-mail. Tente de novo em instantes');
      return {};
    }
    case '/sair': { const t = sessao?.acesso; guardar(null); if (t) await encerrar(t).catch(() => {}); return {}; }
    case '/conta/sair-dos-outros': {
      const r = await encerrar(await tokenAtual(), 'others');
      if (!r.ok) throw falha(r.status, 'Não foi possível desconectar agora. Tente de novo');
      return {};
    }
    case '/conta': { const r = await chamar(metodo, rota, corpo); if (metodo === 'DELETE') guardar(null); return r; }
    default: return chamar(metodo, rota, corpo);
  }
}
