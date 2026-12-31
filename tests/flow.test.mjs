// The "Buyers' week" practice (flow.mjs, JOURNAL.md tests 60 and 62): every day the 100 most traded futures are sorted by how much of the last 7 days'
// trading was buyers taking the price; a rise of the top fifth and a fall of the bottom fifth are bet on. On trial: it failed the luck check.
// Practice money only; nothing is signed or sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {deflateRawSync} from 'node:zlib';
import {FLOW,target,createFlow,flowView,flowFiles} from '../flow.mjs';
import {PRACTICE_USD} from '../bigrules.mjs';
import {watchView} from '../watch.mjs';
import {deskPage} from '../deskpage.mjs';

const DAY=86400000,D0=FLOW.from/DAY,src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),near=(a,b,m)=>assert.ok(Math.abs(a-b)<1e-6,(m??'')+' '+a+' is not '+b);
const name=i=>'C'+String(i).padStart(2,'0')+'USDT';
// 50 coins: the higher the number, the more of its trading was buyers. All swing alike (+1% and -1% in turn), so each side shares evenly.
const wiggle=d=>100*(d%2?1.01:1);
function market({n=50,first=D0-200}={}){
  const coins=new Map();for(let i=0;i<n;i++)coins.set(name(i),{first,price:wiggle,vol:()=>1e6,buy:()=>1e6*(.4+i*.004)});
  coins.set('BTCUSDT',{first,price:wiggle,vol:()=>9e6,buy:()=>9e6*.496}); // the clock, in the middle of the sorting
  return coins;
}
const row=(c,d)=>d<c.first||c.price(d)==null?null:[d,c.price(d),c.vol(d),c.buy(d)];
// The files of a day come at 10:00 the next day; a month file when the month is over.
function world({coins=market(),data={},rule=FLOW,at=D0*DAY+12*3600000}={}){
  const w={coins,data,now:at,on:true,asked:[],fail:null,late:{},saves:0};
  const there=(n,d)=>(d+1)*DAY+10*3600000<=w.now&&!(w.now<w.late[n+' '+d]),ask=x=>{w.asked.push(x);if(w.fail&&x.includes(w.fail))throw Error('down');};
  const names=async()=>{ask('names');return [...w.coins.keys()];};
  const day=async(n,d)=>{ask('day '+n+' '+d);const c=w.coins.get(n);if(!c||!there(n,d)||(w.stop!=null&&d>=w.stop)||w.holes?.(n,d))return null;const r=row(c,d);return r?[r]:null;};
  const month=async(n,m)=>{ask('month '+n+' '+m);const c=w.coins.get(n),[y,mm]=m.split('-').map(Number),out=[];for(let d=Date.UTC(y,mm-1)/DAY;d<Date.UTC(y,mm)/DAY;d++){const r=there(n,d)&&row(c,d);if(r)out.push(r);}return out.length?out:null;};
  w.bot=createFlow({data,names,month,day,rule,now:()=>w.now,on:()=>w.on,save:()=>{w.saves++;},wait:async()=>{}});
  w.run=async(days=1)=>{for(let i=0;i<days*24;i++){w.now+=3600000;for(let k=0;k<3;k++)await w.bot.tick();}};
  w.ticks=async(n=200)=>{for(let i=0;i<n;i++)await w.bot.tick();};
  return w;
}
// The history a target is made from: {coin: {f, h:[rows]}} of the days before d, and the day d itself.
const hist=(coins,d,back=40)=>Object.fromEntries([...coins].map(([n,c])=>[n,{f:c.first,h:Array.from({length:back+1},(_,i)=>row(c,d-back+i)).filter(Boolean)}]));
const sides=t=>[Object.entries(t).filter(x=>x[1]>0).map(x=>x[0]).sort(),Object.entries(t).filter(x=>x[1]<0).map(x=>x[0]).sort()];

