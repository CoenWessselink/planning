/* Each instance belongs to one open board. Items originate in its scoped source data. */
(() => {
  if(typeof customElements==="undefined" || customElements.get("cws-resource-lists"))return;
  const keys=["people","resources","machines","projects"];
  class ResourceLists extends HTMLElement {
    constructor(){
      super();
      this.attachShadow({mode:"open"});
      this.shadowRoot.innerHTML=`<style>
        :host{display:block;color:inherit;font:inherit;min-width:0}
        summary{cursor:pointer;font-weight:600;padding:.5rem}
        [hidden]{display:none!important}.choices{display:flex;flex-wrap:wrap;gap:.45rem;align-items:center;margin:0 .45rem .45rem}
        .choices label{display:flex;align-items:center;gap:.2rem}.choices input{width:auto;margin:0}
        .choices button{font:inherit;background:white;color:#174e83;border:1px solid #bfd2e5;border-radius:4px;padding:.3rem;cursor:pointer}
        .settings summary{padding:.1rem .5rem .3rem;color:#174e83;font-size:.95em}
        @media print{:host{display:none!important}}
        .deck{display:flex;overflow:auto;resize:vertical;height:12rem;min-height:7rem;max-height:65vh;gap:.4rem;padding-bottom:.25rem}
        section{flex:1 0 auto;min-width:7rem;width:22%;overflow:hidden;resize:horizontal;background:white;border:1px solid #c9d6e0;display:flex;flex-direction:column;padding:.35rem;box-sizing:border-box}
        strong{padding:.2rem 0}input,select{width:100%;font:inherit;box-sizing:border-box}
        .filters{display:flex;gap:.2rem}.filters select{max-width:45%}
        [role=listbox]{flex:1;overflow:auto;margin-top:.25rem}
        [role=option]{display:block;width:100%;text-align:left;border:0;border-bottom:1px solid #e5ecf2;padding:.28rem .3rem;background:white;color:inherit;cursor:grab;font:inherit}
        [role=option][aria-selected=true]{outline:1px solid #176be8;outline-offset:-1px;background:#f3f8ff}
        small{display:block;color:#526476}summary:focus-visible,button:focus-visible{outline:2px solid #176be8}
        strong{display:flex;justify-content:space-between;align-items:baseline;color:#174e83}
        strong span{font-size:.92em;color:#476785;font-variant-numeric:tabular-nums}
        input,select{min-height:28px;min-width:0;padding:3px 6px;border:1px solid #bfd2e5;background:#fff;color:inherit;border-radius:4px}
        input:focus-visible,select:focus-visible,[role=option]:focus-visible{outline:2px solid #176be8;outline-offset:-2px}
        [role=option]:not([draggable=true]){cursor:pointer}
        [role=option]:hover,dialog button:hover,dialog button:focus-visible{background:#f2f7ff;color:#154e8a}
        [role=option] span{float:right;padding:0 .45rem;font-weight:bold;color:#176be8;cursor:pointer}
        [role=option]{overflow-wrap:anywhere}
        dialog{position:fixed;inset:auto;margin:0;padding:5px;width:min(17rem,96vw);max-height:85vh;overflow:auto;background:#fff;border:1px solid #b5cbe1;border-radius:7px;box-shadow:0 6px 22px #14365d29;color:#142b44}
        dialog::backdrop{background:transparent}
        dialog b,dialog button{display:block;width:100%;text-align:left;padding:.6rem;box-sizing:border-box;overflow-wrap:anywhere}
        dialog b{border-bottom:1px solid #c9d6e0;color:#174e83}
        dialog button{font:inherit;background:#fff;border:0;color:inherit;cursor:pointer}
        @media(max-height:740px){.deck{height:9.6rem}summary{padding:.32rem}}
        @media(max-width:899px){section{min-width:14rem}.deck{height:11rem}dialog button{min-height:44px}}
        @media(pointer:coarse){
          [role=option] [data-actions]{display:grid;place-items:center;min-width:44px;min-height:44px;padding:0}
          dialog button{min-height:44px}
        }
      </style><details open><summary></summary><details class="settings"><summary></summary><div class="choices"></div></details><div class="deck"></div></details><dialog></dialog>`;
      this.menu=this.shadowRoot.querySelector("dialog");
      this.menu.onclick=e=>{if(e.target===this.menu)this.menu.close();};
      this.menu.onkeydown=e=>{
        if(!["ArrowUp","ArrowDown","Home","End"].includes(e.key))return;
        e.preventDefault();
        const choices=[...this.menu.querySelectorAll("button")],current=choices.indexOf(this.shadowRoot.activeElement);
        choices[e.key==="Home"?0:e.key==="End"?choices.length-1:(current+(e.key==="ArrowDown"?1:-1)+choices.length)%choices.length]?.focus();
      };
      this.panels=new Map();
      this.container=this.shadowRoot.querySelector("details");
      this.deck=this.shadowRoot.querySelector(".deck");
      this.choices=this.shadowRoot.querySelector(".choices");
      this.container.ontoggle=()=>{
        if(this.config&&this.container.open!==this.layout.open)this.updateLayout({open:this.container.open});
      };
      // Only a deliberate change to a resize handle should persist a pixel
      // dimension. Viewport changes and flex sizing are transient.
      const watchResize=(node,dimension,changed)=>{
        const observer=new MutationObserver(()=>{
          const value=parseInt(node.style[dimension],10);
          if(this.config&&Number.isFinite(value))changed(value);
        });
        observer.observe(node,{attributeFilter:["style"]});
      };
      watchResize(this.deck,"height",height=>{
        if(this.layout.height!==height)this.saveResize({height});
      });
      for(const key of keys){
        const section=document.createElement("section");
        section.innerHTML='<strong></strong><div class="filters"><input type="search"><select></select></div><div role="listbox" aria-multiselectable="true"></div>';
        this.shadowRoot.querySelector(".deck").append(section);
        const panel={section,input:section.querySelector("input"),filter:section.querySelector("select"),list:section.querySelector("[role=listbox]"),items:[],selection:new Set(),anchor:""};
        this.panels.set(key,panel);
        watchResize(section,"width",width=>{
          if(this.layout.widths[key]!==width)this.saveResize({widths:{...this.layout.widths,[key]:width}});
        });
        const label=document.createElement("label");
        panel.toggle=document.createElement("input");panel.toggle.type="checkbox";panel.toggle.dataset.list=key;
        label.append(panel.toggle,document.createTextNode(""));this.choices.append(label);
        panel.toggle.onchange=()=>this.updateLayout({visible:keys.filter(k=>this.panels.get(k).toggle.checked)});
        panel.input.onkeydown=e=>{
          if(e.key==="ArrowDown"){e.preventDefault();panel.list.firstElementChild?.focus();}
          if(e.key==="Escape"){e.preventDefault();panel.input.value="";this.draw(key);}
        };
        panel.input.oninput=panel.filter.onchange=()=>{panel.anchor="";this.draw(key);};
        panel.list.onclick=e=>{
          const row=e.target.closest("[data-id]");if(!row)return;
          if(e.target.closest("[data-actions]"))return this.showActions(key,row);
          if(e.shiftKey && panel.anchor){
            const ids=Array.from(panel.list.children,n=>n.dataset.id),a=ids.indexOf(panel.anchor),b=ids.indexOf(row.dataset.id);
            const range=ids.slice(Math.min(a,b),Math.max(a,b)+1);
            panel.selection=new Set(e.ctrlKey||e.metaKey?[...panel.selection,...range]:range);
          }else if(e.ctrlKey||e.metaKey){
            if(panel.selection.has(row.dataset.id))panel.selection.delete(row.dataset.id);else panel.selection.add(row.dataset.id);
            panel.anchor=row.dataset.id;
          }else{panel.selection=new Set([row.dataset.id]);panel.anchor=row.dataset.id;}
          for(const node of panel.list.children)node.setAttribute("aria-selected",String(panel.selection.has(node.dataset.id)));
        };
        panel.list.oncontextmenu=e=>{
          const row=e.target.closest("[data-id]");
          if(!row||!this.config.actions)return;
          e.preventDefault();e.stopPropagation();this.showActions(key,row,e);
        };
        panel.list.ondblclick=e=>this.open(key,e.target.closest("[data-id]")?.dataset.id);
        panel.list.onkeydown=e=>{
          const row=e.target.closest("[data-id]");if(!row)return;
          if((e.key==="ContextMenu"||(e.shiftKey&&e.key==="F10"))&&this.config.actions){e.preventDefault();this.showActions(key,row);return;}
          if(e.key==="Enter"){e.preventDefault();this.open(key,row.dataset.id);return;}
          if((e.ctrlKey||e.metaKey)&&!e.altKey&&e.key.toLowerCase()==="a"){
            e.preventDefault();
            panel.selection=new Set(Array.from(panel.list.children,n=>n.dataset.id));
            panel.anchor=row.dataset.id;
            for(const node of panel.list.children)node.setAttribute("aria-selected","true");
            return;
          }
          if(e.key==="Escape"){
            e.preventDefault();panel.selection.clear();panel.anchor="";
            for(const node of panel.list.children)node.setAttribute("aria-selected","false");
            panel.input.focus();panel.input.select();return;
          }
          if(e.key===" "){
            e.preventDefault();row.dispatchEvent(new MouseEvent("click",{bubbles:true,ctrlKey:!e.shiftKey||e.ctrlKey||e.metaKey,shiftKey:e.shiftKey}));return;
          }
          const target=({ArrowDown:row.nextElementSibling,ArrowUp:row.previousElementSibling,Home:panel.list.firstElementChild,End:panel.list.lastElementChild})[e.key];
          if(target instanceof HTMLElement){
            e.preventDefault();target.focus();
            if(e.shiftKey){
              if(!panel.anchor)panel.anchor=row.dataset.id;
              target.dispatchEvent(new MouseEvent("click",{bubbles:true,shiftKey:true,ctrlKey:e.ctrlKey||e.metaKey}));
            }
            return;
          }
          if(!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.isComposing&&e.key.length===1){
            e.preventDefault();panel.input.value=e.key;panel.input.focus();this.draw(key);
          }
        };
        panel.list.ondragstart=e=>{
          const row=e.target.closest("[data-id]");if(!this.config.writable||!row){e.preventDefault();return;}
          const ids=panel.selection.has(row.dataset.id)?Array.from(panel.list.children,n=>n.dataset.id).filter(id=>panel.selection.has(id)):[row.dataset.id];
          this.config.drag(e,key,ids);e.stopPropagation();
        };
      }
      this.reset=document.createElement("button");this.reset.type="button";this.choices.append(this.reset);
      this.reset.onclick=()=>this.updateLayout({visible:keys,widths:{},height:0});
      this.shadowRoot.addEventListener("keydown",event=>event.stopPropagation());
    }
    saveResize(patch){
      const size=patch.widths?Object.values(patch.widths):[patch.height];
      if(size.some(n=>n<1||n>2500))return;
      Object.assign(this.layout,patch);
      clearTimeout(this.resizeTimer);
      this.resizeTimer=setTimeout(()=>this.flushResize(),250);
    }
    disconnectedCallback(){
      // The board temporarily detaches the lists when changing views. Flush
      // pending user sizes before configure() reads the saved dimensions.
      if(this.resizeTimer)this.flushResize();
    }
    flushResize(){
      clearTimeout(this.resizeTimer);
      this.resizeTimer=null;
      this.config.onLayout?.(this.layout);
    }
    updateLayout(patch){
      this.applyLayout({...this.layout,...patch});
      this.flushResize();
    }
    applyLayout(raw){
      const visible=keys.filter(k=>Array.isArray(raw?.visible)&&raw.visible.includes(k));
      const size=n=>Number.isInteger(n)&&n>0&&n<=2500?n:0;
      const widths=Object.fromEntries(keys.filter(k=>size(raw?.widths?.[k])).map(k=>[k,raw.widths[k]]));
      this.layout={visible:visible.length?visible:keys,open:raw?.open!==false,height:size(raw?.height),widths};
      this.container.open=this.layout.open;
      this.deck.style.height=this.layout.height?this.layout.height+"px":"";
      for(const [key,p] of this.panels){
        const show=this.layout.visible.includes(key);
        p.toggle.checked=show;p.toggle.disabled=show&&this.layout.visible.length===1;
        p.section.hidden=!show;
        p.section.style.width=widths[key]?widths[key]+"px":"";
      }
    }
    showActions(key,row,event){
      const actions=this.config.actions?.(key,row.dataset.id);
      if(!actions?.length)return;
      const menu=this.menu,heading=document.createElement("b"),box=row.getBoundingClientRect();
      row.focus({preventScroll:true});
      heading.textContent=this.panels.get(key).items.find(item=>item.id===row.dataset.id)?.label||"";
      menu.setAttribute("aria-label",heading.textContent);
      menu.replaceChildren(heading,...actions.map(action=>{
        const button=document.createElement("button");
        button.type="button";button.textContent=action.label;
        button.onclick=()=>{menu.close();action.run();};
        return button;
      }));
      menu.showModal();
      menu.style.left=Math.max(2,Math.min(event?.clientX||box.left,innerWidth-menu.offsetWidth-5))+"px";
      menu.style.top=Math.max(2,Math.min(event?.clientY||box.bottom,innerHeight-menu.offsetHeight-5))+"px";
    }
    open(key,id){if(id)this.config.open(key,id);}
    configure(groups,config){
      if(this.menu.open)this.menu.close();
      this.config=config;
      // Period/axis changes often leave all four lists unchanged. Keep their
      // actual nodes, search, selection and scroll state instead of rebuilding.
      const signature=JSON.stringify([groups,config.layout,config.heading,config.chooseLists,config.resetLists,config.all,config.filter,config.search,config.actionLabel,!!config.writable,!!config.actions]);
      if(signature===this.renderSignature)return;
      const scrolls=new Map([...this.panels].map(([key,p])=>[key,p.list.scrollTop]));
      this.renderSignature=signature;
      this.reset.textContent=config.resetLists;
      this.shadowRoot.querySelector(".settings summary").textContent=config.chooseLists;
      this.applyLayout(config.layout);
      this.shadowRoot.querySelector("summary").textContent=config.heading;
      for(const key of keys){
        const p=this.panels.get(key),group=groups[key],label=group.label;
        p.toggle.nextSibling.textContent=label;
        p.items=group.items;
        const count=document.createElement("span");
        p.section.querySelector("strong").replaceChildren(label,count);
        p.input.placeholder=config.search;p.input.setAttribute("aria-label",label+" · "+config.search);
        p.list.setAttribute("aria-label",label);
        const prev=p.filter.value;
        p.filter.replaceChildren(new Option(config.all,""),...Array.from(new Set(p.items.map(x=>x.filter).filter(Boolean))).sort().map(v=>new Option(v,v)));
        p.filter.value=Array.from(p.filter.options,o=>o.value).includes(prev)?prev:"";
        p.filter.setAttribute("aria-label",label+" · "+config.filter);
        this.draw(key,{scroll:scrolls.get(key),restore:false});
      }
      // Finish the writes for every panel before restoring any layout position.
      for(const [key,p]of this.panels)p.list.scrollTop=scrolls.get(key);
    }
    draw(key,options={}){
      const p=this.panels.get(key),needle=p.input.value.trim().toLocaleLowerCase();
      const items=p.items.filter(x=>(!p.filter.value||x.filter===p.filter.value)&&(!needle||(x.label+" "+x.detail).toLocaleLowerCase().includes(needle)));
      // Only visible options participate in range selection and dragging,
      // including after type-to-search or a change to the board filters.
      const ids=new Set(items.map(item=>item.id));
      p.selection=new Set([...p.selection].filter(id=>ids.has(id)));
      if(!ids.has(p.anchor))p.anchor="";
      p.section.querySelector("strong span").textContent=items.length+" / "+p.items.length;
      const scroll=options.scroll??p.list.scrollTop;
      p.list.replaceChildren(...items.map(item=>{
        const row=document.createElement("button");row.type="button";row.dataset.id=item.id;
        row.setAttribute("role","option");row.setAttribute("aria-selected",String(p.selection.has(item.id)));
        if(this.config.actions){
          const trigger=document.createElement("span");trigger.textContent="⋯";trigger.dataset.actions="";trigger.setAttribute("aria-hidden","true");trigger.title=this.config.actionLabel;
          row.setAttribute("aria-haspopup","dialog");row.setAttribute("aria-keyshortcuts","Shift+F10");row.append(trigger);
        }
        row.draggable=this.config.writable;row.append(document.createTextNode(item.label));
        if(item.detail){const small=document.createElement("small");small.textContent=item.detail;row.append(small);}
        return row;
      }));
      if(options.restore!==false)p.list.scrollTop=scroll;
    }
  }
  customElements.define("cws-resource-lists",ResourceLists);
})();
