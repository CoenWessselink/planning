import { LEGAL_PACKAGE as legacyPackage } from './_legal_documents_v2.js';
import { LEGAL_PACKAGE as currentPackage } from './_legal_documents.js';
import { httpError } from './_validation.js';

export const LEGAL_PACKAGE_VERSION = 'cws-b2b-2026-12-29-v3';
const requiredDocuments = ['terms','processing','exit'];
export async function legalHash(value) {
  const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(String(value)));
  return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
}
const publicDocument = ({id,title,version,url,pdfUrl,sha256,pdfSha256}) => ({id,title,version,url,pdfUrl,sha256,...(pdfSha256?{pdfSha256}:{})});

// Old orders keep their historical version. Only a new, expressly accepted
// package receives full-content evidence; never manufacture proof afterwards.
export async function legalPackage(version) {
  const LEGAL_PACKAGE = version === LEGAL_PACKAGE_VERSION ? currentPackage : version === legacyPackage.version ? legacyPackage : null;
  if (!LEGAL_PACKAGE) return null;
  if(LEGAL_PACKAGE?.version !== version || !Array.isArray(LEGAL_PACKAGE.documents) ||
    requiredDocuments.some(id=>!LEGAL_PACKAGE.documents.some(d=>d.id===id))) {
    throw httpError('De contractdocumenten zijn tijdelijk niet beschikbaar. Probeer het later opnieuw.',503,'LEGAL_DOCUMENTS_UNAVAILABLE');
  }
  for(const doc of LEGAL_PACKAGE.documents) {
    if(!doc.title || !doc.version || !doc.content || !/^\/assets\/legal\/[a-zA-Z0-9_.-]+\.(?:html|txt)$/.test(doc.url||'') ||
      !/^\/assets\/legal\/[a-zA-Z0-9_.-]+\.pdf$/.test(doc.pdfUrl||'') ||
      !/^[a-f0-9]{64}$/.test(doc.sha256||'') || await legalHash(doc.content)!==doc.sha256) {
      throw httpError('De contractdocumenten konden niet worden gecontroleerd.',503,'LEGAL_DOCUMENTS_UNAVAILABLE');
    }
  }
  const manifest={version,documents:LEGAL_PACKAGE.documents.map(publicDocument),
    businessDeclaration:LEGAL_PACKAGE.businessDeclaration || 'Ik handel uitsluitend voor een bedrijf of zelfstandig beroep en ben bevoegd om deze overeenkomst namens dit bedrijf te sluiten.',
    consentText:LEGAL_PACKAGE.consentText || 'Ik ga akkoord met de algemene voorwaarden inclusief abonnementsafspraken, verwerkersovereenkomst en exitbijlage en heb deze kunnen opslaan.',
    privacyNotice:'Lees hoe wij persoonsgegevens gebruiken in de privacyverklaring. Dit is informatie, geen toestemming voor marketing.'};
  return {...manifest,sha256:await legalHash(JSON.stringify(manifest)),content:LEGAL_PACKAGE.documents};
}
export const publicLegalPackage = bundle => bundle ? Object.fromEntries(Object.entries(bundle).filter(([key])=>key!=='content')) : null;
export function assertLegalConsent(bundle,body,billing) {
  if(!bundle)return;
  if(body.legalDigest!==bundle.sha256)throw httpError('De voorwaarden zijn gewijzigd of niet geladen. Open de betaalpagina opnieuw en controleer de documenten.',409,'LEGAL_PACKAGE_CHANGED');
  if(body.acceptBusiness!==true)throw httpError('Bevestig dat u zakelijk handelt en bevoegd bent dit bedrijf te vertegenwoordigen.',400,'BUSINESS_DECLARATION_REQUIRED');
  if(billing.country==='NL'&&billing.registrationId&&!/^\d{8}$/.test(billing.registrationId||''))throw httpError('Een opgegeven KvK-nummer moet acht cijfers hebben.',400,'BUSINESS_REGISTRATION_REQUIRED');
  if(body.acceptTerms!==true)throw httpError('Accepteer de algemene voorwaarden, verwerkersovereenkomst en exitbijlage.',400,'TERMS_ACCEPTANCE_REQUIRED');
}
export async function legalEvidence({bundle,orderId,attemptNo,companyId,companyName,identity,billing,plan,seller,recurring,acceptedAt}) {
  if(!bundle)return null;
  const id=crypto.randomUUID();
  const snapshot={format:'cws-contract-evidence-v1',id,orderId,attemptNo,companyId,companyName,
    acceptedBy:identity.email,...(identity.unverifiedPurchase?{identitySource:"buyer-supplied-email-before-login"}:{}),acceptedAt,packageVersion:bundle.version,packageSha256:bundle.sha256,
    businessDeclaration:{text:bundle.businessDeclaration,accepted:true},agreement:{text:bundle.consentText,accepted:true},
    recurringConsent:Boolean(recurring),billing,plan,seller,
    documents:bundle.content.map(doc=>({...publicDocument(doc),content:doc.content}))};
  return {id,snapshot,packageVersion:bundle.version,packageSha256:bundle.sha256,acceptedAt,acceptedBy:identity.email,orderId,attemptNo,companyId};
}
export function insertLegalEvidence(db,evidence,previous=null) {
  const values=[evidence.id,evidence.companyId,evidence.orderId,evidence.attemptNo,evidence.packageVersion,evidence.packageSha256,JSON.stringify(evidence.snapshot),evidence.acceptedBy,evidence.acceptedAt];
  const guard=previous?` WHERE EXISTS(SELECT 1 FROM cws_billing_orders WHERE id=? AND company_id=? AND payment_id=? AND attempt_no=? AND status IN('failed','canceled','expired') AND paid_at IS NULL AND (last_error_code IS NULL OR last_error_code<>'PREVIOUS_PAYMENT_REVIEW_REQUIRED'))`:'';
  if(previous)values.push(evidence.orderId,evidence.companyId,previous.payment_id,previous.attempt_no);
  return db.prepare('INSERT INTO cws_legal_acceptances(id,company_id,order_id,attempt_no,package_version,package_sha256,snapshot_json,accepted_by,accepted_at) SELECT ?,?,?,?,?,?,?,?,?'+guard).bind(...values);
}
export async function acceptedLegalEvidence(db,order) {
  if(!order?.legal_acceptance_id)return null;
  return db.prepare('SELECT * FROM cws_legal_acceptances WHERE id=? AND company_id=?').bind(order.legal_acceptance_id,order.company_id).first();
}
