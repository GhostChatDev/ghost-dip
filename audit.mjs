// The reviewer seat. "You review. You never edit. You trust nothing." (the trading-desk posts the owner sent.)
// Pure code: it reads the paper journal and the open position and says what does not add up. It never changes the
// journal, never places or sizes an order, and never calls the network. A broken line is reported, never guessed.

const ok=(f)=>f&&typeof f==='object'&&Number.isFinite(f.time)&&f.time>0
  &&Number.isFinite(f.qty)&&f.qty>0&&Number.isFinite(f.price)&&f.price>0
  &&Number.isFinite(f.fee)&&f.fee>=0&&typeof f.mint==='string'&&f.mint.length>0
  &&typeof f.reason==='string'&&f.reason.length>0;

// One check. Returns {ok, lines, problems:[{line,why}]}.
// pos is the open position, or null when flat. A problem is a line that fails a rule, not a guess.
export function audit(log,pos=null){
  const problems=[];
  const lines=Array.isArray(log)?log:[];
  let open=null,lastTime=0;
  lines.forEach((f,i)=>{
    const n=i+1;
    if(f?.mode!=='paper')return; // the auditor reads the paper book; real fills are out of scope
    if(!ok(f)){problems.push({line:n,why:'missing a full journal line (time, coin, qty, price, fee, reason)'});open=null;return;}
    if(f.side!=='buy'&&f.side!=='sell'){problems.push({line:n,why:'side is not buy or sell'});return;}
    if(f.time<lastTime)problems.push({line:n,why:'time goes backwards'});
    lastTime=f.time;
    if(f.side==='buy'){
      if(open)problems.push({line:n,why:'a buy while a position is already open (two buys in a row)'});
      open={mint:f.mint,qty:f.qty,price:f.price,time:f.time};
      return;
    }
    if(!open){problems.push({line:n,why:'a sell with no open buy'});return;}
    if(f.mint!==open.mint)problems.push({line:n,why:'sell is for a different coin than the open buy'});
    if(f.qty!==open.qty)problems.push({line:n,why:'sell size does not match the open buy'});
    open=null;
  });
  if(open&&!pos)problems.push({line:lines.length,why:'the journal has an open buy but no position is open'});
  if(!open&&pos)problems.push({line:lines.length,why:'a position is open but the journal shows no open buy'});
  if(open&&pos&&(pos.mint!==open.mint||pos.qty!==open.qty))problems.push({line:lines.length,why:'the open position does not match the journal'});
  return {ok:!problems.length,lines:lines.length,problems};
}

// One line for the desk. Nothing invented: a dash when there is no journal yet.
export function auditLine(a){
  if(!a)return 'Audit: -';
  if(!a.lines)return 'Audit: - (no journal yet)';
  if(a.ok)return `Audit: clean (${a.lines} lines, every close has a full journal line)`;
  return `Audit: ${a.problems.length} problem(s) — ${a.problems.slice(0,3).map(p=>`line ${p.line}: ${p.why}`).join('; ')}`;
}
