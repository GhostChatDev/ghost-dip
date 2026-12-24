// Extra paper books: the same buys as the paper book, each with its own cash, take profit and stop. Nothing here calls the network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {book,PAPER,liveGate,copyBuy} from '../strategy.mjs';
import {scanBoth,shadowBook,installClock} from '../engine.mjs';
import {createFeed} from '../feed.mjs';
import {startFeed} from '../net.mjs';
import {booksPaper} from '../books.mjs';
import {audit} from '../audit.mjs';
import {TEST_BOOKS,testBooks,otherCoins,exitTests,backupPrices} from '../testbooks.mjs';

const A='AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',B='BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB',T0=Date.UTC(2026,11,20,12);
const NAMES=['+30/-10','+40/-12','+80/-20'];
// One market: prices are set by the test, the clock moves 5 s a scan. Counts every AI ask and every quote.
function market({withTests=true,cash=55,answer=()=>true,rulesBook=false}={}){
  const clock=installClock(T0),state={paper:book(cash),ai:{log:[],total:0}},prices=new Map(),asked=[],quoted=[];let now=T0;
  state.rules=shadowBook(state.paper);
  const list=withTests?testBooks(state,0):[];
  const row=(mint,price,cap=10000)=>({mint,cap,price,native:price/100,at:now,priceAt:now,buys:30,sells:5,change:20,volume:5000});
  const rows=()=>[...prices].map(([m,[p,cap]])=>row(m,p,cap));
  const feed={quotes:rows,quote:m=>rows().find(r=>r.mint===m)??null,coins:()=>[],safetyOf:()=>null,status:()=>({up:true})};
  const scan=(over={})=>scanBoth({b:state.paper,feed,dex:[],feedUp:true,tests:list,shadow:rulesBook?state.rules:null,
    approve:async q=>{asked.push(q.mint);return answer(q);},
    quotesFor:async q=>{quoted.push(q.mint);return {buy:{price:q.price},sell:{price:q.price*0.98}};},...over});
  return {state,list,feed,asked,quoted,scan,end:()=>clock.restore(),of:n=>state.tests.books[n],
    wait(ms){now+=ms;clock.set(now);},
    async at(mint,price,cap){now+=5000;clock.set(now);if(price===null)prices.delete(mint);else prices.set(mint,[price,cap]);return scan();}};
}
const run=async(opts,f)=>{const m=market(opts);try{await f(m);}finally{m.end();}};
const held=m=>NAMES.map(n=>m.of(n).pos?.mint??null);
const sold=b=>b.log.filter(f=>f.side==='sell').map(f=>f.reason);

