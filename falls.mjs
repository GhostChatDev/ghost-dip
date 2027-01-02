// Bet on a fall: practice bets that a big coin falls back after a very big 4-hour jump, as the owner asked on 2026-12-25.
// It is the one rule the research left standing: about $2 a day on past prices with $305 bets, and it may be luck. So it is measured here first.
// Paper only: it reads prices and books what a futures market would have paid. Nothing is signed or sent, and it holds no account anywhere.
import {sure} from './luck.mjs';
import {SOL_USD} from './bigrules.mjs';

// One SOL a bet and two at once, as the owner set for the bot. A jump counts when the last 4 hours are 6 times what the coin usually moves in
// them. Out when the price is 6% down, 10% up, or after 12 hours. Costs: 0.1% there and back and $0.02 each way; funding as the market says,
// and 0.01% per 8 hours against the bet when it says nothing. 30 bets are needed to judge it.
export const FALL={stake:SOL_USD,slots:2,z:6,take:.06,stop:.1,holdMs:12*3600000,fee:.001,fixed:.04,fund8h:.0001,need:30,perTick:5,gapMs:8000,freshMs:30*60000, // GeckoTerminal answers about 6 questions a minute
  readyMs:3*60000,blindMs:5*60000,voidMs:24*3600000}; // candles 3 minutes after the hour; a break of over 5 minutes is read from candles; not readable a day past the end: not counted
// The second bet on a fall, added later the same day. A search over about 9,200 settings on futures prices picked it on the first 121 days; on
// the last 80 it made about 2% a bet. Not proven: the best of many settings can look good by luck. A 4-hour jump of 4 times the usual, only
// while Bitcoin is up on the day, any future with $1M a day traded in the week before; out at 6% down, 15% up or after 12 hours. All
// prices and candles from the futures market.
export const FALL2={...FALL,z:4,stop:.15,perTick:20,gapMs:500,minVol:1e6,perps:true};
const perpCoin=name=>({coin:name,perp:name,mint:null,pool:name,priceAt:name});
const C=(coin,mint,pool,perp=coin,priceAt=pool)=>({coin,mint,pool,perp,priceAt});
// The 23 big coins and the pool of each that the rule was tested on. perp = its name on the futures market. priceAt = where DEX Screener has its price.
export const COINS=[C('SOL','So11111111111111111111111111111111111111112','Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE'),
  C('JUP','JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN','C8Gr6AUuq9hEdSYJzoEpNcdjpojPZwqG5MtQbeouNNwg'),
  C('JTO','jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL','G2FiE1yn9N9ZJx5e1E2LxxMnHvb1H3hCuHLPfKJ98smA'),
  C('BONK','DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263','5zpyutJu9ee6jFymDGoK7F6S5Kczqtc9FomP3ueKuyA9','kBONK'),
  C('WIF','EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm','EP2ib6dYdEeqD8MfE2ezHCxX3kP3K2eLKkirfPm5eyMx'),
  C('POPCAT','7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr','FRhB8L7Y9Qq41qZXYLtC2nw8An1RJfLLxRF2x9RwLLMo'),
  C('PNUT','2qEHjDLDLbuBgRYvsxhc5D6uDWAivNFZGan56P1tpump','4AZRPNEfCJ7iw28rJu5aUyeQhYcvdcNm8cswyL51AY9i'),
  C('FARTCOIN','9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump','Bzc9NZfMqkXR6fz1DBph7BDf9BroyEf6pnzESP7v5iiw'),
  C('PYTH','HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3','9n3dSLrERZQp95dHXywft7xV8D8xnGFLaUHtEhQVaXaC'),
  C('RAY','4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R','6UmmUiYoBjSrhakAobJw8BvkmJtDVxaeBtbt7rxWo1mg'),
  C('ORCA','orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE','Hxw77h9fEx598afiiZunwHaX3vYu9UskDk9EpPNZp1mG'),
  C('MEW','MEW1gQWJ3nEXg2qgERiKu7FAFj79PHvQVREQUzScPP5','879F697iuDJGMevRkRcnW21fcXiAeLJK1ffsw2ATebce'),
  C('BOME','ukHH6c7mMyiWCf1b9pnWe25TSpkDDt3H5pQZgZ74J82','DSUvc5qf5LJHHV5e2tD184ixotSnCnwj7i4jJa4Xsrmt'),
  C('TRUMP','6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN','3C5YE97HADPDxZehYq9Cis8AXr9aNyrUsczKzE1nDbW9'),
  C('MOODENG','ED5nyyWEzpPPiWimP8vYm7sD7TD3LAt3Q3gRTWHzPJBY','22WrmyTj8x2TRVQen3fxxi2r4Rn6JDHWoMTpsSmn8RUd'),
  C('PENGU','2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv','2866MvCKPGz9LdnPcmPueoV3mA2Ac1ceEQ8Xqb9VNefu','PENGU','FAqh648xeeaTqL7du49sztp9nfj5PjRQrfvaMccyd9cz'),
  C('PUMP','pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn','2uF4Xh61rDwxnG9woyxsVQP7zuA6kLFpb3NvnRQeoiSd'),
  C('RENDER','rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof','FZ8MJvdTPbp8juhtFCCzb7LsKunhexgzShGQ59SUJkNL'),
  C('W','85VBFQZC9TZkfaptBWjvUw7YbZjy52A6mjtPGjstQAmQ','4gBdoceUxqqcyzgAqkN3wC5FivB34FwFJvTvgdUf6vLz'),
  C('KMNO','KMNo3nJsBXfcpJTVhZcXLW7RmTwTt4GVFE7suUBo9sS','2nJjE2ba3iGtefN4UNM1KN5FdYCwssU4Bzhc8URceqh6'),
  C('GOAT','CzLSujWBLFsSjncfkh59rUFqvafWcY5tzedWJSuypump','9Tb2ohu5P16BpBarqd3N27WnkF51Ukfs8Z1GzzLDxVZW'),
  C('HNT','hntyVP6YFm1Hg25TN9WGLqM12b8TQmcknKrdu1oxWux','91axdGmMoqQQg2MPUXKxT3bdqX4p2RMLXqZSQgXn2JpM'),
  C('GRASS','Grass7B4RdKfBCjTKgSqnXkqjwiGvQyFbuSCUJr3XXjs','6ScK5vYV7tbe8rR6Sc8gJwDzKkotNjRFzCe6YCw8Nfkg')];
