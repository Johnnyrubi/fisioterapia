// Regras de contratos e cobranças. Só contas, sem tela: servidor e página usam o mesmo arquivo.
// Datas são textos AAAA-MM-DD e valores são centavos.
export const MESES = { Mensal: 1, Trimestral: 3, Anual: 12 };
export const PRECO = { Mensal: 'valor_mensal', Trimestral: 'valor_trimestral', Anual: 'valor_anual', Avulso: 'valor' };
export const ANTECEDENCIA = 10; // dias antes do vencimento em que a próxima cobrança aparece
export const AVISO_FIM = 10;    // dias antes do fim em que um plano manual pede renovação

const dois = n => String(n).padStart(2, '0');
export const hoje = (d = new Date()) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
export function somarDias(dia, n) {
  const [a, m, d] = dia.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}
/** Soma meses. Dia 31 vira o último dia nos meses curtos. */
export function somarMeses(dia, n) {
  const [a, m, d] = dia.split('-').map(Number), total = a * 12 + m - 1 + n;
  const ano = Math.floor(total / 12), mes = total % 12;
  return `${ano}-${dois(mes + 1)}-${dois(Math.min(d, new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate()))}`;
}

/** Formas de pagamento que um serviço oferece. */
export const formas = s => s.modalidade !== 'Plano' ? ['Avulso'] : Object.keys(MESES).filter(f => s[PRECO[f]]);

/** Fim do período contratado. Avulso não tem. "base" é o começo da última renovação. */
export const fimDe = c => MESES[c.forma] ? somarMeses(c.base, MESES[c.forma] * c.periodos) : '';

export function situacaoContrato(c, dia) {
  if (c.cancelado_em) return 'Cancelada';
  if (!MESES[c.forma]) return 'Avulsa';
  if (c.renovacao === 'Automática') return 'Ativa';
  const fim = fimDe(c);
  return fim <= dia ? 'Vencida' : fim <= somarDias(dia, AVISO_FIM) ? 'Vence em breve' : 'Ativa';
}
export const situacaoCobranca = (k, dia) => k.pago_em ? 'Paga' : k.vencimento < dia ? 'Atrasada' : 'A vencer';

/** Situação de pagamento de um contrato, pelas cobranças dele. */
export function pagamentoDe(cobrancas, dia) {
  const s = cobrancas.map(k => situacaoCobranca(k, dia));
  return s.includes('Atrasada') ? 'Atrasado' : s.includes('A vencer') ? 'A pagar' : s.length ? 'Em dia' : '';
}

/** Renova o que é automático: acrescenta os períodos que já começaram ou estão perto. Devolve os vencimentos novos. */
export function renovarSozinho(c, dia) {
  const novos = [];
  if (c.cancelado_em || !MESES[c.forma] || c.renovacao !== 'Automática') return novos;
  while (fimDe(c) <= somarDias(dia, ANTECEDENCIA)) { novos.push(fimDe(c)); c.periodos++; }
  return novos;
}

/** Cobranças de um mês (AAAA-MM). No mês atual entram também as atrasadas dos anteriores. */
export const doMes = (cobrancas, mes, dia) => cobrancas.filter(k =>
  k.vencimento.startsWith(mes) || k.pago_em.startsWith(mes) || (dia.startsWith(mes) && !k.pago_em && k.vencimento < dia));

export function resumir(cobrancas, mes, dia) {
  const soma = teste => cobrancas.reduce((t, k) => teste(k) ? t + Number(k.valor) : t, 0);
  return {
    recebido: soma(k => k.pago_em.startsWith(mes)),
    aReceber: soma(k => !k.pago_em && k.vencimento >= dia && k.vencimento.startsWith(mes)),
    atrasado: soma(k => !k.pago_em && k.vencimento < dia),
  };
}
