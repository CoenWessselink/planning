// Only the browser worker sees the model and optional parts list. No file uploads.
const MIB = 1024 * 1024;
const limits = {rvt: 100, ifc: 100, step: 60, stp: 60, csv: 12};

function checkFile(file, isList = false) {
  const ext = file?.name?.split('.').pop()?.toLowerCase();
  if (!file || !(file instanceof Blob) || !(isList ? ext === 'csv' : ['ifc','step','stp','rvt'].includes(ext))) {
    throw new Error(isList ? 'Kies een CSV-stuklijst.' : 'Kies een RVT-, IFC-, STEP- of STP-bestand.');
  }
  if (!file.size) throw new Error('Het gekozen bestand is leeg.');
  if (file.size > limits[ext] * MIB) throw new Error('Het bestand is te groot. De limiet voor ' + ext.toUpperCase() + ' is ' + limits[ext] + ' MiB.');
  return ext;
}

/** All returned mesh positions are world coordinates in metres, Z up.
 *  Strings from the model or CSV are untrusted: render them as textContent.
 *  A separate worker per import releases the full WASM heap after use.
 */
export async function readModel(file, csvFileOrNull = null, onProgress, signal) {
  const format = checkFile(file);
  if (csvFileOrNull) checkFile(csvFileOrNull, true);
  const aborted = () => new DOMException('Inlezen geannuleerd.', 'AbortError');
  if (signal?.aborted) throw aborted();
  const report = typeof onProgress === 'function' ? onProgress : () => {};
  report(0);
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./reader-worker.js', import.meta.url), {name:'CWS-4D'});
    const cancel = () => finish(aborted());
    const timer = setTimeout(() => finish(new Error('Het inlezen duurt te lang. Probeer een kleiner deelmodel.')), 180000);
    function finish(err, result) {
      clearTimeout(timer);
      signal?.removeEventListener('abort',cancel);
      worker.terminate();
      if (err) reject(err);
      else {
        try { report(1); resolve(result); } catch (e) { reject(e); }
      }
    }
    worker.onerror = worker.onmessageerror = e => {
      e.preventDefault();
      finish(new Error('De modellezer kon niet worden uitgevoerd. Herlaad de pagina of probeer een kleiner model.'));
    };
    worker.onmessage = ({data}) => {
      if (typeof data.progress === 'number') {
        try { report(data.progress); } catch (e) { finish(e); }
      } else if (data.error) finish(new Error(data.error));
      else finish(null, data);
    };
    signal?.addEventListener('abort',cancel,{once:true});
    if (signal?.aborted) return cancel();
    try { worker.postMessage({format, file, csv: csvFileOrNull}); } catch (err) { finish(err); }
  });
}
