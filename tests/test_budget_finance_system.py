from pathlib import Path
import os
import re
import unittest

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read_text(rel_path):
    with open(os.path.join(ROOT_DIR, rel_path), 'r', encoding='utf-8') as f:
        return f.read()


class TestBudgetFinanceSystem(unittest.TestCase):
    def setUp(self):
        self.models_js = read_text('models.js')
        self.main_js = read_text('main.js')
        self.storage_js = read_text('storage.js')
        self.html = read_text('index.html')
        self.css = read_text('style.css')

    def test_1_models_budget_functions_defined(self):
        """models.js に分割予算・配分・検証・売却還元ヘルパーが実装されていること"""
        required_fns = [
            'function getTransferRetentionInfo(club)',
            'function getTransferRetentionRate(club)',
            'function allocateSeasonBudgets(club,',
            'function ensureClubBudgetFields(club)',
            'function syncTransferBudgetWithFunds(club)',
            'function getClubBudgetSummary(club)',
            'function reallocateClubBudget(club, targetTransferBudget)',
            'function checkTransferBudgetAvailability(club, upfrontFee)',
            'function checkWageBudgetAvailability(club, deltaWeeklyWage)',
            'function applyPlayerSaleBudgetProceeds(club, netFee)',
        ]
        for fn in required_fns:
            self.assertIn(fn, self.models_js)

    def test_2_main_budget_enforcement_and_v2_ui(self):
        """main.js に予算配分・制約・売却還元・4タブ統合・財務内3ビュー＆適正プリセットが実装されていること"""
        self.assertIn('allocateSeasonBudgets(c)', self.main_js)
        self.assertIn('checkTransferBudgetAvailability(playerClub,', self.main_js)
        self.assertIn('checkWageBudgetAvailability(playerClub,', self.main_js)
        self.assertIn('applyPlayerSaleBudgetProceeds(playerClub, netFee)', self.main_js)
        self.assertIn('syncTransferBudgetWithFunds(', self.main_js)
        self.assertIn('function renderFinanceBudgetPanel()', self.main_js)
        self.assertIn('reallocateClubBudget(playerClub,', self.main_js)
        self.assertIn('snapToPoolRatio(0.75)', self.main_js)
        self.assertIn('snapToPoolRatio(0.55)', self.main_js)
        self.assertIn('snapToPoolRatio(0.30)', self.main_js)
        self.assertIn('calcSliderTrackPct', self.main_js)
        self.assertIn('--slider-pct', self.main_js)
        self.assertIn('setPointerCapture', self.main_js)
        self.assertNotIn('id="finance-ratio-bar-transfer"', self.main_js)
        self.assertIn('function openCommercialSetupModal()', self.main_js)
        self.assertIn('function renderCommercialSummaryCard()', self.main_js)
        self.assertNotIn('commercial-section-banner-head', self.main_js)
        self.assertNotIn('commercial-setup-bar', self.main_js)
        self.assertIn("if (subtabKey === 'investment')", self.main_js)

    def test_3_html_and_storage_4tab_structure(self):
        """index.html が経営4タブ統合・興行モーダル構成であり、storage.js に互換移行と保存があること"""
        self.assertIn('id="header-wage-budget"', self.html)
        self.assertIn('id="facilities-subtab-btn-finance"', self.html)
        self.assertIn('id="facilities-subtab-btn-commercial"', self.html)
        self.assertIn('id="facilities-subtab-btn-staff"', self.html)
        self.assertIn('id="facilities-subtab-btn-youth"', self.html)
        self.assertNotIn('id="facilities-subtab-btn-investment"', self.html)
        self.assertIn('id="commercial-facilities-section"', self.html)
        self.assertIn('id="commercial-summary-root"', self.html)
        self.assertIn('id="commercial-setup-modal"', self.html)
        self.assertIn('id="commercial-modal-status"', self.html)
        self.assertIn('id="commercial-modal-footer"', self.html)
        self.assertNotIn('id="btn-close-commercial-modal"', self.html)
        self.assertIn('id="facilities-grid"', self.html)
        self.assertIn('id="finance-budget-dashboard-root"', self.html)
        self.assertIn('id="board-psr-sponsor-panel"', self.html)
        self.assertEqual(self.html.count('id="board-psr-sponsor-panel"'), 1)
        self.assertIn('ensureClubBudgetFields(c)', self.storage_js)
        self.assertIn("facilitiesSubtab: gameState.facilitiesSubtab || 'finance'", self.storage_js)
        self.assertIn("financeSubtab: gameState.financeSubtab || 'overview'", self.storage_js)
        self.assertIn("else if (gameState.facilitiesSubtab === 'investment')", self.storage_js)

    def test_4_css_braces_and_dashboard_rules(self):
        """style.css に4タブ・施設3列横並び・影除去・財務緑統一・1本スライダー・興行フッターがあり波括弧が一致すること"""
        self.assertIn('.finance-summary-strip', self.css)
        self.assertIn('.finance-inner-tabs', self.css)
        self.assertIn('.finance-ratio-bar', self.css)
        self.assertIn('.finance-ratio-meta', self.css)
        self.assertIn('.commercial-setup-modal-card', self.css)
        self.assertIn('.commercial-modal-footer', self.css)
        self.assertIn('.commercial-modal-sticky-top', self.css)
        self.assertIn('.tactical-side-column:not(.sheet-open)', self.css)
        self.assertIn('.finance-range-slider', self.css)
        self.assertIn('touch-action: none !important;', self.css)
        self.assertIn('--slider-pct', self.css)
        self.assertNotIn('btn-glossary-inline', self.css)
        self.assertIn('[data-glossary-key]', self.css)
        self.assertIn('#facilities-subnav-bar', self.css)
        self.assertEqual(self.css.count('{'), self.css.count('}'))

    def test_5_no_emojis_in_render_finance_budget_panel(self):
        """財務ダッシュボードおよび用語ガイドに絵文字が含まれていないこと"""
        start = self.main_js.find('function renderFinanceBudgetPanel()')
        self.assertNotEqual(start, -1)
        end = self.main_js.find('function renderFacilitiesAndYouth()', start)
        self.assertNotEqual(end, -1)
        snippet = self.main_js[start:end]
        emoji_re = re.compile(r'[\U0001F300-\U0001FAFF\u2600-\u27BF]')
        self.assertEqual(emoji_re.findall(snippet), [])

    def test_6_glossary_system_implemented(self):
        """信頼度・戦術浸透度・チーム連携・理事会評価など6用語のタップ解説と役割統合を検証"""
        self.assertIn('const GM_GLOSSARY_DEFINITIONS', self.main_js)
        self.assertIn('function showGlossaryInfoPopup(key)', self.main_js)
        self.assertIn('function showGlossaryListPopup()', self.main_js)
        self.assertIn('id="btn-open-glossary-modal"', self.html)
        self.assertNotIn('btn-glossary-inline', self.html)
        self.assertNotIn('btn-glossary-inline', self.main_js)
        for key in ['manager_trust', 'tactical_penetration', 'team_chemistry', 'board_confidence', 'club_reputation', 'psr']:
            self.assertIn(f"'{key}'", self.main_js)
            self.assertIn(f'data-glossary-key="{key}"', self.main_js)
        self.assertNotIn("'tactical_familiarity'", self.main_js)
        self.assertNotIn('戦術習熟', self.main_js)
        g_start = self.main_js.find('const GM_GLOSSARY_DEFINITIONS')
        g_end = self.main_js.find('function processSeasonEnd(', g_start)
        g_block = self.main_js[g_start:g_end]
        emoji_re = re.compile(r'[\U0001F300-\U0001FAFF\u2600-\u27BF]')
        self.assertEqual(emoji_re.findall(g_block), [])
        for meta in ['システムガイド', 'ゲーム内への効果', 'バフ', 'ペナルティ', 'ゴール生成倍率', 'キャリア終了', 'S級']:
            self.assertNotIn(meta, g_block)

    def test_7_tactical_penetration_and_chemistry_roles_distinct(self):
        """戦術浸透度（試合後のみ更新・監督戦術連動）とチーム連携（主将・モラル・適応）の役割分離を検証"""
        match_js = read_text('match-engine.js')
        self.assertIn('options.isPostMatch', self.models_js)
        self.assertIn('captainInXI', self.models_js)
        self.assertIn('famScale', match_js)
        self.assertIn('calculateClubChemistryAndFamiliarity(homeClub, { isPostMatch: true })', match_js)

    def test_8_board_metrics_tactic_select_and_settings_toggles(self):
        """作戦ボードが閲覧専用（陣形・戦術表示＋浸透度/連携%）になり設定トグルが統一されていることを検証"""
        self.assertIn('id="board-readonly-meta"', self.html)
        self.assertIn('id="board-formation-display"', self.html)
        self.assertIn('id="board-tactic-display"', self.html)
        self.assertNotIn('id="tactic-select-board"', self.html)
        self.assertNotIn('id="btn-toggle-manager-delegation"', self.html)
        self.assertIn('settings-switch-label', self.html)
        self.assertGreaterEqual(self.html.count('settings-switch-label'), 3)
        self.assertNotIn('布陣: 哲学合致', self.main_js)
        self.assertNotIn('戦術: 哲学合致', self.main_js)
        self.assertIn('戦術浸透度: ${fam}%', self.main_js)
        self.assertIn('チーム連携: ${chem}%', self.main_js)
        self.assertIn("getElementById('board-tactic-display')", self.main_js)
        self.assertIn('.board-readonly-meta', self.css)
        self.assertIn('.settings-switch-input:checked ~ .delegation-toggle-track', self.css)
        self.assertIn('flex: 1 1 0 !important;', self.css)
        self.assertIn('body[data-active-tab="roster"][data-roster-subtab="board"] .pitch-container', self.css)


    def test_batch5_finance_psr_sponsor_and_board_confidence(self):
        """Batch 5 (F-15〜F-18): 今季欧州放映権分離・スポンサー降格ペナルティ厳密化・D2 PO8位＆PO昇格ボーナス・信頼度0バグ修正を検証"""
        models_js = (Path(__file__).resolve().parent.parent / 'models.js').read_text(encoding='utf-8')
        main_js = (Path(__file__).resolve().parent.parent / 'main.js').read_text(encoding='utf-8')
        # F-15: 今季欧州放映権は collectEuroCompetitionTvParticipantSets([]) で来季ECT枠を混ぜない
        self.assertIn('collectEuroCompetitionTvParticipantSets([])', main_js)
        self.assertNotIn('collectEuroCompetitionTvParticipantSets(ectQualifiedIds)', main_js)
        # F-16: signedDivision 記録と isSponsorRelegationPenaltyApplicable による降格ペナルティ判定
        self.assertIn('function isSponsorRelegationPenaltyApplicable(', models_js)
        self.assertIn('signedDivision,', models_js)
        # F-17: D2 PO圏内は d2_top8（8位以内）、昇格ボーナスは d2PromotedIds/d3PromotedIds/d4PromotedIds を参照
        self.assertIn("bonus1Type: 'd2_top8'", models_js)
        self.assertIn('d2PromotedIds && d2PromotedIds.has(club.id)', models_js)
        # F-18: boardConfidence ?? 75 で 0 からの爆回復を防止
        self.assertIn('clamp((club.boardConfidence ?? 75) + delta, 0, 100)', models_js)
    def test_batch11_d2_euro_tv_psr_expenses_3d_unmount_and_attendance(self):
        """Batch 11 (M-30〜M-35): D2以下欧州放映権計上・PSR運営費加算・分割精算予算同期・3Dアンマウントseq・観客動員NaN防止・キックオフスタジアムIDを検証"""
        root = Path(__file__).resolve().parent.parent
        main_js = (root / 'main.js').read_text(encoding='utf-8')
        s3d_js = (root / 'stadium-3d.js').read_text(encoding='utf-8')
        match_js = (root / 'match-engine.js').read_text(encoding='utf-8')
        # M-30 / M-31: 欧州放映権を全ディビジョン対象にし、PSR expenses へ clubOperatingCost を含める
        self.assertIn('expenses: annualPayroll + clubOperatingCost,', main_js)
        self.assertNotIn('const euroTvShare = isLowerClub ? 0 :', main_js)
        # M-32: 分割払い・シーズン末精算時の syncTransferBudgetWithFunds
        self.assertGreaterEqual(main_js.count('syncTransferBudgetWithFunds('), 4)
        # M-33: stadium-3d.js の unmount() で mountSeq++ 実行
        unmount_pos = s3d_js.index('function unmount()')
        self.assertIn('mountSeq++;', s3d_js[unmount_pos:unmount_pos + 120])
        # M-34 / M-35: commercialBreakdown.totalAttendance 優先と homeClub.commercial.stadiumId
        self.assertIn('matchData.commercialBreakdown.totalAttendance', match_js)
        self.assertIn('homeClub.commercial && homeClub.commercial.stadiumId', match_js)
if __name__ == '__main__':
    unittest.main()
