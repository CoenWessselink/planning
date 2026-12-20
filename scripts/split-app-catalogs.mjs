import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import {minify} from 'terser';

// Only the application shell and full board share this loader. Public pages,
// management screens, exports and other standalone layers keep their catalogues.
export async function splitAppCatalogs(output) {
  const read = name => readFile(path.join(output, name), 'utf8');
  const writeAsset = async (label, text) => {
    const hash = createHash('sha256').update(text).digest('hex').slice(0,20);
    const url = '/js/core/cws-locale-' + label + '-' + hash + '.js';
    await writeFile(path.join(output, url), text);
    return url;
  };
  let dictionary;
  vm.runInNewContext(await read('js/core/locale-catalog.js'), {
    window:{CWSLocale:{register(entries) {
      if (dictionary) throw Error('Expected one source catalogue');
      dictionary = entries;
    }}}
  });
  const entries = Object.entries(dictionary);
  if (!entries.length) throw Error('Empty application catalogue');
  const paths = {};
  for (const language of ['en','de']) {
    const translated = entries.map(([key, translations]) => {
      if (typeof translations[language] !== 'string') throw Error('Missing '+ language + ' entry for ' + key);
      return [key, translations[language]];
    });
    const data = JSON.stringify(Object.fromEntries(translated));
    paths[language] = await writeAsset(language, 'window.CWSLocale.registerCatalog("' + language + '",' + data + ');\n');
  }
  const helper = await read('js/core/locale.js');
  const compiled = await minify(helper+'\n;window.CWSLocale.installCatalogs(' + JSON.stringify(paths) + ');', {
    ecma:2022, compress:{passes:2,unsafe:false}, mangle:{toplevel:false}, keep_fnames:true
  });
  const loader = await writeAsset('app', compiled.code+'\n');
  for (const file of ['index.html','app/index.html','layers/laag14_afdelingsplanning.html']) {
    const html = await read(file);
    const pair = /<script src="\/js\/core\/locale\.js\?v=[\w-]+"><\/script>\s*(?:<script src="\/js\/core\/locale-catalog\.js\?v=[\w-]+"><\/script>|<script>if\(window\.CWSLocale\?\.get\(\)!=="nl"\)document\.write\('<script src="\/js\/core\/locale-catalog\.js\?v=[\w-]+"><\\\/script>'\);<\/script>)/g;
    if ([...html.matchAll(pair)].length !== 1) throw Error('Unexpected locale entry in '+file);
    await writeFile(path.join(output,file),html.replace(pair,'<script src="'+loader+'"></script>'));
  }
  return {loader, paths};
}
