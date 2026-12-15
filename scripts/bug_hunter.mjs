import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();

const SCRIPT_FILES = [
  'data.js',
  'calendar-rules.js',
  'national-teams.js',
  'avatar.js',
  'models.js',
  'career_patterns.js',
  'market_value_patterns.js',
  'competitions.js',
  'match-engine.js',
  'storage.js',
  'audio.js',
  'cinematic.js',
  'dialogue-loader.js',
  'secretary-dialogue.js',
  'stadium-3d.js',
  'main.js',
];

function createMockElement(tagName = 'div', id = '') {
  const classes = new Set();
  const attrs = new Map();
  const children = [];
  const el = {
    tagName: String(tagName).toUpperCase(),
    id,
    dataset: {},
    style: {
      setProperty() {},
      removeProperty() {},
    },
    innerHTML: '',
    textContent: '',
    value: '',
    checked: false,
    disabled: false,
    scrollTop: 0,
    scrollLeft: 0,
    scrollWidth: 100,
    scrollHeight: 100,
    clientWidth: 100,
    clientHeight: 100,
    offsetWidth: 100,
    offsetHeight: 100,
    isConnected: true,
    parentNode: null,
    parentElement: null,
    children,
    options: [],
    className: '',
    classList: {
      add(...cs) { cs.forEach(c => classes.add(c)); el.className = [...classes].join(' '); },
      remove(...cs) { cs.forEach(c => classes.delete(c)); el.className = [...classes].join(' '); },
      toggle(c, force) {
        if (force === undefined) {
          if (classes.has(c)) { classes.delete(c); return false; }
          classes.add(c); return true;
        }
        if (force) classes.add(c); else classes.delete(c);
        el.className = [...classes].join(' ');
        return Boolean(force);
      },
      contains(c) { return classes.has(c); },
      [Symbol.iterator]() { return classes[Symbol.iterator](); },
    },
    setAttribute(k, v) { attrs.set(k, String(v)); if (k === 'id') el.id = String(v); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    hasAttribute(k) { return attrs.has(k); },
    removeAttribute(k) { attrs.delete(k); },
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() { return true; },
    appendChild(child) {
      if (child) {
        child.parentNode = el;
        child.parentElement = el;
        children.push(child);
      }
      return child;
    },
    removeChild(child) {
      const idx = children.indexOf(child);
      if (idx >= 0) children.splice(idx, 1);
      if (child) { child.parentNode = null; child.parentElement = null; }
      return child;
    },
    remove() {
      if (el.parentNode && el.parentNode.removeChild) el.parentNode.removeChild(el);
    },
    insertAdjacentElement() {},
    insertAdjacentHTML() {},
    querySelector() { return null; },
    querySelectorAll() { return []; },
    closest() { return null; },
    focus() {},
    blur() {},
    click() {},
    scrollIntoView() {},
    getBoundingClientRect() { return { top: 0, left: 0, right: 100, bottom: 100, width: 100, height: 100 }; },
    getContext() {
      return {
        clearRect() {}, fillRect() {}, strokeRect() {}, beginPath() {}, closePath() {},
        moveTo() {}, lineTo() {}, arc() {}, fill() {}, stroke() {}, save() {}, restore() {},
        translate() {}, scale() {}, rotate() {}, setTransform() {}, resetTransform() {},
        drawImage() {}, fillText() {}, strokeText() {}, quadraticCurveTo() {}, bezierCurveTo() {},
        ellipse() {}, rect() {}, clip() {},
        measureText() { return { width: 10 }; },
        createLinearGradient() { return { addColorStop() {} }; },
        createRadialGradient() { return { addColorStop() {} }; },
        imageSmoothingEnabled: false,
      };
    },
    toDataURL() { return 'data:image/png;base64,'; },
  };
  return el;
}

function createSandbox() {
  const lsMap = new Map();
  const localStorage = {
    getItem(k) { return lsMap.has(k) ? lsMap.get(k) : null; },
    setItem(k, v) { lsMap.set(String(k), String(v)); },
    removeItem(k) { lsMap.delete(String(k)); },
    clear() { lsMap.clear(); },
    get length() { return lsMap.size; },
  };

  const elementsById = new Map();
  const body = createMockElement('body');
  const documentElement = createMockElement('html');

  const document = {
    readyState: 'complete',
    visibilityState: 'visible',
    hidden: false,
    body,
    documentElement,
    head: createMockElement('head'),
    createElement(tag) { return createMockElement(tag); },
    createTextNode(t) { return { textContent: t }; },
    getElementById(id) {
      if (!elementsById.has(id)) {
        const el = createMockElement('div', id);
        if (id.includes('modal') || id.includes('overlay')) el.classList.add('hidden');
        elementsById.set(id, el);
      }
      return elementsById.get(id);
    },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    addEventListener() {},
    removeEventListener() {},
  };

  const sandbox = {
    console,
    Math,
    Date,
    JSON,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Set,
    Map,
    WeakMap,
    WeakSet,
    RegExp,
    Error,
    TypeError,
    RangeError,
    Promise,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    encodeURIComponent,
    decodeURIComponent,
    structuredClone: globalThis.structuredClone,
    setTimeout: (fn) => { return 0; },
    clearTimeout() {},
    setInterval: () => 0,
    clearInterval() {},
    requestAnimationFrame: () => 0,
    cancelAnimationFrame() {},
    performance: { now: () => Date.now() },
    localStorage,
    document,
    navigator: { userAgent: 'BugHunter/1.0', storage: { persist: () => Promise.resolve(true) } },
    location: { protocol: 'file:', href: 'file:///index.html', hostname: '' },
    innerWidth: 1280,
    innerHeight: 800,
    devicePixelRatio: 1,
    scrollY: 0,
    pageYOffset: 0,
    scrollTo() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() { return true; },
    alert() {},
    confirm: () => true,
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    getComputedStyle: () => ({ overflowX: 'visible', overflowY: 'visible' }),
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    Audio: class { play() { return Promise.resolve(); } pause() {} addEventListener() {} },
    URLSearchParams,
    Intl,
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;

  const ctx = vm.createContext(sandbox);
  for (const file of SCRIPT_FILES) {
    const code = fs.readFileSync(path.join(ROOT, file), 'utf8');
    vm.runInContext(code, ctx, { filename: file });
  }
  vm.runInContext(`
    globalThis.__getGameState = () => gameState;
    globalThis.__setFastForward = (v) => { isFastForwardingSeason = Boolean(v); };
    globalThis.__getFastForward = () => isFastForwardingSeason;
    Object.defineProperty(globalThis, 'gameState', {
      get() { return gameState; },
      configurable: true
    });
    Object.defineProperty(globalThis, 'isFastForwardingSeason', {
      get() { return isFastForwardingSeason; },
      set(v) { isFastForwardingSeason = Boolean(v); },
      configurable: true
    });
  `, ctx);
  return { ctx, localStorage, elementsById };
}

// ---------------------------------------------------------------------------
// 結果収集器（重複集約して見やすく出力）
// ---------------------------------------------------------------------------
const findings = [];
const findingKeyMap = new Map();

function recordFinding(category, severity, timing, target, detail) {
  const key = `${category}|${detail.replace(/\d+/g, '#')}`;
  if (!findingKeyMap.has(key)) {
    const entry = { category, severity, count: 1, firstTiming: timing, firstTarget: target, detail, samples: [`${timing} [${target}]`] };
    findingKeyMap.set(key, entry);
    findings.push(entry);
  } else {
    const entry = findingKeyMap.get(key);
    entry.count++;
    if (entry.samples.length < 3) entry.samples.push(`${timing} [${target}]`);
  }
}

// ---------------------------------------------------------------------------
// 不変条件チェッカー
// ---------------------------------------------------------------------------
function checkInvariants(ctx, timing, opts = {}) {
  const gs = ctx.gameState;
  const allClubs = ctx.getAllManagedLeagueClubs ? ctx.getAllManagedLeagueClubs() : (gs.clubs || []);
  const playerClub = ctx.getPlayerClub ? ctx.getPlayerClub() : null;

  // 1. クラブ単位チェック
  const seenClubIds = new Set();
  const globalPlayerOwners = new Map(); // playerId -> [{ clubId, isLoanOut }]

  for (const c of allClubs) {
    if (!c) {
      recordFinding('CLUB_NULL', '致命的', timing, 'allClubs', 'null/undefined クラブが配列に混入');
      continue;
    }
    if (seenClubIds.has(c.id)) {
      recordFinding('CLUB_DUP_ID', '致命的', timing, c.id, `クラブID重複: ${c.id} (${c.name})`);
    }
    seenClubIds.add(c.id);

    const numFields = ['funds', 'supporters', 'played', 'won', 'drawn', 'lost', 'gf', 'ga', 'gd', 'pts', 'boardConfidence'];
    for (const f of numFields) {
      const v = c[f];
      if (typeof v !== 'number' || !Number.isFinite(v)) {
        recordFinding('CLUB_NUM_INVALID', '致命的', timing, `${c.id}.${f}`, `クラブ数値フィールド異常: ${f}=${String(v)}`);
      }
    }
    if (typeof c.supporters === 'number' && c.supporters < 0) {
      recordFinding('CLUB_NEG_VAL', '中', timing, c.id, `supporters が負数: ${c.supporters}`);
    }
    if (typeof c.played === 'number' && (c.won + c.drawn + c.lost !== c.played)) {
      recordFinding('CLUB_MATCH_SUM', '致命的', timing, c.id, `勝敗分合計不一致: played=${c.played}, W+D+L=${c.won + c.drawn + c.lost}`);
    }
    if (typeof c.gf === 'number' && typeof c.ga === 'number' && (c.gf - c.ga !== c.gd)) {
      recordFinding('CLUB_GD_MISMATCH', '中', timing, c.id, `得失点差不一致: gf=${c.gf}, ga=${c.ga}, gd=${c.gd}`);
    }
    if (typeof c.transferBudget === 'number' && (Number.isNaN(c.transferBudget) || c.transferBudget < 0)) {
      recordFinding('CLUB_BUDGET_INVALID', '中', timing, c.id, `transferBudget 異常: ${c.transferBudget}`);
    }
    if (typeof c.wageBudgetWeekly === 'number' && (Number.isNaN(c.wageBudgetWeekly) || c.wageBudgetWeekly < 0)) {
      recordFinding('CLUB_BUDGET_INVALID', '中', timing, c.id, `wageBudgetWeekly 異常: ${c.wageBudgetWeekly}`);
    }
    if (c.isPlayer && typeof c.transferBudget === 'number' && typeof c.funds === 'number' && c.funds >= 0 && c.transferBudget > c.funds + 1) {
      recordFinding('BUDGET_EXCEEDS_FUNDS', '中', timing, c.id, `transferBudget(${c.transferBudget}) > funds(${c.funds})`);
    }

    // 選手配列チェック
    if (!Array.isArray(c.players)) continue;
    const activePlayers = c.players.filter(p => p && !p.isRetired && !(p.loanStatus && p.loanStatus.isLoanOut));
    if (activePlayers.length > 0) {
      if (activePlayers.length < 11) {
        recordFinding('SQUAD_UNDER_11', '致命的', timing, c.id, `実働選手11名未満: ${activePlayers.length}名`);
      }
      const starters = activePlayers.filter(p => p.isStarter);
      if (starters.length !== 11) {
        recordFinding('STARTERS_COUNT', '致命的', timing, c.id, `スタメン人数が11名でない: ${starters.length}名 (isPlayer=${Boolean(c.isPlayer)})`);
      }
      const starterGks = starters.filter(p => p.pos === 'GK' || p.assignedPos === 'GK');
      if (starterGks.length !== 1) {
        recordFinding('STARTER_GK_COUNT', '中', timing, c.id, `スタメンGKが1名でない: ${starterGks.length}名 (isPlayer=${Boolean(c.isPlayer)})`);
      }
    }

    const usedNums = new Set();
    const retiredSet = new Set((c.retiredNumbers || []).map(r => Number(r && r.number)).filter(Boolean));

    for (const p of c.players) {
      if (!p) {
        recordFinding('PLAYER_NULL', '致命的', timing, c.id, 'club.players に null 混入');
        continue;
      }
      if (!globalPlayerOwners.has(p.id)) globalPlayerOwners.set(p.id, []);
      globalPlayerOwners.get(p.id).push({ clubId: c.id, isLoanOut: Boolean(p.loanStatus && p.loanStatus.isLoanOut) });

      const pNums = ['age', 'atk', 'def', 'sta', 'wage', 'salary', 'contractYears', 'fatigue', 'appearances', 'goals', 'assists', 'totalRating'];
      for (const pf of pNums) {
        const pv = p[pf];
        if (typeof pv !== 'number' || !Number.isFinite(pv)) {
          recordFinding('PLAYER_NUM_INVALID', '致命的', timing, `${c.id}/${p.id}.${pf}`, `選手数値異常: ${pf}=${String(pv)}`);
        } else if ((pf === 'atk' || pf === 'def' || pf === 'sta') && (pv < 1 || pv > 99)) {
          recordFinding('PLAYER_STAT_RANGE', '中', timing, `${c.id}/${p.id}.${pf}`, `能力値範囲外: ${pf}=${pv}`);
        } else if ((pf === 'age' || pf === 'wage' || pf === 'salary' || pf === 'appearances' || pf === 'goals' || pf === 'assists') && pv < 0) {
          recordFinding('PLAYER_NEG_VAL', '中', timing, `${c.id}/${p.id}.${pf}`, `選手フィールド負数: ${pf}=${pv}`);
        }
      }

      if (c.isPlayer && !p.isRetired && !(p.loanStatus && p.loanStatus.isLoanOut)) {
        const sn = Number(p.squadNumber);
        if (sn && usedNums.has(sn)) {
          recordFinding('SQUAD_NUM_DUP', '中', timing, `${c.id}/#${sn}`, `背番号重複: #${sn} (${p.name})`);
        }
        if (sn) usedNums.add(sn);
        if (sn && retiredSet.has(sn)) {
          recordFinding('RETIRED_NUM_USED', '中', timing, `${c.id}/#${sn}`, `永久欠番を現役選手が着用: #${sn} (${p.name})`);
        }
      }

      // 市場価値・移籍金の NaN チェック
      const mv = ctx.calculatePlayerMarketValue(p);
      const tf = ctx.calculateTransferFee(p);
      if (!Number.isFinite(mv) || mv < 0) {
        recordFinding('MARKET_VAL_NAN', '致命的', timing, `${c.id}/${p.id}`, `calculatePlayerMarketValue異常: ${mv}`);
      }
      if (!Number.isFinite(tf) || tf < 0) {
        recordFinding('TRANSFER_FEE_NAN', '致命的', timing, `${c.id}/${p.id}`, `calculateTransferFee異常: ${tf}`);
      }
    }

    // ユース年齢チェック
    if (Array.isArray(c.youthSquad)) {
      for (const y of c.youthSquad) {
        if (!y) continue;
        if (typeof y.age !== 'number' || !Number.isFinite(y.age)) {
          recordFinding('YOUTH_AGE_INVALID', '中', timing, `${c.id}/${y.id}`, `ユース年齢異常: ${y.age}`);
        }
        if (c.isPlayer && y.age >= 22 && !gs.isSeasonOver) {
          recordFinding('YOUTH_OVERAGE', '中', timing, `${c.id}/${y.id}`, `22歳以上のユースがシーズン中に残留: ${y.name} (${y.age}歳)`);
        }
      }
    }
  }

  // 2. 選手ID重複チェック（複数クラブ同時所属）
  for (const [pid, owners] of globalPlayerOwners.entries()) {
    const activeOwners = owners.filter(o => !o.isLoanOut);
    if (activeOwners.length > 1) {
      recordFinding('PLAYER_DUP_CLUB', '致命的', timing, pid, `選手IDが複数クラブに同時所属: ${activeOwners.map(o => o.clubId).join(', ')}`);
    }
  }

  // 市場＆欧州リストとの重複チェック
  const marketIds = new Set();
  for (const mp of (gs.transferMarket || [])) {
    if (!mp) continue;
    if (marketIds.has(mp.id)) {
      recordFinding('MARKET_DUP_ID', '中', timing, mp.id, `transferMarket 内でID重複: ${mp.id}`);
    }
    marketIds.add(mp.id);
    if (globalPlayerOwners.has(mp.id)) {
      recordFinding('MARKET_CLUB_OVERLAP', '致命的', timing, mp.id, `クラブ所属選手が transferMarket にも重複存在`);
    }
  }

  // 3. オファー孤立チェック
  if (playerClub) {
    const pIds = new Set((playerClub.players || []).map(p => p && p.id));
    for (const o of (gs.incomingOffers || [])) {
      if (o && ['pending', 'negotiating', 'cpu_revised', 'counter_agreed', 'personal_terms'].includes(o.status)) {
        if (!pIds.has(o.playerId)) {
          recordFinding('ORPHAN_INCOMING_OFFER', '中', timing, o.id, `退団済選手(${o.playerId})へのアクティブ受信オファーが残留 (status=${o.status})`);
        }
      }
    }
  }

  // 4. D2-D4 スケジュール整合性チェック
  const pDiv = ctx.getPlayerDivision ? ctx.getPlayerDivision() : 'd1';
  if (pDiv !== 'd1' && gs.competitions) {
    const compKey = pDiv === 'd2' ? 'championship' : (pDiv === 'd3' ? 'leagueOne' : 'leagueTwo');
    const comp = gs.competitions[compKey];
    if (comp && Array.isArray(comp.schedule) && Array.isArray(gs.schedule)) {
      if (comp.schedule !== gs.schedule) {
        const w0a = JSON.stringify((gs.schedule[0] || []).map(m => `${m.homeId}-${m.awayId}`));
        const w0b = JSON.stringify((comp.schedule[0] || []).map(m => `${m.homeId}-${m.awayId}`));
        if (w0a !== w0b) {
          recordFinding('LOWER_DIV_SCHEDULE_SPLIT', '致命的', timing, compKey, `gameState.schedule と competitions.${compKey}.schedule が別スケジュールに分裂`);
        }
      }
    }
  }

  // 5. シーズン終了時の全ディビジョン試合数チェック
  if (opts.isSeasonEnd) {
    const divExpect = [
      { key: 'd1', clubs: gs.clubs || [], expected: 38 },
      { key: 'd2', clubs: gs.competitions?.championship?.clubs || [], expected: 46 },
      { key: 'd3', clubs: gs.competitions?.leagueOne?.clubs || [], expected: 46 },
      { key: 'd4', clubs: gs.competitions?.leagueTwo?.clubs || [], expected: 46 },
    ];
    for (const d of divExpect) {
      const bad = d.clubs.filter(c => c && c.played !== d.expected);
      if (bad.length > 0) {
        recordFinding('SEASON_END_MATCH_COUNT', '致命的', timing, d.key, `シーズン終了時に${d.key}の試合数が${d.expected}でないクラブが${bad.length}件 (例: ${bad[0].id} played=${bad[0].played})`);
      }
    }
    // 昇降格結果の検証
    const rel = gs.lastPromotionRelegation;
    if (!rel) {
      recordFinding('NO_PROMO_REL', '致命的', timing, 'seasonEnd', 'シーズン終了時に lastPromotionRelegation が未生成');
    }
  }
}

// ---------------------------------------------------------------------------
// テスト1: 長期進行ストレステスト
// ---------------------------------------------------------------------------
function runLongTermStressTest(label, clubId, seasonsToRun) {
  console.log(`\n=== [TEST 1: ${label}] Club=${clubId}, Seasons=${seasonsToRun} ===`);
  const { ctx } = createSandbox();
  try {
    ctx.setupNewGame(clubId);
    // 開幕前必須設定を解除して自動進行できるようにする
    ctx.gameState.pendingInitialStaffSetup = false;
    ctx.gameState.pendingCommercialSetup = false;
    ctx.gameState.pendingSponsorSlots = [];
    ctx.gameState.sponsorWindowClosed = true;
    ctx.isFastForwardingSeason = true;
  } catch (e) {
    recordFinding('SETUP_THROW', '致命的', `${label}/setup`, clubId, `setupNewGame 例外: ${e.message}`);
    return;
  }

  checkInvariants(ctx, `${label}/S1/init`);

  for (let s = 1; s <= seasonsToRun; s++) {
    let safety = 0;
    let lastCheckedWeek = -1;
    const sStart = Date.now();
    while (!ctx.gameState.isSeasonOver && !ctx.gameState.isGameOver && safety < 420) {
      safety++;
      const stepT0 = Date.now();
      const beforeDay = ctx.gameState.currentDayIndex;
      if (safety % 30 === 0 || safety <= 3) {
        console.log(`  [${label} S${s}] step=${safety} day=${beforeDay} week=${ctx.gameState.currentWeek}/${ctx.gameState.totalWeeks} (${((Date.now() - sStart) / 1000).toFixed(1)}s)`);
      }
      try {
        // デッドラインデー時間制なら24時まで回す
        if (typeof ctx.isDeadlineDayHourlyActive === 'function' && ctx.isDeadlineDayHourlyActive()) {
          let hGuard = 0;
          while (ctx.isDeadlineDayHourlyActive() && hGuard < 20) {
            hGuard++;
            ctx.advanceDeadlineHour(true);
          }
        }
        ctx.advanceOneSkipDay(null);
      } catch (e) {
        recordFinding('DAY_ADVANCE_THROW', '致命的', `${label}/S${s}/day${ctx.gameState.currentDayIndex}`, clubId, `日次進行例外: ${e.message} (${(e.stack || '').split('\n')[1]?.trim() || ''})`);
        break;
      }

      if (ctx.gameState.currentWeek !== lastCheckedWeek && ctx.gameState.currentWeek % 10 === 0) {
        lastCheckedWeek = ctx.gameState.currentWeek;
        checkInvariants(ctx, `${label}/S${s}/W${ctx.gameState.currentWeek}`);
      }
    }

    if (!ctx.gameState.isSeasonOver && !ctx.gameState.isGameOver) {
      recordFinding('SEASON_STALL', '致命的', `${label}/S${s}`, clubId, `420日進めてもシーズン終了しない (dayIndex=${ctx.gameState.currentDayIndex}/${ctx.gameState.calendar?.length}, week=${ctx.gameState.currentWeek}/${ctx.gameState.totalWeeks})`);
      break;
    }

    const pClub = ctx.getPlayerClub();
    console.log(`  Season ${s} ended: div=${ctx.getPlayerDivision()}, played=${pClub?.played}, pts=${pClub?.pts}, funds=${pClub?.funds}, gameOver=${ctx.gameState.isGameOver}`);
    checkInvariants(ctx, `${label}/S${s}/end`, { isSeasonEnd: true });

    // セーブ＆ロード往復チェック（毎シーズン末）
    try {
      const saved = ctx.saveGameToStorage(true, 1);
      if (!saved) {
        recordFinding('SAVE_FAILED', '中', `${label}/S${s}/save`, clubId, 'saveGameToStorage が false を返した');
      }
    } catch (e) {
      recordFinding('SAVE_THROW', '致命的', `${label}/S${s}/save`, clubId, `saveGameToStorage 例外: ${e.message}`);
    }

    if (ctx.gameState.isGameOver) {
      console.log(`  Season ${s} reached Game Over (expected possible on relegation/bankruptcy). Stopping.`);
      break;
    }

    if (s < seasonsToRun) {
      try {
        ctx.startNextSeason();
        ctx.gameState.pendingInitialStaffSetup = false;
        ctx.gameState.pendingCommercialSetup = false;
        ctx.gameState.pendingSponsorSlots = [];
        ctx.gameState.sponsorWindowClosed = true;
        ctx.isFastForwardingSeason = true;
        checkInvariants(ctx, `${label}/S${s + 1}/start`);
      } catch (e) {
        recordFinding('NEXT_SEASON_THROW', '致命的', `${label}/S${s}->S${s + 1}`, clubId, `startNextSeason 例外: ${e.message} (${(e.stack || '').split('\n')[1]?.trim() || ''})`);
        break;
      }
    }
  }
}

// ---------------------------------------------------------------------------
// テスト3-1: 欠損した旧セーブデータのロード & スロット切替汚染テスト
// ---------------------------------------------------------------------------
function runLegacySaveAndSlotTests() {
  console.log('\n=== [TEST 3-1: Legacy Save Load & Slot Isolation] ===');
  const { ctx, localStorage } = createSandbox();
  ctx.setupNewGame('london_fc');

  // 欠損だらけの旧セーブを Slot 1 に作成
  const minimalClubs = ctx.gameState.clubs.slice(0, 20).map(c => {
    const clone = JSON.parse(JSON.stringify(c));
    delete clone.commercial;
    delete clone.transferBudget;
    delete clone.wageBudgetWeekly;
    delete clone.psrHistory;
    delete clone.sponsors;
    delete clone.retiredNumbers;
    delete clone.activeDramaPromises;
    return clone;
  });

  const legacyPayload = {
    version: '0.9.0',
    slotId: 1,
    savedAt: Date.now(),
    playerIdCounter: 9999,
    state: {
      gmName: 'Legacy GM',
      selectedClubId: 'london_fc',
      season: 2,
      currentWeek: 5,
      totalWeeks: 38,
      isSeasonOver: false,
      isGameOver: false,
      managerDelegationEnabled: false, // 保存時に false だった設定
      clubs: minimalClubs,
      schedule: ctx.gameState.schedule,
      calendar: ctx.gameState.calendar,
      competitions: {
        championsCup: ctx.gameState.competitions.championsCup,
        europaCup: ctx.gameState.competitions.europaCup,
        conferenceCup: ctx.gameState.competitions.conferenceCup,
        leagueCup: ctx.gameState.competitions.leagueCup,
        nationalCup: ctx.gameState.competitions.nationalCup,
        championship: ctx.gameState.competitions.championship,
        // leagueOne, leagueTwo, leagueTrophy を意図的に欠損させる
      },
      currentDayIndex: 40,
      transferMarket: [],
      freeAgents: [{ id: 'legacy_fa_1', name: 'Old FA', pos: 'CF', age: 27, atk: 70, def: 40, sta: 70, pastClubs: ['マンチェスター・B'] }],
    }
  };
  localStorage.setItem('my_football_gm_save_v1', JSON.stringify(legacyPayload));

  // スロット切替汚染チェック用に現在の gameState へダミー非保存フィールドをセット
  ctx.gameState.monthlyGrowthLog = [{ id: 'stale_from_prev_slot', name: 'Stale' }];
  ctx.gameState.pendingManagerRenewalDecision = { managerId: 'stale_mgr' };

  let loaded = false;
  try {
    loaded = ctx.loadGameFromStorage(1);
  } catch (e) {
    recordFinding('LEGACY_LOAD_THROW', '致命的', 'legacy-load', 'slot1', `旧セーブ読込例外: ${e.message}`);
  }
  if (!loaded) {
    recordFinding('LEGACY_LOAD_FALSE', '致命的', 'legacy-load', 'slot1', '旧セーブ読込が false を返した');
  } else {
    if (!ctx.gameState.competitions.leagueOne) {
      recordFinding('LEGACY_L1_UNDEFINED', '致命的', 'legacy-load', 'competitions.leagueOne', '旧セーブ互換補完後 competitions.leagueOne が undefined になっている');
    }
    if (!ctx.gameState.competitions.leagueTwo) {
      recordFinding('LEGACY_L2_UNDEFINED', '致命的', 'legacy-load', 'competitions.leagueTwo', '旧セーブ互換補完後 competitions.leagueTwo が undefined になっている');
    }
    if (ctx.gameState.managerDelegationEnabled !== false) {
      recordFinding('LEGACY_DELEGATION_OVERWRITE', '中', 'legacy-load', 'managerDelegationEnabled', '保存されていた managerDelegationEnabled=false がロード時に true へ強制上書きされた');
    }
    if (Array.isArray(ctx.gameState.monthlyGrowthLog) && ctx.gameState.monthlyGrowthLog.some(x => x.id === 'stale_from_prev_slot')) {
      recordFinding('SLOT_CONTAMINATION', '致命的', 'legacy-load', 'monthlyGrowthLog', '前スロットの非保存フィールド monthlyGrowthLog がロード後も残留・汚染している');
    }
    if (ctx.gameState.pendingManagerRenewalDecision && ctx.gameState.pendingManagerRenewalDecision.managerId === 'stale_mgr') {
      recordFinding('SLOT_CONTAMINATION', '致命的', 'legacy-load', 'pendingManagerRenewalDecision', '前スロットの非保存フィールド pendingManagerRenewalDecision がロード後も残留・汚染している');
    }
  }
}

// ---------------------------------------------------------------------------
// テスト3-2: 資金0・債務超過での交渉＆D3/D4選手検索テスト
// ---------------------------------------------------------------------------
function runZeroFundsAndLowerTransferTests() {
  console.log('\n=== [TEST 3-2: Zero Funds Negotiation & D3/D4 Transfer Lookup] ===');
  const { ctx } = createSandbox();
  ctx.setupNewGame('london_fc');
  const pClub = ctx.getPlayerClub();

  // D3/D4 所属選手の検索テスト
  const d3Clubs = ctx.gameState.competitions?.leagueOne?.clubs || [];
  if (d3Clubs.length > 0 && typeof ctx.ensurePlayableClubStructure === 'function') {
    ctx.ensurePlayableClubStructure(d3Clubs[0], 'd3');
    const d3Player = d3Clubs[0].players?.[0];
    if (d3Player) {
      const res = ctx.findTransferTargetWithSeller(d3Player.id);
      if (!res) {
        recordFinding('D3_TRANSFER_NOT_FOUND', '致命的', 'transfer-lookup', d3Player.id, `findTransferTargetWithSeller がD3選手(${d3Player.name})を見つけられない`);
      }
    }
  }

  // 資金0・移籍予算0・給与残枠0の状態で各種交渉・投資を実行
  pClub.funds = 0;
  pClub.transferBudget = 0;
  pClub.wageBudgetWeekly = ctx.getClubWeeklyPayroll(pClub);

  // 1) 完全移籍交渉
  const otherClub = ctx.gameState.clubs.find(c => !c.isPlayer && c.players && c.players.length > 18);
  const targetP = otherClub?.players?.[0];
  if (targetP) {
    try {
      ctx.openTransferNegotiationModal(targetP.id);
      ctx.submitNegotiationOffer();
      if (pClub.funds < 0) {
        recordFinding('ZERO_FUNDS_BUY_BREACH', '致命的', 'zero-funds', 'submitNegotiationOffer(buy)', `資金0で完全移籍オファーが通って資金が負数になった: ${pClub.funds}`);
      }
    } catch (e) {
      recordFinding('ZERO_FUNDS_THROW', '致命的', 'zero-funds', 'submitNegotiationOffer(buy)', `資金0交渉で例外: ${e.message}`);
    }
  }

  // 2) 契約更新交渉（給与枠0で昇給）
  const ownP = pClub.players[0];
  if (ownP) {
    try {
      ctx.openContractNegotiationModal(ownP.id);
      if (ctx.gameState.negotiationSession) {
        ctx.gameState.negotiationSession.offeredSalary = (ownP.salary || 1000) + 5200;
        ctx.submitNegotiationOffer();
      }
    } catch (e) {
      recordFinding('ZERO_FUNDS_THROW', '致命的', 'zero-funds', 'submitNegotiationOffer(renewal)', `給与枠0契約更新で例外: ${e.message}`);
    }
  }

  // 3) 施設改修・ユーススカウト派遣
  try {
    const beforeLv = ctx.gameState.facilities.training;
    ctx.upgradeFacility('training');
    if (ctx.gameState.facilities.training !== beforeLv || pClub.funds < 0) {
      recordFinding('ZERO_FUNDS_FACILITY_BREACH', '致命的', 'zero-funds', 'upgradeFacility', `資金0で施設改修が実行された: lv=${ctx.gameState.facilities.training}, funds=${pClub.funds}`);
    }
  } catch (e) {
    recordFinding('ZERO_FUNDS_THROW', '致命的', 'zero-funds', 'upgradeFacility', `資金0施設改修で例外: ${e.message}`);
  }

  try {
    const r = ctx.dispatchYouthScout('england', 'ANY', 3);
    if (r && r.ok) {
      recordFinding('ZERO_FUNDS_SCOUT_BREACH', '致命的', 'zero-funds', 'dispatchYouthScout', `資金0でユーススカウト派遣が成功した: funds=${pClub.funds}`);
    }
  } catch (e) {
    recordFinding('ZERO_FUNDS_THROW', '致命的', 'zero-funds', 'dispatchYouthScout', `資金0スカウト派遣で例外: ${e.message}`);
  }

  // 4) 理事会信頼度 0 からの試合後更新テスト
  pClub.boardConfidence = 0;
  try {
    ctx.updateBoardConfidenceAfterMatch(pClub, 'league', false, false);
    if (pClub.boardConfidence > 5) {
      recordFinding('BOARD_CONF_ZERO_JUMP', '致命的', 'zero-board-conf', pClub.id, `boardConfidence=0 の敗戦後に ${pClub.boardConfidence} へ急回復した (0 || 75 バグ)`);
    }
  } catch (e) {
    recordFinding('BOARD_CONF_THROW', '致命的', 'zero-board-conf', pClub.id, `updateBoardConfidenceAfterMatch 例外: ${e.message}`);
  }
}

// ---------------------------------------------------------------------------
// テスト3-3: 対象0件時の描画・集計処理テスト
// ---------------------------------------------------------------------------
function runEmptyDataEdgeTests() {
  console.log('\n=== [TEST 3-3: Empty Data (0 items) Rendering & Aggregation] ===');
  const { ctx } = createSandbox();
  ctx.setupNewGame('london_fc');
  const pClub = ctx.getPlayerClub();

  // 各種配列を空にする
  pClub.players = [];
  pClub.youthSquad = [];
  pClub.psrHistory = [];
  pClub.sponsors = { chest: null, sleeve: null, training: null, stadium: null, partners: [] };
  pClub.sponsor = null;
  ctx.gameState.incomingOffers = [];
  ctx.gameState.outgoingOffers = [];
  ctx.gameState.targetShortlist = [];
  ctx.gameState.transferMarket = [];
  ctx.gameState.euroTransferList = [];
  ctx.gameState.matchHistory = [];
  ctx.gameState.newsFeed = [];
  ctx.gameState.snsFeed = [];
  ctx.gameState.inboxMessages = [];
  ctx.gameState.seasonAwardsHistory = [];
  ctx.gameState.monthlyAwardsHistory = [];
  ctx.gameState.monthlyReports = [];
  ctx.gameState.youthCandidates = [];
  ctx.gameState.youthScoutReports = [];

  const fnsToTest = [
    ['renderAll', () => ctx.renderAll()],
    ['renderStandings', () => ctx.renderStandings()],
    ['renderRoster', () => ctx.renderRoster()],
    ['renderTacticalBoard', () => ctx.renderTacticalBoard()],
    ['renderMarket', () => ctx.renderMarket()],
    ['renderShortlist', () => ctx.renderShortlist()],
    ['renderIncomingOffers', () => ctx.renderIncomingOffers()],
    ['renderFinanceBudgetPanel', () => ctx.renderFinanceBudgetPanel()],
    ['renderYouthSquad', () => ctx.renderYouthSquad()],
    ['renderClubRecordsView', () => ctx.renderClubRecordsView()],
    ['renderCommercialManagementPanel', () => ctx.renderCommercialManagementPanel()],
    ['calculateClubCashflowProjection', () => {
      const r = ctx.calculateClubCashflowProjection(pClub);
      for (const [k, v] of Object.entries(r || {})) {
        if (typeof v === 'number' && !Number.isFinite(v)) {
          recordFinding('EMPTY_AGG_NAN', '中', 'empty-data', `calculateClubCashflowProjection.${k}`, `空データ集計で ${k}=${v}`);
        }
      }
    }],
    ['getSafeTransferBudget', () => {
      const v = ctx.getSafeTransferBudget(pClub);
      if (!Number.isFinite(v)) recordFinding('EMPTY_AGG_NAN', '中', 'empty-data', 'getSafeTransferBudget', `空データで ${v}`);
    }],
    ['evaluateClubPSR', () => {
      const r = ctx.evaluateClubPSR(pClub);
      if (!r || !Number.isFinite(r.total3YrNet)) recordFinding('EMPTY_AGG_NAN', '中', 'empty-data', 'evaluateClubPSR', `空データで ${JSON.stringify(r)}`);
    }],
    ['buildTransferWindowSummary', () => ctx.buildTransferWindowSummary(pClub, null, [])],
    ['selectNationalSquad(empty)', () => ctx.selectNationalSquad('England', [], ctx.getPlayerOverallRating)],
    ['drawTournamentPodium(empty)', () => ctx.drawTournamentPodium('WCH', 2026, [], {})],
    ['selectPkKickerPool(allRetired)', () => {
      const fakeClub = { id: 'fk', players: [{ id: 'p1', isRetired: true, pos: 'CF', atk: 70, def: 40, sta: 70 }] };
      const pool = ctx.selectPkKickerPool(fakeClub);
      if (Array.isArray(pool) && pool.length === 0) {
        recordFinding('PK_POOL_EMPTY', '中', 'empty-data', 'selectPkKickerPool', '全員引退クラブで空配列を返し simulatePenaltyShootout で % 0 (NaN) リスク');
      }
    }],
    ['getTeamStarterStats(0players)', () => {
      const st = ctx.getTeamStarterStats(pClub);
      for (const [k, v] of Object.entries(st || {})) {
        if (typeof v === 'number' && !Number.isFinite(v)) {
          recordFinding('EMPTY_AGG_NAN', '致命的', 'empty-data', `getTeamStarterStats.${k}`, `選手0名で ${k}=${v}`);
        }
      }
    }],
  ];

  for (const [name, fn] of fnsToTest) {
    try {
      fn();
    } catch (e) {
      recordFinding('EMPTY_DATA_THROW', '致命的', 'empty-data', name, `対象0件時の処理で例外: ${e.message}`);
    }
  }
}

// ---------------------------------------------------------------------------
// メイン実行
// ---------------------------------------------------------------------------
const t0 = Date.now();
const mode = process.argv[2] || 'all';
const customSeasons = parseInt(process.argv[3], 10);
if (mode === 'all' || mode === 'd1') runLongTermStressTest('D1_3Seasons', 'london_fc', Number.isFinite(customSeasons) ? customSeasons : 3);
if (mode === 'all' || mode === 'd3') runLongTermStressTest('D3_3Seasons', 'l1_01', Number.isFinite(customSeasons) ? customSeasons : 3);
if (mode === 'all' || mode === 'edge') {
  runLegacySaveAndSlotTests();
  runZeroFundsAndLowerTransferTests();
  runEmptyDataEdgeTests();
}

const elapsedSec = ((Date.now() - t0) / 1000).toFixed(2);
console.log(`\n========================================`);
console.log(`BUG HUNTER FINISHED in ${elapsedSec}s — Total unique findings: ${findings.length}`);
console.log(`========================================`);
for (const f of findings) {
  console.log(`[${f.severity}] (${f.category}) x${f.count} | ${f.detail} | samples: ${f.samples.join('; ')}`);
}
