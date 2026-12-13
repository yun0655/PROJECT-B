# 中大校園共聲

此 Repository 收錄校園問題回報介面原型與系統規劃文件。

## 目前內容

- `index.html`：單頁 HTML/CSS/JavaScript 介面原型，可由 GitHub Pages 顯示。
- `docs/`：需求定義書、簡明系統規劃書、UI/UX 模擬圖及最終系統規格書。

目前沒有使用 Vite、npm 或其他打包工具，也尚未連接 Firebase Authentication 或 Firestore。登入與提交功能仍是介面原型，尚不會建立或保存真實案件。

## GitHub Pages 設定

1. 開啟 Repository 的 **Settings → Pages**。
2. 在 **Build and deployment** 選 **Deploy from a branch**。
3. Branch 選 **main**，資料夾選 **/(root)**，按 **Save**。
4. 等待 GitHub Pages 建置完成後，使用頁面顯示的網址開啟網站。

首頁是根目錄 `index.html`，不需要 build command 或輸出資料夾設定。此版本沒有本地圖片路徑；Google Fonts 無法載入時會使用系統字型。

## 專案文件

- `中大校園共聲_系統開發需求定義書.docx`
- `中大校園共聲_簡明系統規劃書.docx`
- `中大校園共聲_最終系統規格書.docx`
- `中大校園共聲_UIUX介面模擬圖.pdf`

正式使用前仍需依最終規格完成 Firebase Authentication、Firestore、安全規則、Email 與 SLA 後端、Gemini 整合及校方人員授權。GitHub Pages 只負責靜態前端託管。
