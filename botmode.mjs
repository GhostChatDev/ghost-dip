// Rules of the Paper / Bot switch. Pure code: no network, no wallet, so it can be tested.
// The bot trades REAL USDC from its own server wallet. It turns on only when ALL of these hold:
//   1. the server is armed: TRADING_MODE=live, a valid BOT_WALLET_SECRET, JUPITER_API_KEY and OWNER_WALLET are set;
//   2. the person is signed in with the OWNER wallet (a wallet session; the admin link alone is not enough);
//   3. the paper gate is open (see botGate);
//   4. the person ticked that they read the risks (RISKS.md).
// Switching back to paper is always allowed, except while a real order or position is open: then the bot stays on
// (it only manages the exit) so the desk never shows paper numbers over real money.
// The owner's own number (BOT_MIN_CLOSES), or null when it is not set or not usable.
// Only digits count: a box in Render that holds just a space must never read as 0 and open the gate.
export function botMin(env={}){const raw=String(env.BOT_MIN_CLOSES??'').trim();return /^\d{1,3}$/.test(raw)&&Number(raw)<=199?Number(raw):null;}
export function botGate(g,env={}){
  // The paper gate asks for 200 closed paper trades with a profit after fees. The owner may lower the number on their own
  // server with BOT_MIN_CLOSES (0 to 199) for a small live test; then a profit is not required. Nobody can lower it from the page.
  const min=botMin(env);if(min===null)return g;
  const ok=(g?.closes??0)>=min;
  return {...g,ok,reason:ok?'ok (the owner lowered the gate to '+min+' paper closes)':'Need '+min+' paper closes (have '+(g?.closes??0)+')'};
}
// Who may press Start while the bot is on. When the bot is on, Start runs REAL USDC buys, so it is the owner's own
// wallet session only: the shared admin link is not the owner. With the bot off, Start is paper money.
// `walletOnly` (the hosted desk with a usable OWNER_WALLET): paper too starts only from the owner's wallet; the link can still stop it.
export function canStart({bot,owner,walletOnly=false}){
  if(owner===true||!bot&&!walletOnly)return {ok:true,say:''};
  if(!bot)return {ok:false,say:'Not started: only the owner wallet can start trading. Sign in with your wallet, then press Start.'};
  return {ok:false,say:'Not started: the bot is on, so Start would trade real USDC. Sign in with the owner wallet to start it. No order sent.'};
}
// The bot's swap asks Jupiter for the Metis router only (the one Jupiter program on the signing list). Other routers are
// left out of the request, so a normal answer is never refused for naming one of them.
export const ONLY_METIS='jupiterz,dflow,okx';
export function nextBot({bot,armedOk,gate,owner,ack,open}){
  if(bot&&open)return {bot:true,say:'Bot stays on: a real order or position is open. It is managed until it is closed.'};
  if(bot)return {bot:false,say:'Paper mode. The bot sends no order.'};
  if(!armedOk)return {bot:false,say:'Bot stays off: the server is not armed (TRADING_MODE=live, BOT_WALLET_SECRET, JUPITER_API_KEY and OWNER_WALLET must be set). No order sent.'};
  if(owner!==true)return {bot:false,say:'Bot stays off: sign in with the owner wallet first. No order sent.'};
  if(!gate?.ok)return {bot:false,say:'Bot stays off: '+(gate?.reason??'the paper gate is closed')+'. No order sent.'};
  if(ack!==true)return {bot:false,say:'Bot stays off: tick "I read the risks and accept REAL USDC" first. No order sent.'};
  return {bot:true,say:'BOT armed with REAL USDC. Press start to trade (1 USDC a buy, one position, daily loss stop, kill switch). Press the switch again to go back to paper.'};
}
// Everything the desk shows about the bot, from the bot book and what the wallet reported. Never the paper numbers.
export function botView(b,{on,armed,address,funds,gate,env={}}){
  const l=b.log,sells=l.filter(f=>f.side==='sell');
  return {on:!!on,armed:!!armed,address:address??null,funds:funds??null,gate:gate?{ok:!!gate.ok,reason:gate.reason,closes:gate.closes}:null,
    kill:!!b.kill,halted:!!b.halted,daily:b.daily,spent:b.spent,
    pos:b.pos?{mint:b.pos.mint,qty:b.pos.qty,cost:b.pos.cost,price:b.pos.price,time:b.pos.time}:null,
    pending:b.pending?{side:b.pending.side,mint:b.pending.mint,signature:b.pending.signature,unsure:!!b.pending.unsure,at:b.pending.at}:null,
    closed:sells.length,wins:sells.filter(f=>f.pnl>0).length,losses:sells.filter(f=>f.pnl<0).length,
    net:Number(sells.reduce((s,f)=>s+(f.pnl||0),0).toFixed(6)),
    curve:sells.reduce((c,f)=>(c.push(Number((c[c.length-1]+(f.pnl||0)).toFixed(6))),c),[0]).slice(-100),
    log:l.slice(-20).reverse().map(f=>({time:f.time,side:f.side,mint:f.mint,qty:f.qty,usdc:f.usdc,price:f.price,fee:f.fee,pnl:f.pnl??null,reason:f.reason,signature:f.signature})),
    failed:(b.failed??[]).length};
}
