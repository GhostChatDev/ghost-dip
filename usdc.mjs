// USDC trading route. A buy is a Jupiter swap from USDC into the coin, signed by the owner's own wallet:
// the server never holds a private key. This file checks the limits, asks Jupiter for the swap, checks the answer,
// and turns a finalized swap into a receipt. Signing in the wallet is the owner's step and is NOT built here.
import {address,positive} from './strategy.mjs';
import {rpc} from './wallet.mjs';
export const USDC='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
// SOL's own addresses (wrapped, native, system). A swap into SOL pays out plain SOL, so no receipt would ever show a coin.
const SOL=new Set(['So11111111111111111111111111111111111111112','So11111111111111111111111111111111111111111','1'.repeat(32)]);
export const LIMITS={perTrade:1,perDay:5,slippageBps:100}; // 1 USDC a trade, 5 USDC a day, 1% slippage
const JUP='https://api.jup.ag/swap/v2/order';

// Why an order may not be prepared, in plain words ('' = it may).
export function refuse({owner,mint,usd,spentToday=0,open=0}={}){
  if(!address(owner))return 'no owner wallet';
  if(!address(mint)||mint===USDC)return 'not a coin';
  if(SOL.has(mint))return 'that is the address of SOL itself, not of a coin';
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
// How many decimals the coin has, asked from the chain. null = no answer within 3 seconds: then no amount is shown, never a guess.
async function decimalsOf(mint,api){
  let timer;
  try{
    const n=(await Promise.race([rpc('getTokenSupply',[mint],api),new Promise((_,no)=>{timer=setTimeout(()=>no(Error('slow')),3000);})]))?.value?.decimals;
    return Number.isInteger(n)&&n>=0&&n<=18?n:null;
  }catch{return null;}finally{clearTimeout(timer);}
}
export async function prepare({owner,mint,usd,spentToday,open},key,api=fetch){
  if(!key)return {ok:false,why:'JUPITER_API_KEY is not set on the server'};
  const why=refuse({owner,mint,usd,spentToday,open});if(why)return {ok:false,why};
  const q=new URLSearchParams({inputMint:USDC,outputMint:mint,amount:String(Math.round(usd*1e6)),taker:owner,swapMode:'ExactIn',slippageBps:String(LIMITS.slippageBps),
    excludeRouters:'jupiterz,dflow,okx'}); // as the bot: a market maker's route needs a second signature that only Jupiter's own send adds
  let o;const asked=decimalsOf(mint,api); // beside the Jupiter call, so it costs no extra time
  try{const res=await api(JUP+'?'+q,{headers:{'x-api-key':key},signal:AbortSignal.timeout(8000)});if(!res.ok)throw Error();o=await res.json();}catch{return {ok:false,why:'Jupiter is unavailable'};}
  const bad=checkOrder(o,{owner,mint,usd});if(bad)return {ok:false,why:bad};
  const decimals=await asked,out=Number(o.outAmount);
  return {ok:true,order:{mint,usdc:Number(o.inAmount)/1e6,tokens:decimals!==null&&positive(out)?out/10**decimals:null,slippageBps:o.slippageBps,priceImpactPct:o.priceImpactPct??null,requestId:o.requestId??null,expireAt:o.expireAt??null,transaction:o.transaction}};
}
const held=(rows,owner,token)=>rows.filter(t=>t.owner===owner&&t.mint===token).reduce((s,t)=>s+(Number(t.uiTokenAmount?.uiAmount)||0),0);
// With `jsonParsed` the node writes each account as {pubkey,signer,...}; with `json` as plain text.
const inKeys=(tx,owner)=>!!tx.transaction?.message?.accountKeys?.some(k=>(typeof k==='string'?k:k?.pubkey)===owner);
// USDC that left the owner's wallet in this finalized transaction (0 = none).
export function usdcOut(tx,owner){
  const m=tx?.meta;if(!m||m.err!==null||!Array.isArray(m.preTokenBalances)||!Array.isArray(m.postTokenBalances)||!inKeys(tx,owner))return 0;
  return Math.max(0,Number((held(m.preTokenBalances,owner,USDC)-held(m.postTokenBalances,owner,USDC)).toFixed(6)));
}
// A finalized swap turned into a receipt, or null when the chain does not show this owner's USDC going into this coin.
export function receipt(tx,{owner,mint}={}){
  const m=tx?.meta;
  if(!m||m.err!==null||!Array.isArray(m.preTokenBalances)||!Array.isArray(m.postTokenBalances))return null;
  if(!inKeys(tx,owner))return null;
  const usdc=held(m.preTokenBalances,owner,USDC)-held(m.postTokenBalances,owner,USDC);
  const qty=held(m.postTokenBalances,owner,mint)-held(m.preTokenBalances,owner,mint);
  if(!(usdc>0)||!(qty>0))return null;
  return {usdc:Number(usdc.toFixed(6)),qty:Number(qty.toFixed(9)),feeLamports:Number.isFinite(m.fee)?m.fee:null};
}
