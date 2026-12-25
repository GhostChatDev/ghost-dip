// Live trade tape for Pump.fun coins. Pure data code: no network here (net.mjs does that), so tests use fake data.
import {address} from './strategy.mjs';
import {inZone} from './zone.mjs';

export const PRIO_MS=60000;                 // a priority mark lasts one minute unless the loop renews it
export const PRIO_CAP={min:6000,max:15000}; // DEX Screener coins in this market-cap range are added with priority
export const FEED={maxSigs:5000,maxTrades:300,maxMints:200,maxSubs:12,windowMs:300000,maxAgeMs:600000,maxBirths:8000,liveMs:30000,supply:1e9,paidMs:600000};
export const WATCH=24; // coins the paper bot watches at once, the coin it holds is one of them. Without this number (and for real money) it is maxSubs
export const KEPT_MS=45000,HOT_MS=30000; // how long the proof about the creator (setKept) and a mark as busy (setHot) hold
export const REPAIR={minCap:4000,maxCap:20000,minBuys:8}; // which coins with a missing trade are repaired from the chain

// Wait before reconnect n (0,1,2..): 1 s, 2 s, 4 s ... capped at 30 s, with a little jitter.
export const backoff=(n,rand=Math.random)=>Math.min(30000,Math.round(1000*2**Math.min(n,10)*(0.5+rand())));

// "Name (SYMBOL)" as its maker typed it: untrusted text, on one line and cut short. Only the AI's web research reads it.
export function coinName(name,symbol){
  const clean=(x,n)=>typeof x==='string'?x.replace(/[\p{C}\s]+/gu,' ').trim().slice(0,n).trim():'',a=clean(name,40),b=clean(symbol,14);
  return a?a+(b&&b!==a?' ('+b+')':''):b||undefined;
}
// PumpPortal subscribeNewToken message (free stream). Anything else is ignored.
export function parseNewToken(m){
  if(!m||m.txType!=='create'||!address(m.mint))return null;
  const name=coinName(m.name,m.symbol),curve=m.bondingCurveKey??m.bondingCurve; // PumpPortal sends bondingCurveKey
  return {mint:m.mint,curve:address(curve)?curve:null,...(typeof m.signature==='string'?{sig:m.signature}:{}),...(name?{name}:{}), // sig = the launch transaction
    ...(typeof m.initialBuy==='number'&&m.initialBuy>=0&&m.initialBuy<=1e12?{bought:m.initialBuy}:{}), // tokens the creator bought in it
    creator:address(m.traderPublicKey)?m.traderPublicKey:null,
    reserve:m.vTokensInBondingCurve>0?m.vTokensInBondingCurve:null}; // tokens left right after the launch buy
}

// One trade from a Solana transaction (getTransaction JSON). The fee payer is the trader.
// Side and token size come from the trader's token balance change; SOL size from its SOL change plus the fee.
// If the coin's bonding-curve account is known and in the transaction, the SOL size is that account's balance change:
// rent, tips and other transfers paid by the trader are then not counted as trade money. Otherwise it falls back to the
// trader's own SOL change (approx:true), which can be off by rent and tips.
export function parseTrade(tx,mint,curve=null){
  const meta=tx?.meta;
  if(!meta||meta.err)return null;
  const keys=tx.transaction?.message?.accountKeys?.map(k=>typeof k==='string'?k:k.pubkey);
  const wallet=keys?.[0],sig=tx.transaction?.signatures?.[0];
  if(!address(wallet)||!address(sig&&sig.slice(0,44)))return null;
  const bal=list=>Number((list||[]).find(t=>t.mint===mint&&t.owner===wallet)?.uiTokenAmount?.uiAmount)||0;
  const tokens=bal(meta.postTokenBalances)-bal(meta.preTokenBalances);
  const ci=curve?keys.indexOf(curve):-1,approx=!(ci>0);
  const lamports=approx?(meta.postBalances?.[0]-meta.preBalances?.[0])+(meta.fee||0):meta.postBalances?.[ci]-meta.preBalances?.[ci];
  if(!tokens||!Number.isFinite(lamports))return null;
  const side=tokens>0?'buy':'sell',sol=Math.abs(lamports)/1e9;
  if(!(sol>0))return null;
  const time=tx.blockTime?tx.blockTime*1000:Date.now();
  return {sig,mint,wallet,side,sol,tokens:Math.abs(tokens),price:sol/Math.abs(tokens),time,approx};
}

