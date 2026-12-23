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

test('garantir mês gera e devolve lançamentos + resumo, respeitando repetições', (t) => {
  const s = novoServico(t);
  // Empréstimo mensal de 3 repetições a partir de março: mar, abr, mai.
  s.criarRecorrencia({
    descricao: 'Empréstimo', categoria: 'Outro', tipo: 'Saída', valor: 850,
    dia: 15, frequencia: 'mensal', dataInicio: '2027-03-01', quantidadeOcorrencias: 3,
  });
  s.criarRecorrencia({
    descricao: 'Feira', categoria: 'Outro', tipo: 'Saída', valor: 200,
    dia: 1, frequencia: 'semanal', dataInicio: '2027-01-01',
  });

  // Mês antes do início do empréstimo: só a feira semanal aparece.
  const janeiro = s.garantirMes(2027, 1);
  assert.ok(janeiro.lancamentos.length > 1);
  assert.ok(janeiro.lancamentos.every((l) => l.descricao === 'Feira'));
  assert.equal(janeiro.resumo.saidas.quantidade, janeiro.lancamentos.length);

  // Dentro das repetições, o empréstimo entra; garantir de novo não duplica.
  const abril = s.garantirMes(2027, 4);
  assert.equal(
    abril.lancamentos.filter((l) => l.descricao === 'Empréstimo').length, 1,
  );
  const abrilDeNovo = s.garantirMes(2027, 4);
  assert.equal(abrilDeNovo.geracao.criados, 0);
  assert.equal(abrilDeNovo.lancamentos.length, abril.lancamentos.length);

  // Depois da última repetição, empréstimo não gera mais.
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

test('padrões novos: frequencia mensal, dataInicio hoje, repetições sem fim', (t) => {
  const s = novoServico(t);
  const r = s.criarRecorrencia(aluguel);
  assert.equal(r.frequencia, 'mensal');
  assert.equal(r.dataInicio, new Date().toISOString().slice(0, 10));
  assert.equal(r.quantidadeOcorrencias, null);
  assert.equal('dataFim' in r, false);
});

test('validações novas: frequência, data de início e número de repetições', (t) => {
  const s = novoServico(t);
  const invalidos = [
    { ...aluguel, frequencia: 'diária' },
    { ...aluguel, frequencia: 'Mensal' },
    { ...aluguel, dataInicio: '10/01/2027' },
    { ...aluguel, dataInicio: '2027-02-31' },
    { ...aluguel, dataInicio: '2027-13-01' },
    { ...aluguel, quantidadeOcorrencias: 0 },
    { ...aluguel, quantidadeOcorrencias: -3 },
    { ...aluguel, quantidadeOcorrencias: 2.5 },
    { ...aluguel, quantidadeOcorrencias: 'doze' },
    { ...aluguel, quantidadeOcorrencias: true },
    // dataFim saiu do contrato: mandar o campo antigo é erro claro.
    { ...aluguel, dataFim: '2027-12-31' },
  ];
  for (const dados of invalidos) {
    assert.throws(() => s.criarRecorrencia(dados), ErroRegra, JSON.stringify(dados));
  }
  assert.equal(s.listarRecorrencias().length, 0);
  // Uma repetição só: gera no mês do início e nunca mais.
  const r = s.criarRecorrencia({
    ...aluguel, dataInicio: '2027-03-10', quantidadeOcorrencias: 1,
  });
  assert.equal(r.quantidadeOcorrencias, 1);
  assert.equal(s.gerarMes(2027, 3).criados.length, 1);
  assert.equal(s.gerarMes(2027, 4).criados.length, 0);
  // Vazio e null significam sem fim.
  assert.equal(s.criarRecorrencia({ ...luz, quantidadeOcorrencias: '' })
    .quantidadeOcorrencias, null);
  assert.equal(s.criarRecorrencia({ ...salario, quantidadeOcorrencias: null })
    .quantidadeOcorrencias, null);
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

test('nada é gerado antes de dataInicio nem depois da última repetição', (t) => {
  const s = novoServico(t);
  s.criarRecorrencia({
    ...aluguel, dataInicio: '2027-03-15', quantidadeOcorrencias: 2,
  }); // mensal, dia 10: ocorrências em 10/04 e 10/05
  assert.equal(s.gerarMes(2027, 2).criados.length, 0); // antes do início
  assert.equal(s.gerarMes(2027, 3).criados.length, 0); // dia 10 < 15/03
  assert.equal(s.gerarMes(2027, 4).criados.length, 1); // 1ª repetição
  assert.equal(s.gerarMes(2027, 5).criados.length, 1); // 2ª e última
  assert.equal(s.gerarMes(2027, 6).criados.length, 0); // seria a 3ª
});

test('empréstimo mensal com número de repetições gera só as parcelas', (t) => {
  const s = novoServico(t);
  s.criarRecorrencia({
    descricao: 'Empréstimo', categoria: 'Outro', tipo: 'Saída', valor: 850,
    dia: 15, frequencia: 'mensal',
    dataInicio: '2027-02-15', quantidadeOcorrencias: 6,
  });
  assert.equal(s.gerarMes(2027, 1).criados.length, 0);
  for (const mes of [2, 3, 4, 5, 6, 7]) {
    const { criados } = s.gerarMes(2027, mes);
    assert.equal(criados.length, 1, `mês ${mes}`);
    assert.equal(criados[0].dataVencimento, `2027-0${mes}-15`);
  }
  assert.equal(s.gerarMes(2027, 8).criados.length, 0);
  // Gerar de novo um mês das parcelas não duplica.
  assert.equal(s.gerarMes(2027, 4).jaExistiam, 1);
});

test('semanal respeita o número de repetições no meio do mês', (t) => {
  const s = novoServico(t);
  s.criarRecorrencia({
    descricao: 'Feira', categoria: 'Outro', tipo: 'Saída', valor: 150,
    dia: 2, frequencia: 'semanal',
    dataInicio: '2027-01-02', quantidadeOcorrencias: 3,
  });
  assert.deepEqual(
    s.gerarMes(2027, 1).criados.map((l) => l.dataVencimento),
    ['2027-01-02', '2027-01-09', '2027-01-16'],
  );
  assert.equal(s.gerarMes(2027, 2).criados.length, 0);
});

test('atualizar frequência e repetições vale daqui para frente', (t) => {
  const s = novoServico(t);
  const r = s.criarRecorrencia({ ...aluguel, dataInicio: '2027-01-01' });
  s.gerarMes(2027, 1);
  const atualizada = s.atualizarRecorrencia(r.id, {
    frequencia: 'anual', quantidadeOcorrencias: 2,
  });
  assert.equal(atualizada.frequencia, 'anual');
  assert.equal(atualizada.quantidadeOcorrencias, 2);
  // Limpar a quantidade com texto vazio volta a ser sem fim.
  assert.equal(
    s.atualizarRecorrencia(r.id, { quantidadeOcorrencias: '' }).quantidadeOcorrencias,
    null,
  );
  assert.throws(
    () => s.atualizarRecorrencia(r.id, { quantidadeOcorrencias: 0 }),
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

test('HTTP: cria com frequência/repetições e devolve os campos novos', async (t) => {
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
      dataInicio: '2027-02-15', quantidadeOcorrencias: 6,
    }),
  });
  assert.equal(resposta.status, 201);
  const { recorrencia } = await resposta.json();
  assert.equal(recorrencia.frequencia, 'mensal');
  assert.equal(recorrencia.dataInicio, '2027-02-15');
  assert.equal(recorrencia.quantidadeOcorrencias, 6);
  assert.equal('dataFim' in recorrencia, false);

  const invalida = await fetch(`${base}/api/recorrencias`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...aluguel, quantidadeOcorrencias: 0 }),
  });
  assert.equal(invalida.status, 400);
  assert.match((await invalida.json()).erro.mensagem, /número de repetições/);

  // Campo antigo dataFim: erro claro apontando o substituto.
  const campoAntigo = await fetch(`${base}/api/recorrencias`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...aluguel, dataFim: '2027-07-15' }),
  });
  assert.equal(campoAntigo.status, 400);
  assert.match((await campoAntigo.json()).erro.mensagem, /quantidadeOcorrencias/);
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
  assert.equal(r.quantidadeOcorrencias, null);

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

