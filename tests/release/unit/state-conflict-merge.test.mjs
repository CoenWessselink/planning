import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const context = vm.createContext({ window:{} });
vm.runInContext(fs.readFileSync(new URL("../../../js/core/state_conflict_merge.js", import.meta.url), "utf8"), context);
const { project, equal, merge } = context.window.CWS_StateConflict;
const copy = value => JSON.parse(JSON.stringify(value));
const plain = value => copy(value);

function fixture(){
  return {
    schemaVersion:12,
    projects:{
      order:["P1", "P2"],
      byId:{
        P1:{ id:"P1", name:"Eerste project", status:"Te plannen", deptHours:{ Engineering:20, Productie:50 }, needHours:70 },
        P2:{ id:"P2", name:"Tweede project", status:"Ingepland", deptHours:{ Engineering:10, Productie:40 }, needHours:50 }
      },
      deptHours:[
        { projectId:"P1", deptId:"Engineering", hours:20, note:"" },
        { projectId:"P1", deptId:"Productie", hours:50, note:"" },
        { projectId:"P2", deptId:"Engineering", hours:10, note:"" },
        { projectId:"P2", deptId:"Productie", hours:40, note:"" }
      ]
    },
    gantt:{ hoursByDay:{ "2026-12-01":{ Engineering:8 } }, sourcesByDay:{}, allocationRule:"derived", customSetting:"keep" },
    ganttV2:{ byProject:{}, ui:{ zoom:"week" }, expanded:{ P1:true } },
    capacity:{ availabilityOverrides:{}, updatedAt:"old" },
    ui:{ lastApp:"projecten" },
    user:{ email:"local@example.test" },
    meta:{ dirty:false },
    auditLog:[{ action:"base" }],
    globalState:{ auditLog:[{ action:"base" }] }
  };
}

function changeHours(state, id, dept, hours){
  state.projects.byId[id].deptHours[dept] = hours;
  const row = state.projects.deptHours.find(value => value.projectId === id && value.deptId === dept);
  if(row) row.hours = hours;
  else state.projects.deptHours.push({ projectId:id, deptId:dept, hours, note:"" });
  state.projects.byId[id].needHours = Object.values(state.projects.byId[id].deptHours).reduce((sum, value) => sum + value, 0);
}

test("disjoint project edits retain both writers and remote-only data", () => {
  const base = fixture(), local = copy(base), remote = copy(base);
  local.projects.byId.P1.status = "Gereed";
  remote.projects.byId.P2.name = "Nieuwe servernaam";
  remote.company = { name:"Tasche", logo:{ dataUrl:"image-data" } };
  const result = merge(base, local, remote);
  assert.equal(result.ok, true);
  assert.equal(result.state.projects.byId.P1.status, "Gereed");
  assert.equal(result.state.projects.byId.P2.name, "Nieuwe servernaam");
  assert.deepEqual(plain(result.state.company), remote.company);
});

test("different departments of one project merge maps, keyed rows and total", () => {
  const base = fixture(), local = copy(base), remote = copy(base);
  changeHours(local, "P1", "Engineering", 30);
  changeHours(remote, "P1", "Productie", 80);
  local.projects.deptHours.reverse();
  const result = merge(base, local, remote);
  assert.equal(result.ok, true, JSON.stringify(result.conflicts));
  assert.deepEqual(plain(result.state.projects.byId.P1.deptHours), { Engineering:30, Productie:80 });
  assert.equal(result.state.projects.byId.P1.needHours, 110);
  const rows = result.state.projects.deptHours.filter(row => row.projectId === "P1");
  assert.equal(rows.find(row => row.deptId === "Engineering").hours, 30);
  assert.equal(rows.find(row => row.deptId === "Productie").hours, 80);
});

test("different projects' hour edits survive department table reordering", () => {
  const base = fixture(), local = copy(base), remote = copy(base);
  changeHours(local, "P1", "Engineering", 35);
  changeHours(remote, "P2", "Productie", 60);
  remote.projects.deptHours.reverse();
  const result = merge(base, local, remote);
  assert.equal(result.ok, true);
  assert.equal(result.state.projects.byId.P1.needHours, 85);
  assert.equal(result.state.projects.byId.P2.needHours, 70);
});

test("same field with different values blocks, preserving both conflict values", () => {
  const base = fixture(), local = copy(base), remote = copy(base);
  changeHours(local, "P1", "Engineering", 30);
  changeHours(remote, "P1", "Engineering", 40);
  const result = merge(base, local, remote);
  assert.equal(result.ok, false);
  assert.equal(result.state, null);
  const collision = result.conflicts.find(value => value.path === "/projects/byId/P1/deptHours/Engineering");
  assert.deepEqual(plain(collision), { path:"/projects/byId/P1/deptHours/Engineering", base:20, local:30, remote:40 });
});

