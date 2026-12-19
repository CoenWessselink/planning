import {openPlanboardMore} from '../helpers/planboard-more.mjs';
import {test,expect} from '@playwright/test';
const ADMIN='local-admin@cws.test';
const headers=(baseURL,id='')=>({Origin:baseURL,...(id?{'X-CWS-Company':id,Cookie:'cws_company='+id}:{})});
test('A15 real board participants entry grants one selected live column after explicit named acceptance, then revokes it without company access',async({page,context,request,browser,baseURL})=>{
 const email='board-guest-'+Date.now()+'@cws.test',name='Participant board '+Date.now();const create=await request.post('/api/platform',{headers:headers(baseURL),data:{name,ownerEmail:ADMIN,status:'active'}});expect(create.status()).toBe(201);const company=(await create.json()).company;
 expect((await request.patch('/api/platform',{headers:headers(baseURL),data:{companyId:company.id,moduleIds:['projecten','gantt','capaciteit','instellingen']}})).ok()).toBe(true);
 expect((await context.request.post('/api/companies',{headers:headers(baseURL),data:{action:'select',companyId:company.id}})).ok()).toBe(true);
 const doc={view:'list',columns:[{id:'public',name:'Gedeelde kolom'},{id:'private',name:'SECRET-HIDDEN',hidden:true}],rows:[{id:'row',cells:{public:{text:'Actueel werk',comment:'SECRET-COMMENT'},private:'SECRET-DATA'}}]};
 expect((await request.post('/api/planboards',{headers:headers(baseURL,company.id),data:{action:'create',boardId:'participants-one',version:0,requestId:'participants-create',name:'Montage gedeeld',document:doc}})).ok()).toBe(true);
 await page.goto('/index.html?app=capaciteit-dagplanning&lang=nl');await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');const f=page.frameLocator('#appFrame');await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');await openPlanboardMore(f);
 await f.locator('[data-action=company-boards]').click();const grid=f.getByRole('dialog',{name:'Bedrijfsplanborden'});await expect(grid.locator('[data-act=participants]')).toBeVisible();await grid.locator('[data-act=participants]').click();const manager=f.locator('[data-board-participants]');await expect(manager).toBeVisible();await manager.locator('input[name=displayName]').fill('Externe bordlezer');await manager.locator('input[name=email]').fill(email);await expect(manager.locator('input[name=sendEmail]')).not.toBeChecked();
 const creating=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/board-participants'&&r.request().method()==='POST');await manager.getByRole('button',{name:'Uitnodiging maken',exact:true}).click();const created=await creating;expect(created.status(),await created.text()).toBe(201);expect(created.request().postDataJSON().sendEmail).toBe(false);const body=await created.json(),token=new URL(body.inviteUrl).searchParams.get('token');await expect(manager.locator('input[name=inviteUrl]')).toHaveValue(body.inviteUrl);await expect(manager).toContainText('Geen e-mail aangevraagd');
 const guest=await browser.newContext({extraHTTPHeaders:{'X-CWS-Local-User-Email':email}});
 try{
  const reader=await guest.newPage();await reader.goto(body.inviteUrl);await expect(reader.getByRole('heading',{name:'Montage gedeeld',exact:true})).toBeVisible();await expect(reader.locator('#schedule')).toBeHidden();const accepting=reader.waitForResponse(r=>new URL(r.url()).pathname==='/api/board-participants'&&r.request().method()==='POST');await reader.getByRole('button',{name:'Uitnodiging accepteren',exact:true}).click();expect((await accepting).status()).toBe(200);await expect(reader.locator('#schedule')).toContainText('Actueel werk');await expect(reader.locator('body')).not.toContainText('SECRET');await expect(reader.getByRole('button',{name:'Open dit bord in Planning',exact:true})).toHaveCount(0);
  for(const [lang,title]of [['en','Current shared board'],['de','Aktuell geteilte Plantafel']]){await reader.goto('/revisie/?kind=board-invitation&token='+token+'&lang='+lang);await expect(reader.locator('#schedule h2')).toHaveText(title);await expect(reader.locator('#schedule')).toContainText('Actueel werk');}
  await reader.setViewportSize({width:390,height:844});const presentations=[];reader.on('request',request=>{if(request.method()==='POST')presentations.push(request.url());});
  await reader.getByRole('button',{name:'Vergrößern',exact:true}).click();await expect(reader.locator('[data-board-zoom-value]')).toHaveText('125%');await reader.getByRole('button',{name:'Einpassen',exact:true}).click();await reader.getByRole('button',{name:'Normal',exact:true}).click();await expect(reader.locator('[data-board-zoom-value]')).toHaveText('100%');
  await reader.evaluate(()=>{document.querySelector('.dps-board').requestFullscreen=undefined;});await reader.getByRole('button',{name:'Vollbild',exact:true}).click();await expect(reader.getByRole('button',{name:'Zur normalen Ansicht',exact:true})).toBeVisible();await reader.keyboard.press('Escape');await expect(reader.getByRole('button',{name:'Vollbild',exact:true})).toBeVisible();expect(presentations).toEqual([]);await expect(reader.locator('meta[name=viewport]')).not.toHaveAttribute('content',/user-scalable=no|maximum-scale=1/);
  await manager.getByRole('button',{name:'Sluiten',exact:true}).click();await grid.locator('[data-act=participants]').click();await f.locator('[data-board-participants]').getByRole('button',{name:'Toegang intrekken',exact:true}).click();await reader.reload();await expect(reader.locator('#status')).toContainText('nicht verfügbar');await expect(reader.locator('#schedule')).toBeHidden();
  const account=await guest.request.get('/api/companies');expect((await account.json()).companies).toEqual([]);
 }finally{await guest.close();}
});

