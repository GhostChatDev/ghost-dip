// The journal and the "What we learned" card: read from the saved paper trades, nothing invented, and nothing is ever changed by it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {book,step} from '../strategy.mjs';
import {report} from '../desk.mjs';
import {deskPage} from '../deskpage.mjs';
import {closedTrades,learnView,FIRST_LOOK,GOOD_LOOK} from '../learn.mjs';

const T=Date.UTC(2026,11,24,3),M=60000,coin=n=>String.fromCharCode(65+n%26).repeat(43)+String.fromCharCode(65+Math.floor(n/26));
// One finished trade: $10 in, `net` out of it. `at` is what the coin looked like when it was bought.
const pair=(i,net,why='profit',at={cap:9000,buys:30,sells:5,change:20,volume:4000})=>[
  {time:T+i*20*M,mode:'paper',side:'buy',mint:coin(i),qty:100,price:.099,fee:.1,reason:'rising momentum',...(at?{at}:{})},
  {time:T+i*20*M+2*M,mode:'paper',side:'sell',mint:coin(i),qty:100,price:(10+net+.1)/100,fee:.1,reason:why}];
const state=(paper,over={})=>({paper:{log:paper},rules:{since:T-1,log:[]},ai:{log:[],total:0},tests:{since:T-1,aiFrom:0,books:{}},...over});
const many=(n,f)=>Array.from({length:n},(_,i)=>f(i)).flat();

