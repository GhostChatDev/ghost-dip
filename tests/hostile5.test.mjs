import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {b58enc} from '../auth.mjs';
import {loadBotKey} from '../botkey.mjs';
import {botBook} from '../usdcbot.mjs';
import {botCycle} from '../botrun.mjs';
import {deskPage} from '../deskpage.mjs';
import {report} from '../desk.mjs';
import {book} from '../strategy.mjs';

// Hostile case 5: the bot is on, its wallet is empty (0 USDC, 0 SOL) and the owner presses Start. No buy may be sent, the
// panel must say the balance is too low to buy, and the balance must not animate.
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const pub=publicKey.export({format:'der',type:'spki'}).subarray(-32);
const key=loadBotKey(b58enc(Buffer.concat([privateKey.export({format:'der',type:'pkcs8'}).subarray(-32),pub])));
const mint='A'.repeat(44);
const row={mint,cap:10000,price:0.0004,at:Date.now(),buys:30,sells:5,change:20,volume:3000};

test('hostile-5: an empty bot wallet sends no buy',async()=>{
  const b=botBook(),calls=[];
  const api=async(url,opt={})=>{
    calls.push(url);
    const method=opt.body?JSON.parse(opt.body).method:'';
    if(method==='getBalance')return {ok:true,json:async()=>({result:{value:0}})};
    if(method==='getTokenAccountsByOwner')return {ok:true,json:async()=>({result:{value:[]}})};
    throw Error('unexpected call');
  };
  const r=await botCycle({b,key,jupKey:'k',rows:[row],approve:async()=>true,refresh:async()=>row,running:()=>true,save:()=>{},api});
  assert.deepEqual(r.funds,{sol:0,usdc:0});
  assert.match(r.text,/Buys blocked/);
  assert.equal(b.pending,null);
  assert.ok(!calls.some(u=>String(u).includes('/order?')||String(u).includes('/execute')),'Jupiter was never asked');
  assert.equal(b.spent,0);
});

test('hostile-5: the panel says the balance is too low and the balance does not animate',()=>{
  const els=new Map();
  const node=()=>({style:{setProperty(){}},dataset:{},children:[],className:'',hidden:false,anims:[],
    classList:{set:new Set(),toggle(c,force){const had=this.set.has(c),add=force===undefined?!had:!!force;if(add)this.set.add(c);else this.set.delete(c);return add;}},
    append(...a){this.children=a;},appendChild(){},replaceChildren(...a){this.children=a;},setAttribute(k,v){this[k]=v;},addEventListener(){},animate(...a){this.anims.push(a);}});
  const document={body:node(),getElementById:id=>{if(!els.has(id))els.set(id,node());return els.get(id);},createElement:()=>node(),createElementNS:()=>node(),createTextNode:()=>node()};
  const code=deskPage.slice(deskPage.indexOf('<script>')+8,deskPage.lastIndexOf('</script>'));
  const {draw}=new Function('document','fetch','location','setInterval',code+';return {draw};')(document,async()=>({ok:false}),{hash:''},()=>0);
  const bot={on:true,armed:true,address:'B'.repeat(44),funds:{usdc:0,sol:0},gate:{ok:true,reason:'ok'},kill:false,halted:false,daily:0,spent:0,pos:null,pending:null,closed:0,wins:0,losses:0,net:0,curve:[0],log:[],failed:0};
  const s={...report(book(55),[]),running:true,message:'Scanning',at:Date.now(),ai:0,viewer:'owner',bot,botWallet:[0],botBooks:'Books: -'};
  draw(s);draw({...s,bot:{...bot,funds:{usdc:0,sol:0}}});
  assert.match(document.getElementById('botfunds').textContent,/too low to buy/);
  assert.equal(document.getElementById('cash').textContent,'0.0000 USDC');
  assert.equal(document.getElementById('cash').anims.length,0,'an empty wallet that did not change does not move');
});
