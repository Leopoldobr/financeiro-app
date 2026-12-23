// FinFam — rotas HTTP do serviço de recorrências.
//
// Camada fina de propósito: nenhuma regra de negócio aqui. Cada rota só
// lê a requisição, chama o serviço (services/recorrencias.js) e devolve
// JSON. Erro de regra vira { erro: { codigo, mensagem } } com a mensagem
// em português pronta para a interface exibir.
'use strict';

const { ErroRegra } = require('../services/recorrencias');

function responderJson(res, status, corpo) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(corpo));
}

function lerCorpoJson(req) {
  return new Promise((resolve, reject) => {
    const partes = [];
    let tamanho = 0;
    req.on('data', (parte) => {
      tamanho += parte.length;
      if (tamanho > 1_000_000) {
        reject(new ErroRegra('corpo_muito_grande', 'O corpo da requisição é grande demais.', 413));
        req.destroy();
        return;
      }
      partes.push(parte);
    });
    req.on('end', () => {
      const texto = Buffer.concat(partes).toString('utf8').trim();
      if (!texto) return resolve({});
      try {
        resolve(JSON.parse(texto));
      } catch {
        reject(new ErroRegra('json_invalido', 'O corpo da requisição não é um JSON válido.'));
      }
    });
    req.on('error', reject);
  });
}

// Retorna true se a rota era deste módulo (e já respondeu), false para
// o server.js seguir para o próximo tratamento (arquivos estáticos).
async function tratarRotasRecorrencias(req, res, url, servico) {
  const caminho = url.pathname;
  const metodo = req.method;

  try {
    // ---- Recorrências ----
    if (caminho === '/api/recorrencias' && metodo === 'GET') {
      responderJson(res, 200, {
        recorrencias: servico.listarRecorrencias(),
        totalComprometido: servico.totalComprometido(),
      });
      return true;
    }

    if (caminho === '/api/recorrencias' && metodo === 'POST') {
      const corpo = await lerCorpoJson(req);
      responderJson(res, 201, { recorrencia: servico.criarRecorrencia(corpo) });
      return true;
    }

    const rotaRecorrencia = caminho.match(/^\/api\/recorrencias\/([^/]+)$/);
    if (rotaRecorrencia) {
      const id = decodeURIComponent(rotaRecorrencia[1]);
      if (metodo === 'GET') {
        responderJson(res, 200, { recorrencia: servico.obterRecorrencia(id) });
        return true;
      }
      if (metodo === 'PATCH') {
        const corpo = await lerCorpoJson(req);
        responderJson(res, 200, { recorrencia: servico.atualizarRecorrencia(id, corpo) });
        return true;
      }
      if (metodo === 'DELETE') {
        responderJson(res, 200, servico.excluirRecorrencia(id));
        return true;
      }
    }

    // ---- Lançamentos gerados ----
    // Garante o mês: gera os previstos que faltam (idempotente) e já
    // devolve lançamentos + resumo. É um POST explícito — a geração é
    // efeito declarado, não escondido num GET. A interface chama ao
    // abrir a tela e ao trocar o mês; não há botão de gerar.
    if (caminho === '/api/lancamentos/garantir-mes' && metodo === 'POST') {
      const corpo = await lerCorpoJson(req);
      responderJson(res, 200, servico.garantirMes(corpo.ano, corpo.mes));
      return true;
    }

    if (caminho === '/api/lancamentos' && metodo === 'GET') {
      const filtro = {};
      if (url.searchParams.has('ano')) filtro.ano = url.searchParams.get('ano');
      if (url.searchParams.has('mes')) filtro.mes = url.searchParams.get('mes');
      if (url.searchParams.has('status')) filtro.status = url.searchParams.get('status');
      responderJson(res, 200, { lancamentos: servico.listarLancamentos(filtro) });
      return true;
    }

    if (caminho === '/api/lancamentos/resumo' && metodo === 'GET') {
      responderJson(res, 200, servico.resumoMes(
        url.searchParams.get('ano'),
        url.searchParams.get('mes'),
      ));
      return true;
    }

    const rotaPagar = caminho.match(/^\/api\/lancamentos\/([^/]+)\/pagar$/);
    if (rotaPagar && metodo === 'POST') {
      const corpo = await lerCorpoJson(req);
      responderJson(res, 200, {
        lancamento: servico.marcarPago(decodeURIComponent(rotaPagar[1]), corpo),
      });
      return true;
    }

    // Rota /api/... desconhecida: erro claro em vez de cair no estático.
    if (caminho.startsWith('/api/recorrencias') || caminho.startsWith('/api/lancamentos')) {
      responderJson(res, 404, {
        erro: { codigo: 'rota_nao_encontrada', mensagem: 'Rota não encontrada.' },
      });
      return true;
    }

    return false;
  } catch (erro) {
    if (erro instanceof ErroRegra) {
      responderJson(res, erro.status, {
        erro: { codigo: erro.codigo, mensagem: erro.message },
      });
    } else {
      console.error(erro);
      responderJson(res, 500, {
        erro: { codigo: 'erro_interno', mensagem: 'Erro interno do servidor.' },
      });
    }
    return true;
  }
}

module.exports = { tratarRotasRecorrencias };
