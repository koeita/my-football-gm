'use strict';

/**
 * storage.js - セーブ＆ロード、デバウンス遅延オートセーブ、環境設定、キャリア殿堂記録、メインメニュー＆誤リロード防止
 */

const SAVE_STORAGE_KEY = 'my_football_gm_save_v1';
const ACTIVE_SLOT_STORAGE_KEY = 'my_football_gm_active_slot_v1';
const SAVE_SLOT_COUNT = 3;
const RECORDS_STORAGE_KEY = 'my_football_gm_records_v1';
const SETTINGS_STORAGE_KEY = 'my_football_gm_settings_v1';
const GLOBAL_CLUB_OVERRIDES_KEY = 'footballgm_global_club_overrides_v1';
const IDB_DB_NAME = 'my_football_gm_idb_v1';
const IDB_STORE_NAME = 'saves';

let _globalClubOverridesCache = null;

function loadGlobalClubOverrides() {
  if (_globalClubOverridesCache && typeof _globalClubOverridesCache === 'object') {
    return _globalClubOverridesCache;
  }
  try {
    const raw = localStorage.getItem(GLOBAL_CLUB_OVERRIDES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        _globalClubOverridesCache = parsed;
        return _globalClubOverridesCache;
      }
    }
  } catch (e) {}
  _globalClubOverridesCache = {};
  return _globalClubOverridesCache;
}

function saveGlobalClubOverrides(map) {
  const safeMap = (map && typeof map === 'object' && !Array.isArray(map)) ? map : {};
  _globalClubOverridesCache = safeMap;
  try {
    if (Object.keys(safeMap).length === 0) {
      localStorage.removeItem(GLOBAL_CLUB_OVERRIDES_KEY);
    } else {
      localStorage.setItem(GLOBAL_CLUB_OVERRIDES_KEY, JSON.stringify(safeMap));
    }
  } catch (e) {}
  try {
    updateMainMenuClubEditorBadge();
  } catch (e) {}
  try {
    if (typeof AppMonetization !== 'undefined' && AppMonetization && typeof AppMonetization.renderSettingsMonetizationSection === 'function') {
      AppMonetization.renderSettingsMonetizationSection();
    }
  } catch (e) {}
  return safeMap;
}

function getGlobalClubOverride(clubId) {
  if (!clubId) return null;
  const map = loadGlobalClubOverrides();
  return (map && map[clubId] && typeof map[clubId] === 'object') ? map[clubId] : null;
}

function getGlobalClubOverrideCount() {
  const map = loadGlobalClubOverrides();
  return Object.keys(map || {}).length;
}

function setGlobalClubOverride(clubId, nextEmblem, nextKit, options = {}) {
  if (!clubId || !nextEmblem || !nextKit) return false;
  const cleanCode = String(nextEmblem.code || options.shortCode || 'LFC')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 4) || 'LFC';
  const embObj = {
    shape: nextEmblem.shape || 'shield',
    primaryColor: nextEmblem.primaryColor || '#1e3a8a',
    secondaryColor: nextEmblem.secondaryColor || '#ffffff',
    accentColor: nextEmblem.accentColor || '#f5c542',
    pattern: nextEmblem.pattern || 'solid',
    motif: nextEmblem.motif || 'star-1',
    banner: nextEmblem.banner || 'band',
    code: cleanCode,
    symbol: cleanCode,
    _customized: true
  };
  const buildKitSide = (src, fallbackPat, fallbackDef) => {
    const pri = (src && src.primary) || (fallbackDef && fallbackDef.primary) || embObj.primaryColor;
    const sec = (src && src.secondary) || (fallbackDef && fallbackDef.secondary) || embObj.secondaryColor;
    return {
      primary: pri,
      secondary: sec,
      accent: (src && src.accent) || (fallbackDef && fallbackDef.accent) || embObj.accentColor,
      shortsColor: (src && src.shortsColor) || (fallbackDef && fallbackDef.shortsColor) || sec,
      socksColor: (src && src.socksColor) || (fallbackDef && fallbackDef.socksColor) || pri,
      pattern: (src && src.pattern) || fallbackPat || 'solid',
      collar: (src && src.collar) || 'crew',
      sleeve: (src && src.sleeve) || 'standard',
      _customized: true
    };
  };
  const homeBuilt = buildKitSide(nextKit.home, embObj.pattern, null);
  const awayBuilt = buildKitSide(nextKit.away, 'solid', null);
  const thirdFallback = typeof buildDefaultThirdKit === 'function'
    ? buildDefaultThirdKit(homeBuilt, awayBuilt, embObj.accentColor)
    : { primary: '#111827', secondary: '#f8fafc', accent: embObj.accentColor, shortsColor: '#111827', socksColor: '#111827' };
  const thirdBuilt = buildKitSide(nextKit.third, 'solid', thirdFallback);
  const kitObj = {
    home: homeBuilt,
    away: awayBuilt,
    third: thirdBuilt,
    _customized: true
  };
  const cleanName = (typeof options.clubName === 'string' && options.clubName.trim())
    ? options.clubName.trim().slice(0, 24)
    : null;
  const cleanDisplayShort = (typeof options.displayShortName === 'string')
    ? options.displayShortName.trim().slice(0, 12)
    : '';
  const entry = {
    shortCode: cleanCode,
    emblem: embObj,
    kit: kitObj,
    updatedAt: Date.now()
  };
  if (cleanName) entry.name = cleanName;
  if (cleanDisplayShort) entry.displayShortName = cleanDisplayShort;

  const map = { ...loadGlobalClubOverrides() };
  map[clubId] = entry;
  saveGlobalClubOverrides(map);
  return true;
}

function removeGlobalClubOverride(clubId) {
  if (!clubId) return false;
  const map = { ...loadGlobalClubOverrides() };
  if (!Object.prototype.hasOwnProperty.call(map, clubId)) return false;
  delete map[clubId];
  saveGlobalClubOverrides(map);
  return true;
}

function clearAllGlobalClubOverrides() {
  saveGlobalClubOverrides({});
  return true;
}

function applyGlobalClubOverrideToClubObj(club) {
  if (!club || typeof club !== 'object' || !club.id) return club;
  const ov = getGlobalClubOverride(club.id);
  if (!ov) return club;
  if (typeof ov.name === 'string' && ov.name.trim()) {
    club.name = ov.name.trim().slice(0, 24);
  }
  if (typeof ov.displayShortName === 'string' && ov.displayShortName.trim()) {
    club.displayShortName = ov.displayShortName.trim().slice(0, 12);
  } else {
    delete club.displayShortName;
  }
  if (ov.emblem && typeof ov.emblem === 'object') {
    const embCopy = Object.assign({}, ov.emblem, { _customized: true });
    club.emblem = embCopy;
    club.accentColor = embCopy.accentColor || club.accentColor;
    club.pattern = embCopy.pattern || club.pattern;
    club.shape = embCopy.shape || club.shape;
    if (embCopy.code) {
      club.shortCode = embCopy.code;
      club.shortName = embCopy.code;
    }
  }
  if (ov.kit && typeof ov.kit === 'object') {
    const homeCopy = Object.assign({}, ov.kit.home || {}, { _customized: true });
    const awayCopy = Object.assign({}, ov.kit.away || {}, { _customized: true });
    const thirdFallback = typeof buildDefaultThirdKit === 'function'
      ? buildDefaultThirdKit(homeCopy, awayCopy, (ov.emblem && ov.emblem.accentColor) || club.accentColor)
      : { primary: '#111827', secondary: '#f8fafc', accent: '#f5c542', shortsColor: '#111827', socksColor: '#111827', pattern: 'solid', collar: 'crew', sleeve: 'standard' };
    const thirdCopy = ov.kit.third
      ? Object.assign({}, thirdFallback, ov.kit.third, { _customized: true })
      : Object.assign({}, thirdFallback, { _customized: true });
    if (!homeCopy.shortsColor) homeCopy.shortsColor = homeCopy.secondary || '#ffffff';
    if (!homeCopy.socksColor) homeCopy.socksColor = homeCopy.primary || '#1e3a8a';
    if (!awayCopy.shortsColor) awayCopy.shortsColor = awayCopy.secondary || '#1e3a8a';
    if (!awayCopy.socksColor) awayCopy.socksColor = awayCopy.primary || '#f8fafc';
    club.kit = { home: homeCopy, away: awayCopy, third: thirdCopy, _customized: true };
    if (homeCopy.primary) club.primaryColor = homeCopy.primary;
    if (homeCopy.secondary) club.secondaryColor = homeCopy.secondary;
  } else if (ov.emblem) {
    if (ov.emblem.primaryColor) club.primaryColor = ov.emblem.primaryColor;
    if (ov.emblem.secondaryColor) club.secondaryColor = ov.emblem.secondaryColor;
  }
  if (ov.shortCode) {
    club.shortCode = ov.shortCode;
    club.shortName = ov.shortCode;
  }
  club.customIdentity = true;
  return club;
}

function applyGlobalClubOverridesToCurrentGameState(options = {}) {
  const opts = options || {};
  if (typeof gameState === 'undefined' || !gameState) return 0;
  const map = loadGlobalClubOverrides();
  const overrideIds = Object.keys(map || {});
  if (overrideIds.length === 0) return 0;

  const visited = new Set();
  const appliedIds = new Set();

  const touchClub = (c) => {
    if (!c || typeof c !== 'object' || visited.has(c)) return;
    visited.add(c);
    if (c.id && map[c.id]) {
      applyGlobalClubOverrideToClubObj(c);
      appliedIds.add(c.id);
    }
  };

  const touchMatch = (m) => {
    if (!m || typeof m !== 'object' || visited.has(m)) return;
    visited.add(m);
    if (m.homeClub) touchClub(m.homeClub);
    if (m.awayClub) touchClub(m.awayClub);
    if (m.otherHomeClub) touchClub(m.otherHomeClub);
    if (m.otherAwayClub) touchClub(m.otherAwayClub);
    if (m.homeId && map[m.homeId] && map[m.homeId].name && typeof m.homeName === 'string') {
      m.homeName = map[m.homeId].name;
    }
    if (m.awayId && map[m.awayId] && map[m.awayId].name && typeof m.awayName === 'string') {
      m.awayName = map[m.awayId].name;
    }
  };

  const touchComp = (comp) => {
    if (!comp || typeof comp !== 'object' || visited.has(comp)) return;
    visited.add(comp);
    if (Array.isArray(comp.clubs)) comp.clubs.forEach(touchClub);
    if (Array.isArray(comp.participants)) comp.participants.forEach(touchClub);
    if (Array.isArray(comp.standings)) {
      comp.standings.forEach(r => {
        if (!r || typeof r !== 'object') return;
        if (r.club) touchClub(r.club);
        else if (r.id) touchClub(r);
      });
    }
    if (Array.isArray(comp.matches)) comp.matches.forEach(touchMatch);
    if (Array.isArray(comp.playoffMatches)) comp.playoffMatches.forEach(touchMatch);
    if (Array.isArray(comp.rounds)) {
      comp.rounds.forEach(rd => {
        if (!rd || typeof rd !== 'object') return;
        if (Array.isArray(rd.matches)) rd.matches.forEach(touchMatch);
        if (Array.isArray(rd.ties)) rd.ties.forEach(touchMatch);
      });
    }
    if (comp.leaguePhase) touchComp(comp.leaguePhase);
    if (comp.knockout) touchComp(comp.knockout);
    if (comp.playoff) touchComp(comp.playoff);
  };

  if (Array.isArray(gameState.clubs)) gameState.clubs.forEach(touchClub);
  if (gameState.competitions && typeof gameState.competitions === 'object') {
    Object.values(gameState.competitions).forEach(touchComp);
  }
  if (gameState.foreignLeagues && typeof gameState.foreignLeagues === 'object') {
    Object.values(gameState.foreignLeagues).forEach(entry => {
      if (!entry || typeof entry !== 'object') return;
      ['d1', 'd2', 'd3', 'd4', 'cup', 'leagueCup'].forEach(k => {
        if (entry[k]) touchComp(entry[k]);
      });
    });
  }

  // 市場・欧州選手リストにキャッシュされたクラブ名も同期
  const syncPlayerList = (list) => {
    if (!Array.isArray(list)) return;
    list.forEach(p => {
      if (!p || typeof p !== 'object' || !p.clubId) return;
      const ov = map[p.clubId];
      if (ov && ov.name && typeof p.clubName === 'string') {
        p.clubName = ov.name;
      }
    });
  };
  syncPlayerList(gameState.transferMarket);
  syncPlayerList(gameState.euroTransferList);

  if (appliedIds.size > 0) {
    if (typeof clearAvatarCache === 'function') clearAvatarCache();
    const pClub = typeof getPlayerClub === 'function' ? getPlayerClub() : null;
    if (pClub && appliedIds.has(pClub.id)) {
      if (typeof applyClubHeaderThemeColors === 'function') applyClubHeaderThemeColors(pClub);
      if (typeof syncActiveStadium3dIfNeeded === 'function') syncActiveStadium3dIfNeeded();
    }
    if (!opts.skipRender) {
      if (typeof markAllViewsDirty === 'function') markAllViewsDirty();
      if (typeof renderAll === 'function') renderAll();
      if (typeof renderHeader === 'function') renderHeader();
    }
    if (!opts.skipSave && typeof saveGameToStorage === 'function') {
      saveGameToStorage(true);
    }
  }
  return appliedIds.size;
}

function updateMainMenuClubEditorBadge() {
  const metaEl = document.getElementById('menu-club-editor-meta');
  if (!metaEl) return;
  const ownsOwners = typeof AppMonetization !== 'undefined' && AppMonetization && typeof AppMonetization.hasOwnersPack === 'function' && AppMonetization.hasOwnersPack();
  if (!ownsOwners) {
    metaEl.textContent = 'オーナーズ拡張';
    metaEl.classList.remove('accent-green');
    return;
  }
  const cnt = getGlobalClubOverrideCount();
  if (cnt > 0) {
    metaEl.textContent = `全セーブ共通 · ${cnt}件編集済`;
    metaEl.classList.add('accent-green');
  } else {
    metaEl.textContent = '全セーブ共通';
    metaEl.classList.remove('accent-green');
  }
}

if (typeof window !== 'undefined') {
  window.GLOBAL_CLUB_OVERRIDES_KEY = GLOBAL_CLUB_OVERRIDES_KEY;
  window.loadGlobalClubOverrides = loadGlobalClubOverrides;
  window.saveGlobalClubOverrides = saveGlobalClubOverrides;
  window.getGlobalClubOverride = getGlobalClubOverride;
  window.getGlobalClubOverrideCount = getGlobalClubOverrideCount;
  window.setGlobalClubOverride = setGlobalClubOverride;
  window.removeGlobalClubOverride = removeGlobalClubOverride;
  window.clearAllGlobalClubOverrides = clearAllGlobalClubOverrides;
  window.applyGlobalClubOverrideToClubObj = applyGlobalClubOverrideToClubObj;
  window.applyGlobalClubOverridesToCurrentGameState = applyGlobalClubOverridesToCurrentGameState;
  window.updateMainMenuClubEditorBadge = updateMainMenuClubEditorBadge;
}

let __idbCachedSave = null;
const __idbCachedSavesBySlot = { 1: null, 2: null, 3: null };
let __idbHydratePromise = null;
let __localStorageQuotaExceeded = false;

// ゲーム内共通の確認・お知らせダイアログ（標準 alert / confirm 置換）
let __appDialogResolve = null;
let __appDialogIsAlert = false;
let __appDialogBound = false;

function __finishAppDialog(result) {
  const modal = document.getElementById('app-dialog-modal');
  if (modal) modal.classList.add('hidden');
  const resolve = __appDialogResolve;
  __appDialogResolve = null;
  if (typeof setBodyModalLock === 'function') {
    const stillOpen = document.querySelector('.modal-overlay:not(.hidden)');
    if (!stillOpen) setBodyModalLock(false);
  }
  if (resolve) resolve(result);
}

function __ensureAppDialogBound() {
  if (__appDialogBound) return;
  const modal = document.getElementById('app-dialog-modal');
  const okBtn = document.getElementById('app-dialog-ok-btn');
  const cancelBtn = document.getElementById('app-dialog-cancel-btn');
  if (!modal || !okBtn || !cancelBtn) return;
  __appDialogBound = true;
  okBtn.addEventListener('click', () => __finishAppDialog(true));
  cancelBtn.addEventListener('click', () => __finishAppDialog(false));
  modal.addEventListener('click', (e) => {
    if (e.target === modal) __finishAppDialog(__appDialogIsAlert ? true : false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const m = document.getElementById('app-dialog-modal');
    if (m && !m.classList.contains('hidden')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      __finishAppDialog(__appDialogIsAlert ? true : false);
    }
  }, true);
}

function showAppAlert(message, options = {}) {
  const modal = typeof document !== 'undefined' ? document.getElementById('app-dialog-modal') : null;
  const msgEl = typeof document !== 'undefined' ? document.getElementById('app-dialog-message') : null;
  const okBtn = typeof document !== 'undefined' ? document.getElementById('app-dialog-ok-btn') : null;
  const cancelBtn = typeof document !== 'undefined' ? document.getElementById('app-dialog-cancel-btn') : null;
  if (!modal || !msgEl || !okBtn || !cancelBtn) {
    if (typeof window !== 'undefined' && typeof window.alert === 'function') window.alert(message);
    return Promise.resolve(true);
  }
  if (__appDialogResolve) __finishAppDialog(false);
  __ensureAppDialogBound();
  __appDialogIsAlert = true;
  msgEl.textContent = String(message == null ? '' : message);
  cancelBtn.classList.add('hidden');
  okBtn.textContent = (options && options.okText) ? options.okText : 'OK';
  okBtn.classList.toggle('is-danger', !!(options && options.danger));
  modal.classList.remove('hidden');
  if (typeof setBodyModalLock === 'function') setBodyModalLock(true);
  return new Promise((resolve) => {
    __appDialogResolve = resolve;
  });
}

function showAppConfirm(message, options = {}) {
  const modal = typeof document !== 'undefined' ? document.getElementById('app-dialog-modal') : null;
  const msgEl = typeof document !== 'undefined' ? document.getElementById('app-dialog-message') : null;
  const okBtn = typeof document !== 'undefined' ? document.getElementById('app-dialog-ok-btn') : null;
  const cancelBtn = typeof document !== 'undefined' ? document.getElementById('app-dialog-cancel-btn') : null;
  if (!modal || !msgEl || !okBtn || !cancelBtn) {
    const res = (typeof window !== 'undefined' && typeof window.confirm === 'function') ? window.confirm(message) : false;
    return Promise.resolve(res);
  }
  if (__appDialogResolve) __finishAppDialog(false);
  __ensureAppDialogBound();
  __appDialogIsAlert = false;
  msgEl.textContent = String(message == null ? '' : message);
  cancelBtn.classList.remove('hidden');
  cancelBtn.textContent = (options && options.cancelText) ? options.cancelText : 'キャンセル';
  okBtn.textContent = (options && options.okText) ? options.okText : 'OK';
  okBtn.classList.toggle('is-danger', !!(options && options.danger));
  modal.classList.remove('hidden');
  if (typeof setBodyModalLock === 'function') setBodyModalLock(true);
  return new Promise((resolve) => {
    __appDialogResolve = resolve;
  });
}

function getEffectiveSaveSlotCount() {
  if (typeof AppMonetization !== 'undefined' && AppMonetization && typeof AppMonetization.getMaxSaveSlots === 'function') {
    return AppMonetization.getMaxSaveSlots();
  }
  return SAVE_SLOT_COUNT;
}

function normalizeSaveSlotId(slotId) {
  const n = Number(slotId);
  const maxSlots = getEffectiveSaveSlotCount();
  if (n >= 1 && n <= maxSlots) return Math.floor(n);
  return 1;
}

function getSlotStorageKey(slotId = null) {
  const id = normalizeSaveSlotId(slotId || getActiveSaveSlot());
  return id === 1 ? SAVE_STORAGE_KEY : `${SAVE_STORAGE_KEY}_slot${id}`;
}

function getActiveSaveSlot() {
  try {
    const raw = localStorage.getItem(ACTIVE_SLOT_STORAGE_KEY);
    if (raw) return normalizeSaveSlotId(raw);
  } catch (e) {}
  return 1;
}

function setActiveSaveSlot(slotId) {
  const id = normalizeSaveSlotId(slotId);
  try {
    localStorage.setItem(ACTIVE_SLOT_STORAGE_KEY, String(id));
  } catch (e) {}
  return id;
}

function openSaveIdb() {
  return new Promise((resolve, reject) => {
    try {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = indexedDB.open(IDB_DB_NAME, 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
          db.createObjectStore(IDB_STORE_NAME);
        }
      };
      req.onsuccess = (e) => resolve(e.target.result);
      req.onerror = (e) => reject(e.target.error || new Error('IDB open error'));
    } catch (err) {
      reject(err);
    }
  });
}

const __lastNativeMirrorAtBySlot = {};
const NATIVE_MIRROR_MIN_INTERVAL_MS = 15000;

function cleanupActiveUiResourcesForSlotChange() {
  if (typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer && typeof Stadium3DViewer.unmount === 'function') {
    try { Stadium3DViewer.unmount(); } catch (_) {}
  }
  if (typeof GmPress3D !== 'undefined' && GmPress3D && typeof GmPress3D.unmount === 'function') {
    try { GmPress3D.unmount(); } catch (_) {}
  }
  if (typeof clearAvatarCache === 'function') {
    try { clearAvatarCache(); } catch (_) {}
  }
  if (typeof window !== 'undefined') {
    window._youthScoutDraft = null;
  }
  if (typeof clearDeferredDaySlideModals === 'function') {
    try { clearDeferredDaySlideModals(); } catch (_) {}
  }
  if (typeof gmModalQueue !== 'undefined' && Array.isArray(gmModalQueue)) {
    gmModalQueue.length = 0;
  }
  if (typeof pendingModalCallbacks !== 'undefined' && Array.isArray(pendingModalCallbacks)) {
    pendingModalCallbacks.length = 0;
  }
  if (typeof markAllViewsDirty === 'function') {
    try { markAllViewsDirty(); } catch (_) {}
  }
  if (typeof resetTabScrollPositions === 'function') {
    try { resetTabScrollPositions(); } catch (_) {}
  }
  try {
    if (typeof lastRenderedWeeklyDayIndex !== 'undefined') lastRenderedWeeklyDayIndex = null;
  } catch (_) {}
  try {
    if (typeof autoSaveDirty !== 'undefined') autoSaveDirty = false;
  } catch (_) {}
  try {
    if (typeof _gmOnboardingState !== 'undefined') _gmOnboardingState = null;
  } catch (_) {}
  try {
    if (typeof activeCounterOfferId !== 'undefined') activeCounterOfferId = null;
  } catch (_) {}
}

function mirrorSaveToNativeIfNeeded(slotId, payloadObj, preSerialized = null, forceMirror = false) {
  if (typeof AppNative === 'undefined' || !AppNative || typeof AppNative.mirrorSaveToNative !== 'function' || !AppNative.isNativePlatform()) {
    return;
  }
  const now = Date.now();
  const lastAt = __lastNativeMirrorAtBySlot[slotId] || 0;
  if (!forceMirror && (now - lastAt) < NATIVE_MIRROR_MIN_INTERVAL_MS) {
    return;
  }
  __lastNativeMirrorAtBySlot[slotId] = now;
  try {
    const mirrorJson = preSerialized || JSON.stringify(payloadObj);
    AppNative.mirrorSaveToNative(slotId, mirrorJson);
  } catch (_) {}
}

function writeSaveToIndexedDB(payload, slotId = null, preSerialized = null, opts = {}) {
  try {
    const id = normalizeSaveSlotId(slotId || getActiveSaveSlot());
    const key = getSlotStorageKey(id);
    const forceMirror = Boolean(opts && opts.forceMirror);
    const cloned = preSerialized
      ? JSON.parse(preSerialized)
      : (typeof structuredClone === 'function' ? structuredClone(payload) : JSON.parse(JSON.stringify(payload)));
    __idbCachedSavesBySlot[id] = cloned;
    if (id === getActiveSaveSlot()) __idbCachedSave = cloned;
    return openSaveIdb().then(db => new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
        const store = tx.objectStore(IDB_STORE_NAME);
        store.put(cloned, key);
        tx.oncomplete = () => {
          db.close();
          mirrorSaveToNativeIfNeeded(id, cloned, preSerialized, forceMirror);
          resolve(true);
        };
        tx.onerror = () => {
          db.close();
          mirrorSaveToNativeIfNeeded(id, cloned, preSerialized, true);
          resolve(false);
        };
        tx.onabort = () => {
          db.close();
          mirrorSaveToNativeIfNeeded(id, cloned, preSerialized, true);
          resolve(false);
        };
      } catch (e) {
        try { db.close(); } catch (_) {}
        mirrorSaveToNativeIfNeeded(id, cloned, preSerialized, true);
        resolve(false);
      }
    })).catch(() => {
      mirrorSaveToNativeIfNeeded(id, cloned, preSerialized, true);
      return false;
    });
  } catch (e) {
    return Promise.resolve(false);
  }
}

/**
 * アクティブスロット以外が localStorage に残っていれば、IndexedDB へ確実に退避した上で削除し空き容量を確保する
 */
function purgeInactiveSlotsFromLocalStorage(activeSlotId) {
  const activeId = normalizeSaveSlotId(activeSlotId || getActiveSaveSlot());
  const maxSlots = getEffectiveSaveSlotCount();
  for (let otherId = 1; otherId <= maxSlots; otherId++) {
    if (otherId === activeId) continue;
    const otherKey = getSlotStorageKey(otherId);
    let rawOther = null;
    try {
      rawOther = localStorage.getItem(otherKey);
    } catch (_) {}
    if (!rawOther) continue;

    let parsedOther = null;
    try {
      parsedOther = JSON.parse(rawOther);
    } catch (_) {
      parsedOther = null;
    }

    if (!parsedOther || !parsedOther.state || !Array.isArray(parsedOther.state.clubs)) {
      try { localStorage.removeItem(otherKey); } catch (_) {}
      continue;
    }

    const idbCached = __idbCachedSavesBySlot[otherId];
    const hasNewerOrEqualIdb = Boolean(
      idbCached && idbCached.state && Array.isArray(idbCached.state.clubs)
      && (idbCached.savedAt || 0) >= (parsedOther.savedAt || 0)
    );
    if (hasNewerOrEqualIdb) {
      try { localStorage.removeItem(otherKey); } catch (_) {}
    } else {
      writeSaveToIndexedDB(parsedOther, otherId, rawOther).then((ok) => {
        if (ok && getActiveSaveSlot() !== otherId) {
          try { localStorage.removeItem(otherKey); } catch (_) {}
        }
      });
    }
  }
}

function readSaveFromIndexedDB(slotId = null) {
  const id = normalizeSaveSlotId(slotId || getActiveSaveSlot());
  const key = getSlotStorageKey(id);
  const readNativeMirror = () => {
    if (typeof AppNative === 'undefined' || !AppNative || typeof AppNative.readMirroredSave !== 'function' || !AppNative.isNativePlatform()) {
      return Promise.resolve(null);
    }
    return AppNative.readMirroredSave(id).then((raw) => {
      if (!raw) return null;
      try {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.state && Array.isArray(parsed.state.clubs)) {
          return parsed;
        }
      } catch (_) {}
      return null;
    }).catch(() => null);
  };
  const pickBestSave = (idbRes, mirrorRes) => {
    const idbValid = Boolean(idbRes && idbRes.state && Array.isArray(idbRes.state.clubs));
    const mirrorValid = Boolean(mirrorRes && mirrorRes.state && Array.isArray(mirrorRes.state.clubs));
    let best = null;
    if (idbValid && mirrorValid) {
      best = (Number(mirrorRes.savedAt) || 0) > (Number(idbRes.savedAt) || 0) ? mirrorRes : idbRes;
    } else if (idbValid) {
      best = idbRes;
    } else if (mirrorValid) {
      best = mirrorRes;
    } else {
      best = idbRes || null;
    }
    if (best && best.state && Array.isArray(best.state.clubs)) {
      __idbCachedSavesBySlot[id] = best;
      if (id === getActiveSaveSlot()) __idbCachedSave = best;
    }
    return best;
  };
  return openSaveIdb().then(db => new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readonly');
      const store = tx.objectStore(IDB_STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const res = req.result || null;
        db.close();
        readNativeMirror().then((mirrorRes) => resolve(pickBestSave(res, mirrorRes)));
      };
      req.onerror = () => {
        db.close();
        readNativeMirror().then((mirrorRes) => resolve(pickBestSave(null, mirrorRes)));
      };
    } catch (e) {
      try { db.close(); } catch (_) {}
      readNativeMirror().then((mirrorRes) => resolve(pickBestSave(null, mirrorRes)));
    }
  })).catch(() => readNativeMirror().then((mirrorRes) => pickBestSave(null, mirrorRes)));
}

function getConfiguredSaveSlotIds() {
  const maxSlots = (typeof AppMonetization !== 'undefined' && AppMonetization && typeof AppMonetization.getMaxSaveSlots === 'function')
    ? AppMonetization.getMaxSaveSlots()
    : 3;
  return Array.from({ length: maxSlots }, (_, i) => i + 1);
}

function deleteSaveFromIndexedDB(slotId = 'all') {
  const targetSlots = slotId === 'all'
    ? Array.from({ length: 10 }, (_, i) => i + 1)
    : [normalizeSaveSlotId(slotId || getActiveSaveSlot())];
  targetSlots.forEach((id) => {
    __idbCachedSavesBySlot[id] = null;
    if (id === getActiveSaveSlot()) __idbCachedSave = null;
  });
  if (typeof AppNative !== 'undefined' && AppNative && typeof AppNative.deleteMirroredSave === 'function' && AppNative.isNativePlatform()) {
    AppNative.deleteMirroredSave(slotId);
  }
  return openSaveIdb().then(db => new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
      const store = tx.objectStore(IDB_STORE_NAME);
      targetSlots.forEach((id) => store.delete(getSlotStorageKey(id)));
      tx.oncomplete = () => { db.close(); resolve(true); };
      tx.onerror = () => { db.close(); resolve(false); };
    } catch (e) {
      try { db.close(); } catch (_) {}
      resolve(false);
    }
  })).catch(() => false);
}

function hydrateSaveFromIndexedDBAsync() {
  if (__idbHydratePromise) return __idbHydratePromise;
  const allSlotIds = Array.from({ length: 10 }, (_, i) => i + 1);
  __idbHydratePromise = Promise.all(allSlotIds.map(id => readSaveFromIndexedDB(id))).then((results) => {
    __idbHydratePromise = null;
    const activeId = getActiveSaveSlot();
    __idbCachedSave = __idbCachedSavesBySlot[activeId] || null;
    if (typeof updateContinueButtonUI === 'function') {
      updateContinueButtonUI();
    }
    const slotsOverlay = document.getElementById('save-slots-modal');
    if (slotsOverlay && !slotsOverlay.classList.contains('hidden') && typeof renderSaveSlotsList === 'function') {
      renderSaveSlotsList();
    }
    return results[activeId - 1] || null;
  }).catch(() => {
    __idbHydratePromise = null;
    return null;
  });
  return __idbHydratePromise;
}

