// Versão de demonstração: substitui public/api.js, sem servidor.
// Os dados são fictícios e ficam só na memória da página.
import { PLANOS, PLANO_INICIAL } from './planos.js';
import { CADASTROS, CAMPOS_CONTA, validar, validarCampos, validarUsuario, erroSenha } from './cadastros.js';

export const demonstracao = {
  email: 'demo@exemplo.com', senha: 'demonstracao',
  avisos: {
    entrar: 'Demonstração com dados fictícios. É só clicar em Entrar. O que você cadastrar some ao recarregar, então não use dados reais.',
    cadastro: 'Demonstração: use dados inventados. Nada é enviado nem fica salvo.',
    codigo: 'Demonstração: nenhum e-mail é enviado. Digite o código 123456.',
    pendente: 'Demonstração: para liberar a conta nova, entre com a conta já preenchida acima e abra Acessos.',
  },
};
const novoPerfil = () => ({ nascimento: '', funcao: '', crefito: '', plano: PLANO_INICIAL, criado_em: new Date().toISOString() });
const eu = { id: 1, nome: 'Conta de demonstração', email: demonstracao.email, telefone: '11900000000', admin: true, aprovado: true, ...novoPerfil() };
const senhas = { 1: demonstracao.senha };
let atual = null, proximo = 100, pedido = null;

// Cinco erros seguidos travam novas tentativas por um minuto.
const tentativas = new Map();
function travar(chave) {
  const t = tentativas.get(chave);
  if (t?.ate > Date.now()) falha(429, 'Muitas tentativas. Espere um minuto e tente de novo');
  if (t?.ate) tentativas.delete(chave);
}
function errou(chave) {
  const n = (tentativas.get(chave)?.n ?? 0) + 1;
  tentativas.set(chave, { n, ate: n >= 5 ? Date.now() + 60_000 : 0 });
}
const p = (id, nome, nascimento, telefone, queixa, profissional_id, situacao, convenio = '', termo = '1') =>
  ({ id, nome, nascimento, telefone, queixa, profissional_id, situacao, convenio, cpf: '', email: '', observacoes: '', termo });
const s = (id, modalidade, nome, v) => ({ id, modalidade, nome, valor: '', frequencia: '', renovacao: '', valor_mensal: '', valor_trimestral: '', valor_anual: '', situacao: 'Ativo', ...v });
const banco = {
  servicos: [
    s(31, 'Consulta', 'Avaliação inicial', { valor: '18000' }),
    s(32, 'Consulta', 'Consulta de retorno', { valor: '12000' }),
    s(33, 'Sessão', 'Sessão individual', { valor: '11000' }),
    s(34, 'Plano', 'Plano 2 vezes', { frequencia: '2 vezes na semana', renovacao: 'Automática', valor_mensal: '64000', valor_trimestral: '180000', valor_anual: '660000' }),
    s(35, 'Plano', 'Plano 4 vezes', { frequencia: '4 vezes na semana', renovacao: 'Automática', valor_mensal: '112000', valor_trimestral: '315000', valor_anual: '1140000' }),
  ],
  usuarios: [eu],
  profissionais: [
    { id: 1, nome: 'Helena Duarte', crefito: '000001-F', especialidade: 'Ortopedia e coluna', telefone: '11900000001', email: '', situacao: 'Atendendo' },
    { id: 2, nome: 'Rafael Nogueira', crefito: '000002-F', especialidade: 'Fisioterapia esportiva', telefone: '11900000002', email: '', situacao: 'Atendendo' },
    { id: 3, nome: 'Camila Prado', crefito: '000003-F', especialidade: 'Saúde da mulher', telefone: '11900000003', email: '', situacao: 'Afastado' },
  ],
  pacientes: [
    p(11, 'Marina Couto', '1988-04-12', '11900000011', 'Dor lombar ao ficar sentada', '1', 'Em tratamento'),
    p(12, 'João Pedro Salles', '2001-09-30', '11900000012', 'Entorse no tornozelo direito', '2', 'Em tratamento'),
    p(13, 'Dalva Ribeiro', '1951-01-22', '11900000013', 'Artrose no joelho', '1', 'Em tratamento'),
    p(14, 'Beatriz Amaral', '1993-07-05', '11900000014', 'Preparação para o parto', '3', 'Aguardando avaliação'),
    p(15, 'Sérgio Tavares', '1976-11-18', '11900000015', 'Tendinite no ombro', '2', 'Alta'),
    p(16, 'Lívia Moretti', '1999-03-02', '11900000016', 'Dor cervical e tensão', '', 'Aguardando avaliação', '', ''),
  ],
};
const falha = (status, m, erros) => { throw Object.assign(new Error(m), { status, erros }); };
const conferir = erros => { if (Object.keys(erros).length) falha(422, 'Confira os campos destacados', erros); };

