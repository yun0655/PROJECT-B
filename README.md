# 中大校園共聲

以原生 HTML、CSS、JavaScript 製作，使用 Firebase Authentication 與 Cloud Firestore，部署於 GitHub Pages。

## 目前可用功能

- Google 登入與登出。
- 登入後提交案件，並在「我的回報」查看自己的案件。
- 公開案件顯示於免登入看板；新案件預設為私密。
- 公開案件文件不保存 Google 帳號、姓名或 email；私密案件另存於本人專屬路徑。
- 附件、處室工作台、校方進度更新、Email 通知與工作日 SLA 尚未接上。

## Firebase

專案 ID：ncu-campus-voice-2026  
Firestore：Standard，asia-east1。  
安全規則位於 firestore.rules。部署規則指令：firebase deploy --only firestore:rules --project ncu-campus-voice-2026。

Firebase Web Config 是瀏覽器公開設定；不要把 Firebase Admin 私鑰、服務帳號金鑰或寄信秘密放進網站。

## 部署網站

GitHub Pages 設為 main / (root)。首頁是根目錄 index.html；Firebase SDK 透過官方 CDN 載入，不需 build。
