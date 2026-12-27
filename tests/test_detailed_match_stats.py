import json
import os
import re
import subprocess
import unittest

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class TestDetailedMatchStatsPhase1(unittest.TestCase):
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


if __name__ == '__main__':
    unittest.main()
