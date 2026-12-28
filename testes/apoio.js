// Postgres de verdade, em memória, com a mesma migração que vai para o Supabase, e contas e fotos de mentira.
import { readdirSync, readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { atender } from '../servidor/rotas.js';

export async function montar() {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`create role anon; create role authenticated; create schema extensions; create extension pgcrypto schema extensions;
    create schema auth; create table auth.users (id uuid primary key);
    create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);`);
  const pasta = new URL('../supabase/migrations/', import.meta.url);
  for (const f of readdirSync(pasta).sort()) await db.exec(readFileSync(new URL(f, pasta), 'utf8'));
  const porEmail = new Map(), sessoes = new Map(), arquivos = new Map(), enviados = [];
  const mundo = {
    db, arquivos, enviados, sessoes, porEmail, agora: () => new Date(),
    sql: async (q, p) => (await db.query(q, p)).rows,
    tx: f => db.transaction(t => f(async (q, p) => (await t.query(q, p)).rows)),
    contas: {
      async criar(email, senha, confirmada = true) { if (porEmail.has(email)) return null; const id = randomUUID(); await db.query('insert into auth.users values ($1)', [id]); porEmail.set(email, { id, senha, confirmada }); return id; },
      async confirmada(id) { return [...porEmail.values()].some(c => c.id === id && c.confirmada); },
      async enviarCodigo(email) { enviados.push(email); porEmail.get(email).codigo = String(100000 + enviados.length); },
      async apagar(id) { await db.query('delete from auth.users where id = $1', [id]); for (const [e, c] of porEmail) if (c.id === id) porEmail.delete(e); },
      async quem(t) { const id = sessoes.get(t); return [...porEmail.values()].some(c => c.id === id && c.confirmada) ? id : null; },
      async conferirSenha(email, senha) { return porEmail.get(email)?.senha === senha; },
      async trocarSenha(id, senha) { for (const c of porEmail.values()) if (c.id === id) c.senha = senha; },
    },
    fotos: {
      async guardar(c, b) { arquivos.set(c, b); }, async apagar(cs) { cs.forEach(c => arquivos.delete(c)); },
      async assinar(cs) { return cs.map(c => `/assinada/${c}`); },
    },
  };
  /** Entra e devolve uma função api(metodo, rota, corpo) daquela pessoa. */
  mundo.entrar = (email, senha) => {
    const c = porEmail.get(email);
    if (c?.senha !== senha || !c.confirmada) return null;
    const token = randomUUID(); sessoes.set(token, c.id);
    return Object.assign((metodo, rota, corpo) => atender({ metodo, rota, corpo, token }, mundo), { token });
  };
  /** Digita o código recebido por e-mail. */
  mundo.confirmar = (email, codigo = porEmail.get(email)?.codigo) => {
    const c = porEmail.get(email);
    if (!c?.codigo || c.codigo !== codigo) return false;
    c.codigo = ''; return c.confirmada = true;
  };
  /** Cadastra e confirma o e-mail, o caminho completo de quem se cadastra pelo site. */
  mundo.cadastrar = async corpo => { const r = await mundo.anonimo('POST', '/cadastro', corpo); mundo.confirmar(r.email); return r; };
  mundo.anonimo = (metodo, rota, corpo) => atender({ metodo, rota, corpo }, mundo);
  return mundo;
}
export const pessoa = (n, x) => ({ nome: `Pessoa ${'ABCDEF'[n]}`, email: `p${n}@clinica.com`, telefone: `1198765432${n}`, senha: 'Vento&Mar-1987', confirmar: 'Vento&Mar-1987', ...x });
/** JPEG mínimo com um bloco EXIF que contém "SEGREDO" e lixo depois do fim. */
export const jpegComSegredo = () => {
  const exif = new TextEncoder().encode('Exif\0\0SEGREDO');
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0, exif.length + 2, ...exif, 0xff, 0xdb, 0, 4, 1, 2, 0xff, 0xda, 0, 3, 1, 9, 9, 0xff, 0, 9, 0xff, 0xd9, ...new TextEncoder().encode('SEGREDO')]);
};
