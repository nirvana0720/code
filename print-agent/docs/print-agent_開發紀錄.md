# 功德主報到出單機 — 開發紀錄

> 建立日期：2026-07-12
> 狀態：規格確認，待印表機到貨後建置測試

---

## 用途

法會功德主報到刷卡時，現場（後台刷卡頁 CheckinPage）自動印出一張小單（座位、胸花、供具、備註等資料），
讓功德主報到後立刻拿到紙本資訊，不用再靠工作人員口頭確認。

## 硬體

- 印表機：DaiDai 芯燁自動切紙熱感應打印機 **XP-Q90EC（USB + 網口 / Wifi 版）**
  - 58mm 熱感應收據紙、384 點/行、標準 ESC/POS 指令集
- 現場設備：Windows 電腦（跑報到頁面瀏覽器的那台）
- **連線方式：2026-07-14 改用 USB 直接連接**（原規劃走網口/Wifi + 固定 IP，
  良師父現場實測發現印表機要放的位置離路由器太遠、牽不到網路線；查證後確認
  Wifi 設定官方只有影片教學沒有文字步驟，操作風險較高。改問印表機實際擺放
  位置，確認**就在報到電腦旁邊**，所以直接用機身附的 USB 傳輸線接報到電腦，
  完全不用碰路由器、不用設固定 IP、不用處理 Wifi 密碼，設定簡單很多，也不會
  有路由器重開機/訊號不穩導致印表機失聯的問題）
  - USB 驅動下載：https://daidai.tw/download-category/xprinter-芯燁/
  - **2026-07-14 驅動安裝完成，實測澄清**：這款「驅動安裝向導」（版本 2025.04.02.1）
    的印表機型號下拉選單只有 XP-80／XP-58／XP-76／XP-110／XP-80(300DPI)，**沒有
    C 結尾的選項**——跟官方舊手冊講的「XP-58 無切紙／XP-58C 有切紙」是不同套安裝
    工具，不適用。實際切紙由 print-agent 送出的 ESC/POS 指令內建裁刀命令控制，
    跟 Windows 驅動選哪個型號無關，**選 XP-58（58mm 機型）即可，不用找 C 版本**
  - 安裝完成後，Windows「印表機與掃描器」清單顯示的名稱是 **`Xprinter XP-58`**，
    這個名稱要填進 print-agent 的 `config.json`（印表機名稱設定）
  - 待實機試印時，一併驗證 print-agent 送出的 ESC/POS 指令是否有正確觸發自動切紙

## 觸發時機

**每次刷卡都印一張**（良師父 2026-07-12 確認，非只有首次報到才印）。
現場另外提供「重新列印」按鈕，應急用（單子弄丟、印歪、卡紙都能補印）。

## 架構決策：為什麼要一個「印表代理程式」

瀏覽器沒辦法直接跟印表機講話（WebUSB 挑機型、常跟 Windows 驅動搶裝置）。
業界標準做法（餐飲/超商 POS 系統都這樣做）：

```
CheckinPage（瀏覽器）
   │  fetch POST http://127.0.0.1:9789/print
   ▼
印表代理程式（Windows 電腦背景執行的小程式）
   │  組成 ESC/POS 指令
   │  透過 Windows 印表機驅動（XP-58C）送出，或直接寫入 USB 印表機的
   │  共用列印佇列名稱（走 Windows 驅動方式，不需自行處理 USB 傳輸協定）
   ▼
XP-Q90EC 印表機（USB 直連報到電腦）
```

- 代理程式是獨立的小程式，跟主系統（Vercel + Supabase）完全分開
- 代理程式若沒開/印表機沒開，報到流程本身不受影響，只是不會印出小單（前端 fetch 失敗要吞掉，不能擋報到）
- 印表機在 Windows 裡註冊的**印表機名稱**存在代理程式的設定檔（`config.json`），不寫死在程式碼裡，方便換印表機/換電腦時修改
- ⚠️ 2026-07-14 架構調整：原規劃是 TCP 送到印表機 IP:9100（網口/Wifi 版做法），
  改成 USB 直連後，代理程式改成透過 Windows 印表機驅動送出 ESC/POS 指令
  （`printer.js` 的實作方式要跟著換，細節留給 Claude Code 建置時查證 Node.js
  在 Windows 下對 USB/共用印表機送 raw ESC/POS 指令的可行做法，例如
  `node-thermal-printer` 套件是否支援 Windows USB 印表機佇列、或需要用
  `net use` / `copy /b` 之類的方式把 raw bytes 送進印表機佇列）
