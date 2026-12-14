#!/usr/bin/env python3
"""
公開されているサッカー選手データセット（約1.9万人規模のオープンCSV）から
匿名化された市場価値統計モデル（OVR別基準価格、ポジション別倍率、
GK/フィールド別の年齢カーブ、リーグ格差）を学習し、
`market_value_patterns.js` を自動生成するオフライン学習スクリプト。

※実在選手名・実在クラブ名は出力ファイルに一切含めません。
"""

import csv
import io
import json
import os
import statistics
import urllib.request
from collections import defaultdict

CSV_URL = "https://raw.githubusercontent.com/dylanpointis/Fifa22PlayersAPI/master/FootballPlayersAPI/FootballPlayersAPI/Data/players_22.csv"
USER_AGENT = "MyFootballGMMarketValueLearner/1.0"
# EUR -> GBP(0.85) × 近年の欧州移籍市場相場補正(1.12) ≈ 0.952 -> £k単位へ換算
EUR_TO_GAME_GBP_K = 0.952 / 1000.0


def map_detail_pos(raw_pos):
    first = (raw_pos or "").split(",")[0].strip().upper()
    if first == "GK":
        return "GK"
    if first in ("CB",):
        return "CB"
    if first in ("LB", "RB", "LWB", "RWB"):
        return "SB"
    if first in ("CDM", "DM"):
        return "DM"
    if first in ("CM",):
        return "CM"
    if first in ("CAM", "AM", "CF"):
        return "AM" if first in ("CAM", "AM") else "CF"
    if first in ("LW", "RW", "LM", "RM"):
        return "WG"
    if first in ("ST",):
        return "CF"
    return "CM"


def median_safe(vals, default=0.0):
    return statistics.median(vals) if vals else default


