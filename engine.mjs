// ONE decision path for the live paper run (runner.mjs) and for replay (replay.mjs).
// Both call decide() and exitFromTrade() below, so a replay can never use different rules from the live run.
// Nothing here reads the network or the real clock directly: the time comes from Date.now(), which replay moves with installClock().
import {book,step,exitOnTrade,RULES} from './strategy.mjs';
import {mergeRows,entryOpts} from './feed.mjs';
import {report} from './desk.mjs';

// DEX Screener rows are kept only when they can matter: in the $6k-15k range (the feed's priority range) or the held coin.
// The same filter runs when recording and when deciding, so live and replay see the same rows.
export const keepDex=(rows,held=null)=>(rows||[]).filter(r=>r&&(r.mint===held||(r.cap>=6000&&r.cap<=15000)));
export const rowsFor=(feed,dex)=>feed?mergeRows(feed.quotes(),dex):dex;

// Wrap a feed so every accepted event is also handed to emit(type,data). The feed itself is not changed in what it does.
export function tapFeed(feed,emit){
  const {addToken,setSolUsd,ingest}=feed;
  feed.addToken=t=>{
    if(t&&!t.prio&&t.mint)emit('token',{mint:t.mint,curve:t.curve??null,creator:t.creator??null});
    return addToken.call(feed,t);
  };
  feed.setSolUsd=v=>{if(Number.isFinite(v)&&v>0)emit('sol',v);return setSolUsd.call(feed,v);};
  feed.ingest=t=>{
    const ok=ingest.call(feed,t);
    if(ok){const {sig,mint,wallet,side,sol,tokens,price,time}=t;emit('trade',{sig,mint,wallet,side,sol,tokens,price,time});}
    return ok;
  };
  return feed;
}
export const recordTick=(rec,dex,feedUp,held=null)=>rec.record('tick',{rows:keepDex(dex,held),feedUp:!!feedUp});

// The clock replay uses: Date.now() returns the time we set. restore() puts the real clock back.
export function installClock(start){
  const real=Date.now;let t=start;
  Date.now=()=>t;
  return {set(v){t=v;},restore(){Date.now=real;}};
}

// One scan decision (paper). Same code the live paper loop runs every few seconds.
export async function decide({b,feed,dex=[],rows=null,feedUp,approve=async()=>true,refresh=null,running=()=>true,rules=RULES,canBuy=true}){
  const d=keepDex(dex,b.pos?.mint);
  const all=rows??rowsFor(feed,d);
  const look=refresh??(async mint=>(feed?feed.quote(mint):null)??d.find(r=>r.mint===mint));
  return step(b,all,approve,look,running,null,canBuy,{...entryOpts(false,{up:!!feedUp}),rules});
}
// Called on every trade of the held coin. Returns the exit reason it sold for, else null.
export async function exitFromTrade(b,feed,mint,running=()=>true,rules=RULES){
  if(b.pos?.mint!==mint)return null;
  const q=feed.quote(mint);
  return q?exitOnTrade(b,q,running,rules):null;
}

// Rule sets for replay. Only the named settings in RULES may be changed; anything else is refused, never guessed.
export const RULE_KEYS=Object.keys(RULES);
export function loadRules(text,name='default'){
  if(text===null||text===undefined)return {sets:{default:{}},error:null};
  let raw;
  try{raw=JSON.parse(text);}catch{return {sets:{},error:'rules file is not valid JSON'};}
  const plain=x=>x&&typeof x==='object'&&!Array.isArray(x);
  if(!plain(raw))return {sets:{},error:'rules file must be a JSON object'};
  const vals=Object.values(raw);
  const named=vals.length>0&&vals.every(plain);
  const sets=named?raw:{[name]:raw};
  for(const [n,s] of Object.entries(sets))for(const [k,v] of Object.entries(s)){
    if(!RULE_KEYS.includes(k))return {sets:{},error:'unknown rule "'+k+'" in set "'+n+'". Allowed: '+RULE_KEYS.join(', ')};
    if(typeof v!=='number'||!Number.isFinite(v)||v<0)return {sets:{},error:'rule "'+k+'" in set "'+n+'" must be a number, 0 or more'};
    if(k==='stopPct'&&v>=100||k==='stakePct'&&v>1)return {sets:{},error:'rule "'+k+'" in set "'+n+'" is out of range'};
  }
  return {sets,error:null};
}
