// The second bet on a fall: the setting one search picked on futures prices (a 4-hour jump, only while Bitcoin is up on the day).
// Practice money only; nothing here signs or sends anything. It runs on the same code as the first one.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FALL,FALL2,createFalls,fallsView,perpList,perpSources,jumpScore} from '../falls.mjs';
import {SOL_USD} from '../bigrules.mjs';
import {watchView} from '../watch.mjs';
import {deskPage} from '../deskpage.mjs';
import {Script} from 'node:vm';

const near=(a,b,m)=>assert.ok(Math.abs(a-b)<1e-9,(m??'')+' '+a+' is not '+b);
const HOUR=3600000,T=Date.UTC(2026,11,26);
// Hourly candles up to the one that began at end: quiet around 100, the last 4 hours climb by "jump", each hour trading "usd" dollars.
function rows(end,{n=200,noise=.004,jump=1,p=100,usd=1e5}={}){
  return Array.from({length:n},(_,i)=>{const k=n-1-i,t=end-k*3600,c=p*(1+noise*Math.sin(t/3600*2.3))*(k<4?jump**((4-k)/4):1);return [t,c,c,c,c,usd];});
}
const NAMES=['BTC','AAA','BBB','CCC','DDD','THIN','TINY'];
function world({state={},now=T+5*60000,btc=1.02}={}){
  const w={now,state,candles:new Map(),price:new Map(),vol:new Map([['TINY',5e4]]),asked:[],btc,funding:0,past:new Map(),dead:false,names:[...NAMES]};
  const lastEnd=()=>Math.floor(w.now/HOUR)*3600-3600;
  const candles=async name=>{w.asked.push(name);const end=lastEnd();
    if(name==='BTC'&&w.btcFails-->0)throw Error('timeout');
    if(name==='BTC')return rows(end,{noise:.001}).map((r,i,l)=>{const k=l.length-1-i,c=100*w.btc**(Math.max(0,24-k)/24);return [r[0],c,c,c,c*(1+.0005*Math.sin(r[0]/3600*2.3)*(k&&k!==24?1:0)),r[5]];}); // slowly over the day: no jump of its own
    return w.candles.get(name)?.(end)??rows(end,name==='THIN'?{usd:1e3}:{});};
  const perps=async()=>{if(w.dead)throw Error('down');return new Map(w.names.map(n=>[n,{price:w.price.get(n)??100,funding:w.funding,vol:w.vol.get(n)??5e6}]));};
  const past=async(name,from,to)=>{const p=w.price.get(name)??100;return (w.past.get(name)??Array.from({length:Math.max(0,Math.ceil(to/300000)-Math.floor(from/300000))},(_,i)=>[(Math.floor(from/300000)+i)*300,p,p,p,p])).filter(r=>r[0]*1000+300000>from&&r[0]*1000<to);};
  w.falls=createFalls({state:w.state,candles,perps,past,pools:async()=>new Map(),rule:FALL2,key:'falls2',now:()=>w.now,wait:async()=>{},pick:()=>0});
  w.jump=(name,jump=1.05,o={})=>w.candles.set(name,end=>rows(end,{jump,...o}));
  w.run=async(minutes,step=1)=>{for(let i=0;i<minutes;i+=step){w.now+=step*60000;await w.falls.tick();}};
  w.open=()=>(w.state.falls2?.open??[]).map(b=>b.coin);
  return w;
}

