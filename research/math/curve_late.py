# Test 65, to describe only: the last stretch of the curve, with every classic coin first seen below the height. Use: python3 curve_late.py A.jsonl [B.jsonl]
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from curve_search import *
import collections
def every(path):
    raw = collections.defaultdict(list); robot = set()
    for l in open(path):
        try: x = json.loads(l)
        except ValueError: continue
        if x[0] != 't': continue
        if x[7] == ROBOT: robot.add(x[2])
        b = x[6] - (x[4] if x[3] else -x[4])
        if x[5] > 0 and b > 0 and abs(x[4] / x[5] * K / (x[6] * b) - 1) < .003: raw[x[2]].append(x)
    for m, l in raw.items():
        if m in robot: continue
        first = l[0][6] - (l[0][4] if l[0][3] else -l[0][4])
        if abs(first - 30) < .05: l = order(l)[0]
        yield first, np.maximum.accumulate(np.array([a[1] for a in l], np.int64)), np.array([a[6] for a in l]), x[1]
SALES = [('+30%, no stop, 2 min', .3, 1., 0., 120), ('15% under its top, 2 min', 99., 1., .15, 120), ('hold to the end, 30 min', 99., 1., 0., 1800)]
got = [list(every(p)) for p in sys.argv[1:]]
for L in (80, 90, 100):
    for name, *s in SALES:
        parts = [np.array([bet(t, v, np.argmax(v >= L), 3000, 1., s[0], s[1], s[2], s[3] * 1000, 110., 2 ** 62)[0] for first, t, v, end in g if first < L and v.max() >= L and np.argmax(v >= L) > 0]) for g in got]
        parts = [p[np.isfinite(p)] for p in parts]; r = np.concatenate(parts)
        print(f'{L:4} SOL, {name:26}', ' | '.join(f'{len(p)} coins {p.mean():+.1%}' for p in parts), f'| together {len(r)}: {r.mean():+.1%} +-{1.96 * r.std() / len(r) ** .5:.1%}, without 3 best {without3(r):+.1%}, won {np.mean(r > 0):.0%}')
