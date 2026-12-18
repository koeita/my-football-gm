# -*- coding: utf-8 -*-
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


class TestCalendarRealism(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.node = resolve_node_executable()
        with open(os.path.join(ROOT_DIR, 'index.html'), 'r', encoding='utf-8') as f:
            cls.index_html = f.read()
        with open(os.path.join(ROOT_DIR, 'calendar-rules.js'), 'r', encoding='utf-8') as f:
            cls.rules_js = f.read()
        with open(os.path.join(ROOT_DIR, 'national-teams.js'), 'r', encoding='utf-8') as f:
            cls.nt_js = f.read()
        with open(os.path.join(ROOT_DIR, 'main.js'), 'r', encoding='utf-8') as f:
            cls.main_js = f.read()
        with open(os.path.join(ROOT_DIR, 'competitions.js'), 'r', encoding='utf-8') as f:
            cls.comp_js = f.read()

    def _run_node(self, script):
        proc = subprocess.run(
            [self.node, '-e', script],
            cwd=ROOT_DIR,
            capture_output=True,
            text=True,
            encoding='utf-8',
            timeout=30,
        )
        if proc.returncode != 0:
            self.fail(f"Node script failed ({proc.returncode}):\nSTDOUT:\n{proc.stdout}\nSTDERR:\n{proc.stderr}")
        return proc.stdout.strip()

    def test_1_script_load_order_and_compliance(self):
        """index.html での読込順と、新規コード・UIに実在大会名・絵文字・角括弧ラベルがないこと"""
        idx_data = self.index_html.index('src="data.js')
        idx_rules = self.index_html.index('src="calendar-rules.js')
        idx_nt = self.index_html.index('src="national-teams.js')
        idx_main = self.index_html.index('src="main.js')
        self.assertLess(idx_data, idx_rules)
        self.assertLess(idx_rules, idx_nt)
        self.assertLess(idx_nt, idx_main)

        for src in (self.rules_js, self.nt_js):
            for forbidden in ('ワールドカップ', 'プレミアリーグ', 'チャンピオンズリーグ', 'アジアカップ', 'アフリカネイションズ', 'EURO20', 'FIFA'):
                self.assertNotIn(forbidden, src)
            self.assertFalse(re.search(r'[\U0001F300-\U0001FAFF\u26bd]', src))

    def test_2_calendar_invariants_across_35_years_via_main_and_competitions(self):
        """2026〜2060年度 × (38, 46節) × 3欧州大会で main.js + competitions.js 結合の全不変条件を満たすこと"""
        script = r"""
const fs = require('fs');
const vm = require('vm');
const cr = require('./calendar-rules.js');

const mainCode = fs.readFileSync('./main.js', 'utf8');
const compCode = fs.readFileSync('./competitions.js', 'utf8');

function extractFunc(src, name) {
  const marker = 'function ' + name + '(';
  const start = src.indexOf(marker);
  if (start === -1) throw new Error('Missing function: ' + name);
  let i = src.indexOf('{', start);
  let depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error('Unclosed function: ' + name);
}

const sandbox = {
  ...cr,
  console,
  Math, Date, Set, Map, Array, Object, Number, String, Boolean,
  gameState: { clubs: [], competitions: {}, schedule: [], calendar: [], currentWeek: 0, totalWeeks: 38 },
  getPlayerClub: () => sandbox.gameState.clubs[0]
};
vm.createContext(sandbox);
vm.runInContext(extractFunc(mainCode, 'generateSeasonCalendar'), sandbox);
vm.runInContext(extractFunc(compCode, 'injectCupMatchesIntoCalendar'), sandbox);

const errors = [];
let totalCases = 0;

for (let y = 2026; y <= 2060; y++) {
  for (const rounds of [38, 46]) {
    for (const euroKey of ['championsCup', 'europaCup', 'conferenceCup']) {
      totalCases++;
      const playerClub = { id: 'p1', isPlayer: true };
      const codeMap = { championsCup: 'ECT', europaCup: 'EPC', conferenceCup: 'ECS' };
      sandbox.gameState = {
        season: y - 2025,
        clubs: [playerClub],
        competitions: {
          championsCup: { shortCode: 'ECT', participants: euroKey === 'championsCup' ? [playerClub] : [] },
          europaCup: { shortCode: 'EPC', participants: euroKey === 'europaCup' ? [playerClub] : [] },
          conferenceCup: { shortCode: 'ECS', participants: euroKey === 'conferenceCup' ? [playerClub] : [] }
        },
        schedule: Array.from({ length: rounds }, (_, k) => [{ homeId: 'p1', awayId: 'c2', played: false }]),
        calendar: [],
        currentWeek: 0,
        totalWeeks: rounds
      };

      sandbox.gameState.calendar = sandbox.generateSeasonCalendar(y, sandbox.gameState.schedule, rounds);
      sandbox.injectCupMatchesIntoCalendar();

      const cal = sandbox.gameState.calendar;
      const md = cal.filter(d => d.isMatchDay);
      const cups = cal.filter(d => d.isCupMatchDay);

      if (md.length !== rounds) errors.push(`${y}/${rounds}/${euroKey}: md.length=${md.length}`);
      if (md[0].dayOfWeek !== 6) errors.push(`${y}/${rounds}/${euroKey}: open dow=${md[0].dayOfWeek}`);
      if (md[md.length - 1].dayOfWeek !== 6) errors.push(`${y}/${rounds}/${euroKey}: close dow=${md[md.length - 1].dayOfWeek}`);

      // 最終節月の範囲（1部は5/14-24、2部は5/2-8）
      const closeD = md[md.length - 1];
      if (closeD.month !== 5) errors.push(`${y}/${rounds}/${euroKey}: close month=${closeD.month}`);
      if (rounds === 38) {
        const hasNextSummer = ((y + 1) % 4 === 2) || ((y + 1) % 4 === 0);
        if (hasNextSummer && (closeD.day < 14 || closeD.day > 20)) errors.push(`${y}/${rounds}: summer close day=${closeD.day}`);
        if (!hasNextSummer && (closeD.day < 18 || closeD.day > 24)) errors.push(`${y}/${rounds}: normal close day=${closeD.day}`);
      } else {
        if (closeD.day < 2 || closeD.day > 8) errors.push(`${y}/46: close day=${closeD.day}`);
      }

      // 代表ウィーク4窓がすべて土曜を含み、期間中に公式戦0件
      const intlStartCount = cal.filter(d => d.intlBreakStart).length;
      const intlEndCount = cal.filter(d => d.intlBreakEnd).length;
      const intlSats = cal.filter(d => d.isIntlBreak && d.dayOfWeek === 6).length;
      if (intlStartCount !== 4 || intlEndCount !== 4 || intlSats !== 4) {
        errors.push(`${y}: intl windows invalid (${intlStartCount},${intlEndCount},${intlSats})`);
      }
      for (const d of cal) {
        if ((d.isIntlBreak || d.summerTournamentBlocked) && (d.isMatchDay || d.isCupMatchDay)) {
          errors.push(`${y}/${rounds}/${euroKey}: match on blocked day ${d.dateStr}`);
        }
      }

      // 12/26 と 1/1 がリーグ戦
      if (!cal.some(d => d.month === 12 && d.day === 26 && d.isMatchDay)) errors.push(`${y}/${rounds}: missing 12/26`);
      if (!cal.some(d => d.month === 1 && d.day === 1 && d.isMatchDay)) errors.push(`${y}/${rounds}: missing 1/1`);

      // 全試合間で最低中2日（日付差>=3日）
      const allMatchDays = cal.filter(d => d.isMatchDay || d.isCupMatchDay);
      for (let i = 1; i < allMatchDays.length; i++) {
        const diff = allMatchDays[i].dayIndex - allMatchDays[i - 1].dayIndex;
        if (diff < 3) errors.push(`${y}/${rounds}/${euroKey}: gap=${diff} (${allMatchDays[i-1].dateStr} -> ${allMatchDays[i].dateStr})`);
      }

      // カップ本数・曜日・時系列（L-CUP準決勝2レグ化で6枠、欧州: ECT/EPCは17枠、ECSはリーグ6節制で15枠）
      const wct = cups.filter(d => d.cupCompType === 'preseasonCup');
      const ncup = cups.filter(d => d.cupCompType === 'nationalCup');
      const lcup = cups.filter(d => d.cupCompType === 'leagueCup');
      const euro = cups.filter(d => d.cupCompType === 'euroLeaguePhase' || d.cupCompType === 'euroPlayoff' || d.cupCompType === euroKey);
      const expectedEuroCount = euroKey === 'conferenceCup' ? 15 : 17;
      if (wct.length !== 3 || ncup.length !== 5 || lcup.length !== 6 || euro.length !== expectedEuroCount) {
        errors.push(`${y}/${rounds}/${euroKey}: counts wct=${wct.length} n=${ncup.length} l=${lcup.length} e=${euro.length}`);
      }
      if (euroKey === 'conferenceCup') {
        const ecsLpDays = euro.filter(d => d.cupCompType === 'euroLeaguePhase');
        if (ecsLpDays.length !== 6) errors.push(`${y}/${rounds}/conferenceCup: lp=${ecsLpDays.length}`);
        for (const d of ecsLpDays) {
          if (!([10, 11, 12].includes(d.month) || (d.month === 9 && d.day >= 28))) errors.push(`${y}/${rounds}/conferenceCup: lp month=${d.month} (${d.dateStr})`);
        }
      }
      if (ncup.some(d => d.dayOfWeek !== 6)) errors.push(`${y}/${rounds}/${euroKey}: ncup not sat`);
      const expectedEuroCode = codeMap[euroKey];
      for (const e of euro) {
        if (e.cupCode !== expectedEuroCode) errors.push(`${y}/${euroKey}: code=${e.cupCode}`);
        if (e.cupRoundKey === 'FINAL') {
          const expDow = euroKey === 'championsCup' ? 6 : 3;
          if (e.dayOfWeek !== expDow) errors.push(`${y}/${euroKey}: final dow=${e.dayOfWeek}`);
          if (e.dayIndex === closeD.dayIndex) errors.push(`${y}/${euroKey}: final same day as league close`);
        } else {
          const expDows = euroKey === 'championsCup' ? [2, 3] : [4];
          if (!expDows.includes(e.dayOfWeek)) errors.push(`${y}/${euroKey}: ${e.cupLabel} dow=${e.dayOfWeek}`);
        }
      }

      // WCT は夏大会終了後かつ開幕前
      for (const w of wct) {
        if (w.dayIndex >= md[0].dayIndex) errors.push(`${y}/${rounds}: wct after open`);
      }
    }
  }
}

console.log(JSON.stringify({ totalCases, errorsCount: errors.length, sampleErrors: errors.slice(0, 10) }));
"""
        out = json.loads(self._run_node(script))
        self.assertEqual(out['totalCases'], 210)
        self.assertEqual(out['errorsCount'], 0, f"Calendar invariant failures: {out['sampleErrors']}")

    def test_3_international_tournaments_dates_and_cross_year_flags(self):
        """WCH (2026, 2030), EUN/SAN/NCN (2028), ACN (2028, 2032), AFN (2027, 2029, 2031) の年度跨ぎフラグ検証"""
        script = r"""
const fs = require('fs');
const vm = require('vm');
const cr = require('./calendar-rules.js');
const mainCode = fs.readFileSync('./main.js', 'utf8');
const start = mainCode.indexOf('function generateSeasonCalendar(');
let i = mainCode.indexOf('{', start), d = 0;
for (; i < mainCode.length; i++) { if (mainCode[i] === '{') d++; else if (mainCode[i] === '}' && --d === 0) break; }
const fn = mainCode.slice(start, i + 1);

const sandbox = { ...cr, gameState: {}, getPlayerClub: () => null };
vm.createContext(sandbox);
vm.runInContext(fn, sandbox);

const c2026 = sandbox.generateSeasonCalendar(2026, [], 38);
const c2027 = sandbox.generateSeasonCalendar(2027, [], 38);
const c2028 = sandbox.generateSeasonCalendar(2028, [], 38);

const find = (cal, m, day) => cal.find(x => x.month === m && x.day === day);
const res = {
  jul1_2026_cont: (find(c2026, 7, 1).continuingTournaments || []).map(t => t.code),
  jul19_2026_finals: (find(c2026, 7, 19).tournamentFinals || []).map(t => t.code),
  jul20_2026_tourn: find(c2026, 7, 20).tournamentDay,
  afn_2027_jan9: find(c2027, 1, 9) && find(c2026, 1, 9).tournamentCodes,
  acn_2028_jan8: find(c2027, 1, 8).tournamentCodes,
  afn_2027_blocks: find(c2026, 1, 15).summerTournamentBlocked,
  eun_2028_jun9_starts: (find(c2027, 6, 9).tournamentStarts || []).map(t => t.code),
  eun_2028_jul9_finals: (find(c2028, 7, 9).tournamentFinals || []).map(t => t.code),
  afn_2029_jan6: find(c2028, 1, 6).tournamentCodes,
  c2027_len: c2027.length, // 2028年は閏年を含むシーズン(2027/7/1〜2028/6/30)なので366日
  c2027_last: c2027[c2027.length - 1].dateStr
};
console.log(JSON.stringify(res));
"""
        res = json.loads(self._run_node(script))
        self.assertEqual(res['jul1_2026_cont'], ['WCH'])
        self.assertEqual(res['jul19_2026_finals'], ['WCH'])
        self.assertFalse(res['jul20_2026_tourn'])
        self.assertEqual(res['afn_2027_jan9'], ['AFN'])
        self.assertEqual(res['acn_2028_jan8'], ['ACN'])
        self.assertFalse(res['afn_2027_blocks'])
        self.assertEqual(sorted(res['eun_2028_jun9_starts']), ['EUN', 'NCN', 'SAN'])
        self.assertEqual(sorted(res['eun_2028_jul9_finals']), ['EUN', 'NCN', 'SAN'])
        self.assertEqual(res['afn_2029_jan6'], ['AFN'])
        self.assertEqual(res['c2027_len'], 366)
        self.assertEqual(res['c2027_last'], '2028-06-30')

    def test_4_national_teams_52_countries_and_weighted_draw(self):
        """52か国の地域網羅、23人選出、シード付き抽選の決定性・戦力単調性"""
        script = r"""
const fs = require('fs');
const nt = require('./national-teams.js');
const cr = require('./calendar-rules.js');
const dataCode = fs.readFileSync('./data.js', 'utf8');
const strengths = eval('(' + dataCode.match(/const NATIONAL_TEAM_STRENGTHS = (\{[\s\S]*?\});/)[1] + ')');

const sKeys = Object.keys(strengths).sort();
const rKeys = Object.keys(nt.NATIONAL_TEAM_REGIONS).sort();
const jKeys = Object.keys(nt.COUNTRY_NAME_JA).sort();

const players = [];
for (let i = 0; i < 4; i++) players.push({ id: 'gk'+i, name: 'GK'+i, nationality: 'Morocco', position: 'GK', ovr: 72 + i });
for (let i = 0; i < 10; i++) players.push({ id: 'df'+i, name: 'DF'+i, nationality: 'Morocco', position: 'CB', ovr: 72 + i });
for (let i = 0; i < 10; i++) players.push({ id: 'mf'+i, name: 'MF'+i, nationality: 'Morocco', position: 'CM', ovr: 72 + i });
for (let i = 0; i < 7; i++) players.push({ id: 'fw'+i, name: 'FW'+i, nationality: 'Morocco', position: 'CF', ovr: 72 + i });
players.push({ id: 'inj', name: 'INJ', nationality: 'Morocco', position: 'CF', ovr: 99, injuryDays: 3 });

const squad = nt.selectNationalSquad('Morocco', [{ id: 'c1', players }]);
const afnDef = cr.getInternationalTournamentsForCalendarYear(2027).find(t => t.code === 'AFN');
const acnDef = cr.getInternationalTournamentsForCalendarYear(2028).find(t => t.code === 'ACN');
const wchDef = cr.getInternationalTournamentsForCalendarYear(2026).find(t => t.code === 'WCH');
const afnParts = nt.getTournamentParticipants(afnDef, strengths);
const acnParts = nt.getTournamentParticipants(acnDef, strengths);
const wchParts = nt.getTournamentParticipants(wchDef, strengths);

const d1 = nt.drawTournamentPodium('WCH', 2026, wchParts, strengths);
const d2 = nt.drawTournamentPodium('WCH', 2026, wchParts, strengths);

let strongWins = 0, weakWins = 0;
for (let i = 0; i < 1000; i++) {
  const r = nt.drawTournamentPodium('WCH', 2026 + i * 4, wchParts, strengths, { salt: i });
  if ((strengths[r.winner] || 0) >= 83) strongWins++;
  if ((strengths[r.winner] || 0) <= 75) weakWins++;
}

console.log(JSON.stringify({
  regionsEqual: JSON.stringify(sKeys) === JSON.stringify(rKeys),
  jaEqual: JSON.stringify(sKeys) === JSON.stringify(jKeys),
  count: sKeys.length,
  squadLen: squad.length,
  squadHasInj: squad.some(s => s.player.id === 'inj'),
  afnCount: afnParts.length,
  acnCount: acnParts.length,
  wchCount: wchParts.length,
  deterministic: JSON.stringify(d1) === JSON.stringify(d2),
  podiumUnique: new Set(d1.podium).size === 4,
  strongWins,
  weakWins
}));
"""
        res = json.loads(self._run_node(script))
        self.assertTrue(res['regionsEqual'])
        self.assertTrue(res['jaEqual'])
        self.assertEqual(res['count'], 52)
        self.assertEqual(res['squadLen'], 23)
        self.assertFalse(res['squadHasInj'])
        self.assertEqual(res['afnCount'], 7)
        self.assertEqual(res['acnCount'], 3)
        self.assertEqual(res['wchCount'], 48)
        self.assertTrue(res['deterministic'])
        self.assertTrue(res['podiumUnique'])
        self.assertGreater(res['strongWins'], res['weakWins'] + 100)


    def test_5_independent_division_progression_and_midseason_restart(self):
        """同国内他ディビジョンが正規 matchdayOffsets で独立同時進行し、シーズン途中D1→D2移籍時に節飛びや6月延びが起きないこと"""
        node_code = r'''
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const baseDir = process.argv[1];
const sandbox = {
  console, Math, Date, JSON, Number, String, Array, Object, Map, Set, Boolean,
  isNaN, parseFloat, parseInt, RegExp, Error,
  clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
  randInt: (lo, hi) => lo,
  document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], body: { classList: { add(){}, remove(){} }, dataset: {} } },
  window: null,
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  setTimeout: () => 0,
  clearTimeout: () => {},
  addDailyLog: () => {},
  markAllViewsDirty: () => {},
  renderAll: () => {},
  scheduleAutoSave: () => {},
  setBodyModalLock: () => {},
  syncPlayerClubStatsToHallOfFame: () => {},
  captureMonthlyPlayerBaseline: () => {}
};
sandbox.globalThis = sandbox;
sandbox.window = sandbox;
const ctx = vm.createContext(sandbox);

for (const fn of ['data.js', 'calendar-rules.js', 'models.js', 'competitions.js']) {
  const c = fs.readFileSync(path.join(baseDir, fn), 'utf8');
  vm.runInContext(c, ctx, { filename: fn });
}

// main.js から generateSeasonCalendar と handleBoardRelegationRestart と generateSeasonSchedule を抽出実行
const mainSrc = fs.readFileSync(path.join(baseDir, 'main.js'), 'utf8');
const extractFn = (name) => {
  const re = new RegExp('function ' + name + '\\([\\s\\S]*?\\n\\}', 'm');
  const m = mainSrc.match(re);
  if (!m) throw new Error('Function not found: ' + name);
  return m[0];
};
vm.runInContext(extractFn('generateSeasonSchedule'), ctx);
vm.runInContext(extractFn('generateSeasonCalendar'), ctx);
vm.runInContext(extractFn('handleBoardRelegationRestart'), ctx);

// 簡易クラブ群を構築（ENG D1: 20, D2: 24）
const mkClubs = (defs, div) => defs.map((d, idx) => ({
  ...d,
  division: div,
  isPlayer: div === 'd1' && idx === 0,
  played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, gd: 0, pts: 0,
  funds: 50000, supporters: 20000, boardConfidence: 75,
  players: []
}));

const d1Clubs = mkClubs(vm.runInContext('CLUB_DEFINITIONS', ctx).slice(0, 20), 'd1');
const d2Clubs = mkClubs(vm.runInContext('CHAMPIONSHIP_CLUBS_DEFINITIONS', ctx).slice(0, 24), 'd2');
const d1Sched = ctx.generateSeasonSchedule(d1Clubs);
const d2Sched = ctx.generateSeasonSchedule(d2Clubs);

sandbox.gameState = {
  season: 1,
  activeCountry: 'ENG',
  playerDivision: 'd1',
  selectedLeagueDivision: 'd1',
  selectedClubId: d1Clubs[0].id,
  currentWeek: 0,
  totalWeeks: 38,
  currentDayIndex: 0,
  isSeasonOver: false,
  isGameOver: false,
  clubs: d1Clubs,
  schedule: d1Sched,
  d1BackgroundSchedule: null,
  competitions: {
    championship: { name: 'ENG-D2', shortName: 'ENG-D2', currentWeek: 0, clubs: d2Clubs, schedule: d2Sched }
  },
  clubHallOfFame: { players: {}, singleSeasonRecords: {}, milestonesIssued: {}, seasonTimeline: [] }
};

sandbox.getActiveCountry = () => 'ENG';
sandbox.getPlayerDivision = () => sandbox.gameState.playerDivision;
sandbox.getAllEnglishLeagueClubs = () => d1Clubs.concat(d2Clubs);
sandbox.getAllManagedLeagueClubs = () => d1Clubs.concat(d2Clubs);
sandbox.getLeagueClubsByDivision = (dk) => dk === 'd1' ? d1Clubs : (dk === 'd2' ? d2Clubs : []);
sandbox.getLeagueCompetitionByDivision = (dk) => dk === 'd2' ? sandbox.gameState.competitions.championship : null;
sandbox.getPlayerClub = () => d1Clubs.concat(d2Clubs).find(c => c.isPlayer);
sandbox.ensurePlayableClubStructure = () => {};
sandbox.ensureClubRealismFields = () => {};
sandbox.getInitialFacilitiesForClub = () => ({ stadium: 1, training: 1, scouting: 1 });
sandbox.simQuickMatch = () => ({ homeScore: 1, awayScore: 0 });
sandbox.simulateAndRecordQuickMatchPlayerStats = () => {};
sandbox.snapshotLeaguePrevRanks = () => {};

sandbox.gameState.calendar = ctx.generateSeasonCalendar(2026, d1Sched, 38);
const offsetsMap = ctx.ensureDivisionMatchdayOffsets(true);
const d1Offsets = offsetsMap.d1;
const d2Offsets = offsetsMap.d2;

// 1部30節終了時点の dayIndex まで日次独立進行を実行
const dayAtD1Week30 = d1Offsets[29];
for (let d = 0; d <= dayAtD1Week30; d++) {
  sandbox.gameState.currentDayIndex = d;
  ctx.advanceIndependentOtherDivisionsForDay(d);
}
// 1部側も30試合消化扱いに更新
d1Clubs.forEach(c => { c.played = 30; });
sandbox.gameState.currentWeek = 30;
for (let i = 0; i <= dayAtD1Week30; i++) {
  if (sandbox.gameState.calendar[i].isMatchDay) sandbox.gameState.calendar[i].played = true;
}

const expectedD2AtDay = d2Offsets.filter(o => o <= dayAtD1Week30).length;
const actualD2Week = sandbox.gameState.competitions.championship.currentWeek;
const actualD2Played = d2Clubs[0].played;

// ここで解雇→2部クラブへ途中移籍
ctx.handleBoardRelegationRestart(d2Clubs[0].id);

const remainingCalDays = sandbox.gameState.calendar
  .filter((d, idx) => idx > dayAtD1Week30 && d.isMatchDay && !d.played);
const remainingWeeks = remainingCalDays.map(d => d.matchWeek);
const expectedRemCount = 46 - actualD2Week;
const d2Bounds = ctx.getLeagueSeasonBounds(2026, 46, 'ENG');
const lastPlacedDayIdx = remainingCalDays.length > 0 ? remainingCalDays[remainingCalDays.length - 1].dayIndex : -1;
const hasIntlCollision = remainingCalDays.some(d => d.isIntlBreak);
const hasEventTypeMismatch = remainingCalDays.some(d => d.eventType !== 'match');
const expectedRemainingOfficial = d2Offsets.filter(o => o > dayAtD1Week30);

console.log(JSON.stringify({
  expectedD2AtDay,
  actualD2Week,
  actualD2Played,
  expectedRemCount,
  placedCount: remainingCalDays.length,
  firstRemWeek: remainingWeeks[0],
  lastRemWeek: remainingWeeks[remainingWeeks.length - 1],
  uniqueWeekCount: new Set(remainingWeeks).size,
  lastPlacedDayIdx,
  d2CloseOffset: d2Bounds.closeOffset,
  hasIntlCollision,
  hasEventTypeMismatch,
  exactMatchOfficialCount: remainingCalDays.filter(d => expectedRemainingOfficial.includes(d.dayIndex)).length,
  d1BgSaved: Array.isArray(sandbox.gameState.d1BackgroundSchedule) && sandbox.gameState.d1BackgroundSchedule.length === 38
}));
'''
        proc = subprocess.run(
            ['node', '-e', node_code, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))],
            capture_output=True,
            text=True,
            encoding='utf-8',
            check=True
        )
        res = json.loads(proc.stdout.strip().splitlines()[-1])

        # 1) 独立進行によりD2の消化節数が正規 matchdayOffsets と完全一致（過剰進行なし）
        self.assertEqual(res['actualD2Week'], res['expectedD2AtDay'])
        self.assertEqual(res['actualD2Played'], res['expectedD2AtDay'])

        # 2) 途中移籍後、残り全節が1節の欠落・重複もなく配置される
        self.assertEqual(res['placedCount'], res['expectedRemCount'])
        self.assertEqual(res['uniqueWeekCount'], res['expectedRemCount'])
        self.assertEqual(res['firstRemWeek'], res['actualD2Week'] + 1)
        self.assertEqual(res['lastRemWeek'], 46)

        # 3) 6月下旬へ延びず、正規D2最終節（5月上旬 closeOffset）以内に収まり、正規日程と一致
        self.assertLessEqual(res['lastPlacedDayIdx'], res['d2CloseOffset'])
        self.assertEqual(res['exactMatchOfficialCount'], res['expectedRemCount'])

        # 4) 代表ウィーク衝突・eventType不整合なし、旧D1スケジュールも保全
        self.assertFalse(res['hasIntlCollision'])
        self.assertFalse(res['hasEventTypeMismatch'])
        self.assertTrue(res['d1BgSaved'])


    def test_6_foreign_leagues_simultaneous_promo_euro_and_midseason_switch(self):
        """他4カ国1部・2部の軽量同時進行、シーズン末昇降格、欧州枠の実順位連動、およびシーズン途中海外移籍＋旧国退避を検証"""
        node_code = r'''
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const baseDir = process.argv[1];
const sandbox = {
  console, Math, Date, JSON, Number, String, Array, Object, Map, Set, Boolean,
  isNaN, parseFloat, parseInt, RegExp, Error,
  clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
  randInt: (lo, hi) => lo,
  document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], body: { classList: { add(){}, remove(){} }, dataset: {} } },
  window: null,
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  setTimeout: () => 0,
  clearTimeout: () => {},
  addDailyLog: () => {},
  markAllViewsDirty: () => {},
  renderAll: () => {},
  scheduleAutoSave: () => {},
  setBodyModalLock: () => {},
  syncPlayerClubStatsToHallOfFame: () => {},
  captureMonthlyPlayerBaseline: () => {},
  syncCountrySelectOptions: () => {},
  createSquad: () => [],
  createYouthSquad: () => [],
  createManager: () => null,
  createInitialCoaches: () => null,
  ensureValidSquadAndStarters: () => {},
  autoSelectStarters: () => {},
  ensureClubRealismFields: () => {},
  ensurePlayableClubStructure: () => {},
  getInitialFacilitiesForClub: () => ({ stadium: 1, training: 1, scouting: 1 }),
  simQuickMatch: () => ({ homeScore: 1, awayScore: 0 }),
  simulateAndRecordQuickMatchPlayerStats: () => {},
  snapshotLeaguePrevRanks: () => {},
  MANAGERS_DATABASE: [{ name: 'M1', preferredFormation: '4-3-3', preferredTactic: 'possession' }]
};
sandbox.globalThis = sandbox;
sandbox.window = sandbox;
const ctx = vm.createContext(sandbox);

for (const fn of ['data.js', 'calendar-rules.js', 'models.js', 'competitions.js']) {
  const c = fs.readFileSync(path.join(baseDir, fn), 'utf8');
  vm.runInContext(c, ctx, { filename: fn });
}

const mainSrc = fs.readFileSync(path.join(baseDir, 'main.js'), 'utf8');
const extractFn = (name) => {
  const re = new RegExp('function ' + name + '\\([\\s\\S]*?\\n\\}', 'm');
  const m = mainSrc.match(re);
  if (!m) throw new Error('Function not found: ' + name);
  return m[0];
};
for (const fnName of ['generateSeasonSchedule', 'generateSeasonCalendar', 'buildCountryD1ClubsForTransfer', 'handleBoardRelegationRestart']) {
  vm.runInContext(extractFn(fnName), ctx);
}

const mkClubs = (defs, div) => defs.map((d, idx) => ({
  ...d,
  division: div,
  isPlayer: div === 'd1' && idx === 0,
  played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, gd: 0, pts: 0,
  funds: 50000, supporters: 20000, boardConfidence: 75,
  players: []
}));

const engD1 = mkClubs(vm.runInContext('CLUB_DEFINITIONS', ctx).slice(0, 20), 'd1');
const engD2 = mkClubs(vm.runInContext('CHAMPIONSHIP_CLUBS_DEFINITIONS', ctx).slice(0, 24), 'd2');
const engD1Sched = ctx.generateSeasonSchedule(engD1);
const engD2Sched = ctx.generateSeasonSchedule(engD2);

sandbox.gameState = {
  season: 1,
  activeCountry: 'ENG',
  playerDivision: 'd1',
  selectedLeagueDivision: 'd1',
  selectedClubId: engD1[0].id,
  currentWeek: 0,
  totalWeeks: 38,
  currentDayIndex: 0,
  isSeasonOver: false,
  isGameOver: false,
  clubs: engD1,
  schedule: engD1Sched,
  d1BackgroundSchedule: null,
  competitions: {
    championship: { name: 'ENG-D2', shortName: 'ENG-D2', currentWeek: 0, clubs: engD2, schedule: engD2Sched }
  },
  clubHallOfFame: { players: {}, singleSeasonRecords: {}, milestonesIssued: {}, seasonTimeline: [] }
};

sandbox.getActiveCountry = () => sandbox.gameState.activeCountry || 'ENG';
sandbox.getPlayerDivision = () => sandbox.gameState.playerDivision || 'd1';
sandbox.getAllEnglishLeagueClubs = () => sandbox.gameState.clubs.concat((sandbox.gameState.competitions.championship && sandbox.gameState.competitions.championship.clubs) || []);
sandbox.getAllManagedLeagueClubs = () => sandbox.getAllEnglishLeagueClubs();
sandbox.getLeagueClubsByDivision = (dk) => dk === 'd1' ? sandbox.gameState.clubs : (dk === 'd2' ? ((sandbox.gameState.competitions.championship && sandbox.gameState.competitions.championship.clubs) || []) : []);
sandbox.getLeagueCompetitionByDivision = (dk) => dk === 'd2' ? sandbox.gameState.competitions.championship : null;
sandbox.getPlayerClub = () => sandbox.getAllManagedLeagueClubs().find(c => c && c.isPlayer);

sandbox.gameState.calendar = ctx.generateSeasonCalendar(2026, engD1Sched, 38);
const flMap = ctx.ensureForeignLeaguesInitialized(true);
const flKeys = Object.keys(flMap).sort();

// 1) 中盤（dayIndex = 210: 1月末頃）まで他国リーグを独立同時進行
for (let d = 0; d <= 210; d++) {
  sandbox.gameState.currentDayIndex = d;
  ctx.advanceIndependentOtherDivisionsForDay(d);
}
const espD1MidWeek = flMap.ESP.d1.currentWeek;
const espD2MidWeek = flMap.ESP.d2.currentWeek;
const gerD1MidWeek = flMap.GER.d1.currentWeek;
const espD2SamplePtsBefore = flMap.ESP.d2.clubs[0].pts;
const espD2TargetId = flMap.ESP.d2.clubs[0].id;

// 2) 欧州枠の実順位連動テスト（仮にESPの順位を下位クラブ4チームを1〜4位にした lastSeasonD1Order を設定して確認）
const espD1Ids = flMap.ESP.d1.clubs.map(c => c.id);
const customTop4 = espD1Ids.slice(-4);
flMap.ESP.lastSeasonD1Order = [...customTop4, ...espD1Ids.slice(0, -4)];
const euroEntries = ctx.selectEuropeanCompetitionEntries();
const clIds = new Set(euroEntries.clEntries.map(c => c.id));
const customTop4AllInCl = customTop4.every(id => clIds.has(id));

// 3) シーズン途中の海外移籍（ENG-D1 -> ESP-D2）を検証
engD1.forEach(c => { c.played = 20; c.pts = 30; });
sandbox.gameState.currentWeek = 20;
ctx.handleBoardRelegationRestart(espD2TargetId, { country: 'ESP', division: 'd2' });

const switchedCountry = sandbox.gameState.activeCountry;
const switchedDiv = sandbox.gameState.playerDivision;
const engSavedInForeign = Boolean(sandbox.gameState.foreignLeagues && sandbox.gameState.foreignLeagues.ENG);
const engSavedD1Played = engSavedInForeign ? sandbox.gameState.foreignLeagues.ENG.d1.clubs[0].played : -1;
const espRemovedFromForeign = !(sandbox.gameState.foreignLeagues && sandbox.gameState.foreignLeagues.ESP);
const newEspD2Club = sandbox.gameState.competitions.championship.clubs.find(c => c.id === espD2TargetId);
const espD2PreservedPts = newEspD2Club ? newEspD2Club.pts : -1;
const espD2PreservedPlayed = newEspD2Club ? newEspD2Club.played : -1;
const remCalDays = sandbox.gameState.calendar.filter((d, idx) => idx > 210 && d.isMatchDay && !d.played);
const remExpected = 42 - espD2MidWeek;
const remHasIntlCollision = remCalDays.some(d => d.isIntlBreak);

// 4) シーズン末昇降格の検証（残りの他国4カ国: ENG/ITA/GER/FRA）
sandbox.gameState.season = 2;
const itaD1BeforeIds = new Set(sandbox.gameState.foreignLeagues.ITA.d1.clubs.map(c => c.id));
ctx.processForeignLeaguesPromotionAndRelegation();
const itaD1After = sandbox.gameState.foreignLeagues.ITA.d1;
const itaPromotedCount = itaD1After.clubs.filter(c => !itaD1BeforeIds.has(c.id)).length;
const itaResetPlayed = itaD1After.clubs.every(c => c.played === 0 && c.pts === 0);
const itaHasLastOrder = Array.isArray(sandbox.gameState.foreignLeagues.ITA.lastSeasonD1Order) && sandbox.gameState.foreignLeagues.ITA.lastSeasonD1Order.length === 20;

console.log(JSON.stringify({
  flKeys,
  espD1MidWeek,
  espD2MidWeek,
  gerD1MidWeek,
  customTop4AllInCl,
  switchedCountry,
  switchedDiv,
  engSavedInForeign,
  engSavedD1Played,
  espRemovedFromForeign,
  espD2SamplePtsBefore,
  espD2PreservedPts,
  espD2PreservedPlayed,
  remCalCount: remCalDays.length,
  remExpected,
  remHasIntlCollision,
  itaPromotedCount,
  itaResetPlayed,
  itaHasLastOrder
}));
'''
        proc = subprocess.run(
            ['node', '-e', node_code, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))],
            capture_output=True,
            text=True,
            encoding='utf-8',
            check=True
        )
        res = json.loads(proc.stdout.strip().splitlines()[-1])

        # 1) 自国(ENG)以外の4カ国が初期化され、日次独立進行していること
        self.assertEqual(res['flKeys'], ['ESP', 'FRA', 'GER', 'ITA'])
        self.assertGreater(res['espD1MidWeek'], 15)
        self.assertGreater(res['espD2MidWeek'], 18)
        self.assertGreater(res['gerD1MidWeek'], 12)

        # 2) 欧州大会(ECT)の他国枠が lastSeasonD1Order（実順位）を参照すること
        self.assertTrue(res['customTop4AllInCl'])

        # 3) シーズン途中海外移籍（ENG-D1 -> ESP-D2）で旧国退避・新国進行状態引継ぎ・残り日程整合が保たれること
        self.assertEqual(res['switchedCountry'], 'ESP')
        self.assertEqual(res['switchedDiv'], 'd2')
        self.assertTrue(res['engSavedInForeign'])
        self.assertEqual(res['engSavedD1Played'], 20)
        self.assertTrue(res['espRemovedFromForeign'])
        self.assertEqual(res['espD2PreservedPts'], res['espD2SamplePtsBefore'])
        self.assertEqual(res['espD2PreservedPlayed'], res['espD2MidWeek'])
        self.assertEqual(res['remCalCount'], res['remExpected'])
        self.assertFalse(res['remHasIntlCollision'])

        # 4) シーズン末に他国リーグで昇降格（ITAは3クラブ入れ替え）と次季リセットが機能すること
        self.assertEqual(res['itaPromotedCount'], 3)
        self.assertTrue(res['itaResetPlayed'])
        self.assertTrue(res['itaHasLastOrder'])


    def test_7_foreign_player_stats_sync_method_a(self):
        """方式A: 他国管理クラブの既存選手とリーグ／カップ得失点同期、少人数集中抑制、週次二重加算スキップ、activeCountry対応、クランプ整合を検証"""
        node_code = r"""
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const baseDir = process.argv[1];
const sandbox = {
  console, Math, Date, JSON, Number, String, Array, Object, Map, Set, Boolean,
  isNaN, parseFloat, parseInt, RegExp, Error,
  clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
  randInt: (lo, hi) => lo,
  getPlayerOverallRating: (p) => Math.round(((p.atk || 70) + (p.def || 68)) / 2),
  getInjuryAvailabilityFactor: () => 1.0
};
sandbox.globalThis = sandbox;
sandbox.window = sandbox;
const ctx = vm.createContext(sandbox);

for (const fn of ['data.js', 'calendar-rules.js', 'models.js', 'competitions.js']) {
  vm.runInContext(fs.readFileSync(path.join(baseDir, fn), 'utf8'), ctx, { filename: fn });
}

sandbox.gameState = {
  season: 1,
  activeCountry: 'ENG',
  playerDivision: 'd1',
  currentWeek: 10,
  calendar: [{ year: 2026 }],
  clubs: [],
  competitions: {},
  euroTransferList: []
};
sandbox.getActiveCountry = () => sandbox.gameState.activeCountry || 'ENG';

const flMap = ctx.ensureForeignLeaguesInitialized(true);
const managedIds = ctx.getForeignManagedClubIdSet();

// 1) フルスカッド（健全15名）のチームスコア同期テスト
const makePlayer = (id, clubId, pos, isStarter, atk = 74, def = 70) => ({
  id, name: id, clubId, euroClubId: clubId, pos, primaryPosition: pos, isStarter,
  atk, def, sta: 76, injuryDays: 0, injuryWeeks: 0, isRetired: false,
  appearances: 0, ratedAppearances: 0, goals: 0, assists: 0, cleanSheets: 0,
  totalRating: 0, lastMatchRating: null, careerStats: { appearances: 0, goals: 0, assists: 0, cleanSheets: 0 }
});

const es01Full = [
  makePlayer('es01_gk1', 'es01', 'GK', true, 50, 82),
  makePlayer('es01_gk2', 'es01', 'GK', false, 48, 72),
  makePlayer('es01_cb1', 'es01', 'CB', true, 55, 80),
  makePlayer('es01_cb2', 'es01', 'CB', true, 54, 79),
  makePlayer('es01_lb1', 'es01', 'LB', true, 66, 76),
  makePlayer('es01_rb1', 'es01', 'RB', true, 66, 76),
  makePlayer('es01_dm1', 'es01', 'DM', true, 68, 78),
  makePlayer('es01_cm1', 'es01', 'CM', true, 76, 74),
  makePlayer('es01_am1', 'es01', 'AM', true, 82, 62),
  makePlayer('es01_lw1', 'es01', 'LW', true, 84, 55),
  makePlayer('es01_cf1', 'es01', 'CF', true, 86, 52),
  makePlayer('es01_rw1', 'es01', 'RW', true, 83, 55),
  makePlayer('es01_cm2', 'es01', 'CM', false, 72, 70),
  makePlayer('es01_cf2', 'es01', 'CF', false, 78, 48),
  makePlayer('es01_cb3', 'es01', 'CB', false, 50, 72)
];
const es02Small = [
  makePlayer('es02_cf1', 'es02', 'CF', true, 82, 50),
  makePlayer('es02_lw1', 'es02', 'LW', false, 78, 52)
];
const por01Player = makePlayer('por01_cf1', 'por01', 'CF', true, 84, 52);

sandbox.gameState.euroTransferList = [...es01Full, ...es02Small, por01Player];

const idx = ctx._buildForeignClubPlayersIndex();
ctx._syncForeignClubMatchPlayerStats({ id: 'es01' }, 3, 0, true, false, idx);

const es01Played = es01Full.filter(p => p.appearances === 1);
const es01GoalSum = es01Full.reduce((s, p) => s + p.goals, 0);
const es01AssistSum = es01Full.reduce((s, p) => s + p.assists, 0);
const es01CsTotal = es01Full.reduce((s, p) => s + p.cleanSheets, 0);
const es01GkPlayed = es01Full.filter(p => p.pos === 'GK' && p.appearances === 1).length;
const es01AllRatingValid = es01Played.every(p =>
  p.ratedAppearances === 1 &&
  p.totalRating === p.lastMatchRating &&
  p.lastMatchRating >= 5.2 && p.lastMatchRating <= 9.6 &&
  p.careerStats.appearances === 1
);

// 2) 少人数クラブ（2名のみ）の得点集中抑制テスト
for (let i = 0; i < 40; i++) {
  ctx._syncForeignClubMatchPlayerStats({ id: 'es02' }, 2, 1, true, false, idx);
}
const es02GoalSum = es02Small.reduce((s, p) => s + p.goals, 0);

// 3) advanceEuropeanTransferListMatchweek が foreignLeagues 管理クラブをスキップし、その他欧州クラブを更新すること
const es01Before = es01Full.map(p => ({ apps: p.appearances, goals: p.goals, tot: p.totalRating }));
const porBeforeApps = por01Player.appearances;
for (let w = 0; w < 20; w++) {
  ctx.advanceEuropeanTransferListMatchweek();
}
const es01Unchanged = es01Full.every((p, i) =>
  p.appearances === es01Before[i].apps &&
  p.goals === es01Before[i].goals &&
  p.totalRating === es01Before[i].tot
);
const porAppsDelta = por01Player.appearances - porBeforeApps;

// 4) リーグ節（_advanceForeignDivOneWeek）とカップ戦（_advanceForeignCupRound）の同期テスト
const resetSquad = (arr) => arr.forEach(p => {
  p.appearances = 0; p.ratedAppearances = 0; p.goals = 0; p.assists = 0;
  p.cleanSheets = 0; p.totalRating = 0; p.lastMatchRating = null;
  p.careerStats = { appearances: 0, goals: 0, assists: 0, cleanSheets: 0 };
});
resetSquad(es01Full);

const week0 = flMap.ESP.d1.schedule[0];
ctx._advanceForeignDivOneWeek(flMap.ESP.d1, idx);
const es01LeagueMatch = week0.find(m => m && (m.homeId === 'es01' || m.awayId === 'es01'));
const es01LeagueScored = es01LeagueMatch ? (es01LeagueMatch.homeId === 'es01' ? es01LeagueMatch.homeScore : es01LeagueMatch.awayScore) : -1;
const es01LeagueGoalSum = es01Full.reduce((s, p) => s + p.goals, 0);
const es01LeagueAppsSum = es01Full.reduce((s, p) => s + p.appearances, 0);

const preCupGoalSum = es01LeagueGoalSum;
const preCupAppsSum = es01LeagueAppsSum;
ctx._advanceForeignCupRound(flMap.ESP.cup, 'R32', idx);
const es01CupMatch = flMap.ESP.cup.rounds.R32.find(m => m && (m.homeId === 'es01' || m.awayId === 'es01'));
const es01CupScored = es01CupMatch ? (es01CupMatch.homeId === 'es01' ? es01CupMatch.homeScore : es01CupMatch.awayScore) : -1;
const es01CupGoalDelta = es01Full.reduce((s, p) => s + p.goals, 0) - preCupGoalSum;
const es01CupAppsDelta = es01Full.reduce((s, p) => s + p.appearances, 0) - preCupAppsSum;

// 5) getEuropeanCompetitionClubsWithPlayers が activeCountry を尊重すること
sandbox.gameState.activeCountry = 'ESP';
sandbox.gameState.competitions = {
  championsCup: {
    participants: [
      { id: 'eng_test', country: 'ENG', isPlayer: false, players: [{ id: 'ep1' }] },
      { id: 'esp_test', country: 'ESP', isPlayer: false, players: [{ id: 'sp1' }] }
    ]
  }
};
const euroClubsForEsp = ctx.getEuropeanCompetitionClubsWithPlayers().map(c => c.id);

// 6) storage.js clampEuroPlayerSeasonApps の比率クランプ整合性
const storageSrc = fs.readFileSync(path.join(baseDir, 'storage.js'), 'utf8');
const clampMatch = storageSrc.match(/const clampEuroPlayerSeasonApps = \([\s\S]*?\};/);
if (!clampMatch) throw new Error('clampEuroPlayerSeasonApps not found in storage.js');
const clampSandbox = { maxAllowedEuroApps: 14, Math, Number };
const clampCtx = vm.createContext(clampSandbox);
vm.runInContext(clampMatch[0] + '; this.fn = clampEuroPlayerSeasonApps;', clampCtx);
const sampleEp = { appearances: 28, ratedAppearances: 20, goals: 10, assists: 6, cleanSheets: 8, totalRating: 140.0 };
clampSandbox.fn(sampleEp);

console.log(JSON.stringify({
  hasEs01Managed: managedIds.has('es01'),
  hasPor01Managed: managedIds.has('por01'),
  es01PlayedCount: es01Played.length,
  es01GoalSum,
  es01AssistSum,
  es01CsTotal,
  es01GkPlayed,
  es01AllRatingValid,
  es02GoalSum,
  es01Unchanged,
  porAppsDelta,
  es01LeagueScored,
  es01LeagueGoalSum,
  es01LeagueAppsSum,
  es01CupMatchFound: Boolean(es01CupMatch && es01CupMatch.played),
  es01CupScored,
  es01CupGoalDelta,
  es01CupAppsDelta,
  euroClubsForEsp,
  sampleEp
}));
"""
        proc = subprocess.run(
            ['node', '-e', node_code, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))],
            capture_output=True,
            text=True,
            encoding='utf-8',
            check=True
        )
        res = json.loads(proc.stdout.strip().splitlines()[-1])

        # 管理対象クラブIDセット
        self.assertTrue(res['hasEs01Managed'])
        self.assertFalse(res['hasPor01Managed'])

        # 1) フルスカッド: チーム得点3・無失点と完全同期
        self.assertGreaterEqual(res['es01PlayedCount'], 14)
        self.assertLessEqual(res['es01PlayedCount'], 15)
        self.assertEqual(res['es01GoalSum'], 3)
        self.assertLessEqual(res['es01AssistSum'], 3)
        self.assertEqual(res['es01GkPlayed'], 1)
        self.assertGreaterEqual(res['es01CsTotal'], 4)
        self.assertTrue(res['es01AllRatingValid'])

        # 2) 少人数クラブ: 40試合×2得点=80点が2名に全量集中しないこと
        self.assertLess(res['es02GoalSum'], 80)

        # 3) 週次更新: 管理下クラブはスキップ、その他欧州クラブは継続更新
        self.assertTrue(res['es01Unchanged'])
        self.assertGreater(res['porAppsDelta'], 0)

        # 4) リーグ節・カップ戦ラウンド同期
        self.assertGreater(res['es01LeagueAppsSum'], 0)
        self.assertEqual(res['es01LeagueGoalSum'], res['es01LeagueScored'])
        self.assertTrue(res['es01CupMatchFound'])
        self.assertGreater(res['es01CupAppsDelta'], 0)
        self.assertEqual(res['es01CupGoalDelta'], res['es01CupScored'])

        # 5) activeCountry=ESP 時はイングランド勢を含みスペイン勢を除外
        self.assertEqual(res['euroClubsForEsp'], ['eng_test'])

        # 6) storage.js クランプ整合
        ep = res['sampleEp']
        self.assertEqual(ep['appearances'], 14)
        self.assertEqual(ep['ratedAppearances'], 10)
        self.assertEqual(ep['goals'], 5)
        self.assertEqual(ep['assists'], 3)
        self.assertEqual(ep['cleanSheets'], 4)
        self.assertEqual(ep['totalRating'], 70)


    def test_8_foreign_england_d3_d4_pyramid_and_ui(self):
        """他国プレイ時(ESP)に ENG-D1〜D4 が初期化・補完・独立進行・4部制昇降格・退避復元・プルダウン＆順位表表示されること"""
        node_code = r"""
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const baseDir = process.argv[1];
const sandbox = {
  console, Math, Date, JSON, Number, String, Array, Object, Map, Set, Boolean,
  isNaN, parseFloat, parseInt, RegExp, Error,
  clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
  randInt: (lo, hi) => lo,
  getPlayerOverallRating: (p) => Math.round(((p.atk || 70) + (p.def || 68)) / 2),
  getInjuryAvailabilityFactor: () => 1.0,
  getClubEmblemSvg: () => '<svg></svg>',
  buildRankDeltaHtml: () => '',
  buildFormDotsHtml: () => '',
  document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], body: { classList: { add(){}, remove(){} }, dataset: {} } },
  setTimeout: () => 0,
  clearTimeout: () => {},
  addDailyLog: () => {},
  markAllViewsDirty: () => {},
  renderAll: () => {},
  scheduleAutoSave: () => {},
  setBodyModalLock: () => {},
  syncPlayerClubStatsToHallOfFame: () => {},
  captureMonthlyPlayerBaseline: () => {},
  syncCountrySelectOptions: () => {},
  createSquad: () => [],
  createYouthSquad: () => [],
  createManager: () => null,
  createInitialCoaches: () => null,
  ensureValidSquadAndStarters: () => {},
  autoSelectStarters: () => {},
  ensureClubRealismFields: () => {},
  ensurePlayableClubStructure: () => {},
  getInitialFacilitiesForClub: () => ({ stadium: 1, training: 1, scouting: 1 }),
  simQuickMatch: () => ({ homeScore: 1, awayScore: 0 }),
  simulateAndRecordQuickMatchPlayerStats: () => {},
  snapshotLeaguePrevRanks: () => {},
  MANAGERS_DATABASE: [{ name: 'M1', preferredFormation: '4-3-3', preferredTactic: 'possession' }]
};
sandbox.globalThis = sandbox;
sandbox.window = sandbox;
const ctx = vm.createContext(sandbox);

for (const fn of ['data.js', 'calendar-rules.js', 'models.js', 'competitions.js']) {
  vm.runInContext(fs.readFileSync(path.join(baseDir, fn), 'utf8'), ctx, { filename: fn });
}

const mainSrc = fs.readFileSync(path.join(baseDir, 'main.js'), 'utf8');
const extractFn = (name) => {
  const re = new RegExp('function ' + name + '\\([\\s\\S]*?\\n\\}', 'm');
  const m = mainSrc.match(re);
  if (!m) throw new Error('Function not found: ' + name);
  return m[0];
};
for (const fnName of ['generateSeasonSchedule', 'generateSeasonCalendar', '_canonicalizeClubLookupId', '_resolveClubNameForHistory', 'getClubRecentOfficialMatches', 'getClubRecentFormSummary', 'buildCountryD1ClubsForTransfer', 'handleBoardRelegationRestart']) {
  vm.runInContext(extractFn(fnName), ctx);
}

const mkClubs = (defs, div) => defs.map((d, idx) => ({
  ...d,
  division: div,
  isPlayer: div === 'd1' && idx === 0,
  played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, gd: 0, pts: 0,
  funds: 50000, supporters: 20000, boardConfidence: 75,
  players: []
}));

const espD1 = mkClubs(vm.runInContext('SPAIN_CLUBS_DEFINITIONS', ctx).slice(0, 20), 'd1');
const espD2 = mkClubs(vm.runInContext('SPAIN_D2_CLUBS_DEFINITIONS', ctx).slice(0, 22), 'd2');
const espD1Sched = ctx.generateSeasonSchedule(espD1);
const espD2Sched = ctx.generateSeasonSchedule(espD2);

sandbox.gameState = {
  season: 1,
  activeCountry: 'ESP',
  playerDivision: 'd1',
  selectedLeagueDivision: 'd1',
  selectedClubId: espD1[0].id,
  currentWeek: 0,
  totalWeeks: 38,
  currentDayIndex: 0,
  isSeasonOver: false,
  isGameOver: false,
  clubs: espD1,
  schedule: espD1Sched,
  d1BackgroundSchedule: null,
  competitions: {
    championship: { name: 'ESP-D2', shortName: 'ESP-D2', currentWeek: 0, clubs: espD2, schedule: espD2Sched }
  },
  euroTransferList: [],
  clubHallOfFame: { players: {}, singleSeasonRecords: {}, milestonesIssued: {}, seasonTimeline: [] }
};
sandbox.getActiveCountry = () => sandbox.gameState.activeCountry || 'ESP';
sandbox.getPlayerDivision = () => sandbox.gameState.playerDivision || 'd1';
sandbox.getAllEnglishLeagueClubs = () => {
  const c = sandbox.gameState.competitions || {};
  return sandbox.gameState.clubs
    .concat((c.championship && c.championship.clubs) || [])
    .concat((c.leagueOne && c.leagueOne.clubs) || [])
    .concat((c.leagueTwo && c.leagueTwo.clubs) || []);
};
sandbox.getAllManagedLeagueClubs = () => sandbox.getAllEnglishLeagueClubs();
sandbox.getLeagueClubsByDivision = (dk) => {
  const c = sandbox.gameState.competitions || {};
  if (dk === 'd1') return sandbox.gameState.clubs;
  if (dk === 'd2') return (c.championship && c.championship.clubs) || [];
  if (dk === 'd3') return (c.leagueOne && c.leagueOne.clubs) || [];
  if (dk === 'd4') return (c.leagueTwo && c.leagueTwo.clubs) || [];
  return [];
};
sandbox.getLeagueCompetitionByDivision = (dk) => {
  const c = sandbox.gameState.competitions || {};
  if (dk === 'd2') return c.championship || null;
  if (dk === 'd3') return c.leagueOne || null;
  if (dk === 'd4') return c.leagueTwo || null;
  return null;
};
sandbox.getPlayerClub = () => sandbox.getAllManagedLeagueClubs().find(c => c && c.isPlayer);

sandbox.gameState.calendar = ctx.generateSeasonCalendar(2026, espD1Sched, 38);

// 1) 新規初期化で ENG の d1/d2/d3/d4 がすべて生成されること
const flMap = ctx.ensureForeignLeaguesInitialized(true);
const eng = flMap.ENG;
const initCounts = {
  d1: eng.d1.clubs.length,
  d2: eng.d2.clubs.length,
  d3: eng.d3.clubs.length,
  d4: eng.d4.clubs.length
};
const managedIds = ctx.getForeignManagedClubIdSet();
const d3SampleId = eng.d3.clubs[0].id;
const d4SampleId = eng.d4.clubs[0].id;

// 2) dayIndex = 180 まで進行 -> ENG-D3 / D4 も独立進行し getClubRecentFormSummary でも取得可能
for (let d = 0; d <= 180; d++) {
  sandbox.gameState.currentDayIndex = d;
  ctx.advanceForeignLeaguesForDay(d);
}
const midD3Week = eng.d3.currentWeek;
const midD4Week = eng.d4.currentWeek;
const d3Form = ctx.getClubRecentFormSummary({ id: d3SampleId }, 5);
const d4Form = ctx.getClubRecentFormSummary({ id: d4SampleId }, 5);

// 3) 既存セーブ互換: d3/d4 を欠落させて ensureForeignLeaguesInitialized を呼ぶと自動補完＆追いつきされること
delete eng.d3;
delete eng.d4;
ctx.ensureForeignLeaguesInitialized(false);
const backfilledD3Week = eng.d3 ? eng.d3.currentWeek : -1;
const backfilledD4Week = eng.d4 ? eng.d4.currentWeek : -1;

// 4) シーズン末4部制昇降格で全92クラブが重複・欠落せず入れ替わること
const engBeforeAllIds = [...eng.d1.clubs, ...eng.d2.clubs, ...eng.d3.clubs, ...eng.d4.clubs].map(c => c.id);
const engBeforeD3Set = new Set(eng.d3.clubs.map(c => c.id));
const engBeforeD4Set = new Set(eng.d4.clubs.map(c => c.id));
sandbox.gameState.season = 2;
ctx.processForeignLeaguesPromotionAndRelegation();
const engAfterAllIds = [...eng.d1.clubs, ...eng.d2.clubs, ...eng.d3.clubs, ...eng.d4.clubs].map(c => c.id);
const d3RelInfo = eng.lastPromotionRelegation && eng.lastPromotionRelegation.d3_d4;
const d2RelInfo = eng.lastPromotionRelegation && eng.lastPromotionRelegation.d2_d3;
const engD3NewCount = eng.d3.clubs.filter(c => !engBeforeD3Set.has(c.id)).length;
const engD4NewCount = eng.d4.clubs.filter(c => !engBeforeD4Set.has(c.id)).length;

// 5) シーズン途中 ESP-D1 -> ENG-D3 移籍で d3/d4 スナップショットが引き継がれ、再退避時にも d3/d4 が保持されること
sandbox.gameState.season = 2;
sandbox.gameState.calendar = ctx.generateSeasonCalendar(2027, espD1Sched, 38);
for (let d = 0; d <= 150; d++) {
  sandbox.gameState.currentDayIndex = d;
  ctx.advanceForeignLeaguesForDay(d);
}
const targetD3Club = sandbox.gameState.foreignLeagues.ENG.d3.clubs[0];
const savedD3Pts = targetD3Club.pts;
const savedD3Week = sandbox.gameState.foreignLeagues.ENG.d3.currentWeek;
const savedD4Week = sandbox.gameState.foreignLeagues.ENG.d4.currentWeek;
ctx.handleBoardRelegationRestart(targetD3Club.id, { country: 'ENG', division: 'd3' });
const afterSwitchCountry = sandbox.gameState.activeCountry;
const afterSwitchDiv = sandbox.gameState.playerDivision;
const restoredD3Club = sandbox.gameState.competitions.leagueOne.clubs.find(c => c.id === targetD3Club.id);
const restoredD3Pts = restoredD3Club ? restoredD3Club.pts : -1;
const restoredD3Week = sandbox.gameState.competitions.leagueOne.currentWeek;
const restoredD4Week = sandbox.gameState.competitions.leagueTwo.currentWeek;
ctx.snapshotActiveCountryToForeignLeague('ENG');
const resnapEngHasD3D4 = Boolean(
  sandbox.gameState.foreignLeagues.ENG &&
  sandbox.gameState.foreignLeagues.ENG.d3 &&
  sandbox.gameState.foreignLeagues.ENG.d3.clubs.length === 24 &&
  sandbox.gameState.foreignLeagues.ENG.d4 &&
  sandbox.gameState.foreignLeagues.ENG.d4.clubs.length === 24
);

// 6) UI定義の静的チェック（cCfg.divisions で選択肢生成、d3/d4 を許可）
const hasDynamicDivSelect = mainSrc.includes("const fDivs = (cCfg && Array.isArray(cCfg.divisions) && cCfg.divisions.length > 0)");
const hasForeignD3D4Guard = mainSrc.includes("['d1', 'd2', 'd3', 'd4', 'cup'].includes(gameState.selectedForeignDivision)");

console.log(JSON.stringify({
  initCounts,
  d3InManaged: managedIds.has(d3SampleId),
  d4InManaged: managedIds.has(d4SampleId),
  midD3Week,
  midD4Week,
  d3FormCount: d3Form.count,
  d4FormCount: d4Form.count,
  backfilledD3Week,
  backfilledD4Week,
  beforeUniqueCount: new Set(engBeforeAllIds).size,
  afterUniqueCount: new Set(engAfterAllIds).size,
  afterTotalCount: engAfterAllIds.length,
  d2RelCount: d2RelInfo ? d2RelInfo.relegatedIds.length : -1,
  d2ProCount: d2RelInfo ? d2RelInfo.promotedIds.length : -1,
  d3RelCount: d3RelInfo ? d3RelInfo.relegatedIds.length : -1,
  d3ProCount: d3RelInfo ? d3RelInfo.promotedIds.length : -1,
  engD3NewCount,
  engD4NewCount,
  afterSwitchCountry,
  afterSwitchDiv,
  savedD3Pts,
  restoredD3Pts,
  savedD3Week,
  restoredD3Week,
  savedD4Week,
  restoredD4Week,
  resnapEngHasD3D4,
  hasDynamicDivSelect,
  hasForeignD3D4Guard
}));
"""
        proc = subprocess.run(
            ['node', '-e', node_code, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))],
            capture_output=True,
            text=True,
            encoding='utf-8',
            check=True
        )
        res = json.loads(proc.stdout.strip().splitlines()[-1])

        self.assertEqual(res['initCounts'], {'d1': 20, 'd2': 24, 'd3': 24, 'd4': 24})
        self.assertTrue(res['d3InManaged'])
        self.assertTrue(res['d4InManaged'])
        self.assertGreater(res['midD3Week'], 10)
        self.assertGreater(res['midD4Week'], 10)
        self.assertEqual(res['d3FormCount'], 5)
        self.assertEqual(res['d4FormCount'], 5)
        self.assertEqual(res['backfilledD3Week'], res['midD3Week'])
        self.assertEqual(res['backfilledD4Week'], res['midD4Week'])
        self.assertEqual(res['beforeUniqueCount'], 92)
        self.assertEqual(res['afterUniqueCount'], 92)
        self.assertEqual(res['afterTotalCount'], 92)
        self.assertEqual(res['d2RelCount'], 3)
        self.assertEqual(res['d2ProCount'], 3)
        self.assertEqual(res['d3RelCount'], 4)
        self.assertEqual(res['d3ProCount'], 4)
        self.assertEqual(res['engD3NewCount'], 7)
        self.assertEqual(res['engD4NewCount'], 4)
        self.assertEqual(res['afterSwitchCountry'], 'ENG')
        self.assertEqual(res['afterSwitchDiv'], 'd3')
        self.assertEqual(res['restoredD3Pts'], res['savedD3Pts'])
        self.assertEqual(res['restoredD3Week'], res['savedD3Week'])
        self.assertEqual(res['restoredD4Week'], res['savedD4Week'])
        self.assertTrue(res['resnapEngHasD3D4'])
        self.assertTrue(res['hasDynamicDivSelect'])
        self.assertTrue(res['hasForeignD3D4Guard'])


    def test_9_all_official_recent_matches_and_cup_scouting_report(self):
        """他国・国内チームの戦績直近試合が全公式戦(リーグ/国内カップ/他国カップ/欧州戦)を参照し、リーグ外スカウトで直近5戦とスタメン11名が出ること"""
        node_code = r"""
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const baseDir = process.argv[1];
const elements = {};
const makeEl = (id) => ({
  id,
  innerHTML: '',
  textContent: '',
  classList: { add(){}, remove(){}, contains: () => false },
  querySelector: () => null,
  querySelectorAll: () => []
});
['fixture-preview-modal', 'fixture-preview-modal-body', 'fixture-preview-title'].forEach(id => {
  elements[id] = makeEl(id);
});

const sandbox = {
  console, Math, Date, JSON, Number, String, Array, Object, Map, Set, Boolean,
  isNaN, parseFloat, parseInt, RegExp, Error,
  clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
  randInt: (lo, hi) => lo,
  getPlayerOverallRating: (p) => Math.round(((p.atk || 72) + (p.def || 68)) / 2),
  getClubEmblemSvg: () => '<svg></svg>',
  getClubShortCode: (c) => (c && c.shortName) || 'CLB',
  getManagerTacticLabel: (k) => k || 'ポゼッション',
  normalizeTacticKey: (k) => k || 'possession',
  getOvrTextClass: () => '',
  getOvrTierClass: () => '',
  escapeCommHtml: (s) => String(s || ''),
  getPlayerScoutedView: (p) => ({ isScouted: true, ovrMin: p.calculatedOvr || 75, ovrMax: p.calculatedOvr || 75 }),
  buildOvrRangeHtml: (lo, hi) => `${lo}-${hi}`,
  resolveSummaryKitThemes: () => ({ homeTheme: { inlineVars: '' }, awayTheme: { inlineVars: '' } }),
  setBodyModalLock: () => {},
  document: {
    getElementById: (id) => elements[id] || null,
    querySelector: () => null,
    querySelectorAll: () => [],
    body: { classList: { add(){}, remove(){} }, dataset: {} }
  }
};
sandbox.globalThis = sandbox;
sandbox.window = sandbox;
const ctx = vm.createContext(sandbox);

for (const fn of ['data.js', 'calendar-rules.js', 'models.js', 'competitions.js']) {
  vm.runInContext(fs.readFileSync(path.join(baseDir, fn), 'utf8'), ctx, { filename: fn });
}

const mainSrc = fs.readFileSync(path.join(baseDir, 'main.js'), 'utf8');
const extractFn = (name) => {
  const re = new RegExp('function ' + name + '\\([\\s\\S]*?\\n\\}', 'm');
  const m = mainSrc.match(re);
  if (!m) throw new Error('Function not found: ' + name);
  return m[0];
};
for (const fnName of [
  '_canonicalizeClubLookupId',
  '_resolveClubNameForHistory',
  'getClubRecentOfficialMatches',
  'getClubRecentFormSummary',
  'getClubRecentFormResults',
  'renderFixtureScoutingModal'
]) {
  vm.runInContext(extractFn(fnName), ctx);
}

const mkRoster = (clubId, count = 14) => {
  const posList = ['GK', 'LB', 'CB', 'CB', 'RB', 'DM', 'CM', 'AM', 'LW', 'CF', 'RW', 'CM', 'CB', 'CF'];
  return Array.from({ length: count }, (_, i) => ({
    id: `${clubId}_p${i + 1}`,
    name: `${clubId} Player ${i + 1}`,
    clubId,
    euroClubId: clubId,
    pos: posList[i % posList.length],
    primaryPosition: posList[i % posList.length],
    age: 22 + (i % 8),
    atk: 74 + (i % 6),
    def: 70 + (i % 5),
    sta: 75,
    isRetired: false
  }));
};

const playerClub = { id: 'manchester_b', name: 'マンチェスター B', shortName: 'MNB', country: 'ENG', isPlayer: true, pts: 40, gd: 18, gf: 35, players: mkRoster('manchester_b') };
const engOpp = { id: 'london_r', name: 'ロンドン R', shortName: 'LNR', country: 'ENG', pts: 35, gd: 10, gf: 28, players: mkRoster('london_r') };
const d2LightClub = { id: 'c01', name: 'イーストロンドン C', shortName: 'ELC', country: 'ENG', pts: 28, gd: 5, gf: 20, players: [] };
const espClubDef = { id: 'es01', name: 'マドリード W', shortName: 'MDW', country: 'ESP', pts: 45, gd: 22, gf: 40 };
const espOpp = { id: 'es02', name: 'カタルーニャ G', shortName: 'CTG', country: 'ESP', pts: 42, gd: 19, gf: 38 };
const espD2Club = { id: 'es_d2_01', name: 'アルメリア R', shortName: 'ALR', country: 'ESP', pts: 30, gd: 8, gf: 25 };

sandbox.gameState = {
  season: 1,
  activeCountry: 'ENG',
  playerDivision: 'd1',
  clubs: [playerClub, engOpp],
  schedule: [
    [{ homeId: 'manchester_b', awayId: 'london_r', played: true, homeScore: 2, awayScore: 1, week: 1 }]
  ],
  divisionMatchdayOffsets: { d1: [50], d2: [45] },
  calendar: [
    { dayIndex: 50, isMatchDay: true, matchWeek: 1 },
    { dayIndex: 80, isCupMatchDay: true, cupCompType: 'euroLeaguePhase', euroMd: 1 },
    { dayIndex: 190, isCupMatchDay: true, cupCompType: 'nationalCup', cupRoundKey: 'R32' }
  ],
  competitions: {
    championship: {
      clubs: [d2LightClub],
      schedule: [
        [{ homeId: 'c01', awayId: 'c02', played: true, homeScore: 3, awayScore: 1, week: 1 }]
      ]
    },
    nationalCup: {
      shortCode: 'N-CUP',
      rounds: {
        R32: [{ homeId: 'manchester_b', awayId: 'c01', homeClub: playerClub, awayClub: d2LightClub, played: true, homeScore: 2, awayScore: 0, winnerId: 'manchester_b' }]
      }
    },
    championsCup: {
      shortCode: 'ECT',
      leagueSchedule: [
        [{ homeId: 'es01', awayId: 'manchester_b', homeClub: espClubDef, awayClub: playerClub, played: true, homeScore: 1, awayScore: 1 }]
      ],
      playoffs: [],
      rounds: {
        QF: [{
          homeId: 'es01', awayId: 'london_r', homeClub: espClubDef, awayClub: engOpp, isTwoLeg: true, played: true,
          leg1: { homeId: 'es01', awayId: 'london_r', played: true, homeScore: 2, awayScore: 0 },
          leg2: { homeId: 'london_r', awayId: 'es01', played: true, homeScore: 1, awayScore: 1 }
        }]
      }
    }
  },
  foreignLeagues: {
    ESP: {
      d1: {
        clubs: [espClubDef, espOpp],
        matchdayOffsets: [48, 55],
        schedule: [
          [{ homeId: 'es01', awayId: 'es02', played: true, homeScore: 3, awayScore: 0 }],
          [{ homeId: 'es02', awayId: 'es01', played: true, homeScore: 1, awayScore: 2 }]
        ]
      },
      d2: {
        clubs: [espD2Club],
        matchdayOffsets: [46],
        schedule: [
          [{ homeId: 'es_d2_01', awayId: 'es_d2_02', played: true, homeScore: 2, awayScore: 2 }]
        ]
      },
      cup: {
        shortCode: 'S-CUP',
        roundOffsets: { R32: 190 },
        rounds: {
          R32: [{ homeId: 'es01', awayId: 'es_d2_01', homeClub: espClubDef, awayClub: espD2Club, played: true, homeScore: 4, awayScore: 1, winnerId: 'es01' }]
        }
      }
    }
  },
  euroTransferList: mkRoster('es01', 14)
};

sandbox.getActiveCountry = () => 'ENG';
sandbox.getPlayerDivision = () => 'd1';
sandbox.getClubById = (id) => [playerClub, engOpp, d2LightClub].find(c => c.id === id) || null;
sandbox.ensurePlayableClubStructure = (c) => { if (!c.players || c.players.length < 11) c.players = mkRoster(c.id, 14); };
sandbox.getEuropeanCompetitionClubsWithPlayers = () => [];

// 1) 国内クラブの全公式戦（リーグ + ECT MD1 + N-CUP R32）
const domMatches = ctx.getClubRecentOfficialMatches(playerClub, 6);

// 2) 他国クラブ(es01)の全公式戦（ESP-D1 x2 + ECT MD1 + S-CUP R32 + ECT QF 1st/2nd）
const espMatches = ctx.getClubRecentOfficialMatches(espClubDef, 6);
const espD2Matches = ctx.getClubRecentOfficialMatches(espD2Club, 6);

// 3) 欧州戦スカウティングレポート（players 未添付の slim oppClub = es01）
ctx.renderFixtureScoutingModal({
  titleText: 'ECT 対戦スカウティングレポート',
  match: { homeId: 'manchester_b', awayId: 'es01' },
  playerClub,
  oppClub: { id: 'es01', name: 'マドリード W', shortName: 'MDW', country: 'ESP' },
  isHome: true,
  dateStr: '4月10日 (水)'
});
const euroScoutHtml = elements['fixture-preview-modal-body'].innerHTML;

// 4) プレシーズン相手（pre_madrid -> es01 正規化）
ctx.renderFixtureScoutingModal({
  titleText: 'WCT 第1戦 対戦スカウティングレポート',
  match: { homeId: 'manchester_b', awayId: 'pre_madrid' },
  playerClub,
  oppClub: { id: 'pre_madrid', name: 'マドリード W', shortName: 'MDW', country: 'ESP' },
  isHome: true,
  dateStr: '7月20日 (月)'
});
const preScoutHtml = elements['fixture-preview-modal-body'].innerHTML;

// 5) 国内カップ相手（未展開軽量クラブ c01）
ctx.renderFixtureScoutingModal({
  titleText: 'N-CUP 4回戦 対戦スカウティングレポート',
  match: { homeId: 'manchester_b', awayId: 'c01' },
  playerClub,
  oppClub: { id: 'c01', name: 'イーストロンドン C', shortName: 'ELC', country: 'ENG' },
  isHome: true,
  dateStr: '1月15日 (土)'
});
const cupScoutHtml = elements['fixture-preview-modal-body'].innerHTML;

console.log(JSON.stringify({
  domLabels: domMatches.map(m => m.compLabel),
  espLabels: espMatches.map(m => m.compLabel),
  espD2Labels: espD2Matches.map(m => m.compLabel),
  euroScoutHasForm: euroScoutHtml.includes('form-badge') && !euroScoutHtml.includes('直近データなし'),
  euroScoutStarterRows: (euroScoutHtml.match(/<tr style=/g) || []).length,
  euroScoutHasForeignRank: euroScoutHtml.includes('ESP-D1') && euroScoutHtml.includes('現在 1位 (45pt)'),
  preScoutHasForm: preScoutHtml.includes('form-badge') && !preScoutHtml.includes('直近データなし'),
  preScoutStarterRows: (preScoutHtml.match(/<tr style=/g) || []).length,
  cupScoutHasForm: cupScoutHtml.includes('form-badge') && !cupScoutHtml.includes('直近データなし'),
  cupScoutStarterRows: (cupScoutHtml.match(/<tr style=/g) || []).length
}));
"""
        proc = subprocess.run(
            ['node', '-e', node_code, os.path.dirname(os.path.dirname(os.path.abspath(__file__)))],
            capture_output=True,
            text=True,
            encoding='utf-8',
            check=True
        )
        res = json.loads(proc.stdout.strip().splitlines()[-1])

        self.assertEqual(res['domLabels'], ['ENG-D1 第1節', 'ECT MD1', 'N-CUP R32'])
        self.assertEqual(res['espLabels'], ['ESP-D1 第1節', 'ESP-D1 第2節', 'ECT MD1', 'S-CUP R32', 'ECT 準々決勝 1st', 'ECT 準々決勝 2nd'])
        self.assertEqual(res['espD2Labels'], ['ESP-D2 第1節', 'S-CUP R32'])
        self.assertTrue(res['euroScoutHasForm'])
        self.assertEqual(res['euroScoutStarterRows'], 11)
        self.assertTrue(res['euroScoutHasForeignRank'])
        self.assertTrue(res['preScoutHasForm'])
        self.assertEqual(res['preScoutStarterRows'], 11)
        self.assertTrue(res['cupScoutHasForm'])
        self.assertEqual(res['cupScoutStarterRows'], 11)


if __name__ == '__main__':
    unittest.main()
