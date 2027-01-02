'use strict';

/**
 * monetization.js
 * 広告（@capacitor-community/admob）および買い切り課金（@revenuecat/purchases-capacitor）の統合ブリッジ。
 * - ブラウザ／開発環境／APIキー未設定時は安全なモックモードで動作し、本番ID・キー差し替えだけでそのまま稼働する。
 * - 購入権利（entitlement）はセーブデータと独立した localStorage に永続化し、全セーブスロット共通で有効。
 */
(function (root) {
  const STORAGE_KEY = 'footballgm_monetization_v1';

  // ===== 本番リリース時にここを差し替える =====
  const REVENUECAT_IOS_API_KEY = ''; // 例: 'appl_xxxxxxxxxxxxxxxxxxxx'（空の間はモックモード）
  const ADMOB_CONFIG = {
    isTesting: true, // 本番配信時は false
    iosAppId: 'ca-app-pub-3940256099942544~1458002511', // Google公式テストApp ID
    iosInterstitialId: 'ca-app-pub-3940256099942544/4411468910', // Google公式テストID
    iosRewardedId: 'ca-app-pub-3940256099942544/1712485313' // Google公式テストID
  };
  const PRODUCT_IDS = {
    removeAds: 'com.koeita.footballgm.remove_ads',
    ownersPack: 'com.koeita.footballgm.owners_pack',
    ownersComplete: 'com.koeita.footballgm.owners_complete'
  };
  const ENTITLEMENTS = {
    removeAds: 'remove_ads',
    ownersPack: 'owners_pack',
    ownersComplete: 'owners_complete'
  };
  const DEFAULT_PRICES = {
    removeAds: '¥480',
    ownersPack: '¥780',
    ownersComplete: '¥980'
  };
  const INTERSTITIAL_COOLDOWN_MS = 5 * 60 * 1000; // 5分クールダウン

  const DEFAULT_CUSTOM_RULES = {
    noSacking: false,
    fundsMult: 1.0,
    boardTolerance: 1.0,
    injuryRateMult: 1.0
  };

  let state = {
    removeAds: false,
    ownersPack: false,
    customRules: { ...DEFAULT_CUSTOM_RULES },
    lastInterstitialAt: 0
  };

  let adMobInitialized = false;
  let revenueCatInitialized = false;
  let revenueCatInitPromise = null;
  let customerInfoListenerRegistered = false;
  let isBusy = false;
  let busyAction = null;
  let lastFeedback = null;
  let storePrices = { removeAds: null, ownersPack: null, ownersComplete: null };
  let storePriceValues = { removeAds: null, ownersPack: null, ownersComplete: null };
  let storeCurrencyCode = null;
  let offeringsFetched = false;
  const SUPPORT_EMAIL = 'footballgm.support@gmail.com';

  function loadState() {
    try {
      const raw = root.localStorage ? root.localStorage.getItem(STORAGE_KEY) : null;
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        state.removeAds = Boolean(parsed.removeAds);
        state.ownersPack = Boolean(parsed.ownersPack);
        state.lastInterstitialAt = Number(parsed.lastInterstitialAt) || 0;
        if (parsed.customRules && typeof parsed.customRules === 'object') {
          state.customRules = {
            noSacking: Boolean(parsed.customRules.noSacking),
            fundsMult: [0.7, 1.0, 1.5, 2.5].includes(Number(parsed.customRules.fundsMult)) ? Number(parsed.customRules.fundsMult) : 1.0,
            boardTolerance: [0.8, 1.0, 1.5, 2.0].includes(Number(parsed.customRules.boardTolerance)) ? Number(parsed.customRules.boardTolerance) : 1.0,
            injuryRateMult: [0.0, 0.5, 1.0, 1.5].includes(Number(parsed.customRules.injuryRateMult)) ? Number(parsed.customRules.injuryRateMult) : 1.0
          };
        }
      }
    } catch (_) {}
  }

  function saveState() {
    try {
      if (root.localStorage) {
        root.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      }
    } catch (_) {}
  }

  function getCapacitor() {
    return (typeof root !== 'undefined' && root.Capacitor) ? root.Capacitor : null;
  }

  function getPlugin(name) {
    const cap = getCapacitor();
    if (!cap || !cap.Plugins) return null;
    return cap.Plugins[name] || null;
  }

  function isNativeIos() {
    const cap = getCapacitor();
    if (!cap) return false;
    try {
      return typeof cap.getPlatform === 'function' && cap.getPlatform() === 'ios';
    } catch (_) {
      return false;
    }
  }

  function hasOwnersPack() {
    return Boolean(state.ownersPack);
  }

  function hasRemoveAds() {
    return Boolean(state.removeAds);
  }

  function hasCompletePack() {
    return Boolean(state.removeAds && state.ownersPack);
  }

  function getMaxSaveSlots() {
    return hasOwnersPack() ? 10 : 3;
  }

  function getCustomRules() {
    if (!hasOwnersPack()) return { ...DEFAULT_CUSTOM_RULES };
    return { ...DEFAULT_CUSTOM_RULES, ...state.customRules };
  }

  function setCustomRules(partial) {
    if (!hasOwnersPack() || !partial || typeof partial !== 'object') return getCustomRules();
    const next = { ...state.customRules };
    if (typeof partial.noSacking === 'boolean') next.noSacking = partial.noSacking;
    if (typeof partial.fundsMult === 'number' && [0.7, 1.0, 1.5, 2.5].includes(partial.fundsMult)) next.fundsMult = partial.fundsMult;
    if (typeof partial.boardTolerance === 'number' && [0.8, 1.0, 1.5, 2.0].includes(partial.boardTolerance)) next.boardTolerance = partial.boardTolerance;
    if (typeof partial.injuryRateMult === 'number' && [0.0, 0.5, 1.0, 1.5].includes(partial.injuryRateMult)) next.injuryRateMult = partial.injuryRateMult;
    state.customRules = next;
    saveState();
    return getCustomRules();
  }

  function isShopModalOpen() {
    if (typeof document === 'undefined') return false;
    const modal = document.getElementById('monetization-shop-modal');
    return Boolean(modal && !modal.classList.contains('hidden'));
  }

  function renderShopFeedbackBanner() {
    if (typeof document === 'undefined') return;
    const banner = document.getElementById('shop-feedback-banner');
    if (!banner) return;
    if (!lastFeedback || !lastFeedback.message) {
      banner.className = 'shop-feedback-banner hidden';
      banner.textContent = '';
      return;
    }
    const tone = ['success', 'info', 'warning', 'error'].includes(lastFeedback.type)
      ? lastFeedback.type
      : 'info';
    banner.className = `shop-feedback-banner is-${tone}`;
    banner.textContent = lastFeedback.message;
  }

  function setShopFeedback(message, type = 'info') {
    lastFeedback = message ? { message: String(message), type } : null;
    renderShopFeedbackBanner();
  }

  function showMonetizationToast(message, type = 'info') {
    if (typeof document === 'undefined' || !document.body) {
      if (typeof root.showToast === 'function') {
        root.showToast(message, type);
      } else if (typeof root.showAppAlert === 'function') {
        root.showAppAlert(message);
      }
      return;
    }
    const safeType = ['success', 'info', 'warning', 'error'].includes(type) ? type : 'info';
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `toast-item toast-${safeType}`;
    toast.textContent = String(message);
    toast.setAttribute('role', safeType === 'error' ? 'alert' : 'status');
    container.appendChild(toast);
    const raf = typeof root.requestAnimationFrame === 'function'
      ? root.requestAnimationFrame.bind(root)
      : (cb) => setTimeout(cb, 0);
    raf(() => {
      toast.classList.add('show');
    });
    const durationMs = (safeType === 'error' || safeType === 'warning') ? 4200 : 3200;
    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 300);
    }, durationMs);
  }

  function notify(msg, type = 'info') {
    const text = String(msg || '');
    if (!text) return;
    if (isShopModalOpen()) {
      setShopFeedback(text, type);
      return;
    }
    showMonetizationToast(text, type);
  }

  function syncBusyUI() {
    if (typeof document === 'undefined') return;
    const settingsRestoreBtn = document.getElementById('btn-settings-restore-purchases');
    if (settingsRestoreBtn) {
      settingsRestoreBtn.disabled = Boolean(isBusy);
      settingsRestoreBtn.textContent = (isBusy && busyAction === 'restore') ? '復元中...' : '復元';
    }
    const modal = document.getElementById('monetization-shop-modal');
    if (modal) {
      const shopRestoreBtn = modal.querySelector('#btn-shop-restore');
      if (shopRestoreBtn) {
        shopRestoreBtn.disabled = Boolean(isBusy);
        shopRestoreBtn.textContent = (isBusy && busyAction === 'restore') ? '復元中...' : '購入を復元';
      }
      if (!modal.classList.contains('hidden')) {
        renderShopModal();
      }
    }
  }

  function setBusy(nextBusy, action = null) {
    isBusy = Boolean(nextBusy);
    busyAction = isBusy ? action : null;
    syncBusyUI();
  }

  function refreshUI() {
    try {
      if (typeof renderShopModal === 'function') renderShopModal();
    } catch (_) {}
    try {
      if (typeof renderSettingsMonetizationSection === 'function') renderSettingsMonetizationSection();
    } catch (_) {}
    try {
      if (typeof root.updateMainMenuClubEditorBadge === 'function') root.updateMainMenuClubEditorBadge();
    } catch (_) {}
    try {
      if (typeof root.renderAll === 'function') root.renderAll();
    } catch (_) {}
  }

  function applyEntitlements(entitlementsObj) {
    if (!entitlementsObj || typeof entitlementsObj !== 'object') return false;
    const active = entitlementsObj.active || entitlementsObj;
    const nextComplete = Boolean(active[ENTITLEMENTS.ownersComplete]);
    const nextOwners = Boolean(nextComplete || active[ENTITLEMENTS.ownersPack]);
    const nextRemove = Boolean(nextComplete || active[ENTITLEMENTS.removeAds]);
    const changed = (nextOwners !== state.ownersPack) || (nextRemove !== state.removeAds);
    state.ownersPack = nextOwners;
    state.removeAds = nextRemove;
    saveState();
    return changed;
  }

  function checkOwnershipGuard(productKey) {
    if (productKey === 'removeAds' && hasRemoveAds()) {
      return { blocked: true, result: true, message: '広告削除パックはすでに有効です。', type: 'info' };
    }
    if (productKey === 'ownersPack' && hasOwnersPack()) {
      return { blocked: true, result: true, message: 'オーナーズ拡張パックはすでに購入済みです。', type: 'info' };
    }
    if (productKey === 'ownersComplete') {
      if (hasCompletePack()) {
        return { blocked: true, result: true, message: 'オーナーズ完全版はすでに有効です。', type: 'info' };
      }
      if (hasRemoveAds() || hasOwnersPack()) {
        return { blocked: true, result: false, message: '単品購入済みのため、もう一方の単品パックをご購入ください。', type: 'info' };
      }
    }
    return { blocked: false, result: null, message: '', type: 'info' };
  }

  function classifyPurchaseError(err) {
    const code = (err && err.code != null) ? String(err.code) : '';
    const readable = String((err && (err.readableErrorCode || (err.userInfo && err.userInfo.readableErrorCode))) || '');
    const msg = String((err && err.message) || '').toLowerCase();
    const isCancelled = Boolean(
      (err && (err.userCancelled === true || (err.info && err.info.userCancelled === true))) ||
      code === '1' ||
      code === 'PURCHASE_CANCELLED' ||
      readable === 'PURCHASE_CANCELLED_ERROR' ||
      msg.includes('cancel') ||
      msg.includes('キャンセル')
    );
    if (isCancelled) return { kind: 'cancelled', message: '', type: 'info' };
    if (code === '6' || readable === 'PRODUCT_ALREADY_PURCHASED_ERROR') {
      return { kind: 'already_purchased', message: 'すでに購入済みのため、購入状態を復元します。', type: 'info' };
    }
    if (code === '20' || readable === 'PAYMENT_PENDING_ERROR') {
      return { kind: 'pending', message: 'お支払いの承認待ちです（ファミリー共有など）。承認完了後に自動で反映されます。', type: 'info' };
    }
    if (code === '3' || readable === 'PURCHASE_NOT_ALLOWED_ERROR') {
      return { kind: 'not_allowed', message: 'この端末ではアプリ内課金が制限されています（スクリーンタイム設定などをご確認ください）。', type: 'warning' };
    }
    if (code === '10' || code === '35' || readable === 'NETWORK_ERROR' || readable === 'OFFLINE_CONNECTION_ERROR') {
      return { kind: 'network', message: '通信環境をご確認のうえ、もう一度お試しください。', type: 'error' };
    }
    if (code === '32' || readable === 'PRODUCT_REQUEST_TIMED_OUT_ERROR') {
      return { kind: 'timeout', message: 'ストアへの接続がタイムアウトしました。通信環境をご確認のうえお試しください。', type: 'error' };
    }
    if (code === '15' || readable === 'OPERATION_ALREADY_IN_PROGRESS_ERROR') {
      return { kind: 'in_progress', message: '購入処理を続行中です。しばらくお待ちください。', type: 'info' };
    }
    if (code === '5' || readable === 'PRODUCT_NOT_AVAILABLE_FOR_PURCHASE_ERROR') {
      return { kind: 'unavailable', message: '現在この商品は購入できません。しばらくしてからお試しください。', type: 'error' };
    }
    if (code === '2' || readable === 'STORE_PROBLEM_ERROR') {
      return { kind: 'store_problem', message: 'App Store側で一時的な問題が発生しています。しばらくしてからお試しください。', type: 'error' };
    }
    return { kind: 'unknown', message: '購入処理を完了できませんでした。しばらくしてから再度お試しください。', type: 'error' };
  }

  function classifyRestoreError(err) {
    const code = (err && err.code != null) ? String(err.code) : '';
    const readable = String((err && (err.readableErrorCode || (err.userInfo && err.userInfo.readableErrorCode))) || '');
    if (code === '10' || code === '35' || readable === 'NETWORK_ERROR' || readable === 'OFFLINE_CONNECTION_ERROR') {
      return '通信環境をご確認のうえ、購入の復元をお試しください。';
    }
    if (code === '15' || readable === 'OPERATION_ALREADY_IN_PROGRESS_ERROR') {
      return '復元処理を続行中です。しばらくお待ちください。';
    }
    if (code === '32' || readable === 'PRODUCT_REQUEST_TIMED_OUT_ERROR') {
      return 'ストアへの接続がタイムアウトしました。通信環境をご確認のうえお試しください。';
    }
    return '購入の復元に失敗しました。通信環境をご確認のうえお試しください。';
  }

  async function fetchOfferingsPrices(force = false) {
    if (!revenueCatInitialized) return false;
    if (offeringsFetched && !force) return true;
    const Purchases = getPlugin('Purchases');
    if (!Purchases || typeof Purchases.getOfferings !== 'function') return false;
    try {
      const offerings = await Purchases.getOfferings();
      const pkgList = (offerings && offerings.current && Array.isArray(offerings.current.availablePackages))
        ? offerings.current.availablePackages
        : [];
      for (const key of ['removeAds', 'ownersPack', 'ownersComplete']) {
        const targetId = PRODUCT_IDS[key];
        const matched = pkgList.find(p => p && p.product && p.product.identifier === targetId);
        if (matched && matched.product) {
          if (typeof matched.product.priceString === 'string' && matched.product.priceString) {
            storePrices[key] = matched.product.priceString;
          }
          if (typeof matched.product.price === 'number' && Number.isFinite(matched.product.price)) {
            storePriceValues[key] = matched.product.price;
          }
          if (!storeCurrencyCode && typeof matched.product.currencyCode === 'string' && matched.product.currencyCode) {
            storeCurrencyCode = matched.product.currencyCode;
          }
        }
      }
      offeringsFetched = true;
      return true;
    } catch (_) {
      return false;
    }
  }

  function getDisplayPrice(productKey) {
    return storePrices[productKey] || DEFAULT_PRICES[productKey] || '';
  }

  function getCompleteBundleSaveLabel() {
    const pRem = storePriceValues.removeAds;
    const pOwn = storePriceValues.ownersPack;
    const pCom = storePriceValues.ownersComplete;
    if (typeof pRem === 'number' && typeof pOwn === 'number' && typeof pCom === 'number') {
      const diff = (pRem + pOwn) - pCom;
      if (diff <= 0) return '';
      if (storeCurrencyCode === 'JPY') {
        return `¥${Math.round(diff).toLocaleString()}お得`;
      }
      try {
        if (storeCurrencyCode && typeof Intl !== 'undefined' && typeof Intl.NumberFormat === 'function') {
          const formatted = new Intl.NumberFormat(undefined, { style: 'currency', currency: storeCurrencyCode }).format(diff);
          return `${formatted}お得`;
        }
      } catch (_) {}
      return 'セットでお得';
    }
    if (storePrices.ownersComplete || storePrices.removeAds || storePrices.ownersPack) {
      return 'セットでお得';
    }
    return '¥280お得';
  }

  async function initRevenueCat() {
    if (revenueCatInitialized) return true;
    if (revenueCatInitPromise) return revenueCatInitPromise;
    if (!isNativeIos() || !REVENUECAT_IOS_API_KEY) return false;
    const Purchases = getPlugin('Purchases');
    if (!Purchases || typeof Purchases.configure !== 'function') return false;
    revenueCatInitPromise = (async () => {
      try {
        await Purchases.configure({ apiKey: REVENUECAT_IOS_API_KEY });
        if (!customerInfoListenerRegistered && typeof Purchases.addCustomerInfoUpdateListener === 'function') {
          try {
            await Purchases.addCustomerInfoUpdateListener((payload) => {
              const ci = (payload && payload.customerInfo) ? payload.customerInfo : payload;
              const ents = (ci && ci.entitlements) ? ci.entitlements : null;
              if (!ents) return;
              const prevRemove = state.removeAds;
              const prevOwners = state.ownersPack;
              const changed = applyEntitlements(ents);
              if (changed) {
                refreshUI();
                const newlyUnlocked = (!prevRemove && state.removeAds) || (!prevOwners && state.ownersPack);
                if (newlyUnlocked && !isBusy) {
                  notify('購入内容が反映されました。', 'success');
                }
              }
            });
            customerInfoListenerRegistered = true;
          } catch (_) {}
        }
        const info = await Purchases.getCustomerInfo();
        if (info && info.customerInfo && info.customerInfo.entitlements) {
          applyEntitlements(info.customerInfo.entitlements);
        }
        revenueCatInitialized = true;
        await fetchOfferingsPrices();
        return true;
      } catch (_) {
        return false;
      } finally {
        revenueCatInitPromise = null;
      }
    })();
    return revenueCatInitPromise;
  }

  async function initAdMob() {
    if (adMobInitialized) return true;
    if (!isNativeIos()) return false;
    const AdMob = getPlugin('AdMob');
    if (!AdMob || typeof AdMob.initialize !== 'function') return false;
    try {
      await AdMob.initialize({
        initializeForTesting: Boolean(ADMOB_CONFIG.isTesting)
      });
      adMobInitialized = true;
      return true;
    } catch (_) {
      return false;
    }
  }

  async function requestTrackingIfNeeded() {
    if (!isNativeIos()) return;
    const AdMob = getPlugin('AdMob');
    if (!AdMob || typeof AdMob.requestTrackingAuthorization !== 'function') return;
    try {
      await AdMob.requestTrackingAuthorization();
    } catch (_) {}
  }

  async function initAll() {
    loadState();
    await initRevenueCat();
    if (!hasRemoveAds()) {
      await initAdMob();
    }
  }

  function isLivePurchasesAvailable() {
    return Boolean(isNativeIos() && REVENUECAT_IOS_API_KEY && getPlugin('Purchases'));
  }

  async function runRestorePurchasesInternal({ autoFromPurchase = false } = {}) {
    busyAction = 'restore';
    syncBusyUI();
    try {
      const live = await initRevenueCat();
      if (live) {
        const Purchases = getPlugin('Purchases');
        const res = await Purchases.restorePurchases();
        if (res && res.customerInfo && res.customerInfo.entitlements) {
          applyEntitlements(res.customerInfo.entitlements);
        }
        const prefix = autoFromPurchase ? 'すでに購入済みのため、' : '';
        const restoreMsg = hasCompletePack()
          ? `${prefix}オーナーズ完全版を復元しました`
          : (hasOwnersPack() && !hasRemoveAds()
            ? `${prefix}オーナーズ拡張パックを復元しました`
            : (hasRemoveAds()
              ? `${prefix}広告削除パックを復元しました`
              : (autoFromPurchase
                ? '購入履歴を確認できませんでした。少し時間をおいて「購入を復元」をお試しください。'
                : '復元可能な購入履歴はありませんでした')));
        notify(restoreMsg, (hasRemoveAds() || hasOwnersPack()) ? 'success' : 'info');
      } else if (isNativeIos()) {
        // 本番iOS端末ではストア未接続時にモック復元へフォールバックしない
        const errMsg = REVENUECAT_IOS_API_KEY
          ? 'ストアに接続できませんでした。通信環境をご確認ください。'
          : '現在ストアの準備中です。しばらくしてからお試しください。';
        notify(errMsg, 'error');
        return false;
      } else {
        const mockMsg = hasCompletePack()
          ? 'オーナーズ完全版（有効中）を確認しました'
          : (hasOwnersPack()
            ? 'オーナーズ拡張パック（有効中）を確認しました'
            : (hasRemoveAds() ? '広告削除パック（有効中）を確認しました' : '購入済みのアイテムはありません（モック環境）'));
        notify(mockMsg, (hasRemoveAds() || hasOwnersPack()) ? 'success' : 'info');
      }
      refreshUI();
      return true;
    } catch (err) {
      notify(classifyRestoreError(err), 'error');
      return false;
    }
  }

  async function purchase(productKey) {
    if (isBusy) return false;
    if (productKey !== 'removeAds' && productKey !== 'ownersPack' && productKey !== 'ownersComplete') return false;
    const initialGuard = checkOwnershipGuard(productKey);
    if (initialGuard.blocked) {
      notify(initialGuard.message, initialGuard.type);
      return initialGuard.result;
    }

    setBusy(true, `purchase:${productKey}`);
    try {
      const wasInitialized = revenueCatInitialized;
      const live = await initRevenueCat();
      if (live) {
        const Purchases = getPlugin('Purchases');
        // 購入直前にオンラインの最新購入状態を再確認（再インストール直後の誤購入・重複防止）
        if (wasInitialized && typeof Purchases.getCustomerInfo === 'function') {
          try {
            const latestInfo = await Purchases.getCustomerInfo();
            if (latestInfo && latestInfo.customerInfo && latestInfo.customerInfo.entitlements) {
              applyEntitlements(latestInfo.customerInfo.entitlements);
            }
          } catch (_) {}
        }
        const postSyncGuard = checkOwnershipGuard(productKey);
        if (postSyncGuard.blocked) {
          refreshUI();
          notify(postSyncGuard.message, postSyncGuard.type);
          return postSyncGuard.result;
        }

        const offerings = await Purchases.getOfferings();
        const targetId = PRODUCT_IDS[productKey];
        const pkgList = (offerings && offerings.current && Array.isArray(offerings.current.availablePackages))
          ? offerings.current.availablePackages
          : [];
        const matched = pkgList.find(p => p && p.product && p.product.identifier === targetId) || null;
        if (!matched) {
          notify('商品情報の取得に失敗しました。通信環境をご確認ください。', 'error');
          return false;
        }
        const res = await Purchases.purchasePackage({ aPackage: matched });
        if (res && res.customerInfo && res.customerInfo.entitlements) {
          applyEntitlements(res.customerInfo.entitlements);
        }
      } else if (isNativeIos()) {
        // 本番iOS端末ではストア未接続時にモック購入へフォールバックしない
        const errMsg = REVENUECAT_IOS_API_KEY
          ? 'ストアに接続できませんでした。通信環境をご確認ください。'
          : '現在ストアの準備中です。しばらくしてからお試しください。';
        notify(errMsg, 'error');
        return false;
      } else {
        // ブラウザ・開発テスト用モック購入
        if (productKey === 'ownersComplete') {
          state.ownersPack = true;
          state.removeAds = true;
        } else if (productKey === 'ownersPack') {
          state.ownersPack = true;
        } else {
          state.removeAds = true;
        }
        saveState();
      }
      if (root.AppNative && typeof root.AppNative.hapticNotification === 'function') {
        root.AppNative.hapticNotification('success');
      }
      const doneMsg = productKey === 'ownersComplete'
        ? 'オーナーズ完全版を有効化しました'
        : (productKey === 'ownersPack' ? 'オーナーズ拡張パックを有効化しました' : '広告削除パックを有効化しました');
      notify(doneMsg, 'success');
      refreshUI();
      return true;
    } catch (err) {
      const classified = classifyPurchaseError(err);
      if (classified.kind === 'cancelled') {
        return false;
      }
      if (classified.kind === 'already_purchased') {
        notify(classified.message, classified.type);
        return await runRestorePurchasesInternal({ autoFromPurchase: true });
      }
      notify(classified.message, classified.type);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function restorePurchases() {
    if (isBusy) return false;
    setBusy(true, 'restore');
    try {
      return await runRestorePurchasesInternal({ autoFromPurchase: false });
    } finally {
      setBusy(false);
    }
  }

  async function showInterstitialIfEligible(reason = 'transition') {
    if (hasRemoveAds()) return false;
    const gs = root.gameState;
    if (!gs || (Number(gs.totalPlayerMatchesPlayed) || 0) < 3) return false;
    const now = Date.now();
    if ((now - (state.lastInterstitialAt || 0)) < INTERSTITIAL_COOLDOWN_MS) return false;

    const ok = await initAdMob();
    if (!ok) {
      // Web・非ネイティブ環境のみクールダウン記録（ネイティブiOSのオフライン失敗時は記録しない）
      if (!isNativeIos()) {
        state.lastInterstitialAt = now;
        saveState();
      }
      return false;
    }
    const AdMob = getPlugin('AdMob');
    if (!AdMob || typeof AdMob.prepareInterstitial !== 'function' || typeof AdMob.showInterstitial !== 'function') {
      return false;
    }
    let pausedAudio = false;
    try {
      await requestTrackingIfNeeded();
      await AdMob.prepareInterstitial({
        adId: ADMOB_CONFIG.iosInterstitialId,
        isTesting: Boolean(ADMOB_CONFIG.isTesting)
      });
      if (root.SoundEngine && typeof root.SoundEngine.pauseForBackground === 'function') {
        try { root.SoundEngine.pauseForBackground(); pausedAudio = true; } catch (_) {}
      }
      await AdMob.showInterstitial();
      state.lastInterstitialAt = now;
      saveState();
      return true;
    } catch (_) {
      return false;
    } finally {
      if (pausedAudio && root.SoundEngine && typeof root.SoundEngine.resumeFromForeground === 'function') {
        try { root.SoundEngine.resumeFromForeground(); } catch (_) {}
      }
    }
  }

  function applyFundsMultiplier(baseFunds) {
    const base = Number(baseFunds) || 0;
    if (!hasOwnersPack()) return base;
    const fMult = Number(state.customRules.fundsMult || 1.0);
    if (!Number.isFinite(fMult) || fMult === 1.0) return base;
    return Math.max(0, Math.round(base * fMult));
  }

  function getRewardActionLabel(baseLabel = '実行') {
    return hasRemoveAds() ? String(baseLabel) : `広告で${baseLabel}`;
  }

  async function claimRewardedBenefit(benefitKey, onReward, options = {}) {
    if (isBusy) return false;
    if (typeof onReward !== 'function') return false;

    // 広告削除パック購入済みなら動画視聴なしで即受け取り
    if (hasRemoveAds()) {
      try {
        onReward({ skippedAd: true, benefitKey });
      } catch (_) {}
      if (root.AppNative && typeof root.AppNative.hapticNotification === 'function') {
        root.AppNative.hapticNotification('success');
      }
      return true;
    }

    const triggerEl = (options && options.triggerEl && typeof options.triggerEl === 'object')
      ? options.triggerEl
      : null;
    let prevTriggerText = null;
    let prevTriggerDisabled = false;
    if (triggerEl && 'disabled' in triggerEl) {
      prevTriggerDisabled = Boolean(triggerEl.disabled);
      prevTriggerText = typeof triggerEl.textContent === 'string' ? triggerEl.textContent : null;
      triggerEl.disabled = true;
      if (prevTriggerText !== null) triggerEl.textContent = '広告読込中...';
    }

    let rewardApplied = false;
    setBusy(true, `reward:${benefitKey}`);
    try {
      const ok = await initAdMob();
      if (ok) {
        const AdMob = getPlugin('AdMob');
        await requestTrackingIfNeeded();
        let rewardEarned = false;
        let adDismissed = false;
        let hasRewardListener = false;
        let hasDismissListener = false;
        let resolveDismissed = null;
        const dismissedPromise = new Promise((resolve) => {
          resolveDismissed = resolve;
        });
        const markDismissed = () => {
          if (adDismissed) return;
          adDismissed = true;
          if (resolveDismissed) {
            const fn = resolveDismissed;
            resolveDismissed = null;
            fn();
          }
        };
        const handles = [];
        if (typeof AdMob.addListener === 'function') {
          try {
            handles.push(await AdMob.addListener('onRewardedVideoAdReward', () => {
              rewardEarned = true;
            }));
            hasRewardListener = true;
          } catch (_) {}
          try {
            handles.push(await AdMob.addListener('onRewardedVideoAdDismissed', () => {
              markDismissed();
            }));
            hasDismissListener = true;
          } catch (_) {}
          try {
            handles.push(await AdMob.addListener('onRewardedVideoAdFailedToShow', () => {
              markDismissed();
            }));
          } catch (_) {}
        }
        let pausedAudio = false;
        let showRes = null;
        try {
          await AdMob.prepareRewardVideoAd({
            adId: ADMOB_CONFIG.iosRewardedId,
            isTesting: Boolean(ADMOB_CONFIG.isTesting)
          });
          if (root.SoundEngine && typeof root.SoundEngine.pauseForBackground === 'function') {
            try { root.SoundEngine.pauseForBackground(); pausedAudio = true; } catch (_) {}
          }
          showRes = await AdMob.showRewardVideoAd();
          if (showRes && (typeof showRes.amount === 'number' || typeof showRes.type === 'string')) {
            rewardEarned = true;
          }
          // iOS では報酬獲得時点で showRewardVideoAd() が先に resolve されるため、
          // 広告画面が閉じられてから音声再開・報酬適用・トースト表示を行う
          if (hasDismissListener && !adDismissed) {
            await Promise.race([
              dismissedPromise,
              new Promise((resolve) => setTimeout(resolve, 15000))
            ]);
          }
        } finally {
          if (pausedAudio && root.SoundEngine && typeof root.SoundEngine.resumeFromForeground === 'function') {
            try { root.SoundEngine.resumeFromForeground(); } catch (_) {}
          }
          for (const h of handles) {
            try { if (h && typeof h.remove === 'function') await h.remove(); } catch (_) {}
          }
        }
        // リスナー対応時は報酬イベントまたは報酬オブジェクト受信時のみ付与（途中閉じで誤付与しない）
        if (!hasRewardListener || rewardEarned) {
          rewardApplied = true;
          try {
            onReward({ skippedAd: false, benefitKey });
          } catch (_) {}
          if (root.AppNative && typeof root.AppNative.hapticNotification === 'function') {
            root.AppNative.hapticNotification('success');
          }
          return true;
        }
        notify('広告を最後まで視聴すると特典を受け取れます', 'info');
        return false;
      } else if (isNativeIos()) {
        // 本番iOS端末ではAdMob未初期化・オフライン時に無料リワード付与しない
        notify('広告を読み込めませんでした。通信環境をご確認のうえお試しください。', 'warning');
        return false;
      }
      // ブラウザ／開発環境モック：即時完了シミュレーション
      rewardApplied = true;
      try {
        onReward({ skippedAd: false, mock: true, benefitKey });
      } catch (_) {}
      return true;
    } catch (err) {
      const code = String((err && err.code) || '');
      const msg = String((err && err.message) || '').toLowerCase();
      if (code === 'REWARDED_AD_CANCELLED' || msg.includes('dismissed before earning')) {
        notify('広告を最後まで視聴すると特典を受け取れます', 'info');
      } else {
        notify('広告を読み込めませんでした。しばらくしてからお試しください。', 'warning');
      }
      return false;
    } finally {
      if (!rewardApplied && triggerEl && triggerEl.isConnected && 'disabled' in triggerEl) {
        triggerEl.disabled = prevTriggerDisabled;
        if (prevTriggerText !== null && triggerEl.textContent === '広告読込中...') {
          triggerEl.textContent = prevTriggerText;
        }
      }
      setBusy(false);
    }
  }

  // ===== ショップ＆拡張設定モーダル（単層ボトムシート・DESIGN.md 準拠） =====
  function ensureShopModalDom() {
    let modal = document.getElementById('monetization-shop-modal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'monetization-shop-modal';
    modal.className = 'modal-overlay hidden';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'shop-modal-title');
    modal.innerHTML = `
      <div class="modal-card shop-modal-card">
        <div class="info-popup-header">
          <div class="info-popup-title-wrap">
            <h2 class="info-popup-title" id="shop-modal-title">ストア・拡張パック</h2>
          </div>
          <button type="button" class="btn-modal-close mono" id="btn-close-shop-modal" aria-label="閉じる">✕</button>
        </div>
        <div class="shop-feedback-banner hidden" id="shop-feedback-banner" role="status" aria-live="polite"></div>
        <div class="shop-modal-body" id="shop-modal-body"></div>
        <div class="shop-modal-footer">
          <div class="shop-legal-note">
            <span>すべて買い切り（自動更新なし）です。機種変更時は同じ Apple Account で復元できます。</span>
            <span>お問い合わせ：<a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a></span>
          </div>
          <div class="shop-modal-footer-actions">
            <button type="button" class="btn btn-secondary btn-sm" id="btn-shop-restore">購入を復元</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    const closeBtn = modal.querySelector('#btn-close-shop-modal');
    if (closeBtn) closeBtn.addEventListener('click', closeShopModal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeShopModal();
    });
    const restoreBtn = modal.querySelector('#btn-shop-restore');
    if (restoreBtn) {
      restoreBtn.addEventListener('click', () => {
        restorePurchases();
      });
    }
    return modal;
  }

  function buildOwnersRulesRowsHtml(prefix, ownsOwners) {
    const rules = getCustomRules();
    const dis = ownsOwners ? '' : 'disabled';
    return `
        <div class="settings-row">
          <div class="settings-label-col"><span class="settings-label">解任なし（オーナー保護）</span></div>
          <div class="settings-control-col">
            <label class="settings-toggle-label settings-switch-label mono">
              <input type="checkbox" id="${prefix}-no-sacking" class="settings-switch-input" ${rules.noSacking ? 'checked' : ''} ${dis}>
              <span class="settings-switch-text">${rules.noSacking ? 'ON' : 'OFF'}</span>
              <span class="delegation-toggle-track" aria-hidden="true"><span class="delegation-toggle-thumb"></span></span>
            </label>
          </div>
        </div>
        <div class="settings-row settings-row-stacked">
          <div class="settings-row-top">
            <span class="settings-label">資金倍率</span>
            <span class="text-muted" style="font-size:10.5px;">新規開始・翌シーズン開幕時に適用</span>
          </div>
          <select id="${prefix}-funds" class="gm-prop-hidden-select" aria-hidden="true" tabindex="-1" ${dis}>
            <option value="0.7" ${rules.fundsMult === 0.7 ? 'selected' : ''}>0.7x（厳格）</option>
            <option value="1" ${rules.fundsMult === 1.0 ? 'selected' : ''}>1.0x（標準）</option>
            <option value="1.5" ${rules.fundsMult === 1.5 ? 'selected' : ''}>1.5x（潤沢）</option>
            <option value="2.5" ${rules.fundsMult === 2.5 ? 'selected' : ''}>2.5x（富豪）</option>
          </select>
          <div class="ui-seg-group ui-seg-grid-4 settings-seg-group settings-seg-group-full" data-seg-for="${prefix}-funds" role="radiogroup" aria-label="資金倍率">
            <button type="button" class="ui-seg-btn settings-seg-btn mono ${rules.fundsMult === 0.7 ? 'is-active' : ''}" data-seg-val="0.7" title="0.7x（厳格）" role="radio" aria-checked="${rules.fundsMult === 0.7}" ${dis}>0.7x</button>
            <button type="button" class="ui-seg-btn settings-seg-btn mono ${rules.fundsMult === 1.0 ? 'is-active' : ''}" data-seg-val="1" title="1.0x（標準）" role="radio" aria-checked="${rules.fundsMult === 1.0}" ${dis}>1.0x</button>
            <button type="button" class="ui-seg-btn settings-seg-btn mono ${rules.fundsMult === 1.5 ? 'is-active' : ''}" data-seg-val="1.5" title="1.5x（潤沢）" role="radio" aria-checked="${rules.fundsMult === 1.5}" ${dis}>1.5x</button>
            <button type="button" class="ui-seg-btn settings-seg-btn mono ${rules.fundsMult === 2.5 ? 'is-active' : ''}" data-seg-val="2.5" title="2.5x（富豪）" role="radio" aria-checked="${rules.fundsMult === 2.5}" ${dis}>2.5x</button>
          </div>
        </div>
        <div class="settings-row settings-row-stacked">
          <div class="settings-row-top"><span class="settings-label">理事会評価の寛容度</span></div>
          <select id="${prefix}-board" class="gm-prop-hidden-select" aria-hidden="true" tabindex="-1" ${dis}>
            <option value="0.8" ${rules.boardTolerance === 0.8 ? 'selected' : ''}>厳格</option>
            <option value="1" ${rules.boardTolerance === 1.0 ? 'selected' : ''}>標準</option>
            <option value="1.5" ${rules.boardTolerance === 1.5 ? 'selected' : ''}>寛容</option>
            <option value="2" ${rules.boardTolerance === 2.0 ? 'selected' : ''}>超寛容</option>
          </select>
          <div class="ui-seg-group ui-seg-grid-4 settings-seg-group settings-seg-group-full" data-seg-for="${prefix}-board" role="radiogroup" aria-label="理事会評価の寛容度">
            <button type="button" class="ui-seg-btn settings-seg-btn ${rules.boardTolerance === 0.8 ? 'is-active' : ''}" data-seg-val="0.8" role="radio" aria-checked="${rules.boardTolerance === 0.8}" ${dis}>厳格</button>
            <button type="button" class="ui-seg-btn settings-seg-btn ${rules.boardTolerance === 1.0 ? 'is-active' : ''}" data-seg-val="1" role="radio" aria-checked="${rules.boardTolerance === 1.0}" ${dis}>標準</button>
            <button type="button" class="ui-seg-btn settings-seg-btn ${rules.boardTolerance === 1.5 ? 'is-active' : ''}" data-seg-val="1.5" role="radio" aria-checked="${rules.boardTolerance === 1.5}" ${dis}>寛容</button>
            <button type="button" class="ui-seg-btn settings-seg-btn ${rules.boardTolerance === 2.0 ? 'is-active' : ''}" data-seg-val="2" role="radio" aria-checked="${rules.boardTolerance === 2.0}" ${dis}>超寛容</button>
          </div>
        </div>
        <div class="settings-row settings-row-stacked">
          <div class="settings-row-top"><span class="settings-label">怪我発生頻度</span></div>
          <select id="${prefix}-injury" class="gm-prop-hidden-select" aria-hidden="true" tabindex="-1" ${dis}>
            <option value="0" ${rules.injuryRateMult === 0 ? 'selected' : ''}>なし</option>
            <option value="0.5" ${rules.injuryRateMult === 0.5 ? 'selected' : ''}>少なめ (0.5x)</option>
            <option value="1" ${rules.injuryRateMult === 1.0 ? 'selected' : ''}>標準 (1.0x)</option>
            <option value="1.5" ${rules.injuryRateMult === 1.5 ? 'selected' : ''}>リアル (1.5x)</option>
          </select>
          <div class="ui-seg-group ui-seg-grid-4 settings-seg-group settings-seg-group-full" data-seg-for="${prefix}-injury" role="radiogroup" aria-label="怪我発生頻度">
            <button type="button" class="ui-seg-btn settings-seg-btn ${rules.injuryRateMult === 0 ? 'is-active' : ''}" data-seg-val="0" title="なし" role="radio" aria-checked="${rules.injuryRateMult === 0}" ${dis}>なし</button>
            <button type="button" class="ui-seg-btn settings-seg-btn mono ${rules.injuryRateMult === 0.5 ? 'is-active' : ''}" data-seg-val="0.5" title="少なめ (0.5x)" role="radio" aria-checked="${rules.injuryRateMult === 0.5}" ${dis}>0.5x</button>
            <button type="button" class="ui-seg-btn settings-seg-btn ${rules.injuryRateMult === 1.0 ? 'is-active' : ''}" data-seg-val="1" title="標準 (1.0x)" role="radio" aria-checked="${rules.injuryRateMult === 1.0}" ${dis}>標準</button>
            <button type="button" class="ui-seg-btn settings-seg-btn mono ${rules.injuryRateMult === 1.5 ? 'is-active' : ''}" data-seg-val="1.5" title="リアル (1.5x)" role="radio" aria-checked="${rules.injuryRateMult === 1.5}" ${dis}>1.5x</button>
          </div>
        </div>
        ${(() => {
          const ovCount = (typeof root.getGlobalClubOverrideCount === 'function') ? root.getGlobalClubOverrideCount() : 0;
          const hasActiveCareer = (typeof root.getPlayerClub === 'function') && Boolean(root.getPlayerClub());
          const isInCareer = (typeof document !== 'undefined' && !document.body.classList.contains('main-menu-active'))
            && hasActiveCareer;
          const editSub = ovCount > 0 ? `${ovCount}件編集済 · 全セーブ共通` : '全セーブ共通';
          const applyDis = (!ownsOwners || ovCount === 0) ? 'disabled' : '';
          const applySub = ovCount > 0 ? `編集済 ${ovCount}クラブを現在データへ上書き` : '反映できる編集データがありません';
          const applyRow = isInCareer ? `
            <div class="settings-row">
              <div class="settings-label-col">
                <span class="settings-label">共通編集をこのセーブへ反映</span>
                <span class="text-muted" style="font-size:10.5px;">${applySub}</span>
              </div>
              <div class="settings-control-col">
                <button type="button" class="btn btn-secondary btn-sm" id="${prefix}-apply-global-clubs" ${applyDis}>反映</button>
              </div>
            </div>
          ` : '';
          return `
            <div class="settings-row settings-owners-divider">
              <div class="settings-label-col">
                <span class="settings-label">共通クラブ編集</span>
                <span class="text-muted" style="font-size:10.5px;">${editSub}</span>
              </div>
              <div class="settings-control-col">
                <button type="button" class="btn btn-secondary btn-sm" id="${prefix}-open-global-clubs" ${dis}>開く</button>
              </div>
            </div>
            ${applyRow}
          `;
        })()}
    `;
  }

  function bindOwnersRulesControls(container, prefix, onAfterChange) {
    if (!container) return;
    const syncDependents = () => {
      if (typeof root.renderIntroClubDetail === 'function') {
        const intro = document.getElementById('intro-modal-overlay');
        if (intro && !intro.classList.contains('hidden')) root.renderIntroClubDetail();
      }
      if (typeof onAfterChange === 'function') onAfterChange();
    };
    const noSack = container.querySelector(`#${prefix}-no-sacking`);
    if (noSack) {
      noSack.addEventListener('change', () => {
        setCustomRules({ noSacking: Boolean(noSack.checked) });
        const txt = noSack.parentElement && noSack.parentElement.querySelector('.settings-switch-text');
        if (txt) txt.textContent = noSack.checked ? 'ON' : 'OFF';
        syncDependents();
      });
    }
    const fSel = container.querySelector(`#${prefix}-funds`);
    if (fSel) fSel.addEventListener('change', () => { setCustomRules({ fundsMult: Number(fSel.value) }); syncDependents(); });
    const bSel = container.querySelector(`#${prefix}-board`);
    if (bSel) bSel.addEventListener('change', () => { setCustomRules({ boardTolerance: Number(bSel.value) }); syncDependents(); });
    const iSel = container.querySelector(`#${prefix}-injury`);
    if (iSel) iSel.addEventListener('change', () => { setCustomRules({ injuryRateMult: Number(iSel.value) }); syncDependents(); });

    const openGlobalBtn = container.querySelector(`#${prefix}-open-global-clubs`);
    if (openGlobalBtn) {
      openGlobalBtn.addEventListener('click', () => {
        if (typeof root.openGlobalClubEditorModal === 'function') {
          root.openGlobalClubEditorModal({ fromSettings: true });
        }
      });
    }

    const applyGlobalBtn = container.querySelector(`#${prefix}-apply-global-clubs`);
    if (applyGlobalBtn) {
      applyGlobalBtn.addEventListener('click', async () => {
        const cnt = (typeof root.getGlobalClubOverrideCount === 'function') ? root.getGlobalClubOverrideCount() : 0;
        if (cnt <= 0) return;
        const ok = (typeof root.showAppConfirm === 'function')
          ? await root.showAppConfirm(`共通クラブ編集（${cnt}クラブ）を現在のセーブデータへ反映しますか？`, { okText: '反映する' })
          : true;
        if (!ok) return;
        const applied = (typeof root.applyGlobalClubOverridesToCurrentGameState === 'function')
          ? root.applyGlobalClubOverridesToCurrentGameState()
          : 0;
        if (typeof root.showToast === 'function') {
          root.showToast(applied > 0 ? `${applied}クラブに共通編集を反映しました` : '反映対象のクラブが見つかりませんでした', applied > 0 ? 'success' : 'info');
        }
      });
    }
  }

  function renderShopModal() {
    const bodyEl = document.getElementById('shop-modal-body');
    if (!bodyEl) return;
    const ownsRemove = hasRemoveAds();
    const ownsOwners = hasOwnersPack();
    const ownsComplete = hasCompletePack();
    const partialOwned = !ownsComplete && (ownsRemove || ownsOwners);
    const liveMode = isLivePurchasesAvailable();

    const completeBusy = isBusy && busyAction === 'purchase:ownersComplete';
    const removeBusy = isBusy && busyAction === 'purchase:removeAds';
    const ownersBusy = isBusy && busyAction === 'purchase:ownersPack';

    const completeActionBtn = ownsComplete
      ? '<button type="button" class="btn btn-secondary btn-sm" disabled>購入済</button>'
      : (partialOwned
        ? '<button type="button" class="btn btn-secondary btn-sm" disabled>対象外</button>'
        : `<button type="button" class="btn btn-primary btn-sm" data-shop-buy="ownersComplete" ${isBusy ? 'disabled' : ''}>${completeBusy ? '処理中...' : '購入'}</button>`);

    const completePrice = getDisplayPrice('ownersComplete');
    const removePrice = getDisplayPrice('removeAds');
    const ownersPrice = getDisplayPrice('ownersPack');
    const saveLabel = getCompleteBundleSaveLabel();
    const devNoteHtml = liveMode
      ? ''
      : (isNativeIos()
        ? '<div class="shop-dev-note mono">ストア接続準備中（テスト環境）</div>'
        : '<div class="shop-dev-note mono">開発プレビュー：テスト用購入が動作します</div>');

    bodyEl.innerHTML = `
      ${devNoteHtml}
      <div class="commercial-flat-list">
        <div class="shop-product-row is-featured-bundle">
          <div class="shop-product-info">
            <div class="shop-product-title-line">
              <strong class="shop-product-name">オーナーズ完全版</strong>
              ${ownsComplete
                ? '<span class="shop-owned-inline accent-green">有効中</span>'
                : `<span class="shop-price-inline mono accent-gold">${completePrice}</span>${saveLabel ? `<span class="shop-save-inline mono accent-green">${saveLabel}</span>` : ''}`}
            </div>
            <div class="shop-product-perks">
              <span>広告削除パック ＋ オーナーズ拡張パックの全内容</span>
              <span>両方まとめてお得に解放</span>
              ${partialOwned ? '<span class="shop-bundle-note">単品購入済みのため、未購入の単品をご利用ください</span>' : ''}
            </div>
          </div>
          <div class="shop-product-action">${completeActionBtn}</div>
        </div>

        <div class="shop-product-row">
          <div class="shop-product-info">
            <div class="shop-product-title-line">
              <strong class="shop-product-name">広告削除パック</strong>
              ${ownsRemove ? '<span class="shop-owned-inline accent-green">有効中</span>' : `<span class="shop-price-inline mono">${removePrice}</span>`}
            </div>
            <div class="shop-product-perks">
              <span>全画面広告を非表示</span>
              <span>リワード特典を広告視聴なしで利用</span>
            </div>
          </div>
          <div class="shop-product-action">
            <button type="button" class="btn ${ownsRemove ? 'btn-secondary' : 'btn-primary'} btn-sm" data-shop-buy="removeAds" ${(ownsRemove || isBusy) ? 'disabled' : ''}>${ownsRemove ? '購入済' : (removeBusy ? '処理中...' : '購入')}</button>
          </div>
        </div>

        <div class="shop-product-row">
          <div class="shop-product-info">
            <div class="shop-product-title-line">
              <strong class="shop-product-name">オーナーズ拡張パック</strong>
              ${ownsOwners ? '<span class="shop-owned-inline accent-green">有効中</span>' : `<span class="shop-price-inline mono">${ownersPrice}</span>`}
            </div>
            <div class="shop-product-perks">
              <span>解任なし（オーナー保護）・カスタム難易度</span>
              <span>全クラブ編集解放（名称・エンブレム・カラー）</span>
              <span>セーブスロット拡張（3枠 → 10枠）</span>
              <span>限定エンブレム・ユニフォーム柄</span>
              <span>自クラブ・ユース選手の名前・顔編集</span>
            </div>
          </div>
          <div class="shop-product-action">
            <button type="button" class="btn ${ownsOwners ? 'btn-secondary' : 'btn-primary'} btn-sm" data-shop-buy="ownersPack" ${(ownsOwners || isBusy) ? 'disabled' : ''}>${ownsOwners ? '購入済' : (ownersBusy ? '処理中...' : '購入')}</button>
          </div>
        </div>
      </div>

      ${ownsOwners
        ? '<div class="shop-owned-note">オーナーズ設定は「設定」からいつでも変更できます。</div>'
        : `<div class="shop-custom-section is-locked">
        <div class="shop-section-head">
          <span>オーナーズ設定</span>
          <span class="text-muted mono">拡張パック / 完全版</span>
        </div>
        ${buildOwnersRulesRowsHtml('owners-rule', false)}
      </div>`}
    `;

    bodyEl.querySelectorAll('[data-shop-buy]').forEach(btn => {
      btn.addEventListener('click', () => {
        purchase(btn.dataset.shopBuy);
      });
    });

    bindOwnersRulesControls(bodyEl, 'owners-rule', () => {
      renderSettingsMonetizationSection();
    });
  }

  function openShopModal() {
    const modal = ensureShopModalDom();
    const alreadyFromSettings = !modal.classList.contains('hidden') && modal.dataset.openedFromSettings === '1';
    const settingsOverlay = typeof document !== 'undefined' ? document.getElementById('settings-modal-overlay') : null;
    if ((settingsOverlay && !settingsOverlay.classList.contains('hidden') && !settingsOverlay.classList.contains('is-modal-behind')) || alreadyFromSettings) {
      if (settingsOverlay && !settingsOverlay.classList.contains('hidden')) {
        settingsOverlay.classList.add('is-modal-behind');
      }
      modal.dataset.openedFromSettings = '1';
      modal.classList.add('is-modal-stacked-top');
    } else {
      delete modal.dataset.openedFromSettings;
      modal.classList.remove('is-modal-stacked-top');
    }
    if (!isBusy) setShopFeedback('', 'info');
    renderShopModal();
    renderShopFeedbackBanner();
    modal.classList.remove('hidden');
    syncBusyUI();
    if (typeof root.setBodyModalLock === 'function') root.setBodyModalLock(true);
    if (isNativeIos() && !offeringsFetched) {
      initRevenueCat().then((ok) => {
        if (!ok) return;
        return fetchOfferingsPrices().then((fetched) => {
          if (fetched) renderShopModal();
        });
      }).catch(() => {});
    }
  }

  function closeShopModal() {
    const modal = document.getElementById('monetization-shop-modal');
    const wasOpen = Boolean(modal && !modal.classList.contains('hidden'));
    const fromSettings = Boolean(modal && modal.dataset.openedFromSettings === '1');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('is-modal-stacked-top');
      delete modal.dataset.openedFromSettings;
    }
    if (fromSettings && typeof document !== 'undefined') {
      const settingsOverlay = document.getElementById('settings-modal-overlay');
      if (settingsOverlay) {
        settingsOverlay.classList.remove('is-modal-behind');
        settingsOverlay.classList.add('is-modal-nav-silent');
        if (typeof root.updateSettingsNavSummaries === 'function') root.updateSettingsNavSummaries();
      }
    }
    if (wasOpen && typeof root.setBodyModalLock === 'function') root.setBodyModalLock(false);
  }

  function renderSettingsMonetizationSection() {
    const statusEl = document.getElementById('settings-monetization-status');
    const ownsOwners = hasOwnersPack();
    if (statusEl) {
      if (hasCompletePack()) {
        statusEl.textContent = '完全版';
        statusEl.className = 'settings-nav-summary mono accent-green';
      } else if (ownsOwners) {
        statusEl.textContent = '拡張パック';
        statusEl.className = 'settings-nav-summary mono accent-green';
      } else if (hasRemoveAds()) {
        statusEl.textContent = '広告削除';
        statusEl.className = 'settings-nav-summary mono accent-green';
      } else {
        statusEl.textContent = '無料プラン';
        statusEl.className = 'settings-nav-summary mono';
      }
    }
    const ownersNavBtn = document.getElementById('btn-settings-nav-owners');
    if (ownersNavBtn) {
      ownersNavBtn.classList.toggle('hidden', !ownsOwners);
    }
    const rulesWrap = document.getElementById('settings-owners-rules-container');
    if (rulesWrap) {
      if (ownsOwners) {
        rulesWrap.classList.remove('hidden');
        rulesWrap.innerHTML = buildOwnersRulesRowsHtml('settings-owners-rule', true);
        bindOwnersRulesControls(rulesWrap, 'settings-owners-rule', () => {
          const shopModal = document.getElementById('monetization-shop-modal');
          if (shopModal && !shopModal.classList.contains('hidden')) renderShopModal();
        });
      } else {
        rulesWrap.classList.add('hidden');
        rulesWrap.innerHTML = '';
      }
    }
  }

  // 開発／テスト用フック
  function _resetForTest() {
    state = { removeAds: false, ownersPack: false, customRules: { ...DEFAULT_CUSTOM_RULES }, lastInterstitialAt: 0 };
    saveState();
    refreshUI();
  }

  root.AppMonetization = {
    PRODUCT_IDS,
    ENTITLEMENTS,
    ADMOB_CONFIG,
    initAll,
    hasRemoveAds,
    hasOwnersPack,
    hasCompletePack,
    getMaxSaveSlots,
    getCustomRules,
    setCustomRules,
    applyFundsMultiplier,
    purchase,
    restorePurchases,
    showInterstitialIfEligible,
    claimRewardedBenefit,
    getRewardActionLabel,
    requestTrackingIfNeeded,
    openShopModal,
    closeShopModal,
    renderSettingsMonetizationSection,
    getDisplayPrice,
    fetchOfferingsPrices,
    _classifyPurchaseError: classifyPurchaseError,
    _resetForTest
  };

  loadState();
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => { initAll(); }, { once: true });
    } else {
      initAll();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
