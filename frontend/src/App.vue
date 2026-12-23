<!-- FinFam — interface Vue das Contas fixas (recorrências).

     Desenho combinado com Leopoldo: regra de negócio NÃO mora na
     interface. Esta tela só exibe, coleta e chama o backend
     (src/api.js, contrato em ../../docs/contrato-api.md); totais, resumo
     e validações vêm prontos das respostas da API, inclusive as
     mensagens de erro.

     Ordem da página (pedido de 2026-12-22): primeiro os lançamentos do
     mês, em duas colunas (Entradas | Saídas), depois o resumo. O
     formulário e a lista de lançamentos recorrentes ficam num modal,
     aberto pelo botão "+ Novo lançamento recorrente".

     Sem botão de gerar (pedido de 2026-12-23, como na primeira versão):
     selecionar o mês basta. Ao abrir e ao trocar o mês, a tela pede ao
     serviço para garantir o mês (POST /api/lancamentos/garantir-mes),
     que materializa os previstos que faltam sem duplicar e já devolve
     lançamentos + resumo. A geração continua existindo no backend —
     é o que permite previsto × pago e histórico —, só deixou de ser
     um clique do usuário. -->
<script setup>
import { ref, computed, onMounted } from 'vue';
import { api } from './api.js';
import { nomeMes } from './formatar.js';
import ResumoMes from './components/ResumoMes.vue';
import ModalRecorrencias from './components/ModalRecorrencias.vue';
import LancamentosMes from './components/LancamentosMes.vue';

function mesAtual() {
  const agora = new Date();
  return `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}`;
}

const recorrencias = ref([]);
const totalComprometido = ref(null);
const lancamentos = ref([]);
const resumo = ref(null);
const mesValor = ref(mesAtual()); // 'AAAA-MM', formato do input type=month
const carregando = ref(true);
const ocupado = ref(false);
const atualizandoMes = ref(false);
const mensagem = ref('');
const erroGeral = ref('');
const erroFormulario = ref('');
const modalAberto = ref(false);
const modal = ref(null);

const anoMes = computed(() => {
  const [ano, mes] = mesValor.value.split('-').map(Number);
  return { ano, mes };
});
const rotuloMes = computed(() => nomeMes(anoMes.value.ano, anoMes.value.mes));

// Cada pedido de mês ganha um número de sequência: se o usuário trocar
// de mês rápido, a resposta antiga que chegar atrasada é descartada em
// vez de mostrar lançamentos do mês errado. (Duplicar, nunca duplica:
// a geração no serviço é idempotente.)
let sequenciaMes = 0;

function aplicarMes(resultado, sequencia) {
  if (sequencia !== sequenciaMes) return false;
  lancamentos.value = resultado.lancamentos;
  resumo.value = resultado.resumo;
  return true;
}

async function carregarTudo() {
  const { ano, mes } = anoMes.value;
  const sequencia = ++sequenciaMes;
  const [lista, doMes] = await Promise.all([
    api.listarRecorrencias(),
    api.garantirMes(ano, mes),
  ]);
  recorrencias.value = lista.recorrencias;
  totalComprometido.value = lista.totalComprometido;
  aplicarMes(doMes, sequencia);
}

// Roda uma ação chamando a API, recarrega a tela e traduz o resultado
// em mensagem. Erro do backend aparece como ele mandou.
async function agir(acao, { aoErrar } = {}) {
  ocupado.value = true;
  mensagem.value = '';
  erroGeral.value = '';
  try {
    const resultado = await acao();
    await carregarTudo();
    return resultado;
  } catch (erro) {
    if (aoErrar) aoErrar(erro);
    else erroGeral.value = erro.message;
    return null;
  } finally {
    ocupado.value = false;
  }
}

function abrirModal() {
  erroFormulario.value = '';
  modalAberto.value = true;
}

async function salvarRecorrencia(dados) {
  erroFormulario.value = '';
  const criada = await agir(
    () => api.criarRecorrencia(dados),
    { aoErrar: (erro) => { erroFormulario.value = erro.message; } },
  );
  if (criada) {
    mensagem.value = `Lançamento recorrente "${criada.recorrencia.descricao}" cadastrado.`;
    if (modal.value) modal.value.limparFormulario();
  }
}

async function alternarAtivo(recorrencia) {
  const atualizada = await agir(() =>
    api.atualizarRecorrencia(recorrencia.id, { ativo: !recorrencia.ativo }));
  if (atualizada) {
    mensagem.value = atualizada.recorrencia.ativo
      ? `"${recorrencia.descricao}" reativada — volta a gerar nos próximos meses.`
      : `"${recorrencia.descricao}" pausada — lançamentos já gerados foram mantidos.`;
  }
}

async function excluir(recorrencia) {
  const confirmado = window.confirm(
    `Excluir o lançamento recorrente "${recorrencia.descricao}"? ` +
    'Os lançamentos já gerados são mantidos como histórico.',
  );
  if (!confirmado) return;
  const resultado = await agir(() => api.excluirRecorrencia(recorrencia.id));
  if (resultado) {
    mensagem.value =
      `"${recorrencia.descricao}" excluído; ` +
      `${resultado.lancamentosMantidos} lançamento(s) gerado(s) mantido(s).`;
  }
}

