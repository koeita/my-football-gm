#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""GM就任ストーリー（5出自×6クラブシナリオ）・プロローグ・記者会見・連動ロジックのユニットテスト"""

import json
import os
import re
import subprocess
import unittest

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class TestGmStoryOnboarding(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(os.path.join(ROOT_DIR, 'index.html'), encoding='utf-8') as f:
            cls.html = f.read()
        with open(os.path.join(ROOT_DIR, 'style.css'), encoding='utf-8') as f:
            cls.css = f.read()
        with open(os.path.join(ROOT_DIR, 'main.js'), encoding='utf-8') as f:
            cls.main_js = f.read()
        with open(os.path.join(ROOT_DIR, 'storage.js'), encoding='utf-8') as f:
            cls.storage_js = f.read()

    def test_1_all_30_story_combinations_and_27_press_outcomes(self):
        """5出自×6クラブシナリオの全30パターンと記者会見27通りが欠落・未置換・禁止語なしで生成されること"""
        script = r"""
const story = require('./gm_story_data.js');
const bgs = story.GM_BACKGROUNDS.map(b => b.id);
const scs = Object.keys(story.CLUB_SCENARIOS);
const forbidden = ['プレミアリーグ', 'チャンピオンズリーグ', 'ヨーロッパリーグ', '★', '☆', '⚽', '💰', '✨', '🎮'];
const issues = [];

if (bgs.length !== 5) issues.push('bg count != 5');
if (scs.length !== 7) issues.push('scenario count != 7');
if (story.resolveClubScenarioId(null, 'd2', 'title_ucl') !== 'lower_relegation_rebound') issues.push('d2 title_ucl mapping mismatch');
if (story.resolveClubScenarioId(null, 'd2', 'euro_race') !== 'lower_promotion_push') issues.push('d2 euro_race mapping mismatch');
if (story.resolveClubScenarioId(null, 'd2', 'mid_table') !== 'lower_grassroots_rebuild') issues.push('d2 mid_table mapping mismatch');

let matrixCount = 0;
for (const bg of bgs) {
  for (const sc of scs) {
    matrixCount++;
    const data = story.buildGmPrologueData({
      backgroundId: bg,
      clubScenarioId: sc,
      clubName: 'マンチェスター B',
      gmName: 'L. Vance',
      divCode: 'ENG-D1',
      targetLabel: '1位以内',
      aceName: 'R. Barbosa',
      fundsText: '£298.0M'
    });
    const texts = [
      data.pairTitle, data.hookSummary,
      data.pages[0].body, data.pages[1].body, data.pages[2].body,
      data.boardLetterBody, data.newsAngle, data.snsFanPos, data.snsFanCrit
    ];
    for (const t of texts) {
      if (!t || typeof t !== 'string' || t.trim().length < 8) {
        issues.push(`empty text for ${bg}/${sc}`);
      }
      if (/\{\w+\}/.test(t)) {
        issues.push(`unreplaced placeholder in ${bg}/${sc}: ${t}`);
      }
      for (const fw of forbidden) {
        if (t.includes(fw)) issues.push(`forbidden word ${fw} in ${bg}/${sc}`);
      }
    }
  }
}

const tOpts = ['win_now', 'youth_project', 'financial_discipline'];
const mOpts = ['trust_manager', 'collaborate', 'results_first'];
const gOpts = ['ambitious', 'realistic', 'foundation'];
let pressCount = 0;
for (const a of tOpts) {
  for (const b of mOpts) {
    for (const c of gOpts) {
      pressCount++;
      const out = story.buildPressConferenceOutcome(
        { pledgeTransfer: a, pledgeManager: b, pledgeTarget: c },
        { backgroundId: 'data_analyst', clubName: 'マンチェスター B', gmName: 'L. Vance', divCode: 'ENG-D1', targetLabel: '4位以内' }
      );
      if (!out.pressHeadline || !out.pressBody || out.pledgeLabels.length !== 3 || out.snsComments.length < 2) {
        issues.push(`invalid press outcome for ${a}/${b}/${c}`);
      }
      if (/\{\w+\}/.test(out.pressHeadline) || /\{\w+\}/.test(out.pressBody)) {
        issues.push(`unreplaced press placeholder for ${a}/${b}/${c}`);
      }
    }
  }
}

const legacyFallback = story.normalizeGmProfile(null);
if (legacyFallback.backgroundId !== 'club_insider' || !legacyFallback.pressConference.completed) {
  issues.push('legacy fallback failed');
}

const evalOk = story.evaluateSeasonPledgeResult(
  { backgroundId: 'data_analyst', pressConference: { completed: true, pledgeTransfer: 'youth_project', pledgeTarget: 'ambitious' } },
  { youthPromotedCount: 1, beatLeagueTarget: true, metLeagueTarget: true, boardConfidence: 80 }
);
if (evalOk.achievedCount !== 2 || evalOk.boardDelta <= 0) {
  issues.push('pledge eval achieved case failed');
}

const evalFail = story.evaluateSeasonPledgeResult(
  { backgroundId: 'club_legend', pressConference: { completed: true, pledgeTransfer: 'financial_discipline', pledgeTarget: 'ambitious' } },
  { isFinanciallyHealthy: false, beatLeagueTarget: false, metLeagueTarget: false, boardConfidence: 50 }
);
if (evalFail.achievedCount !== 0 || evalFail.boardDelta >= 0) {
  issues.push('pledge eval failed case mismatch');
}

console.log(JSON.stringify({ matrixCount, pressCount, issues }));
"""
        res = subprocess.run(['node', '-e', script], cwd=ROOT_DIR, capture_output=True, text=True, encoding='utf-8', check=True)
        payload = json.loads(res.stdout.strip())
        self.assertEqual(payload['matrixCount'], 35)
        self.assertEqual(payload['pressCount'], 27)
        self.assertEqual(payload['issues'], [], f"Story data issues: {payload['issues']}")

    def test_2_dom_css_and_storage_wiring(self):
        """HTML・CSS・storage.js・main.js・gm-press-3d.js に全画面シアターと3D会見・セーブ互換が正しく統合されていること"""
        self.assertIn('gm_story_data.js', self.html)
        self.assertIn('gm-press-3d.js', self.html)
        self.assertIn('id="intro-modal-overlay"', self.html)
        self.assertIn('intro-fullscreen-overlay', self.html)
        self.assertIn('id="intro-fs-bg"', self.html)
        self.assertIn('id="gm-onboarding-modal"', self.html)
        self.assertIn('id="gm-onb-press-3d-mount"', self.html)
        self.assertIn('id="gm-onb-ambient-canvas"', self.html)
        self.assertNotIn('id="btn-gm-onboarding-skip"', self.html)
        self.assertNotIn('id="btn-gm-onboarding-prev"', self.html)
        self.assertIn('id="btn-gm-onboarding-next"', self.html)
        self.assertIn('#gm-onboarding-modal.gm-cinema-overlay', self.css)
        self.assertIn('#intro-modal-overlay.intro-fullscreen-overlay', self.css)
        self.assertEqual(self.css.count('{'), self.css.count('}'))
        self.assertIn('gmProfile:', self.storage_js)
        self.assertIn('normalizeGmProfile', self.storage_js)
        self.assertIn('openGmOnboardingModal', self.main_js)
        self.assertIn('_startGmTextStream', self.main_js)
        self.assertIn('GmPress3D', self.main_js)
        self.assertIn('evaluateSeasonPledgeResult', self.main_js)
        self.assertTrue(os.path.exists(os.path.join(ROOT_DIR, 'gm-press-3d.js')))
        self.assertTrue(os.path.exists(os.path.join(ROOT_DIR, 'gm-cinema-events.js')))
        self.assertTrue(os.path.exists(os.path.join(ROOT_DIR, 'assets', 'images', 'ui', 'prologue_morning_press.webp')))
        self.assertIn('gm-cinema-events.js', self.html)
        self.assertIn('id="gm-cinema-event-modal"', self.html)
        self.assertIn('id="gm-ce-press-3d-mount"', self.html)
        self.assertIn('gmShortTermPledge', self.storage_js)
        self.assertIn('GmCinemaEvents.openPress3D', self.main_js)
        self.assertIn('GmCinemaEvents.openSeasonEpilogue', self.main_js)
        self.assertIn('GmCinemaEvents.openTransferAppointmentCinema', self.main_js)
        self.assertIn('GmCinemaEvents.openSigningCinema', self.main_js)
        self.assertIn('GmCinemaEvents.maybeTriggerBoardCrisisSummit', self.main_js)
        self.assertIn('GmCinemaEvents.recordMatchForShortTermPledge', self.main_js)


if __name__ == '__main__':
    unittest.main()
