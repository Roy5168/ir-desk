#!/usr/bin/env python3
"""IR Desk 法說會佈告欄：抓取資料並寫入 data/。

  1. 法說會行程：公開資訊觀測站「法人說明會一覽表」為主（上市、上櫃、興櫃）；
     Yahoo 股市法說會行事曆只補觀測站沒有的場次與主辦單位（網頁上標示「Yahoo 補充」）。
     產業別／市場別：臺灣證券交易所 ISIN。                 → data/sessions.json
  2. 公司重大訊息：觀測站「當日重大訊息」（含說明全文）＋「公司別重大訊息」（補標題），
     只收行程中出現的公司，保留近 NEWS_DAYS 天。           → data/news/<代號>.json
  3. 簡報 AI 重點草稿：觀測站簡報 PDF 交給 Claude 摘要；未設 ANTHROPIC_API_KEY 時略過。
                                                          → data/ai.json

結束代碼：0＝正常；2＝部分來源失敗（已抓到的照樣寫入）；1＝行程完全抓不到（不寫入）。
用法：python update.py [--no-news] [--no-ai]
"""
from __future__ import annotations

import base64
import datetime as dt
import html as H
import json
import os
import re
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
NEWS_DIR = DATA / "news"
TZ = dt.timezone(dt.timedelta(hours=8))
NOW = dt.datetime.now(TZ)
TODAY = NOW.date()
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15"
MOPS = "https://mopsov.twse.com.tw/mops/web/"
NAS = "https://mopsov.twse.com.tw/nas/STR/"
YAHOO = "https://tw.stock.yahoo.com/calendar/earnings-call"
MONTHS_AHEAD = 6           # 行程抓今天起 6 個月
KEEP_PAST_DAYS = 7         # 已結束的場次保留 7 天（方便補寫筆記）
NEWS_DAYS = 60             # 重大訊息保留天數
NEWS_REFRESH_DAYS = 7      # 公司別重大訊息每 7 天重抓一次標題（補當日查詢漏掉的）
NEWS_T01_MAX = int(os.environ.get("IRDESK_T01_MAX", "40"))      # 每次最多重抓幾家公司的標題
NEWS_DETAIL_MAX = int(os.environ.get("IRDESK_DETAIL_MAX", "300"))  # 每次最多補抓幾則說明全文
BODY_MAX = 3000            # 說明全文最多保留字數
AI_MAX = int(os.environ.get("IRDESK_AI_MAX", "12"))             # 每次最多摘要幾份簡報（控制費用）
AI_MODEL = "claude-sonnet-5-5"   # 2026-12-21 起改用 Sonnet 5.5（費用約 Opus 5.5 的一半）
# 只替關注清單裡的公司產生 AI 重點（控制費用）：GitHub Actions 變數 AI_WATCH，股票代號以空白或逗號分隔。
# 清單放在 Actions 變數而非 repo 檔案，網站訪客看不到；未設定或空白＝不產生任何 AI 重點。
AI_WATCH = {c for c in re.split(r"[\s,，、;；]+", os.environ.get("IRDESK_AI_WATCH", "").upper()) if re.fullmatch(r"[0-9A-Z]{4,6}", c)}
AI_TRIES = 3               # 同一份簡報失敗幾次後不再重試
PDF_MAX = 20 * 1024 * 1024 # 簡報超過 20MB 不送（base64 後會超過 API 單次 32MB 上限）


# 觀測站 mopsov 約 2026-11-28 起只接受 TLS 1.2 的 AES256-GCM-SHA384（RSA 金鑰交換）；
# Python 預設套件不含這組，握手會被拒。只對觀測站補上 RSA-GCM 套件，憑證與主機名稱照常完整驗證。
def _mops_ctx():
    ctx = ssl.create_default_context()
    ctx.set_ciphers(":".join(c["name"] for c in ctx.get_ciphers()) + ":AES256-GCM-SHA384:AES128-GCM-SHA256")
    return ctx


MOPS_CTX = _mops_ctx()
SSL_CTX = ssl.create_default_context()

# 整次執行的時間預算（GitHub Actions 工作 45 分鐘逾時，要留時間寫回與建站）：
# 超過後不再發新請求，已抓到的照樣寫入
T0 = time.monotonic()
BUDGET = int(os.environ.get("IRDESK_BUDGET_MIN", "33")) * 60


def left():
    """剩餘秒數。"""
    return BUDGET - (time.monotonic() - T0)


def http(url, data=None, timeout=90, ctx=None, referer=None):
    """下載網址；data 為 dict 時以 POST 表單送出。回傳 bytes，失敗丟出例外。"""
    body = urllib.parse.urlencode(data).encode() if isinstance(data, dict) else data
    req = urllib.request.Request(url, data=body, headers={"User-Agent": UA, "Accept-Language": "zh-TW,zh;q=0.9"})
    if referer:
        req.add_header("Referer", referer)
    with urllib.request.urlopen(req, timeout=timeout, context=ctx or SSL_CTX) as r:
        return r.read()


