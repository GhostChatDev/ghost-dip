// Practice data: every coin that comes near the buy rules is followed for 15 minutes and saved, bought or not. It never trades.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createFeed} from '../feed.mjs';
import {createGather,gatherLine,FOLLOW_MS} from '../gather.mjs';
import {startFeed} from '../net.mjs';
import {tapFeed} from '../engine.mjs';
import {createRecorder,readEvents} from '../record.mjs';
import {b58enc} from '../auth.mjs';

const id=n=>b58enc(Buffer.concat([Buffer.alloc(30,7),Buffer.from([n>>8,n&255])])),MINT=id(1),DEV=id(2),W=n=>id(100+n);
// A feed on a made-up clock. price is SOL per coin; SOL is $100, so 1e-7 is a $10,000 coin.
function world(t,over={}){
  const start=Date.UTC(2026,11,24,12);t.mock.timers.enable({apis:['Date'],now:start});
  const feed=createFeed(),saved=[],count={};let n=0,watched=new Set([MINT]);
  const g=createGather({feed,save:x=>saved.push(structuredClone(x)),count,watched:()=>watched,on:()=>true,...over});
  tapFeed(feed,(type,d)=>{if(type==='trade')g.trade(d);});feed.setSolUsd(100);feed.addToken({mint:MINT,creator:DEV,curve:id(3),sig:'born',reserve:1e9});const left=new Map([[MINT,1e9]]);
  const live=()=>{feed.setLink('portal',true);feed.setLink('rpc',true);feed.touch();};live();
  // Every trade says how many coins are left after it, as Pump.fun does: that is the proof that no trade is missing.
  // late = the trade reaches the bot so many seconds after its block
  const trade=(side,w,price,sol=.2,mint=MINT,late=0)=>{const tokens=sol/price,reserve=(left.get(mint)??1e9)+(side==='buy'?-tokens:tokens);left.set(mint,reserve);
    return feed.ingest({sig:'s'+(++n)+':0',mint,wallet:typeof w==='string'?w:W(w),side,sol,tokens,price,time:Date.now()-late*1000,reserve});};
  const wait=s=>{t.mock.timers.tick(s*1000);live();};
  // 16 buyers and 3 sellers in 19 seconds, the price going up: near the buy rules.
  const warm=(to=1e-7,mint=MINT)=>{for(let i=0;i<19;i++){trade(i%6===5?'sell':'buy',i,to*(.8+.2*i/18),.2+i/100,mint);wait(1);}};
  return {feed,g,saved,count,trade,wait,warm,start,watch:s=>{watched=s;}};
}
const until=(w,s,each)=>{for(let i=0;i<s;i+=5){each?.(i);w.wait(5);w.g.sweep();}};

