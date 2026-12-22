#!/usr/bin/env node
// 把自己的 bot 提交到商城上架（用已登录的 gh）。邀请链接从 bot 的身份文件里读，不用手抄。
// Submit one of these bots to the store with the logged-in gh. The invite link is read from the bot's own data.
//
//   node scripts/submit.mjs today 0x你的TapeTape地址            先预览 / preview
//   node scripts/submit.mjs today 0x你的TapeTape地址 --go       真的提交 / submit
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { inviteLink } from 'tapetape-bot';

const [id, owner] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const GO = process.argv.includes('--go');
const NAMES = { today: '今日 bot', unlock: '解锁日历', doctor: '上架自检' };
if (!NAMES[id]) { console.error(`用法：node scripts/submit.mjs <${Object.keys(NAMES).join('|')}> 0x你的TapeTape地址 [--go]`); process.exit(1); }
if (!/^0x[0-9a-fA-F]{40}$/.test(owner || '')) { console.error('第二个参数要填你自己的 TapeTape 地址（TapeTape → 设置，名字下面 0x 开头的那串）'); process.exit(1); }

const dir = join('.data', id);
const identity = join(dir, 'identity.json'), stateFile = join(dir, 'bot-state.json');
if (!existsSync(identity) || !existsSync(stateFile)) { console.error(`没找到 ${dir}：先在这台电脑上把 bot 跑起来（npm run ${id}），再来提交`); process.exit(1); }
const { account } = JSON.parse(readFileSync(identity, 'utf8'));
const { token } = JSON.parse(readFileSync(stateFile, 'utf8'));
if (!account || !token) { console.error('身份文件里缺 account 或 token'); process.exit(1); }
const invite = inviteLink(account, process.env.BOT_NAME || NAMES[id], token);

const body = readFileSync(join('scripts', 'listing', `${id}.md`), 'utf8').replace('{{INVITE}}', invite).replace('{{OWNER}}', owner);
const title = `[上架] ${NAMES[id]}`;
console.log(`\n标题：${title}\n邀请链接：${invite}\n领奖地址：${owner}\n`);
if (!GO) { console.log('这是预览，还没提交。确认没问题，在命令最后加 --go 再运行一次。'); process.exit(0); }
const url = execFileSync('gh', ['issue', 'create', '--repo', 'spongemochi/tapetape-bot-sdk', '--title', title, '--label', 'submit-bot', '--body-file', '-'], { input: body, encoding: 'utf8' }).trim();
console.log(`✓ 已提交：${url}`);
