// ===== AUTOMAÇÕES =====
(function(NS){
  'use strict';

  NS.gerarMes = function(){
    const mes = NS.state.mes;
    let criadas = 0;
    NS.lsGet('recorrencias').forEach(r => {
      if(!r.ativo) return;
      const target = mes + '-' + String(r.dia).padStart(2,'0');
      if(r.tipo === 'Saída'){
        const s = NS.lsGet('saidas');
        if(s.some(x => x.recorrenciaId === r.id && x.data.startsWith(mes))) return;
        s.push({id:NS.uid(), data:target, descricao:r.descricao, categoria:r.categoria, valor:r.valor, forma:'Auto', vinculo:'Recorrência', obs:r.obs||'', recorrenciaId:r.id, createdAt:Date.now(), updatedAt:Date.now()});
        NS.lsSet('saidas', s);
        criadas++;
      } else {
        const e = NS.lsGet('entradas');
        if(e.some(x => x.recorrenciaId === r.id && x.data.startsWith(mes))) return;
        e.push({id:NS.uid(), data:target, descricao:r.descricao, categoria:r.categoria, valor:r.valor, obs:r.obs||'', recorrenciaId:r.id, createdAt:Date.now(), updatedAt:Date.now()});
        NS.lsSet('entradas', e);
        criadas++;
      }
    });
    return criadas;
  };

  NS.pagarParcela = function(row){
    NS.openCustomForm('💳 Pagar parcela — '+row.credor, [
      {key:'valor', label:'Valor pago (R$)', type:'number', default: row.valorParcela||0, required:true},
      {key:'data', label:'Data', type:'date', default: NS.todayISO()}
    ], data => {
      const divs = NS.lsGet('dividas');
      const d = divs.find(x => x.id === row.id);
      const v = parseFloat(data.valor) || 0;
      d.valorPago = (+d.valorPago||0) + v;
      d.parcelasPagas = (+d.parcelasPagas||0) + 1;
      if(d.parcelasPagas >= (+d.parcelasTotal||0)) d.status = 'Quitada';
      NS.lsSet('dividas', divs);
      const s = NS.lsGet('saidas');
      s.push({id:NS.uid(), data:data.data||NS.todayISO(), descricao:'Parcela '+d.parcelasPagas+'/'+d.parcelasTotal+' — '+d.credor, categoria:'Dívida/Parcela', valor:v, forma:'Auto', vinculo:d.credor, createdAt:Date.now(), updatedAt:Date.now()});
      NS.lsSet('saidas', s);
      NS.toast('Parcela registrada ✓');
    });
  };

  NS.lancarCompra = function(row){
    if(row.lancado){ NS.toast('Já lançado'); return; }
    NS.openCustomForm('🛒 Lançar compra — '+row.item, [
      {key:'valor', label:'Valor gasto (R$)', type:'number', default: row.valorReal||row.valorEstimado||0, required:true},
      {key:'data', label:'Data', type:'date', default: row.compradoEm||NS.todayISO()}
    ], data => {
      const compras = NS.lsGet('compras');
      const c = compras.find(x => x.id === row.id);
      c.comprado = true;
      c.compradoEm = data.data || NS.todayISO();
      c.valorReal = parseFloat(data.valor) || 0;
      c.lancado = true;
      NS.lsSet('compras', compras);
      const s = NS.lsGet('saidas');
      s.push({id:NS.uid(), data:c.compradoEm, descricao:c.item, categoria:c.categoria, valor:c.valorReal, forma:'Auto', vinculo:'Compra', createdAt:Date.now(), updatedAt:Date.now()});
      NS.lsSet('saidas', s);
      NS.toast('Lançado como saída ✓');
    });
  };

  NS.runAction = function(table, key, row){
    if(key === 'pagar') return NS.pagarParcela(row);
    if(key === 'lancar') return NS.lancarCompra(row);
  };

})(window.FinFam);
