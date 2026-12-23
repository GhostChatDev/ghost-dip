// The USDC bot: orders and settlement. SERVER ONLY. The bot wallet signs here with its own key (botkey.mjs); nobody else's money moves.
// Flow of one order: limits -> Jupiter order for the bot wallet -> checked -> signed -> saved as `pending` (with its signature) ->
// sent once to Jupiter /execute -> settled later from the chain's own receipt. A lost answer never causes a second send:
// the signature is known before sending, so the chain decides. The book is `b` = {day,daily,spent,pos,pending,log,kill,halted,last,seen}.
import {address,positive,day,request} from './strategy.mjs';
import {rpc} from './wallet.mjs';
import {USDC} from './usdc.mjs';
import {signTransaction} from './botkey.mjs';

export const BOT_LIMITS={perTrade:1,maxPositions:1,perDay:5,dailyLoss:0.5,slippageBps:100,minSol:0.003};
const JUP='https://api.jup.ag/swap/v2',MARGIN=30;
const GONE_BLOCKS=600; // for an order without an end block: four times the 150 blocks a signed swap can land in, about 4 minutes
export const botBook=()=>({day:day(),daily:0,spent:0,pos:null,pending:null,log:[],failed:[],kill:false,halted:false,last:null,seen:{}});
export function freshBot(b){
  const s=b??botBook();
  // A buy still waiting for the chain at midnight UTC can fill in the new day: it stays in the new day's spend (drop() gives it back).
  if(s.day!==day()){s.day=day();s.daily=0;s.spent=s.pending?.side==='buy'&&Number.isFinite(s.pending.usd)?s.pending.usd:0;s.halted=false;}
  for(const k of ['daily','spent'])if(!Number.isFinite(s[k]))s[k]=0;
  if(!Array.isArray(s.log))s.log=[];if(!Array.isArray(s.failed))s.failed=[];if(!s.seen)s.seen={};
  if(s.daily<=-BOT_LIMITS.dailyLoss)s.halted=true; // the day's loss limit: no new buys until tomorrow
  return s;
}
// Why an order may not go out, in plain words ('' = it may). Checked before every real order.
export function refuseBot(b,{side,mint,usd}){
  freshBot(b);
  if(b.pending)return 'an order is still waiting for the chain';
  if(!address(mint)||mint===USDC)return 'not a coin';
  if(side==='sell')return b.pos?.mint===mint?'':'no open position in this coin';
  if(side!=='buy')return 'unknown side';
  if(b.kill)return 'kill switch is on';
  if(b.halted)return 'daily loss limit reached: no new buys today';
  if(b.pos)return 'one position at a time ('+BOT_LIMITS.maxPositions+')';
  if(!positive(usd))return 'amount must be above 0';
  if(usd>BOT_LIMITS.perTrade)return 'above the '+BOT_LIMITS.perTrade+' USDC limit a trade';
  if(b.spent+usd>BOT_LIMITS.perDay)return 'above the '+BOT_LIMITS.perDay+' USDC daily limit';
  return '';
}
// Is Jupiter's answer the swap we asked for? Anything else is never signed.
export function checkSwap(o,{taker,inMint,outMint,amount}){
  if(!o||o.error||o.errorMessage)return 'Jupiter refused the swap';
  if(o.inputMint!==inMint||o.outputMint!==outMint)return 'wrong pair';
  if(o.taker!==taker)return 'wrong wallet';
  if(String(o.inAmount)!==String(amount))return 'wrong amount';
  if(!Number.isInteger(o.slippageBps)||o.slippageBps>BOT_LIMITS.slippageBps)return 'slippage too high';
  if(typeof o.transaction!=='string'||o.transaction.length<100||o.transaction.length>6000||!o.requestId)return 'no transaction';
  // Only Metis (the Jupiter program on the signing list) is used. A newer router could name a program the list does not know.
  if(o.router!=='metis')return 'the order is not Metis: not signed';
  return '';
}
const quoteUrl=(inMint,outMint,amount,taker)=>JUP+'/order?'+new URLSearchParams({inputMint:inMint,outputMint:outMint,amount:String(amount),taker,slippageBps:String(BOT_LIMITS.slippageBps),excludeRouters:'jupiterz,dflow,okx'});
// Sends one order. Returns {ok:true,order} or {ok:false,why}. After ok the order is saved as pending and is NEVER sent again.
export async function swap(b,o,ctx){
  const {key,jupKey,save,api=fetch,running=()=>true}=ctx;
  const why=refuseBot(b,o);if(why)return {ok:false,why};
  if(!jupKey)return {ok:false,why:'JUPITER_API_KEY is not set'};
  const buy=o.side==='buy',inMint=buy?USDC:o.mint,outMint=buy?o.mint:USDC;
  const amount=buy?String(Math.round(o.usd*1e6)):String(b.pos.raw);
  let ord;
  try{ord=await request(quoteUrl(inMint,outMint,amount,key.address),{headers:{'x-api-key':jupKey}},api);}catch{return {ok:false,why:'Jupiter is unavailable'};}
  const bad=checkSwap(ord,{taker:key.address,inMint,outMint,amount});if(bad)return {ok:false,why:bad};
  const outAmt=Number(ord.outAmount);
  if(buy&&o.q&&positive(outAmt)){ // the price Jupiter gives must be near the price the scan saw (1.5x either way), or the coin's decimals are not what we think
    const ratio=(o.usd/(outAmt/1e6))/o.q.price;
    if(!(ratio>=1/1.5&&ratio<=1.5))return {ok:false,why:'Jupiter price does not match the scan: no buy'};
  }
  // Jupiter took its time: the kill switch or Stop may have been pressed since. Nothing slow comes between this look and the send.
  const now=refuseBot(b,o)||(buy&&!running()?'stopped: no buy':'');if(now)return {ok:false,why:now};
  let signed;try{signed=signTransaction(ord.transaction,key);}catch(e){return {ok:false,why:e.message};}
  b.pending={at:Date.now(),side:o.side,mint:o.mint,usd:o.usd??null,reason:o.reason??null,signature:signed.signature,requestId:ord.requestId,
    lastValid:Number(ord.lastValidBlockHeight)||null,router:ord.router??null};
  if(buy)b.spent=Number((b.spent+o.usd).toFixed(6));
  save(); // saved BEFORE the send: a crash now still knows the order and its signature
  try{await request(JUP+'/execute',{method:'POST',headers:{'x-api-key':jupKey,'Content-Type':'application/json'},body:JSON.stringify({signedTransaction:signed.signed,requestId:ord.requestId})},api);}
  catch{b.pending.unsure=true;save();} // the answer was lost: the order may still land. The chain decides in settle().
  return {ok:true,order:{...b.pending}};
}
// The bot wallet's own balances: SOL (for network fees) and USDC. null when the node cannot be read: no new buys then.
export async function botFunds(address,api=fetch){
  try{
    const sol=await rpc('getBalance',[address,{commitment:'finalized'}],api);
    const tok=await rpc('getTokenAccountsByOwner',[address,{mint:USDC},{encoding:'jsonParsed',commitment:'finalized'}],api);
    if(!Number.isSafeInteger(sol?.value)||!Array.isArray(tok?.value))return null;
    const usdc=tok.value.reduce((s,a)=>s+(Number(a.account?.data?.parsed?.info?.tokenAmount?.uiAmount)||0),0);
    return {sol:sol.value/1e9,usdc};
  }catch{return null;}
}
export const canBuyWith=f=>!!f&&f.sol>=BOT_LIMITS.minSol&&f.usdc>=BOT_LIMITS.perTrade;
const held=(rows,owner,mint)=>rows.filter(t=>t.owner===owner&&t.mint===mint);
const num=(rows,owner,mint)=>held(rows,owner,mint).reduce((s,t)=>s+(Number(t.uiTokenAmount?.uiAmount)||0),0);
const rawSum=(rows,owner,mint)=>held(rows,owner,mint).reduce((s,t)=>s+BigInt(/^\d+$/.test(t.uiTokenAmount?.amount??'')?t.uiTokenAmount.amount:'0'),0n);
function drop(b,why,extra={}){(b.failed??=[]).push({...b.pending,why,failedAt:Date.now(),...extra});if(b.pending.side==='buy')b.spent=Math.max(0,Number((b.spent-b.pending.usd).toFixed(6)));b.pending=null;}
// One look at the chain for the pending order. Returns 'none' | 'waiting' | 'filled' | 'failed' | 'not landed'. Never resends.
export async function settleBot(b,address,api=fetch){
  const p=b.pending;if(!p)return 'none';
  const tx=await rpc('getTransaction',[p.signature,{commitment:'finalized',encoding:'json',maxSupportedTransactionVersion:0}],api);
  if(!tx){
    const st=await rpc('getSignatureStatuses',[[p.signature],{searchTransactionHistory:true}],api);
    if(st?.value?.[0])return 'waiting'; // the cluster has seen it: result unknown, never clear
    const h=await rpc('getBlockHeight',[{commitment:'finalized'}],api);
    // lastValidBlockHeight is the last block the transaction can land in; wait MARGIN more blocks before calling it lost.
    if(Number.isSafeInteger(h)&&p.lastValid&&h>p.lastValid+MARGIN){drop(b,'not landed');return 'not landed';}
    // Jupiter gave no end block: count from the first height seen after the send. Without this the order would wait, and block sales, for good.
    if(Number.isSafeInteger(h)&&!p.lastValid&&Array.isArray(st?.value)&&st.value.length===1){
      if(!Number.isSafeInteger(p.seenHeight))p.seenHeight=h;
      else if(h>p.seenHeight+GONE_BLOCKS){drop(b,'not landed');return 'not landed';}
    }
    return 'waiting';
  }
  const m=tx.meta;
  if(!m||tx.transaction?.message?.accountKeys?.[0]!==address||!Number.isFinite(m.fee))throw Error('Verify transaction');
  if(m.err!==null){drop(b,'failed on chain',{err:m.err,fee:m.fee/1e9});return 'failed';}
  const buy=p.side==='buy',sign=buy?1:-1;
  const usdc=(num(m.preTokenBalances,address,USDC)-num(m.postTokenBalances,address,USDC))*sign;
  const qty=(num(m.postTokenBalances,address,p.mint)-num(m.preTokenBalances,address,p.mint))*sign;
  if(!positive(usdc)||!positive(qty))throw Error('Unmatched fill');
  freshBot(b); // the day may have changed while we asked the chain: a result counts for the day it is booked
  const f={time:Date.now(),mode:'bot',side:p.side,mint:p.mint,qty,usdc,price:usdc/qty,fee:m.fee/1e9,reason:p.reason,signature:p.signature};
  if(buy)b.pos={mint:p.mint,qty,raw:String(rawSum(m.postTokenBalances,address,p.mint)-rawSum(m.preTokenBalances,address,p.mint)),cost:usdc,price:usdc/qty,time:Date.now()};
  else{const pnl=usdc-b.pos.cost;f.pnl=Number(pnl.toFixed(6));b.daily=Number((b.daily+pnl).toFixed(6));b.last=p.mint;b.pos=null;}
  b.log.push(f);b.pending=null;freshBot(b);return 'filled';
}