export async function api(metodo, rota, corpo = {}) {
  if (rota === '/estado') return { primeiroAcesso: false, usuario: null };
  const jaCadastrado = (v, erros) => {
    if (!erros.email && banco.usuarios.some(u => u.email === v.email)) erros.email = 'Este e-mail já está cadastrado';
    if (!erros.telefone && banco.usuarios.some(u => u.telefone === v.telefone)) erros.telefone = 'Este número já está cadastrado';
  };
  if (rota === '/entrar') {
    const email = String(corpo.email ?? '').trim().toLowerCase();
    travar(email);
    const u = banco.usuarios.find(x => x.email === email);
    if (!u || corpo.senha !== senhas[u.id]) { errou(email); falha(401, 'E-mail ou senha incorretos'); }
    tentativas.delete(email);
    if (!u.aprovado) falha(403, 'Sua conta ainda não foi liberada pela administração da clínica');
    return { ...(atual = u) };
  }
  if (rota === '/sair') { atual = null; return {}; }
  if (rota === '/cadastro/reenviar') return {};
  if (rota === '/cadastro') {
    const { valores, erros } = validarUsuario(corpo);
    jaCadastrado(valores, erros);
    conferir(erros);
    pedido = valores;
    return { pedido: 'demo', email: valores.email };
  }
  if (rota === '/cadastro/confirmar') {
    if (!pedido) falha(409, 'Este pedido expirou. Preencha seus dados de novo');
    travar('codigo');
    if (corpo.codigo !== '123456') { errou('codigo'); falha(422, 'Código incorreto', { codigo: 'Nesta demonstração, o código é 123456' }); }
    tentativas.delete('codigo');
    const { senha, ...u } = pedido;
    // Conta criada por conta própria não vê nada até a administração liberar.
    banco.usuarios.push({ id: ++proximo, ...u, admin: false, aprovado: false, ...novoPerfil() });
    senhas[proximo] = senha;
    pedido = null;
    return { pendente: true };
  }
  if (!atual) falha(401, 'Sua sessão terminou. Entre de novo');
  if (rota === '/senha') {
    const erros = {}, e = erroSenha(corpo.nova, atual.nome, atual.email);
    if (corpo.atual !== senhas[atual.id]) erros.atual = 'Senha atual incorreta';
    if (e) erros.nova = e;
    conferir(erros);
    senhas[atual.id] = corpo.nova;
    return {};
  }
  if (rota === '/conta/sair-dos-outros') return {};
  if (rota === '/conta/plano') {
    if (!PLANOS.some(x => x.id === corpo.plano)) falha(422, 'Escolha um dos planos da lista');
    return { ...Object.assign(atual, { plano: corpo.plano }) };
  }
  if (rota === '/conta' && metodo === 'PUT') {
    const { valores, erros } = validarCampos(CAMPOS_CONTA, corpo);
    if (!erros.telefone && banco.usuarios.some(u => u !== atual && u.telefone === valores.telefone)) erros.telefone = 'Este número já está cadastrado';
    conferir(erros);
    return { ...Object.assign(atual, valores) };
  }
  if (rota === '/conta') {
    if (corpo.senha !== senhas[atual.id]) falha(422, 'A conta não foi excluída', { senha: 'Senha incorreta' });
    if (atual.admin && banco.usuarios.filter(u => u.admin).length === 1) falha(409, 'Esta é a única conta da administração. Em Acessos, cadastre outra pessoa com essa permissão antes de excluir');
    banco.usuarios = banco.usuarios.filter(u => u !== atual);
    delete senhas[atual.id];
    atual = null;
    return {};
  }
  const [, nome, id, acao] = rota.split('/');
  if (!Object.hasOwn(banco, nome)) falha(404, 'Endereço não encontrado');
  if (nome === 'usuarios' && !atual.admin) falha(403, 'Só a administração gerencia os acessos');
  const lista = banco[nome], existente = lista.find(l => l.id === +id);
  if (id && !existente) falha(404, 'Este cadastro não existe mais');
  if (nome === 'usuarios' && acao === 'liberar') { existente.aprovado = true; return { ...existente }; }
  if (metodo === 'GET') return structuredClone(lista);
  if (metodo === 'DELETE') {
    if (nome === 'usuarios' && existente === atual) falha(409, 'Para excluir a sua conta, use Minha conta');
    if (nome === 'usuarios') delete senhas[id];
    banco[nome] = lista.filter(l => l.id !== +id);
    if (nome === 'profissionais') banco.pacientes.forEach(x => { if (x.profissional_id === id) x.profissional_id = ''; });
    return {};
  }
  if (nome === 'usuarios' && id) falha(405, 'Cada pessoa altera os próprios dados em Minha conta');
  const { valores, erros } = nome === 'usuarios' ? validarUsuario(corpo) : validar(nome, corpo);
  if (nome === 'usuarios') jaCadastrado(valores, erros);
  const unicos = nome === 'usuarios' ? [] : CADASTROS[nome].campos.filter(c => c.unico);
  if (nome === 'pacientes' && valores.profissional_id && !banco.profissionais.some(x => String(x.id) === valores.profissional_id))
    erros.profissional_id = 'Escolha uma opção da lista';
  for (const c of unicos)
    if (valores[c.id] && lista.some(l => l.id !== +id && l[c.id] === valores[c.id])) erros[c.id] ??= `Já existe cadastro com este ${c.rotulo === c.rotulo.toUpperCase() ? c.rotulo : c.rotulo.toLowerCase()}`;
  conferir(erros);
  const item = { id: id ? +id : ++proximo, ...valores };
  if (nome === 'usuarios') { senhas[item.id] = item.senha; delete item.senha; Object.assign(item, novoPerfil(), { admin: !!corpo.admin, aprovado: true }); }
  banco[nome] = [...lista.filter(l => l.id !== item.id), item];
  return { ...item };
}
