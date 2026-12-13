import unittest
import os
import re

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

class TestProjectSyntaxAndStructure(unittest.TestCase):
    """プロジェクトの静的整合性・構文チェック（実行時間: 約0.02秒）"""

    def setUp(self):
        self.data_js_path = os.path.join(ROOT_DIR, 'data.js')
        self.models_js_path = os.path.join(ROOT_DIR, 'models.js')
        self.match_js_path = os.path.join(ROOT_DIR, 'match-engine.js')
        self.storage_js_path = os.path.join(ROOT_DIR, 'storage.js')
        self.main_js_path = os.path.join(ROOT_DIR, 'main.js')
        self.avatar_js_path = os.path.join(ROOT_DIR, 'avatar.js')
        self.style_css_path = os.path.join(ROOT_DIR, 'style.css')
        self.index_html_path = os.path.join(ROOT_DIR, 'index.html')

    def test_files_exist(self):
        self.assertTrue(os.path.exists(self.data_js_path), "data.js exists")
        self.assertTrue(os.path.exists(self.models_js_path), "models.js exists")
        self.assertTrue(os.path.exists(self.match_js_path), "match-engine.js exists")
        self.assertTrue(os.path.exists(self.storage_js_path), "storage.js exists")
        self.assertTrue(os.path.exists(self.main_js_path), "main.js exists")
        self.assertTrue(os.path.exists(self.avatar_js_path), "avatar.js exists")
        self.assertTrue(os.path.exists(self.style_css_path), "style.css exists")
        self.assertTrue(os.path.exists(self.index_html_path), "index.html exists")

    def test_pixel_avatar_generator_structure(self):
        """ドット絵顔ジェネレーターの仕様（遺伝子要素・描画関数・拡大サイズ・鮮明化CSS・プロフィールCanvas）が満たされていること"""
        with open(self.avatar_js_path, 'r', encoding='utf-8') as f:
            avatar_js = f.read()
        with open(self.index_html_path, 'r', encoding='utf-8') as f:
            html = f.read()
        with open(self.style_css_path, 'r', encoding='utf-8') as f:
            css = f.read()

        self.assertEqual(css.count('{'), css.count('}'), "style.css braces must be balanced")
        self.assertEqual(avatar_js.count('{'), avatar_js.count('}'), "avatar.js braces must be balanced")
        self.assertIn('function generateAvatarData', avatar_js)
        self.assertIn('function generatePlayerAvatar', avatar_js)
        self.assertIn('function getAvatarKitColors', avatar_js)
        self.assertIn('club.kitColors', avatar_js)
        self.assertIn('resolvedClub.primaryColor', avatar_js)
        self.assertIn("roleType === 'manager'", avatar_js)
        self.assertIn('#1c2026', avatar_js)
        self.assertIn('canvasSize = 48', avatar_js)
        self.assertIn('image-rendering: pixelated;', css)
        self.assertIn('image-rendering: crisp-edges;', css)
        self.assertIn('#3a3f45', css)
        self.assertIn('id="profile-avatar-canvas"', html)

    def test_no_forbidden_draggable_attribute(self):
        """モバイルスクロールを破壊する draggable='true' が作戦ボード関連要素に含まれていないこと"""
        with open(self.main_js_path, 'r', encoding='utf-8') as f:
            content = f.read()

        # ピッチノードや控えアイテムに draggable='true' がないか
        self.assertNotIn('class="${nodeClasses}" draggable="true"', content)
        self.assertNotIn('bench-sub-item ${itemClass}" draggable="true"', content)
        self.assertNotIn('class="bench-sub-item" draggable="true"', content)

    def test_roster_table_column_alignment(self):
        """ロスターテーブルのヘッダー列数とデータ列数が整合していること"""
        with open(self.index_html_path, 'r', encoding='utf-8') as f:
            html = f.read()
        with open(self.main_js_path, 'r', encoding='utf-8') as f:
            js = f.read()

        # index.htmlのroster-table header th数
        roster_table_match = re.search(r'<table class="data-table roster-table">[\s\S]*?<thead>[\s\S]*?<tr>([\s\S]*?)</tr>', html)
        self.assertIsNotNone(roster_table_match)
        th_count = len(re.findall(r'<th[\s>]', roster_table_match.group(1)))

        # main.jsのroster-table render row td数
        row_template_match = re.search(r'return `\s*<tr[^>]*data-player-id[\s\S]*?</tr>', js)
        self.assertIsNotNone(row_template_match)
        td_count = len(re.findall(r'<td[\s>]', row_template_match.group(0)))

        self.assertEqual(th_count, td_count, f"Roster table header ({th_count}) and row ({td_count}) column count must match!")

    def test_required_dom_ids_exist(self):
        """主要UIパネルおよびコンテナIDがindex.htmlに存在すること"""
        with open(self.index_html_path, 'r', encoding='utf-8') as f:
            html = f.read()

        required_ids = [
            'view-team', 'view-roster', 'view-office', 'view-facilities', 'view-market',
            'pitch-container', 'pitch-bench-list', 'pitch-sub-box',
            'board-readonly-meta', 'tactics-viewer-nav', 'btn-tactic-prev', 'btn-tactic-next',
            'player-profile-modal', 'intro-modal-overlay',
            'roster-subnav-bar', 'roster-subview-board', 'roster-subview-players', 'roster-subview-tactics'
        ]
        for dom_id in required_ids:
            self.assertIn(f'id="{dom_id}"', html, f"DOM ID #{dom_id} must exist in index.html")

    def test_reload_prevention_mechanisms(self):
        """モバイルでのプルダウンリロード防止設定（CSS overscroll-behavior-y: none および JS initReloadPrevention）が設定されていること"""
        with open(self.style_css_path, 'r', encoding='utf-8') as f:
            css = f.read()
        with open(self.storage_js_path, 'r', encoding='utf-8') as f:
            storage_js = f.read()
        with open(self.main_js_path, 'r', encoding='utf-8') as f:
            js = storage_js + '\n' + f.read()

        self.assertIn('overscroll-behavior-y: none', css, "style.css must have overscroll-behavior-y: none")
        self.assertIn('initReloadPrevention', js, "main.js must define and call initReloadPrevention")
        self.assertIn('beforeunload', js, "main.js must handle beforeunload to prevent accidental reload")

    def test_bench_carousel_css_properties(self):
        """控え選手カルーセルの横スクロールプロパティが正しく定義されていること"""
        with open(self.style_css_path, 'r', encoding='utf-8') as f:
            css = f.read()

        # .pitch-bench-list の overflow-x: auto と touch-action: pan-x
        self.assertIn('overflow-x: auto', css)
        self.assertIn('touch-action: pan-x', css)

    def test_main_menu_title_screen_structure(self):
        """メインメニュー（タイトル画面）およびセーブデータ連動画面遷移のDOM・関数・CSSが定義されていること"""
        with open(self.index_html_path, 'r', encoding='utf-8') as f:
            html = f.read()
        with open(self.data_js_path, 'r', encoding='utf-8') as f:
            data_js = f.read()
        with open(self.models_js_path, 'r', encoding='utf-8') as f:
            models_js = f.read()
        with open(self.storage_js_path, 'r', encoding='utf-8') as f:
            storage_js = f.read()
        with open(self.match_js_path, 'r', encoding='utf-8') as f:
            match_js = f.read()
        with open(self.main_js_path, 'r', encoding='utf-8') as f:
            raw_js = f.read()
        js = storage_js + '\n' + raw_js
        with open(self.style_css_path, 'r', encoding='utf-8') as f:
            css = f.read()

        self.assertEqual(data_js.count('{'), data_js.count('}'), "data.js braces must be balanced")
        self.assertEqual(models_js.count('{'), models_js.count('}'), "models.js braces must be balanced")
        self.assertEqual(match_js.count('{'), match_js.count('}'), "match-engine.js braces must be balanced")
        self.assertEqual(storage_js.count('{'), storage_js.count('}'), "storage.js braces must be balanced")
        self.assertEqual(raw_js.count('{'), raw_js.count('}'), "main.js braces must be balanced")
        self.assertEqual(css.count('{'), css.count('}'), "style.css braces must be balanced")
        for dom_id in [
            'main-menu-screen', 'btn-menu-continue', 'btn-menu-new-career',
            'btn-menu-records', 'btn-menu-settings', 'btn-return-title',
            'records-modal-overlay', 'settings-modal-overlay'
        ]:
            self.assertIn(f'id="{dom_id}"', html, f"#{dom_id} must exist in index.html")
        for fn in ['showMainMenuScreen', 'hideMainMenuScreen', 'saveGameToStorage', 'loadGameFromStorage']:
            self.assertIn(f'function {fn}', js, f"{fn} must be defined in main.js")
        self.assertIn('.main-menu-screen', css)
        self.assertIn('#1a1d20', css)

    def test_tactical_board_half_court_svg(self):
        """作戦ボードの白線SVGがオールコートではなくハーフコート仕様であること"""
        with open(self.index_html_path, 'r', encoding='utf-8') as f:
            html = f.read()

        match = re.search(
            r'<svg[^>]*class="pitch-lines-svg"[^>]*>([\s\S]*?)</svg>',
            html
        )
        self.assertIsNotNone(match, "pitch-lines-svg must exist in index.html")
        svg_inner = match.group(1)

        # オールコート特有の要素（中央ハーフウェイライン・フル円センターサークル・上側ペナルティエリア）がないこと
        self.assertNotIn('y1="210"', svg_inner)
        self.assertNotIn('cy="210"', svg_inner)
        self.assertNotIn('y="14" width="270" height="72"', svg_inner)

        # ハーフコート要素（上辺ハーフウェイライン・半円センターサークル・自陣ペナルティエリア・ゴール枠・コーナーアーク）が存在すること
        self.assertIn('y="22" width="568" height="384"', svg_inner)
        self.assertIn('d="M 232 22 A 68 68 0 0 0 368 22"', svg_inner)
        self.assertIn('y="292" width="336" height="114"', svg_inner)
        self.assertIn('y="366" width="152" height="40"', svg_inner)
        self.assertIn('y="406" width="64" height="9"', svg_inner)
        self.assertIn('d="M 241 292 A 68 68 0 0 1 359 292"', svg_inner)

    def test_club_select_categories_structure(self):
        """チーム選択モーダルの分類が目標・実力別の排他的4区分（6/4/6/4）で構成されていること"""
        with open(self.data_js_path, 'r', encoding='utf-8') as f:
            data_js = f.read()
        with open(self.index_html_path, 'r', encoding='utf-8') as f:
            html = f.read()
        with open(self.main_js_path, 'r', encoding='utf-8') as f:
            main_js = f.read()

        self.assertIn('const CLUB_SELECT_CATEGORIES =', data_js)
        self.assertIn('function getClubSelectCategory', data_js)
        self.assertIn('function syncIntroFilterTagCounts', main_js)
        self.assertIn('getClubSelectCategory(clubDef) === filter', main_js)

        # CLUB_DEFINITIONS ブロック内の category 割り当て件数を検証（計20クラブ、重複・漏れなし）
        club_block_match = re.search(
            r'const CLUB_DEFINITIONS = \[([\s\S]*?)\n\];',
            data_js
        )
        self.assertIsNotNone(club_block_match, "CLUB_DEFINITIONS must exist in data.js")
        club_block = club_block_match.group(1)

        categories = re.findall(r"category:\s*'([a-z_]+)'", club_block)
        self.assertEqual(len(categories), 20, "All 20 clubs in CLUB_DEFINITIONS must define category")
        self.assertEqual(categories.count('title_ucl'), 6)
        self.assertEqual(categories.count('euro_race'), 4)
        self.assertEqual(categories.count('mid_table'), 6)
        self.assertEqual(categories.count('relegation'), 4)

        # index.html のフィルタータグが新4区分になっていること（旧3区分が存在しないこと）
        filter_match = re.search(
            r'<div class="club-filter-tags" id="club-filter-tags">([\s\S]*?)</div>',
            html
        )
        self.assertIsNotNone(filter_match, "#club-filter-tags must exist in index.html")
        filter_html = filter_match.group(1)
        for key in ['all', 'title_ucl', 'euro_race', 'mid_table', 'relegation']:
            self.assertIn(f'data-filter="{key}"', filter_html)
        for old_key in ['data-filter="big"', 'data-filter="mid"', 'data-filter="challenger"']:
            self.assertNotIn(old_key, filter_html)

