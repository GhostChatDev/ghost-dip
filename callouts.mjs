// The callout practice: people call out a coin on GMGN, and practice accounts of their own buy it. A test of the owner's idea, not a proven rule.
// Four accounts, each with 10 SOL of practice money and one coin at a time: "first" buys a coin's first callout, "crowd" when three different
// people call it within five minutes, "good" when the caller's earlier calls did well, and "none" buys a coin of the same size that nobody
// called, at the same moments: the others must beat it. They sell by the rules of Ghost Dip (bigrules.mjs). Paper only: no wallet, no order,
// and the lock on real money never reads them. A callout's text is written by strangers: it is dropped at the door, never kept or read.
import {randomUUID} from 'node:crypto';
import {address,book,copyBuy,request,rollover,writeOff} from './strategy.mjs';
import {WIDE,SOL_USD,PRACTICE_USD} from './bigrules.mjs';
import {heldOf,heldMints,seat} from './held.mjs';
import {closedTrades} from './learn.mjs';

const MIN=60000,DAY=864e5,HOST='https://openapi.gmgn.ai';
export const CALL=Object.freeze({everyMs:10000,freshMs:90000, // a callout older than this is no reason to buy any more
  crowd:3,crowdMs:5*MIN,memoryMs:DAY,warmMs:60*MIN, // it listens for an hour before it can know what a first callout is
  minCalls:10,hit:.3,callerMs:6*60*MIN, // a good caller: this many calls in 30 days, this share of them doubled; asked again after 6 hours
  stuckMs:35*MIN,need:100,days:7});
export const CALL_RULES=Object.freeze({...WIDE,hold:1});
const NAMES=Object.freeze({first:'First call',crowd:'Crowd',good:'Good callers',none:'No callout (to compare)'}),KINDS=Object.keys(NAMES);
const num=x=>{const n=Number(x);return Number.isFinite(n)?n:null;};