test('R1. the setting: 1 SOL a bet, 2 at once, a jump of 4 times the usual, 6% down, 15% up, 12 hours, coins with $1M a day',()=>{
  near(FALL2.stake,SOL_USD);assert.deepEqual([FALL2.slots,FALL2.z,FALL2.take,FALL2.stop,FALL2.holdMs,FALL2.minVol,FALL2.need],[2,4,.06,.15,12*HOUR,1e6,30]);
  assert.deepEqual([FALL.z,FALL.stop],[6,.1],'the first one is unchanged');
});
test('R2. it bets on a jump only while Bitcoin is up over the past day',async()=>{
  const up=world();up.jump('AAA');await up.run(3);assert.deepEqual(up.open(),['AAA']);
  for(const btc of [1,.98]){const w=world({btc});w.jump('AAA');await w.run(3);assert.deepEqual(w.open(),[],'Bitcoin '+btc);}
  const z=jumpScore(rows((T-HOUR)/1000,{jump:1.05}),(T-HOUR)/1000);assert.ok(z>4&&z<6.5,'a jump the first rule would mostly leave: '+z);
});
test('R3. only coins that traded $1M a day in the week before; very quiet ones are not even asked about',async()=>{
  const w=world();w.jump('THIN',1.05,{usd:1e3});await w.run(3);assert.deepEqual(w.open(),[]);assert.ok(w.asked.includes('THIN'));assert.ok(!w.asked.includes('TINY'),'$50k today: not asked');
  const s=w.state.falls2;assert.equal(s.other.n,0);
});
test('R4. the biggest jumps first, two at most, a twin from the other coins that could have been bet on',async()=>{
  const w=world();w.jump('AAA',1.05);w.jump('BBB',1.08);w.jump('CCC',1.06);await w.run(3);
  assert.deepEqual(w.open().sort(),['BBB','CCC']);const side=w.state.falls2.side.map(b=>b.coin);assert.equal(side.length,2);for(const c of side)assert.ok(!['THIN','TINY','AAA','BBB','CCC'].includes(c),c);
  assert.equal(w.state.falls,undefined,'the first practice has its own account');
});
test('R5. out at 6% down, at 15% up or after 12 hours, also read back after a break',async()=>{
  for(const [price,why] of [[93.9,/fell 6%/],[115.2,/rose 15%/]]){const w=world();w.jump('AAA');await w.run(3);w.price.set('AAA',price);await w.run(1);assert.match(w.state.falls2.done[0].why,why);}
  const w=world();w.jump('AAA');await w.run(3);w.price.set('AAA',111);await w.run(1);assert.deepEqual(w.open(),['AAA'],'11% up is not yet the stop');
  w.price.set('AAA',100);w.now+=13*HOUR;await w.falls.tick();assert.match(w.state.falls2.done[0].why,/12 hours/);
});
test('R6. it asks a limited number of coins a minute, Bitcoin first, each once an hour',async()=>{
  const w=world();w.names=['BTC',...Array.from({length:50},(_,i)=>'C'+i)];await w.run(1);assert.equal(w.asked.length,FALL2.perTick);assert.equal(w.asked[0],'BTC');
  await w.run(5);assert.equal(w.asked.length,51);assert.equal(new Set(w.asked).size,51);
  w.asked.length=0;w.now=T+HOUR+5*60000;await w.run(1);assert.equal(w.asked[0],'BTC','Bitcoin first again');
});
test('R7. a futures list that does not answer: nothing new, nothing breaks',async()=>{
  const w=world();w.dead=true;w.jump('AAA');await w.run(3);assert.deepEqual(w.open(),[]);assert.equal(w.asked.length,0);w.dead=false;await w.run(3);assert.deepEqual(w.open(),['AAA']);
});
test('R8. the futures site is read right',async()=>{
  const l=perpList([{universe:[{name:'BTC'}]},[{midPx:'60000',funding:'0.00001',dayNtlVlm:'2500000.5'}]]);near(l.get('BTC').vol,2500000.5);
  const asked=[],src=perpSources(async(url,o={})=>{asked.push([url,JSON.parse(o.body??'{}')]);return [{t:3600000,o:'1',h:'2',l:'0.5',c:'2',v:'10'}];});
  assert.deepEqual(await src.candles('BTC'),[[3600,1,2,.5,2,20]],'volume in dollars');assert.equal(asked[0][0],'https://api.hyperliquid.xyz/info');
  assert.equal(asked[0][1].type,'candleSnapshot');assert.equal(asked[0][1].req.coin,'BTC');assert.equal(asked[0][1].req.interval,'1h');assert.ok(asked[0][1].req.endTime-asked[0][1].req.startTime>=199*HOUR);
});
test('R9. the worker runs it apart, the page says what it is and what is not proven, visitors see numbers only',()=>{
  const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),r=src('runner.mjs'),p=src('deskpage.mjs');
  assert.match(r,/createFalls\(\{state,[^\n]*key:'falls2'[^\n]*on:\(\)=>running&&!live&&!botOn/);assert.match(r,/setInterval\(\(\)=>\{void falls2\.tick\(\)/);assert.match(r,/clearInterval\(fall2Timer\)/);assert.match(r,/falls2:live\|\|botOn\?null:fallsView\(state,running,'falls2'\)/);
  for(const m of deskPage.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))new Script(m[1]); // the page's own code must be readable by a browser
  assert.match(p,/id="fall2card"/);assert.match(p,/drawFalls\(s\.falls2,'fall2'\)/);assert.match(p,/only while Bitcoin is up/);assert.match(p,/not proven/);assert.match(p,/months it was checked on were falling ones/);
  const s={mode:'paper',curve:[],positions:[],learn:{journal:{rows:[]}}};assert.ok(!('falls2' in watchView(s)));
  const v=watchView({...s,falls2:{n:1,net:2,hidden:'ZZ1',open:[{coin:'AAA',at:1,src:'perp',net:1,pct:2,entry:'ZZ2'}],done:[]}});assert.equal(v.falls2.open[0].coin,'AAA');assert.doesNotMatch(JSON.stringify(v),/ZZ/);
});
test('R10. a coin with a quiet day is still read: the $1M is counted over the week before, not today',async()=>{
  const w=world();w.vol.set('AAA',3.6e5);w.jump('AAA');await w.run(3);assert.deepEqual(w.open(),['AAA']);
});
test('R11. Bitcoin not answering for a while does not lose the hour: it is asked again until it is read',async()=>{
  const w=world();w.btcFails=2;w.jump('AAA');await w.run(5);assert.equal(w.asked.filter(n=>n==='BTC').length,3);assert.deepEqual(w.open(),['AAA']);
});
test('R12. before the futures list has been read the card says so, not "0 coins"',async()=>{
  const w=world({now:T+60000});await w.falls.tick();w.dead=true;const v=fallsView(w.state,true,'falls2');assert.ok(v.coins===null||v.coins>0,'coins '+v.coins);
  const none=world();none.dead=true;await none.falls.tick();assert.equal(fallsView(none.state,true,'falls2').coins,null);
  assert.match(readFileSync(new URL('../deskpage.mjs',import.meta.url),'utf8'),/It has not read the futures list yet/);
});
test('R13. both cards say how the rule did in its big test: it lost',()=>{
  const p=readFileSync(new URL('../deskpage.mjs',import.meta.url),'utf8'),card=p.slice(p.indexOf('function drawFalls('),p.indexOf('function drawNew('));
  assert.match(card,/on six years of prices it lost about 0\.4% a bet/);assert.match(card,/on coins it was not picked on, it lost money/);
});
