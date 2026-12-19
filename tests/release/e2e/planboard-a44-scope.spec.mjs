import {test, expect} from '@playwright/test';
import {dayPlanningB0, DAYPLANNING_DATE} from '../helpers/dayplanning-fixture.mjs';
import {cwsPdfText} from '../helpers/pdf-text.mjs';

const admin = 'local-admin@cws.test';
const project = 'P-26041', otherProject = 'P-26042';
const first = 'T:P-26041:T-N01', second = 'T:P-26041:T-N02';
const revisions = '/api/planboard-revisions';

const free = (id, label, scope, valueType, options = []) =>
  ({id, label, scope, valueType, options, kind:'free', binding:'work.action', archived:false});
const selected = [
  free('wText','Tekening','work','text'),
  free('wNum','Aantal','work','number'),
  free('wDate','Werkdag','work','date'),
  free('wPick','Werksoort','work','select',['Zaag','Las']),
  free('pText','Halcode','project','text'),
  free('pNum','Budget','project','number'),
  free('pDate','Leverdag','project','date'),
  free('pPick','Zone','project','select',['Oost','West']),
  {id:'boundName',label:'Bronnaam',kind:'data',binding:'project.name'},
  {id:'boundTitle',label:'Bronwerk',kind:'data',binding:'work.title'}
];
const client = {id:'client',label:'Klant44',kind:'data',binding:'project.client'};

function seed() {
  const state = dayPlanningB0(), p = state.projects.byId[project];
  state.projects.planboardFields = [...selected, free('secretNote','Notitie44','work','text'), client];
  p.client = 'KLANT44X';
  p.planWork = {
    version:1,
    projectValues:{pText:'P471',pNum:44.75,pDate:'2027-01-19',pPick:'Oost'},
    byId:{
      [first]:{ownerIds:['JAN'],resourceIds:['JAN'],workStatus:'Open',action:'HIDEACT44',
        customFields:{wText:'00047',wNum:12.5,wDate:'2027-01-18',wPick:'Zaag',secretNote:'SEC44'}},
      [second]:{ownerIds:['PIET'],resourceIds:['PIET'],workStatus:'Open',
        customFields:{wText:'HIDDEN44',wNum:91.25,wDate:'2027-02-19',wPick:'Las',secretNote:'SECOTHER44'}}
    }
  };
  state.projects.byId[otherProject].planWork = {version:1,projectValues:{pText:'OTHER44'},byId:{}};
  return state;
}
async function json(response, status = 200) {
  expect(response.status(), await response.text()).toBe(status);
  return response.json();
}
async function read(request, headers) {
  const r = await request.get('/api/state?payload=raw-state',{headers});
  return {version:Number(r.headers()['x-cws-version']),state:await json(r)};
}
async function write(request, headers, state, baseVersion) {
  const r = await request.put('/api/state',{headers,data:{state,baseVersion}});
  expect(r.ok(), await r.text()).toBe(true);
}
async function company(request, baseURL) {
  const url = new URL(baseURL);
  expect(url.hostname).toBe('127.0.0.1');
  const owner = {Origin:url.origin,'X-CWS-Local-User-Email':admin};
  const {company} = await json(await request.post('/api/platform',{headers:owner,
    data:{name:'A44 '+crypto.randomUUID(),ownerEmail:admin,status:'active'}}),201);
  const headers = {...owner,'X-CWS-Company':company.id,Cookie:'cws_company='+company.id};
  const {version} = await read(request,headers);
  await write(request,headers,seed(),version);
  return {headers,owner,id:company.id};
}

