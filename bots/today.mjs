#!/usr/bin/env node
// 今日 bot：每天推荐一个 tapeai.store 里的 bot，也能看总榜、新上架、按关键词找。
// Bot of the day: recommends one bot from tapeai.store every day; also shows the leaderboard, new bots and search.
//
//   npm run today
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createBot } from 'tapetape-bot';
import { listBots, getBoard, card, pickToday, WHY } from '../lib/store.mjs';

const DATA = process.env.DATA_DIR || '.data/today';
const PUSH_HOUR = Number(process.env.PUSH_HOUR_UTC ?? 2);            // 每天 UTC 2 点 = 北京时间 10 点
mkdirSync(DATA, { recursive: true });
const STATE = join(DATA, 'today.json');
const state = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : { subs: [], done: [], picks: {} };
const save = () => writeFileSync(STATE, JSON.stringify(state, null, 1));
const log = (...a) => console.log(new Date().toISOString().slice(0, 19).replace('T', ' '), ...a);
const dayKey = (t = new Date()) => t.toISOString().slice(0, 10);

const bot = await createBot({
  name: process.env.BOT_NAME || '今日 bot',
  dataDir: DATA,
  bio: '每天推荐一个 tapeai.store 里的好 bot',
  avatar: process.env.BOT_AVATAR,
  author: process.env.AUTHOR || '@spongemochi',
  source: process.env.SOURCE,
});

/** 今天的推荐（同一天大家看到的是同一个）/ today's pick, the same for everyone that day */
async function todays() {
  const [bots, board] = await Promise.all([listBots(), getBoard()]);
  const key = dayKey();
  let id = state.picks[key];
  if (!id || !bots.some((b) => b.id === id)) {
    const b = pickToday(bots, board, state.done);
    if (!b) return { text: '商城里的 bot 都推荐过一遍了，明天再来看看新上架的 🙏' };
    id = b.id; state.picks[key] = id; state.done.push(id); save();
  }
  const b = bots.find((x) => x.id === id);
  return { text: card(b, board, `☀️ ${WHY[new Date().getUTCDay() % 4]}`) };
}

bot.onFriend((to) => bot.sendText(to, [
  '你好！我是「今日 bot」☀️',
  'tapeai.store 上有快 100 个社区 bot，我每天帮你挑一个。',
  '',
  '/today 今天推荐   /top 活动总榜   /new 新上架',
  '/find 关键词 找 bot   /sub 每天早上 10 点推给你',
  '',
  '提醒：任何 bot 都不会向你要助记词或私钥。',
].join('\n')));

bot.command('/today', '今天推荐的 bot', async (msg) => msg.reply((await todays()).text));

bot.command('/top', '活动总榜前 10', async (msg) => {
  const [bots, board] = await Promise.all([listBots(), getBoard()]);
  const byId = new Map(bots.map((b) => [b.id, b]));
  const rows = (board.top || []).filter((t) => byId.has(t.id)).map((t, i) => {
    const b = byId.get(t.id);
    return `${i + 1}. ${b.name}${(board.stars || []).includes(b.id) ? ' ★' : ''}  @${b.author} · ${t.gets} 次获取`;
  });
  if (!rows.length) return msg.reply('榜单还没有数据，过会儿再看看。');
  msg.reply([`🏆 ${board.period?.title || '热门榜'}`, board.period?.note || '', '', ...rows, '', '想加哪个，发 /find 名字 拿邀请链接。'].join('\n'));
});

bot.command('/new', '最新上架的 5 个', async (msg) => {
  const [bots, board] = await Promise.all([listBots(), getBoard()]);
  const fresh = bots.filter((b) => b.by === 'community').sort((a, b) => Number(b.id.slice(1)) - Number(a.id.slice(1))).slice(0, 5);
  msg.reply(['🆕 最新上架', '', ...fresh.map((b) => `「${b.name}」@${b.author}${board.status?.[b.id]?.online ? ' 🟢' : ''}\n  ${b.desc}`), '', '发 /find 名字 拿邀请链接。'].join('\n'));
});

bot.command('/find', '按关键词找：/find 记账', async (msg, args) => {
  const q = args.trim().toLowerCase();
  if (!q) return msg.reply('想找什么？比如：/find 记账、/find 价格、/find 天气');
  const [bots, board] = await Promise.all([listBots(), getBoard()]);
  const hit = bots.filter((b) => [b.name, b.desc, b.author || ''].some((x) => String(x).toLowerCase().includes(q)));
  if (!hit.length) return msg.reply(`没找到和「${args}」有关的 bot。可以去 https://tapeai.store 逛逛。`);
  hit.sort((a, b) => (board.status?.[b.id]?.online ? 1 : 0) - (board.status?.[a.id]?.online ? 1 : 0));
  if (hit.length === 1) return msg.reply(card(hit[0], board));
  msg.reply([`找到 ${hit.length} 个，先给你看最靠谱的：`, '', card(hit[0], board), '', '其他的：', ...hit.slice(1, 6).map((b) => `· ${b.name}（/find ${b.name}）`)].join('\n'));
});

bot.command('/sub', '每天早上 10 点推给你', (msg) => {
  if (!state.subs.includes(msg.from)) { state.subs.push(msg.from); save(); }
  msg.reply('好，每天北京时间早上 10 点把今日 bot 推给你。不想要了发 /unsub。');
});
bot.command('/unsub', '取消每日推送', (msg) => {
  state.subs = state.subs.filter((x) => x !== msg.from); save();
  msg.reply('已取消，想看的时候发 /today 就行。');
});

bot.onText((msg) => msg.reply('发 /today 看今天推荐的 bot，/help 看我会什么。'));

// 每天定时推送 / daily push
async function tick() {
  const now = new Date();
  const key = dayKey(now);
  if (now.getUTCHours() < PUSH_HOUR || state.pushed === key || !state.subs.length) return;
  state.pushed = key; save();
  const { text } = await todays();
  let ok = 0;
  for (const to of state.subs) {
    try { await bot.sendText(to, text); ok++; } catch (e) { log(`⚠ 推送失败 ${to}: ${e.message}`); }
    await new Promise((r) => setTimeout(r, 300));
  }
  log(`☀️ 今日推送 ${ok}/${state.subs.length}`);
}

console.log(`\n邀请链接 / invite link:\n${bot.inviteLink}\n`);
bot.start().catch((e) => { log(`⚠ 连接断开：${e.message}`); process.exit(1); });
setInterval(() => tick().catch((e) => log(`⚠ ${e.message}`)), 5 * 60_000);
setTimeout(() => tick().catch(() => {}), 15_000);
