// FinFam — serviço de recorrências (Contas fixas)
//
// Camada de regras de negócio, sem dependência de HTTP e sem SQL:
//  - as rotas (routes/recorrencias.js) só traduzem HTTP <-> chamadas daqui;
//  - a persistência fica no repositório injetado
//    (repositories/recorrencias-repository.js, SQLite no protótipo);
//  - a interface (Vue ou outra) só exibe o que o serviço responde,
//    inclusive os erros de regra. Nenhuma regra mora na interface.
//
// Padrões do protótipo, ainda aguardando confirmação de Leopoldo
// (sugestões apresentadas em 2026-12-11, fáceis de mudar aqui):
//   - previsto x pago: lançamento gerado nasce "previsto" e só vira
//     "pago" quando marcado;
//   - valor variável: ao marcar pago, aceita valor real diferente do
//     previsto (confirmação manual, sem média automática);
//   - geração do mês é manual (chamada explícita), não automática.
//
// Frequência e vigência (pedido de 2026-12-22): cada recorrência tem
// `frequencia` (semanal, quinzenal, mensal, bimestral, trimestral,
// semestral ou anual; padrão mensal), `dataInicio` (vigência inicial;
// padrão hoje) e `dataFim` opcional (vigência final — ex.: empréstimo
// com prazo). A geração do mês só cria ocorrências dentro da vigência.
'use strict';

const { randomUUID } = require('node:crypto');

const CATEGORIAS = [
  'Moradia', 'Água', 'Luz', 'Internet', 'Telefone',
  'Transporte', 'Escola', 'Saúde', 'Outro',
];
const TIPOS = ['Entrada', 'Saída'];
const FREQUENCIAS = [
  'semanal', 'quinzenal', 'mensal', 'bimestral',
  'trimestral', 'semestral', 'anual',
];
// Passo de cada frequência: em dias (semanal/quinzenal) ou em meses.
// "mensal" é especial: usa o campo `dia` da recorrência.
const PASSO_DIAS = { semanal: 7, quinzenal: 14 };
const PASSO_MESES = { bimestral: 2, trimestral: 3, semestral: 6, anual: 12 };
// Equivalente mensal de cada frequência, para o total comprometido.
const FATOR_MENSAL = {
  semanal: 52 / 12,
  quinzenal: 26 / 12,
  mensal: 1,
  bimestral: 1 / 2,
  trimestral: 1 / 3,
  semestral: 1 / 6,
  anual: 1 / 12,
};

// Erro de regra de negócio. `status` é só uma sugestão para a camada HTTP;
// a mensagem é o que a interface mostra para a pessoa.
class ErroRegra extends Error {
  constructor(codigo, mensagem, status = 400) {
    super(mensagem);
    this.codigo = codigo;
    this.status = status;
  }
}

const arredondar = (n) => Math.round(n * 100) / 100;

function hojeIso() {
  return new Date().toISOString().slice(0, 10);
}

