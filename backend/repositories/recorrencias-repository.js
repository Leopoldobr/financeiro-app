// FinFam — repositório de recorrências (SQLite via node:sqlite, embutido
// no Node 24; zero dependências externas).
//
// Esta é a única camada que conhece SQL. O serviço
// (services/recorrencias.js) fala com este repositório em objetos comuns;
// trocar SQLite por outro banco depois significa reescrever só este arquivo.
//
// A idempotência da geração do mês é garantida também no banco pela chave
// única (recorrencia_id, data_vencimento) da tabela lancamentos — assim
// uma recorrência semanal pode ter várias ocorrências no mesmo mês sem
// duplicar ao gerar de novo. Bancos antigos, com a chave
// (recorrencia_id, mes_referencia), são migrados na abertura.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS recorrencias (
  id          TEXT PRIMARY KEY,
  descricao   TEXT NOT NULL,
  categoria   TEXT NOT NULL,
  tipo        TEXT NOT NULL CHECK (tipo IN ('Entrada', 'Saída')),
  valor       REAL NOT NULL CHECK (valor > 0),
  dia         INTEGER NOT NULL CHECK (dia BETWEEN 1 AND 31),
  frequencia  TEXT NOT NULL DEFAULT 'mensal',
  data_inicio TEXT,
  quantidade_ocorrencias INTEGER,
  ativo       INTEGER NOT NULL DEFAULT 1,
  obs         TEXT NOT NULL DEFAULT '',
  criado_em   TEXT NOT NULL
);