def mops_post(page, form, ok, tries=3, waits=(5, 20, 60)):
    """POST 觀測站；回應須通過 ok(text) 檢查，否則等一下重試。全失敗回 None。"""
    last = ""
    for i in range(tries):
        if left() < 60:
            print(f"   ⚠ 已達本次執行時間上限，略過 {page}")
            return None
        try:
            t = http(MOPS + page, form, ctx=MOPS_CTX).decode("utf-8", "replace")
            if ok(t):
                return t
            last = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", t))[:80]
        except Exception as e:  # noqa: BLE001  連線錯誤一律重試
            last = str(e)[:120]
        if i < tries - 1:
            w = waits[min(i, len(waits) - 1)]
            if left() - w < 60:
                break
            time.sleep(w)
    print(f"   ⚠ {page} 失敗：{last}")
    return None


def text(s):
    return re.sub(r"\s+", " ", H.unescape(re.sub(r"<[^>]+>", " ", s))).strip()


def roc2ad(s):
    y, mo, d = re.split(r"[/.-]", s)
    return "%d/%s/%s" % (int(y) + 1911, mo.zfill(2), d.zfill(2))


def jdump(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"), sort_keys=False)


def write_json(path: Path, obj, pretty=False):
    """先寫暫存檔再取代，失敗不會弄壞原檔；內容沒變就不動檔案（避免無謂的 commit）。"""
    s = json.dumps(obj, ensure_ascii=False, indent=1 if pretty else None,
                   separators=(",", ": ") if pretty else (",", ":")) + "\n"
    if path.exists() and path.read_text(encoding="utf-8") == s:
        return False
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(s, encoding="utf-8")
    os.replace(tmp, path)
    return True


def read_json(path: Path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


# ------------------------------------------------------------------ 1. 行程
MK = {"sii": ("TW", "上市"), "otc": ("TWO", "上櫃"), "rotc": ("TWO", "興櫃")}


def fetch_sessions(old):
    first = TODAY - dt.timedelta(days=KEEP_PAST_DAYS)
    keep_from = first.strftime("%Y/%m/%d")
    today = TODAY.strftime("%Y/%m/%d")
    months, y, m = [], first.year, first.month
    last = (TODAY.year * 12 + TODAY.month - 1) + MONTHS_AHEAD - 1
    while y * 12 + m - 1 <= last:
        months.append((y, m))
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    print(f"① 公開資訊觀測站法人說明會一覽表（{months[0][0]}/{months[0][1]:02d}～{months[-1][0]}/{months[-1][1]:02d}，上市、上櫃、興櫃）")
    mops, errors, failed = [], [], []
    qset = {(y, mo, typ) for (y, mo) in months for typ in ("sii", "otc", "rotc")}
    for (y, mo) in months:
        for typ in ("sii", "otc", "rotc"):
            body = mops_post("ajax_t100sb02_1", {"encodeURIComponent": 1, "step": 1, "firstin": 1, "off": 1,
                                                  "TYPEK": typ, "year": y - 1911, "month": mo, "co_id": ""},
                             lambda t: "公司代號" in t or "查無資料" in t)
            time.sleep(1)
            trs = re.findall(r"<tr class='(?:odd|even)' data-type='body'[^>]*>(.*?)</tr>", body or "", re.S)
            # 有資料列標記卻一列都解析不到＝觀測站改版，視同抓取失敗（保留上次資料），不要默默變成 0 場
            if body is not None and not trs and re.search(r"data-type=.?body", body, re.I):
                print("   ⚠ %d/%02d %s 回應格式無法解析" % (y, mo, MK[typ][1]))
                body = None
            # 欄位數或日期格式對不上的列過半＝表格改版，同樣視為失敗、沿用上次資料
            bad_rows = sum(1 for tr in trs if len(re.findall(r"<td[^>]*>", tr)) < 11
                           or not re.search(r"\d{2,3}/\d{1,2}/\d{1,2}", (re.findall(r"<td[^>]*>(.*?)</td>", tr, re.S) + ["", "", ""])[2]))
            # 沒有任何資料列時，必須明確寫著「查無資料」才算這個月份真的沒有場次
            if body is not None and not trs and "查無資料" not in body:
                print("   ⚠ %d/%02d %s 回應沒有資料列也沒有「查無資料」" % (y, mo, MK[typ][1]))
                body = None
            if body is not None and trs and bad_rows * 2 > len(trs):
                print("   ⚠ %d/%02d %s 表格欄位格式不符（%d/%d 列）" % (y, mo, MK[typ][1], bad_rows, len(trs)))
                body = None
            if body is None:
                errors.append("%d/%02d %s" % (y, mo, MK[typ][1]))
                failed.append((y, mo, typ))
                continue
            for tr in trs:
                td = re.findall(r"<td[^>]*>(.*?)</td>", tr, re.S)
                if len(td) < 11:
                    continue
                code, name, dtext, ttext, place, summ = (text(x) for x in td[:6])
                ds = re.findall(r"\d{2,3}/\d{1,2}/\d{1,2}", dtext)
                if not ds:
                    continue
                start, end = roc2ad(ds[0]), roc2ad(ds[-1])
                if end < keep_from:
                    continue
                tm = re.search(r"(\d{1,2}):(\d{2})", ttext)
                hhmm = "%02d:%s" % (int(tm.group(1)), tm.group(2)) if tm else "00:00"
                fz = re.findall(r'fileName\.value="([^"]+)"', td[6])
                fe = re.findall(r'fileName\.value="([^"]+)"', td[7])
                web = re.findall(r"href='([^']+)'", td[8])
                links = [[lab.strip(), H.unescape(u)] for lab, u in
                         re.findall(r"([^<>：:]{2,12})[：:]\s*<a[^>]*href='([^']+)'", td[9])]
                other = text(td[10])
                x = {"src": "mops"}
                if end != start: x["end"] = end
                if not tm or ttext != hhmm: x["timeText"] = ttext
                if fz: x["zh"] = fz[0]
                if fe: x["en"] = fe[0]
                if web:
                    w = H.unescape(web[0]).strip()
                    x["web"] = w if re.match(r"https?://", w, re.I) else "http://" + w
                if links: x["links"] = links
                if other and other.rstrip("。") not in ("無", "-", "－"): x["other"] = other
                mops.append([name, "%s.%s" % (code, MK[typ][0]), start + " " + hhmm, "", place, summ, x, MK[typ][1]])
    if errors:
        print("   ⚠ 以下月份抓取失敗：%s" % "、".join(errors))
        if len(failed) < len(months) * 3:
            # 部分月份／市場失敗：保留上次抓到的同月份、同市場場次，避免網站上整批消失
            old_ind = old.get("ind", {})
            kept = 0
            for r in old.get("raw", []):
                if (r[6] or {}).get("src") != "mops":
                    continue
                code = r[1].split(".")[0]
                omk = (old_ind.get(code) or [None, None])[1]
                typ = "sii" if r[1].endswith(".TW") else "rotc" if omk == "興櫃" else "otc"
                end = (r[6] or {}).get("end") or r[2][:10]
                # 跨月場次（起訖日不同月）在起、訖兩個月份都會出現：本次查詢範圍內它該出現的月份全部失敗才沿用；
                # 只要有一個月份抓成功，該場次的最新狀態（改時間、取消）就以新資料為準，避免新舊並列
                want = {(int(r[2][:4]), int(r[2][5:7]), typ), (int(end[:4]), int(end[5:7]), typ)} & qset
                if want and want <= set(failed) and end >= keep_from:
                    mops.append(list(r[:6]) + [dict(r[6] or {}), MK[typ][1]]); kept += 1
            print(f"   沿用上次資料 {kept} 場（失敗的月份下次會重抓）")
    # 同一場可能因跨月（起訖日）在兩個月份重複出現
    seen, uniq = set(), []
    for r in mops:
        k = (r[1], r[2], r[4])
        if k not in seen:
            seen.add(k); uniq.append(r)
    mops = uniq
    print(f"   觀測站：{len(mops)} 場（含 {KEEP_PAST_DAYS} 天內已結束）")
    if not mops:
        return None

    print("② Yahoo 股市法說會行事曆（補充）")
    yahoo, yahoo_ok = [], True
    try:
        y = http(YAHOO).decode("utf-8", "replace")
        i = y.find('"CalendarsStore":')
        store, _ = json.JSONDecoder().raw_decode(y[i + len('"CalendarsStore":'):])
        for day in store["data"]["calendars"].values():
            for e in day.get("earningsCall", []):
                d = dt.datetime.fromisoformat(e["date"]).astimezone(TZ).strftime("%Y/%m/%d %H:%M")
                yahoo.append(dict(e, dt=d))
        print(f"   Yahoo：{len(yahoo)} 場")
    except Exception as e:  # noqa: BLE001
        yahoo_ok = False
        print(f"   ⚠ Yahoo 抓取失敗（{e}），本次只用觀測站資料。")

    by_full, by_day = {}, {}
    for r in mops:
        code = r[1].split(".")[0]
        by_full[(code, r[2])] = r
        by_day.setdefault((code, r[2][:10]), []).append(r)
    y_only = []
    for e in yahoo:
        code = e["symbol"].split(".")[0]
        r = by_full.get((code, e["dt"]))
        if not r:
            cand = by_day.get((code, e["dt"][:10]), [])
            r = cand[0] if len(cand) == 1 else None
        note = (e.get("information") or "").strip()
        if r:
            r[3] = e.get("corpReviewName", "")
            if note:
                r[6]["yNote"] = note
        elif e["dt"][:10] >= today:
            y_only.append([e.get("symbolName", ""), e["symbol"], e["dt"], e.get("corpReviewName", ""),
                           (e.get("place") or "").strip(), note, {"src": "yahoo"}, ""])
    raw = mops + y_only
    raw.sort(key=lambda r: (r[2], r[1]))

    print("③ 證交所 ISIN 產業別")
    old_ind = old.get("ind", {})
    codes = sorted({r[1].split(".")[0] for r in raw})
    isin = {}

    def load_isin(mode):
        t = http("https://isin.twse.com.tw/isin/C_public.jsp?strMode=%d" % mode, timeout=120).decode("cp950", "replace")
        for row in re.findall(r"<tr>(.*?)</tr>", t, re.S):
            tds = [re.sub(r"<.*?>", "", x).strip() for x in re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)]
            if len(tds) >= 5:
                mm = re.match(r"(\w+)\u3000", tds[0])
                if mm and mm.group(1) not in isin:
                    mk = tds[3]
                    mk = "創新板" if "創新板" in mk else "興櫃" if "興櫃" in mk else "上櫃" if "上櫃" in mk else "上市" if "上市" in mk else mk
                    isin[mm.group(1)] = [tds[4] or "未分類", mk]
    isin_ok = True
    try:
        load_isin(2); load_isin(4)
        if any(c not in isin for c in codes):
            load_isin(5)
    except Exception as e:  # noqa: BLE001
        isin_ok = False
        print(f"   ⚠ ISIN 下載失敗（{e}），沿用前次產業別。")
    ind, missing = {}, []
    for r in raw:
        c = r[1].split(".")[0]
        v = isin.get(c) or old_ind.get(c) or (["未分類", r[7]] if r[7] else None)
        if v: ind[c] = v
        else: missing.append(c)
    if missing:
        print("   ⚠ 查不到產業別：%s" % "、".join(sorted(set(missing))))
    raw = [r[:7] for r in raw]
    meta = {"fetched": NOW.strftime("%Y-%m-%dT%H:%M:%S+08:00"),
            "indFetched": TODAY.strftime("%Y/%m/%d") if isin_ok else old.get("meta", {}).get("indFetched", "（前次）"),
            "mops": len(mops), "yahooOnly": len(y_only), "yahoo": len(yahoo), "mopsErrors": errors,
            "yahooOk": yahoo_ok, "keepPastDays": KEEP_PAST_DAYS}
    ok = not errors and yahoo_ok and isin_ok
    return {"raw": raw, "ind": ind, "meta": meta}, ok


# ------------------------------------------------------------------ 2. 重大訊息
def news_path(code):
    return NEWS_DIR / f"{code}.json"


def parse_t05st02(t):
    """當日重大訊息：每列有代號、名稱、發言日期時間、主旨，以及隱藏欄位 h08（說明全文）。"""
    out = []
    for tr in re.findall(r"<tr class='(?:odd|even)'>(.*?)</form>\s*</tr>", t, re.S):
        td = re.findall(r"<td[^>]*>(.*?)</td>", tr, re.S)
        if len(td) < 5:
            continue
        d, tm, code, name, subj = (text(x) for x in td[:5])
        if not re.match(r"\d{2,3}/\d{1,2}/\d{1,2}$", d):
            continue
        # 說明全文的 value 以單引號包住、內文可能含任何字元：以結尾的「'><input type='button'」定位
        m = re.search(r"name='h08' value='(.*?)'><input type='button'", tr, re.S)
        body = H.unescape(m.group(1)).strip() if m else ""
        law = ""
        m5, m6 = re.search(r"name='h05' value='([^']*)'", tr), re.search(r"name='h06' value='([^']*)'", tr)
        if m5 and m6 and m6.group(1):
            law = f"第{m5.group(1)}條第{m6.group(1)}款"
        out.append({"c": code, "n": name, "d": roc2ad(d), "t": tm, "s": subj, "b": body[:BODY_MAX], "law": law})
    return out


def parse_t05st01(t):
    out = []
    for tr in re.findall(r"<tr class='(?:odd|even)'>(.*?)</tr>", t, re.S):
        td = re.findall(r"<td[^>]*>(.*?)</td>", tr, re.S)
        if len(td) < 6:
            continue
        code, name, d, tm, subj = (text(x) for x in td[:5])
        if not re.match(r"\d{2,3}/\d{1,2}/\d{1,2}$", d):
            continue
        g = lambda k: (re.search(k + r"\.value='([^']*)'", td[5]) or [None, ""])[1]
        out.append({"c": code, "n": name, "d": roc2ad(d), "t": tm, "s": subj,
                    "seq": g("seq_no"), "typek": g("TYPEK")})
    return out


def parse_detail(t):
    """公司別重大訊息的詳細頁：取「說明」欄、符合條款。"""
    s = re.sub(r"\r", "", t)
    # 觀測站詳細頁的標籤大小寫混用（<TD>…</TD 換行>），一律不分大小寫比對
    m = re.search(r"說明\s*</td\s*>\s*<td[^>]*>(.*?)</td\s*>", s, re.S | re.I)
    body = H.unescape(re.sub(r"<[^>]+>", "", m.group(1))).replace("\xa0", " ").strip() if m else ""
    m2 = re.search(r"符合條款\s*</td\s*>\s*<td[^>]*>(.*?)</td\s*>", s, re.S | re.I)
    law = re.sub(r"\s+", "", text(m2.group(1))) if m2 else ""
    return body[:BODY_MAX], law


def update_news(raw):
    print("④ 公司重大訊息")
    NEWS_DIR.mkdir(parents=True, exist_ok=True)
    tracked = {}
    for r in raw:
        tracked.setdefault(r[1].split(".")[0], r[0])
    cutoff = (TODAY - dt.timedelta(days=NEWS_DAYS)).strftime("%Y/%m/%d")
    store = {}
    for p in NEWS_DIR.glob("*.json"):
        if p.stem.startswith("_"):
            continue
        store[p.stem] = read_json(p, {"items": []})
    for c, n in tracked.items():
        store.setdefault(c, {"code": c, "name": n, "items": []})
        store[c]["name"] = n
    days = read_json(NEWS_DIR / "_days.json", {})
    problems = 0       # 公司別標題、詳細頁失敗次數（觀測站常限流，下次會自動補抓）
    attempts = 0
    daily_try = daily_fail = 0

    def merge(code, it):
        f = store.get(code)
        if f is None:
            return
        key = (it["d"], it["t"], it["s"])
        for old in f["items"]:
            if (old["d"], old["t"], old["s"]) == key:
                for k, v in it.items():
                    if k not in ("c", "n") and v and not old.get(k):
                        old[k] = v
                return
        f["items"].append({k: v for k, v in it.items() if k not in ("c", "n") and v})

    # (a) 當日重大訊息（含說明全文）：近 7 天內尚未「抓完整」的日子，每次最多抓 4 天（觀測站連打會限流）；
    #     今天、昨天優先。某日在隔天以後抓到才算完整；「當日」清單也包含前一日 17:30 以後的訊息。
    pend = [b for b in range(0, 8) if days.get((TODAY - dt.timedelta(days=b)).strftime("%Y/%m/%d")) != "done"][:4]
    for back in pend:
        d = TODAY - dt.timedelta(days=back)
        key = d.strftime("%Y/%m/%d")
        t = mops_post("ajax_t05st02", {"encodeURIComponent": 1, "step": 0, "firstin": "true", "off": 1, "TYPEK": "all",
                                        "year": d.year - 1911, "month": d.month, "day": d.day},
                      lambda t: "發言日期" in t or "查無" in t, tries=4, waits=(30, 90, 180))
        daily_try += 1
        if t is None:
            daily_fail += 1
            continue
        rows = parse_t05st02(t)
        nrow = len(re.findall(r"<tr class='(?:odd|even)'>", t))
        if rows and len(rows) * 10 < nrow * 9:
            # 解析得到的列數明顯少於表格列數＝格式異動，這天先不標記完成
            print(f"   ⚠ 當日重大訊息 {key}：只解析到 {len(rows)}/{nrow} 列，下次再試")
            daily_fail += 1
            continue
        if not rows and "查無" not in t:
            print(f"   ⚠ 當日重大訊息 {key}：回應格式無法解析，下次再試")
            daily_fail += 1
            continue
        n = 0
        for it in rows:
            if it["c"] in store and it["d"] >= cutoff:
                merge(it["c"], it); n += 1
        days[key] = "done" if back > 0 else "partial"
        print(f"   當日重大訊息 {key}：全市場 {len(rows)} 則，追蹤公司 {n} 則")
        time.sleep(5)

    # (b) 公司別重大訊息（標題）：新加入或超過 7 天未重抓的公司
    due = [c for c in tracked if store[c].get("t01", "") < (TODAY - dt.timedelta(days=NEWS_REFRESH_DAYS)).isoformat()]
    due.sort(key=lambda c: store[c].get("t01", ""))
    years = [TODAY.year] + ([TODAY.year - 1] if (TODAY - dt.timedelta(days=NEWS_DAYS)).year < TODAY.year else [])
    done01 = 0
    for c in due[:NEWS_T01_MAX]:
        if left() < 15 * 60:
            print("   （時間預算不足，其餘公司下次再抓）"); break
        ok = True
        for y in years:
            t = mops_post("ajax_t05st01", {"encodeURIComponent": 1, "step": 1, "firstin": 1, "off": 1, "keyword4": "",
                                            "code1": "", "TYPEK2": "", "checkbtn": "", "queryName": "co_id",
                                            "inpuType": "co_id", "TYPEK": "all", "co_id": c, "year": y - 1911,
                                            "month": "", "b_date": "", "e_date": ""},
                          lambda t: "發言日期" in t or "查無" in t or "無資料" in t)
            time.sleep(1.5)
            attempts += 1
            if t is None:
                ok = False; problems += 1
                break
            got01 = parse_t05st01(t)
            if not got01 and "查無" not in t and "無資料" not in t:
                ok = False; problems += 1  # 有表頭卻解析不到任何一列：格式異動，下次再抓
                break
            for it in got01:
                if it["d"] >= cutoff:
                    merge(c, it)
        if ok:
            store[c]["t01"] = TODAY.isoformat(); done01 += 1
    if due:
        print(f"   公司別重大訊息：重抓 {done01}/{min(len(due), NEWS_T01_MAX)} 家（尚有 {max(0, len(due) - NEWS_T01_MAX)} 家待下次）")

    # (c) 缺說明全文的訊息：用詳細頁補（需要公司別清單給的序號）
    need = [(c, it) for c, f in store.items() if c in tracked for it in f["items"]
            if not it.get("b") and it.get("seq") and it["d"] >= cutoff]
    need.sort(key=lambda x: x[1]["d"], reverse=True)
    got = 0
    for c, it in need[:NEWS_DETAIL_MAX]:
        if left() < 12 * 60:
            print("   （時間預算不足，其餘全文下次再補）"); break
        t = mops_post("ajax_t05st01", {"encodeURIComponent": 1, "step": 2, "firstin": 1, "off": 1,
                                        "TYPEK": it.get("typek") or "all", "co_id": c,
                                        "spoke_date": it["d"].replace("/", ""), "spoke_time": it["t"].replace(":", ""),
                                        "seq_no": it["seq"]},
                      lambda t: "說明" in t and "發言日期" in t, tries=2, waits=(10,))
        time.sleep(1)
        attempts += 1
        if t is None:
            problems += 1
            continue
        b, law = parse_detail(t)
        if b:
            it["b"] = b; got += 1
        else:
            problems += 1  # 詳細頁抓到了卻找不到說明欄
        if law and not it.get("law"):
            it["law"] = law
    if need:
        print(f"   補說明全文：{got}/{min(len(need), NEWS_DETAIL_MAX)} 則（尚缺 {max(0, len(need) - NEWS_DETAIL_MAX)} 則待下次）")

    # 寫回：只保留近 NEWS_DAYS 天；不再追蹤且沒有訊息的公司刪檔
    changed, total = 0, 0
    for c, f in store.items():
        f["items"] = sorted((it for it in f["items"] if it["d"] >= cutoff),
                            key=lambda it: (it["d"], it["t"]), reverse=True)
        p = news_path(c)
        if not f["items"] and c not in tracked:
            if p.exists():
                p.unlink(); changed += 1
            continue
        f["code"] = c
        total += len(f["items"])
        changed += write_json(p, f)
    days = {k: v for k, v in days.items() if k >= cutoff}
    write_json(NEWS_DIR / "_days.json", dict(sorted(days.items())), pretty=True)
    write_json(NEWS_DIR / "_index.json", {c: len(f["items"]) for c, f in sorted(store.items()) if f["items"]})
    print(f"   追蹤 {len(tracked)} 家、共 {total} 則；更新 {changed} 個檔案")
    # 零星失敗屬觀測站限流，下次自動補抓，不算更新失敗；當日重大訊息全部抓不到或超過兩成請求失敗才回報
    bad = (daily_try and daily_fail == daily_try) or (attempts and problems > attempts * 0.2)
    if daily_fail or problems:
        print(f"   {'✗' if bad else '（'}當日重大訊息失敗 {daily_fail}/{daily_try}、其他請求失敗 {problems}/{attempts}{'' if bad else '，下次自動補抓）'}")
    return not bad


# ------------------------------------------------------------------ 3. AI 重點草稿
AI_SCHEMA = {
    "type": "object",
    "properties": {
        "headline": {"type": "string", "description": "一句話重點，40 字以內"},
        "operations": {"type": "array", "items": {"type": "string"}, "description": "營運概況"},
        "financials": {"type": "array", "items": {"type": "string"}, "description": "財務數字重點，含期間與單位"},
        "outlook": {"type": "array", "items": {"type": "string"}, "description": "展望、指引與資本支出計畫"},
        "risks": {"type": "array", "items": {"type": "string"}, "description": "風險與值得關注事項"},
        "questions": {"type": "array", "items": {"type": "string"}, "description": "建議在問答時提出的問題"},
    },
    "required": ["headline", "operations", "financials", "outlook", "risks", "questions"],
    "additionalProperties": False,
}

AI_SYSTEM = """你是協助台灣金融機構投資研究人員準備法人說明會的助理。使用者會提供上市櫃公司在公開資訊觀測站申報的法說會簡報 PDF。
請只根據簡報內容整理重點，作為研究人員自己寫筆記前的草稿：
- 一律使用台灣繁體中文與台灣慣用的財經用語（例如：營收、毛利率、稅後純益、每股盈餘、資本支出）。
- 數字照簡報原樣引用，寫出期間與單位（例如「2026 年第 3 季營收 123.4 億元，年增 12%」）；簡報沒有的數字不要推算或補充。
- 每一點一句話、具體，不寫空泛的形容詞；同一件事不要重複出現在不同欄位。
- 簡報沒有提到的欄位給空陣列，不要臆測。
- 不提供投資建議、不評論股價。
- questions 列出 2 到 5 個研究人員可在問答時追問的問題，針對簡報中說明不足或值得追蹤的地方。"""


def retry_ok(fl):
    """這份簡報現在可以再試嗎？暫時性失敗（下載不到、網路）不設上限，但間隔 1、2、4、7 天退避；
    其他失敗（模型拒絕、格式不符、請求被拒）累計 AI_TRIES 次就不再嘗試。"""
    if not fl:
        return True
    if fl.get("tmp"):
        wait = min(2 ** max(fl.get("n", 1) - 1, 0), 7)
        return fl.get("at", "") <= (TODAY - dt.timedelta(days=wait)).isoformat()
    return fl.get("n", 0) < AI_TRIES


def update_ai(raw):
    path = DATA / "ai.json"
    ai = read_json(path, {})
    failed = ai.setdefault("_failed", {})
    todo, seen, other = [], set(), 0
    for r in raw:
        f = r[6].get("zh")
        if f in seen:
            continue  # 同一份簡報出現在多場（跨日場次）只摘要一次
        seen.add(f)
        if f and f.lower().endswith(".pdf") and f not in ai and retry_ok(failed.get(f)):
            if r[1].split(".")[0].upper() not in AI_WATCH:
                other += 1  # 不在關注清單：不摘要
                continue
            d = dt.date(*map(int, r[2][:10].split("/")))
            todo.append((abs((d - TODAY).days), f, r))
    todo.sort(key=lambda x: (x[0], x[1]))  # 離今天最近的場次先摘要（剛開完、即將召開的最有用）
    print(f"⑤ 簡報 AI 重點草稿：關注清單 {len(AI_WATCH)} 家，待處理 {len(todo)} 份（未關注略過 {other} 份）", end="")
    if not AI_WATCH:
        print("；未設定關注清單（Actions 變數 AI_WATCH），略過。")
        return True
    if not todo:
        print(); return True
    if not os.environ.get("ANTHROPIC_API_KEY"):
        print("；未設定 ANTHROPIC_API_KEY，略過。")
        return True
    print(f"（本次最多 {AI_MAX} 份）")
    import anthropic  # 只有要摘要時才需要

    client = anthropic.Anthropic(max_retries=0)  # 不自動重試（下次排程再試），避免拖過 workflow 時限
    ok_all = True
    done_n = 0  # 本次成功幾份
    streak = []  # 本次尚無成功時「連續」被拒（HTTP 400）的簡報；中間有其他結果就重新計算

    def fail(fname, why, tmp=False, final=False):
        prev = failed.get(fname) or {}
        # 暫時性與非暫時性失敗分開計數：類型改變就從 1 重新算（下載失敗幾次不會讓之後一次格式錯誤就永久放棄）
        n = (prev.get("n", 0) if bool(prev.get("tmp")) == bool(tmp) else 0) + 1
        failed[fname] = {"n": AI_TRIES if final else n, "why": why, "at": TODAY.isoformat(), **({"tmp": 1} if tmp else {})}
    for _, fname, r in todo[:AI_MAX]:
        if left() < 5 * 60:
            print("   （時間預算不足，其餘下次再處理）"); break
        write_json(path, ai)  # 每份完成就落盤：工作中途被終止也不會丟掉已付費的摘要
        code = r[1].split(".")[0]
        label = f"{r[0]}（{code}）{fname}"
        try:
            pdf = http(NAS + urllib.parse.quote(fname), ctx=MOPS_CTX, timeout=max(30, min(120, left() - 240)))
        except Exception as e:  # noqa: BLE001
            print(f"   ⚠ {label} 下載失敗：{e}")
            fail(fname, "下載失敗", tmp=True)
            streak.clear()
            ok_all = False
            continue
        if left() < 5 * 60:
            print("   （時間預算不足，其餘下次再處理）"); break
        if not pdf.startswith(b"%PDF"):
            # 觀測站維護／限流時會以 HTTP 200 回網頁：算一次失敗、下次再試，不直接放棄
            html_page = pdf[:600].lstrip().lower().startswith((b"<!doctype", b"<html", b"<"))
            print(f"   ⚠ {label} {'下載到網頁而非簡報' if html_page else '不是 PDF'}，略過")
            fail(fname, "下載失敗" if html_page else "非 PDF 檔", tmp=html_page, final=not html_page)
            streak.clear()
            ok_all = ok_all and not html_page
            continue
        if len(pdf) > PDF_MAX:
            print(f"   ⚠ {label} 檔案 {len(pdf) // 1048576}MB 過大，略過")
            fail(fname, "檔案過大", final=True)
            continue
        prompt = (f"公司：{r[0]}（{code}）\n法說會日期：{r[2]}\n觀測站擇要訊息：{r[5] or '無'}\n\n"
                  "請整理這份法說會簡報的重點。")
        try:
            # 單次請求的時限不超過剩餘預算（保留 3 分鐘給寫檔、commit 與部署）
            with client.with_options(timeout=min(600.0, max(60.0, left() - 180.0))).beta.messages.stream(
                model=AI_MODEL,
                max_tokens=16000,
                betas=["server-side-fallback-2026-07-01"],
                fallbacks="default",
                system=AI_SYSTEM,
                output_config={"effort": "medium", "format": {"type": "json_schema", "schema": AI_SCHEMA}},
                messages=[{"role": "user", "content": [
                    {"type": "document", "source": {"type": "base64", "media_type": "application/pdf",
                                                    "data": base64.standard_b64encode(pdf).decode()}},
                    {"type": "text", "text": prompt},
                ]}],
            ) as stream:
                msg = stream.get_final_message()
        except anthropic.BadRequestError as e:
            print(f"   ⚠ {label} 請求被拒：{e.message}")
            ok_all = False
            prev = failed.get(fname)
            fail(fname, "請求被拒")
            if not done_n:
                streak.append((fname, prev))
                if len(streak) >= 3:
                    # 本次還沒有任何一份成功、且連續 3 份不同簡報都被拒：多半是請求格式或帳戶設定的問題，
                    # 停止本次摘要；只保留第一份的失敗次數（若真是那份簡報有問題，累計 3 次後就會讓位，
                    # 不會天天卡在排頭），其餘 2 份還原
                    for f0, p0 in streak[1:]:
                        if p0 is None: failed.pop(f0, None)
                        else: failed[f0] = p0
                    print("   ✗ 連續 3 份都被拒，先停止摘要，請檢查設定。")
                    break
            continue
        except anthropic.AuthenticationError:
            print("   ✗ ANTHROPIC_API_KEY 無效，停止摘要。")
            ok_all = False
            break  # 已完成的摘要仍要寫入
        except anthropic.PermissionDeniedError as e:
            print(f"   ✗ API 權限不足（{e.message}），停止摘要。")
            ok_all = False
            break
        except anthropic.RateLimitError:
            print("   ⚠ 已達用量上限，其餘下次再處理。")
            ok_all = False
            break
        except anthropic.APIStatusError as e:
            print(f"   ⚠ {label} API 錯誤 {e.status_code}，下次再試。")
            fail(fname, f"API 錯誤 {e.status_code}", tmp=e.status_code >= 500 or e.status_code == 429)
            streak.clear()
            ok_all = False
            continue
        except (anthropic.APIConnectionError, anthropic.APITimeoutError):
            print(f"   ⚠ {label} 連不上 API 或逾時，下次再試。")
            fail(fname, "連不上 API", tmp=True)
            streak.clear()
            ok_all = False
            continue
        if msg.stop_reason != "end_turn":
            why = {"refusal": "模型拒絕", "max_tokens": "輸出過長"}.get(msg.stop_reason, str(msg.stop_reason))
            print(f"   ⚠ {label} 未完成（{why}），不記錄。")
            fail(fname, why)
            streak.clear()
            ok_all = False
            continue
        txt = next((b.text for b in msg.content if b.type == "text"), "")
        try:
            summary = json.loads(txt)
        except ValueError:
            print(f"   ⚠ {label} 回傳格式不符，不記錄。")
            fail(fname, "格式不符")
            streak.clear()
            ok_all = False
            continue
        u = msg.usage
        ai[fname] = {"code": code, "name": r[0], "dt": r[2], "model": msg.model, "at": NOW.strftime("%Y-%m-%d %H:%M"),
                     "in": u.input_tokens, "out": u.output_tokens, "s": summary}
        failed.pop(fname, None)
        done_n += 1
        streak.clear()
        print(f"   ✓ {label}（輸入 {u.input_tokens:,}／輸出 {u.output_tokens:,} tokens）")
    # 只保留還在行程裡、或 180 天內產生的摘要
    live = {r[6].get("zh") for r in raw}
    old = (TODAY - dt.timedelta(days=180)).isoformat()
    for k in [k for k, v in ai.items() if k != "_failed" and k not in live and v.get("at", "") < old]:
        del ai[k]
    ai["_failed"] = {k: v for k, v in failed.items() if k in live}
    write_json(path, ai)
    return ok_all


# ------------------------------------------------------------------ main
def main():
    args = set(sys.argv[1:])
    DATA.mkdir(exist_ok=True)
    sp = DATA / "sessions.json"
    old = read_json(sp, {})
    res = fetch_sessions(old)
    if not res:
        print("✗ 公開資訊觀測站無法取得行程，資料未變更。")
        return 1
    data, ok = res
    old_keys = {(r[1], r[2]) for r in old.get("raw", [])}
    new_keys = {(r[1], r[2]) for r in data["raw"]}
    # fetched＝每次抓取時間（網頁顯示「資料更新於」並判斷是否過期，所以每天都會有一個 commit）；
    # changed＝行程內容最後變動的時間
    if old and old.get("raw") == data["raw"] and old.get("ind") == data["ind"]:
        data["meta"]["changed"] = old.get("meta", {}).get("changed", data["meta"]["fetched"])
    else:
        data["meta"]["changed"] = data["meta"]["fetched"]
    write_json(sp, data)
    print(f"   共 {len(data['raw'])} 場：觀測站 {data['meta']['mops']}＋Yahoo 補充 {data['meta']['yahooOnly']}；"
          f"新增 {len(new_keys - old_keys)}、移除 {len(old_keys - new_keys)}")
    if "--no-news" not in args:
        ok = update_news(data["raw"]) and ok
    if "--no-ai" not in args:
        ok = update_ai(data["raw"]) and ok
    return 0 if ok else 2


if __name__ == "__main__":
    sys.exit(main())
