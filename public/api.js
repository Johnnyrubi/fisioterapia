// Versão de demonstração: substitui public/api.js, sem servidor.
// Os dados são fictícios e ficam só na memória da página.
import { PLANOS, PLANO_INICIAL } from './planos.js';
import { CADASTROS, CAMPOS_CONTA, validar, validarCampos, validarUsuario, erroSenha, CAMPOS_RECEBER, lerDinheiro } from './cadastros.js';
import { MAX_FOTOS } from './fotos.js';
import { hoje, somarDias, somarMeses, formas, fimDe, situacaoContrato, situacaoCobranca, pagamentoDe, renovarSozinho, MESES } from './financas.js';
import { validarRelatorio } from './relatorios.js';
import { MAX_ALUNOS, comecoDaSemana, validarSessao } from './agenda.js';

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
    s(35, 'Plano', 'Plano 4 vezes', { frequencia: '4 vezes na semana', renovacao: 'Manual', valor_mensal: '112000', valor_trimestral: '315000', valor_anual: '1140000' }),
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

/* ---------- Documentos ---------- */
const texto = (id, paciente_id, nome, categoria, dias, conteudo) => ({ id, paciente_id, tipo: 'Texto', nome, categoria, data: somarDias(hoje(), -dias), texto: conteudo, fotos: [], autor: eu.nome, criado_em: new Date().toISOString(), alterado_em: '' });
banco.documentos = [
  texto(51, '11', 'Avaliação postural', 'Avaliação', 64, 'Dor lombar ao permanecer sentada por mais de 40 minutos.\nEncurtamento de isquiotibiais, mais evidente à direita.\n\nConduta: alongamento, fortalecimento do core e orientação sobre a cadeira de trabalho.'),
  texto(52, '11', 'Evolução da semana', 'Evolução', 4, 'Relata melhora. Fica sentada por cerca de uma hora sem dor.\nManter os exercícios e aumentar a carga da ponte.'),
  texto(53, '12', 'Reavaliação do tornozelo', 'Evolução', 9, 'Sem inchaço. Apoio em um pé só por 30 segundos, estável.\nLiberado para corrida leve.'),
];
// A lista leva só as miniaturas. O texto e as fotos inteiras saem ao abrir um documento.
const resumoDoc = ({ texto: _, fotos, ...d }) => ({ ...d, minis: fotos.map(f => f.mini) });
const jpeg = (b, max) => b instanceof Blob && b.type === 'image/jpeg' && b.size > 0 && b.size <= max;

