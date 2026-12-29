import test from 'node:test';
import assert from 'node:assert/strict';
import { andar, clonar, conflitos, diasEntre, encaixar, ladoALado, periodo, validarSessao } from '../public/agenda.js';

const s = (id, inicio, fim, x) => ({ id, dia: '2026-12-28', inicio, fim, pacientes: '', ...x });

test('sessão: confere horários e normaliza os alunos', () => {
  const ok = { dia: '2026-12-28', inicio: '08:00', fim: '09:00', pacientes: '12,3,12' };
  assert.deepEqual([validarSessao(ok).erros, validarSessao(ok).valores.pacientes], [{}, '3,12']);
  for (const [x, campo] of [[{ fim: '08:10' }, 'fim'], [{ fim: '07:00' }, 'fim'], [{ inicio: '25:00' }, 'inicio'], [{ dia: '2026-02-30' }, 'dia'], [{ dia: '' }, 'dia'],
    [{ pacientes: '1 or 1=1' }, 'pacientes'], [{ pacientes: Array.from({ length: 31 }, (_, i) => i + 1).join(',') }, 'pacientes']]) assert.ok(validarSessao({ ...ok, ...x }).erros[campo], JSON.stringify(x));
  assert.deepEqual(Object.keys(validarSessao(ok, true).valores), ['dia', 'inicio', 'fim']);
});
test('encaixa de 15 em 15 minutos, dentro do dia', () => {
  assert.deepEqual([encaixar(487, 60), encaixar(488, 60), encaixar(-30, 60), encaixar(1439, 60)], [480, 495, 0, 1365]);
});
test('períodos de cada vista', () => {
  assert.deepEqual(periodo('dia', '2026-12-28'), ['2026-12-28', '2026-12-28']);
  assert.deepEqual(periodo('semana', '2026-12-28'), ['2026-12-27', '2027-01-02']);
  assert.deepEqual(periodo('mes', '2026-12-28'), ['2026-11-29', '2027-01-02']);
  assert.deepEqual(periodo('ano', '2026-12-28'), ['2026-01-01', '2026-12-31']);
  assert.equal(diasEntre(...periodo('mes', '2026-02-10')).length % 7, 0);
  assert.deepEqual(['dia', 'semana', 'mes', 'ano'].map(v => andar(v, '2027-01-31', 1)), ['2027-02-01', '2027-02-07', '2027-02-28', '2028-01-31']);
});
test('sessões no mesmo horário dividem o espaço; encostadas, não', () => {
  const l = ladoALado([s(1, '08:00', '09:00'), s(2, '08:30', '09:30'), s(3, '09:00', '10:00'), s(4, '10:00', '11:00')]);
  assert.deepEqual([1, 2, 3, 4].map(i => [l.get(i).coluna, l.get(i).de]), [[0, 2], [1, 2], [0, 2], [0, 1]]);
});
test('clone vem logo depois; sem espaço no dia, fica ao lado', () => {
  assert.deepEqual(clonar(s(1, '08:00', '09:30', { pacientes: '3' })), { dia: '2026-12-28', inicio: '09:30', fim: '11:00', pacientes: '3' });
  assert.equal(clonar(s(1, '22:30', '23:30')).inicio, '22:30');
});
test('avisa só o aluno que já está ocupado', () => {
  const a = s(1, '08:00', '09:00', { pacientes: '3,4' });
  assert.deepEqual(conflitos(a, [a, s(2, '08:30', '09:30', { pacientes: '4,5' }), s(3, '09:00', '10:00', { pacientes: '3' })]), ['4']);
});
