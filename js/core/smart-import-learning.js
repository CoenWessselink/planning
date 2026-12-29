/* Local nearest-neighbour suggestions. No source rows, images or sample values
   leave this module. The only persisted examples are approved header mappings. */
(function(root){
  'use strict';
  const M=root.CWSSmartImportModel;
  const property='smartImportLearningV1';
  const fields=new Set(M.fields.map(f=>f.id));
  const targets={
    projects:'nr name start end actualEnd deadline deliveryDate hours notes client status',
    tasks:'nr name task taskId phase department start end actualEnd deadline deliveryDate hours notes predecessor team machine equipment person progress status duration',
    resources:'person email department notes hours kind',
    calendar:'person email start end isWorking nonWorking duration'
  };
  targets.hierarchy=targets.projects+' '+targets.tasks+' hierarchyType hierarchyCode parentProject';
  function valid(target,field){return fields.has(field)&&targets[target]?.split(' ').includes(field)===true;}
  function header(value){
    const raw=String(value??'').trim();
    if(!/^[\p{L} ()_.\/%-]{3,64}$/u.test(raw))return '';
    const key=M.norm(raw);
    return key.length>=3&&key.split(' ').length<=7?key:'';
  }
  function vector(key){
    const grams=new Set();
    for(const word of key.split(' ')){
      const term='^'+word+'$';
      for(let i=0;i<term.length-2;i++)grams.add(term.slice(i,i+3));
    }
    return grams;
  }
  const base=M.fields.flatMap(f=>[...new Set([f.label,...f.aliases].map(header))].filter(k=>k.length>=4)
    .map(label=>({field:f.id,label,grams:vector(label)})));
  function examples(input,target){
    return (Array.isArray(input)?input:[]).slice(-160).filter(e=>e&&e.target===target&&valid(target,e.field)&&e.label&&header(e.label)===e.label);
  }
  const dateFields=['start','end','actualEnd','deadline','deliveryDate'];
  function fits(field,values){
    const consistent=test=>values.filter(test).length>=values.length*.8;
    if(dateFields.includes(field))return consistent(v=>!!M.date(v)?.value||M.date(v)?.error==='YEAR_REQUIRED');
    if(field==='email')return consistent(v=>/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v));
    if(['hours','progress','duration'].includes(field))return consistent(v=>/^\d+(?:[.,]\d+)?\s*(?:u|uur|uren|h|hours|stunden|dagen|days|%)?$/i.test(v));
    return true;
  }
  function suggest(label,samples,target,saved){
    const key=header(label),values=samples.slice(0,30).map(v=>String(v??'').trim()).filter(Boolean);
    if(!key||!values.length||!Object.hasOwn(targets,target))return null;
    const learned=examples(saved,target),exact=new Set(learned.filter(e=>e.label===key).map(e=>e.field));
    if(exact.size){
      const field=Array.from(exact)[0];
      return exact.size===1&&fits(field,values)?{field,reason:'company'}:null;
    }
    if(/^(?:order|bestel|opdracht|auftrag)/.test(key)||key.length<5)return null;
    const input=vector(key),scores=new Map();
    for(const e of base.concat(learned)){
      if(!valid(target,e.field))continue;
      const grams=e.grams||vector(e.label);
      let common=0;
      for(const token of grams)if(input.has(token))common++;
      const score=common/Math.sqrt(input.size*grams.size);
      if(score>=.5&&score>(scores.get(e.field)||0))scores.set(e.field,score);
    }
    const sorted=[...scores].sort((a,b)=>b[1]-a[1]);
    if(!sorted.length)return null;
    const [field,score]=sorted[0];
    if(score<.69||score-(sorted[1]?.[1]||0)<.09||!fits(field,values))return null;
    return {field,reason:'similar'};
  }
  function put(previous,changes){
    let out=(Array.isArray(previous)?previous:[]).slice(-160);
    for(const {label:raw,field,target} of changes){
      const label=header(raw);
      if(!label||!valid(target,field))continue;
      out=out.filter(e=>e&&(e.target!==target||e.label!==label));
      out.push({target,label,field});
    }
    return out.slice(-160);
  }
  // An explicit choice belongs to the selected sheet, heading, target and column.
  function remember(s,sheet,target,a,col,field){
    s.chosenColumns||=new Map();
    if(!s.chosenColumns.has(sheet))s.chosenColumns.set(sheet,new Map());
    const p=a.proposals.find(p=>p.column===Number(col));
    if(p)s.chosenColumns.get(sheet).set(col,{target,field,label:p.label,row:a.headerRow,col});
  }
  function changes(s,sheets,analyze,partTarget){
    const result=[];
    for(const sheet of sheets){
      const selected=s.chosenColumns?.get(sheet);
      if(!selected||s.layouts[sheet.name]||sheet.timelineTable)continue;
      const a=analyze(sheet);
      for(const [,e] of selected){
        if(partTarget(sheet)===e.target&&a.headerRow===e.row&&a.mapping[e.col]===e.field&&
          a.proposals.some(p=>p.column===Number(e.col)&&p.label===e.label)&&header(e.label)&&valid(e.target,e.field))result.push(e);
      }
    }
    return result;
  }
  function stage(plan,session,settings,choices){
    if(!session.rememberColumns&&!session.clearColumns)return;
    const before=settings?.[property],after=put(session.clearColumns?[]:before,session.rememberColumns?choices:[]);
    if((!before&&!after.length)||M.stable(before)===M.stable(after))return;
    plan.operations.push({path:['settings',property],before,after});
  }
  function mount({dialog,session:s,sheets,partTarget,analyze,cw,fieldLabel,render,admin,saved}){
    if(s.target==='board')return;
    const host=dialog.querySelector('main');
    const inputs=[...host.querySelectorAll('[data-si-map]')];
    for(const sheet of sheets){
      const target=partTarget(sheet);
      if(s.layouts[sheet.name]||sheet.timelineTable||!Object.hasOwn(targets,target))continue;
      const a=analyze(sheet),used=new Set(Object.values(a.mapping)),samples=sheet.rows.filter(r=>r.rowNo>a.dataHeader&&!r.hidden).slice(0,30);
      for(const input of inputs.filter(c=>c.dataset.sheet===sheet.name)){
        if(input.value)continue;
        const col=Number(input.dataset.column),p=a.proposals.find(p=>p.column===col);
        if(!p||p.field||p.reason==='DUPLICATE_MAPPING')continue;
        const idea=suggest(p.label,samples.map(r=>r.values[col]),target,s.clearColumns?[]:saved);
        if(!idea||used.has(idea.field))continue;
        const btn=document.createElement('button');
        btn.type='button';btn.dataset.siSuggestion=idea.field;btn.dataset.origin=idea.reason;
        btn.textContent=(idea.reason==='company'?cw('Eerder gekozen bij dit bedrijf','Previously selected at this company','Frühere Firmenauswahl'):
          cw('Vergelijkbare kolomnaam','Similar column heading','Ähnliche Spaltenüberschrift'))+' · '+fieldLabel(idea.field)+' →';
        btn.onclick=()=>{
          if(input.value||inputs.some(other=>other.dataset.sheet===sheet.name&&other.value===idea.field)){render();return;}
          input.value=idea.field;input.dispatchEvent(new Event('change',{bubbles:true}));render();
        };
        input.closest('tr').lastElementChild.replaceChildren(btn);
      }
    }
    if(!admin||!inputs.length)return;
    const box=document.createElement('fieldset');
    box.className='si-learning';
    function toggle(prop,label){
      const wrap=document.createElement('label'),check=document.createElement('input');
      check.type='checkbox';check.dataset.siLearning=prop;check.checked=!!s[prop];
      check.onchange=()=>{s[prop]=check.checked;if(prop==='clearColumns')render();};
      wrap.append(check,' '+label);box.append(wrap);
    }
    toggle('rememberColumns',cw('Mijn kolomkeuzes na het importeren onthouden voor dit bedrijf','Remember my column choices for this company after import','Meine Spaltenauswahl nach dem Import für diese Firma speichern'));
    if(saved?.length)toggle('clearColumns',cw('Bij bevestiging eerdere kolomkeuzes van dit bedrijf wissen','Clear previous company mappings on confirmation','Bisherige Spaltenauswahl der Firma beim Bestätigen löschen'));
    const note=document.createElement('small');
    note.textContent=cw('Alleen kolomkop en doelveld worden als voorbeeld bewaard. Je kiest zelf welke voorstellen je overneemt.','Only the header and destination field are saved as an example. You choose which suggestions to apply.','Nur Überschrift und Zielfeld werden als Beispiel gespeichert. Sie entscheiden, welche Vorschläge Sie übernehmen.');
    box.append(note);host.prepend(box);
  }
  // Rank candidate rows and columns over a bounded sample. A region can only
  // be applied through the regular range confirmation and source audit.
  function layoutHint(sheet,target,saved){
    if(sheet.sourceRange||sheet.timelineTable||sheet.imageId||sheet.suggestedTarget||sheet.rows.length<2)return null;
    const rows=sheet.rows.slice(0,64);
    if(sheet.rows.some(r=>r.hidden))return null;
    const labels=new Map();
    const known=Object.keys(targets);
    const candidates=[...new Set([target,'projects','tasks','resources','calendar'])].filter(t=>known.includes(t));
    const trained=candidates.flatMap(t=>examples(saved,t));
    for(const f of M.fields)for(const alias of f.aliases)labels.set(alias,f.id);
    const lookup=new Map();
    function guess(raw,values){
      const key=header(raw);
      if(!key||!values.length)return '';
      let result=labels.get(key)||trained.find(e=>e.label===key)?.field;
      if(!result&&lookup.size<100){
        if(!lookup.has(key))lookup.set(key,suggest(key,values,'hierarchy',trained)?.field||'');
        result=lookup.get(key);
      }
      return result&&fits(result,values)?result:'';
    }
    const options=[];
    function candidate(index,transpose){
      const cells=transpose?rows.map(r=>r.values[index]):rows[index].values.slice(0,48);
      const columns=new Set();let first=-1;
      for(let j=0;j<cells.length;j++){
        const values=(transpose?rows[j].values.slice(index+1,index+5):rows.slice(index+1,index+5).map(r=>r.values[j]))
          .filter(v=>v!=null&&String(v).trim()).map(String);
        const field=guess(cells[j],values);
        if(!field)continue;
        columns.add(field);
        if(first<0)first=j;
      }
      if(columns.size<2||!['nr','name','task','taskId','person','email'].some(id=>columns.has(id)))return;
      options.push({score:columns.size,transpose,
        rowStart:transpose?rows[first].rowNo:rows[index].rowNo,
        columnStart:transpose?index:0});
    }
    for(let i=0;i<rows.length-1;i++)candidate(i,false);
    if(sheet.rows.length<=500)for(let i=0;i<Math.min(5,Math.max(...rows.map(r=>r.values.length))-1);i++)candidate(i,true);
    const [best,other]=options.sort((a,b)=>b.score-a.score);
    if(!best||best.score===other?.score||!best.transpose&&M.recognize(sheet).headerRow===best.rowStart)return null;
    // Keep preceding unknown fields on transposed tables, never discard data silently.
    if(best.transpose)best.rowStart=1;
    return best;
  }
  function mountLayout({dialog,session:s,sheets,cw,saved}){
    if(sheets.length>6)return;
    const panels=Array.from(dialog.querySelectorAll('[data-si-region-sheet]'));
    s.suggestedRanges||=new WeakMap();
    for(const sheet of sheets){
      const panel=panels.find(x=>x.dataset.siRegionSheet===sheet.name);
      if(!panel)continue;
      if(!s.suggestedRanges.has(sheet))s.suggestedRanges.set(sheet,layoutHint(sheet,s.target,saved));
      const hint=s.suggestedRanges.get(sheet);
      if(!hint)continue;
      const btn=document.createElement('button');btn.type='button';btn.dataset.siLayoutHint='';
      btn.textContent=sheet.name+' · '+(hint.transpose?cw('Kolomkoppen lijken onder elkaar te staan. Bekijk gedraaide indeling','Headers appear to run down a column. Review transposed layout','Überschriften stehen offenbar untereinander. Gedrehte Ansicht prüfen'):
        cw('Voorgestelde koprij bekijken','Review proposed header row','Vorgeschlagene Kopfzeile prüfen')+' '+hint.rowStart);
      panel.before(btn);
      btn.onclick=()=>{
        panel.open=true;
        panel.querySelector('[data-si-region=rowStart]').value=hint.rowStart;
        panel.querySelector('[data-si-region=columnStart]').value=hint.columnStart+1;
        panel.querySelector('[data-si-region-transpose]').checked=hint.transpose;
        panel.querySelector('[data-si-region-confirm]').checked=false;
        panel.querySelector('[data-si-region=rowStart]').focus();
      };
    }
  }
  root.CWSImportLearning=Object.freeze({property,layoutHint,mountLayout,suggest,put,remember,changes,stage,mount});
})(typeof window==='undefined'?globalThis:window);
