import {sha256Hex} from "./_state_storage.js";

// Transport only. Filtering is applied to an already authorised read. The
// write protocol, CAS version, full export and stored document are unchanged.
function day(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
}
export async function planboardTransport(request, resolved, user) {
  if (request.headers.get("X-CWS-Board-Read") !== "1" || !resolved.exists ||
      !["admin","planner"].includes(user.role) || user.supportSession || user.supportReadOnly ||
      user.supportSessionId || (user.accessScope && user.accessScope !== "company") || user.departmentIds?.length) return null;
  const state = resolved.state, rows = state?.planningAssignments;
  if (!Array.isArray(rows) || !rows.length) return null;
  const range = request.headers.get("X-CWS-Board-Range") || "";
  const [start,end] = range.split("/");
  const digest = request.headers.get("X-CWS-Board-Remainder") || "";
  const {planningAssignments: ignored, ...rest} = state;
  // Retain exact original positions, including duplicate or legacy entries.
  // Never omit anything based solely on a version or a browser date.
  if (range.length === 21 && day(start) && day(end) && start <= end && /^[a-f0-9]{64}$/.test(digest)) {
    const included = [], outside = [];
    rows.forEach((row,index) => {
      if (day(row?.date) && (row.date < start || row.date > end)) outside.push(row);
      else included.push([index,row]);
    });
    if (outside.length && await sha256Hex(JSON.stringify(outside)) === digest) {
      const body = JSON.stringify({rest,count:rows.length,start,end,digest,included});
      if (body.length < resolved.raw.length) return {format:"range-v1",body};
    }
  }
  // With a cold cache, a changed history or different permissions we need a
  // complete authoritative snapshot. Compact uniform large tables by column,
  // preserving every original value. Mixed schemas keep the legacy encoding.
  if (rows.length < 500 || !rows[0] || typeof rows[0] !== "object" || Array.isArray(rows[0])) return null;
  const keys = Object.keys(rows[0]);
  if (!keys.length || keys.length > 64 || rows.length * keys.length > 450000) return null;
  for (const row of rows) {
    if (!row || typeof row !== "object" || Array.isArray(row)) return null;
    const names = Object.keys(row);
    if (names.length !== keys.length || names.some((name,i)=>name!==keys[i])) return null;
  }
  const columns = keys.map(key => rows.map(row => row[key]));
  const body = JSON.stringify({rest,keys,columns,count:rows.length});
  return body.length < resolved.raw.length ? {format:"columns-v1",body} : null;
}
