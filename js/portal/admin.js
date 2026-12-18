(() => {
  'use strict';
  const L=window.CWSLocale, _t=(source,vars)=>L.t(source,vars);
  const $=s=>document.querySelector(s);
  const bytes=n=>new Intl.NumberFormat(L.locale(),{maximumFractionDigits:1}).format(Number(n||0)/(1024*1024))+' MB';
  const clock=value=>value?new Date(value).toLocaleString(L.locale(),{dateStyle:'medium',timeStyle:'short'}):_t('Nog niet vastgelegd');
  const input=(name,label,value='',attrs='')=>L.html`<div class="field"><label for="admin-${name}">${label}</label><input id="admin-${name}" name="${name}" value="${String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}" ${attrs}></div>`;
  const textArea=(esc,name,label,value='',max=10000)=>L.html`<div class="field wide"><label for="admin-${name}">${label}</label><textarea id="admin-${name}" name="${name}" maxlength="${max}">${esc(value)}</textarea></div>`;
  function download(name,rows){
    const safe=v=>{let s=String(v??'');if(/^[\s]*[=+@\-]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
    const blob=new Blob(['\ufeff'+rows.map(row=>row.map(safe).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function route(ctx,tab,companyId='',section=''){
    const url=new URL(location.href);url.search='';if(L.hasPreference()||L.get()!=='nl')url.searchParams.set('lang',L.get());url.searchParams.set('tab',tab);if(companyId)url.searchParams.set('companyId',companyId);if(section)url.searchParams.set('section',section);history.pushState({},'',url);ctx.navigate(tab,true);
  }
  function tableFilter(root,filters,onChange){
    const apply=()=>{let visible=0;root.querySelectorAll('tbody tr[data-search]').forEach(tr=>{const match=filters.every(([selector,key])=>{const value=$(selector)?.value||'';return !value||(key==='search'?tr.dataset.search.includes(value.toLocaleLowerCase()):tr.dataset[key]===value);});tr.hidden=!match;if(match)visible++;});root.querySelector('[data-filter-empty]')?.toggleAttribute('hidden',visible>0);onChange?.(visible);};
    filters.forEach(([selector])=>$(selector)?.addEventListener('input',apply));apply();return apply;
  }
  function filterQuery(keys){const current=new URLSearchParams(location.search),query=new URLSearchParams();keys.forEach(key=>{if(current.get(key))query.set(key,current.get(key));});return query;}
  function bindServerFilter(ctx,selector,fields){$(selector).addEventListener('submit',async e=>{e.preventDefault();const url=new URL(location.href);fields.forEach(([selector,key])=>{const value=$(selector).value.trim();if(value)url.searchParams.set(key,value);else url.searchParams.delete(key);});history.replaceState({},'',url);await ctx.render();});}
  const products={planning:'CWS Planning',material:'CWS Materiaal',weld:'WeldInspectPro'};
  const registryTitle=()=>_t('Centrale klantdossiers');
  function registryUrl(params={}) {
    const url=new URL(location.href);
    const lang=url.searchParams.get('lang');
    url.search='';
    if(lang)url.searchParams.set('lang',lang);
    url.searchParams.set('tab','platform');
    url.searchParams.set('section','producten');
    for(const [key,value] of Object.entries(params))if(value)url.searchParams.set(key,value);
    return url.pathname+url.search;
  }
  function registryLink(ctx,params,label) {
    return L.html`<a class="button secondary" href="${ctx.esc(registryUrl(params))}">${ctx.esc(label)}</a>`;
  }
  function editRegistry(ctx,customer) {
    const id=customer?.id||crypto.randomUUID();
    const content=ctx.field('name',_t('Bedrijfsnaam'),customer?.name||'','text','required maxlength="160"')+
      Object.entries(products).map(([key,title])=>ctx.field(key,title+' · ID',customer?.products[key]||'','text','maxlength="120" pattern="[a-zA-Z0-9_\\-]+"')).join('')+
      textArea(ctx.esc,'reason',_t('Reden van de wijziging'),'',500);
    ctx.dialog(customer?_t('Productkoppelingen bewerken'):_t('Klantdossier toevoegen'),content,async values=>{
      const links=Object.fromEntries(Object.keys(products).map(key=>[key,values[key].trim()||null]));
      await ctx.api('/api/platform-customers',{method:'POST',body:{id,version:customer?.version||0,
        name:values.name,reason:values.reason,products:links}});
      history.replaceState({},'',registryUrl({customer:id}));
      await ctx.render();
    });
    $('#admin-reason').required=true;
  }
  function manageAccess(ctx,customer,product) {
    const {api,esc,dialog,field}=ctx;
    const base={id:customer.id,version:customer.version,product};
    const title=products[product]+' · '+customer.name;
    dialog(_t('Producttoegang'),L.html`<p>${esc(title)}</p>`+
      field('memberEmail',_t('E-mailadres'),'','email','required maxlength="254" autocomplete="off"'),async values=>{
      const {access}=await api('/api/platform-access',{method:'POST',
        body:{...base,action:'inspect',email:values.memberEmail}});
      if(!$('#portalDialog').open || !$('#field-memberEmail'))return false;
      const label=access.active?_t('Toegang intrekken'):_t('Toegang herstellen');
      const requestId=crypto.randomUUID();
      const details=L.html`<p>${esc(title)} · ${esc(access.companyId)}</p><p><strong>${esc(access.email)}</strong> · ${esc(ctx.labels[access.role]||access.role)}</p>
        <p>${esc(access.active?_t('Deze gebruiker verliest toegang tot dit product bij dit bedrijf.'):_t('De bestaande rol blijft behouden. Het abonnement verandert niet.'))}</p>`;
      dialog(label,details+textArea(esc,'accessReason',_t('Reden van de wijziging'),'',500),async form=>{
        if(!form.accessReason.trim())throw new Error(_t('Vul de reden van de wijziging in.'));
        $('#admin-accessReason').readOnly=true;
        try {
          await api('/api/platform-access',{method:'POST',body:{...base,action:'set',email:access.email,requestId,
            expectedVersion:access.version,active:!access.active,reason:form.accessReason.trim()}});
        }catch(error){
          // An ambiguous result can only be retried with the identical request.
          if(error.status>=400 && error.status<500 && $('#admin-accessReason'))$('#admin-accessReason').readOnly=false;
          throw error;
        }
        await ctx.render();
      },label);
      $('#admin-accessReason').required=true;
      $('#admin-accessReason').focus();
      return false;
    },_t('Toegang controleren'));
  }
  function accessPanel(ctx,history,next,customer) {
    const outcomes={applied:_t('Uitgevoerd'),rejected:_t('Geweigerd'),unconfirmed:_t('Uitkomst onbekend')};
    const {esc}=ctx;
    const rows=history.map(item=>L.html`<tr><td>${esc(clock(item.createdAt))}</td><td>${esc(products[item.product])}<small>${esc(item.companyId)}</small></td>
      <td>${esc(item.email)}</td><td>${esc(item.active?_t('Toegang herstellen'):_t('Toegang intrekken'))}
      <small>${esc(outcomes[item.outcome])}</small>
      ${item.outcome==='unconfirmed' && item.actor===ctx.session.user.email && item.customerVersion===customer.version ?
        ctx.button(_t('Verzoek hervatten'),'access-resume',true,'data-seq="'+item.seq+'"'):''}</td><td>${esc(item.actor)}<small>${esc(item.reason)}</small></td></tr>`);
    const older=next?registryLink(ctx,{customer:customer.id,beforeAccess:next},_t('Eerdere wijzigingen')):'';
    return rows.length?ctx.panel(_t('Toegangshistorie'),'',L.html`<div class="table-wrap"><table><thead><tr>
      <th>Datum</th><th>Product</th><th>E-mailadres</th><th>Status</th><th>Gebruiker</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>${older}`):'';
  }
  function bindMailStatus(ctx,companyId) {
    const inbox=companyId===null;
    const details=$(inbox?'#operator-mail-status':'#planning-mail-status');
    if(!details)return;
    const intake={contact:registryText('Contact','Contact','Kontakt'),demo:'Demo',support:'Support',support_reply:registryText('Antwoord support','Support reply','Supportantwort')};
    const sources={inbox:registryText('Interne meldingen','Internal notifications','Interne Meldungen'),welcome:_t('Welkom'),invitation:_t('Uitnodigingen'),workPackage:_t('Werkpakket'),invoice:_t('Factuur'),gantt:'Gantt',planboard:_t('Planbord')};
    const notices={trial:_t('Proefperiode'),reminder:_t('Herinnering'),subscription:_t('Abonnement'),
      payment_failed:_t('Betaling mislukt'),cancellation:_t('Opzegging'),permissions:_t('Rechten gewijzigd')};
    const mailLabels={sent:_t('Aangeboden aan maildienst'),not_configured:_t('Mailinstelling vereist'),
      cancelled:_t('Geannuleerd'),delivered:_t('Bezorging gemeld')};
    const mailStatus=(item,esc)=>item.waitingForSettings?esc(registryText('Wacht op mailinstelling of ontvanger','Waiting for mail configuration or recipient','Wartet auf E-Mail-Konfiguration oder Empfänger')):Object.hasOwn(mailLabels,item.status)
      ?L.html`<span class="status ${esc(item.status)}">${esc(mailLabels[item.status])}</span>`:ctx.status(item.status);
    const {esc}=ctx;
    const body=details.querySelector('[data-mail-status]');
    const sourceLabel=source=>source==='service'?registryText('Servicemails','Service messages','Servicemails'):sources[source];
    const row=(item,source)=>L.html`<tr>
          <td>${esc(source==='inbox'?(intake[item.kind]||sources.inbox):source==='service'?notices[item.kind]:sources[source])}</td><td>${esc(clock(item.createdAt))}</td><td>${mailStatus(item,esc)}
          <small>${esc(item.errorCode||'')}</small></td><td data-label="${esc(_t('Pogingen'))}">${esc(item.attempts??'—')}</td>
          <td data-label="${esc(_t('Volgende poging'))}" ${item.nextAttemptAt?'':'data-empty'}>${item.nextAttemptAt?esc(clock(item.nextAttemptAt)):'—'}</td></tr>`;
    let busy=false;
    const display=streams=>{
      const rows=Object.entries(streams).flatMap(([source,{items}])=>items.map(item=>row(item,source)));
      body.innerHTML=rows.length?L.html`<div class="table-wrap"><table><thead><tr><th>Type</th><th>Datum</th><th>Status</th>
          <th>${esc(_t('Pogingen'))}</th><th>${esc(_t('Volgende poging'))}</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`:L.html`<p>${esc(_t('Geen berichten gevonden.'))}</p>`;
      for(const [source,stream] of Object.entries(streams)){
        if(!stream.before)continue;
        const button=document.createElement('button');
        button.type='button';button.className='button secondary';
        button.textContent=registryText('Oudere berichten','Older messages','Ältere Nachrichten')+' · '+sourceLabel(source);
        button.onclick=async()=>{
          if(busy)return;
          busy=true;button.disabled=true;
          try{
            const query=new URLSearchParams({...(inbox?{}:{companyId}),source,before:String(stream.before)});
            const data=await ctx.api('/api/platform-mail?'+query);
            if(!body.isConnected||data.companyId!==companyId)return;
            const page=data.streams[source];
            stream.items.push(...page.items);
            stream.before=page.before;
            display(streams);
          }catch(error){ctx.toast(error.message);}
          finally{busy=false;button.disabled=false;}
        };
        body.append(button);
      }
    };
    details.addEventListener('toggle',async()=>{
      if(!details.open||busy)return;
      busy=true;
      try{
        const data=await ctx.api('/api/platform-mail?'+new URLSearchParams(inbox?{source:'inbox'}:{companyId}));
        if(body.isConnected&&data.companyId===companyId)display(data.streams);
      }catch(error){body.textContent=error.message;}
      finally{busy=false;}
    });
  }
  const registryText=(nl,en,de)=>({en,de})[L.get()]||nl;
  function invoicePanels(ctx,data){
    const {esc}=ctx;
    const currency=new Intl.NumberFormat(L.locale(),{style:'currency',currency:'EUR'});
    const panels=[];
    for(const [key,title] of Object.entries(products)){
      const summary=data.productStatus[key].summary;
      if(!summary)continue;
      const invoices=summary.invoices;
      const empty=Array.isArray(invoices)
        ? registryText('Geen facturen gevonden.','No invoices found.','Keine Rechnungen gefunden.')
        : registryText('Factuurgegevens niet beschikbaar.','Invoice data unavailable.','Rechnungsdaten nicht verfügbar.');
      const rows=(invoices||[]).map(row=>L.html`<tr><td>${esc(row.number)}</td><td>${esc(ctx.date(row.issuedAt))}</td>
        <td>${esc(row.status)}</td><td>${esc(row.mode||'–')}</td><td>${esc(currency.format(row.totalCents/100))}</td></tr>`).join('');
      const contents=rows?L.html`<div class="table-wrap"><table><thead><tr><th>Factuur</th><th>Datum</th><th>Status</th>
        <th>${esc(registryText('Omgeving','Environment','Umgebung'))}</th><th>Bedrag</th></tr></thead><tbody>${rows}</tbody></table></div>`:L.html`<p>${esc(empty)}</p>`;
      panels.push(L.html`<details class="panel" data-invoice-product="${key}">
        <summary class="panel-head">${esc(title)} · ${esc(registryText('Laatste 20 facturen','Latest 20 invoices','Letzte 20 Rechnungen'))}</summary>
        <div class="panel-body">${contents}</div></details>`);
    }
    return panels.join('');
  }
  function planningLinks(ctx,id){
    if(!id)return '';
    const actions=[['dossier','gebruikers',_t('Gebruikers')],['dossier','modules',_t('Modules en abonnement')],
      ['betalingen','',_t('Betaalbeheer openen')]];
    return L.html`<div class="actions">${actions.map(([tab,section,label])=>{
      const params=new URLSearchParams({tab,companyId:id,lang:L.get()});
      if(section)params.set('section',section);
      return L.html`<a class="button secondary" href="?${ctx.esc(params.toString())}">CWS Planning · ${ctx.esc(label)}</a>`;
    }).join('')}</div>`;
  }
  function productTable(ctx,data,editable){
    const {esc,button}=ctx;
    const states={unlinked:_t('Geen productkoppeling'),unconfigured:_t('Koppeling nog niet geverifieerd'),
      unavailable:_t('Productgegevens tijdelijk niet beschikbaar'),missing:_t('Productomgeving niet gevonden')};
    const items=Object.entries(products).map(([key,title])=>{
      const {state,summary}=data.productStatus[key];
      return L.html`<tr><td>${esc(title)}<small>${esc(data.customer.products[key]||'')}</small></td>
        <td>${summary?esc(summary.name):esc(states[state])}</td><td>${summary?ctx.status(summary.status):'-'}</td>
        <td>${esc(summary?.planKey??'-')}</td><td>${esc(summary?.activeUsers??'-')} / ${esc(summary?.seatLimit??'-')}</td>
        <td>${summary?.trialEndsAt?esc(ctx.date(summary.trialEndsAt)):'-'}</td>
        <td>${summary&&editable?button(_t('Producttoegang'),'access-'+key,true):''}</td></tr>`;
    });
    return L.html`<div class="table-wrap"><table><thead><tr><th>Product</th><th>Bedrijf</th><th>Status</th><th>Pakket</th><th>Gebruikers / limiet</th>
      <th>Einde proefperiode</th><th></th></tr></thead><tbody>${items.join('')}</tbody></table></div>`;
  }
  async function registryComparison(ctx,ids){
    const read=async id=>{
      const query=new URLSearchParams({id,include:'productStatus',invoices:'1',overview:'1'});
      const data=await ctx.api('/api/platform-customers?'+query);
      if(data.customer.id!==id)throw Error(_t('Productgegevens tijdelijk niet beschikbaar'));
      return ctx.panel(data.customer.name,id,productTable(ctx,data,false)+invoicePanels(ctx,data),
        registryLink(ctx,{customer:id},_t('Dossier')));
    };
    const results=await Promise.all(ids.map(read));
    return {html:ctx.heading(registryTitle(),
      registryText('Alleen ter vergelijking. De dossiers blijven afzonderlijk.','Comparison only. Records remain separate.','Nur zum Vergleich. Die Akten bleiben getrennt.'),
      registryLink(ctx,{selected:ids.join(',')},_t('Alle klantdossiers')))+results.join(''),bind(){}};
  }
  async function registry(ctx) {
    const params=new URLSearchParams(location.search);
    const id=params.get('customer'),q=params.get('q')||'',after=params.get('after')||'';
    const {api,esc,heading,panel,field,button,bindAction}=ctx;
    if(id) {
      const query=new URLSearchParams({id,include:'productStatus',invoices:'1'});
      const before=params.get('beforeVersion');
      if(before)query.set('beforeVersion',before);
      const logQuery=new URLSearchParams({id});
      if(params.has('beforeAccess'))logQuery.set('before',params.get('beforeAccess'));
      const [data,log]=await Promise.all([api('/api/platform-customers?'+query),api('/api/platform-access?'+logQuery)]);
      const mail=data.customer.products.planning?L.html`<details class="panel" id="planning-mail-status"><summary class="panel-head">${esc(_t('CWS Planning · Verzendstatus'))}</summary>
        <div class="panel-body"><p>${esc(_t('Maximaal 20 recente berichten per type. Verzending bevestigt geen ontvangst.'))}</p><div data-mail-status role="status"></div></div></details>`:'';
      const entries=data.history.map(h=>L.html`<tr><td>${esc(h.version)}</td><td>${esc(clock(h.updatedAt))}</td><td>${esc(h.updatedBy)}</td><td>${esc(h.reason)}</td></tr>`);
      const oldest=data.history.at(-1)?.version;
      const older=oldest>1?registryLink(ctx,{customer:id,beforeVersion:oldest},_t('Eerdere wijzigingen')):'';
      return {html:heading(data.customer.name,registryTitle(),registryLink(ctx,{},_t('Alle klantdossiers'))+
        button(_t('Productkoppelingen bewerken'),'registry-edit'))+
        panel(_t('Productomgevingen'),'',productTable(ctx,data,true)+planningLinks(ctx,data.productStatus.planning.summary?.companyId))+
        invoicePanels(ctx,data)+
        accessPanel(ctx,log.history,log.next,data.customer)+mail+
        panel(_t('Wijzigingshistorie'),'',L.html`<div class="table-wrap"><table><thead><tr><th>Versie</th><th>Datum</th><th>Gebruiker</th><th>Reden</th></tr></thead><tbody>${entries.join('')}</tbody></table></div>${older}`),
        bind(){
          bindAction('registry-edit',()=>editRegistry(ctx,data.customer));
          for(const key of Object.keys(products))bindAction('access-'+key,()=>manageAccess(ctx,data.customer,key));
          bindAction('access-resume',(_,node)=>{
            const item=log.history.find(entry=>String(entry.seq)===node.dataset.seq);
            if(!item)return;
            const label=item.active?_t('Toegang herstellen'):_t('Toegang intrekken');
            ctx.dialog(_t('Verzoek hervatten'),L.html`<p>${esc(products[item.product])} · ${esc(item.companyId)}</p>
              <p>${esc(item.email)} · ${esc(label)}</p><p>${esc(item.reason)}</p>
              <p>${esc(_t('Als dit verzoek nog niet is verwerkt, wordt het nu uitgevoerd.'))}</p>`,async()=>{
              await api('/api/platform-access',{method:'POST',body:{action:'resume',id,version:data.customer.version,requestId:item.requestId}});
              await ctx.render();
            },_t('Verzoek hervatten'));
          });
          bindMailStatus(ctx,data.customer.products.planning);
        }};
    }
    const selected=new Set((params.get('selected')||'').split(',').filter(id=>/^[a-zA-Z0-9_-]{1,120}$/.test(id)));
    if(selected.size>5)selected.clear();
    if(params.get('compare')==='1'&&selected.size>=2)return registryComparison(ctx,[...selected]);
    const query=new URLSearchParams({q});
    if(after)query.set('after',after);
    const data=await api('/api/platform-customers?'+query);
    const rows=data.customers.map(c=>L.html`<tr><td><label class="check">
      <input type="checkbox" data-compare-company value="${esc(c.id)}"${selected.has(c.id)?' checked':''}>
      ${esc(c.name)}</label><small>${esc(c.id)}</small></td><td>${esc(Object.keys(products).filter(k=>c.products[k]).map(k=>products[k]).join(', ')||'—')}</td><td>${registryLink(ctx,{customer:c.id},_t('Dossier'))}</td></tr>`);
    const search=L.html`<form id="registry-search" class="filter-bar">${field('registrySearch',_t('Bedrijfsnaam of product-ID'),q,'search')}<button class="button" type="submit">Zoeken</button></form>`;
    return {html:heading(registryTitle(),'',button(_t('Klantdossier toevoegen'),'registry-create'))+
      panel(_t('Alle klantdossiers'),'',search+L.html`<div class="filter-bar">
        <span role="status" id="compare-count"></span>
        <button type="button" class="button" id="compare-selected" disabled>${esc(registryText('Dossiers vergelijken','Compare records','Akten vergleichen'))}</button>
        <button type="button" class="button secondary" id="clear-selection">${esc(registryText('Selectie wissen','Clear selection','Auswahl löschen'))}</button>
        </div><div class="table-wrap"><table><thead><tr><th>Bedrijf</th><th>Producten</th><th></th></tr></thead><tbody>${rows.join('')||L.html('<tr><td colspan="3">Geen klantdossiers gevonden.</td></tr>')}</tbody></table></div>`+
        (data.next?L.html`<div id="registry-next">${registryLink(ctx,{q,after:data.next},_t('Volgende pagina'))}</div>`:'')),
      bind(){
        bindAction('registry-create',()=>editRegistry(ctx));
        const checks=[...document.querySelectorAll('[data-compare-company]')];
        function sync(){
          const ids=[...selected].join(',');
          for(const node of checks){
            node.checked=selected.has(node.value);
            node.disabled=!node.checked&&selected.size>=5;
          }
          $('#compare-count').textContent=registryText('Geselecteerd','Selected','Ausgewählt')+' '+selected.size+' / 5';
          $('#compare-selected').disabled=selected.size<2;
          $('#clear-selection').disabled=!selected.size;
          const next=$('#registry-next a');
          if(next)next.href=registryUrl({q,after:data.next,selected:ids});
          history.replaceState({},'',registryUrl({q,after,selected:ids}));
        }
        for(const box of checks)box.onchange=()=>{
          if(box.checked&&selected.size<5)selected.add(box.value);else selected.delete(box.value);
          sync();
        };
        $('#clear-selection').onclick=()=>{selected.clear();sync();};
        $('#compare-selected').onclick=()=>{location.href=registryUrl({selected:[...selected].join(','),compare:'1'});};
        sync();
        $('#registry-search').addEventListener('submit',async e=>{
          e.preventDefault();
          history.pushState({},'',registryUrl({q:new FormData(e.currentTarget).get('registrySearch').trim(),selected:[...selected].join(',')}));
          await ctx.render();
        });
      }};
  }
  async function platform(ctx){
    if(new URLSearchParams(location.search).get('section')==='producten')return registry(ctx);
    const query=filterQuery(['q','status','plan']);
    const {api,esc,heading,button,panel,status,select,field,bindAction}=ctx,result=await api('/api/platform?'+query);
    return {html:heading(_t('Platformbeheer'),_t('Bedrijven, ondersteuning en gebruik in één overzicht.'),registryLink(ctx,{},registryTitle())+button(_t('Bedrijf toevoegen'),'platform-create'))+
      L.html`<div class="stats">${[[_t('Bedrijven'),result.summary.total],[_t('Actief'),result.summary.active],[_t('Open supporttickets'),result.summary.openTickets],[_t('Documentopslag'),bytes(result.summary.usedBytes)]].map(([label,n])=>L.html`<div class="stat"><span>${label}</span><strong>${esc(n)}</strong></div>`).join('')}</div>`+
      L.html`<details class="panel" id="operator-mail-status"><summary class="panel-head">${esc(registryText('Meldingen van de website en support','Website and support notifications','Website- und Supportmeldungen'))}</summary>
        <div class="panel-body"><p>${esc(registryText('Een wachtende melding is nog niet verstuurd. Aanbieding aan de maildienst bevestigt geen ontvangst.','Pending messages have not been sent. Provider acceptance does not confirm delivery.','Ausstehende Nachrichten sind noch nicht gesendet. Die Annahme durch den Maildienst bestätigt keinen Empfang.'))}</p><div data-mail-status role="status"></div></div></details>`+
      panel(_t('Alle bedrijven'),`${result.companies.length} ${result.companies.length===1?'bedrijf':'bedrijven'}${result.hasMore?_t(' · eerste 1.000 resultaten, zoek verder met de filters'):''}`,L.html`<form id="companyFilters" class="filter-bar">${field('companySearch',_t('Zoek bedrijf, contact of ID'),query.get('q')||'','search')}${select('companyStatus',_t('Status'),query.get('status')||'',[['',_t('Alle statussen')],['active',_t('Actief')],['pending',_t('In afwachting')],['paused',_t('Gepauzeerd')],['archived',_t('Gearchiveerd')]])}${select('companyPlan',_t('Pakket'),query.get('plan')||'',[['',_t('Alle pakketten')],...result.plans.map(p=>[p,p])])}<div class="filter-actions"><button class="button" type="submit">Zoeken</button>${button(_t('Selectie exporteren'),'export-companies',true)}<span id="companySelection" role="status"></span></div></form><div class="table-wrap"><table id="platformTable"><thead><tr><th><input type="checkbox" id="selectCompanies" aria-label="Alle zichtbare bedrijven selecteren"></th><th>Bedrijf</th><th>Status</th><th>Gebruikers / pakket</th><th>Opslag</th><th>Activiteit</th><th></th></tr></thead><tbody>${result.companies.map((c,i)=>L.html`<tr data-search="${esc([c.name,c.contactEmail,c.id].join(' ').toLowerCase())}" data-status="${esc(c.status)}" data-plan="${esc(c.planKey)}"><td><input type="checkbox" data-company-select="${i}" aria-label="${esc(c.name)} selecteren"></td><td><strong>${esc(c.name)}</strong><small>${esc(c.contactEmail)}</small>${c.openTickets?L.html`<small>${c.openTickets} open supporttickets</small>`:''}</td><td>${status(c.status)}${c.trial?.enabled?L.html`<small>Proefperiode · ${esc({active:'actief',scheduled:'gepland',expired:'afgelopen'}[c.trial.status]||c.trial.status)}</small>`:''}</td><td>${c.activeUsers}${c.seatLimit?' / '+c.seatLimit:''}<small>${esc(c.planKey)} · ${c.pendingInvites} uitnodigingen</small></td><td>${bytes(c.usedBytes)}<small>${c.fileQuotaBytes?Math.round(c.usedBytes/c.fileQuotaBytes*100)+_t('% gebruikt'):_t('Geen opslagruimte')}</small></td><td>${esc(clock(c.lastActivityAt))}</td><td><div class="row-actions">${button(_t('Dossier'),'open-dossier',true,`data-id="${esc(c.id)}"`)}${button(_t('Beheren'),'platform-edit',true,`data-index="${i}"`)}</div></td></tr>`).join('')}<tr class="filter-empty" data-filter-empty hidden><td colspan="7">Geen bedrijven gevonden. Pas je zoekopdracht aan en kies Zoeken.</td></tr></tbody></table></div>`),bind(){
      bindMailStatus(ctx,null);
      const table=$('#platformTable'),selected=()=>[...table.querySelectorAll('[data-company-select]:checked')].map(e=>result.companies[Number(e.dataset.companySelect)]);
      const update=()=>{const visible=[...table.querySelectorAll('tbody tr[data-search]:not([hidden]) [data-company-select]')],checked=visible.filter(n=>n.checked).length,all=$('#selectCompanies');all.checked=visible.length>0&&checked===visible.length;all.indeterminate=checked>0&&checked<visible.length;all.disabled=!visible.length;table.querySelectorAll('[data-company-select]').forEach(n=>n.closest('tr').classList.toggle('is-selected',n.checked));$('#companySelection').textContent=L.text`${visible.length} zichtbaar · ${selected().length} geselecteerd`;document.querySelector('[data-action=export-companies]').disabled=!selected().length;};
      bindServerFilter(ctx,'#companyFilters',[['#field-companySearch','q'],['#field-companyStatus','status'],['#field-companyPlan','plan']]);
      tableFilter(table,[['#field-companySearch','search'],['#field-companyStatus','status'],['#field-companyPlan','plan']],update);
      table.addEventListener('change',update);$('#selectCompanies').addEventListener('change',e=>{table.querySelectorAll('tbody tr:not([hidden]) [data-company-select]').forEach(n=>n.checked=e.target.checked);update();});
      bindAction('platform-create',()=>ctx.newCompany(true));bindAction('platform-edit',(_,n)=>ctx.platformCompanyDialog(result.companies[Number(n.dataset.index)]));bindAction('open-dossier',(_,n)=>route(ctx,'dossier',n.dataset.id));
      bindAction('export-companies',()=>{const rows=selected();if(!rows.length)throw Error(_t('Selecteer eerst één of meer bedrijven.'));download('CWS-bedrijven.csv',[[_t('Bedrijf'),_t('Contact'),_t('Status'),_t('Pakket'),_t('Gebruikers'),_t('Gebruikerslimiet'),_t('Opslag bytes'),_t('Laatste activiteit')],...rows.map(c=>[c.name,c.contactEmail,c.status,c.planKey,c.activeUsers,c.seatLimit,c.usedBytes,c.lastActivityAt])]);});
    }};
  }
  async function dossier(ctx){
    const {api,esc,heading,panel,button,field,select,bindAction,status,date}=ctx,id=new URLSearchParams(location.search).get('companyId');
    if(!id)return platform(ctx);
    const data=await api('/api/platform?companyId='+encodeURIComponent(id)),c=data.company,section=new URLSearchParams(location.search).get('section')||'overzicht';
    const tabs=[['overzicht',_t('Overzicht')],['gebruikers',_t('Gebruikers')],['modules',_t('Modules en abonnement')],['gebruik',_t('Gebruik')],['support',_t('Support')],['historie',_t('Historie')]];
    let body='',bind=()=>{};
    if(section==='overzicht'){
      const contacts=data.administration.contacts||[];
      body=L.html`<div class="grid two">${panel(_t('Organisatie'),_t('Bedrijfsgegevens en laatste activiteit.'),L.html`<div class="panel-body"><dl class="definition"><dt>Bedrijfsstatus</dt><dd>${status(c.status)}</dd><dt>Contactadres</dt><dd>${esc(c.contactEmail)}</dd><dt>Aangemaakt</dt><dd>${date(c.createdAt)}</dd><dt>Laatste opslag</dt><dd>${esc(clock(data.state?.updated_at))}</dd><dt>Opgeslagen door</dt><dd>${esc(data.state?.updated_by||'—')}</dd><dt>Versie</dt><dd>${esc(data.state?.version||'—')}</dd></dl>${button(_t('Toegang en pakket beheren'),'dossier-edit',true)}</div>`)}${panel(_t('Interne beheernotities'),_t('Alleen zichtbaar voor platformbeheerders.'),L.html`<form id="adminNotesForm" class="panel-body">${textArea(esc,'notes',_t('Notities'),data.administration.notes)}<div class="form-footer"><button class="button" type="submit">Notities opslaan</button></div><p class="muted">${data.administration.updatedAt?_t('Laatst gewijzigd: ')+esc(clock(data.administration.updatedAt)):''}</p></form>`)}</div>`+
        panel(_t('Contactpersonen'),_t('Bewaar project- en administratiecontacten bij dit bedrijf.'),L.html`<form id="contactsForm" class="panel-body"><div id="contactRows">${contacts.map((x,i)=>contactRow(ctx,x,i)).join('')}</div><div class="actions">${button(_t('Contactpersoon toevoegen'),'add-contact',true)}<button class="button" type="submit">Contactpersonen opslaan</button></div></form>`);
      bind=()=>{bindAction('dossier-edit',()=>ctx.platformCompanyDialog(c));$('#adminNotesForm').addEventListener('submit',async e=>{e.preventDefault();await saveForm(ctx,e.currentTarget,()=>api('/api/platform',{method:'PATCH',body:{companyId:id,administration:{notes:new FormData(e.currentTarget).get('notes')}}}),_t('Notities opgeslagen.'));});let counter=contacts.length;bindAction('add-contact',()=>{$('#contactRows').insertAdjacentHTML('beforeend',contactRow(ctx,{},counter++));});$('#contactRows').addEventListener('click',e=>{const b=e.target.closest('[data-remove-contact]');if(b)b.closest('.contact-row').remove();});$('#contactsForm').addEventListener('submit',async e=>{e.preventDefault();const rows=[...$('#contactRows').querySelectorAll('.contact-row')].map(row=>Object.fromEntries([...row.querySelectorAll('input')].map(i=>[i.dataset.contactKey,i.value])));await saveForm(ctx,e.currentTarget,()=>api('/api/platform',{method:'PATCH',body:{companyId:id,administration:{contacts:rows}}}),_t('Contactpersonen opgeslagen.'));});};
    }else if(section==='gebruikers'){
      body=panel(_t('Gebruikers'),L.text`${data.users.filter(u=>u.active).length} actieve gebruikers in ${c.name}.`,usersTable(ctx,data.users,id))+panel(_t('Uitnodigingen'),_t('Toegang ontstaat pas na acceptatie van de uitnodiging.'),L.html`<div class="table-wrap"><table><thead><tr><th>Naam</th><th>Rol</th><th>Status</th><th>Geldig tot</th><th></th></tr></thead><tbody>${data.invitations.map(i=>L.html`<tr><td>${esc(i.display_name)}<small>${esc(i.email)}</small></td><td>${esc(ctx.labels[i.role]||i.role)}</td><td>${status(i.status)}</td><td>${date(i.expires_at)}</td><td>${Number(i.initial_owner)&&i.status==='pending'?button(_t('Uitnodigingslink vernieuwen'),'reissue-owner',true):''}</td></tr>`).join('')||L.html('<tr><td colspan="4">Geen uitnodigingen.</td></tr>')}</tbody></table></div>`);
      bind=()=>{bindAction('central-user',(_,n)=>centralMemberDialog(ctx,{...data.users[Number(n.dataset.index)],companyId:id,companyName:c.name}));bindAction('reissue-owner',async()=>{const r=await api('/api/platform',{method:'POST',body:{action:'reissue-owner',companyId:id}});await ctx.render();ctx.showInvite(r);});};
    }else if(section==='modules'){
      body=panel(_t('Modules en abonnement'),_t('Pakketinstellingen en proefperiode blijven afzonderlijk van betalingen.'),L.html`<div class="panel-body"><dl class="definition"><dt>Pakket</dt><dd>${esc(c.planKey)}</dd><dt>Gebruikersplaatsen</dt><dd>${c.seatLimit||_t('Niet begrensd')}</dd><dt>Betaalstatus</dt><dd>${status(c.billingStatus)}</dd><dt>Betaalde toegang tot</dt><dd>${date(c.accessUntil)}</dd><dt>Proefperiode</dt><dd>${c.trial?.enabled?esc({active:_t('Actief'),scheduled:_t('Gepland'),expired:_t('Afgelopen')}[c.trial.status]||c.trial.status):_t('Niet ingesteld')}</dd><dt>Begin proefperiode</dt><dd>${date(c.trial?.startsAt)}</dd><dt>Einde proefperiode</dt><dd>${date(c.trial?.endsAt)}</dd></dl>${ctx.companyModules(c)}<div class="actions">${button(_t('Toegang en pakket beheren'),'dossier-edit',true)}<a class="button secondary" href="?tab=betalingen&amp;companyId=${encodeURIComponent(id)}">Betaalbeheer openen</a></div></div>`);bind=()=>bindAction('dossier-edit',()=>ctx.platformCompanyDialog(c));
    }else if(section==='gebruik'){
      body=usagePanel(ctx,c,data.usage);bind=()=>bindAction('export-usage',()=>download(`CWS-gebruik-${c.slug}.csv`,[[_t('Categorie'),_t('Bestanden'),_t('Bytes')],...data.usage.categories.map(x=>[x.name,x.fileCount,x.usedBytes]),[_t('Totaal'),data.usage.fileCount,data.usage.usedBytes]]));
    }else if(section==='support'){
      const [support,permissions]=await Promise.all([api('/api/support?companyId='+encodeURIComponent(id)),api('/api/support-sessions?companyId='+encodeURIComponent(id))]);
      body=panel(_t('Supporttickets'),L.text`Ondersteuning voor ${c.name}.`,supportTable(ctx,support.tickets),button(_t('Ticket toevoegen'),'new-ticket',true))+
        panel(_t('Alleen-lezen-supportsessie'),_t('Een bedrijfsbeheerder moet eerst expliciet toestemming geven.'),L.html`<div class="panel-body"><p>Een sessie duurt maximaal 30 minuten. Alle wijzigingen zijn aan de serverkant geblokkeerd en de reden wordt in de historie vastgelegd.</p>${permissions.consents.filter(g=>!g.revoked_at&&Date.parse(g.expires_at)>Date.now()).map(g=>L.html`<article class="consent-card"><strong>${esc(g.reason)}</strong><p>${esc(g.granted_by)} · geldig tot ${esc(clock(g.expires_at))}</p>${button(_t('Supportsessie starten'),'start-support',true,`data-consent="${esc(g.id)}"`)}</article>`).join('')||L.html('<p class="muted">Er is geen geldige toestemming. De bedrijfsbeheerder kan die geven bij Support in de eigen omgeving.</p>')}</div>`);
      bind=()=>{bindAction('new-ticket',()=>ticketDialog(ctx,id));bindTickets(ctx);bindAction('start-support',(_,n)=>ctx.dialog(_t('Alleen-lezen-supportsessie'),L.html`${field('reason',_t('Reden voor deze sessie'),'','text','required maxlength=2000')}<p>Je opent ${esc(c.name)} als lezer. De sessie eindigt na maximaal 30 minuten.</p>`,async v=>{await api('/api/support-sessions',{method:'POST',body:{action:'start',companyId:id,consentId:n.dataset.consent,reason:v.reason,confirm:'READ_ONLY'}});location.href='/beheer/';},_t('Alleen lezen starten')));};
    }else{
      body=panel(_t('Beheergeschiedenis'),_t('De laatste 100 vastgelegde handelingen voor dit bedrijf.'),L.html`<div class="filter-bar">${field('historySearch',_t('Zoek handeling of gebruiker'),'','search')}</div><div class="table-wrap"><table id="historyTable"><thead><tr><th>Moment</th><th>Handeling</th><th>Gebruiker</th><th>Details</th></tr></thead><tbody>${data.history.map(h=>L.html`<tr data-search="${esc([h.action,h.actor_email,h.entity_id].join(' ').toLowerCase())}"><td>${esc(clock(h.created_at))}</td><td>${esc(h.action)}<small>${esc(h.entity_type||'')} · ${esc(h.entity_id||'')}</small></td><td>${esc(h.actor_email)}</td><td><details><summary>Wijzigingen bekijken</summary><pre class="preformatted">${esc(JSON.stringify(h.metadata,null,2))}</pre></details></td></tr>`).join('')}</tbody></table></div>`);bind=()=>tableFilter($('#historyTable'),[['#field-historySearch','search']]);
    }
    return {html:heading(c.name,_t('Bedrijfsdossier · ')+c.contactEmail,button(_t('Alle bedrijven'),'back-platform',true))+L.html`<nav class="detail-tabs" aria-label="Bedrijfsdossier">${tabs.map(([key,label])=>L.html`<button type="button" data-section="${key}" class="${section===key?'active':''}" aria-current="${section===key?'page':'false'}">${label}</button>`).join('')}</nav>`+body,bind(){bind();bindAction('back-platform',()=>route(ctx,'platform'));document.querySelectorAll('[data-section]').forEach(b=>b.addEventListener('click',()=>route(ctx,'dossier',id,b.dataset.section)));}};
  }
  function contactRow(ctx,c,i){return L.html`<div class="contact-row"><div class="form-grid">${[['name',_t('Naam')],['email',_t('E-mailadres')],['phone',_t('Telefoon')],['role',_t('Functie')]].map(([key,label])=>L.html`<div class="field"><label for="contact-${i}-${key}">${label}</label><input id="contact-${i}-${key}" data-contact-key="${key}" type="${key==='email'?'email':'text'}" value="${ctx.esc(c[key]||'')}" maxlength="${key==='name'?140:200}"${key==='name'?' required':''}></div>`).join('')}</div><button type="button" class="button secondary" data-remove-contact>Contactpersoon verwijderen</button></div>`;}
  async function saveForm(ctx,form,fn,message){const b=form.querySelector('button[type=submit]');if(b)b.disabled=true;try{await fn();ctx.toast(message);}catch(e){ctx.toast(e.message);}finally{if(b)b.disabled=false;}}
  function usagePanel(ctx,c,usage){const pct=c.fileQuotaBytes?usage.usedBytes/c.fileQuotaBytes*100:usage.usedBytes?100:0;return (pct>=80?L.html`<div class="banner warning"><strong>Opslag bijna vol</strong><p>${Math.round(pct)}% van de ingestelde ruimte is gebruikt. Bespreek de ruimte of ruim overbodige bestanden op.</p></div>`:'')+ctx.panel(_t('Opslaggebruik'),c.name,L.html`<div class="panel-body"><div class="usage-summary"><strong>${bytes(usage.usedBytes)}</strong><span>van ${bytes(c.fileQuotaBytes)}</span></div><meter min="0" max="100" value="${Math.min(100,pct)}" aria-label="Gebruikte opslag"></meter><dl class="definition"><dt>Bestanden</dt><dd>${usage.fileCount}</dd><dt>Laatste upload</dt><dd>${ctx.esc(clock(usage.lastUploadAt))}</dd></dl><div class="usage-categories">${usage.categories.map(x=>L.html`<div><span>${ctx.esc(x.name)}</span><strong>${bytes(x.usedBytes)}</strong><small>${x.fileCount} bestanden</small></div>`).join('')||L.html('<p>Er zijn nog geen bestanden.</p>')}</div>${ctx.button(_t('Gebruik exporteren'),'export-usage',true)}</div>`);}
  function usersTable(ctx,users,companyId=''){return L.html`<div class="table-wrap"><table id="usersTable"><thead><tr><th>Medewerker</th>${companyId?'':L.html('<th>Bedrijf</th>')}<th>Rol</th><th>Status</th><th>Afdelingen</th><th>Laatste activiteit</th><th></th></tr></thead><tbody>${users.map((u,i)=>L.html`<tr data-search="${ctx.esc([u.email,u.displayName,u.companyName].join(' ').toLowerCase())}" data-role="${ctx.esc(u.role)}" data-active="${u.active?'1':'0'}"><td><strong>${ctx.esc(u.displayName||u.display_name||u.email)}</strong><small>${ctx.esc(u.email)}</small></td>${companyId?'':L.html`<td>${ctx.esc(u.companyName)}</td>`}<td>${ctx.esc(ctx.labels[u.role]||u.role)}</td><td>${ctx.status(u.active?'active':'paused')}</td><td>${ctx.esc(u.departmentIds?.join(', ')||_t('Alle / niet van toepassing'))}</td><td>${ctx.esc(clock(u.lastSeenAt))}</td><td>${ctx.button(_t('Lidmaatschap'),'central-user',true,`data-index="${i}"`)}</td></tr>`).join('')}</tbody></table></div>`;}
  async function centralUsers(ctx){
    const {api,heading,panel,field,select,roles}=ctx,query=filterQuery(['q','role','active']),data=await api('/api/platform-users?'+query);
    return {html:heading(_t('Centrale gebruikers'),_t('Vind één persoon en beheer elk bedrijfslidmaatschap afzonderlijk.'))+panel(_t('Gebruikers over alle bedrijven'),L.text`${data.users.length} lidmaatschappen${data.hasMore?_t(' · eerste 1.000 resultaten, zoek verder met de filters'):''}`,L.html`<form id="centralFilters" class="filter-bar">${field('centralSearch',_t('Zoek naam, e-mail of bedrijf'),query.get('q')||'','search')}${select('centralRole',_t('Rol'),query.get('role')||'',[['',_t('Alle rollen')],...roles])}${select('centralActive',_t('Status'),query.get('active')||'',[['',_t('Alle statussen')],['1',_t('Actief')],['0',_t('Gepauzeerd')]])}<button class="button" type="submit">Zoeken</button></form>`+usersTable(ctx,data.users)),bind(){tableFilter($('#usersTable'),[['#field-centralSearch','search'],['#field-centralRole','role'],['#field-centralActive','active']]);bindServerFilter(ctx,'#centralFilters',[['#field-centralSearch','q'],['#field-centralRole','role'],['#field-centralActive','active']]);ctx.bindAction('central-user',(_,n)=>centralMemberDialog(ctx,data.users[Number(n.dataset.index)]));}};
  }
  async function centralMemberDialog(ctx,user){
    const {api,esc,field,select,roles,dialog}=ctx,data=await api('/api/platform-users?email='+encodeURIComponent(user.email)+'&companyId='+encodeURIComponent(user.companyId));
    const all=await api('/api/platform-users?email='+encodeURIComponent(user.email));
    dialog(_t('Lidmaatschap beheren'),L.html`<p><strong>${esc(user.companyName)}</strong> · ${esc(user.email)}</p><p class="muted">Deze persoon heeft ${all.users.length} bedrijfslidmaatschap(pen). Een wijziging hieronder geldt alleen voor ${esc(user.companyName)}.</p><ul class="membership-list" aria-label="Alle bedrijfslidmaatschappen">${all.users.map((m,i)=>L.html`<li class="${m.companyId===user.companyId?'current':''}"><div><strong>${esc(m.companyName)}</strong><small>${esc(ctx.labels[m.role]||m.role)} · ${m.active?_t('Actief'):_t('Gepauzeerd')}</small></div>${m.companyId===user.companyId?L.html('<span class="status active">Geselecteerd</span>'):L.html`<button class="button secondary small" type="button" data-membership="${i}">Beheren</button>`}</li>`).join('')}</ul><div class="form-grid">${field('displayName',_t('Naam'),user.displayName||user.display_name,'text','required maxlength=100')}${select('role',_t('Rol'),user.role,roles)}${select('active',_t('Toegang'),user.active?'1':'0',[['1',_t('Actief')],['0',_t('Gepauzeerd')]])}<div class="field wide"><label>Afdelingen voor afdelingsplanner</label><div class="modules-grid">${data.departments.map(d=>L.html`<label class="check"><input type="checkbox" name="departmentIds" value="${esc(d.id)}"${user.departmentIds?.includes(d.id)?' checked':''}>${esc(d.name)}</label>`).join('')||L.html('<p>Geen actieve afdelingen in dit bedrijf.</p>')}</div></div></div>`,async (values,form)=>{await api('/api/platform-users',{method:'PUT',body:{companyId:user.companyId,email:user.email,displayName:values.displayName,role:values.role,active:values.active==='1',departmentIds:values.role==='afdelingsplanner'?new FormData(form).getAll('departmentIds'):[]}});await ctx.render();ctx.toast(_t('Lidmaatschap bijgewerkt.'));});
    document.querySelectorAll('[data-membership]').forEach(button=>button.addEventListener('click',()=>centralMemberDialog(ctx,all.users[Number(button.dataset.membership)]).catch(error=>ctx.toast(error.message))));
  }
  function supportTable(ctx,tickets){return L.html`<div class="table-wrap"><table id="supportTable"><thead><tr><th>Onderwerp</th><th>Bedrijf</th><th>Status</th><th>Behandelaar</th><th>Bijgewerkt</th><th></th></tr></thead><tbody>${tickets.map(t=>L.html`<tr data-search="${ctx.esc([t.subject,t.companyName,t.description].join(' ').toLowerCase())}" data-status="${ctx.esc(t.status)}"><td><strong>${ctx.esc(t.subject)}</strong><small>${ctx.esc(t.id.slice(0,8))} · ${ctx.esc({low:_t('Laag'),normal:_t('Normaal'),high:_t('Hoog')}[t.priority]||t.priority)}</small></td><td>${ctx.esc(t.companyName||'')}</td><td>${ctx.status(t.status)}</td><td>${ctx.esc(t.assigneeEmail||_t('Nog niet toegewezen'))}</td><td>${ctx.esc(clock(t.updatedAt))}</td><td>${ctx.button(_t('Ticket openen'),'open-ticket',true,`data-id="${ctx.esc(t.id)}"`)}</td></tr>`).join('')||L.html('<tr><td colspan="6">Geen supporttickets gevonden.</td></tr>')}</tbody></table></div>`;}
  async function ticketDialog(ctx,companyId=''){
    const {api,esc,field,select,dialog}=ctx,companies=ctx.session.isPlatformAdmin?(await api('/api/platform')).companies:[];
    dialog(_t('Supportticket toevoegen'),L.html`<div class="form-grid">${ctx.session.isPlatformAdmin?select('companyId',_t('Bedrijf'),companyId,companies.map(c=>[c.id,c.name])):''}${field('subject',_t('Onderwerp'),'','text','required maxlength=200')}${select('priority',_t('Prioriteit'),'normal',[['normal',_t('Normaal')],['low',_t('Laag')],['high',_t('Hoog')]])}${textArea(esc,'description',_t('Omschrijving'))}</div>`,async values=>{if(!values.description.trim())throw Error(_t('Vul de omschrijving in.'));await api('/api/support',{method:'POST',body:values});await ctx.render();ctx.toast(_t('Supportticket opgeslagen.'));},_t('Ticket aanmaken'));
  }
  function bindTickets(ctx){ctx.bindAction('open-ticket',async(_,n)=>{const r=await ctx.api('/api/support?id='+encodeURIComponent(n.dataset.id)),t=r.ticket;ctx.dialog(t.subject,L.html`<p class="muted">${ctx.esc(t.companyName)} · ${ctx.esc(t.createdBy)} · ${ctx.esc(clock(t.createdAt))}</p><p class="preformatted">${ctx.esc(t.description)}</p><div class="ticket-notes">${r.notes.map(x=>L.html`<article><strong>${ctx.esc(x.created_by)}${x.internal?_t(' · Interne notitie'):''}</strong><small>${ctx.esc(clock(x.created_at))}</small><p class="preformatted">${ctx.esc(x.body)}</p></article>`).join('')||L.html('<p class="muted">Nog geen reacties.</p>')}</div><div class="form-grid">${r.isPlatformAdmin?ctx.select('status',_t('Status'),t.status,[['open',_t('Openstaand')],['in_progress',_t('In behandeling')],['waiting',_t('Wacht op klant')],['resolved',_t('Afgerond')]])+ctx.field('assigneeEmail',_t('E-mailadres behandelaar'),t.assigneeEmail,'email'):''}${textArea(ctx.esc,'note',r.isPlatformAdmin?_t('Reactie of interne notitie'):_t('Reactie'))}${r.isPlatformAdmin?L.html('<label class="check"><input type="checkbox" name="internal" checked> Interne notitie (onzichtbaar voor het bedrijf)</label>'):''}</div>`,async(values,form)=>{await ctx.api('/api/support',{method:'PATCH',body:{id:t.id,note:values.note,...(r.isPlatformAdmin?{status:values.status,assigneeEmail:values.assigneeEmail,internal:form.elements.internal.checked}:{})}});await ctx.render();ctx.toast(_t('Supportticket bijgewerkt.'));});});}
  function supportAccess(ctx,data){
    const states={active:_t('Actieve supportsessie'),ended:_t('Supportsessie beëindigd'),revoked:_t('Toestemming ingetrokken'),expired:_t('Supportsessie verlopen')};
    const sessions=(data.sessions||[]).map(session=>{
      const state=session.status==='active'&&Date.parse(session.expiresAt)<=Date.now()?'expired':session.status;
      return L.html`<article class="consent-card" data-support-session="${ctx.esc(session.id)}" data-support-status="${ctx.esc(state)}"><strong>${ctx.esc(states[state]||states.expired)}</strong><p>${ctx.esc(session.actorEmail)} · ${ctx.esc(session.companyName||ctx.company.name)}</p><p>${ctx.esc(session.reason)}</p><small>${_t('Gestart')}: ${ctx.esc(clock(session.startedAt))} · ${_t('Geldig tot')}: ${ctx.esc(clock(session.expiresAt))}${session.endedAt?L.html` · ${_t('Beëindigd')}: ${ctx.esc(clock(session.endedAt))}`:''}</small>${state==='active'?ctx.button(_t('Meekijken stoppen'),'revoke-support',true,`data-id="${ctx.esc(session.consentId)}"`):''}</article>`;
    }).join('');
    return L.html`<div class="panel-body" id="supportAccess"><p>De platformbeheerder krijgt maximaal 30 minuten per sessie om mee te kijken. Gegevens kunnen in een supportsessie niet worden gewijzigd. Je kunt je toestemming op ieder moment intrekken.</p><p>${_t('Support ziet dezelfde bedrijfsgegevens als lezer, geen live beeld van je scherm.')}</p><div class="actions">${ctx.button(_t('Tijdelijk toestemming geven'),'grant-support',true)}${ctx.button(_t('Supportstatus vernieuwen'),'refresh-support',true)}</div><h3>${_t('Wie kijkt mee?')}</h3><div class="consent-list" id="supportSessions">${sessions||L.html`<p>${_t('Er zijn nog geen supportsessies.')}</p>`}</div><h3>${_t('Verleende toestemmingen')}</h3><div class="consent-list">${data.consents.map(g=>L.html`<article class="consent-card"><strong>${ctx.esc(g.reason)}</strong><p>${ctx.esc(g.granted_by)} · geldig tot ${ctx.esc(clock(g.expires_at))}${g.revoked_at?_t(' · Ingetrokken'):''}</p>${!g.revoked_at&&Date.parse(g.expires_at)>Date.now()?ctx.button(_t('Toestemming intrekken'),'revoke-support',true,`data-id="${ctx.esc(g.id)}"`):''}</article>`).join('')}</div></div>`;
  }
  async function support(ctx){
    const query=filterQuery(['q','status']),r=await ctx.api('/api/support?'+query),platform=ctx.session.isPlatformAdmin;
    let consent={consents:[],sessions:[]};if(ctx.company?.role==='admin')consent=await ctx.api('/api/support-sessions');
    return {html:ctx.heading(_t('Support'),platform?_t('Behandel vragen met de juiste bedrijfscontext.'):_t('Vragen en ondersteuning voor je bedrijfsomgeving.'),ctx.button(_t('Supportticket toevoegen'),'new-ticket'))+ctx.panel(_t('Supporttickets'),r.hasMore?_t('Eerste 500 tickets. Zoek verder met de filters.'):_t('Reacties en status blijven bij het betreffende bedrijf.'),L.html`<form id="supportFilters" class="filter-bar">${ctx.field('supportSearch',_t('Zoek ticket of bedrijf'),query.get('q')||'','search')}${ctx.select('supportStatus',_t('Status'),query.get('status')||'',[['',_t('Alle statussen')],['open',_t('Openstaand')],['in_progress',_t('In behandeling')],['waiting',_t('Wacht op klant')],['resolved',_t('Afgerond')]])}<button class="button" type="submit">Zoeken</button></form>`+supportTable(ctx,r.tickets))+(ctx.company?.role==='admin'?ctx.panel(_t('Tijdelijke supporttoegang'),_t('Alleen een bedrijfsbeheerder kan alleen-lezen-toegang verlenen.'),supportAccess(ctx,consent)):''),bind(){bindTickets(ctx);bindServerFilter(ctx,'#supportFilters',[['#field-supportSearch','q'],['#field-supportStatus','status']]);tableFilter($('#supportTable'),[['#field-supportSearch','search'],['#field-supportStatus','status']]);ctx.bindAction('new-ticket',()=>ticketDialog(ctx));ctx.bindAction('refresh-support',()=>ctx.render());ctx.bindAction('grant-support',()=>ctx.dialog(_t('Tijdelijke supporttoegang'),L.html`${ctx.field('reason',_t('Waarvoor mag support meekijken?'),'','text','required maxlength=2000')}${ctx.select('minutes',_t('Toestemming geldig voor'),'60',[['30',_t('30 minuten')],['60',_t('1 uur')],['120',_t('2 uur')],['1440',_t('24 uur')]])}${ctx.field('confirmation',L.text`Typ TOESTEMMING ${ctx.company.name}`,'','text','required')}<label class="check"><input name="confirmed" type="checkbox" required> Ik geef tijdelijk toestemming om deze bedrijfsomgeving alleen te lezen.</label>`,async values=>{await ctx.api('/api/support-sessions',{method:'POST',body:{action:'grant',reason:values.reason,minutes:Number(values.minutes),confirmation:values.confirmation,confirmed:values.confirmed==='on'}});await ctx.render();ctx.toast(_t('Tijdelijke toestemming vastgelegd.'));},_t('Toestemming vastleggen')));ctx.bindAction('revoke-support',async(_,n)=>{await ctx.api('/api/support-sessions',{method:'POST',body:{action:'revoke',id:n.dataset.id}});await ctx.render();ctx.toast(_t('Toestemming ingetrokken. Actieve sessies hebben geen toegang meer.'));});}};
  }
  window.CWSAdmin={platform,dossier,centralUsers,support,usagePanel,download};
})();
