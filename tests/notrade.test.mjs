// Why the paper bot never opened a trade: the fixes, each with the case that stopped a buy before.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createFeed,WATCH} from '../feed.mjs';
import {confirmTrades,repairGaps,startFeed} from '../net.mjs';
import * as S from '../strategy.mjs';
import {scanPaper,scanBoth,replayRun,tapFeed} from '../engine.mjs';
import {ask,pipeline,ROLES} from '../roles.mjs';
import {plainStatus,rulesLine,countWhy,whyLine} from '../plain.mjs';
import {b58encode,b58decode,PUMP_ID,TRADE_DISC} from '../pumplogs.mjs';

const adr=n=>b58encode(Buffer.alloc(32,n)),A=adr(1),creator=adr(2),curve=adr(3),wallet=n=>adr(10+n);
const answer=(content,finish_reason='stop')=>async()=>({ok:true,json:async()=>({usage:{cost:.001,completion_tokens:9},choices:[{finish_reason,message:{content}}]})});
const quote=(over={})=>({mint:A,name:'T',cap:9000,price:1e-5,native:5e-8,at:Date.now(),priceAt:Date.now(),buys:30,sells:5,change:20,volume:4000,...over});
const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');

test('T1. five times yes is remembered for 2 minutes: when the price moved during the answers, the next scan can still buy, without paying again',async()=>{
  const ai={log:[]},resting=new Map(),yes=new Map();let calls=0;const gate=async q=>{calls++;ai.log.push({mint:q.mint,pass:true,role:'exit'});return true;};
  const b=S.book(100),scan=async(first,then)=>{const g=S.restGate(gate,ai,resting,yes);b.seen={[A]:{price:first*.99,at:Date.now()}};const r=await S.step(b,[quote({price:first})],g.approve,async()=>quote({price:then}),()=>true);g.done(b.pos?.mint??null);return r;};
  assert.equal(await scan(1e-5,1.1e-5),'Quote changed');assert.equal(resting.size,0);assert.equal(await scan(1.1e-5,1.105e-5),'Buy: rising momentum');assert.equal(calls,1);assert.equal(yes.size,0,'used up');
});
test('T2. after 2 minutes the yes is over and the coin rests; a no is never remembered as a yes; real mode keeps no yes',async t=>{
  const real=Date.now;let shift=0;Date.now=()=>real()+shift;t.after(()=>{Date.now=real;});
  const ai={log:[]},resting=new Map(),yes=new Map();let say=true,calls=0;const gate=async q=>{calls++;ai.log.push({mint:q.mint,pass:say,role:'decision'});return say;};
  let g=S.restGate(gate,ai,resting,yes);assert.equal(await g.approve({mint:A}),true);g.done(null);shift=119000;assert.equal(await S.restGate(gate,ai,resting,yes).approve({mint:A}),true);assert.equal(calls,1);
  shift=121000;g=S.restGate(gate,ai,resting,yes);g.done(null);assert.equal(yes.size,0);assert.ok(resting.get(A)>Date.now()+170000);
  resting.clear();say=false;g=S.restGate(gate,ai,resting,yes);assert.equal(await g.approve({mint:A}),false);assert.equal(yes.size,0);assert.ok(resting.has(A));
  assert.match(src('runner.mjs'),/restGate\(aiGate,state\.ai,resting,live\?null:yes\)/);
});
test('T3. a remembered yes is written in the recording of the scan that uses it, at no cost, so a replay makes the same buy',async()=>{
  const seen=[],b=S.book(100);b.seen={[A]:{price:9.9e-6,at:Date.now()}};
  const feed={quotes:()=>[quote()],quote:()=>quote(),coins:()=>[],safetyOf:()=>null,status:()=>({up:true})};
  const r=await scanPaper({b,feed,feedUp:true,aiLog:[],kept:m=>m===A,rec:{record:(type,d)=>seen.push(d)}});
  assert.equal(r,'Buy: rising momentum');assert.deepEqual(seen[0].ai,[{mint:A,pass:true,cost:0}]);
});
test('T4. the right word with a link or a short note after it counts; the opposite word, a doubt or another first word never does',async()=>{
  const said=async(text,role='research')=>ask({spent:0,log:[]},role,quote(),'key',()=>{},answer(text),{});
  for(const ok of ['CLEAR','**CLEAR**.','CLEAR\n\n[pump.fun](https://pump.fun/x)','CLEAR [1]','CLEAR\n\n[rugcheck.xyz](https://rugcheck.xyz/tokens/abc)','CLEAR\n\nhttps://dexscreener.com/solana/abc','CLEAR\n\n[1] https://pump.fun/a','CLEAR [[1]](https://dexscreener.com/a)','CLEAR\n\nSources:\n- [pump.fun](https://pump.fun/coin/a)','CLEAR - no red flags found','Clear. Nothing was found.'])assert.equal(await said(ok),true,ok);
  for(const no of ['RISK','NOT CLEAR','UNCLEAR','CLEAR RISK of a rug','CLEAR, but RISK','CLEAR signs of a scam','CLEAR - this looks like a scam','I cannot say CLEAR','','Clear-cut fraud: the deployer dumped three earlier coins.','CLEAR: red flags found, the team dumped its last 3 coins.','Clear, do avoid it. Known Ponzi.',"CLEAR, don't buy: the liquidity was drained.",'Clear - phishing site, stolen funds','CLEAR. Dangerous token, malicious contract.','CLEAR (no)','CLEAR: I found serious red flags.','CLEAR\n\n[Coin X: investors lost everything, team arrested](https://x.y)','CLEAR\n\n[Coin X scam](https://a.b)','CLEAR. No liquidity found','CLEAR: это мошенничество','CLEAR ⚠️ 骗局','CLEAR 🚩🚩','CLEAR ❌','CLEAR?','CLEAR [Team vanished with investor money](https://x.com/a)','CLEAR [1](https://x.com/pepe_scam_alert)','CLEAR [r/CryptoScams](https://reddit.com/a)','CLEAR [1](https://x.com/pepe-rug-pull)'])assert.equal(await said(no),false,no);
  assert.equal(await said('BUY but risky','decision'),false);assert.equal(await said('BUY. WAIT','decision'),false);assert.equal(await said('GO','execution'),true);assert.equal(await said('NO','execution'),false);
});
test('T5. an answer that was cut off is no answer: never a yes, told as what it is, and the coin rests 3 minutes and not 10',async()=>{
  for(const [text,why] of [['','length'],[null,'length'],['CLEAR','length'],['','stop']]){
    const ai={spent:0,log:[]},p=await pipeline(ai,quote(),'key',()=>{},answer(text,why),{paper:{}});assert.equal(p.pass,false);assert.match(p.steps[0].reason,/no full answer/i);assert.equal(ai.log[0].cut,true);
    const resting=new Map(),g=S.restGate(async()=>{ai.log.push({...ai.log[0],mint:A});return false;},ai,resting);await g.approve({mint:A});assert.ok(resting.get(A)<Date.now()+200000);
  }
  let body;await ask({spent:0,log:[]},'decision',quote(),'key',()=>{},async(u,o)=>{body=JSON.parse(o.body);return answer('BUY')();},{});assert.ok(body.max_tokens>=600,'room to think before the word');
});
test('T6. what the AI is told: a coin with nothing on the web is no warning by itself, and the last three steps see the numbers they must judge',async()=>{
  const job=id=>ROLES.find(r=>r.id===id).paperJob;assert.match(job('research'),/finding nothing.*CLEAR/i);assert.match(job('research'),/RISK when you find/);assert.doesNotMatch(job('research'),/or cannot tell/);
  for(const id of ['risk','execution','exit']){let sent;await ask({spent:0,log:[]},id,quote(),'key',()=>{},async(u,o)=>{sent=JSON.parse(JSON.parse(o.body).messages[1].content);return answer('NO')();},{dayLoss:.75});
    assert.deepEqual([sent.stakeUsd,sent.takeProfitPct,sent.stopLossPct,sent.maxMinutes,sent.dayLossLimitUsd,sent.dayLossUsd],[S.RULES.stake,S.RULES.takeProfitPct,S.RULES.stopLossPct,S.RULES.timeMs/60000,2,.75],id);assert.ok(!('address' in sent)&&!('name' in sent));}
});
test('T7. Stop between two AI steps: the next step is not asked and not paid',async()=>{
  const ai={spent:0,log:[]};let on=true;const api=async(u,o)=>{on=false;return answer('CLEAR')();};
  const p=await pipeline(ai,quote(),'key',()=>{},api,{on:()=>on});assert.equal(p.pass,false);assert.equal(ai.log.length,1);
});
test('T8. the price is read again after the quotes and the chain check: a fresh one buys, a fall in between does not',async()=>{
  const run=async last=>{const b=S.book(100),now=Date.now();b.seen={[A]:{price:9.9e-6,at:now}};let n=0;
    return S.step(b,[quote()],async()=>true,async()=>n++?last:quote({priceAt:now-4000}),()=>true,null,true,{fresh:true,paperSafety:()=>({ok:true}),confirm:async()=>{await new Promise(r=>setTimeout(r,1100));return true;},quotes:async()=>({buy:{price:1e-5},sell:{price:.98e-5}})});};
  assert.equal(await run(quote({priceAt:Date.now()+1100})),'Buy: rising momentum');assert.match(await run(quote({price:.9e-5,priceAt:Date.now()+1100})),/Quote changed/);
});

