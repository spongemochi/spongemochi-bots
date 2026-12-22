import assert from 'node:assert/strict';
import { pickToday, card } from '../lib/store.mjs';
let n = 0; const ok = (s) => console.log(`✓ ${++n}. ${s}`);
const bots = [
  { id: 'deposit', by: 'official', name: '钱来了', desc: 'x', invite: 'i' },
  { id: 'c3', by: 'community', name: '币价换算', author: 'lz-z', desc: '换算', says: ['1 BTC 换 U'], invite: 'https://i.tapetape.org/#a=1' },
  { id: 'c48', by: 'community', name: '先别签', author: 'george', desc: '解码', source: 'https://github.com/a/b', invite: 'https://i.tapetape.org/#a=2' },
  { id: 'c99', by: 'community', name: '回本计算', author: 'lz-z', desc: '回本', invite: 'https://i.tapetape.org/#a=3' },
  { id: 'c50', by: 'community', name: '离线的', author: 'x', desc: '?', invite: 'https://i.tapetape.org/#a=4' },
];
const board = { status: { c3: { online: true }, c48: { online: true }, c99: { online: true }, c50: { online: false } }, hits: { c3: 23, c48: 10 }, stars: ['c3'] };
const sun = new Date(Date.UTC(2026, 11, 20)), mon = new Date(Date.UTC(2026, 11, 21)), tue = new Date(Date.UTC(2026, 11, 22));
assert.equal(pickToday(bots, board, [], sun).id, 'c3'); ok('Sunday: most popular');
assert.equal(pickToday(bots, board, [], mon).id, 'c99'); ok('Monday: newest');
assert.equal(pickToday(bots, board, [], tue).id, 'c48'); ok('Tuesday: open source');
assert.equal(pickToday(bots, board, ['c3', 'c48', 'c99'], sun).id, 'c50'); ok('falls back to offline bots when online ones are used up');
assert.equal(pickToday(bots, board, ['c3', 'c48', 'c99', 'c50'], sun), null); ok('nothing left → null');
const c = card(bots[1], board, '标题');
assert.match(c, /币价换算/); assert.match(c, /★ 热门/); assert.match(c, /🟢 在线/); assert.match(c, /23 次获取/); assert.match(c, /加好友：https/); ok('card shows tags and invite');
console.log(`\n全部通过 / all ${n} checks passed`);
