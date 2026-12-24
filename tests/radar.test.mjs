// The coin finder (radar.mjs): it asks Jupiter which new coins get busy and whether the creator still holds what they bought at the launch. A busy coin
// gets a place on the live watch, and a trade missed in the first second no longer makes it "creator unknown" for good. Paper only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createFeed,parseNewToken,FEED,WATCH} from '../feed.mjs';
import {createRadar,radarLine} from '../radar.mjs';
import {safety} from '../safety.mjs';
import {tapFeed,replayRun,scanPaper} from '../engine.mjs';
import {book,PAPER} from '../strategy.mjs';
import {jupiter} from '../setup.mjs';
import {creatorTokens} from '../net.mjs';

const id=(n,c='A')=>c.repeat(34)+String(n).padStart(6,'2').replace(/0/g,'z')+'pump',DEV='D'.repeat(44),M=id(1);
const T0=1.8e12;let now=T0;const real=Date.now;test.beforeEach(()=>{now=T0;Date.now=()=>now;});test.after(()=>{Date.now=real;});
const LEFT=1073e6-3e7; // the creator bought 30 million at the launch
const launch=(f,mint=M,over={})=>f.addToken({mint,creator:DEV,curve:id(7,'C'),reserve:LEFT,sig:'born'+mint,bought:3e7,name:'Coin',...over});
let n=0;const buy=(f,mint=M,over={})=>f.ingest({sig:'t'+(++n)+':0',mint,wallet:id(n,'W').slice(0,44),side:'buy',sol:.5,tokens:1e6,price:6e-8,time:now,reserve:9e8-n*1e6,...over});
// What Jupiter says about one coin. share = the creator's coins in % of the supply.
const row=(mint=M,over={},audit={devBalancePercentage:3})=>({id:mint,dev:DEV,launchpad:'pump.fun',mcap:9000,circSupply:1e9,totalSupply:1e9,usdPrice:9e-6,updatedAt:new Date(now).toISOString(),stats5m:{numBuys:40,numSells:5,buyVolume:2000,sellVolume:100},audit:{mintAuthorityDisabled:true,...audit},...over});
const jup=(rows,over={})=>{const asked=[];return {asked,api:async u=>{const l=decodeURIComponent(String(u).split('query=')[1]).split(',');asked.push(l);if(over.status)return {ok:false,status:over.status,json:async()=>({})};if(over.fail)throw Error('no net');
  return {ok:true,status:200,json:async()=>(typeof rows==='function'?rows(l):rows).filter(r=>l.includes(r.id))};}};};

