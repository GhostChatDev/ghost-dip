import test from 'node:test';
import assert from 'node:assert/strict';
import {deskPage} from '../deskpage.mjs';
import {nextMode} from '../mode.mjs';

test('the page script is valid JavaScript and every element id the script uses exists in the page',()=>{
  const js=deskPage.slice(deskPage.lastIndexOf('<script>')+8,deskPage.lastIndexOf('</script>'));
  assert.doesNotThrow(()=>new Function(js),'the page script parses');
  const ids=new Set([...js.matchAll(/\$\('([a-z0-9]+)'\)/g)].map(m=>m[1]));
  const missing=[...ids].filter(id=>!deskPage.includes('id="'+id+'"'));
  assert.deepEqual(missing,[],'no script refers to an element that is not on the page');
});

test('the USDC card: limits shown, owner signs, the receipt decides, nothing is sent by the page itself',()=>{
  for(const id of ['usdccard','usdcmint','usdcusd','usdcgo','usdcdrop','usdcmsg','usdclog','usdclimits','usdcpill'])assert.ok(deskPage.includes('id="'+id+'"'),id);
  assert.match(deskPage,/post\('\/usdc\/start',\{mint:\$\('usdcmint'\)\.value\.trim\(\),usd:Number\(\$\('usdcusd'\)\.value\)\},key\)/);
  assert.match(deskPage,/wallet\.signTransaction\(tx\)/,'the owner signs in their own wallet');
  assert.match(deskPage,/post\('\/usdc\/submit',\{requestId:o\.requestId,signed:b64\(signed\.serialize\(\)\)\},key\)/);
  assert.match(deskPage,/cj\.state==='done'/);
  assert.match(deskPage,/\/usdc\/confirm/);
  assert.ok(!/fetch\('https:\/\/api\.jup\.ag/.test(deskPage),'the page never talks to Jupiter directly');
  assert.ok(!/privateKey|secretKey|seed/i.test(deskPage),'no key words in the page');
});

test('WalletConnect is offered only when the server has a project id, and the old message is gone',()=>{
  assert.match(deskPage,/\$\('signinwc'\)\.hidden=!last\.wc/);
  // 'mainnet-beta' is the only value the adapter treats as mainnet; 'solana:mainnet' would open a Devnet session.
  assert.match(deskPage,/new WC\(\{network:'mainnet-beta',options:\{projectId:last\.wc\}\}\)/);
  assert.ok(!deskPage.includes("network:'solana:mainnet'"));
  assert.match(deskPage,/id="signinwc" hidden/);
  assert.ok(!deskPage.includes('WalletConnect is not built yet'));
});

test('privacy, disclaimer and terms of use are on the desk',()=>{
  for(const word of ['Experimental project','Ghost Code can build this kind of project','Risk.','Not financial advice.','Privacy.','Terms of use.','lose all the money','no analytics and no cookies'])assert.ok(deskPage.includes(word),word);
});

test('real mode on the hosted site: only the owner signed in with their wallet can switch it',()=>{
  const ok={live:false,armedOk:true,gate:{ok:true},hosted:true,ack:true};
  assert.equal(nextMode({...ok,owner:true}).live,true);
  assert.equal(nextMode({...ok,owner:false}).live,false);
  assert.equal(nextMode({...ok}).live,false,'no flag means the old rule: paper only');
  assert.equal(nextMode({...ok,owner:true,ack:false}).live,false);
  assert.equal(nextMode({...ok,owner:true,gate:{ok:false,reason:'needs 200 closes'}}).live,false);
});
