import {address,eligible,valid,positive,day,request,rollover} from './strategy.mjs';
const amount=0.005;
export function armed(env){return env.TRADING_MODE==='live'&&!!env.PUMPPORTAL_API_KEY&&address(env.WALLET_ADDRESS);}
export async function rpc(method,params,api=fetch){
  const reply=await request('https://api.mainnet-beta.solana.com',{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})
  },api);
  if(reply.error||reply.result===undefined)throw Error('RPC unavailable');
  return reply.result;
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
      amount:buy?amount:b.pos.qty,denominatedInSol:String(buy),slippage:2,priorityFee:0.00001,pool:'pump',skipPreflight:'false'})
  },api);
  if(!/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(reply.signature))throw Error('Unknown order');
  b.pending.signature=reply.signature;save();
}
export async function settle(b,env,api=fetch){
  const p=b.pending;
  if(!p?.signature||env.WALLET_ADDRESS!==b.owner)throw Error('Reconcile wallet manually');
  const tx=await rpc('getTransaction',[p.signature,{commitment:'finalized',encoding:'json',maxSupportedTransactionVersion:0}],api);
  if(!tx)return false;
  const m=tx.meta;
  if(!m||m.err!==null||tx.transaction.message.accountKeys[0]!==b.owner||!Number.isFinite(m.fee))throw Error('Verify transaction');
  const tokens=rows=>rows.filter(t=>t.owner===b.owner&&t.mint===p.mint).reduce((sum,t)=>sum+t.uiTokenAmount.uiAmount,0);
  const buy=p.side==='buy',sign=buy?1:-1;
  const qty=(tokens(m.postTokenBalances)-tokens(m.preTokenBalances))*sign;
  const sol=(m.preBalances[0]-m.postBalances[0])*sign/1e9;
  if(!positive(qty)||!positive(sol)||(!buy&&Math.abs(qty-b.pos.qty)>1e-7))throw Error('Unmatched fill');
  rollover(b);
  const price=sol/qty;
  if(buy){
    b.pos={mint:p.mint,time:p.time,qty,cost:sol,price:p.usd};
    if(sol>0.006)b.halted=true;
  }else{
    b.daily+=sol-b.pos.cost;b.last=p.mint;b.pos=null;
  }
  b.log.push({...p,mode:'live',qty,price,fee:m.fee/1e9,sol,settled:Date.now()});
  b.pending=null;return true;
}