-- Sem chave estrangeira de propósito: excluir uma recorrência NÃO apaga
-- os lançamentos já gerados (histórico), regra do serviço.
CREATE TABLE IF NOT EXISTS lancamentos (
  id              TEXT PRIMARY KEY,
  recorrencia_id  TEXT NOT NULL,
  descricao       TEXT NOT NULL,
  categoria       TEXT NOT NULL,
  tipo            TEXT NOT NULL CHECK (tipo IN ('Entrada', 'Saída')),
  valor_previsto  REAL NOT NULL,
  valor_real      REAL,
  status          TEXT NOT NULL CHECK (status IN ('previsto', 'pago')),
  data_vencimento TEXT NOT NULL,
  data_pagamento  TEXT,
  mes_referencia  TEXT NOT NULL,
  forma           TEXT NOT NULL,
  vinculo         TEXT NOT NULL,
  UNIQUE (recorrencia_id, data_vencimento)
);
`;

// --- Migração: data_fim -> quantidade_ocorrencias -------------------
// Bancos criados até 2026-12-23 tinham data_fim (data de encerramento).
// A pedido do dono do produto, o fim da recorrência passou a ser o
// número de repetições. Na abertura, cada data_fim preenchida vira a
// quantidade equivalente de ocorrências dentro da vigência antiga
// [data_inicio, data_fim], contada pela frequência — assim um
// empréstimo mensal de fev a jul vira "6x" e continua gerando
// exatamente os mesmos meses. Depois da conversão a coluna data_fim é
// removida. Histórico já gerado não é tocado.
//
// A contagem abaixo espelha as regras de ocorrência do serviço
// (services/recorrencias.js) só para esta conversão única; a regra de
// geração continua morando no serviço.

const PASSO_DIAS_MIGRACAO = { semanal: 7, quinzenal: 14 };
const PASSO_MESES_MIGRACAO = { bimestral: 2, trimestral: 3, semestral: 6, anual: 12 };

function dataDoMesMigracao(ano, mes, dia) {
  const ultimoDia = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const mm = String(mes).padStart(2, '0');
  const dd = String(Math.min(dia, ultimoDia)).padStart(2, '0');
  return `${ano}-${mm}-${dd}`;
}

// Quantas ocorrências caem em [dataInicio, dataFim], inclusive.
function contarOcorrenciasAte(r, dataFim) {
  if (!r.data_inicio || dataFim < r.data_inicio) return 0;

  if (PASSO_DIAS_MIGRACAO[r.frequencia]) {
    const dias = Math.round(
      (Date.parse(`${dataFim}T00:00:00Z`) - Date.parse(`${r.data_inicio}T00:00:00Z`)) / 86400000,
    );
    return Math.floor(dias / PASSO_DIAS_MIGRACAO[r.frequencia]) + 1;
  }

  if (r.frequencia === 'mensal' || !PASSO_MESES_MIGRACAO[r.frequencia]) {
    // Mensal: uma por mês no campo dia (clamp em mês curto), só dentro
    // da vigência. Frequência desconhecida cai aqui como mensal.
    let [ano, mes] = r.data_inicio.split('-').map(Number);
    let total = 0;
    for (;;) {
      const data = dataDoMesMigracao(ano, mes, r.dia);
      if (data > dataFim && data.slice(0, 7) > dataFim.slice(0, 7)) break;
      if (data >= r.data_inicio && data <= dataFim) total += 1;
      mes += 1;
      if (mes === 13) { mes = 1; ano += 1; }
      if (ano > 9999) break;
    }
    return total;
  }

  // Bimestral/trimestral/semestral/anual: a partir de data_inicio
  // somando o período em meses, com clamp de fim de mês.
  const passo = PASSO_MESES_MIGRACAO[r.frequencia];
  const [anoInicio, mesInicio, diaInicio] = r.data_inicio.split('-').map(Number);
  let total = 0;
  for (let k = 0; ; k += 1) {
    const meses = (mesInicio - 1) + k * passo;
    const ano = anoInicio + Math.floor(meses / 12);
    const mes = (meses % 12) + 1;
    if (ano > 9999) break;
    const data = dataDoMesMigracao(ano, mes, diaInicio);
    if (data > dataFim) break;
    total += 1;
  }
  return total;
}

// Migração de bancos antigos: campos de frequência/início, conversão
// de data_fim para quantidade_ocorrencias e chave única por data de
// vencimento. Idempotente: rodar de novo em banco já migrado não faz
// nada.
function migrar(db) {
  const colunas = db.prepare('PRAGMA table_info(recorrencias)').all()
    .map((c) => c.name);
  if (!colunas.includes('frequencia')) {
    db.exec("ALTER TABLE recorrencias ADD COLUMN frequencia TEXT NOT NULL DEFAULT 'mensal'");
  }
  if (!colunas.includes('data_inicio')) {
    db.exec('ALTER TABLE recorrencias ADD COLUMN data_inicio TEXT');
  }
  if (!colunas.includes('quantidade_ocorrencias')) {
    db.exec('ALTER TABLE recorrencias ADD COLUMN quantidade_ocorrencias INTEGER');
  }
  // Recorrências antigas: vigência começa na data em que foram criadas.
  db.exec(`
    UPDATE recorrencias
    SET data_inicio = substr(criado_em, 1, 10)
    WHERE data_inicio IS NULL OR data_inicio = ''
  `);

  if (colunas.includes('data_fim')) {
    const comFim = db.prepare(
      'SELECT * FROM recorrencias WHERE data_fim IS NOT NULL AND data_fim != \'\'',
    ).all();
    const converter = db.prepare(
      'UPDATE recorrencias SET quantidade_ocorrencias = ? WHERE id = ?',
    );
    const pausar = db.prepare(
      'UPDATE recorrencias SET ativo = 0 WHERE id = ?',
    );
    for (const r of comFim) {
      if (r.quantidade_ocorrencias !== null && r.quantidade_ocorrencias !== undefined) {
        continue; // quantidade já definida vence; data_fim é descartada
      }
      const quantidade = contarOcorrenciasAte(r, r.data_fim);
      if (quantidade > 0) {
        converter.run(quantidade, r.id);
      } else {
        // Nenhuma ocorrência caía na vigência antiga (ex.: mensal dia
        // 10, início dia 15 e fim dia 20 do mesmo mês): a recorrência
        // nunca gerou nem geraria. Pausa para preservar esse
        // comportamento sem inventar uma quantidade.
        pausar.run(r.id);
      }
    }
    db.exec('ALTER TABLE recorrencias DROP COLUMN data_fim');
  }

  const tabela = db.prepare(
    "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'lancamentos'",
  ).get();
  if (tabela && /UNIQUE\s*\(\s*recorrencia_id\s*,\s*mes_referencia\s*\)/i.test(tabela.sql)) {
    // Troca a chave única antiga (por mês) pela nova (por data da
    // ocorrência), preservando todos os lançamentos já gerados.
    db.exec(`
      BEGIN;
      CREATE TABLE lancamentos_nova (
        id              TEXT PRIMARY KEY,
        recorrencia_id  TEXT NOT NULL,
        descricao       TEXT NOT NULL,
        categoria       TEXT NOT NULL,
        tipo            TEXT NOT NULL CHECK (tipo IN ('Entrada', 'Saída')),
        valor_previsto  REAL NOT NULL,
        valor_real      REAL,
        status          TEXT NOT NULL CHECK (status IN ('previsto', 'pago')),
        data_vencimento TEXT NOT NULL,
        data_pagamento  TEXT,
        mes_referencia  TEXT NOT NULL,
        forma           TEXT NOT NULL,
        vinculo         TEXT NOT NULL,
        UNIQUE (recorrencia_id, data_vencimento)
      );
      INSERT OR IGNORE INTO lancamentos_nova
        SELECT id, recorrencia_id, descricao, categoria, tipo,
               valor_previsto, valor_real, status, data_vencimento,
               data_pagamento, mes_referencia, forma, vinculo
        FROM lancamentos;
      DROP TABLE lancamentos;
      ALTER TABLE lancamentos_nova RENAME TO lancamentos;
      COMMIT;
    `);
  }
}

function linhaParaRecorrencia(linha) {
  if (!linha) return null;
  return {
    id: linha.id,
    descricao: linha.descricao,
    categoria: linha.categoria,
    tipo: linha.tipo,
    valor: linha.valor,
    dia: linha.dia,
    frequencia: linha.frequencia || 'mensal',
    dataInicio: linha.data_inicio,
    quantidadeOcorrencias: linha.quantidade_ocorrencias ?? null,
    ativo: linha.ativo === 1,
    obs: linha.obs,
    criadoEm: linha.criado_em,
  };
}

function linhaParaLancamento(linha) {
  if (!linha) return null;
  return {
    id: linha.id,
    recorrenciaId: linha.recorrencia_id,
    descricao: linha.descricao,
    categoria: linha.categoria,
    tipo: linha.tipo,
    valorPrevisto: linha.valor_previsto,
    valorReal: linha.valor_real,
    status: linha.status,
    dataVencimento: linha.data_vencimento,
    dataPagamento: linha.data_pagamento,
    mesReferencia: linha.mes_referencia,
    forma: linha.forma,
    vinculo: linha.vinculo,
  };
}

// caminhoBanco: arquivo .db (criado se não existir) ou ':memory:'.
function criarRepositorioRecorrencias(caminhoBanco) {
  if (caminhoBanco !== ':memory:') {
    fs.mkdirSync(path.dirname(path.resolve(caminhoBanco)), { recursive: true });
  }
  const db = new DatabaseSync(caminhoBanco);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec(SCHEMA);
  migrar(db);

  return {
    inserirRecorrencia(r) {
      db.prepare(`
        INSERT INTO recorrencias
          (id, descricao, categoria, tipo, valor, dia, frequencia,
           data_inicio, quantidade_ocorrencias, ativo, obs, criado_em)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(r.id, r.descricao, r.categoria, r.tipo, r.valor, r.dia,
        r.frequencia, r.dataInicio, r.quantidadeOcorrencias ?? null,
        r.ativo ? 1 : 0, r.obs, r.criadoEm);
      return r;
    },

    listarRecorrencias() {
      return db.prepare('SELECT * FROM recorrencias ORDER BY criado_em, descricao')
        .all().map(linhaParaRecorrencia);
    },

    obterRecorrencia(id) {
      return linhaParaRecorrencia(
        db.prepare('SELECT * FROM recorrencias WHERE id = ?').get(id),
      );
    },

    atualizarRecorrencia(r) {
      db.prepare(`
        UPDATE recorrencias
        SET descricao = ?, categoria = ?, tipo = ?, valor = ?, dia = ?,
            frequencia = ?, data_inicio = ?, quantidade_ocorrencias = ?, ativo = ?, obs = ?
        WHERE id = ?
      `).run(r.descricao, r.categoria, r.tipo, r.valor, r.dia,
        r.frequencia, r.dataInicio, r.quantidadeOcorrencias ?? null,
        r.ativo ? 1 : 0, r.obs, r.id);
      return r;
    },

    excluirRecorrencia(id) {
      db.prepare('DELETE FROM recorrencias WHERE id = ?').run(id);
    },

    // Insere só se ainda não houver lançamento da recorrência naquela
    // data de vencimento. Retorna true se inseriu, false se já existia
    // (chave única do banco).
    inserirLancamentoSeNaoExistir(l) {
      const resultado = db.prepare(`
        INSERT OR IGNORE INTO lancamentos
          (id, recorrencia_id, descricao, categoria, tipo, valor_previsto,
           valor_real, status, data_vencimento, data_pagamento,
           mes_referencia, forma, vinculo)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(l.id, l.recorrenciaId, l.descricao, l.categoria, l.tipo,
        l.valorPrevisto, l.valorReal, l.status, l.dataVencimento,
        l.dataPagamento, l.mesReferencia, l.forma, l.vinculo);
      return resultado.changes === 1;
    },

    listarLancamentos() {
      return db.prepare('SELECT * FROM lancamentos ORDER BY data_vencimento, descricao')
        .all().map(linhaParaLancamento);
    },

    obterLancamento(id) {
      return linhaParaLancamento(
        db.prepare('SELECT * FROM lancamentos WHERE id = ?').get(id),
      );
    },

    atualizarLancamento(l) {
      db.prepare(`
        UPDATE lancamentos
        SET valor_real = ?, status = ?, data_pagamento = ?
        WHERE id = ?
      `).run(l.valorReal, l.status, l.dataPagamento, l.id);
      return l;
    },

    contarLancamentosDaRecorrencia(recorrenciaId) {
      const linha = db.prepare(
        'SELECT COUNT(*) AS total FROM lancamentos WHERE recorrencia_id = ?',
      ).get(recorrenciaId);
      return linha.total;
    },

    fechar() {
      try { db.close(); } catch { /* já fechado */ }
    },
  };
}

module.exports = { criarRepositorioRecorrencias };
