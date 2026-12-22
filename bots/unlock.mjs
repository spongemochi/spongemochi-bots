#!/usr/bin/env node
// 解锁日历：看你在 TapeUP 上的 TAI / UP 持仓，还有多少在蓄水池里没释放，每天释放了多少。只读，碰不到你的钱。
// Unlock calendar: your TAI / UP on TapeUP, what is still in the reservoir, and how much was released each day. Read-only.
//
//   npm run unlock
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createBot } from 'tapetape-bot';
import { account, priceBem, fmt, CURVES, BEM_DECIMALS } from '../lib/tapeup.mjs';

const DATA = process.env.DATA_DIR || '.data/unlock';
const PUSH_HOUR = Number(process.env.PUSH_HOUR_UTC ?? 2);            // UTC 2 点 = 北京时间 10 点
mkdirSync(DATA, { recursive: true });
const STATE = join(DATA, 'unlock.json');
const state = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : { subs: {}, pushed: null };
const save = () => writeFileSync(STATE, JSON.stringify(state, null, 1));
const log = (...a) => console.log(new Date().toISOString().slice(0, 19).replace('T', ' '), ...a);

// account() 每个数字的单位：asset 是代币，其余是 BEM（上线前用 scripts/probe-unlock.mjs 核对过）
// Units of each account() field: asset is the token, the rest are BEM (checked with scripts/probe-unlock.mjs)
const UNIT = { asset: 'token', pending: 'BEM', released: 'BEM', locked: 'BEM' };
// 保护：按 BEM 算超过 1000 万个就不合理，说明这一项其实是代币（18 位），改按代币显示
// Safety net: over 10M BEM is implausible, so that field must really be the token (18 decimals)
const BEM_MAX = 10n ** 15n;
const show = (k, v, s) => (UNIT[k] === 'BEM' && BigInt(v) < BEM_MAX ? `${fmt(v, BEM_DECIMALS, 2)} BEM` : `${fmt(v, CURVES[s].decimals, 2)} ${s}`);

async function snapshot(addr) {
  const out = {};
  for (const s of Object.keys(CURVES)) out[s] = { ...(await account(s, addr)), price: await priceBem(s) };
  return out;
}

function report(addr, snap, prev) {
  const lines = [`📅 解锁日历 · ${addr.slice(0, 6)}…${addr.slice(-4)}`];
  let any = false;
  for (const [s, a] of Object.entries(snap)) {
    if (!a.asset && !a.pending && !a.released) continue;
    any = true;
    const c = CURVES[s];
    lines.push('', `【${s}】买入时立刻成交 ${c.instantBps / 100}%，其余 ${c.unlockDays} 天内逐步释放`);
    lines.push(`  已到账：${show('asset', a.asset, s)}`);
    if (a.pending) lines.push(`  蓄水池里还没释放：${show('pending', a.pending, s)}`);
    if (a.released) lines.push(`  已释放：${show('released', a.released, s)}`);
    const p = prev?.[s];
    if (p && BigInt(p.pending) > a.pending) lines.push(`  比上次少了 ${show('pending', BigInt(p.pending) - a.pending, s)}，也就是这段时间释放了这么多`);
    if (a.pending && a.locked) lines.push(`  按规则约每天释放 ${show('pending', a.locked / BigInt(c.unlockDays), s)}`);
  }
  if (!any) lines.push('', '这个地址在 TapeUP 上没有 TAI / UP 的持仓，也没有待释放的。');
  lines.push('', '数据直接从链上读，仅供参考，以 tapeup.io 为准。');
  return lines.join('\n');
}
const toJSON = (snap) => JSON.parse(JSON.stringify(snap, (_, v) => (typeof v === 'bigint' ? v.toString() : v)));

const bot = await createBot({
  name: process.env.BOT_NAME || '解锁日历',
  dataDir: DATA,
  bio: 'TapeUP 上 TAI / UP 的持仓和释放进度，每天告诉你',
  avatar: process.env.BOT_AVATAR,
  author: process.env.AUTHOR || '@spongemochi',
  source: process.env.SOURCE,
});

bot.onFriend((to) => bot.sendText(to, [
  '你好！我是「解锁日历」📅',
  '在 TapeUP 买 TAI / UP，只有一部分立刻到账，剩下的会在几天内慢慢释放。我帮你盯着进度。',
  '',
  '/me 看你自己的   /check 0x地址 看别的地址   /sub 每天早上 10 点告诉你',
  '',
  '只读链上数据，碰不到你的钱。任何 bot 都不会向你要助记词或私钥。',
].join('\n')));

bot.command('/me', '看你 TapeTape 钱包的持仓和释放进度', async (msg) => {
  try { msg.reply(report(msg.wallet, await snapshot(msg.wallet), state.subs[msg.from]?.last)); }
  catch (e) { msg.reply('链上数据暂时读不到，过一会儿再试。'); log(`⚠ ${e.message}`); }
});
bot.command('/check', '看任意地址：/check 0x…', async (msg, args) => {
  const addr = args.match(/0x[0-9a-fA-F]{40}/)?.[0];
  if (!addr) return msg.reply('发一个 0x 开头的地址，比如：/check 0x1234…');
  try { msg.reply(report(addr, await snapshot(addr))); }
  catch (e) { msg.reply('链上数据暂时读不到，过一会儿再试。'); log(`⚠ ${e.message}`); }
});
bot.command('/sub', '每天早上 10 点告诉你释放了多少', async (msg) => {
  state.subs[msg.from] = { wallet: msg.wallet, last: toJSON(await snapshot(msg.wallet).catch(() => ({}))) }; save();
  msg.reply('好，每天北京时间早上 10 点告诉你昨天释放了多少。不想要了发 /unsub。');
});
bot.command('/unsub', '取消每日提醒', (msg) => { delete state.subs[msg.from]; save(); msg.reply('已取消，想看的时候发 /me。'); });
bot.onText((msg) => {
  const addr = msg.text.match(/0x[0-9a-fA-F]{40}/)?.[0];
  if (addr) return snapshot(addr).then((s) => msg.reply(report(addr, s))).catch(() => msg.reply('链上数据暂时读不到，过一会儿再试。'));
  msg.reply('发 /me 看你的释放进度，或者直接发一个 0x 地址。/help 看全部指令。');
});

async function tick() {
  const key = new Date().toISOString().slice(0, 10);
  if (new Date().getUTCHours() < PUSH_HOUR || state.pushed === key) return;
  state.pushed = key; save();
  let n = 0;
  for (const [to, sub] of Object.entries(state.subs)) {
    try {
      const snap = await snapshot(sub.wallet);
      const has = Object.values(snap).some((a) => a.asset || a.pending);
      if (has) { await bot.sendText(to, report(sub.wallet, snap, sub.last)); n++; }
      sub.last = toJSON(snap); save();
    } catch (e) { log(`⚠ 推送失败 ${to}: ${e.message}`); }
    await new Promise((r) => setTimeout(r, 500));
  }
  log(`📅 今日推送 ${n}/${Object.keys(state.subs).length}`);
}

console.log(`\n邀请链接 / invite link:\n${bot.inviteLink}\n`);
bot.start().catch((e) => { log(`⚠ 连接断开：${e.message}`); process.exit(1); });
setInterval(() => tick().catch((e) => log(`⚠ ${e.message}`)), 5 * 60_000);
