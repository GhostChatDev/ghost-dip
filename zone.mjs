// Buy-zone view and followed wallets. Pure data code: no network, no guessing of addresses.
import {address} from './strategy.mjs';

// The zone the user watches: market cap $7k-$15k, traded in the last 60 s, at least 1 SOL traded in 5 minutes.
// It is a view and a watch priority. The bot still buys only inside its own $8k-$15k entry rule.
export const ZONE={min:7000,max:15000,windowMs:60000,minSol:1};

export const inZone=(c,now=Date.now())=>!!c&&Number.isFinite(c.cap)&&c.cap>=ZONE.min&&c.cap<=ZONE.max&&
  c.volSol>=ZONE.minSol&&now-c.lastTrade<=ZONE.windowMs&&now-c.lastTrade>=-1000;

// Zone coins only, biggest volume first.
export const sortZone=(coins,now=Date.now())=>coins.filter(c=>inZone(c,now)).sort((a,b)=>b.volSol-a.volSol);

// ~/.ghost-pump/traders.json: [{"name":"Alice","address":"<public address>"}]. Invalid entries are skipped, never fixed.
// At most 20. A missing or broken file gives an empty list and a reason, never an invented wallet.
export const MAX_TRADERS=20;
export function loadTraders(text){
  if(text===null||text===undefined)return {list:[],skipped:0,error:'no traders.json yet'};
  let raw;
  try{raw=JSON.parse(text);}catch{return {list:[],skipped:0,error:'traders.json is not valid JSON'};}
  const arr=Array.isArray(raw)?raw:Array.isArray(raw?.traders)?raw.traders:null;
  if(!arr)return {list:[],skipped:0,error:'traders.json must be a list of {name, address}'};
  const list=[],seen=new Set();let skipped=0;
  for(const t of arr){
    const name=typeof t?.name==='string'?t.name.trim():'',a=typeof t?.address==='string'?t.address.trim():'';
    if(!name||!address(a)||seen.has(a)){skipped++;continue;}
    if(list.length>=MAX_TRADERS){skipped++;continue;}
    seen.add(a);list.push({name:name.slice(0,40),address:a});
  }
  return {list,skipped,error:null};
}

// Paper entry rule: with a followed-wallet list, no coin is bought unless at least one of those wallets bought it.
// With NO list the rule is off (rules-only), or a fresh server would never trade and never reach the 200-close gate.
// `state.blocked` holds the mint of the last coin refused for having no smart wallet, so the desk can say why.
export const smartApprove=(aiGate,paper=true,hasList=true,state={})=>async q=>{
  if(paper&&hasList&&!(Number.isInteger(q?.smart)&&q.smart>=1)){state.blocked=q?.mint??null;return false;}
  state.blocked=null;
  return aiGate(q);
};

// Followed wallets that BOUGHT this coin (top buyers and the last trades seen). A seller is not named.
export function followed(c,traders){
  if(!c||!traders?.length)return [];
  // c.buyers = every wallet that bought in the window; older data without it falls back to the top buyers and the last trades.
  const buyers=new Set(c.buyers??[...(c.topBuyers||[]).map(b=>b.wallet),...(c.tape||[]).filter(x=>x.side==='buy').map(x=>x.wallet)]);
  return traders.filter(t=>buyers.has(t.address)).map(t=>t.name);
}

// Trader scan from the feed's own buyer lists: a view only, nothing here places a trade.
// FOMO trader = a wallet that bought 3 or more different coins in the 5 minute window (chasing launches).
// Pump.fun trader = a wallet ranked by SOL bought in the window on the coins the Pump.fun feed carries.
// A wallet is counted only when it really bought (it is in a coin's `buyers` list). Missing buyer data gives empty lists.
export function traderScan(coins=[],limit=10){
  const by=new Map();
  for(const c of coins){
    for(const w of c?.buyers??[]){
      if(typeof w!=='string'||!address(w))continue;
      const t=by.get(w)??{wallet:w,coins:new Set(),sol:0};
      t.coins.add(c.mint);by.set(w,t);
    }
    for(const b of c?.topBuyers??[]){const t=by.get(b.wallet);if(t&&Number.isFinite(b.sol))t.sol+=b.sol;}
  }
  const all=[...by.values()].map(t=>({wallet:t.wallet,coins:t.coins.size,sol:Number(t.sol.toFixed(4))}));
  return {
    fomo:all.filter(t=>t.coins>=3).sort((a,b)=>b.coins-a.coins||b.sol-a.sol).slice(0,limit),
    pump:all.filter(t=>t.sol>0).sort((a,b)=>b.sol-a.sol||b.coins-a.coins).slice(0,limit),
    wallets:all.length
  };
}
