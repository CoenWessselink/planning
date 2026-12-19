import {httpError} from './_shared.js';
const invalid=()=>httpError('Gebruik een gecontroleerd provider-overzicht met uitsluitend de gevraagde meetgegevens.',400,'PROVIDER_OBSERVATION_INVALID');
function keys(value,allowed){if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!allowed.includes(k)))throw invalid();}
function text(v,max,pattern){if(typeof v!=='string'||!v.trim()||v.length>max||/[\u0000-\u001f]/.test(v)||pattern&&!pattern.test(v))throw invalid();return v.trim();}
const MAX_COST_PERIOD_MS=366*86400000;
function timestamp(v,{allowFuture=false}={}){const value=text(v,30,/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/),time=Date.parse(value);if(!Number.isFinite(time)||!allowFuture&&time>Date.now()||new Date(time).toISOString().slice(0,19)!==value.slice(0,19))throw invalid();return new Date(time).toISOString();}
function invoiceDate(v){const value=text(v,10,/^\d{4}-\d\d-\d\d$/),time=Date.parse(value+'T00:00:00Z');if(!Number.isFinite(time)||new Date(time).toISOString().slice(0,10)!==value)throw invalid();return value;}
export function providerReport(body){
 keys(body,['id','checkedAt','sourceKind','reportName','reportSha256','services','reason','confirmed']);if(body.confirmed!==true||!['provider-api','provider-invoice'].includes(body.sourceKind))throw invalid();
 const id=text(body.id,36,/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i),checkedAt=timestamp(body.checkedAt),reportName=text(body.reportName,120,/^[a-zA-Z0-9][a-zA-Z0-9_. -]*\.(?:json|pdf)$/),reportSha256=text(body.reportSha256,64,/^[a-f0-9]{64}$/i).toLowerCase(),reason=text(body.reason,500);
 if(!Array.isArray(body.services)||!body.services.length||body.services.length>12)throw invalid();
 const seen=new Set(),services=body.services.map(s=>{
  keys(s,['service','resource','metrics','measurementPeriod','cost']);if(!['D1','Workers','Pages','R2','Access','Email'].includes(s.service))throw invalid();
  const resource=text(s.resource,100),key=s.service+':'+resource;if(seen.has(key))throw invalid();seen.add(key);
  keys(s.metrics||{},['storageBytes','rowsRead','rowsWritten','requests','cpuMilliseconds','builds','objectCount','activeUsers','storageLimitBytes','requestLimit','allowedScripts','scriptSizeLimitBytes']);const metrics={};
  for(const [name,value]of Object.entries(s.metrics||{})){if(!Number.isSafeInteger(value)||value<0)throw invalid();metrics[name]=value;}
  let measurementPeriod=null;if(s.measurementPeriod){keys(s.measurementPeriod,['start','end']);measurementPeriod={start:timestamp(s.measurementPeriod.start),end:timestamp(s.measurementPeriod.end)};if(measurementPeriod.start>=measurementPeriod.end||measurementPeriod.end>checkedAt)throw invalid();}if(['rowsRead','rowsWritten','requests','cpuMilliseconds','builds','activeUsers'].some(k=>metrics[k]!==undefined)&&!measurementPeriod)throw invalid();
  let cost=null;
  if(s.cost!==undefined&&s.cost!==null){
   keys(s.cost,['minorUnits','currency','periodStart','periodEnd','scope','periodPrecision']);
   if(!Number.isSafeInteger(s.cost.minorUnits)||s.cost.minorUnits<0||!['EUR','USD','GBP'].includes(s.cost.currency)||!['account','resource'].includes(s.cost.scope))throw invalid();
   const invoice=body.sourceKind==='provider-invoice',dateOnly=s.cost.periodPrecision==='date';
   if(s.cost.periodPrecision!==undefined&&(!dateOnly||!invoice))throw invalid();
   const periodStart=dateOnly?invoiceDate(s.cost.periodStart):timestamp(s.cost.periodStart,{allowFuture:invoice}),periodEnd=dateOnly?invoiceDate(s.cost.periodEnd):timestamp(s.cost.periodEnd,{allowFuture:invoice});
   // Inclusive provider dates do not imply exact instants. Legacy timestamp
   // periods keep their original positive-duration semantics and JSON shape.
   const elapsed=Date.parse(periodEnd)-Date.parse(periodStart),duration=elapsed+(dateOnly?86400000:0);
   if(duration<=0||duration>MAX_COST_PERIOD_MS||(invoice?Date.parse(periodEnd)>Date.parse(checkedAt)+MAX_COST_PERIOD_MS:periodEnd>checkedAt))throw invalid();
   cost={minorUnits:s.cost.minorUnits,currency:s.cost.currency,periodStart,periodEnd,scope:s.cost.scope,...(dateOnly?{periodPrecision:'date'}:{})};
  }
  if(!Object.keys(metrics).length&&!cost)throw invalid();return {service:s.service,resource,metrics,measurementPeriod,cost};
 });
 return {id,checkedAt,sourceKind:body.sourceKind,reportName,reportSha256,services,reason};
}
export function providerView(row){return row?{id:row.id,checkedAt:row.checked_at,recordedAt:row.recorded_at,actorEmail:row.actor_email,sourceKind:row.source_kind,reportName:row.report_name,reportSha256:row.report_sha256,services:JSON.parse(row.services_json),reason:row.reason,assurance:row.actor_email==='system:scheduled-monitor'?'automated-binding-measurement':row.actor_email==='system:release-verification'?'release-verified-provider-report':'operator-confirmed-provider-report',scope:'Selected provider resources; costs apply only to the explicitly stated account/resource and period.'}:null;}
export async function latestProviderObservation(db){
 const rows=await db.prepare("WITH manual AS (SELECT * FROM cws_provider_observations WHERE actor_email<>'system:scheduled-monitor' ORDER BY checked_at DESC,recorded_at DESC,id DESC LIMIT 100), automatic AS (SELECT * FROM cws_provider_observations WHERE actor_email='system:scheduled-monitor' ORDER BY checked_at DESC,recorded_at DESC,id DESC LIMIT 1) SELECT * FROM (SELECT * FROM manual UNION ALL SELECT * FROM automatic) ORDER BY checked_at DESC,recorded_at DESC,id DESC").all();if(!rows.results?.length)return null;
 const reports=rows.results.map(providerView),seen=new Set(),services=[];
 // The same service can have separate invoices, currency, scope and
 // measurement sources. Collapse repeated observations only within a series.
 for(const r of reports)for(const s of r.services){
  const c=s.cost,m=s.measurementPeriod;
  const key=JSON.stringify([s.service,s.resource,r.sourceKind,m?.start,m?.end,
   Object.keys(s.metrics).sort(),c?.periodStart,c?.periodEnd,c?.scope,c?.currency,
   c && r.sourceKind==='provider-invoice' ? r.reportSha256 : null]);
  if(seen.has(key))continue;
  seen.add(key);
  services.push({...s,checkedAt:r.checkedAt,actorEmail:r.actorEmail,sourceKind:r.sourceKind,reportName:r.reportName,reportSha256:r.reportSha256});
 }
 return {...reports[0],services,historyWindow:100};
}