const appSettings = {
  soundEnabled: true,
  bgmVolume: 60,
  seVolume: 80,
  autoSaveEnabled: true,
  matchSpeed: 2,
  autoHalftimeResume: false,
  cinematicMode: 'all',
  pressConferenceEnabled: true,
  stadium3dEnabled: true,
  stadium3dQuality: 'high',
  matchCameraMode: 'tv',
  tabTutorialCompleted: false,
  skipStop: {
    offers: true,
    injury: true,
    board: true,
    deadline: true
  }
};

function loadSettingsFromStorage() {
  if (!appSettings.skipStop || typeof appSettings.skipStop !== 'object') {
    appSettings.skipStop = { offers: true, injury: true, board: true, deadline: true };
  }
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed.soundEnabled === 'boolean') appSettings.soundEnabled = parsed.soundEnabled;
      if (typeof parsed.bgmVolume === 'number') appSettings.bgmVolume = parsed.bgmVolume;
      if (typeof parsed.seVolume === 'number') appSettings.seVolume = parsed.seVolume;
      // オートセーブは手動セーブ非搭載のため常にON固定
      appSettings.autoSaveEnabled = true;
      if (typeof parsed.matchSpeed === 'number') appSettings.matchSpeed = parsed.matchSpeed;
      if (typeof parsed.autoHalftimeResume === 'boolean') appSettings.autoHalftimeResume = parsed.autoHalftimeResume;
      if (parsed.cinematicMode === 'all' || parsed.cinematicMode === 'major' || parsed.cinematicMode === 'off') appSettings.cinematicMode = parsed.cinematicMode;
      if (typeof parsed.pressConferenceEnabled === 'boolean') appSettings.pressConferenceEnabled = parsed.pressConferenceEnabled;
      if (typeof parsed.stadium3dEnabled === 'boolean') appSettings.stadium3dEnabled = parsed.stadium3dEnabled;
      if (parsed.stadium3dQuality === 'low' || parsed.stadium3dQuality === 'standard' || parsed.stadium3dQuality === 'high') {
        appSettings.stadium3dQuality = parsed.stadium3dQuality;
      }
      if (parsed.matchCameraMode === 'tv' || parsed.matchCameraMode === 'vip' || parsed.matchCameraMode === 'bench' || parsed.matchCameraMode === 'goal') {
        appSettings.matchCameraMode = parsed.matchCameraMode;
      }
      if (typeof parsed.tabTutorialCompleted === 'boolean') {
        appSettings.tabTutorialCompleted = parsed.tabTutorialCompleted;
      }
      if (parsed.skipStop && typeof parsed.skipStop === 'object') {
        if (typeof parsed.skipStop.offers === 'boolean') appSettings.skipStop.offers = parsed.skipStop.offers;
        if (typeof parsed.skipStop.injury === 'boolean') appSettings.skipStop.injury = parsed.skipStop.injury;
        if (typeof parsed.skipStop.board === 'boolean') appSettings.skipStop.board = parsed.skipStop.board;
        if (typeof parsed.skipStop.deadline === 'boolean') appSettings.skipStop.deadline = parsed.skipStop.deadline;
      }
    }
  } catch (e) {}
  if (typeof SoundEngine !== 'undefined' && SoundEngine && typeof SoundEngine.syncFromSettings === 'function') {
    SoundEngine.syncFromSettings();
  }
}

function saveSettingsToStorage() {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(appSettings));
  } catch (e) {}
  if (typeof SoundEngine !== 'undefined' && SoundEngine && typeof SoundEngine.syncFromSettings === 'function') {
    SoundEngine.syncFromSettings();
  }
}

let autoSaveDebounceTimer = null;
let autoSaveDirty = false;
let hasShownStorageQuotaWarning = false;

function scheduleAutoSave(delayMs = 400) {
  if (!appSettings.autoSaveEnabled) return;
  autoSaveDirty = true;
  if (autoSaveDebounceTimer) {
    clearTimeout(autoSaveDebounceTimer);
  }
  autoSaveDebounceTimer = setTimeout(() => {
    autoSaveDebounceTimer = null;
    saveGameToStorage(false);
  }, delayMs);
}

function flushPendingAutoSave() {
  if (autoSaveDebounceTimer || autoSaveDirty) {
    if (autoSaveDebounceTimer) {
      clearTimeout(autoSaveDebounceTimer);
      autoSaveDebounceTimer = null;
    }
    if (gameState.hasStartedOnce) {
      saveGameToStorage(false);
    }
  }
}

let hasRequestedPersistentStorage = false;
function requestPersistentStorageOnce() {
  if (hasRequestedPersistentStorage) return;
  hasRequestedPersistentStorage = true;
  try {
    if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.persist === 'function') {
      navigator.storage.persist().catch(() => {});
    }
  } catch (e) {}
}

if (typeof window !== 'undefined' && !window.__autoSaveUnloadBound) {
  window.__autoSaveUnloadBound = true;
  window.addEventListener('pagehide', flushPendingAutoSave);
  window.addEventListener('beforeunload', flushPendingAutoSave);
  window.addEventListener('freeze', flushPendingAutoSave);
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        flushPendingAutoSave();
      }
    });
  }
}

const PLAYER_SAVE_FALSE_DEFAULTS = [
  'isYouthGraduate', 'isRetired', 'isStarter', 'isYouth', 'isBench',
  'transferRequested', 'onIntlDuty', 'isFreeAgent', 'isLoanListed',
  'transferListed', 'contractRefused', 'megaOfferRejected',
  'isMOM', 'isBench', 'injurySpecialistUsed'
];
const PLAYER_SAVE_NULL_DEFAULTS = [
  'lastDiff', 'unhappyReason', 'loanTerms', 'loanStatus',
  'preContract', 'preContractDeparture', 'positionTraining', 'retirementStatus',
  'injuryType', 'lastMatchRating', 'lastMatchSubMinute', 'lastInjuryAftermath',
  'intlDutyCode', 'lastClubName'
];
const PLAYER_SAVE_ZERO_DEFAULTS = [
  'fatigue', 'injuryWeeks', 'injuryDays', 'appearances', 'goals', 'assists',
  'totalRating', 'adaptationDays', 'yellowCards', 'redCards', 'cleanSheets', 'momCount',
  'injuryGrade', 'injuryInitialDays', 'goalStreak', 'ratedAppearances'
];
const PLAYER_SAVE_EMPTY_ARRAY_DEFAULTS = ['subPositions', 'traits', 'awards', 'injuryHistory', 'seasonPlayedClubs', 'seasonClubStints'];

