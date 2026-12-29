/* Same-origin SheetJS CE worker. Only new value cells are generated. No
   formulas, external links, VBA, or workbook content from a source file. */
'use strict';
importScripts('./xlsx.full.min.js?v=0.20.3');
const check=ok=>{if(!ok)throw Error('WORKBOOK_INVALID');};
function template(bytes,macro){
  const archive=XLSX.CFB.read(new Uint8Array(bytes),{type:'array'});
  const types=XLSX.CFB.find(archive,'[Content_Types].xml');
  const before=macro?'application/vnd.ms-excel.sheet.macroEnabled.main+xml':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml';
  const after=macro?'application/vnd.ms-excel.template.macroEnabled.main+xml':'application/vnd.openxmlformats-officedocument.spreadsheetml.template.main+xml';
  const xml=new TextDecoder().decode(types.content);
  check(xml.includes(before));
  types.content=new TextEncoder().encode(xml.replace(before,after));
  types.size=types.content.length;
  return pack(archive);
}
// ODF requires the mimetype to be the first entry, stored without compression.
// Repack the small, fixed list of files produced by this worker only.
async function pack(zip){
  const chunks=[],directory=[];
  let offset=0;
  const table=Uint32Array.from({length:256},(_,n)=>{
    for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;
    return n;
  });
  const num=(count,value)=>{
    const a=new Uint8Array(count),v=new DataView(a.buffer);
    if(count===2)v.setUint16(0,value,true);else v.setUint32(0,value,true);
    return a;
  };
  const short=n=>num(2,n),long=n=>num(4,n);
  const names=zip.FullPaths.filter(name=>name.startsWith('Root Entry/')&&!name.endsWith('/')&& !name.includes('\x01'))
    .map(name=>name.slice('Root Entry/'.length)).sort((a,b)=>Number(b==='mimetype')-Number(a==='mimetype'));
  for(const name of names){
    const content=XLSX.CFB.find(zip,'/'+name)?.content;
    check(content instanceof Uint8Array);
    let crc=0xffffffff;
    for(const octet of content)crc=table[(crc^octet)&255]^(crc>>>8);
    let body=content,method=0;
    if(name!=='mimetype'&&typeof CompressionStream!=='undefined'){
      try{
        const stream=new Blob([content]).stream().pipeThrough(new CompressionStream('deflate-raw'));
        const smaller=new Uint8Array(await new Response(stream).arrayBuffer());
        if(smaller.length<content.length&&content.length<=smaller.length*145){body=smaller;method=8;}
      }catch{ /* Stored ZIP entries are supported on older browsers. */ }
    }
    const label=new TextEncoder().encode(name);
    const fields=[short(20),short(0),short(method),short(0),short(33),long(~crc),long(body.length),
      long(content.length),short(label.length),short(0)];
    chunks.push(long(0x04034b50),...fields,label,body);
    directory.push(long(0x02014b50),short(20),...fields,short(0),short(0),short(0),long(0),long(offset),label);
    offset+=30+label.length+body.length;
  }
  const size=directory.reduce((sum,p)=>sum+p.length,0);
  return new Blob([...chunks,...directory,long(0x06054b50),short(0),short(0),short(names.length),short(names.length),
    long(size),long(offset),short(0)]).arrayBuffer();
}
// Some external BIFF12 consumers only recognise cells carrying explicit
// column numbers. Expand BrtShort* to BrtCell* in our single generated sheet.
// Only the worksheet data section is changed. All shared strings remain typed.
function binaryWorkbook(bytes){
  const archive=XLSX.CFB.read(new Uint8Array(bytes),{type:'array'});
  const part=XLSX.CFB.find(archive,'/xl/worksheets/sheet1.bin');
  const src=part.content,view=new DataView(src.buffer,src.byteOffset,src.byteLength);
  const out=new Uint8Array(src.length*2),data=new DataView(out.buffer);
  let i=0,at=0,body=false,column=-1;
  function integer(max){
    let value=0;
    for(let n=0;n<max;n++){
      check(i<src.length);
      const b=src[i++];
      value+=(b&127)*Math.pow(128,n);
      if(!(b&128))return value;
    }
    throw Error('WORKBOOK_INVALID');
  }
  while(i<src.length){
    const from=i,kind=integer(2),size=integer(4),end=i+size;
    check(end<=src.length);
    if(kind===145)body=true;
    if(kind===146)body=false;
    if(body&&kind===0)column=-1;
    if(body&&kind>=1&&kind<=7)column=view.getUint32(i,true);
    if(body&&kind>=12&&kind<=18){
      check(column>=0&&size>=4&&size+4<128);
      out[at++]=kind-11;out[at++]=size+4;
      data.setUint32(at,++column,true);at+=4;
      out.set(src.subarray(i,end),at);at+=size;
    }else{
      out.set(src.subarray(from,end),at);at+=end-from;
    }
    i=end;
  }
  part.content=out.slice(0,at);part.size=at;
  return pack(archive);
}
async function write({format,table}){
  check(XLSX.version==='0.20.3'&&['xlsx','xlsm','xltx','xltm','xls','xlsb','ods','fods','xml'].includes(format));
  const book=XLSX.utils.book_new();
  const sheet=XLSX.utils.aoa_to_sheet(table);
  // ISO text remains portable in ODF and SpreadsheetML. Native Excel receives
  // true date-only numeric cells, calculated in UTC with the Excel leap offset.
  if(!['ods','fods','xml'].includes(format)){
    for(let row=2;row<=table.length;row++)for(const col of ['G','H']){
      const cell=sheet[col+row],date=cell?.v;
      if(typeof date!=='string'||!/^\d{4}-\d\d-\d\d$/.test(date)||date<'1900-01-01')continue;
      const serial=Date.parse(date+'T00:00:00Z')/86400000+25569-(date<'1900-03-01'?1:0);
      check(Number.isInteger(serial));sheet[col+row]={v:serial,t:'n',z:'yyyy-mm-dd'};
    }
  }
  sheet['!cols']=[14,20,36,19,40,26,15,15,15,14,24,21,21,22,50,14].map(wch=>({wch}));
  if(['xlsx','xlsm','xltx','xltm','xlsb'].includes(format))sheet['!autofilter']={ref:sheet['!ref']};
  XLSX.utils.book_append_sheet(book,sheet,'Gantt');
  const bookType=({xltx:'xlsx',xltm:'xlsm',xml:'xlml'})[format]||format;
  const result=XLSX.write(book,{bookType,type:'array',compression:format!=='ods',bookSST:true});
  if(format==='xltx'||format==='xltm')return template(result,format==='xltm');
  if(format==='ods')return pack(XLSX.CFB.read(new Uint8Array(result),{type:'array'}));
  if(format==='xlsb')return binaryWorkbook(result);
  return result;
}
self.onmessage=async({data})=>{
  try{
    const out=await write(data);
    const buffer=out instanceof ArrayBuffer?out:new Uint8Array(out).buffer;
    self.postMessage(buffer,[buffer]);
  }catch{self.postMessage(null);}
};
