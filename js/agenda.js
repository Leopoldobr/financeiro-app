// ===== AGENDA DE VENCIMENTOS =====
(function(NS){
  'use strict';

  function buildVencimentos(){
    const out = [];
    const hoje = new Date(); hoje.setHours(0,0,0,0);
    const limite = new Date(hoje); limite.setDate(limite.getDate() + 60);

    NS.lsGet('dividas').forEach(d => {
      if(d.status === 'Quitada') return;
      const rest = (+d.parcelasTotal||0) - (+d.parcelasPagas||0);
      for(let i=0; i<rest; i++){
        let dt = NS.nextDateOnDay(hoje, d.vencimento);
        if(i > 0) dt = NS.nextMonthSameDay(dt);
        if(dt > limite) break;
        out.push({data:dt, tipo:'Pagar', titulo:'Parcela '+(+d.parcelasPagas+1+i)+'/'+d.parcelasTotal+' — '+d.credor, valor:d.valorParcela, tag:'neg'});
      }
    });

    NS.lsGet('emprestimos').forEach(e => {
      if(e.status === 'Quitado') return;
      const rest = (+e.parcelas||1) - (+e.recebidas||0);
      for(let i=0; i<rest; i++){
        let dt = NS.nextDateOnDay(hoje, e.vencimento);
        if(i > 0) dt = NS.nextMonthSameDay(dt);
        if(dt > limite) break;
        out.push({data:dt, tipo:'Receber', titulo:'Parcela '+(+e.recebidas+1+i)+' — '+e.devedor, valor:e.valorParcela, tag:'pos'});
      }
    });

    NS.lsGet('recorrencias').forEach(r => {
      if(!r.ativo) return;
      let dt = NS.nextDateOnDay(hoje, r.dia);
      if(dt <= limite){
        out.push({data:dt, tipo: r.tipo==='Entrada'?'Receber':'Pagar', titulo:r.descricao, valor:r.valor, tag: r.tipo==='Entrada'?'pos':'neg'});
        let dt2 = NS.nextMonthSameDay(dt);
        if(dt2 <= limite) out.push({data:dt2, tipo: r.tipo==='Entrada'?'Receber':'Pagar', titulo:r.descricao, valor:r.valor, tag: r.tipo==='Entrada'?'pos':'neg'});
      }
    });

    out.sort((a,b) => a.data - b.data);
    return out;
  }

  NS.renderAgenda = function(){
    const v = buildVencimentos();
    let html = '<div class="viewhead"><h2>📅 Agenda (próx. 60 dias)</h2></div>';
    if(!v.length){
      html += '<p class="empty">Nada pendente 🎉</p>';
    } else {
      const hoje = new Date(); hoje.setHours(0,0,0,0);
      let cur = null;
      v.forEach(item => {
        const ds = NS.fmtDateISO(item.data);
        if(ds !== cur){
          cur = ds;
          html += '<div style="font-weight:700;margin:14px 0 6px;color:var(--muted);font-size:13px;text-transform:uppercase">'+NS.fmtDateLong(item.data)+'</div>';
        }
        const diff = Math.round((item.data - hoje) / 86400000);
        let badge = diff<0?'Vencido':diff===0?'HOJE':diff<=3?'Prazo curto':'Em '+diff+'d';
        html += '<div class="card"><div><div class="card-title">'+NS.escapeHtml(item.titulo)+'</div><div style="font-size:12px;color:var(--muted)">'+badge+'</div></div><div style="text-align:right"><b class="'+(item.tag==='pos'?'pos':'neg')+'">'+NS.BRL(item.valor)+'</b></div></div>';
      });
    }
    NS.app().innerHTML = html;
  };

})(window.FinFam);
