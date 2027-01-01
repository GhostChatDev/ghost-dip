# Test 66, second part: do callers who did well go on doing well? Use: python3 callers.py KARMADIR
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from score import *
C = load(sys.argv[1]); how = SALES['5 minutes']
for c in C: c['r'] = {(s, l): trade(c, l, SALES[s]) for s in ('5 minutes', '49 minutes') for l in (0, 1)}
cut = np.quantile([c['at'] for c in C], .5); old = [c for c in C if c['at'] + 3600 < cut]; new = [c for c in C if c['at'] >= cut]
import datetime; print('callers are judged on calls before', datetime.datetime.fromtimestamp(cut, datetime.UTC).strftime('%d %B %Y'), 'and followed after:', len(old), 'and', len(new), 'callouts')
for s in ('5 minutes', '49 minutes'):
    by = collections.defaultdict(list)
    for c in old:
        if np.isfinite(c['r'][s, 0]): by[c['who']].append(c['r'][s, 0])
    rank = sorted(((np.mean(np.clip(v, -1, 1)), w) for w, v in by.items() if len(v) >= 8), reverse=True); n = len(rank)
    print(f'== sold after {s}; {n} callers with 8 or more earlier calls')
    for name, g in (('best tenth', rank[:n // 10]), ('best fifth', rank[:n // 5]), ('middle', rank[2 * n // 5:3 * n // 5]), ('worst fifth', rank[-n // 5:])):
        w = {x[1] for x in g}; seen = set(); G = []
        for c in new:
            if c['who'] in w and c['mint'] not in seen: seen.add(c['mint']); G.append(c)
        for late in (0, 1): line(f'{name} ({len(g)} callers, before {np.mean([x[0] for x in g]):+.1%}), minute {late}', [c['r'][s, late] for c in G], [c['mint'] for c in G])
print('== the callers who made their followers money before, by wins: 60% or more of 8+ earlier calls up after 5 minutes')
w = {k for k, v in by.items() if len(v) >= 8 and np.mean(np.array(v) > 0) >= .6}; G = [c for c in new if c['who'] in w]; line(f'{len(w)} callers', [c['r']['5 minutes', 1] for c in G], [c['mint'] for c in G])
print('== three or more different callers on one coin within 10 minutes, bought after the third')
M = collections.defaultdict(list)
for c in C: M[c['mint']].append(c)
G = []
for l in M.values():
    for i, c in enumerate(l):
        if len({x['who'] for x in l[:i + 1] if c['at'] - x['at'] <= 600}) >= 3: G.append(c); break
for s in ('5 minutes', '49 minutes'): line(s, [c['r'][s, 1] for c in G], [c['mint'] for c in G])
print('== had it already run? price 10 minutes before the callout against the callout, 5 minutes, minute 1')
for a, b, n in ((0, .5, 'had doubled or more'), (.5, .9, 'up 11% to 100%'), (.9, 1.1, 'flat'), (1.1, 99, 'had fallen')):
    G = [c for c in C if c['p'][0] > 0 and a <= c['p'][0] < b]; line(n, [c['r']['5 minutes', 1] for c in G], [c['mint'] for c in G])
