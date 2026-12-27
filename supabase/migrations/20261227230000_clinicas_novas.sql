-- Qualquer clínica pode se cadastrar pelo site, mas só entra depois de liberada.
-- Para liberar: Table Editor, tabela clinicas, marcar "liberada".
alter table public.clinicas add column liberada boolean not null default false;
update public.clinicas set liberada = true;
