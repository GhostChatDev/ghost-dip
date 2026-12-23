// Honest paper fills: a buy needs a buy quote AND a sell-back quote (Jupiter GET /swap/v2/order, no key). Fake quote API, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {book,step,jupQuote} from '../strategy.mjs';
import {decide,quotesFor} from '../engine.mjs';
import {report} from '../desk.mjs';
import {deskPage} from '../deskpage.mjs';

const SOL='So11111111111111111111111111111111111111112';
const mint='B'.repeat(44);
const coin=price=>({mint,cap:10000,price,native:price/100,at:Date.now(),fetchedAt:Date.now(),priceAge:'unknown',dex:'pumpfun',liq:9000,buys:22,sells:5,change:5,volume:800});
// SOL = $100, stake = $5 -> 0.05 SOL = 50,000,000 lamports. Pump tokens have 6 decimals.
const BUY_TOKENS='400000000000';   // 400,000 tokens for $5  -> buy price $1.25e-5
const SELL_LAMPORTS='48000000';    // selling them back gives 0.048 SOL = $4.80 -> sell price $1.2e-5
const reply=(body,ok=true)=>({ok,json:async()=>body});
// A fake quote API. `sell:false` makes the sell-back quote fail, like a coin nobody will buy back.
function fakeApi({sell=true,buy=true}={}){
  const calls=[];
  const api=async(url)=>{
    const u=new URL(url);calls.push(u);
    assert.equal(u.origin+u.pathname,'https://api.jup.ag/swap/v2/order','the quote comes from /swap/v2/order');
    assert.equal(u.searchParams.has('taker'),false,'no taker: a quote only, no transaction');
    if(u.searchParams.get('inputMint')===SOL){
      assert.equal(u.searchParams.get('outputMint'),mint);assert.equal(u.searchParams.get('amount'),'50000000');
      return buy?reply({router:'metis',inAmount:'50000000',outAmount:BUY_TOKENS,transaction:null}):reply({},false);
    }
    assert.equal(u.searchParams.get('inputMint'),mint);assert.equal(u.searchParams.get('outputMint'),SOL);
    assert.equal(u.searchParams.get('amount'),BUY_TOKENS,'we ask what the tokens we would hold sell back for');
    return sell?reply({router:'jupiterz',inAmount:BUY_TOKENS,outAmount:SELL_LAMPORTS,transaction:null}):reply({error:'no route'},false);
  };
  return {api,calls};
}
const quotesWith=(fake,solUsd=100)=>(q,usd)=>jupQuote({mint:q.mint,usd,solUsd,api:fake.api});
// Two scans: the first sees the coin at a lower price, the second sees it rising and the re-check holds.
async function twoScans(opts,b=book(55)){
  const low=coin(0.99e-5),high=coin(1e-5);
  await step(b,[low],async()=>true,async()=>low,()=>true,null,true,opts);
  const result=await step(b,[coin(1e-5)],async()=>true,async()=>coin(1e-5),()=>true,null,true,opts);
  return {b,result};
}

test('F1. jupQuote turns the two answers into a buy price and a sell price in USD per token',async()=>{
  const fake=fakeApi();
  const q=await jupQuote({mint,usd:5,solUsd:100,api:fake.api});
  assert.ok(Math.abs(q.buy.price-1.25e-5)<1e-12,'buy price '+q.buy.price);
  assert.ok(Math.abs(q.sell.price-1.2e-5)<1e-12,'sell price '+q.sell.price);
  assert.equal(q.buy.router,'metis');assert.equal(q.sell.router,'jupiterz');
  assert.equal(fake.calls.length,2);
});

test('F2. no sell quote: a good candidate is not bought, and the bot says why',async()=>{
  const fake=fakeApi({sell:false});
  const {b,result}=await twoScans({quotes:quotesWith(fake)});
  assert.equal(b.pos,null,'nothing was bought');assert.equal(b.log.length,0);assert.equal(b.cash,55);
  assert.match(result,/No buy and sell quote/);
  assert.equal(fake.calls.length,2,'both quotes were asked for');
});

test('F3. no buy quote: not bought either',async()=>{
  const {b,result}=await twoScans({quotes:quotesWith(fakeApi({buy:false}))});
  assert.equal(b.pos,null);assert.match(result,/No buy and sell quote/);
});

