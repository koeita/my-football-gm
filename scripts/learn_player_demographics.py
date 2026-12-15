#!/usr/bin/env python3
"""
公開サッカー選手データセット（約1.9万人規模のオープンCSV）から、
匿名化された選手プロフィール・週給・ディビジョン別国籍・ポジション別年齢カーブ統計モデル
`player_demographics_patterns.js` を自動生成するオフライン学習スクリプト。

※実在選手名・実在クラブ名・実在リーグ名は出力ファイルに一切含めません。
"""

import csv
import io
import json
import math
import os
import statistics
import urllib.request
from collections import Counter, defaultdict

CSV_URL = "https://raw.githubusercontent.com/dylanpointis/Fifa22PlayersAPI/master/FootballPlayersAPI/FootballPlayersAPI/Data/players_22.csv"
USER_AGENT = "MyFootballGMDemographicsLearner/1.0"
# EUR -> GBP(0.85) × 近年の欧州給与相場補正(1.08) -> £k/週 単位
EUR_WAGE_TO_GBP_K = (0.85 * 1.08) / 1000.0

VALID_POS = ["GK", "CB", "LB", "RB", "DM", "CM", "LM", "RM", "AM", "LW", "RW", "CF"]


def normalize_pos(raw):
    t = (raw or "").strip().upper()
    if t == "GK":
        return "GK"
    if t == "CB":
        return "CB"
    if t in ("LB", "LWB"):
        return "LB"
    if t in ("RB", "RWB"):
        return "RB"
    if t in ("CDM", "DM"):
        return "DM"
    if t == "CM":
        return "CM"
    if t == "LM":
        return "LM"
    if t == "RM":
        return "RM"
    if t in ("CAM", "AM"):
        return "AM"
    if t == "LW":
        return "LW"
    if t == "RW":
        return "RW"
    if t in ("ST", "CF"):
        return "CF"
    return None


def map_english_div(league_name):
    s = (league_name or "").strip().lower()
    if "premier league" in s and "english" in s:
        return "d1"
    if "championship" in s and "english" in s:
        return "d2"
    if "league one" in s and "english" in s:
        return "d3"
    if "league two" in s and "english" in s:
        return "d4"
    return None


def normalize_nationality(nat):
    n = (nat or "").strip()
    mapping = {
        "England": "England",
        "France": "France",
        "Spain": "Spain",
        "Germany": "Germany",
        "Italy": "Italy",
        "Netherlands": "Netherlands",
        "Portugal": "Portugal",
        "Brazil": "Brazil",
        "Argentina": "Argentina",
        "Belgium": "Belgium",
        "Croatia": "Croatia",
        "Japan": "Japan",
        "Korea Republic": "South Korea",
        "United States": "USA",
        "Uruguay": "Uruguay",
        "Colombia": "Colombia",
        "Denmark": "Denmark",
        "Sweden": "Sweden",
        "Norway": "Norway",
        "Switzerland": "Switzerland",
        "Austria": "Austria",
        "Poland": "Poland",
        "Scotland": "Scotland",
        "Wales": "Wales",
        "Republic of Ireland": "Ireland",
        "Northern Ireland": "Northern Ireland",
        "Senegal": "Senegal",
        "Nigeria": "Nigeria",
        "Morocco": "Morocco",
        "Egypt": "Egypt",
        "Ghana": "Ghana",
        "Cameroon": "Cameroon",
        "Ivory Coast": "Ivory Coast",
        "Côte d'Ivoire": "Ivory Coast",
        "Mexico": "Mexico",
        "Serbia": "Serbia",
        "Ukraine": "Ukraine",
        "Turkey": "Turkey",
        "Greece": "Greece",
        "Czech Republic": "Czech Republic",
        "Australia": "Australia",
        "Canada": "Canada",
    }
    return mapping.get(n, None)


def median_safe(vals, default=0.0):
    return statistics.median(vals) if vals else default


