import {test} from 'node:test';
import assert from 'node:assert/strict';
import '../../../js/core/planning-calendar-model.js';
import '../../../js/core/dayplanning_model.js';
import {dayPlanningB0,DAYPLANNING_DATE} from '../helpers/dayplanning-fixture.mjs';
const C=globalThis.CWSPlanningCalendarModel,M=globalThis.CWS_DayPlanningModel;
const rule=(start,end,mode,extra={})=>({id:mode+start,start,end,mode,...extra});
test('department and own resource calendars combine intervals, keep breaks, and never alter assignments or source rows',()=>{
 let state=dayPlanningB0();const original=structuredClone(state);state=C.apply(state,{kind:'department',id:'PR',config:{intervals:[{start:'07:00',end:'11:00'}]}});state=C.apply(state,{kind:'resource',id:'JAN',config:{rules:[rule(DAYPLANNING_DATE,DAYPLANNING_DATE,'interval',{intervals:[{start:'10:00',end:'12:00'}]})]}});const available=M.availability(state,'JAN',DAYPLANNING_DATE);assert.equal(available.hours,1);assert.deepEqual(available.intervals,[{start:'10:00',end:'11:00'}]);
 for(const field of ['projects','ganttV2','planningAssignments','resources'])assert.deepEqual(state[field],original[field]);assert.deepEqual(state.settings.tables,original.settings.tables);
});
test('specific dates override broader periods inside one calendar while company and department closures cannot be reopened by another',()=>{
 let state=dayPlanningB0();state=C.apply(state,{kind:'resource',id:'JAN',config:{rules:[rule('2026-12-01','2026-12-31','closed'),rule(DAYPLANNING_DATE,DAYPLANNING_DATE,'hours',{hours:3})]}});assert.equal(M.availability(state,'JAN',DAYPLANNING_DATE).hours,3);
 state=C.apply(state,{kind:'department',id:'PR',config:{rules:[rule(DAYPLANNING_DATE,DAYPLANNING_DATE,'closed')]}});assert.equal(M.availability(state,'JAN',DAYPLANNING_DATE).hours,0);
 state.settings.planningCalendars.departments.PR={weekly:{},intervals:[],rules:[]};state.settings.calendar.overrides[DAYPLANNING_DATE]=true;assert.equal(M.availability(state,'JAN',DAYPLANNING_DATE).hours,0);
});
test('machine and equipment calendars use the same exact day and period contract and preserve unknown effort',()=>{
 let state=dayPlanningB0();for(const id of ['LB1','KLEMMEN'])state=C.apply(state,{kind:'resource',id,config:{rules:[rule('2026-12-07','2026-12-09','hours',{hours:2})]}});assert.equal(M.availability(state,'LB1',DAYPLANNING_DATE).hours,2);assert.equal(M.availability(state,'KLEMMEN',DAYPLANNING_DATE).hours,2);
 state.resources.byId.UNKNOWN={id:'UNKNOWN',name:'Nog geen rooster',type:'machine',active:true,dept:'PR'};state.resources.order.push('UNKNOWN');state=C.apply(state,{kind:'department',id:'PR',config:{intervals:[{start:'07:00',end:'11:00'}]}});assert.equal(M.availability(state,'UNKNOWN',DAYPLANNING_DATE).hours,null);assert.equal(M.availability(state,'UNKNOWN',DAYPLANNING_DATE).hoursKnown,false);
});
test('invalid targets, duplicate periods, reversed dates and unknown hours are blocked before mutating data',()=>{
 const state=dayPlanningB0(),before=JSON.stringify(state);assert.throws(()=>C.apply(state,{kind:'resource',id:'missing',config:{}}),/TARGET/);assert.throws(()=>C.normalize({rules:[rule('2026-12-08','2026-12-07','closed')]}),/DATE/);assert.throws(()=>C.normalize({rules:[rule(DAYPLANNING_DATE,DAYPLANNING_DATE,'hours',{hours:null})]}),/HOURS/);assert.throws(()=>C.normalize({rules:[rule(DAYPLANNING_DATE,DAYPLANNING_DATE,'closed'),rule(DAYPLANNING_DATE,DAYPLANNING_DATE,'hours',{hours:2})]}),/DUPLICATE/);assert.equal(JSON.stringify(state),before);
});

test('project-scoped calendars retain availability but remove unrelated scopes and private exception labels',()=>{
 let state=dayPlanningB0();for(const id of ['PR','ENG'])state=C.apply(state,{kind:'department',id,config:{rules:[rule(DAYPLANNING_DATE,DAYPLANNING_DATE,'closed',{label:'Private '+id})]}});for(const id of ['JAN','LB1'])state=C.apply(state,{kind:'resource',id,config:{rules:[rule(DAYPLANNING_DATE,DAYPLANNING_DATE,'hours',{hours:2,label:'Private '+id})]}});assert.equal(C.validateState(state),true);const projected=C.project(state.settings.planningCalendars,{departmentIds:['PR'],resourceIds:['JAN']});assert.deepEqual(Object.keys(projected.departments),['PR']);assert.deepEqual(Object.keys(projected.resources),['JAN']);assert.equal(projected.departments.PR.rules[0].label,'Niet beschikbaar');assert.equal(JSON.stringify(projected).includes('Private'),false);const copy=structuredClone(state);copy.settings.planningCalendars=projected;assert.equal(M.availability(copy,'JAN',DAYPLANNING_DATE).hours,M.availability(state,'JAN',DAYPLANNING_DATE).hours);
 state.settings.planningCalendars.resources.JAN.rules[0].hours=null;assert.throws(()=>C.validateState(state),/HOURS/);
});

test('calendar authored controls have explicit English and German labels',async()=>{
 const {readFile}=await import('node:fs/promises'),vm=await import('node:vm'),catalog={};const source=await readFile(new URL('../../../js/core/planning-calendars.js',import.meta.url),'utf8');
 for(const name of ['locale-catalog.js','smart-import-locale.js','planning-calendars.js'])vm.runInNewContext(await readFile(new URL('../../../js/core/'+name,import.meta.url),'utf8'),{window:{CWSLocale:{register(entries){Object.assign(catalog,entries);}}}});
 const labels=new Set([...source.matchAll(/\bt\('([^']+)'\)/g)].map(match=>match[1]));for(const label of ['Maandag','Dinsdag','Woensdag','Donderdag','Vrijdag','Zaterdag','Zondag','Van','Tot','Omschrijving','Soort','Kalender','Sluiten','Verwijderen','Opslaan','Niet werkbaar','Beschikbare uren','Werktijd'])labels.add(label);
 for(const label of labels)for(const language of ['en','de'])assert.equal(typeof catalog[label]?.[language],'string',language+': '+label);
});
