// ONE decision path for the live paper run (runner.mjs) and for replay (replay.mjs).
// Both call decide() and exitFromTrade() below, so a replay can never use different rules from the live run.
// Nothing here reads the network or the real clock directly: the time comes from Date.now(), which replay moves with installClock().
import {book,step,exitOnTrade,jupQuote,copyBuy,valid,writeOff,RULES} from './strategy.mjs';
import {heldOf,heldMints,seat,inPairs} from './held.mjs';
import {mergeRows,entryOpts,createFeed} from './feed.mjs';
import {report} from './desk.mjs';
import {safety} from './safety.mjs';

const creatorExit=feed=>mint=>{const s=feed?.safetyOf(mint);return s?.creatorSold===true?'creator sold':s?.exit??null;}; // exit = the pool is empty (market.mjs)

// DEX Screener rows are kept only when they can matter: in the $6k-15k range (the feed's priority range) or the held coin.
// The same filter runs when recording and when deciding, so live and replay see the same rows.
// held = the coin held, or the list of them.
export const keepDex=(rows,held=null)=>(rows||[]).filter(r=>r&&((Array.isArray(held)?held.includes(r.mint):r.mint===held)||(r.cap>=6000&&r.cap<=15000)));
export const rowsFor=(feed,dex)=>feed?mergeRows(feed.quotes(),dex):dex;

