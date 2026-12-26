#!/usr/bin/env python3
"""The study of README.md. Use: python3 study.py CALLSDIR"""
import json,sys,os,random
import numpy as np
from multiprocessing import Pool
D=sys.argv[1];EX=[(8,8,5),(16,8,5),(30,15,15),(50,20,60),(100,30,60)]
FEAT=['size','rise 2 min','rise 5 min','rise 15 min','under 30-min high','age','volume 1 min / size','volume 5 min / size','jumpiness','callers 5 min','callers so far']
calls={}
for r in json.load(open(D+'/calls.json')):calls.setdefault(r['m'],[]).append((r['t']/1000,r['w']))
def coin(f):
    m=f[:-5];b=json.load(open(D+'/p/'+f));n=len(b);out=[]
    if n<8 or m not in calls:return m,[]
    ct=sorted(calls[m]);T=[x[0] for x in b];born=T[0]
    for i in range(5,n-1):
        t,_,_,_,c,v=b[i];now=t+60;cap=c*1e9
        if not 5e3<=cap<=1e6 or now<ct[0][0] or T[i+1]-t>120 or b[i+1][1]<=0:continue
        w=lambda s:[x for x in b[max(0,i-s):i+1] if x[0]>t-60*s]
        five=w(5);v5=sum(x[5] for x in five)
        if v5<500:continue
        lo2=min(x[3] for x in b[max(0,i-3):i] if x[0]>=t-120) if T[i-1]>=t-120 else c
        hi=max(x[2] for x in w(30));ten=[x[4] for x in w(10)];jump=float(np.std(np.diff(np.log(ten)))) if len(ten)>2 and min(ten)>0 else 0.
        ft=[np.log(cap),c/max(lo2,1e-15)-1,c/five[0][1]-1,c/w(15)[0][1]-1,1-c/hi,now-born,v/cap,v5/cap,jump,len({a for s,a in ct if now-300<s<=now}),len({a for s,a in ct if s<=now})]
        p=b[i+1][1];cost=5.3 if cap<=6e4 else 3.;res=[]
        for tp,sl,mins in EX:
            end=T[i+1]+60*mins;last=1.;why=2;e=T[i+1]
            for x in b[i+1:]:
                if x[0]>=end:break
                last=x[4]/p;e=x[0]
                if x[3]/p<=1-sl/100:last=min(1-sl/100,x[1]/p);why=1;break
                if x[2]/p>=1+tp/100:last=1+tp/100;why=0;break
            res.append((100*(last-1)-cost,e+60,why))
        out.append((now,ft,res))
    return m,out
def flat(C):
    X=np.array([x[1] for c in C for x in c],float);Y=np.array([[r[0] for r in x[2]] for c in C for x in c]);W=np.array([[r[2] for r in x[2]] for c in C for x in c]);g=np.array([k for k,c in enumerate(C) for _ in c]);return X,Y,W,g
class Model:
    def __init__(s,X,y,g,lam):
        s.q=[np.quantile(X[:,j],np.linspace(0,1,41)) for j in range(X.shape[1])];Z=s.z(X);w=1/np.bincount(g)[g] # every coin counts the same
        y=np.clip(y,*np.quantile(y,[.01,.99]));s.m=(Z*w[:,None]).sum(0)/w.sum();s.y0=(y*w).sum()/w.sum();A=Z-s.m
        s.b=np.linalg.solve((A*w[:,None]).T@A+lam*np.eye(A.shape[1])*w.sum()/len(w),(A*w[:,None]).T@(y-s.y0))
    def z(s,X):
        R=np.column_stack([np.interp(X[:,j],np.maximum.accumulate(s.q[j]+np.arange(41)*1e-12),np.linspace(-1,1,41)) for j in range(X.shape[1])]);k=R.shape[1]
        return np.column_stack([R]+[R[:,i]*R[:,j] for i in range(k) for j in range(i,k)])
    def __call__(s,X):return s.y0+(s.z(X)-s.m)@s.b
def trades(C,score,cut,e):
    out=[];i=0
    for c in C:
        free=0
        for now,_,res in c:
            if now>=free and score[i]>=cut:p,end,_=res[e];out.append(p);free=end+(3600 if p<0 else 0)
            i+=1
    return out
mean=lambda l:float(np.mean(l)) if len(l) else float('nan')
def say(n,l):print(f"{n:46} {len(l):4} trades, {mean(l):+6.2f}% each, up {100*np.mean(np.array(l)>0) if len(l) else 0:.0f}%, without best 3 {mean(sorted(l)[:-3]):+.2f}%")
if __name__=='__main__':
    F=sorted(os.listdir(D+'/p'))
    with Pool(3) as p:C=[c for _,c in sorted(p.map(coin,F,8)) if c]
    random.Random(22).shuffle(C);A,B=C[::2],C[1::2];XA,YA,WA,gA=flat(A);XB,YB,WB,gB=flat(B);print('coins',len(A),len(B),'minutes',len(XA),len(XB))
    print('\n1. THE MATH, all minutes, every coin counted the same');X,Y,W,g=flat(C);w=1/np.bincount(g)[g]
    for k,(tp,sl,mins) in enumerate(EX):
        hit=(w*(W[:,k]==0)).sum();stop=(w*(W[:,k]==1)).sum();c=4.9;print(f"+{tp}/-{sl} {mins:2} min: a fair coin wins {100*sl/(tp+sl):.0f}%, needed after costs {100*(sl+c)/(tp+sl):.0f}%, really {100*hit/(hit+stop):.0f}% | average {np.average(Y[:,k],weights=w):+.2f}% after costs")
    print('\n2. EACH NUMBER, half A, +30/-15 15 min: average after costs from its lowest fifth to its highest');wa=1/np.bincount(gA)[gA]
    for j,n in enumerate(FEAT):
        q=np.quantile(XA[:,j],[.2,.4,.6,.8]);b=np.digitize(XA[:,j],q);print(f"{n:22}",' '.join(f"{np.average(YA[b==k,2],weights=wa[b==k]):+6.1f}" if (b==k).any() else '     -' for k in range(5)))
    print('\n3. THE RULE');fold=np.array([k%5 for k in range(len(A))])[gA];best=None
    for e in range(5):
        for lam in (30,300,3000):
            pred=np.zeros(len(XA))
            for k in range(5):tr=fold!=k;_,gg=np.unique(gA[tr],return_inverse=True);pred[~tr]=Model(XA[tr],YA[tr,e],gg,lam)(XA[~tr])
            l=trades(A,pred,np.quantile(pred,.95),e)
            if len(l)>=40 and (best is None or mean(l)>best[0]):best=(mean(l),e,lam,l)
    _,e,lam,l=best;say(f'half A, left-out coins, sale {EX[e]}, {lam}',l);M=Model(XA,YA[:,e],gA,lam);cut=np.quantile(M(XA),.95);sB=M(XB);lB=trades(B,sB,cut,e)
    say('HALF B, ONCE',lB);say('half B, any minute',trades(B,np.random.default_rng(1).random(len(XB)),.95,e));print('what it buys on half B (middle value), against all minutes:')
    for j,n in enumerate(FEAT):print(f"   {n:22} {np.median(XB[sB>=cut,j]) if (sB>=cut).any() else float('nan'):10.3f}   all {np.median(XB[:,j]):10.3f}")
