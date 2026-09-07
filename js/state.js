// ===== ESTADO GLOBAL =====
(function(NS){
  'use strict';

  NS.state = {
    tab: 'painel',
    mes: NS.monthStr(new Date()),
    compradoFiltro: 'todas'
  };

  NS.entradasMes = function(m){
    return NS.lsGet('entradas').filter(r => (r.data||'').startsWith(m));
  };

  NS.saidasMes = function(m){
    return NS.lsGet('saidas').filter(r => (r.data||'').startsWith(m));
  };

  NS.totalEntradas = function(m){
    return NS.entradasMes(m).reduce((s,r) => s + (+r.valor||0), 0);
  };

  NS.totalSaidas = function(m){
    return NS.saidasMes(m).reduce((s,r) => s + (+r.valor||0), 0);
  };

  NS.parcelasAtivasMes = function(){
    return NS.lsGet('dividas')
      .filter(d => d.status !== 'Quitada')
      .reduce((s,d) => s + ((+d.parcelasPagas||0) < (+d.parcelasTotal||0) ? (+d.valorParcela||0) : 0), 0);
  };

})(window.FinFam);
