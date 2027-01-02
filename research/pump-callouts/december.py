# Test 70: the rule of test 67 on what the callers really did. Pass mark: JOURNAL.md. Use: python3 december.py OUTDIR [count]   (count = only how many bets there are, never a result)
import json, os, sys, math, collections, datetime
import numpy as np
D = sys.argv[1]; T = [json.loads(l) for l in open(D + '/trades.jsonl')]; P = collections.defaultdict(list)
for l in open(D + '/prices.jsonl'):
    x = json.loads(l); P[x['pool']].append((x['from'], x['c']))
days = {int(x) for x in open(D + '/days.txt')} if os.path.exists(D + '/days.txt') else set()
POOLS = json.load(open(D + '/pools.json')) if os.path.exists(D + '/pools.json') else {}
# Only whole days, without a gap, from the newest back. The oldest 24 hours only tell what was bought before: no bet is taken from them.
last = max(days); LO = last
while LO - 1 in days: LO -= 1
LO *= 86400
S = sorted({json.dumps(x): x for x in T if x['k'] == 'swap' and x['t'] >= LO}.values(), key=lambda x: x['t'])
def after(x):                                          # the pool right after his own trade, as the live practice sees it: SOL (with the hidden part) and coins
    s = 1 if x['buy'] else -1; return x['poolSol'] + x['hidden'] + s * x['sol'] / (1 + s * x['fee']), x['poolCoins'] - s * x['coins']
size = lambda x: after(x)[0] * 1e6 / after(x)[1]
coin = lambda x: (POOLS.get(x['pool']) or {}).get('mint') or x['pool']
def right(x):                                          # a coin with 6 digits, priced in SOL. A pool that is gone is held against the price site: 3 times off is another unit
    k = POOLS.get(x['pool'])
    if k and not k.get('gone'): return k['sol'] and k['digits'] == 6
    p = path(x['pool'], x['t']); return not p or not p[0] or 1 / 3 < p[0] / (size(x) / 1e9) < 3
FEES = [(420, .0125), (1470, .012), (2460, .0115), (3440, .011), (4420, .0105), (9820, .01), (14740, .0095), (19650, .009)]
def path(pool, t):                                     # closes by the minute from the minute of the buy on; a minute without a trade keeps the last
    for a, c in P.get(pool, []):
        if a - 60 <= t <= a + 1560 and c:
            m0 = t // 60 * 60; d = {int(x[0]): x[1] for x in c}; last = None; out = []
            if m0 not in d and m0 + 60 not in d: return None # nothing since his buy: that price would be from before it
            for k in sorted(d):
                if k <= m0: last = d[k]
            for i in range(0, 62):
                last = d.get(m0 + 60 * i, last); out.append(last)
            return out
def bet(x, wait=1, hold=15, paid=1e9):                  # bought at the end of minute `wait` after the buy's own, sold `hold` minutes later; the coin's fee and our size in the pool
    p = path(x['pool'], x['t'])
    if not p or not p[wait] or not p[min(wait + hold, 61)]: return np.nan
    f = x['fee'] if x['fee'] >= .002 else next((b for a, b in FEES if size(x) < a), .0085); g = p[min(wait + hold, 61)] / p[wait]
    d0, c0 = after(x); o = paid / (1 + f); held = c0 * o / (d0 + o); d, c = d0 * math.sqrt(g), c0 / math.sqrt(g)
    if held < c: o = min(o, d * held / (c - held))
    left = c * d / (d + o); return (d + o) * held / (left + held) * (1 - f) / paid - 1 - .002
def line(n, r, who):
    r = np.array(r, float); k = np.isfinite(r); r = r[k]; who = np.array(who)[k]
    if len(r) < 15: return print(f'{n:44} {len(r):4} bets: too few')
    g = collections.defaultdict(float)
    for a, b in zip(r - r.mean(), who): g[b] += a
    m = len(g); se = math.sqrt(sum(a * a for a in g.values()) * m / max(1, m - 1)) / len(r); cut = np.sort(r)[:-max(1, math.ceil(len(r) * .01))]
    print(f'{n:44} {len(r):4} bets {m:3} callers {r.mean():+7.1%} (+-{2 * se:.1%})  middle {np.median(r):+6.1%}  won {np.mean(r > 0):4.0%}  without the best 1% {cut.mean():+6.1%}'); return r.mean(), 2 * se, cut.mean(), len(r), m
