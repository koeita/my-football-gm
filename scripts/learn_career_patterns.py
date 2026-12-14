#!/usr/bin/env python3
"""
Wikipedia API (MediaWiki API) の `generator=categorymembers` を使い、
1カテゴリ1リクエストで選手インフォボックス（第0セクション）を効率よく収集し、
匿名化されたキャリア統計モデル `career_patterns.js` を自動生成する学習スクリプト。

※実在選手名・実在クラブ名は出力ファイルに一切含めません。
"""

import json
import os
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter, defaultdict

API_URL = "https://en.wikipedia.org/w/api.php"
USER_AGENT = "MyFootballGMCareerLearner/1.1 (https://github.com/my-football-gm; statistical model)"

# 地域グループ別の取得カテゴリ（1カテゴリ = 1リクエスト最大50件）
CATEGORY_SOURCES = [
    # 欧州
    ("europe", "Category:Premier_League_players", "C"),
    ("europe", "Category:Premier_League_players", "M"),
    ("europe", "Category:La_Liga_players", "G"),
    ("europe", "Category:Serie_A_players", "D"),
    ("europe", "Category:Bundesliga_players", "K"),
    ("europe", "Category:Ligue_1_players", "R"),
    # 南米
    ("south_america", "Category:Brazil_men's_international_footballers", "C"),
    ("south_america", "Category:Argentina_men's_international_footballers", "G"),
    ("south_america", "Category:Uruguay_men's_international_footballers", "M"),
    ("south_america", "Category:Colombia_men's_international_footballers", "R"),
    # 東アジア（日本・韓国）
    ("east_asia", "Category:Japan_men's_international_footballers", "K"),
    ("east_asia", "Category:J1_League_players", "S"),
    ("east_asia", "Category:South_Korea_men's_international_footballers", "K"),
    # 北中米
    ("north_america", "Category:United_States_men's_international_soccer_players", "M"),
    ("north_america", "Category:Major_League_Soccer_players", "C"),
    ("north_america", "Category:Mexico_men's_international_footballers", "G"),
    # アフリカ
    ("africa", "Category:Nigeria_men's_international_footballers", "O"),
    ("africa", "Category:Senegal_men's_international_footballers", "D"),
    ("africa", "Category:Morocco_men's_international_footballers", "E"),
]


def api_get(params, retries=4):
    qs = urllib.parse.urlencode(params)
    url = f"{API_URL}?{qs}"
    for attempt in range(retries):
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        try:
            with urllib.request.urlopen(req, timeout=25) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            if e.code == 429 and attempt < retries - 1:
                retry_after = e.headers.get("Retry-After")
                wait_sec = float(retry_after) if retry_after and retry_after.isdigit() else (4.0 * (attempt + 1))
                print(f"    [429] {wait_sec:.1f}秒待機してリトライ...", flush=True)
                time.sleep(wait_sec)
            elif attempt < retries - 1:
                time.sleep(2.0 * (attempt + 1))
            else:
                raise e
        except Exception as e:
            if attempt < retries - 1:
                time.sleep(2.0 * (attempt + 1))
            else:
                raise e


def fetch_category_infoboxes(category, start_prefix="M", limit=50):
    params = {
        "action": "query",
        "generator": "categorymembers",
        "gcmtitle": category,
        "gcmnamespace": 0,
        "gcmlimit": limit,
        "gcmstartsortkeyprefix": start_prefix,
        "prop": "revisions",
        "rvprop": "content",
        "rvsection": 0,
        "rvslots": "main",
        "format": "json",
    }
    out = {}
    try:
        data = api_get(params)
        pages = data.get("query", {}).get("pages", {})
        for page in pages.values():
            title = page.get("title")
            revs = page.get("revisions", [])
            if title and revs and "List of" not in title:
                slots = revs[0].get("slots", {})
                text = slots.get("main", {}).get("*") or revs[0].get("*", "")
                if text:
                    out[title] = text
    except Exception as e:
        print(f"  [warn] {category} ({start_prefix}) failed: {e}", flush=True)
    return out


def clean_wiki_value(val):
    val = re.sub(r"<!--.*?-->", "", val, flags=re.S)
    val = re.sub(r"<ref[^>]*>.*?</ref>", "", val, flags=re.S)
    val = re.sub(r"<ref[^>]*/?>", "", val)
    val = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]+)\]\]", r"\1", val)
    val = re.sub(r"\{\{[^}]*\}\}", "", val)
    val = val.replace("→", "").replace("(loan)", "").replace("''", "")
    return re.sub(r"\s+", " ", val).strip()


def normalize_club_token(name):
    s = clean_wiki_value(name).lower()
    s = re.sub(r"\b(f\.?c\.?|a\.?f\.?c\.?|c\.?f\.?|s\.?c\.?|a\.?c\.?|u\d+|b|ii|youth|academy|reserves)\b", "", s)
    s = re.sub(r"[^a-z0-9]", "", s)
    return s


