// The coins for the practice account and its copies (wide.mjs, brain.mjs): $5k to $1M, with any liquidity, chosen by the owner on 2026-12-26.
// Most of them come from pump.fun; Jupiter's lists have them, also before they get a pool.
// It answers the same questions as the live feed (quotes, quote, safetyOf, status), so the same engine buys and sells. Paper only.
// Jupiter's public lists find the coins and say how the pool and the buyers changed; DEX Screener tells what is in the pool and who trades,
// but it keeps an answer for up to 30 seconds. So for each coin that is held or could be bought, Jupiter is asked every few seconds for an offer to
// buy and to sell: that is the live price, and it proves the coin can be sold.
import {JUMP_MS,TRADERS,WIDE} from './bigrules.mjs';
import {eligible,request,valid} from './strategy.mjs';
export const CROWD=5,GONE=500; // more buyers than sellers by this many; a pool with less than this many dollars is empty
const LISTS=['toptraded/5m','toptraded/1h','toptrending/5m','toporganicscore/5m','toptrending/1h'],API='https://api.jup.ag/tokens/v2/';
const LIST_MS=30000,INFO_MS=20000,PRICE_MS=10000,LIVE_MS=5000,ROOM=10,WAIT_MS=4000,OLD_MS=60000,KEEP_MS=600000,MOST=90,NEAR=[4000,WIDE.capMax*1.2]; // a little around the sizes, so a price is there when a coin gets in
const num=x=>typeof x==='number'&&Number.isFinite(x)?x:null;
const FAIR=.97,DEAR_MS=60000; // there and back may cost 3%; a coin that costs more twice in a row is asked again only after a minute
// Jupiter's lists of popular coins start far above $5k. The live link (feed.mjs) sees every new pump coin as it trades: these of them are
// worth a look. A coin whose creator sold is left out, and never bought (dumped).
export const dumped=(feed,m)=>{if(!feed)return false;const s=feed.safetyOf(m);return feed.births().get(m)?.sold===true||s?.creatorSold===true||s?.moved===true;};
export const newcomers=coins=>coins.filter(c=>c.cap>=NEAR[0]&&c.cap<=NEAR[1]&&c.buys>=8&&c.buys>=c.sells&&c.creatorSold!==true).sort((a,b)=>b.buys-a.buys).slice(0,30).map(c=>c.mint);

