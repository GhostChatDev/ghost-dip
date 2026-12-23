// Pump trades read straight from a Solana logsNotification. No getTransaction, no network: pure parsing.
// A Pump TradeEvent is printed as a log line "Program data: <base64>". Layout from the official Pump IDL
// (https://github.com/pump-fun/pump-public-docs/blob/main/idl/pump.json, event TradeEvent, read 2026-12-21):
//   0..8 discriminator bddb7fd34ee661ee | 8 mint (32) | 40 sol_amount u64 | 48 token_amount u64 | 56 is_buy (1)
//   57 user (32) | 89 timestamp i64 | 97 virtual_sol_reserves u64 | 105 virtual_token_reserves u64 (little-endian)
// SOL has 9 decimals, Pump tokens have 6. Fields after byte 113 (fees, creator, ...) are not needed and not read.
export const PUMP_ID='6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P';
export const TRADE_DISC='bddb7fd34ee661ee';
const ALPHA='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const MIN_LEN=113;

export function b58encode(buf){
  let n=0n;for(const b of buf)n=n*256n+BigInt(b);
  let s='';while(n>0n){s=ALPHA[Number(n%58n)]+s;n/=58n;}
  let z=0;while(z<buf.length&&buf[z]===0)z++;
  return '1'.repeat(z)+s;
}
export function b58decode(str){
  let n=0n;
  for(const c of str){const i=ALPHA.indexOf(c);if(i<0)throw Error('bad base58');n=n*58n+BigInt(i);}
  const out=[];while(n>0n){out.unshift(Number(n&255n));n>>=8n;}
  let z=0;while(z<str.length&&str[z]==='1')z++;
  return Buffer.from([...Array(z).fill(0),...out]);
}

// One base64 "Program data" value. Returns a trade, or {refused:reason}. Reasons: 'not a trade event' | 'bad data'.
export function parseTradeEvent(b64,now=Date.now()){
  let b;
  try{b=Buffer.from(String(b64),'base64');}catch{return {refused:'not a trade event'};}
  if(b.length<8||b.subarray(0,8).toString('hex')!==TRADE_DISC)return {refused:'not a trade event'};
  if(b.length<MIN_LEN||b[56]>1)return {refused:'bad data'};
  const solRaw=b.readBigUInt64LE(40),tokRaw=b.readBigUInt64LE(48),ts=Number(b.readBigInt64LE(89))*1000;
  const sol=Number(solRaw)/1e9,tokens=Number(tokRaw)/1e6;
  if(!(sol>0)||!(tokens>0)||!Number.isFinite(sol/tokens)||!(ts>0))return {refused:'bad data'};
  // The event's own block time is the trade time. A time in the future is clamped to now (clocks differ by a second or two).
  return {mint:b58encode(b.subarray(8,40)),wallet:b58encode(b.subarray(57,89)),side:b[56]?'buy':'sell',sol,tokens,price:sol/tokens,time:Math.min(ts,now),
    reserve:Number(b.readBigUInt64LE(105))/1e6}; // virtual token reserves left after this trade
}

// All trades in one transaction's logs. Only "Program data" lines printed BY the Pump program itself count: the log stack
// (invoke / success / failed lines) says which program printed each line. The mint is the one inside the event. Each trade is
// keyed by signature + the position of its log line, so two trades in one transaction never collide and a repeat is a duplicate.
export function parseLogs(logs,sig,now=Date.now()){
  const trades=[],refused=[],stack=[];
  if(!Array.isArray(logs))return {trades,refused};
  logs.forEach((line,i)=>{
    if(typeof line!=='string')return;
    // Program ids are base58, 32 to 44 characters: "Program log: success" is a message, not the end of a program.
    const m=/^Program ([1-9A-HJ-NP-Za-km-z]{32,44}) invoke \[\d+\]$/.exec(line);
    if(m){stack.push(m[1]);return;}
    if(/^Program [1-9A-HJ-NP-Za-km-z]{32,44} (success|failed.*)$/.test(line)){stack.pop();return;}
    if(!line.startsWith('Program data: '))return;
    const e=parseTradeEvent(line.slice(14),now);
    if(e.refused){if(e.refused==='bad data')refused.push('bad data');return;} // other Pump events are not trades
    if(stack[stack.length-1]!==PUMP_ID){refused.push('trade event printed by another program');return;}
    trades.push({sig:sig+':'+i,...e});
  });
  return {trades,refused};
}
