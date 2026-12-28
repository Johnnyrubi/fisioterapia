-- O código da administração só é gasto quando a pessoa entra com o e-mail confirmado.
-- Até lá, ele fica anotado aqui. Um e-mail digitado errado não inutiliza o código.
alter table public.usuarios add column convite text not null default '';
