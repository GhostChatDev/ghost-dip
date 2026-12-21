// Scan pace. Paper scans every SCAN_MS (default 5 s, was 15 s).
// Live mode keeps the old 15 s: it is never made faster here, whatever SCAN_MS says.
export const LIVE_SCAN_MS=15000;
export const paperScanMs=v=>{const n=Number(v);return Number.isFinite(n)&&n>=1000?Math.round(n):5000;};
export const nextScanMs=(live,paperMs)=>live?LIVE_SCAN_MS:paperMs;