test("identical edits, including identical added rows, do not conflict", () => {
  const base = fixture(), local = copy(base), remote = copy(base);
  changeHours(local, "P1", "Montage", 12);
  changeHours(remote, "P1", "Montage", 12);
  const result = merge(base, local, remote);
  assert.equal(result.ok, true);
  assert.equal(result.state.projects.byId.P1.needHours, 82);
  assert.equal(result.state.projects.deptHours.filter(row => row.projectId === "P1" && row.deptId === "Montage").length, 1);
});

test("deletion versus update blocks while uncontested deletions survive", () => {
  const base = { record:{ name:"before", note:"keep" } };
  assert.deepEqual(plain(merge(base, {}, base).state), {});
  const conflict = merge(base, {}, { record:{ name:"after", note:"keep" } });
  assert.equal(conflict.ok, false);
  assert.equal(conflict.conflicts[0].path, "/record");
  assert.equal(Object.hasOwn(conflict.conflicts[0], "local"), false);
  assert.equal(merge(base, { record:null }, { record:{ name:"after", note:"keep" } }).ok, false);
});

test("keyed department rows preserve additions, removals and notes", () => {
  const base = fixture(), local = copy(base), remote = copy(base);
  delete local.projects.byId.P1.deptHours.Engineering;
  local.projects.byId.P1.needHours = 50;
  local.projects.deptHours = local.projects.deptHours.filter(row => !(row.projectId === "P1" && row.deptId === "Engineering"));
  remote.projects.deptHours.find(row => row.projectId === "P2" && row.deptId === "Productie").note = "Servernotitie";
  const result = merge(base, local, remote);
  assert.equal(result.ok, true);
  assert.equal(result.state.projects.byId.P1.needHours, 50);
  assert.equal(result.state.projects.deptHours.some(row => row.projectId === "P1" && row.deptId === "Engineering"), false);
  assert.equal(result.state.projects.deptHours.find(row => row.projectId === "P2" && row.deptId === "Productie").note, "Servernotitie");
});

test("department row deletion versus edit is not silently discarded", () => {
  const base = fixture(), local = copy(base), remote = copy(base);
  local.projects.deptHours = local.projects.deptHours.filter(row => !(row.projectId === "P1" && row.deptId === "Engineering"));
  remote.projects.deptHours[0].note = "Nieuwe onderbouwing";
  const result = merge(base, local, remote);
  assert.equal(result.ok, false);
  assert.ok(result.conflicts.some(value => value.path === "/projects/deptHours/P1/Engineering"));
});

test("unknown arrays and ambiguous department keys are never index-merged", () => {
  assert.equal(merge({ rows:[1, 2] }, { rows:[3, 2] }, { rows:[1, 4] }).ok, false);
  assert.deepEqual(plain(merge({ rows:[1] }, { rows:[2] }, { rows:[1] }).state.rows), [2]);
  for(const ambiguous of [
    { projectId:"P1", deptId:"Engineering", hours:5 },
    { projectId:"P1", hours:5 },
    { projectId:"P1", deptId:"Engineering", dept:"Productie", hours:5 }
  ]){
    const base = fixture(), local = copy(base), remote = copy(base);
    local.projects.deptHours.push(ambiguous);
    remote.projects.byId.P2.status = "Gereed";
    const result = merge(base, local, remote);
    assert.equal(result.ok, false);
    assert.ok(result.conflicts.some(value => value.path === "/projects/deptHours"));
  }
});

test("dept alias is supported without guessing the identity of a row", () => {
  const base = fixture();
  base.projects.deptHours.forEach(row => { row.dept = row.deptId; delete row.deptId; });
  const local = copy(base), remote = copy(base);
  local.projects.deptHours[0].note = "Lokaal";
  remote.projects.deptHours[1].note = "Server";
  const result = merge(base, local, remote);
  assert.equal(result.ok, true);
  assert.equal(result.state.projects.deptHours.find(row => row.dept === "Engineering" && row.projectId === "P1").note, "Lokaal");
  assert.equal(result.state.projects.deptHours.find(row => row.dept === "Productie" && row.projectId === "P1").note, "Server");
});

