# 创红比 · 创业板指 / 中证红利

Vue 3 + Vite + ECharts，纯 JavaScript，无需后端。[在线查看](https://wh624.github.io/cybzs_hlzs/)

使用 Node.js 22.12+，Windows 可双击 `start.bat`，或在项目目录运行：

```powershell
npm ci
npm run dev
```

打开终端输出的地址（默认 http://localhost:5173/）。`src/App.vue` 是看板，`src/RatioChart.vue` 是交互图表，`src/market.js` 处理日线和分位。

## GitHub Pages 自动部署

首次在 [Settings → Pages](https://github.com/wh624/cybzs_hlzs/settings/pages) 将 **Source** 设为 **GitHub Actions**。如果 `github-pages` 环境限制了部署分支，需允许 `main`。

- 推送到 `main`：自动执行 `npm ci`、`npm test`、`npm run build`，发布 `dist/`。
- 周一至周五北京时间 16:30（实际运行可能延迟）：获取行情和估值，有变化才将 `public/history.json`、`public/valuation.json` 提交至 `main` 并发布。自动提交使用内置 `GITHUB_TOKEN`，仓库规则需允许该任务写入 `main`。本地开发前可运行 `git pull --ff-only` 同步快照。
- [Actions → Run workflow](https://github.com/wh624/cybzs_hlzs/actions/workflows/deploy.yml)：选 `main` 手动发布；勾选「发布前更新行情」可同时刷新数据。

行情获取失败时不覆盖原快照，测试或构建失败时不发布。可在 Actions 查看失败步骤并重试。

## 怎么看

创红比 = 创业板指（399006）收盘点位 ÷ 中证红利（000922）同日收盘点位。比值走高代表这段时间创业板相对跑赢，走低则相反。

历史分位 = 截至当天比值小于或等于当天比值的共同交易日数 ÷ 截至当天的共同交易日总数。采用逆向配置的观察规则：

- 分位 ≤ 25%：关注分批定投创业板。
- 25% < 分位 < 75%：中性，仅凭这个指标没有偏向某一方的信号。
- 分位 ≥ 75%：关注分批买入中证红利。

每个交易日只使用截至当日的样本，不满 250 日不判区。两条参考线分别取当日历史比值排序后第 `ceil(0.25 × 样本数)`、`ceil(0.75 × 样本数)` 个数。由于有限样本、并列和显示精度，贴线时请以未舍入分位判定的区间为准。

两只指数的日 K 可独立显隐。左轴为创红比，右轴将各指数开高低收分别除以所选区间首日收盘后乘 100，以便比较涨跌幅。切换时间范围会重设 K 线基准，但不改变历史分位。底部滑块只缩放视野，悬停或触摸查看原始点位。

创业板指估值使用蛋卷基金 [PE](https://danjuanfunds.com/djapi/index_eva/pe_history/SZ399006?day=all) 与 [PB](https://danjuanfunds.com/djapi/index_eva/pb_history/SZ399006?day=all) 的近十年共同样本，以周采样为主。空间位置 = `(当前值 - 最低值) / (最高值 - 最低值)`，时间分位 = 不高于当前值的样本占比。两者按估值日期单独展示，不用于判区；并非全历史逐日统计。

这不是估值模型或收益回测。两者均为价格指数，不含分红再投资。低分位也可能是红利上涨造成的，高分位也可能是红利下跌造成的。相对强弱可以长期延续，分位不保证反转或盈利。

## 数据与排错

- 来源：[腾讯行情](https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param=sz399006,day,2010-06-01,2011-12-31,640,qfq)。从 2010-06-01 起分段请求，实际起点由两条日线的交集决定。北京时间 15:00 前排除当日，收盘数据可能延迟，以页面标出的日期为准。
- `public/history.json` 存 `[日期, 创业板收, 红利收, [创业板开,低,高], [红利开,低,高]]`。`public/valuation.json` 存 `[日期, PE, PB]`。静态版仅重载已发布的快照。
- `npm run update -- --backfill`：从新浪财经和中证指数官网补齐历史 K 线，以同源收盘价重算创红比。使用前请保留现有日期快照。
- `npm run update`：优先使用腾讯行情。失败时从新浪财经获取创业板指、从中证指数官网获取中证红利，按共同收盘日追加，不改写已有日期。主备均失败时保留旧文件。
- `npm test`：测试分位和行情合并规则。
- `npm run build`：构建纯静态站点，发布 `dist/` 内的文件即可。`npm run preview` 可在本地预览构建结果。
