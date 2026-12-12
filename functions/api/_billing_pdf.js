import { language } from './_navigation.js';
const INVOICE_COPY = Object.freeze({
  nl:{locale:'nl-NL',invoice:'Factuur',credit:'Creditfactuur',issued:'Factuurdatum',test:'TESTDOCUMENT — geen fiscale factuur of bewijs van live betaling',from:'Van',to:'Aan',registration:'KvK / registratie',vat:'Btw',description:'Omschrijving',net:'Exclusief btw',refund:'Terugbetaling',period:'Periode',until:'tot',through:'t/m',subtotal:'Subtotaal',total:'Totaal',refunded:'Verwerkt op de oorspronkelijke betaling.',paid:date=>`Betaald op ${date} via Mollie.`,payment:'Betalingskenmerk',order:'Bestelkenmerk',page:(i,n)=>`Pagina ${i} van ${n}`},
  de:{locale:'de-DE',invoice:'Rechnung',credit:'Gutschrift',issued:'Rechnungsdatum',test:'TESTDOKUMENT — keine Steuerrechnung und kein Nachweis einer echten Zahlung',from:'Von',to:'An',registration:'Handelsregister',vat:'MwSt.',description:'Beschreibung',net:'Ohne MwSt.',refund:'Rückerstattung',period:'Zeitraum',until:'bis',through:'bis einschließlich',subtotal:'Zwischensumme',total:'Gesamtbetrag',refunded:'Über die ursprüngliche Zahlung abgewickelt.',paid:date=>`Am ${date} über Mollie bezahlt.`,payment:'Zahlungsreferenz',order:'Bestellreferenz',page:(i,n)=>`Seite ${i} von ${n}`},
  en:{locale:'en-GB',invoice:'Invoice',credit:'Credit note',issued:'Invoice date',test:'TEST DOCUMENT — not a tax invoice or evidence of a live payment',from:'From',to:'To',registration:'Business registration',vat:'VAT',description:'Description',net:'Excluding VAT',refund:'Refund',period:'Period',until:'to',through:'through',subtotal:'Subtotal',total:'Total',refunded:'Processed against the original payment.',paid:date=>`Paid on ${date} through Mollie.`,payment:'Payment reference',order:'Order reference',page:(i,n)=>`Page ${i} of ${n}`},
});

