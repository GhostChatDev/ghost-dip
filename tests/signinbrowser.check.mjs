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
async function open(options,{at,who=me,how='signs',site=mine,hash='',before,tap=true}={}){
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
  if(before)await before(page);
  await page.goto(site.url+hash,{waitUntil:'networkidle'});
  await page.waitForFunction(h=>document.getElementById('state').textContent.startsWith(h?'running':'private'),!!hash);
  if(tap)await page.locator('#signin').click();
  return page;
}
const said=(page,re)=>page.waitForFunction(r=>new RegExp(r,'i').test(document.getElementById('who').textContent),re.source,{timeout:4000}).catch(async()=>assert.fail('the page says: '+await page.locator('#who').textContent()));

test('S1. on a phone with no wallet in the browser, one tap opens the desk inside Phantom or Solflare',async()=>{
  for(const device of [IPHONE,ANDROID])for(const hash of ['','#'+KEY]){
    const page=await open(device,{hash}),site=new URL(mine.url).origin+'/',q=encodeURIComponent(site);
    await said(page,/wallet app/);
    const links=await page.locator('#walletapps a:visible').evaluateAll(a=>a.map(e=>[e.textContent,e.href,e.getBoundingClientRect().height>=44&&Math.abs(e.getBoundingClientRect().width-document.getElementById('signin').getBoundingClientRect().width)<1]));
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
test('S5. a space pasted around OWNER_WALLET: the page says the address on the server is wrong, not that your wallet is',async()=>{
  const page=await open(DESKTOP,{at:'phantom',site:spaced});await said(page,/OWNER_WALLET.*no space/);await page.context().close();
});
test('S6. on a computer without a wallet the page says to add one, and shows no phone links',async()=>{
  const page=await open(DESKTOP);await said(page,/extension/);
  assert.equal(await page.locator('#walletapps a:visible').count(),0);await page.context().close();
});
// Several wallets in one browser, each with its own key. `list` is [name, wallet, can it sign].
const several=list=>async page=>{
  await page.exposeFunction('signAs',(i,m)=>list[i][1].sign(Uint8Array.from(m)));
  await page.addInitScript(l=>{window.asked=[];l.forEach(([at,address,can],i)=>{const key={toString:()=>address},w={publicKey:key,async connect(){window.asked.push(at);await new Promise(r=>setTimeout(r,60));return {publicKey:key};}};
    if(can)w.signMessage=async m=>({signature:Uint8Array.from(await window.signAs(i,[...m]))});if(at==='phantom')window.phantom={solana:w};else window[at]=w;});},list.map(([at,w,can=true])=>[at,w.address,can]));
};
test('S7. two wallets in one browser: when the first is not the owner, the next tap asks the other one',async()=>{
  for(const list of [[['solana',other],['solflare',me]],[['phantom',other],['solana',me]],[['phantom',me],['solana',other]],[['phantom',other],['solflare',me]]]){
    const page=await open(DESKTOP,{before:several(list),tap:false});
    await page.locator('#signin').click();await said(page,/^signed in|other wallet/);
    if(!/^signed in/.test(await page.locator('#who').textContent())){await page.locator('#signin').click();await said(page,/^signed in/);}
    await page.context().close();
  }
  const page=await open(DESKTOP,{before:several([['solana',other,false],['solflare',me]])});await said(page,/^signed in/);await page.context().close(); // a wallet that cannot sign is passed over
});
test('S8. an iPad gets the links too; they go away once a wallet signs in',async()=>{
  const page=await open({viewport:{width:820,height:1100},hasTouch:true,userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15'},
    {before:p=>p.addInitScript(()=>{Object.defineProperty(navigator,'platform',{get:()=>'MacIntel'});Object.defineProperty(navigator,'maxTouchPoints',{get:()=>5});})});
  await said(page,/wallet app/);assert.equal(await page.locator('#walletapps a:visible').count(),2);
  await page.exposeFunction('lateSign',m=>me.sign(Uint8Array.from(m)));
  await page.evaluate(a=>{window.solana={connect:async()=>({publicKey:{toString:()=>a}}),signMessage:async m=>({signature:Uint8Array.from(await window.lateSign([...m]))})};},me.address);
  await page.locator('#signin').click();await said(page,/^signed in/);
  assert.equal(await page.locator('#walletapps a:visible').count(),0);await page.context().close();
});
test('S9. when the server is the problem the page says so, and never blames the wallet',async()=>{
  for(const path of ['challenge','login'])for(const answer of [502,503,429,'none']){
    const page=await open(IPHONE,{at:'phantom',before:p=>p.route('**/auth/'+path,r=>answer==='none'?r.abort():r.fulfill({status:answer,body:'<html>busy</html>'}))});
    await said(page,/^No answer from the server/);await page.context().close();
  }
});
test('S10. a second tap while the wallet is asking starts nothing new, and a later "no" does not hide that you are signed in',async()=>{
  const page=await open(DESKTOP,{before:several([['solana',me]]),tap:false});
  await page.evaluate(()=>{for(let i=0;i<4;i++)document.getElementById('signin').click();});await said(page,/^signed in/);
  assert.deepEqual(await page.evaluate(()=>window.asked),['solana']);
  await page.evaluate(()=>{window.solana.connect=async()=>{throw Error('User rejected the request.');};});
  await page.locator('#signin').click();await page.waitForTimeout(150);assert.match(await page.locator('#who').textContent(),/^signed in/);await page.context().close();
});
test('S11. every button answers the mouse with a colour, the round one too',async()=>{
  const page=await open(DESKTOP,{hash:'#'+KEY,tap:false});
  for(const id of ['run','signin','details']){const colour=()=>page.evaluate(i=>getComputedStyle(document.getElementById(i)).backgroundColor,id);await page.mouse.move(2,2);const rest=await colour();await page.locator('#'+id).hover();assert.notEqual(await colour(),rest,id);}
  await page.context().close();
});
test('S12. two wallets: a "no" in the first, or no answer for a minute, moves on to the other one',async()=>{
  for(const how of ['no','silent']){
    const page=await open(DESKTOP,{before:several([['solana',other],['phantom',me]]),tap:false});
    await page.evaluate(h=>{window.solana.connect=()=>{window.asked.push('solana');return h==='no'?Promise.reject(Error('User rejected the request.')):new Promise(()=>{});};},how);
    await page.locator('#signin').click();
    if(how==='no')await said(page,/cancelled.*other wallet/);else await page.evaluate(()=>{const real=Date.now;Date.now=()=>real()+61000;});
    await page.locator('#signin').click();await said(page,/^signed in/);
    assert.deepEqual(await page.evaluate(()=>window.asked),['solana','phantom'],how);await page.context().close();
  }
});
test('S26. a tap before the big wallet files have arrived: the page says that it is still loading and goes on by itself; it never says that something is missing',async()=>{
  const wc=await desk(0,snap,()=>{},{hosted:true,adminKey:KEY,auth:createAuth({owner:me.address}),usdc:{...usdc,wc:'example-id'},portfolio:()=>({points:[]})});let go;const held=new Promise(f=>{go=f;});
  try{
    const page=await (await browser.newContext(IPHONE)).newPage();await page.exposeFunction('signAs',m=>me.sign(Uint8Array.from(m)));
    await page.route('**/vendor/*.js',async r=>{await held;await r.fulfill({contentType:'text/javascript',body:r.request().url().includes('walletconnect')?`window.GhostWC={WalletConnectWalletAdapter:class{constructor(){this.publicKey=null;}async connect(){this.publicKey={toString:()=>'${me.address}'};}async disconnect(){}async signMessage(m){return Uint8Array.from(await window.signAs([...m]));}}};`:'window.solanaWeb3={};'});});
    await page.goto(wc.url,{waitUntil:'commit'});await page.locator('#signinwc').click({timeout:8000});await said(page,/still loading/);assert.doesNotMatch(await page.locator('#who').textContent(),/not installed/);
    await page.evaluate(()=>{wallet={publicKey:null};const b=document.getElementById('usdcgo');b.disabled=false;b.click();});await page.waitForFunction(()=>/still loading.*Nothing was prepared/.test(document.getElementById('usdcmsg').textContent),null,{timeout:4000});await page.evaluate(()=>{wallet=null;});
    go();await said(page,/^signed in/);await page.context().close();
  }finally{go();wc.server.close();}
});
test('S27. a tap that waits for the wallet files: nothing is asked again after a sign-in with another wallet, and it says what to do when they never arrive',async()=>{
  const wc=await desk(0,snap,()=>{},{hosted:true,adminKey:KEY,auth:createAuth({owner:me.address}),usdc:{...usdc,wc:'example-id'},portfolio:()=>({points:[]})}),lets=[];
  const early=async()=>{const page=await (await browser.newContext(DESKTOP)).newPage();let go;const held=new Promise(f=>{go=f;});lets.push(go);await page.exposeFunction('testSign',m=>me.sign(Uint8Array.from(m)));
    await page.addInitScript(a=>{const key={toString:()=>a};window.phantom={solana:{publicKey:null,async connect(){this.publicKey=key;return {publicKey:key};},async signMessage(m){return {signature:Uint8Array.from(await window.testSign([...m])),publicKey:key};}}};window.wcAsked=0;},me.address);
    await page.route('**/vendor/*.js',async r=>{await held;await r.fulfill({contentType:'text/javascript',body:r.request().url().includes('walletconnect')?'window.GhostWC={WalletConnectWalletAdapter:class{async connect(){window.wcAsked++;throw Error("no");}async disconnect(){}}};':'window.solanaWeb3={};'}).catch(()=>{});});return {page,go};};
  try{
    let {page,go}=await early();await page.goto(wc.url,{waitUntil:'commit'});await page.locator('#signinwc').click({timeout:8000});await said(page,/still loading/);await page.locator('#signin').click();await said(page,/^signed in/);
    go();await page.waitForLoadState('load');await page.waitForTimeout(700);assert.equal(await page.evaluate(()=>window.wcAsked),0);assert.match(await page.locator('#who').textContent(),/^signed in/);await page.context().close();
    ({page,go}=await early());await page.clock.install();await page.goto(wc.url,{waitUntil:'commit'});await page.clock.runFor(1000);await page.locator('#signinwc').click({timeout:8000});await said(page,/still loading/);await page.clock.runFor(22000);await said(page,/has not arrived.*Reload this page/);await page.context().close();
  }finally{for(const go of lets)go();wc.server.close();}
});
test('S13. WalletConnect: after a wallet that is not the owner, the next tap asks for a wallet anew',async()=>{
  const wc=await desk(0,snap,()=>{},{hosted:true,adminKey:KEY,auth:createAuth({owner:me.address}),usdc:{...usdc,wc:'example-id'},portfolio:()=>({points:[]})}),people=[other,me];
  try{
    const page=await open(IPHONE,{site:wc,tap:false,before:async p=>{await p.exposeFunction('signAs',(i,m)=>people[i].sign(Uint8Array.from(m)));}});
    // Like the real adapter: connect() does nothing while a wallet is connected.
    await page.evaluate(list=>{let next=0;window.GhostWC={WalletConnectWalletAdapter:class{constructor(){this.publicKey=null;}
      async connect(){if(this.publicKey)return;this.i=next;next=Math.min(next+1,1);const a=list[this.i];this.publicKey={toString:()=>a};}async disconnect(){this.publicKey=null;}
      async signMessage(m){return Uint8Array.from(await window.signAs(this.i,[...m]));}}};},people.map(p=>p.address));
    await page.locator('#signinwc').click();await said(page,/not the owner/);
    await page.locator('#signinwc').click();await said(page,/^signed in/);await page.context().close();
  }finally{wc.server.close();}
});
test('S14. a tap always shows something at once; a wallet that stays silent is named, and a phone gets the wallet app links',async()=>{
  for(const device of [IPHONE,DESKTOP]){
    const page=await open(device,{before:several([['solana',me]]),tap:false});
    await page.evaluate(()=>{window.real=window.solana.connect;window.solana.connect=()=>new Promise(r=>{window.answer=()=>window.real().then(r);});});
    await page.locator('#signin').click();await page.waitForTimeout(150);assert.match(await page.locator('#who').textContent(),/look in your wallet/i);
    await page.waitForFunction(()=>/has not answered/.test(document.getElementById('who').textContent),null,{timeout:12000});
    assert.equal(await page.locator('#walletapps a:visible').count(),device===IPHONE?2:0);
    await page.evaluate(()=>window.answer());await said(page,/^signed in/); // a late yes still counts
    assert.equal(await page.locator('#walletapps a:visible').count(),0);
    await page.waitForTimeout(200);assert.match(await page.locator('#who').textContent(),/^signed in/);await page.context().close();
  }
});
test('S15. Coinbase Wallet signs in too, under the name it uses in the page',async()=>{
  const page=await open(DESKTOP,{before:several([['coinbaseSolana',me]])});await said(page,/^signed in/);await page.context().close();
  const both=await open(DESKTOP,{before:several([['solana',other],['coinbaseSolana',me]])});await said(both,/not the owner.*other wallet/);
  await both.locator('#signin').click();await said(both,/^signed in/);await both.context().close();
});
test('S16. no old message is left when a silent wallet is followed by a "no" or by the server being down',async()=>{
  const page=await open(DESKTOP,{before:several([['solana',me]]),tap:false});
  await page.evaluate(()=>{window.solana.connect=()=>new Promise((_,no)=>setTimeout(()=>no(Error('User rejected the request.')),300));});
  await page.locator('#signin').click();await said(page,/look in your wallet/i);await said(page,/cancelled/);
  await page.waitForTimeout(8500);assert.match(await page.locator('#who').textContent(),/cancelled/,'the reminder does not come after the answer');await page.context().close();
});
test('S17. the private message has its own sign-in button beside it: on a phone nobody has to look for it further down',async()=>{
  const page=await open(ANDROID,{tap:false}),top=page.locator('#signtop');
  assert.ok(await top.isVisible());assert.ok(await page.evaluate(()=>{const b=document.getElementById('signtop').getBoundingClientRect(),h=document.getElementById('health').getBoundingClientRect();return b.height>=44&&b.top>=h.bottom&&b.top-h.bottom<30&&b.bottom<innerHeight;}),'right under the message, on the first screen');
  await top.click();await said(page,/wallet app/);await page.waitForFunction(()=>{const r=document.getElementById('inphantom').getBoundingClientRect();return r.height>0&&r.top>=0&&r.bottom<=innerHeight;},null,{timeout:4000});
  await page.context().close();
  const app=await open(IPHONE,{at:'phantom',tap:false});await app.locator('#signtop').click();await said(app,/^signed in/);
  await app.waitForFunction(()=>document.getElementById('signtop').hidden&&document.getElementById('cash').getBoundingClientRect().top>=0,null,{timeout:4000});await app.context().close();
  const link=await open(IPHONE,{hash:'#'+KEY,tap:false});assert.equal(await link.locator('#signtop').isVisible(),false,'not needed with the private link');await link.context().close();
});
// The hosted server takes a sign-out only from its own https address; here the browser is on plain http.
const viaHttps=async page=>{const n=[];await page.route('**/auth/logout',async r=>{const h=r.request().headers(),a=await fetch(r.request().url(),{method:'POST',body:'{}',headers:{authorization:h.authorization,origin:'https://'+new URL(mine.url).host}});n.push(a.status);await new Promise(d=>setTimeout(d,250));await r.fulfill({status:a.status,body:await a.text()});});return n;};
const stored=page=>page.evaluate(()=>JSON.stringify(localStorage));
test('S18. going to another tab, a reload or a new tab does not sign out; the private link is never kept',async()=>{
  const page=await open(ANDROID,{at:'phantom'});await said(page,/^signed in/);
  await page.reload({waitUntil:'networkidle'});await said(page,new RegExp('^signed in '+me.address.slice(0,4)));
  await page.waitForFunction(()=>document.getElementById('state').textContent.startsWith('running'));assert.equal(await page.locator('#aikey').isDisabled(),false);
  const tab=await page.context().newPage();await tab.goto(mine.url,{waitUntil:'networkidle'});await said(tab,/^signed in/);
  await tab.goto(mine.url+'#'+KEY,{waitUntil:'networkidle'});await tab.reload({waitUntil:'networkidle'});await said(tab,/^signed in/);assert.ok(!(await stored(tab)).includes(KEY));
  await page.context().close();
});
test('S19. Sign out: one tap, gone here and in the other tab, and nothing is left on the phone',async()=>{
  const page=await open(ANDROID,{at:'phantom'});assert.equal(await page.locator('#signout').count(),1);await said(page,/^signed in/);
  const n=await viaHttps(page);
  const tab=await page.context().newPage();await tab.goto(mine.url,{waitUntil:'networkidle'});await said(tab,/^signed in/);
  assert.ok((await page.locator('#signout').boundingBox()).height>=44);await page.locator('#signout').dblclick();await said(page,/signed out/);await page.waitForTimeout(600);
  assert.match(await page.locator('#who').textContent(),/signed out on all/);assert.equal(n.length,1,'two taps are one sign-out');
  assert.equal(await page.locator('#signout').isVisible(),false);assert.equal(await stored(page),'{}');
  await tab.waitForFunction(()=>/signed out/.test(document.getElementById('who').textContent),null,{timeout:8000});
  await page.reload({waitUntil:'networkidle'});assert.equal(await page.locator('#who').textContent(),'not signed in');assert.match(await page.locator('#state').textContent(),/^private/);
  await page.context().close();
});
test('S20. a browser that lets the page store nothing still signs in; a stored login the server does not know is dropped',async()=>{
  let page=await open(ANDROID,{at:'phantom',before:p=>p.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw Error('blocked');}}))});await said(page,/^signed in/);await page.context().close();
  page=await open(ANDROID,{tap:false,before:p=>p.addInitScript(()=>{if(!sessionStorage.x){sessionStorage.x=1;localStorage.setItem('ghostdip.signin',JSON.stringify({t:'0'.repeat(64),a:'1'.repeat(43)}));}})});
  await said(page,/signed out/);assert.equal(await stored(page),'{}');await page.context().close();
});
test('S21. when the server does not answer, Sign out says so and does not pretend',async()=>{
  const page=await open(ANDROID,{at:'phantom'});await said(page,/^signed in/);await page.route('**/auth/logout',r=>r.abort());
  await page.locator('#signout').tap();await said(page,/still signed in/);assert.notEqual(await stored(page),'{}');await page.context().close();
});
test('S22. while the server restarts the page still says signed in; a tab that was open then can use the kill switch after a new sign-in elsewhere',async()=>{
  const page=await open(ANDROID,{at:'phantom'});await said(page,/^signed in/);
  const tab=await page.context().newPage();await tab.route('**/status',r=>r.abort());await tab.goto(mine.url,{waitUntil:'networkidle'});await said(tab,/^signed in/);
  await page.locator('#signin').tap();await page.waitForTimeout(500);await tab.unroute('**/status');await tab.waitForFunction(()=>document.getElementById('state').textContent.startsWith('running'),null,{timeout:8000});
  await said(tab,/^signed in/);assert.equal(await tab.locator('#signout').isVisible(),true);
  let kill=0;await tab.route('**/kill',r=>{kill++;return r.abort();});await tab.evaluate(()=>document.getElementById('botkill').onclick());assert.equal(kill,1,'the kill switch is sent');
  await tab.evaluate(()=>{window.solanaWeb3={};return document.getElementById('usdcgo').onclick();});assert.match(await tab.locator('#usdcmsg').textContent(),/tap Sign in with wallet once more/i);
  await page.context().close();
});
test('S23. on your own computer the private link still opens the desk after the wallet sign-in has ended',async t=>{
  const auth=createAuth({owner:me.address}),d=await desk(0,snap,()=>{},{auth,usdc,portfolio:()=>({points:[]})});t.after(()=>d.server.close());
  const ctx=await browser.newContext(DESKTOP),page=await ctx.newPage();
  await page.addInitScript(()=>{if(!sessionStorage.x){sessionStorage.x=1;localStorage.setItem('ghostdip.signin',JSON.stringify({t:'0'.repeat(64),a:'1'.repeat(43)}));}});
  await page.goto(d.url,{waitUntil:'networkidle'});await page.waitForFunction(()=>document.getElementById('state').textContent.startsWith('running'),null,{timeout:8000});assert.equal(await stored(page),'{}');await ctx.close();
});

