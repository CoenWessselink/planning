import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';

export async function buildOfflineReader(dist) {
  const text = relative => readFile(path.join(dist, relative), 'utf8');
  const hash = data => createHash('sha256').update(data).digest('base64');
  const [css, js, worker] = await Promise.all(['css/offline-reader.css','js/core/offline-reader.js','js/core/offline-worker.js'].map(text));
  const html = '<!doctype html><html lang="nl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>CWS Planning · Offline</title><style>'+css+'</style><body data-cws-offline="reader"><main class="cws-offline"></main><script>'+js+'</script></body></html>';
  const policy = "default-src 'none'; script-src 'sha256-"+hash(js)+"'; style-src 'sha256-"+hash(css)+"'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
  await writeFile(path.join(dist,'app','offline-worker.js'),'const READER_HTML='+JSON.stringify(html)+',READER_POLICY='+JSON.stringify(policy)+';\n'+worker);
}
