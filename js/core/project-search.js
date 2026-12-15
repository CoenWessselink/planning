/* Shared CWS project picker. Selection changes only after an explicit choice. */
(() => {
  if (typeof customElements === "undefined" || customElements.get("cws-project-search")) return;
  class ProjectSearch extends HTMLElement {
    constructor() {
      super();
      this.options = [];
      this.chosen = "";
      this.index = -1;
      this.attachShadow({mode: "open"});
      this.shadowRoot.innerHTML = `<style>
        :host{display:inline-block;position:relative;min-width:9rem;font:inherit;color:inherit}
        .field{display:flex;align-items:center;border:1px solid #9aa8b7;border-radius:4px;background:white}
        input,button{font:inherit;color:inherit;background:transparent;border:0}
        input{width:100%;min-width:0;padding:.38em .55em}
        button{cursor:pointer;padding:0 .5em}
        ul{position:absolute;z-index:90;top:100%;left:0;min-width:100%;width:max-content;max-width:min(24rem,85vw);max-height:14rem;overflow:auto;background:white;color:#182a39;border:1px solid #9aa8b7;margin:0;padding:.15rem;list-style:none}
        li{padding:.35rem .5rem;cursor:pointer;overflow-wrap:anywhere}
        li[aria-selected=true]{background:#dcecff}
        [hidden]{display:none}
      </style><div class="field"><input type="text" role="combobox" autocomplete="off" aria-controls="options" aria-expanded="false" aria-autocomplete="list"><button type="button" hidden>×</button></div><ul id="options" role="listbox" hidden></ul>`;
      this.field = this.shadowRoot.querySelector("input");
      this.list = this.shadowRoot.querySelector("ul");
      this.clear = this.shadowRoot.querySelector("button");
      const startSearch = () => {
        if (this.editing) return;
        this.field.value = "";
        this.show("");
      };
      this.field.onfocus = startSearch;
      this.field.onclick = startSearch;
      this.field.onbeforeinput = startSearch;
      this.field.oninput = () => {
        this.show(this.field.value);
        this.dispatchEvent(new CustomEvent("cws-query", {detail:this.field.value, bubbles:true}));
      };
      this.field.onkeydown = event => {
        if (event.isComposing) return;
        const key = event.key;
        if (key === "Escape") { event.preventDefault(); event.stopPropagation(); this.close(); return; }
        if (key === "Enter" && !this.list.hidden) {
          event.preventDefault(); event.stopPropagation();
          if (this.filtered[this.index]) this.choose(this.filtered[this.index]);
          return;
        }
        if (key !== "ArrowDown" && key !== "ArrowUp") return;
        event.preventDefault(); event.stopPropagation();
        startSearch();
        if (!this.filtered.length) return;
        this.index = Math.min(this.filtered.length-1, Math.max(0, this.index + (key === "ArrowDown" ? 1 : -1)));
        this.highlight();
      };
      this.list.onpointerdown = event => event.preventDefault();
      this.list.onclick = event => {
        const row = event.target.closest("[data-index]");
        if (row) this.choose(this.filtered[Number(row.dataset.index)]);
      };
      this.clear.onpointerdown = event => event.preventDefault();
      this.clear.onclick = () => {
        this.field.focus(); this.field.value = ""; this.field.dispatchEvent(new Event("input"));
      };
      this.shadowRoot.addEventListener("focusout", event => {
        if (!this.shadowRoot.contains(event.relatedTarget)) this.close();
      });
    }
    connectedCallback() {
      this.field.placeholder = this.getAttribute("placeholder") || "";
      this.field.setAttribute("aria-label", this.getAttribute("label") || this.field.placeholder);
      this.clear.setAttribute("aria-label", this.getAttribute("clear-label") || "×");
    }
    setItems(items, value = "") {
      this.options = items;
      this.chosen = String(value);
      if (!this.editing) this.close();
      else this.show(this.query);
    }
    close() {
      this.editing = false;
      this.list.hidden = true;
      this.field.setAttribute("aria-expanded", "false");
      this.field.removeAttribute("aria-activedescendant");
      this.field.value = this.options.find(item => item.id === this.chosen)?.label || "";
      this.clear.hidden = !this.field.value;
    }
    show(query) {
      this.editing = true;
      this.query = query;
      const needle = query.trim().toLocaleLowerCase();
      this.filtered = this.options.filter(item => !needle || (item.label + " " + (item.keywords || "")).toLocaleLowerCase().includes(needle));
      this.index = -1;
      this.list.replaceChildren(...this.filtered.map((item, index) => {
        const row = document.createElement("li");
        row.dataset.index = String(index); row.id = "option-" + index;
        row.setAttribute("role","option"); row.textContent = item.label;
        return row;
      }));
      this.list.hidden = !this.filtered.length;
      this.clear.hidden = !this.field.value;
      this.field.setAttribute("aria-expanded", String(!this.list.hidden));
      this.field.removeAttribute("aria-activedescendant");
    }
    highlight() {
      for (const [i,row] of Array.from(this.list.children).entries()) row.setAttribute("aria-selected", String(i === this.index));
      const row = this.list.children[this.index];
      this.field.setAttribute("aria-activedescendant", row.id);
      row.scrollIntoView({block:"nearest"});
    }
    choose(item) {
      this.chosen = item.id; this.close();
      this.dispatchEvent(new CustomEvent("cws-project", {detail:item.id, bubbles:true}));
    }
  }
  customElements.define("cws-project-search", ProjectSearch);
})();
