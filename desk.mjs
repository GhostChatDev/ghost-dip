import {createServer} from 'node:http';
import {randomBytes} from 'node:crypto';
import {day,valid,eligible,RULES} from './strategy.mjs';
import {sortZone,followed} from './zone.mjs';
import {recLine} from './record.mjs';

export function feedLine(f){
  if(!f)return 'Feed off: DEX Screener only, price age unknown, so no new buys. Exits keep running.';
  if(f.blind)return 'FEED BLIND: connected, but no trades (last stored trade '+(f.tradeAge===null?'none yet':Math.round(f.tradeAge/1000)+' s ago')+'): no new buys. Exits keep running on DEX Screener prices.';
  if(!f.up)return 'FEED DOWN ('+(f.portal.up?'':'PumpPortal: '+f.portal.why+'. ')+(f.rpc.up?'':'Solana RPC: '+f.rpc.why+'. ')+'): no new buys. Exits keep running on DEX Screener prices.';
  return 'Feed live: '+f.mints+' coins watched, last stored trade '+(f.tradeAge===null?'none yet':Math.round(f.tradeAge/1000)+' s ago')+'.';
}
// Why the first filter fails, in plain words (same numbers as eligible() in strategy.mjs).
function failReason(q){
  if(!(q.cap>=8000&&q.cap<=15000))return 'market cap is outside $8k–15k';
  if(!Number.isInteger(q.buys)||q.buys<15)return 'only '+q.buys+' buys in 5 minutes (needs 15)';
  if(!(q.buys>=2*q.sells))return 'sells ('+q.sells+') are more than half the buys ('+q.buys+')';
  if(!(q.change>0))return 'price is not rising';
  if(q.change>60)return 'price already rose '+Math.round(q.change)+'% (max 60%)';
  if(!(q.volume>=500))return 'volume is only $'+Math.round(q.volume||0)+' (needs $500)';
  return 'does not pass the filter';
}
// Counts for the desk: how many coins have a fresh (5 s) price, how many sit in $8k–15k, and why the best one was not bought.
// `decision` = {text,at}: the bot's own last answer from step() (for example "Quote changed"), shown as it is, never guessed.
export function picks(b,rows,feed,now=Date.now(),decision=null){
  const age=q=>Number.isFinite(q.priceAt)?now-q.priceAt:null;
  const isFresh=q=>age(q)!==null&&age(q)>=-1000&&age(q)<=5000;
  const range=rows.filter(q=>q.cap>=8000&&q.cap<=15000);
  // Best candidate = the coin the bot can weigh furthest: passes the filter with a fresh price, then passes the filter
  // with an old price, then the rest; ties go to the most net buys.
  const rank=q=>eligible(q)?(isFresh(q)?3:2):1;
  const best=[...range].sort((a,c)=>rank(c)-rank(a)||((c.buys||0)-(c.sells||0))-((a.buys||0)-(a.sells||0)))[0]??null;
  const tag=best?best.mint.slice(0,6)+'…: ':'';
  let why;
  if(b.pos)why='holding a coin: no new buys until it is sold';
  else if(!feed)why='feed is off: DEX Screener prices have no known age, so no new buys';
  else if(!feed.up)why='feed is down: no new buys';
  else if(!(b.cash>=10))why='cash is below $10: no new buys';
  else if(b.day===day()&&!(b.daily>-2))why='daily limit reached: no new buys today';
  else if(!best)why='no coin in the $8k–15k range right now';
  else if(!eligible(best))why=tag+failReason(best);
  else if(best.mint===b.last)why=tag+'it is the last coin sold, so it is skipped';
  else if(age(best)===null)why=tag+'price age is unknown (DEX Screener only), so not bought';
  else if(!isFresh(best))why=tag+'price is older than 5 s ('+(age(best)/1000).toFixed(1)+' s), so not bought';
  else why=tag+'passes the entry rules and has a fresh price; the bot buys only when its price is above the last scan and the re-check holds';
  const fresh=rows.filter(isFresh).length;
  return {total:rows.length,fresh,inRange:range.length,mint:best?.mint??null,why,
    // The bot's last loop answer is shown on its own, with its age: it may be about another coin.
    text:fresh+' of '+rows.length+' coins have a fresh price · '+range.length+' in the $8k–15k range · Best candidate: '+why+'. · '+
      (decision?.text?'Last loop (any coin, '+Math.max(0,Math.round((now-decision.at)/1000))+' s ago): '+decision.text:'Last loop: none since start')};
}
// `live` = the feed's own coin list (feed.coins()): shown as it is, nothing here trades on it.
// `traders` = followed wallets from ~/.ghost-pump/traders.json: a name is shown only when that wallet bought the coin.
// `rec` = recorder info {bytes,cap,files,errors} or null: shown on the desk as the record size.
export function report(b,rows,feed=null,decision=null,live=[],traders=[],rec=null,aiLog=[]){
  let cost=0,realized=0,peak=0,drawdown=0,closed=0,fees=0,week=0,month=0,wins=0,losses=0;
  const curve=[0],now=Date.now();
  for(const fill of b.log){
    fees+=fill.fee;
    if(fill.side==='buy'){cost=fill.price*fill.qty+fill.fee;continue;}
    const net=fill.qty*fill.price-fill.fee-cost;
    realized+=net;closed++;curve.push(realized);if(net>0)wins++;else if(net<0)losses++;
    if(now-fill.time<7*86400000)week+=net;
    if(now-fill.time<30*86400000)month+=net;
    peak=Math.max(peak,realized);drawdown=Math.max(drawdown,peak-realized);
  }
  const pk=picks(b,rows,feed,now,decision);
  const q=rows.find(x=>valid(x)&&x.mint===b.pos?.mint);
  const open=b.pos?(q?q.price*b.pos.qty*0.99*0.9775-0.02-b.pos.cost:null):0;
  // The coin the bot trades: the open position, else the last coin in the journal. Only this coin is shown by default.
  const traded=b.pos?.mint??b.log.at(-1)?.mint??null;
  const held=live.find(c=>c.mint===b.pos?.mint);
  return {cash:b.cash,position:b.pos,stuck:b.stuck??null,open,realized,fees,closed,week,month,drawdown,wins,losses,
    start:b.cash-realized+(b.pos?b.pos.cost:0),traded,
    // Price move of the open position against its entry price, in percent (null when there is no position or no price).
    move:b.pos&&q?(q.price/b.pos.price-1)*100:null,
    spark:held?.spark?.map(x=>x.p)??[],
    roles:aiLog.slice(-15).reverse(),rules:RULES,
    today:b.day===day()?b.daily:0,curve:curve.slice(-100),journal:b.log.slice(-20).reverse(),
    feedText:feedLine(feed),recordText:recLine(rec),picks:pk,picksText:pk.text,live:live.slice(0,60),liveTotal:live.length,liveMints:live.map(c=>c.mint),
    zone:sortZone(live,now).slice(0,40).map(c=>({...c,followed:followed(c,traders)})),traders:traders.length,
    scan:rows.map(q=>({mint:q.mint,cap:q.cap,buys:q.buys,sells:q.sells,change:q.change,volume:q.volume,filter:eligible(q),
      priceAge:Number.isFinite(q.priceAt)?Math.max(0,now-q.priceAt):'unknown',fetchedAt:q.fetchedAt??q.at}))};
}

