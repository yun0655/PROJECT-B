# 中大校園共聲

原生 HTML、CSS、JavaScript 網站，使用 Firebase Authentication、Cloud Firestore、Firebase AI Logic，前端部署於 GitHub Pages。此方案維持 Firebase Spark 免費方案，不使用 Cloud Functions。

## 功能

- Google 登入、案件提交、公開看板與「我的回報」。
- 校方工作台依管理者核准的處室權限顯示案件，承辦人可更新狀態、處理說明與預計時間。
- 公開案件與處室進度可供全校瀏覽；私人案件只供回報者與所屬處室讀取。回報者 UID 與 Email 不放在公開案件文件。
- Gemini 智慧助理透過 Firebase AI Logic 提供標題、描述、分類與處室建議；使用者確認後才套用。
- 案件進度更新會在「我的回報」顯示站內通知。
- 自動 Email、背景逾期催辦、工作日 SLA、複查流程、附件及校務系統介接尚未實作。這些功能需要伺服器端服務，不能只靠 Spark 靜態前端安全完成。

## Firebase 設定

專案 ID：`ncu-campus-voice-2026`。Firestore Standard 位於 `asia-east1`。Firebase Web Config 可放在前端；不要把 Gemini API Key、Firebase Admin 金鑰或服務帳號金鑰放入網站。

### 啟用 Firebase AI Logic（Gemini Developer API）

官方目前支援 Spark 免費方案的 Gemini Developer API 免費用量；模型與請求有額度限制。Gemini 3.5 Flash-Lite 是本專案使用的低成本模型。Firebase AI Logic 會管理服務端授權，不需要把 Gemini API Key 放進網站。[Firebase AI Logic 計費](https://firebase.google.com/docs/ai-logic/pricing)、[支援模型](https://firebase.google.com/docs/ai-logic/models?api=dev)。

依 Firebase Console 的 AI Services → AI Logic → Get started 流程，選 **Gemini Developer API**。也可在已登入 Firebase CLI 的專案目錄執行：

```powershell
npx firebase-tools@latest init ailogic --project ncu-campus-voice-2026
```

AI Logic 會要求 App Check。到 Firebase Console → Security → App Check，為 Web App 註冊 reCAPTCHA v3，將公開的 site key 填入 `firebase-config.js` 的 `appCheckSiteKey`。Firebase AI Logic 在 Spark 可用；App Check 和 Gemini API 仍受各自的用量與額度限制。

### 初始管理者與處室帳號

首次設定時，先使用預定的管理者 Google 帳號登入網站，然後在 `staff.html` 依頁面提示操作：

1. Firebase Console → Authentication → Users，複製該帳號的 User UID。
2. Firestore Database 建立 `staffAccess` 集合，以 UID 作為文件 ID。
3. 加入欄位 `role`（字串）= `admin`，以及 `departments`（陣列）列出可管理處室。
4. 重新整理工作台後，管理者可核發或撤銷其他已登入帳號的處室權限。

網站不會讓使用者自行註冊成為校方人員。Firestore 規則位於 `firestore.rules`；更新後部署：

```powershell
npx firebase-tools@latest deploy --only firestore:rules --project ncu-campus-voice-2026
```

GitHub Pages 仍設為 `main / (root)`，Firebase Authentication 授權網域需包含 `yun0655.github.io`。前端由官方 Firebase CDN 載入，不需建置工具。
