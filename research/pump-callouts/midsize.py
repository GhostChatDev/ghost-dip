# Test 66, last part, to describe only (chosen after looking): callouts on coins of 400 to 16,000 SOL, by what the caller's EARLIER calls did. Use: python3 midsize.py KARMADIR
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from score import *
C = load(sys.argv[1]); H = collections.defaultdict(list); G = []; seen = set()
for c in C:                                            # in order of time: a caller's record holds only calls that ended before this one
    past = [r for t, r in H[c['who']] if t + 3600 < c['at']]; c['n'] = len(past); c['avg'] = np.mean(np.clip(past, -1, 1)) if past else np.nan
    r = trade(c, 0, SALES['5 minutes'])
    if np.isfinite(r): H[c['who']].append((c['at'], r))
    if 400 <= c['usd'] * c['p'][AT] < 16000 and c['mint'] not in seen: seen.add(c['mint']); G.append(c)
mid = np.median([c['at'] for c in G]); val = lambda c, l, s: trade(c, l, SALES[s]) + cost(c) - (.053 if c['usd'] * c['p'][AT] < 1000 else .025)
groups = {'all': G, 'caller with 5+ calls, above -3%': [c for c in G if c['n'] >= 5 and c['avg'] > -.03], 'caller with 5+ calls, above 0': [c for c in G if c['n'] >= 5 and c['avg'] > 0], 'caller with 5+ calls, below -3%': [c for c in G if c['n'] >= 5 and c['avg'] <= -.03], 'new caller': [c for c in G if c['n'] < 5]}
for name, g in groups.items():
    for l in (0, 1):
        for s in ('5 minutes', '15 minutes', '49 minutes'): line(f'{name}, minute {l}, {s}', [val(c, l, s) for c in g], [c['mint'] for c in g])
for name in ('all', 'caller with 5+ calls, above 0'):
    for n, h in (('first half', [c for c in groups[name] if c['at'] < mid]), ('second half', [c for c in groups[name] if c['at'] >= mid])): line(f'{name}, {n}, minute 0, 5 minutes', [val(c, 0, '5 minutes') for c in h], [c['mint'] for c in h])
