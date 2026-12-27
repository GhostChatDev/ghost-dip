#!/usr/bin/env python3
"""Minute files of the entry days, or hour files of new days, from Binance's public store. Use: python3 fetch.py DATADIR minutes|december SECONDS. Can be started again."""
import json,sys,os,io,time,zipfile,pickle,urllib.request,urllib.error,concurrent.futures as cf
D,what,LIM=sys.argv[1],sys.argv[2],float(sys.argv[3]);T0=time.time();B='https://s3-ap-northeast-1.amazonaws.com/data.binance.vision/data/futures/um/daily/klines/';os.makedirs(D+'/m1',exist_ok=True);os.makedirs(D+'/dec',exist_ok=True)
day=lambda t:time.strftime('%Y-%m-%d',time.gmtime(t))
if what=='minutes':
    X=pickle.load(open(D+'/events.pkl','rb'));W=sorted({(x[1],day(x[0]+3600)) for x in X if x[2]>=20 and x[3]<=-.03 and x[0]>=1735689600});J=[(f'{s}/1m/{s}-1m-{d}.zip',f'{D}/m1/{s}-{d}.csv') for s,d in W]
elif what=='decminutes':
    X=pickle.load(open(D+'/dec.pkl','rb'));W=sorted({(x[1],day(x[0]+3600)) for x in X});J=[(f'{s}/1m/{s}-1m-{d}.zip',f'{D}/m1/{s}-{d}.csv') for s,d in W]
else:
    spot=json.load(open(D+'/spotmap.json'));J=[(f'{s}/1h/{s}-1h-2026-12-{d:02d}.zip',f'{D}/dec/{s}-{d:02d}.csv') for s in sorted(spot) for d in range(1,27)]
J=[j for j in J if not os.path.exists(j[1])]
def get(j):
    if time.time()-T0>LIM:return None
    for k in range(4):
        try:
            z=zipfile.ZipFile(io.BytesIO(urllib.request.urlopen(B+j[0],timeout=20).read()));t=z.read(z.namelist()[0]);break
        except urllib.error.HTTPError as e:
            if e.code==404:t=b'';break
            time.sleep(1+k)
        except Exception:time.sleep(1+k)
    else:return False
    open(j[1]+'.new','wb').write(t);os.replace(j[1]+'.new',j[1]);return True
with cf.ThreadPoolExecutor(48) as ex:R=list(ex.map(get,J))
print(what,'to do',len(J),'done',sum(r is True for r in R),'failed',sum(r is False for r in R),'left',sum(r is None for r in R),round(time.time()-T0),'s')
