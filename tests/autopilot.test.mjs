// Autopilot of the AI team: look at the finished trades, write a short plan, use it, check it, plan again. Paper only, advice only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createTeam,teamView} from '../team.mjs';
import {SKILLS,EVERY,A_DAY,factsOf,readPlan,planDue} from '../autopilot.mjs';
import {learnView} from '../learn.mjs';
import {goalsView} from '../goals.mjs';
import {createFeed} from '../feed.mjs';
import {aiDay} from '../roles.mjs';
import {b58encode} from '../pumplogs.mjs';
const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),id=n=>b58encode(Buffer.alloc(32,n)),tickle=()=>new Promise(r=>setTimeout(r,5));
const reply=(o,cost=.004)=>({ok:true,json:async()=>({usage:{cost,prompt_tokens:9,completion_tokens:9},choices:[{finish_reason:'stop',message:{content:JSON.stringify(o)}}]})});
const T=Date.now(),row=(i,pct,over={})=>({mint:id(i+1),at:T-36e5+i*1000,price:1,start:{capUsd:9000+i,differentBuyers30s:pct>0?20:9},grok:{like:pct>0,x:{found:'NONE'}},done:{at:T-3e5+i,pct,move:pct,why:pct>0?'profit':'stop'},lesson:'L'+i,looks:2,...over});
const rows=n=>Array.from({length:n},(_,i)=>row(i,i%3?-9:18));
const PLAN={plan:['Avoid coins with fewer than 12 different buyers','Say SELL when sells pass buys'],why:'Winners had more buyers'};
const make=(over={})=>{const o={t:T,pos:[],sent:[],keys:[],ai:{spent:0,total:0,log:[],limit:5,day:aiDay()},st:{rows:rows(EVERY)},key:'k',...over};
  const isPlan=b=>/Autopilot/.test(b.messages[0].content);
  o.team=createTeam({st:o.st,ai:o.ai,key:()=>o.key,held:()=>o.pos,sold:r=>o.done?.[r.mint]??null,facts:()=>({price:o.price??1,name:'C',start:{},now:{}}),answered:(ok,k)=>o.keys.push([ok,k]),now:()=>o.t,
    api:async(u,q)=>{const b=JSON.parse(q.body);o.sent.push(b);if(o.api)return o.api(b,isPlan(b));return isPlan(b)?reply(o.plan??PLAN):b.model.includes('grok')?reply({verdict:'LIKE',score:60,why:'ok',x:'NONE'}):reply({act:o.act??'HOLD',why:'w',lesson:'z'},.00001);}});
  o.plans=()=>o.sent.filter(isPlan);o.go=async(ms=1000)=>{o.t+=ms;o.team.turn();await tickle();};return o;};