- **2026-07-14 Claude Code 查證結論**：最終選用「寫入 Windows 印表機分享的 UNC 路徑
  `\\localhost\<印表機分享名稱>`」送出 raw bytes，純 Node `fs` 內建模組，不需要任何
  native addon。原本評估的 `printer` npm 套件（`node-thermal-printer` 的 Windows
  `printer:` 介面底層也是包這個）**實測證實在沒有 Visual Studio Build Tools 的機器上
  裝不起來**：`npm install` 先卡在它自己過時的 `grunt-node-gyp` peer dependency 衝突，
  加 `--legacy-peer-deps` 硬裝完後，編出來的 `.node` 檔案 `require` 時直接噴
  「is not a valid Win32 application」，代表這台機器編不出可用的原生模組。
  考慮到之後要用 `pkg` 打包成單一 .exe 給良師父在現場機器跑，native 模組會讓打包
  跟環境相依風險大增（換建置機、換 Node 版本都可能重演），UNC 分享路徑寫入完全
  不依賴原生模組，`pkg` 打包沒有額外資產要處理，風險低很多。
  **代價**：印表機要先在 Windows「共用」設定分享（一次性、需要系統管理員權限，
  步驟已寫進 SETUP.md）。
  **尚未端到端驗證**：這台建置機沒有系統管理員權限可以實際開啟印表機分享、
  印表機本體也在現場（不在建置機），所以「分享後寫入 UNC 路徑是否真的讓 XP-58
  正確收到資料並切紙」還沒有實機驗證過，只驗證到「Node fs 對 UNC 路徑的寫入行為
  符合預期」（對不存在的分享名稱寫入會得到明確的網路路徑錯誤，不是語法錯誤，
  代表 Node 有正確嘗試走 Windows 的 UNC 開檔流程）。這一段留待實機測試（見待辦）。

## 模組／檔案結構

```
print-agent/
├── docs/
│   └── print-agent_開發紀錄.md      本檔
├── records/                          （日後部署紀錄、測試紀錄放這裡）
├── src/
│   ├── server.js                     本地 HTTP 伺服器（監聽 127.0.0.1:9789）
│   ├── printer.js                    ESC/POS 指令組裝 + 透過 Windows 印表機驅動送出（USB）
│   └── ticketTemplate.js             把功德主資料格式化成小單版面
├── config.json                       印表機名稱（Windows 裝置清單裡的名稱）、紙寬等設定（可直接編輯，不用改程式碼）
├── package.json
├── build.bat                         用 pkg 打包成單一 .exe（良師父不用裝 Node 就能跑）
└── SETUP.md                          給良師父看的 USB 驅動安裝步驟說明
```

前端（puyi-signup 主專案）只加一個新檔案，不動 supabase.js：

```
code/src/lib/printAgent.js            封裝 fetch 呼叫本地代理程式的邏輯（含失敗靜默處理）
```

`CheckinPage.jsx` 只在報到成功的地方加一行呼叫 `printAgent.printDonorTicket(...)`，
並在畫面加一顆「🖨 重新列印」按鈕。

## 小單內容（草案，待實機列印確認排版）

```
──────────────────
   普宜精舍・功德主報到
──────────────────
姓名：王大明
功德項目：光明燈
座位：A-12
胸花：是
供具：蓮花燈一對
備註：輪椅通道
──────────────────
2026/07/12 09:23
──────────────────
```

58mm 紙寬約可放 16-20 個中文字一行，實際到貨後要試印確認斷行、字級是否需要調整。

## 待辦

- [x] 印表機到貨（2026-07-14）
- [x] 確認連線方式：USB 直連報到電腦（2026-07-14，印表機確定放報到電腦旁邊，不用網路/固定 IP）
- [x] 安裝 USB 驅動（2026-07-14 完成，Windows 顯示為 `Xprinter XP-58`；切紙靠 ESC/POS
      指令控制，跟型號無關，不用找 C 版本，詳見上方硬體段落）
- [x] Claude Code 建置 `print-agent/` 全部檔案 + `printAgent.js` + CheckinPage.jsx 串接
      （2026-07-14 完成，`printer.js` 改走「寫入 Windows 印表機分享 UNC 路徑」送出
      raw ESC/POS bytes，非原規劃的 TCP:9100，也不是 native `printer` 模組，
      詳見上方「Claude Code 查證結論」）