def parse_year_range(raw):
    years = re.findall(r"(19\d{2}|20\d{2})", raw or "")
    if not years:
        return None, None
    y1 = int(years[0])
    y2 = int(years[1]) if len(years) >= 2 else y1
    return y1, y2


def parse_position(raw_pos):
    s = (raw_pos or "").lower()
    if "goalkeeper" in s:
        return "GK"
    if any(k in s for k in ["defender", "back", "sweeper", "centre-back", "center-back"]):
        return "DF"
    if any(k in s for k in ["forward", "striker", "winger", "attacker"]):
        return "FW"
    if "midfield" in s:
        return "MF"
    return None


def parse_infobox(wikitext):
    if "infobox football biography" not in wikitext.lower():
        return None
    fields = {}
    for line in wikitext.splitlines():
        m = re.match(r"^\s*\|\s*([a-zA-Z0-9_]+)\s*=\s*(.*)$", line)
        if m:
            fields[m.group(1).lower()] = m.group(2).strip()

    # 現代サッカー選手の傾向を学ぶため 1980〜2007年生まれに絞る
    braw = fields.get("birth_date", "")
    bm = re.search(r"(19\d{2}|20\d{2})", braw)
    if not bm:
        return None
    birth_year = int(bm.group(1))
    if birth_year < 1980 or birth_year > 2007:
        return None

    pos = parse_position(fields.get("position", ""))
    if not pos:
        return None

    # ユース歴（youth_clubs1..N / youthclubs1..N 両対応）
    youth_clubs = []
    has_univ_in_youth = False
    for idx in range(1, 15):
        yc = fields.get(f"youth_clubs{idx}") or fields.get(f"youthclubs{idx}", "")
        if yc:
            cleaned = clean_wiki_value(yc)
            if cleaned:
                youth_clubs.append(cleaned)
                if re.search(r"\b(university|college)\b", cleaned, re.I):
                    has_univ_in_youth = True

    # 大学歴（college1..5）
    has_college = has_univ_in_youth or any(fields.get(f"college{i}", "").strip() for i in range(1, 6))

    # シニア歴（years1..25, clubs1..25, caps1..25）
    senior_stints = []
    for idx in range(1, 25):
        yraw = fields.get(f"years{idx}", "")
        craw = fields.get(f"clubs{idx}", "")
        if not yraw or not craw:
            continue
        y1, y2 = parse_year_range(yraw)
        if not y1:
            continue
        is_loan = ("→" in craw) or ("loan" in craw.lower())
        club_clean = clean_wiki_value(craw)
        caps_raw = fields.get(f"caps{idx}", "")
        cm = re.search(r"(\d+)", caps_raw)
        caps = int(cm.group(1)) if cm else None
        senior_stints.append({
            "y1": y1,
            "y2": y2,
            "club": club_clean,
            "club_norm": normalize_club_token(craw),
            "is_loan": is_loan,
            "caps": caps,
        })

    if not senior_stints:
        return None

    first_stint = senior_stints[0]
    debut_age = first_stint["y1"] - birth_year
    if debut_age < 15 or debut_age > 25:
        return None

    # デビュー経路分類
    if has_college and debut_age >= 20:
        pathway = "university"
    elif youth_clubs:
        first_norm = first_stint["club_norm"]
        youth_norms = [normalize_club_token(yc) for yc in youth_clubs]
        matched_academy = False
        if first_norm and len(first_norm) >= 3:
            for yn in youth_norms:
                if yn and len(yn) >= 3 and (first_norm in yn or yn in first_norm):
                    matched_academy = True
                    break
        pathway = "academy_promotion" if matched_academy else "youth_poach"
    else:
        pathway = "lower_amateur"

    debut_caps_per_year = None
    if first_stint["caps"] is not None:
        span = max(1, (first_stint["y2"] - first_stint["y1"]) if first_stint["y2"] > first_stint["y1"] else 1)
        debut_caps_per_year = first_stint["caps"] / span

    loan_stints = sum(1 for st in senior_stints if st["is_loan"])
    return {
        "pos": pos,
        "debut_age": debut_age,
        "pathway": pathway,
        "debut_caps_per_year": debut_caps_per_year,
        "loan_stints": loan_stints,
    }


def normalize_dist(counter, keys, smoothing=0.5):
    total = sum(counter.get(k, 0) + smoothing for k in keys)
    if total <= 0:
        eq = round(1.0 / len(keys), 4)
        return {str(k): eq for k in keys}
    out = {}
    acc = 0.0
    for idx, k in enumerate(keys):
        if idx == len(keys) - 1:
            val = round(max(0.0, 1.0 - acc), 4)
        else:
            val = round((counter.get(k, 0) + smoothing) / total, 4)
            acc += val
        out[str(k)] = val
    return out


