// Testes do serviço de recorrências — rodar com `npm test` (node:test).
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { criarServicoRecorrencias, ErroRegra } = require('../services/recorrencias');
const { criarRepositorioRecorrencias } = require('../repositories/recorrencias-repository');
const { criarServidor } = require('../server');

// Cada teste roda contra um banco SQLite temporário próprio, apagado ao
// final — nunca toca o banco de desenvolvimento (data/finfam.db).
function novoServico(t) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'finfam-teste-'));
  const repositorio = criarRepositorioRecorrencias(path.join(pasta, 'teste.db'));
  t.after(() => {
    repositorio.fechar();
    fs.rmSync(pasta, { recursive: true, force: true });
  });
  return criarServicoRecorrencias(repositorio);
}

const aluguel = {
  descricao: 'Aluguel', categoria: 'Moradia', tipo: 'Saída', valor: 1800, dia: 10,
};
const luz = {
  descricao: 'Conta de luz', categoria: 'Luz', tipo: 'Saída', valor: 220.5, dia: 31,
};
const salario = {
  descricao: 'Salário', categoria: 'Outro', tipo: 'Entrada', valor: 7300, dia: 5,
};

test('cria recorrência válida com padrões (ativo, obs vazia)', (t) => {
  const s = novoServico(t);
  const r = s.criarRecorrencia(aluguel);
  assert.equal(r.descricao, 'Aluguel');
  assert.equal(r.ativo, true);
  assert.equal(r.obs, '');
  assert.ok(r.id);
});

test('validações: descrição, valor, dia, categoria e tipo', (t) => {
  const s = novoServico(t);
  const invalidos = [
    { ...aluguel, descricao: '  ' },
    { ...aluguel, valor: 0 },
    { ...aluguel, valor: -10 },
    { ...aluguel, dia: 0 },
    { ...aluguel, dia: 32 },
    { ...aluguel, dia: 10.5 },
    { ...aluguel, categoria: 'Mercado' },
    { ...aluguel, tipo: 'Transferência' },
  ];
  for (const dados of invalidos) {
    assert.throws(() => s.criarRecorrencia(dados), ErroRegra, JSON.stringify(dados));
  }
  assert.equal(s.listarRecorrencias().length, 0);
});

test('gerar mês cria lançamentos previstos das recorrências ativas', (t) => {
  const s = novoServico(t);
  s.criarRecorrencia(aluguel);
  s.criarRecorrencia({ ...luz, ativo: false });
  const resultado = s.gerarMes(2027, 1);
  assert.equal(resultado.criados.length, 1);
  assert.equal(resultado.criados[0].status, 'previsto');
  assert.equal(resultado.criados[0].valorPrevisto, 1800);
  assert.equal(resultado.criados[0].dataVencimento, '2027-01-10');
});

test('gerar o mesmo mês duas vezes não duplica (idempotente)', (t) => {
  const s = novoServico(t);
  s.criarRecorrencia(aluguel);
  s.criarRecorrencia(luz);
  const primeira = s.gerarMes(2027, 1);
  const segunda = s.gerarMes(2027, 1);
  assert.equal(primeira.criados.length, 2);
  assert.equal(segunda.criados.length, 0);
  assert.equal(segunda.jaExistiam, 2);
  assert.equal(s.listarLancamentos({ ano: 2027, mes: 1 }).length, 2);
});

test('garantir mês gera e devolve lançamentos + resumo, respeitando vigência', (t) => {
  const s = novoServico(t);
  // Empréstimo mensal com vigência: só março a maio de 2027.
  s.criarRecorrencia({
    descricao: 'Empréstimo', categoria: 'Outro', tipo: 'Saída', valor: 850,
    dia: 15, frequencia: 'mensal', dataInicio: '2027-03-01', dataFim: '2027-05-15',
  });
  s.criarRecorrencia({
    descricao: 'Feira', categoria: 'Outro', tipo: 'Saída', valor: 200,
    dia: 1, frequencia: 'semanal', dataInicio: '2027-01-01',
  });

  // Mês antes da vigência do empréstimo: só a feira semanal aparece.
  const janeiro = s.garantirMes(2027, 1);
  assert.ok(janeiro.lancamentos.length > 1);
  assert.ok(janeiro.lancamentos.every((l) => l.descricao === 'Feira'));
  assert.equal(janeiro.resumo.saidas.quantidade, janeiro.lancamentos.length);

  // Dentro da vigência, o empréstimo entra; garantir de novo não duplica.
  const abril = s.garantirMes(2027, 4);
  assert.equal(
    abril.lancamentos.filter((l) => l.descricao === 'Empréstimo').length, 1,
  );
  const abrilDeNovo = s.garantirMes(2027, 4);
  assert.equal(abrilDeNovo.geracao.criados, 0);
  assert.equal(abrilDeNovo.lancamentos.length, abril.lancamentos.length);

  // Depois do fim da vigência, empréstimo não gera mais.
  const junho = s.garantirMes(2027, 6);
  assert.ok(junho.lancamentos.every((l) => l.descricao !== 'Empréstimo'));

  assert.throws(() => s.garantirMes(2027, 13), ErroRegra);
});

