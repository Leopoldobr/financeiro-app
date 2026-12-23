<!-- Componente LancamentosMes — lançamentos gerados para o mês escolhido,
     separados em duas colunas: Entradas e Saídas (empilham em tela
     estreita). Marcar como pago emite a intenção com o valor real
     digitado (vazio = usa o previsto, decisão do backend). Nenhuma regra
     aqui: separar por tipo é só exibição, e se o valor real for
     inválido, o erro volta do serviço. -->
<script setup>
import { reactive, computed } from 'vue';
import { moeda, dataBr } from '../formatar.js';

const props = defineProps({
  lancamentos: { type: Array, default: () => [] },
  rotuloMes: { type: String, default: '' },
  ocupado: { type: Boolean, default: false },
});
const emit = defineEmits(['pagar']);

// Valor real digitado por lançamento (só estado de tela).
const valoresReais = reactive({});

const colunas = computed(() => [
  {
    titulo: 'Entradas',
    classe: 'entradas',
    itens: props.lancamentos.filter((l) => l.tipo === 'Entrada'),
    vazio: `Nenhuma entrada gerada para ${props.rotuloMes}.`,
  },
  {
    titulo: 'Saídas',
    classe: 'saidas',
    itens: props.lancamentos.filter((l) => l.tipo === 'Saída'),
    vazio: `Nenhuma saída gerada para ${props.rotuloMes}.`,
  },
]);
</script>

<template>
  <div>
    <p v-if="lancamentos.length === 0" class="vazio">
      Nenhum lançamento gerado para {{ rotuloMes }} ainda.
      Cadastre um lançamento recorrente no botão acima e use "Gerar mês" —
      gerar de novo não duplica, o serviço garante.
    </p>
    <div v-else class="colunas-lancamentos">
      <section
        v-for="coluna in colunas" :key="coluna.titulo"
        class="coluna" :class="coluna.classe"
      >
        <h3>{{ coluna.titulo }}</h3>
        <p v-if="coluna.itens.length === 0" class="vazio">{{ coluna.vazio }}</p>
        <div
          v-for="l in coluna.itens" :key="l.id"
          class="item" :class="{ pago: l.status === 'pago' }"
        >
          <div class="principal-info">
            <div class="descricao">{{ l.descricao }}</div>
            <div class="meta">
              {{ l.categoria }} · vence {{ dataBr(l.dataVencimento) }}<template
                v-if="l.status === 'pago'"
              > · pago em {{ dataBr(l.dataPagamento) }}</template>
            </div>
          </div>
          <span class="selo" :class="{ previsto: l.status !== 'pago' }">
            {{ l.status === 'pago' ? 'pago' : 'previsto' }}
          </span>
          <span class="valor">
            {{ moeda(l.status === 'pago' ? l.valorReal : l.valorPrevisto) }}
          </span>
          <span
            v-if="l.status === 'pago' && l.valorReal !== l.valorPrevisto" class="meta"
          >
            previsto {{ moeda(l.valorPrevisto) }}
          </span>
          <span v-if="l.status !== 'pago'" class="pagar">
            <input
              v-model="valoresReais[l.id]"
              type="number" step="0.01" inputmode="decimal"
              :placeholder="`valor real (${moeda(l.valorPrevisto)})`"
              :aria-label="`Valor real de ${l.descricao}`"
            >
            <button
              class="pequeno principal" type="button" :disabled="ocupado"
              @click="emit('pagar', l, valoresReais[l.id] || '')"
            >
              Marcar pago
            </button>
          </span>
        </div>
      </section>
    </div>
  </div>
</template>
