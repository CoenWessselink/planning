import test from 'node:test';
import assert from 'node:assert/strict';
import {createMigratedDb} from '../helpers/d1-sqlite.mjs';
import {makeContext,makeRequest} from '../helpers/context.mjs';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
import {readActiveState,writeStateCAS} from '../../../functions/api/_state_storage.js';
import {scopedDatabase} from '../../../functions/api/_tenancy.js';
import {onRequestGet as identity} from '../../../functions/api/identity.js';
import {onRequestPost as post,onRequestGet as get} from '../../../functions/api/chain-planning.js';
import {dispatchChainMail} from '../../../functions/api/_chain_mail.js';
import relay from '../../../workers/mail-relay/index.mjs';

const admin='admin@example.test',projectId='p';
const ok=r=>{assert.equal(r.ok,true,JSON.stringify(r));return r;};
const denied=r=>assert.ok(!r.ok&&[400,403,404,409,410].includes(r.status),JSON.stringify(r));
const recipient=name=>({email:name.toLowerCase()+'@example.test',displayName:name,externalCompany:name+' BV',lang:'nl'});
const day=start=>({start,end:start});
const accepted={taskId:'a',status:'accepted'};

async function setup(t,options={}){
  const db=createMigratedDb();t.after(()=>db.close());
  const sent=[];
  const env={CWS_APP_URL:'https://planning-cop.pages.dev',CWS_MAIL_PROVIDER:'cloudflare-worker',
    CWS_MAILER:{fetch:req=>relay.fetch(req,{EMAIL:{async send(m){sent.push(m);return {messageId:'fake-'+sent.length};}}})}};
  async function request(email,body,path=''){
    const req=makeRequest('http://127.0.0.1/api/chain-planning'+path,{email,method:body?'POST':'GET',body});
    const response=await (body?post:get)(makeContext(db,req,env));
    return {status:response.status,...await response.json()};
  }
  await identity(makeContext(db,makeRequest('http://127.0.0.1/api/identity'),env));
  const state=JSON.parse(DEFAULT_STATE_JSON);
  state.projects.order.push(projectId);
  state.projects.byId.p={id:projectId,name:'Hal Noord',client:'SECRET_CLIENT',status:'Ingepland'};
  state.ganttV2.byProject.p={
    rows:['Montage','Productie','Betonwerk','Afwerking'].map((name,n)=>({
      id:'abcd'[n],name,type:'task',level:0,notes:'PRIVATE_NOTE'
    })),
    sched:{a:day('2027-01-04'),b:day('2027-01-05'),c:day('2027-01-06'),d:day('2027-01-07')}
  };
  const read=()=>readActiveState(scopedDatabase(db,'internal'),{recover:false});
  const save=(state,baseVersion)=>writeStateCAS(db,{state,baseVersion,email:admin});
  await save(state,(await read()).version);
  const invite=async(name,extra={})=>ok(await request(admin,{action:'invite',projectId,...recipient(name),
    taskIds:['a','b'],contextTaskIds:['c'],message:'ALLEEN_VOOR_STAAL',permissions:{reshare:true},...extra})).invite;
  const root=await invite('Staal',options);
  const list=()=>request(admin,undefined,'?projectId=p');
  const view=(item,as=item.email)=>request(as,undefined,'?inviteId='+item.id);
  const inbox=email=>request(email,undefined,'?inbox=1');
  const act=(item,action,fields={},as=item.email)=>request(as,{action,inviteId:item.id,revision:item.revision,...fields});
  const manage=(item,action,fields={})=>act(item,action,{...fields,projectId},admin);
  const delegate=(parent,name,fields={},as)=>act(parent,'delegate',{...recipient(name),taskIds:['a'],permissions:{reshare:true},...fields},as);
  const withdraw=(parent,child,extra={})=>act(parent,'undelegate',{childId:child.id,childRevision:child.revision,...extra});
  async function share(parent,name,fields={}){
    const result=ok(await delegate(parent,name,fields));
    assert.equal(result.deliveryStatus,'sent');
    const email=recipient(name).email;
    const items=ok(await inbox(email)).invites;
    assert.equal(items.length,1);
    return ok(await view(items[0],email)).invite;
  }
  return {db,env,sent,read,save,root,invite,list,view,inbox,act,manage,delegate,share,withdraw,request};
}

