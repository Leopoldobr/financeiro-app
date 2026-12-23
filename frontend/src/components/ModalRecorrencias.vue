<!-- Componente ModalRecorrencias — janela modal com o formulário de novo
     lançamento recorrente e a lista dos cadastrados, que saíram da
     página principal. Só exibe e repassa intenções; quem salva, pausa e
     exclui é o backend, via API, no componente pai. Erro do serviço
     aparece dentro do modal (prop "erroFormulario"). -->
<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
import FormularioRecorrencia from './FormularioRecorrencia.vue';
import ListaRecorrencias from './ListaRecorrencias.vue';

defineProps({
  recorrencias: { type: Array, default: () => [] },
  ocupado: { type: Boolean, default: false },
  erroFormulario: { type: String, default: '' },
});
const emit = defineEmits([
  'fechar', 'salvar', 'alternar-ativo', 'excluir', 'carregar-exemplos',
]);

const formulario = ref(null);
function limparFormulario() {
  if (formulario.value) formulario.value.limpar();
}
defineExpose({ limparFormulario });

function aoTeclar(evento) {
  if (evento.key === 'Escape') emit('fechar');
}
onMounted(() => window.addEventListener('keydown', aoTeclar));
onBeforeUnmount(() => window.removeEventListener('keydown', aoTeclar));
</script>

<template>
  <div class="modal-fundo" @click.self="emit('fechar')">
    <div
      class="modal-caixa" role="dialog" aria-modal="true"
      aria-label="Lançamentos recorrentes"
    >
      <div class="modal-topo">
        <h2>Lançamentos recorrentes</h2>
        <button
          class="pequeno" type="button" aria-label="Fechar"
          @click="emit('fechar')"
        >
          ✕ Fechar
        </button>
      </div>
      <FormularioRecorrencia
        ref="formulario"
        :erro="erroFormulario"
        :salvando="ocupado"
        @salvar="(dados) => emit('salvar', dados)"
      />
      <hr class="modal-divisor">
      <ListaRecorrencias
        :recorrencias="recorrencias"
        :ocupado="ocupado"
        @alternar-ativo="(r) => emit('alternar-ativo', r)"
        @excluir="(r) => emit('excluir', r)"
        @carregar-exemplos="emit('carregar-exemplos')"
      />
    </div>
  </div>
</template>
