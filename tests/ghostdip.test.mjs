// One agent, "Ghost Dip" (the owner's wish, 2026-12-25): one practice account. Since 2026-12-26 one quick model, the Trader, decides alone; the Advisor
// stands in for it, the Reviewer learns (tests/fastmodels.test.mjs). Paper only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as S from '../strategy.mjs';
import {WIDE,JUMP,JUMP_MS} from '../bigrules.mjs';
import {createWide,moveUp,wideView} from '../wide.mjs';
import {createMarket} from '../market.mjs';
import {createBrain,brainView} from '../brain.mjs';
import {TRADER,ADVISOR,REVIEWER,VOTERS,tally} from '../voters.mjs';
import {createTeam,teamView} from '../team.mjs';
import {TEST_BOOKS,testBooks} from '../testbooks.mjs';
import {scanBoth,exitFromTrade} from '../engine.mjs';
import {realGate} from '../lock.mjs';
import {learnView,closedTrades} from '../learn.mjs';
import {ruleOf} from '../serviceRules.mjs';
import {heldMints,heldOf} from '../held.mjs';
import {b58encode} from '../pumplogs.mjs';
const id=n=>b58encode(Buffer.alloc(32,n)),[A,B,C]=[1,2,3].map(id),src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),tickle=async()=>{for(let i=0;i<10;i++)await new Promise(r=>setImmediate(r));};
const reply=(o,cost=.0001)=>({ok:true,json:async()=>({usage:{cost,prompt_tokens:9,completion_tokens:9},choices:[{finish_reason:'stop',message:{content:typeof o==='string'?o:JSON.stringify(o)}}]})});
const choice=(c,p=.8,cost=.00003)=>({ok:true,json:async()=>({usage:{cost},answers:{act:{choice:c,probabilities:{[c]:p}}}})});
// votes = what the Trader and the Advisor say: 'BUY', 'SKIP', an Error, or a promise. watch = what they say of an open trade.
function world(t,{votes=['BUY','BUY'],watch=['HOLD','HOLD'],key='k',limit=10,px={[A]:9e-5}}={}){
  const real=Date.now;let now=Date.parse('2026-12-25T12:00:00Z');Date.now=()=>now;t.after(()=>{Date.now=real;});
  const w={px,votes,watch,key,sent:[],people:25,ok:true},row=m=>({mint:m,cap:px[m]*1e9,price:px[m],native:px[m]/100,at:now,priceAt:now,source:'market',liq:9000,buys:40,sells:8,change:20,volume:4000});
  w.f={quotes:()=>Object.keys(px).map(row),quote:m=>px[m]?row(m):null,trades:()=>[],traders:()=>w.people,safetyOf:()=>({verdict:w.ok?null:'no sudden jump'}),status:()=>({up:true}),about:m=>px[m]?{price:px[m],name:'Evil name',start:{liquidityUsd:9000,buys5min:40},now:{buys5min:40}}:null};
  w.state={paper:S.book(100),ai:{spent:0,total:0,log:[],limit,day:S.day()}};moveUp(w.state,now);
  w.brain=createBrain({state:w.state,market:w.f});w.wide=createWide({state:w.state,market:w.f,book:w.state.paper,news:m=>w.brain.news(m),quotes:async q=>({buy:{price:q.price},sell:{price:q.price*.98}})});
  w.team=createTeam({st:w.state.team={},ai:w.state.ai,key:()=>w.key,pick:w.brain,now:()=>now,held:()=>heldOf(w.state.paper).map(p=>({mint:p.mint,time:p.time,price:p.price,tp:8,sl:8})),facts:m=>w.f.about(m),
    sold:r=>{const d=closedTrades(w.state.paper.log).find(x=>x.mint===r.mint&&x.in===r.at);return d?{at:d.out,net:d.net,pct:d.pct,why:d.why,move:0}:null;},
    api:async(u,o)=>{const b=JSON.parse(o.body),s=b.messages?.[0].content;b.kind=b.questions?(b.questions.act.criteria.BUY?'vote':'watch'):/"vote"/.test(s)?'vote':/"act"/.test(s)?'watch':/"lesson"/.test(s)?'lesson':'plan';b.nth=b.questions?1:0;w.sent.push(b);
      const say=b.kind==='vote'?w.votes[b.nth]:b.kind==='watch'?w.watch[b.nth]:null;if(say instanceof Error)throw say;if(say?.then)return say;
      return b.questions?choice(say):b.kind==='vote'?reply({vote:say,why:'w'}):b.kind==='watch'?reply({act:say,why:'x'}):reply(b.kind==='plan'?{plan:['p']}:{lesson:'l'});}});
  w.sec=async(n=1)=>{for(let i=0;i<n;i++){now+=1000;w.team.turn();await tickle();await w.brain.act();await tickle();}};
  w.scan=async(k=1.004)=>{now+=5000;for(const m in px)px[m]*=k;return scanBoth({b:w.state.paper,rules:WIDE,feed:w.f,feedUp:true,paperSafety:true,quotesFor:w.wide.quotes,resting:w.wide.no});};
  w.kinds=k=>w.sent.filter(b=>b.kind===k);w.no=(m=A)=>w.wide.no(m);w.add=ms=>{now+=ms;};w.now=()=>now;w.held=()=>heldMints(w.state.paper);return w;
}
const trade=(b,mint,pct,time)=>b.log.push({mode:'paper',side:'buy',mint,time,price:1,qty:5,fee:0,at:{cap:9e4}},{mode:'paper',side:'sell',mint,time:time+1,price:1+pct/100,qty:5,fee:0,reason:'time'});

