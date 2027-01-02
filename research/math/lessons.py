# Test 69: three lessons from seven trades, held against every jump of three recordings. Pass mark: JOURNAL.md, written before this was run.
# Use: python3 lessons.py RECDIR    (r1.jsonl, r2.jsonl, r3.jsonl)
import sys; sys.argv, D = sys.argv[:1] + [sys.argv[1]], sys.argv[1]
import importlib.util, io, contextlib, os
import numpy as np
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'jumps.py')).read(); ns = {'__name__': 'jumps'}
exec(compile(src[:src.index('def end(')] + src[src.index('def end('):src.index('\n\n', src.index('def end('))], 'jumps.py', 'exec'), ns)   # only how jumps are found, bought and sold
T = []
for name in ('r1', 'r2', 'r3'):
    for m, s in ns['load'](name).items():
        last = -1e18
        for i in ns['jumps'](s):
            x = s[i]
            if x['t'] - last < 600000: continue                        # a coin again after 10 minutes at the earliest
            last = x['t']; lo = [y['p'] for y in s[max(0, i - 40):i + 1] if x['t'] - y['t'] <= 330000]
            T.append((name, m, ns['end'](s, i), (x['t'] - x['born']) / 3.6e6 if x.get('born') else np.nan, x.get('nb') or 0, x['pc'] if x.get('pc') is not None else 100 * (x['p'] / lo[0] - 1), x['c']))
def show(n, k):
    a = [t for t in T if k(t)]; b = [t for t in T if not k(t)]; r = np.array([t[2] for t in a])
    if len(r) < 5: return print(f'{n:34} {len(r)} trades: too few')
    o = np.array([t[2] for t in b]) if b else np.array([np.nan]); se = (r.var(ddof=1) / len(r) + (o.var(ddof=1) / len(o) if len(o) > 1 else 0)) ** .5
    parts = ' '.join(f'{q}:{np.mean([t[2] for t in a if t[0] == q]):+.1f}' for q in ('r1', 'r2', 'r3') if any(t[0] == q for t in a))
    print(f'{n:34} {len(r):4} trades {len({t[1] for t in a}):4} coins  {r.mean():+6.2f}%  won {np.mean(r > 0):4.0%}  without best 3 {np.sort(r)[:-3].mean():+6.2f}%  {parts}  left out {o.mean():+6.2f}%, better by {r.mean() - o.mean():+.2f} (2x noise {2 * se:.2f})')
old, many, calm = (lambda t: t[3] >= 6), (lambda t: t[4] >= 430), (lambda t: t[5] < 150)
show('every jump', lambda t: True); show('older than 6 hours', old); show('430 buys or more', many); show('rise under 150%', calm); show('all three', lambda t: old(t) and many(t) and calm(t))
print('described only, after the marks:')
for lo, hi in ((0, .5), (.5, 2), (2, 6), (6, 24), (24, 168), (168, 1e9)): show(f'age {lo} to {hi:g} hours', lambda t: lo <= t[3] < hi)
for lo, hi in ((-1e9, 30), (30, 75), (75, 150), (150, 300), (300, 1e9)): show(f'rise {lo:g} to {hi:g}%', lambda t: lo <= t[5] < hi)
print('by size, before and after what it costs to buy and sell:')
for lo, hi in ((5e3, 2e4), (2e4, 6e4), (6e4, 2.5e5), (2.5e5, 1e6)):
    r = np.array([t[2] for t in T if lo <= t[6] < hi])
    if len(r) > 4: print(f'  ${lo / 1e3:.0f}k to ${hi / 1e3:.0f}k: {len(r):4} trades, {np.mean(r + (5.3 if hi <= 6e4 else 3)):+.2f}% before costs, {r.mean():+.2f}% after')
