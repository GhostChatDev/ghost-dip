# Is the code right? The same rule, the same months and only the coins that also trade on Hyperliquid; then other volume floors.
import json,os,time,numpy as np
from b1 import *
O,H,L,C,V,F=[np.array(G[k]) for k in 'OHLCVF'];Z=np.load('z4.npy');D=np.load('d4.npy');b=S.index('BTCUSDT');bt=np.full(len(C),np.nan);bt[24:]=C[24:,b]/C[:-24,b]-1;up=bt>0
hl={f[:-5] for f in os.listdir('../hlres/data')}
def onhl(s):
    q=s[:-4];return q in hl or ('k'+q.replace('1000','',1) in hl if q.startswith('1000') else False)
M=np.array([onhl(s) for s in S]);print('futures coins that are also on Hyperliquid',M.sum(),'of',len(S))
def go(name,mask,vol,a,b_,thr=4,cond=up,slots=2,yrs=False):
    I,J,z=signals(np.where(mask[None],Z,np.nan),D,cond,thr,vol,a,b_);r=book(I,J,z,O,H,L,C,F,last,.06,.15,12,slots,True);show(name,r,years=yrs);return r
w0,w1=hour(2026,6,8),hour(2026,12)-13;a0=200;m1=hour(2026,6)
for v in (1e6,1e7,3e7,1e8): go(f'  8 Jun-30 Nov 2026, Hyperliquid coins, ${v/1e6:.0f}M+',M,v,w0,w1)
for v in (1e6,1e7,3e7,1e8): go(f'  before June 2026, Hyperliquid coins, ${v/1e6:.0f}M+',M,v,a0,m1)
A=np.ones(len(S),bool)
for v in (1e7,3e7,1e8): go(f'  before June 2026, all coins, ${v/1e6:.0f}M+',A,v,a0,m1,yrs=v==3e7)
