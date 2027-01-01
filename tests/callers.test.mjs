// The "Follow the callers" practice (callers.mjs, JOURNAL.md test 67) and its math in Rust (ghostmath.wasm): it watches callers' own wallets on the chain,
// buys what the first of them buys and sells 15 minutes later. Practice money only; nothing is signed or sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {readSwap,poolHidden,coinsFor,solFor,judge,sourceSum} from '../ghostmath.mjs';
import {CALLERS,createCallers,callersView} from '../callers.mjs';
import {b58decode,b58encode} from '../pumplogs.mjs';
import {watchView} from '../watch.mjs';
import {deskPage} from '../deskpage.mjs';
const src=f=>readFileSync(new URL('../'+f,import.meta.url)),near=(a,b,e=1e-9,m='')=>assert.ok(Math.abs(a-b)<=e*Math.max(1,Math.abs(b)),m+' '+a+' is not '+b);
const SWAP='pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA',SOL='So11111111111111111111111111111111111111112',MIN=60000,key=n=>b58encode(Buffer.alloc(32,n)),W=[key(1),key(2),key(3)];

test('C1. the built math is made from the Rust source that is here',()=>{
  let h=0x811c9dc5;for(const b of src('rust/ghostmath/src/lib.rs'))h=Math.imul(h^b,0x01000193)>>>0;assert.equal(sourceSum(),h,'run rust/build.sh');
});
test('C2. real PumpSwap trades are read right, with the hidden SOL and the fee; rubbish is refused',()=>{
  for(const {hex,want} of JSON.parse(src('tests/data/swaps.json'))){const r=readSwap(Buffer.from(hex,'hex'));assert.equal(r.buy,want.buy);for(const k of ['coins','poolCoins','poolSol','sol','fee','hidden'])near(r[k],want[k]);}
  for(const b of [Buffer.alloc(0),Buffer.alloc(8),Buffer.alloc(449,7),Buffer.alloc(9000)])assert.equal(readSwap(b),null);
});
test('C3. buying and selling at once costs the two fees and no more; selling a lot gets less than the price says',()=>{
  const p={coins:174e12,sol:85e9,hidden:17.5e9,fee:.012},c=coinsFor(1e9,p),ours=1e9/1.012;near(solFor(c,p,ours)/1e9,.988/1.012);
  const plain=(85e9+17.5e9)/174e12*40e12*.988;assert.ok(solFor(40e12,p)<plain*.85);assert.equal(solFor(1e12,{...p,hidden:-90e9}),0);
});
test('C4. the verdict: one caller with many bets counts as one; no bets, no verdict',()=>{
  assert.equal(judge([]),null);const v=judge([{r:.1,who:'a',late:null,twin:-.5},{r:.1,who:'a',late:.2,twin:-.5},{r:.1,who:'a',late:0,twin:null},{r:-.1,who:'b',late:.1,twin:-.4}]);
  near(v.mean,.05);assert.equal(v.callers,2);assert.equal(v.won,.75);near(v.late,.1);assert.equal(v.beats,1);near(v.noise,Math.sqrt(.15**2*4)/4);
});

