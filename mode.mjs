// Decides what the desk's Paper/Real button does. Pure code: no network, no wallet, so it can be tested.
// The book the desk reports: the real book in real mode, the paper book otherwise. Never the paper numbers under a REAL badge.
export const viewBook=(live,state)=>live?state.live:state.paper;
// Live portfolio from the REAL book's own log (settled on chain fills only). Profit per sell = SOL received minus the buy's SOL cost.
// The curve is the running profit in SOL, one point per closed trade. Receipts carry the transaction signature for a chain link.
export function portfolio(b){
  const log=(b?.log??[]).filter(f=>f&&f.mode==='live');
  let cost=0,net=0,closed=0,wins=0,fees=0;const curve=[0],made=new Map(); // made = what each sale earned or lost
  for(const f of log){
    fees+=Number.isFinite(f.fee)?f.fee:0;
    if(f.side==='buy'){cost=Number.isFinite(f.sol)?f.sol:0;continue;}
    const n=(Number.isFinite(f.sol)?f.sol:0)-cost;net+=n;closed++;if(n>0)wins++;curve.push(Number(net.toFixed(9)));made.set(f,Number(n.toFixed(9)));cost=0;
  }
  return {closed,wins,net:Number(net.toFixed(9)),fees:Number(fees.toFixed(9)),curve:curve.slice(-100),
    receipts:log.slice(-20).reverse().map(f=>({time:f.settled??f.time,side:f.side,mint:f.mint,qty:f.qty,sol:f.sol,fee:f.fee,signature:f.signature??null,reason:f.reason??null,pnl:made.get(f)??null})),
    halted:!!b?.halted,daily:Number.isFinite(b?.daily)?b.daily:0,
    limits:{perTradeSol:0.005,maxPositions:1,dailyLossSol:0.006}};
}
// Real is switched on only when ALL of these hold: the server is armed (TRADING_MODE=live plus keys), the paper gate is open,
// and the person ticked that they read the risks (RISKS.md). On the hosted site it also needs the owner to be signed in with
// their wallet (owner:true, sent by the server only for a real session); a visitor can never switch it. Without that flag the
// hosted site stays paper only, as before. Switching back to paper is always allowed. The result says what to do and what to tell the person.
export function nextMode({live,armedOk,gate,hosted,ack,owner,open,otherWallet=false}){
  // A real position or order is open: real stays on, so the desk never shows paper numbers over real money.
  if(live&&open)return {live:true,say:'Real stays on: a real position or order is open. It is managed until it is closed.'};
  if(live)return {live:false,say:'Paper mode. No real order is sent.'};
  if(!armedOk)return {live:false,say:'Real stays off: TRADING_MODE is not live, or the wallet key is missing. No order sent.'};
  // The real book remembers the wallet of its first trade: an order from another one is always refused, so nothing is switched on.
  if(otherWallet)return {live:false,say:'Real stays off: WALLET_ADDRESS is not the wallet this real book belongs to. No order sent.'};
  if(!gate?.ok)return {live:false,say:'Real stays off: '+(gate?.reason??'the paper gate is closed')+'. No order sent.'};
  if(hosted&&owner!==true)return {live:false,say:'Real stays off on the hosted site: only the owner, signed in with their wallet, can switch it. No order sent.'};
  if(ack!==true)return {live:false,say:'Real stays off: tick "I read the risks and accept REAL SOL" first. No order sent.'};
  return {live:true,say:'REAL SOL armed. Press start to trade with real money (0.005 SOL a buy, one position, daily loss limit). Press the button again to go back to paper.'};
}
