// The coin shown in Entry signals and Entry rules can be copied with one tap: the WHOLE address, never the short one.
import test from 'node:test';
import assert from 'node:assert/strict';
import {deskPage} from '../deskpage.mjs';
import {report} from '../desk.mjs';
import {book} from '../strategy.mjs';
const A='6ncU'+'B'.repeat(36)+'iHQs',B='9xyz'+'D'.repeat(36)+'pump',row=mint=>({mint,cap:11200,buys:31,sells:9,change:18,volume:2300,price:1e-5,priceAt:Date.now(),at:Date.now()});
const page=({clip,exec=()=>false})=>{
  const els=new Map(),node=tag=>({tag,style:{setProperty(){}},dataset:{},children:[],attrs:{},className:'',hidden:false,textContent:'',classList:{toggle(){}},append(...x){this.children.push(...x);},appendChild(x){this.children.push(x);},replaceChildren(...x){this.children=x;},setAttribute(k,v){this.attrs[k]=v;},animate(){},select(){},remove(){},closest(){return this.card??=node('section');}});
  const document={body:node(),execCommand:exec,getElementById:id=>{if(!els.has(id))els.set(id,node(id));return els.get(id);},createElement:node,createElementNS:(_,t)=>node(t),createTextNode:node};
  const {draw}=new Function('document','fetch','location','setInterval','navigator',deskPage.slice(deskPage.lastIndexOf('<script>')+8,deskPage.lastIndexOf('</script>'))+';return {draw};')(document,async()=>({ok:false}),{hash:''},()=>0,{clipboard:{writeText:clip}});
  return {el:id=>document.getElementById(id),raw:draw,draw:(...mints)=>draw({...report(book(55),mints.map(row)),running:true,message:'x',at:Date.now(),ai:0,bot:null,botWallet:null,botBooks:null,viewer:'owner'})};
};
test('C1. a tap on the coin copies its whole address and says so, also after the next refresh',async()=>{
  const got=[],p=page({clip:async t=>{got.push(t);}});p.draw(A);
  for(const id of ['sigcoin','scorecoin']){
    assert.equal(p.el(id).disabled,false);assert.match(p.el(id).attrs['aria-label'],new RegExp('Copy.*'+A));
    await p.el(id).onclick();assert.match(p.el(id).textContent,/^Copied/);p.draw(A);assert.match(p.el(id).textContent,/^Copied/);
  }
  assert.deepEqual(got,[A,A]);
  p.draw(B);assert.equal(p.el('sigcoin').textContent.includes('Copied'),false,'another coin does not say copied');await p.el('sigcoin').onclick();assert.equal(got.at(-1),B);
});
test('C2. when the browser blocks copying, the older way is tried, and if that fails the whole address is shown to hold and copy',async()=>{
  const no=async()=>{throw Error('blocked');};let old=0,p=page({clip:no,exec:()=>{old++;return true;}});
  p.draw(A);await p.el('sigcoin').onclick();assert.equal(old,1);assert.match(p.el('sigcoin').textContent,/^Copied/);
  p=page({clip:no});p.draw(A);await p.el('sigcoin').onclick();
  assert.doesNotMatch(p.el('sigcoin').textContent,/Copied/);const note=p.el('sigcoin').closest().children.at(-1);assert.match(note.textContent,/hold/i);assert.ok(note.textContent.includes(A));
});
test('C3. a visitor and an empty scan have nothing to copy',async()=>{
  const got=[],p=page({clip:async t=>{got.push(t);}});p.draw(A);p.raw({viewer:'public',wc:null});
  for(const id of ['sigcoin','scorecoin']){assert.equal(p.el(id).disabled,true);assert.equal(p.el(id).textContent,'-');assert.ok(!JSON.stringify(p.el(id).attrs).includes(A));await p.el(id).onclick?.();}
  p.draw();assert.equal(p.el('sigcoin').disabled,true);await p.el('sigcoin').onclick?.();assert.deepEqual(got,[]);
});
