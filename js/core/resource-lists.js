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
        .deck{display:flex;overflow:auto;resize:vertical;height:12rem;min-height:7rem;max-height:65vh;gap:.4rem;padding-bottom:.25rem}
        section{flex:1 0 auto;min-width:7rem;width:22%;overflow:hidden;resize:horizontal;background:white;border:1px solid #c9d6e0;display:flex;flex-direction:column;padding:.35rem;box-sizing:border-box}
        strong{padding:.2rem 0}input,select{width:100%;font:inherit;box-sizing:border-box}
        .filters{display:flex;gap:.2rem}.filters select{max-width:45%}
        [role=listbox]{flex:1;overflow:auto;margin-top:.25rem}
        [role=option]{display:block;width:100%;text-align:left;border:0;border-bottom:1px solid #e5ecf2;padding:.28rem .3rem;background:white;color:inherit;cursor:grab;font:inherit}
        [role=option][aria-selected=true]{outline:1px solid #176be8;outline-offset:-1px;background:#e8f1ff}
        small{display:block;color:#526476}summary:focus-visible,button:focus-visible{outline:2px solid #176be8}
      </style><details open><summary></summary><div class="deck"></div></details>`;
      this.panels=new Map();
      for(const key of keys){
        const section=document.createElement("section");
        section.innerHTML='<strong></strong><div class="filters"><input type="search"><select></select></div><div role="listbox" aria-multiselectable="true"></div>';
        this.shadowRoot.querySelector(".deck").append(section);
        const panel={section,input:section.querySelector("input"),filter:section.querySelector("select"),list:section.querySelector("[role=listbox]"),items:[],selection:new Set(),anchor:""};
        this.panels.set(key,panel);
        panel.input.oninput=panel.filter.onchange=()=>this.draw(key);
        panel.list.onclick=e=>{
          const row=e.target.closest("[data-id]");if(!row)return;
          if(e.shiftKey && panel.anchor){
            const ids=Array.from(panel.list.children,n=>n.dataset.id),a=ids.indexOf(panel.anchor),b=ids.indexOf(row.dataset.id);
            if(a>=0)panel.selection=new Set(ids.slice(Math.min(a,b),Math.max(a,b)+1));
          }else if(e.ctrlKey||e.metaKey){
            if(panel.selection.has(row.dataset.id))panel.selection.delete(row.dataset.id);else panel.selection.add(row.dataset.id);
            panel.anchor=row.dataset.id;
          }else{panel.selection=new Set([row.dataset.id]);panel.anchor=row.dataset.id;}
          for(const node of panel.list.children)node.setAttribute("aria-selected",String(panel.selection.has(node.dataset.id)));
        };
        panel.list.ondblclick=e=>this.open(key,e.target.closest("[data-id]")?.dataset.id);
        panel.list.onkeydown=e=>{
          const row=e.target.closest("[data-id]");if(!row)return;
          if(e.key==="Enter"){e.preventDefault();this.open(key,row.dataset.id);}
          if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();(e.key==="ArrowDown"?row.nextElementSibling:row.previousElementSibling)?.focus();}
        };
        panel.list.ondragstart=e=>{
          const row=e.target.closest("[data-id]");if(!this.config.writable||!row){e.preventDefault();return;}
          const ids=panel.selection.has(row.dataset.id)?Array.from(panel.list.children,n=>n.dataset.id).filter(id=>panel.selection.has(id)):[row.dataset.id];
          this.config.drag(e,key,ids);e.stopPropagation();
        };
      }
      this.shadowRoot.addEventListener("keydown",event=>event.stopPropagation());
    }
    open(key,id){if(id)this.config.open(key,id);}
    configure(groups,config){
      this.config=config;
      this.shadowRoot.querySelector("summary").textContent=config.heading;
      for(const key of keys){
        const p=this.panels.get(key),group=groups[key],label=group.label;
        p.items=group.items;
        const ids=new Set(p.items.map(i=>i.id));p.selection=new Set([...p.selection].filter(id=>ids.has(id)));
        p.section.querySelector("strong").textContent=label;
        p.input.placeholder=config.search;p.input.setAttribute("aria-label",label+" · "+config.search);
        p.list.setAttribute("aria-label",label);
        const prev=p.filter.value;
        p.filter.replaceChildren(new Option(config.all,""),...Array.from(new Set(p.items.map(x=>x.filter).filter(Boolean))).sort().map(v=>new Option(v,v)));
        p.filter.value=Array.from(p.filter.options,o=>o.value).includes(prev)?prev:"";
        p.filter.setAttribute("aria-label",label+" · "+config.filter);
        this.draw(key);
      }
    }
    draw(key){
      const p=this.panels.get(key),needle=p.input.value.trim().toLocaleLowerCase();
      const items=p.items.filter(x=>(!p.filter.value||x.filter===p.filter.value)&&(!needle||(x.label+" "+x.detail).toLocaleLowerCase().includes(needle)));
      const scroll=p.list.scrollTop;
      p.list.replaceChildren(...items.map(item=>{
        const row=document.createElement("button");row.type="button";row.dataset.id=item.id;
        row.setAttribute("role","option");row.setAttribute("aria-selected",String(p.selection.has(item.id)));
        row.draggable=this.config.writable;row.append(document.createTextNode(item.label));
        if(item.detail){const small=document.createElement("small");small.textContent=item.detail;row.append(small);}
        return row;
      }));
      p.list.scrollTop=scroll;
    }
  }
  customElements.define("cws-resource-lists",ResourceLists);
})();
