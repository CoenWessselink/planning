(() => {
  const copy = {
    nl:['Revisievergelijking','Eerste revisie','Toegevoegd','Verwijderd','Gewijzigd','Volgorde gewijzigd','Overige gegevens','Afdrukinstellingen','Geen verschillen','Sluiten','Laden…'],
    en:['Revision comparison','First revision','Added','Removed','Changed','Order changed','Other data','Print settings','No differences','Close','Loading…'],
    de:['Revisionsvergleich','Erste Revision','Hinzugefügt','Entfernt','Geändert','Reihenfolge geändert','Weitere Daten','Druckeinstellungen','Keine Unterschiede','Schließen','Wird geladen…']
  };
  window.CWSCompareRevision=async function(doc,projectId,current,revisions){
    const labels=copy[window.CWSLocale?.get?.()]||copy.nl;
    const modal=doc.createElement('dialog'),title=doc.createElement('h2'),content=doc.createElement('section'),close=doc.createElement('button');
    modal.className='cws-revision-comparison';modal.setAttribute('aria-label',labels[0]);
    title.textContent=labels[0]+' · '+current.revNo;content.setAttribute('aria-live','polite');content.textContent=labels[10];
    close.textContent=labels[9];close.onclick=()=>modal.close();modal.onclose=()=>modal.remove();
    modal.append(title,content,close);doc.body.append(modal);modal.showModal();
    try{
      const res=await window.CWSCompany.fetch('/api/revisions?'+new URLSearchParams({projectId,changesFor:current.id}),{cache:'no-store'});
      const data=await res.json();if(!res.ok||!data.changes)throw Error(data.error||String(res.status));
      if(!modal.isConnected)return;
      content.replaceChildren();const changes=data.changes,previous=revisions.find(r=>r.id===changes.previousId);
      const note=doc.createElement('p');note.textContent=changes.previousId?(previous?.revNo||'#'+changes.previousSequence)+' → '+current.revNo:labels[1];content.append(note);
      const names=new Map([...(previous?.snapshot?.rows||[]),...(current.snapshot?.rows||[])].map(r=>[r.id,r.name||r.title||r.id]));
      const list=doc.createElement('dl');
      function group(label,values){if(!values?.length)return;const dt=doc.createElement('dt'),dd=doc.createElement('dd');dt.textContent=label;dd.textContent=values.join('\n');list.append(dt,dd);}
      const name=id=>names.get(id)||id;
      group(labels[2],changes.rows?.added?.map(name));group(labels[3],changes.rows?.removed?.map(name));
      group(labels[4],changes.rows?.edited?.map(r=>name(r.id)+' · '+r.fields.join(', ')));
      if(changes.rows?.reordered){const p=doc.createElement('p');p.textContent=labels[5];content.append(p);}
      group(labels[6],changes.snapshotFields);group(labels[7],changes.presentationFields);
      if(list.children.length)content.append(list);else if(!changes.rows?.reordered){const p=doc.createElement('p');p.textContent=labels[8];content.append(p);}
    }catch(error){content.textContent=error.message;}
  };
})();
