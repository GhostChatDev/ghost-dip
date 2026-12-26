// "Do the books add up?" Pure code: it compares what a book SAYS (cash, open position, today's numbers) with what its own trade
// log adds up to. It never changes a book and never calls the network. A mismatch is reported in words, never guessed away.
// Paper book: cash must equal the start cash + every sell (qty*price - fee) - every buy (qty*price + fee), and the open position
// must be the last buy that has no sell (with several coins at once: each buy that has no sell). Bot book: the open position, today's profit and today's spent USDC must match the log.
import {heldOf,wholeQty} from './held.mjs';
const near=(a,b)=>Math.abs(a-b)<=1e-6*Math.max(1,Math.abs(a),Math.abs(b));
const today=t=>new Date(t).toISOString().slice(0,10);

export function booksPaper(b,start){
  const problems=[],log=(b.log??[]).filter(f=>f?.mode==='paper');
  const buys=new Map(),held=heldOf(b);let cash=start;
  for(const f of log){
    if(f.side==='buy'){
      if(buys.has(f.mint))problems.push('two buys in a row');
      cash-=f.qty*f.price+f.fee;buys.set(f.mint,f);
    }else{
      if(!buys.has(f.mint)){problems.push('a sell with no open buy');continue;}
      cash+=f.qty*f.price-f.fee;buys.delete(f.mint);
    }
  }
  for(const p of held)if(p.half)cash+=p.half.gross-p.half.fee; // a half sold at TP1 is paid in; the log gets its sale with the rest
  if(Number.isFinite(start)){if(!near(cash,b.cash))problems.push('cash is '+b.cash.toFixed(4)+' but the log adds up to '+cash.toFixed(4));}
  if(buys.size>held.length)problems.push('the log has an open buy but no position is open');
  if(buys.size<held.length)problems.push('a position is open but the log shows no open buy');
  if(buys.size===held.length&&held.some(p=>!buys.has(p.mint)||!near(buys.get(p.mint).qty,wholeQty(p))))problems.push('the open position does not match the last buy');
  return {kind:'paper',ok:!problems.length,problems,cashChecked:Number.isFinite(start),lines:log.length};
}
export function booksBot(b,now=Date.now()){
  const problems=[],log=b.log??[];
  let open=null,pnl=0,spent=0;
  for(const f of log){
    if(f.side==='buy'){
      if(open)problems.push('two buys in a row');
      open=f;if(today(f.time)===today(now))spent+=f.usdc;
    }else{
      if(!open){problems.push('a sell with no open buy');continue;}
      if(open.mint!==f.mint)problems.push('a sell for a different coin than the open buy');
      const cost=open.usdc;
      if(!near(f.pnl??NaN,f.usdc-cost))problems.push('a sell\'s profit does not equal USDC out minus USDC in');
      if(today(f.time)===today(now))pnl+=f.pnl??0;
      open=null;
    }
    if(!f.signature)problems.push('a fill with no chain signature');
  }
  if(open&&!b.pos)problems.push('the log has an open buy but no position is open');
  if(!open&&b.pos)problems.push('a position is open but the log shows no open buy');
  if(open&&b.pos&&open.mint!==b.pos.mint)problems.push('the open position does not match the last buy');
  if(b.day===today(now)){
    if(!near(pnl,b.daily))problems.push('today\'s profit is '+b.daily+' but the log adds up to '+Number(pnl.toFixed(6)));
    const want=spent+(b.pending?.side==='buy'?b.pending.usd:0);
    if(!near(want,b.spent))problems.push('USDC spent today is '+b.spent+' but the log and the waiting order add up to '+Number(want.toFixed(6)));
  }
  if(b.pending&&!b.pending.signature)problems.push('a waiting order has no signature');
  return {kind:'bot',ok:!problems.length,problems,lines:log.length};
}
export function booksLine(r){
  if(!r)return 'Books: -';
  if(!r.ok)return 'Books: DO NOT ADD UP ('+r.problems.length+') · '+r.problems.slice(0,3).join('; ');
  if(!r.lines)return 'Books: - (no trades yet)';
  return 'Books: add up ('+r.lines+' log lines'+(r.kind==='paper'&&!r.cashChecked?', cash not checked: no start balance was recorded':'')+')';
}
