// paper-report.mjs: the daily paper report. It reads the saved paper journal (state.json -> paper.log) and prints what the
// bot's own exit rules did: closed trades, wins, losses, net after fees, per exit reason and per UTC day.
// Paper only: rows that are not paper (the real SOL book and the USDC bot book) are ignored and counted, never mixed in.
// Pure code: no network, no wallet, no key, and it never writes anything. It prints no coin address, no wallet and no signature.
// A broken line is reported as a problem; nothing is guessed and nothing is repaired.
import {PAPER} from './strategy.mjs';
import fs from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';

const num=x=>Number.isFinite(x)&&x>=0;
const dayOf=t=>new Date(t).toISOString().slice(0,10);
const blank=()=>({closes:0,wins:0,losses:0,net:0,fees:0});
const add=(g,net,fees)=>{g.closes++;if(net>0)g.wins++;else if(net<0)g.losses++;g.net+=net;g.fees+=fees;};
const round=g=>({closes:g.closes,wins:g.wins,losses:g.losses,net:Number(g.net.toFixed(6)),fees:Number(g.fees.toFixed(6))});
const usd=n=>(n<0?'-$':'+$')+Math.abs(n).toFixed(2);

// log: the paper journal rows, as strategy.mjs writes them: {time, mode:'paper', side, mint, qty, price, fee, reason}.
// A close is a sell paired with the open buy before it. The close belongs to the sell's reason and the sell's UTC day.
export function paperReport(log){
  const rows=Array.isArray(log)?log:[];
  const total=blank(),byReason=new Map(),byDay=new Map(),problems=[];
  const buys=new Map();let ignored=0; // coin -> its open buy; the paper book holds up to PAPER.hold coins
  rows.forEach((f,i)=>{
    const line=i+1;
    if(f?.mode!=='paper'){ignored++;return;} // the real SOL book and the USDC bot book are not paper
    if(!num(f.time)||f.time<=0||!num(f.qty)||f.qty<=0||!num(f.price)||f.price<=0||!num(f.fee)||typeof f.mint!=='string'||!f.mint){
      // Say which field is wrong, so a row that stores time as a date string is not a silent empty report.
      const bad=typeof f?.time==='string'?'time is a string, not a number of milliseconds'
        :!num(f?.time)||!(f.time>0)?'time is not a positive number'
        :!num(f?.qty)||!(f.qty>0)?'qty is not a positive number'
        :!num(f?.price)||!(f.price>0)?'price is not a positive number'
        :!num(f?.fee)?'fee is not a number of 0 or more'
        :'the coin (mint) is missing';
      problems.push(`line ${line}: not a full journal line (${bad})`);buys.clear();return;
    }
    if(f.side==='buy'){
      if(buys.has(f.mint)||buys.size>=PAPER.hold){problems.push(`line ${line}: a buy while a position is already open`);return;}
      buys.set(f.mint,{mint:f.mint,qty:f.qty,cost:f.qty*f.price+f.fee,fee:f.fee});return;
    }
    if(f.side!=='sell'){problems.push(`line ${line}: side is not buy or sell`);return;}
    if(!buys.size){problems.push(`line ${line}: a sell with no open buy`);return;}
    // A close is the whole position of the same coin (strategy.mjs paper(): a sell is always b.pos.qty of b.pos.mint).
    // A sell of another coin, or of another size, is not that close: it is reported and the open buy is dropped, never netted.
    const open=buys.get(f.mint);
    if(!open){problems.push(`line ${line}: the sell is for a different coin than the open buy`);buys.clear();return;}
    if(f.qty!==open.qty){problems.push(`line ${line}: the sell size does not match the open buy`);buys.delete(f.mint);return;}
    const net=f.qty*f.price-f.fee-open.cost,reason=typeof f.reason==='string'&&f.reason?f.reason:'(no reason)',day=dayOf(f.time);
    add(total,net,open.fee+f.fee);
    if(!byReason.has(reason))byReason.set(reason,blank());
    add(byReason.get(reason),net,open.fee+f.fee);
    if(!byDay.has(day))byDay.set(day,blank());
    add(byDay.get(day),net,open.fee+f.fee);
    buys.delete(f.mint);
  });
  return {
    total:round(total),
    byReason:[...byReason].map(([reason,g])=>({reason,...round(g)})).sort((a,b)=>b.closes-a.closes||a.reason.localeCompare(b.reason)),
    byDay:[...byDay].map(([day,g])=>({day,...round(g)})).sort((a,b)=>a.day.localeCompare(b.day)),
    ignored,open:buys.size>0,problems
  };
}

// One line per group. Nothing invented: an empty journal says so.
const row=(name,g)=>`  ${name}: closes ${g.closes} · wins ${g.wins} · losses ${g.losses} · net after fees ${usd(g.net)} · fees ${usd(g.fees)}`;
export function formatReport(r){
  const lines=['Paper report · paper journal only · no network · nothing written'];
  if(!r.total.closes)lines.push('No closed paper trades yet.');
  else{
    lines.push(row('All',r.total));
    lines.push('By exit reason:');
    for(const g of r.byReason)lines.push(row(g.reason,g));
    lines.push('By UTC day:');
    for(const g of r.byDay)lines.push(row(g.day,g));
  }
  if(r.open)lines.push('A buy is still open: it is not a closed trade and is not counted.');
  if(r.ignored)lines.push(`Rows that are not paper (real or bot book): ${r.ignored} ignored.`);
  for(const p of r.problems)lines.push('Problem: '+p);
  return lines.join('\n');
}

// Reads the saved worker state. Returns {log} or {error}. It never writes and never looks outside the one file.
export function readJournal(file){
  let raw;
  try{raw=fs.readFileSync(file,'utf8');}catch{return {error:'No saved state at '+file+'. Run the paper bot first (node runner.mjs --desk).'};}
  let state;
  try{state=JSON.parse(raw);}catch{return {error:'The saved state at '+file+' is not valid JSON. Nothing was read.'};}
  const log=state?.paper?.log;
  if(!Array.isArray(log))return {error:'The saved state at '+file+' has no paper journal (paper.log). Nothing was read.'};
  return {log};
}

function main(argv){
  const i=argv.indexOf('--file'),file=i>=0&&argv[i+1]?argv[i+1]:join(process.env.GHOST_DATA_DIR||join(homedir(),'.ghost-pump'),'state.json');
  const got=readJournal(file);
  if(got.error){console.error(got.error);process.exitCode=1;return;}
  console.log(formatReport(paperReport(got.log)));
}
if(import.meta.url===new URL('file://'+process.argv[1]).href)main(process.argv.slice(2));
