// ONE decision path for the live paper run (runner.mjs) and for replay (replay.mjs).
// Both call decide() and exitFromTrade() below, so a replay can never use different rules from the live run.
// Nothing here reads the network or the real clock directly: the time comes from Date.now(), which replay moves with installClock().
import {book,step,exitOnTrade,RULES} from './strategy.mjs';
import {mergeRows,entryOpts,createFeed} from './feed.mjs';
import {report} from './desk.mjs';

// DEX Screener rows are kept only when they can matter: in the $6k-15k range (the feed's priority range) or the held coin.
// The same filter runs when recording and when deciding, so live and replay see the same rows.
export const keepDex=(rows,held=null)=>(rows||[]).filter(r=>r&&(r.mint===held||(r.cap>=6000&&r.cap<=15000)));
export const rowsFor=(feed,dex)=>feed?mergeRows(feed.quotes(),dex):dex;

// Wrap a feed so every accepted event is also handed to emit(type,data). The feed itself is not changed in what it does.
export function tapFeed(feed,emit){
  const {addToken,setSolUsd,ingest}=feed;
  // A DEX Screener priority coin is recorded too (with prio:true), at most once per 30 s per coin, because the runner
  // renews the mark every scan. Without it a replay would not know the coin the live bot was trading.
  const lastPrio=new Map();
  feed.addToken=t=>{
    if(t&&t.mint){
      if(!t.prio)emit('token',{mint:t.mint,curve:t.curve??null,creator:t.creator??null});
      else if(!(Date.now()-(lastPrio.get(t.mint)??-Infinity)<30000)){lastPrio.set(t.mint,Date.now());emit('token',{mint:t.mint,prio:true});}
    }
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
// Wraps the entry review (the optional paid check). A BLOCKED answer is recorded, so replay blocks the same coin;
// no record means "approved" (rules-only mode records nothing).
export const recordReview=(rec,approve)=>!rec?approve:async q=>{
  const pass=await approve(q);
  if(!pass)rec.record('review',{mint:q?.mint,pass:false});
  return pass;
};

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

// Replay: run the SAME decide() and exitFromTrade() over recorded events, in the order received, one rule set at a time.
// Each set gets its own fresh paper book and its own feed memory. Before an event is handled the clock is set to the time
// we received it, so nothing in the code can see a later event: no knowledge of the future.
// Order inside one event stream: token/sol/trade feed the coin memory (a trade on the held coin runs the exit check),
// tick = one scan with the recorded DEX Screener rows (the 5 s loop), run = ignored.
export async function replayRun(events,{sets={default:{}},cash=55}={}){
  const list=[...events],days=new Set(),coins=new Set();
  for(const e of list){
    days.add(new Date(e.t).toISOString().slice(0,10));
    const m=e.data?.mint;if(m&&(e.type==='token'||e.type==='trade'))coins.add(m);
  }
  const out={sets:{},days:days.size,coins:coins.size,events:list.length,from:[...days].sort()[0]??null,to:[...days].sort().pop()??null};
  const clock=installClock(list[0]?.t??0);
  try{
    for(const [name,over] of Object.entries(sets)){
      const rules={...RULES,...over},b=book(cash),feed=createFeed();
      // The live bot trades only while running. A recording that starts mid-session is assumed running until a run event says otherwise.
      let running=true;const blocked=new Set(); // coins the live review blocked since the last scan
      for(const e of list){
        clock.set(e.t);
        const d=e.data;
        if(e.type==='run')running=!!d?.running;
        else if(e.type==='review'){if(d?.pass===false)blocked.add(d.mint);}
        else if(e.type==='token')feed.addToken(d);
        else if(e.type==='sol')feed.setSolUsd(d);
        else if(e.type==='trade'){if(feed.ingest(d)&&running)await exitFromTrade(b,feed,d.mint,()=>running,rules);}
        else if(e.type==='tick'){
          if(running)await decide({b,feed,dex:d.rows,feedUp:d.feedUp,rules,running:()=>running,approve:async q=>!blocked.has(q.mint)});
          blocked.clear();
        }
      }
      out.sets[name]={book:b,rules};
    }
  }finally{clock.restore();}
  return out;
}

const usd=x=>(x<0?'-$':'$')+Math.abs(x).toFixed(2);
// Plain-words result. The numbers come from the desk's own report(), so desk and replay never disagree.
export function formatReplay(out){
  const L=['REPLAY · '+(out.from??'no data')+' to '+(out.to??'no data')+' · '+out.days+' day(s), '+out.coins+' coin(s), '+out.events+' recorded events'];
  for(const [name,s] of Object.entries(out.sets)){
    const r=report(s.book,[]);
    let cost=0,wins=0;
    for(const f of s.book.log){if(f.side==='buy')cost=f.price*f.qty+f.fee;else if(f.qty*f.price-f.fee-cost>0)wins++;}
    L.push('Rule set "'+name+'": closed trades: '+r.closed+' · wins: '+wins+' · net after fees: '+usd(r.realized)+' · fees: '+usd(r.fees)+
      ' · worst drawdown: '+usd(-r.drawdown)+' · cash: '+usd(r.cash)+(r.position?' · still holding '+r.position.mint:''));
  }
  L.push('Replay cannot show how our own trades would have moved the price: it uses the recorded prices as they were.');
  L.push('The bot only saw the coins and trades it was watching when it recorded, so this is a sample. Paper results are a guess, not a promise.');
  return L.join('\n');
}
