'use strict';

/**
 * ios-native.js
 * Capacitor (iOS) ネイティブ機能ブリッジ（通常ブラウザ環境ではすべて安全にNo-Op）
 * - Haptics（ゴール・ポスト直撃・契約成立等の触覚フィードバック）
 * - StatusBar / SplashScreen 制御
 * - App ライフサイクル（バックグラウンド移行時の即時セーブ＆音声停止）
 * - Filesystem（IndexedDB 消失保険のネイティブ永続ミラー保存・読み込み）
 * - Share（バックアップJSONのiOS共有シート書き出し）
 */
(function (root) {
  const APP_VERSION = '1.0.0';
  const NATIVE_BACKUP_DIR = 'saves';

  function getCapacitor() {
    return (typeof root !== 'undefined' && root.Capacitor) ? root.Capacitor : null;
  }

  function getPlugin(name) {
    const cap = getCapacitor();
    if (!cap || !cap.Plugins) return null;
    return cap.Plugins[name] || null;
  }

  function isNativePlatform() {
    const cap = getCapacitor();
    if (!cap) return false;
    try {
      if (typeof cap.isNativePlatform === 'function') return Boolean(cap.isNativePlatform());
      if (typeof cap.getPlatform === 'function') return cap.getPlatform() !== 'web';
    } catch (_) {}
    return false;
  }

  function isNativeIos() {
    const cap = getCapacitor();
    if (!cap) return false;
    try {
      if (typeof cap.getPlatform === 'function') return cap.getPlatform() === 'ios';
    } catch (_) {}
    return false;
  }

  function isHapticsAllowed() {
    if (!isNativePlatform()) return false;
    if (typeof root.appSettings !== 'undefined' && root.appSettings && root.appSettings.hapticsEnabled === false) {
      return false;
    }
    return true;
  }

  function hapticImpact(style = 'light') {
    if (!isHapticsAllowed()) return;
    const Haptics = getPlugin('Haptics');
    if (!Haptics || typeof Haptics.impact !== 'function') return;
    const styleMap = { light: 'LIGHT', medium: 'MEDIUM', heavy: 'HEAVY' };
    try {
      Haptics.impact({ style: styleMap[String(style).toLowerCase()] || 'LIGHT' });
    } catch (_) {}
  }

  function hapticNotification(type = 'success') {
    if (!isHapticsAllowed()) return;
    const Haptics = getPlugin('Haptics');
    if (!Haptics || typeof Haptics.notification !== 'function') return;
    const typeMap = { success: 'SUCCESS', warning: 'WARNING', error: 'ERROR' };
    try {
      Haptics.notification({ type: typeMap[String(type).toLowerCase()] || 'SUCCESS' });
    } catch (_) {}
  }

  function hapticSelection() {
    if (!isHapticsAllowed()) return;
    const Haptics = getPlugin('Haptics');
    if (!Haptics || typeof Haptics.selectionChanged !== 'function') return;
    try {
      Haptics.selectionChanged();
    } catch (_) {}
  }

  async function mirrorSaveToNative(slotId, jsonStr) {
    if (!isNativePlatform() || typeof jsonStr !== 'string' || !jsonStr) return false;
    const Filesystem = getPlugin('Filesystem');
    if (!Filesystem || typeof Filesystem.writeFile !== 'function') return false;
    const sid = Number(slotId) || 1;
    try {
      await Filesystem.writeFile({
        path: `${NATIVE_BACKUP_DIR}/slot_${sid}.json`,
        data: jsonStr,
        directory: 'DATA',
        encoding: 'utf8',
        recursive: true
      });
      return true;
    } catch (_) {
      return false;
    }
  }

  async function readMirroredSave(slotId) {
    if (!isNativePlatform()) return null;
    const Filesystem = getPlugin('Filesystem');
    if (!Filesystem || typeof Filesystem.readFile !== 'function') return null;
    const sid = Number(slotId) || 1;
    try {
      const res = await Filesystem.readFile({
        path: `${NATIVE_BACKUP_DIR}/slot_${sid}.json`,
        directory: 'DATA',
        encoding: 'utf8'
      });
      return (res && typeof res.data === 'string' && res.data) ? res.data : null;
    } catch (_) {
      return null;
    }
  }

  async function deleteMirroredSave(slotId = 'all') {
    if (!isNativePlatform()) return false;
    const Filesystem = getPlugin('Filesystem');
    if (!Filesystem || typeof Filesystem.deleteFile !== 'function') return false;
    const maxSlots = Math.max(
      10,
      (root.AppMonetization && typeof root.AppMonetization.getMaxSaveSlots === 'function')
        ? Number(root.AppMonetization.getMaxSaveSlots()) || 10
        : 10
    );
    const targets = slotId === 'all'
      ? Array.from({ length: maxSlots }, (_, i) => i + 1)
      : [Number(slotId) || 1];
    for (const sid of targets) {
      try {
        await Filesystem.deleteFile({
          path: `${NATIVE_BACKUP_DIR}/slot_${sid}.json`,
          directory: 'DATA'
        });
      } catch (_) {}
    }
    return true;
  }

  async function shareJsonBackupFile(filename, jsonStr, title = 'サッカークラブ経営日誌 バックアップ') {
    if (!isNativePlatform()) return false;
    const Filesystem = getPlugin('Filesystem');
    const Share = getPlugin('Share');
    if (!Filesystem || !Share || typeof Filesystem.writeFile !== 'function' || typeof Share.share !== 'function') {
      return false;
    }
    try {
      const writeRes = await Filesystem.writeFile({
        path: filename,
        data: jsonStr,
        directory: 'CACHE',
        encoding: 'utf8'
      });
      const fileUri = writeRes && writeRes.uri;
      if (!fileUri) return false;
      await Share.share({
        title,
        text: 'セーブデータのバックアップファイルです。',
        url: fileUri,
        dialogTitle: title
      });
      return true;
    } catch (err) {
      if (err && (err.name === 'AbortError' || String(err.message || '').toLowerCase().includes('cancel'))) {
        return true;
      }
      return false;
    }
  }

  function tryLockPortraitOrientation() {
    try {
      const orient = (typeof screen !== 'undefined' && screen) ? screen.orientation : null;
      if (orient && typeof orient.lock === 'function') {
        const res = orient.lock('portrait');
        if (res && typeof res.catch === 'function') res.catch(() => {});
      }
    } catch (_) {}
  }

  function initNativeBridge() {
    // Web / PWA / Android 等の対応環境で縦画面ロックを試行（iOS Safari は CSS オーバーレイで補完）
    tryLockPortraitOrientation();
    if (typeof window !== 'undefined' && !window._portraitLockGestureBound) {
      window._portraitLockGestureBound = true;
      window.addEventListener('pointerdown', tryLockPortraitOrientation, { once: true, passive: true });
    }
    if (!isNativePlatform()) return;

    // 1. StatusBar をダークテーマに統一
    const StatusBar = getPlugin('StatusBar');
    if (StatusBar) {
      try {
        if (typeof StatusBar.setStyle === 'function') {
          StatusBar.setStyle({ style: 'DARK' });
        }
        if (typeof StatusBar.setBackgroundColor === 'function') {
          StatusBar.setBackgroundColor({ color: '#121417' });
        }
      } catch (_) {}
    }

    // 2. 画面準備完了後にスプラッシュを滑らかに閉じる
    const SplashScreen = getPlugin('SplashScreen');
    if (SplashScreen && typeof SplashScreen.hide === 'function') {
      const hideSplash = () => {
        try { SplashScreen.hide({ fadeOutDuration: 220 }); } catch (_) {}
      };
      if (document.readyState === 'complete') {
        setTimeout(hideSplash, 120);
      } else {
        window.addEventListener('load', () => setTimeout(hideSplash, 120), { once: true });
      }
    }

    // 3. バックグラウンド移行時の即時セーブ＆音声停止（iOSタスクキル対策）
    const AppPlugin = getPlugin('App');
    if (AppPlugin && typeof AppPlugin.addListener === 'function') {
      try {
        AppPlugin.addListener('appStateChange', (stateInfo) => {
          const isActive = Boolean(stateInfo && stateInfo.isActive);
          if (!isActive) {
            if (root.SoundEngine && typeof root.SoundEngine.pauseForBackground === 'function') {
              try { root.SoundEngine.pauseForBackground(); } catch (_) {}
            }
            if (typeof root.flushPendingAutoSave === 'function') {
              try { root.flushPendingAutoSave(); } catch (_) {}
            } else if (typeof root.saveGameToStorage === 'function' && root.gameState && root.gameState.hasStartedOnce) {
              try { root.saveGameToStorage(true); } catch (_) {}
            }
          } else {
            if (root.SoundEngine && typeof root.SoundEngine.resumeFromForeground === 'function') {
              try { root.SoundEngine.resumeFromForeground(); } catch (_) {}
            }
          }
        });
      } catch (_) {}
    }
  }

  root.AppNative = {
    APP_VERSION,
    isNativePlatform,
    isNativeIos,
    hapticImpact,
    hapticNotification,
    hapticSelection,
    mirrorSaveToNative,
    readMirroredSave,
    deleteMirroredSave,
    shareJsonBackupFile,
    initNativeBridge
  };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initNativeBridge, { once: true });
    } else {
      initNativeBridge();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
