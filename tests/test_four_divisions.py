import json
import os
import re
import shutil
import subprocess
import unittest


ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def resolve_node_executable():
    found = shutil.which('node')
    if found:
        return found
    win_default = r'C:\Program Files\nodejs\node.exe'
    if os.path.exists(win_default):
        return win_default
    raise RuntimeError('Node.js executable not found')


def run_vm_test(test_js):
    node_exe = resolve_node_executable()
    harness = VM_BOOTSTRAP_JS + "\nconst __testJs = " + json.dumps(test_js) + ";\nvm.runInContext(__testJs, sandbox, { filename: 'vm-test.js' });\n"
    completed = subprocess.run(
        [node_exe, '-'],
        input=harness,
        text=True,
        capture_output=True,
        encoding='utf-8',
        cwd=ROOT_DIR,
        timeout=90,
    )
    if completed.returncode != 0:
        raise AssertionError(
            f'Node script failed (exit={completed.returncode})\nSTDOUT:\n{completed.stdout}\nSTDERR:\n{completed.stderr}'
        )
    return completed.stdout


VM_BOOTSTRAP_JS = r"""
const fs = require('fs');
const vm = require('vm');
const path = require('path');

function createDummyEl(id = '') {
  const classSet = new Set();
  const children = [];
  const el = {
    id,
    value: '',
    textContent: '',
    innerHTML: '',
    checked: false,
    disabled: false,
    hidden: false,
    style: {},
    dataset: {},
    children,
    classList: {
      add: (...c) => c.forEach(x => classSet.add(x)),
      remove: (...c) => c.forEach(x => classSet.delete(x)),
      contains: (c) => classSet.has(c),
      toggle: (c, force) => {
        if (force === undefined) {
          if (classSet.has(c)) { classSet.delete(c); return false; }
          classSet.add(c); return true;
        }
        if (force) classSet.add(c); else classSet.delete(c);
        return Boolean(force);
      },
    },
    setAttribute: (k, v) => { if (k === 'data-value') el.dataset.value = v; },
    getAttribute: (k) => (k === 'data-value' ? el.dataset.value : null),
    addEventListener: () => {},
    removeEventListener: () => {},
    appendChild: (c) => { children.push(c); return c; },
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    focus: () => {},
    scrollIntoView: () => {},
    getContext: () => ({
      clearRect: () => {},
      fillRect: () => {},
      strokeRect: () => {},
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      arc: () => {},
      fill: () => {},
      stroke: () => {},
      fillText: () => {},
      save: () => {},
      restore: () => {},
      translate: () => {},
      scale: () => {},
      drawImage: () => {},
    }),
  };
  return el;
}

const elCache = new Map();
const lsStore = new Map();
const sandbox = {
  console,
  Math,
  Date,
  TextEncoder,
  JSON,
  Array,
  Object,
  String,
  Number,
  Boolean,
  Set,
  Map,
  RegExp,
  Error,
  Promise,
  parseInt,
  parseFloat,
  isNaN,
  isFinite,
  setTimeout: () => 0,
  clearTimeout: () => {},
  setInterval: () => 0,
  clearInterval: () => {},
  requestAnimationFrame: () => 0,
  cancelAnimationFrame: () => {},
  performance: { now: () => Date.now() },
  localStorage: {
    getItem: (k) => (lsStore.has(k) ? lsStore.get(k) : null),
    setItem: (k, v) => { lsStore.set(k, String(v)); },
    removeItem: (k) => { lsStore.delete(k); },
    clear: () => { lsStore.clear(); },
  },
  document: {
    body: createDummyEl('body'),
    documentElement: createDummyEl('html'),
    getElementById: (id) => {
      if (!elCache.has(id)) elCache.set(id, createDummyEl(id));
      return elCache.get(id);
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: (tag) => createDummyEl(tag),
    addEventListener: () => {},
  },
  addEventListener: () => {},
  removeEventListener: () => {},
  matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
  scrollTo: () => {},
  alert: () => {},
  confirm: () => true,
  indexedDB: null,
  navigator: { userAgent: 'node-test' },
  location: { href: 'http://localhost/' },
  SoundEngine: { play: () => {}, playBGM: () => {}, unlock: () => {} },
  CinematicDirector: { show: () => {}, queue: () => {} },
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

const loadOrder = [
  'data.js',
  'calendar-rules.js',
  'national-teams.js',
  'avatar.js',
  'models.js',
  'competitions.js',
  'match-engine.js',
  'storage.js',
  'main.js',
];

for (const fname of loadOrder) {
  const code = fs.readFileSync(path.join(process.cwd(), fname), 'utf-8');
  vm.runInContext(code, sandbox, { filename: fname });
}
"""


