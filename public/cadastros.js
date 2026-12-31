// Definição dos cadastros. O servidor e a tela usam este mesmo arquivo:
// para criar um campo novo, basta acrescentar uma linha em "campos".
export const CADASTROS = {
  pacientes: {
    titulo: 'Pacientes', um: 'paciente',
    campos: [
      { id: 'nome', rotulo: 'Nome completo', tipo: 'texto', obrigatorio: true, largo: true },
      { id: 'nascimento', rotulo: 'Data de nascimento', tipo: 'data', obrigatorio: true },
      { id: 'cpf', rotulo: 'CPF', tipo: 'cpf', unico: true },
      { id: 'telefone', rotulo: 'Telefone', tipo: 'telefone', obrigatorio: true },
      { id: 'email', rotulo: 'E-mail', tipo: 'email' },
      { id: 'convenio', rotulo: 'Convênio', tipo: 'texto', ajuda: 'Deixe vazio se for particular' },
      { id: 'profissional_id', rotulo: 'Fisioterapeuta responsável', tipo: 'ref', de: 'profissionais' },
      { id: 'queixa', rotulo: 'Queixa principal', tipo: 'texto', largo: true },
      { id: 'observacoes', rotulo: 'Observações', tipo: 'area', largo: true },
      { id: 'situacao', rotulo: 'Situação', tipo: 'opcao', opcoes: ['Em tratamento', 'Aguardando avaliação', 'Alta'], obrigatorio: true },
      { id: 'termo', rotulo: 'Termo de consentimento assinado', tipo: 'caixa', largo: true },
    ],
    // Vêm da matrícula. A tela calcula e não guarda.
    extras: [
      { id: 'matricula', rotulo: 'Matrícula', tipo: 'texto', grupo: true },
      { id: 'pagamento', rotulo: 'Pagamento', tipo: 'texto', grupo: true },
      { id: 'valor', rotulo: 'Valor', tipo: 'dinheiro' },
    ],
    colunas: ['nome', 'telefone', 'queixa', 'profissional_id', 'matricula', 'valor', 'situacao'],
  },
  profissionais: {
    titulo: 'Fisioterapeutas', um: 'fisioterapeuta',
    campos: [
      { id: 'nome', rotulo: 'Nome completo', tipo: 'texto', obrigatorio: true, largo: true },
      { id: 'crefito', rotulo: 'CREFITO', tipo: 'texto', obrigatorio: true, unico: true, maiusculas: true },
      { id: 'especialidade', rotulo: 'Especialidade', tipo: 'texto' },
      { id: 'telefone', rotulo: 'Telefone', tipo: 'telefone' },
      { id: 'email', rotulo: 'E-mail', tipo: 'email' },
      { id: 'situacao', rotulo: 'Situação', tipo: 'opcao', opcoes: ['Atendendo', 'Afastado'], obrigatorio: true },
    ],
    colunas: ['nome', 'crefito', 'especialidade', 'telefone', 'situacao'],
  },
  // "quando" mostra e valida o campo só naquela modalidade. Valores ficam guardados em centavos.
  servicos: {
    titulo: 'Serviços', um: 'serviço', filtro: 'modalidade',
    campos: [
      { id: 'modalidade', rotulo: 'Modalidade', tipo: 'opcao', opcoes: ['Consulta', 'Sessão', 'Plano'], obrigatorio: true, largo: true },
      { id: 'nome', rotulo: 'Nome do serviço', tipo: 'texto', obrigatorio: true, unico: true, largo: true },
      { id: 'valor', rotulo: 'Valor', tipo: 'dinheiro', obrigatorio: true, quando: { modalidade: ['Consulta', 'Sessão'] }, ajuda: 'Cobrado a cada atendimento' },
      { id: 'frequencia', rotulo: 'Frequência', tipo: 'opcao', opcoes: ['2 vezes na semana', '4 vezes na semana'], obrigatorio: true, quando: { modalidade: ['Plano'] } },
      { id: 'renovacao', rotulo: 'Renovação', tipo: 'opcao', opcoes: ['Automática', 'Manual'], obrigatorio: true, quando: { modalidade: ['Plano'] }, ajuda: 'O que acontece quando o período pago termina' },
      { id: 'valor_mensal', rotulo: 'Pagamento mensal', tipo: 'dinheiro', quando: { modalidade: ['Plano'] }, ajuda: 'Preencha pelo menos uma forma de pagamento' },
      { id: 'valor_trimestral', rotulo: 'Pagamento trimestral', tipo: 'dinheiro', quando: { modalidade: ['Plano'] }, ajuda: 'Valor total dos 3 meses' },
      { id: 'valor_anual', rotulo: 'Pagamento anual', tipo: 'dinheiro', quando: { modalidade: ['Plano'] }, ajuda: 'Valor total dos 12 meses' },
      { id: 'situacao', rotulo: 'Situação', tipo: 'opcao', opcoes: ['Ativo', 'Inativo'], obrigatorio: true, ajuda: 'Inativo deixa de ser oferecido, sem apagar o cadastro' },
    ],
    colunas: ['nome', 'modalidade', 'valor', 'situacao'],
    aoMenosUm: { campos: ['valor_mensal', 'valor_trimestral', 'valor_anual'], quando: { modalidade: ['Plano'] }, erro: 'Preencha o valor de pelo menos uma forma de pagamento' },
  },
  // Liga um paciente a um serviço. "extras" são colunas calculadas, que não aparecem na ficha.
  contratos: {
    titulo: 'Matrículas', um: 'matrícula', feminino: true,
    campos: [
      { id: 'paciente_id', rotulo: 'Paciente', tipo: 'ref', de: 'pacientes', obrigatorio: true, largo: true },
      { id: 'servico_id', rotulo: 'Serviço', tipo: 'ref', de: 'servicos', obrigatorio: true, largo: true },
      { id: 'forma', rotulo: 'Forma de pagamento', tipo: 'opcao', opcoes: ['Avulso', 'Mensal', 'Trimestral', 'Anual'], obrigatorio: true },
      { id: 'valor', rotulo: 'Valor combinado', tipo: 'dinheiro', obrigatorio: true, ajuda: 'Vem do serviço. Mude se houver desconto' },
      { id: 'inicio', rotulo: 'Início', tipo: 'dia', obrigatorio: true, ajuda: 'A primeira cobrança vence neste dia' },
      { id: 'dias', rotulo: 'Dias da semana', tipo: 'dias', obrigatorio: true, largo: true, quando: { forma: ['Mensal', 'Trimestral', 'Anual'] } },
    ],
    extras: [
      { id: 'nome', rotulo: 'Paciente', tipo: 'texto' }, { id: 'servico', rotulo: 'Serviço', tipo: 'texto', grupo: true }, { id: 'fim', rotulo: 'Período até', tipo: 'dia' },
      { id: 'pagamento', rotulo: 'Pagamento', tipo: 'texto', grupo: true },
      { id: 'situacao', rotulo: 'Situação', tipo: 'opcao', opcoes: ['Ativa', 'Vence em breve', 'Vencida', 'Avulsa', 'Cancelada'] },
    ],
    colunas: ['nome', 'servico', 'valor', 'fim', 'pagamento', 'situacao'],
  },
  documentos: {
    titulo: 'Documentos', um: 'documento', filtro: 'tipo', ordem: '-data',
    campos: [
      { id: 'paciente_id', rotulo: 'Paciente', tipo: 'ref', de: 'pacientes', obrigatorio: true, largo: true },
      { id: 'tipo', rotulo: 'Tipo', tipo: 'opcao', opcoes: ['Foto', 'Texto'], obrigatorio: true },
      { id: 'categoria', rotulo: 'Categoria', tipo: 'opcao', opcoes: ['Avaliação', 'Evolução', 'Exame', 'Outro'], obrigatorio: true },
      { id: 'nome', rotulo: 'Título', tipo: 'texto', obrigatorio: true },
      { id: 'data', rotulo: 'Data', tipo: 'data', obrigatorio: true },
      { id: 'fotos', rotulo: 'Fotos', tipo: 'fotos', obrigatorio: true, largo: true, quando: { tipo: ['Foto'] }, ajuda: 'Até 6 fotos JPG, PNG ou WebP. A localização gravada na foto é retirada' },
      { id: 'texto', rotulo: 'Texto', tipo: 'area', obrigatorio: true, largo: true, max: 20000, quando: { tipo: ['Texto'] } },
    ],
    colunas: ['nome', 'paciente_id', 'tipo', 'categoria', 'data'],
  },
};

