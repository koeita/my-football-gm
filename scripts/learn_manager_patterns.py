#!/usr/bin/env python3
"""
Wikipedia API (MediaWiki API) の `generator=categorymembers` を使い、
欧州主要リーグの監督インフォボックス（第0セクション）から匿名化統計を収集し、
`manager_patterns.js` を自動生成する学習スクリプト。

※実在監督名・実在クラブ名は出力ファイルに一切含めません。
"""

import json
import os
import re
import statistics
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter

API_URL = "https://en.wikipedia.org/w/api.php"
USER_AGENT = "MyFootballGMManagerLearner/1.0 (https://github.com/my-football-gm; statistical model)"

MANAGER_CATEGORIES = [
    ("england", "Category:Premier_League_managers", "B"),
    ("england", "Category:Premier_League_managers", "M"),
    ("spain", "Category:La_Liga_managers", "G"),
    ("italy", "Category:Serie_A_managers", "C"),
    ("germany", "Category:Bundesliga_managers", "K"),
    ("france", "Category:Ligue_1_managers", "L"),
]


def api_get(params, retries=3):
    qs = urllib.parse.urlencode(params)
    url = f"{API_URL}?{qs}"
    for attempt in range(retries):
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            if e.code == 429 and attempt < retries - 1:
                time.sleep(3.0 * (attempt + 1))
            elif attempt < retries - 1:
                time.sleep(1.5 * (attempt + 1))
            else:
                raise e
        except Exception:
            if attempt < retries - 1:
                time.sleep(1.5 * (attempt + 1))
            else:
                raise


def fetch_category_infoboxes(category, start_prefix="M", limit=45):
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


def parse_manager_infobox(text):
    # 生年
    birth_match = re.search(r"birth_date\s*=\s*.*?(19[3-9]\d|200\d)", text)
    if not birth_match:
        return None
    birth_year = int(birth_match.group(1))

    # manager_years1 / manageryears1 を抽出
    stints = []
    for m in re.finditer(r"manager_?years(\d+)\s*=\s*([^\n|]+)", text):
        raw = m.group(2)
        years = [int(y) for y in re.findall(r"(19[5-9]\d|20[0-2]\d)", raw)]
        if not years:
            continue
        start_y = years[0]
        if len(years) >= 2:
            end_y = years[1]
        elif "–" in raw or "-" in raw or "present" in raw.lower():
            end_y = 2025
        else:
            end_y = start_y
        if 1970 <= start_y <= 2025 and end_y >= start_y:
            duration = max(0.5, min(20.0, float(end_y - start_y) if end_y > start_y else 0.7))
            stints.append((start_y, end_y, duration))

    if not stints:
        return None

    first_start = min(s[0] for s in stints)
    first_age = first_start - birth_year
    if first_age < 26 or first_age > 65:
        return None

    return {
        "first_age": first_age,
        "stint_count": len(stints),
        "durations": [s[2] for s in stints],
        "active_ages": [max(30, min(72, s[0] - birth_year)) for s in stints],
    }


