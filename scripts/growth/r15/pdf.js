/* CWS Planning • local A3 projections. No HTML rendering, URLs or uploads. */
(() => {
  'use strict';
  window.cwsPrintProject = (d, view, lang) => {
    const pdf = new window.jspdf.jsPDF({orientation:'landscape',unit:'pt',format:'a3',compress:true,putOnlyUsedFonts:true});
    const {weeks, tasks, crews} = d;
    const t = (nl,en,de) => lang==='en'?en:lang==='de'?de:nl;
    const numbers = new Intl.NumberFormat(t('nl-NL','en-GB','de-DE'));
    const number = n => numbers.format(n);
    const sum = a => a.reduce((x,y)=>x+y,0);
    const range = n => Array.from({length:n},(_,i)=>i);
    const indices = range(weeks);
    const parts = (items,n) => range(Math.ceil(items.length/n)).map(i=>items.slice(n*i,n*(i+1)));
    const taskHours = tasks.map(a=>sum(a.alloc));
    const need = crews.map((crew,c)=>indices.map(w=>sum(tasks.filter(a=>a.crew===c).map(a=>a.alloc[w+1-a.first]||0))));
    const total = indices.map(w=>sum(need.map(c=>c[w])));
    const allHours = sum(total);
    const title = {
      gantt:t('Bouwplanning','Construction schedule','Bauzeitenplan'),
      capacity:t('Capaciteit','Capacity','Kapazität'),
      board:t('Planbord','Work board','Plantafel')
    }[view];
    if(!title) throw new RangeError('view');
    const ink='#112b46',blue='#155cc4',white='#ffffff',slate='#48617a',pale='#edf4fb',wash='#f6f9fc',line='#ccdbea';
    const red='#aa2534',green='#006551',mint='#e5f6ef',rose='#ffeaed';
    const left=30,right=pdf.internal.pageSize.getWidth()-left,width=right-left;
    const start=122,bottom=724,usable=bottom-start;
    const crewTitle=t('Ploeg','Crew','Team'), hoursTitle=t('Uren','Hours','Std.'), totalTitle=t('Totaal','Total','Gesamt');
    const labels=[t('Beschikbaar','Available','Verfügbar'),t('Benodigd','Required','Bedarf'),t('Verschil','Balance','Differenz')];
    const shortHours=t('u','h','Std.');
    const colors=crews.map((c,i)=>/^#[0-9a-f]{6}$/i.test(c.color)?c.color:[blue,'#087966','#516781','#6A53B2'][i%4]);
    const contrast = col => {
      const l=[1,3,5].map(i=>parseInt(col.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
      return l[0]*.2126+l[1]*.7152+l[2]*.0722>.18?'#061420':white;
    };
    // jsPDF standard fonts support Western European text. Keep names as plain text.
    const plain = s => String(s??'').normalize('NFC').replace(/\s+/g,' ').replace(/[–—−]/g,'-')
      .replace(/[“”]/g,'"').replace(/[‘’]/g,"'").replace(/[^\x20-\x7e\xa0-\xff]/g,'?').trim();
    const text = (x,y,s,size=10,color=ink,bold=false,max=width,align='left')=>{
      const raw=String(s??'').normalize('NFC').replace(/\s+/g,' ').replace(/[\x00-\x1f\x7f-\x9f]/g,'').trim();
      // Rasterise only user-supplied strings outside the Western European font,
      // with browser font fallback. Never place imported text in the DOM.
      if(/[^\x20-\x7e\xa0-\xff“”„‘’−–—]/.test(raw)&&typeof document!=='undefined'){
        const scale=3.5;
        const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
        if(ctx){
          const font=(pt)=>(bold?'700 ':'400 ')+(scale*pt)+'px Arial, sans-serif';
          ctx.font=font(size);
          size=Math.min(size,Math.max(8,size*max*scale/(ctx.measureText(raw).width||1)));
          ctx.font=font(size);
          const parts=Array.from(raw);
          let value=raw;
          while(parts.length>1&&ctx.measureText(value).width>max*scale){parts.pop();value=parts.join('')+'...';}
          canvas.width=Math.ceil(Math.min(max,ctx.measureText(value).width/scale+.6)*scale);
          canvas.height=Math.ceil(size*1.35*scale);
          ctx.font=font(size);
          ctx.fillStyle=color;
          ctx.textBaseline='middle';
          ctx.fillText(value,0,canvas.height/2,canvas.width);
          const w=canvas.width/scale,h=canvas.height/scale;
          pdf.addImage(canvas.toDataURL('image/png'),'PNG',x-(align==='right'?w:align==='center'?w/2:0),y-h/2,w,h);
          return;
        }
      }
      let value=plain(s);
      pdf.setFont('helvetica',bold?'bold':'normal');
      pdf.setFontSize(size);
      let len=pdf.getTextWidth(value);
      if(len>max){
        size=Math.max(Math.min(size,8),size*max/len*.99);
        pdf.setFontSize(size);
        len=pdf.getTextWidth(value);
        if(len>max){
          let a=0,b=value.length;
          while(a<b){
            const m=Math.ceil((a+b)/2);
            if(pdf.getTextWidth(value.slice(0,m)+'...')<=max) a=m;
            else b=m-1;
          }
          value=value.slice(0,a)+'...';
        }
      }
      pdf.setTextColor(color);
      pdf.text(value,x,y+size*.34,{align});
    };
    const center=(x,y,w,s,size=10,color=ink,bold=true)=>text(x+w/2,y,s,size,color,bold,w-4,'center');
    const box=(x,y,w,h,color,r=0)=>{
      pdf.setFillColor(color);
      if(r) pdf.roundedRect(x,y,w,h,r,r,'F');
      else pdf.rect(x,y,w,h,'F');
    };
    const rule=(x,y,x2,y2,c=line,w=.45)=>{
      pdf.setDrawColor(c);pdf.setLineWidth(w);pdf.line(x,y,x2,y2);
    };
    const date=(w,delta=0,year=false)=>{
      if(!/^\d{4}-\d{2}-\d{2}$/.test(d.start||''))return '';
      const dt=new Date(Date.parse(d.start+'T00:00:00Z')+(w*7+delta)*86400000);
      return Number.isFinite(+dt)?dt.toLocaleDateString(t('nl-NL','en-GB','de-DE'),{day:'2-digit',month:'2-digit',...(year?{year:'numeric'}:{}),timeZone:'UTC'}):'';
    };
    const weekTitle=t('Projectweek','Project week','Projektwoche');
    const period=ws=>weekTitle+' '+(ws[0]+1)+(ws.length>1?' - '+(ws[ws.length-1]+1):'');
    const meta=[[weeks,t('Projectweken','Project weeks','Projektwochen')],[tasks.length,t('Taken','Tasks','Aufgaben')],[crews.length,t('Ploegen','Crews','Teams')],[number(allHours),t('Geplande uren','Planned hours','Geplante Stunden')]];
    pdf.setProperties({title:'CWS Planning | '+title+' | '+plain(d.project),author:'CWS Planning',creator:'CWS Planning'});
    function header(ws,page,n){
      if(page)pdf.addPage('a3','landscape');
      text(left,31,'CWS',15,blue,true);
      text(left+40,31,'Planning',15,ink,true);
      rule(left+119,23,left+119,39);
      text(left+134,31,period(ws)+(date(ws[0])?'     /     '+date(ws[0],0,true)+' - '+date(ws[ws.length-1],4,true):''),10,slate,true);
      text(left,63,title,24,ink,true,257);
      const x=left+Math.min(257,pdf.getTextWidth(title))+17;
      rule(x,51,x,75,line,1);
      text(x+17,63,d.project,20,blue,false,right-442-x-17);
      meta.forEach(([n,label],i)=>{
        const x=right-398+i*103;
        rule(x-14,31,x-14,72);
        text(x,42,n,18,ink,true,88);
        text(x,65,label,10,slate,false,90);
      });
      rule(left,786,right,786,line,.85);
      text(left,805,'www.cws-planning.com',10,blue,true);
      center(left+185,805,width-370,t('De projecttotalen omvatten alle weken. De kolommen tonen de aangegeven periode.','Project totals cover all weeks. Columns show the selected period.','Die Projektsummen umfassen alle Wochen. Die Spalten zeigen den angegebenen Zeitraum.'),9.2,slate,false);
      text(right,805,t('A3 liggend','A3 landscape','A3 quer')+'     /     '+(page+1)+'   /   '+n,9.5,slate,true,175,'right');
    }
    function axis(x,ws,board=false){
      const dx=(right-x)/ws.length;
      box(left,start-34,width,34,ink);
      ws.forEach((w,k)=>{
        const xx=x+k*dx;
        if(Math.floor(w/5)%2===0)box(xx,start-34,dx,34,'#1f4061');
        if(w%5===0)rule(xx,start-34,xx,start,'#8ba8c7');
        center(xx,start-(date(w)?22:17),dx,board?weekTitle+' '+(w+1):w+1,board?11:10,white);
        if(date(w))center(xx,start-9,dx,board?date(w)+' - '+date(w,4):date(w).replace(/\.$/,''),board?9:7.7,'#d9eaff',false);
      });
      return dx;
    }
    function totals(x,ws,y){
      const dx=(right-x)/ws.length;
      box(left,y,width,25,ink);
      text(left+10,y+12.5,view==='board'?totalTitle:t('Geplande projecturen','Planned project hours','Geplante Projektstunden'),10,white,true,x-left-75);
      text(x-7,y+12.5,number(allHours),10,white,true,66,'right');
      ws.forEach((w,j)=>center(x+j*dx,y+12.5,dx,number(total[w]),10,white));
    }
    function gantt(ws,rows){
      const ids=left+32,col=ids+226,pred=col+109,hours=pred+60,x=hours+47;
      const dx=axis(x,ws),rh=Math.min(24,usable/rows.length);
      center(left,105,ids-left,t('Nr.','No.','Nr.'),9,white);
      text(ids+6,105,t('Activiteit','Activity','Vorgang'),10,white,true);
      text(col+6,105,crewTitle,10,white,true);
      center(pred,105,hours-pred,t('Na taak','After task','Vorgänger'),9,white);
      center(hours,105,x-hours,hoursTitle,9,white);
      rows.forEach((id,j)=>{
        const a=tasks[id],y=start+j*rh,cy=y+rh/2,c=colors[a.crew];
        if(j%2)box(left,y,width,rh,wash);
        ws.forEach((w,k)=>{
          if(Math.floor(w/5)%2===0)box(x+k*dx,y,dx,rh,j%2?pale:'#f5f8fc');
        });
        center(left,cy,ids-left,id+1,9,slate,false);
        text(ids+6,cy,a.name,10,ink,false,col-ids-12);
        box(col+6,cy-3.5,7,7,c,1.8);
        text(col+18,cy,crews[a.crew].name,9.5,ink,false,pred-col-22);
        center(pred,cy,hours-pred,a.after?.join(',')||'-',9,slate,false);
        text(x-6,cy,number(taskHours[id]),9.6,ink,true,x-hours-10,'right');
        const h=Math.min(16,rh-2.2);
        ws.forEach((w,k)=>{
          if(w+1<a.first||w+1>a.last)return;
          const xx=x+k*dx;
          box(xx+1,cy-h/2,dx-2,h,c,1.8);
          center(xx,cy,dx,a.alloc[w+1-a.first],Math.min(9.3,h-.9),contrast(c));
        });
        rule(left,y+rh,right,y+rh);
      });
      const y=start+rh*rows.length;
      for(const q of [ids,col,pred,hours])rule(q,start,q,y);
      ws.forEach((w,k)=>rule(x+k*dx,start,x+k*dx,y,w%5===0?'#99b3ce':line));
      totals(x,ws,y);
      text(left,Math.min(y+46,767),t('De balken tonen de ingezette uren per week. De nummers bij “Na taak” verwijzen naar de directe voorgangers.',
        'Bars show assigned hours per week. The numbers under “After task” identify direct predecessors.',
        'Die Balken zeigen die Stunden je Woche. Die Spalte „Vorgänger“ nennt die unmittelbar vorausgehenden Aufgaben.').replace('„','"'),10,slate);
      text(right,Math.min(y+46,767),crewTitle+'   /   '+t('kleur per ploeg','colour by crew','Farbe je Team'),9.5,blue,true,200,'right');
    }
    function capacity(ws,cs){
      const label=left+137,agg=label+95,x=agg+72;
      const dx=axis(x,ws),rh=Math.min(26,(usable+23)/((cs.length+1)*3));
      text(left+10,105,crewTitle,10,white,true);
      text(label+8,105,hoursTitle,10,white,true);
      text(x-9,105,totalTitle,10,white,true,x-agg-12,'right');
      [...cs,-1].forEach((ci,j)=>{
        const totalRow=ci<0;
        const c=totalRow?null:crews[ci];
        const available=totalRow?sum(crews.map(c=>c.available)):c.available;
        const demand=totalRow?total:need[ci];
        const y=start+j*rh*3;
        box(left,y,label-left,rh*3,totalRow?ink:j%2?wash:white);
        if(c)box(left+8,y+1.5*rh-4,8,8,colors[ci],2);
        text(left+(c?22:8),y+1.5*rh,c?c.name:t('Alle ploegen','All crews','Alle Teams'),10.4,totalRow?white:ink,true,label-left-27);
        for(let r=0;r<3;r++){
          const top=y+rh*r,mid=top+rh/2;
          const row=r===0?indices.map(()=>available):r===1?demand:demand.map(h=>available-h);
          box(label,top,x-label,rh,r===1?wash:pale);
          text(label+8,mid,labels[r],9.6,ink,r!==0,agg-label-12);
          const cell=(xx,w,v,summary)=>{
            const shade=r===2?(v<0?rose:v>0?mint:pale):summary?pale:totalRow||r===0?wash:white;
            const color=r===2?(v<0?red:v>0?green:ink):r===0||(!v&&!totalRow)?slate:ink;
            box(xx,top,w,rh,shade);
            const val=(v>0&&r===2?'+':'')+number(v);
            if(summary)text(xx+w-8,mid,val,10,color,true,w-12,'right');
            else center(xx,mid,w,val,9.8,color,totalRow||r===2||(r===1&&v>0));
          };
          cell(agg,x-agg,sum(row),true);
          ws.forEach((w,k)=>cell(x+k*dx,dx,row[w],false));
          rule(label,top+rh,right,top+rh);
        }
        rule(left,y+rh*3,right,y+rh*3,'#9bb7d6',.7);
      });
      const end=start+(cs.length+1)*rh*3;
      for(const q of [label,agg])rule(q,start,q,end);
      ws.forEach((w,k)=>rule(x+k*dx,start,x+k*dx,end,w%5===0?'#99b3ce':line));
      const gaps=cs.flatMap(c=>ws.map(w=>crews[c].available-need[c][w])).filter(n=>n<0);
      text(left,767,t('Het verschil is de beschikbare tijd min de benodigde uren. Een tekort bij één ploeg blijft zichtbaar, ook bij ruimte elders.',
        'Balance equals available hours minus required hours. Check each crew even if overall capacity is sufficient.',
        'Die Differenz ergibt sich aus Verfügbarkeit minus Bedarf. Prüfen Sie Engpässe auch bei ausreichender Gesamtkapazität.'),10,slate);
      text(right,767,t('Tekorten op dit blad','Shortfalls on this page','Engpässe auf diesem Blatt')+'     '+number(-sum(gaps)||0)+' '+shortHours,10,gaps.length?red:green,true,270,'right');
    }
    // Each crew block can split on a task boundary for large imported schedules.
    function boardPages(ws){
      const groups=[];
      let blocks=[],used=0;
      const next=()=>{if(blocks.length)groups.push({ws,rows:blocks});blocks=[];used=0;};
      for(let ci=0;ci<crews.length;ci++){
        const cells=ws.map(w=>tasks.map((a,id)=>({a,id,h:a.alloc[w+1-a.first]})).filter(e=>e.a.crew===ci&&e.h>0));
        const count=Math.max(0,...cells.map(col=>col.length));
        let offset=0;
        do{
          const height=count?26+33*(count-offset):31;
          if(used+height>usable&&blocks.length) next();
          const n=Math.min(count-offset,Math.floor((usable-26)/33));
          blocks.push({ci,cells:cells.map(col=>col.slice(offset,offset+n)),offset,height:n?26+33*n:31});
          used+=n?26+33*n:31;
          offset+=n;
        }while(offset<count);
      }
      next();
      return groups;
    }
    function board(ws,blocks){
      const x=left+160,dx=axis(x,ws,true);
      const scale=Math.min(1.7,usable/sum(blocks.map(b=>b.height)));
      text(left+10,105,crewTitle,10,white,true);
      let y=start;
      for(const {ci,cells,offset,height:baseHeight} of blocks){
        const height=baseHeight*scale;
        const c=crews[ci];
        box(left,y,x-left,height,wash);
        box(left,y,4,height,colors[ci]);
        text(left+11,y+(height<40?9:15),c.name,10.5,ink,true,x-left-18);
        text(left+11,y+(height<40?22:31),c.available+' '+shortHours+' / '+t('week','week','Woche'),9,slate);
        if(offset)text(left+11,y+46,t('Vervolg','Continued','Fortsetzung'),9,blue,true);
        cells.forEach((items,k)=>{
          const xx=x+dx*k,w=ws[k],h=need[ci][w],spare=c.available-h;
          box(xx,y,dx,23*scale,spare<0?rose:h?pale:wash);
          const value=offset?t('Vervolg','Continued','Fortsetzung'):h?(number(h)+' / '+number(c.available)+' '+shortHours+(spare<0?'   ('+number(spare)+')':'')):'-';
          center(xx,y+11.5*scale,dx,value,9.8,spare<0?red:h?ink:slate);
          items.forEach(({a,id,h},m)=>{
            const top=y+(26+m*33)*scale;
            box(xx+4,top,dx-8,30*scale,wash,2);
            box(xx+4,top,2.4,30*scale,colors[ci]);
            text(xx+11,top+8*scale,'T'+(id+1),Math.min(10,8.6*scale),slate,true);
            text(xx+dx-10,top+8*scale,number(h)+' '+shortHours,Math.min(11,9*scale),ink,true,dx-55,'right');
            text(xx+11,top+21*scale,a.name,Math.min(11,9.5*scale),ink,false,dx-20);
          });
          rule(xx,y,xx,y+height);
        });
        y+=height;
        rule(left,y,right,y);
      }
      totals(x,ws,y);
      text(left,Math.min(y+46,767),t('Per ploeg staan de benodigde en beschikbare uren naast elkaar. Rood geeft een tekort aan. T verwijst naar het taaknummer.',
        'Crew rows show required and available hours. Red indicates a shortfall. T identifies the task number.',
        'Je Team stehen Bedarf und Verfügbarkeit nebeneinander. Rot zeigt einen Engpass an. T steht für die Aufgabennummer.'),10,slate);
    }
    // Widen week cells for large imported quantities instead of cutting numbers.
    const maxTotal=Math.max(...total);
    const cols=view==='board'?5:view==='capacity'
      ?Math.max(maxTotal,sum(crews.map(c=>c.available)))>9999?16:26
      :maxTotal>9999?14:maxTotal>999?22:26;
    const pages = parts(indices,cols).flatMap(ws=>{
      if(view==='board')return boardPages(ws);
      const capacityView=view==='capacity';
      return parts(range(capacityView?crews.length:tasks.length),capacityView?8:50).map(rows=>({ws,rows}));
    });
    pages.forEach(({ws,rows},i)=>{
      header(ws,i,pages.length);
      ({gantt,capacity,board})[view](ws,rows);
    });
    return pdf.output('blob');
  };
})();
