import test from 'node:test';
import assert from 'node:assert/strict';
import {desk,report} from '../desk.mjs';
import {deskPage} from '../deskpage.mjs';
import {book} from '../strategy.mjs';

const mint='A'.repeat(44);
// A stand-in page element: enough of the browser for the page's own draw() to run for real.
const node=()=>new Proxy({style:{setProperty(){}},dataset:{},children:[]},{get(t,k){if(k in t)return t[k];
  if(['append','appendChild','replaceChildren','setAttribute','addEventListener','setProperty'].includes(k))return(...a)=>{t.children=a;};
  return undefined;},set(t,k,v){t[k]=v;return true;}});
const drawPage=s=>{
  const code=deskPage.slice(deskPage.indexOf('<script>')+8,deskPage.lastIndexOf('</script>'));
  const document={getElementById:()=>node(),createElement:()=>node(),createElementNS:()=>node(),createTextNode:()=>node()};
  const {draw}=new Function('document','fetch','location','setInterval',code+';return {draw};')(document,async()=>({ok:false}),{hash:''},()=>0);
  draw(s);
};

test('the desk draws saved AI answers written before the roles existed (no role field)',()=>{
  const b=book(55);
  b.log.push({time:Date.now(),mode:'paper',side:'buy',mint,qty:5,price:1,fee:0.1,reason:'entry'});
  b.pos={mint,cost:5,price:1,qty:5,time:Date.now()};
  // The old review step saved {at, mint, cost, pass, said} with no role.
  const old=[{at:Date.now(),mint,cost:0.0001,pass:true,said:'PASS'},{at:Date.now(),mint,cost:0.0001,pass:false,said:'SKIP'}];
  const s={...report(b,[{mint,cap:10000,price:1.1,at:Date.now(),buys:20,sells:5,change:5,volume:900}],null,null,[],[],null,old),
    running:true,message:'Scanning',at:Date.now(),ai:0.0002};
  assert.doesNotThrow(()=>drawPage(s),'an old answer must not crash the page');
});

test('the Ghost Dip logo is served by the worker and shown in the header',async t=>{
  const {server,url}=await desk(0,()=>({}),()=>{});t.after(()=>server.close());
  const page=await (await fetch(new URL('/',url).href)).text();
  assert.match(page,/src="\/logo" alt="Ghost Dip logo"/,'the header shows the logo');
  const res=await fetch(new URL('/logo',url).href);
  assert.equal(res.status,200);
  assert.equal(res.headers.get('content-type'),'image/jpeg');
  const bytes=new Uint8Array(await res.arrayBuffer());
  assert.ok(bytes.length>1000&&bytes[0]===0xFF&&bytes[1]===0xD8,'it is a real JPEG');
});
