// ===== SCHEMA DOS CADASTROS =====
(function(NS){
  'use strict';

  NS.SCHEMA = {
    entradas: {
      label: 'Entradas', icon: '➕',
      fields: [
        {key:'data', label:'Data', type:'date', required:true},
        {key:'descricao', label:'Descrição', type:'text', required:true},
        {key:'categoria', label:'Categoria', type:'select', options:['Salário','Bico','Venda','Recebimento','Outro'], required:true},
        {key:'valor', label:'Valor (R$)', type:'number', required:true},
        {key:'recorrenciaId', label:'', type:'hidden'},
        {key:'obs', label:'Obs', type:'textarea'}
      ]
    },
    saidas: {
      label: 'Saídas', icon: '➖',
      fields: [
        {key:'data', label:'Data', type:'date', required:true},
        {key:'descricao', label:'Descrição', type:'text', required:true},
        {key:'categoria', label:'Categoria', type:'select', options:['Mercado','Farmácia','Transporte','Moradia','Conta fixa','Lazer','Saúde','Dívida/Parcela','Outro'], required:true},
        {key:'valor', label:'Valor (R$)', type:'number', required:true},
        {key:'forma', label:'Forma', type:'select', options:['Dinheiro','Pix','Débito','Crédito','Boleto'], default:'Pix'},
        {key:'vinculo', label:'Vínculo', type:'text'},
        {key:'recorrenciaId', label:'', type:'hidden'},
        {key:'obs', label:'Obs', type:'textarea'}
      ]
    },
    dividas: {
      label: 'Dívidas / Crédito', icon: '💳',
      fields: [
        {key:'credor', label:'Credor / Banco', type:'text', required:true},
        {key:'descricao', label:'Descrição', type:'text'},
        {key:'tipo', label:'Tipo', type:'select', options:['Cartão','Empréstimo bancário','Empréstimo pessoal','Cheque especial','Outro'], required:true},
        {key:'valorTotal', label:'Valor total (R$)', type:'number', required:true},
        {key:'valorPago', label:'Já pago (R$)', type:'number', default:0},
        {key:'parcelasTotal', label:'Nº parcelas', type:'number', required:true},
        {key:'parcelasPagas', label:'Parcelas pagas', type:'number', default:0},
        {key:'valorParcela', label:'Valor parcela (R$)', type:'number', required:true},
        {key:'vencimento', label:'Dia vencimento (1-31)', type:'number', required:true},
        {key:'juros', label:'Juros ao mês (%)', type:'number', default:0},
        {key:'status', label:'Situação', type:'select', options:['Ativa','Quitada','Negociando'], required:true},
        {key:'obs', label:'Obs', type:'textarea'}
      ]
    },
    emprestimos: {
      label: 'Empréstimos concedidos', icon: '🤝',
      fields: [
        {key:'devedor', label:'Para quem', type:'text', required:true},
        {key:'descricao', label:'Motivo', type:'text'},
        {key:'valor', label:'Valor emprestado (R$)', type:'number', required:true},
        {key:'data', label:'Data', type:'date', required:true},
        {key:'parcelas', label:'Parcelas p/ receber', type:'number', default:1},
        {key:'valorParcela', label:'Valor/parcela (R$)', type:'number', required:true},
        {key:'recebidas', label:'Recebidas', type:'number', default:0},
        {key:'vencimento', label:'Dia vencimento (1-31)', type:'number', required:true},
        {key:'status', label:'Situação', type:'select', options:['Pendente','Recebendo','Quitado'], required:true},
        {key:'obs', label:'Obs', type:'textarea'}
      ]
    },
    compras: {
      label: 'Lista de compras', icon: '🛒',
      fields: [
        {key:'data', label:'Data', type:'date', required:true},
        {key:'item', label:'Item', type:'text', required:true},
        {key:'categoria', label:'Categoria', type:'select', options:['Mercado','Farmácia','Casa','Transporte','Lazer','Outro'], required:true},
        {key:'qtd', label:'Qtd', type:'text'},
        {key:'valorEstimado', label:'Valor estimado (R$)', type:'number', default:0},
        {key:'comprado', label:'Comprado?', type:'checkbox'},
        {key:'valorReal', label:'Valor gasto (R$)', type:'number', default:0},
        {key:'compradoEm', label:'Comprado em', type:'date'},
        {key:'obs', label:'Obs', type:'textarea'}
      ]
    },
    recorrencias: {
      label: 'Contas fixas / Recorrências', icon: '🔁',
      fields: [
        {key:'descricao', label:'Descrição', type:'text', required:true},
        {key:'categoria', label:'Categoria', type:'select', options:['Moradia','Água','Luz','Internet','Telefone','Transporte','Escola','Saúde','Outro'], required:true},
        {key:'tipo', label:'Tipo', type:'select', options:['Saída','Entrada'], required:true},
        {key:'valor', label:'Valor (R$)', type:'number', required:true},
        {key:'dia', label:'Dia do mês (1-31)', type:'number', required:true},
        {key:'ativo', label:'Ativa?', type:'checkbox', default:true},
        {key:'obs', label:'Obs', type:'textarea'}
      ]
    }
  };

})(window.FinFam);
