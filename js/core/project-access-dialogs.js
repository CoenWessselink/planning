/* Project membership dialogs. Loaded only after an explicit open action. */
(() => {
  'use strict';
  window.CWSProjectDialogs = context => {
  const {C,t,esc,user,st,selected,grants,grantFor,managementExpiry,canManage,ownTaskRows,roleNames,setSelected}=context;
  let currentDialog = null;
  function invitationTime(value) {
    return value?new Date(value).toLocaleString(window.CWSLocale?.locale?.()||'nl-NL',{dateStyle:'medium',timeStyle:'short'}):'—';
  }
  function invitationSummary(inv,data){
    const stamp=value=>`<time datetime="${esc(value)}">${esc(invitationTime(value))}</time>`;
    return `<p>${esc(data.companyName)} · ${esc(t('project'))} ${esc(data.project?.name||data.projectId)}</p>
      <p>${esc(t('sender'))} ${esc(inv.createdBy||'—')} · ${esc(t('requestedOn'))} ${stamp(inv.createdAt)}</p>
      <p>${esc(t('linkExpiry'))} ${stamp(inv.expiresAt)}${inv.accessExpiresAt?' · '+esc(t('expires'))+' '+stamp(inv.accessExpiresAt):''}</p>`;
  }
  function readableDate(value) { return value ? new Date(value).toLocaleDateString(window.CWSLocale?.locale?.() || 'nl-NL') : t('unlimited'); }
  async function api(path, body) {
    const url=new URL(path,location.href);url.searchParams.set('lang',window.CWSLocale?.get?.()||'nl');
    const response = await fetch(url.pathname+url.search, {credentials:'same-origin', headers:{Accept:'application/json', ...(body ? {'Content-Type':'application/json'} : {})}, ...(body ? {method:'POST',body:JSON.stringify(body)} : {})});
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.ok === false) throw Object.assign(new Error(result.error || t('error')), {code:result.code});
    return result;
  }
  async function flush() {
    const status = C()?.storageStatus || {};
    if (C()?.hasPendingChanges?.() || status.unsynced || status.remoteSaveInFlight || status.remoteSaveQueued) {
      const result = await C()?.persistNow?.('before-project-members');
      if (result === false || result?.ok === false || C()?.hasPendingChanges?.()) throw new Error(t('saveFirst'));
    }
  }
  function button(key, action, attrs = '') { return `<button type="button" class="pa-button" data-pa-action="${action}" ${attrs}>${esc(t(key))}</button>`; }
  function makeDialog(title, subtitle = '') {
    currentDialog?.close(); currentDialog?.remove();
    const dialog = document.createElement('dialog');
    dialog.id = 'projectAccessDialog'; dialog.className = 'pa-dialog'; dialog.setAttribute('aria-labelledby','pa-title');
    dialog.innerHTML = `<header class="pa-head"><div><h2 id="pa-title">${esc(title)}</h2><p id="pa-subtitle">${esc(subtitle)}</p></div><button type="button" class="pa-close" data-pa-action="close" aria-label="${esc(t('close'))}">×</button></header><div id="pa-error" class="pa-error" role="alert" hidden></div><div id="pa-body" class="pa-body"></div><footer id="pa-footer" class="pa-footer"></footer>`;
    document.body.append(dialog); currentDialog = dialog;
    dialog.querySelector('[data-pa-action="close"]').onclick = () => dialog.close();
    dialog.addEventListener('close', () => {if(currentDialog === dialog) currentDialog = null; dialog.remove();});
    dialog.showModal(); return dialog;
  }
  function errorIn(dialog, message) { const box=dialog.querySelector('#pa-error'); if(box){box.textContent=message;box.hidden=!message;} }
  function bind(dialog, action, fn) { dialog.querySelectorAll(`[data-pa-action="${action}"]`).forEach(node => node.onclick = async () => { node.disabled=true;errorIn(dialog,'');try{await fn(node);}catch(error){errorIn(dialog,error.message||t('error'));}finally{if(node.isConnected)node.disabled=false;} }); }
  const scopeText = row => row.scopeKind === 'departments' ? t('scopeDepartments') : row.scopeKind === 'own' ? t('scopeOwn') : t('scopeProject');
  function memberStatus(row) { return row.active === false || row.active === 0 ? 'revoked' : row.expiresAt && Date.parse(row.expiresAt)<=Date.now() ? 'expired' : 'active'; }
  function statusBadge(key) { return `<span class="pa-badge pa-${esc(key)}">${esc(t(key))}</span>`; }
  async function open(id, initial = 'people') {
    const projectId = String(id || selected()); if(!projectId) return;
    setSelected(projectId);
    const project = st().projects?.byId?.[projectId] || {};
    const guest = user().accessScope === 'projects';
    if(guest && !grantFor(projectId))return;
    if(guest && !canManage(projectId)) {
      if(initial==='tasks' && ownTaskRows(projectId).length) {
        const tasks=makeDialog(t('ownTasks'),project.name || projectId);
        renderOwnTasks(tasks,{projectId});
        return;
      }
      return sharedProjects(makeDialog(t('shared')),{projectId});
    }
    const dialog = makeDialog(t(initial === 'invite' ? 'invite' : 'people'), project.name || projectId);
    dialog.dataset.projectId=projectId;
    if(window.CWS_DEMO_CONFIG || C()?.recovery?.isLocalTestMode?.()){dialog.querySelector('#pa-body').innerHTML=`<p>${esc(t('demoInvite'))}</p>`;dialog.querySelector('#pa-footer').innerHTML=button('close','close-footer');bind(dialog,'close-footer',()=>dialog.close());return;}
    dialog.querySelector('#pa-body').innerHTML = `<p role="status">${esc(t('loading'))}</p>`;
    try {
      await flush();
      const data = await api('/api/project-members?projectId='+encodeURIComponent(projectId));
      if(!dialog.isConnected) return;
      data.projectId = projectId; data.project ||= {id:projectId,name:project.name || projectId};
      dialog.addEventListener('click',event=>{
        if(event.target.closest('[data-pa-action="shared"]')){errorIn(dialog,'');void sharedProjects(dialog,data);}
      });
      if(initial === 'invite' && data.canManage) renderInvite(dialog, data); else renderOverview(dialog,data);
    } catch(error) {errorIn(dialog,error.message);dialog.querySelector('#pa-body').innerHTML='';dialog.querySelector('#pa-footer').innerHTML=button('retry','retry');bind(dialog,'retry',()=>open(projectId,initial));}
  }
  // A board is a separate, explicit grant. Load its read-only viewer on
  // demand without routing the guest through Projects or Capacity.
  async function sharedBoards(dialog, current) {
    if(user().accessScope!=='projects')return;
    let boards;
    try { boards=(await api('/api/planboards')).boards; }
    catch(error) {
      if(current() && error.code!=='BOARD_ACCESS_REQUIRED')errorIn(dialog,error.message);
      return;
    }
    if(!current() || !boards?.length || !dialog.querySelector('[data-shared-list]'))return;
    const link=document.createElement('button');
    link.type='button';link.className='pa-button';link.dataset.paAction='shared-boards';
    link.textContent=window.CWSLocale?.t('Gedeelde planborden')||'Gedeelde planborden';
    dialog.querySelector('[data-shared-list]').append(link);
    bind(dialog,'shared-boards',async()=>{
      if(!document.getElementById('shared-board-styles')){
        const css=document.createElement('link');
        css.id='shared-board-styles';css.rel='stylesheet';css.href='/css/planboard-grid.css?v=20261214-planbord-r1';
        document.head.append(css);
      }
      await import('./planboard-fields.js?v=20261213-upgrade-r02');
      await Promise.all([import('./free-board-print.js?v=20261214-planbord-r1'),
        import('./planboard-excel.js?v=20261219-addresses-r01'),import('./planboard-grid.js?v=20261221-mobile')]);
      if(!current()||!link.isConnected||user().accessScope!=='projects')return;
      dialog.close();
      window.CWSBoardGrid.open();
    });
  }
  async function sharedProjects(dialog,data){
    const body=dialog.querySelector('#pa-body'),footer=dialog.querySelector('#pa-footer');
    const original=window.CWSCompany?.get?.();
    const current=()=>dialog.isConnected&&dialog.open&&window.CWSCompany?.get?.()===original&&!document.body.dataset.companyBlocked;
    if(!original?.email||original.supportSession||!current())return;
    body.innerHTML=`<p role="status">${esc(t('loading'))}</p>`;
    footer.innerHTML=button('close','close-footer');
    bind(dialog,'close-footer',()=>dialog.close());
    const read=async()=> (await api('/api/shared-projects')).projects||[];
    try{
      const projects=await read();
      if(!current())return;
      body.innerHTML=tabBar(data,'shared')+(window.CWSChain?.inboxLink?.()||'')+`<div class="pa-member-list" data-shared-list>${projects.map((p,i)=>
        `<article class="pa-person" data-shared-company="${esc(p.companyId)}"><div class="pa-person-title"><strong>${esc(p.companyName)}</strong></div>
          <p>${esc([p.number,p.name].filter(Boolean).join(' · '))}</p>
          <p class="pa-muted">${esc(t(p.role))} · ${esc(scopeText({scopeKind:p.scope}))} · ${esc(readableDate(p.expiresAt))}</p>
          ${button('openShared','shared-open',`data-index="${i}"`)}</article>`
      ).join('')||`<p>${esc(t('noShared'))}</p>`}</div>`;
      bind(dialog,'overview',()=>renderOverview(dialog,data));
      bind(dialog,'own-tasks',()=>renderOwnTasks(dialog,data));
      void sharedBoards(dialog,current);
      let switching=false;
      bind(dialog,'shared-open',async node=>{
        if(switching||!current())return;
        switching=true;
        const selected=projects[Number(node.dataset.index)];
        try{
          await flush();
          const item=(await read()).find(p=>p.companyId===selected.companyId&&p.projectId===selected.projectId);
          if(!current()||!node.isConnected)return;
          if(!item){node.closest('article').remove();throw Error(t('sharedExpired'));}
          if(original.companyId!==item.companyId){
            const result=await api('/api/companies',{action:'select',companyId:item.companyId});
            if(result.selectedCompanyId!==item.companyId)throw Error(t('sharedExpired'));
          }
          const target=new URLSearchParams({app:item.app==='projecten'?'projecten':'gantt',projectId:item.projectId,
            sharedCompany:item.companyId,lang:window.CWSLocale?.get?.()||'nl'});
          location.assign('/index.html?'+target);
        }finally{switching=false;}
      });
    }catch(error){
      if(!current())return;
      body.innerHTML=button('retry','retry');
      errorIn(dialog,error.message||t('error'));
      bind(dialog,'retry',()=>sharedProjects(dialog,data));
    }
  }
  function tabBar(data, tab) {
    if(user().accessScope==='projects' && !canManage(data.projectId))return '';
    const mine=ownTaskRows(data.projectId).length;
    const shared=!user().supportReadOnly&&!window.CWSCompany?.get?.()?.supportSession&&(user().accessScope==='projects'||grants().length);
    if(!mine&&!shared)return '';
    return `<nav class="pa-tabs" aria-label="${esc(t('people'))}"><button type="button" data-pa-action="overview" aria-current="${tab==='people'?'page':'false'}">${esc(t('members'))}</button>${mine?`<button type="button" data-pa-action="own-tasks" aria-current="${tab==='tasks'?'page':'false'}">${esc(t('ownTasks'))}</button>`:''}${shared?`<button type="button" data-pa-action="shared" aria-current="${tab==='shared'?'page':'false'}">${esc(t('shared'))}</button>`:''}</nav>`;
  }

  const accessDate=value=>value?new Date(value).toLocaleDateString(window.CWSLocale?.locale?.()||'nl-NL',{timeZone:'UTC'}):t('unlimited');
  function eligibleForBatch(m,id){
    const limit=managementExpiry(id);
    return accessState(m)==='active'&&m.updatedAt&&(!limit||(m.expiresAt&&Date.parse(m.expiresAt)<=Date.parse(limit)));
  }
  const accessState=m=>m.accountActive===false?'disabled':memberStatus(m);
  function memberScope(data,m){
    return m.scopeKind==='departments'?(m.departmentIds||[]).map(id=>data.departments?.find(d=>d.id===id)?.name||id).join(', ')||scopeText(m):scopeText(m);
  }
  async function showHistory(dialog,data,m){
    const body=dialog.querySelector('#pa-body');
    body.innerHTML=`<h3>${esc(t('history'))} · ${esc(m.displayName||m.email)}</h3><p>${esc(t('latest'))}</p><div role="status">${esc(t('loading'))}</div>`;
    dialog.querySelector('#pa-footer').innerHTML=button('back','overview');
    bind(dialog,'overview',()=>renderOverview(dialog,data));
    const box=body.querySelector('[role=status]');
    try{
      const result=await api('/api/project-members?projectId='+encodeURIComponent(data.projectId)+'&historyFor='+encodeURIComponent(m.email));
      box.innerHTML=result.history.map(r=>`<article class="pa-person"><strong>${esc(r.rev_no||r.revision_id)}</strong> · ${esc(t('sharedOn'))} ${esc(readableDate(r.created_at))} · ${statusBadge(r.mail_status==='not_requested'?'noMail':r.mail_status==='sending'&&r.mail_next_attempt_at?'queued':r.mail_status)} ${r.revoked_at?statusBadge('revoked'):''} ${r.automatic?statusBadge('automatic'):''}${r.forwarded_by?'<div>'+esc(t('via'))+' · '+esc(r.forwarded_by)+'</div>':''}<div>${esc(t('ack'))} · ${r.acknowledged_at?esc(readableDate(r.acknowledged_at)):'—'}</div></article>`).join('')||esc(t('empty'));
    }catch(e){box.textContent=e.message;}
  }
  function changeRoles(dialog,data,people,role=''){
    const body=dialog.querySelector('#pa-body'),footer=dialog.querySelector('#pa-footer');
    const roles=roleNames.filter(r=>r!=='manager'||people.every(m=>m.scopeKind==='project'));
    const changes=people.filter(m=>m.role!==role);
    body.innerHTML=`<h3>${esc(t('batch'))} · ${people.length}</h3><p class="pa-help">${esc(t('keep'))}</p>
      ${role?`<h3>${esc(t(role))} · ${changes.length}</h3>`:`<label>${esc(t('rights'))}<select required id="pa-new-role">${opt('',t('chooseRole'),'')}${roles.map(r=>opt(r,t(r),'')).join('')}</select></label>`}
      <p id="pa-summary">${role?esc(t(role+'Hint')):''}</p>
      ${people.map(m=>`<div class="pa-preview"><strong>${esc(m.email)}</strong><span>${esc(t(m.role))}${role?' → '+esc(t(m.role===role?'unchanged':role)):''}</span><small>${esc(memberScope(data,m))} · ${esc(accessDate(m.expiresAt))}</small>${m.hasCompanyAccess?`<small>${esc(t('companyAccess'))}</small>`:''}</div>`).join('')}`;
    footer.innerHTML=button('back','return')+button(role?'save':'check','apply');
    bind(dialog,'return',()=>role?changeRoles(dialog,data,people):renderOverview(dialog,data));
    const select=body.querySelector('select'),apply=footer.lastElementChild;
    if(select){
      apply.disabled=true;
      select.onchange=()=>{
        apply.disabled=!select.value||people.every(m=>m.role===select.value);
        body.querySelector('#pa-summary').textContent=select.value?t(select.value+'Hint'):'';
      };
      apply.onclick=()=>changeRoles(dialog,data,people,select.value);
      return;
    }
    bind(dialog,'apply',async()=>{
      if(!roles.includes(role)||!changes.length)return;
      const close=dialog.querySelector('.pa-close');
      close.disabled=true;dialog.oncancel=e=>e.preventDefault();
      footer.innerHTML='';body.innerHTML='<p role="status"></p><div class="pa-outcomes"></div>';
      try{
        for(const [index,m] of changes.entries()){
          body.firstChild.textContent=t('save')+' · '+(index+1)+' / '+changes.length;
          const line=document.createElement('p');
          try{
            if(!eligibleForBatch(m,data.projectId))throw new Error(t('refresh'));
            await api('/api/project-members',{action:'update',projectId:data.projectId,email:m.email,expectedUpdatedAt:m.updatedAt,roleOnly:true,role});
            line.textContent=m.email+' · '+t('done');
          }catch(e){line.textContent=m.email+' · '+e.message;line.className='pa-error';}
          body.lastChild.append(line);
        }
      }finally{
        close.disabled=false;dialog.oncancel=null;
        body.firstChild.textContent=t('delivery');
        footer.innerHTML=button('refresh','refresh');bind(dialog,'refresh',()=>open(data.projectId));
      }
    });
  }
  // Only the project grants and existing company-wide access confer access.
  // The invitation picker also contains guests of other projects.
  function renderOverview(dialog,data){
    const members=[...(data.members||[])], invites=data.invitations||[], manage=data.canManage;
    const activeEmails=new Set(members.filter(m=>accessState(m)==='active').map(m=>m.email.toLowerCase()));
    if(manage)for(const c of data.candidates||[]){
      if(!c.hasCompanyAccess||activeEmails.has(c.email.toLowerCase()))continue;
      activeEmails.add(c.email.toLowerCase());
      members.push({email:c.email,displayName:c.displayName,hasCompanyAccess:true,companyOnly:true,role:'companyRole'});
    }
    const type=m=>m.companyAccount||m.hasCompanyAccess?'staff':'projectGuest';
    const picker=(id,title,keys)=>`<select id="pa-${id}" aria-label="${esc(t(title))}">${[title,...keys].map((k,i)=>opt(i?k:'',t(k),'')).join('')}</select>`;
    dialog.querySelector('#pa-title').textContent=t('people');
    const body=dialog.querySelector('#pa-body');
    body.innerHTML=tabBar(data,'people')+(manage?'':`<p class="pa-help">${esc(t('denied'))}</p>`)+`

      <section class="pa-directory">
      <div class="pa-section-heading"><h3>${esc(t('members'))} <span id="pa-count" aria-live="polite"></span></h3>${manage?button('invite','invite'):''}</div>
      <div class="pa-filters"><input type="search" aria-label="${esc(t('filterMembers'))}" placeholder="${esc(t('filterMembers'))}">
      ${picker('types','allTypes',['staff','projectGuest'])}${picker('roles','allRoles',[...roleNames,'companyRole'])}${picker('states','allStates',['active','expired','revoked','disabled'])}</div>
      ${manage?`<div class="pa-selection" hidden><strong aria-live="polite"></strong>${button('clear','clear')}${button('batch','batch')}</div>`:''}
      <table class="pa-directory-table"><thead><tr>
      ${manage?`<th><input type="checkbox" aria-label="${esc(t('selectVisible'))}" id="pa-all"><span class="pa-all-label">${esc(t("selectVisible"))}</span></th>`:''}
      ${['name','rights','status',...(data.showActivity?['last']:[]),...(manage?['actions']:[])].map(k=>`<th>${esc(t(k))}</th>`).join('')}</tr></thead>
      <tbody>${members.map((m,i)=>{
        const attr='data-index="'+i+'"',state=accessState(m);
        return `<tr class="pa-person" data-role="${esc(m.role)}" data-kind="${type(m)}" data-state="${state}">
          ${manage?`<td><input type="checkbox" aria-label="${esc(m.email)}" ${eligibleForBatch(m,data.projectId)?'':'disabled'}></td>`:''}
          <td><strong>${esc(m.displayName||m.email)}</strong>${m.displayName&&m.displayName!==m.email?`<small>${esc(m.email)}</small>`:''}
          <small class="pa-kind">${esc(t(type(m)))}${m.externalCompany?' · '+esc(m.externalCompany):''}</small></td>
          <td><b>${esc(t(m.role))}</b><small>${m.companyOnly?'':esc(memberScope(data,m))}</small>${m.revisionUpdates?statusBadge('updates'):''} ${m.revisionForward?statusBadge('forward'):''}</td>
          <td>${statusBadge(state)}<small>${esc(accessDate(m.expiresAt))}</small></td>
          ${data.showActivity?`<td data-label="${esc(t('last'))}">${m.lastSeenAt?esc(readableDate(m.lastSeenAt)):'—'}</td>`:''}
          ${manage?`<td>${m.companyOnly?'':`<details><summary aria-label="${esc(t('actions')+' '+m.email)}">⋮</summary><div class="pa-row-actions">${m.accountActive===false?'':button('edit','edit-member',attr)}${data.canReadHistory?button('history','history',attr):''}${memberStatus(m)!=='revoked'?button('revoke','revoke-member',attr):''}</div></details>`}</td>`:''}
        </tr>`;
      }).join('')}</tbody></table>
      <p class="pa-empty" hidden>${esc(t(members.length?'empty':'noMembers'))}</p>
      ${members.some(m=>m.hasCompanyAccess)?`<p class="pa-help">${esc(t('staff'))} · ${esc(t('companyAccess'))}</p>`:''}
      </section>
<section class="pa-invite-list"><h3>${esc(t('invitations'))}</h3><div class="pa-member-list">${invites.map((inv,i)=>`<article class="pa-person" data-role="${esc(inv.projectRole||'viewer')}"><div class="pa-person-title"><strong>${esc(inv.displayName||inv.email)}</strong>${statusBadge(inv.status==='pending'&&(inv.expired||Date.parse(inv.expiresAt)<=Date.now())?'expired':inv.status)}</div><p class="pa-muted">${esc(inv.email)} · ${esc(t(inv.projectRole||'viewer'))}</p>${invitationSummary(inv,data)}<p>${esc(scopeText(inv))} · ${esc(t('mail'))} ${statusBadge(inv.deliveryStatus||'notSent')}</p>${manage&&inv.status==='pending'?`<details><summary aria-label="${esc(t('actions')+' '+inv.email)}">⋮</summary><div class="pa-actions">${button('resend','resend',`data-index="${i}"`)}${button('revokeInvite','revoke-invite',`data-index="${i}"`)}</div></details>`:''}</article>`).join('')||`<p class="pa-empty">${esc(t('noInvites'))}</p>`}</div></section>`;
    const rows=[...body.querySelectorAll('.pa-directory-table tbody tr')],all=body.querySelector('#pa-all'),bar=body.querySelector('.pa-selection');
    const checks=rows.map(row=>row.querySelector('input'));
    const selected=()=>members.filter((_,i)=>checks[i]?.checked&&!rows[i].hidden);
    function sync(){
      if(!manage)return;
      const visible=checks.filter((c,i)=>!c.disabled&&!rows[i].hidden),n=selected().length;
      all.disabled=!visible.length;all.checked=n>0&&n===visible.length;all.indeterminate=n>0&&!all.checked;
      bar.hidden=!n;bar.firstChild.textContent=t('selected')+' · '+n;
    }
    const [search,kind,role,state]=body.querySelector('.pa-filters').children;
    function filter(){
      const q=search.value.trim().toLocaleLowerCase();
      let count=0;
      rows.forEach((row,i)=>{
        row.hidden=!!((kind.value&&kind.value!==row.dataset.kind)||(role.value&&role.value!==row.dataset.role)||
          (state.value&&state.value!==row.dataset.state)||!row.textContent.toLocaleLowerCase().includes(q));
        if(row.hidden&&manage)checks[i].checked=false;
        if(!row.hidden)count++;
      });
      body.querySelector('#pa-count').textContent=count===rows.length?count:count+' / '+rows.length;
      body.querySelector('.pa-directory .pa-empty').hidden=!!count;
      const list=body.querySelector('.pa-invite-list');
      list.hidden=!!(state.value||kind.value);
      list.querySelectorAll('article').forEach(row=>row.hidden=!!((role.value&&role.value!==row.dataset.role)||!row.textContent.toLocaleLowerCase().includes(q)));
      sync();
    }
    search.oninput=filter;kind.onchange=role.onchange=state.onchange=filter;
    if(manage){
      checks.forEach(c=>c.onchange=sync);
      all.onchange=()=>{checks.forEach((c,i)=>c.checked=all.checked&&!rows[i].hidden&&!c.disabled);sync();};
      bind(dialog,'clear',()=>{checks.forEach(c=>c.checked=false);sync();});
      bind(dialog,'batch',()=>{if(selected().length)changeRoles(dialog,data,selected());});
      bind(dialog,'history',node=>showHistory(dialog,data,members[Number(node.dataset.index)]));
    }
    filter();
    dialog.querySelector('#pa-footer').innerHTML=button('close','close-footer');
    bind(dialog,'close-footer',()=>dialog.close());bind(dialog,'invite',()=>renderInvite(dialog,data));bind(dialog,'own-tasks',()=>renderOwnTasks(dialog,data));bind(dialog,'overview',()=>renderOverview(dialog,data));
    bind(dialog,'edit-member',node=>renderEdit(dialog,data,members[Number(node.dataset.index)]));
    bind(dialog,'revoke-member',node=>confirmAction(dialog,data,t('confirmRevoke'),members[Number(node.dataset.index)],()=>api('/api/project-members',{action:'revoke',projectId:data.projectId,email:members[Number(node.dataset.index)].email})));
    bind(dialog,'revoke-invite',node=>confirmAction(dialog,data,t('confirmInviteRevoke'),invites[Number(node.dataset.index)],()=>api('/api/invitations',{action:'revoke',projectId:data.projectId,id:invites[Number(node.dataset.index)].id})));
    bind(dialog,'resend',async node=>{const inv=invites[Number(node.dataset.index)],result=await api('/api/invitations',{action:'resend',projectId:data.projectId,id:inv.id});renderResults(dialog,data,[{email:inv.email,...result}]);});
  }
  function confirmAction(dialog,data,title,row,action) {
    dialog.querySelector('#pa-body').innerHTML=`<h3>${esc(title)}</h3><p><strong>${esc(row.displayName||row.email)}</strong><br>${esc(row.email)}</p><p>${esc(data.project.name)}</p>${row.hasCompanyAccess?`<p class="pa-help">${esc(t('companyAccess'))}</p>`:''}`;
    dialog.querySelector('#pa-footer').innerHTML=button('cancel','cancel-action')+button(row.status?'revokeInvite':'revoke','confirm-action');
    bind(dialog,'cancel-action',()=>renderOverview(dialog,data));bind(dialog,'confirm-action',async()=>{await action();await open(data.projectId);});
  }
  const opt = (value,label,selectedValue) => `<option value="${esc(value)}"${String(value)===String(selectedValue)?' selected':''}>${esc(label)}</option>`;
  function rightsFields(data, values={}) {
    const role=values.role||'viewer',scope=values.scopeKind||'project';
    return `<div class="pa-grid"><label>${esc(t('rights'))}<select name="projectRole" id="pa-role">${roleNames.map(r=>opt(r,t(r),role)).join('')}</select></label><label>${esc(t('scope'))}<select name="scopeKind" id="pa-scope">${opt('project',t('scopeProject'),scope)}${opt('departments',t('scopeDepartments'),scope)}${opt('own',t('scopeOwn'),scope)}</select></label><fieldset class="pa-wide pa-departments" id="pa-departments"${scope!=='departments'?' hidden':''}><legend>${esc(t('departments'))}</legend><div class="pa-check-grid">${(data.departments||[]).map(d=>`<label class="pa-check"><input type="checkbox" name="departmentIds" value="${esc(d.id)}"${values.departmentIds?.includes(d.id)?' checked':''}>${esc(d.name)}</label>`).join('')||`<span>${esc(t('chooseDepartments'))}</span>`}</div></fieldset></div><p class="pa-help" id="pa-rights-summary" role="status">${esc(t(role+'Hint'))}</p>${managementExpiry(data.projectId)?`<p class="pa-help">${esc(t('expiryManager'))} ${esc(readableDate(managementExpiry(data.projectId)))}</p>`:''}`;
  }
  function bindScope(dialog) {const scope=dialog.querySelector('#pa-scope'),depts=dialog.querySelector('#pa-departments'),role=dialog.querySelector('#pa-role');scope.onchange=()=>{depts.hidden=scope.value!=='departments';};role.onchange=()=>{dialog.querySelector('#pa-rights-summary').textContent=t(role.value+'Hint');if(role.value==='manager')scope.value='project';scope.disabled=role.value==='manager';scope.onchange();};role.onchange();}
  function readRights(dialog,existing=null) {
    const role=dialog.querySelector('#pa-role')?.value||'viewer',scopeKind=dialog.querySelector('#pa-scope').value;
    const departmentIds=scopeKind==='departments'?[...dialog.querySelectorAll('[name="departmentIds"]:checked')].map(n=>n.value):[];
    if(scopeKind==='departments'&&!departmentIds.length) throw new Error(t('chooseDepartments'));
    const date=dialog.querySelector('[name="accessExpiresAt"]')?.value;
    const maximum=managementExpiry(dialog.dataset.projectId);
    let expiresAt=date?new Date(date+'T23:59:59.999Z').toISOString():maximum;
    if(date&&existing?.expiresAt?.slice(0,10)===date)expiresAt=existing.expiresAt;
    if(maximum&&expiresAt&&Date.parse(expiresAt)>Date.parse(maximum)){
      if(date&&date>maximum.slice(0,10))throw new Error(t('expiryManager'));
      expiresAt=maximum;
    }
    if(expiresAt&&Date.parse(expiresAt)<=Date.now()) throw new Error(t('checkDate'));
    return {role,scopeKind,departmentIds,expiresAt};
  }
  function renderEdit(dialog,data,member) {
    dialog.querySelector('#pa-body').innerHTML=`<h3>${esc(t('edit'))}</h3><p><strong>${esc(member.displayName||member.email)}</strong><br>${esc(member.email)}</p>${rightsFields(data,member)}<label>${esc(t('expires'))}<input type="date" name="accessExpiresAt" value="${esc(member.expiresAt?.slice(0,10)||'')}"></label>${member.hasCompanyAccess?`<p class="pa-help">${esc(t('companyAccess'))}</p>`:''}`;
    dialog.querySelector('#pa-footer').innerHTML=button('cancel','cancel-edit')+button('save','save-edit');bindScope(dialog);
    if(data.canReadHistory){
      const section=document.createElement('fieldset');
      section.className='pa-revision-settings';
      section.innerHTML=`<legend>${esc(t('history'))}</legend>
        <label class="pa-check"><input name="revisionUpdates" type="checkbox">${esc(t('updates'))}</label>
        <label class="pa-check"><input name="revisionForward" type="checkbox">${esc(t('forward'))}</label>
        <small>${esc(t('revisionHelp'))}</small>`;
      dialog.querySelector('#pa-body').append(section);
      const scope=dialog.querySelector('#pa-scope');
      const refresh=()=>{
        section.disabled=scope.value!=='project';
        if(section.disabled)for(const input of section.querySelectorAll('input'))input.checked=false;
      };
      for(const input of section.querySelectorAll('input'))input.checked=accessState(member)==='active'&&!!member[input.name];
      scope.addEventListener('change',refresh);
      dialog.querySelector('#pa-role').addEventListener('change',refresh);
      refresh();
    }
    bind(dialog,'cancel-edit',()=>renderOverview(dialog,data));bind(dialog,'save-edit',async()=>{await api('/api/project-members',{action:'update',projectId:data.projectId,email:member.email,expectedUpdatedAt:member.updatedAt,...readRights(dialog,member),...(data.canReadHistory?{revisionUpdates:dialog.querySelector('[name=revisionUpdates]').checked,revisionForward:dialog.querySelector('[name=revisionForward]').checked}:{})});await open(data.projectId);});
  }
  function renderInvite(dialog,data){
    const $=s=>dialog.querySelector(s), norm=s=>String(s||'').trim().toLowerCase();
    const directory=new Map((data.candidates||[]).map(p=>[norm(p.email),p]));
    const blocked=new Map(), chosen=new Map();
    for(const p of data.invitations||[])if(p.status==='pending'&&!p.expired&&!(Date.parse(p.expiresAt)<=Date.now()))blocked.set(norm(p.email),'invited');
    for(const p of [...directory.values(),...(data.members||[])])if(p.hasCompanyAccess)blocked.set(norm(p.email),'already');
    for(const p of data.members||[])if(accessState(p)==='active')blocked.set(norm(p.email),'already');
    const company=p=>p.externalCompany||p.companyName||'';
    const companies=[...new Set([...directory.values()].map(company).filter(Boolean))];
    $('#pa-title').textContent=t('inviteTitle');
    $('#pa-body').innerHTML=`<div class="pa-compose">
      <label>${esc(t('who'))}<input type="search" autocomplete="off" id="pa-search" placeholder="${esc(t('search'))}"></label>
      <details id="pa-group"><summary>${esc(t('group'))}</summary><div class="pa-grid">
        <label>${esc(t('company'))}<select id="pa-company-filter">${opt('',t('allCompanies'),'')}${companies.map(c=>opt(c,c,'')).join('')}</select></label>
        <label>${esc(t('department'))}<select id="pa-dept-filter">${opt('',t('allDepartments'),'')}${(data.departments||[]).map(d=>opt(d.id,d.name,'')).join('')}</select></label>
      </div></details>
      <div id="pa-matches"></div><div id="pa-picked"></div>
      <details><summary>${esc(t('message'))}</summary><textarea aria-label="${esc(t('message'))}" id="pa-message" maxlength="2000" rows="3"></textarea></details>
      <details id="pa-options"><summary>${esc(t('more'))}</summary>${rightsFields(data)}
      <div class="pa-grid"><label>${esc(t('companyOptional'))}<input id="pa-external-company" maxlength="140"></label>
      <label>${esc(t('expires'))}<input type="date" name="accessExpiresAt"></label></div>
      <p class="pa-help">${esc(t('expiryHint'))}</p>${seatSummary(data)}<small>${esc(t('billing'))}</small></details>
      <small id="pa-range"></small></div>`;
    $('#pa-role').closest('label').remove();
    $('#pa-rights-summary').remove();
    const search=$('#pa-search'),group=$('#pa-group'),matches=$('#pa-matches'),picked=$('#pa-picked');
    const scope=$('#pa-scope');
    scope.onchange=()=>{
      $('#pa-departments').hidden=scope.value!=='departments';
      $('#pa-range').textContent=[scope.selectedOptions[0].textContent,$('[name=accessExpiresAt]').value||managementExpiry(data.projectId)?.slice(0,10)].filter(Boolean).join(' · ');
    };
    $('[name=accessExpiresAt]').onchange=scope.onchange;scope.onchange();
    $('#pa-footer').innerHTML=button('cancel','cancel')+button('send','send-invites');
    const send=$('[data-pa-action="send-invites"]');
    send.classList.add('pa-primary');
    bind(dialog,'cancel',()=>dialog.close());
    const valid=s=>s.length<=254&&!/[<>]/.test(s)&&/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(s);
    const tokens=()=>[...new Set(norm(search.value).split(/[\s,;]+/).filter(Boolean))];
    function add(emails){
      for(const email of emails)if(!blocked.has(email)&&!chosen.has(email))chosen.set(email,{role:'viewer',person:directory.get(email)||{email}});
      search.value='';errorIn(dialog,'');draw();search.focus();
    }
    function suggest(){
      const q=norm(search.value),co=group.open&&$('#pa-company-filter').value,dep=group.open&&$('#pa-dept-filter').value;
      const emails=tokens(),typed=emails.length&&emails.every(valid);
      const visible=typed?emails:[...directory.keys()].filter(email=>{
        const p=directory.get(email);
        return (q||group.open)&&(!co||co===company(p))&&(!dep||p.departmentIds?.map(String).includes(dep))&&norm([p.displayName,email].join(' ')).includes(q);
      });
      const available=visible.filter(e=>!blocked.has(e)&&!chosen.has(e));
      matches.replaceChildren();
      function option(title,list,reason){
        const b=document.createElement('button');b.type='button';b.disabled=!!reason;
        b.textContent=[title,reason].filter(Boolean).join(' · ');b.onclick=()=>add(list);matches.append(b);
      }
      if(available.length>1&&(typed||group.open))option(`${t('selectVisible')} (${available.length})`,available);
      for(const email of group.open?visible:visible.slice(0,8)){
        const p=directory.get(email);
        option([p?.displayName,email].filter(Boolean).join(' · '),[email],blocked.has(email)?t(blocked.get(email)):chosen.has(email)?'✓':'');
      }
      if(!group.open&&visible.length>8){
        const more=document.createElement('small');more.textContent=`8 / ${visible.length} · ${t('search')}`;matches.append(more);
      }
      if(!visible.length&&(q||group.open))matches.textContent=t('noCandidates');
      const count=chosen.size+(typed?available.length:0);
      send.textContent=count?`${count} ${t(count===1?'sendOne':'send').toLocaleLowerCase()}`:t('send');
      send.disabled=!count||!!(q&&!typed);
    }
    function draw(){
      picked.innerHTML=[...chosen].map(([email,{role,person}])=>`<div class="pa-choice">
        <div><strong>${esc(person.displayName||email)}</strong>${person.displayName?`<small>${esc(email)}</small>`:''}</div>
        <select aria-label="${esc(t('rights')+' '+email)}">${roleNames.map(r=>opt(r,t(r),role)).join('')}</select>
        <button type="button" class="pa-button" aria-label="${esc(t('removePerson')+' '+email)}">×</button>
        ${role==='viewer'?'':`<small>${esc(t(role+'Hint'))}</small>`}</div>`).join('');
      [...chosen].forEach(([email,item],i)=>{
        const row=picked.children[i];
        row.querySelector('button').onclick=()=>{chosen.delete(email);draw();search.focus();};
        row.querySelector('select').onchange=e=>{item.role=e.target.value;draw();picked.children[i].querySelector('select').focus();};
      });
      suggest();
    }
    search.oninput=()=>{errorIn(dialog,'');suggest();};
    search.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();if(norm(search.value)){const options=matches.querySelectorAll('button:enabled');if(options.length===1||tokens().every(valid))options[0]?.click();}}};
    search.onpaste=e=>{
      const list=e.clipboardData.getData('text').trim().split(/[\s,;]+/).filter(Boolean).map(norm);
      if(list.length>1){e.preventDefault();search.value=list.join(', ');suggest();
        if(list.every(valid)&&!list.some(s=>blocked.has(s)))add(list);}
    };
    if(window.CWSChain?.supported?.()&&canManage(data.projectId)){
      const link=document.createElement('button');link.type='button';link.className='pa-button';
      link.textContent=window.CWSChain.t('share');
      link.onclick=()=>{dialog.close();window.CWSChain.open(data.projectId,{view:'invite'});};
      $('#pa-body').querySelector('.pa-compose').prepend(link);
    }
    group.ontoggle=()=>{if(group.isConnected&&search.isConnected&&!dialog.oncancel)suggest()};$('#pa-company-filter').onchange=$('#pa-dept-filter').onchange=suggest;
    draw();dialog.scrollTop=0;search.focus();
    bind(dialog,'send-invites',async node=>{
      const list=tokens();
      if(list.some(e=>!valid(e)))throw new Error(t('invalidEmail')+search.value);
      if(list.length)add(list);
      if(!chosen.size)return;
      let rights;
      try{rights=readRights(dialog);}catch(e){$('#pa-options').open=true;throw e;}
      if(rights.scopeKind!=='project'&&[...chosen.values()].some(p=>p.role==='manager')){
        $('#pa-options').open=true;throw new Error(t('managerHint'));
      }
      const personalMessage=$('#pa-message').value,externalCompany=$('#pa-external-company').value;
      dialog.querySelectorAll('button,input,textarea,select').forEach(n=>n.disabled=true);
      dialog.oncancel=e=>e.preventDefault();node.textContent=t('busy');
      const results=[];
      for(const [email,{role,person}] of chosen){
        try{
          const result=await api('/api/invitations',{action:'create',projectId:data.projectId,email,displayName:person.displayName||email.split('@')[0],projectRole:role,scopeKind:rights.scopeKind,departmentIds:rights.departmentIds,accessExpiresAt:rights.expiresAt,personalMessage,externalCompany:person.externalCompany||externalCompany});
          results.push({email,...result});
        }catch(error){results.push({email,error:error.message});}
      }
      dialog.oncancel=null;renderResults(dialog,data,results);$('[data-pa-action="close"]').disabled=false;
    });
  }
  function seatSummary(data) {const s=data.seats||{},limit=s.limit??data.seatLimit;if(limit==null)return '';return `<p class="pa-seats">${esc(t('seats'))}: ${esc(s.active??data.activeUsers??0)} / ${esc(limit)} · ${esc(s.pending??data.pendingInvites??0)} ${esc(t('reserved'))}${s.available!=null?' · '+esc(s.available)+' '+esc(t('available')):''}</p>`;}
  function renderResults(dialog,data,results) {
    dialog.querySelector('#pa-body').innerHTML=`<h3>${esc(t('delivery'))}</h3><div class="pa-member-list">${results.map((r,i)=>`<article class="pa-person"><strong>${esc(r.email)}</strong><p>${r.error?`${statusBadge('failedRequest')} ${esc(r.error)}`:statusBadge(r.deliveryStatus||'notSent')}</p>${r.inviteUrl?`<label>${esc(t('link'))}<input type="text" readonly value="${esc(r.inviteUrl)}" id="pa-link-${i}"></label>${button('copy','copy-link',`data-index="${i}"`)}`:''}</article>`).join('')}</div>`;
    dialog.querySelector('#pa-footer').innerHTML=button('people','refresh-people')+button('done','done');bind(dialog,'done',()=>dialog.close());bind(dialog,'refresh-people',()=>open(data.projectId));bind(dialog,'copy-link',async node=>{const input=dialog.querySelector('#pa-link-'+node.dataset.index);try{await navigator.clipboard.writeText(input.value);node.textContent=t('copied');}catch{input.focus();input.select();}});
  }
  function renderOwnTasks(dialog,data) {
    const rows=ownTaskRows(data.projectId);
    dialog.querySelector('#pa-body').innerHTML=tabBar(data,'tasks')+`<h3>${esc(t('ownTasks'))}</h3><div class="pa-member-list">${rows.map((row,i)=>`<form class="pa-person pa-task" data-task-id="${esc(row.id)}"><h4>${esc(row.name||row.title||row.id)}</h4><div class="pa-grid"><label>${esc(t('progress'))}<input type="number" name="progress" min="0" max="100" step="1" required value="${esc(Number(row.progress)||0)}"></label><label>${esc(t('status'))}<select name="status">${opt('gepland',t('planned'),String(row.status||'gepland').toLowerCase())}${opt('bezig',t('ongoing'),String(row.status||'').toLowerCase())}${opt('gereed',t('completed'),String(row.status||'').toLowerCase())}</select></label><label class="pa-wide">${esc(t('notes'))}<textarea name="notes" maxlength="10000">${esc(row.notes||'')}</textarea></label></div><div class="pa-actions"><button class="pa-button" type="submit">${esc(t('save'))}</button><span class="pa-task-result" aria-live="polite"></span></div></form>`).join('')||`<p>${esc(t('noTasks'))}</p>`}</div>`;
    dialog.querySelector('#pa-footer').innerHTML=button('close','close-footer');bind(dialog,'close-footer',()=>dialog.close());bind(dialog,'overview',()=>renderOverview(dialog,data));bind(dialog,'own-tasks',()=>renderOwnTasks(dialog,data));
    dialog.querySelectorAll('.pa-task').forEach(form=>form.onsubmit=async event=>{event.preventDefault();const submit=form.querySelector('button');submit.disabled=true;errorIn(dialog,'');try{const values=new FormData(form),progress=Number(values.get('progress'));if(!Number.isFinite(progress)||progress<0||progress>100)throw new Error(t('progress'));const result=C().mutate('project_task_progress',{projectId:data.projectId,taskId:form.dataset.taskId},draft=>{const row=draft.ganttV2?.byProject?.[data.projectId]?.rows?.find(r=>String(r.id)===form.dataset.taskId);if(!row)throw new Error(t('noTasks'));row.progress=progress;row.status=String(values.get('status'));row.notes=String(values.get('notes'));});if(result?.ok===false)throw new Error(result.errors?.[0]||t('error'));const saved=await C().persistNow('project-task-progress');if(saved===false||saved?.ok===false||C().hasPendingChanges?.())throw new Error(saved?.error?.message||C().storageStatus?.lastError||t('error'));form.querySelector('.pa-task-result').textContent=t('saved');}catch(error){errorIn(dialog,error.message);}finally{submit.disabled=false;}});
  }
  return {open,currentDialog:()=>currentDialog};
  };
})();