function arraysEqualShallow(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function isPlainEmptyTriStat(obj) {
  return Boolean(
    obj && typeof obj === 'object' && !Array.isArray(obj)
    && Object.keys(obj).length === 3
    && obj.league === 0 && obj.domesticCup === 0 && obj.euroCup === 0
  );
}

function isDefaultContractClauses(obj) {
  return Boolean(
    obj && typeof obj === 'object' && !Array.isArray(obj)
    && Object.keys(obj).length === 4
    && obj.releaseClause === null && obj.appearanceBonus === 0
    && obj.goalBonus === 0 && obj.sellOnPct === 0
  );
}

/**
 * 保存時に選手オブジェクトの重複エイリアス・デフォルト値・avatarData構造をロスレスで省略する
 */
function compactPlayerForSave(p, compressHist = false) {
  if (!p || typeof p !== 'object') return p;
  const srcAttrs = (p.attributes && typeof p.attributes === 'object' && typeof p.attributes.finishing === 'number')
    ? p.attributes
    : (typeof getPlayerFiveAttributes === 'function' ? getPlayerFiveAttributes(p) : null);
  const { attributes, atk, def, sta, ...rest } = p;
  if (srcAttrs && typeof srcAttrs.finishing === 'number') {
    rest._at = [
      srcAttrs.finishing,
      srcAttrs.dribbling,
      srcAttrs.passing,
      srcAttrs.pace,
      srcAttrs.defending,
      srcAttrs.stamina
    ];
  }
  if (compressHist) {
    delete rest.valueHistory;
    delete rest.seasonHistory;
    delete rest.avatarData;
    delete rest._av;
    delete rest.recentFormRatings;
    delete rest.lastDiff;
    delete rest.injuryHistory;
    delete rest._careerOriginMeta;
    delete rest._formerClubName;
    delete rest._transferYear;
    delete rest.lastMatchSubMinute;
    delete rest.lastInjuryAftermath;
    delete rest.isMOM;
    delete rest.isBench;
    delete rest.goalStreak;
    if (rest.euroClubId && rest.clubId === rest.euroClubId) {
      delete rest.clubId;
    }
  }

  // 重複エイリアスの省略（元値と完全一致する場合のみ）
  if (rest.position === rest.pos) delete rest.position;
  if (rest.preferredPosition === rest.pos) delete rest.preferredPosition;
  if (rest.primaryPosition === rest.pos) delete rest.primaryPosition;
  if (rest.growthType === rest.growthCurve) delete rest.growthType;
  if (rest.firstName && rest.lastName && rest.fullName === `${rest.firstName} ${rest.lastName}`) {
    delete rest.fullName;
  }
  if (typeof rest.wage === 'number' && rest.salary === rest.wage * 52) {
    delete rest.salary;
  }
  if (Array.isArray(rest.mainPositions) && arraysEqualShallow(rest.majorPositions, rest.mainPositions)) {
    delete rest.majorPositions;
  }
  if (Array.isArray(rest.subPositions) && arraysEqualShallow(rest.secondaryPositions, rest.subPositions)) {
    delete rest.secondaryPositions;
  }
  if (Array.isArray(rest.mainPositions) && rest.mainPositions.length === 1 && rest.mainPositions[0] === rest.pos) {
    delete rest.mainPositions;
  }

  // デフォルト値の省略
  for (const k of PLAYER_SAVE_FALSE_DEFAULTS) {
    if (rest[k] === false) delete rest[k];
  }
  for (const k of PLAYER_SAVE_NULL_DEFAULTS) {
    if (rest[k] === null) delete rest[k];
  }
  for (const k of PLAYER_SAVE_ZERO_DEFAULTS) {
    if (rest[k] === 0) delete rest[k];
  }
  for (const k of PLAYER_SAVE_EMPTY_ARRAY_DEFAULTS) {
    if (Array.isArray(rest[k]) && rest[k].length === 0) delete rest[k];
  }
  if (isPlainEmptyTriStat(rest.suspensionMatches)) delete rest.suspensionMatches;
  if (isPlainEmptyTriStat(rest.compYellowAccum)) delete rest.compYellowAccum;
  if (isDefaultContractClauses(rest.contractClauses)) delete rest.contractClauses;

  // 追加デフォルト値の省略（ロスレス復元可能）
  if (rest.form === 50) delete rest.form;
  if (rest.morale === 75) delete rest.morale;
  if (rest.preferredFoot === 'Right') delete rest.preferredFoot;
  if (rest.growthCurve === 'standard') delete rest.growthCurve;
  if (rest.isHomegrown === false) delete rest.isHomegrown;
  if (rest.slotIndex === null) delete rest.slotIndex;
  if (rest.ratedAppearances === 0) delete rest.ratedAppearances;
  if (rest.isStarter && rest.assignedPos === rest.pos) delete rest.assignedPos;
  if (rest._profStrictInitialized === true) delete rest._profStrictInitialized;
  if (rest.seasonExtStats && typeof rest.seasonExtStats === 'object') {
    const extVals = Object.values(rest.seasonExtStats);
    if (extVals.length === 0 || extVals.every(v => !v)) {
      delete rest.seasonExtStats;
    }
  }
  if (rest.growthProgress && typeof rest.growthProgress === 'object' && Object.values(rest.growthProgress).every(v => !v)) {
    delete rest.growthProgress;
  }
  if (rest.seasonGrowthDelta && typeof rest.seasonGrowthDelta === 'object' && Object.entries(rest.seasonGrowthDelta).every(([k, v]) => k === 'startOvr' ? false : !v) && rest.seasonGrowthDelta.startOvr === undefined) {
    delete rest.seasonGrowthDelta;
  }
  if (rest.careerStats && typeof rest.careerStats === 'object' && !Array.isArray(rest.careerStats)) {
    const cs = rest.careerStats;
    const csA = cs.appearances || 0;
    const csG = cs.goals || 0;
    const csAs = cs.assists || 0;
    const csM = cs.momCount || 0;
    if (csA === 0 && csG === 0 && csAs === 0 && csM === 0) {
      delete rest.careerStats;
    } else {
      rest._cs = csM > 0 ? [csA, csG, csAs, csM] : [csA, csG, csAs];
      delete rest.careerStats;
    }
  }
  if (compressHist) {
    if (rest.firstName && rest.lastName && rest.name === `${rest.firstName[0]}. ${rest.lastName}`) {
      // 氏名重複の削減（フルネーム復元は firstName + lastName で可能）
      delete rest.name;
    }
    delete rest.seasonGrowthDelta;
    delete rest.growthProgress;
  }

  // avatarData の配列パック化
  if (!compressHist && rest.avatarData && typeof rest.avatarData === 'object' && !Array.isArray(rest.avatarData)) {
    const av = rest.avatarData;
    const packed = [
      av.skinColor,
      av.hairStyle,
      av.hairColor,
      av.facialHair || 'none',
      av.accessories || 'none',
      av.eyeVariant || 0
    ];
    if (av.jerseyColor != null) packed.push(av.jerseyColor);
    rest._av = packed;
    delete rest.avatarData;
  }
  return rest;
}

/**
 * ロード時にコンパクト化された選手オブジェクトを元の構造へ完全復元する（既存セーブ後方互換）
 */
function hydrateCompactedPlayer(p) {
  if (!p || typeof p !== 'object') return p;
  if (Array.isArray(p._at) && p._at.length >= 6) {
    p.attributes = {
      finishing: Number(p._at[0]) || 50,
      dribbling: Number(p._at[1]) || 50,
      passing: Number(p._at[2]) || 50,
      pace: Number(p._at[3]) || 50,
      defending: Number(p._at[4]) || 50,
      stamina: Number(p._at[5]) || 50
    };
    delete p._at;
  }
  if (Array.isArray(p._cs)) {
    p.careerStats = {
      appearances: Number(p._cs[0]) || 0,
      goals: Number(p._cs[1]) || 0,
      assists: Number(p._cs[2]) || 0
    };
    if (p._cs.length > 3) p.careerStats.momCount = Number(p._cs[3]) || 0;
    delete p._cs;
  } else if (p.careerStats === undefined) {
    p.careerStats = { appearances: 0, goals: 0, assists: 0 };
  }
  if (p.euroClubId && p.clubId === undefined) {
    p.clubId = p.euroClubId;
  }
  if (p.name === undefined && p.firstName && p.lastName) {
    p.name = `${p.firstName[0]}. ${p.lastName}`;
  }
  if (p.form === undefined) p.form = 50;
  if (p.morale === undefined) p.morale = 75;
  if (p.preferredFoot === undefined) p.preferredFoot = 'Right';
  if (p.growthCurve === undefined) p.growthCurve = 'standard';
  if (p.isHomegrown === undefined) p.isHomegrown = false;
  if (p.slotIndex === undefined) p.slotIndex = null;
  if (p.ratedAppearances === undefined) p.ratedAppearances = 0;
  if (p.isStarter && p.assignedPos === undefined && p.pos !== undefined) p.assignedPos = p.pos;
  if (p.growthProgress === undefined) p.growthProgress = {};
  if (p.seasonGrowthDelta === undefined) p.seasonGrowthDelta = {};
  if (Array.isArray(p._av)) {
    if (!p.avatarData || typeof p.avatarData !== 'object') {
      p.avatarData = {
        skinColor: p._av[0],
        hairStyle: p._av[1],
        hairColor: p._av[2],
        facialHair: p._av[3] || 'none',
        accessories: p._av[4] || 'none',
        eyeVariant: typeof p._av[5] === 'number' ? p._av[5] : 0,
        jerseyColor: p._av.length > 6 ? p._av[6] : null
      };
    }
    delete p._av;
  }

  if (p.pos !== undefined) {
    if (p.position === undefined) p.position = p.pos;
    if (p.preferredPosition === undefined) p.preferredPosition = p.pos;
    if (p.primaryPosition === undefined) p.primaryPosition = p.pos;
    if (p.mainPositions === undefined) p.mainPositions = [p.pos];
  }
  if (p.subPositions === undefined) p.subPositions = [];
  if (p.majorPositions === undefined && Array.isArray(p.mainPositions)) {
    p.majorPositions = [...p.mainPositions];
  }
  if (p.secondaryPositions === undefined && Array.isArray(p.subPositions)) {
    p.secondaryPositions = [...p.subPositions];
  }
  if (p.growthCurve !== undefined && p.growthType === undefined) {
    p.growthType = p.growthCurve;
  }
  if (p.fullName === undefined && p.firstName && p.lastName) {
    p.fullName = `${p.firstName} ${p.lastName}`;
  }
  if (p.salary === undefined && typeof p.wage === 'number') {
    p.salary = p.wage * 52;
  }

  for (const k of PLAYER_SAVE_FALSE_DEFAULTS) {
    if (p[k] === undefined) p[k] = false;
  }
  for (const k of PLAYER_SAVE_NULL_DEFAULTS) {
    if (p[k] === undefined) p[k] = null;
  }
  for (const k of PLAYER_SAVE_ZERO_DEFAULTS) {
    if (p[k] === undefined) p[k] = 0;
  }
  for (const k of PLAYER_SAVE_EMPTY_ARRAY_DEFAULTS) {
    if (p[k] === undefined) p[k] = [];
  }
  if (p.suspensionMatches === undefined) {
    p.suspensionMatches = { league: 0, domesticCup: 0, euroCup: 0 };
  }
  if (p.compYellowAccum === undefined) {
    p.compYellowAccum = { league: 0, domesticCup: 0, euroCup: 0 };
  }
  if (p.contractClauses === undefined) {
    p.contractClauses = { releaseClause: null, appearanceBonus: 0, goalBonus: 0, sellOnPct: 0 };
  }
  return p;
}

function hydrateCompactedPlayersInState(stateObj) {
  if (!stateObj || typeof stateObj !== 'object') return;
  const hydrateList = (arr) => {
    if (!Array.isArray(arr)) return;
    for (let i = 0; i < arr.length; i++) {
      hydrateCompactedPlayer(arr[i]);
    }
  };
  const hydrateClubs = (clubs) => {
    if (!Array.isArray(clubs)) return;
    for (const c of clubs) {
      if (!c || typeof c !== 'object') continue;
      hydrateList(c.players);
      hydrateList(c.youthSquad);
    }
  };
  hydrateClubs(stateObj.clubs);
  if (stateObj.competitions) {
    ['championship', 'leagueOne', 'leagueTwo'].forEach(divCompKey => {
      if (stateObj.competitions[divCompKey]) {
        hydrateClubs(stateObj.competitions[divCompKey].clubs);
      }
    });
  }
  hydrateList(stateObj.transferMarket);
  hydrateList(stateObj.euroTransferList);
  hydrateList(stateObj.youthCandidates);
  hydrateList(stateObj.youthScoutReports);
  hydrateList(stateObj.preContractPlayers);
}

const COMP_STATS_BASE_NUM_KEYS = [
  'apps', 'ratedApps', 'goals', 'assists', 'totalRating',
  'cleanSheets', 'momCount', 'yellowCards', 'redCards'
];

const COMP_STATS_EXT_NUM_KEYS = [
  'starts', 'subApps', 'minutes', 'shots', 'shotsOnTarget', 'xg',
  'matchWinningGoals', 'pkGoals', 'dribbles', 'keyPasses', 'xa',
  'passesAttempted', 'passesCompleted', 'crosses', 'longBallsCompleted',
  'tackles', 'interceptions', 'clearances', 'blocks', 'aerialsWon',
  'fouls', 'saves', 'goalsConceded', 'psxgFaced', 'pkSaves'
];

function compactCompetitionStatsForSave(compStats) {
  if (!compStats || typeof compStats !== 'object') return {};
  const out = {};
  for (const [compKey, bucket] of Object.entries(compStats)) {
    if (!bucket || typeof bucket !== 'object') continue;
    const slimBucket = {};
    let count = 0;
    for (const [pid, rec] of Object.entries(bucket)) {
      if (!rec || typeof rec !== 'object') continue;
      const apps = Number(rec.appearances || rec.apps || 0);
      const goals = Number(rec.goals || 0);
      const assists = Number(rec.assists || 0);
      const cs = Number(rec.cleanSheets || 0);
      const mom = Number(rec.momCount || 0);
      if (apps <= 0 && goals <= 0 && assists <= 0 && cs <= 0 && mom <= 0) continue;
      const slimRec = {};
      for (const [fk, fv] of Object.entries(rec)) {
        if (fv === 0 || fv === false || fv === null || fv === undefined || fv === '') continue;
        if (typeof fv === 'number' && !Number.isFinite(fv)) continue;
        slimRec[fk] = fv;
      }
      slimBucket[pid] = slimRec;
      count++;
    }
    if (count > 0) out[compKey] = slimBucket;
  }
  return out;
}

function hydrateCompetitionStatsInState(stateObj) {
  if (!stateObj || typeof stateObj !== 'object') return;
  if (!stateObj.competitionStats || typeof stateObj.competitionStats !== 'object') {
    stateObj.competitionStats = {};
    return;
  }
  const allNumKeys = [...COMP_STATS_BASE_NUM_KEYS, ...COMP_STATS_EXT_NUM_KEYS];
  // 既存セーブ救済のため、0復元前の「null / NaN（汚染確定）」と「undefined（圧縮欠損）」を記録
  const missingByPidField = new Map();
  const trackFields = ['goals', 'assists', 'cleanSheets', 'momCount', 'yellowCards', 'redCards'];

  const compStats = stateObj.competitionStats;
  for (const [ck, bucket] of Object.entries(compStats)) {
    if (!bucket || typeof bucket !== 'object') continue;
    const isOfficial = ck && ck !== 'preseasonCup' && !ck.startsWith('foreign:');
    for (const [pid, rec] of Object.entries(bucket)) {
      if (!rec || typeof rec !== 'object') continue;
      if (isOfficial) {
        for (const fk of trackFields) {
          const raw = rec[fk];
          const isExplicitBad = raw === null || (typeof raw === 'number' && !Number.isFinite(raw));
          const isMissing = raw === undefined;
          if (isExplicitBad || isMissing) {
            let pMap = missingByPidField.get(pid);
            if (!pMap) { pMap = {}; missingByPidField.set(pid, pMap); }
            if (!pMap[fk]) pMap[fk] = [];
            pMap[fk].push({ ck, rec, explicitBad: isExplicitBad });
          }
        }
      }
      for (const k of allNumKeys) {
        const v = rec[k];
        if (typeof v !== 'number' || !Number.isFinite(v)) {
          rec[k] = 0;
        }
      }
      if (typeof rec.apps !== 'number' || !Number.isFinite(rec.apps)) {
        rec.apps = (typeof rec.appearances === 'number' && Number.isFinite(rec.appearances)) ? rec.appearances : 0;
      }
    }
  }

  // 選手レコード（全公式戦合計）から、欠損/NaN汚染で失われていた大会別数値を自動復元
  const allClubs = [];
  if (Array.isArray(stateObj.clubs)) allClubs.push(...stateObj.clubs);
  if (stateObj.competitions && typeof stateObj.competitions === 'object') {
    ['championship', 'leagueOne', 'leagueTwo'].forEach(dk => {
      const clubs = stateObj.competitions[dk] && stateObj.competitions[dk].clubs;
      if (Array.isArray(clubs)) allClubs.push(...clubs);
    });
  }
  const leagueKeys = new Set(['d1', 'd2', 'd3', 'd4']);
  const officialKeys = Object.keys(compStats).filter(ck => ck && ck !== 'preseasonCup' && !ck.startsWith('foreign:'));
  const visitedPlayers = new Set();
  for (const club of allClubs) {
    if (!club || !Array.isArray(club.players)) continue;
    for (const p of club.players) {
      if (!p || !p.id || visitedPlayers.has(p.id)) continue;
      visitedPlayers.add(p.id);
      const pMissing = missingByPidField.get(p.id);
      if (!pMissing) continue;
      for (const fk of trackFields) {
        const missList = pMissing[fk];
        if (!missList || missList.length === 0) continue;
        const playerTotal = Number(p[fk]);
        if (!Number.isFinite(playerTotal) || playerTotal <= 0) continue;
        let knownSum = 0;
        for (const ck of officialKeys) {
          const rec = compStats[ck] && compStats[ck][p.id];
          if (rec && Number.isFinite(rec[fk])) knownSum += rec[fk];
        }
        const diff = Math.round(playerTotal - knownSum);
        if (diff <= 0) continue;
        const explicitBads = missList.filter(m => m.explicitBad);
        const leagueMiss = missList.filter(m => leagueKeys.has(m.ck));
        let target = null;
        if (explicitBads.length === 1) {
          target = explicitBads[0];
        } else if (missList.length === 1) {
          target = missList[0];
        } else if (leagueMiss.length === 1 && (leagueMiss[0].rec.apps || 0) > 0) {
          target = leagueMiss[0];
        }
        if (target && target.rec) {
          target.rec[fk] = diff;
        }
      }
    }
  }
}

function saveGameToStorage(force = false, targetSlot = null) {
  if (autoSaveDebounceTimer) {
    clearTimeout(autoSaveDebounceTimer);
    autoSaveDebounceTimer = null;
  }
  if (!force && !appSettings.autoSaveEnabled) return false;
  if (!gameState.clubs || gameState.clubs.length === 0) return false;
  try {
    const slotId = normalizeSaveSlotId(targetSlot || getActiveSaveSlot());
    setActiveSaveSlot(slotId);
    const slotKey = getSlotStorageKey(slotId);
    const payload = {
      version: '1.1.0',
      slotId,
      savedAt: Date.now(),
      playerIdCounter,
      state: {
        gmName: gameState.gmName,
        gmProfile: typeof normalizeGmProfile === 'function' ? normalizeGmProfile(gameState.gmProfile) : (gameState.gmProfile || null),
        gmShortTermPledge: gameState.gmShortTermPledge || null,
        gmCinemaFlags: gameState.gmCinemaFlags || {},
        selectedClubId: gameState.selectedClubId,
        hasStartedOnce: true,
        season: gameState.season,
        activeCountry: (typeof getActiveCountry === 'function' ? getActiveCountry() : (gameState.activeCountry || 'ENG')),
        playerDivision: (typeof getPlayerDivision === 'function' ? getPlayerDivision() : (gameState.playerDivision || (isPlayerInSecondDivision() ? 'd2' : 'd1'))),
        currentWeek: gameState.currentWeek,
        totalWeeks: gameState.totalWeeks,
        isSeasonOver: gameState.isSeasonOver,
        isGameOver: gameState.isGameOver,
        consecutiveDeficitSeasons: gameState.consecutiveDeficitSeasons,
        paidPayrollWeeks: gameState.paidPayrollWeeks || 0,
        managerDelegationEnabled: Boolean(gameState.managerDelegationEnabled),
        d2PowerCalibratedV1: Boolean(gameState.d2PowerCalibratedV1),
        euroPowerCalibratedV1: Boolean(gameState.euroPowerCalibratedV1),
        lastSeasonStandingsOrder: gameState.lastSeasonStandingsOrder || null,
        lastSeasonCupWinners: gameState.lastSeasonCupWinners || null,
        lastPromotionRelegation: gameState.lastPromotionRelegation || null,
        d1BackgroundSchedule: gameState.d1BackgroundSchedule || null,
        divisionMatchdayOffsets: gameState.divisionMatchdayOffsets || null,
        _divisionMatchdayOffsetsMeta: gameState._divisionMatchdayOffsetsMeta || null,
        foreignLeagues: gameState.foreignLeagues || null,
        selectedForeignCountry: gameState.selectedForeignCountry || null,
        selectedForeignDivision: gameState.selectedForeignDivision || 'd1',
        activeTab: gameState.activeTab || 'office',
        rosterSubtab: gameState.rosterSubtab || 'board',
        teamSubtab: gameState.teamSubtab || 'standings',
        selectedCompView: gameState.selectedCompView || 'league',
        selectedLeagueDivision: gameState.selectedLeagueDivision || null,
        selectedDomesticCup: gameState.selectedDomesticCup || 'leagueCup',
        selectedEuroCup: gameState.selectedEuroCup || gameState.selectedEuropeanCup || 'championsCup',
        selectedEuroSubtab: gameState.selectedEuroSubtab || gameState.euroViewMode || 'standings',
        competitionStats: compactCompetitionStatsForSave(gameState.competitionStats),
        statsCompView: gameState.statsCompView || 'league',
        statsLeagueDivision: gameState.statsLeagueDivision || null,
        statsDomesticCup: gameState.statsDomesticCup || 'leagueCup',
        statsEuroCup: gameState.statsEuroCup || null,
        clubs: gameState.clubs,
        schedule: gameState.schedule,
        calendar: gameState.calendar,
        competitions: gameState.competitions,
        currentDayIndex: gameState.currentDayIndex,
        dailyLogs: gameState.dailyLogs,
        clubJournal: Array.isArray(gameState.clubJournal) ? gameState.clubJournal.slice(-120) : [],
        lastWeekResults: gameState.lastWeekResults,
        lastMatchTicker: gameState.lastMatchTicker,
        matchHistory: gameState.matchHistory || [],
        transferMarket: gameState.transferMarket,
        euroTransferList: gameState.euroTransferList || [],
        youthCandidates: gameState.youthCandidates,
        activeYouthScouts: gameState.activeYouthScouts || [],
        youthScoutReports: gameState.youthScoutReports || [],
        expiredMarketPool: Array.isArray(gameState.expiredMarketPool) ? gameState.expiredMarketPool : [],
        youthAwakeningSeason: typeof gameState.youthAwakeningSeason === 'number' ? gameState.youthAwakeningSeason : null,
        freeManagers: gameState.freeManagers || [],
        freeCoaches: gameState.freeCoaches || null,
        facilities: gameState.facilities,
        facilitiesVersion: gameState.facilitiesVersion || 2,
        facilityCondition: (gameState.facilityCondition && typeof gameState.facilityCondition === 'object')
          ? { ...gameState.facilityCondition }
          : { stadium: 100, training: 100, scouting: 100 },
        clubPrestige: (gameState.clubPrestige && typeof gameState.clubPrestige === 'object')
          ? gameState.clubPrestige
          : { museumLevel: 0, legendStatues: [], satelliteClubs: [] },
        clubPrestigeByClubId: (gameState.clubPrestigeByClubId && typeof gameState.clubPrestigeByClubId === 'object')
          ? gameState.clubPrestigeByClubId
          : {},
        lastSettlement: gameState.lastSettlement,
        lastSeasonSummaryHubCtx: (gameState.lastSeasonSummaryHubCtx && typeof gameState.lastSeasonSummaryHubCtx === 'object')
          ? {
              season: gameState.lastSeasonSummaryHubCtx.season,
              divLabel: gameState.lastSeasonSummaryHubCtx.divLabel,
              rank: gameState.lastSeasonSummaryHubCtx.rank,
              clubId: (gameState.lastSeasonSummaryHubCtx.club && gameState.lastSeasonSummaryHubCtx.club.id) || gameState.lastSeasonSummaryHubCtx.clubId || null,
              retiredLegends: Array.isArray(gameState.lastSeasonSummaryHubCtx.retiredLegends) ? gameState.lastSeasonSummaryHubCtx.retiredLegends : [],
              pledgeEval: gameState.lastSeasonSummaryHubCtx.pledgeEval || null,
              promoRelResult: gameState.lastSeasonSummaryHubCtx.promoRelResult || null,
              jobOffers: Array.isArray(gameState.lastSeasonSummaryHubCtx.jobOffers) ? gameState.lastSeasonSummaryHubCtx.jobOffers : []
            }
          : null,
        incomingOffers: gameState.incomingOffers || [],
        outgoingOffers: gameState.outgoingOffers || [],
        offersSubtab: gameState.offersSubtab || 'incoming',
        targetShortlist: gameState.targetShortlist || [],
        preContractPlayers: gameState.preContractPlayers || [],
        hasPreContractDepartureThisSeason: Boolean(gameState.hasPreContractDepartureThisSeason),
        incomingTransferOffer: gameState.incomingTransferOffer || null,
        pendingMegaOffer: gameState.pendingMegaOffer || null,
        pendingRetirementConsultations: Array.isArray(gameState.pendingRetirementConsultations) ? [...gameState.pendingRetirementConsultations] : [],
        pendingSponsorSlots: Array.isArray(gameState.pendingSponsorSlots) ? [...gameState.pendingSponsorSlots] : [],
        sponsorDeadlineDayIndex: typeof gameState.sponsorDeadlineDayIndex === 'number' ? gameState.sponsorDeadlineDayIndex : null,
        sponsorWindowClosed: Boolean(gameState.sponsorWindowClosed),
        pendingInitialStaffSetup: Boolean(gameState.pendingInitialStaffSetup),
        pendingCommercialSetup: Boolean(gameState.pendingCommercialSetup),
        lastIdentityCustomizedSeason: typeof gameState.lastIdentityCustomizedSeason === 'number' ? gameState.lastIdentityCustomizedSeason : null,
        commercialSubtab: gameState.commercialSubtab || 'stadium',
        facilitiesSubtab: gameState.facilitiesSubtab || 'finance',
        financeSubtab: gameState.financeSubtab || 'overview',
        marketSubtab: gameState.marketSubtab || 'market',
        marketFilter: gameState.marketFilter || { category: 'ALL', clubId: 'ALL', position: 'ALL', sortKey: 'ovr-desc', searchQuery: '' },
        scoutingIntel: gameState.scoutingIntel || {},
        activeScoutAssignments: gameState.activeScoutAssignments || [],
        installments: gameState.installments || [],
        sellOnRights: gameState.sellOnRights || [],
        intlBreakState: gameState.intlBreakState || null,
        calendarVersion: gameState.calendarVersion || 1,
        nationalTournamentHistory: Array.isArray(gameState.nationalTournamentHistory) ? gameState.nationalTournamentHistory.slice(0, 60) : [],
        pendingBoardCrisis: Boolean(gameState.pendingBoardCrisis),
        pendingBoardCrisisReason: gameState.pendingBoardCrisisReason || null,
        pendingDeadlineOffer: Boolean(gameState.pendingDeadlineOffer),
        lastDeadlineDayIndex: typeof gameState.lastDeadlineDayIndex === 'number' ? gameState.lastDeadlineDayIndex : null,
        deadlineDayState: gameState.deadlineDayState || null,
        _secAlertsShown: (gameState._secAlertsShown && typeof gameState._secAlertsShown === 'object') ? { ...gameState._secAlertsShown } : {},
        _identityInboxSentSeason: typeof gameState._identityInboxSentSeason === 'number' ? gameState._identityInboxSentSeason : null,
        leagueTitleClinchedSeason: typeof gameState.leagueTitleClinchedSeason === 'number' ? gameState.leagueTitleClinchedSeason : null,
        recentConsultedPlayerIds: Array.isArray(gameState.recentConsultedPlayerIds) ? [...gameState.recentConsultedPlayerIds] : [],
        lastConflictCoachCategory: gameState.lastConflictCoachCategory || null,
        windowTransferRecap: gameState.windowTransferRecap || { signings: [], departures: [] },
        secretaryId: gameState.secretaryId || 'sec_claire',
        secretaryContractSeason: Number(gameState.secretaryContractSeason || gameState.season || 1),
        inboxMessages: Array.isArray(gameState.inboxMessages) ? gameState.inboxMessages.slice(0, 40) : [],
        newsFeed: Array.isArray(gameState.newsFeed) ? gameState.newsFeed.slice(0, 40) : [],
        snsFeed: Array.isArray(gameState.snsFeed) ? gameState.snsFeed.slice(0, 40) : [],
        snsRecentSignatures: Array.isArray(gameState.snsRecentSignatures) ? gameState.snsRecentSignatures.slice(0, 50) : [],
        snsRecentPartKeys: Array.isArray(gameState.snsRecentPartKeys) ? gameState.snsRecentPartKeys.slice(0, 40) : [],
        lastAmbientSnsDayIndex: gameState.lastAmbientSnsDayIndex !== undefined ? gameState.lastAmbientSnsDayIndex : null,
        snsUnreadCount: Math.max(0, Math.min(Array.isArray(gameState.snsFeed) ? Math.min(40, gameState.snsFeed.length) : 0, Math.floor(Number(gameState.snsUnreadCount) || 0))),
        snsCategoryFilter: gameState.snsCategoryFilter || 'ALL',
        _notifiedSpecialMatchKey: gameState._notifiedSpecialMatchKey || null,
        managerWishes: gameState.managerWishes || null,
        officeCommTab: gameState.officeCommTab || 'messages',
        inboxCategoryFilter: gameState.inboxCategoryFilter || 'ALL',
        newsCategoryFilter: gameState.newsCategoryFilter || 'ALL',
        monthlyLedger: gameState.monthlyLedger || null,
        monthlyReports: Array.isArray(gameState.monthlyReports) ? gameState.monthlyReports.slice(0, 12) : [],
        monthlyGrowthLog: Array.isArray(gameState.monthlyGrowthLog) ? gameState.monthlyGrowthLog.slice(0, 80) : [],
        pendingLineupConsultation: gameState.pendingLineupConsultation || null,
        gmLineupProposalMatchCount: Number(gameState.gmLineupProposalMatchCount || 0),
        trackedLineupProposals: Array.isArray(gameState.trackedLineupProposals) ? gameState.trackedLineupProposals.slice(0, 20) : [],
        pendingManagerRenewalDecision: Boolean(gameState.pendingManagerRenewalDecision),
        pendingCoachRenewalDecision: Boolean(gameState.pendingCoachRenewalDecision),
        selectedCupRounds: (gameState.selectedCupRounds && typeof gameState.selectedCupRounds === 'object') ? gameState.selectedCupRounds : {},
        selectedEuroScheduleRound: (gameState.selectedEuroScheduleRound && typeof gameState.selectedEuroScheduleRound === 'object') ? gameState.selectedEuroScheduleRound : {},
        _plannedCupSlots: Array.isArray(gameState._plannedCupSlots) ? gameState._plannedCupSlots : null,
        totalPlayerMatchesPlayed: Number(gameState.totalPlayerMatchesPlayed || 0),
    totalPlayerWins: Number(gameState.totalPlayerWins || 0),
        lastConsultationMatchCount: Number(gameState.lastConsultationMatchCount || 0),
        consultationSeq: Number(gameState.consultationSeq || 0),
        lastExitRequestDayIndex: typeof gameState.lastExitRequestDayIndex === 'number' ? gameState.lastExitRequestDayIndex : null,
        // 直近10シーズンはフル詳細を保持、11年目以降は軽量サマリー化して最大100年分を永続保存
        seasonAwardsHistory: Array.isArray(gameState.seasonAwardsHistory)
          ? gameState.seasonAwardsHistory.slice(0, 100).map((entry, idx) => {
              if (!entry || typeof entry !== 'object' || idx < 10) return entry;
              return {
                season: entry.season,
                seasonYear: entry.seasonYear,
                championName: entry.championName || (entry.leagueChampion && entry.leagueChampion.name) || null,
                playerRank: entry.playerRank || null,
                mvp: entry.mvp ? { name: entry.mvp.name, clubName: entry.mvp.clubName, pos: entry.mvp.pos } : null,
                topScorer: entry.topScorer ? { name: entry.topScorer.name, clubName: entry.topScorer.clubName, goals: entry.topScorer.goals } : null,
                topAssister: entry.topAssister ? { name: entry.topAssister.name, clubName: entry.topAssister.clubName, assists: entry.topAssister.assists } : null,
                _archived: true
              };
            })
          : [],
        monthlyAwardsHistory: Array.isArray(gameState.monthlyAwardsHistory) ? gameState.monthlyAwardsHistory.slice(0, 24) : [],
        monthlyPlayerBaseline: (gameState.monthlyPlayerBaseline && typeof gameState.monthlyPlayerBaseline === 'object') ? gameState.monthlyPlayerBaseline : {},
        clubHallOfFame: (gameState.clubHallOfFame && typeof gameState.clubHallOfFame === 'object') ? gameState.clubHallOfFame : { players: {}, singleSeasonRecords: {}, milestonesIssued: {}, titleRaceNewsSeason: null, seasonTimeline: [], seasonTopTransfer: null },
        clubHallOfFameByClubId: (gameState.clubHallOfFameByClubId && typeof gameState.clubHallOfFameByClubId === 'object') ? gameState.clubHallOfFameByClubId : {},
        gmCareer: (gameState.gmCareer && typeof gameState.gmCareer === 'object') ? gameState.gmCareer : null,
        worldWinnersHistory: Array.isArray(gameState.worldWinnersHistory) ? gameState.worldWinnersHistory : [],
        seasonChronicleSummary: Array.isArray(gameState.seasonChronicleSummary) ? gameState.seasonChronicleSummary : [],
        pendingJobApplications: Array.isArray(gameState.pendingJobApplications) ? gameState.pendingJobApplications : [],
        seasonEndPressDoneSeason: typeof gameState.seasonEndPressDoneSeason === 'number' ? gameState.seasonEndPressDoneSeason : null,
        pressConferenceState: (gameState.pressConferenceState && typeof gameState.pressConferenceState === 'object') ? gameState.pressConferenceState : { lastDayIdx: -99, triggeredKeys: {}, streakWin: 0, streakLoss: 0 },
        rivalryRecord: (gameState.rivalryRecord && typeof gameState.rivalryRecord === 'object') ? gameState.rivalryRecord : {},
        dynamicRivals: Array.isArray(gameState.dynamicRivals) ? gameState.dynamicRivals : [],
        midSeasonAppointment: (gameState.midSeasonAppointment && typeof gameState.midSeasonAppointment === 'object') ? gameState.midSeasonAppointment : null,
        dismissedFromClubs: Array.isArray(gameState.dismissedFromClubs) ? gameState.dismissedFromClubs : [],
        agentRelations: (gameState.agentRelations && typeof gameState.agentRelations === 'object') ? gameState.agentRelations : {},
        promiseEvalHistory: (gameState.promiseEvalHistory && typeof gameState.promiseEvalHistory === 'object') ? gameState.promiseEvalHistory : {},
        gmProposalBonusMatchCount: Number(gameState.gmProposalBonusMatchCount) || 0,
        sponsorRerollCountBySlot: (gameState.sponsorRerollCountBySlot && typeof gameState.sponsorRerollCountBySlot === 'object') ? gameState.sponsorRerollCountBySlot : {},
        managerRerollCount: Number(gameState.managerRerollCount) || 0,
        coachRerollCountByCategory: (gameState.coachRerollCountByCategory && typeof gameState.coachRerollCountByCategory === 'object') ? gameState.coachRerollCountByCategory : {},
        bonusYouthScoutSlotsSeason: Number(gameState.bonusYouthScoutSlotsSeason) || 0,
        bonusYouthScoutSlotsSeasonNum: Number(gameState.bonusYouthScoutSlotsSeasonNum) || 0,
        randomEventState: (gameState.randomEventState && typeof gameState.randomEventState === 'object') ? gameState.randomEventState : { seasonCount: 0, lastSeason: 1, cooldowns: {} },
        legendSuccessorsGenerated: (gameState.legendSuccessorsGenerated && typeof gameState.legendSuccessorsGenerated === 'object') ? gameState.legendSuccessorsGenerated : {},
        pendingGmJobOffers: Array.isArray(gameState.pendingGmJobOffers) ? gameState.pendingGmJobOffers : []
      }
    };
    if (typeof dehydrateCompetitionsForSave === 'function') {
      payload.state.competitions = dehydrateCompetitionsForSave(gameState.competitions);
    }
    const slimClubRef = (c) => (c && typeof c === 'object')
      ? { id: c.id, name: c.name, shortName: c.shortName, shortCode: c.shortCode, isPlayer: Boolean(c.isPlayer), primaryColor: c.primaryColor, secondaryColor: c.secondaryColor, accentColor: c.accentColor, pattern: c.pattern, shape: c.shape, emblem: c.emblem, kit: c.kit, customIdentity: Boolean(c.customIdentity) }
      : null;
    const slimScorerEntry = (s) => {
      if (!s || typeof s !== 'object') return s;
      return {
        minute: s.minute,
        name: s.name || (s.scorer && s.scorer.name) || '',
        scorer: s.scorer ? { id: s.scorer.id, name: s.scorer.name } : null,
        assister: s.assister ? { id: s.assister.id, name: s.assister.name } : null
      };
    };
    const slimSubEvent = (ev) => {
      if (!ev || typeof ev !== 'object') return ev;
      return {
        minute: ev.minute,
        clubId: ev.clubId,
        outPlayer: ev.outPlayer ? { id: ev.outPlayer.id, name: ev.outPlayer.name, pos: ev.outPlayer.pos, squadNumber: ev.outPlayer.squadNumber } : null,
        inPlayer: ev.inPlayer ? { id: ev.inPlayer.id, name: ev.inPlayer.name, pos: ev.inPlayer.pos, squadNumber: ev.inPlayer.squadNumber } : null
      };
    };
    const slimYellowCard = (ev) => {
      if (!ev || typeof ev !== 'object') return ev;
      return {
        minute: ev.minute != null ? ev.minute : null,
        clubId: ev.clubId,
        player: ev.player ? { id: ev.player.id, name: ev.player.name, pos: ev.player.pos } : null
      };
    };
    const slimRedCard = (ev) => {
      if (!ev || typeof ev !== 'object') return ev;
      return {
        minute: ev.minute != null ? ev.minute : null,
        clubId: ev.clubId,
        isSecondYellow: Boolean(ev.isSecondYellow),
        player: ev.player ? { id: ev.player.id, name: ev.player.name, pos: ev.player.pos } : null
      };
    };
    const slimMatchRecord = (m, minimal = false) => {
      if (!m || typeof m !== 'object') return m;
      const out = { ...m };
      if (out.homeClub && !out.homeId && out.homeClub.id) out.homeId = out.homeClub.id;
      if (out.awayClub && !out.awayId && out.awayClub.id) out.awayId = out.awayClub.id;
      if (out.homeClub && !out.homeName && out.homeClub.name) out.homeName = out.homeClub.name;
      if (out.awayClub && !out.awayName && out.awayClub.name) out.awayName = out.awayClub.name;
      if ('homeClub' in out) delete out.homeClub;
      if ('awayClub' in out) delete out.awayClub;
      if (minimal && !out.isPlayerMatch) {
        delete out.momClub;
        delete out.momPlayer;
        delete out.homeScorers;
        delete out.awayScorers;
        delete out.homeSubEvents;
        delete out.awaySubEvents;
        delete out.yellowCardEvents;
        delete out.redCardEvents;
        return out;
      }
      if (out.momClub) out.momClub = slimClubRef(out.momClub);
      if (out.momPlayer) {
        out.momPlayer = {
          id: out.momPlayer.id,
          name: out.momPlayer.name,
          squadNumber: out.momPlayer.squadNumber,
          pos: out.momPlayer.pos,
          assignedPos: out.momPlayer.assignedPos
        };
      }
      if (Array.isArray(out.homeScorers)) out.homeScorers = out.homeScorers.map(slimScorerEntry);
      if (Array.isArray(out.awayScorers)) out.awayScorers = out.awayScorers.map(slimScorerEntry);
      if (Array.isArray(out.homeSubEvents)) out.homeSubEvents = out.homeSubEvents.map(slimSubEvent);
      if (Array.isArray(out.awaySubEvents)) out.awaySubEvents = out.awaySubEvents.map(slimSubEvent);
      if (Array.isArray(out.yellowCardEvents)) out.yellowCardEvents = out.yellowCardEvents.map(slimYellowCard);
      if (Array.isArray(out.redCardEvents)) out.redCardEvents = out.redCardEvents.map(slimRedCard);
      return out;
    };
    const slimScheduleWeeks = (sched, minimal = false) => {
      if (!Array.isArray(sched)) return sched;
      return sched.map(wk => Array.isArray(wk) ? wk.map(m => slimMatchRecord(m, minimal)) : wk);
    };
    const slimMatchList = (arr) => (arr || []).map(r => ({
      ...r,
      homeClub: slimClubRef(r.homeClub),
      awayClub: slimClubRef(r.awayClub),
      momPlayer: r.momPlayer ? { id: r.momPlayer.id, name: r.momPlayer.name, squadNumber: r.momPlayer.squadNumber, pos: r.momPlayer.pos, assignedPos: r.momPlayer.assignedPos } : null,
      momClub: slimClubRef(r.momClub),
      homeScorers: Array.isArray(r.homeScorers) ? r.homeScorers.map(slimScorerEntry) : [],
      awayScorers: Array.isArray(r.awayScorers) ? r.awayScorers.map(slimScorerEntry) : [],
      homeSubEvents: Array.isArray(r.homeSubEvents) ? r.homeSubEvents.map(slimSubEvent) : [],
      awaySubEvents: Array.isArray(r.awaySubEvents) ? r.awaySubEvents.map(slimSubEvent) : [],
      yellowCardEvents: Array.isArray(r.yellowCardEvents) ? r.yellowCardEvents.map(slimYellowCard) : [],
      redCardEvents: Array.isArray(r.redCardEvents) ? r.redCardEvents.map(slimRedCard) : []
    }));
    payload.state.schedule = slimScheduleWeeks(gameState.schedule, true);
    payload.state.d1BackgroundSchedule = slimScheduleWeeks(gameState.d1BackgroundSchedule, true);
    payload.state.lastWeekResults = slimMatchList(gameState.lastWeekResults);
    payload.state.matchHistory = slimMatchList(gameState.matchHistory);
    // competitionStats から出場0・得点0・アシスト0の空レコードを除外し、NaN等を排除して容量削減
    if (payload.state.competitionStats && typeof payload.state.competitionStats === 'object') {
      payload.state.competitionStats = compactCompetitionStatsForSave(payload.state.competitionStats);
    }

    // シリアライズ容量削減（元データ破壊なし）：
    // 1) calendar 内の matchFixture は schedule と完全重複するため除外（ロード時に再結合）し、matchResult 内の選手/クラブ全量も軽量化
    if (Array.isArray(payload.state.calendar)) {
      payload.state.calendar = payload.state.calendar.map(d => {
        if (!d || typeof d !== 'object') return d;
        const { matchFixture, ...rest } = d;
        if (rest.matchResult && typeof rest.matchResult === 'object') {
          const mr = { ...rest.matchResult };
          if (mr.oppClub) mr.oppClub = slimClubRef(mr.oppClub);
          if (mr.homeClub) mr.homeClub = slimClubRef(mr.homeClub);
          if (mr.awayClub) mr.awayClub = slimClubRef(mr.awayClub);
          if (mr.momClub) mr.momClub = slimClubRef(mr.momClub);
          if (mr.momPlayer) {
            mr.momPlayer = { id: mr.momPlayer.id, name: mr.momPlayer.name, squadNumber: mr.momPlayer.squadNumber, pos: mr.momPlayer.pos };
          }
          if (Array.isArray(mr.scorers)) mr.scorers = mr.scorers.map(slimScorerEntry);
          if (Array.isArray(mr.homeScorers)) mr.homeScorers = mr.homeScorers.map(slimScorerEntry);
          if (Array.isArray(mr.awayScorers)) mr.awayScorers = mr.awayScorers.map(slimScorerEntry);
          if (Array.isArray(mr.homeSubEvents)) mr.homeSubEvents = mr.homeSubEvents.map(slimSubEvent);
          if (Array.isArray(mr.awaySubEvents)) mr.awaySubEvents = mr.awaySubEvents.map(slimSubEvent);
          if (Array.isArray(mr.yellowCardEvents)) mr.yellowCardEvents = mr.yellowCardEvents.map(slimYellowCard);
          if (Array.isArray(mr.redCardEvents)) mr.redCardEvents = mr.redCardEvents.map(slimRedCard);
          rest.matchResult = mr;
        }
        return rest;
      });
    }
    // 2) 選手の重複エイリアス・デフォルト値・attributes・avatarData構造をロスレスでコンパクト化
    const stripPlayerListAttrs = (arr, compressHist = false) => {
      if (!Array.isArray(arr)) return arr;
      return arr.map(p => compactPlayerForSave(p, compressHist));
    };
    const stripClubPlayerAttrs = (clubsArr, compressCpuHist = false) => {
      if (!Array.isArray(clubsArr)) return clubsArr;
      return clubsArr.map(c => {
        if (!c || !Array.isArray(c.players)) return c;
        const copy = {
          ...c,
          players: stripPlayerListAttrs(c.players, compressCpuHist && !c.isPlayer)
        };
        if (Array.isArray(c.youthSquad)) {
          copy.youthSquad = stripPlayerListAttrs(c.youthSquad, compressCpuHist && !c.isPlayer);
        }
        return copy;
      });
    };
    payload.state.clubs = stripClubPlayerAttrs(gameState.clubs, true);
    payload.state.transferMarket = stripPlayerListAttrs(gameState.transferMarket, false);
    // 欧州全135クラブ選手は履歴・アバターを省いてコンパクト化（アバターは描画時に自動補完）
    payload.state.euroTransferList = stripPlayerListAttrs(gameState.euroTransferList, true);
    payload.state.youthCandidates = stripPlayerListAttrs(gameState.youthCandidates, false);
    payload.state.preContractPlayers = stripPlayerListAttrs(gameState.preContractPlayers, false);
    if (payload.state.competitions) {
      ['championship', 'leagueOne', 'leagueTwo'].forEach(divCompKey => {
        if (payload.state.competitions[divCompKey] && Array.isArray(payload.state.competitions[divCompKey].clubs)) {
          payload.state.competitions[divCompKey] = {
            ...payload.state.competitions[divCompKey],
            clubs: stripClubPlayerAttrs(payload.state.competitions[divCompKey].clubs, true)
          };
        }
      });
    }

    requestPersistentStorageOnce();
    const hasIdb = typeof indexedDB !== 'undefined' && Boolean(indexedDB);
    const isLargeSave = Array.isArray(gameState.euroTransferList) && gameState.euroTransferList.length >= 600;

    if (hasIdb && (isLargeSave || __localStorageQuotaExceeded)) {
      // 大容量時はJSON.stringify二重変換とlocalStorage溢れ試行をスキップし、IndexedDBへ直接保存してラグを回避
      // IDB書き込み完了前にlocalStorageを削除すると離脱時に消失するため、書き込み成功後にのみ削除する
      const savedTs = payload.savedAt;
      writeSaveToIndexedDB(payload, slotId, null, { forceMirror: Boolean(force) }).then((ok) => {
        if (ok) {
          const curCached = __idbCachedSavesBySlot[slotId];
          if (!curCached || (curCached.savedAt || 0) >= savedTs) {
            try { localStorage.removeItem(slotKey); } catch (_) {}
          }
        }
      });
      purgeInactiveSlotsFromLocalStorage(slotId);
      if (__idbCachedSavesBySlot[slotId]) {
        autoSaveDirty = false;
        updateCareerRecordsFromCurrentState();
        return true;
      }
      return false;
    }

    const serialized = JSON.stringify(payload);
    // 全スロット本体はIndexedDBへ完全保存し、localStorageにはアクティブな1スロットのみ保持（溢れリトライを廃止）
    writeSaveToIndexedDB(payload, slotId, serialized, { forceMirror: Boolean(force) });
    purgeInactiveSlotsFromLocalStorage(slotId);

    let localStorageSaved = false;
    try {
      localStorage.setItem(slotKey, serialized);
      localStorageSaved = true;
    } catch (storageErr) {
      const isQuotaErr = storageErr && (
        storageErr.name === 'QuotaExceededError'
        || storageErr.name === 'NS_ERROR_DOM_QUOTA_REACHED'
        || storageErr.code === 22
        || storageErr.code === 1014
      );
      if (!isQuotaErr) throw storageErr;
      __localStorageQuotaExceeded = true;
      localStorageSaved = false;
    }
    if (localStorageSaved || __idbCachedSavesBySlot[slotId]) {
      autoSaveDirty = false;
      updateCareerRecordsFromCurrentState();
      return true;
    }
    return false;
  } catch (e) {
    console.error('[saveGameToStorage] Failed to save game:', e);
    if (!hasShownStorageQuotaWarning) {
      hasShownStorageQuotaWarning = true;
      if (typeof addDailyLog === 'function') {
        addDailyLog('【保存容量上限】空き容量不足のため自動保存できませんでした。');
      }
      if (typeof showAppAlert === 'function') {
        showAppAlert('空き容量不足のため、セーブデータを保存できませんでした。不要なデータやセーブ枠を整理してください。');
      }
    }

    return false;
  }
}

function getSavedGameSummary(slotId = null) {
  try {
    const id = normalizeSaveSlotId(slotId || getActiveSaveSlot());
    const slotKey = getSlotStorageKey(id);
    let lsParsed = null;
    try {
      const raw = localStorage.getItem(slotKey);
      if (raw) {
        const p = JSON.parse(raw);
        if (p && p.state && Array.isArray(p.state.clubs)) {
          lsParsed = p;
        }
      }
    } catch (e) {}

    const idbRaw = __idbCachedSavesBySlot[id];
    const idbParsed = (idbRaw && idbRaw.state && Array.isArray(idbRaw.state.clubs))
      ? idbRaw
      : null;

    let parsed = null;
    if (lsParsed && idbParsed) {
      parsed = ((idbParsed.savedAt || 0) > (lsParsed.savedAt || 0)) ? idbParsed : lsParsed;
    } else {
      parsed = lsParsed || idbParsed;
    }
    if (!parsed || !parsed.state || !Array.isArray(parsed.state.clubs)) return null;
    const st = parsed.state;
    const d2Clubs = st.competitions && st.competitions.championship && st.competitions.championship.clubs;
    const d3Clubs = st.competitions && st.competitions.leagueOne && st.competitions.leagueOne.clubs;
    const d4Clubs = st.competitions && st.competitions.leagueTwo && st.competitions.leagueTwo.clubs;
    const d1Player = st.clubs.find(c => c && c.isPlayer) || null;
    const d2Player = Array.isArray(d2Clubs) ? d2Clubs.find(c => c && c.isPlayer) : null;
    const d3Player = Array.isArray(d3Clubs) ? d3Clubs.find(c => c && c.isPlayer) : null;
    const d4Player = Array.isArray(d4Clubs) ? d4Clubs.find(c => c && c.isPlayer) : null;
    const playerClub = d1Player || d2Player || d3Player || d4Player || st.clubs[0];
    const activeCC = String(st.activeCountry || (playerClub && playerClub.country) || 'ENG').toUpperCase();
    const pDiv = d4Player ? 'd4' : (d3Player ? 'd3' : (d2Player ? 'd2' : (d1Player ? 'd1' : (st.playerDivision || 'd1'))));
    const divisionLabel = typeof getDivisionCode === 'function'
      ? getDivisionCode(pDiv, activeCC)
      : `${activeCC}-${pDiv.toUpperCase()}`;
    const divMetaSaved = typeof getDivisionMeta === 'function' ? getDivisionMeta(pDiv, activeCC) : null;
    const fallbackTotalWeeks = (divMetaSaved && divMetaSaved.totalRounds) || (pDiv !== 'd1' ? 46 : 38);
    const clubName = playerClub ? playerClub.name : 'ウエストロンドン B';
    const clubId = playerClub ? playerClub.id : (st.selectedClubId || 'london_fc');
    const gmName = st.gmName || 'L. Vance';
    const season = st.season || 1;
    const week = Math.min(st.totalWeeks || fallbackTotalWeeks, (st.currentWeek || 0) + (st.isSeasonOver ? 0 : 1));
    const weekLabel = st.isSeasonOver ? 'オフシーズン' : `第${week}節`;
    const funds = playerClub && typeof playerClub.funds === 'number' ? playerClub.funds : null;
    const savedAt = parsed.savedAt || 0;
    return {
      slotId: id,
      activeCountry: activeCC,
      clubId,
      clubName,
      clubObj: playerClub || null,
      divisionLabel,
      gmName,
      season,
      weekLabel,
      funds,
      savedAt,
      summaryText: `Slot ${id}　${clubName} (${divisionLabel})　${season}年目　${weekLabel}`,
      parsed
    };
  } catch (e) {
    return null;
  }
}

function getAllSaveSlotSummaries() {
  const activeId = getActiveSaveSlot();
  const maxSlots = getEffectiveSaveSlotCount();
  const list = [];
  for (let id = 1; id <= maxSlots; id++) {
    list.push({
      slotId: id,
      isActive: id === activeId,
      summary: getSavedGameSummary(id)
    });
  }
  return list;
}

function deleteSaveSlot(slotId) {
  const id = normalizeSaveSlotId(slotId);
  try {
    localStorage.removeItem(getSlotStorageKey(id));
  } catch (e) {}
  deleteSaveFromIndexedDB(id);
  if (typeof updateContinueButtonUI === 'function') updateContinueButtonUI();
  if (typeof renderSaveSlotsList === 'function') renderSaveSlotsList();
}

const LEGACY_CLUB_NAME_MIGRATIONS = {
  'マンチェスター・B': 'マンチェスター B',
  'マンチェスター・R': 'マンチェスター R',
  'リバプール・B': 'リヴァプール R',
  'ノースロンドン・A': 'ノースロンドン R',
  'ロンドン・FC': 'ウエストロンドン B',
  'ノースロンドン・W': 'ハーリンゲイ W',
  'ニューカッスル・U': 'ニューカッスル K',
  'アストン・V': 'ミッドランズ C',
  'ブライトン・G': 'ブライトン G',
  'イーストロンドン・H': 'イーストロンドン C',
  'サウスロンドン・P': 'サウスロンドン E',
  'ウェストロンドン・C': 'テムズ W',
  'ウェストロンドン・B': 'ハウンズロー R',
  'ミッドランズ・W': 'ウルヴァーハンプトン G',
  'マージーサイド・B': 'マージーサイド B',
  'サウスコースト・C': 'ボーンマス C',
  'ノッティンガム・R': 'ノッティンガム R',
  'レスター・F': 'レスター B',
  'サウサンプトン・S': 'サウサンプトン R',
  'イプスウィッチ・T': 'イプスウィッチ B',
  'マドリード・ブランコス': 'マドリード W',
  'バルセロナ・カタルーニャ': 'バルセロナ G',
  'ミュンヘン・バヴァリア': 'ミュンヘン R',
  'ミラノ・ロッソネリ': 'ミラノ R',
  'トリノ・ビアンコネリ': 'ピエモンテ W',
  'パリ・メトロポリタン': 'パリ B',
  'シェフィールド・S': 'シェフィールド B',
  'リーズ・U': 'リーズ W',
  'バーンリー・C': 'バーンリー C',
  'ノリッジ・C': 'ノリッジ Y',
  'ワトフォード・H': 'ワトフォード Y',
  'ミドルズブラ・B': 'ミドルズブラ R',
  'ウェストブロム・A': 'サンドウェル B',
  'コヴェントリー・C': 'コヴェントリー S',
  'プレストン・NE': 'プレストン W',
  'ブリストル・C': 'ブリストル R',
  'ストーク・C': 'ストーク R',
  'スウォンジー・C': 'スウォンジー W',
  'カーディフ・C': 'カーディフ B',
  'ミルウォール・L': 'ドックランズ N',
  'ブラックバーン・R': 'ブラックバーン B',
  'クイーンズパーク・R': 'ハマースミス B',
  'ハル・C': 'ハル Y',
  'サンダーランド・A': 'サンダーランド R',
  'バーミンガム・C': 'バーミンガム B',
  'アーセナル A': 'ノースロンドン R',
  'チェルシー B': 'ウエストロンドン B',
  'トッテナム W': 'ハーリンゲイ W',
  'アストンヴィラ V': 'ミッドランズ C',
  'クリスタルパレス P': 'サウスロンドン E',
  'フラム W': 'テムズ W',
  'ブレントフォード B': 'ハウンズロー R',
  'エヴァートン B': 'マージーサイド B',
  'ウェストハム W': 'イーストロンドン C',
  'ウェストブロム B': 'サンドウェル B',
  'ミルウォール B': 'ドックランズ N',
  'クイーンズパーク B': 'ハマースミス B',
  'チャールトン R': 'グリニッジ R',
  'レイトン R': 'ウォルサム R',
  'ブリストルローバーズ B': 'エイヴォン B',
  'ポートヴェイル W': 'ポッタリーズ W',
  'ウィンブルドン B': 'マートン B',
  'ノッツ K': 'トレント K',
  'トランメア W': 'バーケンヘッド W',
  'フォレストグリーン G': 'ネイルズワース G',
  'レアルマドリード W': 'マドリード W',
  'アトレティコ R': 'カスティーリャ R',
  'ソシエダ B': 'サンセバスティアン B',
  'ベティス G': 'アンダルシア G',
  'セルタ S': 'ビーゴ S',
  'オサスナ R': 'パンプローナ R',
  'ラージョ R': 'バジェカス R',
  'アラベス B': 'ビトリア B',
  'エスパニョール B': 'カタルーニャ B',
  'レバンテ B': 'トゥリア B',
  'スポルティング R': 'ヒホン R',
  'ラシン G': 'サンタンデール G',
  'ミランデス R': 'ミランダ R',
  'デポルティーボ B': 'アコルーニャ B',
  'エルデンセ R': 'エルダ R',
  'インテル B': 'ロンバルディア B',
  'ミラン R': 'ミラノ R',
  'ユヴェントス W': 'ピエモンテ W',
  'アタランタ B': 'ベルガモ B',
  'ラツィオ S': 'テヴェレ S',
  'フィオレンティーナ V': 'フィレンツェ V',
  'ウディネーゼ K': 'ウディーネ K',
  'サンプドリア B': 'リグーリア B',
  'クレモネーゼ R': 'クレモナ R',
  'サレルニターナ M': 'サレルノ M',
  'レッジャーナ M': 'レッジョ M',
  'ズュートティロール W': 'ボルツァーノ W',
  'ユーヴェスタビア Y': 'スタビア Y',
  'カラレーゼ B': 'カッラーラ B',
  'バイエルン R': 'ミュンヘン R',
  'ウニオン R': 'オストベルリン R',
  'ザンクトパウリ K': 'エルベ K',
  'ハンブルガー B': 'ハンブルク B',
  'シャルケ B': 'ゲルゼン B',
  'ヘルタ B': 'ベルリン B',
  'スタッドランス R': 'シャンパーニュ R',
  'パリFC B': 'セーヌ B',
  'レッドスター G': 'サンドニ G',
  'スポルティング G': 'テージョ G',
  'ベンフィカ R': 'リスボン R',
  'アヤックス W': 'アムステルダム W',
  'フェイエノールト R': 'ロッテルダム R',
  'サンジロワーズ Y': 'ブラバン Y',
  'アンデルレヒト V': 'ブリュッセル V',
  'セルティック G': 'グラスゴー G',
  'レンジャーズ B': 'クライド B',
  'ハーツ M': 'エディンバラ M',
  'ガラタサライ Y': 'ボスポラス Y',
  'フェネルバフチェ Y': 'カドゥキョイ Y',
  'ベシクタシュ K': 'イスタンブール K',
  'バシャクシェヒル O': 'マルマラ O',
  'オリンピアコス R': 'ピレウス R',
  'パナシナイコス G': 'アッティカ G',
  'スパルタプラハ M': 'プラハ M',
  'スラヴィアプラハ R': 'ボヘミア R',
  'ディナモザグレブ B': 'ザグレブ B',
  'シャフタール O': 'ドネツク O',
  'ディナモキーウ W': 'キーウ W',
  'ポリシア G': 'ジトーミル G',
  'パルチザン K': 'サヴァ K',
  'レギアワルシャワ W': 'ワルシャワ W',
  'カラバフ K': 'バクー K'
};

const LEGACY_ID_COMPAT_MAP = {
  eastlondon_h: { name: 'イーストロンドン C', shortName: 'ELC' },
  midlands_w: { name: 'ウルヴァーハンプトン G', shortName: 'WLG' },
  leicester_f: { name: 'レスター B', shortName: 'LCB' },
  southampton_s: { name: 'サウサンプトン R', shortName: 'SHR' }
};

function migrateLegacyClubsData() {
  const defById = new Map();
  const registerDefs = (arr) => {
    if (!Array.isArray(arr)) return;
    arr.forEach(d => {
      if (d && d.id) defById.set(d.id, d);
    });
  };
  if (typeof CLUB_DEFINITIONS !== 'undefined') registerDefs(CLUB_DEFINITIONS);
  if (typeof EUROPEAN_MEGA_CLUBS !== 'undefined') registerDefs(EUROPEAN_MEGA_CLUBS);
  if (typeof CHAMPIONSHIP_CLUBS_DEFINITIONS !== 'undefined') registerDefs(CHAMPIONSHIP_CLUBS_DEFINITIONS);
  if (typeof LEAGUE_ONE_CLUBS_DEFINITIONS !== 'undefined') registerDefs(LEAGUE_ONE_CLUBS_DEFINITIONS);
  if (typeof LEAGUE_TWO_CLUBS_DEFINITIONS !== 'undefined') registerDefs(LEAGUE_TWO_CLUBS_DEFINITIONS);
  if (typeof SPAIN_CLUBS_DEFINITIONS !== 'undefined') registerDefs(SPAIN_CLUBS_DEFINITIONS);
  if (typeof ITALY_CLUBS_DEFINITIONS !== 'undefined') registerDefs(ITALY_CLUBS_DEFINITIONS);
  if (typeof GERMANY_CLUBS_DEFINITIONS !== 'undefined') registerDefs(GERMANY_CLUBS_DEFINITIONS);
  if (typeof FRANCE_CLUBS_DEFINITIONS !== 'undefined') registerDefs(FRANCE_CLUBS_DEFINITIONS);
  if (typeof SPAIN_D2_CLUBS_DEFINITIONS !== 'undefined') registerDefs(SPAIN_D2_CLUBS_DEFINITIONS);
  if (typeof ITALY_D2_CLUBS_DEFINITIONS !== 'undefined') registerDefs(ITALY_D2_CLUBS_DEFINITIONS);
  if (typeof GERMANY_D2_CLUBS_DEFINITIONS !== 'undefined') registerDefs(GERMANY_D2_CLUBS_DEFINITIONS);
  if (typeof FRANCE_D2_CLUBS_DEFINITIONS !== 'undefined') registerDefs(FRANCE_D2_CLUBS_DEFINITIONS);
  if (typeof OTHER_EURO_CLUBS_DEFINITIONS !== 'undefined') registerDefs(OTHER_EURO_CLUBS_DEFINITIONS);

  const normalizeNameStr = (str) => {
    if (!str || typeof str !== 'string') return str;
    if (LEGACY_CLUB_NAME_MIGRATIONS[str]) return LEGACY_CLUB_NAME_MIGRATIONS[str];
    return str.includes('・') ? str.replace(/・/g, ' ') : str;
  };

  const syncClubObj = (club) => {
    if (!club || typeof club !== 'object') return;
    const hasCustomEmblem = Boolean(club.customIdentity || (club.emblem && club.emblem._customized));
    const hasCustomKit = Boolean(
      club.customIdentity ||
      (club.kit && (
        club.kit._customized ||
        (club.kit.home && club.kit.home._customized) ||
        (club.kit.away && club.kit.away._customized) ||
        (club.kit.third && club.kit.third._customized)
      ))
    );
    const def = club.id ? defById.get(club.id) : null;
    const compat = (!def && club.id) ? LEGACY_ID_COMPAT_MAP[club.id] : null;
    if (def) {
      club.name = def.name;
      if (!hasCustomEmblem) {
        const code = (typeof CLUB_SHORT_CODES !== 'undefined' && CLUB_SHORT_CODES[club.id]) || def.shortName;
        if (code) {
          club.shortName = code;
          club.shortCode = code;
        }
      }
    } else if (compat) {
      club.name = compat.name;
      if (!hasCustomEmblem) {
        club.shortName = compat.shortName;
        club.shortCode = compat.shortName;
      }
    } else if (club.name) {
      club.name = normalizeNameStr(club.name);
    }
    if (!hasCustomEmblem && club.id && typeof CLUB_EMBLEM_MAP !== 'undefined' && CLUB_EMBLEM_MAP[club.id]) {
      club.emblem = Object.assign({}, CLUB_EMBLEM_MAP[club.id]);
    } else if (club.emblem) {
      const targetCode = (hasCustomEmblem && club.emblem.code) ? club.emblem.code : (club.shortCode || club.shortName);
      if (targetCode) {
        club.emblem.code = targetCode;
        club.emblem.symbol = targetCode;
        club.shortCode = targetCode;
        club.shortName = targetCode;
      }
    }
    if (!hasCustomKit && club.id && typeof CLUB_KIT_MAP !== 'undefined' && CLUB_KIT_MAP[club.id]) {
      club.kit = CLUB_KIT_MAP[club.id];
    }
    if (Array.isArray(club.players)) {
      club.players.forEach(p => {
        if (p && Array.isArray(p.pastClubs)) {
          p.pastClubs = p.pastClubs.map(normalizeNameStr);
        }
      });
    }
  };

  if (Array.isArray(gameState.clubs)) {
    gameState.clubs.forEach(syncClubObj);
  }
  const marketList = Array.isArray(gameState.transferMarket) ? gameState.transferMarket : (Array.isArray(gameState.freeAgents) ? gameState.freeAgents : []);
  marketList.forEach(p => {
    if (p && Array.isArray(p.pastClubs)) p.pastClubs = p.pastClubs.map(normalizeNameStr);
    if (p && typeof ensurePlayerInjuryProneness === 'function') ensurePlayerInjuryProneness(p);
  });
  if (Array.isArray(gameState.euroTransferList)) {
    gameState.euroTransferList.forEach(p => {
      if (!p) return;
      if (p.clubName) p.clubName = normalizeNameStr(p.clubName);
      if (p.club && typeof p.club === 'object') syncClubObj(p.club);
      if (Array.isArray(p.pastClubs)) p.pastClubs = p.pastClubs.map(normalizeNameStr);
      if (typeof ensurePlayerInjuryProneness === 'function') ensurePlayerInjuryProneness(p);
    });
  }
  if (gameState.competitions && typeof gameState.competitions === 'object') {
    for (const comp of Object.values(gameState.competitions)) {
      if (!comp || typeof comp !== 'object') continue;
      if (Array.isArray(comp.clubs)) comp.clubs.forEach(syncClubObj);
      if (Array.isArray(comp.standings)) {
        comp.standings.forEach(row => {
          if (!row) return;
          if (row.club) syncClubObj(row.club);
          if (row.name) row.name = normalizeNameStr(row.name);
          if (row.clubId && defById.has(row.clubId)) row.name = defById.get(row.clubId).name;
        });
      }
      if (Array.isArray(comp.matches)) {
        comp.matches.forEach(m => {
          if (!m) return;
          if (m.homeName) m.homeName = normalizeNameStr(m.homeName);
          if (m.awayName) m.awayName = normalizeNameStr(m.awayName);
        });
      }
    }
  }
  if (Array.isArray(gameState.matchHistory)) {
    gameState.matchHistory.forEach(m => {
      if (!m) return;
      if (m.homeName) m.homeName = normalizeNameStr(m.homeName);
      if (m.awayName) m.awayName = normalizeNameStr(m.awayName);
      if (m.oppName) m.oppName = normalizeNameStr(m.oppName);
      if (m.oppClub) syncClubObj(m.oppClub);
    });
  }
  if (Array.isArray(gameState.calendar)) {
    gameState.calendar.forEach(d => {
      if (d && d.matchResult) {
        if (d.matchResult.oppClub) syncClubObj(d.matchResult.oppClub);
        if (d.matchResult.homeClub) syncClubObj(d.matchResult.homeClub);
        if (d.matchResult.awayClub) syncClubObj(d.matchResult.awayClub);
      }
    });
  }
  ['incomingOffers', 'outgoingOffers'].forEach(key => {
    if (Array.isArray(gameState[key])) {
      gameState[key].forEach(o => {
        if (!o) return;
        if (o.buyerClubName) o.buyerClubName = normalizeNameStr(o.buyerClubName);
        if (o.sellerClubName) o.sellerClubName = normalizeNameStr(o.sellerClubName);
        if (o.fromClubName) o.fromClubName = normalizeNameStr(o.fromClubName);
        if (o.toClubName) o.toClubName = normalizeNameStr(o.toClubName);
        if (o.clubName) o.clubName = normalizeNameStr(o.clubName);
      });
    }
  });
}

function resetGameStateForLoad() {
  if (typeof gameState !== 'object' || !gameState) return;
  if (gameState.calendarAdvanceTimer) {
    clearInterval(gameState.calendarAdvanceTimer);
    gameState.calendarAdvanceTimer = null;
  }
  for (const key of Object.keys(gameState)) {
    delete gameState[key];
  }
  Object.assign(gameState, {
    gmName: 'L. Vance',
    gmProfile: typeof createDefaultGmProfile === 'function' ? createDefaultGmProfile() : null,
    gmShortTermPledge: null,
    gmCinemaFlags: {},
    selectedClubId: 'manchester_b',
    hasStartedOnce: false,
    season: 1,
    activeCountry: 'ENG',
    playerDivision: 'd1',
    currentWeek: 0,
    totalWeeks: 38,
    isSeasonOver: false,
    isGameOver: false,
    isSimulating: false,
    consecutiveDeficitSeasons: 0,
    paidPayrollWeeks: 0,
    managerDelegationEnabled: true,
    pendingManagerCrisis: false,
    lastSeasonStandingsOrder: null,
    lastSeasonCupWinners: null,
    activeTab: 'office',
    clubs: [],
    europeanMegaClubs: typeof EUROPEAN_MEGA_CLUBS !== 'undefined' ? [...EUROPEAN_MEGA_CLUBS] : [],
    schedule: [],
    calendar: [],
    currentDayIndex: 0,
    isAdvancingCalendar: false,
    calendarAdvanceTimer: null,
    dailyLogs: [],
    clubJournal: [],
    lastWeekResults: [],
    lastMatchTicker: null,
    transferMarket: [],
    euroTransferList: [],
    youthCandidates: [],
    activeYouthScouts: [],
    youthScoutReports: [],
    expiredMarketPool: [],
    youthAwakeningSeason: null,
    facilities: { stadium: 1, training: 1, scouting: 1 },
    facilitiesVersion: 2,
    facilityCondition: { stadium: 100, training: 100, scouting: 100 },
    clubPrestige: { museumLevel: 0, legendStatues: [], satelliteClubs: [] },
    clubPrestigeByClubId: {},
    dynamicRivals: [],
    midSeasonAppointment: null,
    dismissedFromClubs: [],
    agentRelations: {},
    promiseEvalHistory: {},
    gmProposalBonusMatchCount: 0,
    sponsorRerollCountBySlot: {},
    managerRerollCount: 0,
    coachRerollCountByCategory: {},
    bonusYouthScoutSlotsSeason: 0,
    bonusYouthScoutSlotsSeasonNum: 0,
    randomEventState: { seasonCount: 0, lastSeason: 1, cooldowns: {} },
    legendSuccessorsGenerated: {},
    facilityFeedback: '',
    lastSettlement: null,
    lastSeasonSummaryHubCtx: null,
    selectedPlayerId: null,
    selectedSlotIndex: null,
    profileModalPlayerId: null,
    negotiationSession: null,
    pendingMegaOffer: null,
    incomingTransferOffer: null,
    incomingOffers: [],
    outgoingOffers: [],
    offersSubtab: 'incoming',
    targetShortlist: [],
    preContractPlayers: [],
    facilitiesSubtab: 'finance',
    financeSubtab: 'overview',
    teamSubtab: 'standings',
    competitionStats: {},
    statsCompView: 'league',
    statsLeagueDivision: null,
    statsDomesticCup: 'leagueCup',
    statsEuroCup: null,
    scheduleViewMode: 'calendar',
    calendarViewYear: 2026,
    calendarViewMonth: 8,
    matchHistory: [],
    marketSubtab: 'market',
    marketFilter: {
      category: 'ALL',
      clubId: 'ALL',
      position: 'ALL',
      ageRange: 'ALL',
      ageMin: null,
      ageMax: null,
      ovrMin: null,
      ovrMax: null,
      valueMin: null,
      valueMax: null,
      wageMin: null,
      wageMax: null,
      statusFilter: 'ALL',
      sortKey: 'ovr-desc',
      searchQuery: ''
    },
    scoutingIntel: {},
    activeScoutAssignments: [],
    installments: [],
    sellOnRights: [],
    intlBreakState: null,
    calendarVersion: 2,
    nationalTournamentHistory: [],
    pendingBoardCrisis: false,
    pendingBoardCrisisReason: null,
    pendingDeadlineOffer: false,
    lastDeadlineDayIndex: null,
    deadlineDayState: null,
    _secAlertsShown: {},
    _identityInboxSentSeason: null,
    _plannedCupSlots: null,
    leagueTitleClinchedSeason: null,
    hasPreContractDepartureThisSeason: false,
    windowTransferRecap: { signings: [], departures: [] },
    secretaryId: 'sec_claire',
    secretaryContractSeason: 1,
    inboxMessages: [],
    newsFeed: [],
    snsFeed: [],
    snsRecentSignatures: [],
    snsRecentPartKeys: [],
    lastAmbientSnsDayIndex: null,
    snsUnreadCount: 0,
    managerWishes: null,
    officeCommTab: 'messages',
    inboxCategoryFilter: 'ALL',
    newsCategoryFilter: 'ALL',
    snsCategoryFilter: 'ALL',
    _notifiedSpecialMatchKey: null,
    expandedMessageId: null,
    expandedNewsId: null,
    monthlyLedger: null,
    monthlyReports: [],
    monthlyGrowthLog: [],
    pendingLineupConsultation: null,
    gmLineupProposalMatchCount: 0,
    trackedLineupProposals: [],
    totalPlayerMatchesPlayed: 0,
    totalPlayerWins: 0,
    lastConsultationMatchCount: 0,
    consultationSeq: 0,
    lastExitRequestDayIndex: null,
    recentConsultedPlayerIds: [],
    lastConflictCoachCategory: null,
    pendingRetirementConsultations: [],
    pendingSponsorSlots: [],
    sponsorDeadlineDayIndex: null,
    sponsorWindowClosed: false,
    pendingInitialStaffSetup: false,
    pendingManagerRenewalDecision: false,
    pendingCoachRenewalDecision: false,
    pendingCommercialSetup: false,
    lastIdentityCustomizedSeason: null,
    commercialSubtab: 'stadium',
    selectedStadiumPreviewId: null,
    activeTicketSeatZone: null,
    rosterSubtab: 'board',
    selectedCompView: 'league',
    selectedLeagueDivision: null,
    selectedDomesticCup: 'leagueCup',
    selectedEuroCup: 'championsCup',
    selectedEuroSubtab: 'standings',
    selectedCupRounds: {},
    selectedEuroScheduleRound: {},
    competitions: null,
    d1BackgroundSchedule: null,
    lastPromotionRelegation: null,
    freeManagers: [],
    freeCoaches: null,
    d2PowerCalibratedV1: true,
    euroPowerCalibratedV1: true,
    seasonAwardsHistory: [],
    monthlyAwardsHistory: [],
    monthlyPlayerBaseline: {},
    clubHallOfFame: { players: {}, singleSeasonRecords: {}, milestonesIssued: {}, titleRaceNewsSeason: null, seasonTimeline: [], seasonTopTransfer: null },
    clubHallOfFameByClubId: {},
    gmCareer: null,
    worldWinnersHistory: [],
    seasonChronicleSummary: [],
    pendingJobApplications: [],
    pendingGmJobOffers: [],
    seasonEndPressDoneSeason: null,
    pressConferenceState: { lastDayIdx: -99, triggeredKeys: {}, streakWin: 0, streakLoss: 0 },
    rivalryRecord: {},
    recordsSubtab: 'hall',
    hallOfFameSortKey: 'goals',
    selectedAwardSeason: null,
    divisionMatchdayOffsets: null,
    _divisionMatchdayOffsetsMeta: null,
    foreignLeagues: null,
    selectedForeignCountry: null,
    selectedForeignDivision: 'd1'
  });
}

function loadGameFromStorage(targetSlot = null) {
  const slotId = normalizeSaveSlotId(targetSlot || getActiveSaveSlot());
  const info = getSavedGameSummary(slotId);
  if (!info || !info.parsed) return false;
  setActiveSaveSlot(slotId);
  __idbCachedSave = info.parsed;
  try {
    const { state, playerIdCounter: savedCounter } = info.parsed;
    if (typeof savedCounter === 'number') {
      playerIdCounter = savedCounter;
    }
    const clonedState = typeof structuredClone === 'function'
      ? structuredClone(state)
      : JSON.parse(JSON.stringify(state));
    cleanupActiveUiResourcesForSlotChange();
    resetGameStateForLoad();
    Object.assign(gameState, clonedState);
    hydrateCompactedPlayersInState(gameState);
    if (!gameState.activeTab) gameState.activeTab = 'office';
    if (!gameState.teamSubtab) gameState.teamSubtab = 'standings';
    if (!gameState.rosterSubtab) gameState.rosterSubtab = 'board';
    if (!gameState.marketSubtab) gameState.marketSubtab = 'market';
    if (!gameState.facilities || typeof gameState.facilities !== 'object') {
      gameState.facilities = { stadium: 1, training: 1, scouting: 1 };
    }
    if ((state.facilitiesVersion || 1) < 2) {
      const migrateOldFacilityLv = (raw) => {
        const n = Math.max(1, Math.min(5, Math.round(Number(raw) || 1)));
        const map = { 1: 1, 2: 3, 3: 5, 4: 7, 5: 10 };
        return map[n] || 1;
      };
      gameState.facilities = {
        stadium: migrateOldFacilityLv(gameState.facilities.stadium),
        training: migrateOldFacilityLv(gameState.facilities.training),
        scouting: migrateOldFacilityLv(gameState.facilities.scouting)
      };
    } else {
      gameState.facilities = {
        stadium: Math.max(1, Math.min(10, Math.round(Number(gameState.facilities.stadium) || 1))),
        training: Math.max(1, Math.min(10, Math.round(Number(gameState.facilities.training) || 1))),
        scouting: Math.max(1, Math.min(10, Math.round(Number(gameState.facilities.scouting) || 1)))
      };
    }
    gameState.facilitiesVersion = 2;
    if (!gameState.facilitiesSubtab) {
      gameState.facilitiesSubtab = 'finance';
    } else if (gameState.facilitiesSubtab === 'investment') {
      gameState.facilitiesSubtab = 'commercial';
      gameState.commercialSubtab = 'facilities';
    }
    if (!gameState.financeSubtab) gameState.financeSubtab = 'overview';
    if (!Array.isArray(gameState.incomingOffers)) gameState.incomingOffers = [];
    if (!Array.isArray(gameState.outgoingOffers)) gameState.outgoingOffers = [];
    if (!gameState.offersSubtab) gameState.offersSubtab = 'incoming';
    if (!gameState.selectedEuroCup && state.selectedEuropeanCup) gameState.selectedEuroCup = state.selectedEuropeanCup;
    if (!gameState.selectedEuroSubtab && state.euroViewMode) gameState.selectedEuroSubtab = state.euroViewMode;
    if (!Array.isArray(gameState.targetShortlist)) gameState.targetShortlist = [];
    if (!Array.isArray(gameState.preContractPlayers)) gameState.preContractPlayers = [];
    if (!Array.isArray(gameState.matchHistory)) gameState.matchHistory = [];
    if (!gameState.competitionStats || typeof gameState.competitionStats !== 'object') gameState.competitionStats = {};
    hydrateCompetitionStatsInState(gameState);
    // 既存セーブ救済: 非フリー所属選手の契約残り0年（欧州クラブ選手の未更新等）と、非最終日の pendingDeadlineOffer 固着を自動修復
    if (Array.isArray(gameState.euroTransferList)) {
      gameState.euroTransferList.forEach((ep, idx) => {
        if (ep && !ep.isFreeAgent && !ep.isRetired && !ep.preContract && (typeof ep.contractYears !== 'number' || ep.contractYears <= 0)) {
          ep.contractYears = 1 + (idx % 3);
        }
      });
    }
    if (!gameState.isSeasonOver && typeof getAllManagedLeagueClubs === 'function') {
      getAllManagedLeagueClubs().forEach(c => {
        if (!c || c.isPlayer || !Array.isArray(c.players)) return;
        c.players.forEach((pl, idx) => {
          if (pl && !pl.isFreeAgent && !pl.isRetired && !pl.preContract && (typeof pl.contractYears !== 'number' || pl.contractYears <= 0)) {
            pl.contractYears = 1 + (idx % 3);
          }
        });
      });
    }
    const loadedCurDay = (Array.isArray(gameState.calendar) && gameState.calendar[gameState.currentDayIndex || 0])
      ? gameState.calendar[gameState.currentDayIndex || 0]
      : null;
    if (loadedCurDay && !loadedCurDay.isTransferDeadline && gameState.pendingDeadlineOffer) {
      gameState.pendingDeadlineOffer = false;
      gameState.deadlineDayState = null;
    }
    if (!gameState.statsCompView) gameState.statsCompView = 'league';
    if (!gameState.activeCountry || (typeof COUNTRY_LEAGUE_CONFIGS !== 'undefined' && !COUNTRY_LEAGUE_CONFIGS[gameState.activeCountry])) {
      gameState.activeCountry = 'ENG';
    }
    if (!Array.isArray(gameState.freeManagers)) gameState.freeManagers = [];
    if (!gameState.marketFilter) {
      gameState.marketFilter = { category: 'ALL', clubId: 'ALL', position: 'ALL', sortKey: 'ovr-desc', searchQuery: '' };
    } else if (!gameState.marketFilter.category) {
      gameState.marketFilter.category = 'ALL';
    }
    if (typeof state.paidPayrollWeeks !== 'number') {
      if (gameState.isSeasonOver) {
        gameState.paidPayrollWeeks = 52;
      } else if (Array.isArray(gameState.calendar)) {
        const elapsedSundays = gameState.calendar
          .slice(0, Math.max(0, (gameState.currentDayIndex || 0) + 1))
          .filter(d => d && d.dayOfWeek === 0).length;
        gameState.paidPayrollWeeks = clamp(elapsedSundays, 0, 52);
      } else {
        gameState.paidPayrollWeeks = 0;
      }
    }
    gameState.managerDelegationEnabled = true;
    gameState.pendingManagerCrisis = false;
    gameState.isSimulating = false;
    gameState.isAdvancingCalendar = false;
    gameState.hasStartedOnce = true;
    markAllViewsDirty();
    syncManagerDelegationButtonUI();

    // カップ戦のラウンドラベルおよび旧イングランド国内杯表記（N-CUP → E-CUP）の正規化
    const loadedActiveCC = (gameState.activeCountry || 'ENG').toUpperCase();
    if (Array.isArray(gameState.calendar)) {
      gameState.calendar.forEach(d => {
        if (loadedActiveCC === 'ENG' && d.isCupMatchDay && d.cupRoundKey === 'R32' && (d.cupCompType === 'leagueCup' || d.cupCompType === 'nationalCup')) {
          if (d.cupLabel && d.cupLabel.includes('2回戦')) {
            d.cupLabel = d.cupLabel.replace('2回戦', '1回戦');
          }
        } else if (loadedActiveCC === 'ENG' && d.isCupMatchDay && d.cupRoundKey === 'R16' && (d.cupCompType === 'leagueCup' || d.cupCompType === 'nationalCup')) {
          if (d.cupLabel && d.cupLabel.includes('3回戦')) {
            d.cupLabel = d.cupLabel.replace('3回戦', '2回戦');
          }
        }
        if (loadedActiveCC === 'ENG' && d.isCupMatchDay && d.cupCompType === 'nationalCup') {
          if (d.cupCode === 'N-CUP') d.cupCode = 'E-CUP';
          if (typeof d.cupLabel === 'string') {
            d.cupLabel = d.cupLabel.replace(/\bN-CUP\b/g, 'E-CUP').replace(/ナショナル・カップ|ナショナルカップ/g, 'イングランド・カップ');
          }
        }
      });
    }
    if (loadedActiveCC === 'ENG' && gameState.competitions && gameState.competitions.nationalCup) {
      const nc = gameState.competitions.nationalCup;
      if (nc.shortCode === 'N-CUP' || nc.name === 'ナショナル・カップ' || nc.name === 'ナショナルカップ' || nc.enName === 'NATIONAL CUP') {
        nc.name = 'イングランド・カップ';
        nc.enName = 'ENGLAND CUP';
        nc.shortCode = 'E-CUP';
      }
    }
    if (gameState.competitions && gameState.competitions.leagueCup) {
      const lc = gameState.competitions.leagueCup;
      if (lc.name === 'リーグ・トロフィー' || lc.name === 'リーグトロフィー' || lc.enName === 'LEAGUE TROPHY') {
        lc.name = 'リーグ・カップ';
        lc.enName = 'LEAGUE CUP';
      }
    }

    // 大会データの整合性チェック＆クラブ参照の再水和（JSON.parse後のクローン分離を解消）
    if (!gameState.competitions || !gameState.competitions.championsCup) {
      if (typeof initSeasonCompetitions === 'function') {
        initSeasonCompetitions();
      }
    } else {
      // 旧セーブ互換：3部・4部が存在しない場合は軽量ディビジョンとして初期補完
      if (!gameState.competitions.leagueOne && typeof initLeagueOne === 'function') {
        initLeagueOne(false);
      }
      if (!gameState.competitions.leagueTwo && typeof initLeagueTwo === 'function') {
        initLeagueTwo(false);
      }
      if (!gameState.competitions.leagueTrophy && typeof initLeagueTrophyCup === 'function') {
        initLeagueTrophyCup();
      }
      if (typeof rehydrateCompetitionsClubRefs === 'function') {
        rehydrateCompetitionsClubRefs();
      }
      if (typeof repairPreseasonCupInvalidMatches === 'function') {
        repairPreseasonCupInvalidMatches();
      }
      // 旧セーブデータの atk/def/sta フィールドを6能力（attributes）へ自動移行し旧フィールドを削除
      if (typeof getPlayerFiveAttributes === 'function') {
        const migratePlayerObj = (p) => {
          if (!p || typeof p !== 'object') return;
          getPlayerFiveAttributes(p);
          delete p.atk;
          delete p.def;
          delete p.sta;
        };
        const allClubsToMigrate = [
          ...(Array.isArray(gameState.clubs) ? gameState.clubs : []),
          ...((gameState.competitions && gameState.competitions.championship && Array.isArray(gameState.competitions.championship.clubs)) ? gameState.competitions.championship.clubs : []),
          ...((gameState.competitions && gameState.competitions.leagueOne && Array.isArray(gameState.competitions.leagueOne.clubs)) ? gameState.competitions.leagueOne.clubs : []),
          ...((gameState.competitions && gameState.competitions.leagueTwo && Array.isArray(gameState.competitions.leagueTwo.clubs)) ? gameState.competitions.leagueTwo.clubs : [])
        ];
        allClubsToMigrate.forEach(c => {
          if (!c) return;
          (c.players || []).forEach(migratePlayerObj);
          (c.youthSquad || []).forEach(migratePlayerObj);
        });
        (gameState.transferMarket || []).forEach(migratePlayerObj);
        (gameState.euroTransferList || []).forEach(migratePlayerObj);
        (gameState.preContractPlayers || []).forEach(migratePlayerObj);
        (gameState.youthCandidates || []).forEach(migratePlayerObj);
        if (typeof getEuropeanCompetitionClubsWithPlayers === 'function') {
          getEuropeanCompetitionClubsWithPlayers().forEach(ec => {
            (ec && ec.players || []).forEach(migratePlayerObj);
          });
        }
      }
      const hasAnyCupDay = Array.isArray(gameState.calendar) && gameState.calendar.some(d => d.isCupMatchDay);
      if (!hasAnyCupDay && typeof injectCupMatchesIntoCalendar === 'function') {
        injectCupMatchesIntoCalendar();
      }
      // プレイヤー所属ディビジョン（およびD1/D2スタート時の2部クラブ）に選手配列が未生成の旧セーブ互換補完
      const activeDiv = (typeof getPlayerDivision === 'function') ? getPlayerDivision() : (gameState.playerDivision || 'd1');
      if (activeDiv === 'd1' || activeDiv === 'd2') {
        const d2Clubs = gameState.competitions && gameState.competitions.championship && gameState.competitions.championship.clubs;
        if (Array.isArray(d2Clubs) && typeof ensurePlayableClubStructure === 'function') {
          d2Clubs.forEach(c => ensurePlayableClubStructure(c, 'd2'));
        }
      } else {
        const compKey = activeDiv === 'd4' ? 'leagueTwo' : 'leagueOne';
        const divClubs = gameState.competitions && gameState.competitions[compKey] && gameState.competitions[compKey].clubs;
        if (Array.isArray(divClubs) && typeof ensurePlayableClubStructure === 'function') {
          divClubs.forEach(c => ensurePlayableClubStructure(c, activeDiv));
        }
      }
    }
    // セーブ時に省略した calendar[].matchFixture を schedule から再結合
    if (Array.isArray(gameState.calendar) && Array.isArray(gameState.schedule)) {
      gameState.calendar.forEach(d => {
        if (d && d.isMatchDay && d.matchWeek && !d.matchFixture) {
          d.matchFixture = gameState.schedule[d.matchWeek - 1] || null;
        }
      });
    }
    if (!Array.isArray(gameState.euroTransferList) || gameState.euroTransferList.length === 0) {
      const sLv = (gameState.facilities && gameState.facilities.scouting) ? gameState.facilities.scouting : 1;
      generateEuropeanTransferList(null, sLv);
    }

    migrateLegacyClubsData();

    // 既存セーブ救済：過去バージョンでソフト上限を超えて肥大化したCPUクラブ（例：50名登録）を安全に適正人数へ整理
    if (typeof trimCpuClubExcessPlayers === 'function' && typeof getAllManagedLeagueClubs === 'function') {
      const managedClubs = getAllManagedLeagueClubs();
      for (const c of managedClubs) {
        if (!c || c.isPlayer || !Array.isArray(c.players)) continue;
        const softCap = typeof getCpuSquadSoftCap === 'function' ? getCpuSquadSoftCap(c) : 27;
        const activeLen = typeof getClubActiveSquadPlayers === 'function'
          ? getClubActiveSquadPlayers(c).length
          : c.players.filter(p => p && !p.isRetired && !(p.loanStatus && p.loanStatus.isLoanOut)).length;
        if (activeLen > softCap + 3) {
          trimCpuClubExcessPlayers(c, softCap, { allowRecent: true, silent: true });
        }
      }
    }

    // 既存セーブデータの大会別スタッツ・消化済み試合記録に残存する旧カタカナ仮想選手名をアルファベット名へ自動変換
    if (gameState.competitionStats && typeof gameState.competitionStats === 'object') {
      for (const bucket of Object.values(gameState.competitionStats)) {
        if (!bucket || typeof bucket !== 'object') continue;
        for (const [pid, entry] of Object.entries(bucket)) {
          if (entry && /[\u30A0-\u30FF]/.test(entry.name || '')) {
            const cId = entry.clubId || String(pid).replace(/_p\d+$/, '');
            const slotMatch = String(pid).match(/_p(\d+)$/);
            const slotIdx = slotMatch ? Math.max(0, parseInt(slotMatch[1], 10) - 1) : 0;
            const seedBase = String(cId || 'club').split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 17, 7);
            const homeNat = resolveClubCountryToNationality('', cId);
            const ident = generateDeterministicAlphabetPlayerIdentity(seedBase, slotIdx, homeNat, null);
            entry.name = ident.displayName;
            entry.fullName = ident.fullName;
            entry.nationality = entry.nationality || ident.nationality;
          }
        }
      }
    }
    if (Array.isArray(gameState.calendar)) {
      gameState.calendar.forEach(d => {
        if (d && d.matchResult && Array.isArray(d.matchResult.scorers)) {
          d.matchResult.scorers.forEach((sc, idx) => {
            ['scorer', 'assister'].forEach(roleKey => {
              const pObj = sc && sc[roleKey];
              if (pObj && /[\u30A0-\u30FF]/.test(pObj.name || '')) {
                const cId = String(pObj.id || '').replace(/_p\d+$/, '') || (d.matchResult.oppClub && d.matchResult.oppClub.id) || 'club';
                const slotMatch = String(pObj.id || '').match(/_p(\d+)$/);
                const slotIdx = slotMatch ? Math.max(0, parseInt(slotMatch[1], 10) - 1) : idx;
                const seedBase = String(cId).split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 17, 7);
                const homeNat = resolveClubCountryToNationality(d.matchResult.oppClub && d.matchResult.oppClub.country, cId);
                const ident = generateDeterministicAlphabetPlayerIdentity(seedBase, slotIdx, homeNat, null);
                pObj.name = ident.displayName;
                pObj.fullName = ident.fullName;
                pObj.nationality = pObj.nationality || ident.nationality;
              }
            });
          });
        }
      });
    }

    // 旧スケール（basePower未変換）で生成された既存セーブデータの2部CPU選手・市場選手のOVR適正化マイグレーション
    if (!state.d2PowerCalibratedV1) {
      const d2ClubsForCal = gameState.competitions && gameState.competitions.championship && gameState.competitions.championship.clubs;
      if (Array.isArray(d2ClubsForCal)) {
        d2ClubsForCal.forEach(c => {
          if (!c || c.isPlayer || c.tier === 'RELEGATED' || !Array.isArray(c.players)) return;
          const rawTeamOvr = typeof c.basePower === 'number' ? c.basePower : 68;
          const maxCap = rawTeamOvr >= 72 ? 76 : (rawTeamOvr >= 69 ? 74 : 72);
          c.players.forEach(p => {
            if (!p || p.isRetired) return;
            const a = typeof getPlayerFiveAttributes === 'function' ? getPlayerFiveAttributes(p) : p.attributes;
            if (a && typeof a === 'object') {
              for (const k of ['finishing', 'dribbling', 'passing', 'pace', 'defending', 'stamina']) {
                a[k] = clamp((a[k] || 50) - (k === 'stamina' ? 12 : 14), k === 'stamina' ? 25 : 12, 99);
              }
            }
            capGeneratedPlayerOvr(p, maxCap);
          });
          if (typeof autoSelectStarters === 'function') {
            autoSelectStarters(c);
          }
        });
      }
      const sLv = (gameState.facilities && gameState.facilities.scouting) ? gameState.facilities.scouting : 1;
      if (Array.isArray(gameState.transferMarket)) {
        const fCap = 73 + Math.min(3, Math.floor((sLv - 1) / 3));
        gameState.transferMarket.forEach(fp => {
          if (fp) capGeneratedPlayerOvr(fp, fCap);
        });
      }
      if (Array.isArray(gameState.euroTransferList)) {
        const maxEuroCap = Math.min(88, 83 + (sLv - 1) * 2);
        gameState.euroTransferList.forEach(ep => {
          if (!ep) return;
          const eDef = (typeof findEuropeanClubDefinitionById === 'function') ? findEuropeanClubDefinitionById(ep.euroClubId || ep.clubId) : null;
          const cOvr = eDef && eDef.basePower ? eDef.basePower : 66;
          const eCap = Math.min(maxEuroCap, cOvr >= 77 ? 91 : (cOvr >= 74 ? 88 : (cOvr >= 70 ? 84 : (cOvr >= 65 ? 79 : 75))));
          capGeneratedPlayerOvr(ep, eCap);
        });
      }
      gameState.d2PowerCalibratedV1 = true;
    }

    // 旧スケール（basePower 70〜86帯）で生成された欧州クラブ・euroTransferList選手のOVRを世界共通スケール（57〜78帯）へワンタイム再キャリブレーション
    if (!state.euroPowerCalibratedV1) {
      const scaleDownEuroPlayer = (ep, clubDef) => {
        if (!ep || ep.isRetired) return;
        const cid = String((clubDef && clubDef.id) || ep.euroClubId || ep.clubId || '');
        const isBoss = cid === 'es01' || cid === 'es02' || cid === 'de01' || cid === 'fr01';
        const isBig5 = /^(es|it|de|fr)\d/.test(cid);
        const delta = isBoss ? 4 : (isBig5 ? 6 : 7);
        const a = typeof getPlayerFiveAttributes === 'function' ? getPlayerFiveAttributes(ep) : ep.attributes;
        if (a && typeof a === 'object') {
          for (const k of ['finishing', 'dribbling', 'passing', 'pace', 'defending', 'stamina']) {
            const d = k === 'stamina' ? Math.max(2, delta - 2) : delta;
            a[k] = clamp(Math.round((a[k] || 65) - d), k === 'stamina' ? 25 : 12, 99);
          }
        }
        const bp = clubDef && typeof clubDef.basePower === 'number' ? clubDef.basePower : 66;
        const eCap = bp >= 77 ? 91 : (bp >= 74 ? 88 : (bp >= 70 ? 84 : (bp >= 65 ? 79 : 75)));
        if (typeof capGeneratedPlayerOvr === 'function') capGeneratedPlayerOvr(ep, eCap);
      };
      const calibratedEuroIds = new Set();
      if (Array.isArray(gameState.euroTransferList)) {
        gameState.euroTransferList.forEach(ep => {
          if (!ep || calibratedEuroIds.has(ep.id)) return;
          const eDef = typeof findEuropeanClubDefinitionById === 'function' ? findEuropeanClubDefinitionById(ep.euroClubId || ep.clubId) : null;
          scaleDownEuroPlayer(ep, eDef);
          calibratedEuroIds.add(ep.id);
        });
      }
      ['championsCup', 'europaCup', 'conferenceCup', 'preseasonCup'].forEach(ck => {
        const comp = gameState.competitions && gameState.competitions[ck];
        if (!comp || !Array.isArray(comp.participants)) return;
        comp.participants.forEach(c => {
          if (!c || (typeof isForeignEuroClub === 'function' && !isForeignEuroClub(c))) return;
          const eDef = typeof findEuropeanClubDefinitionById === 'function' ? findEuropeanClubDefinitionById(c.id) : null;
          if (eDef && typeof eDef.basePower === 'number') c.basePower = eDef.basePower;
          if (Array.isArray(c.players)) {
            c.players.forEach(ep => {
              if (!ep || calibratedEuroIds.has(ep.id)) return;
              scaleDownEuroPlayer(ep, eDef || c);
              calibratedEuroIds.add(ep.id);
            });
          }
        });
      });
      gameState.euroPowerCalibratedV1 = true;
    }

    // 過去のシーズン跨ぎで欧州選手（euroTransferList 等）の今季出場数が累積した異常値を現在週ベースへ補正
    const curLoadWeek = Math.max(0, gameState.currentWeek || 0);
    const maxAllowedEuroApps = curLoadWeek === 0 ? 0 : Math.min(44, Math.min(38, curLoadWeek) + 4);
    const clampEuroPlayerSeasonApps = (ep) => {
      if (!ep || typeof ep.appearances !== 'number' || ep.appearances <= maxAllowedEuroApps) return;
      const oldApps = ep.appearances;
      const ratio = maxAllowedEuroApps > 0 ? (maxAllowedEuroApps / oldApps) : 0;
      ep.appearances = maxAllowedEuroApps;
      if (typeof ep.ratedAppearances === 'number') ep.ratedAppearances = Math.min(maxAllowedEuroApps, Math.round(ep.ratedAppearances * ratio));
      if (typeof ep.goals === 'number') ep.goals = Math.round(ep.goals * ratio);
      if (typeof ep.assists === 'number') ep.assists = Math.round(ep.assists * ratio);
      if (typeof ep.cleanSheets === 'number') ep.cleanSheets = Math.min(maxAllowedEuroApps, Math.round(ep.cleanSheets * ratio));
      if (typeof ep.totalRating === 'number') ep.totalRating = Number((ep.totalRating * ratio).toFixed(2));
    };
    if (Array.isArray(gameState.euroTransferList)) {
      gameState.euroTransferList.forEach(clampEuroPlayerSeasonApps);
    }
    if (typeof getEuropeanCompetitionClubsWithPlayers === 'function') {
      getEuropeanCompetitionClubsWithPlayers().forEach(ec => {
        (ec.players || []).forEach(clampEuroPlayerSeasonApps);
      });
    }

    // 全所属選手およびユースの疲労度・評価点・リアリティ・分割予算データ互換性補完（1部・2部両方）
    getAllManagedLeagueClubs().forEach(c => {
      if (typeof ensureClubRealismFields === 'function') {
        ensureClubRealismFields(c);
      }
      if (typeof ensureClubBudgetFields === 'function') {
        ensureClubBudgetFields(c);
      }
      if (c.manager && typeof ensureManagerRankAndStats === 'function') {
        ensureManagerRankAndStats(c.manager);
      }
      if (c.coaches && typeof ensureCoachStats === 'function') {
        (c.coaches.attacking || []).forEach(co => ensureCoachStats(co));
        (c.coaches.defending || []).forEach(co => ensureCoachStats(co));
        if (c.coaches.goalkeeping) ensureCoachStats(c.coaches.goalkeeping);
        if (c.coaches.fitness) ensureCoachStats(c.coaches.fitness);
      }
      if (Array.isArray(c.players)) {
        c.players.forEach(p => {
          if (typeof p.fatigue !== 'number') p.fatigue = 0;
          if (p.lastMatchRating == null) p.lastMatchRating = 6.7;
          if (typeof normalizePlayerRatedAppearances === 'function') normalizePlayerRatedAppearances(p, false);
          if (p._hofSynced && typeof p._hofSynced === 'object' && typeof p._hofSynced.ratedApps !== 'number') {
            p._hofSynced.ratedApps = typeof getPlayerRatedAppearances === 'function' ? getPlayerRatedAppearances(p) : (p._hofSynced.apps || 0);
          }
          if (p._clubSeasonStats && typeof p._clubSeasonStats === 'object' && typeof p._clubSeasonStats.ratedApps !== 'number') {
            if (typeof normalizePlayerRatedAppearances === 'function') normalizePlayerRatedAppearances(p._clubSeasonStats, true);
          }
          if (typeof ensurePlayerInjuryProneness === 'function') ensurePlayerInjuryProneness(p);
          if (typeof ensurePlayerTraitsExpanded === 'function') ensurePlayerTraitsExpanded(p, { isYouth: false });
        });
      }
      if (Array.isArray(c.youthSquad)) {
        c.youthSquad.forEach(yp => {
          if (typeof yp.fatigue !== 'number') yp.fatigue = 0;
          if (typeof normalizePlayerRatedAppearances === 'function') normalizePlayerRatedAppearances(yp, false);
          if (typeof ensurePlayerInjuryProneness === 'function') ensurePlayerInjuryProneness(yp);
          if (typeof ensurePlayerTraitsExpanded === 'function') ensurePlayerTraitsExpanded(yp, { isYouth: true });
        });
      }
      if (!Array.isArray(c.retiredNumbers)) c.retiredNumbers = [];
      if (!Array.isArray(c.activeDramaPromises)) c.activeDramaPromises = [];
    });
    if (typeof expandAllGameStatePlayerTraits === 'function') {
      expandAllGameStatePlayerTraits(gameState);
    }
    if (typeof normalizePlayerRatedAppearances === 'function') {
      (gameState.transferMarket || []).forEach(p => normalizePlayerRatedAppearances(p, false));
      (gameState.euroTransferList || []).forEach(p => normalizePlayerRatedAppearances(p, false));
      if (gameState.competitionStats && typeof gameState.competitionStats === 'object') {
        Object.values(gameState.competitionStats).forEach(bucket => {
          if (bucket && typeof bucket === 'object') {
            Object.values(bucket).forEach(entry => normalizePlayerRatedAppearances(entry, true));
          }
        });
      }
    }
    // 既存セーブ救済：compressHistで消失していた他チーム選手のseasonExtStatsをcompetitionStatsの公式戦合算から自動復元
    if (gameState.competitionStats && typeof gameState.competitionStats === 'object') {
      const extSumKeys = [
        'starts', 'subApps', 'minutes', 'shots', 'shotsOnTarget', 'xg',
        'matchWinningGoals', 'pkGoals', 'dribbles', 'keyPasses', 'xa',
        'passesAttempted', 'passesCompleted', 'crosses', 'longBallsCompleted',
        'tackles', 'interceptions', 'clearances', 'blocks', 'aerialsWon',
        'fouls', 'saves', 'goalsConceded', 'psxgFaced', 'pkSaves'
      ];
      const extByPid = new Map();
      for (const [ck, bucket] of Object.entries(gameState.competitionStats)) {
        if (!ck || ck === 'preseasonCup' || !bucket || typeof bucket !== 'object') continue;
        for (const [pid, rec] of Object.entries(bucket)) {
          if (!pid || !rec || typeof rec !== 'object') continue;
          let acc = extByPid.get(pid);
          if (!acc) {
            acc = {};
            for (const k of extSumKeys) acc[k] = 0;
            extByPid.set(pid, acc);
          }
          for (const k of extSumKeys) {
            const v = Number(rec[k] || 0);
            if (v > 0) acc[k] += v;
          }
        }
      }
      const restoreExtIfMissing = (p) => {
        if (!p || !p.id) return;
        const cur = p.seasonExtStats;
        const hasData = cur && typeof cur === 'object' && ((cur.minutes || 0) > 0 || (cur.starts || 0) > 0 || (cur.subApps || 0) > 0);
        if (hasData) return;
        const agg = extByPid.get(p.id);
        if (!agg) return;
        if ((agg.minutes || 0) <= 0 && (agg.starts || 0) <= 0 && (agg.subApps || 0) <= 0 && (agg.shots || 0) <= 0 && (agg.saves || 0) <= 0) return;
        agg.xg = Number((agg.xg || 0).toFixed(2));
        agg.xa = Number((agg.xa || 0).toFixed(2));
        agg.psxgFaced = Number((agg.psxgFaced || 0).toFixed(2));
        p.seasonExtStats = { ...agg };
      };
      (gameState.clubs || []).forEach(c => {
        if (!c || c.isPlayer || !Array.isArray(c.players)) return;
        c.players.forEach(restoreExtIfMissing);
      });
      if (gameState.competitions) {
        ['championship', 'leagueOne', 'leagueTwo'].forEach(dk => {
          const clubs = gameState.competitions[dk] && gameState.competitions[dk].clubs;
          if (!Array.isArray(clubs)) return;
          clubs.forEach(c => {
            if (!c || c.isPlayer || !Array.isArray(c.players)) return;
            c.players.forEach(restoreExtIfMissing);
          });
        });
      }
      (gameState.euroTransferList || []).forEach(restoreExtIfMissing);
    }
    // 既存セーブ救済：自国下部リーグ（D2〜D4）に選手未生成クラブが残っていればフルスカッドを補完
    if (gameState.competitions && typeof ensurePlayableClubStructure === 'function') {
      [
        { key: 'championship', div: 'd2' },
        { key: 'leagueOne', div: 'd3' },
        { key: 'leagueTwo', div: 'd4' }
      ].forEach(({ key, div }) => {
        const clubs = gameState.competitions[key] && gameState.competitions[key].clubs;
        if (!Array.isArray(clubs)) return;
        clubs.forEach(c => {
          if (c && (!Array.isArray(c.players) || c.players.length < 11)) {
            ensurePlayableClubStructure(c, div);
          }
        });
      });
    }
    // 既存セーブ救済：海外全ディビジョン（他国1〜4部・その他欧州）で選手未生成のクラブを自動補完
    if (typeof generateEuropeanTransferList === 'function' && Array.isArray(gameState.euroTransferList) && gameState.euroTransferList.length > 0) {
      generateEuropeanTransferList(null, 1, { onlyMissingClubs: true });
    }
    if (typeof syncAllEuropeanCompetitionClubPlayers === 'function') {
      syncAllEuropeanCompetitionClubPlayers();
    }
    if (!gameState.scoutingIntel || typeof gameState.scoutingIntel !== 'object') gameState.scoutingIntel = {};
    if (!Array.isArray(gameState.activeScoutAssignments)) gameState.activeScoutAssignments = [];
    if (!Array.isArray(gameState.installments)) gameState.installments = [];
    if (!Array.isArray(gameState.sellOnRights)) gameState.sellOnRights = [];
    if (!Array.isArray(gameState.activeYouthScouts)) gameState.activeYouthScouts = [];
    if (!Array.isArray(gameState.youthScoutReports)) gameState.youthScoutReports = [];
    if (!Array.isArray(gameState.expiredMarketPool)) gameState.expiredMarketPool = [];
    if (typeof gameState.youthAwakeningSeason !== 'number') gameState.youthAwakeningSeason = null;
    (gameState.freeManagers || []).forEach(m => { if (typeof ensureManagerRankAndStats === 'function') ensureManagerRankAndStats(m); });
    if (gameState.intlBreakState === undefined) gameState.intlBreakState = null;
    if (typeof gameState.calendarVersion !== 'number') {
      // 旧セーブデータは途中再生成せず、次年度切替から新規則（v2）を適用する
      gameState.calendarVersion = 1;
    }
    if (!Array.isArray(gameState.nationalTournamentHistory)) {
      gameState.nationalTournamentHistory = [];
    }
    gameState.pendingBoardCrisis = Boolean(gameState.pendingBoardCrisis);
    if (gameState.pendingBoardCrisisReason === undefined) gameState.pendingBoardCrisisReason = null;
    gameState.pendingDeadlineOffer = Boolean(gameState.pendingDeadlineOffer);
    if (gameState.deadlineDayState === undefined) gameState.deadlineDayState = null;
    if (!gameState.windowTransferRecap || typeof gameState.windowTransferRecap !== 'object') {
      gameState.windowTransferRecap = { signings: [], departures: [] };
    } else {
      if (!Array.isArray(gameState.windowTransferRecap.signings)) gameState.windowTransferRecap.signings = [];
      if (!Array.isArray(gameState.windowTransferRecap.departures)) gameState.windowTransferRecap.departures = [];
    }
    if (!gameState.secretaryId) gameState.secretaryId = 'sec_claire';
    if (typeof normalizeGmProfile === 'function') {
      gameState.gmProfile = normalizeGmProfile(gameState.gmProfile);
    }
    if (!gameState.gmShortTermPledge || typeof gameState.gmShortTermPledge !== 'object') {
      gameState.gmShortTermPledge = null;
    }
    if (!gameState.gmCinemaFlags || typeof gameState.gmCinemaFlags !== 'object') {
      gameState.gmCinemaFlags = {};
    }
    if (typeof gameState.secretaryContractSeason !== 'number') gameState.secretaryContractSeason = gameState.season || 1;
    if (!Array.isArray(gameState.inboxMessages)) gameState.inboxMessages = [];
    if (!Array.isArray(gameState.newsFeed)) gameState.newsFeed = [];
    if (!Array.isArray(gameState.snsFeed)) gameState.snsFeed = [];
    if (!Array.isArray(gameState.snsRecentSignatures)) gameState.snsRecentSignatures = [];
    if (!Array.isArray(gameState.snsRecentPartKeys)) gameState.snsRecentPartKeys = [];
    if (gameState.lastAmbientSnsDayIndex === undefined) gameState.lastAmbientSnsDayIndex = null;
    gameState.snsUnreadCount = Math.max(0, Math.min(gameState.snsFeed.length, Math.floor(Number(gameState.snsUnreadCount) || 0)));
    if (!gameState.snsCategoryFilter) gameState.snsCategoryFilter = 'ALL';
    if (gameState._notifiedSpecialMatchKey === undefined) gameState._notifiedSpecialMatchKey = null;
    if (gameState.managerWishes === undefined) gameState.managerWishes = null;
    if (!gameState.officeCommTab) gameState.officeCommTab = 'messages';
    if (!gameState.inboxCategoryFilter) gameState.inboxCategoryFilter = 'ALL';
    if (!gameState.newsCategoryFilter) gameState.newsCategoryFilter = 'ALL';
    if (gameState.monthlyLedger === undefined) gameState.monthlyLedger = null;
    if (!Array.isArray(gameState.monthlyReports)) gameState.monthlyReports = [];
    if (gameState.pendingLineupConsultation === undefined) gameState.pendingLineupConsultation = null;
    if (!Array.isArray(gameState.pendingSponsorSlots)) gameState.pendingSponsorSlots = [];
    if (typeof gameState.sponsorDeadlineDayIndex !== 'number') gameState.sponsorDeadlineDayIndex = null;
    if (typeof gameState.sponsorWindowClosed !== 'boolean') gameState.sponsorWindowClosed = false;
    if (typeof gameState.pendingInitialStaffSetup !== 'boolean') gameState.pendingInitialStaffSetup = false;
    if (typeof gameState.pendingCommercialSetup !== 'boolean') gameState.pendingCommercialSetup = false;
    if (gameState.lastIdentityCustomizedSeason === undefined) gameState.lastIdentityCustomizedSeason = null;
    if (!gameState.commercialSubtab) gameState.commercialSubtab = 'stadium';
    if (!Array.isArray(gameState.seasonAwardsHistory)) gameState.seasonAwardsHistory = [];
    if (!Array.isArray(gameState.monthlyAwardsHistory)) gameState.monthlyAwardsHistory = [];
    if (!gameState.monthlyPlayerBaseline || typeof gameState.monthlyPlayerBaseline !== 'object') gameState.monthlyPlayerBaseline = {};
    if (!gameState.clubHallOfFame || typeof gameState.clubHallOfFame !== 'object') {
      gameState.clubHallOfFame = { players: {}, singleSeasonRecords: {}, clubTeamRecords: {}, managerHistory: [], _liveStreak: { win: 0, unbeaten: 0 }, milestonesIssued: {}, titleRaceNewsSeason: null, seasonTimeline: [], seasonTopTransfer: null };
    } else {
      if (!gameState.clubHallOfFame.players || typeof gameState.clubHallOfFame.players !== 'object') gameState.clubHallOfFame.players = {};
      if (!gameState.clubHallOfFame.singleSeasonRecords || typeof gameState.clubHallOfFame.singleSeasonRecords !== 'object') gameState.clubHallOfFame.singleSeasonRecords = {};
      if (!gameState.clubHallOfFame.clubTeamRecords || typeof gameState.clubHallOfFame.clubTeamRecords !== 'object') gameState.clubHallOfFame.clubTeamRecords = {};
      if (!Array.isArray(gameState.clubHallOfFame.managerHistory)) gameState.clubHallOfFame.managerHistory = [];
      if (!gameState.clubHallOfFame._liveStreak || typeof gameState.clubHallOfFame._liveStreak !== 'object') gameState.clubHallOfFame._liveStreak = { win: 0, unbeaten: 0 };
      if (!gameState.clubHallOfFame.milestonesIssued || typeof gameState.clubHallOfFame.milestonesIssued !== 'object') gameState.clubHallOfFame.milestonesIssued = {};
      if (!Array.isArray(gameState.clubHallOfFame.seasonTimeline)) gameState.clubHallOfFame.seasonTimeline = [];
      if (typeof gameState.clubHallOfFame.seasonTopTransfer === 'undefined') gameState.clubHallOfFame.seasonTopTransfer = null;
    }
    if (!Array.isArray(gameState.clubJournal)) gameState.clubJournal = [];
    if (!gameState.clubHallOfFameByClubId || typeof gameState.clubHallOfFameByClubId !== 'object') gameState.clubHallOfFameByClubId = {};
    if (!Array.isArray(gameState.worldWinnersHistory)) gameState.worldWinnersHistory = [];
    if (!Array.isArray(gameState.seasonChronicleSummary)) gameState.seasonChronicleSummary = [];
    if (!Array.isArray(gameState.pendingJobApplications)) gameState.pendingJobApplications = [];
    if (typeof gameState.seasonEndPressDoneSeason !== 'number') gameState.seasonEndPressDoneSeason = null;
    if (!gameState.facilityCondition || typeof gameState.facilityCondition !== 'object') {
      gameState.facilityCondition = { stadium: 100, training: 100, scouting: 100 };
    } else {
      ['stadium', 'training', 'scouting'].forEach(k => {
        if (typeof gameState.facilityCondition[k] !== 'number') gameState.facilityCondition[k] = 100;
      });
    }
    if (!gameState.clubPrestige || typeof gameState.clubPrestige !== 'object') {
      gameState.clubPrestige = { museumLevel: 0, legendStatues: [], satelliteClubs: [], satellitePendingCancel: [], satellitePaidSeasonById: {} };
    } else {
      if (typeof gameState.clubPrestige.museumLevel !== 'number') gameState.clubPrestige.museumLevel = 0;
      if (!Array.isArray(gameState.clubPrestige.legendStatues)) gameState.clubPrestige.legendStatues = [];
      if (!Array.isArray(gameState.clubPrestige.satelliteClubs)) gameState.clubPrestige.satelliteClubs = [];
      if (!Array.isArray(gameState.clubPrestige.satellitePendingCancel)) gameState.clubPrestige.satellitePendingCancel = [];
      if (!gameState.clubPrestige.satellitePaidSeasonById || typeof gameState.clubPrestige.satellitePaidSeasonById !== 'object') gameState.clubPrestige.satellitePaidSeasonById = {};
    }
    if (!gameState.clubPrestigeByClubId || typeof gameState.clubPrestigeByClubId !== 'object') {
      gameState.clubPrestigeByClubId = {};
    }
    if (gameState.isSeasonOver && !gameState.isGameOver && gameState.lastSeasonSummaryHubCtx && typeof gameState.lastSeasonSummaryHubCtx === 'object') {
      if (!gameState.lastSeasonSummaryHubCtx.settlement && gameState.lastSettlement) {
        gameState.lastSeasonSummaryHubCtx.settlement = gameState.lastSettlement;
      }
      if (!gameState.lastSeasonSummaryHubCtx.awards && Array.isArray(gameState.seasonAwardsHistory)) {
        const sNumHub = gameState.lastSeasonSummaryHubCtx.season || gameState.season || 1;
        gameState.lastSeasonSummaryHubCtx.awards = gameState.seasonAwardsHistory.find(a => a && a.season === sNumHub) || null;
      }
    }
    if (typeof ensureGmCareer === 'function') ensureGmCareer();
    if (!gameState.pressConferenceState || typeof gameState.pressConferenceState !== 'object') {
      gameState.pressConferenceState = { lastDayIdx: -99, triggeredKeys: {}, streakWin: 0, streakLoss: 0 };
    } else {
      if (typeof gameState.pressConferenceState.lastDayIdx !== 'number') gameState.pressConferenceState.lastDayIdx = -99;
      if (!gameState.pressConferenceState.triggeredKeys || typeof gameState.pressConferenceState.triggeredKeys !== 'object') gameState.pressConferenceState.triggeredKeys = {};
      if (typeof gameState.pressConferenceState.streakWin !== 'number') gameState.pressConferenceState.streakWin = 0;
      if (typeof gameState.pressConferenceState.streakLoss !== 'number') gameState.pressConferenceState.streakLoss = 0;
    }
    if (!gameState.rivalryRecord || typeof gameState.rivalryRecord !== 'object') gameState.rivalryRecord = {};
    if (!Array.isArray(gameState.dynamicRivals)) gameState.dynamicRivals = [];
    if (!gameState.midSeasonAppointment || typeof gameState.midSeasonAppointment !== 'object') gameState.midSeasonAppointment = null;
    if (!Array.isArray(gameState.dismissedFromClubs)) gameState.dismissedFromClubs = [];
    if (!gameState.agentRelations || typeof gameState.agentRelations !== 'object') gameState.agentRelations = {};
    if (!gameState.promiseEvalHistory || typeof gameState.promiseEvalHistory !== 'object') gameState.promiseEvalHistory = {};
    if (typeof gameState.gmProposalBonusMatchCount !== 'number') gameState.gmProposalBonusMatchCount = 0;
    if (!gameState.sponsorRerollCountBySlot || typeof gameState.sponsorRerollCountBySlot !== 'object') gameState.sponsorRerollCountBySlot = {};
    if (typeof gameState.managerRerollCount !== 'number') gameState.managerRerollCount = 0;
    if (!gameState.coachRerollCountByCategory || typeof gameState.coachRerollCountByCategory !== 'object') gameState.coachRerollCountByCategory = {};
    if (typeof gameState.bonusYouthScoutSlotsSeason !== 'number') gameState.bonusYouthScoutSlotsSeason = 0;
    if (typeof gameState.bonusYouthScoutSlotsSeasonNum !== 'number') gameState.bonusYouthScoutSlotsSeasonNum = 0;
    if (!gameState.randomEventState || typeof gameState.randomEventState !== 'object') {
      gameState.randomEventState = { seasonCount: 0, lastSeason: 1, cooldowns: {} };
    } else {
      if (typeof gameState.randomEventState.seasonCount !== 'number') gameState.randomEventState.seasonCount = 0;
      if (typeof gameState.randomEventState.lastSeason !== 'number') gameState.randomEventState.lastSeason = gameState.season || 1;
      if (!gameState.randomEventState.cooldowns || typeof gameState.randomEventState.cooldowns !== 'object') gameState.randomEventState.cooldowns = {};
    }
    if (!gameState.legendSuccessorsGenerated || typeof gameState.legendSuccessorsGenerated !== 'object') {
      gameState.legendSuccessorsGenerated = {};
    }
    if (!Array.isArray(gameState.pendingGmJobOffers)) gameState.pendingGmJobOffers = [];
    if (!Array.isArray(gameState.pendingRetirementConsultations)) gameState.pendingRetirementConsultations = [];
    if (typeof gameState.totalPlayerMatchesPlayed !== 'number') gameState.totalPlayerMatchesPlayed = 0;
    if (typeof gameState.totalPlayerWins !== 'number') gameState.totalPlayerWins = 0;
    if (typeof gameState.lastConsultationMatchCount !== 'number') gameState.lastConsultationMatchCount = 0;
    if (typeof gameState.consultationSeq !== 'number') gameState.consultationSeq = 0;
    if (typeof gameState.lastExitRequestDayIndex !== 'number') gameState.lastExitRequestDayIndex = null;
    if (typeof syncAllSubtabsDOM === 'function') {
      syncAllSubtabsDOM();
    }
    const pClubLoaded = typeof getPlayerClub === 'function' ? getPlayerClub() : null;
    if (pClubLoaded && pClubLoaded.manager && typeof ensureManagerCareerRecord === 'function') {
      const mRec = ensureManagerCareerRecord(pClubLoaded.manager);
      if ((mRec.matches || 0) === 0) {
        // 旧セーブ互換：過去タイムライン（同監督）および今季公式戦履歴から初期指揮戦績を補完
        const tl = (gameState.clubHallOfFame && Array.isArray(gameState.clubHallOfFame.seasonTimeline)) ? gameState.clubHallOfFame.seasonTimeline : [];
        const sameMgrSeasons = tl.filter(e => e && e.managerName === pClubLoaded.manager.name && (!e.clubId || e.clubId === pClubLoaded.id));
        sameMgrSeasons.forEach(e => {
          mRec.matches += Number(e.played || 0);
          mRec.won += Number(e.won || 0);
          mRec.drawn += Number(e.drawn || 0);
          mRec.lost += Number(e.lost || 0);
          mRec.leagueMatches += Number(e.played || 0);
          mRec.leagueWon += Number(e.won || 0);
          mRec.leagueDrawn += Number(e.drawn || 0);
          mRec.leagueLost += Number(e.lost || 0);
          mRec.seasonsManaged += 1;
          if (Array.isArray(e.titles)) {
            e.titles.forEach(t => {
              const tagged = `${e.yearStr || `S${e.season || 1}`} ${t}`;
              if (!mRec.titles.includes(tagged)) mRec.titles.push(tagged);
            });
          }
        });
        const curSeasonInTl = sameMgrSeasons.some(e => e && e.season === (gameState.season || 1));
        if (!curSeasonInTl && Array.isArray(gameState.matchHistory) && gameState.matchHistory.length > 0) {
          gameState.matchHistory.forEach(mh => {
            if (!mh || mh.isPreseason || mh.compKey === 'preseasonCup') return;
            const isH = Boolean(mh.isPlayerHome);
            const myS = Number(isH ? mh.homeScore : mh.awayScore) || 0;
            const opS = Number(isH ? mh.awayScore : mh.homeScore) || 0;
            mRec.matches += 1;
            mRec.gf += myS;
            mRec.ga += opS;
            if (opS === 0) mRec.cleanSheets += 1;
            if (myS > opS) mRec.won += 1;
            else if (myS === opS) mRec.drawn += 1;
            else mRec.lost += 1;
          });
        }
        if (typeof syncManagerToClubHistory === 'function' && (mRec.matches > 0 || mRec.seasonsManaged > 0)) {
          syncManagerToClubHistory(pClubLoaded, pClubLoaded.manager, { isCurrent: true });
        }
      }
    }
    if (pClubLoaded && !gameState.managerWishes && typeof evaluateManagerReinforcementWishes === 'function') {
      gameState.managerWishes = evaluateManagerReinforcementWishes(pClubLoaded);
    }
    if ((gameState.inboxMessages.length === 0 || gameState.snsFeed.length === 0) && typeof ensureInitialOfficeMessagesAndNews === 'function') {
      ensureInitialOfficeMessagesAndNews();
    }
    return true;
  } catch (e) {
    return false;
  }
}

