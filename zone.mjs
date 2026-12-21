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
