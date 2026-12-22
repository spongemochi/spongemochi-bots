#!/usr/bin/env node
// 上线解锁日历前先核对：把 account() 的原始数字按两种小数位都打出来，看哪个对得上 tapeup.io 页面。
// Before launching 解锁日历, print account()'s raw numbers with both decimal guesses so they can be matched against tapeup.io.
//   node scripts/probe-unlock.mjs 0x你的地址
import { account, priceBem, fmt, CURVES, BEM_DECIMALS } from '../lib/tapeup.mjs';
const user = process.argv[2];
if (!/^0x[0-9a-fA-F]{40}$/.test(user || '')) { console.error('用法：node scripts/probe-unlock.mjs 0x地址'); process.exit(1); }
for (const s of Object.keys(CURVES)) {
  const a = await account(s, user);
  console.log(`\n== ${s}（价格 1 ${s} = ${fmt(await priceBem(s), BEM_DECIMALS, 6)} BEM）`);
  for (const [k, v] of Object.entries(a)) console.log(`  ${k.padEnd(9)} raw=${v}  按18位=${fmt(v, 18)}  按8位(BEM)=${fmt(v, 8)}`);
}
console.log('\n把这段输出贴给 Claude，对一下 tapeup.io 上你的持仓页面。');
