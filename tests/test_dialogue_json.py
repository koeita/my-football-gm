import json
import re
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIALOGUE_DIR = ROOT / 'assets' / 'dialogue'
SECRETARY_JSON_PATH = DIALOGUE_DIR / 'secretary.json'


def read_text(rel_path: str) -> str:
    return (ROOT / rel_path).read_text(encoding='utf-8')


def iter_variant_strings(variants_obj):
    for tone, items in variants_obj.items():
        for idx, item in enumerate(items):
            if isinstance(item, str):
                yield tone, idx, 0, item
            elif isinstance(item, list):
                for p_idx, page in enumerate(item):
                    yield tone, idx, p_idx, page


class TestDialogueJsonAndLoader(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = read_text('index.html')
        cls.loader_js = read_text('dialogue-loader.js')
        cls.sec_js = read_text('secretary-dialogue.js')
        cls.sec_json = json.loads(SECRETARY_JSON_PATH.read_text(encoding='utf-8'))

    def test_1_script_load_order(self):
        """dialogue-loader.js が cinematic.js の後、secretary-dialogue.js の前に読み込まれること"""
        cin_pos = self.html.find('src="cinematic.js')
        ldr_pos = self.html.find('src="dialogue-loader.js')
        sec_pos = self.html.find('src="secretary-dialogue.js')
        main_pos = self.html.find('src="main.js')
        self.assertGreater(cin_pos, 0)
        self.assertGreater(ldr_pos, cin_pos)
        self.assertGreater(sec_pos, ldr_pos)
        self.assertGreater(main_pos, sec_pos)

    def test_2_secretary_json_schema_and_tones(self):
        """secretary.json のスキーマ、必須3口調網羅、各口調3件以上のバリエーションを検証"""
        data = self.sec_json
        self.assertEqual(data.get('version'), 1)
        self.assertEqual(data.get('role'), 'secretary')
        self.assertEqual(data.get('tones'), ['polite', 'active', 'calm'])
        entries = data.get('entries')
        self.assertIsInstance(entries, dict)
        self.assertGreaterEqual(len(entries), 40)

        for key, entry in entries.items():
            self.assertIsInstance(entry, dict, f'Entry {key} must be dict')
            self.assertIn('vars', entry, f'Entry {key} missing vars')
            self.assertIsInstance(entry['vars'], list, f'Entry {key} vars must be list')
            variants = entry.get('variants')
            self.assertIsInstance(variants, dict, f'Entry {key} missing variants')
            for tone in ['polite', 'active', 'calm']:
                self.assertIn(tone, variants, f'Entry {key} missing tone {tone}')
                arr = variants[tone]
                self.assertIsInstance(arr, list, f'Entry {key}.{tone} must be list')
                self.assertGreaterEqual(len(arr), 3, f'Entry {key}.{tone} must have at least 3 variants')
                for idx, item in enumerate(arr):
                    if isinstance(item, str):
                        self.assertTrue(item.strip(), f'Empty string at {key}.{tone}[{idx}]')
                    elif isinstance(item, list):
                        self.assertGreater(len(item), 0, f'Empty page list at {key}.{tone}[{idx}]')
                        for p in item:
                            self.assertIsInstance(p, str)
                            self.assertTrue(p.strip(), f'Empty page at {key}.{tone}[{idx}]')
                    else:
                        self.fail(f'Invalid variant type at {key}.{tone}[{idx}]')

    def test_3_placeholder_integrity(self):
        """本文中の全 {varName} プレースホルダーが該当エントリの vars に宣言済みであること"""
        placeholder_re = re.compile(r'\{([a-zA-Z0-9_]+)\}')
        for key, entry in self.sec_json['entries'].items():
            declared = set(entry.get('vars', []))
            for tone, idx, p_idx, text in iter_variant_strings(entry['variants']):
                used = set(placeholder_re.findall(text))
                undeclared = used - declared
                self.assertEqual(
                    undeclared,
                    set(),
                    f'Undeclared placeholders {undeclared} in {key}.{tone}[{idx}][{p_idx}]'
                )

    def test_4_style_and_forbidden_patterns(self):
        """絵文字・HTMLタグ・実在リーグ名・メタ表現・二重括弧の混入がないこと"""
        emoji_re = re.compile(r'[\U0001F300-\U0001FAFF\u2600-\u27BF]')
        html_tag_re = re.compile(r'<[a-zA-Z][^>]*>')
        nested_paren_re = re.compile(r'（[^）]*（')
        forbidden_words = [
            'プレミアリーグ',
            'チャンピオンズリーグ',
            'ヨーロッパリーグ',
            '[STEP',
            '契約締結ボタン',
            '経営タブ',
            '移籍市場タブ',
            'オファー一覧から',
            '本部タスクより',
            '平均OVR',
            '最高OVR',
            '乱数',
        ]

        for key, entry in self.sec_json['entries'].items():
            for tone, idx, p_idx, text in iter_variant_strings(entry['variants']):
                loc = f'{key}.{tone}[{idx}][{p_idx}]'
                self.assertIsNone(emoji_re.search(text), f'Emoji found at {loc}: {text}')
                self.assertIsNone(html_tag_re.search(text), f'HTML tag found at {loc}: {text}')
                self.assertIsNone(nested_paren_re.search(text), f'Nested parens found at {loc}: {text}')
                for w in forbidden_words:
                    self.assertNotIn(w, text, f'Forbidden term "{w}" found at {loc}')

    def test_5_runtime_loader_shuffle_bag_and_fallback(self):
        """Node VM 上で DialogueStore と SecretaryDialogue の連携・重複回避・フォールバックを検証"""
        node_script = r"""
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const root = process.argv[2];
const loaderCode = fs.readFileSync(path.join(root, 'dialogue-loader.js'), 'utf8');
const secCode = fs.readFileSync(path.join(root, 'secretary-dialogue.js'), 'utf8');
const secJson = JSON.parse(fs.readFileSync(path.join(root, 'assets/dialogue/secretary.json'), 'utf8'));

const sandbox = { console, Math };
vm.createContext(sandbox);
vm.runInContext(loaderCode, sandbox);
vm.runInContext(secCode, sandbox);

const DS = vm.runInContext('DialogueStore', sandbox);
const SD = vm.runInContext('SecretaryDialogue', sandbox);

// 1. JSON未登録時のフォールバック検証
const fbBefore = SD.getEventDialogue('match_report', {
  compLabel: 'ファースト', oppName: 'アーセナル A', myScore: 2, oppScore: 1, resultLabel: '勝利', won: true
}, { name: 'C. Bennett', tone: 'polite' });

// 2. JSON登録後の全イベント・全3口調検証
const registered = DS.registerPack('secretary', secJson);
const eventCases = [
  ['onboarding', { clubName: 'マンチェスター B', deadlineLabel: '8/31' }],
  ['club_opening', { isFirstCareer: true, season: 1, mgrName: 'A. Silva', wishPosText: 'CF・CB', hasPendingSponsors: true, deadlineLabel: '8/31' }],
  ['club_opening', { isFirstCareer: false, season: 2, mgrName: 'A. Silva', wishPosText: 'GK', hasPendingSponsors: false }],
  ['winter_market_open', { posLabel: 'DM・LB' }],
  ['deadline_day', { displayDate: '8/31 (月)' }],
  ['deadline_21h_warning', { pendingAgreedCount: 2, pendingIncomingCount: 1 }],
  ['deadline_closed', { windowLabel: '夏の移籍市場', signingsCount: 3, departuresCount: 2 }],
  ['incoming_offer', { buyerClubName: 'レアル M', playerText: 'CF K. Vance', feeText: '£45.0M' }],
  ['sponsor_deadline_soon', { deadlineLabel: '8/31', daysLeft: 5, pendingCount: 2 }],
  ['commercial_setup_reminder', {}],
  ['contract_expiry_warning', { expiringCount: 3, namesText: 'J. Cole 他' }],
  ['psr_or_board_crisis', { isPsrBreach: true, boardConfidence: 60 }],
  ['psr_or_board_crisis', { isPsrBreach: false, boardConfidence: 38 }],
  ['offseason_guide', { rank: 2, divLabel: 'ENG-D1' }],
  ['staff_required', {}],
  ['outgoing_offer_reply', { hasAgreed: true }],
  ['outgoing_offer_reply', { hasAgreed: false }],
  ['manager_hired', { mgrName: 'M. Rossi', formation: '4-3-3', tacticLabel: 'ポゼッション', wishPos: 'CB' }],
  ['signing_manager_thanks', { playerName: 'L. Gomez', mgrName: 'M. Rossi', isRecommended: true, matchedPos: 'CB' }],
  ['signing_manager_thanks', { playerName: 'L. Gomez', mgrName: 'M. Rossi', isRecommended: false, matchedPos: 'CB' }],
  ['monthly_meeting', { year: 2026, month: 10, boardConfidence: 70, isPsrBreach: true, netBalance: -8000, onTarget: false }],
  ['monthly_meeting', { year: 2026, month: 10, boardConfidence: 35, isPsrBreach: false, netBalance: 1000, onTarget: false }],
  ['monthly_meeting', { year: 2026, month: 10, boardConfidence: 82, isPsrBreach: false, netBalance: 2000, onTarget: true }],
  ['monthly_meeting', { year: 2026, month: 10, boardConfidence: 65, isPsrBreach: false, netBalance: 500, onTarget: false }],
  ['special_match_eve', { matchLabel: 'ダービーマッチ', oppName: 'マンチェスター R', isHome: true, displayDate: '10/18 (日)', isDerby: true, fanBonusLabel: 'サポーター支持拡大' }],
  ['match_report', { compLabel: 'N-CUP決勝', oppName: 'リヴァプール R', myScore: 2, oppScore: 0, resultLabel: '勝利', won: true, isFinal: true }],
  ['match_report', { compLabel: 'ファースト', oppName: 'チェルシー B', myScore: 4, oppScore: 1, resultLabel: '勝利', won: true }],
  ['match_report', { compLabel: 'ファースト', oppName: 'チェルシー B', myScore: 2, oppScore: 1, resultLabel: '勝利', won: true }],
  ['match_report', { compLabel: 'ファースト', oppName: 'チェルシー B', myScore: 1, oppScore: 1, resultLabel: '引分', draw: true }],
  ['match_report', { compLabel: 'ファースト', oppName: 'チェルシー B', myScore: 0, oppScore: 2, resultLabel: '敗戦' }],
  ['player_injury', { playerName: 'R. Silva', pos: 'CF', diagnosis: '前十字靭帯断裂', severityLabel: '超長期', normalDurText: 'あと約6か月（180日）', fastDurText: 'あと約4か月（135日）', medicalCostText: '£1.5M', grade: 4, sourceLabel: '公式戦' }],
  ['player_injury', { playerName: 'R. Silva', pos: 'CF', diagnosis: '半月板損傷', severityLabel: '重傷', normalDurText: 'あと約3か月（90日）', fastDurText: 'あと約2か月（68日）', medicalCostText: '£900K', grade: 3, sourceLabel: '公式戦' }],
  ['player_injury', { playerName: 'R. Silva', pos: 'CF', diagnosis: 'ハムストリング肉離れ', severityLabel: '中傷', normalDurText: 'あと約4週間（28日）', fastDurText: 'あと約3週間（21日）', medicalCostText: '£400K', grade: 2, sourceLabel: '練習' }],
];

const unresolved = [];
for (const tone of ['polite', 'active', 'calm']) {
  const sec = { name: 'C. Bennett', tone };
  for (const [evKey, ctx] of eventCases) {
    const out = SD.getEventDialogue(evKey, ctx, sec);
    if (!out || !Array.isArray(out.pages) || out.pages.length === 0) {
      unresolved.push({ evKey, tone, reason: 'empty' });
      continue;
    }
    for (const p of out.pages) {
      if (/\{[a-zA-Z0-9_]+\}/.test(p) || p.includes('undefined') || p.includes('NaN')) {
        unresolved.push({ evKey, tone, text: p });
      }
    }
  }
}

// 3. 本部アドバイス全条件検証
const officeCases = [
  { staffMissing: true },
  { isDeadlineDay: true },
  { pendingCommercialSetup: true },
  { hasPendingSponsors: true, sponsorDaysLeft: 6 },
  { isMatchDay: true, matchLabel: '第5節 vs アーセナル A' },
  { isPsrBreach: true },
  { urgentExpiringCount: 2 },
  { isWindowOpen: true, openOfferCount: 3 },
  { winStreak: 4 },
  { lossStreak: 3 },
  { isSeasonOver: true },
  {},
];
for (const tone of ['polite', 'active', 'calm']) {
  const sec = { name: 'E. Silva', tone };
  for (const ctx of officeCases) {
    const line = SD.getOfficeBriefingAdvice(ctx, sec);
    if (!line || /\{[a-zA-Z0-9_]+\}/.test(line) || line.includes('undefined') || line.includes('NaN')) {
      unresolved.push({ officeCtx: ctx, tone, text: line });
    }
  }
}

// 4. シャッフルバッグ重複回避検証（match_report_win.polite は4件）
DS.resetDecks('secretary');
const drawn = [];
for (let i = 0; i < 12; i++) {
  drawn.push(DS.pickText('secretary', 'match_report_win', {
    compLabel: 'ファースト', oppName: 'リヴァプール R', myScore: 2, oppScore: 1, resultLabel: '勝利'
  }, { tone: 'polite' }));
}
const firstCycleUnique = new Set(drawn.slice(0, 4)).size;
let consecutiveDuplicates = 0;
for (let i = 1; i < drawn.length; i++) {
  if (drawn[i] === drawn[i - 1]) consecutiveDuplicates++;
}

console.log(JSON.stringify({
  fallbackOk: Boolean(fbBefore && fbBefore.pages && fbBefore.pages[0].includes('アーセナル A')),
  registered,
  unresolvedCount: unresolved.length,
  unresolvedSample: unresolved.slice(0, 5),
  firstCycleUnique,
  consecutiveDuplicates
}));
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
        self.assertTrue(res['fallbackOk'])
        self.assertTrue(res['registered'])
        self.assertEqual(res['unresolvedCount'], 0, f"Unresolved outputs: {res['unresolvedSample']}")
        self.assertEqual(res['firstCycleUnique'], 4)
        self.assertEqual(res['consecutiveDuplicates'], 0)


if __name__ == '__main__':
    unittest.main()
