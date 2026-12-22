// 读 tapeai.store 的 bot 列表和榜单 / read bots and the board from tapeai.store
import vm from 'node:vm';

export const STORE = process.env.STORE_URL || 'https://tapeai.store';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(path, as = 'text') {
  let last;
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(`${STORE}${path}${path.includes('?') ? '&' : '?'}t=${Date.now()}`, { signal: AbortSignal.timeout(30_000) });
      if (res.ok) return as === 'json' ? res.json() : res.text();
      last = new Error(`${path} HTTP ${res.status}`);
    } catch (e) { last = e; }
    await sleep(3000);
  }
  throw last;
}

/** 商城里所有 bot（官方 + 社区）/ every bot in the store */
export async function listBots() {
  const ctx = { window: { BOTS: [] } };
  for (const f of ['/bots.js', '/community.js']) vm.runInNewContext(await get(f), ctx, { timeout: 1000 });
  return ctx.window.BOTS;
}

/** 在线状态、榜单、星标 / status, top list and stars */
export async function getBoard() {
  try { return await get('/api/board', 'json'); } catch { return { status: {}, hits: {}, top: [], stars: [] }; }
}

/** 一个 bot 的介绍卡片（纯文字）/ a plain-text card for one bot */
export function card(b, { status = {}, stars = [], hits = {} } = {}, title = '') {
  const st = status[b.id];
  const tags = [
    b.by === 'official' ? '官方' : `@${b.author}`,
    stars.includes(b.id) ? '★ 热门' : null,
    b.source ? '开源' : null,
    st ? (st.online ? '🟢 在线' : '⚪ 未在线') : null,
    hits[b.id] ? `${hits[b.id]} 次获取` : null,
  ].filter(Boolean).join(' · ');
  return [
    title || null,
    `「${b.name}」`,
    tags,
    '',
    b.desc,
    b.says?.[0] ? `\n这样跟它说：${b.says[0]}` : null,
    '',
    `加好友：${b.invite}`,
  ].filter((x) => x !== null).join('\n');
}

/**
 * 今天推荐哪个：优先在线、还没推荐过的；按星期几轮换来源（热门 / 新上架 / 开源 / 随便）。
 * Pick today's bot: online and not picked before, rotating the source by weekday.
 */
export function pickToday(bots, board, done = [], day = new Date()) {
  const status = board.status || {};
  const pool = bots.filter((b) => b.by === 'community' && b.invite && !done.includes(b.id));
  const online = pool.filter((b) => status[b.id]?.online);
  const base = online.length ? online : pool;
  if (!base.length) return null;
  const num = (b) => Number(String(b.id).replace(/\D/g, '')) || 0;
  const hits = board.hits || board.hits7 || {};
  const kind = day.getUTCDay() % 4;
  let list;
  if (kind === 0) list = [...base].sort((a, b) => (hits[b.id] || 0) - (hits[a.id] || 0));           // 热门
  else if (kind === 1) list = [...base].sort((a, b) => num(b) - num(a));                              // 新上架
  else if (kind === 2) list = base.filter((b) => b.source).length ? base.filter((b) => b.source) : base; // 开源
  else list = base;
  const seed = Math.floor(day.getTime() / 86_400_000);
  return kind <= 1 ? list[0] : list[seed % list.length];
}

export const WHY = ['今天推荐：活动总榜上很受欢迎的一个', '今天推荐：刚上架的新 bot', '今天推荐：一个开源的 bot，代码可以直接看', '今天推荐：随手翻到的宝藏'];
