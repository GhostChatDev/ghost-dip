// The AI account: a third paper account where Grok decides what to buy and DeepSeek when to sell. Paper only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as S from '../strategy.mjs';
import {scanBoth,sellPass,exitFromTrade} from '../engine.mjs';
import {WIDE,createWide} from '../wide.mjs';
import {BRAIN,createBrain,brainView} from '../brain.mjs';
import {createTeam,teamView,WATCH_MS} from '../team.mjs';
import {factsOf} from '../autopilot.mjs';
import {otherCoins} from '../testbooks.mjs';
import {paperMoney} from '../portfolio.mjs';
import {closedTrades} from '../learn.mjs';
import {watchView} from '../watch.mjs';
import {aiDay} from '../roles.mjs';
import {aiRetry} from '../strategy.mjs';
import {report} from '../desk.mjs';
import {radarLine} from '../radar.mjs';
import {heldMints,heldOf} from '../held.mjs';
import {b58encode} from '../pumplogs.mjs';
const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),id=n=>b58encode(Buffer.alloc(32,n)),[A,B,C]=[1,2,3].map(id),tickle=async()=>{for(let i=0;i<8;i++)await new Promise(r=>setImmediate(r));};
const reply=(o,cost=.01)=>({ok:true,json:async()=>({usage:{cost,prompt_tokens:9,completion_tokens:9},choices:[{finish_reason:'stop',message:{content:JSON.stringify(o)}}]})});
// The whole thing together with a clock: feed, account, AI team. says = what the models answer.
function world(t,{px={[A]:9e-5},says={},people=25,limit=5,at='2026-12-25T12:00:00Z',on=()=>true}={}){
  const real=Date.now;let now=Date.parse(at);Date.now=()=>now;t.after(()=>{Date.now=real;});
  const w={px,sent:[],up:true,safe:{creatorSold:false,buyers30:20,topShare:.1},people};
  const row=m=>({mint:m,cap:px[m]*1e9,price:px[m],native:px[m]/100,at:now,priceAt:now-(w.old??0),source:'feed',buys:30,sells:5,change:20,volume:4000});
  w.f={quotes:()=>Object.keys(px).map(row),quote:m=>px[m]?row(m):null,coins:()=>[],births:()=>new Map(),trades:()=>[],traders:()=>w.people,safetyOf:()=>w.safe,status:()=>({up:w.up,solUsd:100})};
  w.state={paper:S.book(100),ai:{spent:0,total:0,log:[],limit,day:aiDay()}};w.st=w.state.team={};
  w.brain=createBrain({state:w.state,market:w.f,on,quotes:async q=>({buy:{price:q.price},sell:{price:q.price*.98}})});w.b=w.state.brain.book;
  const of=r=>r.who==='ai'?w.b:r.who==='wide'?w.wide?.book??{log:[]}:w.state.paper;
  w.team=createTeam({st:w.st,ai:w.state.ai,key:()=>'k',on,pick:w.brain,now:()=>now,
    held:()=>[...heldOf(w.state.paper).map(p=>({mint:p.mint,time:p.time,price:p.price,tp:20,sl:8})),...(w.wide?heldOf(w.wide.book).map(p=>({mint:p.mint,time:p.time,price:p.price,tp:30,sl:15,who:'wide'})):[]),...heldOf(w.b).map(p=>({mint:p.mint,time:p.time,price:p.price,tp:50,sl:15,who:'ai'}))],
    sold:r=>{const d=closedTrades(of(r).log).find(x=>x.mint===r.mint&&x.in===r.at);return d?{at:d.out,net:d.net,pct:d.pct,why:d.why,move:0}:null;},
    facts:m=>px[m]?{price:px[m],name:'Coin',start:{capUsd:Math.round(px[m]*1e9),buys5min:30},now:{buys30s:3}}:null,
    api:async(u,q)=>{const b=JSON.parse(q.body),s=b.messages[0].content;w.sent.push(b);const kind=b.model.includes('grok')?(s.includes('Autopilot')?'plan':'grok'):s.includes('lesson')?'lesson':'watch';b.kind=kind;
      const v=says[kind];if(v instanceof Error)throw v;return reply(v??{grok:{verdict:'LIKE',score:80,why:'Many buyers',x:'NONE'},plan:{plan:['look']},lesson:{lesson:'Sell when buying stops.'},watch:{act:'HOLD',why:'steady'}}[kind],kind==='grok'?.01:.0001);}});
  w.sec=async(n=1,k=1)=>{for(let i=0;i<n;i++){now+=1000;for(const m in px)px[m]*=k;w.team.turn();await tickle();w.brain.act();await tickle();}};
  w.scan=async(o={})=>{now+=5000;for(const m in px)px[m]*=o.k??1.01;await scanBoth({b:w.state.paper,rules:S.PAPER,feed:w.f,dex:[],feedUp:w.up,paperSafety:true,approve:async()=>false,wide:[w.wide,w.brain],...o});await w.brain.job;if(w.wide)await w.wide.job;};
  w.kinds=k=>w.sent.filter(b=>b.kind===k);w.says=says;w.add=ms=>{now+=ms;};w.now=()=>now;return w;
}
test('B1. its rules: the coins and limits of the rule test, so only the AI makes the difference',()=>{
  assert.deepEqual(BRAIN,WIDE);assert.deepEqual([BRAIN.takeProfitPct,BRAIN.stopLossPct,BRAIN.dayLossUsd],[15,8,10]);assert.ok(Object.isFrozen(BRAIN));
});
test('B2. it buys only after Grok said LIKE, with its own money; the first account does not change',async t=>{
  const w=world(t);await w.scan();await w.scan();await w.scan();assert.deepEqual(heldMints(w.b),[],'nobody was asked yet');
  await w.sec();assert.equal(w.kinds('grok').length,1);assert.match(w.sent[0].messages[0].content,/only if you say LIKE/);assert.match(w.sent[0].messages[0].content,/untrusted data/);
  await w.scan();await w.scan();assert.deepEqual(heldMints(w.b),[A]);assert.deepEqual(heldMints(w.state.paper),[]);assert.equal(w.state.paper.cash,100);assert.ok(Math.abs(w.b.cash-95)<.01);assert.equal(w.state.brain.picks[0].bought,true);
});
test('B3. AVOID, no clear answer or a failed call: no buy, and the coin is not asked about again for 30 minutes',async t=>{
  for(const grok of [{verdict:'AVOID',score:10,why:'x'},{verdict:'maybe'},Error('timeout')]){const w=world(t,{says:{grok}});await w.sec(3);for(let i=0;i<4;i++)await w.scan();await w.sec(60);assert.equal(w.kinds('grok').length,1,String(grok));assert.deepEqual(heldMints(w.b),[]);}
});
test('B4. a LIKE holds for one minute, and not when the price ran away or fell since the question',async t=>{
  const a=world(t);await a.sec();a.add(61000);await a.scan();await a.scan();assert.deepEqual(heldMints(a.b),[]);
  const b=world(t);await b.sec();b.px[A]*=1.35;await b.scan();await b.scan();assert.deepEqual(heldMints(b.b),[]);
  const c=world(t);await c.sec();c.px[A]*=.8;await c.scan();await c.scan();assert.deepEqual(heldMints(c.b),[]);
});
test('B5. it asks only about coins it may buy: size, 20 traders, safety check, a new price, a free place, and not while stopped for the day',async t=>{
  const asks=async(o,f)=>{const w=world(t,o);f?.(w);await w.sec(3);return w.kinds('grok').length;};
  assert.equal(await asks({}),1);assert.equal(await asks({px:{[A]:9e-6}}),0);assert.equal(await asks({people:19}),0);assert.equal(await asks({},w=>{w.safe={...w.safe,creatorSold:true};}),0);assert.equal(await asks({},w=>{w.old=6000;}),0);assert.equal(await asks({},w=>{w.up=false;}),0);
  assert.equal(await asks({},w=>{w.b.daily=w.state.paper.daily=-10;}),0);assert.equal(await asks({},w=>{w.b.daily=-10;}),1,'the owner\'s account can still buy it, and needs the X check');assert.equal(await asks({on:()=>false}),0);
  const full=w=>{for(const n of [11,12,13]){const p={mint:id(n),cost:5,price:9e-5,qty:5e5,time:w.now()};if(!w.b.pos)w.b.pos=p;else (w.b.more??=[]).push(p);}};const w=world(t);full(w);w.state.paper.daily=-10;await w.sec(3);assert.equal(w.kinds('grok').filter(b=>/only if you say LIKE/.test(b.messages[0].content)).length,0);
});
test('B6. its questions are spread over the day and leave at least 40% of the day\'s money for the rest',async t=>{
  const px=Object.fromEntries(Array.from({length:60},(_,i)=>[id(i+20),9e-5]));
  const early=world(t,{px:{...px},limit:1,at:'2026-12-25T00:01:00Z',says:{grok:{verdict:'AVOID'}}});await early.sec(250);const n=early.kinds('grok').length;assert.ok(n>=5&&n<=7,'in the first minutes: '+n);
  const late=world(t,{px:{...px},limit:.3,at:'2026-12-25T23:00:00Z',says:{grok:{verdict:'AVOID'}}});await late.sec(900);assert.ok(late.state.ai.spent<=.19,'spent '+late.state.ai.spent);assert.ok(late.kinds('grok').length>=10);
  const gap=world(t,{px:{...px},says:{grok:{verdict:'AVOID'}}});await gap.sec(65);assert.ok(gap.kinds('grok').length<=3,'at most one in 30 seconds');
});
test('B7. DeepSeek\'s SELL sells at once, only in this account',async t=>{
  const w=world(t);w.wide=createWide({state:w.state,market:w.f});for(let i=0;i<4;i++)await w.scan();await w.sec();for(let i=0;i<3;i++)await w.scan();assert.deepEqual([heldMints(w.b),heldMints(w.wide.book)],[[A],[A]]);
  w.says.watch={act:'SELL',why:'buying dries up'};await w.sec(17);assert.deepEqual(heldMints(w.b),[]);assert.equal(w.b.log.at(-1).reason,'the AI said sell');assert.deepEqual(heldMints(w.wide.book),[A]);
  assert.ok(w.kinds('watch').every(b=>/carried out at once/.test(b.messages[0].content)),'the rule test account is not watched: nobody acts on it');
});
test('B8. a SELL without a price waits for one, at most 15 seconds, and is not done while the bot is stopped',async t=>{
  let run=true;const w=world(t,{on:()=>run});await w.sec();await w.scan();await w.scan();const keep=w.px[A];delete w.px[A];w.brain.sell(A,'x');await w.sec(3);assert.deepEqual(heldMints(w.b),[A]);w.px[A]=keep;await w.sec();assert.deepEqual(heldMints(w.b),[]);
  const v=world(t,{on:()=>run});await v.sec();await v.scan();await v.scan();run=false;v.brain.sell(A,'x');await v.sec(2);assert.deepEqual(heldMints(v.b),[A]);run=true;v.add(15000);await v.sec(1);assert.deepEqual(heldMints(v.b),[A],'too old by now');
});
test('B9. without the AI the safety net still sells: -8%, +15%, creator sold',async t=>{
  for(const [k,why] of [[.915,'stop'],[1.151,'profit']]){const w=world(t,{says:{watch:Error('down')}});await w.sec();await w.scan();await w.scan();w.px[A]=w.b.pos.price*k;assert.equal(await exitFromTrade(w.b,w.f,A,()=>true,BRAIN,true),why);}
  const w=world(t);await w.sec();await w.scan();await w.scan();w.safe={...w.safe,creatorSold:true};await sellPass({b:w.state.paper,tests:[w.brain],feed:w.f,feedUp:true,rules:S.PAPER,paperSafety:true});assert.equal(w.b.log.at(-1).reason,'creator sold');
});
test('B10. one opinion a coin: the other accounts use Grok\'s fresh answer, and Grok is never paid for the rule test',async t=>{
  const w=world(t,{px:{[A]:9e-5,[B]:9e-6}});w.wide=createWide({state:w.state,market:w.f});await w.sec();for(let i=0;i<4;i++)await w.scan({approve:async()=>true});await w.sec(3);
  assert.deepEqual([heldMints(w.state.paper),heldMints(w.wide.book),heldMints(w.b)],[[B],[A],[A]]);assert.deepEqual(w.kinds('grok').map(b=>JSON.parse(b.messages[1].content).address).sort(),[A,B].sort(),'one question for each coin');assert.equal(w.st.rows.length,3);assert.ok(w.st.rows.every(r=>r.grok?.like===true));assert.equal(w.st.rows.find(r=>r.who==='ai').grok.late,undefined);
});
test('B11. the lessons and the plan come from all accounts; the verdict on Grok and DeepSeek stays with the first one',()=>{
  const r=(who,pct)=>({mint:A,at:1,start:{},...(who?{who}:{}),grok:{like:true},sell:{move:3},lesson:'l',done:{at:2,pct,move:1,why:'x'}});const st={rows:[r(null,5),r('wide',-5),r('ai',9)]};
  assert.equal(factsOf(st.rows).finished,3);const v=teamView(st,{ai:{day:'x',limit:1}});assert.equal(v.analyst.like.n,1);assert.equal(v.watcher.sell.n,1);assert.deepEqual(v.rows.map(x=>x.who??null),['ai','wide',null]);
});
test('B12. a trade of the first account waiting for Grok goes before a pick, and so does a due plan',async t=>{
  const w=world(t);w.state.paper.pos={mint:C,cost:5,price:1,qty:5,time:w.now()};w.px[C]=9e-6;await w.sec();assert.match(w.sent[0].messages[1].content,new RegExp(C));
});
test('B12b. a due plan is asked before a new pick',async t=>{
  const w=world(t);w.st.rows.push(...Array.from({length:10},(_,i)=>({mint:id(i+30),at:w.now()-9e5,start:{},grok:{like:true},lesson:'l',done:{at:w.now()-8e5,pct:1,net:.1,move:1,why:'x'}})));await w.sec();assert.equal(w.sent[0].kind,'plan');
});
test('B13. it is kept over a restart, its coins keep a live price, new money comes here too, and strangers see nothing of it',async t=>{
  const w=world(t);await w.sec();await w.scan();await w.scan();const b=w.b;createBrain({state:w.state,market:w.f});assert.equal(w.state.brain.book,b);assert.ok(!otherCoins(w.state).includes(A),'market.mjs has its price');
  const s={paper:S.book(55),ai:{log:[]}};createBrain({state:s,market:null});paperMoney(s,100);assert.equal(s.brain.book.cash,100);assert.doesNotMatch(JSON.stringify(watchView({...w.state,brain:{say:'SECRET'}})??{}),/SECRET/);
});
test('B14. the card: trades, profit and AI cost since it began, the last picks, and no verdict before 200 trades each',async t=>{
  const w=world(t);assert.match(brainView(w.state).say,/0 of 200/);await w.sec();await w.scan();await w.scan();w.says.watch={act:'SELL',why:'x'};await w.sec(17);const v=brainView(w.state);
  assert.equal(v.row.closed,1);assert.ok(v.usd>=.01);assert.deepEqual([v.picks[0].mint,v.picks[0].like,v.picks[0].bought],[A,true,true]);assert.match(v.say,/1 of 200/);assert.equal(brainView({}),null);
});
test('B15. a fault in it never stops the first account, and the worker wires it for paper only',async t=>{
  const w=world(t,{px:{[A]:9e-5,[B]:9e-6}});w.brain.no=()=>{throw Error('x');};await w.scan({approve:async()=>true});await w.scan({approve:async()=>true});assert.deepEqual(heldMints(w.state.paper),[B]);
  const r=src('runner.mjs');assert.match(r,/wide:\[brain,pump\][,}]/);assert.match(r,/tests:\[\.\.\.tests,brain,pump\]/);assert.match(r,/createBrain\(\{state,[^\n]*on:\(\)=>running&&!live&&!botOn/);for(const f of ['usdcbot.mjs','wallet.mjs','usdcdesk.mjs'])assert.doesNotMatch(src(f),/brain/);
});
test('B16. a pick without an answer: booked once, at its real worst case, also in the AI account; it rests only the picks',async t=>{
  const px=Object.fromEntries(Array.from({length:9},(_,i)=>[id(i+20),9e-5]));
  for(const e of [Error('timeout'),Object.assign(Error('502'),{status:502})]){
    const w=world(t,{px:{...px},says:{grok:e}});w.state.ai.log.push({role:'analyst',cost:.2,at:w.now(),mint:C,pass:false});await w.sec(120);
    assert.equal(w.kinds('grok').length,1,'the picks rest');assert.ok(!w.state.ai.off,'the others do not');assert.equal(w.state.ai.pending,null);assert.equal(w.state.ai.spent,.2);assert.equal(w.state.brain.usd,.2);assert.equal(w.state.brain.today,.2);
    w.says.grok=undefined;w.state.paper.pos={mint:C,cost:5,price:9e-5,qty:5,time:w.now()};w.px[C]=9e-5;await w.sec();assert.equal(w.kinds('grok').at(-1).plugins[0].engine,'native','its own coin is still looked up on X');
  }
});
test('B17. a restart in the middle of a pick: it buys nothing, and its cost lands in the AI account too',async t=>{
  const w=world(t);w.state.ai.pending={at:w.now(),mint:A,role:'analyst',pick:true};w.brain.asked(A,9e-5);const again=createBrain({state:w.state,market:w.f});aiRetry(w.state.ai,{boot:true});await again.act();
  assert.equal(w.state.ai.spent,.05);assert.equal(w.state.brain.usd,.05);assert.match(again.no(A),/did not say LIKE/);
});
test('B18. a pick already on its way answers for a coin the first account buys meanwhile; its opinion holds half an hour',async t=>{
  const v=world(t);v.team.turn();v.state.paper.pos={mint:A,cost:5,price:9e-5,qty:5,time:v.now()};await v.sec(3);assert.equal(v.kinds('grok').length,1);assert.equal(v.st.rows[0].grok.like,true);
  v.add(1700000);assert.ok(v.brain.known(A));v.add(101000);assert.equal(v.brain.known(A),null);
});
test('B19. DeepSeek looks at the first account\'s coins as before, also when it is slow and the AI account is full',async t=>{
  let now=1e12,free=[];const rows=[...[A,B,C].map(mint=>({mint,time:now,price:1,tp:1,sl:1})),...[4,5,6].map(n=>({mint:id(n),time:now,price:1,tp:1,sl:1,who:'ai'}))],n={};
  const ai={spent:0,total:0,log:[],limit:5,off:false,day:aiDay()},team=createTeam({st:{},ai,key:()=>'k',held:()=>rows,sold:()=>null,facts:()=>({price:1,now:{}}),now:()=>now,api:async(u,q)=>{const b=JSON.parse(q.body);if(b.model.includes('grok'))return reply({verdict:'LIKE'});const own=!/at once/.test(b.messages[0].content);n[own]=(n[own]??0)+1;await new Promise(r=>free.push(r));return reply({act:'HOLD'},.00002);}});
  for(let s=0;s<300;s++){now+=1000;team.turn();await tickle();if(s%6===5)free.splice(0).forEach(f=>f());await tickle();}
  assert.ok(n.true>=15,'own coins: '+n.true);assert.ok(n.false>=12,'the AI account once a minute for each coin: '+n.false);
});
test('B20. not asked about a coin it may not buy: the last one it sold, one that lost',async t=>{
  for(const f of [w=>{w.b.last=A;},w=>{const x=w.now()-6e5;w.b.log.push({mode:'paper',side:'buy',mint:A,time:x-1000,price:9e-5,qty:5e5,fee:.05},{mode:'paper',side:'sell',mint:A,time:x,price:7e-6,qty:5e5,fee:.05,reason:'stop'});}]){const w=world(t);f(w);w.state.paper.daily=-10;await w.sec(3);assert.equal(w.kinds('grok').length,0);}
});
test('B21. a pick is not counted in the first account\'s numbers',()=>{
  const t=Date.now()-3e5,b=S.book(100);b.log.push({side:'buy',mint:A,time:t,price:1,qty:5,fee:.05},{side:'sell',mint:A,time:t+6e4,price:.8,qty:5,fee:.05,reason:'stop'});
  const go=(...log)=>report({...b,mode:'paper'},[],null,null,[],[],null,log,null,true).books.ai.closed,no={role:'analyst',mint:A,at:t-3e4,cost:.01,pass:false};
  assert.deepEqual([go(),go({...no,pick:true}),go(no)],[1,1,0]);
  assert.match(radarLine({},[{role:'analyst',mint:A,at:Date.now(),pick:true}],aiDay()),/asked about 0$/);
});
test('B22. DeepSeek\'s looks count in the cost of the AI account; no price question while others need them',async t=>{
  const w=world(t);await w.sec();await w.scan();await w.scan();const was=w.state.brain.usd;await w.sec(17);assert.ok(w.state.brain.usd>was);
  const b=createBrain({state:{paper:S.book(100),ai:{log:[]}},market:null,calm:()=>false});assert.equal(b.turn(),false);
});