function updateContinueButtonUI() {
  const btnContinue = document.getElementById('btn-menu-continue');
  const metaEl = document.getElementById('menu-continue-meta');
  const allSlots = getAllSaveSlotSummaries();
  if (!btnContinue || !metaEl) return;

  const activeSummary = getSavedGameSummary(getActiveSaveSlot());
  const fallback = allSlots.find(s => Boolean(s.summary));
  const summary = activeSummary || (fallback ? fallback.summary : null);
  if (summary) {
    btnContinue.disabled = false;
    btnContinue.classList.remove('is-disabled');
    const seasonText = typeof formatSeasonSlash === 'function'
      ? formatSeasonSlash(summary.season || 1)
      : `${2025 + (summary.season || 1)}/${String((2026 + (summary.season || 1)) % 100).padStart(2, '0')}`;
    const embHtml = (summary.clubObj && typeof getClubEmblemSvg === 'function')
      ? getClubEmblemSvg(summary.clubObj, 18, 'menu-continue-emblem')
      : '';
    const clubShortLabel = (typeof getClubShortCode === 'function')
      ? getClubShortCode(summary.clubObj || summary.clubName)
      : (summary.clubName || '');
    const escFn = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    metaEl.innerHTML = `${embHtml}<span class="menu-continue-club">${escFn(clubShortLabel)}</span><span class="menu-continue-detail">${escFn(seasonText)} ${escFn(summary.weekLabel || '')}</span>`;
  } else {
    btnContinue.disabled = true;
    btnContinue.classList.add('is-disabled');
    metaEl.textContent = '記録データなし';
  }
}