test('mês curto: dia 31 em fevereiro cai no último dia do mês', (t) => {
  const s = novoServico(t);
  s.criarRecorrencia(luz); // dia 31
  const fev2027 = s.gerarMes(2027, 2).criados[0]; // 2027 não é bissexto
  assert.equal(fev2027.dataVencimento, '2027-02-28');
  const fev2028 = s.gerarMes(2028, 2).criados[0]; // 2028 é bissexto
  assert.equal(fev2028.dataVencimento, '2028-02-29');
  const abr = s.gerarMes(2027, 4).criados[0];
  assert.equal(abr.dataVencimento, '2027-04-30');
});

test('previsto x pago: marcar pago aceita valor real diferente', (t) => {
  const s = novoServico(t);
  s.criarRecorrencia(luz); // previsto 220,50
  const lancamento = s.gerarMes(2027, 1).criados[0];
  const pago = s.marcarPago(lancamento.id, { valorReal: 198.73, dataPagamento: '2027-01-30' });
  assert.equal(pago.status, 'pago');
  assert.equal(pago.valorPrevisto, 220.5);
  assert.equal(pago.valorReal, 198.73);
  assert.equal(pago.dataPagamento, '2027-01-30');
});

test('marcar pago sem valor real usa o previsto; pagar de novo dá erro', (t) => {
  const s = novoServico(t);
  s.criarRecorrencia(aluguel);
  const lancamento = s.gerarMes(2027, 1).criados[0];
  const pago = s.marcarPago(lancamento.id);
  assert.equal(pago.valorReal, 1800);
  assert.throws(() => s.marcarPago(lancamento.id), /já está marcado como pago/);
  assert.throws(() => s.marcarPago('id-inexistente'), ErroRegra);
});

test('pausar ou excluir recorrência não apaga lançamentos já gerados', (t) => {
  const s = novoServico(t);
  const r = s.criarRecorrencia(aluguel);
  s.gerarMes(2027, 1);

  s.atualizarRecorrencia(r.id, { ativo: false });
  assert.equal(s.listarLancamentos({ ano: 2027, mes: 1 }).length, 1);
  // Pausada, não gera o mês seguinte.
  assert.equal(s.gerarMes(2027, 2).criados.length, 0);

  const resultado = s.excluirRecorrencia(r.id);
  assert.equal(resultado.lancamentosMantidos, 1);
  assert.equal(s.listarLancamentos({ ano: 2027, mes: 1 }).length, 1);
});

test('editar recorrência vale daqui para frente, sem mexer no já gerado', (t) => {
  const s = novoServico(t);
  const r = s.criarRecorrencia(aluguel);
  s.gerarMes(2027, 1);
  s.atualizarRecorrencia(r.id, { valor: 1900 });
  assert.equal(s.listarLancamentos({ ano: 2027, mes: 1 })[0].valorPrevisto, 1800);
  assert.equal(s.gerarMes(2027, 2).criados[0].valorPrevisto, 1900);
});

test('total mensal comprometido soma só as ativas, por tipo', (t) => {
  const s = novoServico(t);
  s.criarRecorrencia(aluguel);                    // saída 1800
  s.criarRecorrencia(luz);                        // saída 220,50
  s.criarRecorrencia(salario);                    // entrada 7300
  s.criarRecorrencia({ ...luz, descricao: 'Internet antiga', ativo: false });
  const total = s.totalComprometido();
  assert.equal(total.recorrenciasAtivas, 3);
  assert.equal(total.saidasPrevistas, 2020.5);
  assert.equal(total.entradasPrevistas, 7300);
  assert.equal(total.saldoPrevisto, 5279.5);
});