test('A44 typed work and project edits survive reload and conflicting values cannot be merged', async ({page,context,baseURL,request}) => {
  const {headers,owner,id} = await company(request,baseURL);
  await json(await context.request.post('/api/companies',{headers:owner,data:{action:'select',companyId:id}}));
  await page.setViewportSize({width:1560,height:1080});
  const f = page.frameLocator('#appFrame');
  const row = key => f.locator('tr[data-work-row="'+key+'"]');
  const d = f.locator('dialog.dp-dialog');
  const field = key => d.locator('[name="custom-'+key+'"]');
  async function stock() {
    await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');
    await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
    await page.waitForFunction(()=>CWS.getState().meta.v78PostBootIntegrityReason==='after-app-ready');
    await f.locator('[data-dp=layout]').selectOption('work-stock');
    await expect(row(first)).toHaveCount(1);
    await expect.poll(()=>page.evaluate(()=>CWS.hasPendingChanges())).toBe(false);
  }
  await page.goto('/index.html?app=capaciteit-dagplanning&lang=nl');
  await stock();
  const before = await read(request,headers);
  await row(first).locator('[data-work-act=edit]').click();
  await expect(field('wText')).toHaveValue('00047');
  await expect(field('pText')).toHaveValue('P471');
  for (const key of ['boundName','boundTitle','client']) await expect(field(key)).toHaveCount(0);
  for (const prefix of ['w','p']) {
    await expect(field(prefix+'Num')).toHaveAttribute('inputmode','decimal');
    await expect(field(prefix+'Date')).toHaveAttribute('type','date');
  }
  await expect(field('wPick').locator('option')).toHaveText(['','Zaag','Las']);
  await expect(field('pPick').locator('option')).toHaveText(['','Oost','West']);
  await d.locator('[name=projectName]').fill('Hal 44');
  await field('wText').fill('00073');
  await field('wNum').fill('fout');
  await field('wDate').fill('2027-01-21');
  await field('wPick').selectOption('Las');
  await field('pText').fill('P482');
  await field('pNum').fill('0');
  await field('pDate').fill('2027-01-22');
  await field('pPick').selectOption('West');
  await d.locator('[data-save]').click();
  await expect(d.locator('[data-error]')).toContainText('De waarde past niet bij het gekozen veldtype.');
  expect((await read(request,headers)).version).toBe(before.version);
  await field('wNum').fill('17,5');
  await d.locator('[data-save]').click();
  await expect(d).toHaveCount(0);
  const after = await read(request,headers);
  const saved = after.state.projects.byId[project];
  expect(saved.name).toBe('Hal 44');
  expect(saved.planWork.projectValues).toEqual({pText:'P482',pNum:0,pDate:'2027-01-22',pPick:'West'});
  expect(saved.planWork.byId[first].customFields).toEqual({
    wText:'00073',wNum:17.5,wDate:'2027-01-21',wPick:'Las',secretNote:'SEC44'
  });
  expect(saved.planWork.byId[second]).toEqual(before.state.projects.byId[project].planWork.byId[second]);
  expect(after.state.projects.byId[otherProject].planWork).toEqual(before.state.projects.byId[otherProject].planWork);
  expect(after.state.planningAssignments).toEqual(before.state.planningAssignments);

  await page.reload();
  await stock();
  const expected = [
    ['00073','17.5','2027-01-21','Las','P482','0','2027-01-22','West','Hal 44','Samenstellen'],
    ['HIDDEN44','91.25','2027-02-19','Las','P482','0','2027-01-22','West','Hal 44','Lassen liggers']
  ];
  for (const [i,def] of selected.entries()) {
    const th = f.locator('th[data-work-column="field:'+def.id+'"]');
    await expect(th.locator('span').first()).toHaveText(def.label);
    const index = await th.evaluate(el=>el.cellIndex);
    await expect(row(first).locator('td').nth(index)).toHaveText(expected[0][i]);
    await expect(row(second).locator('td').nth(index)).toHaveText(expected[1][i]);
  }
  const original = await read(request,headers);
  await f.locator('[data-work-column-menu="field:wText"]').click();
  await f.getByRole('menuitem',{name:'Eigen kolom beheren',exact:true}).click();
  await d.locator('[name=scope]').selectOption('project');
  await d.locator('[data-save]').click();
  await expect(d.locator('[data-error]')).toContainText('Werkitems hebben verschillende waarden.');
  await d.locator('[data-close]').click();
  const rejected = await read(request,headers);
  expect(rejected.version).toBe(original.version);
  expect(rejected.state.projects).toEqual(original.state.projects);
});

const compact = value => String(value).replace(/\s+/g,'');
function noUnselectedData(text) {
  const flat = compact(text);
  for (const value of ['KLANT44X','Klant44','Notitie44','SEC44','SECOTHER44','HIDEACT44',
    'HIDDEN44','91.25','2027-02-19','Lassen liggers','Hal Zuid','OTHER44']) {
    expect(flat).not.toContain(compact(value));
  }
}
async function pdf(request, path, headers) {
  const r = await request.get(path+'&format=pdf',{headers});
  expect(r.status()).toBe(200);
  expect(r.headers()['content-type']).toContain('application/pdf');
  return r.body();
}
async function denied(request, path) {
  for (const suffix of ['', '&format=pdf']) {
    const r = await request.get(path+suffix);
    expect(r.status()).toBe(404);
  }
}

