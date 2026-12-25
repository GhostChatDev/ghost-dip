import fs from 'node:fs';
import {homedir,tmpdir} from 'node:os';
import {join} from 'node:path';
import {createInterface} from 'node:readline';
import {heldOf,heldMints} from './held.mjs';
import {RULES,PAPER,restGate,awake,refusedKey,book,positive,gate,clearAi,aiRetry,keyProof,liveGate,scan,step,day,strictAi,aiCost} from './strategy.mjs';
import {createFeed,mergeRows,entryOpts,WATCH} from './feed.mjs';
import {createRadar,radarLine} from './radar.mjs';
import {startFeed,refreshSolUsd,refreshPaid,confirmTrades,repairGaps,creatorTokens,solanaRpc} from './net.mjs';
import {paperScanMs,nextScanMs} from './scanMs.mjs';
import {armed,funds,send,settle} from './wallet.mjs';
import {loadTraders,smartApprove,smartStart,smartEdit,smartList,smartRule,MAX_TRADERS} from './zone.mjs';
import {plainStatus,countWhy,whyLine,rulesLine} from './plain.mjs';
import {createRecorder,DEFAULT_CAP} from './record.mjs';
import {nextMode,viewBook,portfolio} from './mode.mjs';
import {createAuth,ownerAddress,ownerProblem} from './auth.mjs';
import {jupiter,setupView,keyCheckDue,aiKeyOf} from './setup.mjs';
import {createGather,gatherLine} from './gather.mjs';
import {ownerSol} from './ownersol.mjs';
import {fresh as usdcFresh,openView} from './usdcdesk.mjs';
import {LIMITS as USDC_LIMITS} from './usdc.mjs';
import {tapFeed,scanBoth,bootMarker,exitFromTrade,sellPass,inBackground,addNew,quotesFor as jupiterQuotes,shadowBook} from './engine.mjs';
import {botBook,freshBot} from './usdcbot.mjs';
import {loadBotKey} from './botkey.mjs';
import {botCycle} from './botrun.mjs';
import {nextBot,botGate,botMin,botView,canStart} from './botmode.mjs';
import {learnView,closedTrades} from './learn.mjs';
import {goalsView} from './goals.mjs';
import {testBooks,exitTests,otherCoins,backupPrices,booksTable} from './testbooks.mjs';
import {booksBot,booksLine} from './books.mjs';
import {addWalletPoint,walletSeries} from './walletlog.mjs';
import {record,portfolioView,paperMoney} from './portfolio.mjs';
import {createWide,wideView,WIDE,TRADERS} from './wide.mjs';
import {createBrain,brainView,BRAIN} from './brain.mjs';
import {createMarket,bigRows,fairOffer} from './market.mjs';
import {createFollow} from './follow.mjs';
import {createTeam,teamView,teamBill} from './team.mjs';
import {aiRoom,aiState,aiToday,aiTotal,aiStartLimit,aiBill} from './roles.mjs';

// GHOST_DATA_DIR: where state, lock and record live (a hosted server points it at its persistent disk).
const env=process.env, dir=env.GHOST_DATA_DIR||join(homedir(),'.ghost-pump');
// Hosted (GHOST_HOSTED=on): the lock lives in the container's own temp folder, not on the persistent disk, so a lock left by a
// crash is gone when the host restarts the container. One worker per disk is kept by the host (render.yaml: one instance, a disk
// attaches to one instance only). Local runs keep the lock next to state.json, as before.
const file=join(dir,'state.json'), lock=env.GHOST_LOCK_FILE?env.GHOST_LOCK_FILE:env.GHOST_HOSTED==='on'?join(tmpdir(),'ghost-dip-worker.lock'):join(dir,'worker.lock');
// Hosted (GHOST_HOSTED=on): the public website, where the AI gates each entry strictly (a failed or off AI means no buy).
const hosted=env.GHOST_HOSTED==='on';
// The AI is on when the server says so (GHOST_AI=on): its decisions gate each entry, and its reason shows on the desk.
let aiLimit=0.5;
process.umask(0o077);
fs.mkdirSync(dir,{recursive:true,mode:0o700});
try {fs.writeFileSync(lock,String(process.pid),{flag:'wx'});}
catch {console.error('Cannot lock worker. Check permissions and existing process before recovery.');process.exit(1);}
process.on('exit',()=>fs.rmSync(lock,{force:true}));
const initial=Number(env.PAPER_USD??(hosted?100:55)); // the hosted desk's paper account is $100
const state=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):
  {paper:book(initial),live:book(0),ai:{spent:0,pending:null,log:[]}};
if(!positive(state.paper.cash)||!state.live||!state.ai)throw Error('Invalid state or PAPER_USD');
// The daily AI limit (AI_DAILY_USD on the server, $0.50 when it is not set) belongs to the book; the spend resets each day.
aiStartLimit(state.ai,env);aiToday(state.ai);aiLimit=state.ai.limit;
// state.rules is the rules-only shadow book: the same scans, prices and quotes as the paper book, but no AI gate, so the desk can
// compare the two. An older saved state gets one at this start; `since` is when it began, and the desk counts the AI book only
// from then, so both books cover the same time. Nothing is made up for the days before.
if(!state.rules)state.rules=shadowBook(state.paper);
// state.tests = the test books (testbooks.mjs): the paper book's buys with other exits. They never count for the live gate.
const tests=testBooks(state,aiTotal(state.ai));
// The bigger coins of the two test accounts (market.mjs), and what the followed wallets buy (follow.mjs). Practice only.
const follow=createFollow({list:()=>state.smart?.list??[],rpc:solanaRpc});
const market=createMarket({ask:async u=>{const r=await jup.fetch(u,{redirect:'error',signal:AbortSignal.timeout(8000)},true);if(!r.ok)throw Error('no answer');return r.json();},dex:bigRows,offer:q=>jupiterQuotes(feed,(u,o)=>jup.fetch(u,o,'offer'))(q,5),
  room:()=>Date.now()-jup.offerAt()>=5000&&jup.recent(true)<(jup.state()==='ok'?6:4),held:()=>[...heldMints(wide.book),...heldMints(brain.book)],followed:follow.count,wanted:follow.coins,
  onPrice:async mint=>{if(!running||live||botOn)return;for(const w of [wide,brain])try{if(await exitFromTrade(w.book,market,mint,()=>running,w.rules,true))save();}catch{/* the next price tries again */}}});