test('L1. a paper buy saves what the coin looked like; a sale does not, and money is the same as before',async()=>{
  const b=book(100),now=Date.now(),q={mint:coin(1),cap:9100,price:1e-5,native:1e-7,at:now,priceAt:now,buys:31,sells:6,change:18,volume:4200,smart:2};
  b.seen={[q.mint]:{price:9e-6,at:now-5000}};
  assert.equal(await step(b,[q],async()=>true,async()=>q,()=>true),'Buy: rising momentum');
  assert.deepEqual(b.log[0].at,{cap:9100,buys:31,sells:6,change:18,volume:4200,smart:2});assert.ok(Math.abs(b.cash-95)<1e-9);
  await step(b,[{...q,price:2e-5,priceAt:Date.now()+5}],async()=>true,async()=>q,()=>true);assert.equal(b.log[1].side,'sell');assert.ok(!('at' in b.log[1]));
});
test('L2. closed trades: money in, money out and profit are right; a broken or unpaired line is left out, never guessed',()=>{
  const [a]=closedTrades(pair(0,2));assert.equal(a.cost,10);assert.equal(a.net,2);assert.equal(a.pct,20);assert.equal(a.held,2*M);assert.equal(a.why,'profit');
  const [buy,sell]=pair(1,1);
  assert.equal(closedTrades([sell]).length,0);assert.equal(closedTrades([buy]).length,0);assert.equal(closedTrades([buy,{...sell,mint:coin(9)}]).length,0);
  assert.equal(closedTrades([{...buy,price:NaN},sell]).length,0);assert.equal(closedTrades([buy,{...sell,qty:5}]).length,0);
  assert.equal(closedTrades([null,{...buy,mode:'live'},{...sell,mode:'live'},...pair(2,1)]).length,1);
  for(const x of [undefined,null,{},'x'])assert.deepEqual(closedTrades(x),[]);
});
test('L3. the journal: newest first, the open trade on top, the AI answers of that buy beside it, and the total over ALL trades',()=>{
  const log=many(40,i=>pair(i,i%2?1:-1,i%2?'profit':'stop')),open={...pair(41,0)[0]};
  const ai=[{at:pair(39,0)[0].time-5000,mint:coin(39),role:'a',pass:true,cost:.004},{at:pair(39,0)[0].time-3000,mint:coin(39),role:'b',pass:true,cost:.006},{at:T-9e6,mint:coin(39),role:'a',pass:false,cost:1}];
  const j=learnView(state([...log,open],{ai:{log:ai,total:1}})).journal;
  assert.equal(j.open.mint,coin(41));assert.equal(j.rows.length,30);assert.equal(j.rows[0].mint,coin(39));assert.equal(j.closed,40);assert.equal(j.wins,20);assert.equal(j.net,0);
  assert.deepEqual(j.rows[0].ai,{yes:2,no:0,cost:.01});assert.equal(j.rows[1].ai,null);assert.equal(j.rows[0].cap,9000);assert.match(j.rows[0].why,/\+20%/);assert.match(j.rows[1].why,/8%/);
  assert.equal(learnView(state([])).journal.open,null);
});
test('L4. groups add up to the whole, and an old trade without the saved facts is not put in a size group',()=>{
  const log=[...pair(0,2,'profit',{cap:8500,change:12}),...pair(1,-1,'stop',{cap:14000,change:60}),...pair(2,-1,'time',null)],l=learnView(state(log)).learned;
  const by=k=>l.groups.find(g=>g.id===k);
  assert.equal(by('exit').rows.reduce((n,r)=>n+r.closed,0),3);assert.equal(by('exit').rows.reduce((n,r)=>n+r.net,0),0);
  assert.equal(by('cap').rows.reduce((n,r)=>n+r.closed,0),2);assert.equal(by('cap').rows[0].wins,1);
  assert.ok(!learnView(state(pair(0,1,'profit',null))).learned.groups.some(g=>g.id==='cap'));
});
test('L5. under 50 closed trades there is never a suggestion, whatever the numbers say',()=>{
  assert.equal(FIRST_LOOK,50);assert.equal(GOOD_LOOK,200);
  const l=learnView(state(many(49,i=>pair(i,i%2?-3:-3.1,'stop',{cap:14000,change:20})))).learned;
  assert.deepEqual(l.tips,[]);assert.match(l.say,/49 of 50/);
  assert.match(learnView(state([])).learned.say,/0 of 50/);
});
test('L6. a clear difference gives a suggestion, a small one does not; under 200 trades it says that it can still be luck',()=>{
  const mix=n=>many(n,i=>pair(i,i%2?(i%4===1?-3:-2.8):(i%4===0?2:2.2),i%2?'stop':'profit',{cap:i%2?14000:9000,change:20}));
  const l=learnView(state(mix(60))).learned,t=l.tips.find(x=>/\$11k/.test(x.text));assert.ok(t,JSON.stringify(l.tips));assert.equal(t.sure,false);assert.match(l.say,/luck/);assert.match(t.text,/lost 2\d\.\d%/,'no double minus');
  assert.equal(learnView(state(mix(240))).learned.tips.find(x=>/\$11k/.test(x.text)).sure,true);
  const even=learnView(state(many(60,i=>pair(i,i%4<2?1:-1,i%4<2?'profit':'stop',{cap:i%2?14000:9000,change:20})))).learned;
  assert.deepEqual(even.tips,[]);assert.match(even.say,/No difference/);
});
test('L7. another exit is suggested only when its test account did clearly better on the same days',()=>{
  const paper=many(60,i=>pair(i,i%2?.2:-.2)),better=many(60,i=>pair(i,i%2?2.2:1.8)),same=many(60,i=>pair(i,i%2?.3:-.2));
  const tips=b=>learnView(state(paper,{tests:{since:T-1,aiFrom:0,books:{'+40/-12':{log:b}}}})).learned.tips.map(x=>x.text).join('|');
  assert.match(tips(better),/\+40%.*12%/);assert.equal(tips(same),'');
  const late=learnView(state(paper,{tests:{since:T+1e12,aiFrom:0,books:{'+40/-12':{log:better}}}})).learned.tips;assert.deepEqual(late,[],'trades from before the test accounts began do not count');
});
test('L8. what the AI refused: the account without the AI shows what those coins did, and only coins it was really asked about',()=>{
  const rules=[...pair(0,-3,'stop'),...pair(1,-1,'stop'),...pair(2,5),...pair(3,4)],at=i=>pair(i,0)[0].time;
  const ai=[{at:at(0)-4000,mint:coin(0),pass:true},{at:at(0)-2000,mint:coin(0),pass:false},{at:at(1)+20000,mint:coin(1),pass:false},{at:at(2)-2000,mint:coin(2),pass:true},{at:at(3)-30*M,mint:coin(3),pass:false}];
  const r=learnView(state([],{rules:{since:T-1,log:rules},ai:{log:ai,total:0}})).learned.refused;
  assert.deepEqual(r,{closed:2,wins:0,net:-4,say:'Too few to judge the AI'});
  assert.equal(learnView(state([])).learned.refused,null);assert.equal(learnView({paper:{log:[]}}).learned.refused,null,'an old saved state');
});
test('L9. it only reads: the saved state is the same after it, and no trading code loads it',()=>{
  const s=state(many(60,i=>pair(i,1))),before=JSON.stringify(s);learnView(s);assert.equal(JSON.stringify(s),before);
  for(const f of ['strategy.mjs','engine.mjs','roles.mjs','usdcbot.mjs','botrun.mjs','testbooks.mjs'])assert.ok(!/learn\.mjs/.test(readFileSync(new URL('../'+f,import.meta.url),'utf8')),f);
  assert.match(readFileSync(new URL('../runner.mjs',import.meta.url),'utf8'),/learn:learnView\(state\)/);
});
// Made-up luck, the same on every run: win 17% or lose 11%, with nothing about the coin that matters.
const lucky=(seed,n,p)=>{let x=seed*7919+1;const r=()=>(x=(x*48271)%2147483647)/2147483647;for(let i=0;i<20;i++)r();
  return many(n,i=>{const w=r()<p;return pair(i,w?1.7:-1.1,w?'profit':'stop',{cap:8000+r()*7000,change:r()*60});});};
