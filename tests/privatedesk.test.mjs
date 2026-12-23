// The hosted Desk is private. Three people can open it:
//   a visitor (no key, or a wrong one)  -> nothing about the bot, only "Private desk: open your private link"
//   the private link (GHOST_ADMIN_KEY)  -> the paper desk, also when OWNER_WALLET is not set; no real-money details
//   the owner wallet (signed in)        -> the paper desk and the real-money details
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {connect} from 'node:net';
import {desk,report} from '../desk.mjs';
import {deskPage} from '../deskpage.mjs';
import {createAuth,b58enc} from '../auth.mjs';
import {portfolioView} from '../portfolio.mjs';
import {book} from '../strategy.mjs';

const ADMIN='test-admin-key-0123456789abcdef'; // made-up test key
const COIN='C'.repeat(44),SCANNED='D'.repeat(44),BOTWALLET='B'.repeat(44),REALCOIN='R'.repeat(44),SIG='S'.repeat(80);
const now=Date.now();
const pair=generateKeyPairSync('ed25519');
const address=b58enc(pair.publicKey.export({format:'der',type:'spki'}).subarray(-32));

// A desk with something to hide in every place: paper trades, an AI decision, a pick, and real-money records.
const paper=()=>({...book(77.77),log:[
  {side:'buy',mint:COIN,price:1,qty:10,fee:0.1,time:now-90000,reason:'paper-reason'},
  {side:'sell',mint:COIN,price:1.5,qty:10,fee:0.1,time:now-60000,reason:'paper-reason'}]});
const row={mint:SCANNED,cap:11000,buys:30,sells:5,change:20,volume:2000,price:0.001,priceAt:now,at:now};
const snapshot=(extra={})=>({...report(paper(),[row],null,null,[],[],null,[{mint:COIN,role:'decision',said:'BUY',pass:true,reason:'ai-reason',cost:0.01,at:now-91000}]),
  running:true,busy:false,message:'secret-message',at:now,ai:0.01,balanceSol:null,
  portfolio:{closed:0,wins:0,net:0,fees:0,curve:[0],receipts:[{time:now,side:'buy',mint:REALCOIN,sol:0.005,fee:0,signature:SIG}],halted:false,daily:0,limits:{}},
  bot:{on:false,armed:true,address:BOTWALLET,funds:{usdc:12.3456,sol:0.02},pos:null,log:[{side:'buy',mint:REALCOIN,usdc:1,signature:SIG}]},botWallet:[10,12.3456],botBooks:'Books: BUY 1.0000 USDC',
  testBooks:{since:now-864e5,aiCost:0.25,rows:[{name:'+20/-8',main:true,closed:3,wins:2,net:64.46,netAfterAi:64.21,drop:1.5},{name:'+80/-20',main:false,closed:2,wins:0,net:-41.12,netAfterAi:-41.37,drop:43.19}]},...extra});
const state={paper:paper(),bot:{pos:null,log:[]},history:[{t:now-1000,cash:77.77,pos:0,total:77.77,bot:12.3456}],ai:{total:0.01}};
const usdcView=()=>({owner:true,jupiter:true,limits:{perTrade:1,perDay:5,slippageBps:100},spent:3.21,open:{mint:REALCOIN,usd:1,at:now,signature:SIG},log:[{time:now,usdc:1,qty:5,mint:REALCOIN,signature:SIG}]});
const REAL=[BOTWALLET,'12.3456',REALCOIN,SIG,'Books:','3.21'];
const PAPER=[COIN,SCANNED,'77.77','64.21','41.37','43.19','paper-reason','ai-reason','secret-message'];

async function open(t,{owner=address,snap=snapshot,adminKey=ADMIN}={}){
  const calls=[],auth=createAuth({owner});
  const d=await desk(0,snap,cmd=>calls.push(cmd),{hosted:true,adminKey,auth,
    portfolio:(range,isOwner)=>portfolioView(state,range,{owner:isOwner}),usdc:{owner,state:()=>({}),save(){},wc:'public-project-id',view:usdcView}});
  t.after(()=>d.server.close());
  const base='http://127.0.0.1:'+d.server.address().port;
  const head=tok=>tok===undefined?{}:{authorization:'Bearer '+tok};
  const signIn=async()=>{
    const c=await (await fetch(base+'/auth/challenge',{method:'POST'})).json();
    return fetch(base+'/auth/login',{method:'POST',body:JSON.stringify({address,nonce:c.nonce,signature:b58enc(sign(null,Buffer.from(c.message),pair.privateKey))})});
  };
  return {base,calls,signIn,post:(path,tok)=>fetch(base+path,{method:'POST',headers:head(tok)}),get:(path,tok)=>fetch(base+path,{headers:head(tok)})};
}
const EMPTY={viewer:'public',wc:'public-project-id',bot:null,botWallet:null,botBooks:null}; // all a visitor gets
const hides=(text,words,who)=>{for(const w of words)assert.ok(!text.includes(w),who+' was sent '+w.slice(0,14));};

