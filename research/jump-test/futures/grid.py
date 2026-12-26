# One table: hours down, coins across. Hours without trades keep the last price; before the first and after the last hour of a coin it is empty.
import numpy as np,glob,os,time
H0=1567296000//3600 # 1 Sep 2019
HN=(1796083200)//3600 # 1 Dec 2026 00:00
def make():
    S=[];X=[]
    for f in sorted(glob.glob('k/*.npz')):
        a=np.load(f)['a']
        if len(a)<200: continue
        S.append(os.path.basename(f)[:-4]);X.append(a)
    T=HN-H0;N=len(S);A={k:np.full((T,N),np.nan,np.float32) for k in 'OHLC'};A['V']=np.zeros((T,N),np.float32);A['B']=np.zeros((T,N),np.float32);A['K']=np.zeros((T,N),np.float32);last=np.zeros(N,int);first=np.zeros(N,int)
    for j,a in enumerate(X):
        i=(a[:,0]//3600).astype(int)-H0;k=(i>=0)&(i<T)&(a[:,1:5]>0).all(1);a=a[k];i=i[k]
        if not len(i): last[j]=-1;continue
        for q,c in zip('OHLC',(1,2,3,4)): A[q][i,j]=a[:,c]
        A['V'][i,j]=a[:,5];A['K'][i,j]=a[:,6];A['B'][i,j]=a[:,7];first[j]=i[0];last[j]=i[-1]
        s=slice(i[0],i[-1]+1);c=A['C'][s,j];has=~np.isnan(c);ix=np.maximum.accumulate(np.where(has,np.arange(len(c)),0));c=c[ix];A['C'][s,j]=c
        for q in 'OHL':
            z=A[q][s,j];z[~has]=c[~has];A[q][s,j]=z
    for k,v in A.items(): np.save(f'g_{k}.npy',v)
    np.save('g_S.npy',np.array(S));np.save('g_first.npy',first);np.save('g_last.npy',last);print('table',T,'hours',N,'coins')
def fundgrid():
    S=np.load('g_S.npy');T=HN-H0;F=np.zeros((T,len(S)),np.float32);n=0
    for j,s in enumerate(S):
        f=f'f/{s}.npy'
        if not os.path.exists(f): continue
        a=np.load(f)
        if not len(a): continue
        i=np.round(a[:,0]/3600).astype(int)-H0;k=(i>=0)&(i<T);np.add.at(F[:,j],i[k],a[k,1]);n+=1
    np.save('g_F.npy',F);print('funding of',n,'coins') # F[i,j] = paid by longs to shorts at the start of hour i
if __name__=='__main__':
    t=time.time();make();fundgrid();print(round(time.time()-t),'s')
