import test from 'node:test';
import assert from 'node:assert/strict';
import {deskPage} from '../deskpage.mjs';
import {report} from '../desk.mjs';
import {book} from '../strategy.mjs';

// The owner may open the hosted desk signed out and sign in with the wallet without reloading. Every visitor-only line
// (status line, run button label, AI line) must go back to the owner's wording on the next status, not stay on the visitor one.
const make=()=>{
  const els=new Map();
  const node=()=>({style:{setProperty(){}},dataset:{},children:[],className:'',hidden:false,anims:[],
    classList:{set:new Set(),toggle(c,force){const had=this.set.has(c),add=force===undefined?!had:!!force;if(add)this.set.add(c);else this.set.delete(c);return add;}},append(...a){this.children=a;},appendChild(){},replaceChildren(...a){this.children=a;},setAttribute(k,v){this[k]=v;},addEventListener(){},animate(...a){this.anims.push(a);}});
  const document={body:node(),getElementById:id=>{if(!els.has(id))els.set(id,node());return els.get(id);},createElement:()=>node(),createElementNS:()=>node(),createTextNode:()=>node()};
  const code=deskPage.slice(deskPage.indexOf('<script>')+8,deskPage.lastIndexOf('</script>'));
  const {draw}=new Function('document','fetch','location','setInterval',code+';return {draw};')(document,async()=>({ok:false}),{hash:''},()=>0);
  return {draw,el:id=>document.getElementById(id)};
};
// What the worker really sends: report() carries agent and model (desk.mjs), and the server adds viewer.
const snap=(viewer,extra={})=>({...report(book(55),[]),running:true,message:'Scanning',at:Date.now(),ai:0,viewer,...extra});

test('signing in without a reload restores the owner wording on every visitor-only line',()=>{
  const p=make();
  p.draw(snap('public',{bot:null,botWallet:null,botBooks:null}));
  assert.match(p.el('modeline').textContent,/watch only/);
  assert.match(p.el('agent').textContent,/no AI model is called from this page/);
  assert.match(p.el('run')['aria-label'],/owner key/);

  p.draw(snap('owner',{bot:null,botWallet:null,botBooks:null}));
  assert.doesNotMatch(p.el('modeline').textContent,/watch only/, 'the status line no longer says watch only');
  assert.doesNotMatch(p.el('agent').textContent,/no AI model is called from this page/, 'the AI line no longer says AI is off');
  assert.match(p.el('agent').textContent,/live gate/, 'the AI line shows the gate again');
  assert.equal(p.el('run')['aria-label'],'Stop the paper loop', 'the run button label is the owner one');
  assert.equal(p.el('run').disabled,false);
  assert.equal(p.el('real').hidden,false);
});