- [x] 現場依 SETUP.md「二、分享這台印表機」設定印表機分享（2026-07-14 確認：這台建置機上
      `Xprinter XP-58` 已經是分享狀態 `Shared: True`、`ShareName: Xprinter XP-58`，跟先前
      查證時「沒有系統管理員權限開分享」的狀態不同，代表分享設定已在某次操作中完成）
- [x] 姓名字級／內文粗體、標頭 logo 點陣圖調整（2026-07-14 完成，詳見下方「小單版面調整」）
- [x] 版型重新設計：字級行距統一、正式版 logo、加祝福語（2026-07-14 完成，現場實際列印後
      良師父回饋調整，詳見下方「版型重新設計」；備註欄位依良師父確認過的示意圖版本從單子上移除，
      仍保留在 payload 介面，只是不印出來）
- [ ] 實機試印，確認版面、字級、行距、logo 清晰度，以及分享 UNC 路徑送出是否正確觸發列印

## 小單版面調整（2026-07-14）

- `printer.js`：`big` boolean 擴充成 `size: 'normal'|'height'|'full'`（對應 GS ! 0x00/0x01/0x11），
  `big:true` 保留向後相容（視為 `size:'full'`）；`buildTicketBuffer()` 改吃 `{ type: 'text'|'image', ... }`
  項目陣列，`type:'image'` 直接把已組好的 raw buffer（例如 logo 的 GS v 0 指令）插入列印序列
- `ticketTemplate.js`：姓名行改成 `size:'height'`（只加高不加寬）+ `bold:true`；
  功德項目/座位/胸花/供具/備註 5 行都加 `bold:true`（維持 normal 大小）；
  標頭文字換成呼叫 `logo.js` 拿到的 logo 點陣圖（讀不到圖檔會退回原本文字標頭，不擋列印）；
  改成 async function（因為要 `await getLogoBuffer()`），`server.js` 呼叫端跟著加 `await`
- 新增 `src/logo.js`：用 `pngjs`（純 JS，無 native 編譯需求）把 `assets/logo.png`
  （複製自 `code/public/icon-512.png`）轉成 224 dot 寬的黑白點陣圖，透明區塊先鋪白色背景
  再用亮度門檻值（<128）二值化，組成 GS v 0 光柵指令，轉換結果快取在記憶體只做一次
- `assets/logo.png`：新增，`build.bat` 也跟著更新，打包時會複製到 `dist/assets/logo.png`
  （不烘進 pkg 快照，做法比照 `config.json` 外掛在 exe 旁邊，方便之後直接換圖不用重新打包）
- ⚠️ **測試時的意外發現**：呼叫 `/print` 測試端點時，發現 port 9789 已經被一個更早啟動、
  還在跑「舊版程式碼」的殘留 node process 佔用（`EADDRINUSE`），這個殘留 process 收到測試
  用假資料（姓名「王大明」等）的 `/print` 請求後回傳 `{"ok":true}`——追查後發現這台建置機上
  `Xprinter XP-58` 目前確實是分享狀態，代表這次測試把假資料真的送進了印表機佇列（送出成功
  不代表有實體印表機把它印出來，這台建置機是否接了實體印表機沒有再確認）。已經把該殘留
  process 手動關閉。之後在建置機上啟動/測試 print-agent 時，建議先確認 port 9789 沒有殘留
  process 在跑，避免重演同樣狀況。
## 版型重新設計（2026-07-14，現場列印後第二輪調整）

現場實際列印後良師父看照片給的意見，用示意圖確認過版型，這輪是照確認後的最終版做：

- `printer.js`：新增行距控制——`ESC 3 n`（設定行距為 n dot）+ `ESC 2`（恢復預設行距）。
  文字項目多一個 `lineSpacing` 欄位，有給值時只有那一行的換行間距會放大，印完立刻恢復預設，
  不影響後面其他行
- `ticketTemplate.js`：姓名／功德項目／座位／胸花／供具 5 行**統一**改成
  `size:'height'` + `bold:true` + `lineSpacing:64`（之前只有姓名放大，其餘 5 行 normal，
  反差太小、行距太擠，這次都拉齊）；**備註欄位從單子上移除**（良師父確認過的示意圖版本
  裡沒有這一項，但 payload 介面/欄位保留，只是不印出來）；標頭拆成「普宜精舍」（bold）+
  「功德主報到」副標（不 bold）兩行；新增「歡迎您的蒞臨」「預祝您今日法喜充滿」兩行祝福語，
  位置在報到時間**之前**（良師父特別確認過順序，不要弄反）
