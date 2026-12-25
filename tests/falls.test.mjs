// The bet-on-a-fall practice (falls.mjs): after a very big 4-hour jump of a big coin it bets, with practice money, that the price falls back.
// Paper only; nothing here signs or sends anything.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {FALL,COINS,jumpScore,geckoRows,perpList,liveSources,createFalls,fallsView} from '../falls.mjs';
import {SOL_USD} from '../bigrules.mjs';
import {b58dec} from '../auth.mjs';
import {watchView} from '../watch.mjs';

const near=(a,b,m)=>assert.ok(Math.abs(a-b)<1e-9,(m??'')+' '+a+' is not '+b);
const HOUR=3600000,T=Date.UTC(2026,11,26),END=(T-HOUR)/1000; // END = the start of the last full hour, in seconds
const of=coin=>COINS.find(c=>c.coin===coin);
// Hourly candles up to the one that began at end: quiet around 100, and the last 4 hours climb by "jump".
function rows(end,{n=200,noise=.003,jump=1,p=100}={}){
  return Array.from({length:n},(_,i)=>{const k=n-1-i,t=end-k*3600,c=p*(1+noise*Math.sin(t/3600*2.3))*(k<4?jump**((4-k)/4):1);return [t,c,c,c,c,1000];});
}
// A made-up market: candles for each pool, the price on the futures market, and the price in the pool.
function world({state={},now=T+5*60000,fail=null}={}){
  const w={now,state,on:true,candles:new Map(),price:new Map(),pool:new Map(),funding:0,perpsDown:false,missing:new Set(),asked:[],waits:0,fail,dead:new Set(),past:new Map(),noPast:false};
  const candles=async(pool)=>{w.asked.push(pool);if(w.fail?.(w.asked.length))throw Object.assign(Error('slow down'),{status:429});if(w.dead.has(pool))throw Object.assign(Error('not found'),{status:404});return w.candles.get(pool)??rows(Math.floor(w.now/HOUR)*3600-3600);};
  // The 5-minute candles of a time gone by: what was set for the coin, else flat at today's price.
  const past=async(perp,from,to)=>{if(w.noPast)throw Error('down');const c=COINS.find(x=>x.perp===perp),p=w.price.get(c.coin)??100;
    const set=w.past.get(perp)??Array.from({length:Math.max(0,Math.ceil(to/300000)-Math.floor(from/300000))},(_,i)=>[(Math.floor(from/300000)+i)*300,p,p,p,p]);
    return set.filter(r=>r[0]*1000+300000>from&&r[0]*1000<to);};
  const perps=async()=>{if(w.perpsDown)throw Error('down');return new Map(COINS.filter(c=>!w.missing.has(c.coin)).map(c=>[c.perp,{price:w.price.get(c.coin)??100,funding:w.funding}]));};
  const pools=async list=>new Map(list.map(p=>{const c=COINS.find(x=>x.priceAt===p);return [p,w.pool.get(c.coin)??w.price.get(c.coin)??100];}));
  w.falls=createFalls({state:w.state,candles,perps,pools,past,now:()=>w.now,on:()=>w.on,wait:async()=>{w.waits++;},pick:()=>0});
  w.jump=(coin,jump=1.4,o={})=>w.candles.set(of(coin).pool,rows(END,{jump,...o}));
  w.run=async(minutes,step=1)=>{for(let i=0;i<minutes;i+=step){w.now+=step*60000;await w.falls.tick();}};
  w.open=()=>(w.state.falls?.open??[]).map(b=>b.coin);
  return w;
}