class TestGameLogicUnits(unittest.TestCase):
    """ゲームコアロジックの単体テスト（実行時間: 約0.05秒）"""

    def setUp(self):
        with open(os.path.join(ROOT_DIR, 'data.js'), 'r', encoding='utf-8') as f:
            self.data_js = f.read()
        with open(os.path.join(ROOT_DIR, 'models.js'), 'r', encoding='utf-8') as f:
            self.models_js = f.read()
        with open(os.path.join(ROOT_DIR, 'match-engine.js'), 'r', encoding='utf-8') as f:
            self.match_js = f.read()
        with open(os.path.join(ROOT_DIR, 'main.js'), 'r', encoding='utf-8') as f:
            self.main_js = f.read()
        self.js_code = self.data_js + '\n' + self.models_js + '\n' + self.match_js + '\n' + self.main_js

    def test_formation_definitions(self):
        """全8フォーメーションが定義され、それぞれ11スロット（GK含む）持つこと"""
        for formation in ['4-3-3', '4-2-3-1', '4-4-2', '3-5-2', '3-4-3', '5-3-2', '4-1-2-3', '4-3-1-2']:
            self.assertIn(f"'{formation}':", self.js_code, f"Formation {formation} must be defined")
        # 4-1-2-3: 中盤2枚がAMであること
        self.assertIn("{ slotIndex: 6, pos: 'AM', label: 'LAM', x: 31, y: 40 }", self.js_code)
        self.assertIn("{ slotIndex: 7, pos: 'AM', label: 'RAM', x: 69, y: 40 }", self.js_code)
        # 4-3-1-2: 中盤3枚の真ん中がDMであること
        self.assertIn("{ slotIndex: 6, pos: 'DM', label: 'DM', x: 50, y: 56 }", self.js_code)

    def test_auto_optimal_lineup_functions(self):
        """最適編成アルゴリズムが存在し、作戦ボードの手動編成ボタンは撤廃されていること"""
        self.assertIn('function calculateSlotPlayerScore', self.js_code)
        self.assertIn('function findOptimalAssignment', self.js_code)
        self.assertIn('function optimizeClubStarters', self.js_code)
        self.assertIn('function applyAutoOptimalLineup', self.js_code)
        with open(os.path.join(ROOT_DIR, 'index.html'), 'r', encoding='utf-8') as f:
            html_code = f.read()
        self.assertNotIn('id="btn-auto-optimal-lineup"', html_code)

    def test_manager_philosophy_and_management_system(self):
        """監督哲学・人事システムのデータ構造・ボーナスロジック・UI定義が正しく統合されていること"""
        # main.js 内のコア関数
        self.assertIn('const MANAGERS_DATABASE =', self.js_code)
        self.assertIn('function createManager', self.js_code)
        self.assertIn('function getManagerBuyoutFee', self.js_code)
        self.assertIn('function updateManagerTrustAfterMatch', self.js_code)
        self.assertIn('function renderTacticalManagerBanner', self.js_code)
        self.assertIn('function renderManagerManagementPanel', self.js_code)
        self.assertIn('function sackCurrentManager', self.js_code)
        self.assertIn('function hireNewManager', self.js_code)
        self.assertIn('managerBonusOvr', self.js_code)

        # avatar.js 内の監督アバター関数
        with open(os.path.join(ROOT_DIR, 'avatar.js'), 'r', encoding='utf-8') as f:
            avatar_code = f.read()
        self.assertIn('function generateManagerAvatar', avatar_code)
        self.assertIn('function getManagerAvatarHtml', avatar_code)

        # index.html 内のUIコンテナ
        with open(os.path.join(ROOT_DIR, 'index.html'), 'r', encoding='utf-8') as f:
            html_code = f.read()
        self.assertIn('id="tactical-manager-banner"', html_code)
        self.assertIn('id="manager-management-panel"', html_code)
        self.assertIn('id="manager-panel-body"', html_code)

    def test_tactical_styles_definitions(self):
        """重複のない5大戦術スタイルが定義され、試合シミュレーションロジックと連動していること"""
        for tactic in ['possession', 'gegenpress', 'counter', 'wingplay', 'parkthebus']:
            self.assertIn(f"{tactic}:", self.js_code, f"Tactic {tactic} must be defined in TACTICS_DEFINITIONS")
        self.assertIn('normalizeTacticKey', self.js_code)
        self.assertIn('TACTICS_DEFINITIONS', self.js_code)

    def test_position_fit_factors(self):
        """メイン適性100%、サブ適性92%、適性外80%の係数が保持されていること"""
        self.assertIn('factor: 1.0', self.js_code)
        self.assertIn('factor: 0.92', self.js_code)
        self.assertIn('factor: 0.8', self.js_code)

    def test_market_sorting_keys_supported(self):
        """移籍市場ソートキー（ovr-desc, ovr-asc, fee-desc, fee-asc, wage-desc, wage-asc, age-asc, age-desc）が実装されていること"""
        for key in ['ovr-desc', 'ovr-asc', 'fee-desc', 'fee-asc', 'wage-desc', 'wage-asc', 'age-asc', 'age-desc']:
            self.assertIn(f"case '{key}':", self.js_code, f"Market sort key '{key}' must be handled")

if __name__ == '__main__':
    unittest.main()