test('F1. the settings are the tested ones: 100 coins, a fifth a side, 7 days of buyers, 30 days of swing, listed 60 days, no coin over a tenth, 0.1% cost, no change under $10, from 1 December 2026',()=>{
  assert.deepEqual([FLOW.size,FLOW.fifth,FLOW.share,FLOW.swing,FLOW.age,FLOW.cap,FLOW.fee,FLOW.minUsd,FLOW.from,FLOW.need,FLOW.start,FLOW.least],[100,5,7,30,60,.1,.001,10,Date.UTC(2026,11,1),180,PRACTICE_USD,40]);
});
test('F2. the fifth with the most buying is bet on to rise, the fifth with the least to fall, half the account each, shared by 1/swing',()=>{
  const t=target(hist(market(),D0),D0),[up,down]=sides(t);
  assert.deepEqual(up,Array.from({length:10},(_,i)=>name(40+i)));assert.deepEqual(down,Array.from({length:10},(_,i)=>name(i)));
  near(Object.values(t).filter(x=>x>0).reduce((a,b)=>a+b,0),.5);near(Object.values(t).filter(x=>x<0).reduce((a,b)=>a+b,0),-.5);near(t[name(45)],.05,'all swing alike');
  const c=market();c.get(name(49)).price=d=>100*(d%2?1.2:1);const u=target(hist(c,D0),D0);assert.ok(u[name(49)]<u[name(45)],'a wilder coin gets less');
});
test('F3. it only looks at days before the one it trades on',()=>{
  const c=market(),h=hist(c,D0),want=target(h,D0);
  for(const x of Object.values(h))x.h=x.h.map(r=>r[0]>=D0?[r[0],r[1]*3,r[2]*9,r[2]*9]:r);h[name(0)].h.push([D0+1,1,1e9,1e9]);
  assert.deepEqual(target(h,D0),want);
});
test('F4. left out: listed under 60 days, nothing traded the day before, no price on the day, index products; under 40 coins nothing',()=>{
  const c=market();c.get(name(49)).first=D0-40;c.get(name(48)).vol=d=>d===D0-1?0:1e6;c.get(name(47)).price=d=>d===D0?null:wiggle(d);
  c.set('BTCDOMUSDT',{first:D0-200,price:wiggle,vol:()=>1e9,buy:()=>1e9});
  const t=target(hist(c,D0,80),D0),[up]=sides(t);for(const n of [name(49),name(48),name(47),'BTCDOMUSDT'])assert.equal(t[n],undefined,n);assert.ok(up.includes(name(46)));
  assert.deepEqual(target(hist(market({n:30}),D0),D0),{});
  const many=market({n:130});for(let i=0;i<30;i++)many.get(name(i)).vol=()=>10;const m=target(hist(many,D0),D0);for(let i=0;i<30;i++)assert.equal(m[name(i)],undefined,'only the 100 most traded');
});
test('F5. a run: history from the month files, then day by day as the files come; costs 0.1%, the result follows the closing prices',async()=>{
  const w=world();w.coins.get(name(49)).price=d=>d===D0+1?wiggle(d)*1.1:wiggle(d);
  await w.ticks();assert.equal(w.data.days?.length??0,0,'the files of the first day are not there yet');
  assert.ok(w.asked.includes('month '+name(0)+' 2026-10')&&w.asked.includes('month '+name(0)+' 2026-11'));assert.ok(!w.asked.some(x=>x.startsWith('month')&&x.endsWith('2026-12')));
  await w.run(1);assert.equal(w.data.days.length,1);const gross=Object.values(w.data.pos).reduce((a,p)=>a+Math.abs(p.usd),0);near(gross,610);near(w.data.pos[name(45)].usd,30.5);near(w.data.pos[name(5)].usd,-30.5);
  near(w.data.net,-.61,'0.1% of $610 to open');
  const before=w.data.net;await w.run(1);assert.equal(w.data.days.length,2);
  const day2=w.data.days[1][1];assert.ok(day2>2.8&&day2<3.1,'the coin bet to rise went 10% up: about $3, less the small cost of squaring: '+day2);near(w.data.net,before+day2);
});
test('F6. a change under $10 is not made, and a position that is no longer wanted is closed in full',async()=>{
  const w=world({rule:{...FLOW,start:100}});await w.run(2);assert.deepEqual(w.data.pos,{},'$5 a coin is under the smallest order');assert.equal(w.data.net,0);
  const x=world();await x.run(1);const had=x.data.pos[name(0)].usd;assert.ok(had<0);
  x.coins.get(name(0)).buy=()=>1e6*.99;x.coins.get(name(45)).buy=()=>1e6*.5;await x.run(12);
  assert.ok(x.data.pos[name(0)].usd>0,'it moved to the other side as the weekday books turned');assert.equal(x.data.pos[name(45)],undefined,'closed in full');
});
test('F7. a file that is late holds the day back for a held coin; a coin whose files stop is sold at its last price after 4 days',async()=>{
  const w=world();await w.run(1);assert.equal(w.data.days.length,1);
  w.late[name(45)+' '+(D0+1)]=(D0+3)*DAY+10*3600000;await w.run(1);assert.equal(w.data.days.length,1,'it waits');await w.run(2);assert.equal(w.data.days.length,4,'caught up');
  const x=world();await x.run(1);x.coins.get(name(45)).price=d=>d>D0?null:wiggle(d);await x.run(3);assert.equal(x.data.days.length,1,'still waiting for it');
  await x.run(3);assert.ok(x.data.days.length>=3);assert.equal(x.data.pos[name(45)],undefined);
});
test('F8. a question that fails changes nothing and is asked again; off, nothing is asked',async()=>{
  const w=world();await w.run(1);const was=JSON.stringify({n:w.data.net,p:w.data.pos,d:w.data.days});
  w.fail='day '+name(7)+' '+(D0+1);await w.run(1);assert.equal(JSON.stringify({n:w.data.net,p:w.data.pos,d:w.data.days}),was);w.fail=null;await w.run(1);assert.ok(w.data.days.length>=2);
  const x=world();x.on=false;await x.run(2);assert.deepEqual(x.asked,[]);assert.deepEqual(x.data,{});
  const y=world();await y.run(1);const n=y.asked.length;const z=world({data:JSON.parse(JSON.stringify(y.data)),at:y.now});await z.run(1);assert.equal(z.data.days.length,2,'a restart goes on');assert.ok(!z.asked.some(a=>a.startsWith('month')),'the past is not read twice');assert.ok(n>0);
});
test('F9. the card: nothing is judged before 180 days; then it must have made money, also without its 5 best days',()=>{
  const st=(n,f)=>({since:D0,day:D0+n,net:Array.from({length:n},(_,i)=>f(i)).reduce((a,b)=>a+b,0),pos:{AUSDT:{usd:30,px:1},BUSDT:{usd:-30,px:1}},days:Array.from({length:n},(_,i)=>[D0+i,f(i),f(i)/610])}),v=(n,f)=>flowView(st(n,f),true);
  assert.equal(flowView({},true),null);assert.equal(v(179,()=>1).verdict,'too few');assert.equal(v(180,()=>1).verdict,'passing');assert.equal(v(180,()=>-1).verdict,'failing');assert.equal(v(200,i=>i<5?100:-1).verdict,'failing','only by its five best days');
  const x=v(10,()=>2);near(x.net,20);near(x.account,630);assert.equal(x.days,10);assert.deepEqual(x.up.map(p=>p.coin),['A']);assert.deepEqual(x.down.map(p=>p.coin),['B']);assert.equal(x.recent.length,7);assert.equal(x.recent[0].at,(D0+9)*DAY);assert.equal(x.running,true);
});
test('F10. only Binance\'s public files are asked; a day or a month of prices is read from the ZIP',async()=>{
  const zip=text=>{const data=deflateRawSync(Buffer.from(text)),name=Buffer.from('a.csv'),head=Buffer.alloc(30),dir=Buffer.alloc(46),end=Buffer.alloc(22);
    head.writeUInt32LE(0x04034b50,0);head.writeUInt16LE(8,8);head.writeUInt32LE(data.length,18);head.writeUInt16LE(name.length,26);
    dir.writeUInt32LE(0x02014b50,0);dir.writeUInt16LE(8,10);dir.writeUInt32LE(data.length,20);dir.writeUInt16LE(name.length,28);dir.writeUInt32LE(0,42);
    end.writeUInt32LE(0x06054b50,0);end.writeUInt32LE(30+name.length+data.length,16);return Buffer.concat([head,name,data,dir,name,end]);};
  const sent=[],t=Date.UTC(2026,11,2),csv='open_time,open,high,low,close,volume,close_time,quote_volume,count,taker_buy_volume,taker_buy_quote_volume,ignore\n'+[t,1,2,.5,1.5,10,t+DAY-1,15000,7,6,9000,0].join(',');
  const s=flowFiles(async u=>{sent.push(u);return u.endsWith('.zip')?zip(csv):null;});
  assert.deepEqual(await s.day('AAAUSDT',t/DAY),[[t/DAY,1.5,15000,9000]]);assert.deepEqual(await s.month('AAAUSDT','2026-11'),[[t/DAY,1.5,15000,9000]]);
  for(const u of sent)assert.match(u,/^https:\/\/s3-ap-northeast-1\.amazonaws\.com\/data\.binance\.vision\/data\/futures\/um\/(daily|monthly)\/klines\/AAAUSDT\/1d\/AAAUSDT-1d-2026-1[12](-\d\d)?\.zip$/);
  assert.equal(await flowFiles(async()=>null).day('AAAUSDT',t/DAY),null);assert.equal(await flowFiles(async()=>Buffer.from('nonsense')).day('AAAUSDT',t/DAY),null,'a broken file is as good as none');
});
test('F11. the worker keeps it in its own file, the page shows it, a visitor sees it, and no real-money code knows it',()=>{
  const r=src('runner.mjs');assert.match(r,/createFlow\(\{data:flowData/);assert.match(r,/flow\.json/);assert.match(r,/flow:live\|\|botOn\?null:flowView\(/);
  const p=deskPage;assert.match(p,/id="flowcard"/);assert.match(p,/drawFlow\(s\.flow\)/);assert.match(p,/failed the luck check/);
  for(const f of ['lock.mjs','wallet.mjs','usdcbot.mjs'])assert.doesNotMatch(src(f),/flow\.mjs/);
  const seen=watchView({mode:'paper',running:true,flow:{running:true,n:1,days:1,net:2,account:612,verdict:'too few',up:[{coin:'A',usd:30}],down:[],recent:[],since:1,day:2,need:180,secret:'x'}});
  assert.equal(seen.flow.net,2);assert.equal(seen.flow.secret,undefined);assert.deepEqual(seen.flow.up,[{coin:'A',usd:30}]);
});
test('F12. one coin whose file keeps failing does not stop the days, nor the start: it is left out',async()=>{
  const w=world();w.fail='day '+name(20)+' ';await w.run(3);assert.ok(w.data.days.length>=2,'days booked: '+w.data.days.length);
  const x=world();x.fail='month '+name(20)+' ';await x.run(2);assert.equal(x.data.past,true);assert.ok(x.data.days.length>=1);
});
test('F13. when the store has no files at all it waits, and keeps its bets; a single day with no file at all is passed over, not booked',async()=>{
  const w=world();await w.run(1);const held=JSON.stringify(w.data.pos);w.stop=D0+1;await w.run(10);assert.equal(w.data.days.length,1,'nothing booked while the store is silent');assert.equal(JSON.stringify(w.data.pos),held);
  w.stop=null;await w.run(3);assert.ok(w.data.days.length>=11,'caught up: '+w.data.days.length);assert.ok(Object.keys(w.data.pos).length>=20);
  const x=world();await x.run(1);x.holes=(n,d)=>d===D0+1;await x.run(8);const booked=x.data.days.map(r=>r[0]);assert.ok(!booked.includes(D0+1),'no books for a day with no file');assert.ok(booked.includes(D0+2));assert.ok(Object.keys(x.data.pos).length>=20,'nothing was closed for it');
});
test('F14. a coin whose files were missing for a while is read again at once when they return, and is not taken for a new listing',async()=>{
  const w=world();w.holes=(n,d)=>n===name(20)&&d>D0&&d<=D0+14;await w.run(20);const c=w.data.coins[name(20)];assert.ok(c.f<=D0-60,'its first day is remembered: '+(D0-c.f));assert.ok(c.h.some(r=>r[0]===D0+16),'read again');
});
test('F15. files that come hours after Bitcoin\'s are waited for, not only those of held coins',async()=>{
  const w=world();await w.run(1);for(const n of w.coins.keys())if(!w.data.pos[n]&&n!=='BTCUSDT')w.late[n+' '+(D0+1)]=(D0+2)*DAY+15*3600000;
  await w.run(1);assert.equal(w.data.days.length,1,'it waits for them');await w.run(1);assert.ok(w.data.days.length>=2);assert.ok(w.data.coins[name(20)].h.some(r=>r[0]===D0+1),'and read them');
});
test('F16. two days in a row with no files are passed over too, and the weekday book after a hole is not emptied',async()=>{
  const w=world();await w.run(1);w.holes=(n,d)=>d===D0+3||d===D0+4;await w.run(16);const booked=w.data.days.map(r=>r[0]);
  assert.ok(!booked.includes(D0+3)&&!booked.includes(D0+4));assert.ok(booked.includes(D0+8),'it went on: '+booked.length);assert.ok(w.data.books.every(b=>Object.keys(b).length>=20),'every weekday book holds its bets');
});
test('F17. a Bitcoin file that keeps failing for one day is passed over after 4 days, when later ones read fine',async()=>{
  const w=world();await w.run(1);w.fail='day BTCUSDT '+(D0+3);await w.run(14);const booked=w.data.days.map(r=>r[0]);assert.ok(!booked.includes(D0+3));assert.ok(booked.includes(D0+6),'it went on');
});
