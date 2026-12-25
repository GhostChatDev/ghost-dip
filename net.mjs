// Network side of the live feed. Free sources only, no keys:
//  - PumpPortal wss://pumpportal.fun/api/data  subscribeNewToken (free)
//  - Solana public RPC websocket logsSubscribe (one subscription per watched coin) + getTransaction
// subscribeTokenTrade / subscribeAccountTrade on PumpPortal are metered and need a key and a funded wallet: NOT used.
import {backoff,parseNewToken,parseTrade,PRIO_CAP} from './feed.mjs';
import {parseLogs,PUMP_ID} from './pumplogs.mjs';
// Trades are read from the logsNotification itself (pumplogs.mjs): the feed never calls getTransaction, so the 429 refusals are gone.

export const URLS={portal:'wss://pumpportal.fun/api/data',rpcWs:'wss://api.mainnet-beta.solana.com',rpcHttp:'https://api.mainnet-beta.solana.com'};

// One socket that reconnects forever with growing waits. Waits reset after a good open; with `talks` only after a message, because a server
// that opens the link and then says nothing would be asked again every minute, for ever.
export function connect({url,WS=globalThis.WebSocket,wait=(f,d)=>setTimeout(f,d),rand=Math.random,onOpen,onMessage,onState,
  idleMs=0,talks=false,now=()=>Date.now(),every=(fn,ms)=>setInterval(fn,ms)}){
  let fails=0,sock=null,closed=false,lastAt=0;
  // A socket that sends nothing for idleMs (or never opens) is let go and a new one is started. Its onclose is not waited for: on a
  // dead link close() waits for an answer that never comes.
  const again=why=>{onState?.(false,why+', retry '+(fails+1));if(!closed)wait(open,backoff(fails++,rand));};
  const timer=idleMs>0?every(()=>{
    if(!sock||now()-lastAt<=idleMs)return;
    const dead=sock;sock=null;dead.onopen=dead.onmessage=dead.onclose=null;
    try{dead.close();}catch{}
    again('silent');
  },10000):null;
  const open=()=>{
    if(closed)return;
    lastAt=now();
    sock=new WS(url);
    sock.onopen=()=>{if(!talks)fails=0;lastAt=now();onState?.(true,'open');onOpen?.(sock);};
    sock.onmessage=e=>{lastAt=now();if(talks)fails=0;try{onMessage?.(e.data);}catch{/* a bad message never stops the feed */}};
    sock.onerror=()=>{};
    sock.onclose=()=>{sock=null;again('closed');};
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
        body:JSON.stringify({jsonrpc:'2.0',id:1,method:'getTransaction',params:[signature,{encoding:'json',commitment:'confirmed',maxSupportedTransactionVersion:1}]})});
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
// A trade the chain already lists can still be on its way to the app (the socket delivers a moment later, and two trades can
// arrive out of order). So the answer is read again for a few seconds before a coin is refused. A trade that is still missing
// when the wait ends is a real gap and is refused exactly as before: waiting never turns a missed sale into a "safe".
export const CONFIRM_GRACE_MS=2500,CONFIRM_WAIT_MS=500;
export async function confirmTrades(feed,mint,{fetchFn=fetch,http=URLS.rpcHttp,graceMs=CONFIRM_GRACE_MS,waitMs=CONFIRM_WAIT_MS,sleep=ms=>new Promise(r=>setTimeout(r,ms)),backfillMax=BACKFILL_MAX}={}){
  const curve=feed.curveOf(mint),born=feed.launchOf(mint);
  if(!curve||!born)return false;
  // A refusal or no answer says nothing about the coin: ask again within the same few seconds. Still no answer is a no.
  let list=null,used=0;const from=Date.now();
  for(;;){
    try{
      const res=await fetchFn(http,{method:'POST',headers:{'content-type':'application/json'},signal:AbortSignal.timeout(4000),
        body:JSON.stringify({jsonrpc:'2.0',id:1,method:'getSignaturesForAddress',params:[curve,{limit:1000,commitment:'confirmed'}]})});
      if(res.ok){list=(await res.json()).result;break;}
    }catch{}
    used+=waitMs;if(Math.max(used,Date.now()-from)>Math.min(graceMs,1500))return false; // by tries and by the clock: a server that hangs is not asked four times
    await sleep(waitMs);
  }
  if(!Array.isArray(list)||!list.some(x=>x?.signature===born))return false;
  // Read the feed after each wait: trades may have arrived meanwhile.
  const ok=()=>feed.headOf(mint)!==null&&list.every(x=>x.err||x.signature===born||feed.sawTx(mint,x.signature));
  for(let waited=0;;waited+=waitMs){
    if(ok())return true;
    if(waited+waitMs>graceMs)break;
    await sleep(waitMs);
  }
  // Trades that never arrived: read them from the chain, oldest first (a dropped connection, or a coin subscribed to a
  // moment after it launched). Still missing afterwards, or more than the limit, is a real gap: no paper buy.
  const missing=list.filter(x=>!x.err&&x.signature!==born&&!feed.sawTx(mint,x.signature)).map(x=>x.signature).reverse();
  if(!missing.length||missing.length>backfillMax)return false;
  await backfill(feed,mint,missing,{fetchFn,http});
  return ok();
}

