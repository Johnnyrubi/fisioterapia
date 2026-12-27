// Regras da API de demonstração. O servidor real precisa cumprir as mesmas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hoje, somarDias } from '../public/financas.js';

let n = 0;
const nova = async () => (await import(`../public/api.js?${++n}`)).api;
const demo = { email: 'demo@exemplo.com', senha: 'demonstracao' };
const pessoa = { nome: 'Bia Reis', email: 'bia@clinica.com', telefone: '11987654321', senha: 'Vento&Mar-1987', confirmar: 'Vento&Mar-1987' };
const status = s => e => e.status === s;
const novoPaciente = { nome: 'Teste', nascimento: '1990-01-01', telefone: '11987650000', situacao: 'Alta' };

test('sem entrar, ou depois de sair, nada é entregue', async () => {
  const api = await nova();
  for (const r of ['/pacientes', '/profissionais', '/usuarios', '/contratos', '/financas', '/documentos', '/documentos/51']) await assert.rejects(api('GET', r), status(401));
  await api('POST', '/entrar', demo); await api('POST', '/sair');
  await assert.rejects(api('GET', '/pacientes'), status(401));
});
test('conta criada por conta própria só entra depois de liberada, e não vira administração', async () => {
  const api = await nova();
  await api('POST', '/cadastro', { ...pessoa, admin: true, aprovado: true });
  assert.deepEqual(await api('POST', '/cadastro/confirmar', { codigo: '123456' }), { pendente: true });
  await assert.rejects(api('GET', '/pacientes'), status(401));
  await assert.rejects(api('POST', '/entrar', pessoa), status(403));
  await api('POST', '/entrar', demo);
  const u = (await api('GET', '/usuarios')).find(x => x.email === pessoa.email);
  assert.equal(u.admin, false);
  await api('POST', `/usuarios/${u.id}/liberar`);
  await api('POST', '/sair'); await api('POST', '/entrar', pessoa);
  assert.ok((await api('GET', '/pacientes')).length);
  await assert.rejects(api('GET', '/usuarios'), status(403));
  await assert.rejects(api('GET', '/financas'), status(403));
  await assert.rejects(api('POST', '/financas/1/receber', {}), status(403));
  await assert.rejects(api('POST', `/usuarios/${u.id}/liberar`), status(403));
  await assert.rejects(api('DELETE', '/usuarios/1'), status(403));
});
test('cinco senhas erradas travam o login, mesmo com a senha certa depois', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1_000 });
  const api = await nova();
  for (let i = 0; i < 5; i++) await assert.rejects(api('POST', '/entrar', { ...demo, senha: 'x' }), status(401));
  await assert.rejects(api('POST', '/entrar', demo), status(429));
  t.mock.timers.tick(60_001);
  assert.equal((await api('POST', '/entrar', demo)).id, 1);
});
test('código de confirmação também tem limite, e sem pedido não quebra', async () => {
  const api = await nova();
  await assert.rejects(api('POST', '/cadastro/confirmar', { codigo: '123456' }), status(409));
  await api('POST', '/cadastro', pessoa);
  for (let i = 0; i < 5; i++) await assert.rejects(api('POST', '/cadastro/confirmar', { codigo: '0' }), status(422));
  await assert.rejects(api('POST', '/cadastro/confirmar', { codigo: '123456' }), status(429));
});
test('senha nunca sai na resposta', async () => {
  const api = await nova();
  await api('POST', '/entrar', demo);
  await api('POST', '/usuarios', pessoa);
  assert.ok(!/senha|Vento|demonstracao/.test(JSON.stringify(await api('GET', '/usuarios'))));
});
test('endereços estranhos e cadastros que não existem dão 404', async () => {
  const api = await nova();
  await api('POST', '/entrar', demo);
  for (const r of ['/constructor', '/__proto__', '/toString']) await assert.rejects(api('GET', r), status(404), r);
  await assert.rejects(api('PUT', '/pacientes/999', novoPaciente), status(404));
});
test('administração não exclui a si mesma nem é editada por fora', async () => {
  const api = await nova();
  await api('POST', '/entrar', demo);
  await assert.rejects(api('DELETE', '/usuarios/1'), status(409));
  await assert.rejects(api('PUT', '/usuarios/1', pessoa), status(405));
  await assert.rejects(api('DELETE', '/conta', { senha: demo.senha }), status(409));
});
test('paciente: cria, edita, recusa CPF repetido e fisioterapeuta inexistente, exclui', async () => {
  const api = await nova();
  await api('POST', '/entrar', demo);
  const p = await api('POST', '/pacientes', { ...novoPaciente, cpf: '529.982.247-25' });
  await assert.rejects(api('POST', '/pacientes', { ...novoPaciente, cpf: '52998224725' }), e => !!e.erros.cpf);
  await assert.rejects(api('POST', '/pacientes', { ...novoPaciente, profissional_id: '999' }), e => !!e.erros.profissional_id);
  assert.equal((await api('PUT', `/pacientes/${p.id}`, { ...novoPaciente, nome: 'Outro' })).nome, 'Outro');
  await api('DELETE', `/pacientes/${p.id}`);
  assert.ok(!(await api('GET', '/pacientes')).some(x => x.id === p.id));
});
test('excluir fisioterapeuta solta os pacientes dele', async () => {
  const api = await nova();
  await api('POST', '/entrar', demo);
  await api('DELETE', '/profissionais/1');
  assert.ok(!(await api('GET', '/pacientes')).some(x => x.profissional_id === '1'));
});