def main():
    print("=== 公開選手CSVからプロフィール・週給・国籍・年齢統計を学習開始 ===", flush=True)
    req = urllib.request.Request(CSV_URL, headers={"User-Agent": USER_AGENT})
    raw_bytes = urllib.request.urlopen(req, timeout=35).read()
    text = raw_bytes.decode("utf-8-sig", errors="ignore")
    reader = csv.DictReader(io.StringIO(text))

    heights_by_pos = defaultdict(list)
    foot_counts_by_pos = defaultdict(Counter)
    multi_pos_count_by_pos = defaultdict(Counter)
    co_pos_counts = defaultdict(Counter)
    ovr_by_pos_age = defaultdict(lambda: defaultdict(list))

    wages_prime_by_ovr = defaultdict(list)
    wages_all_by_ovr = defaultdict(list)
    wage_rows = []
    wages_by_div_ovr = defaultdict(lambda: defaultdict(list))

    div_nat_counts = defaultdict(Counter)
    div_total_counts = Counter()

    valid_samples = 0

    for r in reader:
        try:
            ovr = int(float(r.get("overall") or 0))
            age = int(float(r.get("age") or 0))
            height = int(float(r.get("height_cm") or 0))
            wage_eur = float(r.get("wage_eur") or 0)
            weak_foot = int(float(r.get("weak_foot") or 3))
        except ValueError:
            continue

        raw_positions = [normalize_pos(x) for x in (r.get("player_positions") or "").split(",")]
        positions = []
        for p in raw_positions:
            if p and p not in positions:
                positions.append(p)
        if not positions or ovr < 45 or age < 16 or age > 42:
            continue

        valid_samples += 1
        primary = positions[0]

        # 1. 身長
        if 158 <= height <= 208:
            heights_by_pos[primary].append(height)

        # 2. 利き足（weak_foot == 5 を両足として扱う）
        pref_foot = (r.get("preferred_foot") or "Right").strip()
        if weak_foot >= 5:
            foot_counts_by_pos[primary]["Both"] += 1
        elif pref_foot.lower().startswith("l"):
            foot_counts_by_pos[primary]["Left"] += 1
        else:
            foot_counts_by_pos[primary]["Right"] += 1

        # 3. サブポジション併有
        if primary != "GK":
            cnt_bucket = min(3, len(positions))
            multi_pos_count_by_pos[primary][cnt_bucket] += 1
            for sub in positions[1:]:
                if sub != "GK" and sub != primary:
                    co_pos_counts[primary][sub] += 1

        # 4. ポジション×年齢 OVR（上位リーグ相当 OVR>=64 のプロ帯で年齢分布の偏りを低減）
        if 17 <= age <= 38:
            ovr_by_pos_age[primary][age].append(ovr)

        # 5. 週給
        if wage_eur > 0 and 50 <= ovr <= 95:
            wage_k = wage_eur * EUR_WAGE_TO_GBP_K
            wages_all_by_ovr[ovr].append(wage_k)
            if 25 <= age <= 29:
                wages_prime_by_ovr[ovr].append(wage_k)
            div_key = map_english_div(r.get("league_name", ""))
            wage_rows.append({"ovr": ovr, "age": age, "wage_k": wage_k, "div": div_key})
            if div_key:
                wages_by_div_ovr[div_key][ovr].append(wage_k)

        # 6. イングランド1〜4部の国籍比率
        div_key = map_english_div(r.get("league_name", ""))
        if div_key:
            div_total_counts[div_key] += 1
            nat = normalize_nationality(r.get("nationality_name", ""))
            if nat:
                div_nat_counts[div_key][nat] += 1
            else:
                div_nat_counts[div_key]["_OTHER"] += 1

    print(f"有効サンプル数: {valid_samples:,}名", flush=True)

    # --- 1. 身長統計 ---
    height_by_pos = {}
    for pos in VALID_POS:
        vals = heights_by_pos[pos]
        if len(vals) >= 10:
            mean_v = statistics.mean(vals)
            std_v = statistics.stdev(vals)
            p02 = sorted(vals)[max(0, int(len(vals) * 0.02))]
            p98 = sorted(vals)[min(len(vals) - 1, int(len(vals) * 0.98))]
            height_by_pos[pos] = {
                "mean": round(mean_v, 2),
                "std": round(std_v, 2),
                "min": int(p02),
                "max": int(p98),
                "n": len(vals),
            }

    # --- 2. 利き足比率 ---
    foot_by_pos = {}
    for pos in VALID_POS:
        c = foot_counts_by_pos[pos]
        tot = sum(c.values()) or 1
        foot_by_pos[pos] = {
            "Right": round(c["Right"] / tot, 4),
            "Left": round(c["Left"] / tot, 4),
            "Both": round(c["Both"] / tot, 4),
        }

    # --- 3. サブポジション併有マトリックス ---
    sub_pos_by_pos = {}
    for pos in VALID_POS:
        if pos == "GK":
            continue
        cnt_c = multi_pos_count_by_pos[pos]
        cnt_tot = sum(cnt_c.values()) or 1
        count_dist = {
            "1": round(cnt_c[1] / cnt_tot, 4),
            "2": round(cnt_c[2] / cnt_tot, 4),
            "3": round(cnt_c[3] / cnt_tot, 4),
        }
        co_c = co_pos_counts[pos]
        co_tot = sum(co_c.values()) or 1
        # 上位6ポジションを正規化
        top_items = co_c.most_common(6)
        top_sum = sum(v for _, v in top_items) or 1
        co_probs = {k: round(v / top_sum, 4) for k, v in top_items if v / top_sum >= 0.03}
        sub_pos_by_pos[pos] = {
            "countDist": count_dist,
            "coProb": co_probs,
        }

    # --- 4. ポジション別ピーク年齢＆衰退速度係数 ---
    # 公開データでの「各ポジションにおける高OVR帯（上位25%）選手の年齢中央値」と30歳以上の残存率から
    # ポジション別のピーク年齢と30歳以降の衰退倍率を算出
    age_profile_by_pos = {}
    for pos in VALID_POS:
        all_ages_top = []
        total_30plus = 0
        total_24_29 = 0
        for age, ovrs in ovr_by_pos_age[pos].items():
            if 24 <= age <= 29:
                total_24_29 += len(ovrs)
            elif age >= 30:
                total_30plus += len(ovrs)
            for o in ovrs:
                if o >= 72:
                    all_ages_top.append(age)
        peak_age = round(median_safe(all_ages_top, 26.5), 1)
        longevity_ratio = total_30plus / max(1, total_24_29)
        # longevity_ratio が高いポジション（GK, CB）は衰退が緩やか、低いポジション（LW, RW, LB, RB）は衰退が早い
        decline_mult = round(max(0.65, min(1.30, 1.18 - longevity_ratio * 0.48)), 3)
        age_profile_by_pos[pos] = {
            "peakAge": peak_age,
            "longevityRatio": round(longevity_ratio, 3),
            "declineMult": decline_mult,
        }

    # --- 5. 週給統計モデル ---
    base_wage_by_ovr = {}
    last_w = 1.0
    for ovr in range(50, 95):
        pool = wages_prime_by_ovr[ovr] if len(wages_prime_by_ovr[ovr]) >= 5 else wages_all_by_ovr[ovr]
        if pool:
            med = median_safe(pool, last_w)
            med = max(last_w * 1.03, med) if ovr > 50 else med
            base_wage_by_ovr[str(ovr)] = round(med, 2)
            last_w = med
        else:
            extrap = last_w * 1.10
            base_wage_by_ovr[str(ovr)] = round(extrap, 2)
            last_w = extrap

    wage_age_ratios = defaultdict(list)
    for row in wage_rows:
        ref = base_wage_by_ovr.get(str(row["ovr"]))
        if ref and ref > 0:
            wage_age_ratios[row["age"]].append(row["wage_k"] / ref)

    ref_26_29 = median_safe(
        wage_age_ratios[26] + wage_age_ratios[27] + wage_age_ratios[28] + wage_age_ratios[29],
        1.0,
    ) or 1.0
    wage_age_mult = {}
    for age in range(17, 39):
        vals = wage_age_ratios.get(age, [])
        if len(vals) >= 8:
            raw_m = median_safe(vals, ref_26_29) / ref_26_29
        else:
            raw_m = 0.65 if age < 20 else 0.85
        wage_age_mult[str(age)] = round(max(0.45, min(1.22, raw_m)), 3)

    # ディビジョン別週給倍率（同OVR帯でのイングランド1部 vs 2/3/4部比）
    wage_div_mult = {"d1": 1.0}
    for div_k in ("d2", "d3", "d4"):
        ratios = []
        for ovr, wlist in wages_by_div_ovr[div_k].items():
            ref = base_wage_by_ovr.get(str(ovr))
            if ref and ref > 0 and len(wlist) >= 3:
                ratios.append(median_safe(wlist) / ref)
        # D1基準に対する相対倍率
        d1_ratios = []
        for ovr, wlist in wages_by_div_ovr["d1"].items():
            ref = base_wage_by_ovr.get(str(ovr))
            if ref and ref > 0 and len(wlist) >= 3:
                d1_ratios.append(median_safe(wlist) / ref)
        d1_scale = median_safe(d1_ratios, 1.35) or 1.35
        div_scale = median_safe(ratios, 0.7)
        wage_div_mult[div_k] = round(max(0.28, min(1.0, div_scale / d1_scale)), 3)
    # 階層間の単調性を保証（d1 >= d2 >= d3 >= d4）
    for prev_k, cur_k in (("d1", "d2"), ("d2", "d3"), ("d3", "d4")):
        if wage_div_mult[cur_k] > wage_div_mult[prev_k] * 0.92:
            wage_div_mult[cur_k] = round(max(0.25, wage_div_mult[prev_k] * 0.84), 3)

    # --- 6. イングランド1〜4部 国籍比率 ---
    nat_by_div = {}
    for div_k in ("d1", "d2", "d3", "d4"):
        tot = div_total_counts[div_k] or 1
        c = div_nat_counts[div_k]
        home_cnt = c["England"]
        home_ratio = round(home_cnt / tot, 4)
        foreign_items = [(k, v) for k, v in c.items() if k not in ("England", "_OTHER")]
        foreign_items.sort(key=lambda x: -x[1])
        f_tot = sum(v for _, v in foreign_items) or 1
        foreign_weights = {k: round(v / f_tot, 4) for k, v in foreign_items[:22] if v / f_tot >= 0.01}
        nat_by_div[div_k] = {
            "sampleSize": tot,
            "homeRatio": home_ratio,
            "foreignWeights": foreign_weights,
        }

    model = {
        "meta": {
            "source": "Public football player dataset (anonymized aggregate statistics)",
            "sampleSize": valid_samples,
            "currencyNote": "Weekly wage in game £k units",
        },
        "heightByPos": height_by_pos,
        "footByPos": foot_by_pos,
        "subPositionsByPos": sub_pos_by_pos,
        "ageProfileByPos": age_profile_by_pos,
        "wageModel": {
            "baseWageKByOvr": base_wage_by_ovr,
            "ageMult": wage_age_mult,
            "divMult": wage_div_mult,
        },
        "nationalityByDiv": nat_by_div,
    }

    out_path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "player_demographics_patterns.js")
    js_content = (
        "// Auto-generated by scripts/learn_player_demographics.py\n"
        "// Anonymized player demographics, wage, nationality & age-curve model learned from public player data.\n"
        "const PLAYER_DEMOGRAPHICS_MODEL = "
        + json.dumps(model, ensure_ascii=False, indent=2)
        + ";\n\n"
        "if (typeof window !== 'undefined') {\n"
        "  window.PLAYER_DEMOGRAPHICS_MODEL = PLAYER_DEMOGRAPHICS_MODEL;\n"
        "}\n"
        "if (typeof module !== 'undefined' && module.exports) {\n"
        "  module.exports = PLAYER_DEMOGRAPHICS_MODEL;\n"
        "}\n"
    )
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(js_content)

    print(f"出力完了: {out_path}", flush=True)
    print(f"  D1〜D4自国籍比率: " + ", ".join(f"{k}={nat_by_div[k]['homeRatio']:.2%}" for k in ("d1", "d2", "d3", "d4")), flush=True)
    print(f"  D1〜D4週給倍率: {wage_div_mult}", flush=True)
    print(f"  CB身長平均: {height_by_pos['CB']['mean']}cm (SD {height_by_pos['CB']['std']}), LW左利き率: {foot_by_pos['LW']['Left']:.2%}", flush=True)


if __name__ == "__main__":
    main()
