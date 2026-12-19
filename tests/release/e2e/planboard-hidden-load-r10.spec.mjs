import {test,expect} from '@playwright/test';
import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';
const ADMIN='local-admin@cws.test',DAY='2026-12-07';
const headers=(baseURL,email=ADMIN,id='')=>({Origin:new URL(baseURL).origin,'X-CWS-Local-User-Email':email,...(id?{'X-CWS-Company':id,Cookie:'cws_company='+id}:{})});
const reservation=(id,projectId,departmentId,startTime,endTime,hours,extra={})=>({id,projectId,departmentId,date:DAY,startTime,endTime,hours,title:id,requiredPeople:1,employeeIds:['JAN'],resourceBookings:[],requirements:[],source:'manual',hoursSource:'manual-assignment',demandMode:'reservation',dayPlanningVersion:1,status:'gepland',releaseStatus:'concept',actualHours:null,remainingHours:null,...extra});
async function read(request,baseURL,id,email=ADMIN){const response=await request.get('/api/state?payload=raw-state',{headers:headers(baseURL,email,id)});expect(response.ok(),await response.text()).toBe(true);return {state:await response.json(),version:Number(response.headers()['x-cws-version'])};}
async function select(context,baseURL,id,email){const response=await context.request.post('/api/companies',{headers:headers(baseURL,email),data:{action:'select',companyId:id}});expect(response.ok(),await response.text()).toBe(true);}
test('A05 Jan has ten booked hours against eight across filtered boards; a project-only reader gets anonymous occupancy and no Capacity access',async({browser,request,baseURL},info)=>{
 const plannerEmail='a05-department-'+crypto.randomUUID()+'@example.test',guestEmail='a05-project-'+crypto.randomUUID()+'@example.test';
 const created=await request.post('/api/platform',{headers:headers(baseURL),data:{name:'A05 hidden occupancy '+crypto.randomUUID(),ownerEmail:ADMIN,status:'active'}});expect(created.status(),await created.text()).toBe(201);const company=(await created.json()).company;
 const configured=await request.patch('/api/platform',{headers:headers(baseURL),data:{companyId:company.id,moduleIds:['projecten','gantt','capaciteit','instellingen']}});expect(configured.ok(),await configured.text()).toBe(true);
 const state=JSON.parse(DEFAULT_STATE_JSON),departments=[{id:'PR',name:'Werkplaats',active:true},{id:'OTHER',name:'Andere afdeling',active:true}];
 state.departments={order:departments.map(row=>row.id),byId:Object.fromEntries(departments.map(row=>[row.id,row]))};state.settings.tables.departments=departments;
 state.projects={order:['A','B'],byId:{A:{id:'A',nr:'A-01',name:'Zichtbaar project A',status:'Ingepland'},B:{id:'B',nr:'B-PRIVATE',name:'SECRET-B-NAME',client:'SECRET-B-CONTACT',notes:'SECRET-B-PROJECT-NOTES',status:'Ingepland'}},deptHours:[]};
 const jan={id:'JAN',name:'Jan',type:'employee',dept:'PR',departmentId:'PR',active:true,planningMode:'unique',daily:8,ma:8,di:8,wo:8,do:8,vr:8,za:0,zo:0,workIntervals:[{start:'08:00',end:'16:00'}]};state.resources={order:['JAN'],byId:{JAN:jan}};state.settings.tables.employees=[jan];state.settings.calendar={workweek:{1:true,2:true,3:true,4:true,5:true,6:false,7:false},overrides:{}};
 state.planningAssignments=[reservation('A-FOUR','A','PR','08:00','12:00',4)];state.ganttV2.byProject={A:{rows:[],sched:{}},B:{rows:[],sched:{}}};state.gantt.sourcesByDay={};state.gantt.hoursByDay={};state.ui={...state.ui,lastApp:'capaciteit-dagplanning',departmentPlanningDate:DAY,departmentPlanningDept:'PR',dayPlanningBoard:{date:DAY,scale:'detail',lens:'people',layout:'board',departmentId:'PR',resourceId:'JAN',groups:['people']}};
 const previous=await read(request,baseURL,company.id),seed=await request.put('/api/state',{headers:{...headers(baseURL,ADMIN,company.id),'X-CWS-Destructive-Intent':'import','X-CWS-Destructive-Confirm':String(previous.version)},data:{state,baseVersion:previous.version}});expect(seed.ok(),await seed.text()).toBe(true);
 const seeded=await read(request,baseURL,company.id),second=reservation('B-SIX','B','OTHER','10:00','16:00',6,{title:'SECRET-B-BOOKING',notes:'SECRET-B-ASSIGNMENT-NOTES'}),candidate={...seeded.state,planningAssignments:[...seeded.state.planningAssignments,second]};
 const normal=await request.put('/api/state',{headers:headers(baseURL,ADMIN,company.id),data:{state:candidate,baseVersion:seeded.version}});expect(normal.status(),await normal.text()).toBe(409);expect((await read(request,baseURL,company.id)).state.planningAssignments).toHaveLength(1);
 const command={type:'acknowledge-overbooking',operationId:crypto.randomUUID(),baseVersion:seeded.version,items:[second],reason:'Planner beoordeelt de tijdelijke overlap van twee uur bewust.'};
 const ack=await request.post('/api/dayplanning-command',{headers:headers(baseURL,ADMIN,company.id),data:command});expect(ack.ok(),await ack.text()).toBe(true);const saved=await read(request,baseURL,company.id);expect(saved.state.planningAssignments).toHaveLength(2);expect(saved.state.planningAssignments.find(row=>row.id==='B-SIX').overbooking.actor).toBe(ADMIN);
 // Save the two views as different, independently retrievable board records.
 // Re-reading either snapshot must never double-book the source assignment.
 const storedBoards={};
 for (const [projectId,departmentId,id,hours] of [['A','PR','A-FOUR',4],['B','OTHER','B-SIX',6]]) {
   const prepare=await request.post('/api/planboard-revisions',{headers:headers(baseURL,ADMIN,company.id),data:{
     action:'prepare-workboard',requestId:'a05-'+crypto.randomUUID(),source:{
       kind:'dayplanning',stateVersion:saved.version,lang:'nl',ids:[id],view:{
         projectId,departmentId,resourceId:'JAN',lens:'people',periodStart:DAY,periodEnd:DAY,
         columns:['project','activity','date','time','hours','people']
       }
     }
   }});
   expect(prepare.status(),await prepare.text()).toBe(201);
   const {board}=await prepare.json();
   storedBoards[projectId]=board.boardId;
   const response=await request.get('/api/planboards?id='+board.boardId,{headers:headers(baseURL,ADMIN,company.id)});
   expect(response.status(),await response.text()).toBe(200);
   const persisted=(await response.json()).board;
   expect(persisted.document).toEqual(board.document);
   expect(persisted.document.rows).toHaveLength(1);
   const cells=Object.values(persisted.document.rows[0].cells).map(cell=>cell.text);
   expect(cells).toEqual(expect.arrayContaining(['Jan',String(hours),projectId==='A'?'A-FOUR':'SECRET-B-BOOKING']));
   if (projectId==='A') expect(JSON.stringify(persisted.document)).not.toContain('SECRET-B');
 }
 expect(storedBoards.A).not.toBe(storedBoards.B);
 const member=await request.put('/api/users',{headers:headers(baseURL,ADMIN,company.id),data:{email:plannerEmail,displayName:'Afdelingsplanner PR',role:'afdelingsplanner',departmentIds:['PR'],active:true}});expect(member.ok(),await member.text()).toBe(true);
 const planner=await browser.newContext({baseURL,viewport:{width:1680,height:1100},extraHTTPHeaders:{'X-CWS-Local-User-Email':plannerEmail}});
 try{
  await select(planner,baseURL,company.id,plannerEmail);const page=await planner.newPage();await page.goto('/index.html?app=capaciteit-dagplanning');await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');const f=page.frameLocator('#appFrame');await expect(f.getByTestId('dayplanning-board')).toHaveAttribute('data-ready','true');
  expect(await page.evaluate(()=>({scope:CWS.getCurrentUser().accessScope,role:CWS.getCurrentUser().role,departments:CWS.getCurrentUser().departmentIds}))).toEqual({scope:'company',role:'afdelingsplanner',departments:['PR']});
  // Company department planners have company read access; the department scope
  // limits writes. A project filter hides cards, never existing resource load.
  for(const [projectId,departmentId,bookingId]of [['A','PR','A-FOUR'],['B','OTHER','B-SIX']]){
   await f.locator('#cpRoot').evaluate((_,patch)=>CWS_DayPlanningBoard.setState(patch),{date:DAY,scale:'detail',layout:'table',lens:'people',groups:['people'],departmentId,resourceId:'JAN',projectId,columns:['project','activity','date','time','hours']});
   for(const [name,value]of [['roster','8'],['planned','10'],['free','-2']])await expect(f.getByTestId('dp-metric-'+name)).toHaveText(value);
   expect(await f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningBoard.getFilteredAssignments().map(row=>row.id))).toEqual([bookingId]);
  }
  await f.locator('#cpRoot').evaluate(()=>CWS_DayPlanningBoard.setState({projectId:'A',departmentId:'PR'}));await expect(f.locator('table')).not.toContainText('SECRET-B-NAME');await expect(f.locator('table')).not.toContainText('SECRET-B-ASSIGNMENT-NOTES');
  // This is UI filtering, not a privacy claim: this company reader is entitled
  // to B's data. Verify its write ceiling independently and preserve both rows.
  const scoped=await read(planner.request,baseURL,company.id,plannerEmail),attack=structuredClone(scoped.state);attack.planningAssignments.find(row=>row.id==='B-SIX').notes='Unauthorized department edit';const deniedWrite=await planner.request.put('/api/state',{headers:headers(baseURL,plannerEmail,company.id),data:{state:attack,baseVersion:scoped.version}});expect(deniedWrite.status()).toBe(403);expect((await read(request,baseURL,company.id)).state.planningAssignments).toEqual(saved.state.planningAssignments);
 }finally{await planner.close();}
 const invitation=await request.post('/api/invitations',{headers:headers(baseURL,ADMIN,company.id),data:{email:guestEmail,displayName:'Beperkte projectlezer',projectId:'A',projectRole:'viewer',scopeKind:'project'}});expect(invitation.status(),await invitation.text()).toBe(201);const invited=await invitation.json();expect(invited.emailSent).toBe(false);
 const guest=await browser.newContext({baseURL,viewport:{width:1280,height:900},extraHTTPHeaders:{'X-CWS-Local-User-Email':guestEmail}});
 try{
  const token=new URL(invited.inviteUrl).searchParams.get('token'),accepted=await guest.request.post('/api/invitations',{headers:headers(baseURL,guestEmail),data:{action:'accept',token}});expect(accepted.ok(),await accepted.text()).toBe(true);await select(guest,baseURL,company.id,guestEmail);
  const limited=await read(guest.request,baseURL,company.id,guestEmail),raw=JSON.stringify(limited.state);expect(Object.keys(limited.state.projects.byId)).toEqual(['A']);expect(limited.state.planningAssignments.map(row=>row.id)).toEqual(['A-FOUR']);for(const secret of ['SECRET-B-NAME','SECRET-B-CONTACT','SECRET-B-PROJECT-NOTES','SECRET-B-BOOKING','SECRET-B-ASSIGNMENT-NOTES','B-PRIVATE'])expect(raw).not.toContain(secret);
  const directBoard=await guest.request.get('/api/planboards?id='+storedBoards.B,{headers:headers(baseURL,guestEmail,company.id)});
  expect([403,404]).toContain(directBoard.status());
  expect(await directBoard.text()).not.toContain('SECRET-B');
  const busy=limited.state.resourceAvailability.filter(row=>row.resourceId==='JAN');expect(busy).toEqual([{resourceId:'JAN',date:DAY,startTime:'10:00',endTime:'16:00',available:false,label:'Bezet'}]);
  const page=await guest.newPage();await page.goto('/index.html?app=capaciteit-dagplanning');await expect(page.locator('body')).toHaveAttribute('data-cws-ready','true');await expect(page.locator('#appFrame')).toHaveAttribute('data-loaded-app','gantt');const identity=await guest.request.get('/api/identity',{headers:headers(baseURL,guestEmail,company.id)});expect((await identity.json()).moduleIds).toEqual(['gantt']);await expect(page.locator('[data-top-app=capaciteit-dagplanning]')).toBeHidden();
  const deniedCommand=await guest.request.post('/api/dayplanning-command',{headers:headers(baseURL,guestEmail,company.id),data:{...command,operationId:crypto.randomUUID(),baseVersion:limited.version}});expect(deniedCommand.status()).toBe(403);expect((await deniedCommand.json()).code).toBe('MODULE_NOT_AVAILABLE');
  const final=await read(request,baseURL,company.id);expect(final.state.planningAssignments).toEqual(saved.state.planningAssignments);await info.attach('A05-global-load-and-protected-occupancy',{body:JSON.stringify({rosterHours:8,totalBookedHours:10,overbookedHours:2,companyReaderRole:'afdelingsplanner',companyReadScope:'company',writeDepartments:['PR'],limitedProjects:Object.keys(limited.state.projects.byId),protectedBusyHours:6,protectedBusy:busy,limitedModules:['gantt'],capacityCommandStatus:deniedCommand.status()}),contentType:'application/json'});
 }finally{await guest.close();}
});