def main():
    print("=== 公開選手データセットから市場価値統計を学習開始 ===", flush=True)
    req = urllib.request.Request(CSV_URL, headers={"User-Agent": USER_AGENT})
    raw_bytes = urllib.request.urlopen(req, timeout=30).read()
    text = raw_bytes.decode("utf-8-sig", errors="ignore")
    reader = csv.DictReader(io.StringIO(text))

    rows = []
    for r in reader:
        try:
            ovr = int(float(r.get("overall") or 0))
            age = int(float(r.get("age") or 0))
            val_eur = float(r.get("value_eur") or 0)
        except ValueError:
            continue
        if ovr < 50 or ovr > 95 or age < 16 or age > 40 or val_eur <= 0:
            continue
        dpos = map_detail_pos(r.get("player_positions", ""))
        val_k = val_eur * EUR_TO_GAME_GBP_K
        rows.append({
            "ovr": ovr,
            "age": age,
            "dpos": dpos,
            "is_gk": dpos == "GK",
            "val_k": val_k,
        })

    print(f"有効サンプル数: {len(rows):,}名", flush=True)
    if len(rows) < 5000:
        raise RuntimeError(f"サンプル数不足: {len(rows)}")

    # 1. 基準 OVR カーブ（全盛期 24〜27歳のフィールド選手中央値、不足時は全年齢で補完）
    prime_by_ovr = defaultdict(list)
    all_by_ovr = defaultdict(list)
    for r in rows:
        if not r["is_gk"]:
            all_by_ovr[r["ovr"]].append(r["val_k"])
            if 24 <= r["age"] <= 27:
                prime_by_ovr[r["ovr"]].append(r["val_k"])

    base_val_by_ovr = {}
    last_val = 200.0
    for ovr in range(50, 95):
        pool = prime_by_ovr[ovr] if len(prime_by_ovr[ovr]) >= 5 else all_by_ovr[ovr]
        if pool:
            med = median_safe(pool, last_val)
            # 単調増加になるよう緩やかにスムージング
            med = max(last_val * 1.03, med) if ovr > 50 else med
            base_val_by_ovr[str(ovr)] = int(round(med / 50.0) * 50)
            last_val = med
        else:
            # 高OVR帯（92〜94などデータ希薄帯）は緩やかに外挿
            extrap = last_val * 1.12
            base_val_by_ovr[str(ovr)] = int(round(extrap / 100.0) * 100)
            last_val = extrap

    # 2. 年齢倍率カーブ（同OVRの24〜27歳基準値に対する実測比率を、OUTFIELD / GK 別に集計）
    age_ratios = {"OUTFIELD": defaultdict(list), "GK": defaultdict(list)}
    for r in rows:
        base_ref = base_val_by_ovr.get(str(r["ovr"]))
        if not base_ref or base_ref <= 0:
            continue
        grp = "GK" if r["is_gk"] else "OUTFIELD"
        age_ratios[grp][r["age"]].append(r["val_k"] / base_ref)

    age_mult = {"OUTFIELD": {}, "GK": {}}
    for grp in ("OUTFIELD", "GK"):
        # 25〜26歳の値を 1.00 基準として正規化
        ref_25_26 = median_safe(age_ratios[grp][25] + age_ratios[grp][26], 1.0)
        if ref_25_26 <= 0:
            ref_25_26 = 1.0
        prev_m = 1.15
        for age in range(17, 39):
            vals = age_ratios[grp][age]
            if len(vals) >= 8:
                m = median_safe(vals) / ref_25_26
            else:
                m = prev_m * (0.86 if age >= 30 else 0.98)
            m = max(0.08, min(1.55, m))
            age_mult[grp][str(age)] = round(m, 3)
            prev_m = m

    # 3. ポジション別倍率（同OVR・同年齢基準に対する実測比率の中央値）
    pos_ratios = defaultdict(list)
    for r in rows:
        base_ref = base_val_by_ovr.get(str(r["ovr"]))
        am = age_mult["GK" if r["is_gk"] else "OUTFIELD"].get(str(min(38, max(17, r["age"]))), 1.0)
        if not base_ref or am <= 0:
            continue
        if r["ovr"] >= 65 and 19 <= r["age"] <= 31:
            pos_ratios[r["dpos"]].append(r["val_k"] / (base_ref * am))

    cm_ref = median_safe(pos_ratios["CM"], 1.0)
    if cm_ref <= 0:
        cm_ref = 1.0
    pos_mult = {}
    for dpos in ("GK", "CB", "SB", "DM", "CM", "AM", "WG", "CF"):
        vals = pos_ratios[dpos]
        if dpos == "GK":
            # GKは OUTFIELD 基準との絶対比をそのまま算出
            gk_abs_ratios = []
            for r in rows:
                if r["is_gk"] and r["ovr"] >= 68 and 22 <= r["age"] <= 30:
                    bref = base_val_by_ovr.get(str(r["ovr"]))
                    oam = age_mult["OUTFIELD"].get(str(r["age"]), 1.0)
                    if bref and oam > 0:
                        gk_abs_ratios.append(r["val_k"] / (bref * oam))
            pos_mult["GK"] = round(max(0.50, min(0.90, median_safe(gk_abs_ratios, 0.72))), 3)
        else:
            raw_m = median_safe(vals, cm_ref) / cm_ref
            pos_mult[dpos] = round(max(0.80, min(1.30, raw_m)), 3)

    model = {
        "meta": {
            "source": "Open football player valuation dataset (anonymized aggregate statistics)",
            "sampleSize": len(rows),
            "currencyUnit": "GBP_k",
        },
        "baseValueByOvr": base_val_by_ovr,
        "ageMultiplierByGroup": age_mult,
        "positionMultiplier": pos_mult,
    }

    out_path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "market_value_patterns.js")
    js_content = (
        "// Auto-generated by scripts/learn_market_value.py\n"
        "// Statistical market value model learned from anonymized open football valuation data.\n"
        f"const MARKET_VALUE_MODEL = {json.dumps(model, ensure_ascii=False, indent=2)};\n"
    )
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(js_content)

    print(f"\n出力完了: {out_path}", flush=True)
    print("--- 市場価値 学習サマリー ---", flush=True)
    print("代表OVR基準価格 (£k):", {str(o): base_val_by_ovr[str(o)] for o in [60, 65, 70, 75, 80, 84, 87, 90, 92]})
    print("ポジション別倍率:", pos_mult)
    print("年齢倍率 OUTFIELD (18/21/25/29/32/35):", {str(a): age_mult["OUTFIELD"][str(a)] for a in [18, 21, 25, 29, 32, 35]})
    print("年齢倍率 GK       (18/21/25/29/32/35):", {str(a): age_mult["GK"][str(a)] for a in [18, 21, 25, 29, 32, 35]})


if __name__ == "__main__":
    main()
