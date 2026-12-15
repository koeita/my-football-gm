import json
import re
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def read_text(rel_path: str) -> str:
    return (ROOT / rel_path).read_text(encoding='utf-8')


class TestCinematicEvents(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = read_text('index.html')
        cls.cinematic_js = read_text('cinematic.js')
        cls.storage_js = read_text('storage.js')
        cls.main_js = read_text('main.js')
        cls.match_js = read_text('match-engine.js')
        cls.css = read_text('style.css')

    def test_1_cinematic_script_order_and_dom_present(self):
        """cinematic.js の読み込み順（audio.js の後、main.js の前）と DOM/設定要素を検証"""
        self.assertIn('id="cinematic-overlay"', self.html)
        self.assertIn('id="setting-cinematic-mode"', self.html)
        audio_pos = self.html.find('src="audio.js')
        cin_pos = self.html.find('src="cinematic.js')
        main_pos = self.html.find('src="main.js')
        self.assertGreater(audio_pos, 0)
        self.assertGreater(cin_pos, audio_pos)
        self.assertGreater(main_pos, cin_pos)

    def test_2_cinematic_engine_api_and_css_compliance(self):
        """CinematicOverlay の必須APIと GEMINI.md デザイン規約（絵文字・実在名禁止）を検証"""
        for sym in ['const CinematicOverlay =', 'function canPlay(', 'function enqueue(', 'function skip(', 'function clear(']:
            self.assertIn(sym, self.cinematic_js)

        for css_cls in ['.cinematic-overlay', '.cinematic-band', '.cinematic-stage', '.cinematic-scoreboard', '.cinematic-confetti-piece']:
            self.assertIn(css_cls, self.css)

        # 実在大会名・絵文字禁止
        for forbidden in ['プレミアリーグ', 'チャンピオンズリーグ', 'ヨーロッパリーグ', '⚽', '🏆', '✨', '💰']:
            self.assertNotIn(forbidden, self.cinematic_js)

        emoji_pattern = re.compile(r'[\U0001F300-\U0001FAFF\u2600-\u27BF]')
        self.assertIsNone(emoji_pattern.search(self.cinematic_js), 'cinematic.js must not contain emojis')

    def test_3_settings_persistence_for_cinematic_mode(self):
        """storage.js で cinematicMode 設定が保存・復元・同期されること"""
        self.assertIn("cinematicMode: 'all'", self.storage_js)
        self.assertIn("setting-cinematic-mode", self.storage_js)
        self.assertIn("appSettings.cinematicMode =", self.storage_js)

    def test_4_all_12_event_hooks_wired(self):
        """全12種のフルスクリーン演出イベントが main.js / match-engine.js に接続されていること"""
        main_and_match = self.main_js + '\n' + self.match_js
        event_types = [
            'player_signing',
            'player_departure',
            'youth_promotion',
            'contract_renewal',
            'match_fulltime',
            'trophy_championship',
            'division_change',
            'manager_appointed',
            'stadium_inauguration',
            'individual_award',
            'sponsor_deal',
            'player_breakthrough',
        ]
        for ev in event_types:
            self.assertIn(f"type: '{ev}'", main_and_match, f"Missing cinematic hook for {ev}")

        # クイック結果時も通常試合終了カットイン・大一番キックオフ演出を再生すること（シーズン一括スキップ時は抑止）
        self.assertNotIn('if (!isQuickResult || isFinalMatch)', self.match_js)
        self.assertIn('allowFulltimeCinematic', self.match_js)
        self.assertIn('function playBigMatchKickoffCinematicIfNeeded(', self.match_js)
        self.assertIn('transitionToMatchSummary(true)', self.match_js)

    def test_5_final_match_detection_no_false_positive_on_qf_sf_and_ko(self):
        """準々決勝・準決勝・決勝T 1回戦・プレーオフが決勝（優勝演出・決勝セリフ）と誤判定されないこと"""
        self.assertIn('function isTournamentFinalTitle(', self.match_js)
        self.assertIn('function isTournamentFinalMatch(', self.match_js)
        self.assertNotIn('/決勝$/.test(', self.match_js)
        self.assertNotIn('/決勝$/.test(', self.main_js)
        self.assertIn("roundKey === 'FINAL' ? '勝利・優勝！' : '勝利・次ラウンド進出！'", self.match_js)
        self.assertIn(r".replace(/\s*決勝戦?$/, '')", self.match_js)

        sec_js = read_text('secretary-dialogue.js')
        self.assertNotIn('しっかり勝ち切りましね', sec_js)
        self.assertIn('しっかり勝ち切りましたね', sec_js)

        node_script = r"""
const fs = require('fs');
const vm = require('vm');
const src = fs.readFileSync('match-engine.js', 'utf8');
const fnStart = src.indexOf('function isTournamentFinalTitle(');
const fnEnd = src.indexOf('function applyOfficialAppearancesAndTraining(');
const sandbox = {};
vm.runInNewContext(src.slice(fnStart, fnEnd), sandbox);

const titleCases = {
  qf: sandbox.isTournamentFinalTitle('リーグ・トロフィー 準々決勝'),
  sf: sandbox.isTournamentFinalTitle('リーグ・トロフィー 準決勝'),
  sfLeg2: sandbox.isTournamentFinalTitle('L-CUP 準決勝 第2戦'),
  koR16: sandbox.isTournamentFinalTitle('ECT 決勝T 1回戦'),
  poFinal: sandbox.isTournamentFinalTitle('ENG-D2 昇格プレーオフ 決勝'),
  lcupFinal: sandbox.isTournamentFinalTitle('リーグ・トロフィー 決勝'),
  ncupFinal: sandbox.isTournamentFinalTitle('ナショナル・カップ 決勝'),
  eftFinal: sandbox.isTournamentFinalTitle('フットボール・トロフィー 決勝'),
  ectFinal: sandbox.isTournamentFinalTitle('ECT 決勝'),
  wctFinal: sandbox.isTournamentFinalTitle('WCT 決勝戦'),
};
const objCases = {
  qfObj: sandbox.isTournamentFinalMatch({ compTitle: 'リーグ・トロフィー 準々決勝', week: 'QF', isTournamentFinal: false }),
  qfNoFlag: sandbox.isTournamentFinalMatch({ compTitle: 'リーグ・トロフィー 準々決勝', week: 'QF' }),
  finalObj: sandbox.isTournamentFinalMatch({ compTitle: 'リーグ・トロフィー 決勝', week: 'FINAL', isTournamentFinal: true }),
  finalNoFlag: sandbox.isTournamentFinalMatch({ compTitle: 'リーグ・トロフィー 決勝', week: 'FINAL' }),
  poObj: sandbox.isTournamentFinalMatch({ compTitle: 'ENG-D2 昇格プレーオフ 決勝', week: 'FINAL' }),
};
console.log(JSON.stringify({ titleCases, objCases }));
"""
        proc = subprocess.run(
            ['node', '-e', node_script],
            cwd=str(ROOT),
            capture_output=True,
            text=True,
            encoding='utf-8',
            check=True,
        )
        res = json.loads(proc.stdout.strip())
        tc = res['titleCases']
        oc = res['objCases']

        # 誤判定してはいけないケース
        for k in ('qf', 'sf', 'sfLeg2', 'koR16', 'poFinal'):
            self.assertFalse(tc[k], f'{k} must not be detected as tournament final')
        for k in ('qfObj', 'qfNoFlag', 'poObj'):
            self.assertFalse(oc[k], f'{k} must not be detected as tournament final')

        # 正しく決勝と判定すべきケース
        for k in ('lcupFinal', 'ncupFinal', 'eftFinal', 'ectFinal', 'wctFinal'):
            self.assertTrue(tc[k], f'{k} should be detected as tournament final')
        for k in ('finalObj', 'finalNoFlag'):
            self.assertTrue(oc[k], f'{k} should be detected as tournament final')


    def test_batch6_potential_cap_nt_winter_cinematic_and_number_modal(self):
        """Batch 6 (F-19〜F-23): ユースpotentialCap同期・D2誤判定解消・冬大会スタメン保護・演出非再生時二重発火防止・背番号モーダルロックを検証"""
        models_js = read_text('models.js')
        nt_js = read_text('national-teams.js')
        # F-19: syncPlayerPotentialCap 定義とスカウト・覚醒での呼び出し
        self.assertIn('function syncPlayerPotentialCap(', models_js)
        self.assertIn('syncPlayerPotentialCap(prospect', models_js)
        self.assertIn('syncPlayerPotentialCap(youth', self.main_js)
        # F-20: resolveClubDivisionKey の D2 判定が厳密な正規表現であること
        self.assertIn('/^c\\d{2,}$/.test(cid)', nt_js)
        self.assertNotIn("cid.startsWith('c') && cid !== 'c1'", nt_js)
        # F-21: 冬大会開幕・閉幕時の optimizeClubStarters で isPlayer スキップ
        self.assertGreaterEqual(self.main_js.count('if (club && club.isPlayer) continue;'), 2)
        # F-22: big_match_kickoff で !playedKickCin の重複 finish() 呼び出しが存在しないこと
        self.assertNotIn('if (!playedKickCin) finish();', self.match_js)
        self.assertIn('!attemptedCommCin', self.main_js)
        # F-23: openSinglePlayerNumberModal で重複append防止とモーダルロック連動
        self.assertIn('if (!overlay.parentNode) document.body.appendChild(overlay);', self.main_js)
    def test_batch12_modal_lock_unification_and_reentry_guards(self):
        """Batch 12 (M-36〜M-43): サマリー再入ガード・カップ出場停止バッジ解決・モーダルロック統一・詳細シート連動・キュー連続消化・動的モーダル監視・会見危機判定・スライダー自動解除を検証"""
        # M-36: transitionToMatchSummary 再入ガード
        sum_pos = self.match_js.index('function transitionToMatchSummary(')
        self.assertIn("if (matchLiveState.status === 'SUMMARY') return;", self.match_js[sum_pos:sum_pos + 160])
        # M-37: resolveDisciplineCategory による大会別出場停止バッジ判定
        nav_pos = self.main_js.index('function updateNavigationTabBadges(')
        self.assertIn('resolveDisciplineCategory(rawCompKey)', self.main_js[nav_pos:nav_pos + 900])
        # M-38 / M-39: setBodyModalLock 統一 & #comm-detail-sheet-overlay 管理
        self.assertIn('#comm-detail-sheet-overlay:not(.hidden)', self.main_js)
        self.assertIn("document.body.classList.contains('modal-locked')", self.cinematic_js)
        # M-40 / M-41: while (pendingModalCallbacks.length > 0) と bodyObserver
        self.assertIn('while (pendingModalCallbacks.length > 0)', self.main_js)
        self.assertIn('const bodyObserver = new MutationObserver(', self.main_js)
        # M-42 / M-43: 会見 adjustClubSupporters & cleanupWinPointerListeners
        self.assertIn('adjustClubSupporters(playerClub, fanDelta)', self.main_js)
        self.assertIn('cleanupWinPointerListeners()', self.main_js)
if __name__ == '__main__':
    unittest.main()
