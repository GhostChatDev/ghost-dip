// Test 71: how strict must the brake be? Made-up results only. Use: node research/brake.mjs [RUNS]
const RUNS=Number(process.argv[2]??4000),reach=f=>1.96+2.37/f+2.82/f**2,FROM=30,TO=1000;
let s=71;const rnd=()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;},normal=()=>Math.sqrt(-2*Math.log(1-rnd()))*Math.cos(2*Math.PI*rnd());
// percent for one bet, true average 0. even = as often up as down. coins = most lose a little, a few win a lot. rare = worse still: 1 in 50 wins about 250%.
const KINDS={even:()=>25*normal(),coins:()=>100*(Math.exp(.35*normal()-.35**2/2)-1),rare:()=>rnd()<.02?245+50*normal():-5+12*normal()};
const TIMES=[1,1.25,1.5,1.75,2];
for(const [name,draw] of Object.entries(KINDS))for(const mean of [0,5,-6]){
  const by=TIMES.map(()=>0),at=TIMES.map(()=>0);
  for(let r=0;r<RUNS;r++){let n=0,a=0,q=0;const hit=TIMES.map(()=>0);
    while(n<TO){const x=draw()+mean;n++;const d=x-a;a+=d/n;q+=d*(x-a);if(n<FROM||a>=0)continue;const t=-a/(Math.sqrt(q/(n-1)/n)*reach(n-1));for(let i=0;i<TIMES.length&&t>TIMES[i];i++)hit[i]||=n;if(hit.at(-1))break;}
    hit.forEach((h,i)=>{if(h){by[i]++;if(h<=300)at[i]++;}});}
  console.log(name.padEnd(6),('true '+mean+'%').padEnd(9),TIMES.map((t,i)=>t+'x: '+(100*by[i]/RUNS).toFixed(1)+'% (by 300: '+(100*at[i]/RUNS).toFixed(1)+'%)').join('  '));
}
