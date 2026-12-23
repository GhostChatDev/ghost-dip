import test from 'node:test';
import assert from 'node:assert/strict';
import {exitReason,RULES} from '../strategy.mjs';
import {report} from '../desk.mjs';
import {book} from '../strategy.mjs';
import {deskPage} from '../deskpage.mjs';

// One stop: 8% under entry is the only stop. The old 12% backstop must never decide an exit,
// even for a rule set that (like an old replay file) has no stopLossPct of its own.
const entry=1e-4;
const held=()=>({pos:{mint:'A'.repeat(44),time:Date.now(),qty:100000,cost:5,price:entry}});
const at=price=>({mint:'A'.repeat(44),price,cap:12000,at:Date.now()});

test('one stop: -9% sells even when the rule set has no stopLossPct (no 12% fallback)',()=>{
  const r={...RULES};delete r.stopLossPct;
  assert.equal(exitReason(held(),at(entry*0.91),false,r),'stop');
  assert.equal(exitReason(held(),at(entry*0.93),false,r),null);
});

test('one stop: the default rules stop at -8%, never at -12%',()=>{
  assert.equal(exitReason(held(),at(entry*0.91)),'stop');
  assert.equal(exitReason(held(),at(entry*0.87)),'stop');
});

// The FEED card shows the age of the last stream message, from the worker's own stamp.
test('report carries feedAgeSec from the feed status lastMsgAt',()=>{
  const f={up:true,blind:false,tradeAge:1000,portal:{up:true,why:''},rpc:{up:true,why:''},lastMsgAt:Date.now()-7000,mints:3};
  const r=report(book(55),[],f);
  assert.ok(r.feedAgeSec>=7&&r.feedAgeSec<=9,'age in seconds, from lastMsgAt');
  assert.equal(report(book(55),[],null).feedAgeSec,null,'no feed: no age, never a guess');
});

// A small stand-in page: enough DOM for the page's own draw() to run and be inspected.
function fakeDom(){
  const els={};
  const mk=()=>{const t={style:{setProperty(){}},dataset:{},children:[],hidden:false,
    append(...a){t.children.push(...a);},appendChild(x){t.children.push(x);},
    replaceChildren(...a){t.children=a;},setAttribute(k,v){t[k]=v;},addEventListener(){},
    classList:{toggle(){},add(){},remove(){}}};return t;};
  const document={getElementById:id=>els[id]??(els[id]=mk()),createElement:()=>mk(),createElementNS:()=>mk(),createTextNode:x=>({text:String(x)}),body:mk()};
  return {els,document};
}
export const runPage=(dom,fetchStub=async()=>({ok:false}),hash='')=>{
  const code=deskPage.slice(deskPage.indexOf('<script>')+8,deskPage.lastIndexOf('</script>'));
  return new Function('document','fetch','location','setInterval','navigator',code+';return {draw,loadGraph:typeof loadGraph!=="undefined"?loadGraph:null};')(dom.document,fetchStub,{hash},()=>0,{});
};
const texts=n=>[n.textContent,...(n.children??[]).flatMap(c=>c&&typeof c==='object'?texts(c):[])].filter(x=>typeof x==='string');

test('the FEED card prints the age of the last message',()=>{
  const dom=fakeDom(),api=runPage(dom);
  const f={up:true,blind:false,tradeAge:1000,portal:{up:true,why:''},rpc:{up:true,why:''},lastMsgAt:Date.now()-7000,mints:3};
  const b=book(55);
  const s={...report(b,[],f),running:true,message:'Scanning',at:Date.now(),ai:0};
  api.draw(s);
  const feedCard=(dom.els.svc.children??[]).find(c=>c.dataset?.k==='feed');
  assert.ok(feedCard,'the FEED card exists');
  assert.ok(texts(feedCard).some(x=>/last message [789] s ago/.test(x)),'the card shows the real age: '+JSON.stringify(texts(feedCard)));
});