const of=coin=>COINS.find(c=>c.coin===coin);
const HOUR=3600000,WEEK=168;
// Dollars traded a day in the week before the last 4 hours.
const dayUsd=(rows,end)=>rows.reduce((n,r)=>r[0]>=end-171*3600&&r[0]<=end-4*3600?n+(r[5]||0):n,0)/7;

// rows = hourly candles [start in seconds, open, high, low, close, volume]. end = the start of the hour to judge.
// How big the last 4 hours were, in times what the coin usually moves in 4 hours (from the week before them). null = not enough to tell.
export function jumpScore(rows,end){
  const all=rows.filter(r=>r[0]<=end&&r[4]>0).sort((a,b)=>a[0]-b[0]);
  const good=all.filter((r,i)=>!(i>0&&i<all.length-1&&r[4]>5*all[i-1][4]&&r[4]>5*all[i+1][4])); // one candle 5 times off both sides is broken
  if(!good.length||good.at(-1)[0]!==end)return null;
  if(good.length>1&&good.at(-1)[4]>5*good.at(-2)[4])return null; // the newest has no candle after it to show it is broken
  const n=(end-good[0][0])/3600+1;if(n<WEEK+5)return null;
  const close=Array(n);for(const r of good)close[(r[0]-good[0][0])/3600]=r[4];
  for(let i=1;i<n;i++)close[i]??=close[i-1]; // an hour without trades keeps the price
  let sq=0;for(let k=n-4-WEEK;k<n-4;k++)sq+=Math.log(close[k]/close[k-1])**2;
  const v=Math.sqrt(sq/WEEK);return v>0?Math.log(close[n-1]/close[n-5])/(2*v):null;
}
export const geckoRows=d=>(d?.data?.attributes?.ohlcv_list??[]).map(r=>r.map(Number)).filter(r=>r.length>=5&&r.every(Number.isFinite));
// Hyperliquid's list of futures and their numbers now: name -> price and funding per hour (above 0, a bet on a fall is paid).
export function perpList(d){
  const [meta,now]=Array.isArray(d)?d:[],out=new Map();
  (meta?.universe??[]).forEach((u,i)=>{const c=now?.[i],price=Number(c?.midPx??c?.markPx),funding=Number(c?.funding);if(!u.isDelisted&&price>0)out.set(u.name,{price,funding:Number.isFinite(funding)?funding:0,vol:Number(c?.dayNtlVlm)||0});});
  return out;
}
// ask(url, options) = the JSON answer. Candles from GeckoTerminal, futures from Hyperliquid (only its public price list), pools from DEX Screener.
export function liveSources(ask){
  return {
    candles:async(pool,mint)=>geckoRows(await ask('https://api.geckoterminal.com/api/v2/networks/solana/pools/'+pool+'/ohlcv/hour?aggregate=1&limit=200&currency=usd&token='+mint)),
    perps:async()=>perpList(await ask('https://api.hyperliquid.xyz/info',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({type:'metaAndAssetCtxs'})})),
    // 5-minute candles of a future, from and to in milliseconds: [start in seconds, open, high, low, close].
    past:async(coin,from,to)=>{const d=await ask('https://api.hyperliquid.xyz/info',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({type:'candleSnapshot',req:{coin,interval:'5m',startTime:from,endTime:to}})});
      if(!Array.isArray(d))throw Error('no candles');return d.map(r=>[r.t/1000,Number(r.o),Number(r.h),Number(r.l),Number(r.c)]).filter(r=>r.every(Number.isFinite));},
    pools:async list=>{
      const d=await ask('https://api.dexscreener.com/latest/dex/pairs/solana/'+list.slice(0,30).join(',')),out=new Map();
      for(const r of d?.pairs??[]){const c=COINS.find(x=>x.priceAt===r?.pairAddress),p=Number(r?.priceUsd);if(c&&r.baseToken?.address===c.mint&&p>0)out.set(c.priceAt,p);}
      return out;
    }
  };
}

