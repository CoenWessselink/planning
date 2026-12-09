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
  const endpoint=new URL('/api/revision-deliveries',location.origin);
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
  async function load(){
    if(!id)throw new Error();
    const response=await fetch(endpoint,{headers:{Accept:'application/json'},cache:'no-store'});
    if(!response.ok)throw new Error();
    const {delivery,revision:record}=await response.json();
    get('status').textContent=delivery.acknowledgedAt?confirmed:'';
    showField(project,record.snapshot?.project?.name||delivery.projectId);
    showField(revision,record.revNo||record.sequence);
    showField(sender,delivery.createdBy);
    if(delivery.expiresAt)showField(expires,new Date(delivery.expiresAt).toLocaleString(lang));
    if(Array.isArray(record.snapshot?.rows) && record.snapshot.rows.length){
      const section=get('schedule');
      section.querySelector('h2').textContent={nl:'Opgeslagen werkzaamheden',en:'Saved activities',de:'Gespeicherte Tätigkeiten'}[lang];
      const list=section.querySelector('ul');
      for(const row of record.snapshot.rows){
        const item=document.createElement('li'),label=document.createElement('strong'),dates=document.createElement('span');
        label.textContent=row.name||row.title||row.id;
        const period=record.snapshot.sched?.[row.id]||row;
        dates.textContent=[period.start,period.end].filter(Boolean).join(' – ');
        item.append(label,dates);list.append(item);
      }
      section.hidden=false;
    }
    if(record.hasPdf){
      const link=document.createElement('a'),pdf=new URL(endpoint);
      pdf.searchParams.set('format','pdf');link.href=pdf;link.className='dps-button';link.textContent=download;
      get('actions').append(link);
    }
    if(delivery.acknowledgedAt)return;
    const button=document.createElement('button');button.type='button';button.className='primary';button.textContent=confirm;
    button.onclick=async()=>{
      button.disabled=true;
      try{
        const result=await fetch(endpoint.pathname,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({action:'acknowledge',id})});
        if(!result.ok||!(await result.json()).acknowledgedAt)throw new Error();
        get('status').textContent=confirmed;button.remove();
      }catch{get('status').textContent=failed;button.disabled=false;}
    };
    get('actions').append(button);
  }
  load().catch(()=>{get('status').textContent=unavailable;});
})();
