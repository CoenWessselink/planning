/* A time axis measures calendar columns. All calculations are UTC date-only.
   An absent year or scale never falls back to the current date. */
((root)=>{
  'use strict';
  function valid(iso){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(iso)||iso<'1900-01-01'||iso>'2199-12-31')return false;
    const d=new Date(iso+'T00:00:00Z');
    return Number.isFinite(+d)&&d.toISOString().slice(0,10)===iso;
  }
  function shift(first,unit,n){
    if(!valid(first)||!Number.isInteger(n)||n<0||n>5000||!['day','week','month'].includes(unit))return '';
    const d=new Date(first+'T00:00:00Z');
    if(unit==='month'){
      if(d.getUTCDate()!==1)return '';
      d.setUTCMonth(d.getUTCMonth()+n);
    }else d.setUTCDate(d.getUTCDate()+n*(unit==='week'?7:1));
    return d.toISOString().slice(0,10);
  }
  function range(first,unit,from,to){
    if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<from)return ['',''];
    const start=shift(first,unit,from),next=shift(first,unit,to+1);
    if(!next||!valid(start))return ['',''];
    const end=new Date(Date.parse(next)-86400000).toISOString().slice(0,10);
    return valid(end)?[start,end]:['',''];
  }
  function position(first,unit,date){
    if(!valid(date)||!shift(first,unit,0))return null;
    const d=new Date(date),a=new Date(first);
    return unit==='month'?(d.getUTCFullYear()-a.getUTCFullYear())*12+d.getUTCMonth()-a.getUTCMonth():
      Math.floor((d-a)/(86400000*(unit==='week'?7:1)));
  }
  const whole=v=>v!=null&&v!==''&&Number.isInteger(Number(v))&&Number(v)>0&&Number(v)<5000;
  function projection(first,unit,row){
    const planned=range(first,unit,row.from,row.to);
    const actual=whole(row.actualStart)&&whole(row.actualDuration)?
      range(first,unit,Number(row.actualStart)-1,Number(row.actualStart)+Number(row.actualDuration)-2):['',''];
    for(const [i,key] of ['start','end'].entries()){
      if(row[key]!=null)planned[i]=row[key];
      const k=i===0?'actualStart':'actualEnd';
      if(valid(row[k]))actual[i]=row[k];
      const override=i===0?'realStart':'realEnd';
      if(row[override]!=null)actual[i]=row[override];
    }
    return {start:planned[0],end:planned[1],actualStart:actual[0],actualEnd:actual[1]};
  }
  function normalize(r){
    const numbers=whole(r.plannedStart)&&whole(r.plannedDuration);
    const a=Number(r.plannedStart)-1,b=a+Number(r.plannedDuration)-1;
    const group=!!r.group;
    const conflict=numbers&&(r.from!==a||r.to!==b);
    const progress=r.progress!=null&&r.progress!==''&&Number(r.progress)>=0&&Number(r.progress)<=100?Number(r.progress):null;
    return {...r,group,name:String(r.name||'').trim(),progress,level:Number.isInteger(r.level)&&r.level>=0?Math.min(r.level,20):0,
      ...(valid(r.plannedStart)&&valid(r.plannedEnd)?{start:r.plannedStart,end:r.plannedEnd}:{}),
      ...(numbers&&r.from==null?{from:a,to:b}:{}),
      uncertain:!!(r.uncertain||conflict||!r.name||r.segments?.length>1||(!group&&r.from==null)),conflict,include:true};
  }
  function workdayInRange(start,end,calendar={}){
    // Use the same calendar convention as the final Gantt import. A true
    // override marks a closed date. A false override reopens that day.
    if(!valid(start)||!valid(end)||start>end)return false;
    for(let n=Date.parse(start);n<=Date.parse(end);n+=86400000){
      const d=new Date(n),key=d.toISOString().slice(0,10),day=d.getUTCDay()||7;
      const closed=calendar?.overrides?.[key];
      if(typeof closed==='boolean'?!closed:(calendar?.workweek?.[day]??(day<=5)))return true;
    }
    return false;
  }
  function collect(first,unit,rows,calendar){
    const result=[],stack=[];
    if(!shift(first,unit,0))return {error:'axis'};
    let count=0;
    for(const [index,row] of rows.entries()){
      if(!row.include)continue;
      const fail=error=>({error,index});
      if(!row.name.trim()||row.name.length>240)return fail('name');
      if(!Number.isInteger(row.level)||row.level<0||row.level>stack.length)return fail('level');
      while(stack.length>row.level){
        const parent=stack.pop();
        if(!parent.filled)return {error:'empty',index:parent.index};
      }
      const core={level:row.level,group:!!row.group,name:row.name.trim()};
      if(row.group){
        stack.push({index,filled:false});
        result.push(core);
        continue;
      }
      if(row.progress!=null&&(!Number.isFinite(row.progress)||row.progress<0||row.progress>100))return fail('progress');
      const dates=projection(first,unit,row);
      const {start,end,actualStart,actualEnd}=dates;
      if(!valid(start)||!valid(end)||start>end)return fail('planned');
      if(calendar&&!workdayInRange(start,end,calendar))return fail('closed');
      if((actualStart&&!valid(actualStart))||(actualEnd&&(!valid(actualEnd)||!actualStart||actualStart>actualEnd)))return fail('actual');
      count++;
      for(const parent of stack)parent.filled=true;
      result.push({...core,...dates,progress:row.progress});
    }
    const empty=stack.find(p=>!p.filled);
    if(empty)return {error:'empty',index:empty.index};
    return count?{rows:result}:{error:'none'};
  }
  root.CWSVisionDates=Object.freeze({valid,shift,range,position,projection,normalize,workdayInRange,collect});
})(typeof window==='undefined'?globalThis:window);
