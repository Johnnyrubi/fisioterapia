// Regras do servidor. Não conhece o Supabase: recebe prontos o banco (sql, tx), as contas e as fotos.
// Por isso os testes rodam estas mesmas regras em um Postgres local.
import { CADASTROS, CAMPOS_CONTA, CAMPOS_RECEBER, erroSenha, lerDinheiro, validar, validarCampos, validarUsuario } from '../public/cadastros.js';
import { fimDe, formas, MESES, pagamentoDe, renovarSozinho, situacaoCobranca, situacaoContrato, somarMeses } from '../public/financas.js';
import { MAX_ALUNOS, horario, minutos, validarSessao } from '../public/agenda.js';
import { MAX_RELATORIOS, validarRelatorio } from '../public/relatorios.js';
import { PLANO_INICIAL, PLANOS } from '../public/planos.js';
import { limparJpeg } from './jpeg.js';

const MAX_FOTOS = 6;
const falha = (status, m, erros) => { throw Object.assign(new Error(m), { status, erros }); };
const conferir = erros => { if (Object.keys(erros).length) falha(422, 'Confira os campos destacados', erros); };

/* ---------- Da tela para o banco e de volta ---------- */
// Na tela tudo é texto e vazio é ''. No banco, datas, valores e ligações têm tipo próprio e vazio é null.
const PARA_BANCO = { data: 'date', dia: 'date', dinheiro: 'bigint', ref: 'bigint' };
const gravar = (c, n) => c.tipo === 'caixa' ? `($${n}::text <> '')` : PARA_BANCO[c.tipo] ? `nullif($${n}::text, '')::${PARA_BANCO[c.tipo]}` : `$${n}::text`;
const ler = c => {
  const col = c.id;
  if (c.tipo === 'caixa') return `case when ${col} then '1' else '' end as ${col}`;
  if (c.tipo === 'data' || c.tipo === 'dia') return `coalesce(to_char(${col}, 'YYYY-MM-DD'), '') as ${col}`;
  return PARA_BANCO[c.tipo] ? `coalesce(${col}::text, '') as ${col}` : col;
};
const linha = r => ({ ...r, id: Number(r.id) });
const camposDe = nome => CADASTROS[nome].campos.filter(c => c.tipo !== 'fotos');
const DATA = c => `coalesce(to_char(${c}, 'YYYY-MM-DD'), '') as ${c}`;
const HORA = c => `coalesce(to_char(${c} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'), '') as ${c}`;
const USUARIO = `id, auth_id, clinica_id, nome, email, telefone, ${DATA('nascimento')}, funcao, crefito, plano, admin, aprovado, ${HORA('criado_em')}`;
const SESSAO = `id, ${DATA('dia')}, inicio, fim, nome, observacoes, coalesce(servico_id::text, '') as servico_id, coalesce(profissional_id::text, '') as profissional_id,
  coalesce((select string_agg(p.paciente_id::text, ',' order by p.paciente_id) from sessao_pacientes p where p.clinica_id = sessoes.clinica_id and p.sessao_id = sessoes.id), '') as pacientes`;
const mostrarSessao = s => ({ ...linha(s), inicio: horario(s.inicio), fim: horario(s.fim) });
const CONTRATO = `id, paciente_id::text, servico_id::text, servico, frequencia, renovacao, forma, valor::text, dias, ${DATA('inicio')}, ${DATA('base')}, periodos, ${DATA('cancelado_em')}`;
const COBRANCA = `id, contrato_id, valor::text, ${DATA('vencimento')}, ${DATA('pago_em')}, meio`;
const DOCUMENTO = `id, paciente_id::text, tipo, categoria, nome, ${DATA('data')}, autor, ${HORA('criado_em')}, ${HORA('alterado_em')}`;
const mostrarUsuario = ({ auth_id, clinica_id, ...u }) => linha(u);

/** O dia em Brasília: o servidor roda em UTC e viraria o dia às 21h. */
export const diaNoBrasil = d => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(d);

