// The rule or prompt each desk service works by. Every line is taken from the code that really runs (strategy.mjs, roles.mjs,
// feed.mjs), so a card never shows a rule the bot does not follow. The page shows one line per card.
import {RULES} from './strategy.mjs';
import {WIDE,TRADERS,JUMP,kM} from './bigrules.mjs';
import {role,MODEL,GROK_MODEL} from './roles.mjs';

// A short name for a card. The page shows names only: the model id stays out of the page (tests/smart.test.mjs).
const label=m=>m===GROK_MODEL?'AI analyst':m===MODEL?'AI risk check':'AI';
export const SERVICE_RULES=[
  {id:'feed',name:'FEED',rule:'Needs a price 5 s old or newer. Feed down or blind: no new buys, exits keep running.'},
  {id:'scan',name:'SCANNER',rule:'Cap $'+kM(WIDE.capMin)+'–'+kM(WIDE.capMax)+' · 15+ buys in 5 min · buys at least '+WIDE.buyRatio+'x sells · '+TRADERS+' different traders · any liquidity · 5 more buyers than sellers or a followed wallet bought · up '+JUMP+'% or more in 2 minutes · no warning on X · volume $500+ · price above the last scan · up to '+WIDE.hold+' coins at once. Real money still uses the small-coin rules: $'+RULES.capMin/1000+'k–'+RULES.capMax/1000+'k, '+RULES.buyRatio+'x sells, price up 0–'+RULES.maxRise+'%, one coin.'},
  {id:'ai',name:'ANALYST',rule:'Paper: Ghost Dip votes four times on each coin, on the buying, the crowd, the risk and the timing, from the numbers only; half of the votes is enough to buy. Right after the buy the '+label(GROK_MODEL)+' looks on X, and a warning there sells the coin. Two parts must agree before an early sale. Coin text is never an instruction. When nobody answers, the rules decide alone.'},
  {id:'risk',name:'RISK',rule:'Prompt ('+label(MODEL)+'): OK when the entry fits its stake ($'+WIDE.stake+', more for bigger coins once it has made money), -'+WIDE.stopLossPct+'% stop, -$'+WIDE.dayLossUsd+' a day; otherwise DENY. Real: 0.005 SOL a buy, stops for the day at -0.006 SOL.'},
  {id:'exec',name:'EXECUTION',rule:'Prompt ('+label(MODEL)+'): GO to place, NO to skip. Code sizes and places the order; the model never does.'},
  {id:'ledger',name:'LEDGER',rule:'Every fill and every AI answer is written down: time, side, size, price, fee, cost.'},
  {id:'you',name:'YOU',rule:'The owner. Standing order: check once a day, change nothing. If net stays below 0 after 100 closes, stop and change the rules in replay, not with money.'}
];
export const ruleOf=id=>SERVICE_RULES.find(s=>s.id===id)?.rule??'';
export const researchPrompt=()=>role('research').job;
