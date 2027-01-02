// Is a result more than luck? For every practice on the Desk. The average and its noise come from the Rust math (ghostmath.mjs).
import {judge} from './ghostmath.mjs';
const FEW=5;
// How many times the noise must fit beside the average, so that luck alone goes beyond it 1 time in 20 (both sides together). Few results need more.
const reach=free=>1.96+2.37/free+2.82/free**2;
const say=(avg,noise,groups)=>{const r=reach(groups-1)*noise,low=avg-r,high=avg+r;return {avg,low,high,is:low>0?'winning':high<0?'losing':'luck'};};
// results = one number for each finished bet (percent). -> {avg, low, high, is}: the true average lies roughly between low and high. null = too few to say anything.
export function sure(results){
  const l=(Array.isArray(results)?results:[]).filter(Number.isFinite);if(l.length<FEW)return null;
  const v=judge(l.map((r,i)=>({r,who:i})),0);return say(v.mean,v.noise,l.length);
}
// The same from numbers that are worked out already; groups = how many people or days the bets come from: bets of one person go up and down together.
export const sureOf=(avg,noise,groups)=>groups>=FEW&&Number.isFinite(avg)&&Number.isFinite(noise)?say(avg,noise,groups):null;
