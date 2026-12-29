import {organize,match,totals,effort,csv} from './planning.js';

export function review({data,ctx,selected,t,fmt,node,modal,btn,check,api,update,show}){
  const {d,body,foot,error}=modal(t('Koppelingen · Materiaal en arbeid','Links · Materials and labour','Zuordnung · Material und Arbeit'),true);
  const rows=ctx.preview?[]:ctx.rows.filter(r=>r.type!=='summary'&&r.type!=='milestone'&&!r.milestone);
  const manual=new Map(data.manual);
  let links=match(data.objects,rows,manual),offset=0,groups=[],list=[],specs=[],proposal=[];
  const cap=25;
  const labels={phaseMark:t('Fase en merk','Phase and mark','Phase und Marke'),mark:t('Merk','Mark','Marke'),
    phase:t('Fase','Phase','Phase'),grid:t('Stramien','Grid','Achse'),kind:t('Type','Type','Typ'),
    manual:t('Handmatig','Manual','Manuell'),excluded:t('Overgeslagen','Excluded','Ausgelassen'),
    removed:t('Taak verwijderd','Task deleted','Aufgabe gelöscht'),ambiguous:t('Meerdere opties','Ambiguous','Mehrdeutig'),missing:t('Geen match','Unmatched','Kein Treffer')};
  function field(parent,title,type,value){
    const l=node('label',parent,title),el=node(type==='select'?'select':'input',l);
    if(type!=='select')el.type=type;if(value!=null)el.value=value;
    return el;
  }
  function option(select,text,value){const o=node('option',select,text);o.value=value;return o;}
  const intro=node('div',body,null,'fd-intro');
  node('b',intro,data.filename+' · '+ctx.project);
  const summary=node('p',intro);
  if(data.rvt){
    const count=data.rvt.approximate;
    node('small',intro,t('RVT · controleer aansluitingen en ontbrekende onderdelen. Vereenvoudigde blokken','RVT · verify joints and missing elements. Simplified boxes','RVT · Anschlüsse und fehlende Bauteile prüfen. Vereinfachte Quader')+' · '+count);
  }
  if(data.warnings.length||!data.grids.length){
    const warnings=node('details',body);
    node('summary',warnings,t('Aandachtspunten bij import','Import notes','Importhinweise'));
    if(!data.grids.length)node('p',warnings,t('Dit bestand heeft geen leesbare stramiengeometrie.','No readable grid geometry.','Keine lesbare Achsgeometrie.'));
    for(const message of data.warnings)node('p',warnings,message);
  }
  const filters=node('div',body,null,'fd-fields');
  const search=field(filters,t('Zoeken','Search','Suche'),'search',selected||'');
  search.placeholder=t('Merk, fase, as, materiaal…','Mark, phase, grid, material…','Marke, Phase, Achse, Material…');
  const scope=field(filters,t('Weergave','Display','Anzeige'),'select');
  option(scope,t('Per merk en fase','By mark and phase','Nach Marke und Phase'),'group');
  option(scope,t('Per object','By part','Je Bauteil'),'object');
  if(selected)scope.value='object';
  const issues=check(filters,t('Te controleren','Needs review','Prüfen'),false,()=>filter());
  const rate=field(filters,t('Norm bij ontbrekende uren','Rate for missing hours','Ansatz für fehlende Stunden'),'number',data.rate||'');
  rate.min='0';rate.step='any';rate.max='10000';rate.placeholder='—';
  const unit=field(filters,t('Eenheid','Unit','Einheit'),'select');
  option(unit,t('u / stuk','h / part','h / Stück'),'piece');option(unit,'h / t','tonne');unit.value=data.unit;
  const table=node('div',body,null,'fd-table');
  const pager=node('div',body,null,'fd-pager');
  const prev=btn(pager,'‹',()=>{offset-=cap;draw();});
  const count=node('span',pager);
  const next=btn(pager,'›',()=>{offset+=cap;draw();});
  const plan=ctx.editable?node('details',body,null,'fd-plan'):null;
  let start,capacity,mode,proposed,confirm;
  if(plan){
    node('summary',plan,t('Ontbrekende Gantt-taken maken','Create missing Gantt tasks','Fehlende Gantt-Aufgaben anlegen'));
    const fieldset=node('div',plan,null,'fd-fields');
    start=field(fieldset,t('Start','Start','Beginn'),'date',ctx.first);
    capacity=field(fieldset,t('Ploeguren per werkdag','Crew hours per working day','Teamstunden je Werktag'),'number',8);
    capacity.min='.25';capacity.max='10000';capacity.step='.25';
    mode=field(fieldset,t('Taken','Tasks','Aufgaben'),'select');
    option(mode,t('Per fase en merk','By phase and mark','Je Phase und Marke'),'group');
    option(mode,t('Per fase','By phase','Je Phase'),'phase');
    proposed=node('div',plan);
    for(const el of [start,capacity,mode])el.onchange=preview;
    plan.ontoggle=()=>{if(plan.open)preview();};
    confirm=btn(plan,t('Toevoegen aan Gantt','Append to Gantt','Im Gantt ergänzen'),commit,'fd-primary');confirm.id='fd-create';
  }
  const currentRate=()=>Math.min(10000,Math.max(0,Number(rate.value)||0));
  const stats=os=>totals(os,currentRate(),unit.value);
  const work=x=>(x.estimates?'≈ ':'')+(x.unknown&&x.hours===0?'—':fmt(x.hours)+' h')+(x.unknown?' · '+x.unknown+' ?':'');
  function filter(){
    offset=0;
    const q=search.value.toLowerCase().trim();
    list=data.objects.filter(o=>(!issues.checked||!links.get(o.id)?.row)&&(!q||[o.id,o.elementId,o.level,o.kind,o.mark,o.phase,o.name,o.grid,o.material,o.activity,links.get(o.id)?.row?.name].join(' ').toLowerCase().includes(q)));
    groups=scope.value==='group'?organize(list):list.map(o=>({objects:[o]}));
    draw();
  }
  function draw(){
    const total=stats(list),linked=list.reduce((n,o)=>n+Number(!!links.get(o.id)?.row),0);
    summary.textContent=[linked+' / '+list.length+' '+t('gekoppeld','linked','zugeordnet'),(total.weighed?fmt(total.kg)+' kg':'— kg')+(total.weighed<list.length?' · '+(list.length-total.weighed)+' ?':''),work(total),total.estimates+' '+t('geschat','estimated','geschätzt'),total.unknown+' '+t('zonder uren','without hours','ohne Stunden')].join('   ·   ');
    count.textContent=(groups.length?offset+1:0)+' – '+Math.min(groups.length,offset+cap)+' / '+groups.length;
    prev.disabled=offset<=0;next.disabled=offset+cap>=groups.length;
    table.replaceChildren();
    const grid=node('table',table),tr=node('tr',node('thead',grid));
    for(const title of [t('Fase / merk','Phase / mark','Phase / Marke'),t('Object · as','Part · grid','Bauteil · Achse'),t('Materiaal','Material','Material'),t('Arbeid','Labour','Arbeit'),t('Gantt-taak','Gantt task','Gantt-Aufgabe')])node('th',tr,title);
    const tbody=node('tbody',grid);
    for(const group of groups.slice(offset,offset+cap)){
      const os=group.objects,o=os[0],x=stats(os);
      const line=node('tr',tbody),id=node('td',line);
      btn(id,[o.phase||'—',o.mark||'—'].join(' / '),()=>{d.close();show(o.id);}).title=o.id;
      const desc=node('td',line,os.length+' × '+o.name);
      if(data.rvt){
        const note=[os.length===1&&o.elementId&&'ID '+o.elementId,os.length===1&&o.level,os.some(p=>p.approximate)&&t('Vereenvoudigd','Simplified','Vereinfacht')].filter(Boolean).join(' · ');
        if(note)node('small',desc,note);
      }
      const axes=[...new Set(os.map(p=>p.grid).filter(Boolean))];
      node('small',desc,axes.slice(0,4).join(' · ')+(axes.length>4?' …':''));
      const mat=node('td',line,[...x.materials.keys()].map(m=>m||'—').join(', '));
      node('small',mat,x.weighed?fmt(x.kg)+' kg'+(x.weighed<os.length?' *':''):'— kg');
      const hrs=node('td',line,work(x));node('small',hrs,o.activity||'—');
      const link=node('td',line),pick=node('select',link);
      pick.setAttribute('aria-label',t('Taak','Task','Aufgabe')+' '+(o.mark||o.name));
      const ids=new Set(os.map(p=>links.get(p.id)?.row?.id));
      const fixed=os.every(p=>manual.has(p.id));
      option(pick,t('Automatisch','Automatic','Automatisch'),'auto');
      option(pick,t('Overslaan','Exclude','Auslassen'),'exclude');
      if(ids.size>1)option(pick,t('Verschillende taken','Multiple tasks','Mehrere Aufgaben'),'multiple').disabled=true;
      for(const row of rows)option(pick,[row.path,row.name,row.start].filter(Boolean).join(' · '),'row:'+row.id);
      pick.value=ids.size>1?'multiple':ids.has(undefined)?(fixed?'exclude':'auto'):'row:'+ids.values().next().value;
      const reasons=[...new Set(os.map(p=>labels[links.get(p.id)?.reason]))];
      node('small',link,reasons.join(' · '),ids.has(undefined)?'fd-attention':'');
      pick.onchange=()=>{
        for(const p of os)if(pick.value==='auto')manual.delete(p.id);else manual.set(p.id,pick.value==='exclude'?'':pick.value.slice(4));
        links=match(data.objects,rows,manual);
        if(issues.checked)filter();else draw();
      };
    }
    if(plan?.open)preview();
  }
  function preview(){
    specs=[];proposal=[];proposed.replaceChildren();confirm.disabled=true;
    const free=list.filter(o=>!links.get(o.id)?.row&&!manual.has(o.id));
    if(!free.length){node('p',proposed,t('Geen openstaande koppelingen in deze selectie.','No unlinked parts in this selection.','Keine offenen Bauteile in der Auswahl.'));return;}
    let batches=organize(free);
    if(mode.value==='phase'){
      const byPhase=new Map();
      for(const g of batches){
        const id=g.phase||'';
        if(!byPhase.has(id))byPhase.set(id,{phase:id,objects:[]});
        byPhase.get(id).objects.push(...g.objects);
      }
      batches=[...byPhase.values()];
    }
    if(batches.length>500){node('p',proposed,t('Meer dan 500 taken. Filter op fase of bundel per fase.','Over 500 tasks. Filter or group by phase.','Über 500 Aufgaben. Filtern oder nach Phase bündeln.'));return;}
    if(!start.value||!capacity.value||!capacity.checkValidity()||!rate.checkValidity())return;
    specs=batches.map(g=>{
      const x=stats(g.objects),qty=g.objects.length;
      const name=[g.phase?t('Fase ','Phase ','Phase ')+g.phase:t('Zonder fase','No phase','Ohne Phase'),g.activity||g.name||t('Uitvoering','Construction','Ausführung'),g.mark&&t('merk ','mark ','Marke ')+g.mark].filter(Boolean).join(' · ');
      const note=['4D',qty+' × '+[...x.materials.keys()].map(m=>m||'?').join(', '),x.weighed?fmt(x.kg)+' kg':'',work(x)].filter(Boolean).join(' · ').slice(0,480);
      return {name,note,workdays:Math.max(1,Math.ceil(x.hours/+capacity.value)),hours:Math.round(x.hours*100)/100,objects:g.objects};
    });
    try{proposal=api.plan(ctx.scope,specs,start.value);}
    catch(e){node('p',proposed,e.message);return;}
    node('p',proposed,t('Alleen ongekoppelde objecten in de selectie. Taken volgen elkaar op volgens de werkkalender. Bij ontbrekende uren geldt minimaal één werkdag. Controleer afdeling en duur na toevoegen.','Only unmatched parts in this selection. Sequential tasks use the work calendar. Missing hours default to a minimum of one workday. Check department and duration after adding.','Nur offene Bauteile der Auswahl. Aufgaben folgen dem Arbeitskalender. Mindestens ein Arbeitstag bei fehlenden Stunden. Abteilung und Dauer prüfen.'));
    const view=node('div',proposed,null,'fd-proposal');
    proposal.forEach((r,i)=>node('div',view,r.start+' – '+r.end+'  ·  '+r.name+'  ·  '+specs[i].note));
    confirm.disabled=false;confirm.textContent=t('Toevoegen aan Gantt','Append to Gantt','Im Gantt ergänzen')+' ('+specs.length+')';
  }
  function save(){
    if(!rate.checkValidity()){rate.reportValidity();return;}
    data.rate=currentRate();data.unit=unit.value;data.manual=manual;update();d.close();
  }
  function commit(){
    if(!proposal.length)return;
    const shown=JSON.stringify(proposal);preview();
    if(shown!==JSON.stringify(proposal)){error.textContent=t('Controleer het gewijzigde voorstel.','Review updated proposal.','Geänderten Vorschlag prüfen.');return;}
    confirm.disabled=true;
    try{
      const created=api.plan(ctx.scope,specs,start.value,true);
      created.forEach((r,i)=>{for(const o of specs[i].objects)manual.set(o.id,r.id);});
      save();
    }catch(e){error.textContent=e.message;confirm.disabled=false;}
  }
  function download(){
    const lines=[['ID','Fase','Merknummer','Stramien','Object','Materiaal','kg','Activiteit','Uren','Bron','Taak','Start','Einde','Koppeling']];
    for(const o of list){
      const {row,reason}=links.get(o.id),w=effort(o,currentRate(),unit.value);
      lines.push([o.id,o.phase,o.mark,o.grid,o.name,o.material,o.kg,o.activity,w.hours,w.source,row?.name,row?.start,row?.end,labels[reason]]);
    }
    const a=node('a');a.href=URL.createObjectURL(new Blob([csv(lines)],{type:'text/csv;charset=utf-8'}));a.download='CWS-4D.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  search.oninput=filter;scope.onchange=filter;rate.onchange=draw;unit.onchange=draw;
  btn(foot,'CSV ↓',download);
  btn(foot,t('Toepassen','Apply','Übernehmen'),save,'fd-primary');
  filter();
}
