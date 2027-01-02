import {watchView,watchGraph} from './watch.mjs';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {day,valid,eligible,RULES,PAPER,lossBlocks} from './strategy.mjs';
import {heldOf,inPairs} from './held.mjs';
import {kM} from './bigrules.mjs';
import {sortZone,followed,traderScan} from './zone.mjs';
import {recLine} from './record.mjs';
import {MODEL} from './roles.mjs';
import {isRange} from './portfolio.mjs';
import {aiKeyOf} from './setup.mjs';
import {robust,robustLine} from './robust.mjs';
import {audit,auditLine} from './audit.mjs';
import {deskPage} from './deskpage.mjs';
import {start as usdcStart,submit as usdcSubmit,confirm as usdcConfirm,dropOrder} from './usdcdesk.mjs';
// The Ghost Dip logo (assets/ghost-dip-fused.jpg), served from this worker only.
const logo=readFileSync(new URL('./assets/ghost-dip-fused.jpg',import.meta.url));
// The two browser libraries the page needs to sign in a wallet and to sign a swap: Solana web3.js and the WalletConnect
// Solana adapter. They are served from this worker only (no outside code is loaded by the page).
// A library that is not in the folder is simply not served (404), and the page says so instead of failing to load.
// The WalletConnect adapter is one big file (1.8 MB), so it is kept in four parts and joined here, in order.
const lib=name=>{try{return readFileSync(new URL('./assets/vendor/'+name,import.meta.url));}catch{return null;}};
const parts=name=>{const p=[1,2,3,4].map(i=>lib(name+'.'+i));return p.every(Boolean)?Buffer.concat(p):null;};
// __proto__:null: only these two names exist, so a web address such as /vendor/__proto__ is "not found" and cannot crash the desk.
const vendor={__proto__:null,'solana-web3.min.js':lib('solana-web3.min.js'),'walletconnect-solana.min.js':parts('walletconnect-solana.min.js')};

