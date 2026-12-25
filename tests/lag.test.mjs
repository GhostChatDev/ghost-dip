// A few coins can flood the free Solana link with messages that are no trades. Then every price arrives late. Fake data, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createFeed} from '../feed.mjs';
import {startFeed} from '../net.mjs';
import {feedLine} from '../desk.mjs';
import {b58encode,b58decode,PUMP_ID,TRADE_DISC} from '../pumplogs.mjs';
const id=n=>{const b=Buffer.alloc(32,7);b.writeUInt16BE(n+1,30);return b58encode(b);};
const trade=(mint,time)=>{const b=Buffer.alloc(113);Buffer.from(TRADE_DISC,'hex').copy(b,0);b58decode(mint).copy(b,8);b.writeBigUInt64LE(500000000n,40);b.writeBigUInt64LE(1000000000000n,48);b[56]=1;b58decode(id(900)).copy(b,57);b.writeBigInt64LE(BigInt(Math.floor(time/1000)),89);b.writeBigUInt64LE(1n,97);b.writeBigUInt64LE(1073000000000000n,105);
  return [`Program ${PUMP_ID} invoke [1]`,'Program data: '+b.toString('base64'),`Program ${PUMP_ID} success`];};
const NOISY=id(1),BUSY=id(2),CALM=id(3),NOISY2=id(4);let sig=0;
function world(t,{thin=()=>true,held=()=>null,also=()=>[],extra=()=>[],apart=()=>[]}={}){
  const real=Date.now;let now=1.8e12;Date.now=()=>now;t.after(()=>{Date.now=real;});
  const socks=[];class WS{constructor(u){this.u=u;this.readyState=1;this.sub=new Map();socks.push(this);}send(x){const m=JSON.parse(x);if(m.method==='logsSubscribe'){this.sub.set(m.params[0].mentions[0],m.id);this.onmessage({data:JSON.stringify({id:m.id,result:m.id})});}if(m.method==='logsUnsubscribe')for(const [k,v] of this.sub)if(v===m.params[0])this.sub.delete(k);}close(){}}
  const f=createFeed();f.capSubs(()=>24);for(const m of [NOISY,BUSY,CALM,NOISY2])f.addToken({mint:m,creator:id(800),reserve:1e9});
  const link=startFeed(f,{WS,thin,held,also,extra,apart});t.after(()=>link.stop());for(const s of socks)s.onopen();
  const rpc=socks.find(s=>s.u.includes('solana'));
  const say=(m,logs,err=null)=>{const n=rpc.sub.get(m);if(n)rpc.onmessage({data:JSON.stringify({method:'logsNotification',params:{subscription:n,result:{value:{signature:'s'+(++sig),err,logs}}}})});};
  // One window of 10 seconds: many messages of the noisy coins without a trade, and trades that arrive `late` ms after they happened.
  const run=late=>{for(let i=0;i<10;i++){now+=1000;for(let k=0;k<60;k++)say(NOISY,[],{x:1});for(let k=0;k<30;k++)say(NOISY2,[]);for(let k=0;k<15;k++)say(BUSY,trade(BUSY,now-late));say(CALM,trade(CALM,now-late));}now+=1100;say(CALM,[]);};
  // The same with the numbers given: [coin, messages without a trade, trades] in 10 seconds.
  const mix=(late,rows,ghosts=[])=>{for(let i=0;i<10;i++){now+=1000;for(const [m,n,k] of rows)for(const [c,l] of [[n,[]],[k,null]])for(let j=Math.floor(c*i/10);j<Math.floor(c*(i+1)/10);j++)say(m,l??trade(m,now-late));for(const [g,n] of ghosts)for(let j=0;j<n/10;j++)rpc.onmessage({data:JSON.stringify({method:'logsNotification',params:{subscription:g,result:{value:{signature:'g'+(++sig),err:{x:1},logs:[]}}}})});}now+=1100;say(CALM,[]);};
  return {f,link,run,mix,rpc,add:ms=>{now+=ms;},on:m=>rpc.sub.has(m),say,trade:late=>trade(CALM,now-late)};
}
test('D1. prices that arrive late: the noisiest coin goes first, one at a time, and never a coin that really trades',t=>{
  const w=world(t);w.run(6000);assert.equal(w.on(NOISY),false);assert.equal(w.on(NOISY2),true);w.link.sync();assert.equal(w.on(NOISY),false,'it does not come back at the next look');
  w.run(6000);assert.equal(w.on(NOISY2),true,'first the messages that were already on their way');w.run(6000);w.run(6000);assert.equal(w.on(NOISY2),false);w.run(6000);w.run(6000);assert.ok(w.on(BUSY)&&w.on(CALM));w.add(180000);w.link.sync();assert.equal(w.on(NOISY),false,'still away after 4 minutes');w.add(-60000);
  w.add(310000);w.f.addToken({mint:NOISY,creator:id(800),reserve:1e9});w.link.sync();assert.equal(w.on(NOISY),true,'after 5 minutes it may come back');
});
test('D2. prices that arrive on time: nothing is dropped',t=>{const w=world(t);for(let i=0;i<5;i++)w.run(1000);assert.ok([NOISY,NOISY2,BUSY,CALM].every(w.on));});
test('D3. a coin that a paper book holds is never dropped, and neither is any coin for the real-money bot',t=>{
  const w=world(t,{held:()=>NOISY,also:()=>[NOISY2]});for(let i=0;i<4;i++)w.run(6000);assert.ok(w.on(NOISY)&&w.on(NOISY2));
  const r=world(t,{thin:()=>false});for(let i=0;i<4;i++)r.run(6000);assert.ok(r.on(NOISY)&&r.on(NOISY2));assert.equal(r.f.status().lag,null,'and its Desk text stays as it was');
});
test('D4. the Desk says how late the prices arrive, only while that is known',t=>{
  const w=world(t);w.run(6000);const s={...w.f.status(),up:true,blind:false};assert.ok(s.lag>=6000&&s.lag<7000,s.lag);assert.match(feedLine(s),/Prices arrive 6\.\d s after the trade: too late to buy\./);
  assert.match(feedLine({...s,lag:1200}),/Prices arrive 1\.2 s after the trade\.$/);assert.doesNotMatch(feedLine({...s,lag:null}),/arrive/);w.add(61000);assert.equal(w.f.status().lag,null);
});
test('D5. the worker switches it on for paper only',()=>{assert.match(fs.readFileSync(new URL('../runner.mjs',import.meta.url),'utf8'),/thin:\(\)=>!live&&!botOn/);});
test('D6. a coin that trades is never dropped, also when most of its messages are failed ones: that is what a hot coin looks like',t=>{
  const w=world(t);for(let i=0;i<4;i++)w.mix(6000,[[BUSY,900,8],[CALM,0,20],[NOISY,300,2]]);assert.ok(w.on(BUSY));assert.equal(w.on(NOISY),false);
});
test('D7. few messages or a small delay: nothing is dropped',t=>{
  const w=world(t);for(let i=0;i<4;i++)w.mix(6000,[[NOISY,80,0],[CALM,0,20]]);assert.ok(w.on(NOISY));const v=world(t);for(let i=0;i<4;i++)v.mix(1900,[[NOISY,500,0],[CALM,0,20]]);assert.ok(v.on(NOISY));for(let i=0;i<2;i++)v.mix(3100,[[NOISY,500,0],[CALM,0,20]]);assert.equal(v.on(NOISY),false);
});
test('D8. very few trades: it collects longer, and then still sees that they are late',t=>{const w=world(t);for(let i=0;i<7;i++)w.mix(9000,[[NOISY,2000,0],[CALM,0,1]]);assert.equal(w.on(NOISY),false);assert.ok(w.f.status().lag>=9000);});
test('D9. a held coin does not use up the turn, and messages of a coin that is already gone count for nobody',t=>{
  const w=world(t,{held:()=>NOISY});w.mix(6000,[[NOISY,900,0],[NOISY2,300,0],[CALM,0,20]]);assert.ok(w.on(NOISY));assert.equal(w.on(NOISY2),false);
  const v=world(t),gone=999;v.mix(6000,[[NOISY,300,0],[CALM,0,20]],[[gone,900]]);assert.equal(v.on(NOISY),false);
});
test('D10. a coin that was dropped does not come back on an extra place',t=>{const w=world(t,{extra:()=>[NOISY],apart:()=>[NOISY]});w.run(6000);w.link.sync();assert.equal(w.on(NOISY),false);});
test('D11. the real-money bot starts with the full list, and a clock that is set back does not keep a coin away',t=>{
  let paper=true;const w=world(t,{thin:()=>paper});w.run(6000);assert.equal(w.on(NOISY),false);paper=false;w.link.sync();assert.equal(w.on(NOISY),true);
  const v=world(t);v.run(6000);assert.equal(v.on(NOISY),false);v.add(-3600000);v.link.sync();assert.equal(v.on(NOISY),true);
});
test('D12. the delay of a broken link says nothing about the next one',t=>{
  const w=world(t);w.mix(6000,[[CALM,0,0]]);for(let i=0;i<9;i++){w.add(900);w.say(NOISY,[]);for(let k=0;k<40;k++)w.say(NOISY,[]);w.say(CALM,w.trade(6000));w.say(CALM,w.trade(6000));}
  w.rpc.onclose({});w.add(30000);w.rpc.onopen();w.say(CALM,w.trade(0));w.say(CALM,w.trade(0));assert.equal(w.f.status().lag,null);assert.ok(w.on(NOISY));
});