test('resumo do mês: previsto, pago (valor real) e pendente', (t) => {
  const s = novoServico(t);
  s.criarRecorrencia(aluguel);
  s.criarRecorrencia(luz);
  s.criarRecorrencia(salario);
  const { criados } = s.gerarMes(2027, 1);
  const luzGerada = criados.find((l) => l.descricao === 'Conta de luz');
  s.marcarPago(luzGerada.id, { valorReal: 198.73 });

  const resumo = s.resumoMes(2027, 1);
  assert.deepEqual(resumo.saidas, {
    previsto: 2020.5, pago: 198.73, pendente: 1800,
    quantidade: 2, quantidadePendente: 1,
  });
  assert.deepEqual(resumo.entradas, {
    previsto: 7300, pago: 0, pendente: 7300,
    quantidade: 1, quantidadePendente: 1,
  });
});

test('mês inválido é recusado com erro de regra', (t) => {
  const s = novoServico(t);
  assert.throws(() => s.gerarMes(2027, 13), ErroRegra);
  assert.throws(() => s.resumoMes(2027, 0), ErroRegra);
});

test('HTTP: fluxo completo e erro de regra em português', async (t) => {
  const servidor = criarServidor(novoServico(t));
  await new Promise((resolve) => servidor.listen(0, '127.0.0.1', resolve));
  t.after(() => servidor.close());
  const base = `http://127.0.0.1:${servidor.address().port}`;

  const criada = await fetch(`${base}/api/recorrencias`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(luz),
  });
  assert.equal(criada.status, 201);

  const invalida = await fetch(`${base}/api/recorrencias`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...luz, dia: 32 }),
  });
  assert.equal(invalida.status, 400);
  const erro = await invalida.json();
  assert.match(erro.erro.mensagem, /entre 1 e 31/);

  // Garantir o mês gera e já devolve lançamentos + resumo, numa chamada.
  const garantido = await (await fetch(`${base}/api/lancamentos/garantir-mes`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ano: 2027, mes: 2 }),
  })).json();
  assert.equal(garantido.mesReferencia, '2027-02');
  assert.equal(garantido.geracao.criados, 1);
  assert.equal(garantido.lancamentos[0].dataVencimento, '2027-02-28');
  assert.equal(garantido.resumo.saidas.pendente, 220.5);

  // Garantir de novo (voltar ao mesmo mês) não duplica.
  const deNovo = await (await fetch(`${base}/api/lancamentos/garantir-mes`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ano: 2027, mes: 2 }),
  })).json();
  assert.equal(deNovo.geracao.criados, 0);
  assert.equal(deNovo.geracao.jaExistiam, 1);
  assert.equal(deNovo.lancamentos.length, 1);

  const resumo = await (await fetch(`${base}/api/lancamentos/resumo?ano=2027&mes=2`)).json();
  assert.equal(resumo.saidas.pendente, 220.5);
});

test('persistência: fechar e reabrir o banco mantém os dados', (t) => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'finfam-teste-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  const caminho = path.join(pasta, 'teste.db');

  const repo1 = criarRepositorioRecorrencias(caminho);
  const s1 = criarServicoRecorrencias(repo1);
  s1.criarRecorrencia(aluguel);
  const lancamento = s1.gerarMes(2027, 1).criados[0];
  s1.marcarPago(lancamento.id, { valorReal: 1750 });
  repo1.fechar();

  const repo2 = criarRepositorioRecorrencias(caminho);
  t.after(() => repo2.fechar());
  const s2 = criarServicoRecorrencias(repo2);
  assert.equal(s2.listarRecorrencias().length, 1);
  const relidos = s2.listarLancamentos({ ano: 2027, mes: 1 });
  assert.equal(relidos.length, 1);
  assert.equal(relidos[0].status, 'pago');
  assert.equal(relidos[0].valorReal, 1750);
  // E a idempotência continua valendo depois de reabrir.
  assert.equal(s2.gerarMes(2027, 1).criados.length, 0);
});

test('padrões novos: frequencia mensal, dataInicio hoje, dataFim nula', (t) => {
  const s = novoServico(t);
  const r = s.criarRecorrencia(aluguel);
  assert.equal(r.frequencia, 'mensal');
  assert.equal(r.dataInicio, new Date().toISOString().slice(0, 10));
  assert.equal(r.dataFim, null);
});