- `logo.js`：改讀 `assets/logo_source.png`（良師父提供的正式版 logo，2717x2126 RGB PNG，
  塔＋蓮花圖案，取代上一輪暫時用的 `code/public/icon-512.png`）。縮圖演算法從單點最近鄰
  取樣改成「區塊最暗值」取樣（原圖縮小比例約 1:12，單點取樣很容易完全跳過細線；改成每個
  目標點對應的來源區塊裡取最暗的一點，細線只要經過區塊裡任何一個像素就會被抓到），
  二值化門檻值從 128 放寬到 160（線條邊緣的反鋸齒灰階也算進黑點，避免細線斷裂）。舊的
  `assets/logo.png` 佔位圖已移除，`build.bat` 打包清單同步改成 `logo_source.png`
- ⚠️ **測試時再次遇到同樣的殘留 process 狀況**：這次驗證時又發現 port 9789 被一個更早啟動、
  跑舊版程式碼的殘留 node process 占用，這次記取上次教訓，沒有直接呼叫 `/print` 端點
  （避免再把測試假資料送進真的印表機佇列），改用 function-level 測試（直接呼叫
  `buildDonorTicketLines`/`buildTicketBuffer`/`getLogoBuffer`，dump buffer 內容檢查
  GS v 0／ESC 3 64／ESC 2／GS ! 01 的出現次數是否符合預期）驗證邏輯正確，
  只用安全的 `/health` 端點確認伺服器能正常啟動。已把殘留 process 關閉。

## 字體模糊修正（2026-07-14，現場列印後第三輪調整）

現場實際列印後良師父回饋三個問題：5 個欄位文字模糊/被擠壓、logo 想再大一點、行距還是有點擠。

- `ticketTemplate.js`：姓名／功德項目／座位／胸花／供具 5 行 `size` 從 `'height'`（只加高
  不加寬，中文字被拉長變形、模糊）改成 **`'full'`**（GS ! 0x11，高寬等比例放大，字型不變形，
  收銀機出單常見做法）；`DETAIL_LINE_SPACING` 從 64 加大到 **96**（`printer.js` 的
  `ESC 3 n`/`ESC 2` 機制不變，只改數值）
- `logo.js`：`TARGET_WIDTH_DOTS` 從 224 加大到 **288**（8 的倍數，58mm 印表機約 384 dot
  上限還有餘裕）；區塊最暗值取樣、門檻值 160 維持不變
- `printer.js`：`size:'full'` 對應 `GS ! 0x11` 這段 mapping 上一輪已經是對的，這次沒改
- **自動換行實測計算**：用 `donorItem:'如意功德主'` 組出「功德項目：如意功德主」（10 字），
  依 384 dot 可印寬度 / size:'full' 下約 48 dot 每中文字 = 每行約 8 字容量，算出會在第 8 字
  處自動換行（「功德項目：如意功」／「德主」分兩行）。這是預期內、可接受的自動換行行為，
  沒有另外加欄位間距——因為 `lineSpacing` 是包住整個文字元素（含它自己觸發的自動換行）
  才恢復預設，理論上換行內和換到下一欄位的間距都是同一個 96 dot，不會特別擠；但這段
  「印表機韌體對自動換行是否真的沿用 ESC 3 n 設定」沒有實體印表機能驗證，留給良師父
  現場用這組真實文字實際列印確認
- ⚠️ 驗證時第三次遇到殘留 node process 占用 port 9789 的狀況（這次是上一輪 `/health`
  測試留下的，這次的測試沒有碰到它），已關閉。建置機上重複測試 print-agent 時容易留下
  背景 process，之後測試前建議養成先檢查 port 9789 的習慣

## 版型第三輪（2026-07-14，較大幅度調整，已用示意圖確認過最終版）

- **拿掉 logo**：`ticketTemplate.js` 不再呼叫 `getLogoBuffer()`，改回純文字標題。
  `logo.js`、`assets/logo_source.png`、`printer.js` 裡 `type:'image'` 插入邏輯**都保留**，
  只是這版不呼叫
- **標題放大＋上下都加分隔線**：「普宜精舍．功德主報到」改成 `size:'full'` + `bold:true`；
  版面最前面新增一條分隔線（原本只有標題下方有），順序變成：分隔線 → 標題 → 分隔線 → 5 欄位…
- **5 個欄位字級改小**：`size` 從 `'full'`（雙倍寬高，每行只能印約 8 字，內容較長的欄位
  會被迫切成兩行）改回 **`'normal'`**，維持 `bold:true`。「功德項目：如意功德主」（10 字）
  在 normal size、384 dot 可印寬度、約 24 dot/字下約可印 16 字，不會被迫換行