test('visitor: /status and the value history hold no trades, balances, picks or decisions; /health stays public',async t=>{
  const {post,get,calls}=await open(t);
  for(const tok of [undefined,'','wrong-key-wrong-key-wrong-key-00',ADMIN.slice(0,-1),ADMIN+'x']){
    const status=await post('/status',tok),text=await status.text();
    assert.equal(status.status,200);
    hides(text,[...PAPER,...REAL],'a visitor');
    assert.deepEqual(JSON.parse(text),EMPTY,'nothing else is sent, so nothing new can leak later');
    for(const range of ['1h','1d','all']){
      const history=await (await get('/portfolio?range='+range,tok)).text();
      hides(history,[...PAPER,...REAL],'a visitor (history)');
      assert.deepEqual(JSON.parse(history),{viewer:'public'});
    }
    for(const cmd of ['/start','/stop','/mode','/bot','/kill'])assert.equal((await post(cmd,tok)).status,403,cmd);
  }
  assert.deepEqual(calls,[]);
  assert.equal(await (await get('/health')).text(),'ok');
  const html=await (await get('/')).text();
  hides(html,[COIN,SCANNED,'77.77',BOTWALLET,'12.3456',REALCOIN,SIG,ADMIN],'the page itself');
});

test('private link: works on its own, also when OWNER_WALLET is not set, and gets no real-money details',async t=>{
  for(const owner of [address,null]){
    const {post,get,calls}=await open(t,{owner});
    const text=await (await post('/status',ADMIN)).text(),s=JSON.parse(text);
    assert.equal(s.viewer,'owner');assert.equal(s.cash,77.77);
    assert.equal(s.journal.length,2);assert.equal(s.roles[0].reason,'ai-reason');assert.equal(s.picks.mint,SCANNED);
    hides(text,REAL,'the private link');
    const history=await (await get('/portfolio?range=1d',ADMIN)).text();
    assert.equal(JSON.parse(history).now,77.77);assert.equal(JSON.parse(history).trades.length,1);
    hides(history,REAL,'the private link (history)');
    assert.equal((await post('/stop',ADMIN)).status,200);assert.deepEqual(calls,['stop']);
  }
});

test('owner wallet: signs in without the private link and gets the paper desk and the real-money details',async t=>{
  const {post,get,signIn}=await open(t);
  const {token}=await (await signIn()).json();
  const text=await (await post('/status',token)).text(),s=JSON.parse(text);
  assert.equal(s.viewer,'owner');
  for(const w of [...PAPER,...REAL])assert.ok(text.includes(w),'the owner is missing '+w.slice(0,14));
  assert.equal((await (await get('/portfolio?range=1d',token)).json()).bot.now,12.3456);
});

test('with OWNER_WALLET not set, a wallet cannot sign in: only the private link opens the desk',async t=>{
  const {signIn}=await open(t,{owner:null});
  assert.equal((await signIn()).status,403);
});

test('real mode or the real bot on: the private link gets no real numbers, but can still press Stop',async t=>{
  const live=await open(t,{snap:()=>snapshot({mode:'live',cash:0.4321,balanceSol:0.4321})});
  const text=await (await live.post('/status',ADMIN)).text();
  hides(text,['0.4321',...PAPER,...REAL],'the private link in real mode');
  assert.deepEqual(JSON.parse(text),{...EMPTY,real:true,running:true});
  assert.equal((await live.post('/stop',ADMIN)).status,200);assert.deepEqual(live.calls,['stop']);
  const bot=await open(t,{snap:()=>snapshot({message:'bought 1 USDC of '+REALCOIN,bot:{on:true,address:BOTWALLET}})});
  hides(await (await bot.post('/status',ADMIN)).text(),REAL,'the private link with the bot on');
  // With the bot on, the scan rows and the last answer are about the real position.
  const held=await open(t,{snap:()=>snapshot({...report(paper(),[{...row,mint:REALCOIN}],null,{text:'Holding '+REALCOIN,at:now}),message:'x',bot:{on:true}})});
  const s=await (await held.post('/status',ADMIN)).text();
  hides(s,[REALCOIN,'Holding'],'the private link while the bot holds a coin');
  assert.equal(JSON.parse(s).picks.total,0);
});

