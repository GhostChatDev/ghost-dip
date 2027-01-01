// The math of the "Follow the callers" practice. The sums are written in Rust (rust/ghostmath, built with rust/build.sh) and run here as WebAssembly:
// no package, no network, no keys. Amounts go in as the chain prints them: SOL x 1e9, coins x 1e6.
import {readFileSync} from 'node:fs';
const x=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(new URL('./ghostmath.wasm',import.meta.url)))).exports;
const numbers=()=>new Float64Array(x.memory.buffer,x.numbers_at(),x.numbers_len());
const put=b=>{if(b.length>x.bytes_len())return 0;new Uint8Array(x.memory.buffer,x.bytes_at(),b.length).set(b);return b.length;};
export const sourceSum=()=>x.source_sum()>>>0;
// One PumpSwap trade from its raw bytes, or null. sol = what the trader paid or got, all fees counted; fee = their share of it.
export function readSwap(b){const n=put(b);if(!n||!x.swap(n))return null;const [buy,coins,poolCoins,poolSol,sol,fee,hidden]=numbers();return {buy:buy===1,coins,poolCoins,poolSol,sol,fee,hidden};}
export const poolHidden=b=>{const n=put(b);return n?x.pool_hidden(n):0;};
export const coinsFor=(sol,p)=>x.buy(sol,p.coins,p.sol,p.hidden,p.fee);
// ours = the SOL our own (never sent) buy would have left in the pool
export const solFor=(coins,p,ours=0)=>x.sell(coins,p.coins,p.sol,p.hidden,p.fee,ours);
// The fee everybody pays at this size (what 1 billion coins are worth, in SOL).
export const normalFee=size=>x.fee_of(size);
// What is left of our SOL in a pool whose coins x SOL was `before` and is `now`.
export const stillThere=(ours,before,now)=>x.left_of(ours,before,now);
// bets = [{r, who, late, twin}] (null = none yet). See Verdict in lib.rs.
export function judge(bets,draws=1000){
  const l=bets.slice(-Math.floor(x.numbers_len()/4)),n=l.length,ids=new Map(),v=k=>Number.isFinite(k)?k:NaN;if(!n)return null;
  numbers().set([...l.map(b=>b.r),...l.map(b=>{if(!ids.has(b.who))ids.set(b.who,ids.size);return ids.get(b.who);}),...l.map(b=>v(b.late)),...l.map(b=>v(b.twin))]);
  x.judge_bets(n,draws);const [mean,noise,withoutBest,won,callers,late,beats]=numbers();return {n,mean,noise,withoutBest,won,callers,late,beats};
}