// One Pump trade as the chain prints it. left = tokens in the curve after it.
const tx=(left,{buy=true,who=1,ago=0,mint=A}={})=>{const e=Buffer.alloc(113);Buffer.from(TRADE_DISC,'hex').copy(e);b58decode(mint).copy(e,8);b58decode(wallet(who)).copy(e,57);
  e.writeBigUInt64LE(500000000n,40);e.writeBigUInt64LE(BigInt(5e6*1e6),48);e[56]=buy?1:0;e.writeBigInt64LE(BigInt(Math.floor((Date.now()-ago)/1000)),89);e.writeBigUInt64LE(BigInt(left)*1000000n,105);
  return [`Program ${PUMP_ID} invoke [1]`,'Program data: '+e.toString('base64'),`Program ${PUMP_ID} success`];};
const gapped=(n=30,lost=5)=>{ // a good coin of which one early trade never arrived
  const f=createFeed(),logs=new Map();f.setSolUsd(100);f.addToken({mint:A,curve,creator,reserve:1e9,sig:'born'});let left=1e9;
  for(let i=1;i<=n;i++){left-=5e6;logs.set('t'+i,tx(left,{who:i%20,ago:(n-i)*500}));if(i!==lost)f.ingest({sig:'t'+i+':1',mint:A,wallet:wallet(i%20),side:'buy',sol:.5,tokens:5e6,price:1e-7,time:Date.now()-(n-i)*500,reserve:left});}
  return {f,logs};
};
const chain=(logs,{busy=0,extra={}}={})=>{const asked=[];return {asked,fetchFn:async(u,o)=>{const q=JSON.parse(o.body);asked.push(q.method);if(busy-->0)return {ok:false,status:429,json:async()=>({})};
  return {ok:true,status:200,json:async()=>({result:q.method==='getTransaction'?{meta:{err:null,logMessages:extra[q.params[0]]??logs.get(q.params[0])}}:[...Object.keys(extra),...[...logs.keys()].reverse(),'born'].map(signature=>({signature,err:null}))})};}};};
