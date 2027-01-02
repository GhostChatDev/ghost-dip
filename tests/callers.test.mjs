// The "Follow the callers" practice (callers.mjs, JOURNAL.md test 67) and its math in Rust (ghostmath.wasm): it watches callers' own wallets on the chain,
// buys what the first of them buys and sells 15 minutes later. Practice money only; nothing is signed or sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {readSwap,poolHidden,coinsFor,solFor,judge,sourceSum} from '../ghostmath.mjs';
import {CALLERS,CROWD,createCallers,callersView} from '../callers.mjs';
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
function world({state={},at=Date.UTC(2027,0,2),more=null}={}){
  const w={state,more,now:at,pools:new Map(),socks:[],asked:0,down:false,on:true,draw:0,txs:new Map(),deaf:false,asks:[]};
  w.pool=(n,o={})=>{const p={id:key(100+n),mint:key(150+n),a:key(200+n),b:key(225+n),coins:200e12,sol:200e9,hidden:0,quote:SOL,...o};w.pools.set(p.id,p);return p;};
  const account=p=>{const b=Buffer.alloc(301);b58decode(p.mint).copy(b,43);b58decode(p.quote).copy(b,75);b58decode(p.a).copy(b,139);b58decode(p.b).copy(b,171);b.writeBigInt64LE(BigInt(Math.round(p.hidden)),245);b.writeBigInt64LE(p.hidden<0?-1n:0n,253);return b;};
  const token=n=>{const b=Buffer.alloc(165);b.writeBigUInt64LE(BigInt(Math.round(n)),64);return b;};
  const slotAt=ms=>Math.floor(ms/400),funds=(id,at=w.now)=>1e12-(w.txs.get(id)??[]).filter(x=>x.made<=at).reduce((n,x)=>n+x.cost,0),around=x=>{const l=w.txs.get(x.who),i=l.indexOf(x),post=1e12-l.slice(i).reduce((n,y)=>n+y.cost,0);return [post+x.cost,post];};w.looks=[];w.lag=0;
  const rpc=async(m,[ids,o])=>{w.asked++;if(w.down)throw Error('down');
    if(m==='getSignaturesForAddress'){w.asks.push([w.now,ids]);const l=(w.txs.get(ids)??[]).filter(x=>x.shown<=w.now),i=o.before?l.findIndex(x=>x.signature===o.before)+1:0;return l.slice(i).slice(0,o.limit).map(({signature,blockTime,err,slot})=>({signature,blockTime,err,slot}));}
    if(m==='getTransaction'){const x=[...w.txs.values()].flat().find(x=>x.signature===ids);return x&&w.now>=(x.told??0)?{slot:x.slot,blockTime:x.real,transaction:{message:{accountKeys:[x.who]}},meta:{err:x.err,logMessages:x.logs,preBalances:[around(x)[0]],postBalances:[around(x)[1]],preTokenBalances:[],postTokenBalances:x.gets?[{owner:x.who,mint:x.gets,uiTokenAmount:{uiAmount:5}}]:[]}}:null;}
    if(m==='getSlot')return slotAt(w.now);
    assert.equal(m,'getMultipleAccounts');assert.ok(ids.length<=100);if(o.dataSlice){w.looks.push(...ids);return {context:{slot:slotAt(w.now-w.lag)},value:ids.map(id=>({lamports:funds(id,w.now-w.lag),data:['','base64'],owner:'x'}))};}return {context:{slot:w.behind?slotAt(w.now-(w.behindBy??20000)):slotAt(w.now)+1},value:ids.map(id=>{for(const q of w.pools.values()){const p=w.behind?{...q,...w.behind}:q;if(p.gone)continue;const b=p.id===id?account(p):p.a===id?token(p.coins):p.b===id?token(p.sol):p.mint===id?Buffer.alloc(82,p.digits??6):null;if(b)return {data:[b.toString('base64'),'base64'],owner:p.id===id?SWAP:'x'};}return null;})};};
  class Sock{constructor(){w.socks.push(this);this.sent=[];this.subs=new Map();this.readyState=0;}
    open(){this.readyState=1;this.onopen?.();}send(s){const d=JSON.parse(s);this.sent.push(d);if(d.method==='accountSubscribe'){const id=this.sent.length*7;this.subs.set(d.params[0],id);this.say({id:d.id,result:id});}else this.say({id:d.id,error:{message:'?'}});}
    say(d){this.onmessage?.({data:JSON.stringify(d)});}close(){if(this.readyState===3)return;this.readyState=3;this.onclose?.({});}}
  w.make=()=>new Sock();w.ask=(m,p)=>w.wrap?w.wrap(rpc)(m,p):rpc(m,p);
  w.bot=createCallers({state,wallets:w.wallets??W,...(w.more?{more:w.more,crowd:CROWD}:{}),rpc:(m,p)=>w.wrap?w.wrap(rpc)(m,p):rpc(m,p),socket:w.make,now:()=>w.now,on:()=>w.on,save:()=>{w.saved=true;},random:()=>w.draw,...(w.wait?{wait:w.wait}:{})});
  // a caller buys `sol` in this pool: the trade as the chain prints it, by PumpSwap itself unless `by` says otherwise
  let n=0;w.says=(who,p,sol=1,{buy=true,by=SWAP,sig='s'+ ++n,fee=.012,err=null,lag=0,late=0,timeless=false,gets=null}={})=>{
    const b=Buffer.alloc(buy?497:449),u=(o,v)=>b.writeBigUInt64LE(BigInt(Math.round(v)),o);Buffer.from(buy?'67f4521f2cf57777':'3e2f370aa503dc2a','hex').copy(b);const at=p.sol+p.hidden,x=sol*1e9,net=buy?x/(1+fee):x,coins=p.coins*net/(at+(buy?net:-net));
    u(16,coins);u(48,p.coins);u(56,p.sol);u(64,x);u(112,buy?net:x*(1-fee));b58decode(p.id).copy(b,120);b58decode(who).copy(b,152);b.writeBigInt64LE(BigInt(Math.round(p.hidden)),b.length-57);b.writeBigInt64LE(p.hidden<0?-1n:0n,b.length-49);
    const l=w.txs.get(who)??[];if(l.some(x=>x.signature===sig))return;w.txs.set(who,[{signature:sig,blockTime:timeless?null:Math.floor(w.now/1000),real:timeless==='both'?null:Math.floor(w.now/1000),err,cost:gets?2e9:5000,shown:w.now+lag,told:w.now+late,who,gets,made:w.now,slot:slotAt(w.now)+1,logs:['Program '+by+' invoke [1]','Program data: '+b.toString('base64'),'Program '+by+' success']},...l]);
    if(!w.deaf)for(const s of w.socks)if(s.readyState===1&&s.subs.has(who))s.say({method:'accountNotification',params:{subscription:s.subs.get(who),result:{context:{slot:slotAt(w.now)+1},value:{lamports:funds(who)}}}});};
  // somebody else's transaction that only names this wallet: it is on the wallet's list, and moves nothing of his
  w.names=(who,o={})=>{const l=w.txs.get(who)??[];w.txs.set(who,[{signature:'n'+ ++n,blockTime:Math.floor(w.now/1000),real:Math.floor(w.now/1000),err:null,cost:0,made:w.now,slot:slotAt(w.now)+1,shown:w.now,told:w.now,who,logs:[],...o},...l]);};
  w.tick=async(ms=0)=>{w.now+=ms;await w.bot.tick();};
  w.sec=async n=>{for(let i=0;i<n;i++)await w.tick(1000);};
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
  await w.sec(20);assert.equal(w.B().open.length,0);
  w.says(W[0],ok,2,{sig:'x'});w.says(W[0],ok,2,{sig:'x'});w.says(W[1],ok,2);await w.sec(5);assert.equal(w.B().open.length,1,'once, for the first');await w.go(16*MIN);w.says(W[2],ok,2);await w.tick(1000);assert.equal(w.B().open.length,0,'not again within a day');
  w.now+=24*60*MIN;w.says(W[2],ok,2);await w.tick(1000);assert.equal(w.B().open.length,1);
});
test('C8. nine at a time; a sign that could not be priced within 30 seconds is let go',async()=>{
  const w=await world().start();for(let i=1;i<=11;i++)w.says(W[i%3],w.pool(i),1);await w.sec(20);assert.equal(w.B().open.length,9);assert.equal(w.B().skipped,2);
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
  const w=await world().start();for(let i=1;i<=10;i++)w.says(W[0],w.pool(i),1);await w.sec(20);assert.equal(w.B().open.length,9);await w.go(16*MIN);w.says(W[1],w.pools.get(key(110)),1);await w.tick(1000);assert.equal(w.B().open.length,0);
  const x=await world().start();x.down=true;x.says(W[0],x.pool(1),1);await x.go(40000);x.down=false;x.says(W[1],x.pools.get(key(101)),1);await x.tick(1000);await x.tick(4000);assert.equal(x.B().open.length,0);assert.equal(x.B().skipped,1);
  assert.match(deskPage,/f\.skipped/);
});
test('C20. one empty answer about a new pool is not the end of it',async()=>{
  const w=await world().start(),p=w.pool(1);p.gone=true;w.says(W[0],p,1);await w.tick(1000);p.gone=false;await w.tick(4000);assert.equal(w.B().open.length,1);
  const x=await world().start(),q=x.pool(1);q.gone=true;x.says(W[0],q,1);await x.go(50000);assert.equal(x.B().skipped,1);
});
const many=(n,o={})=>{const w=world();w.wallets=Array.from({length:n},(_,i)=>key(30+i));const s={};w.state=s;w.calls=[];w.bot=createCallers({state:s,wallets:w.wallets,rpc:async(m,[ids])=>{w.calls.push(w.now);return m==='getSignaturesForAddress'?[]:{context:{slot:1},value:ids.map(()=>({lamports:1}))};},socket:o.socket??w.make,now:()=>w.now,on:()=>w.on,random:()=>.5});w.view=()=>callersView(s,true,w.bot);return w;};
test('C21. the public server cuts a connection that worked every few minutes: it is back within seconds, every time; one that never works waits longer and longer',async()=>{
  const w=many(10);await w.tick();let watched=0,n=0;
  for(let s=0;s<3600;s+=5){const k=w.socks.at(-1);if(k.readyState===0)k.open();await w.tick(5000);watched+=w.bot.watching();n++;if(s%100===95)w.socks.at(-1).close();}
  assert.ok(watched/n>7.5,'on average '+(watched/n).toFixed(1)+' of 10');
  const x=many(10);await x.tick();for(let s=0;s<3600;s+=10){x.socks.at(-1).close();await x.tick(10000);}assert.ok(x.socks.length<15,x.socks.length+' tries');
});
test('C22. a refused wallet is asked for again; starting all 133 never asks for more than 55 things in 10 seconds; a loud one comes back after its day',async()=>{
  let no=6;const w=many(23);const make=w.make;w.bot=createCallers({state:w.state,wallets:w.wallets,rpc:async(m,[ids])=>m==='getSignaturesForAddress'?[]:{context:{slot:1},value:ids.map(()=>({lamports:1}))},socket:()=>{const k=make(),send=k.send.bind(k);k.send=s=>{const d=JSON.parse(s);if(d.method==='accountSubscribe'&&no>0){no--;k.sent.push(d);k.say({id:d.id,error:{message:'slow down'}});}else send(s);};return k;},now:()=>w.now,on:()=>w.on,random:()=>.5});
  for(let s=0;s<60;s++){await w.tick(1000);w.socks.forEach(k=>k.readyState===0&&k.open());}assert.equal(w.bot.watching(),23);
  // All 133 at once, the hard case: the public server takes 100 questions in 10 seconds from one address, and the bot needs most of those itself.
  const all=many(133),sent=[];for(let s=0;s<90;s++){await all.tick(1000);all.socks.forEach(k=>k.readyState===0&&k.open());sent.push(all.socks.reduce((a,k)=>a+1+k.sent.length,0));}
  const most=Math.max(...sent.map((n,i)=>n-(sent[i-10]??0)));assert.equal(all.bot.watching(),133);assert.ok(most<=55,most+' in 10 seconds');
  const asked=[];for(let t=all.now-90000;t<all.now;t+=1000)asked.push(all.calls.filter(x=>x>=t&&x<t+10000).length);assert.ok(Math.max(...asked)<=30,'questions: '+Math.max(...asked));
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
  const w=await world().start(),p=w.pool(1);w.says(W[0],p,2);await w.tick(1000);await w.go(MIN-20000);p.gone=true;for(let n=0;n<9&&!w.B().side.some(s=>s.gone===2);n++)await w.tick(10000);p.gone=false;await w.tick(10000);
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
test('C29. a connection that is open and says nothing: the regular look at every wallet finds the trade, and the card tells how many were seen in time',async()=>{
  const w=await world().start();w.deaf=true;w.says(W[1],w.pool(1),2);await w.sec(8);assert.equal(w.B().open.length,1,'found without the connection, within 8 seconds');
  assert.deepEqual([w.B().heard.n,w.B().heard.late],[1,0]);
  const x=world();x.lag=70000;await x.start();await x.go(2*MIN);x.deaf=true;x.says(W[2],x.pool(2),2);await x.sec(100);assert.equal(x.B().open.length,0,'over a minute old: too late to follow');assert.equal(x.B().skipped,1);
  assert.deepEqual([x.B().heard.n,x.B().heard.late],[1,1]);assert.equal(callersView({callers:{...x.B(),heard:{n:200,late:10}}},true).covered,95);assert.equal(callersView(x.state,true).covered,null,'one trade says nothing yet');
  const old=world();old.says(W[0],old.pool(1),2);old.now+=30*MIN;await old.start();await old.sec(30);assert.equal(old.B()?.skipped??0,0,'from before it was started');assert.equal(old.B()?.heard,undefined);
});
test('C30. the server says that a wallet changed before it can tell what it did: asked again within seconds; a transaction is read once',async()=>{
  const w=await world().start();w.says(W[0],w.pool(1),2,{lag:3000});for(let s=0;s<8;s++)await w.tick(1000);assert.equal(w.B().open.length,1);
  const n=w.asked;w.says(W[0],w.pools.get(key(101)),2,{buy:false});await w.tick(1000);await w.go(60000);assert.equal(w.B().heard.n,2);assert.ok(w.asked-n<60);
});
test('C31. a stop forgets what was under way; after the next start nothing from in between is followed or counted',async()=>{
  const w=await world().start();w.on=false;await w.tick(1000);w.says(W[0],w.pool(1),2);await w.tick(10000);w.now+=MIN;w.on=true;await w.tick();w.socks.forEach(s=>s.readyState===0&&s.open());await w.go(60000);assert.equal(w.B().open.length,0);assert.equal(w.B().skipped,0);
  w.says(W[0],w.pool(2),2);await w.tick(1000);assert.equal(w.B().open.length,1);
});
test('C32. two buyers of one coin: the one who bought first is the sign, in whatever order they are read',async()=>{
  const w=await world().start(),p=w.pool(1);w.deaf=true;await w.sec(3);w.says(W[1],p,2);w.now+=900;w.says(W[0],p,2);await w.sec(20);assert.equal(w.B().open[0].who,W[1]);
});
test('C33. the card shows the practice wallet and opens a coin on pump.fun, where its calls are',()=>{
  assert.match(deskPage,/https:\/\/pump\.fun\/coin\//);assert.match(deskPage,/[Pp]ractice wallet/);const v=callersView({callers:{since:1,n:1,net:-.5,open:[{mint:'A',who:'w',at:1,r:.1},{mint:'B',who:'w',at:1,r:null}]}},true);assert.equal(v.wallet,9.5);assert.equal(v.inCoins,2);
});
test('C36. an answer that hangs is asked for a second time beside it, once, and the first to come is taken',async()=>{
  const w=world();let hung=new Set(),n=0;const settle=async()=>{for(let k=0;k<60;k++)await new Promise(r=>setImmediate(r));};
  w.wrap=f=>(m,p)=>{const k=m+String(p[0]);n++;if(w.stuck&&!hung.has(k)){hung.add(k);return new Promise(()=>{});}return f(m,p);}; // the first time each question hangs for good
  const waits=[];w.bot=createCallers({state:w.state,wallets:W,rpc:(m,p)=>w.ask(m,p),socket:w.make,now:()=>w.now,on:()=>true,random:()=>0,wait:ms=>{waits.push(ms);return Promise.resolve();}});
  await w.bot.tick();w.socks.forEach(k=>k.open());for(let i=0;i<5;i++){w.now+=5000;void w.bot.tick();await settle();}
  w.stuck=true;w.says(W[0],w.pool(1),2);for(let i=0;i<3;i++){w.now+=1000;void w.bot.tick();await settle();}assert.equal(w.B().open.length,1);assert.ok(waits.every(x=>x===1500));
  const b=world(),never=[];b.bot=createCallers({state:b.state,wallets:[W[0]],rpc:(m,p)=>{never.push(p[0]);return new Promise(()=>{});},socket:b.make,now:()=>b.now,on:()=>true,random:()=>0,wait:()=>Promise.resolve()});
  for(let i=0;i<20;i++){b.now+=1000;void b.bot.tick();await settle();}assert.equal(never.length,2,'twice, never more at once');
});
test('C35. quiet hours ask little: under 1 question a second for 133 wallets, every wallet is still looked at every 4 seconds, and a wallet that changed goes before all others',async()=>{
  const w=world();w.wallets=Array.from({length:133},(_,i)=>key(30+i));const s={},asks=[],looks=[];let questions=0;w.bot=createCallers({state:s,wallets:w.wallets,rpc:async(m,[id])=>{if(m==='getSignaturesForAddress'){asks.push([w.now,id]);return [];}looks.push(...id.map(x=>[w.now,x]));questions++;return {context:{slot:1},value:id.map(()=>({lamports:1}))};},socket:w.make,now:()=>w.now,on:()=>true,random:()=>0});
  for(let i=0;i<180;i++){await w.tick(1000);w.socks.forEach(k=>k.readyState===0&&k.open());}asks.length=0;looks.length=0;questions=0;const from=w.now;for(let i=0;i<360;i++)await w.tick(1000);
  assert.ok(asks.length+questions<360,asks.length+questions+' in 6 minutes');assert.ok(looks.every(x=>x[0]>from));for(const k of w.wallets){const l=looks.filter(x=>x[1]===k).map(x=>x[0]);assert.ok(l.length>100&&Math.max(...l.slice(1).map((x,i)=>x-l[i]))<=4000,'each wallet every 4 seconds at least');}
  asks.length=0;const k=w.socks.find(k=>k.subs.has(key(77)));for(const g of w.socks)if(g!==k)g.close();k.say({method:'accountNotification',params:{subscription:k.subs.get(key(77)),result:{value:{}}}});await w.tick(1000);assert.equal(asks[0][1],key(77));
  // a connection that worked is back at once, and its wallets are asked what happened in between
  for(let i=0;i<30;i++){await w.tick(1000);w.socks.forEach(k=>k.readyState===0&&k.open());}assert.ok(w.bot.watching()>=100,w.bot.watching()+' after 30 seconds');
});
test('C34. one answer that does not come holds nothing up: the others are still asked, bought and sold; a refusal rests it, a slow answer does not',async()=>{
  const base=world();let hang=null,refuse=false,n=0;const go=async ms=>{for(let t=0;t<ms;t+=1000){base.now+=1000;void base.bot.tick();for(let k=0;k<30;k++)await new Promise(r=>setImmediate(r));}};
  base.wrap=f=>async(m,p)=>{n++;if(refuse)throw Object.assign(Error('no answer'),{status:429});if(p[0]===hang)return new Promise(()=>{});return f(m,p);};
  await base.bot.tick();base.socks.forEach(k=>k.open());await go(20000);
  hang=W[2];base.says(W[2],base.pool(3),1);await go(2000);const p=base.pool(1);base.says(W[0],p,2);await go(3000);assert.equal(base.B().open.length,1);await go(15*MIN);assert.equal(base.B().n,1);
  hang=null;n=0;refuse=true;base.says(W[0],base.pool(4),1);await go(10000);assert.ok(n<=8,'refused, yet it asked '+n+' times');refuse=false;await go(5000);assert.equal(base.B().open.length,1,'and then goes on');
});
// Time that runs while answers are under way: each answer takes `delay` ms, as with the real server.
function slow(w,delay){
  const due=[],settle=async()=>{for(let k=0;k<40;k++)await new Promise(r=>setImmediate(r));};
  w.wrap=f=>async(m,p)=>{const x=await f(m,p),d=typeof delay==='function'?delay(m):delay;if(d)await new Promise(r=>due.push([w.now+d,r]));return x;};
  const wait=ms=>new Promise(r=>due.push([w.now+ms,r]));w.bot=createCallers({state:w.state,wallets:w.wallets??W,rpc:(m,p)=>w.ask(m,p),socket:w.make,now:()=>w.now,on:()=>w.on,random:()=>0,wait});
  w.run=async(ms,step=500)=>{for(let t=0;t<ms;t+=step){w.now+=step;for(const x of due.filter(x=>x[0]<=w.now)){due.splice(due.indexOf(x),1);x[1]();}await settle();if((t/step)%2===0)void w.bot.tick();w.socks.forEach(k=>k.readyState===0&&k.open());await settle();}return w;};return w;
}
test('C37. a caller sells one coin and buys the next within seconds, while the answer about the first is still under way: the second is not forgotten',async()=>{
  // with all 133 wallets: the regular round alone would come too late
  const full=()=>{const w=world();w.wallets=[...W,...Array.from({length:130},(_,i)=>key(30+i%90)+'x'.repeat(1+Math.floor(i/90)))];return w;};
  for(const gap of [500,1000,1500,2500,4000]){const w=await slow(full(),1500).run(100000,1000);w.says(W[0],w.pool(1),2,{buy:false});await w.run(gap);w.says(W[0],w.pool(2),2);await w.run(20000);assert.equal(w.B().open.length,1,gap+' ms later');}
  const w=await slow(full(),300).run(100000,1000);w.says(W[0],w.pool(1),2,{buy:false});await w.run(500);w.says(W[0],w.pool(2),2,{lag:3000});await w.run(20000);assert.equal(w.B().open.length,1,'the list was a moment behind');
});
test('C38. a server that is behind: with the details 12 seconds late, or the list 8, the buy is still followed; given up for good, it is counted',async()=>{
  const a=await slow(world(),300).run(20000);a.says(W[0],a.pool(1),2,{late:12000});await a.run(25000);assert.equal(a.B().open.length,1);
  const b=await slow(world(),300).run(20000);b.says(W[0],b.pool(1),2,{lag:8000});await b.run(25000);assert.equal(b.B().open.length,1);
  const c=await world().start();c.says(W[0],c.pool(1),2,{late:1e12});await c.go(3*3600000);assert.deepEqual(c.B().heard,{n:1,late:1});
});
test('C39. away for 12 minutes: what happened then is counted as missed, and the next buyer of such a coin is not taken for the first',async()=>{
  const w=await world().start(),p=w.pool(1);w.down=true;w.says(W[0],p,2);await w.go(12*MIN);w.down=false;await w.go(2*MIN);assert.equal(w.B().skipped,1);assert.deepEqual(w.B().heard,{n:1,late:1});
  w.says(W[1],p,2);await w.go(20000);assert.equal(w.B().open.length,0);
});
test('C40. the list does not say when a trade was: the trade itself does; if that does not either, it is not followed',async()=>{
  const x=world();x.lag=70000;await x.start();await x.go(3*MIN);x.deaf=true;x.says(W[0],x.pool(1),2,{timeless:true});await x.sec(100);assert.equal(x.B().open.length,0);assert.equal(x.B().skipped,1);
  const w=await world().start();w.says(W[0],w.pool(2),2,{timeless:true});await w.sec(12);assert.equal(w.B().open.length,1);w.says(W[1],w.pool(3),2,{timeless:'both'});await w.sec(10);assert.equal(w.B().open.length,1);assert.equal(w.B().heard.late,1);
});
test('C41. a wallet of a machine is found out without the live connection too, and leaves the time to the others',async()=>{
  const w=await world().start();w.deaf=true;for(let m=0;m<14;m++){for(let k=0;k<3;k++){for(let i=0;i<5;i++)w.says(W[2],w.pool(5),.01);await w.go(20000);}}
  assert.equal(w.bot.aside(),1);const n=w.asks.filter(x=>x[1]===W[2]).length;w.deaf=false;w.says(W[0],w.pool(1),2);await w.go(20000);assert.equal(w.B().open.length,1);await w.go(MIN);assert.equal(w.asks.filter(x=>x[1]===W[2]).length,n);
});
test('C42. an hour without the server: it asks little, and within 2 minutes of its return all wallets are connected again',async()=>{
  const w=many(133);let down=false,n=0;w.bot=createCallers({state:w.state,wallets:w.wallets,rpc:async(m,[ids])=>{n++;if(down)throw Error('no answer');return m==='getSignaturesForAddress'?[]:{context:{slot:1},value:ids.map(()=>({lamports:1}))};},socket:w.make,now:()=>w.now,on:()=>true,random:()=>.5});
  const run=async s=>{for(let i=0;i<s;i++){await w.tick(1000);w.socks.forEach(k=>{if(k.readyState===0)down?k.close():k.open();});}};
  await run(90);assert.equal(w.bot.watching(),133);down=true;w.socks.forEach(k=>k.close());n=0;await run(3600);assert.ok(n<900,n+' questions in the hour');down=false;await run(120);assert.equal(w.bot.watching(),133);
});
test('C43. the card says only what can be: a used-up practice wallet, and a hit-rate of all transactions, also of those never read',()=>{
  const body=deskPage.slice(deskPage.indexOf('function drawTail(f){')),code=body.slice(0,body.indexOf('\n}\n')+2),page=f=>{const E={};const mk=()=>({textContent:'',append(){},replaceChildren(){}});
    new Function('$','el','short','when','count2','f',code+';drawTail(f);')(id=>E[id]??=mk(),mk,x=>x,x=>'then',(n,w)=>n+' '+w+(n===1?'':'s'),f);return E.tailsay.textContent;};
  const say=(net,open=0)=>page(callersView({callers:{since:1,n:20,net,open:Array.from({length:open},()=>({mint:'A',who:'w',at:1,r:0})),heard:{n:100,late:10}}},true,{watching:()=>133,of:133,aside:()=>0,now:Date.now}));
  assert.match(say(0),/Practice wallet: 10\.00 SOL\. /);assert.match(say(-.5,3),/Practice wallet: 9\.50 SOL \(3 of it in coins now\)/);for(const t of [say(-9.4,9),say(-12)]){assert.doesNotMatch(t,/wallet: -|of it in coins/);assert.match(t,/used up/);}
  assert.match(say(0),/90% of their transactions within 30 seconds/);
});
test('C44. a connection that died without a word is noticed and replaced within half a minute; one that only has nothing to tell stays',async()=>{
  const w=await world().start(),s=w.socks[0];for(let i=0;i<120;i++)await w.tick(1000);assert.equal(w.socks.length,1,'quiet, but alive');
  const pings=s.sent.filter(x=>x.method!=='accountSubscribe').length;assert.ok(pings<=14,pings+' questions whether it lives, in over 2 minutes');
  s.say=()=>{};let n=0;while(w.socks.length<2&&n<100){await w.tick(1000);n++;}assert.ok(n<=27,'noticed after '+n+' seconds');
});
const M=[key(11),key(12)];
test('C45. Pile-in: the second caller within 30 minutes sets it off, whoever the first was; the first practice still follows only its own 133',async()=>{
  const w=await world({more:M}).start(),p=w.pool(1),P=()=>w.state.crowd;w.says(M[0],p,2);await w.tick(1000);assert.equal(w.B().open.length,0,'not one of the 133');assert.equal(P().open.length,0,'one alone');
  await w.go(20*MIN);w.says(W[0],p,2);await w.tick(1000);assert.equal(w.B().open.length,1);assert.equal(P().open.length,1);assert.equal(P().open[0].who,W[0]);
  await w.go(16*MIN);assert.equal(P().n,1);assert.equal(P().bets.length,1);assert.equal(w.B().n,1);w.says(M[1],p,2);await w.tick(1000);assert.equal(P().open.length,0,'once a day');
  const q=w.pool(2);w.says(M[0],q,2);await w.go(31*MIN);w.says(M[1],q,2);await w.tick(1000);assert.equal(P().open.length,0,'31 minutes apart');w.says(W[1],q,2);await w.tick(1000);assert.equal(P().open.length,1,'now two within 30');
});
test('C46. no pile-in: the same caller twice, a tiny buy, a sale, a coin of the wrong size, a second buy found too late',async()=>{
  const w=await world({more:M}).start(),P=()=>w.state.crowd,a=w.pool(1),b=w.pool(2),c=w.pool(3),d=w.pool(4,{sol:40e9});
  w.says(M[0],a,2);await w.tick(1000);w.says(M[0],a,2);w.says(M[0],b,2);await w.tick(1000);w.says(M[1],b,.05);w.says(M[0],c,2);await w.tick(1000);w.says(M[1],c,2,{buy:false});w.says(M[0],d,2);w.says(M[1],d,2);await w.sec(15);assert.equal(P().open.length,0);
  const x=world({more:M});x.lag=50000;await x.start();await x.go(2*MIN);const q=x.pool(5);x.says(M[0],q,2);await x.sec(5);x.deaf=true;x.says(M[1],q,2);await x.sec(70);assert.equal(x.state.crowd.open.length,0);assert.equal(x.state.crowd.skipped,1);
});
test('C47. Pile-in has its own wallet and its own test of 200 bets by 20 callers; the rest is the same rule',()=>{
  const {need,callers,...rest}=CROWD,{need:n,callers:c,...same}=CALLERS;assert.deepEqual([need,callers,CROWD.people,CROWD.withinMs],[200,20,2,30*MIN]);delete rest.people;delete rest.withinMs;assert.deepEqual(rest,same);assert.equal(n,300);assert.equal(c,30);
  const st={callers:{since:1,n:1,net:5},crowd:{since:1,n:200,net:-1,bets:Array.from({length:200},(_,i)=>({id:'b'+i,who:'w'+i%25,r:.1+(i%3-1)*.01,late:.05,twin:-.1}))}};const v=callersView(st,true,null,CROWD,'crowd');assert.equal(v.verdict,'passing');assert.equal(v.wallet,9);assert.equal(callersView(st,true).wallet,15);assert.equal(callersView({callers:{}},true,null,CROWD,'crowd'),null);
});
test('C48. everything they buy is shown, on every exchange and the launch curve too: how many callers, how much, the most wanted first',async()=>{
  const w=await world({more:M}).start(),A=key(201),B=key(202),other={by:key(9)};
  w.says(W[0],w.pool(1),2,{...other,gets:A});await w.tick(1000);w.says(M[0],w.pool(2),2,{...other,gets:B});await w.tick(1000);w.says(M[1],w.pool(2),2,{...other,gets:B});await w.tick(1000);w.says(M[1],w.pool(2),2,{...other,gets:B});await w.tick(1000);
  const v=callersView(w.state,true,w.bot);assert.deepEqual(v.coins.map(x=>[x.mint,x.callers,x.sol]),[[B,2,6],[A,1,2]]);assert.equal(v.coins[1].at>0,true);assert.equal(w.B().open.length,0,'seen is not followed');
  await w.go(7*3600000);assert.equal(callersView(w.state,true,w.bot).coins.length,0,'6 hours');
});
test('C49. the list of callers, the worker, the page and a visitor know of it',()=>{
  const l=JSON.parse(src('callers.json'));assert.equal(l.more.length,108);assert.equal(new Set([...l.wallets,...l.more]).size,241);assert.ok(l.more.every(a=>/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a)));
  const r=String(src('runner.mjs'));assert.match(r,/more:\w+\.more,crowd:CROWD/);assert.match(r,/crowd:live\|\|botOn\?null:callersView\(state,running,callers,CROWD,'crowd'\)/);
  assert.match(deskPage,/id="pilecard"/);assert.match(deskPage,/drawPile\(s\.crowd\)/);assert.match(deskPage,/id="tailcoins"/);assert.match(deskPage,/'Pile-in'/);
  const seen=watchView({mode:'paper',running:true,callers:{n:1,coins:[{mint:'A',callers:2,sol:1,at:1,x:5}]},crowd:{n:2,secret:1,open:[{mint:'A',who:'abcdefgh'}],done:[]}});assert.equal(seen.crowd.n,2);assert.equal(seen.crowd.secret,undefined);assert.equal(seen.crowd.open[0].who,'abcd');assert.deepEqual(seen.callers.coins,[{mint:'A',callers:2,sol:1,at:1}]);
});
const again=(w,ms=45000)=>{w.socks.forEach(s=>s.close());w.now+=ms;const state=JSON.parse(JSON.stringify(w.state));w.state=state;w.bot=createCallers({state,wallets:W,more:M,crowd:CROWD,rpc:(m,p)=>w.ask(m,p),socket:w.make,now:()=>w.now,on:()=>w.on,random:()=>0});w.B=()=>state.callers;};
test('C50. one refused question costs a second, not five; refused again and again it rests longer',async()=>{
  const w=await world().start();let no=1,n=0;w.wrap=f=>async(m,p)=>{n++;if(no>0){no--;throw Object.assign(Error('no answer'),{status:429});}return f(m,p);};w.says(W[0],w.pool(1),2);await w.sec(4);assert.equal(w.B().open.length,1);
  no=1e9;await w.sec(20);n=0;await w.sec(20);assert.ok(n<=12,n+' questions in 20 seconds of refusals');
});
test('C51. an answer about the pool from before the caller\'s own buy is not a price: it is asked again',async()=>{
  const w=await world().start(),p=w.pool(1),before={sol:p.sol,coins:p.coins};p.sol*=1.08;p.coins/=1.08;w.behind=before;w.says(W[0],p,16);await w.sec(4);assert.equal(w.B().open.length,0,'that price is gone');
  w.behind=null;await w.sec(3);const b=w.B().open[0];near(b.coins,coinsFor(1e9,{coins:p.coins,sol:p.sol,hidden:0,fee:.012}));
});
test('C52. a caller who trades 80 times while the server is away: also his first buy is found, and the next buyer is not taken for the first',async()=>{
  const w=await world().start(),p=w.pool(1);w.down=true;w.says(W[0],p,2);for(let i=0;i<79;i++){w.now+=10000;w.says(W[0],w.pool(2,{sol:60e9}),.01);}await w.tick(1000);w.down=false;
  await w.sec(240);assert.equal(w.B().heard.n,80);assert.equal(w.B().skipped,1);w.says(W[1],p,2);await w.sec(8);assert.equal(w.B().open.length,0);
});
test('C53. Pile-in remembers over a restart who bought in the last 30 minutes',async()=>{
  const w=await world({more:M}).start(),p=w.pool(1);w.says(M[0],p,2);await w.sec(5);await w.go(5*MIN);again(w);await w.sec(5);w.says(M[1],p,2);await w.sec(8);assert.equal(w.state.crowd.open.length,1);assert.equal(w.state.crowd.open[0].who,M[1]);
  await w.go(3*3600000);assert.deepEqual(Object.keys(w.state.crowd.bought),[],'and forgets after that');
});
test('C54. what the callers bought while the server restarted is counted as missed, and the next buyer is not taken for the first; after Stop and Start it is not',async()=>{
  const w=await world({more:M}).start(),p=w.pool(1);await w.sec(10);w.says(W[0],p,2);again(w,60000);await w.sec(20);assert.equal(w.B().skipped,1);assert.ok(w.B().heard.late>=1);w.says(W[1],p,2);await w.sec(8);assert.equal(w.B().open.length,0);
  const x=await world({more:M}).start(),q=x.pool(1);await x.sec(10);x.on=false;await x.tick(1000);x.says(W[0],q,2);x.on=true;again(x,60000);await x.sec(20);assert.equal(x.B().skipped,0);
});
test('C55. a stranger names the caller just before he buys, and the list is behind: the buy is still found; so is the second of two quick trades',async()=>{
  const w=await world().start();w.names(W[0]);w.now+=400;w.says(W[0],w.pool(1),2,{lag:3000});await w.sec(20);assert.equal(w.B().open.length,1);assert.deepEqual(w.B().heard,{n:1,late:0},'the stranger is not one of his');
  const x=await world().start();x.says(W[0],x.pool(1),2,{buy:false});x.now+=500;x.says(W[0],x.pool(2),2,{lag:3000});await x.sec(20);assert.equal(x.B().open.length,1);assert.equal(x.B().heard.n,2);
  const y=await world().start();await y.sec(3);y.deaf=true;y.says(W[0],y.pool(1),2);y.now+=2000;y.deaf=false;y.says(W[0],y.pool(2),2,{buy:false});await y.sec(12);assert.equal(y.B().open.length,1,'the first was not told by the connection');
});
test('C56. a restart in the middle: a balance had moved, but the trade was not read yet',async()=>{
  const w=await world({more:M}).start(),p=w.pool(1);w.says(W[0],p,2,{lag:20000});await w.sec(4);again(w);await w.sec(30);assert.equal(w.B().skipped,1);w.says(W[1],p,2);await w.sec(8);assert.equal(w.B().open.length,0);
  const x=world({more:M});x.lag=5000;await x.start();await x.sec(10);const q=x.pool(1);x.deaf=true;x.says(W[0],q,2);await x.sec(2);again(x);await x.sec(30);assert.equal(x.B().skipped,1,'the last look did not show it yet');
});
test('C57. one minute away: a buy, then eleven small trades, and strangers who name him: the buy is found',async()=>{
  for(const noise of [0,40]){const w=await world().start(),p=w.pool(1),z=w.pool(2,{sol:60e9});w.down=true;w.says(W[0],p,2);for(let i=0;i<11;i++){w.now+=4000;w.says(W[0],z,.01);for(let k=0;k<noise/10;k++)w.names(W[0]);}w.down=false;
    await w.sec(90);assert.equal(w.B().skipped,1,noise+' strangers');assert.equal(w.B().heard.n,12);w.says(W[1],p,2);await w.sec(8);assert.equal(w.B().open.length,0);}
});
test('C58. a wallet that strangers name all day is no machine, and their transactions are hardly ever read',async()=>{
  const w=await world().start();let reads=0;w.wrap=f=>(m,p)=>{if(m==='getTransaction')reads++;return f(m,p);};w.down=true;for(let i=0;i<144;i++){w.now+=5000;w.names(W[0]);if(i===70)w.says(W[0],w.pool(2),2,{buy:false});}w.down=false;
  await w.sec(90);assert.equal(w.bot.aside(),0);assert.deepEqual(w.B().heard,{n:1,late:1});assert.ok(reads<=12,reads+' of 145 read: halving finds it');w.says(W[0],w.pool(1),2);await w.sec(8);assert.equal(w.B().open.length,1);
});
test('C59. Pile-in is set off by the later of the two, whichever is read first',async()=>{
  const w=await world({more:M}).start(),p=w.pool(1);w.says(M[0],p,2,{late:6000});await w.sec(2);w.says(M[1],p,2);await w.sec(12);assert.equal(w.state.crowd.open[0].who,M[1]);
  const x=await world({more:M}).start(),q=x.pool(1);x.says(M[0],q,2,{late:31000});await x.sec(20);x.says(M[1],q,2);await x.sec(20);assert.equal(x.state.crowd.open.length,1,'the pile-in itself is only seconds old');assert.equal(x.state.crowd.open[0].who,M[1]);
});
test('C60. the price is the one of now: an answer that is some seconds behind is asked again',async()=>{
  const w=await world().start(),p=w.pool(1);w.says(W[0],p,2,{late:8000});await w.sec(6);const then={sol:p.sol,coins:p.coins};p.sol*=1.1;p.coins/=1.1;w.behind=then;w.behindBy=4000;await w.sec(4);assert.equal(w.B().open.length,0);w.behind=null;await w.sec(3);near(w.B().open[0].coins,coinsFor(1e9,{coins:p.coins,sol:p.sol,hidden:0,fee:.012}));
});
test('C61. a strange piece in the saved state is thrown out, and the open bets are still sold',async()=>{
  for(const bought of [{p:null},{p:{w:5}},{p:{w:[5,null]}},5]){const w=await world({more:M,state:{crowd:{since:1,bought,open:[null],side:[null],heat:5},callers:{since:1,heat:{a:null},look:{at:5,funds:{[W[0]]:null}},open:[null]}}}).start(),p=w.pool(1);w.says(M[0],p,2);w.says(M[1],p,2);await w.sec(8);assert.equal(w.state.crowd.open.length,1,JSON.stringify(bought));await w.go(17*MIN);assert.equal(w.state.crowd.n,1);assert.ok(callersView(w.state,true,w.bot));}
});
test('C62. two trades within a second, and a server whose slot numbers are a little ahead of its balances: both are found',async()=>{
  const w=await world().start();await w.sec(3);w.says(W[0],w.pool(1),2,{buy:false});const s=w.socks[0];s.say({method:'accountNotification',params:{subscription:s.subs.get(W[0]),result:{context:{slot:Math.floor(w.now/400)+3},value:{lamports:1e12-5000}}}});await w.sec(1);
  const p=w.pool(2);w.now-=500;w.says(W[0],p,2);w.now+=500;await w.sec(12);assert.equal(w.B().open.length,1);assert.equal(w.B().heard.n,2);
});
test('C63. never a bet more than 30 seconds after the buy, also when the price took its time: it is counted as missed',async()=>{
  const w=await world().start();let hold=0;w.wrap=f=>async(m,p)=>{if(m==='getMultipleAccounts'&&!p[1].dataSlice&&hold){w.now+=hold;hold=0;}return f(m,p);};w.says(W[0],w.pool(1),2,{late:22000});await w.sec(21);hold=9000;await w.sec(4);assert.equal(w.B().open.length,0);assert.equal(w.B().skipped,1);
});
test('C64. what Pile-in keeps stays small: 1,000 pools in two hours fit in 200 kB',async()=>{
  const w=await world({more:M}).start(),p=w.pool(1);w.says(M[0],p,2);await w.sec(5);const one=JSON.stringify(w.state.crowd.bought).length;assert.ok(one<200,one+' letters for one buy');
});
test('C65. the server counts each kind of question by itself: a refused look at the balances does not hold up the reading of trades',async()=>{
  const w=await world().start();let no=false;w.wrap=f=>async(m,p)=>{if(no&&m==='getMultipleAccounts'&&p[1].dataSlice)throw Object.assign(Error('no answer'),{status:429});return f(m,p);};no=true;await w.sec(12);w.says(W[0],w.pool(1),2);await w.sec(3);assert.equal(w.B().open.length,1);
});
// The owner's switch (Render, CALLER_BUYS).
test('C66. switched off: nothing new is bought, no connection and no question to the server; on again it goes on as after a Stop',async()=>{
  const w=await world({more:M}).start(),p=w.pool(1);let buys=true;
  const bot=()=>createCallers({state:w.state,wallets:W,more:M,crowd:CROWD,rpc:w.ask,socket:w.make,now:()=>w.now,on:()=>true,random:()=>0,buys:()=>buys});
  buys=false;w.bot.stop();w.bot=bot();const socks=w.socks.length,asked=w.asked;w.says(W[0],p,2);w.says(W[1],p,2);await w.go(5*MIN);
  assert.equal(w.B().open.length+w.state.crowd.open.length,0);assert.equal(w.socks.length,socks);assert.equal(w.asked,asked,'not one question');assert.equal(w.B().skipped,0,'not counted as missed');assert.equal(w.bot.watching(),0);
  buys=true;await w.start();assert.equal(w.B().open.length,0,'what they did while it was off is not its business');assert.equal(w.B().skipped,0);const q=w.pool(2);w.says(W[2],q,2);await w.tick(1000);assert.equal(w.B().open[0]?.mint,q.mint);
});
test('C67. switched off with bets open: they are sold after their 15 minutes and their comparisons end, then it is quiet',async()=>{
  const w=await world().start(),p=w.pool(1);w.says(W[0],p,2);await w.tick(1000);assert.equal(w.B().open.length,1);w.bot.stop();
  w.bot=createCallers({state:w.state,wallets:W,rpc:w.ask,socket:w.make,now:()=>w.now,on:()=>true,random:()=>0,buys:()=>false});const socks=w.socks.length;
  await w.go(14*MIN);assert.equal(w.B().open.length,1);await w.go(2*MIN);assert.equal(w.B().open.length,0);assert.equal(w.B().n,1);await w.go(40*MIN);assert.equal(w.B().side.length,0);assert.ok(w.B().bets[0].late!=null&&w.B().bets[0].twin!=null);
  assert.equal(w.socks.length,socks,'no connection for a sale');const asked=w.asked;await w.go(5*MIN);assert.equal(w.asked,asked);
});
test('C68. the cards, the list of all practices and the visitors say that it is switched off, and where; the worker reads the setting',()=>{
  const st={callers:{since:1,n:20,net:-3},crowd:{since:1,n:2,net:-1}},real=off=>createCallers({state:st,wallets:W,more:M,crowd:CROWD,rpc:async()=>null,socket:()=>({}),buys:()=>!off}),bot=real,v=(off,rule,k)=>callersView(st,true,bot(off),rule,k);
  assert.equal(v(true).off,true);assert.equal(v(true,CROWD,'crowd').off,true);assert.ok(!('off' in v(false)));assert.ok(!('off' in callersView(st,true)));
  const page=(name,card,f)=>{const body=deskPage.slice(deskPage.indexOf('function '+name+'(f){')),code=body.slice(0,body.indexOf('\n}\n')+2),E={},mk=()=>({textContent:'',append(){},replaceChildren(){}});
    new Function('$','el','short','when','count2','f',code+';'+name+'(f);')(id=>E[id]??=mk(),mk,x=>x,x=>'then',(n,w)=>n+' '+w+(n===1?'':'s'),f);return E[card].textContent;};
  for(const [name,card,rule,k] of [['drawTail','tailsay',CALLERS,'callers'],['drawPile','pilesay',CROWD,'crowd']]){
    assert.match(page(name,card,v(true,rule,k)),/^Switched off: it buys nothing new\. Open bets are still sold\. To switch it on: Render, ghost-dip-desk, Environment, CALLER_BUYS, on\. /);assert.doesNotMatch(page(name,card,v(true,rule,k)),/connected now/);assert.doesNotMatch(page(name,card,v(false,rule,k)),/Switched off/);}
  assert.match(deskPage,/x\.off\?'Switched off\. ':''/);
  const seen=watchView({mode:'paper',running:true,callers:v(true),crowd:v(true,CROWD,'crowd')});assert.deepEqual([seen.callers.off,seen.crowd.off],[true,true]);
  const r=String(src('runner.mjs'));assert.match(r,/buys:\(\)=>env\.CALLER_BUYS!=='off'/);assert.doesNotMatch(String(src('render.yaml')),/key: CALLER_BUYS/,'a value in that file would put the owner\'s "off" back to "on" at the next merge');assert.match(String(src('RENDER.md')),/CALLER_BUYS/);
  for(const f of ['usdcbot.mjs','lock.mjs','wallet.mjs'])assert.doesNotMatch(String(src(f)),/CALLER_BUYS/);
});
test('C69. switched off, a price from a server that is behind is still not taken: the bet is sold at the price of now, also when the first answers about the chain are behind too',async()=>{
  const w=await world().start(),p=w.pool(1);w.says(W[0],p,2);await w.tick(1000);w.bot.stop();await w.B();w.now+=15*MIN;const old={coins:p.coins,sol:p.sol};p.sol/=2;p.coins*=2;
  w.behind=old;let slots=0;w.wrap=rpc=>async(m,a)=>{if(m!=='getSlot')return rpc(m,a);if(++slots>=5)w.behind=null;return await rpc(m,a)-(slots<3?50:0);};
  w.bot=createCallers({state:w.state,wallets:W,rpc:w.ask,socket:w.make,now:()=>w.now,on:()=>true,random:()=>0,buys:()=>false});
  await w.sec(40);assert.equal(w.B().open.length,0);assert.ok(w.B().bets[0].r<-.5,'sold at '+w.B().bets[0].r);
});
test('C70. the card when it is off: it says what it would do, not that it does it; stopped as well, it does not promise a sale',()=>{
  const st={callers:{since:1,n:20,net:-3},crowd:{since:1,n:2,net:-1}},bot=createCallers({state:st,wallets:W,more:M,crowd:CROWD,rpc:async()=>null,socket:()=>({}),buys:()=>false});
  const page=(name,card,f)=>{const body=deskPage.slice(deskPage.indexOf('function '+name+'(f){')),code=body.slice(0,body.indexOf('\n}\n')+2),E={},mk=()=>({textContent:'',append(){},replaceChildren(){}});
    new Function('$','el','short','when','count2','f',code+';'+name+'(f);')(id=>E[id]??=mk(),mk,x=>x,x=>'then',(n,w)=>n+' '+w+(n===1?'':'s'),f);return E[card].textContent;};
  for(const [name,card,rule,k] of [['drawTail','tailsay',CALLERS,'callers'],['drawPile','pilesay',CROWD,'crowd']]){
    const on=page(name,card,callersView(st,true,bot,rule,k)),stopped=page(name,card,callersView(st,false,bot,rule,k));
    assert.match(on,/When it is on/);assert.doesNotMatch(on,/\. It watches|\. When a second/);assert.match(on,/Open bets are still sold/);assert.doesNotMatch(stopped,/still sold/);assert.match(stopped,/Switched off: it buys nothing new\. To switch it on/);}
});
