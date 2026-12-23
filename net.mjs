// Network side of the live feed. Free sources only, no keys:
//  - PumpPortal wss://pumpportal.fun/api/data  subscribeNewToken (free)
//  - Solana public RPC websocket logsSubscribe (one subscription per watched coin) + getTransaction
// subscribeTokenTrade / subscribeAccountTrade on PumpPortal are metered and need a key and a funded wallet: NOT used.
import {backoff,parseNewToken,parseTrade} from './feed.mjs';
import {parseLogs} from './pumplogs.mjs';
// Trades are read from the logsNotification itself (pumplogs.mjs): the feed never calls getTransaction, so the 429 refusals are gone.

export const URLS={portal:'wss://pumpportal.fun/api/data',rpcWs:'wss://api.mainnet-beta.solana.com',rpcHttp:'https://api.mainnet-beta.solana.com'};

// One socket that reconnects forever with growing waits. Waits reset after a good open.
export function connect({url,WS=globalThis.WebSocket,wait=(f,d)=>setTimeout(f,d),rand=Math.random,onOpen,onMessage,onState,
  idleMs=0,now=()=>Date.now(),every=(fn,ms)=>setInterval(fn,ms)}){
  let fails=0,sock=null,closed=false,lastAt=0;
  // A socket that sends nothing for idleMs is closed, so the normal reconnect code starts a new one.
  const timer=idleMs>0?every(()=>{if(sock&&sock.readyState===1&&now()-lastAt>idleMs){try{sock.close();}catch{}}},10000):null;
  const open=()=>{
    if(closed)return;
    lastAt=now();
    sock=new WS(url);
    sock.onopen=()=>{fails=0;lastAt=now();onState?.(true,'open');onOpen?.(sock);};
    sock.onmessage=e=>{lastAt=now();try{onMessage?.(e.data);}catch{/* a bad message never stops the feed */}};
    sock.onerror=()=>{};
    sock.onclose=()=>{
      onState?.(false,'closed, retry '+(fails+1));
      if(closed)return;
      wait(open,backoff(fails++,rand));
    };
  };
  open();
  return {send:m=>{try{if(sock?.readyState===1)sock.send(JSON.stringify(m));}catch{}},close(){closed=true;if(timer)clearInterval(timer);try{sock?.close();}catch{}}};
}

// At most n calls per ms window (public RPC allows 40 per 10 s for one method; we stay below).
export function limiter(n=30,ms=10000,now=()=>Date.now()){
  const t=[];
  return ()=>{const x=now();while(t.length&&x-t[0]>=ms)t.shift();if(t.length>=n)return false;t.push(x);return true;};
}

// NOT USED BY THE FEED ANY MORE: tradeFromSignature, drain and limiter asked the RPC for getTransaction, which the free public RPC
// refuses almost every time (429). They stay only because older tests import them; startFeed below does not call them.
// A log notice (signature) becomes one stored trade. Duplicate notices cost nothing; the limiter protects the RPC.
// Returns true (stored), false (done, nothing to store), 'limited' (over the lookup budget: nothing was claimed, try later)
// or 'retry' (a failed lookup: the signature is released so it can be tried again).
export async function tradeFromSignature(ctx,mint,signature){
  const {feed,fetchFn=fetch,onTrade,take=()=>true,sleep=ms=>new Promise(r=>setTimeout(r,ms)),http=URLS.rpcHttp}=ctx;
  if(feed.has(signature))return false;
  if(!take(mint))return 'limited';
  if(!feed.claim(signature))return false;
  const fail=r=>{feed.unclaim(signature);return r;};
  for(let i=0;i<3;i++){
    if(i&&!take(mint))return fail('limited');
    let tx=null;
    try{
      const res=await fetchFn(http,{method:'POST',headers:{'content-type':'application/json'},signal:AbortSignal.timeout(8000),
        body:JSON.stringify({jsonrpc:'2.0',id:1,method:'getTransaction',params:[signature,{encoding:'json',commitment:'confirmed',maxSupportedTransactionVersion:0}]})});
      if(!res.ok)return fail('retry');
      tx=(await res.json()).result;
    }catch{return fail('retry');}
    if(tx){const t=parseTrade(tx,mint,feed.curveOf?.(mint));if(t&&feed.ingest(t)){onTrade?.(mint);return true;}return false;}
    await sleep(700); // the node may not have the transaction yet
  }
  return fail('retry');
}

