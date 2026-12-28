# 管理後台拆分

`itouOJ` 維護主站、資料庫、登入、判題及管理 API。`itouOJ-admin` 獨立維護管理介面與後台服務。兩者透過同網域的反向代理共用現有登入。

目前可切換伺服器服務、遠端主機、評測監控、GitHub 部署、題庫、標籤及公告。先部署本 repo 的管理讀取 API，再依 `itouOJ-admin/deploy/nginx-admin.conf` 啟用分流。所有 `/api/*` 仍由本 repo 處理；出題申請、識讀群集等未遷移頁和原管理頁仍可由本 repo 提供。

伺服器紀錄依賴新版 `online-judge-control`。請先透過主站發版更新管理 API 及主機上的 `oj-service-control-server.mjs`，再部署後台。後台只顯示指定服務的時間、優先級及固定事件摘要，原始 systemd journal 留在主機，與部署工作紀錄分開。

正式主站應只監聽 `127.0.0.1:3000`。Nginx 是公開入口，應以 `$remote_addr` 覆寫 `X-Forwarded-For`，供主站限流使用。

## 獨立網域

在主站、新後台服務設定 `OJ_ADMIN_HOST=admin.itousouta.me`。正式切換前，主站先保留舊入口；確認新後台可登入後，再在主站設定 `OJ_ADMIN_REQUIRE_HOST=1`，讓主站 Cookie 不再授予管理權限（唯一例外：管理員在主站仍可唯讀查看所有人的提交與程式碼，見 `src/lib/submissionAccess.ts`）。主站需另外設定 `OJ_ADMIN_SESSION_SECRET`（獨立隨機金鑰，至少 32 字元）與 `OJ_ADMIN_ACCESS_HASH`（後台專用通行碼的 bcrypt 雜湊）。使用管理員帳密與後台專用通行碼登入。此通行碼與主站密碼應分開保存。

既有 Turnstile 小工具需允許 `admin.itousouta.me`，後端會比對 `admin_login` action 與該 hostname。後台可設定 `OJ_ADMIN_TURNSTILE_SITE_KEY`；主站的 `TURNSTILE_SECRET` 必須對應。先取得新網域的 TLS 憑證、驗證管理員登入成功，再啟用 `itouOJ-admin/deploy/nginx-admin-isolated.conf` 與主站轉址片段，避免鎖住現有後台。`oj-admin-routes.conf` 和 `oj-admin-proxy.conf` 延用已配置的後台 upstream，另外安裝 `oj-admin-backend.conf`。

比賽主辦人入口已移到 `/contests/:id/manage/edit` 和 `/contests/:id/manage/status`，寫入 API 移到 `/api/contests/:id/manage` 和 `/api/contests/:id/manage/reveal`。舊頁導向新路徑，舊 API 暫時沿用同一套 handler 以支援已載入的舊版頁面。未來若把整個 `/admin` 切去新服務，Nginx 須優先將舊比賽編輯與狀態網址導到主站的新路徑。

### Google 登入

1. 在 Google Cloud Console 開啟主站所用的 Web OAuth 用戶端，保留既有的主站回呼網址，並新增 `https://admin.itousouta.me/api/admin/session/google/callback` 為授權重新導向 URI。
2. 更新主站的管理 API、獨立後台服務，以及 `itouOJ-admin/deploy/nginx-admin-isolated.conf` 裡的 Google 登入路由。主站沿用 `GOOGLE_CLIENT_ID` 和 `GOOGLE_CLIENT_SECRET`，在主站與獨立後台服務都設定 `OJ_ADMIN_GOOGLE_ENABLED=1`，再重啟服務。
3. 管理員須先在主站帳號設定連結 Google。在後台登入頁完成 Turnstile 後，點「使用 Google 登入」，不必輸入後台通行碼。Google 身分必須對應已連結的管理員帳號，不會以電子郵件自動配對、建立帳號或授予權限。

以已連結的管理員測試 Google 登入及登出，再以一般使用者測試登入會被拒絕。需要停用時，移除兩個服務的 `OJ_ADMIN_GOOGLE_ENABLED` 後重啟，仍可使用帳密登入。

## 本機端到端驗證

在兩個 repo 各執行 `npm run build`，然後在本 repo 執行 `node scripts/smoke-admin-split.mjs ../itouOJ-admin`。測試會用全新的暫存 SQLite、兩個 Next.js 程序（port 13200、13201）和本機反向代理，驗證伺服器管理權限、評測狀態讀取、題目與公告讀寫、資源路由以及比賽主辦人入口。正式主機上的服務啟停及部署操作需在部署環境另外驗證。