// The same for the second setting: hourly candles of a future itself, volume in dollars. It has no use for pools.
export function perpSources(ask){
  const live=liveSources(ask);
  return {perps:live.perps,past:live.past,pools:async()=>new Map(),
    candles:async coin=>{const to=Date.now(),d=await ask('https://api.hyperliquid.xyz/info',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({type:'candleSnapshot',req:{coin,interval:'1h',startTime:to-200*HOUR,endTime:to}})});
      if(!Array.isArray(d))throw Error('no candles');return d.map(r=>[r.t/1000,Number(r.o),Number(r.h),Number(r.l),Number(r.c),Number(r.v)*Number(r.c)]).filter(r=>r.every(Number.isFinite));}
  };
}

// off = switched off (the owner's choice): no new bet and no new look. A bet that is already open is still followed to its end.
export function createFalls({state,candles,perps,pools,past,rule=FALL,key='falls',off=false,now=Date.now,on=()=>true,save=()=>{},wait=ms=>new Promise(r=>setTimeout(r,ms)),pick=Math.random}){
  let busy=false;
  if(state[key]){if(off)state[key].off=true;else delete state[key].off;}
  const coins=B=>rule.perps?(B.universe??[]).map(perpCoin):COINS,coinOf=name=>rule.perps?perpCoin(name):of(name);
  const lastHour=()=>Math.floor(now()/HOUR)*3600-3600,since=end=>now()-(end+3600)*1000; // since = how long ago that hour ended
  async function prices(B,list){
    const [f,p]=await Promise.allSettled([perps(),pools([...new Set(list.map(c=>coinOf(c).priceAt))])]);
    const perp=f.status==='fulfilled'&&f.value.size?f.value:null;
    if(perp&&!rule.perps)B.listed=COINS.filter(c=>perp.has(c.perp)).map(c=>c.coin); // the coins that can be bet on
    return {perp,pool:p.status==='fulfilled'?p.value:new Map()};
  }
  const move=(b,price)=>price/b.entry-1,by=m=>Math.round(Math.abs(m)*100)+'%';
  const fell=(b,price)=>'the price '+(price<b.entry?'fell ':'rose ')+by(move(b,price));
  // Funding up to "until": the market's rate now, or a cost assumed when it gives none.
  function accrue(b,f,price,until){
    b.funding+=(b.src==='perp'&&f?f.funding:-rule.fund8h/8)*b.stake*(price/b.entry)*Math.max(0,until-b.seenAt)/HOUR;b.seenAt=until;b.price=price;
  }
  function close(B,b,price,t,why){
    const net=b.stake*(1-price/b.entry)-(b.stake*rule.fee+rule.fixed)+b.funding,pct=net/b.stake*100,i=B.open.indexOf(b);
    if(i<0){B.side.splice(B.side.indexOf(b),1);B.other.n++;B.other.sum+=pct;return;} // the twin: no money in it
    B.open.splice(i,1);B.n++;B.net+=net;if(net>0)B.wins++;B.pcts.push(pct);if(B.pcts.length>500)B.pcts.shift();
    B.done.unshift({coin:b.coin,at:b.at,out:t,why,src:b.stand?'pool':b.src,z:b.z,signal:b.signal,entry:b.entry,exit:price,pool:b.pool,perp:b.perp,at60:b.at60??null,funding:b.funding,net,pct});B.done.length=Math.min(B.done.length,50);
  }
  // A bet nobody can settle is taken out and not counted.
  function drop(B,b){
    const i=B.open.indexOf(b);
    if(i<0)B.side.splice(B.side.indexOf(b),1);else{B.open.splice(i,1);B.void=(B.void??0)+1;}
  }
  // The bot was not looking (stopped, or no answer). What happened in between is read from 5-minute candles of the future: the bet ends
  // where it would have ended. true = nothing ended it, so it goes on with the price now.
  async function replay(B,b,f,t){
    const end=b.at+rule.holdMs,unread=()=>{b.waiting=true;if(t>end+rule.voidMs)drop(B,b);return false;};
    if(b.src!=='perp'){drop(B,b);return false;} // a pool gives no candles to read it back from
    let rows;try{rows=await past(coinOf(b.coin).perp,b.seenAt,Math.min(t,end));}catch{return unread();}
    delete b.waiting;
    const stop=b.entry*(1+rule.stop),take=b.entry*(1-rule.take);let hit=null,last=null;
    for(const r of rows){
      const at=r[0]*1000;if(at+300000<=b.seenAt||at>=end)continue;last=r;
      // A candle that runs past the 12 hours holds prices from after the end: the bet ends at what was known before them.
      if(at+300000>end&&t>=end){hit=[at<b.seenAt?b.price:r[1],end];break;}
      if(at<b.seenAt)continue; // its high and low may be from before the last look
      if(r[2]>=stop){hit=[Math.max(r[1],stop),Math.min(t,at+300000)];break;} // the stop first, as it was tested
      if(r[3]<=take){hit=[take,Math.min(t,at+300000)];break;}
    }
    if(!hit&&t>=end){if(!last||last[0]*1000<end-15*60000)return unread();hit=[last[4],end];}
    if(!hit)return true;
    const [price,out]=hit,why=price>=stop||price<=take?fell(b,price):'12 hours were up';
    accrue(b,f,price,out);close(B,b,price,out,why);return false;
  }
  // Once a minute: what each open bet and twin is worth now, and out when it is time.
  async function follow(B){
    const all=[...B.open,...B.side],{perp,pool}=await prices(B,all.map(b=>b.coin)),t=now();
    for(const b of all){
      const c=coinOf(b.coin),f=perp?.get(c.perp),q=pool.get(c.priceAt);
      if(t-b.seenAt>rule.blindMs&&!await replay(B,b,f,t))continue;
      // A bet is counted in the prices it began with. When the futures market is silent, the pool's move since then stands in.
      const price=b.src==='perp'?f?.price??(q&&b.pool?b.entry*q/b.pool:null):q;
      if(!(price>0)){if(t-b.at>rule.holdMs+rule.voidMs)drop(B,b);continue;}
      if(b.src==='perp'&&!f)b.stand=true; // the page says so
      accrue(b,f,price,t);
      if(!b.at60&&t-b.at>=HOUR)b.at60={perp:f?.price??null,pool:q??null};
      const m=move(b,price),why=m<=-rule.take||m>=rule.stop?fell(b,price):t-b.at>=rule.holdMs?'12 hours were up':null;
      if(why)close(B,b,price,t,why);
    }
  }
  // The hour that just ended, coin by coin, a few each minute so GeckoTerminal is not asked too fast. Those not asked lately come first.
  async function scan(B){
    const end=lastHour();if(since(end)<rule.readyMs)return; // the candle is not surely finished
    // Once an hour: which of the coins have a future to bet on. The second setting takes its coins from that list: those trading enough today.
    if(B.listedFor!==end){try{const f=await perps();if(f.size){
      if(rule.perps)B.universe=['BTC',...[...f].filter(([name,v])=>name!=='BTC'&&v.vol>=rule.minVol/10).map(([name])=>name)];
      else B.listed=COINS.filter(c=>f.has(c.perp)).map(c=>c.coin);
      B.listedFor=end;
    }}catch{/* asked again the next minute */}}
    B.tried??={};B.fail??={};B.liquid??={};let asked=0;
    const turn=c=>rule.perps&&c.coin==='BTC'?-1:B.tried[c.coin]??0; // Bitcoin says how the market is going: it is read first
    for(const c of [...coins(B)].sort((a,b)=>turn(a)-turn(b))){
      if(B.seen[c.coin]>=end||asked>=rule.perTick)continue;
      if(asked++)await wait(rule.gapMs);
      B.tried[c.coin]=now();
      let rows;
      try{rows=await candles(c.pool,c.mint);}catch(e){
        if(e?.status===429)break;
        const n=(B.fail[c.coin]?.[0]===end?B.fail[c.coin][1]:0)+1;B.fail[c.coin]=[end,n];
        if(n>=2&&!(rule.perps&&c.coin==='BTC'))B.seen[c.coin]=end; // twice no candles: given up for this hour, but never Bitcoin's
        continue;
      }
      if(!rows.some(r=>r[0]>=end)&&since(end)<10*60000)continue; // the site has not written that hour down yet
      B.seen[c.coin]=end;
      if(rule.perps){
        if(c.coin==='BTC'){const at=t=>rows.find(r=>r[0]===t)?.[4],close=at(end),was=at(end-86400);if(close>0&&was>0)B.market={end,up:close>was};}
        if(dayUsd(rows,end)<rule.minVol)continue;
        B.liquid[c.coin]=end;
      }
      const z=jumpScore(rows,end);
      if(z>rule.z)B.wait.push({coin:c.coin,z,end,signal:rows.find(r=>r[0]===end)[4]});
    }
  }
  // The jumps of that hour, once all coins were looked at (or 10 minutes past it), the biggest first. After half an hour it is too late.
  async function act(B){
    const end=lastHour();
    B.wait=B.wait.filter(w=>w.end===end&&since(end)<=rule.freshMs);
    const all=coins(B);
    if(!B.wait.length||all.some(c=>!(B.seen[c.coin]>=end))&&since(end)<10*60000)return;
    if(rule.perps){if(B.market?.end!==end)return;if(!B.market.up){B.wait=[];return;}} // only while Bitcoin is up on the day
    const {perp,pool}=await prices(B,all.map(c=>c.coin)),t=now(),list=B.wait.sort((a,b)=>b.z-a.z);
    if(!perp&&!pool.size)return; // no price at all: the next minute tries again
    B.wait=[];
    // Whether it can be bet on at all: by the futures list, or by the last one seen when it does not answer.
    const can=coin=>perp?perp.has(coinOf(coin).perp):!B.listed||B.listed.includes(coin);
    const bet=(into,coin,more)=>{
      const c=coinOf(coin),f=perp?.get(c.perp),q=pool.get(c.priceAt),entry=f?.price??(perp?null:q);
      if(!(entry>0))return false;
      into.push({coin,at:t,seenAt:t,entry,price:entry,src:f?'perp':'pool',perp:f?.price??null,pool:q??null,stake:rule.stake,funding:0,...more});return true;
    };
    for(const s of list){
      if(B.open.length>=rule.slots)break;
      if(B.open.some(b=>b.coin===s.coin))continue;
      if(!can(s.coin)){B.skipped++;continue;} // nowhere to bet on it
      if(!bet(B.open,s.coin,{z:s.z,signal:s.signal}))continue;
      // Its twin, to compare: another coin that did not jump, at the same moment.
      const rest=all.filter(c=>!list.some(x=>x.coin===c.coin)&&![...B.open,...B.side].some(b=>b.coin===c.coin)&&(!rule.perps||B.liquid[c.coin]===end)&&can(c.coin));
      if(rest.length)bet(B.side,rest[Math.floor(pick()*rest.length)].coin,{});
    }
  }
  async function round(){
    if(off){const B=state[key];if(!B)return;B.off=true;B.wait=[];if(B.open.length||B.side.length){await follow(B);save();}return;}
    const B=state[key]??={since:now(),open:[],side:[],done:[],seen:{},wait:[],skipped:0,pcts:[],n:0,wins:0,net:0,other:{n:0,sum:0}};
    if(B.open.length||B.side.length)await follow(B);
    await scan(B);
    await act(B);
    save();
  }
  return {
    // Once a minute. A site that does not answer only makes it wait.
    async tick(){if(busy||!on())return;busy=true;try{await round();}catch{/* the next minute tries again */}finally{busy=false;}}
  };
}
// For the page. Money in dollars, pct in percent of the bet.
export function fallsView(state,running,key='falls'){
  const B=state[key],rule=key==='falls2'?FALL2:FALL;if(!B)return null;
  if(B.off&&!B.open.length&&!B.n&&!B.done.length)return null; // switched off and nothing to show: no card
  const mean=l=>l.length?l.reduce((a,b)=>a+b,0)/l.length:null;
  const avg=mean(B.pcts),avgWo3=mean([...B.pcts].sort((a,b)=>b-a).slice(3)),other=B.other.n?B.other.sum/B.other.n:null;
  const open=B.open.map(b=>{const net=b.stake*(1-b.price/b.entry)-(b.stake*rule.fee+rule.fixed)+b.funding;return {coin:b.coin,at:b.at,src:b.stand?'pool':b.src,waiting:!!b.waiting,net,pct:net/b.stake*100};});
  return {since:B.since,stake:rule.stake,running:!!running,coins:rule.perps?B.universe?.length??null:COINS.length,can:rule.perps?null:B.listed?.length??null,n:B.n,wins:B.wins,net:B.net,avg,avgWo3,other,need:rule.need,skipped:B.skipped,
    void:B.void??0,sure:sure(B.pcts),...(B.off?{off:true}:{}),verdict:B.n<rule.need?'too few':avgWo3>0&&avg>(other??0)?'passing':'failing',
    open,done:B.done.slice(0,10).map(d=>({coin:d.coin,at:d.at,out:d.out,why:d.why,src:d.src,net:d.net,pct:d.pct}))};
}