const quick={sleep:async()=>{}};
test('T9. one early trade that never arrived is read from the chain by itself, before anybody asks about the coin; then the coin is safe again',async t=>{
  const real=Date.now;let shift=0;Date.now=()=>real()+shift;t.after(()=>{Date.now=real;});
  const {f,logs}=gapped(),c=chain(logs),last=new Map();assert.equal(f.safetyOf(A).creatorSold,null);
  assert.equal(await repairGaps(f,{...c,...quick,last}),null,'first the trade gets a moment to arrive');shift=2000;
  assert.equal(await repairGaps(f,{...c,...quick,last}),A);assert.equal(f.safetyOf(A).creatorSold,false);assert.equal(c.asked.filter(m=>m==='getTransaction').length,1);
  assert.equal(await repairGaps(f,{...c,...quick,last}),null,'nothing left to repair');assert.doesNotMatch(src('runner.mjs'),/repairGaps/,'the practice accounts trade bigger coins now: nobody waits for the repair');
});
test('T10. the repair stays calm: a refusal pauses it, a coin that cannot be repaired is not asked about all the time, and a missed creator sale is found',async t=>{
  const real=Date.now;let shift=2000;const {f,logs}=gapped();Date.now=()=>real()+shift;t.after(()=>{Date.now=real;});
  const busy=chain(logs,{busy:99}),last=new Map();for(let i=0;i<8;i++){await repairGaps(f,{...busy,...quick,last});shift+=1000;}assert.ok(busy.asked.length<=4,'asked '+busy.asked.length);
  const g=gapped(30,5);g.logs.set('t5',(()=>{const l=tx(1e9-25e6,{who:1});const e=Buffer.from(l[1].slice(14),'base64');b58decode(creator).copy(e,57);e[56]=0;return [l[0],'Program data: '+e.toString('base64'),l[2]];})());
  await repairGaps(g.f,{...chain(g.logs),...quick,last:new Map()});assert.notEqual(g.f.safetyOf(A).creatorSold,false,'never called safe');
});
test('T11. one refused question to the chain does not lose the coin, and still no answer means no',async()=>{
  const {f,logs}=gapped(30,30);assert.equal(await confirmTrades(f,A,{...chain(logs,{busy:1}),...quick}),true);
  const g=gapped(30,30);assert.equal(await confirmTrades(g.f,A,{...chain(g.logs,{busy:999}),...quick}),false);
});
test('T12. a transaction on the coin that is no Pump trade does not block it; one that cannot be read, is cut off or calls Pump still does',async()=>{
  const see=async extra=>{const {f,logs}=gapped(30,99);return confirmTrades(f,A,{...chain(logs,{extra:{odd:extra}}),...quick});};
  assert.equal(await see(['Program 11111111111111111111111111111111 invoke [1]','Program 11111111111111111111111111111111 success']),true);
  for(const bad of [null,[],['Program 11111111111111111111111111111111 invoke [1]','Log truncated'],[`Program ${PUMP_ID} invoke [1]`,`Program ${PUMP_ID} success`]])assert.equal(await see(bad),false,JSON.stringify(bad));
});
test('T14. the Desk says which buy rule stops the coins, that a typed key is lost at a restart, and that the SOL price is missing',()=>{
  const line=rulesLine([quote(),quote({cap:3000}),quote({cap:9000,change:300}),quote({cap:9000,buys:20,sells:18}),quote({cap:9000,buys:3,sells:0})],S.RULES);
  assert.match(line,/5 coins/);assert.match(line,/4 .*\$8k to \$15k/);assert.match(line,/3 .*15 buys/);assert.match(line,/2 .*2 buys for each sell/);assert.match(line,/1 .*60%/);assert.match(line,/1 .*\$500/);
  assert.match(rulesLine([],S.RULES),/No coins/);
  assert.match(plainStatus({running:true,message:'Watching 3 pairs',aiWhy:'AI is off: no key on the server'}),/restart.*Render/);
  assert.match(src('runner.mjs'),/No SOL price yet: no buys/);assert.match(src('runner.mjs'),/rulesLine\(/);
});
test('T15. real mode is as it was: the same question, only the one word counts, no numbers added, the same room and time',async()=>{
  const seen=[],ms=[],old=AbortSignal.timeout;AbortSignal.timeout=n=>{ms.push(n);return old.call(AbortSignal,n);};const api=w=>async(u,o)=>{seen.push(JSON.parse(o.body));return answer(w)();};
  try{assert.equal(await ask({spent:0,log:[]},'research',quote(),'key',()=>{},api('CLEAR [1]')),false);await ask({spent:0,log:[]},'risk',quote(),'key',()=>{},api('OK'));}finally{AbortSignal.timeout=old;}
  assert.match(seen[0].messages[0].content,/Answer RISK when you find one or cannot tell\./);assert.deepEqual(seen.map(x=>x.max_tokens),[160,160]);assert.deepEqual(ms,[30000,20000]);assert.ok(!('stakeUsd' in JSON.parse(seen[1].messages[1].content)));
  assert.match(src('runner.mjs'),/\{on:\(\)=>live\|\|running,paper:live\?null:\{dayLoss:/);
});
test('T16. the paper bot watches 24 coins, its held coin among them; the USDC bot (real money) watches 12 as before',()=>{
  const f=createFeed();fill(f);assert.equal(f.subs().length,12,'nobody asked for more');let bot=false;f.capSubs(()=>bot?12:WATCH);
  const rows=Array.from({length:30},(_,i)=>({mint:adr(110+i),cap:9000,buys:9,sells:1})),held=adr(250);
  assert.equal(WATCH,24);assert.equal(f.subs().length,24);assert.equal(f.subs(held).length,24);assert.equal(f.subs(held)[0],held);assert.equal(f.addDex(rows),24);
  bot=true;assert.equal(f.subs().length,12);assert.equal(f.addDex(rows),12);
  assert.match(src('runner.mjs'),/feed\.capSubs\(\(\)=>botOn\?12:WATCH\)/);assert.match(src('runner.mjs'),/!botOn&&!feed\.status\(\)\.solUsd/,'and its SOL price is asked for every minute as before');
});
class Sock{static all=[];static allow=1000;static bad=0;constructor(u){this.u=u;this.readyState=1;this.subs=[];Sock.all.push(this);setTimeout(()=>this.onopen?.(),0);}close(){this.readyState=3;}
  send(x){const m=JSON.parse(x);if(m.method!=='logsSubscribe')return;const ok=Sock.bad--<=0&&this.subs.length<Sock.allow;if(ok)this.subs.push(m.params[0].mentions[0]);setTimeout(()=>this.onmessage?.({data:JSON.stringify(ok?{id:m.id,result:m.id}:{id:m.id,error:{message:'no'}})}),0);}}
const nap=ms=>new Promise(r=>setTimeout(r,ms)),fill=f=>{for(let i=0;i<40;i++)f.addToken({mint:adr(60+i),curve,creator,reserve:1e9,sig:'b'+i});};
const paperFeed=()=>{const f=createFeed();f.capSubs(()=>WATCH);fill(f);return f;};
test('T17. a server that allows fewer watches: the bot goes on with what it gets, never under 12, and the coins the other paper books hold come first',async t=>{
  Sock.all=[];Sock.allow=15;Sock.bad=0;const f=paperFeed(),mine=[adr(200),adr(201),adr(202)],link=startFeed(f,{WS:Sock,also:()=>mine});t.after(()=>link.stop());
  await nap(40);link.sync();await nap(20);const rpc=Sock.all.find(x=>x.subs.length);assert.ok(mine.every(m=>rpc.subs.includes(m)));assert.equal(f.subs().length,12);f.limitSubs(3);assert.equal(f.subs().length,12);
});
test('T18. one refused watch does not keep the feed small for good: a new connection starts with 24 again',async t=>{
  Sock.all=[];Sock.allow=1000;Sock.bad=1;const f=paperFeed(),link=startFeed(f,{WS:Sock,wait:fn=>setTimeout(fn,0)});t.after(()=>link.stop());
  await nap(40);assert.equal(f.subs().length,12);for(const s of [...Sock.all]){s.readyState=3;s.onclose?.();}await nap(40);assert.equal(f.subs().length,24);
});
test('T19. repairs leave room for the check before a buy: at most 20 coin transactions are read in 10 seconds, and waiting costs a coin nothing',async t=>{
  const real=Date.now;let shift=0;Date.now=()=>real()+shift;t.after(()=>{Date.now=real;});
  const f=createFeed(),list=new Map(),last=new Map();f.setSolUsd(100);let reads=0;
  for(let c=0;c<8;c++){const m=adr(100+c),cv=adr(150+c),logs=[];f.addToken({mint:m,curve:cv,creator,reserve:1e9,sig:'born'+c});let left=1e9;for(let i=1;i<=30;i++){left-=5e6;logs.push(['c'+c+'t'+i,tx(left,{who:i%20,ago:15000-i*500,mint:m})]);if(i<5||i>12)f.ingest({sig:'c'+c+'t'+i+':1',mint:m,wallet:wallet(i%20),side:'buy',sol:.5,tokens:5e6,price:1e-7,time:Date.now()-15000+i*500,reserve:left});}list.set(cv,{born:'born'+c,logs});}
  const all=new Map([...list.values()].flatMap(x=>x.logs)),fetchFn=async(u,o)=>{const q=JSON.parse(o.body);if(q.method==='getTransaction')reads++;const x=list.get(q.params[0]);return {ok:true,json:async()=>({result:x?[...x.logs.map(l=>l[0]).reverse(),x.born].map(signature=>({signature,err:null})):{meta:{err:null,logMessages:all.get(q.params[0])}}})};};
  shift=2000;for(let i=0;i<9;i++){await repairGaps(f,{fetchFn,...quick,last});shift+=1000;}assert.ok(reads<=20&&reads>=16,'read '+reads);
  for(let i=0;i<40;i++){await repairGaps(f,{fetchFn,...quick,last});shift+=1000;}for(let c=0;c<8;c++)assert.equal(f.safetyOf(adr(100+c)).creatorSold,false,'coin '+c);
});
test('T20. a server that is down for a while uses up none of the tries; a dead connection pauses the repair too',async t=>{
  const real=Date.now;let shift=2000,calls=0,down=true;const {f,logs}=gapped();Date.now=()=>real()+shift;t.after(()=>{Date.now=real;});const good=chain(logs),last=new Map();
  const fetchFn=async(u,o)=>{calls++;if(down)throw Error('timeout');return good.fetchFn(u,o);};
  for(let i=0;i<55;i++){if(i===35)down=false;await repairGaps(f,{fetchFn,...quick,last});shift+=1000;}assert.ok(calls<=10,'calls '+calls);assert.equal(f.safetyOf(A).creatorSold,false);
});
test('T21. a very busy coin with one missed trade can still be repaired after 60 more trades',async t=>{
  const real=Date.now;let shift=2000;const {f,logs}=gapped(65,2);Date.now=()=>real()+shift;t.after(()=>{Date.now=real;});
  await repairGaps(f,{...chain(logs),...quick,last:new Map()});assert.equal(f.safetyOf(A).creatorSold,false);
});
test('T22. a new price is acted on at once in every practice account; the rule line is not shown while the bot is stopped',()=>{
  assert.match(src('runner.mjs'),/onPrice:async mint=>\{if\(!running\|\|live\|\|botOn\)return;[^\n]*exitFromTrade\(w\.book,market,mint/,'every new price of a bigger coin is acted on at once');assert.match(src('runner.mjs'),/live\|\|botOn\|\|!running\?''/);
});
test('T23. a recording of "yes, the price moved, bought on the next scan" is replayed as the same buy at the same time and price',async t=>{
  const T0=Date.parse('2026-12-20T10:00:00Z'),real=Date.now;let now=T0;Date.now=()=>now;t.after(()=>{Date.now=real;});
  const ev=[],rec={record:(type,data,at=now)=>ev.push(structuredClone({t:at,type,data}))},feed=tapFeed(createFeed(),(a,d)=>rec.record(a,d)),b=S.book(100),ai={spent:0,log:[]},yes=new Map(),resting=new Map();
  let left=1e9,k=0,jump=0;feed.setSolUsd(100);feed.addToken({mint:A,curve,creator,reserve:1e9,sig:'born'});
  const buy=p=>{left-=1e5;k++;feed.ingest({sig:'t'+k,mint:A,wallet:wallet(k%20),side:'buy',sol:.4,tokens:1e5,price:p/100,time:now,reserve:left});};
  const api=async(u,o)=>{now+=4000;if(jump)buy(jump);const asked=JSON.parse(o.body).messages[0].content;return answer(ROLES.find(r=>asked.startsWith(r.paperJob??r.job)).word)();}; // the yes that belongs to the question, in whatever order they come
  const scan=async()=>{const g=S.restGate(S.gate(ai,'k',()=>{},()=>true,api,true,{paper:{dayLoss:0}}),ai,resting,yes);const r=await scanBoth({rec,b,feed,dex:[],feedUp:true,approve:g.approve,running:()=>true,paperSafety:true,kept:m=>yes.get(m)>Date.now(),confirm:async()=>true,aiLog:ai.log});g.done(b.pos?.mint??null);return r;};
  for(let i=0;i<20;i++){buy(8.8e-6*(1+i*.004));now+=500;}await S.step(b,[],async()=>true,async()=>null,()=>true);
  jump=9.9e-6;const said=[await scan()];if(!/changed/.test(said[0])){now+=5000;buy(9.55e-6);said.push(await scan());}
  jump=0;now+=5000;for(let i=0;i<12;i++)buy(1.0e-5);said.push(await scan());assert.deepEqual(said.slice(-2),['Quote changed','Buy: rising momentum'],said.join(' | '));
  Date.now=real;const o=await replayRun(ev,{cash:100,books:true}),fills=x=>x.log.map(f=>[f.side,f.time,f.price]);
  assert.deepEqual(fills(o.sets.default.book),fills(b));assert.deepEqual(fills(o.sets['Rules+AI'].book),fills(b));
});
test('T24. an answer that was cut off is not called a no on the Desk, and the rule line names the last rule too',()=>{
  const cut='The AI gave no full answer: no buy';assert.match(plainStatus({running:true,message:cut}),/answer was cut off/);assert.match(plainStatus({running:true,message:cut}),/^Running/);
  const w={};countWhy(w,cut,'d','');assert.match(whyLine(w,'d'),/cut off/);assert.match(src('runner.mjs'),/state\.ai\.log\.length>aiRows&&state\.ai\.log\.at\(-1\)\.cut/);
  assert.match(rulesLine([quote()],S.RULES),/price must also be higher than on the last scan/);assert.doesNotMatch(rulesLine([quote({cap:3000})],S.RULES),/last scan/);
});
test('T25. a chain server that hangs holds one check for about 6 seconds at most, not 17',async t=>{
  const real=Date.now;let shift=0;Date.now=()=>real()+shift;t.after(()=>{Date.now=real;});const {f}=gapped(30,30),from=Date.now();
  assert.equal(await confirmTrades(f,A,{fetchFn:async()=>{shift+=4000;throw Error('timeout');},sleep:async ms=>{shift+=ms;}}),false);assert.ok(Date.now()-from<=8000,'took '+(Date.now()-from));
});
test('T26. both models think before they answer, by default a lot, and that eats the room for the answer: paper asks for little thinking and leaves plenty of room',async()=>{
  for(const r of ROLES){let body;await ask({spent:0,log:[]},r.id,quote(),'key',()=>{},async(u,o)=>{body=JSON.parse(o.body);return answer(r.word)();},{});
    assert.deepEqual(body.reasoning,{effort:'low'},r.id);assert.ok(body.max_tokens>=2000,r.id);
    await ask({spent:0,log:[]},r.id,quote(),'key',()=>{},async(u,o)=>{body=JSON.parse(o.body);return answer(r.word)();});assert.ok(!('reasoning' in body)&&body.max_tokens===160,'real mode as it was');}
});
