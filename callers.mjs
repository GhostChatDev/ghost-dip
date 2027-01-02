// "Follow the callers", on trial as practice. People who call out coins on pump.fun mostly buy the coin first, about a minute before they call. This
// watches the wallets of 133 callers on the Solana chain (a light live signal "this wallet changed", and a regular look at every wallet in case one is missed), and when the first of them buys a mid-size coin on PumpSwap the practice buys 1 SOL of it at once and sells
// 15 minutes later. The callers were picked on July to November 2026 (JOURNAL.md test 66); the rule and its pass mark were written down before the first bet (test 67).
// Prices come from what the pool holds at that moment, with its hidden SOL, the coin's fee and our own size in them: ghostmath.mjs, written in Rust.
// Paper only: it reads the chain. Nothing is signed or sent.
import {sureOf} from './luck.mjs';
import {readSwap,poolHidden,coinsFor,solFor,normalFee,stillThere,judge} from './ghostmath.mjs';
import {b58encode} from './pumplogs.mjs';
import {boughtIn} from './follow.mjs';

const MIN=60000,DAY=86400000,SWAP='pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA',SOL='So11111111111111111111111111111111111111112',LAMPORTS=1e9;
// Money in SOL. size = what 1 billion coins are worth. send = the network's price for a buy and a sale. late = a copy that buys a minute later. twin = a copy that buys
// at a random later moment, 16 to 45 minutes on. Both only measure.
export const CALLERS=Object.freeze({start:10,stake:1,holdMs:15*MIN,minSize:400,maxSize:16000,minBuy:.1,again:DAY,slots:9,send:.002,lateMs:MIN,twinMs:[16*MIN,45*MIN],need:300,callers:30,
  signMs:30000,tardyMs:5*MIN,markMs:30000,cheap:.002,group:10,perTick:10,perSecond:3,askMs:20000,loud:60,asks:.7,asksAtOnce:3,reads:.8,readsAtOnce:2,slack:3,lookMs:3000,atOnce:8,restMs:5000,hangMs:1500,againAskMs:1000,looks:6,giveUpMs:10*MIN,tipSlots:5,oldMs:120*MIN,enough:20,many:100,manyMs:10*MIN,asideMs:DAY,againMs:1000,backMs:30000,quietMs:10000,deadMs:8000,openMs:2*MIN});
// "Pile-in" (JOURNAL.md test 68): the same, but the sign is the second caller who buys a coin within 30 minutes, out of a longer list of callers.
export const CROWD=Object.freeze({...CALLERS,need:200,callers:20,people:2,withinMs:30*MIN});
const HEAT_MS=6*60*MIN;
const NEW=0,QUEUED=1,READ=2,STRANGE=3,LOST=4; // how far a transaction on a wallet's list has come
const sizeOf=p=>(p.sol+p.hidden)*1e6/p.coins; // what 1 billion coins are worth, in SOL

// The trades PumpSwap itself printed in one transaction. A line that another program printed is not believed.
export function swapsIn(logs){
  const out=[],stack=[];
  for(const l of Array.isArray(logs)?logs:[]){
    if(typeof l!=='string')continue;
    const m=/^Program (\w{32,44}) (invoke|success|failed)/.exec(l);
    if(m){if(m[2]==='invoke')stack.push(m[1]);else stack.pop();continue;}
    if(stack.at(-1)!==SWAP||!l.startsWith('Program data: '))continue;
    const b=Buffer.from(l.slice(14),'base64'),x=readSwap(b);if(x)out.push({...x,pool:b58encode(b.subarray(120,152)),who:b58encode(b.subarray(152,184))});
  }
  return out;
}

