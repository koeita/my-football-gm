// ==========================================================================
// サウンド管理エンジン（audio.js）
// 軽量AAC(.m4a) BGM・環境音 + MP3効果音 + Web Audio共通ミキサー + シーン別クロスフェード
// ==========================================================================

const AUDIO_MANIFEST = {
  // タイトル画面BGM（軽量AAC / シームレスループ加工済み・オンデマンド読込）
  bgm_title: {
    src: 'assets/audio/bgm_title.m4a',
    channel: 'bgm',
    gain: 0.30,
    loop: true
  },
  // ホーム／経営・試合前画面BGM（軽量AAC / シームレスループ加工済み・オンデマンド読込）
  bgm_office: {
    src: 'assets/audio/bgm_office.m4a',
    channel: 'bgm',
    gain: 0.26,
    loop: true
  },
  // スタジアム環境音（assets/audio/amb_stadium.m4a 実録音ループ再生）
  amb_stadium: {
    src: 'assets/audio/amb_stadium.m4a',
    channel: 'ambience',
    gain: 0.34,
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
    gain: 1.38,
    trimStartSec: 0.14,
    maxDurationMs: 2800,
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

  // UI操作音（Kenney Interface Sounds / CC0 実音源・低めピッチ・控えめ音量）
  ui_tap: {
    src: 'assets/audio/ui_tap.wav',
    channel: 'se',
    gain: 0.30,
    playbackRate: 0.65,
    cooldownMs: 60
  }
};

// ==========================================================================
// 拡張リアル歓声スロット（assets/audio/ に配置するだけで自動検出・自動有効化）
// 未配置時は404を静かにスキップし、既存音源へシームレスにフォールバックする
// ==========================================================================
const OPTIONAL_CROWD_LAYERS = {
  amb_stadium_excite: {
    src: 'assets/audio/amb_stadium_excite.m4a',
    role: 'excite',
    gain: 0.54
  },
  amb_stadium_chant: {
    src: 'assets/audio/amb_stadium_chant.m4a',
    role: 'chant',
    gain: 0.30
  }
};

const OPTIONAL_CROWD_VARIANTS = {
  sfx_goal_cheer: [
    'assets/audio/sfx_goal_cheer_1.mp3',
    'assets/audio/sfx_goal_cheer_2.mp3',
    'assets/audio/sfx_goal_cheer_3.mp3'
  ],
  sfx_goal_away: [
    'assets/audio/sfx_goal_away.mp3'
  ],
  sfx_crowd_groan: [
    'assets/audio/sfx_crowd_groan_1.mp3',
    'assets/audio/sfx_crowd_groan_2.mp3'
  ],
  sfx_crowd_boo: [
    'assets/audio/sfx_crowd_boo_1.mp3'
  ],
  sfx_applause: [
    'assets/audio/sfx_applause_1.mp3'
  ]
};

const SCENE_TO_TRACK = {
  title: 'bgm_title',
  prematch: 'bgm_office',
  office: 'bgm_office',
  match: 'amb_stadium',
  silent: null
};

const SE_PRIORITY_KEYS = [
  'ui_tap',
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
    bgmSuppressReasons: new Set(),
    settings: {
      soundEnabled: true,
      bgmVolume: 60,
      seVolume: 80
    },
    masterGainTarget: 1.0,
    bgmGainTarget: 0.5015,
    seGainTarget: 0.74,
    effectiveBgmFactor: 0.5015,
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
    optionalProbeDone: false,
    optionalLayerBuffers: {}, // { amb_stadium_excite: AudioBuffer, amb_stadium_chant: AudioBuffer }
    optionalVariantBuffers: {}, // { sfx_goal_cheer: AudioBuffer[], ... }
    lastVariantIdx: {},
    activeCrowdSubLayers: [], // [{ key, role, baseGain, source, gainNode, filterNode }]
    stadiumReverbSendNode: null,
    stadiumReverbConvolver: null,
    stadiumReverbReturnNode: null,
    stadiumAcoustics: {
      capacity: 32000,
      attendanceRatio: 0.86,
      crowdDensity: 0.92,
      reverbWet: 0.22,
      reverbDecaySec: 1.55,
      lowShelfDb: 2.0,
      isBigMatch: false,
      isHomePlayer: true
    },
    crowdMomentum: 0, // -1.0(アウェイ優勢) .. +1.0(ホーム優勢)
    crowdScoreDiff: 0, // homeScore - awayScore
    crowdExcitementLevel: 0,
    awayGoalSilenceUntil: 0,
    goalChantBoostUntil: 0,
    bufferLoadStarted: false,
    activeBufferNodes: new Set(),
    pinkNoiseBuffer: null,
    pinkNoiseSampleRate: 0,
    shortNoiseBuffer: null,
    shortNoiseSampleRate: 0,
    lastSfxBackend: null,
    lastLoopBackend: null,
    pressAmbienceActive: false,
    pressAmbienceMood: 'normal',
    pressAmbienceEntry: null,
    lastShutterAt: 0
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
    const proto = window.location.protocol;
    return proto === 'http:' || proto === 'https:' || proto === 'capacitor:' || proto === 'ionic:';
  }

  function isFastForwardSuppressed(opts) {
    if (opts && opts.allowDuringSkip) return false;
    return typeof isFastForwardingSeason !== 'undefined' && Boolean(isFastForwardingSeason);
  }

  function needsContextResume(ctx) {
    return Boolean(ctx && (ctx.state === 'suspended' || ctx.state === 'interrupted'));
  }

  /**
   * iOS Safari（17+）でマナーモード（サイレントスイッチ）に従うよう ambient セッションを設定
   */
  function ensurePlaybackAudioSession() {
    try {
      // iOSサイレントスイッチ（マナーモード）に従い、他アプリの音楽を止めない ambient を使用
      if (typeof navigator !== 'undefined' && navigator.audioSession) {
        if (navigator.audioSession.type !== 'ambient') {
          navigator.audioSession.type = 'ambient';
        }
      }
    } catch (e) {}
  }

  function resolveEffectiveTrackKey(sceneKey) {
    const rawKey = SCENE_TO_TRACK[sceneKey] || null;
    if (!rawKey) return null;
    const def = AUDIO_MANIFEST[rawKey];
    if (def && def.channel === 'bgm' && state.bgmSuppressReasons.size > 0) {
      return null;
    }
    return rawKey;
  }

  function ensureCurrentSceneLoopRunning() {
    if (!state.unlocked || state.pausedByBackground || !state.settings.soundEnabled) return;
    const trackKey = resolveEffectiveTrackKey(state.currentScene);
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
      ensureStadiumReverbNodes(ctx);
      return true;
    } catch (e) {
      return false;
    }
  }

  /**
   * 屋外・半屋根サッカースタジアム特性の軽量インパルス応答（IR）を生成
   */
  function createStadiumImpulseBuffer(ctx, decaySec = 1.55) {
    if (!ctx) return null;
    try {
      const sr = ctx.sampleRate || 44100;
      const safeDecay = clampNum(Number(decaySec) || 1.55, 0.7, 2.6);
      const len = Math.max(1024, Math.floor(sr * safeDecay));
      const buf = ctx.createBuffer(2, len, sr);
      // 初期反射（スタンド壁面・屋根からの返り：35ms〜145ms）
      const earlyTaps = [
        { ms: 38, gL: 0.42, gR: 0.28 },
        { ms: 64, gL: 0.26, gR: 0.38 },
        { ms: 96, gL: 0.22, gR: 0.20 },
        { ms: 138, gL: 0.14, gR: 0.18 }
      ];
      for (let ch = 0; ch < 2; ch++) {
        const out = buf.getChannelData(ch);
        let seed = (ch + 1) * 9876543;
        const nextRand = () => {
          seed = (seed * 16807) % 2147483647;
          return ((seed - 1) / 2147483646) * 2 - 1;
        };
        let lp = 0;
        for (let i = 0; i < len; i++) {
          const t = i / len;
          // 高域ほど速く減衰するスタジアム空気吸収モデル
          const alpha = clampNum(0.32 * (1 - t * 0.78), 0.04, 0.32);
          const n = nextRand();
          lp += alpha * (n - lp);
          const env = Math.pow(1 - t, 2.65);
          out[i] = lp * env * 0.55;
        }
        for (let ti = 0; ti < earlyTaps.length; ti++) {
          const tap = earlyTaps[ti];
          const idx = Math.floor((tap.ms / 1000) * sr);
          if (idx > 0 && idx < len) {
            out[idx] += (ch === 0 ? tap.gL : tap.gR) * 0.36;
          }
        }
      }
      return buf;
    } catch (e) {
      return null;
    }
  }

  function ensureStadiumReverbNodes(ctx) {
    if (!ctx || !state.seChannelGainNode) return false;
    if (state.stadiumReverbSendNode && state.stadiumReverbConvolver && state.stadiumReverbReturnNode) {
      return true;
    }
    if (typeof ctx.createConvolver !== 'function') return false;
    try {
      const now = ctx.currentTime;
      const sendNode = ctx.createGain();
      const convolver = ctx.createConvolver();
      const retNode = ctx.createGain();
      const ir = createStadiumImpulseBuffer(ctx, state.stadiumAcoustics.reverbDecaySec || 1.55);
      if (ir) convolver.buffer = ir;
      sendNode.gain.setValueAtTime(1.0, now);
      retNode.gain.setValueAtTime(clampNum(state.stadiumAcoustics.reverbWet || 0.22, 0, 0.55), now);
      sendNode.connect(convolver);
      convolver.connect(retNode);
      retNode.connect(state.seChannelGainNode);
      state.stadiumReverbSendNode = sendNode;
      state.stadiumReverbConvolver = convolver;
      state.stadiumReverbReturnNode = retNode;
      return true;
    } catch (e) {
      return false;
    }
  }

  function sendToStadiumReverb(ctx, sourceNode, amount = 0.22, extraNodes = null) {
    if (!ctx || !sourceNode || !state.stadiumReverbSendNode || state.currentScene !== 'match') return null;
    const safeAmt = clampNum(Number(amount) || 0, 0, 0.9);
    if (safeAmt <= 0.005) return null;
    try {
      const tap = ctx.createGain();
      tap.gain.setValueAtTime(safeAmt, ctx.currentTime);
      sourceNode.connect(tap);
      tap.connect(state.stadiumReverbSendNode);
      if (Array.isArray(extraNodes)) extraNodes.push(tap);
      return tap;
    } catch (e) {
      return null;
    }
  }

  function fetchOptionalBuffer(url) {
    if (!url || typeof fetch !== 'function') return Promise.resolve(null);
    return fetch(url).then(resp => {
      if (!resp || !resp.ok) return null;
      return resp.arrayBuffer();
    }).then(arrBuf => {
      if (!arrBuf || arrBuf.byteLength < 256) return null;
      const ctx = ensureAudioContext();
      if (!ctx || typeof ctx.decodeAudioData !== 'function') return null;
      return ctx.decodeAudioData(arrBuf.slice(0)).catch(() => null);
    }).catch(() => null);
  }

  function probeOptionalCrowdAssets() {
    if (state.optionalProbeDone || !isHttpEnvironment()) return;
    state.optionalProbeDone = true;

    // 1. 常時同期レイヤー（excite / chant）を静かに検出
    Object.keys(OPTIONAL_CROWD_LAYERS).forEach((layerKey) => {
      const def = OPTIONAL_CROWD_LAYERS[layerKey];
      fetchOptionalBuffer(def.src).then((buf) => {
        if (!buf) return;
        state.optionalLayerBuffers[layerKey] = buf;
        if (state.currentScene === 'match' && state.activeLoopNode && state.activeLoopNode.key === 'amb_stadium') {
          startSingleCrowdSubLayer(state.audioCtx, layerKey, buf, 0.6);
          updateCrowdLayerMix();
        }
      });
    });

    // 2. ゴール歓声・アウェイゴール・ため息・ブーイング・拍手バリエーションを静かに検出
    Object.keys(OPTIONAL_CROWD_VARIANTS).forEach((baseKey) => {
      const urls = OPTIONAL_CROWD_VARIANTS[baseKey] || [];
      urls.forEach((url) => {
        fetchOptionalBuffer(url).then((buf) => {
          if (!buf) return;
          if (!Array.isArray(state.optionalVariantBuffers[baseKey])) {
            state.optionalVariantBuffers[baseKey] = [];
          }
          state.optionalVariantBuffers[baseKey].push(buf);
        });
      });
    });
  }

  function pickOptionalVariantBuffer(baseKey) {
    const list = state.optionalVariantBuffers[baseKey];
    if (!Array.isArray(list) || list.length === 0) return null;
    if (list.length === 1) return list[0];
    const prev = typeof state.lastVariantIdx[baseKey] === 'number' ? state.lastVariantIdx[baseKey] : -1;
    let idx = Math.floor(Math.random() * list.length);
    if (idx === prev) idx = (idx + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
    state.lastVariantIdx[baseKey] = idx;
    return list[idx];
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
    if (!def || !def.src || typeof fetch !== 'function') return Promise.resolve(null);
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
    // 初期通信量とメモリ消費を抑えるため、ループ音源は現在のシーン分のみ先読みし、
    // 他のBGM・環境音はシーン遷移時にオンデマンドで読み込み・デコードする
    const currentLoopKey = SCENE_TO_TRACK[state.currentScene];
    const batch1 = currentLoopKey
      ? [...SE_PRIORITY_KEYS, currentLoopKey]
      : [...SE_PRIORITY_KEYS];

    Promise.all(batch1.map(fetchAndDecodeTrack)).then(() => {
      return Promise.all(restSeKeys.map(fetchAndDecodeTrack));
    }).then(() => {
      probeOptionalCrowdAssets();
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
   * appSettings からサウンドON/OFF・BGM音量・効果音音量を同期
   */
  function syncFromSettings() {
    if (typeof appSettings === 'object' && appSettings) {
      state.settings.soundEnabled = appSettings.soundEnabled !== false;
      state.settings.bgmVolume = typeof appSettings.bgmVolume === 'number'
        ? clampNum(appSettings.bgmVolume, 0, 100)
        : 60;
      state.settings.seVolume = typeof appSettings.seVolume === 'number'
        ? clampNum(appSettings.seVolume, 0, 100)
        : 80;
    }

    const enabledFactor = state.settings.soundEnabled ? 1.0 : 0.0;
    const bgmFactor = volumePercentToGain(state.settings.bgmVolume);
    const seFactor = volumePercentToGain(state.settings.seVolume);

    state.masterGainTarget = Number(enabledFactor.toFixed(4));
    state.bgmGainTarget = Number(bgmFactor.toFixed(4));
    state.seGainTarget = Number(seFactor.toFixed(4));
    state.effectiveBgmFactor = Number((enabledFactor * bgmFactor).toFixed(4));
    state.effectiveSeFactor = Number((enabledFactor * seFactor).toFixed(4));
    if (state.settings.soundEnabled) {
      ensurePlaybackAudioSession();
    }
    applyTrackVolumes();
    if (state.pressAmbienceActive) {
      if (state.settings.soundEnabled && state.unlocked && !state.pausedByBackground) {
        startOrUpdatePressAmbienceNode();
      } else {
        stopPressAmbienceNode(true);
      }
    }
    if (state.settings.soundEnabled && state.unlocked && !state.pausedByBackground) {
      ensureCurrentSceneLoopRunning();
    }
  }

  function getChannelScale(channel) {
    if (channel === 'bgm') {
      return state.effectiveBgmFactor * state.duckMultiplier;
    }
    if (channel === 'ambience') {
      return state.effectiveSeFactor;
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
      const bgmActive = Boolean(loopDef && loopDef.channel === 'bgm');
      const seActive = Boolean(state.activeBufferNodes.size > 0 || state.pressAmbienceEntry || (loopDef && loopDef.channel !== 'bgm'));
      const anyActive = Boolean(bgmActive || seActive);

      smoothSetGainParam(state.masterGainNode.gain, state.masterGainTarget, ctx, anyActive);
      smoothSetGainParam(state.bgmChannelGainNode.gain, state.bgmGainTarget, ctx, bgmActive);
      smoothSetGainParam(state.bgmDuckGainNode.gain, state.duckMultiplier, ctx, bgmActive);
      smoothSetGainParam(state.seChannelGainNode.gain, state.seGainTarget, ctx, seActive);
    }

    if (!state.settings.soundEnabled || state.effectiveSeFactor <= 0.0005) {
      stopPressAmbienceNode(true);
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

  function stopCrowdSubLayers(fadeSec = 0.55) {
    const layers = state.activeCrowdSubLayers.slice();
    state.activeCrowdSubLayers = [];
    const ctx = state.audioCtx;
    layers.forEach((ly) => {
      if (!ly || !ly.source || !ly.gainNode) return;
      if (!ctx || fadeSec <= 0.02) {
        try { ly.source.stop(); } catch (e) {}
        return;
      }
      try {
        const now = ctx.currentTime;
        const g = ly.gainNode.gain;
        const curVal = Math.max(0.0001, g.value || 0.001);
        g.cancelScheduledValues(now);
        g.setValueAtTime(curVal, now);
        g.linearRampToValueAtTime(0.0001, now + fadeSec);
        ly.source.stop(now + fadeSec + 0.03);
      } catch (e) {
        try { ly.source.stop(); } catch (_) {}
      }
    });
  }

  function startSingleCrowdSubLayer(ctx, layerKey, buf, fadeSec = 0.65) {
    if (!ctx || !buf || !state.seChannelGainNode) return false;
    if (state.activeCrowdSubLayers.some(l => l && l.key === layerKey)) return true;
    const def = OPTIONAL_CROWD_LAYERS[layerKey];
    if (!def) return false;
    try {
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;

      const gainNode = ctx.createGain();
      gainNode.gain.setValueAtTime(0.0001, now);

      let filterNode = null;
      if (typeof ctx.createBiquadFilter === 'function') {
        filterNode = ctx.createBiquadFilter();
        filterNode.type = 'lowpass';
        filterNode.frequency.setValueAtTime(def.role === 'chant' ? 1900 : 2800, now);
        filterNode.Q.setValueAtTime(0.6, now);
        src.connect(filterNode);
        filterNode.connect(gainNode);
      } else {
        src.connect(gainNode);
      }
      gainNode.connect(state.seChannelGainNode);
      const revTap = sendToStadiumReverb(ctx, gainNode, def.role === 'chant' ? 0.30 : 0.22);

      const entry = {
        key: layerKey,
        role: def.role,
        baseGain: def.gain,
        source: src,
        gainNode,
        filterNode,
        revTap
      };
      src.onended = () => {
        const idx = state.activeCrowdSubLayers.indexOf(entry);
        if (idx >= 0) state.activeCrowdSubLayers.splice(idx, 1);
        try { src.disconnect(); } catch (_) {}
        if (filterNode) { try { filterNode.disconnect(); } catch (_) {} }
        if (revTap) { try { revTap.disconnect(); } catch (_) {} }
        try { gainNode.disconnect(); } catch (_) {}
      };
      state.activeCrowdSubLayers.push(entry);
      src.start(now, 0);
      return true;
    } catch (e) {
      return false;
    }
  }

  function startAllAvailableCrowdSubLayers(ctx, fadeSec = 0.65) {
    if (!ctx) return;
    Object.keys(OPTIONAL_CROWD_LAYERS).forEach((layerKey) => {
      const buf = state.optionalLayerBuffers[layerKey];
      if (buf) startSingleCrowdSubLayer(ctx, layerKey, buf, fadeSec);
    });
  }

  function fadeOutWebAudioLoopNode(entry, fadeSec = 0.65) {
    if (entry && entry.key === 'amb_stadium') {
      stopCrowdSubLayers(fadeSec);
    }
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
      const densityScale = key === 'amb_stadium' ? clampNum(state.stadiumAcoustics.crowdDensity || 1.0, 0.45, 1.25) : 1.0;
      const baseGain = clampNum(def.gain * densityScale, 0, 2.0);
      gainNode.gain.setValueAtTime(0.001, now);
      gainNode.gain.linearRampToValueAtTime(baseGain, now + fadeSec);

      const dest = def.channel === 'bgm'
        ? state.bgmDuckGainNode
        : state.seChannelGainNode;
      let filterNode = null;
      let voiceCutNode = null;
      let lowShelfNode = null;
      if (key === 'amb_stadium' && typeof ctx.createBiquadFilter === 'function') {
        // 大型・満員スタジアムほど低域の空気の厚みを補強
        lowShelfNode = ctx.createBiquadFilter();
        lowShelfNode.type = 'lowshelf';
        lowShelfNode.frequency.setValueAtTime(190, now);
        lowShelfNode.gain.setValueAtTime(clampNum(state.stadiumAcoustics.lowShelfDb || 2.0, -1, 5.5), now);

        // 近距離の個人の話し声・叫び声帯域（1.4k〜3.6kHz）を深く削り、遠景の大観衆のうねりへ均す
        voiceCutNode = ctx.createBiquadFilter();
        voiceCutNode.type = 'peaking';
        voiceCutNode.frequency.setValueAtTime(2200, now);
        voiceCutNode.Q.setValueAtTime(0.65, now);
        voiceCutNode.gain.setValueAtTime(-15, now);

        filterNode = ctx.createBiquadFilter();
        filterNode.type = 'lowpass';
        // 普段は落ち着いた遠景ざわめき、シュート前に適度に開いて迫力を出す
        filterNode.frequency.setValueAtTime(1150, now);
        filterNode.Q.setValueAtTime(0.55, now);
        source.connect(lowShelfNode);
        lowShelfNode.connect(voiceCutNode);
        voiceCutNode.connect(filterNode);
        filterNode.connect(gainNode);
      } else {
        source.connect(gainNode);
      }
      gainNode.connect(dest);
      const revTap = key === 'amb_stadium' ? sendToStadiumReverb(ctx, gainNode, 0.18) : null;
      source.start(now, 0);

      const nodeEntry = {
        key,
        baseGain,
        source,
        gainNode,
        filterNode,
        voiceCutNode,
        lowShelfNode,
        revTap
      };
      source.onended = () => {
        if (state.activeLoopNode === nodeEntry) {
          state.activeLoopNode = null;
        }
        const idx = state.fadingOutLoopNodes.indexOf(nodeEntry);
        if (idx >= 0) state.fadingOutLoopNodes.splice(idx, 1);
        try { source.disconnect(); } catch (e) {}
        if (lowShelfNode) { try { lowShelfNode.disconnect(); } catch (e) {} }
        if (voiceCutNode) { try { voiceCutNode.disconnect(); } catch (e) {} }
        if (filterNode) { try { filterNode.disconnect(); } catch (e) {} }
        if (revTap) { try { revTap.disconnect(); } catch (e) {} }
        try { gainNode.disconnect(); } catch (e) {}
        // タイトル離脱後は大型デコード済みPCMバッファを解放してメモリ消費を抑える
        if (key === 'bgm_title' && state.currentTrackKey !== 'bgm_title' && !(state.activeLoopNode && state.activeLoopNode.key === 'bgm_title')) {
          delete state.decodedBuffers.bgm_title;
        }
      };

      state.activeLoopNode = nodeEntry;
      state.lastLoopBackend = 'webaudio';
      if (key === 'amb_stadium') {
        probeOptionalCrowdAssets();
        startAllAvailableCrowdSubLayers(ctx, fadeSec);
        updateCrowdLayerMix();
      }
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
          // amb_stadium.m4a が未配置の場合は飛行機系ノイズを鳴らさず無音で待機
          if (nextTrackKey === 'amb_stadium') return;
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
    const nextTrackKey = resolveEffectiveTrackKey(sceneKey);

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

  /**
   * 3D記者会見などの演出中にBGMのみを一時オフ／解除して元のシーンBGMへ戻す
   */
  function setBgmSuppressed(reason, suppressed) {
    const key = String(reason || 'default');
    const had = state.bgmSuppressReasons.has(key);
    const next = Boolean(suppressed);
    if (had === next) return;
    if (next) state.bgmSuppressReasons.add(key);
    else state.bgmSuppressReasons.delete(key);

    const targetTrack = resolveEffectiveTrackKey(state.currentScene);
    if (targetTrack !== state.currentTrackKey) {
      startTrackCrossfade(targetTrack);
    } else if (targetTrack && state.unlocked && !state.pausedByBackground && state.settings.soundEnabled) {
      ensureCurrentSceneLoopRunning();
    }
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
    const len = Math.floor(sr * 5.0);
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

  function playGoalCheerRoarLayers(ctx, buf, offsetSec, startTime, nodeGain, opts = {}) {
    const isHomeGoal = opts.isHomeGoal !== false;
    const isDramatic = Boolean(opts.isDramatic || state.stadiumAcoustics.isBigMatch);
    const dramaticMul = isDramatic ? 1.18 : 1.0;
    const densityMul = clampNum(state.stadiumAcoustics.crowdDensity || 1.0, 0.55, 1.22);
    const lowShelfDb = clampNum((state.stadiumAcoustics.lowShelfDb || 2.0) + (isDramatic ? 2.0 : 0.8), 0, 7.0);

    let layerCount = 0;
    let activeSources = 0;
    let comp = null;
    const busInput = (typeof ctx.createDynamicsCompressor === 'function')
      ? (() => {
          comp = ctx.createDynamicsCompressor();
          comp.threshold.setValueAtTime(-7, startTime);
          comp.knee.setValueAtTime(10, startTime);
          comp.ratio.setValueAtTime(5, startTime);
          comp.attack.setValueAtTime(0.008, startTime);
          comp.release.setValueAtTime(0.24, startTime);
          comp.connect(state.seChannelGainNode);
          return comp;
        })()
      : state.seChannelGainNode;

    const cleanupRoarGraph = () => {
      if (comp) {
        try { comp.disconnect(); } catch (e) {}
        comp = null;
      }
    };

    const attachAndTrack = (source, gainNode, extraNodes = []) => {
      layerCount += 1;
      activeSources += 1;
      const entry = { source, gainNode, extraNodes };
      state.activeBufferNodes.add(entry);
      source.onended = () => {
        state.activeBufferNodes.delete(entry);
        try { source.disconnect(); } catch (e) {}
        if (Array.isArray(extraNodes)) {
          for (let i = 0; i < extraNodes.length; i++) {
            try { if (extraNodes[i]) extraNodes[i].disconnect(); } catch (e) {}
          }
        }
        try { gainNode.disconnect(); } catch (e) {}
        activeSources -= 1;
        if (activeSources <= 0) cleanupRoarGraph();
      };
    };

    const loopEntry = state.activeLoopNode;
    const ambBuf = state.decodedBuffers.amb_stadium;

    // ------------------------------------------------------------------
    // A. アウェイゴール：ホームスタンドが一瞬静まり返り、アウェイ側から控えめな歓声＋ホームのため息
    // ------------------------------------------------------------------
    if (!isHomeGoal) {
      state.awayGoalSilenceUntil = Date.now() + 3400;
      state.goalRoarHoldUntil = Date.now() + 3000;
      if (loopEntry && loopEntry.key === 'amb_stadium' && loopEntry.gainNode) {
        try {
          // ベース環境音をグッと落としてスタジアムの「一瞬の静寂」を演出
          loopEntry.gainNode.gain.setTargetAtTime(Math.max(0.04, loopEntry.baseGain * 0.32), startTime, 0.08);
          if (loopEntry.filterNode && loopEntry.filterNode.frequency) {
            loopEntry.filterNode.frequency.setTargetAtTime(680, startTime, 0.10);
          }
          const recoverAt = startTime + 3.2;
          loopEntry.gainNode.gain.setTargetAtTime(loopEntry.baseGain, recoverAt, 0.90);
          if (loopEntry.filterNode && loopEntry.filterNode.frequency) {
            loopEntry.filterNode.frequency.setTargetAtTime(1150, recoverAt, 0.90);
          }
        } catch (e) {}
      }
      // チャント・期待レイヤーも一時的に引っ込める
      state.activeCrowdSubLayers.forEach((ly) => {
        if (ly && ly.gainNode) {
          try { ly.gainNode.gain.setTargetAtTime(0.0008, startTime, 0.08); } catch (_) {}
        }
      });

      const awayVarBuf = pickOptionalVariantBuffer('sfx_goal_away');
      const awaySrcBuf = awayVarBuf || buf;
      if (awaySrcBuf) {
        const src = ctx.createBufferSource();
        src.buffer = awaySrcBuf;
        const t0 = startTime + 0.06;
        const limitSec = awayVarBuf ? Math.min(4.8, awayVarBuf.duration) : Math.min(2.4, Math.max(0.6, awaySrcBuf.duration - offsetSec));
        const g = ctx.createGain();
        const peakG = clampNum(nodeGain * (awayVarBuf ? 0.58 : 0.46) * densityMul, 0.08, 1.15);
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(peakG, t0 + 0.09);
        g.gain.setValueAtTime(peakG * 0.86, t0 + Math.max(0.35, limitSec * 0.55));
        g.gain.exponentialRampToValueAtTime(0.0008, t0 + limitSec);

        const extraNodes = [];
        let lastNode = src;
        if (typeof ctx.createBiquadFilter === 'function') {
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(awayVarBuf ? 3400 : 2100, t0);
          lastNode.connect(lp);
          lastNode = lp;
          extraNodes.push(lp);
        }
        if (typeof ctx.createStereoPanner === 'function') {
          const pan = ctx.createStereoPanner();
          // アウェイ側スタンド（やや右寄り）から届く遠近感
          pan.pan.setValueAtTime(0.42, t0);
          lastNode.connect(pan);
          lastNode = pan;
          extraNodes.push(pan);
        }
        lastNode.connect(g);
        g.connect(busInput);
        sendToStadiumReverb(ctx, g, 0.34, extraNodes);
        attachAndTrack(src, g, extraNodes);
        src.start(t0, awayVarBuf ? 0 : offsetSec);
        src.stop(t0 + limitSec + 0.05);
      }

      // 0.32秒後にホーム側スタンドの低いため息・落胆を左寄りから重ねる
      const groanVarBuf = pickOptionalVariantBuffer('sfx_crowd_groan');
      const groanFallbackBuf = groanVarBuf || state.decodedBuffers.sfx_crowd_groan || ambBuf;
      if (groanFallbackBuf) {
        const gStart = startTime + 0.32;
        const gDur = groanVarBuf ? Math.min(2.6, groanVarBuf.duration) : 1.7;
        const gSrc = ctx.createBufferSource();
        gSrc.buffer = groanFallbackBuf;
        if (!groanVarBuf && gSrc.playbackRate) {
          gSrc.playbackRate.setValueAtTime(0.88, gStart);
          gSrc.playbackRate.exponentialRampToValueAtTime(0.72, gStart + gDur * 0.85);
        }
        const gg = ctx.createGain();
        const gPeak = clampNum(nodeGain * (groanVarBuf ? 0.46 : 0.34), 0.04, 0.75);
        gg.gain.setValueAtTime(0.001, gStart);
        gg.gain.linearRampToValueAtTime(gPeak, gStart + 0.16);
        gg.gain.exponentialRampToValueAtTime(0.0008, gStart + gDur);
        const gExtra = [];
        let gLast = gSrc;
        if (typeof ctx.createBiquadFilter === 'function') {
          const glp = ctx.createBiquadFilter();
          glp.type = 'lowpass';
          glp.frequency.setValueAtTime(groanVarBuf ? 2200 : 880, gStart);
          gLast.connect(glp);
          gLast = glp;
          gExtra.push(glp);
        }
        if (typeof ctx.createStereoPanner === 'function') {
          const gPan = ctx.createStereoPanner();
          gPan.pan.setValueAtTime(-0.28, gStart);
          gLast.connect(gPan);
          gLast = gPan;
          gExtra.push(gPan);
        }
        gLast.connect(gg);
        gg.connect(busInput);
        sendToStadiumReverb(ctx, gg, 0.24, gExtra);
        attachAndTrack(gSrc, gg, gExtra);
        gSrc.start(gStart, 0);
        gSrc.stop(gStart + gDur + 0.04);
      }

      if (layerCount === 0) cleanupRoarGraph();
      state.lastGoalCheerLayerCount = layerCount;
      return;
    }

    // ------------------------------------------------------------------
    // B. ホームゴール：0.045秒の「息を呑む間」→ スタジアム大爆発 → チャント・拍手余韻
    // ------------------------------------------------------------------
    const holdMs = isDramatic ? 5600 : 4600;
    state.goalRoarHoldUntil = Date.now() + holdMs;
    state.goalChantBoostUntil = Date.now() + (isDramatic ? 14000 : 10000);
    const eruptAt = startTime + 0.045;

    if (loopEntry && loopEntry.key === 'amb_stadium' && loopEntry.gainNode) {
      const hasCustomGoal = Array.isArray(state.optionalVariantBuffers.sfx_goal_cheer) && state.optionalVariantBuffers.sfx_goal_cheer.length > 0;
      const boostMul = hasCustomGoal ? (isDramatic ? 2.8 : 2.3) : (isDramatic ? 4.8 : 4.0);
      const boostGain = clampNum(loopEntry.baseGain * boostMul, 0.35, 2.0);
      try {
        // 一瞬だけ吸い込む間（0.045s）を入れてから開放するダイナミクス
        loopEntry.gainNode.gain.setTargetAtTime(Math.max(0.06, loopEntry.baseGain * 0.72), startTime, 0.015);
        loopEntry.gainNode.gain.setTargetAtTime(boostGain, eruptAt, 0.045);
        if (loopEntry.filterNode && loopEntry.filterNode.frequency) {
          loopEntry.filterNode.frequency.setTargetAtTime(isDramatic ? 4800 : 4200, eruptAt, 0.055);
        }
        if (loopEntry.voiceCutNode && loopEntry.voiceCutNode.gain) {
          loopEntry.voiceCutNode.gain.setTargetAtTime(-7, eruptAt, 0.06);
        }
        const settleAt = eruptAt + (holdMs / 1000);
        loopEntry.gainNode.gain.setTargetAtTime(loopEntry.baseGain, settleAt, 0.90);
        if (loopEntry.filterNode && loopEntry.filterNode.frequency) {
          loopEntry.filterNode.frequency.setTargetAtTime(1150, settleAt, 0.90);
        }
        if (loopEntry.voiceCutNode && loopEntry.voiceCutNode.gain) {
          loopEntry.voiceCutNode.gain.setTargetAtTime(-15, settleAt, 0.90);
        }
      } catch (e) {}
    }

    // 専用バリエーション音源（sfx_goal_cheer_1..3.mp3）があれば人工的なピッチ重ねを一切せずダイレクト再生！
    const customGoalBuf = pickOptionalVariantBuffer('sfx_goal_cheer');
    if (customGoalBuf) {
      const src = ctx.createBufferSource();
      src.buffer = customGoalBuf;
      const playSec = Math.min(isDramatic ? 6.5 : 5.6, Math.max(1.2, customGoalBuf.duration));
      const g = ctx.createGain();
      const peakG = clampNum(nodeGain * 0.72 * dramaticMul * densityMul, 0.12, 1.55);
      g.gain.setValueAtTime(0.001, eruptAt);
      g.gain.linearRampToValueAtTime(peakG, eruptAt + 0.05);
      g.gain.setValueAtTime(peakG * 0.92, eruptAt + Math.max(0.6, playSec - 1.4));
      g.gain.exponentialRampToValueAtTime(0.0008, eruptAt + playSec);

      const extraNodes = [];
      let lastNode = src;
      if (typeof ctx.createBiquadFilter === 'function') {
        const lowBoost = ctx.createBiquadFilter();
        lowBoost.type = 'lowshelf';
        lowBoost.frequency.setValueAtTime(210, eruptAt);
        lowBoost.gain.setValueAtTime(lowShelfDb, eruptAt);
        lastNode.connect(lowBoost);
        lastNode = lowBoost;
        extraNodes.push(lowBoost);
      }
      lastNode.connect(g);
      g.connect(busInput);
      sendToStadiumReverb(ctx, g, isDramatic ? 0.36 : 0.26, extraNodes);
      attachAndTrack(src, g, extraNodes);
      src.start(eruptAt, 0);
      src.stop(eruptAt + playSec + 0.05);
    } else {
      // フォールバック：既存音源（amb_stadium 2層クリーン重ね + sfx_goal_cheer 先頭ピーク）※旧4重ピッチ重ねのフランジャー感を解消
      if (ambBuf) {
        const dur = Math.max(1.0, ambBuf.duration || 10.0);
        const layers = [
          { offset: (dur * 0.17) % dur, rate: 0.97, gainMul: 0.98, pan: -0.26, delay: 0.0 },
          { offset: (dur * 0.58) % dur, rate: 1.03, gainMul: 0.94, pan: 0.26, delay: 0.025 }
        ];
        layers.forEach((ly) => {
          const src = ctx.createBufferSource();
          src.buffer = ambBuf;
          src.loop = true;
          const t0 = eruptAt + ly.delay;
          if (src.playbackRate) src.playbackRate.setValueAtTime(ly.rate, t0);

          const g = ctx.createGain();
          const peakG = clampNum(nodeGain * ly.gainMul * dramaticMul * densityMul, 0.05, 2.0);
          g.gain.setValueAtTime(0.001, t0);
          g.gain.linearRampToValueAtTime(peakG, t0 + 0.06);
          g.gain.setValueAtTime(peakG * 0.90, t0 + (isDramatic ? 2.8 : 2.2));
          g.gain.exponentialRampToValueAtTime(0.0008, t0 + (isDramatic ? 5.6 : 4.8));

          const extraNodes = [];
          let lastNode = src;
          if (typeof ctx.createBiquadFilter === 'function') {
            const lowBoost = ctx.createBiquadFilter();
            lowBoost.type = 'lowshelf';
            lowBoost.frequency.setValueAtTime(220, t0);
            lowBoost.gain.setValueAtTime(lowShelfDb + 2.5, t0);

            const vCut = ctx.createBiquadFilter();
            vCut.type = 'peaking';
            vCut.frequency.setValueAtTime(2200, t0);
            vCut.Q.setValueAtTime(0.95, t0);
            vCut.gain.setValueAtTime(-9, t0);

            const lp = ctx.createBiquadFilter();
            lp.type = 'lowpass';
            lp.frequency.setValueAtTime(4200, t0);
            lp.Q.setValueAtTime(0.6, t0);

            extraNodes.push(lowBoost, vCut, lp);
            lastNode.connect(lowBoost);
            lowBoost.connect(vCut);
            vCut.connect(lp);
            lastNode = lp;
          }
          if (typeof ctx.createStereoPanner === 'function') {
            const pan = ctx.createStereoPanner();
            pan.pan.setValueAtTime(ly.pan, t0);
            extraNodes.push(pan);
            lastNode.connect(pan);
            lastNode = pan;
          }
          lastNode.connect(g);
          g.connect(busInput);
          sendToStadiumReverb(ctx, g, isDramatic ? 0.34 : 0.24, extraNodes);
          attachAndTrack(src, g, extraNodes);
          src.start(t0, ly.offset);
          src.stop(t0 + (isDramatic ? 5.7 : 4.9));
        });
      }

      if (buf) {
        const cheerSrc = ctx.createBufferSource();
        cheerSrc.buffer = buf;
        const cheerGain = ctx.createGain();
        const limitSec = Math.min(2.35, Math.max(0.5, buf.duration - offsetSec));
        const peakGain = clampNum(nodeGain * (ambBuf ? 0.96 : 1.35) * dramaticMul, 0.1, 2.2);
        cheerGain.gain.setValueAtTime(0.001, eruptAt);
        cheerGain.gain.linearRampToValueAtTime(peakGain, eruptAt + 0.035);
        cheerGain.gain.setValueAtTime(peakGain * 0.90, eruptAt + Math.max(0.25, limitSec - 0.65));
        cheerGain.gain.exponentialRampToValueAtTime(0.0008, eruptAt + limitSec);
        const cheerExtraNodes = [];
        if (typeof ctx.createBiquadFilter === 'function') {
          const clp = ctx.createBiquadFilter();
          clp.type = 'lowpass';
          clp.frequency.setValueAtTime(3800, eruptAt);
          cheerExtraNodes.push(clp);
          cheerSrc.connect(clp);
          clp.connect(cheerGain);
        } else {
          cheerSrc.connect(cheerGain);
        }
        cheerGain.connect(busInput);
        sendToStadiumReverb(ctx, cheerGain, 0.28, cheerExtraNodes);
        attachAndTrack(cheerSrc, cheerGain, cheerExtraNodes);
        cheerSrc.start(eruptAt, offsetSec);
        cheerSrc.stop(eruptAt + limitSec + 0.04);
      }
    }

    // 3. 拍手余韻（カスタム sfx_applause_1 または既存 sfx_applause）
    const customAppBuf = pickOptionalVariantBuffer('sfx_applause');
    const applauseBuf = customAppBuf || state.decodedBuffers.sfx_applause;
    if (applauseBuf) {
      const appDef = AUDIO_MANIFEST.sfx_applause || {};
      const appOffset = customAppBuf ? 0 : clampNum(appDef.trimStartSec || 0, 0, Math.max(0, applauseBuf.duration - 0.1));
      const appStart = eruptAt + 0.35;
      const appDur = Math.min(4.6, Math.max(1.0, applauseBuf.duration - appOffset));
      const appSrc = ctx.createBufferSource();
      appSrc.buffer = applauseBuf;
      const appGain = ctx.createGain();
      appGain.gain.setValueAtTime(0.001, appStart);
      appGain.gain.linearRampToValueAtTime(clampNum(nodeGain * 0.48 * dramaticMul, 0.05, 1.3), appStart + 0.22);
      appGain.gain.setValueAtTime(clampNum(nodeGain * 0.40 * dramaticMul, 0.05, 1.3), appStart + Math.max(0.5, appDur * 0.55));
      appGain.gain.linearRampToValueAtTime(0.0001, appStart + appDur);
      const appExtra = [];
      appSrc.connect(appGain);
      appGain.connect(busInput);
      sendToStadiumReverb(ctx, appGain, 0.22, appExtra);
      attachAndTrack(appSrc, appGain, appExtra);
      appSrc.start(appStart, appOffset);
      appSrc.stop(appStart + appDur + 0.04);
    }

    // チャント層が配置されていればゴール余韻でふわっと立ち上げる
    updateCrowdLayerMix();
    if (layerCount === 0) cleanupRoarGraph();
    state.lastGoalCheerLayerCount = layerCount;
  }

  function playBufferSfx(key, def, extraScale, delayMs, maxDurationMs, opts = {}) {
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
      const nodeGain = clampNum(def.gain * extraScale, 0, 2.0);
      if (nodeGain <= 0.001) return true;

      if (key === 'sfx_goal_cheer') {
        playGoalCheerRoarLayers(ctx, buf, offsetSec, startTime, nodeGain, opts);
        state.lastSfxBackend = 'webaudio_goal';
        return true;
      }

      if (key === 'sfx_crowd_groan' || key === 'sfx_crowd_boo') {
        // 専用の実録音／AI生成バリエーション（sfx_crowd_groan_1..2 / sfx_crowd_boo_1）があればそのままナチュラル再生＋残響！
        const customCrowdBuf = pickOptionalVariantBuffer(key);
        if (customCrowdBuf) {
          const cSrc = ctx.createBufferSource();
          cSrc.buffer = customCrowdBuf;
          const durSec = Math.min(maxDurationMs ? maxDurationMs / 1000 : 3.2, Math.max(0.4, customCrowdBuf.duration));
          const cGain = ctx.createGain();
          const cPeak = clampNum(nodeGain * 0.72 * clampNum(state.stadiumAcoustics.crowdDensity || 1.0, 0.55, 1.2), 0.04, 1.15);
          cGain.gain.setValueAtTime(0.001, startTime);
          cGain.gain.linearRampToValueAtTime(cPeak, startTime + 0.06);
          cGain.gain.setValueAtTime(cPeak * 0.90, startTime + Math.max(0.15, durSec - 0.35));
          cGain.gain.exponentialRampToValueAtTime(0.0008, startTime + durSec);
          const extra = [];
          cSrc.connect(cGain);
          cGain.connect(state.seChannelGainNode);
          sendToStadiumReverb(ctx, cGain, 0.26, extra);
          const entry = { source: cSrc, gainNode: cGain, extraNodes: extra };
          state.activeBufferNodes.add(entry);
          cSrc.onended = () => {
            state.activeBufferNodes.delete(entry);
            try { cSrc.disconnect(); } catch (e) {}
            extra.forEach(n => { try { if (n) n.disconnect(); } catch (_) {} });
            try { cGain.disconnect(); } catch (e) {}
          };
          cSrc.start(startTime, 0);
          cSrc.stop(startTime + durSec + 0.04);
          state.lastSfxBackend = 'webaudio_crowd_variant';
          return true;
        }

        // フォールバック：少人数の生々しい人声を避け、スタジアム大観衆の低中域うねりとして合成・重層化
        const ambBuf = state.decodedBuffers.amb_stadium;
        const isBoo = key === 'sfx_crowd_boo';
        const durSec = isBoo ? 1.85 : 1.70;
        const srcBuf = ambBuf || buf;
        const baseDur = Math.max(1.0, srcBuf.duration || 3.0);
        const layerDefs = isBoo
          ? [
              { offset: (baseDur * 0.22) % baseDur, rate0: 0.78, rate1: 0.74, gainMul: 0.52, pan: -0.22 },
              { offset: (baseDur * 0.61) % baseDur, rate0: 0.85, rate1: 0.80, gainMul: 0.48, pan: 0.22 }
            ]
          : [
              { offset: (baseDur * 0.16) % baseDur, rate0: 0.96, rate1: 0.76, gainMul: 0.56, pan: -0.24 },
              { offset: (baseDur * 0.53) % baseDur, rate0: 0.88, rate1: 0.70, gainMul: 0.50, pan: 0.24 },
              { offset: (baseDur * 0.79) % baseDur, rate0: 1.02, rate1: 0.82, gainMul: 0.40, pan: 0.0 }
            ];
        layerDefs.forEach((ly) => {
          const src = ctx.createBufferSource();
          src.buffer = srcBuf;
          src.loop = Boolean(ambBuf);
          if (src.playbackRate) {
            src.playbackRate.setValueAtTime(ly.rate0, startTime);
            src.playbackRate.exponentialRampToValueAtTime(ly.rate1, startTime + durSec * 0.85);
          }
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.001, startTime);
          g.gain.linearRampToValueAtTime(clampNum(nodeGain * ly.gainMul, 0.01, 1.2), startTime + 0.14);
          g.gain.setValueAtTime(clampNum(nodeGain * ly.gainMul * 0.85, 0.01, 1.2), startTime + durSec * 0.45);
          g.gain.exponentialRampToValueAtTime(0.0008, startTime + durSec);

          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(isBoo ? 920 : 1050, startTime);
          lp.frequency.exponentialRampToValueAtTime(isBoo ? 640 : 540, startTime + durSec);
          lp.Q.setValueAtTime(0.7, startTime);

          src.connect(lp);
          let pan = null;
          if (typeof ctx.createStereoPanner === 'function') {
            pan = ctx.createStereoPanner();
            pan.pan.setValueAtTime(ly.pan, startTime);
            lp.connect(pan);
            pan.connect(g);
          } else {
            lp.connect(g);
          }
          g.connect(state.seChannelGainNode);
          const revNodes = [];
          sendToStadiumReverb(ctx, g, 0.20, revNodes);
          const entry = { source: src, gainNode: g };
          state.activeBufferNodes.add(entry);
          src.onended = () => {
            state.activeBufferNodes.delete(entry);
            try { src.disconnect(); } catch (e) {}
            try { lp.disconnect(); } catch (e) {}
            try { if (pan) pan.disconnect(); } catch (e) {}
            revNodes.forEach(n => { try { if (n) n.disconnect(); } catch (_) {} });
            try { g.disconnect(); } catch (e) {}
          };
          src.start(startTime, ly.offset);
          src.stop(startTime + durSec + 0.04);
        });
        state.lastSfxBackend = 'webaudio_crowd';
        return true;
      }

      const activeBuf = (key === 'sfx_applause' && pickOptionalVariantBuffer('sfx_applause')) || buf;
      const effOffset = (activeBuf !== buf) ? 0 : offsetSec;
      const effPlayable = Math.max(0.03, activeBuf.duration - effOffset);

      const source = ctx.createBufferSource();
      source.buffer = activeBuf;
      // 基本再生ピッチ（ui_tapの低音化等）＋キック音のわずかなランダム揺らぎ
      if (source.playbackRate) {
        const baseRate = typeof def.playbackRate === 'number' ? def.playbackRate : 1.0;
        source.playbackRate.value = key === 'sfx_kick'
          ? baseRate * (0.93 + Math.random() * 0.14)
          : baseRate;
      }
      const gainNode = ctx.createGain();
      if (effOffset > 0) {
        gainNode.gain.setValueAtTime(0.001, startTime);
        gainNode.gain.linearRampToValueAtTime(nodeGain, startTime + 0.004);
      } else {
        gainNode.gain.setValueAtTime(nodeGain, startTime);
      }

      const revExtra = [];
      const entry = { source, gainNode, extraNodes: revExtra };
      state.activeBufferNodes.add(entry);
      source.onended = () => {
        state.activeBufferNodes.delete(entry);
        try { source.disconnect(); } catch (e) {}
        revExtra.forEach(n => { try { if (n) n.disconnect(); } catch (_) {} });
        try { gainNode.disconnect(); } catch (e) {}
      };

      source.connect(gainNode);
      gainNode.connect(state.seChannelGainNode);
      // 試合シーン中のピッチSE・拍手にもスタジアム空間残響をうっすら通して一体感を演出
      if (state.currentScene === 'match' && (key === 'sfx_kick' || key === 'sfx_whistle_short' || key === 'sfx_whistle_long' || key === 'sfx_applause')) {
        const revAmt = key === 'sfx_kick' ? 0.16 : (key === 'sfx_applause' ? 0.24 : 0.30);
        sendToStadiumReverb(ctx, gainNode, revAmt, revExtra);
      }
      scheduleDuckWithDelay(def, delayMs || 0);

      if (maxDurationMs && maxDurationMs > 200) {
        const limitSec = Math.min(effPlayable, maxDurationMs / 1000);
        const fadeWindow = Math.min(0.45, limitSec * 0.35);
        const fadeStart = startTime + Math.max(0.04, limitSec - fadeWindow);
        const stopTime = startTime + limitSec;
        gainNode.gain.setValueAtTime(nodeGain, Math.max(startTime + 0.005, fadeStart));
        gainNode.gain.linearRampToValueAtTime(0.0001, stopTime);
        source.start(startTime, effOffset);
        source.stop(stopTime + 0.02);
      } else {
        source.start(startTime, effOffset);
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
      if (typeof def.playbackRate === 'number') {
        try { audio.playbackRate = def.playbackRate; } catch (e) {}
      }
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
    if (!key.startsWith('ui_')) {
      state.lastNonUiSfxAt = now;
    }

    if (!state.unlocked) return false;

    const delayMs = typeof opts.delayMs === 'number' ? Math.max(0, opts.delayMs) : 0;
    if (!def.src) return false;
    const maxDurationMs = opts.maxDurationMs || def.maxDurationMs || 0;
    if (playBufferSfx(key, def, extraScale, delayMs, maxDurationMs, opts)) {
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
    stopPressAmbienceNode(true);
    stopCrowdSubLayers(0);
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
        if (state.pressAmbienceActive) startOrUpdatePressAmbienceNode();
      }).catch(() => {});
    }
    applyTrackVolumes();
    if (state.pressAmbienceActive && state.settings.soundEnabled && state.unlocked && !needsContextResume(state.audioCtx)) {
      startOrUpdatePressAmbienceNode();
    }
  }

  function isCancelControl(btn) {
    if (!btn) return false;
    if (btn.classList.contains('btn-modal-close')) return true;
    const id = btn.id || '';
    if (id.startsWith('btn-close-') || id.startsWith('btn-cancel-')) return true;
    const label = (btn.textContent || '').trim();
    return label === '閉じる' || label === 'キャンセル' || label === '✕';
  }

  function isTabSwitchControl(btn) {
    if (!btn || !btn.matches) return false;
    return btn.matches('.tab-btn, .roster-subtab-btn, .commercial-subtab-btn, .profile-tab-btn, .settlement-tab-btn, .office-comm-tab, .gm-prop-mode-tab, .summary-subnav-btn, .finance-inner-tab-btn');
  }

  function shouldSkipAutoUiSfx(btn) {
    if (!btn || btn.disabled) return true;
    if (btn.hasAttribute('data-no-auto-ui-sfx')) return true;
    if (isTabSwitchControl(btn)) return true;
    // 設定の試聴ボタンは専用ハンドラで cooldownMs: 0 再生するため二重再生を避ける
    if (btn.id === 'btn-test-sound-se') return true;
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
        return;
      }
      playSfx('ui_tap');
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
      bgmSuppressed: state.bgmSuppressReasons.size > 0,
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
      stadiumAcoustics: { ...state.stadiumAcoustics },
      loadedOptionalLayers: Object.keys(state.optionalLayerBuffers),
      loadedOptionalVariants: Object.keys(state.optionalVariantBuffers).reduce((acc, k) => {
        acc[k] = state.optionalVariantBuffers[k].length;
        return acc;
      }, {}),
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

    const nowMs = Date.now();
    if ((nowMs - (state.lastShutterAt || 0)) < 120) return false;
    state.lastShutterAt = nowMs;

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
      src.onended = () => {
        try { src.disconnect(); } catch (_) {}
        try { bp.disconnect(); } catch (_) {}
        try { gain.disconnect(); } catch (_) {}
      };
      src.start(startAt);
      src.stop(startAt + durSec + 0.005);
    }
    return true;
  }

  let lastCrowdAnticipationAt = 0;

  /**
   * スタジアム規模（収容人数）・観客動員率・ビッグマッチ度から音響特性（密度・低域・残響）を設定
   */
  function setStadiumAcoustics(opts = {}) {
    const cap = clampNum(Number(opts.capacity) || 32000, 1500, 95000);
    const attRatio = clampNum(typeof opts.attendanceRatio === 'number' ? opts.attendanceRatio : 0.86, 0.18, 1.0);
    const isBigMatch = Boolean(opts.isBigMatch);
    const isHomePlayer = opts.isHomePlayer !== false;
    const capNorm = clampNum((Math.log10(cap) - 3.3) / 1.65, 0, 1); // ~2,000 -> 0, ~90,000 -> 1

    const crowdDensity = clampNum(0.55 + attRatio * 0.42 + capNorm * 0.18 + (isBigMatch ? 0.08 : 0), 0.50, 1.22);
    const reverbDecaySec = clampNum(0.90 + capNorm * 1.15 + (isBigMatch ? 0.12 : 0), 0.85, 2.25);
    const reverbWet = clampNum(0.12 + capNorm * 0.18 + attRatio * 0.04, 0.10, 0.36);
    const lowShelfDb = clampNum(0.4 + capNorm * 3.2 + attRatio * 1.0, 0, 5.0);

    const prevDecay = state.stadiumAcoustics.reverbDecaySec || 1.55;
    state.stadiumAcoustics = {
      capacity: cap,
      attendanceRatio: attRatio,
      crowdDensity: Number(crowdDensity.toFixed(3)),
      reverbWet: Number(reverbWet.toFixed(3)),
      reverbDecaySec: Number(reverbDecaySec.toFixed(2)),
      lowShelfDb: Number(lowShelfDb.toFixed(2)),
      isBigMatch,
      isHomePlayer
    };

    const ctx = state.audioCtx;
    if (ctx && state.stadiumReverbReturnNode) {
      try {
        state.stadiumReverbReturnNode.gain.setTargetAtTime(reverbWet, ctx.currentTime, 0.25);
        if (state.stadiumReverbConvolver && Math.abs(reverbDecaySec - prevDecay) > 0.22) {
          const nextIr = createStadiumImpulseBuffer(ctx, reverbDecaySec);
          if (nextIr) state.stadiumReverbConvolver.buffer = nextIr;
        }
      } catch (e) {}
    }
    if (state.activeLoopNode && state.activeLoopNode.key === 'amb_stadium') {
      const ambDef = AUDIO_MANIFEST.amb_stadium;
      state.activeLoopNode.baseGain = clampNum((ambDef ? ambDef.gain : 0.34) * crowdDensity, 0.08, 1.6);
      if (state.activeLoopNode.lowShelfNode && ctx) {
        try { state.activeLoopNode.lowShelfNode.gain.setTargetAtTime(lowShelfDb, ctx.currentTime, 0.25); } catch (_) {}
      }
      updateCrowdLayerMix();
    }
    return { ...state.stadiumAcoustics };
  }

  /**
   * 試合の勢い（homeMomentum: -1.0..+1.0）と点差（homeScore - awayScore）をチャント層へ反映
   */
  function setCrowdMomentum(homeMomentum = 0, scoreDiff = 0) {
    state.crowdMomentum = clampNum(Number(homeMomentum) || 0, -1, 1);
    state.crowdScoreDiff = clampNum(Number(scoreDiff) || 0, -8, 8);
    return updateCrowdLayerMix();
  }

  /**
   * 3層（base / excite / chant）の音量・フィルターバランスを一元更新
   */
  function updateCrowdLayerMix() {
    const entry = state.activeLoopNode;
    const ctx = state.audioCtx;
    if (!entry || entry.key !== 'amb_stadium' || !ctx) return false;
    const nowMs = Date.now();
    if (nowMs < (state.goalRoarHoldUntil || 0) || nowMs < (state.awayGoalSilenceUntil || 0)) {
      return false;
    }
    try {
      const now = ctx.currentTime;
      const lv = clampNum(state.crowdExcitementLevel || 0, 0, 1);
      const density = clampNum(state.stadiumAcoustics.crowdDensity || 1.0, 0.5, 1.22);
      const hasExciteLayer = state.activeCrowdSubLayers.some(l => l && l.role === 'excite');
      const tc = lv > 0.15 ? 0.22 : 0.45;

      // 1. ベース層（excite層が配置済みの場合はベースの不自然なピッチ上げを抑え、自然なクロスフェードを主役にする）
      const baseBoostMul = hasExciteLayer ? (1.0 + lv * 0.72) : (1.0 + lv * 2.15);
      const targetBaseGain = clampNum(entry.baseGain * baseBoostMul, 0.05, 1.45);
      entry.gainNode.gain.setTargetAtTime(targetBaseGain, now, tc);
      if (entry.filterNode && entry.filterNode.frequency) {
        const targetFreq = hasExciteLayer ? (1250 + lv * 850) : (1150 + lv * 1450);
        entry.filterNode.frequency.setTargetAtTime(targetFreq, now, tc);
      }
      if (entry.source && entry.source.playbackRate) {
        const targetRate = hasExciteLayer ? (1.0 + lv * 0.015) : (1.0 + lv * 0.05);
        entry.source.playbackRate.setTargetAtTime(targetRate, now, tc);
      }

      // 2. 拡張サブレイヤー（amb_stadium_excite / amb_stadium_chant）
      const mom = state.crowdMomentum || 0;
      const scoreDiff = state.crowdScoreDiff || 0;
      const isGoalChantBoost = nowMs < (state.goalChantBoostUntil || 0);
      state.activeCrowdSubLayers.forEach((ly) => {
        if (!ly || !ly.gainNode) return;
        if (ly.role === 'excite') {
          const exGain = lv > 0.06
            ? clampNum(ly.baseGain * Math.pow(lv, 1.15) * density, 0.0005, 1.35)
            : 0.0005;
          ly.gainNode.gain.setTargetAtTime(exGain, now, tc);
        } else if (ly.role === 'chant') {
          // ホーム優勢・リード中・ビッグマッチ・ホームゴール後の余韻で自然にチャントが浮かび上がる
          let chantAmt = 0.22;
          if (mom > 0.1) chantAmt += mom * 0.45;
          else if (mom < -0.25) chantAmt *= 0.45;
          if (scoreDiff > 0) chantAmt += Math.min(0.28, scoreDiff * 0.12);
          else if (scoreDiff < -1) chantAmt *= 0.45;
          if (state.stadiumAcoustics.isBigMatch) chantAmt += 0.16;
          if (isGoalChantBoost) chantAmt = Math.max(chantAmt, 0.92);
          // シュート直前の緊迫時はチャントをわずかに下げて緊張層を際立たせる
          chantAmt *= (1.0 - lv * 0.35);
          const chGain = clampNum(ly.baseGain * clampNum(chantAmt, 0.04, 1.15) * density, 0.0005, 0.85);
          ly.gainNode.gain.setTargetAtTime(chGain, now, 0.75);
        }
      });
      return true;
    } catch (e) {
      return false;
    }
  }

  /**
   * 試合中の観衆ボルテージ（0.0=通常ザワザワ 〜 1.0=シュート直前の盛り上がり）をシームレスに制御
   */
  function setCrowdExcitement(level = 0) {
    state.crowdExcitementLevel = clampNum(Number(level) || 0, 0, 1);
    return updateCrowdLayerMix();
  }

  /**
   * 期待スウェルは飛行機風の合成ノイズを廃止し、実録音 amb_stadium の自然な音量制御へ一本化
   */
  function playCrowdAnticipationSwell() {
    return false;
  }

  /**
   * ゴールポスト／クロスバー直撃の金属反響音（Web Audio合成）
   */
  function playPostHitSound(volumeScale = 1.0) {
    if (!state.unlocked || !state.settings.soundEnabled || state.effectiveSeFactor <= 0) return false;
    try {
      const ctx = ensureAudioContext();
      if (!ctx) return false;
      if (needsContextResume(ctx)) ctx.resume().catch(() => {});
      const now = ctx.currentTime;
      const baseVol = clampNum(0.32 * state.effectiveSeFactor * (Number(volumeScale) || 1.0), 0.02, 0.48);

      // 金属パイプの基音＋高次倍音（カンッという硬質な共鳴）
      const freqs = [680, 1340, 2190];
      const gains = [1.0, 0.52, 0.24];
      const decays = [0.28, 0.19, 0.11];
      for (let i = 0; i < freqs.length; i++) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = i === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freqs[i], now);
        osc.frequency.exponentialRampToValueAtTime(freqs[i] * 0.94, now + decays[i]);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(baseVol * gains[i], now + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0008, now + decays[i]);
        osc.connect(g);
        g.connect(state.seChannelGainNode || ctx.destination);
        const postRev = [];
        sendToStadiumReverb(ctx, g, 0.32, postRev);
        osc.onended = () => {
          try { osc.disconnect(); } catch (_) {}
          postRev.forEach(n => { try { if (n) n.disconnect(); } catch (_) {} });
          try { g.disconnect(); } catch (_) {}
        };
        osc.start(now);
        osc.stop(now + decays[i] + 0.02);
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  function stopPressAmbienceNode(immediate = false) {
    const entry = state.pressAmbienceEntry;
    state.pressAmbienceEntry = null;
    if (!entry) return;
    try {
      const ctx = state.audioCtx;
      if (!immediate && ctx && entry.gainNode && entry.gainNode.gain) {
        const now = ctx.currentTime;
        entry.gainNode.gain.cancelScheduledValues(now);
        entry.gainNode.gain.setTargetAtTime(0.0001, now, 0.14);
        setTimeout(() => {
          try { entry.source.stop(); } catch (_) {}
          try { entry.source.disconnect(); } catch (_) {}
          try { entry.lpFilter.disconnect(); } catch (_) {}
          try { entry.gainNode.disconnect(); } catch (_) {}
        }, 420);
        return;
      }
      try { entry.source.stop(); } catch (_) {}
      try { entry.source.disconnect(); } catch (_) {}
      try { entry.lpFilter.disconnect(); } catch (_) {}
      try { entry.gainNode.disconnect(); } catch (_) {}
    } catch (_) {}
  }

  function startOrUpdatePressAmbienceNode() {
    if (!state.pressAmbienceActive || !state.settings.soundEnabled || !state.unlocked || state.pausedByBackground) {
      stopPressAmbienceNode(true);
      return false;
    }
    const ctx = ensureAudioContext();
    if (!ctx) return false;
    if (needsContextResume(ctx)) {
      ctx.resume().catch(() => {});
    }
    const scale = typeof getChannelScale === 'function' ? getChannelScale('se') : 0.7;
    if (scale <= 0) {
      stopPressAmbienceNode(true);
      return false;
    }
    const moodMult = state.pressAmbienceMood === 'celebration' ? 1.25 : (state.pressAmbienceMood === 'crisis' ? 1.15 : 1.0);
    const usesSeChannel = Boolean(state.seChannelGainNode);
    const targetGain = clampNum((usesSeChannel ? 0.068 : 0.068 * scale) * moodMult, 0.01, 0.16);

    if (state.pressAmbienceEntry && state.pressAmbienceEntry.ctx === ctx) {
      try {
        state.pressAmbienceEntry.gainNode.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.25);
        return true;
      } catch (_) {
        stopPressAmbienceNode(true);
      }
    }

    stopPressAmbienceNode(true);
    try {
      const buf = getOrCreatePinkNoiseBuffer(ctx);
      if (!buf) return false;
      const source = ctx.createBufferSource();
      source.buffer = buf;
      source.loop = true;

      // 室内会見場らしい落ち着いた低いざわめき・空調の空気感
      const lpFilter = ctx.createBiquadFilter();
      lpFilter.type = 'lowpass';
      lpFilter.frequency.setValueAtTime(state.pressAmbienceMood === 'crisis' ? 560 : 480, ctx.currentTime);
      lpFilter.Q.setValueAtTime(0.7, ctx.currentTime);

      const gainNode = ctx.createGain();
      gainNode.gain.setValueAtTime(0.0001, ctx.currentTime);
      gainNode.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.28);

      const dest = state.seChannelGainNode || ctx.destination;
      source.connect(lpFilter);
      lpFilter.connect(gainNode);
      gainNode.connect(dest);
      source.start(0);

      state.pressAmbienceEntry = { ctx, source, lpFilter, gainNode };
      return true;
    } catch (_) {
      return false;
    }
  }

  /**
   * 記者会見会場の控えめな環境音（室内の空気感・ざわめき）をON/OFF
   */
  function setPressAmbience(active, mood = 'normal') {
    state.pressAmbienceActive = Boolean(active);
    if (mood) state.pressAmbienceMood = String(mood);
    if (!state.pressAmbienceActive) {
      stopPressAmbienceNode(false);
      return true;
    }
    return startOrUpdatePressAmbienceNode();
  }

  /**
   * 記者会見の雰囲気・回答に応じた会場リアクションSE（拍手／どよめき）
   */
  function playPressReaction(mood = 'normal') {
    if (!state.settings.soundEnabled || !state.unlocked || state.pausedByBackground) return false;
    if (isFastForwardSuppressed({})) return false;
    if (mood === 'celebration') {
      return playSfx('sfx_applause', { volumeScale: 0.45, cooldownMs: 800 });
    }
    if (mood === 'crisis') {
      return playSfx('sfx_crowd_groan', { volumeScale: 0.42, cooldownMs: 800 });
    }
    return false;
  }

  return {
    init,
    unlock,
    setScene,
    setBgmSuppressed,
    playSfx,
    playPostHitSound,
    playCameraShutter,
    setPressAmbience,
    playPressReaction,
    setStadiumAcoustics,
    setCrowdMomentum,
    setCrowdExcitement,
    playCrowdAnticipationSwell,
    syncFromSettings,
    pauseForBackground: handleBackgroundPause,
    resumeFromForeground: handleForegroundResume,
    getDebugState,
    manifest: AUDIO_MANIFEST,
    optionalLayers: OPTIONAL_CROWD_LAYERS,
    optionalVariants: OPTIONAL_CROWD_VARIANTS
  };
})();

if (typeof window !== 'undefined') {
  window.SoundEngine = SoundEngine;
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => SoundEngine.init());
  } else {
    SoundEngine.init();
  }
}
