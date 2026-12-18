import unittest
import re
import os
import json
import subprocess

class TestPhase2RatingsAndFatigue(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        cls.models_js_path = os.path.join(base_dir, 'models.js')
        cls.match_js_path = os.path.join(base_dir, 'match-engine.js')
        cls.main_js_path = os.path.join(base_dir, 'main.js')
        cls.index_html_path = os.path.join(base_dir, 'index.html')
        cls.style_css_path = os.path.join(base_dir, 'style.css')

        with open(cls.models_js_path, 'r', encoding='utf-8') as f:
            models_js = f.read()
        with open(cls.match_js_path, 'r', encoding='utf-8') as f:
            match_js = f.read()
        with open(cls.main_js_path, 'r', encoding='utf-8') as f:
            main_js = f.read()
        cls.main_js = models_js + '\n' + match_js + '\n' + main_js
        with open(cls.index_html_path, 'r', encoding='utf-8') as f:
            cls.index_html = f.read()
        with open(cls.style_css_path, 'r', encoding='utf-8') as f:
            cls.style_css = f.read()

    def test_fatigue_helper_functions_defined(self):
        """疲労度ヘルパー関数（getPlayerFatigue, getPlayerFatigueStatus, formatFatigueCellHtml）が定義されていること"""
        self.assertIn('function getPlayerFatigue(player)', self.main_js)
        self.assertIn('function getPlayerFatigueStatus(fatigueVal)', self.main_js)
        self.assertIn('function formatFatigueCellHtml(player)', self.main_js)

    def test_match_ratings_calculation_function(self):
        """評価点共通算出関数 calculateAndAssignMatchRatings が定義され、基準点6.7が使用されていること"""
        self.assertIn('function calculateAndAssignMatchRatings(', self.main_js)
        self.assertIn('let r = 6.7;', self.main_js)

    def test_post_match_fatigue_accumulation(self):
        """試合終了後の疲労蓄積（applyPostMatchPlayerFatigue）でスタミナ能力値破壊が排除され、fatigueが蓄積されること"""
        self.assertIn('function applyPostMatchPlayerFatigue(', self.main_js)
        # p.fatigue が加算されていること
        self.assertIn('p.fatigue = clamp((p.fatigue || 0) + fatigueDelta, 0, 100);', self.main_js)

    def test_calendar_daily_fatigue_recovery(self):
        """平日日程進行（advanceCalendarDay）で疲労度が1日あたり自然回復（-4）すること"""
        self.assertIn('p.fatigue = Math.max(0, p.fatigue - 4);', self.main_js)

    def test_match_summary_ratings_and_tabs(self):
        """マッチサマリー画面で全選手採点グリッドおよびサブナビタブが実装されていること"""
        self.assertIn('function buildSummaryPlayerRatingsHtml(', self.main_js)
        self.assertIn('summary-subnav-btn', self.main_js)
        self.assertIn('summary-ratings-grid', self.main_js)
        self.assertIn('summary-team-ratings-panel', self.main_js)

    def test_roster_table_fatigue_column(self):
        """ロスターテーブルに疲労度列が追加され、ヘッダーと各行が整合していること"""
        self.assertIn('<th class="col-num" data-roster-sort-col="fatigue">疲労</th>', self.index_html)
        self.assertIn('${formatFatigueCellHtml(p)}', self.main_js)

    def test_style_css_fatigue_and_ratings(self):
        """style.cssに疲労度チップ（fatigue-chip）およびサマリー評価点（summary-ratings-grid）のスタイルが存在すること"""
        self.assertIn('.fatigue-chip', self.style_css)
        self.assertIn('.fatigue-good', self.style_css)
        self.assertIn('.fatigue-exhausted', self.style_css)
        self.assertIn('.summary-ratings-grid', self.style_css)
        self.assertIn('.summary-subnav-btn', self.style_css)
        self.assertIn('.summary-rat-mom', self.style_css)

    def test_rated_appearances_excludes_unrated_late_subs_and_migrates_legacy(self):
        """15分未満の無得点・無アシスト途中出場が平均評価の分母に含まれず、既存セーブの異常低評価も補正されること"""
        base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        node_script = r'''
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const baseDir = process.argv[1];
const sandbox = {
  console,
  Math,
  Date,
  JSON,
  Number,
  String,
  Array,
  Object,
  Map,
  Set,
  Boolean,
  isNaN,
  parseFloat,
  parseInt,
  clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
  randInt: (lo, hi) => lo,
  getPositionFitInfo: () => ({ type: 'main', mult: 1.0 }),
  getPlayerOverallRating: () => 72,
  gameState: { competitionStats: {} }
};
sandbox.globalThis = sandbox;
sandbox.window = sandbox;
const ctx = vm.createContext(sandbox);

for (const fn of ['data.js', 'models.js', 'match-engine.js']) {
  const code = fs.readFileSync(path.join(baseDir, fn), 'utf8');
  vm.runInContext(code, ctx, { filename: fn });
}

const makePlayer = (id, pos, subMin = null) => ({
  id,
  name: id,
  pos,
  primaryPosition: pos,
  assignedPos: pos,
  atk: 72,
  def: 72,
  sta: 75,
  appearances: 0,
  ratedAppearances: 0,
  goals: 0,
  assists: 0,
  totalRating: 0,
  lastMatchRating: null,
  lastMatchSubMinute: subMin,
  fatigue: 20,
  careerStats: { appearances: 0, goals: 0, assists: 0 }
});

const homeClub = { id: 'h1', name: 'Home', isPlayer: true, players: [] };
const awayClub = { id: 'a1', name: 'Away', isPlayer: false, players: [] };

const starterH = makePlayer('h_st', 'CB');
const lateSubNoGoal = makePlayer('h_late', 'CB', 82);
const lateSubGoal = makePlayer('h_late_g', 'CF', 84);
const normalSub = makePlayer('h_sub', 'DM', 65);
const starterA = makePlayer('a_st', 'CB');

for (let m = 0; m < 3; m++) {
  lateSubNoGoal.lastMatchSubMinute = 82;
  lateSubGoal.lastMatchSubMinute = 84;
  normalSub.lastMatchSubMinute = 65;

  ctx.applyOfficialAppearancesAndTraining(homeClub, [starterH], [lateSubNoGoal, lateSubGoal, normalSub], { recordOfficial: true, applyTraining: false });
  ctx.applyOfficialAppearancesAndTraining(awayClub, [starterA], [], { recordOfficial: true, applyTraining: false });

  const goals = m === 0 ? [{ scorer: lateSubGoal, assister: null, minute: 88 }] : [];
  const ratingRes = ctx.calculateAndAssignMatchRatings(
    homeClub, awayClub,
    [starterH], [starterA],
    [lateSubNoGoal, lateSubGoal, normalSub], [],
    goals.length, 0, goals, { recordOfficial: true }
  );
  ctx.recordCompetitionPlayerMatchStats('d1', homeClub, awayClub, [starterH], [starterA], [lateSubNoGoal, lateSubGoal, normalSub], [], goals.length, 0, goals, [], ratingRes, {});
}

ctx.applyOfficialAppearancesAndTraining(homeClub, [starterH, lateSubNoGoal], [], { recordOfficial: true, applyTraining: false });
ctx.applyOfficialAppearancesAndTraining(awayClub, [starterA], [], { recordOfficial: true, applyTraining: false });
const ratingRes4 = ctx.calculateAndAssignMatchRatings(
  homeClub, awayClub,
  [starterH, lateSubNoGoal], [starterA],
  [], [],
  1, 0, [], { recordOfficial: true }
);
ctx.recordCompetitionPlayerMatchStats('d1', homeClub, awayClub, [starterH, lateSubNoGoal], [starterA], [], [], 1, 0, [], [], ratingRes4, {});

const legacyBuggy = { appearances: 36, totalRating: 104.0 };
ctx.normalizePlayerRatedAppearances(legacyBuggy, false);
const legacyNormal = { appearances: 20, totalRating: 136.0 };
ctx.normalizePlayerRatedAppearances(legacyNormal, false);
const unratedOnly = { appearances: 4, ratedAppearances: 0, totalRating: 0 };

const compBucket = sandbox.gameState.competitionStats.d1 || {};
const out = {
  lateSubApps: lateSubNoGoal.appearances,
  lateSubRatedApps: lateSubNoGoal.ratedAppearances,
  lateSubAvg: ctx.getPlayerAverageRating(lateSubNoGoal),
  lateSubGoalApps: lateSubGoal.appearances,
  lateSubGoalRatedApps: lateSubGoal.ratedAppearances,
  lateSubGoalAvg: ctx.getPlayerAverageRating(lateSubGoal),
  normalSubApps: normalSub.appearances,
  normalSubRatedApps: normalSub.ratedAppearances,
  compLateApps: compBucket.h_late ? compBucket.h_late.apps : null,
  compLateRatedApps: compBucket.h_late ? compBucket.h_late.ratedApps : null,
  compLateAvg: compBucket.h_late ? ctx.getPlayerAverageRating(compBucket.h_late) : null,
  legacyBuggyRated: legacyBuggy.ratedAppearances,
  legacyBuggyAvg: ctx.getPlayerAverageRating(legacyBuggy),
  legacyNormalRated: legacyNormal.ratedAppearances,
  legacyNormalAvg: ctx.getPlayerAverageRating(legacyNormal),
  unratedOnlyFmt: ctx.formatPlayerAverageRating(unratedOnly, 1, 'N/A')
};
console.log(JSON.stringify(out));
'''
        proc = subprocess.run(
            ['node', '-e', node_script, base_dir],
            capture_output=True,
            text=True,
            encoding='utf-8',
            check=True
        )
        res = json.loads(proc.stdout.strip().splitlines()[-1])

        self.assertEqual(res['lateSubApps'], 4)
        self.assertEqual(res['lateSubRatedApps'], 1)
        self.assertIsNotNone(res['lateSubAvg'])
        self.assertGreaterEqual(res['lateSubAvg'], 5.2)

        self.assertEqual(res['lateSubGoalApps'], 3)
        self.assertEqual(res['lateSubGoalRatedApps'], 1)
        self.assertGreaterEqual(res['lateSubGoalAvg'], 5.4)

        self.assertEqual(res['normalSubApps'], 3)
        self.assertEqual(res['normalSubRatedApps'], 3)

        self.assertEqual(res['compLateApps'], 4)
        self.assertEqual(res['compLateRatedApps'], 1)
        self.assertGreaterEqual(res['compLateAvg'], 5.2)

        self.assertEqual(res['legacyBuggyRated'], 16)
        self.assertAlmostEqual(res['legacyBuggyAvg'], 6.5, places=1)
        self.assertEqual(res['legacyNormalRated'], 20)
        self.assertAlmostEqual(res['legacyNormalAvg'], 6.8, places=1)
        self.assertEqual(res['unratedOnlyFmt'], 'N/A')

if __name__ == '__main__':
    unittest.main()
