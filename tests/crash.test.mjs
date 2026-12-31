// The "Volume crash" practice (crash.mjs): on a futures market, a coin that falls 3% or more in an hour while 20 times its usual amount is traded is bet
// on to fall further, at once (JOURNAL.md test 58: on past prices the gain was there only in the first minute). Practice money only; nothing is signed or sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CRASH,createCrash,crashView,crashSources} from '../crash.mjs';
import {PRACTICE_USD} from '../bigrules.mjs';
import {watchView} from '../watch.mjs';
const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),near=(a,b,m)=>assert.ok(Math.abs(a-b)<1e-9,(m??'')+' '+a+' is not '+b);
const HOUR=3600000,H=Date.UTC(2026,11,28,10);
function world({state={},at=H+2000}={}){
  const w={state,now:at,px:{BTC:60000,AAA:100},vol:{},fund:{},bars:{},asked:[],on:true,down:false};
  const mids=async()=>{w.asked.push('mids');if(w.down)throw Error('down');return new Map(Object.keys(w.px).map(c=>[c,{price:w.px[c],vol:w.vol[c]??1e7,funding:w.fund[c]??0}]));};
  const hours=async(coin,from,to)=>{w.asked.push(coin);return w.bars[coin]?.(to)??[];};
  w.bot=createCrash({state,mids,hours,now:()=>w.now,on:()=>w.on,save:()=>{w.saved=true;}});
  w.tick=async(ms=0)=>{w.now+=ms;await w.bot.tick();};w.B=()=>state.crash;return w;
}
// The hours before h: `age` quiet ones (100 traded in each), then the last one, which fell by `drop` with `mult` times as much traded.
const bars=(drop=.04,mult=25,age=200)=>h=>[...Array.from({length:age},(_,i)=>[h-(age+1-i)*HOUR,100,100,100,100,100]),[h-HOUR,100,100,100*(1-drop),100*(1-drop),100*mult]];
// A world that looked at the open of the hour, in which AAA then fell to `to`; the next look is 3 seconds after that hour closed.
const crashed=async(o={},to=96)=>{const w=world();await w.tick();w.bars.AAA=bars(o.drop,o.mult,o.age);w.px.AAA=to;Object.assign(w.vol,o.vol?{AAA:o.vol}:{});await w.tick(HOUR+1000);return w;};
test('X1. the rule: 3% down in an hour with 20 times the usual trading; a tenth of the account a bet; +10%, -5%, 3 days; judged after 100 bets',()=>{
  assert.deepEqual([CRASH.down,CRASH.times,CRASH.part,CRASH.take,CRASH.stop,CRASH.holdMs,CRASH.fee,CRASH.minVol,CRASH.ageH,CRASH.lateMs,CRASH.need,CRASH.start],[.03,20,.1,.1,.05,72*HOUR,.002,1e6,192,60000,100,PRACTICE_USD]);
});
test('X2. such a coin is bet on within seconds, at the price of that moment, with a tenth of the account',async()=>{
  const w=await crashed(),b=w.B().open[0];assert.equal(w.B().open.length,1);assert.deepEqual([b.coin,b.entry,b.late,b.times],['AAA',96,3,25]);near(b.stake,61);assert.ok(w.saved);
  await w.tick(5000);assert.equal(w.B().open.length,1,'not twice');
});
test('X3. no bet: it fell too little, too little was traded, a thin market, a coin listed under 8 days, or the candle does not confirm what the prices said',async()=>{
  for(const [o,to] of [[{},98],[{mult:15},96],[{vol:9e5},96],[{age:150},96],[{drop:.02},96]]){const w=await crashed(o,to);assert.equal(w.B().open.length,0,JSON.stringify([o,to]));}
  const w=await crashed({},98);assert.ok(!w.asked.includes('AAA'),'no candles asked for a coin that did not fall');
});
test('X4. it ends at 10% down (at that price), at 5% up (at the price it sees), or after 3 days; costs and funding are in the result',async()=>{
  let w=await crashed();w.px.AAA=86;await w.tick(5000);let d=w.B().done[0];assert.match(d.why,/fell 10%/);near(d.net,61*.1-61*.002);near(d.exit,86.4);assert.equal(w.B().wins,1);
  w=await crashed();w.px.AAA=101.5;await w.tick(5000);d=w.B().done[0];assert.match(d.why,/rose 5\.7%/);near(d.net,61*(1-101.5/96)-61*.002);assert.equal(w.B().open.length,0);
  w=await crashed();w.fund.AAA=.0001;w.px.AAA=95;await w.tick(72*HOUR);d=w.B().done[0];assert.match(d.why,/3 days/);near(d.net,61*(1-95/96)-61*.002+72*61*.0001);near(w.B().net,d.net);
  w=await crashed();w.px.AAA=99;await w.tick(5000);assert.equal(w.B().open.length,1,'4% is no stop');
});
test('X5. an hour whose opening it did not see, or a look over a minute late, makes no bet and is counted',async()=>{
  let w=world();await w.tick();w.bars.AAA=bars();w.px.AAA=96;await w.tick(HOUR+70000);assert.equal(w.B().open.length,0);assert.equal(w.B().missed,2);
  w=world();await w.tick();w.bars.AAA=bars();w.px.AAA=96;w.now+=HOUR+1000;const again=createCrash({state:w.state,mids:async()=>new Map([['AAA',{price:96,vol:1e7,funding:0}]]),hours:async()=>bars()(H+HOUR),now:()=>w.now});await again.tick();assert.equal(w.B().open.length,0,'a restart: it saw no opening');
});
test('X6. the bet follows the account, never more is in bets than the account holds, and one bet a coin',async()=>{
  let w=world({state:{crash:{since:1,open:[],done:[],pcts:[],n:1,wins:0,net:-61,missed:0,skipped:0,hour:0}}});await w.tick();w.bars.AAA=bars();w.px.AAA=96;await w.tick(HOUR+1000);near(w.B().open[0].stake,54.9);
  const full=Array.from({length:10},(_,i)=>({coin:'C'+i,at:H,entry:1,price:1,seenAt:H,stake:61,funding:0,paid:H}));w=world({state:{crash:{since:1,open:full,done:[],pcts:[],n:0,wins:0,net:0,missed:0,skipped:0,hour:0}}});for(let i=0;i<10;i++)w.px['C'+i]=1;
  await w.tick();w.bars.AAA=bars();w.px.AAA=96;await w.tick(HOUR+1000);assert.equal(w.B().open.length,10);assert.equal(w.B().skipped,1);
  w=await crashed();const n=w.asked.filter(x=>x==='AAA').length;w.px.AAA=92;w.bars.AAA=bars();await w.tick(HOUR);assert.equal(w.B().open.length,1);assert.equal(w.asked.filter(x=>x==='AAA').length,n);
});
test('X7. stopped it asks nothing; a market that does not answer changes nothing; with nothing open it asks once an hour',async()=>{
  let w=world();w.on=false;await w.tick();assert.deepEqual(w.asked,[]);assert.equal(w.state.crash,undefined);
  w=await crashed();const was=JSON.stringify(w.state);w.down=true;await w.tick(5000);assert.equal(JSON.stringify(w.state),was);
  w=world();await w.tick();for(let i=0;i<100;i++)await w.tick(5000);assert.equal(w.asked.length,1);
});
test('X8. the card: too few until 100 bets, then passing only if it made money, also without its best 3',()=>{
  const st=(n,f)=>({crash:{since:1,open:[],done:[{coin:'AAA',at:1,out:2,why:'x',late:4,net:1,pct:1}],pcts:Array.from({length:n},(_,i)=>f(i)),n,wins:3,net:12,missed:1,skipped:0,hour:0}}),v=(n,f)=>crashView(st(n,f),true);
  assert.equal(v(99,()=>1).verdict,'too few');assert.equal(v(100,()=>1).verdict,'passing');assert.equal(v(100,()=>-1).verdict,'failing');assert.equal(v(100,i=>i<3?90:-1).verdict,'failing','only by its best three');
  const x=v(100,()=>1);near(x.account,622);near(x.stake,62.2);assert.equal(x.late,4);assert.equal(x.done[0].coin,'AAA');assert.equal(crashView({},true),null);
});
test('X9. Hyperliquid is asked for its public prices and hours only; the worker, the page and a visitor',async()=>{
  const sent=[],s=crashSources(async(u,o)=>{sent.push([u,JSON.parse(o.body)]);return sent.length===1?[{universe:[{name:'AAA'}]},[{midPx:'96',funding:'0.0001',dayNtlVlm:'7000000'}]]:[{t:5,o:'1',h:'2',l:'0.5',c:'1.5',v:'9'}];});
  assert.deepEqual([...await s.mids()],[['AAA',{price:96,funding:.0001,vol:7e6}]]);assert.deepEqual(await s.hours('AAA',1,9),[[5,1,2,.5,1.5,9]]);
  assert.ok(sent.every(([u])=>u==='https://api.hyperliquid.xyz/info'));assert.deepEqual(sent[1][1],{type:'candleSnapshot',req:{coin:'AAA',interval:'1h',startTime:1,endTime:9}});
  const r=src('runner.mjs');assert.match(r,/createCrash\(\{state,[^\n]*on:\(\)=>running&&!live&&!botOn/);assert.match(r,/clearInterval\(crashTimer\)/);assert.match(r,/crash:live\|\|botOn\?null:crashView\(state,running\)/);
  const p=src('deskpage.mjs');assert.match(p,/id="crashcard"/);assert.match(p,/drawCrash\(s\.crash\)/);for(const f of ['lock.mjs','wallet.mjs','usdcbot.mjs'])assert.doesNotMatch(src(f),/crash\.mjs|createCrash|crashView/);assert.doesNotMatch(src('crash.mjs'),/wallet\.mjs|botkey|secret|privateKey|usdcbot/i);
  const base={mode:'paper',curve:[],positions:[],learn:{journal:{rows:[]}}},v=watchView({...base,crash:{n:3,net:1,hidden:'ZZ1',open:[{coin:'AAA',x:'ZZ2'}],done:[]}});assert.equal(v.crash.n,3);assert.doesNotMatch(JSON.stringify(v),/ZZ/);
});
test('X10. after being off it reads back the hours it missed: the bet ends where the stop or the target was first hit, not at today\'s price',async()=>{
  const off=async(missed,px)=>{const w=await crashed(),at=w.now;w.bars.AAA=to=>missed.map((r,i)=>[H+(2+i)*HOUR,...r,100]).filter(r=>r[0]<to);w.px.AAA=px;await w.tick(48*HOUR);return {w,d:w.B().done[0],at};};
  let {d,w}=await off([[97,99,95,98],[98,104,97,103],[103,160,100,160]],160);assert.match(d.why,/rose/);near(d.exit,96*1.05,'at the stop, not at 160');near(d.net,61*(1-1.05)-61*.002);assert.equal(d.out,H+4*HOUR);assert.equal(w.B().open.length,0);
  ({d}=await off([[97,99,85,86],[86,160,86,160]],160));assert.match(d.why,/fell 10%/);near(d.exit,96*.9);
  ({d,w}=await off([[97,99,95,98]],99));assert.equal(d,undefined,'neither was hit: it goes on');assert.equal(w.B().open.length,1);
});
test('X11. a stop hit in the hour it went off, or in the hour it comes back in, is not missed',async()=>{
  const off=async(missed,px)=>{const w=await crashed();w.bars.AAA=to=>missed.map(([h,...r])=>[H+h*HOUR,...r,100]).filter(r=>r[0]<to);w.px.AAA=px;await w.tick(48*HOUR);return w.B().done[0];};
  let d=await off([[1,96,130,95,90],[2,90,91,85,86]],99);assert.match(d.why,/rose/,'the stop came first, in the hour it went off');near(d.exit,96*1.05);
  d=await off([[2,97,99,95,98],[49,98,130,97,99]],99);assert.match(d.why,/rose/,'in the running hour');near(d.exit,96*1.05);
});
test('X12. candles that keep failing do not leave a bet unjudged: after a few tries today\'s price counts',async()=>{
  const w=await crashed();w.bars.AAA=()=>{throw Error('no candles');};w.px.AAA=300;await w.tick(48*HOUR);for(let i=0;i<40&&w.B().open.length;i++)await w.tick(60000);
  assert.equal(w.B().open.length,0);assert.match(w.B().done[0].why,/rose/);
});
test('X13. the 3 days end at the price of that moment, not at what came after',async()=>{
  const w=await crashed();w.bars.AAA=to=>Array.from({length:80},(_,i)=>[H+(2+i)*HOUR,99,i>=71?130:99.5,98,99,100]).filter(r=>r[0]<to);w.px.AAA=130;await w.tick(90*HOUR);
  const d=w.B().done[0];assert.match(d.why,/3 days/);near(d.exit,99);assert.equal(d.out,H+73*HOUR);
});
test('X14. one failed candle request does not book an old bet at today\'s price: it is asked again, also for a bet past its 3 days',async()=>{
  const w=await crashed();let n=0;w.bars.AAA=to=>{if(n++<1)throw Error('429');return [[H+2*HOUR,97,110,95,100,100]].filter(r=>r[0]<to);};w.px.AAA=300;await w.tick(96*HOUR);assert.equal(w.B().open.length,1,'not yet');
  for(let i=0;i<10&&w.B().open.length;i++)await w.tick(60000);const d=w.B().done[0];near(d.exit,96*1.05,'at the stop the candles show');
});
test('X15. the count of failed requests starts again once the candles come through',async()=>{
  const w=await crashed();let fail=4;w.bars.AAA=to=>{if(fail>0){fail--;throw Error('down');}return [];};w.px.AAA=99;await w.tick(2*HOUR);for(let i=0;i<20;i++)await w.tick(60000);assert.equal(w.B().open.length,1);assert.equal(w.B().open[0].tries,undefined);
  fail=1;w.px.AAA=200;await w.tick(5*HOUR);assert.equal(w.B().open.length,1,'one failure later is only one failure');
});
