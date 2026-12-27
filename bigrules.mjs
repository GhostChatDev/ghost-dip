// The rules of Ghost Dip, the practice account: the size of the coin is the target, $5k to $1M (the owner's choice of 2026-12-26; it was $11k up, then $8k up), with no limit on the liquidity, and it buys a sudden jump.
// Why a jump: in 90 minutes of recorded prices (448 coins) every other rule lost clearly after costs. This one is not proven either. Only numbers, in a file of their own, so every part can read them.
import {PAPER} from './strategy.mjs';
// dayLossUsd: with $2 it would stop after two or three losses and show nothing.
// The owner's choice (2026-12-25): 10 SOL of practice money, 1 SOL a trade, 2 trades open at once, and no more buys after losing 1 SOL in a day.
// In dollars at what 1 SOL was worth that day. dayGainUsd: the paper books stop buying after a day this good, so a bad price cannot run on. Paper only.
// Two targets (2026-12-26): takeProfitPct = TP1, half is sold; tp2Pct = TP2, the rest (strategy.mjs paperReason). Only a coin bigger than
// splitOver when bought: a smaller one is sold all at once at takeProfitPct, as the owner chose (small coins jump suddenly). minBuy: 1 SOL is the smallest buy.
// chase: a price that keeps rising does not block a buy, it is the signal (the owner's choice). A falling one still does.
// smallFair: a coin up to splitOver may lose 7% from buy to sell back, so that it can be bought early (the owner's choice). Above it, 3%.
export const SOL_USD=61,PRACTICE_USD=10*SOL_USD;
export const WIDE=Object.freeze({...PAPER,capMin:5000,capMax:1e6,exitCap:1e9,takeProfitPct:8,tp2Pct:16,splitOver:60000,stopLossPct:8,timeMs:300000,stake:SOL_USD,stakePct:1,minBuy:SOL_USD,chase:true,smallFair:.93,pauseAfterStops:3,hold:2,dayLossUsd:SOL_USD,dayGainUsd:2*PRACTICE_USD});
// Bigger buys only once it has made money: after `after` finished trades with these rules and a profit in total (wide.mjs proven). sizes =
// [above this market cap, this much a buy], the biggest first. Under the smallest of them a buy stays 1 SOL.
export const GROW=Object.freeze({after:50,sizes:Object.freeze([Object.freeze([250000,3*SOL_USD]),Object.freeze([60000,2*SOL_USD])])});
export const GROWN=Object.freeze({...WIDE,bigger:GROW.sizes});
export const kM=n=>n>=1e6?n/1e6+'M':n/1000+'k'; // a market cap in short: 5k, 1M
export const SIZE_SAY='$'+kM(WIDE.capMin)+' to $'+kM(WIDE.capMax);
export const JUMP=15,JUMP_MS=120000; // up this many percent against the lowest price of the last 2 minutes
export const TRADERS=20; // different wallets that bought or sold in the last 5 minutes