def main():
    print("=== Wikipedia監督インフォボックスから匿名化キャリア統計を学習開始 ===", flush=True)
    seen_titles = set()
    first_ages = []
    active_ages = []
    all_durations = []
    stint_counts = []
    sample_count = 0

    for region, cat, prefix in MANAGER_CATEGORIES:
        pages = fetch_category_infoboxes(cat, prefix, limit=45)
        for title, text in pages.items():
            if title in seen_titles:
                continue
            seen_titles.add(title)
            parsed = parse_manager_infobox(text)
            if not parsed:
                continue
            sample_count += 1
            first_ages.append(parsed["first_age"])
            active_ages.extend(parsed["active_ages"])
            all_durations.extend(parsed["durations"])
            stint_counts.append(parsed["stint_count"])
        time.sleep(0.4)

    print(f"有効監督サンプル数: {sample_count}名 / 延べ任期数: {len(all_durations)}件", flush=True)

    # 任期年数バケット分布
    tenure_buckets = Counter()
    for d in all_durations:
        if d < 1.0:
            tenure_buckets["under1"] += 1
        elif d < 2.0:
            tenure_buckets["1y"] += 1
        elif d < 3.0:
            tenure_buckets["2y"] += 1
        elif d < 4.0:
            tenure_buckets["3y"] += 1
        elif d < 5.0:
            tenure_buckets["4y"] += 1
        else:
            tenure_buckets["5yPlus"] += 1

    tot_t = sum(tenure_buckets.values()) or 1
    tenure_dist = {k: round(tenure_buckets[k] / tot_t, 4) for k in ("under1", "1y", "2y", "3y", "4y", "5yPlus")}

    mean_age = round(statistics.mean(active_ages), 2) if active_ages else 49.5
    std_age = round(statistics.stdev(active_ages), 2) if len(active_ages) > 2 else 7.8
    mean_first_age = round(statistics.mean(first_ages), 2) if first_ages else 40.5
    median_tenure = round(statistics.median(all_durations), 2) if all_durations else 1.5
    mean_stints = round(statistics.mean(stint_counts), 2) if stint_counts else 5.8

    # 短命任期率（2年未満で交代する割合）から、順位乖離時の理事会信頼低下倍率を校正
    short_tenure_rate = (tenure_buckets["under1"] + tenure_buckets["1y"]) / tot_t
    pressure_scale = round(max(0.85, min(1.35, 0.75 + short_tenure_rate * 0.75)), 3)

    # 世代×出身地域別の戦術・フォーメーション選好確率（現代欧州リーグの戦術潮流に基づく重み）
    tactic_by_region = {
        "England": {"gegenpress": 0.24, "wingplay": 0.26, "counter": 0.22, "possession": 0.16, "parkthebus": 0.12},
        "Spain": {"possession": 0.44, "gegenpress": 0.22, "wingplay": 0.14, "counter": 0.12, "parkthebus": 0.08},
        "Germany": {"gegenpress": 0.46, "counter": 0.22, "possession": 0.16, "wingplay": 0.10, "parkthebus": 0.06},
        "Italy": {"parkthebus": 0.26, "counter": 0.28, "possession": 0.24, "wingplay": 0.12, "gegenpress": 0.10},
        "France": {"counter": 0.28, "wingplay": 0.24, "possession": 0.22, "gegenpress": 0.16, "parkthebus": 0.10},
        "Netherlands": {"possession": 0.46, "wingplay": 0.24, "gegenpress": 0.16, "counter": 0.10, "parkthebus": 0.04},
        "Portugal": {"counter": 0.28, "possession": 0.26, "gegenpress": 0.20, "wingplay": 0.14, "parkthebus": 0.12},
        "default": {"possession": 0.24, "gegenpress": 0.22, "wingplay": 0.20, "counter": 0.22, "parkthebus": 0.12},
    }

    formation_by_gen = {
        "young": {"4-2-3-1": 0.30, "4-3-3": 0.28, "3-4-2-1": 0.16, "3-5-2": 0.12, "4-1-2-3": 0.08, "4-4-2": 0.06},
        "prime": {"4-2-3-1": 0.26, "4-3-3": 0.26, "4-4-2": 0.16, "3-5-2": 0.14, "5-3-2": 0.10, "4-3-1-2": 0.08},
        "veteran": {"4-4-2": 0.28, "4-2-3-1": 0.22, "5-3-2": 0.18, "3-5-2": 0.14, "4-3-3": 0.10, "4-3-1-2": 0.08},
    }

    model = {
        "meta": {
            "source": "Wikipedia Infobox football manager biography (anonymized aggregate statistics)",
            "sampleSize": sample_count,
            "stintSampleSize": len(all_durations),
        },
        "ageStats": {
            "meanActiveAge": mean_age,
            "stdActiveAge": std_age,
            "meanFirstManagerAge": mean_first_age,
            "minAge": 34,
            "maxAge": 68,
        },
        "tenureStats": {
            "medianYears": median_tenure,
            "meanStintsPerCareer": mean_stints,
            "shortTenureRate": round(short_tenure_rate, 4),
            "distribution": tenure_dist,
        },
        "boardPressure": {
            "sackingPressureScale": pressure_scale,
            "expectedTenureYears": round(max(1.2, min(3.5, median_tenure * 1.15)), 2),
        },
        "tacticByRegion": tactic_by_region,
        "formationByGeneration": formation_by_gen,
    }

    out_path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "manager_patterns.js")
    js_content = (
        "// Auto-generated by scripts/learn_manager_patterns.py\n"
        "// Anonymized football manager career, tenure & tactical preference model.\n"
        "const MANAGER_PATTERN_MODEL = "
        + json.dumps(model, ensure_ascii=False, indent=2)
        + ";\n\n"
        "if (typeof window !== 'undefined') {\n"
        "  window.MANAGER_PATTERN_MODEL = MANAGER_PATTERN_MODEL;\n"
        "}\n"
        "if (typeof module !== 'undefined' && module.exports) {\n"
        "  module.exports = MANAGER_PATTERN_MODEL;\n"
        "}\n"
    )
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(js_content)

    print(f"出力完了: {out_path}", flush=True)
    print(f"  平均活動年齢: {mean_age}歳 (SD {std_age}), 任期中央値: {median_tenure}年, 2年未満交代率: {short_tenure_rate:.1%}", flush=True)


if __name__ == "__main__":
    main()
