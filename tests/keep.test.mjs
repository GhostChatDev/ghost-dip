// What the owner set stays: Stop, the counts of the day and the opened parts of the page. And the bot works with nobody on the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {existsSync,mkdtempSync,readFileSync,rmSync,statSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {book,day,strictAi} from '../strategy.mjs';
import {deskPage} from '../deskpage.mjs';
import {report} from '../desk.mjs';
import {readEvents} from '../record.mjs';
import {createBrain} from '../brain.mjs';

const LINK='test-admin-key-0123456789abcdef',sleep=ms=>new Promise(r=>setTimeout(r,ms));
const newDir=(t,state={})=>{const dir=mkdtempSync(join(tmpdir(),'gd-keep-'));writeFileSync(join(dir,'state.json'),JSON.stringify({paper:book(100),live:book(0),ai:{spent:0,pending:null,log:[]},...state}));t.after(()=>rmSync(dir,{recursive:true,force:true}));return dir;};
// One life of the server on a folder that stays, as a disk on Render does. No network: every call fails.
async function server(t,dir,env={}){
  const child=spawn(process.execPath,['--import','data:text/javascript,import fs from "node:fs";globalThis.fetch=async u=>{if(process.env.FETCHLOG)fs.appendFileSync(process.env.FETCHLOG,String(u)+"\\n");if(process.env.NET==="empty")return {ok:true,status:200,json:async()=>[]};throw Error("no network in this test")}','runner.mjs','--desk'],{cwd:join(import.meta.dirname,'..'),
    env:{PATH:process.env.PATH,GHOST_HOSTED:'on',GHOST_AUTOSTART:'on',GHOST_AI:'off',GHOST_FEED:'off',GHOST_RECORD:'off',GHOST_LOCK_FILE:join(dir,'l.lock'),GHOST_DATA_DIR:dir,PORT:'0',SCAN_MS:'2000',GHOST_ADMIN_KEY:LINK,...env}});
  let out='';for(const s of [child.stdout,child.stderr])s.on('data',d=>{out+=d;});t.after(()=>child.kill('SIGKILL'));
  const until=async(what,ms=9000)=>{for(const end=Date.now()+ms;Date.now()<end;await sleep(30))if(await what())return;throw Error('it never came: '+what+'\n'+out);};
  await until(()=>/Hosted desk on port \d+/.test(out));const base='http://127.0.0.1:'+/Hosted desk on port (\d+)/.exec(out)[1];
  const post=p=>fetch(base+p,{method:'POST',headers:{authorization:'Bearer '+LINK}}).then(r=>r.json());
  return {post,until,out:()=>out,saved:()=>JSON.parse(readFileSync(join(dir,'state.json'),'utf8')),end:(sig='SIGTERM')=>new Promise(r=>{child.on('exit',()=>{rmSync(join(dir,'l.lock'),{force:true});r();});child.kill(sig);})}; // a new container starts without the old lock
}

for(const sig of ['SIGTERM','SIGKILL'])test('K1. Stop stays pressed after a restart ('+sig+'), and Start brings the bot back for the next restarts too',async t=>{
  const dir=newDir(t);let s=await server(t,dir);assert.equal((await s.post('/status')).running,true,'it starts by itself');
  await s.post('/stop');await s.end(sig);
  s=await server(t,dir);let now=await s.post('/status');assert.equal(now.running,false,'the owner stopped it: a restart does not start it');assert.match(now.plain,/^Stopped.*round button/);
  await s.until(async()=>!(await s.post('/status')).busy);await s.post('/start');assert.equal((await s.post('/status')).running,true);await s.end(sig);
  s=await server(t,dir);assert.equal((await s.post('/status')).running,true,'a restart while it runs is not a Stop');
});
test('K2. the reasons for "Why no buy today" are still there after a restart; yesterday\'s are not',async t=>{
  let s=await server(t,newDir(t,{why:{day:day(),n:{'creator unknown':7}}}));assert.match((await s.post('/status')).whyNot,/creator unknown 7×/);
  s=await server(t,newDir(t,{why:{day:'2020-01-01',n:{'creator unknown':7}}}));assert.doesNotMatch((await s.post('/status')).whyNot,/7×/);
  s=await server(t,newDir(t,{why:'broken'}));assert.match((await s.post('/status')).whyNot,/no coin got that far yet/);
});
test('K3. the bot goes on scanning with nobody on the page',async t=>{
  const dir=newDir(t);await server(t,dir,{NET:'empty'}); // from here on nothing is asked: no page is open
  const at=new Set(),look=setInterval(()=>{try{at.add(statSync(join(dir,'state.json')).mtimeMs);}catch{/* being written */}},20);t.after(()=>clearInterval(look));const scans=()=>at.size; // every scan saves the state
  await sleep(1000);const was=scans();await sleep(6500);assert.ok(scans()>=was+3,was+' -> '+scans());
});

