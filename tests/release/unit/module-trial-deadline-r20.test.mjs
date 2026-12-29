import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../../../js/core/company_context.js',import.meta.url),'utf8');

test('An open tab rechecks only at module expiry, preserves drafts and respects paid upgrades',async()=>{
  for(const mode of ['expired','pending','paid','extended']){
    const user={email:'planner@example.test'},id='test',until=new Date(Date.now()-100).toISOString();
    const base={id,status:'active',planKey:'gantt-month',moduleIds:['gantt','planbord','instellingen'],moduleTrialUntil:{planbord:until}};
    const updated={...base,moduleTrialUntil:null,moduleIds:['gantt','instellingen']};
    if(mode==='paid')Object.assign(updated,{planKey:'gantt-planboard-month',moduleIds:base.moduleIds});
    if(mode==='extended')Object.assign(updated,{moduleIds:base.moduleIds,moduleTrialUntil:{planbord:new Date(Date.now()+300000).toISOString()}});
    let callback,replacement,queries=0,backupAllowed=false;
    const element=()=>({dataset:{},children:[],append(){},style:{},focus(){},querySelector:element,setAttribute(){},addEventListener(){}});
    const frame=element(),document={body:element(),getElementById:()=>frame,querySelector:()=>null,querySelectorAll:()=>[],
      createElement:element,addEventListener(){},removeEventListener(){}};
    const location={href:'https://planning.example/app/',origin:'https://planning.example',replace:url=>{replacement=url;}};
    const window={addEventListener(){},removeEventListener(){},CWS:{hasPendingChanges:()=>mode==='pending'},
      CWSFormDrafts:{onBlocked:allow=>{backupAllowed=allow;},pending:()=>false},
      async fetch(url,opts){
        if(url==='/api/companies')return Response.json({user,companies:[base],selectedCompanyId:id});
        assert.equal(url,'/api/identity');assert.equal(opts.headers.get('X-CWS-Company'),id);queries++;
        return Response.json({ok:true,email:user.email,companyId:id,company:updated});
      }};
    runInNewContext(source,{window,document,location,URL,Headers,Response,AbortSignal,setTimeout:fn=>{callback=fn;},clearTimeout:()=>{callback=null;}});
    await window.CWSCompany.initialize();
    assert.equal(queries,0);
    await callback();
    assert.equal(queries,1);
    assert.equal(!!callback,mode==='extended');
    assert.equal(window.CWSCompany.moduleAllowed('capaciteit-dagplanning'),['paid','extended'].includes(mode));
    assert.equal(replacement,mode==='expired'?'/app/?app=gantt&expectedCompany=test':undefined);
    assert.equal(backupAllowed,mode==='pending');
    assert.equal(!!frame.hidden,mode==='pending');
  }
});
