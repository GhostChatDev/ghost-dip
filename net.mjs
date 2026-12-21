// Network side of the live feed. Free sources only, no keys:
//  - PumpPortal wss://pumpportal.fun/api/data  subscribeNewToken (free)
//  - Solana public RPC websocket logsSubscribe (one subscription per watched coin) + getTransaction
// subscribeTokenTrade / subscribeAccountTrade on PumpPortal are metered and need a key and a funded wallet: NOT used.
import {backoff,parseNewToken,parseTrade} from './feed.mjs';

export const URLS={portal:'wss://pumpportal.fun/api/data',rpcWs:'wss://api.mainnet-beta.solana.com',rpcHttp:'https://api.mainnet-beta.solana.com'};

// One socket that reconnects forever with growing waits. Waits reset after a good open.
export function connect({url,WS=globalThis.WebSocket,wait=(f,d)=>setTimeout(f,d),rand=Math.random,onOpen,onMessage,onState}){
  let fails=0,sock=null,closed=false;
  const open=()=>{
    if(closed)return;
    sock=new WS(url);
    sock.onopen=()=>{fails=0;onState?.(true,'open');onOpen?.(sock);};
    sock.onmessage=e=>{try{onMessage?.(e.data);}catch{/* a bad message never stops the feed */}};
    sock.onerror=()=>{};
    sock.onclose=()=>{
      onState?.(false,'closed, retry '+(fails+1));
      if(closed)return;
      wait(open,backoff(fails++,rand));
    };
  };
  open();
  return {send:m=>{try{if(sock?.readyState===1)sock.send(JSON.stringify(m));}catch{}},close(){closed=true;try{sock?.close();}catch{}}};
}

// At most n calls per ms window (public RPC allows 40 per 10 s for one method; we stay below).
export function limiter(n=30,ms=10000,now=()=>Date.now()){
  const t=[];
  return ()=>{const x=now();while(t.length&&x-t[0]>=ms)t.shift();if(t.length>=n)return false;t.push(x);return true;};
}

// A log notice (signature) becomes one stored trade. Duplicate notices cost nothing; the limiter protects the RPC.
export async function tradeFromSignature(ctx,mint,signature){
  const {feed,fetchFn=fetch,onTrade,take=()=>true,sleep=ms=>new Promise(r=>setTimeout(r,ms)),http=URLS.rpcHttp}=ctx;
  if(!feed.claim(signature))return false;
  for(let i=0;i<3;i++){
    if(!take())return false;
    let tx=null;
    try{
      const res=await fetchFn(http,{method:'POST',headers:{'content-type':'application/json'},signal:AbortSignal.timeout(8000),
        body:JSON.stringify({jsonrpc:'2.0',id:1,method:'getTransaction',params:[signature,{encoding:'json',commitment:'confirmed',maxSupportedTransactionVersion:0}]})});
      if(!res.ok)return false;
      tx=(await res.json()).result;
    }catch{return false;}
    if(tx){const t=parseTrade(tx,mint);if(t&&feed.ingest(t)){onTrade?.(mint);return true;}return false;}
    await sleep(700); // the node may not have the transaction yet
  }
  return false;
}

// Starts both links. Returns {watch(held) , stop()}. watch() keeps logsSubscribe in step with feed.subs().
export function startFeed(feed,{onTrade,held=()=>null,urls=URLS,WS}={}){
  const take=limiter(),subs=new Map(),ids=new Map();let rpc=null,next=1;
  const portal=connect({url:urls.portal,WS,onState:(up,why)=>feed.setLink('portal',up,why),
    onOpen:s=>s.send(JSON.stringify({method:'subscribeNewToken'})),
    onMessage:raw=>{
      const t=parseNewToken(JSON.parse(raw));
      if(t){feed.addToken(t);sync();}else feed.touch();
    }});
  // Solana public RPC websocket: one logsSubscribe per watched coin. A trade notice only carries a signature.
  const reqs=new Map();           // request id -> mint (waiting for a subscription id)
  const bySub=new Map();          // subscription id -> mint
  function sync(){
    if(!rpc)return;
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
  rpc=connect({url:urls.rpcWs,WS,onState:(up,why)=>{feed.setLink('rpc',up,why);if(!up){subs.clear();reqs.clear();bySub.clear();}},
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
      if(!mint||!v||v.err||typeof v.signature!=='string')return;
      void tradeFromSignature({feed,onTrade,take},mint,v.signature);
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
