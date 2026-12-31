// Relatórios de finanças. Só contas, sem tela: servidor e página usam o mesmo arquivo.
import { somarDias, somarMeses } from './financas.js';

export const PERIODOS = { mes: 'Um mês', m3: '3 meses', m6: '6 meses', m12: '12 meses', ano: 'Ano inteiro', livre: 'Escolher datas' };
export const GRAFICOS = { barras: 'Barras', velas: 'Velas' };
export const COLUNAS_FILTRO = ['descricao', 'forma', 'meio'];
export const COLUNAS = ['nome', 'descricao', 'forma', 'meio', 'vencimento', 'valor', 'situacao'];
const SITUACOES = ['Atrasada', 'A vencer', 'Paga'];
export const MAX_RELATORIOS = 50;

/** Relatórios que já vêm prontos. Os períodos contam a partir do mês em que a pessoa está. */
export const PRONTOS = [
  { nome: 'Quem está em atraso', config: { periodo: 'mes', situacao: 'Atrasada', grupo: 'nome', ordem: 'valor', sentido: -1 } },
  { nome: 'Serviços em 12 meses', config: { periodo: 'm12', grupo: 'descricao' } },
  { nome: 'Recebido no ano, por meio', config: { periodo: 'ano', situacao: 'Paga', grupo: 'meio' } },
];

const ultimoDia = mes => somarDias(somarMeses(`${mes}-01`, 1), -1);
/** Primeiro e último dia do período. "mes" é o mês escolhido, AAAA-MM: 3 meses são ele e os dois antes. */
export function intervalo({ periodo, de, ate }, mes) {
  if (periodo === 'livre' && de && ate) return de <= ate ? [de, ate] : [ate, de];
  if (periodo === 'ano') return [`${mes.slice(0, 4)}-01-01`, `${mes.slice(0, 4)}-12-31`];
  const meses = { m3: 3, m6: 6, m12: 12 }[periodo] ?? 1;
  return [somarMeses(`${mes}-01`, 1 - meses), ultimoDia(mes)];
}
const dentro = (d, de, ate) => d >= de && d <= ate && d !== '';
/** Cobranças que vencem ou foram pagas no período. Se ele inclui hoje, entram também as atrasadas de antes. */
export const doPeriodo = (cobrancas, de, ate, dia) => cobrancas.filter(k =>
  dentro(k.vencimento, de, ate) || dentro(k.pago_em, de, ate) || (dentro(dia, de, ate) && !k.pago_em && k.vencimento < dia));
export function somarPeriodo(cobrancas, de, ate, dia) {
  const soma = teste => cobrancas.reduce((t, k) => teste(k) ? t + Number(k.valor) : t, 0);
  return {
    recebido: soma(k => dentro(k.pago_em, de, ate)),
    aReceber: soma(k => !k.pago_em && k.vencimento >= dia && dentro(k.vencimento, de, ate)),
    atrasado: soma(k => !k.pago_em && k.vencimento < dia),
  };
}

/** Os 12 meses do gráfico: até o próximo mês, ou em volta do mês escolhido quando ele fica fora. */
export function mesesDoGrafico(mes, dia) {
  let fim = somarMeses(`${dia.slice(0, 7)}-01`, 1);
  if (`${mes}-01` > fim || `${mes}-01` < somarMeses(fim, -11)) fim = somarMeses(`${mes}-01`, 5);
  return Array.from({ length: 12 }, (_, i) => somarMeses(fim, i - 11).slice(0, 7));
}
/** Cada cobrança conta uma vez: a paga, no mês em que o dinheiro entrou; a aberta, no mês em que vence. */
export function serie(cobrancas, meses, dia) {
  const por = new Map(meses.map(mes => [mes, { mes, recebido: 0, aVencer: 0, atrasado: 0, total: 0 }]));
  for (const k of cobrancas) {
    const m = por.get((k.pago_em || k.vencimento).slice(0, 7));
    if (!m) continue;
    m[k.pago_em ? 'recebido' : k.vencimento < dia ? 'atrasado' : 'aVencer'] += Number(k.valor);
    m.total += Number(k.valor);
  }
  return [...por.values()];
}
/** Velas: o corpo vai do recebido no mês anterior ao recebido no mês. O pavio sobe até o que entraria se tudo fosse pago. */
export function velas(cobrancas, meses, dia) {
  const todos = serie(cobrancas, [somarMeses(`${meses[0]}-01`, -1).slice(0, 7), ...meses], dia);
  return todos.slice(1).map((m, i) => ({ ...m, abre: todos[i].recebido, fecha: m.recebido, topo: Math.max(m.total, todos[i].recebido, m.recebido), futuro: m.mes > dia.slice(0, 7) }));
}

/** Confere um relatório antes de guardar. O que não for conhecido é descartado. */
export function validarRelatorio(dados) {
  const texto = (v, max = 200) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '';
  const escolha = (v, aceitos) => aceitos.includes(v) ? v : '';
  const c = dados?.config && typeof dados.config === 'object' ? dados.config : {}, data = v => /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
  const nome = texto(dados?.nome, 80), erros = {};
  if (!nome) erros.nome = 'Dê um nome ao relatório';
  return { erros, valores: { nome, config: {
    periodo: escolha(c.periodo, Object.keys(PERIODOS)) || 'mes', de: data(c.de), ate: data(c.ate),
    busca: texto(c.busca), situacao: escolha(c.situacao, SITUACOES), grupo: escolha(c.grupo, COLUNAS), ordem: escolha(c.ordem, COLUNAS), sentido: c.sentido === -1 ? -1 : 1,
    grafico: escolha(c.grafico, Object.keys(GRAFICOS)) || 'barras',
    filtros: Object.fromEntries(COLUNAS_FILTRO.map(k => [k, texto(c.filtros?.[k])]).filter(([, v]) => v)),
  } } };
}

/** Planilha com ponto e vírgula, como o Excel em português abre. Texto que parece fórmula não é executado. */
export function planilha(cabecalho, linhas) {
  const celula = v => { const s = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replaceAll('"', '""')}"`; };
  return '\ufeff' + [cabecalho, ...linhas].map(l => l.map(celula).join(';')).join('\r\n') + '\r\n';
}