// Wrap a feed so every accepted event is also handed to emit(type,data). The feed itself is not changed in what it does.
export function tapFeed(feed,emit){
  const {addToken,setSolUsd,ingest,setKept}=feed;
  // A DEX Screener priority coin is recorded too (with prio:true), at most once per 30 s per coin, because the runner
  // renews the mark every scan. Without it a replay would not know the coin the live bot was trading.
  const lastPrio=new Map();
  feed.addToken=t=>{
    if(t&&t.mint){
      if(!t.prio)emit('token',{mint:t.mint,curve:t.curve??null,creator:t.creator??null,reserve:t.reserve??null,...(t.bought>=0?{bought:t.bought}:{})});
      else if(!(Date.now()-(lastPrio.get(t.mint)??-Infinity)<30000)){lastPrio.set(t.mint,Date.now());emit('token',{mint:t.mint,prio:true});}
    }
    return addToken.call(feed,t);
  };
  // The proof about the creator: only of coins with a price, when the answer changes, else every 15 s. It often comes before the first trade: then it is
  // written right after that trade. last and most are what the feed knew at that moment, so a replay gives the same answer.
  const lastKept=new Map(),early=new Map();
  const put=(map,k,v)=>{map.delete(k);map.set(k,v);if(map.size>2000)map.delete(map.keys().next().value);};
  if(setKept)feed.setKept=k=>{
    const last=feed.trades(k.mint).at(-1)?.time??0,ok=setKept.call(feed,k),was=lastKept.get(k.mint);
    if(ok!==null&&(was?.ok!==ok||k.at-was.at>=15000)){
      const e={mint:k.mint,creator:k.creator,tokens:k.tokens,at:k.at,asOf:k.asOf??k.at,last,most:feed.births().get(k.mint)?.most??0};
      if(feed.quote(k.mint)){early.delete(k.mint);put(lastKept,k.mint,{ok,at:k.at});emit('kept',e);}else put(early,k.mint,{ok,e});
    }
    return ok;
  };
  feed.setSolUsd=v=>{if(Number.isFinite(v)&&v>0)emit('sol',v);return setSolUsd.call(feed,v);};
  feed.ingest=t=>{
    const ok=ingest.call(feed,t);
    if(ok){const {sig,mint,wallet,side,sol,tokens,price,time,reserve}=t;emit('trade',{sig,mint,wallet,side,sol,tokens,price,time,reserve});
      const x=early.get(mint);if(x&&feed.quote(mint)){early.delete(mint);put(lastKept,mint,{ok:x.ok,at:x.e.at});emit('kept',x.e);}}
    return ok;
  };
  return feed;
}
export const recordTick=(rec,dex,feedUp,held=null,blocked=[])=>rec.record('tick',{rows:keepDex(dex,held),feedUp:!!feedUp,blocked});
// One paper scan, the way the live loop runs it. The inputs are taken FIRST and the scan is recorded with the time they were
// taken, even though a slow paid review may finish seconds later (replay sorts by that time, so trades that arrived during
// the review come after the scan, as they did for the decision). The record holds: the DEX rows (the held coin's row is
// kept: the held coin is read BEFORE the decision, so a sell on a DEX price is replayable), whether the feed was up, and the
// coins the review blocked. Limit: with the paid review on, the live fill is stamped when the review ended; replay stamps it
// at the scan time, and the re-check uses the scan's own quote.
export async function scanPaper({rec=null,b,feed,dex=[],feedUp,approve=async()=>true,running=()=>true,canBuy=true,rules=RULES,quotes=null,ai=null,aiLog=null,paperSafety=false,onSafety=null,confirm=null,skipped=null,resting=null,kept=null,dexOk=true}){
  const start=Date.now(),d=keepDex(dex,heldMints(b)),blocked=[],logFrom=aiLog?.length??0;
  // skipped (optional Set): the coins this scan must not buy. scanBoth passes its own set, so the rules-only book skips the same coins.
  const safetyChecks=[],refused=skipped??new Set(),firstLook=b.seen;
  const record=mint=>{const v={mint,ok:false,why:'creator unknown'};safetyChecks.push(v);onSafety?.(v);};
  // The chain confirms no trade is missing, before the paid review and again after the quotes. A "no" is recorded like any refusal.
  let chainRefused=false;
  const confirmed=async mint=>{
    if(!paperSafety||!confirm||await confirm(mint))return true;
    chainRefused=true;
    record(mint);return false;
  };
  // First sight = before the paid review. A refusal there makes the scan skip the coin and try the next one, and the scan is
  // recorded with the coins skipped so replay skips the same ones. A late refusal (after the review) only ends the scan.
  const firstSight=async mint=>{
    if(!paperSafety||!confirm||await confirm(mint))return true;
    chainRefused=true;refused.add(mint);record(mint);return false;
  };
  // resting (optional): mint => why this coin gets no turn now (the AI just said no, or no followed wallet bought it), else null. It is
  // skipped without a paid call and the next coin is tried. Kept apart
  // from `refused`: the rules-only book has no AI and may still buy them.
  const rested=new Map(),onOldYes=new Set();let next=false,said=null; // said = the coin with a yes on this scan
  const asked=async q=>{
    const rest=paperSafety?resting?.(q.mint):null;
    if(rest){rested.set(q.mint,rest);next=true;return false;}
    if(!await firstSight(q.mint))return false;
    if(kept?.(q.mint))onOldYes.add(q.mint); // the AI said yes a moment ago: nothing is asked or paid now
    const ok=await approve(q);if(!ok&&q?.mint)blocked.push(q.mint);
    said=ok?q?.mint:null;return ok;
  };
  // A coin the chain refuses at first sight is skipped and the next coin is tried (the same rule replay follows). A block
  // from the paid review, or a refusal that comes after the review, still ends the scan.
  const many=rules.hold>1||!!b.more?.length,buyer=many?seat(b):b;
  let result=many?await sellFirst({b,feed,dex:d,feedUp,dexOk,running,rules,paperSafety,onSafety}):null;
  while(result===null){
    chainRefused=false;next=false;
    b.seen=firstLook; // a refused coin must not use up the scan's first look at prices
    const text=await decide({b:buyer,not:many?heldMints(b):null,feed,dex:d,feedUp,dexOk,approve:asked,running,canBuy,rules,quotes,paperSafety,
      confirm:paperSafety&&confirm?confirmed:null,
      onSafety:verdict=>{if(rested.has(verdict.mint))return;safetyChecks.push(verdict);onSafety?.(verdict);},
      skip:{has:m=>refused.has(m)||rested.has(m)},skipWhy:m=>rested.get(m)??'creator unknown',
      refresh:async mint=>rowsFor(feed,d).find(r=>r.mint===mint)??null});
    if(text!=='Review blocked entry'||!(chainRefused||next))result=text;
  }
  // Recorded AI answers for this scan only (no key, no network). Absent means the old tick shape.
  // The live loop passes its AI log: every answer the paid review wrote during THIS scan is recorded, one row per coin, with
  // the real cost of all its steps. pass is the review's own verdict (it did not block the coin).
  if(!ai&&Array.isArray(aiLog)){
    const by=new Map();
    for(const x of aiLog.slice(logFrom)){
      if(!x?.mint)continue;
      const row=by.get(x.mint)??{mint:x.mint,pass:!blocked.includes(x.mint),cost:0};
      if(Number.isFinite(x.cost)&&x.cost>=0)row.cost+=x.cost;
      by.set(x.mint,row);
    }
    for(const mint of onOldYes)if(!by.has(mint))by.set(mint,{mint,pass:!blocked.includes(mint),cost:0}); // so a replay makes the same buy
    ai=[...by.values()];
  }
  const recorded=Array.isArray(ai)?ai.map(x=>({mint:x?.mint??null,pass:x?.pass===true,cost:Number.isFinite(x?.cost)&&x.cost>=0?x.cost:null})).filter(x=>x.mint):null;
  if(running())rec?.record('tick',{rows:d,feedUp:!!feedUp,blocked,...(paperSafety?{paperSafety:true,safetyChecks,skipped:[...refused],rested:[...rested.keys()]}:{}),...(recorded?{ai:recorded}:{}),...(dexOk?{}:{dexOk:false}),
    ...(paperSafety&&said&&!heldMints(b).includes(said)?{notBought:[said]}:{}),...ruleNote(rules)},start); // yes, but the price moved meanwhile: replay does not buy here either
  return result;
}
// One look of the second paper account (wide.mjs) or the AI account (brain.mjs). Nobody waits for it: it has its own price questions, one look runs at a time (job), and
// after 10 seconds it may not buy any more.
function lookWide(w,{feed,dex,feedUp,dexOk=true,running,canBuy=true,paperSafety,confirm=null,skipped}){
  if(w.job)return;
  if(w.market){feed=w.market;dex=[];feedUp=feed.status().up;dexOk=true;confirm=null;skipped=new Set();} // its own coins, prices and checks
  const until=Date.now()+10000,d=keepDex(dex,heldMints(w.book)),n=w.book.log.length,turn=w.turn();let asked=null;
  w.job=(async()=>{
    const said=await scanBook({b:w.book,rules:w.rules,feed,dex:d,feedUp,dexOk,running:()=>running()&&Date.now()<until,canBuy,quotes:w.quotes?async(q,usd)=>{asked=q.mint;return w.quotes(q,usd);}:null,paperSafety,
      confirm:paperSafety?confirm:null,skip:{has:m=>!turn||skipped.has(m)||!!w.no(m)},skipWhy:m=>w.no(m)??(turn?'creator unknown':'waits for its turn to ask for a price'),
      refresh:async mint=>rowsFor(feed,d).find(r=>r.mint===mint)??null});
    if(asked)w.after(said,asked);if(w.book.log.length!==n)w.save();
  })().catch(()=>{}).finally(()=>{w.job=null;});
}
// One live paper scan for BOTH books. The paper book runs first, with its AI review, and asks for its quote exactly as before
// (after the review approves). The rules-only shadow book then decides on the same rows with no AI gate, and reuses the paper
// book's quote when that was a good one (a buy and a sell price); otherwise it asks for its own, so one failed quote never
// fails both books. An error in the shadow book never stops the paper scan.
// tests = the test books (testbooks.mjs), [{book,rules,lossUsd}]. First each one that holds a coin checks its own exits. Then, when the
// paper book bought, each free one makes the same buy. They never pick a coin, so they add no AI call and no quote.
// heldRows = backup prices (DEX Screener) of the coins the other books hold. The paper book never sees them.
// wide = the second paper account (wide.mjs), or a list with the AI account (brain.mjs). Each picks its own coins, and the scan does not wait for it.
export async function scanBoth({shadow=null,wide=null,quotesFor:qf=null,tests=[],heldRows=[],...scan}){
  const running=scan.running??(()=>true),also=[...heldRows,...(scan.dex??[])],before=heldOf(scan.b),rules=scan.rules??RULES;
  for(const {book:t,rules:own} of tests)
    try{await sellFirst({b:t,feed:scan.feed,dex:also,feedUp:scan.feedUp,dexOk:scan.dexOk??true,running,rules:own,paperSafety:scan.paperSafety});}catch{}
  const got=new Map(),skipped=new Set();
  const quotes=qf?(q,usd)=>{const r=qf(q,usd);got.set(q.mint+':'+usd,r);return r;}:null;
  const result=await scanPaper({...scan,quotes,skipped});
  for(const pos of heldOf(scan.b))if(!before.includes(pos))for(const {book:t,lossUsd,rules:own} of tests)try{copyBuy(t,pos,lossUsd,own);}catch{}
  if(shadow){
    try{
      const own=heldMints(shadow),d=keepDex(own.length?also:scan.dex??[],own);
      const shared=qf?async(q,usd)=>{const hit=await got.get(q.mint+':'+usd);return hit?.buy&&hit?.sell?hit:qf(q,usd);}:null;
      await scanBook({b:shadow,rules,feed:scan.feed,dex:d,feedUp:scan.feedUp,dexOk:scan.dexOk??true,running:scan.running??(()=>true),canBuy:scan.canBuy??true,quotes:shared,paperSafety:scan.paperSafety,
        confirm:scan.paperSafety?scan.confirm:null,skip:skipped,skipWhy:'creator unknown',
        refresh:async mint=>rowsFor(scan.feed,d).find(r=>r.mint===mint)??null});
    }catch{}
  }
  for(const w of [wide].flat())if(w)lookWide(w,{...scan,dex:heldOf(w.book).length?also:scan.dex??[],running,skipped});
  return result;
}
// Sales only, for the coins every paper book holds. The worker runs it while a scan waits for the AI (that can take a minute): without it
// a quiet coin would miss its 10 minutes, and a coin priced by DEX Screener its stop. A coin without a price is left to the next scan:
// this look never counts towards a write-off. Recorded, so a replay sells at the same moment. Returns the paper book's sale, or null.
export async function sellPass({rec=null,b,shadow=null,tests=[],feed,dex=[],feedUp,running=()=>true,rules=RULES,paperSafety=false}){
  if(!running()||![b,shadow,...tests.map(t=>t.book)].some(x=>heldOf(x).length))return null;
  const own=[...new Set([...heldMints(b),...heldMints(shadow)])],d=dex.filter(r=>own.includes(r?.mint));
  if(own.length)rec?.record('tick',{rows:d,feedUp:!!feedUp,blocked:[],sellOnly:true,dexOk:false,...(paperSafety?{paperSafety:true}:{}),...ruleNote(rules)});
  const go=(book,r,own=null)=>sellFirst({b:book,feed:own??feed,dex:own?[]:dex,feedUp:own?own.status().up:feedUp,dexOk:false,running,rules:r,paperSafety});
  let said=null;
  try{said=await go(b,rules);}finally{
    if(shadow)try{await go(shadow,rules);}catch{}
    for(const t of tests)try{await go(t.book,t.rules,t.market);}catch{}
  }
  return said?.startsWith('Sell')?said:null;
}
// A question that runs beside the scan: each call gives the last answer at once and asks again when no question is on its way.
export function inBackground(ask){
  let busy=false,last=[];
  return ()=>{
    if(!busy){busy=true;Promise.resolve().then(ask).then(x=>{last=x;},()=>{}).finally(()=>{busy=false;});}
    return last;
  };
}
// Rows of new coins beside the rows of held coins. A held coin keeps its own row, and a row that is too old is left out.
export const addNew=(rows,more)=>[...rows,...more.filter(q=>valid(q)&&!rows.some(r=>r.mint===q.mint))];
// Written once when the bot starts: a crash records no Stop, so the next start says "stopped" until a scan proves otherwise.
export const bootMarker=rec=>rec?.record('run',{running:false});

