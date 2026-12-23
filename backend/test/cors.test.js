// Testes do servidor só-API: CORS para o front em outra origem,
// preflight, e nada de interface servida por aqui (o front é outro
// projeto). As regras em si são cobertas por recorrencias.test.js.
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { criarServicoRecorrencias } = require('../services/recorrencias');
const { criarRepositorioRecorrencias } = require('../repositories/recorrencias-repository');
const { criarServidor } = require('../server');

async function subirServidor(t, opcoes) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'finfam-teste-'));
  const repositorio = criarRepositorioRecorrencias(path.join(pasta, 'teste.db'));
  const servidor = criarServidor(criarServicoRecorrencias(repositorio), opcoes);
  await new Promise((resolve) => servidor.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    servidor.close();
    repositorio.fechar();
    fs.rmSync(pasta, { recursive: true, force: true });
  });
  return `http://127.0.0.1:${servidor.address().port}`;
}

const ORIGEM_FRONT = 'http://localhost:5173';

test('preflight OPTIONS libera a origem do front (padrão Vite)', async (t) => {
  const base = await subirServidor(t);
  const resposta = await fetch(`${base}/api/recorrencias`, {
    method: 'OPTIONS',
    headers: {
      origin: ORIGEM_FRONT,
      'access-control-request-method': 'POST',
      'access-control-request-headers': 'content-type',
    },
  });
  assert.equal(resposta.status, 204);
  assert.equal(resposta.headers.get('access-control-allow-origin'), ORIGEM_FRONT);
  assert.match(resposta.headers.get('access-control-allow-methods'), /POST/);
  assert.match(resposta.headers.get('access-control-allow-methods'), /PATCH/);
  assert.match(resposta.headers.get('access-control-allow-methods'), /DELETE/);
  assert.match(resposta.headers.get('access-control-allow-headers'), /content-type/);
});

test('resposta da API carrega o header CORS para a origem permitida', async (t) => {
  const base = await subirServidor(t);
  const resposta = await fetch(`${base}/api/recorrencias`, {
    headers: { origin: ORIGEM_FRONT },
  });
  assert.equal(resposta.status, 200);
  assert.equal(resposta.headers.get('access-control-allow-origin'), ORIGEM_FRONT);
  const dados = await resposta.json();
  assert.deepEqual(dados.recorrencias, []);
});

test('origem fora da lista não recebe header CORS', async (t) => {
  const base = await subirServidor(t);
  const resposta = await fetch(`${base}/api/recorrencias`, {
    headers: { origin: 'https://exemplo-malicioso.invalid' },
  });
  assert.equal(resposta.status, 200); // a API responde; o navegador é quem bloqueia a leitura
  assert.equal(resposta.headers.get('access-control-allow-origin'), null);

  const preflight = await fetch(`${base}/api/recorrencias`, {
    method: 'OPTIONS',
    headers: {
      origin: 'https://exemplo-malicioso.invalid',
      'access-control-request-method': 'POST',
    },
  });
  assert.equal(preflight.headers.get('access-control-allow-origin'), null);
});

test('FINFAM_CORS_ORIGIN configura as origens permitidas', async (t) => {
  const base = await subirServidor(t, { corsOrigin: 'http://localhost:8080' });
  const liberada = await fetch(`${base}/api/health`, {
    headers: { origin: 'http://localhost:8080' },
  });
  assert.equal(liberada.headers.get('access-control-allow-origin'), 'http://localhost:8080');

  const padrao = await fetch(`${base}/api/health`, {
    headers: { origin: ORIGEM_FRONT },
  });
  assert.equal(padrao.headers.get('access-control-allow-origin'), null);
});

test('backend não serve interface: / e arquivos retornam 404 JSON', async (t) => {
  const base = await subirServidor(t);
  for (const caminho of ['/', '/index.html', '/js/app.js', '/server.js']) {
    const resposta = await fetch(`${base}${caminho}`);
    assert.equal(resposta.status, 404, caminho);
    const dados = await resposta.json();
    assert.equal(dados.erro.codigo, 'rota_nao_encontrada', caminho);
  }
});

test('health e status seguem respondendo', async (t) => {
  const base = await subirServidor(t);
  const health = await fetch(`${base}/api/health`);
  assert.equal(health.status, 200);
  assert.equal((await health.json()).ok, true);

  const status = await fetch(`${base}/api/status`);
  assert.equal(status.status, 200);
  assert.equal((await status.json()).ok, true);
});
