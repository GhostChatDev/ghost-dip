// The rules of Ghost Dip, the practice account: the size of the coin is the target, $11k to $500k, with no limit on the liquidity (the owner's choice of 2026-12-25), and it buys a sudden jump.
// Why a jump: in 90 minutes of recorded prices (448 coins) every other rule lost clearly after costs. This one is not proven either. Only numbers, in a file of their own, so every part can read them.
import {PAPER} from './strategy.mjs';
// dayLossUsd: with $2 it would stop after two or three losses and show nothing.
export const WIDE=Object.freeze({...PAPER,capMin:11000,capMax:500000,exitCap:1e9,takeProfitPct:8,stopLossPct:8,timeMs:300000,dayLossUsd:10});
export const SIZE_SAY='$'+WIDE.capMin/1000+'k to $'+WIDE.capMax/1000+'k';
export const JUMP=15,JUMP_MS=120000; // up this many percent against the lowest price of the last 2 minutes
export const TRADERS=20; // different wallets that bought or sold in the last 5 minutes