// Data válida de verdade no formato AAAA-MM-DD (recusa 2027-02-31).
function dataValida(texto) {
  if (typeof texto !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;
  const [ano, mes, dia] = texto.split('-').map(Number);
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  return d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
}

function validarRecorrencia(dados) {
  const erros = [];

  const descricao = typeof dados.descricao === 'string' ? dados.descricao.trim() : '';
  if (!descricao) erros.push('A descrição é obrigatória.');

  if (!CATEGORIAS.includes(dados.categoria)) {
    erros.push(`Categoria inválida. Use uma de: ${CATEGORIAS.join(', ')}.`);
  }

  const tipo = dados.tipo === undefined ? 'Saída' : dados.tipo;
  if (!TIPOS.includes(tipo)) {
    erros.push('Tipo inválido. Use "Entrada" ou "Saída".');
  }

  const valor = Number(dados.valor);
  if (!Number.isFinite(valor) || valor <= 0) {
    erros.push('O valor deve ser maior que zero.');
  }

  const dia = Number(dados.dia);
  if (!Number.isInteger(dia) || dia < 1 || dia > 31) {
    erros.push('O dia deve ser um número inteiro entre 1 e 31.');
  }

  const frequencia = dados.frequencia === undefined || dados.frequencia === ''
    ? 'mensal'
    : dados.frequencia;
  if (!FREQUENCIAS.includes(frequencia)) {
    erros.push(`Frequência inválida. Use uma de: ${FREQUENCIAS.join(', ')}.`);
  }

  const dataInicio = dados.dataInicio === undefined || dados.dataInicio === '' || dados.dataInicio === null
    ? hojeIso()
    : dados.dataInicio;
  if (!dataValida(dataInicio)) {
    erros.push('A data de início é inválida. Use o formato AAAA-MM-DD.');
  }

  let dataFim = dados.dataFim === undefined || dados.dataFim === '' ? null : dados.dataFim;
  if (dataFim !== null && !dataValida(dataFim)) {
    erros.push('A data de fim é inválida. Use o formato AAAA-MM-DD.');
    dataFim = null;
  }
  if (dataFim !== null && dataValida(dataInicio) && dataFim < dataInicio) {
    erros.push('A data de fim não pode ser anterior à data de início.');
  }

  if (dados.ativo !== undefined && typeof dados.ativo !== 'boolean') {
    erros.push('O campo "ativo" deve ser verdadeiro ou falso.');
  }

  if (dados.obs !== undefined && typeof dados.obs !== 'string') {
    erros.push('A observação deve ser um texto.');
  }

  if (erros.length) {
    throw new ErroRegra('recorrencia_invalida', erros.join(' '));
  }

  return {
    descricao,
    categoria: dados.categoria,
    tipo,
    valor: arredondar(valor),
    dia,
    frequencia,
    dataInicio,
    dataFim,
    ativo: dados.ativo === undefined ? true : dados.ativo,
    obs: dados.obs || '',
  };
}

function validarAnoMes(ano, mes) {
  const a = Number(ano);
  const m = Number(mes);
  if (!Number.isInteger(a) || a < 2000 || a > 2100 ||
      !Number.isInteger(m) || m < 1 || m > 12) {
    throw new ErroRegra('mes_invalido', 'Informe um ano e um mês válidos (mês de 1 a 12).');
  }
  return { ano: a, mes: m };
}

// Dia 29/30/31 em mês curto cai no último dia do mês — nunca gera
// data inválida como 31 de fevereiro.
function dataDoMes(ano, mes, dia) {
  const ultimoDia = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const d = Math.min(dia, ultimoDia);
  const mm = String(mes).padStart(2, '0');
  const dd = String(d).padStart(2, '0');
  return `${ano}-${mm}-${dd}`;
}

function isoDeDataUtc(d) {
  return d.toISOString().slice(0, 10);
}

function somarDias(iso, dias) {
  const [ano, mes, dia] = iso.split('-').map(Number);
  return isoDeDataUtc(new Date(Date.UTC(ano, mes - 1, dia + dias)));
}

function diferencaDias(deIso, ateIso) {
  const ms = Date.parse(`${ateIso}T00:00:00Z`) - Date.parse(`${deIso}T00:00:00Z`);
  return Math.round(ms / 86400000);
}

// Datas das ocorrências da recorrência que caem no mês (ano, mes),
// respeitando frequência e vigência [dataInicio, dataFim].
function ocorrenciasNoMes(r, ano, mes) {
  const inicioMes = dataDoMes(ano, mes, 1);
  const fimMes = dataDoMes(ano, mes, 31);
  const dentroDaVigencia = (data) =>
    data >= r.dataInicio && (r.dataFim === null || data <= r.dataFim);
  const datas = [];

  if (r.frequencia === 'mensal') {
    // Mensal usa o campo `dia` (com clamp em mês curto), como sempre foi.
    const data = dataDoMes(ano, mes, r.dia);
    if (dentroDaVigencia(data)) datas.push(data);
    return datas;
  }

  if (PASSO_DIAS[r.frequencia]) {
    // Semanal/quinzenal: ocorrências a partir de dataInicio, de 7 em 7
    // (ou 14 em 14) dias. A primeira ocorrência é a própria dataInicio.
    const passo = PASSO_DIAS[r.frequencia];
    const desdeInicio = diferencaDias(r.dataInicio, inicioMes);
    let k = desdeInicio <= 0 ? 0 : Math.ceil(desdeInicio / passo);
    for (;;) {
      const data = somarDias(r.dataInicio, k * passo);
      if (data > fimMes) break;
      if (data >= inicioMes && dentroDaVigencia(data)) datas.push(data);
      k += 1;
    }
    return datas;
  }

  // Bimestral/trimestral/semestral/anual: ocorrências a partir de
  // dataInicio somando o período em meses, com clamp de fim de mês
  // (ex.: início 31/01 anual -> 28/02 no ano seguinte só se cair em
  // fevereiro; o dia âncora continua sendo o de dataInicio).
  const passo = PASSO_MESES[r.frequencia];
  const [anoInicio, mesInicio, diaInicio] = r.dataInicio.split('-').map(Number);
  const mesesDesdeInicio = (ano - anoInicio) * 12 + (mes - mesInicio);
  if (mesesDesdeInicio >= 0 && mesesDesdeInicio % passo === 0) {
    const data = dataDoMes(ano, mes, diaInicio);
    if (dentroDaVigencia(data)) datas.push(data);
  }
  return datas;
}

function criarServicoRecorrencias(repositorio) {
  if (!repositorio) {
    throw new Error('criarServicoRecorrencias precisa de um repositório.');
  }

  function obterRecorrencia(id) {
    const r = repositorio.obterRecorrencia(id);
    if (!r) throw new ErroRegra('recorrencia_nao_encontrada', 'Recorrência não encontrada.', 404);
    return r;
  }

  function criarRecorrencia(dados = {}) {
    const limpa = validarRecorrencia(dados);
    const recorrencia = { id: randomUUID(), ...limpa, criadoEm: new Date().toISOString() };
    return repositorio.inserirRecorrencia(recorrencia);
  }

  function listarRecorrencias() {
    return repositorio.listarRecorrencias();
  }

  // Edição parcial: mescla e revalida o resultado inteiro.
  // Editar/pausar vale daqui para frente; lançamentos já gerados não mudam.
  function atualizarRecorrencia(id, dados = {}) {
    const atual = obterRecorrencia(id);
    const limpa = validarRecorrencia({ ...atual, ...dados });
    return repositorio.atualizarRecorrencia({ ...atual, ...limpa });
  }

  // Excluir a recorrência NÃO apaga os lançamentos já gerados (histórico).
  function excluirRecorrencia(id) {
    obterRecorrencia(id);
    repositorio.excluirRecorrencia(id);
    return {
      excluida: true,
      lancamentosMantidos: repositorio.contarLancamentosDaRecorrencia(id),
    };
  }

  // Gera os lançamentos previstos do mês a partir das recorrências
  // ativas, respeitando frequência e vigência de cada uma. Uma
  // recorrência semanal gera várias ocorrências no mesmo mês.
  // Idempotente: gerar o mesmo mês duas vezes não duplica — garantido
  // pela chave única (recorrencia_id, data_vencimento) no banco.
  function gerarMes(ano, mes) {
    const { ano: a, mes: m } = validarAnoMes(ano, mes);
    const chaveMes = `${a}-${String(m).padStart(2, '0')}`;
    const criados = [];
    let jaExistiam = 0;

    for (const r of repositorio.listarRecorrencias()) {
      if (!r.ativo) continue;
      for (const dataVencimento of ocorrenciasNoMes(r, a, m)) {
        const lancamento = {
          id: randomUUID(),
          recorrenciaId: r.id,
          descricao: r.descricao,
          categoria: r.categoria,
          tipo: r.tipo,
          valorPrevisto: r.valor,
          valorReal: null,
          status: 'previsto',
          dataVencimento,
          dataPagamento: null,
          mesReferencia: chaveMes,
          forma: 'Auto',
          vinculo: 'Recorrência',
        };
        if (repositorio.inserirLancamentoSeNaoExistir(lancamento)) {
          criados.push(lancamento);
        } else {
          jaExistiam += 1;
        }
      }
    }

    return { mesReferencia: chaveMes, criados, jaExistiam };
  }

  // Garante o mês e devolve o que a tela precisa numa chamada só:
  // gera os previstos que faltam (idempotente, como gerarMes) e já
  // retorna os lançamentos e o resumo do mês. É o que a interface chama
  // ao abrir e ao trocar o mês — para o usuário, selecionar o mês
  // basta; não há botão de gerar. Materializar os previstos continua
  // necessário: é o que permite previsto × pago, valor real ao pagar e
  // histórico preservado quando a recorrência muda depois.
  function garantirMes(ano, mes) {
    const geracao = gerarMes(ano, mes); // valida ano/mês
    const { ano: a, mes: m } = validarAnoMes(ano, mes);
    return {
      mesReferencia: geracao.mesReferencia,
      geracao: { criados: geracao.criados.length, jaExistiam: geracao.jaExistiam },
      lancamentos: listarLancamentos({ ano: a, mes: m }),
      resumo: resumoMes(a, m),
    };
  }

  function listarLancamentos(filtro = {}) {
    let lista = repositorio.listarLancamentos();
    if (filtro.ano !== undefined || filtro.mes !== undefined) {
      const { ano, mes } = validarAnoMes(filtro.ano, filtro.mes);
      const chave = `${ano}-${String(mes).padStart(2, '0')}`;
      lista = lista.filter((l) => l.mesReferencia === chave);
    }
    if (filtro.status !== undefined) {
      if (!['previsto', 'pago'].includes(filtro.status)) {
        throw new ErroRegra('status_invalido', 'Status inválido. Use "previsto" ou "pago".');
      }
      lista = lista.filter((l) => l.status === filtro.status);
    }
    return lista;
  }

  // Previsto x pago: marca como pago aceitando valor real diferente do
  // previsto (conta variável, confirmação manual). Sem valorReal, usa o previsto.
  function marcarPago(id, dados = {}) {
    const lancamento = repositorio.obterLancamento(id);
    if (!lancamento) {
      throw new ErroRegra('lancamento_nao_encontrado', 'Lançamento não encontrado.', 404);
    }
    if (lancamento.status === 'pago') {
      throw new ErroRegra('ja_pago', 'Este lançamento já está marcado como pago.', 409);
    }

    let valorReal = lancamento.valorPrevisto;
    if (dados.valorReal !== undefined) {
      valorReal = Number(dados.valorReal);
      if (!Number.isFinite(valorReal) || valorReal <= 0) {
        throw new ErroRegra('valor_invalido', 'O valor real deve ser maior que zero.');
      }
      valorReal = arredondar(valorReal);
    }

    let dataPagamento = hojeIso();
    if (dados.dataPagamento !== undefined) {
      if (!dataValida(dados.dataPagamento)) {
        throw new ErroRegra('data_invalida', 'Data de pagamento inválida. Use o formato AAAA-MM-DD.');
      }
      dataPagamento = dados.dataPagamento;
    }

    return repositorio.atualizarLancamento({
      ...lancamento, status: 'pago', valorReal, dataPagamento,
    });
  }

  // Total mensal comprometido pelas recorrências ativas, já convertido
  // para equivalente mensal conforme a frequência (semanal conta
  // 52/12 vezes o valor, anual conta 1/12, etc.).
  function totalComprometido() {
    let saidas = 0;
    let entradas = 0;
    let ativas = 0;
    for (const r of repositorio.listarRecorrencias()) {
      if (!r.ativo) continue;
      ativas += 1;
      const mensal = r.valor * (FATOR_MENSAL[r.frequencia] || 1);
      if (r.tipo === 'Saída') saidas += mensal;
      else entradas += mensal;
    }
    return {
      recorrenciasAtivas: ativas,
      saidasPrevistas: arredondar(saidas),
      entradasPrevistas: arredondar(entradas),
      saldoPrevisto: arredondar(entradas - saidas),
    };
  }

  // Resumo do mês: previsto, pago e pendente, separados por tipo.
  // "Pendente" usa o valor previsto; "pago" usa o valor real confirmado.
  function resumoMes(ano, mes) {
    const { ano: a, mes: m } = validarAnoMes(ano, mes);
    const chave = `${a}-${String(m).padStart(2, '0')}`;
    const doMes = repositorio.listarLancamentos()
      .filter((l) => l.mesReferencia === chave);

    const somar = (lista, campo) => arredondar(lista.reduce((s, l) => s + l[campo], 0));
    const bloco = (tipo) => {
      const lista = doMes.filter((l) => l.tipo === tipo);
      const pagos = lista.filter((l) => l.status === 'pago');
      const pendentes = lista.filter((l) => l.status === 'previsto');
      return {
        previsto: somar(lista, 'valorPrevisto'),
        pago: somar(pagos, 'valorReal'),
        pendente: somar(pendentes, 'valorPrevisto'),
        quantidade: lista.length,
        quantidadePendente: pendentes.length,
      };
    };

    return { mesReferencia: chave, saidas: bloco('Saída'), entradas: bloco('Entrada') };
  }

  return {
    criarRecorrencia,
    listarRecorrencias,
    obterRecorrencia,
    atualizarRecorrencia,
    excluirRecorrencia,
    gerarMes,
    garantirMes,
    listarLancamentos,
    marcarPago,
    totalComprometido,
    resumoMes,
  };
}

module.exports = { criarServicoRecorrencias, ErroRegra, CATEGORIAS, TIPOS, FREQUENCIAS };
