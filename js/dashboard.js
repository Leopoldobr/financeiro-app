// ===== PAINEL / DASHBOARD =====
(function(NS){
  'use strict';

  function kpi(t, v, cls){
    return '<div class="kpi '+cls+'"><div class="kpi-t">'+t+'</div><div class="kpi-v">'+v+'</div></div>';
  }

  NS.renderPainel = function(){
    const m = NS.state.mes;
    const entradas = NS.totalEntradas(m);
    const saidas = NS.totalSaidas(m);
    const saldo = entradas - saidas;
    const parcelas = NS.parcelasAtivasMes();
    const capacidade = saldo - parcelas;
    const divs = NS.lsGet('dividas').filter(d => d.status !== 'Quitada');
    const totalDevendo = divs.reduce((s,d) => s + ((+d.valorTotal||0)-(+d.valorPago||0)), 0);
    const empr = NS.lsGet('emprestimos').filter(e => e.status !== 'Quitado');
    const aReceber = empr.reduce((s,e) => s + ((+e.valor||0)-((+e.recebidas||0)*(+e.valorParcela||0))), 0);
    const comprasPend = NS.lsGet('compras').filter(c => !c.comprado);
    const comprasEst = comprasPend.reduce((s,c) => s + (+c.valorEstimado||0), 0);
    const compMetas = entradas > 0 ? (saidas+parcelas)/entradas*100 : 0;

    let semaforoCls = 'ok', semTx = 'Fluxo saudável ✓';
    if(capacidade < 0){ semaforoCls = 'danger'; semTx = '⚠️ Parcelas maiores que o saldo'; }
    else if(compMetas > 80){ semaforoCls = 'alert'; semTx = '⚠️ Comprometendo '+compMetas.toFixed(0)+'% da renda'; }

    let html = '<div class="viewhead"><h2>📊 Painel de '+NS.monthLabel(m)+'</h2></div>' + NS.monthStepper();
    html += '<div class="semaforo '+semaforoCls+'">'+semTx+'</div>';
    html += '<div class="grid">';
    html += kpi('Entradas', NS.BRL(entradas), 'pos');
    html += kpi('Saídas', NS.BRL(saidas), 'neg');
    html += kpi('Saldo do mês', NS.BRL(saldo), saldo>=0?'pos':'neg');
    html += kpi('Parcelas p/ pagar', NS.BRL(parcelas), 'warn');
    html += kpi('Capacidade p/ dívidas', NS.BRL(capacidade), capacidade>=0?'pos':'neg');
    html += kpi('Devendo total', NS.BRL(totalDevendo), 'warn');
    html += kpi('A receber', NS.BRL(aReceber), 'pos');
    html += kpi('Compras pendentes', NS.BRL(comprasEst), 'muted');
    html += '</div>';
    html += '<div class="hint" style="margin-top:14px">Comprometimento da renda</div>';
    html += '<div class="bar-track"><div class="bar-fill" style="width:'+Math.min(100,compMetas)+'%;background:'+(compMetas>80?'var(--neg)':compMetas>50?'var(--warn)':'var(--accent)')+'"></div></div>';
    html += '<div class="hint">'+compMetas.toFixed(0)+'% usado (saídas + parcelas)</div>';
    if(capacidade < 0){
      html += '<div class="alert-box">⚠️ Suas parcelas ('+NS.BRL(parcelas)+') são maiores que o saldo do mês ('+NS.BRL(saldo)+'). Ação: renegociar ou buscar renda extra.</div>';
    }
    html += '<h3 class="sec">⚡ Registro rápido</h3>';
    html += '<div class="filter-row">';
    html += '<button class="filter-btn" data-act="quickEntry">+ Entrada</button>';
    html += '<button class="filter-btn" data-act="quickOut">− Saída</button>';
    html += '</div>';
    html += '<div class="actions-row"><button class="btn primary sm" data-act="rodarAuto">⚡ Rodar automações</button></div>';
    NS.app().innerHTML = html;
  };

})(window.FinFam);
