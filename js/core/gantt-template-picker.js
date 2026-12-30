/* Select and preview the same company/catalog templates used by Settings. */
(() => {
  'use strict';
  function open({selectedId,onChoose,onInsert}={}) {
    const host=window.parent?.CWS ? window.parent : window;
    const cws=host.CWS,ui=host.CWS_UI,locale=window.CWSLocale;
    const t=text=>locale?.t(text)||text;
    if(!ui?.openModal || !cws?.hasPermission?.('edit_planning'))return null;
    const installed=(cws.getState().templates?.taskSets||[]).filter(item=>!item.inactive);
    const byId=new Map(installed.map(item=>[item.id,{template:item}]));
    if(cws.hasPermission('admin_settings'))for(const entry of window.CWSSectorTemplates?.entries||[]){
      // Do not silently reactivate a customized inactive template.
      if(!(cws.getState().templates?.taskSets||[]).some(item=>item.id===entry.id)){
        byId.set(entry.id,{template:window.CWSSectorTemplates.instantiate(entry,entry.id),entry});
      }
    }
    const doc=host.document,content=doc.createElement('div');content.className='gantt-template-picker';
    const search=doc.createElement('input');search.type='search';search.className='input';
    search.placeholder=t('Zoeken');search.setAttribute('aria-label',t('Template zoeken'));
    const sector=doc.createElement('select');sector.className='input';sector.setAttribute('aria-label',t('Bedrijfstak'));
    sector.add(new Option(t('Alle bedrijfstakken'),''));
    for(const name of new Set([...byId.values()].map(({template})=>template.sector).filter(Boolean)))sector.add(new Option(name,name));
    const select=doc.createElement('select');select.className='input';select.setAttribute('aria-label',t('Template'));select.size=7;
    const preview=doc.createElement('div');preview.setAttribute('aria-live','polite');
    const warning=doc.createElement('p');warning.textContent=t('De gekozen template genereert fasen en taken voor dit project. Bij een bestaande planning wordt eerst om bevestiging gevraagd.');
    content.append(search,sector,select,preview,warning);
    let chosen=selectedId,dialog;
    function updatePreview(){
      chosen=select.value;
      preview.replaceChildren();
      const record=byId.get(chosen);
      if(record){
        const summary=doc.createElement('p');summary.textContent=record.template.name+' · '+record.template.phases.length+' '+t('fasen');preview.append(summary);
        for(const phase of record.template.phases){
          const detail=doc.createElement('details'),heading=doc.createElement('summary');heading.textContent=phase.name+' · '+(phase.tasks||[]).length+' '+t('taken');detail.append(heading);
          const tasks=doc.createElement('ul');for(const task of phase.tasks||[]){const item=doc.createElement('li');item.textContent=task.name;tasks.append(item);}detail.append(tasks);preview.append(detail);
        }
      }else preview.textContent=t('Geen templates gevonden.');
      const apply=dialog?.modal.querySelector('.cws-modal-ftr .primary');if(apply)apply.disabled=!record;
    }
    function refresh(){
      const query=search.value.trim().toLocaleLowerCase();select.replaceChildren();
      for(const [id,{template}] of byId){
        if(sector.value&&template.sector!==sector.value)continue;
        if(![template.name,template.sector,...template.phases.flatMap(p=>[p.name,...(p.tasks||[]).map(t=>t.name)])].join(' ').toLocaleLowerCase().includes(query))continue;
        select.add(new Option(template.name,id));
      }
      if([...select.options].some(option=>option.value===chosen))select.value=chosen;
      else if(select.options.length)select.selectedIndex=0;
      updatePreview();
    }
    dialog=ui.openModal({title:t('Template kiezen'),contentEl:content,actions:[
      {label:t('Annuleren')},
      ...(onInsert?[{label:t('Template invoegen'),onClick:({close})=>{close();onInsert();}}]:[]),
      {label:t('Template toepassen'),primary:true,onClick:({close})=>{
        const record=byId.get(select.value);
        if(record && onChoose?.(select.value,record.entry)===true)close();
      }}
    ]});
    dialog.modal.setAttribute('aria-label',t('Template kiezen'));
    dialog.modal.style.width='min(760px,96vw)';
    select.style.cssText='display:block;width:100%;margin:12px 0;min-height:180px';
    search.style.cssText='width:100%;margin-bottom:8px';sector.style.width='100%';
    select.onchange=updatePreview;search.oninput=sector.onchange=refresh;refresh();search.focus();
    return dialog;
  }
  window.CWSGanttTemplatePicker={open};
})();
