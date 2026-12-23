// Extra paper books that test other exits on the same live data. Paper only: nothing here reads a wallet or sends an order.
// When the paper book buys, every free test book makes the same buy at the same moment and price, with its own cash (scanBoth in
// engine.mjs). After that it sells by its own take profit and stop. So the books differ only in their exits, and they need no AI
// call and no quote of their own. The settings are fixed: no code reads the results back to change them.
import {RULES,scan,rollover} from './strategy.mjs';
import {shadowBook,exitFromTrade} from './engine.mjs';

const set=(name,takeProfitPct,stopLossPct)=>Object.freeze({name,rules:Object.freeze({...RULES,takeProfitPct,stopLossPct}),
  lossUsd:10}); // down this much today: no new buy in this book until tomorrow (UTC)
export const TEST_BOOKS=Object.freeze([set('+30/-10',30,10),set('+40/-12',40,12),set('+80/-20',80,20)]);

// The saved test books, ready for scanBoth. A state without them gets them once, with the paper book's money. `since` and `aiFrom`
// are when they began and the all-time AI cost at that moment, so all books can be compared over the same time.
export function testBooks(state,aiTotal){
  if(!state.tests)state.tests={since:Date.now(),aiFrom:aiTotal,books:{}};
  return TEST_BOOKS.map(t=>({...t,book:state.tests.books[t.name]??=shadowBook(state.paper)}));
}
// Every trade of a coin: each test book that holds it checks its own exits. Returns true when one of them sold.
// The day is checked first, so a loss just after midnight UTC counts toward the new day's $10.
export async function exitTests(tests,feed,mint,running){
  let sold=false;
  for(const {book,rules} of tests)try{rollover(book);if(await exitFromTrade(book,feed,mint,running,rules,true))sold=true;}catch{} // the next scan retries
  return sold;
}
// Coins held by the other paper books (rules only and the test books), each once, without the paper book's own coin.
export const otherCoins=state=>[...new Set([state.rules,...Object.values(state.tests?.books??{})].map(b=>b?.pos?.mint)
  .filter(m=>m&&m!==state.paper.pos?.mint))];
// DEX Screener prices for the held coins with no feed price from the last 5 seconds. A failed request keeps the last rows of
// those coins; a row older than 12 seconds is never traded on (valid() in strategy.mjs). A coin that needs no backup price keeps none.
export async function backupPrices(coins,feed,last,ask=mints=>scan(mints,fetch,true)){
  const need=coins.filter(m=>!(Date.now()-feed?.quote(m)?.priceAt<=5000));
  if(!need.length)return [];
  try{return await ask(need);}catch{return last.filter(r=>need.includes(r.mint));}
}