test('G1. the rules: a sudden jump of 15% in 2 minutes, sold at +8% (a coin over $60k: half, the rest at +16%), -8% or after 5 minutes; sizes, 2 coins at once and 1 SOL ($61) a day',()=>{
  assert.deepEqual([JUMP,JUMP_MS],[15,120000]);assert.deepEqual([WIDE.capMin,WIDE.capMax,WIDE.takeProfitPct,WIDE.stopLossPct,WIDE.timeMs,WIDE.hold,WIDE.dayLossUsd,WIDE.stake,WIDE.tp2Pct,WIDE.splitOver],[5000,1000000,8,8,300000,2,61,61,16,60000]);
  assert.ok(TEST_BOOKS.every(b=>b.rules.timeMs===7200000),'the copies still show what holding longer does');assert.deepEqual([S.RULES.takeProfitPct,S.RULES.stopLossPct,S.RULES.timeMs],[20,8,600000],'real money keeps its own');
});
test('G2. three models of three makers, each with its own job; two may speak about a buy, and the Trader\'s word comes first',()=>{
  const all=[TRADER,ADVISOR,REVIEWER];assert.equal(new Set(all.map(v=>v.model.split('/')[0])).size,3);assert.equal(new Set(all.map(v=>v.name)).size,3);assert.deepEqual(VOTERS.map(v=>v.id),['trader','advisor']);
  const v=(a,b)=>tally([{who:'trader',yes:a},{who:'advisor',yes:b}]);assert.deepEqual([v(true,false).buy,v(false,true).buy,v(null,true).buy,v(null,false).buy,v(null,null).buy],[true,false,true,false,null]);assert.deepEqual([v(true,false).by,v(null,true).by,v(null,null).by],['trader','advisor',null]);
});
test('G3. a yes of the Trader is enough to buy; the numbers go out, the name and the address of the coin do not',async t=>{
  const w=world(t,{votes:['BUY','SKIP']});w.brain.can=true;await w.scan();assert.match(w.no(),/waiting for the Trader/);await w.sec();assert.equal(w.kinds('vote').length,2,'both at once');
  for(const b of w.kinds('vote')){const s=JSON.stringify(b);assert.ok(!s.includes(A)&&!s.includes('Evil'),'no text of the coin');assert.ok(!b.plugins);assert.match(s,/buys5min/);}
  await w.scan();await w.scan();assert.deepEqual(w.held(),[A]);assert.equal(w.kinds('vote').length,2,'one decision a coin');
});
test('G4. a no of the Trader: no buy for 5 minutes, then it may be asked again',async t=>{
  const w=world(t,{votes:['SKIP','BUY']});await w.sec(2);assert.match(w.no(),/the Trader said no/);await w.scan();await w.scan();assert.deepEqual(w.held(),[]);await w.sec(280);assert.equal(w.kinds('vote').length,2);await w.sec(20);assert.equal(w.kinds('vote').length,4);
});
test('G5. it never buys against a no, however many there were in a row (until 26 December the sixth coin was bought anyway)',async t=>{
  const px=Object.fromEntries(Array.from({length:9},(_,i)=>[id(i+20),9e-5])),w=world(t,{px,votes:['SKIP','SKIP']});await w.sec(11);
  const p=w.state.agent.picks;assert.equal(p.length,9);assert.ok(p.every(x=>x.buy===false&&x.anyway===undefined));for(let i=0;i<3;i++)await w.scan();assert.deepEqual(w.held(),[]);assert.equal(brainView(w.state).picks[0].say,'The Trader said no');
});
test('G6. nobody can be asked: the rules trade alone. No key, no money, both fail, or no answer within 15 seconds',async t=>{
  for(const o of [{key:''},{limit:0},{votes:Array(2).fill(Error('down'))},{votes:Array(2).fill(Object.assign(Error('x'),{status:404}))}]){const w=world(t,o);await w.sec(2);assert.equal(w.no(),null,JSON.stringify(o));await w.scan();await w.scan();assert.deepEqual(w.held(),[A]);}
  const s=world(t,{votes:Array(2).fill(new Promise(()=>{}))});await s.sec(2);assert.match(s.no(),/waiting/);await s.sec(16);assert.equal(s.no(),null);
});
test('G7. a model that is down does not stop the other, and rests; a refused key rests all of them',async t=>{
  const px=Object.fromEntries(Array.from({length:4},(_,i)=>[id(i+20),9e-5])),w=world(t,{px,votes:[Object.assign(Error('no such model'),{status:404}),'BUY']});await w.sec(4);
  const n=k=>w.kinds('vote').filter(b=>b.nth===k).length;assert.equal(n(1),4);assert.equal(n(0),1);assert.ok(w.state.agent.picks.every(p=>p.buy));assert.ok(!w.state.ai.off);
  const r=world(t,{px,votes:Array(2).fill(Object.assign(Error('key'),{status:401}))});await r.sec(6);assert.equal(r.kinds('vote').length,2);
});
test('G8. the vote holds a minute, also when the price ran up since, not when it fell',async t=>{
  const w=world(t);await w.sec();assert.equal(w.no(),null);w.px[A]*=1.12;assert.equal(w.no(),null,'a rise is the signal');w.px[A]*=.8;assert.match(w.no(),/price moved/);w.px[A]=9e-5;assert.equal(w.no(),null);w.add(61000);assert.match(w.no(),/waiting/);
});
test('G9. it asks only about a coin it could buy now: a jump, a free place, not one that just lost, not after the loss of the day',async t=>{
  const n=async f=>{const w=world(t);f(w);await w.sec(3);return w.kinds('vote').length;};
  assert.equal(await n(()=>{}),2);assert.equal(await n(w=>{w.ok=false;}),0);assert.equal(await n(w=>{w.people=19;}),0);assert.equal(await n(w=>{w.state.paper.daily=-61;}),0);assert.equal(await n(w=>{w.state.paper.last=A;}),0);
  assert.equal(await n(w=>{for(const k of [11,12,13]){const p={mint:id(k),cost:5,price:9e-5,qty:5e5,time:w.now()};if(!w.state.paper.pos)w.state.paper.pos=p;else (w.state.paper.more??=[]).push(p);}}),0);
});
test('G10. right after a buy nobody searches X or the web, and no word from there can sell the coin',async t=>{
  const w=world(t);await w.sec();await w.scan();await w.scan();assert.deepEqual(w.held(),[A]);await w.sec(12);assert.deepEqual(w.held(),[A]);assert.ok(w.kinds('watch').length>=2);assert.ok(w.sent.every(b=>!b.plugins&&!/x_search/.test(JSON.stringify(b))));assert.equal(typeof w.brain.warn,'undefined');
  w.state.agent.warned={[A]:w.now()};const again=createBrain({state:w.state,market:w.f});assert.equal(w.state.agent.warned,undefined,'an old warning is dropped');assert.equal(again.news(A),null);
});
test('G11. the Trader alone sells: its SELL is enough, and its HOLD keeps the coin whatever the Advisor would say',async t=>{
  const go=async watch=>{const w=world(t,{watch});await w.sec();await w.scan();await w.scan();await w.sec(12);return w;};
  const one=await go(['SELL','HOLD']);assert.deepEqual(one.held(),[]);assert.equal(one.state.paper.log.at(-1).reason,'the Trader said sell');assert.equal(one.state.team.rows[0].last.act,'SELL');
  const none=await go(['HOLD','SELL']);assert.deepEqual(none.held(),[A]);assert.ok(none.kinds('watch').every(b=>b.nth===0),'the Advisor is not asked');
});
test('G11b. a Trader that is down: the Advisor watches in its place and its SELL sells',async t=>{
  const w=world(t);await w.sec();await w.scan();await w.scan();w.watch=[Object.assign(Error('no such model'),{status:404}),'HOLD'];await w.sec(12);assert.deepEqual(w.held(),[A]);const n=k=>w.kinds('watch').filter(b=>b.nth===k).length;assert.ok(n(1)>=2,'looks '+n(1));assert.equal(n(0),1,'it rests');
  w.watch=[w.watch[0],'SELL'];await w.sec(7);assert.deepEqual(w.held(),[]);assert.equal(w.state.paper.log.at(-1).reason,'the Advisor said sell');
});
test('G12. without any AI the limits still sell: +8%, -8%, 5 minutes; at +8% a bigger coin sells half (TP1), a small one all',async t=>{
  for(const [px,k,late,why] of [[9e-5,1.081,0,'TP1'],[4e-5,1.081,0,'profit'],[9e-5,.915,0,'stop'],[9e-5,1,301000,'time'],[9e-5,1.07,0,null],[9e-5,.93,0,null]]){const w=world(t,{key:'',px:{[A]:px}});await w.scan();await w.scan();const p=w.state.paper.pos;assert.ok(p);p.time-=late;w.px[A]=p.price*k;assert.equal(await exitFromTrade(w.state.paper,w.f,A,()=>true,WIDE,true),why);assert.equal(!!w.state.paper.pos,why==='TP1'||why===null,'what is left at '+k);}
});
test('G13. the market says "no sudden jump" until the coin went up 15% within 2 minutes; without the setting it asks for none',async t=>{
  const real=Date.now;let now=real();Date.now=()=>now;t.after(()=>{Date.now=real;});let price=1e-4;
  const info=()=>({id:A,name:'c',decimals:6,mcap:price*1e9,usdPrice:price,liquidity:7000,graduatedAt:'2026-12-25T00:00:00Z',stats5m:{liquidityChange:0,numTraders:40,numNetBuyers:12},audit:{mintAuthorityDisabled:true,freezeAuthorityDisabled:true,topHoldersPercentage:20}});
  const pair=()=>({mint:A,cap:price*1e9,price,native:1e-6,at:now,fetchedAt:now,priceAt:now,priceAge:'known',dex:'pumpswap',pair:'P',liq:4e4,buys:60,sells:20,change:6,volume:9000});
  const make=jump=>createMarket({jump,ask:async()=>[info()],dex:async()=>[pair()],offer:async()=>({buy:{price:price*1.01},sell:{price:price*.99}})}),m=make(JUMP),free=make(undefined);
  const sec=async n=>{for(let i=0;i<n;i++){now+=1000;await m.round();await free.round();}};
  await sec(30);assert.equal(m.safetyOf(A).verdict,'no sudden jump');assert.equal(free.safetyOf(A).verdict,null);price*=1.1;await sec(15);assert.equal(m.safetyOf(A).verdict,'no sudden jump');price*=1.07;await sec(15);assert.equal(m.safetyOf(A).verdict,null);await sec(125);assert.equal(m.safetyOf(A).verdict,'no sudden jump','it is over');
});
test('G14. the AI account and the Pump account are put away with their trades, once; the count starts again; money, trades and the lock stay',()=>{
  const old=k=>({v:3,since:5,book:{...S.book(97),log:[{mint:k}]},picks:[],usd:.4}),state={paper:S.book(100),ai:{total:3,spent:0,log:[]},big:{v:2,since:50,first:20,aiFrom:1},brain:old(A),pump:old(B)};trade(state.paper,A,5,60);
  moveUp(state,100);assert.deepEqual(state.past.map(p=>p.key).sort(),['brain','pump']);assert.ok(!state.brain&&!state.pump);assert.deepEqual([state.big.since,state.big.first,state.big.aiFrom],[100,20,3]);assert.equal(state.paper.log.length,2);assert.equal(wideView(state).now.closed,0);
  const n=JSON.stringify(state);moveUp(state,200);assert.equal(JSON.stringify(state),n);for(let i=0;i<210;i++)trade(state.paper,A,20,1000+i*10);assert.equal(realGate(state,0).ok,false);
});
test('G15. the card: one name, both opinions, and which model was right once there are enough trades',async t=>{
  const w=world(t,{votes:['BUY','SKIP']});await w.sec();await w.scan();await w.scan();await w.sec();const v=brainView(w.state);assert.match(wideView(w.state).say,/^Ghost Dip: 0 of 200/);
  assert.deepEqual(v.picks[0].votes.map(x=>[x.who,x.yes]),[['Trader',true],['Advisor',false]]);assert.equal(v.picks[0].bought,true);assert.equal(v.picks[0].say,'The Trader said buy');assert.equal(v.models.length,2);assert.match(v.models[0].say,/Too early/);
  const now=Date.now();for(let i=0;i<50;i++){const good=i%2===0,at=now+i*1e4;w.state.agent.picks.push({mint:C,at,said:at+1,buy:true,votes:VOTERS.map((x,k)=>({who:x.id,yes:k===0?good:true,why:''}))});trade(w.state.paper,C,(good?10:-10)+i%3,at+100);}
  const m=brainView(w.state).models;assert.match(m[0].say,/clearly better/);assert.equal(m[0].yes.n,25);assert.equal(m[0].no.n,25);assert.equal(brainView({}),null);
});
test('G16. it is saved, and after a restart in the middle of a vote it goes on',async t=>{
  const w=world(t);w.brain.asked(A,9e-5);const s=JSON.parse(JSON.stringify(w.state)),again=createBrain({state:s,market:w.f});again.can=true;assert.equal(s.agent.picks.length,1);w.add(16000);assert.equal(again.news(A),null,'that vote never comes: the rules decide');w.add(61000);assert.match(again.news(A),/waiting/);assert.equal(again.next(),A,'asked again');
});
test('G17. what the decisions cost is in the bill of the day and in its limit',async t=>{
  const w=world(t);await w.sec();assert.ok(Math.abs(w.state.ai.spent-.00013)<1e-9);assert.ok(Math.abs(w.state.ai.total-.00013)<1e-9);assert.equal(w.state.team.buy.n,1);const v=teamView(w.state.team,{ai:w.state.ai});assert.equal(v.trader.buys.n,1);assert.equal(v.advisor.today.n,1);
});
test('G18. the worker runs one account on paper only, and the page speaks of one agent',()=>{
  const r=src('runner.mjs'),p=src('deskpage.mjs');assert.doesNotMatch(r,/pump\.mjs|brain\.book|pump\.book|createPump/);assert.match(r,/jump:JUMP/);assert.match(r,/news:mint=>brain\.news\(mint\)/);assert.match(r,/createBrain\(\{state,[^\n]*on:\(\)=>running&&!live&&!botOn/);
  assert.doesNotMatch(p,/AI account|Pump account|Your account/);assert.match(p,/id="widecard"[^\n]*>Ghost Dip</);assert.match(p,/id="widecard"[\s\S]*id="teamcard"[\s\S]*?<\/section>/);
  for(const f of ['serviceRules.mjs','RENDER.md','wide.mjs','team.mjs'])assert.doesNotMatch(src(f),/Pump account|the AI account/,f);assert.match(ruleOf('scan'),/15% or more in 2 minutes/);assert.match(ruleOf('ai'),/the Trader, alone decides each buy/i);
  for(const f of ['usdcbot.mjs','wallet.mjs','usdcdesk.mjs','lock.mjs'])assert.doesNotMatch(src(f),/brain|voters/);
});
test('G19. the journal says why it sold by the rules of that day',()=>{
  const state={paper:S.book(100),big:{v:3,since:1000,first:20}};trade(state.paper,A,5,10);trade(state.paper,B,5,500);trade(state.paper,C,5,2000);assert.deepEqual(learnView(state).journal.rows.map(r=>r.why),['5 minutes were over','2 hours were over','10 minutes were over']);
});