import { invoiceFonts } from './_billing_font.js';
const parse=(s)=>{try{return JSON.parse(s||'{}');}catch{return{};}};
const encode=s=>new TextEncoder().encode(s);
const join=arrays=>{const out=new Uint8Array(arrays.reduce((n,a)=>n+a.length,0));let at=0;for(const a of arrays){out.set(a,at);at+=a.length;}return out;};
const hex=n=>n.toString(16).padStart(4,'0');
const utf16=c=>{const n=c.codePointAt(0);return n<65536?hex(n):hex(0xD800+((n-65536)>>10))+hex(0xDC00+((n-65536)&1023));};
const fontBytes={};
for(const [kind,font]of Object.entries(invoiceFonts))fontBytes[kind]=Uint8Array.from(atob(font.data),c=>c.charCodeAt(0));
function clean(value){return String(value??'').replace(/[\r\n\t]/g,' ');}
export function supportsInvoiceText(value){return[...clean(value)].every(c=>invoiceFonts.regular.map[c.codePointAt(0)]!==undefined&&invoiceFonts.bold.map[c.codePointAt(0)]!==undefined);}
function glyphHex(value,font){return[...clean(value)].map(c=>{const gid=font.map[c.codePointAt(0)];if(gid===undefined)throw Object.assign(new Error('Een teken in de factuurgegevens wordt nog niet ondersteund door het factuurlettertype.'),{status:422,code:'INVOICE_CHARACTER_UNSUPPORTED'});return hex(gid);}).join('');}
function measure(value,size=10,bold=false){const font=invoiceFonts[bold?'bold':'regular'];return[...clean(value)].reduce((w,c)=>w+(font.widths[font.map[c.codePointAt(0)]]||0)*size/1000,0);}
function wrap(value,width=225,size=10){
  const lines=[];let line='';
  for(const word of clean(value).split(/\s+/)){
    const candidate=line?line+' '+word:word;
    if(measure(candidate,size)<=width){line=candidate;continue;}
    if(line){lines.push(line);line='';}
    for(const c of word){if(line&&measure(line+c,size)>width){lines.push(line);line='';}line+=c;}
  }
  if(line)lines.push(line);return lines.length?lines:[''];
}
const formatAmount=(value,locale)=>new Intl.NumberFormat(locale,{style:'currency',currency:'EUR'}).format(Number(value)/100);
function formatDate(value,locale){if(!value)return'—';const normalized=/^\d{4}-\d{2}-\d{2} \d/.test(value)?value.replace(' ','T')+'Z':value;return new Date(normalized).toLocaleDateString(locale,{timeZone:'Europe/Amsterdam'});}
export function invoiceNumber(row){const year=String(row.issued_at||'').slice(0,4);return`${row.mode==='test'?'TEST-':''}${row.kind==='credit'?'CN':'CWS'}-${year}-${String(row.id).padStart(6,'0')}`;}
function fontCMap(font){const map=new Map();for(const [cp,gid]of Object.entries(font.map)){if(!map.has(gid))map.set(gid,utf16(String.fromCodePoint(Number(cp))));}const entries=[...map.entries()];const lines=['/CIDInit /ProcSet findresource begin','12 dict begin','begincmap','/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def','/CMapName /CWSUnicode def','/CMapType 2 def','1 begincodespacerange','<0000> <FFFF>','endcodespacerange'];for(let i=0;i<entries.length;i+=100){const part=entries.slice(i,i+100);lines.push(part.length+' beginbfchar',...part.map(([id,code])=>`<${hex(id)}> <${code}>`),'endbfchar');}lines.push('endcmap','CMapName currentdict /CMap defineresource pop','end','end');return encode(lines.join('\n'));}
function stream(bytes,extra=''){return join([encode(`<< /Length ${bytes.length} ${extra} >>\nstream\n`),bytes,encode('\nendstream')]);}
export function invoicePdf(row){
  const data={...parse(row.snapshot_json),amountCents:row.amount_cents,taxCents:row.tax_cents,totalCents:row.total_cents};
  const copy=INVOICE_COPY[language(data.language)],amount=value=>formatAmount(value,copy.locale),date=value=>formatDate(value,copy.locale);
  const seller=data.seller||{},buyer=data.billing||{};const pages=[[]];let commands=pages[0];
  const text=(x,y,value,size=11,bold=false,color='0.08 0.16 0.24')=>commands.push(`BT /${bold?'F2':'F1'} ${size} Tf ${color} rg 1 0 0 1 ${x} ${y} Tm <${glyphHex(value,invoiceFonts[bold?'bold':'regular'])}> Tj ET`);
  const right=(x,y,value,size=11,bold=false)=>text(x-measure(value,size,bold),y,value,size,bold);
  // Match assets/website/cws-logo.svg using vector shapes and the embedded font.
  // The invoice stays self-contained; rendering never fetches a remote logo.
  const brandMark=(x,y,size)=>{
    const scale=size/64;
    commands.push(`q ${scale} 0 0 ${scale} ${x} ${y} cm 0.090196 0.419608 0.909804 rg 12 0 m 52 0 l 58.627 0 64 5.373 64 12 c 64 52 l 64 58.627 58.627 64 52 64 c 12 64 l 5.373 64 0 58.627 0 52 c 0 12 l 0 5.373 5.373 0 12 0 c h f 0.458824 0.882353 0.796078 rg 9 21 28 4 re f 27 13 28 4 re f Q`);
    text(x+(64-measure('CWS',22,true))*scale/2,y+33*scale,'CWS',22*scale,true,'1 1 1');
  };
  const header=()=>{commands.push('0.06 0.14 0.22 rg 0 744 595 98 re f');brandMark(42,772,42);text(96,793,'Planning',22,true,'1 1 1');text(96,767,row.kind==='credit'?copy.credit:copy.invoice,12,false,'0.8 0.88 1');};
  header();text(42,709,invoiceNumber(row),20,true);text(42,686,`${copy.issued} ${date(row.issued_at)}`,10);
  if(row.mode==='test')text(42,661,copy.test,10,true,'0.65 0.3 0.05');
  let y=625;text(42,y,copy.from,10,true);text(320,y,copy.to,10,true);y-=20;
  const sellerLines=[seller.legalName,seller.addressLine,`${seller.postalCode||''} ${seller.city||''}`,seller.country,seller.email,`${copy.registration}: ${seller.registrationId||'—'}`,`${copy.vat}: ${seller.vatId||'—'}`].flatMap(x=>wrap(x,225));
  const buyerLines=[buyer.name,buyer.addressLine,`${buyer.postalCode||''} ${buyer.city||''}`,buyer.country,buyer.email,...(buyer.vatId?[`${copy.vat}: ${buyer.vatId}`]:[])].flatMap(x=>wrap(x,225));
  sellerLines.forEach((v,i)=>text(42,y-i*14,v,10));buyerLines.forEach((v,i)=>text(320,y-i*14,v,10));y-=Math.max(sellerLines.length,buyerLines.length)*14+32;
  if(y<340){commands=[];pages.push(commands);header();text(42,708,invoiceNumber(row),18,true);y=654;}
  commands.push(`0.92 0.95 0.98 rg 42 ${y-8} 511 28 re f`);text(52,y+2,copy.description,10,true);right(543,y+2,copy.net,10,true);y-=28;
  const lines=wrap(`${row.kind==='credit'?copy.refund+' — ':''}${data.planName||'CWS Planning'}`,355,11);lines.forEach((v,i)=>text(52,y-i*16,v,11));right(543,y,amount(row.amount_cents),11);y-=lines.length*16+8;
  text(52,y,`${copy.period}: ${date(data.accessFrom||data.paidAt)} ${data.accessFrom?copy.until:copy.through} ${date(data.accessUntil)}`,10);y-=30;
  commands.push(`0.83 0.88 0.92 RG 42 ${y} m 553 ${y} l S`);y-=26;
  text(330,y,copy.subtotal,11);right(543,y,amount(row.amount_cents),11);y-=22;text(330,y,`${copy.vat} ${Number(data.taxRateBps||0)/100}%`,11);right(543,y,amount(row.tax_cents),11);y-=28;
  text(330,y,copy.total,14,true);right(543,y,amount(row.total_cents),14,true);y-=34;
  text(42,y,row.kind==='credit'?copy.refunded:copy.paid(date(data.paidAt)),10);y-=20;text(42,y,`${copy.payment}: ${data.paymentId||'—'}`,9);y-=16;text(42,y,`${copy.order}: ${row.order_id}`,9);
  pages.forEach((page,i)=>{commands=page;wrap(seller.legalName||'CWS Planning',360,9).slice(0,2).forEach((line,n)=>text(42,52-n*12,line,9));right(553,52,copy.page(i+1,pages.length),9);});
  return writeCwsPages(pages,copy.locale);
}

