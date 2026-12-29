/* A project QR is a bookmark. It contains no credentials, invitation or grant.
   Access, company membership and the state projection are still checked on open. */
(() => {
  'use strict';
  const lang = () => window.CWSLocale?.get?.() || 'nl';
  const t = (nl,en,de) => ({en,de})[lang()] || nl;
  const label = () => t('QR-code','QR code','QR-Code');
  const currentId = () => String(window.CWS_ProjectAccess?.selectedProject?.() || '');
  const context = () => window.CWSCompany?.get?.();
  const project = id => window.CWS?.getState?.()?.projects?.byId?.[id];
  const openCompany = () => !window.CWSDemo && !context()?.supportSession &&
    window.CWS?.storageStatus?.stateSource === 'remote-d1' &&
    !window.CWS?.getCurrentUser?.()?.supportReadOnly &&
    !!context()?.companyId && document.body.dataset.companyBlocked !== 'true';

  function accessible(id) {
    const projects=window.CWS?.getState?.()?.projects;
    if (!id || !openCompany() || !Object.hasOwn(projects?.byId || {},id) ||
        !projects.order?.some(key => String(key) === id)) return false;
    const item = project(id);
    if (!item || String(item.id) !== id || item.deleted || item.deletedAt) return false;
    if (!window.CWSCompany?.moduleAllowed?.('gantt')) return false;
    if (window.CWSCompany.planningOnly() && !window.CWS_ProjectAccess?.grantFor?.(id)) return false;
    return !!window.CWS?.hasPermission?.('view_planning',{projectId:id});
  }

  function canShow(id = currentId()) {
    return document.getElementById('appFrame')?.dataset.loadedApp === 'gantt' &&
      accessible(id) && !!window.CWS_ProjectAccess?.canManage?.(id);
  }

  function target(url) {
    const p = url.searchParams;
    if (p.has('sharedCompany') || !['app','projectId','qrCompany'].every(key => p.getAll(key).length === 1)) return null;
    if (p.get('app') !== 'gantt' || !p.get('projectId') || !p.get('qrCompany')) return null;
    return {projectId:p.get('projectId'),companyId:p.get('qrCompany')};
  }

  function accepts(url) {
    const request = target(url);
    return !!request && request.companyId === context()?.companyId && accessible(request.projectId);
  }

  function address(id) {
    const url = new URL('/app/',location.origin);
    url.search = new URLSearchParams({app:'gantt',projectId:id,qrCompany:context().companyId});
    // A scan may open in a browser with no session. Use the same CWS
    // chooser as invitations. Keep project and company out of public requests.
    if (['https://planning-cop.pages.dev','https://app.cws-planning.com','https://app.cws-planning.nl'].includes(url.origin)) {
      const login = new URL('https://www.cws-planning.com/inloggen/');
      login.hash = 'cws-open?' + new URLSearchParams({next:url.pathname+url.search});
      return login.href;
    }
    return url.href;
  }

  function append(parent,tag,text) {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    parent.append(el);
    return el;
  }

  function button(parent,text,action) {
    const node=append(parent,'button',text);
    node.type='button';
    node.onclick=action;
    return node;
  }

  function card(title) {
    const dialog = append(document.body,'dialog');
    dialog.className='cws-project-qr';
    const head=append(dialog,'div');
    head.className='qr-head';
    const brand=append(head,'img');
    brand.src='/assets/website/cws-logo.svg';
    brand.alt='CWS';
    append(head,'h2',title).id='cws-project-qr-title';
    dialog.setAttribute('aria-labelledby','cws-project-qr-title');
    const body=append(dialog,'section');
    const footer=append(dialog,'footer');
    dialog.onclose=()=>dialog.remove();
    return {dialog,head,body,footer};
  }

  // A fresh login with several memberships has no selected company. Offer
  // only an existing membership. A URL alone must never switch a company.
  async function chooseCompany(payload) {
    if (payload.selectedCompanyId || payload.supportSession) return '';
    const request=target(new URL(location.href));
    const company=request && payload.companies?.find(item=>item.id===request.companyId && item.status==='active');
    if (!company) return '';
    const {dialog,body,footer}=card(t('Bedrijf openen','Open company','Firma öffnen'));
    append(body,'p',t('Open de planning van','Open the schedule for','Planung öffnen für'));
    append(body,'strong',company.name);
    button(footer,t('Annuleren','Cancel','Abbrechen'),()=>dialog.close());
    button(footer,t('Openen','Open','Öffnen'),()=>dialog.close('select')).className='qr-primary';
    return new Promise(resolve=>{
      dialog.addEventListener('close',()=>resolve(dialog.returnValue==='select'?company.id:''),{once:true});
      dialog.showModal();
    });
  }

  function draw(canvas,matrix) {
    // Uniform, integer-sized modules, including the four-module quiet zone.
    const size = matrix.length + 8;
    const scale = Math.ceil(1024 / size);
    canvas.width = canvas.height = size * scale;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle = '#0b2138';
    matrix.forEach((row,y)=>row.forEach((black,x)=>{
      if (black) ctx.fillRect((x+4)*scale,(y+4)*scale,scale,scale);
    }));
  }

  let pending=false;
  async function open() {
    const id=currentId(),company=context();
    if (pending || !canShow(id) || document.querySelector('.cws-project-qr[open]')) return;
    const valid=()=>context()===company && id===currentId() && canShow(id);
    pending=true;
    try {
      const {encodeProjectUrl}=await import('/assets/project-qr/encoder-r15.js');
      if (!valid()) return;
      const link=address(id),matrix=encodeProjectUrl(link),item=project(id);
      const {dialog,head,body,footer}=card(t('QR-code voor project','Project QR code','Projekt-QR-Code'));
      dialog.id='cws-project-qr';
      const close=button(head,'×',()=>dialog.close());
      close.setAttribute('aria-label',t('Sluiten','Close','Schließen'));
      append(body,'strong',[item.nr,item.name || id].filter(Boolean).join(' · '));
      const canvas=append(body,'canvas');
      canvas.setAttribute('role','img');
      canvas.setAttribute('aria-label',label());
      draw(canvas,matrix);
      append(body,'p',t('Scan voor de actuele planning. Alleen mensen met toegang kunnen dit project na inloggen bekijken.',
        'Scan for the current schedule. Only people with access can view this project after signing in.',
        'Für den aktuellen Plan scannen. Nur berechtigte Personen können das Projekt nach der Anmeldung ansehen.'));
      const anchor=append(body,'a',t('Projectlink openen','Open project link','Projektlink öffnen'));
      anchor.href=link;
      anchor.target='_blank';
      anchor.rel='noopener noreferrer';
      button(footer,t('Link kopiëren','Copy link','Link kopieren'),async()=>{
        if (!valid()) return dialog.close();
        try {
          await navigator.clipboard.writeText(link);
          status.textContent=t('Link gekopieerd.','Link copied.','Link kopiert.');
        } catch {
          anchor.textContent=link;
          status.textContent=t('Kopieer de link hierboven.','Copy the link above.','Link oben kopieren.');
        }
      });
      button(footer,t('Afdrukken','Print','Drucken'),()=>{
        if (!valid()) return dialog.close();
        window.print();
      });
      button(footer,t('PNG opslaan','Save PNG','PNG speichern'),()=>{
        if (!valid()) return dialog.close();
        const download=document.createElement('a');
        download.download='CWS-QR-'+String(item.nr || id).replace(/[^a-zA-Z0-9_-]/g,'-').slice(0,80)+'.png';
        download.href=canvas.toDataURL('image/png');
        download.click();
      }).className='qr-primary';
      const status=append(body,'span');
      status.setAttribute('role','status');
      const watch=new MutationObserver(()=>{if(!valid())dialog.close();});
      watch.observe(document.body,{attributes:true,attributeFilter:['data-company-blocked']});
      dialog.addEventListener('close',()=>watch.disconnect(),{once:true});
      dialog.showModal();
    } catch {
      window.UI?.toast?.(t('QR-code maken mislukt. Probeer het opnieuw.','Could not create QR code. Try again.','QR-Code konnte nicht erstellt werden. Bitte erneut versuchen.'),'warn');
    } finally {pending=false;}
  }
  window.CWSProjectQR=Object.freeze({label,canShow,open,accepts,chooseCompany});
})();
