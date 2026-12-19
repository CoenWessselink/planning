/* Personal appearance belongs to this account and company, never to business state. */
(() => {
  'use strict';
  const words={nl:['Mijn account','Profiel','Weergave','Beveiliging','Naam voor weergave','E-mailadres','Thema','Licht','Donker','Dichtheid','Compact','Ruim','Raster tonen','Opslaan','Sluiten','Je aanmelding en beveiliging worden door de gekoppelde inlogdienst beheerd.','Aanmeldmethoden openen','Je persoonlijke voorkeuren zijn opgeslagen.','Een ander scherm heeft je voorkeuren gewijzigd. Open dit venster opnieuw.','Opslaan is niet gelukt. Je invoer blijft staan.','Dit wijzigt alleen je eigen weergave in dit bedrijf.'],en:['My account','Profile','Appearance','Security','Display name','Email','Theme','Light','Dark','Density','Compact','Comfortable','Show grid','Save','Close','Your sign-in and security are managed by the connected identity service.','Open sign-in methods','Your personal preferences have been saved.','Another screen changed your preferences. Open this dialog again.','Saving failed. Your input is retained.','This changes only your own appearance in this company.'],de:['Mein Konto','Profil','Ansicht','Sicherheit','Anzeigename','E-Mail','Thema','Hell','Dunkel','Dichte','Kompakt','Komfortabel','Raster anzeigen','Speichern','Schließen','Ihre Anmeldung und Sicherheit werden vom verbundenen Identitätsdienst verwaltet.','Anmeldemethoden öffnen','Ihre persönlichen Einstellungen wurden gespeichert.','Ein anderer Bildschirm hat Ihre Einstellungen geändert. Öffnen Sie diesen Dialog erneut.','Speichern fehlgeschlagen. Ihre Eingabe bleibt erhalten.','Dies ändert nur Ihre eigene Ansicht in diesem Unternehmen.']};
  const w=i=>(words[window.CWSLocale?.get?.()]||words.nl)[i];
  let value={},version=0,identityKey='',loading=null,blocked=false;
  const current=()=>window.CWSCompany?.get?.();
  const key=()=>{const c=current();return c?.companyId&&c.email&&!c.supportSession?JSON.stringify([c.companyId,c.email]):'';};
  const usable=v=>v&&typeof v==='object'&&!Array.isArray(v);
  function appearance(input){return {theme:input?.theme==='dark'?'dark':'light',tableDensity:input?.tableDensity==='comfortable'?'comfortable':'compact',showGrid:input?.showGrid!==false};}
  async function request(body){
    const response=await window.CWSCompany.fetch('/api/preferences?screen=account',{method:body?'PUT':'GET',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
    const data=await response.json();if(!response.ok)throw Object.assign(Error(data.error||'PREFERENCES_FAILED'),{status:response.status});return data;
  }
  async function load(){
    const next=key();if(!next){identityKey='';value={};blocked=true;return;}
    if(identityKey===next&&!blocked)return;
    identityKey=next;value={};version=0;blocked=false;
    try{const data=await request();if(key()!==next)return;version=data.version;value=usable(data.settings?.boardLayout)?data.settings.boardLayout:{};window.CWS_Shell?.refreshStatus?.();}
    catch{if(key()===next)blocked=true;}
  }
  function effective(base){return key()===identityKey&&!blocked?{...base,...(value.appearance?appearance(value.appearance):{})}:base;}
  async function show(kind='profile'){
    const initial=key();if(!initial)return;
    if(loading)await loading;else await load();
    if(key()!==initial)return;
    const content=document.createElement('div');content.className='r02-account-preferences';
    content.style.cssText='display:grid;gap:12px;min-width:min(420px,75vw)';
    const fields={},add=(name,label,kind,options)=>{const box=document.createElement('label'),input=document.createElement(options?'select':'input');box.textContent=label;box.style.cssText='display:grid;gap:5px';input.dataset.accountPreference=name;input.className='input';input.setAttribute('aria-label',label);if(options)for(const [v,t]of options)input.add(new Option(t,v));else input.type=kind||'text';box.append(input);content.append(box);fields[name]=input;return input;};
    const description=document.createElement('p');description.textContent=w(20);content.append(description);
    if(kind==='security'){
      description.textContent=w(15);
      const link=document.createElement('a');
      const production=['https://planning-cop.pages.dev','https://app.cws-planning.com','https://app.cws-planning.nl'].includes(location.origin);
      const login=production?'https://www.cws-planning.com/inloggen/':'/inloggen/';
      link.href=window.CWSLocale?.url?.(login)||login;
      link.textContent=w(16);link.target='_blank';link.rel='noopener noreferrer';content.append(link);
    }else if(kind==='profile'){
      add('displayName',w(4)).value=String(value.displayName||'');fields.displayName.maxLength=100;
      add('email',w(5),'email').value=current().email;fields.email.readOnly=true;
    }else{
      const a=appearance(value.appearance||window.CWS?.getState?.().settings?.preferences);
      add('theme',w(6),'', [['light',w(7)],['dark',w(8)]]).value=a.theme;
      add('tableDensity',w(9),'',[['compact',w(10)],['comfortable',w(11)]]).value=a.tableDensity;
      add('showGrid',w(12),'checkbox').checked=a.showGrid;
    }
    const error=document.createElement('p');error.role='alert';error.dataset.accountError='';content.append(error);
    if(blocked)error.textContent=w(19);
    let busy=false;const dialog=window.UI.openModal({title:w(kind==='security'?3:kind==='appearance'?2:1),contentEl:content,actions:[{label:w(14)},...(kind==='security'?[]:[{label:w(13),primary:true,onClick:async({close})=>{
      if(busy||key()!==initial)return;busy=true;
      const next={...value,...(kind==='profile'?{displayName:fields.displayName.value.trim()}:{appearance:appearance({theme:fields.theme.value,tableDensity:fields.tableDensity.value,showGrid:fields.showGrid.checked})})};
      try{if(blocked)throw Error();const result=await request({version,settings:{boardLayout:next}});if(key()!==initial)return;version=result.version;value=next;window.CWS_Shell?.refreshStatus?.();close();window.UI.toast(w(17));}
      catch(cause){error.textContent=w(cause.status===409?18:19);if(cause.status===409)identityKey='';}
      finally{busy=false;}
    }}]) ]});
    return dialog;
  }
  function mount(){
    const user=document.querySelector('.r02-account .r02-user');if(!user)return;
    if(user.querySelector('[data-account-menu]')){loading=load().finally(()=>loading=null);return;}
    const trigger=document.createElement('button');trigger.type='button';trigger.className='shell-icon-btn';trigger.textContent='⌄';trigger.title=trigger.ariaLabel=w(0);trigger.dataset.accountMenu='';
    user.append(trigger);trigger.onclick=()=>{
      if(!key())return;
      const content=document.createElement('div');content.style.cssText='display:flex;flex-direction:column;gap:8px';
      let menu;for(const [kind,id]of [['profile',1],['appearance',2],['security',3]]){const button=document.createElement('button');button.type='button';button.className='btn';button.textContent=w(id);button.dataset.accountAction=kind;button.onclick=()=>{menu.close();void show(kind);};content.append(button);}
      menu=window.UI.openModal({title:w(0),contentEl:content,actions:[{label:w(14)}]});
    };
    loading=load().finally(()=>loading=null);
  }
  window.CWSAccountPreferences=Object.freeze({mount,effective,displayName:()=>key()===identityKey?value.displayName||'':'',show});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
  window.addEventListener('cws:ready',()=>{loading=load().finally(()=>loading=null);});
})();