test('F1. the sizes and the coins: 1 SOL a bet, 2 at once, out at 6% down, 10% up or 12 hours; the 23 coins and pools it was tested on',()=>{
  near(FALL.stake,SOL_USD);assert.equal(FALL.slots,2);assert.equal(FALL.z,6);assert.equal(FALL.take,.06);assert.equal(FALL.stop,.1);assert.equal(FALL.holdMs,12*HOUR);assert.equal(FALL.need,30);
  assert.equal(COINS.length,23);for(const k of ['coin','mint','pool','perp'])assert.equal(new Set(COINS.map(c=>c[k])).size,23,k);
  for(const c of COINS)assert.ok(b58dec(c.mint)?.length===32&&b58dec(c.pool)?.length===32,c.coin);
  assert.equal(of('SOL').pool,'Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE');assert.equal(of('BONK').perp,'kBONK','the futures market counts BONK by the thousand');
});
test('F2. what a very big jump is: the last 4 hours, against how much it usually moves in them',()=>{
  assert.ok(jumpScore(rows(END,{jump:1.4}),END)>6);assert.ok(jumpScore(rows(END,{jump:1.4,noise:.1}),END)<6,'for a wild coin that is an ordinary day');
  assert.ok(jumpScore(rows(END,{jump:.7}),END)<0,'a fall is no jump');assert.equal(jumpScore(rows(END,{n:150,jump:1.4}),END),null,'a week of hours first');
  assert.equal(jumpScore(rows(END,{jump:1.4}),END+3600),null,'no candle for that hour');assert.equal(jumpScore([],END),null);
  const whole=jumpScore(rows(END,{jump:1.4}),END),holes=rows(END,{jump:1.4}).filter((r,i)=>i%11!==3||i>190);assert.ok(jumpScore(holes,END)>6,'an hour without trades keeps the price before it');
  const spike=rows(END,{jump:1.4}).map((r,i,l)=>i===l.length-20?[r[0],r[1],r[2]*10,r[3],r[4]*10,r[5]]:r);assert.ok(Math.abs(jumpScore(spike,END)/whole-1)<.1,'one broken candle 10 times off is left out');
});
test('F3. a very big jump: 1 SOL bet on a fall at the price there is now, on the futures market, not at the price that rang',async()=>{
  const w=world();w.jump('WIF');w.price.set('WIF',141);w.pool.set('WIF',139);await w.run(5);
  assert.deepEqual(w.open(),['WIF']);const b=w.state.falls.open[0];
  near(b.entry,141);near(b.pool,139);near(b.perp,141);assert.equal(b.src,'perp');near(b.stake,SOL_USD);assert.ok(Math.abs(b.signal-rows(END,{jump:1.4}).at(-1)[4])<1e-9);assert.ok(b.z>6);
});
test('F4. two bets at most, the biggest jumps first, one a coin, and never twice from the same hour',async()=>{
  const w=world();w.jump('WIF',1.4);w.jump('PNUT',1.6);w.jump('GOAT',1.3);await w.run(10);
  assert.deepEqual(w.open().sort(),['PNUT','WIF']);assert.equal(w.state.falls.open.length,2);
  w.state.falls.open.length=1;await w.run(5);assert.equal(w.state.falls.open.length,1,'the same hour rings once');
});
test('F5. out at 6% down, at 10% up, or after 12 hours; the money adds up with every cost, and funding is what a short gets or pays',async()=>{
  for(const [price,why,minutes] of [[93.9,/fell 6%/,1],[110.2,/rose 10%/,1],[101,/12 hours/,12*60]]){
    const w=world();w.jump('WIF');await w.run(5);assert.equal(w.open()[0],'WIF');w.funding=.0001;w.price.set('WIF',price);
    const at=w.state.falls.open[0].at;await w.run(minutes,minutes>60?60:1);const d=w.state.falls.done[0];assert.match(d.why,why);assert.deepEqual(w.open(),[]);
    const hours=(d.out-at)/HOUR,fund=.0001*SOL_USD*(price/100)*hours;near(d.net,SOL_USD*(1-price/100)-(SOL_USD*.001+.04)+fund,String(why));near(d.pct,d.net/SOL_USD*100);
    near(w.state.falls.net,d.net);assert.equal(w.state.falls.n,1);
  }
});
test('F6. a coin with no futures market is not bet on; when that market does not answer, the pool price is used and said',async()=>{
  const w=world();w.missing.add('WIF');w.jump('WIF');await w.run(5);assert.deepEqual(w.open(),[]);assert.equal(w.state.falls.skipped,1);
  const d=world();d.perpsDown=true;d.jump('WIF');d.pool.set('WIF',50);await d.run(5);const b=d.state.falls.open[0];assert.equal(b.src,'pool');near(b.entry,50);assert.equal(b.perp,null);
  d.pool.set('WIF',46);await d.run(1);const x=d.state.falls.done[0];assert.match(x.why,/fell 8%/);assert.equal(x.src,'pool');
  near(x.net,SOL_USD*(1-46/50)-(SOL_USD*.001+.04)-.0001*SOL_USD*(46/50)*(1/60)/8,'an assumed funding cost on what the bet is worth, when there is no rate');
});
test('F7. to compare, each bet has a twin on another coin at the same moment, without money',async()=>{
  const w=world();w.jump('WIF');await w.run(5);assert.equal(w.state.falls.side.length,1);const s=w.state.falls.side[0];assert.notEqual(s.coin,'WIF');
  w.price.set(s.coin,90);await w.run(1);assert.equal(w.state.falls.side.length,0);assert.equal(w.state.falls.other.n,1);assert.ok(w.state.falls.other.sum>8);near(w.state.falls.net,0,'no money in it');assert.deepEqual(w.open(),['WIF']);
});
test('F8. it is judged after 30 bets: on average above zero without the best 3, and better than the twins',()=>{
  const s=(pcts,other)=>({falls:{since:1,open:[],side:[],done:[],seen:{},wait:[],skipped:0,pcts,n:pcts.length,wins:pcts.filter(x=>x>0).length,net:1,other:{n:pcts.length,sum:other*pcts.length}}});
  assert.equal(fallsView(s(Array(29).fill(2),0),true).verdict,'too few');
  const good=fallsView(s(Array(30).fill(2),.5),true);assert.equal(good.verdict,'passing');near(good.avg,2);near(good.avgWo3,2);near(good.other,.5);assert.equal(good.need,30);
  assert.equal(fallsView(s([...Array(27).fill(-.2),30,30,30],-1),true).verdict,'failing','three lucky ones carry it');
  assert.equal(fallsView(s(Array(30).fill(1),2),true).verdict,'failing','any coin would have done better');
  assert.equal(fallsView({},true),null);
});
test('F9. only the hour that just ended counts',async()=>{
  const old=world();old.candles.set(of('WIF').pool,rows(END-3600,{jump:1.4}));await old.run(5);assert.deepEqual(old.open(),[],'that jump is an hour old');
  const late=world({now:T+45*60000});late.jump('WIF');await late.run(5);assert.deepEqual(late.open(),[],'seen too late, 45 minutes after the hour');
});
test('F10. it asks for candles a few at a time, stops at once when told to slow down, and asks each coin once an hour',async()=>{
  const w=world({fail:n=>n===5});const counts=[];for(let i=0;i<8;i++){const before=w.asked.length;await w.run(1);counts.push(w.asked.length-before);}
  assert.equal(counts[0],5,'stopped at the fifth');assert.ok(counts.every(n=>n<=5),String(counts));assert.equal(w.asked.length,24);assert.equal(new Set(w.asked).size,23);assert.ok(w.waits>0,'a pause between two questions');
  const o=world();await o.run(1);o.now+=HOUR;o.asked.length=0;await o.run(1);assert.equal(o.asked[0],of('POPCAT').pool,'the coins not read lately come first');
});
test('F11. stopped: nothing; after a restart the bets go on and the same hour does not ring again',async()=>{
  const w=world();w.on=false;w.jump('WIF');await w.run(5);assert.equal(w.state.falls,undefined);assert.equal(w.asked.length,0);
  w.on=true;await w.run(5);assert.deepEqual(w.open(),['WIF']);
  const again=world({state:JSON.parse(JSON.stringify(w.state)),now:w.now});again.jump('WIF');again.price.set('WIF',93);await again.run(5);
  assert.deepEqual(again.open(),[]);assert.equal(again.state.falls.done.length,1,'closed once, not opened again');
});
test('F12. what the three sites answer is read right, and only our coin price from a pool',async()=>{
  assert.deepEqual(geckoRows({data:{attributes:{ohlcv_list:[[3600,1,2,0.5,1.5,9]]}}}),[[3600,1,2,.5,1.5,9]]);assert.deepEqual(geckoRows(null),[]);
  const hl=perpList([{universe:[{name:'SOL'},{name:'OLD',isDelisted:true},{name:'kBONK'}]},[{midPx:'61.5',markPx:'61.4',funding:'0.0000125'},{midPx:'1',markPx:'1',funding:'0'},{midPx:null,markPx:'0.02',funding:'-0.00001'}]]);
  assert.deepEqual([...hl.keys()],['SOL','kBONK']);near(hl.get('SOL').price,61.5);near(hl.get('SOL').funding,.0000125);near(hl.get('kBONK').price,.02);
  const asked=[],src=liveSources(async(url,o={})=>{asked.push([url,o.method??'GET',o.body??'']);
    if(url.includes('geckoterminal'))return {data:{attributes:{ohlcv_list:[[1,1,1,1,1,1]]}}};
    if(url.includes('hyperliquid'))return [{universe:[{name:'SOL'}]},[{midPx:'60',funding:'0'}]];
    return {pairs:[{pairAddress:of('SOL').pool,priceUsd:'61',baseToken:{address:of('SOL').mint}},{pairAddress:of('WIF').pool,priceUsd:'7',baseToken:{address:of('SOL').mint}}]};});
  await src.candles(of('WIF').pool,of('WIF').mint);assert.match(asked[0][0],new RegExp('^https://api\\.geckoterminal\\.com/api/v2/networks/solana/pools/'+of('WIF').pool+'/ohlcv/hour\\?.*limit=200.*token='+of('WIF').mint));
  near((await src.perps()).get('SOL').price,60);assert.equal(asked[1][0],'https://api.hyperliquid.xyz/info');assert.equal(asked[1][1],'POST');assert.equal(JSON.parse(asked[1][2]).type,'metaAndAssetCtxs');
  const p=await src.pools([of('SOL').pool,of('WIF').pool]);assert.match(asked[2][0],/api\.dexscreener\.com\/latest\/dex\/pairs\/solana\//);near(p.get(of('SOL').pool),61);assert.equal(p.has(of('WIF').pool),false,'another coin in front: not our price');
});
test('F13. the worker: practice only, never with real money on; the page says what can go wrong',()=>{
  const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),r=src('runner.mjs'),p=src('deskpage.mjs');
  assert.match(r,/createFalls\(\{state,[^\n]*on:\(\)=>running&&!live&&!botOn/);assert.match(r,/setInterval\(\(\)=>\{void falls\.tick\(\)/);assert.match(r,/clearInterval\(fallTimer\)/);assert.match(r,/falls:live\|\|botOn\?null:fallsView\(state,running\)/);
  assert.match(p,/id="fallcard"/);assert.match(p,/A bet on a fall can lose more than a buy/);
  assert.doesNotMatch(src('falls.mjs'),/sendTransaction|signTransaction|SECRET|(wallet|botkey|botmode|botrun|usdc|usdcbot|mode)\.mjs|\/exchange/i,'no real-money module, no order endpoint');
});
test('F14. visitors see coins and numbers only, and only when there is something',()=>{
  const s={mode:'paper',running:true,runFor:1,at:1,cash:1,start:1,closed:0,wins:0,losses:0,today:0,open:0,realized:0,curve:[],positions:[],learn:{journal:{rows:[]}}};
  assert.ok(!('falls' in watchView(s)));
  const v=watchView({...s,falls:{since:1,stake:61,running:true,coins:23,n:1,wins:1,net:2,avg:3,avgWo3:null,other:.1,need:30,verdict:'too few',skipped:0,hidden:'ZZ1',open:[{coin:'WIF',at:1,src:'perp',pct:1,net:.6,entry:'ZZ2'}],done:[{coin:'PNUT',at:1,out:2,why:'the price fell 6%',src:'pool',pct:5,net:3,mint:'ZZ3'}]}});
  assert.equal(v.falls.net,2);assert.equal(v.falls.open[0].coin,'WIF');assert.equal(v.falls.done[0].why,'the price fell 6%');assert.doesNotMatch(JSON.stringify(v),/ZZ/);
});
// A bet on WIF at 100, then the bot is not looking for "hours" hours. candles = [minutes after the bet, open, high, low, close].
async function away(candles,{hours=72,today=93,noPast=false}={}){
  const w=world();w.jump('WIF');await w.run(5);const b=w.state.falls.open[0],at=b.at,from=Math.ceil(w.now/300000)*300;
  if(candles)w.past.set('WIF',candles.map(([m,...c])=>[from+m*60,...c]));w.noPast=noPast;w.price.set('WIF',today);w.on=false;w.now+=hours*HOUR;w.on=true;await w.run(1);
  return {w,at,done:w.state.falls.done[0]};
}
const costs=SOL_USD*.001+.04;
test('F15. after a long stop a bet ends where it would have ended, never at the price of the moment the bot is back',async()=>{
  const up=await away([[60,101,103,99,102],[180,105,160,104,150]]);assert.match(up.done.why,/rose 10%/);assert.ok(Math.abs(up.done.net-(SOL_USD*(1-1.1)-costs))<.2,'the stop, not the 7% fall seen later: '+up.done.net);
  assert.ok(up.done.out-up.at<4*HOUR);
  const down=await away([[60,99,99,93,95],[180,100,150,99,150]],{today:150});assert.match(down.done.why,/fell 6%/);assert.ok(Math.abs(down.done.net-(SOL_USD*.06-costs))<.2,String(down.done.net));
  const quiet=await away(Array.from({length:144},(_,i)=>[i*5,101,102,99,101]),{today:150});assert.match(quiet.done.why,/12 hours/);assert.ok(Math.abs(quiet.done.net-(SOL_USD*(1-1.01)-costs))<.2);near(quiet.done.out,quiet.at+12*HOUR);
});
test('F16. when what happened cannot be read, the bet waits, and after a day more it is not counted',async()=>{
  const soon=await away(null,{hours:3,noPast:true});assert.deepEqual(soon.w.open(),['WIF']);assert.equal(soon.w.state.falls.n,0);
  const long=await away(null,{noPast:true});assert.deepEqual(long.w.open(),[]);assert.equal(long.w.state.falls.n,0);assert.equal(long.w.state.falls.void,1);near(long.w.state.falls.net,0);
  assert.equal(fallsView(long.w.state,true).void,1);
  const still=await away(null,{hours:3,today:101});assert.deepEqual(still.w.open(),['WIF'],'nothing ended it: it goes on');
});
test('F17. candles are only asked for once the hour is surely finished',async()=>{
  const w=world({now:T});w.jump('WIF');await w.run(2);assert.equal(w.asked.length,0,'2 minutes past');await w.run(2);assert.ok(w.asked.length>0);
});
test('F18. coins whose candles will not come do not hold up the others',async()=>{
  const w=world();for(const c of COINS.slice(0,5))w.dead.add(c.pool);w.jump('WIF',1.4);w.jump('GRASS');await w.run(7);
  assert.equal(new Set(w.asked).size,23,'every coin was asked');assert.deepEqual(w.open(),['GRASS'],'and the jump is bet on, before 10 minutes past: the dead ones are given up for this hour');
  await w.run(10);for(const c of COINS.slice(0,5))assert.ok(w.asked.filter(p=>p===c.pool).length<=2,c.coin);
});
test('F19. when the futures list does not answer, a coin it never listed is not bet on',async()=>{
  const w=world();w.missing.add('PNUT');w.jump('WIF');await w.run(5);assert.deepEqual(w.open(),['WIF']);
  w.perpsDown=true;w.now=T+HOUR+4*60000;w.candles.set(of('PNUT').pool,rows(END+3600,{jump:1.6}));await w.run(8);
  assert.deepEqual(w.open(),['WIF']);assert.equal(w.state.falls.skipped,1);
});
test('F20. a last candle 5 times off is not believed; the price of PENGU comes from a pool that site knows; the candles of a gap come from the futures market',async()=>{
  const broken=rows(END).map((r,i,l)=>i===l.length-1?[r[0],r[1],r[2]*10,r[3],r[4]*10,r[5]]:r);assert.equal(jumpScore(broken,END),null);
  assert.equal(of('PENGU').priceAt,'FAqh648xeeaTqL7du49sztp9nfj5PjRQrfvaMccyd9cz');assert.equal(of('WIF').priceAt,of('WIF').pool);
  const asked=[],src=liveSources(async(url,o={})=>{asked.push([url,o.body??'']);
    if(url.includes('hyperliquid'))return [{t:600000,o:'1',h:'2',l:'0.5',c:'1.5',v:'9'}];
    return {pairs:[{pairAddress:of('PENGU').priceAt,priceUsd:'0.003',baseToken:{address:of('PENGU').mint}}]};});
  assert.deepEqual(await src.past('kBONK',600000,900000),[[600,1,2,.5,1.5]]);assert.equal(asked[0][0],'https://api.hyperliquid.xyz/info');
  assert.deepEqual(JSON.parse(asked[0][1]),{type:'candleSnapshot',req:{coin:'kBONK',interval:'5m',startTime:600000,endTime:900000}});
  near((await src.pools([of('PENGU').priceAt])).get(of('PENGU').priceAt),.003);
  assert.match(readFileSync(new URL('../deskpage.mjs',import.meta.url),'utf8'),/When that list does not answer, the pool price/);
});
test('F21. a break that begins seconds before the 12 hours are up still ends the bet',async()=>{
  const w=world();w.jump('WIF');await w.run(5);const b=w.state.falls.open[0],end=b.at+12*HOUR;w.price.set('WIF',97);
  w.now=end-4000;await w.falls.tick();assert.deepEqual(w.open(),['WIF']);w.now=end+6*60000;await w.falls.tick();
  assert.deepEqual(w.open(),[]);const d=w.state.falls.done[0];assert.match(d.why,/12 hours/);assert.ok(Math.abs(d.net-(SOL_USD*.03-costs))<.2,String(d.net));near(d.out,end);
});
test('F22. what happens after the 12 hours does not count, also inside the same 5 minutes',async()=>{
  for(const [high,low] of [[112,100],[100,90]]){
    const w=world();w.jump('WIF');await w.run(5);const b=w.state.falls.open[0];b.at+=10000;b.seenAt+=10000;const end=b.at+12*HOUR;
    const first=Math.floor(b.seenAt/300000),last=Math.floor(end/300000);
    w.past.set('WIF',Array.from({length:last-first+1},(_,i)=>[(first+i)*300,100,first+i===last?high:100,first+i===last?low:100,100]));
    w.on=false;w.now=end+HOUR;w.on=true;await w.falls.tick();const d=w.state.falls.done[0];assert.match(d.why,/12 hours/,high+'/'+low);assert.ok(Math.abs(d.net+costs)<.2,String(d.net));
  }
});
test('F23. a bet counted on the pool price for a while says so',async()=>{
  const w=world();w.jump('WIF');await w.run(5);w.perpsDown=true;w.price.set('WIF',99);await w.run(1);assert.equal(fallsView(w.state,true).open[0].src,'pool');
  w.price.set('WIF',93);await w.run(1);const d=fallsView(w.state,true).done[0];assert.match(d.why,/fell 7%/);assert.equal(d.src,'pool');
});
test('F24. while the time it was away cannot be read, the open bet says it is waiting',async()=>{
  const w=world();w.jump('WIF');await w.run(5);w.noPast=true;w.on=false;w.now+=10*60000;w.on=true;await w.run(1);
  const v=fallsView(w.state,true);assert.equal(v.open[0].waiting,true);assert.equal(watchView({mode:'paper',curve:[],positions:[],learn:{journal:{rows:[]}},falls:v}).falls.open[0].waiting,true);
  w.noPast=false;await w.run(1);assert.equal(fallsView(w.state,true).open[0].waiting,false);
  assert.match(readFileSync(new URL('../deskpage.mjs',import.meta.url),'utf8'),/x\.waiting\?/);
});
test('F25. it says how many of the coins can be bet on, and how many jumps could not be',async()=>{
  const w=world();for(const c of ['PNUT','RAY','ORCA','MEW','KMNO','HNT'])w.missing.add(c);await w.run(1);
  const v=fallsView(w.state,true);assert.equal(v.can,17);assert.equal(watchView({mode:'paper',curve:[],positions:[],learn:{journal:{rows:[]}},falls:v}).falls.can,17);
  const p=readFileSync(new URL('../deskpage.mjs',import.meta.url),'utf8');assert.match(p,/can be bet on/);assert.match(p,/f\.skipped/);
});
