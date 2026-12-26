// The pool practice: practice money put into trading pools for a share of the fees that traders pay there, as the owner asked on 2026-12-25.
// Paper only: it reads what is in the pools and books what would have happened. Nothing is signed or sent.
// One SOL of it stays in the big SOL to dollar pool to compare; three go to the coin pools that pay most for what is in them.
// A share in a pool is not safe money: when the price moves, the share moves with the square root of it.
import {SOL_USD} from './bigrules.mjs';

export const CALM='58oQChx4yWmvKdwLLZzBi4ChoCc2fqCUWBkwMihLYQo2'; // Raydium's SOL to dollar pool
// stake = one SOL a pool. A coin pool must be a day old, hold $20k, trade $50k a day and pay 0.5% a day for what is in it. A coin in free fall
// or far up is not joined. A pool is left when the coin is 20% down or 50% up, when others take 40% of the money out, or when it pays under a
// third of that 0.5% for 6 hours. TP1 and TP2 (the owner's rule of 2026-12-26): half is taken out at 25% up, and then the rest leaves at the
// price it began with or, TP2, at 50% up. On past prices this lost a little less than one target, not more than that (JOURNAL.md, test 37). After a day it may move to a pool that pays twice as much. A coin that was left is not joined again for a
// day. Stricter rules (1% a day, no coin 20% down or 30% up) left nothing to join on the real market.
export const POOL={stake:SOL_USD,start:4*SOL_USD,slots:3,minAge:86400000,minLiq:20000,minVol:50000,minYield:.005,fall:.2,tp1:.25,rise:.5,pulled:.6,dryMs:6*3600000,holdMs:86400000,better:2,coolMs:86400000,goneMs:86400000,restMs:3600000,scanMs:600000,dtMs:300000,odd:3,look:300};
const SOL='So11111111111111111111111111111111111111112',API='https://api.dexscreener.com/';
const num=x=>typeof x==='number'&&Number.isFinite(x)?x:0;
const far=(a,b)=>a/b>POOL.odd||b/a>POOL.odd;

// The part of each trade that goes to the people who put money in the pool. null = a kind of pool that needs more than putting money in.
export function feeRate(q){
  if(q?.dex==='pumpswap')return typeof q.mint==='string'&&q.mint.endsWith('pump')&&q.cap/q.solUsd<420?.0002:.002; // under 420 SOL pump keeps nearly all of it
  if(q?.dex==='raydium'){const l=q.labels??[];return !l.length?.0022:l.length===1&&l[0]==='CPMM'?.002:null;}
  return null;
}
// What a pool pays a day for each dollar in it. When the last 6 hours were quieter than the day, they count.
export const dailyYield=(q,rate)=>q.liq>0?rate*Math.min(q.vol24,4*q.vol6)/q.liq:0;
// What a share is worth now, as a part of what went in: the square root of the price in the pool, times what the other coin in it did.
export const valueRatio=(p,q)=>Math.sqrt(q.native/p.native0)*q.quoteUsd/p.quote0;
export function why(q,t){
  if(feeRate(q)===null)return 'not a pool type it can join';
  if(q.quote!==SOL)return 'not priced in SOL';
  if(!(q.born>0&&t-q.born>=POOL.minAge))return 'younger than 1 day';
  if(!(q.native>0&&q.quoteUsd>0))return 'no price';
  if(!(q.liq>=POOL.minLiq))return 'too little money in it';
  if(!(q.vol24>=POOL.minVol))return 'too little trading in it';
  if(q.ch24<-40||q.ch6<-25)return 'falling';
  if(q.ch24>100||q.ch6>60)return 'jumping';
  return dailyYield(q,feeRate(q))<POOL.minYield?'pays too little':null;
}
// One DEX Screener row, or null.
function poolRow(r){
  const native=Number(r?.priceNative),price=Number(r?.priceUsd),mint=r?.baseToken?.address,pair=r?.pairAddress,quote=r?.quoteToken?.address;
  if(r?.chainId!=='solana'||!(native>0&&price>0)||typeof mint!=='string'||typeof pair!=='string')return null;
  return {mint,pair,quote,native,price,dex:r.dexId,labels:r.labels,quoteUsd:price/native,solUsd:quote===SOL?price/native:price,liq:num(r.liquidity?.usd),vol5:num(r.volume?.m5),vol6:num(r.volume?.h6),vol24:num(r.volume?.h24),ch6:num(r.priceChange?.h6),ch24:num(r.priceChange?.h24),cap:num(r.marketCap),born:num(r.pairCreatedAt)||null};
}

