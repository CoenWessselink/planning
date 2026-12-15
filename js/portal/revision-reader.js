// Display exactly the recipient projection. Viewing never sends a receipt.
(() => {
  const copy = {
    nl:['Gedeelde revisie','Revisie laden…','Deze revisie is niet beschikbaar voor dit account.','Project','Revisie','Gedeeld door','Geldig tot','Originele PDF downloaden','Ontvangst bevestigen','Ontvangst bevestigd','Bevestiging mislukt. Probeer het opnieuw.'],
    en:['Shared revision','Loading revision…','This revision is unavailable for this account.','Project','Revision','Shared by','Expires','Download original PDF','Acknowledge receipt','Receipt acknowledged','Could not confirm receipt. Please try again.'],
    de:['Geteilte Revision','Revision wird geladen…','Diese Revision ist für dieses Konto nicht verfügbar.','Projekt','Revision','Geteilt von','Gültig bis','Original-PDF herunterladen','Empfang bestätigen','Empfang bestätigt','Empfang konnte nicht bestätigt werden. Bitte erneut versuchen.']
  };
  const page = new URL(location.href);
  const lang = [page.searchParams.get('lang'),navigator.language.slice(0,2),'nl'].find(value=>Object.hasOwn(copy,value));
  const [title,loading,unavailable,project,revision,sender,expires,download,confirm,confirmed,failed] = copy[lang];
  const get=id=>document.getElementById(id);
  const id=page.searchParams.get('id');
  const boardMode=page.searchParams.get('kind')==='planboard';
  const endpoint=new URL(boardMode?'/api/planboard-revisions':'/api/revision-deliveries',location.origin);
  const boardCopy={
    nl:['Planbord','Gepubliceerd door','Opgeslagen planbord','Vorige rijen','Volgende rijen'],
    en:['Planboard','Published by','Saved planboard','Previous rows','Next rows'],
    de:['Plantafel','Veröffentlicht von','Gespeicherte Plantafel','Vorherige Zeilen','Nächste Zeilen']
  }[lang];
  endpoint.searchParams.set('id',id||'');
  document.documentElement.lang=lang;
  document.title=title+' · CWS Planning';
  get('title').textContent=title;
  get('status').textContent=loading;
  get('lang').value=lang;
  get('lang').onchange=event=>{page.searchParams.set('lang',event.target.value);location.assign(page);};
  function showField(label,value){
    if(!value)return;
    const field=document.createElement('div'),term=document.createElement('dt'),detail=document.createElement('dd');
    term.textContent=label;detail.textContent=value;field.append(term,detail);get('meta').append(field);
  }
  function rowsInPeriod(snapshot,period){
    const rows=snapshot.rows;
    if(Array.isArray(snapshot.printRows)){
      const byId=new Map(rows.map(row=>[row.id,row]));
      return snapshot.printRows.flatMap(entry=>byId.has(entry.id)?[{...byId.get(entry.id),printedDates:entry}]:[]);
    }
    if(!period?.start||!period.end)return rows;
    const parents=new Map(rows.map(row=>[row.id,row.parent]));
    const included=new Set();
    for(const row of rows){
      const dates=snapshot.sched?.[row.id]||row;
      const start=dates.start||dates.end,end=dates.end||dates.start;
      if(!start||start>period.end||end<period.start)continue;
      let id=row.id;
      while(id && !included.has(id)){included.add(id);id=parents.get(id);}
    }
    return rows.filter(row=>included.has(row.id));
  }
  // The axis uses whole UTC days so a change of time zone or a DST transition
  // cannot move a saved activity to another date.
  function utcDay(value){
    if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
    const time=Date.parse(value+'T00:00:00Z');
    return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===value?time/86400000:null;
  }
  function node(tag,className='',text){
    const el=document.createElement(tag);
    if(className)el.className=className;
    if(text!==undefined)el.textContent=text;
    return el;
  }
  const dateFormat=options=>new Intl.DateTimeFormat(lang,{timeZone:'UTC',...options});
  const shortDate=dateFormat({day:'numeric',month:'short',year:'numeric'});
  const numericDate=dateFormat({day:'2-digit',month:'2-digit',year:'2-digit'});
  const monthName=dateFormat({month:'short'});
  const format=day=>shortDate.format(day*86400000);
  const monday=day=>day-(new Date(day*86400000).getUTCDay()+6)%7;
  function weekNo(day){
    // ISO week 1 contains 4 January of the Thursday's calendar year.
    const start=monday(day),year=new Date((start+3)*86400000).getUTCFullYear();
    return 1+(start-monday(Date.UTC(year,0,4)/86400000))/7;
  }
  const ganttCopy={
    nl:['Planning','Geen werkzaamheden in deze periode.','Werkzaamheid','Tijdlijn','Geen datum','Mijlpaal','Fase','Start','Einde','Schaal','Passend','Weken','Dagen','Week','d','Volledig'],
    en:['Schedule','No activities in this period.','Activity','Timeline','No date','Milestone','Phase','Start','End','Scale','Fit','Weeks','Days','Week','d','Full'],
    de:['Terminplan','Keine Tätigkeiten in diesem Zeitraum.','Tätigkeit','Zeitachse','Ohne Datum','Meilenstein','Phase','Beginn','Ende','Maßstab','Einpassen','Wochen','Tage','KW','T','Gesamt']
  }[lang];
  function calendar(first,last,width,axis,grid,weekly=false){
    const days=last-first+1,unit=width/days;
    const top=node('div','revision-major'),bottom=node('div','revision-minor');
    const lines=document.createDocumentFragment();
    function segment(host,start,end,label,kind=''){
      if(end<=start)return;
      const cell=node('span',kind,label);
      cell.style.left=(100*(start-first)/days)+'%';
      cell.style.width=(100*(end-start)/days)+'%';
      host.append(cell);
    }
    function bands(scale,host){
      let index=0;
      for(let day=first;day<=last;index++){
        const date=new Date(day*86400000),year=date.getUTCFullYear(),month=date.getUTCMonth();
        const weekend=day-monday(day)>=5;
        let next=day+1;
        if(scale==='week')next=monday(day)+7;
        if(scale==='month')next=Date.UTC(year,month+1,1)/86400000;
        if(scale==='year')next=Date.UTC(year+1,0,1)/86400000;
        next=Math.min(next,last+1);
        const width=(next-day)*unit;
        const name=monthName.format(date).replace(/\.$/,'');
        const monthText=name[0].toUpperCase()+name.slice(1);
        let label='';
        if(scale==='day')label=date.getUTCDate();
        if(scale==='week'&&width>=17){
          const number=weekNo(day);
          const week=ganttCopy[13]+' '+number;
          if(width>=192&&shortDate.formatRange)label=week+' · '+shortDate.formatRange(day*86400000,(next-1)*86400000);
          else if(width>=125)label=week+' · '+monthText+' '+year;
          else if(width>=55)label=week;
          else label=width>=(lang==='de'?35:28)?(lang==='de'?'KW':'W')+number:number;
        }
        if(scale==='month'&&width>=10){
          if(width>=66&&(unit*28>=66||month===0||index===0))label=monthText+' '+year;
          else label=width>=26?monthText:monthText[0];
        }
        if(scale==='year'&&width>=34)label=year;
        // A narrow fit view keeps every boundary, but thins the tick labels.
        if(scale==='week'&&width<17&&width>=10&&index%2===0)label=weekNo(day);
        const special=scale==='day'&&weekend?'weekend':'';
        segment(host,day,next,label,special);
        segment(lines,day,next,undefined,host===top?'major':special);
        if(scale==='week'&&host===bottom&&unit>=3){
          segment(lines,Math.max(day,monday(day)+5),next,undefined,'rest');
        }
        day=next;
      }
    }
    if(unit>=24&&!weekly){bands('week',top);bands('day',bottom);}
    else if(unit>=1.5){bands('month',top);bands('week',bottom);}
    else if(unit>=.34){bands('year',top);bands('month',bottom);}
    else if(days<365*30){bands('year',top);}
    else {top.append(node('b','',format(first)),node('b','',format(last)));}
    axis.replaceChildren(top);
    if(bottom.childElementCount)axis.append(bottom);
    grid.replaceChildren(lines);
  }
  function showSchedule(snapshot,period){
    const [heading,noRows,activity,timeline,undated,milestone,phase,startText,endText,scale,fit,weeks,days,,daySuffix,full]=ganttCopy;
    const section=get('schedule'),list=section.querySelector('ul'),title=section.querySelector('h2');
    const rows=rowsInPeriod(snapshot,period);
    title.textContent=heading;
    section.hidden=false;
    if(!rows.length){
      section.append(node('p','',noRows));
      return;
    }
    let first=null,last=null;
    const activities=rows.map(row=>{
      const dates=row.printedDates||snapshot.sched?.[row.id]||row;
      const start=utcDay(dates.start),end=utcDay(dates.end);
      const begin=start??end,finish=end??start;
      if(begin!==null&&begin<=finish){
        first=first===null?begin:Math.min(first,begin);
        last=last===null?finish:Math.max(last,finish);
      }
      return {row,start,end};
    });
    let from=utcDay(period?.start),to=utcDay(period?.end);
    // Fit only removes empty margins. A clipped task still starts or ends
    // exactly at the boundary selected by the publisher.
    if(from===null||to===null||from>to){from=first;to=last;}
    if(first===null||first>to||last<from){first=from;last=to;}
    const activeStart=Math.max(from,first),focusStart=Math.max(from,first-7),focusEnd=Math.min(to,last+7);
    const trim=focusStart-from+to-focusEnd>=14;
    const bars=[];
    const tools=node('div','revision-tools'),scroll=node('div','revision-scroll'),chart=node('div','revision-chart');
    const axis=node('div','revision-axis'),key=node('div','revision-info'),ticks=node('div','revision-ticks');
    const body=node('div','revision-body'),grid=node('div','revision-grid');
    scroll.tabIndex=0;
    scroll.setAttribute('role','region');scroll.setAttribute('aria-label',heading);
    axis.setAttribute('aria-hidden','true');grid.setAttribute('aria-hidden','true');
    list.classList.add('revision-activities');list.setAttribute('aria-label',timeline);
    key.append(node('span','',activity),node('span','',startText),node('span','',endText));
    axis.append(key,ticks);body.append(grid,list);chart.append(axis,body);scroll.append(chart);
    tools.append(title);section.append(tools,scroll);
    const parents=new Map(rows.map(row=>[row.id,row.parent]));
    const dateCell=value=>{
      if(value===null)return node('span','revision-date','—');
      const el=node('time','revision-date',numericDate.format(value*86400000));
      el.dateTime=new Date(value*86400000).toISOString().slice(0,10);el.title=format(value);
      return el;
    };
    for(const {row,start,end} of activities){
      const summary=row.type==='summary'||row.type==='phase';
      const item=node('li',summary?'is-phase':row.milestone?'is-milestone':'');
      const info=node('div','revision-info'),name=node('strong','',row.name||row.title||row.id),track=node('div','revision-track');
      const ancestors=new Set();
      for(let p=row.parent;parents.has(p)&&!ancestors.has(p)&&ancestors.size<5;p=parents.get(p))ancestors.add(p);
      name.style.setProperty('--depth',ancestors.size);
      if(!summary&&/^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(row.color))item.style.setProperty('--bar',row.color);
      const kind=row.milestone?milestone:summary?phase:'';
      const description=[...new Set([start,end].filter(value=>value!==null))].map(format).join(' – ')||undated;
      const duration=!kind&&row.workdays?row.workdays+' '+daySuffix:'';
      item.title=[name.textContent,kind,description,duration].filter(Boolean).join(' · ');
      if(kind)name.setAttribute('aria-label',kind+' · '+name.textContent);
      info.append(name,dateCell(start),dateCell(end));track.setAttribute('aria-hidden','true');
      const begin=start??end,finish=end??start;
      if(from!==null&&begin!==null&&begin<=finish&&begin<=to&&finish>=from){
        const bar=node('span',row.milestone?'revision-milestone':summary?'revision-phase':'revision-task');
        bars.push({bar,begin:Math.max(begin,from),finish:Math.min(finish,to),marker:row.milestone});
        if(row.barShape)bar.dataset.shape=row.barShape;
        if(duration)bar.append(node('b','',duration));
        track.append(bar);
      }
      item.append(info,track);list.append(item);
    }
    if(from===null)return;
    const range=node('span','revision-period'),scales=node('fieldset','revision-scales');
    tools.append(range);
    let mode='fit';
    const draw=()=>calendar(first,last,ticks.clientWidth,ticks,grid,mode==='weeks'&&!matchMedia('print').matches);
    function zoom(next,px){
      const offset=scroll.scrollLeft/Math.max(1,ticks.clientWidth);
      mode=next;
      first=mode==='fit'&&trim?focusStart:from;
      last=mode==='fit'&&trim?focusEnd:to;
      const size=last-first+1;
      range.textContent=first===last?format(first):format(first)+' – '+format(last);
      chart.style.setProperty('--extent',size*px+'px');
      for(const {bar,begin,finish,marker} of bars){
        const x=(begin-first)/size,w=(finish-begin+1)/size;
        bar.style.left=(100*(marker?x+w/2:x))+'%';
        if(!marker)bar.style.width=(100*w)+'%';
        bar.classList.toggle('label-left',x>.5);
      }
      // When zooming in from fit, start close to the work instead of a blank month.
      const initial=(activeStart-from)*px-Math.min(7*px,(scroll.clientWidth-key.offsetWidth)/4);
      scroll.scrollLeft=px?Math.max(offset*ticks.clientWidth,offset?0:initial):0;
      draw();
    }
    scales.append(node('legend','dps-sr',scale));
    for(const [text,value,px] of [[fit,'fit',0],[full,'full',0],[weeks,'weeks',7],[days,'days',34]]){
      if((value==='full'&&!trim)||(to-from+1)*px>80000)continue;
      const label=node('label'),choice=node('input','dps-sr');
      if(value==='full')label.title=format(from)+' – '+format(to);
      choice.type='radio';choice.name='scale';choice.value=value;choice.checked=value==='fit';
      choice.onchange=()=>zoom(value,px);
      label.append(choice,node('span','',text));scales.append(label);
    }
    if(scales.querySelectorAll('input').length>1)tools.append(scales);
    zoom('fit',0);
    new ResizeObserver(draw).observe(ticks);
    window.addEventListener('beforeprint',()=>calendar(first,last,680,ticks,grid));
    window.addEventListener('afterprint',draw);
  }
  function showBoard(record){
    const section=get('schedule'), board=record.document;
    if(!Array.isArray(board?.rows)||!Array.isArray(board?.columns))throw new Error();
    section.querySelector('h2').textContent=record.presentation?.scope==='cells-v1'
      ? {nl:'Gedeelde selectie',en:'Shared selection',de:'Geteilte Auswahl'}[lang]
      : boardCopy[2];
    section.querySelector('ul').remove();
    const host=document.createElement('div'),table=document.createElement('table');
    host.tabIndex=0;host.setAttribute('role','region');host.setAttribute('aria-label',boardCopy[2]);
    host.className='dps-board';table.setAttribute('aria-label',record.name);host.append(table);section.append(host);
    const head=table.createTHead().insertRow();
    board.columns.forEach(column=>{
      const th=document.createElement('th');th.scope='col';th.textContent=column.name;
      th.style.minWidth=Math.min(800,Math.max(64,Number(column.width)||140))+'px';head.append(th);
    });
    const body=table.createTBody(),pageSize=Math.max(8,Math.min(50,Math.floor(1600/Math.max(1,board.columns.length))));
    const rowIndex=new Map(board.rows.map((row,i)=>[row.id,i])), colIndex=new Map(board.columns.map((col,i)=>[col.id,i]));
    const fields=window.CWSBoardFields, read=fields.reader(board);
    const actions=document.createElement('div'),previous=document.createElement('button'),next=document.createElement('button'),range=document.createElement('span');
    const pages=Math.ceil(board.rows.length/pageSize);
    previous.textContent=boardCopy[3];next.textContent=boardCopy[4];actions.className='dps-actions';
    range.setAttribute('aria-live','polite');actions.append(previous,range,next);if(pages>1)section.append(actions);
    let at=0;
    function draw(){
      const start=at*pageSize,end=Math.min(board.rows.length,start+pageSize),merged=new Map(),skip=new Set();
      for(const merge of board.merges||[]){
        const rs=merge.rows.map(id=>rowIndex.get(id)).filter(i=>i>=start&&i<end).sort((a,b)=>a-b);
        const cs=merge.columns.map(id=>colIndex.get(id)).filter(Number.isInteger).sort((a,b)=>a-b);
        if(!rs.length||!cs.length)continue;
        const anchor=rs[0]+','+cs[0];
        merged.set(anchor,{rows:rs.length,columns:cs.length,row:board.rows[rowIndex.get(merge.rows[0])],column:board.columns[colIndex.get(merge.columns[0])]});
        for(const r of rs)for(const c of cs)if(r+','+c!==anchor)skip.add(r+','+c);
      }
      body.replaceChildren();
      for(let r=start;r<end;r++){
        const row=board.rows[r],tr=body.insertRow();
        for(const [c,col] of board.columns.entries()){
          const ref=r+','+c;if(skip.has(ref))continue;
          const part=merged.get(ref),sourceRow=part?.row||row,column=part?.column||col,td=tr.insertCell();
          const value=sourceRow.cells[column.id],text=read(sourceRow,column.id);
          const href=!column.formula && fields.safeLink(value?.href);
          if(href){
            const link=document.createElement('a');link.textContent=text;link.href=href;
            link.target='_blank';link.rel='noopener noreferrer';td.append(link);
          }else td.textContent=text;
          if(part){td.rowSpan=part.rows;td.colSpan=part.columns;}
          if(value?.style?.bold)td.style.fontWeight='bold';
          if(value?.style?.italic)td.style.fontStyle='italic';
          if(value?.style?.underline)td.style.textDecoration='underline';
          if(/^#[0-9a-f]{6}$/i.test(value?.style?.color||''))td.style.backgroundColor=value.style.color;
          if(value?.comment){const note=document.createElement('small');note.textContent=value.comment;td.append(note);}
        }
      }
      previous.disabled=at===0;next.disabled=at+1>=pages;range.textContent=(at+1)+' / '+pages;
    }
    previous.onclick=()=>{if(at>0){at--;draw();}};next.onclick=()=>{if(at+1<pages){at++;draw();}};
    draw();section.hidden=false;
  }
  function addForward(){
    const [label,hint,send,ok,error,pending]={
      nl:['Revisie doordelen','E-mailadres van een projectlid met toegang tot de hele planning','Link mailen','Revisielink verzonden.','Controleer de toegang. Deze revisie kan maar één keer per persoon worden doorgestuurd.','De verzending is nog niet bevestigd. Vraag de beheerder de mailstatus te controleren.'],
      en:['Forward revision','Email of a member with full project access','Email link','Revision link sent.','Check access. You can forward this revision only once per recipient.','Delivery is unconfirmed. Ask your administrator to check the email status.'],
      de:['Revision weitergeben','E-Mail eines Mitglieds mit vollständigem Projektzugriff','Link senden','Revisionslink gesendet.','Zugriff prüfen. Nur eine Weiterleitung pro Empfänger ist möglich.','Versand unbestätigt. Bitte den E-Mail-Status prüfen lassen.']
    }[lang];
    const section=document.createElement('details'),summary=document.createElement('summary');
    const form=document.createElement('form'),caption=document.createElement('label'),input=document.createElement('input');
    const button=document.createElement('button'),message=document.createElement('p');
    section.className='dps-forward';summary.textContent=label;summary.className='dps-button';
    input.type='email';input.required=true;input.maxLength=254;input.autocomplete='off';
    caption.textContent=hint;caption.append(document.createElement('br'),input);
    button.type='submit';button.textContent=send;button.className='primary';
    message.setAttribute('role','status');
    form.append(caption,button,message);section.append(summary,form);get('actions').after(section);
    form.onsubmit=async e=>{
      e.preventDefault();if(button.disabled)return;
      button.disabled=input.disabled=true;message.textContent=loading;
      try{
        const response=await fetch(endpoint.pathname,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},
          body:JSON.stringify({action:'forward',id,recipient:input.value.trim(),sendEmail:true})});
        if(!response.ok){message.textContent=error;return;}
        const result=await response.json();
        message.textContent=['sent','delivered'].includes(result.mailStatus)?ok:pending;
        input.value='';
      }catch{message.textContent=pending;}
      finally{button.disabled=input.disabled=false;}
    };
  }
  async function load(){
    if(!id)throw new Error();
    const response=await fetch(endpoint,{headers:{Accept:'application/json'},cache:'no-store'});
    if(!response.ok)throw new Error();
    const result=await response.json(),record=result.revision,delivery=boardMode?result:result.delivery;
    get('status').textContent=delivery.acknowledgedAt?confirmed:'';
    if(delivery.acknowledgedAt)get('status').className='revision-confirmed';
    if(boardMode){showField(boardCopy[0],record.name);showBoard(record);}
    else {
      document.body.classList.add('revision-gantt');
      document.querySelector('.dps-brand').append(node('span','revision-kind',title));
      get('title').textContent=record.snapshot?.project?.name||delivery.projectId||project;
    }
    showField(revision,record.revNo||record.sequence);
    showField(boardMode?boardCopy[1]:sender,boardMode?record.createdBy:delivery.createdBy);
    if(delivery.expiresAt)showField(expires,new Date(delivery.expiresAt).toLocaleString(lang));
    const selectedPeriod=record.presentation?.period;
    if((boardMode||!record.presentation?.periodSelected||!record.snapshot?.rows?.length)&&selectedPeriod?.start && selectedPeriod.end){
      const caption=boardMode&&record.presentation.scope!=='period'?{nl:'Periode · volledig bord',en:'Period · full board',de:'Zeitraum · gesamte Plantafel'}:{nl:'Periode',en:'Period',de:'Zeitraum'};
      showField(caption[lang],[selectedPeriod.start,selectedPeriod.end].join(' – '));
    }
    if(Array.isArray(record.snapshot?.rows)){
      showSchedule(record.snapshot,record.presentation?.periodSelected?selectedPeriod:null);
    }
    if(boardMode&&typeof record.presentation?.note==='string'&&record.presentation.note.trim()){
      const message=document.createElement('p');message.className='revision-message';
      message.textContent=record.presentation.note;get('meta').after(message);
    }
    if(record.hasPdf){
      const link=document.createElement('a'),pdf=new URL(endpoint);
      pdf.searchParams.set('format','pdf');link.href=pdf;link.className='dps-button';link.textContent=download;
      get('actions').append(link);
    }
    if(!boardMode&&delivery.canForward)addForward();
    if(delivery.acknowledgedAt)return;
    const button=document.createElement('button');button.type='button';button.className='primary';button.textContent=confirm;
    button.onclick=async()=>{
      button.disabled=true;
      try{
        const result=await fetch(endpoint.pathname,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({action:'acknowledge',id})});
        if(!result.ok||!(await result.json()).acknowledgedAt)throw new Error();
        get('status').textContent=confirmed;get('status').className='revision-confirmed';button.remove();
      }catch{get('status').textContent=failed;button.disabled=false;}
    };
    get('actions').append(button);
  }
  load().catch(()=>{
    get('title').textContent=title;get('meta').replaceChildren();get('actions').replaceChildren();get('schedule').hidden=true;
    document.querySelector('.revision-message')?.remove();get('status').className='';get('status').textContent=unavailable;
  });
})();