// The Smart wallets card and the Live chart card, with the real server and a control that keeps a real list.
const W='4Nd1mYwJ1Qw7h3Cz9pXfVtK2sBgRkLmN8uEyTaHcDvZx',BUYER='7Xb2nZxK2Rw8j4Dz1qYgWuL3tChSmMnP9vFzUbJdEwAy';
// The hosted desk stands behind https; this one does not, so the request is sent on with the address a real one has.
const smartHttps=(page,d)=>page.route('**/smart',async r=>{const a=await fetch(r.request().url(),{method:'POST',body:r.request().postData(),headers:{authorization:r.request().headers().authorization,origin:'https://'+new URL(d.url).host}});await r.fulfill({status:a.status,contentType:'application/json',body:await a.text()});});
const smartDesk=async t=>{
  const {smartEdit}=await import('../zone.mjs'),state={on:false,list:[]};
  const d=await desk(0,()=>({...snap(),plain:'Running. Checking 14 coins. None fit the buy rules yet.',whyNot:'Why no buy today: creator unknown 2×',runFor:3725,smart:{...state,max:20},traderScan:{wallets:1,fomo:[],pump:[{wallet:BUYER,sol:3.2,coins:1}]}}),
    (cmd,x)=>cmd==='smart'?smartEdit(state,x):undefined,{hosted:true,adminKey:KEY,auth:createAuth({owner:me.address}),usdc,portfolio:()=>({points:[]})});
  t.after(()=>d.server.close());return {d,state};
};
test('S24. the smart-wallet switch: refused without a wallet, then add, on, remove; the box on top speaks plain words',async t=>{
  const {d,state}=await smartDesk(t),page=await open(ANDROID,{at:'phantom',site:d,before:p=>smartHttps(p,d)});await said(page,/^signed in/);
  await page.waitForFunction(()=>/Checking 14 coins/.test(document.getElementById('health').textContent));
  assert.match(await page.locator('#health').textContent(),/^Running\. Checking 14 coins\. None fit the buy rules yet\. Last check \d+:\d\d/);assert.match(await page.locator('#state').textContent(),/01:02:/,'the time it runs comes from the server');
  assert.match(await page.locator('#whynot').textContent(),/creator unknown/);
  const msg=re=>page.waitForFunction(r=>new RegExp(r,'i').test(document.getElementById('smartmsg').textContent),re,{timeout:4000}),sw=page.locator('#smartsw');
  const box=await sw.boundingBox();assert.ok(box.width>=44&&box.height>=44);
  await sw.tap();await msg('add a wallet');assert.equal(await sw.getAttribute('aria-checked'),'false');
  await page.locator('#smartadr').fill('nonsense');await page.locator('#smartadd').tap();await msg('not a Solana wallet');assert.equal(await page.locator('#smartadr').inputValue(),'nonsense','kept, to correct it');
  await page.locator('#smartadr').fill(W);await page.locator('#smartadd').tap();await msg('wallet added');
  await sw.tap();await msg('^on:');assert.equal(await sw.getAttribute('aria-checked'),'true');assert.equal(state.on,true);
  await page.locator('#smartfind').tap();await page.locator('#smartpick button').tap();await msg('wallet added');assert.equal(state.list.length,2);
  for(let i=0;i<2;i++){await page.locator('#smartlist button').first().tap();await msg('removed');await page.waitForFunction(n=>document.querySelectorAll('#smartlist button').length===n,1-i);}
  assert.equal(state.on,false);assert.equal(await sw.getAttribute('aria-checked'),'false');
  await page.locator('#signout').tap();await said(page,/signed out/i);assert.equal(await page.locator('#smartcard').isVisible(),false,'a visitor does not see it');await page.context().close();
  const link=await open(ANDROID,{site:d,hash:'#'+KEY,tap:false});assert.equal(await link.locator('#smartsw').isDisabled(),true,'the shared link can only look');await link.context().close();
});
test('S25. the live chart: a pasted coin or link opens GMGN in a closed frame, only after a tap',async t=>{
  const {d}=await smartDesk(t),page=await open(ANDROID,{at:'phantom',site:d,before:p=>p.route('https://www.gmgn.cc/**',r=>r.fulfill({contentType:'text/html',body:'<h1>chart</h1><script>try{top.document.title="x"}catch(e){document.title="shut"}</script>'}))});
  await said(page,/^signed in/);const asked=[];page.on('request',r=>{if(r.url().includes('gmgn'))asked.push(r.url());});
  await page.locator('#gmmint').fill('hello');await page.locator('#gmgo').tap();assert.match(await page.locator('#gmmsg').textContent(),/not a Solana coin/);assert.equal(asked.length,0);
  await page.locator('#gmmint').fill(' https://gmgn.ai/sol/token/'+W+' ');await page.locator('#gmgo').tap();await page.frameLocator('#gmbox iframe').locator('h1').waitFor({timeout:4000});
  assert.deepEqual(asked,['https://www.gmgn.cc/kline/sol/'+W+'?theme=light&interval=1']);assert.equal(await page.locator('#gmmint').inputValue(),W);
  assert.equal(await page.locator('#gmopen').getAttribute('href'),'https://gmgn.ai/sol/token/'+W);assert.match(await page.title(),/^Ghost Dip Desk/);
  await page.evaluate(()=>load());assert.equal(await page.locator('#gmbox iframe').count(),1,'it stays while the page refreshes');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.locator('#gmclose').tap();assert.equal(await page.locator('#gmbox iframe').count(),0);
  await page.locator('#gmgo').tap();await page.locator('#signout').tap();await said(page,/signed out/i);assert.equal(await page.locator('#gmbox iframe').count(),0,'signing out closes it');await page.context().close();
});
