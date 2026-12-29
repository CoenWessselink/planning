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
    const user=W.CWS.getCurrentUser?.();
    if(context.supportSession||context.company?.accessScope==='projects'||context.company?.supportReadOnly||
      user?.accessScope==='projects'||user?.supportReadOnly||user?.active===false||user?.active===0||
      document.body.dataset.companyBlocked==='true'||(user?.email&&user.email.toLowerCase()!==email)||
      (!['admin','planner'].includes(user?.role)&&!W.CWS.hasPermission?.('edit_projects')&&!W.CWS.hasPermission?.('edit_planning'))){finish();return;}
    if(intent.fromSettings && (user?.role!=='admin'||context.company?.role!=='admin'||
      context.company.status!=='active'||!W.CWSCompany.moduleAllowed?.('gantt'))){finish();return;}
    // Consume before opening. Cancel, Later and reload cannot create another
    // company, add demo data or repeatedly reopen the assistant.
    try{sessionStorage.removeItem(key);}catch{finish();return;}
    finish();await W.CWSSmartImport.open();
    // Reuse Cancel on the source step so all footer controls fit on a phone.
    const dialog=document.querySelector('.cws-smart-import:not(.si-image-dialog)');
    const later=dialog?.querySelector('footer [data-si-close]'),steps=dialog?.querySelector('ol');
    if(!later||!steps)return;
    const cancel=later.textContent;
    function updateLabel(){
      const first=steps.firstElementChild?.getAttribute('aria-current')==='step';
      later.toggleAttribute('data-import-start-later',first);
      later.textContent=first?L.t('Later importeren'):cancel;
    }
    updateLabel();
    const stepObserver=new MutationObserver(updateLabel);
    stepObserver.observe(steps,{childList:true});
    dialog.addEventListener('close',()=>stepObserver.disconnect(),{once:true});
  }
  function finish(){finished=true;observer.disconnect();W.removeEventListener('cws:bootphase',check);}
  W.addEventListener('cws:bootphase',check);
  observer.observe(document.documentElement,{subtree:true,attributes:true,attributeFilter:['data-cws-ready']});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',check,{once:true});else check();
})();
