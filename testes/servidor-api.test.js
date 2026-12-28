import test from 'node:test';
import assert from 'node:assert/strict';
import { montar, pessoa, jpegComSegredo } from './apoio.js';
import { diaNoBrasil } from '../servidor/rotas.js';
import { somarDias } from '../public/financas.js';

const st = s => e => { assert.equal(e.status, s, e.message); return true; };
const erro = campo => e => { assert.ok(e.erros?.[campo], `${campo}: ${e.message} ${JSON.stringify(e.erros)}`); return true; };
const hoje = diaNoBrasil(new Date());
async function comAdmin() {
  const m = await montar();
  const { codigo_admin, codigo_equipe } = (await m.sql('select * from clinicas'))[0];
  await m.cadastrar(pessoa(0, { codigo: codigo_admin }));
  const api = m.entrar(pessoa(0).email, pessoa(0).senha);
  await api('GET', '/eu');
  return { m, codigo_admin, codigo_equipe, api };
}
const paciente = { nome: 'Ana Lima', nascimento: '1990-01-01', telefone: '11987654321', situacao: 'Em tratamento', termo: '1' };
const plano = { modalidade: 'Plano', nome: 'Plano 2x', frequencia: '2 vezes na semana', renovacao: 'Automática', valor_mensal: '640', situacao: 'Ativo' };

