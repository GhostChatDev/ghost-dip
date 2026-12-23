// USDC trading route. A buy is a Jupiter swap from USDC into the coin, signed by the owner's own wallet:
// the server never holds a private key. This file checks the limits, asks Jupiter for the swap, checks the answer,
// and turns a finalized swap into a receipt. Signing in the wallet is the owner's step and is NOT built here.
import {address,positive} from './strategy.mjs';
export const USDC='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export const LIMITS={perTrade:1,perDay:5,slippageBps:100}; // 1 USDC a trade, 5 USDC a day, 1% slippage
const JUP='https://api.jup.ag/swap/v2/order';

// Why an order may not be prepared, in plain words ('' = it may).
export function refuse({owner,mint,usd,spentToday=0,open=0}={}){
  if(!address(owner))return 'no owner wallet';
  if(!address(mint)||mint===USDC)return 'not a coin';
  if(!positive(usd))return 'amount must be above 0';
  if(usd>LIMITS.perTrade)return 'above the '+LIMITS.perTrade+' USDC limit a trade';
  if(spentToday+usd>LIMITS.perDay)return 'above the '+LIMITS.perDay+' USDC daily limit';
  if(open>=1)return 'one USDC order at a time: confirm or drop the open one first';
  return '';
}
// Is this Jupiter answer the swap we asked for? Anything else is refused and never shown as ready to sign.
export function checkOrder(o,{owner,mint,usd,now=Date.now()}={}){
  if(!o||o.error||o.errorMessage)return 'Jupiter refused the swap';
  if(o.inputMint!==USDC||o.outputMint!==mint)return 'wrong pair';
  if(o.taker!==owner)return 'wrong wallet';
  if(!/^\d+$/.test(String(o.inAmount))||Number(o.inAmount)<=0||Number(o.inAmount)/1e6>usd+1e-9)return 'wrong amount';
  if(!Number.isInteger(o.slippageBps)||o.slippageBps>LIMITS.slippageBps)return 'slippage too high';
  if(typeof o.transaction!=='string'||o.transaction.length<100||o.transaction.length>5000)return 'no transaction';
  if(o.expireAt&&!(new Date(o.expireAt).getTime()>now))return 'order expired';
  return '';
}
export async function prepare({owner,mint,usd,spentToday,open},key,api=fetch){
  if(!key)return {ok:false,why:'JUPITER_API_KEY is not set on the server'};
  const why=refuse({owner,mint,usd,spentToday,open});if(why)return {ok:false,why};
  const q=new URLSearchParams({inputMint:USDC,outputMint:mint,amount:String(Math.round(usd*1e6)),taker:owner,swapMode:'ExactIn',slippageBps:String(LIMITS.slippageBps)});
  let o;
  try{const res=await api(JUP+'?'+q,{headers:{'x-api-key':key},signal:AbortSignal.timeout(8000)});if(!res.ok)throw Error();o=await res.json();}catch{return {ok:false,why:'Jupiter is unavailable'};}
  const bad=checkOrder(o,{owner,mint,usd});if(bad)return {ok:false,why:bad};
  return {ok:true,order:{mint,usdc:Number(o.inAmount)/1e6,tokens:Number(o.outAmount)/1e6,slippageBps:o.slippageBps,priceImpactPct:o.priceImpactPct??null,requestId:o.requestId??null,expireAt:o.expireAt??null,transaction:o.transaction}};
}
// A finalized swap turned into a receipt, or null when the chain does not show this owner's USDC going into this coin.
export function receipt(tx,{owner,mint}={}){
  const m=tx?.meta;
  if(!m||m.err!==null||!Array.isArray(m.preTokenBalances)||!Array.isArray(m.postTokenBalances))return null;
  // With `jsonParsed` the node writes each account as {pubkey,signer,...}; with `json` as plain text.
  if(!tx.transaction?.message?.accountKeys?.some(k=>(typeof k==='string'?k:k?.pubkey)===owner))return null;
  const held=(rows,token)=>rows.filter(t=>t.owner===owner&&t.mint===token).reduce((s,t)=>s+(Number(t.uiTokenAmount?.uiAmount)||0),0);
  const usdc=held(m.preTokenBalances,USDC)-held(m.postTokenBalances,USDC);
  const qty=held(m.postTokenBalances,mint)-held(m.preTokenBalances,mint);
  if(!(usdc>0)||!(qty>0))return null;
  return {usdc:Number(usdc.toFixed(6)),qty:Number(qty.toFixed(6)),feeLamports:Number.isFinite(m.fee)?m.fee:null};
}
