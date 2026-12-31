// The new-coin practice: a bet that a coin falls 30 days after it was first listed, with the owner's two targets (TP1 and TP2, 2026-12-26).
// It reads the public price files the rule was tested on; they come a day late. Practice money only; nothing here signs or sends anything.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {deflateRawSync} from 'node:zlib';
import {Script} from 'node:vm';
import {NEWC,createNewCoins,newCoinsView,dayFiles} from '../newcoins.mjs';
import {SOL_USD} from '../bigrules.mjs';
import {watchView} from '../watch.mjs';
import {deskPage} from '../deskpage.mjs';

const near=(a,b,m)=>assert.ok(Math.abs(a-b)<1e-9,(m??'')+' '+a+' is not '+b);
const HOUR=3600000,DAY=24*HOUR,D0=NEWC.from,COST=NEWC.stake*(NEWC.fee+NEWC.funding)+NEWC.fixed,dayOf=t=>Math.floor(t/DAY)*DAY;
// A made-up market. list(name, first hour, price) = a coin; price(hours since its first hour) = [open, high, low, close] or one number; null = taken off.
function world({state={},from=D0}={}){
  const w={state,now:from+DAY+10*HOUR,coins:new Map(),asked:[],firsts:[],calls:0,on:true};
  // Every question goes through here: number "fail" is not answered, and the bot stops during number "stopAt".
  const ask=()=>{w.calls++;if(w.calls===w.stopAt)w.on=false;if(w.calls===w.fail)throw Error('down');};
  w.list=(name,t0,price=()=>100,vol=1e5)=>{w.coins.set(name+'USDT',{t0,price,vol});};
  w.list('BTC',Date.UTC(2024,0,1));
  const there=d=>d+DAY+10*HOUR<=w.now; // the files of a day come at 10:00 the next day
  const names=async()=>ask()||w.empty?[]:[...w.coins].filter(([,c])=>there(dayOf(c.t0))).map(([n])=>n);
  const first=async n=>{w.firsts.push(n);ask();if(w.noFirst===true||w.noFirst===n)throw Error('HTTP 403');for(let d=dayOf(w.coins.get(n).t0);there(d);d+=DAY)if(!(w.now<w.late?.[n+' '+new Date(d).toISOString().slice(0,10)]))return d;return null;}; // the first file that is there
  const day=async(n,d)=>{
    w.asked.push(n+' '+new Date(d).toISOString().slice(0,10));ask();const c=w.coins.get(n);if(!there(d)||!c||w.holes?.includes(w.asked.at(-1))||w.now<w.late?.[w.asked.at(-1)])return null;const out=[];
    for(let t=Math.max(d,c.t0);t<d+DAY;t+=HOUR){const p=c.price((t-c.t0)/HOUR);if(p===null)break;out.push([t,...(Array.isArray(p)?p:[p,p,p,p]),c.vol]);}return out.length?out:null;};
  w.bot=createNewCoins({state,names,first,day,now:()=>w.now,on:()=>w.on,save:()=>{w.saved=JSON.stringify(state);},wait:async()=>{},pick:()=>typeof w.pick==='function'?w.pick():w.pick??0});
  w.run=async(days=1)=>{for(let i=0;i<days*24*4;i++){w.now+=HOUR/4;await w.bot.tick();}};
  w.open=()=>state.newcoins.open.map(b=>b.coin);w.done=()=>state.newcoins.done;
  return w;
}
const E=721; // the bet begins at the open of this hour, counted from the first one
// A coin that was 110 in its first hours, is 100 when the bet begins, and then goes through these hours: [open, high, low, close].
const path=(...hours)=>h=>h<=3?110:h<E?100:hours[h-E]??hours.at(-1);
const T0=D0-30*DAY+5*HOUR,start=T0+E*HOUR; // the bet begins at 06:00 on the first day of the practice
const one=async(price,days=6)=>{const w=world();w.list('AAA',T0,price);await w.run(days);return w;};

