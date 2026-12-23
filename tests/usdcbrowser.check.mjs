// The USDC buy card in a real browser, against the real desk server. The wallet, Jupiter and the chain are stand-ins; no network.
// Run by hand and before a push: node --test tests/usdcbrowser.check.mjs (needs Playwright, like phonebrowser.check.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {desk,report} from '../desk.mjs';
import {book} from '../strategy.mjs';
import {createAuth,b58enc} from '../auth.mjs';
import {USDC,LIMITS} from '../usdc.mjs';
import {fresh,openView} from '../usdcdesk.mjs';
import {buildTx} from './txfixture.mjs';

let chromium,devices;
try{({chromium,devices}=await import('playwright'));}
catch{try{({chromium,devices}=await import('/opt/ghost-check/node_modules/playwright/index.mjs'));}catch{throw Error('Playwright is missing: the USDC card check needs it');}}
const pair=generateKeyPairSync('ed25519'),pub=pair.publicKey.export({format:'der',type:'spki'}).subarray(-32),ME=b58enc(pub),COIN='A'.repeat(40)+'pump';
const signs=m=>[...sign(null,Buffer.from(m),pair.privateKey)];
const browser=await chromium.launch();test.after(()=>browser.close());
const reply=d=>({ok:true,json:async()=>d});
const bal=(mint,ui)=>({owner:ME,mint,uiTokenAmount:{uiAmount:ui}});
const LANDED={blockTime:1,meta:{err:null,fee:5000,preTokenBalances:[bal(USDC,5)],postTokenBalances:[bal(USDC,4),bal(COIN,1000)]},transaction:{message:{accountKeys:[{pubkey:ME,signer:true}]}}};
// One desk with its own stand-in chain. `c` holds what the chain does and what it was asked.
async function world(t,o={}){
  const c={u:fresh({}),starts:0,sent:0,tx:null,height:1000,...o};
  const api=async(url,opt)=>{
    if(url.includes('jup.ag')){c.starts++;await new Promise(r=>setTimeout(r,150));
      return reply({inputMint:USDC,outputMint:COIN,taker:ME,inAmount:'1000000',outAmount:'1000000000',slippageBps:100,transaction:buildTx(pub).toString('base64'),requestId:'r'+c.starts});}
    const {method,params}=JSON.parse(opt.body);
    if(method==='sendRawTransaction'){c.sent++;return c.refuse?reply({error:{code:-32002}}):reply({result:b58enc(Buffer.from(params[0],'base64').subarray(1,65))});}
    return reply({result:method==='getTransaction'?c.tx:method==='getBlockHeight'?(c.height+=c.grow??0):{value:[null]}});
  };
  const {server,url}=await desk(0,()=>({...report(book(58.1),[]),running:true,busy:false,message:'Scanning',at:Date.now(),ai:0,paperSafetyActive:true,safety:null,bot:null}),()=>{},
    {auth:createAuth({owner:ME}),portfolio:()=>({points:[]}),
      usdc:{owner:ME,jupiterKey:'k',wc:null,state:()=>c.u,save(){},api,view:()=>({owner:true,jupiter:true,limits:LIMITS,spent:c.u.spent,open:openView(c.u.open),last:c.u.last??null,log:c.u.log})}});
  t.after(()=>server.close());
  c.page=async({wallet='signs',before}={})=>{
    const ctx=await browser.newContext(devices['iPhone 13']),page=await ctx.newPage();t.after(()=>ctx.close());
    await before?.(page);await page.exposeFunction('testSign',m=>signs(m));
    await page.addInitScript(({address,wallet})=>{window.phantom={solana:{publicKey:{toString:()=>address},connect:async()=>({publicKey:{toString:()=>address}}),
      signMessage:async m=>({signature:Uint8Array.from(await window.testSign([...m]))}),
      signTransaction:async x=>{if(wallet==='no')throw Error('User rejected the request.');if(wallet==='silent')await new Promise(r=>{window.answer=r;});x.signatures[0]=Uint8Array.from(await window.testSign([...x.message.serialize()]));return x;}}};},{address:ME,wallet});
    await page.goto(url,{waitUntil:'load'});await page.locator('#signin').click();
    await page.waitForFunction(()=>/^signed in/.test(document.getElementById('who').textContent));
    if(!await page.locator('#usdccard').isVisible())await page.locator('#details').click();
    await page.waitForFunction(()=>document.getElementById('usdclimits').textContent.includes('USDC'));
    await page.locator('#usdcmint').fill(COIN);return page;
  };
  return c;
}
const says=(page,re)=>page.waitForFunction(r=>new RegExp(r,'i').test(document.getElementById('usdcmsg').textContent),re.source,{timeout:14000}).catch(async()=>assert.fail('the card says: '+await page.locator('#usdcmsg').textContent()));
const gone=page=>page.waitForFunction(()=>document.getElementById('usdcpill').textContent==='no open order'&&!document.getElementById('usdcgo').disabled,null,{timeout:8000});

