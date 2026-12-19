/* One explicit onboarding handoff after verified company selection and app boot. */
(() => {
  'use strict';
  const W=window,L=W.CWSLocale||{t:value=>value};
  L.register?.({'Later importeren':{en:'Import later',de:'Später importieren'}});
  let finished=false;
  const observer=new MutationObserver(check);
  async function check(){
    if(finished||document.body?.dataset.cwsReady!=='true'||!W.CWS?.isStateReady?.())return;
    const context=W.CWSCompany?.get?.();if(!context?.companyId||!context.email)return;
    if(!W.CWSSmartImport?.open)return;
    const email=context.email.toLowerCase(),key='cws.smart-import.start.r01:'+encodeURIComponent(email)+':'+encodeURIComponent(context.companyId);
    let intent;try{intent=JSON.parse(sessionStorage.getItem(key)||'null');}catch{}
    if(!intent||intent.version!==1||intent.companyId!==context.companyId||intent.email!==email){finish();return;}
    if(context.supportSession||context.company?.accessScope==='projects'||!['admin','planner'].includes(W.CWS.getCurrentUser?.()?.role)&&!W.CWS.hasPermission?.('edit_projects')&&!W.CWS.hasPermission?.('edit_planning')){finish();return;}
    // Consume before opening. Cancel, Later and reload cannot create another
    // company, add demo data or repeatedly reopen the assistant.
    try{sessionStorage.removeItem(key);}catch{finish();return;}
    finish();await W.CWSSmartImport.open();
    const dialog=document.querySelector('.cws-smart-import:not(.si-image-dialog)'),footer=dialog?.querySelector('footer');
    if(footer){const later=document.createElement('button');later.type='button';later.dataset.importStartLater='';later.textContent=L.t('Later importeren');later.onclick=()=>dialog.querySelector('[data-si-close]')?.click();footer.prepend(later);}
  }
  function finish(){finished=true;observer.disconnect();W.removeEventListener('cws:bootphase',check);}
  W.addEventListener('cws:bootphase',check);
  observer.observe(document.documentElement,{subtree:true,attributes:true,attributeFilter:['data-cws-ready']});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',check,{once:true});else check();
})();
