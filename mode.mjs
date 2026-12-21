// Decides what the desk's Paper/Real button does. Pure code: no network, no wallet, so it can be tested.
// The book the desk reports: the real book in real mode, the paper book otherwise. Never the paper numbers under a REAL badge.
export const viewBook=(live,state)=>live?state.live:state.paper;
// Real is switched on only when ALL of these hold: the server is armed (TRADING_MODE=live plus keys), the paper gate is open,
// this is the owner's own machine (not the hosted site), and the person ticked that they read the risks (RISKS.md).
// Switching back to paper is always allowed. The result says what to do and what to tell the person.
export function nextMode({live,armedOk,gate,hosted,ack}){
  if(live)return {live:false,say:'Paper mode. No real order is sent.'};
  if(!armedOk)return {live:false,say:'Real stays off: TRADING_MODE is not live, or the wallet key is missing. No order sent.'};
  if(!gate?.ok)return {live:false,say:'Real stays off: '+(gate?.reason??'the paper gate is closed')+'. No order sent.'};
  if(hosted)return {live:false,say:'Real stays off on the hosted site: it is paper only. Run the worker on your own private server to arm real. No order sent.'};
  if(ack!==true)return {live:false,say:'Real stays off: tick "I read the risks and accept REAL SOL" first. No order sent.'};
  return {live:true,say:'REAL SOL armed. Press start to trade with real money (0.005 SOL a buy, one position, daily loss limit). Press the button again to go back to paper.'};
}
