# itouOJ 前端搬遷：第一階段（比賽題庫）

Workers 在邊緣渲染目錄，每次讀取原站 `GET /api/public/competition-catalog` 的即時公開資料。API 不讀登入狀態，只回傳一頁題目的題號、名稱、主題、難度；未公開的題目不會送出。選擇題目後回原站看教學。

## 本機驗證

用本機測試資料啟動原站（port 3000），再到 `previews/competition` 執行：

```sh
npm ci
npm run dev
```

`npm run build` 驗證部署包。根目錄的 `npm run test:new-problem-course` 可用拋棄式 SQLite 驗證 API 與 Worker 串接。

## 發布與回退

1. 先走 itouOJ 原有的 [GitHub 部署流程](../../docs/github-deployment.md) 發布公開 API；確認 `https://oj.itousouta.me/api/public/competition-catalog` 回傳 `200` 和 `Cache-Control: no-store`。
2. 在 `previews/competition` 執行 `npx cf auth login`，以 `npx cf auth whoami` 確認帳戶，再執行 `npm run deploy:staging`。驗證試點搜尋、分頁、正式教學連結和上下架同步。
3. 執行 `npm run deploy:production`，驗證獨立的正式 Worker 網址。確認後，在原站設 `COMPETITION_FRONTEND_URL` 為正式 Worker 的 HTTPS 網址並重啟網站；課程頁的公開入口才會切換，既有 `/courses/competition` 仍可使用。回退時移除此變數並重啟。

## 後續批次

- **公開頁面**：依序搬公開課程、題庫、公告。優先切資料依賴少的頁面；用分頁 API 保持題目與公告的上下架同步。需要搬 Next.js 路由的批次，另做 vinext 相容性檢查和 staging 驗證。
- **登入後頁面**：先建立同網域的前後端分流，驗證 OAuth callback、Cookie、登入權限、提交與個人進度。保持 `/api/*` 和判題與資料庫在原站；每批路由保留可回退的原站實作。
- **切正式網域**：先完成 Cloudflare 來源 IP 信任設定，確認限流與 Turnstile，再用同網域按路徑切流量；管理後台繼續走現有獨立網域。