test('empréstimo mensal 12x gera exatamente 12 e para no 13º mês', (t) => {
  const s = novoServico(t);
  s.criarRecorrencia({
    descricao: 'Empréstimo', categoria: 'Outro', tipo: 'Saída', valor: 850,
    dia: 15, frequencia: 'mensal',
    dataInicio: '2027-02-15', quantidadeOcorrencias: 12,
  });
  let total = 0;
  for (let mes = 1; mes <= 12; mes += 1) {
    total += s.gerarMes(2027, mes).criados.length;
  }
  total += s.gerarMes(2028, 1).criados.length; // 12ª parcela
  assert.equal(total, 12);
  assert.equal(s.gerarMes(2028, 2).criados.length, 0); // seria a 13ª
  // Idempotência com limite: garantir mês já gerado não duplica.
  assert.equal(s.garantirMes(2027, 6).geracao.criados, 0);
  assert.equal(s.listarLancamentos().length, 12);
});

test('pular direto para mês distante não fura o limite de repetições', (t) => {
  const s = novoServico(t);
  s.criarRecorrencia({
    descricao: 'Empréstimo', categoria: 'Outro', tipo: 'Saída', valor: 850,
    dia: 15, frequencia: 'mensal',
    dataInicio: '2027-01-15', quantidadeOcorrencias: 3,
  });
  // Abril seria a 4ª ocorrência: não gera, mesmo sendo a primeira visita.
  assert.equal(s.garantirMes(2027, 4).lancamentos.length, 0);
  // As três primeiras continuam geráveis ao navegar por elas.
  assert.equal(s.garantirMes(2027, 3).lancamentos.length, 1);
  assert.equal(s.garantirMes(2027, 1).lancamentos.length, 1);
  assert.equal(s.garantirMes(2027, 2).lancamentos.length, 1);
  assert.equal(s.listarLancamentos().length, 3);
});

