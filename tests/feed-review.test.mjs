import test from 'node:test';
import assert from 'node:assert/strict';
import {createFeed,mergeRows,FEED} from '../feed.mjs';
import {tradeFromSignature,drain,limiter} from '../net.mjs';

// Fake data only. No network.
const mint='A'.repeat(40)+'pump',w='W'.repeat(44),curve='D'.repeat(44);
const sig=n=>String(n).padStart(88,'S');
const row=(m,price,extra={})=>({mint:m,price,cap:price*1e9,at:Date.now(),...extra});
const tx=(n,m=mint)=>({blockTime:Math.floor(Date.now()/1000),transaction:{signatures:[sig(n)],message:{accountKeys:[w,curve]}},
  meta:{err:null,fee:5000,preBalances:[2e9],postBalances:[1.5e9-5000],preTokenBalances:[],postTokenBalances:[{mint:m,owner:w,uiTokenAmount:{uiAmount:1e6}}]}});

test('R1. a stale feed price does not hide the DEX Screener price of the same coin',()=>{
  const now=Date.now();
  const stale=row(mint,1e-5,{priceAt:now-120000,source:'feed'}),dex=row(mint,5e-6,{source:'dex'});
  assert.equal(mergeRows([stale],[dex],now)[0].source,'dex','minutes-old feed quote loses to the backup');
  const fresh=row(mint,1e-5,{priceAt:now-1000,source:'feed'});
  assert.equal(mergeRows([fresh],[dex],now)[0].source,'feed');
  assert.equal(mergeRows([stale],[],now)[0].source,'feed','no backup: keep what we have');
  assert.equal(mergeRows([],[dex],now).length,1);
});

test('R2. over the lookup budget a notice is not lost: it waits in the queue and is stored later',async()=>{
  const f=createFeed();f.setSolUsd(150);
  let allow=false,calls=0;
  const ctx={feed:f,fetchFn:async()=>{calls++;return {ok:true,json:async()=>({result:tx(1)})};},take:()=>allow};
  assert.equal(await tradeFromSignature(ctx,mint,sig(1)),'limited');
  assert.equal(f.trades(mint).length,0);assert.equal(calls,0);
  const queue=[{mint,sig:sig(1),at:Date.now(),tries:0}];
  await drain(ctx,queue);assert.equal(queue.length,1,'still queued while limited');
  allow=true;await drain(ctx,queue);
  assert.equal(f.trades(mint).length,1);assert.equal(queue.length,0);
});

test('R2b. a failed lookup (429 or timeout) is tried again, then given up after 3 tries',async()=>{
  const f=createFeed();f.setSolUsd(150);
  let fail=true,calls=0;
  const ctx={feed:f,fetchFn:async()=>{calls++;if(fail)return {ok:false};return {ok:true,json:async()=>({result:tx(2)})};}};
  const queue=[{mint,sig:sig(2),at:Date.now(),tries:0}];
  await drain(ctx,queue);assert.equal(queue.length,1,'kept for a retry');
  fail=false;await drain(ctx,queue);
  assert.equal(f.trades(mint).length,1);assert.equal(queue.length,0);
  const dead=[{mint,sig:sig(3),at:Date.now(),tries:0}];fail=true;
  for(let i=0;i<5;i++)await drain(ctx,dead);
  assert.equal(dead.length,0,'given up');
});

test('R2c. the held coin is looked up first when the budget is short',async()=>{
  const f=createFeed();f.setSolUsd(150);
  const other='B'.repeat(40)+'pump',order=[];let budget=1;
  const ctx={feed:f,take:()=>budget-->0,fetchFn:async(u,o)=>{const s=JSON.parse(o.body).params[0];order.push(s);return {ok:true,json:async()=>({result:tx(Number(s.replace(/S/g,'')||0),s===sig(10)?mint:other)})};}};
  const queue=[{mint:other,sig:sig(11),at:1,tries:0},{mint,sig:sig(10),at:2,tries:0}];
  await drain(ctx,queue,mint,()=>2);
  assert.deepEqual(order,[sig(10)],'the one lookup went to the held coin');
});

test('R2d. the limiter itself allows n per window and then refuses',()=>{
  let t=0;const take=limiter(3,1000,()=>t);
  assert.deepEqual([take(),take(),take(),take()],[true,true,true,false]);
  t=1500;assert.equal(take(),true);
});

test('R3. new launches never push out a coin that is being traded',()=>{
  const f=createFeed({max:{...FEED,maxSubs:8,maxMints:100}});
  const active=[];
  for(let i=0;i<6;i++){const m=String.fromCharCode(97+i).repeat(44);active.push(m);
    f.addToken({mint:m,curve,creator:w});
    f.ingest({sig:sig(100+i),mint:m,wallet:w,side:'buy',sol:0.5,tokens:1e6,price:5e-7,time:Date.now()-1000});}
  for(let i=0;i<40;i++)f.addToken({mint:String(i%10).repeat(43)+String.fromCharCode(65+Math.floor(i/10)),curve,creator:w});
  const s=f.subs(null);
  assert.equal(s.length,8);
  for(const m of active)assert.ok(s.includes(m),'active coin kept: '+m.slice(0,3));
  assert.ok(s.length-active.length>=2,'some slots stay open for new coins');
});
