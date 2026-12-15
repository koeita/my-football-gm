#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
実データ統計モデル4種（player_demographics / manager / match / season_ops）の
構文・コンプライアンス・統計的挙動を検証するユニットテスト。
"""

import os
import subprocess
import unittest

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

MODEL_FILES = [
    "player_demographics_patterns.js",
    "manager_patterns.js",
    "match_patterns.js",
    "season_ops_patterns.js",
]

FORBIDDEN_REAL_NAMES = [
    "Manchester United",
    "Liverpool",
    "Arsenal",
    "Chelsea",
    "Real Madrid",
    "Barcelona",
    "Lionel Messi",
    "Cristiano Ronaldo",
    "Pep Guardiola",
    "Jurgen Klopp",
]


class TestStatisticalModels(unittest.TestCase):
    def test_model_files_exist_and_syntax_valid(self):
        for fname in MODEL_FILES:
            fpath = os.path.join(ROOT_DIR, fname)
            self.assertTrue(os.path.exists(fpath), f"{fname} が存在しません")
            res = subprocess.run(["node", "--check", fpath], capture_output=True, text=True)
            self.assertEqual(res.returncode, 0, f"{fname} の構文エラー: {res.stderr}")

    def test_no_real_names_leaked(self):
        for fname in MODEL_FILES:
            fpath = os.path.join(ROOT_DIR, fname)
            with open(fpath, "r", encoding="utf-8") as f:
                content = f.read()
            for forbidden in FORBIDDEN_REAL_NAMES:
                self.assertNotIn(forbidden, content, f"{fname} に実在名称 '{forbidden}' が混入しています")

    def test_index_html_loads_all_models(self):
        with open(os.path.join(ROOT_DIR, "index.html"), "r", encoding="utf-8") as f:
            html = f.read()
        for fname in MODEL_FILES:
            self.assertIn(fname, html, f"index.html に {fname} の script タグがありません")

    def test_runtime_statistical_behaviors(self):
        node_script = r"""
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const sandbox = {
  console,
  Math,
  Date,
  setTimeout,
  clearTimeout,
  window: {},
  document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] },
  gameState: { season: 1, clubs: [], facilities: { training: 1, stadium: 1, scouting: 1 } }
};
sandbox.window = sandbox;
vm.createContext(sandbox);

const loadFiles = [
  'data.js',
  'calendar-rules.js',
  'avatar.js',
  'models.js',
  'career_patterns.js',
  'market_value_patterns.js',
  'player_demographics_patterns.js',
  'manager_patterns.js',
  'match_patterns.js',
  'season_ops_patterns.js',
  'competitions.js',
  'match-engine.js'
];

for (const f of loadFiles) {
  const code = fs.readFileSync(path.join(process.cwd(), f), 'utf8');
  vm.runInContext(code, sandbox, { filename: f });
}

// 1. 身長: GK平均 > LW平均
let gkH = 0, lwH = 0;
for (let i = 0; i < 400; i++) {
  gkH += sandbox.generatePlayerHeight('GK');
  lwH += sandbox.generatePlayerHeight('LW');
}
if (gkH / 400 <= lwH / 400 + 6) throw new Error('GK height should exceed LW height');

// 2. 利き足: LBの左利き比率 > RBの左利き比率
let lbLeft = 0, rbLeft = 0;
for (let i = 0; i < 600; i++) {
  if (sandbox.generatePreferredFoot('LB') === 'Left') lbLeft++;
  if (sandbox.generatePreferredFoot('RB') === 'Left') rbLeft++;
}
if (lbLeft <= rbLeft) throw new Error(`LB left-foot (${lbLeft}) should exceed RB (${rbLeft})`);

// 3. サブポジション生成
const prof = sandbox.generatePlayerProficiencies('CB');
if (!prof.mainPositions.includes('CB')) throw new Error('CB proficiency missing primary pos');

// 4. 週給: D1 > D4
const wD1 = sandbox.calculatePlayerWage('CF', 72, 45, 70, 26, 'd1');
const wD4 = sandbox.calculatePlayerWage('CF', 72, 45, 70, 26, 'd4');
if (!(wD1 > wD4)) throw new Error(`D1 wage (${wD1}) should exceed D4 wage (${wD4})`);

// 5. 国籍比率: D4自国籍 > D1自国籍
let d1Eng = 0, d4Eng = 0;
for (let i = 0; i < 800; i++) {
  if (sandbox.pickWeightedNationality(0.48, 'England', 'd1') === 'England') d1Eng++;
  if (sandbox.pickWeightedNationality(0.48, 'England', 'd4') === 'England') d4Eng++;
}
if (d4Eng <= d1Eng) throw new Error(`D4 England ratio (${d4Eng}) should exceed D1 (${d1Eng})`);

// 6. 監督生成（MANAGER_PATTERN_MODEL 連動）
const mgr = sandbox.createManager({ nationality: 'Spain' });
if (!mgr || mgr.age < 34 || mgr.age > 68 || !mgr.preferredFormation || !mgr.preferredTactic) {
  throw new Error('Invalid manager generated from MANAGER_PATTERN_MODEL');
}

// 7. 時間帯分布（後半優位）
let secondHalf = 0;
for (let i = 0; i < 1000; i++) {
  const m = sandbox.sampleMinuteFrom5MinBins(sandbox.MATCH_PATTERN_MODEL.goalMinuteBins5, 2, 89);
  if (m >= 46) secondHalf++;
}
if (secondHalf < 450) throw new Error(`Second half goal count unexpectedly low: ${secondHalf}`);

// 8. ゴール種別 & xG
const gMeta = sandbox.pickWeightedGoalType('wingplay', { pos: 'CF', height: 191 });
if (!gMeta.goalType || !gMeta.goalPhrase || !(gMeta.goalXg > 0)) {
  throw new Error('Invalid goal meta from pickWeightedGoalType');
}

// 9. ポジション重み付きカード抽選
const testPool = [
  { id: 'dm1', pos: 'DM' },
  { id: 'cf1', pos: 'CF' },
  { id: 'gk1', pos: 'GK' }
];
let dmCards = 0, gkCards = 0;
for (let i = 0; i < 600; i++) {
  const picked = sandbox.pickWeightedCardPlayer(testPool);
  if (picked.id === 'dm1') dmCards++;
  if (picked.id === 'gk1') gkCards++;
}
if (dmCards <= gkCards) throw new Error(`DM cards (${dmCards}) should exceed GK (${gkCards})`);

// 10. 負傷疫学モデル（対数正規離脱日数＆部位ID）
const dummyPlayer = { pos: 'LW', age: 31, fatigue: 65, injuryProneness: 60, injuryHistory: {} };
const inj = sandbox.rollInjurySeverityAndDetails(dummyPlayer, { division: 'd1' });
if (!inj.injuryTypeId || inj.days < 3 || inj.days > 260) {
  throw new Error('Invalid injury output from SEASON_OPS_MODEL');
}

console.log('ALL_STATISTICAL_MODEL_ASSERTIONS_OK');
"""
        res = subprocess.run(["node", "-e", node_script], cwd=ROOT_DIR, capture_output=True, text=True)
        self.assertEqual(res.returncode, 0, f"Node runtime test failed:\nSTDOUT: {res.stdout}\nSTDERR: {res.stderr}")
        self.assertIn("ALL_STATISTICAL_MODEL_ASSERTIONS_OK", res.stdout)


if __name__ == "__main__":
    unittest.main()
