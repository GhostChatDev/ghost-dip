//! The math of Ghost Dip's "Follow the callers" practice, built to ghostmath.wasm (rust/build.sh) and loaded by ghostmath.mjs.
//! Pure sums: no network, no clock, no keys, no orders. Two shared pages: BYTES for raw chain data in, NUMBERS for lists in and results out.

const BYTES_LEN: usize = 4096;
const NUMBERS_LEN: usize = 16384;
static mut BYTES: [u8; BYTES_LEN] = [0; BYTES_LEN];
static mut NUMBERS: [f64; NUMBERS_LEN] = [0.0; NUMBERS_LEN];

const BUY: [u8; 8] = [0x67, 0xf4, 0x52, 0x1f, 0x2c, 0xf5, 0x77, 0x77];
const SELL: [u8; 8] = [0x3e, 0x2f, 0x37, 0x0a, 0xa5, 0x03, 0xdc, 0x2a];

fn u64_at(b: &[u8], at: usize) -> Option<f64> {
    Some(u64::from_le_bytes(b.get(at..at + 8)?.try_into().ok()?) as f64)
}
/// The hidden ("virtual") SOL of a pool, signed, 16 bytes.
fn i128_at(b: &[u8], at: usize) -> Option<f64> {
    Some(i128::from_le_bytes(b.get(at..at + 16)?.try_into().ok()?) as f64)
}

/// One PumpSwap trade as the chain prints it. All amounts as printed (SOL x 1e9, coins x 1e6).
#[derive(Debug, PartialEq)]
pub struct Swap {
    pub buy: bool,
    pub coins: f64,
    pub pool_coins: f64,
    pub pool_sol: f64,
    /// SOL the trader paid (buy) or got (sell), fees counted
    pub sol: f64,
    /// share of the SOL that went to fees
    pub fee: f64,
    pub hidden: f64,
}
/// None when it is not such a trade, or does not add up. The pool is at bytes 120..152, the trader at 152..184.
pub fn read_swap(b: &[u8]) -> Option<Swap> {
    let buy = match b.get(0..8)? {
        x if x == BUY => true,
        x if x == SELL => false,
        _ => return None,
    };
    let (coins, pool_coins, pool_sol) = (u64_at(b, 16)?, u64_at(b, 48)?, u64_at(b, 56)?);
    let (gross, user) = (u64_at(b, 64)?, u64_at(b, 112)?);
    let hidden = i128_at(b, b.len().checked_sub(57)?)?;
    let at = pool_sol + hidden;
    if !(coins > 0.0 && pool_coins > 0.0 && at > 0.0 && gross > 0.0) || (buy && coins >= pool_coins) || b.len() < 241 {
        return None;
    }
    // what the formula says the coins cost (buy) or bring (sell) before fees
    let plain = if buy { at * coins / (pool_coins - coins) } else { at * coins / (pool_coins + coins) };
    let sol = if buy { gross.max(user) } else { gross.min(user) };
    let fee = if buy { sol / plain - 1.0 } else { 1.0 - sol / plain };
    if !(-0.001..0.1).contains(&fee) {
        return None;
    }
    Some(Swap { buy, coins, pool_coins, pool_sol, sol, fee: fee.max(0.0), hidden })
}

/// Coins for `sol` paid in all, fee on top of what reaches the pool.
pub fn coins_for(sol: f64, pool_coins: f64, pool_sol: f64, hidden: f64, fee: f64) -> f64 {
    let (at, x) = (pool_sol + hidden, sol / (1.0 + fee));
    if !(x > 0.0 && at > 0.0 && pool_coins > 0.0) {
        return 0.0;
    }
    pool_coins * x / (at + x)
}
/// SOL for `coins`, after the fee. A pool cannot pay out more than it really holds. Our own buy is not in the pool (it was never sent), so it is put back first:
/// `ours` = the SOL our buy would have left there. Others who bought spent the same SOL as without us; others who sold, sold the same coins, and took part of ours
/// with them. The worse of the two is counted.
pub fn sol_for(coins: f64, pool_coins: f64, pool_sol: f64, hidden: f64, fee: f64, ours: f64) -> f64 {
    let at = pool_sol + hidden;
    if !(coins > 0.0 && at > 0.0 && pool_coins > 0.0 && ours >= 0.0) {
        return 0.0;
    }
    let ours = if coins < pool_coins { ours.min(at * coins / (pool_coins - coins)) } else { ours };
    let left = pool_coins * at / (at + ours);
    ((at + ours) * coins / (left + coins)).min((pool_sol + ours).max(0.0)) * (1.0 - fee)
}