test('G1. a coin near the buy rules is saved once with what it looked like, who bought it and where its price went',t=>{
  const w=world(t);w.warm();assert.ok(w.g.size()>=1);assert.equal(w.saved.length,0,'not before the 15 minutes are over');
  until(w,FOLLOW_MS/1000+10,i=>w.trade('buy',30+i%7,1e-7*(i<100?1+i/200:1.5-i/2000)));
  const l=w.saved.filter(x=>x.k==='near');assert.equal(l.length,1);const x=l[0];
  assert.equal(x.mint,MINT);assert.ok(x.at.cap>=6000&&x.at.cap<=20000,x.at.cap);assert.ok(x.at.buys>=10);assert.equal(x.at.dev,false);assert.ok(x.at.buyers30>=2&&x.at.topShare>0&&x.at.topShare<=1);
  assert.ok(x.buyers.length>=8&&x.buyers.length<=20);assert.ok(x.buyers.every((b,i,a)=>typeof b[0]==='string'&&b[1]>0&&(!i||a[i-1][1]>=b[1])),'biggest first');
  assert.ok(x.hi[1]>40&&x.hi[1]<80,x.hi);assert.ok(x.path.length>10);assert.ok(x.path.every((p,i,a)=>!i||p[0]>=a[i-1][0]));assert.equal(x.end,'time');assert.deepEqual(x.gaps,[]);assert.ok(x.to>=900&&x.to<=905);assert.equal(w.g.size(),0);
});
test('G2. the path is fine enough to try any exit on it later: +20% and -8% are found within a second or two',t=>{
  const w=world(t);w.warm();const [f]=w.g.open(),p0=f.p/100;w.wait(1);
  for(let i=1;i<=30;i++){w.trade('buy',i,p0*(1+i/100));w.wait(1);}
  for(let i=1;i<=50;i++){w.trade('sell',i,p0*(1.3-i/100));w.wait(1);}
  until(w,FOLLOW_MS/1000);const x=w.saved.find(l=>l.t===f.t&&l.k===f.k);
  const up=x.path.find(p=>p[1]>=20),down=x.path.find(p=>p[1]<=-8);assert.ok(up[1]<22&&down[1]>-10,JSON.stringify([up,down]));assert.ok(up[0]<down[0]);
});
test('G3. it saves when the early buyers and the creator sell',t=>{
  const w=world(t);w.warm();w.wait(20);w.trade('sell',3,1e-7,.3);w.wait(10);w.trade('sell',DEV,.9e-7,.5);w.wait(5);w.trade('sell',90,.9e-7,.5);
  until(w,FOLLOW_MS/1000);const x=w.saved.find(l=>l.k==='near'),i=x.buyers.findIndex(b=>b[0]===W(3));assert.ok(i>=0);
  assert.equal(x.out.length,1,'a wallet that had not bought is no early buyer');assert.equal(x.out[0][1],i);assert.equal(x.out[0][2],.3);assert.ok(x.dev>=x.out[0][0]+9&&x.dev<=x.out[0][0]+12,x.dev+' '+x.out[0]);
});
test('G4. a coin that fits the whole buy rule gets a second line from that moment; no coin gets more than that in an hour',t=>{
  const w=world(t);w.warm(.7e-7);assert.deepEqual(w.g.open().map(f=>f.k),['near']);
  for(let i=0;i<20;i++){w.trade('buy',40+i,(.7+i/50)*1e-7,.3);w.wait(1);}
  assert.deepEqual(w.g.open().map(f=>f.k),['near','rule']);assert.ok(w.g.open()[1].at.cap>=8000);
  until(w,FOLLOW_MS/1000+30,i=>w.trade(i%3?'buy':'sell',i%50,1e-7));assert.deepEqual(w.saved.map(x=>x.k).sort(),['near','rule']);
  w.warm();assert.equal(w.g.size(),0,'still the same hour');w.wait(3600);w.warm();assert.ok(w.g.size()>0,'an hour later it may come again');
});
test('G5. coins far from the rules are not saved',t=>{
  const w=world(t);w.warm(.3e-7);w.warm(5e-7);assert.equal(w.g.size(),0);
});
test('G6. seconds in which the coin was not watched, or the live feed was down, are written down as a gap, from the last look that was good',t=>{
  const more=w=>until(w,60,()=>w.trade('buy',5,1e-7));
  let w=world(t);w.warm();more(w);const g=w.g.open()[0],from=()=>Math.round((Date.now()-g.t)/1000);let was=from();w.watch(new Set());until(w,30,()=>w.trade('buy',7,.1e-7,.2,id(9)));w.watch(new Set([MINT]));w.trade('buy',6,1e-7);until(w,FOLLOW_MS/1000,()=>w.trade('buy',5,1e-7));
  let x=w.saved[0];assert.equal(x.gaps.length,1);assert.ok(x.gaps[0][0]>=was-5&&x.gaps[0][0]<=was,x.gaps+' '+was);assert.ok(x.gaps[0][1]>=was+30&&x.gaps[0][1]<=was+36,x.gaps+' '+was);assert.equal(x.end,'time','and it goes on after the gap');assert.ok(x.last>800);
  assert.equal(w.count.n,1);assert.equal(w.count.whole??0,0,'one with a gap does not count as followed to the end');
  t.mock.timers.reset();w=world(t);w.warm();more(w);was=Math.round((Date.now()-w.g.open()[0].t)/1000);w.wait(2);w.feed.setLink('rpc',false,'closed');w.g.lost();w.feed.setLink('rpc',true);w.trade('buy',5,1e-7);until(w,FOLLOW_MS/1000,()=>w.trade('buy',5,1e-7));
  x=w.saved[0];assert.equal(x.gaps.length,1,'a break between two looks is not missed');assert.ok(x.gaps[0][0]<=was+2&&x.gaps[0][1]>=was+2,x.gaps+' '+was);
});
test('G6b. a dead link that never said so: the gap starts at the last trade that came in from any coin',t=>{
  const w=world(t);w.warm();until(w,60,()=>w.trade('buy',5,1e-7));const was=Math.round((Date.now()-w.g.open()[0].t)/1000);
  until(w,60);w.trade('buy',5,1e-7);until(w,FOLLOW_MS/1000,()=>w.trade('buy',5,1e-7));const x=w.saved[0];assert.ok(x.gaps[0][0]>=was-6&&x.gaps[0][0]<=was,x.gaps+' '+was);
});
test('G6c. a coin that is not watched for two minutes is let go, and its place is free for a new one',t=>{
  const w=world(t);w.warm();until(w,60,()=>w.trade('buy',5,1e-7));w.watch(new Set());until(w,110,()=>w.trade('buy',7,.1e-7,.2,id(9)));assert.ok(w.g.size()>0);until(w,20,()=>w.trade('buy',7,.1e-7,.2,id(9)));
  assert.equal(w.g.size(),0);assert.ok(w.saved.every(x=>x.end==='lost'&&x.to<=70),JSON.stringify(w.saved.map(x=>[x.end,x.to])));assert.equal(w.count.n,1);assert.equal(w.count.whole??0,0);
});
test('G7. the counts: all, today and since when; a new day starts at zero but the total stays',t=>{
  const w=world(t);w.warm();until(w,FOLLOW_MS/1000+5,()=>w.trade('buy',5,1e-7));assert.equal(w.saved.length,2,'near the rules, and the moment it fitted them');assert.equal(w.count.n,1,'one coin');assert.equal(w.count.whole,1);assert.equal(w.count.today,1);assert.ok(w.count.since>=w.start);
  assert.match(gatherLine(w.count),/^Practice data: 1 coin saved, 1 today, 1 followed to the end\./);w.wait(86400);assert.match(gatherLine(w.count),/^Practice data: 1 coin saved, 0 today, 1 followed to the end\./);
  assert.match(gatherLine({}),/^Practice data: none yet/);assert.match(gatherLine(null),/off/);
});
test('G8. with the bot on real money it does nothing, and an error inside never reaches the feed',t=>{
  let on=false,w=world(t,{on:()=>on});w.warm();assert.equal(w.g.size(),0);on=true;w.warm();assert.ok(w.g.size()>0);
  t.mock.timers.reset();w=world(t,{watched:()=>{throw Error('x');},save:()=>{throw Error('disk');}});w.warm();assert.doesNotThrow(()=>until(w,FOLLOW_MS/1000+5,()=>w.trade('buy',5,1e-7)));assert.equal(w.g.size(),0);
  assert.equal(w.feed.trades(MINT).length>0,true);
});
test('G9. a stop of the server saves what was seen so far, marked as cut',t=>{
  const w=world(t);w.warm();until(w,60,()=>w.trade('buy',5,1e-7));w.g.stop();assert.ok(w.saved.length>=1);assert.ok(w.saved.every(x=>x.end==='stopped'&&x.to>=55));assert.equal(w.g.size(),0);assert.equal(w.count.n??0,0,'half a line is kept, but not counted: after the restart the coin gets a new one');
});
test('G10. it stays small: a wild coin gives a bounded line, and at most 60 lines are open at once',t=>{
  const w=world(t);w.warm();for(let i=0;i<4000;i++){w.trade(i%2?'buy':'sell',i%19,1e-7*(i%2?1.4:.8));w.wait(.2);if(i%25===0)w.g.sweep();}
  until(w,200);assert.ok(w.saved.length);for(const x of w.saved){assert.ok(x.path.length<=700,x.path.length);assert.ok(x.out.length<=60);assert.ok(JSON.stringify(x).length<14000,JSON.stringify(x).length);}
  t.mock.timers.reset();const v=world(t);for(let m=0;m<90;m++)for(let i=0;i<14;i++)v.trade(i%6===5?'sell':'buy',i,1e-7*(.9+i/140),.3,id(1000+m));
  assert.equal(v.g.size(),60);
});
test('G11. the lines go to their own day files with their own limit, away from the recording of the trades',t=>{
  const dir=fs.mkdtempSync(join(tmpdir(),'gd-les-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const rec=createRecorder({dir,capBytes:1e8});
  const w=world(t,{save:x=>rec.record('lesson',x)});w.warm();until(w,FOLLOW_MS/1000+5,()=>w.trade('buy',5,1e-7));
  const l=readEvents(dir);assert.ok(l.length>=1);assert.equal(l[0].type,'lesson');assert.equal(l[0].data.mint,MINT);
  const r=fs.readFileSync(new URL('../runner.mjs',import.meta.url),'utf8');assert.match(r,/join\(dir,'lessons'\)/);assert.match(r,/capBytes:1e8/);
});
test('G12. a coin that went quiet and then lost its place in the watch list is finished, also when its trades reach the bot some seconds late',t=>{
  // Another coin goes on trading, so the live feed itself is fine. The feed gives the place away 120 seconds after the block of the last trade.
  for(const late of [0,1,2,3]){
    const w=world(t),other=()=>w.trade('buy',7,.1e-7,.2,id(9));w.warm();until(w,60,()=>w.trade('buy',5,1e-7,.2,MINT,late));const end=Date.now()-5000-late*1000;
    for(let i=0;i<400;i++){other();w.wait(1);if(Date.now()-end>=120000)w.watch(new Set());if(i%5===late)w.g.sweep();}
    assert.equal(w.g.size(),0);assert.deepEqual(w.saved.map(x=>x.end),['quiet','quiet'],late+' s late');assert.ok(w.saved.every(x=>!x.gaps.length));assert.equal(w.count.whole,1);t.mock.timers.reset();
  }
  const w=world(t);w.warm();until(w,60,()=>w.trade('buy',5,1e-7));until(w,150,()=>w.trade('buy',7,.1e-7,.2,id(9)));assert.equal(w.g.size(),2,'while it is watched it goes on, a trade may still come');
});
test('G13. a sale that happened just before the line began but came in just after is in the line, at second 0',t=>{
  const w=world(t);for(let i=0;!w.g.size();i++){w.wait(1);w.trade(i%6===5?'sell':'buy',i,1e-7*(.8+i/90),.2+i/100);}const f=w.g.open()[0];assert.equal(f.t,Date.now());assert.equal(f.at.dev,false);w.wait(.4);w.trade('sell',DEV,1e-7,2,MINT,1.5);w.trade('sell',3,1e-7,.3,MINT,1.5);until(w,FOLLOW_MS/1000+5,()=>w.trade('buy',5,1e-7));
  const x=w.saved.find(l=>l.t===f.t&&l.k===f.k);assert.equal(x.dev,0);const i=x.buyers.findIndex(b=>b[0]===W(3));assert.ok(x.out.some(o=>o[0]===0&&o[1]===i&&o[2]===.3),JSON.stringify(x.out));
  t.mock.timers.reset();const v=world(t);v.warm();const y=v.g.open()[0];v.wait(100);v.trade('sell',3,1e-7,.3,MINT,90);const o=v.g.open()[0].out;assert.ok(o[0][0]<=Math.round((Date.now()-y.t)/1000)-89,'a sale found later by the repair stands at its own second');
});
test('G14. the bot\'s own exit gives the same result on the saved line as on every single trade, also for a coin with three trades a second',t=>{
  let clock=Date.UTC(2026,11,24,12),seed=7;t.mock.timers.enable({apis:['Date'],now:clock});const rnd=()=>(seed=(Math.imul(seed,1103515245)+12345)&0x7fffffff)/0x7fffffff,step=ms=>t.mock.timers.tick(ms);
  const fixed=(path,up,down)=>path.find(x=>x[1]>=up||x[1]<=down)??null,trail=(path,d)=>{let top=0;for(const x of path){top=Math.max(top,x[1]);if((100+x[1])/(100+top)<=1-d/100)return x;}return null;};let lines=0,late=0,big=0;
  for(const [rate,drift] of [[2,.001],[3,.0005],[3,.002]])for(let k=0;k<9;k++){
    const feed=createFeed(),saved=[],truth=[],g=createGather({feed,save:x=>saved.push(structuredClone(x)),count:{},on:()=>true,watched:()=>new Set([MINT])});
    tapFeed(feed,(type,d)=>{if(type!=='trade')return;const f=g.open().find(x=>x.k==='near');g.trade(d);if(f)truth.push([(Date.now()-f.t)/1000,(feed.quote(MINT).price/f.p-1)*100]);});
    feed.setSolUsd(100);feed.setLink('portal',true);feed.setLink('rpc',true);feed.addToken({mint:MINT,creator:DEV,curve:id(3),sig:'b'+k,reserve:1e9});let p=.8e-7,n=0;
    for(let i=0;i<9500;i++){step(100);if(rnd()<rate/10){p*=Math.exp((rnd()-.5)*.08+drift);feed.ingest({sig:'r'+rate+drift+k+'n'+(++n)+':0',mint:MINT,wallet:W(n%900),side:rnd()<.65?'buy':'sell',sol:.3,tokens:.3/p,price:p,time:Date.now(),reserve:1});}if(i%50===0){feed.touch();g.sweep();}}
    const x=saved.find(l=>l.k==='near');if(!x)continue;lines++;big=Math.max(big,JSON.stringify(x).length);const real=truth.filter(q=>q[0]<900);
    for(const [up,down] of [[20,-8],[40,-8],[100,-20]]){const a=fixed(real,up,down),b=fixed(x.path,up,down);assert.equal(!!a,!!b,JSON.stringify([up,down,a,b]));if(a){assert.equal(a[1]>0,b[1]>0,JSON.stringify([up,down,a,b]));assert.ok(Math.abs(a[0]-b[0])<=10,JSON.stringify([up,down,a,b]));}}
    const a=trail(real,15),b=trail(x.path,15);if(!!a!==!!b||a&&Math.abs(a[0]-b[0])>30)late++;
  }
  assert.ok(lines>=20,lines);assert.ok(late<=lines*.15,'trailing stop: '+late+' of '+lines);assert.ok(big<14000,big);
});
test('G15. a line that could not be written is not counted',t=>{
  const w=world(t,{save:()=>false});w.warm();until(w,FOLLOW_MS/1000+5,()=>w.trade('buy',5,1e-7));assert.equal(w.g.size(),0);assert.equal(w.count.n??0,0);
  const dir=fs.mkdtempSync(join(tmpdir(),'gd-les-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));assert.equal(createRecorder({dir}).record('lesson',{}),true);
  fs.writeFileSync(join(dir,'file'),'');assert.notEqual(createRecorder({dir:join(dir,'file','x')}).record('lesson',{}),true);
});
test('G16. followed coins that lost their place among the 24 are asked for on top: the ones that still trade, at most 10',t=>{
  const w=world(t);w.warm();w.wait(1);assert.deepEqual(w.g.wanted(),[MINT],'one coin once, also with two lines');w.trade('buy',5,2.5e-7);assert.deepEqual(w.g.wanted(),[MINT],'also when it rose out of the buy range');
  w.wait(130);assert.deepEqual(w.g.wanted(),[],'a quiet one is not');
  for(let m=0;m<25;m++)for(let i=0;i<14;i++)w.trade(i%6===5?'sell':'buy',i,1e-7*(.9+i/140),.3,id(1000+m));assert.equal(w.g.wanted().length,25,'the feed takes the first ones it has no place for');
});
class Sock{static all=[];static allow=1000;constructor(){this.readyState=1;this.subs=new Set();this.no=0;Sock.all.push(this);setTimeout(()=>this.onopen?.(),0);}close(){this.readyState=3;}
  send(x){const m=JSON.parse(x),say=o=>setTimeout(()=>this.onmessage?.({data:JSON.stringify(o)}),0);if(m.method==='logsUnsubscribe'){this.subs.delete(m.params[0]);return;}if(m.method!=='logsSubscribe')return;
    if(this.subs.size<Sock.allow){this.subs.add(m.id);(this.names??=new Map()).set(m.id,m.params[0].mentions[0]);say({id:m.id,result:m.id});}else{this.no++;say({id:m.id,error:{message:'no'}});}}
  get mints(){return [...this.subs].map(i=>this.names.get(i));}}
const nap=ms=>new Promise(r=>setTimeout(r,ms));
test('G17. these extra places never cost the bot one of its own: they come last, at most 10, and go first when the server allows fewer',async t=>{
  const paper=()=>{const f=createFeed();f.capSubs(()=>24);for(let i=0;i<40;i++)f.addToken({mint:id(2000+i),curve:id(3),creator:DEV,reserve:1e9,sig:'b'+i});return f;},extra=Array.from({length:14},(_,i)=>id(3000+i));
  for(const [allow,mine,more] of [[1000,24,10],[34,24,10],[28,24,null],[24,24,0]]){
    Sock.all=[];Sock.allow=allow;const f=paper(),link=startFeed(f,{WS:Sock,extra:()=>[...f.subs().slice(0,3),...extra]});for(let i=0;i<6;i++){await nap(15);link.sync();}
    const got=Sock.all.find(x=>x.subs.size).mints;assert.equal(got.filter(m=>f.subs().includes(m)).length,mine,'allowed '+allow);assert.equal(f.subs().length,24,'the bot keeps its 24');
    const n=got.filter(m=>extra.includes(m)).length;if(more===null)assert.ok(n<=4);else assert.equal(n,more,'allowed '+allow);
    assert.deepEqual([...link.watching()].sort(),[...got].sort());link.stop();
  }
});
test('G19. several refusals at once cost only the extra places, also while the other paper books hold coins',async t=>{
  for(const n of [0,2,5,8]){Sock.all=[];Sock.allow=28;const f=createFeed();f.capSubs(()=>24);for(let i=0;i<40;i++)f.addToken({mint:id(2000+i),curve:id(3),creator:DEV,reserve:1e9,sig:'b'+i});
    const own=f.subs(),link=startFeed(f,{WS:Sock,held:()=>own[0],also:()=>own.slice(1,1+n),extra:()=>Array.from({length:10},(_,i)=>id(3000+i))});t.after(()=>link.stop());for(let i=0;i<6;i++){await nap(15);link.sync();}await nap(15);
    assert.equal(f.subs(own[0]).length,24,n+' coins in the other books');assert.ok(own.every(m=>link.watching().has(m)));link.stop();}
});
test('G20. a followed coin that rose out of the buy range stands on an extra place, never on one of the bot\'s own; when the server gives no extra places nothing changes',async t=>{
  for(const allow of [1000,24]){Sock.all=[];Sock.allow=allow;const f=createFeed(),now=Date.now();f.capSubs(()=>24);f.setSolUsd(100);
    const add=(m,price,ago)=>{f.addToken({mint:m,curve:id(3),creator:DEV,reserve:1e9,sig:'b'+m});for(let i=0;i<4;i++)f.ingest({sig:m+i+':0',mint:m,wallet:W(i),side:'buy',sol:.2,tokens:.2/price,price,time:now-ago+i,reserve:1e9-(i+1)*.2/price});};
    const gone=Array.from({length:8},(_,i)=>id(4000+i)),young=Array.from({length:18},(_,i)=>id(5000+i));for(const m of young)add(m,6e-8,9000);for(const m of gone)add(m,4e-7,1000); // $6k coins on their way, and $40k coins that trade more
    const link=startFeed(f,{WS:Sock,extra:()=>gone});t.after(()=>link.stop());for(let i=0;i<8;i++){await nap(15);link.sync();}await nap(15);const w=link.watching();
    if(allow>24){assert.deepEqual(young.filter(m=>!w.has(m)),[],'every young coin is watched');assert.deepEqual(gone.filter(m=>!w.has(m)),[],'and every followed one');}
    else{assert.equal(w.size,24);assert.deepEqual([...w].sort(),[...f.subs()].sort(),'exactly the bot\'s own list, as before');}link.stop();}
});
test('G22. a followed coin whose price goes up and down around $15k keeps its extra place: no other coin is dropped and asked for again each time',async t=>{
  Sock.all=[];Sock.allow=1000;const f=createFeed(),now=Date.now();let k=0;f.capSubs(()=>24);f.setSolUsd(100);
  const add=(m,price,ago)=>{if(f.launchOf(m)===null)f.addToken({mint:m,curve:id(3),creator:DEV,reserve:1e9,sig:'b'+m});for(let i=0;i<4;i++)f.ingest({sig:m+(++k)+':0',mint:m,wallet:W(i),side:'buy',sol:.2,tokens:.2/price,price,time:now-ago+i+k,reserve:1e9-(i+1)*.2/price});};
  for(let i=0;i<30;i++)add(id(5000+i),6e-8,9000-i*50);const M=id(4000),link=startFeed(f,{WS:Sock,extra:()=>[M]});t.after(()=>link.stop());add(M,1.6e-7,1000);for(let i=0;i<4;i++){await nap(10);link.sync();}
  const own=()=>Sock.all.find(s=>s.names).mints.sort(),was=own();assert.ok(was.includes(M));assert.equal(was.length,25);
  for(let r=0;r<6;r++){add(M,r%2?1.6e-7:1.4e-7,900-r*100);link.sync();await nap(10);link.sync();await nap(5);assert.deepEqual(own(),was,'round '+r);}link.stop();
});
test('G21. a trade that was repaired late does not make the coin look alive longer than it was',t=>{
  const w=world(t);w.warm();w.wait(1);w.trade('buy',5,1.02e-7);w.wait(45);w.trade('buy',6,1.03e-7,.2,MINT,40);until(w,400);const s=w.saved.find(x=>x.k==='near');assert.ok(s.last<=s.path.at(-1)?.[0]+60&&s.last<20,'last trade at second '+s.last);
});
test('G18. the worker: extra places, the end of a link noticed at once, and only written lines counted',()=>{
  const r=fs.readFileSync(new URL('../runner.mjs',import.meta.url),'utf8');assert.match(r,/extra:\(\)=>live\|\|botOn\?\[\]:gather\?\.wanted\(\)\?\?\[\]/);assert.match(r,/if\(name==='rpc'&&!up\)gather\?\.lost\(\)/);assert.match(r,/save:x=>lessons\.record\('lesson',x\)===true/);
});
