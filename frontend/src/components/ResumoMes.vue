<!-- Componente ResumoMes — só exibe números que vieram da API.
     Total comprometido e resumo do mês são calculados pelo backend;
     aqui é só formatação. -->
<script setup>
import { computed } from 'vue';
import { moeda } from '../formatar.js';

const props = defineProps({
  totalComprometido: { type: Object, default: null },
  resumo: { type: Object, default: null },
  rotuloMes: { type: String, default: '' },
});

const cartoes = computed(() => {
  const lista = [];
  const total = props.totalComprometido;
  const resumo = props.resumo;
  if (total) {
    lista.push({
      rotulo: 'Comprometido por mês (saídas ativas)',
      valor: total.saidasPrevistas,
      detalhe: `${total.recorrenciasAtivas} recorrência(s) ativa(s)`,
    });
    lista.push({
      rotulo: 'Entradas previstas por mês',
      valor: total.entradasPrevistas,
      classe: 'positivo',
    });
    lista.push({
      rotulo: 'Saldo previsto do mês',
      valor: total.saldoPrevisto,
      detalhe: 'entradas menos saídas recorrentes',
      classe: total.saldoPrevisto >= 0 ? 'positivo' : 'negativo',
    });
  }
  if (resumo) {
    lista.push({
      rotulo: `Saídas de ${props.rotuloMes}: pendente`,
      valor: resumo.saidas.pendente,
      detalhe: `${resumo.saidas.quantidadePendente} de ${resumo.saidas.quantidade} lançamento(s) em aberto`,
    });
    lista.push({
      rotulo: `Saídas de ${props.rotuloMes}: já pago`,
      valor: resumo.saidas.pago,
      detalhe: `previsto ${moeda(resumo.saidas.previsto)}`,
      classe: 'positivo',
    });
  }
  return lista;
});
</script>

<template>
  <section v-if="cartoes.length" class="cartao">
    <h2>Resumo</h2>
    <div class="resumo-grade">
      <div v-for="cartao in cartoes" :key="cartao.rotulo" class="numero">
        <div class="rotulo">{{ cartao.rotulo }}</div>
        <div class="valor" :class="cartao.classe">{{ moeda(cartao.valor) }}</div>
        <div v-if="cartao.detalhe" class="detalhe">{{ cartao.detalhe }}</div>
      </div>
    </div>
  </section>
</template>
