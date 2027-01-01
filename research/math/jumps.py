# Test 63: a ridge formula picks which jumps to buy, held against buying every jump and against the AI of test 51.
# Jumps, selling and costs as in test 51 (../model-test). Pass mark: JOURNAL.md, written before this was run.
# Use: python3 jumps.py RECDIR    (RECDIR holds r1.jsonl to learn from, r2.jsonl and r3.jsonl to score)
import json, sys, math, random, bisect
import numpy as np

D = sys.argv[1]
SHARE = 90 / 384                                       # the share of jumps the AI Trader bought in test 51

def load(name):
    C = {}
    for line in open(f'{D}/{name}.jsonl'):
        try: x = json.loads(line)
        except ValueError: continue
        if x.get('k') != 'c' or not (x.get('p') or 0) > 0: continue
        s = C.setdefault(x['m'], [])
        if s and not .05 < x['p'] / s[-1]['p'] < 20: continue       # a broken quote, judged from the past only
        s.append(x)
    return C

def jumps(s):                                          # looks 15% or more above the lowest of the 2 minutes before, $5k-1M, $500 in 5 minutes
    t = [y['t'] for y in s]; out = []
    for i, x in enumerate(s[:-1]):
        lo = bisect.bisect_left(t, x['t'] - 120000)
        if lo < i and x['p'] >= 1.15 * min(y['p'] for y in s[lo:i]) and 5e3 <= (x.get('c') or 0) <= 1e6 \
           and (x.get('bv') or 0) + (x.get('sv') or 0) >= 500 and s[i + 1]['t'] - x['t'] <= 30000:
            out.append(i)
    return out

def end(s, i):                                         # bought at the next look; sold as test 51 sells; % after costs
    j = i + 1; p = s[j]['p']; small = s[i]['c'] <= 6e4; cost = 5.3 if small else 3.; half = False; got = 0.; last = 1.
    for x in s[j + 1:]:
        if x['t'] - s[j]['t'] >= 300000: break
        r = x['p'] / p; last = r; stop = 1. if half else .92
        if r <= stop: return 100 * (got + (.5 if half else 1) * min(stop, r) - 1) - cost
        if not half and r >= 1.08:
            if small: return 8 - cost
            half = True; got = .54
        if half and r >= 1.16: return 100 * (got + .58 - 1) - cost
    return 100 * (got + (.5 if half else 1) * last - 1) - cost

def feats(s, i):                                       # only what was seen up to this look
    x = s[i]; now = x['t']; t = [y['t'] for y in s[:i + 1]]; g = lambda k: x.get(k) or 0
    def at(sec): return s[max(bisect.bisect_right(t, now - sec * 1000) - 1, 0)]['p']
    lo = bisect.bisect_left(t, now - 120000); bv, sv = g('bv'), g('sv')
    return [math.log(x['c']), x['p'] / min(y['p'] for y in s[lo:i]) - 1, x['p'] / at(300) - 1, math.log1p(bv + sv), math.log1p(max(now - (x.get('born') or now), 0) / 60000),
            1 - x['p'] / max(y['p'] for y in s[:i + 1]), x['p'] / at(60) - 1, x['p'] / at(180) - 1, x['p'] / at(600) - 1,
            g('nb'), g('by'), g('sl'), g('by') / (g('sl') + 1), g('tr'), g('tr1'), bv / (bv + sv + 1), g('h'), g('top'), math.log1p(g('l')), g('l') / max(x['c'], 1),
            g('pc1'), g('lc'), g('vc')]

def rows(C, spaced):                                   # [(coin, features, result)]; spaced: at most one jump a coin in 60 seconds
    out = []
    for m, s in C.items():
        seen = -1e18
        for i in jumps(s):
            if s[i]['t'] - seen < spaced: continue
            seen = s[i]['t']; out.append((m, feats(s, i), end(s, i)))
    return out

def design(F, base):                                   # each number as its rank among the learning jumps, and the square of that
    R = np.array([[np.searchsorted(base[:, k], v) / len(base) - .5 for k, v in enumerate(f)] for f in F])
    return np.hstack([np.ones((len(R), 1)), R, R * R])

def fit(X, y, lam):
    I = np.eye(X.shape[1]); I[0, 0] = 0
    return np.linalg.solve(X.T @ X + lam * I, X.T @ y)

def judge(name, pct, buy):
    mean = lambda l: float(np.mean(l)) if len(l) else float('nan')
    b, k = pct[buy], pct[~buy]
    if len(b) < 2 or len(k) < 2: return print(f'{name}: {len(b)} buys, nothing to compare')
    gap = (b.mean() - k.mean()) / math.sqrt(b.var(ddof=1) / len(b) + k.var(ddof=1) / len(k))
    wo = mean(np.sort(b)[:-3]) if len(b) > 3 else float('nan')
    print(f'{name:28} buys {len(b):3} of {len(pct)}  average {mean(b):+.2f}%  up {100 * np.mean(b > 0):.0f}%  without best 3 {wo:+.2f}%  '
          f'left {mean(k):+.2f}%  gap {gap:+.1f} x noise  better than every jump by {mean(b) - pct.mean():+.2f} points')
    return b.mean(), wo, gap, len(b)

def learn():                                           # the formula, from the first recording only -> (weights, its rank table, the buy line, ...)
    train = rows(load('r1'), 60000)
    F = np.array([r[1] for r in train]); base = np.sort(F, axis=0); y = np.clip(np.array([r[2] for r in train]), -30, 30)
    coins = sorted({r[0] for r in train}); R = random.Random(1); fold = {c: R.randrange(5) for c in coins}; f = np.array([fold[r[0]] for r in train])
    X = design(F, base); best = None
    for lam in (1, 3, 10, 30, 100, 300):
        out = np.zeros(len(train))
        for k in range(5): out[f == k] = X[f == k] @ fit(X[f != k], y[f != k], lam)
        line = np.quantile(out, 1 - SHARE); got = np.mean(np.array([r[2] for r in train])[out > line])
        if best is None or got > best[0]: best = (got, lam, out)
    got, lam, out = best
    return fit(X, y, lam), base, out, (len(train), len(coins), lam, got)

if __name__ == '__main__':
    w, base, out, (n, c, lam, got) = learn()
    print(f'learned from {n} jumps of {c} coins; strength {lam}; left-out buys on the learning recording {got:+.2f}%')
    R = random.Random(5); test = {}
    for name in ('r2', 'r3'):
        for m, s in load(name).items():
            for i in jumps(s): test.setdefault(m, []).append((s, i))
    picked = [R.choice(test[m]) for m in sorted(test)]
    pct = np.array([end(s, i) for s, i in picked]); pred = design([feats(s, i) for s, i in picked], base) @ w
    print(f'scored on {len(pct)} jumps, one a coin: every jump {pct.mean():+.2f}%, up {100 * np.mean(pct > 0):.0f}%')
    r = judge('the formula', pct, pred > np.quantile(out, 1 - SHARE))
    for label, share in (('same, buying like the Advisor', 205 / 384), ('same, buying like the Reviewer', 14 / 384)):
        judge(label, pct, pred > np.quantile(out, 1 - share))
    useful = r and r[3] >= 50 and r[2] >= 2.6; good = useful and r[0] > 0 and r[1] > 0
    print('USEFUL' if useful else 'NOT USEFUL', '|', 'GOOD ENOUGH TO TRADE' if good else 'NOT GOOD ENOUGH TO TRADE')
