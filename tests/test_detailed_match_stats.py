import json
import os
import re
import subprocess
import unittest

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class TestDetailedMatchStatsPhase1(unittest.TestCase):
    def _read(self, rel_path):
        with open(os.path.join(ROOT_DIR, rel_path), 'r', encoding='utf-8') as f:
            return f.read()

    def _run_node(self, script_body):
        res = subprocess.run(
            ['node', '-e', script_body],
            cwd=ROOT_DIR,
            capture_output=True,
            text=True,
            encoding='utf-8',
            check=False,
        )
        if res.returncode != 0:
            self.fail(f"Node execution failed (code {res.returncode}):\nSTDOUT:\n{res.stdout}\nSTDERR:\n{res.stderr}")
        return json.loads(res.stdout.strip())

    def test_sim_pitch_engine_outputs_new_detailed_counters(self):
        """SimPitchEngine.simulateMatch が詳細スタッツ用カウンタをすべて返却すること"""
        script = r"""
        const SimPitchEngine = require('./sim-pitch-engine.js');
        const r1 = SimPitchEngine.simulateMatch({ ovr: 78, tactic: 'possession' }, { ovr: 72, tactic: 'counter' }, { minutes: 90, seed: 424242, recordFrames: false });
        const r2 = SimPitchEngine.simulateMatch({ ovr: 78, tactic: 'possession' }, { ovr: 72, tactic: 'counter' }, { minutes: 90, seed: 424242, recordFrames: false });
        console.log(JSON.stringify({ r1, r2 }));
        """
        out = self._run_node(script)
        r1 = out['r1']
        r2 = out['r2']
        required_keys = [
            'homeCorners', 'awayCorners',
            'homeSaves', 'awaySaves',
            'homeTackles', 'awayTackles',
            'homeInterceptions', 'awayInterceptions',
            'homeWoodwork', 'awayWoodwork',
            'homeBlocks', 'awayBlocks',
            'homeCrosses', 'awayCrosses',
            'homeThroughPasses', 'awayThroughPasses',
            'homeClearances', 'awayClearances',
        ]
        for k in required_keys:
            self.assertIn(k, r1, f"Missing key {k} in SimPitchEngine result")
            self.assertIsInstance(r1[k], int)
            self.assertGreaterEqual(r1[k], 0)
            self.assertEqual(r1[k], r2[k], f"Non-deterministic value for {k}")

    def test_build_detailed_match_stats_consistency_and_summary_html(self):
        """19項目の整合性・指定順・ポゼッションのみ2色バー・良い方丸囲み（反則/オフサイドは少ない方）を検証"""
        script = r"""
        const fs = require('fs');
        const vm = require('vm');
        const ctx = vm.createContext({
          console,
          Math,
          Number,
          String,
          Array,
          Object,
          Map,
          Set,
          Date,
          JSON,
          window: {},
          clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
          randInt: (lo, hi) => lo,
          normalizeTacticKey: (t) => t || 'possession',
          getClubShortCode: (c) => (c && c.shortCode) || 'CLB',
          getClubEmblemSvg: () => '<svg></svg>',
          getPlayerAvatarHtml: () => '<span></span>',
          getPlayerClub: () => null,
          formatMoney: (v) => `£${v}K`,
          getRatingTierInfo: () => ({ textClass: 'rat-text-high' }),
          ensureClubStartersForMatch: (c) => (c && c.players) || [],
          POS_ORDER: { GK: 0, CB: 1, CF: 10 },
          CLUB_DETAIL_FORMATION_COORDS: {},
          gameState: { clubs: [], matchHistory: [] },
        });
        ctx.window = ctx;
        const src = fs.readFileSync('./match-engine.js', 'utf8');
        vm.runInContext(src, ctx);

        const mkPlayers = (prefix) => Array.from({ length: 11 }, (_, i) => ({
          id: `${prefix}_${i}`,
          name: `${prefix.toUpperCase()} Player ${i + 1}`,
          pos: i === 0 ? 'GK' : (i <= 4 ? 'CB' : (i <= 7 ? 'CM' : 'CF')),
          primaryPosition: i === 0 ? 'GK' : (i <= 4 ? 'CB' : (i <= 7 ? 'CM' : 'CF')),
          assignedPos: i === 0 ? 'GK' : (i <= 4 ? 'CB' : (i <= 7 ? 'CM' : 'CF')),
          slotIndex: i,
          squadNumber: i + 1,
          isStarter: true,
          lastMatchRating: 7.1
        }));
        const homeClub = { id: 'c_home', name: 'ロンドン・FC', shortCode: 'LON', isPlayer: true, tactic: 'possession', formation: '4-3-3', players: mkPlayers('h') };
        const awayClub = { id: 'c_away', name: 'マンチェ・C', shortCode: 'MNC', isPlayer: false, tactic: 'counter', formation: '4-3-3', players: mkPlayers('a') };

        const rawParams = {
          homeClub,
          awayClub,
          homeScore: 2,
          awayScore: 1,
          homePossession: 60,
          homeShots: 14,
          awayShots: 8,
          homeOnTarget: 6,
          awayOnTarget: 5,
          homeXg: 1.92,
          awayXg: 0.85,
          homeBigChances: 4,
          awayBigChances: 1,
          homeWoodwork: 2,
          awayWoodwork: 0,
          homePasses: 520,
          awayPasses: 340,
          homePassAccuracy: 87,
          awayPassAccuracy: 78,
          homeThroughPasses: 5,
          awayThroughPasses: 2,
          homeCrosses: 16,
          awayCrosses: 9,
          homeCorners: 7,
          awayCorners: 3,
          homeOffsides: 3,
          awayOffsides: 1,
          homeTackles: 15,
          awayTackles: 22,
          homeInterceptions: 11,
          awayInterceptions: 9,
          homeClearances: 12,
          awayClearances: 25,
          homeBlocks: 2,
          awayBlocks: 4,
          homeFouls: 14,
          awayFouls: 9,
          yellowCardEvents: [
            { clubId: 'c_home' },
            { clubId: 'c_home' },
            { clubId: 'c_away' }
          ],
          redCardEvents: [],
          compKey: 'd1',
          week: 5
        };

        const s1 = ctx.buildDetailedMatchTeamStats(rawParams);
        const s2 = ctx.buildDetailedMatchTeamStats(rawParams);

        const md = {
          ...rawParams,
          ...s1,
          isPlayerHome: true,
          isPlayerMatch: true,
          homeScorers: [
            { minute: 12, goalType: 'openPlay', scorer: { id: 'p1', name: 'J. Vance' } },
            { minute: 78, goalType: 'counter', scorer: { id: 'p1', name: 'J. Vance' } }
          ],
          awayScorers: [
            { minute: 52, goalType: 'corner', scorer: { id: 'p2', name: 'M. Silva' } }
          ]
        };

        const html = ctx.buildMatchSummaryHtml(md);

        // club.seasonTeamStats 集計テスト（公式戦 + 二重加算防止 + プレシーズン分離）
        ctx.recordMatchTeamStatsForClubs('d1', homeClub, awayClub, md);
        ctx.recordMatchTeamStatsForClubs('d1', homeClub, awayClub, md); // 二重加算されないこと

        const preMd = {
          homeClub, awayClub,
          homeScore: 1, awayScore: 0,
          isPreseason: true,
          compKey: 'preseasonCup',
          week: 1,
          homeScorers: [{ minute: 30, goalType: 'penalty' }],
          awayScorers: []
        };
        ctx.recordMatchTeamStatsForClubs('preseasonCup', homeClub, awayClub, preMd);

        console.log(JSON.stringify({
          s1,
          s2,
          html,
          homeStatsD1: homeClub.seasonTeamStats.d1,
          homeStatsAll: homeClub.seasonTeamStats.all,
          homeStatsPre: homeClub.seasonTeamStats.preseasonCup,
          awayStatsD1: awayClub.seasonTeamStats.d1
        }));
        """
        out = self._run_node(script)
        s1 = out['s1']
        s2 = out['s2']
        html = out['html']

        # 決定論的かつ厳密整合
        self.assertEqual(s1, s2)
        self.assertEqual(s1['homePossession'] + s1['awayPossession'], 100)
        self.assertEqual(s1['homeSaves'], 5 - 1)  # 相手枠内5 - 失点1 = 4
        self.assertEqual(s1['awaySaves'], 6 - 2)  # 相手枠内6 - 失点2 = 4
        self.assertEqual(s1['homeYellowCards'], 2)
        self.assertEqual(s1['awayYellowCards'], 1)
        self.assertEqual(s1['homeRedCards'], 0)
        self.assertEqual(s1['awayRedCards'], 0)

        # 3タブ存在
        self.assertIn('data-subnav="stats"', html)
        self.assertIn('data-subnav="details"', html)
        self.assertIn('data-subnav="ratings"', html)
        self.assertIn('id="summary-tab-details"', html)
        self.assertIn('data-jump-subnav="details"', html)

        # タブ2（詳細スタッツ）の中身を抽出して検証
        m = re.search(r'id="summary-tab-details"[\s\S]*?(?=<!-- タブ3：)', html)
        self.assertIsNotNone(m, 'summary-tab-details block not found')
        details_html = m.group(0)

        # 2色比較バーはポゼッション率の1本のみ
        self.assertEqual(details_html.count('stat-compare-bar-track'), 1)

        # 指定19項目の厳密な順序検証
        labels = re.findall(r'<span class="detail-stat-label">([^<]+)</span>', details_html)
        expected_labels = [
            'ポゼッション率',
            'ゴール期待値',
            '総シュート数',
            '枠内シュート数',
            '決定機',
            'ポスト（バー）',
            'パス数（成功率）',
            'スルーパス',
            'クロス',
            'コーナー',
            'オフサイド',
            'GKセーブ',
            'タックル成功',
            'インターセプト',
            'クリア',
            'シュートブロック',
            'ファウル',
            'イエローカード',
            'レッドカード',
        ]
        self.assertEqual(labels, expected_labels)

        # 各行の丸囲み判定検証
        row_blocks = re.findall(r'<div class="detail-stat-row">[\s\S]*?</div>\s*</div>', details_html)
        self.assertEqual(len(row_blocks), 18)
        row_by_label = {}
        for rb in row_blocks:
            lm = re.search(r'<span class="detail-stat-label">([^<]+)</span>', rb)
            if lm:
                row_by_label[lm.group(1)] = rb

        # 多い方が良い項目（ホーム優位）
        self.assertIn('is-better-home', row_by_label['ゴール期待値'])
        self.assertNotIn('is-better-away', row_by_label['ゴール期待値'])
        self.assertIn('is-better-home', row_by_label['パス数（成功率）'])

        # 多い方が良い項目（アウェイ優位）
        self.assertIn('is-better-away', row_by_label['タックル成功'])
        self.assertIn('is-better-away', row_by_label['クリア'])

        # 少ない方が良い項目（アウェイが少ない → アウェイが丸囲み）
        self.assertIn('is-better-away', row_by_label['オフサイド'])
        self.assertIn('is-better-away', row_by_label['ファウル'])
        self.assertIn('is-better-away', row_by_label['イエローカード'])

        # 同値項目（GKセーブ 4 vs 4、レッドカード 0 vs 0）はどちらも囲わない
        self.assertNotIn('is-better', row_by_label['GKセーブ'])
        self.assertNotIn('is-better', row_by_label['レッドカード'])

        # club.seasonTeamStats 検証
        h_d1 = out['homeStatsD1']
        h_all = out['homeStatsAll']
        h_pre = out['homeStatsPre']
        a_d1 = out['awayStatsD1']
        self.assertEqual(h_d1['played'], 1)
        self.assertEqual(h_all['played'], 1)  # 二重加算なし＆プレシーズン混入なし
        self.assertEqual(h_pre['played'], 1)
        self.assertEqual(h_d1['home']['won'], 1)
        self.assertEqual(h_d1['home']['pts'], 3)
        self.assertEqual(h_d1['goalsByPeriod'], [1, 0, 0, 0, 0, 1])  # 12分(index 0), 78分(index 5)
        self.assertEqual(h_d1['concededByPeriod'], [0, 0, 0, 1, 0, 0])  # 52分(index 3)
        self.assertEqual(h_d1['goalTypes']['openPlay'], 1)
        self.assertEqual(h_d1['goalTypes']['counter'], 1)
        self.assertEqual(h_d1['currentWinStreak'], 1)
        self.assertEqual(h_d1['maxWinStreak'], 1)
        self.assertEqual(a_d1['away']['lost'], 1)
        self.assertEqual(a_d1['savesFor'], 4)

    def test_phase2_player_match_stats_and_inline_strip(self):
        """Phase 2: 試合個人詳細スタッツのチーム合計整合・決勝ゴール・途中出場時間・採点インライン帯を検証"""
        script = r"""
        const fs = require('fs');
        const vm = require('vm');
        const ctx = vm.createContext({
          console, Math, Number, String, Array, Object, Map, Set, Date, JSON,
          window: {},
          clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
          randInt: (lo, hi) => lo,
          normalizeTacticKey: (t) => t || 'possession',
          getClubShortCode: (c) => (c && c.shortCode) || 'CLB',
          getClubEmblemSvg: () => '<svg></svg>',
          getPlayerAvatarHtml: () => '<span></span>',
          getPlayerClub: () => null,
          formatMoney: (v) => `£${v}K`,
          getRatingTierInfo: () => ({ textClass: 'rat-text-high' }),
          ensureClubStartersForMatch: (c) => (c && c.players) || [],
          POS_ORDER: { GK: 0, CB: 1, CM: 5, CF: 10 },
          POS_ROLE_GROUP: { GK: 'GK', CB: 'DF', LB: 'DF', RB: 'DF', DM: 'MF', CM: 'MF', AM: 'MF', LW: 'FW', RW: 'FW', CF: 'FW' },
          CLUB_DETAIL_FORMATION_COORDS: {},
          gameState: { clubs: [], matchHistory: [], competitionStats: {} },
        });
        ctx.window = ctx;
        vm.runInContext(fs.readFileSync('./match-engine.js', 'utf8'), ctx);

        const posList = ['GK', 'LB', 'CB', 'CB', 'RB', 'DM', 'CM', 'AM', 'LW', 'CF', 'RW'];
        const mkSquad = (prefix) => {
          const starters = posList.map((pos, i) => ({
            id: `${prefix}_${i}`, name: `${prefix.toUpperCase()}${i}`, pos, primaryPosition: pos, assignedPos: pos,
            slotIndex: i, squadNumber: i + 1, isStarter: true, ovr: 76, height: 182, lastMatchRating: i === 9 ? 8.6 : 7.0
          }));
          const sub = {
            id: `${prefix}_sub1`, name: `${prefix.toUpperCase()}Sub`, pos: 'CF', primaryPosition: 'CF', assignedPos: 'CF',
            slotIndex: null, squadNumber: 19, isStarter: false, isBench: true, ovr: 74, height: 179, lastMatchRating: 7.2
          };
          return { starters, sub, all: starters.concat([sub]) };
        };
        const hSq = mkSquad('h');
        const aSq = mkSquad('a');
        const homeClub = { id: 'c_home', name: 'ロンドン・FC', shortCode: 'LON', isPlayer: true, tactic: 'possession', formation: '4-3-3', players: hSq.all };
        const awayClub = { id: 'c_away', name: 'マンチェ・C', shortCode: 'MNC', isPlayer: false, tactic: 'counter', formation: '4-3-3', players: aSq.all };

        const dStats = ctx.buildDetailedMatchTeamStats({
          homeClub, awayClub, homeScore: 2, awayScore: 1,
          homePossession: 58, homeShots: 14, awayShots: 9, homeOnTarget: 6, awayOnTarget: 4,
          homeXg: 1.85, awayXg: 0.92, homeTackles: 16, awayTackles: 19,
          homeClearances: 14, awayClearances: 22, homeBlocks: 3, awayBlocks: 4,
          homeFouls: 10, awayFouls: 12,
          yellowCardEvents: [{ clubId: 'c_home', player: hSq.starters[5] }],
          redCardEvents: [],
          compKey: 'd1', week: 3
        });

        const homeScorers = [
          { minute: 15, goalType: 'penalty', goalXg: 0.76, scorer: hSq.starters[9], assister: null },
          { minute: 74, goalType: 'openPlay', goalXg: 0.32, scorer: hSq.sub, assister: hSq.starters[7] }
        ];
        const awayScorers = [
          { minute: 40, goalType: 'openPlay', goalXg: 0.28, scorer: aSq.starters[9], assister: aSq.starters[8] }
        ];
        const homeSubEvents = [{ minute: 65, outPlayer: hSq.starters[8], inPlayer: hSq.sub }];

        const pms1 = ctx.buildPlayerMatchStatsForMatch({
          homeClub, awayClub,
          homeStarters: hSq.starters, awayStarters: aSq.starters,
          homeSubs: [hSq.sub], awaySubs: [],
          homeSubEvents, awaySubEvents: [],
          homeScore: 2, awayScore: 1,
          homeScorers, awayScorers,
          yellowCardEvents: [{ clubId: 'c_home', player: hSq.starters[5] }],
          redCardEvents: [],
          ratingRes: { momPlayer: hSq.starters[9] },
          dStats, compKey: 'd1', week: 3
        });
        const pms2 = ctx.buildPlayerMatchStatsForMatch({
          homeClub, awayClub,
          homeStarters: hSq.starters, awayStarters: aSq.starters,
          homeSubs: [hSq.sub], awaySubs: [],
          homeSubEvents, awaySubEvents: [],
          homeScore: 2, awayScore: 1,
          homeScorers, awayScorers,
          yellowCardEvents: [{ clubId: 'c_home', player: hSq.starters[5] }],
          redCardEvents: [],
          ratingRes: { momPlayer: hSq.starters[9] },
          dStats, compKey: 'd1', week: 3
        });

        const sumHome = (k) => hSq.all.reduce((acc, p) => acc + ((pms1[p.id] && pms1[p.id][k]) || 0), 0);
        const md = {
          ...dStats,
          homeClub, awayClub, homeScore: 2, awayScore: 1,
          isPlayerHome: true, isPlayerMatch: true,
          homeScorers, awayScorers, homeSubEvents, awaySubEvents: [],
          yellowCardEvents: [{ clubId: 'c_home', player: hSq.starters[5] }],
          redCardEvents: [],
          momPlayer: hSq.starters[9], momClub: homeClub, momRating: '8.6',
          playerMatchStats: pms1, compKey: 'd1', week: 3
        };
        const ratingsHtml = ctx.buildSummaryPlayerRatingsHtml(homeClub, awayClub, md);
        const fwStripHtml = ctx.buildSummaryPlayerMatchStripInnerHtml({
          p: hSq.starters[9], club: homeClub, pos: 'CF', played: true, pm: pms1[hSq.starters[9].id], rat: '8.6', isMom: true, pillClass: 'is-rat-elite'
        });
        const gkStripHtml = ctx.buildSummaryPlayerMatchStripInnerHtml({
          p: hSq.starters[0], club: homeClub, pos: 'GK', played: true, pm: pms1[hSq.starters[0].id], rat: '7.4', isMom: false, pillClass: 'is-rat-high'
        });

        console.log(JSON.stringify({
          deterministic: JSON.stringify(pms1) === JSON.stringify(pms2),
          dStats,
          sumShots: sumHome('sh'),
          sumSot: sumHome('sot'),
          sumTackles: sumHome('tk'),
          sumClearances: sumHome('cl'),
          sumBlocks: sumHome('bl'),
          sumFouls: sumHome('fl'),
          outMin: pms1[hSq.starters[8].id].min,
          subMin: pms1[hSq.sub.id].min,
          subMwg: pms1[hSq.sub.id].mwg,
          pkGoal: pms1[hSq.starters[9].id].pkg,
          gkSaves: pms1[hSq.starters[0].id].sv,
          gkConceded: pms1[hSq.starters[0].id].gc,
          assisterKp: pms1[hSq.starters[7].id].kp,
          cardPlayerFouls: pms1[hSq.starters[5].id].fl,
          ratingsHtml,
          fwStripHtml,
          gkStripHtml
        }));
        """
        out = self._run_node(script)
        self.assertTrue(out['deterministic'])
        self.assertEqual(out['sumShots'], out['dStats']['homeShots'])
        self.assertEqual(out['sumSot'], out['dStats']['homeOnTarget'])
        self.assertEqual(out['sumTackles'], out['dStats']['homeTackles'])
        self.assertEqual(out['sumClearances'], out['dStats']['homeClearances'])
        self.assertEqual(out['sumBlocks'], out['dStats']['homeBlocks'])
        self.assertEqual(out['sumFouls'], out['dStats']['homeFouls'])
        self.assertEqual(out['outMin'], 65)
        self.assertEqual(out['subMin'], 25)
        self.assertEqual(out['subMwg'], 1)
        self.assertEqual(out['pkGoal'], 1)
        self.assertEqual(out['gkSaves'], 3)  # 相手枠内4 - 失点1 = 3
        self.assertEqual(out['gkConceded'], 1)
        self.assertGreaterEqual(out['assisterKp'], 1)
        self.assertGreaterEqual(out['cardPlayerFouls'], 1)

        # アイコン直下ポップアップHTML検証（初期はhidden、展開HTMLに詳細ボタン・閉じるボタン・項目含む）
        self.assertIn('class="summary-player-match-popover hidden" id="summary-player-match-strip"', out['ratingsHtml'])
        self.assertIn('data-open-summary-profile="h_9"', out['fwStripHtml'])
        self.assertIn('data-close-summary-popover', out['fwStripHtml'])
        self.assertIn('シュート(枠内)', out['fwStripHtml'])
        self.assertIn('ドリブル', out['fwStripHtml'])
        self.assertIn('セーブ', out['gkStripHtml'])
        self.assertIn('ロングボール', out['gkStripHtml'])

    def test_phase2_profile_season_sheet_field_and_gk(self):
        """Phase 2: 選手プロフィール今季成績（状態ゲージ削除・GK専用/フィールド固定順・ドリブル攻撃配置・反則表記・/90・大会フィルタ）"""
        script = r"""
        const fs = require('fs');
        const vm = require('vm');
        const mainSrc = fs.readFileSync('./main.js', 'utf8');

        // 対象3関数のみ安全に抽出してサンドボックス実行
        const startIdx = mainSrc.indexOf('function resolvePlayerSeasonStatsView(');
        const endIdx = mainSrc.indexOf('function openPlayerProfileModal(');
        const sliceSrc = mainSrc.slice(startIdx, endIdx);

        const mkFieldPlayer = (id, pos, goals, apps, mins) => ({
          id, name: `Player ${id}`, pos, primaryPosition: pos,
          appearances: apps, ratedAppearances: apps, goals, assists: Math.floor(goals / 2),
          cleanSheets: pos === 'CB' ? 4 : 0, momCount: 2, totalRating: Number((apps * 7.3).toFixed(2)),
          yellowCards: 2, redCards: 0,
          seasonExtStats: {
            starts: apps - 1, subApps: 1, minutes: mins,
            shots: goals * 4 + 5, shotsOnTarget: goals * 2 + 2, xg: Number((goals * 0.85).toFixed(2)),
            matchWinningGoals: 2, pkGoals: 1, dribbles: 18,
            keyPasses: 20, xa: 3.1, passesAttempted: 420, passesCompleted: 356, crosses: 9, longBallsCompleted: 14,
            tackles: 16, interceptions: 12, clearances: 19, blocks: 5, aerialsWon: 14,
            fouls: 9, saves: 0, goalsConceded: 0, psxgFaced: 0, pkSaves: 0
          }
        });
        const mkGkPlayer = (id, apps, mins, saves, gc) => ({
          id, name: `GK ${id}`, pos: 'GK', primaryPosition: 'GK',
          appearances: apps, ratedAppearances: apps, goals: 0, assists: 0,
          cleanSheets: 5, momCount: 1, totalRating: Number((apps * 7.2).toFixed(2)),
          yellowCards: 1, redCards: 0,
          seasonExtStats: {
            starts: apps, subApps: 0, minutes: mins,
            shots: 0, shotsOnTarget: 0, xg: 0, matchWinningGoals: 0, pkGoals: 0, dribbles: 0,
            keyPasses: 0, xa: 0, passesAttempted: 300, passesCompleted: 234, crosses: 0, longBallsCompleted: 42,
            tackles: 0, interceptions: 0, clearances: 11, blocks: 0, aerialsWon: 0,
            fouls: 1, saves, goalsConceded: gc, psxgFaced: Number((gc + 2.4).toFixed(2)), pkSaves: 1
          }
        });

        const cf = mkFieldPlayer('cf1', 'CF', 10, 10, 860);
        const cb = mkFieldPlayer('cb1', 'CB', 1, 10, 900);
        const gk = mkGkPlayer('gk1', 10, 900, 34, 8);
        const peerFws = [cf, mkFieldPlayer('cf2', 'CF', 4, 10, 800), mkFieldPlayer('cf3', 'CF', 6, 10, 850), mkFieldPlayer('cf4', 'CF', 8, 10, 820), mkFieldPlayer('cf5', 'CF', 3, 10, 750)];
        const peerGks = [gk, mkGkPlayer('gk2', 10, 900, 28, 12), mkGkPlayer('gk3', 10, 900, 25, 14), mkGkPlayer('gk4', 10, 900, 31, 10), mkGkPlayer('gk5', 10, 900, 22, 16)];
        const club = { id: 'c1', division: 'd1', players: [...peerFws, cb, ...peerGks] };

        const ctx = vm.createContext({
          console, Math, Number, String, Array, Object, Set, Map,
          window: {},
          clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
          escapeCommHtml: (s) => String(s || ''),
          resolveCompetitionShortLabel: (k) => k === 'd1' ? 'ENG-D1' : (k === 'championsCup' ? 'ECT' : k.toUpperCase()),
          getRatingTierInfo: () => ({ textClass: 'rat-text-high' }),
          getPlayerRatedAppearances: (p) => p.ratedAppearances || p.appearances || 0,
          getClubDivision: () => 'd1',
          getPlayerDivision: () => 'd1',
          getLeagueClubsByDivision: () => [club],
          POS_ROLE_GROUP: { GK: 'GK', CB: 'DF', CF: 'FW', CM: 'MF' },
          gameState: {
            clubs: [club],
            competitionStats: {
              d1: {
                cf1: { id: 'cf1', pos: 'CF', apps: 8, ratedApps: 8, goals: 8, assists: 4, totalRating: 59.2, cleanSheets: 0, momCount: 2, yellowCards: 1, redCards: 0, starts: 8, subApps: 0, minutes: 720, shots: 32, shotsOnTarget: 16, xg: 6.4, matchWinningGoals: 2, pkGoals: 1, dribbles: 15, keyPasses: 16, xa: 2.4, passesAttempted: 320, passesCompleted: 270, crosses: 7, longBallsCompleted: 10, tackles: 12, interceptions: 8, clearances: 10, blocks: 3, aerialsWon: 10, fouls: 6, saves: 0, goalsConceded: 0, psxgFaced: 0, pkSaves: 0 }
              },
              championsCup: {
                cf1: { id: 'cf1', pos: 'CF', apps: 2, ratedApps: 2, goals: 2, assists: 1, totalRating: 14.0, cleanSheets: 0, momCount: 0, yellowCards: 1, redCards: 0, starts: 1, subApps: 1, minutes: 140, shots: 13, shotsOnTarget: 6, xg: 2.1, matchWinningGoals: 0, pkGoals: 0, dribbles: 3, keyPasses: 4, xa: 0.7, passesAttempted: 100, passesCompleted: 86, crosses: 2, longBallsCompleted: 4, tackles: 4, interceptions: 4, clearances: 9, blocks: 2, aerialsWon: 4, fouls: 3, saves: 0, goalsConceded: 0, psxgFaced: 0, pkSaves: 0 }
              }
            }
          }
        });
        ctx.window = ctx;
        vm.runInContext(sliceSrc, ctx);

        const cfAllHtml = ctx.buildPlayerProfileSeasonTabHtml(cf, club, { compFilter: 'all', mode: 'total' });
        const cfPer90Html = ctx.buildPlayerProfileSeasonTabHtml(cf, club, { compFilter: 'all', mode: 'per90' });
        const cfD1Html = ctx.buildPlayerProfileSeasonTabHtml(cf, club, { compFilter: 'd1', mode: 'total' });
        const cbAllHtml = ctx.buildPlayerProfileSeasonTabHtml(cb, club, { compFilter: 'all', mode: 'total' });
        const gkAllHtml = ctx.buildPlayerProfileSeasonTabHtml(gk, club, { compFilter: 'all', mode: 'total' });

        console.log(JSON.stringify({ cfAllHtml, cfPer90Html, cfD1Html, cbAllHtml, gkAllHtml }));
        """
        out = self._run_node(script)

        # 状態ゲージが含まれていないこと・アシストに青(text-cyan)が使われていないこと
        self.assertNotIn('profile-condition-gauges-bar', out['cfAllHtml'])
        self.assertNotIn('text-cyan', out['cfAllHtml'])
        self.assertNotIn('規律', out['cfAllHtml'])
        self.assertNotIn('規律', out['gkAllHtml'])

        # フィールド（CFもCBも同じ固定順: 攻撃 → パス → 守備 → 反則）
        cf_titles = re.findall(r'<span class="pstat-section-title">([^<]+)</span>', out['cfAllHtml'])
        cb_titles = re.findall(r'<span class="pstat-section-title">([^<]+)</span>', out['cbAllHtml'])
        self.assertEqual(cf_titles, ['攻撃', 'パス', '守備', '反則', '大会別内訳'])
        self.assertEqual(cb_titles, ['攻撃', 'パス', '守備', '反則'])

        # ドリブル成功は「攻撃」に含まれ、「パス」に含まれないこと
        atk_block = re.search(r'攻撃</span>[\s\S]*?(?=パス</span>)', out['cfAllHtml']).group(0)
        pass_block = re.search(r'パス</span>[\s\S]*?(?=守備</span>)', out['cfAllHtml']).group(0)
        self.assertIn('ドリブル成功', atk_block)
        self.assertNotIn('ドリブル成功', pass_block)

        # クリーンシートはDFには表示、FWには非表示
        self.assertIn('クリーンシート', out['cbAllHtml'])
        self.assertNotIn('クリーンシート', out['cfAllHtml'])

        # GK専用シート（GK → パス → 反則）
        gk_titles = re.findall(r'<span class="pstat-section-title">([^<]+)</span>', out['gkAllHtml'])
        self.assertEqual(gk_titles, ['GK', 'パス', '反則'])
        self.assertIn('セーブ率', out['gkAllHtml'])
        self.assertIn('防いだ失点 (被xG - 失点)', out['gkAllHtml'])
        self.assertIn('PKセーブ', out['gkAllHtml'])
        self.assertIn('ロングボール成功', out['gkAllHtml'])

        # パーセンタイルバー算出と /90 切替・大会フィルタ動作
        self.assertIn('同ポジション比較 (5名)', out['cfAllHtml'])
        self.assertIn('pstat-bar-fill is-high', out['cfAllHtml'])
        self.assertIn('data-season-comp-filter="d1"', out['cfAllHtml'])
        self.assertIn('data-season-comp-filter="championsCup"', out['cfAllHtml'])
        self.assertNotIn('大会別内訳', out['cfD1Html'])  # 特定大会フィルタ時は内訳表非表示
        self.assertIn('1.05', out['cfPer90Html'])  # 10G / 860分 * 90 = 1.05

    def test_phase3_tournament_stats_club_analytics_and_squad_presets(self):
        """Phase 3: 大会スタッツ(個人6領域/チーム4領域)・クラブ詳細分析・スカッド5プリセットとソートを検証"""
        with open(os.path.join(ROOT_DIR, 'index.html'), 'r', encoding='utf-8') as f:
            html = f.read()
        self.assertIn('id="team-subtab-btn-stats" role="tab" aria-selected="false">スタッツ</button>', html)
        self.assertIn('id="stats-scope-toggle"', html)
        self.assertNotIn('id="stats-domain-tabs"', html)
        self.assertIn('id="stats-per90-toggle"', html)
        self.assertIn('id="roster-preset-bar"', html)
        # 個人スタッツ表は5列のみ（副指標列なし）
        self.assertNotIn('<th class="col-num">副指標</th>', html)

        script = r"""
        const fs = require('fs');
        const vm = require('vm');
        const mainSrc = fs.readFileSync('./main.js', 'utf8');

        // 1. 大会スタッツ定義の抽出
        const s1 = mainSrc.indexOf('const _isGkPlayerPos =');
        const e1 = mainSrc.indexOf('function resolveStatsCompetitionAndRenderNav(');
        // 2. スカッドプリセット＆ソートの抽出
        const s2 = mainSrc.indexOf('let _rosterSortState =');
        const e2 = mainSrc.indexOf('function _syncSquadSortHeaderLabels(');
        // 3. クラブ詳細分析ヘルパーの抽出
        const s3 = mainSrc.indexOf('let _activeClubDetailLeaderTab =');
        const e3 = mainSrc.indexOf('function renderClubDetailTabContent(');

        const sliceSrc = mainSrc.slice(s1, e1) + '\n' + mainSrc.slice(s2, e2) + '\n' + mainSrc.slice(s3, e3);

        const mkP = (id, pos, g, a, xg, kp, tk, sv, fl) => ({
          id, name: `P_${id}`, pos, primaryPosition: pos,
          appearances: 10, ratedAppearances: 10, goals: g, assists: a,
          cleanSheets: pos === 'GK' ? 5 : 2, momCount: g > 5 ? 3 : 0,
          totalRating: 72, yellowCards: fl > 8 ? 2 : 0, redCards: 0,
          seasonExtStats: {
            starts: 10, subApps: 0, minutes: 900,
            shots: g * 3 + 4, shotsOnTarget: g * 2 + 1, xg,
            matchWinningGoals: 1, pkGoals: 0, dribbles: 12,
            keyPasses: kp, xa: Number((kp * 0.12).toFixed(2)),
            passesAttempted: 400, passesCompleted: 340, crosses: 6, longBallsCompleted: 18,
            tackles: tk, interceptions: 10, clearances: 14, blocks: 4, aerialsWon: 11,
            fouls: fl, saves: sv, goalsConceded: pos === 'GK' ? 8 : 0, psxgFaced: 10.5, pkSaves: 0
          }
        });
        const pFw = mkP('fw', 'CF', 9, 3, 7.8, 12, 6, 0, 7);
        const pMf = mkP('mf', 'CM', 2, 7, 2.1, 28, 22, 0, 11);
        const pGk = mkP('gk', 'GK', 0, 0, 0, 1, 0, 38, 1);

        const clubA = {
          id: 'c_a', name: 'ロンドン・FC', division: 'd1', isPlayer: true,
          players: [pFw, pMf, pGk],
          seasonTeamStats: {
            d1: {
              played: 10, won: 7, drawn: 2, lost: 1, gf: 20, ga: 8, cleanSheets: 5,
              home: { played: 5, won: 4, drawn: 1, lost: 0, gf: 12, ga: 3, pts: 13 },
              away: { played: 5, won: 3, drawn: 1, lost: 1, gf: 8, ga: 5, pts: 10 },
              possessionSum: 580, xgFor: 18.4, xgAgainst: 9.2,
              shotsFor: 148, shotsAgainst: 82, onTargetFor: 62, onTargetAgainst: 32,
              bigChancesFor: 28, woodworkFor: 4, passesFor: 5100, passAccSum: 860,
              throughPassesFor: 42, crossesFor: 130, cornersFor: 64, offsidesFor: 18,
              savesFor: 24, tacklesFor: 160, interceptionsFor: 110, clearancesFor: 140, blocksFor: 28,
              foulsFor: 96, yellowCards: 14, redCards: 0,
              goalsByPeriod: [2, 3, 4, 3, 5, 3],
              concededByPeriod: [1, 1, 2, 1, 2, 1],
              goalTypes: { openPlay: 10, counter: 4, crossHeader: 3, longShot: 1, corner: 1, freeKick: 0, penalty: 1, rebound: 0 }
            }
          }
        };
        const clubB = {
          id: 'c_b', name: 'マンチェ・C', division: 'd1', isPlayer: false,
          players: [],
          seasonTeamStats: {
            d1: {
              played: 10, won: 5, drawn: 2, lost: 3, gf: 14, ga: 12, cleanSheets: 2,
              possessionSum: 510, xgFor: 13.0, xgAgainst: 13.4,
              shotsFor: 110, onTargetFor: 44, passAccSum: 800
            }
          }
        };

        const ctx = vm.createContext({
          console, Math, Number, String, Array, Object, Set, Map,
          window: {},
          clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
          POS_ROLE_GROUP: { GK: 'GK', CB: 'DF', CM: 'MF', CF: 'FW' },
          getClubDivision: () => 'd1',
          getLeagueClubsByDivision: () => [clubA, clubB],
          getPlayerOverallRating: () => 80,
          getPlayerAverageRating: (p) => p.appearances > 0 ? p.totalRating / p.appearances : null,
          formatPlayerAverageRating: (p, d) => (p.totalRating / p.appearances).toFixed(d),
          formatStatsAvgRatingHtml: (r) => `<strong>${r}</strong>`,
          getRatingTierInfo: () => ({ textClass: 'rat-text-high' }),
          getPlayerRatedAppearances: (p) => p.ratedAppearances || p.appearances || 0,
          gameState: { clubs: [clubA, clubB] }
        });
        ctx.window = ctx;
        vm.runInContext(sliceSrc, ctx);
        const exported = vm.runInContext('({ PLAYER_STATS_DOMAINS, TEAM_STATS_DOMAINS, TEAM_STATS_CATEGORIES, SQUAD_STATS_PRESETS })', ctx);

        const pDomains = exported.PLAYER_STATS_DOMAINS;
        const tDomains = exported.TEAM_STATS_DOMAINS;
        const analytics = ctx.buildClubDetailStatsAnalyticsHtml({ clubObj: clubA, isEuropean: false, players: clubA.players }, 'pass');
        const gkLeader = ctx.buildClubDetailStatsAnalyticsHtml({ clubObj: clubA, isEuropean: false, players: clubA.players }, 'gk');

        // 他国クラブ＆既存セーブ(seasonTeamStats未記録)でも schedule からホーム/アウェイ別戦績＆チーム分析が出ること
        const fClub1 = { id: 'esp_1', name: 'マドリード・R', played: 2, won: 2, drawn: 0, lost: 0, gf: 5, ga: 1, pts: 6, basePower: 77 };
        const fClub2 = { id: 'esp_2', name: 'バルセロナ・C', played: 2, won: 0, drawn: 0, lost: 2, gf: 1, ga: 5, pts: 0, basePower: 75 };
        const fSched = [
          [{ homeId: 'esp_1', awayId: 'esp_2', homeScore: 3, awayScore: 0, played: true }],
          [{ homeId: 'esp_2', awayId: 'esp_1', homeScore: 1, awayScore: 2, played: true }]
        ];
        const foreignAnalytics = ctx.buildClubDetailStatsAnalyticsHtml({
          clubObj: { id: 'esp_1', name: 'マドリード・R' },
          isEuropean: true,
          players: [pFw],
          foreignLeagueMeta: { cc: 'ESP', divKey: 'd1', club: fClub1, divObj: { clubs: [fClub1, fClub2], schedule: fSched } }
        }, 'goals');

        const atkCols = ctx._buildSquadPresetColumns('attack').map(c => c.col);
        const passCols = ctx._buildSquadPresetColumns('pass').map(c => c.col);
        const defCols = ctx._buildSquadPresetColumns('defense').map(c => c.col);
        const discCols = ctx._buildSquadPresetColumns('discipline').map(c => c.col);
        const sortedByKp = ctx._sortSquadPlayersList(clubA.players, { col: 'keyPasses', dir: 'desc' }).map(p => p.id);
        const sortedBySv = ctx._sortSquadPlayersList(clubA.players, { col: 'saves', dir: 'desc' }).map(p => p.id);

        console.log(JSON.stringify({
          pDomainLabels: pDomains.map(d => d.label),
          pAttackCats: pDomains.find(d => d.key === 'attack').cats,
          pPassCats: pDomains.find(d => d.key === 'pass').cats,
          tDomainLabels: tDomains.map(d => d.label),
          teamGaAsc: Boolean(exported.TEAM_STATS_CATEGORIES.teamGa.asc),
          analytics,
          foreignAnalytics,
          gkLeaderHtml: gkLeader.leadersHtml,
          presetLabels: exported.SQUAD_STATS_PRESETS.map(p => p.label),
          atkCols, passCols, defCols, discCols,
          sortedByKp, sortedBySv
        }));
        """
        out = self._run_node(script)

        # 大会スタッツ領域・配置検証
        self.assertEqual(out['pDomainLabels'], ['主要', '攻撃', 'パス', '守備', 'GK', '反則'])
        self.assertEqual(out['tDomainLabels'], ['攻撃', 'パス', '守備', '反則'])
        self.assertIn('dribbles', out['pAttackCats'])
        self.assertNotIn('dribbles', out['pPassCats'])
        self.assertTrue(out['teamGaAsc'])

        # クラブ詳細分析検証
        a = out['analytics']
        self.assertIn('HOME', a['venueHtml'])
        self.assertIn('AWAY', a['venueHtml'])
        self.assertIn('13pt', a['venueHtml'])
        self.assertIn('58.0%', a['analyticsHtml'])
        self.assertIn('(1位)', a['analyticsHtml'])
        self.assertIn('0-15', a['periodHtml'])
        self.assertIn('76-90', a['periodHtml'])
        self.assertIn('オープン', a['patternHtml'])
        self.assertIn('カウンター', a['patternHtml'])
        self.assertIn('KP 28', a['leadersHtml'])
        self.assertIn('SV 38 / 5CS', out['gkLeaderHtml'])

        # 他国クラブ＆既存セーブからのホーム/アウェイ戦績・チーム分析補完検証
        fa = out['foreignAnalytics']
        self.assertIn('HOME', fa['venueHtml'])
        self.assertIn('AWAY', fa['venueHtml'])
        self.assertIn('3-0 (+3)', fa['venueHtml'])
        self.assertIn('2-1 (+1)', fa['venueHtml'])
        self.assertIn('(1位)', fa['analyticsHtml'])

        # スカッド5プリセットとソート検証
        self.assertEqual(out['presetLabels'], ['基本', '攻撃', 'パス', '守備・GK', '出場・反則'])
        self.assertIn('dribbles', out['atkCols'])
        self.assertNotIn('dribbles', out['passCols'])
        self.assertIn('keyPasses', out['passCols'])
        self.assertIn('saves', out['defCols'])
        self.assertIn('fouls', out['discCols'])
        self.assertEqual(out['sortedByKp'][0], 'mf')
        self.assertEqual(out['sortedBySv'][0], 'gk')

    def test_cup_euro_team_stats_and_club_detail_venue_fallbacks(self):
        """カップ戦・欧州コンペの他チームスタッツ集計およびクラブ詳細H/A戦績補完を検証"""
        comp_src = self._read('competitions.js')
        idx_src = self._read('index.html')

        # AI同士の欧州リーグフェーズ・カップ戦でもチームスタッツが記録され、セーブ時も保持されること
        self.assertIn('recordMatchTeamStatsForClubs(ek, m.homeClub, m.awayClub, euroMdPayload)', comp_src)
        self.assertIn('recordMatchTeamStatsForClubs(compType, m.homeClub, m.awayClub, leg1Payload)', comp_src)
        self.assertIn('recordMatchTeamStatsForClubs(compType, m.awayClub, m.homeClub, leg2Payload)', comp_src)
        self.assertIn('recordMatchTeamStatsForClubs(compType, m.homeClub, m.awayClub, koPayload)', comp_src)
        self.assertIn('seasonTeamStats: c.seasonTeamStats', comp_src)
        self.assertIn('style.css?v=20261227_2325', idx_src)
        self.assertIn('main.js?v=20261227_2355', idx_src)
        self.assertIn('competitions.js?v=20261227_2359', idx_src)
        self.assertIn('storage.js?v=20261227_2355', idx_src)
        self.assertIn('match-engine.js?v=20261227_2355', idx_src)
        css_src = self._read('style.css')
        # .club-detail-body が flex column の圧縮を起こさないこと（ホーム/アウェイ表の高さ0潰れ防止）
        self.assertIn('.club-detail-body {\n  display: block;', css_src.replace('\r\n', '\n'))
        self.assertIn('.cd-venue-table-wrap {\n  display: block;\n  flex-shrink: 0;', css_src.replace('\r\n', '\n'))
        self.assertIn('.pstat-comp-table-wrap {\n  flex-shrink: 0;', css_src.replace('\r\n', '\n'))

        script = r"""
        const fs = require('fs');
        const vm = require('vm');
        const mainSrc = fs.readFileSync('./main.js', 'utf8');
        const sliceBetween = (startMark, endMark) => {
          const i = mainSrc.indexOf(startMark);
          const j = mainSrc.indexOf(endMark, i);
          if (i === -1 || j === -1) throw new Error('Slice not found: ' + startMark);
          return mainSrc.slice(i, j);
        };
        const sliceSrc = [
          sliceBetween('const _isGkPlayerPos =', 'function resolveStatsCompetitionAndRenderNav('),
          sliceBetween('let _activeClubDetailLeaderTab =', 'function renderClubDetailTabContent(')
        ].join('\n');

        const cPl = { id: 'c_pl', name: 'マンチェスター・B', division: 'd1', isPlayer: true, basePower: 82, played: 2, won: 2, drawn: 0, lost: 0, gf: 4, ga: 1, pts: 6, players: [],
          // 途中記録（1試合分だけ stored がある既存セーブ想定）
          seasonTeamStats: {
            d1: { played: 1, won: 1, drawn: 0, lost: 0, gf: 2, ga: 0, cleanSheets: 1, home: { played: 1, won: 1, drawn: 0, lost: 0, gf: 2, ga: 0, pts: 3 }, away: { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, pts: 0 }, possessionSum: 60, xgFor: 1.8, xgAgainst: 0.4, shotsFor: 15, onTargetFor: 6, passAccSum: 86 },
            championsCup: { played: 1, won: 1, drawn: 0, lost: 0, gf: 2, ga: 1, cleanSheets: 0, home: { played: 1, won: 1, drawn: 0, lost: 0, gf: 2, ga: 1, pts: 3 }, away: { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, pts: 0 }, possessionSum: 56, xgFor: 1.9, xgAgainst: 1.0, shotsFor: 14, onTargetFor: 5, passAccSum: 85 }
          }
        };
        const cD1Ai = { id: 'c_ai1', name: 'ノースロンドン・R', division: 'd1', basePower: 79, played: 2, won: 1, drawn: 0, lost: 1, gf: 3, ga: 3, pts: 3, players: [] };
        const cCupReg = { id: 'reg_1', name: '地域クラブ・FC', basePower: 61, players: [] };
        const cEuro1 = { id: 'pt_01', name: 'リスボン・S', country: 'POR', basePower: 76, players: [] };
        const cEuro2 = { id: 'nl_01', name: 'アムステルダム・A', country: 'NED', basePower: 75, players: [],
          // プレイヤー戦1試合分だけ stored があるが、実際は2試合消化済み
          seasonTeamStats: {
            championsCup: { played: 1, won: 0, drawn: 0, lost: 1, gf: 1, ga: 2, cleanSheets: 0, home: { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, pts: 0 }, away: { played: 1, won: 0, drawn: 0, lost: 1, gf: 1, ga: 2, pts: 0 }, possessionSum: 44, xgFor: 1.0, xgAgainst: 1.9, shotsFor: 8, onTargetFor: 3, passAccSum: 79 }
          }
        };

        const d1BgSched = [
          [{ homeId: 'c_pl', awayId: 'c_ai1', homeScore: 2, awayScore: 0, played: true }],
          [{ homeId: 'c_ai1', awayId: 'c_pl', homeScore: 1, awayScore: 2 }] // played 欠落でもスコアありで救済
        ];

        const gameState = {
          clubs: [cPl, cD1Ai],
          d1BackgroundSchedule: d1BgSched,
          schedule: [],
          foreignLeagues: {},
          competitions: {
            nationalCup: {
              shortCode: 'N-CUP',
              rounds: {
                R64: [
                  { homeId: 'c_pl', awayId: 'c_ai1', homeClub: cPl, awayClub: cD1Ai, homeScore: 3, awayScore: 1, played: true },
                  { homeId: 'reg_1', awayId: 'c_ai1', homeClub: cCupReg, awayClub: cD1Ai, homeScore: 2, awayScore: 0, played: true }
                ],
                SF: [
                  {
                    isTwoLeg: true, homeId: 'c_pl', awayId: 'reg_1', homeClub: cPl, awayClub: cCupReg, played: true,
                    leg1: { homeId: 'c_pl', awayId: 'reg_1', homeScore: 1, awayScore: 1, played: true },
                    leg2: { homeId: 'reg_1', awayId: 'c_pl', homeScore: 0, awayScore: 2, played: true }
                  }
                ]
              }
            },
            championsCup: {
              shortCode: 'ECT',
              participants: [cPl, cEuro1, cEuro2],
              leagueSchedule: [
                [
                  { homeId: 'c_pl', awayId: 'nl_01', homeClub: cPl, awayClub: cEuro2, homeScore: 2, awayScore: 1, played: true }
                ],
                [
                  { homeId: 'pt_01', awayId: 'nl_01', homeClub: cEuro1, awayClub: cEuro2, homeScore: 3, awayScore: 0, played: true }
                ]
              ],
              playoffs: [
                {
                  isTwoLeg: true, homeId: 'nl_01', awayId: 'pt_01', homeClub: cEuro2, awayClub: cEuro1, played: true,
                  leg1: { homeId: 'nl_01', awayId: 'pt_01', homeScore: 2, awayScore: 2, played: true },
                  leg2: { homeId: 'pt_01', awayId: 'nl_01', homeScore: 1, awayScore: 0, played: true }
                }
              ],
              rounds: {}
            }
          }
        };

        const ctx = vm.createContext({
          console, Math, Number, String, Array, Object, Set, Map,
          window: {},
          clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
          POS_ROLE_GROUP: { GK: 'GK', CB: 'DF', CM: 'MF', CF: 'FW' },
          getPlayerDivision: () => 'd2', // D2所属中にD1クラブ詳細を開いたケース
          getClubDivision: () => 'd1',
          getLeagueClubsByDivision: () => [cPl, cD1Ai],
          getAllManagedLeagueClubs: () => [cPl, cD1Ai],
          getClubById: (id) => [cPl, cD1Ai].find(c => c.id === id) || null,
          getPlayerOverallRating: () => 75,
          getPlayerAverageRating: () => null,
          formatPlayerAverageRating: () => '-',
          formatStatsAvgRatingHtml: (r) => r,
          getRatingTierInfo: () => ({ textClass: '' }),
          getPlayerRatedAppearances: () => 0,
          gameState
        });
        ctx.window = ctx;
        vm.runInContext(sliceSrc, ctx);

        // 1. D2在籍時にD1クラブ詳細を開いた場合でも d1BackgroundSchedule から全2試合のH/A戦績が出ること
        const d1Analytics = ctx.buildClubDetailStatsAnalyticsHtml({ clubObj: cPl, isEuropean: false, players: [] }, 'goals');

        // 2. 5大リーグ外の欧州クラブ詳細で、欧州コンペ(ECT)からH/A戦績が出ること
        const nonTop5EuroAnalytics = ctx.buildClubDetailStatsAnalyticsHtml({ clubObj: cEuro1, isEuropean: true, players: [] }, 'goals');

        // 3. 国内カップ戦(nationalCup)のチーム別スタッツ：地域クラブ含む全3クラブが正確な試合数で集計されること
        const cupClubs = ctx._resolveStatsClubsForComp('nationalCup');
        const cupMatches = ctx._collectPlayedMatchesForComp('nationalCup');
        const cupSnaps = Object.fromEntries(cupClubs.map(c => [c.id, ctx._buildClubTeamStatsSnapshot(c, 'nationalCup', cupMatches)]));

        // 4. 欧州コンペ(championsCup)のチーム別スタッツ：AI同士の試合・2レグPO・部分記録済みクラブも全試合数が正確に集計されること
        const euroClubs = ctx._resolveStatsClubsForComp('championsCup');
        const euroMatches = ctx._collectPlayedMatchesForComp('championsCup');
        const euroSnaps = Object.fromEntries(euroClubs.map(c => [c.id, ctx._buildClubTeamStatsSnapshot(c, 'championsCup', euroMatches)]));

        console.log(JSON.stringify({ d1Analytics, nonTop5EuroAnalytics, cupSnaps, euroSnaps }));
        """
        out = self._run_node(script)

        # 1. D1バックグラウンド＆途中記録＆played欠落救済のH/A戦績検証
        self.assertIn('ホーム / アウェイ別戦績', out['d1Analytics']['venueHtml'])
        self.assertIn('2-0 (+2)', out['d1Analytics']['venueHtml'])
        self.assertIn('2-1 (+1)', out['d1Analytics']['venueHtml'])

        # 2. 5大リーグ外欧州クラブのECT H/A戦績検証（HOME 2試: 3-0, 1-0 = 4-0 (+4), AWAY 1試: 2-2 (0)）
        self.assertIn('ホーム / アウェイ別戦績（ECT）', out['nonTop5EuroAnalytics']['venueHtml'])
        self.assertIn('4-0 (+4)', out['nonTop5EuroAnalytics']['venueHtml'])
        self.assertIn('2-2 (0)', out['nonTop5EuroAnalytics']['venueHtml'])

        # 3. 国内カップ戦（一発勝負＋2レグ制＋地域クラブ）全3クラブ正確集計
        cs = out['cupSnaps']
        self.assertEqual(cs['c_pl']['played'], 3)
        self.assertEqual(cs['c_pl']['gf'], 6)
        self.assertEqual(cs['reg_1']['played'], 3)
        self.assertEqual(cs['reg_1']['gf'], 3)
        self.assertEqual(cs['c_ai1']['played'], 2)
        self.assertEqual(cs['c_ai1']['ga'], 5)

        # 4. 欧州コンペ（LP＋2レグPO＋部分記録済み他国クラブ）全3クラブ正確集計
        es = out['euroSnaps']
        self.assertEqual(es['c_pl']['played'], 1)
        self.assertEqual(es['pt_01']['played'], 3)
        self.assertEqual(es['pt_01']['gf'], 6)
        self.assertEqual(es['pt_01']['cleanSheets'], 2)
        self.assertEqual(es['nl_01']['played'], 4)  # stored.played=1 で止まらず全4試合(LP2+PO2)集計される
        self.assertEqual(es['nl_01']['gf'], 3)
        self.assertEqual(es['nl_01']['ga'], 8)

    def test_phase4_records_manager_career_and_save_compat(self):
        """Phase 4: クラブ歴代記録・個人単年拡張レコード・監督キャリア戦績・セーブ互換を検証"""
        comp_src = self._read('competitions.js')
        self.assertGreaterEqual(comp_src.count('c.seasonTeamStats = {};'), 3)

        script = r"""
        const fs = require('fs');
        const vm = require('vm');
        const mainSrc = fs.readFileSync('./main.js', 'utf8');
        const storageSrc = fs.readFileSync('./storage.js', 'utf8');
        const sliceBetween = (src, startMark, endMark) => {
          const i = src.indexOf(startMark);
          const j = src.indexOf(endMark, i);
          if (i === -1 || j === -1) throw new Error('Slice not found: ' + startMark);
          return src.slice(i, j);
        };

        const hofSlice = sliceBetween(mainSrc, 'function ensureClubHallOfFame()', 'function buildCurrentSeasonTimelinePreview(');
        const syncSlice = sliceBetween(mainSrc, 'function updateSingleSeasonRecordIfHigher(', 'function recordPlayerMilestoneEvent(');
        const compactSlice = sliceBetween(storageSrc, 'const PLAYER_SAVE_FALSE_DEFAULTS =', 'function hydrateCompactedPlayersInState(');
        const snapSlice = sliceBetween(storageSrc, 'function extractHallOfFameSnapshot(', 'function updateCareerRecordsFromCurrentState(');

        const mgr1 = { id: 'mgr_1', name: 'A. ストラテジスト', nationality: 'England', trust: 85 };
        const mgr2 = { id: 'mgr_2', name: 'B. タクティシャン', nationality: 'Spain', trust: 80 };
        const pFw = {
          id: 'p_fw', name: 'S. Striker', pos: 'CF', primaryPosition: 'CF',
          appearances: 30, ratedAppearances: 30, goals: 26, assists: 8, cleanSheets: 0, momCount: 7, totalRating: 234,
          seasonExtStats: { xg: 22.45, keyPasses: 48, tackles: 18, saves: 0 }
        };
        const pGk = {
          id: 'p_gk', name: 'G. Keeper', pos: 'GK', primaryPosition: 'GK',
          appearances: 32, ratedAppearances: 32, goals: 0, assists: 0, cleanSheets: 18, momCount: 3, totalRating: 230.4,
          seasonExtStats: { xg: 0, keyPasses: 2, tackles: 0, saves: 112 }
        };
        const pUnused = {
          id: 'p_0', name: 'U. Bench', pos: 'CB', primaryPosition: 'CB',
          appearances: 0, goals: 0, assists: 0,
          attributes: { finishing: 40, dribbling: 50, passing: 55, pace: 60, defending: 70, stamina: 72 },
          seasonExtStats: { starts: 0, minutes: 0, shots: 0, xg: 0, keyPasses: 0, tackles: 0, saves: 0 }
        };
        const club = {
          id: 'c_my', name: 'マンチェスター・B', division: 'd1', isPlayer: true,
          played: 38, won: 29, drawn: 6, lost: 3, gf: 88, ga: 24, gd: 64, pts: 93, funds: 120000,
          manager: mgr1,
          players: [pFw, pGk, pUnused],
          seasonTeamStats: {
            d1: { played: 38, cleanSheets: 19, possessionSum: 2280, xgFor: 79.5, xgAgainst: 27.2, maxWinStreak: 8, maxUnbeatenStreak: 15 }
          }
        };

        const ctx = vm.createContext({
          console, Math, Number, String, Array, Object, Set, Map,
          window: {},
          clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
          getCurrentSeasonYearStr: () => '2026-27',
          getDivisionCode: () => 'ENG-D1',
          getClubDivision: () => 'd1',
          getCountryLeagueConfig: () => ({ domesticCupCode: 'N-CUP' }),
          getPlayerOverallRating: () => 82,
          getPlayerRatedAppearances: (p) => p.ratedAppearances || p.appearances || 0,
          buildAvatarSpecSnapshot: (p) => ({ id: p.id, name: p.name, pos: p.pos }),
          getPlayerFiveAttributes: (p) => p.attributes || { finishing: 60, dribbling: 60, passing: 60, pace: 60, defending: 60, stamina: 60 },
          gameState: {
            season: 1,
            clubHallOfFame: {},
            competitions: {
              nationalCup: { winner: club }
            }
          }
        });
        ctx.window = ctx;
        vm.runInContext(hofSlice + '\n' + syncSlice + '\n' + compactSlice + '\n' + snapSlice, ctx);

        // 1. 公式戦3連勝（プレシーズン1試合は無視される）＋大勝＋入場者数記録
        ctx.recordManagerAndClubMatchRecords(club, { isPreseason: true, compKey: 'preseasonCup', homeScore: 5, awayScore: 0 }, { isHome: true, myScore: 5, oppScore: 0, userWon: true, userDraw: false });
        ctx.recordManagerAndClubMatchRecords(club, { compKey: 'd1', compLabel: 'ENG-D1', awayClub: { name: 'ロンドン・FC' }, commercialBreakdown: { totalAttendance: 54200 } }, { isHome: true, myScore: 5, oppScore: 0, userWon: true, userDraw: false });
        ctx.recordManagerAndClubMatchRecords(club, { compKey: 'nationalCup', compLabel: 'N-CUP', awayClub: { name: 'リバプール・R' } }, { isHome: false, myScore: 2, oppScore: 1, userWon: true, userDraw: false });
        ctx.recordManagerAndClubMatchRecords(club, { compKey: 'championsCup', compLabel: 'ECT', awayClub: { name: 'マドリード・R' } }, { isHome: true, myScore: 1, oppScore: 1, userWon: false, userDraw: true });

        // 2. 選手単年拡張レコード同期
        ctx.syncPlayerClubStatsToHallOfFame(club);

        // 3. シーズン終了記録（リーグ優勝＋N-CUP優勝の2冠）
        const tlEntry = ctx.recordClubSeasonTimelineEntry(club, new Array(20), 1, 'd1', 1, '2026-27', null);

        // 4. 監督交代による歴代監督履歴保存
        ctx.syncManagerToClubHistory(club, mgr1, { isCurrent: false });
        club.manager = mgr2;
        ctx.syncManagerToClubHistory(club, mgr2, { isCurrent: true });

        // 5. セーブ互換：空 seasonExtStats の圧縮と、非空 seasonExtStats の保持
        const compUnused = ctx.compactPlayerForSave(pUnused, false);
        const compFw = ctx.compactPlayerForSave(pFw, false);
        const snap = ctx.extractHallOfFameSnapshot(ctx.gameState.clubHallOfFame, club.name);

        console.log(JSON.stringify({
          ctr: ctx.gameState.clubHallOfFame.clubTeamRecords,
          ssr: ctx.gameState.clubHallOfFame.singleSeasonRecords,
          mgr1Rec: mgr1.careerRecord,
          mgrHist: ctx.gameState.clubHallOfFame.managerHistory,
          tlEntry,
          unusedHasExt: 'seasonExtStats' in compUnused,
          fwHasExt: 'seasonExtStats' in compFw,
          snapCtr: snap.clubTeamRecords
        }));
        """
        out = self._run_node(script)

        # クラブチーム記録
        ctr = out['ctr']
        self.assertEqual(ctr['maxPoints']['val'], 93)
        self.assertEqual(ctr['maxGoalsFor']['val'], 88)
        self.assertEqual(ctr['minGoalsAgainst']['val'], 24)
        self.assertEqual(ctr['maxCleanSheets']['val'], 19)
        self.assertEqual(ctr['maxWinStreak']['val'], 8)
        self.assertEqual(ctr['maxUnbeatenStreak']['val'], 15)
        self.assertEqual(ctr['biggestWin']['score'], '5-0')
        self.assertEqual(ctr['biggestWin']['opponent'], 'ロンドン・FC')
        self.assertEqual(ctr['highestAttendance']['val'], 54200)

        # 個人単年拡張レコード
        ssr = out['ssr']
        self.assertAlmostEqual(ssr['mostXg']['val'], 22.45, places=2)
        self.assertEqual(ssr['mostKeyPasses']['val'], 48)
        self.assertEqual(ssr['mostTackles']['val'], 18)
        self.assertEqual(ssr['mostSaves']['val'], 112)

        # 監督キャリア戦績（プレシーズン除外：3試合 2勝1分0敗、リーグ/カップ/欧州分別、2冠）
        mr = out['mgr1Rec']
        self.assertEqual(mr['matches'], 3)
        self.assertEqual(mr['won'], 2)
        self.assertEqual(mr['drawn'], 1)
        self.assertEqual(mr['lost'], 0)
        self.assertEqual(mr['leagueWon'], 1)
        self.assertEqual(mr['cupWon'], 1)
        self.assertEqual(mr['euroMatches'], 1)
        self.assertEqual(mr['maxWinStreak'], 2)
        self.assertEqual(mr['maxUnbeatenStreak'], 3)
        self.assertEqual(mr['seasonsManaged'], 1)
        self.assertEqual(len(mr['titles']), 2)

        # 歴代監督履歴
        self.assertEqual(len(out['mgrHist']), 2)
        self.assertFalse(out['mgrHist'][0]['isCurrent'])
        self.assertTrue(out['mgrHist'][1]['isCurrent'])

        # タイムライン拡張スナップショット
        self.assertEqual(out['tlEntry']['cleanSheets'], 19)
        self.assertEqual(out['tlEntry']['avgPossession'], 60.0)

        # セーブ互換（空 seasonExtStats 省略・非空保持・スナップショット保持）
        self.assertFalse(out['unusedHasExt'])
        self.assertTrue(out['fwHasExt'])
        self.assertEqual(out['snapCtr']['maxPoints']['val'], 93)

    def test_stats_realism_and_ui_fixes(self):
        """監査修正: 枠内率・xG・ポゼッション・他国GKセーブ一致・/90符号・テーブルCSSを検証"""
        me_src = self._read('match-engine.js')
        main_src = self._read('main.js')
        comp_src = self._read('competitions.js')
        css_src = self._read('style.css')

        # 1. 計算式是正の確認
        self.assertNotIn('0.35 + (homeStats.avgEffOvr / 250)', me_src)
        self.assertIn('normalizePitchShots', me_src)
        self.assertIn('clamp(Math.round(homePossWeight + randInt(-2, 2)), 28, 72)', me_src)
        self.assertIn('seasonExtStats: null', main_src)
        self.assertIn('const gkSaves = isGk ? Math.max(1, Math.round(2.6 + Math.random() * 2.5)) : 0;', comp_src)
        self.assertIn('e.saves = (e.saves || 0) + gkSaves;', comp_src)
        self.assertIn("def.format === 'signed2' ? `${val > 0 ? '+' : ''}${val.toFixed(2)}` : val.toFixed(2)", main_src)

        # 2. UI・CSS是正の確認
        self.assertIn("rankingTableEl.classList.toggle('is-team-mode', scope === 'team');", main_src)
        self.assertIn('.stats-ranking-table.is-team-mode', css_src)
        self.assertIn('flex-shrink: 0;\n  gap: 6px;\n  overflow-x: auto;', css_src.replace('\r\n', '\n'))
        self.assertIn('シュート / 枠内', main_src)
        self.assertNotIn('シュート (枠内)</span>', main_src)

    def test_team_and_player_shot_consistency_all_paths(self):
        """非リーグ戦dStats一本化・SimPitch正規化・得点者ID欠落エッジケース・旧セーブ再表示整合を検証"""
        me_src = self._read('match-engine.js')
        # 1. 非リーグ戦4経路で buildQuickMatchShotStats の二重生成と固定xG上書きが廃止されていること
        self.assertNotIn('const shotStats = buildQuickMatchShotStats(', me_src)
        self.assertNotIn('const euroShotStats = buildQuickMatchShotStats(', me_src)
        self.assertNotIn('const poShotStats = buildQuickMatchShotStats(', me_src)
        self.assertNotIn('const koShotStats = buildQuickMatchShotStats(', me_src)
        self.assertNotIn('homeXg: Number((homeScore * 0.75 + 0.35).toFixed(2))', me_src)
        self.assertIn('const preDetailStats = cupRatings.dStats ||', me_src)
        self.assertIn('const euroDetailStats = cupRatings.dStats ||', me_src)
        self.assertIn('const poDetailStats = poRatings.dStats ||', me_src)
        self.assertIn('const koDetailStats = cupFinalRatings.dStats ||', me_src)
        self.assertIn('if (match.week == null) match.week = weekIndex + 1;', me_src)

        # 2. 実行検証（simResultなし / 生SimPitch _simResult / 得点者ID欠落 / 旧セーブ再表示）
        script = r"""
        const fs = require('fs');
        const vm = require('vm');
        const ctx = vm.createContext({
          console, Math, Number, String, Array, Object, Map, Set, Date, JSON,
          window: {},
          clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
          randInt: (lo, hi) => lo,
          normalizeTacticKey: (t) => t || 'possession',
          getClubShortCode: (c) => (c && c.shortCode) || 'CLB',
          getClubEmblemSvg: () => '<svg></svg>',
          getPlayerAvatarHtml: () => '<span></span>',
          getPlayerClub: () => null,
          formatMoney: (v) => `£${v}K`,
          getRatingTierInfo: () => ({ textClass: 'rat-text-high' }),
          ensureClubStartersForMatch: (c) => (c && c.players) ? c.players.slice(0, 11) : [],
          executeAutoSubstitutions: () => ({ subsIn: [], subEvents: [] }),
          generateMatchScorers: (club, score) => {
            const out = [];
            for (let i = 0; i < score; i++) {
              const p = club.players[10 - (i % 4)];
              out.push({ minute: 15 + i * 18, goalType: 'openPlay', scorer: p, goalXg: 0.25 });
            }
            return out;
          },
          calculateAndRecordMatchRatings: (hc, ac, hs, as, hSubs, aSubs) => ({
            momPlayer: hc.players[10],
            momClub: hc,
            momRating: '7.8',
            ratingsById: {}
          }),
          recordCompetitionPlayerMatchStats: () => {},
          ensurePlayerExtStats: (p) => { if (!p.seasonExtStats) p.seasonExtStats = {}; return p.seasonExtStats; },
          _applyPlayerMatchStatToBucket: () => {},
          POS_ORDER: { GK: 0, CB: 1, CM: 5, CF: 10 },
          POS_ROLE_GROUP: { GK: 'GK', CB: 'DF', LB: 'DF', RB: 'DF', CM: 'MF', DM: 'MF', AM: 'MF', CF: 'FW', ST: 'FW', LW: 'FW', RW: 'FW' },
          getPlayerOverallRating: (p) => (p && p.ovr) || 74,
          getPositionFitInfo: () => ({ type: 'main', factor: 1.0 }),
          getEffectivePlayerRatingForSlot: (p) => (p && p.ovr) || 74,
          getPlayerAttackEval: (p) => (p && p.ovr) || 74,
          getPlayerDefenseEval: (p) => (p && p.ovr) || 74,
          CLUB_DETAIL_FORMATION_COORDS: {},
          gameState: { clubs: [], matchHistory: [] },
        });
        ctx.window = ctx;
        vm.runInContext(fs.readFileSync('./match-engine.js', 'utf8'), ctx);

        const mkPlayers = (prefix) => Array.from({ length: 14 }, (_, i) => ({
          id: `${prefix}_${i}`,
          name: `${prefix.toUpperCase()} Player ${i + 1}`,
          pos: i === 0 ? 'GK' : (i <= 4 ? 'CB' : (i <= 7 ? 'CM' : 'CF')),
          primaryPosition: i === 0 ? 'GK' : (i <= 4 ? 'CB' : (i <= 7 ? 'CM' : 'CF')),
          assignedPos: i === 0 ? 'GK' : (i <= 4 ? 'CB' : (i <= 7 ? 'CM' : 'CF')),
          slotIndex: i,
          squadNumber: i + 1,
          isStarter: i < 11,
          isBench: i >= 11,
          ovr: 74,
          lastMatchRating: 7.0
        }));
        const sumSide = (club, pmMap, key) => club.players.reduce((s, p) => s + ((pmMap[p.id] && pmMap[p.id][key]) || 0), 0);

        // A. カップ戦 simResult なし
        const h1 = { id: 'c_h1', name: 'ロンドン・FC', shortCode: 'LON', isPlayer: true, tactic: 'possession', players: mkPlayers('h1') };
        const a1 = { id: 'c_a1', name: 'マンチェ・C', shortCode: 'MNC', isPlayer: false, tactic: 'counter', players: mkPlayers('a1') };
        const resPlain = ctx.simulateAndRecordQuickMatchPlayerStats('nationalCup', h1, a1, 2, 1, { recordOfficial: true, week: 'R16' });

        // B. カップ戦 生 SimPitchEngine _simResult（高シュート数）
        const h2 = { id: 'c_h2', name: 'リバプ・R', shortCode: 'LIV', isPlayer: true, tactic: 'gegenpress', players: mkPlayers('h2') };
        const a2 = { id: 'c_a2', name: 'チェルシ・B', shortCode: 'CHE', isPlayer: false, tactic: 'parkthebus', players: mkPlayers('a2') };
        const rawSim = { homeShots: 48, awayShots: 37, homeOnTarget: 29, awayOnTarget: 19, homePossession: 63, homeCorners: 18, awayCorners: 12 };
        const resSim = ctx.simulateAndRecordQuickMatchPlayerStats('championsCup', h2, a2, 3, 1, { recordOfficial: true, week: 4, simResult: rawSim });

        // C. 得点者ID欠落エッジケース
        const h3 = { id: 'c_h3', name: 'ブライ・S', shortCode: 'BRI', players: mkPlayers('h3') };
        const a3 = { id: 'c_a3', name: 'アスト・V', shortCode: 'AVL', players: mkPlayers('a3') };
        const d3 = {
          homeShots: 11, awayShots: 7, homeOnTarget: 5, awayOnTarget: 3,
          homeXg: 1.5, awayXg: 0.7, homePasses: 420, awayPasses: 310,
          homePassAccuracy: 82, awayPassAccuracy: 76, homeCrosses: 8, awayCrosses: 5,
          homeThroughPasses: 2, awayThroughPasses: 1, homeSaves: 2, awaySaves: 3,
          homeTackles: 12, awayTackles: 15, homeInterceptions: 8, awayInterceptions: 9,
          homeClearances: 10, awayClearances: 14, homeBlocks: 2, awayBlocks: 3,
          homeFouls: 9, awayFouls: 11
        };
        const pmMissing = ctx.buildPlayerMatchStatsForMatch({
          homeClub: h3, awayClub: a3,
          homeStarters: h3.players.slice(0, 11), awayStarters: a3.players.slice(0, 11),
          homeScore: 2, awayScore: 1,
          homeScorers: [
            { minute: 20, goalType: 'openPlay', scorer: h3.players[10], goalXg: 0.3 },
            { minute: 65, goalType: 'openPlay', scorer: { id: 'ghost_id', name: 'Ghost' }, goalXg: 0.3 }
          ],
          awayScorers: [{ minute: 40, goalType: 'openPlay', scorer: a3.players[10], goalXg: 0.25 }],
          dStats: d3, compKey: 'd1', week: 2
        });

        // D. 旧セーブ再表示（playerMatchStats なし）
        const h4 = { id: 'c_h4', name: 'ニューカ・W', shortCode: 'NEW', isPlayer: true, formation: '4-3-3', players: mkPlayers('h4') };
        const a4 = { id: 'c_a4', name: 'リーズ・U', shortCode: 'LEE', isPlayer: false, formation: '4-3-3', players: mkPlayers('a4') };
        const oldMd = {
          week: 7, compKey: 'd1', homeScore: 1, awayScore: 0,
          homeShots: 13, awayShots: 6, homeOnTarget: 4, awayOnTarget: 2,
          homePossession: 58, awayPossession: 42, homeXg: 1.42, awayXg: 0.55,
          homeScorers: [{ minute: 55, goalType: 'openPlay', scorer: h4.players[10], goalXg: 0.35 }],
          awayScorers: []
        };
        let capturedOldDStats = null;
        let capturedOldPm = null;
        const origBuildPm = ctx.buildPlayerMatchStatsForMatch;
        ctx.buildPlayerMatchStatsForMatch = (args) => {
          capturedOldDStats = args && args.dStats ? args.dStats : null;
          capturedOldPm = origBuildPm(args);
          return capturedOldPm;
        };
        const ratingsHtml = ctx.buildSummaryPlayerRatingsHtml(h4, a4, oldMd);
        ctx.buildPlayerMatchStatsForMatch = origBuildPm;

        console.log(JSON.stringify({
          plain: {
            dStats: resPlain.dStats,
            hSh: sumSide(h1, resPlain.playerMatchStats, 'sh'),
            aSh: sumSide(a1, resPlain.playerMatchStats, 'sh'),
            hSot: sumSide(h1, resPlain.playerMatchStats, 'sot'),
            aSot: sumSide(a1, resPlain.playerMatchStats, 'sot'),
          },
          sim: {
            dStats: resSim.dStats,
            hSh: sumSide(h2, resSim.playerMatchStats, 'sh'),
            aSh: sumSide(a2, resSim.playerMatchStats, 'sh'),
            hSot: sumSide(h2, resSim.playerMatchStats, 'sot'),
            aSot: sumSide(a2, resSim.playerMatchStats, 'sot'),
          },
          missing: {
            dStats: d3,
            hSh: sumSide(h3, pmMissing, 'sh'),
            aSh: sumSide(a3, pmMissing, 'sh'),
            hSot: sumSide(h3, pmMissing, 'sot'),
            aSot: sumSide(a3, pmMissing, 'sot'),
          },
          oldSave: {
            dStats: capturedOldDStats,
            hSh: capturedOldPm ? sumSide(h4, capturedOldPm, 'sh') : -1,
            aSh: capturedOldPm ? sumSide(a4, capturedOldPm, 'sh') : -1,
            hSot: capturedOldPm ? sumSide(h4, capturedOldPm, 'sot') : -1,
            aSot: capturedOldPm ? sumSide(a4, capturedOldPm, 'sot') : -1,
          },
          htmlHasStrip: ratingsHtml.length > 0 && Boolean(ratingsHtml.includes('summary-board-node')),
        }));
        """
        out = self._run_node(script)
        for label in ('plain', 'sim', 'missing'):
            row = out[label]
            self.assertEqual(row['hSh'], row['dStats']['homeShots'], f"{label} home shots mismatch")
            self.assertEqual(row['aSh'], row['dStats']['awayShots'], f"{label} away shots mismatch")
            self.assertEqual(row['hSot'], row['dStats']['homeOnTarget'], f"{label} home sot mismatch")
            self.assertEqual(row['aSot'], row['dStats']['awayOnTarget'], f"{label} away sot mismatch")
        self.assertLessEqual(out['sim']['dStats']['homeShots'], 26)
        self.assertLessEqual(out['sim']['dStats']['awayShots'], 26)
        self.assertEqual(out['oldSave']['hSh'], 13)
        self.assertEqual(out['oldSave']['aSh'], 6)
        self.assertEqual(out['oldSave']['hSot'], 4)
        self.assertEqual(out['oldSave']['aSot'], 2)
        self.assertTrue(out['htmlHasStrip'])

    def test_other_team_stats_persistence_labels_and_foreign_cups(self):
        """他チーム選手のseasonExtStats保存・competitionStats保持・他国大会ラベル・他国カップ集計・クラブ詳細選手マージを検証"""
        storage_src = self._read('storage.js')
        me_src = self._read('match-engine.js')
        comp_src = self._read('competitions.js')
        main_src = self._read('main.js')

        # 1. storage.js: compressHistでseasonExtStatsを削除しない / appsキーで保持 / ロード時自動復元あり
        compress_block = storage_src.split('if (compressHist) {', 1)[1].split('}', 1)[0]
        self.assertNotIn('delete rest.seasonExtStats;', compress_block)
        self.assertIn('(st.appearances || st.apps || 0) > 0', storage_src)
        self.assertIn('const restoreExtIfMissing = (p) => {', storage_src)
        self.assertIn("if (!ck || ck === 'preseasonCup'", storage_src)

        # 2. competitions.js: 他国カップ戦でもcompKeyを_syncForeignClubMatchPlayerStatsへ渡す
        self.assertIn("_syncForeignClubMatchPlayerStats(m.homeClub, res.homeScore, res.awayScore, isHomeWin, isDraw, pIndex, resolvedCompKey);", comp_src)
        self.assertIn("_syncForeignClubMatchPlayerStats(m.awayClub, res.awayScore, res.homeScore, isAwayWin, isDraw, pIndex, resolvedCompKey);", comp_src)
        self.assertIn("_advanceForeignCupForDay(entry.cup, dayIndex, false, sharedPlayerIndex, `foreign:${cc}:cup`);", comp_src)
        self.assertIn("_advanceForeignCupForDay(entry.leagueCup, dayIndex, false, sharedPlayerIndex, `foreign:${cc}:lcup`);", comp_src)

        # 3. main.js: 全公式戦表示のcompRowsフォールバック、他国クラブ詳細のc.playersマージ＆-D2表記
        self.assertIn("const fDivKey = String(euroDef._foreignDivKey || euroDef.division || 'd1').toUpperCase();", main_src)
        self.assertIn('const leagueLabel = `${countryCode}-${/^D[1-4]$/.test(fDivKey) ? fDivKey : \'D1\'}`;', main_src)
        self.assertIn('getEuropeanCompetitionClubsWithPlayers', main_src)
        self.assertIn('xa: aggXa,', main_src)

        # 4. Node実行検証：resolveCompetitionShortLabel の他国キー変換 & compactPlayerForSave の seasonExtStats 保持
        script = r"""
        const fs = require('fs');
        const vm = require('vm');
        const ctx = vm.createContext({
          console, Math, Number, String, Array, Object, Map, Set, Date, JSON,
          window: {},
          clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
          getDivisionCode: (dk) => `ENG-${String(dk || 'd1').toUpperCase()}`,
          getCountryLeagueConfig: (cc) => {
            if (cc === 'ESP') return { domesticCupCode: 'S-CUP' };
            if (cc === 'ITA') return { domesticCupCode: 'I-CUP' };
            return null;
          },
          gameState: { clubs: [], matchHistory: [] },
        });
        ctx.window = ctx;
        vm.runInContext(fs.readFileSync('./match-engine.js', 'utf8'), ctx);

        const labels = {
          espD1: ctx.resolveCompetitionShortLabel('foreign:ESP:d1'),
          itaD2: ctx.resolveCompetitionShortLabel('foreign:ITA:d2'),
          espCup: ctx.resolveCompetitionShortLabel('foreign:ESP:cup'),
          fraLcup: ctx.resolveCompetitionShortLabel('foreign:FRA:lcup'),
          gerCup: ctx.resolveCompetitionShortLabel('foreign:GER:cup'),
          engD1: ctx.resolveCompetitionShortLabel('d1'),
        };

        const stSrc = fs.readFileSync('./storage.js', 'utf8');
        const mFn = stSrc.match(/const PLAYER_SAVE_FALSE_DEFAULTS[\s\S]*?function compactPlayerForSave[\s\S]*?\n\}/);
        const stCtx = vm.createContext({
          console, Math, Number, String, Array, Object, Set, Map,
          getPlayerFiveAttributes: () => ({ finishing: 70, dribbling: 70, passing: 70, pace: 70, defending: 70, stamina: 70 }),
        });
        const arraysEq = 'function arraysEqualShallow(a,b){return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>v===b[i]);}';
        const helpers = 'function isPlainEmptyTriStat(){return false;} function isDefaultContractClauses(){return false;}';
        vm.runInContext(arraysEq + '\n' + helpers + '\n' + mFn[0], stCtx);
        const cpuWithExt = stCtx.compactPlayerForSave({
          id: 'p1', name: 'A', pos: 'CM', ovr: 78,
          seasonExtStats: { minutes: 450, starts: 5, shots: 8, xg: 1.12 }
        }, true);
        const cpuEmptyExt = stCtx.compactPlayerForSave({
          id: 'p2', name: 'B', pos: 'CB', ovr: 72,
          seasonExtStats: { minutes: 0, starts: 0, shots: 0, xg: 0 }
        }, true);

        console.log(JSON.stringify({
          labels,
          keptExt: cpuWithExt.seasonExtStats || null,
          droppedEmptyExt: !('seasonExtStats' in cpuEmptyExt)
        }));
        """
        out = self._run_node(script)
        self.assertEqual(out['labels'], {
            'espD1': 'ESP-D1',
            'itaD2': 'ITA-D2',
            'espCup': 'S-CUP',
            'fraLcup': 'L-CUP',
            'gerCup': 'G-CUP',
            'engD1': 'ENG-D1',
        })
        self.assertEqual(out['keptExt'], {'minutes': 450, 'starts': 5, 'shots': 8, 'xg': 1.12})
        self.assertTrue(out['droppedEmptyExt'])

    def test_lower_division_no_data_ui_and_foreign_promotion_fill(self):
        """ENG 3・4部のクラブ詳細オープン・未登録クラブの『情報なし』表示・他国1部昇格クラブの自動選手補充を検証"""
        main_src = self._read('main.js')
        models_src = self._read('models.js')
        comp_src = self._read('competitions.js')
        storage_src = self._read('storage.js')
        idx_src = self._read('index.html')

        self.assertIn('const allDomestic = typeof getAllEnglishLeagueClubs === \'function\'', main_src)
        self.assertIn('hasSquadData: players.length > 0,', main_src)
        self.assertIn('<span>登録 <strong class="text-muted">情報なし</strong></span>', main_src)
        self.assertIn('<div class="cd-flat-row text-muted" style="font-size:12px;">情報なし</div>', main_src)
        self.assertIn('function generateEuropeanTransferList(existingUsedNames = null, scoutingLv = 1, options = null)', models_src)
        self.assertIn('if (isSeasonRefresh && !isPre && !onlyMissingClubs)', models_src)
        self.assertIn('if (!(onlyMissingClubs && clubPlayers.length > 0) && clubPlayers.length < targetSize)', models_src)
        self.assertIn('generateEuropeanTransferList(null, 1, { onlyMissingClubs: true });', comp_src)
        self.assertIn('generateEuropeanTransferList(null, 1, { onlyMissingClubs: true });', storage_src)
        self.assertIn('models.js?v=20261227_2345', idx_src)

    def test_audit_fixes_ai_dstats_autoleg1_foreign_cards_and_minutes(self):
        """AI戦dStats一本化・2レグ第1戦自動消化の個人スタッツ記録・他国カード/MOM/合計一致・圧縮保持・欧州履歴・/90係数統一を検証"""
        comp_src = self._read('competitions.js')
        me_src = self._read('match-engine.js')
        storage_src = self._read('storage.js')
        main_src = self._read('main.js')

        # 1. AI戦（下部リーグ・欧州LP・カップ2レグ・一発勝負）で dStats を展開
        self.assertIn('...((quickStatRes && quickStatRes.dStats) || {}),', comp_src)
        self.assertIn('...((euroQuickRes && euroQuickRes.dStats) || {}),', comp_src)
        self.assertIn('...((leg1StatRes && leg1StatRes.dStats) || {}),', comp_src)
        self.assertIn('...((leg2StatRes && leg2StatRes.dStats) || {}),', comp_src)
        self.assertIn('...((koStatRes && koStatRes.dStats) || {}),', comp_src)

        # 2. プレイヤー2レグ第1戦の自動消化で個人スタッツも記録
        self.assertEqual(me_src.count('const autoLeg1Stats = simulateAndRecordQuickMatchPlayerStats('), 2)
        self.assertIn("week: 'PO_L1',", me_src)
        self.assertIn('week: `${roundKey}_L1`,', me_src)

        # 3. 他国リーグ：カード/MOM加算とフルスカッド時のチーム/個人合計渡し
        self.assertIn('function _awardForeignMatchMom(hAgg, aAgg, compKey = null)', comp_src)
        self.assertIn('_awardForeignMatchMom(hAgg, aAgg, compKey);', comp_src)
        self.assertIn('_awardForeignMatchMom(hCupAgg, aCupAgg, resolvedCompKey);', comp_src)
        self.assertIn('function _reconcileForeignSideSavesAndBlocks(agg, expectedSaves, expectedBlocks)', comp_src)
        self.assertIn('e.yellowCards = (e.yellowCards || 0) + pYc;', comp_src)
        self.assertIn('e.redCards = (e.redCards || 0) + pRc;', comp_src)
        self.assertIn('homeShots: Math.max(res.homeScore, hAgg.shots),', comp_src)
        self.assertIn('awayShots: Math.max(res.awayScore, aAgg.shots),', comp_src)

        # 4. storage.js compressHist が移籍内訳・直近評価点を消さない
        compress_block = storage_src.split('if (compressHist) {', 1)[1].split('}', 1)[0]
        self.assertNotIn('delete rest.seasonClubStints;', compress_block)
        self.assertNotIn('delete rest.seasonPlayedClubs;', compress_block)
        self.assertNotIn('delete rest.lastMatchRating;', compress_block)

        # 5. main.js 欧州選手の履歴：44試合上限廃止・cleanSheets保存・推定MOM廃止
        self.assertNotIn('const histApps = Math.min(44, ep.appearances || 0);', main_src)
        self.assertIn('cleanSheets: ep.cleanSheets || 0,', main_src)
        self.assertIn('const epMom = ep.momCount || 0;', main_src)

        # 6. /90 分母フォールバック係数が starts*84 + subApps*24 / apps*84 で統一されていること
        self.assertIn('if (starts > 0 || subApps > 0) return starts * 84 + subApps * 24;', main_src)
        self.assertIn('return apps * 84;', main_src)


if __name__ == '__main__':
    unittest.main()
