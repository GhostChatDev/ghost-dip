import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {b58enc} from '../auth.mjs';
import {loadBotKey} from '../botkey.mjs';
import {botBook,swap} from '../usdcbot.mjs';
import {buildTx} from './txfixture.mjs';
import {deskPage} from '../deskpage.mjs';
import {report} from '../desk.mjs';
import {book} from '../strategy.mjs';

// Hostile case 2: Jupiter answers with router 'iris' and a transaction that names only the JUP6 program.
// Expected: a clear, deliberate result. The bot refuses it before signing (only Metis is used) and the owner sees the reason
// on the bot panel, so the bot never silently stops trading. Made-up keys and a stand-in network only; no real money.
const mint='A'.repeat(40)+'pump';
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const pub=publicKey.export({format:'der',type:'spki'}).subarray(-32);
const key=loadBotKey(b58enc(Buffer.concat([privateKey.export({format:'der',type:'pkcs8'}).subarray(-32),pub])));
const jupOnly=buildTx(pub).toString('base64');
const order={inputMint:'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',outputMint:mint,taker:key.address,inAmount:'1000000',outAmount:'2500000000',slippageBps:100,transaction:jupOnly,requestId:'req-1',lastValidBlockHeight:'1000',router:'iris'};
const net=()=>{
  const calls={order:0,execute:0};
  const api=async url=>{
    if(url.includes('/order?')){calls.order++;return {ok:true,json:async()=>order};}
    if(url.includes('/execute')){calls.execute++;return {ok:true,json:async()=>({status:'Success'})};}
    return {ok:true,json:async()=>({result:null})};
  };
  return {calls,api};
};
// The page's own draw() runs for real against stand-in elements; the message box text is read back.
const panelText=status=>{
  const els=new Map();
  const node=()=>({style:{setProperty(){}},dataset:{},children:[],className:'',hidden:false,textContent:'',disabled:false,
    classList:{toggle(){}},append(){},appendChild(){},replaceChildren(){},setAttribute(){},addEventListener(){}});
  const document={getElementById:id=>{if(!els.has(id))els.set(id,node());return els.get(id);},createElement:()=>node(),createElementNS:()=>node(),createTextNode:()=>node()};
  const code=deskPage.slice(deskPage.indexOf('<script>')+8,deskPage.lastIndexOf('</script>'));
  const {draw}=new Function('document','fetch','location','setInterval',code+';return {draw};')(document,async()=>({ok:false}),{hash:''},()=>0);
  draw(status);
  return els.get('botmsg').textContent;
};
const status=message=>({...report(book(55),[]),running:true,message,at:Date.now(),ai:0,viewer:'owner',botWallet:[5],botBooks:'Books: -',
  bot:{on:true,armed:true,address:'B'.repeat(44),funds:{usdc:5,sol:0.02},gate:{ok:true,reason:'ok'},kill:false,halted:false,daily:0,spent:0,pos:null,pending:null,closed:0,wins:0,losses:0,net:0,curve:[0],log:[],failed:0}});

test('hostile-2: an iris order is refused before signing, with a reason, and nothing is saved or sent',async()=>{
  const n=net(),b=botBook();
  const r=await swap(b,{side:'buy',mint,usd:1,reason:'rising momentum',q:{price:0.0004}},{key,jupKey:'k',api:n.api,save:()=>{}});
  assert.equal(r.ok,false);
  assert.match(r.why,/not Metis/);
  assert.equal(b.pending,null);assert.equal(b.spent,0);
  assert.equal(n.calls.execute,0,'nothing was sent to Jupiter execute');
});
test('hostile-2: the owner sees the refusal reason on the bot panel',()=>{
  assert.match(panelText(status('Watching · refused: the order is not Metis: not signed')),/not Metis/);
});
