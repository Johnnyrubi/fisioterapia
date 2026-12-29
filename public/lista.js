// Busca e filtro das listas. Cada cadastro é preparado uma vez só (indexar);
// enquanto a pessoa digita, só se compara texto pronto (filtrar).
import { formatar } from './cadastros.js';

const colador = new Intl.Collator('pt-BR');
export const simples = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Devolve as linhas por nome, ou pela data em "ordem": [{ linha, textos, tudo }]. */
export function indexar(linhas, campos, dados = {}, ordem = '') {
  const nomes = {}, campo = ordem.replace('-', ''), sentido = ordem.startsWith('-') ? -1 : 1; // "-data": mais novo primeiro
  for (const c of campos) if (c.tipo === 'ref') nomes[c.id] = new Map((dados[c.de] ?? []).map(x => [String(x.id), x.nome]));
  return linhas.map(linha => {
    const textos = {}, partes = [];
    for (const c of campos) {
      const v = linha[c.id];
      if (['senha', 'caixa', 'fotos'].includes(c.tipo)) continue;
      const t = textos[c.id] = c.tipo === 'ref' ? nomes[c.id].get(String(v)) ?? '' : formatar(c.tipo === 'data' ? 'dia' : c.tipo, v);
      if (t) partes.push(t);
      if (v && (c.tipo === 'cpf' || c.tipo === 'telefone')) partes.push(v); // acha com ou sem pontuação
    }
    return { linha, textos, tudo: simples(partes.join('\n')) };
  }).sort((a, b) => campo && a.linha[campo] !== b.linha[campo] ? (a.linha[campo] < b.linha[campo] ? -sentido : sentido) : colador.compare(a.linha.nome, b.linha.nome));
}

export function filtrar(indice, busca = '', opcao = '', campo = 'situacao') {
  const termos = simples(busca).split(/\s+/).filter(Boolean);
  if (!termos.length && !opcao) return indice;
  return indice.filter(x => (!opcao || x.linha[campo] === opcao) && termos.every(t => x.tudo.includes(t)));
}

/** Quantos cadastros há em cada opção de um campo. */
export function contar(indice, opcoes, campo = 'situacao') {
  const n = Object.fromEntries(opcoes.map(o => [o, 0]));
  for (const { linha } of indice) if (Object.hasOwn(n, linha[campo])) n[linha[campo]]++;
  return n;
}

/** Ordena por uma coluna. sentido 1 é A a Z ou menor primeiro. O que está vazio fica sempre no fim. */
export function ordenar(indice, c, sentido = 1) {
  if (!c) return indice;
  const numero = c.tipo === 'dinheiro', data = c.tipo === 'data' || c.tipo === 'dia';
  const valor = x => numero || data ? x.linha[c.id] ?? '' : x.textos[c.id] ?? '';
  return [...indice].sort((a, b) => {
    const va = valor(a), vb = valor(b);
    if (!va || !vb) return !va - !vb;
    return sentido * (numero ? va - vb : data ? (va < vb ? -1 : va > vb ? 1 : 0) : colador.compare(va, vb));
  });
}
/** Separa em grupos, na ordem das opções do campo ou de A a Z: [{ nome, itens }]. */
export function agrupar(indice, c) {
  const posicao = n => { const i = c.opcoes?.indexOf(n) ?? -1; return i < 0 ? Infinity : i; };
  return [...Map.groupBy(indice, x => x.textos[c.id] || '')]
    .sort(([a], [b]) => !a - !b || (posicao(a) === posicao(b) ? 0 : posicao(a) - posicao(b)) || colador.compare(a, b) || 0)
    .map(([nome, itens]) => ({ nome: nome || `Sem ${c.rotulo.toLowerCase()}`, itens }));
}
/** Valores que aparecem em uma coluna, para o filtro oferecer só o que existe. */
export const valoresDe = (indice, id) => [...new Set(indice.map(x => x.textos[id]).filter(Boolean))].sort(colador.compare);
/** Filtros por coluna: { coluna: texto escolhido }. */
export const filtrarColunas = (indice, filtros) => {
  const ativos = Object.entries(filtros).filter(([, v]) => v);
  return ativos.length ? indice.filter(x => ativos.every(([id, v]) => x.textos[id] === v)) : indice;
};