def firsts(ok=lambda x: True, again=86400):
    seen = {}; out = []
    for x in S:
        if x['buy'] and x['sol'] >= 1e8 and 400 <= size(x) <= 16000 and ok(x) and right(x) and x['t'] - seen.get(coin(x), -1e9) >= again: seen[coin(x)] = x['t']; out.append(x)
    return [x for x in out if x['t'] >= LO + 86400]
B = firsts(); tr = [x for x in B if path(x['pool'], x['t'])]
print('whole days read', len(days), '| trades', len(S), 'of', len({x['who'] for x in S}), 'callers | fitting first buys', len(B), 'with prices', len(tr), '|', datetime.datetime.fromtimestamp(S[0]['t'], datetime.UTC).strftime('%d %b %H:%M'), 'to', datetime.datetime.fromtimestamp(S[-1]['t'], datetime.UTC).strftime('%d %b %H:%M'))
if sys.argv[2:] == ['count']: print('bets that can be scored', sum(np.isfinite(bet(x)) for x in B), 'of', len(B), 'by', len({x['who'] for x in B if np.isfinite(bet(x))}), 'callers | left out as no SOL pool or not 6 digits:', len({x['pool'] for x in S if x['buy'] and not right(x)}), 'pools | gone pools', sum(1 for k in POOLS.values() if k.get('gone'))); sys.exit()
v = line('THE RULE: a minute later, 15 minutes', [bet(x) for x in B], [x['who'] for x in B])
if v: print('   pass' if v[3] >= 150 and v[4] >= 20 and v[0] > v[1] and v[2] > 0 else '   loses for sure' if v[0] < -v[1] and v[3] >= 150 else '   not decided', '(150 bets by 20 callers needed)')
print('described only:')
line('at once (end of his own minute)', [bet(x, 0) for x in B], [x['who'] for x in B])
for h in (2, 5, 30, 60): line(f'a minute later, sold after {h} min', [bet(x, 1, h) for x in B], [x['who'] for x in B])
for a, b in ((400, 1000), (1000, 4000), (4000, 16000)): line(f'{a} to {b} SOL', [bet(x) for x in B if a <= size(x) < b], [x['who'] for x in B if a <= size(x) < b])
for a, b in ((1e8, 1e9), (1e9, 5e9), (5e9, 1e12)): line(f'he bought {a / 1e9:g} to {b / 1e9:g} SOL', [bet(x) for x in B if a <= x['sol'] < b], [x['who'] for x in B if a <= x['sol'] < b])
m = np.median([x['t'] for x in B]) if B else 0
for n, k in (('older half', lambda x: x['t'] < m), ('newer half', lambda x: x['t'] >= m)): line(n, [bet(x) for x in B if k(x)], [x['who'] for x in B if k(x)])
hist = collections.defaultdict(list); pile = []; done = {}
for x in S:
    if x['buy'] and x['sol'] >= 1e8 and right(x):
        h = hist[coin(x)] = [y for y in hist[coin(x)] if x['t'] - y['t'] <= 1800] + [x]
        if len({y['who'] for y in h}) >= 2 and 400 <= size(x) <= 16000 and x['t'] - done.get(coin(x), -1e9) >= 86400: done[coin(x)] = x['t']; pile.append(x)
pile = [x for x in pile if x['t'] >= LO + 86400]
line('Pile-in: the second caller in 30 minutes', [bet(x) for x in pile], [x['who'] for x in pile])
# what the callers themselves made with these coins: only where they sold what they bought in this time (the coins in and out agree within 1%)
io = collections.defaultdict(lambda: [0, 0, 0, 0])
for x in S:
    if right(x): q = io[x['who'], x['pool']]; i = 0 if x['buy'] else 1; q[i] += x['sol'] / 1e9; q[2 + i] += x['coins']
r = [(q[1] / q[0] - 1, k[0]) for k, q in io.items() if q[0] >= .1 and q[3] > 0 and abs(q[3] / q[2] - 1) <= .01]; line('the callers themselves, a coin (bought and sold)', [a for a, b in r], [b for a, b in r])
