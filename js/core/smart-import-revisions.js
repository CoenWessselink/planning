/* Compare against the same snapshot used for the atomic import. The secondary
   plan in add-only mode is for display, never applied directly. */
(function(){
  'use strict';
  const display=v=>v==null?'—':typeof v==='object'?JSON.stringify(v):String(v);
  function node(parent,tag,value){
    const x=document.createElement(tag);if(value!=null)x.textContent=value;parent.append(x);return x;
  }
  function mount({dialog,session:s,cw,fieldLabel,render}){
    const main=dialog.querySelector('main'),plan=s.comparison||s.plan;
    if(!plan||s.target==='board'||!plan.items.some(i=>i.existing&&['projects','tasks'].includes(i.target))&&!plan.vanished?.some(i=>['projects','tasks'].includes(i.target)))return;
    const changes=plan.items.filter(i=>i.revision&&i.action==='update');
    const conflicts=changes.filter(i=>i.revision.conflicts.length);
    const same=plan.items.filter(i=>i.existing&&i.action==='skip'&&!i.issues.length&&['projects','tasks'].includes(i.target)).length;
    const section=document.createElement('section');section.dataset.siRevision='';section.className='si-revision';
    node(section,'strong',cw('Verschillen met je planning','Changes to your schedule','Unterschiede zu Ihrem Terminplan'));
    const added=plan.items.filter(i=>i.action==='add'&&['projects','tasks'].includes(i.target)).length;
    const missing=(plan.vanished||[]).filter(i=>['projects','tasks'].includes(i.target)).length;
    const counters=[
      [added,cw('nieuw','new','neu')],[changes.length,cw('gewijzigd','changed','geändert')],
      [same,cw('ongewijzigd','unchanged','unverändert')],[missing,cw('ontbrekend, blijft behouden','missing, retained','fehlend, bleiben erhalten')]
    ];
    node(section,'p',counters.map(([n,label])=>n+' '+label).join(' · '));
    if(!plan.ok)node(section,'p',cw('Voorlopige vergelijking. Los eerst de meldingen op.','Provisional comparison. Resolve warnings first.','Vorläufiger Vergleich. Zuerst die Hinweise prüfen.'));
    if(s.comparison){
      node(section,'p',cw('Alleen nieuwe regels worden toegevoegd. Bestaande regels blijven zoals ze zijn.','Only new rows will be added. Existing rows will stay as they are.','Nur neue Zeilen werden hinzugefügt. Bestehende bleiben unverändert.'));
      if(changes.length||!plan.ok){
        const button=node(section,'button',cw('Ook wijzigingen beoordelen','Review updates too','Auch Änderungen prüfen'));
        button.type='button';button.dataset.siReviewChanges='';
        button.onclick=()=>{s.mode='both';s.step=4;render();};
      }
    }
    const names={
      parentId:cw('Bovenliggende taak','Parent task','Übergeordneter Vorgang'),
      customFields:cw('Eigen velden','Custom fields','Eigene Felder'),
      deptHours:cw('Afdelingsuren','Department hours','Abteilungsstunden'),
      teamIds:cw('Ploegen','Teams','Teams'),
      employeeIds:cw('Medewerkers','Employees','Mitarbeiter'),
      resourceBookings:cw('Boekingen','Bookings','Buchungen'),
      resourceIds:cw('Middelen','Resources','Ressourcen')
    };
    if(changes.length){
      const details=node(section,'details');details.open=changes.length<=6||!!conflicts.length;
      node(details,'summary',cw('Huidige waarde → nieuwe waarde','Current value → new value','Aktueller Wert → neuer Wert'));
      const list=node(details,'ul');
      for(const item of changes){
        const r=item.revision,li=node(list,'li');
        node(li,'strong',r.name+' · '+item.source.sheet+' · '+item.source.row);
        for(const diff of r.changes){
          const flagged=r.conflicts.includes(diff.field);
          const line=node(li,'div',(flagged?'⚠ '+cw('Lokaal gewijzigd','Edited in CWS','In CWS bearbeitet')+' · ':'')+
            (names[diff.field]||fieldLabel(diff.field))+' · '+display(diff.before)+' → '+display(diff.after));
          if(flagged)line.className='si-warning';
        }
        if(!r.changes.length)node(li,'div',cw('Overige velden gewijzigd. Bekijk de regel hieronder.','Other fields changed. Check the row below.','Weitere Felder geändert. Zeile unten prüfen.'));
      }
    }
    if(!s.comparison&&conflicts.length){
      node(section,'p',cw('Sinds de vorige import zijn er ook in CWS waarden aangepast. Vink de betreffende rij uit om die te behouden.','Some values have been edited in CWS since the last import. Deselect the row to keep them.','Werte wurden seit dem letzten Import in CWS bearbeitet. Zeile abwählen, um sie beizubehalten.'));
      if(s.step===5){
        const label=node(section,'label'),check=node(label,'input');
        check.type='checkbox';check.dataset.siConflicts='';
        label.append(' '+cw('Ik heb de gemarkeerde wijzigingen gecontroleerd en wil ze overschrijven','I have reviewed the marked edits and want to overwrite them','Die markierten Änderungen wurden geprüft und dürfen überschrieben werden'));
        const next=dialog.querySelector('[data-si-next]'),disabled=next.disabled;
        next.disabled=true;check.onchange=()=>{next.disabled=disabled||!check.checked;};
      }
    }
    main.prepend(section);
  }
  window.CWSImportRevisions=Object.freeze({mount});
})();
