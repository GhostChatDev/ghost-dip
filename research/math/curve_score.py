# Test 65: the three frozen rules, once, on recording B. Use: python3 curve_score.py A.jsonl B.jsonl     Rules and marks: CURVE-PASS-MARKS.md
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from curve_search import *
def table(F, L, base): R = np.column_stack([np.searchsorted(base[:, k], F[:, k]) / len(base) - .5 for k in range(F.shape[1])] + [L / 50 - 1]); return np.column_stack([np.ones(len(R)), R, R ** 2, R[:, :1] * R[:, 1:], R[:, 2:3] * R[:, 3:]])
RULES = {'1 formula': (.6, .6, .15, 120, 110.), '2 maker 25%, 10 SOL': (.3, .1, 0., 15, 110.), '3 maker 50%, 3 SOL': (.3, .1, .15, 15, 110.)}
def picks(name, W, F, says):
    L = LEVELS[W[:, 1]]
    k = says if name[0] == '1' else (F[:, 7] >= .25) & (F[:, 3] >= 10) & (L >= 45) & (L <= 80) if name[0] == '2' else (F[:, 7] >= .5) & (F[:, 3] >= 3) & (L >= 45) & (L <= 80)
    k = np.nonzero(k)[0]; return k[np.unique(W[k, 0], return_index=True)[1]]           # one bet a coin: the first height at which it holds
if __name__ == '__main__':
    CA, _ = load(sys.argv[1]); CB, info = load(sys.argv[2]); print(info); ex = [RULES['1 formula']]
    W, F, Y = rows(CA, exits=ex); y = Y[:, 0]; ok = np.isfinite(y); base = np.sort(F, axis=0); X = table(F, LEVELS[W[:, 1]], base)
    A = X[ok]; w = np.linalg.solve(A.T @ A + 30 * np.eye(A.shape[1]), A.T @ np.clip(y[ok], -1, 1)); line = np.quantile(X[ok] @ w, .95)
    WB, FB, YB = rows(CB, exits=list(RULES.values())); Y6 = rows(CB, late=6000, exits=list(RULES.values()))[2]; says = table(FB, LEVELS[WB[:, 1]], base) @ w > line; rng = np.random.default_rng(2)
    for e, name in enumerate(RULES):
        p = picks(name, WB, FB, says); r = YB[p, e]; keep = np.isfinite(r); p, r = p[keep], r[keep]; late = Y6[p, e]; late = late[np.isfinite(late)]
        if len(r) < 4: print(name, len(r), 'trades: not judged'); continue
        pool = {l: YB[(WB[:, 1] == l) & np.isfinite(YB[:, e]), e] for l in set(WB[p, 1])}
        luck = np.mean([np.mean([rng.choice(pool[l]) for l in WB[p, 1]]) < r.mean() for _ in range(1000)])
        good = [len(r) >= 50, r.mean() > 0 and without3(r) > 0, luck >= .98, late.mean() > 0]
        print(f'{name}: {len(r)} coins, {r.mean():+.1%} each, without 3 best {without3(r):+.1%}, won {np.mean(r > 0):.0%}, 6 s late {late.mean():+.1%}, better than random coins at that height in {luck:.0%} | marks {good} |', 'PASS' if all(good) else 'NOT JUDGED (too few)' if not good[0] and good[1] else 'FAIL')