test('A45 A47 a named reader can rotate and scroll a wide board, zoom, fit and leave fullscreen without writing',async({browser,request,baseURL},info)=>{
  const portrait={width:390,height:844},landscape={width:844,height:390};
  const boardId='rotation',name='Weekplanning montage',email='reader-'+crypto.randomUUID()+'@cws.test';
  const create=await request.post('/api/platform',{headers:headers(baseURL),data:{name:'Reader '+crypto.randomUUID(),ownerEmail:ADMIN,status:'active'}});
  expect(create.status()).toBe(201);
  const company=(await create.json()).company,owner=headers(baseURL,company.id);
  const columns=['Project','Maandag','Dinsdag','Woensdag','Donderdag','Vrijdag','Zaterdag','Zondag'].map((name,i)=>({name,id:'day'+i,width:140}));
  const rows=Array.from({length:24},(_,i)=>({id:'job'+i,cells:{
    day0:'Montage '+(i+1),day1:'8 uur',day7:'Kraan '+(i+1),internal:'PRIVATE-PRICE'
  }}));
  const created=await request.post('/api/planboards',{headers:owner,data:{
    action:'create',boardId,version:0,requestId:crypto.randomUUID(),name,
    document:{view:'list',columns:[...columns,{id:'internal',name:'PRIVATE-COLUMN'}],rows}
  }});
  expect(created.status()).toBe(200);
  const invite=await request.post('/api/board-participants',{headers:owner,data:{
    action:'invite',requestId:crypto.randomUUID(),boardId,email,role:'viewer',displayName:'Lezer',sendEmail:false,
    columns:columns.map(c=>c.id),language:'nl',accessExpiresAt:new Date(Date.now()+7*86400000).toISOString()
  }});
  expect(invite.status()).toBe(201);
  const {inviteUrl,invitation}=await invite.json();
  expect(invitation.deliveryStatus).toBe('not_requested');
  const readBoard=async()=>{
    const response=await request.get('/api/planboards?id='+boardId,{headers:owner});
    expect(response.ok()).toBe(true);
    return (await response.json()).board;
  };
  const guest=await browser.newContext({baseURL,viewport:portrait,isMobile:true,hasTouch:true,extraHTTPHeaders:{'X-CWS-Local-User-Email':email}});
  try{
    const reader=await guest.newPage(),mutations=[],geometry=[];
    await reader.goto(inviteUrl);
    await reader.getByRole('button',{name:'Uitnodiging accepteren',exact:true}).tap();
    const host=reader.getByRole('region',{name,exact:true}),table=host.getByRole('table',{name,exact:true});
    const toolbar=host.getByRole('toolbar',{name:'Planningweergave en zoom'}),zoom=toolbar.locator('[data-board-zoom-value]');
    const control=label=>toolbar.getByRole('button',{name:label,exact:true});
    await expect(table.getByRole('cell',{name:'Kraan 24',exact:true})).toBeAttached();
    await reader.evaluate(()=>document.fonts.ready);
    const before=await readBoard(),url=reader.url();
    reader.on('request',req=>{if(!['GET','HEAD','OPTIONS'].includes(req.method()))mutations.push([req.method(),new URL(req.url()).pathname]);});
    const checkIdentity=async()=>{
      expect(reader.url()).toBe(url);
      await expect(reader.locator('#title')).toHaveText(name);
      await expect(table.getByRole('columnheader')).toHaveText(columns.map(c=>c.name));
      await expect(table.locator('tbody tr')).toHaveCount(24);
      await expect(table.getByRole('cell',{name:'8 uur',exact:true})).toHaveCount(24);
      await expect(reader.locator('body')).not.toContainText('PRIVATE-');
      expect(await reader.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    };
    const checkDefault=async()=>{
      await checkIdentity();
      await expect(zoom).toHaveText('100%');
      await expect(toolbar.getByRole('button')).toHaveCount(5);
      const metrics=await host.evaluate(el=>{
        el.scrollTo(0,0);
        el.scrollIntoView({block:'center'});
        const table=el.querySelector('table'),cell=table.querySelector('td'),style=getComputedStyle(cell);
        const luminance=color=>{
          const rgb=color.match(/[\d.]+/g).slice(0,3).map(n=>n/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
          return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
        };
        const contrast=(luminance(getComputedStyle(table).backgroundColor)+.05)/(luminance(style.color)+.05);
        const buttons=[...el.querySelectorAll('[role=toolbar] button')].map(button=>{
          const r=button.getBoundingClientRect(),label=document.createRange();
          label.selectNodeContents(button);
          return {name:button.getAttribute('aria-label'),width:r.width,height:r.height,lines:label.getClientRects().length,
            hit:button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};
        });
        return {width:innerWidth,height:innerHeight,font:parseFloat(style.fontSize),scale:Number(getComputedStyle(table).zoom),
          contrast,buttons,overflowX:el.scrollWidth-el.clientWidth,overflowY:el.scrollHeight-el.clientHeight};
      });
      geometry.push(metrics);
      expect(metrics.scale).toBe(1);
      expect(metrics.font).toBeGreaterThanOrEqual(14);
      expect(metrics.contrast).toBeGreaterThanOrEqual(4.5);
      expect(metrics.overflowX).toBeGreaterThan(0);
      expect(metrics.overflowY).toBeGreaterThan(0);
      for(const button of metrics.buttons){
        expect(button.width,button.name).toBeGreaterThanOrEqual(44);
        expect(button.height,button.name).toBeGreaterThanOrEqual(44);
        expect(button.lines,button.name).toBe(1);
        expect(button.hit,button.name).toBe(true);
      }
      // Check the text itself, including the last row behind the sticky weekday header.
      for(const label of ['Montage 1','Kraan 24']){
        const cell=table.getByRole('cell',{name:label,exact:true});
        const readable=await cell.evaluate(td=>{
          td.scrollIntoView({block:'center',inline:'nearest'});
          const host=td.closest('[role=region]').getBoundingClientRect(),range=document.createRange();
          range.selectNodeContents(td);
          const r=range.getBoundingClientRect(),header=td.closest('table').querySelector('th').getBoundingClientRect();
          return r.width>0&&r.height>0&&r.left>=Math.max(0,host.left)&&r.right<=Math.min(innerWidth,host.right)&&
            r.top>=Math.max(0,host.top,header.bottom)&&r.bottom<=Math.min(innerHeight,host.bottom)&&td.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        });
        expect(readable,label).toBe(true);
      }
      expect(await host.evaluate(el=>el.scrollTop>0&&el.scrollLeft>0)).toBe(true);
      await host.evaluate(el=>el.scrollTo(0,0));
    };
    await checkDefault();
    await control('Inzoomen').tap();
    await expect(zoom).toHaveText('125%');
    await reader.setViewportSize(landscape);
    await expect(zoom).toHaveText('125%');
    expect(await table.evaluate(el=>Number(getComputedStyle(el).zoom))).toBe(1.25);
    await control('Uitzoomen').tap();
    await checkDefault();
    await host.evaluate(el=>{el.requestFullscreen=undefined;});
    await control('Volledig scherm').tap();
    await expect(control('Terug naar normaal')).toHaveAttribute('aria-pressed','true');
    await reader.setViewportSize(portrait);
    await expect(host).toHaveCSS('position','fixed');
    await checkDefault();
    await control('Terug naar normaal').tap();
    await expect(control('Volledig scherm')).toHaveAttribute('aria-pressed','false');
    await control('Passend').tap();
    expect(await table.evaluate(el=>Number(getComputedStyle(el).zoom))).toBeLessThan(1);
    expect(await host.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    await control('Normaal').tap();
    await checkDefault();
    // Repeat on a physical tablet-sized viewport. The same invitation,
    // revision, rights and zoom remain active across a second rotation.
    await reader.setViewportSize({width:768,height:1024});
    await checkDefault();
    await control('Inzoomen').tap();
    await reader.setViewportSize({width:1024,height:768});
    await expect(zoom).toHaveText('125%');
    await control('Uitzoomen').tap();
    await checkDefault();
    await control('Passend').tap();
    expect(await host.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    await reader.setViewportSize({width:768,height:1024});
    await control('Normaal').tap();
    await checkDefault();
    await info.attach('A45-A47-reader-geometry',{body:JSON.stringify(geometry),contentType:'application/json'});
    expect(mutations).toEqual([]);
    expect(await readBoard()).toEqual(before);
  }finally{await guest.close();}
});

test('P13 H10 H23 board directory filters accepted names and labels the actual request separately from expiry',async({request,baseURL,page,context})=>{
  expect(new URL(baseURL).hostname).toBe('127.0.0.1');
  const owner=await request.post('/api/platform',{headers:headers(baseURL),data:{name:'Board '+crypto.randomUUID(),ownerEmail:ADMIN,status:'active'}});
  expect(owner.status()).toBe(201);
  const company=(await owner.json()).company,auth=headers(baseURL,company.id);
  const boardId='directory',name='Weekplanning montage';
  expect((await request.post('/api/planboards',{headers:auth,data:{action:'create',boardId,version:0,requestId:crypto.randomUUID(),name,
    document:{view:'list',columns:[{id:'date',name:'Datum'}],rows:[{id:'r',cells:{date:'2026-12-19'}}]}}})).ok()).toBe(true);
  const account=async role=>{
    const account=await request.put('/api/users',{headers:auth,data:{email:'external-1@cws.test',displayName:'Jan',role,active:true}});
    expect(account.ok(),await account.text()).toBe(true);
  };
  await account('admin');
  for(const [displayName,email] of [['Jan','external-1@cws.test'],['Piet','external-2@cws.test']]){
    const response=await request.post('/api/board-participants',{headers:auth,data:{
      action:'invite',requestId:crypto.randomUUID(),boardId,email,displayName,role:displayName==='Jan'?'admin':'viewer',
      accessExpiresAt:new Date(Date.now()+30*86400000).toISOString(),columns:['date'],language:'nl',sendEmail:false
    }});
    expect(response.status(),await response.text()).toBe(201);
    const token=new URL((await response.json()).inviteUrl).searchParams.get('token');
    const accepted=await request.post('/api/board-participants',{headers:{Origin:baseURL,'X-CWS-Local-User-Email':email},data:{action:'accept',token}});
    expect(accepted.status(),await accepted.text()).toBe(200);
  }
  await account('planner');
  expect((await context.request.post('/api/companies',{headers:headers(baseURL),data:{action:'select',companyId:company.id}})).ok()).toBe(true);
  for(const [lang,who,when,until,noMail] of [
    ['nl','Uitgenodigd door','Aangevraagd op','Link geldig tot','Geen e-mail aangevraagd'],
    ['en','Invited by','Requested on','Link valid until','No email requested'],
    ['de','Eingeladen von','Angefragt am','Link gültig bis','Keine E-Mail angefordert']
  ]){
    await page.goto('/index.html?app=capaciteit-dagplanning&lang='+lang);
    const f=page.frameLocator('#appFrame');
    await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
    await openPlanboardMore(f);await f.locator('[data-action=company-boards]').click();
    await f.locator('[data-act=participants]').click();
    const dialog=f.locator('[data-board-participants]'),people=dialog.locator('section').first(),history=dialog.locator('section').last();
    const search=people.getByRole('searchbox');
    await expect(people.locator('article:visible')).toHaveCount(2);
    await search.fill('jAn');
    await expect(people.locator('article:visible')).toHaveCount(1);
    await expect(people.locator('article:visible')).toContainText('external-1@cws.test');
    const person=people.locator('article:visible');
    if(lang==='nl'){
      await expect(person).toContainText('De opgeslagen bordrol geldt niet meer');
      await expect(person).toContainText('Bestaande bedrijfstoegang · Planner');
      await person.getByRole('button',{name:'Rol / einddatum aanpassen'}).click();
      const edit=person.locator('[data-edit-role]');
      await expect(edit.locator('option[value=admin]')).toHaveJSProperty('disabled',true);
      await expect(edit.locator('option[value=planner]')).toHaveJSProperty('disabled',false);
      await expect(edit.getByRole('button',{name:'Opslaan'})).toBeDisabled();
      await edit.getByRole('button',{name:'Sluiten'}).click();
    }
    const log=history.locator('article:visible');
    await expect(log).toHaveCount(1);
    for(const field of [name,company.name,who,ADMIN,when,until,noMail])await expect(log).toContainText(field);
    const dates=await log.locator('time').evaluateAll(nodes=>nodes.map(el=>Date.parse(el.dateTime)));
    expect(dates).toHaveLength(3);expect(dates[0]).toBeLessThan(dates[1]);expect(dates[1]).toBeLessThan(dates[2]);
    await search.fill('EXTERNAL-2');
    await expect(people.locator('article:visible')).toContainText('Piet');
    await search.fill('');
    await expect(people.locator('article:visible')).toHaveCount(2);
    const form=dialog.locator('form');
    await form.locator('[name=email]').fill('external-1@cws.test');
    await expect(form.locator('button[type=submit]')).toBeDisabled();
    await form.locator('[name=email]').fill('other@cws.test');
    await expect(form.locator('option[value=admin]')).toHaveJSProperty("disabled",true);
    await expect(form.locator('option[value=planner]')).toHaveJSProperty("disabled",true);
    await expect(form.locator('button[type=submit]')).toBeEnabled();
    await page.setViewportSize({width:390,height:844});
    await expect(search).toBeVisible();
    await expect.poll(()=>dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    await page.setViewportSize({width:1280,height:800});
  }
});
