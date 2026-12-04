import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

export const WEBSITE_LANGUAGES = Object.freeze(['nl', 'de', 'en']);
export const LANGUAGE_REGIONS = Object.freeze({nl:'nl-NL', de:'de-DE', en:'en-GB'});
export const SOCIAL_LOCALES = Object.freeze({nl:'nl_NL', de:'de_DE', en:'en_GB'});
export const LANGUAGE_NAMES = Object.freeze({nl:'Nederlands', de:'Deutsch', en:'English'});
export const localizedPath = (route, language) => language === 'nl' ? route : '/' + language + route;
export const escapeHTML = value => String(value).replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
export const decodeHTML = value => String(value).replace(/&(?:amp|lt|gt|quot|apos|#39|#x27|#\d+|#x[0-9a-f]+);/gi, entity => {
  const named = {'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&apos;':"'",'&#39;':"'",'&#x27;':"'"};
  if (Object.hasOwn(named, entity.toLowerCase())) return named[entity.toLowerCase()];
  const hex = /^&#x/i.test(entity), value = Number.parseInt(entity.slice(hex ? 3 : 2, -1), hex ? 16 : 10);
  return value >= 0 && value <= 0x10ffff ? String.fromCodePoint(value) : entity;
});
const normalize = value => String(value).replace(/\s+/g,' ').trim();
const attributes = tag => Object.fromEntries([...tag.matchAll(/\s([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(match => [match[1],decodeHTML(match[2] ?? match[3])]));
const VOID_ELEMENTS = new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);

export async function loadWebsiteTranslations() {
  const catalog = new Map();
  // Only the committed authored interface dictionaries are evaluated. This
  // small build context exposes no browser, network or filesystem capabilities.
  const context = vm.createContext({window:{CWSLocale:{register(entries) {
    for (const [source, translations] of Object.entries(entries)) catalog.set(normalize(source), {...catalog.get(normalize(source)), ...translations});
  }}}});
  for (const file of ['locale-catalog.js','locale-dynamic.js']) {
    const source = await readFile(new URL('../assets/website/' + file, import.meta.url), 'utf8');
    vm.runInContext(source, context, {filename:file, timeout:1000});
  }
  for (const file of ['locale-metadata.json', 'legal-translations.json']) {
    const metadata = JSON.parse(await readFile(new URL('./' + file, import.meta.url), 'utf8'));
    for (const [source, translations] of Object.entries(metadata)) catalog.set(normalize(source), {...catalog.get(normalize(source)), ...translations});
  }
  return function translate(source, language, {required = true} = {}) {
    const original = String(source ?? '');
    if (language === 'nl') return original;
    const translated = catalog.get(normalize(original))?.[language];
    if (translated === undefined) {
      if (required && /[A-Za-zÀ-ž]/.test(original)) throw new Error('Missing website ' + language + ' translation: ' + original);
      return original;
    }
    return original.match(/^\s*/)[0] + translated + original.match(/\s*$/)[0];
  };
}

// Render the same explicitly authored markers as CWSLocale.apply. Tokenise
// quoted attributes and complete script/style blocks so JSON, SVG, links and
// customer/example names marked translate="no" are never translated as prose.
export function translateAuthoredHTML(source, language, translate) {
  if (language === 'nl') return source;
  const tokens = source.match(/<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script\s*>|<style\b[^>]*>[\s\S]*?<\/style\s*>|<\/?[A-Za-z][^>"']*(?:(?:"[^"]*"|'[^']*')[^>"']*)*>|<![^>]*>|[^<]+/gi) || [];
  if (tokens.join('') !== source) throw new Error('Unsupported authored HTML token while building translated page.');
  const stack = [{tag:'', attrs:{}, index:0, skip:false}];
  const rendered = [];
  for (let token of tokens) {
    const parent = stack.at(-1);
    if (token.startsWith('</')) {
      const tag = token.match(/^<\/([\w:-]+)/)[1].toLowerCase();
      if (stack.length <= 1 || stack.at(-1).tag !== tag) throw new Error('Unbalanced authored HTML at </' + tag + '>.');
      stack.pop(); rendered.push(token); continue;
    }
    if (/^<(?:script|style)\b|^<!/i.test(token)) { parent.index += 1; rendered.push(token); continue; }
    if (token.startsWith('<')) {
      const tag = token.match(/^<([\w:-]+)/)[1].toLowerCase(), attrs = attributes(token);
      const skipAttributes = parent.skip || attrs.translate === 'no' || ['script','style','svg','math','code','pre'].includes(tag);
      const skip = skipAttributes || tag === 'textarea';
      const inNoscript = parent.inNoscript || tag === 'noscript';
      if (!skipAttributes) for (const attribute of ['title','placeholder','aria-label','alt']) {
        const marker = 'data-cws-i18n-' + attribute;
        if (!Object.hasOwn(attrs,marker)) continue;
        const translated = escapeHTML(translate(attrs[marker] || attrs[attribute] || '',language));
        token = token.replace(new RegExp('(\\s'+attribute+'=)(?:"[^"]*"|\'[^\']*\')'), (_whole,prefix) => prefix + '"' + translated + '"');
      }
      parent.index += 1;
      if (!VOID_ELEMENTS.has(tag) && !token.endsWith('/>')) stack.push({tag,attrs,index:0,skip,inNoscript});
      rendered.push(token); continue;
    }
    if (!parent.skip) {
      let original;
      if (Object.hasOwn(parent.attrs,'data-cws-i18n')) original = parent.attrs['data-cws-i18n'] || decodeHTML(token);
      else if (parent.attrs['data-cws-i18n-node']) original = JSON.parse(parent.attrs['data-cws-i18n-node'])[parent.index];
      // Runtime bindings deliberately skip noscript because browsers expose it
      // differently when scripting is enabled. Its authored fallback still
      // needs the chosen language in the static response itself.
      if (original === undefined && parent.inNoscript) original = decodeHTML(token);
      if (typeof original === 'string') token = escapeHTML(translate(original,language));
    }
    parent.index += 1; rendered.push(token);
  }
  if (stack.length !== 1) throw new Error('Unclosed authored HTML element: ' + stack.at(-1).tag);
  return rendered.join('');
}

export function localizeWebsiteLinks(source, language, {publicOrigin, appOrigin, demoOrigin, publicPaths}) {
  const publicHosts = new Set([publicOrigin].filter(Boolean));
  const appHosts = new Set([appOrigin,demoOrigin].filter(Boolean));
  const base = publicOrigin || 'https://website.example';
  return source.replace(/(<a\b[^>]*\bhref=)(["'])([^"']+)(\2)/gi, (whole,prefix,quote,encoded) => {
    const original = decodeHTML(encoded);
    if (original.startsWith('#')) return whole;
    let target;
    try { target = new URL(original,base); } catch { return whole; }
    if (!['http:','https:'].includes(target.protocol)) return whole;
    const relative = !/^[a-z][a-z0-9+.-]*:|^\/\//i.test(original), website = relative || publicHosts.has(target.origin);
    if (!website && !appHosts.has(target.origin)) return whole;
    // Public Dutch URLs remain canonical. An app/demo handoff must be explicit
    // because its independent origin may remember a different language.
    if (language === 'nl' && !appHosts.has(target.origin)) return whole;
    if (website && publicPaths.has(target.pathname)) {
      target.pathname = localizedPath(target.pathname,language); target.searchParams.delete('lang');
    } else if (appHosts.has(target.origin) || (website && !/^\/(?:api|assets|cdn-cgi|js|css)\//.test(target.pathname))) {
      target.searchParams.set('lang',language);
    } else return whole;
    const value = relative ? target.pathname + target.search + target.hash : target.href;
    return prefix + quote + escapeHTML(value) + quote;
  });
}