export async function desk(port,snapshot,control){
  const key=randomBytes(32).toString('hex');
  const server=createServer((req,res)=>{
    const host='127.0.0.1:'+server.address().port;
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'");
    const deny=code=>{res.writeHead(code);res.end();};
    if(req.headers.host!==host)return deny(403);
    if(req.method==='GET'&&req.url==='/'){
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(page);
    }
    if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers.authorization!=='Bearer '+key)return deny(403);
    if(!['/start','/stop','/status'].includes(req.url))return deny(404);
    if(req.url!=='/status')control(req.url.slice(1));
    res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(snapshot()));
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(port,'127.0.0.1',resolve));
  return {server,url:'http://127.0.0.1:'+server.address().port+'/#'+key};
}

const page=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ghost • Paper desk</title><style>
*{box-sizing:border-box}body{background:#091119;color:#eff7ff;font:16px/1.5 system-ui;margin:auto;padding:24px;max-width:1100px}
header,nav{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}h1{font-size:26px}h2{font-size:18px;margin:0 0 12px}small,footer{color:#a7bfd0}strong{color:#66ebbf;letter-spacing:2px;font-size:12px}
section,article{background:#101e2b;border:1px solid #273d4f;padding:18px;border-radius:16px;overflow-wrap:anywhere;min-width:0}main,#stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:16px 0}#stats{grid-template-columns:repeat(4,minmax(0,1fr))}b{display:block;font-size:22px;font-variant-numeric:tabular-nums}button{background:#64eabe;color:#071824;font:bold 15px system-ui;border:none;border-radius:12px;min-height:46px;padding:0 18px;cursor:pointer}button+button{background:#ffa5a5}button:disabled{opacity:.55;cursor:default}p{margin:8px 0}div.row{border-top:1px solid #294052;padding:10px 0;font:14px/1.6 monospace}svg{width:100%;height:100px}footer{margin:20px 0;font-size:14px}.wide{grid-column:1/-1}
#copyall{margin:8px 0}#detail [role=img]{width:100%;height:140px;display:block;margin:10px 0}
/* Every list sits in its own box that shows 5 rows and scrolls, so a long list never makes the page taller. */
.scroll{max-height:calc(5 * var(--row,76px));overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#3f6a86 transparent;padding-right:6px}
.scroll .row{height:var(--row,76px);display:flex;align-items:center;justify-content:space-between;gap:12px;overflow:hidden}
.scroll .row:first-child{border-top:none}
.scroll .row>div{min-width:0}
.scroll .addr,.scroll .facts{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.scroll .facts{color:#a7bfd0}
.scroll .row>button{flex:none;min-width:84px;padding:0 14px;white-space:nowrap}
.scroll .empty{color:#a7bfd0;font-size:14px}
section{transition:border-color .2s}section:hover{border-color:#3f6a86}@keyframes pulse{50%{opacity:.55}}@keyframes draw{from{stroke-dashoffset:600}to{stroke-dashoffset:0}}#health:empty{animation:pulse 1.2s infinite}#detail polyline{stroke-dasharray:600;animation:draw .9s ease-out}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}@media(max-width:700px){body{padding:14px}main{grid-template-columns:1fr}#stats{grid-template-columns:1fr 1fr}article{padding:12px}}
</style><header><div><strong>GHOST / PAPER USD</strong><h1>Rotation desk</h1></div><nav><button id="start" disabled>Start paper</button><button id="stop" disabled>Stop loop</button></nav></header>
<section aria-live="polite" id="health">Connecting to worker…</section><section aria-live="polite" id="feed"></section><section aria-live="polite" id="record"></section><section aria-live="polite" id="picks"></section><div id="stats"></div>
<main><section class="wide"><h2>Live coins · what the free feed sees</h2><small id="livesum"></small><button id="copyall" type="button">Copy all addresses</button><h2>Buy zone · $7k–15k, moving, with volume</h2><small id="zonesum"></small><div id="zone" class="scroll"></div><h2>All live coins</h2><div id="live" class="scroll"></div><div id="detail" hidden></div></section><section><h2>Settled profit · last 100 points</h2><svg viewBox="0 0 300 100" role="img" aria-label="Cumulative settled profit trend"><polyline id="line" fill="none" stroke="#64eabe" stroke-width="2"/></svg><small id="summary"></small></section>
<section><h2>Open position</h2><p id="holding"></p><small id="alert"></small><small>$5 max stake · $8k–15k entry · $35k exit or $50 net · 12% price stop · 10 minute timeout. Stop freezes the loop, not a sale.</small></section>
<section><h2>Scanner · five-minute flow</h2><div id="scan" class="scroll"></div></section><section><h2>Paper journal</h2><div id="journal" class="scroll"></div></section></main>
<footer>Live feed prices carry the time of the last trade we saw; DEX Screener gives no trade time: price age unknown, never bought on. Simulated fills only. No wallet or paid calls from this desk. Not financial advice.</footer>
<script>
const el=id=>document.getElementById(id),key=location.hash.slice(1),usd=n=>n==null?'No quote':n.toLocaleString('en-US',{style:'currency',currency:'USD'});
// One row = two tidy lines: the address on top, the numbers under it. Long lines are cut with …, never wrapped.
const row=(addr,facts,button)=>{
  const d=document.createElement('div'),t=document.createElement('div'),a=document.createElement('span'),f=document.createElement('span');
  d.className='row';a.className='addr';f.className='facts';a.textContent=addr;f.textContent=facts;t.append(a,f);d.append(t);
  if(button){d.append(button);d.onclick=()=>{open=addr;draw()}}
  return d;
};
const copyButton=mint=>{const b=document.createElement('button');b.type='button';b.textContent='Copy';b.setAttribute('aria-label','Copy address of '+mint);b.onclick=e=>{e.stopPropagation();copy(mint)};return b};
const put=(id,items,empty)=>{  if(!items.length){const p=document.createElement('p');p.className='empty';p.textContent=empty;el(id).replaceChildren(p);return}
  el(id).replaceChildren(...items.map(([addr,facts])=>row(addr,facts)));
};
let sequence=0,last=null,open=null;
const copy=async t=>{try{await navigator.clipboard.writeText(t);}catch{}};
const blank=text=>{const p=document.createElement('p');p.className='empty';p.textContent=text;return p};
// Detail view of the clicked coin: address, trading data, top buyers, last trades and a line of the prices we saw.
const draw=()=>{
  const d=el('detail'),c=last&&last.live.find(x=>x.mint===open);
  d.hidden=!c;if(!c)return;
  d.replaceChildren();
  const add=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;d.append(e);return e;};
  const p=add('p',c.mint+' · '+(c.cap==null?'no price yet':usd(c.cap))+' · buys '+c.buys+' / sells '+c.sells);
  const b=add('button','Copy address');b.setAttribute('aria-label','Copy address of '+c.mint);b.onclick=()=>copy(c.mint);p.append(b);
  add('p','Buyers in the last 30 s: '+c.buyers30+' · Top buyer: '+(c.topShare==null?'-':Math.round(c.topShare*100)+'%')+' · Creator sold: '+(c.creatorSold==null?'unknown':c.creatorSold?'yes':'no')+' · DEX paid: '+c.paid);
  add('small','Top buyers (full wallet address):');
  for(const x of c.topBuyers)add('div',x.sol.toFixed(2)+' SOL bought · '+x.wallet).className='row';
  add('small','Last trades this bot saw:');
  for(const x of c.tape)add('div',new Date(x.time).toLocaleTimeString()+' · '+x.side+' '+x.sol.toFixed(3)+' SOL · '+x.wallet).className='row';
  const sp=c.spark;if(sp.length<2)return;
  const NS='http://www.w3.org/2000/svg',svg=document.createElementNS(NS,'svg'),line=document.createElementNS(NS,'polyline');
  const ps=sp.map(x=>x.p),lo=Math.min(...ps),r=Math.max(...ps)-lo||1;
  line.setAttribute('points',ps.map((v,i)=>[300*i/(ps.length-1),95-90*(v-lo)/r].join(',')).join(' '));
  for(const [k,v] of [['fill','none'],['stroke','#64eabe'],['stroke-width','2']])line.setAttribute(k,v);
  svg.setAttribute('viewBox','0 0 300 100');svg.setAttribute('role','img');svg.setAttribute('aria-label','Price of the last trades this bot saw');
  svg.append(line);d.append(svg);
  add('small','Line: price of the last '+sp.length+' trades this bot saw. It is not a full market chart.');
};
el('copyall').onclick=()=>copy((last?last.liveMints:[]).join(String.fromCharCode(10)));
async function load(action='status'){
 const n=++sequence;
 try{
  const r=await fetch('/'+action,{method:'POST',headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(4000)});
  if(!r.ok)throw Error();const s=await r.json();if(n!==sequence)return;last=s;
  el('start').disabled=s.running||s.busy;el('stop').disabled=!s.running;
  el('health').textContent=(s.running?'Running':'Stopped')+' · '+s.message+' · Last scan: '+(s.at?new Date(s.at).toLocaleTimeString():'none');
  el('stats').replaceChildren(...Object.entries({'Cash':s.cash,'Realized':s.realized,'Today UTC':s.today,'Open P&L':s.open,'7 days':s.week,'30 days':s.month,'Closed drawdown':s.drawdown,'Paper fees':s.fees}).map(([label,value])=>{const a=document.createElement('article'),b=document.createElement('b');a.textContent=label;b.textContent=usd(value);a.append(b);return a}));
  const c=s.curve,lo=Math.min(...c),range=Math.max(...c)-lo||1;
  el('line').setAttribute('points',c.map((v,i)=>[300*i/Math.max(1,c.length-1),95-90*(v-lo)/range].join(',')).join(' '));
  el('feed').textContent=s.feedText;el('record').textContent=s.recordText||'';el('picks').textContent=s.picksText||'';
  const live=s.live||[];
  el('livesum').textContent=s.liveTotal+' coins in memory · showing the '+live.length+' with the newest trades · DEX paid = DEX Screener paid orders (unknown until checked, never "safe")';
  const zone=s.zone||[];
  el('zonesum').textContent=zone.length+' coin(s) in the buy zone · the list starts at $7k but the bot buys only from $8k · following '+s.traders+' wallet(s) · a named wallet bought this coin in the last 5 minutes, seen only on the coins the bot already watches';
  const age=q=>typeof q.priceAge==='number'?(q.priceAge/1000).toFixed(1)+' s'+(q.priceAge>5000?' (too old to buy)':''):'unknown, fetched '+new Date(q.fetchedAt).toLocaleTimeString();
  const why=t=>({buy:'Buy',sell:'Sell'})[t.side]||t.side;
  put('zone',zone.map(c=>[c.mint,usd(c.cap)+' · '+c.volSol.toFixed(1)+' SOL in 5 min · buys '+c.buys+' / sells '+c.sells+' · buyers 30 s: '+c.buyers30+(c.followed.length?' · followed wallet bought: '+c.followed.join(', '):'')]),'Nothing in the buy zone right now');
  // Each coin: full address, data, a Copy button. Click the row to open its detail view.
  el('live').replaceChildren(...(live.length?live.map(c=>row(c.mint,(c.cap==null?'no price yet':usd(c.cap))+' · buys '+c.buys+' / sells '+c.sells+' · buyers 30 s: '+c.buyers30+' · top buyer '+(c.topShare==null?'-':Math.round(c.topShare*100)+'%')+' · creator sold '+(c.creatorSold==null?'unknown':c.creatorSold?'yes':'no')+' · DEX paid '+c.paid,copyButton(c.mint))):[blank('No coins yet')]));
  if(open&&!live.some(c=>c.mint===open))open=null;
  draw();
  el('summary').textContent=s.closed+' closed · Rules only · Prior worker AI cost: '+s.ai.toFixed(6)+' USD';
  el('alert').textContent=s.stuck?'STUCK POSITION: no price for '+s.stuck.mint+'. Check it by hand. ':'';
  el('holding').textContent=s.position?s.position.mint+' · '+s.position.qty.toPrecision(6)+' units · cost '+usd(s.position.cost):'No open trade';
  put('scan',s.scan.map(q=>[q.mint,usd(q.cap)+' · buys '+q.buys+' / sells '+q.sells+' · price age '+age(q)+' · '+(q.filter?'passed the first filter':'waiting')]),'No pairs in current sample');
  put('journal',s.journal.map(t=>[t.mint,new Date(t.time).toLocaleString()+' · '+why(t)+' · '+t.reason+' · '+t.qty.toPrecision(5)+' @ $'+t.price.toPrecision(5)+' · fee '+usd(t.fee)]),'No simulated fills yet');
 }catch{if(n===sequence){el('health').textContent='Disconnected — readings stale. Check the worker terminal and reopen its private link.';el('start').disabled=true;}}
}
el('start').onclick=()=>load('start');el('stop').onclick=()=>load('stop');load();setInterval(()=>load(),5000);
</script></html>`;
