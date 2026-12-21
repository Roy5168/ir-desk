#!/usr/bin/env python3
"""把 src/ 的頁面、樣式、程式與 data/ 的資料組成網站（預設輸出到 _site/）。

  _site/index.html      行程資料直接內嵌（第一次開啟就有畫面）
  _site/ai.json         簡報 AI 重點草稿（網頁需要時才載入）
  _site/news/<代號>.json 公司重大訊息（打開該公司時才載入）

Content-Security-Policy 以內嵌程式的 SHA-256 雜湊放行，改程式後重新產生即可。
用法：python build_site.py [輸出資料夾]
"""
import base64
import hashlib
import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
DATA = ROOT / "data"
TESS = "https://cdn.jsdelivr.net/npm/"
VERSION = "1.0"  # 網站版本：每次改版進版號，並同步更新 CHANGELOG.md 與 git 標記（v<版號>）
MARK = ".irdesk-site"  # 輸出資料夾的標記檔：只有帶這個檔的資料夾才會被清空重建


def js(obj):
    s = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    # 內嵌在 <script> 中：所有 < 都轉成 \u003c（避免 </script>、<!-- 等組合破壞頁面），U+2028/2029 也跳脫
    return s.replace("<", "\\u003c").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")


def build(out: Path):
    sessions = json.loads((DATA / "sessions.json").read_text(encoding="utf-8"))
    page = (SRC / "page.html").read_text(encoding="utf-8")
    css = (SRC / "style.css").read_text(encoding="utf-8")
    app = (SRC / "app.js").read_text(encoding="utf-8")
    assert "/*DATA*/null" in app and "/*SCRIPT*/" in page and "/*CSS*/" in page and "__CSP__" in page
    script = "\n" + app.replace("/*DATA*/null", js(sessions), 1) + "\n"
    digest = base64.b64encode(hashlib.sha256(script.encode("utf-8")).digest()).decode()
    csp = "; ".join([
        "default-src 'self'",
        # 名片辨識（Tesseract.js 7.0.0）從 jsDelivr 載入、在瀏覽器內以 WebAssembly 執行；只放行固定版本的路徑
        f"script-src 'sha256-{digest}' {TESS}tesseract.js@7.0.0/dist/ {TESS}tesseract.js-core@7.0.0/ 'wasm-unsafe-eval'",
        f"worker-src blob: {TESS}tesseract.js@7.0.0/dist/",
        f"connect-src 'self' {TESS}tesseract.js-core@7.0.0/ {TESS}@tesseract.js-data/",
        "img-src 'self' data: blob:",
        "style-src 'unsafe-inline'",
        "form-action https://mopsov.twse.com.tw",
        "base-uri 'none'",
        "object-src 'none'",
    ])
    html = page.replace("/*CSS*/", css.strip(), 1).replace("__CSP__", csp, 1).replace("__VERSION__", VERSION, 1)
    i = html.index("/*SCRIPT*/")
    # 確保雜湊對應的是 <script> 與 </script> 之間的完整內容
    assert html[i - len("<script>\n"):i] == "<script>\n" and html[i + len("/*SCRIPT*/"):].startswith("\n</script>")
    html = html[:i - 1] + script + html[i + len("/*SCRIPT*/") + 1:]
    out = out.resolve()
    # 防呆：輸出資料夾會整個清空，不可指到專案本身、原始碼、資料或它們的上層
    for p in (ROOT, SRC, DATA, ROOT / ".git"):
        if out == p or out in p.parents:
            sys.exit(f"輸出資料夾不可為 {out}")
    if out.exists() and any(out.iterdir()) and not (out / MARK).exists() and out != ROOT / "_site":
        sys.exit(f"{out} 不是本程式產生的網站資料夾（缺少 {MARK}），為避免誤刪不處理")
    if out.exists():
        shutil.rmtree(out)
    (out / "news").mkdir(parents=True)
    (out / "index.html").write_text(html, encoding="utf-8")
    ai = DATA / "ai.json"
    (out / "ai.json").write_text(ai.read_text(encoding="utf-8") if ai.exists() else "{}\n", encoding="utf-8")
    n = 0
    for p in (DATA / "news").glob("*.json"):
        if not p.stem.startswith("_"):
            shutil.copy2(p, out / "news" / p.name); n += 1
    (out / ".nojekyll").write_text("")
    (out / MARK).write_text("由 build_site.py 產生；整個資料夾每次重建時會清空\n", encoding="utf-8")
    print(f"已產生 {out}/index.html（{len(html) // 1024} KB）、ai.json、news/ {n} 家")


if __name__ == "__main__":
    build(Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "_site")