// The page's own script against a small made-up browser that keeps its storage between two visits.
function visit(store={},{broken=false}={}){
  const els=new Map(),heard={},calls=[];
  const node=id=>{const c=new Set();let text='';return {id,hidden:id==='scans',get textContent(){return text;},set textContent(v){text=String(v);this.children=[];}, // as in a real browser, a text takes the place of what was inside
    value:'',dataset:{},style:{setProperty(){}},disabled:false,checked:false,className:'',children:[],
    classList:{toggle:(k,on=!c.has(k))=>(on?c.add(k):c.delete(k),on),add:k=>c.add(k),remove:k=>c.delete(k),contains:k=>c.has(k)},attrs:{},setAttribute(k,v){this.attrs[k]=String(v);},getAttribute(k){return this.attrs[k]??null;},
    append(...x){this.children.push(...x);},replaceChildren(...x){this.children=x;},querySelectorAll:()=>[],closest(){return this;},addEventListener(){},remove(){},select(){},scrollIntoView(){},focus(){}};};
  const $=id=>els.get(id)??els.set(id,node(id)).get(id),body=node('body');
  const document={getElementById:$,createElement:node,createElementNS:(_,t)=>node(t),createTextNode:x=>x,body,documentElement:node('html'),hidden:false,addEventListener:(e,f)=>{heard[e]=f;}};
  const no=()=>{throw Error('storage is off');},localStorage=broken?{getItem:no,setItem:no,removeItem:no}:{getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v);},removeItem:k=>{delete store[k];}};
  const fetch=async u=>{calls.push(String(u));throw Error('no server in this test');};
  const script=/<script>\n([\s\S]*)<\/script>/.exec(deskPage)[1],window={addEventListener:(e,f)=>{heard[e]=f;}};
  const fns=new Function('document','window','localStorage','fetch','location','navigator','setInterval','setTimeout',script+';return {draw,forget};')(document,window,localStorage,fetch,{hash:'',origin:'http://x',href:'http://x/'},{userAgent:''},()=>0,()=>0);
  return {$,els,body,heard,calls,store,document,...fns};
}
test('K4. what was opened on the page is open again on the next visit',()=>{
  const a=visit();assert.equal(a.body.classList.contains('details'),false);assert.equal(a.$('scans').hidden,true);
  a.$('details').onclick();a.$('toggle').onclick();a.$('wgranges').children.flat().find(b=>b.dataset.range==='1w').onclick();
  const b=visit(a.store);assert.equal(b.body.classList.contains('details'),true);assert.match(b.$('details').textContent,/Hide/);assert.equal(b.$('scans').hidden,false);assert.match(b.$('toggle').textContent,/Hide/);
  assert.ok(b.calls.some(u=>u==='/portfolio?range=1w'),b.calls.join());
  b.$('details').onclick();b.$('toggle').onclick();const c=visit(b.store);assert.equal(c.body.classList.contains('details'),false);assert.equal(c.$('scans').hidden,true);
});
test('K5. a browser that stores nothing, or stores rubbish, still opens the page',()=>{
  assert.equal(visit({},{broken:true}).body.classList.contains('details'),false);
  for(const x of ['{','null','7','"x"','{"range":"<b>","details":1}']){const p=visit({'ghostdip.view':x});assert.ok(p.calls.some(u=>u==='/portfolio?range=1d'),x);}
});
test('K6. coming back to the page asks the server at once; leaving it asks nothing',()=>{
  const p=visit(),n=()=>p.calls.filter(u=>u==='/status').length,was=n();
  p.document.hidden=true;p.heard.visibilitychange();assert.equal(n(),was);
  p.document.hidden=false;p.heard.visibilitychange();assert.equal(n(),was+1);
});
test('K7. the risk boxes for real money are never remembered',()=>{
  const p=visit();p.$('ack').checked=true;p.$('botack').checked=true;p.$('details').onclick();assert.doesNotMatch(JSON.stringify(p.store),/ack/i);
  assert.equal(visit(p.store).$('botack').checked,false);
});
const OWNER={...report(book(100),[]),viewer:'owner',running:true,message:'Scanning',at:Date.now(),ai:0,bot:null};
test('K8. Sign out leaves nothing of the owner in the page or in the browser: not the set-up lines, not what was opened',()=>{
  const p=visit();p.$('details').onclick();assert.match(p.store['ghostdip.view']??'',/details/);
  p.draw({...OWNER,setup:[{id:'trades',now:'done',name:'Paper trades first',say:'212 closed. The paper test is passed.'}]});assert.match(p.$('setuppill').textContent,/ready/);
  p.forget();p.draw({viewer:'public',wc:null});
  assert.equal(p.store['ghostdip.view'],undefined);assert.equal(p.body.classList.contains('details'),false);assert.equal(p.$('scans').hidden,true);
  assert.doesNotMatch(p.$('setuppill').textContent,/ready|to do/);assert.doesNotMatch(JSON.stringify(p.$('setuprows').dataset),/212/);
  p.draw({...OWNER,setup:[{id:'trades',now:'done',name:'Paper trades first',say:'213 closed.'}]});assert.ok(p.$('setuprows').children.length,'and it is drawn again at the next sign-in');
});
test('K9. Sign out leaves nothing of the practices in the page: no total, no coin, no bet',()=>{
  const p=visit(),open=[{coin:'ZZA',mint:'ZZA',at:1,since:1,src:'pool',half:true,value:9,fees:1,price:1,cost:1,net:7,pct:9,perDay:.01}],done=[{coin:'ZZB',mint:'ZZB',at:1,in:1,out:2,why:'ZZC',half:true,fees:1,price:1,cost:1,net:7,pct:9}];
  const bets={since:1,stake:61,running:true,coins:987654,can:3,n:31,wins:20,net:4321.5,avg:1,avgWo3:.5,other:.1,need:30,verdict:'passing',tp1:3,tp2:2,open,done};
  const page=()=>JSON.stringify([...p.els.values()]),of=['pool','fall','fall2','new','call','crash'];
  p.draw({...OWNER,crash:{since:1,account:1,stake:61,running:true,n:31,wins:20,net:4321.5,avg:1,avgWo3:.5,need:100,missed:2,skipped:0,late:7,verdict:'too few',open:[{coin:'ZZA',at:1,late:3,net:7,pct:9}],done:[{coin:'ZZB',at:1,out:2,why:'ZZC',late:3,net:7,pct:9}]},callouts:{why:'',running:true,calls:987654,coins:3,need:100,days:7,stake:61,rows:[{id:'first',name:'ZZA',closed:3,wins:1,avg:1,net:4321.5,open:['ZZA'],verdict:'too few'}],done:[{who:'First call',mint:'ZZB',out:2,net:7,pct:9,why:'ZZC'}]},falls:bets,falls2:bets,newcoins:{...bets,day:1,next:[{coin:'ZZD',at:3}]},pools:{start:244,value:251.5,net:4321.5,fees:4,price:5,costs:1.5,since:1,closed:1,tp1:1,tp2:1,running:true,open,done}});
  for(const c of of){assert.match(p.$(c+'net').textContent,/4,?321/,c);assert.match(JSON.stringify([p.$(c+'rows'),p.$(c+'done')]),/ZZA[\s\S]*ZZB/,c);assert.ok(p.$(c+'say').textContent&&p.$(c+'note').textContent,c);}assert.match(page(),/ZZD/);
  p.forget();p.draw({viewer:'public',wc:null});assert.doesNotMatch(page(),/ZZ|4,?321|987,?654/);
  for(const c of of)for(const x of ['net','say','rows','done','note'])assert.equal(p.$(c+x).textContent,'',c+x);
});
test('K9b. the same for Follow the callers, Pile-in and the card that says who is winning',()=>{
  const p=visit(),c={since:1,running:true,start:10,stake:1,n:31,net:4321.5,judged:31,won:60,avg:1,avgWoBest:1,late:1,need:300,callers:30,verdict:'too few',sure:{is:'luck',avg:1,low:-98.7,high:98.7},skipped:2,covered:98.7,wallet:4331.5,inCoins:1,watching:241,of:241,main:133,aside:1,open:[{mint:'ZZA',who:'ZZW',at:1,pct:9}],done:[{mint:'ZZB',who:'ZZW',out:2,pct:9,sol:.1}],coins:[{mint:'ZZC',callers:3,sol:5,at:1}],feed:[{at:1,who:'ZZW',mint:'ZZD',buy:true,sol:1,why:'followed'}]};
  const page=()=>JSON.stringify([...p.els.values()]);p.draw({...OWNER,callers:c,crowd:c});for(const x of ['ZZA','ZZB','ZZC','ZZD','98.7'])assert.ok(page().includes(x),x);assert.match(JSON.stringify(p.$('boardrows')),/4321/);
  p.forget();p.draw({viewer:'public',wc:null});assert.doesNotMatch(page(),/ZZ|4,?3[23]1|98\.7/);
});
test('K10. after small buys are switched back on, today\'s reasons no longer say they are switched off',async t=>{
  const saved=()=>newDir(t,{why:{day:day(),n:{'small-coin buying is switched off':500,'creator unknown':7}}});
  let s=await server(t,saved(),{SMALL_BUYS:'on'});let line=(await s.post('/status')).whyNot;assert.doesNotMatch(line,/switched off/);assert.match(line,/creator unknown 7×/,'the other reasons stay');
  s=await server(t,saved(),{SMALL_BUYS:'off'});assert.match((await s.post('/status')).whyNot,/switched off 5\d\d×/,'while it is off the line still says so');
});
for(const off of ['off','Off',' OFF ','"off"'])test('K10b. the switches in Render work however a phone writes the word: '+JSON.stringify(off),async t=>{
  const was=()=>newDir(t,{callers:{since:1},crowd:{since:1},why:{day:day(),n:{'small-coin buying is switched off':500}}});
  let s=await (await server(t,was(),{CALLER_BUYS:off,SMALL_BUYS:off})).post('/status');assert.deepEqual([s.callers.off,s.crowd.off,s.small],[true,true,false]);
  if(off==='off'){s=await (await server(t,was(),{CALLER_BUYS:'on',SMALL_BUYS:'on'})).post('/status');assert.deepEqual([s.callers.off,s.crowd.off,s.small],[undefined,undefined,true]);}
});
for(const cash of [0,-.02])test('K11. a practice account that has spent its last dollar (cash '+cash+') still starts: it must not crash at every restart',async t=>{
  const paper=book(100);paper.cash=cash;const s=await server(t,newDir(t,{paper}));assert.equal((await s.post('/status')).running,true);
});
test('K12. AI_PAPER=off: no AI is asked for practice, though GHOST_AI=on and a key is saved; real money keeps its check',async t=>{
  const owed=()=>({rows:[{mint:'So11111111111111111111111111111111111111112',at:Date.now()-600000,price:1,tp:8,sl:8,done:{at:Date.now()-60000,net:-1,pct:-5,move:-3,why:'stop'}}]});
  const life=async mode=>{const dir=newDir(t,{team:owed(),big:{v:4,since:1,jumpFrom:1,first:1,aiFrom:0}}),log=join(dir,'asked.txt'),s=await server(t,dir,{GHOST_AI:'on',AI_PAPER:mode,OPENROUTER_API_KEY:'sk-or-v1-'+'a'.repeat(64),FETCHLOG:log});
    await sleep(3500);const now=await s.post('/status');await s.end();return {now,asked:existsSync(log)?readFileSync(log,'utf8').split('\n').filter(u=>u.includes('openrouter')):[]};};
  const on=await life('team');assert.ok(on.asked.length>0,'with the team a lesson is asked for, so this test can see a question');
  const off=await life('off');assert.deepEqual(off.asked,[]);assert.equal(off.now.team,null);assert.equal(off.now.brain,null);assert.equal(off.now.aiOff,true);assert.equal(off.now.aiOn,false,'the ledger must not say the AI gates entries');assert.doesNotMatch(off.now.whyNot,/AI today/);
  assert.match(off.now.setup.find(r=>r.id==='ai').say,/off for practice/);
  assert.equal(strictAi({GHOST_HOSTED:'on',GHOST_AI:'on'},false),true,'real money still needs the AI');
  const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');assert.match(src('runner.mjs'),/asked=beside\|\|quiet\?/,'off: a practice buy asks nothing before it');for(const x of [/'the rules decide each buy'/,/'off for practice trades'/,/'The AI is off for practice trades: the rules decide each buy\.'/])assert.match(src('deskpage.mjs'),x);assert.match(src('render.yaml'),/- key: GHOST_AI\s+value: "on"/,'real money keeps its check');
});
test('K13. with the AI off, a vote saved while it was on does not block a buy',()=>{
  const A='So11111111111111111111111111111111111111112',market={quote:()=>({price:1}),status:()=>({up:true}),quotes:()=>[]};
  const state={paper:book(100),agent:{picks:[{mint:A,at:Date.now(),price:1,said:Date.now(),votes:[{who:'trader',yes:false}],buy:false}]}};
  assert.match(createBrain({state,market}).news(A),/said no/);assert.equal(createBrain({state,market,off:()=>true}).news(A),null);
});