// The most transactions read from the chain for one coin in one check. More missing than this is refused at once.
export const BACKFILL_MAX=8;
// A transaction the chain lists but the app never received. Each is read from the chain and fed in, oldest first, so the
// token count links again. Only a Pump trade event of this coin is accepted; anything else (no answer, a refusal, another
// kind of transaction) stops the fill, and the coin then stays unconfirmed.
export async function backfill(feed,mint,missing,{fetchFn=fetch,http=URLS.rpcHttp}={}){
  let done=0;
  for(const sig of missing){
    try{
      const res=await fetchFn(http,{method:'POST',headers:{'content-type':'application/json'},signal:AbortSignal.timeout(8000),
        body:JSON.stringify({jsonrpc:'2.0',id:1,method:'getTransaction',params:[sig,{encoding:'json',commitment:'confirmed',maxSupportedTransactionVersion:1}]})});
      if(!res.ok)return done;
      const meta=(await res.json()).result?.meta,logs=meta?.logMessages;
      const trades=Array.isArray(logs)?parseLogs(logs,sig).trades.filter(t=>t.mint===mint):[];
      // Read in full, and Pump was not even called: a plain transfer to the coin's account, not a trade. The token count must still link.
      if(!trades.length&&meta.err==null&&noTrade(logs)){feed.markTx(mint,sig);continue;}
      if(!trades.length)return done;
      for(const t of trades)if(feed.ingest(t))done++;
    }catch{return done;}
  }
  return done;
}

const noTrade=logs=>Array.isArray(logs)&&logs.length>0&&logs.every(l=>typeof l==='string'&&!/truncated/i.test(l)&&!l.includes(PUMP_ID));
// One round of repairs: the busiest coin with a missing trade is completed from the chain before the bot asks about it. Without this a
// single trade missed at the start made a coin "creator unknown" for good. One coin a round, the same coin at most every 5 s and 4 times in
// all, and a pause of 10 s after a refusal or no answer (that is not counted as a try). At most 20 transactions in 10 s: the free server allows
// 40, and the check before a buy needs the rest. last = the memory between the rounds. Returns the coin it worked on, or null.
// How many tokens of the coin the creator's wallet holds now, read from the chain. null = no answer. For the coin finder, when Jupiter does not answer.
export async function creatorTokens(mint,creator,{fetchFn=fetch,http=URLS.rpcHttp}={}){
  if(!creator)return null;
  try{
    const r=await fetchFn(http,{method:'POST',headers:{'content-type':'application/json'},signal:AbortSignal.timeout(4000),
      body:JSON.stringify({jsonrpc:'2.0',id:1,method:'getTokenAccountsByOwner',params:[creator,{mint},{encoding:'jsonParsed',commitment:'confirmed'}]})});
    const list=r.ok?(await r.json())?.result?.value:null;if(!Array.isArray(list))return null;
    const sum=list.reduce((n,x)=>{const a=x?.account?.data?.parsed?.info?.tokenAmount;return n+(typeof a?.uiAmountString==='string'&&a.uiAmountString?Number(a.uiAmountString):typeof a?.uiAmount==='number'?a.uiAmount:NaN);},0);
    return Number.isFinite(sum)?sum:null;
  }catch{return null;}
}
export async function repairGaps(feed,{last,fetchFn=fetch,...opts}={}){
  const now=Date.now();
  const reads=last.reads=(last.reads??[]).filter(x=>now-x<10000);
  if(last.get('')>now||reads.length>20-BACKFILL_MAX)return null;
  const mint=feed.gaps(now).find(m=>{const l=last.get(m);return !l||(l.n<4&&now-l.at>=5000);});
  if(!mint)return null;
  const n=(last.get(mint)?.n??0)+1;last.delete(mint);last.set(mint,{n,at:now});
  while(last.size>500)last.delete([...last.keys()].find(k=>k!==''));
  let refused=false;
  await confirmTrades(feed,mint,{graceMs:0,...opts,fetchFn:async(u,o)=>{
    if(o.body.includes('"getTransaction"'))reads.push(Date.now());
    try{const r=await fetchFn(u,o);if(!r.ok)refused=true;return r;}catch(e){refused=true;throw e;}
  }});
  if(refused){last.set('',Date.now()+10000);last.set(mint,{n:n-1,at:now});}
  return mint;
}

