const VIDEO_PATHS = new Set(['/assets/website/product-demo.mp4', '/assets/website/planning-delen.mp4']);

function requestedRange(value) {
  // Only a single byte range is supported. Ignore malformed/multipart ranges
  // rather than return a misleading multipart response or parse unbounded input.
  if (!value || value.length > 256) return null;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(value.trim());
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? BigInt(match[1]) : null;
  const end = match[2] ? BigInt(match[2]) : null;
  if (start !== null && end !== null && end < start) return null;
  return { start, end };
}

function ifRangeMatches(value, headers) {
  if (!value) return true;
  // Weak validators cannot safely join byte ranges from different responses.
  if (value.startsWith('"')) return value === headers.get('ETag');
  if (value.startsWith('W/')) return false;
  const modified = headers.get('Last-Modified');
  const modifiedAt = Date.parse(modified || '');
  const responseAt = Date.parse(headers.get('Date') || '');
  // A date is only a strong validator when the cached response is at least
  // 60 seconds newer (RFC 9110, sections 8.8.2.2 and 13.1.5).
  return value === modified && Number.isFinite(modifiedAt) &&
    Number.isFinite(responseAt) && responseAt - modifiedAt >= 60_000;
}

export async function onRequest(context) {
  const { request } = context;
  if (!VIDEO_PATHS.has(new URL(request.url).pathname)) {
    return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD', 'Cache-Control': 'no-store' } });
  }

  // Pages' static asset server returns the full file for Range requests. Ask
  // next() for that same local asset, without range modifiers, so future static
  // range support cannot accidentally make us slice an already partial file.
  const assetHeaders = new Headers(request.headers);
  assetHeaders.delete('Range');
  assetHeaders.delete('If-Range');
  assetHeaders.set('Accept-Encoding', 'identity');
  const source = await context.next(new Request(request, { headers: assetHeaders }));
  const headers = new Headers(source.headers);
  const isVideo = source.status === 200 && /^video\/mp4(?:\s*;|$)/i.test(headers.get('Content-Type') || '');
  const encoding = headers.get('Content-Encoding');
  const supportsRanges = isVideo && (!encoding || encoding.toLowerCase() === 'identity');
  if (supportsRanges) headers.set('Accept-Ranges', 'bytes');

  // Range is defined for GET only. HEAD keeps the complete file's metadata and
  // has no body, including when a client sends an otherwise valid Range header.
  if (request.method === 'HEAD') {
    await source.body?.cancel();
    return new Response(null, { status: source.status, statusText: source.statusText, headers });
  }
  const range = requestedRange(request.headers.get('Range'));
  if (!supportsRanges || !range || !ifRangeMatches(request.headers.get('If-Range'), headers)) {
    // Preserve 304, redirects, failures and normal streaming GET responses.
    return new Response(source.body, { status: source.status, statusText: source.statusText, headers });
  }

  // This route handles only the two bundled product videos.
  // Use its real bytes, not a client-supplied size or an arbitrary fetch URL.
  const bytes = await source.arrayBuffer();
  const total = BigInt(bytes.byteLength);
  let start, end;
  if (range.start === null) {
    start = range.end >= total ? 0n : total - range.end;
    end = total - 1n;
  } else {
    start = range.start;
    end = range.end === null || range.end >= total ? total - 1n : range.end;
  }
  if (total === 0n || start >= total || end < start) {
    headers.set('Content-Range', `bytes */${total}`);
    headers.set('Content-Length', '0');
    headers.set('Cache-Control', 'no-store');
    return new Response(null, { status: 416, headers });
  }

  const partial = bytes.slice(Number(start), Number(end + 1n));
  headers.set('Content-Range', `bytes ${start}-${end}/${total}`);
  headers.set('Content-Length', String(partial.byteLength));
  // A content digest of the complete message would be wrong for this slice.
  headers.delete('Content-MD5');
  headers.delete('Content-Digest');
  return new Response(partial, { status: 206, headers });
}
