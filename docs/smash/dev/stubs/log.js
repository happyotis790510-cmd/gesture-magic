// 測試用：記錄 stub 被呼叫的函式與參數
export const CALLS = (window.__calls = window.__calls || []);
const fmt = a => a && a.isVector3 ? `(${a.x.toFixed(1)},${a.y.toFixed(1)},${a.z.toFixed(1)})`
  : typeof a === 'number' ? +a.toFixed(2) : typeof a === 'object' && a ? JSON.stringify(a) : String(a);
export function log(name, args) { CALLS.push({ name, args: [...args].map(fmt).join(' ') }); }
