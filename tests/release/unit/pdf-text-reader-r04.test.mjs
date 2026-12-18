import test from 'node:test';
import assert from 'node:assert/strict';
import {cwsPdfText} from '../helpers/pdf-text.mjs';
import {selectionPdf} from '../../../functions/api/_board_selection_pdf.js';
import {writeCwsPages} from '../../../functions/api/_billing_pdf.js';
test('portable reader decodes actual embedded PDF Unicode maps and scoped page text without using the writer font map',()=>{
 const doc={columns:[{id:'name',name:'Werk',width:160}],rows:[{id:'visible',cells:{name:{text:'Ketentest R10 – 4 uur / €40, façade'}}}]},pdf=selectionPdf(doc,{name:'Beperkte revisie',sequence:1,version:2,createdAt:'2026-12-18T00:00:00Z',period:{start:'2026-12-07',end:'2026-12-13'},lang:'nl'});
 const text=cwsPdfText(pdf);for(const value of ['Ketentest R10','4 uur','€40','façade','Beperkte revisie'])assert.ok(text.includes(value),value);assert.ok(!text.includes('Hal Zuid'));
 // Deliberately unknown glyph in real PDF content must fail, not yield an
 // empty result that could make a negative confidentiality assertion pass.
 assert.throws(()=>cwsPdfText(writeCwsPages([['BT /F1 10 Tf <ffff> Tj ET']],'nl-NL')),/Unmapped/);assert.throws(()=>cwsPdfText(Buffer.from('not a PDF')),/PDF required/);
});