// The clock replay uses: Date.now() returns the time we set. restore() puts the real clock back.
export function installClock(start){
  const real=Date.now;let t=start;
  Date.now=()=>t;
  return {set(v){t=v;},restore(){Date.now=real;}};
}

// One scan decision (paper). Same code the live paper loop runs every few seconds.
// `quotes` (optional, live paper): async (row,usd) => {buy:{price},sell:{price}} or null. With it, a buy needs both quotes and fills
// at the quoted buy price. Replay passes none: it never uses the network and recordings hold no quotes, so replay fills stay the old ones.
export async function decide({b,feed,dex=[],rows=null,feedUp,approve=async()=>true,refresh=null,running=()=>true,rules=RULES,canBuy=true,quotes=null,paperSafety=false,onSafety=null,skip=null,skipWhy=null,confirm=null,dexOk=true,not=null}){
  const d=keepDex(dex,b.pos?.mint);
  // With our own link down, the feed's last price is old whatever its stamp says: no sale is booked at it.
  const all=(rows??rowsFor(feed,d)).filter(q=>feedUp||q.source!=='feed'||Date.now()-q.priceAt<=12000).filter(q=>!not?.includes(q.mint));
  const look=refresh??(async mint=>(feed?feed.quote(mint):null)??d.find(r=>r.mint===mint));
  const check=paperSafety?mint=>{
    const verdict=skip?.has(mint)?{ok:false,why:(typeof skipWhy==='function'?skipWhy(mint):skipWhy)??'refused in the recorded scan'}:safety(feed?.safetyOf(mint));onSafety?.({mint,...verdict});return verdict;
  }:null;
  // A held coin without any price. Only time in which both sources worked counts: not an outage, a stop or a restart. `last` = the last scan.
  const now=Date.now(),stuck=b.pos&&b.stuck?.mint===b.pos.mint?b.stuck:null;
  if(stuck){
    const gap=now-stuck.last;
    if(!Number.isFinite(gap))stuck.since=now;else if(gap>120000||!feedUp||!dexOk)stuck.since+=gap;
    stuck.last=now;
    if(running()&&feedUp&&dexOk&&now-stuck.since>1800000&&now-b.pos.time>rules.timeMs&&!all.some(q=>q.mint===b.pos.mint&&valid(q)))return writeOff(b,rules);
  }
  const answer=await step(b,all,approve,look,running,null,canBuy,{...entryOpts(false,{up:!!feedUp}),rules,...(quotes?{quotes}:{}),
    paperSafety:check,confirm,paperExit:paperSafety?creatorExit(feed):null});
  if(b.stuck)b.stuck.last=now;
  return answer;
}
// A book that may hold several coins: first each held coin is judged on its own, by the same code. Returns what the scan ends with (a sale,
// or no free place), or null when it may go on and look for a coin to buy.
async function sellFirst({b,rules=RULES,...scan}){
  let sold=null,stuck=null;
  for(const mint of heldMints(b)){
    const said=await decide({...scan,b:seat(b,mint),rules,canBuy:false});
    if(said.startsWith('Sell'))sold??=said;else if(said.startsWith('STUCK'))stuck??=said;
  }
  return sold??(heldOf(b).length>=rules.hold?stuck??'Holding':null);
}
// One scan of one book: the sales, then at most one buy of a coin it does not hold yet.
async function scanBook({b,rules=RULES,...scan}){
  if(!(rules.hold>1||b.more?.length))return decide({...scan,b,rules});
  const {approve,quotes,confirm,...sale}=scan;
  return await sellFirst({...sale,b,rules})??decide({...scan,b:seat(b),rules,not:heldMints(b)});
}
// The entry rules a scan was made with are saved when they are not RULES, so a recording is replayed with the rules of its own day.
const ENTRY=['maxRise','buyRatio','hold'];
const ruleNote=r=>ENTRY.some(k=>r[k]!==RULES[k])?{rules:Object.fromEntries(ENTRY.map(k=>[k,r[k]]))}:{};
const notedRules=d=>Object.fromEntries(ENTRY.filter(k=>Number.isFinite(d?.rules?.[k])&&d.rules[k]>=0).map(k=>[k,d.rules[k]]));
// The quote function for the live paper loop: Jupiter quotes priced with the feed's SOL/USD. No SOL price, no quote.
export const quotesFor=(feed,api=fetch)=>(q,usd)=>{
  const solUsd=feed?.status?.().solUsd;
  return Number.isFinite(solUsd)&&solUsd>0?jupQuote({mint:q.mint,usd,solUsd,api}):null;
};
// Called on every trade of the held coin. Returns the exit reason it sold for, else null.
export async function exitFromTrade(b,feed,mint,running=()=>true,rules=RULES,paperSafety=false){
  if(!heldMints(b).includes(mint))return null;
  const q=feed.quote(mint);
  return q?exitOnTrade(seat(b,mint),q,running,rules,paperSafety?creatorExit(feed):null):null;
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
    if(v===0&&['stake','stakePct','exitCap','timeMs','profitUsd','takeProfitPct','stopLossPct','buyRatio'].includes(k))return {sets:{},error:'rule "'+k+'" in set "'+n+'" must be above 0'};
    if((k==='stopPct'||k==='stopLossPct')&&v>=100||k==='stakePct'&&v>1||k==='hold'&&!(Number.isInteger(v)&&v>=1&&v<=3))return {sets:{},error:'rule "'+k+'" in set "'+n+'" is out of range'};
  }
  return {sets,error:null};
}