test('N1. the setting is the one that was tested: 30 days, TP1 5%, TP2 20%, stop 50%, 3 days, 5 at once, 1 SOL a bet, from the day after the test data',()=>{
  near(NEWC.stake,SOL_USD);assert.deepEqual([NEWC.ageH,NEWC.baseH,NEWC.tp1,NEWC.tp2,NEWC.stop,NEWC.holdH,NEWC.slots,NEWC.minVol,NEWC.need,NEWC.from],[720,3,.05,.2,.5,72,5,1e6,30,Date.UTC(2026,11,1)]);
});
test('N2. it bets once on a coin that is lower than when it was listed, at the open of the hour after 30 days',async()=>{
  const w=await one(h=>h<=3?110:h<E?100:[99,99,99,99],1);const b=w.state.newcoins.open[0];assert.equal(b.coin,'AAAUSDT');near(b.at,start);near(b.entry,99,'the open of that hour, not the last price');near(b.stake,NEWC.stake);
  await w.run(8);assert.equal(w.done().length,1);assert.equal(w.state.newcoins.n,1);await w.run(5);assert.equal(w.state.newcoins.n,1,'never again');
});
test('N3. no bet on a coin that is not lower than 3 hours after its first hour, nor on one with under $1M in 24 hours',async()=>{
  const w=world();w.list('UP',T0,h=>h===3?100:h<3?200:h<E?100:90);w.list('THIN',T0,path(100),NEWC.minVol/24-1);w.list('OK',T0,path(100),NEWC.minVol/24+1);await w.run(1);assert.deepEqual(w.open(),['OKUSDT']);
});
test('N4. TP1 takes half at 5% down, TP2 the rest at 20% down',async()=>{
  let w=await one(path([100,101,96,96],[96,96,94,95],[95,99,94,98]),1);const o=newCoinsView(w.state,true).open[0];assert.equal(o.half,true);assert.equal(w.state.newcoins.n,0);
  near(o.net,NEWC.stake/2*.05+NEWC.stake/2*.02-COST,'half at 5% down, the rest at the last price');
  w=await one(path([100,101,94,96],[96,99,79,85]));const d=w.done()[0];assert.match(d.why,/TP2/);near(d.net,NEWC.stake/2*.05+NEWC.stake/2*.2-COST);near(d.out,start+2*HOUR);const B=w.state.newcoins;assert.deepEqual([B.n,B.wins,B.tp1,B.tp2],[1,1,1,1]);near(B.net,d.net);
  w=await one(path([100,101,79,90]));assert.match(w.done()[0].why,/TP1 and TP2/);near(w.done()[0].net,NEWC.stake/2*.25-COST);
});
test('N5. after TP1 the rest stops at the price it began with: the bet still made money',async()=>{
  let w=await one(path([100,101,94,96],[96,100,95,99]));let d=w.done()[0];assert.match(d.why,/back at the price/);near(d.net,NEWC.stake/2*.05-COST);assert.ok(d.net>0);assert.equal(w.state.newcoins.wins,1);assert.equal(w.state.newcoins.tp2,0);
  w=await one(path([100,103,94,101]));near(w.done()[0].net,NEWC.stake/2*.05-COST,'back above it within the same hour');
  w=await one(path([100,101,94,96],[102,103,101,102]));near(w.done()[0].net,NEWC.stake/2*.05-NEWC.stake/2*.02-COST,'it opened above it: that price counts');
});
test('N6. before TP1: out at 50% up, the worst first; at the open when that is worse; after 3 days at the last price',async()=>{
  let w=await one(path([100,150,79,90]));near(w.done()[0].net,-NEWC.stake*.5-COST);assert.match(w.done()[0].why,/rose 50%/);
  w=await one(path([100,149,96,140],[170,171,160,165]));near(w.done()[0].net,-NEWC.stake*.7-COST);
  w=await one(path([100,101,99,100],[100,104,97,103]));const d=w.done()[0];assert.match(d.why,/3 days/);near(d.out,start+72*HOUR);near(d.net,-NEWC.stake*.03-COST);assert.equal(w.state.newcoins.wins,0);assert.doesNotMatch(d.why,/TP1/);
  w=await one(path([100,101,94,96],[96,98,95,97]));assert.match(w.done()[0].why,/3 days were up after TP1/);near(w.done()[0].net,NEWC.stake/2*(.05+.03)-COST);
});
test('N7. five bets at once at most; a place that came free an hour before may be used',async()=>{
  const w=world();for(let i=0;i<6;i++)w.list('N'+i,T0,path(100));await w.run(1);assert.equal(w.open().length,5);
  const u=world();for(let i=0;i<5;i++)u.list('N'+i,T0,i?path(100):path([100,101,79,90]));u.list('LATE',T0+HOUR,path(100));u.list('SOON',T0,path(100));await u.run(1);assert.ok(u.open().includes('LATEUSDT'));assert.ok(!u.open().includes('SOONUSDT'));
});
test('N8. each bet has a twin: another coin that trades enough and is in no bet; same hour, same selling, kept out of the money and the counts',async()=>{
  const w=world(),old=Date.UTC(2025,0,1),asked=[];w.list('HELD',T0-DAY,path(100));w.list('AAA',T0,path(100));w.list('QUIET',old,()=>50,10);w.list('ONE',old,()=>70);
  // It falls 6% on the second day: TP1 for the twin alone.
  w.list('TWO',old,h=>{const t=old+h*HOUR;return t<start?51:t<start+DAY?50:47;});
  w.pick=()=>{const want=['ONE','HELD','AAA','ONE','QUIET','TWO'][asked.length],l=[...w.coins.keys()];asked.push(want);return (l.indexOf(want+'USDT')+.5)/l.length;};
  w.now-=DAY;w.state.newcoins={since:D0-DAY,day:D0-DAY,first:{},open:[],side:[],done:[],pcts:[],n:0,wins:0,net:0,tp1:0,tp2:0,other:{n:0,sum:0}};await w.run(2);
  const B=w.state.newcoins;assert.deepEqual(B.open.map(b=>b.coin),['HELDUSDT','AAAUSDT']);assert.deepEqual(B.side.map(b=>[b.coin,b.at,b.entry]),[['ONEUSDT',start-DAY,70],['TWOUSDT',start,50]]);
  await w.run(6);assert.deepEqual([B.n,B.wins,B.tp1,B.tp2,B.done.length,B.other.n],[2,0,0,0,2,2],'two lost bets, no target, and the twins apart');near(B.other.sum,-COST/NEWC.stake*200+(.05+.06)/2*100);near(B.net,-2*COST);
});
test('N9. a coin that is taken off the market closes at its last price',async()=>{
  const w=await one(h=>h<=3?110:h<E?100:h===E?[100,101,97,98]:h<E+30?[98,99,97,98]:null);const d=w.done()[0];assert.match(d.why,/taken off/);near(d.net,NEWC.stake*.02-COST);near(d.out,start+30*HOUR);
});
test('N10. a day is read once its files are there, and a stop of weeks loses nothing: the days are read in order',async()=>{
  const make=w=>{w.list('AAA',T0,path([100,101,94,96],[96,99,79,85]));w.list('BBB',T0+9*DAY,path([100,101,94,96],[96,100,95,99]));w.list('CCC',T0+12*DAY,path(100));};
  const a=world();make(a);await a.run(20);const b=world();make(b);await b.run(2);b.now+=14*DAY;await b.run(4);
  const s=w=>JSON.stringify(['n','wins','net','tp1','tp2','done','open','day','pcts'].map(k=>w.state.newcoins[k]));assert.equal(s(b),s(a));assert.equal(a.state.newcoins.n,3);
  const c=world({from:D0+DAY});c.now=D0+DAY;c.list('AAA',T0,path(100));for(let i=0;i<9;i++){c.now+=HOUR;await c.bot.tick();}assert.equal(c.state.newcoins.day,D0,'the files are not there yet');await c.run(1);assert.equal(c.state.newcoins.day,D0+DAY);near(newCoinsView(c.state,true).day,D0);
});
test('N11. any one question that fails changes nothing: that day is read again',async()=>{
  const go=async fail=>{const w=world();w.fail=fail;w.list('AAA',T0,path([100,101,94,96],[96,99,79,85]));w.list('BBB',T0+2*HOUR,path(...Array(20).fill(100),[100,101,79,90]));w.list('LATE',T0+18*HOUR,path([100,101,94,96],[96,100,95,99]));await w.run(7);return w;};
  const whole=await go(0),seen=JSON.stringify({...whole.state.newcoins});assert.equal(whole.state.newcoins.n,3);assert.equal(whole.state.newcoins.tp2,2);assert.ok(whole.calls>30,'questions '+whole.calls);
  for(let k=1;k<=whole.calls;k++){const w=await go(k);assert.equal(JSON.stringify({...w.state.newcoins}),seen,'question '+k);}
});
test('N18. when the bot stops during any question, it asks no more; after a start it goes on as if nothing happened',async()=>{
  const go=async at=>{const w=world();for(let i=0;i<50;i++)w.list('C'+i,Date.UTC(2025,0,1));w.list('AAA',T0,path([100,101,94,96],[96,99,79,85]));w.stopAt=at;await w.run(1);if(at)assert.equal(w.calls,at,'a question after the stop at '+at);w.on=true;w.stopAt=0;await w.run(3);return w;};
  const whole=await go(0),seen=JSON.stringify(whole.state.newcoins);assert.equal(whole.state.newcoins.n,1);
  for(let at=1;at<=60;at++)assert.equal(JSON.stringify((await go(at)).state.newcoins),seen,'stopped at question '+at);
});
test('N12. the first day of an old coin is asked once, of a new one until it is a week old, a limited number a minute; a restart goes on',async()=>{
  const w=world();for(let i=0;i<100;i++)w.list('C'+i,Date.UTC(2025,0,1));w.now+=HOUR;await w.bot.tick();assert.equal(w.firsts.length,0,'the files of a day arrive within minutes of each other: it waits a little');w.now+=HOUR/4;await w.bot.tick();await w.bot.tick();assert.ok(w.firsts.length>0&&w.firsts.length<=2*NEWC.perTick,'asked '+w.firsts.length);
  await w.run(2);assert.equal(w.firsts.length,101);w.list('NEW',D0+3*DAY+HOUR);await w.run(5);const often=()=>w.firsts.filter(n=>n==='NEWUSDT').length;assert.equal(w.firsts.length-often(),101,'the old ones only once');assert.ok(often()>=2&&often()<=11,'the new one '+often());const was=(await w.run(20),often());assert.ok(was<=15,'the new one '+was);await w.run(5);assert.equal(often(),was,'after a week no more');assert.deepEqual(newCoinsView(w.state,true).next.map(x=>[x.coin,x.at]),[['NEW',D0+33*DAY]]);
  const again=world({state:JSON.parse(JSON.stringify(w.state))});again.coins=w.coins;again.now=w.now;assert.equal(newCoinsView(again.state,true).coins,102);
});
test('N16. a list without a single coin is no answer: no day is skipped, and a good list is kept',async()=>{
  const w=world();w.list('AAA',T0,path(100));w.empty=true;await w.run(1);assert.equal(w.state.newcoins.day,D0,'the day is still to be read');w.empty=false;await w.run(1);assert.deepEqual(w.open(),['AAAUSDT']);
  w.empty=true;await w.run(3);assert.equal(w.state.newcoins.day,D0+5*DAY,'it goes on with the coins it knows');
});
test('N17. a day without a file is a hole, not the end of the coin: the bet goes on with the next price there is',async()=>{
  const go=async(...holes)=>{const w=world();w.list('AAA',T0,path([100,101,99,100],[100,104,97,103]));w.holes=holes;await w.run(8);assert.equal(w.state.newcoins.n,1);return w.done()[0];};
  for(const holes of [[],['AAAUSDT 2026-12-02'],['AAAUSDT 2026-12-02','BTCUSDT 2026-12-02']]){const d=await go(...holes);assert.match(d.why,/3 days/);near(d.out,start+72*HOUR);near(d.net,-NEWC.stake*.03-COST,holes.join());}
  const two=await go('AAAUSDT 2026-12-02','AAAUSDT 2026-12-04');assert.match(two.why,/3 days/,'two holes with a price between them are two holes');near(two.out,D0+4*DAY);
  const d=await go('AAAUSDT 2026-12-04');assert.match(d.why,/3 days/);near(d.out,D0+4*DAY,'its end fell in the hole: the first price after it');near(d.net,-COST);
});
test('N19. a file that comes late is waited for, up to 4 days: nothing is lost by it',async()=>{
  const go=async(late={},days=9)=>{const w=world();w.list('AAA',T0,path([100,101,94,96],...Array(17).fill([96,97,95,96]),[96,99,79,85]));w.list('BBB',T0+DAY,path(100));w.late=late;await w.run(days);return w;};
  const whole=(await go()).state.newcoins;assert.equal(whole.n,2);assert.equal(whole.tp2,1);
  const lateBy=(d,h)=>Date.UTC(2026,11,d)+h*HOUR;
  for(const late of [{'AAAUSDT 2026-12-02':lateBy(3,64)},{'BBBUSDT 2026-12-02':lateBy(3,64)},{'BBBUSDT 2026-12-01':lateBy(2,64)},{'BTCUSDT 2026-12-02':lateBy(3,64)}])assert.deepEqual((await go(late)).state.newcoins,whole,'late: '+Object.keys(late));
  const w=await go({'AAAUSDT 2026-12-02':lateBy(3,64)},2);assert.equal(w.state.newcoins.day,Date.UTC(2026,11,2),'it waits');const n=w.calls;for(let i=0;i<60;i++){w.now+=60000;await w.bot.tick();}assert.ok(w.calls-n>5&&w.calls-n<=60,'and does not ask all the time: '+(w.calls-n)+' questions in an hour');
});
test('N20. a file that cannot be read counts as not there, so one bad file never holds up the rest',async()=>{
  const good=zip('1,2,3,4,5,6,7,8\n');assert.deepEqual(await dayFiles(async()=>good).day('AAAUSDT',D0),[[1,2,3,4,5,8]]);
  for(const bad of [Buffer.alloc(0),good.subarray(0,good.length-15),Buffer.concat([Buffer.from([0x50,0x4b,5,6]),Buffer.alloc(18)]),Buffer.from('not a zip'),zip('')])assert.equal(await dayFiles(async()=>bad).day('AAAUSDT',D0),null,bad.length+' bytes');
});
test('N21. a price that lands exactly on a target, or on the stop, has reached it',async()=>{
  const at=(p,x)=>+(p*x).toFixed(8);
  for(const p of [100,1.88,.07,.7,3,12.4,.00036]){
    const go=async(...h)=>(await one(k=>k<=3?p*1.1:k<E?p:(h[k-E]??h.at(-1)).map(x=>at(p,x)))).done()[0];
    let d=await go([1,1.01,.8,.9]);assert.match(d.why,/^TP1 and TP2/,'TP2 at '+p);d=await go([1,1.01,.95,.97],[.97,.98,.8,.9]);assert.match(d.why,/^TP2/,'TP1, then TP2 at '+p);
    d=await go([1,1.5,.99,1.1]);assert.match(d.why,/rose 50%/,'the stop at '+p);d=await go([1,1.01,.95,.97],[.97,1,.96,.98]);assert.match(d.why,/back at the price/,'back at the start at '+p);
  }
});
test('N22. the card says why a rule is not good enough: it never says "behind" next to a profit, and it counts all bets',()=>{
  const p=readFileSync(new URL('../deskpage.mjs',import.meta.url),'utf8'),judged=new Function('return '+/const judged=(f=>[^\n]*);\n/.exec(p)[1])();
  const f={n:134,need:30,avg:2.8,avgWo3:-.1,other:.2,verdict:'failing'};assert.match(judged(f),/^After 134 bets .*without its best 3 it does not win/);assert.doesNotMatch(judged(f),/behind|lost/);
  assert.match(judged({...f,avgWo3:1,other:3}),/^After 134 bets .*bets on other coins did as well/);assert.match(judged({...f,avg:-1,avgWo3:-2}),/^After 134 bets it has lost/);assert.match(judged({...f,avg:0,avgWo3:-2}),/^After 134 bets it has made nothing/);
  assert.match(judged({...f,avgWo3:1,verdict:'passing'}),/^After 134 bets it is ahead so far/);assert.match(judged({...f,n:3,verdict:'too few'}),/It needs 30 finished bets/);
  assert.equal(p.split('+judged(f)+').length,3,'on the cards of the fall bets and of the new coins');
  const card=p.slice(p.indexOf('function drawNew('),p.indexOf('function draw(s)'));assert.equal(NEWC.minVol,1e6);assert.match(card,/lower than on its first day and at least \$1M of it was traded in the last 24 hours, it bets /);
});
test('N23. when the file of a coin\'s very first day comes late, its first day is put right before the bet',async()=>{
  const go=async late=>{const w=world();w.list('AAA',D0+2*DAY+9*HOUR,path([100,101,94,96],[96,99,79,85]));w.late=late;await w.run(38);return w;};
  const w=await go({}),d=w.done()[0];near(d.at,D0+2*DAY+(9+E)*HOUR);
  const l=await go({'AAAUSDT 2026-12-03':D0+3*DAY+64*HOUR});assert.deepEqual(l.done(),w.done());assert.deepEqual(l.state.newcoins.first,w.state.newcoins.first);
  assert.ok(l.firsts.filter(n=>n==='AAAUSDT').length<20,'asked '+l.firsts.length+' times');assert.equal(l.firsts.filter(n=>n==='BTCUSDT').length,1,'an old coin is asked once');
});
test('N24. with more coins due than places, the hour decides, not the name or the list; a coin listed at 23:00 gets its bet in the right hour too',async()=>{
  const w=world();[9,7,5,3,1,0].forEach((h,i)=>w.list('ABCDEF'[i],T0+h*HOUR,path(100)));await w.run(1);assert.deepEqual(w.open(),['F','E','D','C','B'].map(c=>c+'USDT'));
  for(const h of [18,17,-5,-6]){const u=world();u.list('EDGE',T0+h*HOUR,path(100));await u.run(3);const b=u.state.newcoins.open[0]??u.state.newcoins.done[0];if(T0+(h+E)*HOUR<D0)assert.equal(b,undefined,'due before the practice began');else near(b.at,T0+(h+E)*HOUR,'listed at '+(5+h)+':00');}
});
test('N25. a restart in the middle of a bet goes on with the same books; two ticks at once are one; it saves what it did; the lists stay short',async()=>{
  const make=w=>{w.list('AAA',T0,path([100,101,94,96],...Array(40).fill([96,97,95,96]),[96,99,79,85]));w.list('BBB',T0+3*DAY,path(100));};
  const a=world();make(a);await a.run(9);const b=world();make(b);await b.run(1);assert.equal(newCoinsView(b.state,true).open[0].half,true,'TP1 before the restart');
  const c=world({state:JSON.parse(b.saved)});make(c);c.now=b.now;c.asked.length=0;await c.run(8);assert.deepEqual(c.state,a.state);assert.equal(a.state.newcoins.n,2);assert.ok(!c.firsts.includes('AAAUSDT')&&!c.firsts.includes('BTCUSDT'),'what it knew is not asked again');
  const d=world(),e=world();for(const w of [d,e]){make(w);w.now+=HOUR;await w.bot.tick();w.now+=HOUR/4;}await d.bot.tick();await Promise.all([e.bot.tick(),e.bot.tick(),e.bot.tick()]);assert.equal(e.calls,d.calls);
  const f=world();f.on=false;make(f);await f.run(2);assert.equal(f.calls,0);assert.deepEqual(f.state,{},'stopped, or real money on: it does nothing');
  const g=world();make(g);g.state.newcoins={since:D0,day:D0,first:{},open:[],side:[],done:Array(50).fill({coin:'X'}),pcts:Array(500).fill(1),n:500,wins:0,net:0,tp1:0,tp2:0,other:{n:0,sum:0}};await g.run(9);assert.deepEqual([g.state.newcoins.n,g.done().length,g.state.newcoins.pcts.length],[502,50,500]);assert.equal(g.done()[1].coin,'AAAUSDT');
});
test('N26. days long past are read without waiting; the site saying "error" is not the same as "no such file"',async()=>{
  const w=world();w.list('AAA',T0,path(100));w.now+=20*DAY;await w.run(18/96);assert.ok(w.state.newcoins.day>=D0+16*DAY,'days read: '+(w.state.newcoins.day-D0)/DAY);
  const real=globalThis.fetch;try{
    globalThis.fetch=async()=>new Response('no',{status:404});assert.equal(await dayFiles().day('AAAUSDT',D0),null);
    for(const status of [403,429,500,503]){globalThis.fetch=async()=>new Response('no',{status});await assert.rejects(dayFiles().day('AAAUSDT',D0),/HTTP/);}
    globalThis.fetch=async()=>{throw Error('no network');};await assert.rejects(dayFiles().day('AAAUSDT',D0),/no network/);
  }finally{globalThis.fetch=real;}
});
test('N13. the verdict needs 30 bets, money without the 3 best, and more than the twins',()=>{
  const s=(pcts,other)=>({newcoins:{since:1,day:1,open:[],side:[],done:[],first:{},pcts,n:pcts.length,wins:0,net:0,tp1:0,tp2:0,other:{n:1,sum:other}}});
  assert.equal(newCoinsView(s(Array(29).fill(2),0),true).verdict,'too few');assert.equal(newCoinsView(s(Array(30).fill(2),.5),true).verdict,'passing');
  assert.equal(newCoinsView(s([...Array(27).fill(-.2),30,30,30],-1),true).verdict,'failing');assert.equal(newCoinsView(s(Array(30).fill(1),2),true).verdict,'failing');assert.equal(newCoinsView({},true),null);
});
// One file in a ZIP archive, as the store has them.
function zip(text,name='a.csv'){
  const data=deflateRawSync(Buffer.from(text)),n=Buffer.from(name),local=Buffer.alloc(30),mid=Buffer.alloc(46),end=Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50);local.writeUInt16LE(8,8);local.writeUInt16LE(n.length,26);
  mid.writeUInt32LE(0x02014b50);mid.writeUInt16LE(8,10);mid.writeUInt32LE(data.length,20);mid.writeUInt16LE(n.length,28);
  end.writeUInt32LE(0x06054b50);end.writeUInt16LE(1,10);end.writeUInt32LE(mid.length+n.length,12);end.writeUInt32LE(local.length+n.length+data.length,16);
  return Buffer.concat([local,n,data,mid,n,end]);
}
test('N14. the public store is read right: the names, the first day of a coin, the hours of a day',async()=>{
  const asked=[],at='https://s3-ap-northeast-1.amazonaws.com/data.binance.vision',dir='data/futures/um/daily/klines/';
  const p=s=>'<Prefix>'+dir+s+'/</Prefix>',src=dayFiles(async u=>{asked.push(u);
    if(u.includes('delimiter'))return Buffer.from(u.includes('marker=')?p('ZZZUSDT'):p('AAAUSDT')+p('AAAUSDC')+p('AAAUSDT_260327')+p('币安人生USDT')+'<NextMarker>'+dir+'币安人生USDT/</NextMarker>');
    if(u.includes('max-keys'))return Buffer.from('<Key>'+dir+'AAAUSDT/1h/AAAUSDT-1h-2026-11-03.zip</Key><Key>'+dir+'AAAUSDT/1h/AAAUSDT-1h-2026-11-03.zip.CHECKSUM</Key>');
    return u.endsWith('2026-11-04.zip')?zip('open_time,open,high,low,close,volume,close_time,quote_volume,count\n1793750400000,1,3,0.5,2,7,1793753999999,99.5,4,1,1,0\n'):null;});
  assert.deepEqual(await src.names(),['AAAUSDT','币安人生USDT','ZZZUSDT']);assert.ok(asked[1].startsWith(at+'?')&&asked[1].includes(encodeURIComponent('币安人生USDT')));
  assert.equal(await src.first('AAAUSDT'),Date.UTC(2026,10,3));assert.deepEqual(await src.day('AAAUSDT',Date.UTC(2026,10,4)),[[1793750400000,1,3,.5,2,99.5]]);assert.equal(asked.at(-1),at+'/'+dir+'AAAUSDT/1h/AAAUSDT-1h-2026-11-04.zip');
  assert.equal(await src.day('AAAUSDT',Date.UTC(2026,10,5)),null,'no such file');
});
test('N15. the worker runs it apart, the page says what it is and that it is not a sure win, visitors see numbers only',()=>{
  const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),r=src('runner.mjs'),p=src('deskpage.mjs');
  assert.match(r,/createNewCoins\(\{state,[^\n]*on:\(\)=>running&&!live&&!botOn/);assert.match(r,/setInterval\(\(\)=>\{void newCoins\.tick\(\)/);assert.match(r,/clearInterval\(newTimer\)/);assert.match(r,/newcoins:live\|\|botOn\?null:newCoinsView\(state,running,NEWC2\)/);
  assert.doesNotMatch(src('newcoins.mjs'),/sendTransaction|signTransaction|SECRET|(wallet|botkey|botmode|botrun|usdc|usdcbot|mode)\.mjs/i,'no real-money module');
  for(const m of deskPage.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))new Script(m[1]);
  const card=p.slice(p.indexOf('function drawNew('),p.indexOf('function draw(s)'));assert.match(p,/id="newcard"/);assert.equal(p.split('drawNew(s.newcoins)').length,3,'the owner and a visitor');for(const re of [/TP1/,/TP2/,/not a sure win/i,/a day late/,/not proven/,/in the last six months only about \$2 a month/])assert.match(card,re);
  const s={mode:'paper',curve:[],positions:[],learn:{journal:{rows:[]}}};assert.ok(!('newcoins' in watchView(s)));
  const v=watchView({...s,newcoins:{n:1,net:2,day:5,hidden:'ZZ1',next:[{coin:'BBB',at:3,x:'ZZ3'}],open:[{coin:'AAA',at:1,half:true,net:1,pct:2,entry:'ZZ2'}],done:[]}});assert.equal(v.newcoins.open[0].half,true);assert.equal(v.newcoins.day,5);assert.equal(v.newcoins.next[0].coin,'BBB');assert.doesNotMatch(JSON.stringify(v),/ZZ/);
});
test('N27. one coin whose first day is never answered does not stop the practice; when nothing is answered, no coin is set aside',async()=>{
  let w=world();w.list('BAD',T0);w.list('AAA',T0,path([99,99,99,99]));w.noFirst='BADUSDT';await w.run(2);assert.deepEqual(w.open(),['AAAUSDT']);assert.ok(w.state.newcoins.day>D0,'the days are read');
  w=world();w.list('AAA',T0,path([99,99,99,99]));w.noFirst=true;await w.run(1);assert.equal(w.state.newcoins.day,D0,'the site answers nothing: it waits');w.noFirst=null;await w.run(2);assert.deepEqual(w.open(),['AAAUSDT']);
});