test("diagnostics and derived data do not create false conflicts; context is retained", () => {
  const base = fixture(), local = copy(base), remote = copy(base);
  local.ui.lastApp = "gantt";
  local.meta = { dirty:true, localOnly:"keep" };
  local.user.email = "this-session@example.test";
  local.ganttV2.ui.zoom = "day";
  local.ganttV2.expanded.P2 = true;
  local.gantt.hoursByDay = { local:1 };
  remote.gantt.hoursByDay = { remote:2 };
  remote.gantt.recalculatedAt = "server";
  local.capacity.updatedAt = "client";
  remote.capacity.updatedAt = "server";
  remote.auditLog.push({ action:"remote" });
  remote.globalState.auditLog.push({ action:"remote" });
  assert.equal(equal(project(base), project(local)), true);
  assert.equal(equal(project(base), project(remote)), true);
  const result = merge(base, local, remote);
  assert.equal(result.ok, true);
  assert.deepEqual(plain(result.state.ui), local.ui);
  assert.deepEqual(plain(result.state.meta), local.meta);
  assert.equal(result.state.user.email, local.user.email);
  assert.deepEqual(plain(result.state.ganttV2.ui), local.ganttV2.ui);
  assert.deepEqual(plain(result.state.ganttV2.expanded), local.ganttV2.expanded);
  assert.deepEqual(plain(result.state.auditLog), remote.auditLog);
  assert.deepEqual(plain(result.state.globalState), remote.globalState);
  assert.deepEqual(plain(result.state.gantt.hoursByDay), remote.gantt.hoursByDay);
  assert.equal(result.state.capacity.updatedAt, "server");
  assert.equal(result.state.gantt.customSetting, "keep");
});

test("an unchanged total keeps its source, even with no department breakdown", () => {
  const base = fixture();
  base.projects.byId.P1.deptHours = {};
  base.projects.byId.P1.needHours = 350;
  base.projects.deptHours = base.projects.deptHours.filter(row => row.projectId !== "P1");
  const local = copy(base), remote = copy(base);
  local.projects.byId.P1.status = "Gereed";
  remote.projects.byId.P2.name = "Servernaam";
  assert.equal(merge(base, local, remote).state.projects.byId.P1.needHours, 350);
});

test("an independent total-only edit conflicts with concurrent hours changes", () => {
  const base = fixture(), local = copy(base), remote = copy(base);
  changeHours(local, "P1", "Engineering", 30);
  remote.projects.byId.P1.needHours = 999;
  const result = merge(base, local, remote);
  assert.equal(result.ok, false);
  assert.ok(result.conflicts.some(value => value.path === "/projects/byId/P1/needHours"));
});

test("conflicting duplicate hours representations do not overwrite either source", () => {
  const base = fixture(), local = copy(base), remote = copy(base);
  local.projects.byId.P1.deptHours.Engineering = 30;
  remote.projects.deptHours[0].hours = 40;
  const result = merge(base, local, remote);
  assert.equal(result.ok, false);
  assert.ok(result.conflicts.some(value => value.path === "/projects/byId/P1/deptHours"));
});

test("maps-only and rows-only datasets recompute only affected project totals", () => {
  for(const source of ["map", "rows"]){
    const base = fixture();
    if(source === "map") delete base.projects.deptHours;
    else for(const value of Object.values(base.projects.byId)) delete value.deptHours;
    base.projects.byId.P2.needHours = 999;
    const local = copy(base), remote = copy(base);
    if(source === "map") local.projects.byId.P1.deptHours.Engineering = 30;
    else local.projects.deptHours[0].hours = 30;
    const result = merge(base, local, remote);
    assert.equal(result.ok, true, JSON.stringify(result.conflicts));
    assert.equal(result.state.projects.byId.P1.needHours, 80);
    assert.equal(result.state.projects.byId.P2.needHours, 999);
  }
});

test("merge and projection leave inputs unchanged and outputs have no shared references", () => {
  const base = fixture(), local = copy(base), remote = copy(base);
  changeHours(local, "P1", "Engineering", 30);
  changeHours(remote, "P2", "Productie", 60);
  const before = JSON.stringify([base, local, remote]);
  const result = merge(base, local, remote);
  project(local).projects.byId.P1.status = "Modified output";
  result.state.projects.byId.P1.name = "Modified merged output";
  result.state.ui.lastApp = "Modified session output";
  assert.equal(JSON.stringify([base, local, remote]), before);
  assert.equal(equal({ a:1, b:{ c:2 } }, { b:{ c:2 }, a:1 }), true);
});

test("missing basis, unsafe keys, accessors and non-JSON input fail closed", () => {
  assert.equal(merge(null, fixture(), fixture()).ok, false);
  for(const key of ["__proto__", "constructor", "prototype"]){
    const unsafe = JSON.parse(`{"safe":{"${key}":{"polluted":true}}}`);
    const result = merge({}, unsafe, {});
    assert.equal(result.ok, false);
    assert.match(result.conflicts[0].path, new RegExp(key));
  }
  assert.equal({}.polluted, undefined);
  let getterCalled = false;
  const accessor = {};
  Object.defineProperty(accessor, "unsafe", { enumerable:true, get(){ getterCalled = true; return 42; } });
  assert.equal(merge({}, accessor, {}).ok, false);
  assert.equal(getterCalled, false);
  assert.equal(merge({}, { amount:NaN }, {}).ok, false);
  const sparse = new Array(2); sparse[1] = "only-last";
  assert.equal(merge({}, { rows:sparse }, {}).ok, false);
  const cyclic = {}; cyclic.loop = cyclic;
  assert.equal(merge({}, cyclic, {}).ok, false);
});
