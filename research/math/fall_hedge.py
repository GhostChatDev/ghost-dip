# Test 61: the new-coin fall bet as it runs, against the same bets hedged with a rise of Bitcoin. Pass mark in PASS-MARKS.md.
# Use: python3 fall_hedge.py DATADIR    (the g_*.npy tables made by ../jump-test/futures/grid.py)
import sys, calendar, math
import numpy as np

D = sys.argv[1]
O, H, L, C, V, F = (np.load(f'{D}/g_{n}.npy', mmap_mode='r') for n in 'OHLCVF')
S = [str(x) for x in np.load(f'{D}/g_S.npy')]; first = np.load(f'{D}/g_first.npy'); last = np.load(f'{D}/g_last.npy')
H0 = 1567296000 // 3600
def hour(y, m=1): return calendar.timegm((y, m, 1, 0, 0, 0)) // 3600 - H0
btc = S.index('BTCUSDT'); COST = .001 + .06 / 61; TP1, TP2, STOP, HOLD, SLOTS = .05, .2, .5, 72, 5

def events(a, b):                                   # 30 days after the first hour, lower than 3 hours after it, $1M in the last day
    e = first + 30 * 24; j = np.nonzero((e < last) & (e >= a) & (e < b))[0]; i = e[j]
    liquid = np.array([V[max(x - 24, 0):x + 1, y].sum() >= 1e6 for x, y in zip(i, j)]); i, j = i[liquid], j[liquid]
    down = C[i, j] / C[first[j] + 3, j] - 1 <= 0; i, j = i[down], j[down]
    o = np.argsort(i, kind='stable'); return i[o], j[o]

def bet(e, j):                                      # -> (result before costs with funding, hours held, hour TP1 was hit or None)
    p = O[e, j]; f = got = 0.0; part = 1.0; stop = STOP; h1 = None
    for k in range(e, e + HOLD):
        if k > last[j] or not C[k, j] > 0: return got - part * (C[k - 1, j] / p - 1) + f, k - e, h1
        if k > e: f += part * F[k, j] * O[k, j] / p
        up = H[k, j] / p - 1; dn = 1 - L[k, j] / p; op = O[k, j] / p - 1; cl = 1 - C[k, j] / p
        if up >= stop: return got - part * max(op, stop) + f, k - e + 1, h1
        if part == 1 and dn >= TP1:
            if dn >= TP2: return .5 * TP1 + .5 * TP2 + f, k - e + 1, k
            got = .5 * TP1; part = .5; stop = 0.0; h1 = k
            if cl <= 0: return got + f, k - e + 1, k
        elif dn >= TP2: return got + part * TP2 + f, k - e + 1, h1
    return got - part * (C[e + HOLD - 1, j] / p - 1) + f, HOLD, h1

def hedge(e, hours, h1):                            # a rise of Bitcoin, same dollars, half closed when TP1 is hit
    p = O[e, btc]; end = e + max(hours, 1) - 1; out = -.001
    for share, stop_hour in ((.5, h1 if h1 is not None else end), (.5, end)):
        out += share * (C[stop_hour, btc] / p - 1 - sum(F[k, btc] * O[k, btc] / p for k in range(e + 1, stop_hour + 1)))
    return out

def bets(a, b):
    free = [0] * SLOTS; who = [-1] * SLOTS; out = []
    for i, j in zip(*events(a, b)):
        e = int(i) + 1
        if any(free[k] > e and who[k] == j for k in range(SLOTS)): continue
        s = next((k for k in range(SLOTS) if free[k] <= e), None)
        if s is None or e > last[j] or not O[e, j] > 0: continue
        r, hours, h1 = bet(e, j); free[s] = e + hours; who[s] = j
        out.append((e, e + hours, float(r - COST), float(hedge(e, hours, h1))))
    return out

def fall(out, hedged):                              # deepest fall of an account that puts a tenth on each bet, 2 times leverage
    eq = peak = 1.0; worst = 0.0; open_ = []
    def close(until):
        nonlocal eq, peak, worst
        for x in sorted([x for x in open_ if x[0] <= until]):
            open_.remove(x); eq += x[1]; peak = max(peak, eq); worst = max(worst, 1 - eq / peak)
    for e, out_hour, r, h in out:
        close(e); margin = .1 * eq
        open_.append((out_hour, margin * (max(2 * r, -1) + (max(2 * h, -1) if hedged else 0))))
    close(10 ** 9); return worst, eq

def line(name, out, hedged):
    r = np.array([x[2] + (x[3] if hedged else 0) for x in out]); worst, eq = fall(out, hedged)
    t = r.mean() / r.std(ddof=1) * math.sqrt(len(r))
    print(f'{name:9s} {"hedged" if hedged else "as now":7s} bets {len(r)}  won {(r > 0).mean():.0%}  average {r.mean():+.2%}  spread {r.std():.1%}  '
          f't {t:.2f}  deepest fall {worst:.0%}  $610 becomes ${610 * eq:,.0f}')
    return r.mean(), t, worst

if __name__ == '__main__':
    ok = True
    for name, a in (('2025-26', hour(2025)), ('2020-26', hour(2020))):
        out = bets(a, hour(2026, 12)); base = line(name, out, False); hed = line(name, out, True)
        ok = ok and hed[0] > 0 and hed[1] > base[1] and hed[2] < base[2]
    print('PASS' if ok else 'FAIL')
