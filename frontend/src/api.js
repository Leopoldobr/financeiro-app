// Cliente da API do backend (contrato em ../../docs/contrato-api.md).
//
// A interface não decide nada: ela chama o serviço e mostra a resposta.
// Erro de regra volta do backend como { erro: { codigo, mensagem } } e
// vira um Error com a mensagem em português, pronta para exibir na tela.
//
// Endereço da API: VITE_API_URL (veja .env.example). Vazio = caminho
// relativo /api, que o proxy do Vite repassa para o backend local.

const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

async function chamarApi(caminho, opcoes = {}) {
  let resposta;
  try {
    resposta = await fetch(`${BASE}${caminho}`, {
      method: opcoes.method || 'GET',
      headers: { 'content-type': 'application/json' },
      body: opcoes.body !== undefined ? JSON.stringify(opcoes.body) : undefined,
    });
  } catch {
    throw new Error('Não consegui falar com o serviço. O backend está rodando?');
  }
  const dados = await resposta.json().catch(() => ({}));
  if (!resposta.ok) {
    throw new Error(
      (dados.erro && dados.erro.mensagem) ||
      `O serviço respondeu com erro ${resposta.status}.`,
    );
  }
  return dados;
}

export const api = {
  listarRecorrencias: () => chamarApi('/api/recorrencias'),
  criarRecorrencia: (dados) =>
    chamarApi('/api/recorrencias', { method: 'POST', body: dados }),
  atualizarRecorrencia: (id, dados) =>
    chamarApi(`/api/recorrencias/${encodeURIComponent(id)}`, { method: 'PATCH', body: dados }),
  excluirRecorrencia: (id) =>
    chamarApi(`/api/recorrencias/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  // Garante o mês no serviço (gera os previstos que faltam, sem
  // duplicar) e já recebe lançamentos + resumo. A tela chama ao abrir
  // e ao trocar o mês — selecionar o mês basta, sem botão de gerar.
  garantirMes: (ano, mes) =>
    chamarApi('/api/lancamentos/garantir-mes', { method: 'POST', body: { ano, mes } }),
  marcarPago: (id, dados) =>
    chamarApi(`/api/lancamentos/${encodeURIComponent(id)}/pagar`, { method: 'POST', body: dados }),
};
