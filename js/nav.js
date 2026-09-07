// ===== NAVEGAÇÃO / TABS =====
(function(NS){
  'use strict';

  const TABS = [
    ['painel', '📊', 'Painel'],
    ['pdf', '📄', 'Importar PDF'],
    ['rotinas', '✅', 'Rotinas'],
    ['acoes', '⚡', 'Ações'],
    ['entradas', '➕', 'Entradas'],
    ['saidas', '➖', 'Saídas'],
    ['dividas', '💳', 'Dívidas'],
    ['emprestimos', '🤝', 'Emprést.'],
    ['compras', '🛒', 'Compras'],
    ['recorrencias', '🔁', 'Fixas'],
    ['agenda', '📅', 'Agenda']
  ];

  NS.renderTabs = function(){
    let html = '';
    TABS.forEach(t => {
      html += '<button class="tab'+(NS.state.tab===t[0]?' active':'')+'" data-act="tab" data-tab="'+t[0]+'"><span>'+t[1]+'</span>'+t[2]+'</button>';
    });
    document.getElementById('tabs').innerHTML = html;
  };

  NS.monthStepper = function(){
    return '<div class="stepper"><button data-act="mesPrev">‹</button><span>'+NS.monthLabel(NS.state.mes)+'</span><button data-act="mesNext">›</button><button class="link" data-act="mesToday">Hoje</button></div>';
  };

})(window.FinFam);
