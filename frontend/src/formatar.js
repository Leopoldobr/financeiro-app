// Só formatação para exibição. Nenhum cálculo de regra mora aqui:
// os números vêm prontos das respostas da API.

const formatoMoeda = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

export function moeda(valor) {
  return formatoMoeda.format(Number(valor) || 0);
}

// '2027-02-28' -> '28/02/2027' (sem passar por Date, para não deslocar
// o dia por fuso horário).
export function dataBr(iso) {
  if (!iso) return '';
  const [ano, mes, dia] = String(iso).slice(0, 10).split('-');
  return `${dia}/${mes}/${ano}`;
}

const MESES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

export function nomeMes(ano, mes) {
  return `${MESES[mes - 1]} de ${ano}`;
}