const contrato = { paciente_id: '16', servico_id: '34', forma: 'Mensal', valor: '600,00', inicio: hoje(), dias: 'qua,seg' };
const dele = async (api, id) => (await api('GET', '/financas')).filter(k => k.contrato_id === id);
test('contrato gera uma cobrança e guarda o preço combinado, mesmo se o serviço mudar', async () => {
  const api = await nova();
  await api('POST', '/entrar', demo);
  const c = await api('POST', '/contratos', contrato);
  assert.deepEqual([c.dias, c.valor, c.pagamento, c.situacao], ['seg,qua', '60000', 'A pagar', 'Ativo']);
  const s = (await api('GET', '/servicos')).find(x => x.id === 34);
  await api('PUT', '/servicos/34', { ...s, valor_mensal: '999', valor_trimestral: '', valor_anual: '' });
  assert.deepEqual((await dele(api, c.id)).map(k => k.valor), ['60000']);
  await api('GET', '/contratos');
  assert.equal((await dele(api, c.id)).length, 1);
});
test('contrato recusa dias a menos, forma que o serviço não tem, paciente e serviço inexistentes', async () => {
  const api = await nova();
  await api('POST', '/entrar', demo);
  for (const [troca, campo] of [[{ dias: 'seg' }, 'dias'], [{ dias: 'seg,seg' }, 'dias'], [{ dias: 'seg,dom' }, 'dias'], [{ forma: 'Avulso' }, 'forma'], [{ paciente_id: '999' }, 'paciente_id'], [{ servico_id: '999' }, 'servico_id'], [{ valor: '-5' }, 'valor'], [{ inicio: '1990-01-01' }, 'inicio']])
    await assert.rejects(api('POST', '/contratos', { ...contrato, ...troca }), e => !!e.erros?.[campo], campo);
});
test('receber, não receber duas vezes, desfazer', async () => {
  const api = await nova();
  await api('POST', '/entrar', demo);
  const c = await api('POST', '/contratos', contrato), [k] = await dele(api, c.id);
  await assert.rejects(api('POST', `/financas/${k.id}/receber`, { pago_em: '2999-01-01', meio: 'Pix' }), e => !!e.erros.pago_em);
  assert.equal((await api('POST', `/financas/${k.id}/receber`, { pago_em: hoje(), meio: 'Pix', valor: '1' })).valor, '60000');
  await assert.rejects(api('POST', `/financas/${k.id}/receber`, { pago_em: hoje(), meio: 'Pix' }), status(409));
  assert.equal((await api('POST', `/financas/${k.id}/desfazer`)).situacao, 'A vencer');
});
test('cancelar mantém o que venceu e retira o que ia vencer', async () => {
  const api = await nova();
  await api('POST', '/entrar', demo);
  const c = await api('POST', '/contratos', { ...contrato, inicio: somarDias(hoje(), -25) });
  assert.deepEqual((await dele(api, c.id)).map(k => k.situacao), ['Atrasada', 'A vencer']);
  await api('POST', `/contratos/${c.id}/cancelar`);
  assert.deepEqual((await dele(api, c.id)).map(k => k.situacao), ['Atrasada']);
  await assert.rejects(api('POST', `/contratos/${c.id}/cancelar`), status(409));
});
test('renovar só perto do fim, com valor novo e uma cobrança a mais', async () => {
  const api = await nova();
  await api('POST', '/entrar', demo);
  const lista = await api('GET', '/contratos'), perto = lista.find(c => c.situacao === 'Vence em breve'), ativo = lista.find(c => c.situacao === 'Ativo');
  await assert.rejects(api('POST', `/contratos/${ativo.id}/renovar`, { valor: '1' }), status(409));
  const r = await api('POST', `/contratos/${perto.id}/renovar`, { valor: '3.300,00' });
  assert.equal(r.situacao, 'Ativo');
  assert.deepEqual((await dele(api, perto.id)).map(k => k.valor), ['315000', '330000']);
});
test('paciente e serviço com contrato não são apagados', async () => {
  const api = await nova();
  await api('POST', '/entrar', demo);
  await assert.rejects(api('DELETE', '/pacientes/11'), status(409));
  await assert.rejects(api('DELETE', '/servicos/34'), status(409));
});

