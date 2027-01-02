// "Who is winning?": one card with every practice, and the sum that says whether a result is more than luck (luck.mjs, its math in Rust).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sure} from '../luck.mjs';
import {fallsView} from '../falls.mjs';
import {crashView} from '../crash.mjs';
import {newCoinsView} from '../newcoins.mjs';
import {flowView} from '../flow.mjs';
import {callersView} from '../callers.mjs';
import {deskPage} from '../deskpage.mjs';
import {watchView} from '../watch.mjs';
import {goalsView} from '../goals.mjs';
import {desk} from '../desk.mjs';
const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'),near=(a,b,e)=>assert.ok(Math.abs(a-b)<=e,a+' is not '+b);

test('B1. seven trades, five won, +3.4% on average: that can still be luck; fewer than five results say nothing',()=>{
  const s=sure([17.8,17.2,3.6,4.5,7,-13.3,-13]);near(s.avg,3.4,.01);near(s.low,-8.3,.2);near(s.high,15.1,.2);assert.equal(s.is,'luck');
  for(const l of [[],[50],[50,60,70,80],null,undefined,[NaN,5,6,7,8]])assert.equal(sure(l),null);
});
test('B2. many steady wins are more than luck, many steady losses too; one giant win among losses is not',()=>{
  const many=(n,f)=>Array.from({length:n},(_,i)=>f(i));assert.equal(sure(many(60,i=>2+(i%5-2))).is,'winning');assert.equal(sure(many(60,i=>-2+(i%5-2))).is,'losing');
  assert.equal(sure([...many(59,()=>-3),900]).is,'luck');assert.equal(sure(many(20,()=>1)).is,'winning');assert.equal(sure(many(20,()=>0)).is,'luck');
});
test('B3. luck is called winning about 1 time in 40, not more',()=>{
  let seed=7;const rnd=()=>(seed=(seed*48271)%2147483647)/2147483647,normal=()=>Math.sqrt(-2*Math.log(rnd()))*Math.cos(2*Math.PI*rnd());
  for(const n of [5,7,12,40]){let win=0;for(let k=0;k<4000;k++)if(sure(Array.from({length:n},()=>normal()*10)).is==='winning')win++;assert.ok(win/4000<.035&&win/4000>.015,n+' results: '+win/4000);}
});
test('B4. every practice that bets says how sure its result is',()=>{
  const pcts=[5,6,7,8,9,10],B={since:1,n:6,wins:6,net:5,pcts,other:{n:0,sum:0},open:[],done:[],skipped:0,missed:0,first:{},day:1,tp1:0,tp2:0};
  assert.equal(fallsView({falls2:B},true,'falls2').sure.is,'winning');assert.equal(crashView({crash:B},true).sure.is,'winning');assert.equal(newCoinsView({newcoins:B},true).sure.is,'winning');
  assert.equal(flowView({since:1,days:pcts.map((p,i)=>[i,p,p/100]),net:5,pos:{},past:true},true).sure.is,'winning');
  // a caller with many bets counts once, as in its own test
  const bets=Array.from({length:30},(_,i)=>({id:'b'+i,who:i<23?'a':'b'+i,r:i<23?.1:-.05}));const s=callersView({callers:{since:1,n:30,net:1,bets}},true).sure;assert.equal(s.is,'luck');assert.ok(s.low<0&&s.high>0);
});
// The page's own code, run on a made-up page.
function board(s){
  const body=deskPage.slice(deskPage.indexOf('function drawBoard(s){')),code=body.slice(0,body.indexOf('\n}\n')+2),E={},mk=(t,c,x)=>{const e={tag:t,cls:c,text:x??'',kids:[],append(...k){e.kids.push(...k);},replaceChildren(...k){e.kids=k;},set textContent(v){e.text=v;},get textContent(){return e.text+e.kids.map(k=>k.textContent??String(k)).join(' ');}};return e;};
  new Function('$','el','plusUsd','count2','s',code+';drawBoard(s);')(id=>E[id]??=mk('div'),mk,n=>(n>0?'+':'')+'$'+n.toFixed(2),(n,w)=>n+' '+w+(n===1?'':'s'),s);return E;
}
test('B5. the card: every practice there is, the best first, in plain words; none is called a winner on luck',()=>{
  const sureOf=(is,avg,low,high)=>({is,avg,low,high}),s={small:true,wide:{now:{closed:7,wins:5,net:14.5},goal:50,sure:sureOf('luck',3.4,-8.3,15.1)},crash:{n:0,wins:0,net:0,need:100,sure:null,verdict:'too few'},falls2:{n:40,wins:30,net:60,need:100,sure:sureOf('winning',2,1,3),verdict:'too few'},callers:{n:2,net:-.3,won:50,judged:2,need:300,sure:null,verdict:'too few'},pools:{net:1.2,open:[1,2]},newcoins:null,flow:null,callouts:null,falls:null};
  const E=board(s),rows=E.boardrows.kids.map(k=>k.textContent);assert.equal(E.boardcard.hidden,false);assert.equal(rows.length,5);
  assert.match(rows[0],/fall/i);assert.match(rows[0],/more than luck/);assert.match(rows[1],/Small coins/);assert.match(rows[1],/7 finished, 5 won/);assert.match(rows[1],/-8\.3% and \+15\.1%/);assert.match(rows[1],/can still be luck/);
  assert.ok(rows.some(r=>/-0\.30 SOL/.test(r)));assert.match(E.boardsay.textContent,/1 practice/);assert.match(E.boardsay.textContent,/practice money/i);
  const none=board({...s,falls2:null});assert.match(none.boardsay.textContent,/No practice/);assert.equal(board({}).boardcard.hidden,true);
});
test('B5b. a practice that the owner switched off says so on the card, the others do not',()=>{
  const f={n:2,net:-.3,won:50,judged:2,need:300,sure:null,verdict:'too few'},rows=board({callers:{...f,off:true},crowd:f}).boardrows.kids.map(k=>k.textContent);assert.match(rows.find(r=>/Follow the callers/.test(r)),/Switched off\. 2 finished/);assert.doesNotMatch(rows.find(r=>/Pile-in/.test(r)),/Switched off/);
});
test('B6. small-coin buys are on again in the settings of the server: the owner\'s choice of 2 January 2027 ("turn it all on"), practice money only',()=>{
  assert.match(src('render.yaml'),/- key: SMALL_BUYS\s+value: "on"/);assert.match(src('render.yaml'),/- key: TRADING_MODE\s+value: "paper"/);assert.match(src('render.yaml'),/- key: AI_PAPER\s+value: "off"/);assert.doesNotMatch(src('RENDER.md'),/buys are switched off\*\*/);
});
test('B7. a visitor does not get the card, and no model name or code word is in it',()=>{
  assert.match(deskPage,/id="boardcard" hidden/);assert.doesNotMatch(/body\.watching[^{]*:not\(#watchcard\)[^{]*/.exec(deskPage)[0],/boardcard/);assert.equal(watchView({mode:'paper',running:true,wide:{now:{}}}).wide,undefined);
});
test('B8. the Goal card says why nothing is added while small-coin buys are off',()=>{
  const g=o=>goalsView({running:true,aiFrom:'server',aiUsed:false,asked:0,closes:0,net:0,times:[],...o});assert.match(g({small:false}).say,/small-coin buys are switched off/i);assert.doesNotMatch(g({small:true}).say+g({}).say,/switched off/);assert.match(src('runner.mjs'),/goalsView\(\{[^\n]*small:!smallOff/);
});
test('B9. without a private link the page does not send the owner looking for one',async t=>{
  const ask=async o=>{const {server,url}=await desk(0,()=>({}),()=>{},{hosted:true,...o});t.after(()=>server.close());return (await fetch(new URL('/status',url),{method:'POST'})).json();};
  assert.equal((await ask({})).link,false);assert.equal('link' in await ask({adminKey:'test-admin-key-0123456789abcdef'}),false);
  assert.match(deskPage,/s\.link===false\?'Private desk: sign in with your wallet'\+\(s\.pw\?' and your password':''\)/);
});
