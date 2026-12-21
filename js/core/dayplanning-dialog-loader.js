/* Keep planning commands ready; download editors only after a deliberate action. */
(() => {
  'use strict';
  const W=window, commands=W.CWS_DayPlanningCommands;
  if(!commands||W.CWS_DayPlanningDialogs)return;
  const L=W.CWSLocale||{t:value=>value};
  const failure='Dit venster kon niet worden geladen. Probeer het opnieuw.';
  L.register?.({
    'Venster laden…':{en:'Loading window…',de:'Fenster wird geladen…'},
    [failure]:{en:'This window could not be loaded. Please try again.',de:'Dieses Fenster konnte nicht geladen werden. Bitte erneut versuchen.'}
  });
  const base=document.currentScript?.src||new URL('/js/core/dayplanning-dialog-loader.js?v=20261221-mobile',location.origin).href;
  const assets=['planning-settings-dialog.js?v=20261220-r11-dialogs','activity-details-r02.js?v=20261220-r11-dialogs','dayplanning_dialogs.js?v=20261221-mobile'];
  const loaded=new Map();
  let loading=null,sequence=0;
  function load(asset){
    if(loaded.has(asset))return loaded.get(asset);
    const url=new URL(asset,base);
    if(url.origin!==location.origin)throw Error('Invalid editor origin');
    const pending=new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.async=false;script.src=url.href;
      script.onload=()=>resolve();
      script.onerror=()=>{script.remove();loaded.delete(asset);reject(Error('Editor unavailable'));};
      document.head.appendChild(script);
    });
    loaded.set(asset,pending);return pending;
  }
  function ready(){
    if(W.CWS_DayPlanningDialogs!==proxy)return Promise.resolve(W.CWS_DayPlanningDialogs);
    if(!loading)loading=(async()=>{
      await Promise.all(assets.slice(0,-1).map(load));
      await load(assets.at(-1));
      if(W.CWS_DayPlanningDialogs===proxy){loaded.delete(assets.at(-1));throw Error('Missing editor entry point');}
      return W.CWS_DayPlanningDialogs;
    })().finally(()=>{loading=null;});
    return loading;
  }
  const owner=()=>W.CWSCompany||W.parent?.CWSCompany;
  const identity=()=>{const context=owner()?.get?.();return JSON.stringify([context?.companyId,context?.email,context?.supportSession?.id||null]);};
  async function launch(method,args){
    const request=++sequence,company=identity(),frame=W.frameElement;
    W.UI?.toast?.(L.t('Venster laden…'));
    try{
      const api=await ready();
      // The most recent deliberate action owns the first opening. Do not let
      // an old frame or company finish a deferred action in its replacement.
      if(request!==sequence||identity()!==company||frame&&frame.contentWindow!==W)return;
      return api[method](...args);
    }catch(error){
      if(request===sequence&&identity()===company&&(!frame||frame.contentWindow===W))W.UI?.toast?.(L.t(failure));
    }
  }
  const methods=['openDayWindow','openTransfer','openStaffRequests','openAssignment','openDetails','openTeam','openEmployee','openResource','openResourceManager','openAvailability','openColumns','openMoveScenario','openSeries','openBatch','openSplit','openRemaining','openShare','print'];
  const proxy={
    canRequestStaff:commands.canRequestStaff,canManageEmployees:commands.canManageEmployees,
    canManageResources:commands.canManage,canSimulateMove:commands.canSimulateMove,
    canShare:commands.canShare,copyWork:commands.copyWork,saveItems:commands.saveItems,
    ...Object.fromEntries(methods.map(method=>[method,(...args)=>launch(method,args)]))
  };
  W.addEventListener('pagehide',()=>{sequence++;});
  W.CWS_DayPlanningDialogs=proxy;
})();
