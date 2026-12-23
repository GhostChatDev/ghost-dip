import test from 'node:test';
import assert from 'node:assert/strict';
import {deskPage} from '../deskpage.mjs';
import {report} from '../desk.mjs';
import {book} from '../strategy.mjs';

// When the graph loads before the first status (both fetches start together on page open),
// the owner in bot mode must still see the bot wallet's line as soon as the status arrives,
// not the paper line for up to 30 seconds.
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
const paper={range:'1d',points:[{t:1,total:55},{t:2,total:56},{t:3,total:57}],start:55,now:57,change:2,changePct:3.6,high:57,low:55,maxDrawdownPct:0,position:null,trades:[],stats:{}};
const botLine={...paper,points:[{t:1,total:5},{t:2,total:4.5},{t:3,total:4.8}],start:5,now:4.8,change:-0.2,changePct:-4,high:5,low:4.5};
const botSnap=()=>({...report(book(55),[]),running:true,message:'Bot',at:Date.now(),ai:0,
  bot:{on:true,armed:true,address:'B'.repeat(44),funds:{usdc:4.8,sol:0.02},pos:null,pending:null,kill:false,halted:false,daily:0,spent:0,closed:0,wins:0,losses:0,net:0,curve:[0],log:[],failed:0,gate:null}});

test('graph loaded before the first status: the bot line is drawn as soon as the status arrives',async()=>{
  const dom=fakeDom();
  const api=runPage(dom,async u=>String(u).startsWith('/portfolio')?{ok:true,json:async()=>({...paper,bot:botLine})}:{ok:false});
  await api.loadGraph(); // status has not answered yet: last is null
  assert.equal(dom.els.wgline.points.split(' ').length,3);
  api.draw(botSnap()); // the first status arrives: bot is on
  const pts=dom.els.wgline.points.split(' ').map(p=>p.split(',').map(Number));
  // The bot line goes DOWN (5 -> 4.5): its middle point must sit lower on the chart (bigger y) than the first.
  assert.ok(pts[1][1]>pts[0][1],'the drawn line is the bot wallet history, not the rising paper line: '+dom.els.wgline.points);
  assert.equal(dom.els.wgline.stroke,'#FF3B6B','a falling bot line is red');
});