test('T1. the settings: three extra books, a $10 daily loss each, every other rule the same, and nothing can change them',()=>{
  assert.deepEqual(TEST_BOOKS.map(t=>[t.name,t.rules.takeProfitPct,t.rules.stopLossPct]),[['+30/-10',30,10],['+40/-12',40,12],['+80/-20',80,20]]);
  for(const {rules} of TEST_BOOKS){
    assert.deepEqual({...rules,takeProfitPct:20,stopLossPct:8},{...PAPER}); // the paper bot's own rules
    assert.equal(rules.exitCap,35000);assert.equal(rules.timeMs,600000);
    assert.throws(()=>{rules.takeProfitPct=1;},TypeError);
  }
  assert.throws(()=>{TEST_BOOKS.push({});},TypeError);
});
test('T2. the paper book buys: every test book makes the same buy with its own cash, and no extra AI call or quote is made',()=>run({},async m=>{
  await m.at(A,0.005);await m.at(A,0.00505);
  const p=m.state.paper;assert.equal(p.pos.mint,A);assert.deepEqual(held(m),[A,A,A]);
  for(const n of NAMES){
    const b=m.of(n);assert.equal(b.pos.price,p.pos.price);assert.equal(b.pos.qty,p.pos.qty);assert.equal(b.cash,50);assert.notEqual(b.pos,p.pos);
    assert.ok(booksPaper(b,b.startCash).ok);assert.ok(audit(b.log,b.pos).ok);
  }
  assert.deepEqual(m.asked,[A]);assert.deepEqual(m.quoted,[A]);
}));
test('T3. each book sells at its own target',()=>run({},async m=>{
  await m.at(A,0.005);await m.at(A,0.005001);const entry=m.state.paper.pos.price;
  await m.at(A,entry*1.21);assert.equal(m.state.paper.pos,null);assert.deepEqual(held(m),[A,A,A]);
  await m.at(A,entry*1.31);assert.deepEqual(held(m),[null,A,A]);
  await m.at(A,entry*1.41);assert.deepEqual(held(m),[null,null,A]);
  await m.at(A,entry*1.79);assert.deepEqual(held(m),[null,null,A]);
  await m.at(A,entry*1.81);assert.deepEqual(held(m),[null,null,null]);
  for(const n of NAMES)assert.deepEqual(sold(m.of(n)),['profit']);
}));
test('T4. each book sells at its own stop',()=>run({},async m=>{
  await m.at(A,0.005);await m.at(A,0.005001);const entry=m.state.paper.pos.price;
  await m.at(A,entry*0.915);assert.equal(m.state.paper.pos,null);assert.deepEqual(held(m),[A,A,A]);
  await m.at(A,entry*0.895);assert.deepEqual(held(m),[null,A,A]);
  await m.at(A,entry*0.875);assert.deepEqual(held(m),[null,null,A]);
  await m.at(A,entry*0.805);assert.deepEqual(held(m),[null,null,A]);
  await m.at(A,entry*0.795);assert.deepEqual(held(m),[null,null,null]);
}));
test('T5. the $35k cap and the 10 minutes sell every book',async()=>{
  await run({},async m=>{await m.at(A,0.005);await m.at(A,0.005001);await m.at(A,0.0051,35000);
    assert.deepEqual(held(m),[null,null,null]);for(const n of NAMES)assert.deepEqual(sold(m.of(n)),['market cap']);});
  await run({},async m=>{await m.at(A,0.005);await m.at(A,0.005001);
    m.wait(590000);await m.at(A,0.0051);assert.deepEqual(held(m),[A,A,A]);
    await m.at(A,0.0051);assert.deepEqual(held(m),[null,null,null]);for(const n of NAMES)assert.deepEqual(sold(m.of(n)),['time']);});
});
test('T6. a "no" from the AI, or a paper book that still holds a coin: no test book buys',async()=>{
  await run({answer:()=>false},async m=>{await m.at(A,0.005);await m.at(A,0.00505);assert.deepEqual(held(m),[null,null,null]);});
  await run({},async m=>{
    m.state.paper.pos={mint:B,time:T0,qty:500,price:0.01,cost:5};await m.at(B,0.01);
    await m.at(A,0.005);await m.at(A,0.00505);assert.deepEqual(held(m),[null,null,null]);assert.deepEqual(m.asked,[]);
  });
});
test('T7. a test book that still holds a coin misses the next buy and keeps its own coin',()=>run({},async m=>{
  await m.at(A,0.005);await m.at(A,0.005001);const entry=m.state.paper.pos.price;
  await m.at(A,entry*1.32);assert.deepEqual(held(m),[null,A,A]);
  await m.at(B,0.005);await m.at(B,0.00505);
  assert.equal(m.state.paper.pos.mint,B);assert.deepEqual(held(m),[B,A,A]);
}));
test('T8. the daily limit is each book\'s own: down $10 stops one book for the day, not the others, and a new day opens it',()=>run({},async m=>{
  const b=m.of('+80/-20');b.daily=-10;m.of('+40/-12').daily=-9.99;
  await m.at(A,0.005);await m.at(A,0.00505);assert.deepEqual(held(m),[A,A,null]);
  assert.equal(m.state.paper.pos.mint,A);
  m.wait(24*3600000);await m.at(A,0.004);await m.at(B,0.005);await m.at(B,0.00505);
  assert.equal(b.pos?.mint,B);
}));
test('T9. the paper book still stops at -$2, and the 60 minutes after a loss count for a test book\'s own loss',()=>run({},async m=>{
  m.state.paper.daily=-2;await m.at(A,0.005);assert.equal(await m.at(A,0.00505),'Limit reached');assert.deepEqual(held(m),[null,null,null]);
  m.state.paper.daily=0;const b=m.of('+30/-10'),f=(side,price)=>({time:Date.now()-60000,mode:'paper',side,mint:A,qty:1000,price,fee:0.1,reason:'test'});
  b.log=[f('buy',0.005),f('sell',0.0044)];
  await m.at(A,0.0051);await m.at(A,0.00515);assert.deepEqual(held(m),[null,A,A]);
}));
test('T10. the paper book does exactly the same with and without the test books',async()=>{
  const path=[[A,0.005],[A,0.00505],[A,0.0062],[B,0.004],[B,0.0041],[B,0.0036],[A,0.0050],[A,0.0051],[A,0.0064]],seen=[];
  for(const withTests of [true,false])await run({withTests},async m=>{for(const [c,p] of path)await m.at(c,p);
    assert.ok(m.state.paper.log.length>=4);seen.push(JSON.stringify([m.state.paper,m.state.rules,m.asked,m.quoted]));});
  assert.equal(seen[0],seen[1]);
});
test('T11. a trade on the held coin sells at once, by each book\'s own rules',()=>run({},async m=>{
  await m.at(A,0.005);await m.at(A,0.005001);const entry=m.state.paper.pos.price;
  await m.at(A,entry*1.1);
  const feed={quote:()=>({...m.feed.quote(A),price:entry*1.35}),safetyOf:()=>null};
  assert.equal(await exitTests(m.list,feed,A,()=>true),true);assert.deepEqual(held(m),[null,A,A]);
  assert.equal(await exitTests(m.list,feed,A,()=>true),false);
  assert.equal(await exitTests(m.list,{quote:()=>null},A,()=>true),false);
}));
test('T11b. the creator sells: every test book sells too, on a trade and in a scan',async()=>{
  for(const onTrade of [true,false])await run({},async m=>{
    await m.at(A,0.005);await m.at(A,0.005001);assert.deepEqual(held(m),[A,A,A]);
    m.feed.safetyOf=()=>({creatorSold:true});
    if(onTrade)await exitTests(m.list,m.feed,A,()=>true);else await m.scan({paperSafety:true});
    assert.deepEqual(held(m),[null,null,null]);for(const n of NAMES)assert.deepEqual(sold(m.of(n)),['creator sold']);
  });
});
test('T11c. a loss on a trade just after midnight UTC counts for the new day',()=>run({},async m=>{
  await m.at(A,0.005);await m.at(A,0.005001);const entry=m.state.paper.pos.price;
  m.wait(Date.UTC(2026,11,21)+2000-Date.now());
  const feed={quote:()=>({...m.feed.quote(A),price:entry*0.5}),safetyOf:()=>null};
  assert.equal(await exitTests(m.list,feed,A,()=>true),true);
  for(const n of NAMES){assert.equal(m.of(n).day,'2026-12-21');assert.ok(m.of(n).daily<-2);}
  const loss=m.of('+80/-20').daily;m.wait(5000);await m.scan();
  copyBuy(m.of('+80/-20'),{mint:B,price:0.004,quotes:null},10);assert.equal(m.of('+80/-20').daily,loss,'not wiped at the next look');
}));
test('T11d. the other limits of a copied buy: not the coin sold last, not under $10 or from $10,000 cash, not after +$200 today',()=>run({},async()=>{
  const buys=over=>{const b=Object.assign(book(55),over);return copyBuy(b,{mint:A,price:0.005,quotes:null},10);};
  assert.equal(buys({}),true);assert.equal(buys({last:A}),false);assert.equal(buys({cash:9.99}),false);assert.equal(buys({cash:10000}),false);assert.equal(buys({daily:200}),false);
}));
test('T12. test money never helps to unlock real money',()=>run({},async m=>{
  for(const n of NAMES)for(let i=0;i<400;i++)m.of(n).log.push({time:T0,mode:'paper',side:i%2?'sell':'buy',mint:A,qty:1000,price:i%2?0.01:0.005,fee:0.1,reason:'test'});
  assert.equal(liveGate(m.state.paper,0).closes,0);
}));
test('T13. a coin another book holds is priced from DEX Screener when the feed has no price, and never becomes a buy for the paper book',()=>run({},async m=>{
  await m.at(A,0.005);await m.at(A,0.005001);const entry=m.state.paper.pos.price;
  await m.at(A,entry*1.21);assert.equal(m.state.paper.pos,null);
  await m.at(A,null);assert.deepEqual(held(m),[A,A,A]);
  const now=Date.now(),row={mint:A,cap:18000,price:entry*1.85,native:1,at:now,fetchedAt:now,priceAge:'unknown',buys:30,sells:5,change:20,volume:5000};
  await m.scan({heldRows:[row]});
  assert.deepEqual(held(m),[null,null,null]);assert.equal(m.state.paper.pos,null);
}));
test('T13b. the rules-only book gets the backup price too, and an older one never hides the price the scan has just fetched',async()=>{
  const row=(now,price,age)=>({mint:A,cap:9000,price,native:1,at:now-age,fetchedAt:now-age,priceAge:'unknown',buys:30,sells:5,change:0,volume:5000});
  const only=()=>({answer:()=>false,rulesBook:true}); // the AI says no: only the rules-only book buys
  await run(only(),async m=>{
    await m.at(A,0.005);await m.at(A,0.005001);const s=m.state.rules,entry=s.pos.price;assert.equal(m.state.paper.pos,null);
    await m.at(A,null);await m.scan({heldRows:[row(Date.now(),entry*0.85,0)]});
    assert.deepEqual(sold(s),['stop']);
  });
  await run(only(),async m=>{
    await m.at(A,0.005);await m.at(A,0.005001);const s=m.state.rules,entry=s.pos.price;
    const quiet={...m.feed.quote(A)};m.wait(60000);m.feed.quotes=()=>[quiet];m.feed.quote=()=>quiet; // the feed's last price is a minute old
    await m.scan({dex:[row(Date.now(),entry*0.85,0)],heldRows:[row(Date.now(),entry,98000)]});
    assert.deepEqual(sold(s),['stop'],'sold at once, not stuck behind a 98 s old price');
  });
});