const marketTimer=setInterval(()=>{if(running&&!live&&!botOn)void market.round().catch(()=>{}),void follow.round();},1000);
const wide=createWide({state,market,save:()=>save(),quotes:async(q,usd)=>fairOffer(q,await jupiterQuotes(feed,(u,o)=>jup.fetch(u,o,true))(q,usd)),
  calm:()=>Date.now()-jup.offerAt()>=5000&&jup.recent(true)<(jup.state()==='ok'?6:3)}); // the second paper account with the new rules
// The third one, where the AI decides (brain.mjs). It asks for prices the same way.
const brain=createBrain({state,market,on:()=>running&&!live&&!botOn,save:()=>save(),quotes:wide.quotes,calm:wide.calm});
if(hosted&&paperMoney(state,initial))console.log('[PAPER USD] The paper account now starts with $'+initial+'.');
// state.usdc = the owner's USDC buys on the desk: USDC spent today, the one open order, and the on-chain receipts.
state.usdc=usdcFresh(state.usdc??{});
// state.bot = the USDC bot's own book (real money, its own server wallet). It is never mixed with the paper book.
// The bot wallet's key comes from BOT_WALLET_SECRET only; it is never saved, logged or sent to the page.
state.bot=freshBot(state.bot??botBook());
const botKey=loadBotKey(env.BOT_WALLET_SECRET);
const jup=jupiter({raw:env.JUPITER_API_KEY}); // the Jupiter key, cleaned like the wallet address (setup.mjs). The real-money parts get jup.key
const quotesFor=feed=>jupiterQuotes(feed,jup.fetch); // the paper bot's price offers
const ownerWallet=ownerAddress(env.OWNER_WALLET); // the one place that reads the setting: sign-in, the USDC card and the bot use this
// The owner stays signed in for 30 days after the last visit, also after a restart. signin.json holds no usable login (see auth.mjs).
const signFile=join(dir,'signin.json');
const auth=createAuth({owner:ownerWallet,password:env.DESK_PASSWORD,sessionMs:30*864e5,renew:true,keep:{load:()=>JSON.parse(fs.readFileSync(signFile,'utf8')),
  save:o=>{fs.writeFileSync(signFile+'.new',JSON.stringify(o),{mode:0o600,flush:true});fs.renameSync(signFile+'.new',signFile);},drop:()=>fs.rmSync(signFile,{force:true})}});
const botArmed=env.TRADING_MODE==='live'&&!!botKey&&!!jup.key&&!!ownerWallet;
let botOn=false,botFundsLast=null;
// Set once the worker's prices exist (below): every save then records the value history.
let observe=()=>false;
function save(){
  observe();
  try {
    fs.writeFileSync(file+'.new',JSON.stringify(state),{flush:true});
    fs.renameSync(file+'.new',file);
  } catch {console.error('Cannot save. Stop and reconcile before restarting.');process.exit(1);}
}
save();
const dashboard=process.argv.includes('--desk');

