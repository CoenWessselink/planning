(() => {
  'use strict';
  // Bounded SpreadsheetML interchange. No workbook code, external relation or
  // Excel expression is executed. ZIP data stays in this browser.
  const root=typeof window==='undefined'?globalThis:window, fields=root.CWSBoardFields;
  const NS='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const PACK='http://schemas.openxmlformats.org/package/2006/relationships';
  const MIME='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const limits=Object.freeze({file:8*1024*1024,expanded:16*1024*1024,entries:512,rows:5000,columns:256,cells:60000,document:480000});
  const fail=code=>{throw Object.assign(new Error(code),{code});};
  const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
  const xml=value=>String(value??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
  const xstring=value=>xml(String(value??'').replace(/_(?=x[0-9a-f]{4}_)/gi,'_x005F_').replace(/[\u0000-\u0008\u000b-\u001f\ufffe\uffff]/g,c=>'_x'+c.charCodeAt(0).toString(16).padStart(4,'0')+'_'));
  const unstring=value=>String(value??'').replace(/_x([0-9a-f]{4})_/gi,(_,code)=>String.fromCharCode(parseInt(code,16)));
  const declaration='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const wrap=(tag,body,attrs='')=>declaration+'<'+tag+' xmlns="'+NS+'" '+attrs+'>'+body+'</'+tag+'>';
  const crcTable=Uint32Array.from({length:256},(_,i)=>{let n=i;for(let b=0;b<8;b++)n=(n>>>1)^((n&1)?0xedb88320:0);return n>>>0;});
  function crc(bytes){let n=0xffffffff;for(const byte of bytes)n=crcTable[(n^byte)&255]^(n>>>8);return (n^0xffffffff)>>>0;}
  function join(parts){const out=new Uint8Array(parts.reduce((sum,p)=>sum+p.length,0));let at=0;for(const part of parts){out.set(part,at);at+=part.length;}return out;}
  function header(size){const bytes=new Uint8Array(size),view=new DataView(bytes.buffer);return {bytes,w16:(at,n)=>view.setUint16(at,n,true),w32:(at,n)=>view.setUint32(at,n,true)};}
  function zip(files){
    const local=[],central=[];let offset=0;
    for(const [name,content] of Object.entries(files)){
      const path=enc.encode(name),data=enc.encode(content),sum=crc(data),h=header(30),c=header(46);
      h.w32(0,0x04034b50);h.w16(4,20);h.w16(6,0x800);h.w16(12,33);h.w32(14,sum);h.w32(18,data.length);h.w32(22,data.length);h.w16(26,path.length);
      c.w32(0,0x02014b50);c.w16(4,20);c.w16(6,20);c.w16(8,0x800);c.w16(14,33);c.w32(16,sum);c.w32(20,data.length);c.w32(24,data.length);c.w16(28,path.length);c.w32(42,offset);
      local.push(h.bytes,path,data);central.push(c.bytes,path);offset+=30+path.length+data.length;
    }
    const directory=join(central),end=header(22),count=Object.keys(files).length;
    end.w32(0,0x06054b50);end.w16(8,count);end.w16(10,count);end.w32(12,directory.length);end.w32(16,offset);
    return join([...local,directory,end.bytes]);
  }
  async function archive(input){
    const bytes=input instanceof Uint8Array?input:new Uint8Array(input),view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    if(bytes.length>limits.file)fail('XLSX_TOO_LARGE');
    if(bytes.length<22)fail('XLSX_INVALID');
    let end=-1;
    for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(view.getUint32(i,true)===0x06054b50&&i+22+view.getUint16(i+20,true)===bytes.length){end=i;break;}
    if(end<0||view.getUint16(end+4,true)||view.getUint16(end+6,true))fail('XLSX_INVALID');
    const count=view.getUint16(end+10,true),start=view.getUint32(end+16,true),size=view.getUint32(end+12,true);
    if(!count||count>limits.entries||view.getUint16(end+8,true)!==count||start+size!==end)fail('XLSX_LIMIT');
    const entries=new Map();let at=start,total=0;
    for(let i=0;i<count;i++){
      if(at+46>end||view.getUint32(at,true)!==0x02014b50)fail('XLSX_INVALID');
      const flags=view.getUint16(at+8,true),method=view.getUint16(at+10,true),sum=view.getUint32(at+16,true),compressed=view.getUint32(at+20,true),expanded=view.getUint32(at+24,true);
      const length=view.getUint16(at+28,true),extra=view.getUint16(at+30,true),comment=view.getUint16(at+32,true),offset=view.getUint32(at+42,true);
      if(at+46+length+extra+comment>end||flags&1||![0,8].includes(method)||compressed>limits.file||expanded>limits.expanded)fail('XLSX_LIMIT');
      let name;try{name=dec.decode(bytes.subarray(at+46,at+46+length));}catch{fail('XLSX_INVALID');}
      if(!name||name.includes('\\')||name.startsWith('/')||name.split('/').includes('..')||entries.has(name)||/vbaProject|\.bin$/i.test(name))fail('XLSX_UNSUPPORTED');
      total+=expanded;if(total>limits.expanded)fail('XLSX_LIMIT');
      if(offset+30>start||view.getUint32(offset,true)!==0x04034b50||view.getUint16(offset+8,true)!==method)fail('XLSX_INVALID');
      const body=offset+30+view.getUint16(offset+26,true)+view.getUint16(offset+28,true);
      if(body+compressed>start)fail('XLSX_INVALID');
      entries.set(name,{sum,expanded,method,bytes:bytes.subarray(body,body+compressed)});at+=46+length+extra+comment;
    }
    if(at!==end)fail('XLSX_INVALID');
    const cache=new Map();
    async function read(name){
      if(cache.has(name))return cache.get(name);
      const entry=entries.get(name);if(!entry)return null;
      let value=entry.bytes;
      if(entry.method===8){
        if(typeof DecompressionStream==='undefined')fail('XLSX_BROWSER');
        const reader=new Blob([value]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(),chunks=[];let total=0;
        try{for(;;){const result=await reader.read();if(result.done)break;total+=result.value.length;if(total>entry.expanded||total>limits.expanded){await reader.cancel();fail('XLSX_LIMIT');}chunks.push(result.value);}}catch(error){if(error.code)throw error;fail('XLSX_INVALID');}
        value=join(chunks);
      }
      if(value.length!==entry.expanded||crc(value)!==entry.sum)fail('XLSX_INVALID');
      let source;try{source=dec.decode(value);}catch{fail('XLSX_INVALID');}
      if(/<!DOCTYPE|<!ENTITY/i.test(source))fail('XLSX_UNSUPPORTED');
      cache.set(name,source);return source;
    }
    return {read,names:[...entries.keys()]};
  }
  function documentXml(source){
    if(source===null)fail('XLSX_INVALID');
    const doc=new DOMParser().parseFromString(source,'application/xml');
    if(doc.getElementsByTagName('parsererror').length||doc.getElementsByTagName('*').length>180000)fail('XLSX_INVALID');
    return doc;
  }
  const nodes=(node,name)=>Array.from(node?.getElementsByTagNameNS('*',name)||[]);
  const child=(node,name)=>Array.from(node?.children||[]).find(x=>x.localName===name);
  const attr=(node,name,fallback='')=>node?.getAttribute(name)??fallback;
  const content=node=>unstring(nodes(node,'t').filter(n=>n.parentNode?.localName!=='rPh').map(n=>n.textContent).join(''));
  function part(base,target){
    if(!target||target.includes('\\')||/^[a-z]+:/i.test(target)||target.includes('?')||target.includes('#'))fail('XLSX_INVALID');
    const out=target.startsWith('/')?[]:base.split('/').slice(0,-1);
    for(const segment of target.split('/')){if(!segment||segment==='.')continue;if(segment==='..'){if(!out.length)fail('XLSX_INVALID');out.pop();}else out.push(segment);}
    return out.join('/');
  }
  const relationsPath=name=>name.slice(0,name.lastIndexOf('/')+1)+'_rels/'+name.slice(name.lastIndexOf('/')+1)+'.rels';
  async function relations(book,path){
    const value=await book.read(path);if(value===null)return new Map();
    return new Map(nodes(documentXml(value),'Relationship').map(node=>[attr(node,'Id'),{target:attr(node,'Target'),external:attr(node,'TargetMode')==='External',type:attr(node,'Type')}]));
  }
  function coordinates(reference){
    const match=/^\$?([A-Z]{1,3})\$?([1-9]\d{0,6})$/i.exec(reference);if(!match)fail('XLSX_RANGE');
    let c=0;for(const char of match[1].toUpperCase())c=c*26+char.charCodeAt(0)-64;
    return {r:Number(match[2]),c};
  }
  function range(reference){const parts=reference.split(':'),a=coordinates(parts[0]),b=coordinates(parts[1]||parts[0]);if(parts.length>2||b.r<a.r||b.c<a.c)fail('XLSX_RANGE');return {r0:a.r,c0:a.c,r1:b.r,c1:b.c};}
  const address=(r,c)=>fields.columnLetter(c-1)+r;
  // Excel's fictitious 1900-02-29 occupies serial 60.
  const dateSerial=value=>Math.round((Date.parse(value+'T00:00:00Z')-Date.UTC(1899,11,value<'1900-03-01'?31:30))/86400000);
  function serialDate(value,old){
    const days=Number(value);if(!Number.isFinite(days)||days===60&&!old)return '';
    const date=new Date(Date.UTC(old?1904:1899,old?0:11,old?1:30)+(days+(!old&&days<60?1:0))*86400000);
    if(!Number.isFinite(date.getTime()))return '';
    const result=date.toISOString().slice(0,10);return fields.calendarDay(result)?result:'';
  }
  function serialClock(value,elapsed){
    const days=Number(value);
    if(!Number.isFinite(days)||days<0)return '';
    const seconds=Math.round((elapsed?days:days%1)*86400);
    const h=Math.floor(seconds/3600),m=Math.floor(seconds/60)%60,s=seconds%60;
    return [elapsed?h:h%24,m,...(s?[s]:[])].map(n=>String(n).padStart(2,'0')).join(':');
  }
  function readStyle(font,fill,alignment){
    const style={},name=attr(child(font,'name'),'val'),size=Number(attr(child(font,'sz'),'val'));
    if(fields.fonts.includes(name))style.font=name;
    if(size>=8&&size<=72)style.fontSize=size;
    for(const [tag,key] of [['b','bold'],['i','italic'],['u','underline']]){const n=child(font,tag);if(n)style[key]=!['0','false','none'].includes(attr(n,'val'));}
    const rgb=attr(child(font,'color'),'rgb');if(/^[0-9a-f]{8}$/i.test(rgb))style.textColor='#'+rgb.slice(2).toLowerCase();
    const pattern=child(fill,'patternFill'),color=attr(child(pattern,'fgColor'),'rgb');
    if(attr(pattern,'patternType')==='solid'&&/^[0-9a-f]{8}$/i.test(color))style.color='#'+color.slice(2).toLowerCase();
    if(['left','center','right'].includes(attr(alignment,'horizontal')))style.align=attr(alignment,'horizontal');
    const vertical=attr(alignment,'vertical');if(['top','center','bottom'].includes(vertical))style.verticalAlign=vertical==='center'?'middle':vertical;
    return style;
  }
  async function open(input){
    const book=await archive(input),rootRelations=await relations(book,'_rels/.rels');
    const main=[...rootRelations.values()].find(rel=>rel.type.endsWith('/officeDocument')&&!rel.external);
    const path=main?part('',main.target):'xl/workbook.xml',workbook=documentXml(await book.read(path)),rels=await relations(book,relationsPath(path));
    const sheets=nodes(workbook,'sheet').flatMap(node=>{const rel=rels.get(node.getAttributeNS(REL,'id')||attr(node,'r:id'));return rel&&!rel.external&&rel.type.endsWith('/worksheet')?[{name:attr(node,'name'),path:part(path,rel.target)}]:[];});
    if(!sheets.length||sheets.length>64)fail('XLSX_LIMIT');
    const sharedRel=[...rels.values()].find(rel=>rel.type.endsWith('/sharedStrings')&&!rel.external),styleRel=[...rels.values()].find(rel=>rel.type.endsWith('/styles')&&!rel.external);
    const shared=sharedRel?nodes(documentXml(await book.read(part(path,sharedRel.target))),'si').map(content):[];
    const source=styleRel?documentXml(await book.read(part(path,styleRel.target))):null;
    const fonts=Array.from(child(source?.documentElement,'fonts')?.children||[]),fills=Array.from(child(source?.documentElement,'fills')?.children||[]);
    const numberFormats=new Map(nodes(source,'numFmt').map(n=>[Number(attr(n,'numFmtId')),attr(n,'formatCode')]));
    const styles=Array.from(child(source?.documentElement,'cellXfs')?.children||[]).map(xf=>{
      const num=Number(attr(xf,'numFmtId')),format=numberFormats.get(num)||'';
      const code=format.replace(/"[^"]*"|\\.|\[(?!h+\])[^\]]*\]/gi,'');
      const clock=[18,19,20,21,22,45,46,47].includes(num)||/[hs]/i.test(code);
      return {style:readStyle(fonts[Number(attr(xf,'fontId'))],fills[Number(attr(xf,'fillId'))],child(xf,'alignment')),
        clock,elapsed:num===46||/\[h+\]/i.test(code),
        date:[14,15,16,17,22,27,30,36,50,57].includes(num)||/[yd]/i.test(code)||!clock&&/m/i.test(code)};
    });
    const dxfs=Array.from(child(source?.documentElement,'dxfs')?.children||[]).map(n=>readStyle(child(n,'font'),child(n,'fill'),child(n,'alignment')));
    const old=['1','true'].includes(attr(child(workbook.documentElement,'workbookPr'),'date1904'));
    async function sheet(index,{headers=true}={}){
      if(!Number.isInteger(index)||!sheets[index])fail('XLSX_INVALID');
      const info=sheets[index],doc=documentXml(await book.read(info.path)),sheetRels=await relations(book,relationsPath(info.path)),warnings=new Map();
      const warn=(code,n=1)=>warnings.set(code,(warnings.get(code)||0)+n),records=new Map(),cellList=nodes(child(doc.documentElement,'sheetData'),'c');
      if(cellList.length>limits.cells)fail('XLSX_LIMIT');
      const offset=headers?1:0;let maxRow=offset,maxColumn=0;
      // Worksheet row and cell references are optional in XLSX. Count
      // from the last explicit address within each row when they are absent.
      const rowNodes=nodes(child(doc.documentElement,'sheetData'),'row'),positions=new Map();
      let previousRow=0;
      for(const row of rowNodes){
        const first=attr(row.firstElementChild,'r');
        const r=Number(attr(row,'r')||first.match(/[0-9]+$/)?.[0]||previousRow+1);
        if(!Number.isInteger(r)||r<1||r>limits.rows+offset)fail('XLSX_LIMIT');
        positions.set(row,{r,next:1});previousRow=r;
        maxRow=Math.max(maxRow,r);
      }
      for(const node of cellList){
        const pos=positions.get(node.parentNode);
        if(!pos)fail('XLSX_INVALID');
        const point=node.hasAttribute('r')?coordinates(attr(node,'r')):{r:pos.r,c:pos.next};
        pos.next=point.c+1;
        if(point.r>limits.rows+offset||point.c>limits.columns)fail('XLSX_LIMIT');
        const key=point.r+':'+point.c;if(records.has(key))fail('XLSX_INVALID');
        maxRow=Math.max(maxRow,point.r);maxColumn=Math.max(maxColumn,point.c);
        const type=attr(node,'t'),raw=child(node,'v')?.textContent??'',format=styles[Number(attr(node,'s'))]||{};
        let value=type==='s'?shared[Number(raw)]:type==='inlineStr'?content(child(node,'is')):type==='b'?(raw==='1'?'TRUE':'FALSE'):unstring(raw);
        if(value===undefined||String(value).length>16384)fail('XLSX_LIMIT');
        if((!type||type==='n')&&raw!==''&&(format.date||format.clock)){
          const date=format.date?serialDate(raw,old):'';
          const time=format.clock&&(!format.date||Number(raw)%1)?serialClock(raw,format.elapsed):'';
          value=[date,time].filter(Boolean).join(' ')||value;
        }
        const formula=child(node,'f');
        const cell={text:String(value),...(Object.keys(format.style||{}).length?{style:structuredClone(format.style)}:{})};
        records.set(key,{...point,cell,formula:formula?.textContent,formulaType:formula?attr(formula,'t'):null});
      }
      const mergeRanges=nodes(doc,'mergeCell').map(node=>range(attr(node,'ref')));
      for(const merge of mergeRanges){if(merge.r1>limits.rows+offset||merge.c1>limits.columns||merge.r1-merge.r0>4999||(merge.r1-merge.r0+1)*(merge.c1-merge.c0+1)>10000)fail('XLSX_LIMIT');maxRow=Math.max(maxRow,merge.r1);maxColumn=Math.max(maxColumn,merge.c1);}
      if(!maxColumn)fail('XLSX_EMPTY');
      const columns=Array.from({length:maxColumn},(_,i)=>({id:crypto.randomUUID(),name:headers?(records.get('1:'+(i+1))?.cell.text||''):fields.columnLetter(i)}));
      if(columns.some(col=>col.name.length>240))fail('XLSX_LIMIT');
      const rows=Array.from({length:Math.max(0,maxRow-offset)},()=>({id:crypto.randomUUID(),cells:{}})),document={view:'list',columns,rows,merges:[]};
      for(const item of records.values())if(item.r>offset)rows[item.r-offset-1].cells[columns[item.c-1].id]=item.cell;
      for(const column of nodes(doc,'col')){
        const min=Number(attr(column,'min')),max=Number(attr(column,'max')),width=Number(attr(column,'width'));
        if(width>0)for(let i=Math.max(1,min);i<=Math.min(max,maxColumn);i++)columns[i-1].width=Math.max(64,Math.min(800,Math.round(width*7+5)));
        if(attr(column,'hidden')==='1')warn('HIDDEN_COLUMNS');
      }
      for(const row of rowNodes){const record=rows[positions.get(row).r-offset-1];if(!record)continue;const height=Number(attr(row,'ht'));if(height>0)record.height=Math.max(24,Math.min(240,Math.round(height*4/3)));if(attr(row,'hidden')==='1')record.hidden=true;}
      const occupied=new Set();
      for(const m of mergeRanges){
        if(m.r0<=offset){warn('HEADER_MERGES');continue;}
        const rr=rows.slice(m.r0-offset-1,m.r1-offset).map(row=>row.id),cc=columns.slice(m.c0-1,m.c1).map(col=>col.id);
        for(let r=m.r0;r<=m.r1;r++)for(let c=m.c0;c<=m.c1;c++){const key=r+':'+c;if(occupied.has(key))fail('XLSX_INVALID');occupied.add(key);}
        document.merges.push({rows:rr,columns:cc});
      }
      for(const node of nodes(doc,'hyperlink')){
        const rel=sheetRels.get(node.getAttributeNS(REL,'id')||attr(node,'r:id'));
        const href=rel?.external&&fields.safeLink(rel.target);if(!href){warn('UNSAFE_LINKS');continue;}
        const m=range(attr(node,'ref'));if(m.r1>maxRow||m.c1>maxColumn||(m.r1-m.r0+1)*(m.c1-m.c0+1)>10000)fail('XLSX_LIMIT');
        for(let r=Math.max(offset+1,m.r0);r<=m.r1;r++)for(let c=m.c0;c<=m.c1;c++){const row=rows[r-offset-1],id=columns[c-1].id;row.cells[id]={text:'',...row.cells[id],href};}
      }
      const commentsRel=[...sheetRels.values()].find(rel=>rel.type.endsWith('/comments')&&!rel.external);
      if(commentsRel)for(const note of nodes(documentXml(await book.read(part(info.path,commentsRel.target))),'comment')){const p=coordinates(attr(note,'ref')),row=rows[p.r-offset-1],col=columns[p.c-1];if(row&&col){const comment=content(note);if(comment.length>16384)fail('XLSX_LIMIT');row.cells[col.id]={text:'',...row.cells[col.id],comment};}}
      // Preserve only a consistent arithmetic formula for an entire column.
      // Unsupported or mixed formulas retain their cached value, with disclosure.
      for(let c=1;c<=maxColumn;c++){
        const entries=[...records.values()].filter(item=>item.r>offset&&item.c===c),formulas=entries.filter(item=>item.formulaType!==null);
        if(!formulas.length)continue;
        let normalized=null,valid=formulas.length===entries.filter(item=>item.cell.text!==''||item.formulaType!==null).length;
        for(const item of formulas){
          // A workbook name like "A" must not become a reference to column A.
          let sameRow=true;
          const source='='+String(item.formula||'').replace(/\$?([A-Z]+)(?:\$?(\d+))?/gi,(_,letter,row)=>{
            if(Number(row)!==item.r)sameRow=false;
            return letter.toUpperCase();
          });
          if(!['','normal'].includes(item.formulaType)||!sameRow||source.length>256)valid=false;
          try{fields.formula(source,columns);}catch{valid=false;}
          if(normalized!==null&&normalized!==source)valid=false;normalized=source;
        }
        if(valid)columns[c-1].formula=fields.formula(normalized,columns);else{warn('FORMULA_VALUES',formulas.length);for(const item of formulas)if(item.cell.text==='')item.cell.text='#FORMULA!';}
      }
      const pane=nodes(doc,'pane')[0];if(pane&&attr(pane,'state').startsWith('frozen')){
        const row=rows[Number(attr(pane,'ySplit'))-offset-1],col=columns[Number(attr(pane,'xSplit'))-1];if(row)document.frozenRow=row.id;if(col)document.frozenColumn=col.id;
      }
      const rules=[];
      let rangeBudget=limits.rows*limits.columns;
      for(const block of nodes(doc,'conditionalFormatting'))for(const node of Array.from(block.children).filter(n=>n.localName==='cfRule')){
        const style=dxfs[Number(attr(node,'dxfId'))],type=attr(node,'type'),formula=child(node,'formula')?.textContent||'',mapping={equal:'equals',notEqual:'not-equals',greaterThan:'greater-than',lessThan:'less-than',greaterThanOrEqual:'at-least',lessThanOrEqual:'at-most'};
        let operator=type==='cellIs'?mapping[attr(node,'operator')]:type==='containsBlanks'?'is-empty':type==='notContainsBlanks'?'not-empty':type==='containsText'?'contains':null,value='';
        if(type==='cellIs'){if(/^"(?:[^"]|"")*"$/.test(formula))value=formula.slice(1,-1).replaceAll('""','"');else if(fields.decimalValue(formula)!==null)value=formula;else operator=null;}
        if(type==='containsText')value=attr(node,'text');
        if(type==='expression'){
          const dated=/^AND\(ISNUMBER\(([A-Z]+\d+)\),\1<DATE\((\d{4}),(\d{1,2}),(\d{1,2})\)\)$/i.exec(formula);
          const overdue=/^AND\(ISNUMBER\(([A-Z]+\d+)\),\1<TODAY\(\)\)$/i.exec(formula);
          const first=attr(block,'sqref').trim().split(/[:\s]/)[0];
          if(dated&&dated[1].toUpperCase()===first.toUpperCase()){operator='date-before';value=[dated[2],dated[3].padStart(2,'0'),dated[4].padStart(2,'0')].join('-');if(!fields.calendarDay(value))operator=null;}
          else if(overdue&&overdue[1].toUpperCase()===first.toUpperCase())operator='before-today';
        }
        if(operator==='contains'&&!value.trim())operator=null;
        if(['greater-than','less-than','at-least','at-most'].includes(operator)&&fields.decimalValue(value)===null)operator=null;
        if(!operator||!style||!Object.keys(style).length||value.length>240){warn('CONDITIONAL_RULES');continue;}
        // Sorting can split one rule into many Excel ranges. Group rows by their
        // exact set of columns so gaps do not count as extra rules or gain a style.
        const masks=new Map(),groups=new Map();
        for(const target of attr(block,'sqref').trim().split(/\s+/)){
          const m=range(target),top=Math.max(offset+1,m.r0),bottom=Math.min(m.r1,maxRow),right=Math.min(m.c1,maxColumn);
          if(top>bottom||m.c0>right)continue;
          rangeBudget-=bottom-top+1;if(rangeBudget<0)fail('XLSX_LIMIT');
          const mask=(1n<<BigInt(right))-(1n<<BigInt(m.c0-1));
          for(let r=top;r<=bottom;r++)masks.set(r,(masks.get(r)||0n)|mask);
        }
        for(const [r,mask] of masks){
          if(!groups.has(mask))groups.set(mask,[]);
          groups.get(mask).push(rows[r-offset-1].id);
        }
        for(const [mask,rr] of groups){
          const cc=columns.filter((_,i)=>mask&(1n<<BigInt(i))).map(c=>c.id);
          const rule={id:crypto.randomUUID(),columns:cc,operator,value,style:structuredClone(style),priority:Number(attr(node,'priority'))||1};
          if(rr.length!==rows.length)rule.rows=rr;
          rules.push(rule);if(rules.length>64)fail('XLSX_LIMIT');
        }
      }
      if(rules.length)document.conditionalFormats=rules.sort((a,b)=>a.priority-b.priority).map(({priority,...rule})=>rule);
      if(book.names.some(name=>/^xl\/(charts|drawings|pivotTables|embeddings)\//.test(name)&&!name.endsWith('.vml')))warn('EXTRA_OBJECTS');
      if(enc.encode(JSON.stringify(document)).length>limits.document)fail('XLSX_LIMIT');
      return {name:info.name,document,warnings:[...warnings].map(([code,count])=>({code,count}))};
    }
    return {sheets:sheets.map(({name},index)=>({name,index})),sheet};
  }
  function styleFont(style,partial=false){return '<font>'+(!partial||style.font?'<name val="'+xml(style.font||'Calibri')+'"/>':'')+(!partial||style.fontSize?'<sz val="'+(style.fontSize||11)+'"/>':'')+['bold','italic','underline'].map((key,i)=>Object.hasOwn(style,key)?'<'+['b','i','u'][i]+' val="'+(key==='underline'?(style[key]?'single':'none'):Number(style[key]))+'"/>':'').join('')+(style.textColor?'<color rgb="FF'+style.textColor.slice(1).toUpperCase()+'"/>':'')+'</font>';}
  const styleFill=style=>'<fill><patternFill patternType="solid"><fgColor rgb="FF'+(style.color||'#ffffff').slice(1).toUpperCase()+'"/><bgColor indexed="64"/></patternFill></fill>';
  const alignment=style=>'<alignment wrapText="1"'+(style.align?' horizontal="'+style.align+'"':'')+(style.verticalAlign?' vertical="'+(style.verticalAlign==='middle'?'center':style.verticalAlign)+'"':'')+'/>';
  function groupIndices(values){const groups=[];for(const value of [...new Set(values)].sort((a,b)=>a-b)){const last=groups.at(-1);if(last&&last[1]===value-1)last[1]=value;else groups.push([value,value]);}return groups;}
  function write(board){
    const d=board.document,read=fields.reader(d),styles=[{}],indices=new Map([['{}',0]]),links=[],comments=[],rules=d.conditionalFormats||[];
    if(d.rows.length>limits.rows||d.columns.length>limits.columns||rules.length>64)fail('XLSX_LIMIT');
    function styleId(style,date=false){const normalized={...fields.cellStyle(style),...(date?{date:true}:{})},key=JSON.stringify(normalized);if(!indices.has(key)){indices.set(key,styles.length);styles.push(normalized);}return indices.get(key);}
    function cell(reference,value,style,formula,header=false){
      const text=fields.text(value),day=!header&&!formula&&fields.calendarDay(text),number=fields.decimalValue(text);
      // Excel stores only 15 significant decimal digits. Project identifiers must survive unchanged.
      const numeric=!header&&number!==null&&!/^[-+]?0\d/.test(text.trim())&&text.replace(/\D/g,'').replace(/^0+/,'').length<=15,id=styleId(style,!!day);
      if(value?.href&&fields.safeLink(value.href))links.push({ref:reference,href:fields.safeLink(value.href)});
      if(value?.comment)comments.push({ref:reference,text:String(value.comment)});
      if(formula){
        const result=read(value.row,value.column),isNumber=Number.isFinite(Number(result));
        if(['#REF!','#CYCLE!','#FORMULA!'].includes(result))return '<c r="'+reference+'" s="'+id+'" t="inlineStr"><is><t>'+xml(result)+'</t></is></c>';
        return '<c r="'+reference+'" s="'+id+'"'+(isNumber?'':' t="e"')+'><f>'+xml(formula)+'</f><v>'+xml(result)+'</v></c>';
      }
      if(day||numeric)return '<c r="'+reference+'" s="'+id+'"><v>'+(day?dateSerial(day):number)+'</v></c>';
      return '<c r="'+reference+'" s="'+id+'" t="inlineStr"><is><t xml:space="preserve">'+xstring(text)+'</t></is></c>';
    }
    const headerRow='<row r="1">'+d.columns.map((col,i)=>cell(address(1,i+1),col.name,{bold:true},null,true)).join('')+'</row>';
    const data=d.rows.map((row,index)=>'<row r="'+(index+2)+'"'+(row.hidden?' hidden="1"':'')+(row.height?' ht="'+Math.max(18,Math.min(180,row.height*3/4))+'" customHeight="1"':'')+'>'+d.columns.map((col,c)=>{
      const raw=row.cells[col.id],source=col.formula?fields.formulaText(col.formula,d.columns).slice(1).replace(/[A-Z]+/g,letter=>letter+(index+2)).replace(/,/g,'.'):null;
      if(raw===undefined&&!source)return '';
      return cell(address(index+2,c+1),source?{row,column:col.id,...(raw&&typeof raw==='object'?raw:{})}:raw,raw?.style,source);
    }).join('')+'</row>').join('');
    const rowIndex=new Map(d.rows.map((r,i)=>[r.id,i+2])),colIndex=new Map(d.columns.map((c,i)=>[c.id,i+1]));
    const merges=(d.merges||[]).flatMap(m=>{
      const rr=m.rows.map(id=>rowIndex.get(id)),cc=m.columns.map(id=>colIndex.get(id));
      if(rr.some(x=>x===undefined)||cc.some(x=>x===undefined))return [];
      if(groupIndices(rr).length!==1||groupIndices(cc).length!==1)fail('XLSX_MERGE');
      return ['<mergeCell ref="'+address(Math.min(...rr),Math.min(...cc))+':'+address(Math.max(...rr),Math.max(...cc))+'"/>'];
    });
    const cfs=rules.map((rule,index)=>{
      const rr=groupIndices(rule.rows?rule.rows.map(id=>rowIndex.get(id)).filter(Boolean):d.rows.map((_,i)=>i+2)),cc=groupIndices(rule.columns.map(id=>colIndex.get(id)).filter(Boolean));
      const refs=rr.flatMap(([a,b])=>cc.map(([c,e])=>address(a,c)+':'+address(b,e)));if(!refs.length)return '';
      const first=refs[0].split(':')[0],operators={'equals':'equal','not-equals':'notEqual','greater-than':'greaterThan','less-than':'lessThan','at-least':'greaterThanOrEqual','at-most':'lessThanOrEqual'};
      const value=String(rule.value||''),literal=fields.decimalValue(value)!==null?String(fields.decimalValue(value)):'"'+value.replaceAll('"','""')+'"';
      let type='cellIs',attrs='',formula=literal;
      if(operators[rule.operator])attrs=' operator="'+operators[rule.operator]+'"';
      else if(rule.operator==='contains'){type='containsText';attrs=' operator="containsText" text="'+xml(value)+'"';const search=value.replace(/~/g,'~~').replace(/\*/g,'~*').replace(/\?/g,'~?').replaceAll('"','""');formula='NOT(ISERROR(SEARCH("'+search+'",'+first+')))';}
      else if(['is-empty','not-empty'].includes(rule.operator)){type=rule.operator==='is-empty'?'containsBlanks':'notContainsBlanks';formula=(rule.operator==='is-empty'?'LEN(TRIM('+first+'))=0':'LEN(TRIM('+first+'))>0');}
      else if(rule.operator==='date-before'||rule.operator==='before-today'){type='expression';formula='AND(ISNUMBER('+first+'),'+first+'<'+(rule.operator==='before-today'?'TODAY()':'DATE('+value.split('-').map(Number).join(',')+')')+')';}
      else return '';
      return '<conditionalFormatting sqref="'+refs.join(' ')+'"><cfRule type="'+type+'" dxfId="'+index+'" priority="'+(index+1)+'" stopIfTrue="1"'+attrs+'><formula>'+xml(formula)+'</formula></cfRule></conditionalFormatting>';
    }).join('');
    const x=d.frozenColumn?(colIndex.get(d.frozenColumn)||0):0,y=d.frozenRow?(rowIndex.get(d.frozenRow)||1):1;
    const pane='<sheetViews><sheetView workbookViewId="0"><pane xSplit="'+x+'" ySplit="'+y+'" topLeftCell="'+address(y+1,x+1)+'" activePane="'+(x?'bottomRight':'bottomLeft')+'" state="frozen"/></sheetView></sheetViews>';
    const sheet=wrap('worksheet',pane+'<cols>'+d.columns.map((col,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+((Math.max(64,Math.min(800,col.width||140))-5)/7).toFixed(3)+'" customWidth="1"/>').join('')+'</cols><sheetData>'+headerRow+data+'</sheetData>'+(merges.length?'<mergeCells count="'+merges.length+'">'+merges.join('')+'</mergeCells>':'')+cfs+(links.length?'<hyperlinks>'+links.map((link,i)=>'<hyperlink ref="'+link.ref+'" r:id="link'+i+'"/>').join('')+'</hyperlinks>':'')+(comments.length?'<legacyDrawing r:id="notesDrawing"/>':''),'xmlns:r="'+REL+'"');
    const styleXml=wrap('styleSheet','<numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/></numFmts><fonts count="'+styles.length+'">'+styles.map(s=>styleFont(s)).join('')+'</fonts><fills count="'+(styles.length+2)+'"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'+styles.map(styleFill).join('')+'</fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="'+styles.length+'">'+styles.map((s,i)=>'<xf numFmtId="'+(s.date?164:0)+'" fontId="'+i+'" fillId="'+(s.color?i+2:0)+'" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"'+(s.date?' applyNumberFormat="1"':'')+'>'+alignment(s)+'</xf>').join('')+'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="'+rules.length+'">'+rules.map(rule=>{const s=fields.cellStyle(rule.style);return '<dxf>'+styleFont(s,true)+(s.color?styleFill(s):'')+alignment(s)+'</dxf>';}).join('')+'</dxfs>');
    const types=[['/xl/workbook.xml','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml'],['/xl/worksheets/sheet1.xml','application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml'],['/xl/styles.xml','application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml']];
    const relationship=(id,type,target,external=false)=>'<Relationship Id="'+id+'" Type="'+REL+'/'+type+'" Target="'+xml(target)+'"'+(external?' TargetMode="External"':'')+'/>';
    const relationships=body=>declaration+'<Relationships xmlns="'+PACK+'">'+body+'</Relationships>';
    const name=String(board.name||'Planbord').replace(/[\[\]:*?\/\\]/g,' ').slice(0,31)||'Planbord';
    const files={'_rels/.rels':relationships(relationship('office','officeDocument','xl/workbook.xml')),'xl/workbook.xml':wrap('workbook','<sheets><sheet name="'+xml(name)+'" sheetId="1" r:id="sheet"/></sheets><calcPr calcId="191029" fullCalcOnLoad="1"/>','xmlns:r="'+REL+'"'),'xl/_rels/workbook.xml.rels':relationships(relationship('sheet','worksheet','worksheets/sheet1.xml')+relationship('styles','styles','styles.xml')),'xl/worksheets/sheet1.xml':sheet,'xl/styles.xml':styleXml};
    if(comments.length){
      types.push(['/xl/comments1.xml','application/vnd.openxmlformats-officedocument.spreadsheetml.comments+xml']);
      files['xl/comments1.xml']=wrap('comments','<authors><author>CWS</author></authors><commentList>'+comments.map(note=>'<comment ref="'+note.ref+'" authorId="0"><text><t xml:space="preserve">'+xstring(note.text)+'</t></text></comment>').join('')+'</commentList>');
      files['xl/drawings/comments.vml']='<xml xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><o:shapelayout v:ext="edit"><o:idmap v:ext="edit" data="1"/></o:shapelayout><v:shapetype id="_x0000_t202" coordsize="21600,21600" o:spt="202" path="m,l,21600r21600,l21600,xe"><v:stroke joinstyle="miter"/><v:path gradientshapeok="t" o:connecttype="rect"/></v:shapetype>'+comments.map((note,i)=>{const p=coordinates(note.ref);return '<v:shape id="_x0000_s'+(1025+i)+'" type="#_x0000_t202" style="position:absolute;visibility:hidden;width:144pt;height:72pt" fillcolor="#ffffe1" o:insetmode="auto"><v:fill color2="#ffffe1"/><v:shadow on="t" color="black" obscured="t"/><v:path o:connecttype="none"/><v:textbox style="mso-direction-alt:auto"><div style="text-align:left"/></v:textbox><x:ClientData ObjectType="Note"><x:MoveWithCells/><x:SizeWithCells/><x:AutoFill>False</x:AutoFill><x:Row>'+(p.r-1)+'</x:Row><x:Column>'+(p.c-1)+'</x:Column></x:ClientData></v:shape>';}).join('')+'</xml>';
    }
    if(links.length||comments.length)files['xl/worksheets/_rels/sheet1.xml.rels']=relationships(links.map((link,i)=>relationship('link'+i,'hyperlink',link.href,true)).join('')+(comments.length?relationship('notes','comments','../comments1.xml')+relationship('notesDrawing','vmlDrawing','../drawings/comments.vml'):''));
    files['[Content_Types].xml']=declaration+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+(comments.length?'<Default Extension="vml" ContentType="application/vnd.openxmlformats-officedocument.vmlDrawing"/>':'')+types.map(([path,type])=>'<Override PartName="'+path+'" ContentType="'+type+'"/>').join('')+'</Types>';
    const bytes=zip(files);if(bytes.length>limits.file)fail('XLSX_LIMIT');return bytes;
  }
  root.CWSBoardExcel=Object.freeze({open,write,limits,mime:MIME});
})();
