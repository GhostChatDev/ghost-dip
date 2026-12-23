// Wallet sign-in in a real browser, against the real desk server, with a throwaway wallet that really signs.
// Run by hand and before a push: node --test tests/signinbrowser.check.mjs (needs Playwright, like phonebrowser.check.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {desk,report} from '../desk.mjs';
import {book} from '../strategy.mjs';
import {createAuth,b58enc} from '../auth.mjs';

let chromium,devices;
try{({chromium,devices}=await import('playwright'));}
catch{try{({chromium,devices}=await import('/opt/ghost-check/node_modules/playwright/index.mjs'));}catch{throw Error('Playwright is missing: the sign-in check needs it');}}
const KEY='test-admin-key-0123456789abcdef';
const newWallet=()=>{const p=generateKeyPairSync('ed25519');return {address:b58enc(p.publicKey.export({format:'der',type:'spki'}).subarray(-32)),sign:m=>[...sign(null,Buffer.from(m),p.privateKey)]};};
const me=newWallet(),other=newWallet();
const snap=()=>({...report(book(58.1),[]),running:true,busy:false,message:'Scanning',at:Date.now(),ai:0,paperSafetyActive:true,safety:null,bot:null});
const usdc={owner:me.address,wc:null,view:()=>({owner:true,jupiter:true,limits:{perTrade:1,perDay:5,slippageBps:100},spent:0,open:null,log:[]})};
const start=owner=>desk(0,snap,()=>{},{hosted:true,adminKey:KEY,auth:createAuth({owner}),usdc,portfolio:()=>({points:[]})});
const [mine,unset,spaced]=await Promise.all([start(me.address),start(undefined),start(' '+me.address+'\n')]);
const browser=await chromium.launch();
test.after(async()=>{await browser.close();for(const d of [mine,unset,spaced])d.server.close();});
const IPHONE=devices['iPhone 13'],ANDROID=devices['Pixel 5'],DESKTOP={viewport:{width:1280,height:800}};
// `at` is where the wallet puts itself in the page: phantom, solflare or solana. `how` is what it does when asked.
async function open(options,{at,who=me,how='signs',site=mine,hash=''}={}){
  const ctx=await browser.newContext(options),page=await ctx.newPage();
  if(at){
    await page.exposeFunction('testSign',m=>who.sign(Uint8Array.from(m)));
    await page.addInitScript(({at,address,how})=>{
      const key={toString:()=>address};
      const w={publicKey:null,async connect(){if(how==='no')throw Error('User rejected the request.');w.publicKey=key;return at==='solflare'?true:{publicKey:key};},
        async signMessage(m){return {signature:Uint8Array.from(await window.testSign([...m])),publicKey:key};}};
      if(at==='phantom')window.phantom={solana:w};else window[at]=w;
    },{at,address:who.address,how});
  }
  await page.goto(site.url+hash,{waitUntil:'networkidle'});
  await page.waitForFunction(h=>document.getElementById('state').textContent.startsWith(h?'running':'private'),!!hash);
  await page.locator('#signin').click();
  return page;
}
const said=(page,re)=>page.waitForFunction(r=>new RegExp(r,'i').test(document.getElementById('who').textContent),re.source,{timeout:4000}).catch(async()=>assert.fail('the page says: '+await page.locator('#who').textContent()));

test('S1. on a phone with no wallet in the browser, one tap opens the desk inside Phantom or Solflare',async()=>{
  for(const device of [IPHONE,ANDROID])for(const hash of ['','#'+KEY]){
    const page=await open(device,{hash}),site=new URL(mine.url).origin+'/',q=encodeURIComponent(site);
    await said(page,/wallet app/);
    const links=await page.locator('#walletapps a:visible').evaluateAll(a=>a.map(e=>[e.textContent,e.href,e.getBoundingClientRect().height>=44]));
    assert.deepEqual(links,[['Open in Phantom','https://phantom.app/ul/browse/'+q+'?ref='+q,true],['Open in Solflare','https://solflare.com/ul/v1/browse/'+q+'?ref='+q,true]]);
    assert.ok(!(await page.content()).includes(KEY),'the private link never goes into the page or a link');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.ok(await page.evaluate(()=>document.querySelector('#account .cap').getClientRects().length===1&&document.querySelector('#account .cap').getBoundingClientRect().height<30),'a long message never breaks the card title in two');
    await page.context().close();
  }
});
test('S2. inside the wallet app the same button signs in, and the desk opens',async()=>{
  for(const at of ['phantom','solflare','solana']){
    const page=await open(IPHONE,{at});
    await said(page,/^signed in/);
    await page.waitForFunction(()=>document.getElementById('state').textContent.startsWith('running'));
    assert.match(await page.locator('#cash').textContent(),/58\.10/);assert.equal(await page.locator('#aikey').isDisabled(),false);
    assert.equal(await page.locator('#walletapps').isVisible(),false,at);
    await page.context().close();
  }
});
test('S3. another wallet is refused, and the page says which one it was',async()=>{
  const page=await open(IPHONE,{at:'phantom',who:other});
  await said(page,new RegExp(other.address.slice(0,4)+'…'+other.address.slice(-4)+'.*not the owner'));
  assert.match(await page.locator('#state').textContent(),/^private/);await page.context().close();
});
test('S4. a "no" in the wallet is called cancelled, and a server without an owner wallet says what to set',async()=>{
  let page=await open(IPHONE,{at:'phantom',how:'no'});await said(page,/cancelled/);await page.context().close();
  page=await open(IPHONE,{at:'phantom',site:unset});await said(page,/OWNER_WALLET/);await page.context().close();
});
test('S5. a space or new line pasted around OWNER_WALLET does not lock the owner out',async()=>{
  const page=await open(DESKTOP,{at:'phantom',site:spaced});await said(page,/^signed in/);await page.context().close();
});
test('S6. on a computer without a wallet the page says to add one, and shows no phone links',async()=>{
  const page=await open(DESKTOP);await said(page,/extension/);
  assert.equal(await page.locator('#walletapps a:visible').count(),0);await page.context().close();
});
