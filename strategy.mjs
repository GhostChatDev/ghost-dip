import {heldMints,seat,inPairs} from './held.mjs';
import {ROLES,pipeline,aiRoom,aiLimitOf,aiToday,aiState,aiTotal} from './roles.mjs';
const endpoint='https://api.dexscreener.com';
export const address=s=>typeof s==='string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);
export const positive=x=>Number.isFinite(x)&&x>0;
export const day=()=>new Date(Date.now()).toISOString().slice(0,10); // Date.now so a replay's clock moves the day too
// Named settings for the entry and the exits. Live and paper use these defaults, unchanged from before.
// A replay may try other values per rule set (replay.mjs --rules file); the running bot never changes them by itself.
// takeProfitPct: sell when the price is 20% over the entry price (fees still come off). stopLossPct: sell when the price is 8% under
// the entry price (strict: checked on every trade and every scan, before the time rule). One stop: 8%.
// stopPct 12 stays in RULES only so old replay rule files keep loading; it never decides an exit.
export const RULES={capMin:8000,capMax:15000,exitCap:35000,profitUsd:50,stopPct:12,timeMs:600000,stake:5,stakePct:0.1,takeProfitPct:20,stopLossPct:8,maxRise:60,buyRatio:2,hold:1};
// The paper bot's own rules (the owner's choice): any rise in 5 minutes (0 = no limit), 1.5 buys for each sell, up to 3 coins at once.
// Real money does not use them: it never passes rules, so it stays on RULES.
export const PAPER=Object.freeze({...RULES,maxRise:0,buyRatio:1.5,hold:3});
export const book=cash=>({cash,daily:0,day:day(),pos:null,pending:null,log:[],seen:{},last:null});
export function rollover(b){if(b.day!==day()){b.day=day();b.daily=0;}}
export async function request(url,options={},api=fetch,ms=8000){
  const res=await api(url,{...options,redirect:'error',signal:AbortSignal.timeout(ms)});
  if(!res.ok)throw Object.assign(Error('Service unavailable'),{status:res.status});
  return res.json();
}
export async function scan(mints=[],api=fetch,held=false){
  if(!mints.length){
    const profiles=await request(endpoint+'/token-profiles/latest/v1',{},api);
    mints=profiles.filter(p=>p.chainId==='solana').map(p=>p.tokenAddress);
  }
  const ids=[...new Set(mints.filter(address))].slice(0,30);
  if(!ids.length)return [];
  const at=Date.now();
  const rows=await request(endpoint+'/tokens/v1/solana/'+ids.join(','),{},api);
  // A held coin may have moved to PumpSwap; it is still priced so it can be sold. New entries stay on pumpfun.
  const venues=held?['pumpfun','pumpswap']:['pumpfun'];
  const found=rows.filter(r=>r.chainId==='solana'&&venues.includes(r.dexId)&&ids.includes(r.baseToken?.address)&&
    r.quoteToken?.address==='So11111111111111111111111111111111111111112').map(r=>({
      mint:r.baseToken.address,cap:r.marketCap,price:Number(r.priceUsd),native:Number(r.priceNative),at,
      // DEX Screener gives no trade time: `at` is when WE fetched it, so the price age is unknown.
      fetchedAt:at,priceAge:'unknown',dex:r.dexId,liq:Number(r.liquidity?.usd)||0,...(typeof r.baseToken.name==='string'?{name:r.baseToken.name.slice(0,60)}:{}),
      buys:r.txns?.m5?.buys,sells:r.txns?.m5?.sells,change:r.priceChange?.m5,volume:r.volume?.m5
    })).filter(valid);
  const best=new Map();
  for(const q of found)if(!best.has(q.mint)||q.liq>best.get(q.mint).liq)best.set(q.mint,q);
  return [...best.values()];
}
export function valid(q){return address(q?.mint)&&positive(q.price)&&positive(q.cap)&&
  positive(q.at)&&Date.now()>=q.at&&Date.now()-q.at<12000;}