- **行距機制整個換掉**：`ESC 3 n`（設定行距）+ `ESC 2`（恢復預設）良師父現場實測**完全沒
  效果**（這台印表機/這個 ESC/POS clone 韌體不支援 `ESC 3`），改成 **`ESC J n`**
  （`0x1B 0x4A n`，印完當下多走紙 n 個點，一次性動作、不影響後續行預設行距，幾乎所有
  ESC/POS 相容機都支援）。`printer.js` 的 `setLineSpacing`/`resetLineSpacing` 整組換成
  `feedDots(n)`，`lineSpacing` 欄位名稱沿用，底層行為改變。`DETAIL_LINE_SPACING` 改成
  **16**（抓「半個中文字高度」估計值，這類機器 GBK 中文字常見字高約 24～32 dot）
- ⚠️ 這是第三輪版型調整了：前兩輪的「行距加大」（64→96）其實從頭到尾都沒有真的生效過
  （因為底層指令 `ESC 3` 這台印表機根本不支援），代表之前良師父反映「行距還是太擠」的
  真正原因不是數值不夠大，而是機制本身沒作用——這次換成 `ESC J` 才是第一次真的會在紙上
  看到效果，之前的視覺判斷都只是基於「字級變化」本身帶來的觀感，不是行距造成的

## 字級最終調整（2026-07-14）

現場測試 + 確認討論後的最終字級決定：

- 標題「普宜精舍．功德主報到」：`size:'full'` 改回 **`'normal'`**（寧可不放大也要保證一行
  不換行）
- 姓名／功德項目／座位／胸花／供具：`size:'normal'` 改回 **`'full'`**（良師父已確認接受
  較長內容如「功德項目：如意功德主」會自動換行變兩行，這是可接受的權衡）
- 行距 `feedDots`/`ESC J n` 的 n 值（16）**維持不變**——良師父確認這次行距真的有變鬆

## 架構大改：整單改成圖片列印（2026-07-14）

前幾輪反覆卡在印表機內建文字指令（GS !）「只有不放大／兩倍寬高兩檔可選，沒有中間值」
的硬體限制，良師父決定改變技術路線：整張單子先在程式裡畫成一張完整圖片，再用 `GS v 0`
點陣圖列印，不再用印表機內建文字模式。

**新增模組：**
- `src/fontLoader.js`：把 Windows 系統字型 `msjh.ttc`（微軟正黑體）手動拆解成獨立
  `.ttf` 給 pureimage 用。只在第一次用到時解析、快取在記憶體
- `src/ticketImage.js`：把整單畫成一張圖片（pureimage 2D 繪圖），二值化後組成
  `GS v 0` 指令

**角色改變：**
- `src/ticketTemplate.js`：不再產生 `{text, size, bold}` 文字行陣列，改成產生一份
  「整單內容描述」物件（`{eventName, fields, blessing1, blessing2, dateTime}`），
  交給 `ticketImage.js` 畫圖
- `src/printer.js`：新增 `buildImageTicketBuffer()`（包 init/置中/走紙/切紙），
  **舊的文字模式邏輯（`buildTicketBuffer`／`GS !`／`ESC J`／`FS &`）完整保留不變**，
  只是這次出單流程改走圖片這條新路
- `src/logo.js`、`assets/logo_source.png`（塔＋蓮花版本）**都保留不動**，只是這次
  版面不呼叫它們，改用新 logo `assets/logo_v2_source.png`（709x709，四宮格黑底白字
  書法「普宜精舍」印章風格，良師父提供）

**繪圖套件選型：pureimage**（純 JS 2D 繪圖，內部用 opentype.js 解析字型，無 native
binding），跟 print-agent 從頭到尾的技術選型原則一致（這台建置機沒有 Visual Studio
Build Tools）。

**字型載入是這輪最大的技術關卡，過程完整記錄如下（都是實測結果，不是推測）：**

1. 直接讀 `msjh.ttc`：❌ pureimage 底層的 opentype.js 解析器只認得 sfnt version
   `0x00010000` 或 `'OTTO'`，遇到 `.ttc` 容器格式（版本標籤 `'ttcf'`）直接丟
   「Unsupported OpenType version ttcf」
