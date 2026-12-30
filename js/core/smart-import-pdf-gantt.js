/* Read visible Gantt graphics in the same viewport as the PDF preview.
   No embedded schedule, hidden links, file names or current-year guesses. */
(function(root){
  'use strict';
  const DAY=86400000;
  const model=()=>root.CWSSmartImportModel;
  const iso=n=>new Date(n*DAY).toISOString().slice(0,10);
  const x=b=>(b.x0+b.x1)/2,y=b=>(b.y0+b.y1)/2;
  const height=b=>b.y1-b.y0;
  const nameHeader=/^(?:taak(?:naam)?|werkzaamheden|activiteit|omschrijving|naam|task(?: name)?|activity(?: name)?|description|name|vorgang(?:sname)?|aufgabe|bezeichnung|beschreibung)$/i;
  const fullDate=/\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[./-]\d{1,2}[./-]\d{4})\b/g;
  const day=value=>Date.parse(model().date(value).value||'')/DAY;
  const label=(nl,en,de)=>({en,de})[root.CWSLocale?.get?.()]||nl;
  const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
  const bounds=list=>({x0:Math.min(...list.map(p=>p.x0)),x1:Math.max(...list.map(p=>p.x1)),
    y0:Math.min(...list.map(p=>p.y0)),y1:Math.max(...list.map(p=>p.y1))});

  // Chromium may repeat the first vertex before the close command.
  // Require all four edge midpoints, so square one-day bars stay tasks.
  function isDiamond(path,rect){
    if(!path||![13,16].includes(path.length)||path[0]!==0||path.at(-1)!==4)return false;
    if(path.length===16&&(path[12]!==1||path[13]!==path[1]||path[14]!==path[2]))return false;
    const cx=(rect[0]+rect[2])/2,cy=(rect[1]+rect[3])/2;
    const corners=new Set();
    for(let i=0;i<12;i+=3){
      if(i&&path[i]!==1)return false;
      const dx=(path[i+1]-cx)/(rect[2]-rect[0]),dy=(path[i+2]-cy)/(rect[3]-rect[1]);
      if(Math.abs(dx)<.01&&Math.abs(Math.abs(dy)-.5)<.01)corners.add(dy>0?'bottom':'top');
      if(Math.abs(dy)<.01&&Math.abs(Math.abs(dx)-.5)<.01)corners.add(dx>0?'right':'left');
    }
    return corners.size===4;
  }

  // PDF.js 5 exposes the paint operation and user-space bounds on constructPath.
  // Keep the original subpixel coordinates; a single day can be narrower than
  // a printed character. In particular, rectangles shading weekends are tall.
  function geometry(pdf,viewport,ops){
    const O=pdf.OPS,boxes=[],horizontal=[],vertical=[],stack=[];
    const fills=new Set([O.fill,O.eoFill,O.fillStroke,O.eoFillStroke,O.closeFillStroke,O.closeEOFillStroke]);
    let matrix=viewport.transform,alpha=1;
    if(ops.fnArray.length>200000)return null;
    for(let i=0;i<ops.fnArray.length;i++){
      const op=ops.fnArray[i],args=ops.argsArray[i];
      if(op===O.save||op===O.paintFormXObjectBegin){
        if(stack.length>128)return null;
        stack.push([matrix,alpha]);
        if(op===O.paintFormXObjectBegin&&args[0])matrix=pdf.Util.transform(matrix,args[0]);
      }else if(op===O.restore||op===O.paintFormXObjectEnd){
        if(stack.length)[matrix,alpha]=stack.pop();
      }else if(op===O.transform)matrix=pdf.Util.transform(matrix,args);
      else if(op===O.setGState){for(const [key,value] of args[0])if(key==='ca')alpha=value;}
      else if(op===O.constructPath){
        const [paint,paths,rect]=args;
        if(!rect||rect.length!==4||paint===O.endPath||paths?.length!==1)continue;
        const [a,b,c,d,e,f]=matrix;
        if(Math.abs(b)+Math.abs(c)>.001*(Math.abs(a)+Math.abs(d)))continue;
        const x0=a*rect[0]+e,x1=a*rect[2]+e,y0=d*rect[1]+f,y1=d*rect[3]+f;
        const box={x0:Math.min(x0,x1),x1:Math.max(x0,x1),y0:Math.min(y0,y1),y1:Math.max(y0,y1)};
        if(!Number.isFinite(x0+x1+y0+y1)||box.x0<-.5||box.y0<-.5||box.x1>viewport.width+.5||box.y1>viewport.height+.5)continue;
        const w=box.x1-box.x0,h=height(box);
        if(h<.05&&w>.1)horizontal.push(box);
        else if(w<.05&&h>.1)vertical.push(box);
        else if(w>.1&&h>.1){
          boxes.push({...box,filled:fills.has(paint)&&alpha>.15,diamond:isDiamond(paths[0],rect)});
        }
        if(boxes.length+horizontal.length+vertical.length>30000)return null;
      }
    }
    return {boxes,horizontal,vertical};
  }

  // CWS prints the exact inclusive chart interval above the calendar. Validate
  // it against the vertical daily rules between the horizontal row boundaries,
  // independent of the grouping of the labels (day, week, month).
  function ruledAxis(words,g,width){
    const lines=g.horizontal.filter(b=>b.x1-b.x0>width*.22&&b.x0>width*.08);
    if(lines.length<2)return null;
    const groups=new Map();
    for(const line of lines){
      const key=Math.round(line.x0)+','+Math.round(line.x1);
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(line);
    }
    for(const group of [...groups.values()].sort((a,b)=>b.length-a.length).slice(0,4)){
      const {x0:left,x1:right}=group[0],edges=[...new Set(group.map(y))].sort((a,b)=>a-b);
      if(edges.length<2||edges.length>1502)continue;
      const top=edges[0],bottom=edges.at(-1);
      const titles=words.filter(w=>w.bbox.y1<top).map(w=>w.text.match(fullDate)).filter(ds=>ds?.length===2);
      const ranges=new Set(titles.map(ds=>ds.map(day).join(',')));
      if(ranges.size!==1)continue;
      const [first,last]=[...ranges][0].split(',').map(Number),count=last-first+1;
      if(!Number.isInteger(count)||count<2||count>5000)continue;
      const pitch=(right-left)/count,ticks=new Set();
      for(const rule of g.vertical){
        if(Math.abs(rule.y0-top)>.5||Math.abs(rule.y1-bottom)>.5)continue;
        const pos=(x(rule)-left)/pitch,k=Math.round(pos);
        if(k>=0&&k<count&&Math.abs(pos-k)<.03)ticks.add(k);
      }
      if(ticks.size!==count)continue;
      return {first,left,right,pitch,count,top,bottom,edges,unit:1};
    }
    return null;
  }

  // Some calendars print the year only above the calendar or on one
  // date. Recover partial labels only when one possible calendar fits.
  function calendar(row,years){
    const labels=row.map(p=>p.text);
    const dateAt=(value,year)=>model().date(value,{year,yearConfirmed:true}).value;
    const anchors=row.map(p=>day(p.text));
    const k=anchors.findIndex(Number.isFinite);
    const candidates=new Set();
    for(const unit of [1,7]){
      const dates=k>=0?[anchors[k]-k*unit]:years.map(year=>Date.parse(dateAt(labels[0],year)||'')/DAY);
      for(const first of dates){
        if(!Number.isFinite(first))continue;
        if(labels.every((value,i)=>{
          const current=first+i*unit;
          if(Number.isFinite(anchors[i]))return anchors[i]===current;
          const year=Number(iso(current).slice(0,4));
          return [year,year-1,year+1].some(y=>dateAt(value,y)===iso(current));
        }))candidates.add(first+','+unit);
      }
    }
    if(candidates.size!==1)return null;
    const [first,unit]=[...candidates][0].split(',').map(Number);
    return {first,unit};
  }

  // A dated column denotes a day or the start of a week. Require a consistent
  // date increment AND a regular physical pitch. Never infer a year from today.
  function labelledAxis(words,header,width){
    const size=height(header.bbox),cy=y(header.bbox);
    const labels=words.filter(w=>w.bbox.x0>header.bbox.x1&&Math.abs(y(w.bbox)-cy)<size*4)
      .map(w=>({box:w.bbox,text:w.text.trim()}))
      .filter(p=>/^(?:\d{4}-\d{2}-\d{2}|\d{1,2}[./-]\d{1,2}(?:[./-]\d{4})?|(?:week|kw|wk|woche|w)\s*\d{1,2}(?:[ /-]\d{4})?)$/i.test(p.text));
    if(labels.length<3)return null;
    const rows=[];
    for(const item of labels.sort((a,b)=>y(a.box)-y(b.box))){
      if(!rows.length||y(item.box)-y(rows.at(-1)[0].box)>size*.55)rows.push([]);
      rows.at(-1).push(item);
    }
    for(const row of rows){
      if(row.length<3)continue;
      row.sort((a,b)=>x(a.box)-x(b.box));
      const center=x(row[0].box),step=(x(row.at(-1).box)-center)/(row.length-1);
      if(step<2||row.some((p,i)=>Math.abs(x(p.box)-center-i*step)>step*.1))continue;
      const left=center-step/2,right=left+step*row.length;
      if(left<header.bbox.x1||right>width+step*.1)continue;
      const yearHeaders=words.filter(w=>x(w.bbox)>=left&&x(w.bbox)<=right&&w.bbox.y1<=row[0].box.y0+size*.3&&
        row[0].box.y0-w.bbox.y1<size*4&&/^(?:[a-zäöü.]+\s+)?(?:19|20|21)\d{2}$/i.test(w.text.trim()));
      const years=[...new Set(yearHeaders.map(w=>Number(w.text.trim().slice(-4))))];
      const dates=calendar(row,years.length<=2?years:[]);
      if(!dates)continue;
      const {first,unit}=dates;
      return {first,left,right,unit,count:row.length*unit,pitch:step/unit,top:Math.max(header.bbox.y1,...row.map(p=>p.box.y1))};
    }
    return null;
  }

  function nameCell(g,header,limit){
    const label=header.bbox;
    return g.boxes.filter(b=>b.x0<=x(label)&&b.x1>=x(label)&&b.y0<=y(label)&&b.y1>=y(label)&&b.x1<=limit+1)
      .sort((a,b)=>(a.x1-a.x0)-(b.x1-b.x0))[0];
  }
  function printedRows(words,g,axis,header,meta){
    const col=nameCell(g,header,axis.left);
    if(!col)return null;
    // The ruled print format is only used for undated task tables.
    // Other layouts must retain explicit start/end columns.
    const headings=words.filter(w=>w.bbox.x1<axis.left&&w.bbox.y0>col.y0-.3&&w.bbox.y1<axis.top+.3);
    const fields=model().recognize({rows:[{rowNo:1,values:headings.map(w=>w.text)}]}).mapping;
    if(Object.values(fields).some(field=>['start','end'].includes(field)))return null;
    const inside=words.filter(w=>x(w.bbox)>col.x0&&x(w.bbox)<col.x1&&y(w.bbox)>axis.top&&y(w.bbox)<axis.bottom);
    const rows=[{rowNo:1,values:[label('Taak','Task','Aufgabe')]}],bands=[];
    let phase='',phaseLeft=0;
    for(let j=1;j<axis.edges.length;j++){
      const y0=axis.edges[j-1],y1=axis.edges[j],h=y1-y0;
      const cells=inside.filter(w=>y(w.bbox)>=y0&&y(w.bbox)<y1).sort((a,b)=>a.bbox.x0-b.bbox.x0);
      if(!cells.length)continue;
      const title=cells.map(w=>w.text.trim()).join(' '),box=bounds(cells.map(w=>w.bbox));
      // A phase is a bracket, never a solid task. Keep its title on the
      // following indented tasks; its dates are derived from those tasks.
      const bracket=g.horizontal.find(b=>b.x0>=axis.left-.2&&Math.abs(y(b)-y0-.3*h)<h*.04&&
        g.vertical.some(v=>Math.abs(x(v)-b.x0)<.1&&Math.abs(v.y0-y(b))<.1&&Math.abs(v.y1-y0-.8*h)<.2));
      if(bracket){phase=title;phaseLeft=box.x0;continue;}
      if(phase&&box.x0<=phaseLeft+.3)phase='';
      const rowNo=rows.length+1;
      rows.push({rowNo,values:[title],imageId:meta.imageId,sourceBoxes:{0:box},ocrConfidence:{0:100},ocrReviewRequired:[],ocrReviewed:[],phase});
      bands.push({rowNo,y0,y1});
    }
    if(rows.length<2)return null;
    if(rows.some(r=>r.phase)){
      rows[0].values.push(label('Fase','Phase','Phase'));
      for(const row of rows.slice(1))row.values.push(row.phase);
    }
    return {name:meta.fileName,sourceFile:meta.fileName,sourceType:'image',rows,headerRow:1,imageId:meta.imageId,
      width:meta.width,height:meta.height,styleCells:[],warnings:[],imageLayout:{width:meta.width,height:meta.height,rows:bands}};
  }
  function externalRows(words,axis,header,meta){
    const left=words.filter(w=>x(w.bbox)<axis.left&&y(w.bbox)>header.bbox.y0-height(header.bbox)*.25);
    if(!left.length)return null;
    const sheet=root.CWSSmartImportImageModel.fromWords(left,meta);
    const headings=sheet.rows[0];
    const column=headings.values.findIndex(v=>nameHeader.test(v.trim()));
    if(column<0)return null;
    headings.values[column]=label('Taak','Task','Aufgabe');
    sheet.headerRow=1;
    const data=sheet.rows.slice(1).filter(row=>row.values[column]?.trim());
    if(!data.length||data.length>1500||data.length!==sheet.rows.length-1)return null;
    sheet.rows=[headings,...data];
    const centers=data.map(r=>y(r.sourceBoxes[column]));
    const spacing=centers.slice(1).map((cy,i)=>cy-centers[i]);
    const gap=spacing.length?median(spacing):centers[0]-y(header.bbox);
    sheet.imageLayout.rows=data.map((r,i)=>{
      const cy=centers[i],half=Math.min(gap,spacing[i]||gap,spacing[i-1]||gap)*.5;
      return {rowNo:r.rowNo,y0:cy-half,y1:cy+half};
    });
    return sheet;
  }

  function period(box,axis){
    const from=((box.diamond?x(box):box.x0)-axis.left)/axis.pitch;
    const until=(box.x1-axis.left)/axis.pitch;
    // The right edge is the boundary AFTER the last day. A milestone is
    // centred on a day and has no duration, regardless of diamond width.
    const a=box.diamond?Math.floor(from):Math.round(from),b=box.diamond?a+1:Math.round(until);
    if(a<0||b<=a||b>axis.count)return null;
    const offset=box.diamond?Math.abs(from-a-.5):Math.max(Math.abs(from-a),Math.abs(until-b));
    if(offset>.29)return null;
    return {start:iso(axis.first+a),end:iso(axis.first+b-1),box,uncertain:offset>.11};
  }
  function vectorBars(shapes,band,axis){
    const h=height(band),cy=y(band);
    const candidates=shapes.filter(box=>box.filled&&height(box)>=h*.16&&height(box)<=h*.91&&
      Math.abs(y(box)-cy)<h*.23&&x(box)>=axis.left&&x(box)<=axis.right);
    // A progress overlay may be inside the actual bar. Disjoint segments
    // must not be joined into a fictitious uninterrupted interval.
    if(!candidates.length)return null;
    const outer=bounds(candidates);
    const bar=candidates.find(b=>b.x0===outer.x0&&b.x1===outer.x1);
    return bar?period(bar,axis):null;
  }
  function readRows(sheet,axis,g){
    const fields=model().recognize(sheet,{headerRow:1}).mapping;
    if(!Object.values(fields).includes('task'))return null;
    const col=field=>Number(Object.keys(fields).find(k=>fields[k]===field)??-1);
    const rows=sheet.rows.slice(1),bands=sheet.imageLayout.rows;
    const shapes=g.boxes.filter(box=>box.filled&&x(box)>=axis.left&&x(box)<=axis.right);
    const hits=rows.map((row,i)=>vectorBars(shapes,bands[i],axis));
    if(!hits.some(Boolean))return null;
    const ensure=(key,title)=>{
      if(col(key)!==-1)return col(key);
      const n=sheet.rows[0].values.push(title)-1;
      for(const row of rows)row.values.push('');
      fields[n]=key;return n;
    };
    const start=ensure('start',label('Startdatum','Start date','Beginn'));
    const end=ensure('end',label('Einddatum','End date','Ende'));
    const milestone=hits.some(p=>p?.box.diamond)?ensure('milestone',label('Mijlpaal','Milestone','Meilenstein')):-1;
    let inferred=0,conflicts=0,unresolved=0;
    for(const [i,row] of rows.entries()){
      const p=hits[i];
      if(!p){if(!row.values[start]||!row.values[end])unresolved++;continue;}
      const pairs=[[start,p.start],[end,p.end]];
      // A printed date is primary. A mismatch needs review, including when
      // just one end is printed: never complete a contradictory interval.
      if(pairs.some(([k,v])=>row.values[k]&&model().date(row.values[k]).value!==v)){
        conflicts++;
        for(const [k] of pairs)if(row.values[k]&&!row.ocrReviewRequired.includes(k))row.ocrReviewRequired.push(k);
        continue;
      }
      if(pairs.some(([k])=>!row.values[k]))inferred++;
      if(p.box.diamond)pairs.push([milestone,label('Ja','Yes','Ja')]);
      for(const [k,v] of pairs){
        if(row.values[k])continue;
        row.values[k]=v;
        const {x0,y0,x1,y1}=p.box;
        row.sourceBoxes[k]={x0,y0,x1,y1};
        if(p.uncertain)row.ocrReviewRequired.push(k);
      }
    }
    sheet.pdfTimeline={start:iso(axis.first),end:iso(axis.first+axis.count-1),inferred,unresolved,conflicts};
    return sheet;
  }
  function detect(pdf,viewport,ops,words,meta){
    const headers=words.filter(w=>nameHeader.test(w.text.trim())&&x(w.bbox)<meta.width*.65);
    if(!headers.length)return null;
    const g=geometry(pdf,viewport,ops);
    if(!g)return null;
    const grid=ruledAxis(words,g,meta.width);
    for(const header of headers.slice(0,8)){
      const axis=grid||labelledAxis(words,header,meta.width);
      if(!axis||axis.left<header.bbox.x1||axis.top<header.bbox.y0)continue;
      const sheet=(grid&&printedRows(words,g,axis,header,meta))||externalRows(words,axis,header,meta);
      if(!sheet)continue;
      const found=readRows(sheet,axis,g);
      if(found)return found;
    }
    return null;
  }
  root.CWSImportPDFGantt=Object.freeze({detect,hasHeading:words=>words.some(w=>nameHeader.test(w.text.trim()))});
})(typeof window==='undefined'?globalThis:window);
