# Test 68, the look: does money follow when several callers BUY one coin? Counted from their own first buys on the chain (before they call), not from the callouts.
# Use: python3 crowd.py KARMADIR. Only buys that were followed by a callout are in the data, which is too kind: it says so in the journal.
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from score import *
C = [c for c in load(sys.argv[1]) if c['before'] is not None and c['before'] <= 0]; by = collections.defaultdict(list)
for c in C: c['bought'] = c['at'] + c['before']; by[c['mint']].append(c)
def price(l, t):                                       # the coin's price at time t (share of nothing in common: each callout has its own base), from a callout whose minutes hold t and t + 15 min
    for c in l:
        i = (t - c['at']) / 60 + AT
        if 0 <= i and i + 16 <= 70: return c, int(math.ceil(i))
    return None, None
mid = np.median([c['at'] for c in C]); G = {}
for need, window in ((1, 600), (2, 600), (2, 1800), (3, 1800), (4, 3600)):
    for m, l in by.items():
        l = sorted(l, key=lambda c: c['bought'])
        for k, c in enumerate(l):
            who = {x['who'] for x in l[:k + 1] if c['bought'] - x['bought'] <= window}
            if len(who) >= need:
                # known at that moment: the buy itself. Ours comes at the end of the next full minute
                x, i = price(l, c['bought'] + 5)
                if x is not None and x['p'][i] > 0: G.setdefault((need, window), []).append((m, x, i, c['bought'], x['usd'] * x['p'][i]))
                break
def r(x, i, hold): e = x['p'][i]; j = min(i + hold, 70); return x['p'][j] / e - 1
for key, l in G.items():
    print(f'-- {key[0]} callers within {key[1] // 60} minutes: {len(l)} coins')
    for name, a, b in (('all', 0, 9e99), ('under 400 SOL', 0, 400), ('400 to 16,000 SOL', 400, 16000)):
        for hold in (5, 15, 40):
            g = [q for q in l if a <= q[4] < b]; line(f'{name}, sold after {hold} min', [r(q[1], q[2], hold) - (.053 if q[4] < 1000 else .025) for q in g], [q[0] for q in g])
    g = [q for q in l if 400 <= q[4] < 16000]
    for n, h in (('first half', [q for q in g if q[3] < mid]), ('second half', [q for q in g if q[3] >= mid])): line(f'400 to 16,000 SOL, 15 min, {n}', [r(q[1], q[2], 15) - (.053 if q[4] < 1000 else .025) for q in h], [q[0] for q in h])
