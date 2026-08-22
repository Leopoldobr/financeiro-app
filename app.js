(function(){
'use strict';

/* ===== CONFIG / SETTINGS (nuvem opcional) ===== */
const APP = { supabaseUrl:'', supabaseKey:'', cloudEnabled:false };
function saveSettings(){ localStorage.setItem('finfam:settings', JSON.stringify(APP)); }
function loadSettings(){ try{ Object.assign(APP, JSON.parse(localStorage.getItem('finfam:settings')||'{}')); }catch(e){} }

/* ===== STORAGE LOCAL ===== */
const PREFIX='finfam:';
function lsGet(t){ try{ return JSON.parse(localStorage.getItem(PREFIX+t)||'[]'); }catch(e){ return []; } }
function lsSet(t,d){ localStorage.setItem(PREFIX+t, JSON.stringify(d)); }
function uid(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,8); }

/* ===== CLOUD SYNC (Supabase, opcional) ===== */
async function cloudPush(table){
  if(!APP.cloudEnabled||!APP.supabaseUrl) return;
  try{
    const data=lsGet(table);
    const payload=data.map(r=>({id:table+':'+r.id, tabela:table, dados:r, updated_at:new Date().toISOString()}));
    await fetch(APP.supabaseUrl+'/rest/v1/registros',{
      method:'POST',
      headers:{'Content-Type':'application/json','apikey':APP.supabaseKey,'Authorization':'Bearer '+APP.supabaseKey,'Prefer':'resolution=merge-duplicates'},
      body:JSON.stringify(payload)
    });
  }catch(e){ console.warn('push falhou',e); }
}
async function cloudPull(){
  if(!APP.cloudEnabled||!APP.supabaseUrl){ toast('Nuvem não configurada'); return; }
  try{
    const res=await fetch(APP.supabaseUrl+'/rest/v1/registros?select=*',{headers:{'apikey':APP.supabaseKey,'Authorization':'Bearer '+APP.supabaseKey}});
    const rows=await res.json();
    const byT={};
    rows.forEach(r=>{ (byT[r.tabela]=byT[r.tabela]||[]).push(r.dados); });
    Object.keys(byT).forEach(t=> lsSet(t,byT[t]));
    toast('Sincronizado ✓'); render();
  }catch(e){ toast('Falha ao sincronizar'); }
}

/* ===== SCHEMA (modelo de dados) ===== */
const SCHEMA = {
  entradas:{ label:'Entradas', icon:'➕', filters:['mes'], fields:[
    {key:'data',label:'Data',type:'date',required:true},
    {key:'descricao',label:'Descrição',type:'text',required:true},
    {key:'categoria',label:'Categoria',type:'select',options:['Salário','Bico','Venda','Recebimento de empréstimo','Outro'],required:true},
    {key:'valor',label:'Valor (R$)',type:'number',required:true},
    {key:'obs',label:'Obs',type:'textarea'},
  ]},
  saidas:{ label:'Saídas / Gastos', icon:'➖', filters:['mes'], fields:[
    {key:'data',label:'Data',type:'date',required:true},
    {key:'descricao',label:'Descrição',type:'text',required:true},
    {key:'categoria',label:'Categoria',type:'select',options:['Mercado','Farmácia','Transporte','Moradia','Conta fixa','Lazer','Saúde','Educação','Dívida/Parcela','Outro'],required:true},
    {key:'valor',label:'Valor (R$)',type:'number',required:true},
    {key:'forma',label:'Forma de pagamento',type:'select',options:['Dinheiro','Pix','Débito','Crédito','Boleto'],default:'Pix'},
    {key:'vinculo',label:'Vínculo',type:'text',placeholder:'ex: Dívida Banco X (parcela 3)'},
    {key:'obs',label:'Obs',type:'textarea'},
  ]},
  dividas:{ label:'Dívidas / Crédito', icon:'💳', filters:[], actions:[
    {key:'pagarParcela',label:'Registrar pagamento de parcela'},
  ], fields:[
    {key:'credor',label:'Credor / Banco',type:'text',required:true},
    {key:'descricao',label:'Descrição',type:'text'},
    {key:'tipo',label:'Tipo',type:'select',options:['Cartão de crédito','Empréstimo bancário','Empréstimo pessoal/familiar','Cheque especial','Outro'],required:true},
    {key:'valorTotal',label:'Valor total devido (R$)',type:'number',required:true},
    {key:'valorPago',label:'Já pago (R$)',type:'number',default:0},
    {key:'parcelasTotal',label:'Nº de parcelas',type:'number',required:true},
    {key:'parcelasPagas',label:'Parcelas pagas',type:'number',default:0},
    {key:'valorParcela',label:'Valor da parcela (R$)',type:'number',required:true},
    {key:'vencimento',label:'Dia do vencimento (1-30)',type:'number',required:true},
    {key:'juros',label:'Juros ao mês (%)',type:'number',default:0},
    {key:'status',label:'Situação',type:'select',options:['Ativa','Quitada','Negociando'],required:true},
    {key:'obs',label:'Obs',type:'textarea'},
  ]},
  emprestimos:{ label:'Empréstimos concedidos', icon:'🤝', filters:[], fields:[
    {key:'devedor',label:'Para quem',type:'text',required:true},
    {key:'descricao',label:'Motivo',type:'text'},
    {key:'valor',label:'Valor emprestado (R$)',type:'number',required:true},
    {key:'data',label:'Data do empréstimo',type:'date',required:true},
    {key:'parcelas',label:'Nº de parcelas p/ receber',type:'number',default:1},
    {key:'valorParcela',label:'Valor por parcela (R$)',type:'number',required:true},
    {key:'recebidas',label:'Parcelas recebidas',type:'number',default:0},
    {key:'vencimento',label:'Dia do vencimento (1-30)',type:'number',required:true},
    {key:'status',label:'Situação',type:'select',options:['Pendente','Recebendo','Quitado'],required:true},
    {key:'contato',label:'Contato',type:'text'},
    {key:'obs',label:'Obs',type:'textarea'},
  ]},
  compras:{ label:'Lista de compras', icon:'🛒', filters:['mes'], actions:[
    {key:'lancarCompra',label:'Lançar como saída (pago)'},
  ], fields:[
    {key:'data',label:'Data',type:'date',required:true},
    {key:'item',label:'Item',type:'text',required:true},
    {key:'categoria',label:'Categoria',type:'select',options:['Mercado','Farmácia','Casa','Transporte','Lazer','Outro'],required:true},
    {key:'qtd',label:'Qtd',type:'text'},
    {key:'valorEstimado',label:'Valor estimado (R$)',type:'number',default:0},
    {key:'comprado',label:'Comprado?',type:'checkbox'},
    {key:'valorReal',label:'Valor gasto (R$)',type:'number',default:0},
    {key:'compradoEm',label:'Comprado em',type:'date'},
    {key:'obs',label:'Obs',type:'textarea'},
  ]},
  recorrencias:{ label:'Recorrências / Contas fixas', icon:'🔁', filters:[], actions:[
    {key:'gerarMes',label:'Gerar lançamentos do mês atual'},
  ], fields:[
    {key:'descricao',label:'Descrição',type:'text',required:true},
    {key:'categoria',label:'Categoria',type:'select',options:['Moradia','Água','Luz','Internet','Telefone','Transporte','Escola','Saúde','Outro'],required:true},
    {key:'tipo',label:'Tipo',type:'select',options:['Saída','Entrada'],required:true},
    {key:'valor',label:'Valor (R$)',type:'number',required:true},
    {key:'dia',label:'Dia do mês (1-30)',type:'number',required:true},
    {key:'ativo',label:'Ativa?',type:'checkbox',default:true},
    {key:'obs',label:'Obs',type:'textarea'},
  ]},
};

/* ===== STATE ===== */
const state={ tab:'resumo', mes:monthStr(new Date()), compradoFiltro:'todas' };

/* ===== HELPERS ===== */
function app(){ return document.getElementById('app'); }
function BRL(n){ return 'R$ '+(+n||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}); }
function monthStr(d){ return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'); }
function monthLabel(m){ const names=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez']; const p=m.split('-'); return names[parseInt(p[1])-1]+'/'+p[0]; }
function shiftMonth(m,delta){ let [y,mo]=m.split('-').map(Number); let ny=y, nmo=mo-1+delta; ny+=Math.floor(nmo/12); nmo=((nmo%12)+12)%12; return ny+'-'+String(nmo+1).padStart(2,'0'); }
function todayISO(){ const d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
function fmtDate(iso){ if(!iso) return ''; const p=iso.split('-'); return p[2]+'/'+p[1]; }
function fmtDateISO(d){ return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
function fmtDateLong(d){ const w=['dom','seg','ter','qua','qui','sex','sáb'][d.getDay()]; return String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0')+' ('+w+')'; }
function escapeHtml(s){ return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function toast(msg){ const t=document.getElementById('toast'); t.textContent=msg; t.hidden=false; clearTimeout(t._t); t._t=setTimeout(()=>t.hidden=true,2200); }

/* ===== MODAL / FORM ===== */
function showModal(){ document.getElementById('modalBackdrop').hidden=false; }
function closeModal(){ document.getElementById('modalBackdrop').hidden=true; const f=document.getElementById('modalForm'); f.onsubmit=null; }
function fieldHTML(f,val){
  const id='f_'+f.key; let h='<div class="field">';
  h+='<label for="'+id+'">'+f.label+(f.required?' <span class="req">*</span>':'')+'</label>';
  if(f.type==='textarea'){ h+='<textarea id="'+id+'" '+(f.placeholder?'placeholder="'+escapeHtml(f.placeholder)+'"':'')+'>'+escapeHtml(val||'')+'</textarea>'; }
  else if(f.type==='select'){
    h+='<select id="'+id+'">';
    (f.options||[]).forEach(o=>{ h+='<option value="'+escapeHtml(o)+'"'+(String(val)===String(o)?' selected':'')+'>'+escapeHtml(o)+'</option>'; });
    h+='</select>';
  } else if(f.type==='checkbox'){ h+='<label class="check"><input type="checkbox" id="'+id+'"'+(val?' checked':'')+'/> Sim</label>'; }
  else {
    const type=f.type==='number'?'number':'date'==='date'?'date':'text';
    const step=f.type==='number'?' step="0.01"':'';
    h+='<input type="'+(f.type==='number'?'number':(f.type==='date'?'date':'text'))+'" id="'+id+'" value="'+escapeHtml(val!==undefined&&val!==null?val:'')+'"'+(f.required?' required':'')+step+(f.placeholder?' placeholder="'+escapeHtml(f.placeholder)+'"':'')+'>';
  }
  h+='</div>'; return h;
}
function collectForm(form,fields){
  const data={};
  fields.forEach(f=>{
    const el=form.querySelector('#f_'+f.key); if(!el) return;
    if(f.type==='checkbox') data[f.key]=el.checked;
    else if(f.type==='number') data[f.key]= el.value===''? null : parseFloat(el.value);
    else data[f.key]= el.value;
  });
  return data;
}
function bindFormSubmit(form,fields,onDone){
  form.onsubmit=(e)=>{ e.preventDefault(); const data=collectForm(form,fields); onDone(data); closeModal(); render(); };
}
function openForm(table,row){
  const schema=SCHEMA[table];
  document.getElementById('modalTitle').textContent=(row?'Editar':'Novo')+' — '+schema.label;
  const form=document.getElementById('modalForm');
  let html=''; schema.fields.forEach(f=>{ const v=row?row[f.key]:(f.default!==undefined?f.default:''); html+=fieldHTML(f,v); });
  form.innerHTML=html;
  bindFormSubmit(form,schema.fields,(data)=>{
    if(row){ data.id=row.id; data.createdAt=row.createdAt; } else { data.id=uid(); data.createdAt=Date.now(); }
    data.updatedAt=Date.now();
    const rows=lsGet(table); const idx=rows.findIndex(r=>r.id===data.id);
    if(idx>=0) rows[idx]=data; else rows.push(data);
    lsSet(table,rows); cloudPush(table); toast('Salvo ✓');
  });
  showModal();
}
function openCustomForm(title,fields,onSubmit){
  document.getElementById('modalTitle').textContent=title;
  const form=document.getElementById('modalForm');
  let html=''; fields.forEach(f=> html+=fieldHTML(f, f.default!==undefined?f.default:''));
  form.innerHTML=html;
  bindFormSubmit(form,fields,(data)=>{ onSubmit(data); });
  showModal();
}

/* ===== TABS / NAV ===== */
function renderTabs(){
  const tabs=[['resumo','📊','Resumo'],['entradas','➕','Entradas'],['saidas','➖','Saídas'],['dividas','💳','Dívidas'],['emprestimos','🤝','Emprést.'],['compras','🛒','Compras'],['recorrencias','🔁','Fixas'],['agenda','📅','Agenda']];
  let html='';
  tabs.forEach(t=>{ html+='<button class="tab'+(state.tab===t[0]?' active':'')+'" data-act="tab" data-tab="'+t[0]+'"><span>'+t[1]+'</span>'+t[2]+'</button>'; });
  document.getElementById('tabs').innerHTML=html;
}

/* ===== TABLE VIEWS ===== */
function filteredRows(table){
  let rows=lsGet(table);
  if(SCHEMA[table].filters.includes('mes')) rows=rows.filter(r=>(r.data||'').startsWith(state.mes));
  if(table==='compras' && state.compradoFiltro && state.compradoFiltro!=='todas'){
    rows=rows.filter(r=> state.compradoFiltro==='comprados' ? r.comprado : !r.comprado);
  }
  return rows;
}
function renderTable(table){
  const schema=SCHEMA[table];
  let html='<div class="viewhead"><h2>'+schema.icon+' '+schema.label+'</h2><button class="btn primary sm" data-act="new" data-table="'+table+'">+ Novo</button></div>';
  if(schema.filters.includes('mes')) html+=monthStepper();
  if(table==='compras') html+=compradoFilter();
  if(schema.actions && schema.actions.length){
    html+='<div class="actions-row">';
    schema.actions.forEach(a=> html+='<button class="btn ghost sm" data-act="tableAction" data-table="'+table+'" data-actionkey="'+a.key+'">⚙ '+a.label+'</button>');
    html+='</div>';
  }
  const rows=filteredRows(table);
  html+=tableSummary(table,rows);
  if(!rows.length){ html+='<p class="empty">Nenhum registro. Clique em “+ Novo”.</p>'; }
  else {
    html+='<div class="list">';
    rows.slice().sort((a,b)=> (b.data||'').localeCompare(a.data||'') || (b.createdAt||0)-(a.createdAt||0)).forEach(r=>{ html+=renderRowCard(table,r); });
    html+='</div>';
  }
  app().innerHTML=html;
}
function renderRowCard(table,r){
  const schema=SCHEMA[table];
  const titleKey=(schema.fields.find(f=>f.type==='text'&&f.required)||schema.fields[0]).key;
  let html='<div class="card"><div class="card-main">';
  html+='<div class="card-title">'+escapeHtml(r[titleKey]||'(sem título)')+'</div>';
  schema.fields.forEach(f=>{
    if(f.key===titleKey||f.type==='textarea') return;
    let v=r[f.key]; if(v===undefined||v===null||v==='') return;
    let disp= f.type==='number' ? BRL(v) : (f.type==='checkbox'?(v?'Sim':'Não'):(f.type==='date'?fmtDate(v):v));
    html+='<div class="card-line"><span>'+f.label+'</span><b>'+escapeHtml(String(disp))+'</b></div>';
  });
  html+='</div><div class="card-actions">';
  if(schema.actions&&schema.actions.length) schema.actions.forEach(a=> html+='<button class="icon-btn" data-act="action" data-table="'+table+'" data-id="'+r.id+'" data-actionkey="'+a.key+'" title="'+a.label+'">⚙</button>');
  html+='<button class="icon-btn" data-act="edit" data-table="'+table+'" data-id="'+r.id+'" title="Editar">✎</button>';
  html+='<button class="icon-btn danger" data-act="del" data-table="'+table+'" data-id="'+r.id+'" title="Excluir">🗑</button>';
  html+='</div></div>';
  return html;
}
function tableSummary(table,rows){
  if(table==='entradas'||table==='saidas'){ const t=rows.reduce((s,r)=>s+(+r.valor||0),0); return '<div class="sum">Total: <b>'+BRL(t)+'</b></div>'; }
  if(table==='dividas'){ const dev=rows.reduce((s,d)=>s+((+d.valorTotal||0)-(+d.valorPago||0)),0); const par=rows.filter(d=>d.status!=='Quitada').reduce((s,d)=>s+(+d.valorParcela||0),0); return '<div class="sum">Devendo: <b>'+BRL(dev)+'</b> · Parcelas/mês: <b>'+BRL(par)+'</b></div>'; }
  if(table==='emprestimos'){ const ar=rows.reduce((s,e)=>s+((+e.valor||0)-((+e.recebidas||0)*(+e.valorParcela||0))),0); return '<div class="sum">A receber: <b>'+BRL(ar)+'</b></div>'; }
  if(table==='compras'){ const est=rows.reduce((s,c)=>s+(+c.valorEstimado||0),0); const real=rows.filter(c=>c.comprado).reduce((s,c)=>s+(+c.valorReal||0),0); return '<div class="sum">Estimado: <b>'+BRL(est)+'</b> · Gasto: <b>'+BRL(real)+'</b></div>'; }
  return '';
}
function monthStepper(){ return '<div class="stepper"><button data-act="mesPrev">‹</button><span>'+monthLabel(state.mes)+'</span><button data-act="mesNext">›</button><button class="link" data-act="mesToday">Hoje</button></div>'; }
function compradoFilter(){ const v=state.compradoFiltro||'todas'; return '<div class="filter"><label>Filtrar: </label><select data-filter="comprado"><option value="todas"'+(v==='todas'?' selected':'')+'>Todas</option><option value="pendentes"'+(v==='pendentes'?' selected':'')+'>Pendentes</option><option value="comprados"'+(v==='comprados'?' selected':'')+'>Comprados</option></select></div>'; }

/* ===== RESUMO ===== */
function kpi(t,v,cls){ return '<div class="kpi '+cls+'"><div class="kpi-t">'+t+'</div><div class="kpi-v">'+v+'</div></div>'; }
function renderCashflow(m){
  const buckets=[[0,0],[0,0],[0,0],[0,0],[0,0]];
  lsGet('entradas').forEach(r=>{ if((r.data||'').startsWith(m)){ const w=Math.min(4,Math.floor((new Date(r.data+'T00:00:00').getDate()-1)/7)); buckets[w][0]+=(+r.valor||0); } });
  lsGet('saidas').forEach(r=>{ if((r.data||'').startsWith(m)){ const w=Math.min(4,Math.floor((new Date(r.data+'T00:00:00').getDate()-1)/7)); buckets[w][1]+=(+r.valor||0); } });
  const max=Math.max(1,...buckets.flat());
  let html='<div class="cf">';
  buckets.forEach((b,i)=>{ html+='<div class="cf-col"><div class="cf-bars"><div class="bar pos" style="height:'+(b[0]/max*100)+'%"></div><div class="bar neg" style="height:'+(b[1]/max*100)+'%"></div></div><div class="cf-lab">S'+(i+1)+'</div></div>'; });
  html+='</div><div class="cf-legend"><span class="dot pos"></span>Entradas <span class="dot neg"></span>Saídas</div>';
  return html;
}
function renderResumo(){
  const m=state.mes;
  const entradas=lsGet('entradas').filter(r=>(r.data||'').startsWith(m));
  const saidas=lsGet('saidas').filter(r=>(r.data||'').startsWith(m));
  const entradasTotal=entradas.reduce((s,r)=>s+(+r.valor||0),0);
  const saidasTotal=saidas.reduce((s,r)=>s+(+r.valor||0),0);
  const saldo=entradasTotal-saidasTotal;
  const dividas=lsGet('dividas').filter(d=>d.status!=='Quitada');
  const totalDevendo=dividas.reduce((s,d)=>s+((+d.valorTotal||0)-(+d.valorPago||0)),0);
  const parcelasMes=dividas.reduce((s,d)=> s + ((+d.parcelasPagas||0)<(+d.parcelasTotal||0) ? (+d.valorParcela||0):0),0);
  const empr=lsGet('emprestimos').filter(e=>e.status!=='Quitado');
  const aReceber=empr.reduce((s,e)=> s + ((+e.valor||0) - ((+e.recebidas||0)*(+e.valorParcela||0))),0);
  const capacidade=saldo-parcelasMes;
  const comprasPend=lsGet('compras').filter(c=>!c.comprado);
  const comprasEst=comprasPend.reduce((s,c)=>s+(+c.valorEstimado||0),0);

  let html='<div class="viewhead"><h2>📊 Resumo de '+monthLabel(m)+'</h2></div>'+monthStepper();
  html+='<div class="grid">';
  html+=kpi('Entradas no mês',BRL(entradasTotal),'pos');
  html+=kpi('Saídas no mês',BRL(saidasTotal),'neg');
  html+=kpi('Saldo do mês',BRL(saldo),saldo>=0?'pos':'neg');
  html+=kpi('Devendo total',BRL(totalDevendo),'warn');
  html+=kpi('Parcelas p/ pagar',BRL(parcelasMes),'warn');
  html+=kpi('A receber (emprést.)',BRL(aReceber),'pos');
  html+=kpi('Capacidade p/ dívidas',BRL(capacidade),capacidade>=0?'pos':'neg');
  html+=kpi('Compras pendentes',BRL(comprasEst),'muted');
  html+='</div>';
  if(capacidade<0) html+='<div class="alert">⚠️ Atenção: as parcelas das dívidas ('+BRL(parcelasMes)+') são maiores que o saldo do mês ('+BRL(saldo)+'). Você precisará de outra fonte ou renegociar.</div>';
  if(entradasTotal>0) html+='<div class="hint">Comprometimento da renda com dívidas: <b>'+(parcelasMes/entradasTotal*100).toFixed(0)+'%</b></div>';
  html+='<h3 class="sec">Fluxo de caixa (por semana)</h3>'+renderCashflow(m);
  html+='<div class="actions-row"><button class="btn primary sm" data-act="rodarAuto">⚡ Rodar automações</button><button class="btn ghost sm" data-act="openSettings">☁ Nuvem / Supabase</button>';
  if(APP.cloudEnabled) html+='<button class="btn ghost sm" data-act="syncNow">🔄 Sincronizar</button>';
  html+='</div><p class="hint">Dica: use “Rodar automações” para gerar as contas fixas do mês e manter a agenda em dia.</p>';
  app().innerHTML=html;
}

/* ===== AGENDA ===== */
function nextDateOnDay(from,day){ day=parseInt(day)||1; let y=from.getFullYear(),m=from.getMonth(); let d=new Date(y,m,day); if(d<from){ m++; if(m>11){m=0;y++;} d=new Date(y,m,day); } return d; }
function nextMonthSameDay(dt){ let y=dt.getFullYear(),m=dt.getMonth()+1; if(m>11){m=0;y++;} return new Date(y,m,dt.getDate()); }
function buildVencimentos(){
  const out=[]; const hoje=new Date(); hoje.setHours(0,0,0,0); const limite=new Date(hoje); limite.setDate(limite.getDate()+60);
  lsGet('dividas').forEach(d=>{
    if(d.status==='Quitada') return;
    const rest=(+d.parcelasTotal||0)-(+d.parcelasPagas||0);
    for(let i=0;i<rest;i++){ let dt=nextDateOnDay(hoje,d.vencimento); if(i>0) dt=nextMonthSameDay(dt); if(dt>limite) break; out.push({data:dt,tipo:'Pagar',titulo:'Parcela '+(+d.parcelasPagas+1+i)+'/'+d.parcelasTotal+' — '+d.credor,valor:d.valorParcela,tag:'dívida'}); }
  });
  lsGet('emprestimos').forEach(e=>{
    if(e.status==='Quitado') return;
    const rest=(+e.parcelas||1)-(+e.recebidas||0);
    for(let i=0;i<rest;i++){ let dt=nextDateOnDay(hoje,e.vencimento); if(i>0) dt=nextMonthSameDay(dt); if(dt>limite) break; out.push({data:dt,tipo:'Receber',titulo:'Parcela '+(+e.recebidas+1+i)+' — '+e.devedor,valor:e.valorParcela,tag:'emprestimo'}); }
  });
  lsGet('recorrencias').forEach(r=>{
    if(!r.ativo) return; let dt=nextDateOnDay(hoje,r.dia);
    if(dt<=limite){ out.push({data:dt,tipo:r.tipo==='Entrada'?'Receber':'Pagar',titulo:r.descricao,valor:r.valor,tag:'recorrencia'}); let dt2=nextMonthSameDay(dt); if(dt2<=limite) out.push({data:dt2,tipo:r.tipo==='Entrada'?'Receber':'Pagar',titulo:r.descricao,valor:r.valor,tag:'recorrencia'}); }
  });
  out.sort((a,b)=>a.data-b.data); return out;
}
function renderAgenda(){
  const v=buildVencimentos();
  let html='<div class="viewhead"><h2>📅 Agenda (próx. 60 dias)</h2></div><div class="actions-row"><button class="btn primary sm" data-act="rodarAuto">⚡ Rodar automações</button></div>';
  if(!v.length){ html+='<p class="empty">Nada pendente nos próximos 60 dias 🎉</p>'; }
  else{
    const hoje=new Date(); hoje.setHours(0,0,0,0); let cur=null;
    v.forEach(item=>{
      const ds=fmtDateISO(item.data);
      if(ds!==cur){ cur=ds; html+='<div class="agenda-date">'+fmtDateLong(item.data)+'</div>'; }
      const diff=Math.round((item.data-hoje)/86400000);
      let badge= diff<0?'vencido': diff===0?'hoje': diff<=3?'perto':'em breve';
      const cls= item.tipo==='Receber'?'pos':'neg';
      html+='<div class="agenda-item '+badge+'"><div class="ai-main"><span class="ai-tag '+cls+'">'+item.tipo+'</span>'+escapeHtml(item.titulo)+'</div><div class="ai-right"><b>'+BRL(item.valor)+'</b><span class="badge">'+badge+'</span></div></div>';
    });
  }
  app().innerHTML=html;
}

/* ===== AÇÕES / AUTOMAÇÃO ===== */
function gerarMes(){
  const mes=state.mes; let criadas=0;
  lsGet('recorrencias').forEach(r=>{
    if(!r.ativo) return;
    const target=mes+'-'+String(r.dia).padStart(2,'0');
    if(r.tipo==='Saída'){
      const s=lsGet('saidas'); if(s.some(x=>x.recorrenciaId===r.id && x.data.startsWith(mes))) return;
      s.push({id:uid(),data:target,descricao:r.descricao,categoria:r.categoria,valor:r.valor,forma:'Auto',vinculo:'Recorrência',obs:r.obs||'',recorrenciaId:r.id,createdAt:Date.now(),updatedAt:Date.now()});
      lsSet('saidas',s); criadas++;
    } else {
      const e=lsGet('entradas'); if(e.some(x=>x.recorrenciaId===r.id && x.data.startsWith(mes))) return;
      e.push({id:uid(),data:target,descricao:r.descricao,categoria:r.categoria,valor:r.valor,obs:r.obs||'',recorrenciaId:r.id,createdAt:Date.now(),updatedAt:Date.now()});
      lsSet('entradas',e); criadas++;
    }
  });
  if(criadas){ cloudPush('saidas'); cloudPush('entradas'); }
  return criadas;
}
function pagarParcela(row){
  openCustomForm('💳 Pagar parcela — '+row.credor,[
    {key:'valor',label:'Valor da parcela paga (R$)',type:'number',default:row.valorParcela||0,required:true},
    {key:'data',label:'Data do pagamento',type:'date',default:todayISO()},
  ],(data)=>{
    const divs=lsGet('dividas'); const d=divs.find(x=>x.id===row.id); const v=parseFloat(data.valor)||0;
    d.valorPago=(+d.valorPago||0)+v; d.parcelasPagas=(+d.parcelasPagas||0)+1;
    if(d.parcelasPagas>=(+d.parcelasTotal||0)) d.status='Quitada';
    lsSet('dividas',divs);
    const s=lsGet('saidas'); s.push({id:uid(),data:data.data||todayISO(),descricao:'Parcela '+(d.parcelasPagas)+'/'+d.parcelasTotal+' — '+d.credor,categoria:'Dívida/Parcela',valor:v,forma:'Auto',vinculo:d.credor,createdAt:Date.now(),updatedAt:Date.now()});
    lsSet('saidas',s); cloudPush('dividas'); cloudPush('saidas'); toast('Parcela registrada ✓');
  });
}
function lancarCompra(row){
  if(row.lancado){ toast('Já lançado como saída'); return; }
  openCustomForm('🛒 Lançar compra como saída — '+row.item,[
    {key:'valor',label:'Valor gasto (R$)',type:'number',default:row.valorReal||row.valorEstimado||0,required:true},
    {key:'data',label:'Data da compra',type:'date',default:row.compradoEm||todayISO()},
  ],(data)=>{
    const compras=lsGet('compras'); const c=compras.find(x=>x.id===row.id);
    c.comprado=true; c.compradoEm=data.data||todayISO(); c.valorReal=parseFloat(data.valor)||0; c.lancado=true;
    lsSet('compras',compras);
    const s=lsGet('saidas'); s.push({id:uid(),data:c.compradoEm,descricao:c.item,categoria:c.categoria,valor:c.valorReal,forma:'Auto',vinculo:'Compra',createdAt:Date.now(),updatedAt:Date.now()});
    lsSet('saidas',s); cloudPush('compras'); cloudPush('saidas'); toast('Lançado como saída ✓');
  });
}
function runAction(table,key,row){
  if(key==='pagarParcela') return pagarParcela(row);
  if(key==='lancarCompra') return lancarCompra(row);
  if(key==='gerarMes'){ const n=gerarMes(); toast(n+' lançamento(s) gerado(s) ✓'); }
}
function openSettings(){
  openCustomForm('☁ Configurar nuvem (Supabase)',[
    {key:'supabaseUrl',label:'Supabase URL',type:'text',placeholder:'https://xxxx.supabase.co'},
    {key:'supabaseKey',label:'Anon Key',type:'text',placeholder:'eyJ...'},
    {key:'cloudEnabled',label:'Ativar sincronização na nuvem',type:'checkbox'},
  ],(data)=>{
    APP.supabaseUrl=data.supabaseUrl||''; APP.supabaseKey=data.supabaseKey||''; APP.cloudEnabled=!!data.cloudEnabled;
    saveSettings(); toast('Configurado ✓');
  });
  const f=document.getElementById('modalForm');
  f.querySelector('#f_supabaseUrl').value=APP.supabaseUrl||'';
  f.querySelector('#f_supabaseKey').value=APP.supabaseKey||'';
  f.querySelector('#f_cloudEnabled').checked=APP.cloudEnabled;
}

/* ===== RENDER / INIT ===== */
function render(){
  renderTabs();
  if(state.tab==='resumo') renderResumo();
  else if(state.tab==='agenda') renderAgenda();
  else renderTable(state.tab);
}
function bindModalClose(){
  document.getElementById('modalClose').addEventListener('click',closeModal);
  document.getElementById('modalCancel').addEventListener('click',closeModal);
  document.getElementById('modalBackdrop').addEventListener('click',e=>{ if(e.target.id==='modalBackdrop') closeModal(); });
}
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-act]'); if(!el) return;
  const act=el.dataset.act;
  if(act==='tab'){ state.tab=el.dataset.tab; render(); return; }
  if(act==='new'){ openForm(el.dataset.table,null); return; }
  if(act==='edit'){ const t=el.dataset.table; openForm(t,lsGet(t).find(r=>r.id===el.dataset.id)); return; }
  if(act==='del'){ const t=el.dataset.table; const r=lsGet(t).find(x=>x.id===el.dataset.id); if(confirm('Excluir “'+(r.descricao||r.item||r.credor||'registro')+'”?')){ lsSet(t,lsGet(t).filter(x=>x.id!==el.dataset.id)); cloudPush(t); render(); } return; }
  if(act==='action'){ const t=el.dataset.table; runAction(t,el.dataset.actionkey,lsGet(t).find(x=>x.id===el.dataset.id)); return; }
  if(act==='tableAction'){ runAction(el.dataset.table,el.dataset.actionkey,null); return; }
  if(act==='mesPrev'){ state.mes=shiftMonth(state.mes,-1); render(); return; }
  if(act==='mesNext'){ state.mes=shiftMonth(state.mes,1); render(); return; }
  if(act==='mesToday'){ state.mes=monthStr(new Date()); render(); return; }
  if(act==='openSettings'){ openSettings(); return; }
  if(act==='syncNow'){ cloudPull(); return; }
  if(act==='rodarAuto'){ const n=gerarMes(); toast((n?n+' recorrências geradas. ':'')+'Automações ok ✓'); render(); return; }
});
document.addEventListener('change',e=>{
  const el=e.target.closest('[data-filter]'); if(!el) return;
  if(el.dataset.filter==='comprado'){ state.compradoFiltro=el.value; render(); }
});
function init(){ loadSettings(); bindModalClose(); render(); }
document.addEventListener('DOMContentLoaded',init);
})();