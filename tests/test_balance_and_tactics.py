#!/usr/bin/env python
# -*- coding: utf-8 -*-
import os
import unittest

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read_text(rel_path):
    with open(os.path.join(ROOT_DIR, rel_path), 'r', encoding='utf-8') as f:
        return f.read()


class TestBalanceAndTactics(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.models_js = read_text('models.js')
        cls.match_js = read_text('match-engine.js')
        cls.comp_js = read_text('competitions.js')
        cls.main_js = read_text('main.js')
        cls.data_js = read_text('data.js')
        cls.style_css = read_text('style.css')

    def test_1_tactics_balanced_without_extreme_double_penalty(self):
        """5戦術バランス: 極端な二重乗算（parkthebus 0.26/0.38等）が撤廃され、相性マトリックスが存在すること"""
        self.assertIn('applyTacticAndMatchup', self.match_js)
        self.assertNotIn('rawHomeLambda *= 0.26', self.match_js)
        self.assertNotIn('rawAwayLambda *= 0.26', self.match_js)
        self.assertNotIn('pAtk *= 0.52', self.match_js)
        self.assertIn('let rawHomeLambda = 1.46', self.match_js)
        self.assertIn('let rawAwayLambda = 1.24', self.match_js)

    def test_2_no_duplicate_sponsor_income_in_season_end(self):
        """財政整合性: シーズン終了時の旧式スポンサー収入二重加算が廃止され、processSeasonEndFinanceAndPSRに一本化されていること"""
        self.assertNotIn('const sponsorIncome = Math.round(((club.supporters || 15000) * 0.55) / 10) * 10;', self.main_js)
        self.assertNotIn('const sponsorIncome = Math.round(((club.supporters || 12000) * 0.35) / 10) * 10;', self.main_js)
        self.assertIn('return { playerSponsorIncome };', self.main_js)
        self.assertIn('finRes.playerSponsorIncome', self.main_js)

    def test_3_psr_includes_league_prize_and_division_rates(self):
        """PSR収益算出: リーグ順位賞金およびD1〜D4別のホーム・アウェイ試合数/単価が正しく算入されていること"""
        psr_idx = self.main_js.index('function processSeasonEndFinanceAndPSR(')
        psr_body = self.main_js[psr_idx:psr_idx + 12000]
        self.assertIn('PRIZE_MONEY_TABLE', psr_body)
        self.assertIn('PRIZE_MONEY_TABLE_D2', psr_body)
        self.assertIn('PRIZE_MONEY_TABLE_D3', psr_body)
        self.assertIn('PRIZE_MONEY_TABLE_D4', psr_body)
        self.assertIn('leaguePrize', psr_body)
        self.assertIn('const gateUnit = divMeta ? divMeta.gateUnit : (isLowerClub ? 0.055 : 0.085);', psr_body)
        self.assertIn('const awayTvUnit = divMeta ? divMeta.awayTvFee : (isLowerClub ? 450 : 1600);', psr_body)

    def test_4_d2_match_revenue_and_quick_match_scale(self):
        """下部リーグ財政＆実力整合性: リーグ戦の入場料・放映権単価がディビジョン別定義に基づき算出され、安全移籍予算およびsimQuickMatchと整合していること"""
        self.assertIn('const gateUnit = divMeta ? divMeta.gateUnit : 0.085;', self.match_js)
        self.assertIn('const awayBroadcastingFee = divMeta ? divMeta.awayTvFee : 1600;', self.match_js)
        self.assertIn('const gateUnit = divMeta ? divMeta.gateUnit : (isLowerClub ? 0.055 : 0.085);', self.models_js)
        self.assertIn('const estAwayTv = divMeta ? divMeta.awayTvFee : (isLowerClub ? 450 : 1600);', self.models_js)
        self.assertIn('function getClubMatchPowerForSim(c)', self.comp_js)

    def test_5_mobile_header_no_wrap_and_3b_transfer_budget(self):
        """モバイルヘッダー1行固定と30億ポンド規模の移籍予算・安全枠算出が実装されていること"""
        self.assertIn('flex-wrap: nowrap !important;', self.style_css)
        self.assertIn('max-width: 112px !important;', self.style_css)
        self.assertIn('estGuaranteedEndRev', self.models_js)
        self.assertIn('initialFunds: 298000', self.data_js)
        self.assertIn('initialFunds: 94000', self.data_js)
        self.assertIn('20000 + Math.max(0, rawTeamOvr - 66) * 2800', self.comp_js)

    def test_6_manager_delegation_default_on_fatigue_and_bench_selection(self):
        """監督一任デフォルトON・疲労蓄積適正化・ベンチ枠動的選抜が実装されていること"""
        self.assertIn('managerDelegationEnabled: true', self.main_js)
        self.assertIn('gameState.managerDelegationEnabled = true;', self.main_js)
        self.assertIn('gameState.managerDelegationEnabled = true;', read_text('storage.js'))
        self.assertIn('randInt(22, 27)', self.match_js)
        self.assertIn('function optimizeClubBench(', self.models_js)
        self.assertIn('optimizeClubBench(club', self.models_js)

    def test_7_non_league_matches_apply_sub_events_and_sub_fatigue(self):
        """リーグ以外の試合（WCT・欧州戦・国内カップ）でも交代イベントと途中出場疲労が反映されること"""
        self.assertIn('homeSubEvents: homeSubRes.subEvents || [],', self.match_js)
        self.assertIn('homeSubEvents: cupRatings.homeSubEvents || [],', self.match_js)
        self.assertIn('homeSubEvents: poRatings.homeSubEvents || [],', self.match_js)
        self.assertIn('homeSubEvents: cupFinalRatings.homeSubEvents || [],', self.match_js)
        self.assertIn('isHome ? cupFinalRatings.homeSubs : cupFinalRatings.awaySubs', self.match_js)

    def test_8_multi_year_sustainability_and_save_compression(self):
        """長期プレイ均衡・CPUスカッド世代交代・2部収益・セーブ軽量化が組み込まれていること"""
        self.assertIn('const CPU_MIN_ACTIVE_SQUAD_SIZE = 16;', self.models_js)
        self.assertIn('const CPU_MIN_ACTIVE_GK_COUNT = 2;', self.models_js)
        self.assertIn('function replenishCpuSquadToMinimum(', self.models_js)
        self.assertIn('function replenishCpuSquadOffseason(', self.models_js)
        self.assertIn('function getClubMaxSupporters(', self.models_js)
        self.assertIn('function adjustClubSupporters(', self.models_js)
        self.assertIn('replenishCpuSquadOffseason(club, usedCpuNames)', self.main_js)
        self.assertIn('replenishCpuSquadToMinimum(otherClub)', self.main_js)
        self.assertIn('const homeGate = Math.round(((h.supporters || defaultSup) * gateUnit) / 10) * 10;', self.comp_js)
        self.assertIn('const leagueCentralTvShare = divMeta ? divMeta.centralTvShare : (isLowerClub ? 2000 : 18000);', self.main_js)
        self.assertIn('playCurrentMatchday(true)', self.main_js)
        self.assertIn('const slimScheduleWeeks =', read_text('storage.js'))
        self.assertIn('const slimSubEvent =', read_text('storage.js'))

    def test_9_euro_calibration_confidence_and_clean_ui(self):
        """欧州クラブ実力正規化・中位理事会信頼度緩和・キックオフ安定化とメタ表記除去が適用されていること"""
        self.assertIn('function isForeignEuroClub(', self.comp_js)
        self.assertIn('function getCalibratedForeignClubPower(', self.comp_js)
        self.assertIn('const isEuroComp =', self.models_js)
        self.assertIn('const isInToleranceZone =', self.models_js)
        self.assertNotIn('animation: pulse-kickoff', self.style_css)
        self.assertNotIn('animation: matchSummaryBtnPulse', self.style_css)

    def test_10_sponsor_tabs_reserve_swipe_and_weekly_schedule_stability(self):
        """スポンサー枠タブ固定、ベンチ外カード上スワイプ透過、週間スケジュール寸法固定が実装されていること"""
        self.assertIn('<div class="sponsor-modal-list-scroll">', self.main_js)
        self.assertIn('.sponsor-select-card {', self.style_css)
        self.assertIn('.sponsor-modal-list-scroll {', self.style_css)
        self.assertIn('.pitch-node:not(.bench-sub-item) {', self.style_css)
        self.assertIn('touch-action: pan-y !important;', self.style_css)
        self.assertIn('grid-template-columns: repeat(7, minmax(0, 1fr));', self.style_css)
        self.assertIn('height: 54px;', self.style_css)
        self.assertNotIn('過密日程注意', self.main_js)


    def test_11_cpu_minimum_squad_16_and_gk_2_enforcement(self):
        """CPUクラブの最低実働16名・GK2名ガードおよび不足時の優先補充が機能すること"""
        val_idx = self.main_js.index('function validateCpuSellerDeparture(')
        val_block = self.main_js[val_idx:val_idx + 850]
        self.assertIn('CPU_MIN_ACTIVE_SQUAD_SIZE', val_block)
        self.assertIn('CPU_MIN_ACTIVE_GK_COUNT', val_block)
        self.assertNotIn('remainingActive.length < 11', val_block)

        cpu_tr_idx = self.main_js.index('function simulateCpuTransferNewsDaily(')
        cpu_tr_end = self.main_js.index('function renderSecretaryBriefing(', cpu_tr_idx)
        cpu_tr_block = self.main_js[cpu_tr_idx:cpu_tr_end]
        self.assertIn('criticalShortClubs', cpu_tr_block)
        self.assertIn('thinClubs', cpu_tr_block)
        self.assertIn('replenishCpuSquadToMinimum(buyer, minActive, minGks)', cpu_tr_block)
        self.assertNotIn('c.players.length > 20', cpu_tr_block)

        # Node VM で validateCpuSellerDeparture の16名・GK2名境界値を検証
        import json, shutil, subprocess
        node_bin = shutil.which('node') or r'C:\Program Files\nodejs\node.exe'
        script = r"""
const fs = require('fs');
const vm = require('vm');
const modelsCode = fs.readFileSync('models.js', 'utf8');
const mainCode = fs.readFileSync('main.js', 'utf8');
const mConst = modelsCode.match(/const CPU_MIN_ACTIVE_SQUAD_SIZE = \d+;\s*const CPU_MIN_ACTIVE_GK_COUNT = \d+;/);
const mFn = mainCode.match(/function validateCpuSellerDeparture\(sellerClub, target\)\s*\{[\s\S]*?\n\}/);
const sandbox = {};
vm.createContext(sandbox);
vm.runInContext(mConst[0] + '\n' + mFn[0], sandbox);

const makeSquad = (total, gks) => {
  const arr = [];
  for (let i = 0; i < total; i++) {
    arr.push({ id: 'p' + i, pos: i < gks ? 'GK' : 'CM', isRetired: false });
  }
  return arr;
};

const club17 = { name: 'テストFC17', isPlayer: false, players: makeSquad(17, 3) };
const club16 = { name: 'テストFC16', isPlayer: false, players: makeSquad(16, 3) };
const club20_2gk = { name: 'テストFC20', isPlayer: false, players: makeSquad(20, 2) };

console.log(JSON.stringify({
  from17Field: sandbox.validateCpuSellerDeparture(club17, club17.players[5]),
  from16Field: sandbox.validateCpuSellerDeparture(club16, club16.players[5]),
  from20GkWhen2: sandbox.validateCpuSellerDeparture(club20_2gk, club20_2gk.players[0]),
  from20FieldWhen2Gk: sandbox.validateCpuSellerDeparture(club20_2gk, club20_2gk.players[5]),
}));
"""
        proc = subprocess.run([node_bin, '-e', script], cwd=ROOT_DIR, capture_output=True, text=True, encoding='utf-8', timeout=30)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        res = json.loads(proc.stdout.strip())
        self.assertTrue(res['from17Field']['ok'])
        self.assertFalse(res['from16Field']['ok'])
        self.assertIn('16名未満', res['from16Field']['reason'])
        self.assertFalse(res['from20GkWhen2']['ok'])
        self.assertIn('GKが2名未満', res['from20GkWhen2']['reason'])
        self.assertTrue(res['from20FieldWhen2Gk']['ok'])


    def test_12_unified_world_base_power_scale_and_four_boss_clubs(self):
        """案B: 欧州全クラブのbasePowerが世界共通スケール(57-78)へ統一され、ボス枠(bp>=77)がレアル・バルセロナ・バイエルン・パリの4クラブのみであること"""
        import re
        euro_section_start = self.comp_js.index('const SPAIN_CLUBS_DEFINITIONS = [')
        euro_section_end = self.comp_js.index('function getEuropeanMajorClubDefinitions()')
        euro_block = self.comp_js[euro_section_start:euro_section_end]
        entries = re.findall(r"id:\s*'([^']+)'.*?basePower:\s*(\d+)", euro_block)
        self.assertGreaterEqual(len(entries), 150)
        boss_ids = {cid for cid, bp in entries if int(bp) >= 77}
        self.assertEqual(boss_ids, {'es01', 'es02', 'de01', 'fr01'})
        max_bp = max(int(bp) for _, bp in entries)
        min_bp = min(int(bp) for _, bp in entries)
        self.assertLessEqual(max_bp, 78)
        self.assertGreaterEqual(min_bp, 57)
        self.assertIn('function getClubPowerTier(', self.comp_js)
        self.assertIn('euroPowerCalibratedV1', read_text('storage.js'))
    def test_13_foreign_euro_match_fatigue_baseline(self):
        """欧州他国クラブの公式戦出場時に軽度の実戦疲労(10-22)が重複なく付与される仕組みがあること"""
        match_js = read_text('match-engine.js')
        self.assertIn('function applyForeignEuroMatchFatigueBaseline(club, starters)', match_js)
        self.assertIn('club._euroFatigueAppliedDayIndex === curDayIdx', match_js)
        self.assertIn('applyForeignEuroMatchFatigueBaseline(targetClub, resolvedStarters)', match_js)
        self.assertIn('applyForeignEuroMatchFatigueBaseline(club,', self.comp_js)
if __name__ == '__main__':
    unittest.main()
