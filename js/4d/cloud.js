// Deliberately inert until the user picks a project operation. Keep geometry,
// CSV and settings out of ordinary Gantt state, local storage and URLs.
const MiB=1024*1024, CHUNK=MiB/2;
const STAGES=['production','coating','transport','assembly'];
const changed=()=>new Error('De bedrijfsomgeving of gebruiker is gewijzigd. Open de planning opnieuw.');
const corrupt=()=>new Error('De modelversie is onvolledig of beschadigd. Open de versie opnieuw.');
const headers={'Content-Type':'application/json'};

async function sha256(bytes) {
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
}
function project(pid) {
  const api=globalThis.parent?.CWSCompany;
  const {companyId,email}=api?.get?.() || {};
  if (!companyId || !email || !pid || typeof api.fetch!=='function')
    throw new Error('Open een opgeslagen project in de bedrijfsomgeving.');
  function check() {
    const current=api.get();
    if (api!==globalThis.parent?.CWSCompany || current?.companyId!==companyId || current.email!==email ||
        current.demoSession || current.supportSession || api.planningOnly?.() || globalThis.parent.document?.body?.dataset?.companyBlocked==='true')
      throw changed();
  }
  async function send(query={},options={},binary=false) {
    check();
    const url='/api/models-4d?'+new URLSearchParams({projectId:pid,...query});
    const response=await api.fetch(url,{...options,cache:'no-store',credentials:'same-origin',redirect:'error'});
    check();
    if (!response.ok) {
      const problem=await response.json().catch(()=>({}));
      throw Object.assign(new Error(problem.error || 'Modelopslag is niet beschikbaar.'),{code:problem.code,status:response.status});
    }
    if (response.headers.get('X-CWS-Company')!==companyId ||
        response.headers.get('X-CWS-User-Email')?.toLowerCase()!==email.toLowerCase()) throw changed();
    if (binary) {
      const bytes=await response.arrayBuffer();
      if (await sha256(bytes)!==response.headers.get('X-CWS-SHA256')) throw corrupt();
      check();
      return bytes;
    }
    const result=await response.json();
    if (!result?.ok) throw corrupt();
    check();
    return result;
  }
  return {check,send};
}
function pack(settings={}) {
  const {manual=[],stages={},bookmarks=[],rate=0,unit='piece'}=settings;
  if (!Array.isArray(bookmarks) || bookmarks.length>10)
    throw new Error('Bewaar maximaal 10 camerastandpunten per versie.');
  if (Object.keys(stages).some(key=>!STAGES.includes(key))) throw new Error('Onbekende processtap.');
  const links=Object.fromEntries(STAGES.map(key=>[key,[...(stages[key] || [])]]));
  const blob=new Blob([JSON.stringify({manual:[...manual],stages:links,bookmarks,rate,unit})]);
  if (blob.size>4*MiB) throw new Error('De koppelingen en instellingen zijn samen groter dan 4 MiB. Er is niets opgeslagen.');
  return blob;
}
function unpack(bytes) {
  const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  return {manual:new Map(data.manual),rate:data.rate,unit:data.unit,bookmarks:data.bookmarks || [],
    stages:Object.fromEntries(STAGES.map(key=>[key,new Map(data.stages?.[key])]))};
}
function limits({name,size,csvName,csvSize,settingsSize}) {
  const max=/\.(ifc|rvt)$/i.test(name)?100:/\.(stp|step)$/i.test(name)?60:/\.cws4d\.json$/i.test(name)?64:0;
  if (!max || (csvName && (!/\.csv$/i.test(csvName) || /\.json$/i.test(name))))
    throw new Error('Kies IFC, RVT, STEP of .cws4d.json. Bij JSON is geen aparte CSV mogelijk.');
  if (![size,csvSize,settingsSize].every(Number.isSafeInteger) || size<=0 || csvSize<0 || settingsSize<=0 ||
      Boolean(csvName)!==Boolean(csvSize) || size>max*MiB || csvSize>12*MiB || settingsSize>4*MiB)
    throw new Error(`Kies een geldig bestand van maximaal ${max} MiB, een stuklijst van maximaal 12 MiB en maximaal 4 MiB aan instellingen.`);
}

// Fixed-size slices cap network concurrency and peak memory. A failed transfer
// waits for active requests to drain before a pending reservation is cancelled.
async function transfer(info,progress,visit) {
  const queue=[];
  let done=0, failure;
  const total=info.size+info.csvSize+info.settingsSize;
  for (const [part,size] of [['settings',info.settingsSize],['file',info.size],['csv',info.csvSize]]) {
    for (let offset=0;offset<size;offset+=CHUNK) queue.push({part,n:offset/CHUNK,offset,length:Math.min(CHUNK,size-offset)});
  }
  let index=0;
  async function worker() {
    while (!failure && index<queue.length) {
      const job=queue[index++];
      try {
        await visit(job);
        done+=job.length;
        progress?.(0.98*done/total);
      } catch (error) { failure=error; }
    }
  }
  await Promise.all([worker(),worker(),worker()]);
  if (failure) throw failure;
}

export async function listModels(pid) {
  return (await project(pid).send()).models;
}
export async function saveModel(pid,file,csv,settings,progress) {
  const {send}=project(pid);
  const parts={file,csv,settings:pack(settings)};
  const info={name:file?.name,size:file?.size,csvName:csv?.name || '',csvSize:csv?.size || 0,settingsSize:parts.settings.size};
  limits(info);
  progress?.(0);
  const {id}=await send({action:'start'},{method:'POST',headers,body:JSON.stringify(info)});
  try {
    await transfer(info,progress,async ({part,n,offset,length})=>{
      const body=await parts[part].slice(offset,offset+length).arrayBuffer();
      await send({id,part,n},{method:'PUT',body,headers:{'Content-Type':'application/octet-stream','X-CWS-SHA256':await sha256(body)}});
    });
    const result=await send({action:'commit',id},{method:'POST'});
    progress?.(1);
    return result.model;
  } catch (error) {
    // Never delete a committed version if only the response was lost.
    await send({action:'abort',id},{method:'DELETE'}).catch(()=>{});
    throw error;
  }
}
export async function loadModel(pid,id,progress) {
  const {send,check}=project(pid);
  progress?.(0);
  const {model}=await send({id});
  if (!model || model.id!==id) throw corrupt();
  limits(model);
  const parts={file:[],csv:[],settings:new Uint8Array(model.settingsSize)};
  await transfer(model,progress,async ({part,n,offset,length})=>{
    const bytes=await send({id,part,n},{},true);
    if (bytes.byteLength!==length) throw corrupt();
    if (part==='settings') parts.settings.set(new Uint8Array(bytes),offset);
    else parts[part][n]=bytes;
  });
  const result={
    file:new File(parts.file,model.name,{type:'application/octet-stream'}),
    csv:model.csvSize ? new File(parts.csv,model.csvName,{type:'text/csv'}) : null,
    settings:unpack(parts.settings),
  };
  check();
  progress?.(1);
  return result;
}
export async function deleteModel(pid,id) {
  await project(pid).send({id},{method:'DELETE'});
}