test('primeiro acesso exige o código, que só vale uma vez', async () => {
  const m = await montar(), { codigo_admin } = (await m.sql('select * from clinicas'))[0];
  for (const codigo of ['', 'errado', undefined, { a: 1 }]) await assert.rejects(m.anonimo('POST', '/cadastro', pessoa(0, { codigo })), erro('codigo'));
  for (const n of [0, 1]) await m.cadastrar(pessoa(n, { codigo: codigo_admin }));
  assert.equal((await m.sql('select codigo_admin from clinicas'))[0].codigo_admin, codigo_admin, 'cadastrar não gasta o código, só entrar');
  const dois = await Promise.allSettled([0, 1].map(n => m.entrar(pessoa(n).email, pessoa(n).senha)('GET', '/eu')));
  const [dona] = dois.filter(x => x.status === 'fulfilled');
  assert.equal(dois.filter(x => x.status === 'fulfilled').length, 1);
  assert.deepEqual([dona.value.admin, 'convite' in dona.value], [true, false]);
  assert.equal(dois.find(x => x.status === 'rejected').reason.status, 403, 'quem chega depois espera a liberação');
  await assert.rejects(m.anonimo('POST', '/cadastro', pessoa(2, { codigo: codigo_admin })), erro('codigo'));
});
test('clínica nova: separada, sem acesso até ser liberada, e a dona vira administração dela', async () => {
  const { m } = await comAdmin();
  for (const clinica of ['', '  ', 'x'.repeat(121)]) await assert.rejects(m.anonimo('POST', '/cadastro', pessoa(2, { tipo: 'nova', clinica })), erro('clinica'));
  assert.deepEqual(await m.cadastrar(pessoa(2, { tipo: 'nova', clinica: 'Mover Bem', liberada: true })), { pedido: pessoa(2).email, email: pessoa(2).email });
  const dona = m.entrar(pessoa(2).email, pessoa(2).senha);
  for (const r of ['/eu', '/pacientes', '/financas']) await assert.rejects(dona('GET', r), st(403), r);
  await m.sql("update clinicas set liberada = true where nome = 'Mover Bem'");
  const eu = await dona('GET', '/eu');
  assert.deepEqual([eu.admin, eu.clinica, eu.codigo_equipe.length], [true, 'Mover Bem', 12]);
  assert.equal((await dona('GET', '/usuarios')).length, 1);
  await assert.rejects(m.anonimo('POST', '/cadastro', pessoa(2, { tipo: 'nova', clinica: 'Outra' })), erro('email'));
});
test('sem o código do e-mail ninguém entra; conta criada em Acessos já nasce confirmada', async () => {
  const { m, api, codigo_equipe } = await comAdmin(), p = pessoa(1);
  await m.anonimo('POST', '/cadastro', { ...p, codigo: codigo_equipe });
  assert.equal(m.enviados.at(-1), p.email);
  assert.equal(m.entrar(p.email, p.senha), null);
  assert.equal(m.confirmar(p.email, '000000'), false);
  assert.ok(m.confirmar(p.email) && m.entrar(p.email, p.senha));
  const antes = m.enviados.length;
  await api('POST', '/usuarios', pessoa(2));
  assert.equal(m.enviados.length, antes);
  assert.equal((await m.entrar(pessoa(2).email, pessoa(2).senha)('GET', '/eu')).aprovado, true);
});
test('se o e-mail não sai, o cadastro é desfeito e o código da clínica continua valendo', async () => {
  const m = await montar(), { codigo_admin } = (await m.sql('select * from clinicas'))[0], enviar = m.contas.enviarCodigo;
  m.contas.enviarCodigo = async () => { throw Object.assign(new Error('fora do ar'), { status: 503 }); };
  await assert.rejects(m.anonimo('POST', '/cadastro', pessoa(0, { codigo: codigo_admin })), st(503));
  await assert.rejects(m.anonimo('POST', '/cadastro', pessoa(0, { tipo: 'nova', clinica: 'X' })), st(503));
  assert.deepEqual([m.porEmail.size, (await m.sql('select 1 from usuarios')).length, (await m.sql('select 1 from clinicas')).length], [0, 0, 1]);
  m.contas.enviarCodigo = enviar;
  await m.cadastrar(pessoa(0, { codigo: codigo_admin }));
  assert.equal((await m.entrar(pessoa(0).email, pessoa(0).senha)('GET', '/eu')).admin, true);
});
test('cadastro sem confirmação dá lugar a um novo; o confirmado, nunca', async () => {
  const { m, codigo_equipe } = await comAdmin(), p = pessoa(1, { codigo: codigo_equipe });
  await m.anonimo('POST', '/cadastro', { ...p, email: 'errado@clinica.com' });
  await m.anonimo('POST', '/cadastro', p); // mesmo telefone, e-mail corrigido
  assert.deepEqual([m.porEmail.has('errado@clinica.com'), m.porEmail.has(p.email)], [false, true]);
  await assert.rejects(m.anonimo('POST', '/cadastro', p), st(429), 'não vira enxurrada de e-mails');
  await m.sql("update usuarios set criado_em = now() - interval '2 minutes'");
  await m.cadastrar(p);
  await m.sql("update usuarios set criado_em = now() - interval '2 minutes'");
  await assert.rejects(m.anonimo('POST', '/cadastro', p), erro('email'));
  assert.ok(m.entrar(p.email, p.senha));

  await m.anonimo('POST', '/cadastro', pessoa(2, { tipo: 'nova', clinica: 'Primeira' }));
  await m.sql("update usuarios set criado_em = now() - interval '2 minutes'");
  await m.anonimo('POST', '/cadastro', pessoa(2, { tipo: 'nova', clinica: 'Segunda' }));
  assert.deepEqual((await m.sql('select nome from clinicas where not liberada')).map(c => c.nome), ['Segunda']);
});
test('enxurrada de clínicas falsas é barrada, sem deixar conta solta', async () => {
  const { m } = await comAdmin(), antes = m.porEmail.size;
  await m.sql("insert into clinicas (nome) select 'x' from generate_series(1, 30)");
  await assert.rejects(m.anonimo('POST', '/cadastro', pessoa(3, { tipo: 'nova', clinica: 'Real' })), st(429));
  assert.equal(m.porEmail.size, antes);
});
test('sem sessão, nada é entregue', async () => {
  const { m } = await comAdmin();
  for (const r of ['/eu', '/pacientes', '/usuarios', '/financas', '/documentos', '/contratos']) await assert.rejects(m.anonimo('GET', r), st(401), r);
});
test('equipe: pede acesso com o código, espera a liberação e não vira administração', async () => {
  const { m, api, codigo_equipe } = await comAdmin();
  assert.deepEqual(await m.cadastrar(pessoa(1, { codigo: codigo_equipe, admin: true, aprovado: true })), { pedido: pessoa(1).email, email: pessoa(1).email });
  const bia = m.entrar(pessoa(1).email, pessoa(1).senha);
  await assert.rejects(bia('GET', '/pacientes'), st(403));
  const u = (await api('GET', '/usuarios')).find(x => x.email === pessoa(1).email);
  assert.deepEqual([u.admin, u.aprovado, 'auth_id' in u], [false, false, false]);
  await api('POST', `/usuarios/${u.id}/liberar`);
  assert.deepEqual(await bia('GET', '/pacientes'), []);
  assert.ok(!('codigo_equipe' in await bia('GET', '/eu')));
  for (const [me, r] of [['GET', '/usuarios'], ['GET', '/financas'], ['POST', `/usuarios/${u.id}/liberar`], ['DELETE', '/usuarios/1'], ['POST', '/financas/1/receber']]) await assert.rejects(bia(me, r), st(403), r);
  await api('DELETE', `/usuarios/${u.id}`);
  await assert.rejects(bia('GET', '/pacientes'), st(401));
});
test('uma clínica nunca vê nem altera nada da outra', async () => {
  const { m, api } = await comAdmin();
  const { codigo_admin } = (await m.sql("insert into clinicas (nome, liberada) values ('Outra', true) returning *"))[0];
  await m.cadastrar(pessoa(1, { codigo: codigo_admin }));
  const outra = m.entrar(pessoa(1).email, pessoa(1).senha);
  const p = await api('POST', '/pacientes', paciente), s = await api('POST', '/servicos', plano);
  const c = await api('POST', '/contratos', { paciente_id: String(p.id), servico_id: String(s.id), forma: 'Mensal', valor: '640', inicio: hoje, dias: 'seg,qua' });
  const [k] = await api('GET', '/financas'), d = await api('POST', '/documentos', { paciente_id: String(p.id), tipo: 'Texto', categoria: 'Exame', nome: 'X', data: hoje, texto: 'sigilo' });
  const u = (await api('GET', '/usuarios'))[0];
  for (const r of ['/pacientes', '/servicos', '/contratos', '/financas', '/documentos', '/profissionais']) assert.deepEqual(await outra('GET', r), [], r);
  assert.equal((await outra('GET', '/usuarios')).length, 1);
  for (const [me, r, corpo] of [['GET', `/documentos/${d.id}`], ['DELETE', `/documentos/${d.id}`], ['PUT', `/pacientes/${p.id}`, paciente], ['DELETE', `/pacientes/${p.id}`], ['POST', `/contratos/${c.id}/cancelar`], ['POST', `/financas/${k.id}/receber`, { pago_em: hoje, meio: 'Pix' }], ['DELETE', `/usuarios/${u.id}`]])
    await assert.rejects(outra(me, r, corpo), st(404), `${me} ${r}`);
  await assert.rejects(outra('POST', '/documentos', { paciente_id: String(p.id), tipo: 'Texto', categoria: 'Exame', nome: 'X', data: hoje, texto: 'x' }), erro('paciente_id'));
  await assert.rejects(outra('POST', '/contratos', { paciente_id: String(p.id), servico_id: String(s.id), forma: 'Mensal', valor: '1', inicio: hoje, dias: 'seg,qua' }), erro('paciente_id'));
  await assert.rejects(m.sql("insert into documentos (clinica_id, paciente_id, tipo, categoria, nome, data, autor) values (2, $1::bigint, 'Texto', '', '', now(), '')", [p.id]), /foreign key/, 'o banco também barra');
});
test('banco trancado para o navegador', async () => {
  const { m } = await comAdmin();
  for (const { tablename: t, rowsecurity } of await m.sql("select tablename, rowsecurity from pg_tables where schemaname = 'public'")) {
    assert.ok(rowsecurity, t);
    for (const papel of ['anon', 'authenticated']) assert.equal((await m.sql(`select has_table_privilege('${papel}', 'public.${t}', 'select, insert, update, delete') as pode`))[0].pode, false, t);
  }
  assert.equal((await m.sql('select public from storage.buckets'))[0].public, false);
});
test('paciente: grava, devolve igual, recusa CPF repetido e texto malicioso é só texto', async () => {
  const { api } = await comAdmin();
  const mau = "'; drop table pacientes; --";
  const p = await api('POST', '/pacientes', { ...paciente, cpf: '529.982.247-25', queixa: mau });
  assert.deepEqual([p.cpf, p.queixa, p.nascimento, p.termo, p.profissional_id], ['52998224725', mau, '1990-01-01', '1', '']);
  assert.deepEqual(await api('GET', '/pacientes'), [p]);
  await assert.rejects(api('POST', '/pacientes', { ...paciente, cpf: '52998224725' }), erro('cpf'));
  await assert.rejects(api('POST', '/pacientes', { ...paciente, profissional_id: '1 or 1=1' }), erro('profissional_id'));
  const f = await api('POST', '/profissionais', { nome: 'Rui', crefito: '1-f', situacao: 'Atendendo' });
  assert.equal((await api('PUT', `/pacientes/${p.id}`, { ...paciente, termo: '', profissional_id: String(f.id) })).termo, '');
  await api('DELETE', `/profissionais/${f.id}`);
  assert.equal((await api('GET', '/pacientes'))[0].profissional_id, '');
  await api('DELETE', `/pacientes/${p.id}`);
});
test('endereços estranhos dão 404', async () => {
  const { api } = await comAdmin();
  for (const r of ['/constructor', '/clinicas', '/auditoria', '/pacientes;drop', '/pacientes/1/x', '/../eu']) await assert.rejects(api('GET', r), st(404), r);
});
test('contrato: cobra uma vez por período, mesmo com acessos ao mesmo tempo', async () => {
  const { m, api } = await comAdmin();
  const p = await api('POST', '/pacientes', paciente), s = await api('POST', '/servicos', plano);
  const base = { paciente_id: String(p.id), servico_id: String(s.id), forma: 'Mensal', valor: '600', inicio: somarDias(hoje, -25), dias: 'qua,seg' };
  await assert.rejects(api('POST', '/contratos', { ...base, dias: 'seg' }), erro('dias'));
  await assert.rejects(api('POST', '/contratos', { ...base, forma: 'Anual' }), erro('forma'));
  const c = await api('POST', '/contratos', base);
  assert.deepEqual([c.nome, c.servico, c.dias, c.valor, c.pagamento, c.situacao], ['Ana Lima', 'Plano 2x', 'seg,qua', '60000', 'Atrasado', 'Ativa']);
  assert.deepEqual((await api('GET', '/financas')).map(k => k.situacao), ['Atrasada', 'A vencer']);
  m.agora = () => new Date(Date.now() + 40 * 864e5);
  await Promise.all([1, 2, 3].map(() => api('GET', '/contratos')));
  const ks = await api('GET', '/financas');
  assert.equal(new Set(ks.map(k => k.vencimento)).size, ks.length);
  assert.ok(ks.length >= 3);
  m.agora = () => new Date();
  await assert.rejects(api('DELETE', `/pacientes/${p.id}`), st(409));
  await assert.rejects(api('DELETE', `/servicos/${s.id}`), st(409));
});
test('receber, não receber duas vezes, desfazer e cancelar', async () => {
  const { api } = await comAdmin();
  const p = await api('POST', '/pacientes', paciente), s = await api('POST', '/servicos', plano);
  const c = await api('POST', '/contratos', { paciente_id: String(p.id), servico_id: String(s.id), forma: 'Mensal', valor: '600', inicio: somarDias(hoje, -25), dias: 'seg,qua' });
  const [k] = await api('GET', '/financas'), pago = { pago_em: hoje, meio: 'Pix' };
  const r = await Promise.allSettled([1, 2].map(() => api('POST', `/financas/${k.id}/receber`, pago)));
  assert.equal(r.filter(x => x.status === 'fulfilled').length, 1);
  assert.equal((await api('POST', `/financas/${k.id}/desfazer`)).situacao, 'Atrasada');
  assert.equal((await api('POST', `/contratos/${c.id}/cancelar`)).situacao, 'Cancelada');
  assert.deepEqual((await api('GET', '/financas')).map(x => x.situacao), ['Atrasada']);
  await assert.rejects(api('POST', `/contratos/${c.id}/cancelar`), st(409));
});
test('plano manual renova no fim, com valor novo', async () => {
  const { api } = await comAdmin();
  const p = await api('POST', '/pacientes', paciente), s = await api('POST', '/servicos', { ...plano, renovacao: 'Manual' });
  const c = await api('POST', '/contratos', { paciente_id: String(p.id), servico_id: String(s.id), forma: 'Mensal', valor: '600', inicio: somarDias(hoje, -25), dias: 'seg,qua' });
  assert.equal(c.situacao, 'Vence em breve');
  assert.equal((await api('POST', `/contratos/${c.id}/renovar`, { valor: '650,00' })).situacao, 'Ativa');
  assert.deepEqual((await api('GET', '/financas')).map(k => k.valor), ['60000', '65000']);
});
test('fotos: exige termo, limpa os dados escondidos, e excluir apaga os arquivos', async () => {
  const { m, api } = await comAdmin();
  const p = await api('POST', '/pacientes', paciente), sem = await api('POST', '/pacientes', { ...paciente, termo: '' });
  const f = { foto: jpegComSegredo(), mini: jpegComSegredo() }, doc = { paciente_id: String(p.id), tipo: 'Foto', categoria: 'Avaliação', nome: 'Postura', data: hoje };
  await assert.rejects(api('POST', '/documentos', { ...doc, paciente_id: String(sem.id), fotos: [f] }), erro('paciente_id'));
  for (const fotos of [undefined, [], 'x', Array(7).fill(f), [{ foto: new TextEncoder().encode('<svg onload=x>'), mini: f.mini }], [null]]) await assert.rejects(api('POST', '/documentos', { ...doc, fotos }), erro('fotos'));
  assert.equal(m.arquivos.size, 0);
  const d = await api('POST', '/documentos', { ...doc, fotos: [f, f] });
  assert.equal(d.minis.length, 2);
  assert.equal(m.arquivos.size, 4);
  for (const b of m.arquivos.values()) assert.ok(!new TextDecoder().decode(b).includes('SEGREDO') && b.at(-1) === 0xd9);
  assert.equal((await api('GET', `/documentos/${d.id}`)).fotos.length, 2);
  await assert.rejects(api('DELETE', `/pacientes/${p.id}`), st(409));
  await api('DELETE', `/documentos/${d.id}`);
  assert.equal(m.arquivos.size, 0);
});
test('se o banco falhar, a foto enviada não fica solta', async () => {
  const { m, api } = await comAdmin();
  const p = await api('POST', '/pacientes', paciente), f = { foto: jpegComSegredo(), mini: jpegComSegredo() };
  const tx = m.tx; m.tx = async () => { throw new Error('queda'); };
  await assert.rejects(api('POST', '/documentos', { paciente_id: String(p.id), tipo: 'Foto', categoria: 'Exame', nome: 'X', data: hoje, fotos: [f] }), /queda/);
  m.tx = tx;
  assert.equal(m.arquivos.size, 0);
});
test('texto: autor vem da sessão, tipo não muda, e tudo fica registrado', async () => {
  const { m, api } = await comAdmin();
  const p = await api('POST', '/pacientes', paciente);
  const doc = { paciente_id: String(p.id), categoria: 'Evolução', nome: 'Dia 1', data: hoje };
  const d = await api('POST', '/documentos', { ...doc, tipo: 'Texto', texto: 'a\nb', autor: 'Outra pessoa' });
  assert.deepEqual([d.autor, 'texto' in d, d.alterado_em], ['Pessoa A', false, '']);
  await api('PUT', `/documentos/${d.id}`, { ...doc, tipo: 'Foto', texto: 'c' });
  const v = await api('GET', `/documentos/${d.id}`);
  assert.deepEqual([v.tipo, v.texto, !!v.alterado_em], ['Texto', 'c', true]);
  assert.deepEqual((await m.sql("select acao from auditoria where alvo = 'documentos' order by id")).map(x => x.acao), ['cadastrou', 'alterou', 'abriu']);
});
test('minha conta: dados, senha e a última administração não some', async () => {
  const { m, api } = await comAdmin();
  assert.equal((await api('PUT', '/conta', { nome: 'Nova', telefone: '11911112222', admin: false })).admin, true);
  await assert.rejects(api('PUT', '/senha', { atual: 'errada', nova: 'Outra#Frase-55' }), erro('atual'));
  await assert.rejects(api('PUT', '/senha', { atual: pessoa(0).senha, nova: '123' }), erro('nova'));
  await api('PUT', '/senha', { atual: pessoa(0).senha, nova: 'Outra#Frase-55' });
  assert.ok(m.entrar(pessoa(0).email, 'Outra#Frase-55'));
  await assert.rejects(api('DELETE', '/conta', { senha: 'x' }), erro('senha'));
  await assert.rejects(api('DELETE', '/conta', { senha: 'Outra#Frase-55' }), st(409));
});
test('o dia segue o horário de Brasília', () => assert.equal(diaNoBrasil(new Date('2026-12-28T01:30:00Z')), '2026-12-27'));