// Followed wallets from ~/.ghost-pump/traders.json (name + public address). Missing or invalid entries are skipped,
// never guessed. It is read at start: edit the file and restart to change the list.
const traderFile=join(dir,'traders.json');
const traders=loadTraders(fs.existsSync(traderFile)?fs.readFileSync(traderFile,'utf8'):null);
if(traders.error)console.log('[PAPER USD] No followed wallets: '+traders.error+'.');
else console.log('[PAPER USD] Following '+traders.list.length+' wallet(s)'+(traders.skipped?', '+traders.skipped+' entry skipped (invalid or over 20)':'')+'.');
state.smart=smartStart(state.smart,traders.list);
// Recorder (upgrade 1): every event the feed accepts and every scan is saved in ~/.ghost-pump/record/ for replay.mjs.
// GHOST_RECORD=off turns it off. The cap is GHOST_RECORD_CAP_BYTES (default 500 MB). A write error never stops the bot.
const capEnv=Number(env.GHOST_RECORD_CAP_BYTES);
const recorder=env.GHOST_RECORD==='off'?null:createRecorder({dir:join(dir,'record'),capBytes:Number.isFinite(capEnv)&&capEnv>0?capEnv:DEFAULT_CAP});
bootMarker(recorder); // a crash records no Stop: every start says "stopped" until the first scan
// Practice data for learning (gather.mjs): one line for each coin that came near the buy rules, in its own folder with its own limit, so it
// stays when the recording above drops its oldest days.
const lessons=recorder?createRecorder({dir:join(dir,'lessons'),capBytes:1e8}):null;
void recorder?.tidy();void lessons?.tidy();const maintainTimer=recorder?setInterval(()=>{void recorder.tidy();void lessons.tidy();},3600000):null;
const terminal=dashboard?null:createInterface({input:process.stdin,output:process.stdout});
let server, sample=[], at=null, message='Ready — paper only';
let live=false, paid=false, running=false, busy=false, confirming=false, closing=false;
let balance=null,lastDecision=null,lastSaid=null,timer=null,lastSafety=null;
const say=value=>{
  lastSaid=null; // the box shows this now: the next scan says its answer again, also when it did not change
  if(typeof value==='string')message=value;
  console.log(botOn?'[BOT USDC]':live?'[REAL SOL]':'[PAPER USD]',value);
};
function status(){
  const b=live?state.live:state.paper;
  const g=liveGate(state.paper,aiTotal(state.ai));
  say({running,balance:live?balance??'not refreshed':b.cash,position:heldMints(b).join(', ')||'none',
    pending:b.pending?.signature??(b.pending?'check wallet':'none'),daily:b.day===day()?b.daily:0,
    halted:!!b.halted,ai:paid&&!state.ai.off?'paid review':'rules only',aiUSD:state.ai.spent,aiLimit:state.ai.limit,aiWhy:aiState(state.ai,aiKey()).why,unknownCharge:!!state.ai.pending,
    paperCloses:g.closes,paperNetAfterFeesAndAI:Number(g.net.toFixed(4)),liveUnlocked:g.ok,
    stuck:b.stuck?.mint??'none',priceAge:'unknown (DEX Screener)'});
  if(!live&&(state.live.pos||state.live.pending))console.warn('[REAL SOL] Unmanaged position or order. Check wallet now.');
}
// Stop forgets the last printed answer, so the first scan after Start updates the status line again.
let runSince=null; // since when it runs
if(typeof state.why?.n!=='object'||!state.why.n)state.why={};
const whyNot=state.why; // what stopped the buys today, kept over a restart
const recordRun=on=>{runSince=on?Date.now():null;return recorder?.record('run',{running:on});}; // replay must know when the bot was stopped
function stop(){const was=running;running=false;confirming=false;lastDecision=null;lastSaid=null;if(was)recordRun(false);}
// Live trade feed (paper only, free sources). GHOST_FEED=off keeps the old DEX Screener-only loop.
let feed=null,feedLink=null,solTimer=null,repairTimer=null,paidTimer=null,gather=null,gatherTimer=null,jupTimer=null,radar=null,radarTimer=null;
async function onTrade(mint){
  const b=state.paper;
  if(live||botOn||!running)return; // the bot's exits run in its own loop (botTick), never on the paper book
  if(heldMints(state.rules).includes(mint)){try{if(await exitFromTrade(state.rules,feed,mint,()=>running,PAPER,true))save();}catch{}}
  if(await exitTests(tests,feed,mint,()=>running))save();
  if(!heldMints(b).includes(mint))return;
  try{const why=await exitFromTrade(b,feed,mint,()=>running,PAPER,true);if(why){
    yes.delete(mint); // bought and sold: the AI's yes is used up
    if(why==='creator sold')lastSafety={mint,ok:false,why,at:Date.now()};
    save();say('Sell on trade: '+why);
  }}catch{say('Exit check failed on a trade; the scan loop will retry.');}
}
function ensureFeed(){
  if(feed||live||env.GHOST_FEED==='off')return;
  feed=createFeed();feed.capSubs(()=>botOn?12:WATCH); // real money keeps the 12 watches it was built with
  if(recorder){
    gather=createGather({feed,save:x=>lessons.record('lesson',x)===true,count:state.gather??={},on:()=>!live&&!botOn,watched:()=>feedLink?.watching()});
    tapFeed(feed,(type,data)=>{recorder.record(type,data);if(type==='trade')gather.trade(data);});
    gatherTimer=setInterval(()=>gather.sweep(),5000);
  }
  // Print every change of a feed link once, so the Terminal says WHY the feed is down (the old log only said "Feed down").
  const setLink=feed.setLink;
  feed.setLink=(name,up,why)=>{const was=feed.status()[name].up;setLink(name,up,why);if(name==='rpc'&&!up)gather?.lost();if(was!==up)console.log('[PAPER USD] Feed link '+name+': '+(up?'up':'DOWN ('+why+')'));};
  feedLink=startFeed(feed,{extra:()=>live||botOn?[]:gather?.wanted()??[],apart:()=>live||botOn?[]:radar?.spare()??[],timed:()=>!live&&!botOn,onTrade,held:()=>(botOn?state.bot.pos?.mint:state.paper.pos?.mint)??null,also:others});
  // The coin finder (radar.mjs): paper only, and it lets the price offers for a buy go first.
  radar=createRadar({feed,api:jup.fetch,chain:creatorTokens,count:state.radar??={},on:()=>running&&!live&&!botOn,quiet:()=>Date.now()-jup.offerAt()<5000||jup.recent()>=(jup.state()==='ok'?5:2)});
  radarTimer=setInterval(()=>void radar.round().then(ok=>{if(ok)feedLink.sync();}).catch(()=>{}),1000);
  let n=0;void refreshSolUsd(feed);solTimer=setInterval(()=>{if(++n%12===0||(!botOn&&!feed.status().solUsd))void refreshSolUsd(feed);},5000); // every minute, and every 5 s until there is one
  let repairing=false;const last=new Map();
  repairTimer=setInterval(()=>{if(repairing||!running||live||botOn)return;repairing=true;void repairGaps(feed,{last}).then(m=>m&&feed.quote(m)?.priceAt>Date.now()-12000&&onTrade(m)).catch(()=>{}).finally(()=>{repairing=false;});},1000);
  // DEX paid status: one coin every 3 s (20 a minute, under DEX Screener's 60 a minute). Read-only: it never affects a buy.
  paidTimer=setInterval(()=>void refreshPaid(feed,feed.coins().map(c=>c.mint)),3000);
}
const smartState={blocked:null};
// The other paper books (rules only, test books) may hold other coins than the paper book. Their coins are watched too, and get a backup
// price every 5 s on a timer of their own, so a slow AI answer never makes it old. The paper book never sees these rows. Paper mode only.
const others=()=>live||botOn?[]:otherCoins(state);
let heldRows=[];
const newCoins=inBackground(()=>scan());
const backupTimer=setInterval(()=>{if(running)void backupPrices(others(),feed,heldRows).then(rows=>{heldRows=rows;});},5000);
// A scan may wait a minute for the AI. Meanwhile every held coin is looked at here every 5 s, sales only (sellPass in engine.mjs).
const waiting=()=>busy&&running&&!live&&!botOn;
const sellTimer=setInterval(()=>{if(waiting())void backupPrices([...heldMints(state.paper),...others()],feed,[]).then(async dex=>{
  if(!waiting())return;
  const n=fills(),said=await sellPass({rec:recorder,b:state.paper,shadow:state.rules,tests:[...tests,wide,brain],feed,dex,feedUp:!!feed?.status().up,running:()=>running,rules:PAPER,paperSafety:true});
  if(fills()!==n)save();
  if(said)say(said);
}).catch(()=>{});},5000);
const fills=()=>[state.paper,state.rules,wide.book,brain.book,...tests.map(t=>t.book)].reduce((n,b)=>n+(b?.log.length??0),0);
// Value history for GET /portfolio: a point a minute while running and at every open and close (portfolio.mjs).
// Rows from the last scan are used when the feed has no price for the held coin.
const lastPrice=pos=>pos?(feed?.quote(pos.mint)??sample.find(r=>r.mint===pos.mint))?.price??null:null;
observe=()=>record(state,{running,price:lastPrice(state.paper.pos),prices:Object.fromEntries((state.paper.more??[]).map(p=>[p.mint,lastPrice(p)])),botOn,botUsdc:botFundsLast?.usdc??null,botPrice:lastPrice(state.bot.pos)});
const historyTimer=setInterval(()=>{if(observe())save();},5000);
// The owner's own OpenRouter key, set from the desk after wallet sign-in. Kept in memory only, never saved or shown.
let userKey=null,proof=null; // proof = what OpenRouter said last about a key
const serverAi=aiKeyOf(env.OPENROUTER_API_KEY),aiKey=()=>userKey||serverAi.key,aiFrom=()=>userKey?serverAi.key?'both':'desk':serverAi.key?'server':null;
// Why the AI cannot be asked now, in words. A call that is on its way is no problem: then nothing is said.
const teamOn=env.AI_PAPER==='team'&&strictAi(env,false);let team=null; // the AI team (team.mjs): paper only, beside the trades
const asking=()=>(busy||!!team?.busy())&&!!state.ai.pending&&!state.ai.off,whyNoAi=()=>asking()?'':!aiKey()&&serverAi.broken?'The key saved in Render cannot be a key: it has a space or a strange letter inside. Copy it again':aiState(state.ai,aiKey()).why;
// One loop of the USDC bot: prices like the paper loop, then botCycle (settle, funds, rules, limits, send once, save).
async function botTick(){
  busy=true;const b=state.bot;
  try{
    ensureFeed();
    let rows=[];
    try{rows=await scan(b.pos?[b.pos.mint]:[],fetch,!!b.pos);}catch(e){if(!feed)throw e;}
    if(feed){feed.addDex(rows);rows=mergeRows(feed.quotes(),rows);feedLink.sync();}
    sample=rows;at=Date.now();
    const refresh=async mint=>(feed?feed.quote(mint):null)??(await scan([mint],fetch,!!b.pos))[0];
    const r=await botCycle({b,key:botKey,jupKey:jup.key,rows,approve:async()=>true,refresh,
      running:()=>running&&botOn&&!closing,save,feedUp:!!feed?.status().up});
    if(r.funds!==undefined&&r.funds!==null){botFundsLast=r.funds;addWalletPoint(b,r.funds);}
    if(r.stop)stop();
    save();lastDecision={text:r.text,at:Date.now()};
    if(r.text!==lastSaid){say(r.text);lastSaid=r.text;}
  }catch{
    if(b.pending){stop();say('Stopped: check the waiting bot order before going on.');}
    else say('Data unavailable. No new order. Retry next cycle.');
  }finally{busy=false;}
}
let askedKey=null,newKey=false; // the AI key the last scan used; a key added while a scan was running
const yes=new Map(); // paper: coin -> until when the AI's yes holds
const resting=new Map(); // coin -> until when the AI is not asked about it again
async function tick(){
  if(!running||busy)return;
  if(botOn)return botTick();
  busy=true;
  const b=live?state.live:state.paper;
  const enabled=()=>running&&live&&!closing;
  if(strictAi(env,paid)&&!team?.busy()){ // never while Grok is still answering: its call would be booked twice
    const refused=refusedKey(state.ai,userKey,askedKey,serverAi.key);
    if(refused)userKey=null;
    if(aiRetry(state.ai,{boot:refused||newKey}))save();
    newKey=false;
  }

  let canBuy=true,asked=null;const aiRows=state.ai.log.length;
  try {
    if(live){
      if(b.pending){
        const filled=await settle(b,env);save();balance=null;
        say(filled?'Finalized fill recorded':b.pending?'Waiting for finality — no resubmission':'Order proven not landed. Position kept; exit may retry.');
        if(b.pending)return;
      }
      const f=await funds(b,env); // a failed balance read blocks buys only, never a sell
      balance=f.balance;canBuy=f.canBuy;
      if(!running)return;
    }
    if(!live)ensureFeed();
    let rows=[],dexOk=true;
    try{rows=await scan(heldMints(b),fetch,!!b.pos);}catch(e){if(live||!feed)throw e;dexOk=false;} // DEX Screener is the backup for prices
    // While the paper book holds coins and has a free place, new coins are looked for as well, without waiting for that answer.
    if(!live&&b.pos&&heldOf(b).length<PAPER.hold)rows=addNew(rows,newCoins());
    const dexOnly=rows; // what DEX Screener said, before the feed quotes are merged in
    if(feed&&!live){
      // DEX Screener coins priced $6k-15k join the feed with priority, so they get watch slots and fresh prices.
      feed.addDex(rows);
      rows=mergeRows(feed.quotes(),rows);feedLink.sync();
    }
    if(dashboard){sample=rows;at=Date.now();}
    // Smart wallets: when wallets are followed, a coin is bought only if at least one of them bought it in the last 5 minutes.
    // `smart` = how many followed wallets bought it. The call count (buys in 5 minutes) is sent to the analyst with it.
    const follow=smartList(state.smart),rule=smartRule(follow,feed&&!live?feed.coins():[]);
    for(const r of rows)r.smart=live?0:rule.count(r.mint); // real mode: 0, as before
    // With the AI on, a failed or off AI means NO buy (strict). It was never switched on: the old rules-only path.
    // Strict (hosted, AI on): the entry needs an AI that can answer now. No key, unknown charge or the daily limit reached
    // means NO buy, and the card says why (aiWhy).
    if(!(teamOn&&!live))askedKey=aiKey(); // the team says itself which key it asked with
    const aiGate=gate(state.ai,askedKey,save,()=>paid&&aiState(state.ai,aiKey()).ok,fetch,strictAi(env,paid),{on:()=>live||running,paper:live?null:{dayLoss:b.day===day()?Math.max(0,-(b.daily??0)):0}});
    // With the AI team a paper buy waits for nobody. The scan is still recorded with a yes, so a replay makes the same buy.
    const beside=teamOn&&!live,waved=[];
    asked=beside?{approve:async q=>{waved.push({mint:q.mint,cost:0});return true;},done(){}}:restGate(aiGate,state.ai,resting,live?null:yes);
    for(const [mint,until] of resting)if(until<Date.now())resting.delete(mint);
    const smart=smartApprove(asked.approve,!live,follow.length>0,smartState),approve=live?smart:q=>smart(rule.mark(q));
    const refresh=async mint=>(feed&&!live?feed.quote(mint):null)??(await scan([mint],fetch,!!b.pos))[0];
    const order=(q,side,why)=>send(b,q,side,why,env,enabled,save);
    // Paper uses the shared engine (the same code replay.mjs runs); live keeps its own step() call, unchanged.
    let result;
    if(live)result=await step(b,awake(rows,resting,b.pos?.mint),approve,refresh,()=>running,order,canBuy,entryOpts(true,feed?.status()));
    else{
      // scanPaper (engine.mjs) is what replay runs too. It records the scan with the time its inputs were taken, with the
      // held coin's DEX row kept and the coins a review blocked. Stop and Start are recorded as run events.
      // scanBoth (engine.mjs) runs the paper book first, then the rules-only shadow book on the same rows and quotes.
      const onSafety=verdict=>{lastSafety={...verdict,at:Date.now()};if(verdict.why==='creator unknown')radar?.urge(verdict.mint);};
      // The last look before a buy: Jupiter says if the creator still holds the coin; when it cannot say, every trade is checked on the chain.
      const confirm=async mint=>{const k=await radar?.look(mint);return k===true||k!==false&&await confirmTrades(feed,mint);};
      result=await scanBoth({rec:recorder,b,rules:PAPER,feed,dex:dexOnly,feedUp:!!feed?.status().up,approve,running:()=>running,canBuy,
        paperSafety:true,onSafety,
        resting:mint=>rule.rest(mint)??(resting.has(mint)?'the AI was asked about this coin a moment ago':null),dexOk,confirm,quotesFor:quotesFor(feed),kept:mint=>yes.get(mint)>Date.now(),aiLog:beside?waved:state.ai.log,wide:[wide,brain],tests,heldRows,shadow:state.rules});
    }
    // Say why a coin was refused: no followed smart wallet bought it (or the feed has no buyer data for it yet).
    if(result==='Review blocked entry'&&smartState.blocked)result='No followed smart wallet on '+smartState.blocked.slice(0,6)+'… (or no buyer data yet): no buy';
    if(!live&&result==='Review blocked entry'&&state.ai.log.length>aiRows&&state.ai.log.at(-1).cut)result='The AI gave no full answer: no buy';
    if(!live&&feed?.status().up&&!feed.status().solUsd&&/^Watching/.test(result))result='No SOL price yet: no buys. It asks again every 5 seconds';
    if(!live&&/^Watching|creator unknown/.test(result)&&feed?.noNewCoins())result='No new coins are coming in from PumpPortal, so nothing can be bought. It connects again by itself';
    if(!live)countWhy(whyNot,result,day(),beside?'':whyNoAi());
    save();lastDecision={text:result,at:Date.now()};
    // An unchanged answer is logged only when it changes (15:42 P0 'Limit reached' and so on).
    if(result!==lastSaid){say(b.pending?'Submitted, awaiting confirmation':result);lastSaid=result;}
    // On the hosted desk the status box says it, beside what the scan answered (whyNoAi).
    const told=strictAi(env,paid);
    if(!told&&state.ai.off&&paid)say('AI is off after a timeout or unknown charge. Rules-only continues. Type "ai clear" to review it.');
    if(!told&&paid&&aiRoom(state.ai)<0.01)say('Daily AI limit reached: no further entries today. Exits still run.');
  } catch {
    if(b.pending){stop();say('Stopped: check pending order before proceeding.');}
    else say('Data unavailable. No new order. Check open positions; retry next cycle.');
  } finally {asked?.done([...heldMints(b),b.pending?.mint]);if(paid)proof=keyProof(proof,askedKey,state.ai,state.ai.log.length>aiRows,strictAi(env,paid));busy=false;if(!running&&!(state.live.pos||state.live.pending))live=false;} // real stays on while real money is open
}
// The AI team looks once a second. What it reads: the open paper trades, their sales, and the live numbers of those coins.
const aboutCoin=mint=>{
  const q=feed?.quote(mint)??sample.find(r=>r.mint===mint);if(!q)return null;
  const t=Date.now(),s=feed?.safetyOf(mint),b=feed?.births().get(mint),tape=(feed?.trades(mint)??[]).filter(x=>t-x.time<=30000),buys=tape.filter(x=>x.side==='buy').length,r=x=>Number.isFinite(x)?Number(x.toFixed(2)):null;
  const base={capUsd:Math.round(q.cap),ageSeconds:b?Math.round((t-b.at)/1000):null,differentBuyers30s:s?.buyers30??null,biggestBuyerShare:r(s?.topShare)};
  return {price:t-(q.priceAt??q.at)<=12000?q.price:null,name:q.name??b?.name??'',start:{...base,buys5min:q.buys,sells5min:q.sells,changePct5min:r(q.change),volumeUsd5min:Math.round(q.volume)},now:{...base,buys30s:buys,sells30s:tape.length-buys}};
};
if(teamOn)team=createTeam({st:state.team??={},ai:state.ai,key:aiKey,save,on:()=>running&&!live&&!botOn,facts:(mint,who)=>who?market.about(mint):aboutCoin(mint),
  pick:brain,held:()=>[[state.paper,PAPER],[wide.book,WIDE,'wide'],[brain.book,BRAIN,'ai']].flatMap(([b,r,who])=>heldOf(b).map(p=>({mint:p.mint,time:p.time,price:p.price,tp:r.takeProfitPct,sl:r.stopLossPct,...(who?{who}:{})}))),
  sold:row=>{const log=(row.who==='ai'?brain.book:row.who==='wide'?wide.book:state.paper).log,d=closedTrades(log).find(t=>t.mint===row.mint&&t.in===row.at);if(!d)return null;const s=log.find(f=>f.side==='sell'&&f.mint===row.mint&&f.time===d.out);return {at:d.out,net:d.net,pct:d.pct,why:d.why,move:s&&row.price>0?Number(((s.price/row.price-1)*100).toFixed(2)):null};},
  answered:(ok,k)=>{const s=state.ai.wait?.status;askedKey=k;proof=ok?{key:k,ok:true}:[401,402,403].includes(s)?{key:k,no:s}:proof;}});