export async function atender({ metodo, rota, corpo = {}, token = '' }, { sql, tx, contas, fotos, agora = () => new Date() }) {
  const hoje = diaNoBrasil(agora());
  if (!corpo || typeof corpo !== 'object') corpo = {};
  const um = async (q, p) => (await sql(q, p))[0];

  /* ---------- Sem entrar ---------- */
  if (rota === '/cadastro' && metodo === 'POST') {
    const { valores, erros } = validarUsuario(corpo);
    if (corpo.tipo === 'nova') {
      // Clínica nova: fica separada das outras e só entra depois de liberada.
      const c = validarCampos([{ id: 'clinica', rotulo: 'Nome da clínica', tipo: 'texto', obrigatorio: true, max: 120 }], corpo);
      await jaCadastrado(valores, Object.assign(erros, c.erros), 0);
      conferir(erros);
      if (Number((await um("select count(*) as n from clinicas where not liberada and criado_em > now() - interval '1 day'")).n) >= 30) falha(429, 'Recebemos muitos cadastros hoje. Tente de novo amanhã');
      await criarUsuario(valores, 0, { admin: true, aprovado: true, clinicaNova: c.valores.clinica });
      return { pendente: true, clinica: true };
    }
    const codigo = String(corpo.codigo ?? '').trim().toLowerCase();
    const clinica = codigo && await um('select id, codigo_admin is not distinct from $1 as dono from clinicas where codigo_admin = $1 or codigo_equipe = $1', [codigo]);
    if (!clinica) erros.codigo = 'Código incorreto. Confira com a administração da clínica';
    else await jaCadastrado(valores, erros, clinica.id);
    conferir(erros);
    await criarUsuario(valores, clinica.id, { admin: clinica.dono, aprovado: clinica.dono, codigo: clinica.dono ? codigo : '' });
    return clinica.dono ? { pronta: true } : { pendente: true };
  }

  async function jaCadastrado(v, erros, clinica, menos = 0) {
    if (v.email && !erros.email && await um('select 1 as ha from usuarios where email = $1 and id <> $2::bigint', [v.email, menos])) erros.email = 'Este e-mail já está cadastrado';
    if (!erros.telefone && await um('select 1 as ha from usuarios where telefone = $1 and clinica_id = $2::bigint and id <> $3::bigint', [v.telefone, clinica, menos])) erros.telefone = 'Este número já está cadastrado';
  }
  async function criarUsuario(v, clinica, { admin, aprovado, codigo = '', clinicaNova = '' }) {
    const auth = await contas.criar(v.email, v.senha);
    if (!auth) conferir({ email: 'Este e-mail já está cadastrado' });
    try {
      return await tx(async q => {
        if (clinicaNova) clinica = (await q('insert into clinicas (nome, codigo_admin) values ($1, null) returning id', [clinicaNova]))[0].id;
        // O código da administração é apagado no mesmo passo: duas pessoas ao mesmo tempo não o usam duas vezes.
        if (codigo && !(await q('update clinicas set codigo_admin = null where id = $1::bigint and codigo_admin = $2 returning id', [clinica, codigo])).length) falha(409, 'Este código já foi usado');
        return mostrarUsuario((await q(`insert into usuarios (auth_id, clinica_id, nome, email, telefone, plano, admin, aprovado) values ($1::uuid, $2::bigint, $3, $4, $5, $6, $7::boolean, $8::boolean) returning ${USUARIO}`,
          [auth, clinica, v.nome, v.email, v.telefone, PLANO_INICIAL, admin, aprovado]))[0]);
      });
    } catch (e) { await contas.apagar(auth); throw e; }
  }

  /* ---------- Quem está pedindo ---------- */
  const conta = token && await contas.quem(token);
  if (!conta) falha(401, 'Sua sessão terminou. Entre de novo');
  const eu = await um(`select ${USUARIO} from usuarios where auth_id = $1::uuid`, [conta]);
  const minha = eu && await um('select nome, codigo_equipe, liberada from clinicas where id = $1::bigint', [eu.clinica_id]);
  if (!eu) falha(403, 'Esta conta não tem acesso ao sistema');
  if (!eu.aprovado) falha(403, 'Sua conta ainda não foi liberada pela administração da clínica');
  if (!minha.liberada) falha(403, 'O cadastro da sua clínica está em análise. Tente entrar de novo mais tarde');
  const clinica = eu.clinica_id; // toda consulta daqui para baixo filtra por ela
  const registrar = (q, acao, alvo, id = null) => q('insert into auditoria (clinica_id, usuario_id, usuario, acao, alvo, alvo_id) values ($1::bigint, $2::bigint, $3, $4, $5, $6::bigint)', [clinica, eu.id, eu.nome, acao, alvo, id]);
  const verEu = u => ({ ...mostrarUsuario(u), clinica: minha.nome, ...(u.admin ? { codigo_equipe: minha.codigo_equipe } : {}) });

  if (rota === '/eu' && metodo === 'GET') return verEu(eu);
  if (rota === '/senha' && metodo === 'PUT') {
    const erros = {}, nova = String(corpo.nova ?? ''), e = erroSenha(nova, eu.nome, eu.email);
    if (e) erros.nova = e;
    else if (!await contas.conferirSenha(eu.email, String(corpo.atual ?? ''))) erros.atual = 'Senha atual incorreta';
    conferir(erros);
    await contas.trocarSenha(conta, nova);
    await registrar(sql, 'trocou a senha', 'usuarios', eu.id);
    return {};
  }
  if (rota === '/conta/plano' && metodo === 'PUT') {
    if (!PLANOS.some(x => x.id === corpo.plano)) falha(422, 'Escolha um dos planos da lista');
    return verEu(await um(`update usuarios set plano = $1 where id = $2::bigint returning ${USUARIO}`, [corpo.plano, eu.id]));
  }
  if (rota === '/conta' && metodo === 'PUT') {
    const { valores: v, erros } = validarCampos(CAMPOS_CONTA, corpo);
    await jaCadastrado(v, erros, clinica, eu.id);
    conferir(erros);
    return verEu(await um(`update usuarios set nome = $1, telefone = $2, nascimento = nullif($3::text, '')::date, funcao = $4, crefito = $5 where id = $6::bigint returning ${USUARIO}`, [v.nome, v.telefone, v.nascimento, v.funcao, v.crefito, eu.id]));
  }
  if (rota === '/conta' && metodo === 'DELETE') {
    if (!await contas.conferirSenha(eu.email, String(corpo.senha ?? ''))) falha(422, 'A conta não foi excluída', { senha: 'Senha incorreta' });
    if (eu.admin && Number((await um('select count(*) as n from usuarios where clinica_id = $1::bigint and admin and aprovado', [clinica])).n) === 1)
      falha(409, 'Esta é a única conta da administração. Em Acessos, cadastre outra pessoa com essa permissão antes de excluir');
    await registrar(sql, 'excluiu a própria conta', 'usuarios', eu.id);
    await contas.apagar(conta);
    return {};
  }

  /* ---------- Agenda ---------- */
  const intervalo = /^\/agenda\/(\d{4}-\d{2}-\d{2})\/(\d{4}-\d{2}-\d{2})$/.exec(rota);
  if (intervalo && metodo === 'GET') {
    const [, de, ate] = intervalo;
    if ([de, ate].some(d => Number.isNaN(Date.parse(d)) || new Date(d).toISOString().slice(0, 10) !== d) || de > ate || (Date.parse(ate) - Date.parse(de)) / 864e5 > 370) falha(422, 'Escolha um período de até um ano');
    return (await sql(`select ${SESSAO} from sessoes where clinica_id = $1::bigint and dia between $2::date and $3::date order by dia, inicio, id`, [clinica, de, ate])).map(mostrarSessao);
  }

  const partes = /^\/([a-z]+)(?:\/(\d{1,15})(?:\/([a-z]+))?)?$/.exec(rota);
  if (!partes) falha(404, 'Endereço não encontrado');
  const [, nome, id, acao] = partes;

  /* ---------- Acessos ---------- */
  if (nome === 'usuarios') {
    if (!eu.admin) falha(403, 'Só a administração gerencia os acessos');
    if (metodo === 'GET' && !id) return (await sql(`select ${USUARIO} from usuarios where clinica_id = $1::bigint order by nome`, [clinica])).map(mostrarUsuario);
    if (metodo === 'POST' && !id) {
      const { valores, erros } = validarUsuario(corpo);
      await jaCadastrado(valores, erros, clinica);
      conferir(erros);
      const u = await criarUsuario(valores, clinica, { admin: !!corpo.admin, aprovado: true });
      await registrar(sql, 'cadastrou', nome, u.id);
      return u;
    }
    const u = id && await um(`select ${USUARIO} from usuarios where id = $1::bigint and clinica_id = $2::bigint`, [id, clinica]);
    if (!u) falha(404, 'Este cadastro não existe mais');
    if (metodo === 'POST' && acao === 'liberar') {
      await registrar(sql, 'liberou o acesso', nome, id);
      return mostrarUsuario(await um(`update usuarios set aprovado = true where id = $1::bigint and clinica_id = $2::bigint returning ${USUARIO}`, [id, clinica]));
    }
    if (metodo === 'DELETE' && !acao) {
      if (Number(u.id) === Number(eu.id)) falha(409, 'Para excluir a sua conta, use Minha conta');
      await registrar(sql, 'excluiu', nome, id);
      await contas.apagar(u.auth_id);
      return {};
    }
    falha(405, 'Cada pessoa altera os próprios dados em Minha conta');
  }

  if (nome === 'agenda') {
    const ver = async s => mostrarSessao(await um(`select ${SESSAO} from sessoes where id = $1::bigint and clinica_id = $2::bigint`, [s, clinica]));
    const daClinica = async (tabela, x) => /^\d{1,15}$/.test(x) && !!await um(`select 1 as ha from ${tabela} where id = $1::bigint and clinica_id = $2::bigint`, [x, clinica]);
    if (id && !await daClinica('sessoes', id)) falha(404, 'Esta sessão não existe mais');
    if (metodo === 'DELETE' && id && !acao) {
      await tx(async q => { await q('delete from sessoes where id = $1::bigint and clinica_id = $2::bigint', [id, clinica]); await registrar(q, 'excluiu', nome, id); });
      return {};
    }
    // Arrastar muda só o horário, e soltar um aluno muda só os alunos: duas pessoas na agenda não desfazem o trabalho uma da outra.
    if (metodo === 'PUT' && acao === 'horario') {
      const { valores: v, erros } = validarSessao(corpo, true);
      conferir(erros);
      await tx(async q => {
        await q('update sessoes set dia = $1::date, inicio = $2::int, fim = $3::int where id = $4::bigint and clinica_id = $5::bigint', [v.dia, minutos(v.inicio), minutos(v.fim), id, clinica]);
        await registrar(q, 'mudou o horário', nome, id);
      });
      return ver(id);
    }
    if (metodo === 'POST' && acao === 'alunos') {
      const p = String(corpo.paciente_id ?? '');
      if (!await daClinica('pacientes', p)) falha(422, 'Escolha um aluno da lista');
      await tx(async q => {
        await q('select 1 from sessoes where id = $1::bigint and clinica_id = $2::bigint for update', [id, clinica]);
        if (Number((await q('select count(*) as n from sessao_pacientes where sessao_id = $1::bigint and clinica_id = $2::bigint and paciente_id <> $3::bigint', [id, clinica, p]))[0].n) >= MAX_ALUNOS) falha(409, `Esta sessão já tem ${MAX_ALUNOS} alunos`);
        await q('insert into sessao_pacientes (clinica_id, sessao_id, paciente_id) values ($1::bigint, $2::bigint, $3::bigint) on conflict do nothing', [clinica, id, p]);
        await registrar(q, 'incluiu um aluno', nome, id);
      });
      return ver(id);
    }
    if (acao || metodo !== (id ? 'PUT' : 'POST')) falha(405, 'Ação não permitida');
    const { valores: v, erros } = validarSessao(corpo);
    if (v.servico_id && !erros.servico_id && !await daClinica('servicos', v.servico_id)) erros.servico_id = 'Escolha um serviço da lista';
    if (v.profissional_id && !erros.profissional_id && !await daClinica('profissionais', v.profissional_id)) erros.profissional_id = 'Escolha uma opção da lista';
    if (v.pacientes && !erros.pacientes && Number((await um("select count(*) as n from pacientes where clinica_id = $1::bigint and id = any(string_to_array($2::text, ',')::bigint[])", [clinica, v.pacientes])).n) !== v.pacientes.split(',').length) erros.pacientes = 'Escolha os alunos da lista';
    conferir(erros);
    const dados = [v.dia, minutos(v.inicio), minutos(v.fim), v.nome, v.observacoes, v.servico_id, v.profissional_id, clinica];
    const salva = await tx(async q => {
      const [s] = id
        ? await q("update sessoes set dia = $1::date, inicio = $2::int, fim = $3::int, nome = $4, observacoes = $5, servico_id = nullif($6::text, '')::bigint, profissional_id = nullif($7::text, '')::bigint where clinica_id = $8::bigint and id = $9::bigint returning id", [...dados, id])
        : await q("insert into sessoes (dia, inicio, fim, nome, observacoes, servico_id, profissional_id, clinica_id) values ($1::date, $2::int, $3::int, $4, $5, nullif($6::text, '')::bigint, nullif($7::text, '')::bigint, $8::bigint) returning id", dados);
      await q('delete from sessao_pacientes where sessao_id = $1::bigint and clinica_id = $2::bigint', [s.id, clinica]);
      if (v.pacientes) await q("insert into sessao_pacientes (clinica_id, sessao_id, paciente_id) select $1::bigint, $2::bigint, unnest(string_to_array($3::text, ',')::bigint[])", [clinica, s.id, v.pacientes]);
      await registrar(q, id ? 'alterou' : 'cadastrou', nome, s.id);
      return s.id;
    });
    return ver(salva);
  }

  /* ---------- Contratos e cobranças ---------- */
  const cobrar = (q, c, vencimento) => q('insert into cobrancas (clinica_id, contrato_id, valor, vencimento) values ($1::bigint, $2::bigint, $3::bigint, $4::date)', [clinica, c.id, c.valor, vencimento]);
  async function renovarAutomaticos() {
    const filtro = `select ${CONTRATO} from contratos where clinica_id = $1::bigint and renovacao = 'Automática' and forma <> 'Avulso' and cancelado_em is null`;
    if (!(await sql(filtro, [clinica])).some(c => renovarSozinho({ ...c }, hoje).length)) return;
    // Trava as linhas: dois acessos ao mesmo tempo não criam a mesma cobrança.
    await tx(async q => {
      for (const c of await q(`${filtro} order by id for update`, [clinica])) {
        const novos = renovarSozinho(c, hoje);
        for (const v of novos) await cobrar(q, c, v);
        if (novos.length) await q('update contratos set periodos = $1::int where id = $2::bigint and clinica_id = $3::bigint', [c.periodos, c.id, clinica]);
      }
    });
  }
  async function verContratos(so = '') {
    const cs = await sql(`select ${CONTRATO}, (select nome from pacientes p where p.clinica_id = contratos.clinica_id and p.id = contratos.paciente_id) as nome from contratos where clinica_id = $1::bigint and ($2::text = '' or id = nullif($2::text, '')::bigint) order by id`, [clinica, String(so)]);
    const porContrato = Map.groupBy(await sql(`select ${COBRANCA} from cobrancas where clinica_id = $1::bigint and ($2::text = '' or contrato_id = nullif($2::text, '')::bigint)`, [clinica, String(so)]), k => String(k.contrato_id));
    return cs.map(c => ({ ...linha(c), fim: fimDe(c), situacao: situacaoContrato(c, hoje), pagamento: pagamentoDe(porContrato.get(String(c.id)) ?? [], hoje) }));
  }
  const conferirDias = (v, frequencia, erros) => {
    const n = parseInt(frequencia, 10);
    if (!erros.dias && v.dias.split(',').length !== n) erros.dias = `Escolha ${n} dias, a frequência deste plano`;
  };
  if (nome === 'contratos') {
    await renovarAutomaticos();
    if (metodo === 'GET' && !id) return verContratos();
    if (metodo === 'POST' && !id) {
      const { valores: v, erros } = validar('contratos', corpo);
      const numero = x => /^\d{1,15}$/.test(x) ? x : '0';
      const s = await um(`select nome, frequencia, renovacao, situacao, modalidade, valor::text, valor_mensal::text, valor_trimestral::text, valor_anual::text from servicos where id = $1::bigint and clinica_id = $2::bigint`, [numero(v.servico_id), clinica]);
      if (!erros.paciente_id && !await um('select 1 as ha from pacientes where id = $1::bigint and clinica_id = $2::bigint', [numero(v.paciente_id), clinica])) erros.paciente_id = 'Escolha um paciente da lista';
      if (!erros.servico_id && s?.situacao !== 'Ativo') erros.servico_id = 'Escolha um serviço ativo';
      if (s && !erros.forma && !formas(s).includes(v.forma)) erros.forma = 'Este serviço não oferece essa forma de pagamento';
      if (s && !erros.forma && MESES[v.forma]) conferirDias(v, s.frequencia, erros);
      if (!erros.inicio && (v.inicio < somarMeses(hoje, -12) || v.inicio > somarMeses(hoje, 12))) erros.inicio = 'Use uma data de até 12 meses antes ou depois de hoje';
      conferir(erros);
      const novo = await tx(async q => {
        const [c] = await q('insert into contratos (clinica_id, paciente_id, servico_id, servico, frequencia, renovacao, forma, valor, dias, inicio, base) values ($1::bigint, $2::bigint, $3::bigint, $4, $5, $6, $7, $8::bigint, $9, $10::date, $10::date) returning id, valor::text', [clinica, v.paciente_id, v.servico_id, s.nome, s.frequencia, s.renovacao, v.forma, v.valor, v.dias, v.inicio]);
        await cobrar(q, c, v.inicio);
        await registrar(q, 'cadastrou', nome, c.id);
        return c.id;
      });
      await renovarAutomaticos();
      return (await verContratos(novo))[0];
    }
    if (!id) falha(405, 'Ação não permitida');
    await tx(async q => {
      const [c] = await q(`select ${CONTRATO} from contratos where id = $1::bigint and clinica_id = $2::bigint for update`, [id, clinica]);
      if (!c) falha(404, 'Esta matrícula não existe mais');
      if (c.cancelado_em) falha(409, 'Esta matrícula foi cancelada');
      if (metodo === 'POST' && acao === 'cancelar') {
        await q('update contratos set cancelado_em = $1::date where id = $2::bigint and clinica_id = $3::bigint', [hoje, id, clinica]);
        // O que já venceu continua devido. O que ainda ia vencer deixa de ser cobrado.
        await q('delete from cobrancas where contrato_id = $1::bigint and clinica_id = $2::bigint and pago_em is null and vencimento >= $3::date', [id, clinica, hoje]);
        return registrar(q, 'cancelou', nome, id);
      }
      if (metodo === 'POST' && acao === 'renovar') {
        if (!['Vencida', 'Vence em breve'].includes(situacaoContrato(c, hoje))) falha(409, 'Esta matrícula ainda não precisa ser renovada');
        const valor = lerDinheiro(corpo.valor ?? '');
        if (!valor) conferir({ valor: 'Valor inválido. Exemplo: 150,00' });
        const base = fimDe(c) > hoje ? fimDe(c) : hoje;
        await q('update contratos set valor = $1::bigint, base = $2::date, periodos = 1 where id = $3::bigint and clinica_id = $4::bigint', [valor, base, id, clinica]);
        await cobrar(q, { id, valor }, base);
        return registrar(q, 'renovou', nome, id);
      }
      if (metodo === 'PUT' && !acao && MESES[c.forma]) {
        const { valores, erros } = validarCampos(CADASTROS.contratos.campos.filter(x => x.id === 'dias').map(x => ({ ...x, quando: null })), corpo);
        conferirDias(valores, c.frequencia, erros);
        conferir(erros);
        await q('update contratos set dias = $1 where id = $2::bigint and clinica_id = $3::bigint', [valores.dias, id, clinica]);
        return registrar(q, 'mudou os dias', nome, id);
      }
      falha(405, 'Matrículas não são apagadas. Use Cancelar para manter o histórico');
    });
    return (await verContratos(id))[0];
  }
  if (nome === 'relatorios') {
    if (!eu.admin) falha(403, 'Só a administração vê as finanças');
    if (acao) falha(405, 'Ação não permitida');
    if (metodo === 'GET' && !id) return (await sql('select id, nome, config from relatorios where clinica_id = $1::bigint order by nome', [clinica])).map(linha);
    if (metodo === 'DELETE' && id) {
      if (!(await sql('delete from relatorios where id = $1::bigint and clinica_id = $2::bigint returning id', [id, clinica])).length) falha(404, 'Este relatório não existe mais');
      await registrar(sql, 'excluiu', nome, id);
      return {};
    }
    if (metodo !== 'POST' || id) falha(405, 'Ação não permitida');
    const { valores: v, erros } = validarRelatorio(corpo);
    conferir(erros);
    if (Number((await um('select count(*) as n from relatorios where clinica_id = $1::bigint and nome <> $2', [clinica, v.nome])).n) >= MAX_RELATORIOS) falha(409, `São no máximo ${MAX_RELATORIOS} relatórios. Exclua um para criar outro`);
    // Mesmo nome: o relatório é atualizado.
    const r = await um('insert into relatorios (clinica_id, nome, config) values ($1::bigint, $2, $3::text::jsonb) on conflict (clinica_id, nome) do update set config = excluded.config returning id, nome, config', [clinica, v.nome, JSON.stringify(v.config)]);
    await registrar(sql, 'guardou', nome, r.id);
    return linha(r);
  }
  if (nome === 'financas') {
    if (!eu.admin) falha(403, 'Só a administração vê as finanças');
    const verCobrancas = async (so = '') => (await sql(`select k.id, k.contrato_id, k.valor::text, coalesce(to_char(k.vencimento, 'YYYY-MM-DD'), '') as vencimento, coalesce(to_char(k.pago_em, 'YYYY-MM-DD'), '') as pago_em, k.meio, c.servico as descricao, c.forma, p.nome
      from cobrancas k join contratos c on c.clinica_id = k.clinica_id and c.id = k.contrato_id join pacientes p on p.clinica_id = c.clinica_id and p.id = c.paciente_id
      where k.clinica_id = $1::bigint and ($2::text = '' or k.id = nullif($2::text, '')::bigint) order by k.vencimento, k.id`, [clinica, String(so)])).map(k => ({ ...linha(k), contrato_id: Number(k.contrato_id), situacao: situacaoCobranca(k, hoje) }));
    if (metodo === 'GET' && !id) { await renovarAutomaticos(); return verCobrancas(); }
    if (metodo !== 'POST' || !id || !['receber', 'desfazer'].includes(acao)) falha(405, 'Ação não permitida');
    if (!(await verCobrancas(id)).length) falha(404, 'Esta cobrança não existe mais');
    if (acao === 'receber') {
      const { valores: v, erros } = validarCampos(CAMPOS_RECEBER, corpo);
      conferir(erros);
      if (!(await sql('update cobrancas set pago_em = $1::date, meio = $2 where id = $3::bigint and clinica_id = $4::bigint and pago_em is null returning id', [v.pago_em, v.meio, id, clinica])).length) falha(409, 'Esta cobrança já foi recebida');
    } else await sql("update cobrancas set pago_em = null, meio = '' where id = $1::bigint and clinica_id = $2::bigint", [id, clinica]);
    await registrar(sql, acao === 'receber' ? 'registrou o recebimento' : 'desfez o recebimento', nome, id);
    return (await verCobrancas(id))[0];
  }

  /* ---------- Documentos ---------- */
  if (nome === 'documentos') {
    const fotosDe = async doc => sql('select documento_id, caminho, caminho_mini from fotos where clinica_id = $1::bigint and ($2::text = \'\' or documento_id = nullif($2::text, \'\')::bigint) order by documento_id, ordem', [clinica, String(doc)]);
    const resumir = async (docs, so = '') => {
      const fs = await fotosDe(so), links = fs.length ? await fotos.assinar(fs.map(f => f.caminho_mini), 3600) : [];
      return docs.map(d => ({ ...linha(d), minis: fs.flatMap((f, i) => String(f.documento_id) === String(d.id) ? [links[i]] : []) }));
    };
    if (metodo === 'GET' && !id) return resumir(await sql(`select ${DOCUMENTO} from documentos where clinica_id = $1::bigint`, [clinica]));
    const d = id && await um(`select ${DOCUMENTO}, texto from documentos where id = $1::bigint and clinica_id = $2::bigint`, [id, clinica]);
    if (id && !d) falha(404, 'Este documento não existe mais');
    if (acao) falha(405, 'Ação não permitida');
    if (metodo === 'GET') {
      const fs = await fotosDe(id);
      await registrar(sql, 'abriu', nome, id);
      return { ...linha(d), fotos: fs.length ? await fotos.assinar(fs.map(f => f.caminho), 300) : [] };
    }
    if (metodo === 'DELETE') {
      const fs = await fotosDe(id);
      await tx(async q => { await q('delete from documentos where id = $1::bigint and clinica_id = $2::bigint', [id, clinica]); await registrar(q, 'excluiu', nome, id); });
      if (fs.length) await fotos.apagar(fs.flatMap(f => [f.caminho, f.caminho_mini]));
      return {};
    }
    if (metodo !== (id ? 'PUT' : 'POST')) falha(405, 'Ação não permitida');
    // O tipo e as fotos não mudam depois de guardados.
    const { valores: v, erros } = validar('documentos', d ? { ...corpo, tipo: d.tipo } : corpo);
    const paciente = /^\d{1,15}$/.test(v.paciente_id) && await um('select termo from pacientes where id = $1::bigint and clinica_id = $2::bigint', [v.paciente_id, clinica]);
    if (!erros.paciente_id && !paciente) erros.paciente_id = 'Escolha um paciente da lista';
    if (paciente && v.tipo === 'Foto' && !paciente.termo) erros.paciente_id = 'Falta o termo de consentimento assinado. Sem ele, não guarde fotos deste paciente';
    let limpas = [];
    if (!d && v.tipo === 'Foto') {
      const fs = Array.isArray(corpo.fotos) ? corpo.fotos : [];
      limpas = fs.length <= MAX_FOTOS ? fs.map(f => ({ foto: f?.foto instanceof Uint8Array && f.foto.length <= 4e6 && limparJpeg(f.foto), mini: f?.mini instanceof Uint8Array && f.mini.length <= 1e5 && limparJpeg(f.mini) })) : [];
      if (!fs.length) erros.fotos = 'Escolha pelo menos uma foto';
      else if (fs.length > MAX_FOTOS) erros.fotos = `Escolha no máximo ${MAX_FOTOS} fotos`;
      else if (!limpas.every(f => f.foto && f.mini)) erros.fotos = 'Uma das fotos não pôde ser lida';
    }
    conferir(erros);
    if (d) {
      await tx(async q => {
        await q('update documentos set paciente_id = $1::bigint, categoria = $2, nome = $3, data = $4::date, texto = $5, alterado_em = now() where id = $6::bigint and clinica_id = $7::bigint', [v.paciente_id, v.categoria, v.nome, v.data, v.texto, id, clinica]);
        await registrar(q, 'alterou', nome, id);
      });
      return (await resumir(await sql(`select ${DOCUMENTO} from documentos where id = $1::bigint and clinica_id = $2::bigint`, [id, clinica]), id))[0];
    }
    const guardadas = [];
    try {
      for (const f of limpas) {
        const nomeFoto = `${clinica}/${crypto.randomUUID()}`, par = [`${nomeFoto}.jpg`, `${nomeFoto}-mini.jpg`];
        guardadas.push(par);
        await fotos.guardar(par[0], f.foto);
        await fotos.guardar(par[1], f.mini);
      }
      const novo = await tx(async q => {
        const [n] = await q(`insert into documentos (clinica_id, paciente_id, tipo, categoria, nome, data, texto, autor) values ($1::bigint, $2::bigint, $3, $4, $5, $6::date, $7, $8) returning ${DOCUMENTO}`, [clinica, v.paciente_id, v.tipo, v.categoria, v.nome, v.data, v.texto, eu.nome]);
        for (const [i, par] of guardadas.entries()) await q('insert into fotos (clinica_id, documento_id, ordem, caminho, caminho_mini) values ($1::bigint, $2::bigint, $3::int, $4, $5)', [clinica, n.id, i, ...par]);
        await registrar(q, 'cadastrou', nome, n.id);
        return n;
      });
      return (await resumir([novo], novo.id))[0];
    } catch (e) {
      if (guardadas.length) await fotos.apagar(guardadas.flat()).catch(() => {}); // não deixa foto solta
      throw e;
    }
  }

  /* ---------- Pacientes, fisioterapeutas e serviços ---------- */
  if (!['pacientes', 'profissionais', 'servicos'].includes(nome) || acao) falha(404, 'Endereço não encontrado');
  const campos = camposDe(nome), lista = `id, ${campos.map(ler).join(', ')}`;
  if (metodo === 'GET' && !id) return (await sql(`select ${lista} from ${nome} where clinica_id = $1::bigint`, [clinica])).map(linha);
  if (id && !await um(`select 1 as ha from ${nome} where id = $1::bigint and clinica_id = $2::bigint`, [id, clinica])) falha(404, 'Este cadastro não existe mais');
  if (metodo === 'DELETE' && id) {
    const ha = (t, col) => um(`select 1 as ha from ${t} where ${col} = $1::bigint and clinica_id = $2::bigint limit 1`, [id, clinica]);
    if (nome === 'pacientes' && await ha('contratos', 'paciente_id')) falha(409, 'Este paciente tem matrículas. Para manter o histórico financeiro, mude a situação dele para Alta');
    if (nome === 'pacientes' && await ha('documentos', 'paciente_id')) falha(409, 'Este paciente tem documentos guardados. Mude a situação dele para Alta');
    if (nome === 'pacientes' && await ha('sessao_pacientes', 'paciente_id')) falha(409, 'Este paciente está em sessões da agenda. Mude a situação dele para Alta');
    if (nome === 'servicos' && await ha('sessoes', 'servico_id')) falha(409, 'Este serviço está em sessões da agenda. Mude a situação dele para Inativo');
    if (nome === 'servicos' && await ha('contratos', 'servico_id')) falha(409, 'Este serviço tem matrículas. Mude a situação dele para Inativo');
    await tx(async q => { await q(`delete from ${nome} where id = $1::bigint and clinica_id = $2::bigint`, [id, clinica]); await registrar(q, 'excluiu', nome, id); });
    return {};
  }
  if (metodo !== (id ? 'PUT' : 'POST')) falha(405, 'Ação não permitida');
  const { valores: v, erros } = validar(nome, corpo);
  if (nome === 'pacientes' && v.profissional_id && !(/^\d{1,15}$/.test(v.profissional_id) && await um('select 1 as ha from profissionais where id = $1::bigint and clinica_id = $2::bigint', [v.profissional_id, clinica]))) erros.profissional_id = 'Escolha uma opção da lista';
  for (const c of campos.filter(x => x.unico))
    if (v[c.id] && !erros[c.id] && await um(`select 1 as ha from ${nome} where ${c.id} = $1 and clinica_id = $2::bigint and id <> $3::bigint`, [v[c.id], clinica, id ?? 0])) erros[c.id] = `Já existe cadastro com este ${c.rotulo === c.rotulo.toUpperCase() ? c.rotulo : c.rotulo.toLowerCase()}`;
  conferir(erros);
  const dados = campos.map(c => v[c.id]);
  return tx(async q => {
    const [r] = id
      ? await q(`update ${nome} set ${campos.map((c, i) => `${c.id} = ${gravar(c, i + 1)}`).join(', ')} where id = $${campos.length + 1}::bigint and clinica_id = $${campos.length + 2}::bigint returning ${lista}`, [...dados, id, clinica])
      : await q(`insert into ${nome} (clinica_id, ${campos.map(c => c.id).join(', ')}) values ($${campos.length + 1}::bigint, ${campos.map((c, i) => gravar(c, i + 1)).join(', ')}) returning ${lista}`, [...dados, clinica]);
    await registrar(q, id ? 'alterou' : 'cadastrou', nome, r.id);
    return linha(r);
  });
}
