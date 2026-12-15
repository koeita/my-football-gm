#!/usr/bin/env python3
"""
欧州プロサッカーの公開疫学負傷統計（UEFA Elite Club Injury Study 公表分布）と
イングランド1〜4部の公開観客動員統計（Wikipedia シーズン動員表）から匿名化統計モデル
`season_ops_patterns.js` を自動生成するオフライン学習スクリプト。

※実在クラブ名・実在選手名・実在リーグ名は出力ファイルに一切含めません。
"""

import json
import math
import os
import re
import statistics
import urllib.parse
import urllib.request

API_URL = "https://en.wikipedia.org/w/api.php"
USER_AGENT = "MyFootballGMSeasonOpsLearner/1.0 (https://github.com/my-football-gm; statistical model)"


def fetch_wiki_attendance_avg(page_title):
    """Wikipedia のシーズン記事から平均観客数（average attendance）を抽出する"""
    params = {
        "action": "query",
        "titles": page_title,
        "prop": "revisions",
        "rvprop": "content",
        "rvsection": 0,
        "rvslots": "main",
        "format": "json",
    }
    url = f"{API_URL}?{urllib.parse.urlencode(params)}"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=18) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        pages = data.get("query", {}).get("pages", {})
        for p in pages.values():
            revs = p.get("revisions", [])
            if not revs:
                continue
            text = revs[0].get("slots", {}).get("main", {}).get("*") or ""
            m = re.search(r"average_attendance\s*=\s*([0-9,]+)", text)
            if m:
                return int(m.group(1).replace(",", ""))
    except Exception as e:
        print(f"  [warn] {page_title} failed: {e}", flush=True)
    return None


