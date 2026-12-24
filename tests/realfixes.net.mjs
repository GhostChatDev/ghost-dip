// A made-up network for tests/realfixes.test.mjs. Loaded before runner.mjs: nothing in that test can reach a real server.
// Every order the worker tries to send is printed as ">>> ORDER". Timers run 20 times faster, so a 15 s scan takes 0.75 s.
import {buildTx} from './txfixture.mjs';
import {b58dec} from '../auth.mjs';
const slow=globalThis.setTimeout;globalThis.setTimeout=(f,ms,...a)=>slow(f,ms/20,...a);
const J=d=>({ok:true,json:async()=>d}),W=process.env.WALLET_ADDRESS,SOL='So11111111111111111111111111111111111111112',A='A'.repeat(40)+'pump',B='B'.repeat(40)+'pump';
let n=0,last=null;
const row=(m,p)=>({chainId:'solana',dexId:'pumpfun',baseToken:{address:m},quoteToken:{address:SOL},marketCap:10000,priceUsd:String(p),priceNative:String(p/200),liquidity:{usd:5000},txns:{m5:{buys:40,sells:5}},priceChange:{m5:10},volume:{m5:2000}});
globalThis.fetch=async(u,o={})=>{u=String(u);
  if(u.includes('token-profiles'))return J([A,B].map(tokenAddress=>({chainId:'solana',tokenAddress})));
  if(u.includes('/tokens/v1')){n++;return J(u.split('/').pop().split(',').map(m=>row(m,m===A?.00002:.00001*(1+n*.0005))));} // A has doubled: its take profit is reached
  if(u.includes('api.jup.ag')){const q=new URL(u).searchParams;console.log('>>> ORDER jupiter');
    return J({inputMint:q.get('inputMint'),outputMint:q.get('outputMint'),taker:q.get('taker'),inAmount:q.get('amount'),outAmount:'1100000',slippageBps:100,transaction:buildTx(b58dec(W),{extra:[Buffer.alloc(32,7)]}).toString('base64'),requestId:'r',lastValidBlockHeight:'1000',router:'metis'});}
  if(u.includes('pumpportal.fun/api/trade')){last=JSON.parse(o.body);console.log('>>> ORDER '+last.action);return J({signature:'S'.repeat(80)});}
  const b=JSON.parse(o.body??'{}');
  if(b.method==='getBalance')return J({result:{value:1e9}});
  if(b.method==='getTokenAccountsByOwner')return J({result:{value:[{account:{data:{parsed:{info:{tokenAmount:{uiAmount:20}}}}}}]}});
  if(b.method==='getTransaction'&&last){const buy=last.action==='buy',t=x=>[{owner:W,mint:last.mint,uiTokenAmount:{uiAmount:x,amount:String(x*1e6)}}];
    return J({result:{transaction:{message:{accountKeys:[W]}},meta:{err:null,fee:5000,preBalances:[1e9],postBalances:[buy?1e9-5e6:1e9+6e6],preTokenBalances:t(buy?0:1000),postTokenBalances:t(buy?1000:0)}}});}
  throw Error('no network in this test');};