test('three levels of subcontractors appear in one manager tree, guests see their own branch only',async t=>{
  const f=await setup(t),a=f.root;
  const b=await f.share(a,'Montagebedrijf'),c=await f.share(b,'Kraanbedrijf');
  const sibling=await f.share(a,'Coating',{taskIds:['b']});
  const other=await f.invite('Afbouw',{taskIds:['d']});
  const elsewhere=await f.delegate(b,'Afbouw');
  assert.equal(elsewhere.code,'CHAIN_FORBIDDEN');
  assert.equal(b.invitedBy,a.externalCompany);
  assert.equal(c.invitedBy,b.externalCompany);
  assert.deepEqual(c.tasks.map(task=>task.id),['a']);
  assert.deepEqual(c.contextTasks,[]);
  assert.doesNotMatch(JSON.stringify(c),/ALLEEN_VOOR_STAAL|Betonwerk|Productie|Afwerking|SECRET_CLIENT|PRIVATE_NOTE|admin@example/);
  assert.doesNotMatch(f.sent.find(m=>m.to===c.email).html,/ALLEEN_VOOR_STAAL|Betonwerk|Productie|Afwerking|PRIVATE_NOTE/);
  ok(await f.act(c,'respond',{responses:[{...accepted,reason:'ALLEEN_VOOR_BEHEERDER'}]}));
  assert.equal(f.sent.at(-1).to,admin);
  const manager=ok(await f.list());
  assert.ok(manager.companyName);
  const tree=new Map(manager.invites.map(i=>[i.id,i]));
  assert.equal(tree.size,5);
  for(const [item,parent] of [[a,null],[b,a.id],[c,b.id],[sibling,a.id],[other,null]]){
    assert.equal(tree.get(item.id).parentId,parent);
  }
  assert.equal(tree.get(c.id).status,'accepted');
  assert.equal(tree.get(c.id).tasks[0].reason,'ALLEEN_VOOR_BEHEERDER');
  assert.equal(tree.get(b.id).status,'pending');
  assert.equal(tree.get(a.id).revision,a.revision);
  const branch=ok(await f.view(a)).invite.children;
  assert.deepEqual(new Set(branch.map(r=>r.id)),new Set([b.id,c.id,sibling.id]));
  const leaf=branch.find(r=>r.id===c.id);
  assert.equal(leaf.parentId,b.id);
  assert.equal(leaf.status,'accepted');
  assert.equal(leaf.taskCount,1);
  assert.deepEqual(leaf.tasks,[{id:'a',title:'Montage',status:'accepted'}]);
  assert.doesNotMatch(JSON.stringify(branch),/ALLEEN_VOOR_BEHEERDER|Afbouw|@example|history/);
  const middle=ok(await f.view(b)).invite;
  assert.deepEqual(middle.children.map(r=>r.id),[c.id]);
  assert.doesNotMatch(JSON.stringify(middle),/Coating|Productie|Afbouw|ALLEEN_VOOR_BEHEERDER/);
  assert.deepEqual(ok(await f.view(other)).invite.children,[]);
  denied(await f.view(c,a.email));
  denied(await f.request(c.email,undefined,'?projectId=p'));
  assert.equal((await f.db.prepare('SELECT count(*) n FROM cws_memberships WHERE email=?').bind(c.email).first()).n,0);
});

test('only an authorized guest can share selected actionable tasks, never context, private tasks or an ancestor',async t=>{
  const f=await setup(t),a=f.root;
  denied(await f.delegate(a,'Onbekend',{},'other@example.test'));
  assert.equal((await f.delegate(a,'Oud',{revision:0})).status,409);
  for(const taskIds of [[],['a','a'],['a','c'],['d'],['unknown']])denied(await f.delegate(a,'Fout',{taskIds}));
  const b=await f.share(a,'Montagebedrijf');
  denied(await f.delegate(b,'Fout',{taskIds:['b']}));
  for(const email of [b.email,a.email.toUpperCase(),admin])denied(await f.delegate(b,'Cirkel',{email}));
  assert.equal(ok(await f.list()).invites.length,2);
  assert.equal(f.sent.length,2);
  const saved=await f.read();
  saved.state.ganttV2.byProject.p.rows=saved.state.ganttV2.byProject.p.rows.filter(r=>r.id!=='a');
  delete saved.state.ganttV2.byProject.p.sched.a;
  await f.save(saved.state,saved.version);
  const refreshed=ok(await f.view(b)).invite;
  assert.equal(refreshed.tasks[0].unavailable,true);
  denied(await f.delegate(refreshed,'Fout'));
});

test('legacy invitations do not gain sharing rights and each onward grant is limited by its parent',async t=>{
  const f=await setup(t,{permissions:{respond:false,comment:false,counter:false}}),a=f.root;
  assert.equal(!!ok(await f.view(a)).invite.permissions.reshare,false);
  denied(await f.delegate(a,'Fout'));
  ok(await f.manage(a,'permissions',{permissions:{reshare:true}}));
  const enabled=ok(await f.view(a)).invite;
  for(const forged of [{permissions:{respond:true}},{expiresAt:'2099-12-01T00:00:00Z'},{contextTaskIds:['c']},
    {parentId:a.id},{projectId},{mailActions:true}]){
    denied(await f.delegate(enabled,'Fout',forged));
  }
  const b=await f.share(enabled,'Transport',{permissions:{reshare:false}});
  for(const key of ['respond','comment','counter','print','reshare'])assert.equal(!!b.permissions[key],false,key);
  denied(await f.act(b,'respond',{responses:[accepted]}));
  denied(await f.act(b,'comment',{note:'test'}));
  denied(await f.delegate(b,'Fout'));
  denied(await f.manage(b,'permissions',{permissions:{respond:true,reshare:true}}));
});

