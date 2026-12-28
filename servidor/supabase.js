// Entrada da função "api" no Supabase: liga as regras (rotas.js) ao banco, às contas e às fotos de verdade.
import postgres from 'npm:postgres@3.4.7';
import { atender } from './rotas.js';
import { BANCO, CHAVE, PUBLICA, URL_BASE } from './ambiente.js';

const banco = postgres(BANCO, { prepare: false, max: 3, idle_timeout: 20, connect_timeout: 10 });
const sql = (q, p = []) => banco.unsafe(q, p);
const tx = f => banco.begin(t => f((q, p = []) => t.unsafe(q, p)));

const mestre = { apikey: CHAVE, Authorization: `Bearer ${CHAVE}` };
const pedir = (caminho, { json, ...o } = {}) => fetch(URL_BASE + caminho, { ...o, headers: { ...(json ? { 'Content-Type': 'application/json' } : {}), ...o.headers }, body: json ? JSON.stringify(json) : o.body, signal: AbortSignal.timeout(20_000) });
async function exigir(r, oque) {
  if (!r.ok) throw new Error(`${oque}: ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r;
}

const contas = {
  async quem(token) {
    const r = await pedir('/auth/v1/user', { headers: { apikey: PUBLICA, Authorization: `Bearer ${token}` } });
    if (r.status >= 500) await exigir(r, 'contas');
    if (!r.ok) { await r.body?.cancel(); return null; }
    const u = await r.json();
    return u.email_confirmed_at ? u.id : null; // sem e-mail confirmado, não há acesso
  },
  async criar(email, password, confirmada = true) {
    const r = await pedir('/auth/v1/admin/users', { method: 'POST', headers: mestre, json: { email, password, email_confirm: confirmada } });
    if (r.status === 422) { const e = await r.json(); if (['email_exists', 'user_already_exists'].includes(e.error_code)) return null; throw new Error(`contas: ${e.error_code}`); }
    return (await (await exigir(r, 'contas')).json()).id;
  },
  async confirmada(id) { return !!(await (await exigir(await pedir(`/auth/v1/admin/users/${id}`, { headers: mestre }), 'contas')).json()).email_confirmed_at; },
  /** Quem gera, envia e confere o código é o Supabase, com o SMTP configurado no painel. */
  async enviarCodigo(email) {
    const r = await pedir('/auth/v1/resend', { method: 'POST', headers: { apikey: PUBLICA }, json: { type: 'signup', email } });
    if (r.ok) return void await r.body?.cancel();
    console.error(`envio do código: ${r.status} ${(await r.text()).slice(0, 200)}`);
    if (r.status === 429) throw Object.assign(new Error('Muitos cadastros agora. Espere alguns minutos e tente de novo'), { status: 429 });
    throw Object.assign(new Error('Não conseguimos enviar o e-mail de confirmação. Tente de novo em instantes'), { status: 503 });
  },
  async apagar(id) { const r = await pedir(`/auth/v1/admin/users/${id}`, { method: 'DELETE', headers: mestre }); if (r.status !== 404) await exigir(r, 'contas'); },
  async trocarSenha(id, password) { await exigir(await pedir(`/auth/v1/admin/users/${id}`, { method: 'PUT', headers: mestre, json: { password } }), 'contas'); },
  async conferirSenha(email, password) {
    const r = await pedir('/auth/v1/token?grant_type=password', { method: 'POST', headers: { apikey: PUBLICA }, json: { email, password } });
    if (r.status === 429) throw Object.assign(new Error('Muitas tentativas. Espere um minuto e tente de novo'), { status: 429 });
    if (!r.ok) { await r.body?.cancel(); return false; }
    // A sessão aberta só para conferir é encerrada em seguida.
    const { access_token } = await r.json();
    await pedir('/auth/v1/logout?scope=local', { method: 'POST', headers: { apikey: PUBLICA, Authorization: `Bearer ${access_token}` } });
    return true;
  },
};
const fotos = {
  // Sem cópia na rede: foto excluída deixa de abrir na hora.
  async guardar(caminho, bytes) { await exigir(await pedir(`/storage/v1/object/fotos/${caminho}`, { method: 'POST', headers: { ...mestre, 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store, max-age=0' }, body: bytes }), 'fotos'); },
  async apagar(prefixes) { await exigir(await pedir('/storage/v1/object/fotos', { method: 'DELETE', headers: mestre, json: { prefixes } }), 'fotos'); },
  async assinar(paths, expiresIn) {
    const links = await (await exigir(await pedir('/storage/v1/object/sign/fotos', { method: 'POST', headers: mestre, json: { paths, expiresIn } }), 'fotos')).json();
    return links.map(l => l.signedURL ? `${URL_BASE}/storage/v1${l.signedURL}` : '');
  },
};

// Qualquer site pode chamar, porque quem abre a porta é a sessão enviada no cabeçalho, nunca um cookie.
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE', 'Access-Control-Max-Age': '86400' };
const responder = (status, corpo) => new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

async function lerCorpo(req) {
  if (req.method === 'GET' || !req.body) return {};
  if (Number(req.headers.get('content-length') ?? 0) > 26e6) throw Object.assign(new Error('As fotos são grandes demais'), { status: 413 });
  if (!(req.headers.get('content-type') ?? '').startsWith('multipart/form-data')) return req.json().catch(() => ({}));
  const f = await req.formData(), corpo = JSON.parse(String(f.get('dados') ?? '{}'));
  const bytes = async x => x instanceof Blob ? new Uint8Array(await x.arrayBuffer()) : null;
  const inteiras = f.getAll('foto'), minis = f.getAll('mini');
  corpo.fotos = await Promise.all(inteiras.map(async (x, i) => ({ foto: await bytes(x), mini: await bytes(minis[i]) })));
  return corpo;
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  try {
    const rota = new URL(req.url).pathname.replace(/^(\/functions\/v1)?\/api/, '') || '/';
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
    return responder(200, await atender({ metodo: req.method, rota, corpo: await lerCorpo(req), token }, { sql, tx, contas, fotos }));
  } catch (e) {
    if (e.status) return responder(e.status, { message: e.message, erros: e.erros });
    if (e.code === '23505') return responder(409, { message: 'Já existe um cadastro com estes dados' });
    console.error(e); // o detalhe fica no registro do Supabase, nunca na resposta
    return responder(500, { message: 'O servidor não conseguiu concluir. Tente de novo em instantes' });
  }
});
