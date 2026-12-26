// A paper book that may hold more than one coin (PAPER.hold in strategy.mjs). Pure code.
// b.pos is the first coin, as it always was; b.more holds the others. A book that never held two has no b.more.
export const heldOf=b=>[b?.pos,...(b?.more??[])].filter(Boolean);
export const heldMints=b=>heldOf(b).map(p=>p.mint);
// Every coin of a position that was bought: after TP1 half of them are sold, but the trade is still one trade until the rest is sold too.
export const wholeQty=p=>p.qty+(p.half?.qty??0);

// One place in the book, seen as a book with one coin, so the same buy and sell code runs for each. Cash, day, log and everything else
// are the book's own. mint = the coin in this place; null = an empty place, which takes the coin that is bought through it.
export function seat(b,mint=null){
  const mine=()=>mint===null?null:heldOf(b).find(p=>p.mint===mint)??null;
  return new Proxy(b,{
    get(t,k){
      if(k==='pos')return mine();
      if(k==='stuck'){const p=mine();return p&&p!==t.pos?p.stuck??null:t.stuck?.mint===mint?t.stuck:null;}
      return t[k];
    },
    set(t,k,v){
      if(k==='pos'){
        if(v){mint=v.mint;if(t.pos)(t.more??=[]).push(v);else t.pos=v;return true;}
        if(t.pos?.mint!==mint){t.more=(t.more??[]).filter(p=>p.mint!==mint);return true;}
        // The first coin is sold: the next one takes its place.
        const next=t.more?.shift()??null;t.pos=next;t.stuck=next?.stuck??null;if(next)delete next.stuck;return true;
      }
      if(k==='stuck'){
        const p=mine();
        if(p&&p!==t.pos){if(v)p.stuck=v;else delete p.stuck;}
        else if(p||t.stuck?.mint===mint)t.stuck=v;
        return true;
      }
      t[k]=v;return true;
    }
  });
}
// The log with each sale right after its own buy, so code that reads "a buy, then its sale" stays right when the trades of two coins
// overlap. The order is that of the sales; buys that are still open come last. A log that never held two coins comes back untouched.
export function inPairs(log){
  if(!Array.isArray(log))return [];
  let open=0,both=false;for(const f of log){if(f?.side==='buy')both=++open>1||both;else if(f?.side==='sell')open=Math.max(0,open-1);}
  if(!both)return log;
  const out=[],buys=[];
  for(const f of log){
    if(f?.side==='buy'){buys.push(f);continue;}
    if(f?.side==='sell'){const i=buys.findIndex(x=>x.mint===f.mint);if(i>=0)out.push(...buys.splice(i,1));}
    out.push(f);
  }
  return [...out,...buys];
}
