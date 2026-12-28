// A tela da agenda: listas à esquerda, calendário à direita, e tudo o que se faz arrastando.
// As contas ficam em agenda.js. Aqui só se desenha e se escuta o mouse, o toque e o teclado.
import { VISTAS, PASSO, DURACAO, ULTIMO, andar, clonar, conflitos, diasEntre, encaixar, horario, ladoALado, minutos, periodo } from './agenda.js';
import { hoje, somarMeses } from './financas.js';
import { simples } from './lista.js';

const HORA = { menor: 40, maior: 136, passo: 16 }; // altura de uma hora, em pixels
const LISTA = { menor: 180, maior: 520, passo: 24 }; // largura das listas, em pixels
const ABAS = { servicos: 'Sessões', alunos: 'Alunos' };
const NOVA_NO_MES = 8 * 60; // no mês e no ano não há horas: a sessão nova começa às 8h
const data = dia => new Date(`${dia}T12:00:00`);
const escrever = (dia, o) => data(dia).toLocaleDateString('pt-BR', o);

/** "abrirFicha(sessao)" edita (com id) ou cria (sem id). As demais funções vêm de app.js. */
export function criarAgenda({ esc, api, dados, avisar, perguntar, abrirFicha, aoFalhar }) {
  let raiz, vista = innerWidth <= 820 ? 'dia' : 'semana', dia = hoje(), sessoes = [], busca = '', aba = 'servicos', pedido = 0;
  let altura = 72, largura = 270, rolou = false, arrasto = null, menu = null;

  const $ = s => raiz.querySelector(s);
  const achar = id => sessoes.find(s => s.id === +id);
  const nomeDe = (lista, id) => dados[lista].find(x => String(x.id) === String(id))?.nome ?? '';
  const alunosDe = s => (s.pacientes ? s.pacientes.split(',') : []).map(id => nomeDe('pacientes', id)).filter(Boolean);
  const tituloDe = s => s.nome || nomeDe('servicos', s.servico_id) || alunosDe(s).join(', ') || 'Sessão';
  const cor = id => { const i = dados.servicos.map(x => x.id).sort((a, b) => a - b).indexOf(+id); return i < 0 ? 'c0' : `c${i % 5 + 1}`; };

  /* ---------- Desenho ---------- */
  async function abrir(onde) {
    raiz = onde;
    rolou = false;
    raiz.innerHTML = `<div class="agenda">
      <div class="ag-topo"><h1>Agenda</h1>
        <div class="ag-andar"><button type="button" class="contorno" data-ag="hoje">Hoje</button><button type="button" class="contorno seta" data-ag="antes" aria-label="Anterior">‹</button><button type="button" class="contorno seta" data-ag="depois" aria-label="Próximo">›</button></div>
        <h2 class="ag-titulo" aria-live="polite"></h2>
        <select class="ag-vista" aria-label="Ver por">${Object.entries(VISTAS).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select>
        <div class="ag-zoom" role="group" aria-label="Tamanho da agenda"><button type="button" class="contorno seta" data-ag="menor" aria-label="Diminuir a agenda">−</button><button type="button" class="contorno seta" data-ag="maior" aria-label="Aumentar a agenda">+</button></div>
        <button type="button" class="primario" data-ag="nova">Nova sessão</button></div>
      <div class="ag-corpo">
        <aside class="ag-listas" aria-label="Arraste para a agenda">
          <div class="ag-abas" role="tablist" aria-label="O que arrastar">${Object.entries(ABAS).map(([k, t]) => `<button type="button" role="tab" id="ag-aba-${k}" data-aba-lista="${k}" aria-controls="ag-lista-${k}">${t}</button>`).join('')}</div>
          <div class="ag-servicos" id="ag-lista-servicos" role="tabpanel" aria-labelledby="ag-aba-servicos"></div>
          <div id="ag-lista-alunos" role="tabpanel" aria-labelledby="ag-aba-alunos"><input type="search" class="ag-busca" aria-label="Buscar aluno" placeholder="Buscar aluno"><div class="ag-alunos"></div></div>
        </aside>
        <div class="ag-divisor" role="separator" tabindex="0" aria-orientation="vertical" aria-label="Largura das listas" aria-valuemin="${LISTA.menor}" aria-valuemax="${LISTA.maior}"></div>
        <div class="ag-quadro"></div>
      </div>
      <p class="dica">Arraste uma sessão ou um aluno para um horário. Solte o aluno em cima de uma sessão para incluí-lo. Dois cliques abrem, e o botão direito clona ou exclui.</p></div>`;
    $('.ag-busca').value = busca;
    $('.ag-busca').oninput = ev => { busca = ev.target.value; desenharAlunos(); };
    ligar($('.agenda'));
    medirLista(largura);
    abrirAba(aba);
    desenharListas();
    await carregar();
  }
  function abrirAba(qual) {
    aba = qual;
    for (const k in ABAS) {
      const b = $(`#ag-aba-${k}`);
      b.setAttribute('aria-selected', k === aba);
      b.tabIndex = k === aba ? 0 : -1;
      $(`#ag-lista-${k}`).hidden = k !== aba;
    }
  }
  function desenharListas() {
    const ativos = dados.servicos.filter(s => s.situacao !== 'Inativo').sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    $('.ag-servicos').innerHTML = ativos.map(s => `<div class="ag-item ${cor(s.id)}" data-arrasta="servico" data-id="${+s.id}">${esc(s.nome)}<small>${esc(s.modalidade)}</small></div>`).join('') || '<p class="dica">Cadastre serviços para vê-los aqui.</p>';
    desenharAlunos();
  }
  function desenharAlunos() {
    const termos = simples(busca).split(/\s+/).filter(Boolean);
    const achados = dados.pacientes.filter(p => p.situacao !== 'Alta' && termos.every(t => simples(p.nome).includes(t))).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    $('.ag-alunos').innerHTML = achados.map(p => `<div class="ag-item" data-arrasta="aluno" data-id="${+p.id}">${esc(p.nome)}</div>`).join('') || '<p class="dica">Nenhum aluno encontrado.</p>';
  }
  async function carregar() {
    const este = ++pedido, onde = raiz;
    fecharMenu();
    desenhar(); // o calendário aparece na hora; as sessões chegam em seguida
    try {
      const novas = await api('GET', `/agenda/${periodo(vista, dia).join('/')}`);
      if (este !== pedido || onde !== raiz || !$('.agenda')) return;
      sessoes = novas;
      desenhar();
    } catch (e) { if (este === pedido) aoFalhar(e); }
  }
  function titulo() {
    if (vista === 'ano') return dia.slice(0, 4);
    if (vista === 'dia') return escrever(dia, { weekday: innerWidth <= 820 ? 'short' : 'long', day: 'numeric', month: 'long', year: 'numeric' });
    if (vista === 'mes') return escrever(dia, { month: 'long', year: 'numeric' });
    const [de, ate] = periodo('semana', dia);
    return `${escrever(de, { day: 'numeric', month: 'short' })} a ${escrever(ate, { day: 'numeric', month: 'short', year: 'numeric' })}`;
  }
  function desenhar() {
    cancelar();
    const quadro = $('.ag-quadro'), antes = quadro.querySelector('.ag-rolagem'), topo = antes?.scrollTop, foco = document.activeElement?.dataset?.sessao;
    $('.ag-titulo').textContent = titulo();
    $('.ag-vista').value = vista;
    $('.ag-zoom').hidden = !['dia', 'semana'].includes(vista);
    if (vista === 'mes') desenharMes(quadro); else if (vista === 'ano') desenharAno(quadro); else desenharHoras(quadro);
    const r = $('.ag-rolagem');
    if (r) { r.scrollTop = rolou && topo !== undefined ? topo : 7 * altura - 12; rolou = true; } else rolou = false;
    if (foco) $(`[data-sessao="${+foco}"]`)?.focus({ preventScroll: true });
  }
  const cartao = (s, classe = '') => {
    const alunos = alunosDe(s), t = tituloDe(s), junto = alunos.join(', ');
    return `<div class="ag-sessao ${cor(s.servico_id)} ${classe}" tabindex="0" role="button" data-arrasta="mover" data-sessao="${+s.id}" aria-label="${esc(`${t}, ${s.inicio} às ${s.fim}${junto && junto !== t ? `, ${junto}` : ''}`)}">${classe ? `<span><b>${s.inicio}</b> ${esc(t)}</span>` : `<i data-arrasta="inicio"></i><b>${esc(t)}</b><span class="ag-hora">${s.inicio} – ${s.fim}</span>${junto && junto !== t ? `<span class="ag-nomes">${esc(junto)}</span>` : ''}<i data-arrasta="fim"></i>`}</div>`;
  };
  const doDia = d => sessoes.filter(s => s.dia === d);

  function desenharHoras(quadro) {
    const dias = diasEntre(...periodo(vista, dia));
    quadro.innerHTML = `<div class="ag-rolagem"><div class="ag-grade" data-dias="${dias.length}">
      <div class="ag-canto"></div>${dias.map(d => `<button type="button" class="ag-cabeca ${d === hoje() ? 'hoje' : ''}" data-ir="${d}" aria-label="Abrir ${escrever(d, { weekday: 'long', day: 'numeric', month: 'long' })}">${escrever(d, { weekday: 'short' }).replace('.', '')} <b>${+d.slice(8)}</b></button>`).join('')}
      <div class="ag-horas">${Array.from({ length: 24 }, (_, h) => `<span>${h ? `${h}h` : ''}</span>`).join('')}</div>
      ${dias.map(d => `<div class="ag-dia ${d === hoje() ? 'hoje' : ''}" data-dia="${d}">${doDia(d).map(s => cartao(s)).join('')}</div>`).join('')}</div></div>`;
    $('.ag-grade').style.setProperty('--h', `${altura}px`);
    for (const d of dias) {
      const lugares = ladoALado(doDia(d));
      for (const s of doDia(d)) {
        const e = $(`[data-sessao="${s.id}"]`), l = lugares.get(s.id);
        por(e, minutos(s.inicio), minutos(s.fim));
        e.style.left = `${l.coluna / l.de * 100}%`;
        e.style.width = `calc(${100 / l.de}% - 4px)`;
      }
    }
    const agora = new Date(), coluna = $(`.ag-dia[data-dia="${hoje()}"]`);
    if (coluna) { const linha = document.createElement('div'); linha.className = 'ag-agora'; linha.style.top = `${(agora.getHours() * 60 + agora.getMinutes()) / 60 * altura}px`; coluna.append(linha); }
  }
  function por(e, de, ate) {
    e.style.top = `${de / 60 * altura}px`;
    e.style.height = `${Math.max((ate - de) / 60 * altura - 2, 12)}px`;
    e.classList.toggle('curta', (ate - de) / 60 * altura < 40);
  }
  function desenharMes(quadro) {
    const dias = diasEntre(...periodo('mes', dia)), CABEM = 4;
    quadro.innerHTML = `<div class="ag-mes">${dias.slice(0, 7).map(d => `<span class="ag-semana">${escrever(d, { weekday: 'short' }).replace('.', '')}</span>`).join('')}
      ${dias.map(d => { const l = doDia(d); return `<div class="ag-celula ${d.slice(0, 7) === dia.slice(0, 7) ? '' : 'fora'} ${d === hoje() ? 'hoje' : ''}" data-dia="${d}"><button type="button" class="ag-numero" data-ir="${d}" aria-label="Abrir ${escrever(d, { day: 'numeric', month: 'long' })}">${+d.slice(8)}</button>${l.slice(0, l.length > CABEM ? CABEM - 1 : CABEM).map(s => cartao(s, 'linha')).join('')}${l.length > CABEM ? `<button type="button" class="ag-mais" data-ir="${d}">mais ${l.length - CABEM + 1}</button>` : ''}</div>`; }).join('')}</div>`;
  }
  function desenharAno(quadro) {
    const quantas = new Map();
    for (const s of sessoes) quantas.set(s.dia, (quantas.get(s.dia) ?? 0) + 1);
    quadro.innerHTML = `<div class="ag-ano">${Array.from({ length: 12 }, (_, i) => {
      const m = somarMeses(`${dia.slice(0, 4)}-01-01`, i);
      return `<section><button type="button" class="ag-nome-mes" data-ir="${m}" data-para="mes">${escrever(m, { month: 'long' })}</button><div>${diasEntre(...periodo('mes', m)).map(d => {
        if (d.slice(0, 7) !== m.slice(0, 7)) return '<span></span>';
        const n = quantas.get(d) ?? 0, texto = `${escrever(d, { day: 'numeric', month: 'long' })}, ${n} ${n === 1 ? 'sessão' : 'sessões'}`;
        return `<button type="button" data-dia="${d}" data-ir="${d}" class="${n ? `tem n${Math.min(3, Math.ceil(n / 3))}` : ''} ${d === hoje() ? 'hoje' : ''}" title="${texto}" aria-label="${texto}">${+d.slice(8)}</button>`;
      }).join('')}</div></section>`;
    }).join('')}</div>`;
  }

  /* ---------- Gravar ---------- */
  /** Mostra a mudança na hora, grava e, se o servidor recusar, volta como estava. */
  async function gravar(depois, pedir, mensagem) {
    const onde = raiz, antes = sessoes, marcados = depois && conflitos(depois, sessoes);
    if (depois?.id) { sessoes = sessoes.map(s => s.id === depois.id ? depois : s); desenhar(); }
    try {
      const salva = await pedir();
      if (onde !== raiz || !$('.agenda')) return;
      receber(salva);
      const ocupados = (marcados ?? []).map(id => nomeDe('pacientes', id));
      avisar(ocupados.length ? `${mensagem}. Atenção: ${ocupados.join(', ')} já tem outra sessão neste horário` : mensagem);
      return salva;
    } catch (e) {
      if (onde !== raiz || !$('.agenda')) return;
      sessoes = antes;
      desenhar();
      aoFalhar(e);
    }
  }
  /** Coloca na tela uma sessão que acabou de ser gravada. */
  function receber(salva) {
    const [de, ate] = periodo(vista, dia);
    sessoes = [...sessoes.filter(s => s.id !== salva.id), ...(salva.dia >= de && salva.dia <= ate ? [salva] : [])].sort((a, b) => (a.dia + a.inicio).localeCompare(b.dia + b.inicio) || a.id - b.id);
    if ($('.agenda')) desenhar();
  }
  const criar = (s, mensagem) => gravar(s, () => api('POST', '/agenda', s), mensagem);
  const mover = (s, novo) => { if (s.dia !== novo.dia || s.inicio !== novo.inicio || s.fim !== novo.fim) gravar({ ...s, ...novo }, () => api('PUT', `/agenda/${s.id}/horario`, novo), `${tituloDe(s)}: ${escrever(novo.dia, { day: 'numeric', month: 'short' })}, ${novo.inicio} às ${novo.fim}`); };
  function incluir(s, paciente) {
    const ids = s.pacientes ? s.pacientes.split(',') : [], nome = nomeDe('pacientes', paciente);
    if (ids.includes(String(paciente))) return avisar(`${nome} já está nesta sessão`);
    return gravar({ ...s, pacientes: [...ids, String(paciente)].join(',') }, () => api('POST', `/agenda/${s.id}/alunos`, { paciente_id: paciente }), `${nome} entrou na sessão das ${s.inicio}`);
  }
  const clonarSessao = s => criar(clonar(s), 'Sessão clonada');
  function excluir(s) {
    perguntar('Excluir sessão?', `<b>${esc(tituloDe(s))}</b>, ${esc(escrever(s.dia, { day: 'numeric', month: 'long' }))}, ${s.inicio} às ${s.fim}. Os alunos continuam cadastrados.`, 'Excluir', async () => {
      await api('DELETE', `/agenda/${s.id}`);
      sessoes = sessoes.filter(x => x.id !== s.id);
      if ($('.agenda')) desenhar();
      avisar('Sessão excluída');
    });
  }
  const vazia = (d, comeco) => ({ dia: d, inicio: horario(comeco), fim: horario(comeco + DURACAO), nome: '', observacoes: '', servico_id: '', profissional_id: '', pacientes: '' });

  /* ---------- Menu do botão direito ---------- */
  function fecharMenu() { menu?.remove(); menu = null; }
  function abrirMenu(s, x, y) {
    fecharMenu();
    menu = document.createElement('div');
    menu.className = 'ag-menu';
    menu.setAttribute('role', 'menu');
    menu.innerHTML = [['editar', 'Editar'], ['clonar', 'Clonar'], ['excluir', 'Excluir']].map(([k, t]) => `<button type="button" role="menuitem" data-menu="${k}">${t}</button>`).join('');
    $('.agenda').append(menu);
    menu.style.left = `${Math.max(8, Math.min(x, innerWidth - menu.offsetWidth - 8))}px`;
    menu.style.top = `${Math.max(8, Math.min(y, innerHeight - menu.offsetHeight - 8))}px`;
    menu.onclick = ev => {
      const k = ev.target.closest('[data-menu]')?.dataset.menu;
      if (!k) return;
      fecharMenu();
      ({ editar: abrirFicha, clonar: clonarSessao, excluir })[k](s);
    };
    menu.onkeydown = ev => {
      const bs = [...menu.children], i = bs.indexOf(document.activeElement), passo = { ArrowDown: 1, ArrowUp: -1 }[ev.key];
      if (passo) { ev.preventDefault(); bs[(i + passo + bs.length) % bs.length].focus(); }
      if (ev.key === 'Tab' || ev.key === 'Escape') { ev.preventDefault(); fecharMenu(); $(`[data-sessao="${s.id}"]`)?.focus(); }
    };
    menu.firstChild.focus();
  }

  /* ---------- Arrastar ---------- */
  function medirLista(px) {
    largura = Math.round(Math.max(LISTA.menor, Math.min(px, LISTA.maior)));
    $('.ag-corpo').style.setProperty('--lista', `${largura}px`);
    $('.ag-divisor').setAttribute('aria-valuenow', largura);
  }
  function zoom(n) {
    const r = $('.ag-rolagem'), meio = r && (r.scrollTop + r.clientHeight / 2) / altura;
    altura = Math.max(HORA.menor, Math.min(altura + n * HORA.passo, HORA.maior));
    desenhar();
    if (r) $('.ag-rolagem').scrollTop = meio * altura - r.clientHeight / 2;
  }
  function comecar() {
    const a = arrasto;
    a.ativo = true;
    fecharMenu();
    $('.agenda').classList.add('arrastando');
    if (a.tipo === 'inicio' || a.tipo === 'fim') $('.agenda').classList.add('esticando');
    a.el?.classList.add('pegado');
    if (a.tipo !== 'inicio' && a.tipo !== 'fim') {
      a.fantasma = Object.assign(document.createElement('div'), { className: 'ag-fantasma', textContent: a.nome });
      $('.agenda').append(a.fantasma);
    }
    // Perto da borda, a agenda rola sozinha.
    a.rolar = setInterval(() => {
      const r = $('.ag-rolagem')?.getBoundingClientRect();
      if (!r || a.x < r.left || a.x > r.right) return;
      const n = a.y < r.top + 70 ? -10 : a.y > r.bottom - 30 ? 10 : 0;
      if (n) { $('.ag-rolagem').scrollTop += n; seguir(); }
    }, 30);
  }
  /** Mostra onde a sessão vai cair e guarda esse lugar em "alvo". */
  function seguir() {
    const a = arrasto;
    a.fantasma?.style.setProperty('translate', `${a.x + 14}px ${a.y + 10}px`);
    raiz.querySelectorAll('.ag-alvo').forEach(e => e.classList.remove('ag-alvo'));
    a.alvo = null;
    const sob = document.elementFromPoint(a.x, a.y);
    if (a.tipo === 'aluno') {
      const s = sob?.closest?.('.ag-sessao');
      if (s) { s.classList.add('ag-alvo'); a.previa?.remove(); a.alvo = { sessao: +s.dataset.sessao }; return; }
    }
    const estica = a.tipo === 'inicio' || a.tipo === 'fim';
    const onde = estica ? $(`.ag-dia[data-dia="${a.sessao.dia}"]`) : sob?.closest?.('[data-dia]');
    if (!onde || !raiz.contains(onde)) return a.previa?.remove();
    const d = onde.dataset.dia, dura = a.sessao ? minutos(a.sessao.fim) - minutos(a.sessao.inicio) : DURACAO;
    if (!onde.classList.contains('ag-dia')) {
      onde.classList.add('ag-alvo');
      const comeco = a.sessao ? minutos(a.sessao.inicio) : NOVA_NO_MES;
      a.alvo = { dia: d, inicio: horario(comeco), fim: horario(comeco + dura) };
      return;
    }
    const m = (a.y - onde.getBoundingClientRect().top) / altura * 60;
    let de, ate;
    if (a.tipo === 'fim') { de = minutos(a.sessao.inicio); ate = Math.min(ULTIMO, Math.max(de + PASSO, Math.round(m / PASSO) * PASSO)); }
    else if (a.tipo === 'inicio') { ate = minutos(a.sessao.fim); de = Math.max(0, Math.min(ate - PASSO, Math.round(m / PASSO) * PASSO)); }
    else { de = encaixar(m - (a.pega ?? 0), dura); ate = de + dura; }
    a.alvo = { dia: d, inicio: horario(de), fim: horario(ate) };
    a.previa ??= Object.assign(document.createElement('div'), { className: 'ag-previa' });
    a.previa.textContent = `${a.alvo.inicio} – ${a.alvo.fim}`;
    por(a.previa, de, ate);
    if (a.previa.parentNode !== onde) onde.append(a.previa);
  }
  function cancelar() {
    if (!arrasto) return;
    const a = arrasto;
    arrasto = null;
    clearTimeout(a.espera);
    clearInterval(a.rolar);
    a.fantasma?.remove();
    a.previa?.remove();
    a.el?.classList.remove('pegado');
    raiz.querySelectorAll('.ag-alvo').forEach(e => e.classList.remove('ag-alvo'));
    $('.agenda')?.classList.remove('arrastando', 'esticando');
  }
  function soltar() {
    const { tipo, sessao, id, alvo } = arrasto;
    cancelar();
    if (!alvo) return;
    if (alvo.sessao) return incluir(achar(alvo.sessao), id);
    if (sessao) return mover(sessao, alvo);
    const nova = { ...vazia(alvo.dia, 0), ...alvo, ...(tipo === 'aluno' ? { pacientes: String(id) } : { servico_id: String(id) }) };
    criar(nova, `Sessão criada em ${escrever(alvo.dia, { day: 'numeric', month: 'short' })}, ${alvo.inicio} às ${alvo.fim}`);
  }

  function ligar(e) {
    e.addEventListener('pointerdown', ev => {
      if (menu && !ev.target.closest('.ag-menu')) fecharMenu();
      if (ev.button !== 0 || arrasto) return;
      if (ev.target.closest('.ag-divisor')) {
        const x = ev.clientX, antes = largura, div = $('.ag-divisor');
        div.setPointerCapture(ev.pointerId);
        div.onpointermove = m => medirLista(antes + m.clientX - x);
        div.onpointerup = div.onpointercancel = () => { div.onpointermove = null; };
        return;
      }
      const pega = ev.target.closest('[data-arrasta]');
      if (!pega) return;
      const cartaoEl = pega.closest('.ag-sessao'), sessao = cartaoEl && achar(cartaoEl.dataset.sessao);
      const naGrade = cartaoEl?.closest('.ag-dia');
      arrasto = { tipo: pega.dataset.arrasta, id: +pega.dataset.id, sessao, el: cartaoEl ?? pega, ponteiro: ev.pointerId, toque: ev.pointerType === 'touch', x: ev.clientX, y: ev.clientY, x0: ev.clientX, y0: ev.clientY,
        nome: sessao ? tituloDe(sessao) : pega.firstChild.textContent, pega: naGrade ? (ev.clientY - cartaoEl.getBoundingClientRect().top) / altura * 60 : 0 };
      // No toque, segurar pega o item. Passar o dedo continua rolando a tela.
      if (arrasto.toque) arrasto.espera = setTimeout(() => { if (arrasto) { comecar(); seguir(); } }, 300);
    });
    e.addEventListener('touchmove', ev => { if (arrasto?.ativo) ev.preventDefault(); }, { passive: false });
    e.addEventListener('contextmenu', ev => {
      const s = ev.target.closest('.ag-sessao');
      if (!s) return;
      ev.preventDefault();
      if (arrasto?.toque) return; // no toque, segurar é arrastar
      cancelar();
      const r = s.getBoundingClientRect(), teclado = !ev.clientX && !ev.clientY;
      abrirMenu(achar(s.dataset.sessao), teclado ? r.left + 12 : ev.clientX, teclado ? r.top + 12 : ev.clientY);
    });
    e.addEventListener('dblclick', ev => {
      const s = ev.target.closest('.ag-sessao'), coluna = ev.target.closest('.ag-dia, .ag-celula');
      if (s) return abrirFicha(achar(s.dataset.sessao));
      if (!coluna || ev.target.closest('button')) return;
      const m = coluna.classList.contains('ag-dia') ? Math.floor((ev.clientY - coluna.getBoundingClientRect().top) / altura * 2) * 30 : NOVA_NO_MES;
      abrirFicha(vazia(coluna.dataset.dia, encaixar(m, DURACAO)));
    });
    $('.ag-vista').addEventListener('change', ev => { vista = ev.target.value; rolou = false; carregar(); });
    e.addEventListener('keydown', ev => {
      if (ev.target.closest('.ag-abas')) {
        if (!['ArrowLeft', 'ArrowRight'].includes(ev.key)) return;
        ev.preventDefault();
        abrirAba(aba === 'alunos' ? 'servicos' : 'alunos');
        return $(`#ag-aba-${aba}`).focus();
      }
      if (ev.target.closest('.ag-divisor')) {
        const n = { ArrowLeft: -1, ArrowRight: 1 }[ev.key];
        if (n) { ev.preventDefault(); medirLista(largura + n * LISTA.passo); }
        return;
      }
      const c = ev.target.closest('.ag-sessao'), s = c && achar(c.dataset.sessao);
      if (!s) return;
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); abrirFicha(s); }
      if (ev.key === 'Delete') { ev.preventDefault(); excluir(s); }
    });
    e.addEventListener('click', ev => {
      const lista = ev.target.closest('[data-aba-lista]'), ir = ev.target.closest('[data-ir]'), b = ev.target.closest('[data-ag]');
      const s = ev.target.closest('.ag-sessao');
      if (s && ev.pointerType === 'touch') return abrirFicha(achar(s.dataset.sessao)); // no toque não há botão direito: a ficha tem tudo
      if (lista) return abrirAba(lista.dataset.abaLista);
      if (ir) { dia = ir.dataset.ir; vista = ir.dataset.para ?? 'dia'; rolou = false; return carregar(); }
      if (!b) return;
      const k = b.dataset.ag;
      if (k === 'menor' || k === 'maior') return zoom(k === 'maior' ? 1 : -1);
      if (k === 'nova') return abrirFicha(vazia(vista === 'dia' ? dia : hoje(), NOVA_NO_MES));
      dia = k === 'hoje' ? hoje() : andar(vista, dia, k === 'depois' ? 1 : -1);
      carregar();
    });
  }
  // Estes valem na janela inteira: o ponteiro pode ser solto fora da agenda.
  addEventListener('pointermove', ev => {
    const a = arrasto;
    if (!a || ev.pointerId !== a.ponteiro) return;
    a.x = ev.clientX; a.y = ev.clientY;
    if (!a.ativo) {
      if (Math.hypot(a.x - a.x0, a.y - a.y0) < (a.toque ? 10 : 5)) return;
      if (a.toque) return cancelar();
      comecar();
    }
    seguir();
  });
  addEventListener('pointerup', ev => { if (arrasto && ev.pointerId === arrasto.ponteiro) arrasto.ativo ? soltar() : cancelar(); });
  addEventListener('pointercancel', cancelar);
  addEventListener('keydown', ev => { if (ev.key === 'Escape') { cancelar(); fecharMenu(); } });

  return {
    abrir, receber, clonar: clonarSessao, excluir,
    /** Ao sair do sistema, nada da agenda fica na memória. */
    limpar() { cancelar(); fecharMenu(); pedido++; sessoes = []; busca = ''; dia = hoje(); },
  };
}
