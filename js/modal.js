// ===== MODAL E FORMULÁRIOS =====
(function(NS){
  'use strict';

  const modalBackdrop = document.getElementById('modalBackdrop');

  NS.showModal = function(){
    modalBackdrop.style.display = 'flex';
    modalBackdrop.hidden = false;
  };

  NS.closeModal = function(){
    modalBackdrop.style.display = 'none';
    modalBackdrop.hidden = true;
    const f = document.getElementById('modalForm');
    f.onsubmit = null;
    f.innerHTML = '';
  };

  function fieldHTML(f, val){
    const id = 'f_' + f.key;
    let h = '<div class="field">';
    h += '<label for="'+id+'">'+f.label+(f.required?' <span class="req">*</span>':'')+'</label>';
    if(f.type === 'hidden'){
      h += '<input type="hidden" id="'+id+'" value="'+NS.escapeHtml(val!==undefined&&val!==null?val:'')+'">';
    } else if(f.type === 'textarea'){
      h += '<textarea id="'+id+'">'+NS.escapeHtml(val||'')+'</textarea>';
    } else if(f.type === 'select'){
      h += '<select id="'+id+'">';
      (f.options||[]).forEach(o => {
        h += '<option value="'+NS.escapeHtml(o)+'"'+(String(val)===String(o)?' selected':'')+'>'+NS.escapeHtml(o)+'</option>';
      });
      h += '</select>';
    } else if(f.type === 'checkbox'){
      h += '<label class="check"><input type="checkbox" id="'+id+'"'+(val?' checked':'')+'> Sim</label>';
    } else {
      const t = f.type==='number'?'number':(f.type==='date'?'date':'text');
      const step = f.type==='number'?' step="0.01"':'';
      h += '<input type="'+t+'" id="'+id+'" value="'+NS.escapeHtml(val!==undefined&&val!==null?val:'')+'"'+(f.required?' required':'')+step+'>';
    }
    h += '</div>';
    return h;
  }

  function collectForm(form, fields){
    const data = {};
    fields.forEach(f => {
      const el = form.querySelector('#f_'+f.key);
      if(!el) return;
      if(f.type === 'checkbox') data[f.key] = el.checked;
      else if(f.type === 'number') data[f.key] = el.value==='' ? null : parseFloat(el.value);
      else if(f.type === 'hidden') data[f.key] = el.value || null;
      else data[f.key] = el.value;
    });
    return data;
  }

  function bindFormSubmit(form, fields, onDone){
    form.onsubmit = e => {
      e.preventDefault();
      const data = collectForm(form, fields);
      onDone(data);
      NS.closeModal();
      NS.render();
    };
  }

  NS.openForm = function(table, row){
    const schema = NS.SCHEMA[table];
    document.getElementById('modalTitle').textContent = (row?'Editar':'Novo')+' — '+schema.label;
    const form = document.getElementById('modalForm');
    let html = '';
    schema.fields.forEach(f => {
      const v = row ? row[f.key] : (f.default!==undefined ? f.default : '');
      html += fieldHTML(f, v);
    });
    form.innerHTML = html;
    bindFormSubmit(form, schema.fields, data => {
      if(row){ data.id = row.id; data.createdAt = row.createdAt; data.lancado = row.lancado; }
      else { data.id = NS.uid(); data.createdAt = Date.now(); data.lancado = false; }
      data.updatedAt = Date.now();
      const rows = NS.lsGet(table);
      const idx = rows.findIndex(r => r.id === data.id);
      if(idx >= 0) rows[idx] = data; else rows.push(data);
      NS.lsSet(table, rows);
      NS.toast('Salvo ✓');
    });
    NS.showModal();
  };

  NS.openCustomForm = function(title, fields, onSubmit){
    document.getElementById('modalTitle').textContent = title;
    const form = document.getElementById('modalForm');
    let html = '';
    fields.forEach(f => html += fieldHTML(f, f.default!==undefined?f.default:''));
    form.innerHTML = html;
    bindFormSubmit(form, fields, onSubmit);
    NS.showModal();
  };

  modalBackdrop.addEventListener('click', e => {
    if(e.target === modalBackdrop) NS.closeModal();
  });
  document.getElementById('modalClose').addEventListener('click', NS.closeModal);
  document.getElementById('modalCancel').addEventListener('click', NS.closeModal);
  document.addEventListener('keydown', e => {
    if(e.key === 'Escape') NS.closeModal();
  });

})(window.FinFam);
