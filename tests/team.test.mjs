// The AI team on paper: the rules buy at once, Grok researches, DeepSeek watches. Advice only.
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
const setup=(over={})=>{
  const o={t:Date.now(),pos:[],done:null,price:1,sent:[],proof:[],ai:{spent:0,total:0,log:[],limit:5,day:aiDay()},st:{},on:true,key:'k',...over};
  o.api=over.api??(async(u,q)=>{const b=JSON.parse(q.body);o.sent.push(b);return b.model.includes('grok')?reply({verdict:'AVOID',score:20,why:'Few wallets'}):b.messages[0].content.includes('lesson')?reply({lesson:'It fell when buying stopped.'},.00002):reply({act:o.act??'HOLD',why:'steady'},.00002);});
  o.team=createTeam({st:o.st,ai:o.ai,key:()=>o.key,on:()=>o.on,held:()=>o.pos,sold:()=>o.done,facts:()=>({price:o.price,name:'Coin',start:{cap:9000,buys:30},now:{buys30:3}}),answered:x=>o.proof.push(x),api:(...a)=>o.api(...a),now:()=>o.t});
  o.go=async(ms=1000)=>{o.t+=ms;o.team.turn();await tickle();};return o;
};
const buy=o=>{o.pos=[{mint:A,time:o.t,price:1,tp:20,sl:8}];};
test('M1. a paper buy: Grok gets the numbers, the name and one web search; its no is saved and sells nothing',async()=>{
  const o=setup();buy(o);await o.go();const g=o.sent[0];assert.equal(g.model,'x-ai/grok-4.7');assert.equal(g.plugins[0].id,'web');assert.match(g.messages[1].content,/"cap":9000/);assert.match(g.messages[0].content,/untrusted data/);
  assert.deepEqual([o.st.rows[0].grok.like,o.st.rows[0].grok.score],[false,20]);assert.equal(o.pos.length,1);assert.equal(o.ai.log[0].pass,false);assert.equal(o.ai.pending,null);assert.equal(o.ai.spent,.004);assert.deepEqual(o.proof,[true]);
  await o.go();assert.equal(o.sent.filter(b=>b.model.includes('grok')).length,1,'one question a coin');
});
test('M2. DeepSeek looks every 15 s, without a search; the first SELL counts at the price after its answer; then it writes one lesson',async()=>{
  const o=setup();buy(o);await o.go();await o.go(5000);const deep=()=>o.sent.filter(b=>b.model.includes('deepseek'));assert.equal(deep().length,1);assert.ok(!deep()[0].plugins);
  await o.go(WATCH_MS-1000);assert.equal(deep().length,1);o.act='SELL';o.price=1.1;await o.go(1000);assert.equal(deep().length,2);assert.equal(o.st.rows[0].sell.move,8.9);
  o.price=.9;await o.go(WATCH_MS);assert.equal(o.st.rows[0].sell.move,8.9,'the first one stays');assert.equal(o.st.rows[0].best,10);
  o.done={at:o.t,net:-.5,pct:-11,move:-9,why:'stop'};o.pos=[];await o.go();await o.go();await o.go();assert.equal(o.st.rows[0].lesson,'It fell when buying stopped.');const n=o.sent.length;await o.go(60000);assert.equal(o.sent.length,n);
  assert.match(teamBill(o.st,o.ai),/News looked at 1 coin \(\$0\.004\), Watcher made 4 quick checks/);
});
test('M3. no question without a key, when stopped, or when the day limit is used up',async()=>{
  for(const x of [{key:''},{on:false},{ai:{spent:4.99,total:9,log:[],limit:5,day:aiDay()}},{ai:{spent:0,total:0,log:[],limit:5,off:true,day:aiDay()}}]){const o=setup(x);buy(o);await o.go();await o.go(20000);assert.equal(o.sent.length,0);assert.equal(o.st.rows.length,1,'the trade is written down all the same');}
});
test('M4. a failed Grok call rests Grok alone, is asked at most twice and is booked at its worst case; a failed DeepSeek call waits a minute',async()=>{
  const o=setup({api:async()=>{throw Error('timeout');}});buy(o);await o.go();assert.equal(o.ai.off,undefined);assert.equal(o.ai.pending,null);assert.ok(o.ai.spent>=.05);assert.ok(o.proof.includes(false)); // it rested the whole AI until the review of 2026-12-25
  let n=0;const d=setup({api:async(u,q)=>{const b=JSON.parse(q.body);if(b.model.includes('grok'))return reply({verdict:'LIKE'});n++;throw Error('timeout');}});buy(d);await d.go();await d.go(5000);assert.equal(n,1);assert.equal(d.ai.off,undefined);await d.go(30000);assert.equal(n,1);await d.go(31000);assert.equal(n,2);assert.ok(Math.abs(d.ai.spent-.006)<1e-9);
});
test('M5. a refused key books nothing',async()=>{const o=setup({api:async()=>({ok:false,status:401})});buy(o);await o.go();assert.equal(o.ai.spent,0);assert.equal(o.ai.pending,null);assert.equal(o.ai.wait.status,401);});
test('M6. an answer that is no JSON is no opinion, and strange letters or long texts do not reach the page',async()=>{
  assert.equal(readJson('LIKE'),null);assert.equal(readJson('```json\n{"a":1}\n```').a,1);assert.equal(readJson(null),null);assert.equal(readJson('[1]'),null);
  let o=setup({api:async()=>reply('I like it')});buy(o);await o.go();assert.equal(o.st.rows[0].grok.like,null);assert.equal(o.ai.log[0].cut,true);
  o=setup({api:async()=>reply({verdict:'like',score:900,why:'a\u202eb\n'+'x'.repeat(500)})});buy(o);await o.go();const g=o.st.rows[0].grok;assert.equal(g.like,true);assert.equal(g.score,100);assert.ok(g.why.length<=140&&!/[\u202e\n]/.test(g.why));
});
test('M7. nobody is called right before there are enough trades, and then only for a clear difference',()=>{
  const row=(like,pct,i)=>({mint:A,at:i,grok:{like},done:{pct,move:pct},sell:{move:pct+5+i%2}}),st=(n,gap)=>({rows:Array.from({length:n*2},(_,i)=>row(i<n,(i<n?gap:0)+i%3,i))}),ai={day:'x',limit:5};
  assert.match(teamView(st(JUDGE-1,20),{ai}).analyst.say,/Too early/);assert.match(teamView(st(JUDGE,20),{ai}).analyst.say,/clearly better/);assert.match(teamView(st(JUDGE,-20),{ai}).analyst.say,/clearly worse/);assert.match(teamView(st(JUDGE,0),{ai}).analyst.say,/No clear/);
  assert.match(teamView(st(JUDGE,0),{ai}).watcher.say,/clearly better/);assert.equal(teamView({},{ai}).rows.length,0);
});
test('M8. the worker: only the paper bot uses the team, never real money; the team file can place no order',()=>{
  const r=src('runner.mjs'),t=src('team.mjs');assert.match(r,/env\.AI_PAPER==='team'/);assert.match(r,/on:\(\)=>running&&!live&&!botOn/);assert.match(r,/const beside=teamOn&&!live/);
  assert.doesNotMatch(t,/wallet\.mjs|usdcbot|botkey|\bstep\(|paper\(/);assert.match(src('render.yaml'),/- key: AI_PAPER\s+value: "team"/);assert.match(src('render.yaml'),/- key: TRADING_MODE\s+value: "paper"/);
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
test('M12. Grok looks the coin up on X by its exact address, only new posts, and what it found is saved apart from its opinion',async()=>{
  const o=setup({api:async(u,q)=>{const b=JSON.parse(q.body);o.sent.push(b);return reply({verdict:'LIKE',score:70,why:'Steady buying',x:'POSTS',xWhy:'Several real accounts post the address'},.06);}});buy(o);await o.go();
  const b=o.sent[0],p=b.plugins[0];assert.equal(p.id,'web');assert.equal(p.engine,'native');assert.ok(o.t-Date.parse(p.x_search.from_date)<=2*864e5&&/^\d{4}-\d\d-\d\d$/.test(p.x_search.from_date));
  assert.match(b.messages[0].content,/one X search.*exact address/i);assert.match(b.messages[0].content,/same name/i);
  assert.deepEqual(o.st.rows[0].grok.x,{found:'POSTS',why:'Several real accounts post the address'});assert.equal(teamView(o.st,{ai:o.ai}).rows[0].analyst.x.found,'POSTS');
});
test('M13. X is dear: no X search after one that cost too much, or near the day limit; then the cheap web search is used and X is "not looked at"',async()=>{
  const eng=async over=>{const o=setup(over);buy(o);await o.go();return [o.sent[0].plugins[0].engine,o.st.rows[0].grok.x.found];};
  assert.deepEqual(await eng({ai:{spent:4.2,total:9,log:[],limit:5,day:aiDay()}}),['parallel','OFF']);
  assert.deepEqual(await eng({st:{xDear:Date.now()+9e5}}),['parallel','OFF']);
  const o=setup({api:async(u,q)=>{const b=JSON.parse(q.body);o.sent.push(b);return b.model.includes('grok')?reply({verdict:'LIKE',x:'NONE'},.4):reply({act:'HOLD'},0);}});buy(o);await o.go();assert.equal(o.st.xDear,o.t+36e5);assert.equal(o.st.rows[0].grok.x.found,'NONE');
  o.pos=[{mint:C,time:o.t,price:1}];await o.go();assert.equal(o.sent.filter(b=>b.model.includes('grok')).at(-1).plugins[0].engine,'parallel');
});
test('M14. when OpenRouter does not take the X search, the web search answers, once and without a rest',async()=>{
  const o=setup({api:async(u,q)=>{const b=JSON.parse(q.body);o.sent.push(b);return b.plugins?.[0].x_search?{ok:false,status:400}:reply({verdict:'AVOID',x:'POSTS'});}});buy(o);await o.go();
  assert.equal(o.sent.length>=2,true);assert.equal(o.st.rows[0].grok.like,false);assert.equal(o.st.rows[0].grok.x.found,'OFF','it cannot say what is on X without a look');assert.ok(!o.ai.off);
});