// Replay: run the SAME decide() and exitFromTrade() over recorded events, in the order received, one rule set at a time.
// Each set gets its own fresh paper book and its own feed memory. Before an event is handled the clock is set to the time
// we received it, so nothing in the code can see a later event: no knowledge of the future.
// Order inside one event stream: token/sol/trade feed the coin memory (a trade on the held coin runs the exit check),
// tick = one scan with the recorded DEX Screener rows (the 5 s loop), run = ignored.
// Replays share the global clock (Date.now), so two at once would break each other. They are queued: one runs, then the next.
let replayChain=Promise.resolve();
export function replayRun(events,opts={}){
  const run=replayChain.then(()=>replayNow(events,opts));
  replayChain=run.catch(()=>{});
  return run;
}
// The rules-only shadow book of the desk: it starts from the paper book's own cash (plus an open position's cost), so the two books
// begin with the same money, and it remembers when it began.
export function shadowBook(paper,since=Date.now()){
  const start=paper.cash+heldOf(paper).reduce((n,p)=>n+p.cost,0),s=book(start);
  s.since=since;s.startCash=start;
  return s;
}
async function replayNow(events,{sets={default:{}},cash=55,books=false}={}){
  const list=[...events],days=new Set(),coins=new Set();
  for(const e of list){
    days.add(new Date(e.t).toISOString().slice(0,10));
    const m=e.data?.mint;if(m&&(e.type==='token'||e.type==='trade'))coins.add(m);
  }
  const out={sets:{},days:days.size,coins:coins.size,events:list.length,from:[...days].sort()[0]??null,to:[...days].sort().pop()??null,cash,books:null,
    // Does this tape hold any recorded AI answer? An older tape does not, so it cannot tell whether the AI helped.
    tapeHasAi:list.some(e=>e.type==='tick'&&Array.isArray(e.data?.ai)&&e.data.ai.length>0)};
  // A scan is stamped with the time its inputs were taken, which can be earlier than events written before it: sort by time
  // (stable, so equal times keep the order received).
  const ordered=list.map((e,i)=>[e,i]).sort((a,c)=>a[0].t-c[0].t||a[1]-c[1]).map(x=>x[0]);
  const clock=installClock(ordered[0]?.t??0);
  try{
    const aiSpent=new Map(); // AI cost of THIS replay only
    const run=books?{...sets,Rules:sets.Rules??sets.default??{},'Rules+AI':sets['Rules+AI']??sets.default??{}}:sets;
    for(const [name,over] of Object.entries(run)){
      const rules={...RULES,...over},b=book(cash),feed=createFeed(),startCash=b.cash;
      let tapeSeen=0,tapeSig=2166136261;
      // The live bot trades only while running. Replay starts "not running" and a scan proves it is: a replay never holds a coin
      // before its first scan, so a Stop or crash before the range cannot matter. Stop and a restart record running:false.
      let running=false,errors=0,paperSafety=false; // old tapes did not use the gate
      for(const e of ordered){
        clock.set(e.t);
        const d=e.data;
        tapeSeen++;for(const ch of e.t+':'+e.type)tapeSig=Math.imul(tapeSig^ch.charCodeAt(0),16777619)>>>0;
        try{
          if(e.type==='run')running=!!d?.running;
          else if(e.type==='token')feed.addToken(d);
          else if(e.type==='kept')feed.setKept(d);
          else if(e.type==='sol')feed.setSolUsd(d);
          else if(e.type==='trade'){if(feed.ingest(d)&&running)await exitFromTrade(b,feed,d.mint,()=>running,rules,paperSafety);}
          else if(e.type==='tick'){
            running=true;paperSafety=d.paperSafety===true;
            const scanRules={...rules,...notedRules(d),...sets[name]};
            if(d.sellOnly){await sellFirst({b,feed,dex:d.rows,feedUp:d.feedUp,dexOk:d.dexOk!==false,rules:scanRules,running:()=>running,paperSafety});continue;}
            const gate=approveFor(name,d,books,b,out.tapeHasAi,aiSpent);
            const checks=Array.isArray(d.safetyChecks)?d.safetyChecks:null;
            // A coin refused live stays refused. A coin the live scan never checked (another rule set may pick it)
            // is judged by replay's own check in decide().
            // As live did it: refused at first sight = skipped, the next coin is tried. Passed, then refused = the scan ends.
            const first=new Map();for(const x of checks??[])if(!first.has(x.mint))first.set(x.mint,x.ok);
            const skip=skipOf(d,name,books);
            const late=new Set([...(checks??[]).filter(x=>!x.ok&&first.get(x.mint)).map(x=>x.mint),...(!(books&&name==='Rules')&&Array.isArray(d.notBought)?d.notBought:[])]);
            const approve=async q=>!late.has(q.mint)&&gate(q);
            await scanBook({b,feed,dex:d.rows,feedUp:d.feedUp,dexOk:d.dexOk!==false,rules:scanRules,running:()=>running,approve,paperSafety,skip});
          }
        }catch{errors++;} // an order that fails (for example a zero stake) is counted, never a crash
      }
      out.sets[name]={book:b,rules,errors,aiCost:aiSpent.get(name)??0,startCash,tapeSeen,tapeSig};
    }
    if(books)out.books=pairBooks(out,list.length,cash);
  }finally{clock.restore();}
  return out;
}
// The coins of a recorded scan that got no turn. One that rested because of the AI (or the smart-wallet switch) rests in every replay
// book except the rules-only one, as it did live.
export function skipOf(d,name,books){
  const first=new Map();for(const x of Array.isArray(d.safetyChecks)?d.safetyChecks:[])if(!first.has(x.mint))first.set(x.mint,x.ok);
  const list=x=>Array.isArray(x)?x:[];
  return new Set([...[...first].filter(x=>!x[1]).map(x=>x[0]),...list(d.skipped),...(books&&name==='Rules'?[]:list(d.rested))]);
}
// Rules book: a recorded block stays blocked. Rules+AI book: the recorded answer is used, never a network call.
// Old ticks have no recorded answers: both books follow the recorded block, so old replays stay the same.
function approveFor(name,d,books,b,tapeHasAi=false,aiSpent=new Map()){
  const blocked=new Set(d?.blocked??[]);
  const rows=Array.isArray(d?.ai)?d.ai:[];
  // Rules book: a block that has a recorded AI answer was the AI's own block, so it does not apply here. A block with no
  // AI answer (an old tape, or a rule) stays blocked in both books. Old ticks have no ai field: nothing changes for them.
  if(!books||name!=='Rules+AI'){
    // Once the tape holds any AI answer, every recorded block came from the AI gate (the only thing that blocks a buy in the live
    // loop), also a block that left no answer row (allowance used up). Rules only ignores all of them.
    if(books&&tapeHasAi)return async()=>true;
    return async q=>!blocked.has(q?.mint);
  }
  // Rules+AI book: every answer recorded on THIS scan costs its real cost, and only an answer from this same scan can approve a
  // buy. An answer is never carried to a later scan: the live loop asked the AI then, and a real AI book must ask (and pay) again.
  // A scan with the ai field but no answer for the coin means the AI was not asked: no approval, no buy.
  // An old tape (no ai field at all) has no answers: it follows the recorded blocks, and the printout says so.
  const byMint=new Map();
  for(const row of rows){
    if(!row?.mint)continue;
    byMint.set(row.mint,row);
    const cost=Number(row.cost);
    if(Number.isFinite(cost)&&cost>=0){b.aiCost=(b.aiCost??0)+cost;aiSpent.set(name,(aiSpent.get(name)??0)+cost);}
  }
  // A tape with no AI answer anywhere (AI off, or never asked) has nothing to approve with: a scan's empty ai list means
  // "the AI was not running", not "the AI said no". Both books then follow the recorded blocks.
  // A coin with no answer on this scan was not asked (AI off, allowance used up, or no candidate): it follows the recorded block,
  // exactly as the live book did. Only a coin the AI answered is decided by that answer.
  // A "no" holds for the coin for 60 s of tape time (the same window the bot uses for a fresh price), because the live AI would
  // be asked again at once; it is never carried longer, and a "yes" is never carried at all (no free buy on an old yes).
  if(!b.aiNo)b.aiNo=new Map();
  const now=Date.now();
  for(const [m,row] of byMint)if(row.pass===true)b.aiNo.delete(m);else b.aiNo.set(m,now);
  return async q=>{
    const row=byMint.get(q?.mint);
    if(row)return row.pass===true;
    const at=b.aiNo.get(q?.mint);
    if(at!==undefined&&now-at<60000)return false;
    return !blocked.has(q?.mint);
  };
}
function pairBooks(out,events,cash){
  const rules=out.sets.Rules,ai=out.sets['Rules+AI'];
  if(!rules||!ai)return null;
  // Cash and tape come from what each book was built from, not from the arguments, so two different tapes cannot look equal.
  const one=(name,s)=>({name,cash:s.startCash,start:s.startCash,events:s.tapeSeen,tape:s.tapeSig,book:s.book,aiCost:s.aiCost,
    netAfterAi:Number((report(s.book,[]).realized-s.aiCost).toFixed(6))});
  return {rules:one('Rules',rules),ai:one('Rules+AI',ai),tape:events,sameTape:rules.tapeSig===ai.tapeSig&&rules.tapeSeen===ai.tapeSeen&&rules.startCash===ai.startCash};
}
export const booksFrom=out=>out?.books??null;

