import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {desk} from '../desk.mjs';
import {createAuth,b58enc} from '../auth.mjs';

// The bot trades real USDC from its own server wallet. What /status says about it (wallet address, balance, open position,
// trade log with chain signatures, balance history) is for the owner's wallet session only. A visitor on the hosted desk and
// the shared admin link get nothing about the bot; the paper numbers need the admin link (the private link).
const ADMIN='test-admin-key-0123456789abcdef'; // made-up test key
const pair=()=>{
  const {publicKey,privateKey}=generateKeyPairSync('ed25519');
  return {address:b58enc(publicKey.export({format:'der',type:'spki'}).subarray(-32)),sig:t=>b58enc(sign(null,Buffer.from(t),privateKey))};
};
const SECRET={bot:{on:true,armed:true,address:'B'.repeat(44),funds:{usdc:12.5,sol:0.02},pos:{mint:'A'.repeat(44),qty:1,cost:1},log:[{side:'buy',signature:'S'.repeat(80),usdc:1}]},
  botWallet:[10,12.5],botBooks:'Books: BUY 1.0000 USDC'};

test('hosted: a visitor and the admin link alone get no bot wallet, balance, trades or balance history',async t=>{
  const me=pair(),auth=createAuth({owner:me.address});
  const d=await desk(0,()=>({cash:55,...SECRET}),()=>{},{hosted:true,adminKey:ADMIN,auth});
  t.after(()=>d.server.close());
  const base='http://127.0.0.1:'+d.server.address().port;
  const post=(tok)=>fetch(base+'/status',{method:'POST',headers:{authorization:'Bearer '+tok}});
  for(const tok of ['','wrong-key-wrong-key-wrong-key-00',ADMIN]){
    const r=await post(tok);
    assert.equal(r.status,200);
    const text=await r.text(),s=JSON.parse(text);
    assert.equal(s.cash,tok===ADMIN?55:undefined,'paper numbers only with the private link');
    assert.equal(s.bot,null);assert.equal(s.botWallet,null);assert.equal(s.botBooks,null);
    for(const word of ['B'.repeat(44),'12.5','S'.repeat(80),'Books:'])assert.ok(!text.includes(word),'leaked: '+word.slice(0,12));
  }
  // the owner, signed in with the owner wallet, gets the bot's details
  const c=auth.challenge(),token=auth.login({address:me.address,nonce:c.nonce,signature:me.sig(c.message)});
  const s=await (await post(token)).json();
  assert.equal(s.bot.address,'B'.repeat(44));assert.equal(s.bot.funds.usdc,12.5);assert.equal(s.bot.log[0].signature,'S'.repeat(80));
  assert.deepEqual(s.botWallet,[10,12.5]);assert.equal(s.botBooks,'Books: BUY 1.0000 USDC');
});
