/* A saved import proposes an explicit subset of one project. The Gantt
   invitation editor still loads the authorised server view and owns sending. */
(() => {
  'use strict';
  const W=window;
  const word=(nl,en,de)=>({en,de})[W.CWSLocale?.get?.()]||nl;
  function add(host,tag,text){
    const node=document.createElement(tag);
    if(text!=null)node.textContent=text;
    host.append(node);return node;
  }
  const eligible=(record)=>record&&!record.deleted&&!record.deletedAt&&!record.isDeleted&&!record.archived;
  function allowed(companyId,email,projectId){
    const ctx=W.CWSCompany?.get?.(),user=W.CWS?.getCurrentUser?.();
    return !!(companyId&&ctx?.companyId===companyId&&email&&ctx.email===email&&
      user?.email?.toLowerCase()===email.toLowerCase()&&ctx.company?.status==='active'&&
      !ctx.supportSession&&!ctx.company?.supportReadOnly&&!user.supportReadOnly&&user.active!==false&&user.active!==0&&
      ctx.company.accessScope!=='projects'&&user.accessScope!=='projects'&&W.CWSCompany.moduleAllowed?.('gantt')&&
      W.CWS?.isStateReady?.()&&!W.CWS.hasPendingChanges?.()&&W.CWSChain?.supported?.()&&
      W.CWSChain.open&&W.CWS_ProjectAccess?.canManage?.(projectId));
  }
  // Match the server projection of scheduled work, without including notes,
  // amounts, predecessors, resource assignments or other data from the file.
  function projectTasks(state,pid,keys){
    const model=state.ganttV2?.byProject?.[pid],tasks=new Map();
    if(!eligible(state.projects?.byId?.[pid])||!model||model._previewOnly||model._revision)return tasks;
    for(const row of model.rows||[]){
      const id=String(row.id),dates=model.sched?.[id];
      if(!keys.has(id)||!eligible(row)||row.unscheduled||row.scopeContext||
         ['summary','phase'].includes(row.type)||!dates?.start||!dates.end||dates.end<dates.start)continue;
      if(keys.get(id)&&row.importSource?.key!==keys.get(id))continue;
      tasks.set(id,{id,title:String(row.name||row.title||id).trim().slice(0,240),start:dates.start,end:dates.end});
    }
    return tasks;
  }
  function mount({dialog,plan,companyId}){
    const main=dialog?.querySelector('main'),email=W.CWSCompany?.get?.()?.email;
    if(!main||!plan?.ok||!Array.isArray(plan.items)||main.querySelector('[data-si-partners]'))return;
    const groups=new Map();
    for(const item of plan.items){
      if(item.target!=='tasks'||!['add','update'].includes(item.action)||!item.id||!item.projectId)continue;
      const pid=String(item.projectId);
      if(!groups.has(pid))groups.set(pid,new Map());
      groups.get(pid).set(String(item.id),item.key);
    }
    const projects=new Map(),state=W.CWS.getState();
    for(const [pid,keys] of groups){
      if(!allowed(companyId,email,pid))continue;
      const tasks=projectTasks(state,pid,keys);
      if(!tasks.size)continue;
      const p=state.projects.byId[pid];
      projects.set(pid,{tasks,keys,name:[p.nr,p.name||pid].filter(Boolean).join(' · ')});
    }
    if(!projects.size)return;
    const section=add(main,'section');section.dataset.siPartners='';section.className='si-coverage';
    add(section,'h3',word('Partner uitnodigen','Invite partner','Partner einladen'));
    add(section,'p',word(
      'Kies de taken die je wilt delen. Alleen geplande taken uit deze import staan hier. Je controleert de ontvanger en de rechten voordat je de uitnodiging verstuurt.',
      'Choose which tasks to share. Only scheduled tasks from this import appear here. Review the recipient and permissions before sending.',
      'Wählen Sie die Aufgaben für Ihren Partner. Nur terminierte Aufgaben aus diesem Import werden angezeigt. Prüfen Sie Empfänger und Rechte vor dem Versand.'
    ));
    const project=add(add(section,'label',word('Project','Project','Projekt')),'select');
    project.dataset.siPartnerProject='';
    if(projects.size>1)project.add(new Option(word('Kies een project','Choose a project','Projekt auswählen'),''));
    for(const [pid,p] of projects)project.add(new Option(p.name+' ('+p.tasks.size+')',pid));
    const label=add(section,'label'),all=add(label,'input');all.type='checkbox';all.dataset.siPartnerAll='';
    label.append(' '+word('Alle getoonde taken','All listed tasks','Alle angezeigten Aufgaben'));
    const list=add(section,'div');list.className='si-scroll';
    const actions=add(section,'div');actions.className='si-pages';
    const start=add(actions,'button',word('Uitnodiging voorbereiden','Prepare invitation','Einladung vorbereiten'));
    start.type='button';start.className='primary';start.dataset.siPartnerInvite='';
    const count=add(actions,'output'),message=add(section,'div');
    message.setAttribute('role','status');
    let boxes=[];
    function tally(){
      const n=boxes.filter(b=>b.checked).length;
      all.checked=n>0&&n===boxes.length;all.indeterminate=n>0&&n<boxes.length;
      count.textContent=boxes.length?word(n+' van '+boxes.length+' geselecteerd',n+' of '+boxes.length+' selected',n+' von '+boxes.length+' ausgewählt'):'';
      start.disabled=!n;
    }
    function render(){
      const group=projects.get(project.value);
      boxes=[];list.replaceChildren();message.textContent='';
      label.hidden=list.hidden=!group;
      if(group){
        const date=new Intl.DateTimeFormat(W.CWSLocale?.locale?.()||'nl-NL',{dateStyle:'medium',timeZone:'UTC'});
        for(const task of group.tasks.values()){
          const row=add(list,'label'),box=add(row,'input');
          box.type='checkbox';box.dataset.siPartnerTask='';box.value=task.id;
          row.append(' '+task.title+' · '+date.format(new Date(task.start))+(task.end===task.start?'':' – '+date.format(new Date(task.end))));
          boxes.push(box);
        }
      }
      tally();
    }
    all.onchange=()=>{for(const box of boxes)box.checked=all.checked;tally();};
    project.onchange=render;list.onchange=tally;render();
    start.onclick=()=>{
      const pid=project.value,group=projects.get(pid);
      if(!group)return;
      const tasks=new Map(boxes.filter(b=>b.checked&&group.tasks.has(b.value)).map(b=>[b.value,group.tasks.get(b.value)]));
      if(!tasks.size)return;
      const current=()=>{
        if(!section.isConnected||!dialog.open||dialog.querySelector('[data-si-undo]')?.disabled||
           !allowed(companyId,email,pid))return false;
        const live=projectTasks(W.CWS.getState(),pid,group.keys);
        return [...tasks].every(([id,t])=>{
          const row=live.get(id);
          return row&&row.title===t.title&&row.start===t.start&&row.end===t.end;
        });
      };
      if(!current()){
        message.textContent=word('Controleer de actuele planning en je rechten in Gantt.',
          'Check the current schedule and your permissions in Gantt.','Prüfen Sie den aktuellen Terminplan und Ihre Rechte in Gantt.');
        return;
      }
      // Keep the import result beneath the native modal, so cancelling never
      // loses the selection and a second project can be handled independently.
      W.CWSChain.open(pid,{view:'invite',importSelection:{companyId,tasks,current}});
    };
  }
  W.CWSImportPartners=Object.freeze({mount});
})();
