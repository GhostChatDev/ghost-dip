#!/usr/bin/env python3
"""The search of README.md. Use: python3 search.py CALLSDIR"""
import json,sys,os,random
from multiprocessing import Pool
D=sys.argv[1];EX=[(8,8,5),(16,8,5),(30,15,15),(50,20,30),(100,30,60)]
WHEN=['up2.55+','up5+','up15+','up2.55-15','dip','newhigh'];SIZE=[('5-8k',5e3,8e3),('8-60k',8e3,6e4),('60k-1M',6e4,1e6),('all',5e3,1e6)];AGE=[0,30,120]
def coin(f):
    b=json.load(open(D+'/p/'+f));out=[];n=len(b);born=b[0][0] if b else 0
    for i in range(3,n-1):
        t,o,h,l,c,_=b[i];cap=c*1e9
        if not 5e3<=cap<=1e6 or b[i+1][0]-t>120:continue
        lo=[x[3] for x in b[max(0,i-3):i] if x[0]>=t-120]
        if not lo or min(lo)<=0:continue
        up=c/min(lo)-1
        if up<.0255 and not c/b[i-1][4]-1>=.0255:continue
        if sum(x[5] for x in b[max(0,i-5):i+1] if x[0]>t-300)<500:continue
        past=[x[2] for x in b[max(0,i-30):i] if x[0]>=t-1800];hi=max(past);w=set()
        if up>=.0255:
            w.add('up2.55+')
            if up>=.05:w.add('up5+')
            if up>=.15:w.add('up15+')
            else:w.add('up2.55-15')
            if c>hi:w.add('newhigh')
        if .5<=c/hi<=.8 and c/b[i-1][4]-1>=.0255:w.add('dip')
        if not w:continue
        p=b[i+1][1]
        if p<=0:continue
        cost=5.3 if cap<=6e4 else 3.;res=[]
        for tp,sl,mins in EX:
            end=b[i+1][0]+60*mins;r=None;j=i+1;last=1
            while j<n and b[j][0]<end:
                x=b[j];last=x[4]/p
                if x[3]/p<=1-sl/100:r=min(1-sl/100,x[1]/p);break
                if x[2]/p>=1+tp/100:r=1+tp/100;break
                j+=1
            res.append((100*((r if r is not None else last)-1)-cost,b[min(j,n-1)][0]+60))
        out.append((t,cap,(t-born)/60,w,res))
    return f[:-5],out
def run(coins,when,lo,hi,age,e):
    R=[]
    for c in coins:
        free=0
        for t,cap,a,w,res in c:
            if t<free or when not in w or not lo<=cap<=hi or a<age:continue
            p,end=res[e];R.append(p);free=end+(3600 if p<0 else 0)
    return R
mean=lambda l:sum(l)/len(l) if l else float('nan')
def say(n,l):print(f"{n:52} {len(l):4} trades, {mean(l):+6.2f}% each, up {100*sum(x>0 for x in l)/max(1,len(l)):.0f}%, without best 3 {mean(sorted(l)[:-3]):+.2f}%, at $61 {.61*sum(l):+.0f} dollars")
if __name__=='__main__':
    F=sorted(os.listdir(D+'/p'))
    with Pool(3) as p:C=dict(p.map(coin,F,8))
    k=sorted(C);random.Random(21).shuffle(k);A=[C[x] for x in k[::2]];B=[C[x] for x in k[1::2]];T=[]
    for w in WHEN:
        for s,lo,hi in SIZE:
            for a in AGE:
                for e in range(5):T.append((run(A,w,lo,hi,a,e),(w,s,a,EX[e]),(w,lo,hi,a,e)))
    G=sorted((x for x in T if len(x[0])>=60),key=lambda x:-mean(x[0]))
    print('coins',len(A),len(B),'mixes with 60+ trades',len(G),'of',len(T),'| above 0 on half A:',sum(mean(x[0])>0 for x in G));print('-- half A, best 5')
    for l,n,_ in G[:5]:say(str(n),l)
    print('-- half B, once');say('PICKED '+str(G[0][1]),run(B,*G[0][2]));say('OWNER 2.55%, +8/-8, 5 min',run(B,'up2.55+',5e3,1e6,0,0));say('TODAY 15%, +8/-8, 5 min',run(B,'up15+',5e3,1e6,0,0))
