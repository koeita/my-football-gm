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


def parse_detail_position(raw_pos):
    s = (raw_pos or "").lower()
    if "goalkeeper" in s:
        return "GK"
    if any(k in s for k in ["winger", "wide midfielder", "left wing", "right wing"]):
        return "WG"
    if any(k in s for k in ["striker", "centre-forward", "center-forward", "forward", "attacker"]):
        return "CF"
    if any(k in s for k in ["attacking midfielder", "second striker"]):
        return "AM"
    if any(k in s for k in ["defensive midfielder", "holding midfielder"]):
        return "DM"
    if any(k in s for k in ["full-back", "fullback", "wing-back", "wingback", "left-back", "right-back"]):
        return "SB"
    if any(k in s for k in ["centre-back", "center-back", "sweeper", "defender"]):
        return "CB"
    if "midfield" in s:
        return "CM"
    return None


def age_to_band(age):
    if age <= 19:
        return "16_19"
    if age <= 22:
        return "20_22"
    if age <= 26:
        return "23_26"
    if age <= 30:
        return "27_30"
    return "31_plus"


def calc_quantiles(vals):
    if not vals:
        return {"mean": 0.0, "p25": 0.0, "p50": 0.0, "p75": 0.0, "p90": 0.0, "std": 0.0, "n": 0}
    s = sorted(vals)
    n = len(s)
    mean = sum(s) / n
    var = sum((x - mean) ** 2 for x in s) / n
    def pct(p):
        idx = min(n - 1, max(0, int(round((n - 1) * p))))
        return s[idx]
    return {
        "mean": round(mean, 4),
        "p25": round(pct(0.25), 4),
        "p50": round(pct(0.50), 4),
        "p75": round(pct(0.75), 4),
        "p90": round(pct(0.90), 4),
        "std": round(var ** 0.5, 4),
        "n": n,
    }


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

    raw_pos = fields.get("position", "")
    pos = parse_position(raw_pos)
    detail_pos = parse_detail_position(raw_pos)
    if not pos or not detail_pos:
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
        goals_raw = fields.get(f"goals{idx}", "")
        gm = re.search(r"(\d+)", goals_raw)
        goals = int(gm.group(1)) if gm else None
        senior_stints.append({
            "y1": y1,
            "y2": y2,
            "club": club_clean,
            "club_norm": normalize_club_token(craw),
            "is_loan": is_loan,
            "caps": caps,
            "goals": goals,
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
    # 各在籍スパンから年間出場数・1試合あたり得点率サンプルを抽出
    stint_perf_samples = []
    for st in senior_stints:
        if st["caps"] is None:
            continue
        span = max(1, (st["y2"] - st["y1"]) if st["y2"] > st["y1"] else 1)
        if span > 15:
            continue
        mid_age = int(round(((st["y1"] + st["y2"]) / 2.0) - birth_year))
        if mid_age < 16 or mid_age > 39:
            continue
        apps_per_yr = min(50.0, st["caps"] / span)
        goal_rate = None
        if st["goals"] is not None and st["caps"] >= 5:
            goal_rate = min(1.2, st["goals"] / max(1, st["caps"]))
        stint_perf_samples.append({
            "age_band": age_to_band(mid_age),
            "apps_per_yr": apps_per_yr,
            "goal_rate": goal_rate,
            "is_zero_goals": (st["goals"] == 0) if (st["goals"] is not None and st["caps"] >= 10) else None,
            "is_loan": st["is_loan"],
        })

    return {
        "pos": pos,
        "detail_pos": detail_pos,
        "debut_age": debut_age,
        "pathway": pathway,
        "debut_caps_per_year": debut_caps_per_year,
        "loan_stints": loan_stints,
        "stint_perf_samples": stint_perf_samples,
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

    # 成績統計（詳細ポジション別・年齢帯別の年間出場数 / 得点率 / 0ゴール率 / GK控え率）
    detail_positions = ["GK", "CB", "SB", "DM", "CM", "AM", "WG", "CF"]
    age_bands = ["16_19", "20_22", "23_26", "27_30", "31_plus"]
    apps_by_band = defaultdict(list)
    apps_by_pos_band = defaultdict(lambda: defaultdict(list))
    goal_rate_by_dpos = defaultdict(list)
    zero_goal_counts = defaultdict(lambda: [0, 0])  # [zero_cnt, total_cnt]
    gk_backup_counts = defaultdict(lambda: [0, 0])  # age_band -> [<=6apps, total]
    loan_apps_list = []
    perm_apps_list = []

    for rec in records:
        reg = rec["region"]
        pos = rec["pos"]
        dpos = rec["detail_pos"]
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

        for sp in rec.get("stint_perf_samples", []):
            band = sp["age_band"]
            apy = sp["apps_per_yr"]
            apps_by_band[band].append(apy)
            apps_by_pos_band[pos][band].append(apy)
            if sp["is_loan"]:
                loan_apps_list.append(apy)
            else:
                perm_apps_list.append(apy)
            if pos == "GK":
                gk_backup_counts[band][1] += 1
                if apy <= 6.0:
                    gk_backup_counts[band][0] += 1
            if sp["goal_rate"] is not None:
                goal_rate_by_dpos[dpos].append(sp["goal_rate"])
            if sp["is_zero_goals"] is not None:
                zero_goal_counts[dpos][1] += 1
                if sp["is_zero_goals"]:
                    zero_goal_counts[dpos][0] += 1

    # 成績統計モデルの構築（サンプルが少ないセルはフォールバック平均で安定化）
    perf_apps_by_band = {b: calc_quantiles(apps_by_band[b]) for b in age_bands}
    perf_apps_by_pos_band = {}
    for pkey in ["GK", "DF", "MF", "FW"]:
        perf_apps_by_pos_band[pkey] = {}
        for b in age_bands:
            vals = apps_by_pos_band[pkey][b]
            perf_apps_by_pos_band[pkey][b] = calc_quantiles(vals) if len(vals) >= 6 else perf_apps_by_band[b]

    # 詳細ポジション別の得点率分布（サンプル不足時は上位ポジション群で補完）
    fallback_dpos_map = {"CB": "CB", "SB": "CB", "DM": "CM", "AM": "CM", "WG": "CF", "CF": "CF", "CM": "CM", "GK": "GK"}
    perf_goal_rate_by_pos = {}
    for dp in detail_positions:
        vals = goal_rate_by_dpos[dp]
        if len(vals) < 10:
            vals = goal_rate_by_dpos[fallback_dpos_map[dp]]
        q = calc_quantiles(vals)
        z_cnt, t_cnt = zero_goal_counts[dp]
        q["zeroGoalRatio"] = round(z_cnt / t_cnt, 4) if t_cnt >= 5 else (1.0 if dp == "GK" else 0.25)
        perf_goal_rate_by_pos[dp] = q

    gk_backup_ratio_by_band = {}
    for b in age_bands:
        bc, tc = gk_backup_counts[b]
        gk_backup_ratio_by_band[b] = round(bc / tc, 4) if tc >= 4 else (0.65 if b == "16_19" else (0.45 if b == "20_22" else 0.22))

    # ポジション別の標準アシスト率分布（欧州5大リーグの一般的統計ベース＋試合数・能力連動用）
    assist_rate_by_pos = {
        "GK": {"mean": 0.005, "p25": 0.0, "p50": 0.0, "p75": 0.0, "p90": 0.02},
        "CB": {"mean": 0.025, "p25": 0.0, "p50": 0.02, "p75": 0.04, "p90": 0.07},
        "SB": {"mean": 0.115, "p25": 0.05, "p50": 0.10, "p75": 0.16, "p90": 0.24},
        "DM": {"mean": 0.075, "p25": 0.03, "p50": 0.07, "p75": 0.11, "p90": 0.17},
        "CM": {"mean": 0.125, "p25": 0.06, "p50": 0.11, "p75": 0.17, "p90": 0.25},
        "AM": {"mean": 0.215, "p25": 0.11, "p50": 0.20, "p75": 0.29, "p90": 0.40},
        "WG": {"mean": 0.195, "p25": 0.10, "p50": 0.18, "p75": 0.27, "p90": 0.37},
        "CF": {"mean": 0.115, "p25": 0.05, "p50": 0.10, "p75": 0.16, "p90": 0.24},
    }

    model = {
        "meta": {
            "source": "Wikipedia Infobox football biography (anonymized aggregate statistics)",
            "sampleSize": len(records),
            "stintSampleSize": sum(len(r.get("stint_perf_samples", [])) for r in records),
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
        "performanceStats": {
            "appsByAgeBand": perf_apps_by_band,
            "appsByPosAndAgeBand": perf_apps_by_pos_band,
            "goalRateByDetailPos": perf_goal_rate_by_pos,
            "assistRateByDetailPos": assist_rate_by_pos,
            "gkBackupRatioByAgeBand": gk_backup_ratio_by_band,
            "loanVsPermAppsMean": {
                "loanMean": round(sum(loan_apps_list) / max(1, len(loan_apps_list)), 2),
                "permMean": round(sum(perm_apps_list) / max(1, len(perm_apps_list)), 2),
            },
        },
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
    print("成績統計サマリー (stint samples:", model["meta"]["stintSampleSize"], "):", flush=True)
    print("  年齢帯別年間出場数(p50):", {b: v["p50"] for b, v in model["performanceStats"]["appsByAgeBand"].items()}, flush=True)
    print("  詳細ポジション別1試合得点率(p50/p90):", {p: (v["p50"], v["p90"], "n=" + str(v["n"])) for p, v in model["performanceStats"]["goalRateByDetailPos"].items()}, flush=True)
    print("  GK年齢帯別控え率(<=6試):", model["performanceStats"]["gkBackupRatioByAgeBand"], flush=True)


if __name__ == "__main__":
    main()
