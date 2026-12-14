(() => {
  const languages={
    nl:['Afdrukvoorbeeld','Papier','Liggend','Staand','Zichtbare regels','Geselecteerde cellen','Opmerkingen','Afdrukken','Sluiten','Kolommen','Kies ten minste één kolom.','Geen zichtbare regels','Schaal','Kleuren','Alle groepen','Groep'],
    en:['Print preview','Paper','Landscape','Portrait','Visible rows','Selected cells','Comments','Print','Close','Columns','Choose at least one column.','No visible rows','Scale','Colours','All groups','Group'],
    de:['Druckvorschau','Papier','Querformat','Hochformat','Sichtbare Zeilen','Ausgewählte Zellen','Kommentare','Drucken','Schließen','Spalten','Mindestens eine Spalte auswählen.','Keine sichtbaren Zeilen','Maßstab','Farben','Alle Gruppen','Gruppe']
  };
  const escape=value=>String(value??'').replace(/[<>"'&]/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[c]));
  window.CWSFreeBoardPrint=function({board,filtered,selection,picked,display,company,checkAccess}){
    const lang=window.CWSLocale?.get?.()||'nl', l=languages[lang]||languages.nl;
    const snapshot=structuredClone(board.document),{columns,rows,merges=[],groupColumns=[]}=snapshot,dialog=document.createElement('dialog');
    const fields=window.CWSBoardFields,readStyle=fields.styleReader(snapshot,display);
    const brand=window.UI?.companyPrintInfo?.()||{};
    const logoTag=value=>'<img alt="" src="'+escape(value||'/assets/website/cws-logo.svg')+'">';
    let logo=logoTag(brand.logo),ready=!brand.resolveLogo,version=0;
    const groupKeys=groupColumns.filter(id=>columns.some(col=>col.id===id));
    const group=row=>groupKeys.map(key=>display(row,key)||'—').join(' / ');
    const printedAt=new Date().toLocaleDateString(lang,{day:'2-digit',month:'2-digit',year:'numeric'}),selectedNames=new Set(columns.map(c=>c.id));
    dialog.className='pb-output';dialog.setAttribute('aria-label',l[0]);
    dialog.innerHTML='<header><h2>'+l[0]+'</h2><button data-close>'+l[8]+'</button></header><form><label>'+l[1]+' <select name="paper"><option>A4</option><option selected>A3</option><option>A2</option></select></label><select aria-label="'+l[1]+'" name="direction"><option value="landscape">'+l[2]+'</option><option value="portrait">'+l[3]+'</option></select><label>'+l[12]+' <select name="scale"><option value="80">80%</option><option value="100" selected>100%</option><option value="120">120%</option></select></label><select name="scope" aria-label="'+l[4]+'"><option value="visible">'+l[4]+'</option><option value="selection">'+l[5]+'</option></select><label><input name="notes" type="checkbox" checked> '+l[6]+'</label><label><input name="colours" type="checkbox" checked> '+l[13]+'</label><select name="group" aria-label="'+l[15]+'" hidden></select><details><summary>'+l[9]+'</summary><div data-cols></div></details><button type="button" data-print>'+l[7]+'</button></form><p role="status"></p><iframe title="'+l[0]+'"></iframe>';
    document.body.append(dialog);dialog.showModal();dialog.onclose=()=>dialog.remove();dialog.querySelector('[data-close]').onclick=()=>dialog.close();
    const form=dialog.querySelector('form'),frame=dialog.querySelector('iframe'),print=dialog.querySelector('[data-print]'),status=dialog.querySelector('[role=status]');
    form.onsubmit=e=>e.preventDefault();
    columns.forEach(col=>{const label=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.checked=true;
      input.onchange=()=>{if(input.checked)selectedNames.add(col.id);else selectedNames.delete(col.id);};label.append(input,' '+col.name);dialog.querySelector('[data-cols]').append(label);});
    function render(){
      const generation=++version;
      print.disabled=true;
      if(!ready)return;
      const selected=form.elements.scope.value==='selection';
      const sparse=selected&&picked?.size>0,selectedRows=new Set(),selectedCols=new Set();
      if(sparse)for(const id of picked){
        const [row,col]=JSON.parse(id);
        if(filtered.has(row)&&selectedNames.has(col)){selectedRows.add(row);selectedCols.add(col);}
      }
      const [r0,c0,r1,c1]=selection;
      const cs=columns.filter((col,i)=>selectedNames.has(col.id)&&(!selected||(sparse?selectedCols.has(col.id):i>=c0&&i<=c1)));
      const eligible=rows.filter((row,i)=>filtered.has(row.id)&&(!selected||(sparse?selectedRows.has(row.id):i>=r0&&i<=r1)));
      const groupSelect=form.elements.group,previous=groupSelect.value;
      const grouping=!sparse&&groupKeys.length>0&&groupKeys.every(id=>cs.some(col=>col.id===id));
      const names=grouping?[...new Set(eligible.map(group))]:[];
      groupSelect.hidden=!grouping;
      groupSelect.replaceChildren(new Option(l[14],''),...names.map(name=>new Option(name,name)));
      if(names.includes(previous))groupSelect.value=previous;
      const rs=eligible.filter(row=>!groupSelect.value||group(row)===groupSelect.value);
      const mergeMap=new Map(),skip=new Set(),key=(r,c)=>JSON.stringify([r,c]);
      if(!sparse)for(const m of merges){
        const rr=rs.filter(r=>m.rows.includes(r.id)),cc=cs.filter(c=>m.columns.includes(c.id));if(!rr.length||!cc.length)continue;
        // As in the grid, filtering through a merge exposes the remaining rows separately.
        if(rr.length!==m.rows.length)continue;
        // A merge must never restore the value or comment of an excluded anchor.
        if(rr[0].id!==m.rows[0]||cc[0].id!==m.columns[0])continue;
        const first=key(rr[0].id,cc[0].id),anchor=rr[0];
        mergeMap.set(first,{row:anchor,columnId:m.columns[0],height:rr.length,width:cc.length});
        for(const row of rr)for(const col of cc){const id=key(row.id,col.id);if(id!==first)skip.add(id);}
      }
      const filename=board.name+' – '+printedAt;
      function cell(row,col){
        const id=key(row.id,col.id);if(skip.has(id))return '';
        if(sparse&&!picked.has(id))return '<td></td>';
        const merged=mergeMap.get(id),sourceRow=merged?.row||row,columnId=merged?.columnId||col.id;
        const v=sourceRow.cells?.[columnId],style=readStyle(sourceRow,columnId);
        const visual=fields.styleCss(style,{colours:form.elements.colours.checked});
        return '<td style="'+visual+'" rowspan="'+(merged?.height||1)+'" colspan="'+(merged?.width||1)+'">'+escape(display(sourceRow,columnId))+(form.elements.notes.checked&&v?.comment?'<small>'+escape(v.comment)+'</small>':'')+'</td>';
      }
      const widths=cs.map(col=>Math.min(800,Math.max(50,Number(col.width)||140)));
      const total=widths.reduce((sum,width)=>sum+width,0);
      const colgroup='<colgroup>'+widths.map(width=>'<col style="width:'+100*width/total+'%">').join('')+'</colgroup>';
      const ok=cs.length&&rs.length;
      print.disabled=true;status.textContent=!cs.length?l[10]:!rs.length?l[11]:'';
      frame.onload=()=>{if(version===generation)print.disabled=!ok;};
      // Chromium silently falls back to US Letter when passed a named A2 size.
      const paper=form.elements.paper.value,landscape=form.elements.direction.value==='landscape';
      const size=paper==='A2'?(landscape?'594mm 420mm':'420mm 594mm'):paper+' '+form.elements.direction.value;
      const body=rs.map(r=>{
        const height=Number.isFinite(r.height)?' style="height:'+Math.max(24,Math.min(240,r.height))+'px"':'';
        return '<tr'+height+'>'+cs.map(c=>cell(r,c)).join('')+'</tr>';
      }).join('');
      frame.srcdoc='<!doctype html><html lang="'+escape(lang)+'"><head><meta charset="utf-8"><title>'+escape(filename)+'</title><style>@font-face{font-family:"Open Sans";font-weight:400;src:url("/assets/fonts/open-sans-regular.woff2")}@font-face{font-family:"Open Sans";font-weight:700;src:url("/assets/fonts/open-sans-bold.woff2")}@page{font-family:"Open Sans",Arial,sans-serif;size:'+size+';margin:12mm;font-size:8pt;color:#405f80;@bottom-right{content:counter(page) " / " counter(pages)}}*{box-sizing:border-box}body{font:'+Number(form.elements.scale.value)/10+'pt Arial,"Open Sans",sans-serif;color:#142b44}table{width:100%;border-collapse:collapse;table-layout:fixed}td,th{border:1px solid #aebdcc;padding:5px;text-align:left;overflow-wrap:anywhere;white-space:pre-wrap;vertical-align:top}thead{display:table-header-group}thead td{border:0;border-bottom:2px solid #23568a;font-size:12pt}th{background:white;color:#174e83;border-bottom:2px solid #176be8}thead img{height:9mm;max-width:45mm;vertical-align:middle;object-fit:contain;margin-right:4mm}small{display:block;color:#444;margin-top:.3em}tr{break-inside:avoid}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}</style></head><body><table>'+colgroup+'<thead><tr><td colspan="'+(cs.length||1)+'">'+logo+'<b>'+escape(board.name)+'</b> · '+[company||brand.companyName,printedAt].filter(Boolean).map(escape).join(' · ')+(groupSelect.value?' · '+escape(groupSelect.value):'')+'</td></tr><tr>'+cs.map(c=>'<th scope="col">'+escape(c.name)+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></body></html>';
    }
    form.onchange=render;
    print.onclick=async()=>{
      const printVersion=version;
      await frame.contentDocument?.fonts.ready;
      if(checkAccess && !await checkAccess())return;
      if(dialog.open && !print.disabled && printVersion===version){
        if(window.UI?.printFrame)window.UI.printFrame(frame);
        else frame.contentWindow.print();
      }
    };
    render();
    if(brand.resolveLogo)brand.resolveLogo().then(value=>{
      if(!dialog.open)return;
      logo=logoTag(value);ready=true;render();
    }).catch(error=>{status.textContent=error.message;});
    return dialog;
  };
})();
