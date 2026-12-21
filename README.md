# IR Desk｜上市櫃法說會佈告欄

網頁版：https://roy5168.github.io/ir-desk/

台股上市、上櫃、興櫃公司的法人說明會行程，可依日期、產業、市場、形式與主辦券商篩選，並可匯出行事曆（.ics）與 CSV。

## 資料來源

| 項目 | 來源 | 更新 |
|---|---|---|
| 法說會行程 | 公開資訊觀測站「法人說明會一覽表」為主；觀測站尚未申報的場次與未註明的主辦單位，以 Yahoo 股市法說會行事曆補充並標示 | 每天 18:00 左右 |
| 產業別、市場別 | 臺灣證券交易所 ISIN 資料 | 每天 |
| 公司重大訊息 | 公開資訊觀測站重大訊息（近 60 天，只收行程中出現的公司） | 每天 |
| 簡報 AI 重點 | 觀測站上傳的中文 PDF 簡報，由 Claude Sonnet 5.5 產生摘要草稿；只限關注清單裡的公司（需設定 secret `ANTHROPIC_API_KEY` 與 Actions 變數 `AI_WATCH`，網站「資料更新」頁可依收藏產生設定指令） | 每天，只處理新簡報，每次最多 12 份 |

AI 重點只是草稿，可能有遺漏或誤讀，數字請以原始簡報為準。

## 個人筆記與名片

參加狀態、法說會筆記、待辦追蹤、自己補充的新聞、聯絡人與名片照片**只存在使用者自己的瀏覽器（IndexedDB）**，不會上傳到 GitHub 或任何伺服器；名片文字辨識（Tesseract.js）也在瀏覽器內執行。換瀏覽器或清除網站資料前，請用「備份與還原」匯出備份檔（可設密碼加密）。

注意：瀏覽器的本機資料庫以網域區分，`roy5168.github.io` 底下的其他 GitHub Pages 專案與本站屬同一網域。這些專案都是同一位維護者自己的程式、不執行第三方內容；日後若加入會執行他人程式碼的頁面，應改用獨立網域部署本站。

## 程式結構

- `update.py`：抓取資料，寫入 `data/`
- `build_site.py`：把 `src/`（頁面、樣式、程式）與 `data/` 組成網站 `_site/`
- `.github/workflows/update.yml`：每天執行 `update.py`、寫回資料並部署 GitHub Pages

本機測試：

```bash
python3 update.py --no-ai
python3 build_site.py
python3 -m http.server 8796 --bind 127.0.0.1 --directory _site
```

## 版本

目前版本見 `build_site.py` 的 `VERSION`（網頁頁尾也會顯示），各版內容見 [CHANGELOG.md](CHANGELOG.md)。
