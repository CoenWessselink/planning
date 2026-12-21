// The same reader runs in the app and as a self-contained offline document.
// Only the encrypted task list selected by the user survives closing the tab.
(() => {
  'use strict';
  const storageKey='cws.planning.offline.v1', day=86400000;
  const standalone=document.body?.dataset.cwsOffline==='reader';
  const frame=document.getElementById('appFrame');
  const locale=()=>window.CWSLocale?.get?.()||load()?.lang||navigator.language.slice(0,2);
  const t=(nl,en,de)=>({en,de})[locale()]||nl;
  const fmt=(value,time=true)=>new Date(value).toLocaleString(locale(),time?{dateStyle:'medium',timeStyle:'short'}:{dateStyle:'medium'});
  const enc=new TextEncoder(),dec=new TextDecoder();
  const encode=bytes=>{
    let s='';
    for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));
    return btoa(s);
  };
  const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const owner=async()=>{
    const ctx=window.CWSCompany.get();
    return encode(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(JSON.stringify([ctx.companyId,ctx.email.toLowerCase()])))));
  };
  const deadline=()=>{
    const c=window.CWSCompany?.get?.()?.company;
    const date=c?.accessUntil||(c?.trial?.enabled?c.trial.endsAt:null);
    return date?Math.min(Date.parse(date),Date.now()+day):Date.now()+day;
  };
  const available=()=>{
    const ctx=window.CWSCompany?.get?.(), user=window.CWS?.getCurrentUser?.(), status=window.CWS?.storageStatus;
    return Boolean(window.isSecureContext && crypto.subtle && navigator.serviceWorker &&
      !window.CWSDemo && ctx?.email && ctx.companyId && ctx.company?.status==='active' &&
      ctx.email.toLowerCase()===user?.email?.toLowerCase() && user.active!==false &&
      !ctx.supportSession && !user.supportReadOnly && !window.CWSCompany.planningOnly() &&
      document.body.dataset.companyBlocked!=='true' && status?.stateSource==='remote-d1' &&
      !status.projectAccessChanged && deadline()>Date.now());
  };
  const rows=()=>frame?.dataset.activeApp==='gantt'&&frame.contentWindow?.CWSOfflineRows?.();
  let dialog,expiry,epoch=0;
  function clear(){
    epoch++;
    clearTimeout(expiry);
    try{localStorage.removeItem(storageKey);}catch{}
    dialog?.close();
    if(standalone)showLocked();
  }
  function load(){
    try{
      const cached=JSON.parse(localStorage.getItem(storageKey));
      if(cached && cached.until>Date.now() && cached.until<=Date.now()+day && cached.payload && cached.salt)return cached;
      if(cached)localStorage.removeItem(storageKey);
    }catch{}
    return null;
  }
  function arm(record){
    clearTimeout(expiry);
    expiry=setTimeout(()=>{if(!load())clear();},Math.max(1,record.until-Date.now()+30));
  }
  async function derive(password,salt){
    const material=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',salt,hash:'SHA-256',iterations:600000},material,
      {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  const cipher=rec=>({name:'AES-GCM',iv:decode(rec.iv),additionalData:enc.encode(JSON.stringify([rec.owner,rec.when,rec.until,rec.lang]))});
  async function install(){
    const reg=await navigator.serviceWorker.register('/app/offline-worker.js',{scope:'/app/', updateViaCache:'none'});
    if(reg.active?.state==='activated')return;
    const worker=reg.installing||reg.waiting||reg.active;
    if(!worker)throw Error('Missing offline reader');
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Timeout')),15000);
      function check(){
        if(!['activated','redundant'].includes(worker.state))return;
        clearTimeout(timer);
        worker.removeEventListener('statechange',check);
        if(worker.state==='activated')resolve();else reject(Error('Unavailable'));
      }
      worker.addEventListener('statechange',check);check();
    });
  }
  async function save(password,projectId){
    const start=epoch;
    if(!available()||!navigator.onLine||window.CWS.hasPendingChanges())throw Error('Unavailable');
    const salt=crypto.getRandomValues(new Uint8Array(16));
    const key=await derive(password,salt);
    await install();
    const rec={when:Date.now(),until:deadline(),lang:locale(),owner:await owner(),salt:encode(salt),iv:encode(crypto.getRandomValues(new Uint8Array(12)))};
    const view=rows();
    if(!view||view.projectId!==projectId||!view.rows.length||!available()||!navigator.onLine||window.CWS.hasPendingChanges())throw Error('Unavailable');
    const data={name:view.projectName,rows:view.rows.map(({name,start,end,status})=>({name,start,end,status}))};
    if(enc.encode(JSON.stringify(data)).length>2500000)throw Error('Too large');
    rec.payload=encode(new Uint8Array(await crypto.subtle.encrypt(cipher(rec),key,enc.encode(JSON.stringify(data)))));
    if(start!==epoch||!dialog?.open||!available()||rec.owner!==await owner()||rec.until<=Date.now())throw Error('Stale');
    localStorage.setItem(storageKey,JSON.stringify(rec));
    arm(rec);
    return rec;
  }
  function node(parent,tag,text,cls){
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text!=null)el.textContent=text;
    parent.append(el);return el;
  }
  function btn(parent,title,action,cls=''){
    const b=node(parent,'button',title,cls);b.type='button';b.onclick=action;return b;
  }
  const label=()=>t('Offline planning','Offline schedule','Offline-Planung');
  const back=()=>t('Actuele planning openen','Open live schedule','Aktuelle Planung öffnen');
  const close=()=>t('Sluiten','Close','Schließen');
  const saved=rec=>t('Bewaard op ','Saved on ','Gespeichert am ')+fmt(rec.when)+' · '+t('geldig tot ','available until ','verfügbar bis ')+fmt(rec.until);
  function heading(host){
    host.replaceChildren();
    const head=node(host,'header');
    node(head,'b','CWS Planning');
    if(standalone)btn(head,back(),()=>location.replace('/app/?app=gantt'));
    else btn(head,close(),()=>dialog.close());
    node(host,'h2',label()).id='cwsOfflineTitle';
  }
  function show(host,data,record){
    heading(host);
    node(host,'h3',data.name);
    node(host,'p',saved(record),'cws-offline-date');
    node(host,'p',t('Alleen-lezen. Latere wijzigingen staan niet in deze kopie.','Read only. Newer changes are not in this copy.','Schreibgeschützt. Spätere Änderungen sind hier nicht enthalten.'));
    const q=node(host,'input');q.type='search';q.placeholder=t('Taak zoeken','Find task','Aufgabe suchen');q.setAttribute('aria-label',q.placeholder);
    const list=node(host,'ol');
    const items=data.rows.sort((a,b)=>a.start.localeCompare(b.start)).map(row=>{
      const li=node(list,'li');
      node(li,'strong',row.name);
      node(li,'span',row.status);
      const date=d=>fmt(d+'T12:00:00',false);
      node(li,'small',date(row.start)+(row.end!==row.start?' – '+date(row.end):''));
      return li;
    });
    q.oninput=()=>{for(const li of items)li.hidden=!li.textContent.toLowerCase().includes(q.value.trim().toLowerCase());};
    if(standalone)btn(host,t('Vergrendelen','Lock','Sperren'),showLocked);
  }
  function promptPassword(host,unlock,action){
    const form=node(host,'form'),title=t('Offline wachtzin','Offline passphrase','Offline-Passphrase');
    const field=node(form,'label',title);
    const input=node(field,'input');input.type='password';input.autocomplete=unlock?'current-password':'new-password';input.required=true;
    input.minLength=10;input.maxLength=256;
    const error=node(form,'p',null,'cws-offline-error');error.setAttribute('role','alert');
    const submit=node(form,'button',unlock?t('Kopie openen','Open copy','Kopie öffnen'):t('Versleuteld bewaren','Save encrypted copy','Verschlüsselt speichern'),'primary');
    form.onsubmit=async e=>{
      e.preventDefault();if(submit.disabled)return;
      submit.disabled=true;
      const password=input.value;input.value='';
      try{
        if(password.trim().length<10)throw Error('Short');
        await action(password);
      }catch{
        error.textContent=unlock?t('Controleer je wachtzin of open de actuele planning.','Check your passphrase or open the live schedule.','Passphrase prüfen oder aktuelle Planung öffnen.'):
          t('Bewaren mislukt. Controleer je verbinding, opslag en opgeslagen wijzigingen.','Unable to save. Check connection, storage and pending changes.','Verbindung, Speicherplatz und ausstehende Änderungen prüfen.');
      }finally{submit.disabled=false;}
    };
  }
  function unlock(host,rec){
    heading(host);
    arm(rec);node(host,'p',saved(rec),'cws-offline-date');
    promptPassword(host,true,async password=>{
      const key=await derive(password,decode(rec.salt));
      const data=await crypto.subtle.decrypt(cipher(rec),key,decode(rec.payload));
      if(load()?.iv!==rec.iv||(!standalone&&!host.open))return;
      show(host,JSON.parse(dec.decode(data)),rec);
    });
  }
  function showLocked(){
    const host=document.querySelector('main.cws-offline');
    const rec=load();
    document.documentElement.lang=locale();
    heading(host);
    if(!rec){
      node(host,'p',t('Geen geldige kopie. Open de planning met een internetverbinding.','No valid copy. Open the schedule online.','Keine gültige Kopie. Planung online öffnen.'));
      return;
    }
    unlock(host,rec);
  }
  function open(){
    if(!available())return;
    const current=rows(),old=load();
    if(!current&&!old){window.UI?.toast(t('Open eerst een actuele projectplanning.','Open a live project schedule first.','Zuerst eine aktuelle Planung öffnen.'));return;}
    dialog?.close();
    const host=document.createElement('dialog');dialog=host;
    host.className='cws-offline';host.setAttribute('aria-labelledby','cwsOfflineTitle');
    document.body.append(host);
    host.onclose=()=>{host.remove();if(dialog===host)dialog=null;};
    heading(host);
    if(current?.rows.length && navigator.onLine){
      node(host,'h3',current.projectName);
      node(host,'p',String(current.rows.length)+' '+t('zichtbare taken. Alleen naam, periode en status.','visible tasks. Name, dates and status only.','sichtbare Aufgaben. Nur Name, Zeitraum und Status.'));
      node(host,'p',t('Bewaar één project op dit apparaat voor maximaal 24 uur. Kies een eigen offline wachtzin van minstens 10 tekens. Open bij uitval deze app via je bladwijzer.','Save one project on this device for up to 24 hours. Choose a separate passphrase of at least 10 characters. Bookmark this app to reopen offline.','Ein Projekt für bis zu 24 Stunden auf diesem Gerät sichern. Eigene Passphrase mit mindestens 10 Zeichen wählen. App offline über Lesezeichen öffnen.'));
      if(old)node(host,'p',t('Bewaren vervangt de vorige kopie.','Saving replaces the previous copy.','Speichern ersetzt die bisherige Kopie.'));
      promptPassword(host,false,async password=>{
        const rec=await save(password,current.projectId);
        heading(host);node(host,'h3',t('Klaar voor offline gebruik','Ready for offline use','Offline verfügbar'));
        node(host,'p',saved(rec),'cws-offline-date');
        const link=node(host,'a',t('Bewaar deze link als bladwijzer','Bookmark this link','Als Lesezeichen speichern'));
        link.href='/app/?app=gantt';
        btn(host,t('Kopie bekijken','View copy','Kopie anzeigen'),()=>unlock(host,rec));
      });
    }else if(!old)node(host,'p',t('Geen taken om te bewaren.','No tasks to save.','Keine Aufgaben zum Speichern.'));
    if(old){
      node(host,'p',saved(old),'cws-offline-date');
      btn(host,t('Kopie bekijken','View copy','Kopie anzeigen'),()=>unlock(host,old));
      btn(host,t('Offline kopie verwijderen','Delete offline copy','Offline-Kopie löschen'),async()=>{
        if(await window.UI.confirmDelete({message:t('Alleen de kopie op dit apparaat wordt verwijderd.','Only the copy on this device will be deleted.','Nur die Kopie auf diesem Gerät wird gelöscht.')}))clear();
      });
    }
    host.showModal();
  }
  window.addEventListener('storage',e=>{if(e.key===storageKey||e.key===null){epoch++;dialog?.close();if(standalone)showLocked();}});
  if(standalone){
    showLocked();
    document.addEventListener('visibilitychange',()=>{if(document.hidden)showLocked();else if(!load())clear();});
    window.addEventListener('pageshow',e=>{if(e.persisted)showLocked();});
    return;
  }
  function start(){
    if(window.CWSDemo)return;
    const rec=load();
    if(rec){
      if(!available())clear();
      else {arm(rec);owner().then(id=>{if(id!==rec.owner&&load()?.iv===rec.iv)clear();}).catch(clear);}
    }
    const observer=new MutationObserver(()=>{if(document.body.dataset.companyBlocked==='true')clear();});
    observer.observe(document.body,{attributes:true,attributeFilter:['data-company-blocked']});
    const notify=()=>{
      document.getElementById('cwsOfflineNotice')?.remove();
      if(navigator.onLine||!available()||!window.CWSMobileView?.state().viewer)return;
      const notice=node(document.body,'aside',null,'cws-offline');
      notice.id='cwsOfflineNotice';notice.setAttribute('role','status');
      node(notice,'strong',t('Geen verbinding','No connection','Keine Verbindung'));
      if(load())btn(notice,label(),open);
      btn(notice,close(),()=>notice.remove());
    };
    window.addEventListener('offline',notify);
    window.addEventListener('online',notify);
  }
  window.CWSOffline=Object.freeze({start,label,clear,open,canShow:()=>available()&&frame?.dataset.activeApp==='gantt'&&window.CWSMobileView?.state().viewer});
})();
