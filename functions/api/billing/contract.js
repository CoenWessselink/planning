import { errorResponse, httpError, responseHeaders } from '../_shared.js';
import { requireCompanyContext } from '../_tenancy.js';
import { getCompanyOrder } from '../_billing.js';
import { acceptedLegalEvidence } from '../_legal.js';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export async function contractResponse(scope,orderId,format) {
    const order=await getCompanyOrder(scope.db,scope.tenantId,orderId);
    const evidence=await acceptedLegalEvidence(scope.db,order);
    if(!evidence)throw httpError('Bij deze oudere bestelling is alleen de oorspronkelijke voorwaardenversie geregistreerd; er wordt geen achteraf gemaakte acceptatieverklaring verstrekt.',404,'LEGAL_EVIDENCE_NOT_AVAILABLE');
    const snapshot=JSON.parse(evidence.snapshot_json);
    const json=format==='json';
    const body=json?JSON.stringify(snapshot,null,2):`<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CWS Planning — contractregistratie</title><style>body{font:16px/1.6 system-ui,sans-serif;max-width:900px;margin:40px auto;padding:0 24px;color:#162a3e}h1,h2{line-height:1.2}dt{font-weight:700}dd{margin:0 0 .7em}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}.hash{font-size:12px;overflow-wrap:anywhere}section{border-top:1px solid #bdc9d4;margin-top:3em;padding-top:1em}@media print{body{margin:0;max-width:none}section{break-before:page}h2{break-after:avoid}}</style></head><body><h1>CWS Planning — contractregistratie</h1><p>Dit bestand bevat de bij deze betaalpoging aangeboden documenten en de geregistreerde verklaringen. De registratie op zichzelf is geen bewijs dat een betaling is geslaagd.</p><dl><dt>Bedrijf</dt><dd>${esc(snapshot.companyName)} (${esc(snapshot.companyId)})</dd><dt>Bestelling en betaalpoging</dt><dd>${esc(snapshot.orderId)} / ${snapshot.attemptNo}</dd><dt>Geaccepteerd door</dt><dd>${esc(snapshot.acceptedBy)}</dd><dt>Geaccepteerd op (UTC)</dt><dd>${esc(snapshot.acceptedAt)}</dd><dt>Documentpakket</dt><dd>${esc(snapshot.packageVersion)}</dd><dt>Zakelijke verklaring</dt><dd>${esc(snapshot.businessDeclaration.text)}</dd><dt>Akkoord</dt><dd>${esc(snapshot.agreement.text)}</dd><dt>Automatische vervolgbetaling</dt><dd>${snapshot.recurringConsent?'Uitdrukkelijk geaccepteerd bij de bestelling':'Geen terugkerende betaaltoestemming vastgelegd'}</dd></dl><h2>Bestelgegevens</h2><pre>${esc(JSON.stringify({billing:snapshot.billing,plan:snapshot.plan,seller:snapshot.seller},null,2))}</pre><p class="hash">SHA-256 documentpakket: ${esc(snapshot.packageSha256)}</p>${snapshot.documents.map(doc=>`<section><h2>${esc(doc.title)}</h2><p>Versie ${esc(doc.version)}</p><p class="hash">SHA-256 tekst: ${esc(doc.sha256)}${doc.pdfSha256?'<br>SHA-256 oorspronkelijke PDF: '+esc(doc.pdfSha256):''}</p><pre>${esc(doc.content)}</pre></section>`).join('')}</body></html>`;
    return new Response(body,{status:200,headers:responseHeaders({'Content-Type':json?'application/json; charset=utf-8':'text/html; charset=utf-8','Content-Disposition':`attachment; filename="cws-contract-${order.id}.${json?'json':'html'}"`,'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",'X-CWS-Company':scope.tenantId})});
}
export async function onRequestGet(context) {
  try {
    const scope=await requireCompanyContext(context,{admin:true,allowInactive:true}),url=new URL(context.request.url);
    return await contractResponse(scope,url.searchParams.get('orderId'),url.searchParams.get('format'));
  }catch(error){return errorResponse(error);}
}
