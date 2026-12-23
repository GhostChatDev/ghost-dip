import test from 'node:test';
import assert from 'node:assert/strict';
import {deskPage} from '../deskpage.mjs';

// The wallet graph: draws GET /portfolio history in the default wallet view, with range buttons,
// an empty state, and an error that never blanks the last good line. Run with a stand-in page DOM.
function fakeDom(){
  const els={};
  const mk=()=>{const t={style:{setProperty(){}},dataset:{},children:[],hidden:false,
    append(...a){t.children.push(...a);},appendChild(x){t.children.push(x);},
    replaceChildren(...a){t.children=a;},setAttribute(k,v){t[k]=v;},addEventListener(){},
    classList:{toggle(){},add(){},remove(){}}};return t;};
  const document={getElementById:id=>els[id]??(els[id]=mk()),createElement:()=>mk(),createElementNS:()=>mk(),createTextNode:x=>({text:String(x)}),body:mk()};
  return {els,document};
}
const runPage=(dom,fetchStub)=>{
  const code=deskPage.slice(deskPage.indexOf('<script>')+8,deskPage.lastIndexOf('</script>'));
  return new Function('document','fetch','location','setInterval','navigator',code+';return {loadGraph,draw};')(dom.document,fetchStub,{hash:''},()=>0,{});
};
const payload=n=>({range:'1d',points:Array.from({length:n},(_,i)=>({t:1000+i*60000,total:55+i})),
  start:55,now:55+n-1,change:n-1,changePct:(n-1)/55*100,high:55+n-1,low:55,maxDrawdownPct:0,position:null,trades:[],stats:{}});

test('the wallet view has a portfolio graph card, visible by default, with five range buttons',()=>{
  assert.match(deskPage,/id="walletgraph"/,'the graph card exists');
  const i=deskPage.indexOf('id="walletgraph"');
  assert.ok(!/id="walletgraph"[^>]*hidden/.test(deskPage),'not hidden by default');
  assert.ok(deskPage.includes("['1h','1d','1w','1m','all']"),'the five ranges');
  assert.ok(i>0&&i<deskPage.indexOf('id="feedflow"'),'it sits in the wallet view, before the hidden panels');
});

test('loadGraph draws the served points and the change line',async()=>{
  const dom=fakeDom(),urls=[];
  const api=runPage(dom,async u=>{urls.push(u);return {ok:true,json:async()=>payload(10)};});
  await api.loadGraph();
  assert.ok(urls.some(u=>/^\/portfolio\?range=/.test(u)),'it reads the real endpoint');
  const pts=dom.els.wgline.points;
  assert.ok(typeof pts==='string'&&pts.split(' ').length===10,'one drawn point per served point: '+pts);
  assert.match(String(dom.els.wgstats.textContent),/high/,'the stats line shows the served numbers');
  assert.equal(dom.els.wgempty.hidden,true,'with points there is no empty state');
});

test('a range button refetches with its range and marks itself pressed',async()=>{
  const dom=fakeDom(),urls=[];
  const api=runPage(dom,async u=>{urls.push(u);return {ok:true,json:async()=>payload(3)};});
  await api.loadGraph();
  const btns=dom.els.wgranges.children;
  assert.equal(btns.length,5,'five buttons');
  const week=btns.find(b=>b.dataset.range==='1w');
  await week.onclick();
  assert.match(urls.at(-1),/range=1w/,'the click fetches that range');
  assert.equal(week['aria-pressed'],'true');
  assert.equal(btns.find(b=>b.dataset.range==='1d')['aria-pressed'],'false');
});

test('no history: the empty state says what will be here',async()=>{
  const dom=fakeDom();
  const api=runPage(dom,async()=>({ok:true,json:async()=>({...payload(0),points:[],start:null,now:null,change:null,changePct:null,high:null,low:null,maxDrawdownPct:null})}));
  await api.loadGraph();
  assert.equal(dom.els.wgempty.hidden,false);
  assert.match(deskPage,/id="wgempty"[^>]*>No history yet\. A point is saved every minute/,'the empty state says what will be here');
});

test('a failed fetch keeps the last good line and says it will try again',async()=>{
  const dom=fakeDom();let fail=false;
  const api=runPage(dom,async()=>fail?{ok:false}:{ok:true,json:async()=>payload(6)});
  await api.loadGraph();
  const before=dom.els.wgline.points;
  fail=true;await api.loadGraph();
  assert.equal(dom.els.wgline.points,before,'the line is not blanked');
  assert.match(String(dom.els.wgmsg.textContent),/try again/i);
});
