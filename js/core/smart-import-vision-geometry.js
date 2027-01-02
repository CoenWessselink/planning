/* Local Gantt geometry. Work in canvas coordinates and retain fractional grid
   spacing so rounding at the left edge never accumulates across the chart. */
(function(root){
  'use strict';
  const {min,max,round,ceil,floor,abs,hypot}=Math;
  const tau=Math.PI*2;
  function runs(size,test,gap=0){
    const out=[];
    let a=-1,b;
    for(let i=0;i<size;i++)if(test(i)){
      if(a>=0&&i-b>gap){out.push([a,b]);a=-1;}
      if(a<0)a=i;
      b=i+1;
    }
    if(a>=0)out.push([a,b]);
    return out;
  }
  // Estimate the strongest lattice, including its phase. Clipping weights
  // stops one thick divider or a frozen column dominating the fitted grid.
  function lattice(points,extent,lo,hi){
    let best={confidence:0,score:0},total=0;
    for(const [,v] of points)total+=v;
    if(!total)return best;
    function sample(k){
      const step=extent/k,angle=tau/step;
      let a=0,b=0;
      for(const [x,v] of points){a+=v*Math.cos(x*angle);b+=v*Math.sin(x*angle);}
      const confidence=hypot(a,b)/total;
      const score=confidence*(step/lo)**.16;
      if(score>best.score)best={step,phase:Math.atan2(b,a)/angle,score,confidence};
    }
    // Search in cycles over the whole extent, then refine just the peak.
    for(let k=extent/hi;k<=extent/lo;k+=.24)sample(k);
    if(best.step){
      const center=extent/best.step;
      for(let k=max(extent/hi,center-.24);k<=min(extent/lo,center+.24);k+=.018)sample(k);
    }
    return best;
  }
  function detect(rgba,width,height){
    const w=width,h=height,n=w*h;
    if(!Number.isInteger(w)||!Number.isInteger(h)||w<100||h<36||
       max(w,h)>4096||n>5000000||rgba?.length!==4*n)return null;
    const light=new Uint8Array(n),sat=new Uint8Array(n),paper=new Uint16Array(h);
    for(let i=0,j=0;i<n;i++,j+=4){
      const r=rgba[j],g=rgba[j+1],b=rgba[j+2];
      if(rgba[j+3]<128)light[i]=255;
      else{light[i]=(r+2*g+b)>>2;sat[i]=max(r,g,b)-min(r,g,b);}
      if(light[i]>195)paper[floor(i/w)]++;
    }
    // A broad paper band isolates a sheet from surrounding browser UI.
    const areas=runs(h,y=>paper[y]>w*.32,round(w*.031)).filter(([a,b])=>b-a>=34);
    const weight=([a,b])=>(b-a)*(1-.32*a/h);
    areas.sort((a,b)=>weight(b)-weight(a));
    if(!areas.length)return null;
    const [top,bottom]=areas[0],heightPx=bottom-top;
    const grid=[],density=new Uint16Array(h);
    const colored=i=>(sat[i]>=18&&light[i]<219)||(sat[i]>=16&&light[i]<125);
    for(let y=top+1;y<bottom-1;y++){
      let total=0;
      for(let x=floor(w*.4);x<w*.97;x++){
        const i=y*w+x;
        total+=max(0,min(30,light[i-w]+light[i+w]-2*light[i]));
      }
      for(let x=floor(w*.12);x<w;x++)if(colored(y*w+x))density[y]++;
      const strength=total/(w*.57)-.18;
      if(strength>0)grid.push([y,min(9,strength)]);
    }
    const pitch=lattice(grid,heightPx,max(4.5,w/350),min(90,heightPx/4));
    if(pitch.confidence<.15)return null;
    // Sparse charts without rules can have a harmonic at the thickness
    // of a bar. Prefer the actual pitch when independent stripes agree.
    const stripes=runs(h,y=>density[y]>=max(3,w*.006)).filter(([a,b])=>b-a>=2);
    const distances=stripes.slice(1).map(([a,b],i)=>(a+b-stripes[i][0]-stripes[i][1])/2);
    const period=distances.sort((a,b)=>a-b)[floor(distances.length/2)];
    const independentStripes=distances.length>=4&&period>pitch.step*1.72&&period<pitch.step*4.3&&
      distances.filter(d=>abs(d-period)<period*.08).length>=distances.length*.8;
    if(independentStripes){
      pitch.step=period;
      pitch.phase=(stripes[0][0]+stripes[0][1]-period)/2;
    }
    const dy=pitch.step;
    const bands=[];
    for(let y=pitch.phase+ceil((top-pitch.phase-1)/dy)*dy;y+dy<=bottom+1;y+=dy){
      const a=round(y+.18*dy),b=round(y+.82*dy);
      const ink=new Uint8Array(w);
      for(let j=a;j<b;j++)for(let x=0;x<w;x++)if(colored(j*w+x))ink[x]++;
      const blobs=runs(w,x=>ink[x]>=(b-a)*.44,1)
        .filter(([l,r])=>r-l>=3&&r-l<=w*.45&&l>w*.075&&r>w*.12);
      // A white inset can leave only narrow strokes at each end of a bar.
      const spans=blobs.filter(([l,r],i)=>r-l>=min(5,dy*.34)||
        (i>0&&l-blobs[i-1][1]<dy*.94)||(i+1<blobs.length&&blobs[i+1][0]-r<dy*.94));
      const row={y:max(top,round(y)),h:min(bottom,round(y+dy))-max(top,round(y)),spans};
      bands.push(row);
    }
    // A percentage column is left-anchored and repeats across many rows.
    const coverage=new Uint16Array(w);
    for(const {spans} of bands)for(const [a,b] of spans)for(let x=a;x<b;x++)coverage[x]++;
    for(const row of bands){
      row.spans=row.spans.filter(([a,b])=>coverage[floor((a+b)/2)]<bands.length*.66);
      if(row.spans.length>1){
        const chroma=([a,b])=>{
          let peak=0;
          for(let x=a;x<b;x++)peak=max(peak,sat[(row.y+floor(row.h/2))*w+x]);
          return peak;
        };
        if(row.spans.some(span=>chroma(span)>56))row.spans=row.spans.filter(span=>chroma(span)>32);
      }
      let i=row.spans.length-1;
      if(i<0)continue;
      let [l,r]=row.spans[i];
      while(i>0&&l-row.spans[i-1][1]<dy*.94){
        const prev=row.spans[i-1],mid=(row.y+floor(row.h/2))*w;
        if(sat[mid+floor((prev[0]+prev[1])/2)]<30&&sat[mid+floor((l+r)/2)]>50)break;
        l=row.spans[--i][0];
      }
      row.l=l;row.r=r;
    }
    const blocks=runs(bands.length,i=>bands[i].l!=null,3).sort((a,b)=>(b[1]-b[0])-(a[1]-a[0]));
    if(!blocks.length)return null;
    const [start,end]=blocks[0];
    const active=bands.slice(start,end).filter(r=>r.l!=null);
    const supported=row=>{
      for(const [y,v] of grid)if(abs(y-row.y-row.h)<dy*.23&&v>2.3)return true;
      return false;
    };
    while(active.length&&((!supported(active.at(-1))&&!independentStripes)||
      active.length>1&&active.at(-1).y-active.at(-2).y>1.5*dy&&active.at(-1).l>w*.8))active.pop();
    while(active.length>1&&active[1].y-active[0].y>3.5*dy)active.shift();
    if(active.length>=4&&active[0].l>max(active[1].r,active[2].r,active[3].r))active.shift();
    if(active.length<4)return null;
    // Estimate both edges just inside the detected colour fringe. Compression
    // and subpixel resampling commonly tint the adjacent edge by one pixel.
    const points=[];
    for(const row of active)points.push([row.l+.78,1],[row.r-.78,1]);
    const minX=min(...active.map(r=>r.l)),maxX=max(...active.map(r=>r.r));
    const dx=lattice(points,w,max(4,dy*.32),min(dy*6,w/6));
    if(dx.confidence<.4||maxX-minX<w*.15)return null;
    const step=dx.step;
    const snap=x=>dx.phase+round((x-dx.phase)/step)*step;

    const gray=new Uint16Array(w),letters=new Uint16Array(w);
    for(const row of active){
      const yc=row.y+floor(row.h/2);
      for(let x=0;x<w;x++){
        const i=yc*w+x;
        if(light[i]<225&&sat[i]<16)gray[x]++;
        if(min(light[i],light[i-w],light[i+w])<163&&sat[i]<32)letters[x]++;
      }
    }
    // Include a grey completed section directly preceding a coloured bar.
    // Continuous non-working columns are never mistaken for a completion.
    function completed(row,x){
      if(x<step*.25||x>=w||gray[x]>.39*active.length)return false;
      const y=row.y+floor(row.h/2);
      let average=0,average2=0,chroma=0;
      for(let j=-1;j<=1;j++){
        for(let k=-1;k<=1;k++){
          const i=(y+round(j*dy*.19))*w+x+round(k*step*.23);
          average+=light[i];average2+=light[i]*light[i];chroma+=sat[i];
        }
      }
      average/=9;
      return average>=105&&average<214&&chroma/9<22&&average2/9-average*average<160;
    }
    for(const row of active){
      // Resolve thin gaps using the measured column width, even when
      // columns are much wider than the height of the task labels.
      for(let j=row.spans.length-1;j>=0;j--){
        const [l,r]=row.spans[j];
        if(row.l-r>step*.53)break;
        row.l=min(row.l,l);
      }
      let left=snap(row.l);
      while(completed(row,round(left-step/2)))left-=step;
      row.left=left;
      row.right=snap(row.r);
    }
    let origin=min(...active.map(row=>row.left));
    // Locate the edge of the label panel. Allow for empty time columns
    // preceding the first scheduled task.
    let textEnd=floor(origin);
    while(textEnd>0&&letters[textEnd-1]<max(2,active.length*.13))textEnd--;
    if(textEnd>0&&origin-textEnd<step*9){
      const gap=origin-textEnd;
      if(gap>step*2.7)origin-=max(0,floor(gap/step)-2)*step;
    }
    if(origin<w*.065)return null;
    const columns=runs(floor(origin),x=>letters[x]>=max(2,active.length*.12),max(2,floor(dy*.62)))
      .filter(([a,b])=>b-a>=2).map(([a,b])=>({x:max(0,a-2),w:b-a+4}));
    const core=columns.filter(c=>c.x<origin*.48).sort((a,b)=>b.w-a.w)[0]||{x:0,w:floor(origin)};
    const left=columns[columns.indexOf(core)-1],right=columns[columns.indexOf(core)+1];
    const x=max(left?left.x+left.w+2:0,round(core.x-dy));
    // Expand a short label to capture its suffix, stopping short of the
    // next attribute column or the gutter immediately before the timeline.
    const gutter=core.w>origin*.5 ? .85*step : 0;
    const next=max(core.x+core.w,round(right ? right.x-dy*.3 : origin));
    const padding=round(core.x+max(2.2*dy,core.w+dy));
    const label={x,w:max(1,min(round(origin-gutter),next,padding)-x)};
    const rows=[];
    let grouped=false;
    for(const row of active){
      const {y,h}=row;
      const from=round((row.left-origin)/step),to=round((row.right-origin)/step)-1;
      if(to<from||row.r-row.l<step*.48)continue;
      const cy=y+floor(h/2);
      let i=cy*w+floor((row.l+row.r)/2);
      for(let x=row.l;x<row.r;x++)if(sat[cy*w+x]>sat[i])i=cy*w+x;
      const color='#'+[0,1,2].map(k=>rgba[i*4+k].toString(16).padStart(2,'0')).join('');
      const segments=[];
      for(const [l,r] of row.spans){
        if(r<=origin||l<origin-2)continue;
        const a=max(0,round((l-origin)/step)),b=round((r-origin)/step)-1;
        if(b<a)continue;
        if(segments.length&&a<=segments.at(-1).to+1)segments.at(-1).to=b;
        else segments.push({from:a,to:b});
      }
      const final=segments.at(-1);
      if(final){final.from=min(final.from,from);final.to=to;}
      const before=bands[bands.indexOf(row)-1];
      if(before&&before.l==null){
        let dark=0;
        for(let x=0;x<origin*.7;x++)if(light[(before.y+floor(before.h/2))*w+x]<170)dark++;
        if(dark>=max(4,dy*.42)&&dark<origin*(grouped ? .6 : .38)){
          rows.push({y:before.y,h:before.h,from:null,to:null,group:true,level:0,color:'',segments:[]});
          grouped=true;
        }
      }
      rows.push({y,h,from:min(from,segments[0]?.from??from),to,color,segments:segments.length?segments:[{from,to}],group:false,level:grouped?1:0});
    }
    const tasks=rows.filter(r=>!r.group);
    const starts=new Set(tasks.map(r=>r.from));
    if(tasks.length<4||starts.size<3)return null;
    // Repeated status badges in a table often line up perfectly with a grid.
    // Require either varied spans or strong evidence of a progression.
    if(tasks.every(r=>r.from===r.to)&&starts.size<tasks.length*.7)return null;

    // A clipped timeline can end before the last numbered activities. Require
    // both a continuing row grid and text in the same identifying columns.
    // Never invent a date when an activity is present without a visible bar.
    function hasText(row,box){
      if(!box)return false;
      const lo=max(1,box.x),hi=min(w-1,box.x+box.w);
      let changes=0;
      for(let y=row.y+round(row.h*.2);y<row.y+row.h*.8;y++){
        for(let x=lo;x<hi;x++){
          const i=y*w+x;
          if(light[i]<180&&abs(light[i]-light[i+1])>11)changes++;
        }
      }
      return changes>=max(4,row.h*.5);
    }
    const last=columns.at(-1);
    const numbered=left&&left.w<dy*2&&left.x+left.w<=label.x;
    const rightText=last&&last.x>label.x+label.w&&last.x+last.w>=origin-step*3;
    if(rightText&&active.filter(row=>hasText(row,last)).length>active.length*.55){
      let phasePending=null;
      for(const row of bands.slice(bands.indexOf(active.at(-1))+1)){
        if(!supported(row))break;
        const {y,h}=row;
        if(!hasText(row,last)){
          if(grouped&&!phasePending&&hasText(row,label)){
            phasePending={y,h,from:null,to:null,group:true,level:0,color:'',segments:[],uncertain:true};
            continue;
          }
          break;
        }
        if(!hasText(row,numbered?left:label))break;
        if(phasePending){rows.push(phasePending);phasePending=null;}
        rows.push({y,h,from:null,to:null,group:false,level:grouped?1:0,color:'',segments:[],uncertain:true});
      }
    }
    const crop={x:0,y:top,w,h:heightPx};
    // Repeated shaded weekends support a day scale. Other scales need
    // an explicit header or a choice by the person reviewing the import.
    const blocked=runs(floor((w-origin)/step),k=>gray[floor(origin+(k+.5)*step)]>active.length*.72);
    let weekends=0;
    for(let i=1;i<blocked.length;i++){
      const [a,b]=blocked[i];
      if(b-a===2&&a-blocked[i-1][0]===7)weekends++;
    }
    const axis={x:origin,step,unit:weekends>=3?'day':'',confidence:min(1,dx.confidence)};
    return {crop,axis,rows,label,columns,rowStep:dy,confidence:min(.98,(pitch.confidence+dx.confidence)/1.6)};
  }
  // Scanned PDF sheets can have just a few bars and very large areas of blank
  // paper. Read their rules first, so repeated harmonics inside a single bar
  // cannot create extra activities. This pass is separate from photo detection.
  function detectPrint(data,w,h){
    if(!Number.isInteger(w)||!Number.isInteger(h)||w<300||h<120||max(w,h)>4096||w*h>5000000||data?.length!==4*w*h)return null;
    const value=(x,y)=>data[4*(y*w+x)+1];
    function rules(n,start,end,vertical){
      const groups=runs(n,i=>{
        let hits=0;
        for(let j=start;j<end;j++)if((vertical?value(i,j):value(j,i))<224)hits++;
        return hits>(end-start)*.77;
      },1);
      return groups.filter(([a,b])=>b-a<=max(5,n*.01)).map(([a,b])=>(a+b)/2);
    }
    const lines=rules(h,floor(w*.08),floor(w*.24),false);
    if(lines.length<4||lines.length>522)return null;
    const same=(a,b)=>abs(a-b)<=max(2,b*.06);
    const header=lines[1]-lines[0],margin=lines[2]-lines[1];
    const framed=same(header,margin)&&header>(lines[3]-lines[2])*1.9;
    const body=framed?2:1,dy=lines[body+1]-lines[body];
    if(dy<7)return null;
    let last=body;
    while(last+1<lines.length&&same(lines[last+1]-lines[last],dy))last++;
    if(last-body<2||last-body>512)return null;
    const cols=rules(w,ceil(lines[body-1]+2),floor(lines[last]-2),true);
    if(cols.length<6)return null;
    const right=cols.at(-1),sheetWidth=right-cols[0];
    if(sheetWidth<w*.5)return null;
    let left,step,caption;
    if(framed){
      // A printed CWS sheet has matching calendar bands above and below
      // five table columns. The variable-width task column is not an anchor.
      const unit=sheetWidth/412;
      if(!same(lines[last+1]-lines[last],margin)||!same(margin,24*unit)||
         ![10,0,28,41,13].every((v,i)=>!v||same(cols[i+1]-cols[i],v*unit)))return null;
      left=cols[5];
      if(right-left<w*.33)return null;
      // Measure the actual day pitch, also for week/month headings. Do not
      // infer it from the date range until the two independent readings agree.
      const points=[];
      for(let x=ceil(left)+1;x<right-1;x++){
        let edge=0;
        for(let i=body;i<last;i++){
          const y=round(lines[i]+dy*.12);
          edge+=max(0,min(18,value(x-1,y)+value(x+1,y)-2*value(x,y)));
        }
        if(edge>(last-body)*3)points.push([x,min((last-body)*10,edge)]);
      }
      const grid=lattice(points,right-left,3,(right-left)/8);
      if(grid.confidence<.45)return null;
      const days=round((right-left)/grid.step);
      if(days<8||days>5000||points.length<days*.4)return null;
      step=(right-left)/days;
      caption={x:cols[0]+sheetWidth*.27,y:lines[0]+header*.58,w:sheetWidth*.46,h:header*.34,days};
    }else{
      // One heading row over a regular ruled calendar. Require distinct task
      // and time areas and never guess a scale from the bar colours.
      const pitch=right-cols.at(-2);
      let i=cols.length-2;
      while(i>0&&same(cols[i]-cols[i-1],pitch))i--;
      if(i<1||i>2||cols.length-i<5||pitch<10||cols[i]-cols[i-1]<pitch*1.1)return null;
      left=cols[i];step=(right-left)/(cols.length-1-i);
    }
    const labelIndex=framed?1:cols.indexOf(left)-1;
    const label={x:ceil(cols[labelIndex])+2,w:floor(cols[labelIndex+1]-cols[labelIndex])-5};
    const rows=[];
    for(let i=body;i<last;i++){
      const y=round(lines[i]),height=round(lines[i+1])-y;
      const spans=runs(floor(right),x=>{
        if(x<floor(left))return false;
        let hits=0;
        for(let j=y+1;j<y+height-1;j++){
          const k=(j*w+x)*4,r=data[k],g=data[k+1],b=data[k+2];
          if(max(r,g,b)-min(r,g,b)>52&&r+g+b<610)hits++;
        }
        if(hits<=height*.26)return false;
        if(hits<height*.88)return true;
        // On CWS prints the blue today line is drawn behind the bars.
        // Only count a saturated column if both black horizontal borders
        // of a bar cross it. A marker alone or in a real gap has neither.
        if(!framed)return false;
        let upper=false,lower=false;
        for(let d=ceil(height*.1);d<=height*.3;d++){
          upper ||= value(x,y+d)<54;
          lower ||= value(x,y+height-d)<54;
        }
        return upper&&lower&&value(x,y+floor(height/2))>=54;
      },max(1,floor(min(height*.08,step*.49)))).filter(([a,b])=>b-a>=max(2,step*.42));
      // Never fill a break between distinct bars. Keep the row available
      // for manual review with its dates blank and the interruption flagged.
      const segments=spans.map(([a,b])=>({from:max(0,round((a-left)/step)),to:round((b-left)/step)-1}));
      const first=spans[0],end=spans.at(-1);
      let from=segments[0]?.from??null,to=segments.at(-1)?.to??null;
      if(first&&(spans.length>1||to<from||abs(first[0]-left-from*step)>max(1.7,step*.22)||
        abs(end[1]-left-(to+1)*step)>max(1.7,step*.22)))from=to=null;
      if(from==null){
        let dark=0;
        for(let j=y+2;j<y+height-2;j++)for(let x=label.x;x<label.x+label.w;x++)if(value(x,j)<152)dark++;
        if(dark<height*.5)continue;
      }
      rows.push({y,h:height,from,to,segments,group:false,level:0,uncertain:true});
    }
    const dated=rows.filter(r=>r.from!=null);
    if(dated.length<2||new Set(dated.map(r=>r.from)).size<2||dated.length<rows.length*.5)return null;
    return {crop:{x:0,y:0,w,h},axis:{x:left,step,unit:framed?'day':''},rows,label,rowStep:dy,
      printed:{caption,top:lines[body-1],height:lines[body]-lines[body-1],columns:round((right-left)/step)}};
  }
  root.CWSVisionGeometry=Object.freeze({detect,detectPrint});
})(typeof window==='undefined'?globalThis:window);
