# The hours the practice would read for every coin that turned 30 days old in 2025-26: written as day files for the JavaScript code. And the bets of the test.
import numpy as np,json
from b1 import *
from tp import one2
import b6;b6.V=np.array(G['V']);from b6 import events
O,H,L,C,V,F=[np.array(G[k]) for k in 'OHLCVF'];A,B=hour(2025,1),hour(2026,12)
I,J=events(30,'coin down since listed',C,None,first,last,np.zeros(len(C)),A,B);k=I+72<B
bets=lambda F:[[S[int(x[1])],int(x[0])+H0,float(x[2]),int(x[3]),int(x[4]),bool(x[5])] for x in one2(I[k],J[k],O,H,L,C,F,last,.05,.2,.5,72,5,True,True,0.)]
r=bets(F);r0=bets(np.zeros_like(F));json.dump(r0,open('bets0.json','w'));out={}
for j in range(len(S)):
    f=int(first[j]);e=f+721
    if not(A-48<=e<B+48): continue
    d={}
    for a,b in ((f,f+48),(e-72,e+97)):
        for h in range(max(a,f),min(b,len(C))):
            if C[h,j]>0:
                t=h+H0;d.setdefault(t//24,{})[t]=[t*3600000,*[float(x) for x in (O[h,j],H[h,j],L[h,j],C[h,j],V[h,j])]]
    out[S[j]]={'first':int((f+H0)//24),'days':{q:list(v.values()) for q,v in d.items()}}
json.dump(out,open('days.json','w'));print('coins',len(out),'bets in the test',len(r),'average before costs, with funding',np.mean([x[2] for x in r]).round(5),'without',np.mean([x[2] for x in r0]).round(5))
