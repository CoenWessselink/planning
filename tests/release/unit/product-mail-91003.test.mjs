import test from 'node:test';
import assert from 'node:assert/strict';
import contract from '../../../functions/api/product-mail.json' with {type:'json'};
import {productEventMail} from '../../../functions/api/_product_mail.js';
for(const [product,brand] of Object.entries(contract.brands)){
  for(const name of Object.keys(contract.events)){
    test(product+' · '+name,()=>{
      const coded=['verification','sign_in_code'].includes(name);
      const opts={details:{Project:'Hal <Klant>',Access:'Read only'},expires:'17 December 2026 12:00 UTC',...(coded?{code:'01234567'}:{url:'https://'+brand.hosts[0]+'/'} )};
      const {html,text,subject}=productEventMail(product,name,opts);
      assert.ok(html.includes('<html lang="en">'));if(product==='planning'){
        assert.doesNotMatch(html,/<img\b|\bsrc=|width="560"|max-width:560px|\[if mso\]/i);
        assert.match(html,/>CWS<\/td>/);assert.match(html,/>Planning<\/td>/);
        assert.match(html,/width="100%"/);
      }else assert.ok(html.includes(brand.logo));
      assert.ok(html.includes('mailto:'+brand.contact));assert.ok(html.includes('Hal &lt;Klant&gt;'));
      assert.ok(text.includes('Hal <Klant>'));assert.ok(text.startsWith(subject));
      if(coded){assert.ok(html.includes('01234567'));assert.ok(text.includes('Do not share'));}
      assert.throws(()=>productEventMail(product,name,{...opts,url:'https://third-party.example/'}));
    });
  }
}