const blob = (tipo = 'image/jpeg', n = 10) => new Blob([new Uint8Array(n)], { type: tipo });
const doc = { paciente_id: '11', nome: 'Postura', categoria: 'Avaliação', data: hoje() };
test('documento de texto: guarda autor, corrige o texto e não muda de tipo', async () => {
  const api = await nova();
  await api('POST', '/entrar', demo);
  await assert.rejects(api('POST', '/documentos', { ...doc, tipo: 'Texto' }), e => !!e.erros.texto);
  const d = await api('POST', '/documentos', { ...doc, tipo: 'Texto', texto: 'a\nb', autor: 'Outra pessoa' });
  assert.equal(d.autor, 'Conta de demonstração');
  assert.ok(!('texto' in d));
  await api('PUT', `/documentos/${d.id}`, { ...doc, tipo: 'Foto', texto: 'c' });
  const v = await api('GET', `/documentos/${d.id}`);
  assert.deepEqual([v.tipo, v.texto, !!v.alterado_em], ['Texto', 'c', true]);
});
test('fotos: exige termo assinado, de 1 a 6, só JPEG e com limite de tamanho', async () => {
  const api = await nova();
  await api('POST', '/entrar', demo);
  const f = { foto: blob(), mini: blob() }, foto = { ...doc, tipo: 'Foto' };
  await assert.rejects(api('POST', '/documentos', { ...foto, paciente_id: '16', fotos: [f] }), e => /termo/.test(e.erros.paciente_id));
  for (const fotos of [undefined, [], 'x', Array(7).fill(f), [{ foto: blob('image/svg+xml'), mini: blob() }], [{ foto: blob('image/jpeg', 5e6), mini: blob() }], [null]])
    await assert.rejects(api('POST', '/documentos', { ...foto, fotos }), e => !!e.erros.fotos);
  assert.equal((await api('POST', '/documentos', { ...foto, fotos: [f, f] })).minis.length, 2);
});
