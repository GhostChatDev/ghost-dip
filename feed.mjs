// Live trade tape for Pump.fun coins. Pure data code: no network here (net.mjs does that), so tests use fake data.
import {address} from './strategy.mjs';

export const FEED={maxSigs:5000,maxTrades:300,maxMints:200,maxSubs:12,windowMs:300000,maxAgeMs:600000,liveMs:30000,supply:1e9};

// Wait before reconnect n (0,1,2..): 1 s, 2 s, 4 s ... capped at 30 s, with a little jitter.
export const backoff=(n,rand=Math.random)=>Math.min(30000,Math.round(1000*2**Math.min(n,10)*(0.5+rand())));

// PumpPortal subscribeNewToken message (free stream). Anything else is ignored.
export function parseNewToken(m){
  if(!m||m.txType!=='create'||!address(m.mint))return null;
  return {mint:m.mint,curve:address(m.bondingCurve)?m.bondingCurve:null,creator:address(m.traderPublicKey)?m.traderPublicKey:null};
}

// One trade from a Solana transaction (getTransaction JSON). The fee payer is the trader.
// Side and token size come from the trader's token balance change; SOL size from its SOL change plus the fee.
export function parseTrade(tx,mint){
  const meta=tx?.meta;
  if(!meta||meta.err)return null;
  const keys=tx.transaction?.message?.accountKeys?.map(k=>typeof k==='string'?k:k.pubkey);
  const wallet=keys?.[0],sig=tx.transaction?.signatures?.[0];
  if(!address(wallet)||!address(sig&&sig.slice(0,44)))return null;
  const bal=list=>Number((list||[]).find(t=>t.mint===mint&&t.owner===wallet)?.uiTokenAmount?.uiAmount)||0;
  const tokens=bal(meta.postTokenBalances)-bal(meta.preTokenBalances);
  const lamports=(meta.postBalances?.[0]-meta.preBalances?.[0])+(meta.fee||0);
  if(!tokens||!Number.isFinite(lamports))return null;
  const side=tokens>0?'buy':'sell',sol=Math.abs(lamports)/1e9;
  if(!(sol>0))return null;
  const time=tx.blockTime?tx.blockTime*1000:Date.now();
  return {sig,mint,wallet,side,sol,tokens:Math.abs(tokens),price:sol/Math.abs(tokens),time};
}

// Feed quote when it is fresh (5 s or less); otherwise the DEX Screener row (the backup) when there is one.
// So a dead feed never hides a crash that DEX Screener already shows.
export function mergeRows(feedQuotes,dexRows,now=Date.now(),maxAge=5000){
  const dex=new Map(dexRows.map(r=>[r.mint,r]));
  const out=[],used=new Set();
  for(const q of feedQuotes){
    used.add(q.mint);
    out.push(now-q.priceAt<=maxAge||!dex.has(q.mint)?q:dex.get(q.mint));
  }
  for(const r of dexRows)if(!used.has(r.mint))out.push(r);
  return out;
}

