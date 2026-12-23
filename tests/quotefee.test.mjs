// Is the pool fee already inside a Jupiter quote? Yes. Measured on 2026-12-23 with GET /swap/v2/order, no wallet, no key:
// 0.001 SOL into a Pump.fun coin and the coins straight back. A trade this small does not move the price, so all that is missing is fees.
import test from 'node:test';
import assert from 'node:assert/strict';
import {book,step,jupQuote,POOL_FEE} from '../strategy.mjs';
import {booksPaper} from '../books.mjs';

const mint='A6oCikTJ68oeD9WwBSqmjy17noRHV1nxLuczCcz7pump';
// The real answers. feeBps is Jupiter's own fee (0.1%); the pool fee has no field, so only the amounts can show it.
const REAL={buy:{inAmount:'1000000',outAmount:'4470908231',feeBps:10,router:'metis'},sell:{inAmount:'4470908231',outAmount:'973113',feeBps:10,router:'metis'}};
// The same round trip on other coins, both legs on the Pump.fun curve: SOL back for 1000000 sent, to 0.01%.
const OTHERS=[973300,973000];

test('Q1. proof: a real round trip loses two pool fees, so the quote is already after the pool fee',()=>{
  const keep=(1-POOL_FEE)**2*(1-0.001)**2; // two pool fees of 1.25% and two Jupiter fees of 0.1%
  for(const back of [Number(REAL.sell.outAmount),...OTHERS])
    assert.ok(Math.abs(back/1e6-keep)<0.0005,(back/1e4).toFixed(2)+'% came back, fees inside the quote predict '+(keep*100).toFixed(2)+'%');
  assert.ok(1-Number(REAL.sell.outAmount)/1e6>0.02,'with the pool fee outside the quote, about 99.8% would have come back');
});

const row=price=>({mint,cap:10000,price,native:price/60,at:Date.now(),priceAt:Date.now(),buys:30,sells:5,change:20,volume:5000});
async function buy(quotes){
  const b=book(55);let q=row(0.99e-5);
  const go=()=>step(b,[q],async()=>true,async()=>q,()=>true,null,true,quotes?{quotes}:{});
  await go();q=row(1e-5);assert.equal(await go(),'Buy: rising momentum');return b;
}
const quoted=async()=>({buy:{price:1.02e-5},sell:{price:0.98e-5}});

test('Q2. a quoted buy pays the pool fee once: it is in the price, so only 1% and $0.02 are added',async()=>{
  const b=await buy(quoted),f=b.log[0];
  assert.equal(f.price,1.02e-5);
  assert.ok(Math.abs(f.fee-(5*0.01+0.02))<1e-9,'fee is '+f.fee);
  assert.ok(Math.abs(f.qty*f.price+f.fee-5)<1e-9,'the stake is still $5 in all');
  assert.equal(b.cash,50);assert.equal(booksPaper(b,55).ok,true);
});
test('Q3. a buy with no quote (replay) uses a market price, so it still pays the whole 2.25%, 1% slippage and $0.02',async()=>{
  const f=(await buy(null)).log[0];
  assert.ok(Math.abs(f.fee-(5*0.0225+0.02))<1e-9);assert.ok(Math.abs(f.price-1.01e-5)<1e-15);
});
test('Q4. a sale is never priced from a quote, so it still pays the whole fee, also when the buy was quoted',async()=>{
  const b=await buy(quoted),q=row(1.5e-5);
  assert.equal(await step(b,[q],async()=>true,async()=>q,()=>true),'Sell: profit');
  const f=b.log[1];
  assert.ok(Math.abs(f.price-1.5e-5*0.99)<1e-15);assert.ok(Math.abs(f.fee-(f.price*f.qty*0.0225+0.02))<1e-9);
});
test('Q5. the quote the bot asks for is the one measured here: the price comes from outAmount',async()=>{
  const api=async url=>{const u=new URL(url);return {ok:true,json:async()=>u.searchParams.get('outputMint')===mint?REAL.buy:REAL.sell};};
  const q=await jupQuote({mint,usd:0.06,solUsd:60,api});
  assert.ok(Math.abs(q.buy.price-0.06/4470.908231)<1e-15);
  assert.ok(Math.abs(q.sell.price/q.buy.price-0.973113)<1e-9);
});
