import numpy as np, pandas as pd, json
from eng import *
C=load(); b=C['BTCUSDT']; br=pd.Series(np.r_[np.nan,np.diff(np.log(b['g'][:,3]))],index=b['t0']+np.arange(len(b['g']))*H)
TR=set('''XAU XAG TSLA XPD XPT HOOD INTC AMZN CRCL MSTR COIN PLTR COPPER EWY EWJ PAYP GOOGL META NVDA XAUT PAXG BZ CL NATGAS AAPL QQQ SPY TSM MU SNDK AVGO BABA MSFT AMD QCOM USAR CSCO DIS HD LITE ORCL UBER MRVL SOXL BRKB CRWV FLNC JPM V WMT DRAM RKLB CBRS SPCX OPENAI ARM BE COHR NBIS WDC ASTS BBX EWT LLY NOK NVO HYUNDAI SAMSUNG SKHYNIX ANTHROPIC CRM DELL IBM IREN NOW ONDS AAOI AMAT AXTI BX CRDO CRWD HPE IWM COST EBAY HIMS NFLX URNM DKNG EWZ GME RIVN XLE ZM ADBE ASML BMNR GLW STXX UVXY ALAB CIEN KLAC KORU LRCX SMCI SONY MVLL SQQQ TQQQ CAT FLEX KSTR STRC TER TTWO TXN FWDI INTW SNXX WEN XBI APP GEV SNOW VRT SKHY MUU SOXS TZA MINIMAX ZHIPU PANW PENG SHAZ SOFI HK0700 HK1810 TENCENT POPMART BITO TBT TMF GS PYPL SMH GIGADEV KO RDDT CSOPSAMSUNG2L CSOPSKHYNIX2L KUAISHOU MEITUAN HANMI KODEX200 LGELECTRONICS NAVER SAMSUNGEM ZHONGJI GDX LYTE NET SHOP VST CXMT UNITREE DJT MRNA RAM SKDD SKUU IONQ MARA MRK PDD TEM HK0625 DDOG GTLB MDB NVDL TEAM TSLL ZS GPRO BYD HK0992 AGPU AMC ANET APLD CYPH HUT PATH USDBRL MOONSHOT OURA CVNA OKLO RUM TWST XOM ACN BWET CRML MP NKE SECZ UNH AKAM MCD USDEX VKTX MSTU RDW SNPS ZCSH BAC CEG IBKR ABBV EIDO EQT STM AMGN EWZS MELI OXY PFE SMR FRHC ARTY CCJ ETN IBIT IGV SOXX AMDL JNJ NIO HK1888 XIAOMI'''.split())
rows=[]
for s,d in C.items():
    if d['t0']<ts(2024,11,25): continue
    g=d['g']; n=min(len(g),24*90); t=d['t0']+np.arange(n)*H; r=np.r_[np.nan,np.diff(np.log(g[:n,3]))]
    wd=((t//86400+3)%7); we=wd>=5; hr=(t//H)%24
    m=np.arange(n)>=48
    a=np.nanmean(np.abs(r[m&we])); c=np.nanmean(np.abs(r[m&~we]))
    q=br.reindex(t).values; ok=m&~np.isnan(r)&~np.isnan(q)
    cb=np.corrcoef(r[ok],q[ok])[0,1] if ok.sum()>100 else np.nan
    rows.append((s,T(d['t0']),a/c if c>0 else np.nan,cb,c*100,s[:-4] in TR))
X=pd.DataFrame(rows,columns='sym first weekend_ratio corr_btc absret% tradfi_name'.split())
X['tradfi_beh']=X.weekend_ratio<0.6
print('named tradfi',X.tradfi_name.sum(),'behaviour tradfi',X.tradfi_beh.sum())
print('disagree:'); print(X[X.tradfi_name!=X.tradfi_beh].to_string())
print('unclear 2026 names:'); print(X[X.sym.isin([k+'USDT' for k in 'QNTX SLX CTR BOT BNC PONS DOS DATAIP BSP ARX O RE STAR BILL GRAM CT PREDICT'.split()])].to_string())
json.dump(sorted(X[X.tradfi_name].sym),open(D+'check1/tradfi.json','w'))