test('A1. after enough finished trades Grok writes a plan from the counted numbers, without a search, and it is saved',async()=>{
  const few=make({st:{rows:rows(EVERY-1)}});await few.go();assert.equal(few.plans().length,0);
  const o=make();await o.go();assert.equal(o.plans().length,1);const b=o.plans()[0];assert.ok(!b.plugins);assert.match(b.model,/grok/);assert.match(b.messages[1].content,/"averagePct"/);
  assert.deepEqual(o.st.plan.list,PLAN.plan);assert.equal(o.st.plan.v,1);assert.equal(o.st.plan.seen,EVERY);assert.equal(o.ai.pending,null);assert.ok(o.ai.spent>=.004);
  await o.go();assert.equal(o.plans().length,1,'not again before new trades are finished');
});
test('A2. both models get their skills and the plan in the next questions, and each trade says which plan it was judged with',async()=>{
  const o=make();await o.go();o.pos=[{mint:id(200),time:o.t,price:1,tp:20,sl:8}];await o.go();await o.go(6000);
  const g=o.sent.find(b=>b.messages[1].content.includes(id(200))),d=o.sent.filter(b=>/HOLD/.test(b.messages[0].content)).at(-1);
  for(const [b,skills] of [[g,SKILLS.analyst],[d,SKILLS.watcher]]){assert.ok(b);for(const s of skills)assert.ok(b.messages[0].content.includes(s));assert.match(b.messages[1].content,/Avoid coins with fewer than 12/);}
  assert.equal(o.st.rows.at(-1).plan,1);
});
test('A3. it plans again after new trades, sees how the last plan did, and stops at the day\'s number of plans',async()=>{
  const o=make();await o.go();let n=EVERY;
  for(let k=0;k<A_DAY+2;k++){for(let i=0;i<EVERY;i++)o.st.rows.push(row(n++,5,{plan:o.st.plan.v}));await o.go();}
  assert.equal(o.plans().length,A_DAY);assert.equal(o.st.plan.v,A_DAY);assert.match(o.plans()[1].messages[1].content,/"lastPlan"/);
  o.st.plan.day='yesterday';await o.go();assert.equal(o.plans().length,A_DAY+1);
});
test('A4. a plan is only words: long, strange or empty answers are cut or refused and the old plan stays',async()=>{
  assert.equal(readPlan(null),null);assert.equal(readPlan({plan:'x'}),null);assert.equal(readPlan({plan:[1,'']}),null);
  const p=readPlan({plan:Array(9).fill('a\u202e '+'b'.repeat(400)),why:5});assert.equal(p.list.length,1,'the same line once');assert.ok(p.list[0].length<=120&&!p.list[0].includes('\u202e'));
  const o=make({plan:{plan:[]}});await o.go();assert.equal(o.st.plan.v,0);assert.deepEqual(o.st.plan.list,[]);await o.go();assert.equal(o.plans().length,1,'no second paid try on the same trades');
});
test('A5. an open trade comes before planning, and nothing is planned near the day limit or without a key',async()=>{
  const o=make();o.pos=[{mint:id(201),time:o.t,price:1}];await o.go();assert.equal(o.plans().length,0);await o.go();assert.equal(o.plans().length,1,'a trade that is only being watched does not stop it');
  for(const x of [{key:''},{ai:{spent:4.5,total:5,log:[],limit:5,day:aiDay()}}]){const q=make(x);await q.go();assert.equal(q.plans().length,0);}
});
test('A6. the numbers are counted by code: averages, groups and late opinions left out',()=>{
  const f=factsOf([...rows(12),row(40,50,{done:undefined})]);assert.equal(f.finished,12);assert.equal(f.won,4);assert.equal(f.averagePct,0);assert.equal(f.winners.differentBuyers30s,20);assert.equal(f.losers.differentBuyers30s,9);assert.ok(JSON.stringify(f).length<9000);
  assert.equal(planDue({rows:rows(EVERY)},'d'),true);
});
test('A7. the desk shows the plan; no file of the team can place an order or change a buy rule',async()=>{
  const o=make();await o.go();const v=teamView(o.st,{ai:o.ai});assert.deepEqual(v.plan.list,PLAN.plan);assert.equal(v.plan.v,1);assert.equal(teamView({},{ai:o.ai}).plan.every,EVERY);
  assert.doesNotMatch(src('autopilot.mjs'),/^import|fetch\(|state\./m);
});
// What the independent review found in the team.
test('B1. a SELL at the real sale price is no better than the sale: both count the same selling cost',async()=>{
  const o=make({st:{},act:'SELL',price:1.1});o.pos=[{mint:id(1),time:o.t,price:1}];await o.go();await o.go(6000);assert.equal(o.st.rows[0].sell.move,8.9);
});
test('B2. the key that was asked is the key that is judged, also when a new one was typed meanwhile',async()=>{
  const o=make({st:{}});o.api=()=>{o.key='new';return {ok:false,status:401};};o.pos=[{mint:id(1),time:o.t,price:1}];await o.go();assert.deepEqual(o.keys[0],[false,'k']);
});
test('B3. the day limit holds: no question that could pass it',async()=>{
  const o=make({st:{},ai:{spent:4.96,total:5,log:[],limit:5,day:aiDay()}});o.pos=[{mint:id(1),time:o.t,price:1}];await o.go();assert.equal(o.sent.filter(b=>b.model.includes('grok')).length,0);
  const p=make({st:{},ai:{spent:4,total:5,log:[],limit:5,day:aiDay()}});p.api=b=>b.model.includes('grok')?new Promise(()=>{}):reply({act:'HOLD'},0);p.pos=[{mint:id(1),time:p.t,price:1}];p.pending=(await p.go(),p.ai.pending);assert.equal(p.pending.role,'analyst');p.ai.spent=4.94;const n=p.sent.filter(b=>b.model.includes('deepseek')).length;await p.go(16000);assert.equal(p.sent.filter(b=>b.model.includes('deepseek')).length,n,'5 cents are kept for the open call');
});
test('B4. an opinion that came long after the buy or after the sale is shown but not counted',()=>{
  const v=teamView({rows:[row(1,10),row(2,10,{grok:{like:true,late:true}})]},{ai:{day:'d',limit:5}});assert.equal(v.analyst.like.n,1);
});
test('B5. "no clear answer" is not a refusal in What we learned',()=>{
  const buy={mode:'paper',side:'buy',mint:id(3),time:T,price:1,qty:1,fee:0},sell={...buy,side:'sell',time:T+1000},b={cash:1,log:[buy,sell]};
  assert.equal(learnView({paper:b,rules:b,ai:{log:[{mint:id(3),at:T,pass:false,cut:true}]}}).learned.refused,null);
});
test('B6. "no new coins" stays on the desk while the silent link is opened again and again',()=>{
  const real=Date.now;let t=T;Date.now=()=>t;try{const f=createFeed();f.setLink('portal',true);let said=0,all=0;for(let i=0;i<120;i++){t+=5000;if(i%13===12){f.setLink('portal',false);f.setLink('portal',true);}if(i>40){all++;if(f.noNewCoins(t))said++;}}assert.ok(said/all>.7,said+' of '+all);}finally{Date.now=real;}
});
test('B7. with the team the goal card does not say that nothing is added without the AI',()=>{
  assert.match(src('runner.mjs'),/aiUsed:paid&&!besideNow\(\)/);assert.doesNotMatch(JSON.stringify(goalsView({running:true,aiFrom:null,aiUsed:false,asked:0,closes:0,net:0,times:[]})),/Nothing is added/);
});
test('B8. in team mode the desk does not call the paper account AI-gated or show an old refusal',()=>{
  const p=src('deskpage.mjs');assert.match(p,/s\.team\?'Paper account: ':'Rules\+AI: '/);assert.match(p,/rk=!s\.team&&/);assert.match(p,/jr=s\.team\?null/);
});
// What the second review found.
test('C1. an X search without an answer switches X off for an hour, also after a restart in the middle',async()=>{
  const o=make({st:{},api:async()=>{throw Error('timeout');}});o.pos=[{mint:id(1),time:o.t,price:1}];await o.go();assert.equal(o.st.xDear,o.t+36e5);
  const r=make({st:{},ai:{spent:0,total:0,log:[],limit:5,day:aiDay(),pending:{at:T-1e6,mint:id(9),role:'analyst',x:true}}});assert.equal(r.st.xDear,r.t+36e5);
  const w=make({st:{},api:async()=>({ok:false,status:429})});w.pos=[{mint:id(1),time:w.t,price:1}];await w.go();assert.equal(w.st.xDear,undefined,'a refusal costs nothing');
});
test('C2. a plan is judged by the opinions made with it, never by trades that were bought before it',async()=>{
  const st={plan:{v:1,list:['a'],why:'',at:T,upTo:T,seen:0,today:0},rows:[row(1,10,{plan:1}),row(2,-9,{plan:1,grok:{like:false}}),row(3,30,{plan:1,grok:{like:true,late:true}})]};
  const v=teamView(st,{ai:{day:'d',limit:5}}).plan.after;assert.deepEqual([v.liked.trades,v.liked.averagePct,v.avoided.averagePct],[1,10,-9]);
  const o=make();await o.go();o.pos=[{mint:id(210),time:o.st.plan.at-5000,price:1}];await o.go();assert.equal(o.st.rows.at(-1).plan,undefined);assert.ok(!o.sent.at(-1).messages[1].content.includes('"plan"'));
});
test('C3. an opinion on X from after the crash teaches nothing, also when the sale came during the call',async()=>{
  assert.equal(factsOf([row(1,-50,{grok:{like:false,late:true,x:{found:'WARNING'}}})]).onX.WARNING.trades,0);
  const o=make({st:{}});let end;o.api=()=>new Promise(r=>{end=()=>r(reply({verdict:'AVOID',x:'WARNING'}));});o.pos=[{mint:id(1),time:o.t,price:1}];await o.go();o.done={[id(1)]:{at:o.t,pct:-50,move:-50,why:'stop'}};o.pos=[];await o.go();end();await tickle();assert.equal(o.st.rows[0].grok.late,true);
});
test('C4. a refused plan costs no turn; trades that end during the call wait for the next plan',async()=>{
  const o=make({api:async()=>({ok:false,status:429})});await o.go();assert.equal(o.st.plan,undefined);
  const p=make();let end;p.api=()=>new Promise(r=>{end=()=>r(reply(PLAN));});await p.go();for(let i=0;i<8;i++)p.st.rows.push(row(50+i,5,{done:{at:p.t+i+1,pct:5,move:5,why:'profit'},lesson:'x'}));end();await tickle();assert.equal(teamView(p.st,{ai:p.ai}).plan.since,8);
});
test('C5. a plan is not counted as a coin, and is not booked like the dearest X search when it gets no answer',async()=>{
  const o=make();await o.go();assert.equal(o.st.grok.n,0);assert.ok(o.st.grok.usd>0);
  const p=make({api:async()=>{throw Error('timeout');}});await p.go();assert.equal(p.ai.pending,null);assert.ok(p.ai.spent>0&&p.ai.spent<=.05,'not the $0.25 of a search: '+p.ai.spent);
});
test('C6. the journal gives a trade no answer that came after its sale',()=>{
  const buy={mode:'paper',side:'buy',mint:id(3),time:T,price:1,qty:1,fee:0},b={cash:1,log:[buy,{...buy,side:'sell',time:T+5000}]};
  assert.deepEqual(learnView({paper:b,ai:{log:[{mint:id(3),at:T-1,pass:true,cost:0},{mint:id(3),at:T+20000,pass:false,cost:0}]}}).journal.rows[0].ai,{yes:1,no:0,cost:0});
});