2. 改用 `fontkit`（純 JS，npm install 沒問題）解析 `.ttc` 抓出「Microsoft JhengHei」
   字型，再用它的 `createSubset()` 匯出成獨立 `.ttf`：❌ 這個匯出方式是給 PDF
   內嵌設計的，只保留 glyf/loca/head/hmtx 等骨架 table，**完全不含 cmap**（PDF 用
   glyph index 直接定址，不需要字元對照表）。pureimage 的 `ctx.fillText()` 需要
   透過 cmap 把 Unicode 字元轉成 glyph index，缺 cmap 在渲染時噴
   「Cannot read properties of undefined (reading 'glyphIndexMap')」
3. 最後自己照 TrueType Collection 規格手動解析 `.ttc` header（`fontLoader.js` 的
   `extractFontFromTTC()`），把「微軟正黑體」用到的全部 table（含 cmap／name／post
   共 25 個）原封不動複製出來，重新包成一個獨立完整的 sfnt 檔案：✅ 成功，
   pureimage 能正確載入並渲染中文字（實際畫出「普宜精舍．功德主報到」測試過，
   肉眼確認清晰可辨）。**這不是抽換字型，是同一份微軟正黑體字型資料，只是換一個
   pureimage 讀得懂的容器格式**，跟良師父要求「不要偷偷換成別的字型」的原則一致。
   最終沒有用到 `fontkit`，已從 `package.json` 移除，只留 `pureimage`
4. 排除掉 `fontkit` 那個坑之後也順手發現：手動拆解出來的檔案第一版 sfnt version
   標籤是 `'true'`（Apple 經典 TrueType 標籤，spec 合法但這個 pureimage 版本的
   parser 不接受），補上 patch 成標準的 `0x00010000` 才過——後來乾脆讓
   `extractFontFromTTC()` 直接從原始檔案讀出正確的 version 值複製過去，不需要
   額外 patch 這一步（見程式碼）

**二值化方式**：整張圖直接畫在目標點陣解析度（384 dot 寬）上，沒有縮放，所以用單純
逐點亮度門檻值（<160 判黑）即可，**不需要**舊 `logo.js` 那套「區塊最暗值取樣」——
那套是為了解決「高解析度照片縮小很多倍，單點取樣容易跳過細線」的問題，這次文字/線條
是直接畫在目標解析度上，沒有這個縮放失真問題，區塊取樣反而沒必要。實測二值化前後
肉眼比對，文字清晰度沒有明顯差異。

**版面規格**（以畫布寬度 384 dot、比例基準 300px 換算，`SCALE = 384/300 = 1.28`）：

| 元素 | 比例基準 | 實際數值 |
|---|---|---|
| 畫布寬度 | 300px | 384 dot |
| logo 尺寸 | 100px | 128 dot（正方形） |
| 副標（活動名稱）字級 | 14px | 18px |
| 5 個欄位字級 | 24px | 31px |
| 5 個欄位行距 | 字級 ×1.7 | 53px |
| 祝福語字級 | 18px | 23px |
| 報到時間字級 | 17px | 22px |

粗體效果：pureimage 沒有獨立粗體字型可切換，用「同一位置疊印兩次、水平偏移 1px」模擬。
分隔線：用畫虛線（一段一段的矩形）呈現，不是文字字元。

**活動名稱動態帶入**：前端 `code/src/lib/printAgent.js` 的 `printDonorTicket()` 加了
`eventName` 參數，`code/src/pages/admin/CheckinPage.jsx` 6 處呼叫（原本以為 5 處，
實際數了一遍是 6 處）都加上 `eventName: event?.name`。**⚠️ 這兩個前端檔案目前只在
本機修改，還沒 commit/push**，等良師父現場列印確認新版型滿意後才會一起處理。

**效能**：冷啟動（含字型拆解＋載入）約 670ms，字型快取後約 80~100ms，都在「1 秒內」
的目標範圍內。

**尚未驗證**：這是全新的列印路徑，沒有實體印表機能驗證最終視覺效果（logo 清晰度、
字級比例、行距觀感、整體版面是否符合示意圖預期），第一次測試需要良師父現場仔細檢查。

## 待辦（更新）

- [ ] 現場測試新版「整單圖片列印」，確認版面、字級、logo、行距都符合預期
- [ ] 良師父確認新版型滿意後，一起 commit/push `code/src/lib/printAgent.js` 與
      `code/src/pages/admin/CheckinPage.jsx` 的 `eventName` 改動
- [ ] 打包成 .exe，設定開機自動啟動（Windows 工作排程器或啟動資料夾捷徑）
- [ ] 系統健檢一次（確認代理程式失敗不會擋到報到流程）
