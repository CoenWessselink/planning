/* Local LSTM reads only the chart selected by geometry. Never generate names
   from row numbers, or turn the current year into a missing calendar anchor. */
((root)=>{
  'use strict';
  const median=a=>a.slice().sort((x,y)=>x-y)[Math.floor(a.length/2)]||0;
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(n,hi));
  const line=s=>String(s||'').replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim();
  function check(token){if(token?.cancelled)throw Error('OCR_CANCELLED');}
  function sheet(w,h){
    if(w<1||h<1||w*h>8000000||w>4096||h>4096)throw Error('IMAGE_LIMIT');
    const c=document.createElement('canvas');c.width=w;c.height=h;
    const g=c.getContext('2d',{willReadFrequently:true});
    g.fillStyle='white';g.fillRect(0,0,w,h);
    return g;
  }
  async function words(ocr,g,token,numeric=false){
    check(token);
    const cfg={tessedit_pageseg_mode:'6',preserve_interword_spaces:'1'};
    if(numeric)cfg.tessedit_char_whitelist=numeric==='date'?'0123456789%.,-/ ':'0123456789% ';
    let timeout;
    try{
      const answer=await Promise.race([
        ocr.recognize(g.canvas,cfg,{text:true,tsv:true}),
        new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('OCR_TIMEOUT')),60000);})
      ]);
      check(token);
      const result=[];
      for(const row of String(answer?.data?.tsv||'').split('\n')){
        const v=row.split('\t');
        if(v[0]!=='5'||v.length<12)continue;
        const x=Number(v[6]),y=Number(v[7]),w=Number(v[8]),h=Number(v[9]),confidence=Number(v[10]),text=line(v[11]);
        if(text&&[x,y,w,h,confidence].every(Number.isFinite)&&w>0&&h>0)result.push({x,y,w,h,text,confidence});
      }
      return result;
    }finally{clearTimeout(timeout);g.canvas.width=1;g.canvas.height=1;}
  }
  function iso(year,month,day){
    if(year<1900||year>2199||month<1||month>12||day<1||day>31)return '';
    const v=[year,String(month).padStart(2,'0'),String(day).padStart(2,'0')].join('-');
    const d=new Date(v+'T00:00:00Z');
    return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v?v:'';
  }
  function dateLabel(label){
    let m=/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(label);
    if(m)return iso(+m[1],+m[2],+m[3]);
    m=/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(label);
    return m?iso(+m[3],+m[2],+m[1]):'';
  }
  // Some small fonts lose the slash or dash between day and month. Only
  // accept a scale supported by five independent columns spanning a month
  // boundary. Treat the derived day/month as a review hint, never a date.
  function compactScale(tokens,axis){
    const support=new Map();
    for(const t of tokens){
      const offset=(t.x+t.w/2-axis.x)/axis.step-.5,at=Math.round(offset);
      if(t.confidence<55||at<0||at>31||Math.abs(offset-at)>.38||!/^\d{2,4}$/.test(t.text))continue;
      for(const size of [1,2]){
        if(size>=t.text.length||t.text.length-size>2)continue;
        const day=Number(t.text.slice(0,size)),month=Number(t.text.slice(size));
        for(const y of [2000,2001]){
          const date=iso(y,month,day);
          if(!date)continue;
          for(const n of [1,7]){
            const anchor=new Date(Date.parse(date)-at*n*86400000).toISOString().slice(5,10);
            const key=n+'/'+anchor;
            if(!support.has(key))support.set(key,{n,anchor,columns:new Set(),months:new Set()});
            const entry=support.get(key);
            entry.columns.add(at);entry.months.add(month);
          }
        }
      }
    }
    const matches=[...support.values()].filter(e=>e.columns.size>=5&&e.months.size>=2)
      .sort((a,b)=>b.columns.size-a.columns.size);
    if(!matches.length||matches[1]?.columns.size===matches[0].columns.size)return null;
    const {n,anchor}=matches[0];
    return {unit:n===7?'week':'day',anchorLabel:anchor.split('-').reverse().join('-')};
  }
  // Check for a repeated seven-cell calendar band, its two-week repeat
  // and a distinct finer-grained line of day labels immediately below.
  function weeklyBands(canvas,axis,top,dy){
    const x=Math.ceil(axis.x),w=Math.floor(Math.floor((canvas.width-x)/axis.step-2)*axis.step);
    const y=Math.floor(top-2*dy),h=Math.floor(dy/2);
    if(y<0||w<axis.step*28||h<3||axis.step<4||x<0||y+4*h>canvas.height)return false;
    const pixels=canvas.getContext('2d').getImageData(x,y,w,4*h).data;
    function score(from,n){
      const step=Math.round(n*axis.step);
      let aa=0,bb=0,ab=0;
      for(let j=from;j<from+h;j++){
        let left=0,right=0;
        for(let i=0;i<w-step;i++){
          left+=pixels[4*(j*w+i)+1];right+=pixels[4*(j*w+i+step)+1];
        }
        left/=w-step;right/=w-step;
        for(let i=0;i<w-step;i++){
          const a=pixels[4*(j*w+i)+1]-left,b=pixels[4*(j*w+i+step)+1]-right;
          aa+=a*a;bb+=b*b;ab+=a*b;
        }
      }
      return Math.min(aa,bb)<25*(w-step)*h?0:ab/Math.sqrt(aa*bb);
    }
    return score(0,7)>.86&&score(0,14)>.86&&score(0,1)<.7&&score(0,6)<.7&&
      score(h,1)>.38&&score(3*h,7)>.35;
  }
  function scaleFromHeaders(tokens,axis){
    let unit=['day','week','month'].includes(axis.unit)?axis.unit:'',first='',anchorLabel='',year='';
    const points=[];
    for(const word of tokens){
      const offset=(word.x+word.w/2-axis.x)/axis.step-.5,at=Math.round(offset);
      if(at<0||Math.abs(at-offset)>.45||word.confidence<35)continue;
      const label=word.text.replace(/[|]/g,'').trim();
      const full=dateLabel(label),partial=/^(\d{1,2})[-/.](\d{1,2})$/.exec(label);
      // A reference year is used solely to measure spacing between month/day
      // labels, never returned as the year or used to generate schedule dates.
      const sample=full||(partial?iso(2000,+partial[2],+partial[1]):'');
      if(!sample)continue;
      if(at===0){
        anchorLabel=label;
        if(full&&word.confidence>=65){first=full;year=Number(first.slice(0,4));}
      }
      points.push({at,sample,full:word.confidence>=65&&full});
    }
    points.sort((a,b)=>a.at-b.at);
    const units=[];
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],span=b.at-a.at;
      if(span<1)continue;
      const n=(Date.parse(b.sample)-Date.parse(a.sample))/86400000/span;
      if(n===7)units.push('week');
      if(n===1)units.push('day');
      if(n>=28&&n<=31&&a.sample.endsWith('-01')&&b.sample.endsWith('-01'))units.push('month');
    }
    if(units.length>=2&&new Set(units).size===1)unit=units[0];
    if(unit){
      // A damaged first label is recoverable from later calendar columns.
      // Agreeing independent anchors are required for an inferred start.
      const anchors=points.filter(p=>p.full).map(p=>{
        const date=new Date(p.full);
        if(unit==='month'){
          if(date.getUTCDate()!==1)return '';
          date.setUTCMonth(date.getUTCMonth()-p.at);
        }else date.setUTCDate(date.getUTCDate()-p.at*(unit==='week'?7:1));
        return date.toISOString().slice(0,10);
      });
      if(new Set(anchors).size>1){first='';year='';}
      else if(!first&&anchors[0]&&new Set(points.filter(p=>p.full).map(p=>p.at)).size>=2){
        first=anchors[0];year=Number(first.slice(0,4));
      }
    }
    if(!unit&&!first){
      const compact=compactScale(tokens,axis);
      if(compact)return {...compact,first:'',year:'',inferredAnchor:true};
    }
    return {unit,first,year,anchorLabel};
  }
  // Deal with grouped headers (e.g. Plan / Actual above two pairs of
  // Start / Duration columns). Never label the second pair by position alone.
  function fields(tokens){
    const norm=s=>line(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z%]/g,'');
    const list=tokens.map(t=>({...t,k:norm(t.text),center:t.x+t.w/2}));
    const heads=list.filter(t=>/^(planning|plan|planned|gepland|geplant|realisatie|werkelijk|actual|ist)$/.test(t.k));
    const out=[];
    for(const t of list){
      let field='';
      if(/^(gereed|voortgang|progress|complete|completed|fortschritt|fertig)$/.test(t.k))field='progress';
      const role=/^(start|begin|beginn|aanvang)$/.test(t.k)?'Start':
        /^(duur|ouur|duration|dauer)$/.test(t.k)?'Duration':/^(eind|einde|end|ende|finish)$/.test(t.k)?'End':'';
      if(role){
        const owner=heads.filter(h=>h.y<t.y+t.h/2&&Math.abs(h.center-t.center)<Math.max(h.w,2.1*t.w))
          .sort((a,b)=>Math.abs(a.center-t.center)-Math.abs(b.center-t.center))[0];
        if(owner)field=(/^(realisatie|werkelijk|actual|ist)$/.test(owner.k)?'actual':'planned')+role;
        else if(list.filter(w=>w.k===t.k).length===1&&!heads.length)field='planned'+role;
      }
      if(field)out.push({field,x:t.center});
    }
    return out.filter(v=>out.filter(t=>t.field===v.field).length===1).sort((a,b)=>a.x-b.x);
  }
  async function header(c,x,y,w,h,ocr,token){
    x=Math.round(x);y=Math.round(y);w=Math.min(Math.round(w),c.width-x);h=Math.round(h);
    if(x<0||y<0||w<12||h<4)return [];
    const scale=clamp(Math.round(68/h),2,7);
    const g=sheet(w*scale+34,h*scale+34),pixels=c.getContext('2d').getImageData(x,y,w,h).data;
    let dark=0;
    for(let p=1;p<pixels.length;p+=4)if(pixels[p]<145)dark++;
    g.filter=dark>pixels.length*.12?'invert(1) grayscale(1) contrast(170%)':'grayscale(1) contrast(140%)';
    g.drawImage(c,x,y,w,h,17,17,w*scale,h*scale);
    return (await words(ocr,g,token)).map(t=>({...t,x:x+(t.x-17)/scale,y:y+(t.y-17)/scale,w:t.w/scale,h:t.h/scale}));
  }
  // Remove horizontal rules and alternating row fills. Resample before
  // applying contrast so that small antialiased letters retain their edges.
  function paint(g,c,x,w,row,top,height,scale,numeric){
    const wide=Math.round(w*scale),high=Math.round(height*scale);
    const y=clamp(Math.round(row.y+row.h/2-height/2)+(numeric?1:0),0,c.height-height);
    g.drawImage(c,x,y,w,height,20,top,wide,high);
    const img=g.getImageData(20,top,wide,high),p=img.data;
    const hist=new Uint32Array(256),background=new Uint8Array(high);
    for(let j=0;j<high;j++){
      const values=new Uint32Array(256);
      for(let i=0;i<wide;i++)values[p[(j*wide+i)*4+1]]++;
      let total=0;
      for(let k=0;k<256;k++){
        hist[k]+=values[k];total+=values[k];
        if(total<wide*.82)background[j]=k;
      }
    }
    const bg=median([...background]);let fg=0,count=0;
    while(count<wide*high*.018&&fg<255)count+=hist[fg++];
    const contrast=bg-fg;
    for(let j=0;j<high;j++)for(let i=0;i<wide;i++){
      const k=(j*wide+i)*4;
      const v=numeric?255-Math.max(0,background[j]-p[k+1]-10)*1.65:
        255-(background[j]-p[k+1]-Math.max(4,contrast*.065))*306/Math.max(28,contrast*.91);
      p[k]=p[k+1]=p[k+2]=v;
    }
    g.putImageData(img,20,top);
    return {obscured:bg<125,contrast};
  }
  async function scan(c,box,rows,ocr,token,progress,numeric=false){
    const x=clamp(Math.round(box.x),0,c.width-1),w=clamp(Math.round(box.w),1,c.width-x);
    const height=clamp(Math.round(median(rows.map(r=>r.h))*.87),7,70);
    const scale=Math.min(6,Math.max(1,Math.round(50/height)),1600/w);
    const pitch=Math.round(height*scale)+16,size=Math.min(48,Math.floor(4020/pitch)),out=[];
    for(let start=0;start<rows.length;start+=size){
      check(token);
      const chunk=rows.slice(start,start+size),g=sheet(Math.round(w*scale)+40,pitch*chunk.length+20);
      const entries=chunk.map((r,j)=>({...paint(g,c,x,w,r,18+j*pitch,height,scale,numeric),tokens:[]}));
      const tokens=await words(ocr,g,token,numeric);
      for(const t of tokens){
        const j=Math.floor((t.y+t.h/2-10)/pitch);
        if(entries[j]&&t.h<=pitch)entries[j].tokens.push({...t,x:x+(t.x-20)/scale,w:t.w/scale,h:t.h/scale});
      }
      for(const entry of entries)entry.tokens.sort((a,b)=>a.x-b.x);
      out.push(...entries);progress?.(out.length/rows.length);
    }
    return out;
  }
  function values(tokens,cols){
    const out={};
    for(let i=0;i<cols.length;i++){
      const {x,field}=cols[i],span=Math.min(x-(cols[i-1]?.x??-Infinity),(cols[i+1]?.x??Infinity)-x);
      const near=tokens.filter(t=>Math.abs(t.x+t.w/2-x)<Math.min(50,span*.52)&&t.w<span*1.25);
      if(near.length!==1||near[0].confidence<50)continue;
      const {text:value,w,h}=near[0];
      // A missed leading digit and a merged pair of columns can look like
      // valid numbers. Reject implausible glyph widths rather than shifting.
      if(/^\d+$/.test(value)&&(w>h*value.length*1.03||w<h*value.length*.36))continue;
      if(field==='progress'&&w>h*(value.length+.35))continue;
      if(field==='progress'){
        if(/^\d{1,3}(?:[.,]\d+)?%$/.test(value)){
          const n=Number(value.slice(0,-1).replace(',','.'));
          if(n<=100)out.progress=n;
        }
      }else if(!field.endsWith('End')&&/^[1-9]\d{0,3}$/.test(value)&&Number(value)<5000)out[field]=Number(value);
      else if(!field.endsWith('Duration')&&dateLabel(value))out[field]=dateLabel(value);
    }
    return out;
  }
  // CWS prints the exact inclusive range above the timeline, including the
  // free margin. Validate the pair against the independently measured daily
  // lattice, even if the visible labels are grouped by week or month.
  function printedPeriod(tokens,days){
    const labels=tokens.filter(t=>t.confidence>=65).map(t=>dateLabel(t.text)).filter(Boolean);
    if(labels.length!==2||(Date.parse(labels[1])-Date.parse(labels[0]))/86400000+1!==days)return null;
    return {unit:'day',first:labels[0],year:Number(labels[0].slice(0,4))};
  }
  async function printedScale(canvas,printed,axis,ocr,token){
    if(printed.caption){
      const {x,y,w,h,days}=printed.caption;
      return printedPeriod(await header(canvas,x,y,w,h,ocr,token),days)||{unit:'day',first:''};
    }
    // Read a sample of the header cells stacked vertically. Keep the original
    // column indices and clear the ruling so OCR doesn't merge adjacent dates.
    const count=Math.min(printed.columns,12),width=Math.round(axis.step)-6;
    const h=Math.min(Math.round(printed.height)-6,Math.round(width*.6),90);
    if(h<8)return {};
    const scale=Math.min(5,Math.max(1,Math.round(95/h)),1500/width);
    const pitch=Math.round(h*scale)+18,strip=sheet(Math.round(width*scale)+40,pitch*count+12);
    const y=printed.top+(printed.height-h)/2;
    for(let i=0;i<count;i++)strip.drawImage(canvas,axis.x+i*axis.step+3,y,width,h,20,15+pitch*i,width*scale,h*scale);
    const raw=await words(ocr,strip,token,'date');
    const tokens=raw.map(t=>{
      const i=Math.floor((t.y+t.h/2-6)/pitch);
      return {...t,x:axis.x+(i+.5)*axis.step-t.w/2};
    });
    return scaleFromHeaders(tokens,axis);
  }
  async function read(canvas,chart,ocr,token={},progress){
    check(token);
    if(!canvas?.width||!chart?.rows?.length||chart.rows.length>512||!chart.axis?.step)throw Error('IMAGE_GEOMETRY');
    const {rows,axis}=chart,dy=chart.rowStep||median(rows.map(r=>r.h)),top=rows[0].y;
    const label=chart.label||{x:0,w:axis.x};
    const labels=await scan(canvas,label,rows,ocr,token,n=>progress?.(.5*n,'recognizing text'));
    const left=Math.max(label.x+label.w,axis.x-dy*11.4);
    const hdr=chart.printed?[]:await header(canvas,left,top-2*dy,axis.x-left,dy*2,ocr,token);
    const cols=fields(hdr);
    progress?.(.58,'recognizing text');
    const start=cols.length?Math.max(left,Math.round(cols[0].x-dy)):left;
    const entries=cols.length?await scan(canvas,{x:start,w:axis.x-start},rows,ocr,token,n=>progress?.(.58+.3*n,'recognizing text'),
      cols.some(c=>c.field.endsWith('End'))?'date':true):[];
    const span=Math.min(axis.step*12,450);
    let scale;
    if(chart.printed)scale=await printedScale(canvas,chart.printed,axis,ocr,token);
    else{
      const dates=await header(canvas,axis.x,top-2*dy+1,span,dy*.87,ocr,token);
      scale=scaleFromHeaders(dates,axis);
      if(!scale.first){
        const second=await header(canvas,axis.x,top-dy,span,dy,ocr,token);
        const alternate=scaleFromHeaders(second,axis);
        if(alternate.first||!scale.unit&&alternate.unit)scale=alternate;
        else if(!scale.unit&&weeklyBands(canvas,axis,top,dy))scale.unit='day';
      }
    }
    check(token);
    const output=rows.map((r,i)=>{
      const source=labels[i];
      const tokens=source.tokens.filter(t=>t.confidence>=20&&/[\p{L}\d]/u.test(t.text));
      const confidence=tokens.length?Math.min(...tokens.map(t=>t.confidence)):0;
      let name=line(tokens.map(t=>t.text).join(' '));
      if(source.obscured||source.contrast<45||!/\p{L}{2}/u.test(name)||name.length>240||confidence<30||name.length<4&&confidence<67||r.h<10&&confidence<48&&!/\d/.test(name))name='';
      const metrics=entries[i];
      const nums=metrics&&!metrics.obscured&&!source.obscured&&!r.group&&name?values(metrics.tokens,cols):{};
      const width=(canvas.width-axis.x)/axis.step;
      for(const field of ['actualStart','plannedStart','actualDuration','plannedDuration']){
        if(typeof nums[field]==='number'&&nums[field]>Math.ceil(width)+1)delete nums[field];
      }
      // A joined OCR token can place a duration under a different column.
      // Keep geometry primary when a solitary estimate would conflict with it.
      if(Number.isInteger(r.from)&&Number.isInteger(r.to)){
        if(!nums.plannedDuration&&Number.isInteger(nums.plannedStart)&&nums.plannedStart!==r.from+1)delete nums.plannedStart;
        if(!nums.plannedStart&&Number.isInteger(nums.plannedDuration)&&nums.plannedDuration!==r.to-r.from+1)delete nums.plannedDuration;
      }
      return {...r,group:!!r.group,level:r.level??0,progress:null,actualStart:'',actualDuration:null,plannedStart:'',plannedDuration:null,...nums,
        name,ocrConfidence:confidence,uncertain:!!(r.uncertain||!name||confidence<82||r.h<14||r.group||cols.length||!scale.first)};
    });
    progress?.(1,'recognizing text');
    return {...scale,rows:output,reviewRequired:true,fields:cols.map(c=>c.field)};
  }
  root.CWSVisionOCR=Object.freeze({read,scaleFromHeaders,fields,values,weeklyBands,printedPeriod});
})(typeof window==='undefined'?globalThis:window);