// Dados pedidos ao dar baixa em uma cobrança.
export const CAMPOS_RECEBER = [
  { id: 'pago_em', rotulo: 'Recebido em', tipo: 'data', obrigatorio: true },
  { id: 'meio', rotulo: 'Meio de pagamento', tipo: 'opcao', opcoes: ['Pix', 'Cartão de crédito', 'Cartão de débito', 'Dinheiro', 'Transferência'], obrigatorio: true },
];
export const DIAS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

// Dados que cada pessoa edita em Minha conta.
export const CAMPOS_CONTA = [
  { id: 'nome', rotulo: 'Nome completo', tipo: 'texto', obrigatorio: true, largo: true },
  { id: 'telefone', rotulo: 'Telefone', tipo: 'telefone', obrigatorio: true },
  { id: 'nascimento', rotulo: 'Data de nascimento', tipo: 'data' },
  { id: 'funcao', rotulo: 'Função', tipo: 'texto', ajuda: 'Exemplo: fisioterapeuta, recepção' },
  { id: 'crefito', rotulo: 'CREFITO', tipo: 'texto', maiusculas: true, ajuda: 'Só para fisioterapeutas' },
];

const digitos = v => v.replace(/\D/g, '');
// Tira caracteres invisíveis de controle, inclusive os que invertem a ordem do texto na tela.
const limpar = v => String(v ?? '').normalize('NFC').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim();
const umaLinha = v => limpar(v).replace(/\s+/g, ' ');
export const emailValido = v => v.length <= 200 && /^[^\s@,;:<>()"[\]\\]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(v);

// DDD que existe + celular (9 dígitos, começa com 9) ou fixo (8 dígitos).
export const telefoneValido = v =>
  /^(1[1-9]|2[12478]|3[1-578]|4[1-9]|5[1345]|6[1-9]|7[134579]|8[1-9]|9[1-9])(9\d{8}|[2-5]\d{7})$/.test(digitos(v));

/** Escreve (11) 98765-4321 enquanto a pessoa digita. */
export function mascaraTelefone(v) {
  const d = digitos(v).slice(0, 11), corte = d.length > 10 ? 7 : 6;
  if (d.length < 3) return d;
  return `(${d.slice(0, 2)}) ${d.slice(2, corte)}${d.length > corte ? '-' + d.slice(corte) : ''}`;
}

/** Mede a senha: { nivel: 'fácil' | 'média' | 'difícil', dica }. Senha fácil não é aceita. */
export function forcaSenha(s, pessoais = []) {
  const tipos = [/\p{Ll}/u, /\p{Lu}/u, /\d/, /[^\p{L}\d]/u].filter(r => r.test(s)).length;
  const baixa = s.toLowerCase();
  const facil = dica => ({ nivel: 'fácil', dica });
  if (s.length < 8) return facil('Use pelo menos 8 caracteres');
  if (/123456|654321|abcdef|qwerty|password|senha123/.test(baixa) || new Set(baixa).size < 5) return facil('Evite sequências e repetições');
  if (pessoais.some(p => p.length >= 4 && baixa.includes(p.toLowerCase()))) return facil('Não use seu nome nem seu e-mail');
  if (tipos < 2) return facil('Misture letras com números ou símbolos');
  if (s.length >= 12 && tipos >= 3) return { nivel: 'difícil', dica: '' };
  return { nivel: 'média', dica: s.length < 12 ? 'Com 12 caracteres ou mais ela fica melhor' : 'Inclua maiúsculas, números ou símbolos' };
}
const pessoais = (nome, email) => [...String(nome ?? '').split(/\s+/), String(email ?? '').split('@')[0]];

export function cpfValido(v) {
  const d = digitos(v);
  if (!/^\d{11}$/.test(d) || /^(\d)\1+$/.test(d)) return false;
  const dv = n => {
    let s = 0;
    for (let i = 0; i < n; i++) s += d[i] * (n + 1 - i);
    return ((s * 10) % 11) % 10;
  };
  return dv(9) === +d[9] && dv(10) === +d[10];
}

/** Lê "1.234,56", "R$ 300" ou "300.50" e devolve centavos como texto. Vazio se não entender. */
export function lerDinheiro(v) {
  const s = String(v).replace(/^R\$/, '').trim();
  let m;
  if ((m = /^(\d{1,3}(?:\.\d{3})+|\d{1,6})(?:,(\d{1,2}))?$/.exec(s)) || (m = /^(\d{1,6})\.(\d{1,2})$/.exec(s))) {
    const centavos = Number(m[1].replaceAll('.', '')) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
    if (centavos <= 99_999_999) return String(centavos);
  }
  return '';
}

/** O campo vale para estes dados? Campos com "quando" dependem de outro campo. */
export const seAplica = (c, dados) => !c.quando || Object.entries(c.quando).every(([k, aceitos]) => aceitos.includes(dados?.[k]));

function dataValida(v, futuro = false) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return false;
  const d = new Date(+m[1], m[2] - 1, +m[3]);
  return d.getMonth() === m[2] - 1 && d.getDate() === +m[3] && (futuro ? +m[1] <= 2100 : d <= new Date()) && +m[1] >= 1900;
}

