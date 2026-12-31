# Test 60: six textbook long/short portfolios and their mix, on every Binance USDT future. The pass marks are in PASS-MARKS.md.
# Use: python3 factors.py DATADIR    (DATADIR holds the g_*.npy tables made by ../jump-test/futures/grid.py)
import sys, json, math, calendar
from statistics import NormalDist
import numpy as np

D = sys.argv[1]
def load(n): return np.load(f'{D}/g_{n}.npy', mmap_mode='r')
H0 = 1567296000 // 3600                                   # the first hour of the tables: 1 September 2019
C, O, V, F, B = (load(n) for n in 'COVFB')
S = [str(x) for x in np.load(f'{D}/g_S.npy')]; first = np.load(f'{D}/g_first.npy')
T, N = C.shape; days = T // 24
def day(y, m, d): return (calendar.timegm((y, m, d, 0, 0, 0)) // 3600 - H0) // 24

Cf = np.array(C, np.float64)                              # the last known price at every hour
for j in range(N):
    ok = np.isfinite(Cf[:, j])
    if not ok.any(): continue
    ix = np.where(ok, np.arange(T), 0); np.maximum.accumulate(ix, out=ix); y = Cf[ix, j]; y[:np.argmax(ok)] = np.nan; Cf[:, j] = y
close = Cf[23:days * 24:24]                               # price at the end of day d
o1 = np.array(O[1:days * 24:24], np.float64)
P = np.where(np.isfinite(o1), o1, Cf[1:days * 24:24])     # price at 01:00 of day d: where a bet is made, one hour after the signal
Vd = np.array(V[:days * 24], np.float64).reshape(days, 24, N).sum(1)
Bd = np.array(B[:days * 24], np.float64).reshape(days, 24, N).sum(1)
Fc = np.array(F[:days * 24], np.float64).reshape(days, 24, N).sum(1)          # funding of calendar day d, for the signal
cF = np.concatenate([np.zeros((1, N)), np.cumsum(np.array(F, np.float64), axis=0)])
Fh = np.array([cF[(d + 1) * 24 + 2] - cF[d * 24 + 2] for d in range(days - 1)])  # funding paid from 01:00 of day d to 01:00 of the next
R = np.nan_to_num(P[1:] / P[:-1] - 1)                     # R[d]: what a long makes from 01:00 of day d to 01:00 of day d+1
ret = np.full((days, N), np.nan); ret[1:] = close[1:] / close[:-1] - 1

OUT = {'USDCUSDT', 'BUSDUSDT', 'TUSDUSDT', 'FDUSDUSDT', 'USDPUSDT', 'BTCDOMUSDT', 'DEFIUSDT', 'BLUEBIRDUSDT', 'FOOTBALLUSDT'}
okname = np.array([s not in OUT for s in S])

def universe(d):
    j = np.nonzero(okname & (d * 24 - first >= 60 * 24) & (Vd[d - 1] > 0) & np.isfinite(P[d]))[0]
    if len(j) < 40: return None
    return j[np.argsort(-Vd[d - 30:d][:, j].mean(0), kind='stable')][:100]

def signal(name, d, j):                                   # higher = buy. Uses nothing later than the end of day d-1
    if name == 'MOM': return close[d - 1, j] / close[d - 22, j] - 1
    if name == 'REV': return -(close[d - 1, j] / close[d - 2, j] - 1)
    if name == 'CARRY': return -Fc[d - 7:d][:, j].mean(0)
    if name == 'MAX': return -np.nanmax(ret[d - 30:d][:, j], axis=0)
    if name == 'LOWVOL': return -np.nanstd(ret[d - 30:d][:, j], axis=0)
    if name == 'FLOW': return Bd[d - 7:d][:, j].sum(0) / np.maximum(Vd[d - 7:d][:, j].sum(0), 1)

def side(iv):                                             # half the account, shared by 1/swing, no coin over a tenth
    w = iv / iv.sum() * .5
    for _ in range(20):
        over = w > .1
        if not over.any() or over.all(): break
        spare = (w[over] - .1).sum(); w[over] = .1; free = ~over & (w < .1); w[free] += spare * w[free] / w[free].sum()
    return np.minimum(w, .1)

def target(name, d):
    w = np.zeros(N); j = universe(d)
    if j is None: return w
    with np.errstate(all='ignore'):
        s = signal(name, d, j); vol = np.nanstd(ret[d - 30:d][:, j], axis=0)
    ok = np.isfinite(s) & np.isfinite(vol) & (vol > 0); j, s, vol = j[ok], s[ok], vol[ok]
    k = len(j) // 5
    if k < 1: return w
    o = np.argsort(s, kind='stable')
    w[j[o[-k:]]] = side(1 / vol[o[-k:]]); w[j[o[:k]]] = -side(1 / vol[o[:k]])
    return w

def run(name, cost, start, end):                          # -> the portfolio's result of every day, as a share of the account
    books = 1 if name == 'REV' else 7
    W = np.zeros((books, N)); out = np.zeros(end - start)
    for d in range(start, end):
        t = None; total = 0.0
        for b in range(books):
            w = W[b]; c = 0.0
            if books == 1 or d % 7 == b or d == start:
                if t is None: t = target(name, d)
                c = cost * np.abs(t - w).sum(); w = t.copy()
            r = w @ R[d] - w @ Fh[d] - c
            w = w * (1 + R[d]) / (1 + r)
            gone = (Vd[d] == 0) & (w != 0)                # no trade all day: the coin was taken off, sold at its last price
            if gone.any(): r -= cost * np.abs(w[gone]).sum(); w[gone] = 0
            W[b] = w; total += r
        out[d - start] = total / books
    return out

NAMES = ['MOM', 'REV', 'CARRY', 'MAX', 'LOWVOL', 'FLOW']
START, EVAL, END = day(2020, 6, 1), day(2021, 1, 1), days - 1

def all_runs(cost):
    rs = np.array([run(n, cost, START, END) for n in NAMES])
    combo = np.zeros(rs.shape[1]); prev = np.zeros(len(NAMES))
    for t in range(60, rs.shape[1]):                      # each scaled to a 10% yearly swing by its own last 60 days
        s = np.minimum(.10 / (rs[:, t - 60:t].std(1) * math.sqrt(365) + 1e-12), 3)
        combo[t] = (s * rs[:, t]).mean() - cost * np.abs(s - prev).mean(); prev = s
    return {**{n: rs[i] for i, n in enumerate(NAMES)}, 'COMBO': combo}

def sharpe(r): return float(r.mean() / r.std() * math.sqrt(365)) if r.std() > 0 else 0.0
def deepest(r):
    e = np.cumprod(1 + r); peak = np.maximum.accumulate(np.maximum(e, 1)); return float((1 - e / peak).max())

def deflated(r, trial_sr, trials):                        # Bailey and Lopez de Prado: chance the Sharpe is above what luck alone would give
    n = len(r); sr = r.mean() / r.std(); z = (r - r.mean()) / r.std(); g3 = (z ** 3).mean(); g4 = (z ** 4).mean()
    nd = NormalDist(); gamma = 0.5772156649
    sr0 = np.std(trial_sr, ddof=1) * ((1 - gamma) * nd.inv_cdf(1 - 1 / trials) + gamma * nd.inv_cdf(1 - 1 / (trials * math.e)))
    return float(nd.cdf((sr - sr0) * math.sqrt(n - 1) / math.sqrt(1 - g3 * sr + (g4 - 1) / 4 * sr * sr)))

if __name__ == '__main__':
    base, dear = all_runs(.001), all_runs(.002)
    cut = EVAL - START
    years = {y: (day(y, 1, 1) - EVAL, min(day(y + 1, 1, 1), END) - EVAL) for y in range(2021, 2027)}
    recent = day(2025, 1, 1) - EVAL
    srs = [base[n][cut:].mean() / base[n][cut:].std() for n in base]
    res = {}
    for name in base:
        r = base[name][cut:]; top = max(1, math.ceil(len(r) * .01))
        by_year = {y: float(np.prod(1 + r[a:b]) - 1) for y, (a, b) in years.items()}
        x = dict(sharpe=sharpe(r), per_year_pct={y: round(v * 100, 1) for y, v in by_year.items()}, sharpe_2025_26=sharpe(r[recent:]),
                 total_pct=round(float(np.prod(1 + r) - 1) * 100, 1), yearly_swing_pct=round(float(r.std() * math.sqrt(365)) * 100, 1),
                 deflated=deflated(r, srs, 8), sharpe_twice_cost=sharpe(dear[name][cut:]),
                 mean_without_best_1pct_of_days=float(np.sort(r)[:-top].mean()), deepest_fall_pct=round(deepest(r) * 100, 1))
        marks = [x['sharpe'] >= 1, sum(v > 0 for v in by_year.values()) >= 4 and np.prod(1 + r[recent:]) > 1, x['deflated'] >= .95,
                 x['sharpe_twice_cost'] > 0, x['mean_without_best_1pct_of_days'] > 0, x['deepest_fall_pct'] <= 35]
        x['marks'] = [bool(m) for m in marks]; x['PASS'] = bool(all(marks))
        res[name] = {k: (round(v, 3) if isinstance(v, float) else v) for k, v in x.items()}
        print(name, json.dumps(res[name]))
    btc = R[EVAL:END, S.index('BTCUSDT')]
    M = np.array([base[n][cut:] for n in base] + [btc])
    print('together', ' '.join(list(base) + ['BTC']))
    for name, row in zip(list(base) + ['BTC'], np.corrcoef(M)): print(f'{name:7s}', ' '.join(f'{v:+.2f}' for v in row))
    np.savez(f'{D}/factor_days.npz', **{n: base[n][cut:] for n in base}, btc=btc, start=EVAL)
    json.dump(res, open(f'{D}/factors.json', 'w'), indent=1)
