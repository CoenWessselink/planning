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
