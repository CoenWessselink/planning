// Display exactly the recipient projection. Viewing never sends a receipt.
(() => {
  if(new URL(location.href).searchParams.get('kind')==='board-invitation'){void window.CWSBoardInvitationReader.open();return;}
  const copy = {
    nl:['Gedeelde revisie','Revisie laden…','Deze revisie is niet beschikbaar voor dit account.','Project','Revisie','Gedeeld door','Geldig tot','Originele PDF downloaden','Ontvangst bevestigen','Ontvangst bevestigd','Bevestiging mislukt. Probeer het opnieuw.'],
    en:['Shared revision','Loading revision…','This revision is unavailable for this account.','Project','Revision','Shared by','Expires','Download original PDF','Acknowledge receipt','Receipt acknowledged','Could not confirm receipt. Please try again.'],
    de:['Geteilte Revision','Revision wird geladen…','Diese Revision ist für dieses Konto nicht verfügbar.','Projekt','Revision','Geteilt von','Gültig bis','Original-PDF herunterladen','Empfang bestätigen','Empfang bestätigt','Empfang konnte nicht bestätigt werden. Bitte erneut versuchen.']
  };
  const page = new URL(location.href);
  const lang = [page.searchParams.get('lang'),window.CWSLocale?.get(),navigator.language.slice(0,2),'nl'].find(value=>Object.hasOwn(copy,value));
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
  function node(tag,className='',text){
    const el=document.createElement(tag);
    if(className)el.className=className;
    if(text!==undefined)el.textContent=text;
    return el;
  }
  function showSchedule(record,period){
    const snapshot=record.snapshot,rows=rowsInPeriod(snapshot,period);
    const parents=new Map(rows.map(row=>[row.id,row.parent]));
    const counts=new Map(),numbers=new Map();
    const numbered=rows.map(row=>{
      const dates=row.printedDates||snapshot.sched?.[row.id]||row;
      const seen=new Set([row.id]);
      for(let p=row.parent;parents.has(p)&&!seen.has(p);p=parents.get(p))seen.add(p);
      const parent=numbers.get(row.parent),key=parent?row.parent:null;
      counts.set(key,(counts.get(key)||0)+1);
      const no=row.no||(parent?parent+'.':'')+counts.get(key);
      numbers.set(row.id,no);
      const duration=row.workdays?row.workdays+' d':'';
      return {...row,no,level:row.level??seen.size-1,start:dates.start,end:dates.end,
        resourceId:row.resource||'',labels:row.labels||{before:row.resource||'',inside:duration,after:row.name||row.title||''}};
    });
    const model=window.CWS_GanttSheet.prepareDelivery({
      project:{...snapshot.project,name:get('title').textContent},rows:numbered,
      revision:{revNo:record.revNo||record.sequence},dependencies:snapshot.dependencies||[],
      nonWorkingDates:snapshot.nonWorkingDates,logo:snapshot.logo,companyName:snapshot.companyName,
      internalLogo:snapshot.internalLogo,meta:{showDeps:record.presentation?.layout?.showDependencies,zoom:record.presentation?.layout?.zoom}
    });
    const section=get('schedule');
    section.hidden=false;
    window.CWS_GanttReader.mount(section,{model,lang,period,onPrint:window.CWS_GanttSheet.showPrintPreview});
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
    draw();section.hidden=false;window.CWSBoardReaderControls?.mount(host,table,lang);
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
    if(!boardMode&&Array.isArray(record.snapshot?.rows)){
      showSchedule(record,record.presentation?.periodSelected?selectedPeriod:null);
    }
    if(boardMode&&typeof record.presentation?.note==='string'&&record.presentation.note.trim()){
      const message=document.createElement('p');message.className='revision-message';
      message.textContent=record.presentation.note;get('meta').after(message);
    }
    if(boardMode&&record.hasPdf){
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