test('a private key with spaces, symbols or a stray line end opens the desk the way a browser sends it',async t=>{
  for(const adminKey of ['my private ghost desk key 2026','quote"key<0123456789abcdef>`x','newline-key-0123456789abcdef\n','pct%41key-0123456789abcdefgh']){
    const {post}=await open(t,{adminKey});
    const sent=new URL('https://desk.example/#'+adminKey).hash.slice(1); // what location.hash holds in every browser
    assert.equal((await (await post('/status',sent)).json()).viewer,'owner',JSON.stringify(adminKey));
  }
  const {post}=await open(t,{adminKey:' '.repeat(30)});
  assert.equal((await (await post('/status','')).json()).viewer,'public','an empty key never counts as a login');
});

test('no web address can stop the desk: built-in names under /vendor/ are just not found',async t=>{
  const {base,get}=await open(t);
  for(const name of ['__proto__','constructor','toString','hasOwnProperty']){
    await new Promise(done=>{const c=connect(new URL(base).port,'127.0.0.1',()=>c.write('GET /vendor/'+name+' HTTP/1.1\r\nHost: h\r\nConnection: close\r\n\r\n'));let r='';c.on('data',d=>r+=d);c.on('close',()=>{assert.match(r,/^HTTP\/1\.1 40[45]/,name);done();});c.setTimeout(1500,()=>c.destroy());c.on('error',()=>{});});
    assert.equal(await (await get('/health')).text(),'ok');
  }
});

test('the local desk (not hosted) still sends its value history as before',async t=>{
  const d=await desk(0,snapshot,()=>{},{portfolio:(range,isOwner)=>portfolioView(state,range,{owner:isOwner})});
  t.after(()=>d.server.close());
  assert.equal((await (await fetch(new URL('/portfolio?range=1d',d.url))).json()).now,77.77);
});

// ---- The page. Its own script runs here with a stand-in browser.
function page({hash='',answer=async()=>({ok:false})}={}){
  const els=new Map(),asked=[],window={};
  const node=()=>({style:{setProperty(k,v){this[k]=v;}},dataset:{},children:[],className:'',hidden:false,textContent:'',
    classList:{set:new Set(),toggle(c,force){const add=force===undefined?!this.set.has(c):!!force;if(add)this.set.add(c);else this.set.delete(c);return add;}},
    append(...a){this.children.push(...a);},replaceChildren(...a){this.children=a;},setAttribute(k,v){this[k]=v;},animate(){}});
  const document={body:node(),getElementById:id=>{if(!els.has(id))els.set(id,node());return els.get(id);},createElement:()=>node(),createElementNS:()=>node(),createTextNode:x=>({textContent:String(x),children:[]})};
  const location={hash};
  const code=deskPage.slice(deskPage.lastIndexOf('<script>')+8,deskPage.lastIndexOf('</script>'));
  const fetchStub=(url,opts)=>{asked.push([url,opts?.headers?.Authorization]);return answer(url,opts);};
  const api=new Function('document','fetch','location','setInterval','navigator','window',code+';return {draw,load,loadGraph,setSession:t=>{key=t;wallet={};}};')(document,fetchStub,location,()=>0,{},window);
  const words=n=>[n.textContent,...(n.children??[]).map(words)].join(' ');
  return {...api,asked,window,location,document,el:id=>document.getElementById(id),shown:()=>[...els.values()].map(words).join(' ')};
}
const json=body=>({ok:true,status:200,json:async()=>JSON.parse(JSON.stringify(body))});
const settle=()=>new Promise(r=>setTimeout(r,10));
const MESSAGE='Private desk: open your private link';
const TITLES=['SCANNER','ANALYST','RISK','EXECUTION','LEDGER','YOU'];

test('page: a visitor reads the private message, and the cards keep their titles',()=>{
  const p=page();p.draw({viewer:'public',wc:null});
  assert.equal(p.el('health').textContent,MESSAGE);
  assert.equal(p.el('run').disabled,true);
  for(const id of ['real','ackbox','aikey','aisave','botcard'])assert.equal(p.el(id).hidden,true,id);
  assert.equal(p.el('cash').textContent,'-');
  for(const title of TITLES)assert.ok(p.el('svc').children.some(c=>c.children.some(x=>x.textContent===title)),title);
});

test('page: the owner sees the paper books in a table; a visitor does not get the card at all',()=>{
  const p=page();
  p.draw(snapshot({viewer:'owner',usdc:null,wc:null}));
  assert.equal(p.el('bookscard').hidden,false);
  assert.deepEqual(p.el('bookrows').children.map(r=>r.children.map(c=>c.textContent)),[['+20/-8 *','3','2','$64.21','-$1.50'],['+80/-20','2','0','-$41.37','-$43.19']]);
  assert.deepEqual(p.el('bookrows').children.map(r=>r.children[3].className),['num ok','num bad'],'a profit is green, a loss is red');
  assert.match(p.el('booknote').textContent,/Worst drop = the biggest fall of the profit from its best point, before AI cost/);
  assert.match(p.el('booknote').textContent,/book in use.*AI cost.*\$0\.25.*never changes a setting by itself/);
  p.draw({viewer:'public',wc:null});
  assert.equal(p.el('bookscard').hidden,true);assert.equal(p.el('bookrows').children.length,0);
  p.draw(snapshot({viewer:'owner',usdc:null,wc:null,testBooks:undefined}));
  assert.equal(p.el('bookscard').hidden,true,'no numbers from the server, no empty card');
});

