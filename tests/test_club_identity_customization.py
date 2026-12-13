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


def run_node_vm(test_js):
    node_exe = resolve_node_executable()
    bootstrap = r"""
const fs = require('fs');
const vm = require('vm');
const path = require('path');

function createDummyEl(id = '') {
  const classSet = new Set();
  const el = {
    id,
    value: '',
    textContent: '',
    innerHTML: '',
    checked: false,
    disabled: false,
    hidden: false,
    style: { setProperty: () => {} },
    dataset: {},
    children: [],
    scrollTop: 0,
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
      }
    },
    setAttribute: () => {},
    getAttribute: () => null,
    addEventListener: () => {},
    appendChild: (c) => { el.children.push(c); return c; },
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    getContext: () => ({
      clearRect: () => {},
      fillRect: () => {},
      beginPath: () => {},
      arc: () => {},
      closePath: () => {},
      fill: () => {},
      stroke: () => {},
      clip: () => {},
      save: () => {},
      restore: () => {},
      setTransform: () => {},
      drawImage: () => {}
    })
  };
  return el;
}

const docCache = new Map();
const sandbox = {
  console,
  Math,
  Date,
  JSON,
  Set,
  Map,
  Array,
  Object,
  Number,
  String,
  Boolean,
  RegExp,
  Error,
  Promise,
  parseInt,
  parseFloat,
  isNaN,
  isFinite,
  setTimeout: () => 0,
  clearTimeout: () => {},
  performance: { now: () => 0 },
  scrollTo: () => {},
  alert: () => {},
  confirm: () => true,
  indexedDB: null,
  location: { href: 'http://localhost/' },
  localStorage: {
    _data: new Map(),
    getItem(k) { return this._data.has(k) ? this._data.get(k) : null; },
    setItem(k, v) { this._data.set(k, String(v)); },
    removeItem(k) { this._data.delete(k); }
  },
  document: {
    readyState: 'complete',
    body: createDummyEl('body'),
    documentElement: createDummyEl('html'),
    getElementById: (id) => {
      if (!docCache.has(id)) docCache.set(id, createDummyEl(id));
      return docCache.get(id);
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: (tag) => createDummyEl(tag),
    addEventListener: () => {}
  },
  window: null,
  addEventListener: () => {},
  removeEventListener: () => {},
  setInterval: () => 0,
  clearInterval: () => {},
  matchMedia: () => ({ matches: false, addEventListener: () => {} }),
  requestAnimationFrame: (cb) => 0,
  cancelAnimationFrame: () => {},
  navigator: { userAgent: 'node-test' },
  SoundEngine: { playSfx: () => {}, playBgm: () => {}, unlock: () => {} },
  Stadium3DViewer: { mount: () => {}, unmount: () => {}, updateSeatMapState: () => {}, getViewMode: () => '2d', setViewMode: () => {}, is3dEnabled: () => false, is3dEnabledBySettings: () => false }
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

for (const fname of [
  'data.js',
  'national-teams.js',
  'competitions.js',
  'models.js',
  'avatar.js',
  'calendar-rules.js',
  'dialogue-loader.js',
  'secretary-dialogue.js',
  'storage.js',
  'match-engine.js',
  'main.js'
]) {
  const code = fs.readFileSync(path.join(process.cwd(), fname), 'utf8');
  vm.runInContext(code, sandbox, { filename: fname });
}
"""
    harness = bootstrap + "\nconst __testJs = " + json.dumps(test_js) + ";\nvm.runInContext(__testJs, sandbox, { filename: 'vm-identity-test.js' });\n"
    completed = subprocess.run(
        [node_exe, '-'],
        input=harness,
        text=True,
        capture_output=True,
        encoding='utf-8',
        cwd=ROOT_DIR,
        timeout=30,
    )
    if completed.returncode != 0:
        raise AssertionError(
            f'Node script failed (exit={completed.returncode})\nSTDOUT:\n{completed.stdout}\nSTDERR:\n{completed.stderr}'
        )
    return completed.stdout