class TestFourDivisionsAndCups(unittest.TestCase):
    def test_1_92_clubs_definitions_naming_and_division_meta(self):
        """1部〜4部全92クラブの定義数・一意性・命名規則・賞金テーブル/DIVISION_METAを検証"""
        script = r"""
const d1 = typeof CLUB_DEFINITIONS !== 'undefined' ? CLUB_DEFINITIONS : [];
const d2 = typeof CHAMPIONSHIP_CLUBS_DEFINITIONS !== 'undefined' ? CHAMPIONSHIP_CLUBS_DEFINITIONS : [];
const d3 = typeof LEAGUE_ONE_CLUBS_DEFINITIONS !== 'undefined' ? LEAGUE_ONE_CLUBS_DEFINITIONS : [];
const d4 = typeof LEAGUE_TWO_CLUBS_DEFINITIONS !== 'undefined' ? LEAGUE_TWO_CLUBS_DEFINITIONS : [];
const allEng = [...d1, ...d2, ...d3, ...d4];

const ids = allEng.map(c => c.id);
const uniqueIds = new Set(ids);
const sc = typeof CLUB_SHORT_CODES !== 'undefined' ? CLUB_SHORT_CODES : {};
const shorts = allEng.map(c => c.shortName || sc[c.id] || '');
const uniqueShorts = new Set(shorts.filter(Boolean));
const invalidNames = allEng.filter(c => !/^.+ [A-Z0-9]+$/.test(c.name) || c.name.includes('・')).map(c => c.name);

const meta = typeof DIVISION_META !== 'undefined' ? DIVISION_META : {};
const out = {
  counts: { d1: d1.length, d2: d2.length, d3: d3.length, d4: d4.length, total: allEng.length },
  uniqueIdCount: uniqueIds.size,
  uniqueShortCount: uniqueShorts.size,
  invalidNames,
  prizeLens: {
    d1: (typeof PRIZE_MONEY_TABLE !== 'undefined' ? PRIZE_MONEY_TABLE : []).length,
    d2: (typeof PRIZE_MONEY_TABLE_D2 !== 'undefined' ? PRIZE_MONEY_TABLE_D2 : []).length,
    d3: (typeof PRIZE_MONEY_TABLE_D3 !== 'undefined' ? PRIZE_MONEY_TABLE_D3 : []).length,
    d4: (typeof PRIZE_MONEY_TABLE_D4 !== 'undefined' ? PRIZE_MONEY_TABLE_D4 : []).length,
  },
  metaKeys: Object.keys(meta).sort(),
  d4Meta: meta.d4 || null,
  d3Meta: meta.d3 || null,
};
console.log(JSON.stringify(out));
"""
        data = json.loads(run_vm_test(script).strip())
        self.assertEqual(data['counts'], {'d1': 20, 'd2': 24, 'd3': 24, 'd4': 24, 'total': 92})
        self.assertEqual(data['uniqueIdCount'], 92)
        self.assertEqual(data['uniqueShortCount'], 92)
        self.assertEqual(data['invalidNames'], [])
        self.assertEqual(data['prizeLens'], {'d1': 20, 'd2': 24, 'd3': 24, 'd4': 24})
        self.assertEqual(data['metaKeys'], ['d1', 'd2', 'd3', 'd4'])
        self.assertEqual(data['d4Meta']['totalWeeks'], 46)
        self.assertEqual(data['d4Meta']['relegateCount'], 0)
        self.assertEqual(data['d3Meta']['relegateCount'], 4)

    def test_2_setup_new_game_across_all_four_divisions(self):
        """D4/D3/D2/D1の各クラブで新規開始でき、節数・軽量構造・日程注入・セーブ容量が正常であること"""
        script = r"""
const targets = [
  { clubId: 'l2_01', expectedDiv: 'd4', expectedWeeks: 46, expectedLeagueLen: 24 },
  { clubId: 'l1_01', expectedDiv: 'd3', expectedWeeks: 46, expectedLeagueLen: 24 },
  { clubId: 'c01', expectedDiv: 'd2', expectedWeeks: 46, expectedLeagueLen: 24 },
  { clubId: 'london_fc', expectedDiv: 'd1', expectedWeeks: 38, expectedLeagueLen: 20 },
];

const results = [];
for (const t of targets) {
  setupNewGame(t.clubId);
  const gs = gameState;
  const div = getPlayerDivision();
  const activeClubs = getActivePlayerLeagueClubs();
  const d1Full = (gs.clubs || []).filter(c => Array.isArray(c.players) && c.players.length >= 11).length;
  const d2Full = ((gs.competitions.championship && gs.competitions.championship.clubs) || []).filter(c => Array.isArray(c.players) && c.players.length >= 11).length;
  const d3Full = ((gs.competitions.leagueOne && gs.competitions.leagueOne.clubs) || []).filter(c => Array.isArray(c.players) && c.players.length >= 11).length;
  const d4Full = ((gs.competitions.leagueTwo && gs.competitions.leagueTwo.clubs) || []).filter(c => Array.isArray(c.players) && c.players.length >= 11).length;
  const playerClub = getPlayerClub();
  const avgOvr = Math.round(
    playerClub.players.slice(0, 11).reduce((s, p) => s + getPlayerOverallRating(p), 0) / 11
  );
  const leagueDays = gs.calendar.filter(d => d.isMatchDay).length;
  const r1Cups = gs.calendar.filter(d => d.isCupMatchDay && d.cupRoundKey === 'R1').length;

  const dehydrated = dehydrateCompetitionsForSave(gs.competitions);
  const saveBytes = new TextEncoder().encode(JSON.stringify({ clubs: gs.clubs, competitions: dehydrated })).length;

  results.push({
    clubId: t.clubId,
    div,
    totalWeeks: gs.totalWeeks,
    scheduleLen: (gs.schedule || []).length,
    activeLeagueLen: activeClubs.length,
    fullRosterCounts: { d1Full, d2Full, d3Full, d4Full },
    playerFunds: playerClub.funds,
    playerAvgOvr: avgOvr,
    leagueDays,
    r1Cups,
    saveKB: Math.round(saveBytes / 1024),
  });
}
console.log(JSON.stringify(results));
"""
        results = json.loads(run_vm_test(script).strip())
        by_id = {r['clubId']: r for r in results}

        d4 = by_id['l2_01']
        self.assertEqual(d4['div'], 'd4')
        self.assertEqual(d4['totalWeeks'], 46)
        self.assertEqual(d4['scheduleLen'], 46)
        self.assertEqual(d4['activeLeagueLen'], 24)
        self.assertEqual(d4['leagueDays'], 46)
        self.assertEqual(d4['r1Cups'], 3)  # L-CUP R1 + N-CUP R1 + EFT R1
        self.assertEqual(d4['fullRosterCounts']['d1Full'], 20)
        self.assertEqual(d4['fullRosterCounts']['d4Full'], 24)
        self.assertLessEqual(d4['fullRosterCounts']['d2Full'], 2)
        self.assertLessEqual(d4['fullRosterCounts']['d3Full'], 2)
        self.assertLess(d4['saveKB'], 5000)

        d3 = by_id['l1_01']
        self.assertEqual(d3['div'], 'd3')
        self.assertEqual(d3['totalWeeks'], 46)
        self.assertEqual(d3['r1Cups'], 3)  # L-CUP R1 + N-CUP R1 + EFT R1
        self.assertEqual(d3['fullRosterCounts']['d1Full'], 20)
        self.assertEqual(d3['fullRosterCounts']['d3Full'], 24)
        self.assertLessEqual(d3['fullRosterCounts']['d2Full'], 2)
        self.assertLessEqual(d3['fullRosterCounts']['d4Full'], 2)

        d2 = by_id['c01']
        self.assertEqual(d2['div'], 'd2')
        self.assertEqual(d2['totalWeeks'], 46)
        self.assertEqual(d2['r1Cups'], 0)
        self.assertEqual(d2['fullRosterCounts']['d1Full'], 20)
        self.assertEqual(d2['fullRosterCounts']['d2Full'], 24)
        self.assertLessEqual(d2['fullRosterCounts']['d3Full'], 2)
        self.assertLessEqual(d2['fullRosterCounts']['d4Full'], 2)

        d1 = by_id['london_fc']
        self.assertEqual(d1['div'], 'd1')
        self.assertEqual(d1['totalWeeks'], 38)
        self.assertEqual(d1['r1Cups'], 0)
        self.assertEqual(d1['fullRosterCounts']['d1Full'], 20)
        self.assertEqual(d1['fullRosterCounts']['d2Full'], 24)
        self.assertLessEqual(d1['fullRosterCounts']['d3Full'], 2)
        self.assertLessEqual(d1['fullRosterCounts']['d4Full'], 2)
        self.assertGreater(d1['playerAvgOvr'], d4['playerAvgOvr'])

    def test_3_domestic_cups_92_clubs_three_stage_seeding_and_progression(self):
        """国内2大カップ戦が92クラブ・3段階シード制(R1:48 -> R2:+D2=48 -> R3:24 -> R32:+D1=32 -> R16 -> QF -> SF -> FINAL)で完結すること"""
        script = r"""
setupNewGame('l2_01');
const gs = gameState;
const comp = gs.competitions.nationalCup;
const roundSnapshots = {};
const order = ['R1', 'R2', 'R3', 'R32', 'R16', 'QF', 'SF', 'FINAL'];

for (const rKey of order) {
  const matches = comp.rounds[rKey] || [];
  const teamIds = [];
  for (const m of matches) {
    if (!m.played) {
      m.homeScore = 2;
      m.awayScore = 1;
      m.winnerClub = m.homeClub;
      m.played = true;
    }
    if (m.homeClub) teamIds.push(m.homeClub.id);
    if (m.awayClub) teamIds.push(m.awayClub.id);
  }
  roundSnapshots[rKey] = {
    matchCount: matches.length,
    teamCount: teamIds.length,
    uniqueTeamCount: new Set(teamIds).size,
  };
  advanceCupBracketIfRoundComplete(comp, rKey);
}

// オンデマンド生成検証: 未初期化のD2クラブに対して ensurePlayableClubStructure を呼ぶ
const d2First = gs.competitions.championship.clubs.find(c => !Array.isArray(c.players) || c.players.length === 0) || gs.competitions.championship.clubs[0];
const beforeLen = (d2First.players || []).length;
ensurePlayableClubStructure(d2First, 'd2');
const afterLen = (d2First.players || []).length;

console.log(JSON.stringify({
  roundSnapshots,
  championId: comp.winner ? comp.winner.id : null,
  d2BeforeLen: beforeLen,
  d2AfterLen: afterLen,
}));
"""
        data = json.loads(run_vm_test(script).strip())
        snaps = data['roundSnapshots']
        expected_matches = {
            'R1': 24,
            'R2': 24,
            'R3': 12,
            'R32': 16,
            'R16': 8,
            'QF': 4,
            'SF': 2,
            'FINAL': 1,
        }
        for rk, mc in expected_matches.items():
            self.assertEqual(snaps[rk]['matchCount'], mc, f'{rk} match count mismatch')
            self.assertEqual(snaps[rk]['teamCount'], mc * 2, f'{rk} team count mismatch')
            self.assertEqual(snaps[rk]['uniqueTeamCount'], mc * 2, f'{rk} has duplicate teams')
        self.assertIsNotNone(data['championId'])
        self.assertEqual(data['d2BeforeLen'], 0)
        self.assertGreaterEqual(data['d2AfterLen'], 18)

    def test_4_multi_tier_promotion_and_relegation_all_four_divisions(self):
        """4部多段昇降格（D1<->D2:3, D2<->D3:3, D3<->D4:4, D4降格なし）とD4->D3プレイヤー昇格を検証"""
        script = r"""
setupNewGame('l2_01');
const gs = gameState;

const assignPts = (clubs, preferId = null) => {
  clubs.forEach((c, idx) => {
    c.played = 38;
    c.pts = (preferId && c.id === preferId) ? 120 : (100 - idx * 2);
    c.gf = 60 - idx;
    c.ga = 20 + idx;
  });
};
assignPts(gs.clubs);
assignPts(gs.competitions.championship.clubs);
assignPts(gs.competitions.leagueOne.clubs);
assignPts(gs.competitions.leagueTwo.clubs, 'l2_01');

const preD1Bottom3 = gs.clubs.slice(-3).map(c => c.id);
const preD2Top3 = gs.competitions.championship.clubs.slice(0, 3).map(c => c.id);
const preD2Bottom3 = gs.competitions.championship.clubs.slice(-3).map(c => c.id);
const preD3Top3 = gs.competitions.leagueOne.clubs.slice(0, 3).map(c => c.id);
const preD3Bottom4 = gs.competitions.leagueOne.clubs.slice(-4).map(c => c.id);
const preD4Top4 = gs.competitions.leagueTwo.clubs.slice(0, 4).map(c => c.id);

const res = processPromotionAndRelegation();
const allAfterIds = [
  ...gs.clubs.map(c => c.id),
  ...gs.competitions.championship.clubs.map(c => c.id),
  ...gs.competitions.leagueOne.clubs.map(c => c.id),
  ...gs.competitions.leagueTwo.clubs.map(c => c.id),
];
const newD3Player = gs.competitions.leagueOne.clubs.find(c => c.id === 'l2_01');
const d3FullPlayers = gs.competitions.leagueOne.clubs.filter(c => Array.isArray(c.players) && c.players.length >= 11).length;

console.log(JSON.stringify({
  counts: {
    d1: gs.clubs.length,
    d2: gs.competitions.championship.clubs.length,
    d3: gs.competitions.leagueOne.clubs.length,
    d4: gs.competitions.leagueTwo.clubs.length,
    uniqueTotal: new Set(allAfterIds).size,
  },
  d1HasD2Top3: preD2Top3.every(id => gs.clubs.some(c => c.id === id)),
  d2HasD1Bottom3: preD1Bottom3.every(id => gs.competitions.championship.clubs.some(c => c.id === id)),
  d2HasD3Top3: preD3Top3.every(id => gs.competitions.championship.clubs.some(c => c.id === id)),
  d3HasD2Bottom3: preD2Bottom3.every(id => gs.competitions.leagueOne.clubs.some(c => c.id === id)),
  d3HasD4Top4: preD4Top4.every(id => gs.competitions.leagueOne.clubs.some(c => c.id === id)),
  d4HasD3Bottom4: preD3Bottom4.every(id => gs.competitions.leagueTwo.clubs.some(c => c.id === id)),
  playerNewDiv: getPlayerDivision(),
  playerInD3: Boolean(newD3Player && newD3Player.isPlayer),
  d3FullPlayers,
  relegatedFromD4: (res.relegatedFromD4 || []).length,
}));
"""
        data = json.loads(run_vm_test(script).strip())
        self.assertEqual(data['counts'], {'d1': 20, 'd2': 24, 'd3': 24, 'd4': 24, 'uniqueTotal': 92})
        self.assertTrue(data['d1HasD2Top3'])
        self.assertTrue(data['d2HasD1Bottom3'])
        self.assertTrue(data['d2HasD3Top3'])
        self.assertTrue(data['d3HasD2Bottom3'])
        self.assertTrue(data['d3HasD4Top4'])
        self.assertTrue(data['d4HasD3Bottom4'])
        self.assertEqual(data['playerNewDiv'], 'd3')
        self.assertTrue(data['playerInD3'])
        self.assertEqual(data['d3FullPlayers'], 24)
        self.assertEqual(data['relegatedFromD4'], 0)

    def test_5_calendar_realism_lower_divisions_multi_year(self):
        """D4/D3/D2（46試合＋カップR1〜R3＆R32〜FINAL）で2026〜2045年の日程に重複や中2日違反がないこと"""
        script = r"""
const years = [2026, 2027, 2028, 2030, 2034, 2040, 2045];
const divs = ['d4', 'd3', 'd2'];
const errors = [];

for (const div of divs) {
  for (const year of years) {
    const plan = planSeasonSlots(year, 46, {
      playerEuroCompKey: null,
      playerDivision: div,
    });
    const leagueDays = plan && plan.matchdayOffsets;
    if (!plan || !Array.isArray(leagueDays) || leagueDays.length !== 46) {
      errors.push(`${div}:${year}:leagueDays=${leagueDays ? leagueDays.length : 'null'}`);
      continue;
    }
    const allDates = new Map();
    const recordDate = (d, label) => {
      const idx = typeof d === 'number' ? d : (d && typeof d.dayIndex === 'number' ? d.dayIndex : -1);
      if (idx < 0) {
        errors.push(`${div}:${year}:negativeDay:${label}:${JSON.stringify(d)}`);
        return;
      }
      if (allDates.has(idx)) {
        errors.push(`${div}:${year}:collision:${idx}:${allDates.get(idx)}&${label}`);
      }
      allDates.set(idx, label);
    };

    leagueDays.forEach((d, idx) => recordDate(d, `L${idx + 1}`));
    const earlySlots = Array.isArray(plan.earlyCupSlots) ? plan.earlyCupSlots : [];
    const mainCupSlots = Array.isArray(plan.cupSlots) ? plan.cupSlots : [];
    const eftSlots = Array.isArray(plan.eftSlots) ? plan.eftSlots : [];
    const allCupSlots = [...earlySlots, ...mainCupSlots, ...eftSlots];
    for (const s of allCupSlots) {
      if (!s) continue;
      if (s.compType !== 'leagueCup' && s.compType !== 'nationalCup' && s.compType !== 'leagueTrophy') continue;
      if ((s.isEarlyRound || s.isEftCup) && !s.playerParticipates) continue;
      recordDate(s, `${s.code || s.compType}:${s.roundKey}`);
    }

    const sorted = Array.from(allDates.keys()).sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i] - sorted[i - 1] < 3) {
        errors.push(`${div}:${year}:restGap<3:${sorted[i - 1]}(${allDates.get(sorted[i - 1])})->${sorted[i]}(${allDates.get(sorted[i])})`);
      }
    }
  }
}
console.log(JSON.stringify({ errors }));
"""
        data = json.loads(run_vm_test(script).strip())
        self.assertEqual(data['errors'], [])

    def test_6_dehydrate_and_rehydrate_roundtrip_all_four_divisions(self):
        """セーブ軽量化→JSONラウンドトリップ→再水和で4部すべてのクラブ参照が復元されること"""
        script = r"""
setupNewGame('l2_01');
const gs = gameState;
const slim = dehydrateCompetitionsForSave(gs.competitions);
const parsed = JSON.parse(JSON.stringify(slim));
gs.competitions = parsed;
rehydrateCompetitionsClubRefs();

const l1Match = gs.competitions.leagueOne.schedule[0][0];
const l2Match = gs.competitions.leagueTwo.schedule[0][0];
const l1Club = gs.competitions.leagueOne.clubs.find(c => c.id === l1Match.homeClub.id);
const l2Club = gs.competitions.leagueTwo.clubs.find(c => c.id === l2Match.homeClub.id);
const r1Cup = gs.competitions.nationalCup.rounds.R1[0];
const cupHomeSameRef = Boolean(r1Cup.homeClub && gs.competitions.leagueOne.clubs.concat(gs.competitions.leagueTwo.clubs).includes(r1Cup.homeClub));

console.log(JSON.stringify({
  l1Relinked: l1Match.homeClub === l1Club,
  l2Relinked: l2Match.homeClub === l2Club,
  cupHomeSameRef,
}));
"""
        data = json.loads(run_vm_test(script).strip())
        self.assertTrue(data['l1Relinked'])
        self.assertTrue(data['l2Relinked'])
        self.assertTrue(data['cupHomeSameRef'])

    def test_7_global_fans_scale_and_delta_across_four_divisions(self):
        """ファン総数がD4〜D1の全レンジで単調増加し、D4下限張り付きやD3過少が生じないこと"""
        script = r"""
const samples = [1200, 2200, 3500, 4900, 7000, 9250, 14000, 19500, 26000, 44000, 75000];
const fans = samples.map(s => ({ s, fans: convertSupportersToGlobalFans(s), text: formatGlobalFans(convertSupportersToGlobalFans(s)) }));
const d4Inc = formatGlobalFansDelta({ supporters: 3000 }, 200);
const d4Dec = formatGlobalFansDelta({ supporters: 2800 }, -200);
console.log(JSON.stringify({ fans, d4Inc, d4Dec }));
"""
        data = json.loads(run_vm_test(script).strip())
        fans_list = data['fans']
        for i in range(1, len(fans_list)):
            self.assertGreater(fans_list[i]['fans'], fans_list[i - 1]['fans'])
        by_s = {x['s']: x['fans'] for x in fans_list}
        self.assertGreaterEqual(by_s[2200], 30000)      # D4最下位でも3万人以上（3,504人張り付き解消）
        self.assertGreaterEqual(by_s[9250], 400000)     # D3最多クラスは40万人以上（約52万〜54万人）
        self.assertGreaterEqual(by_s[44000], 40000000)  # D1最多クラスは4,000万人以上
        self.assertTrue(data['d4Inc'].startswith('+'))
        self.assertTrue(data['d4Dec'].startswith('-'))

    def test_8_lower_division_stadiums_and_commercial_fit(self):
        """初期ファン規模に応じた8段階初期スタジアム割当・SVG描画・興行黒字を検証"""
        script = r"""
setupNewGame('l2_01');
const d4Club = getPlayerClub();
const d4Info = getClubStadiumInfo(d4Club);
const d4Proj = calculateProjectedMatchdayCommercial(d4Club);
const svgCommunity = getStadiumIllustrationSvg('community_park', d4Club, 1, false);

setupNewGame('l1_01');
const d3Club = getPlayerClub();
const d3Info = getClubStadiumInfo(d3Club);
const d3Proj = calculateProjectedMatchdayCommercial(d3Club);
const svgBorough = getStadiumIllustrationSvg('borough_ground', d3Club, 1, false);

setupNewGame('c24');
const d2LowClub = getPlayerClub();
const d2LowInfo = getClubStadiumInfo(d2LowClub);
const svgCounty = getStadiumIllustrationSvg('county_arena', d2LowClub, 1, false);

setupNewGame('hull_c');
const d1LowClub = getPlayerClub();
const d1LowInfo = getClubStadiumInfo(d1LowClub);

setupNewGame('london_fc');
const d1MidHighClub = getPlayerClub();
const d1MidHighInfo = getClubStadiumInfo(d1MidHighClub);
const d1MidHighProj = calculateProjectedMatchdayCommercial(d1MidHighClub);

setupNewGame('manchester_r');
const d1MegaClub = getPlayerClub();
const d1MegaInfo = getClubStadiumInfo(d1MegaClub);
const d1MegaProj = calculateProjectedMatchdayCommercial(d1MegaClub);

console.log(JSON.stringify({
  presetCount: (STADIUM_PRESETS || []).length,
  d4: { id: d4Info.id, cap: d4Info.capacity, net: d4Proj.netMatchdayIncomeK, fill: d4Proj.fillRatePct },
  d3: { id: d3Info.id, cap: d3Info.capacity, net: d3Proj.netMatchdayIncomeK, fill: d3Proj.fillRatePct },
  d2Low: { id: d2LowInfo.id, cap: d2LowInfo.capacity, sup: d2LowClub.supporters },
  d1Low: { id: d1LowInfo.id, cap: d1LowInfo.capacity },
  d1MidHigh: { id: d1MidHighInfo.id, cap: d1MidHighInfo.capacity, net: d1MidHighProj.netMatchdayIncomeK },
  d1Mega: { id: d1MegaInfo.id, cap: d1MegaInfo.capacity, net: d1MegaProj.netMatchdayIncomeK },
  svgsOk: [svgCommunity, svgBorough, svgCounty].every(h => h.includes('<svg') || (h.includes('<img') && h.includes('assets/images/stadiums/'))),
}));
"""
        data = json.loads(run_vm_test(script).strip())
        self.assertEqual(data['presetCount'], 8)
        self.assertEqual(data['d4']['id'], 'community_park')
        self.assertEqual(data['d4']['cap'], 3500)
        self.assertGreater(data['d4']['net'], 0)
        self.assertGreaterEqual(data['d4']['fill'], 55)
        self.assertEqual(data['d3']['id'], 'borough_ground')
        self.assertEqual(data['d3']['cap'], 7500)
        self.assertGreater(data['d3']['net'], 0)
        self.assertGreaterEqual(data['d3']['fill'], 55)
        self.assertEqual(data['d2Low']['id'], 'county_arena')
        self.assertEqual(data['d2Low']['cap'], 13000)
        self.assertEqual(data['d1Low']['id'], 'heritage_ground')
        self.assertEqual(data['d1Low']['cap'], 20000)
        self.assertEqual(data['d1MidHigh']['id'], 'modern_bowl')
        self.assertEqual(data['d1MidHigh']['cap'], 32000)
        self.assertGreater(data['d1MidHigh']['net'], 0)
        self.assertEqual(data['d1Mega']['id'], 'sky_arch_dome')
        self.assertEqual(data['d1Mega']['cap'], 40000)
        self.assertGreater(data['d1Mega']['net'], 0)
        self.assertTrue(data['svgsOk'])

    def test_9_lower_division_polish_facilities_youth_and_offers(self):
        """施設改修費の全クラブ共通固定額・Lv.10上限・初期Lv差別化・ユース候補連動を検証"""
        script = r"""
setupNewGame('l2_01');
generateYouthAcademyCandidates();
const d4FacilityCost = getFacilityUpgradeCost('training', 1);
const d4InitialLv = gameState.facilities.training;
const d4YouthOvrs = (gameState.youthCandidates || []).map(p => getPlayerOverallRating(p));
const d4YouthWages = (gameState.youthCandidates || []).map(p => p.wage);

introLeagueMode = 'd4';
gameState.selectedClubId = 'l2_01';
renderIntroClubDetail();
const introDetailHtml = document.getElementById('intro-club-detail-pane').innerHTML;

setupNewGame('london_fc');
generateYouthAcademyCandidates();
const d1FacilityCost = getFacilityUpgradeCost('training', 1);
const d1InitialLv = gameState.facilities.training;
const d1MaxStepCost = getFacilityUpgradeCost('training', 9);
const d1YouthWages = (gameState.youthCandidates || []).map(p => p.wage);

console.log(JSON.stringify({
  d4FacilityCost,
  d1FacilityCost,
  d4InitialLv,
  d1InitialLv,
  d1MaxStepCost,
  maxLevel: FACILITY_DEFINITIONS.training.maxLevel,
  d4YouthOvrs,
  d4YouthWages,
  d1YouthWages,
  hasInitialStadiumText: introDetailHtml.includes('初期本拠地:') && introDetailHtml.includes('コミュニティ・パーク'),
}));
"""
        data = json.loads(run_vm_test(script).strip())
        self.assertEqual(data['d4FacilityCost'], data['d1FacilityCost'])
        self.assertEqual(data['d1FacilityCost'], 800)
        self.assertEqual(data['maxLevel'], 10)
        self.assertEqual(data['d1MaxStepCost'], 25000)
        self.assertEqual(data['d4InitialLv'], 1)
        self.assertGreater(data['d1InitialLv'], data['d4InitialLv'])
        self.assertLessEqual(max(data['d4YouthOvrs']), 62)
        self.assertLess(max(data['d4YouthWages']), min(data['d1YouthWages']))
        self.assertTrue(data['hasInitialStadiumText'])

    def test_10_lower_division_initial_youth_ovr_realistic(self):
        """初期D4/D3/D2のユースOVRが各ディビジョンのトップチーム主力より低く現実的であること"""
        script = r"""
const stats = {};
for (const cid of ['l2_01', 'l1_01', 'c01', 'london_fc']) {
  setupNewGame(cid);
  const c = getPlayerClub();
  const yOvrs = (c.youthSquad || []).map(p => getPlayerOverallRating(p));
  const avgYouth = Math.round((yOvrs.reduce((s, v) => s + v, 0) / Math.max(1, yOvrs.length)) * 10) / 10;
  const maxYouth = Math.max(...yOvrs);
  const starterOvrs = c.players.filter(p => p.isStarter).map(p => getPlayerOverallRating(p));
  const avgStarter = Math.round((starterOvrs.reduce((s, v) => s + v, 0) / Math.max(1, starterOvrs.length)) * 10) / 10;
  stats[getPlayerDivision()] = { avgYouth, maxYouth, avgStarter };
}
console.log(JSON.stringify(stats));
"""
        data = json.loads(run_vm_test(script).strip())
        self.assertLess(data['d4']['maxYouth'], data['d4']['avgStarter'])
        self.assertLess(data['d4']['avgYouth'], 48)
        self.assertLess(data['d3']['maxYouth'], data['d3']['avgStarter'])
        self.assertLess(data['d3']['avgYouth'], 54)
        self.assertLess(data['d4']['avgYouth'], data['d3']['avgYouth'])
        self.assertLess(data['d3']['avgYouth'], data['d2']['avgYouth'])
        self.assertLess(data['d2']['avgYouth'], data['d1']['avgYouth'])

    def test_11_promotion_playoffs_and_league_trophy_eft(self):
        """D2(3-8位・6チーム制)/D3(3-6位)/D4(4-7位)の昇格プレーオフおよびEFT(48クラブ)完全進行を検証"""
        script = r"""
setupNewGame('l2_01');
const gs = gameState;
const assignPts = (clubs, preferId = null) => {
  clubs.forEach((c, idx) => {
    c.played = 46;
    c.pts = (preferId && c.id === preferId) ? 120 : (100 - idx * 2);
    c.gf = 65 - idx;
    c.ga = 20 + idx;
  });
};
assignPts(gs.clubs);
assignPts(gs.competitions.championship.clubs);
assignPts(gs.competitions.leagueOne.clubs);
assignPts(gs.competitions.leagueTwo.clubs, 'l2_01');

const evalRes = evaluatePromotionAndRelegation();

// EFT 48クラブ・6ラウンド進行検証
const eft = gs.competitions.leagueTrophy;
const eftOrder = ['R1', 'R32', 'R16', 'QF', 'SF', 'FINAL'];
const eftSnaps = {};
for (const rKey of eftOrder) {
  const matches = eft.rounds[rKey] || [];
  const teamIds = [];
  for (const m of matches) {
    if (!m.played) {
      m.homeScore = 1;
      m.awayScore = 0;
      m.winnerClub = m.homeClub;
      m.played = true;
    }
    if (m.homeClub) teamIds.push(m.homeClub.id);
    if (m.awayClub) teamIds.push(m.awayClub.id);
  }
  eftSnaps[rKey] = {
    matchCount: matches.length,
    uniqueTeams: new Set(teamIds).size
  };
  advanceCupBracketIfRoundComplete(eft, rKey);
}

console.log(JSON.stringify({
  d2PoParticipants: (evalRes.playoffs.d2.participants || []).length,
  d2PoEliminators: (evalRes.playoffs.d2.eliminators || []).length,
  d2PoFormat: evalRes.playoffs.d2.format,
  d2PromoCount: evalRes.transitions.d1_d2.promotedIds.length,
  d2PoWinnerInPro: evalRes.transitions.d1_d2.promotedIds.includes(evalRes.playoffs.d2.winner.id),
  d3PoParticipants: (evalRes.playoffs.d3.participants || []).length,
  d3PoEliminators: (evalRes.playoffs.d3.eliminators || []).length,
  d3PromoCount: evalRes.transitions.d2_d3.promotedIds.length,
  d4PoParticipants: (evalRes.playoffs.d4.participants || []).length,
  d4PoEliminators: (evalRes.playoffs.d4.eliminators || []).length,
  d4PromoCount: evalRes.transitions.d3_d4.promotedIds.length,
  eftSnaps,
  eftWinnerId: eft.winner ? eft.winner.id : null,
  eftDayCountInD4: gs.calendar.filter(d => d.isCupMatchDay && d.cupCompType === 'leagueTrophy').length,
}));
"""
        data = json.loads(run_vm_test(script).strip())
        self.assertEqual(data['d2PoParticipants'], 6)
        self.assertEqual(data['d2PoEliminators'], 2)
        self.assertEqual(data['d2PoFormat'], '6-team')
        self.assertEqual(data['d2PromoCount'], 3)
        self.assertTrue(data['d2PoWinnerInPro'])
        self.assertEqual(data['d3PoParticipants'], 4)
        self.assertEqual(data['d3PoEliminators'], 0)
        self.assertEqual(data['d3PromoCount'], 3)
        self.assertEqual(data['d4PoParticipants'], 4)
        self.assertEqual(data['d4PoEliminators'], 0)
        self.assertEqual(data['d4PromoCount'], 4)
        self.assertEqual(data['eftSnaps'], {
            'R1': {'matchCount': 16, 'uniqueTeams': 32},
            'R32': {'matchCount': 16, 'uniqueTeams': 32},
            'R16': {'matchCount': 8, 'uniqueTeams': 16},
            'QF': {'matchCount': 4, 'uniqueTeams': 8},
            'SF': {'matchCount': 2, 'uniqueTeams': 4},
            'FINAL': {'matchCount': 1, 'uniqueTeams': 2},
        })
        self.assertIsNotNone(data['eftWinnerId'])
        self.assertEqual(data['eftDayCountInD4'], 6)

    def test_12_derby_giant_killing_loan_and_club_timeline(self):
        """ローカルダービー・ジャイアントキリング(現金賞金なし)・ピラミッドローン・GMキャリア年表を検証"""
        script = r"""
setupNewGame('l2_01');
const gs = gameState;
const d4Club = getPlayerClub();
const d1Club = gs.clubs[0];
const sameCityMock = { id: 'mock_city_rival', name: 'テストシティ A', city: d4Club.city || 'ロンドン' };

const isDerbyTrue = isLocalDerbyMatch(d4Club, sameCityMock);
const gap = getCupUpsetDivisionGap(d4Club, d1Club);

// ジャイアントキリング勝利：資金はチケット・アウェイ放映権以外は架空臨時賞金なし、信頼度とファン増
const prevFunds = d4Club.funds;
const prevConf = d4Club.boardConfidence || 60;
const prevSup = d4Club.supporters;
const fin = applyCupMatchFinancialsAndSupporters(d4Club, false, true, false, 'domestic', {
  opponentClub: d1Club,
  isGiantKillingMatch: true,
  upsetGap: gap
});

// 4部ローン放出候補の打診（中黒なし）
const calTransferDay = gs.calendar.find(d => d.windowOpen);
if (calTransferDay) gs.currentDayIndex = calTransferDay.dayIndex;
d4Club.players[0].isLoanListed = true;
const loanTriggered = triggerLoanListingOffers(true);
const loanOffer = gs.incomingOffers.find(o => o.isLoanOffer);

// LOAN_PROSPECTS 移籍市場表示
gs.marketFilter.category = 'LOAN_PROSPECTS';
renderMarket();
const marketBodyHtml = document.getElementById('market-tbody').innerHTML;

// 年表＆GMステップアップオファー＆殿堂モーダル
recordClubSeasonTimelineEntry(d4Club, gs.competitions.leagueTwo.clubs, 1, 'd4', 1, '2026-27', null);
const offers = evaluateOffseasonGmJobOffers(d4Club, 1, 'd4', 1);
openRecordsModal();
const recordsHtml = document.getElementById('records-modal-body').innerHTML;

console.log(JSON.stringify({
  isDerbyTrue,
  gap,
  fundsAdded: d4Club.funds - prevFunds,
  awayTvFee: fin.awayBroadcastingFee,
  confGain: (d4Club.boardConfidence || 60) - prevConf,
  supGain: d4Club.supporters - prevSup,
  loanTriggered,
  loanBuyerHasNakaguro: loanOffer ? String(loanOffer.buyerClubName || '').includes('・') : false,
  marketHasRows: marketBodyHtml.includes('tr'),
  gmOfferCount: offers.length,
  hasD3Offer: offers.some(o => o.division === 'd3'),
  timelineHasD4: recordsHtml.includes('ENG-D4 1位') && recordsHtml.includes('クラブ・GMキャリア年表'),
}));
"""
        data = json.loads(run_vm_test(script).strip())
        self.assertTrue(data['isDerbyTrue'])
        self.assertEqual(data['gap'], 3)
        self.assertEqual(data['fundsAdded'], data['awayTvFee'])  # 架空の臨時賞金ゼロ
        self.assertGreater(data['confGain'], 0)
        self.assertGreater(data['supGain'], 200)
        self.assertTrue(data['loanTriggered'])
        self.assertFalse(data['loanBuyerHasNakaguro'])
        self.assertTrue(data['marketHasRows'])
        self.assertGreater(data['gmOfferCount'], 0)
        self.assertTrue(data['hasD3Offer'])
        self.assertTrue(data['timelineHasD4'])

    def test_13_e2e_debug_regressions_gm_transfer_crisis_timeline(self):
        """デバッグで検出した軽量クラブ参照・GMオファー就任・解任再建・年表確定・D3/D4/EFTカレンダー色クラスを検証"""
        script = r"""
const _origGet = document.getElementById;
document.getElementById = function(id) {
  const el = _origGet.call(this, id);
  if (el && !el.removeAttribute) el.removeAttribute = function() {};
  if (el && !el.querySelector) el.querySelector = function() { return null; };
  if (el && !el.querySelectorAll) el.querySelectorAll = function() { return []; };
  if (el && el.style && !el.style.setProperty) el.style.setProperty = function() {};
  return el;
};

// 1. D4優勝で renderMarket() を呼ばない状態でも processSeasonEnd(true) により D3 ステップアップオファーが出現し、年表が「優勝・昇格」になること
setupNewGame('l2_01');
const gs = gameState;
const activeClubs = getActivePlayerLeagueClubs();
activeClubs.forEach((c, idx) => {
  c.played = 46;
  c.pts = 100 - idx * 2;
  c.gd = 45 - idx;
  c.gf = 75 - idx;
  c.wins = 30;
  c.draws = 10;
  c.losses = 6;
});
gs.currentWeek = 46;
processSeasonEnd(true);
const timelineEntry = (gs.clubHallOfFame && gs.clubHallOfFame.seasonTimeline || []).slice(-1)[0];
const pendingOffers = gs.pendingGmJobOffers || [];
const d3Offer = pendingOffers.find(o => o.division === 'd3');

// 2. 軽量状態だった D3 クラブへの GM オファー受諾（acceptGmJobOffer）が正しく動作すること
let acceptOk = false;
let acceptedDiv = null;
let acceptedRosterLen = 0;
let multiPlayerCount = 0;
if (d3Offer) {
  acceptOk = acceptGmJobOffer(d3Offer.clubId);
  const newPc = getPlayerClub();
  acceptedDiv = getPlayerDivision();
  acceptedRosterLen = newPc && Array.isArray(newPc.players) ? newPc.players.length : 0;
  multiPlayerCount = getAllEnglishLeagueClubs().filter(c => c.isPlayer).length;
}

// 3. 軽量クラブを含む再建オファー（handleBoardRelegationRestart）でロスターが展開されること
setupNewGame('c01');
const d4Target = gameState.competitions.leagueTwo.clubs.find(c => !c.players);
handleBoardRelegationRestart(d4Target.id);
const restartedClub = getPlayerClub();
const restartedDiv = getPlayerDivision();
const restartedRosterLen = restartedClub && Array.isArray(restartedClub.players) ? restartedClub.players.length : 0;

// 4. D4・D3・EFT のカレンダー＆週間スケジュール色クラス出力確認
setupNewGame('l2_01');
renderMonthCalendar();
const calD4Html = document.getElementById('calendar-days-grid').innerHTML;
const r1EftDay = gameState.calendar.find(d => d.isCupMatchDay && d.cupCompType === 'leagueTrophy' && d.cupRoundKey === 'R1');
if (r1EftDay) gameState.currentDayIndex = r1EftDay.dayIndex;
renderWeeklySchedule();
const weeklyEftHtml = document.getElementById('weekly-schedule-track').innerHTML;

setupNewGame('l1_01');
renderMonthCalendar();
const calD3Html = document.getElementById('calendar-days-grid').innerHTML;

console.log(JSON.stringify({
  timelineOutcome: timelineEntry ? timelineEntry.outcomeLabel : null,
  hasD3Offer: Boolean(d3Offer),
  acceptOk,
  acceptedDiv,
  acceptedRosterLen,
  multiPlayerCount,
  restartedOk: Boolean(restartedClub && restartedClub.id === d4Target.id),
  restartedDiv,
  restartedRosterLen,
  calD4HasEngD4: calD4Html.includes('match-comp-eng-d4'),
  calD4HasEft: calD4Html.includes('match-comp-eft') && calD4Html.includes('badge-comp-eft'),
  weeklyHasEft: weeklyEftHtml.includes('match-comp-eft') && weeklyEftHtml.includes('badge-comp-eft'),
  calD3HasEngD3: calD3Html.includes('match-comp-eng-d3'),
}));
"""
        data = json.loads(run_vm_test(script).strip())
        self.assertEqual(data['timelineOutcome'], '優勝・昇格')
        self.assertTrue(data['hasD3Offer'])
        self.assertTrue(data['acceptOk'])
        self.assertEqual(data['acceptedDiv'], 'd3')
        self.assertGreaterEqual(data['acceptedRosterLen'], 18)
        self.assertEqual(data['multiPlayerCount'], 1)
        self.assertTrue(data['restartedOk'])
        self.assertEqual(data['restartedDiv'], 'd4')
        self.assertGreaterEqual(data['restartedRosterLen'], 18)
        self.assertTrue(data['calD4HasEngD4'])
        self.assertTrue(data['calD4HasEft'])
        self.assertTrue(data['weeklyHasEft'])
        self.assertTrue(data['calD3HasEngD3'])

    def test_14_realistic_injury_system_stats_and_market_value(self):
        """現実準拠4段階負傷・能力/体質変動・市場価値連動・45日オフ持ち越し・CPU適用を検証"""
        script = r"""
setupNewGame('manc');
const gs = gameState;
const pc = getPlayerClub();
const cpuClub = gs.clubs.find(c => c && !c.isPlayer && Array.isArray(c.players) && c.players.length >= 18);

// 1. rollInjurySeverityAndDetails が4段階を返すこと
const grades = new Set();
const sampleP = pc.players[0];
for (let i = 0; i < 400; i++) {
  const sp = rollInjurySeverityAndDetails(sampleP, { source: 'match', division: 'd1' });
  grades.add(sp.grade);
}

// 2. Grade 4 負傷適用・専門医25%短縮・能力/体質低下・市場価値下落＆回復
const targetA = pc.players[1];
targetA.age = 27;
targetA.sta = 80;
targetA.atk = 82;
targetA.def = 78;
targetA.growthCurve = 'standard';
targetA.growthType = 'standard';
targetA.traits = [];
targetA.injuryProneness = 45;
targetA.attributes = null;
targetA.injuryHistory = { seasonInjuryDays: 0, prevSeasonInjuryDays: 0, seasonGrade2PlusCount: 0, majorInjuryCount: 0, lastMajorInjurySeason: null };
const valBefore = calculatePlayerMarketValue(targetA);
const ovrBefore = getPlayerOverallRating(targetA);
const proneBefore = targetA.injuryProneness;

const aclSpec = { grade: 4, label: '超長期', diagnosis: '前十字靭帯断裂', days: 200, weeks: 29, specialistCostK: 1500 };
const amNormal = applyPlayerInjury(targetA, aclSpec, { specialistUsed: false });
const valDuringAcl = calculatePlayerMarketValue(targetA);
const ovrAfterAcl = getPlayerOverallRating(targetA);
const multDuringAcl = getInjuryMarketValueMultiplier(targetA);

// 専門医オプション検証（別選手）
const targetB = pc.players[2];
targetB.age = 26;
targetB.sta = 80;
targetB.growthCurve = 'standard';
targetB.growthType = 'standard';
targetB.traits = [];
targetB.injuryProneness = 45;
targetB.injuryHistory = { seasonInjuryDays: 0, prevSeasonInjuryDays: 0, seasonGrade2PlusCount: 0, majorInjuryCount: 0, lastMajorInjurySeason: null };
const amSpec = applyPlayerInjury(targetB, aclSpec, { specialistUsed: true });

// 復帰後も負傷歴ペナルティが残り、健康なシーズン経過で回復すること
targetA.injuryDays = 0;
targetA.injuryWeeks = 0;
const multPostRecovery = getInjuryMarketValueMultiplier(targetA);
targetA.appearances = 30;
rollSeasonEndInjuryHistoryDecay(targetA); // season1 end -> prevSeasonInjuryDays=200, seasonGrade2Plus=0
targetA.appearances = 30;
rollSeasonEndInjuryHistoryDecay(targetA); // season2 healthy -> majorInjuryCount減少, prevSeason=0
const multAfterHealthySeason = getInjuryMarketValueMultiplier(targetA);

// 3. startNextSeason のオフシーズン45日減算（長期離脱の翌季持ち越し）
const carryPlayer = pc.players[3];
carryPlayer.injuryDays = 180;
carryPlayer.injuryWeeks = 26;
carryPlayer.contractYears = 3;
// 必須：seasonHistory整合のため最低限の配列だけ残して startNextSeason 実施
const carryId = carryPlayer.id;
gs.isSeasonOver = true;
startNextSeason();
const carriedAfter = pc.players.find(x => x.id === carryId);

// 4. CPUクラブへの負傷適用（processMatchInjuriesForClub + 週次トレーニング）
const cpuTarget = cpuClub.players[0];
cpuTarget.injuryDays = 0;
cpuTarget.injuryWeeks = 0;
const cpuValBefore = calculatePlayerMarketValue(cpuTarget);
applyPlayerInjury(cpuTarget, { grade: 3, label: '重傷', diagnosis: '半月板損傷', days: 90, weeks: 13, specialistCostK: 900 }, { specialistUsed: false });
const cpuValAfter = calculatePlayerMarketValue(cpuTarget);

console.log(JSON.stringify({
  hasAllFourGrades: grades.has(1) && grades.has(2) && grades.has(3) && grades.has(4),
  amNormalDays: amNormal.finalDays,
  amSpecDays: amSpec.finalDays,
  proneIncreased: targetA.injuryProneness > proneBefore && amSpec.proneDelta < amNormal.proneDelta,
  staDropped: amNormal.staDelta < 0 && ovrAfterAcl <= ovrBefore,
  valBefore,
  valDuringAcl,
  multDuringAcl,
  multPostRecovery,
  multAfterHealthySeason,
  carriedDays: carriedAfter ? carriedAfter.injuryDays : -1,
  carriedWeeks: carriedAfter ? carriedAfter.injuryWeeks : -1,
  cpuValBefore,
  cpuValAfter,
  durTextLong: formatPlayerInjuryDurationText({ injuryDays: 120 }),
}));
"""
        data = json.loads(run_vm_test(script).strip())
        self.assertTrue(data['hasAllFourGrades'])
        self.assertEqual(data['amNormalDays'], 200)
        self.assertEqual(data['amSpecDays'], 150)  # 25%減
        self.assertTrue(data['proneIncreased'])
        self.assertTrue(data['staDropped'])
        self.assertLess(data['valDuringAcl'], data['valBefore'] * 0.65)
        self.assertLess(data['multDuringAcl'], 0.60)
        self.assertLess(data['multPostRecovery'], 0.90)
        self.assertGreater(data['multAfterHealthySeason'], data['multPostRecovery'])
        self.assertEqual(data['carriedDays'], 135)  # 180 - 45
        self.assertEqual(data['carriedWeeks'], 20)
        self.assertLess(data['cpuValAfter'], data['cpuValBefore'])
        self.assertIn('か月', data['durTextLong'])

    def test_15_flexible_lineup_proposals_and_manager_branching(self):
        """直近不振M4提案・監督承認/条件付き/拒否分岐・選手直訴拒否・業務タスクGM提案・事後評価を検証"""
        script = r"""
setupNewGame('manc');
const gs = gameState;
const pc = getPlayerClub();
if (!pc.manager) pc.manager = { name: 'テスト監督', trust: 75, preferredFormation: '4-3-3', preferredTactic: 'possession' };
pc.manager.trust = 75;

const starters = pc.players.filter(p => p && p.isStarter);
const bench = pc.players.filter(p => p && !p.isStarter && !p.isRetired);

// 1. M4: 直近3戦不振のスタメンがいれば監督から不振除外提案が出ること
const outSt = starters.find(s => (s.assignedPos || s.pos) !== 'GK' && bench.some(b => hasUsablePositionFit(b, s.assignedPos || s.pos)));
const slotPos = outSt.assignedPos || outSt.pos;
const inBench = bench.find(b => hasUsablePositionFit(b, slotPos));
outSt.recentFormRatings = [5.8, 5.7, 5.9];
outSt.form = 38;
outSt.fatigue = 10;
const m4 = buildLineupConsultationCandidate(pc, 'manager');

// 2. 統一評価エンジンの3分岐: approve / conditional / reject
// (a) approve: out不振 + in好調・高実力
outSt.atk = 62; outSt.def = 62; outSt.sta = 62;
outSt.recentFormRatings = [5.6, 5.8, 5.9];
outSt.form = 32;
outSt.fatigue = 62;
inBench.pos = slotPos; inBench.primaryPosition = slotPos;
inBench.atk = 82; inBench.def = 82; inBench.sta = 82;
inBench.recentFormRatings = [7.4, 7.2, 7.5];
inBench.form = 78;
inBench.fatigue = 10;
const evalApprove = evaluateManagerLineupProposal(pc, outSt, inBench, { source: 'gm', stance: 'form_care' });

// (b) reject: out好調・高実力 + チーム3連勝中 + in低調・低実力
outSt.atk = 86; outSt.def = 86; outSt.sta = 84;
outSt.recentFormRatings = [7.4, 7.6, 7.3];
outSt.form = 75;
outSt.fatigue = 12;
inBench.atk = 65; inBench.def = 65; inBench.sta = 65;
inBench.recentFormRatings = [6.0, 5.9, 6.1];
inBench.form = 38;
gs.matchHistory = [
  { isPlayerHome: true, homeScore: 2, awayScore: 0 },
  { isPlayerHome: true, homeScore: 3, awayScore: 1 },
  { isPlayerHome: true, homeScore: 1, awayScore: 0 }
];
const evalReject = evaluateManagerLineupProposal(pc, outSt, inBench, { source: 'gm', stance: 'youth_test' });

// (c) conditional: 互角・僅差条件
gs.matchHistory = [];
outSt.atk = 74; outSt.def = 74; outSt.sta = 74;
outSt.recentFormRatings = [6.5, 6.6, 6.5];
outSt.form = 52;
inBench.atk = 74; inBench.def = 74; inBench.sta = 74;
inBench.recentFormRatings = [6.6, 6.5, 6.6];
inBench.form = 54;
const evalCond = evaluateManagerLineupProposal(pc, outSt, inBench, { source: 'gm', stance: 'form_care' });

// 3. 選手直訴を監督に伝えて拒否されるケースがあること
outSt.atk = 88; outSt.def = 88; outSt.sta = 86;
outSt.recentFormRatings = [7.6, 7.5, 7.7];
outSt.form = 78;
inBench.atk = 62; inBench.def = 62; inBench.sta = 62;
inBench.recentFormRatings = [5.9, 6.0, 5.9];
inBench.form = 35;
resolveLineupConsultationDecision({
  id: 'test_p1_reject',
  kind: 'player',
  scenario: 'P1',
  outPlayerId: outSt.id,
  inPlayerId: inBench.id,
  playerId: inBench.id
}, 'accept');
const rejectedKeptStarter = Boolean(outSt.isStarter && !inBench.isStarter);

// 4. 業務タスクに「監督へ選手起用を提案」が含まれ、2件制限が機能すること
renderGmDuties();
const dutyHtml = document.getElementById('gm-tasks-list').innerHTML;
const hasProposalDuty = dutyHtml.includes('open-gm-lineup-proposal') && dutyHtml.includes('起用・戦術を提案');
submitGmLineupProposal(outSt.id, inBench.id, 'hot_hand');
submitGmLineupProposal(outSt.id, inBench.id, 'form_care');
const usedCount = gs.gmLineupProposalMatchCount;
const blockedThird = submitGmLineupProposal(outSt.id, inBench.id, 'youth_test');

// 5. 次戦パフォーマンス連動フィードバック（6.8以上で信頼度・士気UP）
const trackedTarget = bench[0];
registerTrackedLineupProposal(pc, outSt, trackedTarget, { source: 'gm', forced: true });
const trustBeforeFb = pc.manager.trust;
trackedTarget.recentFormRatings = [7.4];
const fbRes = evaluateTrackedLineupProposalsAfterMatch(pc, { suppressModal: true });

console.log(JSON.stringify({
  m4Scenario: m4 ? m4.scenario : null,
  m4HasRecentScore: Boolean(m4 && m4.speech.includes('直近平均')),
  approveDecision: evalApprove.decision,
  rejectDecision: evalReject.decision,
  condDecision: evalCond.decision,
  rejectedKeptStarter,
  hasProposalDuty,
  usedCount,
  blockedThirdIsNull: blockedThird === null,
  fbOutcome: fbRes[0] ? fbRes[0].outcome : null,
  trustGainedAfterSuccess: pc.manager.trust > trustBeforeFb,
}));
"""
        data = json.loads(run_vm_test(script).strip())
        self.assertEqual(data['m4Scenario'], 'M4')
        self.assertTrue(data['m4HasRecentScore'])
        self.assertEqual(data['approveDecision'], 'approve')
        self.assertEqual(data['rejectDecision'], 'reject')
        self.assertEqual(data['condDecision'], 'conditional')
        self.assertTrue(data['rejectedKeptStarter'])
        self.assertTrue(data['hasProposalDuty'])
        self.assertEqual(data['usedCount'], 2)
        self.assertTrue(data['blockedThirdIsNull'])
        self.assertEqual(data['fbOutcome'], 'success')
        self.assertTrue(data['trustGainedAfterSuccess'])

    def test_16_ui_refresh_visual_components(self):
        """UI刷新7項目調整：バナー削除・リング3色・戦術図解内テキスト・疲労バー単体・4位以下・比較バー色分けを検証"""
        script = r"""
const _origGet16 = document.getElementById;
document.getElementById = function(id) {
  const el = _origGet16.call(this, id);
  if (el && !el.removeAttribute) el.removeAttribute = function() {};
  if (el && !el.querySelector) el.querySelector = function() { return null; };
  if (el && !el.querySelectorAll) el.querySelectorAll = function() { return []; };
  if (el && el.style && !el.style.setProperty) el.style.setProperty = function() {};
  return el;
};
if (typeof generatePlayerAvatar === 'function') generatePlayerAvatar = function() {};
setupNewGame('manc');
const gs = gameState;
const pc = getPlayerClub();
pc.played = 3;
pc.recentForm = ['W', 'D', 'W'];
pc.boardConfidence = 30;       // 赤が実描画に反映されることを確認
renderOfficeOverview();
renderWeeklySchedule();
const ovHtml = document.getElementById('office-overview-panel').innerHTML;
const wkHtml = document.getElementById('weekly-schedule-track').innerHTML;
const ringGreen = buildMiniRingGaugeSvg(80);
const ringYellow = buildMiniRingGaugeSvg(55);
const ringRed = buildMiniRingGaugeSvg(30);

// 2. 戦術図解SVG（狙い・効果・特徴あり）＆選手一覧コンディションバーのみ
const tacSvgs = ['possession', 'gegenpress', 'counter', 'wingplay', 'parkthebus'].map(t => buildTacticDiagramSvg(t));
renderTacticsVisualPreview('gegenpress');
const tacPreviewHtml = document.getElementById('tactics-visual-preview').innerHTML;
const ftgCell = formatFatigueCellHtml(pc.players[0]);
const formCell = formatFormArrowHtml(pc.players[0]);

// 3. 施設SVG＆renderFacilitiesAndYouthバグ修正確認、財務チャート＆PSRゲージ
renderFacilitiesAndYouth();
const facHtml = document.getElementById('facilities-grid').innerHTML;
gs.financeSubtab = 'cashflow';
gs.monthlyReports = [
  { year: 2026, month: 8, matchIncome: 4200, transferIn: 0, payrollPaid: 2800, netBalance: 1400, endFunds: 61400 },
  { year: 2026, month: 9, matchIncome: 3800, transferIn: 0, payrollPaid: 3100, netBalance: -500, endFunds: 60900 }
];
renderFinanceBudgetPanel();
const finHtml = document.getElementById('finance-budget-dashboard-root').innerHTML;
renderBoardPsrSponsorPanel(pc);
const psrHtml = document.getElementById('board-psr-sponsor-panel').innerHTML;

// 4. 個人スタッツTOP3表彰台＋4位以下テーブルのみ、順位表フォーム、通常六角形レーダー
for (let i = 0; i < 5; i++) {
  pc.players[i].goals = 10 - i;
  pc.players[i].appearances = 4;
}
renderLeagueStats('goals');
const podiumHtml = document.getElementById('stats-podium-strip').innerHTML;
const podiumHidden = document.getElementById('stats-podium-strip').classList.contains('hidden');
const statsTheadHtml = document.getElementById('stats-ranking-thead').innerHTML;
const statsTbodyHtml = document.getElementById('top-scorers-tbody').innerHTML;
renderStandings();
const standHtml = document.getElementById('standings-tbody').innerHTML;
const targetOpp = gameState.clubs[1].players[0];
openPlayerProfileModal(targetOpp.id);
const profileModalHtml = document.getElementById('profile-modal-body') ? document.getElementById('profile-modal-body').innerHTML : '';

openContractNegotiationModal(pc.players[0].id);
const renewalOpened = Boolean(
  gs.negotiationSession &&
  gs.negotiationSession.mode === 'renewal' &&
  document.getElementById('negotiation-modal') &&
  !document.getElementById('negotiation-modal').classList.contains('hidden')
);

console.log(JSON.stringify({
  noNextBanner: !ovHtml.includes('office-next-match-banner'),
  hasThreeRingColors: ovHtml.includes('#ef4444') && ringGreen.includes('#2ecc71') && ringYellow.includes('#facc15') && ringRed.includes('#ef4444'),
  hasWeeklyEmblem: wkHtml.includes('weekly-opp-emblem') || !wkHtml.includes('day-event-match'),
  allFiveTacSvgs: tacSvgs.every(s => s.includes('<svg') && s.includes('tactic-diagram-svg')),
  hasTacAimAndEffect: tacPreviewHtml.includes('狙い') && tacPreviewHtml.includes('効果') && tacPreviewHtml.includes('前線奪取'),
  ftgIsBarOnly: ftgCell.includes('fatigue-chip') && ftgCell.includes('is-bar-only') && !/>\d+</.test(ftgCell),
  hasFormSvg: formCell.includes('form-arrow-svg'),
  hasThreeFacIllus: (facHtml.match(/facility-illus-svg/g) || []).length === 3,
  hasFinChart: finHtml.includes('finance-cf-chart-svg'),
  hasPsrGauge: psrHtml.includes('board-psr-gauge-track'),
  podiumHas3AndTableStarts4: !podiumHidden && (podiumHtml.match(/stats-podium-item/g) || []).length === 3 && !statsTbodyHtml.includes('rank-badge rank-1') && statsTbodyHtml.includes('>4<') && (statsTheadHtml.match(/<th/g) || []).length === 5 && !statsTheadHtml.includes('出場'),
  standHasFormDots: standHtml.includes('form-dots-row'),
  noOverlayHexOnCompare: !profileModalHtml.includes('hex-compare-polygon'),
  compareBarsHaveWinLose: profileModalHtml.includes('compare-bar-fill') && (profileModalHtml.includes('is-win') || profileModalHtml.includes('is-tie')),
  renewalOpened,
}));
"""
        data = json.loads(run_vm_test(script).strip())
        for k, v in data.items():
            self.assertTrue(v, f"{k} expected True but got {v}")

    def test_17_swiss_country_protection_and_randomized_league_schedule(self):
        """欧州コンペ同国対戦回避・他リーグ重複抑止、および国内リーグ戦対戦順ランダム化・連続H/A抑止を検証"""
        script = r"""
function checkEuroComp(comp) {
  const sched = comp.leagueSchedule || [];
  let sameAssoc = 0;
  let over2SameOther = 0;
  let dupOpp = 0;
  let badHomeAway = 0;
  const oppMap = new Map();
  const assocMap = new Map();
  const haMap = new Map();
  for (const round of sched) {
    for (const m of round) {
      const aH = resolveSwissClubAssociation(m.homeClub);
      const aA = resolveSwissClubAssociation(m.awayClub);
      if (aH === aA) sameAssoc++;
      if (!oppMap.has(m.homeId)) oppMap.set(m.homeId, new Set());
      if (!oppMap.has(m.awayId)) oppMap.set(m.awayId, new Set());
      if (oppMap.get(m.homeId).has(m.awayId) || oppMap.get(m.awayId).has(m.homeId)) dupOpp++;
      oppMap.get(m.homeId).add(m.awayId);
      oppMap.get(m.awayId).add(m.homeId);

      if (!assocMap.has(m.homeId)) assocMap.set(m.homeId, {});
      if (!assocMap.has(m.awayId)) assocMap.set(m.awayId, {});
      assocMap.get(m.homeId)[aA] = (assocMap.get(m.homeId)[aA] || 0) + 1;
      assocMap.get(m.awayId)[aH] = (assocMap.get(m.awayId)[aH] || 0) + 1;

      if (!haMap.has(m.homeId)) haMap.set(m.homeId, { h: 0, a: 0 });
      if (!haMap.has(m.awayId)) haMap.set(m.awayId, { h: 0, a: 0 });
      haMap.get(m.homeId).h++;
      haMap.get(m.awayId).a++;
    }
  }
  for (const [, cntObj] of assocMap.entries()) {
    for (const k of Object.keys(cntObj)) {
      if (cntObj[k] >= 3) over2SameOther++;
    }
  }
  const expectedHalf = Math.floor(sched.length / 2);
  for (const [, ha] of haMap.entries()) {
    if (ha.h !== expectedHalf || ha.a !== expectedHalf) badHomeAway++;
  }
  return { shortCode: comp.shortCode, rounds: sched.length, sameAssoc, over2SameOther, dupOpp, badHomeAway, teamCount: oppMap.size };
}

function checkLeagueSched(schedule, clubs) {
  const streaks = new Map();
  const pairs = new Map();
  let worstStreak = 0;
  let dupPair = 0;
  for (const wk of schedule) {
    const seenInWk = new Set();
    for (const m of wk) {
      if (m.homeId === m.awayId || seenInWk.has(m.homeId) || seenInWk.has(m.awayId)) dupPair++;
      seenInWk.add(m.homeId);
      seenInWk.add(m.awayId);
      const pk = `${m.homeId}->${m.awayId}`;
      pairs.set(pk, (pairs.get(pk) || 0) + 1);
      if (pairs.get(pk) > 1) dupPair++;
      for (const [id, typ] of [[m.homeId, 'H'], [m.awayId, 'A']]) {
        const prev = streaks.get(id) || { t: '', c: 0 };
        const nc = prev.t === typ ? prev.c + 1 : 1;
        streaks.set(id, { t: typ, c: nc });
        if (nc > worstStreak) worstStreak = nc;
      }
    }
  }
  return {
    weeks: schedule.length,
    uniqueDirectedPairs: pairs.size,
    expectedPairs: clubs.length * (clubs.length - 1),
    dupPair,
    worstStreak
  };
}

const firstOppsRuns = [];
const euroChecks = [];
let streakOkD1 = true;
for (let t = 0; t < 3; t++) {
  setupNewGame('manchester_b');
  const gs = gameState;
  for (const ek of ['championsCup', 'europaCup', 'conferenceCup']) {
    euroChecks.push(checkEuroComp(gs.competitions[ek]));
  }
  const mbOpps = gs.schedule.slice(0, 19).map(wk => {
    const m = wk.find(x => x.homeId === 'manchester_b' || x.awayId === 'manchester_b');
    return m.homeId === 'manchester_b' ? m.awayId : m.homeId;
  });
  firstOppsRuns.push(mbOpps);
  const chkD1 = checkLeagueSched(gs.schedule, gs.clubs);
  if (chkD1.weeks !== 38 || chkD1.uniqueDirectedPairs !== 380 || chkD1.dupPair !== 0 || chkD1.worstStreak > 2) {
    streakOkD1 = false;
  }
}

// 46節（24チーム）も検証
setupNewGame('l1_01');
const chkD3 = checkLeagueSched(gameState.schedule, gameState.competitions.leagueOne.clubs);

// マンチェスターBの前半19試合の相手が弱い順（定義末尾→先頭）固定になっていないこと
const defOrderWeakToStrong = CLUB_DEFINITIONS.slice(1).reverse().map(c => c.id);
const anyNotWeakOrder = firstOppsRuns.some(seq => JSON.stringify(seq) !== JSON.stringify(defOrderWeakToStrong));
const variesAcrossRuns = (new Set(firstOppsRuns.map(s => JSON.stringify(s)))).size >= 2;

console.log(JSON.stringify({
  euroChecks,
  streakOkD1,
  chkD3,
  anyNotWeakOrder,
  variesAcrossRuns
}));
"""
        data = json.loads(run_vm_test(script).strip())
        for ec in data['euroChecks']:
            expected_rounds = 6 if ec['shortCode'] == 'ECS' else 8
            self.assertEqual(ec['rounds'], expected_rounds, f"{ec['shortCode']} の節数が想定外: {ec}")
            self.assertEqual(ec['teamCount'], 36)
            self.assertEqual(ec['sameAssoc'], 0, f"同国対戦が発生: {ec}")
            self.assertEqual(ec['over2SameOther'], 0, f"他国同リーグと3回以上対戦: {ec}")
            self.assertEqual(ec['dupOpp'], 0, f"同一相手との重複対戦: {ec}")
            self.assertEqual(ec['badHomeAway'], 0, f"H/A均等でないクラブあり: {ec}")
        self.assertTrue(data['streakOkD1'])
        self.assertEqual(data['chkD3']['weeks'], 46)
        self.assertEqual(data['chkD3']['uniqueDirectedPairs'], 24 * 23)
        self.assertEqual(data['chkD3']['dupPair'], 0)
        self.assertLessEqual(data['chkD3']['worstStreak'], 2)
        self.assertTrue(data['anyNotWeakOrder'])
        self.assertTrue(data['variesAcrossRuns'])

    def test_18_long_skip_completion_and_no_modal_stall(self):
        """長期日付スキップ(第5節・1月1日・デッドライン跨ぎ)がエラーやモーダル割り込みで止まらず完走し、例外時もUI復帰することを検証"""
        helper_js = r"""
let secModalCalled = 0;
const origShowSec = showSecretaryModal;
showSecretaryModal = function(cfg) {
  secModalCalled++;
  return origShowSec.apply(this, arguments);
};

const origSetTimeout = setTimeout;
const origClearTimeout = clearTimeout;
let pendingSkipFn = null;
setTimeout = function(fn, ms) {
  if (fn === stepSkipRun) {
    pendingSkipFn = fn;
    return 9999;
  }
  return origSetTimeout(fn, ms);
};
clearTimeout = function(id) {
  if (id === 9999) {
    pendingSkipFn = null;
    return;
  }
  return origClearTimeout(id);
};

function runSkipDriver(clubId, targetIdx) {
  setupNewGame(clubId);
  gameState.pendingInitialStaffSetup = false;
  appSettings.skipStop = { offers: false, injury: false, board: false, deadline: false };
  secModalCalled = 0;
  pendingSkipFn = null;
  skipToTargetDate(targetIdx);
  const initialDaysPerTick = skipRunState ? skipRunState.daysPerTick : 0;
  let ticks = 0;
  while (pendingSkipFn && ticks < 200) {
    const fn = pendingSkipFn;
    pendingSkipFn = null;
    fn();
    ticks++;
  }
  return {
    dayIdx: gameState.currentDayIndex,
    week: gameState.currentWeek,
    initialDaysPerTick,
    skipStateCleared: skipRunState === null,
    fastForwardCleared: isFastForwardingSeason === false,
    advancingFalse: gameState.isAdvancingCalendar === false,
    secModalCalled,
    crisis: Boolean(gameState.pendingBoardCrisis)
  };
}
"""
        script_d1 = helper_js + r"""
const d1Long = runSkipDriver('manchester_b', 250);

// 例外発生時のUI復帰テスト
setupNewGame('manchester_b');
gameState.pendingInitialStaffSetup = false;
appSettings.skipStop = { offers: false, injury: false, board: false, deadline: false };
skipToTargetDate(20);
const origAdvanceOne = advanceOneSkipDay;
advanceOneSkipDay = function() { throw new Error('simulated skip error'); };
if (pendingSkipFn) {
  const fn = pendingSkipFn;
  pendingSkipFn = null;
  fn();
}
advanceOneSkipDay = origAdvanceOne;
const errorRecovered = (skipRunState === null && isFastForwardingSeason === false);

setTimeout = origSetTimeout;
clearTimeout = origClearTimeout;
console.log(JSON.stringify({ d1Long, errorRecovered }));
"""
        script_d2 = helper_js + r"""
const d2Long = runSkipDriver('c01', 250);
setTimeout = origSetTimeout;
clearTimeout = origClearTimeout;
console.log(JSON.stringify({ d2Long }));
"""
        data_d1 = json.loads(run_vm_test(script_d1).strip())
        data_d2 = json.loads(run_vm_test(script_d2).strip())
        for label, res in [('d1Long', data_d1['d1Long']), ('d2Long', data_d2['d2Long'])]:
            if not res['crisis']:
                self.assertGreaterEqual(res['dayIdx'], 250, f"{label} が250日目に達する前に停止: {res}")
                self.assertGreaterEqual(res['week'], 15, f"{label} の週数が進んでいない: {res}")
            self.assertEqual(res['initialDaysPerTick'], 5)
            self.assertTrue(res['skipStateCleared'], f"{label} で skipRunState が残存")
            self.assertTrue(res['fastForwardCleared'], f"{label} で isFastForwardingSeason が true のまま")
            self.assertTrue(res['advancingFalse'], f"{label} で isAdvancingCalendar が二重起動")
            self.assertEqual(res['secModalCalled'], 0, f"{label} のスキップ中に秘書モーダルが割り込んだ")
        self.assertTrue(data_d1['errorRecovered'])

    def test_d2_non_euro_background_euro_fallback_completes_all_euro_cups(self):
        """全5カ国D2スタート（欧州不出場）でも衝突スロットがbackgroundEuroSlotsへ退避され欧州3大会の全17日程と優勝が決定すること"""
        script = r"""
const origLog = console.log;
console.log = () => {};
console.warn = () => {};

const countries = ['ENG', 'ESP', 'ITA', 'GER', 'FRA'];
const euroTypes = new Set(['euroLeaguePhase', 'euroPlayoff', 'championsCup', 'europaCup', 'conferenceCup']);
const results = [];

for (const cc of countries) {
  const d2Id = getCountryD2Definitions(cc)[0].id;
  setupNewGame(d2Id);
  const gs = gameState;
  const pClub = getPlayerClub();
  const cal = gs.calendar || [];

  let visibleEuroSlots = 0;
  let bgEuroSlots = 0;
  for (const day of cal) {
    if (!day) continue;
    if (day.isCupMatchDay && euroTypes.has(day.cupCompType)) visibleEuroSlots++;
    if (Array.isArray(day.backgroundEuroSlots)) bgEuroSlots += day.backgroundEuroSlots.length;
  }

  for (const day of cal) {
    if (!day) continue;
    gs.currentDayIndex = day.dayIndex;
    if (Array.isArray(day.backgroundCupDraws) && day.backgroundCupDraws.length > 0) {
      for (const draw of day.backgroundCupDraws) {
        if (draw && draw.compType && draw.roundKey) {
          processCupMatchDay(draw.compType, draw.roundKey);
        }
      }
    }
    if (Array.isArray(day.backgroundEuroSlots) && day.backgroundEuroSlots.length > 0) {
      for (const es of day.backgroundEuroSlots) {
        if (!es) continue;
        if (es.cupCompType === 'euroLeaguePhase') {
          advanceEuroLeaguePhase(es.euroMd, es.euroCompKeys || null);
        } else if (es.cupCompType === 'euroPlayoff') {
          advanceEuroPlayoffRound(es.cupLeg || null);
        } else if (es.cupCompType && es.cupRoundKey) {
          processCupMatchDay(es.cupCompType, es.cupRoundKey, false, es.cupLeg || null);
        }
      }
    }
    if (!day.isCupMatchDay || day.played) continue;
    if (day.cupCompType === 'preseasonCup') { day.played = true; continue; }
    if (day.cupCompType === 'euroLeaguePhase' || day.euroMd) {
      advanceEuroLeaguePhase(day.euroMd || 1, day.euroCompKeys || null);
      day.played = true;
      continue;
    }
    if (day.cupCompType === 'euroPlayoff') {
      advanceEuroPlayoffRound(day.cupLeg || null);
      day.played = true;
      continue;
    }
    if (day.cupCompType && day.cupRoundKey) {
      const comp = gs.competitions && gs.competitions[day.cupCompType];
      const matches = comp && comp.rounds && comp.rounds[day.cupRoundKey];
      const pm = Array.isArray(matches) ? matches.find(m => m && (m.homeId === pClub.id || m.awayId === pClub.id)) : null;
      if (pm && !pm.played) {
        const isHome = pm.homeId === pClub.id;
        finalizeCupMatch(day.cupCompType, day.cupRoundKey, pm, true, isHome ? 2 : 0, isHome ? 0 : 2);
      }
      processCupMatchDay(day.cupCompType, day.cupRoundKey, false, day.cupLeg || null);
      day.played = true;
    }
  }

  const comps = gs.competitions || {};
  results.push({
    country: cc,
    clubId: d2Id,
    visibleEuroSlots,
    bgEuroSlots,
    totalEuroSlots: visibleEuroSlots + bgEuroSlots,
    ectWinner: comps.championsCup && comps.championsCup.winner ? comps.championsCup.winner.id : null,
    epcWinner: comps.europaCup && comps.europaCup.winner ? comps.europaCup.winner.id : null,
    ecsWinner: comps.conferenceCup && comps.conferenceCup.winner ? comps.conferenceCup.winner.id : null,
  });
}

console.log = origLog;
console.log(JSON.stringify(results));
"""
        results = json.loads(run_vm_test(script).strip())
        self.assertEqual(len(results), 5)
        for row in results:
            cc = row['country']
            self.assertEqual(row['totalEuroSlots'], 23, f"{cc} D2 で欧州大会日程(ECT/EPC 17 + ECS LP裏6 = 23)が欠落: {row}")
            self.assertTrue(row['ectWinner'], f"{cc} D2 で ECT 優勝クラブが未確定: {row}")
            self.assertTrue(row['epcWinner'], f"{cc} D2 で EPC 優勝クラブが未確定: {row}")
            self.assertTrue(row['ecsWinner'], f"{cc} D2 で ECS 優勝クラブが未確定: {row}")


if __name__ == '__main__':
    unittest.main()
