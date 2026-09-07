// ===== AÇÕES NECESSÁRIAS =====
(function(NS){
  'use strict';

  function buildActions(){
    const actions = [];
    const hoje = new Date(); hoje.setHours(0,0,0,0);
    const m = NS.state.mes;

    // Vencimentos de dívidas (próximos 7 dias)
    NS.lsGet('dividas').forEach(d => {
      if(d.status === 'Quitada') return;
      const rest = (+d.parcelasTotal||0) - (+d.parcelasPagas||0);
      if(rest <= 0) return;
      const vencDay = parseInt(d.vencimento) || 1;
      let dt = NS.nextDateOnDay(hoje, vencDay);
      const diff = Math.round((dt - hoje) / 86400000);
      if(diff <= 7){
        actions.push({tipo:'pay', prioridade: diff<=3?1:2, ico:'💳', titulo:'Pagar parcela', sub: d.credor+' — parcela '+(+d.parcelasPagas+1)+'/'+d.parcelasTotal, valor: d.valorParcela, diff});
      }
    });

    // Empréstimos a receber (próximos 7 dias)
    NS.lsGet('emprestimos').forEach(e => {
      if(e.status === 'Quitado') return;
      const rest = (+e.parcelas||1) - (+e.recebidas||0);
      if(rest <= 0) return;
      const vencDay = parseInt(e.vencimento) || 1;
      let dt = NS.nextDateOnDay(hoje, vencDay);
      const diff = Math.round((dt - hoje) / 86400000);
      if(diff <= 7){
        actions.push({tipo:'recv', prioridade: diff<=3?1:2, ico:'🤝', titulo:'Cobrar empréstimo', sub: e.devedor+' — parcela '+(+e.recebidas+1), valor: e.valorParcela, diff});
      }
    });

    // Compras pendentes com valor alto
    NS.lsGet('compras').forEach(c => {
      if(c.comprado) return;
      if((+c.valorEstimado||0) >= 100){
        actions.push({tipo:'rev', prioridade:3, ico:'🛒', titulo:'Revisar compra', sub: c.item+' ('+NS.BRL(c.valorEstimado)+')', valor: c.valorEstimado, diff:null});
      }
    });

    // Dívidas com juros alto
    NS.lsGet('dividas').forEach(d => {
      if(d.status === 'Quitada') return;
      if((+d.juros||0) > 5){
        actions.push({tipo:'rev', prioridade:1, ico:'⚠️', titulo:'Renegociar dívida', sub: d.credor+' — juros de '+d.juros+'%/mês', valor: d.valorTotal, diff:null});
      }
    });

    // Capacidade negativa
    const cap = NS.totalEntradas(m) - NS.totalSaidas(m) - NS.parcelasAtivasMes();
    if(cap < 0){
      actions.push({tipo:'rev', prioridade:1, ico:'🚨', titulo:'Saldo negativo no mês', sub: 'Capacidade: '+NS.BRL(cap)+' — revise gastos ou negocie', valor: null, diff:null});
    }

    actions.sort((a,b) => a.prioridade - b.prioridade);
    return actions;
  }

  NS.renderAcoes = function(){
    const actions = buildActions();
    let html = '<div class="viewhead"><h2>⚡ Ações necessárias</h2></div>';
    if(!actions.length){
      html += '<p class="empty">Nenhuma ação urgente 🎉</p>';
    } else {
      html += '<div class="hint">'+actions.length+' ação(ões) pendente(s)</div>';
      actions.forEach(a => {
        const icoCls = a.tipo==='pay'?'pay':a.tipo==='recv'?'recv':'rev';
        const valCls = a.tipo==='pay'?'neg':'pos';
        const diffTx = a.diff!==null ? (a.diff===0?'HOJE':a.diff===1?'Amanhã':'Em '+a.diff+'d') : '';
        html += '<div class="action"><div class="action-info"><div class="action-ico '+icoCls+'">'+a.ico+'</div><div><div class="action-title">'+a.titulo+'</div><div class="action-sub">'+NS.escapeHtml(a.sub)+'</div></div></div><div style="text-align:right">'+(a.valor!==null?'<div class="action-val '+valCls+'">'+NS.BRL(a.valor)+'</div>':'')+(diffTx?'<div style="font-size:11px;color:var(--muted)">'+diffTx+'</div>':'')+'</div></div>';
      });
    }
    NS.app().innerHTML = html;
  };

})(window.FinFam);
