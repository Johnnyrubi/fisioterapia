import { api, demonstracao } from './api.js';
import { PLANOS } from './planos.js';
import { CADASTROS, CAMPOS_CONTA, formatar, precos, seAplica, DIAS, CAMPOS_RECEBER, emailValido, telefoneValido, mascaraTelefone, medirSenha } from './cadastros.js';
import { CLINICA, SESSAO } from './config.js';
import { criarColuna } from './coluna.js';
import { agrupar, contar, filtrar, filtrarColunas, indexar, ordenar, simples, valoresDe } from './lista.js';
import { hoje, formas, PRECO, MESES, somarMeses } from './financas.js';
import { desenhar as desenharSvg, nomeDoMes } from './graficos.js';
import { doPeriodo, GRAFICOS, intervalo, mesesDoGrafico, PERIODOS, planilha, PRONTOS, serie, somarPeriodo, velas } from './relatorios.js';
import { preparar, MAX_FOTOS } from './fotos.js';
import { criarAgenda } from './agenda-tela.js';
import { CAMPOS_SESSAO } from './agenda.js';
import { criarVigia } from './inatividade.js';

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const PAGINA = 50;

let usuario = null, secao = '', busca = '', filtro = '', limite = PAGINA, indice = [], mes = '', buscaInicial = '', pagina = null;
// Como cada lista está arrumada. Vale até sair do sistema.
let arrumacoes = {};
const arrumacao = () => arrumacoes[secao] ??= { aberta: false, grupo: '', ordem: '', sentido: 1, filtros: {} };
const dados = { pacientes: [], profissionais: [], servicos: [], contratos: [], financas: [], relatorios: [], documentos: [], usuarios: [] };

document.title = `${CLINICA.nome} ${CLINICA.ramo}`;
document.querySelectorAll('[data-nome]').forEach(e => { e.textContent = CLINICA.nome; });
document.querySelectorAll('[data-ramo]').forEach(e => { e.textContent = CLINICA.ramo; });

/* ---------- Avisos e erros ---------- */
let relogio;
const avisoEl = $('#aviso');
function avisar(t) {
  clearTimeout(relogio);
  ($('dialog[open]') ?? document.body).append(avisoEl); // por cima do painel aberto
  avisoEl.textContent = t;
  relogio = setTimeout(() => { avisoEl.textContent = ''; }, Math.max(4000, t.length * 75));
}

function mostrarErros(form, e) {
  form.querySelectorAll('.erro').forEach(x => x.remove());
  form.querySelectorAll('[aria-invalid]').forEach(x => { x.removeAttribute('aria-invalid'); x.removeAttribute('aria-describedby'); });
  const alerta = form.querySelector('.alerta');
  form.querySelectorAll('.confere.errado').forEach(x => x.remove());
  alerta.classList.remove('boa');
  alerta.hidden = !e;
  if (!e) return;
  alerta.textContent = e.message;
  let primeiro;
  for (const [id, texto] of Object.entries(e.erros ?? {})) {
    const campo = form.elements[id];
    if (!campo) continue;
    document.getElementById(`${campo.id}-confere`)?.remove();
    const p = Object.assign(document.createElement('p'), { className: 'erro', id: `${campo.id}-erro`, textContent: texto });
    (campo.closest('.senha') ?? campo).after(p);
    campo.setAttribute('aria-invalid', 'true');
    campo.setAttribute('aria-describedby', p.id);
    primeiro ??= campo;
  }
  primeiro?.focus();
}

/** Liga um formulário a uma ação, com erros nos campos e botão travado no envio. */
function aoEnviar(form, acao) {
  form.addEventListener('submit', async ev => {
    ev.preventDefault();
    const botao = form.querySelector('.primario');
    if (botao.disabled) return;
    botao.disabled = true;
    mostrarErros(form, null);
    try {
      await acao(Object.fromEntries(new FormData(form)));
    } catch (e) {
      if (e.status === 401 && usuario) sessaoTerminou(e); else mostrarErros(form, e);
    } finally {
      botao.disabled = false;
    }
  });
}

/* ---------- Modo noturno ---------- */
function rotularTema() {
  document.querySelectorAll('.tema').forEach(b => {
    b.title = Tema.escuro ? 'Usar modo claro' : 'Usar modo noturno';
    b.setAttribute('aria-label', b.title);
  });
}
rotularTema();
addEventListener('tema', rotularTema);
document.addEventListener('click', ev => { if (ev.target.closest('.tema')) Tema.mudar(Tema.escuro ? 'claro' : 'escuro'); });
document.addEventListener('change', ev => { if (ev.target.name === 'tema') Tema.mudar(ev.target.value); });

/* ---------- Login ---------- */
const alinhar = criarColuna($('#coluna'));

let pedido = '';
const FORMS = { entrar: $('#form-entrar'), cadastro: $('#form-cadastro'), codigo: $('#form-codigo') };

/** Clínica nova pede o nome. Quem já trabalha em uma pede o código dela. */
function ajustarCadastro() {
  const nova = FORMS.cadastro.elements.tipo.value === 'nova', f = FORMS.cadastro;
  f.elements.clinica.disabled = $('#bloco-nova').hidden = !nova || !!demonstracao;
  f.elements.codigo.disabled = $('#bloco-codigo').hidden = nova || !!demonstracao;
  f.querySelector('.apoio').textContent = nova && !demonstracao ? 'Depois de enviar, analisamos o cadastro e liberamos o acesso' : 'Para quem trabalha na clínica';
}
FORMS.cadastro.addEventListener('change', ev => { if (ev.target.name === 'tipo') { mostrarErros(FORMS.cadastro, null); ajustarCadastro(); } });

/** Troca entre entrar, cadastro e código. */
function mostrarTela(nome, mensagem = '') {
  for (const k in FORMS) FORMS[k].hidden = k !== nome;
  const f = FORMS[nome];
  mostrarErros(f, mensagem ? new Error(mensagem) : null);
  if (nome === 'cadastro') {
    $('#bloco-clinica').hidden = !!demonstracao;
    ajustarCadastro();
  }
  if (nome === 'codigo') f.reset();
  if (demonstracao) {
    $('#aviso-demo').hidden = false;
    $('#aviso-demo').textContent = demonstracao.avisos[nome];
  }
  scrollTo(0, 0);
  postura();
}

function limparLogin() {
  for (const k in FORMS) FORMS[k].reset();
  $('#login').querySelectorAll('.confere, .forca').forEach(e => e.remove());
  pedido = '';
}

function mostrarLogin(cadastro = false, mensagem = '') {
  usuario = pagina = null;
  arrumacoes = {};
  busca = filtro = '';
  agenda.limpar();
  indice = [];
  soltarImagens();
  vigia.parar();
  for (const k in dados) dados[k] = [];
  $('#conteudo').replaceChildren();
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  $('#sistema').hidden = true;
  $('#login').hidden = false;
  limparLogin();
  if (demonstracao) {
    FORMS.entrar.elements.email.value = demonstracao.email;
    FORMS.entrar.elements.senha.value = demonstracao.senha;
  }
  mostrarTela(cadastro ? 'cadastro' : 'entrar', mensagem);
}
/** Conta criada e confirmada, mas ainda sem acesso aos dados. */
function mostrarPendente(clinicaNova) {
  mostrarLogin(false, clinicaNova ? 'Cadastro recebido. Vamos analisar e liberar a sua clínica. Depois disso, é só entrar aqui com seu e-mail e senha' : `${demonstracao ? 'E-mail confirmado' : 'Conta criada'}. Falta a administração da clínica liberar o seu acesso`);
  FORMS.entrar.querySelector('.alerta').classList.add('boa');
  if (demonstracao) $('#aviso-demo').textContent = demonstracao.avisos.pendente;
}
const sessaoTerminou = e => mostrarLogin(false, e.message);

$('#login').addEventListener('click', ev => {
  const b = ev.target.closest('[data-tela]');
  if (!b) return;
  mostrarTela(b.dataset.tela);
  FORMS[b.dataset.tela].querySelector('input').focus();
});

/* ---------- Conferência enquanto digita ---------- */
function dizer(campo, texto, tipo) {
  const ancora = campo.closest('.senha') ?? campo, id = `${campo.id}-confere`;
  let p = document.getElementById(id);
  if (!texto) return p?.remove();
  if (!p) ancora.after(p = Object.assign(document.createElement('p'), { id }));
  p.className = `confere ${tipo}`;
  p.textContent = texto;
}
function limparErro(campo) {
  document.getElementById(`${campo.id}-erro`)?.remove();
  campo.removeAttribute('aria-invalid');
  campo.removeAttribute('aria-describedby');
}
function medir(campo) {
  const f = campo.form.elements, ancora = campo.closest('.senha');
  let m = ancora.parentNode.querySelector(`[data-de="${campo.id}"]`);
  if (!campo.value) return m?.remove();
  if (!m) {
    m = document.createElement('div');
    m.className = 'forca';
    m.dataset.de = campo.id;
    m.innerHTML = '<div class="barras" aria-hidden="true"><i></i><i></i><i></i></div><span role="status"></span>';
    ancora.after(m);
  }
  const { nivel, dica } = medirSenha(campo.value, f.nome?.value ?? usuario?.nome, f.email?.value ?? usuario?.email);
  m.dataset.nivel = nivel;
  const t = `Senha ${nivel}${dica ? '. ' + dica : ''}`, s = m.querySelector('span');
  if (s.textContent !== t) s.textContent = t;
}
// Confere o campo. Só acusa erro quando a pessoa termina de digitar (saiu = true).
function conferir(campo, saiu) {
  const f = campo.form?.elements, v = campo.value;
  if (campo.type === 'tel' && !saiu && campo.selectionStart === v.length) campo.value = mascaraTelefone(v);
  limparErro(campo);
  if ('medir' in campo.dataset) medir(campo);
  if (campo.form !== FORMS.cadastro) return;
  const julgar = (ok, bom, ruim) => dizer(campo, !campo.value ? '' : ok ? bom : saiu ? ruim : '', ok ? 'certo' : 'errado');
  if (campo.name === 'email') julgar(emailValido(v.trim()), 'E-mail válido', 'E-mail inválido. Exemplo: nome@email.com');
  if (campo.name === 'telefone') julgar(telefoneValido(campo.value), 'Número válido', 'Número inválido. Confira o DDD e o número');
  if (campo.name === 'confirmar') julgar(v === f.senha.value, 'As senhas são iguais', 'As senhas não são iguais');
  if (['nome', 'email'].includes(campo.name)) medir(f.senha);
  if (campo.name === 'senha' && f.confirmar.value) conferir(f.confirmar, true);
}
for (const onde of ['#login', '#ficha', '#painel']) {
  $(onde).addEventListener('input', ev => { if (ev.target.matches('input')) conferir(ev.target, false); postura(); });
  $(onde).addEventListener('focusout', ev => { if (ev.target.matches('#form-cadastro input')) conferir(ev.target, true); });
}

