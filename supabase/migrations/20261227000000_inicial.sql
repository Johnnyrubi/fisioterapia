-- Leve Fisioterapia: tabelas, isolamento por clínica e fotos.
-- O navegador não lê nem grava aqui. Só a função "api" (servidor/) acessa, depois de conferir quem pede.

create table public.clinicas (
  id bigint generated always as identity primary key,
  nome text not null,
  -- Códigos de convite: o da administração vale uma vez, o da equipe serve para pedir acesso.
  codigo_admin text unique default encode(extensions.gen_random_bytes(12), 'hex'),
  codigo_equipe text not null unique default encode(extensions.gen_random_bytes(6), 'hex'),
  criado_em timestamptz not null default now()
);

create table public.usuarios (
  id bigint generated always as identity primary key,
  auth_id uuid not null unique references auth.users (id) on delete cascade,
  clinica_id bigint not null references public.clinicas (id),
  nome text not null, email text not null unique, telefone text not null,
  nascimento date, funcao text not null default '', crefito text not null default '', plano text not null default '',
  admin boolean not null default false,
  aprovado boolean not null default false,
  criado_em timestamptz not null default now(),
  unique (clinica_id, telefone)
);

create table public.profissionais (
  id bigint generated always as identity primary key,
  clinica_id bigint not null references public.clinicas (id),
  nome text not null, crefito text not null, especialidade text not null default '',
  telefone text not null default '', email text not null default '', situacao text not null,
  unique (clinica_id, id), unique (clinica_id, crefito)
);

create table public.pacientes (
  id bigint generated always as identity primary key,
  clinica_id bigint not null references public.clinicas (id),
  nome text not null, nascimento date, cpf text not null default '', telefone text not null default '', email text not null default '',
  convenio text not null default '', queixa text not null default '', observacoes text not null default '',
  profissional_id bigint, situacao text not null, termo boolean not null default false,
  unique (clinica_id, id),
  -- A chave inclui a clínica: nunca aponta para o cadastro de outra.
  foreign key (clinica_id, profissional_id) references public.profissionais (clinica_id, id) on delete set null (profissional_id)
);
create unique index pacientes_cpf on public.pacientes (clinica_id, cpf) where cpf <> '';
create index pacientes_profissional on public.pacientes (clinica_id, profissional_id);

create table public.servicos (
  id bigint generated always as identity primary key,
  clinica_id bigint not null references public.clinicas (id),
  modalidade text not null, nome text not null, frequencia text not null default '', renovacao text not null default '',
  valor bigint check (valor >= 0), valor_mensal bigint check (valor_mensal >= 0),
  valor_trimestral bigint check (valor_trimestral >= 0), valor_anual bigint check (valor_anual >= 0),
  situacao text not null,
  unique (clinica_id, id), unique (clinica_id, nome)
);

create table public.contratos (
  id bigint generated always as identity primary key,
  clinica_id bigint not null references public.clinicas (id),
  paciente_id bigint not null, servico_id bigint not null,
  -- Cópia do que foi combinado: mudar o serviço depois não altera o contrato.
  servico text not null, frequencia text not null default '', renovacao text not null default '',
  forma text not null, valor bigint not null check (valor >= 0), dias text not null default '',
  inicio date not null, base date not null, periodos int not null default 1 check (periodos > 0), cancelado_em date,
  unique (clinica_id, id),
  foreign key (clinica_id, paciente_id) references public.pacientes (clinica_id, id),
  foreign key (clinica_id, servico_id) references public.servicos (clinica_id, id)
);
create index contratos_paciente on public.contratos (clinica_id, paciente_id);
create index contratos_servico on public.contratos (clinica_id, servico_id);

create table public.cobrancas (
  id bigint generated always as identity primary key,
  clinica_id bigint not null references public.clinicas (id),
  contrato_id bigint not null, valor bigint not null check (valor >= 0),
  vencimento date not null, pago_em date, meio text not null default '',
  unique (contrato_id, vencimento), -- a renovação nunca cobra duas vezes o mesmo período
  foreign key (clinica_id, contrato_id) references public.contratos (clinica_id, id)
);
create index cobrancas_contrato on public.cobrancas (clinica_id, contrato_id);

create table public.documentos (
  id bigint generated always as identity primary key,
  clinica_id bigint not null references public.clinicas (id),
  paciente_id bigint not null,
  tipo text not null, categoria text not null, nome text not null, data date not null, texto text not null default '',
  autor text not null, criado_em timestamptz not null default now(), alterado_em timestamptz,
  unique (clinica_id, id),
  foreign key (clinica_id, paciente_id) references public.pacientes (clinica_id, id)
);
create index documentos_paciente on public.documentos (clinica_id, paciente_id);

create table public.fotos (
  id bigint generated always as identity primary key,
  clinica_id bigint not null references public.clinicas (id),
  documento_id bigint not null, ordem int not null,
  caminho text not null unique, caminho_mini text not null unique,
  foreign key (clinica_id, documento_id) references public.documentos (clinica_id, id) on delete cascade
);
create index fotos_documento on public.fotos (clinica_id, documento_id);

-- Quem fez o quê. Não guarda o conteúdo, só a ação.
create table public.auditoria (
  id bigint generated always as identity primary key,
  clinica_id bigint not null references public.clinicas (id),
  usuario_id bigint, usuario text not null, acao text not null, alvo text not null, alvo_id bigint,
  quando timestamptz not null default now()
);
create index auditoria_clinica on public.auditoria (clinica_id, quando desc);

-- Tranca dupla: segurança por linha ligada sem nenhuma liberação, e nenhum direito para o navegador.
do $$ declare t text; begin
  foreach t in array array['clinicas','usuarios','profissionais','pacientes','servicos','contratos','cobrancas','documentos','fotos','auditoria'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;
alter default privileges in schema public revoke all on tables from anon, authenticated;

-- Pasta privada das fotos: só JPEG, até 4 MB. Sem políticas, o navegador só abre com link assinado pela função.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 4194304, array['image/jpeg']);

insert into public.clinicas (nome) values ('Leve Fisioterapia');
