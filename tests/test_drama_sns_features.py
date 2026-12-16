import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def read_text(filename: str) -> str:
    return (ROOT / filename).read_text(encoding='utf-8')


class TestPhase1DramaAndSnsFeatures(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = read_text('index.html')
        cls.data_js = read_text('data.js')
        cls.models_js = read_text('models.js')
        cls.cinematic_js = read_text('cinematic.js')
        cls.dialogue_js = read_text('secretary-dialogue.js')
        cls.match_js = read_text('match-engine.js')
        cls.storage_js = read_text('storage.js')
        cls.main_js = read_text('main.js')
        cls.css = read_text('style.css')

    def test_1_derby_and_sns_data_definitions(self):
        """ダービーマッチ定義とSNSアカウント辞書が存在し規約違反がないこと"""
        for sym in ['DERBY_MATCHUPS', 'LONDON_DERBY_CLUB_IDS', 'SNS_ACCOUNT_POOLS']:
            self.assertIn(sym, self.data_js)
        for label in ['マンチェスター・ダービー', 'ノースロンドン・ダービー', 'マージーサイド・ダービー', 'ロンドン・ダービー']:
            self.assertIn(label, self.data_js)

        emoji_pattern = re.compile(r'[\U0001F300-\U0001FAFF\u2600-\u27BF]')
        self.assertIsNone(emoji_pattern.search(self.data_js[self.data_js.index('DERBY_MATCHUPS'):]))

    def test_2_big_match_kickoff_cinematic_and_eve_dialogue(self):
        """ビッグマッチ演出・前夜秘書セリフ・特別試合判定が実装されていること"""
        self.assertIn("type === 'big_match_kickoff'", self.cinematic_js)
        self.assertIn('cinematic-matchup-stage', self.cinematic_js)
        self.assertIn("case 'special_match_eve':", self.dialogue_js)
        self.assertIn('specialTurnoutBonus', self.models_js)

        for sym in [
            'function evaluateSpecialFixtureContext(',
            'function maybeTriggerSpecialMatchEveBriefing(',
            'function computeHeadToHeadText(',
            'function getClubTopPlayer(',
        ]:
            self.assertIn(sym, self.main_js)

        self.assertIn("type: 'big_match_kickoff'", self.match_js)
        self.assertIn('matchday-special-banner', self.main_js)

    def test_3_gm_mobile_comm_panel_dom_and_3_tabs(self):
        """本部通信パネルがスマホ風3タブ（メッセージ・ニュース・SNS）構成であること"""
        for elem_id in [
            'office-comm-panel',
            'comm-phone-statusbar',
            'comm-phone-carrier',
            'comm-phone-date',
            'office-comm-tab-messages',
            'office-comm-tab-news',
            'office-comm-tab-sns',
            'office-sns-badge',
            'office-sns-controls',
            'sns-filter-select',
            'office-sns-trends',
            'office-sns-list',
        ]:
            self.assertIn(f'id="{elem_id}"', self.html)

        for func in [
            'function addSnsPost(',
            'function toggleSnsPostLike(',
            'function generateEventSnsReactions(',
        ]:
            self.assertIn(func, self.main_js)

        for ev in ['career_start', 'match_result', 'player_signing', 'youth_promotion', 'player_departure', 'commercial_confirmed', 'manager_appointed']:
            self.assertIn(ev, self.main_js + '\n' + self.match_js)

    def test_4_sns_persistence_and_clean_styles(self):
        """storage.jsでSNSフィードが保存・復元され、CSSが規則準拠であること"""
        self.assertIn('snsFeed:', self.storage_js)
        self.assertIn('snsUnreadCount:', self.storage_js)
        self.assertIn('Array.isArray(gameState.snsFeed)', self.storage_js)

        for cls in [
            '.comm-phone-statusbar',
            '.office-sns-list',
            '.sns-post-row',
            '.sns-like-btn',
            '.matchday-special-banner',
            '.cinematic-matchup-stage',
        ]:
            self.assertIn(cls, self.css)

        emoji_pattern = re.compile(r'[\U0001F300-\U0001FAFF\u2600-\u27BF]')
        sns_section = self.main_js[self.main_js.index('function addSnsPost('):]
        self.assertIsNone(emoji_pattern.search(sns_section))

    def test_5_phase2_milestones_retirement_ceremony_and_retired_numbers(self):
        """Phase 2: 節目演出・レジェンド引退セレモニー・永久欠番の除外と表示を検証"""
        for cin_type in ["type === 'player_milestone'", "type === 'legend_retirement'"]:
            self.assertIn(cin_type, self.cinematic_js)

        self.assertIn('retiredNumbers', self.models_js)
        self.assertIn('retiredNumbers', self.storage_js)
        self.assertIn('activeDramaPromises', self.storage_js)

        for sym in [
            'function isClubRetirementLegend(',
            'function buildRetiredLegendsList(',
            'function retireClubSquadNumber(',
            'function triggerLegendRetirementCeremony(',
        ]:
            self.assertIn(sym, self.main_js)

        self.assertIn('hof-retired-list', self.main_js)
        self.assertIn('.hof-retired-list', self.css)
        self.assertIn('cinematic-milestone-tag', self.css)
        self.assertIn('cinematic-retired-num', self.css)

    def test_6_phase2_drama_consultations_and_promise_tracking(self):
        """Phase 2: ドラマ系1on1面談(D1-D4)と約束履行フォローおよび既存相談保持を検証"""
        for sym in [
            'function buildManagerConsultation(',
            'function buildCoachConsultation(',
            'function buildPlayerConsultation(',
            'function buildConflictArbitrationEvent(',
            'function getPlayerRecentLossStreak(',
            'function buildDramaConsultationEvent(',
            'function resolveDramaConsultationDecision(',
            'function evaluateDramaPromisesAfterMatch(',
        ]:
            self.assertIn(sym, self.main_js)

        for scen in ['D1_SLUMP_MEETING', 'D2_CAPTAIN_LOCKER', 'D3_STAR_TRANSFER_TALK', 'D4_YOUTH_AMBITION']:
            self.assertIn(scen, self.main_js)

    def test_7_phase3_season_review_digest(self):
        """Phase 3: 年間アワード・シーズン振り返り3連続ダイジェスト演出とSNS連携を検証"""
        self.assertIn("type === 'season_digest'", self.cinematic_js)
        self.assertIn('cinematic-digest-step', self.cinematic_js)
        self.assertIn('.cinematic-digest-media-col', self.css)
        self.assertIn('.cinematic-digest-rank', self.css)
        self.assertIn('function enqueueSeasonReviewDigest(', self.main_js)
        self.assertIn("'season_review_digest'", self.main_js)

        proc_start = self.main_js.index('function processSeasonEnd(')
        proc_end = self.main_js.index('function calculatePlayerDemandSalary(', proc_start)
        proc_block = self.main_js[proc_start:proc_end]
        self.assertIn('enqueueSeasonReviewDigest(', proc_block)

    def test_8_phase3_deadline_day_ticker_21h_and_24h_summary(self):
        """Phase 3: デッドラインデイ速報ティッカー＆一覧展開・21:00警告・24:00閉幕総括を検証"""
        self.assertIn('id="deadline-ticker-bar"', self.html)
        self.assertIn('id="deadline-ticker-list"', self.html)
        self.assertIn('.deadline-ticker-bar', self.css)
        self.assertIn('.deadline-ticker-list', self.css)
        self.assertIn('.deadline-ticker-row', self.css)
        self.assertIn('tickerExpanded', self.main_js)
        self.assertIn("type === 'deadline_closed'", self.cinematic_js)
        self.assertIn('windowTransferRecap', self.storage_js)

        self.assertIn("case 'deadline_21h_warning':", self.dialogue_js)
        self.assertIn("case 'deadline_closed':", self.dialogue_js)

        for sym in [
            'function recordWindowTransferRecap(',
            'function pushDeadlineTickerItem(',
            'function openDeadline21hWarningModal(',
            'function buildTransferWindowSummary(',
            'function triggerDeadlineWindowClosedSummary(',
        ]:
            self.assertIn(sym, self.main_js)

        self.assertIn("'deadline_21h_warning'", self.main_js)
        self.assertIn("'deadline_window_closed'", self.main_js)

    def test_9_iphone_fullscreen_and_sns_account_avatars(self):
        """iPhone風筐体UI（最下部で全体収容）とSNS個別アカウントアイコン・サポーター増量を検証"""
        self.assertGreaterEqual(self.data_js.count("handle: '@"), 28)
        for id_name in ['comm-phone-statusbar', 'comm-phone-time', 'comm-phone-homebar']:
            self.assertIn(f'id="{id_name}"', self.html)
        for removed_id in ['btn-phone-fullscreen', 'comm-phone-backdrop']:
            self.assertNotIn(f'id="{removed_id}"', self.html)
        self.assertIn('comm-phone-island', self.html)
        self.assertIn('comm-phone-battery-pill', self.html)
        self.assertNotIn('.is-phone-fullscreen', self.css)
        self.assertNotIn('setCommPhoneFullscreen', self.main_js)
        for cls in ['.comm-phone-island', '.comm-phone-battery-pill', '.office-comm-panel.gm-phone-shell', '.comm-phone-viewport', '.btn-phone-back', '.sns-avatar-svg', '.sns-media-icon-svg', '.sns-verified-badge']:
            self.assertIn(cls, self.css)
        panel_start = self.html.index('id="office-comm-panel"')
        panel_end = self.html.index('</section>', panel_start)
        panel_block = self.html[panel_start:panel_end]
        self.assertIn('comm-phone-viewport', panel_block)
        self.assertIn('id="comm-detail-sheet-overlay"', panel_block)
        self.assertIn('class="btn-phone-back mono"', panel_block)
        for fn in ['function buildSnsFanPixelAvatarSvg(', 'function buildSnsMediaIconSvg(', 'function buildSnsAccountAvatarHtml(']:
            self.assertIn(fn, self.main_js)

        emoji_pattern = re.compile(r'[\U0001F300-\U0001FAFF\u2600-\u27BF]')
        self.assertIsNone(emoji_pattern.search(self.data_js[self.data_js.index('SNS_ACCOUNT_POOLS'):]))
        self.assertIsNone(emoji_pattern.search(self.main_js[self.main_js.index('function addSnsPost('):]))

    def test_10_dynamic_sns_generation_system(self):
        """動的SNS生成システム（4系統ペルソナ・辞書・generateSnsPosts・重複防止・規約遵守）を検証"""
        self.assertIn('const SNS_DYNAMIC_DICTIONARY =', self.data_js)
        self.assertIn('transfer: [', self.data_js[self.data_js.index('SNS_ACCOUNT_POOLS'):])
        for persona in ['official:', 'transfer:', 'media:', 'fan:']:
            self.assertIn(persona, self.data_js[self.data_js.index('SNS_DYNAMIC_DICTIONARY'):])
        for scenario in ['shortlist_leak:', 'outgoing_offer_leak:', 'incoming_offer_leak:', 'expiring_contract:', 'match_analysis_xg_win:', 'match_analysis_possession_tactic:', 'manager_criticism:', 'injury_impact:']:
            self.assertIn(scenario, self.data_js[self.data_js.index('SNS_DYNAMIC_DICTIONARY'):])

        self.assertIn('id="sns-filter-select"', self.html)
        self.assertIn('<option value="transfer">移籍</option>', self.html)
        for fn in [
            'function ensureSnsRecentHistory(',
            'function isSnsBodyDuplicate(',
            'function composeDynamicSnsPost(',
            'function extractSnsGameContext(',
            'function generateSnsPosts(',
        ]:
            self.assertIn(fn, self.main_js)

        self.assertIn('snsRecentSignatures', self.storage_js)
        self.assertIn('snsRecentPartKeys', self.storage_js)

        dict_block = self.data_js[self.data_js.index('SNS_DYNAMIC_DICTIONARY'):]
        emoji_pattern = re.compile(r'[\U0001F300-\U0001FAFF\u2600-\u27BF]')
        self.assertIsNone(emoji_pattern.search(dict_block))
        self.assertNotIn('【', dict_block)
        self.assertNotIn('】', dict_block)

    def test_11_sns_x_style_position_short_batch(self):
        """X風短文・ポジション別語彙分離・括弧排除・15〜25件バッチ＆40件上限を検証"""
        self.assertIn('const SNS_POSITION_LEXICON =', self.data_js)
        lex_block = self.data_js[self.data_js.index('const SNS_POSITION_LEXICON ='):self.data_js.index('const SNS_DYNAMIC_DICTIONARY =')]
        for grp in ['GK:', 'DF:', 'MF:', 'FW:']:
            self.assertIn(grp, lex_block)
        gk_block = lex_block[lex_block.index('GK:'):lex_block.index('DF:')]
        self.assertIn('守護神', gk_block)
        self.assertIn('最後の砦', gk_block)
        for forbid in ['エース', '点取り屋', '攻撃の軸', '切り込み隊長']:
            self.assertNotIn(forbid, gk_block)

        dict_block = self.data_js[self.data_js.index('SNS_DYNAMIC_DICTIONARY'):]
        for s in re.findall(r"'([^']*)'", dict_block):
            for br in ['（', '）', '(', ')', '【', '】', '[', ']']:
                self.assertNotIn(br, s)

        for fn in ['function resolveSnsPositionGroup(', 'function getSnsPositionTerms(', 'function sanitizeSnsPostBody(']:
            self.assertIn(fn, self.main_js)
        self.assertIn('state.snsFeed = state.snsFeed.slice(0, 40)', self.main_js)
        self.assertIn('white-space: pre-line;', self.css)

    def test_12_transfer_realism_avatar_press_and_roster_buttons(self):
        """移籍格上限・レンタル先適正化・オファー後アバター保持・獲得会見ポジション別・ロスターボタン判定を検証"""
        for fn in [
            'function buildOfferPlayerAvatarSnapshot(',
            'function isClubSecondDivision(',
            'function getClubRealisticMaxTransferFee(',
            'function canClubRealisticallyBidForPlayer(',
        ]:
            self.assertIn(fn, self.main_js)
        self.assertIn('lowerTierLoanPool', self.main_js)
        self.assertIn('playerAvatarSnapshot', self.main_js)
        self.assertIn('resolveOfferPlayerVisual', self.main_js)

        for stance in ['守護神起用宣言', '守備の要に指名', '中盤の心臓に指名', 'エース起用宣言']:
            self.assertIn(stance, self.main_js)

        self.assertIn("if (e.target.closest('.col-action') || e.target.closest('.action-btn-grid'))", self.main_js)
        self.assertIn('min-height: 28px !important;', self.css)

    def test_13_sns_preseason_comp_kind_skip_and_no_brackets(self):
        """SNSプレシーズン分離・大会種別分岐・日程スキップ更新・カギカッコ排除を検証"""
        dict_block = self.data_js[self.data_js.index('SNS_DYNAMIC_DICTIONARY'):]
        for s in re.findall(r"'([^']*)'", dict_block):
            for q in ['「', '」', '『', '』']:
                self.assertNotIn(q, s)
        for scenario in ['preseason_update:', 'preseason_match:', 'preseason_preview:', 'cup_win:', 'cup_loss:', 'cup_analysis:', 'euro_win:', 'euro_analysis:', 'quick_preseason:', 'quick_cup_win:', 'quick_euro_win:']:
            self.assertIn(scenario, dict_block)

        self.assertIn('function resolveMatchCompetitionKind(', self.main_js)
        self.assertIn('isPreseasonPhase', self.main_js)
        self.assertIn('hasOtherClubLeaguePts', self.main_js)
        skip_start = self.main_js.index('function finishSkipRun(')
        skip_end = self.main_js.index('function stepSkipRun(', skip_start)
        self.assertIn('generateSnsPosts(', self.main_js[skip_start:skip_end])


    def test_london_derby_curated_and_single_source_rivalry(self):
        """広域ロンドン・ダービーが主要対決に絞られ、evaluateSpecialFixtureContext と getRivalryInfo の数値が単一ソースで統一されていること"""
        self.assertIn("const LONDON_DERBY_CLUB_IDS = [" + '\n' + "  'northlondon_a', 'london_fc', 'northlondon_w'" + '\n' + "];", self.data_js.replace('\r\n', '\n'))
        self.assertIn("key: 'big_london_derby_ac'", self.data_js)
        self.assertIn("key: 'big_london_derby_ct'", self.data_js)
        self.assertIn("key: 'south_london_derby'", self.data_js)
        self.assertIn("cityA !== 'ロンドン'", self.models_js)
        ev_idx = self.main_js.index('function evaluateSpecialFixtureContext(')
        ev_block = self.main_js[ev_idx:ev_idx + 1800]
        self.assertIn('const rival = typeof getRivalryInfo === \'function\' ? getRivalryInfo(idA, idB) : null;', ev_block)
        self.assertNotIn('attendanceBoost: 0.12', ev_block)
    def test_tier1_english_derbies_and_stoke_city_consistency(self):
        """Tier 1 有名ダービー8カードが DERBY_MATCHUPS に登録され、ストーク勢の city 表記が統一されていること"""
        for key in ['m23_derby', 'roses_rivalry', 'east_midlands_derby', 'east_anglian_derby', 'nottingham_derby', 'potteries_derby', 'bristol_derby', 'west_lancashire_derby']:
            self.assertIn(f"key: '{key}'", self.data_js)
        comp_js = read_text('competitions.js')
        self.assertIn("id: 'l1_21', name: 'ポートヴェイル W', shortName: 'PVW', city: 'ストーク・オン・トレント'", comp_js)
    def test_tier2_lower_division_english_derbies(self):
        """Tier 2 下部リーグ有名ダービー（7ペア）が DERBY_MATCHUPS に登録されていること"""
        for key in ['wimbledon_mk_rivalry', 'cambridgeshire_derby', 'south_yorkshire_derby', 'south_yorkshire_derby_b', 'tees_wear_derby', 'lancashire_derby', 'cross_border_derby']:
            self.assertIn(f"key: '{key}'", self.data_js)
if __name__ == '__main__':
    unittest.main()
