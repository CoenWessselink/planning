import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {minify} from 'terser';

// Concatenate only consecutive classic assets in their existing directory.
// Source pages stay readable; templates, inline code and load order stay intact.
export async function bundleAppAssets(output, documents = ['index.html', 'app/index.html', 'layers/laag14_afdelingsplanning.html']) {
  const generated = new Map();
  async function bundle(tags, document, kind) {
    const records = [];
    for (const tag of tags) {
      const source = /\b(?:src|href)=(['"])([^'"]+)\1/i.exec(tag)?.[2];
      if (!source || /[\\${}]|^(?:https?:|data:|blob:)/i.test(source)) return tags.join('');
      const mode = kind === 'js' ? (/\bdefer\b/i.test(tag) ? 'defer' : 'blocking') : 'style';
      if (/\b(?:async|type|integrity|nonce|id|media|onload|onerror)\s*(?:=|>)/i.test(tag)) return tags.join('');
      if (kind === 'css' && !/\brel=['"]stylesheet['"]/i.test(tag)) return tags.join('');
      const base = document.startsWith('layers/') ? path.dirname(document) : '';
      const relative = path.posix.normalize(source.startsWith('/') ? source.slice(1).split(/[?#]/)[0] : path.posix.join(base, source.split(/[?#]/)[0]));
      const directory = path.posix.dirname(relative);
      // These scripts use currentScript to resolve adjacent UI/print assets.
      if (directory !== (kind === 'js' ? 'js/core' : 'css')) return tags.join('');
      records.push({tag, source, relative, mode, directory});
    }
    if (new Set(records.map(record => record.mode)).size !== 1) return tags.join('');
    const contents = await Promise.all(records.map(record => readFile(path.join(output, record.relative), 'utf8')));
    let body = contents.map((text, index) => `/* ${records[index].relative} */\n${text}`).join(kind === 'js' ? '\n;\n' : '\n');
    if (kind === 'js') {
      const result = await minify(body, {ecma:2022, compress:{passes:2,unsafe:false}, mangle:{toplevel:false}, keep_fnames:true, keep_classnames:true, format:{comments:/@preserve|@license|^!/}});
      if (!result.code) throw new Error('Empty application bundle');
      body = result.code + '\n';
    }
    const digest = createHash('sha256').update(body).digest('hex').slice(0, 20);
    const relative = `${records[0].directory}/cws-bundle-${digest}.${kind}`;
    if (!generated.has(relative)) { await writeFile(path.join(output, relative), body); generated.set(relative, records.map(record => record.relative)); }
    return records[0].tag.trimEnd().replace(records[0].source, '/' + relative) + '\n';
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
      ? /(?:<script\b(?![^>]*\b(?:data-board-prefetch|data-state-prefetch))[^>]*\bsrc=['"][^'"]+['"][^>]*>\s*<\/script>\s*){2,}/gi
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
