// Regras da agenda. Só contas, sem tela: servidor e página usam o mesmo arquivo.
// Dias são textos AAAA-MM-DD e horários são HH:MM, sempre no horário da clínica.
import { validarCampos } from './cadastros.js';
import { somarDias, somarMeses } from './financas.js';

export const PASSO = 15;    // minutos: de quanto em quanto a sessão anda ao arrastar
export const DURACAO = 60;  // minutos de uma sessão nova
export const MAX_ALUNOS = 30;
export const ULTIMO = 24 * 60 - 1; // a sessão termina no mesmo dia, até 23:59
export const VISTAS = { dia: 'Dia', semana: 'Semana', mes: 'Mês', ano: 'Ano' };

export const CAMPOS_SESSAO = [
  { id: 'nome', rotulo: 'Título', tipo: 'texto', largo: true, ajuda: 'Se ficar vazio, aparece o serviço ou o nome do aluno' },
  { id: 'dia', rotulo: 'Dia', tipo: 'dia', obrigatorio: true, largo: true },
  { id: 'inicio', rotulo: 'Começa às', tipo: 'hora', obrigatorio: true },
  { id: 'fim', rotulo: 'Termina às', tipo: 'hora', obrigatorio: true },
  { id: 'servico_id', rotulo: 'Serviço', tipo: 'ref', de: 'servicos' },
  { id: 'profissional_id', rotulo: 'Fisioterapeuta', tipo: 'ref', de: 'profissionais' },
  { id: 'pacientes', rotulo: 'Alunos', tipo: 'refs', de: 'pacientes', largo: true },
  { id: 'observacoes', rotulo: 'Observações', tipo: 'area', largo: true },
];
const HORARIO = CAMPOS_SESSAO.filter(c => ['dia', 'inicio', 'fim'].includes(c.id));

export const minutos = h => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
export const horario = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** Confere a sessão inteira ou só o horário dela. Devolve { valores, erros }. */
export function validarSessao(dados, soHorario = false) {
  const r = validarCampos(soHorario ? HORARIO : CAMPOS_SESSAO, dados), { valores: v, erros } = r;
  if (!erros.inicio && !erros.fim && minutos(v.fim) - minutos(v.inicio) < PASSO) erros.fim = `Termine pelo menos ${PASSO} minutos depois do começo`;
  if (v.pacientes && v.pacientes.split(',').length > MAX_ALUNOS) erros.pacientes = `Escolha no máximo ${MAX_ALUNOS} alunos`;
  return r;
}

/** Encaixa um começo no passo da agenda, sem deixar a sessão passar do fim do dia. */
export function encaixar(comeco, duracao) {
  const m = Math.round(comeco / PASSO) * PASSO;
  const maximo = Math.floor((ULTIMO - duracao) / PASSO) * PASSO;
  return Math.max(0, Math.min(m, maximo));
}

const diaDaSemana = dia => new Date(`${dia}T00:00:00Z`).getUTCDay();
export const comecoDaSemana = dia => somarDias(dia, -diaDaSemana(dia)); // domingo, como no calendário brasileiro
/** Primeiro e último dia que aparecem em cada vista. O mês mostra semanas inteiras. */
export function periodo(vista, dia) {
  if (vista === 'dia') return [dia, dia];
  if (vista === 'semana') { const de = comecoDaSemana(dia); return [de, somarDias(de, 6)]; }
  if (vista === 'ano') return [`${dia.slice(0, 4)}-01-01`, `${dia.slice(0, 4)}-12-31`];
  return diasDoMes(dia);
}
function diasDoMes(dia) {
  const primeiro = `${dia.slice(0, 7)}-01`, ultimo = somarDias(somarMeses(primeiro, 1), -1);
  return [comecoDaSemana(primeiro), somarDias(comecoDaSemana(ultimo), 6)];
}
export function diasEntre(de, ate) {
  const dias = [];
  for (let d = de; d <= ate; d = somarDias(d, 1)) dias.push(d);
  return dias;
}
export function andar(vista, dia, n) {
  if (vista === 'dia') return somarDias(dia, n);
  if (vista === 'semana') return somarDias(dia, 7 * n);
  return somarMeses(dia, vista === 'mes' ? n : 12 * n);
}

/** Sessões no mesmo horário ficam lado a lado: devolve a coluna de cada uma e quantas dividem o espaço. */
export function ladoALado(sessoes) {
  const lugares = new Map();
  let grupo = [], fimGrupo = '';
  const fechar = () => {
    const colunas = [];
    for (const s of grupo) {
      let c = colunas.findIndex(fim => fim <= s.inicio);
      if (c < 0) c = colunas.length;
      colunas[c] = s.fim;
      lugares.set(s.id, { coluna: c });
    }
    for (const s of grupo) lugares.get(s.id).de = colunas.length;
    grupo = []; fimGrupo = '';
  };
  for (const s of [...sessoes].sort((a, b) => a.inicio.localeCompare(b.inicio) || b.fim.localeCompare(a.fim) || a.id - b.id)) {
    if (grupo.length && s.inicio >= fimGrupo) fechar();
    grupo.push(s);
    if (s.fim > fimGrupo) fimGrupo = s.fim;
  }
  fechar();
  return lugares;
}

/** O clone começa quando a original termina. Se não couber no dia, fica no mesmo horário, ao lado dela. */
export function clonar({ id, ...s }) {
  const dura = minutos(s.fim) - minutos(s.inicio), comeco = minutos(s.fim);
  return comeco + dura > ULTIMO ? s : { ...s, inicio: s.fim, fim: horario(comeco + dura) };
}

const lista = s => s.pacientes ? s.pacientes.split(',') : [];
/** Alunos que já têm outra sessão no mesmo horário. */
export const conflitos = (sessao, sessoes) => lista(sessao).filter(p =>
  sessoes.some(o => o.id !== sessao.id && o.dia === sessao.dia && o.inicio < sessao.fim && o.fim > sessao.inicio && lista(o).includes(p)));
