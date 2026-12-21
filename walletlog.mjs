// The bot wallet's real USDC balance over time: the one line that moves on the desk. Pure code, no network.
// A point is added only from a real balance read (never made up), at most once a minute, unless the balance changed.
// The list keeps the last 200 points and lives in the bot book, so it survives a restart.
export const WALLET_POINTS=200,WALLET_GAP_MS=60000;
export function addWalletPoint(b,funds,now=Date.now()){
  if(!funds||!Number.isFinite(funds.usdc)||funds.usdc<0)return false;
  const h=Array.isArray(b.wallet)?b.wallet:(b.wallet=[]);
  const last=h[h.length-1];
  const changed=!last||Math.abs(last.usdc-funds.usdc)>1e-9;
  if(last&&!changed&&now-last.t<WALLET_GAP_MS)return false;
  if(last&&changed&&now-last.t<5000)return false; // two reads a few seconds apart count once
  h.push({t:now,usdc:Number(funds.usdc.toFixed(6))});
  if(h.length>WALLET_POINTS)h.splice(0,h.length-WALLET_POINTS);
  return true;
}
// What the page draws: just the numbers, oldest first.
export const walletSeries=b=>(Array.isArray(b?.wallet)?b.wallet:[]).filter(p=>p&&Number.isFinite(p.usdc)).map(p=>p.usdc);