/** Confere e normaliza um cadastro. Devolve { valores, erros }. */
export function validar(tipo, dados) {
  const { campos, aoMenosUm: um } = CADASTROS[tipo], r = validarCampos(campos, dados);
  if (um && seAplica(um, r.valores) && !um.campos.some(id => r.valores[id] || r.erros[id])) r.erros[um.campos[0]] = um.erro;
  return r;
}
export function validarCampos(campos, dados) {
  const valores = {}, erros = {};
  for (const c of campos) {
    if (c.tipo === 'fotos') continue; // arquivos são conferidos à parte
    if (!seAplica(c, valores)) { valores[c.id] = ''; continue; }
    let v = c.tipo === 'area' ? limpar(dados?.[c.id]) : umaLinha(dados?.[c.id]);
    if (c.maiusculas) v = v.toUpperCase();
    if (!v && c.obrigatorio) erros[c.id] = `Preencha: ${c.rotulo.toLowerCase()}`;
    if (v.length > (c.max ?? (['area', 'refs'].includes(c.tipo) ? 4000 : 200))) erros[c.id] = 'Texto longo demais';
    if (v && c.tipo === 'cpf') {
      if (cpfValido(v)) v = digitos(v); else erros[c.id] = 'CPF inválido. Confira os 11 números';
    }
    if (v && c.tipo === 'dinheiro') {
      const centavos = lerDinheiro(v);
      if (centavos) v = centavos; else erros[c.id] = 'Valor inválido. Exemplo: 150,00';
    }
    if (v && c.tipo === 'telefone') {
      v = digitos(v);
      if (!telefoneValido(v)) erros[c.id] = 'Telefone inválido. Confira o DDD e o número';
    }
    if (v && c.tipo === 'email') {
      v = v.toLowerCase();
      if (!emailValido(v)) erros[c.id] = 'E-mail inválido. Exemplo: nome@email.com';
    }
    if (v && c.tipo === 'data' && !dataValida(v)) erros[c.id] = 'Data inválida ou no futuro';
    if (v && c.tipo === 'dia' && !dataValida(v, true)) erros[c.id] = 'Data inválida';
    if (v && c.tipo === 'dias') {
      const pedidos = v.split(',');
      if (pedidos.every(d => DIAS.includes(d))) v = DIAS.filter(d => pedidos.includes(d)).join(',');
      else erros[c.id] = 'Escolha os dias da lista';
    }
    if (v && c.tipo === 'hora' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) erros[c.id] = 'Horário inválido. Exemplo: 08:30';
    if (v && c.tipo === 'refs') {
      const ids = [...new Set(v.split(','))];
      if (ids.every(i => /^\d{1,12}$/.test(i))) v = ids.sort((a, b) => a - b).join(','); else erros[c.id] = 'Escolha as opções da lista';
    }
    if (v && c.tipo === 'opcao' && !c.opcoes.includes(v)) erros[c.id] = 'Escolha uma opção da lista';
    if (v && c.tipo === 'ref' && !/^\d{1,12}$/.test(v)) erros[c.id] = 'Escolha uma opção da lista';
    if (c.tipo === 'caixa') v = ['1', 'true', 'on'].includes(v) ? '1' : '';
    valores[c.id] = v;
  }
  return { valores, erros };
}

