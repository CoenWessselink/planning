import {DEFAULT_STATE_JSON} from '../../../functions/api/_shared.js';

const admin = 'local-admin@cws.test';
const monday = '2026-12-07';
const employee = {
  id: 'SAM', name: 'Sam', dept: 'PR', departmentId: 'PR', type: 'employee',
  active: true, planningMode: 'unique', daily: 8, ma: 8, di: 8, wo: 8, do: 8,
  vr: 8, za: 0, zo: 0, workIntervals: [{start: '08:00', end: '16:00'}]
};
const department = {id: 'PR', name: 'Productie', active: true};

function booking(date, title, hours = 8) {
  return {
    id: hours === 4 ? 'CONTROL' : 'WORK-' + date,
    projectId: 'HAL', departmentId: 'PR', date, title, hours,
    startTime: '08:00', endTime: hours === 4 ? '12:00' : '16:00',
    requiredPeople: 1, employeeIds: ['SAM'], resourceBookings: [], requirements: [],
    source: 'manual', hoursSource: 'manual-assignment', dayPlanningVersion: 1,
    status: 'gepland', releaseStatus: 'concept', actualHours: null, remainingHours: null
  };
}

function fixture() {
  const state = JSON.parse(DEFAULT_STATE_JSON);
  state.departments = {order: ['PR'], byId: {PR: department}};
  state.settings.tables.departments = [department];
  state.settings.tables.employees = [employee];
  state.resources = {order: ['SAM'], byId: {SAM: employee}};
  state.settings.calendar = {workweek: {1:true, 2:true, 3:true, 4:true, 5:true, 6:false, 7:false}, overrides:{}};
  state.projects = {
    order: ['HAL'],
    byId: {HAL: {id: 'HAL', nr: 'P32', name: 'Voorbeeldhal', status: 'Ingepland', start: '07-12-2026'}},
    deptHours: [{id:'B', projectId:'HAL', deptId:'PR', hours: 100}]
  };
  state.ganttV2.byProject = {HAL: {rows: [], sched: {}, revisions: []}};
  state.gantt.sourcesByDay = {};
  state.gantt.hoursByDay = {};
  // Twelve full working days, with Tuesday 8 December still free.
  state.planningAssignments = ['07','09','10','11','14','15','16','17','18','21','22','23']
    .map(day => booking('2026-12-' + day, day === '07' ? 'Lassen' : 'Montage ' + day));
  state.ui = {...state.ui, lastApp: 'capaciteit-dagplanning', selectedProjectId:'HAL',
    departmentPlanningDate: monday, departmentPlanningDept: 'PR',
    dayPlanningBoard: {date: monday, scale: 'detail', lens: 'people', layout: 'board',
      departmentId: 'PR', resourceId: 'SAM', groups: ['people']}};
  return state;
}

export async function openPracticeBoard({page, context, baseURL}, language = 'nl') {
  const {origin, hostname, protocol} = new URL(baseURL);
  if (hostname !== '127.0.0.1' || protocol !== 'http:') throw new Error('Local test server only');
  async function call(path, method, data, companyId) {
    const headers = {Origin: origin, 'X-CWS-Local-User-Email': admin};
    if (companyId) headers['X-CWS-Company'] = companyId;
    const response = await context.request.fetch(origin + '/api/' + path,
      {method, headers, data, maxRedirects: 0});
    if (!response.ok()) throw new Error(path + ' ' + response.status() + ' ' + (await response.text()).slice(0,200));
    return response;
  }
  const created = await call('platform', 'POST', {
    name: 'P32 oefening ' + crypto.randomUUID(), ownerEmail: admin, status: 'active'
  });
  const {company: {id}} = await created.json();
  await call('companies', 'POST', {action: 'select', companyId: id});
  const read = () => call('state?payload=raw-state', 'GET', undefined, id);
  const version = async () => Number((await read()).headers()['x-cws-version']);
  await call('state', 'PUT', {state: fixture(), baseVersion: await version()}, id);
  // Model an existing, intentionally acknowledged conflict using the normal server command.
  await call('dayplanning-command', 'POST', {
    type: 'acknowledge-overbooking', operationId: crypto.randomUUID(), baseVersion: await version(),
    items: [booking(monday, 'Maatcontrole', 4)], reason: 'Tijdelijke overlap in fictieve oefenplanning.'
  }, id);
  await page.goto(origin + '/index.html?app=capaciteit-dagplanning&lang=' + encodeURIComponent(language), {waitUntil: 'domcontentloaded'});
  return {frame: page.frameLocator('#appFrame'), read: async () => (await read()).json()};
}