/* ---------- Contratos e cobranças ---------- */
const contratos = [], cobrancas = [];
const cobrar = (c, vencimento) => cobrancas.push({ id: ++proximo, contrato_id: c.id, valor: c.valor, vencimento, pago_em: '', meio: '' });
function atualizarCobrancas() { for (const c of contratos) for (const v of renovarSozinho(c, hoje())) cobrar(c, v); }
/** O contrato guarda uma cópia do que foi combinado: mudar o serviço depois não altera quem já fechou. */
function contratar(v) {
  const s = banco.servicos.find(x => String(x.id) === v.servico_id);
  const c = { id: ++proximo, ...v, servico: s.nome, frequencia: s.frequencia, renovacao: s.renovacao, base: v.inicio, periodos: 1, cancelado_em: '' };
  contratos.push(c);
  cobrar(c, c.inicio);
  atualizarCobrancas();
  return c;
}
const nomeDe = c => banco.pacientes.find(x => String(x.id) === c.paciente_id)?.nome ?? '';
const verContrato = c => ({ ...c, nome: nomeDe(c), fim: fimDe(c), situacao: situacaoContrato(c, hoje()), pagamento: pagamentoDe(cobrancas.filter(k => k.contrato_id === c.id), hoje()) });
function verCobranca(k) {
  const c = contratos.find(x => x.id === k.contrato_id);
  return { ...k, nome: nomeDe(c), descricao: c.servico, forma: c.forma, situacao: situacaoCobranca(k, hoje()) };
}
{ // Exemplos, sempre em volta da data de hoje
  const d = hoje(), novo = (paciente_id, servico_id, forma, valor, inicio, dias = '') => contratar({ paciente_id, servico_id, forma, valor, inicio, dias });
  const pagar = (c, quantas, meio) => cobrancas.filter(k => k.contrato_id === c.id).slice(0, quantas).forEach(k => Object.assign(k, { pago_em: k.vencimento, meio }));
  pagar(novo('11', '34', 'Mensal', '64000', somarMeses(somarDias(d, -4), -2), 'ter,qui'), 2, 'Pix');
  pagar(novo('12', '35', 'Trimestral', '315000', somarMeses(somarDias(d, 6), -3), 'seg,ter,qui,sex'), 1, 'Cartão de crédito');
  novo('13', '34', 'Mensal', '60000', somarDias(d, 3), 'seg,qua');
  novo('14', '31', 'Avulso', '18000', somarDias(d, 1));
  pagar(novo('15', '33', 'Avulso', '11000', somarDias(d, -1)), 1, 'Dinheiro');
  // Meses anteriores, para os gráficos terem história.
  const antigo = (paciente, servico, forma, valor, meses, fim, meio) => { const c = novo(paciente, servico, forma, valor, somarMeses(d, -meses), 'seg,qua'); for (let i = cobrancas.length; i--;) if (cobrancas[i].contrato_id === c.id && cobrancas[i].vencimento >= somarMeses(d, -fim)) cobrancas.splice(i, 1); c.cancelado_em = somarMeses(d, -fim); pagar(c, 99, meio); };
  antigo('15', '34', 'Mensal', '64000', 11, 3, 'Pix');
  antigo('13', '34', 'Mensal', '60000', 9, 1, 'Dinheiro');
  antigo('12', '35', 'Trimestral', '315000', 7, 3, 'Cartão de crédito');
  antigo('11', '35', 'Mensal', '112000', 6, 4, 'Cartão de débito');
}

banco.agenda = [];
banco.relatorios = [];
{ // Uma semana de exemplo, sempre a atual
  const seg = somarDias(comecoDaSemana(hoje()), 1);
  const nova = (dia, inicio, fim, servico_id, pacientes, profissional_id = '1', nome = '') => banco.agenda.push({ id: ++proximo, dia: somarDias(seg, dia), inicio, fim, nome, observacoes: '', servico_id, profissional_id, pacientes });
  nova(0, '08:00', '09:00', '34', '13'); nova(0, '09:30', '10:30', '35', '12', '2');
  nova(1, '08:00', '09:00', '34', '11'); nova(1, '08:30', '09:30', '35', '12', '2'); nova(1, '14:00', '15:30', '31', '14');
  nova(2, '08:00', '09:00', '34', '13'); nova(2, '10:00', '11:00', '33', '11,13', '1', 'Aula de coluna');
  nova(3, '08:00', '09:00', '34', '11'); nova(4, '09:30', '10:30', '35', '12', '2');
}
const falha = (status, m, erros) => { throw Object.assign(new Error(m), { status, erros }); };
const conferir = erros => { if (Object.keys(erros).length) falha(422, 'Confira os campos destacados', erros); };

