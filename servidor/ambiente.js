// Valores que o próprio Supabase preenche ao rodar a função. Nenhum deles fica escrito no projeto.
export const URL_BASE = Deno.env.get('SUPABASE_URL');
export const BANCO = Deno.env.get('SUPABASE_DB_URL');
export const PUBLICA = Deno.env.get('SUPABASE_ANON_KEY');
export const CHAVE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
