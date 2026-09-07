// ===== APP / INIT =====
(function(NS){
  'use strict';

  NS.render = function(){
    NS.renderTabs();
    const tab = NS.state.tab;
    if(tab === 'painel') NS.renderPainel();
    else if(tab === 'pdf') NS.renderPdfView();
    else if(tab === 'rotinas') NS.renderRotinas();
    else if(tab === 'acoes') NS.renderAcoes();
    else if(tab === 'agenda') NS.renderAgenda();
    else NS.renderTable(tab);
  };

  // Delegação de eventos global
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if(!el) return;
    const act = el.dataset.act;

    if(act === 'tab'){ NS.state.tab = el.dataset.tab; NS.render(); return; }
    if(act === 'new'){ NS.openForm(el.dataset.table, null); return; }
    if(act === 'edit'){
      const t = el.dataset.table;
      NS.openForm(t, NS.lsGet(t).find(r => r.id === el.dataset.id));
      return;
    }
    if(act === 'del'){
      const t = el.dataset.table;
      const r = NS.lsGet(t).find(x => x.id === el.dataset.id);
      if(confirm('Excluir?')){
        NS.lsSet(t, NS.lsGet(t).filter(x => x.id !== el.dataset.id));
        NS.render();
      }
      return;
    }
    if(act === 'action'){
      const t = el.dataset.table;
      NS.runAction(t, el.dataset.actionkey, NS.lsGet(t).find(x => x.id === el.dataset.id));
      return;
    }
    if(act === 'mesPrev'){ NS.state.mes = NS.shiftMonth(NS.state.mes, -1); NS.render(); return; }
    if(act === 'mesNext'){ NS.state.mes = NS.shiftMonth(NS.state.mes, 1); NS.render(); return; }
    if(act === 'mesToday'){ NS.state.mes = NS.monthStr(new Date()); NS.render(); return; }
    if(act === 'rodarAuto'){
      const n = NS.gerarMes();
      NS.toast((n ? n+' recorrências geradas. ' : '') + 'Automações ok ✓');
      NS.render();
      return;
    }
    if(act === 'toggleRoutine'){ NS.toggleRoutine(el.dataset.period, el.dataset.rid); return; }
    if(act === 'resetRoutines'){ NS.resetRoutines(); return; }
    if(act === 'quickEntry'){
      NS.openCustomForm('➕ Entrada rápida', [
        {key:'descricao', label:'Descrição', type:'text', required:true},
        {key:'valor', label:'Valor (R$)', type:'number', required:true},
        {key:'data', label:'Data', type:'date', default:NS.todayISO()}
      ], data => {
        const e = NS.lsGet('entradas');
        e.push({id:NS.uid(), data:data.data||NS.todayISO(), descricao:data.descricao, categoria:'Outro', valor:parseFloat(data.valor)||0, createdAt:Date.now(), updatedAt:Date.now()});
        NS.lsSet('entradas', e);
        NS.toast('Entrada registrada ✓');
        NS.render();
      });
      NS.showModal();
      return;
    }
    if(act === 'quickOut'){
      NS.openCustomForm('− Saída rápida', [
        {key:'descricao', label:'Descrição', type:'text', required:true},
        {key:'valor', label:'Valor (R$)', type:'number', required:true},
        {key:'data', label:'Data', type:'date', default:NS.todayISO()},
        {key:'categoria', label:'Categoria', type:'select', options:['Mercado','Farmácia','Transporte','Moradia','Conta fixa','Lazer','Saúde','Outro']}
      ], data => {
        const s = NS.lsGet('saidas');
        s.push({id:NS.uid(), data:data.data||NS.todayISO(), descricao:data.descricao, categoria:data.categoria||'Outro', valor:parseFloat(data.valor)||0, forma:'Pix', createdAt:Date.now(), updatedAt:Date.now()});
        NS.lsSet('saidas', s);
        NS.toast('Saída registrada ✓');
        NS.render();
      });
      NS.showModal();
      return;
    }
    if(act === 'importPdf'){ NS.importPdf(parseInt(el.dataset.idx)); return; }
  });

  // Filtros
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-filter]');
    if(!el) return;
    if(el.dataset.filter === 'comprado'){
      NS.state.compradoFiltro = el.dataset.val;
      NS.render();
    }
  });

  // Init
  document.addEventListener('DOMContentLoaded', () => {
    NS.render();
  });

})(window.FinFam);
