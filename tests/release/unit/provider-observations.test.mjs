import test from 'node:test';
import assert from 'node:assert/strict';
import {providerReport,providerView} from '../../../functions/api/_provider_observations.js';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const report=(patch={})=>({id:'12345678-1234-1234-1234-123456789abc',checkedAt:'2026-12-17T10:00:00Z',sourceKind:'provider-invoice',reportName:'invoice.pdf',reportSha256:'a'.repeat(64),reason:'Actual invoice period reviewed.',confirmed:true,services:[{service:'Workers',resource:'provider-account',metrics:{},cost:{minorUnits:500,currency:'USD',periodStart:'2026-12-11T00:00:00Z',periodEnd:'2027-01-11T00:00:00Z',scope:'account'}}],...patch});
const invalid=value=>assert.throws(()=>providerReport(value),error=>error.code==='PROVIDER_OBSERVATION_INVALID');
test('confirmed invoice retains its prepaid period and permits a future service start',()=>{
 const value=providerReport(report());assert.equal(value.services[0].cost.periodEnd,'2027-01-11T00:00:00.000Z');assert.equal(value.services[0].cost.minorUnits,500);
 const advance=report();advance.services[0].cost.periodStart='2027-01-01T00:00:00Z';advance.services[0].cost.periodEnd='2027-02-01T00:00:00Z';assert.equal(providerReport(advance).services[0].cost.periodStart,'2027-01-01T00:00:00.000Z');
});
test('future cost periods require invoice evidence, confirmation, valid dates and bounded duration',()=>{
 invalid(report({sourceKind:'provider-api'}));invalid(report({confirmed:false}));invalid(report({checkedAt:'2999-01-01T00:00:00Z'}));
 for(const patch of [{periodStart:'2027-02-30T00:00:00Z'},{periodStart:'2027-01-11T00:00:00Z'},{periodStart:'2027-02-01T00:00:00Z'},{periodStart:'2026-01-01T00:00:00Z',periodEnd:'2027-01-03T00:00:00Z'},{periodStart:'2027-12-17T00:00:00Z',periodEnd:'2028-01-01T00:00:00Z'},{periodEnd:'2027-01-11'}]){const value=report();Object.assign(value.services[0].cost,patch);invalid(value);}
});
test('invoice source does not allow future usage measurement or infer missing costs',()=>{
 const usage=report();usage.services[0].metrics={requests:1};usage.services[0].measurementPeriod={start:'2026-12-01T00:00:00Z',end:'2027-01-01T00:00:00Z'};invalid(usage);
 const unknown=report();unknown.services[0].metrics={storageBytes:100};unknown.services[0].cost=null;assert.equal(providerReport(unknown).services[0].cost,null);
});

const datedInvoice=()=>{const value=report();Object.assign(value.services[0].cost,{periodStart:'2026-12-11',periodEnd:'2027-01-10',periodPrecision:'date'});return value;};
test('invoice dates preserve both inclusive source endpoints including a one-day period',()=>{
 const cost=providerReport(datedInvoice()).services[0].cost;assert.equal(cost.periodStart,'2026-12-11');assert.equal(cost.periodEnd,'2027-01-10');assert.equal(cost.periodPrecision,'date');assert.equal(cost.minorUnits,500);
 const single=datedInvoice();single.services[0].cost.periodEnd='2026-12-11';assert.equal(providerReport(single).services[0].cost.periodStart,providerReport(single).services[0].cost.periodEnd);
});
test('date precision is invoice-only, calendar-valid, inclusive-bounded and never repairs timestamps',()=>{
 invalid({...datedInvoice(),sourceKind:'provider-api'});
 for(const patch of [{periodStart:'2026-12-11T00:00:00Z'},{periodEnd:'2027-02-29'},{periodStart:'2027-02-01'},{periodPrecision:'month'},{periodStart:'2024-01-01',periodEnd:'2025-01-01'},{periodStart:'2027-12-17',periodEnd:'2028-01-01'}]){const value=datedInvoice();Object.assign(value.services[0].cost,patch);invalid(value);}
 const leap=datedInvoice();Object.assign(leap.services[0].cost,{periodStart:'2024-01-01',periodEnd:'2024-12-31'});assert.equal(providerReport(leap).services[0].cost.periodEnd,'2024-12-31');
});
test('historical JSON retains precision and translated date-only rendering does not invent instants',()=>{
 const old=providerReport(report()).services[0].cost;assert.equal(Object.hasOwn(old,'periodPrecision'),false);assert.equal(old.periodEnd,'2027-01-11T00:00:00.000Z');
 const normalized=providerReport(datedInvoice()),view=providerView({id:normalized.id,services_json:JSON.stringify(normalized.services)});assert.deepEqual(view.services,normalized.services);
 const script=readFileSync(new URL('../../../js/portal/provider-observations.js',import.meta.url),'utf8');
 for(const [language,inclusive]of [['nl','Inclusieve providerdatums; geen exact tijdstip'],['en','Inclusive provider dates; no exact time'],['de','Inklusive Providerdaten; keine genaue Uhrzeit']]){const sandbox={window:{CWSLocale:{get:()=>language}}};runInNewContext(script,sandbox);const html=sandbox.window.CWSProviderObservations.render({esc:String,button:()=>'',panel:(_a,_b,html)=>html},{observation:{...view,checkedAt:'2026-12-17T10:00:00Z'}});assert.ok(html.includes(inclusive));assert.ok(!html.includes('00:00:00'));assert.ok(!html.includes('11 January'));}
});