export async function api(metodo, rota, corpo = {}) {
  if (rota === '/estado') return { usuario: null };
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
  if (nome === 'contratos') {
    atualizarCobrancas();
    if (metodo === 'GET') return contratos.map(verContrato);
    const c = contratos.find(x => x.id === +id);
    if (id && !c) falha(404, 'Esta matrícula não existe mais');
    if (c?.cancelado_em) falha(409, 'Esta matrícula foi cancelada');
    const conferirDias = (v, frequencia, erros) => {
      const n = parseInt(frequencia, 10);
      if (!erros.dias && v.dias.split(',').length !== n) erros.dias = `Escolha ${n} dias, a frequência deste plano`;
    };
    if (metodo === 'POST' && !id) {
      const { valores, erros } = validar('contratos', corpo);
      const s = banco.servicos.find(x => String(x.id) === valores.servico_id);
      if (!erros.paciente_id && !banco.pacientes.some(x => String(x.id) === valores.paciente_id)) erros.paciente_id = 'Escolha um paciente da lista';
      if (!erros.servico_id && s?.situacao !== 'Ativo') erros.servico_id = 'Escolha um serviço ativo';
      if (s && !erros.forma && !formas(s).includes(valores.forma)) erros.forma = 'Este serviço não oferece essa forma de pagamento';
      if (s && !erros.forma && MESES[valores.forma]) conferirDias(valores, s.frequencia, erros);
      if (!erros.inicio && (valores.inicio < somarMeses(hoje(), -12) || valores.inicio > somarMeses(hoje(), 12))) erros.inicio = 'Use uma data de até 12 meses antes ou depois de hoje';
      conferir(erros);
      return verContrato(contratar(valores));
    }
    if (acao === 'cancelar') {
      c.cancelado_em = hoje();
      // O que já venceu continua devido. O que ainda ia vencer deixa de ser cobrado.
      for (let i = cobrancas.length; i--;) if (cobrancas[i].contrato_id === c.id && situacaoCobranca(cobrancas[i], hoje()) === 'A vencer') cobrancas.splice(i, 1);
      return verContrato(c);
    }
    if (acao === 'renovar') {
      if (!['Vencida', 'Vence em breve'].includes(situacaoContrato(c, hoje()))) falha(409, 'Esta matrícula ainda não precisa ser renovada');
      const valor = lerDinheiro(corpo.valor ?? '');
      if (!valor) conferir({ valor: 'Valor inválido. Exemplo: 150,00' });
      // Dentro do prazo, emenda no fim do período. Vencido, recomeça hoje, sem cobrar o tempo parado.
      Object.assign(c, { valor, base: fimDe(c) > hoje() ? fimDe(c) : hoje(), periodos: 1 });
      cobrar(c, c.base);
      return verContrato(c);
    }
    if (metodo === 'PUT' && !acao && MESES[c.forma]) {
      const { valores, erros } = validarCampos(CADASTROS.contratos.campos.filter(x => x.id === 'dias').map(x => ({ ...x, quando: null })), corpo);
      conferirDias(valores, c.frequencia, erros);
      conferir(erros);
      c.dias = valores.dias;
      return verContrato(c);
    }
    falha(405, 'Matrículas não são apagadas. Use Cancelar para manter o histórico');
  }
  if (nome === 'documentos' && metodo !== 'DELETE') {
    const d = banco.documentos.find(x => x.id === +id);
    if (id && !d) falha(404, 'Este documento não existe mais');
    if (metodo === 'GET') return id ? { ...d, fotos: d.fotos.map(f => f.foto) } : banco.documentos.map(resumoDoc);
    // O tipo e as fotos não mudam depois de guardados.
    const { valores, erros } = validar('documentos', d ? { ...corpo, tipo: d.tipo } : corpo);
    const paciente = banco.pacientes.find(x => String(x.id) === valores.paciente_id), fotos = d?.fotos ?? corpo.fotos ?? [];
    if (!erros.paciente_id && !paciente) erros.paciente_id = 'Escolha um paciente da lista';
    if (paciente && valores.tipo === 'Foto' && !paciente.termo) erros.paciente_id = 'Falta o termo de consentimento assinado. Sem ele, não guarde fotos deste paciente';
    if (!d && valores.tipo === 'Foto') {
      if (!Array.isArray(fotos) || !fotos.length) erros.fotos = 'Escolha pelo menos uma foto';
      else if (fotos.length > MAX_FOTOS) erros.fotos = `Escolha no máximo ${MAX_FOTOS} fotos`;
      else if (!fotos.every(f => jpeg(f?.foto, 4e6) && jpeg(f?.mini, 1e5))) erros.fotos = 'Uma das fotos não pôde ser lida';
    }
    conferir(erros);
    const agora = new Date().toISOString();
    if (d) return resumoDoc(Object.assign(d, valores, { alterado_em: agora }));
    const novo = { id: ++proximo, ...valores, fotos: valores.tipo === 'Foto' ? fotos.map(f => ({ foto: f.foto, mini: f.mini })) : [], autor: atual.nome, criado_em: agora, alterado_em: '' };
    banco.documentos.push(novo);
    return resumoDoc(novo);
  }
  if (nome === 'agenda') {
    if (metodo === 'GET') return banco.agenda.filter(s => s.dia >= id && s.dia <= acao).map(s => ({ ...s }));
    const s = banco.agenda.find(x => x.id === +id);
    if (id && !s) falha(404, 'Esta sessão não existe mais');
    if (metodo === 'DELETE') { banco.agenda = banco.agenda.filter(x => x !== s); return {}; }
    if (acao === 'alunos') {
      const p = String(corpo.paciente_id), ids = s.pacientes ? s.pacientes.split(',') : [];
      if (!banco.pacientes.some(x => String(x.id) === p)) falha(422, 'Escolha um aluno da lista');
      if (!ids.includes(p) && ids.length >= MAX_ALUNOS) falha(409, `Esta sessão já tem ${MAX_ALUNOS} alunos`);
      s.pacientes = [...new Set([...ids, p])].sort((a, b) => a - b).join(',');
      return { ...s };
    }
    const { valores, erros } = validarSessao(corpo, acao === 'horario');
    conferir(erros);
    if (s) return { ...Object.assign(s, valores) };
    const nova = { id: ++proximo, ...valores };
    banco.agenda.push(nova);
    return { ...nova };
  }
  if (nome === 'relatorios') {
    if (!atual.admin) falha(403, 'Só a administração vê as finanças');
    if (metodo === 'GET') return structuredClone(banco.relatorios).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    if (metodo === 'DELETE') { banco.relatorios = banco.relatorios.filter(r => r.id !== +id); return {}; }
    const { valores, erros } = validarRelatorio(corpo);
    conferir(erros);
    const r = { id: banco.relatorios.find(x => x.nome === valores.nome)?.id ?? ++proximo, ...valores };
    banco.relatorios = [...banco.relatorios.filter(x => x.id !== r.id), r];
    return structuredClone(r);
  }
  if (nome === 'financas') {
    if (!atual.admin) falha(403, 'Só a administração vê as finanças');
    atualizarCobrancas();
    if (metodo === 'GET') return cobrancas.map(verCobranca);
    const k = cobrancas.find(x => x.id === +id);
    if (!k) falha(404, 'Esta cobrança não existe mais');
    if (acao === 'receber') {
      if (k.pago_em) falha(409, 'Esta cobrança já foi recebida');
      const { valores, erros } = validarCampos(CAMPOS_RECEBER, corpo);
      conferir(erros);
      return verCobranca(Object.assign(k, valores));
    }
    if (acao === 'desfazer') return verCobranca(Object.assign(k, { pago_em: '', meio: '' }));
    falha(405, 'Ação não permitida');
  }
  if (!Object.hasOwn(banco, nome)) falha(404, 'Endereço não encontrado');
  if (nome === 'usuarios' && !atual.admin) falha(403, 'Só a administração gerencia os acessos');
  const lista = banco[nome], existente = lista.find(l => l.id === +id);
  if (id && !existente) falha(404, 'Este cadastro não existe mais');
  if (nome === 'usuarios' && acao === 'liberar') { existente.aprovado = true; return { ...existente }; }
  if (metodo === 'GET') return structuredClone(lista);
  if (metodo === 'DELETE') {
    if (nome === 'usuarios' && existente === atual) falha(409, 'Para excluir a sua conta, use Minha conta');
    if (nome === 'usuarios') delete senhas[id];
    if (nome === 'pacientes' && contratos.some(c => c.paciente_id === id)) falha(409, 'Este paciente tem matrículas. Para manter o histórico financeiro, mude a situação dele para Alta');
    if (nome === 'pacientes' && banco.documentos.some(d => d.paciente_id === id)) falha(409, 'Este paciente tem documentos guardados. Mude a situação dele para Alta');
    const naAgenda = (campo, x) => banco.agenda.some(s => s[campo].split(',').includes(x));
    if (nome === 'pacientes' && naAgenda('pacientes', id)) falha(409, 'Este paciente está em sessões da agenda. Mude a situação dele para Alta');
    if (nome === 'servicos' && naAgenda('servico_id', id)) falha(409, 'Este serviço está em sessões da agenda. Mude a situação dele para Inativo');
    if (nome === 'servicos' && contratos.some(c => c.servico_id === id)) falha(409, 'Este serviço tem matrículas. Mude a situação dele para Inativo');
    banco[nome] = lista.filter(l => l.id !== +id);
    if (nome === 'profissionais') banco.agenda.forEach(s => { if (s.profissional_id === id) s.profissional_id = ''; });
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