class TestClubIdentityCustomization(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(os.path.join(ROOT_DIR, 'data.js'), 'r', encoding='utf-8') as f:
            cls.data_js = f.read()
        with open(os.path.join(ROOT_DIR, 'avatar.js'), 'r', encoding='utf-8') as f:
            cls.avatar_js = f.read()
        with open(os.path.join(ROOT_DIR, 'main.js'), 'r', encoding='utf-8') as f:
            cls.main_js = f.read()
        with open(os.path.join(ROOT_DIR, 'storage.js'), 'r', encoding='utf-8') as f:
            cls.storage_js = f.read()
        with open(os.path.join(ROOT_DIR, 'index.html'), 'r', encoding='utf-8') as f:
            cls.html = f.read()
        with open(os.path.join(ROOT_DIR, 'style.css'), 'r', encoding='utf-8') as f:
            cls.css = f.read()
        with open(os.path.join(ROOT_DIR, 'secretary-dialogue.js'), 'r', encoding='utf-8') as f:
            cls.sec_js = f.read()
        with open(os.path.join(ROOT_DIR, 'assets', 'dialogue', 'secretary.json'), 'r', encoding='utf-8') as f:
            cls.sec_json = json.load(f)

    def test_1_emblem_and_kit_parts_catalog_and_svg_rendering(self):
        """エンブレム12形状・16柄・31モチーフ・4帯、およびユニフォーム15柄・5襟・4袖がすべて有効なSVGを生成すること"""
        script = r"""
        const embCat = EMBLEM_PARTS_CATALOG;
        const kitCat = KIT_PARTS_CATALOG;
        const shapeSvgs = embCat.shapes.map(s => getClubEmblemSvgFromConfig({
          shape: s.id, primaryColor: '#1e3a8a', secondaryColor: '#ffffff', accentColor: '#f5c542',
          pattern: 'solid', motif: 'star-1', banner: 'band', code: 'TST'
        }, 48));
        const patSvgs = embCat.patterns.map(p => getClubEmblemSvgFromConfig({
          shape: 'shield', primaryColor: '#1e3a8a', secondaryColor: '#ffffff', accentColor: '#f5c542',
          pattern: p.id, motif: 'none', banner: 'band', code: 'TST'
        }, 48));
        const motifSvgs = embCat.motifs.map(m => getClubEmblemSvgFromConfig({
          shape: 'circle', primaryColor: '#c8102e', secondaryColor: '#ffffff', accentColor: '#f5c542',
          pattern: 'solid', motif: m.id, banner: 'ribbon', code: 'TST'
        }, 48));
        const bannerSvgs = embCat.banners.map(b => getClubEmblemSvgFromConfig({
          shape: 'crest', primaryColor: '#047857', secondaryColor: '#ffffff', accentColor: '#f5c542',
          pattern: 'stripes-vertical', motif: 'crown', banner: b.id, code: 'ABC'
        }, 48));

        const dummyClub = { id: 'custom_test', shortName: 'TST' };
        const dummyPlayer = { name: 'T. Test', pos: 'CM', squadNumber: 10 };
        const kitPatSvgs = kitCat.patterns.map(p => buildClubUniformSvg(dummyClub, dummyPlayer, {
          kitType: 'home',
          overrideKitSpec: { primary: '#1e3a8a', secondary: '#ffffff', accent: '#f5c542', pattern: p.id, collar: 'crew', sleeve: 'standard' }
        }));
        const collarSvgs = kitCat.collars.map(c => buildClubUniformSvg(dummyClub, dummyPlayer, {
          kitType: 'away',
          overrideKitSpec: { primary: '#f8fafc', secondary: '#c8102e', accent: '#111827', pattern: 'hoops', collar: c.id, sleeve: 'cuff' }
        }));
        const sleeveSvgs = kitCat.sleeves.map(s => buildClubUniformSvg(dummyClub, dummyPlayer, {
          kitType: 'away',
          overrideKitSpec: { primary: '#111827', secondary: '#2ecc71', accent: '#ffffff', pattern: 'sash-diagonal', collar: 'vneck', sleeve: s.id }
        }));

        const frontUniformSvg = buildClubUniformSvg(dummyClub, dummyPlayer, {
          kitType: 'home',
          viewSide: 'front',
          emblemConfig: {
            shape: 'shield', primaryColor: '#1e3a8a', secondaryColor: '#ffffff', accentColor: '#f5c542',
            pattern: 'solid', motif: 'star-1', banner: 'band', code: 'TST'
          },
          overrideKitSpec: { primary: '#1e3a8a', secondary: '#ffffff', accent: '#f5c542', pattern: 'stripes-vertical', collar: 'polo', sleeve: 'cuff' }
        });

        console.log(JSON.stringify({
          shapes: embCat.shapes.length,
          embPatterns: embCat.patterns.length,
          motifs: embCat.motifs.length,
          banners: embCat.banners.length,
          kitPatterns: kitCat.patterns.length,
          collars: kitCat.collars.length,
          sleeves: kitCat.sleeves.length,
          allShapeValid: shapeSvgs.every(x => x.includes('<svg') && x.includes('TST')),
          allPatValid: patSvgs.every(x => x.includes('<svg')),
          allMotifValid: motifSvgs.every(x => x.includes('<svg')),
          allBannerValid: bannerSvgs.every(x => x.includes('<svg')),
          noneBannerHidesText: !bannerSvgs[3].includes('>ABC<'),
          allKitPatValid: kitPatSvgs.every(x => x.includes('<svg') && x.includes('HOME')),
          allCollarValid: collarSvgs.every(x => x.includes('<svg') && x.includes('AWAY')),
          allSleeveValid: sleeveSvgs.every(x => x.includes('<svg')),
          frontHasFrontClass: frontUniformSvg.includes('is-front-view'),
          frontHasChestEmblem: frontUniformSvg.includes('uniform-chest-emblem'),
          frontHidesBackNumber: !frontUniformSvg.includes('>10<') && !frontUniformSvg.includes('T. TEST')
        }));
        """
        res = json.loads(run_node_vm(script).strip())
        self.assertEqual(res['shapes'], 12)
        self.assertEqual(res['embPatterns'], 16)
        self.assertEqual(res['motifs'], 31)
        self.assertEqual(res['banners'], 4)
        self.assertEqual(res['kitPatterns'], 15)
        self.assertEqual(res['collars'], 5)
        self.assertEqual(res['sleeves'], 4)
        for key in [
            'allShapeValid', 'allPatValid', 'allMotifValid', 'allBannerValid',
            'noneBannerHidesText', 'allKitPatValid', 'allCollarValid', 'allSleeveValid',
            'frontHasFrontClass', 'frontHasChestEmblem', 'frontHidesBackNumber'
        ]:
            self.assertTrue(res[key], f'Expected {key} to be True')

    def test_2_customization_lifecycle_period_sync_and_storage_persistence(self):
        """プレシーズン編集可・開幕後閲覧専用・来季再開・SNS発表・アバター色連動・セーブ/ロード保持を検証"""
        script = r"""
        setupNewGame('london_fc');
        gameState.pendingInitialStaffSetup = false;
        const pClub = getPlayerClub();
        const editablePreseason = isClubIdentityEditablePeriod();

        const nextEmb = {
          shape: 'octagon',
          primaryColor: '#047857',
          secondaryColor: '#f5c542',
          accentColor: '#ffffff',
          pattern: 'cross',
          motif: 'phoenix',
          banner: 'ribbon',
          code: 'LND'
        };
        const nextKit = {
          home: { primary: '#047857', secondary: '#ffffff', accent: '#f5c542', pattern: 'hoops', collar: 'polo', sleeve: 'raglan' },
          away: { primary: '#f8fafc', secondary: '#047857', accent: '#111827', pattern: 'sash-diagonal', collar: 'vneck', sleeve: 'stripe' }
        };

        const beforeSnsCount = (gameState.snsFeed || []).length;
        applyPlayerClubIdentity(pClub, nextEmb, nextKit);
        const afterSnsCount = (gameState.snsFeed || []).length;
        const snsHasOfficialPost = (gameState.snsFeed || []).some(p => p && p.authorType === 'official' && (p.body || '').includes('エンブレム'));

        const resolvedByIdEmb = resolveClubEmblemConfig('london_fc');
        const resolvedByIdKit = resolveClubKit('london_fc');
        const matchKits = resolveMatchKits({ id: 'dummy_dark', primaryColor: '#047857', secondaryColor: '#ffffff' }, pClub);
        const avatarKit = getAvatarKitColors(pClub.players[0], pClub);
        const homeUniformSvg = buildClubUniformSvg(pClub, pClub.players[0], { kitType: 'home' });
        const awayUniformSvg = buildClubUniformSvg(pClub, pClub.players[0], { kitType: 'away' });

        // セーブ -> ロードで CLUB_EMBLEM_MAP / CLUB_KIT_MAP に上書きされないこと
        saveGameToStorage(true);
        pClub.emblem = null;
        pClub.kit = null;
        const loaded = loadGameFromStorage();
        const reloadedClub = getPlayerClub();
        const reloadedEmb = resolveClubEmblemConfig(reloadedClub);
        const reloadedKit = resolveClubKit(reloadedClub);

        // 開幕日以降は編集不可になること
        const kickoffIdx = resolveSeasonKickoffDayIndex();
        gameState.currentDayIndex = kickoffIdx != null ? kickoffIdx : 99;
        const editableAfterKickoff = isClubIdentityEditablePeriod();

        // オフシーズン終了 -> startNextSeason で再び編集可能になること
        gameState.isSeasonOver = true;
        const editableSeasonOver = isClubIdentityEditablePeriod();
        startNextSeason();
        const editableNextPreseason = isClubIdentityEditablePeriod();

        console.log(JSON.stringify({
          editablePreseason,
          afterSnsGreater: afterSnsCount > beforeSnsCount,
          snsHasOfficialPost,
          resolvedCode: resolvedByIdEmb.code,
          resolvedShape: resolvedByIdEmb.shape,
          resolvedHomePat: resolvedByIdKit.home.pattern,
          resolvedAwayPrimary: resolvedByIdKit.away.primary,
          clashSwitchedToAway: matchKits.away.primary === '#f8fafc',
          avatarKitMain: avatarKit[0],
          avatarKitPat: avatarKit[2],
          homeHasHoopsColor: homeUniformSvg.includes('#047857'),
          awayHasAwayColor: awayUniformSvg.includes('#f8fafc'),
          loaded,
          reloadedCode: reloadedEmb.code,
          reloadedShape: reloadedEmb.shape,
          reloadedHomePat: reloadedKit.home.pattern,
          reloadedAwayCollar: reloadedKit.away.collar,
          editableAfterKickoff,
          editableSeasonOver,
          editableNextPreseason
        }));
        """
        res = json.loads(run_node_vm(script).strip())
        self.assertTrue(res['editablePreseason'])
        self.assertTrue(res['afterSnsGreater'])
        self.assertTrue(res['snsHasOfficialPost'])
        self.assertEqual(res['resolvedCode'], 'LND')
        self.assertEqual(res['resolvedShape'], 'octagon')
        self.assertEqual(res['resolvedHomePat'], 'hoops')
        self.assertEqual(res['resolvedAwayPrimary'], '#f8fafc')
        self.assertTrue(res['clashSwitchedToAway'])
        self.assertEqual(res['avatarKitMain'], '#047857')
        self.assertEqual(res['avatarKitPat'], 'hoops')
        self.assertTrue(res['homeHasHoopsColor'])
        self.assertTrue(res['awayHasAwayColor'])
        self.assertTrue(res['loaded'])
        self.assertEqual(res['reloadedCode'], 'LND')
        self.assertEqual(res['reloadedShape'], 'octagon')
        self.assertEqual(res['reloadedHomePat'], 'hoops')
        self.assertEqual(res['reloadedAwayCollar'], 'vneck')
        self.assertFalse(res['editableAfterKickoff'])
        self.assertFalse(res['editableSeasonOver'])
        self.assertTrue(res['editableNextPreseason'])

    def test_3_secretary_report_and_emblem_terminology_compliance(self):
        """新シーズン開始時の秘書報告（ブリーフィング・受信箱・アドバイス）および「エンブレム」統一・規約遵守を検証"""
        # 1. HTML / UIラベルが「ロゴ」ではなく「エンブレム」になっていること
        self.assertIn('id="club-identity-modal"', self.html)
        self.assertIn('エンブレム・ユニフォーム', self.html)
        self.assertNotIn('ロゴ・ユニフォーム', self.html)
        self.assertNotIn('ロゴ・ユニフォーム', self.main_js)

        # 2. 絵文字・★・メタ角括弧が新規HTML/CSS/セリフに混入していないこと（閉じるボタン標準記号 '✕' は除外）
        emoji_re = re.compile(r'[\U0001F300-\U0001FAFF\u2600-\u27BF]')
        modal_html = self.html[self.html.index('id="club-identity-modal"'):self.html.index('id="secretary-select-modal"')]
        self.assertIsNone(emoji_re.search(modal_html.replace('✕', '')), 'club-identity-modal must not contain emojis')
        self.assertIsNone(emoji_re.search(self.sec_js), 'secretary-dialogue.js must not contain emojis')
        self.assertNotIn('★', self.html)
        self.assertNotIn('★', self.data_js)
        self.assertNotIn('★', self.avatar_js)

        # 3. 秘書JSON・JSにエンブレム・ユニフォーム報告が3口調すべてで入っていること
        for entry_key in ['club_opening_first', 'club_opening_season', 'office_preseason_identity']:
            entry = self.sec_json['entries'][entry_key]
            for tone in ['polite', 'active', 'calm']:
                joined = ' '.join(
                    p if isinstance(p, str) else ' '.join(p)
                    for p in entry['variants'][tone]
                )
                self.assertIn('エンブレム', joined, f'{entry_key}.{tone} must mention エンブレム')
                self.assertIn('ユニフォーム', joined, f'{entry_key}.{tone} must mention ユニフォーム')
                self.assertNotIn('ロゴ', joined, f'{entry_key}.{tone} must use エンブレム instead of ロゴ')

        # 4. main.js に秘書受信箱メッセージ・業務タスクが組込まれ、指導体制始動モーダルのボタンを増やしていないこと・プレビューが単体かつ前側表示であること
        self.assertIn("actionType: 'open-club-identity'", self.main_js)
        self.assertIn("action: 'open-club-identity'", self.main_js)
        self.assertIn("title: 'エンブレム・ユニフォーム設定'", self.main_js)
        self.assertNotIn('club-identity-mini-trio', self.html)
        self.assertNotIn('club-identity-mini-trio', self.main_js)
        self.assertIn("viewSide: 'front'", self.main_js)
        briefing_fn = self.main_js[self.main_js.index('function showSecretaryClubOpeningBriefing('):self.main_js.index('function showInfoPopup(')]
        self.assertNotIn('openClubIdentityModal', briefing_fn)


if __name__ == '__main__':
    unittest.main()
