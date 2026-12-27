import os
import unittest

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class TestBugfixesAndCompStats(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(os.path.join(ROOT_DIR, 'index.html'), 'r', encoding='utf-8') as f:
            cls.html = f.read()
        with open(os.path.join(ROOT_DIR, 'match-engine.js'), 'r', encoding='utf-8') as f:
            match_js = f.read()
        with open(os.path.join(ROOT_DIR, 'main.js'), 'r', encoding='utf-8') as f:
            raw_main = f.read()
        cls.main_js = match_js + '\n' + raw_main
        with open(os.path.join(ROOT_DIR, 'competitions.js'), 'r', encoding='utf-8') as f:
            cls.comp_js = f.read()
        with open(os.path.join(ROOT_DIR, 'style.css'), 'r', encoding='utf-8') as f:
            cls.style_css = f.read()

    def test_1_shots_on_target_never_exceed_total_shots(self):
        """枠内シュート数が総シュート数を超えない共通関数・サマリー防御クランプが存在すること"""
        self.assertIn('function buildQuickMatchShotStats(', self.main_js)
        self.assertIn('function buildDetailedMatchTeamStats(', self.main_js)
        self.assertIn('Math.max(homeScore, Math.min(homeShots, rawHOnTarget))', self.main_js)
        self.assertIn('Math.max(homeScore, Math.min(homeShots, Math.round(rawHOn)))', self.main_js)
        # 旧バグ式が残っていないこと
        self.assertNotIn('Math.round((simRes.homeShots || 8) * 0.45)', self.main_js)

    def test_2_mom_matches_highest_rated_crowned_player(self):
        """リーグ戦のmatchObjにmomPlayerが保存され、サマリーフォールバックからslice(0, 11)が排除されていること"""
        self.assertIn('const { homeScorers, awayScorers, momPlayer, momClub, momRating, playerMatchStats } = processMatchScorersAndRatings(', self.main_js)
        self.assertIn('const flaggedMom = allPlayed.find(x => x.p && x.p.isMOM);', self.main_js)
        self.assertNotIn('homeClub.players.slice(0, 11).map(p => ({ p, club: homeClub }))', self.main_js)

    def test_3_tactics_board_defender_blue_color(self):
        """作戦ボードのDFポジション表記が青色（#38bdf8）に設定されていること"""
        self.assertIn('.pitch-node.pos-group-DF .pitch-node-pos {\n  color: #38bdf8;\n}', self.style_css)

    def test_4_reserves_list_opens_player_profile(self):
        """ベンチ外選手リスト(#pitch-reserves-list)にプロフィール表示クリックイベントがバインドされていること"""
        self.assertIn("bindBenchOrReservesProfileClick(document.getElementById('pitch-reserves-list'))", self.main_js)

    def test_5_preseason_toast_emitted_after_match_not_before(self):
        """プレシーズンマッチの結果トーストがopenMatchEventModal起動前ではなく完了コールバック内で呼ばれること"""
        pre_idx = self.main_js.index("currentDay.cupCompType === 'preseasonCup'")
        end_idx = self.main_js.index("// 1. 欧州リーグフェーズ", pre_idx)
        pre_block = self.main_js[pre_idx:end_idx]
        def_idx = pre_block.index('const emitPreseasonPostMatchLogAndToast = () => {')
        modal_idx = pre_block.index('openMatchEventModal(matchData, homeScorers, awayScorers, () => {')
        call_in_cb_idx = pre_block.index('emitPreseasonPostMatchLogAndToast();', modal_idx)
        self.assertLess(def_idx, modal_idx)
        self.assertGreater(call_in_cb_idx, modal_idx)

    def test_6_single_appearance_increment_and_per_competition_stats(self):
        """出場数の二重加算が排除され、大会別個人スタッツのUI・集計・保存が統合されていること"""
        self.assertIn('id="stats-comp-select"', self.html)
        for comp in ['league:d1', 'league:d2', 'domestic:leagueCup', 'domestic:nationalCup', 'europe:championsCup', 'europe:europaCup', 'europe:conferenceCup']:
            self.assertIn(f'value="{comp}"', self.html)
        self.assertNotIn('value="preseason:', self.html)

        self.assertIn('function applyOfficialAppearancesAndTraining(', self.main_js)
        self.assertIn('function recordCompetitionPlayerMatchStats(', self.main_js)
        self.assertIn('function simulateAndRecordQuickMatchPlayerStats(', self.main_js)
        self.assertIn('function resolveStatsCompetitionAndRenderNav(', self.main_js)

        # applyPostMatchPlayerFatigue 内に p.appearances 加算が残っていないこと
        ftg_start = self.main_js.index('function applyPostMatchPlayerFatigue(')
        ftg_end = self.main_js.index('function playCurrentCupMatchday(', ftg_start)
        ftg_body = self.main_js[ftg_start:ftg_end]
        self.assertNotIn('p.appearances', ftg_body)

        # 2〜4部・国内杯・欧州戦のCPU試合でも大会別スタッツが記録されること
        self.assertIn("simulateAndRecordQuickMatchPlayerStats(divKey,", self.comp_js)
        self.assertIn("simulateAndRecordQuickMatchPlayerStats(ek,", self.comp_js)
        self.assertIn("simulateAndRecordQuickMatchPlayerStats(compType,", self.comp_js)


    def test_batch4_skip_deadline_negotiation_reset_and_mega_offer(self):
        """Batch 4 (F-11〜F-14): 不出場カップスキップ消化・デッドライン24時停止・交渉決裂リセット・メガオファー整合性を検証"""
        with open(os.path.join(ROOT_DIR, 'main.js'), 'r', encoding='utf-8') as f:
            main_js = f.read()
        # F-11: advanceOneSkipDay でカップ戦日は常に playCurrentCupMatchday(true) を呼ぶ
        skip_start = main_js.index('function advanceOneSkipDay(')
        skip_block = main_js[skip_start:skip_start + 1200]
        self.assertIn('playCurrentCupMatchday(true);', skip_block)
        self.assertNotIn('if (mInfo && !mInfo.played)', skip_block)
        # F-12: advanceDeadlineHour の24:00閉幕時に !skipRender なら true を返して同クリック翌日進行を防ぐ
        dl_start = main_js.index('function advanceDeadlineHour(')
        dl_block = main_js[dl_start:dl_start + 2200]
        self.assertIn('if (!skipRender) {', dl_block)
        self.assertIn('return true;', dl_block)
        # F-13: resetAllNegotiationFailedFlags が定義され閉幕時・新季開始時に呼ばれる
        self.assertIn('function resetAllNegotiationFailedFlags()', main_js)
        self.assertGreaterEqual(main_js.count('resetAllNegotiationFailedFlags()'), 3)
        # F-14: acceptPendingMegaOffer が validatePlayerDeparture・completeIncomingSaleToBuyer・退団演出を呼ぶ
        mega_start = main_js.index('function acceptPendingMegaOffer(')
        mega_block = main_js[mega_start:mega_start + 4500]
        self.assertIn('validatePlayerDeparture(playerClub, target', mega_block)
        self.assertIn('completeIncomingSaleToBuyer(playerClub, target, resolvedBuyerId', mega_block)
        self.assertIn('triggerPlayerDepartureCinematic(', mega_block)
    def test_batch9_transfer_window_offers_and_roster_sync(self):
        """Batch 9 (M-15〜M-21): 移籍市場閉幕失効・放出リストクリア・欧州コンペ二重所属防止・CPU売却時背番号整合・ボスマン対象除外・個人合意ガード・カウンター要求後整理を検証"""
        with open(os.path.join(ROOT_DIR, 'main.js'), 'r', encoding='utf-8') as f:
            main_js = f.read()
        # M-15: updateIncomingOffersExpiry の閉幕チェックと acceptIncomingOffer / submitCounterOffer のウィンドウ外ブロック
        exp_start = main_js.index('function updateIncomingOffersExpiry(')
        exp_block = main_js[exp_start:exp_start + 800]
        self.assertIn('const isWindowOpenNow =', exp_block)
        self.assertIn('!isWindowOpenNow', exp_block)
        # M-16 / M-17: cleanupMarketPools で欧州コンペ出場クラブ配列からも除外＆加入時 transferListed クリア
        sign_start = main_js.index('function completeOutgoingTransferSigning(')
        sign_block = main_js[sign_start:sign_start + 13000]
        self.assertIn("if (dealType === 'buy' && !offer.personalTermsAgreed)", sign_block)
        self.assertIn('getEuropeanCompetitionClubsWithPlayers()', sign_block)
        self.assertIn('target.transferListed = false;', sign_block)
        # M-18: completeIncomingSaleToBuyer で国内CPU売却時に clubId と ensureClubSquadNumbers を実行
        sale_start = main_js.index('function completeIncomingSaleToBuyer(')
        sale_block = main_js[sale_start:sale_start + 2200]
        self.assertIn('target.clubId = buyer.id;', sale_block)
        self.assertIn('ensureClubSquadNumbers(buyer);', sale_block)
        # M-19: isPreContractEligible でレンタル中・preContract済みを除外
        pre_start = main_js.index('function isPreContractEligible(')
        pre_block = main_js[pre_start:pre_start + 600]
        self.assertIn('player.loanStatus && (player.loanStatus.isLoan || player.loanStatus.isLoanOut)', pre_block)
        # M-21: counterDemandIncomingOffer で incomingTransferOffer クリアと退団演出
        cd_start = main_js.index('function counterDemandIncomingOffer(')
        cd_block = main_js[cd_start:cd_start + 2200]
        self.assertIn('gameState.incomingTransferOffer = null;', cd_block)
        self.assertIn('triggerPlayerDepartureCinematic(', cd_block)
    def test_audit_review_items_028_074_075_cleanup(self):
        """BUG_AUDIT 要確認クローズ (#028・#074・#075): デッドコード削除・ユース覚醒/引退相談の医務室画像撤去・旧U-21派遣文言削除を検証"""
        with open(os.path.join(ROOT_DIR, 'main.js'), 'r', encoding='utf-8') as f:
            main_js = f.read()
        # #028: detectSkipStopReason の到達不能デッドコードが存在しないこと
        skip_pos = main_js.index('function detectSkipStopReason(')
        skip_block = main_js[skip_pos:skip_pos + 1200]
        self.assertIn("return '理事会からの解任通告';", skip_block)
        self.assertNotIn("return '取締役会からの警告';", skip_block)
        # #075: 満杯時トーストに旧「U-21へ派遣」文言が残っていないこと
        self.assertNotIn('U-21へ派遣してください', main_js)
        # #074: 引退相談モーダルに医務室画像が流用されていないこと
        ret_pos = main_js.index('function openRetirementConsultationModal(')
        self.assertNotIn('event_medical.webp', main_js[ret_pos:ret_pos + 1500])
    def test_official_match_streaks_include_cups_and_pk_across_all_systems(self):
        """公式戦ストリーク統一: カップ戦/PK/2レグを含む全公式戦をmatchHistoryに記録し、連敗モーダル・オフィス秘書・SNS・記者会見の不整合を防ぐこと"""
        with open(os.path.join(ROOT_DIR, 'main.js'), 'r', encoding='utf-8') as f:
            main_js = f.read()
        with open(os.path.join(ROOT_DIR, 'storage.js'), 'r', encoding='utf-8') as f:
            storage_js = f.read()
        self.assertIn('function resolvePlayerMatchOutcome(', main_js)
        self.assertIn('function recordOfficialPlayerMatchHistory(', main_js)
        self.assertIn('function getPlayerOfficialMatchStreaks(', main_js)
        self.assertIn('recordOfficialPlayerMatchHistory(matchData, playerClub,', main_js)
        self.assertIn('return getPlayerOfficialMatchStreaks(club).lossStreak;', main_js)
        self.assertIn('matchData.homeScore != null', main_js)
        self.assertIn('if (out.homeClub && !out.homeId && out.homeClub.id) out.homeId = out.homeClub.id;', storage_js)
if __name__ == '__main__':
    unittest.main()
