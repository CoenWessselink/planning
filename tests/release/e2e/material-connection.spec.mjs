import {test, expect} from '@playwright/test';

const checks = {
  nl: ['De bedrijven zijn gekoppeld.', 'De projectkoppeling is opgeslagen.', 'De koppeling met het middel is opgeslagen.', 'Wacht op bevestiging', 'Geen bevestiging gevraagd', 'Opnieuw bevestigen', 'De koppeling is ingetrokken.'],
  en: ['The companies are connected.', 'The project link has been saved.', 'The resource link has been saved.', 'Awaiting confirmation', 'No confirmation requested', 'Confirm again', 'The connection has been revoked.'],
  de: ['Die Unternehmen sind verbunden.', 'Die Projektverknüpfung wurde gespeichert.', 'Die Ressourcenverknüpfung wurde gespeichert.', 'Bestätigung ausstehend', 'Keine Bestätigung angefordert', 'Erneut bestätigen', 'Die Verbindung wurde aufgehoben.']
};
for (const [lang, words] of Object.entries(checks)) {
  test('Material connection, mapping and reservation confirmations in '+lang, async ({page})=>{
    const project={id:'p',name:'Montage',planningProjectId:'plp'};
    const resource={id:'m',name:'Testbank',unit:'st'};
    let booking;
    const rows=[['none',true],['none',false],['stale',true]].map(([confirmationStatus,requireConfirmation],i)=>({
      id:'r'+i, name:'Task '+i, projectId:'p', materialId:'m', quantity:1, unit:'st', confirmationStatus, requireConfirmation,
      startDate:'2026-12-14T07:00:00Z',endDate:'2026-12-14T08:00:00Z',status:'active'
    }));
    // A previous response may still be in the history after cancellation or handover.
    const closed=['cancelled','returned','fulfilled'];
    for (const status of closed){
      for (const confirmationStatus of ['pending','confirmed','none','stale']){
        rows.push({...rows[0],id:status+'-'+confirmationStatus,status,confirmationStatus});
      }
    }
    let link=null;
    const actions=[];
    await page.route('**/api/material-planning*', async route=>{
      const req=route.request(),mode=new URL(req.url()).searchParams.get('mode');
      if(req.method()==='POST'){
        const {action}=req.postDataJSON();
        actions.push(action);
        if(action==='save')booking=req.postDataJSON();
        if(action==='pair') link={id:'company',status:'active',version:1};
        if(action==='revoke') link=null;
        return route.fulfill({json:{ok:true}});
      }
      const result={ok:true,company:{name:'Planning QA',id:'local'},user:{role:'admin',email:'qa@cws.test'},
        permissions:{canEdit:!!link},link,configured:true,materialCompanyName:'QA',
        projects:[project,{id:'q',name:'Second',planningProjectId:'plq'}],assets:[],materials:[resource],reservations:rows,
        planning:{tasks:[{id:'a',name:'Assembly',projectId:'plp'},{id:'b',name:'Cutting',projectId:'plq'}]},
        mappings:{projects:[],resources:[{resourceType:'material',materialResourceId:'m',planningResourceId:'plm',planningResourceName:'Testbank'}]}};
      if(mode==='catalogue')result.planning={projects:[{id:'plp',name:'Planning project'}],resources:[{id:'plm',name:'Resource'}]};
      await route.fulfill({json:result});
    });
    await page.goto('/materiaalplanning/?lang='+lang);
    const notice=page.locator('[data-notice]');
    const pair=page.locator('[data-form="pair"]');
    await pair.locator('input').fill('a'.repeat(48));
    await pair.locator('button').click();
    await expect(notice).toHaveText(words[0],{timeout:3000});
    for(const [i,name] of ['map-project','map-resource'].entries()){
      const form=page.locator('[data-form="'+name+'"]');
      for(const select of await form.locator('select').all())await select.selectOption({index:1});
      await form.locator('button').click();
      await expect(notice).toHaveText(words[i+1]);
    }
    for (let i=0;i<3;i++)await expect(page.locator('[data-reservation="r'+i+'"] td:nth-child(6) small')).toHaveText(words[3+i]);
    for (const record of rows.slice(3)){
      const closedRow=page.locator('[data-reservation="'+record.id+'"]');
      await expect(closedRow.locator('td:nth-child(6) span')).not.toBeEmpty();
      expect(await closedRow.locator('td:nth-child(6) small').allTextContents()).toEqual([]);
      await expect(closedRow.locator('button')).toHaveCount(0);
    }
    await page.locator('[data-act="new"]').click();
    const editor=page.locator('form[data-editor]');
    const source=editor.locator('[name=sourceTaskId]');
    await editor.locator('[name=planningProjectId]').selectOption('plp');
    await expect(source.locator('option')).toHaveCount(2);
    await source.selectOption('a');
    await editor.locator('[name=planningProjectId]').selectOption('plq');
    await expect(source).toHaveValue('');
    await expect(source.locator('option[value=a]')).toHaveCount(0);
    await source.selectOption('b');
    await editor.locator('[name=planningResourceId]').selectOption('plm');
    await editor.locator('button[type=submit]').click();
    await expect(editor).toBeHidden();
    expect(booking).toMatchObject({planningProjectId:'plq',sourceTaskId:'b',planningResourceId:'plm'});
    page.once('dialog',dialog=>dialog.accept());
    await page.locator('[data-act="revoke"]').click();
    await expect(notice).toHaveText(words[6]);
    expect(actions).toEqual(['pair','map-project','map-resource','save','revoke']);
  });
}