// A coluna do painel se alinha conforme o formulário é preenchido.
function postura() {
  let feito = [true];
  if (!FORMS.entrar.hidden) {
    const f = FORMS.entrar.elements;
    feito = [emailValido(f.email.value.trim()), f.senha.value.length >= 8];
  } else if (!FORMS.cadastro.hidden) {
    const f = FORMS.cadastro.elements;
    feito = [f.nome.value.trim(), emailValido(f.email.value.trim()), telefoneValido(f.telefone.value),
      medirSenha(f.senha.value, f.nome.value, f.email.value).nivel !== 'fácil', f.confirmar.value && f.confirmar.value === f.senha.value];
  }
  alinhar(1 - feito.filter(Boolean).length / feito.length);
}

document.addEventListener('click', ev => {
  const b = ev.target.closest('.ver');
  if (!b) return;
  const campo = document.getElementById(b.getAttribute('aria-controls'));
  const ver = campo.type === 'password';
  campo.type = ver ? 'text' : 'password';
  b.textContent = ver ? 'Ocultar' : 'Mostrar';
});

aoEnviar($('#form-entrar'), async d => {
  const erros = {};
  if (!d.email.trim()) erros.email = 'Digite seu e-mail';
  if (!d.senha) erros.senha = 'Digite sua senha';
  if (Object.keys(erros).length) throw Object.assign(new Error('Preencha os campos para entrar'), { erros });
  await abrirSistema(await api('POST', '/entrar', d));
});
aoEnviar(FORMS.cadastro, async d => {
  const r = await api('POST', '/cadastro', d);
  if (r.pronta) return abrirSistema(await api('POST', '/entrar', d));
  if (r.pendente) return mostrarPendente(r.clinica);
  pedido = r.pedido;
  $('#para').textContent = r.email;
  mostrarTela('codigo');
  $('#k-codigo').focus();
});
aoEnviar(FORMS.codigo, async d => {
  const r = await api('POST', '/cadastro/confirmar', { pedido, codigo: d.codigo.trim() });
  if (r.pendente) return mostrarPendente();
  await abrirSistema(r);
  avisar('E-mail confirmado. Sua conta está pronta');
});
$('#reenviar').onclick = async ev => {
  ev.target.disabled = true;
  try {
    await api('POST', '/cadastro/reenviar', { pedido });
    avisar('Enviamos outro código');
  } catch (e) { mostrarErros(FORMS.codigo, e); }
  ev.target.disabled = false;
};

$('#sair').onclick = async () => {
  try { await api('POST', '/sair'); mostrarLogin(); } catch (e) { avisar(e.message); }
};

/* ---------- Sistema ---------- */
async function abrirSistema(u) {
  usuario = u;
  limparLogin();
  $('#login').hidden = true;
  $('#sistema').hidden = false;
  vigia.iniciar();
  mostrarQuem();
  $('#sistema [data-ramo]').textContent = u.clinica || CLINICA.ramo;
  const itens = [['agenda', 'Agenda'], ...Object.entries(CADASTROS).map(([k, c]) => [k, c.titulo])];
  if (u.admin) itens.push(['financas', 'Finanças'], ['usuarios', 'Acessos']);
  mes = hoje().slice(0, 7);
  comecarFinancas();
  $('#menu').innerHTML = itens.map(([k, t]) => `<a href="#${k}">${t}</a>`).join('');
  await navegar();
}

