/* One draft calendar dialog for departments, people, machines and other means. */
(()=>{
  'use strict';
  const t=s=>window.CWSLocale?.t(s)||s,C=()=>window.CWS,M=()=>window.CWSAvailabilityCalendarModel,copy=v=>JSON.parse(JSON.stringify(v)),labels=['Maandag','Dinsdag','Woensdag','Donderdag','Vrijdag','Zaterdag','Zondag'];
  const errors={CALENDAR_TARGET:'Dit onderdeel bestaat niet meer of is niet actief.',CALENDAR_CONFLICT:'De eigenschappen of kalender zijn ondertussen gewijzigd. Open de kalender opnieuw om de nieuwste gegevens te gebruiken.',CALENDAR_INVALID:'Controleer de datums en beschikbare uren. Uren moeten nul of positief zijn.'};
  function open(target={}){
    const original=M().read(C().getState(),target),draft=copy(original),context=window.CWSCompany?.get?.()?.companyId;
    const canEdit=()=>!!C().hasPermission('admin_settings')&&!window.CWSCompany?.get?.()?.supportSession;
    let year=new Date().getFullYear(),applied=false,busy=false;
    const content=document.createElement('div');content.className='cws-availability-calendar';content.dataset.testid='availability-calendar';
    const intro=document.createElement('p');intro.textContent=t(original.departmentId?'Afdelingsuren zijn de totale beschikbare mensuren. Leeg gebruikt de som van medewerkers. Sluitingsdagen blokkeren ook de gekoppelde medewerkers en middelen.':'Beschikbare uren veranderen geen geplande taakuren. Bedrijfs- en afdelingssluitingen blijven gelden. Exacte werktijden en pauzes blijven bij Beschikbaarheid / onderhoud.');content.append(intro);
    const week=document.createElement('div');week.className='ac-week';
    for(let day=1;day<=7;day++){
      const label=document.createElement('label');label.textContent=t(labels[day-1]);const status=document.createElement('select');status.dataset.calendarWeek=day;status.setAttribute('aria-label',t(labels[day-1])+' · '+t('Werkdag'));
      for(const [value,text]of [['inherit','Overnemen'],['work','Werkdag'],['closed','Niet-werkdag']])status.add(new Option(t(text),value));status.value=draft.workweek[day]===true?'work':draft.workweek[day]===false?'closed':'inherit';status.disabled=!canEdit();
      status.onchange=()=>{draft.workweek[day]=status.value==='inherit'?null:status.value==='work';render();};
      const hours=document.createElement('input');hours.type='number';hours.min='0';hours.max=original.departmentId?'10000000':'24';hours.step='0.01';hours.value=draft.hours[day]??'';hours.placeholder=t('Overnemen');hours.dataset.calendarHours=day;hours.setAttribute('aria-label',t(labels[day-1])+' · '+t('Beschikbare uren'));hours.disabled=!canEdit();hours.oninput=()=>{draft.hours[day]=hours.value;render();};label.append(status,hours);week.append(label);
    }content.append(week);
    const nav=document.createElement('div');nav.className='ac-navigation';const prev=document.createElement('button'),heading=document.createElement('strong'),next=document.createElement('button');prev.type=next.type='button';prev.textContent='‹';next.textContent='›';prev.setAttribute('aria-label',t('Vorig jaar'));next.setAttribute('aria-label',t('Volgend jaar'));prev.onclick=()=>{year--;render();};next.onclick=()=>{year++;render();};nav.append(prev,heading,next);content.append(nav);
    const exception=document.createElement('form');exception.className='ac-exception';
    const control=(text,name,type)=>{const label=document.createElement('label'),input=document.createElement(type==='select'?'select':'input');label.textContent=t(text);if(type!=='select')input.type=type;input.name=name;label.append(input);exception.append(label);return input;};
    const start=control('Van datum','start','date'),end=control('Tot datum','end','date'),kind=control('Beschikbaarheid','kind','select'),hours=control('Beschikbare uren','hours','number');hours.min='0';hours.max=original.departmentId?'10000000':'24';hours.step='0.01';hours.placeholder=t('Overnemen');
    for(const [value,text]of [['inherit','Overnemen'],['work','Werkdag'],['closed','Niet-werkdag']])kind.add(new Option(t(text),value));
    const apply=document.createElement('button');apply.type='submit';apply.textContent=t('Periode toepassen');apply.dataset.calendarPeriod='';apply.disabled=!canEdit();exception.append(apply);content.append(exception);
    const error=document.createElement('p');error.className='ac-error';error.setAttribute('role','alert');content.append(error);
    const grid=document.createElement('div');grid.className='ac-months';content.append(grid);
    const notice=document.createElement('p');notice.textContent=t('Wijzigingen worden pas opgeslagen met Opslaan. Klik op een datum om een uitzondering in te stellen.');content.append(notice);
    function showError(message){error.textContent=t(errors[message]||message||'Opslaan is niet gelukt.');}
    function render(){
      heading.textContent=String(year);grid.replaceChildren();error.textContent='';let preview;
      try{preview=M().apply(copy(C().getState()),original,draft);}catch(e){showError(e.message);return;}
      const resource=original.resourceId?window.CWS_DayPlanningModel.resources(preview).find(row=>row.id===original.resourceId):null;
      for(let month=0;month<12;month++){
        const section=document.createElement('section'),title=document.createElement('h3'),dates=document.createElement('div');dates.className='ac-dates';title.textContent=new Date(Date.UTC(year,month,1)).toLocaleDateString(window.CWSLocale?.locale?.()||'nl-NL',{month:'long',year:'numeric',timeZone:'UTC'});section.append(title,dates);
        for(const text of ['Ma','Di','Wo','Do','Vr','Za','Zo']){const span=document.createElement('span');span.textContent=t(text);dates.append(span);}
        const offset=(new Date(Date.UTC(year,month,1)).getUTCDay()+6)%7;for(let i=0;i<offset;i++)dates.append(document.createElement('span'));
        for(let day=1,count=new Date(Date.UTC(year,month+1,0)).getUTCDate();day<=count;day++){
          const date=year+'-'+String(month+1).padStart(2,'0')+'-'+String(day).padStart(2,'0'),supply=original.departmentId?{hours:window.CWS_CapacityModel.available(preview,original.departmentId,date),nonWorking:window.CWS_CapacityModel.departmentNonWorking(preview,original.departmentId,date)}:window.CWS_DayPlanningModel.availability(preview,resource,date);
          const button=document.createElement('button');button.type='button';button.dataset.calendarDate=date;button.textContent=String(day);button.className=(supply.nonWorking?'ac-closed':'ac-working')+(draft.overrides[date]?' ac-exception-day':'');button.setAttribute('aria-label',date+' · '+t(supply.nonWorking?'Niet-werkdag':'Werkdag')+' · '+(supply.hours==null?t('Uren niet ingevuld'):supply.hours+' '+t('uur')));button.setAttribute('aria-pressed',String(!supply.nonWorking));
          button.onclick=()=>{start.value=end.value=date;const value=draft.overrides[date]||{};kind.value=value.nonWorking===true?'closed':value.nonWorking===false?'work':'inherit';hours.value=value.hours??'';exception.scrollIntoView({block:'nearest'});kind.focus({preventScroll:true});};dates.append(button);
        }grid.append(section);
      }
    }
    exception.onsubmit=event=>{
      event.preventDefault();if(!canEdit()||busy||!exception.reportValidity())return;
      if(!M().validDate(start.value)||!M().validDate(end.value)||end.value<start.value||(Date.parse(end.value)-Date.parse(start.value))/86400000>3660){showError('CALENDAR_INVALID');return;}
      for(let n=Date.parse(start.value+'T00:00:00Z'),last=Date.parse(end.value+'T00:00:00Z');n<=last;n+=86400000){const date=new Date(n).toISOString().slice(0,10),value={...(draft.overrides[date]||{})};delete value.nonWorking;delete value.hours;if(kind.value!=='inherit')value.nonWorking=kind.value==='closed';if(hours.value!=='')value.hours=Number(hours.value);if(Object.keys(value).length)draft.overrides[date]=value;else delete draft.overrides[date];}
      error.textContent='';render();
    };
    const modal=window.UI.openModal({title:t('Kalender')+' · '+original.label,contentEl:content,actions:[{label:t('Annuleren')},...(canEdit()?[{label:t('Opslaan'),primary:true,onClick:async({close})=>{
      if(busy||!canEdit())return;if(context!==window.CWSCompany?.get?.()?.companyId){showError('CALENDAR_CONFLICT');return;}
      if(!content.querySelectorAll('input:invalid').length){busy=true;content.querySelectorAll('button,input,select').forEach(node=>node.disabled=true);try{
        if(!applied){const result=C().mutate('availability_calendar_changed',{departmentId:original.departmentId||null,resourceId:original.resourceId||null},state=>M().apply(state,original,draft));if(!result.ok)throw Error(result.errors?.[0]||'CALENDAR_INVALID');applied=true;}
        if(await C().persistNow('availability-calendar')!==true||C().hasPendingChanges?.())throw Error(t('De wijziging is lokaal bewaard, maar nog niet centraal bevestigd. Probeer opnieuw op te slaan.'));
        close();window.UI.toast(t('Kalender opgeslagen'));target.onSaved?.();
      }catch(e){showError(e.message);}finally{busy=false;content.querySelectorAll('button,input,select').forEach(node=>node.disabled=!canEdit());}}
      else showError('CALENDAR_INVALID');
    }}]:[])]});modal.modal.classList.add('availability-calendar-dialog');render();return modal;
  }
  function openDepartment(departmentId){
    const row=(C().getState().settings?.tables?.departments||[]).find(row=>String(row.id||row.name)===String(departmentId));if(!row)throw Error(t(errors.CALENDAR_TARGET));
    let applied=false;const before=JSON.stringify(row),content=document.createElement('form'),name=document.createElement('input'),label=document.createElement('label'),calendar=document.createElement('button');content.dataset.testid='department-properties';label.textContent=t('Naam');name.className='input';name.value=row.name||'';name.required=true;name.maxLength=160;name.setAttribute('aria-label',t('Naam'));label.append(name);calendar.type='button';calendar.className='btn';calendar.textContent=t('Kalender');calendar.onclick=()=>open({departmentId});content.append(label,calendar);content.onsubmit=e=>e.preventDefault();
    const canEdit=()=>C().hasPermission('admin_settings')&&!window.CWSCompany?.get?.()?.supportSession;name.disabled=!canEdit();
    return window.UI.openModal({title:t('Afdeling')+' · '+(row.name||row.id),contentEl:content,actions:[{label:t('Sluiten')},...(canEdit()?[{label:t('Opslaan'),primary:true,onClick:async({close})=>{
      name.value=name.value.trim();if(!canEdit()||!content.reportValidity())return;
      if(!applied){const fresh=(C().getState().settings?.tables?.departments||[]).find(row=>String(row.id||row.name)===String(departmentId));if(JSON.stringify(fresh)!==before)return window.UI.toast(t(errors.CALENDAR_CONFLICT));
        const result=C().departments.updateRows(rows=>rows.map(row=>String(row.id||row.name)===String(departmentId)?{...row,name:name.value}:row));if(!result.ok)return window.UI.toast(result.errors?.[0]||t('Opslaan is niet gelukt.'));applied=true;name.disabled=true;}
      if(await C().persistNow('department-properties')===true&&!C().hasPendingChanges?.())close();else window.UI.toast(t('De wijziging is lokaal bewaard, maar nog niet centraal bevestigd. Probeer opnieuw op te slaan.'));
    }}]:[])]});
  }
  function openPicker({resourceType}={}){
    const company=window.CWSCompany?.get?.()?.companyId,content=document.createElement('div'),label=document.createElement('label'),select=document.createElement('select');content.dataset.testid='calendar-picker';label.textContent=t('Kies een afdeling, medewerker of middel');select.className='input';select.setAttribute('aria-label',label.textContent);select.add(new Option(t('Kies een onderdeel'),'',true,true));
    function group(title,rows,prefix){if(!rows.length)return;const section=document.createElement('optgroup');section.label=t(title);for(const row of rows)section.append(new Option(row.name||row.label||row.id,prefix+row.id));select.append(section);}
    const resources=window.CWS_DayPlanningModel.resources(C().getState());if(!resourceType)group('Afdelingen',C().departments.list(),'department:');group('Medewerkers',resources.filter(row=>row.type==='employee'),'resource:');if(!resourceType)group('Middelen en machines',resources.filter(row=>row.type!=='employee'),'resource:');label.append(select);content.append(label);
    const intro=document.createElement('p');intro.textContent=t('Dezelfde kalenders bepalen de beschikbaarheid op alle planborden en in Capaciteit.');content.append(intro);
    return window.UI.openModal({title:t('Kalenders'),contentEl:content,actions:[{label:t('Sluiten')},{label:t('Bedrijfskalender'),onClick:({close})=>{close();window.Router?.loadApp('nietwerkbaredagen');}},{label:t('Kalender openen'),primary:true,onClick:({close})=>{
      if(company!==window.CWSCompany?.get?.()?.companyId)return window.UI.toast(t(errors.CALENDAR_CONFLICT));if(!select.value){select.focus();return;}
      const value=select.value;close();open(value.startsWith('department:')?{departmentId:value.slice(11)}:{resourceId:value.slice(9)});
    }}]});
  }
  window.CWSAvailabilityCalendar={open,openDepartment,openPicker};
})();
