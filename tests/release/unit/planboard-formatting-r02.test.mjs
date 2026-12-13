import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const window={};
runInNewContext(await readFile(new URL('../../../js/core/planboard-fields.js',import.meta.url),'utf8'),{window,URL});
const f=window.CWSBoardFields;

test('priority, actual values, dates and explicit ranges drive formats without changing cells',()=>{
  const columns=[{id:'state'},{id:'cost'},{id:'due'}],rows=[{id:'r1',cells:{state:{text:'Open',style:{fontSize:18,verticalAlign:'bottom'}},cost:'12,5',due:'12-12-2026'}},{id:'r2',cells:{state:'Open',cost:'',due:'31-02-2026'}}];
  const doc={columns,rows,conditionalFormats:[
    {columns:['state'],rows:['r1'],operator:'equals',value:'open',style:{color:'#ffcccc'}},
    {columns:['state'],operator:'not-empty',value:'',style:{color:'#ccffcc'}},
    {columns:['cost'],operator:'greater-than',value:'10',style:{bold:true}},
    {columns:['due'],operator:'before-today',value:'',style:{color:'#ffff00'}}
  ]};
  const before=JSON.stringify(doc),read=f.styleReader(doc,undefined,new Date(2026,11,13));
  assert.equal(read(rows[0],'state').color,'#ffcccc');
  assert.equal(read(rows[0],'state').fontSize,18);
  assert.equal(read(rows[0],'state').verticalAlign,'bottom');
  assert.equal(read(rows[1],'state').color,'#ccffcc');
  assert.equal(read(rows[0],'cost').bold,true);
  assert.equal(read(rows[1],'cost').bold,undefined);
  assert.equal(read(rows[0],'due').color,'#ffff00');
  assert.equal(read(rows[1],'due').color,undefined);
  assert.equal(JSON.stringify(doc),before);
});

test('style output never creates arbitrary CSS and monochrome printing removes both colours',()=>{
  const style={font:'Arial',fontSize:18,verticalAlign:'middle',bold:false,color:'#ABCDEF',textColor:'#123456',background:'url(https://attacker.test)',align:'right;color:red'};
  assert.equal(f.styleCss(style),'font-family:Arial;font-size:18pt;vertical-align:middle;font-weight:normal;background-color:#abcdef;color:#123456');
  assert.equal(f.styleCss(style,{colours:false}),'font-family:Arial;font-size:18pt;vertical-align:middle;font-weight:normal');
  assert.equal(f.styleCss({font:'Arial;display:none',fontSize:1e10,verticalAlign:'javascript:1',color:'red'}),'');
});
