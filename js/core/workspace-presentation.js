/* Workspace presentation only: no copy of planning data and no save/mutation. */
(() => {
  'use strict';
  const L=window.CWSLocale||{t:s=>s};
  L.register?.({'Volledig scherm':{en:'Full screen',de:'Vollbild'},'Terug naar normaal':{en:'Back to normal',de:'Zurück zur normalen Ansicht'},'Venster vergroten':{en:'Expand window',de:'Fenster vergrößern'},'Venster verkleinen':{en:'Restore window',de:'Fenster verkleinern'}});
  const t=s=>L.t(s),frame=document.getElementById('appFrame');
  if(!frame)return;
  let focused=false,observer=null,activeDocument=null;
  const css='/css/workspace-presentation.css?v=20261217-complete-r04';
  function stylesheet(doc){if(doc.getElementById('cws-workspace-presentation'))return;const link=doc.createElement('link');link.id='cws-workspace-presentation';link.rel='stylesheet';link.href=css;doc.head.append(link);}
  stylesheet(document);
  const toggle=document.createElement('button');toggle.type='button';toggle.id='workspaceFullscreen';toggle.className='btn cws-workspace-toggle';toggle.textContent=t('Volledig scherm');toggle.setAttribute('aria-pressed','false');
  document.querySelector('.r02-module-actions')?.prepend(toggle);
  function reflect(){
    toggle.textContent=t(focused?'Terug naar normaal':'Volledig scherm');toggle.title=toggle.textContent;toggle.setAttribute('aria-label',toggle.textContent);toggle.setAttribute('aria-pressed',String(focused));
    document.body.classList.toggle('cws-workspace-focused',focused);
    activeDocument?.body?.classList.toggle('cws-workspace-full',focused);
  }
  async function leave(){
    focused=false;reflect();
    if(document.fullscreenElement)try{await document.exitFullscreen();}catch{}
    toggle.focus({preventScroll:true});
  }
  async function enter(){
    // Native fullscreen is optional (not available on every phone/iframe).
    // The same DOM remains mounted in either case, preserving forms and focus.
    focused=true;reflect();
    try{if(frame.requestFullscreen)await frame.requestFullscreen();}catch{/* CSS keeps the expanded workspace usable. */}
  }
  toggle.onclick=()=>focused?leave():enter();
  document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&focused){focused=false;reflect();}});
  const escape=event=>{
    if(event.key!=='Escape')return;
    const doc=event.target?.ownerDocument,topDialog=[...(doc?.querySelectorAll('dialog[open]')||[])].at(-1);
    const expanded=event.target?.closest?.('.cws-expanded-dialog')||(topDialog?topDialog.classList.contains('cws-expanded-dialog')&&topDialog:doc?.querySelector('.cws-expanded-dialog'));
    if(expanded){event.preventDefault();event.stopImmediatePropagation();expanded.classList.remove('cws-expanded-dialog');const button=expanded.querySelector('[data-cws-dialog-expand]');if(button){button.textContent=t('Venster vergroten');button.setAttribute('aria-pressed','false');button.focus({preventScroll:true});}return;}
    if(focused){event.preventDefault();event.stopImmediatePropagation();void leave();}
  };
  document.addEventListener('keydown',escape,true);
  const dialogHeads='.modal-head,.dp-dialog-head,.dialog-header,dialog>header,.cws-modal-header';
  function watchDialogs(doc){
    const observer=new MutationObserver(records=>{
      // A replacement may remove the expand button from an existing head.
      // Text updates elsewhere (e.g. moving task dates) need no global scan.
      for(const {target,addedNodes} of records){
        if(target.matches?.(dialogHeads)) return dialogs(doc);
        for(const node of addedNodes){
          if(node.nodeType===1 && node.isConnected &&
             (node.matches(dialogHeads) || node.querySelector(dialogHeads))) return dialogs(doc);
        }
      }
    });
    observer.observe(doc.body,{childList:true,subtree:true});
    return observer;
  }
  function dialogs(doc){
    for(const head of doc.querySelectorAll(dialogHeads)){
      const container=head.closest('dialog,.modal,.dialog,.cws-modal');if(!container||head.querySelector('[data-cws-dialog-expand]'))continue;
      const button=doc.createElement('button');button.type='button';button.className='cws-dialog-expand';button.dataset.cwsDialogExpand='true';button.textContent=t('Venster vergroten');button.setAttribute('aria-pressed','false');
      button.onclick=event=>{event.preventDefault();event.stopPropagation();const expanded=container.classList.toggle('cws-expanded-dialog');button.textContent=t(expanded?'Venster verkleinen':'Venster vergroten');button.setAttribute('aria-pressed',String(expanded));};
      head.append(button);
    }
  }
  function attach(){
    let doc;try{doc=frame.contentDocument;if(!doc?.body||!new URL(doc.URL).pathname.startsWith('/layers/'))return;}catch{return;}
    if(activeDocument===doc)return;
    observer?.disconnect();activeDocument=doc;stylesheet(doc);
    doc.addEventListener('keydown',escape,true);
    const strip=doc.createElement('div');strip.className='cws-fullscreen-strip';strip.setAttribute('role','toolbar');strip.setAttribute('aria-label',t('Volledig scherm'));
    const title=doc.createElement('strong');title.textContent=document.getElementById('moduleTitle')?.textContent||'CWS Planning';
    const back=doc.createElement('button');back.type='button';back.className='cws-dialog-expand';back.textContent=t('Terug naar normaal');back.onclick=leave;strip.append(title,back);doc.body.prepend(strip);
    dialogs(doc);observer=watchDialogs(doc);reflect();
  }
  dialogs(document);
  watchDialogs(document);
  frame.addEventListener('load',attach);attach();
})();
