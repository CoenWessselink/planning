import assert from 'node:assert/strict';
import test from 'node:test';
import {mkdtemp, mkdir, readFile, writeFile, rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {customerReview} from '../../../website/customer-review.mjs';
import {customerProof, addCustomerProof} from '../../../scripts/growth/customer-proof.mjs';
import {practicePath, specialSlugs} from '../../../scripts/growth/practice.mjs';

test('opening uses the exact approved first sentence and identifies translated statements', () => {
  for (const l of ['nl', 'de', 'en']) {
    const c = customerReview[l], proof = customerProof(l);
    assert.ok(c.quote.startsWith(c.short));
    assert.ok(proof.includes('<p>' + c.short + '</p>'));
    assert.ok(proof.includes(practicePath(l, specialSlugs[l][0])));
    if (l !== 'nl') assert.ok(proof.includes(c.note));
    assert.ok(!/rating|score|%|reviewRating|aggregateRating/.test(proof));
  }
});

test('build places proof before the opening actions and dates home and customer pages separately', async t => {
  const out = await mkdtemp(path.join(os.tmpdir(), 'customer-proof-'));
  t.after(() => rm(out, {recursive:true, force:true}));
  await mkdir(path.join(out, 'assets/cws-growth'), {recursive:true});
  const paths = ['/', '/en/', '/de/', ...['nl','de','en'].map(l => practicePath(l,specialSlugs[l][0])), '/tarieven/'];
  await writeFile(path.join(out,'sitemap.xml'), '<urlset>' + paths.map(p => '<url><loc>https://www.cws-planning.com' + p + '</loc><lastmod>2026-12-19</lastmod></url>').join('') + '</urlset>');
  for (const l of ['nl','de','en']) {
    const dir = path.join(out, l === 'nl' ? '' : l); await mkdir(dir,{recursive:true});
    await writeFile(path.join(dir,'index.html'), '<html><head></head><body><main><section><div class="hero-copy"><h1>Planning</h1><p class="lead">Start</p><div data-home-actions>Try</div></div></section><section data-customer-review="tasche-staalbouw">' + customerReview[l].quote + '</section></main></body></html>');
  }
  await addCustomerProof(out);
  for (const l of ['nl','de','en']) {
    const html = await readFile(path.join(out,l === 'nl' ? '' : l,'index.html'),'utf8');
    assert.ok(html.indexOf('data-customer-proof=') < html.indexOf('data-home-actions'));
    assert.ok(html.includes(customerReview[l].quote));
    assert.equal([...html.matchAll(/data-customer-proof=/g)].length, 1);
  }
  const sitemap = await readFile(path.join(out,'sitemap.xml'),'utf8');
  assert.equal([...sitemap.matchAll(/2026-12-20/g)].length, 3);
  assert.equal([...sitemap.matchAll(/2026-12-21/g)].length, 3);
  for (const prefix of ['/', '/en/', '/de/']) assert.ok(sitemap.includes(prefix+'</loc><lastmod>2026-12-21'));
  assert.ok(sitemap.includes('/tarieven/</loc><lastmod>2026-12-19'));
  await assert.rejects(() => addCustomerProof(out), /anchor changed/);
});
