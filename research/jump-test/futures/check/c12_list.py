import numpy as np
from eng import *
C=load()
x=[(d['t0'],s) for s,d in C.items() if d['t0']>=ts(2025,10,1)]
x.sort()
print(len(x)); print(' '.join(f"{s[:-4] if s.endswith('USDT') else s}@{T(t)[2:10]}" for t,s in x))