// Paper entry options. Paper buys always need a fresh (5 s) feed price; with the feed off or down there are no new buys.
export const entryOpts=(live,feedStatus)=>live?{}:{fresh:true,feedDown:!feedStatus?.up};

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
  const sigs=new Set(),noticed=new Set(),mints=new Map(),paid=new Map();
  let solUsd=null,lastMsgAt=0,lastTradeAt=0;
  const refusals=new Map(); // why an event was not stored: reason -> count (shown by feed-check.mjs)
  const link={portal:{up:false,why:'not connected'},rpc:{up:false,why:'not connected'}};
  let quietFrom=0; // the last new coin, or when the link first opened
  let lag=null;
  const births=new Map(); // launch messages, kept longer than the coins themselves: mint -> {at,creator,curve,born,name,bought,sold,kept}
  let slots=Infinity,most=()=>max.maxSubs;
  let heldMint=null,alsoHeld=[]; // the paper book's coin, and the coins of the other paper books
  // Proof that no trade is missing: every trade says how many tokens are left after it, so the trades we saw must link,
  // one to the next, back to the number at launch. Arrival order does not matter; a hole leaves a trade unlinked.
  const near=(a,b)=>Math.abs(a-b)<0.01;
  const link1=(s,t)=>{
    if(!s.head)return;
    if(!(t.reserve>0)){s.head=null;return;}
    if(t.side==='buy'&&t.wallet===s.creator&&near(t.reserve,s.launch))return; // the launch buy, already in the number
    s.loose.push({pre:t.side==='buy'?t.reserve+t.tokens:t.reserve-t.tokens,post:t.reserve});
    for(let i=0;i<s.loose.length;)
      if(near(s.loose[i].pre,s.head)){s.head=s.loose[i].post;s.linked++;s.loose.splice(i,1);i=0;}else i++;
    s.holeAt=s.loose.length?s.holeAt||Date.now():0; // since when a trade is missing
    if(s.loose.length>max.maxTrades)s.head=null; // a hole that never fills
  };
  const complete=s=>!!s.head&&s.linked>0&&!s.loose.length;
  const rem=(set,cap)=>{while(set.size>cap)set.delete(set.values().next().value);};
  // A launch counts like a trade for two minutes. Without that a new coin was the first to go once 200 coins had traded, and its creator was unknown.
  // When full, forget the least useful coin: never the held one, never the one being added; coins with no recent
  // trade go first (oldest first), then the coin whose last trade is oldest.
  // A coin the runner marked as priority in the last minute (DEX Screener $6k-15k) sits above brand-new coins with no trades.
  const isPrio=(s,now)=>s.prio&&now-s.prio<PRIO_MS;
  const isHot=(s,now)=>s.hot&&now-s.hot<HOT_MS;
  const keepScore=(s,now)=>isHot(s,now)?2e15:s.lastTrade>now-max.maxAgeMs?1e15+s.lastTrade:s.launch&&now-s.created<120000?1e15+s.created:isPrio(s,now)?1e14+s.prio:s.created;
  const slot=m=>{
    if(!mints.has(m)){
      const b=births.get(m); // a coin that was let go and comes back: who made it is still known, and that the creator sold. Its trades are not
      mints.set(m,{mint:m,curve:b?.curve??null,creator:b?.creator??null,created:Date.now(),trades:[],lastTrade:0,...(b?{born:b.born,name:b.name}:{}),...(b?.launch?{launch:b.launch,head:b.launch,loose:[],linked:0}:{}),...(b?.sold?{creatorSold:true}:{})});
    }
    while(mints.size>max.maxMints){
      let victim=null,low=Infinity;const now=Date.now();
      for(const s of mints.values()){
        if(s.mint===m||s.mint===heldMint||alsoHeld.includes(s.mint))continue;
        const k=keepScore(s,now);if(k<low){low=k;victim=s.mint;}
      }
      if(victim===null)break;
      mints.delete(victim);
    }
    return mints.get(m);
  };
  const recent=(t,ms,now=Date.now())=>t.filter(x=>now-x.time<=ms);
  return {
    addToken(t){
      const s=slot(t.mint);s.curve=t.curve??s.curve;s.born=t.sig??s.born;s.name=t.name??s.name;
      if(address(t.creator)&&s.creator!==t.creator){
        s.creator=t.creator;s.creatorSold=s.trades.some(x=>x.side==='sell'&&x.wallet===s.creator);
      }
      if(t.reserve>0&&!s.launch){
        s.launch=s.head=t.reserve;s.loose=[];s.linked=0;
        for(const x of s.trades)link1(s,x); // trades that arrived before the launch message
      }
      if(!t.prio&&address(t.creator)){
        quietFrom=Date.now();
        const b=births.get(t.mint)??{at:Date.now()};births.delete(t.mint);births.set(t.mint,b);
        Object.assign(b,{creator:s.creator,curve:s.curve,born:s.born,name:s.name,launch:s.launch,bought:t.bought??b.bought,...(s.creatorSold?{sold:true}:{})});
        while(births.size>max.maxBirths)births.delete(births.keys().next().value);
      }
      if(t.prio)s.prio=Date.now();else this.touch();
    },
    // DEX Screener rows ($6k-15k) become priority coins. Not a feed message: it never makes a silent feed look alive.
    // At most maxSubs coins per call; the ones nearest to the buy range with the most buying come first.
    addDex(rows){
      const ok=rows.filter(r=>address(r?.mint)&&r.cap>=PRIO_CAP.min&&r.cap<=PRIO_CAP.max);
      const near=r=>r.cap>=8000&&r.cap<=15000?1:0;
      ok.sort((a,b)=>near(b)-near(a)||((b.buys||0)-(b.sells||0))-((a.buys||0)-(a.sells||0)));
      const take=ok.slice(0,most());
      for(const r of take)this.addToken({mint:r.mint,prio:true,...(r.name?{name:r.name}:{})});
      return take.length;
    },
    ingest(t){
      const now=Date.now();
      if(!t||!address(t.mint)||!(t.sol>0)||!(t.price>0)||!(t.tokens>0)||!['buy','sell'].includes(t.side)||
        typeof t.sig!=='string'||!address(t.wallet)||!Number.isFinite(t.time)||t.time>now+2000||now-t.time>max.maxAgeMs)return false;
      if(sigs.has(t.sig))return false;
      sigs.add(t.sig);rem(sigs,max.maxSigs);
      const s=slot(t.mint);
      if(t.side==='sell'&&t.wallet===s.creator){s.creatorSold=true;const b=births.get(t.mint);if(b)b.sold=true;}
      const b=births.get(t.mint);
      // The creator bought more than at the launch (setKept). A buy from before Jupiter's last answer may be in that number already: then only what is sure
      // counts. A trade's time is a whole second, so for 2 s an answer that shows less is "not known", not "sold".
      if(b&&t.side==='buy'&&t.wallet===b.creator&&b.bought>=0&&t.sig.split(':')[0]!==b.born&&!near(t.reserve,b.launch)){
        const was=b.most??b.bought;b.most=t.time>(b.toldAt??0)?was+t.tokens:Math.max(was,b.bought+t.tokens);if(b.most>was)b.mostAt=t.time+1999;
      }
      link1(s,t);
      (s.txs??=new Set()).add(t.sig.split(':')[0]);rem(s.txs,1000); // every transaction we saw, for the chain check
      s.trades.push({sig:t.sig,wallet:t.wallet,side:t.side,sol:t.sol,tokens:t.tokens,price:t.price,time:t.time,reserve:t.reserve});
      if(t.side==='buy'){ // who bought and when, kept apart: the trade list below is cut at maxTrades
        const m=s.bought??=new Map();m.set(t.wallet,Math.max(t.time,m.get(t.wallet)??0));
        if(m.size>1000)for(const [w,at] of m)if(now-at>max.windowMs)m.delete(w);
      }
      s.trades.sort((a,b)=>a.time-b.time);
      s.trades=s.trades.slice(-max.maxTrades);s.lastTrade=Math.max(s.lastTrade,t.time);
      lastTradeAt=now;lastMsgAt=now;return true;
    },
    claim(sig){if(noticed.has(sig))return false;noticed.add(sig);rem(noticed,max.maxSigs);return true;},
    has(sig){return noticed.has(sig)||sigs.has(sig);},
    births:()=>births,
    // How many tokens the creator holds now, from Jupiter (radar.mjs). Compared with the MOST they were ever seen to hold (the launch buy, each buy of
    // theirs on the live link, each answer) it says if they sold, also when the live link missed trades. tokens null = no number: right for a creator who
    // never held any, "sold" once the coin is 20 s old, else not known. asOf = when Jupiter last updated the coin: older than an earlier answer, or 5 s
    // older than the last trade seen (last), is no proof, and less than the most from before the newest buy says nothing. Returns true, false or null.
    setKept({mint,creator,tokens,at,asOf=at,last=mints.get(mint)?.lastTrade??0,most=0}){
      const b=births.get(mint),now=Date.now(),has=Number.isFinite(tokens);
      if(b?.kept?.at>now)b.kept=null; // the server's clock was set back
      if(!b||creator!==b.creator||!(b.bought>=0)||!(at<=now))return b?.kept?.ok??null;
      const top=Math.max(b.most??b.bought,most,has?tokens:0);
      if(top>(b.most??b.bought))b.mostAt=asOf;
      b.most=top;if(has)b.toldAt=Math.max(b.toldAt??0,asOf);
      if(asOf<(b.kept?.asOf??0)){if(b.kept.ok&&top*0.99>(b.kept.tokens??0))b.kept.ok=false;return b.kept.ok;} // an older copy: it can only tell that they once held more
      const less=asOf<(b.mostAt??0)?null:false;
      const ok=last-asOf>5000?null:top===0?true:has?tokens>=top*0.99||less:tokens===null&&at-b.at>20000?less:null;
      b.kept={ok,at,asOf,tokens};return ok;
    },
    // Busy coins that come near the buy range: they get a place on the live watch first, for 30 s unless they are marked again.
    setHot(list){const now=Date.now();for(const m of list)if(address(m))slot(m).hot=now;},
    setHeld(m,also=[]){heldMint=m??null;alsoHeld=also;},
    curveOf(m){return mints.get(m)?.curve??null;},
    unclaim(sig){noticed.delete(sig);}, // a lookup that failed may be tried again
    trades(m){return [...(mints.get(m)?.trades||[])];},
    // Tokens left after the newest linked trade, or null when the chain has a hole. The chain itself must confirm it.
    headOf(m){const s=mints.get(m);return s&&complete(s)?s.head:null;},
    launchOf(m){return mints.get(m)?.born??null;},
    // A transaction that was read in full and is no trade of this coin (net.mjs): it is not missing.
    markTx(m,sig){mints.get(m)?.txs?.add(sig);},
    // How many coins to watch, asked for each time: WATCH for the paper bot, 12 for the USDC bot (real money) as it always was.
    capSubs(f){most=f;},
    // The server gave fewer watches than asked: go on with that many, never under 12. null = a new connection, start again.
    limitSubs(n){slots=n===null?Infinity:Math.max(12,Math.min(slots,n));},
    // Coins worth repairing: big enough and busy enough to be bought soon, creator known and not sold, a trade missing for over 1.5 s.
    gaps(now=Date.now()){
      const kept=s=>{const k=births.get(s.mint)?.kept;return k&&now-k.at<KEPT_MS&&k.ok!==null;}; // known already: the free server's few answers go to the others
      return [...mints.values()].filter(s=>address(s.creator)&&s.creatorSold!==true&&!kept(s)&&s.head&&s.loose?.length&&now-s.holeAt>1500&&s.curve&&s.born&&now-s.lastTrade<60000)
        .map(s=>({mint:s.mint,q:this.quote(s.mint,now)})).filter(x=>x.q&&x.q.cap>=REPAIR.minCap&&x.q.cap<=REPAIR.maxCap&&x.q.buys>=REPAIR.minBuys).sort((a,b)=>b.q.buys-a.q.buys).map(x=>x.mint);
    },
    sawTx(m,sig){return !!mints.get(m)?.txs?.has(sig);},
    // Keep an observed creator sale even after its trade leaves the bounded tape.
    safetyOf(m,now=Date.now()){
      const s=mints.get(m);
      if(!s)return null;
      const by=new Map(),recentBuyers=new Set();
      let total=0;
      for(const x of s.trades){
        if(x.side!=='buy'||x.time>now||now-x.time>max.windowMs)continue;
        by.set(x.wallet,(by.get(x.wallet)||0)+x.sol);total+=x.sol;
        if(now-x.time<=30000)recentBuyers.add(x.wallet);
      }
      // A sale we saw is a fact. "Has not sold" is only known when no trade since launch is missing.
      // With a trade missing, Jupiter's number may still prove it. A creator who holds less than they bought moved coins away: no buy.
      const k=births.get(m)?.kept,proof=k&&now>=k.at&&now-k.at<KEPT_MS?k.ok:null;
      return {creatorSold:!address(s.creator)?null:s.creatorSold===true?true:complete(s)||proof===true?false:null,buyers30:recentBuyers.size,
        topShare:total>0?Math.max(...by.values())/total:null,...(proof===false?{moved:true}:{})};
    },
    // Mints to subscribe to: held coin first, then the most recently active, then the newest. Never more than maxSubs.
    // skip = coins that already have a place on top of these (net.mjs): they take none here.
    subs(held=null,skip=null){
      // Coins that traded in the last 2 minutes keep their slot. A quarter of the slots are for discovery:
      // the newest coins fill those, so new launches never push out a coin that is being traded.
      const n=Math.min(slots,most()),now=Date.now(),reserve=Math.floor(n/4),paper=most()>12; // 12 = real money (capSubs): its order stays as it always was
      const all=[...mints.values()].filter(s=>s.mint!==held&&!skip?.has(s.mint));
      // Buy-zone coins (feed.coins() flags them) keep a slot first, then the most recently active coins.
      const zone=new Set(this.coins(now).filter(c=>c.zone).map(c=>c.mint));
      // First the coins that can pass the safety check: creator known, not sold, no trade missed (one that is on its way
      // for less than 5 s is not missed: trades often arrive swapped). A lost slot breaks that for good, and
      // a coin that is only known from DEX Screener never has it.
      // A hot coin has its first buys in the second of its launch, before its watch can start. So a coin in its first three minutes keeps its place
      // while it trades: the missing trades can still be read, or Jupiter knows what the creator holds.
      const proof=s=>{const k=births.get(s.mint)?.kept;return k&&now-k.at<KEPT_MS?k.ok:null;};
      const whole=s=>address(s.creator)&&s.creatorSold!==true&&proof(s)!==false&&(proof(s)===true||!!s.head&&(s.linked>0?!s.loose.length||now-s.holeAt<5000:paper&&now-s.created<180000&&now-s.lastTrade<15000));
      const heat=new Map(all.map(s=>[s,!paper?0:Math.min(5,s.trades.reduce((n,x)=>n+(x.side==='buy'&&now-x.time<20000?1:0),0))])); // five buys in 20 s is busy
      const active=all.filter(s=>now-s.lastTrade<120000||isHot(s,now)).sort((a,b)=>(isHot(b,now)?1:0)-(isHot(a,now)?1:0)||(whole(b)-whole(a))||(zone.has(b.mint)-zone.has(a.mint))||heat.get(b)-heat.get(a)||b.lastTrade-a.lastTrade);
      // Idle coins: priority coins first (newest mark first), then brand-new coins with no trades.
      const fresh=all.filter(s=>now-s.lastTrade>=120000&&!isHot(s,now)).sort((a,b)=>(isPrio(b,now)?1:0)-(isPrio(a,now)?1:0)||
        (isPrio(b,now)?b.prio-a.prio:b.created-a.created));
      const out=held?[held]:[]; // also right after a restart, when nothing is known about it yet
      out.push(...active.slice(0,Math.max(0,n-out.length-reserve)).map(s=>s.mint));
      out.push(...fresh.filter(s=>!isPrio(s,now)).slice(0,reserve).map(s=>s.mint)); // the discovery slots: never for priority coins
      out.push(...fresh.map(s=>s.mint).filter(m=>!out.includes(m)).slice(0,Math.max(0,n-out.length)));
      out.push(...active.map(s=>s.mint).filter(m=>!out.includes(m)));
      return out.slice(0,n);
    },
    setSolUsd(v){if(Number.isFinite(v)&&v>0)solUsd=v;},
    // Quote built only from trades we saw. priceAt is the time of the newest trade: the real price age.
    quote(m,now=Date.now()){
      const s=mints.get(m),t=s?recent(s.trades,max.windowMs,now):[];
      if(!t.length||!solUsd)return null;
      // Newest trade by time gives priceAt; the price is the middle of the last 3 trades so one odd trade cannot move it.
      const last=t.reduce((a,x)=>x.time>a.time?x:a,t[0]);
      const tail=[...t].sort((a,b)=>a.time-b.time).slice(-3).map(x=>x.price).sort((a,b)=>a-b),mid=tail[Math.floor(tail.length/2)];
      const price=mid*solUsd;
      const buys=t.filter(x=>x.side==='buy'),sells=t.length-buys.length;
      return {mint:m,price,native:mid,cap:price*max.supply,at:now,fetchedAt:now,priceAt:last.time,dex:'pumpfun',source:'feed',...(s.name?{name:s.name}:{}),
        buys:buys.length,sells,volume:t.reduce((a,x)=>a+x.sol,0)*solUsd,change:(mid/t[0].price-1)*100,liq:0};
    },
    quotes(now=Date.now()){return [...mints.keys()].map(m=>this.quote(m,now)).filter(Boolean);},
    // Remember what DEX Screener answered about paid orders. Only 'yes' and 'no' are stored; a failed check stays unknown.
    setPaid(mint,status){if(mint&&['yes','no','unknown'].includes(status)){paid.delete(mint);paid.set(mint,{status,at:Date.now()});while(paid.size>2000)paid.delete(paid.keys().next().value);}},
    paidCount:()=>paid.size,
    // Every coin in memory, newest trade first: full address, who is buying, and the creator. Never shortened.
    // topShare = the biggest single buyer's share of the buying; creatorSold null = creator unknown (never "no").
    coins(now=Date.now()){
      return [...mints.values()].map(s=>{
        const t=recent(s.trades,max.windowMs,now),buys=t.filter(x=>x.side==='buy');
        const by=new Map();for(const x of buys)by.set(x.wallet,(by.get(x.wallet)||0)+x.sol);
        const total=buys.reduce((a,x)=>a+x.sol,0),p=paid.get(s.mint);
        return {mint:s.mint,creator:s.creator,created:s.created,lastTrade:s.lastTrade,trades:t.length,buys:buys.length,sells:t.length-buys.length,
          buyers30:new Set(buys.filter(x=>now-x.time<=30000).map(x=>x.wallet)).size,
          topShare:total>0?Math.max(...by.values())/total:null,
          volSol:t.reduce((a,x)=>a+x.sol,0),           // SOL traded in the 5 minute window
          // The three biggest buyers with their full wallet addresses (SOL bought in the 5 minute window).
          topBuyers:[...by.entries()].sort((a,b)=>b[1]-a[1]).slice(0,3).map(([wallet,sol])=>({wallet,sol})),
          // Every wallet that bought in the 5 minute window, so a small or older buy by a followed wallet is not missed.
          buyers:[...(s.bought??[])].filter(x=>x[1]<=now&&now-x[1]<=max.windowMs).map(x=>x[0]),
          // Price points (oldest first) and the last trades (newest first) for the detail view.
          spark:t.slice(-40).map(x=>({t:x.time,p:x.price})),
          tape:[...t].reverse().slice(0,12).map(x=>({time:x.time,side:x.side,sol:x.sol,wallet:x.wallet})),
          creatorSold:s.creator===null?null:s.trades.some(x=>x.side==='sell'&&x.wallet===s.creator),
          cap:this.quote(s.mint,now)?.cap??null,
          // paidAt = when we last asked DEX Screener (also when the answer failed), so a failing coin is not asked again at once.
          paidAt:p?.at??0,
          zone:inZone({cap:this.quote(s.mint,now)?.cap??null,volSol:t.reduce((a,x)=>a+x.sol,0),lastTrade:s.lastTrade},now),
          paid:p&&p.status!=='unknown'&&now-p.at<max.paidMs?p.status:'unknown'};
      }).sort((a,b)=>b.lastTrade-a.lastTrade||b.created-a.created);
    },
    setLink(name,up,why=''){if(name==='portal'&&up&&!link.portal.up)quietFrom=Math.max(quietFrom,Date.now()-(quietFrom?170000:0));link[name]={up,why};},
    // The new-coin link is open, but no new coin came for 3 minutes. Pump has several a minute: then no creator is known and no coin can be bought.
    // The link is opened again each time it is silent, and that alone does not start the 3 minutes again.
    noNewCoins:(now=Date.now())=>link.portal.up&&quietFrom>0&&now-quietFrom>180000,
    refuse(why){refusals.set(why,(refusals.get(why)||0)+1);},
    refusals(){return Object.fromEntries(refusals);},
    touch(){lastMsgAt=Date.now();},
    setLag(ms){lag={ms,at:Date.now()};}, // how long after the trade its message came in: the middle of the last 10 seconds (net.mjs)
    stats(){return {mints:mints.size,sigs:sigs.size};},
    status(now=Date.now()){
      // "Live" needs a STORED TRADE in the last 30 s, not just open links and messages: the new-coin stream alone kept the old
      // check green while no trade had arrived for minutes. Open links with no recent trade are BLIND: no new buys.
      const linked=link.portal.up&&link.rpc.up&&now-lastMsgAt<max.liveMs;
      const tradeAge=lastTradeAt?Math.max(0,now-lastTradeAt):null,fresh=tradeAge!==null&&tradeAge<=max.liveMs;
      return {up:linked&&fresh,blind:linked&&!fresh,tradeAge,portal:link.portal,rpc:link.rpc,lastMsgAt,lastTradeAt,lag:lag&&now-lag.at<60000?lag.ms:null,mints:mints.size,sigs:sigs.size,solUsd};
    }
  };
}
