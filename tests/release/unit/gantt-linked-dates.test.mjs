import assert from "node:assert/strict";
import test from "node:test";
import "../../../js/core/gantt-r02-engine.js";

const engine = globalThis.CWS_GanttR02;
const day = n => "2026-12-" + String(n).padStart(2, "0");
const weekday = iso => ![0, 6].includes(new Date(iso + "T00:00:00Z").getUTCDay());
const range = (first, last, days) => ({
  start:day(first), end:day(last), workdays:days, explicitRange:true
});
const project = () => ({
  rows:[
    {id:"P", name:"Productie", duration:5},
    {id:"M", name:"Montage", duration:3, predecessor:"PFS", manualHours:56},
    {id:"D", name:"Gereed", milestone:true, predecessor:"MFS"},
    {id:"X", name:"Losse taak", duration:1, locked:true}
  ],
  sched:{P:range(11,17,5), M:range(14,16,3), D:range(17,17,0), X:range(7,7,1)}
});
const apply = (model, ids=["P"], calendar=weekday) => engine.rescheduleSuccessors(model,ids,calendar);

test("A bar move pushes only linked successors, just as a manual recalculation would", () => {
  const model=project(), before=structuredClone(model);
  const result=apply(model);
  assert.equal(result.ok,true);
  assert.deepEqual([...result.moved],[["M",range(18,22,3)],["D",range(23,23,0)]]);
  const manual=engine.recalculate(model,weekday);
  assert.equal(manual.ok,true);
  assert.deepEqual({...model.sched,...Object.fromEntries(result.moved)},manual.model.sched);
  assert.deepEqual(model,before);
});

test("Extending production respects company holidays and weekends", () => {
  const model=project();
  model.sched.P=range(7,17,9);
  const result=apply(model,["P"],iso=>weekday(iso)&&iso!==day(18));
  assert.deepEqual([...result.moved],[["M",range(21,23,3)],["D",range(24,24,0)]]);
});

test("Existing slack and manual hour corrections survive an earlier predecessor", () => {
  const model=project();
  model.sched.P=range(7,10,4);
  model.rows[1].dailyHoursOverrides={[day(15)]:6};
  model.rows[1].locked=true;
  assert.equal(apply(model).moved.size,0);
  assert.deepEqual(model.rows[1].dailyHoursOverrides,{[day(15)]:6});
});

test("An edited group is never shifted twice and an earlier manual start keeps its link", () => {
  const model=project();
  model.sched.M=range(18,22,3);
  assert.deepEqual([...apply(model,["P","M"]).moved],[["D",range(23,23,0)]]);
  model.sched.M=range(17,21,3);
  const before=structuredClone(model);
  const result=apply(model,["M"]);
  assert.equal(result.ok,true);
  assert.deepEqual(result.warnings,[{id:"M",name:"Montage",start:day(17),earliest:day(18)}]);
  // Follow the chosen end on Monday, not the theoretical end on Tuesday.
  assert.deepEqual([...result.moved],[["D",range(22,22,0)]]);
  assert.deepEqual(model,before);
  assert.equal(engine.recalculate(model,weekday).model.sched.M.start,day(18));
});

test("Multiple manual exceptions including a milestone are warned without changing any selected date", () => {
  const model=project();
  model.sched.D=range(15,15,0);
  const result=apply(model,["M","D"],iso=>weekday(iso)&&iso!==day(18));
  assert.equal(result.ok,true);
  assert.equal(result.moved.size,0);
  assert.deepEqual(result.warnings.map(x=>[x.id,x.start,x.earliest]),[
    ["M",day(14),day(21)],["D",day(15),day(17)]
  ]);
});

test("An early start cannot bypass a locked successor or an invalid calendar date", () => {
  const model=project();
  model.rows[2].locked=true;
  model.sched.D=range(15,15,0);
  assert.equal(apply(model,["M"]).reason,"locked");
  model.sched.M=range(12,16,3);
  assert.equal(apply(model,["M"]).ok,false);
});

test("Locked or started successors reject the entire move, even at the end of a chain", () => {
  for (const [field,value,reason] of [["locked",true,"locked"],["progress",10,"started"],["status","Gereed","started"]]){
    const model=project();
    model.rows[2][field]=value;
    const before=structuredClone(model);
    const result=apply(model);
    assert.equal(result.ok,false);
    assert.equal(result.reason,reason);
    assert.equal(result.moved,undefined);
    assert.deepEqual(model,before);
  }
});

test("Relations, positive and negative lag, and multiple predecessors use working days", () => {
  for(const [relation,start] of [["PSS+2",15],["PFF",15],["PSF+4",15],["PFS-1",17],["PSS+2;XFS+8",18]]){
    const model=project();
    model.rows[1].predecessor=relation;
    assert.equal(apply(model).moved.get("M").start,day(start),relation);
  }
});

test("A phase start uses the earliest child after a change of order", () => {
  const model=project();
  model.rows.unshift({id:"F",type:"summary",level:0});
  model.rows[1].level=1;
  model.rows.splice(2,0,{id:"Q",duration:1,level:1});
  model.sched.Q=range(10,10,1);
  model.rows[3].predecessor="FSS+3";
  assert.equal(apply(model).moved.get("M").start,day(15));
});

test("Circular dependencies do not yield a partial patch", () => {
  const model=project();
  model.rows[0].predecessor="DFS";
  const result=apply(model);
  assert.equal(result.ok,false);
  assert.match(result.errors[0],/Circulaire/);
  assert.equal(result.moved,undefined);
});