test('R1. the launch message says how much the creator bought; a strange number is left out',()=>{
  const m={txType:'create',mint:M,traderPublicKey:DEV,vTokensInBondingCurve:LEFT,signature:'s'};
  assert.equal(parseNewToken({...m,initialBuy:3e7}).bought,3e7);assert.equal(parseNewToken({...m,initialBuy:0}).bought,0);
  for(const initialBuy of [undefined,null,'3e7',-1,NaN,2e12])assert.ok(!('bought' in parseNewToken({...m,initialBuy})),String(initialBuy));
});
test('R2. a trade was missed in the first second: with proof that the creator still holds the launch buy the coin may be bought, without it not',()=>{
  const f=createFeed();launch(f);for(let i=0;i<12;i++)buy(f);assert.equal(f.safetyOf(M).creatorSold,null);assert.equal(safety(f.safetyOf(M)).why,'creator unknown');
  f.setKept({mint:M,creator:DEV,tokens:3e7,at:now});assert.equal(f.safetyOf(M).creatorSold,false);assert.deepEqual(safety(f.safetyOf(M)),{ok:true,why:null});
  now+=46000;for(let i=0;i<12;i++)buy(f);assert.equal(f.safetyOf(M).creatorSold,null,'an old proof is no proof');
});
test('R3. no proof: another creator, unknown launch buy, no number, a number older than the trades, or a time in the future',()=>{
  for(const [over,k] of [[{},{creator:'E'.repeat(44)}],[{bought:undefined},{}],[{},{tokens:null}],[{},{tokens:NaN}],[{},{at:now-60000}],[{},{at:now+60000}],[{},{asOf:now-30000}]]){
    const f=createFeed();launch(f,M,over);for(let i=0;i<12;i++)buy(f);f.setKept({mint:M,creator:DEV,tokens:3e7,at:now,...k});assert.equal(f.safetyOf(M).creatorSold,null,JSON.stringify([over,k]));}
  const f=createFeed();for(let i=0;i<12;i++)buy(f);f.setKept({mint:M,creator:DEV,tokens:3e7,at:now});assert.equal(f.safetyOf(M).creatorSold,null,'no launch message, so nobody knows what the creator bought');
  launch(f);f.setKept({mint:M,creator:DEV,tokens:3e7,at:now});f.setKept({mint:M,creator:DEV,tokens:null,at:now});assert.equal(f.safetyOf(M).creatorSold,null,'the number is gone: they may have sold it all');
});
test('R4. the creator holds less than the launch buy: no buy, also when no trade is missing; a sale that was seen wins over any proof',()=>{
  const f=createFeed();launch(f);for(let i=0;i<12;i++)buy(f);f.setKept({mint:M,creator:DEV,tokens:2.9e7,at:now});assert.equal(safety(f.safetyOf(M)).why,'creator sold');
  const g=createFeed();launch(g);for(let i=1;i<=12;i++)buy(g,M,{reserve:LEFT-i*1e6});assert.equal(g.safetyOf(M).creatorSold,false,'no trade missing');g.setKept({mint:M,creator:DEV,tokens:0,at:now});assert.equal(safety(g.safetyOf(M)).ok,false,'moved to another wallet');
  const h=createFeed();launch(h);for(let i=0;i<12;i++)buy(h);buy(h,M,{side:'sell',wallet:DEV});h.setKept({mint:M,creator:DEV,tokens:3e7,at:now});assert.equal(h.safetyOf(M).creatorSold,true);
});
test('R5. a creator who bought nothing at the launch has nothing to sell',()=>{
  const f=createFeed();launch(f,M,{bought:0,reserve:1073e6});for(let i=0;i<12;i++)buy(f);f.setKept({mint:M,creator:DEV,tokens:null,at:now});assert.equal(f.safetyOf(M).creatorSold,false);
});
test('R6. a coin the memory let go is known again when it gets busy later: its creator, its launch buy, and that the creator sold',()=>{
  const f=createFeed({max:{...FEED,maxMints:5}});launch(f);launch(f,id(2));buy(f,id(2),{side:'sell',wallet:DEV});now+=700000;for(let i=10;i<40;i++)launch(f,id(i));
  assert.equal(f.safetyOf(M),null,'let go');for(let i=0;i<12;i++)buy(f);buy(f,id(2));assert.equal(f.safetyOf(id(2)).creatorSold,true);
  assert.equal(f.safetyOf(M).creatorSold,null);f.setKept({mint:M,creator:DEV,tokens:3e7,at:now});assert.equal(f.safetyOf(M).creatorSold,false);
});
test('R7. a busy coin gets a place on the live watch before the others, also one without a trade yet; the held coin stays first; the mark ends after 30 seconds',()=>{
  const f=createFeed();f.capSubs(()=>WATCH);launch(f);now+=300000;for(let i=100;i<190;i++){launch(f,id(i));for(let k=1;k<4;k++)buy(f,id(i),{reserve:LEFT-k*1e6});}
  for(let i=200;i<212;i++)launch(f,id(i));assert.ok(!f.subs(id(150)).includes(M));f.setHot([M]);const s=f.subs(id(150));assert.equal(s[0],id(150));assert.equal(s[1],M);assert.equal(s.length,WATCH);
  now+=31000;assert.ok(!f.subs(id(150)).includes(M));
});
test('R8. it looks at new coins, finds the busy ones in the size the bot buys, and gives the feed the proof',async()=>{
  const f=createFeed();f.setSolUsd(150);for(let i=1;i<=6;i++)launch(f,id(i));
  const rows=()=>[row(),row(id(2),{mcap:4000}),row(id(3),{mcap:30000}),row(id(4),{stats5m:{numBuys:3}}),row(id(5),{},{devBalancePercentage:1}),row(id(6),{},{})],j=jup(rows),r=createRadar({feed:f,api:j.api});
  now+=2000;assert.equal(await r.round(),true);assert.equal(j.asked.length,1);assert.deepEqual([...j.asked[0]].sort(),[1,2,3,4,5,6].map(i=>id(i)).sort());
  assert.deepEqual(r.hot().sort(),[M,id(6)].sort(),'the creator of the fifth sold a part: no place for it');for(const m of [M,id(5),id(6)])for(let i=0;i<12;i++)buy(f,m);
  assert.equal(f.safetyOf(M).creatorSold,false);assert.equal(safety(f.safetyOf(id(5))).why,'creator sold');assert.equal(f.safetyOf(id(6)).creatorSold,null);
});
test('R9. at most 100 coins in a question and one question every 4 seconds; the busy ones each time, a quiet one less often, an old one never',async()=>{
  const f=createFeed(),j=jup(l=>l.map(m=>row(m,{mcap:m===M?9000:2500,stats5m:{numBuys:m===M?40:1}}))),r=createRadar({feed:f,api:j.api});launch(f);for(let i=300;i<800;i++)launch(f,id(i));
  for(let i=0;i<20;i++){now+=1000;await r.round();}assert.equal(j.asked.length,5);assert.ok(j.asked.every(l=>l.length<=100&&new Set(l).size===l.length));assert.ok(j.asked.every(l=>l.includes(M)));
  assert.equal(new Set(j.asked.flat()).size,1+99*5,'no quiet coin twice while others wait');now+=3700000;await r.round();assert.equal(j.asked.length,5,'nothing left to ask about');
});
test('R10. a no or no answer from Jupiter: it rests 15 seconds, says so, and the bot goes on as before',async()=>{
  for(const over of [{status:429},{fail:true},{status:500}]){now=T0;const f=createFeed(),j=jup([],over),r=createRadar({feed:f,api:j.api});launch(f);for(let i=0;i<14;i++){now+=1000;await r.round();}assert.equal(j.asked.length,1);now+=5000;await r.round();assert.equal(j.asked.length,2);
    assert.deepEqual(r.hot(),[]);assert.match(r.text(),over.status===429?/too many questions.*JUPITER_API_KEY/:/does not answer/);assert.equal(await r.look(M),null);}
  const f=createFeed();launch(f);const odd=createRadar({feed:f,api:async()=>({ok:true,status:200,json:async()=>({error:'x'})})});now+=5000;await odd.round();assert.deepEqual(odd.hot(),[]);
  const weird=createRadar({feed:f,api:async()=>({ok:true,status:200,json:async()=>[null,7,{},{id:M},{id:'<img>',mcap:9000},{id:M,mcap:'9000',stats5m:null,audit:null}]})});now+=5000;await weird.round();assert.deepEqual(weird.hot(),[]);
});
test('R11. off (real money, or stopped) or while the bot asks for a price it asks nothing',async()=>{
  const f=createFeed(),j=jup([row()]);let on=false,quiet=false;const r=createRadar({feed:f,api:j.api,on:()=>on,quiet:()=>quiet});launch(f);now+=5000;await r.round();on=true;quiet=true;now+=5000;await r.round();assert.equal(j.asked.length,0);assert.equal(r.text(),'');quiet=false;await r.round();assert.equal(j.asked.length,1);
  on=false;assert.deepEqual(r.hot(),[]);
});
test('R12. the last look just before a buy: yes, no, or not known; asked again only when the last answer is older than 3 seconds',async()=>{
  const f=createFeed();launch(f);let share=3;const j=jup(()=>[row(M,{},{devBalancePercentage:share})]),r=createRadar({feed:f,api:j.api});now+=5000;
  assert.equal(await r.look(M),true);assert.equal(await r.look(M),true);assert.equal(j.asked.length,1);now+=4000;share=0;assert.equal(await r.look(M),false);assert.equal(await r.look(id(9)),null,'no launch message');assert.equal(j.asked.length,2);
});
test('R13. a coin that fits every rule but has no proof yet is asked about first, and at once',async()=>{
  const f=createFeed(),j=jup(l=>l.map(m=>row(m,{mcap:2000}))),r=createRadar({feed:f,api:j.api});for(let i=100;i<300;i++)launch(f,id(i));launch(f);now+=5000;await r.round();now+=2100;await r.round();assert.equal(j.asked.length,1);
  r.urge(id(299));await r.round();assert.equal(j.asked.length,2);assert.equal(j.asked[1][0],id(299));r.urge(id(299));await r.round();assert.equal(j.asked.length,2,'never faster than every 2 seconds');
});
test('R14. the proof is on the tape, so a replay buys the same coin; an old tape reads as before',async()=>{
  const ev=[],rec={record:(type,data,at=now)=>ev.push(structuredClone({t:at,type,data}))},f=tapFeed(createFeed(),(t,d)=>rec.record(t,d)),b=book(55);
  const j=jup(()=>[row()]),r=createRadar({feed:f,api:j.api});f.setLink('portal',true);f.setLink('rpc',true);f.setSolUsd(150);launch(f);
  const scan=()=>scanPaper({rec,b,rules:PAPER,feed:f,dex:[],feedUp:true,approve:async()=>true,running:()=>true,paperSafety:true});let said;
  for(let s=0;s<6;s++){now+=4000;for(let i=0;i<4;i++)buy(f,M,{price:6e-8*(1+s*.01)});await r.round();said=await scan();}
  assert.equal(b.log.length,1,said);const kept=ev.filter(e=>e.type==='kept');assert.ok(kept.length>=1&&kept.length<=3,'not one line per look: '+kept.length);
  const x=await replayRun(ev,{sets:{default:{}},cash:55});assert.equal(x.sets.default.book.log.length,1);
  const y=await replayRun(ev.filter(e=>e.type!=='kept'),{sets:{default:{}},cash:55});assert.notDeepEqual(x.sets.default,y.sets.default,'without the proof nothing is bought');
});
test('R15. the desk says how far the coins get, and how often the AI was asked',()=>{
  const day=new Date(now).toISOString().slice(0,10);
  assert.equal(radarLine({day,seen:1240,near:31,ok:9},[{time:now,role:'research'},{time:now,role:'decision',pass:true},{time:now-2*864e5,role:'research'}],day),'Coin finder today: 1240 new coins looked at → 31 came into the $8k to $15k size with 15 buys → 9 whose creator still holds → the AI was asked about 1');
  assert.equal(radarLine({day:'2020-01-01',seen:5,near:5,ok:5},[],day),'Coin finder today: 0 new coins looked at → 0 came into the $8k to $15k size with 15 buys → 0 whose creator still holds → the AI was asked about 0');
});
test('R17. a price offer for a buy goes before the coin finder',async()=>{
  const j=jupiter({raw:'',api:async()=>({ok:true})});assert.equal(j.offerAt(),0);await j.fetch('https://api.jup.ag/tokens/v2/search?query=x');assert.equal(j.offerAt(),0);await j.fetch('https://api.jup.ag/swap/v2/order?x');assert.equal(j.offerAt(),now);
});
test('R18. a creator who bought more after the launch and sold that again has sold: the proof is about the most they ever held, not about the launch buy',async()=>{
  for(const [bought,shares] of [[0,[4,0]],[0,[4,null]],[1e7,[4,1]],[3e7,[3,6,3]],[3e7,[6,5.9]]]){ // in % of the supply, as Jupiter says it
    const f=createFeed();let share=null;const j=jup(()=>[row(M,{},share===null?{}:{devBalancePercentage:share})]),r=createRadar({feed:f,api:j.api});launch(f,M,{bought});for(let i=0;i<12;i++)buy(f);
    now+=21000;for(const x of shares){share=x;now+=4000;buy(f);await r.round();}
    assert.equal(safety(f.safetyOf(M)).why,'creator sold',JSON.stringify([bought,shares]));assert.equal(await r.look(M),false);assert.ok(!r.hot().includes(M));}
  for(const [bought,shares] of [[0,[null,null]],[0,[4,4]],[3e7,[3,6,6]],[3e7,[3,3]]]){const f=createFeed();for(const x of (launch(f,M,{bought}),shares)){now+=4000;f.setKept({mint:M,creator:DEV,tokens:x===null?null:x*1e7,at:now});}for(let i=0;i<3;i++)buy(f);assert.equal(f.safetyOf(M).creatorSold,false,JSON.stringify([bought,shares]));}
});
test('R19. the creator\'s own buys on the live link count too; the launch buy is counted once, and an answer from before such a buy says nothing',()=>{
  const go=()=>{const f=createFeed();launch(f);buy(f,M,{sig:'born'+M+':0',wallet:DEV,tokens:3e7,reserve:LEFT});now+=1000;return f;},say=(f,tokens,asOf=now)=>f.setKept({mint:M,creator:DEV,tokens,at:now,asOf});
  assert.equal(say(go(),3e7),true,'the launch buy once');
  let f=go();buy(f,M,{wallet:DEV,tokens:2e7});now+=1000;assert.equal(say(f,3e7,now-1500),null,'Jupiter had not seen the second buy yet');assert.equal(say(f,5e7),true);now+=1000;assert.equal(say(f,3e7),false,'the second buy is sold');
  f=go();now+=1000;assert.equal(say(f,5e7),true);buy(f,M,{wallet:DEV,tokens:2e7,time:now-500});now+=1000;assert.equal(say(f,5e7),true,'a buy that Jupiter had told already');
});
test('R20. the last look says yes only from a new answer: an older copy or an answer without the coin is no yes, and an older copy is asked again once',async()=>{
  const f=createFeed();launch(f);let rows=[row()];const j=jup(()=>typeof rows==='function'?rows():rows),r=createRadar({feed:f,api:j.api});now+=5000;await r.round();const old=row(M,{updatedAt:new Date(now-1500).toISOString()});rows=[row()];
  now+=5000;await r.round();const n=j.asked.length;now+=5000;rows=[old];assert.equal(await r.look(M),null);assert.equal(j.asked.length,n+2);now+=4000;rows=[];assert.equal(await r.look(M),null);assert.equal(j.asked.length,n+3,'a coin that is not in the answer: once');
  now+=4000;let k=0;rows=()=>k++?[row(M,{},{devBalancePercentage:.1})]:[old];assert.equal(await r.look(M),false,'the second answer knows that they sold');
});
test('R21. an answer more than 5 seconds older than the newest trade is no proof',()=>{
  for(const [ms,ok] of [[4000,false],[6000,null],[15000,null]]){const f=createFeed();launch(f);now+=30000;for(let i=0;i<12;i++)buy(f);f.setKept({mint:M,creator:DEV,tokens:3e7,at:now,asOf:now-ms});assert.equal(f.safetyOf(M).creatorSold,ok,ms+' ms');}
});
test('R22. the proof often comes before the first trade: it is on the tape then too, so a replay makes the same buy',async()=>{
  const ev=[],rec={record:(type,data,at=now)=>ev.push(structuredClone({t:at,type,data}))},f=tapFeed(createFeed(),(t,d)=>rec.record(t,d)),b=book(55);
  f.setLink('portal',true);f.setLink('rpc',true);f.setSolUsd(150);launch(f);now+=5000;f.setKept({mint:M,creator:DEV,tokens:3e7,at:now});assert.equal(ev.filter(e=>e.type==='kept').length,0,'no price yet: a tape with every coin would be too long');
  for(let s=0;s<3;s++){now+=4000;for(let i=0;i<8;i++)buy(f,M,{price:6e-8*(1+s*.01)});await scanPaper({rec,b,rules:PAPER,feed:f,dex:[],feedUp:true,approve:async()=>true,running:()=>true,paperSafety:true});}
  assert.equal(b.log.length,1);assert.equal(ev.filter(e=>e.type==='kept').length,1);const at=ev.findIndex(e=>e.type==='kept');assert.equal(ev[at-1].type,'trade');
  const x=await replayRun(ev,{sets:{default:{}},cash:55}),y=await replayRun(ev.filter(e=>e.type!=='kept'),{sets:{default:{}},cash:55});assert.notDeepEqual(x.sets.default,y.sets.default);assert.equal(x.sets.default.book.log.length,1);
});
test('R23. every question to Jupiter counts, so the last looks and price offers of a buy still find room after the coin finder',async()=>{
  const j=jupiter({raw:'',api:async()=>({ok:true})});assert.equal(j.recent(),0);await j.fetch('https://api.jup.ag/tokens/v2/search?query=x');now+=4000;await j.fetch('https://api.jup.ag/swap/v2/order?x');await j.fetch('https://example.org/x');assert.equal(j.recent(),2);now+=6500;assert.equal(j.recent(),1);now-=600000;assert.equal(j.recent(),0,'the clock was set back');
  const s=readFileSync(new URL('../runner.mjs',import.meta.url),'utf8');assert.match(s,/quiet:\(\)=>Date\.now\(\)-jup\.offerAt\(\)<5000\|\|jup\.recent\(\)>=\(jup\.state\(\)==='ok'\?5:2\)/);
});
test('R24. the server\'s clock is set back: the coin finder goes on, and the last look asks again instead of repeating an old yes',async()=>{
  const f=createFeed();launch(f);let share=3;const j=jup(()=>[row(M,{},{devBalancePercentage:share})]),r=createRadar({feed:f,api:j.api});now+=5000;await r.round();assert.equal(await r.look(M),true);now-=600000;share=0;assert.notEqual(await r.look(M),true);assert.equal(j.asked.length,2);
  const n=j.asked.length;for(let i=0;i<20;i++){now+=1000;launch(f,id(400+i));await r.round();}assert.ok(j.asked.length>=n+4,'asked '+(j.asked.length-n)+' times in 20 seconds');
});
test('R25. Jupiter refuses every question: a coin that fits every rule is asked about on the chain itself, one every 2 seconds, and so is the last look',async()=>{
  for(const [holds,why] of [[3e7,null],[2e7,'creator sold'],[null,'creator unknown']]){now=T0;const f=createFeed(),j=jup([],{status:429}),asked=[];const r=createRadar({feed:f,api:j.api,chain:async(m,c)=>{asked.push([m,c]);return holds;}});
    launch(f);launch(f,id(2));now+=20000;for(let i=0;i<12;i++)buy(f);await r.round();assert.equal(asked.length,0,'nobody waits for a proof');
    r.urge(id(2));r.urge(M);now+=1000;await r.round();assert.deepEqual(asked,[[M,DEV]],'the newest wish first');now+=1000;r.urge(M);await r.round();assert.equal(asked.length,1);now+=1000;await r.round();assert.equal(asked.length,2);assert.equal(j.asked.length,1,'Jupiter rests');
    assert.equal(safety(f.safetyOf(M)).why,why);now+=4000;assert.equal(await r.look(M),holds===null?null:why===null);assert.equal(asked.length,3);assert.match(r.text(),/too many questions/);}
});
test('R26. the chain is not asked while Jupiter answers, nor when the coin finder is off; no tokens seconds after the launch says nothing, later it means sold; an error is no answer',async()=>{
  let f=createFeed(),n=0,on=true,holds=3e7;const j=jup(()=>[row()]);let r=createRadar({feed:f,api:j.api,on:()=>on,chain:async()=>{n++;return holds;}});launch(f);now+=5000;await r.round();r.urge(M);now+=3000;await r.round();assert.equal(await r.look(M),true);assert.equal(n,0);
  const bad=jup([],{fail:true});f=createFeed();launch(f);r=createRadar({feed:f,api:bad.api,on:()=>on,chain:async()=>{n++;if(holds==='x')throw Error('x');return holds;}});now+=5000;await r.round();on=false;r.urge(M);now+=3000;await r.round();assert.equal(n,0);on=true;
  holds=0;await r.round();assert.equal(n,1);assert.equal(f.births().get(M).kept.ok,null);now+=20000;assert.equal(await r.look(M),false);f=createFeed();launch(f);holds='x';r=createRadar({feed:f,api:bad.api,chain:async()=>{throw Error('x');}});now+=5000;assert.equal(await r.look(M),null);
});
test('R27. what the creator holds, read from the chain: every account of that wallet for that coin together, and null when the server says no or something odd',async()=>{
  const acc=(ui,over)=>({pubkey:'x',account:{data:{parsed:{info:{tokenAmount:{uiAmount:ui,uiAmountString:String(ui),...over}}}}}}),ask=(result,o={})=>creatorTokens(M,DEV,{fetchFn:async(u,q)=>{const b=JSON.parse(q.body);assert.equal(b.method,'getTokenAccountsByOwner');assert.deepEqual(b.params.slice(0,2),[DEV,{mint:M}]);return {ok:true,json:async()=>result,...o};}});
  assert.equal(await ask({result:{value:[acc(2e7),acc(1e7)]}}),3e7);assert.equal(await ask({result:{value:[]}}),0);assert.equal(await ask({result:{value:[acc(null,{uiAmountString:'12.5'})]}}),12.5);
  for(const x of [{error:{code:429}},{result:null},{result:{value:null}},{result:{value:[{}]}},{result:{value:[acc('no')]}},null])assert.equal(await ask(x),null,JSON.stringify(x));assert.equal(await ask({},{ok:false,status:429}),null);
  assert.equal(await creatorTokens(M,DEV,{fetchFn:async()=>{throw Error('x');}}),null);assert.equal(await creatorTokens(M,null,{fetchFn:async()=>assert.fail('not asked')}),null);
  assert.match(readFileSync(new URL('../runner.mjs',import.meta.url),'utf8'),/createRadar\(\{feed,api:jup\.fetch,chain:creatorTokens,/);
});
test('R28. a trade carries a whole second: an honest creator who buys more is not called sold for it, and a buy in the second of an answer still counts',()=>{
  const say=(f,tokens,asOf)=>f.setKept({mint:M,creator:DEV,tokens,at:now,asOf});
  let f=createFeed();launch(f);now+=90800;buy(f,M,{wallet:DEV,tokens:2e7,time:now-800});now+=200;assert.equal(say(f,3e7,now-500),null,'Jupiter does not know the buy yet: that is not a sale');now+=2000;assert.equal(say(f,5e7,now),true);now+=1000;assert.equal(say(f,3e7,now),false);
  now=T0;f=createFeed();launch(f,M,{bought:1e7});now+=10500;assert.equal(say(f,1e7,now),true);now+=300;buy(f,M,{wallet:DEV,tokens:3e7,time:now-800});now+=4000;assert.equal(say(f,1e7,now),false,'they held 40 million and sold 30');
});
test('R29. the launch buy is counted once in a replay too, also when it came over the live link: the same coin is bought',async()=>{
  const ev=[],rec={record:(type,data,at=now)=>ev.push(structuredClone({t:at,type,data}))},f=tapFeed(createFeed(),(t,d)=>rec.record(t,d)),b=book(55);
  f.setLink('portal',true);f.setLink('rpc',true);f.setSolUsd(150);launch(f);buy(f,M,{sig:'born'+M+':9',wallet:DEV,tokens:3e7,reserve:LEFT});
  for(let s=0;s<3;s++){now+=4000;for(let i=0;i<8;i++)buy(f,M,{price:6e-8*(1+s*.01)});f.setKept({mint:M,creator:DEV,tokens:3e7,at:now});await scanPaper({rec,b,rules:PAPER,feed:f,dex:[],feedUp:true,approve:async()=>true,running:()=>true,paperSafety:true});}
  assert.equal(b.log.length,1);const x=await replayRun(ev,{sets:{default:{}},cash:55}),none=await replayRun(ev.filter(e=>e.type!=='kept'),{sets:{default:{}},cash:55});assert.deepEqual([x,none].map(r=>r.sets.default.book.log.length),[1,0]);
});
test('R16. the bot uses it: paper only, for the places, for the last check and in the status card; it is stopped with the server',()=>{
  const s=readFileSync(new URL('../runner.mjs',import.meta.url),'utf8');
  assert.match(s,/createRadar\(\{feed,api:jup\.fetch,[^\n]*on:\(\)=>running&&!live&&!botOn/);assert.match(s,/const confirm=async mint=>\{const k=await radar\?\.look\(mint\);return k===true\|\|k!==false&&await confirmTrades\(feed,mint\);\}/);
  assert.match(s,/clearInterval\(radarTimer\)/);assert.match(s,/radarLine\(/);assert.match(s,/'creator unknown'\)radar\?\.urge\(/);
});