let _saveSlotsModalMode = 'continue';

function closeSaveSlotsModal() {
  const overlay = document.getElementById('save-slots-modal');
  if (overlay) overlay.classList.add('hidden');
  const hasOther = Boolean(document.querySelector('.modal-overlay:not(.hidden)'));
  if (!hasOther && typeof setBodyModalLock === 'function') setBodyModalLock(false);
}

function renderSaveSlotsList(mode = _saveSlotsModalMode) {
  const currentMode = mode === 'new' ? 'new' : 'continue';
  _saveSlotsModalMode = currentMode;

  const catEl = document.getElementById('save-slots-modal-category');
  const titleEl = document.getElementById('save-slots-modal-title');
  if (catEl) {
    catEl.textContent = '';
    catEl.classList.add('hidden');
  }
  if (titleEl) {
    titleEl.textContent = currentMode === 'new' ? '新規キャリア' : '続きから';
  }

  const listEl = document.getElementById('save-slots-list');
  if (!listEl) return;
  const slots = getAllSaveSlotSummaries();
  const esc = (s) => (typeof escapeCommHtml === 'function')
    ? escapeCommHtml(s)
    : String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  const fmtTime = (ts) => {
    if (!ts) return '';
    try {
      const d = new Date(ts);
      const m = d.getMonth() + 1;
      const day = d.getDate();
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      return `${m}/${day} ${hh}:${mm}`;
    } catch (e) {
      return '';
    }
  };
  const fmtSeason = (sNum) => (typeof formatSeasonSlash === 'function'
    ? formatSeasonSlash(sNum || 1)
    : `${2025 + (sNum || 1)}/${String((2026 + (sNum || 1)) % 100).padStart(2, '0')}`);

  listEl.innerHTML = slots.map(({ slotId, isActive, summary }) => {
    if (!summary) {
      if (currentMode === 'new') {
        return `
          <button type="button" class="save-slot-row is-empty is-tap-row" data-slot-new="${slotId}">
            <div class="save-slot-left">
              <span class="save-slot-index mono">${slotId}</span>
              <span class="save-slot-empty-label">空き</span>
            </div>
            <span class="save-slot-chevron mono" aria-hidden="true">&gt;</span>
          </button>
        `;
      }
      return `
        <div class="save-slot-row is-empty">
          <div class="save-slot-left">
            <span class="save-slot-index mono">${slotId}</span>
            <span class="save-slot-empty-label">空き</span>
          </div>
        </div>
      `;
    }
    const emblem = (typeof getClubEmblemSvg === 'function' && summary.clubObj)
      ? getClubEmblemSvg(summary.clubObj, 30, 'save-slot-emblem')
      : '';
    const fundsText = (summary.funds !== null && typeof formatMoney === 'function') ? formatMoney(summary.funds, summary.activeCountry || null) : '';
    const timeText = fmtTime(summary.savedAt);
    const metaParts = [fmtSeason(summary.season), summary.weekLabel, fundsText].filter(Boolean).map(esc).join('　');

    if (currentMode === 'new') {
      return `
        <button type="button" class="save-slot-row is-tap-row ${isActive ? 'is-active' : ''}" data-slot-new="${slotId}">
          <div class="save-slot-left">
            <span class="save-slot-index mono">${slotId}</span>
            ${emblem}
            <div class="save-slot-info">
              <div class="save-slot-club-line">
                <strong class="save-slot-club">${esc(summary.clubName)}</strong>
                <span class="save-slot-div mono">${esc(summary.divisionLabel)}</span>
              </div>
              <div class="save-slot-meta mono">${metaParts}</div>
            </div>
          </div>
          <div class="save-slot-right">
            ${timeText ? `<span class="save-slot-time mono">${timeText}</span>` : ''}
            <span class="save-slot-chevron mono" aria-hidden="true">&gt;</span>
          </div>
        </button>
      `;
    }
    return `
      <button type="button" class="save-slot-row is-tap-row ${isActive ? 'is-active' : ''}" data-slot-load="${slotId}">
        <div class="save-slot-left">
          <span class="save-slot-index mono">${slotId}</span>
          ${emblem}
          <div class="save-slot-info">
            <div class="save-slot-club-line">
              <strong class="save-slot-club">${esc(summary.clubName)}</strong>
              <span class="save-slot-div mono">${esc(summary.divisionLabel)}</span>
            </div>
            <div class="save-slot-meta mono">${metaParts}</div>
          </div>
        </div>
        <div class="save-slot-right">
          ${timeText ? `<span class="save-slot-time mono">${timeText}</span>` : ''}
          <span class="save-slot-chevron mono" aria-hidden="true">&gt;</span>
        </div>
      </button>
    `;
  }).join('');

  if (!listEl._boundSlotHandlers) {
    listEl._boundSlotHandlers = true;
    listEl.addEventListener('click', async (e) => {
      const loadBtn = e.target.closest('[data-slot-load]');
      if (loadBtn) {
        const sid = normalizeSaveSlotId(loadBtn.dataset.slotLoad);
        if (typeof stopAdvancingCalendar === 'function') stopAdvancingCalendar();
        if (typeof clearDeferredDaySlideModals === 'function') clearDeferredDaySlideModals();
        if (typeof gmModalQueue !== 'undefined' && Array.isArray(gmModalQueue)) gmModalQueue.length = 0;
        cleanupActiveUiResourcesForSlotChange();
        if (loadGameFromStorage(sid)) {
          closeSaveSlotsModal();
          if (typeof hideMainMenuScreen === 'function') hideMainMenuScreen();
          if (typeof switchTab === 'function') switchTab(gameState.activeTab || 'office');
          if (typeof renderAll === 'function') renderAll();
          updateContinueButtonUI();
          if (typeof showToast === 'function') showToast(`スロット${sid}をロードしました`, 'success');
        }
        return;
      }
      const newBtn = e.target.closest('[data-slot-new]');
      if (newBtn) {
        const sid = normalizeSaveSlotId(newBtn.dataset.slotNew);
        const existing = getSavedGameSummary(sid);
        if (existing) {
          const ok = await showAppConfirm(`スロット${sid}（${existing.clubName}）を上書きして新しく始めますか？`, { okText: '上書きする', danger: true });
          if (!ok) return;
        }
        window._pendingNewCareerSlot = sid;
        closeSaveSlotsModal();
        if (typeof openIntroModal === 'function') openIntroModal(true);
        return;
      }
      const delBtn = e.target.closest('[data-slot-delete]');
      if (delBtn) {
        const sid = normalizeSaveSlotId(delBtn.dataset.slotDelete);
        const ok = await showAppConfirm(`スロット${sid}のセーブデータを削除しますか？`, { okText: '削除する', danger: true });
        if (!ok) return;
        deleteSaveSlot(sid);
      }
    });
  }
}

