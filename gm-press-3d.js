// ==========================================================================
// 一人称視点（First-Person POV）シネマティック3D就任記者会見エンジン (gm-press-3d.js)
// ACESFilmic + 選択的環境マップ反射 + 暗所逆光シルエット報道陣 + 曲線マイク + アナモルフィックフレア
// ==========================================================================
(function (global) {
  'use strict';

  const THREE_SCRIPT_URL = 'assets/vendor/three.min.js';
  let threeLoadPromise = null;

  let renderer = null;
  let scene = null;
  let camera = null;
  let rafId = null;
  let resizeObserver = null;
  let mountContainer = null;

  let disposableTextures = [];
  let envRenderTarget = null;
  let flashTexture = null;
  let bokehTexture = null;

  let reporters = [];
  let flashEmitters = [];
  let flashLight = null;
  let deskFlashLight = null;
  let activeSpotLight = null;
  let dustPoints = null;
  let bokehSprites = [];
  let activeQuestionIdx = 0;

  let lookCurrent = { x: 0, y: 1.12, z: -4.2 };
  let lookTarget = { x: 0, y: 1.12, z: -4.2 };
  let camFovCurrent = 50;
  let camFovTarget = 50;
  let camShake = 0;

  let pendingFlashTimers = [];
  let activeFlashes = [];
  let recLampMeshes = [];
  let micLedMeshes = [];
  let startTime = 0;
  let reducedMotion = false;

  // 各質問で立ち上がる記者のインデックス（左前方 / 中央中段 / 右前方）
  const QUESTION_REPORTER_MAP = [1, 8, 4];

  function prefersReducedMotion() {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (_) {
      return false;
    }
  }

  function ensureThreeLoaded() {
    if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
    if (window.THREE) return Promise.resolve(window.THREE);
    if (threeLoadPromise) return threeLoadPromise;

    threeLoadPromise = new Promise((resolve, reject) => {
      const existing = document.querySelector('script[data-three-vendor]');
      if (existing) {
        existing.addEventListener('load', () => (window.THREE ? resolve(window.THREE) : reject(new Error('THREE unavailable'))));
        existing.addEventListener('error', () => reject(new Error('Failed to load Three.js')));
        return;
      }
      const script = document.createElement('script');
      script.src = THREE_SCRIPT_URL;
      script.async = true;
      script.dataset.threeVendor = '1';
      script.onload = () => (window.THREE ? resolve(window.THREE) : reject(new Error('THREE global missing')));
      script.onerror = () => {
        threeLoadPromise = null;
        reject(new Error('Failed to load Three.js'));
      };
      document.head.appendChild(script);
    });
    return threeLoadPromise;
  }

  function trackTex(tex) {
    if (tex) disposableTextures.push(tex);
    return tex;
  }

  function parseClubHex(hexStr, fallbackHex) {
    if (typeof hexStr === 'string' && /^#[0-9a-fA-F]{6}$/.test(hexStr.trim())) {
      return parseInt(hexStr.trim().slice(1), 16);
    }
    return fallbackHex;
  }

  function hexToCss(hexInt, alpha) {
    const r = (hexInt >> 16) & 255;
    const g = (hexInt >> 8) & 255;
    const b = hexInt & 255;
    return typeof alpha === 'number' ? `rgba(${r},${g},${b},${alpha})` : `rgb(${r},${g},${b})`;
  }

  // --------------------------------------------------------------------------
  // プロシージャル暗所スタジオ環境マップ（金属・ガラス・木目のみ反射させる）
  // --------------------------------------------------------------------------
  function createStudioEnvironment(THREE, rendererInst, clubPrimary) {
    const w = 512;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0.0, '#090e18');
    bg.addColorStop(0.5, '#05080f');
    bg.addColorStop(1.0, '#020305');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 天井の狭いソフトボックス反射（シャープなハイライト筋のみ）
    const panels = [
      { x: 110, y: 24, rx: 38, ry: 9, color: 'rgba(255, 244, 224, 0.85)' },
      { x: 256, y: 20, rx: 56, ry: 10, color: 'rgba(255, 248, 236, 0.92)' },
      { x: 402, y: 24, rx: 38, ry: 9, color: 'rgba(255, 244, 224, 0.85)' },
      { x: 170, y: 98, rx: 28, ry: 12, color: 'rgba(110, 170, 255, 0.42)' },
      { x: 342, y: 98, rx: 28, ry: 12, color: 'rgba(110, 170, 255, 0.42)' },
      { x: 256, y: 126, rx: 80, ry: 12, color: hexToCss(clubPrimary, 0.16) }
    ];
    panels.forEach(p => {
      const grad = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, p.rx);
      grad.addColorStop(0, p.color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(1, p.ry / p.rx);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, p.rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    const tex = trackTex(new THREE.CanvasTexture(canvas));
    tex.mapping = THREE.EquirectangularReflectionMapping;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;

    if (typeof THREE.PMREMGenerator === 'function') {
      try {
        const pmrem = new THREE.PMREMGenerator(rendererInst);
        pmrem.compileEquirectangularShader();
        envRenderTarget = pmrem.fromEquirectangular(tex);
        pmrem.dispose();
        return envRenderTarget.texture;
      } catch (_) {
        return tex;
      }
    }
    return tex;
  }

  // --------------------------------------------------------------------------
  // プロシージャル PBR テクスチャ群
  // --------------------------------------------------------------------------
  function createWalnutWoodTexture(THREE) {
    const w = 512;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#20130c';
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 95; i++) {
      const y = (i / 95) * h;
      const shade = i % 3 === 0 ? 'rgba(10, 5, 3, 0.5)' : (i % 2 === 0 ? 'rgba(60, 35, 20, 0.28)' : 'rgba(36, 21, 12, 0.36)');
      ctx.strokeStyle = shade;
      ctx.lineWidth = 1.2 + (i % 4) * 0.9;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 16) {
        const wave = Math.sin(x * 0.015 + i * 0.42) * 3.5 + Math.cos(x * 0.006 - i * 0.18) * 2.2;
        if (x === 0) ctx.moveTo(x, y + wave);
        else ctx.lineTo(x, y + wave);
      }
      ctx.stroke();
    }

    for (let n = 0; n < 700; n++) {
      const nx = (n * 97) % w;
      const ny = (n * 53) % h;
      ctx.fillStyle = n % 2 === 0 ? 'rgba(255,215,180,0.03)' : 'rgba(0,0,0,0.14)';
      ctx.fillRect(nx, ny, 14 + (n % 18), 1);
    }

    const tex = trackTex(new THREE.CanvasTexture(canvas));
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 1);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createLeatherTexture(THREE) {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#101318';
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 1800; i++) {
      const x = (i * 73) % size;
      const y = (i * 131) % size;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.24)';
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(10, 10, size - 20, size - 20);

    const tex = trackTex(new THREE.CanvasTexture(canvas));
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createBriefingSheetTexture(THREE, clubName, divCode) {
    const w = 256;
    const h = 320;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#d4dbe4';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(18, 22, w - 36, 4);
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('PRESS BRIEFING', 20, 44);
    ctx.font = '10px sans-serif';
    ctx.fillStyle = '#64748b';
    ctx.fillText(`${divCode || 'ENG-D1'}  ${(clubName || 'CLUB').slice(0, 16)}`, 20, 60);

    for (let i = 0; i < 16; i++) {
      const y = 84 + i * 13;
      const len = i % 4 === 3 ? 115 : (170 + ((i * 29) % 42));
      ctx.fillStyle = i % 5 === 0 ? '#334155' : '#94a3b8';
      ctx.fillRect(20, y, len, i % 5 === 0 ? 4 : 2.5);
    }
    const tex = trackTex(new THREE.CanvasTexture(canvas));
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createNameplateTexture(THREE, gmName, clubName, clubPrimary) {
    const w = 512;
    const h = 128;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#10141c');
    grad.addColorStop(0.5, '#19202b');
    grad.addColorStop(1, '#0d1017');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = hexToCss(clubPrimary);
    ctx.fillRect(0, 0, 14, h);
    ctx.fillRect(0, h - 5, w, 5);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('GENERAL MANAGER', 34, 42);

    ctx.fillStyle = '#f1f5f9';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(String(gmName || 'L. VANCE').slice(0, 18), 34, 88);

    ctx.fillStyle = 'rgba(203, 213, 225, 0.58)';
    ctx.font = '15px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(clubName || '').slice(0, 16), w - 24, 42);

    const tex = trackTex(new THREE.CanvasTexture(canvas));
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createMicFlagTexture(THREE, code, bgHex, accentHex) {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, size, 26);
    ctx.fillRect(0, size - 22, size, 22);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 72px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(code, size / 2, size / 2 + 2);

    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('LIVE SPORT', size / 2, size - 42);

    const tex = trackTex(new THREE.CanvasTexture(canvas));
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createMicFoamTexture(THREE) {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#111419';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 2400; i++) {
      const x = (i * 37) % size;
      const y = (i * 89) % size;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.48)';
      ctx.fillRect(x, y, 2, 2);
    }
    const tex = trackTex(new THREE.CanvasTexture(canvas));
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createMicMeshTexture(THREE) {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#1b2028';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.4;
    for (let i = -size; i < size * 2; i += 8) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i, size);
      ctx.lineTo(i + size, 0);
      ctx.stroke();
    }
    const tex = trackTex(new THREE.CanvasTexture(canvas));
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // 奥のパノラマ窓越しに見える夜のスタジアム・ナイター投光器＆控えめな建築サイン
  function createStadiumBackdropTexture(THREE, clubName, divCode, clubPrimary) {
    const w = 1024;
    const h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0.0, '#03060c');
    sky.addColorStop(0.45, '#091221');
    sky.addColorStop(0.72, '#0a1622');
    sky.addColorStop(1.0, '#05080d');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // 夜のスタジアム投光器（ボケたシネマティックな遠景光源）
    const floodlights = [
      { x: 175, y: 118, r: 125, c: 'rgba(160, 210, 255, 0.36)' },
      { x: 356, y: 98, r: 95, c: 'rgba(180, 220, 255, 0.24)' },
      { x: 668, y: 98, r: 95, c: 'rgba(180, 220, 255, 0.24)' },
      { x: 849, y: 118, r: 125, c: 'rgba(160, 210, 255, 0.36)' }
    ];
    floodlights.forEach(fl => {
      const g = ctx.createRadialGradient(fl.x, fl.y, 4, fl.x, fl.y, fl.r);
      g.addColorStop(0, 'rgba(235, 246, 255, 0.72)');
      g.addColorStop(0.24, fl.c);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(fl.x - fl.r, fl.y - fl.r, fl.r * 2, fl.r * 2);
    });

    // スタジアムスタンド層とピッチの淡い緑反射
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 218);
    ctx.quadraticCurveTo(w / 2, 148, w, 218);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 254);
    ctx.quadraticCurveTo(w / 2, 206, w, 254);
    ctx.stroke();

    const pitchGlow = ctx.createRadialGradient(w / 2, h * 0.78, 20, w / 2, h * 0.78, 420);
    pitchGlow.addColorStop(0, 'rgba(46, 204, 113, 0.13)');
    pitchGlow.addColorStop(0.55, 'rgba(28, 110, 70, 0.05)');
    pitchGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = pitchGlow;
    ctx.fillRect(0, h * 0.40, w, h * 0.60);

    // 窓枠マリオン（ダークアルミ縦桟）
    ctx.fillStyle = 'rgba(5, 8, 13, 0.92)';
    for (let mx = 0; mx <= w; mx += 128) {
      ctx.fillRect(mx - 4, 0, 8, h);
    }
    ctx.fillRect(0, 294, w, 12);

    // 下部吸音ウォール（控えめなブランド帯＋淡い建築サイン）
    ctx.fillStyle = '#06090e';
    ctx.fillRect(0, 306, w, h - 306);
    ctx.fillStyle = hexToCss(clubPrimary, 0.42);
    ctx.fillRect(0, 306, w, 2);

    ctx.fillStyle = 'rgba(203, 213, 225, 0.11)';
    ctx.font = '600 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${divCode || 'ENG-D1'}  PRESS AUDITORIUM`, w / 2, 342);

    const tex = trackTex(new THREE.CanvasTexture(canvas));
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // アナモルフィック・カメラフラッシュテクスチャ（映画調の横長ブルーフレア＋白コア）
  function createAnamorphicFlashTexture(THREE) {
    const w = 256;
    const h = 128;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const cx = w / 2;
    const cy = h / 2;

    const core = ctx.createRadialGradient(cx, cy, 1, cx, cy, 48);
    core.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    core.addColorStop(0.16, 'rgba(232, 245, 255, 0.92)');
    core.addColorStop(0.45, 'rgba(130, 195, 255, 0.28)');
    core.addColorStop(1.0, 'rgba(80, 150, 255, 0.0)');
    ctx.fillStyle = core;
    ctx.fillRect(0, 0, w, h);

    const streak = ctx.createLinearGradient(0, cy, w, cy);
    streak.addColorStop(0.0, 'rgba(100, 180, 255, 0)');
    streak.addColorStop(0.25, 'rgba(135, 200, 255, 0.38)');
    streak.addColorStop(0.5, 'rgba(255, 255, 255, 0.98)');
    streak.addColorStop(0.75, 'rgba(135, 200, 255, 0.38)');
    streak.addColorStop(1.0, 'rgba(100, 180, 255, 0)');
    ctx.fillStyle = streak;
    ctx.fillRect(0, cy - 2.5, w, 5);

    const softStreak = ctx.createLinearGradient(0, cy, w, cy);
    softStreak.addColorStop(0.0, 'rgba(70, 145, 255, 0)');
    softStreak.addColorStop(0.5, 'rgba(145, 205, 255, 0.34)');
    softStreak.addColorStop(1.0, 'rgba(70, 145, 255, 0)');
    ctx.fillStyle = softStreak;
    ctx.fillRect(14, cy - 9, w - 28, 18);

    return trackTex(new THREE.CanvasTexture(canvas));
  }

  function createBokehTexture(THREE) {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const c = size / 2;

    const grad = ctx.createRadialGradient(c, c, 2, c, c, c - 4);
    grad.addColorStop(0.0, 'rgba(215, 236, 255, 0.26)');
    grad.addColorStop(0.72, 'rgba(170, 210, 255, 0.18)');
    grad.addColorStop(0.88, 'rgba(225, 242, 255, 0.34)');
    grad.addColorStop(1.0, 'rgba(170, 210, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(c, c, c - 4, 0, Math.PI * 2);
    ctx.fill();

    return trackTex(new THREE.CanvasTexture(canvas));
  }

  function createSpotlightBeamTexture(THREE) {
    const w = 64;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, 'rgba(200, 228, 255, 0.12)');
    grad.addColorStop(0.42, 'rgba(175, 210, 248, 0.045)');
    grad.addColorStop(1.0, 'rgba(150, 195, 245, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    return trackTex(new THREE.CanvasTexture(canvas));
  }

  // --------------------------------------------------------------------------
  // シーン構築（引き締まった暗所シネマティックコントラスト）
  // --------------------------------------------------------------------------
  function buildScene(THREE, options) {
    const club = options.club || null;
    const gmName = options.gmName || 'L. VANCE';
    const divCode = options.divCode || 'ENG-D1';
    const clubName = (club && club.name) ? club.name : 'CLUB';
    const mood = options.mood || 'normal'; // 'normal' | 'celebration' | 'crisis'

    const moodCfg = mood === 'celebration'
      ? {
          bg: 0x0f1622,
          fogDensity: 0.030,
          ambientColor: 0x2c3b54,
          ambientInt: 0.82,
          hemiSky: 0x90b0d8,
          hemiGround: 0x1c222e,
          hemiInt: 0.82,
          podiumColor: 0xfff6e5,
          podiumInt: 4.3,
          hallFillColor: 0xfff0d8,
          hallFillInt: 1.05,
          rimColor: 0xfcd34d,
          rimInt: 1.65,
          spotColor: 0xfffbeb,
          spotInt: 4.5,
          exposure: 1.35
        }
      : (mood === 'crisis'
        ? {
            bg: 0x070b12,
            fogDensity: 0.044,
            ambientColor: 0x152033,
            ambientInt: 0.48,
            hemiSky: 0x4b6588,
            hemiGround: 0x0e131b,
            hemiInt: 0.50,
            podiumColor: 0xe6f0ff,
            podiumInt: 3.6,
            hallFillColor: 0x9fc2f5,
            hallFillInt: 0.62,
            rimColor: 0x38bdf8,
            rimInt: 1.85,
            spotColor: 0xdbeafe,
            spotInt: 4.8,
            exposure: 1.16
          }
        : {
            bg: 0x0b1019,
            fogDensity: 0.036,
            ambientColor: 0x1f2d42,
            ambientInt: 0.68,
            hemiSky: 0x6e8ab0,
            hemiGround: 0x151c26,
            hemiInt: 0.72,
            podiumColor: 0xfff3df,
            podiumInt: 3.9,
            hallFillColor: 0xd8e8ff,
            hallFillInt: 0.88,
            rimColor: 0x7cb8ff,
            rimInt: 1.55,
            spotColor: 0xf1f7ff,
            spotInt: 4.2,
            exposure: 1.28
          });

    if (renderer && 'toneMappingExposure' in renderer) {
      renderer.toneMappingExposure = moodCfg.exposure;
    }

    scene = new THREE.Scene();
    scene.background = new THREE.Color(moodCfg.bg);
    scene.fog = new THREE.FogExp2(moodCfg.bg, moodCfg.fogDensity);

    const clubPrimary = parseClubHex(club && club.color, 0x2ecc71);
    const clubSecondary = parseClubHex(club && club.subColor, 0x1e293b);

    scene.environment = createStudioEnvironment(THREE, renderer, clubPrimary);

    const ambient = new THREE.AmbientLight(moodCfg.ambientColor, moodCfg.ambientInt);
    scene.add(ambient);

    const hemi = new THREE.HemisphereLight(moodCfg.hemiSky, moodCfg.hemiGround, moodCfg.hemiInt);
    scene.add(hemi);

    // 1) 手前デスク＆マイク群をクリアに照らすキーライト
    const podiumLight = new THREE.SpotLight(moodCfg.podiumColor, moodCfg.podiumInt, 5.2, Math.PI / 3.4, 0.62, 1.45);
    podiumLight.position.set(0.25, 2.8, 0.48);
    podiumLight.target.position.set(0, 0.96, -0.62);
    podiumLight.castShadow = true;
    podiumLight.shadow.mapSize.width = 512;
    podiumLight.shadow.mapSize.height = 512;
    podiumLight.shadow.bias = -0.0012;
    scene.add(podiumLight);
    scene.add(podiumLight.target);

    // 2) 客席全体を柔らかく照らす天井フィルライト
    const hallFillLight = new THREE.DirectionalLight(moodCfg.hallFillColor, moodCfg.hallFillInt);
    hallFillLight.position.set(1.2, 4.6, 1.8);
    scene.add(hallFillLight);

    // 3) 報道陣の肩と髪のエッジを切り出す逆光リムライト
    const backRimLight = new THREE.DirectionalLight(moodCfg.rimColor, moodCfg.rimInt);
    backRimLight.position.set(0.2, 3.6, -10.5);
    scene.add(backRimLight);

    // 4) サイドからのウォーム建築フィル
    const sideWarm = new THREE.DirectionalLight(mood === 'crisis' ? 0x64748b : 0xd4a373, mood === 'crisis' ? 0.32 : 0.48);
    sideWarm.position.set(-5.5, 2.5, -2.0);
    scene.add(sideWarm);

    // 5) 質問中の記者をくっきり浮かび上がらせるピンスポットライト
    activeSpotLight = new THREE.SpotLight(moodCfg.spotColor, moodCfg.spotInt, 14, Math.PI / 11, 0.65, 1.2);
    activeSpotLight.position.set(0, 4.4, -1.4);
    scene.add(activeSpotLight);
    scene.add(activeSpotLight.target);

    // 5) フラッシュ発火用ライト（白飛びを防ぐため距離と強度を精密に制御）
    flashLight = new THREE.PointLight(0xdbeafe, 0, 9.5, 1.8);
    flashLight.position.set(0, 1.85, -3.2);
    scene.add(flashLight);

    deskFlashLight = new THREE.PointLight(0xe0f2fe, 0, 3.6, 1.8);
    deskFlashLight.position.set(0, 1.38, -1.15);
    scene.add(deskFlashLight);

    buildAuditoriumShell(THREE, clubName, divCode, clubPrimary);
    buildForegroundDeskAndMics(THREE, clubName, gmName, divCode, clubPrimary, clubSecondary);
    buildReportersAndCameras(THREE);
    buildAtmosphereEffects(THREE);
  }

  function buildAuditoriumShell(THREE, clubName, divCode, clubPrimary) {
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x070a0f,
      roughness: 0.62,
      metalness: 0.14,
      envMapIntensity: 0.18
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 20), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -5.8);
    scene.add(floor);

    const riserMat = new THREE.MeshStandardMaterial({
      color: 0x090d14,
      roughness: 0.82,
      metalness: 0.08,
      envMapIntensity: 0.08
    });
    const stepLedMat = new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.28 });
    const tierConfigs = [
      { z: -3.20, h: 0.08, d: 1.38 },
      { z: -4.52, h: 0.32, d: 1.38 },
      { z: -5.86, h: 0.58, d: 1.48 },
      { z: -7.40, h: 0.86, d: 1.75 }
    ];
    tierConfigs.forEach(t => {
      const step = new THREE.Mesh(new THREE.BoxGeometry(10.8, t.h, t.d), riserMat);
      step.position.set(0, t.h / 2, t.z);
      scene.add(step);

      const led = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.010, 0.012), stepLedMat);
      led.position.set(0, t.h - 0.01, t.z + t.d / 2 + 0.005);
      scene.add(led);
    });

    // 奥壁：ガラス越し夜のスタジアム＆控えめサイン
    const backdropTex = createStadiumBackdropTexture(THREE, clubName, divCode, clubPrimary);
    const backWallMat = new THREE.MeshBasicMaterial({ map: backdropTex });
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(14.5, 6.8), backWallMat);
    backWall.position.set(0, 3.05, -8.9);
    scene.add(backWall);

    // 左右ウォールナットルーバー壁
    const woodTex = createWalnutWoodTexture(THREE);
    const slatMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.55,
      metalness: 0.1,
      envMapIntensity: 0.25
    });
    const warmStripMat = new THREE.MeshBasicMaterial({ color: 0x7a542c });
    for (const side of [-1, 1]) {
      const sideWall = new THREE.Mesh(
        new THREE.PlaneGeometry(12, 6),
        new THREE.MeshStandardMaterial({ color: 0x06090e, roughness: 0.9, envMapIntensity: 0.05 })
      );
      sideWall.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
      sideWall.position.set(side * 5.35, 2.5, -4.6);
      scene.add(sideWall);

      for (let i = 0; i < 13; i++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.12, 4.8, 0.24), slatMat);
        slat.position.set(side * 5.18, 2.2, -0.9 - i * 0.64);
        scene.add(slat);
      }
      const wallStrip = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.024, 8.2), warmStripMat);
      wallStrip.position.set(side * 5.06, 2.62, -4.7);
      scene.add(wallStrip);
    }

    // 天井トラス＆繊細なスポットライト光条
    const beamTex = createSpotlightBeamTexture(THREE);
    const beamMat = new THREE.MeshBasicMaterial({
      map: beamTex,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    const trussMat = new THREE.MeshStandardMaterial({ color: 0x10151e, roughness: 0.5, metalness: 0.7, envMapIntensity: 0.2 });
    const trussBar = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.08, 0.12), trussMat);
    trussBar.position.set(0, 4.18, -2.8);
    scene.add(trussBar);

    const lampHousingMat = new THREE.MeshStandardMaterial({ color: 0x0d1118, roughness: 0.4, metalness: 0.7, envMapIntensity: 0.25 });
    const lampLensMat = new THREE.MeshBasicMaterial({ color: 0xe2effc });
    [-2.5, -0.85, 0.85, 2.5].forEach(rx => {
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.18, 14), lampHousingMat);
      housing.position.set(rx, 4.08, -2.75);
      housing.rotation.x = 0.22;
      scene.add(housing);

      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.092, 14), lampLensMat);
      lens.position.set(rx, 3.985, -2.73);
      lens.rotation.x = Math.PI / 2 + 0.22;
      scene.add(lens);

      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.25, 4.0, 20, 1, true), beamMat);
      cone.position.set(rx * 0.86, 2.15, -2.95);
      cone.rotation.z = -rx * 0.04;
      scene.add(cone);
    });
  }

  function buildForegroundDeskAndMics(THREE, clubName, gmName, divCode, clubPrimary, clubSecondary) {
    const deskGroup = new THREE.Group();

    // 1. 艶のある高級ウォールナット天板（近景は環境マップ反射を効かせる）
    const woodTex = createWalnutWoodTexture(THREE);
    const woodMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.24,
      metalness: 0.14,
      envMapIntensity: 1.05
    });
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.068, 0.72), woodMat);
    deskTop.position.set(0, 0.90, -0.58);
    deskTop.receiveShadow = true;
    deskGroup.add(deskTop);

    const frontMat = new THREE.MeshStandardMaterial({ color: 0x0c1018, roughness: 0.6, metalness: 0.2, envMapIntensity: 0.2 });
    const frontPanel = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.86, 0.06), frontMat);
    frontPanel.position.set(0, 0.44, -0.92);
    deskGroup.add(frontPanel);

    const accentTrim = new THREE.Mesh(
      new THREE.BoxGeometry(3.0, 0.011, 0.015),
      new THREE.MeshStandardMaterial({
        color: clubPrimary,
        emissive: clubPrimary,
        emissiveIntensity: 0.38,
        roughness: 0.3,
        metalness: 0.5
      })
    );
    accentTrim.position.set(0, 0.935, -0.935);
    deskGroup.add(accentTrim);

    // 2. 黒革デスクマット＆印刷済みブリーフィング資料＆万年筆
    const leatherMat = new THREE.MeshStandardMaterial({
      map: createLeatherTexture(THREE),
      roughness: 0.68,
      metalness: 0.06,
      envMapIntensity: 0.25
    });
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.008, 0.40), leatherMat);
    pad.position.set(0, 0.938, -0.49);
    pad.receiveShadow = true;
    deskGroup.add(pad);

    const sheetMat = new THREE.MeshStandardMaterial({
      map: createBriefingSheetTexture(THREE, clubName, divCode),
      roughness: 0.90,
      metalness: 0.02,
      envMapIntensity: 0.15
    });
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.004, 0.30), sheetMat);
    sheet.position.set(-0.08, 0.945, -0.47);
    sheet.rotation.y = 0.08;
    sheet.receiveShadow = true;
    deskGroup.add(sheet);

    const penBodyMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.9, envMapIntensity: 1.4 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.2, metalness: 0.94, envMapIntensity: 1.5 });
    const penGroup = new THREE.Group();
    const penBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0045, 0.145, 10), penBodyMat);
    penBarrel.rotation.z = Math.PI / 2;
    penGroup.add(penBarrel);
    const penRing = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.012, 10), goldMat);
    penRing.rotation.z = Math.PI / 2;
    penRing.position.x = 0.02;
    penGroup.add(penRing);
    penGroup.position.set(0.11, 0.949, -0.46);
    penGroup.rotation.y = -0.26;
    deskGroup.add(penGroup);

    // 3. 左前方：GM氏名刻印デスクネームプレート
    const plateGroup = new THREE.Group();
    const plateTex = createNameplateTexture(THREE, gmName, clubName, clubPrimary);
    const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.30, metalness: 0.38, envMapIntensity: 0.7 });
    const plateBackMat = new THREE.MeshStandardMaterial({ color: 0x151b24, roughness: 0.35, metalness: 0.72, envMapIntensity: 0.8 });
    const plateMesh = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.068, 0.008), [
      plateBackMat, plateBackMat, plateBackMat, plateBackMat, plateMat, plateBackMat
    ]);
    plateMesh.rotation.x = -0.28;
    plateMesh.position.set(0, 0.032, 0);
    plateMesh.castShadow = true;
    plateGroup.add(plateMesh);
    plateGroup.position.set(-0.46, 0.935, -0.66);
    plateGroup.rotation.y = 0.24;
    deskGroup.add(plateGroup);

    // 4. 右前方：ガラスウォーターボトル＆タンブラー
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xcbe7ff,
      roughness: 0.06,
      metalness: 0.16,
      transparent: true,
      opacity: 0.38,
      envMapIntensity: 1.9
    });
    const bottlePts = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(0.034, 0.0),
      new THREE.Vector2(0.036, 0.015),
      new THREE.Vector2(0.036, 0.135),
      new THREE.Vector2(0.028, 0.165),
      new THREE.Vector2(0.013, 0.195),
      new THREE.Vector2(0.013, 0.228),
      new THREE.Vector2(0.015, 0.232)
    ];
    const bottle = new THREE.Mesh(new THREE.LatheGeometry(bottlePts, 20), glassMat);
    bottle.position.set(0.46, 0.936, -0.67);
    bottle.castShadow = true;
    deskGroup.add(bottle);

    const bottleCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0145, 0.0145, 0.018, 16),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.88, envMapIntensity: 1.4 })
    );
    bottleCap.position.set(0.46, 1.174, -0.67);
    deskGroup.add(bottleCap);

    const bottleLabel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0372, 0.0372, 0.048, 20, 1, true),
      new THREE.MeshStandardMaterial({ color: clubSecondary, roughness: 0.45, metalness: 0.15, envMapIntensity: 0.4 })
    );
    bottleLabel.position.set(0.46, 1.015, -0.67);
    deskGroup.add(bottleLabel);

    const tumbler = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.027, 0.095, 20, 1, true), glassMat);
    tumbler.position.set(0.36, 0.984, -0.58);
    deskGroup.add(tumbler);

    const waterMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.030, 0.026, 0.056, 18),
      new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.30, envMapIntensity: 1.5 })
    );
    waterMesh.position.set(0.36, 0.965, -0.58);
    deskGroup.add(waterMesh);

    // 5. 滑らかなS字曲線（TubeGeometry）グースネックマイク 2本
    const metalDark = new THREE.MeshStandardMaterial({ color: 0x161b23, roughness: 0.24, metalness: 0.88, envMapIntensity: 1.35 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xa8b5c7, roughness: 0.14, metalness: 0.96, envMapIntensity: 1.65 });
    const foamMat = new THREE.MeshStandardMaterial({
      map: createMicFoamTexture(THREE),
      roughness: 0.94,
      metalness: 0.04,
      envMapIntensity: 0.15
    });
    const meshGrilleMat = new THREE.MeshStandardMaterial({
      map: createMicMeshTexture(THREE),
      roughness: 0.26,
      metalness: 0.88,
      envMapIntensity: 1.5
    });
    const ledMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    micLedMeshes = [];

    [-0.17, 0.17].forEach(mx => {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.020, 0.105), metalDark);
      base.position.set(mx, 0.946, -0.66);
      base.castShadow = true;
      deskGroup.add(base);

      const btnLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.024, 0.004, 0.010),
        new THREE.MeshBasicMaterial({ color: 0x22c55e })
      );
      btnLed.position.set(mx, 0.957, -0.62);
      deskGroup.add(btnLed);

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(mx, 0.955, -0.68),
        new THREE.Vector3(mx * 0.96, 1.07, -0.675),
        new THREE.Vector3(mx * 0.88, 1.175, -0.625),
        new THREE.Vector3(mx * 0.84, 1.215, -0.545)
      ]);
      const neckGeo = new THREE.TubeGeometry(curve, 22, 0.0042, 10, false);
      const neckMesh = new THREE.Mesh(neckGeo, metalDark);
      neckMesh.castShadow = true;
      deskGroup.add(neckMesh);

      const tipPos = curve.getPoint(1);
      const ledRing = new THREE.Mesh(new THREE.CylinderGeometry(0.0068, 0.0068, 0.009, 14), ledMat.clone());
      ledRing.position.copy(tipPos);
      ledRing.rotation.x = 1.02;
      deskGroup.add(ledRing);
      micLedMeshes.push(ledRing);

      const capsule = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0085, 0.036, 14), foamMat);
      capsule.position.set(tipPos.x, tipPos.y + 0.011, tipPos.z + 0.017);
      capsule.rotation.x = 1.02;
      deskGroup.add(capsule);
    });

    // 6. 放送局ロゴ入りハンドマイク 3本（DFN / TRV / GAZ）
    const mediaMics = [
      { x: -0.28, z: -0.69, rotY: 0.24, code: 'DFN', bg: '#0d4a2d', accent: '#2ecc71' },
      { x: 0.0, z: -0.73, rotY: -0.02, code: 'TRV', bg: '#0a3f5e', accent: '#38bdf8' },
      { x: 0.28, z: -0.69, rotY: -0.24, code: 'GAZ', bg: '#6e2610', accent: '#f59e0b' }
    ];
    mediaMics.forEach(m => {
      const g = new THREE.Group();
      g.position.set(m.x, 0.936, m.z);
      g.rotation.y = m.rotY;

      const standBase = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.052, 0.015, 24), metalDark);
      standBase.position.y = 0.008;
      standBase.castShadow = true;
      g.add(standBase);

      const collarRing = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.014, 16), chromeMat);
      collarRing.position.y = 0.022;
      g.add(collarRing);

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.0052, 0.0055, 0.165, 12), chromeMat);
      post.position.y = 0.105;
      post.castShadow = true;
      g.add(post);

      const clip = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.014, 0.032, 14), metalDark);
      clip.position.set(0, 0.195, 0.012);
      clip.rotation.x = 0.56;
      g.add(clip);

      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.0095, 0.145, 16), metalDark);
      body.position.set(0, 0.215, 0.028);
      body.rotation.x = 0.56;
      body.castShadow = true;
      g.add(body);

      const flagTex = createMicFlagTexture(THREE, m.code, m.bg, m.accent);
      const flagMat = new THREE.MeshStandardMaterial({ map: flagTex, roughness: 0.36, metalness: 0.10, envMapIntensity: 0.45 });
      const flagTopMat = new THREE.MeshStandardMaterial({ color: 0x0d1117, roughness: 0.5, envMapIntensity: 0.2 });
      const flagCube = new THREE.Mesh(
        new THREE.BoxGeometry(0.048, 0.042, 0.048),
        [flagMat, flagMat, flagTopMat, flagTopMat, flagMat, flagMat]
      );
      flagCube.position.set(0, 0.236, 0.042);
      flagCube.rotation.x = 0.56;
      flagCube.castShadow = true;
      g.add(flagCube);

      const headRing = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.015, 0.007, 16), chromeMat);
      headRing.position.set(0, 0.264, 0.060);
      headRing.rotation.x = 0.56;
      g.add(headRing);

      const grille = new THREE.Mesh(new THREE.SphereGeometry(0.023, 18, 16), meshGrilleMat);
      grille.scale.set(1, 1.18, 1);
      grille.position.set(0, 0.284, 0.072);
      grille.rotation.x = 0.56;
      g.add(grille);

      deskGroup.add(g);
    });

    deskGroup.position.y = 0.06;
    scene.add(deskGroup);
  }

  // 自然な肩ラインのテーラードスーツ胴体（壺っぽさをなくしシャープな人間の肩シルエットに）
  function createTailoredTorsoGeometry(THREE) {
    const pts = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(0.140, 0.0),
      new THREE.Vector2(0.152, 0.22),
      new THREE.Vector2(0.186, 0.39),
      new THREE.Vector2(0.172, 0.455),
      new THREE.Vector2(0.112, 0.495),
      new THREE.Vector2(0.050, 0.515)
    ];
    const geo = new THREE.LatheGeometry(pts, 24);
    geo.scale(1.18, 1.0, 0.58);
    return geo;
  }

  function buildReportersAndCameras(THREE) {
    reporters = [];
    flashEmitters = [];
    recLampMeshes = [];

    // 視認性と重厚感を両立するシネマティック客席パレット
    const suitPalette = [0x162030, 0x1d2738, 0x1a2332, 0x242028, 0x141d2b, 0x1e2a3c];
    const skinPalette = [0x8b6a56, 0x7b5c49, 0x997660, 0x6b4f3e, 0x82624e];
    const hairPalette = [0x141312, 0x221b15, 0x2f241c, 0x3a404c, 0x181c24];
    const tiePalette = [0x4c1d28, 0x1e3a5f, 0x1d4236, 0x333f52, 0x4d3622];

    const tableMat = new THREE.MeshStandardMaterial({
      color: 0x17202e,
      roughness: 0.56,
      metalness: 0.16,
      envMapIntensity: 0.16
    });
    const tableEdgeMat = new THREE.MeshStandardMaterial({
      color: 0x253244,
      roughness: 0.38,
      metalness: 0.28,
      envMapIntensity: 0.24
    });
    const chairMat = new THREE.MeshStandardMaterial({
      color: 0x121822,
      roughness: 0.72,
      metalness: 0.1,
      envMapIntensity: 0.1
    });
    const screenMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
    const laptopShellMat = new THREE.MeshStandardMaterial({
      color: 0x2b3648,
      roughness: 0.30,
      metalness: 0.76,
      envMapIntensity: 0.45
    });
    const shirtMat = new THREE.MeshStandardMaterial({
      color: 0xb8c4d4,
      roughness: 0.82,
      envMapIntensity: 0.10
    });

    const sharedTorsoGeo = createTailoredTorsoGeometry(THREE);
    const sharedHeadGeo = new THREE.SphereGeometry(0.098, 28, 22);
    sharedHeadGeo.scale(0.86, 1.11, 0.93);

    const skinMats = skinPalette.map(hex => new THREE.MeshStandardMaterial({
      color: hex,
      roughness: 0.72,
      metalness: 0.02,
      envMapIntensity: 0.10
    }));

    const rows = [
      { z: -3.10, baseY: 0.08, xs: [-2.35, -1.40, -0.46, 0.46, 1.40, 2.35] },
      { z: -4.42, baseY: 0.32, xs: [-2.62, -1.56, -0.52, 0.52, 1.56, 2.62] },
      { z: -5.76, baseY: 0.58, xs: [-2.42, -1.45, -0.48, 0.48, 1.45, 2.42] }
    ];

    let repIdx = 0;
    rows.forEach((row, rIdx) => {
      const rowTable = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.66, 0.42), tableMat);
      rowTable.position.set(0, row.baseY + 0.33, row.z + 0.28);
      scene.add(rowTable);

      const tableTopEdge = new THREE.Mesh(new THREE.BoxGeometry(6.84, 0.022, 0.45), tableEdgeMat);
      tableTopEdge.position.set(0, row.baseY + 0.67, row.z + 0.28);
      scene.add(tableTopEdge);

      row.xs.forEach((rx, cIdx) => {
        const seed = repIdx * 17 + rIdx * 7 + cIdx * 3;
        const suitMat = new THREE.MeshStandardMaterial({
          color: suitPalette[seed % suitPalette.length],
          roughness: 0.86,
          metalness: 0.04,
          envMapIntensity: 0.06
        });
        const skinMat = skinMats[seed % skinMats.length];
        const hairMat = new THREE.MeshStandardMaterial({
          color: hairPalette[(seed + 2) % hairPalette.length],
          roughness: 0.88,
          metalness: 0.04,
          envMapIntensity: 0.08
        });

        const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.54, 0.06), chairMat);
        chairBack.position.set(rx, row.baseY + 0.66, row.z - 0.16);
        chairBack.rotation.x = -0.08;
        scene.add(chairBack);

        const personGroup = new THREE.Group();
        const seatedY = row.baseY;
        personGroup.position.set(rx, seatedY, row.z);
        personGroup.rotation.y = Math.atan2(-rx, -row.z) * 0.42;

        // テーラードスーツ胴体
        const torso = new THREE.Mesh(sharedTorsoGeo, suitMat);
        torso.position.set(0, 0.42, 0);
        personGroup.add(torso);

        // シャツ襟Vゾーン＋ネクタイ（暗所でほのかにフォーマル感を出す）
        const shirtV = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.030, 0.13, 14), shirtMat);
        shirtV.position.set(0, 0.87, 0.056);
        shirtV.scale.set(1.02, 1, 0.52);
        personGroup.add(shirtV);

        const tie = new THREE.Mesh(
          new THREE.BoxGeometry(0.023, 0.145, 0.011),
          new THREE.MeshStandardMaterial({ color: tiePalette[seed % tiePalette.length], roughness: 0.72, envMapIntensity: 0.05 })
        );
        tie.position.set(0, 0.81, 0.090);
        personGroup.add(tie);

        // 首＋頭部＋自然なフィットヘア（余計な丸球トッピングなし）
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.044, 0.08, 12), skinMat);
        neck.position.set(0, 0.945, 0.01);
        personGroup.add(neck);

        const headGroup = new THREE.Group();
        headGroup.position.set(0, 1.055, 0.016);

        const head = new THREE.Mesh(sharedHeadGeo, skinMat);
        headGroup.add(head);

        // 頭蓋との十分なクリアランスを確保した滑らかなヘアキャップ（Zファイティング完全防止）
        const isLonger = (seed % 3 === 1);
        const hairMain = new THREE.Mesh(
          new THREE.SphereGeometry(0.108, 28, 20, 0, Math.PI * 2, 0, Math.PI * (isLonger ? 0.64 : 0.56)),
          hairMat
        );
        hairMain.scale.set(0.91, 1.14, 1.00);
        hairMain.position.set(0, 0.013, -0.008);
        hairMain.rotation.x = -0.34;
        headGroup.add(hairMain);

        // 細フレームメガネ（控えめな金属反射のみ・約4人に1人）
        if (seed % 4 === 1) {
          const glassMatFrame = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.22, metalness: 0.9, envMapIntensity: 0.9 });
          const leftLens = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.0024, 8, 16), glassMatFrame);
          leftLens.position.set(-0.027, 0.006, 0.095);
          headGroup.add(leftLens);
          const rightLens = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.0024, 8, 16), glassMatFrame);
          rightLens.position.set(0.027, 0.006, 0.095);
          headGroup.add(rightLens);
          const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.0024, 0.0024), glassMatFrame);
          bridge.position.set(0, 0.008, 0.096);
          headGroup.add(bridge);
        }
        personGroup.add(headGroup);

        // 左右の腕（肩位置を胴体に滑らかになじませる）
        const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.034, 0.34, 12), suitMat);
        leftArm.position.set(-0.19, 0.68, 0.03);
        leftArm.rotation.z = 0.14;
        leftArm.rotation.x = -0.22;
        personGroup.add(leftArm);

        const rightArmGroup = new THREE.Group();
        rightArmGroup.position.set(0.19, 0.83, 0.02);
        const rightSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.034, 0.32, 12), suitMat);
        rightSleeve.position.set(0, -0.15, 0.02);
        rightSleeve.rotation.z = -0.10;
        rightArmGroup.add(rightSleeve);

        const handMic = new THREE.Mesh(
          new THREE.CylinderGeometry(0.011, 0.009, 0.14, 10),
          new THREE.MeshStandardMaterial({ color: 0x18202c, roughness: 0.32, metalness: 0.8, envMapIntensity: 0.7 })
        );
        handMic.position.set(-0.02, -0.32, 0.06);
        handMic.rotation.x = 0.55;
        rightArmGroup.add(handMic);
        personGroup.add(rightArmGroup);

        // ノートPC（暗い会場に青白く光るモニター）または一眼レフカメラマン
        const hasCamera = (rIdx >= 1 && (cIdx === 0 || cIdx === 5)) || (rIdx === 2 && cIdx === 2) || (rIdx === 0 && cIdx === 5);
        if (!hasCamera && (seed % 3 !== 0)) {
          const laptopBase = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.01, 0.18), laptopShellMat);
          laptopBase.position.set(rx, row.baseY + 0.688, row.z + 0.25);
          scene.add(laptopBase);

          const laptopLid = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.165, 0.01), laptopShellMat);
          laptopLid.position.set(rx, row.baseY + 0.768, row.z + 0.325);
          laptopLid.rotation.x = 0.24;
          scene.add(laptopLid);

          const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.23, 0.135), screenMat);
          glow.position.set(rx, row.baseY + 0.768, row.z + 0.318);
          glow.rotation.y = Math.PI;
          glow.rotation.x = -0.24;
          scene.add(glow);
        }

        if (hasCamera) {
          const camBody = new THREE.Mesh(
            new THREE.BoxGeometry(0.14, 0.10, 0.095),
            new THREE.MeshStandardMaterial({ color: 0x090c11, roughness: 0.32, metalness: 0.76, envMapIntensity: 0.6 })
          );
          camBody.position.set(0.03, 0.98, 0.19);
          personGroup.add(camBody);

          const isWhiteLens = (repIdx % 2 === 0);
          const lensMat = new THREE.MeshStandardMaterial({
            color: isWhiteLens ? 0x9aa4b2 : 0x161c26,
            roughness: 0.28,
            metalness: isWhiteLens ? 0.35 : 0.82,
            envMapIntensity: 0.75
          });
          const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.040, 0.22, 16), lensMat);
          lens.rotation.x = Math.PI / 2;
          lens.position.set(0.03, 0.98, 0.30);
          personGroup.add(lens);

          const glassFront = new THREE.Mesh(
            new THREE.CircleGeometry(0.030, 14),
            new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.06, metalness: 0.95, envMapIntensity: 1.6 })
          );
          glassFront.position.set(0.03, 0.98, 0.412);
          personGroup.add(glassFront);

          flashEmitters.push({ x: rx + 0.03, y: seatedY + 1.05, z: row.z + 0.42 });
        }

        scene.add(personGroup);
        reporters.push({
          idx: repIdx,
          group: personGroup,
          headGroup,
          rightArm: rightArmGroup,
          baseX: rx,
          baseY: seatedY,
          baseZ: row.z,
          currentLift: 0,
          targetLift: 0,
          armLift: 0,
          phase: (seed % 11) * 0.62
        });
        repIdx++;
      });
    });

    // 最上段（4段目）：三脚付きENG放送テレビカメラ 4台＋赤RECタリーランプ
    const tvXs = [-2.55, -0.86, 0.86, 2.55];
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x141a24, roughness: 0.32, metalness: 0.82, envMapIntensity: 0.55 });
    const matteMat = new THREE.MeshStandardMaterial({ color: 0x080b10, roughness: 0.85, envMapIntensity: 0.1 });
    const recMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

    tvXs.forEach((tx, idx) => {
      const baseY = 0.84;
      const tz = -7.25;
      const camGroup = new THREE.Group();
      camGroup.position.set(tx, baseY, tz);
      camGroup.rotation.y = Math.atan2(-tx, -tz) * 0.5;

      for (let leg = 0; leg < 3; leg++) {
        const ang = (leg / 3) * Math.PI * 2;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.012, 1.24, 8), metalMat);
        pole.position.set(Math.sin(ang) * 0.15, 0.58, Math.cos(ang) * 0.15);
        pole.rotation.z = -Math.sin(ang) * 0.14;
        pole.rotation.x = Math.cos(ang) * 0.14;
        camGroup.add(pole);
      }

      const box = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 0.48), metalMat);
      box.position.set(0, 1.26, 0);
      camGroup.add(box);

      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.16, 0.18), matteMat);
      hood.position.set(0, 1.26, 0.31);
      camGroup.add(hood);

      const lensGlass = new THREE.Mesh(
        new THREE.CircleGeometry(0.055, 16),
        new THREE.MeshStandardMaterial({ color: 0x60a5fa, roughness: 0.06, metalness: 0.94, envMapIntensity: 1.5 })
      );
      lensGlass.position.set(0, 1.26, 0.402);
      camGroup.add(lensGlass);

      const tally = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), recMat.clone());
      tally.position.set(0, 1.42, 0.22);
      camGroup.add(tally);
      recLampMeshes.push(tally);

      scene.add(camGroup);
      flashEmitters.push({ x: tx + (idx % 2 === 0 ? 0.38 : -0.38), y: baseY + 1.28, z: tz + 0.36 });
    });

    flashTexture = createAnamorphicFlashTexture(THREE);
  }

  function buildAtmosphereEffects(THREE) {
    bokehTexture = createBokehTexture(THREE);
    bokehSprites = [];
    const bokehSpots = [
      { x: -3.2, y: 2.55, z: -7.8, s: 0.52, c: 0xbfe0ff, op: 0.24 },
      { x: -1.65, y: 2.85, z: -8.1, s: 0.40, c: 0x93c5fd, op: 0.20 },
      { x: 1.75, y: 2.80, z: -8.0, s: 0.44, c: 0xbfe0ff, op: 0.22 },
      { x: 3.3, y: 2.50, z: -7.8, s: 0.54, c: 0xfde68a, op: 0.16 },
      { x: -0.9, y: 2.25, z: -7.0, s: 0.26, c: 0xfca5a5, op: 0.16 },
      { x: 0.9, y: 2.25, z: -7.0, s: 0.26, c: 0xfca5a5, op: 0.16 }
    ];
    bokehSpots.forEach((b, i) => {
      const mat = new THREE.SpriteMaterial({
        map: bokehTexture,
        color: b.c,
        transparent: true,
        opacity: b.op,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const sp = new THREE.Sprite(mat);
      sp.position.set(b.x, b.y, b.z);
      sp.scale.set(b.s, b.s, 1);
      scene.add(sp);
      bokehSprites.push({ sprite: sp, baseOp: b.op, phase: i * 1.1 });
    });

    const dustCount = 85;
    const posArr = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      posArr[i * 3] = (Math.random() - 0.5) * 7.0;
      posArr[i * 3 + 1] = 0.8 + Math.random() * 2.8;
      posArr[i * 3 + 2] = -1.2 - Math.random() * 5.8;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0xdbeafe,
      size: 0.020,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    dustPoints = new THREE.Points(dustGeo, dustMat);
    scene.add(dustPoints);
  }

  // --------------------------------------------------------------------------
  // フラッシュ＆インタラクション演出
  // --------------------------------------------------------------------------
  function spawnSingleFlash(THREE) {
    if (!scene || !flashTexture || flashEmitters.length === 0 || reducedMotion) return;
    const em = flashEmitters[Math.floor(Math.random() * flashEmitters.length)];
    const mat = new THREE.SpriteMaterial({
      map: flashTexture,
      color: 0xffffff,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const sprite = new THREE.Sprite(mat);
    const scaleX = 1.55 + Math.random() * 0.95;
    const scaleY = 0.62 + Math.random() * 0.36;
    sprite.position.set(
      em.x + (Math.random() - 0.5) * 0.16,
      em.y + (Math.random() - 0.5) * 0.08,
      em.z
    );
    sprite.scale.set(scaleX, scaleY, 1);
    scene.add(sprite);

    if (flashLight) {
      flashLight.position.set(sprite.position.x * 0.55, 1.9, -2.7);
      flashLight.intensity = 1.8 + Math.random() * 1.1;
    }
    if (deskFlashLight) {
      deskFlashLight.position.set(sprite.position.x * 0.25, 1.4, -1.15);
      deskFlashLight.intensity = 1.4 + Math.random() * 0.8;
    }
    camShake = Math.min(0.005, camShake + 0.0018);

    activeFlashes.push({
      sprite,
      born: performance.now(),
      life: 135 + Math.random() * 85,
      baseScaleX: scaleX,
      baseScaleY: scaleY
    });
  }

  function triggerFlashes(count = 6, spreadMs = 520) {
    if (!window.THREE || !scene || reducedMotion) return;
    const THREE = window.THREE;
    const n = Math.max(1, Math.min(18, count));
    if (typeof SoundEngine !== 'undefined' && SoundEngine && typeof SoundEngine.playCameraShutter === 'function') {
      const burst = Math.max(1, Math.min(4, Math.round(n / 2)));
      SoundEngine.playCameraShutter(burst);
    }
    for (let i = 0; i < n; i++) {
      const delay = i === 0 ? 15 : Math.round(Math.random() * spreadMs);
      const tid = setTimeout(() => {
        spawnSingleFlash(THREE);
      }, delay);
      pendingFlashTimers.push(tid);
    }
  }

  function focusQuestion(qIdx, options = {}) {
    activeQuestionIdx = Math.max(0, Math.min(2, Number(qIdx) || 0));
    const targetRepIdx = QUESTION_REPORTER_MAP[activeQuestionIdx] ?? 1;

    reporters.forEach(r => {
      r.targetLift = r.idx === targetRepIdx ? 0.30 : 0;
    });

    const activeRep = reporters.find(r => r.idx === targetRepIdx);
    const isPortrait = mountContainer && mountContainer.clientWidth < mountContainer.clientHeight;
    if (activeRep) {
      lookTarget.x = activeRep.baseX * 0.52;
      lookTarget.y = activeRep.baseY + 0.98;
      lookTarget.z = activeRep.baseZ;
      camFovTarget = isPortrait ? 58 : 49;

      if (activeSpotLight) {
        activeSpotLight.target.position.set(
          activeRep.baseX,
          activeRep.baseY + 1.08,
          activeRep.baseZ
        );
      }
    } else {
      lookTarget.x = 0;
      lookTarget.y = 1.05;
      lookTarget.z = -4.2;
      camFovTarget = isPortrait ? 58 : 50;
    }

    if (options.flash !== false) {
      triggerFlashes(options.flashCount || 5, 440);
    }
  }

  function onAnswerSelected(intensity = 'normal') {
    const isPortrait = mountContainer && mountContainer.clientWidth < mountContainer.clientHeight;
    const baseFov = isPortrait ? 56 : 47;
    camFovTarget = intensity === 'bold' ? baseFov - 2.5 : baseFov;
    const burst = intensity === 'bold' ? 14 : (intensity === 'calm' ? 5 : 8);
    triggerFlashes(burst, intensity === 'bold' ? 820 : 520);
  }

  function animate(now) {
    rafId = requestAnimationFrame(animate);
    if (!renderer || !scene || !camera) return;

    const elapsed = (now - startTime) * 0.001;

    const breathX = reducedMotion ? 0 : Math.sin(elapsed * 1.05) * 0.007;
    const breathY = reducedMotion ? 0 : Math.cos(elapsed * 1.55) * 0.0045;
    const shakeX = camShake > 0.0002 ? (Math.random() - 0.5) * camShake : 0;
    const shakeY = camShake > 0.0002 ? (Math.random() - 0.5) * camShake : 0;
    camShake *= 0.84;

    camera.position.set(breathX + shakeX, 1.33 + breathY + shakeY, 0.12);

    const lerpRate = 0.072;
    lookCurrent.x += (lookTarget.x - lookCurrent.x) * lerpRate;
    lookCurrent.y += (lookTarget.y - lookCurrent.y) * lerpRate;
    lookCurrent.z += (lookTarget.z - lookCurrent.z) * lerpRate;
    camera.lookAt(lookCurrent.x, lookCurrent.y, lookCurrent.z);

    if (Math.abs(camFovTarget - camFovCurrent) > 0.02) {
      camFovCurrent += (camFovTarget - camFovCurrent) * 0.08;
      camera.fov = camFovCurrent;
      camera.updateProjectionMatrix();
    }

    reporters.forEach(r => {
      r.currentLift += (r.targetLift - r.currentLift) * 0.11;
      r.group.position.y = r.baseY + r.currentLift;

      const wantArm = r.targetLift > 0.05 ? 1 : 0;
      r.armLift += (wantArm - r.armLift) * 0.12;
      r.rightArm.rotation.x = -1.25 * r.armLift;
      r.rightArm.rotation.z = 0.28 * r.armLift;

      if (!reducedMotion) {
        if (wantArm > 0.5) {
          r.headGroup.rotation.x = Math.sin(elapsed * 3.2) * 0.045;
          r.headGroup.rotation.y = Math.sin(elapsed * 1.4) * 0.03;
        } else {
          r.headGroup.rotation.x = Math.sin(elapsed * 1.2 + r.phase) * 0.032;
          r.headGroup.rotation.y = Math.cos(elapsed * 0.75 + r.phase) * 0.045;
        }
      }
    });

    const recOn = Math.sin(elapsed * 3.2) > -0.2;
    recLampMeshes.forEach(m => {
      if (m.material) m.material.color.setHex(recOn ? 0xef4444 : 0x450a0a);
    });
    if (!reducedMotion) {
      bokehSprites.forEach(b => {
        b.sprite.material.opacity = b.baseOp * (0.85 + 0.15 * Math.sin(elapsed * 1.4 + b.phase));
      });
      if (dustPoints) {
        dustPoints.position.y = Math.sin(elapsed * 0.35) * 0.06;
        dustPoints.rotation.y = elapsed * 0.015;
      }
    }

    if (flashLight && flashLight.intensity > 0.01) {
      flashLight.intensity *= 0.72;
      if (flashLight.intensity < 0.02) flashLight.intensity = 0;
    }
    if (deskFlashLight && deskFlashLight.intensity > 0.01) {
      deskFlashLight.intensity *= 0.72;
      if (deskFlashLight.intensity < 0.02) deskFlashLight.intensity = 0;
    }
    for (let i = activeFlashes.length - 1; i >= 0; i--) {
      const f = activeFlashes[i];
      const t = (now - f.born) / f.life;
      if (t >= 1) {
        scene.remove(f.sprite);
        if (f.sprite.material) f.sprite.material.dispose();
        activeFlashes.splice(i, 1);
      } else {
        const alpha = 1 - t * t;
        f.sprite.material.opacity = alpha;
        f.sprite.scale.set(
          f.baseScaleX * (1 + t * 0.50),
          f.baseScaleY * (1 + t * 0.30),
          1
        );
      }
    }

    renderer.render(scene, camera);
  }

  function syncSize() {
    if (!mountContainer || !renderer || !camera) return;
    const w = Math.max(1, mountContainer.clientWidth || window.innerWidth || 375);
    const h = Math.max(1, mountContainer.clientHeight || window.innerHeight || 812);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const portraitBoost = w < h ? Math.min(11, ((h / w) - 1) * 8.5) : 0;
    camFovTarget = 49 + portraitBoost;
    camFovCurrent = camFovTarget;
    camera.fov = camFovCurrent;
    camera.updateProjectionMatrix();
  }

  function setPressBgmSuppressed(suppressed) {
    if (typeof SoundEngine !== 'undefined' && SoundEngine && typeof SoundEngine.setBgmSuppressed === 'function') {
      SoundEngine.setBgmSuppressed('press3d', Boolean(suppressed));
    }
    if (typeof SoundEngine !== 'undefined' && SoundEngine && typeof SoundEngine.setPressAmbience === 'function') {
      SoundEngine.setPressAmbience(Boolean(suppressed));
    }
  }

  async function mount(containerEl, options = {}) {
    unmount({ keepBgmSuppress: true });
    if (!containerEl) {
      setPressBgmSuppressed(false);
      return false;
    }
    mountContainer = containerEl;
    setPressBgmSuppressed(true);
    reducedMotion = prefersReducedMotion();

    try {
      const THREE = await ensureThreeLoaded();
      if (mountContainer !== containerEl || !containerEl.isConnected || containerEl.classList.contains('hidden')) {
        unmount();
        return false;
      }

      const w = Math.max(1, containerEl.clientWidth || window.innerWidth || 375);
      const h = Math.max(1, containerEl.clientHeight || window.innerHeight || 812);

      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance'
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
      renderer.shadowMap.enabled = true;
      if (THREE.PCFSoftShadowMap) renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      if ('toneMapping' in renderer && THREE.ACESFilmicToneMapping) {
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.28;
      }
      if ('outputColorSpace' in renderer && THREE.SRGBColorSpace) {
        renderer.outputColorSpace = THREE.SRGBColorSpace;
      }

      renderer.domElement.className = 'gm-press-3d-canvas';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';

      containerEl.innerHTML = '';
      containerEl.appendChild(renderer.domElement);
      containerEl.classList.add('is-ready');

      const canvasEl = renderer.domElement;
      canvasEl.addEventListener('webglcontextlost', handleContextLost, false);
      canvasEl.addEventListener('webglcontextrestored', handleContextRestored, false);
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', handleVisibilityChange);
      }

      camera = new THREE.PerspectiveCamera(50, w / h, 0.08, 32);
      camera.position.set(0, 1.33, 0.12);

      buildScene(THREE, options || {});
      syncSize();

      startTime = performance.now();
      lookCurrent = { x: 0, y: 1.12, z: -4.2 };
      lookTarget = { x: 0, y: 1.12, z: -4.2 };

      const initFlashCount = options.mood === 'celebration' ? 11 : (options.mood === 'crisis' ? 4 : 5);
      if (typeof SoundEngine !== 'undefined' && SoundEngine && typeof SoundEngine.setPressAmbience === 'function') {
        SoundEngine.setPressAmbience(true, options.mood || 'normal');
      }
      if (typeof SoundEngine !== 'undefined' && SoundEngine && typeof SoundEngine.playPressReaction === 'function') {
        SoundEngine.playPressReaction(options.mood || 'normal');
      }
      focusQuestion(options.questionIndex || 0, { flash: true, flashCount: initFlashCount });

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => syncSize());
        resizeObserver.observe(containerEl);
      } else {
        window.addEventListener('resize', syncSize);
      }

      rafId = requestAnimationFrame(animate);
      return true;
    } catch (err) {
      if (typeof console !== 'undefined' && console.warn) {
        console.warn('[GmPress3D] mount failed:', err);
      }
      unmount();
      return false;
    }
  }

  function handleContextLost(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (mountContainer) mountContainer.classList.remove('is-ready');
  }

  function handleContextRestored() {
    if (!renderer || !scene || !mountContainer || !mountContainer.isConnected) return;
    mountContainer.classList.add('is-ready');
    if (!rafId && (typeof document === 'undefined' || !document.hidden)) {
      rafId = requestAnimationFrame(animate);
    }
  }

  function handleVisibilityChange() {
    if (typeof document === 'undefined') return;
    if (document.hidden) {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    } else if (renderer && scene && mountContainer && mountContainer.isConnected && !rafId) {
      rafId = requestAnimationFrame(animate);
    }
  }

  function clearPendingTimers() {
    while (pendingFlashTimers.length > 0) {
      clearTimeout(pendingFlashTimers.pop());
    }
  }

  function unmount(opts) {
    clearPendingTimers();
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (resizeObserver) {
      try { resizeObserver.disconnect(); } catch (_) {}
      resizeObserver = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', syncSize);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    }

    activeFlashes = [];
    reporters = [];
    flashEmitters = [];
    recLampMeshes = [];
    micLedMeshes = [];
    bokehSprites = [];
    dustPoints = null;
    flashLight = null;
    deskFlashLight = null;
    activeSpotLight = null;
    flashTexture = null;
    bokehTexture = null;

    while (disposableTextures.length > 0) {
      const t = disposableTextures.pop();
      try { t.dispose(); } catch (_) {}
    }
    if (envRenderTarget) {
      try { envRenderTarget.dispose(); } catch (_) {}
      envRenderTarget = null;
    }

    if (scene) {
      scene.traverse(obj => {
        if (obj.geometry) {
          try { obj.geometry.dispose(); } catch (_) {}
        }
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach(m => {
            if (m && typeof m.dispose === 'function') {
              try { m.dispose(); } catch (_) {}
            }
          });
        }
      });
      scene = null;
    }
    if (renderer) {
      try {
        if (renderer.domElement) {
          renderer.domElement.removeEventListener('webglcontextlost', handleContextLost, false);
          renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored, false);
        }
        renderer.dispose();
        if (typeof renderer.forceContextLoss === 'function') {
          renderer.forceContextLoss();
        }
        if (renderer.domElement && renderer.domElement.parentNode) {
          renderer.domElement.parentNode.removeChild(renderer.domElement);
        }
      } catch (_) {}
      renderer = null;
    }
    camera = null;
    if (mountContainer) {
      mountContainer.classList.remove('is-ready');
    }
    mountContainer = null;
    if (!opts || !opts.keepBgmSuppress) {
      setPressBgmSuppressed(false);
    }
  }

  function isMounted() {
    return Boolean(renderer && scene && mountContainer && mountContainer.isConnected);
  }

  const api = {
    mount,
    unmount,
    isMounted,
    focusQuestion,
    onAnswerSelected,
    triggerFlashes
  };

  if (global) {
    global.GmPress3D = api;
  }
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