// coins() = the coins to look at. ask(url) = DEX Screener's answer. offer(q) = an offer to buy and to sell a coin now; null = it was refused;
// false = no answer came for this coin; undefined = no offer can be asked for right now.
export function createPools({state,coins,ask,offer=async()=>null,now=Date.now,on=()=>true,save=()=>{}}){
  let busy=false,scanAt=-Infinity;
  // What part of a dollar comes back from buying and selling at once. The dollar pool needs no offer.
  const there=async q=>{const o=await offer(q).catch(()=>undefined);return o?o.sell.price/o.buy.price:o;}; // or null, false, undefined, as the offer said
  // The deepest pool of each coin, and of those the ones that may be joined, the best paying first.
  async function scan(t,skip){
    const list=coins().filter(m=>!skip.has(m)).slice(0,POOL.look),best=new Map();
    for(let i=0;i<list.length;i+=30){
      const rows=await ask(API+'tokens/v1/solana/'+list.slice(i,i+30).join(','));
      for(const q of (Array.isArray(rows)?rows:[]).map(poolRow))if(q&&q.quote===SOL&&feeRate(q)!==null&&list.includes(q.mint)&&!(best.get(q.mint)?.liq>=q.liq))best.set(q.mint,q);
    }
    return [...best.values()].filter(q=>!why(q,t)).map(q=>({...q,yield:dailyYield(q,feeRate(q))})).sort((a,b)=>b.yield-a.yield);
  }
  function join(q,rt,t){
    const B=state.pools,stake=Math.min(POOL.stake,B.cash);if(!q||stake<POOL.stake/2)return;
    // Half of the money is swapped into the coin, at 1% and half the gap between buying and selling. SOL into dollars costs about 0.1%.
    const calm=q.pair===CALM,cost=stake/2*((calm?.001:.01)+(1-rt)/2)+.02;
    B.cash-=stake;
    B.open.push({mint:q.mint,pair:q.pair,calm,joined:t,at:t,native0:q.native,quote0:q.quoteUsd,liq0:q.liq,liq:q.liq,native:q.native,ratio:1,inPool:stake-cost,cost,fees:0,yield:dailyYield(q,feeRate(q)??0),dry:null});
  }
  // What it costs to turn a share of this worth back into money: the coin half is sold at 1% and half the gap between buying and selling.
  const outCost=async(value,q)=>value>0?value/2*(.01+(1-(await there(q)||.97))/2)+.02:0;
  // TP1: half of the share is taken out. What it brought is kept with the pool until the rest leaves too.
  async function takeHalf(p,q,t){
    const B=state.pools,part=p.inPool/2,value=part*valueRatio(p,q),out=await outCost(value,q);
    B.cash+=value-out;p.cost+=out;p.inPool-=part;p.half={at:t,inPool:part,price:value-part};B.sum.tp1=(B.sum.tp1??0)+1;
  }
  // q = the pool's row now, or null when the pool is gone: then nothing comes back. two = it leaves at TP2. All is counted after the price offer came.
  async function leave(p,q,t,reason,two=false){
    const B=state.pools,value=q?p.inPool*valueRatio(p,q):0,out=await outCost(value,q);
    const cost=p.cost+out,price=value-p.inPool+(p.half?.price??0),net=p.fees+price-cost;
    B.cash+=value+p.fees-out;B.sum.fees+=p.fees;B.sum.price+=price;B.sum.cost+=cost;B.sum.n++;
    if(two){B.sum.tp2=(B.sum.tp2??0)+1;if(!p.half)B.sum.tp1=(B.sum.tp1??0)+1;}
    B.done.unshift({mint:p.mint,in:p.joined,out:t,inPool:p.inPool+(p.half?.inPool??0),fees:p.fees,price,cost,net,why:reason});B.done.length=Math.min(B.done.length,50);
    B.cool[p.mint]=t+POOL.coolMs;B.open.splice(B.open.indexOf(p),1);
  }
  async function update(p,q,t){
    if(!q){
      // Gone only after a whole day of looks without it. After a break (stopped, or no answer) the count starts again.
      if(!p.missing||t-p.missing.seen>POOL.dtMs)p.missing={from:t};
      p.missing.seen=t;
      if(!p.calm&&t-p.missing.from>POOL.goneMs)await leave(p,null,t,'the pool is gone');return;
    }
    delete p.missing;
    // A price 3 times off is believed only when it is seen twice.
    if(far(q.native,p.native)&&!(p.odd&&Math.abs(q.native/p.odd-1)<.2)){p.odd=q.native;return;}
    delete p.odd;
    // A row that does not say what is in the pool proves nothing about it. While it is draining, or when half of it is suddenly gone, our
    // share is counted against what was in it before, and a drained amount is never taken for the new normal.
    const rate=feeRate(q)??0,ratio=valueRatio(p,q),mine=p.inPool*ratio,thin=q.liq>0&&q.liq<p.liq0*ratio*POOL.pulled;
    const liq=q.liq>0?thin||q.liq<p.liq/2?Math.max(p.liq,q.liq):q.liq:null;
    if(liq!==null){
      p.fees+=rate*q.vol5*Math.max(0,Math.min(POOL.dtMs,t-p.at))/POOL.dtMs*mine/(liq+mine); // our part of the last 5 minutes' trading
      p.yield=dailyYield(q,rate);if(!thin||p.calm)p.liq=q.liq;delete p.blank;
    }else{if(!p.blank||t-p.blank.seen>POOL.dtMs)p.blank={from:t};p.blank.seen=t;}
    p.at=t;p.native=q.native;p.ratio=ratio;
    if(p.calm)return;
    const moved=q.native/p.native0-1,by=Math.round(Math.abs(moved)*100)+'%';
    p.dry=p.yield<POOL.minYield/3?p.dry??t:null;
    p.thin=thin?(p.thin??0)+1:0;
    const reason=moved<=-POOL.fall?'the coin fell '+by:moved>=POOL.rise?(p.half?'TP2':'TP1 and TP2')+': the coin rose '+by:p.half&&moved<=0?'it was back at the price it began with, after TP1':p.thin>=2?'others pulled out their money':p.dry!==null&&t-p.dry>=POOL.dryMs?'the trading dried up':p.blank&&t-p.blank.from>POOL.goneMs?'it no longer says what is in it':null;
    if(reason)await leave(p,q,t,reason,moved>=POOL.rise);
    else if(!p.half&&moved>=POOL.tp1)await takeHalf(p,q,t);
  }
  async function look(){
    const d=await ask(API+'latest/dex/pairs/solana/'+[...new Set([CALM,...(state.pools?.open??[]).map(p=>p.pair)])].join(','));
    const rows=new Map((d?.pairs??[]).map(poolRow).filter(Boolean).map(q=>[q.pair,q]));
    if(!rows.has(CALM)||!on())return; // no full answer: nothing changes
    const t=now(),B=state.pools??={start:POOL.start,cash:POOL.start,since:t,open:[],done:[],cool:{},sum:{fees:0,price:0,cost:0,n:0}};
    B.no??={}; // coins whose price offer was refused
    for(const p of [...B.open])await update(p,rows.get(p.pair)??null,t);
    for(const list of [B.cool,B.no])for(const m in list)if(list[m]<=t)delete list[m];
    if(!B.open.some(p=>p.calm))join(rows.get(CALM),1,t);
    const held=()=>B.open.filter(p=>!p.calm),old=held().filter(p=>t-p.joined>=POOL.holdMs);
    if((held().length<POOL.slots||old.length)&&t-scanAt>=POOL.scanMs){
      scanAt=t;
      const found=await scan(t,new Set([...B.open.map(p=>p.mint),...Object.keys(B.cool),...Object.keys(B.no)]));
      let i=0,shut=false;
      // The offer for one coin: a refusal rests that coin for an hour; when none can be asked for, the rest wait for the next look.
      const offered=async q=>{const rt=await there(q);if(rt===undefined)shut=true;else if(rt===false)B.no[q.mint]=t+2*POOL.scanMs;else if(rt===null||rt<.97)B.no[q.mint]=t+POOL.restMs;return rt;};
      while(!shut&&held().length<POOL.slots&&i<found.length&&B.cash>=POOL.stake/2){const q=found[i++],rt=await offered(q);if(rt)join(q,rt,t);}
      // With no place free, a pool that pays twice as much takes the place of the weakest one that has had its day.
      // After TP1 only half a share is left: when that and the free money cannot pay for the better pool, it stays.
      const weak=old.filter(p=>B.open.includes(p)&&!p.odd&&!p.missing&&!p.blank).sort((a,b)=>a.yield-b.yield)[0],q=found[i];
      if(!shut&&held().length>=POOL.slots&&weak&&q&&q.yield>=POOL.better*weak.yield&&rows.has(weak.pair)&&B.cash+weak.inPool*weak.ratio*.97+weak.fees>=POOL.stake/2){
        const rt=await offered(q);if(rt){await leave(weak,rows.get(weak.pair),t,'a better pool pays more');join(q,rt,t);}
      }
    }
    save();
  }
  return {
    // Once a minute. Without an answer nothing changes.
    async tick(){if(busy||!on())return;busy=true;try{await look();}catch{/* the next minute asks again */}finally{busy=false;}}
  };
}
// For the page. All money in dollars.
export function poolsView(state,running){
  const B=state.pools;if(!B)return null;
  const open=B.open.map(p=>{const value=p.inPool*p.ratio,price=value-p.inPool+(p.half?.price??0);return {mint:p.mint,calm:p.calm,half:!!p.half,since:p.joined,value,fees:p.fees,price,cost:p.cost,net:p.fees+price-p.cost,perDay:p.blank?null:p.yield};});
  const sum=(k,done)=>open.reduce((n,p)=>n+p[k],done);
  const fees=sum('fees',B.sum.fees),price=sum('price',B.sum.price),costs=sum('cost',B.sum.cost),net=fees+price-costs;
  return {start:B.start,value:B.start+net,net,fees,price,costs,since:B.since,closed:B.sum.n,tp1:B.sum.tp1??0,tp2:B.sum.tp2??0,running:!!running,open,done:B.done.slice(0,10)};
}
