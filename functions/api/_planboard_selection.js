import '../../js/core/planboard-fields.js';
import { httpError } from './_shared.js';
import { byteLength } from './_validation.js';

function reject(){
  throw httpError('Controleer de geselecteerde cellen van deze bordversie.',400,'BOARD_SELECTION_INVALID');
}

// Coordinates refer to the immutable saved version. An explicit column list
// for each row keeps non-contiguous Ctrl selections sparse, including gaps.
export function freezeSelection(document,selection){
  if(!Array.isArray(selection)||!selection.length||selection.length>document.rows.length)reject();
  const read=globalThis.CWSBoardFields.reader(document);
  const covered=new Map(), columns=new Set(), rows=[];
  for(const merge of document.merges||[]){
    for(const row of merge.rows){
      if(!covered.has(row))covered.set(row,new Set());
      for(const col of merge.columns){
        if(row!==merge.rows[0]||col!==merge.columns[0])covered.get(row).add(col);
      }
    }
  }
  let previous=-1, count=0;
  for(const entry of selection){
    if(typeof entry!=='string'||entry.length>1024||!/^\d{1,4}:\d{1,3}(,\d{1,3})*$/.test(entry))reject();
    const [index,values]=entry.split(':'), row=document.rows[Number(index)];
    if(Number(index)<=previous||!row||row.hidden)reject();
    previous=Number(index);
    const cells={};
    let last=-1;
    for(const colIndex of values.split(',').map(Number)){
      const col=document.columns[colIndex];
      if(!col||col.hidden||last>=colIndex||covered.get(row.id)?.has(col.id))reject();
      last=colIndex;
      columns.add(colIndex);
      const value=Object.hasOwn(row.cells,col.id)?row.cells[col.id]:null;
      // Preserve formula results only. Never copy href, refs, comments,
      // assignment IDs, style objects or application-specific fields.
      cells[colIndex]=col.formula?read(row,col.id):globalThis.CWSBoardFields.text(value);
      count++;
    }
    rows.push({id:'r'+rows.length,cells});
  }
  const order=[...columns].sort((a,b)=>a-b);
  const publicColumns=order.map((index,i)=>({id:'c'+i,name:document.columns[index].name}));
  const ids=new Map(order.map((index,i)=>[String(index),publicColumns[i].id]));
  for(const row of rows)row.cells=Object.fromEntries(Object.entries(row.cells).map(([k,v])=>[ids.get(k),v]));
  const snapshot=JSON.stringify({view:document.view,columns:publicColumns,rows});
  if(byteLength(snapshot)>1000000)reject();
  return {snapshot,count};
}