// Notices wait in a small queue. The held coin is looked up first; limited or failed lookups stay queued
// (up to 3 tries, 30 s old at most, 200 items) instead of being lost.
export async function drain(ctx,queue,heldMint=null,now=()=>Date.now()){
  // Held coin first, then newest first: a fresh trade is worth more than a 20 s old one (old ones expire after 30 s).
  queue.sort((a,b)=>(b.mint===heldMint)-(a.mint===heldMint)||b.at-a.at);
  const items=queue.splice(0).filter(i=>now()-i.at<30000);
  const keep=[];
  await Promise.all(items.map(async it=>{
    const r=await tradeFromSignature(ctx,it.mint,it.sig);
    if(r==='limited')keep.push(it);else if(r==='retry'&&++it.tries<3)keep.push(it);
  }));
  queue.push(...keep.sort((a,b)=>b.at-a.at).slice(0,200));
}

// A count of tokens cannot show a sale and a buy that cancel out, so compare the transactions themselves: every successful
// transaction that touched the coin's curve account, back to the launch, must be one the feed saw. Any doubt (no list,
// launch not in it, more than 1000, one unknown transaction) is "not confirmed", so there is no paper buy.
export async function confirmTrades(feed,mint,{fetchFn=fetch,http=URLS.rpcHttp}={}){
  const curve=feed.curveOf(mint),born=feed.launchOf(mint);
  if(!curve||!born||feed.headOf(mint)===null)return false;
  try{
    const res=await fetchFn(http,{method:'POST',headers:{'content-type':'application/json'},signal:AbortSignal.timeout(8000),
      body:JSON.stringify({jsonrpc:'2.0',id:1,method:'getSignaturesForAddress',params:[curve,{limit:1000,commitment:'confirmed'}]})});
    if(!res.ok)return false;
    const list=(await res.json()).result;
    // Read the feed after the wait: trades may have arrived meanwhile.
    return list.some(x=>x.signature===born)&&feed.headOf(mint)!==null&&
      list.every(x=>x.err||x.signature===born||feed.sawTx(mint,x.signature));
  }catch{return false;}
}

