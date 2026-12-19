import {openPlanboardMore} from '../helpers/planboard-more.mjs';
import {existsSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {test, expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';

test('een beheerder deelt één vrij bord met een projectgast en kan de leesrechten weer intrekken', async ({page,context,browser,request,baseURL}) => {
  const api=await request.get('/api/planboards');
  test.skip(api.status()===404 && !existsSync(new URL('../../../functions/api/planboards.js',import.meta.url)),
    'The standalone 91002 branch does not include the 91001 board service.');
  const ownerEmail='bordeigenaar-'+randomUUID()+'@example.test';
  const guestEmail='bordgast-'+randomUUID()+'@example.test';
  const origin=new URL(baseURL).origin;
  const platformHeaders={Origin:origin,'X-CWS-Local-User-Email':'local-admin@cws.test'};
  const ownerIdentity={'X-CWS-Local-User-Email':ownerEmail};
  async function result(response) {
    expect(response.ok(), await response.text()).toBe(true);
    return response.json();
  }

  const {company}=await result(await request.post('/api/platform',{headers:platformHeaders,
    data:{name:'Vrij bord '+randomUUID(),ownerEmail,status:'active'}}));
  await context.setExtraHTTPHeaders(ownerIdentity);
  await result(await context.request.post('/api/companies',{headers:{...ownerIdentity,Origin:origin},data:{action:'select',companyId:company.id}}));
  const owner={...ownerIdentity,Origin:origin,'X-CWS-Company':company.id,Cookie:'cws_company='+company.id};
  const stored=await request.get('/api/state?payload=raw-state',{headers:owner});
  expect(stored.ok()).toBe(true);
  const state=JSON.parse(DEFAULT_STATE_JSON);
  state.projects={order:['P-A'],byId:{'P-A':{id:'P-A',nr:'Z1',name:'Montagehal',status:'In te plannen',start:'2026-12-07'}},deptHours:[]};
  await result(await request.put('/api/state',{headers:owner,data:{baseVersion:Number(stored.headers()['x-cws-version']),state}}));

  // The account first receives and accepts a normal project invitation.
  const invitation=await result(await request.post('/api/invitations',{headers:owner,
    data:{email:guestEmail,projectId:'P-A',projectRole:'viewer',scopeKind:'project'}}));
  const guest=await browser.newContext({baseURL,extraHTTPHeaders:{'X-CWS-Local-User-Email':guestEmail}});
  try {
    await result(await guest.request.post('/api/invitations',{headers:{Origin:origin},
      data:{action:'accept',token:new URL(invitation.inviteUrl).searchParams.get('token')}}));
    const guestPage=await guest.newPage();
    await guestPage.goto('/index.html?app=projecten');
    const gantt=guestPage.frameLocator('#appFrame');
    const shared=gantt.locator('[data-pa-open=shared]');
    const access=guestPage.locator('#projectAccessDialog');
    const boardLink=access.getByRole('button',{name:'Gedeelde planborden'});
    const viewer=guestPage.getByRole('dialog',{name:'Gedeelde planborden'});
    async function openList(boardCount){
      const response=guestPage.waitForResponse(r=>new URL(r.url()).pathname==='/api/planboards');
      await shared.click();
      expect((await (await response).json()).boards).toHaveLength(boardCount);
      await expect(boardLink).toHaveCount(boardCount ? 1 : 0);
    }
    await expect(guestPage.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');
    await openList(0);
    await access.locator('.pa-close').click();

    async function board(id,name,content) {
      await result(await request.post('/api/planboards',{headers:owner,data:{action:'create',boardId:id,requestId:randomUUID(),name,version:0,
        document:{view:'list',columns:[{id:'c',name:'Werk'}],rows:[{id:'r',cells:{c:content}}]}}}));
    }
    await board('montage','Montageoverzicht','Montage hal A');
    await board('intern','Intern overleg','Interne bedrijfsinformatie');
    await page.goto('/index.html?app=capaciteit-dagplanning');
    const day=page.frameLocator('#appFrame');
    await openPlanboardMore(day);
    await day.getByRole('button',{name:'Bedrijfsplanborden',exact:true}).click();
    const editor=day.getByRole('dialog',{name:'Bedrijfsplanborden'});
    await editor.getByRole('combobox',{name:'Planbord',exact:true}).selectOption('montage');
    await expect(editor.getByRole('gridcell')).toHaveText('Montage hal A');
    await editor.getByRole('button',{name:'Delen met projectgasten'}).click();
    const sharing=day.getByRole('dialog',{name:'Delen met projectgasten'});
    await sharing.getByLabel('Projectgast',{exact:true}).selectOption(guestEmail);
    await sharing.getByRole('button',{name:'Alleen-lezen toegang geven'}).click();
    const revoke=sharing.getByRole('button',{name:'Toegang intrekken · '+guestEmail});
    await expect(revoke).toBeVisible();

    await openList(1);
    await boardLink.click();
    await expect(viewer.getByRole('gridcell')).toHaveText('Montage hal A');
    await expect(viewer.getByRole('combobox',{name:'Planbord',exact:true}).locator('option[value="intern"]')).toHaveCount(0);
    await expect(viewer.getByRole('button',{name:/Opslaan|Historie|Delen met projectgasten/})).toHaveCount(0);
    await viewer.getByRole('gridcell').dblclick();
    await expect(viewer.locator('textarea')).toHaveCount(0);
    await viewer.getByRole('button',{name:'Afdrukken',exact:true}).click();
    const preview=guestPage.locator('dialog.pb-output');
    await expect(preview.frameLocator('iframe').locator('tbody td')).toHaveText('Montage hal A');
    await revoke.click();
    await expect(sharing).toContainText('Geen projectgasten met leestoegang.');
    await preview.locator('[data-print]').click();
    await expect(preview).toHaveCount(0);
    await expect(viewer).toContainText('Dit planbord is niet meer met je gedeeld.');
    await expect(viewer.getByRole('gridcell')).toHaveCount(0);
    await viewer.getByRole('button',{name:'Sluiten',exact:true}).click();
    await openList(0);
    await expect(guestPage.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');
  } finally {
    await guest.close();
  }
});
