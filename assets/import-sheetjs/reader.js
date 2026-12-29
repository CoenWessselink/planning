/* Dedicated, same-origin worker. SheetJS Community Edition 0.20.3, Apache 2.0.
   Upstream distribution: https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz
   Only cell values and worksheet metadata leave this worker. */
'use strict';
importScripts('./xlsx.full.min.js?v=0.20.3');
const fail=key=>{throw Error(key);};
function readValue(cell,date1904,notes){
  if(cell.t==='e'||cell.f&&cell.v==null)fail('error');
  if(cell.t==='z'||cell.v==null)return '';
  if(cell.t==='b')return !!cell.v;
  if(cell.t!=='n')return String(cell.v);
  const v=cell.v;
  if(!Number.isFinite(v))fail('error');
  if(cell.z&&XLSX.SSF.is_date(cell.z)){
    const mask=cell.z.replace(/"[^"]*"|\[[^\]]*\]|\\./g,'');
    if(!/[yd]/i.test(mask))return cell.w||String(v);
    const d=XLSX.SSF.parse_date_code(v,{date1904});
    if(!d||!d.d)fail('error');
    if(d.H||d.M||d.S||d.u)notes.add('time');
    return [String(d.y).padStart(4,'0'),String(d.m).padStart(2,'0'),String(d.d).padStart(2,'0')].join('-');
  }
  if(/^0\d+$/.test(cell.w)&&Number(cell.w)===v)return cell.w;
  if(/%$/.test(cell.w||'')&&cell.z?.includes('%'))return Number((v*100).toPrecision(14))+'%';
  return v;
}
function read({buffer,type,bounds}){
  if(XLSX.version!=='0.20.3'||buffer.byteLength>bounds.maxFileBytes)fail('invalid');
  const book=XLSX.read(buffer,{type:'array',dense:true,cellNF:true,cellStyles:true,cellDates:false,cellHTML:false,
    bookVBA:false,bookDeps:false,bookFiles:false,cellFormula:true,sheetRows:bounds.maxRowsPerSheet+1});
  if(!book.Workbook||type==='xlsb'&&book.bookType!=='xlsb')fail('invalid');
  const notes=new Set(['cached']), names=book.SheetNames;
  if(names.length>bounds.maxSheets)fail('SOURCE_LIMIT');
  const date1904=Boolean(book.Workbook.WBProps?.date1904);
  let total=0,chars=0;
  const sheets=names.map((name,i)=>{
    const sheet=book.Sheets[name];
    if(!sheet||name.length>256||Object.hasOwn(Object.prototype,name))fail('invalid');
    const hidden=!!book.Workbook.Sheets?.[i]?.Hidden;
    if(hidden||sheet['!cols']?.some(c=>c?.hidden))notes.add('hidden');
    if(sheet['!merges']?.length)notes.add('merged');
    const rows=[],grid=sheet['!data']||[];
    if(sheet['!fullref']||grid.length>bounds.maxRowsPerSheet)fail('SOURCE_LIMIT');
    let width=0;
    for(let r=0;r<grid.length;r++){
      const row=grid[r];
      if(!row)continue;
      if(row.length>bounds.maxColumns)fail('SOURCE_LIMIT');
      const values=[];
      for(let j=0;j<row.length;j++){
        const value=row[j]?readValue(row[j],date1904,notes):'';
        chars+=String(value).length;
        if(chars>16*1024*1024)fail('SOURCE_LIMIT');
        values.push(value);
      }
      if(!values.some(v=>String(v).trim()))continue;
      width=Math.max(width,values.length);
      if(total+(rows.length+1)*width>bounds.maxCells)fail('SOURCE_LIMIT');
      const off=hidden||sheet['!rows']?.[r]?.hidden;
      if(off)notes.add('hidden');
      rows.push({rowNo:r+1,values,...(off?{hidden:true}:{})});
    }
    total+=rows.length*width;
    for(const row of rows)while(row.values.length<width)row.values.push('');
    return {name,rows,sourceType:type};
  });
  if(!total)fail('invalid');
  return {sheets,notes:[...notes]};
}
self.onmessage=({data})=>{
  try{self.postMessage(read(data));}
  catch(e){self.postMessage({error:['error','SOURCE_LIMIT'].includes(e.message)?e.message:'invalid'});}
};
