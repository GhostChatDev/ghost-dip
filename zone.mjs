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

// The smart-wallet switch of the Desk, kept in the saved state: {on, list}. Entries of a traders.json file are added at every start;
// with such a file the rule is on until the owner switches it off.
export function smartStart(saved,fileList=[]){
  const own=loadTraders(JSON.stringify(Array.isArray(saved?.list)?saved.list:[])).list;
  const list=loadTraders(JSON.stringify([...own,...fileList])).list;
  return {on:list.length>0&&(saved?saved.on===true:true),list};
}
// One change by the owner: {on:true|false}, {add:{address,name}} or {remove:address}. Returns {ok, say}; a wrong one changes nothing.
export function smartEdit(s,c){
  const no=say=>({ok:false,say}),yes=say=>({ok:true,say});
  if(c?.on===true&&!s.list.length)return no('Add a wallet to follow first. Then switch it on.');
  if(typeof c?.on==='boolean'){s.on=c.on;return yes(c.on?'On: the bot now buys only coins that a wallet you follow bought in the last 10 minutes. Expect fewer trades.':'Off: a coin no longer has to be bought by one of these wallets. The practice accounts still count what these wallets buy: it helps a coin to pass.');}
  if(c?.add){
    const a=typeof c.add.address==='string'?c.add.address.trim():'';
    if(!address(a))return no('That is not a Solana wallet address. Copy the whole address and try again.');
    if(s.list.some(t=>t.address===a))return no('You already follow that wallet.');
    if(s.list.length>=MAX_TRADERS)return no('You follow '+MAX_TRADERS+' wallets, the most allowed. Remove one first.');
    s.list.push({name:(typeof c.add.name==='string'&&c.add.name.trim().slice(0,40))||a.slice(0,4)+'…'+a.slice(-4),address:a});
    return yes('Wallet added.'+(s.on?'':' Press the switch to turn the rule on.'));
  }
  if(typeof c?.remove==='string'&&s.list.some(t=>t.address===c.remove)){
    s.list=s.list.filter(t=>t.address!==c.remove);
    if(s.on&&!s.list.length){s.on=false;return yes('Wallet removed. No wallet is left, so the switch is off now.');}
    return yes('Wallet removed.');
  }
  return no('Nothing was changed.');
}
export const smartList=s=>s?.on?s.list:[]; // the wallets the rule uses now: none when it is off
// How many of them bought this coin. null = the rule is off: then the AI gets no number, because "0 wallets" reads as a bad sign.
export const smartCount=(coin,list)=>list.length?followed(coin,list).length:null;

// The rule for one scan. count = followed wallets that bought the coin; rest = why the coin gets no turn, or null; mark = the coin with
// that number on it (a fresh price row does not carry it), for the gate and the AI.
// ask = another way to count them (follow.mjs reads the chain, for the bigger coins).
export function smartRule(list,coins,ask=null){
  const by=new Map(coins.map(c=>[c.mint,c])),count=ask??(mint=>smartCount(by.get(mint),list));
  return {count,rest:mint=>list.length&&!count(mint)?'no wallet you follow bought it':null,mark:q=>({...q,smart:count(q.mint)})};
}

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
