# B7: collect the funding without a price bet (hold the coin, bet the same amount on its fall). Picked on 2020-2024; "score" runs the pick once on 2025-2026.
import numpy as np,json,os,sys,time,calendar
from b1 import G,S,first,hour,H0
from grid import HN
O,H,C,V,F=[np.array(G[k]) for k in 'OHCVF'];T,N=C.shape
# The store's monthly files go on after the exchange closed a future: the last price, repeated, with no trade. A future is over after its last trade.
last=np.where((V>0).any(0),T-1-np.argmax(V[::-1]>0,axis=0),-1)
def spot_table():
    P=json.load(open('spotmap.json'));SO=np.full((T,N),np.nan);SC=np.full((T,N),np.nan);unit=np.ones(N)
    for j,s in enumerate(S):
        if s not in P or not os.path.exists(f's/{P[s][0]}.npz'): continue
        a=np.load(f's/{P[s][0]}.npz')['a'];unit[j]=P[s][1]
        if not len(a): continue
        i=(a[:,0]//3600).astype(int)-H0;k=(i>=0)&(i<T)&(a[:,1:5]>0).all(1);a=a[k];i=i[k]
        if not len(i): continue
        SO[i,j]=a[:,1];SC[i,j]=a[:,4];sl=slice(i[0],i[-1]+1);c=SC[sl,j];has=~np.isnan(c);ix=np.maximum.accumulate(np.where(has,np.arange(len(c)),0))
        c=c[ix];SC[sl,j]=c;o=SO[sl,j];o[~has]=c[~has];SO[sl,j]=o
    return SO,SC,unit
def run(K,floor,a,b,cost=.004,SO=None,SC=None,unit=None):
    leg=305./K;pnl=np.zeros(b-a+1);held={};log=[];parts=np.zeros(3) # funding, price of the two legs together, costs
    def add(k,x,part): pnl[k-a]+=x;parts[part]+=x
    def close(j,k,fo,so,why):
        p=held.pop(j);add(k,leg*((so-p['sp'])/p['s0']-(fo-p['fp'])/p['f0']),1);add(k,-leg*cost/2,2);log.append((j,p['e'],k,why))
    vol=np.zeros((T+1,N));np.cumsum(V,0,dtype=np.float64,out=vol[1:]);fc=np.zeros((T+1,N));np.cumsum(F,0,dtype=np.float64,out=fc[1:])
    for k in range(a,b):
        d=k+H0
        # 1. what is held goes on for this hour: the funding, then the prices up to this hour's close (or out at its open, below)
        for j in list(held):
            p=held[j]
            if k>last[j]: close(j,k,p['fp'],p['sp'],'the future was taken off');continue
            add(k,leg*F[k,j]*O[k,j]/p['f0'],0)
        # 2. 01:00 UTC: act on the look taken at 00:00
        if d%24==1 and k-1>=168:
            i=k-1
            got=fc[i+1]-fc[max(i-71,0)] # funding of the 72 hours up to the look
            day=(vol[i]-vol[i-168])/7
            with np.errstate(invalid='ignore',divide='ignore'): basis=C[i]/(SC[i]*unit)
            ok=(day>=1e7)&(got/3>floor+1e-9)&(basis>.85)&(basis<1.15)&(O[k]>0)&(SO[k]>0)&(last>=k)&(first<=i-168) # above the floor, not at it
            idx=np.nonzero(ok)[0];want=list(idx[np.argsort(-got[idx],kind='stable')][:K])
            for j in list(held):
                if j not in want: p=held[j];close(j,k,O[k,j] if O[k,j]>0 else p['fp'],SO[k,j] if SO[k,j]>0 else p['sp'],'dropped') # a market that has closed: its last price
            for j in want:
                if j in held or len(held)>=K: continue
                held[j]={'e':k,'f0':O[k,j],'s0':SO[k,j],'fp':O[k,j],'sp':SO[k,j]};add(k,-leg*cost/2,2)
        # 3. to the close of the hour; a jump of 60% in the future closes both legs
        for j in list(held):
            p=held[j];fn=C[k,j];sn=SC[k,j] if SC[k,j]>0 else p['sp']
            add(k,leg*((sn-p['sp'])/p['s0']-(fn-p['fp'])/p['f0']),1);p['fp']=fn;p['sp']=sn
            if H[k,j]>=p['f0']*1.6: close(j,k,fn,sn,'jump of 60%')
    for j in list(held): p=held[j];close(j,b,p['fp'],p['sp'],'end')
    days=(b-a)//24;D=pnl[:days*24].reshape(days,24).sum(1);D[-1]+=pnl[days*24:].sum();W=D[:days//7*7].reshape(-1,7).sum(1)
    return dict(total=pnl.sum(),a_day=pnl.sum()/days,days_up=(D>0).mean(),weeks_up=(W>0).mean(),weeks=len(W),best5=np.sort(W)[:-5].sum()+D[days//7*7:].sum(),
        worst_week=W.min(),worst_day=D.min(),drop=(np.maximum.accumulate(np.concatenate([[0],np.cumsum(D)]))-np.concatenate([[0],np.cumsum(D)])).max(),
        holds=len(log),hours=np.mean([x[2]-x[1] for x in log]) if log else 0,funding=parts[0],price=parts[1],costs=parts[2],coins=len({x[0] for x in log}),
        jumps=sum(x[3]=='jump of 60%' for x in log),taken_off=sum(x[3]=='the future was taken off' for x in log))
def show(name,r):
    print(f"{name}: ${r['total']:+.2f} in all, ${r['a_day']:+.3f} a day on $610, days up {r['days_up']:.0%}, weeks up {r['weeks_up']:.0%} of {r['weeks']}, without best 5 weeks ${r['best5']:+.2f}, worst week ${r['worst_week']:+.2f}, worst day ${r['worst_day']:+.2f}, deepest fall ${r['drop']:.2f}\n    funding ${r['funding']:+.2f}, the two legs' prices ${r['price']:+.2f}, costs ${r['costs']:+.2f}; {r['holds']} holds on {r['coins']} coins, {r['hours']:.0f} hours each; {r['jumps']} closed by a 60% jump, {r['taken_off']} by a future taken off",flush=True)
if __name__=='__main__':
    t0=time.time();SO,SC,unit=spot_table();print('coins with a normal market',int((~np.isnan(SC)).any(0).sum()),'of',N,flush=True)
    A,B,E=hour(2020,1),hour(2025,1),hour(2026,12)-1
    res=[]
    for K in (1,2,3,5):
        for fl in (0.,.001,.003):
            r=run(K,fl,A,B,SO=SO,SC=SC,unit=unit);res.append((r['weeks_up']>.5,r['a_day'],K,fl,r));show(f'pick 2020-2024, K={K}, floor {fl:.1%} a day',r)
    pool=[x for x in res if x[0]] or res;best=max(pool,key=lambda x:x[1]);K,fl=best[2],best[3]
    print(f"\nfrozen: K={K}, floor {fl:.1%} a day ({sum(x[0] for x in res)} of {len(res)} settings were up in more than half of the weeks)",flush=True)
    if len(sys.argv)>1:
        r=run(K,fl,B,E,SO=SO,SC=SC,unit=unit);show('\nSCORE ONCE 2025-2026',r)
        r6=run(K,fl,B,E,cost=.006,SO=SO,SC=SC,unit=unit);print(f"at 0.6% cost: ${r6['total']:+.2f} in all, weeks up {r6['weeks_up']:.0%}")
        marks=[r['weeks_up']>.5,r['total']>0,r['best5']>0,r6['total']>0]
        print('marks',[bool(x) for x in marks],'->','PASS' if all(marks) else 'FAIL')
    print(round(time.time()-t0),'s')
