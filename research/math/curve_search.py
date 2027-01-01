# Test 65: what can be known when a coin first reaches a height on the curve, and what each way of selling made. Learns from recording A only.
# Use: python3 curve_search.py A.jsonl
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from curve import *
LEVELS = np.array([32., 34., 37., 40., 45., 50., 60., 70., 80., 90., 100.])
NAMES = ['age s', 'SOL in 10s', 'SOL in 30s', 'SOL in 60s', 'buyers', 'buyers 30s', 'biggest share', 'maker holds', 'sells share', 'trades 10s', 'fall from top', 'buy size', 'small buys share', 'first 3s SOL']

@njit(cache=True)
def facts(t, v, buy, sol, who, maker, i):              # only trades up to i
    now = t[i]; n = who[:i + 1].max() + 1; net = np.zeros(n); seen = np.zeros(n); f = np.zeros(14); top = 30.; sells = 0; small = 0; buys = 0
    recent = np.zeros(n)
    for k in range(i + 1):
        s = sol[k] if buy[k] else -sol[k]; net[who[k]] += s; top = max(top, v[k]); age = now - t[k]
        if age <= 10000: f[1] += s; f[9] += 1
        if age <= 30000: f[2] += s
        if age <= 60000: f[3] += s
        if t[k] - t[0] <= 3000: f[13] += s
        if buy[k]:
            seen[who[k]] = 1; buys += 1
            if age <= 30000: recent[who[k]] = 1
            if sol[k] < .1: small += 1
        else: sells += 1
    f[0] = (now - t[0]) / 1e3; f[4] = seen.sum(); f[5] = recent.sum(); up = max(v[i] - 30, .01); f[6] = max(net.max(), 0) / up; f[7] = max(net[maker], 0) / up
    f[8] = sells / (i + 1); f[10] = 1 - v[i] / top; f[11] = sol[:i + 1][buy[:i + 1]].sum() / max(buys, 1); f[12] = small / max(buys, 1)
    return f

EXITS = [(tk, st, tr, h, near) for tk in (.15, .3, .6, 1., 3., 99.) for st in (.1, .2, .35, .6, 1.) for tr in (0., .15, .3) for h in (30, 120, 600, 1800) for near in (110.,)]
def rows(C, S=1., late=3000, exits=EXITS):             # for every coin and height: facts, and the result of every way of selling
    E = np.array(exits); out = []; F = []; Y = []
    for ci, c in enumerate(C):
        for li, L in enumerate(LEVELS):
            hit = np.nonzero(c.v >= L)[0]
            if not len(hit): break
            i = hit[0]; F.append(facts(c.t, c.v, c.buy, c.sol, c.who, c.maker, i)); Y.append(many(c.t, c.v, i, late, S, E, c.end)); out.append((ci, li, i))
    return np.array(out), np.array(F), np.array(Y)
@njit(cache=True)
def many(t, v, i, late, S, E, end):
    r = np.empty(len(E))
    for k in range(len(E)): r[k] = bet(t, v, i, late, S, E[k, 0], E[k, 1], E[k, 2], E[k, 3] * 1000, E[k, 4], end)[0]
    return r
def without3(r): return np.sort(r)[:-3].mean() if len(r) > 3 else np.nan
if __name__ == '__main__':
    C, info = load(sys.argv[1]); print(info); W, F, Y = rows(C); np.savez_compressed(sys.argv[1] + '.npz', W=W, F=F, Y=Y)
    print('height  coins | best ways of selling when every coin is bought (average, without best 3)')
    for li, L in enumerate(LEVELS):
        k = W[:, 1] == li
        if k.sum() < 10: continue
        y = Y[k]; ok = np.isfinite(y); m = np.array([y[ok[:, e], e].mean() if ok[:, e].sum() > 9 else -9 for e in range(y.shape[1])]); o = np.argsort(-m)[:3]
        print(f'{L:5.0f} {k.sum():6} | middle {np.median(m[m > -9]):+.1%} |', '  '.join(f'{m[e]:+.1%} ({without3(y[ok[:, e], e]):+.1%}) take {EXITS[e][0]} stop {EXITS[e][1]} trail {EXITS[e][2]} {EXITS[e][3]}s' for e in o))