// A made-up chain: pools with coins and SOL, accounts as Solana prints them, and sockets that say what the callers buy.
function world({state={},at=Date.UTC(2027,0,2)}={}){
  const w={state,now:at,pools:new Map(),socks:[],asked:0,down:false,on:true,draw:0};
  w.pool=(n,o={})=>{const p={id:key(100+n),mint:key(150+n),a:key(200+n),b:key(225+n),coins:200e12,sol:200e9,hidden:0,quote:SOL,...o};w.pools.set(p.id,p);return p;};
  const account=p=>{const b=Buffer.alloc(301);b58decode(p.mint).copy(b,43);b58decode(p.quote).copy(b,75);b58decode(p.a).copy(b,139);b58decode(p.b).copy(b,171);b.writeBigInt64LE(BigInt(Math.round(p.hidden)),245);b.writeBigInt64LE(p.hidden<0?-1n:0n,253);return b;};
  const token=n=>{const b=Buffer.alloc(165);b.writeBigUInt64LE(BigInt(Math.round(n)),64);return b;};
  const rpc=async(m,[ids])=>{w.asked++;if(w.down)throw Error('down');assert.equal(m,'getMultipleAccounts');assert.ok(ids.length<=100);return {value:ids.map(id=>{for(const p of w.pools.values()){if(p.gone)continue;const b=p.id===id?account(p):p.a===id?token(p.coins):p.b===id?token(p.sol):p.mint===id?Buffer.alloc(82,p.digits??6):null;if(b)return {data:[b.toString('base64'),'base64'],owner:p.id===id?SWAP:'x'};}return null;})};};
  class Sock{constructor(){w.socks.push(this);this.sent=[];this.subs=new Map();this.readyState=0;}
    open(){this.readyState=1;this.onopen?.();}send(s){const d=JSON.parse(s);this.sent.push(d);if(d.method==='logsSubscribe'){const id=this.sent.length*7;this.subs.set(d.params[0].mentions[0],id);this.say({id:d.id,result:id});}else this.say({id:d.id,error:{message:'?'}});}
    say(d){this.onmessage?.({data:JSON.stringify(d)});}close(){if(this.readyState===3)return;this.readyState=3;this.onclose?.({});}}
  w.make=()=>new Sock();
  w.bot=createCallers({state,wallets:w.wallets??W,rpc,socket:w.make,now:()=>w.now,on:()=>w.on,save:()=>{w.saved=true;},random:()=>w.draw});
  // a caller buys `sol` in this pool: the trade as the chain prints it, by PumpSwap itself unless `by` says otherwise
  let n=0;w.says=(who,p,sol=1,{buy=true,by=SWAP,sig='s'+ ++n,fee=.012,err=null}={})=>{
    const b=Buffer.alloc(buy?497:449),u=(o,v)=>b.writeBigUInt64LE(BigInt(Math.round(v)),o);Buffer.from(buy?'67f4521f2cf57777':'3e2f370aa503dc2a','hex').copy(b);const at=p.sol+p.hidden,x=sol*1e9,net=buy?x/(1+fee):x,coins=p.coins*net/(at+(buy?net:-net));
    u(16,coins);u(48,p.coins);u(56,p.sol);u(64,x);u(112,buy?net:x*(1-fee));b58decode(p.id).copy(b,120);b58decode(who).copy(b,152);b.writeBigInt64LE(BigInt(Math.round(p.hidden)),b.length-57);b.writeBigInt64LE(p.hidden<0?-1n:0n,b.length-49);
    for(const s of w.socks)if(s.readyState===1&&s.subs.has(who))s.say({method:'logsNotification',params:{subscription:s.subs.get(who),result:{context:{slot:1},value:{signature:sig,err,logs:['Program '+by+' invoke [1]','Program data: '+b.toString('base64'),'Program '+by+' success']}}}});};
  w.tick=async(ms=0)=>{w.now+=ms;await w.bot.tick();};
  w.go=async ms=>{for(let t=0;t<ms;t+=10000)await w.tick(10000);};
  w.start=async()=>{await w.tick();for(const s of w.socks)if(!s.readyState)s.open();await w.go(20000);return w;};w.B=()=>state.callers;
  return w;
}
test('C5. the rule is the one written down before the first bet',()=>{
  assert.deepEqual([CALLERS.stake,CALLERS.holdMs,CALLERS.minSize,CALLERS.maxSize,CALLERS.minBuy,CALLERS.again,CALLERS.slots,CALLERS.lateMs,CALLERS.need,CALLERS.callers,CALLERS.start],[1,15*MIN,400,16000,.1,24*3600000,9,MIN,300,30,10]);
  const l=JSON.parse(src('callers.json'));assert.equal(l.wallets.length,133);assert.equal(new Set(l.wallets).size,133);assert.ok(l.wallets.every(a=>/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a)));assert.match(l.source,/CC BY 4\.0/);
});
test('C6. the first caller who buys a mid-size coin is followed within seconds; 15 minutes later it is sold; the result is what the pool really pays',async()=>{
  const w=await world().start(),p=w.pool(1);w.says(W[0],p,2);await w.tick(1000);const b=w.B().open[0];assert.equal(b.mint,p.mint);assert.equal(b.who,W[0]);assert.ok(w.saved);
  const q={coins:p.coins,sol:p.sol,hidden:0,fee:.012},c=coinsFor(1e9,q);near(b.coins,c);
  p.sol*=1.2;p.coins/=1.2;await w.go(14*MIN);assert.equal(w.B().open.length,1);await w.go(90000);assert.equal(w.B().open.length,0);
  const d=w.B().done[0],want=solFor(c,{...q,coins:p.coins,sol:p.sol},1e9/1.012)/1e9-1-CALLERS.send;near(d.r,want);assert.ok(d.r>.35);near(w.B().net,d.r);assert.equal(w.B().n,1);
});
test('C7. not followed: too small or too big, a tiny buy, a sale, a failed or made-up trade, somebody else, not priced in SOL, a coin of the last 24 hours',async()=>{
  const w=await world().start(),ok=w.pool(1);
  w.says(W[0],w.pool(2,{sol:60e9}),2);w.says(W[0],w.pool(3,{sol:4000e9}),2);w.says(W[0],w.pool(4),.05);w.says(W[0],w.pool(5),2,{buy:false});w.says(W[0],w.pool(6),2,{err:{}});w.says(W[0],w.pool(7),2,{by:key(9)});w.says(W[0],w.pool(8,{quote:key(77)}),2);w.says(W[0],w.pool(9,{digits:9}),2);
  await w.tick(1000);assert.equal(w.B().open.length,0);
  w.says(W[0],ok,2,{sig:'x'});w.says(W[0],ok,2,{sig:'x'});w.says(W[1],ok,2);await w.tick(1000);assert.equal(w.B().open.length,1,'once, for the first');await w.go(16*MIN);w.says(W[2],ok,2);await w.tick(1000);assert.equal(w.B().open.length,0,'not again within a day');
  w.now+=24*60*MIN;w.says(W[2],ok,2);await w.tick(1000);assert.equal(w.B().open.length,1);
});
test('C8. nine at a time; a sign that could not be priced within 30 seconds is let go',async()=>{
  const w=await world().start();for(let i=1;i<=11;i++)w.says(W[i%3],w.pool(i),1);await w.tick(1000);assert.equal(w.B().open.length,9);assert.equal(w.B().skipped,2);
  const x=await world().start();x.down=true;x.says(W[0],x.pool(1),1);await x.go(40000);x.down=false;await x.go(10000);assert.equal(x.B().open.length,0);assert.equal(x.B().skipped,1);
});
test('C9. beside each bet a copy buys a minute later and a twin at a later moment of the hour; they cost no practice money and go into the verdict',async()=>{
  const w=await world().start(),p=w.pool(1);w.draw=0;w.says(W[0],p,2);await w.tick(1000);p.sol*=1.1;p.coins/=1.1;await w.go(80000);p.sol*=1.1;p.coins/=1.1;await w.go(15*MIN);assert.equal(w.B().n,1);const net=w.B().net;
  await w.go(40*MIN);const b=w.B().bets[0];assert.ok(b.late>.15&&b.late<b.r,'the copy paid more: '+b.late);assert.ok(b.twin<0&&b.twin>-.04,'nothing moved for the twin: '+b.twin);assert.equal(w.B().net,net);assert.equal(w.B().side.length,0);
});
test('C10. no answer from the chain: a sale waits; over 5 minutes late it is booked but not judged; a pool that is gone is a loss of the whole bet',async()=>{
  const w=await world().start(),p=w.pool(1);w.says(W[0],p,2);await w.tick(1000);await w.go(14*MIN);w.down=true;await w.go(10*MIN);assert.equal(w.B().open.length,1);w.down=false;await w.go(20000);assert.equal(w.B().open.length,0);assert.equal(w.B().n,1);assert.equal(w.B().bets.length,0);
  const x=await world().start(),q=x.pool(1);x.says(W[0],q,2);await x.tick(1000);q.gone=true;await x.go(20*MIN);assert.equal(x.B().open.length,0);near(x.B().done[0].r,-1-CALLERS.send);
});
test('C11. small groups on a connection; a dropped one comes back; a loud wallet is set aside; stopped, all are closed and nothing is asked',async()=>{
  const w=world();w.wallets=Array.from({length:23},(_,i)=>key(30+i));const s={};Object.assign(w,{bot:createCallers({state:s,wallets:w.wallets,rpc:async()=>({value:[]}),socket:w.make,now:()=>w.now,on:()=>w.on,random:()=>0})});
  await w.go(30000);assert.equal(w.socks.length,3);w.socks.forEach(k=>k.open());await w.go(20000);assert.deepEqual(w.socks.map(k=>k.subs.size),[10,10,3]);assert.equal(callersView(s,true,w.bot).watching,23);
  w.socks[0].close();await w.go(90000);assert.equal(w.socks.length,4);w.socks[3].open();await w.go(20000);assert.equal(w.socks[3].subs.size,10);
  for(let i=0;i<400;i++)w.socks[1].say({method:'logsNotification',params:{subscription:w.socks[1].subs.get(w.wallets[10]),result:{value:{signature:'l'+i,err:null,logs:[]}}}});
  await w.go(120000);w.socks.at(-1).open();await w.go(20000);assert.equal(w.socks.at(-1).subs.size,9);assert.ok(!w.socks.at(-1).subs.has(w.wallets[10]));assert.equal(callersView(s,true,w.bot).aside,1);
  w.on=false;await w.tick(2000);assert.ok(w.socks.every(k=>k.readyState===3||k.readyState===0));const n=w.socks.length;await w.go(120000);assert.equal(w.socks.length,n);
});
test('C12. a silent connection is asked if it still lives, and replaced when it does not answer',async()=>{
  const w=await world().start(),s=w.socks[0];const n=s.sent.length;await w.go(60000);assert.ok(s.sent.length>n,'asked');assert.equal(w.socks.length,1,'it answered');s.say=()=>{};await w.go(150000);assert.ok(w.socks.length>=2);
});
test('C13. the card: nothing is judged before 300 bets; then every mark counts',()=>{
  const st=(n,f)=>({callers:{since:1,n,net:3,skipped:0,open:[],side:[],done:[],feed:[],seen:{},bets:Array.from({length:n},(_,i)=>({who:'w'+i%40,late:.01,twin:-.1,...f(i)}))}}),v=(n,f)=>callersView(st(n,f),true).verdict;
  assert.equal(callersView({},true),null);assert.equal(v(299,()=>({r:.1})),'too few');assert.equal(v(400,i=>({r:.1+(i%3-1)*.01})),'passing');assert.equal(v(400,()=>({r:-.1})),'failing');
  assert.equal(v(400,i=>({r:i<4?30:-.05})),'failing','only by its best');assert.equal(v(400,i=>({r:.1+(i%3-1)*.01,late:-.01})),'failing','not a minute later');assert.equal(v(400,i=>({r:.1,twin:.2})),'failing','the twins did better');assert.equal(v(400,i=>({r:.1+(i%3-1)*.01,who:'w'+i%20})),'failing','too few callers');
});
test('C14. the worker, the page and a visitor; the real-money code does not know it',()=>{
  const r=String(src('runner.mjs'));assert.match(r,/createCallers\(\{state,/);assert.match(r,/callers:live\|\|botOn\?null:callersView\(/);assert.match(deskPage,/id="tailcard"/);assert.match(deskPage,/drawTail\(s\.callers\)/);
  for(const f of ['lock.mjs','wallet.mjs','usdcbot.mjs'])assert.doesNotMatch(String(src(f)),/callers\.mjs|ghostmath/);
  const seen=watchView({mode:'paper',running:true,callers:{n:1,net:1,secret:'x',open:[{mint:'A',at:1,r:.1,who:'w',pool:'p'}],done:[],feed:[]}});assert.equal(seen.callers.n,1);assert.equal(seen.callers.secret,undefined);assert.equal(seen.callers.open[0].pool,undefined);
});
test('C15. a caller who trades by a cheap route of machines pays almost no fee: our bet pays what the coin costs everybody',async()=>{
  const w=await world().start(),p=w.pool(1);w.says(W[0],p,2,{fee:.0005});await w.tick(1000);assert.equal(w.B().open[0].fee,.012,'1,000 SOL coin: 1.2%');
  const q=w.pool(2,{sol:2000e9,coins:200e12});w.says(W[0],q,2,{fee:0});await w.tick(1000);assert.equal(w.B().open[1].fee,.0095,'10,000 SOL coin: 0.95%');
});
test('C16. the verdict is on the first 300 bets and no others, and waits only for the copies of those',async()=>{
  const bets=Array.from({length:299},(_,i)=>({id:'b'+i,at:1,who:'w'+i%40,r:.1+(i%3-1)*.01,late:.05,twin:-.1})),w=await world({state:{callers:{since:1,n:299,net:1,skipped:0,open:[],side:[],done:[],bets,feed:[],seen:{}}}}).start();
  w.says(W[0],w.pool(1),2);w.says(W[0],w.pool(2),2);await w.tick(1000);await w.go(16*MIN);assert.equal(w.B().n,301);assert.equal(w.B().bets.length,300,'the 301st is not among them');assert.equal(callersView(w.state,true).verdict,'waiting','its copies still run');
  await w.go(50*MIN);assert.equal(callersView(w.state,true).verdict,'passing');assert.ok(w.B().bets[299].twin!=null);assert.equal(w.B().n,301);
});
test('C17. a pool that is empty or gone when a copy would buy: the copy kept its money, which is a result of 0; only a copy we missed has none',async()=>{
  const w=await world().start(),p=w.pool(1);w.says(W[0],p,2);await w.tick(1000);p.gone=true;await w.go(60*MIN);assert.deepEqual([w.B().bets[0].late,w.B().bets[0].twin],[0,0]);assert.ok(w.B().bets[0].r<-1);
  const x=await world().start();x.says(W[0],x.pool(1),2);await x.tick(1000);x.down=true;await x.go(5*MIN);x.down=false;await x.go(60*MIN);assert.equal(x.B().bets[0].late,null);assert.ok(x.B().bets[0].twin!=null);
});
test('C18. the owner of a pool takes the money out: our SOL leaves with it, it is not booked as a win',async()=>{
  const w=await world().start(),p=w.pool(1);w.says(W[0],p,2);await w.tick(1000);p.sol/=1000;p.coins/=1000;await w.go(16*MIN);const r=w.B().done[0].r;assert.ok(r<-.8&&r>-1,'got '+r);
});
test('C19. only the first buyer counts: when his buy found no free place, the next buyer of that coin is not followed, and the card says how many were missed',async()=>{
  const w=await world().start();for(let i=1;i<=10;i++)w.says(W[0],w.pool(i),1);await w.tick(1000);assert.equal(w.B().open.length,9);await w.go(16*MIN);w.says(W[1],w.pools.get(key(110)),1);await w.tick(1000);assert.equal(w.B().open.length,0);
  const x=await world().start();x.down=true;x.says(W[0],x.pool(1),1);await x.go(40000);x.down=false;x.says(W[1],x.pools.get(key(101)),1);await x.tick(1000);assert.equal(x.B().open.length,0);assert.equal(x.B().skipped,1);
  assert.match(deskPage,/f\.skipped/);
});
test('C20. one empty answer about a new pool is not the end of it',async()=>{
  const w=await world().start(),p=w.pool(1);p.gone=true;w.says(W[0],p,1);await w.tick(1000);p.gone=false;await w.tick(4000);assert.equal(w.B().open.length,1);
  const x=await world().start(),q=x.pool(1);q.gone=true;x.says(W[0],q,1);await x.go(50000);assert.equal(x.B().skipped,1);
});
const many=(n,o={})=>{const w=world();w.wallets=Array.from({length:n},(_,i)=>key(30+i));const s={};w.state=s;w.bot=createCallers({state:s,wallets:w.wallets,rpc:async()=>({value:[]}),socket:o.socket??w.make,now:()=>w.now,on:()=>w.on,random:()=>.5});w.view=()=>callersView(s,true,w.bot);return w;};
test('C21. the public server cuts a connection that worked every few minutes: it is back within seconds, every time; one that never works waits longer and longer',async()=>{
  const w=many(10);await w.tick();let watched=0,n=0;
  for(let s=0;s<3600;s+=5){const k=w.socks.at(-1);if(k.readyState===0)k.open();await w.tick(5000);watched+=w.bot.watching();n++;if(s%100===95)w.socks.at(-1).close();}
  assert.ok(watched/n>7.5,'on average '+(watched/n).toFixed(1)+' of 10');assert.ok(w.view().covered>70&&w.view().covered<=100);
  const x=many(10);await x.tick();for(let s=0;s<3600;s+=10){x.socks.at(-1).close();await x.tick(10000);}assert.ok(x.socks.length<15,x.socks.length+' tries');
});
test('C22. a refused wallet is asked for again; starting all 133 never asks for more than 55 things in 10 seconds; a loud one comes back after its day',async()=>{
  let no=6;const w=many(23);const make=w.make;w.bot=createCallers({state:w.state,wallets:w.wallets,rpc:async()=>({value:[]}),socket:()=>{const k=make(),send=k.send.bind(k);k.send=s=>{const d=JSON.parse(s);if(d.method==='logsSubscribe'&&no>0){no--;k.sent.push(d);k.say({id:d.id,error:{message:'slow down'}});}else send(s);};return k;},now:()=>w.now,on:()=>w.on,random:()=>.5});
  for(let s=0;s<60;s++){await w.tick(1000);w.socks.forEach(k=>k.readyState===0&&k.open());}assert.equal(w.bot.watching(),23);
  // All 133 at once, the hard case: the public server takes 100 questions in 10 seconds from one address, and the bot needs most of those itself.
  const all=many(133),sent=[];for(let s=0;s<90;s++){await all.tick(1000);all.socks.forEach(k=>k.readyState===0&&k.open());sent.push(all.socks.reduce((a,k)=>a+1+k.sent.length,0));}
  const most=Math.max(...sent.map((n,i)=>n-(sent[i-10]??0)));assert.equal(all.bot.watching(),133);assert.ok(most<=55,most+' in 10 seconds');
  const k=w.socks.find(k=>k.subs.has(key(30)));for(let i=0;i<301;i++)k.say({method:'logsNotification',params:{subscription:k.subs.get(key(30)),result:{value:{signature:'l'+i,err:null,logs:[]}}}});
  for(let s=0;s<60;s++){await w.tick(1000);w.socks.forEach(k=>k.readyState===0&&k.open());}assert.equal(w.bot.watching(),22);assert.equal(w.bot.aside(),1);
  for(let s=0;s<25*60;s++){await w.tick(MIN);w.socks.forEach(k=>k.readyState===0&&k.open());}for(let s=0;s<120;s++){await w.tick(1000);w.socks.forEach(k=>k.readyState===0&&k.open());}assert.equal(w.bot.watching(),23);
});
test('C23. a strange message from the server, or a broken saved state, never stops the bot',async()=>{
  const w=await world().start(),s=w.socks[0];for(const d of [null,5,[],{params:null},{method:'logsNotification',params:{subscription:s.subs.get(W[0]),result:{value:{logs:{}}}}},{method:'logsNotification',params:{subscription:s.subs.get(W[0]),result:{value:{logs:[5,null]}}}}])s.say(d);
  const p=w.pool(1);w.says(W[0],p,1);await w.tick(1000);assert.equal(w.B().open.length,1);
  for(const broken of [{},{open:null,bets:'x',seen:5},'x',[]]){const x=await world({state:{callers:broken}}).start();x.says(W[0],x.pool(1),1);await x.tick(1000);assert.equal(x.B().open.length,1);assert.ok(callersView(x.state,true));}
});
test('C24. the worker ends at once when it is told to, also with the callers\' connections open',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'gd-callers-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const fake='globalThis.fetch=async()=>{throw Error("no network in this test")};globalThis.WebSocket=class{constructor(){this.readyState=0;this.hold=setInterval(()=>{},1000);setTimeout(()=>{this.readyState=1;console.log("SOCKET OPEN");this.onopen?.({});},5);}send(){}addEventListener(){}close(){clearInterval(this.hold);this.readyState=3;}}';
  const child=spawn(process.execPath,['--import','data:text/javascript,'+encodeURIComponent(fake),'runner.mjs','--desk'],{cwd:join(import.meta.dirname,'..'),env:{PATH:process.env.PATH,GHOST_HOSTED:'on',GHOST_AUTOSTART:'on',GHOST_AI:'off',GHOST_FEED:'off',GHOST_RECORD:'off',GHOST_LOCK_FILE:join(dir,'l.lock'),GHOST_DATA_DIR:dir,PORT:'0',SCAN_MS:'2000',GHOST_ADMIN_KEY:'test-admin-key-0123456789abcdef'}});
  t.after(()=>child.kill('SIGKILL'));let out='';for(const s of [child.stdout,child.stderr])s.on('data',d=>{out+=d;});
  for(const end=Date.now()+9000;!/SOCKET OPEN/.test(out)&&Date.now()<end;)await new Promise(r=>setTimeout(r,50));assert.match(out,/SOCKET OPEN/);
  const ended=new Promise(r=>child.on('exit',()=>r('ended')));child.kill('SIGTERM');assert.equal(await Promise.race([ended,new Promise(r=>setTimeout(()=>r('still running'),5000))]),'ended');
});
test('C25. an empty answer at the buy of a copy is forgotten at its sale: one more there is not a loss of everything',async()=>{
  const w=await world().start(),p=w.pool(1);w.says(W[0],p,2);await w.tick(1000);await w.go(MIN-20000);p.gone=true;while(!w.B().side.some(s=>s.gone===2))await w.tick(10000);p.gone=false;await w.tick(10000);
  const c=w.B().side.find(s=>s.kind==='late');assert.ok(c.coins);p.gone=true;while(w.now<c.bought+15*MIN+5000)await w.tick(5000);p.gone=false;await w.go(60000);assert.ok(w.B().bets[0].late>-.04,'got '+w.B().bets[0].late);
});
test('C26. after a fall the sale is what it would be had our buy really been there, when the others sold their coins',()=>{
  for(const S of [85e9,200e9])for(const fall of [.9,.7,.5,.3]){
    const C=200e12,k=S*C,ours=1e9,c=C*ours/(S+ours),now=C/Math.sqrt(fall),p={coins:now,sol:k/now,hidden:0,fee:0}; // without us
    const held=C-c+(now-C),real=k/held-k/(held+c);near(solFor(c,p,ours),real,1e-9);
  }
});
test('C27. the card says how many of the bets the percentages are about',()=>assert.match(deskPage,/f\.judged!==f\.n/));
test('C28. the worker also ends when the server never answers the close of a connection',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'gd-callers-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const fake='globalThis.fetch=async()=>{throw Error("no network in this test")};globalThis.WebSocket=class{constructor(){this.readyState=0;this.hold=setInterval(()=>{},1000);setTimeout(()=>{this.readyState=1;console.log("SOCKET OPEN");this.onopen?.({});},5);}send(){}addEventListener(){}close(){this.readyState=2;}}';
  const child=spawn(process.execPath,['--import','data:text/javascript,'+encodeURIComponent(fake),'runner.mjs','--desk'],{cwd:join(import.meta.dirname,'..'),env:{PATH:process.env.PATH,GHOST_HOSTED:'on',GHOST_AUTOSTART:'on',GHOST_AI:'off',GHOST_FEED:'off',GHOST_RECORD:'off',GHOST_LOCK_FILE:join(dir,'l.lock'),GHOST_DATA_DIR:dir,PORT:'0',SCAN_MS:'2000',GHOST_ADMIN_KEY:'test-admin-key-0123456789abcdef'}});
  t.after(()=>child.kill('SIGKILL'));let out='';for(const s of [child.stdout,child.stderr])s.on('data',d=>{out+=d;});
  for(const end=Date.now()+9000;!/SOCKET OPEN/.test(out)&&Date.now()<end;)await new Promise(r=>setTimeout(r,50));assert.match(out,/SOCKET OPEN/);
  const ended=new Promise(r=>child.on('exit',()=>r('ended')));child.kill('SIGTERM');assert.equal(await Promise.race([ended,new Promise(r=>setTimeout(()=>r('still running'),9000))]),'ended');
});
