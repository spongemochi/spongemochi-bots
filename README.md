# spongemochi-bots

[@spongemochi](https://x.com/spongemochi) 做的 TapeTape bot，用 [tapetape-bot SDK](https://github.com/spongemochi/tapetape-bot-sdk) 写成，上架在 [tapeai.store](https://tapeai.store)。

| bot | 做什么 | 运行 |
|---|---|---|
| 今日 bot | 每天推荐一个商城里的 bot；`/top` 活动总榜、`/new` 新上架、`/find` 找 bot、`/sub` 每天推送 | `npm run today` |
| 解锁日历 | 看 TapeUP 上 TAI / UP 的持仓、蓄水池里还没释放的、每天释放了多少；`/me`、`/check 0x…`、`/sub` 每天提醒 | `npm run unlock` |
| 上架自检 | 发来 bot 的邀请链接，它去加好友、发 `/help` `/ping` `/about`，告诉你能不能通过商城的在线检测 | `npm run doctor` |

## 跑起来

```bash
npm install
cp .env.example .env
npm run today        # 打印邀请链接
```

一直在线：`pm2 start npm --name today -- run today && pm2 save`

`.data/` 里是每个 bot 的身份（私钥），不要提交、不要发给别人。

## 开发

```bash
npm test
```

MIT