test('F4. no solUsd price: no quote, no buy (nothing is guessed)',async()=>{
  const {b}=await twoScans({quotes:quotesWith(fakeApi(),null)});
  assert.equal(b.pos,null);
});

test('F5. both quotes: bought at the quoted buy price, not the DEX Screener price; both quotes kept on the position',async()=>{
  const fake=fakeApi();
  const {b,result}=await twoScans({quotes:quotesWith(fake)});
  assert.equal(result,'Buy: rising momentum');
  assert.equal(b.pos.price,1.25e-5,'the fill price is the quoted buy price');
  assert.notEqual(b.pos.price,1e-5*1.01,'not the DEX Screener price with the old 1% slippage');
  assert.equal(b.log[0].price,1.25e-5);
  assert.ok(Math.abs(b.pos.quotes.buy.price-1.25e-5)<1e-12&&Math.abs(b.pos.quotes.sell.price-1.2e-5)<1e-12);
  const gross=b.pos.cost,fee=gross*0.01+0.02; // the quoted price is already after the 1.25% pool fee (tests/quotefee.test.mjs)
  assert.equal(gross,5);assert.ok(Math.abs(b.pos.qty-(gross-fee)/1.25e-5)<1e-6,'1% and $0.02 are added, the pool fee is not charged twice');
});

// The shared decide() (live paper loop and replay) with fresh-priced rows, the way the live feed gives them.
const fresh=price=>({...coin(price),priceAt:Date.now(),source:'feed'});
async function viaDecide(quotes){
  const b=book(55);
  await decide({b,feed:null,rows:[fresh(0.99e-5)],feedUp:true,quotes});
  const up=fresh(1e-5);
  const result=await decide({b,feed:null,rows:[up],feedUp:true,refresh:async()=>up,quotes});
  return {b,result};
}
test('F6. decide() applies the quote rule: no sell quote means no buy, both quotes mean the quoted fill',async()=>{
  const none=await viaDecide(quotesWith(fakeApi({sell:false})));
  assert.equal(none.b.pos,null);assert.match(none.result,/No buy and sell quote/);
  const both=await viaDecide(quotesWith(fakeApi()));
  assert.equal(both.result,'Buy: rising momentum');assert.equal(both.b.pos.price,1.25e-5);
});

test('F7. quotesFor uses the feed SOL price; with no SOL price it gives no quote, never a guess',async()=>{
  const fake=fakeApi();
  const got=await quotesFor({status:()=>({solUsd:100})},fake.api)({mint},5);
  assert.equal(got.buy.price,1.25e-5);assert.ok(got.sell.price>0);
  const calls=fake.calls.length;
  assert.equal(await quotesFor({status:()=>({solUsd:null})},fake.api)({mint},5),null);
  assert.equal(await quotesFor(null,fake.api)({mint},5),null);
  assert.equal(fake.calls.length,calls,'no SOL price: the API is not asked');
});

test('F9. a token that is not 6 decimals (quote 1000x off the price seen) is not bought, either way',async()=>{
  for(const factor of [1000,0.001]){
    const api=async url=>{
      const u=new URL(url);
      return u.searchParams.get('inputMint')===SOL?reply({router:'metis',outAmount:String(Number(BUY_TOKENS)*factor)}):reply({router:'metis',outAmount:SELL_LAMPORTS});
    };
    const {b,result}=await twoScans({quotes:(q,usd)=>jupQuote({mint:q.mint,usd,solUsd:100,api})});
    assert.equal(b.pos,null,'factor '+factor+': nothing bought');assert.equal(b.log.length,0);
    assert.match(result,/does not match the price seen/);
  }
});

test('F8. the desk shows both quotes for the open position',()=>{
  const b=book(55);
  b.pos={mint,time:Date.now(),qty:1,price:1.25e-5,cost:5,quotes:{buy:{price:1.25e-5,router:'metis'},sell:{price:1.2e-5,router:'jupiterz'}}};
  const r=report(b,[]);
  assert.equal(r.position.quotes.buy.price,1.25e-5);assert.equal(r.position.quotes.sell.price,1.2e-5);
  assert.match(deskPage,/buy quote/);assert.match(deskPage,/sell quote/);
});