test('sem número de repetições, a recorrência continua sem fim', (t) => {
  const s = novoServico(t);
  s.criarRecorrencia({ ...aluguel, dataInicio: '2027-01-01' });
  assert.equal(s.gerarMes(2035, 6).criados.length, 1);
});

test('reduzir repetições abaixo do já gerado não apaga nem gera mais', (t) => {
  const s = novoServico(t);
  const r = s.criarRecorrencia({
    ...aluguel, dataInicio: '2027-01-01', quantidadeOcorrencias: 6,
  });
  for (const mes of [1, 2, 3, 4]) s.gerarMes(2027, mes);
  assert.equal(s.listarLancamentos().length, 4);

  // Reduz para 2, abaixo dos 4 já gerados: histórico fica, nada novo.
  s.atualizarRecorrencia(r.id, { quantidadeOcorrencias: 2 });
  assert.equal(s.gerarMes(2027, 5).criados.length, 0);
  assert.equal(s.listarLancamentos().length, 4);

  // Aumentar de novo volta a gerar, respeitando o novo limite (5 no
  // total: maio é a 5ª ocorrência e a última).
  s.atualizarRecorrencia(r.id, { quantidadeOcorrencias: 5 });
  assert.equal(s.gerarMes(2027, 5).criados.length, 1);
  assert.equal(s.gerarMes(2027, 6).criados.length, 0);
  assert.equal(s.listarLancamentos().length, 5);
});

