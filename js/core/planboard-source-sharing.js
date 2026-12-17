/* Capture canonical source IDs before using the established revision/PDF flow. */
(() => {
  'use strict';
  const W=window,C=()=>W.CWS||W.parent?.CWS,B=()=>W.CWS_DayPlanningBoard,L=()=>W.CWSLocale,t=s=>L()?.t(s)||s;
  const owner=()=>W.parent?.CWSCompany||W.CWSCompany;
  const node=(tag,label)=>{const n=document.createElement(tag);if(label!==undefined)n.textContent=label;return n;};
  function allowed(){const user=C()?.getCurrentUser?.(),identity=owner()?.get?.();return !!identity?.companyId&&!!identity.email&&!identity.supportSession&&!user?.supportReadOnly&&user?.accessScope==='company'&&['admin','planner'].includes(user.role)&&owner().moduleAllowed('planbord')&&!!W.CWSBoardPublication;}
  function source(){
    const view=B().getState();
    if(['work-stock','work-sequence'].includes(view.layout))return W.CWSPlanboardWork.shareSource();
    const shown=B().getFilteredAssignments(),selection=new Set(B().getSelectedIds()),rows=[...new Set(shown.filter(row=>!selection.size||selection.has(row.id)).map(row=>row.id))];
    return {kind:'dated',rows,columns:B().getColumns().filter(column=>view.columns.includes(column.key)),period:{start:B().getRange().start,end:B().getRange().end},axis:view.timeAxis};
  }
  function open(){
    if(!allowed())return;
    const selection=source(),view=B().getState(),identity={...owner().get()},dialog=node('dialog');
    const valid=()=>allowed()&&owner().get()?.companyId===identity.companyId&&owner().get()?.email===identity.email;
    const heading=node('header'),title=node('h2',t('Bordselectie delen')),close=node('button','×');close.type='button';close.setAttribute('aria-label',t('Sluiten'));heading.append(title,close);
    dialog.className='dp-dialog dp-dialog-wide';dialog.setAttribute('aria-label',t('Bordselectie delen'));
    const form=node('form'),name=node('input'),nameLabel=node('label',t('Bordnaam')),list=node('fieldset'),legend=node('legend',t('Kolommen kiezen')),hint=node('p',t('Maak een vaste revisie van deze selectie. De bronplanning blijft gekoppeld aan dezelfde projecten en boekingen.'));
    heading.className='dp-dialog-head';form.className='dp-dialog-content';list.className='dp-form-grid';
    name.name='name';name.required=true;name.maxLength=180;name.value=view.savedViews.find(preset=>preset.id===view.activePresetId)?.name||t(selection.kind==='dated'?(view.lens==='work'?'Projectplanning':'Inzetplanning'):selection.kind==='work-stock'?'Werkvoorraad':'Volgorde');nameLabel.append(name);
    const count=node('p',selection.rows.length+' '+t(selection.kind==='dated'?'dagboekingen':'werkitems')+(selection.period?' · '+selection.period.start+' – '+selection.period.end:''));list.append(legend);
    for(const column of selection.columns){const label=node('label',column.label),input=node('input');input.type='checkbox';input.name='column';input.value=column.key;input.checked=true;label.prepend(input);list.append(label);}
    const error=node('p');error.setAttribute('role','alert');const actions=node('footer'),cancel=node('button',t('Annuleren')),submit=node('button',t('Momentopname maken'));actions.className='dp-dialog-foot';cancel.type='button';submit.type='submit';submit.className='dp-button dp-primary';submit.disabled=!selection.rows.length;actions.append(cancel,submit);form.append(nameLabel,hint,count,list,error,actions);dialog.append(heading,form);document.body.append(dialog);dialog.showModal();
    let busy=false,requestId=crypto.randomUUID(),boardId=crypto.randomUUID(),captured=null,signature='';
    const dismiss=()=>{if(!busy){dialog.close();dialog.remove();}};close.onclick=cancel.onclick=dismiss;dialog.oncancel=e=>{e.preventDefault();dismiss();};
    async function api(path,body){
      if(!valid())throw Error(t('Bedrijfscontext gewijzigd.'));
      const response=await owner().fetch(path,{method:body?'POST':'GET',cache:'no-store',headers:{'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
      const result=await response.json();if(!response.ok)throw Error(t(result.error||'De aanvraag is niet gelukt.'));
      if(!valid())throw Error(t('Bedrijfscontext gewijzigd.'));return result;
    }
    form.onsubmit=async event=>{
      event.preventDefault();if(busy||!valid()||!form.reportValidity())return;
      const columns=[...form.querySelectorAll('[name=column]:checked')].map(input=>input.value);if(!columns.length){error.textContent=t('Selecteer minstens één kolom.');return;}
      busy=true;submit.disabled=true;error.textContent='';
      try{
        if(C().hasPendingChanges?.()&&!await C().persistNow('before-board-capture')||C().hasPendingChanges?.())throw Error(t('Sla de bestaande wijzigingen eerst centraal op.'));
        const payload={action:'capture',version:0,boardId,requestId,name:name.value.trim(),source:{...selection,columns,version:C().getRemoteVersion(),lang:L()?.get?.()||'nl'}};
        // Retry an identical request after a network error without a second capture.
        // An intentional changed selection gets a fresh board/request identity.
        const next=JSON.stringify(payload);if(signature&&signature!==next){requestId=crypto.randomUUID();boardId=crypto.randomUUID();captured=null;payload.requestId=requestId;payload.boardId=boardId;}signature=JSON.stringify(payload);
        if(!captured)captured=(await api('/api/planboards',payload)).board;
        if(!valid())return;
        dialog.close();dialog.remove();
        W.CWSBoardPublication.open({board:captured,owner:document.body,email:identity.email,api,contextValid:valid});
      }catch(e){error.textContent=e.message;}finally{busy=false;submit.disabled=false;}
    };
    return dialog;
  }
  W.CWSPlanboardSourceSharing={allowed,open};
})();
