import test from 'node:test';
import assert from 'node:assert/strict';
import { criarVigia } from '../public/inatividade.js';

function montar() {
  let t = 0; const fatos = [];
  const v = criarVigia({ limite: 100, aviso: 20, agora: () => t, aoAvisar: () => fatos.push('aviso'), aoEncerrar: () => fatos.push('fim') });
  v.iniciar();
  return { v, fatos, ir: n => { t = n; v.verificar(); } };
}
test('avisa uma vez e depois encerra uma vez', () => {
  const { fatos, ir } = montar();
  for (const n of [79, 80, 90, 100, 200]) ir(n);
  assert.deepEqual(fatos, ['aviso', 'fim']);
});
test('uso normal adia; depois do aviso só continuar adia', () => {
  const { v, fatos, ir } = montar();
  ir(70); v.tocar(); ir(140); assert.deepEqual(fatos, []);
  ir(150); v.tocar(); v.continuar(); ir(220); assert.deepEqual(fatos, ['aviso']);
});
test('computador que dormiu não volta com a sessão aberta', () => {
  const { v, fatos, ir } = montar();
  v.tocar(); ir(5000); v.continuar(); ir(5001);
  assert.deepEqual(fatos, ['fim']);
});
test('toque na tela depois do limite não ressuscita a sessão', () => {
  let t = 0, fim = 0;
  const v = criarVigia({ limite: 100, aviso: 20, agora: () => t, aoAvisar() {}, aoEncerrar: () => fim++ });
  v.iniciar(); t = 500; v.tocar(); v.verificar();
  assert.equal(fim, 1);
});
