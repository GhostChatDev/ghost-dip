// Wallet sign-in in a real browser, against the real desk server, with a throwaway wallet that really signs.
// Run by hand and before a push: node --test tests/signinbrowser.check.mjs (needs Playwright, like phonebrowser.check.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {desk,report} from '../desk.mjs';
import {book} from '../strategy.mjs';
import {learnView} from '../learn.mjs';
import {createAuth,b58enc} from '../auth.mjs';

let chromium,devices;
try{({chromium,devices}=await import('playwright'));}
catch{try{({chromium,devices}=await import('/opt/ghost-check/node_modules/playwright/index.mjs'));}catch{throw Error('Playwright is missing: the sign-in check needs it');}}
const KEY='test-admin-key-0123456789abcdef';
const newWallet=()=>{const p=generateKeyPairSync('ed25519');return {address:b58enc(p.publicKey.export({format:'der',type:'spki'}).subarray(-32)),sign:m=>[...sign(null,Buffer.from(m),p.privateKey)]};};
const me=newWallet(),other=newWallet();
const snap=()=>({...report(book(58.1),[]),running:true,busy:false,message:'Scanning',at:Date.now(),ai:0,paperSafetyActive:true,safety:null,bot:null});
const usdc={owner:me.address,wc:null,view:()=>({owner:true,jupiter:true,limits:{perTrade:1,perDay:5,slippageBps:100},spent:0,open:null,log:[]})};
const T=Date.now(),coinA='A'.repeat(40)+'pump',coinB='B'.repeat(40)+'pump',SIG='5'.repeat(88),TRADER='T'.repeat(43);
const paperLog=[{time:T-9e5,mode:'paper',side:'buy',mint:coinB,qty:100,price:.049,fee:.1,reason:'rising'},{time:T-6e5,mode:'paper',side:'sell',mint:coinB,qty:100,price:.0621,fee:.13,reason:'profit'},{time:T-6e4,mode:'paper',side:'buy',mint:coinA,qty:100,price:.049,fee:.1,reason:'rising'}];
const watchSnap=()=>({...report({cash:96.08,pos:{mint:coinA,qty:100,price:.049,cost:5,time:T-6e4},log:paperLog,day:'x',daily:1.08},[{mint:coinA,cap:9e3,price:.0539,native:1,buys:20,sells:2,change:9,volume:900,at:Date.now(),priceAt:Date.now()}]),learn:learnView({paper:{log:paperLog},ai:{log:[]}}),running:true,runFor:3725,busy:false,message:'owner-message',plain:'owner-plain',at:Date.now(),ai:0,paperSafetyActive:true,safety:null,bot:null});
const realSnap=()=>({...watchSnap(),bot:{on:true,armed:true,address:TRADER,funds:{usdc:12.3456,sol:.01},gate:{ok:true,reason:'ok'},kill:false,halted:false,daily:0,spent:1,pos:{mint:coinA,qty:5e4,cost:1,price:2e-5,time:T-6e4},pending:null,closed:1,wins:1,losses:0,net:.1819,curve:[0,.1819],failed:0,log:[{time:T-6e4,side:'buy',mint:coinA,usdc:1,fee:.0005,pnl:null,reason:'x',signature:SIG},{time:T-6e5,side:'sell',mint:coinB,usdc:1.1819,fee:.0005,pnl:.1819,reason:'x',signature:SIG}]}});
const start=owner=>desk(0,snap,()=>{},{hosted:true,adminKey:KEY,auth:createAuth({owner}),usdc,portfolio:()=>({points:[]})});
const [mine,unset,spaced]=await Promise.all([start(me.address),start(undefined),start(' '+me.address+'\n')]);
const PASS='Correct horse 42',view={show:false,real:false};
const safe=await desk(0,()=>({...(view.real?realSnap():watchSnap()),show:view.show}),(cmd,x)=>{if(cmd==='show'){view.show=x.on;return {ok:true,say:x.on?'On: visitors see it.':'Off: only you.'};}},{hosted:true,adminKey:KEY,auth:createAuth({owner:me.address,password:PASS}),usdc,show:()=>view.show,publicWallet:me.address,portfolio:()=>({range:'1d',points:[{t:1,total:100},{t:2,total:101.08}],start:100,now:101.08,change:1.08,changePct:1.08,high:101.08,low:100,maxDrawdownPct:0})});
const browser=await chromium.launch();
test.after(async()=>{await browser.close();for(const d of [mine,unset,spaced,safe])d.server.close();});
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
  await page.waitForFunction(([h,w])=>document.getElementById("state").textContent.startsWith(h||w?"running":"private"),[!!hash,site===safe&&view.show]);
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
test('S24b. the switch moves together with the words, also when the next refresh of the page is slow',async t=>{
  const {d}=await smartDesk(t),page=await open(ANDROID,{at:'phantom',site:d,before:p=>smartHttps(p,d)});await said(page,/^signed in/);
  const msg=re=>page.waitForFunction(r=>new RegExp(r,'i').test(document.getElementById('smartmsg').textContent),re,{timeout:4000}),sw=page.locator('#smartsw');
  await page.locator('#smartadr').fill(W);await page.locator('#smartadd').tap();await msg('wallet added');
  await page.evaluate(()=>{const f=window.fetch;window.fetch=async(u,o)=>{if(String(u).includes('/status'))await new Promise(r=>setTimeout(r,800));return f(u,o);};});
  await sw.tap();await msg('^on:');assert.equal(await sw.getAttribute('aria-checked'),'true');await page.context().close();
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
// The wallet and the password: both are needed.
test('P1. with a password set, the page asks for it, says what was wrong, and opens only with the right one',async()=>{
  view.show=false;view.real=false;const page=await open(ANDROID,{at:'phantom',site:safe,tap:false}),pw=page.locator('#signpw'),tap=()=>page.locator('#signin').click();
  assert.equal(await pw.isVisible(),true);assert.equal(await pw.getAttribute('type'),'password');const b=await pw.boundingBox(),s=await page.locator('#signin').boundingBox();assert.ok(b.height>=44&&b.y+b.height<=s.y&&b.x>=0&&b.x+b.width<=page.viewportSize().width,JSON.stringify([b,s]));
  await tap();await said(page,/^Type your password first/);assert.equal(await page.evaluate(()=>document.activeElement.id),'signpw');
  await pw.fill('wrong one');await tap();await said(page,/wallet is right, but the password is not/);assert.equal(await pw.inputValue(),'');assert.match(await page.locator('#state').textContent(),/^private/);
  await pw.fill(PASS);await tap();await said(page,/^signed in/);await page.waitForFunction(()=>document.getElementById('state').textContent.startsWith('running'));assert.equal(await pw.isVisible(),false);assert.equal(await pw.inputValue(),'');
  assert.ok(!(await page.evaluate(()=>JSON.stringify(localStorage)+document.documentElement.outerHTML)).includes(PASS),'the password stays nowhere');
  await page.reload({waitUntil:'networkidle'});await page.waitForFunction(()=>document.getElementById('state').textContent.startsWith('running'));assert.equal(await pw.isVisible(),false,'still signed in: not asked again');
  await page.context().close();
});
test('P16. signed in and the page opened again: one tap connects the wallet for a swap, asks no password and no second signature; another wallet still gets nowhere',async()=>{
  for(const site of [safe,mine]){const page=await open(DESKTOP,{at:'phantom',site,tap:false}),pw=page.locator('#signpw');if(site===safe)await pw.fill(PASS);await page.locator('#signin').click();await said(page,/^signed in/);
    await page.reload({waitUntil:'networkidle'});await said(page,/^signed in/);const calls=[];page.on('request',r=>{if(r.url().includes('/auth/'))calls.push(r.url());});assert.equal(await page.evaluate(()=>!!wallet),false);
    await page.locator('#signin').click();await page.waitForFunction(()=>!!wallet,null,{timeout:4000});assert.match(await page.locator('#who').textContent(),/^signed in/);assert.equal(await pw.isVisible(),false);assert.deepEqual(calls,[],'no new sign-in');
    await page.evaluate(()=>load());assert.match(await page.locator('#who').textContent(),/^signed in/);await page.context().close();}
  const page=await open(DESKTOP,{at:'phantom',site:safe,tap:false});await page.locator('#signpw').fill(PASS);await page.locator('#signin').click();await said(page,/^signed in/);
  await page.evaluate(async a=>{wallet=null;await signIn({async connect(){return {publicKey:{toString:()=>a}};},async signMessage(){return {signature:new Uint8Array(64)};}});},other.address);assert.equal(await page.evaluate(()=>!!wallet),false);assert.match(await page.locator('#who').textContent(),/not the owner wallet/);await page.context().close();
});
test('P2. Enter in the password box signs in too; another wallet with the right password is refused and learns nothing',async()=>{
  let page=await open(DESKTOP,{at:'phantom',site:safe,tap:false});await page.locator('#signpw').fill(PASS);await page.locator('#signpw').press('Enter');await said(page,/^signed in/);await page.context().close();
  page=await open(DESKTOP,{at:'phantom',who:other,site:safe,tap:false});await page.locator('#signpw').fill('wrong one');await page.locator('#signin').click();await said(page,/not the owner wallet/);assert.doesNotMatch(await page.locator('#who').textContent(),/password/i);await page.context().close();
  page=await open(DESKTOP,{at:'phantom',site:mine,tap:false});assert.equal(await page.locator('#signpw').isVisible(),false,'no password on this server: no box');await page.context().close();
});
test('P6. opened with the private link, the page asks for the password before the first tap, and the box stays while you type',async()=>{
  view.show=false;view.real=false;const page=await open(ANDROID,{at:'phantom',site:safe,tap:false,hash:'#'+KEY}),pw=page.locator('#signpw');await page.waitForFunction(()=>document.getElementById('state').textContent.startsWith('running'));
  assert.equal(await pw.isVisible(),true);await pw.fill(PASS.slice(0,6));for(let i=0;i<3;i++)await page.evaluate(()=>load());assert.equal(await pw.isVisible(),true);assert.equal(await pw.inputValue(),PASS.slice(0,6));
  await pw.fill(PASS);await page.locator('#signin').click();await said(page,/^signed in/);assert.equal(await pw.isVisible(),false);await page.context().close();
});
test('P7. signing in and out on the watch page while real money is on: the owner gets the value line back, reads why it was signed out, and nothing typed stays behind',async()=>{
  view.show=true;view.real=true;const page=await open(DESKTOP,{at:'phantom',site:safe,tap:false});await watching(page);await page.waitForFunction(()=>document.getElementById('mode').textContent.startsWith('REAL'),null,{timeout:15000});assert.equal(await page.locator('#walletgraph').isVisible(),false);
  await page.locator('#signpw').fill(PASS);await page.locator('#signin').click();await said(page,/^signed in/);await page.waitForFunction(()=>document.getElementById('run').getClientRects().length>0);assert.equal(await page.locator('#walletgraph').isVisible(),true);
  await page.evaluate(()=>{for(const [id,v] of [['aikey','sk-or-typed-secret'],['smartadr','typedwallet'],['gmmint','typedcoin'],['usdcmint','typedusdc']])document.getElementById(id).value=v;document.getElementById('ack').checked=document.getElementById('botack').checked=true;});
  await page.locator('#signout').click();await watching(page);await page.evaluate(()=>load());assert.match(await page.locator('#who').textContent(),/signed out on all your devices/);
  assert.deepEqual(await page.evaluate(()=>['aikey','smartadr','gmmint','usdcmint'].map(i=>document.getElementById(i).value).concat(document.getElementById('ack').checked,document.getElementById('botack').checked)),['','','','',false,false]);
  view.real=false;await page.waitForFunction(()=>document.getElementById('mode').textContent.startsWith('PAPER'),null,{timeout:15000});await page.waitForFunction(()=>document.getElementById('wgline').getAttribute('points'),null,{timeout:2500});view.show=false;await page.context().close();
});
test('P8. the watch page fills a computer and an iPad, also when the details were once open in this browser; the big number counts the open coins',async()=>{
  view.show=true;view.real=false;for(const [width,height] of [[820,1180],[1180,820],[1440,790],[1700,900],[1920,1000],[2560,1300]])for(const details of [false,true]){const page=await open({viewport:{width,height}},{site:safe,tap:false});
    if(details){await page.evaluate(()=>localStorage.setItem('ghostdip.view',JSON.stringify({details:true})));await page.reload({waitUntil:'networkidle'});}await watching(page);await page.waitForTimeout(150);
    const r=await page.evaluate(()=>{const B=document.querySelector('.right').getBoundingClientRect(),c=[...document.querySelectorAll('.right>.card')].filter(e=>e.getClientRects().length).map(e=>e.getBoundingClientRect());const blank=Math.max(...[...document.querySelectorAll('.right>.card')].filter(e=>e.getClientRects().length).map(e=>parseFloat(getComputedStyle(e).paddingBottom)));return {blank,area:c.reduce((a,x)=>a+x.width*x.height,0)/(B.width*B.height),use:B.width/innerWidth,over:document.documentElement.scrollWidth-innerWidth,cash:document.getElementById('cash').textContent,started:document.getElementById('started').textContent};});
    assert.ok(r.use>.92&&r.area>.9&&r.blank<260&&r.over<=0,width+' '+JSON.stringify(r));assert.equal(r.cash,'$101.28','cash 96.08, a coin for 5 that is 0.20 up');assert.match(r.started,/coins included.*started at \$100\.00/);await page.context().close();}
  view.show=false;
});
const seenBy=page=>page.evaluate(()=>[...document.querySelectorAll('button,a,input,summary,[role=switch]')].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden').map(e=>e.id||e.className||e.textContent));
const watching=page=>page.waitForFunction(()=>document.getElementById('watchcard').getClientRects().length>0);
// The real site is on https and the server asks for that address; here the page is on http, so the test passes the request on as the real site sends it.
const asHttps=page=>page.route('**/show',async r=>{const q=r.request(),u=new URL(q.url()),a=await fetch(u,{method:'POST',headers:{authorization:(await q.allHeaders()).authorization,origin:'https://'+u.host},body:q.postData()});await r.fulfill({status:a.status,contentType:'application/json',body:await a.text()});});
test('P3. the owner lets visitors watch: they see the paper trades and the public wallet, and no button that does anything; off again, and the page is empty',async()=>{
  view.show=false;view.real=false;const errors=[],guest=await open(ANDROID,{site:safe,tap:false});guest.on('pageerror',e=>errors.push(e.message));assert.equal(await guest.locator('#watchcard').isVisible(),false);
  const boss=await open(DESKTOP,{at:'phantom',site:safe,tap:false});await asHttps(boss);await boss.locator('#signpw').fill(PASS);await boss.locator('#signin').click();await said(boss,/^signed in/);await boss.waitForFunction(()=>!document.getElementById('showsw').disabled);
  assert.equal(await boss.locator('#showsw').getAttribute('aria-checked'),'false','it starts off');await boss.locator('#showsw').click();await boss.waitForFunction(()=>document.getElementById('showsw').getAttribute('aria-checked')==='true');assert.equal(view.show,true);
  await watching(guest);const text=await guest.locator('body').innerText();
  for(const re of [/Practice money, not real money/i,/\$101\.28/,/WIN/,/reached the \+20% target/,/1 coin open now/,/\+10\.0%/,/Wallet of the owner/])assert.match(text,re);for(const no of ['owner-message','owner-plain','Private desk','Bot card'])assert.ok(!text.includes(no),no);
  const ids=await seenBy(guest);for(const id of ['run','real','aisave','smartsw','botsw','botkill','usdcgo','showsw','details','signout'])assert.ok(!ids.includes(id),id+' in '+ids);
  assert.equal(await guest.locator('#watchwallet a').getAttribute('href'),'https://solscan.io/account/'+me.address);assert.ok(await guest.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await guest.waitForFunction(()=>document.getElementById('wgline').getAttribute('points'));assert.match(await guest.locator('#wgchange').textContent(),/101\.08/);
  await boss.locator('#showsw').click();await guest.waitForFunction(()=>document.getElementById('state').textContent.startsWith('private'));assert.equal(await guest.locator('#watchcard').isVisible(),false);assert.ok(!(await guest.locator('body').innerText()).includes('96.08'));assert.equal(await guest.locator('#wgline').getAttribute('points'),'');
  assert.deepEqual(errors,[]);await guest.context().close();await boss.context().close();
});
test('P4. with real money on, visitors see the real trades with a receipt for each, the two public wallets, and not the balance',async()=>{
  view.show=true;view.real=true;for(const device of [ANDROID,DESKTOP]){const page=await open(device,{site:safe,tap:false});await watching(page);await page.waitForFunction(()=>document.getElementById('mode').textContent.startsWith('REAL'),null,{timeout:15000}); // the server keeps a view ready for 5 seconds
    const text=await page.locator('body').innerText();
    for(const re of [/REAL MODE/,/REAL money/,/BUY/,/SELL/,/\+0\.1819 USDC/,/Wallet the bot trades with/])assert.match(text,re);for(const no of ['12.3456','96.08','Practice money'])assert.ok(!text.includes(no),no);
    assert.deepEqual(await page.locator('#watchrows a').evaluateAll(a=>a.map(x=>[x.href,x.rel])),[['https://solscan.io/tx/'+SIG,'noopener noreferrer'],['https://solscan.io/tx/'+SIG,'noopener noreferrer']]);
    assert.equal(await page.locator('#walletgraph').isVisible(),false);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.context().close();}
  view.real=false;
});
test('P5. the owner signs in on the watch page and gets the whole desk; after Sign out it is the watch page again',async()=>{
  view.show=true;view.real=false;const page=await open(ANDROID,{at:'phantom',site:safe,tap:false});await watching(page);await page.locator('#signpw').fill(PASS);await page.locator('#signin').click();await said(page,/^signed in/);
  await page.waitForFunction(()=>document.getElementById('run').getClientRects().length>0);assert.equal(await page.locator('#watchcard').isVisible(),false);assert.equal(await page.locator('#showcard').isVisible(),true);
  await page.locator('#signout').click();await watching(page);assert.equal(await page.locator('#run').isVisible(),false);assert.equal(await page.locator('#showcard').isVisible(),false);assert.equal(await page.locator('#signpw').isVisible(),true);view.show=false;await page.context().close();
});
