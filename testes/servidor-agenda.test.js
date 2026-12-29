import test from 'node:test';
import assert from 'node:assert/strict';
import { montar, pessoa } from './apoio.js';

const st = s => e => { assert.equal(e.status, s, e.message); return true; };
const erro = campo => e => { assert.ok(e.erros?.[campo], `${campo}: ${e.message}`); return true; };
const paciente = n => ({ nome: `Aluno ${n}`, nascimento: '1990-01-01', telefone: '11987654321', situacao: 'Em tratamento' });
const aula = { dia: '2026-12-28', inicio: '08:00', fim: '09:00' }, SEMANA = '/agenda/2026-12-27/2027-01-02';
async function clinica(m, n) {
  const { codigo_admin } = (await m.sql("insert into clinicas (nome, liberada) values ('Teste', true) returning *"))[0];
  const p = pessoa(n, { codigo: codigo_admin });
  if (m.cadastrar) await m.cadastrar(p); else await m.anonimo('POST', '/cadastro', p);
  return m.entrar(p.email, p.senha);
}

test('agenda: cria, move, inclui aluno, edita e exclui', async () => {
  const m = await montar(), api = await clinica(m, 0);
  const a = await api('POST', '/pacientes', paciente(1)), b = await api('POST', '/pacientes', paciente(2));
  const s = await api('POST', '/servicos', { modalidade: 'Sessão', nome: 'Pilates', valor: '100', situacao: 'Ativo' });
  const x = await api('POST', '/agenda', { ...aula, servico_id: String(s.id), pacientes: String(a.id) });
  assert.deepEqual(x, { id: x.id, ...aula, nome: '', observacoes: '', servico_id: String(s.id), profissional_id: '', pacientes: String(a.id) });
  await Promise.all([api('POST', `/agenda/${x.id}/alunos`, { paciente_id: b.id }), api('PUT', `/agenda/${x.id}/horario`, { dia: '2026-12-29', inicio: '10:15', fim: '11:45' })]);
  await api('POST', `/agenda/${x.id}/alunos`, { paciente_id: b.id }); // repetir não duplica
  const [y] = await api('GET', SEMANA);
  assert.deepEqual([y.dia, y.inicio, y.fim, y.pacientes, y.servico_id], ['2026-12-29', '10:15', '11:45', `${a.id},${b.id}`, String(s.id)]);
  assert.deepEqual(await api('GET', '/agenda/2027-02-01/2027-02-28'), []);
  assert.equal((await api('PUT', `/agenda/${x.id}`, { ...y, nome: 'Turma', pacientes: '' })).pacientes, '');
  await assert.rejects(api('DELETE', `/servicos/${s.id}`), st(409));
  await api('POST', `/agenda/${x.id}/alunos`, { paciente_id: a.id });
  await assert.rejects(api('DELETE', `/pacientes/${a.id}`), st(409));
  await api('DELETE', `/agenda/${x.id}`);
  assert.deepEqual(await api('GET', SEMANA), []);
  await api('DELETE', `/pacientes/${a.id}`);
  await assert.rejects(api('PUT', `/agenda/${x.id}/horario`, aula), st(404));
});
test('agenda: recusa horário ruim e cadastro que não existe', async () => {
  const m = await montar(), api = await clinica(m, 0);
  await assert.rejects(api('POST', '/agenda', { ...aula, fim: '07:00' }), erro('fim'));
  for (const c of ['servico_id', 'profissional_id', 'pacientes']) await assert.rejects(api('POST', '/agenda', { ...aula, [c]: '999' }), erro(c));
  for (const r of ['/agenda/2026-01-01/2029-01-01', '/agenda/2026-02-30/2026-03-01', '/agenda/2026-02-02/2026-02-01']) await assert.rejects(api('GET', r), st(422), r);
  await assert.rejects(m.anonimo('GET', SEMANA), st(401));
});
test('agenda: uma clínica não vê, não muda e não usa nada da outra', async () => {
  const m = await montar(), uma = await clinica(m, 0), outra = await clinica(m, 1);
  const p = await uma('POST', '/pacientes', paciente(1)), x = await uma('POST', '/agenda', { ...aula, pacientes: String(p.id) }), y = await outra('POST', '/agenda', aula);
  assert.deepEqual((await outra('GET', SEMANA)).map(s => s.id), [y.id]);
  for (const [me, r, c] of [['PUT', '', aula], ['PUT', '/horario', aula], ['POST', '/alunos', { paciente_id: p.id }], ['DELETE', '']]) await assert.rejects(outra(me, `/agenda/${x.id}${r}`, c), st(404), me + r);
  await assert.rejects(outra('POST', `/agenda/${y.id}/alunos`, { paciente_id: p.id }), st(422));
  await assert.rejects(outra('POST', '/agenda', { ...aula, pacientes: String(p.id) }), erro('pacientes'));
});