async function pagar(lancamento, valorRealTexto) {
  const corpo = String(valorRealTexto).trim() === ''
    ? {}
    : { valorReal: Number(valorRealTexto) };
  const resultado = await agir(() => api.marcarPago(lancamento.id, corpo));
  if (resultado) {
    mensagem.value = `"${lancamento.descricao}" marcado como pago.`;
  }
}

async function carregarExemplos() {
  // Exemplos só via API, como qualquer cadastro. A vigência começa no
  // primeiro dia do mês atual para os lançamentos já aparecerem no mês
  // selecionado; o empréstimo demonstra frequência + início e fim.
  const agora = new Date();
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const inicioMes = iso(new Date(agora.getFullYear(), agora.getMonth(), 1));
  const fimEmprestimo = iso(new Date(agora.getFullYear() + 1, agora.getMonth(), 15));
  const exemplos = [
    { descricao: 'Aluguel', categoria: 'Moradia', tipo: 'Saída', valor: 1800, dia: 10, frequencia: 'mensal', dataInicio: inicioMes },
    { descricao: 'Conta de luz', categoria: 'Luz', tipo: 'Saída', valor: 220.5, dia: 31, frequencia: 'mensal', dataInicio: inicioMes },
    { descricao: 'Salário', categoria: 'Outro', tipo: 'Entrada', valor: 7300, dia: 5, frequencia: 'mensal', dataInicio: inicioMes },
    { descricao: 'Empréstimo', categoria: 'Outro', tipo: 'Saída', valor: 850, dia: 15, frequencia: 'mensal', dataInicio: inicioMes, dataFim: fimEmprestimo },
  ];
  const resultado = await agir(async () => {
    for (const exemplo of exemplos) {
      await api.criarRecorrencia(exemplo); // um a um, só via API
    }
    return true;
  });
  if (resultado) {
    mensagem.value = 'Exemplos criados. Feche o modal: os lançamentos já estão no mês selecionado.';
  }
}

// Selecionar o mês basta: garante o mês no serviço e mostra os
// lançamentos. A lista anterior fica visível enquanto carrega (sem
// piscar tela vazia); erro do serviço aparece como ele mandou.
async function trocarMes() {
  if (!mesValor.value) return;
  mensagem.value = '';
  erroGeral.value = '';
  const { ano, mes } = anoMes.value;
  const sequencia = ++sequenciaMes;
  atualizandoMes.value = true;
  try {
    const resultado = await api.garantirMes(ano, mes);
    aplicarMes(resultado, sequencia);
  } catch (erro) {
    if (sequencia === sequenciaMes) erroGeral.value = erro.message;
  } finally {
    if (sequencia === sequenciaMes) atualizandoMes.value = false;
  }
}

onMounted(() => {
  carregarTudo()
    .catch((erro) => { erroGeral.value = erro.message; })
    .finally(() => { carregando.value = false; });
});
</script>

<template>
  <header class="topo">
    <h1>FinFam — Contas fixas</h1>
    <p>
      Interface Vue chamando o serviço de recorrências do backend.
      As regras moram no serviço; esta tela só mostra e coleta.
    </p>
  </header>
  <main class="conteudo">
    <p v-if="mensagem" class="aviso ok" role="status">{{ mensagem }}</p>
    <p v-if="erroGeral" class="aviso erro" role="alert">{{ erroGeral }}</p>
    <p v-if="carregando" class="vazio">Carregando do serviço…</p>
    <template v-else>
      <section class="cartao">
        <h2>Lançamentos de {{ rotuloMes }}</h2>
        <div class="mes-controles">
          <label>
            Mês
            <input v-model="mesValor" type="month" @change="trocarMes">
          </label>
          <span v-if="atualizandoMes" class="meta" role="status">Atualizando…</span>
          <button
            class="principal destaque" type="button" :disabled="ocupado"
            @click="abrirModal"
          >
            + Novo lançamento recorrente
          </button>
        </div>
        <LancamentosMes
          :lancamentos="lancamentos"
          :rotulo-mes="rotuloMes"
          :ocupado="ocupado"
          @pagar="pagar"
        />
      </section>
      <ResumoMes
        :total-comprometido="totalComprometido"
        :resumo="resumo"
        :rotulo-mes="rotuloMes"
      />
    </template>
    <p class="rodape">
      Dados no banco SQLite do backend (backend/data/finfam.db).
      Apagar a pasta backend/data/ reseta o protótipo.
    </p>
  </main>
  <ModalRecorrencias
    v-if="modalAberto"
    ref="modal"
    :recorrencias="recorrencias"
    :ocupado="ocupado"
    :erro-formulario="erroFormulario"
    @fechar="modalAberto = false"
    @salvar="salvarRecorrencia"
    @alternar-ativo="alternarAtivo"
    @excluir="excluir"
    @carregar-exemplos="carregarExemplos"
  />
</template>
