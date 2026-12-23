<!-- Componente FormularioRecorrencia — coleta os dados e emite "salvar".
     Vive dentro do modal de lançamentos recorrentes.

     De propósito, NÃO valida regra aqui: o campo "dia" não tem min/max, o
     valor não tem mínimo e as datas não têm trava, para a validação ser
     do backend. Se digitar dia 32 ou data de fim antes da de início,
     quem recusa é o serviço, e a mensagem dele aparece neste formulário
     (prop "erro"). O HTML só exige os campos preenchidos. -->
<script setup>
import { reactive } from 'vue';

defineProps({
  erro: { type: String, default: '' },
  salvando: { type: Boolean, default: false },
});
const emit = defineEmits(['salvar']);

// Opções dos selects, para a pessoa não precisar digitar. Quem valida de
// verdade é o backend — se esta lista um dia divergir da dele, o erro
// dele é que aparece na tela.
const CATEGORIAS = [
  'Moradia', 'Água', 'Luz', 'Internet', 'Telefone',
  'Transporte', 'Escola', 'Saúde', 'Outro',
];
const FREQUENCIAS = [
  { valor: 'semanal', rotulo: 'Semanal' },
  { valor: 'quinzenal', rotulo: 'Quinzenal' },
  { valor: 'mensal', rotulo: 'Mensal' },
  { valor: 'bimestral', rotulo: 'Bimestral' },
  { valor: 'trimestral', rotulo: 'Trimestral' },
  { valor: 'semestral', rotulo: 'Semestral' },
  { valor: 'anual', rotulo: 'Anual' },
];

function hoje() {
  const agora = new Date();
  const mm = String(agora.getMonth() + 1).padStart(2, '0');
  const dd = String(agora.getDate()).padStart(2, '0');
  return `${agora.getFullYear()}-${mm}-${dd}`;
}

const dados = reactive({
  descricao: '',
  categoria: 'Moradia',
  tipo: 'Saída',
  valor: '',
  dia: '',
  frequencia: 'mensal',
  dataInicio: hoje(),
  dataFim: '',
  obs: '',
});

function enviar() {
  emit('salvar', {
    descricao: dados.descricao,
    categoria: dados.categoria,
    tipo: dados.tipo,
    valor: Number(dados.valor),
    dia: Number(dados.dia),
    frequencia: dados.frequencia,
    dataInicio: dados.dataInicio,
    dataFim: dados.dataFim || null,
    obs: dados.obs,
  });
}

// Chamado pelo componente pai depois que o backend aceita, para limpar o
// formulário. Se o backend recusar, os dados ficam.
function limpar() {
  dados.descricao = '';
  dados.valor = '';
  dados.dia = '';
  dados.frequencia = 'mensal';
  dados.dataInicio = hoje();
  dados.dataFim = '';
  dados.obs = '';
}
defineExpose({ limpar });
</script>

<template>
  <section>
    <h3>Novo lançamento recorrente</h3>
    <p v-if="erro" class="aviso erro" role="alert">{{ erro }}</p>
    <form @submit.prevent="enviar">
      <label>
        Descrição
        <input v-model="dados.descricao" required placeholder="Ex.: Aluguel, Conta de luz, Empréstimo">
      </label>
      <div class="form-grade">
        <label>
          Categoria
          <select v-model="dados.categoria">
            <option v-for="categoria in CATEGORIAS" :key="categoria" :value="categoria">
              {{ categoria }}
            </option>
          </select>
        </label>
        <label>
          Tipo
          <select v-model="dados.tipo">
            <option value="Saída">Saída</option>
            <option value="Entrada">Entrada</option>
          </select>
        </label>
        <label>
          Frequência
          <select v-model="dados.frequencia">
            <option v-for="f in FREQUENCIAS" :key="f.valor" :value="f.valor">
              {{ f.rotulo }}
            </option>
          </select>
        </label>
      </div>
      <div class="form-grade">
        <label>
          Dia do mês
          <input
            v-model="dados.dia" required type="number" inputmode="numeric" placeholder="10"
          >
        </label>
        <label>
          Data de início
          <input v-model="dados.dataInicio" required type="date">
        </label>
        <label>
          Data de fim (opcional)
          <input v-model="dados.dataFim" type="date">
        </label>
      </div>
      <p class="ajuda">
        A vigência vale da data de início até a data de fim, se houver —
        útil para empréstimo com prazo. Na frequência mensal, o vencimento
        é o dia do mês; nas outras, as ocorrências contam a partir da
        data de início. Quem aplica é o serviço.
      </p>
      <label>
        Valor previsto (R$)
        <input
          v-model="dados.valor" required type="number" step="0.01"
          inputmode="decimal" placeholder="1800,00"
        >
      </label>
      <label>
        Observação (opcional)
        <input v-model="dados.obs">
      </label>
      <button class="principal" type="submit" :disabled="salvando">
        {{ salvando ? 'Salvando…' : 'Cadastrar lançamento recorrente' }}
      </button>
    </form>
  </section>
</template>
