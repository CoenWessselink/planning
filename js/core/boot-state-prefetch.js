/* One private, short-lived read ahead. Identity adoption still happens at normal boot. */
(() => {
  'use strict';
  const W=window,company=W.CWSCompany;
  if(!company||W.CWSDemo||W.CWS?.recovery?.isLocalTestMode?.())return;
  const owner=()=>{
    const c=company.get?.();
    return c?JSON.stringify([c.companyId,String(c.email||'').toLowerCase(),c.supportSession?.id||null]):'';
  };
  const normalized=value=>Array.isArray(value)?value.map(String).sort():[];
  const canonical=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(key=>[key,v[key]])):v);
  const authority=user=>canonical({email:String(user?.email||'').toLowerCase(),role:user?.role,scope:user?.accessScope||'company',departments:normalized(user?.departmentIds),grants:(user?.projectGrants||[]).map(canonical).sort(),active:user?.active!==false&&user?.active!==0,support:user?.supportSession?.id||user?.supportSessionId||null});
  const eligible=user=>user?.email&&user.active!==false&&user.active!==0&&!user.supportReadOnly&&!user.supportSession&&!user.supportSessionId&&['admin','planner'].includes(user.role)&&(user.accessScope||'company')==='company'&&!normalized(user.departmentIds).length;
  let pending=null,consumed=false,invalidated=false,createdAt=0,pinned='';
  const controllers=new Set();
  const cancel=()=>{invalidated=true;for(const controller of controllers)controller.abort();};
  async function read(url,headers){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
    controllers.add(controller);
    try{
      const response=await company.fetch(url,{headers,credentials:'same-origin',cache:'no-store',signal:controller.signal});
      const body=await response.arrayBuffer();
      return new Response([204,205,304].includes(response.status)?null:body,{status:response.status,statusText:response.statusText,headers:response.headers});
    }finally{clearTimeout(timer);controllers.delete(controller);}
  }
  async function begin(){
    await company.initialize();
    if(invalidated||W.CWS?.recovery?.isLocalTestMode?.())return null;
    const context=company.get?.();
    if(context?.supportSession||!context?.companyId||!eligible({email:context.email,role:context.company?.role,accessScope:context.company?.accessScope}))return null;
    pinned=owner();createdAt=Date.now();
    // Keep this pair sequential. A fresh identity request at ordinary startup
    // must still match before the buffered state can ever be adopted.
    const response=await read('/api/identity',{Accept:'application/json'});
    const identity=await response.json();
    if(invalidated||!response.ok||!identity?.ok||!eligible(identity)||owner()!==pinned)return null;
    const boardHeaders=await W.CWS?.boardReadHeaders?.(identity);
    if(invalidated||owner()!==pinned)return null;
    const state=await read('/api/state?payload=raw-state',{
      ...boardHeaders,
      Accept:'application/json','X-CWS-State-Response':'raw-state',
      ...(typeof DecompressionStream==='function'?{'X-CWS-State-Stream':'gzip'}:{})
    });
    return state.ok&&owner()===pinned?{identity,state}:null;
  }
  async function takeState(currentIdentity){
    if(consumed||!pending)return null;
    consumed=true;
    const request=pending;pending=null;
    if(!eligible(currentIdentity)){cancel();return null;}
    const remaining=15000-(Date.now()-createdAt);
    if(remaining<=0){cancel();return null;}
    // Give the already downloading body at most one second to finish so a
    // large throttled response is not downloaded twice. The remaining TTL
    // still caps this wait; on expiry, abort and use the ordinary request.
    let timer;
    const cached=await Promise.race([request,new Promise(resolve=>{timer=setTimeout(()=>resolve(null),Math.min(1000,remaining));})]);
    clearTimeout(timer);
    if(!cached)cancel();
    if(!cached||owner()!==pinned||Date.now()-createdAt>15000||authority(cached.identity)!==authority(currentIdentity))return null;
    const h=cached.state.headers;
    let departments;try{departments=JSON.parse(h.get('X-CWS-User-Departments')||'[]');}catch{return null;}
    if(String(h.get('X-CWS-User-Email')||'').toLowerCase()!==String(currentIdentity.email).toLowerCase()||
      h.get('X-CWS-User-Role')!==currentIdentity.role||h.get('X-CWS-Access-Scope')!=='company'||
      JSON.stringify(normalized(departments))!==JSON.stringify(normalized(currentIdentity.departmentIds)))return null;
    return cached.state;
  }
  W.CWSBootReadCache=Object.freeze({takeState});
  pending=begin().catch(()=>null);
  W.addEventListener('pagehide',()=>{consumed=true;pending=null;cancel();});
})();
