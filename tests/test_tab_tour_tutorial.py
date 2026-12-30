#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""各タブ案内チュートリアル（直接開始・12ステップ実要素スポットライト・監督・コーチ選任案内合流・設定再表示）のユニットテスト"""

import json
import re
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class TestTabTourTutorial(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = (ROOT / 'index.html').read_text(encoding='utf-8')
        cls.css = (ROOT / 'style.css').read_text(encoding='utf-8')
        cls.main_js = (ROOT / 'main.js').read_text(encoding='utf-8')
        cls.storage_js = (ROOT / 'storage.js').read_text(encoding='utf-8')
        cls.sec_js = (ROOT / 'secretary-dialogue.js').read_text(encoding='utf-8')
        cls.sec_json = json.loads((ROOT / 'assets/dialogue/secretary.json').read_text(encoding='utf-8'))

    def test_1_html_and_css_wiring_and_design_compliance(self):
        """HTML・CSSに12ステップツアー要素・上下回避クラス・設定再表示行があり、DESIGN.md 禁止規約を守っていること"""
        for needle in [
            'id="tab-tour-overlay"',
            'id="tab-tour-spotlight"',
            'id="tab-tour-card"',
            'id="tab-tour-section"',
            'id="tab-tour-title"',
            'id="tab-tour-progress"',
            'id="tab-tour-subtabs"',
            'id="tab-tour-avatar"',
            'id="tab-tour-text"',
            'id="btn-tab-tour-skip"',
            'id="btn-tab-tour-prev"',
            'id="btn-tab-tour-next"',
            'id="btn-open-tab-tour"',
        ]:
            self.assertIn(needle, self.html, f'Missing HTML element: {needle}')

        for css_sel in [
            '.tab-tour-overlay',
            '.tab-tour-dim',
            '.tab-tour-spotlight',
            '.tab-tour-card',
            '.tab-tour-card.is-pos-top',
            '.tab-btn.is-tour-target',
        ]:
            self.assertIn(css_sel, self.css, f'Missing CSS selector: {css_sel}')

        self.assertEqual(self.css.count('{'), self.css.count('}'))

        tour_css = self.css[self.css.index('.tab-tour-overlay'):]
        self.assertNotIn('linear-gradient', tour_css)
        self.assertNotIn('radial-gradient', tour_css)
        self.assertNotIn('box-shadow', tour_css)

    def test_2_dialogue_entries_and_3_tones_runtime(self):
        """12ステップ分のセリフが secretary.json に3口調×各3件以上で定義され、禁止語ゼロかつランタイムで解決できること"""
        step_keys = [
            'office_matchday',
            'office_tasks',
            'office_comm',
            'team_standings',
            'team_schedule',
            'roster_board',
            'roster_players',
            'market_search',
            'market_offers',
            'facilities_finance',
            'facilities_commercial',
            'facilities_staff',
        ]
        entries = self.sec_json['entries']
        emoji_re = re.compile(r'[\U0001F300-\U0001FAFF\u2600-\u27BF]')

        for sk in step_keys:
            jk = f'tab_tour_{sk}'
            self.assertIn(jk, entries, f'Missing secretary.json entry: {jk}')
            variants = entries[jk]['variants']
            for tone in ('polite', 'active', 'calm'):
                self.assertIn(tone, variants)
                self.assertGreaterEqual(len(variants[tone]), 3)
                for item in variants[tone]:
                    texts = item if isinstance(item, list) else [item]
                    for t in texts:
                        self.assertIsNone(emoji_re.search(t), f'Emoji found in {jk}.{tone}')
                        self.assertNotIn('[STEP', t)

        node_script = r"""
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const root = process.argv[2];
const loaderCode = fs.readFileSync(path.join(root, 'dialogue-loader.js'), 'utf8');
const secCode = fs.readFileSync(path.join(root, 'secretary-dialogue.js'), 'utf8');
const secPack = JSON.parse(fs.readFileSync(path.join(root, 'assets/dialogue/secretary.json'), 'utf8'));

const sandbox = { console, Math };
vm.createContext(sandbox);
vm.runInContext(loaderCode, sandbox);
vm.runInContext(secCode, sandbox);

const DS = vm.runInContext('DialogueStore', sandbox);
const SD = vm.runInContext('SecretaryDialogue', sandbox);

const stepKeys = [
  'office_matchday', 'office_tasks', 'office_comm',
  'team_standings', 'team_schedule',
  'roster_board', 'roster_players',
  'market_search', 'market_offers',
  'facilities_finance', 'facilities_commercial', 'facilities_staff'
];
const tones = ['polite', 'active', 'calm'];
const bad = [];

// JSON未登録フォールバック検証
for (const sk of stepKeys) {
  const fb = SD.getTabTourStepDialogue(sk, { name: 'E. Silva', tone: 'active' });
  if (!fb || typeof fb !== 'string' || fb.trim().length < 15) {
    bad.push({ kind: 'fallback', sk, fb });
  }
}

// JSON登録後の3口調検証
DS.registerPack('secretary', secPack);
for (const tone of tones) {
  const sec = { name: 'C. Bennett', tone };
  for (const sk of stepKeys) {
    const txt = SD.getTabTourStepDialogue(sk, sec);
    if (!txt || typeof txt !== 'string' || txt.trim().length < 15 || /\{\w+\}/.test(txt)) {
      bad.push({ kind: 'json', tone, sk, txt });
    }
  }
}

console.log(JSON.stringify({ count: stepKeys.length, bad }));
"""
        proc = subprocess.run(
            ['node', '-', str(ROOT)],
            input=node_script,
            capture_output=True,
            text=True,
            encoding='utf-8',
            check=True,
        )
        res = json.loads(proc.stdout.strip())
        self.assertEqual(res['count'], 12)
        self.assertEqual(res['bad'], [])

    def test_3_main_js_direct_start_targets_and_storage_flag(self):
        """2択モーダル廃止・直接ツアー開始・12ステップ全targetId実在・設定保存・選任案内合流を検証"""
        m = re.search(r'const TAB_TOUR_STEPS\s*=\s*\[(.*?)\];', self.main_js, re.S)
        self.assertIsNotNone(m, 'TAB_TOUR_STEPS not found in main.js')
        keys = re.findall(r"key:\s*'([a-z_]+)'", m.group(1))
        self.assertEqual(keys, [
            'office_matchday',
            'office_tasks',
            'office_comm',
            'team_standings',
            'team_schedule',
            'roster_board',
            'roster_players',
            'market_search',
            'market_offers',
            'facilities_finance',
            'facilities_commercial',
            'facilities_staff',
        ])

        target_ids = re.findall(r"targetId:\s*'([a-z0-9-]+)'", m.group(1))
        self.assertEqual(len(target_ids), 12)
        for tid in target_ids:
            self.assertIn(f'id="{tid}"', self.html, f'targetId not found in index.html: {tid}')

        self.assertNotIn('function showSecretaryTabTourPrompt(', self.main_js)
        self.assertNotIn('5画面（途中スキップ可）', self.main_js)
        for sym in [
            'function showSecretaryIntroBeforeTour(',
            'showSecretaryIntroBeforeTour(playerClub);',
            'afterTour: true',
            'function startTabTour(',
            'function finishTabTour(',
            'function _applyTabTourSubtab(',
            'function _getTabTourViewportBounds(',
            'function _getTabTourScrollContainer(',
            'function _scrollTabTourTargetIntoView(',
            "classList.toggle('is-pos-top'",
            "startTabTour({ replayMode: true });",
            "document.getElementById('tab-tour-overlay')",
        ]:
            self.assertIn(sym, self.main_js, f'Missing flow symbol in main.js: {sym}')

        # 既存の「スキップ前の確認」モーダルは維持されていること
        self.assertIn('id="skip-confirm-modal"', self.html)
        self.assertIn('function confirmPendingSetupBeforeSkip(', self.main_js)

        self.assertIn('tabTutorialCompleted: false', self.storage_js)
        self.assertIn("typeof parsed.tabTutorialCompleted === 'boolean'", self.storage_js)


if __name__ == '__main__':
    unittest.main()
