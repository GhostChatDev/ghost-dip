// The rules of the practice accounts: bigger coins (the owner's choice of 2026-12-25). Only numbers, in a file of their own, so every part can read them.
import {PAPER} from './strategy.mjs';
// dayLossUsd: with $2 it would stop after two or three losses and show nothing.
export const WIDE=Object.freeze({...PAPER,capMin:60000,capMax:300000,exitCap:1e9,takeProfitPct:15,stopLossPct:8,timeMs:7200000,dayLossUsd:10});
export const TRADERS=20; // different wallets that bought or sold in the last 5 minutes
