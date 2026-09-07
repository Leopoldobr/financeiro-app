// ===== IMPORTAR PDF =====
(function(NS){
  'use strict';

  async function extractPdfText(file){
    const buf = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({data: buf}).promise;
    let text = '';
    for(let i=1; i<=pdf.numPages; i++){
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      text += content.items.map(it => it.str).join(' ') + '\n';
    }
    return text;
  }

  function parseContracheque(text){
    const lines = text.split('\n').map(l => l.trim()).filter(l => l);
    const nums = text.match(/[\d\.]+,\d{2}/g) || [];
    const valores = nums.map(v => parseFloat(v.replace(/\./g,',').replace(',','.')) || 0);
    let base = 0, liquid = 0;
    lines.forEach(l => {
      const low = l.toLowerCase();
      if(low.includes('salário base') || low.includes('salario base') || low.includes('ordenado')){
        const m = l.match(/[\d\.]+,\d{2}/); if(m) base = parseFloat(m[0].replace(/\./g,',').replace(',','.'));
      }
      if(low.includes('líquido') || low.includes('liquido') || low.includes('total líquido') || low.includes('a receber')){
        const m = l.match(/[\d\.]+,\d{2}/); if(m) liquid = parseFloat(m[0].replace(/\./g,',').replace(',','.'));
      }
    });
    if(!liquid && valores.length) liquid = valores[valores.length-1];
    return {text, linhas:lines, base, liquid, valores};
  }

  async function handlePdfFiles(files){
    const res = document.getElementById('pdfResults');
    res.innerHTML = '<p class="hint">Processando...</p>';
    const results = [];
    for(const file of files){
      try {
        const text = await extractPdfText(file);
        const parsed = parseContracheque(text);
        results.push({file: file.name, ...parsed});
      } catch(e){
        results.push({file: file.name, error: e.message});
      }
    }
    let html = '<h3 class="sec">Resultados ('+results.length+' arquivo(s))</h3>';
    let totalLiquido = 0;
    results.forEach((r, i) => {
      html += '<div class="card" style="flex-direction:column;align-items:start">';
      html += '<div><b>'+NS.escapeHtml(r.file)+'</b></div>';
      if(r.error){ html += '<div style="color:var(--neg)">Erro: '+NS.escapeHtml(r.error)+'</div>'; return; }
      if(r.base) html += '<div class="card-line"><span>Salário base</span><b>'+NS.BRL(r.base)+'</b></div>';
      if(r.liquid){ html += '<div class="card-line"><span>Líquido</span><b>'+NS.BRL(r.liquid)+'</b></div>'; totalLiquido += r.liquid; }
      html += '<details class="hint"><summary>Texto extraído</summary><pre class="pdf-text">'+NS.escapeHtml(r.text.slice(0,2000))+'</pre></details>';
      html += '<button class="btn primary sm" data-act="importPdf" data-idx="'+i+'" style="margin-top:8px">Importar líquido como entrada</button>';
      html += '</div>';
    });
    if(results.filter(r => !r.error).length > 1){
      html += '<div class="kpi" style="margin-top:12px"><div class="kpi-t">Soma dos líquidos</div><div class="kpi-v">'+NS.BRL(totalLiquido)+'</div></div>';
    }
    window._pdfResults = results;
    res.innerHTML = html;
  }

  NS.renderPdfView = function(){
    let html = '<div class="viewhead"><h2>📄 Importar contracheques (PDF)</h2></div>';
    html += '<div class="dropzone" id="dropzone">';
    html += '<p><b>Clique ou arraste PDFs aqui</b></p>';
    html += '<p class="hint">Extrai o texto do contracheque e organiza os dados</p>';
    html += '<input type="file" id="pdfInput" accept=".pdf" multiple>';
    html += '</div>';
    html += '<div id="pdfResults" style="margin-top:16px"></div>';
    NS.app().innerHTML = html;

    const dz = document.getElementById('dropzone');
    const inp = document.getElementById('pdfInput');
    dz.onclick = () => inp.click();
    dz.ondragover = e => { e.preventDefault(); dz.classList.add('drag'); };
    dz.ondragleave = () => dz.classList.remove('drag');
    dz.ondrop = e => { e.preventDefault(); dz.classList.remove('drag'); handlePdfFiles(e.dataTransfer.files); };
    inp.onchange = e => handlePdfFiles(e.target.files);
  };

  NS.importPdf = function(idx){
    const r = window._pdfResults && window._pdfResults[idx];
    if(!r || r.error) return;
    const liquid = r.liquid || 0;
    if(!liquid){ NS.toast('Líquido não detectado'); return; }
    NS.openCustomForm('Importar líquido — '+r.file, [
      {key:'descricao', label:'Descrição', type:'text', default:'Salário '+r.file},
      {key:'valor', label:'Valor (R$)', type:'number', default:liquid},
      {key:'data', label:'Data', type:'date', default:NS.todayISO()}
    ], data => {
      const e = NS.lsGet('entradas');
      e.push({id:NS.uid(), data:data.data||NS.todayISO(), descricao:data.descricao, categoria:'Salário', valor:parseFloat(data.valor)||0, createdAt:Date.now(), updatedAt:Date.now()});
      NS.lsSet('entradas', e);
      NS.toast('Entrada importada ✓');
    });
  };

})(window.FinFam);
