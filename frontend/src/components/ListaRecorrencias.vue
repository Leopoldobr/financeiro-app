<!-- Componente ListaRecorrencias — mostra os lançamentos recorrentes
     cadastrados (dentro do modal) e emite intenções (pausar/reativar,
     excluir). Quem aplica é o backend, via API, no componente pai. -->
<script setup>
import { moeda, dataBr } from '../formatar.js';

defineProps({
  recorrencias: { type: Array, default: () => [] },
  ocupado: { type: Boolean, default: false },
});
const emit = defineEmits(['alternar-ativo', 'excluir', 'carregar-exemplos']);

const ROTULO_FREQUENCIA = {
  semanal: 'semanal',
  quinzenal: 'quinzenal',
  mensal: 'mensal',
  bimestral: 'bimestral',
  trimestral: 'trimestral',
  semestral: 'semestral',
  anual: 'anual',
};

function vigencia(r) {
  return r.dataInicio ? `desde ${dataBr(r.dataInicio)}` : '';
}
</script>

<template>
  <section>
    <h3>Lançamentos recorrentes cadastrados</h3>
    <div v-if="recorrencias.length === 0">
      <p class="vazio">
        Nenhum lançamento recorrente ainda. Cadastre o primeiro no
        formulário acima — ou carregue exemplos (aluguel, luz, salário e
        um empréstimo de 12 repetições) para ver o fluxo funcionando.
      </p>
      <button type="button" :disabled="ocupado" @click="emit('carregar-exemplos')">
        Carregar exemplos
      </button>
    </div>
    <div
      v-for="r in recorrencias" :key="r.id"
      class="item" :class="{ pausada: !r.ativo }"
    >
      <div class="principal-info">
        <div class="descricao">{{ r.descricao }}</div>
        <div class="meta">
          {{ r.categoria }} · {{ r.tipo }} ·
          {{ ROTULO_FREQUENCIA[r.frequencia] || r.frequencia }}<template
            v-if="r.quantidadeOcorrencias"
          > · {{ r.quantidadeOcorrencias }}x</template><template
            v-if="r.frequencia === 'mensal'"
          >, todo dia {{ r.dia }}</template><template
            v-if="vigencia(r)"
          > · {{ vigencia(r) }}</template><template v-if="r.obs"> · {{ r.obs }}</template>
        </div>
      </div>
      <span class="selo" :class="{ pausada: !r.ativo }">{{ r.ativo ? 'ativa' : 'pausada' }}</span>
      <span class="valor">{{ moeda(r.valor) }}</span>
      <button
        class="pequeno" type="button" :disabled="ocupado"
        @click="emit('alternar-ativo', r)"
      >
        {{ r.ativo ? 'Pausar' : 'Reativar' }}
      </button>
      <button
        class="pequeno" type="button" :disabled="ocupado"
        @click="emit('excluir', r)"
      >
        Excluir
      </button>
    </div>
  </section>
</template>
