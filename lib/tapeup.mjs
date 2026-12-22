// 读 TapeUP 曲线合约（只读，不签任何东西）/ read TapeUP curve contracts, read-only
export const RPCS = (process.env.BSC_RPC || 'https://bsc-rpc.publicnode.com,https://bsc-dataseed.bnbchain.org,https://bsc-dataseed1.defibit.io').split(',').map((s) => s.trim()).filter(Boolean);

// instantBps：买入时立刻成交的比例；其余进买盘蓄水池，在 unlockDays 天内逐步释放
export const CURVES = {
  TAI: { curve: '0x0b68bf3a5af7538f0013f79a3fe0427d3e231b08', decimals: 18, instantBps: 5000, unlockDays: 14 },
  UP: { curve: '0xdf40529fa3e797c992272e27b811e59e5f1827ae', decimals: 18, instantBps: 3000, unlockDays: 25 },
};
export const BEM_DECIMALS = 8;
const SEL = { account: '0x73b9aa91', price: '0xa035b1fe' };   // account(user) → asset, pending, released, locked, boost

let cur = 0;
export async function ethCall(to, data) {
  let last;
  for (let i = 0; i < RPCS.length; i++) {
    const url = RPCS[(cur + i) % RPCS.length];
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to, data }, 'latest'] }), signal: AbortSignal.timeout(15_000) });
      const j = await res.json();
      if (j.error) throw new Error(j.error.message);
      cur = (cur + i) % RPCS.length;
      return j.result;
    } catch (e) { last = e; }
  }
  throw last;
}

export const words = (hex) => { const h = String(hex || '0x').slice(2); const out = []; for (let i = 0; i + 64 <= h.length; i += 64) out.push(BigInt('0x' + h.slice(i, i + 64))); return out; };
const addrWord = (a) => a.toLowerCase().replace(/^0x/, '').padStart(64, '0');

/** 原始数字 / raw numbers from account(user) */
export async function account(symbol, user) {
  const [asset = 0n, pending = 0n, released = 0n, locked = 0n, boost = 0n] = words(await ethCall(CURVES[symbol].curve, SEL.account + addrWord(user)));
  return { asset, pending, released, locked, boost };
}
export async function priceBem(symbol) { const [p = 0n] = words(await ethCall(CURVES[symbol].curve, SEL.price)); return p; }   // 1 个代币值多少 BEM（8 位）

export function fmt(raw, decimals, digits = 4) {
  const v = BigInt(raw), base = 10n ** BigInt(decimals);
  const whole = (v / base).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const frac = (v % base).toString().padStart(decimals, '0').slice(0, digits).replace(/0+$/, '');
  return frac ? `${whole}.${frac}` : whole;
}