test('L12. a bot that only loses its fees is told so once; no kind of coin is blamed for it, and pure luck is almost never called an idea',()=>{
  let blamed=0,sure=0,told=0;
  for(let i=1;i<=150;i++){const t=learnView(state(lucky(i,200,.25))).learned.tips,skip=t.filter(x=>/Maybe skip/.test(x.text));if(skip.length)blamed++;if(skip.some(x=>x.sure))sure++;if(t.some(x=>/rules in use lose/.test(x.text)))told++;}
  assert.ok(blamed<=45,'blamed '+blamed);assert.ok(sure<=8,'sure '+sure);assert.ok(told>=130,'told '+told);
});
test('L13. an early sign is still called luck after 200 trades, and 20 trades never make a sure idea',()=>{
  const log=many(240,i=>{const big=i%12===0;return pair(i,big?(i%24?-3:-2.6):(i%2?1.2:-.9),big?'stop':'profit',{cap:big?14000:9000,change:20});}),l=learnView(state(log)).learned,t=l.tips.find(x=>/\$11k/.test(x.text));
  assert.ok(t);assert.equal(t.sure,false);assert.match(l.say,/luck/);
});
test('L14. a test account that earned less money, or exactly the same per trade, is never called better',()=>{
  const paper=many(300,i=>pair(i,i%2?.5:.1)),few=many(300,i=>i%5?[]:pair(i,i%2?1.2:.9)),flat=many(60,i=>pair(i,-.39)),tips=(a,b)=>learnView(state(a,{tests:{since:T-1,aiFrom:0,books:{'+80/-20':{log:b}}}})).learned.tips.filter(x=>/Selling at/.test(x.text));
  assert.deepEqual(tips(paper,few),[]);assert.deepEqual(tips(flat,flat.slice(0,40)),[]);
});
test('L15. the AI is judged only when the coins it refused clearly did worse or better than the others',()=>{
  const view=(a,b)=>{const rules=many(80,i=>pair(i,i<40?a(i):b(i)));return learnView(state([],{rules:{since:T-1,log:rules},ai:{log:Array.from({length:40},(_,i)=>({at:pair(i,0)[0].time-1000,mint:coin(i),pass:false,cost:.02})),total:.8}})).learned.refused.say;};
  const mixed=i=>i%2?1:-1.2;
  assert.equal(view(mixed,mixed),'No clear difference yet');assert.match(view(i=>i%2?-2:-1.6,mixed),/worse.*AI helped/);assert.match(view(i=>i%2?2:1.6,mixed),/better.*AI was wrong/);
});
// The page: a small fake document that keeps what is put in it.
const pageOf=()=>{
  const els=new Map(),node=()=>({style:{setProperty(){}},dataset:{},children:[],className:'',hidden:false,textContent:'',classList:{toggle(){}},append(...x){this.children.push(...x);},appendChild(x){this.children.push(x);},replaceChildren(...x){this.children=x;},setAttribute(){},animate(){}});
  const document={body:node(),getElementById:id=>{if(!els.has(id))els.set(id,node());return els.get(id);},createElement:node,createElementNS:node,createTextNode:t=>({textContent:t})};
  const {draw}=new Function('document','fetch','location','setInterval',deskPage.slice(deskPage.lastIndexOf('<script>')+8,deskPage.lastIndexOf('</script>'))+';return {draw};')(document,async()=>({ok:false}),{hash:''},()=>0);
  const text=n=>(n.textContent||'')+(n.children??[]).map(text).join(' ');
  return {draw,$:id=>document.getElementById(id),text:id=>text(document.getElementById(id))};
};
test('L10. the page shows both cards in plain words, and wipes them when the login ends',()=>{
  const p=pageOf(),show=learn=>p.draw({...report(book(100),[]),running:true,message:'x',at:Date.now(),ai:0,bot:null,botWallet:null,botBooks:null,viewer:'owner',learn});
  show(learnView(state([])));assert.match(p.text('jrows'),/No finished paper trade yet/);assert.equal(p.$('journalcard').hidden,false);assert.match(p.text('learnsay'),/0 of 50/);
  show(learnView(state([...pair(0,2),...pair(1,-1,'stop')])));assert.match(p.text('jsum'),/AI cost is not/);
  assert.match(p.text('jrows'),/WIN/);assert.match(p.text('jrows'),/LOSS/);assert.match(p.text('jrows'),/\+\$2\.00/);assert.match(p.text('jrows'),/-\$1\.00/);assert.match(p.text('jsum'),/2 trades/);assert.match(p.text('learnrows'),/8%/);
  p.draw({viewer:'public',wc:null});for(const id of ['jrows','jsum','learnsay','learnrows','learntips'])assert.equal(p.text(id).trim(),'',id);
  assert.equal(p.$('journalcard').hidden,true);assert.equal(p.$('learncard').hidden,true);
  show(undefined);assert.equal(p.$('journalcard').hidden,true,'an older worker without it');
});
test('L11. the real worker: the journal is there after a start, and the same after a stop and a second start; a visitor sees nothing of it',async t=>{
  const LINK='test-admin-key-0123456789abcdef',dir=mkdtempSync(join(tmpdir(),'gd-learn-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const log=[...pair(0,2),...pair(1,-1,'stop')];writeFileSync(join(dir,'state.json'),JSON.stringify({paper:{...book(101),log},live:{...book(0),mode:'live'},ai:{spent:0,total:0,limit:.5,pending:null,log:[]}}));
  const start=async()=>{
    const child=spawn(process.execPath,['--import','data:text/javascript,globalThis.fetch=async()=>{throw Error("no network in this test")}','runner.mjs','--desk'],{cwd:join(import.meta.dirname,'..'),
      env:{PATH:process.env.PATH,GHOST_HOSTED:'on',GHOST_LOCK_FILE:join(dir,'lock'),GHOST_DATA_DIR:dir,PORT:'0',GHOST_FEED:'off',GHOST_RECORD:'off',TRADING_MODE:'paper',GHOST_ADMIN_KEY:LINK}});
    t.after(()=>child.kill('SIGKILL'));let out='';
    const port=await new Promise((ok,no)=>{const timer=setTimeout(()=>no(Error('no desk: '+out)),10000),read=d=>{out+=d;const m=out.match(/Hosted desk on port (\d+)/);if(m){clearTimeout(timer);ok(m[1]);}};child.stdout.on('data',read);child.stderr.on('data',read);child.on('exit',()=>no(Error('ended: '+out)));});
    const status=async key=>(await fetch('http://127.0.0.1:'+port+'/status',{method:'POST',headers:key?{authorization:'Bearer '+key}:{}})).json();
    return {mine:await status(LINK),visitor:await status(),stop:()=>new Promise(ok=>{child.once('exit',ok);child.kill('SIGTERM');})};
  };
  const a=await start();assert.equal(a.mine.learn.journal.closed,2);assert.deepEqual(a.mine.learn.journal.rows.map(r=>r.net),[-1,2]);assert.ok(!('learn' in a.visitor));await a.stop();
  const b=await start();assert.deepEqual(b.mine.learn.journal,a.mine.learn.journal);await b.stop();
});
