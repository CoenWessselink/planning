import {assertSameOrigin,errorResponse,httpError,json,optionsResponse} from './_shared.js';
import {cleanString,readJsonBody} from './_validation.js';
import {requirePlatformContext} from './_tenancy.js';

import {readProductStatuses,validateNewRemoteLinks} from './_platform_product_status.js';

const nativeId = value => cleanString(value,{field:'Productomgeving',allowEmpty:false,max:120,pattern:/^[a-zA-Z0-9_-]+$/});
const stale = () => httpError('Dit klantdossier is intussen gewijzigd.',409,'CUSTOMER_VERSION_CONFLICT');
function view(row){
  return {id:row.customer_id||row.id,name:row.name,version:row.version,
    products:{planning:row.planning_id,material:row.material_id,weld:row.weld_id},
    updatedAt:row.updated_at,updatedBy:row.actor,reason:row.reason};
}
export async function onRequestGet(context){
  try{
    const {db}=await requirePlatformContext(context);
    const q=new URL(context.request.url).searchParams;
    if(q.has('id')){
      const id=nativeId(q.get('id'));
      const customer=await db.prepare('SELECT * FROM cws_platform_customers WHERE id=?').bind(id).first();
      if(!customer)throw httpError('Klant niet gevonden.',404,'CUSTOMER_NOT_FOUND');
      const extra=q.get('include')==='productStatus'
        ? {productStatus:await readProductStatuses(db,context.env,customer,{invoices:q.get('invoices')==='1'})} : {};
      if(q.get('overview')==='1'){
        const {id,name,products,version}=view(customer);
        return json({ok:true,customer:{id,name,products,version},...extra});
      }
      const before=Number(q.get('beforeVersion')||customer.version+1);
      if(!Number.isSafeInteger(before)||before<1)throw httpError('Ongeldige versie.',400,'VERSION_INVALID');
      const history=await db.prepare('SELECT * FROM cws_platform_customer_history WHERE customer_id=? AND version<? ORDER BY version DESC LIMIT 100')
        .bind(id,before).all();
      return json({ok:true,customer:view(customer),history:history.results.map(view),...extra});
    }
    const search=cleanString(q.get('q'),{field:'Zoeken',max:160}).toLowerCase();
    const rows=await db.prepare(`SELECT * FROM cws_platform_customers WHERE id>? AND
      (instr(lower(name),?)>0 OR ? IN(planning_id,material_id,weld_id))
      ORDER BY id LIMIT 101`).bind(q.has('after')?nativeId(q.get('after')):'',search,q.get('q')||'').all();
    const page=rows.results.slice(0,100);
    return json({ok:true,customers:page.map(view),next:rows.results.length>100?page.at(-1).id:null});
  }catch(error){return errorResponse(error);}
}

export async function onRequestPost(context){
  try{
    assertSameOrigin(context.request,context.env);
    const {db,identity}=await requirePlatformContext(context);
    const input=await readJsonBody(context.request,8192);
    const id=nativeId(input.id), version=input.version;
    if(!Number.isSafeInteger(version)||version<0)throw httpError('Ongeldige basisversie.',400,'VERSION_INVALID');
    const name=cleanString(input.name,{field:'Bedrijfsnaam',max:160,allowEmpty:false});
    const reason=cleanString(input.reason,{field:'Reden',max:500,allowEmpty:false});
    const products=input.products;
    if(!products||typeof products!=='object'||Array.isArray(products)||
       Object.keys(products).length!==3||!['planning','material','weld'].every(key=>Object.hasOwn(products,key)))
      throw httpError('Geef de drie productkoppelingen expliciet op.',400,'PRODUCT_MAPPING_INVALID');
    const links=['planning','material','weld'].map(key=>products[key]===null?null:nativeId(products[key]));
    if(links[0]&&!await db.prepare('SELECT 1 FROM cws_companies WHERE id=?').bind(links[0]).first())
      throw httpError('Planningomgeving niet gevonden.',409,'PLANNING_COMPANY_UNKNOWN');
    const existing = version > 0
      ? await db.prepare('SELECT version,material_id,weld_id FROM cws_platform_customers WHERE id=?').bind(id).first() : null;
    if (version > 0 && existing?.version !== version) throw stale();
    await validateNewRemoteLinks(context.env,{material:links[1],weld:links[2]},existing);
    const args=[name,...links,new Date().toISOString(),identity.email,reason];
    let row;
    if(version===0){
      row=await db.prepare(`INSERT INTO cws_platform_customers(id,version,name,planning_id,material_id,weld_id,updated_at,actor,reason)
        VALUES(?,1,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING RETURNING *`).bind(id,...args).first();
    }else{
      row=await db.prepare(`UPDATE cws_platform_customers SET version=version+1,name=?,planning_id=?,material_id=?,
        weld_id=?,updated_at=?,actor=?,reason=? WHERE id=? AND version=? RETURNING *`).bind(...args,id,version).first();
    }
    if(!row)throw stale();
    return json({ok:true,customer:view(row)},version===0?201:200);
  }catch(error){
    if(/UNIQUE constraint failed: cws_platform_customers\.(planning_id|material_id|weld_id)/.test(String(error?.message)))
      return errorResponse(httpError('Deze productomgeving hoort al bij een ander klantdossier.',409,'PRODUCT_ALREADY_LINKED'));
    return errorResponse(error);
  }
}
export function onRequestOptions(context){return optionsResponse('GET,POST,OPTIONS',context.request);}
export function onRequest(){return json({ok:false},405,{Allow:'GET,POST,OPTIONS'});}