for (const kind of ['work-stock','work-sequence','dayplanning']) {
  test('A44 '+kind+' shares selected field values only, freezes both formats and rechecks access', async ({browser,baseURL,request}) => {
    const {headers,owner} = await company(request,baseURL);
    const email = 'a44-'+crypto.randomUUID()+'@example.test';
    const invitation = await json(await request.post('/api/invitations',{headers,
      data:{email,displayName:'Lezer 44',projectId:project,projectRole:'viewer',scopeKind:'project',departmentIds:[]}}),201);
    const guest = await browser.newContext({baseURL,extraHTTPHeaders:{'X-CWS-Local-User-Email':email}});
    try {
      const token = new URL(invitation.inviteUrl).searchParams.get('token');
      const accepted = await json(await guest.request.post('/api/invitations',{
        headers:{Origin:owner.Origin},data:{action:'accept',token}
      }));
      expect(accepted.hasCompanyAccess).toBe(false);
      expect(accepted.projectId).toBe(project);
      const {version} = await read(request,headers);
      const day = kind==='dayplanning', sequence = kind==='work-sequence';
      const prepare = async fields => {
        const view = {projectId:project,columns:fields.map(f=>(day?'work:':'field:')+f.id),
          ...(day?{periodStart:DAYPLANNING_DATE,periodEnd:DAYPLANNING_DATE}:{}),
          ...(sequence?{resourceId:'JAN',resourceType:'employee'}:{})};
        const source = {kind,stateVersion:version,lang:'nl',ids:[day?'N01':first],view};
        return json(await request.post(revisions,{headers,data:{action:'prepare-workboard',requestId:crypto.randomUUID(),source}}),201);
      };
      const publish = (prepared,recipient) => request.post(revisions,{headers,data:{
        action:'publish-selection',requestId:crypto.randomUUID(),boardId:prepared.board.boardId,
        version:prepared.board.version,presentation:prepared.presentation,originalRecipients:[recipient],sendEmail:false
      }});
      const path = result => revisions+'?id='+encodeURIComponent(result.deliveries[0].id);

      // Deliberately include the bound client field, then try the same document with two different readers.
      const privateBoard = await prepare([selected.at(-1),client]);
      expect(JSON.stringify(privateBoard.board.document)).toContain('KLANT44X');
      expect((await json(await publish(privateBoard,email),403)).code).toBe('WORKBOARD_RECIPIENT_SCOPE');
      const internal = await json(await publish(privateBoard,admin),201);
      expect(compact(cwsPdfText(await pdf(request,path(internal),headers)))).toContain('KLANT44X');
      await denied(guest.request,path(internal));
      const share = await request.post(revisions,{headers,data:{action:'share',boardId:privateBoard.board.boardId,
        sequence:internal.revision.sequence,requestId:crypto.randomUUID(),recipient:email,sendEmail:false}});
      expect((await json(share,403)).code).toBe('WORKBOARD_RECIPIENT_SCOPE');

      const board = await prepare(selected);
      const delivery = await json(await publish(board,email),201);
      const url = path(delivery);
      const result = await json(await guest.request.get(url));
      const labels = [...(sequence?['Resource','Positie']:[]),...selected.map(f=>f.label)];
      const values = [...(sequence?['Jan','1']:[]),'00047','12.5','2027-01-18','Zaag',
        'P471','44.75','2027-01-19','Oost','Hal Noord','Samenstellen'];
      const doc = result.revision.document;
      expect(result.revision.hasPdf).toBe(true);
      expect(doc.rows).toHaveLength(1);
      expect(doc.columns.map(c=>c.name)).toEqual(labels);
      expect(doc.columns.map(c=>doc.rows[0].cells[c.id].text)).toEqual(values);
      noUnselectedData(JSON.stringify(result));
      const bytes = await pdf(guest.request,url);
      const decoded = cwsPdfText(bytes);
      expect(decoded.split('\f')).toHaveLength(2);
      for (const value of [...labels,...values]) expect(compact(decoded)).toContain(compact(value));
      noUnselectedData(decoded);

      const current = await read(request,headers);
      expect(current.version).toBe(version);
      const p = current.state.projects.byId[project];
      p.name = 'Ander project';
      p.planWork.projectValues.pText = 'NIEUW44';
      p.planWork.byId[first].customFields.wText = 'CHANGED44';
      await write(request,headers,current.state,current.version);
      const refreshed = await json(await guest.request.get(url));
      expect(refreshed.revision.document).toEqual(doc);
      expect(Buffer.compare(await pdf(guest.request,url),bytes)).toBe(0);
      await json(await request.post('/api/project-members',{headers,data:{action:'revoke',email,projectId:project}}));
      await denied(guest.request,url);
    } finally {
      await guest.close();
    }
  });
}
