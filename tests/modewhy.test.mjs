// The Paper button in the Account card is grey while the bot runs. The card says in words why real trading is not on, so no button is silent.
import test from 'node:test';
import assert from 'node:assert/strict';
import {deskPage} from '../deskpage.mjs';
import {report} from '../desk.mjs';
import {book,liveGate} from '../strategy.mjs';
const page=()=>{
  const els=new Map(),node=()=>({style:{setProperty(){}},dataset:{},children:[],className:'',hidden:false,textContent:'',classList:{toggle(){}},append(){},appendChild(){},replaceChildren(){},setAttribute(){},animate(){}});
  const document={body:node(),getElementById:id=>{if(!els.has(id))els.set(id,node());return els.get(id);},createElement:node,createElementNS:node,createTextNode:node};
  const code=deskPage.slice(deskPage.lastIndexOf('<script>')+8,deskPage.lastIndexOf('</script>'));
  const {draw}=new Function('document','fetch','location','setInterval',code+';return {draw};')(document,async()=>({ok:false}),{hash:''},()=>0);
  return {el:id=>document.getElementById(id),draw:x=>draw({...report(book(55),[]),running:true,message:'x',at:Date.now(),ai:0,bot:null,botWallet:null,botBooks:null,viewer:'owner',liveGate:liveGate(book(55)),...x})};
};
const OPEN={ok:true,closes:210,net:3,reason:'ok'};
test('M1. with the gate closed the card says what is missing and how far it is, running or not',()=>{
  const p=page(),why=()=>p.el('modewhy');
  for(const running of [true,false]){p.draw({running});assert.equal(why().hidden,false);assert.match(why().textContent,/locked.*200 finished paper trades.*so far: 0/i);}
  p.draw({liveGate:{ok:false,closes:230,net:-4.2,reason:'x'}});assert.match(why().textContent,/locked.*profit.*-\$4\.20/i);
});
test('M2. with the gate open it says to stop first while the bot runs, and is quiet otherwise',()=>{
  const p=page(),why=()=>p.el('modewhy');
  p.draw({liveGate:OPEN});assert.match(why().textContent,/stop the bot first/i);assert.equal(p.el('real').disabled,true);
  p.draw({liveGate:OPEN,running:false});assert.equal(why().hidden,true);assert.equal(p.el('real').disabled,false);
});
test('M3. a visitor and a page whose login ended see none of it; in real mode it is gone',()=>{
  const p=page();p.draw({});p.draw({viewer:'public',wc:null});assert.equal(p.el('modewhy').hidden,true);assert.equal(p.el('modewhy').textContent,'');
  p.draw({});p.draw({mode:'live',liveGate:OPEN,cash:0,portfolio:null});assert.equal(p.el('modewhy').hidden,true);
});