test('validações novas: frequência, datas e vigência invertida', (t) => {
  const s = novoServico(t);
  const invalidos = [
    { ...aluguel, frequencia: 'diária' },
    { ...aluguel, frequencia: 'Mensal' },
    { ...aluguel, dataInicio: '10/01/2027' },
    { ...aluguel, dataInicio: '2027-02-31' },
    { ...aluguel, dataInicio: '2027-13-01' },
    { ...aluguel, dataFim: 'ontem' },
    { ...aluguel, dataInicio: '2027-06-01', dataFim: '2027-05-31' },
  ];
  for (const dados of invalidos) {
    assert.throws(() => s.criarRecorrencia(dados), ErroRegra, JSON.stringify(dados));
  }
  assert.equal(s.listarRecorrencias().length, 0);
  // dataFim igual a dataInicio é vigência válida (uma ocorrência).
  const r = s.criarRecorrencia({
    ...aluguel, dataInicio: '2027-03-10', dataFim: '2027-03-10',
  });
  assert.equal(s.gerarMes(2027, 3).criados.length, 1);
  assert.equal(r.dataFim, '2027-03-10');
});

test('semanal gera várias ocorrências no mês, sem duplicar ao gerar de novo', (t) => {
  const s = novoServico(t);
  s.criarRecorrencia({
    descricao: 'Feira', categoria: 'Outro', tipo: 'Saída', valor: 150,
    dia: 2, frequencia: 'semanal', dataInicio: '2027-01-02',
  });
  const primeira = s.gerarMes(2027, 1);
  assert.deepEqual(
    primeira.criados.map((l) => l.dataVencimento),
    ['2027-01-02', '2027-01-09', '2027-01-16', '2027-01-23', '2027-01-30'],
  );
  const segunda = s.gerarMes(2027, 1);
  assert.equal(segunda.criados.length, 0);
  assert.equal(segunda.jaExistiam, 5);
  // Fevereiro continua a contagem a partir de dataInicio (06, 13, 20, 27).
  assert.deepEqual(
    s.gerarMes(2027, 2).criados.map((l) => l.dataVencimento),
    ['2027-02-06', '2027-02-13', '2027-02-20', '2027-02-27'],
  );
});

test('quinzenal gera de 14 em 14 dias a partir de dataInicio', (t) => {
  const s = novoServico(t);
  s.criarRecorrencia({
    descricao: 'Faxina', categoria: 'Moradia', tipo: 'Saída', valor: 200,
    dia: 5, frequencia: 'quinzenal', dataInicio: '2027-01-05',
  });
  assert.deepEqual(
    s.gerarMes(2027, 1).criados.map((l) => l.dataVencimento),
    ['2027-01-05', '2027-01-19'],
  );
  assert.deepEqual(
    s.gerarMes(2027, 2).criados.map((l) => l.dataVencimento),
    ['2027-02-02', '2027-02-16'],
  );
});

test('bimestral/trimestral/semestral/anual só geram nos meses certos', (t) => {
  const s = novoServico(t);
  const base = { categoria: 'Outro', tipo: 'Saída', valor: 100, dia: 15, dataInicio: '2027-01-15' };
  s.criarRecorrencia({ ...base, descricao: 'Bimestral', frequencia: 'bimestral' });
  s.criarRecorrencia({ ...base, descricao: 'Trimestral', frequencia: 'trimestral' });
  s.criarRecorrencia({ ...base, descricao: 'Semestral', frequencia: 'semestral' });
  s.criarRecorrencia({ ...base, descricao: 'Anual', frequencia: 'anual' });

  const nomes = (ano, mes) => s.gerarMes(ano, mes).criados
    .map((l) => l.descricao).sort();
  assert.deepEqual(nomes(2027, 1), ['Anual', 'Bimestral', 'Semestral', 'Trimestral']);
  assert.deepEqual(nomes(2027, 2), []);
  assert.deepEqual(nomes(2027, 3), ['Bimestral']);
  assert.deepEqual(nomes(2027, 4), ['Trimestral']);
  assert.deepEqual(nomes(2027, 7), ['Bimestral', 'Semestral', 'Trimestral']);
  assert.deepEqual(nomes(2028, 1), ['Anual', 'Bimestral', 'Semestral', 'Trimestral']);
});

