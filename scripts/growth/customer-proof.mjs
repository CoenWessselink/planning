import {readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {customerReview} from '../../website/customer-review.mjs';
import {practicePath, specialSlugs} from './practice.mjs';

const languages = ['nl', 'de', 'en'];
const esc = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

export function customerProof(language) {
  const c = customerReview[language];
  if (!c) throw Error('Unsupported customer statement language');
  const label = {nl:'Lees de klantervaring', de:'Kundenerfahrung lesen', en:'Read the customer experience'}[language];
  return '<figure class="customer-proof" data-customer-proof="tasche-staalbouw"><blockquote><p>' + esc(c.short) + '</p></blockquote><figcaption><strong>' + esc(customerReview.customer) + '</strong>' + (c.note ? '<span>' + esc(c.note) + '</span>' : '') + '<a href="' + practicePath(language, specialSlugs[language][0]) + '">' + label + ' <span aria-hidden="true">→</span></a></figcaption></figure>';
}

export async function addCustomerProof(out) {
  for (const language of languages) {
    const file = path.join(out, language === 'nl' ? '' : language, 'index.html');
    let html = await readFile(file, 'utf8');
    // Inside the opening copy, before its main actions. The complete customer
    // statement remains available on the linked customer case page.
    const lead = /(<div class="hero-copy">[\s\S]*?<p class="lead"[^>]*>[\s\S]*?<\/p>)/;
    if (!lead.test(html) || html.includes('data-customer-proof=')) throw Error('Customer proof anchor changed: ' + language);
    html = html.replace(lead, '$1' + customerProof(language)).replace('</head>', '<link rel="stylesheet" href="/assets/cws-growth/customer-proof.css?v=20261220-r01"></head>');
    await writeFile(file, html);
  }
  const updated = new Map(languages.flatMap(l => [
    [l === 'nl' ? '/' : '/' + l + '/', '2026-12-21'],
    [practicePath(l, specialSlugs[l][0]), '2026-12-20']
  ]));
  const sitemapFile = path.join(out, 'sitemap.xml');
  let sitemap = await readFile(sitemapFile, 'utf8');
  sitemap = sitemap.replace(/<url>([\s\S]*?)<\/url>/g, (all, body) => {
    const loc = body.match(/<loc>(.*?)<\/loc>/)?.[1];
    const date = loc && updated.get(new URL(loc).pathname);
    return date ? '<url>' + body.replace(/<lastmod>.*?<\/lastmod>/, '').replace('</loc>', '</loc><lastmod>' + date + '</lastmod>') + '</url>' : all;
  });
  await writeFile(sitemapFile, sitemap);
  await writeFile(path.join(out, 'assets/cws-growth/customer-proof.css'), `
.customer-proof{margin:22px 0;padding:16px 18px;border-left:3px solid #2472bd;background:#f1f7fc;border-radius:0 8px 8px 0;color:#234862}
.customer-proof blockquote{margin:0;padding:0;border:0;font-size:16px;line-height:1.55}.customer-proof blockquote p{margin:0}.customer-proof figcaption{display:flex;flex-wrap:wrap;align-items:center;gap:4px 14px;margin-top:10px;font-size:13px;line-height:1.5}.customer-proof figcaption>span{font-size:12px;color:#49627a}.customer-proof a{display:inline-flex;align-items:center;min-height:44px;color:#175a9a;text-decoration:underline;text-underline-offset:3px}.customer-proof a:focus-visible{outline:3px solid #1769d2;outline-offset:3px}
@media(max-width:760px){.customer-proof{padding:14px 16px}.customer-proof blockquote{font-size:15px}.customer-proof figcaption{gap:2px 12px}.customer-proof figcaption a{flex-basis:100%}}
`);
}
