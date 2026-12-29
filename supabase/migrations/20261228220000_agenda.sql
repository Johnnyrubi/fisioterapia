-- Agenda: sessões marcadas e os alunos de cada uma.
-- "inicio" e "fim" são minutos desde a meia-noite, no horário da clínica.
create table public.sessoes (
  id bigint generated always as identity primary key,
  clinica_id bigint not null references public.clinicas (id),
  dia date not null, inicio int not null check (inicio >= 0), fim int not null check (fim < 1440),
  nome text not null default '', observacoes text not null default '',
  servico_id bigint, profissional_id bigint,
  check (fim > inicio),
  unique (clinica_id, id),
  foreign key (clinica_id, servico_id) references public.servicos (clinica_id, id),
  foreign key (clinica_id, profissional_id) references public.profissionais (clinica_id, id) on delete set null (profissional_id)
);
create index sessoes_dia on public.sessoes (clinica_id, dia);
create index sessoes_servico on public.sessoes (clinica_id, servico_id);
create index sessoes_profissional on public.sessoes (clinica_id, profissional_id);

create table public.sessao_pacientes (
  clinica_id bigint not null references public.clinicas (id),
  sessao_id bigint not null, paciente_id bigint not null,
  primary key (sessao_id, paciente_id),
  foreign key (clinica_id, sessao_id) references public.sessoes (clinica_id, id) on delete cascade,
  foreign key (clinica_id, paciente_id) references public.pacientes (clinica_id, id)
);
create index sessao_pacientes_sessao on public.sessao_pacientes (clinica_id, sessao_id);
create index sessao_pacientes_paciente on public.sessao_pacientes (clinica_id, paciente_id);

alter table public.sessoes enable row level security;
alter table public.sessao_pacientes enable row level security;
revoke all on public.sessoes, public.sessao_pacientes from anon, authenticated;