test('anual com início dia 31 tem clamp em mês curto', (t) => {
  const s = novoServico(t);
  s.criarRecorrencia({
    descricao: 'Seguro', categoria: 'Outro', tipo: 'Saída', valor: 1200,
    dia: 31, frequencia: 'semestral', dataInicio: '2027-08-31',
  });
  // +6 meses cai em fevereiro: 31 vira 28 (2028 é bissexto: 29).
  assert.equal(s.gerarMes(2028, 2).criados[0].dataVencimento, '2028-02-29');
  assert.equal(s.gerarMes(2028, 8).criados[0].dataVencimento, '2028-08-31');
});

test('nada é gerado antes de dataInicio nem depois de dataFim', (t) => {
  const s = novoServico(t);
  s.criarRecorrencia({
    ...aluguel, dataInicio: '2027-03-15', dataFim: '2027-05-10',
  }); // mensal, dia 10
  assert.equal(s.gerarMes(2027, 2).criados.length, 0); // antes do início
  assert.equal(s.gerarMes(2027, 3).criados.length, 0); // dia 10 < 15/03
  assert.equal(s.gerarMes(2027, 4).criados.length, 1);
  assert.equal(s.gerarMes(2027, 5).criados.length, 1); // 10/05 = dataFim
  assert.equal(s.gerarMes(2027, 6).criados.length, 0); // depois do fim
});

test('empréstimo mensal com vigência gera só dentro do prazo', (t) => {
  const s = novoServico(t);
  s.criarRecorrencia({
    descricao: 'Empréstimo', categoria: 'Outro', tipo: 'Saída', valor: 850,
    dia: 15, frequencia: 'mensal',
    dataInicio: '2027-02-15', dataFim: '2027-07-15',
  });
  assert.equal(s.gerarMes(2027, 1).criados.length, 0);
  for (const mes of [2, 3, 4, 5, 6, 7]) {
    const { criados } = s.gerarMes(2027, mes);
    assert.equal(criados.length, 1, `mês ${mes}`);
    assert.equal(criados[0].dataVencimento, `2027-0${mes}-15`);
  }
  assert.equal(s.gerarMes(2027, 8).criados.length, 0);
  // Gerar de novo um mês da vigência não duplica.
  assert.equal(s.gerarMes(2027, 4).jaExistiam, 1);
});

test('semanal respeita dataFim no meio do mês', (t) => {
  const s = novoServico(t);
  s.criarRecorrencia({
    descricao: 'Feira', categoria: 'Outro', tipo: 'Saída', valor: 150,
    dia: 2, frequencia: 'semanal',
    dataInicio: '2027-01-02', dataFim: '2027-01-20',
  });
  assert.deepEqual(
    s.gerarMes(2027, 1).criados.map((l) => l.dataVencimento),
    ['2027-01-02', '2027-01-09', '2027-01-16'],
  );
  assert.equal(s.gerarMes(2027, 2).criados.length, 0);
});

test('atualizar frequência e vigência vale daqui para frente', (t) => {
  const s = novoServico(t);
  const r = s.criarRecorrencia({ ...aluguel, dataInicio: '2027-01-01' });
  s.gerarMes(2027, 1);
  const atualizada = s.atualizarRecorrencia(r.id, {
    frequencia: 'anual', dataFim: '2027-12-31',
  });
  assert.equal(atualizada.frequencia, 'anual');
  assert.equal(atualizada.dataFim, '2027-12-31');
  // Limpar dataFim com texto vazio volta a vigência aberta.
  assert.equal(s.atualizarRecorrencia(r.id, { dataFim: '' }).dataFim, null);
  assert.throws(
    () => s.atualizarRecorrencia(r.id, { dataInicio: '2028-01-01', dataFim: '2027-01-01' }),
    ErroRegra,
  );
});

test('total comprometido converte frequência para equivalente mensal', (t) => {
  const s = novoServico(t);
  s.criarRecorrencia({
    descricao: 'Feira', categoria: 'Outro', tipo: 'Saída', valor: 120,
    dia: 2, frequencia: 'semanal', dataInicio: '2027-01-02',
  }); // 120 * 52/12 = 520/mês
  s.criarRecorrencia({
    descricao: 'Seguro', categoria: 'Outro', tipo: 'Saída', valor: 1200,
    dia: 15, frequencia: 'anual', dataInicio: '2027-01-15',
  }); // 1200 / 12 = 100/mês
  s.criarRecorrencia(aluguel); // mensal 1800
  const total = s.totalComprometido();
  assert.equal(total.saidasPrevistas, 2420);
  assert.equal(total.recorrenciasAtivas, 3);
});

