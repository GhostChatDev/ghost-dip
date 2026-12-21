import test from 'node:test';
import assert from 'node:assert/strict';
import {deskPage} from '../deskpage.mjs';
import {report} from '../desk.mjs';
import {book} from '../strategy.mjs';

// The desk is wallet-first: the bot wallet's balance and its receipts on chain are what shows. The live feed and the paper
// panels stay out of sight until "Show paper desk details" is pressed. Only the balance number moves, when the wallet goes up or down.
const make=()=>{
  const els=new Map();
  const node=()=>({style:{setProperty(){}},dataset:{},children:[],className:'',hidden:false,anims:[],
    classList:{set:new Set(),toggle(c,force){const had=this.set.has(c),add=force===undefined?!had:!!force;if(add)this.set.add(c);else this.set.delete(c);return add;}},append(...a){this.children=a;},appendChild(){},replaceChildren(...a){this.children=a;},setAttribute(k,v){this[k]=v;},addEventListener(){},animate(...a){this.anims.push(a);}});
  const document={body:node(),getElementById:id=>{if(!els.has(id))els.set(id,node());return els.get(id);},createElement:()=>node(),createElementNS:()=>node(),createTextNode:()=>node()};
  const code=deskPage.slice(deskPage.indexOf('<script>')+8,deskPage.lastIndexOf('</script>'));
  const {draw}=new Function('document','fetch','location','setInterval',code+';return {draw};')(document,async()=>({ok:false}),{hash:''},()=>0);
  return {draw,body:document.body,el:id=>document.getElementById(id)};
};
const snap=(extra={})=>({...report(book(55),[]),running:true,message:'Scanning',at:Date.now(),ai:0,viewer:'owner',...extra});
const bot=(usdc)=>({on:true,armed:true,address:'B'.repeat(44),funds:{usdc,sol:0.02},gate:{ok:true,reason:'ok'},kill:false,halted:false,daily:0,spent:0,pos:null,pending:null,closed:0,wins:0,losses:0,net:0,curve:[0],
  log:[{time:Date.now(),side:'buy',mint:'A'.repeat(44),usdc:1,qty:5,price:0.2,fee:0.000005,pnl:null,reason:'rising momentum',signature:'S'.repeat(80)}],failed:0});
const css=deskPage.slice(deskPage.indexOf('<style>'),deskPage.indexOf('</style>'));
const pressed=p=>p.el('details').onclick();

test('1. the live feed is not shown, and the paper panels stay hidden until the details button is pressed',()=>{
  assert.match(css,/#feedflow,#feedscan,\.svc\[data-k=feed\]\{display:none\}/);
  assert.match(css,/body\.details #psig,body\.details #pscore/);
  const p=make();p.draw(snap({bot:bot(10),botWallet:[10]}));
  pressed(p);
  assert.equal(p.body.classList.set.has('details'),true,'the button turns the paper panels on');
  assert.match(p.el('details').textContent,/Hide paper desk details/);
  assert.match(deskPage,/id="details" aria-pressed="false">Show paper desk details/);
});
test('2. the receipts are a scrollable card box, newest first, each with its link to the chain',()=>{
  const p=make();p.draw(snap({bot:bot(10),botWallet:[10],botBooks:'Books: -'}));
  assert.equal(p.el('botcard').hidden,false);
  assert.match(deskPage,/class="scroll" id="botlog" tabindex="0" role="log"/);
  assert.match(deskPage,/Receipts on chain · newest first · scroll/);
  const rows=p.el('botlog').children;
  assert.equal(rows.length,1,'one row for one trade');
  assert.match(String(rows[0].children.at(-1).href),/^https:\/\/solscan\.io\/tx\/S{80}$/);
});
test('3. the balance moves only when the wallet goes up or down: green from below, red from above',()=>{
  const p=make();
  p.draw(snap({bot:bot(10),botWallet:[10]}));
  assert.equal(p.el('cash').textContent,'10.0000 USDC');
  assert.equal(p.el('cash').anims.length,0,'the first read does not move');
  p.draw(snap({bot:bot(12.5),botWallet:[10,12.5]}));
  assert.equal(p.el('cash').textContent,'12.5000 USDC');
  assert.equal(p.el('cash').style.color,'#2DE0A5');
  assert.equal(p.el('cash').anims.length,1);
  assert.match(p.el('cash').anims[0][0][0].transform,/translateY\(10px\)/,'up: slides in from below');
  assert.match(p.el('started').textContent,/up 2\.5000 USDC/);
  p.draw(snap({bot:bot(12),botWallet:[10,12.5,12]}));
  assert.equal(p.el('cash').style.color,'#FF3B6B');
  assert.match(p.el('cash').anims[1][0][0].transform,/translateY\(-10px\)/,'down: slides in from above');
  assert.match(p.el('started').textContent,/down 0\.5000 USDC/);
  const before=p.el('cash').anims.length;
  p.draw(snap({bot:bot(12),botWallet:[10,12.5,12]}));
  assert.equal(p.el('cash').anims.length,before,'the same balance does not move');
  assert.equal(p.el('cash').style.color,'');
});
test('4. a visitor (no bot data from the server) sees no bot card and no wallet motion',()=>{
  const p=make();p.draw(snap({viewer:'public',bot:null,botWallet:null,botBooks:null}));
  assert.equal(p.el('botcard').hidden,true);
  assert.equal(p.el('cash').anims.length,0);
  assert.equal(p.el('mode').textContent,'PAPER MODE · SIMULATION');
});