// Starts both links. Returns {watch(held) , stop()}. watch() keeps logsSubscribe in step with feed.subs().
export function startFeed(feed,{onTrade,held=()=>null,urls=URLS,WS,wait,rand}={}){
  const subs=new Map();let rpc=null,next=1;
  let rpcUp=false;
  // The new-token stream is busy, but a silent one means a dead link: close it after 60 s without a message.
  const portal=connect({url:urls.portal,WS,wait,rand,idleMs:60000,onState:(up,why)=>feed.setLink('portal',up,why),
    onOpen:s=>s.send(JSON.stringify({method:'subscribeNewToken'})),
    onMessage:raw=>{
      const t=parseNewToken(JSON.parse(raw));
      if(t){feed.addToken(t);sync();}else feed.touch();
    }});
  // Solana public RPC websocket: one logsSubscribe per watched coin. A trade notice only carries a signature.
  const reqs=new Map();           // request id -> mint (waiting for a subscription id)
  const bySub=new Map();          // subscription id -> mint
  function sync(){
    feed.setHeld?.(held());
    if(!rpc||!rpcUp)return; // never record a watch while the link is down: it would be skipped after the reconnect
    const want=new Set(feed.subs(held()));
    for(const [m,s] of subs){
      if(want.has(m))continue;
      if(s.subId!=null){rpc.send({jsonrpc:'2.0',id:next++,method:'logsUnsubscribe',params:[s.subId]});bySub.delete(s.subId);}
      subs.delete(m);
    }
    for(const m of want){
      if(subs.has(m))continue;
      const id=next++;subs.set(m,{subId:null});reqs.set(id,m);
      rpc.send({jsonrpc:'2.0',id,method:'logsSubscribe',params:[{mentions:[m]},{commitment:'confirmed'}]});
    }
  }
  rpc=connect({url:urls.rpcWs,WS,wait,rand,onState:(up,why)=>{rpcUp=up;feed.setLink('rpc',up,why);if(!up){subs.clear();reqs.clear();bySub.clear();}},
    onOpen:()=>sync(),
    onMessage:raw=>{
      const m=JSON.parse(raw);
      if(m.id!=null&&reqs.has(m.id)){
        const mint=reqs.get(m.id);reqs.delete(m.id);
        if(Number.isInteger(m.result)){const s=subs.get(mint);if(s){s.subId=m.result;bySub.set(m.result,mint);}}
        else subs.delete(mint);
        return;
      }
      if(m.method!=='logsNotification')return;
      const mint=bySub.get(m.params?.subscription),v=m.params?.result?.value;
      feed.touch();
      if(!v||v.err||typeof v.signature!=='string')return;
      // The trade is in the logs: Pump prints a TradeEvent. Only events printed by the Pump program count, the mint is the one
      // inside the event (not the coin we subscribed to), and each event is keyed by signature + position.
      const {trades,refused}=parseLogs(v.logs,v.signature);
      for(const r of refused)feed.refuse?.(r);
      for(const t of trades){
        if(feed.ingest(t))onTrade?.(t.mint);
        else feed.refuse?.('duplicate or out of range');
      }
    }});
  return {sync,stop(){portal.close();rpc.close();}};
}

// SOL price in USD from DEX Screener (free). The feed cannot turn SOL prices into dollars without it.
export async function refreshSolUsd(feed,fetchFn=fetch){
  try{
    const res=await fetchFn('https://api.dexscreener.com/tokens/v1/solana/So11111111111111111111111111111111111111112',{signal:AbortSignal.timeout(8000)});
    if(!res.ok)return false;
    const rows=await res.json();
    const best=rows.filter(r=>r.quoteToken?.symbol==='USDC'||r.quoteToken?.symbol==='USDT').sort((a,b)=>(b.liquidity?.usd||0)-(a.liquidity?.usd||0))[0];
    const p=Number(best?.priceUsd);
    if(!(p>20&&p<2000))return false;
    feed.setSolUsd(p);return true;
  }catch{return false;}
}

// DEX Screener paid orders for one coin (free, 60 per minute). 'yes' = at least one approved, processing or on-hold order.
// Anything that is not a clear list is 'unknown': never shown as "no" and never as "safe".
export function paidStatus(list){
  if(!Array.isArray(list))return 'unknown';
  return list.some(o=>o&&['approved','processing','on-hold'].includes(o.status))?'yes':'no';
}

// Check the paid status of coins that are unknown or were checked more than 10 minutes ago. At most `limit` per call:
// the runner calls this once every 3 s (20 a minute), well under DEX Screener's 60 a minute.
export async function refreshPaid(feed,mints,{fetchFn=fetch,limit=1,now=()=>Date.now()}={}){
  // Unknown coins, oldest check first, and not again within a minute: one failing coin cannot starve the others.
  const todo=feed.coins(now()).filter(c=>mints.includes(c.mint)&&c.paid==='unknown'&&now()-c.paidAt>=60000)
    .sort((a,b)=>a.paidAt-b.paidAt).slice(0,limit);
  let done=0;
  for(const c of todo){
    feed.setPaid(c.mint,'unknown');                 // marks the attempt, so a failure waits a minute too
    try{
      const res=await fetchFn('https://api.dexscreener.com/orders/v1/solana/'+c.mint,{signal:AbortSignal.timeout(8000)});
      if(!res.ok)continue;
      feed.setPaid(c.mint,paidStatus(await res.json()));done++;
    }catch{/* stays unknown and is tried again in a minute */}
  }
  return done;
}
