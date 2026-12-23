// The real-money day limits at midnight UTC and when two questions are asked at once. Stand-ins only: no network, no real key, no order.
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {installClock} from '../engine.mjs';
import {b58enc} from '../auth.mjs';
import {loadBotKey} from '../botkey.mjs';
import {USDC} from '../usdc.mjs';
import {botBook,freshBot,BOT_LIMITS} from '../usdcbot.mjs';
import {botCycle} from '../botrun.mjs';
import {fresh,confirm} from '../usdcdesk.mjs';
import {booksBot} from '../books.mjs';
import {book,step} from '../strategy.mjs';
import {buildTx} from './txfixture.mjs';

const pair=generateKeyPairSync('ed25519'),pub=pair.publicKey.export({format:'der',type:'spki'}).subarray(-32);
const key=loadBotKey(b58enc(Buffer.concat([pair.privateKey.export({format:'der',type:'pkcs8'}).subarray(-32),pub])));
const COIN='A'.repeat(40)+'pump',NEXT='C'.repeat(40)+'pump',SIG='S'.repeat(80),MIDNIGHT=Date.UTC(2026,11,21),OLD='2026-12-20',NEW='2026-12-21';
const at=async(time,f)=>{const clock=installClock(time);try{return await f(clock);}finally{clock.restore();}};
const row=(price,mint=COIN)=>({mint,cap:10000,price,native:price/100,at:Date.now(),priceAt:Date.now(),buys:30,sells:5,change:20,volume:5000});
const bal=(owner,mint,ui)=>({owner,mint,uiTokenAmount:{uiAmount:ui,amount:String(Math.round(ui*1e6))}});
// The bot wallet has money. Its balance read is the slow part: the clock goes to `answered` while it is read. `sent` collects real sends.
const network=(clock,answered,sent)=>async(url,opt)=>{
  const reply=d=>({ok:true,json:async()=>d});
  if(String(url).includes('/order?')){const q=new URL(url).searchParams;return reply({inputMint:q.get('inputMint'),outputMint:q.get('outputMint'),taker:q.get('taker'),inAmount:q.get('amount'),
    outAmount:'250000000',slippageBps:100,transaction:buildTx(pub,{extra:[Buffer.alloc(32,7)]}).toString('base64'),requestId:'r',lastValidBlockHeight:'1000',router:'metis'});}
  if(String(url).includes('/execute')){sent.push(url);return reply({status:'Success'});}
  if(JSON.parse(opt.body).method==='getBalance'){clock.set(answered);return reply({result:{value:1e9}});}
  return reply({result:{value:[{account:{data:{parsed:{info:{tokenAmount:{uiAmount:50}}}}}}]}});
};
const cycle=async(b,clock,answered,sent)=>{const rows=[row(0.004)];b.seen={[COIN]:{price:0.0039,at:Date.now()-5000}};
  return botCycle({b,key,jupKey:'k',rows,approve:async()=>true,refresh:async()=>row(0.004),running:()=>true,save(){},api:network(clock,answered,sent)});};

test('N1. midnight while the bot reads its balance: yesterday\'s spending and yesterday\'s stop end with yesterday',()=>at(MIDNIGHT-1000,async clock=>{
  const b=botBook(),sent=[];b.spent=5;b.daily=-0.6;b.halted=true;
  const r=await cycle(b,clock,MIDNIGHT+500,sent);
  assert.equal(b.day,NEW);assert.equal(r.text,'Buy: rising momentum');assert.equal(sent.length,1);
  assert.deepEqual([b.spent,b.daily,b.halted],[1,0,false],'only the new buy counts');assert.deepEqual(booksBot(b,Date.now()).problems,[]);
}));
test('N2. one second earlier, on the same day, the same limits still stop every buy',()=>at(MIDNIGHT-5000,async clock=>{
  for(const over of [{spent:5},{spent:4.5},{daily:-BOT_LIMITS.dailyLoss},{halted:true},{kill:true}]){
    clock.set(MIDNIGHT-5000);const b=Object.assign(botBook(),over),sent=[],before=b.spent;
    await cycle(b,clock,MIDNIGHT-4000,sent);
    assert.equal(sent.length,0,JSON.stringify(over));assert.equal(b.day,OLD);assert.equal(b.spent,before);assert.equal(b.pending,null);
  }
}));
test('N3. the kill switch and an open position are not of one day: midnight changes neither',()=>at(MIDNIGHT-1000,async clock=>{
  const b=botBook(),sent=[];b.kill=true;b.spent=5;b.halted=true;
  assert.equal((await cycle(b,clock,MIDNIGHT+500,sent)).text,'Limit reached');assert.equal(b.kill,true);assert.equal(b.spent,0);assert.equal(sent.length,0);
  clock.set(MIDNIGHT-1000);
  const c=botBook();c.spent=1;c.pos={mint:COIN,qty:1000,raw:'1000000000',cost:4,price:0.004,time:Date.now()-1000};
  assert.equal((await cycle(c,clock,MIDNIGHT+500,sent)).text,'Holding');assert.equal(c.pos.mint,COIN);assert.equal(c.spent,0);
}));
test('N4. the SOL wallet\'s own stop is no day limit: midnight does not lift it',()=>at(MIDNIGHT-1000,async clock=>{
  const b=book(0);b.halted=true;b.seen={[COIN]:{price:0.0039,at:Date.now()-500}};clock.set(MIDNIGHT+500);
  assert.equal(await step(b,[row(0.004)],async()=>true,async()=>row(0.004),()=>true,async()=>assert.fail('an order'),true,{fresh:true}),'Limit reached');
  assert.equal(b.halted,true);assert.equal(b.day,NEW);
}));