// Shared by the invoice and board PDF renderers. Only the page geometry and
// language differ. No network lookups are needed to embed the original fonts.
export function writeCwsPages(pages,locale,width=595,height=842){
  if(!['nl-NL','de-DE','en-GB'].includes(locale))throw new Error('Unsupported PDF locale');
  const objects=[];const add=value=>{objects.push(typeof value==='string'?encode(value):value);return objects.length;};const rootId=add(''),pagesId=add('');
  const fonts={};
  for(const [kind,font]of Object.entries(invoiceFonts)){
    const name=kind==='bold'?'CWSOpenSansBold':'CWSOpenSansRegular';const fileId=add(stream(fontBytes[kind],`/Length1 ${fontBytes[kind].length}`));
    const descriptor=add(`<< /Type /FontDescriptor /FontName /${name} /Flags 32 /FontBBox [${font.bbox.join(' ')}] /ItalicAngle 0 /Ascent ${font.ascent} /Descent ${font.descent} /CapHeight ${font.capHeight} /StemV 80 /FontFile2 ${fileId} 0 R >>`);
    const descendant=add(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${name} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${descriptor} 0 R /DW 600 /W [0 [${font.widths.join(' ')}]] /CIDToGIDMap /Identity >>`);
    const unicode=add(stream(fontCMap(font)));fonts[kind]=add(`<< /Type /Font /Subtype /Type0 /BaseFont /${name} /Encoding /Identity-H /DescendantFonts [${descendant} 0 R] /ToUnicode ${unicode} 0 R >>`);
  }
  const ids=[];for(const page of pages){const content=add(stream(encode(page.join('\n'))));ids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 ${fonts.regular} 0 R /F2 ${fonts.bold} 0 R >> >> /Contents ${content} 0 R >>`));}
  objects[rootId-1]=encode(`<< /Type /Catalog /Lang (${locale}) /Pages ${pagesId} 0 R >>`);objects[pagesId-1]=encode(`<< /Type /Pages /Kids [${ids.map(id=>id+' 0 R').join(' ')}] /Count ${ids.length} >>`);
  const parts=[encode('%PDF-1.7\n% CWS embedded Open Sans\n')],offsets=[0];let length=parts[0].length;
  objects.forEach((object,i)=>{offsets.push(length);const item=join([encode(`${i+1} 0 obj\n`),object,encode('\nendobj\n')]);parts.push(item);length+=item.length;});
  const xref=length;let trailer=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`;offsets.slice(1).forEach(o=>{trailer+=`${String(o).padStart(10,'0')} 00000 n \n`;});trailer+=`trailer\n<< /Size ${objects.length+1} /Root ${rootId} 0 R >>\nstartxref\n${xref}\n%%EOF`;parts.push(encode(trailer));return join(parts);
}

export const pdfLayout={measure,wrap,text(value,bold){
  return glyphHex(value,invoiceFonts[bold?'bold':'regular']);
}};
