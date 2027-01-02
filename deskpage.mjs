// The desk page. Its look follows Ghost Chat, light and dark (see DESIGN.md). All values come from the worker snapshot;
// a missing value shows "-". Scanned coins are hidden until the person presses "Show scanned coins".
// Every service card shows the rule or prompt it works by (serviceRules.mjs, taken from the code that runs).
import {SERVICE_RULES} from './serviceRules.mjs';
export const deskPage=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" media="(prefers-color-scheme: light)" content="#FCF9F2"><meta name="theme-color" media="(prefers-color-scheme: dark)" content="#212524">
<title>Ghost Dip Desk · trading bot wallet</title><style>
/* The look of Ghost Chat: warm paper, one teal accent, the phone's own letters, round cards. Light or dark follows the device. */
:root{color-scheme:light dark;--bg:#FCF9F2;--card:#FFFEFB;--sunk:#F5F0E3;--on:#FFFEFB;--line:rgba(31,30,29,.13);--line2:rgba(31,30,29,.22);--text:#1F1E1D;--muted:#56544E;--accent:#18747B;--accent2:#135E64;--soft:rgba(29,127,134,.1);--onaccent:#FFFFFF;--ok:#2D7A4D;--oksoft:rgba(45,122,77,.08);--bad:#B3382C;--badsoft:rgba(179,56,44,.07);--shadow:0 1px 2px rgba(31,30,29,.05);
--sans:-apple-system,BlinkMacSystemFont,"SF Pro Text",Inter,system-ui,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;--gap:16px;--pad:20px}
@media(prefers-color-scheme:dark){:root{--bg:#212524;--card:#2A2926;--sunk:#1A1D1C;--on:#3D3C38;--line:rgba(255,255,255,.1);--line2:rgba(255,255,255,.18);--text:#F2F0EA;--muted:#B0AEA6;--accent:#4DB3BA;--accent2:#6CC6CC;--soft:rgba(77,179,186,.14);--onaccent:#0F2224;--ok:#5CB582;--oksoft:rgba(92,181,130,.1);--bad:#EE8576;--badsoft:rgba(238,133,118,.09);--shadow:0 1px 2px rgba(0,0,0,.3)}}
/* Base. A double tap never zooms the page; two fingers always can. */
*{box-sizing:border-box}[hidden]{display:none!important}
html{touch-action:manipulation;-webkit-text-size-adjust:100%;text-size-adjust:100%;background:var(--bg)}
body{margin:0 auto;max-width:1160px;padding:0 24px 40px;background:var(--bg);color:var(--text);font:15px/1.5 var(--sans);-webkit-font-smoothing:antialiased}
h1,h2,p{margin:0}b{font-weight:600}b,.num,.bal,.move,#wgstats,#state{font-variant-numeric:tabular-nums}
.cap{font-size:17px;line-height:1.35;font-weight:600;letter-spacing:-.01em}.cap small{display:block;color:var(--muted);font-size:13px;font-weight:400;letter-spacing:0}
.cap.in2{font-size:14px;letter-spacing:0;margin-top:20px}
.sub{color:var(--muted);font-size:14px}
a{color:var(--accent)}
/* Buttons, tags and fields: round, 44px tall so a thumb can hit them. Letters in a field are 16px: under that an iPhone zooms the page in. */
button,input{font-family:inherit;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
button,button.pill,.btn{font-size:14px;line-height:1.2;font-weight:600;color:var(--text);background:transparent;border:1px solid var(--line2);border-radius:999px;min-height:44px;padding:0 18px;cursor:pointer}
.btn{display:inline-grid;place-items:center;text-decoration:none}@media(hover:hover){button:hover:not(:disabled),.btn:hover{background:var(--soft)}}button:focus-visible,.in:focus-visible,input:focus-visible,a:focus-visible,.scroll:focus-visible{outline:2px solid var(--accent);outline-offset:2px}button:disabled{opacity:.5;cursor:default}
#signin,#signtop,#usdcgo{border-color:var(--accent);background:var(--accent);color:var(--onaccent)}#signin:active:not(:disabled),#signtop:active,#usdcgo:active:not(:disabled){background:var(--accent2)}@media(hover:hover){#signin:hover:not(:disabled),#signtop:hover,#usdcgo:hover:not(:disabled){background:var(--accent2)}}#signtop{display:block;width:100%;margin-bottom:var(--gap)}#signtop[hidden]{display:none}
.pill{display:inline-block;border:1px solid var(--line);border-radius:13px;padding:3px 10px;font-size:12px;line-height:1.5;font-weight:600;font-variant-numeric:tabular-nums;color:var(--muted);white-space:nowrap}
.pill.ok{color:var(--ok);border-color:transparent;background:var(--oksoft)}.pill.bad,button.pill.bad,#botkill{color:var(--bad)}.pill.bad{border-color:transparent;background:var(--badsoft)}button.pill.bad{border-color:var(--bad)}
.in{font-size:16px;line-height:1.3;color:var(--text);background:var(--bg);border:1px solid var(--line2);border-radius:12px;min-height:44px;width:100%;padding:0 14px;min-width:0}
.in::placeholder{color:var(--muted);opacity:1}.in:disabled{opacity:.6}
input[type=checkbox]{width:20px;height:20px;margin:1px 0 0;flex:none;accent-color:var(--accent)}
.tick{display:flex;gap:12px;align-items:flex-start;color:var(--muted);font-size:14px}
.field{display:grid;gap:6px;color:var(--text);font-size:14px;font-weight:600;min-width:0}
.form{display:grid;grid-template-columns:minmax(0,1fr) 120px auto;gap:12px;align-items:end;margin-top:16px}
.acts{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
/* Top bar */
.top{position:sticky;top:0;z-index:5;display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 0;margin-bottom:var(--gap);background:var(--bg);border-bottom:1px solid var(--line)}
.top .cap{min-width:0;color:var(--muted);font-size:14px;font-weight:400;letter-spacing:0}.top .acts{flex-wrap:nowrap;flex:none}
/* Cards */
.card,header{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:var(--pad);min-width:0;box-shadow:var(--shadow)}
.card.on{border-color:var(--accent)}
.flow{display:flex;justify-content:space-between;align-items:center;gap:12px;min-height:28px;margin-bottom:12px}.flow .cap,.flow .sub{min-width:0}.flow>.sub{text-align:right}.cap{overflow-wrap:normal}.flow>.cap{min-width:min-content}.flow>.pill{white-space:normal;text-align:center}#wgchange{flex:none;white-space:nowrap}
.card>.cap{margin-bottom:12px}.card>.cap.in2{margin-bottom:4px}
/* Header: logo, name and state on the left, balance on the right */
header{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:16px 28px;align-items:center;padding:24px var(--pad);margin-bottom:var(--gap)}
.id{display:flex;align-items:center;gap:16px;min-width:0}
.logo{width:64px;height:64px;border-radius:50%;object-fit:cover;flex:none}
.run,.run:hover:not(:disabled){background:var(--accent);color:var(--onaccent)}.run{width:56px;height:56px;border:none;padding:0;display:grid;place-items:center;flex:none}.run:active:not(:disabled){background:var(--accent2)}@media(hover:hover){.run:hover:not(:disabled){background:var(--accent2)}}.run svg{width:24px;height:24px}
h1{font-size:28px;line-height:1.2;font-weight:600;letter-spacing:-.02em}
.state{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:6px;color:var(--muted)}
.dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--ok)}.dot.off{background:var(--bad)}
.bal{text-align:right;max-width:300px}.bal b{display:block;font-size:40px;line-height:1.1;letter-spacing:-.025em}.bal svg{display:block;width:220px;height:36px;margin:8px 0 8px auto}
#health{overflow-wrap:anywhere;color:var(--muted);font-size:14px;margin-bottom:var(--gap);background:var(--sunk);border-radius:14px;padding:12px calc(var(--pad) + 1px)}#health.ask{color:var(--text);font-size:16px;font-weight:600;background:var(--soft)}
#watch{margin-bottom:var(--gap)}
/* The script names the line colours by hex; here each one gets the shade that reads well in light and in dark. */
[stroke="#2DE0A5"]{stroke:var(--ok)}[stroke="#FF3B6B"]{stroke:var(--bad)}[stroke="#4C8DFF"]{stroke:var(--accent)}
#cash[style*="45, 224, 165"],.chart span[style*="45, 224, 165"]{color:var(--ok)!important}#cash[style*="255, 59, 107"],.chart span[style*="255, 59, 107"]{color:var(--bad)!important}
/* Page grid */
main{display:grid;grid-template-columns:minmax(0,1fr);gap:var(--gap);align-items:start}
.col{display:grid;gap:var(--gap)}.right{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:var(--gap)}.wide{grid-column:1/-1}
/* Service cards */
.svc{display:grid;grid-template-columns:36px minmax(0,1fr) auto;gap:0 12px;align-items:center;padding:16px}
.svc svg{grid-row:1/3;width:36px;height:36px;padding:9px;border-radius:50%;background:var(--soft);stroke:var(--accent);fill:none;stroke-width:2}
.svc h2{font-size:15px;line-height:1.35;font-weight:600;text-transform:lowercase}.svc h2::first-letter{text-transform:uppercase}
.svc .pill{padding:2px 8px;font-size:11px}
.svc p{grid-column:2/-1;color:var(--muted);font-size:13px;line-height:1.45}.svc .hl,.svc .d,.svc .rule{grid-column:1/-1}.svc .hl{margin-top:12px;color:var(--text);font-weight:600}.svc .hl:empty,.svc .d:empty{display:none}
.svc .rule{margin-top:12px;padding-top:12px;border-top:1px solid var(--line)}
/* Numbers, bars, rows */
.tabs{display:flex;gap:8px;flex-wrap:wrap}.tab{border:1px solid var(--line);border-radius:14px;padding:6px 12px;min-width:0}.tab b{display:block}.tab small{color:var(--muted)}
#wgranges{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:2px;max-width:360px;padding:3px;border-radius:999px;background:var(--sunk)}#wgranges button{border:none;color:var(--muted);padding:0}#wgranges button[aria-pressed=true]{background:var(--on);color:var(--text);box-shadow:0 1px 2px rgba(0,0,0,.14)}
#wgchart,#pfchart{display:block;width:100%;height:150px;margin:16px 0 12px}#pfchart{height:90px}#wgline,#pfline{vector-effect:non-scaling-stroke}
.steps{display:flex;justify-content:space-between;gap:6px;margin-top:38px;position:relative}.step{text-align:center;flex:1;min-width:0;position:relative}.step .pill{position:absolute;top:-30px;left:50%;transform:translateX(-50%)}.step i{display:grid;place-items:center;width:44px;height:44px;margin:0 auto 6px;border-radius:50%;border:1px solid var(--line);font-style:normal;color:var(--muted)}.step i svg{width:20px;height:20px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.step b{display:block;font-size:12px}.step.ok i{border-color:var(--ok);color:var(--ok)}.step.no i{border-color:var(--bad);color:var(--bad)}.step small{display:block;color:var(--muted);font-size:12px}
.bar{display:grid;grid-template-columns:minmax(0,160px) minmax(0,1fr) 36px;gap:12px;align-items:center;min-height:32px;font-size:14px}.bar b{text-align:right}.bar u{display:block;height:6px;border-radius:9px;background:var(--line);overflow:hidden;text-decoration:none}.bar u s{display:block;height:100%;border-radius:9px;background:var(--accent)}
#stats .sub{margin-top:10px;padding-top:10px;border-top:1px solid var(--line)}
#pscore{display:grid;align-content:start;justify-items:center;text-align:center}#pscore .flow{width:100%;text-align:left}
.ring{display:grid;place-items:center;width:128px;height:128px;margin:4px 0 16px;border-radius:50%;background:conic-gradient(var(--accent) calc(var(--v,0)*1%),var(--line) 0)}.ring>div{display:grid;place-content:center;gap:4px;width:110px;height:110px;border-radius:50%;background:var(--card);text-align:center}.ring b{font-size:34px;line-height:1;letter-spacing:-.02em}.ring small{font-size:12px;line-height:1.2}
#decide{margin-top:12px}
.pos{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:24px}#poscoin{font-size:20px;line-height:1.3;font-weight:600;margin-bottom:8px}#pos{margin-top:12px;font-size:14px}
table{width:100%;border-collapse:collapse}td{padding:8px 0;border-top:1px solid var(--line)}tr:first-child td{border-top:none}td:last-child{text-align:right}.move{font-size:28px;line-height:1.2;font-weight:600;color:var(--bad);margin-top:8px;text-align:right}.move.up{color:var(--ok)}.move.none{display:none}
.chart{position:relative;min-height:130px;align-self:start}.chart svg{display:block;width:100%;height:130px}.chart span{position:absolute;right:0;font-size:12px;color:var(--muted);border-top:1px dashed var(--line2);padding-top:2px}
.scroll{max-height:300px;overflow:auto;scrollbar-width:thin}.row{border-top:1px solid var(--line);padding:10px 0;font-size:14px;overflow-wrap:anywhere}.row:first-child{border-top:none}#pfrec>*{border-top:1px solid var(--line);padding:10px 0}#pfrec{margin-top:10px}
/* In the log every line starts at the same place, and a long line goes on under its own words. */
.row:has(>.tag){padding-left:82px;text-indent:-82px}.tag{display:inline-block;width:82px;text-indent:0;font-size:12px;font-weight:600;color:var(--muted)}.tag.ok{color:var(--ok)}.tag.bad{color:var(--bad)}.tag.ai{color:var(--accent)}
.facts .sub{padding:9px 0;border-top:1px solid var(--line)}.facts .sub:first-child{padding-top:0;border-top:none}.facts .sub:last-child{padding-bottom:0}.facts .sub.ok{color:var(--ok)}.facts .sub.bad{color:var(--bad)}.facts .sub:empty{display:none}
#account{display:grid;gap:14px;align-content:start}#account .cap{margin:0}#account .flow{display:block}#account .cap,#who{display:block;text-align:left}/* A row whose control is hidden (visitor view) goes away with it. */
#account .mode{justify-content:space-between;padding-top:14px;border-top:1px solid var(--line)}#account .mode:has(#real[hidden]),#aikeybox:has(#aikey[hidden]){display:none}#aikeybox{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px}
.switch{position:relative;flex:none;width:56px;min-width:56px;height:44px;padding:0;border:none;background:none}.switch::before{content:"";position:absolute;inset:6px 0;border-radius:99px;background:var(--line2)}.switch::after{content:"";position:absolute;top:10px;left:4px;width:24px;height:24px;border-radius:50%;background:var(--on);box-shadow:0 1px 3px rgba(0,0,0,.3)}.switch[aria-checked=true]::before{background:var(--accent)}.switch[aria-checked=true]::after{left:28px}
#smartcard .form,#chartcard .form{margin-top:12px}#smartcard>.acts,#smartpick>.sub{margin-top:12px}#smartmsg:not(:empty),#gmmsg:not(:empty),#gmlinks,#smartlist:not(:empty){margin-top:12px}#gmbox iframe{display:block;width:100%;height:440px;margin-top:12px;border:1px solid var(--line);border-radius:14px;background:var(--sunk)}#smartlist .row,#smartpick .row{display:flex;justify-content:space-between;align-items:center;gap:12px}
@media(min-width:641px){#smartcard .form,#chartcard .form{grid-template-columns:minmax(0,1fr) auto}}
:is(#booktable,#widetable){margin-top:16px;font-size:15px;font-variant-numeric:tabular-nums}:is(#booktable,#widetable) th{color:var(--muted);font-size:13px;line-height:1.35;font-weight:400;vertical-align:bottom;padding:0 0 8px 8px}:is(#booktable,#widetable) td{white-space:nowrap;padding:11px 0 11px 8px;border-top:1px solid var(--line)}:is(#booktable,#widetable) th,:is(#booktable,#widetable) td{text-align:right;overflow-wrap:normal}:is(#booktable,#widetable) th:first-child,:is(#booktable,#widetable) td:first-child{text-align:left;padding-left:0}:is(#booktable,#widetable) td:first-child{font-weight:600}:is(#booktable,#widetable) .ok{color:var(--ok)}:is(#booktable,#widetable) .bad{color:var(--bad)}#booknote{margin-top:12px;font-size:13px}
@media(min-width:641px){:is(#booktable,#widetable) th{width:20%}}
:is(#setuprows,#goalrows){margin-top:10px}:is(#setuprows,#goalrows) .row{line-height:1.5}:is(#setuprows,#goalrows) .row>div{text-indent:0}#goalbar .bar{grid-template-columns:minmax(0,1fr) auto}#goalbar .bar>span{display:none}#goalbar{margin-top:10px}#goalpill{white-space:nowrap;flex:none}#setuprows .btn{margin-top:10px}#jnet{flex:none;white-space:nowrap}.jrow{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 12px;align-items:center}.jrow>.sub{grid-column:1/-1}.jrow b.ok,.lrow b.ok{color:var(--ok)}.jrow b.bad,.lrow b.bad{color:var(--bad)}.jrow .tag{width:58px}#jsum:not(:empty){margin-bottom:6px}#jrows{max-height:420px}
#widecard .row .sub{text-indent:0}#poolnet,#fallnet,#fall2net,#newnet,#callnet,#crashnet,#flownet,#tailnet,#pilenet{flex:none;white-space:nowrap}#poolrows,#fallrows,#fall2rows,#newrows,#callrows,#crashrows,#flowrows,#tailrows,#pilerows,#boardrows{margin-top:12px}.lgroup{margin-top:16px}.lrow{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(84px,auto);gap:12px;align-items:baseline;padding:9px 0;border-top:1px solid var(--line);font-size:14px;font-variant-numeric:tabular-nums}.lrow.two{grid-template-columns:minmax(0,1fr) auto}.lgroup>.sub{padding-bottom:6px}.lrow>.sub{white-space:nowrap}.lrow b{text-align:right}#learnnote{margin-top:16px}#teamcard .row .sub{text-indent:0}#teamnote{margin-top:16px}#learntips:not(:empty){margin-top:12px}
#botcard>.sub{margin-top:8px}#botcard .sub b,#legal b{color:var(--text)}#botlog{max-height:340px}
footer{margin:24px 0 16px;text-align:center}
#legal{margin-top:0}#legal summary{margin-top:12px;list-style:none;cursor:pointer}#legal summary::-webkit-details-marker,#legal details[open] .more,#legal details:not([open]) .less{display:none}#legal p{margin-top:10px;font-size:13px}
/* Default view is the wallet: balance, its line, the bot's state, the account. "Show paper desk details" puts the paper panels back.
   Nothing on the page animates except the balance number when the bot wallet goes up or down (see drawBot). */
body.real #svc,body.real main .right>section:not(#portfolio){display:none}
body.real main .right>section#status{display:block}body.real main .right>section#account{display:grid}
#feedflow,#feedscan,.svc[data-k=feed]{display:none}
#svc,#usdccard,#papersafety,#psig,#pscore,#ppos,#pstats,#plog{display:none}
body.details #papersafety:not([hidden]){display:block}
body.details #usdccard,body.details #psig,body.details #pscore,body.details #ppos,body.details #pstats,body.details #plog{display:block}
body.details #pscore{display:grid}
body.details #svc{display:grid}
/* A visitor who watches: the trades, the value line and the sign-in. Nothing else, whatever was opened here before. */
body.watching #svc,body.watching #coin,body.watching #details,body.watching #run,body.watching main .right>section:not(#watchcard):not(#walletgraph):not(#account):not(#poolcard):not(#fallcard):not(#fall2card):not(#newcard):not(#callcard):not(#crashcard):not(#flowcard):not(#tailcard):not(#pilecard),body.watching #account .mode{display:none}
body.watching main,body.watching.details main{grid-template-columns:minmax(0,1fr)}body.watching #watchcard{order:-1}#watchcoins:empty,#watchwallet:empty{display:none}#watchwallet{margin-top:12px}#watchcard>p{margin-top:12px}
body.details main{grid-template-columns:230px minmax(0,1fr)}
@media(min-width:901px){body.details main{grid-template-columns:280px minmax(0,1fr)}}
/* Phone and tablet: one column. */
@media(max-width:900px){body.details main,.right{grid-template-columns:minmax(0,1fr)}.id{flex-wrap:wrap}.id>div{flex:1 1 100%;min-width:0}.run{flex:none}main section{min-width:0;overflow-wrap:anywhere}.pill{max-width:100%;white-space:normal}}
@media(max-width:900px){body{padding:0 16px 32px}#wgchange,.top .pill{white-space:nowrap;flex:none}.id{flex-wrap:nowrap}.id>div{flex:1 1 auto}.id .run{order:3}body.details #svc{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}}
/* Phone and small tablet: logo, name and the run button on one line; the balance below, full width. */
@media(max-width:820px){header{grid-template-columns:minmax(0,1fr);gap:16px;padding:var(--pad)}.bal{max-width:none;text-align:left;padding-top:16px;border-top:1px solid var(--line)}.bal svg{width:100%;margin:12px 0}}
@media(max-width:380px){:is(#booktable,#widetable){font-size:12px!important}:is(#booktable,#widetable) th{font-size:10px!important}}
@media(max-width:640px){:root{--gap:12px;--pad:16px}body{padding:0 12px 24px}.top .cap{display:none}.top .acts{width:100%;justify-content:space-between;gap:8px}.top .pill{font-size:11px;padding:3px 8px}.top button{padding:0 14px;font-size:13px;min-width:0}
.id{gap:12px}.run,.logo{width:52px;height:52px}h1{font-size:22px}.state{margin-top:4px;gap:6px 8px}
.bal b{font-size:36px}
body.details #svc,.pos,.form,#aikeybox{grid-template-columns:minmax(0,1fr)}.pos{gap:12px}:is(#booktable,#widetable){font-size:13px}:is(#booktable,#widetable) th{font-size:11px;padding-left:4px}:is(#booktable,#widetable) td{padding-left:4px}.chart{min-height:0}#wgranges{max-width:none}.form button,#aikeybox button,#account .acts:not(.mode)>*{width:100%}.bar{grid-template-columns:minmax(0,150px) minmax(0,1fr) 32px}}
/* Computer and iPad: the cards fill the screen. The role cards are rows on top; every other card stands in one of 2, 3 or 4 lanes, right under the
   card above it. How many lanes is said here, the script (place) gives each card its lane. Without that script the page stays as it was. */
@media screen and (min-width:700px){body.lanes{--lanes:2;--rest:calc(48px + (var(--lanes) - 1)*var(--gap));max-width:none}
@supports(width:round(down,1px,1px)){body.lanes{box-sizing:border-box;width:calc(round(down,min(100%,2700px) - var(--rest),var(--lanes)*1px) + var(--rest))}} /* each lane a whole number of px wide: a card that goes to another lane keeps its exact width */
body.lanes main,body.lanes.details main{grid-template-columns:minmax(0,1fr)}body.lanes.details #svc{grid-template-columns:repeat(2,minmax(0,1fr))}
body.lanes .right{grid-template-columns:repeat(var(--lanes),minmax(0,1fr));grid-auto-rows:2px;row-gap:0;align-items:start}body.lanes .right>.card{grid-column-end:span 1}body.lanes .right>:is(#walletgraph,#boardcard,#widecard,#poolcard,#fallcard,#fall2card,#newcard,#callcard,#crashcard,#flowcard,#tailcard,#pilecard,#bookscard,#portfolio){grid-column-end:span 2}body.lanes.watching{--lanes:2}body.lanes.watching .right>:is(#walletgraph,#poolcard,#fallcard,#fall2card,#newcard,#callcard,#crashcard,#flowcard,#tailcard,#pilecard){grid-column-end:span 1}
body.lanes .svc{align-content:start}body.lanes .pos{grid-template-columns:minmax(0,1fr);gap:12px}body.lanes .chart{min-height:0}body.lanes #usdccard .form{grid-template-columns:120px minmax(0,1fr)}body.lanes #usdccard .form>:first-child{grid-column:1/-1}}
@media screen and (min-width:700px) and (max-width:899px){body.lanes #smartcard .form,body.lanes #chartcard .form,body.lanes #aikeybox{grid-template-columns:minmax(0,1fr)}body.lanes .form button{width:100%}}
@media screen and (min-width:1000px){body.lanes.details #svc{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media screen and (min-width:1280px){body.lanes{--lanes:3}}
@media screen and (min-width:1800px){body.lanes{--lanes:4}body.lanes.details #svc{grid-template-columns:repeat(6,minmax(0,1fr))}body.lanes.watching{--lanes:3}body.lanes.watching .right>#watchcard{grid-column-end:span 2}}
@media screen and (min-width:2300px){body.lanes{--lanes:5}}
@media print{.right>.card{grid-column:1/-1!important;grid-row:auto!important;padding-bottom:var(--pad)!important}}
</style>
<div class="top"><span class="cap">Solana · trading bot wallet</span><span class="acts"><span class="pill" id="mode">PAPER MODE · SIMULATION</span> <button type="button" id="details" aria-pressed="false">Show paper desk details</button></span></div>
<header>
 <div class="id"><img class="logo" src="/logo" alt="Ghost Dip logo" width="68" height="68"><button class="run" id="run" aria-label="Start or stop the paper loop" disabled><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg></button>
  <div><h1>Ghost Dip Desk</h1><div class="state"><span class="dot" id="dot"></span><span id="state">connecting</span> <span class="pill bad" id="coin">EXEC · -</span></div></div></div>
 <div class="bal"><b id="cash">-</b><svg viewBox="0 0 120 26" preserveAspectRatio="none" role="img" aria-label="Settled profit trend"><polyline id="spark" fill="none" stroke="#2DE0A5" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/></svg><div id="wl">-</div><div class="sub" id="started">-</div></div>
</header>
<p id="health" aria-live="polite">Connecting to worker…</p>
<button type="button" id="signtop" hidden>Sign in with wallet</button>
<p class="sub" id="watch" hidden>Watch only: open your private link to control the bot.</p>
<main><div class="col" id="svc"></div>
<div class="right">
 <section class="card wide" id="walletgraph"><div class="flow"><span class="cap">Total portfolio<small>Value over time</small></span><span class="pill" id="wgchange">-</span></div><div class="tabs" id="wgranges"></div><svg id="wgchart" viewBox="0 0 300 80" role="img" aria-label="Total portfolio value over time" preserveAspectRatio="none"><polyline id="wgline" fill="none" stroke="#4C8DFF" stroke-width="2" stroke-linejoin="round"/></svg><p class="sub" id="wgempty" hidden>No history yet. A point is saved every minute while the desk runs, and at every buy and sell.</p><div class="sub" id="wgstats">-</div><div class="sub" id="wgmsg" aria-live="polite"></div></section>
 <section class="card" id="status"><div class="flow"><span class="cap">Bot status</span></div><div class="facts"><div class="sub" id="modeline">paper only · AI analyst researches and decides · AI risk check before every order · every decision logged</div><div class="sub" id="agent">Ghost Dip · key stays on the server</div><div class="sub" id="proof">Proof: - (no closed paper trades yet)</div><div class="sub" id="audit">Audit: - (no journal yet)</div><div class="sub" id="books">-</div><div class="sub" id="whynot"></div><div class="sub" id="tech"></div></div></section>
 <section class="card" id="goalcard" hidden><div class="flow"><span class="cap">Goal<small>200 paper trades with a profit, before real money</small></span><span class="pill" id="goalpill">-</span></div><div id="goalbar"></div><p class="sub" id="goalsay"></p><div id="goalrows"></div></section>
 <section class="card wide" id="boardcard" hidden><div class="cap">Who is winning?<small>Every practice, and if it is more than luck</small></div><p class="sub" id="boardsay"></p><div id="boardrows"></div></section>
 <section class="card" id="account"><div class="flow" style="margin:0"><span class="cap">Account</span><span class="sub" id="who">not signed in</span></div>
<label class="field" for="signpw" id="pwbox" hidden>Password<input type="password" class="in" id="signpw" placeholder="your desk password" autocomplete="current-password"></label>
<div class="acts"><button type="button" class="pill" id="signin">Sign in with wallet</button><button type="button" class="pill" id="signinwc" hidden>Sign in with WalletConnect</button><button type="button" id="signout" hidden>Sign out</button></div>
<p class="sub" id="mywallet" hidden></p>
<div class="acts" id="walletapps" hidden><a class="btn" id="inphantom" rel="noopener noreferrer">Open in Phantom</a><a class="btn" id="insolflare" rel="noopener noreferrer">Open in Solflare</a></div>
<div id="aikeybox"><input type="password" class="in" id="aikey" placeholder="your OpenRouter key" autocomplete="off" aria-label="Your OpenRouter API key" disabled><button type="button" class="pill" id="aisave" disabled>Use my AI key</button></div>
<p class="sub" id="aikeynote" hidden></p>
<div class="acts mode"><span class="sub">Trading mode</span><button type="button" class="pill" id="real" aria-label="Switch between paper and real" disabled>Paper</button></div>
<p class="sub" id="modewhy" hidden></p>
<label class="tick" id="ackbox" for="ack"><input type="checkbox" id="ack"><span>I read the risks and accept REAL SOL (I can lose all of it; not financial advice)</span></label></section>
 <section class="card wide" id="setupcard" hidden><div class="flow"><span class="cap">Set-up<small>What is ready, what is missing</small></span><span class="pill" id="setuppill">-</span></div><div id="setuprows"></div></section>
 <section class="card wide" id="showcard" hidden><div class="flow"><span class="cap">Visitors<small>Show my trades to visitors</small></span><button type="button" role="switch" class="switch" id="showsw" aria-checked="false" aria-label="Show my trades to visitors" disabled></button></div>
<p class="sub" id="showstate"></p><p class="sub" id="showmsg" aria-live="polite"></p></section>
 <section class="card wide" id="watchcard" hidden><div class="flow"><span class="cap">Live trades<small id="watchkind"></small></span><span class="pill" id="watchnet">-</span></div>
<div class="sub" id="watchsum"></div><div class="lgroup" id="watchcoins"></div><div class="cap in2" id="watchhead"></div><div class="scroll" id="watchrows" tabindex="0" role="region" aria-label="Trades, newest first"></div>
<div class="sub" id="watchwallet"></div>
<p class="sub">You are watching. Only the owner can start, stop or change the bot. Not financial advice: do not copy these trades.</p></section>
 <section class="card wide" id="smartcard" hidden><div class="flow"><span class="cap">Smart wallets<small>Buy only what they buy</small></span><button type="button" role="switch" class="switch" id="smartsw" aria-checked="false" aria-label="Smart-wallet rule" disabled></button></div>
<p class="sub" id="smartstate"></p><div id="smartlist"></div>
<div class="form"><label class="field" for="smartadr">Wallet address<input id="smartadr" class="in" placeholder="Solana wallet address" autocomplete="off" disabled></label><div class="acts"><button type="button" id="smartadd" disabled>Follow wallet</button></div></div>
<p class="sub" id="smartmsg" aria-live="polite"></p>
<div class="acts"><button type="button" id="smartfind" aria-expanded="false" aria-controls="smartpick">Show wallets buying now</button></div><div id="smartpick" hidden></div></section>
 <section class="card wide" id="chartcard" hidden><div class="flow"><span class="cap">Live chart<small>Any coin, from GMGN</small></span></div>
<p class="sub">Paste a coin address to watch its live price. This only shows the chart: nothing is bought here.</p>
<div class="form"><label class="field" for="gmmint">Coin address<input id="gmmint" class="in" placeholder="Solana coin address" autocomplete="off"></label><div class="acts"><button type="button" id="gmgo">Show chart</button></div></div>
<p class="sub" id="gmmsg" aria-live="polite"></p><div id="gmbox"></div>
<div class="acts" id="gmlinks" hidden><a class="btn" id="gmopen" target="_blank" rel="noopener noreferrer">Open on GMGN</a><button type="button" id="gmclose">Close chart</button></div></section>
 <section class="card wide" id="widecard" hidden><div class="cap">Ghost Dip<small>One agent, practice money</small></div><p class="sub" id="widesay"></p><table id="widetable"><thead><tr><th scope="col">Agent</th><th scope="col">Trades</th><th scope="col">Wins</th><th scope="col">A trade</th><th scope="col">Profit</th></tr></thead><tbody id="widetable-rows"></tbody></table><p class="sub" id="bigsay"></p><div id="brainpicks"></div><div id="teamcard" hidden><div class="cap in2">Inside Ghost Dip<small>What each part does, and how good it is</small></div><p class="sub" id="teamsay"></p><div class="lgroup" id="teamwho"></div><div class="cap in2">Its last trades</div><div id="teamrows"></div><p class="sub" id="teamnote"></p></div><div id="widelast"></div><p class="sub" id="widenote"></p></section>
 <section class="card wide" id="callcard" hidden><div class="flow"><span class="cap">Callouts<small>Coins people call out on GMGN, practice money</small></span><span class="pill" id="callnet">-</span></div><p class="sub" id="callsay"></p><div id="callrows"></div><div class="cap in2" id="calldonehead" hidden>Finished trades<small>Newest first</small></div><div id="calldone"></div><p class="sub" id="callnote"></p></section>
 <section class="card wide" id="tailcard" hidden><div class="flow"><span class="cap">Follow the callers<small>pump.fun coins, on trial, practice money</small></span><span class="pill" id="tailnet">-</span></div><p class="sub" id="tailsay"></p><div id="tailrows"></div><div class="cap in2" id="taildonehead" hidden>Finished bets<small>Newest first</small></div><div id="taildone"></div><div class="cap in2" id="tailcoinshead" hidden>What they buy most<small>Last 6 hours, every exchange. To look at: old data says do not simply copy it</small></div><div id="tailcoins"></div><div class="cap in2" id="tailfeedhead" hidden>What the callers do<small>Live from the chain</small></div><div id="tailfeed"></div><p class="sub" id="tailnote"></p></section>
 <section class="card wide" id="pilecard" hidden><div class="flow"><span class="cap">Pile-in<small>When callers buy the same coin, on trial, practice money</small></span><span class="pill" id="pilenet">-</span></div><p class="sub" id="pilesay"></p><div id="pilerows"></div><div class="cap in2" id="piledonehead" hidden>Finished bets<small>Newest first</small></div><div id="piledone"></div><p class="sub" id="pilenote"></p></section>
 <section class="card wide" id="crashcard" hidden><div class="flow"><span class="cap">Volume crash, bet on a fall<small>Futures market, practice money</small></span><span class="pill" id="crashnet">-</span></div><p class="sub" id="crashsay"></p><div id="crashrows"></div><div class="cap in2" id="crashdonehead" hidden>Finished bets<small>Newest first</small></div><div id="crashdone"></div><p class="sub" id="crashnote"></p></section>
 <section class="card wide" id="flowcard" hidden><div class="flow"><span class="cap">Follow the buyers, both ways<small>On trial, practice money</small></span><span class="pill" id="flownet">-</span></div><p class="sub" id="flowsay"></p><div id="flowrows"></div><div class="cap in2" id="flowdayhead" hidden>Last days<small>Newest first</small></div><div id="flowdays"></div><p class="sub" id="flownote"></p></section>
 <section class="card wide" id="newcard" hidden><div class="flow"><span class="cap">New coins, bet on a fall<small>TP1 and TP2, practice money</small></span><span class="pill" id="newnet">-</span></div><p class="sub" id="newsay"></p><div id="newrows"></div><div class="cap in2" id="newdonehead" hidden>Finished bets<small>Newest first</small></div><div id="newdone"></div><p class="sub" id="newnote"></p></section>
 <section class="card wide" id="poolcard" hidden><div class="flow"><span class="cap">Pool practice<small>Fees from other people's trades, practice money</small></span><span class="pill" id="poolnet">-</span></div><p class="sub" id="poolsay"></p><div id="poolrows"></div><div class="cap in2" id="poolleft" hidden>Pools it left<small>Newest first</small></div><div id="pooldone"></div><p class="sub" id="poolnote"></p></section>
 <section class="card wide" id="fallcard" hidden><div class="flow"><span class="cap">Bet on a fall<small>After a very big 4-hour jump, practice money</small></span><span class="pill" id="fallnet">-</span></div><p class="sub" id="fallsay"></p><div id="fallrows"></div><div class="cap in2" id="falldonehead" hidden>Finished bets<small>Newest first</small></div><div id="falldone"></div><p class="sub" id="fallnote"></p></section>
 <section class="card wide" id="fall2card" hidden><div class="flow"><span class="cap">Bet on a fall, second rule<small>A jump while Bitcoin is up, practice money</small></span><span class="pill" id="fall2net">-</span></div><p class="sub" id="fall2say"></p><div id="fall2rows"></div><div class="cap in2" id="fall2donehead" hidden>Finished bets<small>Newest first</small></div><div id="fall2done"></div><p class="sub" id="fall2note"></p></section>
 <section class="card wide" id="bookscard" hidden><div class="cap">Paper books<small>Same buys, other exits</small></div><table id="booktable"><thead><tr><th scope="col">Book</th><th scope="col">Trades</th><th scope="col">Wins</th><th scope="col">Profit after fees and AI cost</th><th scope="col">Worst drop</th></tr></thead><tbody id="bookrows"></tbody></table><p class="sub" id="booknote"></p></section>
 <section class="card wide" id="journalcard" hidden><div class="flow"><span class="cap">Journal<small>Every paper trade, newest first</small></span><span class="pill" id="jnet">-</span></div><div class="sub" id="jsum"></div><div class="scroll" id="jrows" tabindex="0" role="region" aria-label="Paper trades, newest first"></div></section>
 <section class="card wide" id="learncard" hidden><div class="cap">What we learned<small>From the paper trades</small></div><p class="sub" id="learnsay"></p><div id="learntips"></div><div id="learnrows"></div><p class="sub" id="learndata"></p><p class="sub" id="learnnote"></p></section>
 <section class="card wide" id="papersafety" hidden><div class="cap">Paper entry safety</div><div class="sub" id="papersafetytext" role="status"></div></section>
 <section class="card wide" id="feedflow"><div class="flow"><span class="cap">Live flow · hard handoffs · one job each</span><span class="sub" id="last">-</span></div><div class="tabs" id="tabs"></div><div class="steps" id="steps"></div></section>
 <section class="card" id="psig"><div class="flow"><span class="cap">Entry signals<small>0-100</small></span><button type="button" class="pill" id="sigcoin" disabled>-</button></div><div id="signals"></div></section>
 <section class="card" id="pscore"><div class="flow"><span class="cap">Entry rules<small>Score</small></span><button type="button" class="pill" id="scorecoin" disabled>-</button></div><div class="ring" id="ring"><div><b id="score">-</b><small class="sub">entry score</small></div></div><div class="pill ok" id="verdict">-</div><div class="sub" id="decide">-</div></section>
 <section class="card wide" id="ppos"><div class="flow"><span class="cap">Execution + risk<small>Position</small></span><span class="sub">paper fills · fees + slippage</span></div><div class="pos"><div class="chart" id="chart"></div><div><h2 id="poscoin">-</h2><span class="pill ok" id="pospill">NO POSITION</span><table id="pos"></table><div class="move" id="move">-</div></div></div><div id="heldrows"></div></section>
 <section class="card wide" id="portfolio" hidden><div class="flow"><span class="cap">Live portfolio<small>Receipts on chain</small></span><span class="pill" id="pfnet">-</span></div><svg id="pfchart" viewBox="0 0 300 80" role="img" aria-label="Real profit in SOL, closed trade by closed trade" preserveAspectRatio="none"><polyline id="pfline" fill="none" stroke="#2DE0A5" stroke-width="2"/></svg><div class="sub" id="pfrisk">-</div><div class="scroll" id="pfrec"></div></section>
 <section class="card wide" id="usdccard"><div class="flow"><span class="cap">USDC buy<small>You sign in your own wallet</small></span><span class="pill" id="usdcpill">-</span></div>
<div class="sub">The server never holds a private key. It asks Jupiter for a swap from USDC into the coin, you sign it in your wallet, and the buy counts only when the chain shows your USDC going into that coin. Limits: <span id="usdclimits">-</span>. You can lose all of it. Not financial advice.</div>
<div class="form"><label class="field" for="usdcmint">Coin address<input id="usdcmint" class="in" placeholder="Solana coin address" autocomplete="off" aria-label="Solana coin address"></label><label class="field" for="usdcusd">USDC<input id="usdcusd" class="in" type="number" min="0.1" max="1" step="0.1" value="1" aria-label="USDC amount"></label><div class="acts"><button type="button" id="usdcgo">Prepare swap</button><button type="button" id="usdcdrop" hidden>Drop order</button></div></div>
<div class="sub" id="usdcmsg" aria-live="polite" style="margin-top:8px">-</div><div class="scroll" id="usdclog"></div></section>
 <section class="card wide" id="botcard"><div class="flow"><span class="cap">Bot · REAL USDC<small>Its own server wallet</small></span><span class="pill" id="botpill">-</span></div>
<div class="sub"><b>This trades real money by itself.</b> The bot has its own wallet on the server, separate from your wallet and from the paper book. It keeps its own older rules, not those of Ghost Dip on paper: it sells at +20%, -8% or after 10 minutes, and buys only with 2 buys for each sell, a rise of 60% at most, one coin at a time. You can lose all of it. Fund that wallet with only what you can afford to lose. It can be switched on only when the server has TRADING_MODE=live, you are signed in with the owner wallet, the paper gate is open, and you tick the box. Not financial advice.</div>
<div class="sub" id="botlimits">-</div><div class="sub" id="botfunds">-</div><div class="sub" id="botday">-</div><div class="sub" id="botbooks">Books: -</div>
<label class="tick" for="botack" style="margin-top:12px"><input type="checkbox" id="botack"><span>I read the risks and accept REAL USDC (I can lose all of it; not financial advice)</span></label>
<div class="acts" style="margin-top:12px"><button type="button" id="botsw" aria-label="Switch the bot on or off">Bot off</button><button type="button" id="botkill" aria-label="Kill switch: stop all new bot buys">Kill switch</button></div>
<div class="sub" id="botmsg" aria-live="polite">-</div><div class="cap in2">Receipts on chain · newest first · scroll</div><div class="scroll" id="botlog" tabindex="0" role="log" aria-label="Receipts on chain, newest first"></div></section>
 <section class="card" id="pstats"><div class="cap">Stats from the session</div><div id="stats"></div></section>
 <section class="card" id="plog"><div class="flow"><span class="cap">Session log</span><span class="sub" id="aicost">-</span></div><div class="scroll" id="log"></div></section>
 <section class="card wide" id="feedscan"><div class="flow"><span class="cap">Scanned coins · hidden by default</span><button id="toggle" type="button" aria-expanded="false" aria-controls="scans">Show scanned coins</button></div>
<div id="scans" hidden><p class="sub">New small coins · only to look at, nothing is bought from this table itself. The practice account also takes busy coins from here, after its own checks. The list starts at $7k; real money buys only from $8k. Followed wallets are seen only on the coins the bot already watches. DEX Screener rows say price age unknown, so they are never bought on.</p>
<div class="cap" style="margin-top:12px">Traders in the last 5 minutes · view only, nothing here places a trade</div><div class="scroll" id="traders"></div>
<div class="flow"><button id="copyall" type="button">Copy all addresses</button><span class="sub" id="zonesum"></span></div><div class="scroll" id="zone"></div>
<div class="cap" style="margin-top:12px">Scanner · five-minute flow</div><div class="scroll" id="scan"></div></div></section>
</div></main>
<footer class="sub" id="foot">The bot trades on paper only: simulated fills. The USDC buy card is real money, signed in your own wallet. Not financial advice.</footer>
<section class="card" id="legal"><div class="cap">Privacy<small>Disclaimer · terms of use</small></div>
<p class="sub">An experiment, not financial advice. You can lose all the money you trade with.</p>
<details><summary class="btn"><span class="more">See more</span><span class="less">See less</span></summary>
<p class="sub"><b>Experimental project.</b> Ghost Dip is an experiment that shows Ghost Code can build this kind of project. It is not a finished product, it comes with no promise, and it may stop or change at any time.</p>
<p class="sub"><b>Risk.</b> Trading crypto can lose all the money you put in. Paper results and past results do not predict real ones. Bugs, fees, slippage, outages and scams (rug pulls, honeypot coins) lose money. Keys kept on a server can be stolen.</p>
<p class="sub"><b>Not financial advice.</b> Nothing here is financial, legal or tax advice. You are the only one responsible for what you trade. Trading may be taxed or restricted where you live.</p>
<p class="sub"><b>Privacy.</b> This browser keeps your sign-in and your public wallet address, so you stay signed in, and which parts of the page you opened, until you press Sign out or do not open the desk for 30 days. Sign out works for all your devices at once. On a phone or computer that is not yours, always sign out. Your password goes to this server only to check it, and is not kept on this page or on the disk (only a scrambled form that cannot be read back). If the owner shows the trades to visitors, everybody can see them and the public wallet address. The server keeps your AI key in its memory only, never on disk and never sends it back to the page. It stores the coin addresses, trades, receipts and AI costs. It uses no analytics and no cookies. The wallet library and WalletConnect talk to your wallet and, if you use WalletConnect, to its relay; the swap request goes to Jupiter; the live chart is GMGN's own page, loaded only when you tap Show chart, so GMGN sees which coin you look at; the chain reads go to a Solana node.</p>
<p class="sub"><b>Terms of use.</b> Use it at your own risk, only if it is legal where you are, and only with money you can afford to lose. No refund, no guarantee, no support promise. The owner may stop the service at any time.</p></details></section>
<script defer src="/vendor/solana-web3.min.js"></script>
<script defer src="/vendor/walletconnect-solana.min.js"></script>
<script>
const RULE=${JSON.stringify(Object.fromEntries(SERVICE_RULES.map(r=>[r.id,r.rule])))};
const $=id=>document.getElementById(id);let linkKey=location.hash.slice(1),key=linkKey,signed=''; // key = what is sent: the private link's key, or the wallet's token after sign-in
const usd=n=>typeof n==='number'&&Number.isFinite(n)?n.toLocaleString('en-US',{style:'currency',currency:'USD'}):'-';
const short=m=>m?m.slice(0,4)+'…'+m.slice(-4):'-';
const usd5=n=>'$'+(Number.isFinite(n)?n:0).toFixed(5);
// Copy buttons. copied = the address copied last and until when its buttons say so, because the page is drawn again every few seconds.
let copied={t:'',until:0};
const wasCopied=t=>copied.t===t&&Date.now()<copied.until;
const copy=async t=>{
  try{await navigator.clipboard.writeText(t);return true;}catch{}
  // Some wallet apps block the line above in their own browser: the older way.
  try{const a=el('textarea','in');a.value=t;a.setAttribute('readonly','');a.style.position='fixed';a.style.opacity='0';document.body.append(a);a.select();const ok=document.execCommand('copy');a.remove();return ok;}catch{return false;}
};
// One tap: copy the whole address and say so on the button. If the browser blocks it, show the address to hold and copy by hand.
const tapCopy=async(b,t,done)=>{
  if(await copy(t)){copied={t,until:Date.now()+3000};b.textContent=done;copyNote.textContent='';}
  else{copied.until=0;copyNote.textContent='This browser blocked copying. Press and hold the address to copy it: '+t;b.closest('section').append(copyNote);}
};
const copyBtn=t=>{const b=el('button',null,wasCopied(t)?'Copied':'Copy');b.type='button';b.setAttribute('aria-label','Copy address of '+t);b.onclick=()=>tapCopy(b,t,'Copied');return b;};
const crow=(t,text)=>{const r=el('div','row');r.append(el('span',null,text),copyBtn(t));return r;};
const coinPill=(id,t)=>{const b=$(id);b.disabled=!t;b.textContent=t&&wasCopied(t)?'Copied '+short(t):short(t);b.setAttribute('aria-label',t?'Copy the address of coin '+t:'No coin');b.onclick=t?()=>tapCopy(b,t,'Copied '+short(t)):null;};
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
const copyNote=el('p','sub');copyNote.setAttribute('role','status');
const pct=n=>!Number.isFinite(n)?'-':(n>0?'+':'')+n.toFixed(1)+'%';
const ICON={feed:'M3 12h4l3-7 4 14 3-7h4',scan:'M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14zM20 20l-4-4',ai:'M5 20V10M12 20V4M19 20v-7',risk:'M12 3l8 4v5c0 5-3.5 8-8 9c-4.5-1-8-4-8-9V7z',exec:'M13 2L5 14h6l-1 8l8-12h-6z',ledger:'M5 6h14M5 12h14M5 18h14',you:'M20 14.5A8 8 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z'};
const icon=k=>{const s=document.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');const p=document.createElementNS(s.namespaceURI,'path');p.setAttribute('d',ICON[k]);s.append(p);return s;};
const bar=(label,value,max)=>{const r=el('div','bar');r.append(el('span',null,label));const u=el('u'),s=el('s');s.style.width=Math.max(0,Math.min(100,value/max*100))+'%';u.append(s);r.append(u,el('b',null,String(Math.round(value))));return r;};
// The six service cards: what each one is called and does. The numbers come from the snapshot.
const SVC=[['feed','FEED','streams live market data'],['scan','SCANNER','ranks coins by the entry rules'],['ai','ANALYST','AI analyst gives its opinion on each coin'],['risk','RISK','the code limits every trade'],['exec','EXECUTION','buys and sells by the rules'],['ledger','LEDGER','writes everything down'],['you','YOU','the owner sets the rules']];
const svcCard=(k,hl,detail,cls,pill,on)=>{const [,name,desc]=SVC.find(x=>x[0]===k),c=el('section','card svc'+(on?' on':''));c.dataset.k=k;c.append(icon(k),el('h2',null,name),el('span','pill '+cls,pill),el('p',null,desc),el('p','hl',hl),el('p','d',detail));if(RULE[k])c.append(el('p','rule','Rule: '+RULE[k]));return c;};
let last=null,seq=0,started=null,botPrev=null,watchOnly=false;
// Hosted desk without a login (or a login that ended): the layout and the card titles stay, every number, coin and trade goes.
function drawPrivate(s){
  const canStop=!!(s.real&&s.running),say=s.real?'Real money is on: sign in with the owner wallet':s.link===false?'Private desk: sign in with your wallet'+(s.pw?' and your password':''):'Private desk: open your private link';
  last=s;started=null;botPrev=null;wgLast=null;++wgSeq;
  if(document.body){document.body.classList.toggle('real',false);document.body.classList.toggle('watching',false);}
  watchSeen='';askPw(s);
  $('health').textContent=say;$('health').classList.toggle('ask',true);$('state').textContent='private';$('dot').className='dot off';
  $('mode').textContent=s.mode==='paper'?'PAPER MODE · SIMULATION':s.real?'REAL MODE · REAL SOL':'PRIVATE DESK';$('mode').className='pill'+(s.real?' bad':'');
  $('modeline').textContent='private desk · watch only: nobody can start the bot or spend money from here';
  $('agent').textContent='Ghost Dip · no AI model is called from this page';
  $('foot').textContent='Private desk. Not financial advice.';
  $('run').innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+(canStop?'<path d="M6 5h4v14H6zM14 5h4v14h-4z" fill="currentColor"/>':'<path d="M8 5v14l11-7z" fill="currentColor"/>')+'</svg>';
  $('run').disabled=!canStop;$('run').setAttribute('aria-label',canStop?'Stop the loop':'Watch only: starting the bot needs the owner key');
  for(const id of ['real','ackbox','aikey','aisave','portfolio','botcard','papersafety','boardcard','bookscard','widecard','poolcard','fallcard','fall2card','newcard','callcard','crashcard','flowcard','tailcard','pilecard','journalcard','learncard','teamcard','setupcard','goalcard','showcard','watchcard','wgempty','usdcdrop','mywallet','modewhy','aikeynote','smartcard','chartcard'])$(id).hidden=true;
  closeChart();
  for(const id of ['proof','audit','wgmsg','papersafetytext','usdcmsg','botmsg','botfunds','botday','botbooks','pfnet','pfrisk','zonesum','last','wl','books','booknote','wgstats','mywallet','modewhy','aikeynote','whynot','tech','smartstate','smartmsg','jnet','jsum','learnsay','teamsay','teamnote','widesay','widenote','bigsay','poolnet','poolsay','poolrows','pooldone','poolnote','fallnet','fallsay','fallrows','falldone','fallnote','fall2net','fall2say','fall2rows','fall2done','fall2note','newnet','newsay','newrows','newdone','newnote','flownet','flowsay','flowrows','flowdays','flownote','boardsay','boardrows','tailnet','tailsay','tailrows','taildone','tailcoins','tailfeed','tailnote','pilenet','pilesay','pilerows','piledone','pilenote','callnet','callsay','callrows','calldone','callnote','crashnet','crashsay','crashrows','crashdone','crashnote','learndata','learnnote','setuprows','goalsay','goalrows','goalbar','showstate','showmsg','watchsum','watchnet','watchkind','watchhead','botpill','botlimits'])$(id).textContent='';
  $('started').textContent='balance hidden';
  for(const id of ['cash','wgchange','score','verdict','decide','move','aicost','usdclimits','usdcpill','setuppill','goalpill'])$(id).textContent='-';
  setupSeen='';goalsSeen='';
  for(const id of ['wgchange','verdict','usdcpill','pospill','coin'])$(id).className='pill';
  coinPill('sigcoin');coinPill('scorecoin');copyNote.textContent='';
  $('cash').style.color='';$('move').className='move none';$('ring').style.setProperty('--v',0);
  $('coin').textContent='EXEC · -';$('poscoin').textContent='-';$('pospill').textContent='PRIVATE';
  for(const id of ['spark','wgline','pfline'])$(id).setAttribute('points','');
  for(const id of ['tabs','steps','signals','pos','scan','traders','zone','botlog','pfrec','usdclog','bookrows','widetable-rows','widelast','brainpicks','heldrows','smartlist','smartpick','jrows','learnrows','learntips','teamwho','teamrows','watchcoins','watchrows','watchwallet'])$(id).replaceChildren();
  $('walletgraph').hidden=false;
  for(const id of ['chart','stats','log'])$(id).replaceChildren(el('p','sub','Private'));
  $('usdcgo').disabled=true;$('signinwc').hidden=!last.wc;$('signtop').hidden=false;
  $('svc').replaceChildren(...SVC.map(([k])=>svcCard(k,'','','','-')));
}
// The password box: only when this server wants one and nobody is signed in here.
const askPw=s=>{$('pwbox').hidden=!s.pw||!!signed;if(signed)$('signpw').value='';};
const stranger=v=>v==='public'||v==='watch'; // no login: an empty page, or (the owner's switch) the paper trades to look at
const priceMove=n=>Number.isFinite(n)?(n>0?'+':'')+n.toFixed(1)+'%':'no price';
let watchSeen='';
// What a visitor sees when the owner shows the paper trades (watch.mjs). It starts from the empty private page, so nothing of the owner stays.
function drawWatch(s){
  if(!last||last.viewer!=='watch'){drawPrivate(s);document.body.classList.toggle('watching',true);$('health').classList.toggle('ask',false);$('signtop').hidden=true;$('watchcard').hidden=false;
    if($('who').textContent==='not signed in')$('who').textContent='Only the owner can sign in.';last=null;} // another text there says why the owner was signed out
  const other=!last||last.real!==s.real;last=s;if(other&&!s.real)loadGraph();
  askPw(s);const secs=Number.isFinite(s.runFor)?s.runFor:0;
  $('state').textContent=s.running?'running · '+Math.floor(secs/3600)+' h '+Math.floor(secs%3600/60)+' min':'stopped';$('dot').className='dot'+(s.running?'':' off');
  const real=s.real,coin=n=>(Number.isFinite(n)?n.toFixed(4):'-')+' '+real,plus=n=>real?(n>0?'+':'')+coin(n):plusUsd(n);
  $('mode').textContent=real?'REAL MODE · REAL '+real:'PAPER MODE · SIMULATION';$('mode').className='pill'+(real?' bad':'');$('walletgraph').hidden=!!real;
  $('foot').textContent=(real?'Real trades with real money.':'Practice trades with practice money.')+' Past results do not predict future ones. Not financial advice.';
  $('health').textContent=s.say;$('cash').textContent=real?plus(s.net||0):usd(s.coins.reduce((n,p)=>n+p.cost+(Number.isFinite(p.open)?p.open:0),s.cash));$('started').textContent=real?'profit of the real trades so far':'practice money, coins included · started at '+usd(s.start);
  $('wl').textContent=count2(s.closed||0,'trade')+' · '+(s.wins||0)+' W · '+Math.max(0,s.losses??s.closed-s.wins)+' L';
  const c=s.curve.length>1?s.curve:[0,0],lo=Math.min(...c),span=Math.max(...c)-lo||1;$('spark').setAttribute('points',c.map((v,i)=>[120*i/(c.length-1),24-22*(v-lo)/span].join(',')).join(' '));
  $('watchkind').textContent=real?'Real money, with receipts on the blockchain':'Practice money, not real money';$('watchhead').textContent=real?'Real trades, newest first':'Finished trades, newest first';
  $('watchnet').textContent=plus(s.net||0);$('watchnet').className='pill'+(s.net>0?' ok':s.net<0?' bad':'');
  $('watchsum').textContent=s.coins.length?count2(s.coins.length,'coin')+' open now':'No coin open right now. A new one shows here by itself.';
  $('watchcoins').replaceChildren(...s.coins.map(p=>{const d=el('div','lrow'),n=el('span');n.append(el('b',null,short(p.mint)),el('div','sub','bought '+when(p.time)+' · '+(real?coin(p.cost):usd(p.cost))+' in'+(p.half?' · TP1 taken, half is still in':'')));
    d.append(n,el('span','sub',Number.isFinite(p.open)?plusUsd(p.open):''),el('b',p.move>0?'ok':p.move<0?'bad':null,Number.isFinite(p.move)?priceMove(p.move):real?'open':'no price'));return d;}));
  drawPools(s.pools);drawFalls(s.falls,'fall');drawFalls(s.falls2,'fall2');drawNew(s.newcoins);drawCalls(s.callouts);drawCrash(s.crash);drawFlow(s.flow);drawTail(s.callers);drawPile(s.crowd);
  const now=JSON.stringify([s.real,s.trades,s.wallet,s.trader]);if(now===watchSeen&&$('watchrows').firstChild)return;watchSeen=now; // unchanged: a link keeps its focus
  const chain=(kind,id,text)=>{const a=el('a',null,text);a.href='https://solscan.io/'+kind+'/'+id;a.target='_blank';a.rel='noopener noreferrer';return a;};
  const row=(cls,tag,head,cls2,text)=>{const r=el('div','row jrow'),b=el('div'),d=el('div','sub',text);b.append(el('span','tag '+cls,tag),el('b',cls2,head));r.append(b,d);return [r,d];};
  $('watchrows').replaceChildren(...(s.trades.length?s.trades.map(t=>{
    if(!real)return row(t.net>0?'ok':t.net<0?'bad':'ai',t.net>0?'WIN':t.net<0?'LOSS':'EVEN',plusUsd(t.net)+' ('+(t.pct>0?'+':'')+t.pct.toFixed(1)+'%)',t.net>0?'ok':t.net<0?'bad':null,short(t.mint)+' · '+when(t.in)+' · held '+heldFor(t.out-t.in)+' · sold: '+t.why)[0];
    const [r,d]=row(t.side==='buy'||!Number.isFinite(t.pnl)?'ai':t.pnl<0?'bad':'ok',t.side==='buy'?'BUY':'SELL',coin(t.amount)+(Number.isFinite(t.pnl)?' ('+plus(t.pnl)+')':''),t.pnl>0?'ok':t.pnl<0?'bad':null,short(t.mint)+' · '+when(t.time)+' · ');
    d.append(t.signature?chain('tx',t.signature,'receipt on the blockchain'):'no receipt yet');return r;
  }):[el('p','sub',real?'No real trade yet.':'No finished trade yet.')]));
  const who=(name,a)=>{const d=el('div',null,name+': ');d.append(chain('account',a,a.slice(0,6)+'…'+a.slice(-6)));return d;};
  $('watchwallet').replaceChildren(...(s.wallet?[who('Wallet of the owner',s.wallet)]:[]),...(real&&s.trader&&s.trader!==s.wallet?[who('Wallet the bot trades with',s.trader)]:[]));
}
// The pool practice (pools.mjs): where its practice money sits and what it earned there.
function drawPools(p){
  $('poolcard').hidden=!p;if(!p)return;
  $('poolnet').textContent=plusUsd(p.net);$('poolnet').className='pill'+(p.net>0?' ok':p.net<0?' bad':'');
  $('poolsay').textContent=usd(p.start)+' of practice money is now worth '+usd(p.value)+'. Fees earned '+plusUsd(p.fees)+', price change '+plusUsd(p.price)+', costs to get in and out '+usd(p.costs)+'.'+(p.closed?' It has left '+count2(p.closed,'pool')+' so far.':'')+(p.tp1||p.tp2?' TP1 was reached '+times(p.tp1)+', TP2 '+times(p.tp2)+'.':'')+(p.running?'':' The bot is stopped, so nothing moves.');
  const fee=n=>n>0&&n<.01?'+$'+n.toFixed(3):plusUsd(n),row=(name,sub,mid,n)=>{const d=el('div','lrow'),c=el('span');c.append(el('b',null,name),el('div','sub',sub));d.append(c,el('span','sub',mid),el('b',n>0?'ok':n<0?'bad':null,plusUsd(n)));return d;};
  $('poolrows').replaceChildren(...p.open.map(x=>row(x.calm?'SOL and dollars (calm)':short(x.mint),'in since '+when(x.since)+(x.half?' · TP1 taken, half is still in':'')+(x.perDay==null?' · the pool does not say what is in it':' · pays '+(x.perDay*100).toFixed(x.perDay<.001?3:1)+'% a day'),'fees '+fee(x.fees),x.net)));
  $('poolleft').hidden=!p.done.length;
  $('pooldone').replaceChildren(...p.done.map(x=>row(short(x.mint),'left '+when(x.out)+' · '+x.why,'fees '+fee(x.fees),x.net)));
  $('poolnote').textContent='A pool is not safe: if the coin falls, your share falls too. It puts 1 SOL in the big SOL and dollar pool, to compare, and 1 SOL in each of the 3 coin pools that pay most. Getting into a coin pool costs about 1.5% of half the money, and the same to get out. TP1: when the coin is 25% up, half is taken out, and then the rest leaves if the coin is back at the price it began with. TP2: the rest is taken out at 50% up. It leaves when the coin is 20% down or 50% up against SOL, when others pull their money out or the trading dries up, and moves only to a pool that pays twice as much. Nothing is sent on the blockchain.';
}
// What the finished bets say. A rule passes when it wins without its best 3 bets too, and does better than bets on other coins at the same moments.
const judged=f=>f.verdict==='too few'?'It needs '+f.need+' finished bets for a first look.':'After '+f.n+' bets '+(f.verdict==='passing'?'it is ahead so far, also without its best 3'+(f.other==null?'':' and against bets on other coins')+'.':f.avg<0?'it has lost so far.':!f.avg?'it has made nothing so far.':!(f.avgWo3>0)?'it is not good enough: without its best 3 it does not win.':'it is not good enough: bets on other coins did as well.');
// The bet-on-a-fall practice (falls.mjs): the open bets, the finished ones, and whether it passes.
function drawFalls(f,id){
  const two=id==='fall2';
  $(id+'card').hidden=!f;if(!f)return;
  $(id+'net').textContent=plusUsd(f.net);$(id+'net').className='pill'+(f.net>0?' ok':f.net<0?' bad':'');
  const pc=n=>n==null?'-':(n>0?'+':'')+n.toFixed(1)+'%';
  $(id+'say').textContent=f.off?'Switched off: no new bets, because this rule lost in the big tests.'+(f.n?' '+count2(f.n,'bet')+' finished before that, '+f.wins+' won.':''):(two?(f.coins==null?'It has not read the futures list yet. ':'It looks at '+f.coins+' futures coins once an hour. ')+'When one that trades at least $1M a day jumps 4 times more than it usually moves in 4 hours, and only while Bitcoin is up over the past day, it bets ':'It watches '+f.coins+' big coins once an hour'+(f.can!=null&&f.can<f.coins?'; '+f.can+' of them can be bet on, the rest have no futures market':'')+'. When one jumps far more than it usually moves in 4 hours, it bets ')+usd(f.stake)+' of practice money that the price falls back. '+(f.n?count2(f.n,'bet')+' finished, '+f.wins+' won. Average '+pc(f.avg)+(f.avgWo3==null?'':', without the best 3 '+pc(f.avgWo3))+(f.other==null?'':', a bet on another coin at the same moments '+pc(f.other))+'. ':two?'No bet finished yet. On past prices this came about once a day. ':'No bet finished yet. Big jumps are rare: about one bet every few days. ')+judged(f)+(f.skipped?' '+count2(f.skipped,'jump')+' could not be bet on.':'')+(f.void?' '+count2(f.void,'bet')+' not counted: the bot could not see what happened.':'')+(f.running?'':' The bot is stopped, so nothing moves.');
  const row=(name,sub,n,pct)=>{const d=el('div','lrow'),c=el('span');c.append(el('b',null,name),el('div','sub',sub));d.append(c,el('span','sub',pc(pct)),el('b',n>0?'ok':n<0?'bad':null,plusUsd(n)));return d;};
  const where=x=>x.src==='pool'?' · pool price':'';
  $(id+'rows').replaceChildren(...f.open.map(x=>row(x.coin,'open since '+when(x.at)+where(x)+(x.waiting?' · reading what happened while it was away':''),x.net,x.pct)));
  $(id+'donehead').hidden=!f.done.length;
  $(id+'done').replaceChildren(...f.done.map(x=>row(x.coin,when(x.out)+' · '+x.why+where(x),x.net,x.pct)));
  $(id+'note').textContent=two?'This rule is not proven, and in a later test on six years of prices it lost about 0.4% a bet. It was the best of about 9,200 tried on past prices, and the best of many can look good by luck. The months it was checked on were falling ones, which helps a bet on a fall. A bet on a fall can lose more than a buy. It takes the win at 6% down, gives up at 15% up, and ends after 12 hours. Two bets at once at most. Prices, candles and funding come from the Hyperliquid futures list, read only. Real money would need a futures account, which this bot does not have. Nothing is sent anywhere.':'This rule is not proven: in a wider test, on coins it was not picked on, it lost money. A bet on a fall can lose more than a buy: while the coin keeps rising, the loss grows. It takes the win at 6% down, gives up at 10% up, and ends after 12 hours. Two bets at once at most. Prices and funding come from the Hyperliquid futures list, read only. When that list does not answer, the pool price and an assumed funding cost are used, and the bet says so. Real money would need a futures account, which this bot does not have. Nothing is sent anywhere.';
}
// The new-coin practice (newcoins.mjs): 30 days after a coin was listed it bets on a fall. TP1 takes half, TP2 the rest. Its prices come a day late.
function drawNew(f){
  $('newcard').hidden=!f;if(!f)return;
  $('newnet').textContent=plusUsd(f.net);$('newnet').className='pill'+(f.net>0?' ok':f.net<0?' bad':'');
  const pc=n=>n==null?'-':(n>0?'+':'')+n.toFixed(1)+'%',date=t=>new Date(t).toLocaleDateString([],{month:'short',day:'numeric',timeZone:'UTC'});
  $('newsay').textContent='It looks at each new coin on the futures market once, 30 days after its first hour. If the coin is lower than on its first day and at least $1M of it was traded in the last 24 hours, it bets '+(f.lev>1?usd(f.stake)+' that it falls further: '+usd(f.stake/f.lev)+' of its own practice money, a tenth of its account, with '+f.lev+' times leverage. ':usd(f.stake)+' of practice money that it falls further. ')+(f.day==null?'It is still reading the list of coins. ':'It knows '+f.coins+' coins and has read every day up to '+date(f.day)+'. ')+(f.next.length?'Next to look at: '+f.next.map(x=>x.coin+' ('+date(x.at)+')').join(', ')+'. ':'')+(f.n?count2(f.n,'bet')+' finished, '+f.wins+' won. TP1 was reached '+times(f.tp1)+', TP2 '+times(f.tp2)+'. Average '+pc(f.avg)+(f.avgWo3==null?'':', without the best 3 '+pc(f.avgWo3))+(f.other==null?'':', a bet on another coin at the same moments '+pc(f.other))+'. ':'No bet finished yet. ')+judged(f)+(f.running?'':' The bot is stopped, so nothing moves.');
  const row=(name,sub,n,pct)=>{const d=el('div','lrow'),c=el('span');c.append(el('b',null,name),el('div','sub',sub));d.append(c,el('span','sub',pc(pct)),el('b',n>0?'ok':n<0?'bad':null,plusUsd(n)));return d;};
  $('newrows').replaceChildren(...f.open.map(x=>row(x.coin,'open since '+when(x.at)+(x.half?' · TP1 taken, half is still in':' · waits for TP1'),x.net,x.pct)));
  $('newdonehead').hidden=!f.done.length;
  $('newdone').replaceChildren(...f.done.map(x=>row(x.coin,when(x.out)+' · '+x.why,x.net,x.pct)));
  $('newnote').textContent='TP1: half is taken at 5% down, and then the rest stops at the price it began with. TP2: the rest is taken at 20% down. Before TP1 it gives up at 50% up'+(f.lev>1?' (with leverage the exchange closes it at 49% up, and all of its own money in that bet is lost)':'')+', and all of it ends after 3 days. Five bets at once at most. This is not a sure win and it is not proven: on prices of 2025 and 2026 it won 73 of 100 bets, about 5% each, but the others lost about 9% and the worst lost half. That left about 1% a bet, or $9 a month with bets of 1 SOL, but in the last six months only about $2 a month. Leverage makes wins and losses twice as big; it does not make the rule better. A second check called it a weak lead. Many new names are now company shares, not coins, and there it is even less sure. The prices are public Binance files that arrive a day late, so this card runs a day behind. Real money would need a futures account, which this bot does not have. Nothing is sent anywhere.';
}
// The callout practice (callouts.mjs): three accounts that buy callouts, and one that buys coins nobody called, to compare.
function drawCalls(f){
  $('callcard').hidden=!f;if(!f)return;
  const pc=n=>n==null?'-':(n>0?'+':'')+n.toFixed(1)+'%',mine=f.rows.filter(r=>r.id!=='none'),net=mine.reduce((n,r)=>n+r.net,0);
  $('callnet').textContent=f.rows.length?plusUsd(net):'-';$('callnet').className='pill'+(net>0?' ok':net<0?' bad':'');
  $('callsay').textContent=(f.why?f.why+'. ':'')+(f.rows.length?'It heard '+count2(f.calls,'callout')+' of '+count2(f.coins,'coin')+' so far. '+(f.listening?'It listens for an hour first, to know which callouts are the first of their coin. ':'')+'Each account buys '+usd(f.stake)+' of practice money at a time and is judged after '+f.need+' trades and '+f.days+' days.':'')+(f.running?'':' The bot is stopped, so nothing moves.');
  const row=(name,sub,mid,n)=>{const d=el('div','lrow'),c=el('span');c.append(el('b',null,name),el('div','sub',sub));d.append(c,el('span','sub',mid),el('b',n>0?'ok':n<0?'bad':null,plusUsd(n)));return d;};
  const verdict={'too few':'','passing':' · passes so far','failing':' · fails so far'};
  $('callrows').replaceChildren(...f.rows.map(r=>row(r.name,count2(r.closed,'trade')+', '+r.wins+' won'+(verdict[r.verdict]||'')+(r.open.length?' · holds '+r.open.map(short).join(', '):''),pc(r.avg)+' a trade',r.net)));
  $('calldonehead').hidden=!f.done.length;
  $('calldone').replaceChildren(...f.done.map(x=>row(short(x.mint),x.who+' · '+when(x.out)+' · '+x.why,pc(x.pct),x.net)));
  $('callnote').textContent='All of them buy only coins worth $5k to $1M that pass the safety checks. First call buys the first callout of a coin. Crowd buys when 3 different people call a coin within 5 minutes. Good callers buys when at least 3 in 10 of the last calls by that person doubled. The last account buys coins of the same size that nobody called: the others must beat it. They sell like Ghost Dip. An account passes only if it makes money after costs, also without its best 3 trades. This is a test and may lose. A callout can come after the price has run, and the caller may be selling. Practice money only: nothing is sent anywhere.';
}
// The buyers' week practice (flow.mjs), on trial: a rise of the fifth with the most buying, a fall of the fifth with the least.
function drawFlow(f){
  $('flowcard').hidden=!f;if(!f)return;
  $('flownet').textContent=plusUsd(f.net);$('flownet').className='pill'+(f.net>0?' ok':f.net<0?' bad':'');
  const pc=n=>n==null?'-':(n>0?'+':'')+n.toFixed(2)+'%',date=t=>new Date(t).toLocaleDateString([],{month:'short',day:'numeric',timeZone:'UTC'});
  const names=l=>l.slice(0,6).map(x=>x.coin).join(', ')+(l.length>6?' and '+(l.length-6)+' more':'');
  const held=(title,l)=>{const d=el('div','lrow'),c=el('span');c.append(el('b',null,title),el('div','sub',names(l)));d.append(c,el('span','sub',count2(l.length,'bet')),el('b',null,usd(l.reduce((n,x)=>n+Math.abs(x.usd),0))));return d;};
  const row=(x)=>{const d=el('div','lrow'),c=el('span');c.append(el('b',null,date(x.at)));d.append(c,el('span','sub',pc(x.pct)),el('b',x.usd>0?'ok':x.usd<0?'bad':null,plusUsd(x.usd)));return d;};
  $('flowsay').textContent='Each day it sorts the 100 most traded futures on a market (coins, and now many company shares too) by how much of their last 7 days of trading was buyers taking the price. With a practice account of $610 it bets that the top fifth rises and the bottom fifth falls, about the same money each way (orders under $10 are left out). '+(f.reading?'It is still reading the past prices. ':'')+(f.days?count2(f.days,'day')+' so far, to '+date(f.day)+'. The account is now '+usd(f.account)+'. ':'No day finished yet. ')+(f.verdict==='too few'?'It is judged after '+f.need+' days.':f.verdict==='passing'?'So far it is passing.':'So far it is failing.');
  $('flowrows').replaceChildren(...(f.up.length?[held('Bets on a rise',f.up)]:[]),...(f.down.length?[held('Bets on a fall',f.down)]:[]));
  $('flowdayhead').hidden=!f.recent.length;
  $('flowdays').replaceChildren(...f.recent.map(row));
  $('flownote').textContent='On trial. On past prices this rule made money over 2021 to 2026 taken together, but it failed the luck check, so it may well lose here. It trades at the closing price of each day, on what was known the day before, so it runs a day behind. Costs of 0.1% are taken off and funding is not counted. To pass it must have made money after '+f.need+' days, also without its 5 best days. Practice money only: nothing is sent anywhere.';
}
// Follow the callers (callers.mjs): what people who call out pump.fun coins buy, seen on the chain.
function drawTail(f){
  $('tailcard').hidden=!f;if(!f)return;
  const sol=n=>(n>0?'+':n<0?'-':'')+Math.abs(n).toFixed(2)+' SOL',pc=n=>n==null?'-':(n>0?'+':'')+n.toFixed(1)+'%',who=w=>'caller '+String(w).slice(0,4);
  $('tailnet').textContent=sol(f.net);$('tailnet').className='pill'+(f.net>0?' ok':f.net<0?' bad':'');
  $('tailsay').textContent=(f.off?'Switched off: it buys nothing new. '+(f.running?'Open bets are still sold. ':'')+'To switch it on: Render, ghost-dip-desk, Environment, CALLER_BUYS, on. ':'')+(f.wallet>0&&f.wallet>=f.inCoins?'Practice wallet: '+f.wallet.toFixed(2)+' SOL'+(f.inCoins?' ('+f.inCoins+' of it in coins now)':''):'The practice wallet of '+f.start+' SOL is used up (result '+sol(f.net)+'); more practice money is added so that the test can go on')+(f.off?'. When it is on, it watches':'. It watches')+' the wallets of '+f.of+' people who call out coins on pump.fun'+(f.running&&!f.off?' ('+f.watching+' connected now'+(f.aside?', '+f.aside+' left out today because they trade like a machine':'')+')':'')+'. When the first of the '+(f.main||f.of)+' who did best buys a mid-size coin, it buys '+f.stake+' SOL of it at once and sells 15 minutes later. '+(f.n?count2(f.n,'bet')+' finished'+(f.judged?(f.judged!==f.n?'. Of the '+f.judged+' that count for the test, ':', ')+f.won.toFixed(0)+'% won. Average '+pc(f.avg)+(f.avgWoBest==null?'':', without the best 1% '+pc(f.avgWoBest))+(f.late==null?'':', bought a minute later '+pc(f.late)):'')+'. ':'No bet finished yet. ')+(f.verdict==='too few'?'It is judged on its first '+f.need+' bets.':f.verdict==='waiting'?'Its first '+f.need+' bets are done, the last comparisons are still running.':'Its first '+f.need+' bets '+(f.verdict==='passing'?'passed the test.':'did not pass the test.'))+(f.skipped?' '+count2(f.skipped,'buy')+' of a caller could not be followed (no free place, or no price in time).':'')+(f.covered==null?'':' It looked at '+f.covered.toFixed(0)+'% of their transactions within 30 seconds.')+(f.running?'':' The bot is stopped, so nothing moves.');
  const row=(m,sub,b,mid,tone)=>{const d=el('div','lrow'),c=el('span'),n=el('a',null,short(m));n.title='Open on pump.fun';n.href='https://pump.fun/coin/'+encodeURIComponent(m);n.target='_blank';n.rel='noopener noreferrer';c.append(n,el('div','sub',sub));d.append(c,el('span','sub',mid),el('b',tone>0?'ok':tone<0?'bad':null,b));return d;};
  $('tailrows').replaceChildren(...f.open.map(x=>row(x.mint,'bought '+when(x.at)+' after '+who(x.who),pc(x.pct),'open',x.pct)));
  $('taildonehead').hidden=!f.done.length;
  $('taildone').replaceChildren(...f.done.map(x=>row(x.mint,when(x.out)+' · '+who(x.who)+(x.tardy?' · sold late, not judged':''),sol(x.sol),pc(x.pct),x.sol)));
  const hot=f.coins||[];$('tailcoinshead').hidden=!hot.length;$('tailcoins').replaceChildren(...hot.map(x=>row(x.mint,'last bought '+when(x.at),x.callers+(x.callers===1?' caller':' callers'),'about '+Number(x.sol).toFixed(1)+' SOL',0)));
  $('tailfeedhead').hidden=!f.feed.length;
  $('tailfeed').replaceChildren(...f.feed.map(x=>row(x.mint,when(x.at)+' · '+who(x.who),x.why,(x.buy?'bought ':'sold ')+Number(x.sol).toFixed(2)+' SOL',0)));
  $('tailnote').textContent='Tap a coin to open it on pump.fun and read its calls. On trial, and it may well lose. Following callouts in general lost 8% to 20% a trade on past data. These callers did better from July to November 2026, but they were picked after looking, so only new bets count. To pass, 300 bets by '+f.callers+' callers or more must have made money beyond luck, also without the best 1%, also when bought a minute later, and more than the same coins at a random moment. Prices are worked out from what the pool really holds, with fees and our own size. Practice money only: nothing is sent anywhere.';
}
// Pile-in (callers.mjs, test 68): the second caller who buys the same coin within 30 minutes.
function drawPile(f){
  $('pilecard').hidden=!f;if(!f)return;
  const sol=n=>(n>0?'+':n<0?'-':'')+Math.abs(n).toFixed(2)+' SOL',pc=n=>n==null?'-':(n>0?'+':'')+n.toFixed(1)+'%',who=w=>'caller '+String(w).slice(0,4);
  $('pilenet').textContent=sol(f.net);$('pilenet').className='pill'+(f.net>0?' ok':f.net<0?' bad':'');
  $('pilesay').textContent=(f.off?'Switched off: it buys nothing new. '+(f.running?'Open bets are still sold. ':'')+'To switch it on: Render, ghost-dip-desk, Environment, CALLER_BUYS, on. ':'')+(f.wallet>0&&f.wallet>=f.inCoins?'Practice wallet: '+f.wallet.toFixed(2)+' SOL'+(f.inCoins?' ('+f.inCoins+' of it in coins now)':''):'The practice wallet of '+f.start+' SOL is used up (result '+sol(f.net)+'); more practice money is added so that the test can go on')+(f.off?'. When it is on and':'. When')+' a second one of '+f.of+' callers buys the same mid-size coin within 30 minutes, it buys '+f.stake+' SOL of it at once and sells 15 minutes later. '+(f.n?count2(f.n,'bet')+' finished'+(f.judged?(f.judged!==f.n?'. Of the '+f.judged+' that count for the test, ':', ')+f.won.toFixed(0)+'% won. Average '+pc(f.avg):'')+'. ':'No bet finished yet. ')+(f.verdict==='too few'?'It is judged on its first '+f.need+' bets.':f.verdict==='waiting'?'Its first '+f.need+' bets are done, the last comparisons are still running.':'Its first '+f.need+' bets '+(f.verdict==='passing'?'passed the test.':'did not pass the test.'))+(f.skipped?' '+count2(f.skipped,'pile-in')+' could not be followed (no free place, or seen too late).':'')+(f.running?'':' The bot is stopped, so nothing moves.');
  const row=(m,sub,b,mid,tone)=>{const d=el('div','lrow'),c=el('span'),n=el('a',null,short(m));n.title='Open on pump.fun';n.href='https://pump.fun/coin/'+encodeURIComponent(m);n.target='_blank';n.rel='noopener noreferrer';c.append(n,el('div','sub',sub));d.append(c,el('span','sub',mid),el('b',tone>0?'ok':tone<0?'bad':null,b));return d;};
  $('pilerows').replaceChildren(...f.open.map(x=>row(x.mint,'bought '+when(x.at)+', set off by '+who(x.who),pc(x.pct),'open',x.pct)));
  $('piledonehead').hidden=!f.done.length;
  $('piledone').replaceChildren(...f.done.map(x=>row(x.mint,when(x.out)+' · '+who(x.who)+(x.tardy?' · sold late, not judged':''),sol(x.sol),pc(x.pct),x.sol)));
  $('pilenote').textContent='On trial. Old data looked very good for this (+9% to +16% a bet), but it is not to be believed: it held only coins that were called out later, and callers call after a coin has gone up. Counted from the callouts themselves there was no clear gain. So this practice counts every pile-in, called out or not. To pass, 200 bets set off by '+f.callers+' callers or more must have made money beyond luck, also without the best 1%, also when bought a minute later, and more than the same coins at a random moment. Practice money only: nothing is sent anywhere.';
}
// Every practice on one card, the best first. "More than luck" comes from luck.mjs: the average would have to be above zero even at the low end of what fits.
function drawBoard(s){
  const pc=n=>(n>0?'+':'')+n.toFixed(1)+'%',coin=n=>(n>0?'+':n<0?'-':'')+Math.abs(n).toFixed(2)+' SOL',L=[],w=s.wide&&s.wide.now;
  const add=(name,card,f,o)=>{if(f)L.push(Object.assign({name,card,n:f.n,wins:f.wins,net:f.net,sure:f.sure,verdict:f.verdict,unit:'finished',off:f.off},o));};
  if(w)L.push({name:'Small coins',card:'widecard',n:w.closed,wins:w.wins,net:w.net,sure:s.wide.sure,unit:'finished'});
  add('Follow the callers','tailcard',s.callers,{sol:true,wins:s.callers&&s.callers.judged===s.callers.n&&s.callers.won!=null?Math.round(s.callers.n*s.callers.won/100):null});
  add('Pile-in','pilecard',s.crowd,{sol:true,wins:s.crowd&&s.crowd.judged===s.crowd.n&&s.crowd.won!=null?Math.round(s.crowd.n*s.crowd.won/100):null});
  add('New coins, bet on a fall','newcard',s.newcoins);add('Volume crash, bet on a fall','crashcard',s.crash);add('Fall bets, futures','fall2card',s.falls2);if(s.falls&&!s.falls.off)add('Fall bets, first rule','fallcard',s.falls);
  if(s.flow)L.push({name:'Follow the buyers',card:'flowcard',n:s.flow.days,net:s.flow.net,sure:s.flow.sure,verdict:s.flow.verdict,unit:'days'});
  if(s.pools)L.push({name:'Pools',card:'poolcard',net:s.pools.net,pools:(s.pools.open||[]).length});
  $('boardcard').hidden=!L.length;if(!L.length)return;
  const rank=x=>x.sure?{winning:3,luck:1,losing:0}[x.sure.is]:x.n?0.5:0.2;L.sort((a,b)=>rank(b)-rank(a)||(b.net||0)-(a.net||0));
  const wins=L.filter(x=>x.sure&&x.sure.is==='winning').length;
  $('boardsay').textContent=(wins?count2(wins,'practice')+(wins===1?' is':' are')+' ahead by more than luck explains so far.':'No practice is ahead by more than luck yet. A few wins in a row happen by chance too, so give them time.')+' All of it is practice money.';
  $('boardrows').replaceChildren(...L.map(x=>{
    const d=el('div','lrow two'),c=el('span'),a=el('a',null,x.name),u=x.sure;a.href='#'+x.card;
    c.append(a,el('div','sub',(x.off?'Switched off. ':'')+(x.unit==='days'?(x.n?count2(x.n,'day')+' so far':'no day finished yet'):x.pools!=null?count2(x.pools,'pool')+' with money in it now':x.n?x.n+' finished'+(x.wins==null?'':', '+x.wins+' won'):'no bet finished yet')));
    if(u)c.append(el('div','sub','Average '+pc(u.avg)+'. The true average is roughly between '+pc(u.low)+' and '+pc(u.high)+': '+(u.is==='winning'?'that is more than luck so far.':u.is==='losing'?'it is losing, and not by bad luck.':'it can still be luck.')));
    else if(x.n)c.append(el('div','sub','Too few results to say anything yet.'));
    d.append(c,el('b',x.net>0?'ok':x.net<0?'bad':null,x.sol?coin(x.net||0):plusUsd(x.net||0)));return d;}));
}
// The volume-crash practice (crash.mjs): bets on a futures market, made within seconds after an hour of heavy selling.
function drawCrash(f){
  $('crashcard').hidden=!f;if(!f)return;
  $('crashnet').textContent=plusUsd(f.net);$('crashnet').className='pill'+(f.net>0?' ok':f.net<0?' bad':'');
  const pc=n=>n==null?'-':(n>0?'+':'')+n.toFixed(1)+'%';
  $('crashsay').textContent='It watches every coin on a futures market. When a coin falls 3% or more within an hour while 20 times its usual amount is traded, it bets right after that hour, with a tenth of its practice account ('+usd(f.stake)+'), that the coin goes on falling. '+(f.n?count2(f.n,'bet')+' finished, '+f.wins+' won. Average '+pc(f.avg)+(f.avgWo3==null?'':', without the best 3 '+pc(f.avgWo3))+(f.late==null?'':'. It was there '+f.late+' seconds after the hour, on average')+'. ':'No bet finished yet. ')+(f.verdict==='too few'?'It needs '+f.need+' finished bets to be judged.':f.verdict==='passing'?'After '+f.n+' bets it is ahead so far.':'After '+f.n+' bets it does not pass.')+(f.missed?' It could not look at '+count2(f.missed,'hour')+' (a restart, or the prices came late).':'')+(f.skipped?' No money was free for '+count2(f.skipped,'bet')+'.':'')+(f.running?'':' The bot is stopped, so nothing moves.');
  const row=(name,sub,n,pct)=>{const d=el('div','lrow'),c=el('span');c.append(el('b',null,name),el('div','sub',sub));d.append(c,el('span','sub',pc(pct)),el('b',n>0?'ok':n<0?'bad':null,plusUsd(n)));return d;};
  $('crashrows').replaceChildren(...f.open.map(x=>row(x.coin,'open since '+when(x.at)+' · '+x.late+' seconds after the hour',x.net,x.pct)));
  $('crashdonehead').hidden=!f.done.length;
  $('crashdone').replaceChildren(...f.done.map(x=>row(x.coin,when(x.out)+' · '+x.why,x.net,x.pct)));
  $('crashnote').textContent='It takes the profit at 10% down, gives up at 5% up and ends after 3 days. Costs of 0.2% and the funding are taken off. This is a test and may lose. On past prices of another market the rule made about 0.7% a bet when the bet was made at once, and nothing when it came five minutes late. No price file can show what a bet really gets in those first seconds, so this practice finds out. It passes only if, after 100 bets, it has made money, also without its best 3. Practice money only: nothing is sent anywhere.';
}
function draw(s){
  if(s.viewer==='public')return drawPrivate(s);
  if(s.viewer==='watch')return drawWatch(s);
  const back=last&&stranger(last.viewer);
  if(back){$('health').classList.toggle('ask',false);document.body.classList.toggle('watching',false);$('watchcard').hidden=true;$('walletgraph').hidden=false;}
  askPw(s);drawShow(s);
  last=s;$('signtop').hidden=true;const now=Date.now();
  const cl=v=>Math.max(0,Math.min(100,v||0));
  const score=q=>Math.round([['cap',100-Math.abs((q.cap-11500)/3500)*50],['buys',q.buys/60*100],['ratio',q.sells>0?q.buys/q.sells/4*100:q.buys/4*100],['change',q.change/60*100],['volume',q.volume/5000*100]].reduce((a,[,v])=>a+cl(v),0)/5);
  if(!s.running)started=null;else if(Number.isFinite(s.runFor))started=now-s.runFor*1000;else if(!started)started=now;
  const secs=started?Math.floor((now-started)/1000):0;
  $('state').textContent=(s.running?'running':'stopped')+' · '+String(Math.floor(secs/3600)).padStart(2,'0')+':'+String(Math.floor(secs%3600/60)).padStart(2,'0')+':'+String(secs%60).padStart(2,'0');
  const RUN='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>',PAUSE='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor"/></svg>';
  $('dot').className='dot'+(s.running?'':' off');$('run').innerHTML=s.running?PAUSE:RUN;
  $('run').setAttribute('aria-label',s.running?'Stop the paper loop':'Start the paper loop');
  $('run').disabled=watchOnly;
  $('coin').textContent='EXEC · '+short(s.traded);$('coin').className='pill bad';
  const real=s.mode==='live';
 const verdict=s.safety;
 $('papersafety').hidden=real||s.paperSafetyActive===false;
 const safetyText=verdict?(verdict.ok?'Passed the paper checks':'Refused: '+verdict.why)+' · '+verdict.mint.slice(0,8)+'…':'No paper safety verdict yet.';
 if($('papersafetytext').textContent!==safetyText)$('papersafetytext').textContent=safetyText;
  $('mode').textContent=real?'REAL MODE · REAL SOL':'PAPER MODE · SIMULATION';
  $('mode').className='pill'+(real?' bad':'');
  // The header and footer must say the same as the badge: in real mode they must not promise paper only.
  $('modeline').textContent=real?'REAL SOL · real orders can be sent · you can lose all of it · every decision logged':'paper only · '+(s.team?'Ghost Dip buys and sells · the Trader decides on every coin':s.aiOff?'the rules decide each buy':'AI analyst researches and decides · AI risk check before every order')+' · every decision logged';
  $('foot').textContent=real?'REAL MODE: orders use real SOL from the server wallet (0.005 SOL a buy). Past results do not predict real ones. Not financial advice.':'The bot trades on paper only: simulated fills. The USDC buy card is real money, signed in your own wallet. Not financial advice.';
  const rb=$('real');
  rb.textContent=real?'Real':'Paper';
  rb.className='pill'+(real?' bad':'');
  rb.disabled=s.running||watchOnly;
  rb.setAttribute('aria-label',s.running?'Stop first, then switch mode':'Switch between paper and real. Real needs the risk box ticked.');
  for(const id of ['real','aikey','aisave','ackbox'])$(id).hidden=false;
  // Is there an AI key, and does it stay? Only the owner's own login is told; the key itself never comes back to the page.
  const from=s.aiKeyFrom;
  if(signed&&from!=='desk'&&$('who').textContent.startsWith('AI key accepted'))$('who').textContent='signed in '+short(signed); // lost in a restart, or refused
  $('aikeynote').hidden=from===undefined;
  $('aikeynote').textContent=from===undefined?'':from==='desk'&&s.aiKeySaved===true?'The AI key you typed is used now. After a restart of the server the one saved in Render is used.':from==='desk'&&(s.setup||[]).some(r=>r.id==='ai'&&r.now==='todo'&&!r.tag)?'The AI key you typed does not work right now: the Set-up card says why.':from==='desk'?'Your AI key is added. It works until the server restarts. To keep it, save it in Render as OPENROUTER_API_KEY.':from==='server'?'An AI key is saved on the server. You do not need to add one here.':s.aiKeySaved==='broken'?'The key saved in Render cannot be a key: it has a space or a strange letter inside. Copy it again.':'No AI key yet. With the AI on, the bot makes no buys without one.';
  if(s.aiOff){for(const id of ['aikey','aisave'])$(id).hidden=true;$('aikeynote').hidden=false;$('aikeynote').textContent='The AI is off for practice trades: the rules decide by themselves. No AI key is needed.';}
  // Why this button does not go to real, in words: a phone never shows the label above.
  const g=s.liveGate,lock=real||!g?'':!g.ok&&g.other?'Real trading is locked. Real money still has its old rules, and the practice has new ones now. Finished practice trades: '+g.closes+'.':!g.ok?'Real trading is locked. '+(g.closes<200?'It needs 200 finished paper trades with a profit. Finished so far: '+g.closes+'.':'The paper trades must show a profit after fees and AI cost. Now: '+usd(g.net)+'.'):s.running?'Stop the bot first, then switch.':'';
  $('modewhy').hidden=!lock;$('modewhy').textContent=lock;
  if(s.agent)$('agent').textContent='Ghost Dip · AI analyst · key stays on the server · '+(s.liveGate&&s.liveGate.ok?'live gate open':'live gate locked');
  // The proof line: does the paper book survive data it never saw? Shows only; it blocks nothing.
  $('proof').textContent=s.proof||'Proof: -';
  $('proof').className='sub'+(s.proofOf==='real'?' ok':s.proofOf==='luck possible'||s.proofOf==='failed on new data'?' bad':'');
  $('audit').textContent=s.audit||'Audit: -';
  $('audit').className='sub'+(s.auditOk?' ok':String(s.audit||'').includes('problem')?' bad':''); // green only after a real check; a problem is red, "no journal yet" stays plain
  // Live portfolio: shown in real mode or once a real trade exists. Real mode hides the scanning panels: only receipts show.
  const pf=s.portfolio,showPf=!!pf&&(real||pf.receipts.length>0);
  if(document.body)document.body.classList.toggle('real',real);
  $('portfolio').hidden=!showPf;
  if(showPf){
    const sol=n=>(Number.isFinite(n)?(n>0?'+':'')+n.toFixed(6):'-')+' SOL';
    $('pfnet').textContent='net '+sol(pf.net)+' · '+pf.closed+' closed · '+pf.wins+' won';
    $('pfnet').className='pill '+(pf.net>=0?'ok':'bad');
    const c=pf.curve.length>1?pf.curve:[0,0],lo=Math.min(...c,0),hi=Math.max(...c,0),span=(hi-lo)||1;
    $('pfline').setAttribute('points',c.map((v,i)=>(i/(c.length-1)*300).toFixed(1)+','+(74-(v-lo)/span*68).toFixed(1)).join(' '));
    $('pfline').setAttribute('stroke',pf.net>=0?'#2DE0A5':'#FF3B6B');
    $('pfrisk').textContent='Risk limits: '+pf.limits.perTradeSol+' SOL a buy · '+pf.limits.maxPositions+' open position · stops for the day at -'+pf.limits.dailyLossSol+' SOL · today '+sol(pf.daily)+(pf.halted?' · HALTED: no new buys':'')+' · you can lose all of it';
    const rows=pf.receipts.map(f=>{
      const row=document.createElement('div');row.className='sub';
      row.append((f.side||'?').toUpperCase()+' '+short(f.mint)+' · '+(Number.isFinite(f.sol)?f.sol.toFixed(6):'-')+' SOL · fee '+(Number.isFinite(f.fee)?f.fee.toFixed(6):'-')+' · '+new Date(f.time).toLocaleString()+' · ');
      if(f.signature&&/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(f.signature)){const a=document.createElement('a');a.href='https://solscan.io/tx/'+f.signature;a.target='_blank';a.rel='noopener noreferrer';a.textContent='receipt '+f.signature.slice(0,8)+'…';row.append(a);}
      else row.append('no signature');
      return row;
    });
    $('pfrec').replaceChildren(...(rows.length?rows:[Object.assign(document.createElement('div'),{className:'sub',textContent:'No real trade yet.'})]));
  }
  if(real){$('cash').textContent=typeof s.balanceSol==='number'?s.balanceSol.toFixed(4)+' SOL':'- SOL';$('started').textContent='REAL wallet balance · not the paper book';}
  else{$('cash').textContent=usd(s.cash);$('started').textContent='balance · started at '+usd(s.start)+' · paper';}
  $('wl').textContent=(s.closed===1?'1 trade':s.closed+' trades')+' · '+s.wins+' W · '+s.losses+' L';
  const bk=s.books,costTxt=n=>n===0?'$0.00':'$'+Number(n).toFixed(Math.abs(n)<0.01?4:2);
  $('books').textContent=bk?(bk.rules?'Rules: '+bk.rules.closed+' closed · '+bk.rules.wins+' wins · net '+usd(bk.rules.net)+' · AI '+costTxt(bk.rules.aiCost)+' · after AI '+usd(bk.rules.netAfterAi):'Rules: not shown here (the AI gates this book; run replay.mjs for both books on one tape)')+' · '+(bk.ai?(s.team?'Paper account: ':'Rules+AI: ')+bk.ai.closed+' closed · '+bk.ai.wins+' wins · net '+usd(bk.ai.net)+' · AI '+costTxt(bk.ai.aiCost)+' · after AI '+usd(bk.ai.netAfterAi):'Rules+AI: AI is off, so there is no AI book'):'-';
  const bt=s.testBooks;$('bookscard').hidden=!bt;
  if(bt){
    $('bookrows').replaceChildren(...bt.rows.map(r=>{const tr=el('tr'),drop=usd(-r.drop||0);
      tr.append(el('td','',r.name+(r.main?' *':'')),el('td','num',String(r.closed)),el('td','num',String(r.wins)),el('td','num '+(r.netAfterAi>0?'ok':r.netAfterAi<0?'bad':''),usd(r.netAfterAi)),el('td','num',drop));return tr;}));
    $('booknote').textContent='+30/-10 = sell at 30% up or 10% down. * the book in use. Finished trades since '+new Date(bt.since).toLocaleDateString()+'. All books share one AI cost, '+costTxt(bt.aiCost)+': it was paid once but is taken off every row, so do not add the rows up. Worst drop = the biggest fall of the profit from its best point, before AI cost. A test book buys only when the book in use buys. The bot never changes a setting by itself.';
  }
  const wd=s.wide,br=s.brain;$('widecard').hidden=!wd;
  if(wd){
    const sg=n=>n==null?'-':(n>0?'+':'')+n.toFixed(1)+'%',tn=n=>n>0?'ok':n<0?'bad':'';
    $('widesay').textContent=(s.small===false?'New buys are switched off: every small-coin rule tested so far lost money. Open trades are still sold by the rules. To switch it on: Render, ghost-dip-desk, Environment, SMALL_BUYS, on. ':'')+wd.say;
    $('widetable-rows').replaceChildren(...[['Ghost Dip',wd.now],...(wd.next?[['New',wd.next]]:[])].map(([n,r])=>{const tr=el('tr');tr.append(el('td','',n),el('td','num',String(r.closed)),el('td','num',String(r.wins)),el('td','num '+tn(r.avg),sg(r.avg)),el('td','num '+tn(r.net),usd(r.net)));return tr;}));
    $('widelast').replaceChildren(...(s.team?[]:wd.rows).map(r=>{const d=el('div','row');d.append(el('span','tag '+(r.net>0?'ok':'bad'),r.net>0?'WIN':'LOSS'),el('b',r.net>0?'ok':'bad',sg(r.pct)+' · '+usd(r.net)),el('div','sub',short(r.mint)+' · '+when(r.out)+' · sold: '+r.why));return d;}));
    $('brainpicks').replaceChildren(...(br&&s.team?br.picks:[]).map(p=>{const d=el('div','row');d.append(el('span','tag '+(p.bought?'ok':p.buy===false?'bad':'ai'),p.bought?'BOUGHT':p.buy===false?'SKIPPED':p.buy===true?'YES':'VOTE'),el('b',null,short(p.mint)+' · '+p.say),el('div','sub',when(p.at)+p.votes.map(v=>' · '+v.who+': '+(v.yes===true?'yes':v.yes===false?'no':'no answer')+(v.why&&v.yes!==null?' ('+v.why+')':'')).join('')));return d;}));
    const mk=s.market;$('bigsay').textContent=!mk?'':mk.idle||!mk.up?mk.idle?'The bot is stopped: nothing is bought or sold.':'No prices right now, so nothing is bought.':'Coins now: '+mk.watched+' in the '+wd.rules.size+' size, '+mk.ready+' of them pass every check.'+(mk.no.length?' The others: '+mk.no.map(x=>x[0]+' '+x[1]+'×').join(' · ')+'.':'')+(mk.wallets?' A buy by one of the '+mk.wallets+' wallets you follow counts too.':' Add wallets of top traders on the Smart wallets card, and their buys count too. Its switch can stay off.');
    $('widenote').textContent='The rules: '+wd.rules.now+'. '+(wd.rules.sizes||'Each trade is $'+wd.rules.stake+' of practice money (1 SOL).')+' '+(wd.rules.cost||'A coin that costs over 3% to buy and sell again at that size is left out.')+' At most '+wd.rules.hold+' trades open at once, and no more buys after losing $'+wd.rules.dayLoss+' in a day.'+(wd.rules.pause?' After '+wd.rules.pause+' stops within an hour it waits an hour.':'')+(s.team?' The Trader alone decides each buy. When the AI cannot answer, the rules decide alone.':'')+' Fees are taken off, AI cost is not. Counted since '+new Date(wd.since).toLocaleDateString()+'.'+(wd.now.paused?' It is paused until tomorrow: it lost $'+wd.rules.dayLoss+' today.':'')+' These rules are a test and may lose. Real money keeps its own rules.';
  }
  drawBoard(s);drawLearn(s.learn);drawTeam(s.team,s.brain&&s.brain.models);drawPools(s.pools);drawFalls(s.falls,'fall');drawFalls(s.falls2,'fall2');drawNew(s.newcoins);drawCalls(s.callouts);drawCrash(s.crash);drawFlow(s.flow);drawTail(s.callers);drawPile(s.crowd);
  const c=s.curve,lo=Math.min(...c),range=Math.max(...c)-lo||1;
  // The line under the balance: in bot mode it is the bot wallet's real USDC balance (up and down with the wallet); otherwise settled paper profit.
  const botLine=s.bot&&s.bot.on&&Array.isArray(s.botWallet)&&s.botWallet.length>1?s.botWallet:null,sc=botLine||c,slo=Math.min(...sc),srange=Math.max(...sc)-slo||1;
  $('spark').setAttribute('points',sc.map((v,i)=>[120*i/Math.max(1,sc.length-1),24-22*(v-slo)/srange].join(',')).join(' '));
  $('spark').setAttribute('stroke',botLine&&sc[sc.length-1]<sc[0]?'#FF3B6B':'#2DE0A5');
  // The owner's own wallet: real SOL, only shown. On the private link: why no wallet can sign in, if so.
  const sol=s.mySol,mine=sol!==undefined;$('mywallet').hidden=!mine&&!s.ownerWhy&&!s.ownerShort;
  $('mywallet').textContent=!mine?s.ownerWhy||(s.ownerShort?'Only the wallet '+s.ownerShort+' can press Start. Not yours? Correct OWNER_WALLET in Render.':''):sol===false?'Your wallet balance could not be read: the Solana network did not answer. The desk keeps trying.':sol===null?'Your wallet: asking the chain for your SOL balance.':'Your wallet: '+(sol===0?'0':sol<0.0001?'under 0.0001':sol.toFixed(4))+' SOL'+(s.mySolAt?' · checked '+new Date(s.mySolAt).toLocaleTimeString():'')+' · real money. The paper bot does not use it.';
  $('signinwc').hidden=!last.wc;drawUsdc(s.usdc);drawBot(s);
  if(wgLast)drawGraph(wgLast); // the graph may have loaded before the first status: pick the right line now
  // The box says it in plain words (plain.mjs); the technical lines stand in the Bot status card.
  $('health').textContent=(s.plain||(s.running?'Running':'Stopped')+' · '+s.message)+(s.at?' Last check '+new Date(s.at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}).replace(/\\.$/,'')+'.':'');
  $('whynot').textContent=s.whyNot||'';$('tech').textContent=s.feedText+' '+(s.recordText||'');drawSmart(s);drawSetup(s.setup);drawGoals(s.goals);$('learndata').textContent=s.practice||'';$('chartcard').hidden=false;
  if(back)loadGraph(); // just logged in: the value line was not asked for until now
  $('last').textContent=s.position?'position open':(s.picks.why||'-');
  // Six services, one job each. Status comes from real data only.
  const inRange=s.picks.inRange,roles=s.roles||[],lastRole=roles[0];
  const passed=n=>roles.filter(r=>r.pass).length;
  const capk=n=>n>=1e6?n/1e6+'M':n/1000+'k',two=x=>!!(x&&s.rules.tp2Pct&&x.cap>s.rules.splitOver); // two: a bigger coin, sold at TP1 and TP2
  const size='$'+capk(s.rules.capMin)+'–'+capk(s.rules.capMax),svc=[
   ['feed',real?'PumpPortal + Solana RPC · free':'Jupiter + DEX Screener · free','coins watched '+(real?s.liveTotal:s.picks.total)+' · last message '+(typeof s.feedAgeSec==='number'?s.feedAgeSec+' s ago':'none'),s.feedText.startsWith('Feed live')?'ok':s.feedText.startsWith('Stopped')?'':'bad',s.feedText.startsWith('Feed live')?'STREAM':s.feedText.startsWith('Stopped')?'STOPPED':'DOWN'],
   ['scan',size+' · 15+ buys · '+s.rules.buyRatio+':1 buy/sell','scanned '+s.picks.total+' · dropped '+(s.picks.total-s.picks.inRange),'ok','READY'],
   ['ai',real?'web research first · numbers decide':s.team?'works beside the trade':s.aiOff?'off for practice trades':'numbers first · web check last','AI spent today '+usd(s.aiSpent)+' · daily limit '+usd(s.aiLimit)+(s.aiWhy?' · '+s.aiWhy:'')+(lastRole?' · last: '+(lastRole.said??(lastRole.pass?'pass':'no'))+(lastRole.reason?' · '+lastRole.reason:''):''),lastRole?(lastRole.pass?'ok':'bad'):(s.aiWhy?'bad':''),'IDLE'],
   ['risk','stop −'+s.rules.stopLossPct+'% · take profit +'+s.rules.takeProfitPct+'%'+(s.rules.tp2Pct?' (bigger coins: TP2 +'+s.rules.tp2Pct+'%)':''),(()=>{const rk=!s.team&&roles.find(r=>r.role==='risk'&&r.pass===false);return rk?('Last risk check: DENY · '+(rk.reason||'the entry does not fit the limits')):null;})()||(s.aiWhy?'No entry: '+s.aiWhy:'Risk is armed · AI spent today '+usd(s.aiSpent)),s.aiWhy||!s.team&&roles.some(r=>r.role==='risk'&&!r.pass)?'bad':'ok',s.aiWhy?'OFF':!s.team&&roles.some(r=>r.role==='risk'&&!r.pass)?'DENIED':'ARMED'],
   ['exec','paper fills with fees + slippage','orders '+(s.fills??s.journal.length)+' · '+(s.position?'open':'flat'),s.position?'ok':'','OPEN'],
   ['ledger','journal + AI costs','fills '+(s.fills??s.journal.length)+' · AI '+usd5(s.ai)+(s.aiOn?(s.team?' · AI looks beside each entry':' · AI gates each entry'):''),'ok','LOGGING'],
   ['you','standing order: check once a day, change nothing',g&&g.other?'finished practice trades '+g.closes+' · real money stays locked':'paper closes '+s.closed+' of 200','','ASLEEP']];
  $('svc').replaceChildren(...svc.map(([k,hl,detail,cls,pill])=>svcCard(k,hl,detail,cls,pill,k==='exec'&&s.position)));
  const ICON_OF={FEED:'feed',SCAN:'scan',ANALYST:'ai',RISK:'risk',EXEC:'exec',LEDGER:'ledger'};
const count=(n,w)=>n+' '+w+(n===1?'':'s');
const step=(name,cap,cls,tag)=>{const d=el('div','step '+cls);if(tag)d.append(el('span','pill ok',tag));const i=el('i');i.append(icon(ICON_OF[name]));d.append(i,el('b',null,name),el('small',null,cap));return d;};
  // Coin tab: the traded coin only (open position, else the last trade). Scanned coins stay behind their button.
  const tc=s.scan.find(q=>q.mint===s.traded);
  $('tabs').replaceChildren(...(s.traded?[(()=>{const d=el('div','tab');d.append(el('b',null,short(s.traded)+' / SOL'),el('small',null,tc?usd(tc.cap)+' · '+pct(tc.change)+' in 5 min':'no current scan row'));return d;})()]:[el('span','sub','No coin traded yet.')]));
  const xtag=s.position&&tc?short(s.traded)+' · '+Math.round(score(tc)):'';
  $('steps').replaceChildren(step('FEED',count(s.liveTotal,'coin'),'ok'),step('SCAN',s.picks.total+' seen',inRange?'ok':''),step('ANALYST',passed(roles)+' passed',lastRole?(lastRole.pass?'ok':'no'):''),step('RISK','stop armed','ok'),step('EXEC',count(s.closed,'close'),s.position?'ok':'',xtag),step('LEDGER',count(s.fills??s.journal.length,'row'),'ok'));
  // Signals for the traded coin only (the open position, else the best candidate). 0-100 each, from real numbers.
  const t=s.scan.find(q=>q.mint===(s.position?.mint??s.picks.mint))??s.scan[0];
  coinPill('sigcoin',t?.mint);coinPill('scorecoin',t?.mint);
  $('signals').replaceChildren(...(t?[
   ['Market cap '+size,cl(100-Math.abs((t.cap-(s.rules.capMin+s.rules.capMax)/2)/((s.rules.capMax-s.rules.capMin)/2))*50)],
   ['Buys in 5 min (15+)',cl(t.buys/60*100)],
   ['Buy/sell ratio ('+s.rules.buyRatio+':1+)',cl(t.sells>0?t.buys/t.sells/(2*s.rules.buyRatio)*100:t.buys/4*100)],
   ['5-min price change',cl(t.change/(s.rules.maxRise||60)*100)],
   ['5-min volume ($500+)',cl(t.volume/5000*100)],
   ['Passes entry rules',t.filter?100:0]]:[]).map(([l,v])=>bar(l,v,100)));
  $('ring').style.setProperty('--v',t?score(t):0);$('score').textContent=t?String(score(t)):'-';
  $('verdict').textContent=t?(t.filter?'passes the rules → risk → execution':'below the entry rules → no trade'):'no coin in range';
  $('verdict').className='pill '+(t&&t.filter?'ok':'bad');
  // The analyst's own last decision, as it was logged (its word, and whether that passed).
  const jr=s.team?null:roles.find(r=>r.role==='decision');
  $('decide').textContent=s.aiOff?'The AI is off for practice trades: the rules decide each buy.':jr?'AI analyst last decided '+String(jr.said??'-').toLowerCase()+' → '+(jr.pass?'buy':'no buy')+(jr.reason?' · '+jr.reason:''):(s.aiWhy?'No entry: '+s.aiWhy:(s.team?'See the votes on the Ghost Dip card.':'AI analyst has not decided on a coin yet.'));
  // Position card: price line of the held coin with the entry and stop levels marked.
  const p=s.position;
  $('poscoin').textContent=short(s.traded);
  $('pospill').textContent=p?'OPEN · STOP ARMED':'NO POSITION';$('pospill').className='pill '+(p?'ok':'');
  const rows=p?[['size',usd(p.cost)+(p.half?' still in, TP1 taken':'')+' · '+(p.qty>=1e6?(p.qty/1e6).toFixed(2)+'M':p.qty.toPrecision(3))+' units'],['entry','$'+p.price.toPrecision(4)],['buy quote',p.quotes?'$'+p.quotes.buy.price.toPrecision(4)+(p.quotes.buy.router?' · '+p.quotes.buy.router:''):'-'],['sell quote',p.quotes?'$'+p.quotes.sell.price.toPrecision(4)+(p.quotes.sell.router?' · '+p.quotes.sell.router:''):'-'],['stop',p.half?'the buy price, TP1 is taken':'−'+s.rules.stopLossPct+'% · before entry'],['take profit',two(p)?'half at +'+s.rules.takeProfitPct+'% (TP1), the rest at +'+s.rules.tp2Pct+'% (TP2)':'+'+s.rules.takeProfitPct+'% over entry']]:[['size','-'],['entry','-'],['buy quote','-'],['sell quote','-'],['stop','−'+s.rules.stopLossPct+'%'],['take profit','+'+s.rules.takeProfitPct+'%'+(s.rules.tp2Pct?', bigger coins in two steps':'')]];
  $('pos').replaceChildren(...rows.map(([k,v])=>{const tr=el('tr');tr.append(el('td','sub',k),el('td','num',v));return tr;}));
  $('move').textContent=p&&s.move!=null?pct(s.move):'-';$('move').className='move'+(!p||s.move==null?' none':s.move>0?' up':'');
  // The second and third coin it holds, one line each.
  $('heldrows').replaceChildren(...(s.positions||[]).slice(1).map(x=>{const r=el('div','row jrow'),b=el('div');b.append(el('span','tag ai','OPEN'),el('b',x.move==null?null:x.move>0?'ok':'bad',x.move==null?'no price now':pct(x.move)));r.append(b,copyBtn(x.mint),el('div','sub',short(x.mint)+' · '+usd(x.cost)+' in'+(x.half?' · TP1 taken, half is still in':'')));return r;}));
  const chart=$('chart');chart.replaceChildren();
  const sp=s.spark||[];
  if(sp.length>=2){
    const NS='http://www.w3.org/2000/svg',svg=document.createElementNS(NS,'svg'),line=document.createElementNS(NS,'polyline');
    svg.setAttribute('viewBox','0 0 300 130');svg.setAttribute('role','img');svg.setAttribute('aria-label','Price of the last trades of the held coin');
    const hi=Math.max(...sp,p.price),lo2=Math.min(...sp,p.price*0.92),r=hi-lo2||1,y=v=>125-115*(v-lo2)/r;
    line.setAttribute('points',sp.map((v,i)=>[300*i/(sp.length-1),y(v)].join(',')).join(' '));line.setAttribute('fill','none');line.setAttribute('stroke',sp[sp.length-1]>=p.price?'#2DE0A5':'#FF3B6B');line.setAttribute('stroke-width','2');svg.append(line);chart.append(svg);
    const mark=(label,v,cls)=>{const t=el('span',null,label);t.style.top=(y(v)/130*100)+'%';if(cls)t.style.color=cls;chart.append(t);};
    mark('entry',p.price,'#2DE0A5');if(p.half)mark('stop at the buy price',p.price,'#FF3B6B');else mark('stop −'+s.rules.stopLossPct+'%',p.price*(1-s.rules.stopLossPct/100),'#FF3B6B');
  }else chart.append(el('p','sub',p?'Waiting for the first trades of this coin to draw a line.':'No open position, so no price line.'));
  $('stats').replaceChildren(...[['pairs scanned',s.picks.total,Math.max(1,s.picks.total)],['in the '+size+' range',s.picks.inRange,Math.max(1,s.picks.total)],['passed the entry rules',s.scan.filter(q=>q.filter).length,Math.max(1,s.picks.total)],['closed trades',s.closed,Math.max(1,s.closed)]].map(([l,v,m])=>bar(l,v,m)),el('p','sub','paper fees '+usd(s.fees)+' · worst drawdown '+usd(s.drawdown)+' · 7 days '+usd(s.week)+' · 30 days '+usd(s.month)));
  $('aicost').textContent='AI spent '+usd5(s.ai);
  // Log: every AI role answer (newest first), then every paper fill.
  const tag=t=>el('span','tag '+(t==='BUY'||t==='ENTER'||t==='WIN'||t==='PASS'?'ok':t==='SELL'||t==='LOSS'||t==='SKIP'||t==='NO'?'bad':'ai'),t);
  const line=(time,name,cls,text)=>{const r=el('div','row');r.append(tag(name));if(cls)r.append(el('span',cls,time));r.append(document.createTextNode(' '+text));return r;};
  const fills=s.journal.map(f=>line(new Date(f.time).toLocaleTimeString(),f.side==='buy'?'ENTER':'SELL',f.side==='buy'?'ok':'bad',short(f.mint)+' · '+f.reason+' · '+f.qty.toPrecision(4)+' @ $'+f.price.toPrecision(4)+' · fee '+usd(f.fee)));
  const calls=(s.roles||[]).map(r=>line(new Date(r.at).toLocaleTimeString(),(r.role??'review').toUpperCase(),r.pass?'ok':'bad',short(r.mint)+' · said '+(r.said??'-')+' · cost $'+(r.cost??0).toFixed(6)));
  $('log').replaceChildren(...(calls.length||fills.length?[...calls,...fills]:[el('p','sub','No AI calls or paper fills yet.')]));
  $('scan').replaceChildren(...(s.scan.length?s.scan.map(q=>el('div','row',short(q.mint)+' · '+usd(q.cap)+' · buys '+q.buys+' / sells '+q.sells+' · price age '+(typeof q.priceAge==='number'?(q.priceAge/1000).toFixed(1)+' s':'unknown')+' · '+(q.filter?'passed the rules':'waiting'))):[el('p','sub','No pairs in the current scan.')]));
  // Trader scan (hidden with the scanned coins): wallets the feed really saw buying, nothing invented.
  const ts=s.traderScan;
  const trow=(t,what)=>crow(t.wallet,short(t.wallet)+' · '+what);
  $('traders').replaceChildren(...(ts&&ts.wallets?[
    el('p','sub','FOMO traders · bought 3 or more different coins in 5 minutes · '+ts.fomo.length),
    ...(ts.fomo.length?ts.fomo.map(t=>trow(t,t.coins+' coins · '+t.sol.toFixed(3)+' SOL')):[el('p','sub','None right now.')]),
    el('p','sub','Pump.fun traders · most SOL bought in 5 minutes · '+ts.pump.length),
    ...(ts.pump.length?ts.pump.map(t=>trow(t,t.sol.toFixed(3)+' SOL · '+t.coins+' coin(s)')):[el('p','sub','None right now.')])
  ]:[el('p','sub','No buyer data from the feed yet.')]));
  // Buy zone (hidden with the scanned coins): each coin with a Copy button, plus one button for every address.
  const zone=s.zone||[];
  $('zonesum').textContent=zone.length+' coin(s) in the buy zone · following '+s.traders+' wallet(s)';
  const zrow=c=>crow(c.mint,short(c.mint)+' · '+usd(c.cap)+' · '+c.volSol.toFixed(1)+' SOL in 5 min · buys '+c.buys+' / sells '+c.sells+(c.followed.length?' · followed wallet bought: '+c.followed.join(', '):''));
  $('zone').replaceChildren(...(zone.length?zone.map(zrow):[el('p','sub','Nothing in the buy zone right now.')]));
}
$('copyall').onclick=()=>copy((last&&last.liveMints||[]).join(String.fromCharCode(10)));
// What was opened on the page stays open on the next visit. Only this browser keeps it, and never a box for real money.
const VIEW='ghostdip.view';let view={};
try{const v=JSON.parse(localStorage.getItem(VIEW));if(v&&typeof v==='object')view=v;}catch{}
const keepView=(k,v)=>{view[k]=v;try{localStorage.setItem(VIEW,JSON.stringify(view));}catch{}};
const showScans=show=>{const box=$('scans');box.hidden=!show;$('toggle').textContent=show?'Hide scanned coins':'Show scanned coins';$('toggle').setAttribute('aria-expanded',String(show));};
$('toggle').onclick=()=>{const show=$('scans').hidden;showScans(show);keepView('scans',show);};
let detailsOn=false,setupSeen='';
const showDetails=on=>{detailsOn=on;document.body.classList.toggle('details',on);$('details').textContent=on?'Hide paper desk details':'Show paper desk details';$('details').setAttribute('aria-pressed',String(on));};
$('details').onclick=()=>{const on=!detailsOn;showDetails(on);keepView('details',on);};
if(view.scans===true)showScans(true);
if(view.details===true)showDetails(true);
// The switch for visitors. The server keeps it and takes it only from the owner's own wallet.
function drawShow(s){
  const on=s.show===true;$('showcard').hidden=typeof s.show!=='boolean';$('showsw').setAttribute('aria-checked',String(on));$('showsw').disabled=!signed;
  $('showstate').textContent=on?'On: anyone who opens this page sees your trades live and your public wallet address. When real money is on, they see the real trades with their receipts on the blockchain. They cannot press anything, and they never see a key, your password or the wallets you follow. With your address anyone can look up what is in that wallet.'
    :'Off: only you see the desk. Everybody else gets an empty page.';
}
$('showsw').onclick=async()=>{
  let r=null,j=null;try{r=await post('/show',{on:$('showsw').getAttribute('aria-checked')!=='true'},key);if(r.status!==403)j=await r.json();}catch{}
  $('showmsg').textContent=j&&j.say?j.say:r&&r.status===403?'Sign in with the owner wallet first. Nothing was changed.':'No answer from the server. Wait a moment and try again.';load();
};
// The Set-up card (setup.mjs): what is ready and what to tap for the rest. It never gets a key, only words about it.
// The Goal card (goals.mjs): how far the paper bot is on the way to the test that opens real money.
let goalsSeen='';
function drawGoals(g){
  $('goalcard').hidden=!g;if(!g)return;
  const now=JSON.stringify(g);if(goalsSeen===now&&$('goalrows').firstChild)return;goalsSeen=now;
  const done=g.steps.filter(x=>x.now==='done').length;$('goalpill').textContent=done+' of '+g.steps.length+' steps';$('goalpill').className='pill'+(done===g.steps.length?' ok':'');
  const b=bar('Trades',g.have,g.need);b.lastChild.textContent=g.have+' / '+g.need;b.children[1].setAttribute('role','img');b.children[1].setAttribute('aria-label',g.have+' of '+g.need+' trades');$('goalbar').replaceChildren(b);$('goalsay').textContent=g.say;
  $('goalrows').replaceChildren(...g.steps.map(x=>{
    const d=el('div','row'),t=el('div');d.append(el('span','tag '+(x.now==='done'?'ok':x.now==='next'?'ai':''),x.now==='done'?'DONE':x.now==='next'?'NEXT':'LATER'),el('b',null,x.name));
    t.append(el('div','sub',Number.isFinite(x.at)?'Reached on '+new Date(x.at).toLocaleDateString([],{month:'short',day:'numeric',year:'numeric'})+'.':x.say));d.append(t);return d;
  }));
}
function drawSetup(rows){
  $('setupcard').hidden=!rows;if(!rows)return;
  const left=rows.filter(r=>r.now==='todo').length,box=$('setuprows'),now=JSON.stringify(rows);
  $('setuppill').textContent=left?left+' to do':'ready';$('setuppill').className='pill'+(left?'':' ok');
  if(setupSeen===now&&box.firstChild)return; // unchanged: a link keeps its focus and a tap is not lost
  setupSeen=now;
  box.replaceChildren(...rows.map(r=>{
    const d=el('div','row'),t=el('div');d.append(el('span','tag '+(r.now==='done'||r.tag==='WORKS'?'ok':r.now==='todo'&&!r.tag?'bad':'ai'),r.tag?r.tag:r.now==='done'?'READY':r.now==='todo'?'TO DO':'WAIT'),el('b',null,r.name));
    t.append(el('div','sub',r.say));if(r.todo)t.append(el('div',null,r.todo));
    if(r.link){const a=el('a','btn','Open the Jupiter key page');a.href=r.link;a.target='_blank';a.rel='noopener noreferrer';t.append(a);}
    d.append(t);return d;
  }));
}
// The journal and what the paper trades say so far (learn.mjs). Shown only: nothing here changes a rule.
const plusUsd=n=>(n>0?'+':'')+usd(n),count2=(n,w)=>n+' '+w+(n===1?'':'s'),times=n=>n===1?'once':(n??0)+' times';
const heldFor=ms=>ms<90000?Math.round(ms/1000)+' s':Math.round(ms/60000)+' min';
const when=t=>new Date(t).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
// The models inside Ghost Dip (team.mjs, voters.mjs): the Trader decides, the Advisor stands by, the Reviewer learns.
let teamSeen='';
function drawTeam(t,models){
  $('teamcard').hidden=!t;if(!t)return;
  const now=JSON.stringify([t,models]);if(now===teamSeen&&$('teamwho').firstChild)return;teamSeen=now;
  const pct=n=>n==null?'-':(n>0?'+':'')+n.toFixed(1)+'%',cents=n=>n>0&&n<.01?'under $0.01':usd(n),tone=n=>n>0?'ok':n<0?'bad':null;
  $('teamsay').textContent='The Trader alone decides to buy and to sell. The Advisor is asked at the same moment and decides only when the Trader does not answer. The Reviewer writes a lesson after each trade and the advice for the next ones.'+(t.why?' Now: '+t.why+'.':'');
  const who=(name,job,today,say)=>{const d=el('div','row');d.append(el('span','tag ai',name),el('b',null,job),el('div','sub',today),el('div','sub',say));return d;};
  const day=(x,w)=>count2(x.n,w)+' · '+cents(x.usd),T=t.trader,seen={trader:'Today '+day(T.buys,'buy decision')+', '+count2(T.looks.n,'look')+' at open trades · '+cents(T.looks.usd),advisor:'Today '+day(t.advisor.today,'answer')};
  $('teamwho').replaceChildren(...(models||[]).map(m=>who(m.name,m.job==='trader'?'Decides: buy or skip, then hold or sell':'Second opinion, decides when the Trader is silent',seen[m.job],'After its yes '+pct(m.yes.avg)+' a trade ('+m.yes.n+') · after its no '+pct(m.no.avg)+' ('+m.no.n+'). '+m.say+'.'+(m.job==='trader'?' '+T.sell.n+' finished with a SELL'+(T.sell.n?' ('+pct(T.sell.avg)+' against the real sale)':'')+'. '+T.say+'.':''))),
    who(t.reviewer.name,'Writes the lesson after each trade and the plan','Today '+day(t.reviewer.today,'note'),'It cannot buy or sell.'));
  const p=t.plan,pd=el('div','row');pd.append(el('span','tag ai','PLAN'),el('b',null,p.v?'Plan '+p.v+', written from its own trades':'No plan yet'),...p.list.map(x=>el('div','sub',x)),
    el('div','sub',p.v?(p.after&&p.after.trades?'Since then: '+count2(p.after.trades,'trade')+', '+p.after.won+' won ('+pct(p.after.averagePct)+' a trade). ':'')+'Next check: '+p.since+' of '+p.every+' finished trades.':'The first one comes after '+p.every+' finished trades ('+p.since+' so far).'));
  $('teamwho').append(pd);
  $('teamrows').replaceChildren(...(t.rows.length?t.rows.map(r=>{
    const d=el('div','row');d.append(el('span','tag '+(r.open||r.pct==null?'ai':r.pct>0?'ok':'bad'),r.open?'OPEN':r.pct==null?'ENDED':r.pct>0?'WIN':'LOSS'),el('b',r.open?null:tone(r.pct),(r.open?short(r.mint):pct(r.pct)+' · '+short(r.mint))+(r.who?' · an older account':'')));
    if(r.watch||r.open)d.append(el('div','sub',T.name+': '+(r.watch?(r.watch.act==='?'?'no clear answer':r.watch.act)+(r.watch.why?' · '+r.watch.why:''):r.who==='wide'?'does not watch this one':'starts watching')+(r.sell?' · said SELL at '+pct(r.sell.move):'')));
    if(!r.open)d.append(el('div','sub',t.reviewer.name+': '+(r.lesson||'no lesson yet')));return d;
  }):[el('p','sub','No paper trade yet. Each new one is looked at here by itself.')]));
  $('teamnote').textContent='After enough trades you see here if their word is worth anything.'+(t.limit==null?'':' Together they may spend '+usd(t.limit)+' a day.');
}
let learnSeen='';
function drawLearn(l){
  $('journalcard').hidden=$('learncard').hidden=!l;if(!l)return;
  // Nothing new: the list stays as it is, so a button keeps its focus and a tap is not lost. Only "Copied" goes back to "Copy".
  const now=JSON.stringify(l),old=$('jrows');
  if(now===learnSeen&&old.firstChild){for(const b of old.querySelectorAll('button'))b.textContent=wasCopied(b.dataset.coin)?'Copied':'Copy';return;}
  learnSeen=now;
  const j=l.journal,k=l.learned,size=c=>c?' · coin size $'+(c/1000).toFixed(1)+'k':'';
  $('jnet').textContent=plusUsd(j.net);$('jnet').className='pill'+(j.net>0?' ok':j.net<0?' bad':'');
  $('jsum').textContent=j.closed?count2(j.closed,'trade')+' · '+j.wins+' won · fees '+usd(j.fees)+' are taken off, AI cost is not'+(j.closed>j.rows.length?' · the newest '+j.rows.length+' are shown, all are saved':''):'';
  const item=(name,cls,head,mint,text)=>{const r=el('div','row jrow'),b=el('div');b.append(el('span','tag '+cls,name),el('b',cls==='ai'?null:cls,head));const cp=copyBtn(mint);cp.dataset.coin=mint;r.append(b,cp,el('div','sub',short(mint)+' · '+text));return r;};
  const rows=j.rows.map(t=>item(t.net>0?'WIN':t.net<0?'LOSS':'EVEN',t.net>0?'ok':t.net<0?'bad':'ai',plusUsd(t.net)+' ('+(t.pct>0?'+':'')+t.pct.toFixed(1)+'%)',t.mint,
    when(t.in)+' · '+usd(t.cost)+' in'+size(t.cap)+' · held '+heldFor(t.held)+' · sold: '+t.why+(t.ai?' · AI: '+t.ai.yes+' yes'+(t.ai.no?', '+t.ai.no+' no':''):'')));
  for(const o of j.opens)rows.unshift(item('OPEN','ai',usd(o.cost)+' in',o.mint,'bought '+when(o.in)+size(o.cap)));
  $('jrows').replaceChildren(...(rows.length?rows:[el('p','sub','No finished paper trade yet. Each one is written here by itself and stays saved after a restart.')]));
  $('learnsay').textContent=k.say;
  $('learntips').replaceChildren(...k.tips.map(t=>{const r=el('div','row');r.append(el('span','tag ai',t.sure?'IDEA':'EARLY'),document.createTextNode(t.text));return r;}));
  const part=(title,list)=>{const box=el('div','lgroup');box.append(el('div','sub',title),...list.map(r=>{const d=el('div','lrow');d.append(el('span',null,r.name),el('span','sub',r.wins+' of '+r.closed+' won'),el('b',r.net>0?'ok':r.net<0?'bad':null,plusUsd(r.net)));return d;}));return box;};
  $('learnrows').replaceChildren(...k.groups.map(g=>part(g.title,g.rows)),...(k.refused?[part('Coins the AI refused, bought by the account without AI',[{...k.refused,name:k.refused.say}])]:[]));
  $('learnnote').textContent='The bot does not change its own rules. You decide.';
}
// The bot panel. Its numbers come only from the bot's own book and wallet (s.bot): never the paper numbers.
// The switch and the kill switch are sent with the wallet session token; the server refuses anyone else.
function drawBot(s){
  const b=s.bot,c=$('botcard');
  if(!b){c.hidden=true;return;}
  c.hidden=false;
  const on=!!b.on,usdc=n=>(Number.isFinite(n)?n.toFixed(4):'-')+' USDC';
  $('botpill').textContent=b.kill?'KILL SWITCH ON':on?(s.running?'BOT ON · RUNNING · REAL USDC':'BOT ON · STOPPED · REAL USDC'):b.armed?'OFF · armed':'OFF · server not armed';
  $('botpill').className='pill '+(b.kill||on?'bad':'ok');
  $('botlimits').textContent='Limits: 1 USDC a buy · 1 open position · 5 USDC a day · stops buying at -0.5 USDC for the day · 1% slippage · kill switch · one order at a time';
  $('botfunds').textContent=(b.address?'Bot wallet '+short(b.address)+' · ':'Bot wallet: not set · ')+(b.funds?usdc(b.funds.usdc)+' · '+b.funds.sol.toFixed(4)+' SOL for fees':'balance not read yet')+(b.funds&&b.funds.usdc<1?' · too low to buy':'');
  $('botday').textContent='Today '+usdc(b.daily)+' · spent '+usdc(b.spent)+' · '+b.closed+' closed · '+b.wins+' W · '+b.losses+' L · net '+usdc(b.net)+(b.halted?' · HALTED: no new buys today':'')+(b.pos?' · open: '+short(b.pos.mint)+' cost '+usdc(b.pos.cost):'')+(b.pending?' · order waiting for the chain':'')+(b.gate?' · gate: '+b.gate.reason:'');
  $('botbooks').textContent=s.botBooks||'Books: -';
  // The bot's last answer (including "refused: ..." with the reason) is shown here, so the owner never has to guess why no order was sent.
  if(on)$('botmsg').textContent=s.message||'-'; // off: the message is the paper bot's
  $('botsw').textContent=on?'Bot on · switch to paper':s.running?'Bot off · stop the desk first':'Bot off · switch on';
  $('botsw').disabled=s.viewer==='public'||s.running;
  $('botkill').textContent=b.kill?'Kill switch ON · release':'Kill switch';
  $('botkill').disabled=s.viewer==='public';
  $('botlog').replaceChildren(...(b.log.length?b.log.map(f=>{
    const row=el('div','row',(f.side||'?').toUpperCase()+' '+short(f.mint)+' · '+usdc(f.usdc)+' · fee '+(Number.isFinite(f.fee)?f.fee.toFixed(6):'-')+' SOL'+(f.pnl===null||f.pnl===undefined?'':' · profit '+usdc(f.pnl))+' · '+new Date(f.time).toLocaleString()+' · '+(f.reason||'')+' · ');
    if(f.signature&&/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(f.signature)){const a=el('a',null,'receipt '+f.signature.slice(0,8)+'…');a.href='https://solscan.io/tx/'+f.signature;a.target='_blank';a.rel='noopener noreferrer';row.append(a);}
    return row;
  }):[el('p','sub','No bot trade yet.')]));
  if(on){
    // The header must say the same as the badge: real USDC, the bot's own wallet, never the paper book.
    // Simple motion: when a new balance read is higher or lower than the last one, the number slides in from below or above
    // and stays green or red until the next read. Nothing else moves.
    const bal=b.funds?b.funds.usdc:null,diff=botPrev!==null&&bal!==null?bal-botPrev:null,moved=diff!==null&&Math.abs(diff)>1e-9;
    $('mode').textContent='BOT MODE · REAL USDC';$('mode').className='pill bad';
    $('modeline').textContent='BOT · real USDC from the bot wallet · you can lose all of it · every trade logged with its chain receipt';
    $('foot').textContent='BOT MODE: the bot trades real USDC from its own server wallet (1 USDC a buy). Past results do not predict real ones. Not financial advice.';
    $('cash').textContent=b.funds?usdc(bal):'- USDC';
    $('cash').style.color=moved?(diff>0?'#2DE0A5':'#FF3B6B'):'';
    if(moved&&typeof $('cash').animate==='function')$('cash').animate([{transform:'translateY('+(diff>0?'10px':'-10px')+')',opacity:.35},{transform:'none',opacity:1}],{duration:500,easing:'ease-out'});
    $('spark').setAttribute('aria-label','Bot wallet USDC balance over time');
    $('started').textContent='BOT wallet balance · not the paper book'+(moved?(diff>0?' · up ':' · down ')+usdc(Math.abs(diff))+' since the last read':'');
    botPrev=bal;
    $('wl').textContent=(b.closed===1?'1 trade':b.closed+' trades')+' · '+b.wins+' W · '+b.losses+' L';
    $('real').disabled=true;$('real').setAttribute('aria-label','Bot is on: switch it to paper first');
  }
}
$('botsw').onclick=async()=>{
  if(!signed){$('botmsg').textContent='Sign in with the owner wallet first. Nothing was changed.';return;}
  await load('bot');$('botmsg').textContent=last&&last.message||'-';
};
$('botkill').onclick=async()=>{
  if(!signed){$('botmsg').textContent='Sign in with the owner wallet first. Nothing was changed.';return;}
  await load(last&&last.bot&&last.bot.kill?'unkill':'kill');$('botmsg').textContent=last&&last.message||'-';
};
// The wallet's sign-in is kept in this browser, so a reload, another tab or a restart of the server does not end it. The private link's
// key is never kept. A browser that stores nothing works too: then a reload signs out.
const KEEP='ghostdip.signin';
const kept=()=>{try{const k=JSON.parse(localStorage.getItem(KEEP));return k&&/^[0-9a-f]{64}$/.test(k.t)&&/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(k.a)?k:null;}catch{return null;}};
const forget=()=>{try{localStorage.removeItem(KEEP);localStorage.removeItem(VIEW);}catch{}view={};showScans(false);showDetails(false);};
// Wipes first: what the wallet login showed must not stay on the page.
function useLink(why){drawPrivate({viewer:'public',wc:last&&last.wc});key=linkKey;wallet=null;signed='';$('signout').hidden=true;$('who').textContent=why;$('aikey').disabled=true;$('aisave').disabled=true;
  for(const id of ['aikey','smartadr','gmmint','usdcmint'])$(id).value='';for(const id of ['ack','botack'])$(id).checked=false;} // nothing typed stays for the next person
// The private link opened in a tab that already shows the desk: the browser does not reload the page, so read the new key here.
if(typeof window!=='undefined')window.onhashchange=()=>{const k=location.hash.slice(1);if(k&&k!==linkKey){linkKey=k;if(signed&&kept())return;useLink('not signed in');load();}};
// The wallet login ended (30 days without a visit, or Sign out on another device): use a newer sign-in from another tab, or else go back
// to the private link, if this page was opened with one.
function ended(){
  const k=kept();
  if(k&&k.t!==key){key=k.t;signedIn(k.a);}
  else{forget();useLink('signed out: sign in with the wallet again for real-money details');}
  return load();
}
async function load(action='status'){
  const n=++seq;
  try{
    const r=await fetch('/'+action,{method:'POST',headers:{Authorization:'Bearer '+key,...(action==='mode'&&$('ack').checked?{'X-Risk-Ack':'accepted'}:{}),...(action==='bot'&&$('botack').checked?{'X-Risk-Ack':'accepted'}:{})},signal:AbortSignal.timeout(4000)});
    // On your own computer the server answers 403 to a wallet login that ended.
    if(r.status===403&&action==='status'&&key!==linkKey&&n===seq)return ended();
    if(r.status===403){watchOnly=true;$('watch').hidden=false;$('run').disabled=true;$('real').disabled=true;if(n===seq)$('health').textContent='Read-only link. Open the private link from the worker terminal to control the bot.';return;}
    if(!r.ok)throw Error();const s=await r.json();if(n!==seq)return;watchOnly=false;$('watch').hidden=true;
    if(stranger(s.viewer)&&key!==linkKey)return ended();
    draw(s);
  }catch{if(n===seq){$('health').textContent='No answer from the server. The numbers below are old. It tries again by itself every few seconds.';$('state').textContent='no answer';$('dot').className='dot off';}}
}
const B58='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function b58(bytes){let n=0n;for(const x of bytes)n=n*256n+BigInt(x);let s='';while(n>0n){s=B58[Number(n%58n)]+s;n/=58n;}for(const x of bytes){if(x===0)s='1'+s;else break;}return s;}
const post=(path,body,token)=>fetch(path,{method:'POST',headers:Object.assign({'Content-Type':'application/json'},token?{Authorization:'Bearer '+token}:{}),body:JSON.stringify(body||{}),signal:AbortSignal.timeout(8000)});
// Wallet sign-in: a browser wallet (Phantom, Solflare) signs a one-time message. No private key and no payment leaves the wallet.
// One sign-in for every wallet: a browser wallet (Phantom, Solflare) or a WalletConnect wallet on a phone.
let wallet=null,wcAdapter=null,asking=0,asked=null;const later=new Set(); // later: wallets that said no, so another one goes first
// have = the address that is signed in already, or nothing.
async function loginWith(w,have){
  // Browser wallets answer connect() with {publicKey}; the WalletConnect adapter answers nothing and sets w.publicKey.
  const conn=await w.connect(),pk=(conn&&conn.publicKey)||w.publicKey;
  if(!pk)throw Error('no address');
  const address=pk.toString();
  if(have&&address===have){wallet=w;signedIn(address);return true;} // still signed in: the wallet is only needed for its signature under a swap
  // A server that is down or busy is never blamed on the wallet. 403 is its "no" to this wallet.
  const ask=async(path,body)=>{let r=null;try{r=await post(path,body);}catch{}if(!r||!(r.ok||r.status===403))throw Object.assign(Error('no answer'),{server:true});return r;};
  const c=await (await ask('/auth/challenge')).json();
  const sig=await w.signMessage(new TextEncoder().encode(c.message),'utf8');
  const pw=$('signpw')&&$('signpw').value,r=await ask('/auth/login',{address,nonce:c.nonce,signature:b58(sig.signature||sig),...(pw?{password:pw}:{})});
  if(!r.ok){
    const no=await r.json().catch(()=>({}));
    // Only the owner's own wallet is told this. The wallet itself was right, so the next tap asks the same one.
    if(no.password){$('pwbox').hidden=false;$('signpw').value='';$('who').textContent=no.password==='wait'?'Too many wrong passwords. Wait 15 minutes, then try again.':'Your wallet is right, but the password is not. Type it again, then sign in.';return null;}
    $('who').textContent=no.ownerSet===false?'The server has no usable owner address. In Render, set OWNER_WALLET to your public wallet address, with no space or other text around it.':
      short(address)+' is not the owner wallet, or signing took over 5 minutes. '+(others(w)?OTHER:'Choose the owner wallet in your wallet app and try again.');return false;
  }
  key=(await r.json()).token;wallet=w;
  try{localStorage.setItem(KEEP,JSON.stringify({t:key,a:address}));}catch{}
  signedIn(address);load();return true;
}
function signedIn(address){
  signed=address;if($('pwbox')){$('pwbox').hidden=true;$('signpw').value='';}$('who').textContent='signed in '+address.slice(0,4)+'…'+address.slice(-4);
  for(const id of ['aikey','aisave'])$(id).disabled=false;if($('signout'))$('signout').hidden=false;
}
// Wallets put themselves in the page under these names; one wallet can use two of them.
const wallets=()=>[...new Set([window.solana,window.phantom&&window.phantom.solana,window.solflare,window.coinbaseSolana])].filter(x=>x&&x.signMessage);
const others=w=>wallets().length>1&&wallets().includes(w),OTHER='Tap the button again to use your other wallet.';
// Safari and Chrome on a phone hold no wallet: the desk has to be opened inside the wallet app, where the button works.
// The link has the site's address only. The key of a private link never leaves this page.
function phoneLinks(){
  const n=window.navigator||{},phone=/iPhone|iPad|Android|Mobile/i.test(n.userAgent||'')||(/Mac/.test(n.platform||'')&&n.maxTouchPoints>1);
  if(phone){
    const site=encodeURIComponent(location.origin+'/');
    $('inphantom').href='https://phantom.app/ul/browse/'+site+'?ref='+site;$('insolflare').href='https://solflare.com/ul/v1/browse/'+site+'?ref='+site;
    $('walletapps').hidden=false;
  }
  return phone;
}
// One question at a time. After a minute without an answer the button works again, with the next wallet.
async function signIn(w){
  if(asking)return;
  if(!$('pwbox').hidden&&!$('signpw').value){$('who').textContent='Type your password first, then tap Sign in.';$('signpw').focus();return;}
  const before=$('who').textContent,mine=asking=Date.now();asked=w;
  // Never silent: say what to do at once, and what to try when the wallet does not answer.
  if(!wallet)$('who').textContent='Look in your wallet: it asks you to connect, then to sign a message. Signing in costs nothing.';
  const slow=setTimeout(()=>{if(asking===mine&&!wallet)$('who').textContent='Your wallet has not answered. Open and unlock it.'+(phoneLinks()?' Or open the desk in Phantom or Solflare below.':' Or reload this page and try again.');},8000);
  try{const ok=await loginWith(w,signed);if(ok){later.clear();$('walletapps').hidden=true;}else if(ok===false)later.add(w);}
  catch(e){
    if(!wallet&&!(e&&e.server))later.add(w);
    if(asking===mine)$('who').textContent=signed?before:e&&e.server?'No answer from the server. Wait a moment and try again.':'Sign-in cancelled in the wallet.'+(others(w)?' '+OTHER:'');
  }
  finally{clearTimeout(slow);if(asking===mine)asking=0;}
}
const gaveUp=()=>{if(asking&&Date.now()-asking>=60000){later.add(asked);asking=0;}};
$('signin').onclick=async()=>{
  gaveUp();
  const all=wallets();if(all.every(x=>later.has(x)))later.clear();
  const w=all.find(x=>!later.has(x));
  if(!w){
    const phone=phoneLinks();
    $('who').textContent=phone?'Open the desk in your wallet app, then sign in there.':'No Solana wallet in this browser. Add the Phantom or Solflare extension, then reload this page.';return;
  }
  return signIn(w);
};
$('signpw').onkeydown=e=>{if(e.key==='Enter')$('signin').onclick();};
$('signout').onclick=async()=>{
  const b=$('signout');if(b.disabled)return;b.disabled=true;
  let ok=false;try{const r=await post('/auth/logout',{},key);ok=r.ok||r.status===403;}catch{} // 403: this login had already ended
  b.disabled=false;
  if(!ok){$('who').textContent='No answer from the server: you are still signed in. Wait a moment and try again.';return;}
  forget();useLink('signed out on all your devices');load();
};
// The same button beside the private message at the top. The answer and the wallet links are in the Account card, so go there first.
$('signtop').onclick=async()=>{$('account').scrollIntoView({block:'center'});await $('signin').onclick();if(wallet)window.scrollTo(0,0);else $('account').scrollIntoView({block:'center'});};
$('signinwc').onclick=async()=>{
  const late=()=>!window.GhostWC&&document.readyState!=='complete',was=wallet;
  if(late()){
    $('who').textContent='One moment: this page is still loading its wallet part.';for(let i=0;i<80&&late();i++)await new Promise(f=>setTimeout(f,250));
    if(asking||wallet!==was)return; // signed in with another wallet meanwhile
    if(late()){$('who').textContent='The wallet part of this page has not arrived. Reload this page and try again.';return;}
  }
  const WC=window.GhostWC&&window.GhostWC.WalletConnectWalletAdapter;
  if(!WC){$('who').textContent='WalletConnect is not installed on this server yet.';return;}
  try{
    // 'mainnet-beta' is the value the adapter checks for mainnet; anything else opens a Devnet session.
    if(!wcAdapter)wcAdapter=new WC({network:'mainnet-beta',options:{projectId:last.wc}});
  }catch{$('who').textContent='WalletConnect could not start. Use the wallet app instead.';return;}
  gaveUp();await signIn(wcAdapter);
  // Not signed in: let go of this wallet, or the next tap would silently use the same one again.
  if(!asking&&wallet!==wcAdapter)try{await wcAdapter.disconnect();}catch{}
};
$('aisave').onclick=async()=>{
  // Says what was wrong, never the key itself. The box is emptied each time, so a key does not stay on the screen.
  const k=$('aikey').value.trim();$('aikey').value='';
  if(!k){$('who').textContent='The box is empty: paste your OpenRouter key into it first. Nothing was changed.';return;}
  let r=null;try{r=await post('/aikey',{key:k},key);}catch{}
  $('who').textContent=r&&r.ok?'AI key accepted (kept in server memory only)':
    r&&r.status===400?'That is not a complete key: it has '+k.length+' characters'+(k.split(' ').length>1?' and a space inside':'')+'. An OpenRouter key is one long word that starts with sk-or-. Copy it again. Nothing was changed.':
    r&&r.status===403?'Your sign-in has ended: sign in with the wallet again, then add the key. Nothing was changed.':
    'No answer from the server. Wait a moment and try again.';
  load();
};
// Smart wallets: the switch and its list. The server keeps them and refuses anyone but the signed-in owner; its answer is shown as it is.
async function smartSend(change){
  let r=null,j=null;try{r=await post('/smart',change,key);if(r.status!==403)j=await r.json();}catch{}
  $('smartmsg').textContent=j&&j.say?j.say:r&&r.status===403?'Sign in with the owner wallet first. Nothing was changed.':'No answer from the server. Wait a moment and try again.';
  if(j&&j.ok&&typeof change.on==='boolean')$('smartsw').setAttribute('aria-checked',String(change.on)); // the switch moves with the words, not at the next look at the server
  await load();return !!(j&&j.ok);
}
const rowBtn=(text,label,b,fn)=>{const r=el('div','row'),x=el('button',null,b);x.type='button';x.disabled=!signed;x.setAttribute('aria-label',label);x.onclick=fn;r.append(el('span',null,text),x);return r;};
function drawSmart(s){
  const m=s.smart;$('smartcard').hidden=!m;if(!m)return;
  $('smartsw').setAttribute('aria-checked',String(m.on));for(const id of ['smartsw','smartadr','smartadd'])$(id).disabled=!signed;
  $('smartstate').textContent=(m.on?'On: the paper bot buys a coin only if a wallet you follow bought it in the last 10 minutes. Expect fewer trades.':'Off: a coin does not have to be bought by one of these wallets. The practice accounts still count what these wallets buy: it helps a coin to pass.')+(m.count?' Following '+m.count+(m.count===1?' wallet.':' wallets.'):'')+(signed?'':' Sign in with the wallet to change it.');
  $('smartlist').replaceChildren(...m.list.map(t=>rowBtn(t.name.includes('…')?t.name:t.name+' · '+short(t.address),'Stop following '+t.name,'Remove',()=>smartSend({remove:t.address}))));
  const now=((s.traderScan&&s.traderScan.pump)||[]).filter(t=>!m.list.some(x=>x.address===t.wallet)).slice(0,5);
  $('smartpick').replaceChildren(el('p','sub',now.length?'These wallets spent the most in the last 5 minutes on coins the bot watches. That does not mean they make a profit.':'No buyers seen right now. Look again in a minute.'),
    ...now.map(t=>rowBtn(short(t.wallet)+' · '+t.sol.toFixed(2)+' SOL','Follow '+t.wallet,'Follow',()=>smartSend({add:{address:t.wallet}}))));
}
$('smartsw').onclick=()=>smartSend({on:$('smartsw').getAttribute('aria-checked')!=='true'});
$('smartadd').onclick=async()=>{if(await smartSend({add:{address:$('smartadr').value}}))$('smartadr').value='';};
$('smartfind').onclick=()=>{const p=$('smartpick'),show=p.hidden;p.hidden=!show;$('smartfind').textContent=show?'Hide wallets buying now':'Show wallets buying now';$('smartfind').setAttribute('aria-expanded',String(show));};
// Live chart: GMGN's own chart page in a closed frame. It is loaded only after a tap; GMGN then sees which coin is looked at.
// The frame cannot reach this page, open windows or lead it away.
function closeChart(){$('gmbox').replaceChildren();$('gmlinks').hidden=true;$('gmmsg').textContent='';}
$('gmclose').onclick=closeChart;
$('gmgo').onclick=()=>{
  // A pasted link works too: the coin address inside it is used.
  const m=($('gmmint').value.match(/[1-9A-HJ-NP-Za-km-z]{32,44}/g)||[]).pop();
  closeChart();
  if(!m){$('gmmsg').textContent='That is not a Solana coin address. Copy the whole address and try again.';return;}
  $('gmmint').value=m;
  const f=el('iframe');f.title='GMGN live chart of coin '+m;f.setAttribute('sandbox','allow-scripts allow-same-origin');f.referrerPolicy='no-referrer';
  f.src='https://www.gmgn.cc/kline/sol/'+m+'?theme='+(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')+'&interval=1';
  $('gmbox').append(f);$('gmopen').href='https://gmgn.ai/sol/token/'+m;$('gmlinks').hidden=false;
  $('gmmsg').textContent='Chart of '+short(m)+' from GMGN. If it stays empty, tap Open on GMGN.';
};
// USDC buy. The page only asks; the swap is signed in your own wallet and counts only from the chain's receipt.
const b64=b=>{let s='';for(const x of b)s+=String.fromCharCode(x);return btoa(s);};
let shown=0; // the open order this page showed last
function drawUsdc(u){
  const c=$('usdccard');if(!u){c.hidden=true;return;}
  c.hidden=false;
  $('usdclimits').textContent=u.limits.perTrade+' USDC a buy · '+u.limits.perDay+' USDC a day · '+u.limits.slippageBps/100+'% slippage · one order at a time'+(u.locked?'':' · spent today '+u.spent+' USDC');
  const out=!!u.open&&!!(u.open.sent||u.open.signature);
  $('usdcpill').textContent=!u.open?'no open order':u.open.signature?'sent · waiting for the chain':!out?'prepared · not sent':u.open.asks?'maybe sent · asking the chain':'maybe sent · check your wallet';
  $('usdcpill').className='pill '+(u.open?'bad':'ok');
  $('usdcgo').disabled=!!$('usdcgo').busy||!!u.open||!u.owner||!u.jupiter;$('usdcdrop').hidden=!u.open||(out&&!u.open.canDrop);
  if(!u.owner)$('usdcmsg').textContent='Set OWNER_WALLET on the server first: that wallet is the only one that can buy.';
  else if(!u.jupiter)$('usdcmsg').textContent='Set JUPITER_API_KEY on the server first: it is needed to ask Jupiter for a swap.';
  // The private link alone does not get the orders and receipts (real money): the server leaves them out and says so.
  if(u.locked){$('usdcpill').textContent='owner wallet only';$('usdcpill').className='pill';$('usdcgo').disabled=true;$('usdcdrop').hidden=true;$('usdclog').replaceChildren(el('p','sub','Sign in with the owner wallet to see real USDC orders and receipts.'));return;}
  if(out&&(u.open.asks||u.open.signature))lookUp();
  // The order this page showed is closed: here, in another tab or because it was too old. Tell how it ended and free the button of a wallet
  // that is still silent. While the answer to a send is on its way this waits, so that the result is the last thing said.
  const go=$('usdcgo');
  if(shown&&(!u.open||u.open.at!==shown)&&!(go.busy&&go.busy.sent)){
    const cj=u.last&&u.last.at===shown?u.last:{why:'This order is closed. If it bought, its receipt is in the list below.'};
    shown=0;if(go.busy){go.busy=null;go.disabled=!!u.open||!u.owner||!u.jupiter;}
    $('usdcmsg').textContent=cj.state==='done'?'Confirmed on chain: '+cj.receipt.usdc+' USDC → '+cj.receipt.qty.toPrecision(6)+' tokens.':cj.why;
  }
  if(u.open)shown=u.open.at;
  $('usdclog').replaceChildren(...u.log.map(r=>{const d=el('div','row',new Date(r.time).toLocaleString()+' · '+r.usdc+' USDC → '+r.qty.toPrecision(6)+' of '+short(r.mint)+' · ');const a=el('a',null,'receipt '+r.signature.slice(0,8)+'…');a.href='https://solscan.io/tx/'+r.signature;a.target='_blank';a.rel='noopener noreferrer';d.append(a);return d;}));
}
const swapLine=o=>'Jupiter: '+o.usdc+' USDC → '+(o.tokens==null?'your coin (your wallet shows how many)':o.tokens.toPrecision(6)+' tokens')+' · slippage up to '+o.slippageBps/100+'% · now confirm in your wallet.';
$('usdcgo').onclick=async()=>{
  const go=$('usdcgo');if(go.busy)return; // one tap, one order
  // Checked first, so nothing is opened on the server without a wallet to sign it: the order would only have to be dropped.
  if(wallet&&!window.solanaWeb3&&document.readyState!=='complete'){$('usdcmsg').textContent='This page is still loading its wallet part. Try again in a moment. Nothing was prepared.';return;}
  if(!window.solanaWeb3||!wallet){$('usdcmsg').textContent='Sign in with a wallet first: the swap is signed in your own wallet. Nothing was prepared.';return;}
  $('usdcmsg').textContent='Asking Jupiter for a swap…';
  // me = this tap. After a drop the button serves the next one, and a late answer of this wallet does nothing.
  let step='open';const me=go.busy={};go.disabled=true;
  try{
    const r=await post('/usdc/start',{mint:$('usdcmint').value.trim(),usd:Number($('usdcusd').value)},key),j=await r.json();
    if(!j.ok){step='';$('usdcmsg').textContent=j.why||'refused';return;}
    const o=j.order;$('usdcmsg').textContent=swapLine(o);
    const W=window.solanaWeb3,tx=W.VersionedTransaction.deserialize(Uint8Array.from(atob(o.transaction),c=>c.charCodeAt(0)));
    const signed=await wallet.signTransaction(tx);
    if(go.busy!==me){step='';return;}
    step='sent';me.sent=true;shown=o.at;
    const s=await post('/usdc/submit',{requestId:o.requestId,signed:b64(signed.serialize())},key);
    if(s.status===403||s.status===413)step='open'; // refused before anything was sent, for example because the sign-in ended
    const sj=await s.json();
    $('usdcmsg').textContent=sj.ok?'Sent to the chain. Waiting for the receipt…':(sj.why||'not sent');
  }catch{
    if(go.busy!==me)step='';
    else $('usdcmsg').textContent=step==='sent'?'No answer from the server. The swap may have gone out: the desk asks the chain and shows the result here. Check your wallet activity.':
      'Cancelled or failed: nothing was sent by this page. Check your wallet activity.';
  }finally{if(go.busy===me){go.busy=null;go.disabled=false;}if(step)load();}
};
// A sent order is looked up on the chain each time the card is drawn, until the chain answers: also after a reload or a lost answer.
let looking=false;
async function lookUp(){
  if(looking||$('usdcgo').busy)return;
  looking=true;const mine=key;
  try{
    const cj=await (await post('/usdc/confirm',{},mine)).json();
    if(key!==mine||(cj.state!=='done'&&cj.state!=='failed'))return; // drawUsdc tells how it ended
    load();
  }catch{}finally{looking=false;}
}
$('usdcdrop').onclick=async()=>{const r=await post('/usdc/drop',{},key),j=await r.json();if(j.ok)$('usdcgo').busy=null;$('usdcmsg').textContent=j.ok?(j.why||'Order dropped.'):j.why;load();};
// Total portfolio graph: GET /portfolio, paper equity for anyone logged in; the bot wallet's line for the owner in bot mode.
// A failed fetch never blanks the last good line. Range buttons refetch; the line redraws every 30 s.
const RANGES=['1h','1d','1w','1m','all'];let wgRange=RANGES.includes(view.range)?view.range:'1d',wgLast=null;
const wgBtns=RANGES.map(r=>{const b=el('button','pill',r);b.type='button';b.dataset.range=r;b.setAttribute('aria-label','Show the last '+(r==='all'?'history':r));b.onclick=()=>{wgRange=r;keepView('range',r);if(last&&last.viewer==='public')$('wgmsg').textContent='Sign in with the wallet to see this line.';loadGraph();};return b;});
$('wgranges').replaceChildren(...wgBtns);
const atX=(q,pts)=>{const a=pts[0].t,span=pts[pts.length-1].t-a;return span>0?300*(q.t-a)/span:150;}; // its place in the time shown
const NO_POINTS=$('wgempty').textContent;
function drawGraph(p){
  wgLast=p;
  const src=(last&&last.bot&&last.bot.on&&p.bot)?p.bot:p,pts=src.points||[];
  $('wgempty').hidden=pts.length>0;
  if(!pts.length&&p.range&&p.range!=='all')$('wgempty').textContent='No points in this time. If the desk ran before, tap all to see the whole line.';else if(!pts.length)$('wgempty').textContent=NO_POINTS;
  if(pts.length){
    const vals=pts.map(q=>q.total),lo=Math.min(...vals),hi=Math.max(...vals),span=(hi-lo)||1;
    $('wgline').setAttribute('points',pts.map(q=>[atX(q,pts).toFixed(1),(74-(q.total-lo)/span*68).toFixed(1)].join(',')).join(' '));
    $('wgline').setAttribute('stroke',(src.change??0)>=0?'#2DE0A5':'#FF3B6B');
  }else $('wgline').setAttribute('points','');
  $('wgchange').textContent=pct(src.changePct)+' · '+usd(src.now);
  $('wgchange').className='pill '+((src.change??0)>=0?'ok':'bad');
  $('wgstats').textContent='start '+usd(src.start)+' · high '+usd(src.high)+' · low '+usd(src.low)+' · max drawdown '+(Number.isFinite(src.maxDrawdownPct)?src.maxDrawdownPct.toFixed(1)+'%':'-');
}
let wgSeq=0; // only the newest request may draw: an older one can answer last
async function loadGraph(){
  const seq=++wgSeq;
  for(const b of wgBtns)b.setAttribute('aria-pressed',String(b.dataset.range===wgRange));
  if(last&&last.viewer==='public')return; // no login: there is no history to ask for
  try{
    const r=await fetch('/portfolio?range='+wgRange,{headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(4000)});
    if(!r.ok)throw Error();
    const p=await r.json();
    if(seq!==wgSeq||p.viewer==='public')return;
    drawGraph(p);$('wgmsg').textContent='';
  }catch{if(seq===wgSeq)$('wgmsg').textContent="Couldn't load the value history. We'll try again.";}
}
$('run').onclick=()=>load(last&&last.running?'stop':'start');
// The answer stands beside the button: on a phone the box on top is out of sight.
$('real').onclick=async()=>{await load('mode');if(last&&!stranger(last.viewer)&&last.message){$('modewhy').hidden=false;$('modewhy').textContent=last.message;}};
let wgTick=0;
// Signed in from before a reload: the page has the login but not yet the wallet, and a swap needs it. The step itself is unchanged.
const prepare=$('usdcgo').onclick;
$('usdcgo').onclick=()=>{if(signed&&!wallet){$('usdcmsg').textContent='Tap Sign in with wallet once more: since the page was opened again it needs your wallet to sign the swap. Nothing was prepared.';return;}return prepare();};
{const k=kept();if(k){key=k.t;signedIn(k.a);}} // shown at once, also while the server restarts; if the login ended, the first answer says so
load();loadGraph();setInterval(()=>{load();if(++wgTick%6===0)loadGraph();},5000);
// Computer and iPad: each card gets a lane and stands right under the card above it. The lanes are given out when the page opens, when cards come or
// go, and when the screen changes, so a card never jumps to another lane under your finger; if one grows, only the cards under it move.
let laneKey='',laneOf=[],laneN=0,touched=0,evened=0,row=2,rowAt=0; // row: a grid row is 2px, at 110% zoom a hair less (measured once per zoom)
const longer=new Map(),two=c=>+getComputedStyle(c).gridColumnEnd.replace('span ','')||1; // longer: what a card got under its text; two: how many lanes wide it is (style sheet)
function place(){
  const box=$('walletgraph').parentElement,n=+getComputedStyle(box).getPropertyValue('--lanes')||1,gap=parseFloat(getComputedStyle(box).columnGap)||0,all=[...box.children];
  const pad=(c,px)=>{if((longer.get(c)||0)!==px){longer.set(c,px);c.style.paddingBottom=px?'calc(var(--pad) + '+px+'px)':'';}};
  if(n<2){if(laneN)for(const c of all){c.style.gridColumnStart=c.style.gridRow='';pad(c,0);}laneN=0;laneKey='';return;}
  if(n!==laneN){for(const c of all)c.style.gridColumnStart=c.style.gridRow='';laneN=n;laneKey='';} // a lane that is gone would squeeze its cards, and they would be measured far too tall
  const cards=all.filter(c=>c.offsetHeight),key=[n,...cards.map(c=>c.id)].join(' '),end=Array(n).fill(0),top=(at,w)=>Math.max(...end.slice(at,at+w));
  const tall=new Map(cards.map(c=>[c,Math.ceil((c.getBoundingClientRect().height-(longer.get(c)||0)+gap)/row)]));
  if(key!==laneKey){ // the wide cards first, the rest in order into the shortest lane, and the last four from tall to short so the lanes end alike
    const rest=cards.filter(c=>two(c)<2),tail=rest.splice(-4).sort((a,b)=>tall.get(b)-tall.get(a));
    laneOf=[...cards.filter(c=>two(c)>1),...rest,...tail].map(c=>{const w=two(c);let at=0;for(let i=1;i+w<=n;i++)if(top(i,w)<top(at,w))at=i;end.fill(top(at,w)+tall.get(c),at,at+w);return [c,at];});
    laneKey=key;end.fill(0);}
  const last=[];
  for(const [c,at] of laneOf){const w=two(c),t=top(at,w);c.style.gridColumnStart=at+1;c.style.gridRow=(t+1)+' / span '+tall.get(c);end.fill(t+tall.get(c),at,at+w);for(let i=at;i<at+w;i++)last[i]=c;}
  // The last card of each lane gets room under its text, so all lanes end at one height. That is no change of the text, so it does not start this again.
  const low=Math.max(...end);for(const c of all){const at=laneOf.find(l=>l[0]===c)?.[1],ends=last.includes(c)&&last.slice(at,at+two(c)).every(l=>l===c);pad(c,ends?(low-top(at,two(c)))*row:0);}
  if(rowAt!==devicePixelRatio){const r=box.getBoundingClientRect().height/low;if(r>1.9&&r<2.1){rowAt=devicePixelRatio;if(Math.abs(r-row)>.0004){row=r;place();}}}
}
// Somebody types in a card or looks at the live chart: no card may go to another lane now.
const inUse=()=>!!$('gmbox').firstChild||!!document.activeElement&&document.activeElement.matches('.right :is(input,textarea,select)');
// Trades come in for hours and some cards grow. When a lane got a long empty end and nobody has touched the page for 30 seconds, the lanes are
// given out again, at most every five minutes.
function even(){if(!laneKey||document.hidden||inUse()||Date.now()-touched<30000||Date.now()-evened<300000||Math.max(0,...longer.values())<300)return;evened=Date.now();laneKey='';place();}
if(typeof ResizeObserver==='function'){document.body.classList.toggle('lanes',true);const eye=new ResizeObserver(place);let wide=innerWidth;addEventListener('resize',()=>{if(innerWidth!==wide){wide=innerWidth;if(!inUse())laneKey='';}place();}); // turned or made smaller: as if it was opened that way
  for(const c of $('walletgraph').parentElement.children)eye.observe(c);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!inUse()){laneKey='';place();}});
  for(const e of ['pointermove','pointerdown','wheel','keydown','scroll'])addEventListener(e,()=>{touched=Date.now();},{passive:true,capture:true});setInterval(even,5000);}
// A phone lets a page in the background sleep. The bot is on the server and goes on; the page asks for the newest numbers as soon as it is seen again.
if(document.addEventListener)document.addEventListener('visibilitychange',()=>{if(!document.hidden){load();loadGraph();}});
</script></html>`;