// Starts both links. Returns {watch(held) , stop()}. watch() keeps logsSubscribe in step with feed.subs().
// held = the coin of the trading book: it takes the first of the watch slots. also = coins of the other paper books: they are watched on
// top of those slots, so they never push out a coin the bot looks at, and each book keeps a live price to sell at.
// extra() = coins worth watching on top (practice data, gather.mjs). They come last, at most EXTRA of them, and they never cost the bot a place of its
// own: when the server refuses a watch, they go first. A followed coin that rose out of the buy range trades a lot, so it would win one of the
// bot's own places by itself: it stands on an extra place instead. So do the
// coins of apart() (the second paper account).
const EXTRA=10;
// thin() = the paper bot runs. A few coins can flood the free link with messages that are no trades (failed ones, trading robots): 3 coins of 24
// made 89% of all messages, and then every price came 5 to 10 seconds late, too old to buy or to sell in time. So when the trades of the last
// 10 seconds arrived late, the noisiest coin that hardly trades is let go for 5 minutes, one at a time. Never a coin that a book holds, and
// never one with more than 5 trades in that time: a hot coin draws many failed messages too.
const LOOK_MS=10000,LATE_MS=3000,NOISE=100,TRADES=5,MUTE_MS=300000,SETTLE_MS=20000;
export function startFeed(feed,{onTrade,held=()=>null,also=()=>[],extra=()=>[],apart=()=>[],thin=()=>false,urls=URLS,WS,wait,rand}={}){
  const subs=new Map();let rpc=null,next=1,room=EXTRA,more=new Set(),above=new Set(),cut=0; // cut = the first request sent after the extra places were given up
  let rpcUp=false;
  const muted=new Map();let look=0,rest=0,heard=new Map(),delays=[]; // muted: mint -> until when. heard: mint -> [messages, trades] since look (0 = start again)
  function hear(mint,trades){
    if(!thin())return;
    const now=Date.now(),took=now-look;if(!look||took<0){look=now;heard=new Map();delays=[];}
    else if(took>=LOOK_MS&&(delays.length>=10||took>=60000)){ // hardly any trades: collect longer, at most a minute
      const l=delays.sort((a,b)=>a-b),mid=l.length>=3?l[l.length>>1]:null,mine=[held(),...also()],per=took/LOOK_MS;if(mid!==null)feed.setLag?.(mid);
      const worst=[...heard].filter(([m,[n,k]])=>n>=NOISE*per&&k<=TRADES*per&&!mine.includes(m)).sort((a,b)=>b[1][0]-a[1][0])[0];
      if(mid>LATE_MS&&worst&&!(now-rest<SETTLE_MS&&now>=rest)){muted.set(worst[0],now+MUTE_MS);rest=now;sync();} // rest: what was already on its way still comes in late
      look=now;heard=new Map();delays=[];
    }
    for(const t of trades)delays.push(now-t.time);
    if(mint){const h=heard.get(mint)??[0,0];h[0]++;h[1]+=trades.length;heard.set(mint,h);} // no mint: a message of a watch that is closed
  }
  // The new-token stream is busy, but a silent one means a dead link: close it after 60 s without a message.
  const portal=connect({url:urls.portal,WS,wait,rand,idleMs:60000,talks:true,onState:(up,why)=>feed.setLink('portal',up,why),
    onOpen:s=>s.send(JSON.stringify({method:'subscribeNewToken'})),
    onMessage:raw=>{
      const t=parseNewToken(JSON.parse(raw));
      if(t){feed.addToken(t);sync();}else feed.touch();
    }});
  // Solana public RPC websocket: one logsSubscribe per watched coin. A trade notice only carries a signature.
  const reqs=new Map();           // request id -> mint (waiting for a subscription id)
  const bySub=new Map();          // subscription id -> mint
  function sync(){
    feed.setHeld?.(held(),also());
    if(!rpc||!rpcUp)return; // never record a watch while the link is down: it would be skipped after the reconnect
    if(!thin())muted.clear();
    for(const [m,t] of muted)if(!(t>Date.now()&&t-Date.now()<=MUTE_MS))muted.delete(m);
    const alone=apart(),quiet=new Set(muted.keys()),wish=room?[...alone,...extra()].filter(m=>!quiet.has(m)):[],mine=[held(),...also()],over=new Set(wish.filter(m=>!mine.includes(m)&&(alone.includes(m)||feed.quote(m)?.cap>PRIO_CAP.max*(above.has(m)?.7:1))).slice(0,room));above=over; // .7: a coin that moves around the limit does not change places each time
    const want=new Set([...(held()?[held()]:[]),...also(),...feed.subs(held(),new Set([...over,...quiet]))]); // held coins first: a server may refuse the last ones
    more=new Set([...over,...wish].filter(m=>!want.has(m)).slice(0,room));for(const m of more)want.add(m);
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
  rpc=connect({url:urls.rpcWs,WS,idleMs:60000,wait,rand,onState:(up,why)=>{rpcUp=up;feed.setLink('rpc',up,why);if(!up){subs.clear();reqs.clear();bySub.clear();look=0;}},
    onOpen:()=>{feed.limitSubs?.(null);room=EXTRA;cut=0;sync();},
    onMessage:raw=>{
      const m=JSON.parse(raw);
      if(m.id!=null&&reqs.has(m.id)){
        const mint=reqs.get(m.id);reqs.delete(m.id);
        if(Number.isInteger(m.result)){
          const s=subs.get(mint);
          if(s&&s.subId==null){s.subId=m.result;bySub.set(m.result,mint);}
          else rpc.send({jsonrpc:'2.0',id:next++,method:'logsUnsubscribe',params:[m.result]}); // the coin lost its place before the server answered: close the watch, or they pile up
        }
        else{
          if(subs.get(mint)?.subId==null)subs.delete(mint); // it may have a watch from an earlier question
          if(m.error){if(more.size){room=0;cut=next;sync();}else if(m.id>=cut)feed.limitSubs?.(bySub.size-also().length);} // the other refusals of the same batch say nothing about the bot's own places
        }
        return;
      }
      if(m.method!=='logsNotification')return;
      const mint=bySub.get(m.params?.subscription),v=m.params?.result?.value;
      feed.touch();
      if(!v||v.err||typeof v.signature!=='string'){hear(mint,[]);return;}
      // The trade is in the logs: Pump prints a TradeEvent. Only events printed by the Pump program count, the mint is the one
      // inside the event (not the coin we subscribed to), and each event is keyed by signature + position.
      const {trades,refused}=parseLogs(v.logs,v.signature);hear(mint,trades);
      for(const r of refused)feed.refuse?.(r);
      for(const t of trades){
        if(feed.ingest(t))onTrade?.(t.mint);
        else feed.refuse?.('duplicate or out of range');
      }
    }});
  return {sync,watching:()=>new Set(bySub.values()),stop(){portal.close();rpc.close();}}; // watching = the coins the server said yes to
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
