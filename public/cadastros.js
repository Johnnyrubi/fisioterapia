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
    colunas: ['nome', 'telefone', 'queixa', 'profissional_id', 'situacao'],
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
};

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

function dataValida(v) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return false;
  const d = new Date(+m[1], m[2] - 1, +m[3]);
  return d.getMonth() === m[2] - 1 && d.getDate() === +m[3] && d <= new Date() && +m[1] >= 1900;
}

/** Confere e normaliza um cadastro. Devolve { valores, erros }. */
export const validar = (tipo, dados) => validarCampos(CADASTROS[tipo].campos, dados);
export function validarCampos(campos, dados) {
  const valores = {}, erros = {};
  for (const c of campos) {
    let v = c.tipo === 'area' ? limpar(dados?.[c.id]) : umaLinha(dados?.[c.id]);
    if (c.maiusculas) v = v.toUpperCase();
    if (!v && c.obrigatorio) erros[c.id] = `Preencha: ${c.rotulo.toLowerCase()}`;
    if (v.length > (c.tipo === 'area' ? 4000 : 200)) erros[c.id] = 'Texto longo demais';
    if (v && c.tipo === 'cpf') {
      if (cpfValido(v)) v = digitos(v); else erros[c.id] = 'CPF inválido. Confira os 11 números';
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

export function formatar(tipo, v) {
  if (!v) return '';
  if (tipo === 'cpf') return v.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  if (tipo === 'telefone') return v.replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');
  return v;
}
