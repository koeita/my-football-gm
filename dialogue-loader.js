// ==========================================================================
// 外部JSONセリフ辞書ローダー・変数置換・口調解決・重複回避エンジン
// (dialogue-loader.js)
// ==========================================================================

const DialogueStore = (() => {
  const ASSET_VERSION = '20270102_2348';
  const ROLE_URLS = {
    secretary: `assets/dialogue/secretary.json?v=${ASSET_VERSION}`,
    manager: `assets/dialogue/manager.json?v=${ASSET_VERSION}`,
    player: `assets/dialogue/player.json?v=${ASSET_VERSION}`,
    coach: `assets/dialogue/coach.json?v=${ASSET_VERSION}`,
    press: `assets/dialogue/press.json?v=${ASSET_VERSION}`
  };

  const packs = Object.create(null);
  const decks = Object.create(null);
  const loadingPromises = Object.create(null);

  function isPlainObject(val) {
    return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
  }

  function registerPack(role, packObj) {
    if (!role || !isPlainObject(packObj) || !isPlainObject(packObj.entries)) {
      return false;
    }
    packs[role] = packObj;
    resetDecks(role);
    return true;
  }

  function hasPack(role) {
    return Boolean(role && packs[role] && isPlainObject(packs[role].entries));
  }

  function getEntry(role, eventKey) {
    if (!hasPack(role) || !eventKey) return null;
    const entry = packs[role].entries[eventKey];
    return isPlainObject(entry) ? entry : null;
  }

  function resetDecks(role = null) {
    if (!role) {
      Object.keys(decks).forEach(k => delete decks[k]);
      return;
    }
    const prefix = `${role}:`;
    Object.keys(decks).forEach(k => {
      if (k.startsWith(prefix)) delete decks[k];
    });
  }

  function loadRole(role, customUrl = null) {
    if (!role) return Promise.resolve(null);
    if (hasPack(role)) return Promise.resolve(packs[role]);
    if (loadingPromises[role]) return loadingPromises[role];
    if (typeof fetch !== 'function') return Promise.resolve(null);

    const url = customUrl || ROLE_URLS[role];
    if (!url) return Promise.resolve(null);

    loadingPromises[role] = fetch(url, { cache: 'default' })
      .then(res => {
        if (!res || !res.ok) return null;
        return res.json();
      })
      .then(data => {
        if (data && registerPack(role, data)) {
          return data;
        }
        return null;
      })
      .catch(() => null)
      .finally(() => {
        delete loadingPromises[role];
      });

    return loadingPromises[role];
  }

  function preload(roles = ['secretary']) {
    if (!Array.isArray(roles) || roles.length === 0) return Promise.resolve([]);
    return Promise.all(roles.map(r => loadRole(r)));
  }

  function formatTemplate(template, ctx = {}, defaults = {}) {
    if (typeof template !== 'string') return '';
    const safeCtx = isPlainObject(ctx) ? ctx : {};
    const safeDefaults = isPlainObject(defaults) ? defaults : {};

    const replaced = template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, key) => {
      let val = safeCtx[key];
      let usedDefault = false;
      if (val === undefined || val === null || (typeof val === 'number' && Number.isNaN(val))) {
        val = safeDefaults[key];
        usedDefault = true;
      }
      if (val === undefined || val === null || (typeof val === 'number' && Number.isNaN(val))) {
        return '';
      }
      let out = String(val);
      if (usedDefault) {
        if (out.includes('£') && typeof getCurrencySymbol === 'function') out = out.replace(/£/g, getCurrencySymbol());
        if (out === 'ENG-D1' && typeof getDivisionCode === 'function') out = getDivisionCode('d1');
      }
      return out;
    });

    return replaced.replace(/[ \t]{2,}/g, ' ').trim();
  }

  function resolveToneVariants(role, entry, requestedTone = null) {
    if (!entry || !isPlainObject(entry.variants)) return null;
    const variants = entry.variants;
    const candidates = [];
    if (requestedTone) candidates.push(String(requestedTone));
    if (!candidates.includes('default')) candidates.push('default');
    if (role === 'secretary' && !candidates.includes('polite')) candidates.push('polite');

    for (const tone of candidates) {
      const list = variants[tone];
      if (Array.isArray(list) && list.length > 0) {
        return { tone, list };
      }
    }

    const keys = Object.keys(variants);
    for (const k of keys) {
      const list = variants[k];
      if (Array.isArray(list) && list.length > 0) {
        return { tone: k, list };
      }
    }
    return null;
  }

  function shuffleArray(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function drawIndex(deckKey, length) {
    if (length <= 1) return 0;
    let deck = decks[deckKey];
    if (!deck || deck.length !== length) {
      deck = { length, order: [], lastIndex: -1 };
      decks[deckKey] = deck;
    }
    if (deck.order.length === 0) {
      const fresh = [];
      for (let i = 0; i < length; i++) fresh.push(i);
      shuffleArray(fresh);
      if (deck.lastIndex >= 0 && fresh[0] === deck.lastIndex && length > 1) {
        const swapIdx = length - 1;
        const tmp = fresh[0];
        fresh[0] = fresh[swapIdx];
        fresh[swapIdx] = tmp;
      }
      deck.order = fresh;
    }
    const picked = deck.order.shift();
    deck.lastIndex = picked;
    return picked;
  }

  function normalizeFallbackPages(fallback) {
    if (Array.isArray(fallback)) {
      return fallback.filter(p => p !== undefined && p !== null).map(p => String(p));
    }
    if (typeof fallback === 'string' && fallback.length > 0) {
      return [fallback];
    }
    return [];
  }

  function pickPages(role, eventKey, ctx = {}, options = {}) {
    const opts = isPlainObject(options) ? options : {};
    const entry = getEntry(role, eventKey);
    if (!entry) {
      return normalizeFallbackPages(opts.fallback);
    }

    const resolved = resolveToneVariants(role, entry, opts.tone || null);
    if (!resolved) {
      return normalizeFallbackPages(opts.fallback);
    }

    const deckKey = `${role}:${eventKey}:${resolved.tone}`;
    const idx = drawIndex(deckKey, resolved.list.length);
    const chosen = resolved.list[idx];
    const defaults = isPlainObject(entry.defaults) ? entry.defaults : {};

    if (Array.isArray(chosen)) {
      return chosen.map(line => formatTemplate(line, ctx, defaults)).filter(Boolean);
    }
    if (typeof chosen === 'string') {
      const formatted = formatTemplate(chosen, ctx, defaults);
      return formatted ? [formatted] : normalizeFallbackPages(opts.fallback);
    }
    return normalizeFallbackPages(opts.fallback);
  }

  function pickText(role, eventKey, ctx = {}, options = {}) {
    const pages = pickPages(role, eventKey, ctx, options);
    return pages.length > 0 ? pages[0] : '';
  }

  // HTTP / HTTPS 環境では起動時に主要ロール辞書を非同期プリロード（file:// 直開き時はフォールバック運用）
  if (
    typeof window !== 'undefined' &&
    typeof fetch === 'function' &&
    window.location &&
    window.location.protocol !== 'file:'
  ) {
    preload(['secretary', 'manager', 'player', 'coach', 'press']);
  }

  return {
    ASSET_VERSION,
    ROLE_URLS,
    registerPack,
    hasPack,
    getEntry,
    loadRole,
    preload,
    formatTemplate,
    pickPages,
    pickText,
    resetDecks
  };
})();
