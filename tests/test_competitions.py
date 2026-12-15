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
        """欧州3大カップ戦（ECT, EPC, ECS）が各36チーム参加、全8節リーグフェーズで構成されていること"""
        self.assertIn("function initEuropeanCups36()", self.comp_js)
        self.assertIn("participants.slice(0, 36)", self.comp_js)
        self.assertIn("'ECT'", self.comp_js)
        self.assertIn("'EPC'", self.comp_js)
        self.assertIn("'ECS'", self.comp_js)
        self.assertIn("round <= 8", self.comp_js)
        self.assertIn("renderEuroLeaguePhaseStandingsHtml", self.comp_js)

    def test_premier_league_standings_zones_and_legend(self):
        """1部リーグ順位表に左端カラーライン（zone-ucl, zone-uel, zone-rel）と下部凡例（ECT/EPC/降格）が表示されること"""
        self.assertIn("zone-ucl", self.main_js)
        self.assertIn("zone-uel", self.main_js)
        self.assertIn("zone-rel", self.main_js)
        self.assertIn("ユーロ・チャンピオンズ・トロフィー（ECT）出場権", self.main_js)
        self.assertIn("ユーロ・プレステージ・カップ（EPC）出場権", self.main_js)
        self.assertIn("セカンドディビジョン（ENG-D2）降格", self.main_js)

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
if __name__ == '__main__':
    unittest.main()
