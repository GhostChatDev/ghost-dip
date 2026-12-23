// The USDC buy on the desk, step by step: prepare (Jupiter swap, checked) -> submit (the owner's signed transaction, sent once)
// -> confirm (the chain's own receipt). The server never holds a private key: the owner signs in their own wallet.
// State `u` = {day, spent, open, log}: the USDC spent today, the one open order, and the receipts. Saved by the runner.
import {prepare,receipt} from './usdc.mjs';
import {rpc} from './wallet.mjs';
import {day} from './strategy.mjs';

const SIG=/^[1-9A-HJ-NP-Za-km-z]{64,88}$/;
const MAX_AGE_MS=5*60000; // an order nobody signed is forgotten after 5 minutes
export function fresh(u){
  const s=u??{};
  if(s.day!==day()){s.day=day();s.spent=0;}
  if(!Number.isFinite(s.spent)||s.spent<0)s.spent=0;
  if(!Array.isArray(s.log))s.log=[];
  // An order that was never sent is dropped when it is old. A sent one stays until the chain answers: it may still land.
  if(s.open&&!s.open.signature&&!s.open.tried&&Date.now()-s.open.at>MAX_AGE_MS)s.open=null;
  return s;
}
export async function start(u,{owner,mint,usd},key,api=fetch){
  const s=fresh(u);
  if(s.open)return {ok:false,why:'one USDC order at a time: confirm or drop the open one first'};
  const r=await prepare({owner,mint,usd,spentToday:s.spent,open:0},key,api);
  if(!r.ok)return r;
  s.open={owner,mint,usd:r.order.usdc,requestId:r.order.requestId,at:Date.now()};
  return r;
}
export function dropOrder(u){
  const s=fresh(u);
  if(!s.open)return {ok:false,why:'no open order'};
  if(s.open.signature||s.open.tried)return {ok:false,why:'this order was sent: wait for the chain to confirm it'};
  s.open=null;
  return {ok:true};
}
// The signed transaction goes out once. If the answer is lost the order stays open and marked: it is never sent again.
export async function submit(u,{requestId,signed},api=fetch){
  const s=fresh(u),o=s.open;
  if(!o||o.requestId!==requestId||!requestId)return {ok:false,why:'no matching open order'};
  if(o.signature)return {ok:false,why:'this order was already sent'};
  if(o.tried)return {ok:false,why:'this order was already sent once and the answer was lost. Check your wallet activity, then drop the order.'};
  if(typeof signed!=='string'||signed.length<200||signed.length>4000||!/^[A-Za-z0-9+/=]+$/.test(signed))return {ok:false,why:'no signed transaction'};
  o.tried=true;
  try{
    const sig=await rpc('sendRawTransaction',[signed,{encoding:'base64',skipPreflight:false}],api);
    if(!SIG.test(sig))throw Error();
    o.signature=sig;
    return {ok:true,signature:sig};
  }catch{return {ok:false,why:'The network refused the transaction or the answer was lost. Check your wallet activity before dropping the order.'};}
}
// One look at the chain. 'pending' = not finalized yet; 'done' = the receipt is recorded; 'failed' = the chain shows no such swap.
export async function confirm(u,api=fetch){
  const s=fresh(u),o=s.open;
  if(!o?.signature)return {ok:false,why:'no submitted order'};
  let tx;
  try{tx=await rpc('getTransaction',[o.signature,{encoding:'jsonParsed',commitment:'finalized',maxSupportedTransactionVersion:0}],api);}catch{return {ok:true,state:'pending'};}
  if(!tx)return {ok:true,state:'pending'};
  const r=receipt(tx,{owner:o.owner,mint:o.mint});
  // Two looks at once may both get here, and another order may be open by now. A buy is counted once, by its signature; only its own
  // order is closed.
  const mine=s.open===o;
  if(!r){if(mine)s.open=null;return {ok:true,state:'failed',why:'The chain shows no USDC from your wallet going into this coin: nothing was bought (a failed swap costs only the network fee).'};}
  if(!s.log.some(x=>x.signature===o.signature)){
    fresh(s); // the day may have changed while we asked the chain
    s.spent=Number((s.spent+r.usdc).toFixed(6));
    s.log.push({time:Date.now(),mint:o.mint,usdc:r.usdc,qty:r.qty,feeLamports:r.feeLamports,signature:o.signature});
  }
  if(mine)s.open=null;
  return {ok:true,state:'done',receipt:{...r,mint:o.mint,signature:o.signature}};
}