function openSaveSlotsModal(mode = 'continue') {
  _saveSlotsModalMode = mode === 'new' ? 'new' : 'continue';
  const overlay = document.getElementById('save-slots-modal');
  if (!overlay) return;
  if (!overlay._boundSaveSlotsOverlay) {
    overlay._boundSaveSlotsOverlay = true;
    const closeBtn = document.getElementById('btn-close-save-slots');
    if (closeBtn) closeBtn.addEventListener('click', closeSaveSlotsModal);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeSaveSlotsModal();
    });
  }
  renderSaveSlotsList(_saveSlotsModalMode);
  hydrateSaveFromIndexedDBAsync();
  overlay.classList.remove('hidden');
  if (typeof setBodyModalLock === 'function') setBodyModalLock(true);
}

function showMainMenuRoot() {
  const rootList = document.getElementById('main-menu-root-list');
  const subPanel = document.getElementById('main-menu-subpanel');
  if (subPanel) {
    subPanel.classList.add('hidden');
    subPanel.classList.remove('is-menu-panel-enter');
  }
  if (rootList) {
    rootList.classList.remove('hidden');
    rootList.classList.remove('is-menu-panel-enter');
    void rootList.offsetWidth;
    rootList.classList.add('is-menu-panel-enter');
  }
}

function buildInlineSaveSlotsHtml(mode) {
  const currentMode = mode === 'new' ? 'new' : 'continue';
  const slots = getAllSaveSlotSummaries();
  const esc = (s) => (typeof escapeCommHtml === 'function')
    ? escapeCommHtml(s)
    : String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const fmtTime = (ts) => {
    if (!ts) return '';
    try {
      const d = new Date(ts);
      return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    } catch (e) {
      return '';
    }
  };
  const fmtSeason = (sNum) => (typeof formatSeasonSlash === 'function'
    ? formatSeasonSlash(sNum || 1)
    : `${2025 + (sNum || 1)}/${String((2026 + (sNum || 1)) % 100).padStart(2, '0')}`);

  return `<div class="main-menu-inline-slots">${slots.map(({ slotId, isActive, summary }) => {
    if (!summary) {
      if (currentMode === 'new') {
        return `
          <button type="button" class="menu-list-row menu-slot-row is-empty" data-slot-new="${slotId}">
            <span class="menu-slot-left">
              <span class="menu-slot-index mono">${slotId}</span>
              <span class="menu-slot-empty">空き</span>
            </span>
            <span class="menu-list-arrow mono" aria-hidden="true">&gt;</span>
          </button>
        `;
      }
      return `
        <div class="menu-list-row menu-slot-row is-empty is-disabled">
          <span class="menu-slot-left">
            <span class="menu-slot-index mono">${slotId}</span>
            <span class="menu-slot-empty">空き</span>
          </span>
        </div>
      `;
    }
    const emblem = (typeof getClubEmblemSvg === 'function' && summary.clubObj)
      ? getClubEmblemSvg(summary.clubObj, 26, 'menu-slot-emblem')
      : '';
    const fundsText = (summary.funds !== null && typeof formatMoney === 'function') ? formatMoney(summary.funds, summary.activeCountry || null) : '';
    const metaParts = [fmtSeason(summary.season), summary.weekLabel, fundsText].filter(Boolean).map(esc).join('　');
    const timeText = fmtTime(summary.savedAt);
    const dataAttr = currentMode === 'new' ? `data-slot-new="${slotId}"` : `data-slot-load="${slotId}"`;
    return `
      <button type="button" class="menu-list-row menu-slot-row ${isActive ? 'is-active' : ''}" ${dataAttr}>
        <span class="menu-slot-left">
          <span class="menu-slot-index mono">${slotId}</span>
          ${emblem}
          <span class="menu-slot-info">
            <span class="menu-slot-club-line">
              <strong class="menu-slot-club">${esc(summary.clubName)}</strong>
              <span class="menu-slot-div mono">${esc(summary.divisionLabel)}</span>
            </span>
            <span class="menu-slot-meta mono">${metaParts}</span>
          </span>
        </span>
        <span class="menu-slot-right">
          ${timeText ? `<span class="menu-slot-time mono">${timeText}</span>` : ''}
          <span class="menu-list-arrow mono" aria-hidden="true">&gt;</span>
        </span>
      </button>
    `;
  }).join('')}</div>`;
}

function buildInlineRecordsHtml() {
  let rec = { titlesWon: 0, seasonsCompleted: 0, bestRank: null, maxFunds: 0, topScorersHistory: [] };
  try {
    const raw = localStorage.getItem(RECORDS_STORAGE_KEY);
    if (raw) rec = { ...rec, ...JSON.parse(raw) };
  } catch (e) {}
  const escHtml = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const scorersHtml = (Array.isArray(rec.topScorersHistory) && rec.topScorersHistory.length > 0)
    ? rec.topScorersHistory.slice(0, 4).map(s => {
        const sy = typeof formatSeasonSlash === 'function'
          ? formatSeasonSlash(s.season || 1)
          : `${2025 + (s.season || 1)}/${String((2026 + (s.season || 1)) % 100).padStart(2, '0')}`;
        return `<div class="menu-rec-scorer mono"><span>${escHtml(sy)} ${escHtml(s.name)}</span><strong>${s.goals}G</strong></div>`;
      }).join('')
    : '<div class="menu-rec-empty">記録なし</div>';

  return `
    <div class="menu-rec-grid">
      <div class="menu-rec-cell">
        <span class="menu-rec-label">通算リーグ優勝</span>
        <strong class="menu-rec-val mono">${rec.titlesWon || 0}回</strong>
      </div>
      <div class="menu-rec-cell">
        <span class="menu-rec-label">最高到達順位</span>
        <strong class="menu-rec-val mono">${rec.bestRank ? `${rec.bestRank}位` : '-'}</strong>
      </div>
      <div class="menu-rec-cell">
        <span class="menu-rec-label">完走シーズン</span>
        <strong class="menu-rec-val mono">${rec.seasonsCompleted || 0}季</strong>
      </div>
      <div class="menu-rec-cell">
        <span class="menu-rec-label">最高クラブ資金</span>
        <strong class="menu-rec-val mono">${rec.maxFunds ? formatMoney(rec.maxFunds) : '-'}</strong>
      </div>
    </div>
    <div class="menu-rec-scorers">
      <div class="menu-rec-section-label">歴代得点王</div>
      ${scorersHtml}
    </div>
  `;
}

function showMainMenuSubpanel(panelType) {
  const rootList = document.getElementById('main-menu-root-list');
  const subPanel = document.getElementById('main-menu-subpanel');
  const titleEl = document.getElementById('main-menu-sub-title');
  const bodyEl = document.getElementById('main-menu-subpanel-body');
  if (!rootList || !subPanel || !bodyEl) return;

  if (panelType === 'continue') {
    if (titleEl) titleEl.textContent = '続きから';
    bodyEl.innerHTML = buildInlineSaveSlotsHtml('continue');
  } else if (panelType === 'new') {
    if (titleEl) titleEl.textContent = '新規キャリア';
    bodyEl.innerHTML = buildInlineSaveSlotsHtml('new');
  } else if (panelType === 'records') {
    if (titleEl) titleEl.textContent = 'GM通算実績';
    bodyEl.innerHTML = buildInlineRecordsHtml();
  } else {
    showMainMenuRoot();
    return;
  }

  rootList.classList.add('hidden');
  rootList.classList.remove('is-menu-panel-enter');
  subPanel.classList.remove('hidden');
  subPanel.classList.remove('is-menu-panel-enter');
  void subPanel.offsetWidth;
  subPanel.classList.add('is-menu-panel-enter');
}

function showMainMenuScreen() {
  stopAdvancingCalendar();
  // 表示中のモーダルがあれば全て閉じる（就任モーダル等のリロード時・遷移時残存を完全防止）
  document.querySelectorAll('.modal-overlay').forEach(el => el.classList.add('hidden'));
  setBodyModalLock(false);

  const menuEl = document.getElementById('main-menu-screen');
  const appEl = document.getElementById('app-container');
  if (menuEl) menuEl.classList.remove('hidden');
  if (appEl) appEl.classList.add('app-hidden');
  document.body.classList.add('main-menu-active');
  showMainMenuRoot();
  updateContinueButtonUI();
  updateMainMenuClubEditorBadge();
  if (typeof TrophyRoom !== 'undefined' && typeof TrophyRoom.updateMainMenuTrophyBadge === 'function') {
    TrophyRoom.updateMainMenuTrophyBadge();
  }
  hydrateSaveFromIndexedDBAsync();
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  if (typeof SoundEngine !== 'undefined' && SoundEngine && typeof SoundEngine.setScene === 'function') {
    SoundEngine.setScene('title');
  }
}

function hideMainMenuScreen() {
  const menuEl = document.getElementById('main-menu-screen');
  const appEl = document.getElementById('app-container');
  if (menuEl) menuEl.classList.add('hidden');
  if (appEl) appEl.classList.remove('app-hidden');
  document.body.classList.remove('main-menu-active');
  if (typeof SoundEngine !== 'undefined' && SoundEngine && typeof SoundEngine.setScene === 'function') {
    SoundEngine.setScene('office');
  }
}

function extractHallOfFameSnapshot(hofState, clubName) {
  if (!hofState || (!hofState.players && !hofState.clubTeamRecords)) return null;
  const hofList = Object.values(hofState.players || {}).filter(Boolean);
  const topApps = [...hofList].sort((a, b) => (b.apps || 0) - (a.apps || 0))[0] || null;
  const topGoals = [...hofList].sort((a, b) => (b.goals || 0) - (a.goals || 0))[0] || null;
  const topAssists = [...hofList].sort((a, b) => (b.assists || 0) - (a.assists || 0))[0] || null;
  const ssr = hofState.singleSeasonRecords || {};
  const ctr = hofState.clubTeamRecords || {};
  return {
    clubName: clubName || '',
    topApps: topApps ? { name: topApps.name, pos: topApps.pos, val: topApps.apps || 0 } : null,
    topGoals: topGoals ? { name: topGoals.name, pos: topGoals.pos, val: topGoals.goals || 0 } : null,
    topAssists: topAssists ? { name: topAssists.name, pos: topAssists.pos, val: topAssists.assists || 0 } : null,
    singleSeasonGoals: ssr.mostGoals ? { name: ssr.mostGoals.name, val: ssr.mostGoals.val, seasonYear: ssr.mostGoals.seasonYear } : null,
    clubTeamRecords: {
      maxPoints: ctr.maxPoints || null,
      maxUnbeatenStreak: ctr.maxUnbeatenStreak || null,
      maxWinStreak: ctr.maxWinStreak || null,
      biggestWin: ctr.biggestWin || null
    }
  };
}

function updateCareerRecordsFromCurrentState() {
  try {
    const raw = localStorage.getItem(RECORDS_STORAGE_KEY);
    const rec = {
      titlesWon: 0,
      seasonsCompleted: 0,
      bestRank: null,
      maxFunds: 0,
      topScorersHistory: [],
      awardsHistory: [],
      clubRecordsSnapshot: null,
      ...(raw ? JSON.parse(raw) : {})
    };
    const playerClub = getPlayerClub();
    if (playerClub) {
      if (playerClub.funds > (rec.maxFunds || 0)) {
        rec.maxFunds = playerClub.funds;
      }
      if (Array.isArray(gameState.seasonAwardsHistory) && gameState.seasonAwardsHistory.length > 0) {
        rec.awardsHistory = gameState.seasonAwardsHistory.slice(0, 10).map(a => ({
          season: a.season,
          seasonYear: a.seasonYear,
          divisionLabel: a.divisionLabel || 'ENG-D1',
          mvp: a.mvp ? `${a.mvp.name} (${a.mvp.clubName})` : '-',
          topScorer: a.topScorer ? `${a.topScorer.name} (${a.topScorer.goals}G)` : '-',
          clubMvp: a.clubMvp ? `${a.clubMvp.name}` : '-'
        }));
      }
      const snap = extractHallOfFameSnapshot(gameState.clubHallOfFame, playerClub.name);
      if (snap) rec.clubRecordsSnapshot = snap;
      const totalM = Number(gameState.totalPlayerMatchesPlayed || 0);
      const totalW = Number(gameState.totalPlayerWins || 0);
      if (totalM > (rec.totalMatchesPlayed || 0)) {
        rec.totalMatchesPlayed = totalM;
        rec.totalWins = totalW;
      }
      if (gameState.isSeasonOver) {
        const pDiv = typeof getPlayerDivision === 'function' ? getPlayerDivision() : ((typeof isPlayerInSecondDivision === 'function' && isPlayerInSecondDivision()) ? 'd2' : (gameState.playerDivision || 'd1'));
        const isLowerDiv = pDiv !== 'd1';
        const activeClubs = typeof getActivePlayerLeagueClubs === 'function' ? getActivePlayerLeagueClubs() : (gameState.clubs || []);
        const sorted = isLowerDiv
          ? [...activeClubs].sort((a, b) => (b.pts || 0) - (a.pts || 0) || (b.gd || 0) - (a.gd || 0) || (b.gf || 0) - (a.gf || 0))
          : getSortedStandings();
        const rank = sorted.findIndex(c => c.id === playerClub.id) + 1;
        if (!isLowerDiv && rank > 0 && (!rec.bestRank || rank < rec.bestRank)) rec.bestRank = rank;
        const seasonKey = `${gameState.gmName}_S${gameState.season}_${playerClub.id}`;
        if (rec.lastRecordedSeasonKey !== seasonKey) {
          rec.lastRecordedSeasonKey = seasonKey;
          rec.seasonsCompleted = (rec.seasonsCompleted || 0) + 1;
          if (!isLowerDiv && rank === 1) rec.titlesWon = (rec.titlesWon || 0) + 1;
          // シーズン得点王を記録
          let bestPlayer = null;
          let bestClubName = '';
          for (const c of activeClubs) {
            for (const p of (c.players || [])) {
              if (!bestPlayer || (p.goals || 0) > (bestPlayer.goals || 0)) {
                bestPlayer = p;
                bestClubName = c.name;
              }
            }
          }
          if (bestPlayer && bestPlayer.goals > 0) {
            rec.topScorersHistory = rec.topScorersHistory || [];
            rec.topScorersHistory.unshift({
              season: gameState.season,
              name: bestPlayer.name,
              clubName: bestClubName,
              goals: bestPlayer.goals
            });
            rec.topScorersHistory = rec.topScorersHistory.slice(0, 5);
          }
        }
      }
    }
    localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(rec));
    if (typeof TrophyRoom !== 'undefined' && typeof TrophyRoom.syncFromGameState === 'function') {
      TrophyRoom.syncFromGameState(gameState);
      if (typeof TrophyRoom.updateMainMenuTrophyBadge === 'function') {
        TrophyRoom.updateMainMenuTrophyBadge();
      }
    }
  } catch (e) {}
}