async function navegar() {
  if (!usuario) return;
  const [h, qual] = location.hash.slice(1).split('/'), antes = secao;
  secao = h === 'agenda' || Object.hasOwn(CADASTROS, h) || (Object.hasOwn(RESTRITAS, h) && usuario.admin) ? h : 'pacientes';
  // Quem volta da página de um cadastro encontra a lista como deixou.
  if (antes !== secao || buscaInicial) { busca = buscaInicial; filtro = ''; limite = PAGINA; if (arrumacoes[secao]) arrumacoes[secao].filtros = {}; }
  buscaInicial = '';
  pagina = null;
  document.querySelectorAll('#menu a').forEach(a =>
    a.hash === '#' + secao ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  const pedida = secao;
  $('#conteudo').classList.toggle('larga', secao === 'agenda');
  try {
    const precisa = secao === 'agenda' ? ['pacientes', 'profissionais', 'servicos'] : [...new Set([secao, ...(CADASTROS[secao]?.campos ?? []).filter(c => c.tipo === 'ref').map(c => c.de), ...(secao === 'pacientes' ? ['contratos'] : secao === 'financas' ? ['relatorios'] : [])])];
    const listas = await Promise.all(precisa.map(k => api('GET', '/' + k)));
    if (pedida !== secao || !usuario) return;
    precisa.forEach((k, i) => { dados[k] = listas[i]; });
    if (secao === 'agenda') { soltarImagens(); return await agenda.abrir($('#conteudo')); }
    if (qual && PAGINAS.includes(secao)) return abrirPagina(dados[secao].find(l => String(l.id) === qual));
    desenharSecao();
  } catch (e) {
    if (e.status === 401) return sessaoTerminou(e);
    $('#conteudo').innerHTML = `<div class="vazio"><p>${esc(e.message)}</p><button class="primario" data-acao="recarregar">Tentar de novo</button></div>`;
  }
}
addEventListener('hashchange', () => {
  // Página com algo digitado não some sem perguntar.
  if (usuario && pagina && location.hash !== pagina.hash && retrato(pagina.form) !== pagina.inicial) {
    const para = location.hash, buscar = buscaInicial;
    history.replaceState(null, '', pagina.hash);
    buscaInicial = '';
    return perguntar('Sair sem salvar?', 'As alterações desta página ainda não foram salvas.', 'Sair sem salvar', async () => {
      pagina = null;
      $('#confirma').close();
      buscaInicial = buscar;
      location.hash = para;
    }, 'Continuar editando');
  }
  if (!pagina || location.hash !== pagina.hash) navegar();
});

const ACESSOS = { titulo: 'Acessos', um: 'acesso', extras: [{ id: 'permissao', rotulo: 'Permissão', tipo: 'opcao', opcoes: ['Administração', 'Equipe', 'Aguardando liberação'] }], colunas: ['nome', 'email', 'telefone', 'admin'], campos: [
  { id: 'nome', rotulo: 'Nome', tipo: 'texto', largo: true, obrigatorio: true },
  { id: 'email', rotulo: 'E-mail', tipo: 'email', largo: true, obrigatorio: true },
  { id: 'telefone', rotulo: 'Telefone', tipo: 'telefone', largo: true, obrigatorio: true },
  { id: 'senha', rotulo: 'Senha inicial', tipo: 'senha', largo: true, obrigatorio: true, medir: true, ajuda: 'A pessoa pode trocar depois de entrar' },
  { id: 'admin', rotulo: 'Pode gerenciar os acessos da equipe', tipo: 'caixa', largo: true },
] };
const FINANCAS = { titulo: 'Finanças', ordem: 'vencimento', colunas: ['nome', 'descricao', 'forma', 'vencimento', 'valor', 'situacao'], campos: [
  { id: 'nome', rotulo: 'Paciente', tipo: 'texto', grupo: true, semFiltro: true },
  { id: 'descricao', rotulo: 'Serviço', tipo: 'texto', grupo: true },
  { id: 'forma', rotulo: 'Forma', tipo: 'texto', grupo: true },
  { id: 'meio', rotulo: 'Meio de pagamento', tipo: 'texto', grupo: true },
  { id: 'vencimento', rotulo: 'Vencimento', tipo: 'dia' },
  { id: 'valor', rotulo: 'Valor', tipo: 'dinheiro' },
  { id: 'situacao', rotulo: 'Situação', tipo: 'opcao', opcoes: ['Atrasada', 'A vencer', 'Paga'] },
] };
const RESTRITAS = { usuarios: ACESSOS, financas: FINANCAS }; // só para a administração
const def = () => CADASTROS[secao] ?? RESTRITAS[secao];
const colunasDe = d => [...(d.extras ?? []), ...d.campos];
const PAGINAS = ['pacientes', 'profissionais', 'servicos']; // o nome abre uma página de edição
const real = centavos => formatar('dinheiro', String(centavos));

/* ---------- Finanças: período, relatórios e gráficos ---------- */
let financas = null, tudo = []; // o que está escolhido, e todas as cobranças já preparadas para filtrar
const comecarFinancas = () => { financas = { periodo: 'mes', de: '', ate: '', grafico: 'barras', relatorio: '' }; };
const periodoAtual = () => intervalo(financas, mes);
function nomeDoPeriodo() {
  const [de, ate] = periodoAtual();
  if (financas.periodo === 'mes') return nomeDoMes(mes, { month: 'long', year: 'numeric' });
  if (financas.periodo === 'ano') return mes.slice(0, 4);
  return financas.periodo === 'livre' ? `${formatar('dia', de)} a ${formatar('dia', ate)}` : `${nomeDoMes(de.slice(0, 7), { month: 'short', year: 'numeric' })} a ${nomeDoMes(ate.slice(0, 7), { month: 'short', year: 'numeric' })}`;
}
function painelFinancas() {
  const op = (o, atual) => Object.entries(o).map(([k, t]) => `<option value="${k}" ${k === atual ? 'selected' : ''}>${t}</option>`).join('');
  const chip = (t, attrs, r) => `<span class="relatorio"><button type="button" ${attrs} aria-pressed="${financas.relatorio === t}">${esc(t)}</button>${r ? `<button type="button" class="tirar" data-tirar-relatorio="${+r.id}" aria-label="Excluir o relatório ${esc(t)}">×</button>` : ''}</span>`;
  return `<section class="relatorios" aria-label="Relatórios"><h2>Relatórios</h2><div>${PRONTOS.map((r, i) => chip(r.nome, `data-pronto="${i}"`)).join('')}${dados.relatorios.map(r => chip(r.nome, `data-relatorio="${+r.id}"`, r)).join('')}
      <button type="button" class="contorno" data-acao="guardar-relatorio">Salvar filtros como relatório</button></div></section>
    <div class="mes"><button type="button" class="contorno" data-mes="-1" aria-label="Período anterior">‹</button><h2 aria-live="polite">${nomeDoPeriodo()}</h2><button type="button" class="contorno" data-mes="1" aria-label="Próximo período">›</button>
      <select id="periodo" aria-label="Período">${op(PERIODOS, financas.periodo)}</select>
      ${financas.periodo === 'livre' ? `<label>De <input type="date" id="fin-de" value="${financas.de}"></label><label>até <input type="date" id="fin-ate" value="${financas.ate}"></label>` : ''}</div>`;
}
function painelGraficos() {
  return `<dl class="totais" id="totais"></dl>
    <div class="paineis"><section class="grafico"><div class="grafico-topo"><h2>Mês a mês</h2><div class="situacoes" role="group" aria-label="Tipo de gráfico">${Object.entries(GRAFICOS).map(([k, t]) => `<button type="button" data-grafico="${k}" aria-pressed="${financas.grafico === k}">${t}</button>`).join('')}</div></div>
        <div id="legenda" class="legenda"></div><div id="grafico"></div><details><summary>Ver os números do gráfico</summary><div id="numeros" class="tabela"></div></details></section>
      <section class="grafico"><h2 id="ranking-titulo"></h2><div id="ranking"></div></section></div>`;
}
/** Refaz totais e gráficos com os filtros de agora. A tabela, os totais e os gráficos mostram sempre as mesmas cobranças. */
function atualizarFinancas(achados) {
  const [de, ate] = periodoAtual(), dia = hoje(), p = somarPeriodo(achados.map(x => x.linha), de, ate, dia), umMes = financas.periodo === 'mes';
  $('#totais').innerHTML = `<div><dt>Recebido no ${umMes ? 'mês' : 'período'}</dt><dd>${real(p.recebido)}</dd></div><div><dt>A receber no ${umMes ? 'mês' : 'período'}</dt><dd>${real(p.aReceber)}</dd></div><div class="${p.atrasado ? 'ruim' : ''}"><dt>${de <= dia && dia <= ate ? 'Atrasado, de todos os meses' : 'Atrasado no período'}</dt><dd>${real(p.atrasado)}</dd></div>`;
  desenharGrafico();
  const a = arrumacao(), c = FINANCAS.campos.find(x => x.id === (a.grupo || 'descricao'));
  const grupos = agrupar(achados, c).map(g => ({ nome: g.nome, valor: g.itens.reduce((t, x) => t + Number(x.linha.valor), 0) })).sort((x, y) => y.valor - x.valor);
  if (grupos.length > 7) grupos.splice(6, Infinity, { nome: `Outros ${grupos.length - 6}`, valor: grupos.slice(6).reduce((t, g) => t + g.valor, 0) });
  $('#ranking-titulo').textContent = `Por ${c.rotulo.toLowerCase()}`;
  $('#ranking').innerHTML = grupos.map(g => `<div class="ranking"><span>${esc(g.nome)}</span><b>${real(g.valor)}</b><svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true"><rect width="${(g.valor / (grupos[0].valor || 1) * 100).toFixed(1)}" height="10"/></svg></div>`).join('') || '<p class="apoio">Nada neste período com esses filtros.</p>';
}
const DO_GRAFICO = {
  barras: { legenda: [['recebido', 'Recebido'], ['vencer', 'A vencer'], ['atraso', 'Atrasado']], nota: 'O recebido conta no mês em que o dinheiro entrou. O que está em aberto, no mês em que vence.',
    colunas: ['Recebido', 'A vencer', 'Atrasado', 'Total'], valores: m => [m.recebido, m.aVencer, m.atrasado, m.total] },
  velas: { legenda: [['alta', 'Recebeu mais que no mês anterior'], ['queda', 'Recebeu menos'], ['pavio', 'Até onde iria se tudo do mês fosse pago']], nota: 'Cada vela vai do recebido no mês anterior até o recebido no mês.',
    colunas: ['Mês anterior', 'Recebido', 'Se tudo fosse pago'], valores: m => [m.abre, m.fecha, m.topo] },
};
function desenharGrafico() {
  const lugar = $('#grafico'), a = arrumacao();
  if (!lugar) return;
  const cobrancas = filtrarColunas(filtrar(tudo, busca, filtro), a.filtros).map(x => x.linha), meses = mesesDoGrafico(mes, hoje()), tipo = financas.grafico, g = DO_GRAFICO[tipo];
  const serieAtual = tipo === 'velas' ? velas(cobrancas, meses, hoje()) : serie(cobrancas, meses, hoje()), [de, ate] = periodoAtual();
  const escolhidos = new Set(meses.filter(m => m >= de.slice(0, 7) && m <= ate.slice(0, 7)));
  const partes = m => g.colunas.map((t, i) => [t, real(g.valores(m)[i])]), titulo = m => nomeDoMes(m.mes, { month: 'long', year: 'numeric' });
  $('#legenda').innerHTML = g.legenda.map(([k, t]) => `<span><i class="k-${k}"></i>${t}</span>`).join('') + `<p>${g.nota}</p>`;
  lugar.innerHTML = desenharSvg(tipo, serieAtual, { largura: Math.max(280, Math.floor(lugar.clientWidth)), altura: innerWidth <= 640 ? 300 : 400, escolhidos, frase: m => esc(`${titulo(m)}. ${partes(m).map(p => p.join(': ')).join('. ')}. Ver este mês`) }) + '<div id="dica-grafico" hidden></div>';
  $('#numeros').innerHTML = `<table><thead><tr><th scope="col">Mês</th>${g.colunas.map(t => `<th scope="col">${t}</th>`).join('')}</tr></thead><tbody>${serieAtual.map(m => `<tr><td>${titulo(m)}</td>${partes(m).map(([t, v]) => `<td data-l="${t}">${v}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const mostrar = ev => {
    const el = ev.target.closest('[data-ir-mes]'), dica = $('#dica-grafico');
    dica.hidden = !el;
    if (!el) return;
    const m = serieAtual.find(x => x.mes === el.dataset.irMes);
    dica.innerHTML = `<b>${titulo(m)}</b>${m.futuro ? '<span>Este mês ainda não começou</span>' : partes(m).map(([t, v]) => `<span>${t}<em>${v}</em></span>`).join('')}`;
    const c = el.getBoundingClientRect(), l = lugar.getBoundingClientRect(), meio = c.left - l.left + c.width / 2;
    dica.style.left = `${Math.max(0, Math.min(meio > l.width / 2 ? meio - dica.offsetWidth - c.width / 2 : meio + c.width / 2, l.width - dica.offsetWidth))}px`;
  };
  // A área é refeita a cada desenho, e os ouvintes ficam no que é refeito.
  const area = lugar.firstChild;
  area.addEventListener('pointerover', mostrar);
  area.addEventListener('focusin', mostrar);
  for (const t of ['pointerleave', 'focusout']) area.addEventListener(t, () => { $('#dica-grafico').hidden = true; });
}
let larguraAntes = innerWidth;
addEventListener('resize', () => { if (usuario && secao === 'financas' && innerWidth !== larguraAntes) { larguraAntes = innerWidth; desenharGrafico(); } });

function aplicarRelatorio({ nome, config: c }) {
  Object.assign(financas, { periodo: c.periodo ?? 'mes', de: c.de ?? '', ate: c.ate ?? '', grafico: c.grafico ?? financas.grafico, relatorio: nome });
  Object.assign(arrumacao(), { grupo: c.grupo ?? '', ordem: c.ordem ?? '', sentido: c.sentido ?? 1, filtros: { ...c.filtros } });
  busca = c.busca ?? '';
  filtro = c.situacao ?? '';
  limite = PAGINA;
  desenharSecao();
}
function guardarRelatorio() {
  const { grupo, ordem, sentido, filtros } = arrumacao(), { periodo, de, ate, grafico, relatorio } = financas;
  const config = { periodo, de, ate, grafico, busca, situacao: filtro, grupo, ordem, sentido, filtros };
  formulario('Salvar relatório', 'Salvar', [{ id: 'nome', rotulo: 'Nome do relatório', tipo: 'texto', obrigatorio: true, largo: true, ajuda: 'Guarda o período, os filtros, o grupo e a ordem. Com o mesmo nome, substitui o anterior' }],
    { nome: dados.relatorios.some(r => r.nome === relatorio) ? relatorio : '' }, async v => {
      const salvo = await api('POST', '/relatorios', { nome: v.nome, config });
      dados.relatorios = [...dados.relatorios.filter(r => r.id !== salvo.id), salvo].sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'));
      financas.relatorio = salvo.nome;
      if (secao === 'financas') desenharSecao();
      avisar('Relatório salvo');
    });
}
function excluirRelatorio(id) {
  const r = dados.relatorios.find(x => x.id === id);
  perguntar('Excluir relatório?', `<b>${esc(r.nome)}</b>. As cobranças não mudam.`, 'Excluir', async () => {
    await api('DELETE', `/relatorios/${id}`);
    dados.relatorios = dados.relatorios.filter(x => x.id !== id);
    if (secao === 'financas') desenharSecao();
    avisar('Relatório excluído');
  });
}
function baixarPlanilha() {
  const cols = FINANCAS.campos, linhas = arrumar().map(x => [...cols.map(c => x.textos[c.id]), formatar('dia', x.linha.pago_em)]);
  const url = URL.createObjectURL(new Blob([planilha([...cols.map(c => c.rotulo), 'Recebido em'], linhas)], { type: 'text/csv' }));
  Object.assign(document.createElement('a'), { href: url, download: `financas-${periodoAtual().join('-a-')}.csv` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** No paciente entram dados da matrícula dele, para ver, ordenar e agrupar. */
const comMatricula = l => { const c = matriculaDe(l); return { ...l, matricula: c?.servico ?? '', pagamento: c?.pagamento ?? '', valor: c?.valor ?? '' }; };
/** Dados calculados que as listas usam para filtrar, agrupar e ordenar. */
const COMPLETAR = {
  pacientes: comMatricula,
  // Planos têm vários preços: para comparar, vale quanto custa por mês.
  servicos: l => l.modalidade !== 'Plano' ? l : { ...l, valor: String(Math.round(l.valor_mensal || l.valor_trimestral / 3 || l.valor_anual / 12)) },
  usuarios: l => ({ ...l, permissao: l.admin ? 'Administração' : l.aprovado === false ? 'Aguardando liberação' : 'Equipe' }),
};
const NUMERICOS = ['dinheiro', 'data', 'dia'];
/** A aba pequena acima da lista: ao clicar, abre filtros, grupos e ordem. */
function ferramentas(d, campoFiltro, chips) {
  const a = arrumacao(), cols = colunasDe(d).filter(c => !['senha', 'caixa', 'fotos', 'area'].includes(c.tipo));
  const agrupaveis = cols.filter(c => c.grupo || c.tipo === 'opcao' || c.tipo === 'ref').filter(c => !c.quando);
  const op = (v, t, atual) => `<option value="${esc(v)}" ${v === atual ? 'selected' : ''}>${esc(t)}</option>`;
  const tipoOrdem = cols.find(c => c.id === (a.ordem || 'nome'))?.tipo;
  const sentidos = tipoOrdem === 'dinheiro' ? ['Menor valor primeiro', 'Maior valor primeiro'] : NUMERICOS.includes(tipoOrdem) ? ['Mais antiga primeiro', 'Mais recente primeiro'] : ['A a Z', 'Z a A'];
  const usados = (filtro ? 1 : 0) + (a.grupo ? 1 : 0) + (a.ordem ? 1 : 0) + Object.values(a.filtros).filter(Boolean).length;
  return `<div class="aba-linha"><button type="button" class="aba-filtros" data-acao="ferramentas" aria-expanded="${a.aberta}" aria-controls="ferramentas">Filtrar e organizar${usados ? ` <b>${usados}</b>` : ''}</button></div>
    <div id="ferramentas" class="ferramentas" ${a.aberta ? '' : 'hidden'}>${chips}
      <div class="ferramentas-campos">
        ${agrupaveis.filter(c => c !== campoFiltro && !c.semFiltro).map(c => { const vs = valoresDe(secao === 'financas' ? tudo : indice, c.id); return vs.length ? `<label>${c.rotulo}<select data-coluna="${c.id}">${op('', 'Tudo', a.filtros[c.id] ?? '')}${vs.map(v => op(v, v, a.filtros[c.id])).join('')}</select></label>` : ''; }).join('')}
        <label>Agrupar por<select id="agrupar">${op('', 'Não agrupar', a.grupo)}${agrupaveis.map(c => op(c.id, c.rotulo, a.grupo)).join('')}</select></label>
        <label>Ordenar por<select id="ordenar">${op('', 'Padrão', a.ordem)}${cols.filter(c => !c.quando || c.id === 'valor').map(c => op(c.id, c.rotulo, a.ordem)).join('')}</select></label>
        <label>Ordem<select id="sentido">${op('1', sentidos[0], String(a.sentido))}${op('-1', sentidos[1], String(a.sentido))}</select></label>
      </div>
      <button type="button" class="elo" data-acao="limpar-filtros">Limpar tudo</button></div>`;
}

function desenharSecao() {
  if (pagina) return desenharAoLado();
  const d = def(), campoFiltro = colunasDe(d).find(c => c.id === (d.filtro ?? 'situacao')), opcoes = campoFiltro?.opcoes;
  const naFinancas = secao === 'financas';
  soltarImagens();
  if (naFinancas) { tudo = indexar(dados.financas, d.campos, dados, d.ordem); const no = new Set(doPeriodo(dados.financas, ...periodoAtual(), hoje())); indice = tudo.filter(x => no.has(x.linha)); }
  else indice = indexar(COMPLETAR[secao] ? dados[secao].map(COMPLETAR[secao]) : dados[secao], colunasDe(d), dados, d.ordem);
  const quantos = opcoes && contar(indice, opcoes, campoFiltro.id);
  const chip = (valor, t, n) => `<button type="button" data-filtro="${valor}" aria-pressed="${filtro === valor}">${t} <b>${n}</b></button>`;
  $('#conteudo').innerHTML = `
    <div class="topo"><h1>${d.titulo}</h1>${naFinancas ? '<button type="button" class="contorno" data-acao="planilha">Baixar planilha</button>' : `<button class="primario" data-acao="novo">Cadastrar ${d.um}</button>`}</div>
    ${naFinancas ? painelFinancas() : ''}${secao === 'usuarios' && usuario.codigo_equipe ? `<p class="convite">Código da clínica: <b>${esc(usuario.codigo_equipe)}</b> <span>Passe só para quem trabalha aqui. Quem usa o código ainda espera você liberar.</span></p>` : ''}
    <div class="filtros" ${indice.length || naFinancas ? '' : 'hidden'}>
      <div class="busca-linha">
      <input id="busca" type="search" aria-label="Buscar" placeholder="Buscar por nome${colunasDe(d).some(c => c.tipo === 'telefone') ? ', telefone' : ''} ou outro dado"></div>
      ${ferramentas(d, campoFiltro, opcoes ? `<div class="situacoes" role="group" aria-label="Filtrar por ${campoFiltro.rotulo.toLowerCase()}">${chip('', naFinancas || d.feminino ? 'Todas' : 'Todos', indice.length)}${opcoes.map(s => chip(s, s, quantos[s])).join('')}</div>` : '')}
    </div>${naFinancas ? painelGraficos() : ''}
    <p class="contagem" role="status"></p><div id="lista"></div>`;
  $('#busca').value = busca;
  desenharLista();
}

/* Endereços temporários das fotos na memória. São desfeitos ao trocar de tela e ao sair. */
const imagens = new Map();
function enderecoDe(blob) {
  if (typeof blob === 'string') return esc(blob); // link assinado pelo servidor
  if (!imagens.has(blob)) imagens.set(blob, URL.createObjectURL(blob));
  return imagens.get(blob);
}
function soltarImagens() {
  for (const u of imagens.values()) URL.revokeObjectURL(u);
  imagens.clear();
}

function celula(c, x) {
  const l = x.linha, t = esc(x.textos[c.id]);
  if (c.id === 'admin') return !l.admin && l.aprovado === false ? '<span class="situacao aguardando">Aguardando liberação</span>' : l.admin ? 'Administração' : 'Equipe';
  if (secao === 'financas' && c.id === 'situacao' && l.pago_em) return `<span class="situacao paga">${t}</span> <span class="detalhe">${esc(l.meio)}, ${esc(formatar('dia', l.pago_em))}</span>`;
  if (c.id === 'situacao') return `<span class="situacao ${simples(l.situacao).split(' ')[0].replace(/\W/g, '')}">${t}</span>`;
  if (c.id === 'nome' && PAGINAS.includes(secao)) return `<a class="nome" href="#${secao}/${+l.id}">${t}</a>${secao !== 'pacientes' || l.termo ? '' : ' <span class="falta">Falta o termo assinado</span>'}${secao === 'servicos' && l.modalidade === 'Plano' ? `<span class="detalhe">${esc(l.frequencia)}, renovação ${esc(l.renovacao.toLowerCase())}</span>` : ''}`;
  if (c.id === 'matricula') return eloContrato(l);
  if (secao === 'documentos' && c.id === 'nome') return `<button type="button" class="elo doc" data-acao="ver" data-id="${+l.id}">${l.minis.length ? `<img src="${enderecoDe(l.minis[0])}" alt="">` : ''}<span>${t}${l.minis.length > 1 ? ` <small>${l.minis.length} fotos</small>` : ''}</span></button>`;
  if (c.id === 'pagamento') return t && `<span class="situacao ${simples(l.pagamento).split(' ')[0]}">${t}</span>`;
  if (secao === 'contratos' && c.id === 'servico' && MESES[l.forma]) return `${t} <span class="detalhe">${esc(formatar('dias', l.dias))}, renovação ${esc(l.renovacao.toLowerCase())}</span>`;
  if (secao === 'contratos' && c.id === 'valor') return `${t}${{ Mensal: ' por mês', Trimestral: ' por trimestre', Anual: ' por ano' }[l.forma] ?? ''}`;
  if (secao === 'servicos' && c.id === 'valor') return `<span class="precos">${precos(l).map(p =>
    `<span><b>${esc(p.valor)}</b> ${p.periodo}${p.porMes ? ` <small>equivale a ${esc(p.porMes)} por mês</small>` : ''}</span>`).join('')}</span>`;
  return c.tipo === 'dia' && t ? `<span class="inteiro">${t}</span>` : t;
}
/** No paciente: o contrato dele e se está pago. Sem contrato, atalho para criar um. */
function matriculaDe(l) {
  const dele = dados.contratos.filter(c => c.paciente_id === String(l.id) && !c.cancelado_em);
  return dele.find(x => x.pagamento === 'Atrasado') ?? dele.find(x => MESES[x.forma]) ?? dele.at(-1);
}
function eloContrato(l) {
  const c = matriculaDe(l);
  return c ? `<button type="button" class="elo ${c.pagamento === 'Atrasado' ? 'ruim' : ''}" data-acao="ver-contratos" data-id="${+l.id}">${esc(c.servico)}: ${esc(c.pagamento.toLowerCase())}</button>`
    : `<button type="button" class="elo" data-acao="contratar" data-id="${+l.id}">Criar matrícula</button>`;
}
function acoes(l) {
  const b = (acao, t) => `<button data-acao="${acao}" data-id="${+l.id}" aria-label="${t} ${esc(l.nome)}">${t}</button>`;
  if (secao === 'financas') return l.pago_em ? b('desfazer', 'Desfazer') : b('receber', 'Receber');
  if (secao === 'contratos') return l.cancelado_em ? '' :
    (['Vencida', 'Vence em breve'].includes(l.situacao) ? b('renovar', 'Renovar') : '') + (MESES[l.forma] ? b('dias', 'Dias') : '') + (l.situacao === 'Avulsa' && l.pagamento === 'Em dia' ? '' : b('cancelar', 'Cancelar'));
  if (PAGINAS.includes(secao)) return (secao === 'pacientes' ? b('documentos', 'Documentos') : '') + b('excluir', 'Excluir');
  if (secao !== 'usuarios') return b('editar', 'Editar') + b('excluir', 'Excluir');
  return (l.aprovado === false ? b('liberar', 'Liberar') : '') + (l.id === usuario.id ? '' : b('excluir', 'Excluir'));
}

/** As linhas da lista com a busca, os filtros e a ordem de agora. */
function arrumar() {
  const d = def(), a = arrumacao();
  return ordenar(filtrarColunas(filtrar(indice, busca, filtro, d.filtro), a.filtros), colunasDe(d).find(c => c.id === (a.ordem || (a.sentido < 0 ? 'nome' : ''))), a.sentido);
}
function desenharLista() {
  const d = def(), cols = d.colunas.map(id => colunasDe(d).find(c => c.id === id));
  const rotulo = c => c.id === 'admin' ? 'Permissão' : c.rotulo;
  const achados = arrumar();
  if (secao === 'financas') atualizarFinancas(achados);
  if (!indice.length) {
    $('.contagem').textContent = '';
    $('#lista').innerHTML = secao === 'financas' ? '<div class="vazio"><p>Nenhuma cobrança neste período. As cobranças são criadas a partir das matrículas.</p></div>' : `<div class="vazio"><p>${d.feminino ? `Nenhuma ${d.um} cadastrada ainda. Cadastre a primeira` : `Nenhum ${d.um} cadastrado ainda. Cadastre o primeiro`} para começar.</p></div>`;
    return;
  }
  const a = arrumacao(), todas = colunasDe(d), porGrupo = todas.find(c => c.id === a.grupo);
  $('.contagem').textContent = achados.length > limite
    ? `Mostrando ${limite} de ${achados.length} cadastros`
    : `${achados.length} ${achados.length === 1 ? 'cadastro' : 'cadastros'}`.replace(/cadastro/, secao === 'financas' ? 'cobrança' : 'cadastro');
  const tr = x => `<tr>${cols.map(c => `<td data-l="${rotulo(c)}">${celula(c, x)}</td>`).join('')}<td class="acoes">${acoes(x.linha)}</td></tr>`;
  const cabeca = c => { const s = a.ordem === c.id ? a.sentido : 0; return `<th scope="col" ${s ? `aria-sort="${s > 0 ? 'ascending' : 'descending'}"` : ''}>${c.id === 'admin' ? rotulo(c) : `<button type="button" data-ordem="${c.id}">${rotulo(c)}<span aria-hidden="true">${s > 0 ? ' ▲' : s < 0 ? ' ▼' : ''}</span></button>`}</th>`; };
  let sobra = limite;
  const corpo = !porGrupo ? achados.slice(0, limite).map(tr).join('') : agrupar(achados, porGrupo).map(g => {
    if (sobra <= 0) return '';
    const parte = g.itens.slice(0, sobra);
    sobra -= parte.length;
    const soma = secao === 'financas' ? `, ${esc(real(g.itens.reduce((t, x) => t + Number(x.linha.valor), 0)))}` : '';
    return `<tr class="grupo"><th scope="rowgroup" colspan="${cols.length + 1}">${esc(g.nome)} <span>${g.itens.length}${soma}</span></th></tr>${parte.map(tr).join('')}`;
  }).join('');
  $('#lista').innerHTML = achados.length ? `<div class="tabela"><table><thead><tr>${cols.map(cabeca).join('')}<td></td></tr></thead><tbody>${corpo}</tbody></table></div>${achados.length > limite ? '<p class="mais"><button type="button" class="contorno" data-acao="mais">Mostrar mais</button></p>' : ''}`
    : '<div class="vazio"><p>Nada encontrado com essa busca. Tente outro nome ou limpe os filtros.</p></div>';
}

let quadroBusca = 0;
$('#conteudo').addEventListener('input', ev => {
  if (ev.target.id !== 'busca') return;
  busca = ev.target.value;
  limite = PAGINA;
  cancelAnimationFrame(quadroBusca); // teclas muito rápidas viram um desenho só
  quadroBusca = requestAnimationFrame(() => { if (usuario && $('#lista')) desenharLista(); });
});
$('#conteudo').addEventListener('change', ev => {
  const a = usuario && secao !== 'agenda' && !pagina && arrumacao(), v = ev.target.value;
  if (!a) return;
  if (['periodo', 'fin-de', 'fin-ate'].includes(ev.target.id)) {
    if (ev.target.id === 'periodo') { if (v === 'livre') [financas.de, financas.ate] = periodoAtual(); financas.periodo = v; } else if (v) financas[ev.target.id.slice(4)] = v;
    limite = PAGINA;
    return redesenhar(ev.target);
  }
  if (ev.target.dataset.coluna) a.filtros[ev.target.dataset.coluna] = v;
  else if (ev.target.id === 'agrupar') a.grupo = v;
  else if (ev.target.id === 'ordenar') { a.ordem = v; a.sentido = 1; }
  else if (ev.target.id === 'sentido') a.sentido = +v;
  else return;
  limite = PAGINA;
  redesenhar(ev.target);
});
$('#conteudo').addEventListener('keydown', ev => {
  if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.dataset?.irMes) { ev.preventDefault(); ev.target.dispatchEvent(new MouseEvent('click', { bubbles: true })); }
});
/** Desenha de novo sem perder o lugar de quem usa o teclado. */
function redesenhar(alvo) {
  const onde = alvo?.id ? `#${alvo.id}` : alvo?.dataset?.coluna ? `[data-coluna="${alvo.dataset.coluna}"]` : alvo?.dataset?.ordem ? `[data-ordem="${alvo.dataset.ordem}"]` : alvo?.dataset?.filtro !== undefined ? `[data-filtro="${alvo.dataset.filtro}"]` : '';
  desenharSecao();
  if (onde) $(onde)?.focus({ preventScroll: true });
}
$('#conteudo').addEventListener('click', ev => {
  const coluna = ev.target.closest('[data-ordem]');
  if (coluna) {
    const a = arrumacao(), id = coluna.dataset.ordem;
    a.sentido = a.ordem === id ? -a.sentido : 1;
    a.ordem = id;
    return redesenhar(coluna);
  }
  const g = ev.target.closest('[data-grafico], [data-ir-mes], [data-pronto], [data-relatorio], [data-tirar-relatorio]')?.dataset;
  if (g?.grafico) { financas.grafico = g.grafico; document.querySelectorAll('[data-grafico]').forEach(e => e.setAttribute('aria-pressed', e.dataset.grafico === g.grafico)); return desenharGrafico(); }
  if (g?.irMes) { mes = g.irMes; financas.periodo = 'mes'; limite = PAGINA; desenharSecao(); return $(`[data-ir-mes="${mes}"]`)?.focus({ preventScroll: true }); }
  if (g?.pronto) return aplicarRelatorio(PRONTOS[g.pronto]);
  if (g?.relatorio) return aplicarRelatorio(dados.relatorios.find(r => r.id === +g.relatorio));
  if (g?.tirarRelatorio) return excluirRelatorio(+g.tirarRelatorio);
  const seta = ev.target.closest('[data-mes]');
  if (seta) {
    const pulo = { m3: 3, m6: 6, m12: 12, ano: 12 }[financas.periodo] ?? 1;
    if (financas.periodo === 'livre') financas.periodo = 'mes';
    mes = somarMeses(`${mes}-01`, +seta.dataset.mes * pulo).slice(0, 7);
    limite = PAGINA;
    desenharSecao();
    return $(`[data-mes="${seta.dataset.mes}"]`).focus();
  }
  const chip = ev.target.closest('[data-filtro]');
  if (chip) {
    filtro = chip.dataset.filtro;
    limite = PAGINA;
    return redesenhar(chip);
  }
  const b = ev.target.closest('[data-acao]');
  if (!b) return;
  const linha = dados[secao]?.find(l => l.id === +b.dataset.id);
  if (b.dataset.acao === 'recarregar') navegar();
  if (b.dataset.acao === 'ferramentas') {
    const a = arrumacao();
    a.aberta = !a.aberta;
    $('#ferramentas').hidden = !a.aberta;
    b.setAttribute('aria-expanded', a.aberta);
  }
  if (b.dataset.acao === 'guardar-relatorio') guardarRelatorio();
  if (b.dataset.acao === 'planilha') baixarPlanilha();
  if (b.dataset.acao === 'limpar-filtros') { if (secao === 'financas') comecarFinancas(); arrumacoes[secao] = { ...arrumacao(), grupo: '', ordem: '', sentido: 1, filtros: {} }; filtro = busca = ''; desenharSecao(); }
  if (b.dataset.acao === 'novo') abrirFicha();
  if (b.dataset.acao === 'editar') abrirFicha(linha);
  if (b.dataset.acao === 'excluir') confirmarExclusao(linha);
  if (b.dataset.acao === 'liberar') confirmarLiberacao(linha);
  ACOES[b.dataset.acao]?.(linha);
  if (b.dataset.acao === 'mais') {
    const antes = limite;
    limite += PAGINA;
    desenharLista();
    document.querySelectorAll('#lista tbody tr:not(.grupo)')[antes]?.querySelector('button')?.focus({ preventScroll: true });
  }
});

/* ---------- Fichas ---------- */
function campo(c, v = '') {
  const id = `f-${c.id}`, attrs = `id="${id}" name="${c.id}"`;
  const rot = `<label for="${id}">${c.rotulo}${c.obrigatorio ? '' : ' <small>(opcional)</small>'}</label>`;
  const ajuda = c.ajuda ? `<p class="dica">${c.ajuda}</p>` : '';
  const op = (valor, t) => `<option value="${esc(valor)}" ${String(valor) === String(v) ? 'selected' : ''}>${esc(t)}</option>`;
  let corpo;
  if (c.tipo === 'caixa') return `<div class="caixa largo"><label for="${id}"><input type="checkbox" value="1" ${attrs} ${v ? 'checked' : ''}>${c.rotulo}</label></div>`;
  if (c.tipo === 'dias') return `<div class="largo" data-campo="${c.id}"><fieldset class="opcoes dias"><legend>${c.rotulo}</legend>${DIAS.map(d =>
    `<label><input type="checkbox" data-dia="${d}" ${String(v).split(',').includes(d) ? 'checked' : ''}>${d}</label>`).join('')}</fieldset><input type="hidden" ${attrs} value="${esc(v)}">${ajuda}</div>`;
  if (c.tipo === 'refs') {
    const ids = String(v).split(','), tem = x => ids.includes(String(x.id));
    return `<div class="largo" data-campo="${c.id}"><fieldset><legend>${c.rotulo} <small>(opcional)</small></legend><input type="search" data-filtrar aria-label="Buscar em ${c.rotulo.toLowerCase()}" placeholder="Buscar">
      <div class="escolhas">${[...dados[c.de]].sort((a, b) => tem(b) - tem(a) || a.nome.localeCompare(b.nome, 'pt-BR')).map(x => `<label><input type="checkbox" data-ref="${+x.id}" ${tem(x) ? 'checked' : ''}><span>${esc(x.nome)}</span></label>`).join('') || '<p class="dica">Nenhum cadastro ainda.</p>'}</div></fieldset><input type="hidden" ${attrs} value="${esc(v)}"></div>`;
  }
  if (c.tipo === 'fotos') corpo = `<input type="file" ${attrs} accept="image/jpeg,image/png,image/webp" multiple>`;
  else if (c.tipo === 'area') corpo = `<textarea ${attrs} maxlength="${c.max ?? 4000}" ${c.max ? 'rows="10"' : ''}>${esc(v)}</textarea>`;
  else if (c.tipo === 'opcao') corpo = `<select ${attrs}>${c.opcoes.map(o => op(o, o)).join('')}</select>`;
  else if (c.tipo === 'ref') corpo = `<select ${attrs}>${op('', c.obrigatorio ? 'Escolha' : 'Definir depois')}${dados[c.de].filter(x => x.situacao !== 'Inativo' || String(x.id) === String(v)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map(x => op(x.id, x.nome)).join('')}</select>`;
  else if (c.tipo === 'senha') corpo = `<div class="senha"><input type="password" ${attrs} autocomplete="${c.auto ?? 'new-password'}" ${c.medir ? 'data-medir' : ''}><button type="button" class="ver" aria-controls="${id}">Mostrar</button></div>`;
  else {
    const tipo = { data: 'date', dia: 'date', hora: 'time', email: 'email', telefone: 'tel' }[c.tipo] ?? 'text';
    corpo = `<input type="${tipo}" ${attrs} ${{ cpf: 'inputmode="numeric"', dinheiro: 'inputmode="decimal" placeholder="R$ 0,00"' }[c.tipo] ?? ''} maxlength="200" autocomplete="off" value="${esc(c.tipo === 'dia' ? v : formatar(c.tipo, v))}">`;
  }
  return `<div class="${c.largo ? 'largo' : ''}" data-campo="${c.id}">${rot}${corpo}${ajuda}</div>`;
}

function formulario(titulo, botao, campos, valores, acao, aoMudar) {
  const dlg = $('#ficha');
  dlg.innerHTML = `<form novalidate><div class="corpo-ficha"><h2 id="ficha-titulo">${titulo}</h2><p class="alerta" role="alert" hidden></p>
    <div class="campos">${campos.map(c => campo(c, valores?.[c.id])).join('')}</div></div>
    <div class="rodape"><button type="button" data-fechar>Cancelar</button><button class="primario">${botao}</button></div></form>`;
  aoEnviar(dlg.querySelector('form'), async d => { await acao(d); if (dlg.open) dlg.close(); });
  dlg.showModal();
  darVida(dlg.querySelector('form'), campos, aoMudar);
  fichaInicial = retrato();
  dlg.querySelector('input, select').focus();
}
/** Mostra só os campos da modalidade escolhida. Campo escondido fica desligado e não é enviado. */
function darVida(form, campos, aoMudar) {
  const dependentes = campos.filter(c => c.quando);
  const ajustar = () => {
    const agora = Object.fromEntries(new FormData(form));
    for (const c of dependentes) form.elements[c.id].disabled = form.querySelector(`[data-campo="${c.id}"]`).hidden = !seAplica(c, agora);
  };
  aoMudar?.(form);
  ajustar();
  form.addEventListener('input', ev => {
    if (!('filtrar' in ev.target.dataset)) return;
    for (const l of ev.target.parentNode.querySelectorAll('.escolhas label')) l.hidden = !simples(l.textContent).includes(simples(ev.target.value).trim());
  });
  form.addEventListener('change', ev => {
    if (ev.target.dataset.ref) form.elements.pacientes.value = [...form.querySelectorAll('[data-ref]:checked')].map(x => x.dataset.ref).join(',');
    if (ev.target.dataset.dia) {
      form.elements.dias.value = [...form.querySelectorAll('[data-dia]:checked')].map(x => x.dataset.dia).join(',');
      limparErro(form.elements.dias);
    }
    aoMudar?.(form, ev.target);
    ajustar();
  });
}

/* ---------- Página de um cadastro ---------- */
function abrirPagina(linha) {
  const d = def(), onde = secao;
  if (!linha) { $('#conteudo').innerHTML = `<div class="vazio"><p>Este cadastro não existe mais.</p><a class="nome" href="#${onde}">Voltar para ${d.titulo}</a></div>`; return; }
  soltarImagens();
  $('#conteudo').innerHTML = `<p><a class="voltar" href="#${onde}">‹ ${d.titulo}</a></p>
    <div class="topo"><h1>${esc(linha.nome)}</h1></div>
    <div class="pagina"><form id="pagina" novalidate><p class="alerta" role="alert" hidden></p><div class="campos">${d.campos.map(c => campo(c, linha[c.id])).join('')}</div>
      <div class="pagina-rodape"><button class="primario">Salvar alterações</button><button type="button" data-acao="excluir" data-id="${+linha.id}">Excluir ${d.um}</button></div></form>
      <aside id="ao-lado"></aside></div>`;
  const form = $('#pagina');
  pagina = { form, id: linha.id, hash: location.hash };
  darVida(form, d.campos);
  pagina.inicial = retrato(form);
  aoEnviar(form, async v => {
    const salvo = await api('PUT', `/${onde}/${linha.id}`, v);
    dados[onde] = dados[onde].map(l => l.id === salvo.id ? salvo : l);
    if (pagina?.form !== form) return;
    navegar(); // mostra o que ficou guardado
    avisar('Alterações salvas');
  });
  desenharAoLado();
  scrollTo(0, 0);
}
/** Ao lado do formulário: as matrículas do paciente. Não mexe no que está sendo digitado. */
function desenharAoLado() {
  const l = pagina && dados[secao].find(x => x.id === pagina.id);
  if (!l || secao !== 'pacientes') return $('#ao-lado')?.remove();
  const dele = dados.contratos.filter(c => c.paciente_id === String(l.id));
  $('#ao-lado').innerHTML = `<h2>Matrículas</h2>${dele.map(c => `<div class="resumo"><b>${esc(c.servico)}</b><span>${esc(real(c.valor))}, desde ${esc(formatar('dia', c.inicio))}</span><span class="situacao ${simples(c.cancelado_em ? c.situacao : c.pagamento).split(' ')[0]}">${esc(c.cancelado_em ? c.situacao : c.pagamento)}</span></div>`).join('') || '<p class="apoio">Nenhuma matrícula ainda.</p>'}
    <button type="button" class="contorno" data-acao="contratar" data-id="${+l.id}">Criar matrícula</button>${dele.length ? `<button type="button" class="contorno" data-acao="ver-contratos" data-id="${+l.id}">Ver matrículas</button>` : ''}
    <button type="button" class="contorno" data-acao="documentos" data-id="${+l.id}">Ver documentos</button>`;
}

function abrirFicha(linha) {
  if (secao === 'contratos') return abrirContrato();
  if (secao === 'documentos') return abrirDocumento(linha);
  const d = def(), onde = secao;
  formulario(`${linha ? 'Editar' : 'Cadastrar'} ${d.um}`, linha ? 'Salvar alterações' : `Cadastrar ${d.um}`, d.campos, linha, async v => {
    const salvo = await api(linha ? 'PUT' : 'POST', `/${onde}${linha ? '/' + linha.id : ''}`, v);
    dados[onde] = [...dados[onde].filter(l => l.id !== salvo.id), salvo];
    if (secao === onde) desenharSecao();
    avisar(linha ? 'Alterações salvas' : `${d.um[0].toUpperCase() + d.um.slice(1)} cadastrado`);
  });
}

/* ---------- Agenda ---------- */
const agenda = criarAgenda({ esc, api, dados, avisar, perguntar, abrirFicha: abrirSessao, aoFalhar: e => e.status === 401 ? sessaoTerminou(e) : avisar(e.message) });
function abrirSessao(s) {
  formulario(s.id ? 'Editar sessão' : 'Nova sessão', s.id ? 'Salvar alterações' : 'Criar sessão', CAMPOS_SESSAO, s, async v => {
    const salva = await api(s.id ? 'PUT' : 'POST', `/agenda${s.id ? '/' + s.id : ''}`, v);
    if (secao === 'agenda') agenda.receber(salva);
    avisar(s.id ? 'Alterações salvas' : 'Sessão criada');
  });
  if (!s.id) return;
  // As mesmas ações do botão direito, para quem usa toque ou teclado.
  const botao = (t, acao) => { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: t }); b.onclick = () => { $('#ficha').close(); acao(s); }; return b; };
  $('#ficha .rodape').prepend(botao('Clonar', agenda.clonar), botao('Excluir', agenda.excluir));
}

/* ---------- Contratos e cobranças ---------- */
/** Ficha de contrato: ao escolher o serviço, mostra as formas de pagamento dele e sugere o preço. */
async function abrirContrato(paciente) {
  try {
    [dados.pacientes, dados.servicos] = await Promise.all([api('GET', '/pacientes'), api('GET', '/servicos')]);
  } catch (e) { return e.status === 401 ? sessaoTerminou(e) : avisar(e.message); }
  const onde = secao;
  formulario('Cadastrar matrícula', 'Cadastrar matrícula', CADASTROS.contratos.campos, { paciente_id: paciente?.id ?? '', inicio: hoje() }, async v => {
    const salvo = await api('POST', '/contratos', v);
    dados.contratos = [...dados.contratos, salvo];
    if (secao === onde) desenharSecao();
    avisar('Matrícula criada, com a primeira cobrança');
  }, (form, alvo) => {
    const f = form.elements, s = dados.servicos.find(x => String(x.id) === f.servico_id.value);
    if (!alvo || alvo === f.servico_id) f.forma.innerHTML = (s ? formas(s) : ['Avulso']).map(x => `<option>${x}</option>`).join('');
    if (s && (alvo === f.servico_id || alvo === f.forma)) { f.valor.value = real(s[PRECO[f.forma.value]]); limparErro(f.valor); }
  });
}
const trocarLinha = (onde, salvo) => {
  dados[onde] = dados[onde].map(l => l.id === salvo.id ? salvo : l);
  if (secao === onde) desenharSecao();
};
/* ---------- Documentos ---------- */
async function abrirDocumento(linha) {
  let inteiro;
  try { inteiro = linha ? await api('GET', `/documentos/${linha.id}`) : { data: hoje(), paciente_id: dados.pacientes.find(p => p.nome === busca)?.id ?? '' }; }
  catch (e) { return e.status === 401 ? sessaoTerminou(e) : avisar(e.message); }
  const campos = CADASTROS.documentos.campos.filter(c => !linha || !(['tipo', 'fotos'].includes(c.id) || (c.id === 'texto' && linha.tipo === 'Foto'))).map(c => linha ? { ...c, quando: null } : c);
  formulario(linha ? 'Editar documento' : 'Cadastrar documento', linha ? 'Salvar alterações' : 'Guardar documento', campos, inteiro, async v => {
    if (!linha && v.tipo === 'Foto') {
      const arquivos = [...$('#f-fotos').files].slice(0, MAX_FOTOS + 1);
      v.fotos = [];
      try { if (arquivos.length <= MAX_FOTOS) for (const a of arquivos) v.fotos.push(await preparar(a)); else v.fotos = arquivos; }
      catch (e) { throw Object.assign(new Error('Confira os campos destacados'), { erros: { fotos: e.message } }); }
      if (!usuario) return;
    }
    const salvo = await api(linha ? 'PUT' : 'POST', `/documentos${linha ? '/' + linha.id : ''}`, v);
    dados.documentos = [...dados.documentos.filter(d => d.id !== salvo.id), salvo];
    if (secao === 'documentos') desenharSecao();
    avisar(linha ? 'Alterações salvas' : 'Documento guardado');
  });
}
async function verDocumento(linha) {
  let d;
  try { d = await api('GET', `/documentos/${linha.id}`); } catch (e) { return e.status === 401 ? sessaoTerminou(e) : avisar(e.message); }
  if (!usuario) return;
  const dlg = $('#ver'), quando = iso => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  dlg.innerHTML = `<div class="cabeca"><div><h2 id="ver-titulo">${esc(d.nome)}</h2><p>${esc(dados.pacientes.find(p => String(p.id) === d.paciente_id)?.nome)}, ${esc(formatar('dia', d.data))}, ${esc(d.categoria.toLowerCase())}</p></div><button type="button" data-fechar>Fechar</button></div>
    <div class="conteudo-doc">${d.texto ? `<p class="corrido">${esc(d.texto)}</p>` : ''}${d.fotos.map((f, i) => `<img src="${enderecoDe(f)}" alt="Foto ${i + 1} de ${d.fotos.length}: ${esc(d.nome)}">`).join('')}
    <p class="nota">Guardado por ${esc(d.autor)} em ${quando(d.criado_em)}${d.alterado_em ? `. Alterado em ${quando(d.alterado_em)}` : ''}</p></div>`;
  dlg.showModal();
}
$('#ver').addEventListener('close', () => $('#ver').replaceChildren());

const ACOES = {
  ver: l => verDocumento(l),
  documentos: l => { buscaInicial = l.nome; location.hash = 'documentos'; },
  contratar: l => abrirContrato(l),
  'ver-contratos': l => { buscaInicial = l.nome; location.hash = 'contratos'; },
  dias: l => formulario('Mudar dias da semana', 'Salvar dias', CADASTROS.contratos.campos.filter(c => c.id === 'dias').map(c => ({ ...c, quando: null, ajuda: esc(l.frequencia) })), l, async v => {
    trocarLinha('contratos', await api('PUT', `/contratos/${l.id}`, v));
    avisar('Dias alterados');
  }),
  renovar(l) {
    const s = dados.servicos.find(x => String(x.id) === l.servico_id), agora = s?.[PRECO[l.forma]];
    const ajuda = agora && agora !== l.valor ? `O serviço custa hoje ${esc(real(agora))}` : 'Igual ao preço atual do serviço';
    formulario('Renovar matrícula', 'Renovar', [{ id: 'valor', rotulo: `Valor ${l.forma.toLowerCase()}`, tipo: 'dinheiro', obrigatorio: true, largo: true, ajuda }], l, async v => {
      trocarLinha('contratos', await api('POST', `/contratos/${l.id}/renovar`, v));
      avisar('Matrícula renovada, com uma nova cobrança');
    });
  },
  cancelar: l => perguntar('Cancelar matrícula?', `<b>${esc(l.nome)}</b>, ${esc(l.servico)}. O que já venceu continua em aberto, e as cobranças que ainda iam vencer são retiradas. Devoluções precisam ser combinadas à parte.`, 'Cancelar matrícula', async () => {
    trocarLinha('contratos', await api('POST', `/contratos/${l.id}/cancelar`));
    $('#confirma').close();
    avisar('Matrícula cancelada');
  }, 'Voltar'),
  receber: l => formulario(`Receber ${esc(real(l.valor))}`, 'Confirmar recebimento', CAMPOS_RECEBER, { pago_em: hoje() }, async v => {
    trocarLinha('financas', await api('POST', `/financas/${l.id}/receber`, v));
    avisar(`Pagamento de ${l.nome} registrado`);
  }),
  desfazer: l => perguntar('Desfazer o recebimento?', `A cobrança de <b>${esc(l.nome)}</b>, ${esc(real(l.valor))}, volta a ficar em aberto.`, 'Desfazer', async () => {
    trocarLinha('financas', await api('POST', `/financas/${l.id}/desfazer`));
    $('#confirma').close();
    avisar('Recebimento desfeito');
  }),
};

/** Pergunta antes de uma ação que não dá para desfazer. "titulo" e "html" já chegam escapados. */
function perguntar(titulo, html, botao, acao, voltar = 'Cancelar') {
  const dlg = $('#confirma');
  dlg.innerHTML = `<h2 id="confirma-titulo">${titulo}</h2><p>${html}</p>
    <div class="rodape"><button type="button" data-fechar autofocus>${voltar}</button><button class="primario" type="button">${botao}</button></div>`;
  dlg.querySelector('.primario').onclick = async ev => {
    ev.target.disabled = true;
    try {
      await acao();
      if (dlg.open) dlg.close();
    } catch (e) {
      if (dlg.open) dlg.close();
      e.status === 401 ? sessaoTerminou(e) : avisar(e.message);
    }
  };
  dlg.showModal();
}

function confirmarExclusao(linha) {
  const d = def(), onde = secao;
  const extra = { profissionais: ' Os pacientes ligados a este cadastro ficam sem fisioterapeuta responsável.', usuarios: ' A pessoa perde o acesso na hora.' }[onde] ?? '';
  perguntar(`Excluir ${d.um}?`, `O cadastro de <b>${esc(linha.nome)}</b> será apagado e não dá para recuperar.${extra}`, 'Excluir', async () => {
    await api('DELETE', `/${onde}/${linha.id}`);
    dados[onde] = dados[onde].filter(l => l.id !== linha.id);
    if (pagina) { pagina = null; location.hash = onde; } else if (secao === onde) desenharSecao();
    $('#confirma').close();
    avisar('Cadastro excluído');
  });
}

function confirmarLiberacao(linha) {
  perguntar('Liberar acesso?', `<b>${esc(linha.nome)}</b> (${esc(linha.email)}) vai poder ver e alterar os dados dos pacientes. Libere só quem trabalha na clínica.`, 'Liberar acesso', async () => {
    const salvo = await api('POST', `/usuarios/${linha.id}/liberar`);
    dados.usuarios = dados.usuarios.map(l => l.id === salvo.id ? salvo : l);
    if (secao === 'usuarios') desenharSecao();
    $('#confirma').close();
    avisar('Acesso liberado');
  });
}

/* Ficha com algo digitado não fecha sem perguntar. */
let fichaInicial = '';
const retrato = (f = $('#ficha form')) => { return f ? JSON.stringify([...new FormData(f)].map(([k, v]) => [k, v instanceof File ? v.name + v.size : v])) : ''; };
function fecharFicha() {
  if (retrato() === fichaInicial) return $('#ficha').close();
  perguntar('Descartar o que você digitou?', 'As alterações desta ficha ainda não foram salvas.', 'Descartar', async () => {
    $('#confirma').close();
    $('#ficha').close();
  }, 'Continuar editando');
}
$('#ficha').addEventListener('cancel', ev => { ev.preventDefault(); fecharFicha(); });
document.addEventListener('click', ev => {
  if (!ev.target.closest('[data-fechar]')) return;
  const dlg = ev.target.closest('dialog');
  dlg.id === 'ficha' ? fecharFicha() : dlg.close();
});
// Não deixa senha nem dados de paciente guardados na página depois de fechar.
$('#ficha').addEventListener('close', () => $('#ficha').replaceChildren());
// O aviso volta para a página antes de um painel fechar ou ser esvaziado.
document.addEventListener('close', () => document.body.append(avisoEl), true);

/* ---------- Minha conta ---------- */
function mostrarQuem() {
  const partes = usuario.nome.trim().split(/\s+/);
  const iniciais = [partes[0], partes.length > 1 ? partes.at(-1) : ''].map(p => [...p][0] ?? '').join('').toUpperCase();
  document.querySelectorAll('.avatar').forEach(e => { e.textContent = iniciais; });
  $('#quem').textContent = usuario.nome;
  $('#painel-email').textContent = usuario.email;
}

const ABAS = { dados: 'Meus dados', plano: 'Plano', seguranca: 'Segurança', conta: 'Conta' };
const alerta = '<p class="alerta" role="alert" hidden></p>';
const senhaDe = (id, rotulo, extra) => campo({ id, rotulo, tipo: 'senha', largo: true, obrigatorio: true, ...extra });

const TELAS = {
  dados: () => `<form novalidate>${alerta}<div class="campos">${CAMPOS_CONTA.map(c => campo(c, usuario[c.id])).join('')}</div>
    <button class="primario">Salvar dados</button></form>`,
  plano: () => `<form novalidate><h3>Seu plano</h3><p class="apoio">Os planos ainda são provisórios e não há cobrança.</p>${alerta}
    ${PLANOS.map(p => `<label class="plano"><input type="radio" name="plano" value="${esc(p.id)}" ${p.id === usuario.plano ? 'checked' : ''}><span><b>${esc(p.nome)}</b><small>${esc(p.texto)}</small></span><em>${esc(p.preco || 'Preço a definir')}</em></label>`).join('')}
    <button class="primario">Salvar plano</button></form>`,
  seguranca: () => `<section><form novalidate><h3>Trocar senha</h3>${alerta}
      ${senhaDe('atual', 'Senha atual', { auto: 'current-password' })}${senhaDe('nova', 'Senha nova', { medir: true })}
      <button class="primario">Trocar senha</button></form></section>
    <section><h3>Outros aparelhos</h3><p class="apoio">Encerra sua conta em todos os lugares, menos neste.</p>
      <button type="button" class="contorno" id="sair-outros">Sair dos outros aparelhos</button></section>`,
  conta: () => `<section><h3>Informações</h3><dl><dt>E-mail</dt><dd>${esc(usuario.email)}</dd><dt>Permissão</dt><dd>${usuario.admin ? 'Administração' : 'Equipe'}</dd>
      ${usuario.criado_em ? `<dt>Conta criada em</dt><dd>${new Date(usuario.criado_em).toLocaleDateString('pt-BR')}</dd>` : ''}</dl></section>
    <section><h3>Aparência</h3><p class="apoio">Vale para este navegador.</p><fieldset class="opcoes" aria-label="Aparência">
      ${[['claro', 'Claro'], ['escuro', 'Noturno'], ['auto', 'Igual ao aparelho']].map(([k, t]) => `<label><input type="radio" name="tema" value="${k}" ${k === Tema.escolha ? 'checked' : ''}>${t}</label>`).join('')}</fieldset></section>
    <section><form novalidate><h3>Excluir conta</h3><p class="apoio">Você perde o acesso e não dá para recuperar. Os pacientes e fisioterapeutas cadastrados continuam no sistema.</p>${alerta}
      ${senhaDe('senha', 'Digite sua senha para confirmar', { auto: 'current-password' })}
      <button class="primario">Excluir minha conta</button></form></section>`,
};
const ENVIOS = {
  async dados(d) {
    usuario = await api('PUT', '/conta', d);
    mostrarQuem();
    abrirAba('dados');
    if (secao === 'usuarios') navegar();
    avisar('Dados salvos');
  },
  async plano(d) { usuario = await api('PUT', '/conta/plano', d); avisar('Plano salvo'); },
  async seguranca(d) { await api('PUT', '/senha', d); abrirAba('seguranca'); avisar('Senha trocada'); },
  async conta(d) { await api('DELETE', '/conta', d); mostrarLogin(); avisar('Conta excluída'); },
};

function abrirAba(aba) {
  $('.abas').innerHTML = Object.entries(ABAS).map(([k, t]) =>
    `<button type="button" role="tab" id="aba-${k}" data-aba="${k}" aria-controls="painel-corpo" aria-selected="${k === aba}" tabindex="${k === aba ? 0 : -1}">${t}</button>`).join('');
  const corpo = $('#painel-corpo');
  corpo.setAttribute('aria-labelledby', `aba-${aba}`);
  corpo.innerHTML = TELAS[aba]();
  corpo.scrollTop = 0;
  aoEnviar(corpo.querySelector('form'), ENVIOS[aba]);
}
$('.abas').addEventListener('click', ev => {
  const b = ev.target.closest('[data-aba]');
  if (b) { abrirAba(b.dataset.aba); $(`#aba-${b.dataset.aba}`).focus(); }
});
$('.abas').addEventListener('keydown', ev => {
  const passo = { ArrowRight: 1, ArrowLeft: -1 }[ev.key], ks = Object.keys(ABAS);
  if (!passo) return;
  ev.preventDefault();
  const k = ks[(ks.indexOf(ev.target.dataset.aba) + passo + ks.length) % ks.length];
  abrirAba(k);
  $(`#aba-${k}`).focus();
});
$('#painel').addEventListener('click', async ev => {
  if (ev.target === $('#painel')) return $('#painel').close(); // clique fora
  if (ev.target.id !== 'sair-outros') return;
  ev.target.disabled = true;
  try { await api('POST', '/conta/sair-dos-outros'); avisar('Os outros aparelhos foram desconectados'); }
  catch (e) { e.status === 401 ? sessaoTerminou(e) : avisar(e.message); }
  ev.target.disabled = false;
});
$('#painel').addEventListener('close', () => $('#painel-corpo').replaceChildren());
$('#minha-conta').onclick = () => { abrirAba('dados'); $('#painel').showModal(); $('#aba-dados').focus(); };

/* ---------- Saída por inatividade ---------- */
const vigia = criarVigia({
  limite: SESSAO.limite * 60_000, aviso: SESSAO.aviso * 60_000,
  aoAvisar: () => $('#inativo').showModal(),
  aoEncerrar: async () => {
    mostrarLogin(false, 'Sua sessão foi encerrada por falta de uso. Entre de novo');
    try { await api('POST', '/sair'); } catch { /* sem rede: o servidor também expira a sessão */ }
  },
});
for (const t of ['pointerdown', 'keydown', 'wheel']) addEventListener(t, () => vigia.tocar(), { passive: true, capture: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden) vigia.verificar(); });
setInterval(() => vigia.verificar(), 5000);
$('#continuar').onclick = () => $('#inativo').close();
$('#inativo').addEventListener('close', () => { vigia.verificar(); vigia.continuar(); });

/* ---------- Início ---------- */
try {
  const e = await api('GET', '/estado');
  if (e.usuario) await abrirSistema(e.usuario); else mostrarLogin(location.hash === '#cadastro');
} catch (e) {
  mostrarLogin(false, e.message);
}
