import json
import subprocess
import unittest
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent


class TestHighlightScriptPlayer(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.match_engine_js = (ROOT_DIR / 'match-engine.js').read_text(encoding='utf-8')
        cls.stadium_3d_js = (ROOT_DIR / 'stadium-3d.js').read_text(encoding='utf-8')
        cls.style_css = (ROOT_DIR / 'style.css').read_text(encoding='utf-8')

    def test_1_hybrid_symbols_and_fade_css_exist(self):
        """ハイブリッド再生機・アンビエント進行・3D純粋描画API・短フェードCSSが揃っていること"""
        for sym in [
            'function buildHighlightScript(',
            'function evaluateHighlightScriptAt(',
            'function selectHighlightMinutesForMatch(',
            'function animateAmbientPitchStep(',
            'function playHighlightScriptPlayer(',
            'function stopHighlightScriptPlayer(',
            'function triggerMatchSceneFade(',
            'function applyHighlightFrameTo2dDom(',
        ]:
            self.assertIn(sym, self.match_engine_js, f'Missing symbol in match-engine.js: {sym}')

        for sym in [
            'function applyMatchScriptFrame(',
            'function triggerMatchGoalFx(',
            'function clearMatchScriptMode(',
            'applyMatchScriptFrame,',
            'triggerMatchGoalFx,',
            'clearMatchScriptMode,',
        ]:
            self.assertIn(sym, self.stadium_3d_js, f'Missing symbol in stadium-3d.js: {sym}')

        self.assertIn('.match-pitch-stage.is-scene-fading::after', self.style_css)

    def test_2_all_patterns_and_outcomes_generate_continuous_valid_scripts(self):
        """全7種別goalType・save・shot・退場者ありで座標破綻・NaN・ボールワープなく台本生成＆評価できること"""
        node_script = r"""
const fs = require('fs');
const vm = require('vm');

const src = fs.readFileSync('match-engine.js', 'utf8');
const sandbox = {
  console, Math, Number, String, Boolean, Array, Object, Map, Set, Date, JSON,
  clamp: (v, lo, hi) => Math.max(lo, Math.min(hi, v)),
  randInt: (lo, hi) => Math.floor((lo + hi) / 2),
  resolveSummaryKitThemes: () => ({
    homeTheme: { accentColor: '#2ecc71' },
    awayTheme: { accentColor: '#e74c3c' }
  }),
  window: {},
  document: {
    getElementById: () => null,
    querySelectorAll: () => []
  },
  appSettings: { matchSpeed: 1 }
};
vm.createContext(sandbox);
vm.runInContext(src, sandbox);

const roles = ['GK', 'CB', 'CB', 'LB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'CF'];
const makeTokens = (prefix, isHome, sentOffIdx = -1) => roles.map((pos, idx) => ({
  player: { id: `${prefix}_${idx}`, name: `${prefix} Player${idx}`, squadNumber: idx + 1, pos, assignedPos: pos },
  pos,
  isGk: pos === 'GK',
  sentOff: idx === sentOffIdx,
  baseX: isHome ? (pos === 'GK' ? 6 : 18 + Math.floor(idx / 3) * 10) : (pos === 'GK' ? 94 : 82 - Math.floor(idx / 3) * 10),
  baseY: 16 + (idx % 4) * 20,
  curX: 50,
  curY: 50,
  el: { style: {}, classList: { add(){}, remove(){}, toggle(){}, contains(){ return false; } } }
}));

const homeTokens = makeTokens('H', true);
const awayTokens = makeTokens('A', false, 6); // アウェイ1人退場
const homeClub = { id: 'h', name: 'Home FC', tactic: 'possession', isPlayer: true };
const awayClub = { id: 'a', name: 'Away FC', tactic: 'counter', isPlayer: false };

const cases = [
  { type: 'goal', side: 'home', minute: 12, goalType: 'openPlay' },
  { type: 'goal', side: 'away', minute: 24, goalType: 'counter' },
  { type: 'goal', side: 'home', minute: 38, goalType: 'crossHeader' },
  { type: 'goal', side: 'away', minute: 51, goalType: 'corner' },
  { type: 'goal', side: 'home', minute: 63, goalType: 'freeKick' },
  { type: 'goal', side: 'away', minute: 74, goalType: 'penalty' },
  { type: 'goal', side: 'home', minute: 85, goalType: 'longShot' },
  { type: 'save', side: 'home', minute: 30 },
  { type: 'shot', side: 'away', minute: 67 }
];

const report = [];
for (const c of cases) {
  const atkTokens = c.side === 'home' ? homeTokens : awayTokens;
  const ev = {
    ...c,
    actor: atkTokens[10].player,
    assister: atkTokens[8].player,
    text: 'test'
  };
  const script = sandbox.buildHighlightScript(ev, { homeTokens, awayTokens, homeClub, awayClub });
  if (!script || !script.ballSegments || script.ballSegments.length === 0) {
    throw new Error(`Empty script for ${JSON.stringify(c)}`);
  }
  if (!(script.durationSec > 1.5 && script.durationSec < 12.0)) {
    throw new Error(`Out-of-range durationSec=${script.durationSec} for ${JSON.stringify(c)}`);
  }
  // ボール区間の時間・座標連続性（ワープ禁止）検証
  for (let i = 1; i < script.ballSegments.length; i++) {
    const prev = script.ballSegments[i - 1];
    const cur = script.ballSegments[i];
    if (Math.abs(cur.t0 - prev.t1) > 0.05) {
      throw new Error(`Time gap between seg ${i-1} and ${i} in ${script.id}`);
    }
    const jump = Math.hypot(cur.from[0] - prev.to[0], cur.from[1] - prev.to[1]);
    if (jump > 2.5) {
      throw new Error(`Ball warp jump=${jump.toFixed(2)} between seg ${i-1} and ${i} in ${script.id}`);
    }
  }
  // cues 時系列ソートとゴールカード順序検証
  for (let i = 1; i < script.cues.length; i++) {
    if (script.cues[i].t < script.cues[i - 1].t) {
      throw new Error(`Unsorted cues in ${script.id}`);
    }
  }
  if (c.type === 'goal') {
    const imp = script.cues.find(x => x.type === 'goal_impact');
    const card = script.cues.find(x => x.type === 'show_goal_card');
    if (!imp || !card || !(card.t >= imp.t + 0.8)) {
      throw new Error(`Goal余韻不足 in ${script.id}: imp=${imp && imp.t}, card=${card && card.t}`);
    }
  }
  // サンプリング評価で NaN / 範囲外がないこと
  for (let step = 0; step <= 20; step++) {
    const t = (script.durationSec * step) / 20;
    const frame = sandbox.evaluateHighlightScriptAt(script, t);
    if (!Number.isFinite(frame.ball.x) || !Number.isFinite(frame.ball.y) || !Number.isFinite(frame.ball.z)) {
      throw new Error(`NaN ball at t=${t} in ${script.id}`);
    }
    for (const p of [...frame.homePlayers, ...frame.awayPlayers]) {
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) {
        throw new Error(`NaN player at t=${t} in ${script.id}`);
      }
      if (!p.sentOff && (p.x < 0 || p.x > 100 || p.y < 0 || p.y > 100)) {
        throw new Error(`Out-of-bounds player (${p.x},${p.y}) in ${script.id}`);
      }
    }
    // 退場者は sentOff: true のまま維持
    if (!frame.awayPlayers[6].sentOff) {
      throw new Error(`Sent-off player lost sentOff flag in ${script.id}`);
    }
  }
  report.push({ id: script.id, pattern: script.pattern, dur: Number(script.durationSec.toFixed(2)), segs: script.ballSegments.length });
}

// selectHighlightMinutesForMatch の選定件数検証
const mockTimeline = {
  10: { type: 'shot' }, 18: { type: 'save' }, 25: { type: 'goal' },
  33: { type: 'shot' }, 41: { type: 'save' }, 54: { type: 'shot' },
  62: { type: 'save' }, 71: { type: 'goal' }, 80: { type: 'save' }, 88: { type: 'shot' }
};
const sel = sandbox.selectHighlightMinutesForMatch(mockTimeline);
if (!sel.has(25) || !sel.has(71)) {
  throw new Error('Goals must always be selected as highlights');
}
if (sel.size < 4 || sel.size > 6) {
  throw new Error(`Unexpected highlight count: ${sel.size}`);
}
console.log(JSON.stringify({ ok: true, count: report.length, selectedHighlights: sel.size, report }));
"""
        proc = subprocess.run(
            ['node', '-e', node_script],
            cwd=str(ROOT_DIR),
            capture_output=True,
            text=True,
            encoding='utf-8',
            check=False,
        )
        self.assertEqual(proc.returncode, 0, f'Node verification failed:\nSTDOUT:\n{proc.stdout}\nSTDERR:\n{proc.stderr}')
        data = json.loads(proc.stdout.strip().splitlines()[-1])
        self.assertTrue(data.get('ok'))
        self.assertEqual(data.get('count'), 9)


if __name__ == '__main__':
    unittest.main()
