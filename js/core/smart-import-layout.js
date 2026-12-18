/* Explicit source-region transforms. Preserve original cell coordinates and never infer task meaning. */
(function(root){
  'use strict';
  const clone=value=>value===undefined?undefined:JSON.parse(JSON.stringify(value));
  const present=value=>value!==null&&value!==undefined&&String(value).trim()!=='';
  const limits={rows:10000,columns:512,cells:500000};
  function dimensions(sheet){
    if(!sheet||!Array.isArray(sheet.rows)||sheet.rows.length>limits.rows)throw Error('SOURCE_LIMIT');
    const rows=Math.max(0,...sheet.rows.map(r=>Number(r.rowNo)||0)),columns=Math.max(0,...sheet.rows.map(r=>r.values?.length||0));
    if(rows>limits.rows||columns>limits.columns||rows*columns>limits.cells)throw Error('SOURCE_LIMIT');return {rows,columns};
  }
  function bands(numbers){const groups=[];for(const value of [...new Set(numbers)].sort((a,b)=>a-b)){const last=groups.at(-1);if(last&&last.at(-1)===value-1)last.push(value);else groups.push([value]);}return groups;}
  function regions(sheet){
    dimensions(sheet);const rows=sheet.rows.filter(row=>(row.values||[]).some(present));
    const result=[];
    for(const band of bands(rows.map(row=>row.rowNo))){
      const members=rows.filter(row=>row.rowNo>=band[0]&&row.rowNo<=band.at(-1));
      for(const columns of bands(members.flatMap(row=>row.values.flatMap((v,column)=>present(v)?[column]:[])))){
        const used=members.filter(row=>columns.some(column=>present(row.values[column])));if(!used.length)continue;
        result.push({rowStart:used[0].rowNo,rowEnd:used.at(-1).rowNo,columnStart:columns[0],columnEnd:columns.at(-1),nonemptyCells:used.reduce((n,row)=>n+columns.filter(column=>present(row.values[column])).length,0),proposal:true});
      }
    }
    return result;
  }
  function transform(sheet,range={}){
    const size=dimensions(sheet),rowStart=range.rowStart??1,rowEnd=range.rowEnd??size.rows,columnStart=range.columnStart??0,columnEnd=range.columnEnd??size.columns-1;
    if(!Number.isInteger(rowStart)||!Number.isInteger(rowEnd)||!Number.isInteger(columnStart)||!Number.isInteger(columnEnd)||rowStart<1||rowEnd<rowStart||rowEnd>size.rows||columnStart<0||columnEnd<columnStart||columnEnd>=size.columns)throw Error('SOURCE_REGION_INVALID');
    const transposed=range.transpose===true,byRow=new Map(sheet.rows.map(row=>[row.rowNo,row]));
    const cells=[];
    for(let row=rowStart;row<=rowEnd;row++)for(let column=columnStart;column<=columnEnd;column++){
      const original=byRow.get(row),previous=original?.sourceCellRefs?.[column];
      cells.push({row:transposed?column-columnStart+1:row-rowStart+1,column:transposed?row-rowStart:column-columnStart,value:clone(original?.values?.[column]??''),ref:previous||{file:sheet.sourceFile||'',sheet:sheet.originalName||sheet.name,row,column},box:clone(original?.sourceBoxes?.[column]),rasterBox:clone(original?.rasterBoxes?.[column]),confidence:original?.ocrConfidence?.[column],reviewed:original?.ocrReviewed?.includes(column)||false,required:original?.ocrReviewRequired?.includes(column)||false});
    }
    const rows=Array.from({length:transposed?columnEnd-columnStart+1:rowEnd-rowStart+1},(_,i)=>({rowNo:i+1,values:[],sourceCellRefs:{},sourceBoxes:{},rasterBoxes:{},ocrConfidence:{},ocrReviewed:[],ocrReviewRequired:[]}));
    for(const cell of cells){const row=rows[cell.row-1];row.values[cell.column]=cell.value;row.sourceCellRefs[cell.column]=clone(cell.ref);if(cell.box)row.sourceBoxes[cell.column]=cell.box;if(cell.rasterBox)row.rasterBoxes[cell.column]=cell.rasterBox;if(cell.confidence!==undefined)row.ocrConfidence[cell.column]=cell.confidence;if(cell.reviewed)row.ocrReviewed.push(cell.column);if(cell.required)row.ocrReviewRequired.push(cell.column);}
    const styleCells=(sheet.styleCells||[]).map(cell=>({...cell,column:cell.column??cell.col})).filter(cell=>cell.row>=rowStart&&cell.row<=rowEnd&&cell.column>=columnStart&&cell.column<=columnEnd).map(cell=>{const column=transposed?cell.row-rowStart:cell.column-columnStart;return {...clone(cell),row:transposed?cell.column-columnStart+1:cell.row-rowStart+1,column,col:column};});
    if(sheet.imageId)for(const row of rows)row.imageId=sheet.imageId;
    if(!transposed)for(const row of rows)row.hidden=!!byRow.get(row.rowNo+rowStart-1)?.hidden;
    return {...clone(sheet),name:range.name||sheet.name,originalName:sheet.originalName||sheet.name,rows,styleCells,sourceRange:{rowStart,rowEnd,columnStart,columnEnd,transpose:transposed},warnings:[...(sheet.warnings||[]),'SOURCE_REGION_REVIEW'],headerRow:undefined};
  }
  root.CWSSmartImportLayout=Object.freeze({dimensions,regions,transform,limits:Object.freeze(limits)});
})(typeof window==='undefined'?globalThis:window);