test('migração: data_fim antiga vira número de repetições equivalente', (t) => {
  const { DatabaseSync } = require('node:sqlite');
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'finfam-teste-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  const caminho = path.join(pasta, 'com-data-fim.db');

  // Banco no formato anterior a 2026-12-23: com data_fim.
  const antigo = new DatabaseSync(caminho);
  antigo.exec(`
    CREATE TABLE recorrencias (
      id TEXT PRIMARY KEY, descricao TEXT NOT NULL, categoria TEXT NOT NULL,
      tipo TEXT NOT NULL CHECK (tipo IN ('Entrada', 'Saída')),
      valor REAL NOT NULL CHECK (valor > 0),
      dia INTEGER NOT NULL CHECK (dia BETWEEN 1 AND 31),
      frequencia TEXT NOT NULL DEFAULT 'mensal',
      data_inicio TEXT, data_fim TEXT,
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
      UNIQUE (recorrencia_id, data_vencimento)
    );
    INSERT INTO recorrencias VALUES
      ('emp', 'Empréstimo', 'Outro', 'Saída', 850, 15, 'mensal',
       '2027-02-15', '2027-07-15', 1, '', '2026-12-22T20:00:00.000Z'),
      ('feira', 'Feira', 'Outro', 'Saída', 150, 2, 'semanal',
       '2027-01-02', '2027-01-20', 1, '', '2026-12-22T20:00:00.000Z'),
      ('aluguel', 'Aluguel', 'Moradia', 'Saída', 1800, 10, 'mensal',
       '2027-01-01', NULL, 1, '', '2026-12-22T20:00:00.000Z'),
      ('nunca', 'Nunca gerou', 'Outro', 'Saída', 100, 10, 'mensal',
       '2027-03-15', '2027-03-20', 1, '', '2026-12-22T20:00:00.000Z');
    INSERT INTO lancamentos VALUES
      ('l1', 'emp', 'Empréstimo', 'Outro', 'Saída', 850, NULL, 'previsto',
       '2027-02-15', NULL, '2027-02', 'Auto', 'Recorrência');
  `);
  antigo.close();

  const repositorio = criarRepositorioRecorrencias(caminho);
  const s = criarServicoRecorrencias(repositorio);
  const porDescricao = Object.fromEntries(
    s.listarRecorrencias().map((r) => [r.descricao, r]),
  );
  // Mensal fev–jul = 6 parcelas; semanal 02, 09, 16/01 = 3; sem fim = null.
  assert.equal(porDescricao['Empréstimo'].quantidadeOcorrencias, 6);
  assert.equal(porDescricao.Feira.quantidadeOcorrencias, 3);
  assert.equal(porDescricao.Aluguel.quantidadeOcorrencias, null);
  assert.equal('dataFim' in porDescricao['Empréstimo'], false);
  // Vigência antiga sem nenhuma ocorrência: pausada, sem quantidade.
  assert.equal(porDescricao['Nunca gerou'].quantidadeOcorrencias, null);
  assert.equal(porDescricao['Nunca gerou'].ativo, false);

  // Comportamento preservado: empréstimo gera mar–jul (fev já existia)
  // e para em agosto; histórico intacto.
  for (const mes of [3, 4, 5, 6, 7]) {
    assert.equal(
      s.garantirMes(2027, mes).lancamentos
        .filter((l) => l.descricao === 'Empréstimo').length,
      1, `mês ${mes}`,
    );
  }
  assert.equal(
    s.garantirMes(2027, 8).lancamentos
      .filter((l) => l.descricao === 'Empréstimo').length,
    0,
  );
  assert.equal(s.listarLancamentos({ ano: 2027, mes: 2 })
    .filter((l) => l.descricao === 'Empréstimo').length, 1);
  repositorio.fechar();

  // Coluna antiga removida; reabrir não quebra nem reconverte.
  const conferido = new DatabaseSync(caminho);
  const colunas = conferido.prepare('PRAGMA table_info(recorrencias)').all()
    .map((c) => c.name);
  conferido.close();
  assert.ok(colunas.includes('quantidade_ocorrencias'));
  assert.equal(colunas.includes('data_fim'), false);

  const repo2 = criarRepositorioRecorrencias(caminho);
  t.after(() => repo2.fechar());
  const s2 = criarServicoRecorrencias(repo2);
  assert.equal(
    s2.listarRecorrencias().find((r) => r.descricao === 'Empréstimo')
      .quantidadeOcorrencias,
    6,
  );
});
