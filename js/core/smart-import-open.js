/* OpenDocument spreadsheets. Only read data from the package, never run scripts,
   recalculate formulas, follow references, or insert source markup in the page. */
(() => {
  'use strict';
  const ns = name => 'urn:oasis:names:tc:opendocument:xmlns:'+name+':1.0';
  const office=ns('office'), table=ns('table'), text=ns('text'), style=ns('style');
  const fo=ns('xsl-fo-compatible'), attr=(e,n,k)=>e.getAttributeNS(n,k);
  const own=(e,n,k)=>e.namespaceURI===n&&e.localName===k;
  const child=(e,n,k)=>e&&Array.from(e.children).find(c=>own(c,n,k));
  const all=(e,n,k)=>e.getElementsByTagNameNS(n,k);
  const strings={
    invalid:['Kan deze OpenDocument-spreadsheet niet lezen. Sla een onbeveiligde kopie op als ODS of XLSX.',
      'Cannot read this OpenDocument spreadsheet. Save an unprotected copy as ODS or XLSX.',
      'Dieses OpenDocument-Tabellendokument kann nicht gelesen werden. Speichere eine ungeschützte Kopie als ODS oder XLSX.'],
    empty:['Dit OpenDocument-bestand bevat geen leesbare tabel.','This OpenDocument file has no readable table.','Diese OpenDocument-Datei enthält keine lesbare Tabelle.'],
    cached:['Controleer de opgeslagen formule-uitkomsten. Formules worden niet opnieuw berekend.',
      'Check the saved formula results. Formulas are not recalculated.',
      'Prüfe die gespeicherten Formelergebnisse. Formeln werden nicht neu berechnet.'],
    missing:['Een formule mist een bruikbaar resultaat. Herbereken de spreadsheet en sla deze opnieuw op.',
      'A formula has no usable result. Recalculate and save the spreadsheet.',
      'Eine Formel hat kein verwendbares Ergebnis. Berechne die Tabelle neu und speichere sie.'],
    dates:['Bij datumvelden blijft de kalenderdatum behouden. Controleer tijden apart.',
      'Date fields keep the calendar date. Review times separately.',
      'Datumsfelder behalten das Kalenderdatum. Prüfe Uhrzeiten separat.'],
    merged:['Controleer samengevoegde cellen. De waarde staat in de eerste cel.',
      'Check merged cells. The first cell holds the value.',
      'Prüfe verbundene Zellen. Der Wert steht in der ersten Zelle.'],
    hidden:['Controleer verborgen rijen, kolommen of bladen. Verborgen rijen staan standaard uit.',
      'Check hidden rows, columns or sheets. Hidden rows are excluded by default.',
      'Prüfe ausgeblendete Zeilen, Spalten oder Tabellen. Ausgeblendete Zeilen sind standardmäßig deaktiviert.'],
    layout:['Controleer rasterkleuren en getalnotaties. Voorwaardelijke opmaak en objecten worden niet overgenomen.',
      'Check grid colours and number formats. Conditional formatting and objects are not imported.',
      'Prüfe Rasterfarben und Zahlenformate. Bedingte Formatierungen und Objekte werden nicht übernommen.']
  };
  const msg=k=>strings[k][({en:1,de:2})[window.CWSLocale?.get?.()]||0];
  const fail=k=>{throw Error(k==='limit'?'SOURCE_LIMIT':msg(k));};
  function repeat(e,n,key,max){
    const value=Number(attr(e,n,key)??1);
    if(!Number.isSafeInteger(value)||value<1||value>max)fail('limit');
    return value;
  }
  function parse(bytes){
    let doc;
    try{
      const data=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
      if(/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(data))fail('invalid');
      doc=new DOMParser().parseFromString(data,'application/xml');
    }catch{fail('invalid');}
    if(!doc||doc.getElementsByTagNameNS('*','parsererror').length)fail('invalid');
    return doc;
  }
  function cellText(cell){
    // Retain explicit OpenDocument spaces, line breaks, paragraphs and inline spans.
    let value='';
    function add(s){if(value.length+s.length>65536)fail('limit');value+=s;}
    function walk(node,depth){
      if(depth>32)fail('limit');
      for(const x of node.childNodes){
        if(x.nodeType===3||x.nodeType===4)add(x.nodeValue);
        else if(own(x,text,'s'))add(' '.repeat(repeat(x,text,'c',65536)));
        else if(own(x,text,'tab'))add('\t');
        else if(own(x,text,'line-break'))add('\n');
        else if(x.namespaceURI===text)walk(x,depth+1);
      }
    }
    let count=0;
    for(const x of cell.children)if(own(x,text,'p')||own(x,text,'h')){
      if(count++)add('\n');
      walk(x,0);
    }
    return value;
  }
  function valueOf(cell,notes){
    const get=key=>attr(cell,office,key), type=get('value-type');
    const formula=cell.hasAttributeNS(table,'formula');
    if(formula)notes.add('cached');
    let value;
    if(type==='date'){
      value=get('date-value');
      if(!value)fail('invalid');
      if(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)){
        if(!/T00:00:00(?:\.0+)?$/.test(value))notes.add('dates');
        value=value.slice(0,10);
      }
    }else if(['float','currency','percentage'].includes(type)){
      const raw=get('value');
      if(!raw?.trim()||!Number.isFinite(Number(raw)))fail(formula?'missing':'invalid');
      value=Number(raw);
      if(type==='percentage')value=Number((value*100).toPrecision(14))+'%';
      else if(type==='float'&&Number.isInteger(value)){
        const display=cellText(cell).trim();
        if(/^0\d+$/.test(display)&&Number(display)===value)value=display;
      }
    }else if(type==='boolean'){
      const flag=get('boolean-value');
      if(!['true','false','1','0'].includes(flag))fail('invalid');
      value=flag==='true'||flag==='1';
    }else{
      value=get('string-value')??cellText(cell);
      if(type==='time'&&!value)value=get('time-value')||'';
      if(formula&&(type==='error'||type==='void'||!value&&get('string-value')===null||/^#(?:REF!|DIV\/0!|VALUE!|N\/A|NAME\?|NUM!|NULL!|CALC!)/i.test(value)))fail('missing');
    }
    return value;
  }
  function sheetData(t,idx,ctx){
    const {bounds,notes,styles}=ctx;
    const name=attr(t,table,'name')||'Sheet '+(idx+1);
    if(name.length>256||Object.hasOwn(Object.prototype,name))fail('invalid');
    const rows=[], styleCells=[];
    const hiddenSheet=attr(t,table,'display')==='false'||styles.get(attr(t,table,'style-name'))?.hidden;
    let number=0, width=0;
    const hidden=e=>['collapse','filter'].includes(attr(e,table,'visibility'))||attr(e,table,'display')==='false';
    function addRow(row,invisible){
      const count=repeat(row,table,'number-rows-repeated',1048576);
      if(number+count>1048576)fail('limit');
      const values=[], fills=[];
      let offset=0, chars=0;
      for(const cell of row.children){
        if(!own(cell,table,'table-cell')&&!own(cell,table,'covered-table-cell'))continue;
        const copies=repeat(cell,table,'number-columns-repeated',16384);
        const first=offset; offset+=copies;
        if(offset>16384)fail('limit');
        if(own(cell,table,'covered-table-cell'))continue;
        if(cell.hasAttributeNS(table,'number-columns-spanned')||cell.hasAttributeNS(table,'number-rows-spanned'))notes.add('merged');
        const value=valueOf(cell,notes), fill=styles.get(attr(cell,table,'style-name'))?.fill;
        // A Calc file often pads an otherwise short row out to column 16384.
        if(value===''&&!fill)continue;
        if(offset>bounds.maxColumns||number+count>bounds.maxRowsPerSheet){
          if(value!=='')fail('limit');
          notes.add('layout');continue;
        }
        chars+=String(value).length*copies;
        if(chars*count+ctx.chars>16*1024*1024)fail('limit');
        while(values.length<first)values.push('');
        for(let j=first;j<offset;j++){
          values.push(value);
          if(fill)fills.push({column:j,fill});
        }
      }
      number+=count;
      if(!values.some(v=>String(v).trim()))return;
      if(invisible)notes.add('hidden');
      width=Math.max(width,values.length);
      ctx.chars+=chars*count;
      if((rows.length+count)*width+ctx.cells>bounds.maxCells)fail('limit');
      for(let i=number-count+1;i<=number;i++){
        rows.push({rowNo:i,values:values.slice(),...(invisible?{hidden:true}:{})});
        for(const x of fills)styleCells.push({row:i,...x});
      }
    }
    function walk(node,invisible,depth){
      if(depth>32)fail('limit');
      for(const c of node.children){
        if(c.namespaceURI!==table)continue;
        const off=invisible||hidden(c);
        if(c.localName==='table-row')addRow(c,off);
        else if(['table-header-rows','table-rows','table-row-group','table-header-columns','table-columns','table-column-group'].includes(c.localName))walk(c,off,depth+1);
        else if(c.localName==='table-column'&&off)notes.add('hidden');
      }
    }
    walk(t,Boolean(hiddenSheet),0);
    ctx.cells+=rows.length*width;
    for(const row of rows)while(row.values.length<width)row.values.push('');
    return {name,rows,styleCells,sourceFile:ctx.file.name,sourceType:ctx.type};
  }
  async function read(file){
    const {limits:bounds,readZip}=window.CWS_ExcelImport;
    if(!file?.size||! /\.f?ods$/i.test(file.name))fail('invalid');
    if(file.size>bounds.maxFileBytes)fail('limit');
    const type=file.name.toLowerCase().endsWith('.ods')?'ods':'fods';
    const bytes=await file.arrayBuffer();
    let doc;
    if(type==='ods'){
      try{
        const zip=await readZip(bytes);
        if(!zip.entries['content.xml']||zip.entries.mimetype&&(await zip.getText('mimetype')).trim()!=='application/vnd.oasis.opendocument.spreadsheet')fail('invalid');
        doc=parse(await zip.getBytes('content.xml'));
      }catch(e){if(e.message==='SOURCE_LIMIT')throw e;fail('invalid');}
    }else doc=parse(bytes);
    const root=doc.documentElement;
    if(!own(root,office,type==='ods'?'document-content':'document'))fail('invalid');
    const grid=child(child(root,office,'body'),office,'spreadsheet');
    if(!grid)fail('invalid');
    const tabs=Array.from(grid.children).filter(t=>own(t,table,'table'));
    if(tabs.length>bounds.maxSheets)fail('limit');
    const notes=new Set(),styles=new Map();
    for(const s of all(doc,style,'style')){
      const cell=child(s,style,'table-cell-properties'), tab=child(s,style,'table-properties');
      const fill=cell&&attr(cell,fo,'background-color');
      if(fill||all(s,style,'map').length)notes.add('layout');
      const key=attr(s,style,'name');
      if(key)styles.set(key,{fill:/^#[0-9a-f]{6}$/i.test(fill)?fill.slice(1).toUpperCase():'',hidden:tab&&attr(tab,table,'display')==='false'});
    }
    const ctx={bounds,notes,styles,file,type,chars:0,cells:0};
    const sheets=tabs.map((t,i)=>sheetData(t,i,ctx));
    if(!sheets.some(s=>s.rows.length))fail('empty');
    return {fileName:file.name,sheets,notices:Array.from(notes,msg)};
  }
  window.CWSImportOpen=Object.freeze({read});
})();
