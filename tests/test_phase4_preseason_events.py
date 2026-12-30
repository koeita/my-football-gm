import os
import unittest

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

class TestPhase4Preseason(unittest.TestCase):
    def setUp(self):
        with open(os.path.join(ROOT_DIR, 'index.html'), 'r', encoding='utf-8') as f:
            self.html = f.read()
        with open(os.path.join(ROOT_DIR, 'match-engine.js'), 'r', encoding='utf-8') as f:
            match_js = f.read()
        with open(os.path.join(ROOT_DIR, 'main.js'), 'r', encoding='utf-8') as f:
            raw_main = f.read()
        self.js = match_js + '\n' + raw_main
        with open(os.path.join(ROOT_DIR, 'competitions.js'), 'r', encoding='utf-8') as f:
            self.comp_js = f.read()
        with open(os.path.join(ROOT_DIR, 'style.css'), 'r', encoding='utf-8') as f:
            self.css = f.read()

    def test_events_script_removed_from_html(self):
        """ランダムイベント撤廃に伴い、index.html に events.js が読み込まれていないこと"""
        self.assertNotIn('<script src="events.js', self.html)

    def test_preseason_cup_init_in_competitions(self):
        """competitions.js にプレシーズン親善杯（initPreseasonCup）が定義されていること"""
        self.assertIn('function initPreseasonCup()', self.comp_js)
        self.assertIn('ワールド・チャレンジ・トロフィー', self.comp_js)
        self.assertIn('preseasonCup', self.comp_js)
        self.assertIn('WCT', self.comp_js)

    def test_preseason_calendar_injection(self):
        """injectCupMatchesIntoCalendar でプレシーズン親善杯の日程が割り振られること"""
        self.assertIn("preseasonScheduleList", self.comp_js)
        self.assertIn("targetDay.cupCompType = 'preseasonCup'", self.comp_js)
        self.assertIn("WCT 第1戦", self.comp_js)

    def test_player_match_handles_preseason_in_main_js(self):
        """main.js の getCalendarDayPlayerMatch で preseasonCup が認識されること"""
        self.assertIn("day.cupCompType === 'preseasonCup'", self.js)
        self.assertIn("compKey: 'preseasonCup'", self.js)
        self.assertIn("isPreseason: true", self.js)

    def test_preseason_match_simulation_and_event_modal_in_main_js(self):
        """playCurrentCupMatchday でプレシーズン親善杯でも2D試合経過演出（openMatchEventModal）が呼ばれ、賞金・疲労軽減が実装されていること"""
        self.assertIn("currentDay.cupCompType === 'preseasonCup'", self.js)
        self.assertIn("WCTトロフィー獲得", self.js)
        self.assertIn("isPreseasonMatch", self.js)
        # プレシーズンでも openMatchEventModal で試合経過演出が見れること
        self.assertIn("openMatchEventModal(matchData, homeScorers, awayScorers", self.js)

    def test_preseason_and_virtual_opponent_players_use_alphabet_names(self):
        """プレシーズンおよび他国クラブの仮想相手選手がカタカナではなくアルファベット名（NATIONALITY_NAME_DATABASE）で生成されること"""
        # 旧カタカナ姓配列（euroLasts）が撤去されていること
        self.assertNotIn("const euroLasts =", self.js)
        for katakana_surname in ['モレノ', 'ロッシ', 'シュミット', 'デュボワ', 'フェラーリ']:
            self.assertNotIn(f"'{katakana_surname}'", self.js)

        # アルファベット名生成ヘルパーと国籍解決ヘルパーが使用されていること
        self.assertIn("function resolveClubCountryToNationality(", self.js)
        self.assertIn("function generateDeterministicAlphabetPlayerIdentity(", self.js)

        # プレシーズン招待クラブが独自 pre_* ID ではなく正規クラブ定義を参照し、2部初期化の後に実行されること
        for legacy_pre_id in ['pre_madrid', 'pre_bayern', 'pre_milan', 'pre_paris', 'pre_leeds', 'pre_sheff']:
            self.assertNotIn(f"id: '{legacy_pre_id}'", self.comp_js)
        init_idx = self.comp_js.index("function initSeasonCompetitions()")
        init_end = self.comp_js.index("function initPreseasonCup()", init_idx)
        init_block = self.comp_js[init_idx:init_end]
        self.assertLess(init_block.index("initChampionshipLeague();"), init_block.index("initPreseasonCup();"))

    def test_wct_excludes_self_and_picks_strength_matched_foreign_clubs(self):
        """WCTで自クラブとの重複対戦が発生せず、実力相応かつ海外クラブ優先で選出・修復されること"""
        import subprocess
        script = r"""
const fs = require('fs');
const vm = require('vm');
const ctx = {
  console, Math, Date, JSON, Set, Map, Array, Object, Number, String, Boolean, RegExp, parseInt, parseFloat, isNaN,
  window: {},
  gameState: { activeCountry: 'ESP', playerDivision: 'd1', clubs: [], competitions: {} },
  getActiveCountry: () => ctx.gameState.activeCountry,
  getPlayerDivision: () => ctx.gameState.playerDivision,
  getPlayerClub: () => ctx.gameState.clubs.find(c => c.isPlayer),
  getClubById: (id) => ctx.gameState.clubs.find(c => c.id === id) || null,
  CLUB_DEFINITIONS: [
    { id: 'manchester_b', name: 'マンチェスター B', basePower: 76, country: 'ENG' },
    { id: 'london_n', name: 'ロンドン N', basePower: 76, country: 'ENG' },
    { id: 'merseyside_r', name: 'マージーサイド R', basePower: 75, country: 'ENG' },
    { id: 'west_london_b', name: 'ウェストロンドン B', basePower: 74, country: 'ENG' },
    { id: 'hull_c', name: 'ハル Y', basePower: 59, country: 'ENG' }
  ]
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('competitions.js', 'utf8'), ctx);

const cases = [
  { cc: 'ESP', div: 'd1', club: { id: 'es01', name: 'マドリード W', country: 'ESP', basePower: 78, isPlayer: true }, minP: 70, maxP: 82 },
  { cc: 'GER', div: 'd1', club: { id: 'de01', name: 'ミュンヘン R', country: 'GER', basePower: 78, isPlayer: true }, minP: 70, maxP: 82 },
  { cc: 'ITA', div: 'd1', club: { id: 'it01', name: 'ロンバルディア B', country: 'ITA', basePower: 76, isPlayer: true }, minP: 68, maxP: 82 },
  { cc: 'FRA', div: 'd1', club: { id: 'fr01', name: 'パリ B', country: 'FRA', basePower: 77, isPlayer: true }, minP: 69, maxP: 82 },
  { cc: 'ENG', div: 'd4', club: { id: 'l2_20', name: 'バーネット O', country: 'ENG', basePower: 51, isPlayer: true }, minP: 45, maxP: 62 }
];
for (const sc of cases) {
  for (let t = 0; t < 15; t++) {
    ctx.gameState = { activeCountry: sc.cc, playerDivision: sc.div, clubs: [sc.club], competitions: {} };
    ctx.initPreseasonCup();
    const cup = ctx.gameState.competitions.preseasonCup;
    if (!cup || cup.participants.length !== 4 || cup.matches.length !== 3) throw new Error('bad cup');
    if (cup.participants[0].country !== sc.cc) throw new Error('wrong player country');
    const seen = new Set();
    for (const inv of cup.participants.slice(1)) {
      if (inv.id === sc.club.id || inv.name === sc.club.name) throw new Error('self invited');
      if (seen.has(inv.id)) throw new Error('duplicate invite');
      seen.add(inv.id);
      if (inv.country === sc.cc) throw new Error('domestic invited: ' + inv.id);
      if (typeof inv.basePower === 'number' && (inv.basePower < sc.minP || inv.basePower > sc.maxP)) {
        throw new Error('strength mismatch: ' + inv.id + ' p=' + inv.basePower);
      }
    }
    for (const m of cup.matches) {
      if (m.homeId === m.awayId) throw new Error('self match');
    }
  }
}

// 既存セーブの自クラブ重複修復テスト
ctx.gameState = {
  activeCountry: 'ESP', playerDivision: 'd1',
  clubs: [{ id: 'es01', name: 'マドリード W', country: 'ESP', basePower: 78, isPlayer: true }],
  competitions: {
    preseasonCup: {
      participants: [
        { id: 'es01', name: 'マドリード W', country: 'ESP', isPlayer: true },
        { id: 'de01', name: 'ミュンヘン R', country: 'GER' },
        { id: 'es01', name: 'マドリード W', country: 'ESP' },
        { id: 'fr01', name: 'パリ B', country: 'FRA' }
      ],
      matches: [
        { round: 1, homeId: 'es01', awayId: 'de01', played: true },
        { round: 2, homeId: 'es01', awayId: 'es01', homeClub: { id: 'es01', name: 'マドリード W' }, awayClub: { id: 'es01', name: 'マドリード W' }, played: false },
        { round: 3, homeId: 'es01', awayId: 'fr01', played: false }
      ]
    }
  }
};
const repaired = ctx.repairPreseasonCupInvalidMatches();
const m2 = ctx.gameState.competitions.preseasonCup.matches[1];
if (!repaired || m2.homeId === m2.awayId || m2.homeId === 'es01' || m2.homeClub.country === 'ESP') {
  throw new Error('repair failed');
}
console.log('OK');
"""
        proc = subprocess.run(['node', '-e', script], cwd=ROOT_DIR, capture_output=True, text=True, check=True)
        self.assertIn('OK', proc.stdout)

if __name__ == '__main__':
    unittest.main()