test('response deadline, expiry and limits on information in email follow the grant through multiple levels',async t=>{
  const f=await setup(t,{mailActions:false,expiresAt:'2099-02-01T00:00:00Z',respondBy:'2099-01-02'});
  const b=await f.share(f.root,'Montagebedrijf'),c=await f.share(b,'Kraanbedrijf');
  for(const item of [b,c]){
    assert.equal(item.expiresAt,f.root.expiresAt);
    assert.equal(item.respondBy,f.root.respondBy);
    assert.equal(item.mailActions,false);
    assert.doesNotMatch(f.sent.find(m=>m.to===item.email).html,/ALLEEN_VOOR_STAAL|Betonwerk|Productie|Afwerking|PRIVATE_NOTE|>Montage</);
  }
});

test('a guest can withdraw a direct branch with current revisions without touching siblings',async t=>{
  const f=await setup(t),a=f.root;
  const b=await f.share(a,'Montagebedrijf'),c=await f.share(b,'Kraanbedrijf');
  const sibling=await f.share(a,'Coating',{taskIds:['b']});
  denied(await f.withdraw(a,c));
  denied(await f.withdraw(b,sibling));
  ok(await f.act(b,'respond',{responses:[accepted]}));
  assert.equal((await f.withdraw(a,b)).status,409);
  ok(await f.withdraw(a,ok(await f.view(b)).invite));
  for(const row of [b,c]){
    denied(await f.view(row));
    denied(await f.delegate(row,'TeLaat'));
    assert.deepEqual(ok(await f.inbox(row.email)).invites,[]);
  }
  ok(await f.view(sibling));
  assert.deepEqual(ok(await f.view(a)).invite.children.map(row=>row.id),[sibling.id]);
});

test('revoking the root while a descendant shares leaves no open invitation',async t=>{
  const f=await setup(t),a=f.root,b=await f.share(a,'Montagebedrijf');
  // Both operations begin with a valid invitation. Pause the D1 write to
  // commit the manager's revocation immediately before the guest's batch.
  const original=f.db.batch.bind(f.db);
  let intercepted=false;
  f.db.batch=async statements=>{
    if(!intercepted&&statements.some(s=>/INSERT INTO cws_chain\s*\(/i.test(s.sql))){
      intercepted=true;
      ok(await f.manage(a,'revoke'));
    }
    return original(statements);
  };
  const result=await f.delegate(b,'Kraanbedrijf');
  assert.ok(intercepted);
  denied(result);
  assert.equal(f.sent.length,2);
  assert.deepEqual(ok(await f.inbox(recipient('Kraanbedrijf').email)).invites,[]);
  assert.equal(ok(await f.list()).invites.length,2);
});

for(const change of ['revoke','reshare','comment','expire','disabled']){
  test('descendants lose access after ancestor change: '+change,async t=>{
    const f=await setup(t),a=f.root;
    const b=await f.share(a,'Montagebedrijf'),c=await f.share(b,'Kraanbedrijf');
    if(change==='expire'){
      // Simulate expiry of an ancestor without touching its descendants.
      await f.db.prepare("UPDATE cws_chain SET expires_at='2001-01-01' WHERE id=?").bind(a.id).run();
    }else if(change==='disabled'){
      await f.db.prepare("INSERT INTO cws_memberships(company_id,email,display_name,role,active) VALUES ('internal',?,'Staal','viewer',0)").bind(a.email).run();
    }else if(change==='revoke')ok(await f.manage(a,'revoke'));
    else{
      ok(await f.manage(a,'permissions',{permissions:{[change]:false}}));
      const current=ok(await f.view(a)).invite;
      assert.deepEqual(current.children,[]);
      ok(await f.manage(current,'permissions',{permissions:{[change]:true}}));
    }
    for(const row of [b,c]){
      denied(await f.view(row));
      denied(await f.act(row,'respond',{responses:[accepted]}));
      assert.deepEqual(ok(await f.inbox(row.email)).invites,[]);
    }
    const before=f.sent.length;
    await f.db.prepare("UPDATE cws_chain SET remind_at='2001-01-01' WHERE id IN (?,?)").bind(b.id,c.id).run();
    await dispatchChainMail(f.db,f.env);
    assert.equal(f.sent.length,before);
  });
}
