import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
const window={};
runInNewContext(await readFile(new URL('../../../js/core/planboard-fields.js',import.meta.url),'utf8'),{window,URL});
const {formula, formulaText, reader, safeLink}=window.CWSBoardFields;
const cols=()=>['qty','price','total','net'].map(id=>({id,name:id}));
const row={id:'r',cells:{qty:'2',price:{text:'7,5'},total:'previous text'}};

test('row arithmetic uses stable column IDs across reorder, removal and reload',()=>{
  const columns=cols();
  columns[2].formula=formula('=A*B',columns);
  columns[3].formula=formula('=-(C+1,5)/(-3)',columns);
  const read=reader({columns});
  assert.equal(read(row,'net'),'5.5');
  const reordered=structuredClone([columns[2],columns[3],columns[1],columns[0]]);
  assert.equal(formulaText(reordered[0].formula,reordered),'=D*C');
  assert.equal(reader({columns:reordered})(row,'net'),'5.5');
  assert.equal(reader({columns:reordered.slice(0,3)})(row,'total'),'#REF!');
  assert.equal(row.cells.total,'previous text');
});

test('blanks, nonnumeric cells, cycles, and division by zero give deterministic row results',()=>{
  const columns=cols();
  columns[2].formula=formula('=A*B',columns);
  columns[3].formula=formula('=C/A',columns);
  const read=reader({columns});
  assert.equal(read({cells:{}},'net'),'#DIV/0!');
  assert.equal(read({cells:{qty:'2 hosts', price:'3'}},'total'),'#VALUE!');
  columns[0].formula=formula('=D',columns);
  assert.equal(reader({columns})(row,'net'),'#CYCLE!');
  assert.equal(read({cells:{qty:'=A*B'}},'qty'),'=A*B');
});

test('only bounded arithmetic expressions and absolute HTTP(S) links are accepted',()=>{
  for(const expr of ['=1 2','=unknown+1','=A[0]','=A(3)','=1+'.repeat(100),'=fetch("x")','=A**B','=A//3','=(1+2']) {
    assert.throws(()=>formula(expr,cols()));
  }
  assert.equal(safeLink('https://example.test/a?b=1&c=2'),'https://example.test/a?b=1&c=2');
  for(const href of ['javascript:1','data:,abc','//example.test','https://user@example.test','relative/path','https://x.test/\nabc']) assert.equal(safeLink(href),'');
});

test('combining compares whole cells, supports removal, and keeps sparse rows and formulas intact',()=>{
  const {combineCells}=window.CWSBoardFields;
  const columns=cols();
  columns[2].formula=formula('=A*B',columns);
  const base={columns,rows:[structuredClone(row),{id:'s',cells:{}}]};
  const here=structuredClone(base), there=structuredClone(base);
  delete here.rows[0].cells.qty;
  there.rows[0].cells.price.style={bold:true};
  there.rows[1].cells.net={text:'drawing',href:'https://example.test/plan'};
  const result=combineCells(base,here,there);
  assert.equal(Object.hasOwn(result.rows[0].cells,'qty'),false);
  assert.equal(result.rows[0].cells.price.style.bold,true);
  assert.equal(result.rows[1].cells.net.href,'https://example.test/plan');
  assert.equal(reader(result)(result.rows[0],'total'),'0');
  assert.equal(reader(there)(there.rows[0],'total'),'15');
  assert.equal(here.rows[0].cells.price.style,undefined);
  here.rows[0].cells.price.text='4';
  assert.equal(combineCells(base,here,there),null);
});

test('same-cell changes, covered cells, assignments and structure changes never qualify for combining',()=>{
  const {combineCells}=window.CWSBoardFields;
  const base={columns:cols(),rows:[structuredClone(row),{id:'s',cells:{}}],merges:[{rows:['r'],columns:['total','net']}]};
  const here=structuredClone(base), there=structuredClone(base);
  here.rows[0].cells.qty='4';
  there.rows[0].cells.price.text='5';
  for(const change of [
    d=>{d.rows[0].cells.qty='4';},
    d=>{d.rows[0].cells.net='covered';},
    d=>{d.rows[0].assignmentId='N01';},
    d=>{d.columns[2].formula=formula('=A*B',d.columns);},
    d=>{d.rows.reverse();},
    d=>{d.columns.reverse();},
    d=>{d.merges=[];},
    d=>{d.frozenRow='r';}
  ]){
    const altered=structuredClone(there);
    change(altered);
    assert.equal(combineCells(base,here,altered),null);
    assert.equal(combineCells(base,altered,here),null);
  }
});