function openRecordsModal() {
  const overlay = document.getElementById('records-modal-overlay');
  const bodyEl = document.getElementById('records-modal-body');
  if (!overlay || !bodyEl) return;

  let rec = { titlesWon: 0, seasonsCompleted: 0, bestRank: null, maxFunds: 0, topScorersHistory: [] };
  try {
    const raw = localStorage.getItem(RECORDS_STORAGE_KEY);
    if (raw) rec = { ...rec, ...JSON.parse(raw) };
  } catch (e) {}

  const summary = getSavedGameSummary();
  const st = summary && summary.parsed && summary.parsed.state ? summary.parsed.state : null;
  const stD1 = st && Array.isArray(st.clubs) ? st.clubs : [];
  const stD2 = st && st.competitions && st.competitions.championship && Array.isArray(st.competitions.championship.clubs)
    ? st.competitions.championship.clubs : [];
  const stD3 = st && st.competitions && st.competitions.leagueOne && Array.isArray(st.competitions.leagueOne.clubs)
    ? st.competitions.leagueOne.clubs : [];
  const stD4 = st && st.competitions && st.competitions.leagueTwo && Array.isArray(st.competitions.leagueTwo.clubs)
    ? st.competitions.leagueTwo.clubs : [];
  const activeClub = [...stD1, ...stD2, ...stD3, ...stD4].find(c => c && c.isPlayer) || getPlayerClub();

  const currentStats = activeClub
    ? `${activeClub.played}試合 ${activeClub.won}勝 ${activeClub.drawn}分 ${activeClub.lost}敗（勝点 ${activeClub.pts}）`
    : '記録なし';

  // 現在進行中または保存データの得点ランキング上位3名
  let clubsSource;
  if (st) {
    if (stD4.some(c => c && c.isPlayer)) clubsSource = stD4;
    else if (stD3.some(c => c && c.isPlayer)) clubsSource = stD3;
    else if (stD2.some(c => c && c.isPlayer)) clubsSource = stD2;
    else clubsSource = stD1;
  } else {
    clubsSource = (typeof getActivePlayerLeagueClubs === 'function') ? getActivePlayerLeagueClubs() : (gameState.clubs || []);
  }
  const allPlayers = [];
  for (const c of clubsSource) {
    for (const p of (c.players || [])) {
      if (p.goals > 0) {
        allPlayers.push({ name: p.name, clubName: c.name, goals: p.goals });
      }
    }
  }
  allPlayers.sort((a, b) => b.goals - a.goals);

  const escHtml = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const scorersList = (rec.topScorersHistory && rec.topScorersHistory.length > 0)
    ? rec.topScorersHistory.map(s => {
        const sy = typeof formatSeasonSlash === 'function'
          ? formatSeasonSlash(s.season || 1)
          : `${2025 + (s.season || 1)}/${String((2026 + (s.season || 1)) % 100).padStart(2, '0')}`;
        return `<div class="records-scorer-item mono"><span>${escHtml(sy)} ${escHtml(s.name)} (${escHtml(s.clubName)})</span><strong class="accent-gold">${s.goals}G</strong></div>`;
      }).join('')
    : '<div class="records-empty mono">シーズン終了ごとに歴代得点王が記録されます</div>';

  const totalM = Number(rec.totalMatchesPlayed || gameState.totalPlayerMatchesPlayed || 0);
  const totalW = Number(rec.totalWins || gameState.totalPlayerWins || 0);
  const gmWinRateStr = totalM > 0 ? `${Math.round((totalW / totalM) * 100)}%` : '-';
  const snapCtr = (rec.clubRecordsSnapshot && rec.clubRecordsSnapshot.clubTeamRecords)
    || (gameState && gameState.clubHallOfFame && gameState.clubHallOfFame.clubTeamRecords)
    || {};
  const clubHighlights = [
    { label: '単年最多勝点', val: snapCtr.maxPoints ? `${snapCtr.maxPoints.val}pt (${escHtml(snapCtr.maxPoints.seasonYear || '')})` : '-' },
    { label: '最長無敗記録', val: snapCtr.maxUnbeatenStreak ? `${snapCtr.maxUnbeatenStreak.val}試合 (${escHtml(snapCtr.maxUnbeatenStreak.seasonYear || '')})` : '-' },
    { label: '最大得点差勝利', val: snapCtr.biggestWin ? `${escHtml(snapCtr.biggestWin.score)} vs ${escHtml(snapCtr.biggestWin.opponent || '')}` : '-' }
  ];
  const clubHighlightsHtml = clubHighlights.map(item => `
    <div class="records-scorer-item mono"><span>${item.label}</span><strong>${item.val}</strong></div>
  `).join('');

  bodyEl.innerHTML = `
    <div class="records-grid">
      <div class="records-stat-box">
        <span class="records-stat-label">通算リーグ優勝</span>
        <strong class="records-stat-val mono">${rec.titlesWon || 0}回</strong>
      </div>
      <div class="records-stat-box">
        <span class="records-stat-label">最高到達順位</span>
        <strong class="records-stat-val mono">${rec.bestRank ? `${rec.bestRank}位` : '-'}</strong>
      </div>
      <div class="records-stat-box">
        <span class="records-stat-label">完走シーズン</span>
        <strong class="records-stat-val mono">${rec.seasonsCompleted || 0}季</strong>
      </div>
      <div class="records-stat-box">
        <span class="records-stat-label">最高クラブ資金</span>
        <strong class="records-stat-val mono">${rec.maxFunds ? formatMoney(rec.maxFunds) : '-'}</strong>
      </div>
      <div class="records-stat-box">
        <span class="records-stat-label">GM通算指揮</span>
        <strong class="records-stat-val mono">${totalM}試合 (${totalW}勝)</strong>
      </div>
      <div class="records-stat-box">
        <span class="records-stat-label">GM通算勝率</span>
        <strong class="records-stat-val mono">${gmWinRateStr}</strong>
      </div>
    </div>
    <div class="records-section">
      <h4 class="records-section-title">クラブ最高記録</h4>
      <div class="records-scorers-list">${clubHighlightsHtml}</div>
    </div>
    <div class="records-section">
      <h4 class="records-section-title">歴代得点王</h4>
      <div class="records-scorers-list">${scorersList}</div>
    </div>
  `;

  if (!overlay._hasOverlayListener) {
    overlay._hasOverlayListener = true;
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeRecordsModal();
    });
  }

  overlay.classList.remove('hidden');
  setBodyModalLock(true);
}

function closeRecordsModal() {
  const overlay = document.getElementById('records-modal-overlay');
  if (overlay) overlay.classList.add('hidden');
  setBodyModalLock(false);
}

function syncSkipStopCheckboxes() {
  const skipStop = (appSettings.skipStop && typeof appSettings.skipStop === 'object') ? appSettings.skipStop : {};
  ['offers', 'injury', 'board', 'deadline'].forEach((key) => {
    const chk = document.getElementById(`setting-skip-stop-${key}`);
    const lbl = document.getElementById(`setting-skip-stop-${key}-label`);
    const enabled = skipStop[key] !== false;
    if (chk) chk.checked = enabled;
    if (lbl) lbl.textContent = enabled ? 'ON' : 'OFF';
  });
}

const SETTINGS_PANEL_TITLES = {
  settings: '設定',
  owners: 'オーナーズ設定',
  sound: 'サウンド',
  match: '試合・演出',
  data: 'データ管理'
};

const SETTINGS_PANEL_PARENTS = {
  settings: null,
  sound: 'settings',
  match: 'settings',
  data: 'settings',
  owners: 'settings'
};

let activeSettingsPanelKey = null;

function isSettingsSubpanelOpen() {
  return Boolean(activeSettingsPanelKey);
}

function getParentSettingsPanelKey(panelKey) {
  if (!panelKey || !(panelKey in SETTINGS_PANEL_PARENTS)) return null;
  return SETTINGS_PANEL_PARENTS[panelKey];
}

function syncSoundVolumeRowsDisabled(enabled) {
  const bgmRow = document.getElementById('setting-bgm-volume-row');
  const seRow = document.getElementById('setting-se-volume-row');
  const bgmInput = document.getElementById('setting-bgm-volume');
  const seInput = document.getElementById('setting-se-volume');
  const testBtn = document.getElementById('btn-test-sound-se');
  if (bgmRow) bgmRow.classList.toggle('is-disabled', !enabled);
  if (seRow) seRow.classList.toggle('is-disabled', !enabled);
  if (bgmInput) bgmInput.disabled = !enabled;
  if (seInput) seInput.disabled = !enabled;
  if (testBtn) testBtn.disabled = !enabled;
}

function updateSettingsNavSummaries() {
  if (typeof AppMonetization !== 'undefined' && AppMonetization && typeof AppMonetization.renderSettingsMonetizationSection === 'function') {
    AppMonetization.renderSettingsMonetizationSection();
  }
  const soundSum = document.getElementById('settings-nav-summary-sound');
  if (soundSum) {
    const enabled = appSettings.soundEnabled !== false;
    const bgm = typeof appSettings.bgmVolume === 'number' ? appSettings.bgmVolume : 60;
    soundSum.innerHTML = enabled
      ? `ON<span class="settings-nav-sep" aria-hidden="true">・</span>BGM ${bgm}%`
      : 'OFF';
  }
  const matchSum = document.getElementById('settings-nav-summary-match');
  if (matchSum) {
    const is3d = appSettings.stadium3dEnabled !== false;
    const qMap = { low: '軽量', standard: '標準', high: '高画質' };
    const cMap = { tv: 'TV', vip: 'VIP席', bench: 'ベンチ裏', goal: 'ゴール裏' };
    const qLbl = qMap[appSettings.stadium3dQuality] || '高画質';
    const cLbl = cMap[appSettings.matchCameraMode] || 'TV';
    matchSum.innerHTML = is3d
      ? `3D ${qLbl}<span class="settings-nav-sep" aria-hidden="true">・</span>${cLbl}`
      : '2D表示';
  }
  const rootSum = document.getElementById('settings-nav-summary-root');
  if (rootSum) {
    const overlay = document.getElementById('settings-modal-overlay');
    const isPause = Boolean(overlay && overlay.classList.contains('is-match-pause-menu'));
    rootSum.innerHTML = isPause
      ? 'サウンド<span class="settings-nav-sep" aria-hidden="true">・</span>試合・演出'
      : 'サウンド<span class="settings-nav-sep" aria-hidden="true">・</span>試合<span class="settings-nav-sep" aria-hidden="true">・</span>データ';
  }
}

function setSettingsModalPanel(panelKey = null, options = {}) {
  const overlay = document.getElementById('settings-modal-overlay');
  if (!overlay) return;
  const navRoot = document.getElementById('settings-nav-root');
  const backBtn = document.getElementById('btn-settings-back');
  const titleEl = document.getElementById('settings-modal-title');
  const bodyEl = overlay.querySelector('.settings-modal-body');
  const subpanels = overlay.querySelectorAll('.settings-subpanel[data-settings-panel]');
  const prevIsSub = Boolean(activeSettingsPanelKey);
  const isSub = Boolean(panelKey && SETTINGS_PANEL_TITLES[panelKey]);
  activeSettingsPanelKey = isSub ? panelKey : null;

  if (navRoot) {
    navRoot.classList.toggle('hidden', isSub);
    navRoot.classList.remove('is-settings-pop-in');
    if (!isSub && prevIsSub && options && options.animate !== false) {
      overlay.classList.add('is-modal-nav-silent');
      void navRoot.offsetWidth;
      navRoot.classList.add('is-settings-pop-in');
    }
  }
  subpanels.forEach(sp => {
    const showSp = isSub && sp.dataset.settingsPanel === panelKey;
    sp.classList.toggle('hidden', !showSp);
    sp.classList.remove('is-settings-push-in');
    if (showSp && options && options.animate !== false) {
      void sp.offsetWidth;
      sp.classList.add('is-settings-push-in');
    }
  });
  if (backBtn) backBtn.classList.toggle('hidden', !isSub);
  if (titleEl) titleEl.textContent = isSub ? SETTINGS_PANEL_TITLES[panelKey] : 'メニュー';
  const parentKey = isSub ? getParentSettingsPanelKey(panelKey) : null;
  const parentTitle = parentKey ? SETTINGS_PANEL_TITLES[parentKey] : 'メニュー';
  const footerEl = document.getElementById('settings-modal-footer');
  const titleBtn = document.getElementById('btn-settings-return-title');
  const resumeMatchBtn = document.getElementById('btn-settings-resume-match');
  const footerBackBtn = document.getElementById('btn-settings-footer-back');
  const footerBackLabel = document.getElementById('settings-footer-back-label');
  const isMatchPauseMenu = overlay.classList.contains('is-match-pause-menu');
  if (backBtn) {
    backBtn.setAttribute('aria-label', `${parentTitle}へ戻る`);
  }
  if (footerBackLabel) {
    footerBackLabel.textContent = `${parentTitle}へ戻る`;
  }
  if (footerEl) {
    const mainMenuEl = document.getElementById('main-menu-screen');
    const isOnMainMenu = Boolean(mainMenuEl && !mainMenuEl.classList.contains('hidden'));
    if (isSub) {
      footerEl.classList.remove('hidden');
      if (resumeMatchBtn) resumeMatchBtn.classList.add('hidden');
      if (titleBtn) titleBtn.classList.add('hidden');
      if (footerBackBtn) footerBackBtn.classList.remove('hidden');
    } else {
      footerEl.classList.toggle('hidden', isOnMainMenu && !isMatchPauseMenu);
      if (resumeMatchBtn) resumeMatchBtn.classList.toggle('hidden', !isMatchPauseMenu);
      if (titleBtn) titleBtn.classList.toggle('hidden', isOnMainMenu);
      if (footerBackBtn) footerBackBtn.classList.add('hidden');
    }
  }
  if (!isSub || panelKey === 'settings') {
    const resetBar = document.getElementById('settings-reset-confirm-bar');
    if (resetBar) resetBar.classList.add('hidden');
    updateSettingsNavSummaries();
  }
  if (bodyEl) bodyEl.scrollTop = 0;
}

function openSettingsModal() {
  loadSettingsFromStorage();
  // 試合観戦中にメニューを開いた場合は自動一時停止（閉じたときに自動再開）
  const matchModalEl = document.getElementById('match-event-modal');
  const pitchPhaseEl = document.getElementById('match-phase-pitch');
  const isInLiveMatch = Boolean(
    matchModalEl && !matchModalEl.classList.contains('hidden')
    && pitchPhaseEl && !pitchPhaseEl.classList.contains('hidden')
  );
  if (isInLiveMatch && typeof isSimPitchPlaybackPaused === 'function' && typeof setSimPitchPlaybackPaused === 'function') {
    if (!isSimPitchPlaybackPaused()) {
      if (setSimPitchPlaybackPaused(true)) {
        window._matchPausedBySettingsMenu = true;
      }
    }
  }
  const overlay = document.getElementById('settings-modal-overlay');
  if (overlay) {
    overlay.classList.remove('is-modal-nav-silent', 'is-modal-behind', 'is-bottomsheet-settled', 'is-bottomsheet-settling');
    overlay.classList.toggle('is-match-pause-menu', isInLiveMatch);
  }
  const soundCheck = document.getElementById('setting-sound-enabled');
  const soundLabel = document.getElementById('setting-sound-enabled-label');
  const bgmInput = document.getElementById('setting-bgm-volume');
  const bgmVal = document.getElementById('setting-bgm-volume-val');
  const seInput = document.getElementById('setting-se-volume');
  const seVal = document.getElementById('setting-se-volume-val');
  const autoHtCheck = document.getElementById('setting-auto-halftime');
  const autoHtLabel = document.getElementById('setting-auto-halftime-label');
  const soundEnabled = appSettings.soundEnabled !== false;
  if (soundCheck) soundCheck.checked = soundEnabled;
  if (soundLabel) soundLabel.textContent = soundEnabled ? 'ON' : 'OFF';
  syncSoundVolumeRowsDisabled(soundEnabled);
  const bgmVolVal = typeof appSettings.bgmVolume === 'number' ? appSettings.bgmVolume : 60;
  if (bgmInput) bgmInput.value = bgmVolVal;
  if (bgmVal) bgmVal.textContent = `${bgmVolVal}%`;
  const seVolVal = typeof appSettings.seVolume === 'number' ? appSettings.seVolume : 80;
  if (seInput) seInput.value = seVolVal;
  if (seVal) seVal.textContent = `${seVolVal}%`;
  if (autoHtCheck) autoHtCheck.checked = Boolean(appSettings.autoHalftimeResume);
  if (autoHtLabel) autoHtLabel.textContent = appSettings.autoHalftimeResume ? 'ON' : 'OFF';
  const cinematicSelect = document.getElementById('setting-cinematic-mode');
  if (cinematicSelect) cinematicSelect.value = appSettings.cinematicMode || 'all';
  const cinematicSeg = document.getElementById('setting-cinematic-mode-seg');
  if (cinematicSeg) {
    const curMode = appSettings.cinematicMode || 'all';
    cinematicSeg.querySelectorAll('.settings-seg-btn').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.cinematicVal === curMode);
    });
  }
  const pressConfCheck = document.getElementById('setting-press-conference');
  const pressConfLabel = document.getElementById('setting-press-conference-label');
  const pressEnabled = appSettings.pressConferenceEnabled !== false;
  if (pressConfCheck) pressConfCheck.checked = pressEnabled;
  if (pressConfLabel) pressConfLabel.textContent = pressEnabled ? 'ON' : 'OFF';
  const stadium3dCheck = document.getElementById('setting-stadium-3d');
  const stadium3dLabel = document.getElementById('setting-stadium-3d-label');
  const stadium3dEnabled = appSettings.stadium3dEnabled !== false;
  if (stadium3dCheck) stadium3dCheck.checked = stadium3dEnabled;
  if (stadium3dLabel) stadium3dLabel.textContent = stadium3dEnabled ? 'ON' : 'OFF';
  const qualityMode = (appSettings.stadium3dQuality === 'low' || appSettings.stadium3dQuality === 'standard' || appSettings.stadium3dQuality === 'high') ? appSettings.stadium3dQuality : 'high';
  const qualitySelect = document.getElementById('setting-stadium-3d-quality');
  const qualitySeg = document.getElementById('setting-stadium-3d-quality-seg');
  const qualityRow = document.getElementById('setting-stadium-3d-quality-row');
  if (qualitySelect) {
    qualitySelect.value = qualityMode;
    qualitySelect.disabled = !stadium3dEnabled;
  }
  if (qualityRow) qualityRow.classList.toggle('is-disabled', !stadium3dEnabled);
  if (qualitySeg) {
    qualitySeg.querySelectorAll('.settings-seg-btn').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.qualityVal === qualityMode);
      btn.disabled = !stadium3dEnabled;
    });
  }
  const camMode = (appSettings.matchCameraMode === 'vip' || appSettings.matchCameraMode === 'bench' || appSettings.matchCameraMode === 'goal')
    ? appSettings.matchCameraMode
    : 'tv';
  const camSelect = document.getElementById('setting-match-camera-mode');
  const camSeg = document.getElementById('setting-match-camera-mode-seg');
  const camRow = document.getElementById('setting-match-camera-mode-row');
  if (camSelect) {
    camSelect.value = camMode;
    camSelect.disabled = !stadium3dEnabled;
  }
  if (camRow) camRow.classList.toggle('is-disabled', !stadium3dEnabled);
  if (camSeg) {
    camSeg.querySelectorAll('.settings-seg-btn').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.camModeVal === camMode);
      btn.disabled = !stadium3dEnabled;
    });
  }
  const mainMenuEl = document.getElementById('main-menu-screen');
  const isOnMainMenu = Boolean(mainMenuEl && !mainMenuEl.classList.contains('hidden'));
  const titleReturnRow = overlay ? overlay.querySelector('.settings-title-return-row') : null;
  if (titleReturnRow) {
    titleReturnRow.classList.toggle('hidden', isOnMainMenu);
  }
  const summaryEl = document.getElementById('settings-mobile-header-summary');
  if (summaryEl) {
    if (isOnMainMenu || isInLiveMatch) {
      summaryEl.classList.add('hidden');
      summaryEl.innerHTML = '';
    } else {
      const esc = (s) => (typeof escapeCommHtml === 'function')
        ? escapeCommHtml(s)
        : String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
      const clubEl = document.getElementById('header-club-name');
      const clubHtml = clubEl ? clubEl.innerHTML : '';
      const gmName = document.getElementById('header-gm-name')?.textContent || '';
      const leagueLabel = document.querySelector('.status-header .game-label')?.textContent || '';
      const finBadgeEl = document.getElementById('header-finance-badge');
      const finText = finBadgeEl?.textContent || '';
      const finStatusCls = finBadgeEl
        ? Array.from(finBadgeEl.classList).find(c => c.startsWith('status-')) || 'status-healthy'
        : 'status-healthy';
      const targetRank = document.getElementById('header-target-rank')?.textContent || '';
      const season = document.getElementById('header-season')?.textContent || '';
      const curDate = document.getElementById('header-date')?.textContent || '';
      const matchweek = document.getElementById('header-matchweek')?.textContent || '';
      const fundsEl = document.getElementById('header-funds');
      const fundsText = fundsEl?.textContent || '';
      const fundsCls = fundsEl && fundsEl.classList.contains('text-danger') ? 'text-danger' : 'accent-gold';
      const safeBudget = document.getElementById('header-safe-budget')?.textContent || '';
      const safeEl = document.getElementById('header-safe-budget');
      const safeCls = safeEl && safeEl.classList.contains('is-danger')
        ? 'text-danger'
        : (safeEl && safeEl.classList.contains('is-tight') ? 'accent-gold' : 'text-muted');
      const payroll = document.getElementById('header-payroll')?.textContent || '';
      const squad = document.getElementById('header-squad-size')?.textContent || '';
      const supporters = document.getElementById('header-supporters')?.textContent || '';
      const finColorCls = finStatusCls === 'status-healthy'
        ? 'accent-green'
        : (finStatusCls === 'status-danger' || finStatusCls === 'status-critical' ? 'text-danger' : 'accent-gold');

      const gmBgShort = (typeof gameState !== 'undefined' && gameState.gmProfile && typeof getGmBackgroundDef === 'function')
        ? getGmBackgroundDef(gameState.gmProfile.backgroundId).shortTitle
        : '';

      summaryEl.innerHTML = `
        <div class="settings-mh-compact">
          <div class="settings-mh-club-row">
            <div class="settings-mh-club">${clubHtml}</div>
            <span class="settings-mh-season mono">${esc(season)}${matchweek ? `<span class="settings-nav-sep" aria-hidden="true">・</span>${esc(matchweek)}` : ''}</span>
          </div>
          <div class="settings-mh-sub-row mono">
            <span class="settings-mh-league">${esc(leagueLabel)}</span>
            <span class="settings-mh-fin ${finColorCls}">${esc(finText)}</span>
            <span class="settings-mh-target">${esc(targetRank)}</span>
            <span class="settings-mh-gm">GM: <strong>${esc(gmName)}</strong>${gmBgShort ? ` (${esc(gmBgShort)})` : ''}</span>
          </div>
        </div>
      `;
      summaryEl.classList.remove('hidden');
    }
  }
  if (overlay) {
    if (!overlay._hasOverlayListener) {
      overlay._hasOverlayListener = true;
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) {
          saveSettingsToStorage();
          if (activeSettingsPanelKey) {
            setSettingsModalPanel(getParentSettingsPanelKey(activeSettingsPanelKey));
          } else {
            closeSettingsModal();
          }
        }
      });
      overlay.querySelectorAll('[data-settings-nav]').forEach(btn => {
        btn.addEventListener('click', () => {
          const targetPanel = btn.dataset.settingsNav;
          if (targetPanel) setSettingsModalPanel(targetPanel);
        });
      });
      const backBtn = document.getElementById('btn-settings-back');
      if (backBtn) {
        backBtn.addEventListener('click', () => {
          setSettingsModalPanel(getParentSettingsPanelKey(activeSettingsPanelKey));
        });
      }
      const footerBackBtn = document.getElementById('btn-settings-footer-back');
      if (footerBackBtn) {
        footerBackBtn.addEventListener('click', () => {
          setSettingsModalPanel(getParentSettingsPanelKey(activeSettingsPanelKey));
        });
      }
      document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        const ov = document.getElementById('settings-modal-overlay');
        if (!ov || ov.classList.contains('hidden') || ov.classList.contains('is-modal-behind')) return;
        if (activeSettingsPanelKey) {
          e.preventDefault();
          e.stopPropagation();
          setSettingsModalPanel(getParentSettingsPanelKey(activeSettingsPanelKey));
        }
      }, true);
    }
    setSettingsModalPanel(null);
    updateSettingsNavSummaries();
    const bodyEl = overlay.querySelector('.settings-modal-body');
    overlay.classList.remove('hidden');
    if (bodyEl) bodyEl.scrollTop = 0;
    setBodyModalLock(true);
  }
}

function closeSettingsModal(options = {}) {
  const overlay = document.getElementById('settings-modal-overlay');
  if (overlay) {
    overlay.classList.add('hidden');
    overlay.classList.remove('is-modal-behind', 'is-modal-nav-silent', 'is-match-pause-menu');
  }
  setSettingsModalPanel(null);
  const resetBar = document.getElementById('settings-reset-confirm-bar');
  if (resetBar) resetBar.classList.add('hidden');

  const matchModalEl = document.getElementById('match-event-modal');
  const isMatchOpen = Boolean(matchModalEl && !matchModalEl.classList.contains('hidden'));
  if (!options.skipMatchResume && window._matchPausedBySettingsMenu) {
    window._matchPausedBySettingsMenu = false;
    const pitchPhaseEl = document.getElementById('match-phase-pitch');
    if (isMatchOpen && pitchPhaseEl && !pitchPhaseEl.classList.contains('hidden') && typeof setSimPitchPlaybackPaused === 'function') {
      setSimPitchPlaybackPaused(false);
    }
  }
  setBodyModalLock(isMatchOpen);
}

