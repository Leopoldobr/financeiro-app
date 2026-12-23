// FinFam — backend (Node >= 20, só biblioteca padrão, sem dependências).
//
// Este projeto é SÓ a API: não serve interface nenhuma. O front vive em
// ../frontend (Vue + Vite) e conversa com este servidor pelo contrato em
// ../docs/contrato-api.md. Regra de negócio mora nos serviços
// (services/), nunca na interface nem nas rotas.
//
// Protótipo local: persiste em SQLite (data/finfam.db, criado
// automaticamente; troque o caminho com FINFAM_DB_PATH).
// Não é produção, não tem endereço público nem garantia 24h.
//
// Variáveis de ambiente:
//   PORT              porta HTTP (padrão 3001)
//   HOST              endereço de escuta (padrão 127.0.0.1)
//   FINFAM_DB_PATH    caminho do arquivo SQLite
//   FINFAM_CORS_ORIGIN  origens do front autorizadas, separadas por vírgula
//                     (padrão: dev server do Vite em localhost:5173).
//                     Use "*" só para teste rápido local.
'use strict';

const http = require('node:http');
const path = require('node:path');

const { criarServicoRecorrencias } = require('./services/recorrencias');
const { criarRepositorioRecorrencias } = require('./repositories/recorrencias-repository');
const { tratarRotasRecorrencias } = require('./routes/recorrencias');

const DB_PATH = process.env.FINFAM_DB_PATH || path.join(__dirname, 'data', 'finfam.db');
const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || '127.0.0.1';
const ORIGENS_PADRAO = 'http://localhost:5173,http://127.0.0.1:5173';

function origensPermitidas(valor) {
  return String(valor === undefined ? ORIGENS_PADRAO : valor)
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
}

// Aplica os headers de CORS quando a origem da requisição está na lista.
// Retorna true se a requisição era um preflight (OPTIONS) já respondido.
function aplicarCors(req, res, permitidas) {
  const origem = req.headers.origin;
  const liberada = origem && (permitidas.includes('*') || permitidas.includes(origem));
  if (liberada) {
    res.setHeader('access-control-allow-origin', permitidas.includes('*') ? '*' : origem);
    res.setHeader('vary', 'Origin');
    res.setHeader('access-control-allow-methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    res.setHeader('access-control-allow-headers', 'content-type');
    res.setHeader('access-control-max-age', '86400');
  }
  if (req.method === 'OPTIONS') {
    // Preflight: 204 com os headers acima (se a origem for permitida);
    // origem fora da lista recebe 204 sem headers e o navegador bloqueia.
    res.writeHead(204);
    res.end();
    return true;
  }
  return false;
}

function responderJson(res, status, corpo) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(corpo));
}

function criarServidor(
  servicoRecorrencias = criarServicoRecorrencias(criarRepositorioRecorrencias(DB_PATH)),
  opcoes = {},
) {
  const permitidas = origensPermitidas(
    opcoes.corsOrigin === undefined ? process.env.FINFAM_CORS_ORIGIN : opcoes.corsOrigin,
  );

  return http.createServer(async (req, res) => {
    if (aplicarCors(req, res, permitidas)) return;

    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

    if (url.pathname === '/api/health') {
      responderJson(res, 200, {
        ok: true, service: 'finfam-backend', node: process.version, time: new Date().toISOString(),
      });
      return;
    }
    if (url.pathname === '/api/status') {
      responderJson(res, 200, {
        ok: true,
        backend: 'prototipo',
        sharedData: false,
        servicos: ['recorrencias (protótipo, persistência em SQLite)'],
        note: 'API sem interface: o front fica em ../frontend. Contrato em ../docs/contrato-api.md.',
      });
      return;
    }

    // Serviço de recorrências: /api/recorrencias e /api/lancamentos
    if (await tratarRotasRecorrencias(req, res, url, servicoRecorrencias)) return;

    responderJson(res, 404, {
      erro: {
        codigo: 'rota_nao_encontrada',
        mensagem: 'Rota não encontrada. Este servidor é só a API; a interface fica no projeto frontend/.',
      },
    });
  });
}

if (require.main === module) {
  criarServidor().listen(PORT, HOST, () => {
    console.log(`FinFam backend (API) em http://${HOST}:${PORT}  ·  saúde: /api/health`);
    console.log(`Banco SQLite: ${DB_PATH}  ·  Node ${process.version}  ·  Ctrl+C para parar`);
    console.log('Interface: rode o projeto frontend/ em outro terminal (npm run dev).');
  });
}

module.exports = { criarServidor };
