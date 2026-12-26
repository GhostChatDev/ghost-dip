// Extra paper books that test other exits on the same live data. Paper only: nothing here reads a wallet or sends an order.
// When the paper book buys, every free test book makes the same buy at the same moment and price, with its own cash (scanBoth in
// engine.mjs). After that it sells by its own take profit and stop. So the books differ only in their exits, and they need no AI
// call and no quote of their own. They hold 2 hours at most. The settings are fixed: no code reads the results back to change them.
import {scan} from './strategy.mjs';
import {WIDE} from './bigrules.mjs';
import {heldMints,inPairs} from './held.mjs';
import {shadowBook,exitFromTrade} from './engine.mjs';

const set=(name,takeProfitPct,stopLossPct)=>Object.freeze({name,rules:Object.freeze({...WIDE,takeProfitPct,tp2Pct:null,stopLossPct,timeMs:7200000}), // one target: these books show other exits
  lossUsd:10}); // down this much today: no new buy in this book until tomorrow (UTC)
export const TEST_BOOKS=Object.freeze([set('+30/-10',30,10),set('+40/-12',40,12),set('+80/-20',80,20)]);

// The saved test books, ready for scanBoth. A state without them gets them once, with the paper book's money. `since` and `aiFrom`
// are when they began and the all-time AI cost at that moment, so all books can be compared over the same time.
export function testBooks(state,aiTotal){
  if(!state.tests)state.tests={since:Date.now(),aiFrom:aiTotal,books:{}};
  return TEST_BOOKS.map(t=>({...t,book:state.tests.books[t.name]??=shadowBook(state.paper)}));
}
// Every trade of a coin: each test book that holds it checks its own exits. Returns true when one of them sold.
export async function exitTests(tests,feed,mint,running){
  let sold=false;
  for(const {book,rules} of tests)try{if(await exitFromTrade(book,feed,mint,running,rules,true))sold=true;}catch{} // the next scan retries
  return sold;
}
// The coins of a second practice account are not here: market.mjs has their prices.
// Every coin a paper book holds, each once, without the paper book's first coin (that one has a watch slot of its own). The paper book's
// own second and third coin come first.
export const otherCoins=state=>[...new Set([state.paper,state.rules,...Object.values(state.tests?.books??{})].flatMap(b=>heldMints(b)))]
  .filter(m=>m!==state.paper.pos?.mint);
// DEX Screener prices for the held coins with no feed price from the last 5 seconds. A failed request keeps the last rows of
// those coins; a row older than 12 seconds is never traded on (valid() in strategy.mjs). A coin that needs no backup price keeps none.
export async function backupPrices(coins,feed,last,ask=mints=>scan(mints,fetch,true)){
  const need=coins.filter(m=>!(Date.now()-feed?.quote(m)?.priceAt<=5000));
  if(!need.length)return [];
  try{return await ask(need);}catch{return last.filter(r=>need.includes(r.mint));}
}
// The table on the desk: one row per book, first the paper book (its own settings), then the test books. Only trades bought since the
// test books began count, so all rows cover the same time. Every book follows the same AI answers, so each row carries the whole AI cost
// since then (it was paid once). drop = the biggest fall of the settled profit from its highest point. Shown only: nothing reads it back.
export function booksTable(state,aiTotal){
  const {since,aiFrom,books}=state.tests,aiCost=aiTotal-aiFrom,r6=n=>Number(n.toFixed(6));
  const row=(name,b,main)=>{
    let buy=null,net=0,closed=0,wins=0,peak=0,drop=0;
    for(const f of inPairs(b.log)){
      if(f.side==='buy'){buy=f.time>=since?f:null;continue;}
      if(!buy)continue;
      const n=f.price*f.qty-f.fee-buy.price*buy.qty-buy.fee;buy=null;
      net+=n;closed++;if(n>0)wins++;peak=Math.max(peak,net);drop=Math.max(drop,peak-net);
    }
    return {name,main,closed,wins,net:r6(net),netAfterAi:r6(net-aiCost),drop:r6(drop)};
  };
  return {since,aiCost:r6(aiCost),rows:[row('+'+WIDE.takeProfitPct+'/-'+WIDE.stopLossPct,state.paper,true),...TEST_BOOKS.map(t=>row(t.name,books[t.name],false))]};
}