export function createFeed({max=FEED}={}){
  const sigs=new Set(),noticed=new Set(),mints=new Map();
  let solUsd=null,lastMsgAt=0,lastTradeAt=0;
  const link={portal:{up:false,why:'not connected'},rpc:{up:false,why:'not connected'}};
  const rem=(set,cap)=>{while(set.size>cap)set.delete(set.values().next().value);};
  const slot=m=>{
    if(!mints.has(m))mints.set(m,{mint:m,curve:null,creator:null,created:Date.now(),trades:[],lastTrade:0});
    while(mints.size>max.maxMints)mints.delete(mints.keys().next().value);
    return mints.get(m);
  };
  const recent=(t,ms,now=Date.now())=>t.filter(x=>now-x.time<=ms);
  return {
    addToken(t){const s=slot(t.mint);s.curve=t.curve??s.curve;s.creator=t.creator??s.creator;if(t.prio)s.prio=Date.now();this.touch();},
    ingest(t){
      const now=Date.now();
      if(!t||!address(t.mint)||!(t.sol>0)||!(t.price>0)||!(t.tokens>0)||!['buy','sell'].includes(t.side)||
        typeof t.sig!=='string'||!address(t.wallet)||!Number.isFinite(t.time)||t.time>now+2000||now-t.time>max.maxAgeMs)return false;
      if(sigs.has(t.sig))return false;
      sigs.add(t.sig);rem(sigs,max.maxSigs);
      const s=slot(t.mint);
      s.trades.push({sig:t.sig,wallet:t.wallet,side:t.side,sol:t.sol,tokens:t.tokens,price:t.price,time:t.time});
      s.trades=s.trades.slice(-max.maxTrades);s.lastTrade=Math.max(s.lastTrade,t.time);
      lastTradeAt=now;lastMsgAt=now;return true;
    },
    claim(sig){if(noticed.has(sig))return false;noticed.add(sig);rem(noticed,max.maxSigs);return true;},
    has(sig){return noticed.has(sig)||sigs.has(sig);},
    unclaim(sig){noticed.delete(sig);}, // a lookup that failed may be tried again
    trades(m){return [...(mints.get(m)?.trades||[])];},
    // Mints to subscribe to: held coin first, then the most recently active, then the newest. Never more than maxSubs.
    subs(held=null){
      // Coins that traded in the last 2 minutes keep their slot. A quarter of the slots are for discovery:
      // the newest coins fill those, so new launches never push out a coin that is being traded.
      const n=max.maxSubs,now=Date.now(),reserve=Math.floor(n/4);
      const all=[...mints.values()].filter(s=>s.mint!==held);
      const active=all.filter(s=>now-s.lastTrade<120000).sort((a,b)=>b.lastTrade-a.lastTrade);
      const fresh=all.filter(s=>now-s.lastTrade>=120000).sort((a,b)=>Math.max(b.created,b.prio||0)-Math.max(a.created,a.prio||0));
      const out=held&&mints.has(held)?[held]:[];
      out.push(...active.slice(0,Math.max(0,n-out.length-reserve)).map(s=>s.mint));
      out.push(...fresh.slice(0,Math.max(0,n-out.length)).map(s=>s.mint));
      out.push(...active.map(s=>s.mint).filter(m=>!out.includes(m)));
      return out.slice(0,n);
    },
    setSolUsd(v){if(Number.isFinite(v)&&v>0)solUsd=v;},
    // Quote built only from trades we saw. priceAt is the time of the newest trade: the real price age.
    quote(m,now=Date.now()){
      const s=mints.get(m),t=s?recent(s.trades,max.windowMs,now):[];
      if(!t.length||!solUsd)return null;
      const last=t[t.length-1],price=last.price*solUsd;
      const buys=t.filter(x=>x.side==='buy'),sells=t.length-buys.length;
      return {mint:m,price,native:last.price,cap:price*max.supply,at:now,fetchedAt:now,priceAt:last.time,dex:'pumpfun',source:'feed',
        buys:buys.length,sells,volume:t.reduce((a,x)=>a+x.sol,0)*solUsd,change:(last.price/t[0].price-1)*100,liq:0};
    },
    quotes(now=Date.now()){return [...mints.keys()].map(m=>this.quote(m,now)).filter(Boolean);},
    setLink(name,up,why=''){link[name]={up,why};},
    touch(){lastMsgAt=Date.now();},
    stats(){return {mints:mints.size,sigs:sigs.size};},
    status(now=Date.now()){
      const up=link.portal.up&&link.rpc.up&&now-lastMsgAt<max.liveMs;
      return {up,portal:link.portal,rpc:link.rpc,lastMsgAt,lastTradeAt,mints:mints.size,sigs:sigs.size,solUsd};
    }
  };
}