const teamTimer=setInterval(()=>{try{team?.turn();}catch{/* the trades never depend on it */}void brain.act().catch(()=>{});},1000);
// Paper scans every SCAN_MS (default 5 s, was 15 s). Live mode keeps the old 15 s and is never made faster here.
const paperMs=paperScanMs(env.SCAN_MS);
function schedule(){
  clearTimeout(timer);
  timer=setTimeout(async()=>{try{await tick();}finally{if(!closing)schedule();}},nextScanMs(live,paperMs));
}
schedule();
function shutdown(){stop();closing=true;clearInterval(teamTimer);clearInterval(marketTimer);clearInterval(gatherTimer);clearInterval(jupTimer);clearInterval(radarTimer);gather?.stop();clearTimeout(timer);clearInterval(solTimer);clearInterval(repairTimer);clearInterval(paidTimer);clearInterval(maintainTimer);clearInterval(historyTimer);clearInterval(backupTimer);clearInterval(sellTimer);feedLink?.stop();terminal?.close();server?.close();
  setTimeout(()=>server?.closeAllConnections(),3000).unref();} // an open connection that never asks anything must not keep the worker alive; an answer on its way gets 3 s
process.on('SIGTERM',shutdown);process.on('SIGINT',shutdown);
if(dashboard){
  // A real position or order in the saved state. On your own machine the desk still refuses: reconcile in the terminal first.
  // On the hosted site the desk must come back after a restart, in real mode, so the owner can manage (or exit) the position.
  const realOpen=()=>!!(state.live.pos||state.live.pending); // asked each time: it changes with every buy and sell
  if(realOpen()&&env.GHOST_HOSTED!=='on')throw Error('Reconcile real wallet before running the paper desk');
  if(realOpen()){
    if(!armed(env))throw Error('A real position or order is saved, but the server is not armed: add TRADING_MODE=live and the wallet keys, then start again');
    live=true;
    console.log('[REAL SOL] A real position or order was open when the server stopped. Real mode is on, not running: press Start to manage it.');
  }
  // A real bot position or order was saved: the bot stays on so the owner can manage the exit. It needs the server to be armed.
  if(state.bot.pos||state.bot.pending){
    // A Jupiter key with a slip in it (jup.key is empty then) must not keep the page down: the owner has to see the coin and what is wrong.
    if(!(botArmed||env.TRADING_MODE==='live'&&botKey&&ownerWallet&&jup.state()==='broken'))throw Error('A bot position or order is saved, but the server is not armed: set TRADING_MODE=live, BOT_WALLET_SECRET, JUPITER_API_KEY and OWNER_WALLET, then start again');
    botOn=true;console.log('[BOT USDC] A real bot position or order was open when the server stopped. Bot mode is on, not running: press Start to manage it.');
  }
  if(live||botOn)say('A real coin or order is still held from before the restart, and nothing watches it now. Press Start so that it can be sold by its rules.');
  const {desk,report}=await import('./desk.mjs');
  // GHOST_HOSTED=on: public address, private desk (GHOST_ADMIN_KEY or the owner wallet sees the numbers and starts/stops). Paper only: live is never armed here.
  // (`hosted` is declared at the top of the file.)
  // GHOST_AI=on on a hosted server is the same consent as typing `ai on`, with the same key, unknown-charge and cap checks.
  if(env.GHOST_AI==='on'){
    // Hosted: always on. The gate itself refuses without a key or room (and says why), and lets the AI work again the next day.
    // A call that was cut off by the restart, or failed before it, is booked at its worst case.
    if(hosted){aiRetry(state.ai,{boot:true});paid=true;save();console.log('[PAPER USD] AI review on (paid, daily limit $'+state.ai.limit+')'+(aiState(state.ai,aiKey()).why?': '+aiState(state.ai,aiKey()).why:'')+'.');}
    else if(!serverAi.key||state.ai.pending||aiRoom(state.ai)<0.01)console.log('[PAPER USD] GHOST_AI=on ignored: missing key, unknown charge or daily limit reached. Rules only.');
    else {state.ai.off=false;save();paid=true;console.log('[PAPER USD] AI review on (paid, daily limit $'+state.ai.limit+').');}
  }
  const besideNow=()=>teamOn&&!live&&!botOn;
  const paperGate=()=>liveGate(state.paper,aiTotal(state.ai));
  // For the page: the AI rests 10 minutes after a refused key and then tries again, but the key is still the refused one until an answer comes.
  const said=()=>proof&&proof.key===aiKey()?proof:null,aiNo=()=>whyNoAi()?state.ai.wait?.status:said()?.no;
  const aiSays=()=>whyNoAi()||(!said()?.no?'':(said().no===402?'OpenRouter had no credit left at the last question: add credit there':'OpenRouter refused the AI key at the last question: check the key')+'. It asks again with the next coin that fits');
  const local=await desk(Number(env.PORT??3000),()=>({
    ...report({...viewBook(live,state),mode:live?'live':'paper',liveGate:liveGate(state.paper,aiTotal(state.ai)),paperLog:state.paper.log,paperPos:heldOf(state.paper),rules:live||botOn?RULES:PAPER},sample,feed?.status()??null,lastDecision,feed?feed.coins():[],smartList(state.smart),recorder?.info()??null,state.ai.log??[],state.rules??null,paid&&!state.ai.off,{spent:aiToday(state.ai),limit:state.ai.limit,why:paid&&!besideNow()?whyNoAi():'',on:paid&&hosted&&!!aiKey()}),at,message,running,busy,ai:aiCost(state.ai),aiLimit:state.ai.limit,aiWhy:!besideNow()&&(paid||env.GHOST_AI==='on')?whyNoAi():'',aiOn:paid&&hosted&&!!aiKey(),balanceSol:live?balance:null,portfolio:portfolio(state.live),
    bot:botView(freshBot(state.bot),{on:botOn,armed:botArmed,address:botKey?.address,funds:botFundsLast,gate:botGate(liveGate(state.paper,aiTotal(state.ai)),env)}),
    botWallet:walletSeries(state.bot),botBooks:booksLine(booksBot(state.bot)),testBooks:booksTable(state,aiTotal(state.ai)),learn:learnView(state),wide:live||botOn?null:wideView(state),brain:live||botOn||!teamOn?null:brainView(state),market:live||botOn?null:{...market.view(WIDE,TRADERS),wallets:state.smart?.list?.length??0},
    goals:goalsView({running,aiFrom:aiFrom(),aiWhy:whyNoAi(),aiStatus:state.ai.wait?.status,aiUsed:paid&&!besideNow(),asked:(state.ai.log??[]).length,closes:paperGate().closes,net:paperGate().net,times:closedTrades(state.paper.log).map(t=>t.out),open:botGate(paperGate(),env).ok,lowered:botMin(env),real:botOn?'usdc':live?'sol':null,armed:botArmed}),
    team:besideNow()?teamView(state.team??{},{ai:state.ai,why:aiSays()}):null,
    practice:gatherLine(recorder?state.gather??{}:null),paperSafetyActive:!live&&!botOn,safety:live||botOn?null:lastSafety,
    plain:plainStatus({running,message,aiWhy:!botOn&&!besideNow()&&env.GHOST_AI==='on'?aiSays():'',asking:!botOn&&!besideNow()&&asking(),rules:live||botOn?null:PAPER,held:live||botOn?0:heldOf(state.paper).length}),whyNot:whyLine(whyNot,day())+(live||botOn||!running?'':' · '+rulesLine(sample,PAPER)+' · '+radarLine(state.radar,state.ai.log??[],day())+(besideNow()?(teamBill(state.team??{},state.ai)?' · '+teamBill(state.team,state.ai):''):aiBill(state.ai,day())?' · '+aiBill(state.ai,day()):'')+(radar?.text()?' · '+radar.text():'')),
    show:state.show===true,liveWallet:live?env.WALLET_ADDRESS:null,
    setup:setupView({running,ownerSet:auth.hasOwner,ownerWhy:ownerProblem(ownerWallet),pw:!auth.needsPassword?'unset':auth.shortPassword?'short':'ok',aiFrom:aiFrom(),aiWorks:!!said()?.ok,aiBroken:serverAi.broken,aiWhy:aiSays(),aiStatus:aiNo(),aiUsed:paid,jup:jup.state(),
      real:botOn?'usdc':live?'sol':null,held:botOn?!!(state.bot.pos||state.bot.pending):realOpen(),noBuy:botOn?!!(state.bot.kill||state.bot.halted):live&&!!(state.live.halted||state.live.day===day()&&state.live.daily<=-0.006),lowered:botMin(env),
      botWallet:botKey?'ok':String(env.BOT_WALLET_SECRET??'').trim()?'broken':'unset',tradingLive:env.TRADING_MODE==='live',gate:botGate(liveGate(state.paper,aiTotal(state.ai)),env)}),
    runFor:runSince?Math.round((Date.now()-runSince)/1000):0,smart:{...state.smart,max:MAX_TRADERS}
  }),(cmd,extra)=>{
    // What strangers may see (watch.mjs). Off until the owner's wallet turns it on.
    if(cmd==='show'){state.show=extra.on===true;save();return {ok:true,say:state.show?'On: anyone who opens this page now sees your trades and your public wallet address.':'Off: only you see the desk.'};}
    if(cmd==='smart'){const r=smartEdit(state.smart,extra);if(r.ok)save();return r;}
    // Stop is remembered: a restart of the server does not start what the owner stopped (GHOST_AUTOSTART below).
    if(cmd==='stop'){stop();state.stopped=true;save();say('Paused. No liquidation.');}
    else if(cmd==='aikey'&&typeof extra?.key==='string'){
      // Hosted: an accepted key is always kept. The gate still refuses while the limit is reached or a call is unanswered.
      const typed=extra.key; // the desk has cleaned it
      if(hosted){userKey=typed===serverAi.key?null:typed;paid=true; // the key that Render holds already is simply the saved one
        if(busy||team?.busy())newKey=true;else aiRetry(state.ai,{boot:true});save();say('Your AI key is on ('+(userKey?'kept in memory only':'saved in Render')+', daily limit $'+state.ai.limit+').'+(aiRoom(state.ai)<0.01?' Today\'s limit is reached: the AI goes on tomorrow.':''));}
      else if(state.ai.pending||aiRoom(state.ai)<0.01)say('AI key not used: unknown charge (type ai clear in the terminal) or daily limit reached.');
      else {userKey=typed;state.ai.off=false;save();paid=true;say('AI review on with your own key (kept in memory only, daily limit $'+state.ai.limit+').');}
    }
    else if(!busy&&team?.busy()&&!running&&!closing&&['bot','mode'].includes(cmd))say('Grok is still answering. Nothing was changed: press again in a minute or two.');
    else if(busy&&!running&&!closing&&['start','bot','mode'].includes(cmd))say('Still finishing the last scan. Nothing was changed: press again in a few seconds.');
    else if(cmd==='start'&&!closing&&!busy&&!running){
      // With the bot on, Start would trade real USDC: only the owner's wallet session may press it (the admin link is not the owner).
      const m=canStart({bot:botOn,owner:extra?.owner===true,walletOnly:hosted&&auth.hasOwner});
      if(!m.ok){say(m.say);}
      else {running=true;state.stopped=false;save();recordRun(true);say(live?'Scanning (REAL SOL)':'Scanning');void tick();}
    }
    // Bot switch, kill switch. desk.mjs lets these through only for the owner's wallet session (extra.owner===true).
    else if(cmd==='bot'&&!closing&&!busy&&!running){
      const open=!!(state.bot.pos||state.bot.pending);
      const m=live?{bot:false,say:'Bot stays off: real SOL mode is on. Switch it to paper first.'}:
        nextBot({bot:botOn,armedOk:botArmed,gate:botGate(liveGate(state.paper,aiTotal(state.ai)),env),owner:extra?.owner===true,ack:extra?.ack===true,open});
      botOn=m.bot;say(m.say);
    }
    else if((cmd==='kill'||cmd==='unkill')&&extra?.owner===true){
      state.bot.kill=cmd==='kill';save();say(cmd==='kill'?'KILL SWITCH ON: the bot places no new buy. It can still sell its open position.':'Kill switch off. The bot may buy again within its limits.');
    }
    else if(cmd==='mode'&&!closing&&!busy&&!running&&!botOn){
      // The button's rules live in mode.mjs (tested). Real needs: armed server, open gate, local desk, risks ticked.
      // `owner` is true only for a request with a real wallet session (desk.mjs sets it); a visitor's request never has it.
      const m=nextMode({live,armedOk:!!armed(env),gate:liveGate(state.paper,aiTotal(state.ai)),hosted,ack:extra?.ack===true,owner:extra?.owner===true,open:realOpen(),
        otherWallet:!!state.live.owner&&state.live.owner!==env.WALLET_ADDRESS});
      live=m.live;say(m.say);
    }
  },{hosted,adminKey:env.GHOST_ADMIN_KEY,auth,show:()=>state.show===true,publicWallet:auth.hasOwner?ownerWallet:null,aiKeyFrom:()=>userKey?'desk':aiFrom(),aiKeySaved:()=>serverAi.broken?'broken':!!serverAi.key,mySol:ownerSol(auth.hasOwner?ownerWallet:''),ownerWhy:ownerProblem(ownerWallet),ownerShort:auth.hasOwner?ownerWallet.slice(0,4)+'…'+ownerWallet.slice(-4):null,
    portfolio:(range,owner)=>portfolioView(state,range,{owner}),
    // USDC buys: the owner types the coin and the amount on the desk, signs the swap in their own wallet, the chain receipt is recorded.
    usdc:{owner:ownerWallet,jupiterKey:jup.key,wc:env.WALLETCONNECT_PROJECT_ID??null,state:()=>state.usdc,save,
      // usdcFresh first: after midnight, and when an unsigned order is too old, the page must not wait for a click to show it.
      view:()=>{usdcFresh(state.usdc);return {owner:!!ownerWallet,jupiter:!!jup.key,limits:USDC_LIMITS,spent:state.usdc.spent,
        open:openView(state.usdc.open),last:state.usdc.last??null,
        log:state.usdc.log.slice(-20).reverse()};}}});
  server=local.server;
  let mins=0;const askJup=()=>{if(keyCheckDue({state:jup.state(),mins,live:env.TRADING_MODE==='live',running}))void jup.check();};
  askJup();jupTimer=setInterval(()=>{mins+=5;askJup();},300000);
  if(hosted){
    if(!auth.hasOwner)console.log('[PAPER USD] No wallet can sign in: '+ownerProblem(ownerWallet));
    console.log('[PAPER USD] Hosted desk on port '+local.server.address().port+'. '+(local.admin?'Owner: open the site with #<GHOST_ADMIN_KEY> at the end to see the desk and to '+(auth.hasOwner?'stop. Only the owner wallet can start.':'start or stop.'):'GHOST_ADMIN_KEY missing or under 24 characters: the private link is off'+(ownerWallet?', only the owner wallet can open the desk.':' and OWNER_WALLET is not set, so nobody can open the desk.')));
    // GHOST_AUTOSTART=on: start scanning by itself after a restart (hosts restart servers), so the paper count keeps going.
    // Paper only: real money waits for the owner's own Start.
    if(env.GHOST_AUTOSTART==='on'&&state.stopped===true&&!live&&!botOn)say('Stopped before the restart.');
    else if(env.GHOST_AUTOSTART==='on'&&!running&&!live&&!botOn){running=true;recordRun(true);say('Scanning (auto start)');void tick();}
  }
  else if(process.stdout.isTTY)console.log('Private paper session — never share:',local.url);
  else {
    fs.writeFileSync(join(dir,'desk.url'),local.url,{mode:0o600});
    console.log('Private paper link in ~/.ghost-pump/desk.url');
  }
}else{
terminal.on('SIGINT',shutdown);
terminal.on('close',()=>{closing=true;stop();clearInterval(timer);});
terminal.on('line',raw=>{
  const cmd=raw.trim();
  if(closing)return;
  if(cmd==='quit')return shutdown();
  if(cmd==='stop'){stop();live=busy&&live;say('Stopped. Submitted orders may still fill. No automatic liquidation.');return;}
  if(cmd==='status')return status();
  if(running||busy)return say('Stop and wait for the current request to finish first.');
  if(confirming){
    confirming=false;
    live=cmd==='[x] I read the risks and accept REAL SOL'&&armed(env)&&!!process.stdin.isTTY;
    return say(live?'Armed. Type start to run.':'Not armed.');
  }
  if(cmd==='paper'){live=false;return status();}
  if(cmd==='ai off'){paid=false;return status();}
  if(cmd==='ai clear'){
    // Safe way out: books a worst-case $0.01 for the unknown charge, keeps AI off. Check your provider bill first.
    if(!clearAi(state.ai))return say('No unknown AI charge to clear.');
    paid=false;save();return say('Unknown AI charge cleared with $0.01 booked. AI stays off. Check the provider bill, then type ai on.');
  }
  if(cmd==='ai on'){
    if(!serverAi.key||state.ai.pending||aiRoom(state.ai)<0.01)return say('Missing key, unknown charge (type ai clear) or daily limit reached.');
    state.ai.off=false;save();paid=true;return status();
  }
  if(cmd==='live'){
    live=false;
    if(!armed(env)||!process.stdin.isTTY||state.live.owner&&state.live.owner!==env.WALLET_ADDRESS)return say('Live locked: check server settings, wallet and interactive terminal.');
    // The whole AI cost, like the desk: today's part alone is 0 after midnight. An old saved total can miss a cost: the higher one counts.
    const g=liveGate(state.paper,Math.max(aiTotal(state.ai),state.ai.spent));
    if(!g.ok)return say('Live locked: '+g.reason+'.');
    console.log(fs.readFileSync(new URL('./RISKS.md',import.meta.url),'utf8'));
    confirming=true;return say('After independent review, type exactly: [x] I read the risks and accept REAL SOL');
  }
  if(cmd==='start'){
    if(live&&!armed(env))return say('Live locked.');
    running=true;if(!live)recordRun(true);say('Started');void tick();return;
  }
  say('Commands: start | status | stop | paper | ai on (paid) | ai off | ai clear | live | quit');
});
status();say('Type start to scan. ai on enables paid OpenRouter calls. Type help for commands.');
}
