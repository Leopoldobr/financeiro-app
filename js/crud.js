// ===== CRUD VIEWS =====
(function(NS){
  'use strict';

  function filteredRows(table){
    let rows = NS.lsGet(table);
    if(['entradas','saidas','compras'].includes(table)){
      rows = rows.filter(r => (r.data||'').startsWith(NS.state.mes));
    }
    if(table === 'compras' && NS.state.compradoFiltro && NS.state.compradoFiltro !== 'todas'){
      rows = rows.filter(r => NS.state.compradoFiltro === 'comprados' ? r.comprado : !r.comprado);
    }
    return rows;
  }

  function compradoFilter(){
    const v = NS.state.compradoFiltro || 'todas';
    return '<div class="filter-row"><button class="filter-btn'+(v==='todas'?' active':'')+'" data-filter="comprado" data-val="todas">Todas</button><button class="filter-btn'+(v==='pendentes'?' active':'')+'" data-filter="comprado" data-val="pendentes">Pendentes</button><button class="filter-btn'+(v==='comprados'?' active':'')+'" data-filter="comprado" data-val="comprados">Comprados</button></div>';
  }

  function tableSummary(table, rows){
    if(table==='entradas'||table==='saidas'){
      const t = rows.reduce((s,r) => s + (+r.valor||0), 0);
      return '<div class="sum">Total: <b>'+NS.BRL(t)+'</b></div>';
    }
    if(table==='dividas'){
      const dev = rows.reduce((s,d) => s + ((+d.valorTotal||0)-(+d.valorPago||0)), 0);
      const par = rows.filter(d => d.status!=='Quitada').reduce((s,d) => s + (+d.valorParcela||0), 0);
      return '<div class="sum">Devendo: <b>'+NS.BRL(dev)+'</b> · Parcelas/mês: <b>'+NS.BRL(par)+'</b></div>';
    }
    if(table==='emprestimos'){
      const ar = rows.reduce((s,e) => s + ((+e.valor||0)-((+e.recebidas||0)*(+e.valorParcela||0))), 0);
      return '<div class="sum">A receber: <b>'+NS.BRL(ar)+'</b></div>';
    }
    if(table==='compras'){
      const est = rows.reduce((s,c) => s + (+c.valorEstimado||0), 0);
      const real = rows.filter(c => c.comprado).reduce((s,c) => s + (+c.valorReal||0), 0);
      return '<div class="sum">Estimado: <b>'+NS.BRL(est)+'</b> · Gasto: <b>'+NS.BRL(real)+'</b></div>';
    }
    return '';
  }

  function renderRowCard(table, r){
    const schema = NS.SCHEMA[table];
    const titleKey = (schema.fields.find(f => f.type==='text'&&f.required) || schema.fields[0]).key;
    let html = '<div class="card"><div><div class="card-title">'+NS.escapeHtml(r[titleKey]||'(sem título)')+'</div>';
    schema.fields.forEach(f => {
      if(f.key===titleKey || f.type==='textarea' || f.type==='hidden') return;
      let v = r[f.key];
      if(v===undefined || v===null || v==='') return;
      let disp = f.type==='number' ? NS.BRL(v) : (f.type==='checkbox' ? (v?'Sim':'Não') : (f.type==='date' ? NS.fmtDate(v) : v));
      html += '<div class="card-line"><span>'+f.label+'</span><b>'+NS.escapeHtml(String(disp))+'</b></div>';
    });
    html += '</div><div class="card-actions">';
    if(table==='dividas' && r.status!=='Quitada') html += '<button class="icon-btn" data-act="action" data-table="'+table+'" data-id="'+r.id+'" data-actionkey="pagar" title="Pagar parcela">💳</button>';
    if(table==='compras' && !r.comprado) html += '<button class="icon-btn" data-act="action" data-table="'+table+'" data-id="'+r.id+'" data-actionkey="lancar" title="Lançar como saída">🛒</button>';
    html += '<button class="icon-btn" data-act="edit" data-table="'+table+'" data-id="'+r.id+'" title="Editar">✎</button>';
    html += '<button class="icon-btn danger" data-act="del" data-table="'+table+'" data-id="'+r.id+'" title="Excluir">🗑</button>';
    html += '</div></div>';
    return html;
  }

  NS.renderTable = function(table){
    const schema = NS.SCHEMA[table];
    let html = '<div class="viewhead"><h2>'+schema.icon+' '+schema.label+'</h2><button class="btn primary sm" data-act="new" data-table="'+table+'">+ Novo</button></div>';
    if(['entradas','saidas','compras'].includes(table)) html += NS.monthStepper();
    if(table === 'compras') html += compradoFilter();
    const rows = filteredRows(table);
    html += tableSummary(table, rows);
    if(!rows.length){
      html += '<p class="empty">Nenhum registro.</p>';
    } else {
      html += '<div class="list">';
      rows.slice().sort((a,b) => (b.data||'').localeCompare(a.data||'') || (b.createdAt||0)-(a.createdAt||0)).forEach(r => {
        html += renderRowCard(table, r);
      });
      html += '</div>';
    }
    NS.app().innerHTML = html;
  };

})(window.FinFam);
