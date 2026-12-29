import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {minify} from 'terser';

// Only share complete, adjacent sequences in the same source order. The
// frame and shell still execute the sources in their own global scope and
// retain their respective blocking/deferred script tags.
const commonScripts = [
  ['capacity-r02-model'],
  ['permissions', 'ui', 'interactive_planning'],
  ['activity-details-model', 'planboard-team-model', 'planboard-staffing-model', 'dayplanning_model']
].map(names => names.map(name => 'js/core/' + name + '.js'));

function partitionScripts(records) {
  const groups = [];
  let start = 0;
  for (let i = 0; i < records.length;) {
    const group = commonScripts.find(paths => paths.every((file, j) => records[i + j]?.relative === file));
    if (!group) { i++; continue; }
    if (i > start) groups.push(records.slice(start, i));
    groups.push(records.slice(i, i + group.length));
    i += group.length;
    start = i;
  }
  if (start < records.length) groups.push(records.slice(start));
  return groups;
}

// Concatenate only consecutive classic assets in their existing directory.
// Source pages stay readable; templates, inline code and load order stay intact.
export async function bundleAppAssets(output, documents = ['index.html', 'app/index.html', 'layers/laag14_afdelingsplanning.html',
  'layers/laag4_gantt.html','layers/laag3_projecten.html','layers/laag5_capaciteit.html','layers/laag10_instellingen.html']) {
  const generated = new Map(), compiled = new Map();
  async function bundle(tags, document, kind) {
    const records = [];
    for (const tag of tags) {
      const source = /\b(?:src|href)=(['"])([^'"]+)\1/i.exec(tag)?.[2];
      if (!source || /[\\${}]|^(?:https?:|data:|blob:)/i.test(source)) return tags.join('');
      const mode = kind === 'js' ? (/\bdefer\b/i.test(tag) ? 'defer' : 'blocking') : 'style';
      if (/\s(?:async|type|integrity|nonce|id|media|onload|onerror|nomodule|crossorigin|referrerpolicy|fetchpriority)(?=\s|=|>)/i.test(tag)) return tags.join('');
      if (kind === 'css' && !/\brel=['"]stylesheet['"]/i.test(tag)) return tags.join('');
      const base = document.startsWith('layers/') ? path.dirname(document) : '';
      const relative = path.posix.normalize(source.startsWith('/') ? source.slice(1).split(/[?#]/)[0] : path.posix.join(base, source.split(/[?#]/)[0]));
      const directory = path.posix.dirname(relative);
      // These scripts use currentScript to resolve adjacent UI/print assets.
      if (directory !== (kind === 'js' ? 'js/core' : 'css')) return tags.join('');
      records.push({tag, source, relative, mode, directory});
    }
    if (kind === 'css' && records.length > 1) {
      // The board inserts complete-prompt between theme and r02. Keep their
      // original slots but reuse the same two immutable URLs in both documents.
      if (records.some(({relative}) => /^css\/cws-bundle-[a-f0-9]{20}\.css$/.test(relative))) return tags.join('');
      const groups = [];
      let local = [];
      for (const {relative,tag} of records) {
        if (relative === 'css/theme.css' || relative === 'css/r02.css') {
          if (local.length) groups.push(local);
          groups.push([tag]);
          local = [];
        } else local.push(tag);
      }
      if (local.length) groups.push(local);
      if (groups.length > 1) {
        const parts = [];
        for (const group of groups) parts.push(await bundle(group, document, kind));
        return parts.join('');
      }
    }
    // Without this marker MobileAdapter appends a second, unbundled r02 at
    // the end of the frame, overriding later board and responsive rules.
    if (kind === 'css' && records[0].relative === 'css/r02.css' && !/\bdata-cws-r02-stylesheet=/i.test(records[0].tag))
      records[0].tag = records[0].tag.replace(/^<link\b/i, '<link data-cws-r02-stylesheet="true"');
    if (new Set(records.map(record => record.mode)).size !== 1) return tags.join('');
    if (kind === 'js' && tags.length > 1) {
      const groups = partitionScripts(records);
      if (groups.length > 1) {
        let html = '';
        for (const group of groups) html += await bundle(group.map(record => record.tag), document, kind);
        return html;
      }
    }
    // A build also emits /app/index.html. Reuse its identical source sets,
    // but derive each tag from the current document to retain execution mode.
    const cacheKey = JSON.stringify([kind, ...records.map(record => record.relative)]);
    const reference = file => records[0].tag.trimEnd().replace(records[0].source, '/' + file) + '\n';
    if (compiled.has(cacheKey)) return reference(compiled.get(cacheKey));
    const contents = await Promise.all(records.map(record => readFile(path.join(output, record.relative), 'utf8')));
    let body = contents.map((text, index) => `/* ${records[index].relative} */\n${text}`).join(kind === 'js' ? '\n;\n' : '\n');
    if (kind === 'js') {
      // Public globals, property names and class names stay stable. Local
      // function identifiers need not inflate every first-load script.
      const result = await minify(body, {ecma:2022, compress:{passes:2,unsafe:false}, mangle:{toplevel:false}, keep_classnames:true, format:{comments:/@preserve|@license|^!/}});
      if (!result.code) throw new Error('Empty application bundle');
      body = result.code + '\n';
    }
    const digest = createHash('sha256').update(body).digest('hex').slice(0, 20);
    const relative = `${records[0].directory}/cws-bundle-${digest}.${kind}`;
    if (!generated.has(relative)) { await writeFile(path.join(output, relative), body); generated.set(relative, records.map(record => record.relative)); }
    compiled.set(cacheKey, relative);
    return reference(relative);
  }
  async function transform(text, document, kind) {
    if(kind==='js'){
      // These small/early scripts keep their independent fetch and execution
      // positions while using the same maintained minifier and cache hashing.
      const early=[...text.matchAll(/<script\b(?=[^>]*\b(?:data-board-prefetch|data-state-prefetch))[^>]*\bsrc=['"][^'"]+['"][^>]*>\s*<\/script>\s*/gi)];
      for(const match of early.reverse()){
        const replacement=await bundle([match[0]],document,kind);
        text=text.slice(0,match.index)+replacement+text.slice(match.index+match[0].length);
      }
    }
    const pattern = kind === 'js'
      ? /(?:<script\b(?![^>]*\b(?:data-board-prefetch|data-state-prefetch|cws-bundle-[a-f0-9]{20}\.js))[^>]*\bsrc=['"][^'"]+['"][^>]*>\s*<\/script>\s*){2,}/gi
      : /(?:<link\b(?=[^>]*\brel=['"]stylesheet['"])(?![^>]*\b(?:id|media|onload|onerror)=)[^>]*\bhref=['"][^'"]+['"][^>]*>\s*){2,}/gi;
    const matches = [...text.matchAll(pattern)];
    for (const match of matches.reverse()) {
      const tags = match[0].match(kind === 'js' ? /<script\b[^>]*>\s*<\/script>\s*/gi : /<link\b[^>]*>\s*/gi);
      const replacement = await bundle(tags, document, kind);
      text = text.slice(0, match.index) + replacement + text.slice(match.index + match[0].length);
    }
    return text;
  }
  for (const document of documents) {
    const file = path.join(output, document);
    const html = await readFile(file, 'utf8');
    const sections = html.split(/(<template\b[^>]*>[\s\S]*?<\/template>)/gi);
    for (let index = 0; index < sections.length; index += 2)
      sections[index] = await transform(await transform(sections[index], document, 'js'), document, 'css');
    await writeFile(file, sections.join(''));
  }
  return generated;
}