/// The fee a normal trader pays on a pump.fun coin in PumpSwap, by what 1 billion coins are worth in SOL (seen on the chain, 1 January 2027).
pub fn normal_fee(size: f64) -> f64 {
    const STEPS: [(f64, f64); 12] = [(420.0, 0.0125), (1470.0, 0.0120), (2460.0, 0.0115), (3440.0, 0.0110), (4420.0, 0.0105), (9820.0, 0.0100), (14740.0, 0.0095), (19650.0, 0.0090), (24560.0, 0.0085), (29470.0, 0.0080), (34380.0, 0.0075), (39300.0, 0.0070)];
    STEPS.iter().find(|s| size < s.0).map_or(0.0070, |s| s.1)
}
/// How much of our SOL is still in the pool. Trades keep coins x SOL the same (fees let it grow); when it fell, the pool's owner took money out, and ours went with it.
pub fn still_there(ours: f64, before: f64, now: f64) -> f64 {
    if before > 0.0 && now >= 0.0 && now < before { ours * (now / before).sqrt() } else { ours }
}

#[derive(Debug)]
pub struct Verdict {
    pub mean: f64,
    /// one standard error of the mean, all bets of one caller counted as one
    pub noise: f64,
    pub without_best: f64,
    pub won: f64,
    pub callers: f64,
    pub late: f64,
    /// share of draws in which the bets did better than the same coins bought at another moment
    pub beats: f64,
}
/// results, the caller of each (a number), the copies bought a minute later, and the twins (NaN = none).
pub fn judge(r: &[f64], who: &[f64], late: &[f64], twin: &[f64], draws: u32) -> Verdict {
    let n = r.len();
    let avg = |l: &[f64]| { let g: Vec<f64> = l.iter().copied().filter(|x| x.is_finite()).collect(); if g.is_empty() { f64::NAN } else { g.iter().sum::<f64>() / g.len() as f64 } };
    let mean = avg(r);
    let mut ids: Vec<f64> = who.to_vec();
    ids.sort_by(f64::total_cmp);
    ids.dedup();
    let g = ids.len() as f64;
    let squares: f64 = ids.iter().map(|id| { let s: f64 = (0..n).filter(|&i| who[i] == *id).map(|i| r[i] - mean).sum(); s * s }).sum();
    let noise = if n > 1 && g > 1.0 { (squares * g / (g - 1.0)).sqrt() / n as f64 } else { f64::NAN };
    let mut sorted = r.to_vec();
    sorted.sort_by(f64::total_cmp);
    let without_best = avg(&sorted[..n.saturating_sub(n.div_ceil(100))]);
    let won = r.iter().filter(|x| **x > 0.0).count() as f64 / n.max(1) as f64;
    // the gap to the twins, callers drawn again and again with replacement
    let gaps: Vec<(f64, f64)> = ids.iter().map(|id| (0..n).filter(|&i| who[i] == *id && twin[i].is_finite()).fold((0.0, 0.0), |a, i| (a.0 + r[i] - twin[i], a.1 + 1.0))).filter(|a| a.1 > 0.0).collect();
    let mut seed: u64 = 0x9e37_79b9_7f4a_7c15;
    let mut better = 0u32;
    for _ in 0..if gaps.is_empty() { 0 } else { draws } {
        let (mut sum, mut count) = (0.0, 0.0);
        for _ in 0..gaps.len() {
            seed ^= seed << 13;
            seed ^= seed >> 7;
            seed ^= seed << 17;
            let x = gaps[(seed % gaps.len() as u64) as usize];
            sum += x.0;
            count += x.1;
        }
        if sum / count > 0.0 {
            better += 1;
        }
    }
    Verdict { mean, noise, without_best, won, callers: g, late: avg(late), beats: if gaps.is_empty() { f64::NAN } else { better as f64 / draws as f64 } }
}

