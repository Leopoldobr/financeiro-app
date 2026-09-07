// ===== UTILITÁRIOS GLOBAIS =====
window.FinFam = window.FinFam || {};

(function(NS){
  'use strict';

  const PREFIX = 'finfam:';

  NS.uid = function(){
    return Date.now().toString(36) + Math.random().toString(36).slice(2,8);
  };

  NS.BRL = function(n){
    return 'R$ ' + (+n||0).toLocaleString('pt-BR', {minimumFractionDigits:2, maximumFractionDigits:2});
  };

  NS.monthStr = function(d){
    return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0');
  };

  NS.monthLabel = function(m){
    const n = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
    const p = m.split('-');
    return n[parseInt(p[1])-1] + '/' + p[0];
  };

  NS.shiftMonth = function(m, delta){
    let [y, mo] = m.split('-').map(Number);
    let ny = y, nmo = mo - 1 + delta;
    ny += Math.floor(nmo / 12);
    nmo = ((nmo % 12) + 12) % 12;
    return ny + '-' + String(nmo+1).padStart(2,'0');
  };

  NS.todayISO = function(){
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
  };

  NS.fmtDate = function(iso){
    if(!iso) return '';
    const p = iso.split('-');
    return p[2] + '/' + p[1];
  };

  NS.fmtDateISO = function(d){
    return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
  };

  NS.fmtDateLong = function(d){
    const w = ['dom','seg','ter','qua','qui','sex','sáb'][d.getDay()];
    return String(d.getDate()).padStart(2,'0') + '/' + String(d.getMonth()+1).padStart(2,'0') + ' (' + w + ')';
  };

  NS.escapeHtml = function(s){
    return String(s==null?'':s).replace(/[&<>"']/g, c => ({
      '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
    }[c]));
  };

  NS.toast = function(msg){
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(t._t);
    t._t = setTimeout(() => t.hidden = true, 2200);
  };

  NS.app = function(){ return document.getElementById('app'); };

  // Storage helpers
  NS.lsGet = function(t){
    try { return JSON.parse(localStorage.getItem(PREFIX+t) || '[]'); }
    catch(e) { return []; }
  };

  NS.lsSet = function(t, d){
    localStorage.setItem(PREFIX+t, JSON.stringify(d));
  };

  // Helpers de data para vencimentos
  NS.nextDateOnDay = function(from, day){
    day = parseInt(day) || 1;
    let y = from.getFullYear(), m = from.getMonth();
    let d = new Date(y, m, day);
    if(d < from){
      m++;
      if(m > 11){ m = 0; y++; }
      d = new Date(y, m, day);
    }
    return d;
  };

  NS.nextMonthSameDay = function(dt){
    let y = dt.getFullYear(), m = dt.getMonth() + 1;
    if(m > 11){ m = 0; y++; }
    return new Date(y, m, dt.getDate());
  };

})(window.FinFam);
