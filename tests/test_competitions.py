from pathlib import Path
# -*- coding: utf-8 -*-
import os
import unittest
import re

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

class TestCompetitionsPhase4(unittest.TestCase):
    def setUp(self):
        with open(os.path.join(ROOT_DIR, 'competitions.js'), 'r', encoding='utf-8') as f:
            self.comp_js = f.read()
        with open(os.path.join(ROOT_DIR, 'main.js'), 'r', encoding='utf-8') as f:
            self.main_js = f.read()
        with open(os.path.join(ROOT_DIR, 'index.html'), 'r', encoding='utf-8') as f:
            self.index_html = f.read()
        with open(os.path.join(ROOT_DIR, 'style.css'), 'r', encoding='utf-8') as f:
            self.style_css = f.read()

    def test_championship_clubs_count(self):
        """2部リーグ架空24クラブが正しく定義されていること"""
        matches = re.findall(r"id:\s*'c\d{2}'", self.comp_js)
        self.assertEqual(len(matches), 24, "Championship clubs count must be 24")

    def test_european_cups_36_teams(self):
        """欧州3大カップ戦（ECT, EPC: 全8節 / ECS: 全6節）が各36チーム参加のスイス方式リーグフェーズで構成されていること"""
        self.assertIn("function initEuropeanCups36()", self.comp_js)
        self.assertIn("participants.slice(0, 36)", self.comp_js)
        self.assertIn("'ECT'", self.comp_js)
        self.assertIn("'EPC'", self.comp_js)
        self.assertIn("'ECS'", self.comp_js)
        self.assertIn("round <= targetMatchCount", self.comp_js)
        self.assertIn("'ECS', 10000, 6", self.comp_js)
        self.assertIn("renderEuroLeaguePhaseStandingsHtml", self.comp_js)

    def test_premier_league_standings_zones_and_legend(self):
        """1部リーグ順位表に左端カラーライン（zone-ucl, zone-uel, zone-rel）と下部凡例（ECT/EPC/降格）が表示されること"""
        self.assertIn("zone-ucl", self.main_js)
        self.assertIn("zone-uel", self.main_js)
        self.assertIn("zone-rel", self.main_js)
        self.assertIn("ユーロ・チャンピオンズ・トロフィー（ECT）出場権", self.main_js)
        self.assertIn("ユーロ・プレステージ・カップ（EPC）出場権", self.main_js)
        self.assertIn("セカンドディビジョン（${d2Code}）降格", self.main_js)

    def test_championship_standings_no_promo_releg_text(self):
        """2部リーグ順位表から昇格圏・降格圏の文字表示が撤廃され、1部リーグと同一テーブル構造であること"""
        self.assertIn("col-num col-played", self.main_js)
        self.assertNotIn("badge-promo", self.main_js)
        self.assertNotIn("badge-releg", self.main_js)

    def test_schedule_congestion_logic(self):
        """過密日程計算とスタミナ・怪我倍率補正が存在すること"""
        self.assertIn("checkScheduleCongestion", self.comp_js)
        self.assertIn("injuryChanceMultiplier", self.comp_js)
        self.assertIn("staminaMultiplier", self.comp_js)

    def test_style_css_rules(self):
        """style.css に順位表ゾーンおよび昇降格ハイライト用スタイルが含まれていること"""
        self.assertIn(".zone-tag-cl", self.style_css)
        self.assertIn(".zone-tag-el", self.style_css)
        self.assertIn(".zone-tag-rel", self.style_css)
        self.assertIn(".zone-promotion", self.style_css)

    def test_batch2_lower_div_init_schedule_sync_and_transfer_lookup(self):
        """Batch 2 (F-04〜F-06): 下部リーグ初期化・スケジュール統一・D3/D4移籍検索を検証"""
        with open(os.path.join(ROOT_DIR, 'match-engine.js'), 'r', encoding='utf-8') as f:
            match_js = f.read()
        with open(os.path.join(ROOT_DIR, 'models.js'), 'r', encoding='utf-8') as f:
            models_js = f.read()
        # F-04: 軽量下部クラブのsupporters/boardConfidence補完と国内クラブのensurePlayableClubStructure優先
        self.assertIn('initLightClubFields', self.comp_js)
        self.assertIn('hasIncompletePlaceholderRoster', self.comp_js)
        self.assertIn('ensurePlayableClubStructure(targetClub);', match_js)
        # F-05: プレイヤー所属下部リーグでのスケジュール共有
        self.assertIn('canReusePlayerSchedule', self.comp_js)
        # F-06: findTransferTargetWithSeller の ENG_D3 / ENG_D4 対応
        self.assertIn("category: 'ENG_D3'", models_js)
        self.assertIn("category: 'ENG_D4'", models_js)
    def test_batch3_gk_single_and_match_cup_guards(self):
        """#116 & Batch 3 (F-07〜F-10): GK二重選出防止・最終節他ディビジョン同期・観戦前played確定・欧州戦二重登録防止・無限ループガードを検証"""
        with open(os.path.join(ROOT_DIR, 'match-engine.js'), 'r', encoding='utf-8') as f:
            match_js = f.read()
        with open(os.path.join(ROOT_DIR, 'models.js'), 'r', encoding='utf-8') as f:
            models_js = f.read()
        # #116: GKとフィールド選手の厳格分離
        self.assertIn('const isGkNeeded = neededPos === \'GK\';', models_js)
        self.assertIn('score -= 9500;', models_js)
        # F-07 / F-08: currentDay.played確定がplayNextMatchweekより前、最終節スキップ時はprocessSeasonEnd前に他ディビジョン同期
        pcm_start = match_js.index('function playCurrentMatchday(')
        played_pos = match_js.index('currentDay.played = true;', pcm_start)
        next_pos = match_js.index('playNextMatchweek(skipAnimation, quickSummary);', pcm_start)
        self.assertLess(played_pos, next_pos)
        self.assertIn('advanceOtherDivisionsOnMatchday(curDayForSync ? curDayForSync.dayOfWeek : 6, true);', match_js)
        # F-09: isEuroCompType のタイポ解消と playerGapOk 内側での退避
        self.assertNotIn("'euroTrophy'", self.comp_js)
        self.assertNotIn("'euroShield'", self.comp_js)
        self.assertIn("t === 'europaCup' || t === 'conferenceCup'", self.comp_js)
        # F-10: 追いつきループの無限ループガード
        self.assertIn('catchupGuardD1 < 42', self.comp_js)
        self.assertIn('catchupGuardLower < 50', self.comp_js)
    def test_batch8_schedule_cup_labels_congestion_and_match_guards(self):
        """Batch 8 (M-07〜M-14): クイック結果保護・92クラブカップ4/5回戦表記・裏日程欧州回避・過密日程フィルタ・観戦ネタバレ防止・新季台帳・シーズン終了優先・特訓同期を検証"""
        with open(os.path.join(ROOT_DIR, 'calendar-rules.js'), 'r', encoding='utf-8') as f:
            cal_js = f.read()
        with open(os.path.join(ROOT_DIR, 'match-engine.js'), 'r', encoding='utf-8') as f:
            match_js = f.read()
        # M-07: playQuickMatchResult の開幕前必須設定＆負傷先発ブロック、startAdvancingToNextMatch の precheck 経由
        quick_start = match_js.index('function playQuickMatchResult(')
        quick_block = match_js[quick_start:quick_start + 1300]
        self.assertIn('blockIfPreseasonCommercialOrSponsorRequired', quick_block)
        self.assertIn('openMatchPrecheckModal();', quick_block)
        # M-08: 92クラブ制国内カップの R32/R16 表記が 4回戦/5回戦 であること
        self.assertIn("label: 'N-CUP 4回戦'", cal_js)
        self.assertIn("label: 'L-CUP 5回戦'", cal_js)
        self.assertIn("label: 'L-CUP 4回戦'", self.comp_js)
        # M-09: 裏日程フォールバックに !euroDaySet.has(o) があること
        self.assertGreaterEqual(cal_js.count('!euroDaySet.has(o)'), 3)
        # M-10: checkScheduleCongestion が getCalendarDayPlayerMatch で自クラブ出場を確認すること
        cong_start = self.comp_js.index('function checkScheduleCongestion(')
        cong_block = self.comp_js[cong_start:cong_start + 800]
        self.assertIn('getCalendarDayPlayerMatch(d)', cong_block)
        # M-11 / M-14: 観戦中ネタバレ防止 publishMatchdayFeed と positionTrainingCount 同期
        self.assertIn('const publishMatchdayFeed = () => {', match_js)
        self.assertIn('p.positionTrainingCount = (p.positionTrainingCount || 0) + 1;', match_js)
        # M-12 / M-13: startNextSeason の newSeasonStartDay 初期化と advanceCalendarDay のシーズン終了優先判定
        self.assertIn('const newSeasonStartDay = getCurrentCalendarDay();', self.main_js)
    def test_batch14_minor_match_comp_transfer_and_youth_polish(self):
        """Batch 14 (L-01〜L-13): WCT完了＆ファン表記・recentForm更新＆リセット・前半終了判定・カード途中出場対象・PK全員引退フォールバック・WCT再水和・重複加入防止・D2-D4入札上限・代表ポジション＆options転送・引退慰留実順位・スカウトアバター年齢順序を検証"""
        with open(os.path.join(ROOT_DIR, 'match-engine.js'), 'r', encoding='utf-8') as f:
            match_js = f.read()
        with open(os.path.join(ROOT_DIR, 'models.js'), 'r', encoding='utf-8') as f:
            models_js = f.read()
        with open(os.path.join(ROOT_DIR, 'national-teams.js'), 'r', encoding='utf-8') as f:
            nt_js = f.read()
        # L-01 / L-02 / L-04 / L-06
        self.assertIn('if (roundNum >= 3) comp.completed = true;', match_js)
        self.assertIn('totalPreFanGain.toLocaleString()', match_js)
        self.assertIn("if (min >= 45 && matchLiveState.status === 'FIRST_HALF')", match_js)
        self.assertIn('const buildCardCandidates = (starters, subEvents) => {', match_js)
        # L-03 / L-07 / L-08
        self.assertIn('if (nonRetired.length === 0) {', self.comp_js)
        self.assertIn('pre.participants = pre.participants.map', self.comp_js)
        self.assertIn('club.recentForm = [];', self.main_js)
        # L-09 / L-10 / L-11 / L-12 / L-13
        self.assertIn('!playerClub.players.some(existing => existing && existing.id === target.id)', self.main_js)
        self.assertIn("if (buyerDivKey === 'd4')", self.main_js)
        self.assertIn('player.primaryPosition || player.pos || player.position', nt_js)
        self.assertIn('function selectAllNationalSquads(countries, clubs, getOvrFn, options = {})', nt_js)
        self.assertIn('delete prospect.avatarData;', models_js)
    def test_d1_calendar_rebalance_no_festive_midweek_and_spring_distribution(self):
        """D1日程再配分: Festive期間(12/22-1/4)に余分な火水ミッドウィークを追加せず、3〜5月へ分散され全ディビジョン中2日以上を維持すること"""
        cal_js = (Path(__file__).resolve().parent.parent / 'calendar-rules.js').read_text(encoding='utf-8')
        self.assertIn('if (!isD2 && o >= boxingOff - 4 && o <= newYearOff + 3) continue;', cal_js)
        self.assertIn('const usedMidweekMonths = new Set();', cal_js)
        self.assertIn('const ncupLateWeeks = new Set(', cal_js)
    def test_spain_league_step_a_data_calendar_and_euro_symmetry(self):
        """スペインリーグ ステップA: COUNTRY_LEAGUE_CONFIGS・ESP-D2(22クラブ)・スペインダービー9カード・ESP日程(冬期中断/S-CUP/42節)・欧州枠対称化が定義されていること"""
        root = Path(__file__).resolve().parent.parent
        data_js = (root / 'data.js').read_text(encoding='utf-8')
        comp_js = (root / 'competitions.js').read_text(encoding='utf-8')
        cal_js = (root / 'calendar-rules.js').read_text(encoding='utf-8')
        self.assertIn('const COUNTRY_LEAGUE_CONFIGS = {', data_js)
        self.assertIn("domesticCupCode: 'S-CUP'", data_js)
        for key in ['el_clasico', 'madrid_derby', 'barcelona_derby', 'seville_derby', 'basque_derby', 'valencia_regional_derby', 'valencia_city_derby', 'galician_derby', 'asturian_derby']:
            self.assertIn(f"key: '{key}'", data_js)
        self.assertIn('const SPAIN_D2_CLUBS_DEFINITIONS = [', comp_js)
        self.assertIn("id: 'es_d2_22'", comp_js)
        self.assertIn('const foreignBigFiveLists = [', comp_js)
        self.assertIn('const hasWinterBreak =', cal_js)
        self.assertIn('winterBreakSet', cal_js)
    def test_spain_league_step_b_ui_scup_promotion_and_save_compat(self):
        """スペインリーグ ステップB: 国選択タブ・S-CUP(64クラブ/R64)・ESP昇降格・activeCountryセーブ互換が実装されていること"""
        root = Path(__file__).resolve().parent.parent
        html = (root / 'index.html').read_text(encoding='utf-8')
        comp_js = (root / 'competitions.js').read_text(encoding='utf-8')
        main_js = (root / 'main.js').read_text(encoding='utf-8')
        storage_js = (root / 'storage.js').read_text(encoding='utf-8')
        self.assertIn('id="intro-country-toggle"', html)
        self.assertIn('data-intro-country="ESP"', html)
        self.assertIn('function buildSpanishRegionalCupClubs(', comp_js)
        self.assertIn("const cupCode = (cfg && cfg.domesticCupCode) || 'S-CUP';", comp_js)
        self.assertIn("R64: 'R32'", comp_js)
        self.assertIn('Array.isArray(gameState.competitions.nationalCup.rounds.R64)', comp_js)
        self.assertIn('function getPlayableD1IntroClubDefinitions(', main_js)
        self.assertIn("activeCountry: (typeof getActiveCountry === 'function'", storage_js)
    def test_spain_ui_polish_emblem_non_eu_currency_and_scup_bracket(self):
        """ESP UI仕上げ: 1部エンブレム補完・EU外枠(上限3名)＆HG表記切替・€通貨統一・S-CUP R64ブラケット・UI国別同期が実装されていること"""
        root = Path(__file__).resolve().parent.parent
        data_js = (root / 'data.js').read_text(encoding='utf-8')
        models_js = (root / 'models.js').read_text(encoding='utf-8')
        comp_js = (root / 'competitions.js').read_text(encoding='utf-8')
        main_js = (root / 'main.js').read_text(encoding='utf-8')
        html = (root / 'index.html').read_text(encoding='utf-8')
        self.assertIn('function getCurrencySymbol(', data_js)
        self.assertIn('const EU_EEA_NATIONALITIES = new Set([', data_js)
        self.assertIn('ESP_MAX_NON_EU_SLOTS: 3', data_js)
        self.assertIn('function isPlayerEuEligible(', models_js)
        self.assertIn("const ruleMode = (activeCfg && activeCfg.registrationRule)", models_js)
        self.assertIn("['R64', 'R32', 'R16', 'QF', 'SF', 'FINAL']", comp_js)
        self.assertIn('function syncCountryAwareUiControls()', main_js)
        self.assertIn('badge-non-eu', main_js)
        self.assertIn('id="roster-hg-badge"', html)
    def test_spain_market_symmetry_youth_scout_and_remaining_english_labels(self):
        """選手市場・海外市場対称化・ユーススカウト国内化・残存イングランド表記解消が実装されていること"""
        root = Path(__file__).resolve().parent.parent
        data_js = (root / 'data.js').read_text(encoding='utf-8')
        comp_js = (root / 'competitions.js').read_text(encoding='utf-8')
        models_js = (root / 'models.js').read_text(encoding='utf-8')
        main_js = (root / 'main.js').read_text(encoding='utf-8')
        html = (root / 'index.html').read_text(encoding='utf-8')
        self.assertIn('function getActiveHomeNationality(', data_js)
        self.assertIn('function getYouthScoutRegionDef(', data_js)
        self.assertIn("name: 'スペイン国内'", data_js)
        self.assertIn('function getEuropeanMajorClubDefinitions()', comp_js)
        self.assertIn("const BIG_FOUR_COUNTRIES = new Set(['ENG', 'ESP', 'ITA', 'GER', 'FRA']);", models_js)
        self.assertIn('value="EUR_ENG"', html)
        self.assertIn("if (up === 'ENG' || raw === 'イングランド') return 'EUR_ENG';", main_js)
        self.assertIn('mCountryName', main_js)
        self.assertIn('mCountryCode', main_js)
    def test_cross_country_offseason_gm_job_offers_and_switch(self):
        """オフシーズンGMオファー拡張: 実績に応じた他国1部オファー生成(ENG↔ESP)と受諾時のactiveCountry・リーグ切替が実装されていること"""
        root = Path(__file__).resolve().parent.parent
        data_js = (root / 'data.js').read_text(encoding='utf-8')
        main_js = (root / 'main.js').read_text(encoding='utf-8')
        self.assertIn('function formatMoney(kPounds, countryCode = null)', data_js)
        self.assertIn('function getDivisionCode(divKey, countryCode = null)', main_js)
        self.assertIn('function buildCountryD1ClubsForTransfer(', main_js)
        self.assertIn('delete gameState.competitions.championship;', main_js)
        self.assertIn('海外挑戦 ·', main_js)
    def test_big5_step1_ita_ger_fra_data_calendar_relegation_playoff_and_rules(self):
        """Big5 ステップ1: ITA/GER/FRA設定・D2(56クラブ)・ダービー16カード・34節日程/冬期中断・EU外/無制限ルール・18クラブ制2レグ入れ替え戦が実装されていること"""
        root = Path(__file__).resolve().parent.parent
        data_js = (root / 'data.js').read_text(encoding='utf-8')
        comp_js = (root / 'competitions.js').read_text(encoding='utf-8')
        cal_js = (root / 'calendar-rules.js').read_text(encoding='utf-8')
        models_js = (root / 'models.js').read_text(encoding='utf-8')
        for code in ["domesticCupCode: 'I-CUP'", "domesticCupCode: 'G-CUP'", "domesticCupCode: 'F-CUP'", "registrationRule: 'open'", 'maxForeignSlots: 4']:
            self.assertIn(code, data_js)
        for dkey in ['milan_derby', 'derby_d_italia', 'rome_derby', 'der_klassiker', 'revierderby', 'le_classique', 'rhone_derby']:
            self.assertIn(f"key: '{dkey}'", data_js)
        self.assertIn('const ITALY_D2_CLUBS_DEFINITIONS = [', comp_js)
        self.assertIn('const GERMANY_D2_CLUBS_DEFINITIONS = [', comp_js)
        self.assertIn('const FRANCE_D2_CLUBS_DEFINITIONS = [', comp_js)
        self.assertIn('function runRelegationPlayoffTwoLeg(', comp_js)
        self.assertIn('function buildRegionalCupClubs(', comp_js)
        self.assertIn('const isShort34 = (rounds <= 34);', cal_js)
        self.assertIn("const isOpenRule = ruleMode === 'open';", models_js)
    def test_big5_step2_five_country_ui_relegation_legend_and_cross_country_gm(self):
        """Big5 ステップ2: 新規キャリア5カ国タブ・openルールUI非表示・18クラブ制入れ替え戦凡例・5カ国間GMオファーが実装されていること"""
        root = Path(__file__).resolve().parent.parent
        html = (root / 'index.html').read_text(encoding='utf-8')
        main_js = (root / 'main.js').read_text(encoding='utf-8')
        for cc in ['ENG', 'ESP', 'ITA', 'GER', 'FRA']:
            self.assertIn(f'data-intro-country="{cc}"', html)
        self.assertIn('欧州5大リーグ 全246クラブ', html)
        self.assertIn('function detectCountryCodeFromClubId(', main_js)
        self.assertIn('入れ替え戦（vs ${d2Code} 3位・2レグ）', main_js)
        self.assertIn('3位: 昇格入れ替え戦（vs ${d1Code} 16位・2レグ）', main_js)
        self.assertIn("nonHgBadgeEl.classList.toggle('hidden', isOpenRule);", main_js)
        self.assertIn('const foreignCountries = allPlayableCountries.filter(cc => cc !== currentCountry);', main_js)

    def test_big5_hardcode_audit_fixes_regression(self):
        """5大リーグ残存ハードコード監査10件の修正（国内カップ解決・トロフィー判定/棚・特集ニュース・スタジアムsummary・対話デフォルト変換・HTML見出し）を検証"""
        import json as _json
        from tests import test_four_divisions as t4
        root = Path(__file__).resolve().parent.parent
        html = (root / 'index.html').read_text(encoding='utf-8')
        self.assertNotIn('ENG-D1 / GM就任', html)
        self.assertIn('欧州5大リーグ / GM就任', html)

        script = r"""
const origLog = console.log;
console.log = () => {};
console.warn = () => {};

const cupKeys = ['E-CUP', 'N-CUP', 'S-CUP', 'I-CUP', 'G-CUP', 'F-CUP'].map(sc => resolveCompKeyFromObj({ shortCode: sc }));
const badSummaries = (typeof STADIUM_PRESETS !== 'undefined' ? STADIUM_PRESETS : [])
  .filter(p => p && typeof p.summary === 'string' && p.summary.includes('£'))
  .map(p => p.id);
const d2Slots = ['ENG-D2 優勝', 'ESP-D2 優勝', 'ITA-D2 優勝', 'GER-D2 優勝', 'FRA-D2 優勝']
  .map(t => getClubTrophySlotKeyByTitle(t));

setupNewGame('de01');
const gerCabinetHtml = buildClubTrophyCabinetHtml([]);
const gerTable = getLeagueClubsByDivision('d1');
gameState.newsFeed = [];
gameState._lastFeatureColumnWeek = -1;
generateFeatureColumnNews(6, gerTable, 'GER-D1', getPlayerClub());
const gerNewsHeadline = (gameState.newsFeed[0] && gameState.newsFeed[0].headline) || '';

let dlgLocalized = '';
if (typeof DialogueLoader !== 'undefined' && typeof DialogueLoader.formatTemplate === 'function') {
  dlgLocalized = DialogueLoader.formatTemplate('{divLabel} {cost}', {}, { divLabel: 'ENG-D1', cost: '£1.5M' });
}

console.log = origLog;
console.log(JSON.stringify({ cupKeys, badSummaries, d2Slots, gerCabinetHtml, gerNewsHeadline, dlgLocalized }));
"""
        out = _json.loads(t4.run_vm_test(script).strip())
        self.assertEqual(out['cupKeys'], ['nationalCup'] * 6)
        self.assertEqual(out['badSummaries'], [])
        self.assertEqual(out['d2Slots'], ['league_d2'] * 5)
        self.assertIn('GER-D1', out['gerCabinetHtml'])
        self.assertIn('GER-D2', out['gerCabinetHtml'])
        self.assertNotIn('ENG-D3 / D4', out['gerCabinetHtml'])
        self.assertIn('ECT出場圏', out['gerNewsHeadline'])
        self.assertNotIn('昇格・PO争い圏', out['gerNewsHeadline'])
        if out['dlgLocalized']:
            self.assertEqual(out['dlgLocalized'], 'GER-D1 €1.5M')

    def test_competition_round_turnover_profiles_cup_gk_and_congestion_boost(self):
        """大会×ラウンド別ターンオーバー(L0〜L3)・自チーム監督自動適用・カップGK枠・過密日程1.25倍疲労補正を検証"""
        import json as _json
        from tests import test_four_divisions as t4

        script = r"""
const origLog = console.log;
console.log = () => {};
console.warn = () => {};

setupNewGame('manchester_b');
const pClub = getPlayerClub();
const cpuClub = getLeagueClubsByDivision('d1').find(c => c && !c.isPlayer);
const templateP = cpuClub.players.find(p => p && p.pos === 'CM') || cpuClub.players[1];

const makeMockPlayer = (id, ovr, apps, fatigue = 15, age = 26) => ({
  ...templateP,
  id,
  pos: 'CM',
  primaryPosition: 'CM',
  mainPositions: ['CM'],
  subPositions: [],
  ovr,
  pac: ovr, sho: ovr, pas: ovr, dri: ovr, def: ovr, phy: ovr, sta: 75,
  fatigue,
  appearances: apps,
  age,
  injuryDays: 0,
  injuryWeeks: 0,
  onIntlDuty: false,
  isRetired: false,
  loanStatus: null,
  suspensionMatches: {}
});

// 1. resolveTurnoverProfile matrix checks
const profiles = {
  ncupR32CpuD1: resolveTurnoverProfile('nationalCup', { isCpuTurnover: true, roundKey: 'R32', clubDivision: 'd1' }),
  ncupR32Player: resolveTurnoverProfile('nationalCup', { isCpuTurnover: false, roundKey: 'R32', clubDivision: 'd1' }),
  ncupQfPlayer: resolveTurnoverProfile('nationalCup', { isCpuTurnover: false, roundKey: 'QF', clubDivision: 'd1' }),
  ncupFinalCpu: resolveTurnoverProfile('nationalCup', { isCpuTurnover: true, roundKey: 'FINAL', clubDivision: 'd1' }),
  lcupR32Cpu: resolveTurnoverProfile('leagueCup', { isCpuTurnover: true, roundKey: 'R32' }),
  lcupQfPlayer: resolveTurnoverProfile('leagueCup', { isCpuTurnover: false, roundKey: 'QF' }),
  eftR1Cpu: resolveTurnoverProfile('leagueTrophy', { isCpuTurnover: true, roundKey: 'R1' }),
  eftFinalPlayer: resolveTurnoverProfile('leagueTrophy', { isCpuTurnover: false, roundKey: 'FINAL' }),
  ectLpCpu: resolveTurnoverProfile('championsCup', { isCpuTurnover: true, roundKey: 'LP' }),
  epcLpPlayer: resolveTurnoverProfile('europaCup', { isCpuTurnover: false, roundKey: 'LP' }),
  epcQfPlayer: resolveTurnoverProfile('europaCup', { isCpuTurnover: false, roundKey: 'QF' }),
  ecsLpCpu: resolveTurnoverProfile('conferenceCup', { isCpuTurnover: true, roundKey: 'LP' }),
  ecsLpPlayer: resolveTurnoverProfile('conferenceCup', { isCpuTurnover: false, roundKey: 'LP' }),
  ecsQfCpu: resolveTurnoverProfile('conferenceCup', { isCpuTurnover: true, roundKey: 'QF' }),
  wctPlayer: resolveTurnoverProfile('preseasonCup', { isCpuTurnover: false, roundKey: 'WCT' }),
};

// 2. Score comparison: early cup rotates reserve in, final/league/ECT keeps core
const starterCore = makeMockPlayer('p_core', 82, 30, 15, 27);
const reserveYouth = makeMockPlayer('p_res', 74, 4, 15, 20);

const scoreCheck = {};
for (const [key, cat, opts] of [
  ['leagueCpu', 'league', { isCpuTurnover: true }],
  ['ectCpu', 'championsCup', { isCpuTurnover: true, roundKey: 'LP' }],
  ['ncupEarlyCpu', 'nationalCup', { isCpuTurnover: true, roundKey: 'R32' }],
  ['ncupEarlyPlayer', 'nationalCup', { isCpuTurnover: false, roundKey: 'R32' }],
  ['ncupFinalPlayer', 'nationalCup', { isCpuTurnover: false, roundKey: 'FINAL' }],
  ['lcupEarlyCpu', 'leagueCup', { isCpuTurnover: true, roundKey: 'R32' }],
  ['eftEarlyCpu', 'leagueTrophy', { isCpuTurnover: true, roundKey: 'R1' }],
]) {
  const sc = calculateSlotPlayerScore(starterCore, 'CM', cat, opts);
  const sr = calculateSlotPlayerScore(reserveYouth, 'CM', cat, opts);
  scoreCheck[key] = { core: sc, reserve: sr, reservePreferred: sr > sc };
}

// 3. Congestion 1.25x fatigue penalty check
const tiredPlayer = makeMockPlayer('p_tired', 80, 15, 65, 25);
const normalScore = calculateSlotPlayerScore(tiredPlayer, 'CM', 'league', { isCpuTurnover: false, isCongested: false });
const congestedScore = calculateSlotPlayerScore(tiredPlayer, 'CM', 'league', { isCpuTurnover: false, isCongested: true });
const penaltyDiff = +(normalScore - congestedScore).toFixed(4); // base penalty at ftg=65 for player L0 is 8 -> +25% = +2.0

// 4. Cup GK priority in early round vs 1st GK in FINAL
const gks = pClub.players.filter(p => p && p.pos === 'GK' && !p.isRetired).sort((a, b) => getPlayerOverallRating(b) - getPlayerOverallRating(a));
let cupGkEarlyPickedSecond = false;
let cupGkFinalPickedFirst = false;
if (gks.length >= 2) {
  gks[0].appearances = 20; gks[0].fatigue = 10; gks[0].injuryDays = 0; gks[0].injuryWeeks = 0;
  gks[1].appearances = 2;  gks[1].fatigue = 10; gks[1].injuryDays = 0; gks[1].injuryWeeks = 0;
  const g0Ovr = getPlayerOverallRating(gks[0]);
  const g1Ovr = getPlayerOverallRating(gks[1]);
  if (g0Ovr - g1Ovr > 10) {
    // テスト用にOVR差を6に調整
    for (const k of ['pac','sho','pas','dri','def','phy']) gks[1][k] = Math.max(40, (gks[0][k] || 75) - 6);
    gks[1].ovr = g0Ovr - 6;
  }
  optimizeClubStarters(pClub, 'nationalCup', { roundKey: 'R32', isCongested: false });
  const earlyStarterGk = pClub.players.find(p => p.isStarter && p.assignedPos === 'GK');
  cupGkEarlyPickedSecond = Boolean(earlyStarterGk && earlyStarterGk.id === gks[1].id);

  optimizeClubStarters(pClub, 'nationalCup', { roundKey: 'FINAL', isCongested: false });
  const finalStarterGk = pClub.players.find(p => p.isStarter && p.assignedPos === 'GK');
  cupGkFinalPickedFirst = Boolean(finalStarterGk && finalStarterGk.id === gks[0].id);
}

// 5. Calendar auto-resolution & congestion detection via applyManagerPreMatchDelegation
const cupDay = (gameState.calendar || []).find(d => d && d.isCupMatchDay && d.cupCompType === 'nationalCup' && d.cupRoundKey === 'R32');
let resolvedCupCtx = null;
if (cupDay) {
  gameState.currentDayIndex = cupDay.dayIndex;
  resolvedCupCtx = resolveCurrentMatchContextForClub(pClub);
  applyManagerPreMatchDelegation(pClub, false);
}

console.log = origLog;
console.log(JSON.stringify({ profiles, scoreCheck, penaltyDiff, cupGkEarlyPickedSecond, cupGkFinalPickedFirst, resolvedCupCtx }));
"""
        out = _json.loads(t4.run_vm_test(script).strip())
        pr = out['profiles']
        self.assertEqual(pr['ncupR32CpuD1']['level'], 3)
        self.assertTrue(pr['ncupR32CpuD1']['allowCupGk'])
        self.assertEqual(pr['ncupR32Player']['level'], 2)
        self.assertTrue(pr['ncupR32Player']['allowCupGk'])
        self.assertEqual(pr['ncupQfPlayer']['level'], 1)
        self.assertEqual(pr['ncupFinalCpu']['level'], 0)
        self.assertEqual(pr['lcupR32Cpu']['level'], 3)
        self.assertEqual(pr['lcupQfPlayer']['level'], 1)
        self.assertEqual(pr['eftR1Cpu']['level'], 3)
        self.assertEqual(pr['eftFinalPlayer']['level'], 0)
        self.assertEqual(pr['ectLpCpu']['level'], 0)
        self.assertEqual(pr['epcLpPlayer']['level'], 1)
        self.assertEqual(pr['epcQfPlayer']['level'], 0)
        self.assertEqual(pr['ecsLpCpu']['level'], 2)
        self.assertEqual(pr['ecsLpPlayer']['level'], 1)
        self.assertEqual(pr['ecsQfCpu']['level'], 0)
        self.assertEqual(pr['wctPlayer']['level'], 2)

        sc = out['scoreCheck']
        self.assertFalse(sc['leagueCpu']['reservePreferred'])
        self.assertFalse(sc['ectCpu']['reservePreferred'])
        self.assertFalse(sc['ncupFinalPlayer']['reservePreferred'])
        self.assertTrue(sc['ncupEarlyCpu']['reservePreferred'])
        self.assertTrue(sc['ncupEarlyPlayer']['reservePreferred'])
        self.assertTrue(sc['lcupEarlyCpu']['reservePreferred'])
        self.assertTrue(sc['eftEarlyCpu']['reservePreferred'])

        self.assertAlmostEqual(out['penaltyDiff'], 2.0, places=3)
        self.assertTrue(out['cupGkEarlyPickedSecond'])
        self.assertTrue(out['cupGkFinalPickedFirst'])
        if out['resolvedCupCtx']:
            self.assertEqual(out['resolvedCupCtx']['compCategory'], 'nationalCup')
            self.assertEqual(out['resolvedCupCtx']['roundKey'], 'R32')
if __name__ == '__main__':
    unittest.main()