test('HTTP: cria com frequência/vigência e devolve os campos novos', async (t) => {
  const servidor = criarServidor(novoServico(t));
  await new Promise((resolve) => servidor.listen(0, '127.0.0.1', resolve));
  t.after(() => servidor.close());
  const base = `http://127.0.0.1:${servidor.address().port}`;

  const resposta = await fetch(`${base}/api/recorrencias`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      descricao: 'Empréstimo', categoria: 'Outro', tipo: 'Saída', valor: 850,
      dia: 15, frequencia: 'mensal',
      dataInicio: '2027-02-15', dataFim: '2027-07-15',
    }),
  });
  assert.equal(resposta.status, 201);
  const { recorrencia } = await resposta.json();
  assert.equal(recorrencia.frequencia, 'mensal');
  assert.equal(recorrencia.dataInicio, '2027-02-15');
  assert.equal(recorrencia.dataFim, '2027-07-15');

  const invalida = await fetch(`${base}/api/recorrencias`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      ...aluguel, dataInicio: '2027-06-01', dataFim: '2027-01-01',
    }),
  });
  assert.equal(invalida.status, 400);
  assert.match((await invalida.json()).erro.mensagem, /data de fim/);
});

test('migração: banco no formato antigo abre e ganha os campos novos', (t) => {
  const { DatabaseSync } = require('node:sqlite');
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'finfam-teste-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  const caminho = path.join(pasta, 'antigo.db');

  // Banco exatamente como o protótipo anterior criava.
  const antigo = new DatabaseSync(caminho);
  antigo.exec(`
    CREATE TABLE recorrencias (
      id TEXT PRIMARY KEY, descricao TEXT NOT NULL, categoria TEXT NOT NULL,
      tipo TEXT NOT NULL CHECK (tipo IN ('Entrada', 'Saída')),
      valor REAL NOT NULL CHECK (valor > 0),
      dia INTEGER NOT NULL CHECK (dia BETWEEN 1 AND 31),
      ativo INTEGER NOT NULL DEFAULT 1, obs TEXT NOT NULL DEFAULT '',
      criado_em TEXT NOT NULL
    );
    CREATE TABLE lancamentos (
      id TEXT PRIMARY KEY, recorrencia_id TEXT NOT NULL,
      descricao TEXT NOT NULL, categoria TEXT NOT NULL,
      tipo TEXT NOT NULL CHECK (tipo IN ('Entrada', 'Saída')),
      valor_previsto REAL NOT NULL, valor_real REAL,
      status TEXT NOT NULL CHECK (status IN ('previsto', 'pago')),
      data_vencimento TEXT NOT NULL, data_pagamento TEXT,
      mes_referencia TEXT NOT NULL, forma TEXT NOT NULL, vinculo TEXT NOT NULL,
      UNIQUE (recorrencia_id, mes_referencia)
    );
    INSERT INTO recorrencias VALUES
      ('r1', 'Aluguel', 'Moradia', 'Saída', 1800, 10, 1, '', '2026-12-22T20:00:00.000Z');
    INSERT INTO lancamentos VALUES
      ('l1', 'r1', 'Aluguel', 'Moradia', 'Saída', 1800, 1750, 'pago',
       '2027-01-10', '2027-01-09', '2027-01', 'Auto', 'Recorrência');
  `);
  antigo.close();

  const repositorio = criarRepositorioRecorrencias(caminho);
  t.after(() => repositorio.fechar());
  const s = criarServicoRecorrencias(repositorio);

  const [r] = s.listarRecorrencias();
  assert.equal(r.frequencia, 'mensal');
  assert.equal(r.dataInicio, '2026-12-22'); // veio da data de criação
  assert.equal(r.dataFim, null);

  // Histórico preservado e idempotência continua valendo no mês antigo.
  const relidos = s.listarLancamentos({ ano: 2027, mes: 1 });
  assert.equal(relidos.length, 1);
  assert.equal(relidos[0].status, 'pago');
  assert.equal(s.gerarMes(2027, 1).criados.length, 0);
  // E o mês seguinte gera normalmente já no formato novo.
  assert.equal(s.gerarMes(2027, 2).criados.length, 1);

  // Reabrir o banco migrado não quebra (migração idempotente).
  repositorio.fechar();
  const repo2 = criarRepositorioRecorrencias(caminho);
  t.after(() => repo2.fechar());
  assert.equal(criarServicoRecorrencias(repo2).listarRecorrencias().length, 1);
});