export function eligible(q,r=RULES){return valid(q)&&q.cap>=r.capMin&&q.cap<=r.capMax&&Number.isInteger(q.buys)&&q.buys>=15&&
  Number.isInteger(q.sells)&&q.sells>=0&&q.buys>=r.buyRatio*q.sells&&positive(q.change)&&(!r.maxRise||q.change<=r.maxRise)&&positive(q.volume)&&q.volume>=500;}

export async function review(ai,q,key,save,api=fetch){
  if(!key||ai.pending||!Number.isFinite(ai.spent)||ai.spent<0||aiRoom(ai)<0.01)return false;
  const {cap,buys,sells,change,volume}=q;
  ai.pending={at:Date.now(),mint:q.mint};save();
  const data=await request('https://openrouter.ai/api/v1/chat/completions',{
    method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},
    body:JSON.stringify({model:'deepseek/deepseek-v4.1-flash-1214',max_tokens:128,
      provider:{max_price:{prompt:1,completion:2,request:0}},
      messages:[{role:'system',content:'Veto risky Pump.fun momentum. Given USD cap, five-minute buys, sells, percent change and USD volume, return PASS only for sustained broad demand. Otherwise return SKIP. No explanation.'},
        {role:'user',content:JSON.stringify({cap,buys,sells,change,volume})}]})
  },api);
  const cost=data.usage?.cost;
  if(!Number.isFinite(cost)||cost<0)throw Error('Unknown charge');
  ai.spent=Number((ai.spent+cost).toFixed(6));
  const answer=data.choices?.[0];
  const pass=answer?.finish_reason==='stop'&&answer.message?.content==='PASS'&&ai.spent<=aiLimitOf(ai);
  ai.log.push({...ai.pending,cost,input:data.usage.prompt_tokens,output:data.usage.completion_tokens,pass});
  ai.pending=null;save();return pass;
}
// Before a paper or live buy, once AI is switched on: five steps in order (research, decision, risk, execution, exit) in roles.mjs.
// Code still sizes and places the order. A used-up allowance makes no entry: no model can be asked, so the pipeline fails.
// A timeout or unknown charge turns AI off (the charge is kept) and rules-only carries on until `ai clear` and `ai on`:
// that is what test 5a in tests/safety.test.mjs, on the main branch, requires. AI never switched on is the rules-only start (plan.md).
// With `strict` (the hosted desk, AI on): off, failed or over the limit means NO buy. A failure turns the AI off for a short
// while (aiFailed, aiRetry): the hosted desk has no terminal for `ai clear`, so it must come back by itself. The old rules-only path (test 5a) stays for the terminal.
export function gate(ai,key,save,paid,api=fetch,strict=false,opts={}){
  return async q=>{
    if(strict){if(!paid()||!aiState(ai,key).ok)return false;return (await pipeline(ai,q,key,save,api,opts).catch(e=>{aiFailed(ai,e);save();return {pass:false};})).pass;}
    if(!paid()||ai.off)return true;
    try{return (await pipeline(ai,q,key,save,api,opts)).pass;}
    catch{ai.off=true;save();return false;}
  };
}
// Money booked for a call without an answer, by day: the cost line on the desk names it (aiBill in roles.mjs).
export const setAside=(ai,usd)=>{const d=ai.day??day();ai.aside={day:d,usd:Number(((ai.aside?.day===d?ai.aside.usd:0)+usd).toFixed(6))};};
// Clears an unknown charge. The worst-case $0.01 is added to spend; AI stays off until `ai on`.
export function clearAi(ai){
  if(!ai.pending)return false;
  ai.spent=Number((ai.spent+0.01).toFixed(6));ai.total=Number((aiTotal(ai)+0.01).toFixed(6));setAside(ai,0.01);ai.pending=null;ai.off=true;return true;
}
// A failed call on the hosted desk. OpenRouter turned it down before a model ran (these statuses): nothing was charged. Any other
// failure: the charge is unknown and stays pending. Either way the AI rests, longer after each failure in a row, at most 10 minutes.
const TURNED_DOWN={401:'OpenRouter refused the AI key: check the key',402:'OpenRouter has no credit left: add credit there',403:'OpenRouter refused the AI key: check the key',429:'The AI is busy (too many calls)'};
export function aiFailed(ai,e,now=Date.now()){
  const no=TURNED_DOWN[e?.status];
  ai.failed={role:ai.pending?.role,at:now}; // which question: only its answer ends the count (ask in roles.mjs)
  if(no)ai.pending=null;
  ai.fails=(ai.fails??0)+1;ai.off=true;
  ai.wait={until:now+(no&&e.status!==429?10:Math.min(10,2**(ai.fails-1)))*60000,status:e?.status??null,why:(no??'The AI did not answer')+'. No entry now; it tries again by itself within 10 minutes'};
}
// Nobody tells the cost of a cut-off call, so it is booked high: the most this step ever cost, at least 5 cents with a web search.
// owed = the part the AI account (brain.mjs) still has to write down as its own.
export function bookPending(ai){
  if(!ai.pending)return;
  const id=ai.pending.role,r=ROLES.find(x=>x.id===id),cost=Math.max(r&&!r.web?0.02:0.05,...(ai.log??[]).filter(x=>x?.role===id&&Number.isFinite(x.cost)).map(x=>x.cost));
  aiTotal(ai);ai.spent=Number((ai.spent+cost).toFixed(6));ai.total=Number((ai.total+cost).toFixed(6));setAside(ai,cost);if(ai.pending.pick)ai.owed=(ai.owed??0)+cost;ai.pending=null;
}
// After the rest (or at once with `boot`: a restart, or a new key) the AI may be asked again. An unknown charge is booked
// first, so the daily limit still holds. Call it only while no AI call is running.
export function aiRetry(ai,{now=Date.now(),boot=false}={}){
  if(!ai.pending&&!ai.off)return false;
  if(!boot&&now<(ai.wait?.until??(ai.pending?.at??0)+60000))return false;
  bookPending(ai);
  ai.off=false;ai.wait=null;if(boot){ai.fails=0;delete ai.failed;}return true;
}
// The owner's desk key makes room for the server's own key only when OpenRouter refused that very key (`asked` = the key used last).
export const refusedKey=(ai,userKey,asked,serverKey)=>ai.wait?.status===401&&!!userKey&&userKey===asked&&!!serverKey;
// What OpenRouter said last about a key: {key,ok} after an answer, {key,no:status} after a refusal, null when nobody knows. On your own machine
// (not strict) a failed call does not say why.
export const keyProof=(was,asked,ai,answered,strict)=>[401,402,403].includes(ai.wait?.status)?{key:asked,no:ai.wait.status}:!strict&&ai.off?null:answered?{key:asked,ok:true}:was;
// The AI gate of one scan, with a memory. A coin the AI was asked about rests, so one coin cannot use up the day's AI money: after a
// "no" for restMs, after five times "yes" that did not end in a buy (the price moved, no quote) for 3 minutes. A failed call or a
// reached limit is no answer about the coin and is not remembered. yes (paper only): coin -> until when its five times "yes" holds. The
// answers take many seconds and the price moves meanwhile, so the next scans may still buy on it; every price and safety check runs again. done(held) comes after the scan, with the coin now held.
export const YES_MS=120000;
export function restGate(aiGate,ai,resting,yes=null){
  let passed=null;
  return {
    approve:async q=>{
      if(resting.get(q.mint)>Date.now())return false;
      if(yes?.get(q.mint)>Date.now())return true;
      const n=ai.log.length,ok=await aiGate(q),x=ai.log.at(-1);
      if(ai.log.length>n&&x.mint===q.mint){if(ok){if(yes)yes.set(q.mint,Date.now()+YES_MS);else passed=q.mint;}else if(x.pass===false)resting.set(q.mint,Date.now()+restMs(x.cut?'':x.role));}
      return ok;
    },
    done:now=>{
      const held=Array.isArray(now)?now:[now]; // the coin held, or the coins
      if(yes)for(const [mint,until] of yes)if(held.includes(mint))yes.delete(mint);else if(until<=Date.now()){yes.delete(mint);resting.set(mint,Date.now()+180000);}
      if(passed&&!held.includes(passed))resting.set(passed,Date.now()+180000);passed=null;
    }
  };
}
// Real mode has no "next coin" of its own in step(): resting coins are left out of the scan, the held one never (it must be sold).
export const awake=(rows,resting,held)=>rows.filter(r=>r.mint===held||!(resting.get(r.mint)>Date.now()));
// How long a coin rests after the AI's no: a scam warning 10 minutes, weak numbers 3 (they can get better).
export const restMs=role=>(role==='research'?10:3)*60000;
// The gate is strict whenever the server asked for the AI (hosted and GHOST_AI=on), key or no key: no AI, no buy.
export const strictAi=(env,paid)=>env.GHOST_HOSTED==='on'&&(paid||env.GHOST_AI==='on');
// The all-time AI cost for the desk and the profit figures (it never resets).
export const aiCost=aiTotal;
// Live needs 200 paper closes with a net profit after trade fees and paid AI cost.
export function liveGate(b,aiSpent=0){
  let cost=0,open=false,net=0,closes=0;
  for(const f of inPairs(b.log)){
    if(f.mode!=='paper')continue;
    if(f.side==='buy'){cost=f.price*f.qty+f.fee;open=true;continue;}
    if(!open)continue; // a sell with no open buy is not a close and is never counted as profit
    net+=f.qty*f.price-f.fee-cost;closes++;open=false;
  }
  net-=aiSpent;
  const ok=closes>=200&&net>0;
  const reason=closes<200?`Need 200 paper closes (have ${closes})`:net>0?'ok':`Paper net after fees and AI cost is $${net.toFixed(2)}, must be above $0`;
  return {ok,closes,net,reason};
}
// Honest paper entry: a buy quote and a sell-back quote from Jupiter (GET /swap/v2/order, no key, quote only: no taker, so no
// transaction is returned). Tokens have 6 decimals, SOL 9. Prices are USD per token. Any failure gives null: nothing is guessed.
// The pool's own fee on the Pump.fun curve. A Jupiter quote is already after it (measured: tests/quotefee.test.mjs), so a fill at
// a quoted price must not pay it again.
export const POOL_FEE=0.0125;
export const QUOTE_BAND=1.5; // the quoted buy price must be within 1.5x (up or down) of the price seen on the scan
// The money of one buy of a coin with this market cap: rules may give more for a bigger coin (bigrules.mjs). Never more than the book's share.
export const sizeUsd=(r,cap)=>r.bigger?.find(([over])=>cap>over)?.[1]??r.stake;
export const stakeUsd=(b,r=RULES,cap)=>Math.min(sizeUsd(r,cap),b.cash*r.stakePct);
const JUP='https://api.jup.ag/swap/v2/order',WSOL='So11111111111111111111111111111111111111112';
export async function jupQuote({mint,usd,solUsd,api=fetch}){
  if(!address(mint)||!positive(usd)||!positive(solUsd))return null;
  const ask=async(inputMint,outputMint,amount)=>{
    const d=await request(JUP+'?'+new URLSearchParams({inputMint,outputMint,amount:String(amount)}),{},api);
    const out=Number(d?.outAmount);
    return positive(out)?{out,router:typeof d.router==='string'?d.router:null}:null;
  };
  try{
    const buy=await ask(WSOL,mint,Math.round(usd/solUsd*1e9));
    if(!buy)return null;
    const sell=await ask(mint,WSOL,Math.round(buy.out));
    if(!sell)return null;
    const tokens=buy.out/1e6,back=sell.out/1e9*solUsd;
    return {at:Date.now(),buy:{price:usd/tokens,router:buy.router},sell:{price:back/tokens,router:sell.router}};
  }catch{return null;}
}
// One question only: the USD price a sale of about `usd` dollars of the coin gets now, or null. For the coins the practice accounts hold.
export async function jupBid({mint,price,usd,solUsd,api=fetch}){
  if(!address(mint)||!positive(price)||!positive(usd)||!positive(solUsd))return null;
  try{
    const amount=Math.round(usd/price*1e6),d=await request(JUP+'?'+new URLSearchParams({inputMint:mint,outputMint:WSOL,amount:String(amount)}),{},api),p=Number(d?.outAmount)/1e9*solUsd/(amount/1e6);
    return positive(p)?p:null;
  }catch{return null;}
}
// Every paper fill of every paper book is made here. The day is checked first: a sale on a trade can come before the first scan after
// midnight UTC, and it must count for the day it is made on.
// usd = the size a buy's quotes were asked for.
function paper(b,q,side,reason,r=RULES,quotes=null,usd=null){
  rollover(b);
  // q.sell = what Jupiter offers for the coin right now: like a quoted buy, the pool fee is in it already.
  const buy=side==='buy',bid=!buy&&positive(q.sell),price=buy&&quotes?quotes.buy.price:bid?q.sell:q.price*(buy?1.01:0.99);
  // 2.25% = the pool fee and 1% on top. A quoted buy has the pool fee in its price; a market price (a sale without an offer, replay) does not.
  const rate=buy&&quotes||bid?0.0225-POOL_FEE:0.0225;
  if(!buy&&reason==='TP1')return takeHalf(b,price,rate);
  const gross=buy?usd??stakeUsd(b,r,q.cap):price*b.pos.qty,pos=buy?null:b.pos,half=pos?.half;
  const fee=gross*rate+0.02,qty=buy?(gross-fee)/price:b.pos.qty;
  if(!positive(qty)||!positive(gross))throw Error('Invalid fill');
  const time=Date.now();
  if(buy){b.cash-=gross;b.pos={mint:q.mint,time,qty,price,cost:gross,...(positive(q.cap)?{cap:q.cap}:{}),...(quotes?{quotes}:{})};}
  else {b.cash+=gross-fee;b.daily+=gross-fee-(half?half.cost:b.pos.cost);b.last=q.mint;b.pos=null;}
  // After TP1 the log gets the whole trade as one sale, both halves at their average price with both fees, so every reader of the log (the
  // lock on real money too) still sees one buy and one sale of the same coins.
  const fill=half?{qty:half.qty+qty,price:(half.gross+gross)/(half.qty+qty),fee:half.fee+fee}:{qty,price,fee};
  b.log.push({time,mode:'paper',side,mint:q.mint,...fill,reason:buy?reason:saleSay(reason,r,half,pos),...(buy?seenAt(q):{})});
}
// TP1: half of the position is sold and paid in at once. The cost left is the money still in, so what the open trade shows counts that half.
function takeHalf(b,price,rate){
  const p=b.pos,qty=p.qty/2,gross=price*qty,fee=gross*rate+0.02,cost=p.cost/2;
  if(!positive(qty)||!positive(gross))throw Error('Invalid fill');
  b.cash+=gross-fee;b.daily+=gross-fee-cost;
  p.half={time:Date.now(),qty,gross,fee,cost:p.cost-cost}; // cost = what the half still in had cost
  p.qty-=qty;p.cost-=gross-fee;
}
// Whether a position is sold in two steps: the book has a second target, and the coin was bigger than splitOver when it was bought.
export const twoSteps=(p,r)=>r.tp2Pct>0&&p?.cap>r.splitOver;
// What the log says about a sale of such a position. Every other sale keeps the plain words of exitReason.
function saleSay(reason,r,half,pos){
  if(!half)return twoSteps(pos,r)&&reason==='profit'?'TP2: +'+r.tp2Pct+'% or more at once':reason;
  const rest=reason==='profit'?'TP2 (+'+r.tp2Pct+'%)':reason==='even'?'back at the buy price':reason==='stop'?'fell '+r.stopLossPct+'% (stop)':reason==='time'?r.timeMs/60000+' minutes were over':reason;
  return 'TP1 (+'+r.takeProfitPct+'%), then '+rest;
}
// What the coin looked like when it was bought, for the journal on the desk. No rule reads it back.
function seenAt(q){
  const at={};for(const k of ['cap','buys','sells','change','volume','smart'])if(Number.isFinite(q[k]))at[k]=q[k];
  return Object.keys(at).length?{at}:{};
}
// Paper only: a coin nobody quotes any more is booked as a total loss, so the one-coin paper book can go on.
export function writeOff(b,r=RULES){paper(b,{mint:b.pos.mint,price:1e-15},'sell','no price for 30 minutes: written off',r);b.stuck=null;return 'Sell: no price for 30 minutes, written off';}
// After a losing sale a paper book does not buy that coin again for 60 minutes. A loss is what is left after the fees of both
// sides, whatever the exit reason. Read from the book's own saved log, so it holds after a restart and in replay.
// Returns the coins blocked now, with the time each block ends.
export const LOSS_BLOCK_MS=3600000;
export function lossBlocks(b,now=Date.now()){
  const out=new Map();let cost=null;
  for(const f of inPairs(b.log)){
    if(f?.mode!=='paper')continue;
    if(f.side==='buy'){cost=f.price*f.qty+f.fee;continue;}
    if(cost!==null&&f.price*f.qty-f.fee<cost&&now-f.time<LOSS_BLOCK_MS)out.set(f.mint,f.time+LOSS_BLOCK_MS);
    cost=null;
  }
  return out;
}
// After so many stops within an hour, no new buy until an hour after the last of them (the idea is freqtrade's StoplossGuard). Read from the
// book's own log, so it holds after a restart. It saves money while the market is bad; it cannot make a losing rule win.
export function stopPause(b,r,now=Date.now()){
  const n=r.pauseAfterStops;if(!n)return false;
  const t=b.log.filter(f=>f?.mode==='paper'&&f.side==='sell'&&f.reason==='stop'&&f.time<=now).map(f=>f.time);
  return t.some((last,i)=>i>=n-1&&last-t[i-n+1]<LOSS_BLOCK_MS&&now-last<LOSS_BLOCK_MS);
}
// A test book (testbooks.mjs) makes the buy the paper book just made: the same coin at the same price, with its own cash. It keeps its
// own limits: one coin at a time, not the last coin sold, not within 60 minutes of its own loss, cash from $10, its own daily loss.
export function copyBuy(b,pos,lossUsd,r=RULES){
  rollover(b);
  const held=heldMints(b);
  if(held.length>=r.hold||held.includes(pos.mint)||b.last===pos.mint||lossBlocks(b).has(pos.mint)||!(b.cash>=10&&b.cash<10000&&b.daily>-lossUsd&&b.daily<(r.dayGainUsd??200)))return false;
  // With no quote the price paid already has the 1% slippage in it, and paper() adds it again.
  paper(seat(b),{mint:pos.mint,price:pos.price/1.01},'buy','rising momentum',pos.cost>0?{...r,stake:pos.cost,stakePct:1,bigger:undefined}:r,pos.quotes??null);return true; // the same money as the account paid, or all it has
}
// A buy may only use a price we know is at most 5 seconds old. Unknown age (DEX Screener) never counts as fresh.
export const MAX_PRICE_AGE_MS=5000;
export const freshPrice=(q,now=Date.now())=>Number.isFinite(q?.priceAt)&&q.priceAt<=now+1000&&now-q.priceAt<=MAX_PRICE_AGE_MS;
// Why a held coin should be sold at this quote, or null. Same rules for the 15 s loop and for every trade.
export function exitReason(b,q,live=false,r=RULES){
  const p=b.pos;
  const net=live?(q.native*p.qty*0.96-p.cost)*q.price/q.native:(positive(q.sell)?q.sell*0.99:q.price*0.99*0.9775)*p.qty-0.02-p.cost;
  const stop=Number.isFinite(r.stopLossPct)?r.stopLossPct:RULES.stopLossPct; // one stop: 8%; the old 12% never decides an exit
  const up=p.price>0?(q.price/p.price-1)*100:0;
  // Sell from +20%. A 1e-9 cushion covers the float miss at exactly 20%. A jump past +80% still sells.
  const target=Number.isFinite(r.takeProfitPct)&&up+1e-9>=r.takeProfitPct;
  return q.cap>=r.exitCap?'market cap':net>=r.profitUsd||target?'profit'
    :q.price<=p.price*((100-stop)/100)?'stop':Date.now()-p.time>=r.timeMs?'time':null;
}
// A position sold in two steps (twoSteps): half at the first target (TP1), the rest at the second (TP2), at the price paid ('even') or as
// before. Every other one is judged by exitReason alone, and so is real money, which has no tp2Pct.
// A price from before the buy says nothing about how the trade goes: a rising coin is bought above the price last seen, and that old price
// looked like a fall of 8% at once. Only the time counts until a newer price comes.
export function paperReason(b,q,r=RULES){
  if(Number.isFinite(q.priceAt)&&q.priceAt<b.pos.time)return Date.now()-b.pos.time>=r.timeMs?'time':null;
  if(!twoSteps(b.pos,r))return exitReason(b,q,false,r);
  const p=b.pos,why=exitReason(b,q,false,{...r,takeProfitPct:r.tp2Pct,profitUsd:Infinity});
  if(p.half)return why!=='profit'&&q.price<=p.price?'even':why;
  return why??((q.price/p.price-1)*100+1e-9>=r.takeProfitPct?'TP1':null);
}
// Called on every trade of the held coin (paper only). Returns the exit reason it sold for, else null.
export async function exitOnTrade(b,q,running,r=RULES,paperExit=null){
  if(!b.pos||b.pending||!running()||q?.mint!==b.pos.mint||!valid(q))return null;
  const reason=paperExit?.(q.mint)??paperReason(b,q,r);
  if(!reason)return null;
  await paper(b,q,'sell',reason,r);b.stuck=null;return reason;
}
// opts.newDay: the book's own start of a day (the USDC bot also clears its spend and its stop); without it, rollover().
// opts.fresh: buys need a price at most 5 s old (live feed). opts.feedDown: no new buys; exits still run.
export async function step(b,rows,approve,refresh,running,liveOrder=null,canBuy=true,opts={}){
  (opts.newDay??rollover)(b);
  if(!running()||b.pending)return 'Stopped or pending';
  const r=opts.rules??RULES; // live never passes rules: it always uses the defaults
  const order=(q,side,reason,quotes=null,usd=null)=>liveOrder?liveOrder(q,side,reason):paper(b,q,side,reason,r,quotes,usd);
  if(b.pos){
    const p=b.pos,q=rows.find(x=>x.mint===p.mint&&valid(x));
    if(!q){
      b.stuck={mint:p.mint,since:b.stuck?.mint===p.mint?b.stuck.since:Date.now()};
      return `STUCK POSITION: no price for ${p.mint}. Check it by hand; it may have migrated or been delisted.`;
    }
    const reason=opts.paperExit?.(q.mint)??(liveOrder?exitReason(b,q,!opts.usd,r):paperReason(b,q,r)); // opts.usd: costs in USD, not SOL
    if(reason){await order(q,'sell',reason);if(!b.pos)b.stuck=null;return 'Sell: '+reason;}
    b.stuck=null;return 'Holding';
  }
  if(!canBuy)return 'Buys blocked: balance unknown or too low. Exits still run.';
  if(opts.feedDown){
    // No buy, but the first look at each coin is still remembered, so the "price is rising" check works the moment trades flow.
    b.seen=Object.fromEntries(rows.filter(valid).map(q=>[q.mint,{price:q.price,at:q.at}]));
    return 'Feed down: no new buys. Exits keep running.';
  }
  if(opts.usd?b.halted||b.kill:liveOrder?b.daily<=-0.006||b.halted:!(b.cash>=(r.minBuy??10)&&b.cash<10000&&b.daily>-(r.dayLossUsd??2)&&b.daily<(r.dayGainUsd??200)))return 'Limit reached';
  if(!liveOrder&&stopPause(b,r))return 'Paused: '+r.pauseAfterStops+' stops within an hour';
  const candidates=rows.filter(q=>eligible(q,r)&&q.mint!==b.last&&q.price>b.seen[q.mint]?.price&&
    Date.now()-b.seen[q.mint].at<60000).sort((a,c)=>(c.buys-c.sells)-(a.buys-a.sells));
  b.seen=Object.fromEntries(rows.filter(valid).map(q=>[q.mint,{price:q.price,at:q.at}]));
  const lost=liveOrder?null:lossBlocks(b); // paper only
  let refusal=null,skipped=false;
  const q=candidates.find(c=>{
    if(lost?.has(c.mint)){skipped=true;return false;}
    if(opts.fresh&&!freshPrice(c))return false;
    const check=opts.paperSafety?.(c.mint);
    if(check&&!check.ok){refusal??=check.why;return false;}
    return true;
  });
  if(!q)return refusal?'Paper safety: '+refusal+' — no buy':skipped?'Coin was sold at a loss less than 60 minutes ago: no buy':candidates.length?'Price too old or age unknown: no buy':`Watching ${rows.length} pairs`;
  if(!await approve(q)||!running())return 'Review blocked entry';
  const next=await refresh(q.mint),top=r.chase?Infinity:1.02; // chase (bigrules.mjs): a rise does not block the buy, a fall still does
  if(!running()||!eligible(next,r)||next.mint!==q.mint||next.price<q.price||next.price>q.price*top)return 'Quote changed';
  if(opts.fresh&&!freshPrice(next))return 'Price too old or age unknown: no buy';
  // opts.quotes (paper): the buy needs a buy quote AND a sell-back quote, and the fill uses them. No quote, no buy.
  let quotes=null,usd=null;
  if(opts.quotes){
    usd=stakeUsd(b,r,next.cap);
    quotes=await opts.quotes(next,usd);
    if(!running())return 'Stopped or pending';
    if(!quotes?.buy||!quotes?.sell||!positive(quotes.buy.price)||!positive(quotes.sell.price))return 'No buy and sell quote: no buy';
    // The quote has no token decimals (we assume 6, as Pump tokens have). A quote far from the price we saw means the
    // decimals or the route are not what we assumed: no buy, never a fill 1000x off. QUOTE_BAND is generous on purpose.
    const ratio=quotes.buy.price/next.price;
    if(!(ratio>=1/QUOTE_BAND&&ratio<=QUOTE_BAND))return 'Quote does not match the price seen: no buy';
  }
  // The last look at the chain comes after the quotes, so a sale made while we waited for them still blocks the fill.
  if(opts.confirm&&!await opts.confirm(next.mint))return 'Paper safety: creator unknown — no buy';
  if(!running())return 'Stopped or pending';
  const checked=opts.paperSafety?.(next.mint);
  if(checked&&!checked.ok)return 'Paper safety: '+checked.why+' — no buy';
  if(opts.paperSafety&&!opts.fresh&&!freshPrice(next))return 'Price too old or age unknown: no buy';
  // Paper: the quotes and the look at the chain took seconds, so the price is read once more. It must be fresh, and not have fallen or jumped.
  let last=next;
  if(opts.paperSafety&&opts.fresh){
    last=await refresh(next.mint);
    if(!running())return 'Stopped or pending';
    if(!eligible(last,r)||last.mint!==next.mint||last.price<next.price*0.98||last.price>next.price*top)return 'Quote changed';
    if(!freshPrice(last))return 'Price too old or age unknown: no buy';
  }
  // A sale of another held coin can have used up the day's loss limit while all of this was asked.
  if(r.hold>1&&!(b.daily>-(r.dayLossUsd??2)))return 'Limit reached';
  // The price rose after the offer was asked: the buy pays the newer price, never the older lower one.
  if(r.chase&&quotes&&last.price>next.price)quotes={...quotes,buy:{...quotes.buy,price:quotes.buy.price*last.price/next.price}};
  await order(last,'buy','rising momentum',quotes,usd);return 'Buy: rising momentum';
}
