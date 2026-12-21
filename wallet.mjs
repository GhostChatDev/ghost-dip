import {address,eligible,valid,positive,day,request,rollover} from './strategy.mjs';
const amount=0.005;
const RENT=2039280; // lamports: rent for a new SPL token account (0.00203928 SOL)
const VALID_BLOCKS=150, MARGIN=30; // a blockhash lives 150 blocks; wait 30 more before calling it expired
export function armed(env){return env.TRADING_MODE==='live'&&!!env.PUMPPORTAL_API_KEY&&address(env.WALLET_ADDRESS);}
export async function rpc(method,params,api=fetch){
  const reply=await request('https://api.mainnet-beta.solana.com',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})
  },api);
  if(reply.error||reply.result===undefined)throw Error('RPC unavailable');
  return reply.result;
}
// A failed balance read blocks BUYS only. The caller still runs exits.
export async function funds(b,env,api=fetch){
  rollover(b);
  try{
    const r=await rpc('getBalance',[env.WALLET_ADDRESS,{commitment:'finalized'}],api);
    if(!Number.isSafeInteger(r.value)||r.value<0)throw Error('Invalid balance');
    const balance=r.value/1e9;
    return {balance,canBuy:balance>=0.01&&b.entryDay!==day()&&!b.halted&&!(b.daily<=-0.006)};
  }catch{return {balance:null,canBuy:false};}
}
export async function send(b,q,side,reason,env,enabled,save,api=fetch){
  rollover(b);
  const buy=side==='buy';
  if(!armed(env)||!enabled()||b.pending||!valid(q)||!Number.isFinite(b.daily)||
    (b.owner&&b.owner!==env.WALLET_ADDRESS))throw Error('Wallet locked');
  if(buy){
    if(!eligible(q)||b.pos||b.halted||b.daily<=-0.006||b.entryDay===day())throw Error('Buy locked');
  }else if(side!=='sell'||b.pos?.mint!==q.mint||!positive(b.pos.qty))throw Error('Sell locked');
  b.owner=env.WALLET_ADDRESS;
  b.pending={time:Date.now(),side,mint:q.mint,reason,usd:q.price,native:q.native};
  if(buy)b.entryDay=day();
  save(); // Never retry an ambiguous broadcast, even after a restart.
  const reply=await request('https://pumpportal.fun/api/trade?api-key='+encodeURIComponent(env.PUMPPORTAL_API_KEY),{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:side,mint:q.mint,
      amount:buy?amount:b.pos.qty,denominatedInSol:String(buy),slippage:2,priorityFee:0.00001,
      pool:!buy&&q.dex==='pumpswap'?'pump-amm':'pump',skipPreflight:'false'})
  },api);
  if(!/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(reply.signature))throw Error('Unknown order');
  b.pending.signature=reply.signature;save();
}
// Clears b.pending only when the order is proven NOT to have landed. Never resends.
function drop(b,why,extra={}){
  const p=b.pending;
  (b.failed??=[]).push({...p,why,failedAt:Date.now(),...extra});
  b.pending=null;
}
async function expired(b,env,api){
  const p=b.pending;
  const st=await rpc('getSignatureStatuses',[[p.signature],{searchTransactionHistory:true}],api);
  if(st.value?.[0])return false; // the cluster has seen it: result unknown, never clear
  const height=await rpc('getBlockHeight',[{commitment:'finalized'}],api);
  if(!Number.isSafeInteger(height))return false;
  if(!Number.isSafeInteger(p.seenHeight)){p.seenHeight=height;return false;}
  return height>p.seenHeight+VALID_BLOCKS+MARGIN;
}
export async function settle(b,env,api=fetch){
  const p=b.pending;
  if(!p?.signature||env.WALLET_ADDRESS!==b.owner)throw Error('Reconcile wallet manually');
  const tx=await rpc('getTransaction',[p.signature,{commitment:'finalized',encoding:'json',maxSupportedTransactionVersion:0}],api);
  if(!tx){
    if(await expired(b,env,api)){drop(b,'not landed');return false;}
    return false;
  }
  const m=tx.meta;
  if(!m||tx.transaction.message.accountKeys[0]!==b.owner||!Number.isFinite(m.fee))throw Error('Verify transaction');
  if(m.err!==null){ // finalized and failed: nothing traded, only the network fee was paid
    rollover(b);b.daily-=m.fee/1e9;
    drop(b,'failed on chain',{err:m.err,fee:m.fee/1e9});return false;
  }
  const tokens=rows=>rows.filter(t=>t.owner===b.owner&&t.mint===p.mint).reduce((sum,t)=>sum+t.uiTokenAmount.uiAmount,0);
  const had=rows=>rows.some(t=>t.owner===b.owner&&t.mint===p.mint);
  const buy=p.side==='buy',sign=buy?1:-1;
  const qty=(tokens(m.postTokenBalances)-tokens(m.preTokenBalances))*sign;
  const total=(m.preBalances[0]-m.postBalances[0])*sign/1e9;
  // Token account rent is tracked apart from the trade cost: a buy that opens the account pays it, a full sell gets it back.
  const opened=buy&&!had(m.preTokenBalances)&&had(m.postTokenBalances);
  const closed=!buy&&had(m.preTokenBalances)&&!had(m.postTokenBalances);
  const rent=(opened||closed?RENT:0)/1e9;
  const sol=total-rent; // trade cash only (network fee included); rent is booked separately
  if(!positive(qty)||!positive(sol)||(!buy&&Math.abs(qty-b.pos.qty)>1e-7))throw Error('Unmatched fill');
  rollover(b);
  const price=sol/qty;
  if(buy){
    b.pos={mint:p.mint,time:p.time,qty,cost:sol,price:p.usd};
    b.rent=(b.rent??0)+rent;
    if(sol>0.006)b.halted=true;
  }else{
    b.daily+=sol-b.pos.cost;b.last=p.mint;b.pos=null;
    b.rent=(b.rent??0)-rent;
  }
  b.log.push({...p,mode:'live',qty,price,fee:m.fee/1e9,sol,rent,settled:Date.now()});
  b.pending=null;return true;
}