// buys() = false: the owner switched new bets off. Nothing is listened to; open bets are still sold and compared.
// state.callers and state.crowd are the saved parts, one for each practice. wallets = the callers of the first one, more = those that only Pile-in looks at. rpc(method, params) = one question to a Solana server; socket() = a new live connection to one.
export function createCallers({state,wallets:main,more=[],crowd=null,rpc,socket,rule=CALLERS,now=Date.now,on=()=>true,buys=()=>true,save=()=>{},random=Math.random,wait=ms=>new Promise(r=>{setTimeout(r,ms).unref?.();})}){
  const wallets=[...main,...more.filter(w=>!main.includes(w))],own=new Set(main);
  const books=[{key:'callers',rule,signs:[],rest:0,markAt:0},...(crowd?[{key:'crowd',rule:crowd,signs:[],rest:0,markAt:0}]:[])];
  const aside=new Map(),pools=new Map(),groups=[];let busy=false,budget=0,budgetAt=0;
  // Every transaction shows what the wallet held before and after it, so a caller's own transactions link up like a chain.
  // funds = the balance up to which everything is explained, and its slot (0.4 s of the chain). seen = the newest balance. hot = wallets where the two differ: a link is missing.
  const hot=new Map(),funds=new Map(),seen=new Map(),asked=new Set(),busyness=new Map();let tip=0,todo=[],lookAt=-Infinity,looking=false,began=null,bad=0,badAt=0,reading=0,asks=0,reads=0,listenAt=0,quiet=0;
  for(let i=0;i<wallets.length;i+=rule.group)groups.push({list:wallets.slice(i,i+rule.group),ws:null,backAt:0,fails:0});
  for(const {key} of books)if(typeof state[key]!=='object'||Array.isArray(state[key]))delete state[key];
  const round=x=>Math.round(x*1e5)/1e5;
  // The server counts each kind of question by itself, so each kind rests by itself when one is refused.
  const kinds={getMultipleAccounts:{until:0,n:0},getSignaturesForAddress:{until:0,n:0},getTransaction:{until:0,n:0}},rests=m=>now()<Math.max(quiet,kinds[m].until);
  // One in ten answers of the public server hangs for seconds. Then the same is asked once more beside it, and the first answer counts.
  const quick=(m,p)=>new Promise((res,rej)=>{
    let under=1,over=false;const go=()=>{Promise.resolve().then(()=>rpc(m,p)).then(x=>{over=true;res(x);},e=>{if(--under===0){over=true;rej(e);}});};
    go();void wait(rule.hangMs).then(()=>{if(over||rests(m)||!on())return;under++;if(m==='getTransaction')reads--;else if(m==='getSignaturesForAddress')asks--;go();});
  });

  // ---- the live connections: 10 wallets on each
  function drop(g){const ws=g?.ws;if(!ws)return;const worked=g.subs.size>0;g.fails=worked?0:g.fails+1;g.ws=null;
    // The public server cuts connections every few minutes: one that worked comes back within 1 to 4 seconds. One that never did waits longer each time.
    g.backAt=now()+(worked?rule.againMs*(1+3*random()):Math.min(rule.backMs*2**(g.fails-1),10*MIN));try{ws.close();}catch{/* closed already */}}
  const ask=(g,who)=>{if(!aside.has(who)&&!g.todo.includes(who)&&![...g.subs.values()].includes(who))g.todo.push(who);};
  const leaveOut=who=>{aside.set(who,now()+rule.asideMs);hot.delete(who);funds.delete(who);seen.delete(who);busyness.delete(who);todo=todo.filter(j=>j.who!==who);drop(groups.find(g=>g.list.includes(who)));};
  function heard(g,ws,text){
    if(g.ws!==ws)return;
    let d;try{d=JSON.parse(text);}catch{return;}
    g.at=now();
    if(d?.id){const who=g.asked.get(d.id)?.who;if(!who)return;g.asked.delete(d.id);if(d.result!==undefined){g.subs.set(d.result,who);}else{ask(g,who);g.calmAt=now()+10000;}return;} // refused: asked again a little later
    const who=g.subs.get(d?.params?.subscription),v=d?.params?.result?.value;if(!who||!v)return;
    if(now()-g.from>=MIN){g.from=now();g.count.clear();}
    const n=(g.count.get(who)??0)+1;g.count.set(who,n);
    // A wallet that changes more than once a second is a machine: left out for a day.
    if(n>rule.loud)return leaveOut(who);
    if(!on())return;
    observe(who,v.lamports,d.params.result.context?.slot);
  }
  // A wallet's balance, as told by the connection or seen in the look at all of them.
  function observe(who,sol,slot){
    if(!Number.isFinite(sol)||!Number.isFinite(slot)){if(!hot.has(who))hot.set(who,{since:now(),tries:0,at:0,list:new Map()});return;} // only a sign that something happened
    tip=Math.max(tip,slot);const was=seen.get(who);if(was&&slot<was.slot)return; // from a server that is behind
    seen.set(who,{sol,slot});if(!funds.has(who))funds.set(who,{sol,slot});
    const f=funds.get(who),h=hot.get(who);if(!h&&f.sol===sol){f.slot=slot;return;}
    if(h&&was?.sol===sol)return;
    const k=h??{since:now(),list:new Map()};k.tries=0;k.at=0;hot.delete(who);hot.set(who,k); // the newest last
  }
  // Every 3 seconds the balances of all wallets, 100 in one question: a trade always moves the trader's balance. So a deaf connection, or an hour away, hides nothing.
  async function balances(yes,no){
    const t=now();if(looking||t-lookAt<rule.lookMs||rests('getMultipleAccounts'))return;looking=true;lookAt=t;const mine=began,l=wallets.filter(w=>!aside.has(w)),parts=[];for(let i=0;i<l.length;i+=100)parts.push(l.slice(i,i+100));
    try{await Promise.all(parts.map(async part=>{
      let r;try{r=await quick('getMultipleAccounts',[part,{encoding:'base64',dataSlice:{offset:0,length:0},commitment:'confirmed'}]);if(!Array.isArray(r?.value)||r.value.length!==part.length)throw Error('no answer');yes('getMultipleAccounts');}catch(e){return no('getMultipleAccounts',e);}
      if(began!==mine)return;const slot=r.context?.slot??0;
      part.forEach((w,i)=>observe(w,r.value[i]?.lamports??0,slot));
    }));if(began===mine&&!bad&&state.callers)state.callers.look={at:t,funds:Object.fromEntries([...funds].map(([w,f])=>[w,[f.sol,f.slot]]))};}finally{looking=false;}
  }
  // What did they do? Their balance says when to look, the chain's own list which transaction it was, and the transaction what was traded.
  async function listen(){
    const t=now();begin(t);asks=Math.min(rule.asksAtOnce,asks+rule.asks*(t-listenAt)/1000);reads=Math.min(rule.readsAtOnce,reads+rule.reads*(t-listenAt)/1000);listenAt=t;
    for(const j of todo.filter(j=>t-j.c.time>rule.oldMs)){j.c.state=LOST;plan(j.who);}todo=todo.filter(j=>j.c.state===QUEUED);if(t<quiet)return;
    // Side by side: one slow answer holds up nothing else. Only a refusal makes its kind of question rest: 1 second, then 2, 4 and 5 while no answer comes. The server
    // counts all who share the bot's address, so some refusals are not about our own questions.
    // 5 failures in a row: the server is away, not slow. Then it is asked now and then, and once it answers, every connection is tried again at once.
    const no=(m,e)=>{const t=now(),k=kinds[m];if(!bad++)badAt=t;if(e?.status===429&&t>=k.until)k.until=t+Math.min(rule.restMs,1000*2**k.n++);if(bad>=5)quiet=Math.max(quiet,t+(t-badAt>2*MIN?MIN:3000));};
    const yes=m=>{if(bad>=5)for(const g of groups)if(!g.ws){g.backAt=0;g.fails=0;}bad=0;kinds[m].n=0;};
    await balances(yes,no);if(!on()||now()<quiet)return;
    const pick=[];if(!rests('getSignaturesForAddress'))for(const [w,h] of [...hot].reverse())if(asks-pick.length>=1&&asked.size+pick.length<rule.atOnce&&!aside.has(w)&&!asked.has(w)&&now()>=h.at)pick.push(w); // the newest first
    asks-=pick.length;
    await Promise.all(pick.map(async who=>{
      asked.add(who);try{await ask1(who,yes,no);}finally{asked.delete(who);}
    }));
    if(on())await readAll(yes,no);
  }
  // After a restart it goes on from the last balances that were explained, at most 2 hours back: what they did in between is looked at, and counted as missed.
  function begin(t){
    if(began!=null)return;const k=state.callers?.look;began=t;if(!(k?.at<=t&&t-k.at<=rule.oldMs)||!k.funds||typeof k.funds!=='object')return;
    for(const w of wallets){const f=k.funds[w];if(Array.isArray(f)&&f.length===2&&f.every(Number.isFinite)){funds.set(w,{sol:f[0],slot:f[1]});seen.set(w,{sol:f[0],slot:f[1]});}}
  }
  // For the card: of all their transactions, how many were looked at in time. One that was given up is counted too.
  function count(time){const c=state.callers??={since:now()};if(!(c.heard?.n>=0))c.heard={n:0,late:0};c.heard.n++;if(now()-time>rule.signMs)c.heard.late++;}
  // The list of a wallet's transactions since the balance that is explained. Most are strangers' who only name him.
  async function ask1(who,yes,no){
    const h=hot.get(who),mine=began;if(!h)return;const f=funds.get(who),limit=h.limit??(f&&seen.get(who).slot-f.slot>75?1000:25);let l;
    try{l=await quick('getSignaturesForAddress',[who,{limit,commitment:'confirmed'}]);if(!Array.isArray(l))throw Error('no answer');yes('getSignaturesForAddress');}catch(e){h.at=now()+rule.againAskMs;return no('getSignaturesForAddress',e);}
    if(began!==mine||aside.has(who)||hot.get(who)!==h)return; // stopped, left out, or explained while it was under way
    const t=now(),g=funds.get(who),from=g?g.slot-rule.slack:-1; // the slot of a balance can be a little ahead of what is in it
    l.forEach((x,i)=>{
      if(Number.isFinite(x.slot)&&x.slot<=from||g?.done?.has(x.signature))return;const c=h.list.get(x.signature);if(c){c.pos=i;return;}
      const time=x.blockTime?x.blockTime*1000:t;if(t-time<=rule.oldMs)h.list.set(x.signature,{sig:x.signature,slot:x.slot??Infinity,pos:i,time,sure:!!x.blockTime,err:!!x.err,state:NEW});
    });
    if(l.length>=limit&&l.at(-1).slot>from&&limit<1000){h.limit=1000;h.at=0;return;} // it does not reach back far enough: once more, the long list
    plan(who);
  }
  // Which transactions have to be read until the chain of balances is closed? Between two that are known, nothing of his own happened when the balance is the same:
  // all in between are strangers'. Else the newest and the middle one are read, which halves the rest.
  function plan(who){
    const h=hot.get(who),f=funds.get(who),n=seen.get(who);if(!h)return;if(!f||!n){hot.delete(who);return;}
    const l=[...h.list.values()].filter(c=>c.slot<=n.slot||c.slot===Infinity).sort((a,b)=>a.slot-b.slot||b.pos-a.pos);
    const end=()=>{funds.set(who,{...n,done:new Set([...(f.done??[]),...l.map(c=>c.sig)].slice(-60))});hot.delete(who);todo=todo.filter(j=>j.who!==who);};
    for(let i,at=f.sol;(i=l.findIndex(c=>c.state===READ&&c.pre!==c.post&&c.post===at&&c.slot<=f.slot&&!c.old))>=0;){l[i].old=true;at=l[i].pre;} // led to the explained balance: from before it
    const mine=l.filter(c=>c.state===READ&&c.pre!==c.post&&!c.old);
    let at=f.sol,left=[...mine];for(let i;(i=left.findIndex(c=>c.pre===at))>=0;)at=left.splice(i,1)[0].post; // in whatever order the list names those of one slot
    if(at===n.sol&&!left.length&&mine.length)return end();
    const want=[];let gap=[],known=f.sol,missing=false;
    const close=to=>{if(!gap.length)missing||=known!==to;else if(known===to)for(const c of gap)c.state=STRANGE;else if(gap.length<=3)want.push(...gap);else want.push(gap.at(-1),gap[gap.length>>1]);gap=[];};
    for(const c of l){if(c.old)continue;if(c.state===READ){close(c.pre);known=c.post;}else if(c.state===NEW||c.state===QUEUED)gap.push(c);}
    close(n.sol);
    for(const c of want)if(c.state===NEW){c.state=QUEUED;todo.push({who,c,at:0});}
    if(!want.length&&!missing)return end();
    // What is explained from the oldest on is kept, also over a restart.
    for(let i=0,sol=f.sol;i<l.length;i++){const c=l[i];if(c.old)continue;if(c.state===READ&&c.pre===sol)sol=c.post;else if(c.state!==STRANGE)break;if(!(l[i+1]?.slot<=c.slot)&&c.slot<Infinity&&c.slot>=f.slot)funds.set(who,{sol,slot:c.slot,done:new Set([...(f.done??[]),...l.slice(0,i+1).map(c=>c.sig)].slice(-60))});}
    if(!missing){h.at=Infinity;h.gone=0;return;} // the next one that is read goes on from here
    // A link is missing: the list is behind. Looked at again after 1, 1, 2, 4, 8 and 8 seconds, then every minute. After 10 minutes it is counted as missed.
    h.gone||=now();if(now()-h.gone>rule.giveUpMs&&!want.length){count(h.since);return end();}
    h.at=now()+(h.tries<rule.looks?Math.min(8000,rule.againAskMs*2**Math.max(0,h.tries-1)):MIN);h.tries++;
  }
  async function readAll(yes,no){
    if(rests('getTransaction'))return;
    todo.sort((a,b)=>b.c.time-a.c.time);const now1=now(),some=todo.filter(j=>now1>=j.at).slice(0,Math.max(0,Math.min(Math.floor(reads),rule.atOnce-reading)));reads-=some.length;reading+=some.length;todo=todo.filter(j=>!some.includes(j));
    await Promise.all(some.map(async j=>{
      const c=j.c,mine=began;let x;try{x=await quick('getTransaction',[c.sig,{encoding:'json',commitment:'confirmed',maxSupportedTransactionVersion:1}]);yes('getTransaction');}catch(e){if(began===mine&&!aside.has(j.who))todo.push(j);return no('getTransaction',e);}finally{reading--;}
      if(began!==mine||aside.has(j.who))return;
      if(!x){j.at=now()+(now()-c.time<=rule.signMs?2*rule.againAskMs:5*MIN);todo.push(j);return;} // not there yet: asked again while it can still be followed, then now and then
      // No time on the list: the one on the trade itself. None there either: taken for late, a late buy is never followed.
      if(!c.sure)c.time=x.blockTime?x.blockTime*1000:now()-rule.signMs-1000;if(Number.isFinite(x.slot)){if(c.slot===Infinity)c.slot=x.slot;tip=Math.max(tip,x.slot);}
      const keys=[...(x.transaction?.message?.accountKeys??[]).map(k=>k?.pubkey??k),...(x.meta?.loadedAddresses?.writable??[]),...(x.meta?.loadedAddresses?.readonly??[])],k=keys.indexOf(j.who),pre=x.meta?.preBalances?.[k],post=x.meta?.postBalances?.[k];
      if(!Number.isFinite(pre)||!Number.isFinite(post))c.state=STRANGE;else Object.assign(c,{state:READ,pre,post});
      if(pre!==post){
        const t=now(),b=(busyness.get(j.who)??[]).filter(x=>t-x<=rule.manyMs);if(t-c.time<=rule.manyMs)b.push(c.time);busyness.set(j.who,b);if(b.length>rule.many)return leaveOut(j.who);
        if(!c.err&&!x.meta?.err){count(c.time);warmth(x,{who:j.who,time:c.time});signal(x,j.who,c.time);}
      }
      plan(j.who);
    }));
    for(const b of books)if(b.signs.length>500)b.signs.splice(0,b.signs.length-500);
  }
  function signal(x,who,at){
    for(const q of swapsIn(x.meta?.logMessages))if(q.who===who){
      const s={...q,at,slot:x.slot};if(own.has(who))books[0].signs.push({...s});
      if(books[1]&&q.buy&&q.sol>=crowd.minBuy*LAMPORTS){const p=pile(s);if(p)books[1].signs.push(p);}
    }
  }
  // The buy that made it a pile-in: the later one of the first two different callers within 30 minutes, whichever of them was read first. null = not yet.
  function pile(s){
    const c=state.crowd??={since:now()};if(!c.bought||typeof c.bought!=='object'||Array.isArray(c.bought))c.bought={};
    const m=c.bought[s.pool]??={};m[s.who]=[...(Array.isArray(m[s.who])?m[s.who]:[]),[s.at,s.slot,s.sol,s.fee,s.poolSol,s.poolCoins,s.hidden].map(x=>Number.isFinite(x)?Number(x.toPrecision(13)):0)].slice(-3);
    const near=Object.entries(m).flatMap(([who,l])=>l.map(x=>({who,x}))).filter(({x})=>Math.abs(x[0]-s.at)<=crowd.withinMs).sort((a,b)=>a.x[0]-b.x[0]),seen=new Set();
    for(const {who,x:[at,slot,sol,fee,poolSol,poolCoins,hidden]} of near){seen.add(who);if(seen.size>=crowd.people)return {buy:true,pool:s.pool,who,at,slot,sol,fee,poolSol,poolCoins,hidden};}
    return null;
  }
  // For the page: every coin they buy, also on the launch curve and on other exchanges. To look at, never a sign by itself.
  function warmth(x,j){
    const c=state.callers,t=now();if(t-j.time>HEAT_MS)return;const i=(x.transaction?.message?.accountKeys??[]).map(k=>k?.pubkey??k).indexOf(j.who),sol=i<0?0:Math.max(0,(x.meta?.preBalances?.[i]-x.meta?.postBalances?.[i])/LAMPORTS||0),mints=boughtIn(x,j.who);
    const H=c.heat&&typeof c.heat==='object'&&!Array.isArray(c.heat)?c.heat:(c.heat={});
    for(const m of mints){const h=H[m]??={at:0,sol:0,who:[]};h.at=Math.max(h.at,j.time);h.sol=round(h.sol+sol/mints.length);if(!h.who.includes(j.who))h.who.push(j.who);}
    for(const [m,h] of Object.entries(H))if(!h||!Array.isArray(h.who))delete H[m];const old=Object.entries(H).sort((a,b)=>b[1].at-a[1].at);old.forEach(([m,h],k)=>{if(k>=150||t-h.at>HEAT_MS)delete H[m];});
  }
  function link(){
    let opened=false;const t=now();
    for(const [who,until] of aside)if(until<=t){aside.delete(who);const g=groups.find(g=>g.list.includes(who));if(g.ws)ask(g,who);}
    budget=Math.min(15,budget+rule.perSecond*(t-budgetAt)/1000);budgetAt=t; // questions to the server: all its connections share the address of the bot
    for(const g of groups){
      const ws=g.ws;
      if(!ws){
        const list=g.list.filter(w=>!aside.has(w));if(opened||t<g.backAt||!list.length)continue;
        opened=true;let s;try{s=socket();}catch{g.fails++;g.backAt=t+rule.backMs;continue;}
        Object.assign(g,{ws:s,todo:list,asked:new Map(),subs:new Map(),count:new Map(),from:t,since:t,at:t,calmAt:0,ping:0,open:false,id:0});
        s.onopen=()=>{if(g.ws===s){g.open=true;g.at=now();}};s.onmessage=e=>{try{heard(g,s,e.data);}catch{/* a strange message never stops the bot */}};s.onclose=()=>{if(g.ws===s)drop(g);};s.onerror=()=>{if(g.ws===s)drop(g);};
        continue;
      }
      if(!g.open){if(t-g.since>=rule.openMs)drop(g);continue;}
      if(g.ping&&g.at>=g.ping)g.ping=0;if(g.ping&&t-g.ping>=rule.deadMs){drop(g);continue;}
      const send=(method,params)=>{const id=++g.id;if(params)g.asked.set(id,{who:params[0],at:t});ws.send(JSON.stringify({jsonrpc:'2.0',id,method,params:params??[]}));};
      try{
        for(const [id,q] of g.asked)if(t-q.at>=rule.askMs){g.asked.delete(id);ask(g,q.who);}
        const some=t<g.calmAt?[]:g.todo.splice(0,Math.min(rule.perTick,Math.floor(budget)));budget-=some.length;
        for(const who of some)send('accountSubscribe',[who,{commitment:'confirmed',encoding:'base64'}]);
        if(!g.ping&&t-g.at>=rule.quietMs){g.ping=t;send('ping');} // silent: any answer, also a refusal, says it lives. A dead one is told to us half a minute late
      }catch{drop(g);}
    }
  }

  // ---- what the pools hold, all of one pool from the same moment
  async function accounts(ids){
    const r=await quick('getMultipleAccounts',[ids,{encoding:'base64',commitment:'confirmed'}]),l=r?.value;if(!Array.isArray(l)||l.length!==ids.length)throw Error('no answer');
    const out=l.map(a=>a&&{owner:a.owner,b:Buffer.from(a.data?.[0]??'','base64')});out.slot=r.context?.slot;if(out.slot>tip)tip=out.slot;return out;
  }
  async function know(ids){
    for(let i=0;i<ids.length;i+=100){
      const part=ids.slice(i,i+100),l=await accounts(part);
      l.forEach((a,k)=>{if(!a)return;const at=o=>b58encode(a.b.subarray(o,o+32)),ok=a.owner===SWAP&&a.b.length>=203&&at(75)===SOL;pools.set(part[k],ok?{mint:at(43),a:at(139),b:at(171)}:null);});
      while(pools.size>3000)pools.delete(pools.keys().next().value);
    }
  }
  // -> Map: pool -> {coins, sol, hidden}, or null when it is gone. decimals only for the ones a bet is thought of.
  async function look(list){
    const all=[...new Map(list.map(p=>[p.pool,p])).values()],out=new Map();
    for(let i=0;i<all.length;i+=25){
      const part=all.slice(i,i+25),l=await accounts(part.flatMap(p=>[p.pool,p.a,p.b,p.mint]));
      part.forEach((p,k)=>{const [pool,a,b,mint]=l.slice(k*4,k*4+4),n=x=>Number(x.b.readBigUInt64LE(64));
        out.set(p.pool,pool&&a?.b.length>=72&&b?.b.length>=72?{coins:n(a),sol:n(b),hidden:poolHidden(pool.b),six:mint?.b[44]===6,slot:l.slot}:null);});
    }
    return out;
  }

  const deep=p=>p.coins*(p.sol+p.hidden);
  const buyAt=(x,p)=>{const coins=coinsFor(rule.stake*LAMPORTS,{...p,fee:x.fee});return coins>0?{coins,ours:rule.stake*LAMPORTS/(1+x.fee),deep:deep(p)}:null;};
  const made=(x,p)=>(p?solFor(x.coins,{...p,fee:x.fee},stillThere(x.ours,x.deep,deep(p)))/LAMPORTS/rule.stake:0)-1-rule.send/rule.stake;
  const tell=(c,x,why)=>{c.feed.unshift({at:x.at,who:x.who,mint:x.mint,buy:x.buy,sol:round(x.sol/LAMPORTS),why});c.feed.length=Math.min(c.feed.length,30);};
  // A pool that is not there three times in a row is gone for good; one empty answer can be a slip of the server.
  const behind=p=>p?.slot<tip-rule.tipSlots; // the answer is over 2 seconds old
  const gone=(x,p)=>{if(p){x.gone=0;return false;}x.gone=(x.gone??0)+1;return x.gone>=3;};

  async function work(B){
    const rule=B.rule,c=state[B.key]??={since:now()},t=now();let dirty=false;
    for(const k of ['n','net','skipped'])if(!Number.isFinite(c[k]))c[k]=0;for(const k of ['open','side','done','bets','feed'])c[k]=Array.isArray(c[k])?c[k].some(x=>!x)?c[k].filter(Boolean):c[k]:[];if(!c.seen||typeof c.seen!=='object')c.seen={};
    // The first buyer of a coin in 24 hours is the sign, also when his buy could not be followed: a later one would be another rule.
    const first=x=>x.buy&&x.sol>=rule.minBuy*LAMPORTS&&!c.seen[x.pool]&&!c.seen[x.mint],took=x=>{c.seen[x.pool]=now();if(x.mint)c.seen[x.mint]=now();},fits=n=>n>=rule.minSize&&n<=rule.maxSize;
    for(const [m,at] of Object.entries(c.seen))if(t-at>=rule.again)delete c.seen[m];
    if(c.bought)for(const [p,m] of Object.entries(c.bought)){ // saved, so a restart forgets nobody; kept as long as an old trade can still be read after an outage
      if(m&&typeof m==='object')for(const [w,l] of Object.entries(m))if(!Array.isArray(l)||!(m[w]=l.filter(x=>Array.isArray(x)&&t-x[0]<=rule.oldMs+rule.withinMs)).length)delete m[w];
      if(!m||typeof m!=='object'||!Object.keys(m).length)delete c.bought[p];
    }
    // Signs that could not be priced in time are let go: a late price would flatter or hurt.
    B.signs=B.signs.filter(x=>{if(t-x.at<=rule.signMs)return true;if(first(x)&&fits(sizeOf({sol:x.poolSol,hidden:x.hidden,coins:x.poolCoins}))){took(x);c.skipped++;dirty=true;}return false;});
    const dueOpen=c.open.filter(b=>t-b.at>=rule.holdMs),dueSide=c.side.filter(s=>s.coins?t-s.bought>=rule.holdMs:t>=s.from),mark=t-B.markAt>=rule.markMs;
    if(t<B.rest||!(B.signs.length||dueOpen.length||dueSide.length||(mark&&c.open.length))){if(dirty)save();return;}
    B.signs.sort((a,b)=>a.at-b.at);const mine=B.signs.slice(); // who bought first comes first
    try{
      const ask=[...new Set(mine.map(x=>x.pool))].filter(p=>!pools.has(p));if(ask.length)await know(ask);
      const want=[];
      for(const x of mine){const p=pools.get(x.pool);if(!p)continue;Object.assign(x,p);if(first(x))want.push(x);}
      const now3=await look([...want,...dueOpen,...dueSide,...(mark?c.open:[])]),at=now();
      if(!on())return;
      // Sales first: they free a place.
      for(const b of dueOpen){
        const p=now3.get(b.pool);if(!p&&!gone(b,p))continue;if(behind(p)&&at-b.at-rule.holdMs<20000)continue;
        const r=made(b,p),tardy=at-b.at-rule.holdMs>rule.tardyMs;c.open=c.open.filter(x=>x!==b);c.n++;c.net+=r*rule.stake;dirty=true;
        c.done.unshift({mint:b.mint,who:b.who,at:b.at,out:at,r,tardy});c.done.length=Math.min(c.done.length,20);
        if(tardy){c.side=c.side.filter(s=>s.bet!==b.id);continue;} // the bot was away: booked, but it is not the rule's own result
        // The first 300 (Pile-in: 200) are the test. Later bets are booked, never judged: looking again and again would find a lucky day.
        if(c.bets.length<rule.need)c.bets.push({id:b.id,at:b.at,who:b.who,fee:b.fee,r,late:b.late??null,twin:b.twin??null});else c.side=c.side.filter(s=>s.bet!==b.id);
      }
      for(const s of dueSide){
        if(!c.side.includes(s))continue;
        const p=now3.get(s.pool),end=r=>{c.side=c.side.filter(x=>x!==s);dirty=true;if(r==null)return;const b=c.bets.find(x=>x.id===s.bet)??c.open.find(x=>x.id===s.bet);if(b)b[s.kind]=r;};
        if(!s.coins){
          if(at-s.from>rule.signMs+MIN){end();continue;} // missed
          if(behind(p))continue;
          if(!p){if(gone(s,p))end(0);continue;} // nothing to buy any more: it kept its money
          const got=buyAt(s,p);if(got){Object.assign(s,got,{bought:at,gone:0});dirty=true;}else end(0);
          continue;
        }
        if(!p&&!gone(s,p))continue;if(behind(p)&&at-s.bought-rule.holdMs<20000)continue;
        end(at-s.bought-rule.holdMs>rule.tardyMs?null:made(s,p));
      }
      const later=new Set(); // no answer about this pool yet: asked again until the sign is too old
      for(const x of mine){
        if(!pools.has(x.pool)){later.add(x);continue;}
        if(!x.mint)continue;
        const p=now3.get(x.pool),size=p&&sizeOf(p);
        if(!x.buy){tell(c,x,'sold');continue;}
        if(x.sol<rule.minBuy*LAMPORTS){tell(c,x,'tiny buy');continue;}
        if(!first(x)){tell(c,x,'had it today');continue;}
        if(!p||p.slot<x.slot||behind(p)){later.add(x);continue;} // none, or one from before his own buy, by a server that is behind: that price is gone
        if(!p.six)continue;
        if(!fits(size)){tell(c,x,size<rule.minSize?'coin too small':'coin too big');continue;}
        took(x);dirty=true;if(at-x.at>rule.signMs){tell(c,x,'seen too late');c.skipped++;continue;} // the price took its time
        if(c.open.length>=rule.slots){tell(c,x,'no place free');c.skipped++;continue;}
        // Some routes of machines pay next to no fee. We would pay what everybody pays.
        const fee=x.fee<rule.cheap?normalFee(size):x.fee,got=buyAt({fee},p);if(!got)continue;
        const base={mint:x.mint,pool:x.pool,a:x.a,b:x.b,fee},id=at+':'+x.mint.slice(0,8),[lo,hi]=rule.twinMs;
        c.open.push({id,who:x.who,at,...base,...got,r:null});tell(c,x,'followed');
        c.side.push({bet:id,kind:'late',from:at+rule.lateMs,...base},{bet:id,kind:'twin',from:at+lo+Math.floor(random()*(hi-lo)),...base});
      }
      if(mark){B.markAt=at;for(const b of c.open){const p=now3.get(b.pool);if(p)b.r=made(b,p);}}
      const did=new Set(mine);B.signs=B.signs.filter(x=>!did.has(x)||later.has(x));
    }catch{B.rest=now()+3000;/* no answer: the next round tries again */}
    if(dirty)save();
  }
  function watching(){return groups.reduce((n,g)=>n+(g.ws&&g.open?g.subs.size:0),0);}
  function halt(forget){if(forget&&state.callers)delete state.callers.look;for(const b of books)b.signs=[];todo=[];hot.clear();funds.clear();seen.clear();busyness.clear();began=null;lookAt=-Infinity;bad=0;quiet=0;for(const k of Object.values(kinds))Object.assign(k,{until:0,n:0});for(const g of groups){const ws=g.ws;Object.assign(g,{ws:null,backAt:0,fails:0});if(ws)try{ws.close();}catch{/* closed already */}}}
  // Switched off nothing is listened to, so nothing tells how far the chain is. While a bet or its copy is open the server is asked for that, and three answers
  // come before the first sale: a price from a server that is behind is then seen as old.
  let pulses=0,pulseAt=-Infinity;
  async function pulse(){
    if(!books.some(b=>state[b.key]?.open?.length||state[b.key]?.side?.length))return true;
    if(now()-pulseAt>=rule.lookMs){pulseAt=now();try{const s=await rpc('getSlot',[{commitment:'confirmed'}]);if(Number.isFinite(s)){tip=Math.max(tip,s);pulses++;}}catch{/* asked again in 3 seconds */}}
    return pulses>=3;
  }
  return {
    watching,stop:()=>halt(false),now,of:wallets.length,main:main.length,aside:()=>aside.size,off:()=>!buys(),
    // Once a second. Stopped: every connection is closed and nothing is asked.
    async tick(){
      if(!on())return halt(true); // stopped by the owner: what happens until the next Start is not its business
      if(buys()){link();await listen();}else{halt(true);if(!await pulse())return;}
      if(busy||!on())return;busy=true;try{for(const b of books)await work(b);}finally{busy=false;}
    }
  };
}
// The five marks of JOURNAL.md tests 67 and 68.
function verdictOf(bets,rule){
  const v=judge(bets);if(!v||v.n<rule.need)return {...v,n:v?.n??0,verdict:'too few'};
  const pass=v.callers>=rule.callers&&v.mean>2*v.noise&&v.withoutBest>0&&v.late>0&&v.beats>=.95;return {...v,verdict:pass?'passing':'failing'};
}
// For the page. Money in SOL, results in percent.
export function callersView(state,running,bot=null,rule=CALLERS,key='callers'){
  const c=state[key];if(!c)return null;
  const l=k=>Array.isArray(c[k])?c[k]:[],ids=new Set(l('bets').map(b=>b.id)),v=verdictOf(l('bets'),rule),waits=v.verdict!=='too few'&&l('side').some(s=>ids.has(s.bet)),pc=x=>Number.isFinite(x)?x*100:null;
  return {since:c.since,running:!!running,...(bot?.off?.()?{off:true}:{}),start:rule.start,stake:rule.stake,n:c.n??0,net:c.net??0,judged:v.n,won:pc(v.won),avg:pc(v.mean),noise:pc(v.noise),avgWoBest:pc(v.withoutBest),late:pc(v.late),beats:pc(v.beats),who:v.callers??0,
    need:rule.need,callers:rule.callers,verdict:waits?'waiting':v.verdict,sure:sureOf(pc(v.mean),pc(v.noise),v.callers??0),skipped:c.skipped??0,covered:c.heard?.n>=rule.enough?(1-c.heard.late/c.heard.n)*100:null,wallet:rule.start+(c.net??0),inCoins:l('open').length*rule.stake,watching:bot?.watching()??0,of:bot?.of??0,main:bot?.main??0,aside:bot?.aside()??0,
    coins:Object.entries(c.heat??{}).filter(x=>x[1]&&Array.isArray(x[1].who)&&(bot?.now()??Date.now())-x[1].at<=HEAT_MS).map(([mint,h])=>({mint,callers:h.who.length,sol:h.sol,at:h.at})).sort((a,b)=>b.callers-a.callers||b.at-a.at).slice(0,12),
    open:l('open').map(b=>({mint:b.mint,who:b.who,at:b.at,pct:pc(b.r)})),done:l('done').slice(0,8).map(b=>({mint:b.mint,who:b.who,out:b.out,pct:pc(b.r),sol:b.r*rule.stake,tardy:!!b.tardy})),feed:l('feed').slice(0,12)};
}
