import test from 'node:test';
import assert from 'node:assert/strict';
import {deskPage} from '../deskpage.mjs';
import {report} from '../desk.mjs';
import {book} from '../strategy.mjs';

// A stand-in page: every element keeps what draw() sets on it, so the test can read the result.
const make=()=>{
  const els=new Map();
  const node=()=>new Proxy({style:{setProperty(){}},dataset:{},children:[],className:''},{get(t,k){if(k in t)return t[k];
    if(['append','appendChild','replaceChildren','setAttribute','addEventListener','setProperty'].includes(k))return(...a)=>{t.children=a;};
    return undefined;},set(t,k,v){t[k]=v;return true;}});
  const body=node();body.classList={toggle(){}};
  const document={body,getElementById:id=>{if(!els.has(id))els.set(id,node());return els.get(id);},createElement:()=>node(),createElementNS:()=>node(),createTextNode:()=>node()};
  const code=deskPage.slice(deskPage.indexOf('<script>')+8,deskPage.lastIndexOf('</script>'));
  const {draw}=new Function('document','fetch','location','setInterval',code+';return {draw};')(document,async()=>({ok:false}),{hash:''},()=>0);
  return {draw,body,el:id=>document.getElementById(id)};
};
// A full snapshot from the desk's own report(), so the page gets every field it expects; only the numbers under test change.
const snap=(extra={})=>({...report(book(55),[]),running:true,message:'Scanning',at:Date.now(),ai:0,...extra});

// The owner asked for no motion on the desk except the graphs (like design/reference.jpg). These tests keep it that way.
const css=deskPage.slice(deskPage.indexOf('<style>'),deskPage.indexOf('</style>'));

test('1. the page CSS has no animation, no transition and no keyframes',()=>{
  assert.doesNotMatch(css,/@keyframes|animation\s*:|animation-name|transition\s*:/);
});

test('2. the page script sets no motion hooks and no flash classes',()=>{
  assert.doesNotMatch(deskPage,/dataset\.(run|pl)\b|data-run|data-pl|\bpop[01ab]\b|flash\(|requestAnimationFrame/);
});

test('3. drawing a running snapshot and then won and lost trades changes no animation state',()=>{
  const p=make();
  p.draw(snap({running:true}));
  p.draw(snap({closed:1,wins:1,cash:57}));
  p.draw(snap({closed:2,wins:1,losses:1,cash:56}));
  assert.equal(p.body.dataset.run,undefined);
  assert.equal(p.body.dataset.pl,undefined);
  assert.doesNotMatch(String(p.el('wl').className),/pop|win|loss/);
});

test('4. the bot panel draws from the bot numbers: real USDC in bot mode, paper again when it is off',()=>{
  const p=make();
  const bot={on:true,armed:true,address:'B'.repeat(44),funds:{usdc:12.5,sol:0.02},gate:{ok:true,reason:'ok'},kill:false,halted:false,daily:0,spent:0,pos:null,pending:null,closed:0,wins:0,losses:0,net:0,curve:[0],log:[],failed:0};
  p.draw(snap({bot,botBooks:'Books: - (no trades yet)'}));
  assert.equal(p.el('mode').textContent,'BOT MODE · REAL USDC');
  assert.match(p.el('foot').textContent,/BOT MODE/);
  assert.match(p.el('cash').textContent,/12\.5000 USDC/);
  p.draw(snap({bot:{...bot,on:false}}));
  assert.equal(p.el('mode').textContent,'PAPER MODE · SIMULATION');
});

test('5. the bot panel has its switch, kill switch and risk tick, all labelled REAL USDC',()=>{
  for(const id of ['botcard','botsw','botkill','botack'])assert.match(deskPage,new RegExp('id="'+id+'"'));
  assert.match(deskPage,/I read the risks and accept REAL USDC/);
});

test('6. the logo is in the header and nothing in the CSS is loaded from outside',()=>{
  assert.match(deskPage,/<img class="logo" src="\/logo" alt="Ghost Dip logo"/);
  assert.doesNotMatch(css,/url\(|@import/);
});
