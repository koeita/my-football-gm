import json
import re
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIALOGUE_DIR = ROOT / 'assets' / 'dialogue'
ROLE_FILES = {
    'secretary': DIALOGUE_DIR / 'secretary.json',
    'manager': DIALOGUE_DIR / 'manager.json',
    'player': DIALOGUE_DIR / 'player.json',
    'coach': DIALOGUE_DIR / 'coach.json',
}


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
        cls.main_js = read_text('main.js')
        cls.packs = {
            role: json.loads(path.read_text(encoding='utf-8'))
            for role, path in ROLE_FILES.items()
        }

    def test_1_script_load_order_and_preload(self):
        """dialogue-loader.js が cinematic.js の後、secretary-dialogue.js の前に読み込まれ、4ロールをプリロードすること"""
        cin_pos = self.html.find('src="cinematic.js')
        ldr_pos = self.html.find('src="dialogue-loader.js')
        sec_pos = self.html.find('src="secretary-dialogue.js')
        main_pos = self.html.find('src="main.js')
        self.assertGreater(cin_pos, 0)
        self.assertGreater(ldr_pos, cin_pos)
        self.assertGreater(sec_pos, ldr_pos)
        self.assertGreater(main_pos, sec_pos)
        self.assertIn("preload(['secretary', 'manager', 'player', 'coach'])", self.loader_js)

    def test_2_all_role_json_schemas_and_tones(self):
        """全4ロールのJSONスキーマ、必須口調網羅、各口調3件以上のバリエーションを検証"""
        expected_min_entries = {
            'secretary': 50,
            'manager': 40,
            'player': 39,
            'coach': 15,
        }
        required_tones = {
            'secretary': ['polite', 'active', 'calm'],
            'manager': ['default'],
            'player': ['default'],
            'coach': ['default'],
        }

        for role, data in self.packs.items():
            self.assertEqual(data.get('version'), 1, f'{role}: invalid version')
            self.assertEqual(data.get('role'), role, f'{role}: role mismatch')
            entries = data.get('entries')
            self.assertIsInstance(entries, dict, f'{role}: entries must be dict')
            self.assertGreaterEqual(
                len(entries),
                expected_min_entries[role],
                f'{role}: expected >= {expected_min_entries[role]} entries, got {len(entries)}'
            )

            for key, entry in entries.items():
                self.assertIsInstance(entry, dict, f'{role}.{key} must be dict')
                self.assertIn('vars', entry, f'{role}.{key} missing vars')
                self.assertIsInstance(entry['vars'], list, f'{role}.{key} vars must be list')
                variants = entry.get('variants')
                self.assertIsInstance(variants, dict, f'{role}.{key} missing variants')
                for tone in required_tones[role]:
                    self.assertIn(tone, variants, f'{role}.{key} missing required tone {tone}')
                for tone, arr in variants.items():
                    self.assertIsInstance(arr, list, f'{role}.{key}.{tone} must be list')
                    self.assertGreaterEqual(len(arr), 3, f'{role}.{key}.{tone} must have at least 3 variants')
                    for idx, item in enumerate(arr):
                        if isinstance(item, str):
                            self.assertTrue(item.strip(), f'Empty string at {role}.{key}.{tone}[{idx}]')
                        elif isinstance(item, list):
                            self.assertGreater(len(item), 0, f'Empty page list at {role}.{key}.{tone}[{idx}]')
                            for p in item:
                                self.assertIsInstance(p, str)
                                self.assertTrue(p.strip(), f'Empty page at {role}.{key}.{tone}[{idx}]')
                        else:
                            self.fail(f'Invalid variant type at {role}.{key}.{tone}[{idx}]')

    def test_3_placeholder_integrity_across_all_roles(self):
        """全ロール本文中の {varName} プレースホルダーが該当エントリの vars に宣言済みであること"""
        placeholder_re = re.compile(r'\{([a-zA-Z0-9_]+)\}')
        for role, data in self.packs.items():
            for key, entry in data['entries'].items():
                declared = set(entry.get('vars', []))
                for tone, idx, p_idx, text in iter_variant_strings(entry['variants']):
                    used = set(placeholder_re.findall(text))
                    undeclared = used - declared
                    self.assertEqual(
                        undeclared,
                        set(),
                        f'Undeclared placeholders {undeclared} in {role}.{key}.{tone}[{idx}][{p_idx}]'
                    )

    def test_4_style_and_forbidden_patterns_across_all_roles(self):
        """全ロールJSONに絵文字・HTMLタグ・実在リーグ名・メタ表現・二重括弧の混入がないこと"""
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

        for role, data in self.packs.items():
            for key, entry in data['entries'].items():
                for tone, idx, p_idx, text in iter_variant_strings(entry['variants']):
                    loc = f'{role}.{key}.{tone}[{idx}][{p_idx}]'
                    self.assertIsNone(emoji_re.search(text), f'Emoji found at {loc}: {text}')
                    self.assertIsNone(html_tag_re.search(text), f'HTML tag found at {loc}: {text}')
                    self.assertIsNone(nested_paren_re.search(text), f'Nested parens found at {loc}: {text}')
                    for w in forbidden_words:
                        self.assertNotIn(w, text, f'Forbidden term "{w}" found at {loc}')

    def test_5_main_js_role_dialogue_hooks_match_json_keys(self):
        """main.js 内の pickRoleDialogueText 呼び出しキーがすべて各JSON辞書に存在すること"""
        call_re = re.compile(r"pickRoleDialogueText\(\s*'(manager|player|coach)'\s*,\s*'([a-zA-Z0-9_]+)'")
        matches = call_re.findall(self.main_js)
        self.assertGreaterEqual(len(matches), 65)
        for role, key in matches:
            self.assertIn(
                key,
                self.packs[role]['entries'],
                f"Dangling dialogue key in main.js: {role}.{key}"
            )
        # Step 3 接続確認（試合後監督コメント / 先発落ちフォロー / 交渉返答 / 加入合意挨拶）
        for needle in [
            'post_match_win_final',
            'post_match_loss',
            'dropped_followup_rest',
            'dropped_followup_compete',
            'contract_renewal_agreed',
            'transfer_terms_counter',
            'signing_agreed_buy',
            'signing_agreed_loan',
            'signing_agreed_free_agent',
            'signing_agreed_pre_contract',
            'contract_renewed_manual',
            'hired_attacking',
            'hired_defending',
            'hired_goalkeeping',
            'hired_fitness',
            'contract_renewed',
            'contract_expired_leave',
        ]:
            self.assertIn(needle, self.main_js, f'Missing Step 3 hook in main.js: {needle}')
        for needle in [
            "getEventDialogue('sponsor_signed'",
            "getEventDialogue('commercial_confirmed'",
            "getEventDialogue('manager_contract_expired'",
            "getEventDialogue('coach_contract_expired'",
            "open-manager-renewal-decision",
            "open-coach-renewal-decision",
            "pendingManagerRenewalDecision",
            "pendingCoachRenewalDecision",
            "maybeTriggerPressConference('manager_appointed'",
            "if (triggerType === 'manager_appointed')",
            "isAnyBlockingOverlayOpen",
            "activeActionReplyBuffer",
            "initGlobalModalQueueObserver",
        ]:
            self.assertIn(needle, self.main_js, f'Missing modal/queue hook in main.js: {needle}')
        # 秘書モーダル内の不要な画面遷移ボタン文言が廃止されていること
        for removed_label in [
            "label: '移籍市場を見る'",
            "label: '作戦ボードを確認'",
            "label: '作戦ボードで起用する'",
            "label: '選手一覧で確認する'",
            "label: '選手プロフィールを見る'",
        ]:
            self.assertNotIn(removed_label, self.main_js, f'Tab-navigation button still present: {removed_label}')

    def test_6_runtime_loader_all_roles_shuffle_bag_and_fallback(self):
        """Node VM 上で全4ロールの DialogueStore 連携・口調フォールバック・重複回避を検証"""
        node_script = r"""
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const root = process.argv[2];
const loaderCode = fs.readFileSync(path.join(root, 'dialogue-loader.js'), 'utf8');
const secCode = fs.readFileSync(path.join(root, 'secretary-dialogue.js'), 'utf8');
const packs = {
  secretary: JSON.parse(fs.readFileSync(path.join(root, 'assets/dialogue/secretary.json'), 'utf8')),
  manager: JSON.parse(fs.readFileSync(path.join(root, 'assets/dialogue/manager.json'), 'utf8')),
  player: JSON.parse(fs.readFileSync(path.join(root, 'assets/dialogue/player.json'), 'utf8')),
  coach: JSON.parse(fs.readFileSync(path.join(root, 'assets/dialogue/coach.json'), 'utf8')),
};

const sandbox = { console, Math };
vm.createContext(sandbox);
vm.runInContext(loaderCode, sandbox);
vm.runInContext(secCode, sandbox);

const DS = vm.runInContext('DialogueStore', sandbox);
const SD = vm.runInContext('SecretaryDialogue', sandbox);

// 1. JSON未登録時のフォールバック検証
const fbBefore = SD.getEventDialogue('match_report', {
  compLabel: 'ファースト', oppName: 'ノースロンドン R', myScore: 2, oppScore: 1, resultLabel: '勝利', won: true
}, { name: 'C. Bennett', tone: 'polite' });

// 2. 全4ロール登録＆全エントリ抽選チェック
const regResults = {};
for (const [role, obj] of Object.entries(packs)) {
  regResults[role] = DS.registerPack(role, obj);
}

const unresolved = [];
const sampleVars = {
  secName: 'C. Bennett', clubName: 'マンチェスター B', deadlineLabel: '8/31',
  season: 2, mgrName: 'A. Silva', wishPosText: 'CF・CB', spClause: '',
  posLabel: 'DM・LB', displayDate: '8/31 (月)', taskNote: '最終確認を。',
  windowLabel: '夏の移籍市場', signingsCount: 3, departuresCount: 2,
  buyerClubName: 'レアル M', playerText: 'CF K. Vance', feeClause: '（£45.0M）',
  daysLeft: 5, pendingCount: 2, expiringCount: 3, namesText: 'J. Cole 他',
  boardConfidence: 38, rank: 2, divLabel: 'ENG-D1', formation: '4-3-3',
  tacticLabel: 'ポゼッション', wishPos: 'CB', playerName: 'L. Gomez', matchedPos: 'CB',
  year: 2026, month: 10, matchLabel: 'ダービーマッチ', oppName: 'マンチェスター R',
  venueNote: '本拠地開催です。', eventLead: '大一番での勝利は', bonusLabel: '支持拡大',
  compLabel: 'ファースト', myScore: 2, oppScore: 1, resultLabel: '勝利',
  sourceLabel: '公式戦', posPrefix: 'CF ', diagnosis: '肉離れ', severityLabel: '中傷',
  normalDurText: 'あと約4週間（28日）', fastDurText: 'あと約3週間（21日）', medicalCostText: '£400K',
  sponsorDaysLeft: 6, urgentExpiringCount: 2, openOfferCount: 3, winStreak: 4, lossStreak: 3,
  outName: 'J. Smith', reasonTxt: '疲労が蓄積している', slotPos: 'CF', inName: 'K. Cole', inPos: 'CF',
  avgStr: '5.90', form: 38, inAge: 19, coachName: 'R. Baker', coachRoleLabel: '攻撃コーチ',
  swapName: 'T. Reed', pos: 'CM', reasonText: '直近の調子が上向きです。', rating: '7.4',
  curPos: 'LB', mainPos: 'CB',
  wageText: '£85k/週', offeredYears: 3, newContractYears: 4,
  offeredWageText: '£60k/週', raisedWageText: '£75k/週',
  nextCounterWageText: '£72k/週', demandedYears: 3, rem: 2, maxRounds: 3, squadNumber: 9,
  addedYears: 2, newYears: 4,
  signedCount: 2, annualText: '£12.0M', bonusClause: '契約一時金 £1.5M も即時入金済みです。',
  stadiumName: 'ニュー・アリーナ', capacityText: '32,000席', attendanceText: '28,500人',
  netText: '+£1.2M', costText: '£25.0M', trust: 78,
  contractYears: 3, specialty: '実戦指導型', roleLabel: 'オフェンス', remainingCountNote: '（満了コーチ残り 2名）'
};

for (const [role, obj] of Object.entries(packs)) {
  const testTones = role === 'secretary' ? ['polite', 'active', 'calm'] : (role === 'player' ? ['default', 'young', 'veteran', 'captain'] : ['default']);
  for (const key of Object.keys(obj.entries)) {
    for (const tone of testTones) {
      const pages = DS.pickPages(role, key, sampleVars, { tone });
      if (!Array.isArray(pages) || pages.length === 0) {
        unresolved.push({ role, key, tone, reason: 'empty' });
        continue;
      }
      for (const p of pages) {
        if (/\{[a-zA-Z0-9_]+\}/.test(p) || p.includes('undefined') || p.includes('NaN')) {
          unresolved.push({ role, key, tone, text: p });
        }
      }
    }
  }
}

// 3. player young/veteran トーン優先＆captain→default フォールバック検証
const youngLoan = DS.pickText('player', 'consult_loan_req', {}, { tone: 'young' });
const vetStarter = DS.pickText('player', 'consult_playtime_starter', {}, { tone: 'veteran' });
const capFallback = DS.pickText('player', 'consult_loan_req', {}, { tone: 'captain' });

// 4. シャッフルバッグ重複回避検証（manager.consult_troubled_starter は4件）
DS.resetDecks('manager');
const mgrDrawn = [];
for (let i = 0; i < 12; i++) {
  mgrDrawn.push(DS.pickText('manager', 'consult_troubled_starter', sampleVars));
}
const mgrFirstCycleUnique = new Set(mgrDrawn.slice(0, 4)).size;
let mgrConsecutiveDup = 0;
for (let i = 1; i < mgrDrawn.length; i++) {
  if (mgrDrawn[i] === mgrDrawn[i - 1]) mgrConsecutiveDup++;
}

console.log(JSON.stringify({
  fallbackOk: Boolean(fbBefore && fbBefore.pages && fbBefore.pages[0].includes('ノースロンドン R')),
  allRegistered: Object.values(regResults).every(Boolean),
  unresolvedCount: unresolved.length,
  unresolvedSample: unresolved.slice(0, 5),
  youngToneOk: packs.player.entries.consult_loan_req.variants.young.includes(youngLoan),
  vetToneOk: packs.player.entries.consult_playtime_starter.variants.veteran.includes(vetStarter),
  capFallbackOk: packs.player.entries.consult_loan_req.variants.default.includes(capFallback),
  mgrFirstCycleUnique,
  mgrConsecutiveDup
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
        self.assertTrue(res['allRegistered'])
        self.assertEqual(res['unresolvedCount'], 0, f"Unresolved outputs: {res['unresolvedSample']}")
        self.assertTrue(res['youngToneOk'])
        self.assertTrue(res['vetToneOk'])
        self.assertTrue(res['capFallbackOk'])
        self.assertEqual(res['mgrFirstCycleUnique'], 4)
        self.assertEqual(res['mgrConsecutiveDup'], 0)

    def test_7_high_frequency_entries_expanded_and_unique(self):
        """試合後報告・監督コメント・本部アドバイス・契約更新/就任コメントが各8〜10件あり、全ロールに重複がないこと"""
        expanded_targets = {
            'secretary': [
                'match_report_win_final',
                'match_report_win_big',
                'match_report_win',
                'match_report_draw',
                'match_report_loss',
                'office_staff_missing',
                'office_deadline_day',
                'office_pending_commercial',
                'office_sponsor_deadline',
                'office_match_day',
                'office_crisis',
                'office_expiring_contracts',
                'office_open_offers',
                'office_win_streak',
                'office_loss_streak',
                'office_offseason',
                'office_default',
                'manager_hired',
                'incoming_offer',
                'monthly_meeting_deficit',
                'monthly_meeting_low_conf',
                'monthly_meeting_on_target',
                'monthly_meeting_stable',
            ],
            'manager': [
                'post_match_win_final',
                'post_match_win_big',
                'post_match_win',
                'post_match_draw',
                'post_match_loss',
                'contract_renewed_manual',
                'contract_renewed_auto',
                'consult_troubled_starter',
                'consult_slump_starter',
                'consult_formation_switch',
                'consult_youth_callout',
                'consult_bench_callout',
                'conflict_lineup',
                'conflict_tactics',
                'conflict_fitness',
                'conflict_reply_accept_mgr',
                'conflict_reply_mediate',
                'consult_reply_formation_accept',
                'consult_reply_lineup_accept',
                'consult_reply_decline',
                'player_pos_req_approve',
                'player_pos_req_reject',
                'player_req_trial',
                'player_req_approve',
                'player_req_sub',
                'player_req_reject',
                'gm_proposal_trial',
                'gm_proposal_approve',
                'gm_proposal_sub',
                'gm_proposal_reject',
                'tracked_praise_forced',
                'tracked_praise_normal',
                'tracked_critique_forced',
                'tracked_critique_normal',
            ],
            'player': [
                'contract_renewal_agreed',
                'signing_agreed_buy',
                'signing_agreed_loan',
                'signing_agreed_free_agent',
                'signing_agreed_pre_contract',
                'contract_renewal_warn',
                'contract_renewal_failed',
                'transfer_terms_counter',
                'transfer_terms_failed_low',
                'transfer_terms_failed_rounds',
                'direct_terms_counter',
                'direct_terms_failed',
                'consult_reply_transfer_accept',
                'consult_reply_loan_accept',
                'consult_reply_transfer_decline',
                'consult_reply_loan_decline',
                'consult_reply_playtime_decline',
                'dropped_followup_rest',
                'dropped_followup_compete',
            ],
            'coach': [
                'consult_attack_pick',
                'consult_defense_pick',
                'consult_fitness_rest',
                'conflict_reply_fitness_accept',
                'conflict_reply_lineup_accept',
                'conflict_reply_attack_accept',
                'conflict_reply_defense_accept',
                'consult_reply_accept',
                'consult_reply_decline',
                'hired_attacking',
                'hired_defending',
                'hired_goalkeeping',
                'hired_fitness',
                'contract_renewed',
                'contract_expired_leave',
            ],
        }

        for role, keys in expanded_targets.items():
            entries = self.packs[role]['entries']
            for key in keys:
                self.assertIn(key, entries, f'Missing expanded entry: {role}.{key}')
                for tone, arr in entries[key]['variants'].items():
                    self.assertGreaterEqual(
                        len(arr), 8,
                        f'{role}.{key}.{tone} expected >= 8 variants, got {len(arr)}'
                    )
                    self.assertLessEqual(
                        len(arr), 10,
                        f'{role}.{key}.{tone} expected <= 10 variants, got {len(arr)}'
                    )

        # 全ロール・全エントリ・全口調で同一口調内の重複バリエーションが存在しないこと
        for role, data in self.packs.items():
            for key, entry in data['entries'].items():
                for tone, arr in entry['variants'].items():
                    serialized = [json.dumps(x, ensure_ascii=False) for x in arr]
                    self.assertEqual(
                        len(serialized),
                        len(set(serialized)),
                        f'Duplicate variant found in {role}.{key}.{tone}'
                    )

        # Node VM 上で10件エントリの1周全件ユニーク抽選＆連続重複ゼロを検証
        node_script = r"""
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const root = process.argv[2];
const loaderCode = fs.readFileSync(path.join(root, 'dialogue-loader.js'), 'utf8');
const sandbox = { console, Math };
vm.createContext(sandbox);
vm.runInContext(loaderCode, sandbox);
const DS = vm.runInContext('DialogueStore', sandbox);

