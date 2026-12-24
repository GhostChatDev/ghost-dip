// The USDC buy on the desk, step by step: prepare (Jupiter swap, checked) -> submit (the owner's signed transaction, sent once)
// -> confirm (the chain's own receipt). The server never holds a private key: the owner signs in their own wallet.
// State `u` = {day, spent, open, last, log}: the USDC spent today, the one open order, how the last one ended, and the receipts.
// Saved by the runner.
import {prepare,receipt,refuse,usdcOut} from './usdc.mjs';
import {rpc} from './wallet.mjs';
import {day} from './strategy.mjs';
import {b58enc} from './auth.mjs';

const SIG=/^[1-9A-HJ-NP-Za-km-z]{64,88}$/;
const MAX_AGE_MS=5*60000; // an order nobody signed is forgotten after 5 minutes
const GONE_BLOCKS=600; // a signed swap can land for 150 blocks; four times that, about 4 minutes, leaves room for nodes that lag behind
// The transaction's own id: its first signature. Known before the send, so a lost answer can still be looked up on the chain.
// null = these bytes are no transaction we can read; '' = the wallet did not sign it.
function idOf(signed){
  const b=Buffer.from(signed,'base64'),n=b[0];
  if(!(n>=1&&n<=12)||b.length<1+n*64+4)return null;
  const sig=b.subarray(1,65);return sig.some(x=>x)?b58enc(sig):'';
}
const sentId=o=>o.signature??o.known??null;
// An order the older version sent and lost has no id: nobody can look it up. After 5 minutes it can no longer land and may be dropped.
const canDrop=o=>!sentId(o)&&(!o.tried||Date.now()-o.at>MAX_AGE_MS);
export const openView=o=>o?{mint:o.mint,usd:o.usd,at:o.at,signature:o.signature??null,sent:!!(o.tried||o.signature),asks:!!sentId(o),canDrop:canDrop(o)}:null;
// Closes the order and keeps how it ended (`at` says which order), so that every open page can tell it.
const close=(s,how)=>{s.last={at:s.open.at,...how};s.open=null;};
export function fresh(u){
  const s=u??{};
  if(s.day!==day()){s.day=day();s.spent=0;}
  if(!Number.isFinite(s.spent)||s.spent<0)s.spent=0;
  if(!Array.isArray(s.log))s.log=[];
  // An order that was never sent is dropped when it is old. A sent one stays until the chain answers: it may still land.
  if(s.open&&!s.open.signature&&!s.open.tried&&Date.now()-s.open.at>MAX_AGE_MS)close(s,{state:'dropped',why:'The order was not signed within 5 minutes and is closed: nothing was sent.'});
  return s;
}
export async function start(u,{owner,mint,usd},key,api=fetch){
  const s=fresh(u);
  if(s.open)return {ok:false,why:'one USDC order at a time: confirm or drop the open one first'};
  const r=await prepare({owner,mint,usd,spentToday:s.spent,open:0},key,api);
  if(!r.ok)return r;
  // Jupiter took its time: another order may have been opened, sent or counted since. Everything is checked again.
  fresh(s);const why=refuse({owner,mint,usd,spentToday:s.spent,open:s.open?1:0});if(why)return {ok:false,why};
  s.open={owner,mint,usd:r.order.usdc,requestId:r.order.requestId,at:Date.now()};
  r.order.at=s.open.at; // which order this is: the page finds its result by it
  return r;
}
export function dropOrder(u){
  const s=fresh(u);
  if(!s.open)return {ok:false,why:'no open order'};
  if(!canDrop(s.open))return {ok:false,why:'this order was sent: wait for the chain to confirm it'};
  if(s.open.tried){ // its result is unknown: it counts as spent, so the daily limit is never passed
    const why='Order dropped. Its '+s.open.usd+' USDC still counts toward today, because nobody can tell if it was bought. Check your wallet activity.';
    s.spent=Number((s.spent+s.open.usd).toFixed(6));close(s,{state:'dropped',why});
    return {ok:true,why};
  }
  close(s,{state:'dropped',why:'Order dropped.'});
  return {ok:true};
}
// The signed transaction goes out once. If the answer is lost the order stays open and marked: it is never sent again.
// `save` runs before the send: a worker that stops at that moment still knows that the order went out, and its id.
export async function submit(u,{requestId,signed},api=fetch,save=()=>{}){
  const s=fresh(u),o=s.open;
  if(!o||o.requestId!==requestId||!requestId)return {ok:false,why:'no matching open order'};
  if(o.signature)return {ok:false,why:'this order was already sent'};
  if(o.tried)return {ok:false,why:'this order was already sent once and the answer was lost. The desk is asking the chain for the result.'};
  if(typeof signed!=='string'||signed.length<200||signed.length>4000||!/^[A-Za-z0-9+/=]+$/.test(signed))return {ok:false,why:'no signed transaction'};
  const known=idOf(signed);
  if(known==='')return {ok:false,why:'the swap is not signed: nothing was sent'};
  o.tried=true;if(known)o.known=known;
  try{save();}catch{o.tried=false;delete o.known;return {ok:false,why:'the order could not be saved: nothing was sent'};}
  try{
    const sig=await rpc('sendRawTransaction',[signed,{encoding:'base64',skipPreflight:false}],api);
    if(!SIG.test(sig))throw Error();
    o.signature=sig;
    return {ok:true,signature:sig};
  }catch{return {ok:false,why:'The network refused the swap or the answer was lost. '+(known?
    'The desk now asks the chain. If the swap did not land, the order closes by itself in a few minutes.':'Check your wallet activity. The order can be dropped 5 minutes after it was prepared.')};}
}
// The proof that a sent swap can never land: the node has not seen it, and the blocks it was valid for are over. Anything unclear is no proof.
async function neverLanded(o,id,api){
  const st=await rpc('getSignatureStatuses',[[id],{searchTransactionHistory:true}],api);
  if(!Array.isArray(st?.value)||st.value.length!==1||st.value[0])return false;
  const h=await rpc('getBlockHeight',[{commitment:'finalized'}],api);
  if(!Number.isSafeInteger(h))return false;
  if(!Number.isSafeInteger(o.seenHeight)){o.seenHeight=h;return false;}
  return h>o.seenHeight+GONE_BLOCKS;
}
// One look at the chain. 'pending' = not finalized yet; 'done' = the receipt is recorded; 'failed' = the chain shows no such swap.
export async function confirm(u,api=fetch){
  const s=fresh(u),o=s.open,id=o&&sentId(o);
  if(!id)return {ok:false,why:'no submitted order'};
  let tx,gone=false;
  try{
    tx=await rpc('getTransaction',[id,{encoding:'jsonParsed',commitment:'finalized',maxSupportedTransactionVersion:0}],api);
    if(!tx)gone=await neverLanded(o,id,api);
  }catch{return {ok:true,state:'pending'};}
  const m=tx?.meta,clear=!!m&&(!!m.err||(m.err===null&&Array.isArray(m.preTokenBalances)&&Array.isArray(m.postTokenBalances)));
  if(!gone&&!clear)return {ok:true,state:'pending'}; // a transaction without its details is no answer either
  // Two looks at once may both get here, and another order may be open by now. A buy is counted once, by its signature; only its own
  // order is closed.
  const end=how=>{if(s.open===o)close(s,how);return {ok:true,...how};};
  if(gone)return end({state:'failed',why:'The swap never reached the chain: nothing was bought.'});
  const r=receipt(tx,{owner:o.owner,mint:o.mint});
  // The USDC is gone but the coin is not seen: it still counts toward today, and nobody is told that nothing was bought.
  const out=r?0:usdcOut(tx,o.owner);
  if(out>0){
    if(s.open===o){fresh(s);s.spent=Number((s.spent+out).toFixed(6));}
    return end({state:'failed',why:out+' USDC left your wallet, but the chain does not show this coin arriving. It counts toward today. Check your wallet activity.'});
  }
  if(!r)return end({state:'failed',why:'The chain shows no USDC from your wallet going into this coin: nothing was bought (a failed swap costs only the network fee).'});
  if(!s.log.some(x=>x.signature===id)){
    fresh(s); // the day may have changed while we asked the chain
    s.spent=Number((s.spent+r.usdc).toFixed(6));
    s.log.push({time:Date.now(),mint:o.mint,usdc:r.usdc,qty:r.qty,feeLamports:r.feeLamports,signature:id});
  }
  return end({state:'done',receipt:{...r,mint:o.mint,signature:id}});
}
