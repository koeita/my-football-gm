// ==========================================================================
// サウンド管理エンジン（audio.js）
// CC0実録音・本格制作MP3音源 + Web Audio共通ミキサー + シーン別クロスフェード
// ==========================================================================

const AUDIO_MANIFEST = {
  // スタジアム環境音（試合中のみ低中域ざわざわ音をループ再生）
  amb_stadium: {
    src: null,
    channel: 'ambience',
    gain: 0.30,
    loop: true
  },

  // 試合場面SE（先頭無音トリム済みオフセット指定）
  sfx_whistle_short: {
    src: 'assets/audio/sfx_whistle_short.mp3',
    channel: 'se',
    gain: 0.56,
    trimStartSec: 0.024,
    cooldownMs: 160
  },
  sfx_whistle_long: {
    src: 'assets/audio/sfx_whistle_long.mp3',
    channel: 'se',
    gain: 0.56,
    trimStartSec: 0.095,
    maxDurationMs: 2200,
    cooldownMs: 250
  },
  sfx_kick: {
    src: 'assets/audio/sfx_kick.mp3',
    channel: 'se',
    gain: 0.58,
    trimStartSec: 0.024,
    maxDurationMs: 360,
    cooldownMs: 180
  },
  sfx_goal_cheer: {
    src: 'assets/audio/sfx_goal_cheer.mp3',
    channel: 'se',
    gain: 0.85,
    trimStartSec: 0.14,
    cooldownMs: 400
  },
  sfx_crowd_groan: {
    src: 'assets/audio/sfx_crowd_groan.mp3',
    channel: 'se',
    gain: 0.62,
    maxDurationMs: 2600,
    cooldownMs: 300
  },
  sfx_crowd_boo: {
    src: 'assets/audio/sfx_crowd_boo.mp3',
    channel: 'se',
    gain: 0.55,
    trimStartSec: 0.11,
    cooldownMs: 300
  },
  sfx_applause: {
    src: 'assets/audio/sfx_applause.mp3',
    channel: 'se',
    gain: 0.50,
    trimStartSec: 0.36,
    maxDurationMs: 2400,
    cooldownMs: 250
  },

  // UI操作音（ドライ・極短・スポーツ端末風 Web Audio 生成）
  ui_tap: {
    src: null,
    synth: true,
    channel: 'se',
    gain: 0.30,
    cooldownMs: 65
  },
  ui_confirm: {
    src: null,
    synth: true,
    channel: 'se',
    gain: 0.34,
    cooldownMs: 85
  },
  ui_cancel: {
    src: null,
    synth: true,
    channel: 'se',
    gain: 0.28,
    cooldownMs: 80
  },
  ui_page: {
    src: null,
    synth: true,
    channel: 'se',
    gain: 0.24,
    cooldownMs: 120
  },

  // イベント演出音・ジングル（神聖さ・長尺残響を排したシャープなスポーツ風 Web Audio 生成）
  jingle_victory: {
    src: null,
    synth: true,
    channel: 'se',
    gain: 0.44,
    cooldownMs: 400
  },
  jingle_awaken: {
    src: null,
    synth: true,
    channel: 'se',
    gain: 0.42,
    cooldownMs: 400
  },
  sfx_deal: {
    src: null,
    synth: true,
    channel: 'se',
    gain: 0.44,
    cooldownMs: 200
  },
  sfx_notify: {
    src: null,
    synth: true,
    channel: 'se',
    gain: 0.34,
    cooldownMs: 130
  },
  sfx_alert: {
    src: null,
    synth: true,
    channel: 'se',
    gain: 0.40,
    cooldownMs: 180
  }
};

const SCENE_TO_TRACK = {
  title: null,
  prematch: null,
  office: null,
  match: 'amb_stadium',
  silent: null
};

const SE_PRIORITY_KEYS = [
  'sfx_whistle_short',
  'sfx_kick',
  'sfx_goal_cheer',
  'sfx_applause'
];