// ---- the doors for JavaScript ----
fn bytes(len: usize) -> &'static [u8] { unsafe { core::slice::from_raw_parts(&raw const BYTES as *const u8, len.min(BYTES_LEN)) } }
fn numbers() -> &'static mut [f64] { unsafe { core::slice::from_raw_parts_mut(&raw mut NUMBERS as *mut f64, NUMBERS_LEN) } }
#[no_mangle] pub extern "C" fn bytes_at() -> *const u8 { &raw const BYTES as *const u8 }
#[no_mangle] pub extern "C" fn bytes_len() -> usize { BYTES_LEN }
#[no_mangle] pub extern "C" fn numbers_at() -> *const f64 { &raw const NUMBERS as *const f64 }
#[no_mangle] pub extern "C" fn numbers_len() -> usize { NUMBERS_LEN }
/// A check sum of this very file: tests/callers.test.mjs holds the built program against the source.
#[no_mangle] pub extern "C" fn source_sum() -> u32 { include_bytes!("lib.rs").iter().fold(0x811c_9dc5u32, |h, b| (h ^ *b as u32).wrapping_mul(0x0100_0193)) }
/// -> 1 and [buy, coins, pool coins, pool SOL, SOL, fee, hidden] in NUMBERS, or 0
#[no_mangle] pub extern "C" fn swap(len: usize) -> i32 {
    if len > BYTES_LEN { return 0; }
    match read_swap(bytes(len)) {
        Some(s) => { numbers()[..7].copy_from_slice(&[s.buy as u8 as f64, s.coins, s.pool_coins, s.pool_sol, s.sol, s.fee, s.hidden]); 1 }
        None => 0,
    }
}
/// The hidden SOL in a pool's account (16 bytes at 245); 0 for an older, shorter account.
#[no_mangle] pub extern "C" fn pool_hidden(len: usize) -> f64 { i128_at(bytes(len), 245).unwrap_or(0.0) }
#[no_mangle] pub extern "C" fn buy(sol: f64, pool_coins: f64, pool_sol: f64, hidden: f64, fee: f64) -> f64 { coins_for(sol, pool_coins, pool_sol, hidden, fee) }
#[no_mangle] pub extern "C" fn sell(coins: f64, pool_coins: f64, pool_sol: f64, hidden: f64, fee: f64, ours: f64) -> f64 { sol_for(coins, pool_coins, pool_sol, hidden, fee, ours) }
#[no_mangle] pub extern "C" fn fee_of(size: f64) -> f64 { normal_fee(size) }
#[no_mangle] pub extern "C" fn left_of(ours: f64, before: f64, now: f64) -> f64 { still_there(ours, before, now) }
/// NUMBERS in: n results, n callers, n late copies, n twins. Out: the seven numbers of Verdict. -> 0 when there are too many or none
#[no_mangle] pub extern "C" fn judge_bets(n: usize, draws: u32) -> i32 {
    if n == 0 || n * 4 > NUMBERS_LEN { return 0; }
    let all = numbers()[..n * 4].to_vec();
    let v = judge(&all[..n], &all[n..2 * n], &all[2 * n..3 * n], &all[3 * n..], draws);
    numbers()[..7].copy_from_slice(&[v.mean, v.noise, v.without_best, v.won, v.callers, v.late, v.beats]);
    1
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn buying_and_selling_back_costs_only_the_fees() {
        for hidden in [0.0, 17.5e9, -1.5e7] {
            let (pc, ps, fee) = (174e12, 85e9, 0.012);
            let c = coins_for(1e9, pc, ps, hidden, fee);
            let back = sol_for(c, pc, ps, hidden, fee, 1e9 / (1.0 + fee));
            assert!((back / 1e9 - (1.0 - fee) / (1.0 + fee)).abs() < 1e-9, "{back}");
        }
    }
    #[test]
    fn after_others_trade_it_is_the_same_as_if_our_buy_had_been_there() {
        let (c0, s0, more) = (200e12, 200e9, 150e9); // others put in 150 SOL after us
        let k = c0 * s0;
        let ours = coins_for(1e9, c0, s0, 0.0, 0.0);
        let with_us = (s0 + 1e9 + more) * ours / (k / (s0 + 1e9 + more) + ours);
        let worked_out = sol_for(ours, k / (s0 + more), s0 + more, 0.0, 0.0, 1e9);
        assert!((with_us / worked_out - 1.0).abs() < 1e-12);
    }
    #[test]
    fn a_pool_pays_no_more_than_it_holds() {
        assert!(sol_for(5e14, 1e15, 1e9, 500e9, 0.0, 0.0) <= 1e9);
        assert_eq!(sol_for(1.0, 1.0, 1e9, -2e9, 0.0, 0.0), 0.0);
        assert_eq!(coins_for(1e9, 0.0, 1e9, 0.0, 0.0), 0.0);
    }
    #[test]
    fn the_verdict_counts_a_caller_once_and_sees_a_real_gap() {
        let r = [0.1, 0.1, 0.1, -0.1];
        let v = judge(&r, &[1.0, 1.0, 1.0, 2.0], &[f64::NAN, 0.2, 0.0, 0.1], &[-0.5, -0.5, f64::NAN, -0.4], 500);
        assert!((v.mean - 0.05).abs() < 1e-12 && v.callers == 2.0 && v.won == 0.75);
        assert!((v.noise - ((0.15f64.powi(2) * 2.0) * 2.0).sqrt() / 4.0).abs() < 1e-12);
        assert!((v.late - 0.1).abs() < 1e-12 && v.beats == 1.0);
        assert!((v.without_best - (0.1 + 0.1 - 0.1) / 3.0).abs() < 1e-12);
    }
    #[test]
    fn money_taken_out_of_a_pool_is_our_loss_too() {
        assert_eq!(still_there(1e9, 1e24, 1.1e24), 1e9);
        assert!((still_there(1e9, 1e24, 1e18) - 1e6).abs() < 1e-3);
        assert_eq!((normal_fee(1000.0), normal_fee(420.0), normal_fee(1e6)), (0.012, 0.012, 0.007));
    }
    #[test]
    fn rubbish_is_refused() {
        assert!(read_swap(&[]).is_none() && read_swap(&BUY).is_none() && read_swap(&[0x67; 600]).is_none());
        let mut b = vec![0u8; 449];
        b[..8].copy_from_slice(&SELL);
        assert!(read_swap(&b).is_none());
    }
}
