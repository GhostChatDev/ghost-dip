import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {desk} from '../desk.mjs';
import {createAuth,b58enc} from '../auth.mjs';

// Hostile case 1: a hosted desk with the bot holding an OPEN POSITION. No key, a wrong key and the shared admin key must get
// bot, botWallet and botBooks = null, and the bot wallet address, the USDC balance and the trade signatures must not appear.
const ADMIN='test-admin-key-0123456789abcdef';
const {publicKey,privateKey}=generateKeyPairSync('ed25519');
const address=b58enc(publicKey.export({format:'der',type:'spki'}).subarray(-32));
const botAddress='B'.repeat(44),signature='S'.repeat(80);
const snapshot=()=>({cash:55,bot:{on:true,armed:true,address:botAddress,funds:{usdc:12.3456,sol:0.02},
  pos:{mint:'A'.repeat(44),qty:5,cost:1,price:0.2,time:Date.now()},pending:null,kill:false,halted:false,daily:0,spent:1,closed:0,wins:0,losses:0,net:0,curve:[0],
  log:[{time:Date.now(),side:'buy',mint:'A'.repeat(44),qty:5,usdc:1,price:0.2,fee:0.000005,pnl:null,reason:'rising',signature}]},
  botWallet:[10,12.3456],botBooks:'Books: BUY 1.0000 USDC'});

test('hostile-1: /status never shows the bot to a visitor, a wrong key or the admin key alone, with a position open',async t=>{
  const auth=createAuth({owner:address});
  const d=await desk(0,snapshot,()=>{},{hosted:true,adminKey:ADMIN,auth});
  t.after(()=>d.server.close());
  const base='http://127.0.0.1:'+d.server.address().port;
  for(const tok of ['','wrong-key-wrong-key-wrong-key-00',ADMIN]){
    const r=await fetch(base+'/status',{method:'POST',headers:{authorization:'Bearer '+tok}});
    assert.equal(r.status,200);
    const text=await r.text(),s=JSON.parse(text);
    assert.equal(s.bot,null,'bot');assert.equal(s.botWallet,null,'botWallet');assert.equal(s.botBooks,null,'botBooks');
    for(const secret of [botAddress,'12.3456',signature,'A'.repeat(44)])assert.ok(!text.includes(secret),'reply holds '+secret.slice(0,10));
  }
});