for (const role of ['secretary', 'manager', 'player', 'coach']) {
  DS.registerPack(role, JSON.parse(fs.readFileSync(path.join(root, `assets/dialogue/${role}.json`), 'utf8')));
}

function checkDeck(role, key, vars, tone, expectedCount) {
  DS.resetDecks(role);
  const draws = [];
  for (let i = 0; i < expectedCount * 2; i++) {
    draws.push(DS.pickText(role, key, vars, { tone }));
  }
  let consecutiveDup = 0;
  for (let i = 1; i < draws.length; i++) {
    if (draws[i] === draws[i - 1]) consecutiveDup++;
  }
  const hasBad = draws.some(t => !t || /\{[a-zA-Z0-9_]+\}/.test(t) || t.includes('undefined') || t.includes('NaN'));
  return {
    firstCycleUnique: new Set(draws.slice(0, expectedCount)).size,
    consecutiveDup,
    hasBad
  };
}

console.log(JSON.stringify({
  secMatchWin: checkDeck('secretary', 'match_report_win', { compLabel: 'リーグ', oppName: 'ノースロンドン R', myScore: 2, oppScore: 1, resultLabel: '勝利' }, 'polite', 10),
  secOfficeMatch: checkDeck('secretary', 'office_match_day', { matchLabel: 'リーグ第10節' }, 'active', 10),
  mgrPostWin: checkDeck('manager', 'post_match_win', { oppName: 'リヴァプール A', myScore: 1, oppScore: 0 }, 'default', 10),
  plyRenew: checkDeck('player', 'contract_renewal_agreed', { clubName: 'ウエストロンドン B', wageText: '£90k/週', offeredYears: 3, newContractYears: 4 }, 'default', 9),
  coachRenew: checkDeck('coach', 'contract_renewed', { clubName: 'ウエストロンドン B', roleLabel: 'オフェンス', addedYears: 2, newYears: 3 }, 'default', 9),
  secIncomingOffer: checkDeck('secretary', 'incoming_offer', { buyerClubName: 'レアル M', playerText: 'CF K. Vance', feeClause: '（£45.0M）' }, 'calm', 8),
  secMonthlyDeficit: checkDeck('secretary', 'monthly_meeting_deficit', { year: 2026, month: 10 }, 'polite', 8),
  plyTransferCounter: checkDeck('player', 'transfer_terms_counter', { offeredWageText: '£60k/週', nextCounterWageText: '£72k/週', demandedYears: 3, rem: 2 }, 'default', 8),
  plyConsultDecline: checkDeck('player', 'consult_reply_transfer_decline', {}, 'default', 8),
  mgrGmProposalApprove: checkDeck('manager', 'gm_proposal_approve', { reasonText: '直近の調子が上向きです。', inName: 'K. Cole' }, 'default', 8),
  mgrConflictMediate: checkDeck('manager', 'conflict_reply_mediate', { coachName: 'R. Baker' }, 'default', 8),
  mgrBenchDefault: checkDeck('manager', 'consult_bench_callout', { inName: 'K. Cole', inAge: 26, slotPos: 'CM' }, 'default', 8),
  mgrBenchVeteran: checkDeck('manager', 'consult_bench_callout', { inName: 'J. Smith', inAge: 31, slotPos: 'CB' }, 'veteran', 8),
  coachConsultAccept: checkDeck('coach', 'consult_reply_accept', { inName: 'K. Cole' }, 'default', 8),
  coachConflictFitness: checkDeck('coach', 'conflict_reply_fitness_accept', {}, 'default', 8)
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
        for name, expected in [
            ('secMatchWin', 10),
            ('secOfficeMatch', 10),
            ('mgrPostWin', 10),
            ('plyRenew', 9),
            ('coachRenew', 9),
            ('secIncomingOffer', 8),
            ('secMonthlyDeficit', 8),
            ('plyTransferCounter', 8),
            ('plyConsultDecline', 8),
            ('mgrGmProposalApprove', 8),
            ('mgrConflictMediate', 8),
            ('mgrBenchDefault', 8),
            ('mgrBenchVeteran', 8),
            ('coachConsultAccept', 8),
            ('coachConflictFitness', 8),
        ]:
            self.assertEqual(res[name]['firstCycleUnique'], expected, f'{name}: {res[name]}')
            self.assertEqual(res[name]['consecutiveDup'], 0, f'{name}: {res[name]}')
            self.assertFalse(res[name]['hasBad'], f'{name}: {res[name]}')

        # 中堅・ベテラン向け consult_bench_callout に若手専用語が混入していないこと & 年齢分岐フック存在確認
        bench_variants = self.packs['manager']['entries']['consult_bench_callout']['variants']
        for tone in ('default', 'veteran'):
            for text in bench_variants[tone]:
                for youth_only in ('トップの基準', '伸び盛り', '若手に', 'ベテラン勢に引け'):
                    self.assertNotIn(youth_only, text, f'Youth-only phrase "{youth_only}" in consult_bench_callout.{tone}: {text}')
        self.assertIn("const isYoungCallout = candAge <= 22;", self.main_js)
        self.assertIn("const isVeteranCallout = candAge >= 29;", self.main_js)
        self.assertIn("isYoungCallout ? 'consult_youth_callout' : 'consult_bench_callout'", self.main_js)

        # 選手・コーチ相談の年齢・立場整合チェック
        for text in self.packs['player']['entries']['dropped_followup_compete']['variants']['young']:
            self.assertNotIn('{inName}さん', text)
            self.assertNotIn('{inName}選手', text)
        for text in self.packs['player']['entries']['drama_captain_reply_lead']['variants']['default']:
            self.assertNotIn('若い連中', text)
        self.assertIn("s.pos !== 'GK' && (s.fatigue || 0) >= 35", self.main_js)
        self.assertIn("if (p.isStarter && p.unhappyReason !== 'playing_time') return false;", self.main_js)
        self.assertIn("(captain.age || 25) >= 25 ? '若手への牽引役を託す' : 'チーム全体の牽引役を託す'", self.main_js)


if __name__ == '__main__':
    unittest.main()