const usd=x=>(x<0?'-$':'$')+Math.abs(x).toFixed(2);
const usdCost=x=>x===0?'$0.00':(x<0?'-$':'$')+Math.abs(x).toFixed(Math.abs(x)<0.01?4:2);
// Plain-words result. The numbers come from the desk's own report(), so desk and replay never disagree.
export function formatReplay(out){
  const L=['REPLAY · '+(out.from??'no data')+' to '+(out.to??'no data')+' · '+out.days+' day(s), '+out.coins+' coin(s), '+out.events+' recorded events'];
  const noAi=!!out.books&&!out.tapeHasAi;
  const line=(label,s,aiUnknown=false)=>{
    const r=report(s.book,[]);
    let cost=0,wins=0;
    for(const f of inPairs(s.book.log)){if(f.side==='buy')cost=f.price*f.qty+f.fee;else if(f.qty*f.price-f.fee-cost>0)wins++;}
    const ai=s.aiCost??0;
    return label+' closed trades: '+r.closed+' · wins: '+wins+' · net after fees: '+usd(r.realized)+
      ' · AI cost: '+(aiUnknown?'not recorded':usdCost(ai))+' · net after fees and AI cost: '+(aiUnknown?'not recorded':usdCost(r.realized-ai))+' · fees: '+usd(r.fees)+
      ' · worst drawdown: '+usd(-r.drawdown)+' · cash: '+usd(r.cash)+(r.position?' · still holding '+r.positions.map(p=>p.mint).join(', '):'')+' · orders that failed: '+(s.errors??0);
  };
  // Named rule sets stay, so an old replay that asks for "today" and "early" still prints them.
  // The two books sit under them, on the same tape: rules only, and rules plus the recorded AI answer.
  for(const name of Object.keys(out.sets)){
    if(out.books&&(name==='Rules'||name==='Rules+AI'))continue;
    const s=out.sets[name];if(!s)continue;
    L.push(line('Rule set "'+name+'":',s));
  }
  if(out.books){
    for(const name of ['Rules','Rules+AI']){const s=out.sets[name];if(s)L.push(line(name+':',s,noAi&&name==='Rules+AI'));}
    if(noAi)L.push('WARNING: this recording holds no AI answers (it was made before they were saved, or the AI never ran). Both books follow the recorded blocks, so they show the same trades and the AI cost is not recorded. It cannot show whether the AI helps.');
  }
  L.push('Replay cannot show how our own trades would have moved the price: it uses the recorded prices as they were.');
  L.push('The bot only saw the coins and trades it was watching when it recorded, so this is a sample. Paper results are a guess, not a promise.');
  return L.join('\n');
}
