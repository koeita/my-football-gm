from pathlib import Path
# -*- coding: utf-8 -*-
import json
import os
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


class TestExtraTimePkAndTwoLeg(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.node = resolve_node_executable()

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

    def _bootstrap_comp_harness(self):
        return r"""
const fs = require('fs');
const vm = require('vm');
const cr = require('./calendar-rules.js');

const window = globalThis;
const sandbox = {
  ...cr,
  window: null,
  console,
  Math, Date, Set, Map, Array, Object, Number, String, Boolean, JSON,
  gameState: { clubs: [], competitions: {}, schedule: [], calendar: [], currentWeek: 0, totalWeeks: 38, season: 1 },
  appSettings: { matchSpeed: 2, autoHalftimeResume: false },
  CLUBS_DEFINITIONS: [
    { id: 'eng1', name: 'ロンドン FC', shortName: 'LON', city: 'ロンドン', country: 'ENG', basePower: 82, players: [] },
    { id: 'eng2', name: 'マンチェスター R', shortName: 'MNR', city: 'マンチェスター', country: 'ENG', basePower: 81, players: [] }
  ],
  clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
  randInt: (lo, hi) => Math.floor(Math.random() * (hi - lo + 1)) + lo,
  getPlayerClub: () => sandbox.gameState.clubs[0],
  getClubById: (id) => sandbox.gameState.clubs.find(c => c.id === id) || null,
  getPlayerOverallRating: (p) => (p && p.ovr) || 74,
  prepareClubLineupForQuickMatch: () => {},
  resolveClubCountryToNationality: () => 'England',
  getClubShortCode: (c) => (c && (c.shortCode || c.shortName)) || 'CLB',
  getClubEmblemSvg: () => '<svg></svg>',
  resolveMatchKits: () => ({ home: { primary: '#2ecc71', secondary: '#ffffff' }, away: { primary: '#3b82f6', secondary: '#ffffff' } }),
  getPlayerAvatarHtml: () => '<div></div>',
  getPlayerBustHtml: () => '<div></div>',
  formatMoney: (v) => `£${Math.round(v)}k`,
  formatGlobalFansDelta: (c, d) => `${d >= 0 ? '+' : ''}${d}`,
  getRatingTierInfo: () => ({ textClass: '' }),
  addDailyLog: () => {},
  NATIONALITY_NAME_DATABASE: { England: { firstNames: ['Jack', 'Harry'], lastNames: ['Smith', 'Kane'] } },
  SoundEngine: { playSfx: () => {}, setScene: () => {} },
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync('./competitions.js', 'utf8'), sandbox);
"""

    def test_1_knockout_regulations_per_competition(self):
        """大会別・ラウンド別の2レグ／延長／PK規定が現実ルール通り判定されること"""
        script = self._bootstrap_comp_harness() + r"""
const g = sandbox.getKnockoutRules;
const out = {
  lcup_qf: g('leagueCup', 'QF'),
  lcup_sf_1: g('leagueCup', 'SF', 1),
  lcup_sf_2: g('leagueCup', 'SF', 2),
  lcup_fin: g('leagueCup', 'FINAL'),
  ncup_r32: g('nationalCup', 'R32'),
  ncup_fin: g('nationalCup', 'FINAL'),
  eft_sf: g('leagueTrophy', 'SF'),
  eft_fin: g('leagueTrophy', 'FINAL'),
  ect_po_1: g('euroPlayoff', null, 1),
  ect_po_2: g('euroPlayoff', null, 2),
  ect_r16_1: g('championsCup', 'R16', 1),
  ect_r16_2: g('championsCup', 'R16', 2),
  epc_qf_2: g('europaCup', 'QF', 2),
  ecs_sf_2: g('conferenceCup', 'SF', 2),
  ect_fin: g('championsCup', 'FINAL'),
  po_sf_1: g('promotionPlayoff', 'SF', 1),
  po_sf_2: g('promotionPlayoff', 'SF', 2),
  po_fin: g('promotionPlayoff', 'FINAL'),
  wct: g('preseasonCup', '1'),
};
console.log(JSON.stringify(out));
"""
        res = json.loads(self._run_node(script))
        self.assertFalse(res['lcup_qf']['isTwoLeg'])
        self.assertFalse(res['lcup_qf']['extraTime'])
        self.assertTrue(res['lcup_qf']['penalties'])

        self.assertTrue(res['lcup_sf_1']['isTwoLeg'])
        self.assertFalse(res['lcup_sf_1']['extraTime'])
        self.assertFalse(res['lcup_sf_1']['penalties'])
        self.assertTrue(res['lcup_sf_2']['extraTime'])
        self.assertTrue(res['lcup_sf_2']['penalties'])
        self.assertTrue(res['lcup_fin']['extraTime'])

        self.assertFalse(res['ncup_r32']['isTwoLeg'])
        self.assertTrue(res['ncup_r32']['extraTime'])
        self.assertTrue(res['ncup_fin']['extraTime'])

        self.assertFalse(res['eft_sf']['extraTime'])
        self.assertTrue(res['eft_sf']['penalties'])
        self.assertTrue(res['eft_fin']['extraTime'])

        self.assertTrue(res['ect_po_1']['isTwoLeg'])
        self.assertFalse(res['ect_po_1']['extraTime'])
        self.assertTrue(res['ect_po_2']['extraTime'])
        self.assertTrue(res['ect_r16_2']['isTwoLeg'])
        self.assertTrue(res['epc_qf_2']['extraTime'])
        self.assertTrue(res['ecs_sf_2']['extraTime'])
        self.assertFalse(res['ect_fin']['isTwoLeg'])
        self.assertTrue(res['ect_fin']['extraTime'])

        self.assertTrue(res['po_sf_1']['isTwoLeg'])
        self.assertTrue(res['po_sf_2']['extraTime'])
        self.assertFalse(res['po_fin']['isTwoLeg'])
        self.assertTrue(res['po_fin']['extraTime'])

        self.assertFalse(res['wct']['isKnockout'])
        self.assertFalse(res['wct']['penalties'])

    def test_2_simulate_penalty_shootout_and_extra_time(self):
        """PK戦が多様なスコア・サドンデス・キッカー履歴を生成し、延長戦あり大会で90分同点時にET発動すること"""
        script = self._bootstrap_comp_harness() + r"""
const makeClub = (id, name, ovr) => ({
  id, name, shortCode: name.slice(0,3).toUpperCase(), basePower: ovr,
  players: Array.from({ length: 14 }, (_, i) => ({
    id: `${id}_p${i}`, name: `${name}P${i+1}`, squadNumber: i + 1,
    pos: i === 0 ? 'GK' : (i < 5 ? 'CB' : (i < 9 ? 'CM' : 'CF')),
    ovr, atk: ovr, mentality: ovr, isStarter: i < 11
  }))
});
const h = makeClub('c1', 'Home', 80);
const a = makeClub('c2', 'Away', 80);

const scorePairs = new Set();
let hasSuddenDeath = false;
let hasClinchEarly = false;
let historyMismatch = 0;

for (let i = 0; i < 200; i++) {
  const pk = sandbox.simulatePenaltyShootout(h, a);
  scorePairs.add(`${pk.pkHome}-${pk.pkAway}`);
  if (Math.max(pk.pkHome, pk.pkAway) >= 6) hasSuddenDeath = true;
  if (pk.pkHistory.length < 10) hasClinchEarly = true;
  const last = pk.pkHistory[pk.pkHistory.length - 1];
  if (!last || last.pkHomeAfter !== pk.pkHome || last.pkAwayAfter !== pk.pkAway) historyMismatch++;
  if ((pk.winnerSide === 'home' && pk.pkHome <= pk.pkAway) || (pk.winnerSide === 'away' && pk.pkAway <= pk.pkHome)) {
    historyMismatch++;
  }
}

// 強制90分同点で simKnockoutMatch の延長あり (nationalCup) vs 延長なし (leagueCup QF) を検証
sandbox.simQuickMatch = () => ({ homeScore: 1, awayScore: 1 });
let etTriggeredNcup = 0;
let etTriggeredLcupQf = 0;
let pkDecidedLcupQf = 0;
let etScoredGoals = 0;
for (let i = 0; i < 60; i++) {
  const rN = sandbox.simKnockoutMatch(h, a, 'nationalCup', { roundKey: 'SF' });
  if (rN.isExtraTime && rN.ftHomeScore === 1 && rN.ftAwayScore === 1) etTriggeredNcup++;
  if (rN.homeScore > rN.ftHomeScore || rN.awayScore > rN.ftAwayScore) etScoredGoals++;
  const rL = sandbox.simKnockoutMatch(h, a, 'leagueCup', { roundKey: 'QF' });
  if (rL.isExtraTime) etTriggeredLcupQf++;
  if (rL.pkHome !== null && rL.pkAway !== null && rL.winnerId) pkDecidedLcupQf++;
}

console.log(JSON.stringify({
  distinctScores: scorePairs.size,
  hasSuddenDeath,
  hasClinchEarly,
  historyMismatch,
  etTriggeredNcup,
  etTriggeredLcupQf,
  pkDecidedLcupQf,
  etScoredGoals
}));
"""
        res = json.loads(self._run_node(script))
        self.assertGreater(res['distinctScores'], 4)
        self.assertTrue(res['hasSuddenDeath'])
        self.assertTrue(res['hasClinchEarly'])
        self.assertEqual(res['historyMismatch'], 0)
        self.assertEqual(res['etTriggeredNcup'], 60)
        self.assertEqual(res['etTriggeredLcupQf'], 0)
        self.assertEqual(res['pkDecidedLcupQf'], 60)
        self.assertGreater(res['etScoredGoals'], 5)

    def test_3_two_leg_aggregate_et_and_pk_flow(self):
        """2レグ制で1stレグ引分終了・2nd合計勝利・2nd合計同点時の延長＆PK決着・アウェイゴール廃止が機能すること"""
        script = self._bootstrap_comp_harness() + r"""
const makeClub = (id, name) => ({
  id, name, shortName: name.slice(0,3).toUpperCase(), basePower: 80,
  players: Array.from({ length: 11 }, (_, i) => ({ id: `${id}_${i}`, name: `${name}${i}`, pos: i === 0 ? 'GK' : 'CF', ovr: 80, isStarter: true }))
});
const cA = makeClub('cA', 'Alpha');
const cB = makeClub('cB', 'Beta');

const m1 = sandbox.createKnockoutPairMatch(cA, cB, true);
// 1stレグ: A(H) 2 - 0 B(A)
sandbox.simQuickMatch = () => ({ homeScore: 2, awayScore: 0 });
const r1 = sandbox.simKnockoutMatch(cA, cB, 'championsCup', { roundKey: 'R16', legNumber: 1 });
m1.leg1 = { played: true, homeId: cA.id, awayId: cB.id, homeScore: r1.homeScore, awayScore: r1.awayScore };

// 2ndレグ: B(H) 1 - 0 A(A) -> 合計 A 2 - 1 B (単体はB勝ちだが合計でAが延長なしで勝抜)
sandbox.simQuickMatch = () => ({ homeScore: 1, awayScore: 0 });
const r2 = sandbox.simKnockoutMatch(cB, cA, 'championsCup', {
  roundKey: 'R16',
  legNumber: 2,
  aggHomeBefore: m1.leg1.awayScore, // Bの1st得点 = 0
  aggAwayBefore: m1.leg1.homeScore  // Aの1st得点 = 2
});

// 2ndレグ合計同点ケース: 1st A 2-1 B, 2nd B 1-0 A (90分合計2-2 -> 延長・PK決着)
const mTie = sandbox.createKnockoutPairMatch(cA, cB, true);
mTie.leg1 = { played: true, homeId: cA.id, awayId: cB.id, homeScore: 2, awayScore: 1 };
sandbox.simQuickMatch = () => ({ homeScore: 1, awayScore: 0 }); // 合計 2-2 (アウェイゴールでもB勝利にならず延長!)
sandbox.simExtraTimeGoals = () => ({ etHomeGoals: 0, etAwayGoals: 0 }); // 120分でも2-2でPKへ
const rTie = sandbox.simKnockoutMatch(cB, cA, 'championsCup', {
  roundKey: 'R16',
  legNumber: 2,
  aggHomeBefore: mTie.leg1.awayScore, // 1
  aggAwayBefore: mTie.leg1.homeScore  // 2
});

// finalizeCupMatch で1stレグ時はラウンド完了せず、2ndレグ完了時に次ラウンド生成（SF2カード構成）
const cC = makeClub('cC', 'Gamma');
const cD = makeClub('cD', 'Delta');
sandbox.gameState.clubs = [cA, cB, cC, cD];
sandbox.gameState.competitions = {
  leagueCup: {
    shortCode: 'L-CUP',
    currentRoundKey: 'SF',
    rounds: {
      SF: [sandbox.createKnockoutPairMatch(cA, cB, true), sandbox.createKnockoutPairMatch(cC, cD, true)],
      FINAL: []
    }
  }
};
const sfMatch = sandbox.gameState.competitions.leagueCup.rounds.SF[0];
sandbox.processCupMatchDay('leagueCup', 'SF', false, 1);
sandbox.finalizeCupMatch('leagueCup', 'SF', sfMatch, true, 1, 1, null, null, { legNumber: 1 });
const afterLeg1 = {
  played: sfMatch.played,
  leg1Played: sfMatch.leg1.played,
  aiLeg1Played: sandbox.gameState.competitions.leagueCup.rounds.SF[1].leg1.played,
  aiTiePlayed: sandbox.gameState.competitions.leagueCup.rounds.SF[1].played,
  finalCount: sandbox.gameState.competitions.leagueCup.rounds.FINAL.length
};
sandbox.processCupMatchDay('leagueCup', 'SF', false, 2);
sandbox.finalizeCupMatch('leagueCup', 'SF', sfMatch, true, 1, 2, null, null, { legNumber: 2, isExtraTime: true, ftHomeScore: 1, ftAwayScore: 1 });
const afterLeg2 = {
  played: sfMatch.played,
  aggHome: sfMatch.aggHome,
  aggAway: sfMatch.aggAway,
  winnerId: sfMatch.winnerId,
  finalCount: sandbox.gameState.competitions.leagueCup.rounds.FINAL.length
};

console.log(JSON.stringify({ r1, r2, rTie, afterLeg1, afterLeg2 }));
"""
        res = json.loads(self._run_node(script))
        self.assertFalse(res['r1']['isExtraTime'])
        self.assertIsNone(res['r1']['pkHome'])
        self.assertIsNone(res['r1']['winnerId'])

        self.assertFalse(res['r2']['isExtraTime'])
        self.assertIsNone(res['r2']['pkHome'])
        self.assertEqual(res['r2']['winnerId'], 'cA')

        self.assertTrue(res['rTie']['isExtraTime'])
        self.assertIsNotNone(res['rTie']['pkHome'])
        self.assertIsNotNone(res['rTie']['pkAway'])
        self.assertIn(res['rTie']['winnerId'], ('cA', 'cB'))

        self.assertFalse(res['afterLeg1']['played'])
        self.assertTrue(res['afterLeg1']['leg1Played'])
        self.assertTrue(res['afterLeg1']['aiLeg1Played'])
        self.assertFalse(res['afterLeg1']['aiTiePlayed'])
        self.assertEqual(res['afterLeg1']['finalCount'], 0)

        self.assertTrue(res['afterLeg2']['played'])
        self.assertEqual(res['afterLeg2']['aggHome'], 3)
        self.assertEqual(res['afterLeg2']['aggAway'], 2)
        self.assertEqual(res['afterLeg2']['winnerId'], 'cA')
        self.assertEqual(res['afterLeg2']['finalCount'], 1)

    def test_4_summary_html_and_live_et_pk_state_machine(self):
        """サマリーHTMLのAET/PK/2戦合計出力と、ライブ観戦の延長→PKタップ進行ステートマシンを検証"""
        script = self._bootstrap_comp_harness() + r"""
// 最小DOMモック構築
const makeEl = (id) => {
  const cls = new Set();
  return {
    id,
    textContent: '',
    innerHTML: '',
    dataset: {},
    style: { setProperty: () => {} },
    classList: {
      add: (...xs) => xs.forEach(x => cls.add(x)),
      remove: (...xs) => xs.forEach(x => cls.delete(x)),
      toggle: (x, f) => { if (f === undefined ? !cls.has(x) : f) cls.add(x); else cls.delete(x); },
      contains: (x) => cls.has(x),
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    insertAdjacentHTML: () => {},
    appendChild: () => {},
    addEventListener: () => {},
    removeAttribute: () => {},
    setAttribute: () => {},
  };
};
const domMap = {};
const ids = [
  'match-live-agg-note', 'match-live-clock', 'match-live-score-home', 'match-live-score-away',
  'match-halftime-overlay', 'match-halftime-badge', 'btn-match-resume-second-half',
  'halftime-score-display', 'halftime-stats-mini', 'halftime-details',
  'match-pitch-event-popup', 'match-pitch-ball', 'match-momentum-bar-wrap', 'match-momentum-bars',
  'match-pk-stage', 'match-live-commentary-feed', 'btn-match-skip-to-summary', 'btn-match-to-summary-footer',
  'btn-match-pk-next-kick', 'match-phase-pitch', 'match-phase-summary', 'btn-close-match-modal', 'match-summary-body'
];
ids.forEach(id => { domMap[id] = makeEl(id); });

sandbox.document = {
  getElementById: (id) => domMap[id] || null,
  querySelector: () => makeEl('speedWrap'),
  querySelectorAll: () => [],
  createElement: () => makeEl('dyn'),
  documentElement: makeEl('html'),
  body: makeEl('body'),
  addEventListener: () => {},
  removeEventListener: () => {},
};
sandbox.clearInterval = () => {};
sandbox.setInterval = () => 1;
sandbox.clearTimeout = () => {};
sandbox.setTimeout = () => 1;
sandbox.TACTICS_DEFINITIONS = { possession: { badge: 'POS', name: 'ポゼッション' } };
sandbox.POS_ROLE_GROUP = { GK: 'GK', CB: 'DF', CM: 'MF', CF: 'FW' };
sandbox.normalizeTacticKey = () => 'possession';
sandbox.ensureValidSquadAndStarters = () => {};
sandbox.ensureClubStartersForMatch = (c) => (c && c.players) || [];
sandbox.animatePitchStep = () => {};

vm.runInContext(fs.readFileSync('./match-engine.js', 'utf8'), sandbox);

const makeClub = (id, name, isP) => ({
  id, name, shortName: name.slice(0,3).toUpperCase(), shortCode: name.slice(0,3).toUpperCase(),
  isPlayer: isP, basePower: 80, supporters: 25000,
  players: Array.from({ length: 11 }, (_, i) => ({ id: `${id}_p${i}`, name: `${name}選手${i+1}`, squadNumber: i + 1, pos: i === 0 ? 'GK' : 'CF', assignedPos: i === 0 ? 'GK' : 'CF', ovr: 80, lastMatchRating: 7.4, isStarter: true }))
});
const home = makeClub('p1', 'ロンドン FC', true);
const away = makeClub('a1', 'マドリード W', false);

// 1. サマリーHTMLテスト（2戦合計同点 -> AET -> PK戦）
const mdEtPk = {
  homeClub: home, awayClub: away,
  homeScore: 2, awayScore: 2,
  ftHomeScore: 1, ftAwayScore: 1,
  isExtraTime: true,
  isKnockout: true,
  isTwoLeg: true,
  legNumber: 2,
  twoLegContext: { isTwoLeg: true, leg: 2, firstLegForCurrentHome: 0, firstLegForCurrentAway: 0, aggHome: 2, aggAway: 2 },
  userWon: true,
  pkHome: 4, pkAway: 2,
  pkHistory: [
    { round: 1, side: 'home', kickerName: 'ロンドン選手11', kickerNum: 11, scored: true, outcome: 'goal', pkHomeAfter: 1, pkAwayAfter: 0 },
    { round: 1, side: 'away', kickerName: 'マドリード選手11', kickerNum: 11, scored: false, outcome: 'saved', pkHomeAfter: 1, pkAwayAfter: 0 },
    { round: 2, side: 'home', kickerName: 'ロンドン選手10', kickerNum: 10, scored: true, outcome: 'goal', pkHomeAfter: 2, pkAwayAfter: 0 },
    { round: 2, side: 'away', kickerName: 'マドリード選手10', kickerNum: 10, scored: true, outcome: 'goal', pkHomeAfter: 2, pkAwayAfter: 1 },
    { round: 3, side: 'home', kickerName: 'ロンドン選手9', kickerNum: 9, scored: true, outcome: 'goal', pkHomeAfter: 3, pkAwayAfter: 1 },
    { round: 3, side: 'away', kickerName: 'マドリード選手9', kickerNum: 9, scored: true, outcome: 'goal', pkHomeAfter: 3, pkAwayAfter: 2 },
    { round: 4, side: 'home', kickerName: 'ロンドン選手8', kickerNum: 8, scored: true, outcome: 'goal', pkHomeAfter: 4, pkAwayAfter: 2 },
  ],
  homePossession: 52, awayPossession: 48, homeShots: 14, awayShots: 11,
  isPlayerHome: true, matchIncome: 2000, playerSupportersDelta: 300,
  homeScorers: [{ minute: 35, scorer: home.players[10] }, { minute: 112, scorer: home.players[9], isExtraTime: true }],
  awayScorers: [{ minute: 72, scorer: away.players[10] }, { minute: 118, scorer: away.players[9], isExtraTime: true }],
};
const html = sandbox.buildMatchSummaryHtml(mdEtPk);

// 2. ライブ観戦状態遷移（90'->ET前半->ET後半->PK1本ずつタップ->FULLTIME）をVMコンテキスト内で実行
sandbox.__mdEtPk = mdEtPk;
const liveRes = vm.runInContext(`(() => {
  const mdEtPk = __mdEtPk;
  const tl = buildLiveMatchTimeline(mdEtPk, mdEtPk.homeScorers, mdEtPk.awayScorers);
  const etGoalsInTl = Object.values(tl.byMinute).filter(e => e && e.type === 'goal' && e.minute > 90).length;

  matchLiveState.matchData = mdEtPk;
  matchLiveState.momentumBuckets = buildMatchMomentumBuckets(mdEtPk, tl.byMinute);
  matchLiveState.status = 'ET_BREAK_START';
  resumeSecondHalfMatch();
  const statusAfterEt1Kickoff = matchLiveState.status;
  const etExpanded = matchLiveState.etMomentumExpanded;

  matchLiveState.status = 'ET_HALFTIME';
  resumeSecondHalfMatch();
  const statusAfterEt2Kickoff = matchLiveState.status;

  startPenaltyShootoutStage();
  const statusAtPkStart = matchLiveState.status;
  const cursors = [];
  while (matchLiveState.status === 'PENALTY_SHOOTOUT') {
    advanceLivePenaltyKick();
    cursors.push(matchLiveState.pkCursor + ':' + matchLiveState.pkLiveHome + '-' + matchLiveState.pkLiveAway + ':' + matchLiveState.status);
  }
  return {
    etGoalsInTl,
    statusAfterEt1Kickoff,
    etExpanded,
    statusAfterEt2Kickoff,
    statusAtPkStart,
    pkStepCount: cursors.length,
    finalPkState: cursors[cursors.length - 1]
  };
})()`, sandbox);

console.log(JSON.stringify({
  hasAetInSummary: html.includes('AET (90分 1 - 1)'),
  hasPkScoreInSummary: html.includes('PK 4 - 2'),
  hasTwoLegAggInSummary: html.includes('2戦合計 2 - 2'),
  hasPkKickerBreakdown: html.includes('PK戦結果') && html.includes('ロンドン選手11') && html.includes('マドリード選手11'),
  hasEtMomentumWave: html.includes('momentum-wave-svg') && html.includes('data-max-minute="120"') && html.includes('has-extra-time') && mdEtPk.momentumBuckets.length === 120,
  ...liveRes
}));
"""
        res = json.loads(self._run_node(script))
        self.assertTrue(res['hasAetInSummary'])
        self.assertTrue(res['hasPkScoreInSummary'])
        self.assertTrue(res['hasTwoLegAggInSummary'])
        self.assertTrue(res['hasPkKickerBreakdown'])
        self.assertTrue(res['hasEtMomentumWave'])
        self.assertEqual(res['etGoalsInTl'], 2)
        self.assertEqual(res['statusAfterEt1Kickoff'], 'EXTRA_FIRST_HALF')
        self.assertTrue(res['etExpanded'])
        self.assertEqual(res['statusAfterEt2Kickoff'], 'EXTRA_SECOND_HALF')
        self.assertEqual(res['statusAtPkStart'], 'PENALTY_SHOOTOUT')
        self.assertEqual(res['pkStepCount'], 7)
        self.assertEqual(res['finalPkState'], '7:4-2:FULLTIME')

    def test_5_dehydrate_rehydrate_preserves_two_leg_and_pk(self):
        """セーブ軽量化・JSON往復・再水和後も2レグ履歴・延長・PK履歴が保持されること"""
        script = self._bootstrap_comp_harness() + r"""
const c1 = { id: 'p1', name: 'ロンドン FC', shortName: 'LON', country: 'ENG', isPlayer: true, basePower: 82, players: [{ id: 'pl1', name: 'A', pos: 'CF', ovr: 80 }] };
const c2 = { id: 'es01', name: 'マドリード W', shortName: 'MAD', country: 'ESP', isPlayer: false, basePower: 84, players: [{ id: 'pl2', name: 'B', pos: 'CF', ovr: 83 }] };
sandbox.gameState.clubs = [c1];

const pair = sandbox.createKnockoutPairMatch(c1, c2, true);
pair.leg1 = { played: true, homeId: c1.id, awayId: c2.id, homeScore: 1, awayScore: 1 };
pair.leg2 = {
  played: true, homeId: c2.id, awayId: c1.id, homeScore: 1, awayScore: 1,
  ftHomeScore: 0, ftAwayScore: 0, isExtraTime: true, pkHome: 3, pkAway: 4,
  pkHistory: [{ round: 1, side: 'away', kickerName: 'A', scored: true, outcome: 'goal', pkHomeAfter: 0, pkAwayAfter: 1 }]
};
pair.aggHome = 2; pair.aggAway = 2;
pair.homeScore = 2; pair.awayScore = 2;
pair.isExtraTime = true;
pair.pkHome = 4; pair.pkAway = 3;
pair.pkHistory = pair.leg2.pkHistory;
pair.winnerId = c1.id; pair.winnerClub = c1; pair.played = true;

sandbox.gameState.competitions = {
  championsCup: { shortCode: 'ECT', participants: [c1, c2], playoffs: [pair], rounds: { R16: [], QF: [], SF: [], FINAL: [] } }
};

const slim = sandbox.dehydrateCompetitionsForSave(sandbox.gameState.competitions);
sandbox.gameState.competitions = JSON.parse(JSON.stringify(slim));
sandbox.rehydrateCompetitionsClubRefs();

const restored = sandbox.gameState.competitions.championsCup.playoffs[0];
console.log(JSON.stringify({
  isTwoLeg: restored.isTwoLeg,
  leg1: restored.leg1,
  leg2Et: restored.leg2 && restored.leg2.isExtraTime,
  pkHome: restored.pkHome,
  pkAway: restored.pkAway,
  pkHistLen: Array.isArray(restored.pkHistory) ? restored.pkHistory.length : 0,
  winnerSameRef: restored.winnerClub === c1
}));
"""
        res = json.loads(self._run_node(script))
        self.assertTrue(res['isTwoLeg'])
        self.assertEqual(res['leg1']['homeScore'], 1)
        self.assertTrue(res['leg2Et'])
        self.assertEqual(res['pkHome'], 4)
        self.assertEqual(res['pkAway'], 3)
        self.assertEqual(res['pkHistLen'], 1)
        self.assertTrue(res['winnerSameRef'])


    def test_6_second_leg_calendar_opponent_not_player_club(self):
        """2レグ制（欧州PO・国内カップ・欧州決勝T）の第2戦で自クラブではなく正しい対戦相手が返ること"""
        script = r"""
const fs = require('fs');
const vm = require('vm');

const mainSrc = fs.readFileSync('./main.js', 'utf8');
const fnStart = mainSrc.indexOf('function getCalendarDayPlayerMatch(day)');
const fnEnd = mainSrc.indexOf('\n/**\n * 今日が未消化の試合日', fnStart);
const fnEndCrlf = mainSrc.indexOf('\r\n/**\r\n * 今日が未消化の試合日', fnStart);
const cutEnd = fnEnd !== -1 ? fnEnd : fnEndCrlf;
if (fnStart === -1 || cutEnd === -1) throw new Error('getCalendarDayPlayerMatch not found');
const fnCode = mainSrc.slice(fnStart, cutEnd);

const p1 = { id: 'p1', name: 'ロンドン FC', shortName: 'LON', country: 'ENG', isPlayer: true, players: [{ id: 'pl1', name: 'A', pos: 'CF', ovr: 80 }] };
const opp1 = { id: 'opp1', name: 'マドリード W', shortName: 'MAD', country: 'ESP', isPlayer: false, players: [{ id: 'pl2', name: 'B', pos: 'CF', ovr: 82 }] };
const opp2 = { id: 'opp2', name: 'ミュンヘン R', shortName: 'MUN', country: 'GER', isPlayer: false, players: [{ id: 'pl3', name: 'C', pos: 'CF', ovr: 83 }] };
const opp3 = { id: 'opp3', name: 'マンチェスター R', shortName: 'MNR', country: 'ENG', isPlayer: false, players: [{ id: 'pl4', name: 'D', pos: 'CF', ovr: 81 }] };
const opp4 = { id: 'opp4', name: 'リバプール FC', shortName: 'LIV', country: 'ENG', isPlayer: false, players: [{ id: 'pl5', name: 'E', pos: 'CF', ovr: 82 }] };
const allClubs = [p1, opp1, opp2, opp3, opp4];

const sandbox = {
  gameState: {
    clubs: allClubs,
    competitions: {
      championsCup: {
        name: '欧州チャンピオンズトロフィー',
        shortCode: 'ECT',
        playoffs: [{ homeId: p1.id, awayId: opp1.id, homeClub: p1, awayClub: opp1, isTwoLeg: true, leg1: { played: true }, leg2: { played: false } }],
        rounds: {
          R16: [{ homeId: opp2.id, awayId: p1.id, homeClub: opp2, awayClub: p1, isTwoLeg: true, leg1: { played: true }, leg2: { played: false } }]
        }
      },
      leagueCup: {
        name: 'リーグカップ',
        shortCode: 'L-CUP',
        rounds: {
          SF: [{ homeId: p1.id, awayId: opp3.id, homeClub: p1, awayClub: opp3, isTwoLeg: true, leg1: { played: true }, leg2: { played: false } }]
        }
      },
      europaCup: {
        name: '欧州プレミアカップ',
        shortCode: 'EPC',
        playoffs: [{ homeId: opp4.id, awayId: p1.id, homeClub: opp4, awayClub: p1, isTwoLeg: true, leg1: { played: true }, leg2: { played: false } }],
        rounds: {}
      }
    }
  },
  getPlayerClub: () => p1,
  getClubById: (id) => allClubs.find(c => c.id === id) || null,
  getPlayerDivision: () => 'd1',
  getDivisionCode: () => 'ENG-D1'
};
vm.createContext(sandbox);
vm.runInContext(fnCode, sandbox);

const poHomeLeg1 = sandbox.getCalendarDayPlayerMatch({ isCupMatchDay: true, cupCompType: 'euroPlayoff', cupLeg: 1 });
const poHomeLeg2 = sandbox.getCalendarDayPlayerMatch({ isCupMatchDay: true, cupCompType: 'euroPlayoff', cupLeg: 2 });

// championsCup.playoffs を空にして europaCup.playoffs（1stアウェイ）を検証
sandbox.gameState.competitions.championsCup.playoffs = [];
const poAwayLeg1 = sandbox.getCalendarDayPlayerMatch({ isCupMatchDay: true, cupCompType: 'euroPlayoff', cupLeg: 1 });
const poAwayLeg2 = sandbox.getCalendarDayPlayerMatch({ isCupMatchDay: true, cupCompType: 'euroPlayoff', cupLeg: 2 });

const cupHomeLeg1 = sandbox.getCalendarDayPlayerMatch({ isCupMatchDay: true, cupCompType: 'leagueCup', cupRoundKey: 'SF', cupLeg: 1 });
const cupHomeLeg2 = sandbox.getCalendarDayPlayerMatch({ isCupMatchDay: true, cupCompType: 'leagueCup', cupRoundKey: 'SF', cupLeg: 2 });

const koAwayLeg1 = sandbox.getCalendarDayPlayerMatch({ isCupMatchDay: true, cupCompType: 'championsCup', cupRoundKey: 'R16', cupLeg: 1 });
const koAwayLeg2 = sandbox.getCalendarDayPlayerMatch({ isCupMatchDay: true, cupCompType: 'championsCup', cupRoundKey: 'R16', cupLeg: 2 });

console.log(JSON.stringify({
  poHomeLeg1: { isHome: poHomeLeg1.isHome, oppId: poHomeLeg1.oppClub && poHomeLeg1.oppClub.id },
  poHomeLeg2: { isHome: poHomeLeg2.isHome, oppId: poHomeLeg2.oppClub && poHomeLeg2.oppClub.id },
  poAwayLeg1: { isHome: poAwayLeg1.isHome, oppId: poAwayLeg1.oppClub && poAwayLeg1.oppClub.id },
  poAwayLeg2: { isHome: poAwayLeg2.isHome, oppId: poAwayLeg2.oppClub && poAwayLeg2.oppClub.id },
  cupHomeLeg1: { isHome: cupHomeLeg1.isHome, oppId: cupHomeLeg1.oppClub && cupHomeLeg1.oppClub.id },
  cupHomeLeg2: { isHome: cupHomeLeg2.isHome, oppId: cupHomeLeg2.oppClub && cupHomeLeg2.oppClub.id },
  koAwayLeg1: { isHome: koAwayLeg1.isHome, oppId: koAwayLeg1.oppClub && koAwayLeg1.oppClub.id },
  koAwayLeg2: { isHome: koAwayLeg2.isHome, oppId: koAwayLeg2.oppClub && koAwayLeg2.oppClub.id }
}));
"""
        res = json.loads(self._run_node(script))
        self.assertEqual(res['poHomeLeg1'], {'isHome': True, 'oppId': 'opp1'})
        self.assertEqual(res['poHomeLeg2'], {'isHome': False, 'oppId': 'opp1'})
        self.assertEqual(res['poAwayLeg1'], {'isHome': False, 'oppId': 'opp4'})
        self.assertEqual(res['poAwayLeg2'], {'isHome': True, 'oppId': 'opp4'})
        self.assertEqual(res['cupHomeLeg1'], {'isHome': True, 'oppId': 'opp3'})
        self.assertEqual(res['cupHomeLeg2'], {'isHome': False, 'oppId': 'opp3'})
        self.assertEqual(res['koAwayLeg1'], {'isHome': False, 'oppId': 'opp2'})
        self.assertEqual(res['koAwayLeg2'], {'isHome': True, 'oppId': 'opp2'})


    def test_7_calendar_two_leg_single_scores_and_cup_summary(self):
        """カレンダーで2レグ各試合が合計ではなく単戦スコアで表示され、リーグ戦以外の消化済み試合でサマリーが開くこと"""
        script = r"""
const fs = require('fs');
const vm = require('vm');

const mainSrc = fs.readFileSync('./main.js', 'utf8');
const startIdx = mainSrc.indexOf('function resolveCalendarCupDisplayScore(');
const endIdx = mainSrc.indexOf('function closePastMatchSummaryModal()', startIdx);
if (startIdx === -1 || endIdx === -1) throw new Error('Calendar cup summary helpers not found');
const helperCode = mainSrc.slice(startIdx, endIdx);

const p1 = { id: 'p1', name: 'ロンドン FC', shortName: 'LON', country: 'ENG', isPlayer: true, players: [{ id: 'pl1', name: 'A', pos: 'CF', ovr: 80 }] };
const opp = { id: 'opp1', name: 'マドリード W', shortName: 'MAD', country: 'ESP', isPlayer: false, players: [{ id: 'pl2', name: 'B', pos: 'CF', ovr: 82 }] };

let lastSummaryArg = null;
const mockModal = { classList: { removed: [], remove(c) { this.removed.push(c); } } };
const mockBody = { innerHTML: '' };
const mockTitle = { textContent: '' };

const twoLegFinished = {
  homeId: p1.id,
  awayId: opp.id,
  homeClub: p1,
  awayClub: opp,
  isTwoLeg: true,
  played: true,
  // 2戦合計スコア（p1: 1+2=3, opp: 1+0=1）
  homeScore: 3,
  awayScore: 1,
  aggHome: 3,
  aggAway: 1,
  winnerId: p1.id,
  leg1: { played: true, homeId: p1.id, awayId: opp.id, homeScore: 1, awayScore: 1 },
  leg2: { played: true, homeId: opp.id, awayId: p1.id, homeScore: 0, awayScore: 2, pkHome: null, pkAway: null, isExtraTime: false }
};

const twoLegOnlyLeg1 = {
  homeId: p1.id,
  awayId: opp.id,
  homeClub: p1,
  awayClub: opp,
  isTwoLeg: true,
  played: false,
  homeScore: null,
  awayScore: null,
  leg1: { played: true, homeId: p1.id, awayId: opp.id, homeScore: 1, awayScore: 0 },
  leg2: { played: false, homeId: opp.id, awayId: p1.id, homeScore: null, awayScore: null }
};

const twoLegPk = {
  homeId: p1.id,
  awayId: opp.id,
  homeClub: p1,
  awayClub: opp,
  isTwoLeg: true,
  played: true,
  homeScore: 2,
  awayScore: 2,
  winnerId: p1.id,
  leg1: { played: true, homeId: p1.id, awayId: opp.id, homeScore: 1, awayScore: 1 },
  leg2: { played: true, homeId: opp.id, awayId: p1.id, homeScore: 1, awayScore: 1, isExtraTime: true, pkHome: 3, pkAway: 5 }
};

const dayWithSavedSummary = {
  dayIndex: 0,
  month: 3,
  day: 12,
  dayOfWeekName: '水',
  isCupMatchDay: true,
  cupCompType: 'championsCup',
  cupRoundKey: 'R16',
  cupLeg: 2,
  played: true,
  matchResult: {
    compTitle: 'ECT 決勝T 1回戦 第2戦',
    homeClub: opp,
    awayClub: p1,
    homeScore: 0,
    awayScore: 2,
    isPlayerHome: false,
    userWon: true,
    homeScorers: [],
    awayScorers: [{ name: 'A', minute: 41 }]
  }
};

const dayFallbackLeg2 = {
  dayIndex: 1,
  month: 3,
  day: 19,
  dayOfWeekName: '水',
  isCupMatchDay: true,
  cupCompType: 'championsCup',
  cupRoundKey: 'R16',
  cupLeg: 2,
  played: true
};

const sandbox = {
  gameState: { calendar: [dayWithSavedSummary, dayFallbackLeg2], clubs: [p1, opp] },
  document: {
    getElementById: (id) => id === 'past-match-modal' ? mockModal : (id === 'past-match-modal-body' ? mockBody : (id === 'past-match-modal-title' ? mockTitle : null))
  },
  getPlayerClub: () => p1,
  getClubById: (id) => id === p1.id ? p1 : (id === opp.id ? opp : null),
  getCalendarDayPlayerMatch: (d) => ({
    type: 'cup',
    compKey: 'championsCup',
    compCode: 'ECT',
    title: 'ECT 決勝T 1回戦 第2戦',
    match: twoLegFinished,
    legNumber: d.cupLeg,
    isTwoLeg: true,
    isHome: d.cupLeg === 1,
    oppClub: opp,
    played: true
  }),
  buildMatchSummaryHtml: (md) => { lastSummaryArg = md; return '<div class="summary-ok"></div>'; },
  bindSummarySubnavEvents: () => {},
  renderAvatarCanvases: () => {},
  setBodyModalLock: () => {},
  openCupMatchPreview: () => { throw new Error('Should open summary, not preview'); }
};
vm.createContext(sandbox);
vm.runInContext(helperCode, sandbox);

const resLeg1 = sandbox.resolveCalendarCupDisplayScore({ match: twoLegFinished, isHome: true, isTwoLeg: true, legNumber: 1, played: true }, { played: true }, p1);
const resLeg2 = sandbox.resolveCalendarCupDisplayScore({ match: twoLegFinished, isHome: false, isTwoLeg: true, legNumber: 2, played: true }, { played: true }, p1);
const resPendingLeg2 = sandbox.resolveCalendarCupDisplayScore({ match: twoLegOnlyLeg1, isHome: false, isTwoLeg: true, legNumber: 2, played: false }, { played: false }, p1);
const resPkLeg2 = sandbox.resolveCalendarCupDisplayScore({ match: twoLegPk, isHome: false, isTwoLeg: true, legNumber: 2, played: true }, { played: true }, p1);

sandbox.openPastCupMatchSummaryModal(0);
const savedSummarySnap = { title: mockTitle.textContent, homeScore: lastSummaryArg.homeScore, awayScore: lastSummaryArg.awayScore, scorersLen: lastSummaryArg.awayScorers.length, modalShown: mockModal.classList.removed.includes('hidden') };

lastSummaryArg = null;
sandbox.openPastCupMatchSummaryModal(1);
const fallbackSummarySnap = { title: mockTitle.textContent, homeScore: lastSummaryArg.homeScore, awayScore: lastSummaryArg.awayScore, aggPlayer: lastSummaryArg.twoLegContext && lastSummaryArg.twoLegContext.aggPlayer, aggOpp: lastSummaryArg.twoLegContext && lastSummaryArg.twoLegContext.aggOpp };

console.log(JSON.stringify({ resLeg1, resLeg2, resPendingLeg2, resPkLeg2, savedSummarySnap, fallbackSummarySnap }));
"""
        res = json.loads(self._run_node(script))
        # 第1戦は合計(3-1)ではなく単戦(1-1 DRAW)
        self.assertTrue(res['resLeg1']['isPlayed'])
        self.assertEqual(res['resLeg1']['homeScore'], 1)
        self.assertEqual(res['resLeg1']['awayScore'], 1)
        self.assertEqual(res['resLeg1']['resLabel'], 'DRAW')
        # 第2戦は合計(3-1)ではなく単戦(0-2 WIN)
        self.assertTrue(res['resLeg2']['isPlayed'])
        self.assertEqual(res['resLeg2']['homeScore'], 0)
        self.assertEqual(res['resLeg2']['awayScore'], 2)
        self.assertEqual(res['resLeg2']['resLabel'], 'WIN')
        # 第1戦終了直後の第2戦は未消化
        self.assertFalse(res['resPendingLeg2']['isPlayed'])
        self.assertIsNone(res['resPendingLeg2']['homeScore'])
        # 第2戦PK決着
        self.assertEqual(res['resPkLeg2']['homeScore'], 1)
        self.assertEqual(res['resPkLeg2']['awayScore'], 1)
        self.assertEqual(res['resPkLeg2']['resLabel'], 'WIN')
        # 保存済みカップ戦サマリーがそのまま開くこと
        self.assertTrue(res['savedSummarySnap']['modalShown'])
        self.assertEqual(res['savedSummarySnap']['homeScore'], 0)
        self.assertEqual(res['savedSummarySnap']['awayScore'], 2)
        self.assertEqual(res['savedSummarySnap']['scorersLen'], 1)
        # フォールバック時も単戦スコア(0-2)＋2戦合計(3-1)でサマリーが開くこと
        self.assertEqual(res['fallbackSummarySnap']['homeScore'], 0)
        self.assertEqual(res['fallbackSummarySnap']['awayScore'], 2)
        self.assertEqual(res['fallbackSummarySnap']['aggPlayer'], 3)
        self.assertEqual(res['fallbackSummarySnap']['aggOpp'], 1)


    def test_8_skip_report_collects_two_leg_first_and_second_legs(self):
        """スキップ時の試合結果収集が2レグ制の第1戦・第2戦（単戦スコア・PK勝敗）を漏れなく記録すること"""
        script = r"""
const fs = require('fs');
const vm = require('vm');

const mainSrc = fs.readFileSync('./main.js', 'utf8');
const collectStart = mainSrc.indexOf('function collectSkipDayMatchRecord(');
const collectEnd = mainSrc.indexOf('\nfunction advanceOneSkipDay(', collectStart);
const collectEndCrlf = mainSrc.indexOf('\r\nfunction advanceOneSkipDay(', collectStart);
const cutCollectEnd = collectEnd !== -1 ? collectEnd : collectEndCrlf;
const resolveStart = mainSrc.indexOf('function resolveCalendarCupDisplayScore(');
const resolveEnd = mainSrc.indexOf('function openPastCupMatchSummaryModal(', resolveStart);
if (collectStart === -1 || cutCollectEnd === -1 || resolveStart === -1 || resolveEnd === -1) {
  throw new Error('Required functions not found');
}
const code = mainSrc.slice(resolveStart, resolveEnd) + '\n' + mainSrc.slice(collectStart, cutCollectEnd);

const p1 = { id: 'p1', name: 'ロンドン FC', isPlayer: true };
const opp = { id: 'opp1', name: 'マドリード W', isPlayer: false };

// 第1戦終了直後の状態（m.played は false、leg1 のみ played）
const pairAfterLeg1 = {
  homeId: p1.id, awayId: opp.id, homeClub: p1, awayClub: opp,
  isTwoLeg: true, played: false, homeScore: null, awayScore: null,
  leg1: { played: true, homeId: p1.id, awayId: opp.id, homeScore: 2, awayScore: 1 },
  leg2: { played: false, homeId: opp.id, awayId: p1.id, homeScore: null, awayScore: null }
};

// 第2戦終了後の状態（m.homeScore/awayScore は合計 2-2、leg2 単戦は 0-1 敗戦だが PK 3-5 で p1 突破）
const pairAfterLeg2PkLossIn90 = {
  homeId: p1.id, awayId: opp.id, homeClub: p1, awayClub: opp,
  isTwoLeg: true, played: true, homeScore: 2, awayScore: 2, winnerId: p1.id,
  leg1: { played: true, homeId: p1.id, awayId: opp.id, homeScore: 2, awayScore: 1 },
  leg2: { played: true, homeId: opp.id, awayId: p1.id, homeScore: 1, awayScore: 0, isExtraTime: true, pkHome: 3, pkAway: 5 }
};
// 第2戦が単戦 1-1 引き分けで PK 5-3 勝利のケース
const pairAfterLeg2PkDraw = {
  homeId: p1.id, awayId: opp.id, homeClub: p1, awayClub: opp,
  isTwoLeg: true, played: true, homeScore: 2, awayScore: 2, winnerId: p1.id,
  leg1: { played: true, homeId: p1.id, awayId: opp.id, homeScore: 1, awayScore: 1 },
  leg2: { played: true, homeId: opp.id, awayId: p1.id, homeScore: 1, awayScore: 1, isExtraTime: true, pkHome: 3, pkAway: 5 }
};

let activePair = pairAfterLeg1;
const sandbox = {
  getPlayerClub: () => p1,
  getCalendarDayPlayerMatch: (d) => ({
    type: 'cup',
    compKey: 'championsCup',
    compCode: 'ECT',
    match: activePair,
    isTwoLeg: true,
    legNumber: d.cupLeg,
    isHome: d.cupLeg === 1,
    oppClub: opp,
    played: d.cupLeg === 1 ? Boolean(activePair.leg1.played) : Boolean(activePair.leg2.played)
  })
};
vm.createContext(sandbox);
vm.runInContext(code, sandbox);

const recLeg1 = sandbox.collectSkipDayMatchRecord({ displayDate: '3/5 (水)', isCupMatchDay: true, cupLeg: 1, played: true }, 10);
activePair = pairAfterLeg2PkLossIn90;
const recLeg2 = sandbox.collectSkipDayMatchRecord({ displayDate: '3/12 (水)', isCupMatchDay: true, cupLeg: 2, played: true }, 17);
activePair = pairAfterLeg2PkDraw;
const recLeg2DrawPk = sandbox.collectSkipDayMatchRecord({ displayDate: '3/19 (水)', isCupMatchDay: true, cupLeg: 2, played: true }, 24);

console.log(JSON.stringify({ recLeg1, recLeg2, recLeg2DrawPk }));
"""
        res = json.loads(self._run_node(script))
        self.assertIsNotNone(res['recLeg1'])
        self.assertEqual(res['recLeg1']['compCode'], 'ECT 第1戦')
        self.assertTrue(res['recLeg1']['isHome'])
        self.assertEqual(res['recLeg1']['ourScore'], 2)
        self.assertEqual(res['recLeg1']['oppScore'], 1)
        self.assertEqual(res['recLeg1']['wdl'], 'W')

        self.assertIsNotNone(res['recLeg2'])
        self.assertEqual(res['recLeg2']['compCode'], 'ECT 第2戦')
        self.assertFalse(res['recLeg2']['isHome'])
        self.assertEqual(res['recLeg2']['ourScore'], 0)
        self.assertEqual(res['recLeg2']['oppScore'], 1)
        self.assertEqual(res['recLeg2']['wdl'], 'L')
        self.assertEqual(res['recLeg2']['pkNote'], ' (PK 5-3)')

        self.assertEqual(res['recLeg2DrawPk']['ourScore'], 1)
        self.assertEqual(res['recLeg2DrawPk']['oppScore'], 1)
        self.assertEqual(res['recLeg2DrawPk']['wdl'], 'W')
        self.assertEqual(res['recLeg2DrawPk']['pkNote'], ' (PK 5-3)')


    def test_pk_shootout_summary_button_stays_pinned_right(self):
        """PK戦時に左側スピードバーが非表示になっても、試合結果サマリーへボタンが右端固定されること"""
        css = (Path(__file__).resolve().parent.parent / 'style.css').read_text(encoding='utf-8')
        idx = css.index('.match-live-action-right {')
        block = css[idx:idx + 220]
        self.assertIn('margin-left: auto;', block)
if __name__ == '__main__':
    unittest.main()