// A price offer counts only when it is within 4% of the price seen (over = how far above it may be, for a book that buys a rising coin) and there and back costs at most 3% (it was 5% until the first two trades lost 14% each).
// How much of the money must come back when a coin is bought and sold straight away: the rules may allow more loss on a small one.
export const fairFor=(rules,cap)=>cap<=rules.splitOver?rules.smallFair??FAIR:FAIR;
export function fairOffer(q,o,over=.04,fair=FAIR){
  const b=o?.buy?.price,s=o?.sell?.price;
  return b>0&&s>0&&b/q.price-1>=-.04&&b/q.price-1<=over&&s/b>=fair?o:null;
}
const SOL='So11111111111111111111111111111111111111112';
// DEX Screener's rows of up to 30 coins, one for each: the pool with the most money in it. The curve a coin left behind keeps an old price, and
// a row that does not say what is in the pool proves nothing: both are left out. Only a coin with no other pool gets the row of its pump.fun
// curve (curve: true); createMarket drops it when Jupiter says that the coin has left the curve.
export async function bigRows(mints,api=(...a)=>fetch(...a)){
  let age=0;const rows=await request('https://api.dexscreener.com/tokens/v1/solana/'+mints.slice(0,30).join(','),{},async(...a)=>{const r=await api(...a);age=Number(r.headers?.get('age'))||0;return r;}),at=Date.now(),best=new Map();
  for(const r of Array.isArray(rows)?rows:[]){
    const curve=r?.dexId==='pumpfun',liq=curve?0:num(r?.liquidity?.usd),mint=r?.baseToken?.address;
    if(r?.chainId!=='solana'||liq===null||!mints.includes(mint)||r.quoteToken?.address!==SOL)continue;
    const q={mint,cap:r.marketCap,price:Number(r.priceUsd),native:Number(r.priceNative),at,fetchedAt:at,priceAt:at-age*1000,priceAge:'known',dex:r.dexId,pair:r.pairAddress,liq,buys:r.txns?.m5?.buys,sells:r.txns?.m5?.sells,change:r.priceChange?.m5,volume:r.volume?.m5,...(curve?{curve}:{})},old=best.get(mint);
    if(valid(q)&&!(old&&(curve||!old.curve&&old.liq>=liq)))best.set(mint,q);
  }
  return [...best.values()];
}
// ask(url) = one question to Jupiter. dex(mints) = up to 30 price rows (bigRows). room() = Jupiter has room for a question now.
// held() = the coins that Ghost Dip and its copies hold. followed(mint) = how many followed wallets bought it lately, wanted() = those coins.
// offer(q) = Jupiter's offer to buy and to sell a few dollars of it (2 questions), bid(q) = what a sale pays (1 question).
// jump = how many percent it must have gone up in 2 minutes before it may be bought (0 = no such rule). found() = the coins of newcomers(). sold(mint) = its creator has sold (dumped).
export function createMarket({jump=0,found=()=>[],sold=()=>false,ask,dex,offer=async()=>null,bid=null,room=()=>true,held=()=>[],main=held,seek=()=>true,waiting=()=>false,followed=()=>0,wanted=()=>[],onPrice=()=>{}}){
  const coins=new Map(),listed=new Map();let listAt=-Infinity,infoAt=-Infinity,priceAt=-Infinity,okAt=0,turn=0,asking=false,pricing=false;
  const looks=[]; // when a live price was asked and with how many questions (n): at most 10 in 10 seconds, that is half of the 20 offers Jupiter gives a server without a key
  const slot=m=>{let c=coins.get(m);if(!c)coins.set(m,c={seen:Date.now()});return c;};
  const past=(c,k,t,p)=>{const l=(c.past??={})[k]??=[];l.push([t,p]);if(l.length>40)l.shift();}; // the last prices, for rise()
  const near=c=>c.info&&c.info.cap>=NEAR[0]&&c.info.cap<=NEAR[1];
  function read(rows,all){
    const t=Date.now();
    for(const x of Array.isArray(rows)?rows:[]){
      if(typeof x?.id!=='string'||x.decimals!==6)continue; // the price offers count with 6 decimals
      if(all&&x.audit?.mintAuthorityDisabled===true&&x.audit?.freezeAuthorityDisabled===true)listed.set(x.id,t); // for the pool practice, any size
      const cap=num(x.mcap)??0;if(!coins.has(x.id)&&(!all||cap<NEAR[0]||cap>NEAR[1]))continue;
      const s=x.stats5m??{},a=x.audit??{},c=slot(x.id);if(all)c.seen=t; // only a list keeps a coin here
      c.info={at:t,cap,price:num(x.usdPrice),name:typeof x.name==='string'?x.name.slice(0,60):'',liq:num(x.liquidity),pool:!!(x.graduatedAt||x.graduatedPool),traders:num(s.numTraders)??0,more:num(s.numNetBuyers),jump:num(s.liquidityChange),holders:num(x.holderCount),top:num(a.topHoldersPercentage),
        mint:a.mintAuthorityDisabled===true,freeze:a.freezeAuthorityDisabled===true,born:Date.parse(x.firstPool?.createdAt??x.createdAt)||null};
      if(c.info.price>0)past(c,'list',t,c.info.price);
    }
  }
  async function find(){
    const t=Date.now(),list=t-listAt>=LIST_MS;
    if(asking||!list&&t-infoAt<INFO_MS||!room())return;
    const first=[...new Set([...held(),...wanted()])],known=[...new Set([...first,...[...coins].filter(([,c])=>!c.info||near(c)||t-c.info.at>OLD_MS).sort((a,b)=>!!a[1].info-!!b[1].info||(b[1].info?.traders??0)-(a[1].info?.traders??0)||b[1].seen-a[1].seen).map(x=>x[0])])].slice(0,100);
    asking=true;
    try{
      if(list){listAt=t;read(await ask(API+LISTS[turn++%LISTS.length]+'?limit=100'),true);}
      else{infoAt=t;if(known.length)read(await ask(API+'search?query='+known.join(',')),false);}
    }catch{/* the next round asks again */}finally{asking=false;}
  }
  async function price(){
    const t=Date.now(),own=held();if(pricing||t-priceAt<PRICE_MS)return;
    for(const [m,c] of coins)if(t-c.seen>KEEP_MS&&!own.includes(m))coins.delete(m);
    for(const m of [...own,...wanted(),...found()])slot(m).seen=t;
    const list=[...new Set([...own,...wanted(),...[...coins].filter(x=>near(x[1])).sort((a,b)=>b[1].info.traders-a[1].info.traders).map(x=>x[0])])].slice(0,MOST);
    if(!list.length)return;
    priceAt=t;
    pricing=true;
    try{
      const parts=[];for(let i=0;i<list.length;i+=30)parts.push(list.slice(i,i+30));
      for(const r of await Promise.allSettled(parts.map(p=>dex(p))))if(r.status==='fulfilled'){okAt=Date.now();for(const q of r.value)take(coins.get(q.mint),q);}
    }finally{pricing=false;}
    for(const m of own)await onPrice(m);
  }
  // The live price: the middle of the two offers. An offer that loses over 15% there and back, or is over 3 times off the pool, is no price.
  // Each coin waits for its own offer only, 4 seconds at most.
  async function look(size){
    const t=Date.now(),all=[...new Set(held())],own=[...new Set(main())],copies=all.filter(m=>!own.includes(m)),last=m=>coins.get(m)?.lookAt??-Infinity,cost=m=>bid&&all.includes(m)&&coins.get(m)?.skim?1:2;
    while(looks.length&&t-looks[0].t>=10000)looks.shift();
    // main = the coins of Ghost Dip itself, three at most (room for seven). They get up to 7 of the 10 questions, so one coin is looked at every 2 seconds, three every 5 and six or seven every 10. The rest is for new coins,
    // and what is still left then for the coins that only the copies hold (every 8 seconds at best; between two looks they go by the pool price).
    const need=own.reduce((n,m)=>n+cost(m),0),gap=Math.min(10000,Math.max(2000,need*1667)),used=f=>looks.filter(f).reduce((n,x)=>n+x.n,0);
    // Then a coin that needs its second price, a followed wallet's coin, a sudden pump, the most traders.
    const dear=m=>t-(coins.get(m).dear??-Infinity)<DEAR_MS,half=m=>{const c=coins.get(m);return c.looks===1&&!!c.live&&t-c.live.at<12000&&!dear(m);};
    // seek = is there an account with a free place? If not, no new coin is asked about.
    const more=!seek()?[]:[...coins.keys()].filter(m=>!all.includes(m)&&t-last(m)>=LIVE_MS&&!dear(m)&&row(m)&&!stop(m)&&eligible({...row(m),change:row(m).change||.01},size))
      .sort((a,b)=>half(b)-half(a)||waiting(b)-waiting(a)||followed(b)-followed(a)||(rise(b)>=10)-(rise(a)>=10)||last(a)-last(b)||coins.get(b).info.traders-coins.get(a).info.traders);
    const due=(l,ms)=>l.filter(m=>t-last(m)>=ms&&base(m)&&!(t-(coins.get(m).asked??-Infinity)<WAIT_MS)).sort((a,b)=>last(a)-last(b)),mine=due(own,gap),list=[];
    let left=ROOM-used(()=>true),share=Math.min(7,Math.ceil(need*10000/gap)),spare=ROOM-share-used(x=>x.kind!=='own'); // what the copies used comes off the part for new coins
    for(const m of mine)if(list.length<2&&cost(m)<=left){list.push(m);left-=cost(m);}
    // A new coin starts only when there is room for its second price too: two prices over 12 seconds apart say nothing.
    let waits=more.filter(half).length+[...coins.keys()].filter(m=>!all.includes(m)&&t-last(m)<LIVE_MS&&coins.get(m).live&&half(m)).length;
    const start=m=>{const second=half(m);if(list.length<2&&left>=2&&spare>=(second?2:2*waits+4)){list.push(m);left-=2;spare-=2;waits+=second?-1:1;}};
    const copy=ms=>{const keep=Math.max(0,share-used(x=>x.kind==='own')-list.filter(m=>own.includes(m)).length)+2*Math.max(0,waits),m=due(copies,ms).find(x=>!list.includes(x));if(m&&spare>=cost(m)&&list.length<2&&left-cost(m)>=keep){list.push(m);left-=cost(m);spare-=cost(m);}};
    // Second prices first. Then 10 seconds for the copies and 20 seconds for new coins, in turn. With no new coin in sight the copies go every 8 seconds.
    more.filter(half).forEach(start);
    // A coin of the copies that has waited half a minute goes before anything new, whatever the turn: with steady timing it could wait for minutes.
    const late=due(copies,30000).find(x=>!list.includes(x));
    if(late&&list.length<2&&spare>=cost(late)&&left-cost(late)>=Math.max(0,share-used(x=>x.kind==='own')-list.filter(m=>own.includes(m)).length)){list.push(late);left-=cost(late);spare-=cost(late);}
    if(!more.length&&!waits)copy(8000);else if(Math.floor(t/10000)%3===0){copy(12000);copy(12000);}
    more.filter(m=>!half(m)).forEach(start);
    await Promise.all(list.map(async m=>{
      const c=coins.get(m),q=base(m),n=cost(m);
      looks.push({t,kind:own.includes(m)?'own':all.includes(m)?'copy':'new',n});c.asked=c.lookAt=t;let b,s;
      try{if(n===1){s=await bid(q);b=s/c.skim*(2-c.skim);}else{const o=await offer(q);b=o?.buy?.price;s=o?.sell?.price;}}catch{/* no offer */}finally{if(c.asked===t)c.asked=null;}
      const now=Date.now();
      if(now-t>WAIT_MS||!(b>0&&s>0&&s/b>=.85)||!(b/q.price<3&&b/q.price>1/3)){c.looks=0;return;}
      const mid=(b+s)/2;if(n===2){c.skim=s/mid;c.costly=s/b<fairFor(size,q.cap)?(c.costly??0)+1:0;c.dear=c.costly>=2?now:-Infinity;} // how far a sale is under the middle, so that one question is enough the next time
      c.looks=c.live&&now-c.live.at<12000?(c.looks??0)+1:1;c.live={price:mid,sell:s,at:now};past(c,'live',now,mid);
      (c.line??=[]).push(mid);if(c.line.length>60)c.line.shift();if(all.includes(m))await onPrice(m);
    }));
  }
  // One strange row must not sell a coin: another pool with another price waits a minute, and an empty pool must be seen twice in a row.
  function take(c,q){
    if(!c||q.curve&&c.info?.pool)return; // it left the curve: that price is old
    if(q.curve)q={...q,liq:c.info?.liq??0};
    // Empty = it lost three quarters of what was in it a few minutes ago. A small pool alone is not empty.
    const was=c.q,empty=!q.curve&&q.liq<Math.max(GONE,(c.goodLiq??0)/4);
    if(was&&q.pair!==was.pair&&q.at-was.at<60000&&Math.abs(q.price/was.price-1)>.1)return;
    const told=q.priceAt??q.at; // the same stored answer twice is one look
    if(!q.curve&&!(told<=c.liqAt)){c.goodLiq=Math.max(empty?0:q.liq,(c.goodLiq??0)*.97);c.liqAt=told;} // it forgets slowly: half in about 4 minutes
    if(!empty){c.low=0;c.good=q.price;if(!(told<=c.toldAt)){past(c,'pool',told,q.price);c.toldAt=told;}}else if(!c.low||told-c.lowAt>5000){c.low=(c.low??0)+1;c.lowAt=told;}
    if(empty&&c.good&&c.low<2)return;
    // What an empty pool pays for a $10 sale: never more than the last good price.
    c.q=empty&&c.good?{...q,price:Math.max(1e-15,Math.min(q.price,c.good)*(q.liq/2)/(q.liq/2+10))}:q;
  }
  const row=m=>{const c=coins.get(m),q=c?.q;return q&&Date.now()-q.at<25000?{...q,at:Date.now(),source:'market',...(c.info?.name?{name:c.info.name}:{})}:null;};
  // The last known row, however old, or Jupiter's numbers: what a live price of a held coin is put on.
  const base=m=>{const c=coins.get(m),i=c?.info;return c?.q??(i?.price>0&&i.cap>0?{mint:m,cap:i.cap,price:i.price,native:i.price,at:i.at,priceAt:i.at,dex:'jupiter',liq:0}:null);};
  // How many percent the newest price is above the lowest of the 2 minutes before it.
  // Each source is compared only with itself: two sources can be some percent apart.
  const rise=m=>Math.max(0,...Object.values(coins.get(m)?.past??{}).map(l=>{const [t,p]=l.at(-1),low=l.filter(x=>x[0]>=t-JUMP_MS&&x[1]>0).reduce((n,x)=>Math.min(n,x[1]),p);return Date.now()-t<40000?(p/low-1)*100:0;}));
  // The live price, else the pool price if that is the newer one. An old price never takes the place of a newer one: then there is none for a moment.
  const quote=m=>{
    const q=row(m),l=coins.get(m)?.live,b=base(m);
    if(l&&b&&Date.now()-l.at<12000)return {...b,source:'market',...(coins.get(m).info?.name?{name:coins.get(m).info.name}:{}),price:l.price,sell:l.sell,cap:b.cap*l.price/b.price,native:b.native*l.price/b.price,at:l.at,priceAt:l.at};
    return q&&(!l||(q.priceAt??0)>l.at)?q:null;
  };
  // Why it may not be bought, or null. It needs two live prices, so that "rising" compares like with like.
  const why=m=>stop(m)??(jump&&!(rise(m)>=jump)?'no sudden jump':null)??(coins.get(m).looks>=2&&Date.now()-coins.get(m).live.at<12000?null:'waiting for a live price');
  function stop(m){
    const c=coins.get(m),i=c?.info,q=row(m);if(!i||!q)return 'not known';
    return Date.now()-i.at>OLD_MS?'its numbers are too old':sold(m)?'its creator has sold':c.low>0?'almost nothing in its pool':!(i.traders>=TRADERS)?'fewer than '+TRADERS+' different traders':!i.mint?'more of it can be printed':!i.freeze?'it can be frozen':!(i.top!==null&&i.top<=50)?'few wallets own most of it'
      :followed(m)>0||i.more>=CROWD?null:'not enough more buyers than sellers';
  }
  return {
    // Once a second. Nothing waits for it.
    round:(size=WIDE)=>Promise.all([find(),price().then(()=>look(size))]),
    rise,quote,quotes:()=>[...coins.keys()].map(quote).filter(Boolean),trades:()=>[],
    // The coins of any size whose supply cannot grow and that cannot be frozen, as the lists showed them lately: the pool practice (pools.mjs).
    safe(){for(const [m,t] of listed)if(Date.now()-t>KEEP_MS)listed.delete(m);return [...listed.keys()];},
    // Why a coin is not safe to buy, whoever wants it, or null: the checks of stop() without those on how busy it is (callouts.mjs).
    basic(m){const c=coins.get(m),i=c?.info;if(!i||!row(m))return 'not known';return Date.now()-i.at>OLD_MS?'its numbers are too old':sold(m)?'its creator has sold':c.low>0?'almost nothing in its pool':!i.mint?'more of it can be printed':!i.freeze?'it can be frozen':!(i.top!==null&&i.top<=50)?'few wallets own most of it':null;},
    traders:m=>{const i=coins.get(m)?.info;return i&&Date.now()-i.at<=OLD_MS?i.traders:null;},
    safetyOf:m=>({verdict:why(m),...(quote(m)&&coins.get(m).low>=2?{exit:'liquidity is gone'}:{})}),
    status:()=>({up:Date.now()-okAt<25000,big:true,mints:[...coins.keys()].filter(row).length,lastMsgAt:okAt,why}),
    line:m=>[...coins.get(m)?.line??[]], // the last live prices of a coin, for the desk
    // The numbers for the models.
    about(m){
      const q=quote(m),i=coins.get(m)?.info;if(!q)return null;
      const n={capUsd:Math.round(q.cap),liquidityUsd:Math.round(q.liq),liquidityChangePct5min:i?.jump??null,upPctLast2Minutes:Math.round(rise(m)*10)/10,buys5min:q.buys,sells5min:q.sells,changePct5min:q.change,volumeUsd5min:Math.round(q.volume),differentTraders5min:i?.traders??null,moreBuyersThanSellers5min:i?.more??null,followedWalletsBought:followed(m)};
      return {price:q.price,name:q.name??'',start:{...n,ageHours:i?.born?Math.round((Date.now()-i.born)/36e5):null,holders:i?.holders??null,topHoldersPct:i?.top??null},now:n};
    },
    // For the desk: how many coins are watched, and what stops a buy now. traders = the least number of different traders.
    view(size,traders){
      const l=this.quotes().filter(q=>q.cap>=size.capMin&&q.cap<=size.capMax),n={};let ready=0;
      for(const q of l){const w=stop(q.mint)??((this.traders(q.mint)??0)<traders?'fewer than '+traders+' different traders':eligible(q,size)?why(q.mint):'too few buys or not rising');if(w)n[w]=(n[w]??0)+1;else ready++;}
      return {up:this.status().up,watched:l.length,ready,no:Object.entries(n).sort((a,b)=>b[1]-a[1]).slice(0,3)};
    }
  };
}