test('T14. the feed keeps every held coin: not forgotten when memory is full, and still subscribed next to the 12 watched coins',()=>{
  const id=i=>'C'+String(i).replace(/0/g,'z').padStart(39,'1');
  const f=createFeed(),socks=[],clock=installClock(T0); // each coin is one second newer, so "newest first" has no ties
  class WS{constructor(url){this.url=url;this.sent=[];this.readyState=1;socks.push(this);}send(x){this.sent.push(JSON.parse(x));}close(){}}
  const link=startFeed(f,{WS,held:()=>A,also:()=>[B],wait:()=>{},rand:()=>0.5});
  try{
    f.addToken({mint:A});f.addToken({mint:B});link.sync();
    for(let i=1;i<=300;i++){clock.set(T0+i*1000);f.addToken({mint:id(i)});}
    assert.ok(f.coins().some(c=>c.mint===B),'not forgotten');
    const rpc=socks.at(-1);rpc.onopen();link.sync();
    const subs=rpc.sent.filter(x=>x.method==='logsSubscribe').map(x=>x.params[0].mentions[0]);
    assert.ok(subs.includes(A)&&subs.includes(B));
    assert.equal(new Set(subs).size,13,'the 12 slots stay, the other held coin comes on top');
  }finally{link.stop();clock.restore();}
});
test('T15. coins of the other books: each once, never the paper book\'s own coin',()=>run({},async m=>{
  assert.deepEqual(otherCoins(m.state),[]);
  m.state.paper.pos={mint:A};m.state.rules.pos={mint:B};m.of('+30/-10').pos={mint:A};m.of('+40/-12').pos={mint:B};
  assert.deepEqual(otherCoins(m.state),[B]);
}));
test('T15b. backup prices: asked only for a held coin with no price from the last 5 s; a failed answer keeps the last one, and a price nobody needs is dropped',async()=>{
  const now=Date.now(),asked=[],feed={quote:m=>m===A?{priceAt:now}:m===B?{priceAt:now-6000}:null},C='C'.repeat(40);
  const api=async mints=>{asked.push(mints);return mints.map(mint=>({mint}));};
  assert.deepEqual(await backupPrices([A],feed,[],api),[]);assert.deepEqual(asked,[]);
  assert.deepEqual(await backupPrices([A,B,C],feed,[],api),[{mint:B},{mint:C}]);assert.deepEqual(asked,[[B,C]]);
  assert.deepEqual(await backupPrices([B],feed,[{mint:B},{mint:C}],async()=>{throw Error('down');}),[{mint:B}]);
  assert.deepEqual(await backupPrices([],feed,[{mint:B}],api),[],'the paper book holds it now: its own scan asks for the price');
  assert.deepEqual(await backupPrices([B],null,[],api),[{mint:B}],'no feed at all: DEX Screener is the only price');
});
test('T15c. the worker watches the other books only in paper mode, and asks for backup prices on its own timer',()=>{
  const src=fs.readFileSync(new URL('../runner.mjs',import.meta.url),'utf8');
  assert.match(src,/const others=\(\)=>live\|\|botOn\?\[\]:otherCoins\(state\);/,'real money modes watch exactly the coins they watched before');
  assert.match(src,/also:others\}/);
  assert.match(src,/await scanBoth\(\{[^}]*tests,heldRows,shadow:state\.rules\}\)/,'the live scan gets the test books and the backup prices');
  assert.match(src,/async function onTrade[\s\S]{0,400}\n  if\(live\|\|botOn\|\|!running\)return;[^\n]*\n[^\n]*\n  if\(await exitTests\(tests,feed,mint,\(\)=>running\)\)save\(\);/,'every trade reaches the test books, in paper mode only');
  assert.match(src,/backupPrices\([^\n]*heldRows=rows;/,'the backup prices are kept');assert.match(src,/setInterval\([^\n]*backupPrices\(others\(\),feed/,'a slow AI answer in the scan never makes these prices old');
});
test('T16. saved state: an older one gets the books once with the paper book\'s money; a restart keeps them',()=>{
  const state={paper:{...book(40),pos:{mint:A,cost:5}}};
  testBooks(state,1.25);
  assert.deepEqual(Object.keys(state.tests.books),NAMES);assert.equal(state.tests.aiFrom,1.25);assert.ok(state.tests.since>0);
  for(const n of NAMES){assert.equal(state.tests.books[n].cash,45);assert.equal(state.tests.books[n].pos,null);}
  state.tests.books['+30/-10'].cash=12;
  const again=JSON.parse(JSON.stringify(state)),before=JSON.stringify(again);
  assert.equal(testBooks(again,9)[0].book.cash,12);assert.equal(JSON.stringify(again),before);
});
test('T17. the real worker starts on an older saved state, adds the test books and changes nothing else',async()=>{
  const dir=fs.mkdtempSync(join(tmpdir(),'ghost-tests-'));
  const old={paper:{...book(48.5),log:[]},live:book(0),ai:{spent:0,total:0.2,pending:null,log:[]}};
  fs.writeFileSync(join(dir,'state.json'),JSON.stringify(old));
  const p=spawn(process.execPath,['runner.mjs','--desk'],{cwd:join(import.meta.dirname,'..'),env:{PATH:process.env.PATH,GHOST_DATA_DIR:dir,GHOST_FEED:'off',GHOST_RECORD:'off',PORT:'0'}});
  try{
    await new Promise((ok,no)=>{let s='';const on=d=>{s+=d;if(/Private paper/.test(s))ok();};p.stdout.on('data',on);p.stderr.on('data',on);p.on('exit',()=>no(Error(s)));setTimeout(()=>no(Error(s)),15000).unref();});
    const now=JSON.parse(fs.readFileSync(join(dir,'state.json')));
    assert.deepEqual(Object.keys(now.tests.books),NAMES);assert.equal(now.tests.books['+80/-20'].cash,48.5);assert.equal(now.tests.aiFrom,0.2);
    assert.equal(now.paper.cash,48.5);assert.deepEqual(now.paper.log,[]);
  }finally{p.removeAllListeners('exit');p.kill();fs.rmSync(dir,{recursive:true,force:true});}
});
