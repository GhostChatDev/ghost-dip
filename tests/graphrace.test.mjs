import test from 'node:test';
import assert from 'node:assert/strict';
import {deskPage} from '../deskpage.mjs';

// Tapping two range buttons quickly: the answer for the older tap can arrive last.
// It must not replace the line, or the error message, of the newest tap.
function fakeDom(){
  const els={};
  const mk=()=>{const t={style:{setProperty(){}},dataset:{},children:[],hidden:false,
    append(...a){t.children.push(...a);},appendChild(x){t.children.push(x);},
    replaceChildren(...a){t.children=a;},setAttribute(k,v){t[k]=v;},addEventListener(){},
    classList:{toggle(){},add(){},remove(){}}};return t;};
  const document={getElementById:id=>els[id]??(els[id]=mk()),createElement:()=>mk(),createElementNS:()=>mk(),createTextNode:x=>({text:String(x)}),body:mk()};
  return {els,document};
}
const settle=()=>new Promise(res=>setTimeout(res,10)); // let the page finish reading and drawing
const history=n=>({points:Array.from({length:n},(_,i)=>({t:i,total:50+i})),start:50,now:49+n,change:n-1,changePct:1,high:49+n,low:50,maxDrawdownPct:0,position:null,trades:[],stats:{}});

// Opens the page with every graph request held back until the test answers it.
function open(){
  const dom=fakeDom(),held={};
  const fetchStub=u=>String(u).startsWith('/portfolio')
    ?new Promise((res,rej)=>{held[String(u).split('range=')[1]]={answer:n=>res({ok:true,json:async()=>history(n)}),fail:()=>rej(Error('offline'))};})
    :Promise.resolve({ok:false});
  const code=deskPage.slice(deskPage.indexOf('<script>')+8,deskPage.lastIndexOf('</script>'));
  new Function('document','fetch','location','setInterval','navigator',code)(dom.document,fetchStub,{hash:''},()=>0,{});
  const tap=r=>dom.els.wgranges.children.find(b=>b.dataset.range===r).onclick();
  const drawn=()=>dom.els.wgline.points.split(' ').length;
  return {dom,held,tap,drawn};
}

test('a late answer for an older range does not replace the newest line',async()=>{
  const p=open();
  p.tap('all');p.tap('1h');
  p.held['1h'].answer(3);await settle();
  assert.equal(p.drawn(),3);
  p.held.all.answer(9);await settle();
  assert.equal(p.drawn(),3,'the 1h line stays on screen');
});

test('a late failure for an older range shows no error over the newest line',async()=>{
  const p=open();
  p.tap('all');p.tap('1h');
  p.held['1h'].answer(3);await settle();
  p.held.all.fail();await settle();
  assert.equal(String(p.dom.els.wgmsg.textContent??''),'');
});
