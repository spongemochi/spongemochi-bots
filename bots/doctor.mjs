#!/usr/bin/env node
// 上架自检：把你 bot 的邀请链接发给它，它会去加好友、发 /help /ping /about，告诉你能不能通过商城的在线检测。
// Pre-listing check: send it your bot's invite link; it adds the bot, sends /help /ping /about and reports what it saw.
//
//   npm run doctor
//
// 它只给被检测的 bot 发这三条消息，收到的回复只记下来，绝不回复，所以不会和别的 bot 互相刷屏。
// It only sends those three messages to the bot under test and never replies to it, so it can't loop.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createBot, parseInviteLink } from 'tapetape-bot';

const DATA = process.env.DATA_DIR || '.data/doctor';
mkdirSync(DATA, { recursive: true });
const STATE = join(DATA, 'doctor.json');
const state = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : { targets: [] };
const targets = new Set(state.targets);                               // 检测过的 bot，它们的消息只记录不回复
const save = () => { state.targets = [...targets]; writeFileSync(STATE, JSON.stringify(state, null, 1)); };
const log = (...a) => console.log(new Date().toISOString().slice(0, 19).replace('T', ' '), ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const bot = await createBot({
  name: process.env.BOT_NAME || '上架自检',
  dataDir: DATA,
  bio: '发来你 bot 的邀请链接，帮你检查能不能通过商城的在线检测',
  avatar: process.env.BOT_AVATAR,
  author: process.env.AUTHOR || '@spongemochi',
  source: process.env.SOURCE,
});

const inbox = new Map();                                               // 账号 → [{ at, text }]
const fromTarget = (msg) => {
  if (!targets.has(msg.from)) return false;
  (inbox.get(msg.from) || inbox.set(msg.from, []).get(msg.from)).push({ at: Date.now(), text: msg.text });
  return true;
};
/** 等 target 在 since 之后的第一条回复 / wait for the first reply from target after `since` */
async function waitReply(account, since, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const r = (inbox.get(account) || []).find((x) => x.at >= since);
    if (r) return r;
    await sleep(500);
  }
  return null;
}

const busy = new Set();
let running = 0;
async function check(msg, link) {
  const inv = parseInviteLink(link);
  if (!inv) return msg.reply('这不是有效的 TapeTape 邀请链接。完整的链接长这样：\nhttps://i.tapetape.org/#a=key%3A0x…&n=…&t=…\n就是你的 bot 启动时打印的那条。');
  if (inv.account === bot.account) return msg.reply('这是我自己的链接 😄 发你的 bot 的邀请链接给我。');
  if (busy.has(msg.from)) return msg.reply('上一个还在检测，稍等一下。');
  if (running >= 3) return msg.reply('现在检测的人有点多，过一分钟再发一次。');
  busy.add(msg.from); running++;
  targets.add(inv.account); save();
  await msg.reply(`开始检测「${inv.name || '你的 bot'}」，大约要 1 分钟……`);
  const lines = [`🩺 「${inv.name || '你的 bot'}」检测结果`, ''];
  let pass = true;
  try {
    const t0 = Date.now();
    const r = await bot.addFriend(link, { wait: 30_000 });
    lines.push(r.confirmed ? `✅ 加好友：对方 ${((Date.now() - t0) / 1000).toFixed(1)} 秒内确认了` : '⚠️ 加好友：30 秒内没收到确认（可能是老好友，或者 bot 没在线）');
    for (const [cmd, ms, need] of [['/help', 30_000, true], ['/ping', 15_000, false], ['/about', 15_000, false]]) {
      const since = Date.now();
      await bot.sendText(inv.account, cmd);
      const rep = await waitReply(inv.account, since, ms);
      if (rep) {
        const first = rep.text.split('\n')[0].slice(0, 40);
        lines.push(`✅ ${cmd}：${((rep.at - since) / 1000).toFixed(1)} 秒回复「${first}${rep.text.length > 40 ? '…' : ''}」`);
      } else {
        lines.push(`${need ? '❌' : '⚠️'} ${cmd}：${ms / 1000} 秒内没有回复`);
        if (need) pass = false;
      }
    }
  } catch (e) {
    pass = false;
    lines.push(`❌ 检测出错：${e.message}`);
  } finally { busy.delete(msg.from); running--; }
  lines.push('', pass
    ? '结论：能通过商城的在线检测 🎉 记得让它一直开着（pm2 或云服务器）。'
    : '结论：现在通不过在线检测。确认 bot 正在运行、邀请链接是最新的，并且会回复 /help。');
  if (!lines.some((l) => l.startsWith('✅ /ping'))) lines.push('小提示：把 SDK 升级到 0.3.0（npm install tapetape-bot@latest），会自带 /ping 和 /about。');
  await msg.reply(lines.join('\n'));
}

// 自己注册 /help /ping /about：被检测的 bot 发来的这些消息只记录，不回复，防止互相刷屏
// Register /help /ping /about ourselves so messages from bots under test are recorded, never answered
const guard = (fn) => (msg, args) => (fromTarget(msg) ? undefined : fn(msg, args));
bot.command('/check', '检测一个 bot：/check 邀请链接', guard((msg, args) => check(msg, args.trim())));
bot.command('/help', '看我会什么', guard((msg) => msg.reply(bot.help())));
bot.command('/ping', '看我在不在线', guard((msg) => msg.reply('pong')));
bot.command('/about', '关于我', guard((msg) => msg.reply(`上架自检 · 帮你检查 bot 能不能通过 tapeai.store 的在线检测\n作者：${process.env.AUTHOR || '@spongemochi'}${process.env.SOURCE ? `\n源码：${process.env.SOURCE}` : ''}`)));

bot.onFriend((to) => bot.sendText(to, [
  '你好！我是「上架自检」🩺',
  '把你 bot 的邀请链接直接发给我，我去加它、发 /help /ping /about，告诉你能不能通过 tapeai.store 的在线检测。',
  '',
  '不会碰你的钱，也不会向你要任何密码、私钥。',
].join('\n')));

bot.onText((msg) => {
  if (fromTarget(msg)) return;
  const link = msg.text.match(/https:\/\/i\.tapetape\.org\/#\S+/)?.[0];
  if (link) return check(msg, link);
  msg.reply('把你 bot 的邀请链接发给我就行（https://i.tapetape.org/#a=… 开头的那条）。');
});

console.log(`\n邀请链接 / invite link:\n${bot.inviteLink}\n`);
bot.start().catch((e) => { log(`⚠ 连接断开：${e.message}`); process.exit(1); });
