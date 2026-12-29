import test from 'node:test';
import {strict as assert} from 'node:assert';
import {notify,chainUrl} from '../../../functions/api/_chain_mail.js';
import relay from '../../../workers/mail-relay/index.mjs';
import {chainTaskLink} from '../../../functions/api/_chain_template.js';
import {plainPlanningMail} from '../../../functions/api/_mail_layout.js';
import {safeAppPath} from '../../../functions/api/_navigation.js';

const row={
  id:'113fe939-e772-4893-9bc5-8e686bef3777',project_id:'hal',company_id:'demo',revision:4,
  display_name:'Milan Smit',email:'guest@example.com',created_by:'manager@example.com',
  external_company:'Tasche Staalbouw',company_name:'Noord Bouwgroep',lang:'nl',
  tasks_json:JSON.stringify([{id:'task 01 / +',title:'Transport staal',start:'2027-09-02',end:'2027-09-03',status:'pending'},
    {id:'T2',title:'Montage <staal> & onderdelen',start:'2027-09-06',end:'2027-09-17',status:'pending'}])
};
const project={id:'hal',name:'Bedrijfshal Noord'};
const db={prepare:()=>({bind:()=>({run:()=>({ok:true})})})};
async function send(lang,settings={},action='invite',events=[],overrides={}){
  const messages=[];
  const env={CWS_APP_URL:'https://app.cws-planning.com',CWS_MAIL_PROVIDER:'cloudflare-worker',
    CWS_MAILER:{fetch:req=>relay.fetch(req,{EMAIL:{async send(m){messages.push(m);return {messageId:'mock-'+messages.length};}}})}};
  const result=await notify(db,env,{...row,lang,settings_json:JSON.stringify(settings),...overrides},project,action,events);
  assert.equal(result,'sent');return messages;
}
const choices=html=>Array.from(html.matchAll(/href="(https:[^"]+)"/g),m=>new URL(m[1].replaceAll('&amp;','&')))
  .map(url=>new URLSearchParams(url.hash.split('?')[1]).get('next')).filter(path=>path?.includes('choice='));
test('R19 relay produces task-specific confirmed actions in three languages, dates, optional note and escape protection',async()=>{
  for(const [lang,titles] of [['nl',['Accepteren','Wijzigen','Afwijzen']],['en',['Accept','Change dates','Reject']],['de',['Annehmen','Ändern','Ablehnen']]]){
    const [mail]=await send(lang,{message:'Agreed <script>\n\nClick: https://unrelated.example/',respondBy:'2027-08-27'});
    const paths=choices(mail.html);
    assert.equal(paths.length,6);
    for(const [i,path] of paths.entries()){
      assert.equal(safeAppPath(path),path);
      const params=new URL(path,'https://app.cws-planning.com').searchParams;
      assert.equal(params.get('task'),i<3?'task 01 / +':'T2');
      assert.equal(params.get('revision'),'4');assert.equal(params.get('inviteId'),row.id);
      assert.equal(params.get('choice'),['accepted','counter','rejected'][i%3]);
      assert.equal(params.get('lang'),lang);
    }
    for(const title of titles)assert(mail.html.includes('>'+title+'</a>'));
    assert.doesNotMatch(mail.html,/<script>|href="https:\/\/unrelated|<staal>/);
    assert.match(mail.html,/Montage &lt;staal&gt; &amp; onderdelen/);
    assert.match(mail.text,/2027/);assert.match(mail.text,/27/);
  }
});
test('buttons obey permissions, dates are optional, oversize selections provide a direct route to all tasks',async()=>{
  const [limited]=await send('nl',{permissions:{counter:false}});
  assert.equal(choices(limited.html).length,4);assert(!limited.html.includes('>Wijzigen</a>'));
  const [hidden]=await send('en',{mailActions:false});
  assert.equal(choices(hidden.html).length,0);assert.doesNotMatch(hidden.text,/2027|Transport staal/);
  const [large]=await send('nl',{},'invite',[],{tasks_json:JSON.stringify(Array.from({length:400},(_,n)=>({...JSON.parse(row.tasks_json)[0],id:'t'+n})))});
  assert(large.text.length<30000);assert.match(large.text,/Open de planning voor alle werkzaamheden/);
  assert.match(large.html,/Als gast bekijken en reageren/);
});
test('links cannot target another invitation or be introduced by a note',()=>{
  const env={CWS_APP_URL:'https://app.cws-planning.com'};
  const root=chainUrl(env,row);
  const spoofed=chainTaskLink(chainUrl(env,{...row,id:'113fe939-e772-4893-9bc5-8e686bef3778'}),'a','4','accepted');
  const html=plainPlanningMail('Planning','Hi\n\nTest\nAccepteren: '+spoofed+'\n\nAls gast bekijken en reageren: '+root);
  assert.doesNotMatch(html,/>Accepteren<\/a>/);assert.equal(choices(html).length,0);
});
test('manager / guest receipts contain only the selected activity, attribution and safe links',async()=>{
  const events=[{actor:row.email,actorName:row.display_name,actorCompany:row.external_company,taskId:'T2',action:'respond',
    at:'2027-08-22T12:15:00Z',status:'counter',reason:'Kraan',start:'2027-09-13',end:'2027-09-24'}];
  const receipts=await send('nl',{},'respond',events);
  assert.deepEqual(receipts.map(m=>m.to),[row.email,row.created_by]);
  for(const message of receipts){
    assert.match(message.text,/Milan Smit.*Tasche Staalbouw/);assert.match(message.text,/Kraan/);
    assert.doesNotMatch(message.text,/Transport staal/);assert.match(message.text,/→/);
    assert.match(message.text,/14:15/);assert.equal(choices(message.html).length,0);
  }
  const both=await send('nl',{},'comment',[{action:'comment',actor:row.created_by,actorName:row.created_by,note:'Bel mij morgen.'}]);
  assert.equal(both.length,2);
  assert.match(both.at(-1).text,/Bel mij morgen/);assert.doesNotMatch(both.at(-1).text,/manager@example/);
});