def main():
    print("=== Wikipedia API から選手インフォボックスを収集開始 ===", flush=True)
    seen_titles = set()
    records = []

    for region, cat, pref in CATEGORY_SOURCES:
        page_map = fetch_category_infoboxes(cat, start_prefix=pref, limit=50)
        parsed_cnt = 0
        for title, wikitext in page_map.items():
            if title in seen_titles:
                continue
            seen_titles.add(title)
            parsed = parse_infobox(wikitext)
            if parsed:
                parsed["region"] = region
                records.append(parsed)
                parsed_cnt += 1
        print(f"  [{region:13s}] {cat} ({pref}): 取得{len(page_map)}件 → 有効{parsed_cnt}名", flush=True)
        time.sleep(0.9)

    print(f"\n総取得ページ数: {len(seen_titles)}件 / 有効学習サンプル数: {len(records)}名", flush=True)
    if len(records) < 100:
        raise RuntimeError(f"有効サンプル数が少なすぎます: {len(records)}")

    age_keys = list(range(16, 25))
    pathway_keys = ["academy_promotion", "youth_poach", "university", "lower_amateur"]

    region_age = defaultdict(Counter)
    pos_age = defaultdict(Counter)
    region_pathway = defaultdict(Counter)
    pos_pathway = defaultdict(Counter)
    overall_age = Counter()
    overall_pathway = Counter()
    debut_caps_buckets = Counter()
    loan_experience_count = 0
    region_counts = Counter()
    pos_counts = Counter()

    for rec in records:
        reg = rec["region"]
        pos = rec["pos"]
        age_clamped = max(16, min(24, rec["debut_age"]))
        pw = rec["pathway"]

        region_counts[reg] += 1
        pos_counts[pos] += 1
        region_age[reg][age_clamped] += 1
        pos_age[pos][age_clamped] += 1
        overall_age[age_clamped] += 1
        region_pathway[reg][pw] += 1
        pos_pathway[pos][pw] += 1
        overall_pathway[pw] += 1

        if rec["loan_stints"] > 0:
            loan_experience_count += 1
        if rec["debut_caps_per_year"] is not None:
            c = rec["debut_caps_per_year"]
            if c <= 8:
                debut_caps_buckets["bench_start"] += 1
            elif c <= 20:
                debut_caps_buckets["rotation_start"] += 1
            else:
                debut_caps_buckets["regular_start"] += 1

    model = {
        "meta": {
            "source": "Wikipedia Infobox football biography (anonymized aggregate statistics)",
            "sampleSize": len(records),
            "regionSampleCounts": dict(region_counts),
            "positionSampleCounts": dict(pos_counts),
            "loanExperienceRatio": round(loan_experience_count / len(records), 4),
        },
        "debutAgeOverall": normalize_dist(overall_age, age_keys, smoothing=0.5),
        "debutAgeByRegion": {
            reg: normalize_dist(region_age[reg], age_keys, smoothing=0.5)
            for reg in ["europe", "south_america", "east_asia", "north_america", "africa"]
        },
        "debutAgeByPosition": {
            pos: normalize_dist(pos_age[pos], age_keys, smoothing=0.5)
            for pos in ["GK", "DF", "MF", "FW"]
        },
        "pathwayOverall": normalize_dist(overall_pathway, pathway_keys, smoothing=0.5),
        "pathwayByRegion": {
            reg: normalize_dist(region_pathway[reg], pathway_keys, smoothing=0.5)
            for reg in ["europe", "south_america", "east_asia", "north_america", "africa"]
        },
        "pathwayByPosition": {
            pos: normalize_dist(pos_pathway[pos], pathway_keys, smoothing=0.5)
            for pos in ["GK", "DF", "MF", "FW"]
        },
        "debutSeasonAppsProfile": normalize_dist(
            debut_caps_buckets, ["bench_start", "rotation_start", "regular_start"], smoothing=0.5
        ),
    }

    out_path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "career_patterns.js")
    js_content = (
        "// Auto-generated by scripts/learn_career_patterns.py\n"
        "// Statistical career model learned from anonymized public football biography distributions.\n"
        f"const CAREER_PATTERN_MODEL = {json.dumps(model, ensure_ascii=False, indent=2)};\n"
    )
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(js_content)

    print(f"\n出力完了: {out_path}", flush=True)
    print("--- 学習サマリー ---", flush=True)
    print("地域別サンプル数:", dict(region_counts), flush=True)
    print("ポジション別サンプル数:", dict(pos_counts), flush=True)
    print("全体デビュー年齢分布:", model["debutAgeOverall"], flush=True)
    print("ポジション別デビュー年齢(16-22):", {k: {a: v[str(a)] for a in range(16, 23)} for k, v in model["debutAgeByPosition"].items()}, flush=True)
    print("地域別デビュー経路:", flush=True)
    for reg, dist in model["pathwayByRegion"].items():
        print(f"  {reg:14s}: {dist}", flush=True)
    print("デビュー初年度出場プロフィール:", model["debutSeasonAppsProfile"], flush=True)


if __name__ == "__main__":
    main()
