// ===== ROTINAS =====
(function(NS){
  'use strict';

  const DEFAULT_ROUTINES = {
    diario: [
      {id:'r1', text:'Verificar entradas e saídas do dia'},
      {id:'r2', text:'Anotar todos os gastos em dinheiro'},
      {id:'r3', text:'Checar se venceu alguma conta hoje'}
    ],
    semanal: [
      {id:'r4', text:'Revisar lista de compras e planejar mercado'},
      {id:'r5', text:'Conferir extratos bancários'},
      {id:'r6', text:'Atualizar parcelas pagas'}
    ],
    mensal: [
      {id:'r7', text:'Fechar balanço do mês (entradas vs saídas)'},
      {id:'r8', text:'Revisar dívidas: ainda cabem no orçamento?'},
      {id:'r9', text:'Checar empréstimos concedidos: alguém atrasou?'},
      {id:'r10', text:'Gerar recorrências do mês seguinte'},
      {id:'r11', text:'Atualizar metas e capacidade de pagamento'}
    ]
  };

  function getRoutines(){ try{ return JSON.parse(localStorage.getItem('finfam:routines')); }catch(e){ return null; } }
  function saveRoutines(r){ localStorage.setItem('finfam:routines', JSON.stringify(r)); }
  function ensureRoutines(){ if(!getRoutines()) saveRoutines(DEFAULT_ROUTINES); }

  function toggleRoutine(period, rid){
    const r = getRoutines();
    if(!r[period]) return;
    const t = r[period].find(x => x.id === rid);
    if(t) t.done = !t.done;
    saveRoutines(r);
    NS.render();
  }

  NS.renderRotinas = function(){
    ensureRoutines();
    const r = getRoutines();
    let html = '<div class="viewhead"><h2>✅ Rotinas</h2><button class="btn ghost sm" data-act="resetRoutines">Resetar padrão</button></div>';
    const periods = [['diario','Diário','☀'], ['semanal','Semanal','📅'], ['mensal','Mensal','🗓']];
    periods.forEach(p => {
      const tasks = r[p[0]] || [];
      const doneCount = tasks.filter(t => t.done).length;
      html += '<div class="routine-day"><div class="routine-title">'+p[2]+' '+p[1]+' <span style="font-size:12px;color:var(--muted)">('+doneCount+'/'+tasks.length+')</span></div>';
      tasks.forEach(t => {
        html += '<div class="task"><div class="task-check'+(t.done?' done':'')+'" data-act="toggleRoutine" data-period="'+p[0]+'" data-rid="'+t.id+'">'+(t.done?'✓':'')+'</div><span class="task-label'+(t.done?' done':'')+'">'+NS.escapeHtml(t.text)+'</span></div>';
      });
      html += '</div>';
    });
    NS.app().innerHTML = html;
  };

  NS.toggleRoutine = toggleRoutine;
  NS.resetRoutines = function(){ saveRoutines(DEFAULT_ROUTINES); NS.render(); };

})(window.FinFam);