export function feedLine(f){
  if(!f)return 'Feed off: DEX Screener only, price age unknown, so no new buys. Exits keep running.';
  if(f.big)return f.idle?'Stopped: no prices are asked, and nothing is bought or sold.':f.up&&f.noSol?'FEED DOWN (no SOL price yet): no new buys.':f.up?'Feed live: '+f.mints+' coins with a price.':'FEED DOWN (DEX Screener does not answer): no new buys. Sales go on with the offers of Jupiter.';
  if(f.blind)return 'FEED BLIND: connected, but no trades (last stored trade '+(f.tradeAge===null?'none yet':Math.round(f.tradeAge/1000)+' s ago')+'): no new buys. Exits keep running on DEX Screener prices.';
  if(!f.up)return 'FEED DOWN ('+(f.portal.up?'':'PumpPortal: '+f.portal.why+'. ')+(f.rpc.up?'':'Solana RPC: '+f.rpc.why+'. ')+'): no new buys. Exits keep running on DEX Screener prices.';
  return 'Feed live: '+f.mints+' coins watched, last stored trade '+(f.tradeAge===null?'none yet':Math.round(f.tradeAge/1000)+' s ago')+'.'
    +(Number.isFinite(f.lag)?' Prices arrive '+(f.lag/1000).toFixed(1)+' s after the trade'+(f.lag>5000?': too late to buy.':'.'):'');
}
const sizeOf=r=>'$'+kM(r.capMin)+'–'+kM(r.capMax);
// Why the first filter fails, in plain words (same numbers as eligible() in strategy.mjs).
function failReason(q,r){
  if(!(q.cap>=r.capMin&&q.cap<=r.capMax))return 'market cap is outside '+sizeOf(r);
  if(!Number.isInteger(q.buys)||q.buys<15)return 'only '+q.buys+' buys in 5 minutes (needs 15)';
  if(!(q.buys>=r.buyRatio*q.sells))return r.buyRatio===2?'sells ('+q.sells+') are more than half the buys ('+q.buys+')':q.buys+' buys and '+q.sells+' sells (needs '+r.buyRatio+' buys for each sell)';
  if(!(q.change>0))return 'price is not rising';
  if(r.maxRise&&q.change>r.maxRise)return 'price already rose '+Math.round(q.change)+'% (max '+r.maxRise+'%)';
  if(!(q.volume>=500))return 'volume is only $'+Math.round(q.volume||0)+' (needs $500)';
  return 'does not pass the filter';
}
// Counts for the desk: how many coins have a fresh (5 s) price, how many have the size the bot buys, and why the best one was not bought.
// `decision` = {text,at}: the bot's own last answer from step() (for example "Quote changed"), shown as it is, never guessed.
// The paper book has its own buy rules (PAPER); a real book keeps RULES. b.rules, when given, says it outright.
const rulesOf=b=>b.rules??(b.mode==='live'?RULES:PAPER);
export function picks(b,rows,feed,now=Date.now(),decision=null){
  const r=rulesOf(b),held=heldOf(b);
  const age=q=>Number.isFinite(q.priceAt)?now-q.priceAt:null;
  const isFresh=q=>age(q)!==null&&age(q)>=-1000&&age(q)<=5000;
  const range=rows.filter(q=>q.cap>=r.capMin&&q.cap<=r.capMax);
  // Best candidate = the coin the bot can weigh furthest: passes the filter with a fresh price, then passes the filter
  // with an old price, then the rest; ties go to the most net buys.
  const rank=q=>eligible(q,r)?(isFresh(q)?3:2):1;
  const best=range.filter(q=>!held.some(p=>p.mint===q.mint)).sort((a,c)=>rank(c)-rank(a)||((c.buys||0)-(c.sells||0))-((a.buys||0)-(a.sells||0)))[0]??null;
  const tag=best?best.mint.slice(0,6)+'…: ':'',lost=lossBlocks(b,now);
  let why;
  if(held.length>=r.hold)why='holding '+(held.length>1?held.length+' coins':'a coin')+': no new buys until '+(held.length>1?'one':'it')+' is sold';
  else if(!feed)why='feed is off: DEX Screener prices have no known age, so no new buys';
  else if(feed.idle)why='the bot is stopped: nothing is bought or sold';
  else if(feed.big&&feed.up&&feed.noSol)why='no SOL price yet: no new buys';
  else if(!feed.up)why='feed is down: no new buys';
  else if(!(b.cash>=(r.minBuy??10)))why='cash is below $'+(r.minBuy??10)+': no new buys';
  else if(b.day===day()&&!(b.daily>-(r.dayLossUsd??2)))why='daily limit reached: no new buys today';
  else if(!best)why='no coin in the '+sizeOf(r)+' range right now';
  else if(!eligible(best,r))why=tag+failReason(best,r);
  else if(best.mint===b.last)why=tag+'it is the last coin sold, so it is skipped';
  else if(lost.has(best.mint))why=tag+'sold at a loss less than 60 minutes ago, so it is skipped ('+Math.ceil((lost.get(best.mint)-now)/60000)+' min left)';
  else if(feed.big&&feed.why?.(best.mint))why=tag+feed.why(best.mint); // the checks of market.mjs
  else if(age(best)===null)why=tag+'price age is unknown (DEX Screener only), so not bought';
  else if(!isFresh(best))why=tag+'price is older than 5 s ('+(age(best)/1000).toFixed(1)+' s), so not bought';
  else why=tag+'passes the entry rules and has a fresh price; the bot buys only when its price is above the last scan and the re-check holds';
  const fresh=rows.filter(isFresh).length;
  return {total:rows.length,fresh,inRange:range.length,mint:best?.mint??null,why,
    // The bot's last loop answer is shown on its own, with its age: it may be about another coin.
    text:fresh+' of '+rows.length+' coins have a fresh price · '+range.length+' in the '+sizeOf(r)+' range · Best candidate: '+why+'. · '+
      (decision?.text?'Last loop (any coin, '+Math.max(0,Math.round((now-decision.at)/1000))+' s ago): '+decision.text:'Last loop: none since start')};
}
// `live` = the feed's own coin list (feed.coins()): shown as it is, nothing here trades on it.
// `traders` = followed wallets from ~/.ghost-pump/traders.json: a name is shown only when that wallet bought the coin.
// `rec` = recorder info {bytes,cap,files,errors} or null: shown on the desk as the record size.
// Closed trades, wins, losses and net after fees of one paper book (the shadow rules-only book on the desk).
function bookStats(b){
  let cost=0,net=0,closed=0,wins=0,losses=0;
  for(const f of inPairs(b.log)){
    if(f.side==='buy'){cost=f.price*f.qty+f.fee;continue;}
    const n=f.qty*f.price-f.fee-cost;net+=n;closed++;if(n>0)wins++;else if(n<0)losses++;
  }
  return {closed,wins,losses,net:Number(net.toFixed(6))};
}
export function report(b,rows,feed=null,decision=null,live=[],traders=[],rec=null,aiLog=[],rulesBook=null,aiActive=null,aiInfo=null){
  // aiInfo = {spent,limit,why} from the worker: today's AI spend and why no entry can be made now (empty when the AI is ready).
  const aiMeta=aiInfo&&typeof aiInfo==='object'?aiInfo:{};
  let cost=0,realized=0,peak=0,drawdown=0,closed=0,fees=0,week=0,month=0,wins=0,losses=0;
  const curve=[0],now=Date.now();
  // Rules+AI on the desk: a closed trade counts only when the AI's latest answer on that coin before the buy was a pass.
  // The live book is the only book the desk has, so a trade with no recorded AI answer is not counted for the AI book.
  // Both books are compared from the day the rules-only book began (rulesBook.since). Earlier trades have no second book.
  const since=rulesBook?.since??0;
  let aiOk=false,aiClosed=0,aiWins=0,aiLosses=0,aiNet=0;
  const asked=new Map();for(const x of aiLog)if(x?.mint&&!x.pick)asked.set(x.mint,[...(asked.get(x.mint)??[]),x]); // the AI answers of each coin, in order (not the picks of the AI account)
  for(const fill of inPairs(b.log)){
    fees+=fill.fee;
    if(fill.side==='buy'){
      cost=fill.price*fill.qty+fill.fee;
      // The live book is the AI-gated book: it bought, so the AI did not stop it. Only a "no" from the AI just before this buy
      // (within 60 s, the window replay uses) takes the trade out of Rules+AI. No answer, or an old one, means the AI was not
      // asked on that scan (allowance used up, AI off), so the trade stays, exactly as the paper balance shows.
      const a=asked.get(fill.mint)?.findLast(x=>!(x.at>fill.time));
      aiOk=!(a?.pass===false&&fill.time-a.at<=60000);continue;
    }
    const net=fill.qty*fill.price-fill.fee-cost;
    realized+=net;closed++;curve.push(realized);if(net>0)wins++;else if(net<0)losses++;
    if(aiOk&&fill.time>=since){aiClosed++;aiNet+=net;if(net>0)aiWins++;else if(net<0)aiLosses++;}
    if(now-fill.time<7*86400000)week+=net;
    if(now-fill.time<30*86400000)month+=net;
    peak=Math.max(peak,realized);drawdown=Math.max(drawdown,peak-realized);
  }
  const pk=picks(b,rows,feed,now,decision);
  const q=rows.find(x=>valid(x)&&x.mint===b.pos?.mint);
  // Every coin the book holds, each with its own move and its value if it were sold now. The first one is b.pos.
  const positions=heldOf(b).map(p=>{const x=rows.find(x=>valid(x)&&x.mint===p.mint);return {...p,move:x?(x.price/p.price-1)*100:null,open:x?(x.sell>0?x.sell*0.99:x.price*0.99*0.9775)*p.qty-0.02-p.cost:null};});
  const open=positions.some(p=>p.open===null)?null:positions.reduce((n,p)=>n+p.open,0);
  // Two paper books on the same cash and the same AI log. Rules is this book. Rules+AI is the same book when the
  // last decision on this coin passed, and a book that never bought when it waited. No second scan, no network.
  const start=b.cash-realized+positions.reduce((n,p)=>n+p.cost,0);
  const aiCost=aiLog.reduce((n,x)=>n+(Number.isFinite(x?.cost)&&x.cost>=0&&!(x.at<since)?x.cost:0),0);
  // AI on = the AI has answered. Then the live book is the AI-gated one (Rules+AI) and the rules-only book is the shadow book the
  // runner keeps on the same scans and quotes. Without a shadow book (an older saved state) the desk does not guess one.
  // AI off: the live book IS the rules book, and there is no AI book to show (never a fake book with 0 trades).
  // aiActive comes from the runner: the AI review is switched on right now. An old answer in the log does not keep the desk in AI
  // mode after the AI is switched off. Without the flag (a caller that does not know) the log decides, as before.
  const aiOn=aiActive??aiLog.some(x=>x&&x.mint);
  const bookStart=rulesBook?.startCash??start;
  const rs=aiOn&&rulesBook?bookStats(rulesBook):null;
  const books={
    rules:!aiOn?{name:'Rules',cash:start,closed,wins,losses,net:Number(realized.toFixed(6)),aiCost:0,netAfterAi:Number(realized.toFixed(6))}
      :rs?{name:'Rules',cash:bookStart,...rs,aiCost:0,netAfterAi:rs.net}:null,
    ai:aiOn?{name:'Rules+AI',cash:bookStart,closed:aiClosed,wins:aiWins,losses:aiLosses,
      net:Number(aiNet.toFixed(6)),aiCost:Number(aiCost.toFixed(6)),
      netAfterAi:Number((aiNet-aiCost).toFixed(6))}:null
  };
  // The coin the bot trades: the open position, else the last coin in the journal. Only this coin is shown by default.
  const traded=b.pos?.mint??b.log.at(-1)?.mint??null;
  const held=live.find(c=>c.mint===b.pos?.mint);
  return {cash:b.cash,position:b.pos,positions,stuck:b.stuck??null,open,realized,fees,closed,week,month,drawdown,wins,losses,
    start,books,traded,
    // Price move of the open position against its entry price, in percent (null when there is no position or no price).
    move:b.pos&&q?(q.price/b.pos.price-1)*100:null,
    spark:held?.spark?.map(x=>x.p)??[],
    roles:aiLog.slice(-15).reverse(),rules:rulesOf(b),mode:b.mode??'paper',liveGate:b.liveGate??null,agent:'Ghost Dip',model:MODEL,
    // Was the paper book real, or luck? Pure code on the paper journal: it shows only, it gates nothing.
    proof:robustLine(robust(b.log)),proofOf:robust(b.log).verdict,
    // The reviewer seat reads the paper book only. In real mode `b` is the live book, so the paper journal and the
    // paper position come from the caller (paperLog, paperPos). A real position is never judged against the paper journal.
    ...(()=>{const a=audit(b.mode==='live'?(b.paperLog??[]):b.log,b.mode==='live'?(b.paperPos??null):heldOf(b));return {audit:auditLine(a),auditOk:a.ok&&a.lines>0};})(),
    today:b.day===day()?b.daily:0,curve:curve.slice(-100),journal:b.log.slice(-20).reverse(),fills:b.log.length,
    aiSpent:Number.isFinite(aiMeta.spent)?aiMeta.spent:null,aiLimit:Number.isFinite(aiMeta.limit)?aiMeta.limit:null,aiWhy:typeof aiMeta.why==='string'?aiMeta.why:'',aiOn:aiMeta.on===true,
    feedText:feedLine(feed),recordText:recLine(rec),picks:pk,picksText:pk.text,live:live.slice(0,60),liveTotal:live.length,liveMints:live.map(c=>c.mint),
    // Age of the last stream message, in seconds, from the feed's own stamp. null when there is no feed: never a guess.
    feedAgeSec:feed&&Number.isFinite(feed.lastMsgAt)&&feed.lastMsgAt>0?Math.max(0,Math.round((now-feed.lastMsgAt)/1000)):null,
    zone:sortZone(live,now).slice(0,40).map(c=>({...c,followed:followed(c,traders)})),traders:traders.length,traderScan:traderScan(live),
    scan:rows.map(q=>({mint:q.mint,cap:q.cap,buys:q.buys,sells:q.sells,change:q.change,volume:q.volume,filter:eligible(q,rulesOf(b)),smart:Number.isInteger(q.smart)?q.smart:null,
      priceAge:Number.isFinite(q.priceAt)?Math.max(0,now-q.priceAt):'unknown',fetchedAt:q.fetchedAt??q.at}))};
}

