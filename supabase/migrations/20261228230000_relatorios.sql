-- Relatórios de finanças que cada clínica cria. "config" guarda só as escolhas (período, filtros, grupo), não os resultados.
create table public.relatorios (
  id bigint generated always as identity primary key,
  clinica_id bigint not null references public.clinicas (id),
  nome text not null, config jsonb not null,
  criado_em timestamptz not null default now(),
  unique (clinica_id, nome)
);
alter table public.relatorios enable row level security;
revoke all on public.relatorios from anon, authenticated;
