# Test 66, third part: coins that had already run before the callout. The run is measured only with prices known at the moment of buying. Use: python3 runup.py KARMADIR
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from score import *
C = load(sys.argv[1]); mid = np.median([c['at'] for c in C]); ok = []
for c in C:
    p = c['p']; c['call'] = 1 / p[0] if p[0] > 0 else np.nan; c['known'] = p[AT] / p[0] if p[0] > 0 else np.nan; ok.append(c)
first = {}
for c in C: first.setdefault(c['mint'], c)
F = list(first.values())
def show(name, G, late, s): line(name, [trade(c, late, SALES[s]) for c in G], [c['mint'] for c in G])
print('doubled by the "price at the callout":'); G = [c for c in C if c['call'] >= 2]; show('minute 1, 5 minutes', G, 1, '5 minutes')
d = [c['p'][AT] for c in G]; print('   price at the end of the callout minute against "the price at the callout": middle', round(float(np.median(d)), 3), 'mean', round(float(np.nanmean(d)), 3))
print('doubled by the price at the end of the callout minute (known when buying at minute 1):')
for lo, hi in ((1.2, 1.5), (1.5, 2), (2, 3), (3, 5), (5, 1e9)): show(f'  x{lo} to x{hi:g}', [c for c in C if lo <= c['known'] < hi], 1, '5 minutes')
K = [c for c in F if c['known'] >= 2]
print('first callout of a coin that had doubled:'); [show(f'  minute {l}, {s}', K, l, s) for l in (0, 1, 2, 3) for s in ('5 minutes', '15 minutes', '49 minutes', '+30/-15%, 30 min')]
print('by time, minute 1, 5 minutes:'); show('  first half', [c for c in K if c['at'] < mid], 1, '5 minutes'); show('  second half', [c for c in K if c['at'] >= mid], 1, '5 minutes')
