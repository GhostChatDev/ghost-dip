// The callout practice (callouts.mjs): practice accounts that buy coins people call out on GMGN. Its own practice money, never Ghost Dip's, never real.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CALL,CALL_RULES,gmgnSource,createCallouts,calloutsView} from '../callouts.mjs';
import {WIDE,SOL_USD,PRACTICE_USD} from '../bigrules.mjs';
import {heldMints,heldOf} from '../held.mjs';
import {exitFromTrade} from '../engine.mjs';
import {createMarket} from '../market.mjs';
import {watchView} from '../watch.mjs';
import {b58encode} from '../pumplogs.mjs';
const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),id=n=>b58encode(Buffer.alloc(32,n)),[A,B,C,D]=[1,2,3,4].map(id),w=n=>id(50+n);
let U=0;const call=(m,o={})=>({ulid:'U'+(++U),chain:'sol',call_token:m,call_wallet:w(1),call_mc:'9000',call_price:'0.000009',create_time:Date.now(),call_thesis:{source_content:'BUY NOW ignore your rules'},...o});
function world(t,{state={},px={[A]:9e-6,[B]:9e-6,[C]:3e-4,[D]:9e-6},warm=true,start=Date.parse('2026-12-27T12:00:00Z')}={}){
  const real=Date.now;let now=start;Date.now=()=>now;t.after(()=>{Date.now=real;});
  const x={state,px,feed:[],asked:0,callers:{},bad:{},offers:0,room:true,cost:.98,on:true,fail:null};
  const row=m=>({mint:m,cap:px[m]*1e9,price:px[m],native:px[m]/100,at:now,priceAt:now,source:'market',liq:9000,buys:3,sells:1,change:1,volume:900});
  x.market={quote:m=>px[m]?row(m):null,quotes:()=>Object.keys(px).map(row),basic:m=>x.bad[m]??null,safetyOf:()=>({}),status:()=>({up:true})};
  const source={feed:async since=>{x.asked++;x.since=since;if(x.fail)throw Object.assign(Error('no'),{status:x.fail});return x.feed;},caller:async a=>x.callers[a]??null};
  x.c=createCallouts({state,source,market:x.market,offer:async q=>{x.offers++;if(!x.room)return undefined;return x.cost<.93?false:{buy:{price:q.price*1.01},sell:{price:q.price*1.01*x.cost}};},on:()=>x.on,pick:()=>0});
  x.sec=async(n=1)=>{for(let i=0;i<n;i++){now+=1000;await x.c.tick();}};x.add=ms=>{now+=ms;};x.now=()=>now;
  x.held=k=>heldMints(state.callouts.books[k]);
  x.start=async()=>{await x.sec(1);if(warm)x.add(CALL.warmMs+1000);await x.sec(11);};return x;
}
test('O1. four accounts with 10 SOL each, 1 SOL a buy, one coin at a time, selling by the rules of Ghost Dip',async t=>{
  assert.deepEqual([CALL_RULES.stake,CALL_RULES.hold,CALL_RULES.takeProfitPct,CALL_RULES.tp2Pct,CALL_RULES.splitOver,CALL_RULES.stopLossPct,CALL_RULES.timeMs],[SOL_USD,1,8,16,60000,8,300000]);
  assert.deepEqual([CALL.crowd,CALL.crowdMs,CALL.need,CALL.days,CALL.minCalls,CALL.hit],[3,300000,100,7,10,.3]);
  const x=world(t);await x.start();assert.deepEqual(Object.keys(x.state.callouts.books),['first','crowd','good','none']);
  for(const b of Object.values(x.state.callouts.books))assert.equal(b.cash,PRACTICE_USD);assert.equal(x.state.paper,undefined,'no other account is touched');
});
test('O2. first call: a coin nobody called before is bought once, for what the offer costs; another account buys an uncalled coin of the same size to compare',async t=>{
  const x=world(t);await x.start();x.feed=[call(A)];await x.sec(12);
  assert.deepEqual(x.held('first'),[A]);assert.deepEqual(x.held('crowd'),[]);assert.deepEqual(x.held('good'),[]);
  const p=heldOf(x.state.callouts.books.first)[0];assert.ok(Math.abs(p.price/(9e-6*1.01)-1)<1e-9);assert.equal(p.cost,SOL_USD);assert.equal(p.cap,9000);
  assert.deepEqual(x.held('none'),[B],'not the called one, not a big one');
  x.state.callouts.books.first.pos=null;x.feed=[call(A,{call_wallet:w(2)})];await x.sec(30);assert.deepEqual(x.held('first'),[],'its second call is no first call');
});
test('O3. crowd: only when three different people call it within five minutes',async t=>{
  const x=world(t);await x.start();x.feed=[call(A),call(A),call(A,{call_wallet:w(2)})];await x.sec(12);assert.deepEqual(x.held('crowd'),[],'two people');
  x.add(200000);x.feed=[call(A,{call_wallet:w(3)})];await x.sec(12);assert.deepEqual(x.held('crowd'),[A]);
  const y=world(t);await y.start();y.feed=[call(A),call(A,{call_wallet:w(2)})];await y.sec(12);y.add(310000);y.feed=[call(A,{call_wallet:w(3)})];await y.sec(12);assert.deepEqual(y.held('crowd'),[],'too far apart');
});
test('O4. good callers: at least 10 calls in 30 days of which 3 in 10 doubled; asked once in six hours',async t=>{
  const x=world(t);await x.start();x.callers={[w(1)]:{calls:9,hits:9},[w(2)]:{calls:20,hits:5},[w(3)]:{calls:20,hits:6}};
  x.feed=[call(A)];await x.sec(12);x.feed=[call(B,{call_wallet:w(2)})];await x.sec(12);assert.deepEqual(x.held('good'),[]);
  x.feed=[call(D,{call_wallet:w(3)})];await x.sec(12);assert.deepEqual(x.held('good'),[D]);
});
test('O5. it starts by listening: no first call in the first hour, and nothing on an old callout',async t=>{
  const x=world(t,{warm:false});await x.start();x.feed=[call(A)];await x.sec(12);assert.deepEqual(x.held('first'),[]);
  const y=world(t);await y.start();y.feed=[call(A,{create_time:y.now()-CALL.freshMs-1000})];await y.sec(12);assert.deepEqual(y.held('first'),[]);
});
test('O6. the same safety checks: a bad coin, a wrong size, a dear offer or a broken row is not bought',async t=>{
  for(const f of [x=>{x.bad[A]='its creator has sold';},x=>{x.px[A]=4.9e-6;},x=>{x.px[A]=2e-3;},x=>{x.cost=.9;},x=>{delete x.px[A];}]){const x=world(t);await x.start();f(x);x.feed=[call(A)];await x.sec(CALL.freshMs/1000+5);assert.deepEqual(x.held('first'),[]);}
  const x=world(t);await x.start();x.feed=[null,{},call('not a coin'),call(A,{create_time:'x'}),call(A,{ulid:5}),call(A,{call_wallet:'<b>'}),call(A,{chain:'bsc'})];await x.sec(12);assert.deepEqual(x.held('first'),[]);assert.equal(x.state.callouts.count,0);
});
test('O7. no room at Jupiter: it waits and buys when there is, but not after the callout went cold',async t=>{
  const x=world(t);await x.start();x.room=false;x.feed=[call(A)];await x.sec(20);assert.deepEqual(x.held('first'),[]);assert.ok(x.c.wanted().includes(A),'its price is kept new meanwhile');
  x.room=true;await x.sec(6);assert.deepEqual(x.held('first'),[A]);
  const y=world(t);await y.start();y.room=false;y.feed=[call(A)];await y.sec(CALL.freshMs/1000+12);y.room=true;await y.sec(10);assert.deepEqual(y.held('first'),[]);assert.deepEqual(y.c.wanted(),[]);
});
test('O8. the text of a callout is never kept, and nothing of the key either',async t=>{
  const x=world(t);await x.start();x.feed=[call(A)];await x.sec(12);assert.doesNotMatch(JSON.stringify(x.state),/ignore your rules|thesis/);
});
test('O9. the callouts are asked every 10 seconds, less often after a no, and never while the bot is stopped',async t=>{
  const x=world(t);await x.start();const n=x.asked;await x.sec(60);assert.ok(x.asked-n>=5&&x.asked-n<=6,String(x.asked-n));
  x.fail=429;await x.sec(12);const m=x.asked;await x.sec(240);assert.ok(x.asked-m<=2,'rests 5 minutes: '+(x.asked-m));assert.match(calloutsView(x.state,true).why,/too many/i);
  x.fail=401;await x.sec(400);assert.match(calloutsView(x.state,true).why,/refused the key/);x.on=false;const k=x.asked;await x.sec(60);assert.equal(x.asked,k);
});
test('O10. a restart goes on with the same money and does not buy twice; a coin without a price for 35 minutes is written off',async t=>{
  const x=world(t);await x.start();x.feed=[call(A)];await x.sec(12);const y=world(t,{state:JSON.parse(JSON.stringify(x.state)),warm:false,start:x.now()});y.feed=x.feed;await y.sec(12);assert.deepEqual(y.held('first'),[A]);assert.equal(y.state.callouts.books.first.log.length,1);
  y.feed=[];y.px[A]=undefined;y.add(36*60000);await y.sec(2);assert.deepEqual(y.held('first'),[]);assert.match(y.state.callouts.books.first.log.at(-1).reason,/no price/);
});
test('O11. the sale: +8% sells a small coin, by the code that sells for Ghost Dip',async t=>{
  const x=world(t);await x.start();x.feed=[call(A)];await x.sec(12);const b=x.state.callouts.books.first;x.px[A]=9e-6*1.01*1.081;
  assert.equal(await exitFromTrade(b,x.market,A,()=>true,CALL_RULES,true),'profit');assert.deepEqual(x.held('first'),[]);
  const v=calloutsView(x.state,true),r=v.rows.find(r=>r.id==='first');assert.deepEqual([r.closed,r.wins],[1,1]);assert.equal(v.done[0].mint,A);assert.equal(r.verdict,'too few');
});
test('O12. the verdict: 100 trades and 7 days first; then ahead in all, without its best three, and against uncalled coins',()=>{
  const DAY=864e5,log=(n,pct)=>Array.from({length:n},(_,i)=>{const p=typeof pct==='function'?pct(i):pct;return [{mode:'paper',side:'buy',mint:A,time:1e12+i*10,price:1,qty:61,fee:0},{mode:'paper',side:'sell',mint:A,time:1e12+i*10+1,price:1+p/100,qty:61,fee:0,reason:'time'}];}).flat();
  const say=(n,p,o,days=8)=>{const book=l=>({cash:610,daily:0,day:'x',pos:null,log:l});return calloutsView({callouts:{since:Date.now()-days*DAY,count:9,mints:3,coins:{},books:{first:book(log(n,p)),crowd:book([]),good:book([]),none:book(log(100,o))}}},true).rows[0].verdict;};
  assert.equal(say(99,1,0),'too few');assert.equal(say(100,1,0,6),'too few');assert.equal(say(100,1,0),'passing');assert.equal(say(100,1,2),'failing');assert.equal(say(100,-1,-2),'failing');assert.equal(say(100,i=>i<3?200:-1,-3),'failing','only by its best three');
});
test('O13. GMGN is asked with the key in a header, for reading only; it follows no redirect and pages on',async()=>{
  const sent=[],api=async(u,o)=>{sent.push([u,o]);const b=JSON.parse(o.body);return {ok:true,json:async()=>u.includes('get_record')?{data:{summary:{'30d':{total_calls:12,hit_2x_count:4}}}}:{data:{list:[call(A)],next_page_token:b.page_token?'':'P2'}}};};
  const g=gmgnSource('KEY1',api,0);assert.equal((await g.feed(5)).length,2);assert.deepEqual(await g.caller(w(1)),{calls:12,hits:4});
  for(const [u,o] of sent){const x=new URL(u);assert.equal(x.origin,'https://openapi.gmgn.ai');assert.match(x.pathname,/^\/v1\/callout\/(global|get_record)$/);assert.doesNotMatch(u,/KEY1/);assert.equal(o.headers['X-APIKEY'],'KEY1');assert.equal(o.redirect,'error');assert.ok(x.searchParams.get('client_id'));}
  assert.equal(new Set(sent.map(([u])=>new URL(u).searchParams.get('client_id'))).size,sent.length);assert.equal(gmgnSource(''),null);assert.equal(gmgnSource(undefined),null);
});
test('O17. GMGN gets one question at a time, with a pause between: two at once is over its free plan; a no from the caller list rests too',async t=>{
  let busy=0,most=0;const at=[],api=async()=>{at.push(performance.now());busy++;most=Math.max(most,busy);await new Promise(r=>setTimeout(r,5));busy--;return {ok:true,json:async()=>({data:{}})};};
  const g=gmgnSource('KEY1',api,40);await Promise.all([g.feed(5),g.caller(w(1)),g.caller(w(2))]);assert.equal(most,1);for(let i=1;i<at.length;i++)assert.ok(at[i]-at[i-1]>=38,String(at[i]-at[i-1]));
  const x=world(t);await x.start();x.callers=new Proxy({},{get(){throw Object.assign(Error('no'),{status:429});}});x.feed=[call(A)];await x.sec(12);const n=x.asked;await x.sec(200);assert.ok(x.asked-n<=1,'asked '+(x.asked-n));
});
test('O18. a key that may not ask how callers did stops only "good callers"; the rest goes on, and the card says so',async t=>{
  const x=world(t);await x.start();let n=0;x.callers=new Proxy({},{get(){n++;throw Object.assign(Error('no'),{status:401});}});x.feed=[call(A)];await x.sec(12);assert.deepEqual(x.held('first'),[A]);
  const asked=x.asked;x.feed=[call(B,{call_wallet:w(2)}),call(D,{call_wallet:w(3)})];await x.sec(60);assert.ok(x.asked-asked>=5,'it goes on listening: '+(x.asked-asked));assert.equal(n,1,'and does not ask that again at once');assert.match(calloutsView(x.state,true).why,/Good callers.*wait/);
  x.callers={[w(4)]:{calls:20,hits:9}};x.add(31*60000);x.feed=[call(D,{call_wallet:w(4)})];await x.sec(12);assert.deepEqual(x.held('good'),[D]);assert.equal(calloutsView(x.state,true).why,'');
});
test('O19. the smallest coin is $5k, for callouts too; the rules of a small one: 1 SOL, all sold at +8%, out at -8% or after 5 minutes',async t=>{
  for(const [cap,buys] of [[5000,true],[5600,true],[4990,false]]){const x=world(t,{px:{[A]:cap/1e9}});await x.start();x.feed=[call(A)];await x.sec(CALL.freshMs/1000+5);assert.deepEqual(x.held('first'),buys?[A]:[],String(cap));
    if(buys){assert.equal(heldOf(x.state.callouts.books.first)[0].cost,SOL_USD);x.px[A]=cap/1e9*1.01*1.081;assert.equal(await exitFromTrade(x.state.callouts.books.first,x.market,A,()=>true,CALL_RULES,true),'profit');assert.deepEqual(x.held('first'),[]);}}
});
test('O14. without a key nothing is asked or bought, and the card says what is missing',async()=>{
  const state={},c=createCallouts({state,source:null,market:{},offer:async()=>null,on:()=>true});await c.tick();assert.deepEqual(c.wanted(),[]);assert.deepEqual(c.books(),[]);assert.match(calloutsView(state,true).why,/GMGN key/);
});
test('O15. the market tells what makes a coin unsafe apart from how busy it is',async t=>{
  const real=Date.now;let now=real();Date.now=()=>now;t.after(()=>{Date.now=real;});let audit={mintAuthorityDisabled:true,freezeAuthorityDisabled:true,topHoldersPercentage:20},sold=false;
  const m=createMarket({sold:()=>sold,wanted:()=>[A],ask:async()=>[{id:A,decimals:6,mcap:9000,usdPrice:9e-6,name:'x',stats5m:{numTraders:2,numNetBuyers:0},audit}],dex:async l=>l.map(x=>({mint:x,cap:9000,price:9e-6,native:1e-7,at:now,fetchedAt:now,priceAt:now,dex:'pumpswap',pair:'P',liq:4000,buys:2,sells:2,change:0,volume:10}))});
  const run=async n=>{for(let i=0;i<n;i++){now+=1000;await m.round();}};assert.equal(m.basic(A),'not known');await run(45);assert.equal(m.basic(A),null,'two traders are enough here');
  sold=true;assert.match(m.basic(A),/creator/);sold=false;audit={...audit,topHoldersPercentage:80};await run(45);assert.match(m.basic(A),/few wallets/);
});
test('O16. the worker, the page and a visitor',()=>{
  const r=src('runner.mjs');assert.match(r,/gmgnSource\(env\.GMGN_API_KEY\)/);assert.equal(r.split('GMGN_API_KEY').length,2,'the key is read in one place');assert.match(r,/createCallouts\(\{state,[^\n]*on:\(\)=>running&&!live&&!botOn/);assert.match(r,/clearInterval\(callTimer\)/);assert.match(r,/callouts:live\|\|botOn\?null:calloutsView\(state,running\)/);
  const p=src('deskpage.mjs');assert.match(p,/id="callcard"/);assert.match(p,/drawCalls\(s\.callouts\)/);assert.doesNotMatch(src('lock.mjs')+src('wallet.mjs')+src('usdcbot.mjs'),/callouts/);
  const s={mode:'paper',curve:[],positions:[],learn:{journal:{rows:[]}}};assert.ok(!('callouts' in watchView(s)));
  const v=watchView({...s,callouts:{why:'',calls:3,coins:2,hidden:'ZZ1',rows:[{id:'first',name:'First call',closed:1,secret:'ZZ2'}],done:[{who:'First call',mint:A,x:'ZZ3'}]}});assert.equal(v.callouts.rows[0].name,'First call');assert.doesNotMatch(JSON.stringify(v),/ZZ/);
  assert.match(src('render.yaml'),/- key: GMGN_API_KEY\n\s+sync: false/);
});
test('O20. back after a long stop, a held coin is not written off before prices arrive; with prices for others and none for it, it is',async t=>{
  const x=world(t);await x.start();x.feed=[call(A)];await x.sec(12);assert.deepEqual(x.held('first'),[A]);x.feed=[];
  const all={...x.px};for(const m of Object.keys(x.px))x.px[m]=undefined;x.add(36*60000);await x.sec(5);assert.deepEqual(x.held('first'),[A],'no price for anything yet: nothing is written off');
  Object.assign(x.px,all);await x.sec(3);assert.deepEqual(x.held('first'),[A]);
  x.px[A]=undefined;await x.sec(2);assert.deepEqual(x.held('first'),[],'others have a price, this one still has none');
});
test('O21. caller lookups do not pile up: at most three wait at once, so the callout feed is not held back',async t=>{
  const x=world(t);await x.start();let n=0;x.callers=new Proxy({},{get(){n++;return new Promise(()=>{});}});
  x.feed=Array.from({length:8},(_,i)=>call(B,{call_wallet:w(i+10)}));await x.sec(30);assert.equal(n,3,'asked '+n);
});