function initMainMenuAndModals() {
  loadSettingsFromStorage();
  hydrateSaveFromIndexedDBAsync();

  const btnContinue = document.getElementById('btn-menu-continue');
  if (btnContinue) {
    btnContinue.addEventListener('click', () => {
      if (btnContinue.disabled) return;
      showMainMenuSubpanel('continue');
    });
  }

  const btnNewCareer = document.getElementById('btn-menu-new-career');
  if (btnNewCareer) {
    btnNewCareer.addEventListener('click', () => {
      showMainMenuSubpanel('new');
    });
  }

  const btnRecords = document.getElementById('btn-menu-records');
  if (btnRecords) {
    btnRecords.addEventListener('click', () => {
      showMainMenuSubpanel('records');
    });
  }

  const btnMenuBack = document.getElementById('btn-menu-sub-back');
  if (btnMenuBack) {
    btnMenuBack.addEventListener('click', showMainMenuRoot);
  }

  const subpanelBody = document.getElementById('main-menu-subpanel-body');
  if (subpanelBody && !subpanelBody._boundInlineSlotHandlers) {
    subpanelBody._boundInlineSlotHandlers = true;
    subpanelBody.addEventListener('click', async (e) => {
      const loadBtn = e.target.closest('[data-slot-load]');
      if (loadBtn) {
        const sid = normalizeSaveSlotId(loadBtn.dataset.slotLoad);
        if (typeof stopAdvancingCalendar === 'function') stopAdvancingCalendar();
        if (typeof clearDeferredDaySlideModals === 'function') clearDeferredDaySlideModals();
        if (typeof gmModalQueue !== 'undefined' && Array.isArray(gmModalQueue)) gmModalQueue.length = 0;
        cleanupActiveUiResourcesForSlotChange();
        if (loadGameFromStorage(sid)) {
          if (typeof hideMainMenuScreen === 'function') hideMainMenuScreen();
          if (typeof switchTab === 'function') switchTab(gameState.activeTab || 'office');
          if (typeof renderAll === 'function') renderAll();
          updateContinueButtonUI();
        }
        return;
      }
      const newBtn = e.target.closest('[data-slot-new]');
      if (newBtn) {
        const sid = normalizeSaveSlotId(newBtn.dataset.slotNew);
        const existing = getSavedGameSummary(sid);
        if (existing) {
          const ok = await showAppConfirm(`スロット${sid}（${existing.clubName}）を上書きして新しく始めますか？`, { okText: '上書きする', danger: true });
          if (!ok) return;
        }
        window._pendingNewCareerSlot = sid;
        if (typeof openIntroModal === 'function') openIntroModal(true);
      }
    });
  }

  const btnClubEditor = document.getElementById('btn-menu-club-editor');
  if (btnClubEditor) {
    btnClubEditor.addEventListener('click', () => {
      const ownsOwners = typeof AppMonetization !== 'undefined' && AppMonetization && typeof AppMonetization.hasOwnersPack === 'function' && AppMonetization.hasOwnersPack();
      if (!ownsOwners) {
        if (typeof AppMonetization !== 'undefined' && AppMonetization && typeof AppMonetization.openShopModal === 'function') {
          AppMonetization.openShopModal();
        }
        return;
      }
      if (typeof openGlobalClubEditorModal === 'function') {
        openGlobalClubEditorModal({ fromTitle: true });
      }
    });
  }

  const btnSettings = document.getElementById('btn-menu-settings');
  if (btnSettings) {
    btnSettings.addEventListener('click', openSettingsModal);
  }

  const btnHeaderSettings = document.getElementById('btn-header-settings');
  if (btnHeaderSettings) {
    btnHeaderSettings.addEventListener('click', openSettingsModal);
  }

  const btnReturnTitle = document.getElementById('btn-return-title');
  const handleReturnToTitle = async () => {
    const matchModalEl = document.getElementById('match-event-modal');
    const isMatchOpen = Boolean(matchModalEl && !matchModalEl.classList.contains('hidden'));
    const msg = isMatchOpen
      ? '試合観戦を中断してタイトル画面へ戻りますか？（試合前の進行状況が保存されています）'
      : '現在の進行状況を自動保存してタイトル画面へ戻りますか？';
    const ok = await showAppConfirm(msg, { okText: '戻る' });
    if (!ok) return;
    saveSettingsToStorage();
    window._matchPausedBySettingsMenu = false;
    closeSettingsModal({ skipMatchResume: true });
    if (isMatchOpen) {
      if (typeof stopSimPitchPlayback === 'function') stopSimPitchPlayback();
      if (typeof clearMatchLiveTimers === 'function') clearMatchLiveTimers();
      if (typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer && typeof Stadium3DViewer.unmount === 'function') {
        Stadium3DViewer.unmount();
      }
      matchModalEl.classList.add('hidden');
      if (typeof matchLiveState !== 'undefined' && matchLiveState) {
        matchLiveState.status = 'IDLE';
        matchLiveState.onComplete = null;
      }
      if (typeof gameState !== 'undefined' && gameState) {
        gameState.isSimulating = false;
      }
      setBodyModalLock(false);
    } else {
      saveGameToStorage(true);
    }
    showMainMenuScreen();
  };
  if (btnReturnTitle) {
    btnReturnTitle.addEventListener('click', handleReturnToTitle);
  }
  const btnSettingsReturn = document.getElementById('btn-settings-return-title');
  if (btnSettingsReturn) {
    btnSettingsReturn.addEventListener('click', handleReturnToTitle);
  }
  const btnSettingsResumeMatch = document.getElementById('btn-settings-resume-match');
  if (btnSettingsResumeMatch) {
    btnSettingsResumeMatch.addEventListener('click', () => {
      saveSettingsToStorage();
      closeSettingsModal();
    });
  }

  // Records modal close
  const btnCloseRec = document.getElementById('btn-close-records-modal');
  const btnCloseRecFooter = document.getElementById('btn-close-records-footer');
  if (btnCloseRec) btnCloseRec.addEventListener('click', closeRecordsModal);
  if (btnCloseRecFooter) btnCloseRecFooter.addEventListener('click', closeRecordsModal);
  const recOverlayEl = document.getElementById('records-modal-overlay');
  if (recOverlayEl) {
    recOverlayEl.addEventListener('click', (e) => {
      if (e.target === recOverlayEl) closeRecordsModal();
    });
  }

  // Settings modal controls
  const soundCheck = document.getElementById('setting-sound-enabled');
  const soundLabel = document.getElementById('setting-sound-enabled-label');
  if (soundCheck) {
    soundCheck.addEventListener('change', (e) => {
      appSettings.soundEnabled = !!e.target.checked;
      if (soundLabel) soundLabel.textContent = appSettings.soundEnabled ? 'ON' : 'OFF';
      syncSoundVolumeRowsDisabled(appSettings.soundEnabled);
      if (appSettings.soundEnabled && typeof SoundEngine !== 'undefined' && SoundEngine) {
        SoundEngine.unlock();
      }
      saveSettingsToStorage();
    });
  }

  const volumeBindings = [
    { inputId: 'setting-bgm-volume', settingKey: 'bgmVolume', labelId: 'setting-bgm-volume-val' },
    { inputId: 'setting-se-volume', settingKey: 'seVolume', labelId: 'setting-se-volume-val' }
  ];
  volumeBindings.forEach(({ inputId, settingKey, labelId }) => {
    const inputEl = document.getElementById(inputId);
    const labelEl = document.getElementById(labelId);
    if (!inputEl) return;
    const handleVolumeUpdate = (e) => {
      const val = parseInt(e.target.value, 10);
      appSettings[settingKey] = Number.isNaN(val) ? 0 : Math.max(0, Math.min(100, val));
      if (labelEl) labelEl.textContent = `${appSettings[settingKey]}%`;
      if (typeof SoundEngine !== 'undefined' && SoundEngine) {
        SoundEngine.unlock();
      }
      saveSettingsToStorage();
    };
    inputEl.addEventListener('input', handleVolumeUpdate);
    inputEl.addEventListener('change', handleVolumeUpdate);
  });

  const btnTestSound = document.getElementById('btn-test-sound-se');
  if (btnTestSound) {
    btnTestSound.addEventListener('click', () => {
      if (typeof SoundEngine !== 'undefined' && SoundEngine) {
        SoundEngine.unlock();
        SoundEngine.playSfx('ui_tap', { allowDuringSkip: true, cooldownMs: 0 });
      }
    });
  }

  const autoHtCheck = document.getElementById('setting-auto-halftime');
  const autoHtLabel = document.getElementById('setting-auto-halftime-label');
  if (autoHtCheck) {
    autoHtCheck.addEventListener('change', (e) => {
      appSettings.autoHalftimeResume = !!e.target.checked;
      if (autoHtLabel) autoHtLabel.textContent = appSettings.autoHalftimeResume ? 'ON' : 'OFF';
      saveSettingsToStorage();
    });
  }

  const cinematicSelect = document.getElementById('setting-cinematic-mode');
  if (cinematicSelect) {
    cinematicSelect.addEventListener('change', (e) => {
      const val = e.target.value;
      appSettings.cinematicMode = (val === 'major' || val === 'off') ? val : 'all';
      const cinematicSeg = document.getElementById('setting-cinematic-mode-seg');
      if (cinematicSeg) {
        cinematicSeg.querySelectorAll('.settings-seg-btn').forEach(btn => {
          btn.classList.toggle('is-active', btn.dataset.cinematicVal === appSettings.cinematicMode);
        });
      }
      saveSettingsToStorage();
    });
  }
  const cinematicSeg = document.getElementById('setting-cinematic-mode-seg');
  if (cinematicSeg) {
    cinematicSeg.querySelectorAll('.settings-seg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.cinematicVal;
        appSettings.cinematicMode = (val === 'major' || val === 'off') ? val : 'all';
        if (cinematicSelect) cinematicSelect.value = appSettings.cinematicMode;
        cinematicSeg.querySelectorAll('.settings-seg-btn').forEach(b => b.classList.toggle('is-active', b === btn));
        saveSettingsToStorage();
      });
    });
  }

  const pressConfCheck = document.getElementById('setting-press-conference');
  const pressConfLabel = document.getElementById('setting-press-conference-label');
  if (pressConfCheck) {
    pressConfCheck.addEventListener('change', (e) => {
      appSettings.pressConferenceEnabled = !!e.target.checked;
      if (pressConfLabel) pressConfLabel.textContent = appSettings.pressConferenceEnabled ? 'ON' : 'OFF';
      saveSettingsToStorage();
    });
  }

  const syncStadium3dQualityRowDisabled = (enabled) => {
    const qualityRow = document.getElementById('setting-stadium-3d-quality-row');
    const qualitySelect = document.getElementById('setting-stadium-3d-quality');
    const qualitySeg = document.getElementById('setting-stadium-3d-quality-seg');
    if (qualityRow) qualityRow.classList.toggle('is-disabled', !enabled);
    if (qualitySelect) qualitySelect.disabled = !enabled;
    if (qualitySeg) {
      qualitySeg.querySelectorAll('.settings-seg-btn').forEach(btn => {
        btn.disabled = !enabled;
      });
    }
    const camRow = document.getElementById('setting-match-camera-mode-row');
    const camSelect = document.getElementById('setting-match-camera-mode');
    const camSeg = document.getElementById('setting-match-camera-mode-seg');
    if (camRow) camRow.classList.toggle('is-disabled', !enabled);
    if (camSelect) camSelect.disabled = !enabled;
    if (camSeg) {
      camSeg.querySelectorAll('.settings-seg-btn').forEach(btn => {
        btn.disabled = !enabled;
      });
    }
  };
  const stadium3dCheck = document.getElementById('setting-stadium-3d');
  const stadium3dLabel = document.getElementById('setting-stadium-3d-label');
  if (stadium3dCheck) {
    stadium3dCheck.addEventListener('change', (e) => {
      appSettings.stadium3dEnabled = !!e.target.checked;
      if (stadium3dLabel) stadium3dLabel.textContent = appSettings.stadium3dEnabled ? 'ON' : 'OFF';
      syncStadium3dQualityRowDisabled(appSettings.stadium3dEnabled);
      saveSettingsToStorage();
      if (!appSettings.stadium3dEnabled && typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer) {
        Stadium3DViewer.unmount();
      }
      if (typeof renderCommercialManagementPanel === 'function') {
        renderCommercialManagementPanel();
      }
    });
  }
  const applyStadium3dQuality = (val) => {
    const nextVal = (val === 'low' || val === 'standard' || val === 'high') ? val : 'high';
    appSettings.stadium3dQuality = nextVal;
    const qualitySelect = document.getElementById('setting-stadium-3d-quality');
    const qualitySeg = document.getElementById('setting-stadium-3d-quality-seg');
    if (qualitySelect) qualitySelect.value = nextVal;
    if (qualitySeg) {
      qualitySeg.querySelectorAll('.settings-seg-btn').forEach(b => {
        b.classList.toggle('is-active', b.dataset.qualityVal === nextVal);
      });
    }
    saveSettingsToStorage();
    if (typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer && typeof Stadium3DViewer.setQualityMode === 'function') {
      Stadium3DViewer.setQualityMode(nextVal);
    }
  };
  const stadium3dQualitySelect = document.getElementById('setting-stadium-3d-quality');
  if (stadium3dQualitySelect) {
    stadium3dQualitySelect.addEventListener('change', (e) => applyStadium3dQuality(e.target.value));
  }
  const stadium3dQualitySeg = document.getElementById('setting-stadium-3d-quality-seg');
  if (stadium3dQualitySeg) {
    stadium3dQualitySeg.querySelectorAll('.settings-seg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        applyStadium3dQuality(btn.dataset.qualityVal);
      });
    });
  }
  const applyMatchCameraMode = (val) => {
    const nextVal = (val === 'vip' || val === 'bench' || val === 'goal') ? val : 'tv';
    appSettings.matchCameraMode = nextVal;
    const camSelect = document.getElementById('setting-match-camera-mode');
    const camSeg = document.getElementById('setting-match-camera-mode-seg');
    if (camSelect) camSelect.value = nextVal;
    if (camSeg) {
      camSeg.querySelectorAll('.settings-seg-btn').forEach(b => {
        b.classList.toggle('is-active', b.dataset.camModeVal === nextVal);
      });
    }
    saveSettingsToStorage();
    if (typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer && typeof Stadium3DViewer.setMatchCameraMode === 'function') {
      Stadium3DViewer.setMatchCameraMode(nextVal, false);
    }
  };
  const matchCamSelect = document.getElementById('setting-match-camera-mode');
  if (matchCamSelect) {
    matchCamSelect.addEventListener('change', (e) => applyMatchCameraMode(e.target.value));
  }
  const matchCamSeg = document.getElementById('setting-match-camera-mode-seg');
  if (matchCamSeg) {
    matchCamSeg.querySelectorAll('.settings-seg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        applyMatchCameraMode(btn.dataset.camModeVal);
      });
    });
  }

  ['offers', 'injury', 'board', 'deadline'].forEach((key) => {
    const chk = document.getElementById(`setting-skip-stop-${key}`);
    const lbl = document.getElementById(`setting-skip-stop-${key}-label`);
    if (!chk) return;
    chk.addEventListener('change', (e) => {
      if (!appSettings.skipStop || typeof appSettings.skipStop !== 'object') {
        appSettings.skipStop = { offers: true, injury: true, board: true, deadline: true };
      }
      const checked = !!e.target.checked;
      appSettings.skipStop[key] = checked;
      if (lbl) lbl.textContent = checked ? 'ON' : 'OFF';
      saveSettingsToStorage();
    });
  });

  const btnExportSave = document.getElementById('btn-export-save-data');
  if (btnExportSave) {
    btnExportSave.addEventListener('click', () => {
      exportAllSaveDataAsJson();
    });
  }

  const btnImportSave = document.getElementById('btn-import-save-data');
  const inputImportSave = document.getElementById('input-import-save-file');
  if (btnImportSave && inputImportSave) {
    btnImportSave.addEventListener('click', () => {
      inputImportSave.value = '';
      inputImportSave.click();
    });
    inputImportSave.addEventListener('change', async (e) => {
      const file = e.target && e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        await importAllSaveDataFromJson(text);
      } catch (err) {
        await showAppAlert('バックアップファイルの読み込みに失敗しました。', { title: '読み込みエラー' });
      } finally {
        inputImportSave.value = '';
      }
    });
  }

  const btnResetAll = document.getElementById('btn-reset-all-data');
  const resetConfirmBar = document.getElementById('settings-reset-confirm-bar');
  const btnCancelReset = document.getElementById('btn-cancel-reset-all-data');
  const btnConfirmReset = document.getElementById('btn-confirm-reset-all-data');
  const executeResetAllData = () => {
    try {
      for (let sid = 1; sid <= 10; sid++) {
        localStorage.removeItem(getSlotStorageKey(sid));
      }
      localStorage.removeItem(ACTIVE_SLOT_STORAGE_KEY);
      localStorage.removeItem(RECORDS_STORAGE_KEY);
    } catch (e) {}
    deleteSaveFromIndexedDB('all');
    if (typeof stopAdvancingCalendar === 'function') stopAdvancingCalendar();
    if (typeof clearDeferredDaySlideModals === 'function') clearDeferredDaySlideModals();
    if (typeof gmModalQueue !== 'undefined' && Array.isArray(gmModalQueue)) gmModalQueue.length = 0;
    cleanupActiveUiResourcesForSlotChange();
    autoSaveDirty = false;
    __idbCachedSave = null;
    Object.keys(__idbCachedSavesBySlot).forEach(k => delete __idbCachedSavesBySlot[k]);
    if (typeof resetGameStateForLoad === 'function') resetGameStateForLoad();
    updateContinueButtonUI();
    closeSettingsModal();
    if (typeof showMainMenuScreen === 'function') showMainMenuScreen();
  };
  if (btnResetAll) {
    btnResetAll.addEventListener('click', async () => {
      if (resetConfirmBar) {
        resetConfirmBar.classList.toggle('hidden');
        if (!resetConfirmBar.classList.contains('hidden')) {
          resetConfirmBar.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        return;
      }
      const ok = await showAppConfirm('保存されている進行データと殿堂記録をすべて消去しますか？', { okText: '消去する', danger: true });
      if (ok) executeResetAllData();
    });
  }
  if (btnCancelReset && resetConfirmBar) {
    btnCancelReset.addEventListener('click', () => {
      resetConfirmBar.classList.add('hidden');
    });
  }
  if (btnConfirmReset) {
    btnConfirmReset.addEventListener('click', () => {
      if (resetConfirmBar) resetConfirmBar.classList.add('hidden');
      executeResetAllData();
    });
  }

  const btnCloseSet = document.getElementById('btn-close-settings-modal');
  const btnCloseSetFooter = document.getElementById('btn-close-settings-footer');
  if (btnCloseSet) {
    btnCloseSet.addEventListener('click', () => {
      saveSettingsToStorage();
      closeSettingsModal();
    });
  }
  if (btnCloseSetFooter) btnCloseSetFooter.addEventListener('click', () => { saveSettingsToStorage(); closeSettingsModal(); });
}

const SAVE_BACKUP_APP_ID = 'my-football-gm';
const SAVE_BACKUP_FORMAT_VERSION = 1;

function isValidSaveSlotPayload(payload) {
  return Boolean(payload && typeof payload === 'object' && payload.state && Array.isArray(payload.state.clubs));
}

function readLocalSlotPayloadSafe(slotId) {
  try {
    const raw = localStorage.getItem(getSlotStorageKey(slotId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return isValidSaveSlotPayload(parsed) ? parsed : null;
  } catch (e) {
    return null;
  }
}

async function buildSaveBackupPayload() {
  if (typeof flushPendingAutoSave === 'function') {
    try { flushPendingAutoSave(); } catch (e) {}
  }

  const slots = {};
  for (let sid = 1; sid <= 10; sid++) {
    let idbData = null;
    try {
      idbData = await readSaveFromIndexedDB(sid);
    } catch (e) {
      idbData = null;
    }
    const localData = readLocalSlotPayloadSafe(sid);
    const idbValid = isValidSaveSlotPayload(idbData);
    const localValid = isValidSaveSlotPayload(localData);
    if (idbValid && localValid) {
      slots[String(sid)] = (localData.savedAt || 0) >= (idbData.savedAt || 0) ? localData : idbData;
    } else if (idbValid) {
      slots[String(sid)] = idbData;
    } else if (localValid) {
      slots[String(sid)] = localData;
    } else {
      slots[String(sid)] = null;
    }
  }

  let records = null;
  try {
    const rawRec = localStorage.getItem(RECORDS_STORAGE_KEY);
    if (rawRec) records = JSON.parse(rawRec);
  } catch (e) {}

  let settings = null;
  try {
    const rawSet = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (rawSet) settings = JSON.parse(rawSet);
  } catch (e) {}

  let globalClubOverrides = null;
  try {
    const ovMap = loadGlobalClubOverrides();
    if (ovMap && Object.keys(ovMap).length > 0) globalClubOverrides = ovMap;
  } catch (e) {}

  return {
    app: SAVE_BACKUP_APP_ID,
    formatVersion: SAVE_BACKUP_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    activeSlot: getActiveSaveSlot(),
    slots,
    records,
    settings,
    globalClubOverrides
  };
}

function formatBackupFilename(dateObj = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  const y = dateObj.getFullYear();
  const m = pad(dateObj.getMonth() + 1);
  const d = pad(dateObj.getDate());
  const hh = pad(dateObj.getHours());
  const mm = pad(dateObj.getMinutes());
  return `football_gm_backup_${y}${m}${d}_${hh}${mm}.json`;
}

async function exportAllSaveDataAsJson() {
  try {
    const backup = await buildSaveBackupPayload();
    const hasAnySlot = Object.values(backup.slots).some(isValidSaveSlotPayload);
    const hasGlobalClubs = Boolean(backup.globalClubOverrides && Object.keys(backup.globalClubOverrides).length > 0);
    if (!hasAnySlot && !backup.records && !hasGlobalClubs) {
      await showAppAlert('書き出すセーブデータが見つかりません。', { title: 'データ書き出し' });
      return false;
    }

    const jsonText = JSON.stringify(backup);
    const filename = formatBackupFilename();

    // Capacitor ネイティブ環境では Filesystem + iOS Share シートを最優先利用
    if (typeof AppNative !== 'undefined' && AppNative && typeof AppNative.shareJsonBackupFile === 'function' && AppNative.isNativePlatform()) {
      const sharedNative = await AppNative.shareJsonBackupFile(filename, jsonText, 'サッカークラブ経営日誌 バックアップ');
      if (sharedNative) return true;
    }

    const blob = new Blob([jsonText], { type: 'application/json' });

    // iOS Safari / WKWebView 等でファイル共有シートに対応している場合は優先利用
    const isTouchMobile = typeof navigator !== 'undefined' && (
      /iPad|iPhone|iPod/.test(navigator.userAgent || '')
      || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    );
    if (isTouchMobile && typeof File === 'function' && typeof navigator.canShare === 'function' && typeof navigator.share === 'function') {
      try {
        const shareFile = new File([blob], filename, { type: 'application/json' });
        if (navigator.canShare({ files: [shareFile] })) {
          await navigator.share({ files: [shareFile], title: 'サッカークラブ経営日誌 バックアップ' });
          return true;
        }
      } catch (shareErr) {
        if (shareErr && shareErr.name === 'AbortError') return false;
      }
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => {
      try { URL.revokeObjectURL(url); } catch (e) {}
    }, 1000);
    return true;
  } catch (err) {
    await showAppAlert('セーブデータの書き出しに失敗しました。', { title: '書き出しエラー' });
    return false;
  }
}

function parseSaveBackupJson(jsonText) {
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch (e) {
    return { ok: false, error: 'JSON形式が正しくありません。' };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'バックアップデータの形式が不正です。' };
  }
  if (parsed.app && parsed.app !== SAVE_BACKUP_APP_ID) {
    return { ok: false, error: '別のアプリのバックアップファイルです。' };
  }
  if (!parsed.slots || typeof parsed.slots !== 'object') {
    return { ok: false, error: 'セーブスロット情報が見つかりません。' };
  }
  const normalizedSlots = {};
  let validCount = 0;
  for (let sid = 1; sid <= 10; sid++) {
    const candidate = parsed.slots[String(sid)];
    if (isValidSaveSlotPayload(candidate)) {
      normalizedSlots[sid] = candidate;
      validCount++;
    } else {
      normalizedSlots[sid] = null;
    }
  }
  const hasGlobalOverrides = Boolean(parsed.globalClubOverrides && typeof parsed.globalClubOverrides === 'object' && !Array.isArray(parsed.globalClubOverrides) && Object.keys(parsed.globalClubOverrides).length > 0);
  if (validCount === 0 && !parsed.records && !hasGlobalOverrides) {
    return { ok: false, error: '復元可能なセーブデータが含まれていません。' };
  }
  return {
    ok: true,
    activeSlot: normalizeSaveSlotId(parsed.activeSlot || 1),
    slots: normalizedSlots,
    validSlotCount: validCount,
    records: (parsed.records && typeof parsed.records === 'object') ? parsed.records : null,
    settings: (parsed.settings && typeof parsed.settings === 'object') ? parsed.settings : null,
    globalClubOverrides: hasGlobalOverrides ? parsed.globalClubOverrides : null
  };
}

async function importAllSaveDataFromJson(jsonText) {
  const parsed = parseSaveBackupJson(jsonText);
  if (!parsed.ok) {
    await showAppAlert(parsed.error, { title: '読み込みエラー' });
    return false;
  }

  const ok = await showAppConfirm(
    `バックアップから復元しますか？（セーブデータ ${parsed.validSlotCount}件）\n現在の保存データは上書きされます。`,
    { okText: '復元する', danger: true }
  );
  if (!ok) return false;

  try {
    await deleteSaveFromIndexedDB('all');
    for (let sid = 1; sid <= 10; sid++) {
      try { localStorage.removeItem(getSlotStorageKey(sid)); } catch (e) {}
      __idbCachedSavesBySlot[sid] = null;
    }
    __idbCachedSave = null;

    let restoredActive = parsed.activeSlot;
    if (!parsed.slots[restoredActive]) {
      for (let sid = 1; sid <= 10; sid++) {
        if (parsed.slots[sid]) {
          restoredActive = sid;
          break;
        }
      }
    }
    setActiveSaveSlot(restoredActive);

    for (let sid = 1; sid <= 10; sid++) {
      const slotData = parsed.slots[sid];
      if (!slotData) continue;
      const serialized = JSON.stringify(slotData);
      await writeSaveToIndexedDB(slotData, sid, serialized);
      if (sid === restoredActive) {
        try {
          localStorage.setItem(getSlotStorageKey(sid), serialized);
        } catch (e) {
          __localStorageQuotaExceeded = true;
        }
      }
    }

    if (parsed.records) {
      try { localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(parsed.records)); } catch (e) {}
    }
    if (parsed.settings) {
      try { localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(parsed.settings)); } catch (e) {}
      loadSettingsFromStorage();
    }
    if (parsed.globalClubOverrides) {
      saveGlobalClubOverrides(parsed.globalClubOverrides);
    }

    if (typeof stopAdvancingCalendar === 'function') stopAdvancingCalendar();
    if (typeof clearDeferredDaySlideModals === 'function') clearDeferredDaySlideModals();
    if (typeof gmModalQueue !== 'undefined' && Array.isArray(gmModalQueue)) gmModalQueue.length = 0;
    cleanupActiveUiResourcesForSlotChange();
    autoSaveDirty = false;
    if (typeof resetGameStateForLoad === 'function') resetGameStateForLoad();
    updateContinueButtonUI();
    closeSettingsModal();
    if (typeof showMainMenuScreen === 'function') showMainMenuScreen();
    await showAppAlert('バックアップの復元が完了しました。「続きから」で再開できます。', { title: '復元完了' });
    return true;
  } catch (err) {
    await showAppAlert('バックアップの復元中にエラーが発生しました。', { title: '読み込みエラー' });
    return false;
  }
}

/**
 * モバイルでのプルダウンリロード（Pull-to-refresh）防止および誤操作リロード防止
 * ※テーブルやカルーセル等の横スクロール・縦スクロール操作を絶対に阻害しない高精度判定
 */
function initReloadPrevention() {
  let touchStartX = 0;
  let touchStartY = 0;

  window.addEventListener('touchstart', (e) => {
    if (e.touches && e.touches.length === 1) {
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }
  }, { passive: true });

  window.addEventListener('touchmove', (e) => {
    if (!e.touches || e.touches.length !== 1) return;
    const touchCurrentX = e.touches[0].clientX;
    const touchCurrentY = e.touches[0].clientY;
    const deltaX = touchCurrentX - touchStartX;
    const deltaY = touchCurrentY - touchStartY;

    // 開いているモーダル内部、またはモバイル App Shell の独立スクロールビュー内では上端・下端ともブラウザ標準の自然バウンドを許可
    const inOpenModal = e.target && e.target.closest && (
      e.target.closest('.modal-card, .modal-body, .profile-modal-card, .profile-modal-body, .coach-modal-body, .manager-modal-body, .negotiation-modal-body') ||
      e.target.closest('.modal-overlay:not(.hidden)')
    );
    if (inOpenModal) {
      return;
    }
    const inMobileAppShellView = window.innerWidth <= 768
      && !document.body.classList.contains('main-menu-active')
      && e.target && e.target.closest && e.target.closest('.tab-view');
    if (inMobileAppShellView) {
      return;
    }

    // 作戦ボードタブは FotMob 風の通常縦スクロール構成のため、他タブと同じ標準のプルリロード防止のみを適用する

    // 横方向へのスワイプ（テーブルやカルーセルの横スクロール等）は基本ブロックしない
    if (Math.abs(deltaX) >= Math.abs(deltaY)) {
      // ただしテーブルが左端/右端に達した状態でさらに外側へ引っ張る操作は、
      // iOSのラバーバンド（バウンス）で固定列ごと表が横にずれるため遮断する
      const wrapper = e.target && e.target.closest ? e.target.closest('.table-wrapper') : null;
      if (wrapper && e.cancelable) {
        const maxScroll = wrapper.scrollWidth - wrapper.clientWidth;
        const atLeft = wrapper.scrollLeft <= 0;
        const atRight = wrapper.scrollLeft >= maxScroll - 1;
        if ((atLeft && deltaX > 0) || (atRight && deltaX < 0)) {
          e.preventDefault();
        }
      }
      return;
    }

    // 横スクロール可能なコンテナ（.table-wrapper や .pitch-bench-list など）内での操作は邪魔しない
    let target = e.target;
    while (target && target !== document.body && target !== document.documentElement) {
      if (target.classList && (target.classList.contains('table-wrapper') || target.classList.contains('pitch-bench-list'))) {
        return;
      }
      if (target.scrollWidth > target.clientWidth + 2) {
        const overflowX = window.getComputedStyle(target).overflowX;
        if (overflowX === 'auto' || overflowX === 'scroll') {
          return;
        }
      }
      target = target.parentElement;
    }

    // ページの最上部で真下方向へスワイプしようとした場合のみ（ブラウザのプルリフレッシュ挙動を遮断）
    const isAtTop = (window.scrollY <= 0 && document.documentElement.scrollTop <= 0);

    if (isAtTop && deltaY > 8) {
      // 内部スクロール要素（モーダルなど）が途中でスクロールされているか確認
      let scrollTarget = e.target;
      let hasScrolledInternalElement = false;
      while (scrollTarget && scrollTarget !== document.body && scrollTarget !== document.documentElement) {
        if (scrollTarget.scrollHeight > scrollTarget.clientHeight) {
          const overflowY = window.getComputedStyle(scrollTarget).overflowY;
          if ((overflowY === 'auto' || overflowY === 'scroll') && scrollTarget.scrollTop > 0) {
            hasScrolledInternalElement = true;
            break;
          }
        }
        scrollTarget = scrollTarget.parentElement;
      }

      if (!hasScrolledInternalElement && e.cancelable) {
        e.preventDefault();
      }
    }
  }, { passive: false });

  // テーブルの横スクロール位置が範囲外（iOSバウンスによる負値等）になった場合は即座に端へ戻す
  document.addEventListener('scroll', (e) => {
    const el = e.target;
    if (!el || !el.classList || !el.classList.contains('table-wrapper')) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (el.scrollLeft < 0) {
      el.scrollLeft = 0;
    } else if (el.scrollLeft > maxScroll) {
      el.scrollLeft = maxScroll;
    }
  }, { passive: true, capture: true });

  // 作戦ボードタブも FotMob 風の通常縦スクロール構成のため、強制 scrollTo(0, 0) リセットは廃止

  // 誤リロード・誤離脱時の確認ダイアログ
  window.addEventListener('beforeunload', (e) => {
    e.preventDefault();
    e.returnValue = '';
    return '';
  });

  // リロードキーショートカット（F5, Ctrl+R, Cmd+R）のブロック
  window.addEventListener('keydown', (e) => {
    if (e.key === 'F5' || ((e.ctrlKey || e.metaKey) && (e.key === 'r' || e.key === 'R'))) {
      e.preventDefault();
    }
  });

  // モバイルでのダブルタップズーム防止（touchend / dblclick）
  let lastTouchEndTime = 0;
  document.addEventListener('touchend', (e) => {
    const now = Date.now();
    if (now - lastTouchEndTime <= 300) {
      const tag = e.target ? e.target.tagName : '';
      const isInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (!isInput && e.cancelable) {
        e.preventDefault();
        // 通常のボタン・リンク・クリック可能要素の連打タップは遮断せず発火
        const clickable = e.target.closest('button, a, .btn, [role="button"], input[type="button"], input[type="submit"]');
        if (clickable) {
          clickable.click();
        }
      }
    }
    lastTouchEndTime = now;
  }, { passive: false });

  // dblclick イベントのブラウザズーム抑止
  document.addEventListener('dblclick', (e) => {
    const tag = e.target ? e.target.tagName : '';
    if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
      if (e.cancelable) e.preventDefault();
    }
  }, { passive: false });

  // iOS Safari のピンチズームジェスチャー抑止（gesturestart / gesturechange / gestureend）
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(evt => {
    document.addEventListener(evt, (e) => {
      if (e.cancelable) e.preventDefault();
    }, { passive: false });
  });
}
