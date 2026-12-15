// The same read-only sheet for a fixed delivery and a live project grant.
// Its only data source is the caller's authorized print model.
(() => {
  'use strict';
  function el(tag,css='',text){
    const node=document.createElement(tag);
    if(css)node.className=css;
    if(text!=null)node.textContent=text;
    return node;
  }
  const texts={
    nl:['Afdrukken','Weergave','Kolommen','Tabel','Beide','Diagram','Regel','Naam','Bouwkundig','Resource','Dagen','Start','Einde','Afdeling','Alle resources','Zoeken','Passend','Volledig','Dagen','Weken','Maanden','Vandaag','Tijdschaal','Tijdlijn','Geen werkzaamheden in deze periode.','Bouwplanning','Opdrachtg.','Revisie','Live','Legenda','Labels','Vóór de balk','In de balk','Na de balk','Niet-werkbare dagen','Daglijnen','Afhankelijkheden','Kritiek pad','Baseline','Fasen inklappen','Fasen uitklappen','Compacte regels','Volledig scherm','Volledig scherm sluiten','Geen regels voor deze filters.','Filters wissen','Vorige periode','Volgende periode','Fase','Mijlpaal','Geen datum','Afdrukvoorbeeld niet beschikbaar.','t/m','Sluiten'],
    en:['Print','View','Columns','Table','Both','Chart','Row','Name','Department','Resource','Days','Start','End','Department','All resources','Search','Fit','Full','Days','Weeks','Months','Today','Scale','Timeline','No activities in this period.','Construction schedule','Client','Revision','Live','Legend','Labels','Before the bar','Inside the bar','After the bar','Non-working days','Day lines','Dependencies','Critical path','Baseline','Collapse phases','Expand phases','Compact rows','Full screen','Exit full screen','No rows match these filters.','Clear filters','Previous period','Next period','Phase','Milestone','No date','Print preview unavailable.','to','Close'],
    de:['Drucken','Ansicht','Spalten','Tabelle','Beides','Diagramm','Nr.','Name','Abteilung','Ressource','Tage','Beginn','Ende','Abteilung','Alle Ressourcen','Suchen','Einpassen','Gesamt','Tage','Wochen','Monate','Heute','Maßstab','Zeitachse','Keine Tätigkeiten in diesem Zeitraum.','Bauzeitenplan','Auftraggeber','Revision','Live','Legende','Beschriftungen','Vor dem Balken','Im Balken','Nach dem Balken','Arbeitsfreie Tage','Tageslinien','Abhängigkeiten','Kritischer Pfad','Basisplan','Phasen einklappen','Phasen ausklappen','Kompakte Zeilen','Vollbild','Vollbild verlassen','Keine Zeilen für diese Filter.','Filter löschen','Vorheriger Zeitraum','Nächster Zeitraum','Phase','Meilenstein','Ohne Datum','Druckvorschau nicht verfügbar.','bis','Schließen']
  };
  const summary=row=>row.type==='summary'||row.type==='phase'||row.printContextOnly;
  const day=value=>Date.parse(value+'T00:00:00Z')/86400000;
  const iso=value=>new Date(value*86400000).toISOString().slice(0,10);
  function mount(section,{model,lang,period,onPrint}){
    const sheet=window.CWS_GanttSheet;
    const [printText,viewText,columns,table,both,chart,number,name,department,resource,days,start,end,filterDept,allResources,searchText,fit,full,dayText,weekText,monthText,todayText,scale,timeline,emptyText,planning,client,revision,live,legendText,labels,before,inside,after,nonWork,lines,links,critical,baseline,collapse,expand,compact,fullscreen,exit,emptyFilter,clear,prev,next,phase,milestone,undated,failed,through,close]=texts[lang]||texts.nl;
    const short=new Intl.DateTimeFormat(lang,{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'});
    const numeric=new Intl.DateTimeFormat(lang==='en'?'en-GB':lang,{timeZone:'UTC',day:'2-digit',month:'2-digit',year:'numeric'});
    const dateText=date=>date?numeric.format(day(date)*86400000):'—';
    const choices=sheet.departmentChoices(model),closed=new Set(),abort=new AbortController();
    const settings={mode:'fit',view:'both',no:true,dept:true,resource:true,duration:true,start:false,end:false,before:true,inside:true,after:true,
      shade:true,grid:true,showToday:true,showDeps:!!model.meta?.showDeps,critical:model.meta?.showCritical!==false,baseline:model.meta?.showBaseline!==false,legend:true,compact:false};
    const toolbar=el('div','reader-tools'),controls=el('div','reader-controls'),filters=el('div','reader-filters');
    const scroll=el('div','revision-scroll'),paper=el('div','reader-paper'),heading=el('div','reader-heading');
    const main=el('div','reader-main'),body=el('div','reader-body'),rows=el('ul','revision-activities'),bars=el('div','reader-bars');
    const head=el('div','revision-axis'),foot=el('div','revision-axis reader-foot'),fields=el('div','revision-info');
    const top=el('div','reader-axis'),bottom=el('div','reader-axis'),legend=el('div','reader-legend'),empty=el('p','reader-empty'),message=el('span','reader-error');
    const caption=el('div','reader-caption'),brand=el('div','reader-brand'),dates=el('div','reader-dates'),range=el('span','revision-period');
    const logo=sheet.safeRasterData(model.logo),version=model.revision?revision+' '+(model.revision.revNo||''):live;
    if(logo){
      const img=el('img','reader-logo');img.alt=model.companyName||'';img.src=logo;brand.append(img);
    }
    if(!logo||!model.internalLogo)brand.append(el('strong','',model.companyName||'CWS Planning'));
    caption.append(el('h2','',model.project?.name||model.project?.title||planning));
    const customer=model.project?.client||model.project?.customer||model.project?.opdrachtgever||model.project?.klant;
    if(customer)caption.append(el('div','',client+' '+customer));
    caption.append(dates);heading.append(brand,caption);
    rows.setAttribute('aria-label',timeline);
    scroll.setAttribute('aria-label',planning);scroll.setAttribute('role','region');scroll.tabIndex=0;
    message.setAttribute('role','alert');
    head.append(fields,top);foot.append(el('div','reader-blank'),bottom);
    body.append(rows,bars);main.append(head,body,foot);paper.append(heading,main,empty,legend);
    scroll.append(paper);toolbar.append(filters,controls);section.classList.add('gantt-reader');section.replaceChildren(toolbar,message,scroll);
    function button(parent,text,action,css='',label=''){
      const b=el('button',css,text);b.type='button';b.onclick=action;
      if(label){b.title=label;b.setAttribute('aria-label',label);}
      parent.append(b);return b;
    }
    function select(parent,label,options,initial,change){
      const input=el('select');input.setAttribute('aria-label',label);input.title=label;
      for(const [key,text] of options)input.add(new Option(text,key));
      input.value=initial;input.onchange=()=>change(input.value);parent.append(input);return input;
    }
    const dept=select(filters,filterDept,choices.options.map(o=>[o.value,o.label]),choices.current,filter);
    const resources=new Map([['',allResources]]);
    for(const row of model.rows){
      if(!summary(row)&&row.resourceId&&row.resource&&row.resource!=='-')resources.set(String(row.resourceId),row.resource);
    }
    const res=select(filters,resource,resources,'',filter);
    if(resources.has(model.meta?.filters?.resource))res.value=model.meta.filters.resource;
    const query=el('input');query.type='search';query.placeholder=searchText;query.setAttribute('aria-label',searchText);
    query.value=model.meta?.filters?.search||'';query.oninput=filter;filters.append(query);
    const reset=button(filters,'×',()=>{dept.value='';res.value='';query.value='';filter();},'reader-reset',clear);
    const group=el('div','reader-modes');group.setAttribute('role','group');group.setAttribute('aria-label',scale);controls.append(group);
    const modes=new Map();
    for(const [key,text] of [['fit',fit],['full',full],['day',dayText],['week',weekText],['month',monthText]]){
      modes.set(key,button(group,text,()=>{settings.mode=key;render(true);}));
    }
    const nav=el('div','reader-modes');controls.append(nav);
    const step=dir=>scroll.scrollBy({left:dir*Math.max(120,(scroll.clientWidth-fields.offsetWidth)*.8),behavior:'smooth'});
    const back=button(nav,'‹',()=>step(-1),'',prev);
    const now=new Date(),today=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86400000;
    const goToday=button(nav,todayText,()=>{
      if(settings.mode==='fit'||settings.mode==='full')settings.mode='week';
      render(false);scroll.scrollLeft=(today-first+.5)/count*top.clientWidth-(scroll.clientWidth-fields.offsetWidth)/2;
    });
    const forward=button(nav,'›',()=>step(1),'',next);
    const menu=el('details','reader-options'),toggle=el('summary','',viewText),panel=el('div','reader-panel');
    menu.append(toggle,panel);controls.append(menu);
    function groupOf(title){
      const set=el('fieldset');set.append(el('legend','',title));panel.append(set);return set;
    }
    function check(host,key,text,disabled=false){
      const label=el('label'),input=el('input');
      input.type='checkbox';input.checked=settings[key]&&!disabled;input.disabled=disabled;
      input.onchange=()=>{settings[key]=input.checked;render(false);};
      label.append(input,document.createTextNode(text));host.append(label);
    }
    const visible=groupOf(columns),labelGroup=groupOf(labels),chartGroup=groupOf(timeline);
    select(visible,viewText,[['both',both],['table',table],['diagram',chart]],'both',value=>{settings.view=value;render(true);});
    for(const [k,v] of [['no',number],['dept',department],['resource',resource],['duration',days],['start',start],['end',end]])check(visible,k,v);
    for(const [k,v] of [['before',before],['inside',inside],['after',after],['legend',legendText],['compact',compact]])check(labelGroup,k,v);
    for(const [k,v] of [['grid',lines],['shade',nonWork],['showToday',todayText]])check(chartGroup,k,v);
    if(model.dependencies?.length)check(chartGroup,'showDeps',links);
    if(model.rows.some(row=>row.critical))check(chartGroup,'critical',critical);
    if(model.rows.some(row=>row.baselineStart))check(chartGroup,'baseline',baseline);
    const fold=button(labelGroup,collapse,()=>{
      if(closed.size)closed.clear();else for(const row of model.rows)if(summary(row))closed.add(row.id);
      render(false);
    });
    fold.hidden=!model.rows.some(summary);
    button(chartGroup,close,()=>{menu.open=false;toggle.focus();},'reader-close');
    function dismiss(event){if(!menu.contains(event.target))menu.open=false;}
    document.addEventListener('pointerdown',dismiss,{signal:abort.signal});
    if(section.requestFullscreen&&document.fullscreenEnabled){
      const enlarge=button(controls,'⛶',async()=>{
        try{if(document.fullscreenElement===section)await document.exitFullscreen();else await section.requestFullscreen();}
        catch{enlarge.hidden=true;}
      },'reader-enlarge',fullscreen);
      section.addEventListener('fullscreenchange',()=>{enlarge.title=document.fullscreenElement===section?exit:fullscreen;enlarge.setAttribute('aria-label',enlarge.title);},{signal:abort.signal});
    }
    function source(){
      const all=model.rows.map(row=>({...row,labels:{before:settings.before?row.labels?.before:'',inside:settings.inside?row.labels?.inside:'',after:settings.after?row.labels?.after:''},
        critical:settings.critical&&row.critical,baselineStart:settings.baseline?row.baselineStart:null,baselineEnd:settings.baseline?row.baselineEnd:null}));
      return {...model,rows:all,meta:{...model.meta,showDeps:settings.showDeps,zoom:['day','week','month'].includes(settings.mode)?settings.mode:'week',
        filters:{department:dept.value,resource:res.value,search:query.value.trim()}}};
    }
    const print=button(controls,printText,async()=>{
      message.textContent='';menu.open=false;
      try{await onPrint(source());}catch(error){message.textContent=error.message||failed;}
    },'reader-print');
    document.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&menu.open){event.preventDefault();menu.open=false;toggle.focus();}
      if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='p'&&!event.altKey&&!document.querySelector('dialog[open]')&&section.isConnected){
        event.preventDefault();print.click();
      }
    },{signal:abort.signal});
    let first=0,count=0,display,alive=true;
    function filter(){closed.clear();render(true);}
    function draw(){
      if(!alive||!display||!top.clientWidth||settings.view==='table')return;
      const scale=settings.mode==='fit'||settings.mode==='full'?(top.clientWidth/count<2.8?'month':'week'):settings.mode;
      const svg=sheet.readTimeline(display,{width:top.clientWidth,rowHeight:settings.compact?28:36,scale,showToday:settings.showToday,shade:settings.shade,grid:settings.grid});
      // Only markup from the shared SVG renderer, which escapes all document fields.
      top.innerHTML=svg.axis;bottom.innerHTML=svg.axis;bars.innerHTML=svg.body;
      const movable=scroll.scrollWidth>scroll.clientWidth+1;
      back.disabled=forward.disabled=!movable;
    }
    function render(reposition){
      const selected=sheet.select(source(),choices,{scope:'current',department:dept.value});
      const all=selected.rows,visibleRows=[],ancestors=[];
      reset.hidden=!dept.value&&!res.value&&!query.value;
      for(const row of all){
        while(ancestors.length&&ancestors.at(-1).level>=Number(row.level||0))ancestors.pop();
        if(!ancestors.some(parent=>closed.has(parent.id)))visibleRows.push(row);
        if(summary(row))ancestors.push({level:Number(row.level||0),id:row.id});
      }
      fold.textContent=closed.size?expand:collapse;
      const from=day(period?.start),to=day(period?.end),limited=Number.isFinite(from)&&Number.isFinite(to)&&to>=from;
      const focusFrom=day(selected.range.start),focusTo=day(selected.range.end);
      const fullFrom=limited?from:day(model.range.start),fullTo=limited?to:day(model.range.end);
      const cropped=limited||res.value||dept.value||query.value;
      const canFit=cropped&&focusFrom<=fullTo&&focusTo>=fullFrom;
      const begin=canFit?Math.max(focusFrom,fullFrom):fullFrom,finish=canFit?Math.min(focusTo,fullTo):fullTo;
      const hasMargins=begin>fullFrom||finish<fullTo;
      if(settings.mode==='full'&&!hasMargins)settings.mode='fit';
      modes.get('full').hidden=!hasMargins;
      first=settings.mode==='fit'?begin:fullFrom;
      const last=settings.mode==='fit'?finish:fullTo;
      count=last-first+1;
      const span=fullTo-fullFrom+1;
      const widths={fit:0,full:0,day:34,week:8,month:3};
      for(const [key,b] of modes){
        b.disabled=widths[key]*span>120000;
        b.setAttribute('aria-pressed',String(settings.mode===key));
      }
      const hasTasks=all.some(row=>!summary(row));
      print.disabled=!model.rows.some(row=>!summary(row));
      goToday.disabled=today<fullFrom||today>fullTo||modes.get('week').disabled;
      empty.hidden=main.hidden=legend.hidden=false;
      if(!all.length){
        display=null;empty.textContent=model.rows.length?emptyFilter:emptyText;
        main.hidden=legend.hidden=true;dates.textContent=version;rows.replaceChildren();bars.replaceChildren();return;
      }
      empty.hidden=true;
      const startDate=iso(first),endDate=iso(last);
      range.textContent=[...new Set([first,last])].map(d=>short.format(d*86400000)).join(' – ');
      dates.replaceChildren(document.createTextNode(planning+' '),range,document.createTextNode(' · '+version));
      range.title=dateText(startDate)+' '+through+' '+dateText(endDate);
      display={...selected,rows:visibleRows,range:{start:startDate,end:endDate,days:Array.from({length:count},(_,i)=>iso(first+i))}};
      const cols=[['no',number,46],['name',name,205],['dept',department,114],['resource',resource,152],['duration',days,54],['start',start,98],['end',end,98]]
        .filter(([key])=>key==='name'||settings[key]);
      section.dataset.view=settings.view;
      section.classList.toggle('reader-compact',settings.compact);
      section.style.setProperty('--reader-cols',cols.map(([key,,size])=>key==='name'?'minmax(0,1fr)':size+'px').join(' '));
      section.style.setProperty('--reader-table',cols.reduce((sum,c)=>sum+c[2],0)+'px');
      main.style.setProperty('--reader-extent',Math.min(120000,count*widths[settings.mode])+'px');
      fields.replaceChildren(...cols.map(([k,text])=>el('span','reader-col-'+k,text)));
      const content=document.createDocumentFragment();
      for(const row of visibleRows){
        const li=el('li',summary(row)?'reader-phase':''),info=el('div','revision-info');
        const kind=summary(row)?phase:row.milestone?milestone:'';
        const title=[row.no,row.name,kind,row.dept,row.resource,row.start||row.end?[dateText(row.start),dateText(row.end)].join(' – '):undated,row.durationText].filter(v=>v&&v!=='-').join(' · ');
        li.title=title;li.setAttribute('aria-label',title);
        for(const [key] of cols){
          const val=key==='duration'?row.durationText:key==='start'||key==='end'?dateText(row[key]):row[key];
          const cell=el(key==='name'?'strong':'span','reader-col-'+key,val||'—');
          if(key==='name'){
            cell.style.setProperty('--level',Math.min(5,Number(row.level)||0));
            if(summary(row)){
              const collapsed=closed.has(row.id);
              const b=button(cell,collapsed?'▸':'▾',()=>{
                if(collapsed)closed.delete(row.id);else closed.add(row.id);
                render(false);rows.children[visibleRows.indexOf(row)]?.querySelector('button')?.focus({preventScroll:true});
              },'reader-fold',(collapsed?expand:collapse)+' · '+row.name);
              b.setAttribute('aria-expanded',String(!collapsed));cell.prepend(b);
            }
          }
          info.append(cell);
        }
        li.append(info);content.append(li);
      }
      rows.replaceChildren(content);
      const keys=new Set();legend.replaceChildren(el('strong','',legendText));
      for(const row of all){
        if(summary(row)||!row.dept||row.dept==='-')continue;
        const key=row.color+'|'+row.dept;
        if(keys.has(key))continue;
        keys.add(key);
        const item=el('span'),chip=el('i');chip.style.backgroundColor=row.color;
        item.append(chip,document.createTextNode(row.dept));legend.append(item);
      }
      legend.hidden=!hasTasks||!keys.size||!settings.legend;
      if(reposition)scroll.scrollLeft=0;
      draw();
      if(reposition&&!['fit','full'].includes(settings.mode))scroll.scrollLeft=Math.max(0,(begin-first)*top.clientWidth/count);
    }
    render(true);
    const observer=new ResizeObserver(draw);observer.observe(top);
    return {destroy(){alive=false;observer.disconnect();abort.abort();section.replaceChildren();section.classList.remove('gantt-reader');}};
  }
  window.CWS_GanttReader=Object.freeze({mount});
})();