const SoundEngine = (() => {
  const state = {
    initialized: false,
    unlocked: false,
    pausedByBackground: false,
    currentScene: 'title',
    currentTrackKey: null,
    activeLoopAudio: null,
    activeLoopFadeFactor: 1.0,
    activeLoopNode: null,
    fadingOutLoopNodes: [],
    loopTransitionSeq: 0,
    duckMultiplier: 1.0,
    duckTimerId: null,
    fadeIntervalId: null,
    fadingOutEntries: [],
    sePools: {},
    lastPlayedAt: {},
    lastNonUiSfxAt: 0,
    activeSeTimers: new Set(),
    settings: {
      soundEnabled: true,
      seVolume: 80
    },
    masterGainTarget: 1.0,
    bgmGainTarget: 0.74,
    seGainTarget: 0.74,
    effectiveBgmFactor: 0.74,
    effectiveSeFactor: 0.74,
    audioCtx: null,
    fallbackCtx: null,
    masterGainNode: null,
    masterLimiterNode: null,
    bgmChannelGainNode: null,
    bgmDuckGainNode: null,
    seChannelGainNode: null,
    rawBuffers: {},
    decodedBuffers: {},
    inflightLoads: {},
    bufferLoadStarted: false,
    activeBufferNodes: new Set(),
    pinkNoiseBuffer: null,
    pinkNoiseSampleRate: 0,
    shortNoiseBuffer: null,
    shortNoiseSampleRate: 0,
    lastSfxBackend: null,
    lastLoopBackend: null
  };

  function clampNum(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  /**
   * 人間の聴感に合わせたボリュームカーブ変換（0〜100% -> 0.0〜1.0）
   */
  function volumePercentToGain(pct) {
    const clamped = clampNum(typeof pct === 'number' ? pct : 0, 0, 100);
    if (clamped <= 0) return 0;
    return Math.pow(clamped / 100, 1.35);
  }

  function isHttpEnvironment() {
    if (typeof window === 'undefined' || !window.location) return false;
    return window.location.protocol === 'http:' || window.location.protocol === 'https:';
  }

  function isFastForwardSuppressed(opts) {
    if (opts && opts.allowDuringSkip) return false;
    return typeof isFastForwardingSeason !== 'undefined' && Boolean(isFastForwardingSeason);
  }

  function needsContextResume(ctx) {
    return Boolean(ctx && (ctx.state === 'suspended' || ctx.state === 'interrupted'));
  }

  /**
   * iOS Safari（17+）でマナーモード中もWeb Audio再生を許可するため playback セッションを設定
   */
  function ensurePlaybackAudioSession() {
    try {
      if (typeof navigator !== 'undefined' && navigator.audioSession && state.settings.soundEnabled) {
        if (navigator.audioSession.type !== 'playback') {
          navigator.audioSession.type = 'playback';
        }
      }
    } catch (e) {}
  }

  function ensureCurrentSceneLoopRunning() {
    if (!state.unlocked || state.pausedByBackground || !state.settings.soundEnabled) return;
    const trackKey = SCENE_TO_TRACK[state.currentScene] || null;
    if (!trackKey) return;
    if (!state.currentTrackKey || (!state.activeLoopNode && !state.activeLoopAudio && !state.inflightLoads[trackKey])) {
      startTrackCrossfade(trackKey);
    } else if (state.activeLoopAudio && state.activeLoopAudio.paused && !state.activeLoopNode) {
      state.activeLoopFadeFactor = 1.0;
      applyTrackVolumes();
      safePlayElement(state.activeLoopAudio, state.currentTrackKey, false);
    }
  }

  function ensureAudioContext() {
    if (state.audioCtx) return state.audioCtx;
    if (typeof window === 'undefined') return null;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    try {
      state.audioCtx = new Ctx({ latencyHint: 'interactive' });
    } catch (e) {
      try {
        state.audioCtx = new Ctx();
      } catch (err) {
        return null;
      }
    }
    state.fallbackCtx = state.audioCtx;
    if (typeof state.audioCtx.addEventListener === 'function') {
      state.audioCtx.addEventListener('statechange', () => {
        if (state.audioCtx && state.audioCtx.state === 'running' && state.unlocked && !state.pausedByBackground) {
          applyTrackVolumes();
          ensureCurrentSceneLoopRunning();
        }
      });
    }
    ensureMixerNodes(state.audioCtx);
    return state.audioCtx;
  }

  /**
   * Master / BGM(+Duck) / SE の共通 Web Audio ミキサーノードを構築
   */
  function ensureMixerNodes(ctx) {
    if (!ctx) return false;
    if (state.masterGainNode && state.bgmChannelGainNode && state.bgmDuckGainNode && state.seChannelGainNode) {
      return true;
    }
    try {
      const now = ctx.currentTime;
      const master = ctx.createGain();
      const bgmChan = ctx.createGain();
      const bgmDuck = ctx.createGain();
      const seChan = ctx.createGain();

      master.gain.setValueAtTime(state.masterGainTarget, now);
      bgmChan.gain.setValueAtTime(state.bgmGainTarget, now);
      bgmDuck.gain.setValueAtTime(state.duckMultiplier, now);
      seChan.gain.setValueAtTime(state.seGainTarget, now);

      bgmDuck.connect(bgmChan);
      bgmChan.connect(master);
      seChan.connect(master);

      // マスター出口にリミッター相当の軽量コンプレッサーを挿入して音割れ・クリッピングを防止
      if (typeof ctx.createDynamicsCompressor === 'function') {
        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.setValueAtTime(-4, now);
        limiter.knee.setValueAtTime(6, now);
        limiter.ratio.setValueAtTime(12, now);
        limiter.attack.setValueAtTime(0.003, now);
        limiter.release.setValueAtTime(0.15, now);
        master.connect(limiter);
        limiter.connect(ctx.destination);
        state.masterLimiterNode = limiter;
      } else {
        master.connect(ctx.destination);
        state.masterLimiterNode = null;
      }

      state.masterGainNode = master;
      state.bgmChannelGainNode = bgmChan;
      state.bgmDuckGainNode = bgmDuck;
      state.seChannelGainNode = seChan;
      return true;
    } catch (e) {
      return false;
    }
  }

  function smoothSetGainParam(param, val, ctx, smoothWhenActive = true) {
    if (!param || !ctx) return;
    const safeVal = val <= 0.0005 ? 0 : val;
    if (typeof param._lastTargetVal === 'number' && Math.abs(param._lastTargetVal - safeVal) < 0.0001) {
      return;
    }
    param._lastTargetVal = safeVal;
    const now = ctx.currentTime;
    try {
      const cur = Number.isFinite(param.value) ? clampNum(param.value, 0, 4.0) : safeVal;
      param.cancelScheduledValues(0);
      param.value = safeVal;
      if (smoothWhenActive && safeVal > 0 && Math.abs(cur - safeVal) > 0.001) {
        param.setValueAtTime(cur, now);
        param.linearRampToValueAtTime(safeVal, now + 0.02);
      }
    } catch (e) {
      param.value = safeVal;
    }
  }

  function decodeBufferIfPossible(key) {
    const raw = state.rawBuffers[key];
    if (!raw || state.decodedBuffers[key]) return Promise.resolve(state.decodedBuffers[key] || null);
    const ctx = ensureAudioContext();
    if (!ctx || typeof ctx.decodeAudioData !== 'function') return Promise.resolve(null);
    try {
      const copy = raw.slice(0);
      return ctx.decodeAudioData(copy).then(audioBuf => {
        if (audioBuf) {
          state.decodedBuffers[key] = audioBuf;
          delete state.rawBuffers[key];
        }
        return audioBuf || null;
      }).catch(() => null);
    } catch (e) {
      return Promise.resolve(null);
    }
  }

  function createStadiumMurmurBuffer(ctx) {
    if (!ctx) return null;
    try {
      const sr = ctx.sampleRate || 44100;
      const durSec = 6.0;
      const len = Math.floor(sr * durSec);
      const buf = ctx.createBuffer(2, len, sr);
      const fadeSamples = Math.floor(sr * 0.6);
      for (let ch = 0; ch < 2; ch++) {
        const raw = new Float32Array(len + fadeSamples);
        // Paul Kellet のピンクノイズ近似 + 低中域ワンポールバンドパス（女性の甲高い声域を排除し、落ち着いた観衆のざわめきのみ生成）
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        let lp1 = 0, lp2 = 0, hp = 0, prevIn = 0;
        const lpAlpha = 0.145; // 動的ローパスで通常520Hz・期待時1350Hzまで開閉できるよう中域を保持
        const hpAlpha = 0.985; // 超低域DCカット
        let seed = (ch + 1) * 1234567;
        const nextRand = () => {
          seed = (seed * 16807) % 2147483647;
          return ((seed - 1) / 2147483646) * 2 - 1;
        };
        for (let i = 0; i < raw.length; i++) {
          const white = nextRand();
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.085;
          b6 = white * 0.115926;

          lp1 += lpAlpha * (pink - lp1);
          lp2 += lpAlpha * (lp1 - lp2);
          hp = hpAlpha * (hp + lp2 - prevIn);
          prevIn = lp2;

          // 周期に同期した緩やかなスタジアムのうねり（シームレスループ対応）
          const phase = (i / len) * Math.PI * 2;
          const swell = 0.84 + 0.12 * Math.sin(phase + ch * 1.1) + 0.05 * Math.sin(phase * 2 + ch * 0.7);
          raw[i] = hp * swell * 2.4;
        }
        const out = buf.getChannelData(ch);
        for (let i = 0; i < len; i++) {
          if (i < fadeSamples) {
            const w = i / fadeSamples;
            out[i] = raw[i] * w + raw[len + i] * (1 - w);
          } else {
            out[i] = raw[i];
          }
        }
      }
      return buf;
    } catch (e) {
      return null;
    }
  }

  function fetchAndDecodeTrack(key) {
    const def = AUDIO_MANIFEST[key];
    if (!def) return Promise.resolve(null);
    if (key === 'amb_stadium') {
      if (state.decodedBuffers[key]) return Promise.resolve(state.decodedBuffers[key]);
      const murmurBuf = createStadiumMurmurBuffer(ensureAudioContext());
      if (murmurBuf) {
        state.decodedBuffers[key] = murmurBuf;
        return Promise.resolve(murmurBuf);
      }
      return Promise.resolve(null);
    }
    if (!def.src || typeof fetch !== 'function') return Promise.resolve(null);
    if (state.decodedBuffers[key]) return Promise.resolve(state.decodedBuffers[key]);
    if (state.inflightLoads[key]) return state.inflightLoads[key];

    const p = fetch(def.src).then(resp => {
      if (!resp || !resp.ok) return null;
      return resp.arrayBuffer();
    }).then(arrBuf => {
      if (!arrBuf) return null;
      state.rawBuffers[key] = arrBuf;
      return decodeBufferIfPossible(key);
    }).catch(() => null).finally(() => {
      delete state.inflightLoads[key];
    });

    state.inflightLoads[key] = p;
    return p;
  }

  function preloadSeBuffers() {
    if (state.bufferLoadStarted || !isHttpEnvironment()) return;
    state.bufferLoadStarted = true;
    const prioritySet = new Set(SE_PRIORITY_KEYS);
    const restSeKeys = Object.keys(AUDIO_MANIFEST).filter(k => AUDIO_MANIFEST[k].src && !AUDIO_MANIFEST[k].loop && !prioritySet.has(k));
    const loopKeys = Object.keys(AUDIO_MANIFEST).filter(k => AUDIO_MANIFEST[k].src && AUDIO_MANIFEST[k].loop);
    const currentLoopKey = SCENE_TO_TRACK[state.currentScene];
    const batch1 = currentLoopKey
      ? [...SE_PRIORITY_KEYS, currentLoopKey]
      : [...SE_PRIORITY_KEYS];
    const remainingLoops = loopKeys.filter(k => k !== currentLoopKey);

    Promise.all(batch1.map(fetchAndDecodeTrack)).then(() => {
      return Promise.all(restSeKeys.map(fetchAndDecodeTrack));
    }).then(() => {
      return Promise.all(remainingLoops.map(fetchAndDecodeTrack));
    }).catch(() => {});
  }

  function preloadSeFallbackElements() {
    if (typeof Audio === 'undefined' || isHttpEnvironment()) return;
    const allSeKeys = Object.keys(AUDIO_MANIFEST).filter(k => AUDIO_MANIFEST[k].src && !AUDIO_MANIFEST[k].loop);
    allSeKeys.forEach(key => {
      if (!state.sePools[key]) state.sePools[key] = [];
      if (state.sePools[key].length === 0) {
        const audio = createAudioElement(key);
        if (audio) {
          audio.addEventListener('error', () => playSoftFallbackTone(AUDIO_MANIFEST[key]), { once: true });
          state.sePools[key].push(audio);
        }
      }
    });
  }

  /**
   * appSettings からサウンドON/OFF・効果音音量（単一スライダー）を同期
   */
  function syncFromSettings() {
    if (typeof appSettings === 'object' && appSettings) {
      state.settings.soundEnabled = appSettings.soundEnabled !== false;
      state.settings.seVolume = typeof appSettings.seVolume === 'number'
        ? clampNum(appSettings.seVolume, 0, 100)
        : 80;
    }

    const enabledFactor = state.settings.soundEnabled ? 1.0 : 0.0;
    const seFactor = volumePercentToGain(state.settings.seVolume);

    state.masterGainTarget = Number(enabledFactor.toFixed(4));
    state.bgmGainTarget = Number(seFactor.toFixed(4));
    state.seGainTarget = Number(seFactor.toFixed(4));
    state.effectiveBgmFactor = Number((enabledFactor * seFactor).toFixed(4));
    state.effectiveSeFactor = Number((enabledFactor * seFactor).toFixed(4));
    if (state.settings.soundEnabled) {
      ensurePlaybackAudioSession();
    }
    applyTrackVolumes();
    if (state.settings.soundEnabled && state.unlocked && !state.pausedByBackground) {
      ensureCurrentSceneLoopRunning();
    }
  }

  function getChannelScale(channel) {
    if (channel === 'bgm') {
      return state.effectiveBgmFactor * state.duckMultiplier;
    }
    if (channel === 'ambience') {
      return state.effectiveBgmFactor;
    }
    return state.effectiveSeFactor;
  }

  function computeEffectiveGain(key, extraScale = 1.0, maxGain = 1.0) {
    const def = AUDIO_MANIFEST[key];
    if (!def) return 0;
    return clampNum(def.gain * getChannelScale(def.channel) * extraScale, 0, maxGain);
  }

  function computeEffectiveVolume(key, extraScale = 1.0) {
    return computeEffectiveGain(key, extraScale, 1.0);
  }

  function stopAllActiveBufferNodes() {
    state.activeBufferNodes.forEach(entry => {
      try { entry.source.stop(); } catch (e) {}
      try { entry.source.disconnect(); } catch (e) {}
      try { entry.gainNode.disconnect(); } catch (e) {}
    });
    state.activeBufferNodes.clear();
  }

  /**
   * 共通ミキサー GainNode と HTMLAudio フォールバック双方へ現在の音量を即時反映
   */
  function applyTrackVolumes() {
    if (state.audioCtx && ensureMixerNodes(state.audioCtx)) {
      const ctx = state.audioCtx;
      const loopDef = state.activeLoopNode ? AUDIO_MANIFEST[state.activeLoopNode.key] : null;
      const bgmActive = Boolean(loopDef && (loopDef.channel === 'bgm' || loopDef.channel === 'ambience'));
      const seActive = Boolean(state.activeBufferNodes.size > 0);
      const anyActive = Boolean(bgmActive || seActive);

      smoothSetGainParam(state.masterGainNode.gain, state.masterGainTarget, ctx, anyActive);
      smoothSetGainParam(state.bgmChannelGainNode.gain, state.bgmGainTarget, ctx, bgmActive);
      smoothSetGainParam(state.bgmDuckGainNode.gain, state.duckMultiplier, ctx, bgmActive);
      smoothSetGainParam(state.seChannelGainNode.gain, state.seGainTarget, ctx, seActive);
    }

    if (!state.settings.soundEnabled || state.effectiveSeFactor <= 0.0005) {
      stopAllActiveBufferNodes();
    }

    if (state.activeLoopAudio && state.currentTrackKey) {
      const targetVol = computeEffectiveVolume(state.currentTrackKey, state.activeLoopFadeFactor);
      state.activeLoopAudio.muted = targetVol <= 0.001;
      state.activeLoopAudio.volume = targetVol;
      if (targetVol <= 0.001 && !state.activeLoopAudio.paused) {
        state.activeLoopAudio.pause();
      } else if (
        targetVol > 0.001
        && state.unlocked
        && !state.pausedByBackground
        && state.activeLoopAudio.paused
        && !state.activeLoopNode
      ) {
        safePlayElement(state.activeLoopAudio, state.currentTrackKey, false);
      }
    }

    state.fadingOutEntries.forEach(entry => {
      if (entry && entry.audio && entry.key) {
        const vol = computeEffectiveVolume(entry.key, entry.fadeFactor);
        entry.audio.muted = vol <= 0.001;
        entry.audio.volume = vol;
      }
    });
  }

  function createAudioElement(key) {
    const def = AUDIO_MANIFEST[key];
    if (!def || !def.src || typeof Audio === 'undefined') return null;
    const audio = new Audio(def.src);
    audio.preload = 'auto';
    audio.loop = Boolean(def.loop);
    return audio;
  }

  function safePlayElement(audio, key, allowFallbackOnError = true) {
    if (!audio) return;
    try {
      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(err => {
          if (err && err.name === 'NotAllowedError') {
            return;
          }
          if (allowFallbackOnError) {
            playSoftFallbackTone(AUDIO_MANIFEST[key]);
          }
        });
      }
    } catch (e) {
      if (allowFallbackOnError) {
        playSoftFallbackTone(AUDIO_MANIFEST[key]);
      }
    }
  }

  /**
   * 万一の音源読込失敗時のみ鳴らす控えめなWeb Audioフォールバック
   */
  function playSoftFallbackTone(def) {
    if (!def || !state.unlocked || !state.settings.soundEnabled || state.effectiveSeFactor <= 0) return;
    if (def.channel === 'bgm' || def.channel === 'ambience') return;
    try {
      const ctx = ensureAudioContext();
      if (!ctx) return;
      if (needsContextResume(ctx)) ctx.resume().catch(() => {});

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.08);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, now);

      const peak = clampNum(def.gain * state.effectiveSeFactor * 0.14, 0.005, 0.12);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    } catch (e) {}
  }

  function applyBgmDuck(durationMs) {
    if (!durationMs || durationMs <= 0) return;
    if (state.duckTimerId) {
      clearTimeout(state.duckTimerId);
      state.duckTimerId = null;
    }
    state.duckMultiplier = 0.42;
    applyTrackVolumes();
    state.duckTimerId = setTimeout(() => {
      state.duckTimerId = null;
      state.duckMultiplier = 1.0;
      applyTrackVolumes();
    }, durationMs);
  }

  function clearLoopFadeTimer() {
    if (state.fadeIntervalId) {
      clearInterval(state.fadeIntervalId);
      state.fadeIntervalId = null;
    }
  }

  function stopFadingEntry(entry) {
    if (!entry || !entry.audio) return;
    try {
      entry.audio.pause();
      entry.audio.currentTime = 0;
    } catch (e) {}
  }

  function fadeOutWebAudioLoopNode(entry, fadeSec = 0.65) {
    if (!entry || !entry.source || !entry.gainNode) return;
    const ctx = state.audioCtx;
    state.fadingOutLoopNodes.push(entry);
    if (!ctx) {
      try { entry.source.stop(); } catch (e) {}
      return;
    }
    try {
      const now = ctx.currentTime;
      const g = entry.gainNode.gain;
      const curVal = Math.max(0.0001, g.value || entry.baseGain || 0.3);
      g.cancelScheduledValues(now);
      g.setValueAtTime(curVal, now);
      g.linearRampToValueAtTime(0.0001, now + fadeSec);
      entry.source.stop(now + fadeSec + 0.02);
    } catch (e) {
      try { entry.source.stop(); } catch (err) {}
    }
  }

  function startWebAudioLoopNode(key, buf, fadeSec = 0.65) {
    const def = AUDIO_MANIFEST[key];
    const ctx = ensureAudioContext();
    if (!def || !buf || !ctx || !ensureMixerNodes(ctx)) return false;
    try {
      if (needsContextResume(ctx) && state.unlocked && !state.pausedByBackground) {
        ctx.resume().catch(() => {});
      }
      const now = ctx.currentTime;
      const source = ctx.createBufferSource();
      source.buffer = buf;
      source.loop = true;

      const gainNode = ctx.createGain();
      const baseGain = clampNum(def.gain, 0, 2.0);
      gainNode.gain.setValueAtTime(0.001, now);
      gainNode.gain.linearRampToValueAtTime(baseGain, now + fadeSec);

      const dest = def.channel === 'bgm'
        ? state.bgmDuckGainNode
        : (def.channel === 'ambience' ? state.bgmChannelGainNode : state.seChannelGainNode);
      let filterNode = null;
      if (key === 'amb_stadium' && typeof ctx.createBiquadFilter === 'function') {
        filterNode = ctx.createBiquadFilter();
        filterNode.type = 'lowpass';
        filterNode.frequency.setValueAtTime(520, now);
        filterNode.Q.setValueAtTime(0.65, now);
        source.connect(filterNode);
        filterNode.connect(gainNode);
      } else {
        source.connect(gainNode);
      }
      gainNode.connect(dest);
      source.start(now, 0);

      const nodeEntry = {
        key,
        baseGain,
        source,
        gainNode,
        filterNode
      };
      source.onended = () => {
        if (state.activeLoopNode === nodeEntry) {
          state.activeLoopNode = null;
        }
        const idx = state.fadingOutLoopNodes.indexOf(nodeEntry);
        if (idx >= 0) state.fadingOutLoopNodes.splice(idx, 1);
        try { source.disconnect(); } catch (e) {}
        if (filterNode) { try { filterNode.disconnect(); } catch (e) {} }
        try { gainNode.disconnect(); } catch (e) {}
      };

      state.activeLoopNode = nodeEntry;
      state.lastLoopBackend = 'webaudio';
      applyTrackVolumes();
      return true;
    } catch (e) {
      return false;
    }
  }

  function startHtmlLoopFallback(trackKey) {
    if (!trackKey) return;
    const nextAudio = createAudioElement(trackKey);
    state.activeLoopAudio = nextAudio;
    state.activeLoopFadeFactor = 0.02;
    if (nextAudio) {
      const vol = computeEffectiveVolume(trackKey, state.activeLoopFadeFactor);
      nextAudio.muted = vol <= 0.001;
      nextAudio.volume = vol;
      if (state.unlocked && !state.pausedByBackground && vol > 0.001) {
        safePlayElement(nextAudio, trackKey, false);
      }
      state.lastLoopBackend = 'htmlaudio';
    }
    ensureHtmlLoopFadeTimer();
  }

  function ensureHtmlLoopFadeTimer() {
    clearLoopFadeTimer();
    const needsFade = Boolean(state.activeLoopAudio || state.fadingOutEntries.length > 0);
    if (!needsFade) return;

    const totalMs = 650;
    const stepMs = 30;
    const stepDelta = stepMs / totalMs;
    state.fadeIntervalId = setInterval(() => {
      let allDone = true;

      if (state.activeLoopAudio && state.activeLoopFadeFactor < 1) {
        state.activeLoopFadeFactor = Math.min(1, state.activeLoopFadeFactor + stepDelta);
        if (state.activeLoopFadeFactor < 1) allDone = false;
      }

      const remaining = [];
      state.fadingOutEntries.forEach(entry => {
        entry.fadeFactor = Math.max(0, entry.fadeFactor - stepDelta * 1.15);
        if (entry.fadeFactor > 0.01) {
          remaining.push(entry);
          allDone = false;
        } else {
          stopFadingEntry(entry);
        }
      });
      state.fadingOutEntries = remaining;
      applyTrackVolumes();

      if (allDone) {
        clearLoopFadeTimer();
      }
    }, stepMs);
  }

  function startTrackCrossfade(nextTrackKey) {
    clearLoopFadeTimer();
    const seq = ++state.loopTransitionSeq;

    if (state.activeLoopNode) {
      const prevNode = state.activeLoopNode;
      state.activeLoopNode = null;
      fadeOutWebAudioLoopNode(prevNode, 0.65);
    }
    if (state.activeLoopAudio && state.currentTrackKey) {
      state.fadingOutEntries.push({
        key: state.currentTrackKey,
        audio: state.activeLoopAudio,
        fadeFactor: state.activeLoopFadeFactor
      });
      state.activeLoopAudio = null;
    }

    state.currentTrackKey = nextTrackKey;
    if (!nextTrackKey) {
      state.activeLoopFadeFactor = 0;
      ensureHtmlLoopFadeTimer();
      return;
    }

    if (nextTrackKey === 'amb_stadium') {
      if (!state.unlocked) {
        ensureHtmlLoopFadeTimer();
        return;
      }
      const murmurBuf = state.decodedBuffers[nextTrackKey] || createStadiumMurmurBuffer(ensureAudioContext());
      if (murmurBuf) {
        state.decodedBuffers[nextTrackKey] = murmurBuf;
        startWebAudioLoopNode(nextTrackKey, murmurBuf, 0.55);
      }
      ensureHtmlLoopFadeTimer();
      return;
    }

    if (isHttpEnvironment()) {
      const fadeSec = nextTrackKey === 'amb_stadium' ? 0.55 : 0.65;
      const cachedBuf = state.decodedBuffers[nextTrackKey];
      if (!state.unlocked) {
        // 初回操作前の待機中もバックグラウンドで事前デコード
        if (!cachedBuf) fetchAndDecodeTrack(nextTrackKey);
        ensureHtmlLoopFadeTimer();
        return;
      }
      if (cachedBuf) {
        if (!startWebAudioLoopNode(nextTrackKey, cachedBuf, fadeSec)) {
          startHtmlLoopFallback(nextTrackKey);
        }
      } else {
        fetchAndDecodeTrack(nextTrackKey).then(buf => {
          if (seq !== state.loopTransitionSeq || state.currentTrackKey !== nextTrackKey) return;
          if (!state.unlocked) return;
          if (buf && startWebAudioLoopNode(nextTrackKey, buf, fadeSec)) return;
          startHtmlLoopFallback(nextTrackKey);
        });
      }
      ensureHtmlLoopFadeTimer();
      return;
    }

    startHtmlLoopFallback(nextTrackKey);
  }

  /**
   * シーンを切り替え、対応するBGM／スタジアム環境音へクロスフェード
   */
  function setScene(sceneKey) {
    if (!Object.prototype.hasOwnProperty.call(SCENE_TO_TRACK, sceneKey)) return;
    state.currentScene = sceneKey;
    const nextTrackKey = SCENE_TO_TRACK[sceneKey];

    if (nextTrackKey === state.currentTrackKey) {
      if (!state.unlocked || !nextTrackKey) return;
      if (state.activeLoopNode) {
        applyTrackVolumes();
        return;
      }
      if (state.activeLoopAudio) {
        if (
          !state.pausedByBackground
          && state.settings.soundEnabled
          && state.activeLoopAudio.paused
          && computeEffectiveVolume(nextTrackKey, 1) > 0.001
        ) {
          state.activeLoopFadeFactor = 1.0;
          applyTrackVolumes();
          safePlayElement(state.activeLoopAudio, nextTrackKey, false);
        }
        return;
      }
      if (!state.inflightLoads[nextTrackKey]) {
        startTrackCrossfade(nextTrackKey);
      }
      return;
    }

    startTrackCrossfade(nextTrackKey);
  }

  function cancelSeAudioFadeTimers(audio) {
    if (!audio) return;
    if (audio._seFadeTimeoutId) {
      clearTimeout(audio._seFadeTimeoutId);
      state.activeSeTimers.delete(audio._seFadeTimeoutId);
      audio._seFadeTimeoutId = null;
    }
    if (audio._seFadeIntervalId) {
      clearInterval(audio._seFadeIntervalId);
      state.activeSeTimers.delete(audio._seFadeIntervalId);
      audio._seFadeIntervalId = null;
    }
  }

  function acquireSeAudio(key) {
    const def = AUDIO_MANIFEST[key];
    if (!def) return null;
    if (!state.sePools[key]) {
      state.sePools[key] = [];
    }
    const pool = state.sePools[key];
    let audio = pool.find(el => el.paused || el.ended);
    if (!audio && pool.length < 3) {
      audio = createAudioElement(key);
      if (audio) {
        audio.addEventListener('error', () => playSoftFallbackTone(def), { once: true });
        pool.push(audio);
      }
    }
    if (!audio && pool.length > 0) {
      audio = pool[0];
    }
    if (audio) cancelSeAudioFadeTimers(audio);
    return audio;
  }

  function scheduleSeMaxDurationFade(audio, key, maxDurationMs, initialScale) {
    cancelSeAudioFadeTimers(audio);
    const fadeWindow = Math.min(450, Math.floor(maxDurationMs * 0.35));
    const startFadeAt = Math.max(80, maxDurationMs - fadeWindow);
    const t1 = setTimeout(() => {
      state.activeSeTimers.delete(t1);
      if (audio) audio._seFadeTimeoutId = null;
      if (!audio || audio.paused) return;
      const steps = 8;
      const stepWait = Math.max(20, Math.floor(fadeWindow / steps));
      let idx = 0;
      const fadeIv = setInterval(() => {
        idx += 1;
        const frac = Math.max(0, 1 - (idx / steps));
        audio.volume = computeEffectiveVolume(key, initialScale * frac);
        if (idx >= steps || audio.paused) {
          clearInterval(fadeIv);
          state.activeSeTimers.delete(fadeIv);
          if (audio) audio._seFadeIntervalId = null;
          try {
            audio.pause();
            audio.currentTime = 0;
          } catch (e) {}
        }
      }, stepWait);
      if (audio) audio._seFadeIntervalId = fadeIv;
      state.activeSeTimers.add(fadeIv);
    }, startFadeAt);
    if (audio) audio._seFadeTimeoutId = t1;
    state.activeSeTimers.add(t1);
  }

  function scheduleDuckWithDelay(def, delayMs) {
    if (!def || !def.duckBgmMs) return;
    if (delayMs > 20) {
      const duckT = setTimeout(() => {
        state.activeSeTimers.delete(duckT);
        if (!state.pausedByBackground) applyBgmDuck(def.duckBgmMs);
      }, delayMs);
      state.activeSeTimers.add(duckT);
    } else {
      applyBgmDuck(def.duckBgmMs);
    }
  }

  function getOrCreatePinkNoiseBuffer(ctx) {
    if (!ctx) return null;
    const sr = ctx.sampleRate || 44100;
    if (state.pinkNoiseBuffer && state.pinkNoiseSampleRate === sr) {
      return state.pinkNoiseBuffer;
    }
    const len = Math.floor(sr * 3.5);
    const buffer = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const out = buffer.getChannelData(ch);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
        out[i] = clampNum(pink, -1.0, 1.0);
      }
    }
    state.pinkNoiseBuffer = buffer;
    state.pinkNoiseSampleRate = sr;
    return buffer;
  }

  function playGoalCheerRoarLayers(ctx, buf, offsetSec, startTime, nodeGain) {
    let layerCount = 0;
    const attachAndTrack = (source, gainNode) => {
      layerCount += 1;
      const entry = { source, gainNode };
      state.activeBufferNodes.add(entry);
      source.onended = () => {
        state.activeBufferNodes.delete(entry);
        try { source.disconnect(); } catch (e) {}
        try { gainNode.disconnect(); } catch (e) {}
      };
    };

    // 1. 実録音（sfx_goal_cheer.mp3）を素直に再生（過度なEQ・合成ノイズ・ピッチずらしを撤去）
    const mainSrc = ctx.createBufferSource();
    mainSrc.buffer = buf;
    const mainGain = ctx.createGain();
    mainGain.gain.setValueAtTime(0.001, startTime);
    mainGain.gain.linearRampToValueAtTime(nodeGain, startTime + 0.012);
    mainSrc.connect(mainGain);
    mainGain.connect(state.seChannelGainNode);
    attachAndTrack(mainSrc, mainGain);
    mainSrc.start(startTime, offsetSec);

    // 2. 実録音拍手（デコード済みの場合のみ軽く重ねて余韻を添える）
    const applauseBuf = state.decodedBuffers.sfx_applause;
    if (applauseBuf) {
      const appDef = AUDIO_MANIFEST.sfx_applause || {};
      const appOffset = clampNum(appDef.trimStartSec || 0, 0, Math.max(0, applauseBuf.duration - 0.1));
      const appStart = startTime + 0.20;
      const appSrc = ctx.createBufferSource();
      appSrc.buffer = applauseBuf;
      const appGain = ctx.createGain();
      appGain.gain.setValueAtTime(0.001, appStart);
      appGain.gain.linearRampToValueAtTime(nodeGain * 0.28, appStart + 0.14);
      appGain.gain.linearRampToValueAtTime(0.0001, appStart + 2.4);
      appSrc.connect(appGain);
      appGain.connect(state.seChannelGainNode);
      attachAndTrack(appSrc, appGain);
      appSrc.start(appStart, appOffset);
      appSrc.stop(appStart + 2.45);
    }

    state.lastGoalCheerLayerCount = layerCount;
  }

  function playBufferSfx(key, def, extraScale, delayMs, maxDurationMs) {
    const buf = state.decodedBuffers[key];
    const ctx = ensureAudioContext();
    if (!buf || !ctx || !ensureMixerNodes(ctx) || state.pausedByBackground) return false;
    try {
      if (needsContextResume(ctx)) {
        ctx.resume().catch(() => {});
      }
      const offsetSec = clampNum(def.trimStartSec || 0, 0, Math.max(0, buf.duration - 0.03));
      const playableSec = Math.max(0.03, buf.duration - offsetSec);
      const startTime = ctx.currentTime + Math.max(0, delayMs || 0) / 1000;
      // チャンネル音量(Master * SE)はseChannelGainNode/masterGainNodeが適用するため二重掛けしない
      const nodeGain = clampNum(def.gain * extraScale, 0, 1.5);
      if (nodeGain <= 0.001) return true;

      if (key === 'sfx_goal_cheer') {
        playGoalCheerRoarLayers(ctx, buf, offsetSec, startTime, nodeGain);
        scheduleDuckWithDelay(def, delayMs || 0);
        state.lastSfxBackend = 'webaudio_goal';
        return true;
      }

      const source = ctx.createBufferSource();
      source.buffer = buf;
      // キック音の単調さを和らげるためわずかにピッチ揺らぎを付与
      if (key === 'sfx_kick' && source.playbackRate) {
        source.playbackRate.value = 0.93 + Math.random() * 0.14;
      }
      const gainNode = ctx.createGain();
      if (offsetSec > 0) {
        gainNode.gain.setValueAtTime(0.001, startTime);
        gainNode.gain.linearRampToValueAtTime(nodeGain, startTime + 0.004);
      } else {
        gainNode.gain.setValueAtTime(nodeGain, startTime);
      }

      const entry = { source, gainNode };
      state.activeBufferNodes.add(entry);
      source.onended = () => {
        state.activeBufferNodes.delete(entry);
        try { source.disconnect(); } catch (e) {}
        try { gainNode.disconnect(); } catch (e) {}
      };

      source.connect(gainNode);
      gainNode.connect(state.seChannelGainNode);
      scheduleDuckWithDelay(def, delayMs || 0);

      if (maxDurationMs && maxDurationMs > 200) {
        const limitSec = Math.min(playableSec, maxDurationMs / 1000);
        const fadeWindow = Math.min(0.45, limitSec * 0.35);
        const fadeStart = startTime + Math.max(0.04, limitSec - fadeWindow);
        const stopTime = startTime + limitSec;
        gainNode.gain.setValueAtTime(nodeGain, Math.max(startTime + 0.005, fadeStart));
        gainNode.gain.linearRampToValueAtTime(0.0001, stopTime);
        source.start(startTime, offsetSec);
        source.stop(stopTime + 0.02);
      } else {
        source.start(startTime, offsetSec);
      }

      state.lastSfxBackend = 'webaudio';
      return true;
    } catch (e) {
      return false;
    }
  }

  function playHtmlFallbackSfx(key, def, extraScale, delayMs, maxDurationMs) {
    const playNow = () => {
      if (state.pausedByBackground) return;
      const audio = acquireSeAudio(key);
      if (!audio) return;
      const offsetSec = clampNum(def.trimStartSec || 0, 0, 10);
      const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
      const safeOffset = dur > 0.05 ? Math.min(offsetSec, Math.max(0, dur - 0.03)) : offsetSec;
      try {
        audio.currentTime = safeOffset;
      } catch (e) {}
      const vol = computeEffectiveVolume(key, extraScale);
      audio.muted = vol <= 0.001;
      audio.volume = vol;
      if (def.duckBgmMs) {
        applyBgmDuck(def.duckBgmMs);
      }
      safePlayElement(audio, key, true);
      state.lastSfxBackend = 'htmlaudio';
      if (maxDurationMs && maxDurationMs > 200) {
        scheduleSeMaxDurationFade(audio, key, maxDurationMs, extraScale);
      }
    };

    if (delayMs && delayMs > 0) {
      const delayTimer = setTimeout(() => {
        state.activeSeTimers.delete(delayTimer);
        playNow();
      }, delayMs);
      state.activeSeTimers.add(delayTimer);
    } else {
      playNow();
    }
  }

  /**
   * 効果音・イベント演出音・ジングルを再生（Web Audio共通ミキサー経由でゼロ遅延再生）
   */
  function getOrCreateShortNoiseBuffer(ctx) {
    if (!ctx) return null;
    const sr = ctx.sampleRate || 44100;
    if (state.shortNoiseBuffer && state.shortNoiseSampleRate === sr) {
      return state.shortNoiseBuffer;
    }
    const len = Math.max(256, Math.floor(sr * 0.14));
    const buf = ctx.createBuffer(1, len, sr);
    const out = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      out[i] = Math.random() * 2 - 1;
    }
    state.shortNoiseBuffer = buf;
    state.shortNoiseSampleRate = sr;
    return buf;
  }

  /**
   * UI・通知・アラート・成約・ジングル用のドライなスポーツ端末風 Web Audio 音源
   * （神聖さ・長いリバーブ・電話音質を排し、短く引き締まった質感に統一）
   */
  function playSynthesizedSfx(key, def, extraScale = 1.0, delayMs = 0) {
    const ctx = ensureAudioContext();
    if (!ctx || !ensureMixerNodes(ctx) || state.pausedByBackground) return false;
    try {
      if (needsContextResume(ctx)) {
        ctx.resume().catch(() => {});
      }
      const dest = state.seChannelGainNode || ctx.destination;
      const t0 = ctx.currentTime + Math.max(0, delayMs || 0) / 1000;
      const base = clampNum((def.gain || 0.35) * extraScale, 0, 1.0);
      if (base <= 0.001) return true;

      const scheduleTone = (type, fStart, fEnd, startOff, dur, peak, lpFreq = 0) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        const st = t0 + startOff;
        osc.type = type;
        osc.frequency.setValueAtTime(fStart, st);
        if (fEnd && fEnd !== fStart) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(40, fEnd), st + dur);
        }
        g.gain.setValueAtTime(0.0001, st);
        g.gain.linearRampToValueAtTime(peak, st + Math.min(0.008, dur * 0.2));
        g.gain.exponentialRampToValueAtTime(0.0001, st + dur);

        if (lpFreq > 0 && typeof ctx.createBiquadFilter === 'function') {
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(lpFreq, st);
          lp.Q.setValueAtTime(0.7, st);
          osc.connect(lp);
          lp.connect(g);
        } else {
          osc.connect(g);
        }
        g.connect(dest);
        osc.onended = () => {
          try { osc.disconnect(); } catch (e) {}
          try { g.disconnect(); } catch (e) {}
        };
        osc.start(st);
        osc.stop(st + dur + 0.015);
      };

      const scheduleNoiseBurst = (startOff, dur, peak, filterType, fStart, fEnd, q = 1.0) => {
        const nBuf = getOrCreateShortNoiseBuffer(ctx);
        if (!nBuf) return;
        const src = ctx.createBufferSource();
        src.buffer = nBuf;
        const g = ctx.createGain();
        const st = t0 + startOff;
        g.gain.setValueAtTime(0.0001, st);
        g.gain.linearRampToValueAtTime(peak, st + Math.min(0.004, dur * 0.25));
        g.gain.exponentialRampToValueAtTime(0.0001, st + dur);
        const flt = ctx.createBiquadFilter();
        flt.type = filterType;
        flt.frequency.setValueAtTime(fStart, st);
        if (fEnd && fEnd !== fStart) {
          flt.frequency.exponentialRampToValueAtTime(Math.max(80, fEnd), st + dur);
        }
        flt.Q.setValueAtTime(q, st);
        src.connect(flt);
        flt.connect(g);
        g.connect(dest);
        src.onended = () => {
          try { src.disconnect(); } catch (e) {}
          try { flt.disconnect(); } catch (e) {}
          try { g.disconnect(); } catch (e) {}
        };
        src.start(st, 0);
        src.stop(st + dur + 0.015);
      };

      switch (key) {
        case 'ui_tap':
          // 極短・ドライなソフトクリック
          scheduleNoiseBurst(0, 0.024, base * 0.48, 'lowpass', 1900, 900, 0.8);
          scheduleTone('triangle', 320, 175, 0, 0.042, base * 0.42, 1400);
          break;
        case 'ui_confirm':
          // 引き締まった2段決定クリック
          scheduleTone('triangle', 440, 440, 0, 0.048, base * 0.48, 2200);
          scheduleTone('triangle', 587.3, 587.3, 0.045, 0.068, base * 0.56, 2400);
          break;
        case 'ui_cancel':
          // 低く静かな戻り音（旧1.23s → 0.095s）
          scheduleTone('sine', 330, 210, 0, 0.095, base * 0.52, 1100);
          break;
        case 'ui_page':
          // 軽いタブスライド音（旧0.63s/無音0.25s → 0.085s）
          scheduleNoiseBurst(0, 0.085, base * 0.42, 'bandpass', 720, 1450, 1.3);
          break;
        case 'sfx_notify':
          // 落ち着いたスポーツ端末2音（ベル・チャイム感なし）
          scheduleTone('triangle', 523.25, 523.25, 0, 0.075, base * 0.46, 1800);
          scheduleTone('triangle', 659.25, 659.25, 0.085, 0.11, base * 0.50, 1900);
          break;
        case 'sfx_alert':
          // タイトでクリアな注意音（旧8000Hz電話音質から卒業）
          scheduleTone('triangle', 293.66, 285, 0, 0.11, base * 0.58, 1250);
          scheduleTone('triangle', 261.63, 246.94, 0.125, 0.15, base * 0.62, 1150);
          break;
        case 'sfx_deal':
          // 契約スタンプ風のシャープな成約音（旧3.5s → 0.42s）
          scheduleTone('sine', 155, 68, 0, 0.12, base * 0.68, 420);
          scheduleNoiseBurst(0, 0.04, base * 0.30, 'bandpass', 1100, 650, 1.0);
          scheduleTone('triangle', 392.0, 392.0, 0.04, 0.24, base * 0.32, 1600);
          scheduleTone('triangle', 493.88, 493.88, 0.07, 0.28, base * 0.30, 1700);
          scheduleTone('triangle', 587.33, 587.33, 0.10, 0.32, base * 0.34, 1800);
          break;
        case 'jingle_awaken':
          // 速報・ハイライトアイキャッチ風の短い上昇3音（旧4.75s → 0.72s）
          scheduleTone('sine', 146.83, 92, 0, 0.14, base * 0.55, 380);
          scheduleTone('sawtooth', 293.66, 293.66, 0.02, 0.14, base * 0.24, 1350);
          scheduleTone('sawtooth', 369.99, 369.99, 0.14, 0.16, base * 0.26, 1500);
          scheduleTone('sawtooth', 440.0, 440.0, 0.27, 0.36, base * 0.30, 1650);
          scheduleTone('triangle', 220.0, 220.0, 0.27, 0.34, base * 0.22, 900);
          break;
        case 'jingle_victory':
          // ドライで力強いスポーツ中継風ジングル（旧6.35s → 1.25s）
          scheduleTone('sine', 130.81, 60, 0, 0.16, base * 0.65, 340);
          scheduleTone('sine', 130.81, 60, 0.34, 0.18, base * 0.60, 340);
          scheduleTone('sawtooth', 261.63, 261.63, 0, 0.16, base * 0.22, 1200);
          scheduleTone('sawtooth', 329.63, 329.63, 0.17, 0.15, base * 0.24, 1350);
          scheduleTone('sawtooth', 392.0, 392.0, 0.34, 0.20, base * 0.26, 1500);
          scheduleTone('sawtooth', 523.25, 523.25, 0.54, 0.58, base * 0.28, 1750);
          scheduleTone('triangle', 392.0, 392.0, 0.54, 0.55, base * 0.24, 1300);
          scheduleTone('triangle', 261.63, 261.63, 0.54, 0.55, base * 0.26, 900);
          break;
        default:
          return false;
      }

      state.lastSfxBackend = 'webaudio_synth';
      return true;
    } catch (e) {
      return false;
    }
  }

  function playSfx(key, opts = {}) {
    const def = AUDIO_MANIFEST[key];
    if (!def) return false;
    if (isFastForwardSuppressed(opts)) return false;

    const extraScale = typeof opts.volumeScale === 'number' ? clampNum(opts.volumeScale, 0, 1.5) : 1.0;
    const targetGain = computeEffectiveGain(key, extraScale, 1.5);
    if (!state.settings.soundEnabled || targetGain <= 0.0005) return false;

    const now = Date.now();
    const cooldown = typeof opts.cooldownMs === 'number' ? opts.cooldownMs : (def.cooldownMs || 50);
    if (now - (state.lastPlayedAt[key] || 0) < cooldown) {
      return false;
    }
    state.lastPlayedAt[key] = now;
    if (!key.startsWith('ui_') || key === 'ui_confirm' || key === 'ui_page') {
      state.lastNonUiSfxAt = now;
    }

    if (!state.unlocked) return false;

    const delayMs = typeof opts.delayMs === 'number' ? Math.max(0, opts.delayMs) : 0;
    if (def.synth) {
      return playSynthesizedSfx(key, def, extraScale, delayMs);
    }
    const maxDurationMs = opts.maxDurationMs || def.maxDurationMs || 0;
    if (playBufferSfx(key, def, extraScale, delayMs, maxDurationMs)) {
      return true;
    }
    playHtmlFallbackSfx(key, def, extraScale, delayMs, maxDurationMs);
    return true;
  }

  function unlock() {
    const wasUnlocked = state.unlocked;
    state.unlocked = true;
    ensurePlaybackAudioSession();
    const ctx = ensureAudioContext();
    const wasSuspendedOrInterrupted = needsContextResume(ctx);

    if (ctx && wasSuspendedOrInterrupted && typeof ctx.resume === 'function') {
      ctx.resume().then(() => {
        if (!state.pausedByBackground) {
          applyTrackVolumes();
          ensureCurrentSceneLoopRunning();
        }
      }).catch(() => {});
    }
    if (!wasUnlocked || wasSuspendedOrInterrupted) {
      if (ctx) {
        try {
          const silentBuf = ctx.createBuffer(1, 1, ctx.sampleRate || 44100);
          const src = ctx.createBufferSource();
          src.buffer = silentBuf;
          src.connect(ctx.destination);
          src.start(0);
        } catch (e) {}
      }
    }
    if (!wasUnlocked) {
      Object.keys(state.rawBuffers).forEach(k => decodeBufferIfPossible(k));
      syncFromSettings();
      ensureCurrentSceneLoopRunning();
    } else {
      if (Object.keys(state.rawBuffers).length > 0) {
        Object.keys(state.rawBuffers).forEach(k => decodeBufferIfPossible(k));
      }
      if (!state.pausedByBackground && state.settings.soundEnabled) {
        ensureCurrentSceneLoopRunning();
      }
    }
  }

  function handleBackgroundPause() {
    state.pausedByBackground = true;
    if (state.activeSeTimers && state.activeSeTimers.size > 0) {
      state.activeSeTimers.forEach(tid => { clearTimeout(tid); clearInterval(tid); });
      state.activeSeTimers.clear();
    }
    if (state.duckTimerId) {
      clearTimeout(state.duckTimerId);
      state.duckTimerId = null;
    }
    stopAllActiveBufferNodes();
    if (state.audioCtx && state.audioCtx.state === 'running' && typeof state.audioCtx.suspend === 'function') {
      state.audioCtx.suspend().catch(() => {});
    }
    if (state.activeLoopAudio && !state.activeLoopAudio.paused) {
      state.activeLoopAudio.pause();
    }
    state.fadingOutEntries.forEach(entry => stopFadingEntry(entry));
    state.fadingOutEntries = [];
  }

  function handleForegroundResume() {
    state.pausedByBackground = false;
    ensurePlaybackAudioSession();
    if (state.unlocked && state.settings.soundEnabled && needsContextResume(state.audioCtx)) {
      state.audioCtx.resume().then(() => {
        applyTrackVolumes();
        ensureCurrentSceneLoopRunning();
      }).catch(() => {});
    }
    applyTrackVolumes();
  }

  function isCancelControl(btn) {
    if (!btn) return false;
    if (btn.classList.contains('btn-modal-close')) return true;
    const id = btn.id || '';
    if (id.startsWith('btn-close-') || id.startsWith('btn-cancel-')) return true;
    const label = (btn.textContent || '').trim();
    return label === '閉じる' || label === 'キャンセル' || label === '✕';
  }

  function shouldSkipAutoUiSfx(btn) {
    if (!btn || btn.disabled) return true;
    if (btn.hasAttribute('data-no-auto-ui-sfx') || btn.hasAttribute('data-offer-accept')) return true;
    const id = btn.id || '';
    const skipIds = new Set([
      'btn-panel-quick-result',
      'btn-precheck-quick-result',

      'btn-advance-day',
      'btn-office-primary-cta',
      'btn-test-sound-se',
      'btn-confirm-sponsor-modal',
      'btn-submit-neg-offer',
      'btn-incoming-accept',
      'btn-match-resume-second-half'
    ]);
    if (skipIds.has(id)) return true;
    return (Date.now() - state.lastNonUiSfxAt) < 95;
  }

  function bindGlobalUiSoundDelegation() {
    if (typeof document === 'undefined' || document._hasAudioUiDelegation) return;
    document._hasAudioUiDelegation = true;

    const handleUserGesture = () => {
      if (!state.unlocked || needsContextResume(state.audioCtx)) {
        unlock();
      }
    };
    document.addEventListener('pointerdown', handleUserGesture, { capture: true, passive: true });
    document.addEventListener('touchstart', handleUserGesture, { capture: true, passive: true });
    document.addEventListener('touchend', handleUserGesture, { capture: true, passive: true });
    document.addEventListener('keydown', handleUserGesture, { capture: true, passive: true });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) handleBackgroundPause();
      else handleForegroundResume();
    });
    window.addEventListener('pagehide', handleBackgroundPause);

    document.addEventListener('click', (e) => {
      if (!state.unlocked || needsContextResume(state.audioCtx)) unlock();
      const target = e.target && e.target.closest
        ? e.target.closest('button, [role="button"], .clickable-player-name, .gm-duty-row')
        : null;
      if (!target || shouldSkipAutoUiSfx(target)) return;
      if (isCancelControl(target)) {
        playSfx('ui_cancel');
      } else {
        playSfx('ui_tap');
      }
    }, true);
  }

  function init() {
    if (state.initialized) return;
    state.initialized = true;
    syncFromSettings();
    preloadSeBuffers();
    preloadSeFallbackElements();
    bindGlobalUiSoundDelegation();
  }

  function getDebugState() {
    let decodedSeCount = 0;
    let decodedLoopCount = 0;
    Object.keys(state.decodedBuffers).forEach(k => {
      if (AUDIO_MANIFEST[k] && AUDIO_MANIFEST[k].loop) decodedLoopCount += 1;
      else decodedSeCount += 1;
    });

    let activeLoopVolume = 0;
    if (state.activeLoopNode && state.currentTrackKey) {
      const def = AUDIO_MANIFEST[state.currentTrackKey];
      const base = def ? def.gain : 0;
      const duck = (def && def.channel === 'bgm') ? state.duckMultiplier : 1;
      activeLoopVolume = Number((base * getChannelScale(def ? def.channel : 'bgm') * duck).toFixed(4));
    } else if (state.activeLoopAudio) {
      activeLoopVolume = Number((state.activeLoopAudio.muted ? 0 : state.activeLoopAudio.volume).toFixed(4));
    }

    return {
      initialized: state.initialized,
      unlocked: state.unlocked,
      pausedByBackground: state.pausedByBackground,
      currentScene: state.currentScene,
      currentTrackKey: state.currentTrackKey,
      settings: { ...state.settings },
      effectiveBgmFactor: state.effectiveBgmFactor,
      effectiveSeFactor: state.effectiveSeFactor,
      masterGainTarget: state.masterGainTarget,
      bgmGainTarget: state.bgmGainTarget,
      seGainTarget: state.seGainTarget,
      masterGainValue: state.masterGainNode ? Number(state.masterGainNode.gain.value.toFixed(4)) : state.masterGainTarget,
      bgmGainValue: state.bgmChannelGainNode ? Number(state.bgmChannelGainNode.gain.value.toFixed(4)) : state.bgmGainTarget,
      seGainValue: state.seChannelGainNode ? Number(state.seChannelGainNode.gain.value.toFixed(4)) : state.seGainTarget,
      decodedBufferCount: decodedSeCount + decodedLoopCount,
      decodedSeCount,
      decodedLoopCount,
      preloadedFallbackCount: Object.keys(state.sePools).length,
      audioContextState: state.audioCtx ? state.audioCtx.state : 'none',
      lastSfxBackend: state.lastSfxBackend,
      lastGoalCheerLayerCount: state.lastGoalCheerLayerCount || 0,
      lastLoopBackend: state.lastLoopBackend,
      activeLoopVolume,
      lastPlayedAt: { ...state.lastPlayedAt }
    };
  }

  /**
   * 記者会見用の軽量なカメラ連続シャッターSEをWeb Audio APIで合成再生する
   */
  function playCameraShutter(burstCount = 3) {
    if (!state.settings.soundEnabled || !state.unlocked || state.pausedByBackground) return false;
    if (isFastForwardSuppressed({})) return false;
    const ctx = ensureAudioContext();
    if (!ctx) return false;

    const scale = typeof getChannelScale === 'function' ? getChannelScale('se') : 0.7;
    if (scale <= 0) return false;
    const usesSeChannel = Boolean(state.seChannelGainNode);
    const vol = usesSeChannel ? 0.16 : clampNum(0.16 * scale, 0.001, 0.22);
    const bursts = Math.round(clampNum(burstCount, 1, 4));
    const sampleRate = ctx.sampleRate || 44100;
    const durSec = 0.026;
    const frameCount = Math.max(256, Math.floor(sampleRate * durSec));
    const buf = ctx.createBuffer(1, frameCount, sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < frameCount; i++) {
      const env = Math.pow(1 - i / frameCount, 2.2);
      ch[i] = (Math.random() * 2 - 1) * env;
    }

    const dest = state.seChannelGainNode || ctx.destination;
    const now = ctx.currentTime;
    for (let b = 0; b < bursts; b++) {
      const startAt = now + b * 0.095;
      const src = ctx.createBufferSource();
      src.buffer = buf;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(b % 2 === 0 ? 3200 : 2800, startAt);
      bp.Q.setValueAtTime(1.4, startAt);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.linearRampToValueAtTime(vol, startAt + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + durSec);

      src.connect(bp);
      bp.connect(gain);
      gain.connect(dest);
      src.start(startAt);
      src.stop(startAt + durSec + 0.005);
    }
    return true;
  }

  let lastCrowdAnticipationAt = 0;

  /**
   * 試合中の観衆ボルテージ（0.0=通常ザワザワ 〜 1.0=シュート直前の盛り上がり）をシームレスに制御
   */
  function setCrowdExcitement(level = 0) {
    const lv = clampNum(Number(level) || 0, 0, 1);
    const entry = state.activeLoopNode;
    const ctx = state.audioCtx;
    if (!entry || entry.key !== 'amb_stadium' || !ctx) return false;
    try {
      const now = ctx.currentTime;
      const targetGain = clampNum(entry.baseGain * (1.0 + lv * 1.45), 0.05, 1.25);
      entry.gainNode.gain.setTargetAtTime(targetGain, now, lv > 0.15 ? 0.18 : 0.35);
      if (entry.filterNode && entry.filterNode.frequency) {
        const targetFreq = 520 + lv * 830; // 甲高い声域を抑えた落ち着いた帯域 520Hz -> 1350Hz
        entry.filterNode.frequency.setTargetAtTime(targetFreq, now, lv > 0.15 ? 0.18 : 0.35);
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  /**
   * シュートを打てそうな場面での「オオオ…！」という観衆の期待スウェル音（低中域ノイズ合成）
   */
  function playCrowdAnticipationSwell(intensity = 0.8) {
    if (!state.settings.soundEnabled || !state.unlocked || state.pausedByBackground) return false;
    if (isFastForwardSuppressed({})) return false;
    const nowMs = Date.now();
    if (nowMs - lastCrowdAnticipationAt < 2200) return false;
    const ctx = ensureAudioContext();
    if (!ctx) return false;
    const scale = typeof getChannelScale === 'function' ? getChannelScale('ambience') : 0.7;
    if (scale <= 0) return false;
    lastCrowdAnticipationAt = nowMs;

    try {
      const durSec = 1.9;
      const pinkBuf = getOrCreatePinkNoiseBuffer(ctx);
      if (!pinkBuf) return false;
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = pinkBuf;
      const maxOffset = Math.max(0, pinkBuf.duration - durSec - 0.1);
      const randOffset = maxOffset > 0 ? Math.random() * maxOffset : 0;

      // 人の声の低い母音「オ〜」帯域（控えめなフィルター＆音量）
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(320, now);
      bp.frequency.exponentialRampToValueAtTime(540, now + 0.95);
      bp.frequency.exponentialRampToValueAtTime(380, now + durSec);
      bp.Q.setValueAtTime(0.95, now);

      const gain = ctx.createGain();
      const peak = clampNum(0.11 * clampNum(intensity, 0.4, 1.0), 0.04, 0.14);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.55);
      gain.gain.setValueAtTime(peak * 0.9, now + 1.15);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durSec);

      const dest = state.bgmChannelGainNode || state.seChannelGainNode || ctx.destination;
      src.connect(bp);
      bp.connect(gain);
      gain.connect(dest);
      src.start(now, randOffset);
      src.stop(now + durSec + 0.05);
      return true;
    } catch (e) {
      return false;
    }
  }

  return {
    init,
    unlock,
    setScene,
    playSfx,
    playCameraShutter,
    setCrowdExcitement,
    playCrowdAnticipationSwell,
    syncFromSettings,
    getDebugState,
    manifest: AUDIO_MANIFEST
  };
})();

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => SoundEngine.init());
  } else {
    SoundEngine.init();
  }
}
