// The rules of Ghost Dip, the practice account: the size of the coin is the target, $8k to $500k (the owner's choice of 2026-12-26; it was $11k up), with no limit on the liquidity, and it buys a sudden jump.
// Why a jump: in 90 minutes of recorded prices (448 coins) every other rule lost clearly after costs. This one is not proven either. Only numbers, in a file of their own, so every part can read them.
import {PAPER} from './strategy.mjs';
// dayLossUsd: with $2 it would stop after two or three losses and show nothing.
// The owner's choice (2026-12-25): 10 SOL of practice money, 1 SOL a trade, 2 trades open at once, and no more buys after losing 1 SOL in a day.
// In dollars at what 1 SOL was worth that day. dayGainUsd: the paper books stop buying after a day this good, so a bad price cannot run on. Paper only.
export const SOL_USD=61,PRACTICE_USD=10*SOL_USD;
export const WIDE=Object.freeze({...PAPER,capMin:8000,capMax:500000,exitCap:1e9,takeProfitPct:8,stopLossPct:8,timeMs:300000,stake:SOL_USD,stakePct:1,hold:2,dayLossUsd:SOL_USD,dayGainUsd:2*PRACTICE_USD});
export const SIZE_SAY='$'+WIDE.capMin/1000+'k to $'+WIDE.capMax/1000+'k';
export const JUMP=15,JUMP_MS=120000; // up this many percent against the lowest price of the last 2 minutes
export const TRADERS=20; // different wallets that bought or sold in the last 5 minutes
