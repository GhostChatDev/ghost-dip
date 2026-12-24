// Practice data: every coin that comes near the buy rules is followed for 15 minutes and saved, bought or not. It never trades.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createFeed} from '../feed.mjs';
import {createGather,gatherLine,FOLLOW_MS} from '../gather.mjs';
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
  const trade=(side,w,price,sol=.2,mint=MINT)=>{const tokens=sol/price,reserve=(left.get(mint)??1e9)+(side==='buy'?-tokens:tokens);left.set(mint,reserve);
    return feed.ingest({sig:'s'+(++n)+':0',mint,wallet:typeof w==='string'?w:W(w),side,sol,tokens,price,time:Date.now(),reserve});};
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
  assert.ok(x.hi[1]>40&&x.hi[1]<80,x.hi);assert.ok(x.path.length>10);assert.ok(x.path.every((p,i,a)=>!i||p[0]>=a[i-1][0]));assert.equal(x.end,'time');assert.equal(x.cut,null);assert.equal(w.g.size(),0);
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
test('G6. when the coin is no longer watched, or the live feed stops, the rest of the line is marked as not seen',t=>{
  let w=world(t);w.warm();until(w,60,()=>w.trade('buy',5,1e-7));w.watch(new Set());until(w,FOLLOW_MS/1000);
  let x=w.saved[0];assert.ok(x.cut>=55&&x.cut<=90,x.cut);assert.equal(w.count.n,1);assert.equal(w.count.whole??0,0,'a cut one does not count as followed to the end');
  t.mock.timers.reset();w=world(t);w.warm();until(w,60,()=>w.trade('buy',5,1e-7));w.feed.setLink('rpc',false,'closed');w.g.sweep();until(w,FOLLOW_MS/1000);x=w.saved[0];assert.ok(x.cut>=55&&x.cut<=90,x.cut);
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
  const w=world(t);w.warm();until(w,60,()=>w.trade('buy',5,1e-7));w.g.stop();assert.ok(w.saved.length>=1);assert.ok(w.saved.every(x=>x.end==='stopped'&&x.cut>=55));assert.equal(w.g.size(),0);
});
test('G10. it stays small: a wild coin gives a bounded line, and at most 60 lines are open at once',t=>{
  const w=world(t);w.warm();for(let i=0;i<4000;i++){w.trade(i%2?'buy':'sell',i%19,1e-7*(i%2?1.4:.8));w.wait(.2);if(i%25===0)w.g.sweep();}
  until(w,200);assert.ok(w.saved.length);for(const x of w.saved){assert.ok(x.path.length<=600,x.path.length);assert.ok(x.out.length<=60);assert.ok(JSON.stringify(x).length<12000,JSON.stringify(x).length);}
  t.mock.timers.reset();const v=world(t);for(let m=0;m<90;m++)for(let i=0;i<14;i++)v.trade(i%6===5?'sell':'buy',i,1e-7*(.9+i/140),.3,id(1000+m));
  assert.equal(v.g.size(),60);
});
test('G11. the lines go to their own day files with their own limit, away from the recording of the trades',t=>{
  const dir=fs.mkdtempSync(join(tmpdir(),'gd-les-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));const rec=createRecorder({dir,capBytes:1e8});
  const w=world(t,{save:x=>rec.record('lesson',x)});w.warm();until(w,FOLLOW_MS/1000+5,()=>w.trade('buy',5,1e-7));
  const l=readEvents(dir);assert.ok(l.length>=1);assert.equal(l[0].type,'lesson');assert.equal(l[0].data.mint,MINT);
  const r=fs.readFileSync(new URL('../runner.mjs',import.meta.url),'utf8');assert.match(r,/join\(dir,'lessons'\)/);assert.match(r,/capBytes:1e8/);
});
test('G12. a coin that went quiet and then lost its place in the watch list is finished: two minutes without a trade is its end',t=>{
  // Another coin goes on trading, so the live feed itself is fine.
  const run=quiet=>{const w=world(t),other=()=>w.trade('buy',7,.1e-7,.2,id(9));w.warm();until(w,60,()=>w.trade('buy',5,1e-7));until(w,quiet,other);return w;};
  const w=run(90);w.watch(new Set());w.g.sweep();assert.equal(w.saved.length,0,'90 seconds is not quiet enough');assert.ok(w.g.open().every(f=>f.cut>0));t.mock.timers.reset();
  const v=run(150);assert.equal(v.g.size(),2,'while it is watched it goes on, a trade may still come');assert.ok(v.g.open().every(f=>f.cut===null));
  v.watch(new Set());v.g.sweep();assert.equal(v.g.size(),0);assert.deepEqual(v.saved.map(x=>x.end),['quiet','quiet']);assert.ok(v.saved.every(x=>x.cut-x.last>=120));assert.equal(v.count.whole,1);
});
