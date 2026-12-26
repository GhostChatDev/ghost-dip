// The reviewer seat. "You review. You never edit. You trust nothing." (the trading-desk posts the owner sent.)
// Pure code: it reads the paper journal and the open position and says what does not add up. It never changes the
// journal, never places or sizes an order, and never calls the network. A broken line is reported, never guessed.
//
// The shape it expects is the line strategy.mjs writes for a paper fill:
//   {time, mode:'paper', side, mint, qty, price, fee, reason}
// time is a number (Date.now), reason is a non-empty string, and a sell is the whole position (qty === the open buy).
// A line that is not that shape is one problem. The check stops there, so one bad line never invents more.

import {PAPER} from './strategy.mjs';
import {inPairs,wholeQty} from './held.mjs';

const ok=(f)=>f&&typeof f==='object'&&Number.isFinite(f.time)&&f.time>0
  &&Number.isFinite(f.qty)&&f.qty>0&&Number.isFinite(f.price)&&f.price>0
  &&Number.isFinite(f.fee)&&f.fee>=0&&typeof f.mint==='string'&&f.mint.length>0
  &&typeof f.reason==='string'&&f.reason.length>0;

// One check. Returns {ok, lines, problems:[{line,why}]}.
// pos is the open position, or null when flat. A problem is a line that fails a rule, not a guess.
// pos may also be a list: the coins of a book that holds up to PAPER.hold at once. Then buys and sells are matched by coin.
export function audit(log,pos=null){
  if(Array.isArray(pos)&&pos.length<2&&inPairs(log)===log)pos=pos[0]??null; // one coin at a time: the check below
  if(Array.isArray(pos))return auditMany(log,pos);
  const problems=[];
  const lines=Array.isArray(log)?log:[];
  let open=null,lastTime=0,stopped=false;
  lines.forEach((f,i)=>{
    const n=i+1;
    if(f?.mode!=='paper')return; // the auditor reads the paper book; real fills are out of scope
    if(stopped)return; // one bad line already ended the check: do not invent problems after it
    if(!ok(f)){problems.push({line:n,why:'missing a full journal line (time, coin, qty, price, fee, reason)'});stopped=true;return;}
    if(f.side!=='buy'&&f.side!=='sell'){problems.push({line:n,why:'side is not buy or sell'});stopped=true;return;}
    if(f.time<lastTime)problems.push({line:n,why:'time goes backwards'});
    lastTime=f.time;
    if(f.side==='buy'){
      if(open)problems.push({line:n,why:'a buy while a position is already open (two buys in a row)'});
      open={mint:f.mint,qty:f.qty,price:f.price,time:f.time};
      return;
    }
    if(!open){problems.push({line:n,why:'a sell with no open buy'});stopped=true;return;}
    if(f.mint!==open.mint)problems.push({line:n,why:'sell is for a different coin than the open buy'});
    if(f.qty!==open.qty)problems.push({line:n,why:'sell size does not match the open buy'});
    open=null;
  });
  if(stopped)return {ok:false,lines:lines.length,problems};
  if(open&&!pos)problems.push({line:lines.length,why:'the journal has an open buy but no position is open'});
  if(!open&&pos)problems.push({line:lines.length,why:'a position is open but the journal shows no open buy'});
  if(open&&pos&&(pos.mint!==open.mint||wholeQty(pos)!==open.qty))problems.push({line:lines.length,why:'the open position does not match the journal'});
  return {ok:!problems.length,lines:lines.length,problems};
}

function auditMany(log,held){
  const problems=[],lines=Array.isArray(log)?log:[],open=new Map();let last=0;
  const done=()=>({ok:!problems.length,lines:lines.length,problems});
  for(const [i,f] of lines.entries()){
    if(f?.mode!=='paper')continue;
    const bad=why=>problems.push({line:i+1,why});
    if(!ok(f)){bad('missing a full journal line (time, coin, qty, price, fee, reason)');return done();}
    if(f.side!=='buy'&&f.side!=='sell'){bad('side is not buy or sell');return done();}
    if(f.time<last)bad('time goes backwards');
    last=f.time;
    if(f.side==='buy'){
      if(open.has(f.mint))bad('a buy of a coin that is already open');
      else if(open.size>=PAPER.hold)bad('a buy while '+PAPER.hold+' coins are already open');
      open.set(f.mint,f.qty);continue;
    }
    if(!open.has(f.mint)){bad('a sell with no open buy');return done();}
    if(open.get(f.mint)!==f.qty)bad('sell size does not match the open buy');
    open.delete(f.mint);
  }
  const end=why=>problems.push({line:lines.length,why});
  if(held.length!==open.size)end(open.size+' coin(s) open in the journal, but the book holds '+held.length);
  for(const p of held)if(open.get(p.mint)!==wholeQty(p)){end('an open position does not match the journal');break;}
  return done();
}
// One line for the desk. Nothing invented: a dash when there is no journal yet.
export function auditLine(a){
  if(!a)return 'Audit: -';
  if(!a.ok)return `Audit: ${a.problems.length} problem(s) — ${a.problems.slice(0,3).map(p=>`line ${p.line}: ${p.why}`).join('; ')}`;
  if(!a.lines)return 'Audit: - (no journal yet)';
  if(a.ok)return `Audit: clean (${a.lines} lines, every close has a full journal line)`;
  return `Audit: ${a.problems.length} problem(s) — ${a.problems.slice(0,3).map(p=>`line ${p.line}: ${p.why}`).join('; ')}`;
}