export function validarUsuario({ nome, email, telefone, senha, confirmar } = {}) {
  const valores = { nome: umaLinha(nome), email: String(email ?? '').trim().toLowerCase(), telefone: digitos(String(telefone ?? '')), senha: String(senha ?? '') };
  const erros = {};
  if (!valores.nome || valores.nome.length > 200) erros.nome = 'Preencha o nome';
  if (!emailValido(valores.email)) erros.email = 'E-mail inválido. Exemplo: nome@email.com';
  if (!telefoneValido(valores.telefone)) erros.telefone = 'Telefone inválido. Confira o DDD e o número';
  const s = erroSenha(valores.senha, valores.nome, valores.email);
  if (s) erros.senha = s;
  if (confirmar !== undefined && confirmar !== valores.senha) erros.confirmar = 'As senhas não são iguais';
  return { valores, erros };
}
export function erroSenha(s, nome, email) {
  if (s.length > 200) return 'Senha longa demais';
  const f = forcaSenha(s, pessoais(nome, email));
  return f.nivel === 'fácil' ? `Senha fácil. ${f.dica}` : '';
}
export const medirSenha = (s, nome, email) => forcaSenha(s, pessoais(nome, email));

const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** Preços de um serviço: [{ valor, periodo, porMes }]. "porMes" compara trimestre e ano com o mês. */
export function precos(s) {
  const f = c => formatar('dinheiro', String(c));
  if (s.modalidade !== 'Plano') return [{ valor: f(s.valor), periodo: s.modalidade === 'Sessão' ? 'por sessão' : 'por consulta', porMes: '' }];
  return [['valor_mensal', 'por mês', 1], ['valor_trimestral', 'por trimestre', 3], ['valor_anual', 'por ano', 12]]
    .filter(([id]) => s[id])
    .map(([id, periodo, meses]) => ({ valor: f(s[id]), periodo, porMes: meses > 1 ? f(Math.round(s[id] / meses)) : '' }));
}

export function formatar(tipo, v) {
  if (!v) return '';
  if (tipo === 'dinheiro') return /^\d+$/.test(v) ? reais.format(v / 100) : v;
  if (tipo === 'dia') return v.split('-').reverse().join('/');
  if (tipo === 'dias') return v.split(',').join(', ').replace(/, ([^,]+)$/, ' e $1');
  if (tipo === 'cpf') return v.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  if (tipo === 'telefone') return v.replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');
  return v;
}