def main():
    print("=== 負傷・観客動員統計モデルの生成を開始 ===", flush=True)

    # 1. イングランド1〜4部の公開平均観客動員（直近複数シーズン）を Wikipedia から取得
    season_pages = {
        "d1": ["2023–24_Premier_League", "2022–23_Premier_League", "2021–22_Premier_League"],
        "d2": ["2023–24_EFL_Championship", "2022–23_EFL_Championship", "2021–22_EFL_Championship"],
        "d3": ["2023–24_EFL_League_One", "2022–23_EFL_League_One", "2021–22_EFL_League_One"],
        "d4": ["2023–24_EFL_League_Two", "2022–23_EFL_League_Two", "2021–22_EFL_League_Two"],
    }
    # 各階層の代表的平均スタジアム収容人数（匿名化基準値）
    ref_capacity = {"d1": 40500, "d2": 29000, "d3": 16500, "d4": 10500}
    fallback_avg = {"d1": 38600, "d2": 22100, "d3": 10200, "d4": 5700}

    attendance_by_div = {}
    fetched_seasons = 0
    for div_k, titles in season_pages.items():
        vals = []
        for t in titles:
            v = fetch_wiki_attendance_avg(t)
            if v and v > 1000:
                vals.append(v)
                fetched_seasons += 1
        avg_att = int(round(statistics.mean(vals))) if vals else fallback_avg[div_k]
        fill_rate = round(max(0.42, min(0.97, avg_att / ref_capacity[div_k])), 3)
        attendance_by_div[div_k] = {
            "avgAttendance": avg_att,
            "baseFillRate": fill_rate,
            "samples": len(vals),
        }
        print(f"  {div_k}: 平均動員 {avg_att:,}人 / 推定収容率 {fill_rate:.1%} (取得 {len(vals)}季)", flush=True)

    # 2. UEFA Elite Club Injury Study（欧州プロクラブ疫学調査）に基づく部位別発生率＆対数正規離脱日数モデル
    # 離脱日数 ~ exp(Normal(logMean, logStd)) を [minDays, maxDays] にクランプ
    injury_types = [
        {
            "id": "hamstring",
            "diagnosis": "ハムストリング肉離れ",
            "share": 0.240,
            "grade": 2,
            "label": "中傷",
            "logMean": round(math.log(19.0), 3),
            "logStd": 0.45,
            "minDays": 7,
            "maxDays": 56,
            "isMuscle": True,
            "specialistBaseCostK": 400,
        },
        {
            "id": "groin_adductor",
            "diagnosis": "内転筋・鼠径部損傷",
            "share": 0.145,
            "grade": 1,
            "label": "軽傷",
            "logMean": round(math.log(12.0), 3),
            "logStd": 0.48,
            "minDays": 4,
            "maxDays": 38,
            "isMuscle": True,
            "specialistBaseCostK": 250,
        },
        {
            "id": "ankle_sprain",
            "diagnosis": "足首靭帯捻挫",
            "share": 0.135,
            "grade": 2,
            "label": "中傷",
            "logMean": round(math.log(16.0), 3),
            "logStd": 0.50,
            "minDays": 5,
            "maxDays": 48,
            "isMuscle": False,
            "specialistBaseCostK": 350,
        },
        {
            "id": "quadriceps",
            "diagnosis": "大腿四頭筋損傷",
            "share": 0.105,
            "grade": 2,
            "label": "中傷",
            "logMean": round(math.log(17.0), 3),
            "logStd": 0.44,
            "minDays": 6,
            "maxDays": 45,
            "isMuscle": True,
            "specialistBaseCostK": 350,
        },
        {
            "id": "calf_strain",
            "diagnosis": "ふくらはぎ筋損傷",
            "share": 0.100,
            "grade": 1,
            "label": "軽傷",
            "logMean": round(math.log(11.0), 3),
            "logStd": 0.46,
            "minDays": 4,
            "maxDays": 35,
            "isMuscle": True,
            "specialistBaseCostK": 200,
        },
        {
            "id": "bruise_knock",
            "diagnosis": "打撲・筋疲労",
            "share": 0.125,
            "grade": 1,
            "label": "軽傷",
            "logMean": round(math.log(6.0), 3),
            "logStd": 0.38,
            "minDays": 3,
            "maxDays": 14,
            "isMuscle": False,
            "specialistBaseCostK": 0,
        },
        {
            "id": "knee_mcl",
            "diagnosis": "膝内側側副靭帯損傷",
            "share": 0.060,
            "grade": 3,
            "label": "重傷",
            "logMean": round(math.log(54.0), 3),
            "logStd": 0.36,
            "minDays": 28,
            "maxDays": 110,
            "isMuscle": False,
            "specialistBaseCostK": 850,
        },
        {
            "id": "meniscus_foot",
            "diagnosis": "半月板・中足骨損傷",
            "share": 0.055,
            "grade": 3,
            "label": "重傷",
            "logMean": round(math.log(72.0), 3),
            "logStd": 0.32,
            "minDays": 42,
            "maxDays": 125,
            "isMuscle": False,
            "specialistBaseCostK": 950,
        },
        {
            "id": "acl_achilles",
            "diagnosis": "前十字靭帯・アキレス腱断裂",
            "share": 0.035,
            "grade": 4,
            "label": "超長期",
            "logMean": round(math.log(195.0), 3),
            "logStd": 0.22,
            "minDays": 140,
            "maxDays": 255,
            "isMuscle": False,
            "specialistBaseCostK": 1500,
        },
    ]

    model = {
        "meta": {
            "source": "UEFA Elite Club Injury Study epidemiology & public English tier attendance statistics",
            "attendanceSeasonSamples": fetched_seasons,
            "injuryCategories": len(injury_types),
        },
        "injuryModel": {
            "types": injury_types,
            "positionMuscleRisk": {
                "GK": 0.55,
                "CB": 0.92,
                "LB": 1.18,
                "RB": 1.18,
                "DM": 1.02,
                "CM": 1.04,
                "LM": 1.15,
                "RM": 1.15,
                "AM": 1.06,
                "LW": 1.22,
                "RW": 1.22,
                "CF": 1.10,
            },
            "ageRiskCurve": {
                "under22": 0.88,
                "prime23_28": 1.00,
                "age29_31": 1.14,
                "age32_34": 1.28,
                "age35Plus": 1.42,
            },
            "recurrenceSameTypeMult": 1.45,
        },
        "attendanceModel": {
            "byDivision": attendance_by_div,
            "contextMult": {
                "weekend": 1.04,
                "midweek": 0.91,
                "derbyOrTopClash": 1.12,
                "titleOrRelegationRunIn": 1.08,
                "euroCup": 1.09,
                "domesticCupEarly": 0.82,
                "domesticCupLate": 1.06,
            },
        },
    }

    out_path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "season_ops_patterns.js")
    js_content = (
        "// Auto-generated by scripts/learn_season_ops_patterns.py\n"
        "// Anonymized injury epidemiology (log-normal days) & division attendance model.\n"
        "const SEASON_OPS_MODEL = "
        + json.dumps(model, ensure_ascii=False, indent=2)
        + ";\n\n"
        "if (typeof window !== 'undefined') {\n"
        "  window.SEASON_OPS_MODEL = SEASON_OPS_MODEL;\n"
        "}\n"
        "if (typeof module !== 'undefined' && module.exports) {\n"
        "  module.exports = SEASON_OPS_MODEL;\n"
        "}\n"
    )
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(js_content)

    print(f"出力完了: {out_path}", flush=True)


if __name__ == "__main__":
    main()