test('page: when the login ends, every number, coin and trade is wiped from the screen',async()=>{
  const p=page();
  p.draw(snapshot({viewer:'owner',usdc:usdcView(),wc:null}));
  assert.match(p.el('cash').textContent,/77\.77/);assert.match(p.shown(),/ai-reason/);
  p.draw({viewer:'public',wc:null});
  const left=p.shown();
  for(const w of ['77.77','64.21','41.37','43.19','taken off every row','CCCC','DDDD','BBBB','RRRR','SSSS','12.34','3.21','paper-reason','ai-reason','secret-message'])assert.ok(!left.includes(w),'still on the page: '+w);
  assert.equal(p.el('spark').points,'');
  p.draw(snapshot({viewer:'owner',usdc:usdcView(),wc:null}));
  assert.match(p.el('cash').textContent,/77\.77/,'signing in again brings it back');
  assert.equal(p.el('run').disabled,false);
});

test('page: a wallet login that ended falls back to the private link by itself',async()=>{
  const p=page({hash:'#'+ADMIN,answer:async(url,o)=>o.headers.Authorization==='Bearer '+ADMIN?json(url==='/status'?snapshot({viewer:'owner',usdc:null,wc:null}):{points:[]}):json({viewer:'public',wc:null})});
  await settle();
  p.setSession('ended-session');
  await p.load();await settle();
  assert.match(p.el('cash').textContent,/77\.77/);
  assert.match(p.el('who').textContent,/signed out/);
});

test('page: opening the private link while the page is already open lets the owner in without a reload',async()=>{
  const p=page({answer:async(url,o)=>o.headers.Authorization==='Bearer '+ADMIN?json(url==='/status'?snapshot({viewer:'owner',usdc:null,wc:null}):{points:[{t:1,total:77},{t:2,total:78}],start:77,now:78,change:1,high:78,low:77}):json({viewer:'public',wc:null})});
  await settle();
  assert.equal(p.el('health').textContent,MESSAGE);
  p.location.hash='#'+ADMIN;p.window.onhashchange();await settle();
  assert.match(p.el('cash').textContent,/77\.77/);
  assert.match(p.el('wgstats').textContent,/high/,'the value line loads at once too');
});

test('page: in real mode the private link says to use the owner wallet, and Stop still works',()=>{
  const p=page();p.draw({viewer:'public',wc:null,real:true,running:true});
  assert.match(p.el('health').textContent,/Real money is on: sign in with the owner wallet/);
  assert.equal(p.el('run').disabled,false);assert.match(p.el('run')['aria-label'],/Stop/);
});

test('page: it draws exactly what the server sends the private link, USDC card included',async t=>{
  const {post}=await open(t);
  const p=page();p.draw(await (await post('/status',ADMIN)).json());
  assert.equal(p.el('usdcpill').textContent,'owner wallet only');
  assert.equal(p.el('svc').children.length,7);
  assert.match(p.el('cash').textContent,/77\.77/);
});

test('page: a value history that arrives after the login ended is thrown away',async()=>{
  let release;
  const p=page({answer:url=>url==='/status'?Promise.resolve({ok:false}):new Promise(r=>{release=r;})});
  p.draw({viewer:'public',wc:null});
  release(json({points:[{t:1,total:77},{t:2,total:78}],start:77,now:78,change:1,high:78,low:77}));await settle();
  assert.doesNotMatch(p.shown(),/\$7[78]/);
});

test('page: going back from the wallet to the private link wipes the real-money lines',async()=>{
  const p=page({hash:'#'+ADMIN,answer:async(url,o)=>o.headers.Authorization==='Bearer '+ADMIN?json(url==='/status'?snapshot({viewer:'owner',usdc:{owner:true,jupiter:true,limits:usdcView().limits,locked:true},bot:null,wc:null}):{points:[]}):json({viewer:'public',wc:null})});
  await settle();
  p.draw(snapshot({viewer:'owner',usdc:usdcView(),wc:null}));p.el('usdcmsg').textContent='Confirmed on chain: 1 USDC';
  p.setSession('ended-session');await p.load();await settle();
  assert.match(p.el('cash').textContent,/77\.77/);
  for(const w of ['Confirmed on chain','BBBB','RRRR','12.34'])assert.ok(!p.shown().includes(w),'still on the page: '+w);
});