// The bot's own routes. They move real USDC, so only the owner's wallet session may call them.
const BOT_ROUTES=['/bot','/kill','/unkill'];
// Same length check without leaking the key through timing.
const sameKey=(a,b)=>{const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length===y.length&&timingSafeEqual(x,y);};
// Hosted mode (opts.hosted): a private desk on a public address. Anyone may load the empty page and /health. The desk's data
// needs a login: the private link (GHOST_ADMIN_KEY, at least 24 characters) or the owner wallet (OWNER_WALLET). Either one is
// enough. With neither set, nobody can see or start anything. Listens on 0.0.0.0 so the host can reach it. Local mode is unchanged.
export async function desk(port,snapshot,control,opts={}){
  const hosted=!!opts.hosted;
  // A space or line end pasted around the key in the host's settings does not count.
  const rawKey=typeof opts.adminKey==='string'?opts.adminKey.trim():'',admin=hosted&&rawKey.length>=24?rawKey:null;
  // The same key as a browser writes it after the # (a space becomes %20, and so on): the private link sends it like that.
  const linkKey=admin&&new URL('http://x/#'+admin).hash.slice(1);
  const key=hosted?admin:randomBytes(32).toString('hex');
  // The view for visitors (watch.mjs), only while the owner's switch is on. It is made at most once in 5 seconds and kept ready, so many people
  // watching never slow the bot down.
  let kept={at:0,view:null};const graphs=new Map();
  const watching=()=>{
    if(opts.show?.()!==true){kept={at:0,view:null};graphs.clear();return null;}
    const age=Date.now()-kept.at;if(!(age>=0&&age<5000))kept={at:Date.now(),view:watchView(snapshot(),{wallet:opts.publicWallet})};
    return kept.view;
  };
  const graph=range=>{const g=graphs.get(range),age=Date.now()-(g?.at??0);if(g&&age>=0&&age<15000)return g.p;const p=watchGraph(opts.portfolio(range,false));graphs.set(range,{at:Date.now(),p});return p;};
  // What /status answers on the hosted site. A list of what a visitor may get, not a list of what to hide: a field added to the
  // snapshot later stays private by itself. `wc` is WalletConnect's public project id: the sign-in button needs it.
  const hostedView=(session,isAdmin)=>{
    const wc=opts.usdc?.wc??null,pw=opts.auth?.needsPassword?{pw:true}:{},visitor={viewer:'public',wc,...pw,...(hosted&&!admin?{link:false}:{}),bot:null,botWallet:null,botBooks:null};
    if(!isAdmin)return watching()?{...watching(),wc,...pw}:visitor;
    const snap=snapshot(),usdc=opts.usdc?.view()??null,botOn='The real-money bot is on: sign in with the owner wallet to see it';
    if(session)return {...snap,viewer:'owner',usdc,wc,mySol:opts.mySol?.()??null,mySolAt:opts.mySol?.at?.()??null,...(opts.aiKeyFrom?{aiKeyFrom:opts.aiKeyFrom()}:{}),...(opts.aiKeySaved?{aiKeySaved:opts.aiKeySaved()}:{})};
    // The private link alone is not the owner wallet: it gets the paper desk only. In real mode the whole snapshot is the real
    // book, so it gets no numbers at all, only that real mode is on and whether it runs (it may still press Stop).
    if(snap.mode==='live')return {...visitor,real:true,running:!!snap.running};
    return {...snap,...(snap.setup?{setup:snap.setup.filter(r=>r.id!=='real'&&r.id!=='password').map(r=>({...r,say:r.say.split(' After a restart of the server, real money')[0]}))}:{}),...(snap.goals?{goals:{...snap.goals,steps:snap.goals.steps.filter(x=>x.id!=='real')}}:{}),...(snap.smart?{smart:{on:snap.smart.on,count:snap.smart.list.length,list:[],max:snap.smart.max}}:{}),zone:(snap.zone??[]).map(c=>({...c,followed:[]})),bot:null,botWallet:null,botBooks:null,balanceSol:null,portfolio:null,
      // With the bot on, the message, the scan rows and the last answer are about its real position.
      ...(snap.bot?.on?{message:botOn,plain:botOn,whyNot:'',scan:[],picks:{total:0,fresh:0,inRange:0,mint:null,why:botOn,text:botOn},picksText:botOn}:{}),
      // The USDC card keeps its limits; orders, receipts and the amount spent are the owner's real money.
      usdc:usdc&&{owner:usdc.owner,jupiter:usdc.jupiter,limits:usdc.limits,locked:true},viewer:'owner',wc,ownerWhy:opts.ownerWhy??null,ownerShort:opts.ownerShort??null,...pw}; // why no wallet can sign in, or which one can
  };
  // Resolves to null when the body is too big. The caller answers 413, so the request never hangs and no handler is left waiting.
  const readJson=req=>new Promise(done=>{
    let s='',over=false;
    const finish=v=>{if(!over){over=true;done(v);}};
    req.on('data',d=>{if(over)return;s+=d;if(s.length>20000){finish(null);req.pause();}}); // a signed swap is a few thousand characters
    req.on('end',()=>{if(over)return;try{finish(JSON.parse(s||'{}')??{});}catch{finish({});}});
    req.on('error',()=>finish({}));
    req.on('close',()=>finish({}));
  });
  // Wallet sign-in and the owner's own AI key. The key goes to the runner's memory only: never to disk, never in /status.
  const account=async(req,res,deny,host,tok,session)=>{
    if(!hosted&&(req.headers.host!==host||req.headers.origin!=='http://'+host))return deny(403);
    if(!opts.auth)return deny(404);
    const json=(c,o)=>{res.writeHead(c,{'Content-Type':'application/json'});res.end(JSON.stringify(o));};
    if(req.url==='/auth/challenge')return json(200,opts.auth.challenge());
    const body=await readJson(req);
    if(!body)return deny(413);
    if(req.url==='/auth/login'){ // a no says only whether a usable owner address is set, never which; and to the owner's own wallet, that the password was wrong
      const why={},t=opts.auth.login(body,why);
      return t?json(200,{token:t}):json(403,{ownerSet:!!opts.auth.hasOwner,...(why.password?{password:why.password}:{})});
    }
    // The AI key is the owner's alone. On the hosted site a wallet session is required: the admin key (a link that can be
    // shared to let someone press Start/Stop) is not enough. On your own machine the private link is the owner.
    // A request from another site is refused even with a stolen token (a browser always sends Origin on such a request).
    const origin=req.headers.origin;
    if(origin&&origin!==(hosted?'https://':'http://')+req.headers.host)return deny(403);
    if(req.url==='/auth/logout'){if(!session)return deny(403);return opts.auth.logout()?json(200,{ok:true}):deny(500);}
    if(hosted?!session:!(session||(key&&sameKey(tok,key))))return deny(403);
    if(req.url==='/show'){ // what strangers may see: only the owner's own wallet decides, never the shared link
      if(!session)return deny(403);
      if(typeof body.on!=='boolean')return json(400,{ok:false,say:'Nothing was changed.'});
      return json(200,control('show',{on:body.on})??{ok:true});
    }
    if(req.url==='/smart'){const r=control('smart',body)??{ok:true};return json(r.ok?200:400,r);} // the smart-wallet switch and its list
    const k=typeof body.key==='string'?aiKeyOf(body.key).key:'';
    if(k.length<20||k.length>200)return json(400,{error:'That does not look like an API key.'});
    control('aikey',{key:k});
    return json(200,{ok:true});
  };
  // An error inside one request ends that request only. Without this, Node would stop the whole worker, trading loop included.
  const server=createServer((req,res)=>{handle(req,res).catch(e=>{console.error('Desk request failed: '+(e&&e.message));if(!res.headersSent)res.writeHead(500);res.end();});});
  const handle=async(req,res)=>{
    const page=req.url.split('?')[0]==='/'; // an app that opens the link may add its own mark after a "?"
    const host='127.0.0.1:'+server.address().port;
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'none'; img-src 'self' https:; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self' wss://relay.walletconnect.com https://api.web3modal.org https://pulse.walletconnect.org; frame-src https://www.gmgn.cc; frame-ancestors 'none'; base-uri 'none'");
    const deny=code=>{res.writeHead(code);res.end();};
    const tok=String(req.headers.authorization??'').replace(/^Bearer /,'');
    const session=!!opts.auth?.isSession(tok);
    // Hosted: the private link or the owner wallet. Everything the desk knows needs one of the two.
    const isAdmin=session||(!!admin&&String(req.headers.authorization??'').startsWith('Bearer ')&&(sameKey(tok,admin)||sameKey(tok,linkKey)));
    if(req.method==='POST'&&['/auth/challenge','/auth/login','/auth/logout','/aikey','/smart','/show'].includes(req.url))return account(req,res,deny,host,tok,session);
    // USDC buy: only the owner (a wallet session on the hosted site, the private link on your own machine).
    if(req.method==='POST'&&req.url.startsWith('/usdc/')){
      const U=opts.usdc;
      const json=(c,o)=>{res.writeHead(c,{'Content-Type':'application/json'});res.end(JSON.stringify(o));};
      if(!U)return deny(404);
      if(!(session||(!hosted&&key&&sameKey(tok,key))))return deny(403);
      if(req.headers.origin!==(hosted?'https://':'http://')+req.headers.host)return deny(403);
      const body=await readJson(req);
      if(!body)return deny(413);
      const u=U.state();
      const api=U.api??fetch; // tests pass their own network stand-in; the worker uses the real network
      const step=req.url==='/usdc/start'?await usdcStart(u,{owner:U.owner,mint:body.mint,usd:Number(body.usd)},U.jupiterKey,api):
        req.url==='/usdc/submit'?await usdcSubmit(u,body,api,()=>U.save()):
        req.url==='/usdc/confirm'?await usdcConfirm(u,api):req.url==='/usdc/drop'?dropOrder(u):null;
      if(!step)return deny(404);
      U.save();
      return json(200,step);
    }
    // Read-only value history. Hosted: only with a login. The bot wallet's numbers only with the owner's wallet session.
    if(req.method==='GET'&&/^\/portfolio(\?|$)/.test(req.url)){
      if(!hosted&&req.headers.host!==host)return deny(403);
      const range=new URL(req.url,'http://x').searchParams.get('range')??'all';
      if(!opts.portfolio)return deny(404);
      if(!isRange(range))return deny(400);
      if(hosted&&!isAdmin){const w=watching(),g=w&&!w.real?graph(range):{viewer:'public'}; // the value line is the paper one
        res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(g));}
      const body=JSON.stringify(opts.portfolio(range,session)); // built before the 200, so an error here is never sent as "ok"
      res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(body);
    }
    if(hosted){
      if(req.method==='GET'&&req.url==='/health'){res.writeHead(200,{'Content-Type':'text/plain'});return res.end('ok');}
      if(req.method==='GET'&&page){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(deskPage);}
      if(req.method==='GET'&&req.url==='/logo'){res.writeHead(200,{'Content-Type':'image/jpeg'});return res.end(logo);}
      if(req.method==='GET'&&vendor[req.url.slice(8)]){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end(vendor[req.url.slice(8)]);}
      if(req.method!=='POST')return deny(405);
      if(!['/start','/stop','/status','/mode',...BOT_ROUTES].includes(req.url))return deny(404);
      // Bot routes: only a wallet session (the owner signed in with OWNER_WALLET), same origin. The admin key alone never reaches them.
      if(BOT_ROUTES.includes(req.url)&&(!session||req.headers.origin!=='https://'+req.headers.host))return deny(403);
      // The admin key alone (a link that was shared) is not the owner: only a wallet session may switch to real money.
      if(req.url!=='/status'){if(!isAdmin)return deny(403);control(req.url.slice(1),{ack:req.headers['x-risk-ack']==='accepted',owner:session});}
      const body=JSON.stringify(hostedView(session,isAdmin));
      res.writeHead(200,{'Content-Type':'application/json'});return res.end(body);
    }
    if(req.headers.host!==host)return deny(403);
    if(req.method==='GET'&&page){
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(deskPage);
    }
    if(req.method==='GET'&&req.url==='/logo'){
      res.writeHead(200,{'Content-Type':'image/jpeg'});return res.end(logo);
    }
    if(req.method==='GET'&&vendor[req.url.slice(8)]){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end(vendor[req.url.slice(8)]);}
    if(req.method!=='POST'||req.headers.origin!=='http://'+host||!(req.headers.authorization==='Bearer '+key||session))return deny(403);
    if(!['/start','/stop','/status','/mode',...BOT_ROUTES].includes(req.url))return deny(404);
    if(BOT_ROUTES.includes(req.url)&&!session)return deny(403); // the private link alone is not the owner: sign in with the owner wallet
    if(req.url!=='/status')control(req.url.slice(1),{ack:req.headers['x-risk-ack']==='accepted',owner:session});
    const body=JSON.stringify({...snapshot(),usdc:opts.usdc?.view()??null,wc:opts.usdc?.wc??null,...(opts.auth?.needsPassword?{pw:true}:{})});
    res.writeHead(200,{'Content-Type':'application/json'});res.end(body);
  };
  await new Promise((resolve,reject)=>server.once('error',reject).listen(port,hosted?'0.0.0.0':'127.0.0.1',resolve));
  if(hosted)return {server,url:'http://127.0.0.1:'+server.address().port+'/',admin:!!admin};
  return {server,url:'http://127.0.0.1:'+server.address().port+'/#'+key};
}