const T={concurrency:6};
test('the USDC card',T,async t=>{
  await Promise.all([
  t.test('B1. a buy from start to receipt; a double tap prepares one order only',async t=>{
    const c=await world(t),page=await c.page();
    await page.evaluate(()=>{const b=document.getElementById('usdcgo');b.click();b.click();b.onclick();});
    await says(page,/Sent to the chain/);assert.deepEqual([c.starts,c.sent],[1,1]);
    c.tx=LANDED;await says(page,/Confirmed on chain: 1 USDC/);await gone(page);assert.equal(c.u.spent,1);
    assert.match(await page.locator('#usdclog').textContent(),/receipt/);
  }),
  t.test('B2. the page was closed while the chain was slow: the next visit finds the receipt by itself',async t=>{
    const c=await world(t,{u:fresh({open:{owner:ME,mint:COIN,usd:1,requestId:'r',at:Date.now()-3600000,tried:true,signature:'5'.repeat(88)}})}),page=await c.page();
    await page.waitForFunction(()=>/sent/.test(document.getElementById('usdcpill').textContent));assert.equal(await page.locator('#usdcdrop').isVisible(),false);
    c.tx=LANDED;await says(page,/Confirmed on chain/);await gone(page);assert.equal(c.u.spent,1);
  }),
  t.test('B3. the answer to the send never reaches the page: it does not say "nothing was sent", and shows the result later',async t=>{
    const c=await world(t),page=await c.page({before:p=>p.route('**/usdc/submit',async r=>{await r.fetch();await r.abort();})});
    await page.locator('#usdcgo').click();await says(page,/may have gone out/);assert.equal(c.sent,1);
    assert.doesNotMatch(await page.locator('#usdcmsg').textContent(),/nothing was sent/);
    c.tx=LANDED;await says(page,/Confirmed on chain/);assert.equal(c.u.spent,1);
  }),
  t.test('B4. "no" in the wallet: nothing was sent, and the order can be dropped at once',async t=>{
    const c=await world(t),page=await c.page({wallet:'no'});
    await page.locator('#usdcgo').click();await says(page,/nothing was sent/);assert.equal(c.sent,0);
    await page.locator('#usdcdrop').click();await says(page,/Order dropped/);await gone(page);assert.equal(c.u.open,null);
  }),
  t.test('B5. a refused send does not lock the card: it opens again when the chain shows the swap can never land',async t=>{
    const c=await world(t,{refuse:true,grow:700}),page=await c.page();
    await page.locator('#usdcgo').click();await says(page,/never reached the chain/);await gone(page);assert.deepEqual([c.sent,c.u.spent,c.u.open],[1,0,null]);
  }),
  t.test('B6. the wallet never answers: after "Drop order" a new swap can be prepared, and a late signature sends nothing',async t=>{
    const c=await world(t),page=await c.page({wallet:'silent'});
    await page.locator('#usdcgo').click();await page.locator('#usdcdrop').click();await says(page,/Order dropped/);await gone(page);
    await page.locator('#usdcgo').click();await page.waitForFunction(()=>!document.getElementById('usdcdrop').hidden,null,{timeout:8000});
    assert.equal(c.starts,2);await page.locator('#usdcdrop').click();await gone(page);
    await page.evaluate(()=>window.answer());await page.waitForTimeout(400);assert.equal(c.sent,0);await says(page,/Order dropped/);
  }),
  t.test('B7. two tabs: the one that did not get the answer tells the result too',async t=>{
    const c=await world(t,{refuse:true}),a=await c.page(),b=await c.page({before:p=>p.route('**/usdc/confirm',r=>r.abort())});
    await b.locator('#usdcgo').click();await says(b,/asks the chain/);c.grow=700;
    await says(a,/never reached the chain/);await says(b,/never reached the chain/);await gone(b);
  }),
  t.test('B8. the sign-in ended while the wallet was open: the server refused, so nothing was sent and the card says so',async t=>{
    const c=await world(t),page=await c.page({before:p=>p.route('**/usdc/submit',r=>r.fulfill({status:403,body:''}))});
    await page.locator('#usdcgo').click();await says(page,/nothing was sent/);assert.equal(c.sent,0);
  }),
  t.test('B9. an order nobody can look up says "check your wallet", and the page does not keep asking',async t=>{
    let asked=0;const c=await world(t,{u:fresh({open:{owner:ME,mint:COIN,usd:1,requestId:'r',at:Date.now()-600000,tried:true}})}),page=await c.page({before:p=>p.route('**/usdc/confirm',r=>{asked++;return r.continue();})});
    await page.waitForFunction(()=>/check your wallet/.test(document.getElementById('usdcpill').textContent),null,{timeout:8000});await page.waitForTimeout(5500);assert.equal(asked,0);
    await page.locator('#usdcdrop').click();await says(page,/still counts toward today/);await gone(page);assert.equal(c.u.spent,1);
  }),
  t.test('B10. a silent wallet, and the order closes without a tap here (too old, or dropped in another tab): the button works again',async t=>{
    const c=await world(t),page=await c.page({wallet:'silent'});
    for(const why of ['The order was not signed within 5 minutes and is closed: nothing was sent.','Order dropped.']){
      await page.locator('#usdcgo').click();await page.waitForFunction(()=>!document.getElementById('usdcdrop').hidden,null,{timeout:8000});
      c.u.last={at:c.u.open.at,state:'dropped',why};c.u.open=null;
      await says(page,why===c.u.last.why&&/not signed/.test(why)?/not signed within 5 minutes/:/Order dropped/);await gone(page);
    }
    await page.evaluate(()=>window.answer());await page.waitForTimeout(300);assert.equal(c.sent,0);assert.equal(c.starts,2);
  }),
  t.test('B11. a page that slept while its order and a later one ended does not say it is still waiting',async t=>{
    const c=await world(t),page=await c.page();await page.locator('#usdcgo').click();await says(page,/Waiting for the receipt/);
    await page.waitForFunction(()=>/^sent/.test(document.getElementById('usdcpill').textContent),null,{timeout:8000});
    c.u.last={at:c.u.open.at+60000,state:'failed',why:'about another order'};c.u.open=null;
    await gone(page);await says(page,/This order is closed/);assert.doesNotMatch(await page.locator('#usdcmsg').textContent(),/Waiting|another order/);
  }),
  t.test('B12. the result comes before the answer to the send: the result is what stays on the card',async t=>{
    for(const answer of ['late','lost']){
    const c=await world(t),page=await c.page({before:p=>p.route('**/usdc/submit',async r=>{const a=await r.fetch();await new Promise(d=>setTimeout(d,answer==='late'?6500:1500));await (answer==='late'?r.fulfill({response:a}):r.abort());})});
    await page.locator('#usdcgo').click();for(let i=0;i<80&&!c.sent;i++)await new Promise(r=>setTimeout(r,50));
    c.u.last={at:c.u.open.at,state:'failed',why:'The swap never reached the chain: nothing was bought.'};c.u.open=null;
    await page.waitForTimeout(answer==='late'?7000:2000);await says(page,/never reached the chain/);await gone(page);
    }
  })]);
});
