import {assertSameOrigin,errorResponse,httpError,json,optionsResponse,prepareAudit} from './_shared.js';
import {requirePlatformContext} from './_tenancy.js';
import {readJsonBody} from './_validation.js';
import {sha256Hex} from './_state_storage.js';
import {providerReport,providerView,latestProviderObservation} from './_provider_observations.js';
export async function onRequestGet(context){try{const {db}=await requirePlatformContext(context);return json({ok:true,observation:await latestProviderObservation(db)});}catch(e){return errorResponse(e);}}
export async function onRequestPost(context){try{
 assertSameOrigin(context.request,context.env||{});const {db,identity}=await requirePlatformContext(context),r=providerReport(await readJsonBody(context.request,12000)),hash=await sha256Hex(JSON.stringify(r));
 const previous=await db.prepare('SELECT * FROM cws_provider_observations WHERE id=?').bind(r.id).first();
 function same(row){return row?.request_fingerprint===hash&&row?.actor_email===identity.email;}
 if(previous){if(!same(previous))throw httpError('Deze controle-ID bevat al andere providergegevens.',409,'PROVIDER_OBSERVATION_CONFLICT');return json({ok:true,observation:providerView(previous),resumed:true});}
 try{await db.batch([db.prepare('INSERT INTO cws_provider_observations(id,checked_at,actor_email,source_kind,report_name,report_sha256,services_json,reason,request_fingerprint) VALUES(?,?,?,?,?,?,?,?,?)').bind(r.id,r.checkedAt,identity.email,r.sourceKind,r.reportName,r.reportSha256,JSON.stringify(r.services),r.reason,hash),prepareAudit(db,identity.email,'provider_observation_recorded',{sourceKind:r.sourceKind,reportSha256:r.reportSha256,services:r.services.map(s=>s.service)},'provider_observation',r.id)]);}catch(e){const raced=await db.prepare('SELECT * FROM cws_provider_observations WHERE id=?').bind(r.id).first();if(same(raced))return json({ok:true,observation:providerView(raced),resumed:true});throw e;}
 return json({ok:true,observation:providerView(await db.prepare('SELECT * FROM cws_provider_observations WHERE id=?').bind(r.id).first())},201);
 }catch(e){return errorResponse(e);}}
export function onRequestOptions(){return optionsResponse('GET,POST,OPTIONS');}
export function onRequest(){return json({ok:false},405,{Allow:'GET,POST,OPTIONS'});}
