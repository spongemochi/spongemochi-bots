# spongemochi-bots

[@spongemochi](https://x.com/spongemochi) 做的 TapeTape bot，用 [tapetape-bot SDK](https://github.com/spongemochi/tapetape-bot-sdk) 写成，上架在 [tapeai.store](https://tapeai.store)。

| bot | 做什么 | 运行 |
|---|---|---|
| 今日 bot | 每天推荐一个商城里的 bot；`/top` 活动总榜、`/new` 新上架、`/find` 找 bot、`/sub` 每天推送 | `npm run today` |
| 解锁日历 | 即将上线 | |
| 零号 | 即将上线 | |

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