// GMGN's callouts, read with the owner's key. Only its two read-only questions are here; a key alone cannot trade there. null = no key.
export function gmgnSource(raw,api=(...a)=>fetch(...a),gapMs=1200){
  const key=typeof raw==='string'?raw.trim().replace(/^["']|["']$/g,''):'';if(!key)return null;
  // One question at a time with a pause between: two callout questions at once are over GMGN's free plan.
  let line=Promise.resolve();
  const post=(path,body)=>{const mine=line.then(()=>send(path,body));line=mine.catch(()=>{}).then(()=>new Promise(r=>setTimeout(r,gapMs)));return mine;};
  const send=async(path,body)=>(await request(HOST+path+'?timestamp='+Math.floor(Date.now()/1000)+'&client_id='+randomUUID(),{method:'POST',headers:{'X-APIKEY':key,'Content-Type':'application/json'},body:JSON.stringify(body)},api,14000))?.data??{};
  return {
    // All callouts since then (ms), a few pages at most.
    async feed(since){
      const rows=[];let page=null;
      for(let i=0;i<4;i++){const d=await post('/v1/callout/global',{chains:['sol'],limit:50,...(page?{page_token:page}:{since})});if(Array.isArray(d.list))rows.push(...d.list);page=d.next_page_token;if(!page)break;}
      return rows;
    },
    // How a caller did in the last 30 days, or null when GMGN does not know.
    async caller(wallet){const s=(await post('/v1/callout/get_record',{chain:'sol',call_wallet:wallet,limit:1})).summary?.['30d'],calls=num(s?.total_calls),hits=num(s?.hit_2x_count);return calls===null?null:{calls,hits:hits??0};}
  };
}
const NO={401:'GMGN refused the key: check it in Render',403:'GMGN refused the key: check it in Render',429:'GMGN says too many questions: it rests a few minutes'};
const WAITS='It waits for the GMGN key (GMGN_API_KEY in Render)';

// source = gmgnSource(). market = market.mjs: quote(mint), quotes(), basic(mint) = why a coin is unsafe. offer(q) = Jupiter's offer to buy and sell
// 1 SOL of it, false when it costs too much, undefined when there is no room to ask now. on() = the bot runs on practice money.
export function createCallouts({state,source,market,offer,on=()=>true,save=()=>{},pick=Math.random}){
  if(!source){if(state.callouts)state.callouts.why=WAITS;else state.callouts={why:WAITS};}
  let asking=false,buying=false,askAt=-Infinity,rest=0,noCallers=0;const signals=new Map(),looking=new Set(); // signals: coin -> {at, kinds}
  const S=()=>{let s=state.callouts;if(!s?.books){const books=Object.fromEntries(KINDS.map(k=>{const b=book(PRACTICE_USD);b.startCash=PRACTICE_USD;return [k,b];}));s=state.callouts={since:Date.now(),why:'',count:0,mints:0,last:0,heard:{},coins:{},callers:{},books};}return s;};
  const books=()=>source&&state.callouts?.books?KINDS.map(k=>({id:k,book:state.callouts.books[k],rules:CALL_RULES})):[];
  const free=k=>{const b=S().books[k];rollover(b);return !heldOf(b).length&&b.cash>=CALL_RULES.minBuy;};
  const signal=(mint,kind)=>{const s=signals.get(mint);if(s)s.kinds.add(kind);else signals.set(mint,{at:Date.now(),kinds:new Set([kind])});};
  // One callout. Only five things are kept: which, which coin, who, when, and that it was heard.
  function hear(s,r){
    const now=Date.now(),t=num(r?.create_time),mint=r?.call_token,who=r?.call_wallet;
    if(typeof r?.ulid!=='string'||r.ulid.length>40||r.chain!=='sol'||!address(mint)||!address(who)||!(t>0)||t>now+MIN||now-t>CALL.memoryMs||Object.hasOwn(s.heard,r.ulid))return;
    s.heard[r.ulid]=t;s.count++;s.last=Math.max(s.last,t);
    const old=s.coins[mint],c=old??(s.coins[mint]={calls:[]});if(!old)s.mints++;
    c.calls.push([t,who]);if(c.calls.length>30)c.calls.shift();
    if(now-t>CALL.freshMs)return;
    if(!old&&now-s.since>=CALL.warmMs)signal(mint,'first');
    if(!c.crowd&&new Set(c.calls.filter(x=>x[0]>t-CALL.crowdMs&&x[0]<=t).map(x=>x[1])).size>=CALL.crowd){c.crowd=t;signal(mint,'crowd');}
    void judge(s,mint,who);
  }
  async function judge(s,mint,who){
    let c=s.callers[who];
    if(!c||Date.now()-c.at>CALL.callerMs){
      // One line for every question: more than three lookups waiting would hold the callout feed back until its callouts are too old.
      if(looking.has(who)||looking.size>=3||Date.now()<noCallers||Date.now()<rest)return;looking.add(who);
      try{const r=await source.caller(who);c=s.callers[who]={at:Date.now(),calls:r?.calls??0,hits:r?.hits??0};s.whyGood='';}
      catch(e){ // too many questions: all of it rests. A key that may not ask this: only the good callers wait
        if(e?.status===429){s.why=NO[429];rest=Date.now()+5*MIN;}else if(NO[e?.status]){s.whyGood='Good callers has to wait: GMGN does not tell this key how callers did';noCallers=Date.now()+30*MIN;}
        return;}finally{looking.delete(who);}
    }
    if(c.calls>=CALL.minCalls&&c.hits/c.calls>=CALL.hit)signal(mint,'good');
  }
  function forget(s){
    const now=Date.now();
    for(const [k,t] of Object.entries(s.heard))if(now-t>CALL.memoryMs)delete s.heard[k];
    for(const [m,c] of Object.entries(s.coins))if(now-c.calls.at(-1)[0]>CALL.memoryMs)delete s.coins[m];
    for(const [w,c] of Object.entries(s.callers))if(now-c.at>CALL.callerMs)delete s.callers[w];
  }
  async function listen(){
    const s=S(),now=Date.now();if(asking||now<rest||now-askAt<CALL.everyMs)return;asking=true;askAt=now;
    try{
      // A callout can reach GMGN's list some seconds late, so each question goes back a little.
      const rows=await source.feed(Math.max(s.last-30000,now-10*MIN)),n=s.count;s.why='';
      for(const r of [...rows].sort((a,b)=>(num(a?.create_time)??0)-(num(b?.create_time)??0)))hear(s,r);
      forget(s);if(s.count!==n)save();
    }catch(e){s.why=NO[e?.status]??'GMGN did not answer: it tries again';rest=Date.now()+(NO[e?.status]?5*MIN:30000);}finally{asking=false;}
  }
  // Buys: a coin with a callout that is still warm, a safe one, in size, for a fair offer.
  async function buy(){
    if(buying)return;const s=S(),now=Date.now();
    for(const [m,x] of signals)if(now-x.at>CALL.freshMs||![...x.kinds].some(free))signals.delete(m);
    for(const [mint,x] of signals){
      const q=market.quote(mint);if(!q)continue;
      const no=market.basic(mint);if(no==='not known'||no==='its numbers are too old')continue; // its numbers are on their way
      if(no||!(q.cap>=CALL_RULES.capMin&&q.cap<=CALL_RULES.capMax)){signals.delete(mint);continue;}
      buying=true;let o;
      try{o=await offer(q);}catch{o=undefined;}finally{buying=false;}
      if(o===undefined||!on())return; // no room now: the next second tries again
      signals.delete(mint);if(!o||Date.now()-x.at>CALL.freshMs)return;
      let bought=false;
      for(const k of x.kinds)if(free(k)&&copyBuy(s.books[k],{mint,price:o.buy.price,cost:SOL_USD,quotes:o},CALL_RULES.dayLossUsd,CALL_RULES)){
        const p=heldOf(s.books[k])[0];p.cap=q.cap;s.books[k].log.at(-1).at={cap:q.cap};if(k!=='none')bought=true;}
      // Its twin, to compare: a coin of the same kind of size that nobody called, bought in the same way.
      if(bought&&free('none')){
        const small=c=>c<=CALL_RULES.splitOver,l=market.quotes().filter(r=>r.mint!==mint&&!s.coins[r.mint]&&r.cap>=CALL_RULES.capMin&&r.cap<=CALL_RULES.capMax&&small(r.cap)===small(q.cap)&&!market.basic(r.mint));
        if(l.length)signal(l[Math.floor(pick()*l.length)].mint,'none');}
      save();return; // one offer at a time
    }
  }
  // Written off only while prices come in for other coins and this one had none at the last look too: right after a stop or a restart no coin has one yet.
  let lost=new Set();
  function writeOffs(){
    const flowing=market.status().up&&market.quotes().some(q=>q?.price>0),before=lost;lost=new Set();
    for(const {book:b} of books())for(const p of heldOf(b)){
      if(!flowing||market.quote(p.mint))continue;
      lost.add(p.mint);if(before.has(p.mint)&&Date.now()-p.time>CALL.stuckMs){writeOff(seat(b,p.mint),CALL_RULES);save();}
    }
  }
  return {books,
    // How many people called this coin on GMGN, for the Trader (team.mjs): numbers only. null = not listening.
    about(mint){const s=state.callouts;if(!source||!s?.books||s.why)return null;const c=s.coins[mint]?.calls??[],now=Date.now(),who=l=>new Set(l.map(x=>x[1])).size;return {differentCallers5min:who(c.filter(x=>now-x[0]<=CALL.crowdMs)),differentCallersToday:who(c)};},
    wanted:()=>[...signals.keys()],held:()=>books().flatMap(x=>heldMints(x.book)),
    // Once a second. Nothing in the bot waits for it.
    async tick(){if(!source||!on())return;S();await listen();await buy();writeOffs();}
  };
}

const mean=l=>l.length?l.reduce((a,b)=>a+b,0)/l.length:null;
// For the page. Percent of the money put in, after costs.
export function calloutsView(state,running){
  const s=state.callouts;if(!s)return null;if(!s.books)return {why:s.why,running:!!running,calls:0,coins:0,rows:[],done:[]};
  const lists=Object.fromEntries(KINDS.map(k=>[k,closedTrades(s.books[k].log)])),other=mean(lists.none.map(t=>t.pct)),days=(Date.now()-s.since)/DAY;
  const rows=KINDS.map(k=>{
    const l=lists[k],pct=l.map(t=>t.pct),avg=mean(pct),avgWo3=mean([...pct].sort((a,b)=>b-a).slice(3));
    return {id:k,name:NAMES[k],closed:l.length,wins:l.filter(t=>t.net>0).length,avg,avgWo3,net:l.reduce((n,t)=>n+t.net,0),open:heldMints(s.books[k]),
      verdict:k==='none'?null:l.length<CALL.need||days<CALL.days?'too few':avg>0&&avgWo3>0&&avg>(other??0)?'passing':'failing'};});
  return {why:[s.why,s.whyGood].filter(Boolean).join('. '),running:!!running,since:s.since,listening:Date.now()-s.since<CALL.warmMs,calls:s.count,coins:s.mints,need:CALL.need,days:CALL.days,stake:SOL_USD,rows,
    done:KINDS.flatMap(k=>lists[k].slice(-8).map(t=>({who:NAMES[k],mint:t.mint,out:t.out,net:t.net,pct:t.pct,why:t.why}))).sort((a,b)=>b.out-a.out).slice(0,8)};
}
