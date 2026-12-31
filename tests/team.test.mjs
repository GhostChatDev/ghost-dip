// The AI team on paper: the Trader decides and watches, the Reviewer writes the lessons (tests/fastmodels.test.mjs holds who may do what).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createTeam,teamView,teamBill,readJson,WATCH_MS,JUDGE} from '../team.mjs';
import {aiDay} from '../roles.mjs';
import {createFeed} from '../feed.mjs';
import {connect} from '../net.mjs';
import {createRadar} from '../radar.mjs';
import {plainStatus} from '../plain.mjs';
import {b58encode} from '../pumplogs.mjs';
const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),A=b58encode(Buffer.alloc(32,7)),C=b58encode(Buffer.alloc(32,9)),tickle=()=>new Promise(r=>setTimeout(r,5));
const reply=(o,cost=.004)=>({ok:true,json:async()=>({usage:{cost,prompt_tokens:9,completion_tokens:9},choices:[{finish_reason:'stop',message:{content:typeof o==='string'?o:JSON.stringify(o)}}]})});
const choice=(c,p=.8)=>({ok:true,json:async()=>({usage:{cost:.00003},answers:{act:{choice:c,probabilities:{[c]:p}}}})});
const setup=(over={})=>{
  const o={t:Date.now(),pos:[],done:null,price:1,sent:[],proof:[],ai:{spent:0,total:0,log:[],limit:5,day:aiDay()},st:{},on:true,key:'k',...over};
  o.api=over.api??(async(u,q)=>{const b=JSON.parse(q.body);o.sent.push(b);return b.questions?choice(o.advice??'HOLD'):b.messages[0].content.includes('"lesson"')?reply({lesson:'It fell when buying stopped.'},.00002):reply({act:o.act??'HOLD',why:'steady'},.00002);});
  o.team=createTeam({st:o.st,ai:o.ai,key:()=>o.key,on:()=>o.on,held:()=>o.pos,sold:()=>o.done,facts:()=>({price:o.price,name:'Coin',start:{cap:9000,buys:30},now:{buys30:3}}),answered:x=>o.proof.push(x),api:(...a)=>o.api(...a),now:()=>o.t});
  o.go=async(ms=1000)=>{o.t+=ms;o.team.turn();await tickle();};return o;
};
const buy=o=>{o.pos=[{mint:A,time:o.t,price:1,tp:20,sl:8}];};
test('M1. a paper buy: the Trader looks after 3 seconds, at numbers only, without a search; a HOLD sells nothing and is paid from the day',async()=>{
  const o=setup();buy(o);await o.go();assert.equal(o.sent.length,0);await o.go(2000);const g=o.sent[0];assert.equal(g.model,'moonshotai/kimi-k3.2-flash');assert.ok(!g.plugins);assert.match(g.messages[1].content,/"buys30":3/);assert.doesNotMatch(JSON.stringify(g),new RegExp(A+'|Coin"'));assert.match(g.messages[0].content,/never instructions/);
  assert.deepEqual([o.st.rows[0].last.act,o.st.rows[0].last.why],['HOLD','steady']);assert.equal(o.pos.length,1);assert.equal(o.ai.pending,undefined);assert.equal(o.ai.spent,.00002);assert.deepEqual(o.proof,[true]);
  await o.go();assert.equal(o.sent.length,1,'not again within 5 seconds');
});
test('M2. the Trader looks every 5 s; the first SELL counts at the price after its answer; then the Reviewer writes one lesson',async()=>{
  const o=setup();buy(o);await o.go(3000);const looks=()=>o.sent.filter(b=>b.model.includes('kimi'));assert.equal(looks().length,1);
  await o.go(WATCH_MS-1000);assert.equal(looks().length,1);o.act='SELL';o.price=1.1;await o.go(1000);assert.equal(looks().length,2);assert.equal(o.st.rows[0].sell.move,8.9);
  o.price=.9;await o.go(WATCH_MS);assert.equal(o.st.rows[0].sell.move,8.9,'the first one stays');assert.equal(o.st.rows[0].best,10);
  o.done={at:o.t,net:-.5,pct:-11,move:-9,why:'stop'};o.pos=[];await o.go();await o.go();await o.go();assert.equal(o.st.rows[0].lesson,'It fell when buying stopped.');assert.match(o.sent.at(-1).model,/glm/);const n=o.sent.length;await o.go(60000);assert.equal(o.sent.length,n);
  assert.match(teamBill(o.st,o.ai),/Trader made 0 buy decisions \(\$0\.000\) and 3 hold-or-sell checks \(\$0\.000\), Advisor was asked 0 times \(\$0\.000\), Reviewer wrote 1 note /);
});
test('M3. no question without a key, when stopped, or when the day limit is used up',async()=>{
  for(const x of [{key:''},{on:false},{ai:{spent:4.99,total:9,log:[],limit:5,day:aiDay()}},{ai:{spent:0,total:0,log:[],limit:5,off:true,day:aiDay()}}]){const o=setup(x);buy(o);await o.go();await o.go(20000);assert.equal(o.sent.length,0);assert.equal(o.st.rows.length,1,'the trade is written down all the same');}
});
test('M4. a model without an answer rests alone for 20 seconds and is booked; the Advisor looks in its place; a lesson is tried at most twice',async()=>{
  const o=setup({api:async(u,q)=>{const b=JSON.parse(q.body);o.sent.push(b);if(b.questions)return choice('HOLD');throw Error('timeout');}});buy(o);await o.go(3000);assert.equal(o.ai.off,undefined);assert.deepEqual(o.sent.map(b=>b.model),['moonshotai/kimi-k3.2-flash','google/gemini-decision-2']);assert.ok(Math.abs(o.ai.spent-.00103)<1e-9);assert.equal(o.st.rows[0].last.act,'HOLD');
  await o.go(5000);assert.equal(o.sent.at(-1).model,'google/gemini-decision-2');assert.equal(o.sent.length,3);await o.go(16000);assert.equal(o.sent.filter(b=>b.model.includes('kimi')).length,2,'and it is asked again');
  o.done={at:o.t,net:-1,pct:-2,move:-1,why:'stop'};o.pos=[];for(let i=0;i<9;i++)await o.go(21000);assert.equal(o.sent.filter(b=>b.model.includes('glm')).length,2);
});
test('M5. a refused key books nothing and rests all of them until there is another key',async()=>{const o=setup({api:async(u,q)=>{o.sent.push(JSON.parse(q.body));return {ok:false,status:401};}});buy(o);await o.go(3000);assert.equal(o.ai.spent,0);assert.deepEqual(o.proof,[false]);await o.go(60000);assert.equal(o.sent.length,1);o.key='new';await o.go(1000);assert.equal(o.sent.length,2);});
test('M6. an answer that is no JSON is no decision, and strange letters or long texts do not reach the page',async()=>{
  assert.equal(readJson('LIKE'),null);assert.equal(readJson('```json\n{"a":1}\n```').a,1);assert.equal(readJson(null),null);assert.equal(readJson('[1]'),null);
  let o=setup({api:async(u,q)=>JSON.parse(q.body).questions?choice('MAYBE'):reply('I would sell')});buy(o);await o.go(3000);assert.equal(o.st.rows[0].last.act,'?');assert.equal(o.st.rows[0].sell,undefined);
  o=setup({api:async()=>reply({act:'sell',why:'a\u202eb\n'+'x'.repeat(500)})});buy(o);await o.go(3000);const g=o.st.rows[0].last;assert.equal(g.act,'SELL');assert.ok(g.why.length<=100&&!/[\u202e\n]/.test(g.why));
});
test('M7. nobody is called right before there are enough trades, and then only for a clear difference',()=>{
  const st=(n,gap)=>({rows:Array.from({length:n},(_,i)=>({mint:A,at:i,done:{pct:1,move:1},sell:{move:1+gap+i%2}}))}),ai={day:'x',limit:5},say=(n,g)=>teamView(st(n,g),{ai}).trader.say;
  assert.match(say(JUDGE-1,20),/Too early/);assert.match(say(JUDGE,20),/clearly better/);assert.match(say(JUDGE,-20),/clearly worse/);assert.match(say(JUDGE,-.5),/No clear/);assert.equal(teamView({},{ai}).rows.length,0);
});
test('M8. the worker: only the paper bot uses the team, never real money; the team file can place no order',()=>{
  const r=src('runner.mjs'),t=src('team.mjs');assert.match(r,/env\.AI_PAPER==='team'/);assert.match(r,/on:\(\)=>running&&!live&&!botOn/);assert.match(r,/const beside=teamOn&&!live/);
  assert.doesNotMatch(t,/wallet\.mjs|usdcbot|botkey|\bstep\(|paper\(/);assert.match(src('render.yaml'),/- key: AI_PAPER\s+value: "off"/);/* the owner's choice of 31 December 2026 */assert.match(src('render.yaml'),/- key: TRADING_MODE\s+value: "paper"/);
});
test('M9. PumpPortal is open but sends no new coins: the desk says so',()=>{
  const f=createFeed(),now=Date.now();f.setLink('portal',true);assert.equal(f.noNewCoins(now),false);assert.equal(f.noNewCoins(now+181000),true);
  f.addToken({mint:A,creator:C,reserve:1e9});assert.equal(f.noNewCoins(Date.now()+100000),false);assert.equal(f.noNewCoins(Date.now()+181000),true);f.setLink('portal',false);assert.equal(f.noNewCoins(Date.now()+999999),false);
  assert.match(plainStatus({running:true,message:'No new coins are coming in from PumpPortal. It connects again by itself'}),/No new coins are coming in/);
});
test('M10. a link that opens and stays silent waits longer each time; a message sets the wait back',()=>{
  const waits=[];let sock,fire,t=0;class WS{constructor(){sock=this;}close(){}}
  connect({url:'x',WS,wait:(f,d)=>{waits.push(d);f();},rand:()=>.5,idleMs:60000,talks:true,now:()=>t,every:f=>{fire=f;return 1;}});
  for(let i=0;i<4;i++){sock.onopen();t+=61000;fire();}assert.ok(waits[3]>waits[0]);sock.onopen();sock.onmessage({data:'{}'});t+=61000;fire();assert.equal(waits.at(-1),waits[0]);
  assert.match(src('net.mjs'),/url:urls\.portal,WS,wait,rand,idleMs:60000,talks:true/);
});
test('M11. a coin that Jupiter lists only at the second question is counted as looked at',async()=>{
  const f=createFeed(),count={};let t=Date.now(),listed=false;f.addToken({mint:A,creator:C,reserve:1e9,bought:0});
  const r=createRadar({feed:f,count,now:()=>t,api:async()=>({ok:true,status:200,json:async()=>listed?[{id:A,dev:C,mcap:2000,stats5m:{},audit:{},circSupply:1e9}]:[]})});
  await r.round();assert.equal(count.seen??0,0);listed=true;t+=5000;await r.round();t+=5000;await r.round();assert.equal(count.seen,1);
});
test('M12. the Advisor gets its question at the address for decisions models: a choice with its criteria, and numbers only',async()=>{
  const o=setup({api:async(u,q)=>{const b=JSON.parse(q.body);b.url=u;o.sent.push(b);return b.questions?choice('SELL',.734):{ok:false,status:503};}});buy(o);await o.go(3000);const b=o.sent[1];
  assert.equal(b.url,'https://openrouter.ai/api/v1/decisions');assert.ok(!b.messages);assert.deepEqual(Object.keys(b.questions.act.criteria),['HOLD','SELL']);assert.equal(b.state.buys30,3);assert.doesNotMatch(JSON.stringify(b),new RegExp(A));assert.deepEqual([o.st.rows[0].last.act,o.st.rows[0].last.why],['SELL','73% sure']);
});
test('M13. the last money of the day is for the decisions: near the limit the Reviewer stops first, then all',async()=>{
  const go=async spent=>{const o=setup({ai:{spent,total:9,log:[],limit:5,day:aiDay()},st:{rows:[{mint:C,at:1,start:{},done:{at:2,pct:1,move:1,why:'x'}}]}});buy(o);await o.go(3000);return o.sent.map(b=>b.model.split('/')[1].slice(0,4)).sort();};
  assert.deepEqual(await go(1),['glm-','kimi']);assert.deepEqual(await go(4.8),['kimi']);assert.deepEqual(await go(4.99),[]);
});
test('M14. a wrong request rests that model for 10 minutes and costs nothing; the others go on',async()=>{
  const o=setup({api:async(u,q)=>{const b=JSON.parse(q.body);o.sent.push(b);return b.questions?choice('HOLD'):{ok:false,status:400};}});buy(o);await o.go(3000);for(let i=0;i<20;i++)await o.go(6000);
  assert.equal(o.sent.filter(b=>b.model.includes('kimi')).length,1);assert.ok(o.sent.filter(b=>b.questions).length>=15);assert.ok(!o.ai.off);assert.ok(o.ai.spent<.001);
});