const ME='B'.repeat(44),bought={blockTime:1,meta:{err:null,fee:5000,preTokenBalances:[bal(ME,USDC,5),bal(ME,COIN,0)],postTokenBalances:[bal(ME,USDC,4),bal(ME,COIN,1000)]},transaction:{message:{accountKeys:[ME]}}};
const failed={...bought,meta:{...bought.meta,postTokenBalances:bought.meta.preTokenBalances}};
const order=(mint=COIN,signature=SIG)=>({owner:ME,mint,usd:1,requestId:'r-'+mint[0],at:Date.now(),signature});
// Every question to the chain waits in `line` until the test answers it.
const chain=()=>{const line=[];return {line,api:()=>new Promise(ok=>line.push(tx=>ok({ok:true,json:async()=>({result:tx})})))};};
test('N5. two "confirm" at the same moment: one buy is counted once, and both hear that it is done',async()=>{
  const u=fresh(null),{line,api}=chain();u.open=order();
  const both=[confirm(u,api),confirm(u,api)];line[0](bought);line[1](bought);const [a,b]=await Promise.all(both);
  assert.equal(u.spent,1);assert.equal(u.log.length,1);assert.equal(u.open,null);
  assert.equal(a.state,'done');assert.deepEqual(b,a);
});
test('N6. a late answer about an old order never touches the next one',async()=>{
  for(const late of [bought,failed]){
    const u=fresh(null),{line,api}=chain();u.open=order();
    const first=confirm(u,api),second=confirm(u,api);line[0](late);await first;
    const now=u.spent,lines=u.log.length,next=u.open=order(NEXT,'T'.repeat(80));
    line[1](late);await second;
    assert.equal(u.open,next,'the next order is still open, so its buy will be counted');assert.equal(u.spent,now);assert.equal(u.log.length,lines);
    const last=confirm(u,api);line[2]({...bought,meta:{...bought.meta,postTokenBalances:[bal(ME,USDC,4),bal(ME,NEXT,1000)],preTokenBalances:[bal(ME,USDC,5),bal(ME,NEXT,0)]}});
    assert.equal((await last).state,'done');assert.equal(u.spent,now+1);
  }
});
test('N7. two different buys, one after the other, both count',async()=>{
  const u=fresh(null),{line,api}=chain();
  for(let i=0;i<2;i++){u.open=order(COIN,'ST'[i].repeat(80));const c=confirm(u,api);line[i](bought);assert.equal((await c).state,'done');}
  assert.equal(u.spent,2);assert.equal(u.log.length,2);
});
test('N8. a buy that landed counts, once, even when another order has taken its place while the chain was asked',async()=>{
  const u=fresh(null),{line,api}=chain();u.open=order();
  const looks=[confirm(u,api),confirm(u,api)],next=u.open=order(NEXT,null);
  line[0](bought);line[1](bought);const [a,b]=await Promise.all(looks);
  assert.equal(a.state,'done');assert.deepEqual(b,a);
  assert.equal(u.spent,1);assert.equal(u.log.length,1);assert.equal(u.open,next,'the other order is left alone');
});
