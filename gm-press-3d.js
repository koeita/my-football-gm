// ==========================================================================
// 一人称視点（First-Person POV）シネマティック3D就任記者会見エンジン (gm-press-3d.js)
// ACESFilmic + 高精細PMREM環境マップ + PBR(bump/roughness/clearcoat) + 接地影 + 動的報道陣リアクション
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
  let answerPulseUntil = 0;
  let answerPulseIntensity = 'normal';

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
  // 高精細プロシージャル暗所スタジオ環境マップ (1024x512)
  // 金属・ガラス・クリア塗装ウォールナットに自然なスタジオ照明を映り込ませる
  // --------------------------------------------------------------------------
  function createStudioEnvironment(THREE, rendererInst, clubPrimary) {
    const w = 1024;
    const h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0.0, '#0a101b');
    bg.addColorStop(0.32, '#070b14');
    bg.addColorStop(0.55, '#05080f');
    bg.addColorStop(1.0, '#020306');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 水平のソフトな建築間接光（ガラスやクロームの横ハイライト帯）
    const horizonGlow = ctx.createLinearGradient(0, h * 0.42, 0, h * 0.56);
    horizonGlow.addColorStop(0, 'rgba(0,0,0,0)');
    horizonGlow.addColorStop(0.5, 'rgba(72, 118, 178, 0.16)');
    horizonGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = horizonGlow;
    ctx.fillRect(0, h * 0.42, w, h * 0.14);

    // 天井ソフトボックス・スポット・サイド暖色ウォール・遠景ナイター反射
    const panels = [
      { x: 210, y: 46, rx: 84, ry: 16, color: 'rgba(255, 245, 228, 0.92)' },
      { x: 512, y: 38, rx: 126, ry: 18, color: 'rgba(255, 250, 240, 0.98)' },
      { x: 814, y: 46, rx: 84, ry: 16, color: 'rgba(255, 245, 228, 0.92)' },
      { x: 356, y: 92, rx: 40, ry: 12, color: 'rgba(220, 238, 255, 0.72)' },
      { x: 668, y: 92, rx: 40, ry: 12, color: 'rgba(220, 238, 255, 0.72)' },
      // 窓側ナイター照明のクールブルー反射
      { x: 310, y: 196, rx: 64, ry: 26, color: 'rgba(128, 192, 255, 0.55)' },
      { x: 714, y: 196, rx: 64, ry: 26, color: 'rgba(128, 192, 255, 0.55)' },
      // 左右ウォールナット壁のウォーム建築照明反射
      { x: 96, y: 248, rx: 74, ry: 20, color: 'rgba(220, 165, 110, 0.30)' },
      { x: 928, y: 248, rx: 74, ry: 20, color: 'rgba(220, 165, 110, 0.30)' },
      // クラブカラーの控えめな環境リム
      { x: 512, y: 258, rx: 170, ry: 20, color: hexToCss(clubPrimary, 0.22) }
    ];
    panels.forEach(p => {
      const grad = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, p.rx);
      grad.addColorStop(0, p.color);
      grad.addColorStop(0.55, p.color.replace(/[\d.]+\)$/, m => `${(parseFloat(m) * 0.32).toFixed(3)})`));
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
  // 接地影（ソフトなアンビエントオクルージョン）テクスチャ
  // --------------------------------------------------------------------------
  function createContactShadowTexture(THREE) {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const c = size / 2;
    const g = ctx.createRadialGradient(c, c, 4, c, c, c);
    g.addColorStop(0.0, 'rgba(0, 0, 0, 0.72)');
    g.addColorStop(0.42, 'rgba(0, 0, 0, 0.38)');
    g.addColorStop(0.76, 'rgba(0, 0, 0, 0.10)');
    g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return trackTex(new THREE.CanvasTexture(canvas));
  }

  function addContactShadow(THREE, parent, shadowTex, x, y, z, w, d, opacity = 0.65) {
    const mat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  // --------------------------------------------------------------------------
  // プロシージャル PBR テクスチャ群（カラー + bump + roughness）
  // --------------------------------------------------------------------------
  function createWalnutWoodMaps(THREE) {
    const w = 1024;
    const h = 512;
    const colCanvas = document.createElement('canvas');
    colCanvas.width = w;
    colCanvas.height = h;
    const ctx = colCanvas.getContext('2d');

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = w;
    bumpCanvas.height = h;
    const bctx = bumpCanvas.getContext('2d');

    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = w;
    roughCanvas.height = h;
    const rctx = roughCanvas.getContext('2d');

    const baseGrad = ctx.createLinearGradient(0, 0, w, h);
    baseGrad.addColorStop(0, '#24160e');
    baseGrad.addColorStop(0.5, '#2b1a10');
    baseGrad.addColorStop(1, '#1d110a');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, w, h);

    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, w, h);

    rctx.fillStyle = '#3c3c3c'; // クリア塗装の低粗度ベース
    rctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 160; i++) {
      const y = (i / 160) * h;
      const isDark = i % 3 === 0;
      const isHighlight = i % 5 === 1;
      const shade = isDark
        ? 'rgba(10, 5, 2, 0.56)'
        : (isHighlight ? 'rgba(84, 52, 30, 0.34)' : 'rgba(46, 28, 16, 0.36)');
      const lw = 1.1 + (i % 5) * 0.85;

      ctx.strokeStyle = shade;
      ctx.lineWidth = lw;
      bctx.strokeStyle = isDark ? 'rgba(48,48,48,0.55)' : 'rgba(168,168,168,0.28)';
      bctx.lineWidth = lw * 0.8;
      rctx.strokeStyle = isDark ? 'rgba(110,110,110,0.45)' : 'rgba(42,42,42,0.35)';
      rctx.lineWidth = lw;

      ctx.beginPath();
      bctx.beginPath();
      rctx.beginPath();
      for (let x = 0; x <= w; x += 24) {
        const wave = Math.sin(x * 0.009 + i * 0.35) * 5.2 + Math.cos(x * 0.0038 - i * 0.16) * 3.1;
        const yy = y + wave;
        if (x === 0) {
          ctx.moveTo(x, yy);
          bctx.moveTo(x, yy);
          rctx.moveTo(x, yy);
        } else {
          ctx.lineTo(x, yy);
          bctx.lineTo(x, yy);
          rctx.lineTo(x, yy);
        }
      }
      ctx.stroke();
      bctx.stroke();
      rctx.stroke();
    }

    // 導管の微細な縦筋
    for (let n = 0; n < 1600; n++) {
      const nx = (n * 173) % w;
      const ny = (n * 89) % h;
      const len = 14 + (n % 28);
      ctx.fillStyle = n % 3 === 0 ? 'rgba(255, 220, 185, 0.032)' : 'rgba(0, 0, 0, 0.18)';
      ctx.fillRect(nx, ny, len, 1);
      bctx.fillStyle = n % 2 === 0 ? 'rgba(30,30,30,0.35)' : 'rgba(190,190,190,0.16)';
      bctx.fillRect(nx, ny, len, 1);
      rctx.fillStyle = n % 2 === 0 ? 'rgba(135,135,135,0.28)' : 'rgba(50,50,50,0.18)';
      rctx.fillRect(nx, ny, len, 1);
    }

    const map = trackTex(new THREE.CanvasTexture(colCanvas));
    const bumpMap = trackTex(new THREE.CanvasTexture(bumpCanvas));
    const roughnessMap = trackTex(new THREE.CanvasTexture(roughCanvas));
    [map, bumpMap, roughnessMap].forEach(t => {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(2, 1);
    });
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return { map, bumpMap, roughnessMap };
  }

  function createLeatherMaps(THREE) {
    const size = 512;
    const colCanvas = document.createElement('canvas');
    colCanvas.width = size;
    colCanvas.height = size;
    const ctx = colCanvas.getContext('2d');

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bctx = bumpCanvas.getContext('2d');

    ctx.fillStyle = '#11151b';
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, size, size);

    // 本革シボ（グレイン）
    for (let i = 0; i < 6500; i++) {
      const x = (i * 97 + (i % 13) * 17) % size;
      const y = (i * 193 + (i % 19) * 11) % size;
      const r = 1 + (i % 2);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.024)' : 'rgba(0,0,0,0.28)';
      ctx.fillRect(x, y, r, r);
      bctx.fillStyle = i % 2 === 0 ? 'rgba(175,175,175,0.35)' : 'rgba(55,55,55,0.42)';
      bctx.fillRect(x, y, r + 1, r + 1);
    }

    // 周囲の繊細な型押し溝＆ステッチ
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.lineWidth = 4;
    ctx.strokeRect(16, 16, size - 32, size - 32);

    ctx.strokeStyle = 'rgba(158, 174, 196, 0.24)';
    ctx.setLineDash([7, 6]);
    ctx.lineWidth = 1.8;
    ctx.strokeRect(20, 20, size - 40, size - 40);

    bctx.strokeStyle = '#303030';
    bctx.lineWidth = 4;
    bctx.strokeRect(16, 16, size - 32, size - 32);

    const map = trackTex(new THREE.CanvasTexture(colCanvas));
    const bumpMap = trackTex(new THREE.CanvasTexture(bumpCanvas));
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return { map, bumpMap };
  }

  function createSuitFabricBumpMap(THREE) {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    // 細かなウール綾織りパターン
    for (let y = 0; y < size; y += 2) {
      for (let x = 0; x < size; x += 2) {
        const v = ((x + y) % 4 === 0) ? 148 : 108;
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 2, 2);
      }
    }
    const tex = trackTex(new THREE.CanvasTexture(canvas));
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(8, 8);
    return tex;
  }

  function createBriefingSheetTexture(THREE, clubName, divCode, clubPrimary) {
    const w = 512;
    const h = 640;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    // 上質紙のわずかなオフホワイト
    const paper = ctx.createLinearGradient(0, 0, 0, h);
    paper.addColorStop(0, '#dde3ec');
    paper.addColorStop(1, '#cfd7e2');
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = hexToCss(clubPrimary, 0.92);
    ctx.fillRect(36, 40, w - 72, 7);

    ctx.fillStyle = '#1e293b';
    ctx.font = '900 22px sans-serif';
    ctx.fillText('PRESS BRIEFING', 38, 80);

    ctx.font = 'bold 17px sans-serif';
    ctx.fillStyle = '#475569';
    ctx.fillText(`${divCode || 'ENG-D1'}  /  ${(clubName || 'CLUB').slice(0, 18)}`, 38, 108);

    ctx.fillStyle = 'rgba(30, 41, 59, 0.14)';
    ctx.fillRect(38, 126, w - 76, 2);

    for (let i = 0; i < 18; i++) {
      const y = 152 + i * 24;
      const isHead = i % 5 === 0;
      const len = i % 4 === 3 ? 210 : (330 + ((i * 53) % 88));
      ctx.fillStyle = isHead ? '#334155' : '#8596ab';
      ctx.fillRect(38, y, isHead ? 180 : len, isHead ? 7 : 4.5);
    }

    // 署名欄の罫線
    ctx.fillStyle = 'rgba(30, 41, 59, 0.25)';
    ctx.fillRect(38, h - 68, 180, 2);
    ctx.fillRect(w - 178, h - 68, 140, 2);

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
    grad.addColorStop(0, '#0f131b');
    grad.addColorStop(0.45, '#1d2633');
    grad.addColorStop(1, '#0c1017');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // ヘアライン金属筋
    for (let y = 0; y < h; y += 2) {
      ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(0, y, w, 1);
    }

    ctx.fillStyle = hexToCss(clubPrimary);
    ctx.fillRect(0, 0, 14, h);
    ctx.fillRect(0, h - 5, w, 5);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText('GENERAL MANAGER', 34, 42);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 35px sans-serif';
    ctx.fillText(String(gmName || 'L. VANCE').slice(0, 18), 34, 88);

    ctx.fillStyle = 'rgba(203, 213, 225, 0.62)';
    ctx.font = 'bold 15px sans-serif';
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

    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, bgHex);
    grad.addColorStop(1, '#090d14');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, size, 24);
    ctx.fillRect(0, size - 20, size, 20);

    // 微細な枠エッジ
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, size - 4, size - 4);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 74px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(code, size / 2, size / 2 + 2);

    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText('LIVE SPORT', size / 2, size - 40);

    const tex = trackTex(new THREE.CanvasTexture(canvas));
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createMicFoamMaps(THREE) {
    const size = 128;
    const colCanvas = document.createElement('canvas');
    colCanvas.width = size;
    colCanvas.height = size;
    const ctx = colCanvas.getContext('2d');

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bctx = bumpCanvas.getContext('2d');

    ctx.fillStyle = '#12151b';
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 3200; i++) {
      const x = (i * 37) % size;
      const y = (i * 89) % size;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.52)';
      ctx.fillRect(x, y, 2, 2);
      bctx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#3a3a3a';
      bctx.fillRect(x, y, 2, 2);
    }
    const map = trackTex(new THREE.CanvasTexture(colCanvas));
    const bumpMap = trackTex(new THREE.CanvasTexture(bumpCanvas));
    [map, bumpMap].forEach(t => {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(3, 3);
    });
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return { map, bumpMap };
  }

  function createMicMeshMaps(THREE) {
    const size = 128;
    const colCanvas = document.createElement('canvas');
    colCanvas.width = size;
    colCanvas.height = size;
    const ctx = colCanvas.getContext('2d');

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bctx = bumpCanvas.getContext('2d');

    ctx.fillStyle = '#171c24';
    ctx.fillRect(0, 0, size, size);
    bctx.fillStyle = '#202020';
    bctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = '#7c8ca3';
    ctx.lineWidth = 1.6;
    bctx.strokeStyle = '#e5e5e5';
    bctx.lineWidth = 1.8;

    for (let i = -size; i < size * 2; i += 8) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i, size);
      ctx.lineTo(i + size, 0);
      ctx.stroke();

      bctx.beginPath();
      bctx.moveTo(i, 0);
      bctx.lineTo(i + size, size);
      bctx.stroke();
      bctx.beginPath();
      bctx.moveTo(i, size);
      bctx.lineTo(i + size, 0);
      bctx.stroke();
    }

    const map = trackTex(new THREE.CanvasTexture(colCanvas));
    const bumpMap = trackTex(new THREE.CanvasTexture(bumpCanvas));
    [map, bumpMap].forEach(t => {
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(2, 2);
    });
    if (THREE.SRGBColorSpace) map.colorSpace = THREE.SRGBColorSpace;
    return { map, bumpMap };
  }

  // 記者ノートPC画面テクスチャ（速報エディタ・音声波形風のリアルな発光UI）
  function createLaptopScreenTexture(THREE, variant = 0) {
    const w = 128;
    const h = 80;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = variant % 2 === 0 ? '#0f1c2e' : '#122132';
    ctx.fillRect(0, 0, w, h);

    // 上部バー
    ctx.fillStyle = variant % 3 === 0 ? '#2ecc71' : '#38bdf8';
    ctx.fillRect(6, 6, 32, 4);
    ctx.fillStyle = 'rgba(226, 232, 240, 0.35)';
    ctx.fillRect(44, 6, 76, 4);

    // 記事テキスト行
    for (let i = 0; i < 7; i++) {
      const len = 46 + ((i * 23 + variant * 17) % 62);
      ctx.fillStyle = i === 0 ? 'rgba(241, 245, 249, 0.78)' : 'rgba(148, 197, 248, 0.45)';
      ctx.fillRect(8, 18 + i * 7, Math.min(len, w - 16), i === 0 ? 3.5 : 2.5);
    }

    // 下部録音波形バー
    ctx.fillStyle = 'rgba(56, 189, 248, 0.65)';
    for (let x = 8; x < w - 10; x += 4) {
      const bh = 2 + ((x * 7 + variant * 5) % 8);
      ctx.fillRect(x, h - 6 - bh, 2, bh);
    }

    const tex = trackTex(new THREE.CanvasTexture(canvas));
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
    sky.addColorStop(0.0, '#02050a');
    sky.addColorStop(0.42, '#081120');
    sky.addColorStop(0.70, '#0a1824');
    sky.addColorStop(1.0, '#04070c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // 夜のスタジアム投光器（ボケたシネマティック遠景光源）
    const floodlights = [
      { x: 165, y: 112, r: 132, c: 'rgba(160, 212, 255, 0.38)' },
      { x: 350, y: 94, r: 102, c: 'rgba(182, 224, 255, 0.26)' },
      { x: 674, y: 94, r: 102, c: 'rgba(182, 224, 255, 0.26)' },
      { x: 859, y: 112, r: 132, c: 'rgba(160, 212, 255, 0.38)' }
    ];
    floodlights.forEach(fl => {
      const g = ctx.createRadialGradient(fl.x, fl.y, 4, fl.x, fl.y, fl.r);
      g.addColorStop(0, 'rgba(240, 249, 255, 0.80)');
      g.addColorStop(0.22, fl.c);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(fl.x - fl.r, fl.y - fl.r, fl.r * 2, fl.r * 2);
    });

    // スタジアムスタンド層・屋根トラスの遠景シルエット
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 216);
    ctx.quadraticCurveTo(w / 2, 144, w, 216);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.09)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 252);
    ctx.quadraticCurveTo(w / 2, 202, w, 252);
    ctx.stroke();

    // ガラス表面の斜め微細反射（本物のガラス感）
    const glassSheen = ctx.createLinearGradient(0, 0, w, 300);
    glassSheen.addColorStop(0.0, 'rgba(255, 255, 255, 0)');
    glassSheen.addColorStop(0.28, 'rgba(200, 226, 255, 0.038)');
    glassSheen.addColorStop(0.34, 'rgba(255, 255, 255, 0)');
    glassSheen.addColorStop(0.68, 'rgba(200, 226, 255, 0.028)');
    glassSheen.addColorStop(0.74, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glassSheen;
    ctx.fillRect(0, 0, w, 296);

    const pitchGlow = ctx.createRadialGradient(w / 2, h * 0.78, 20, w / 2, h * 0.78, 440);
    pitchGlow.addColorStop(0, 'rgba(46, 204, 113, 0.15)');
    pitchGlow.addColorStop(0.55, 'rgba(28, 110, 70, 0.05)');
    pitchGlow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = pitchGlow;
    ctx.fillRect(0, h * 0.38, w, h * 0.62);

    // 窓枠マリオン陰影
    ctx.fillStyle = 'rgba(5, 8, 13, 0.94)';
    for (let mx = 0; mx <= w; mx += 128) {
      ctx.fillRect(mx - 4, 0, 8, h);
    }
    ctx.fillRect(0, 294, w, 12);

    // 下部吸音ウォール（控えめなクラブカラー帯＋建築サイン）
    ctx.fillStyle = '#06090e';
    ctx.fillRect(0, 306, w, h - 306);
    ctx.fillStyle = hexToCss(clubPrimary, 0.48);
    ctx.fillRect(0, 306, w, 2.5);

    ctx.fillStyle = 'rgba(203, 213, 225, 0.13)';
    ctx.font = '700 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${divCode || 'ENG-D1'}  ·  PRESS AUDITORIUM`, w / 2, 342);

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
    core.addColorStop(0.16, 'rgba(232, 245, 255, 0.94)');
    core.addColorStop(0.45, 'rgba(130, 195, 255, 0.30)');
    core.addColorStop(1.0, 'rgba(80, 150, 255, 0.0)');
    ctx.fillStyle = core;
    ctx.fillRect(0, 0, w, h);

    const streak = ctx.createLinearGradient(0, cy, w, cy);
    streak.addColorStop(0.0, 'rgba(100, 180, 255, 0)');
    streak.addColorStop(0.24, 'rgba(135, 200, 255, 0.42)');
    streak.addColorStop(0.5, 'rgba(255, 255, 255, 1.0)');
    streak.addColorStop(0.76, 'rgba(135, 200, 255, 0.42)');
    streak.addColorStop(1.0, 'rgba(100, 180, 255, 0)');
    ctx.fillStyle = streak;
    ctx.fillRect(0, cy - 2.5, w, 5);

    const softStreak = ctx.createLinearGradient(0, cy, w, cy);
    softStreak.addColorStop(0.0, 'rgba(70, 145, 255, 0)');
    softStreak.addColorStop(0.5, 'rgba(145, 205, 255, 0.36)');
    softStreak.addColorStop(1.0, 'rgba(70, 145, 255, 0)');
    ctx.fillStyle = softStreak;
    ctx.fillRect(10, cy - 9, w - 20, 18);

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
    grad.addColorStop(0.0, 'rgba(215, 236, 255, 0.28)');
    grad.addColorStop(0.70, 'rgba(170, 210, 255, 0.18)');
    grad.addColorStop(0.88, 'rgba(232, 246, 255, 0.36)');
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
    grad.addColorStop(0.0, 'rgba(210, 234, 255, 0.14)');
    grad.addColorStop(0.38, 'rgba(175, 212, 248, 0.05)');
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
          fogDensity: 0.029,
          ambientColor: 0x2c3b54,
          ambientInt: 0.80,
          hemiSky: 0x90b0d8,
          hemiGround: 0x1c222e,
          hemiInt: 0.80,
          podiumColor: 0xfff6e5,
          podiumInt: 4.5,
          hallFillColor: 0xfff0d8,
          hallFillInt: 1.02,
          rimColor: 0xfcd34d,
          rimInt: 1.75,
          spotColor: 0xfffbeb,
          spotInt: 4.7,
          exposure: 1.34
        }
      : (mood === 'crisis'
        ? {
            bg: 0x070b12,
            fogDensity: 0.043,
            ambientColor: 0x152033,
            ambientInt: 0.46,
            hemiSky: 0x4b6588,
            hemiGround: 0x0e131b,
            hemiInt: 0.48,
            podiumColor: 0xe6f0ff,
            podiumInt: 3.8,
            hallFillColor: 0x9fc2f5,
            hallFillInt: 0.60,
            rimColor: 0x38bdf8,
            rimInt: 1.95,
            spotColor: 0xdbeafe,
            spotInt: 5.0,
            exposure: 1.18
          }
        : {
            bg: 0x0b1019,
            fogDensity: 0.035,
            ambientColor: 0x1f2d42,
            ambientInt: 0.64,
            hemiSky: 0x6e8ab0,
            hemiGround: 0x151c26,
            hemiInt: 0.70,
            podiumColor: 0xfff3df,
            podiumInt: 4.2,
            hallFillColor: 0xd8e8ff,
            hallFillInt: 0.86,
            rimColor: 0x7cb8ff,
            rimInt: 1.65,
            spotColor: 0xf1f7ff,
            spotInt: 4.4,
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

    // 1) 手前デスク＆マイク群をクリアに照らすキーライト（1024ソフトシャドウ）
    const podiumLight = new THREE.SpotLight(moodCfg.podiumColor, moodCfg.podiumInt, 5.6, Math.PI / 3.3, 0.60, 1.40);
    podiumLight.position.set(0.32, 2.85, 0.54);
    podiumLight.target.position.set(0, 0.96, -0.62);
    podiumLight.castShadow = true;
    podiumLight.shadow.mapSize.width = 1024;
    podiumLight.shadow.mapSize.height = 1024;
    podiumLight.shadow.bias = -0.0006;
    if ('normalBias' in podiumLight.shadow) podiumLight.shadow.normalBias = 0.012;
    if ('radius' in podiumLight.shadow) podiumLight.shadow.radius = 2.6;
    scene.add(podiumLight);
    scene.add(podiumLight.target);

    // 1b) デスクの金属エッジやガラスに繊細なハイライトを落とすクール補助ライト
    const deskRimFill = new THREE.PointLight(0xa5d2ff, 0.85, 3.4, 2.0);
    deskRimFill.position.set(-0.85, 1.55, -0.95);
    scene.add(deskRimFill);

    // 2) 客席全体を柔らかく照らす天井フィルライト
    const hallFillLight = new THREE.DirectionalLight(moodCfg.hallFillColor, moodCfg.hallFillInt);
    hallFillLight.position.set(1.2, 4.6, 1.8);
    scene.add(hallFillLight);

    // 3) 報道陣の肩と髪のエッジを切り出す逆光リムライト
    const backRimLight = new THREE.DirectionalLight(moodCfg.rimColor, moodCfg.rimInt);
    backRimLight.position.set(0.2, 3.6, -10.5);
    scene.add(backRimLight);

    // 4) サイドからのウォーム建築フィル
    const sideWarm = new THREE.DirectionalLight(mood === 'crisis' ? 0x64748b : 0xd4a373, mood === 'crisis' ? 0.30 : 0.50);
    sideWarm.position.set(-5.5, 2.5, -2.0);
    scene.add(sideWarm);

    // 5) 質問中の記者をくっきり浮かび上がらせるピンスポットライト
    activeSpotLight = new THREE.SpotLight(moodCfg.spotColor, moodCfg.spotInt, 14, Math.PI / 11, 0.65, 1.2);
    activeSpotLight.position.set(0, 4.4, -1.4);
    scene.add(activeSpotLight);
    scene.add(activeSpotLight.target);

    // 6) フラッシュ発火用ライト（白飛びを防ぐため距離と強度を精密に制御）
    flashLight = new THREE.PointLight(0xdbeafe, 0, 9.8, 1.8);
    flashLight.position.set(0, 1.85, -3.2);
    scene.add(flashLight);

    deskFlashLight = new THREE.PointLight(0xe0f2fe, 0, 3.8, 1.8);
    deskFlashLight.position.set(0, 1.40, -1.10);
    scene.add(deskFlashLight);

    const woodMaps = createWalnutWoodMaps(THREE);
    const contactShadowTex = createContactShadowTexture(THREE);

    buildAuditoriumShell(THREE, clubName, divCode, clubPrimary, woodMaps);
    buildForegroundDeskAndMics(THREE, clubName, gmName, divCode, clubPrimary, clubSecondary, woodMaps, contactShadowTex);
    buildReportersAndCameras(THREE);
    buildAtmosphereEffects(THREE);
  }

  function buildAuditoriumShell(THREE, clubName, divCode, clubPrimary, woodMaps) {
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x070a0f,
      roughness: 0.54,
      metalness: 0.16,
      envMapIntensity: 0.24
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 20), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -5.8);
    scene.add(floor);

    const riserMat = new THREE.MeshStandardMaterial({
      color: 0x090d14,
      roughness: 0.80,
      metalness: 0.08,
      envMapIntensity: 0.10
    });
    const stepLedMat = new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.30 });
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

    // 奥壁：ガラス越し夜のスタジアム＋立体アルミマリオン枠
    const backdropTex = createStadiumBackdropTexture(THREE, clubName, divCode, clubPrimary);
    const backWallMat = new THREE.MeshBasicMaterial({ map: backdropTex });
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(14.5, 6.8), backWallMat);
    backWall.position.set(0, 3.05, -8.9);
    scene.add(backWall);

    const mullionMat = new THREE.MeshStandardMaterial({
      color: 0x0f151f,
      roughness: 0.36,
      metalness: 0.78,
      envMapIntensity: 0.65
    });
    [-5.4, -3.6, -1.8, 0, 1.8, 3.6, 5.4].forEach(mx => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 6.4, 0.14), mullionMat);
      post.position.set(mx, 3.1, -8.82);
      scene.add(post);
    });
    const transom = new THREE.Mesh(new THREE.BoxGeometry(14.4, 0.11, 0.16), mullionMat);
    transom.position.set(0, 2.52, -8.80);
    scene.add(transom);

    // 左右ウォールナットルーバー壁（バンプ付き＋建築間接光）
    const slatMat = new THREE.MeshStandardMaterial({
      map: woodMaps.map,
      bumpMap: woodMaps.bumpMap,
      bumpScale: 0.004,
      roughness: 0.52,
      metalness: 0.10,
      envMapIntensity: 0.32
    });
    const warmStripMat = new THREE.MeshBasicMaterial({ color: 0x9c6b3b });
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
      const wallStrip = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.026, 8.2), warmStripMat);
      wallStrip.position.set(side * 5.06, 2.62, -4.7);
      scene.add(wallStrip);

      const lowerStrip = new THREE.Mesh(
        new THREE.BoxGeometry(0.018, 0.014, 8.2),
        new THREE.MeshBasicMaterial({ color: clubPrimary, transparent: true, opacity: 0.22 })
      );
      lowerStrip.position.set(side * 5.06, 1.12, -4.7);
      scene.add(lowerStrip);
    }

    // 天井トラス＆繊細なスポットライト光条＋レンズグロー
    const beamTex = createSpotlightBeamTexture(THREE);
    const beamMat = new THREE.MeshBasicMaterial({
      map: beamTex,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    const trussMat = new THREE.MeshStandardMaterial({ color: 0x10151e, roughness: 0.45, metalness: 0.78, envMapIntensity: 0.35 });
    const trussBar = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.08, 0.12), trussMat);
    trussBar.position.set(0, 4.18, -2.8);
    scene.add(trussBar);

    const lampHousingMat = new THREE.MeshStandardMaterial({ color: 0x0d1118, roughness: 0.36, metalness: 0.76, envMapIntensity: 0.35 });
    const lampLensMat = new THREE.MeshBasicMaterial({ color: 0xeef6ff });
    [-2.5, -0.85, 0.85, 2.5].forEach(rx => {
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.115, 0.19, 16), lampHousingMat);
      housing.position.set(rx, 4.08, -2.75);
      housing.rotation.x = 0.22;
      scene.add(housing);

      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.095, 16), lampLensMat);
      lens.position.set(rx, 3.982, -2.73);
      lens.rotation.x = Math.PI / 2 + 0.22;
      scene.add(lens);

      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.28, 4.05, 22, 1, true), beamMat);
      cone.position.set(rx * 0.86, 2.15, -2.95);
      cone.rotation.z = -rx * 0.04;
      scene.add(cone);
    });
  }

  function buildForegroundDeskAndMics(THREE, clubName, gmName, divCode, clubPrimary, clubSecondary, woodMaps, contactShadowTex) {
    const deskGroup = new THREE.Group();
    const usePhysical = typeof THREE.MeshPhysicalMaterial === 'function';

    // 1. クリア塗装の高級ウォールナット天板（bump + roughness + clearcoat で本物の艶）
    const woodMat = usePhysical
      ? new THREE.MeshPhysicalMaterial({
          map: woodMaps.map,
          bumpMap: woodMaps.bumpMap,
          bumpScale: 0.0028,
          roughnessMap: woodMaps.roughnessMap,
          roughness: 0.42,
          metalness: 0.06,
          clearcoat: 0.78,
          clearcoatRoughness: 0.16,
          reflectivity: 0.85,
          envMapIntensity: 1.25
        })
      : new THREE.MeshStandardMaterial({
          map: woodMaps.map,
          bumpMap: woodMaps.bumpMap,
          bumpScale: 0.0028,
          roughnessMap: woodMaps.roughnessMap,
          roughness: 0.26,
          metalness: 0.12,
          envMapIntensity: 1.15
        });

    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.068, 0.74), woodMat);
    deskTop.position.set(0, 0.90, -0.58);
    deskTop.receiveShadow = true;
    deskGroup.add(deskTop);

    // 手前・奥エッジの微細アルマイトベベル縁（光のエッジラインで立体感を際立たせる）
    const deskBevelMat = new THREE.MeshStandardMaterial({
      color: 0x3b4656,
      roughness: 0.26,
      metalness: 0.86,
      envMapIntensity: 1.35
    });
    const frontEdgeTrim = new THREE.Mesh(new THREE.BoxGeometry(3.004, 0.006, 0.008), deskBevelMat);
    frontEdgeTrim.position.set(0, 0.933, -0.211);
    deskGroup.add(frontEdgeTrim);

    const frontMat = new THREE.MeshStandardMaterial({ color: 0x0c1018, roughness: 0.6, metalness: 0.2, envMapIntensity: 0.22 });
    const frontPanel = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.86, 0.06), frontMat);
    frontPanel.position.set(0, 0.44, -0.92);
    deskGroup.add(frontPanel);

    const accentTrim = new THREE.Mesh(
      new THREE.BoxGeometry(3.0, 0.011, 0.015),
      new THREE.MeshStandardMaterial({
        color: clubPrimary,
        emissive: clubPrimary,
        emissiveIntensity: 0.42,
        roughness: 0.28,
        metalness: 0.55
      })
    );
    accentTrim.position.set(0, 0.935, -0.945);
    deskGroup.add(accentTrim);

    // 2. 本革デスクマット（シボbump付き）＆複数枚重ねのブリーフィング資料＋高級万年筆
    const leatherMaps = createLeatherMaps(THREE);
    const leatherMat = new THREE.MeshStandardMaterial({
      map: leatherMaps.map,
      bumpMap: leatherMaps.bumpMap,
      bumpScale: 0.0022,
      roughness: 0.64,
      metalness: 0.06,
      envMapIntensity: 0.34
    });
    addContactShadow(THREE, deskGroup, contactShadowTex, 0, 0.9345, -0.49, 0.88, 0.45, 0.45);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.008, 0.40), leatherMat);
    pad.position.set(0, 0.938, -0.49);
    pad.receiveShadow = true;
    deskGroup.add(pad);

    // ブリーフィング資料（下の控えシート＋メイン印刷シート＋金属クリップ）
    const underSheetMat = new THREE.MeshStandardMaterial({ color: 0xc2cbd7, roughness: 0.92, metalness: 0.01, envMapIntensity: 0.12 });
    const underSheet = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.003, 0.30), underSheetMat);
    underSheet.position.set(-0.085, 0.9435, -0.474);
    underSheet.rotation.y = 0.12;
    underSheet.receiveShadow = true;
    deskGroup.add(underSheet);

    const sheetMat = new THREE.MeshStandardMaterial({
      map: createBriefingSheetTexture(THREE, clubName, divCode, clubPrimary),
      roughness: 0.86,
      metalness: 0.02,
      envMapIntensity: 0.18
    });
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.004, 0.30), sheetMat);
    sheet.position.set(-0.08, 0.946, -0.47);
    sheet.rotation.y = 0.075;
    sheet.receiveShadow = true;
    deskGroup.add(sheet);

    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xb8c5d6, roughness: 0.12, metalness: 0.96, envMapIntensity: 1.75 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xd9b64c, roughness: 0.18, metalness: 0.95, envMapIntensity: 1.6 });

    // 資料の左上メタルクリップ
    const paperClip = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.004, 0.012), chromeMat);
    paperClip.position.set(-0.165, 0.9495, -0.595);
    paperClip.rotation.y = 0.075;
    deskGroup.add(paperClip);

    // 万年筆（キャップリング・ペン先・クリップ付き）
    const penBodyMat = new THREE.MeshStandardMaterial({ color: 0x0d1526, roughness: 0.14, metalness: 0.88, envMapIntensity: 1.5 });
    const penGroup = new THREE.Group();
    const penBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0044, 0.142, 12), penBodyMat);
    penBarrel.rotation.z = Math.PI / 2;
    penBarrel.castShadow = true;
    penGroup.add(penBarrel);
    const penRing = new THREE.Mesh(new THREE.CylinderGeometry(0.0062, 0.0062, 0.011, 12), goldMat);
    penRing.rotation.z = Math.PI / 2;
    penRing.position.x = 0.018;
    penGroup.add(penRing);
    const penNib = new THREE.Mesh(new THREE.ConeGeometry(0.0044, 0.018, 10), goldMat);
    penNib.rotation.z = -Math.PI / 2;
    penNib.position.x = 0.078;
    penGroup.add(penNib);
    const penClip = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.002, 0.0025), goldMat);
    penClip.position.set(-0.022, 0.0065, 0);
    penGroup.add(penClip);
    penGroup.position.set(0.11, 0.949, -0.46);
    penGroup.rotation.y = -0.26;
    deskGroup.add(penGroup);

    // 3. 左前方：GM氏名刻印デスクネームプレート（アルミ縁枠＆背面スタンド付き）
    const plateGroup = new THREE.Group();
    const plateTex = createNameplateTexture(THREE, gmName, clubName, clubPrimary);
    const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.28, metalness: 0.42, envMapIntensity: 0.85 });
    const plateBackMat = new THREE.MeshStandardMaterial({ color: 0x1a222e, roughness: 0.28, metalness: 0.80, envMapIntensity: 1.05 });
    const plateMesh = new THREE.Mesh(new THREE.BoxGeometry(0.265, 0.070, 0.009), [
      plateBackMat, plateBackMat, plateBackMat, plateBackMat, plateMat, plateBackMat
    ]);
    plateMesh.rotation.x = -0.28;
    plateMesh.position.set(0, 0.034, 0);
    plateMesh.castShadow = true;
    plateGroup.add(plateMesh);

    // ネームプレート台座バー
    const plateBase = new THREE.Mesh(new THREE.BoxGeometry(0.272, 0.007, 0.044), plateBackMat);
    plateBase.position.set(0, 0.0035, 0.002);
    plateBase.castShadow = true;
    plateGroup.add(plateBase);

    plateGroup.position.set(-0.46, 0.935, -0.66);
    plateGroup.rotation.y = 0.24;
    deskGroup.add(plateGroup);
    addContactShadow(THREE, deskGroup, contactShadowTex, -0.46, 0.935, -0.66, 0.30, 0.085, 0.62);

    // 4. 右前方：クリスタルガラスウォーターボトル＆タンブラー＆レザーコースター
    const glassMat = usePhysical
      ? new THREE.MeshPhysicalMaterial({
          color: 0xd4edff,
          roughness: 0.04,
          metalness: 0.06,
          transparent: true,
          opacity: 0.36,
          clearcoat: 1.0,
          clearcoatRoughness: 0.04,
          reflectivity: 0.98,
          envMapIntensity: 2.2
        })
      : new THREE.MeshStandardMaterial({
          color: 0xcbe7ff,
          roughness: 0.05,
          metalness: 0.16,
          transparent: true,
          opacity: 0.38,
          envMapIntensity: 2.0
        });

    const coasterMat = new THREE.MeshStandardMaterial({ color: 0x11151d, roughness: 0.65, metalness: 0.12, envMapIntensity: 0.3 });
    const bottleCoaster = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.048, 0.004, 24), coasterMat);
    bottleCoaster.position.set(0.46, 0.936, -0.67);
    deskGroup.add(bottleCoaster);
    addContactShadow(THREE, deskGroup, contactShadowTex, 0.46, 0.9348, -0.67, 0.12, 0.12, 0.62);

    const bottlePts = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(0.035, 0.0),
      new THREE.Vector2(0.037, 0.015),
      new THREE.Vector2(0.037, 0.136),
      new THREE.Vector2(0.028, 0.166),
      new THREE.Vector2(0.013, 0.196),
      new THREE.Vector2(0.013, 0.228),
      new THREE.Vector2(0.0155, 0.233)
    ];
    const bottle = new THREE.Mesh(new THREE.LatheGeometry(bottlePts, 28), glassMat);
    bottle.position.set(0.46, 0.938, -0.67);
    bottle.castShadow = true;
    deskGroup.add(bottle);

    // ボトル内の水柱
    const bottleWater = new THREE.Mesh(
      new THREE.CylinderGeometry(0.033, 0.033, 0.118, 22),
      new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.06, metalness: 0.08, transparent: true, opacity: 0.22, envMapIntensity: 1.5 })
    );
    bottleWater.position.set(0.46, 1.002, -0.67);
    deskGroup.add(bottleWater);

    const bottleCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0148, 0.0148, 0.019, 18),
      chromeMat
    );
    bottleCap.position.set(0.46, 1.176, -0.67);
    deskGroup.add(bottleCap);

    const bottleLabel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0378, 0.0378, 0.048, 24, 1, true),
      new THREE.MeshStandardMaterial({ color: clubSecondary, roughness: 0.42, metalness: 0.18, envMapIntensity: 0.55 })
    );
    bottleLabel.position.set(0.46, 1.018, -0.67);
    deskGroup.add(bottleLabel);

    const bottleLabelStripe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0381, 0.0381, 0.006, 24, 1, true),
      new THREE.MeshStandardMaterial({ color: clubPrimary, roughness: 0.35, metalness: 0.25, envMapIntensity: 0.7 })
    );
    bottleLabelStripe.position.set(0.46, 1.041, -0.67);
    deskGroup.add(bottleLabelStripe);

    // タンブラー＋コースター＋水＋水面メニスカスハイライト
    const glassCoaster = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.043, 0.004, 24), coasterMat);
    glassCoaster.position.set(0.36, 0.936, -0.58);
    deskGroup.add(glassCoaster);
    addContactShadow(THREE, deskGroup, contactShadowTex, 0.36, 0.9348, -0.58, 0.105, 0.105, 0.58);

    const tumbler = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.027, 0.095, 24, 1, true), glassMat);
    tumbler.position.set(0.36, 0.986, -0.58);
    deskGroup.add(tumbler);

    const tumblerRim = new THREE.Mesh(new THREE.TorusGeometry(0.033, 0.0014, 8, 24), glassMat);
    tumblerRim.rotation.x = Math.PI / 2;
    tumblerRim.position.set(0.36, 1.033, -0.58);
    deskGroup.add(tumblerRim);

    const waterMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.030, 0.026, 0.056, 22),
      new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.06, metalness: 0.08, transparent: true, opacity: 0.30, envMapIntensity: 1.7 })
    );
    waterMesh.position.set(0.36, 0.967, -0.58);
    deskGroup.add(waterMesh);

    const waterMeniscus = new THREE.Mesh(
      new THREE.TorusGeometry(0.0292, 0.0012, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xdbeafe, transparent: true, opacity: 0.42 })
    );
    waterMeniscus.rotation.x = Math.PI / 2;
    waterMeniscus.position.set(0.36, 0.995, -0.58);
    deskGroup.add(waterMeniscus);

    // 5. 滑らかなS字曲線（TubeGeometry）グースネックマイク 2本
    const metalDark = new THREE.MeshStandardMaterial({ color: 0x161c25, roughness: 0.22, metalness: 0.88, envMapIntensity: 1.45 });
    const foamMaps = createMicFoamMaps(THREE);
    const foamMat = new THREE.MeshStandardMaterial({
      map: foamMaps.map,
      bumpMap: foamMaps.bumpMap,
      bumpScale: 0.0032,
      roughness: 0.94,
      metalness: 0.04,
      envMapIntensity: 0.14
    });
    const meshMaps = createMicMeshMaps(THREE);
    const meshGrilleMat = new THREE.MeshStandardMaterial({
      map: meshMaps.map,
      bumpMap: meshMaps.bumpMap,
      bumpScale: 0.0035,
      roughness: 0.24,
      metalness: 0.90,
      envMapIntensity: 1.65
    });
    const ledMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    micLedMeshes = [];

    [-0.17, 0.17].forEach(mx => {
      addContactShadow(THREE, deskGroup, contactShadowTex, mx, 0.935, -0.66, 0.125, 0.145, 0.65);

      const base = new THREE.Mesh(new THREE.BoxGeometry(0.084, 0.020, 0.106), metalDark);
      base.position.set(mx, 0.946, -0.66);
      base.castShadow = true;
      deskGroup.add(base);

      const baseBevel = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.004, 0.098), chromeMat);
      baseBevel.position.set(mx, 0.957, -0.66);
      deskGroup.add(baseBevel);

      const btnLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.024, 0.004, 0.010),
        new THREE.MeshBasicMaterial({ color: 0x22c55e })
      );
      btnLed.position.set(mx, 0.960, -0.62);
      deskGroup.add(btnLed);

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(mx, 0.958, -0.68),
        new THREE.Vector3(mx * 0.96, 1.07, -0.675),
        new THREE.Vector3(mx * 0.88, 1.175, -0.625),
        new THREE.Vector3(mx * 0.84, 1.215, -0.545)
      ]);
      const neckGeo = new THREE.TubeGeometry(curve, 26, 0.0042, 12, false);
      const neckMesh = new THREE.Mesh(neckGeo, metalDark);
      neckMesh.castShadow = true;
      deskGroup.add(neckMesh);

      const tipPos = curve.getPoint(1);
      const ledRing = new THREE.Mesh(new THREE.CylinderGeometry(0.0070, 0.0070, 0.009, 16), ledMat.clone());
      ledRing.position.copy(tipPos);
      ledRing.rotation.x = 1.02;
      deskGroup.add(ledRing);
      micLedMeshes.push(ledRing);

      const capsule = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0085, 0.036, 16), foamMat);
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
      addContactShadow(THREE, deskGroup, contactShadowTex, m.x, 0.935, m.z, 0.125, 0.125, 0.68);

      const g = new THREE.Group();
      g.position.set(m.x, 0.936, m.z);
      g.rotation.y = m.rotY;

      const standBase = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.053, 0.015, 28), metalDark);
      standBase.position.y = 0.008;
      standBase.castShadow = true;
      g.add(standBase);

      const collarRing = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.015, 18), chromeMat);
      collarRing.position.y = 0.022;
      g.add(collarRing);

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.0052, 0.0055, 0.165, 14), chromeMat);
      post.position.y = 0.105;
      post.castShadow = true;
      g.add(post);

      const clip = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.014, 0.032, 16), metalDark);
      clip.position.set(0, 0.195, 0.012);
      clip.rotation.x = 0.56;
      g.add(clip);

      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.0095, 0.145, 18), metalDark);
      body.position.set(0, 0.215, 0.028);
      body.rotation.x = 0.56;
      body.castShadow = true;
      g.add(body);

      const flagTex = createMicFlagTexture(THREE, m.code, m.bg, m.accent);
      const flagMat = usePhysical
        ? new THREE.MeshPhysicalMaterial({ map: flagTex, roughness: 0.30, metalness: 0.08, clearcoat: 0.45, clearcoatRoughness: 0.24, envMapIntensity: 0.65 })
        : new THREE.MeshStandardMaterial({ map: flagTex, roughness: 0.32, metalness: 0.10, envMapIntensity: 0.55 });
      const flagTopMat = new THREE.MeshStandardMaterial({ color: 0x0d1117, roughness: 0.48, envMapIntensity: 0.25 });
      const flagCube = new THREE.Mesh(
        new THREE.BoxGeometry(0.049, 0.043, 0.049),
        [flagMat, flagMat, flagTopMat, flagTopMat, flagMat, flagMat]
      );
      flagCube.position.set(0, 0.236, 0.042);
      flagCube.rotation.x = 0.56;
      flagCube.castShadow = true;
      g.add(flagCube);

      const headRing = new THREE.Mesh(new THREE.CylinderGeometry(0.0175, 0.015, 0.007, 18), chromeMat);
      headRing.position.set(0, 0.264, 0.060);
      headRing.rotation.x = 0.56;
      g.add(headRing);

      const grille = new THREE.Mesh(new THREE.SphereGeometry(0.0235, 22, 18), meshGrilleMat);
      grille.scale.set(1, 1.18, 1);
      grille.position.set(0, 0.284, 0.072);
      grille.rotation.x = 0.56;
      g.add(grille);

      // グリル中央のクローム帯リング（SM58風プロマイク感）
      const grilleBand = new THREE.Mesh(new THREE.TorusGeometry(0.0235, 0.0014, 8, 22), chromeMat);
      grilleBand.position.set(0, 0.284, 0.072);
      grilleBand.rotation.x = Math.PI / 2 + 0.56;
      g.add(grilleBand);

      deskGroup.add(g);
    });

    deskGroup.position.y = 0.06;
    scene.add(deskGroup);
  }

  // 自然な肩ラインのテーラードスーツ胴体
  function createTailoredTorsoGeometry(THREE) {
    const pts = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(0.140, 0.0),
      new THREE.Vector2(0.152, 0.22),
      new THREE.Vector2(0.188, 0.39),
      new THREE.Vector2(0.174, 0.458),
      new THREE.Vector2(0.112, 0.496),
      new THREE.Vector2(0.050, 0.515)
    ];
    const geo = new THREE.LatheGeometry(pts, 28);
    geo.scale(1.18, 1.0, 0.58);
    return geo;
  }

  function buildReportersAndCameras(THREE) {
    reporters = [];
    flashEmitters = [];
    recLampMeshes = [];

    const suitPalette = [0x162030, 0x1d2738, 0x1a2332, 0x242028, 0x141d2b, 0x1e2a3c];
    const skinPalette = [0x8b6a56, 0x7b5c49, 0x997660, 0x6b4f3e, 0x82624e];
    const hairPalette = [0x141312, 0x221b15, 0x2f241c, 0x3a404c, 0x181c24];
    const tiePalette = [0x581e2c, 0x1e3a5f, 0x1d4a3a, 0x333f52, 0x5c3e24];

    const suitBump = createSuitFabricBumpMap(THREE);
    const laptopScreenMats = [0, 1, 2].map(v => new THREE.MeshBasicMaterial({
      map: createLaptopScreenTexture(THREE, v)
    }));

    const tableMat = new THREE.MeshStandardMaterial({
      color: 0x161f2d,
      roughness: 0.52,
      metalness: 0.18,
      envMapIntensity: 0.22
    });
    const tableEdgeMat = new THREE.MeshStandardMaterial({
      color: 0x283649,
      roughness: 0.34,
      metalness: 0.34,
      envMapIntensity: 0.34
    });
    const chairMat = new THREE.MeshStandardMaterial({
      color: 0x111720,
      roughness: 0.72,
      metalness: 0.10,
      envMapIntensity: 0.12
    });
    const laptopShellMat = new THREE.MeshStandardMaterial({
      color: 0x2f3b4f,
      roughness: 0.28,
      metalness: 0.80,
      envMapIntensity: 0.60
    });
    const shirtMat = new THREE.MeshStandardMaterial({
      color: 0xc2cedd,
      roughness: 0.82,
      envMapIntensity: 0.12
    });
    const notepadMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.90, envMapIntensity: 0.10 });
    const passLanyardMat = new THREE.MeshStandardMaterial({ color: 0x2ecc71, roughness: 0.7, envMapIntensity: 0.15 });
    const passCardMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.4, envMapIntensity: 0.25 });

    const sharedTorsoGeo = createTailoredTorsoGeometry(THREE);
    const sharedHeadGeo = new THREE.SphereGeometry(0.098, 28, 22);
    sharedHeadGeo.scale(0.86, 1.11, 0.93);

    const skinMats = skinPalette.map(hex => new THREE.MeshStandardMaterial({
      color: hex,
      roughness: 0.68,
      metalness: 0.02,
      envMapIntensity: 0.12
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
          bumpMap: suitBump,
          bumpScale: 0.002,
          roughness: 0.84,
          metalness: 0.04,
          envMapIntensity: 0.08
        });
        const skinMat = skinMats[seed % skinMats.length];
        const hairMat = new THREE.MeshStandardMaterial({
          color: hairPalette[(seed + 2) % hairPalette.length],
          roughness: 0.86,
          metalness: 0.04,
          envMapIntensity: 0.10
        });

        const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.54, 0.06), chairMat);
        chairBack.position.set(rx, row.baseY + 0.66, row.z - 0.16);
        chairBack.rotation.x = -0.08;
        scene.add(chairBack);

        const personGroup = new THREE.Group();
        const seatedY = row.baseY;
        const baseRotY = Math.atan2(-rx, -row.z) * 0.42;
        personGroup.position.set(rx, seatedY, row.z);
        personGroup.rotation.y = baseRotY;

        // テーラードスーツ胴体
        const torso = new THREE.Mesh(sharedTorsoGeo, suitMat);
        torso.position.set(0, 0.42, 0);
        personGroup.add(torso);

        // スーツラペル（左右襟）＋シャツVゾーン＋ネクタイ
        const shirtV = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.030, 0.13, 14), shirtMat);
        shirtV.position.set(0, 0.87, 0.056);
        shirtV.scale.set(1.02, 1, 0.52);
        personGroup.add(shirtV);

        [-1, 1].forEach(side => {
          const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.14, 0.012), suitMat);
          lapel.position.set(side * 0.046, 0.83, 0.084);
          lapel.rotation.z = side * 0.24;
          personGroup.add(lapel);
        });

        const tie = new THREE.Mesh(
          new THREE.BoxGeometry(0.023, 0.145, 0.011),
          new THREE.MeshStandardMaterial({ color: tiePalette[seed % tiePalette.length], roughness: 0.68, envMapIntensity: 0.08 })
        );
        tie.position.set(0, 0.81, 0.090);
        personGroup.add(tie);

        // 記者プレスパス（約半数の記者に胸元ネックストラップ＋IDカード）
        if (seed % 2 === 0) {
          const passCard = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.058, 0.005), passCardMat);
          passCard.position.set(-0.04, 0.72, 0.106);
          passCard.rotation.z = 0.06;
          personGroup.add(passCard);

          const strap = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.12, 0.004), passLanyardMat);
          strap.position.set(-0.035, 0.81, 0.102);
          personGroup.add(strap);
        }

        // 首＋頭部＋耳＋自然なフィットヘア
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.044, 0.08, 12), skinMat);
        neck.position.set(0, 0.945, 0.01);
        personGroup.add(neck);

        const headGroup = new THREE.Group();
        headGroup.position.set(0, 1.055, 0.016);

        const head = new THREE.Mesh(sharedHeadGeo, skinMat);
        headGroup.add(head);

        // さりげない耳シルエット（逆光リムで立体感が出る）
        [-1, 1].forEach(side => {
          const ear = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), skinMat);
          ear.scale.set(0.45, 1.1, 0.7);
          ear.position.set(side * 0.084, -0.006, 0.0);
          headGroup.add(ear);
        });

        const isLonger = (seed % 3 === 1);
        const hairMain = new THREE.Mesh(
          new THREE.SphereGeometry(0.108, 28, 20, 0, Math.PI * 2, 0, Math.PI * (isLonger ? 0.64 : 0.56)),
          hairMat
        );
        hairMain.scale.set(0.91, 1.14, 1.00);
        hairMain.position.set(0, 0.013, -0.008);
        hairMain.rotation.x = -0.34;
        headGroup.add(hairMain);

        // 細フレームメガネ（約4人に1人）
        if (seed % 4 === 1) {
          const glassMatFrame = new THREE.MeshStandardMaterial({ color: 0x7a8a9e, roughness: 0.20, metalness: 0.92, envMapIntensity: 1.0 });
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

        // 左右の腕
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
          new THREE.MeshStandardMaterial({ color: 0x18202c, roughness: 0.30, metalness: 0.82, envMapIntensity: 0.8 })
        );
        handMic.position.set(-0.02, -0.32, 0.06);
        handMic.rotation.x = 0.55;
        rightArmGroup.add(handMic);
        personGroup.add(rightArmGroup);

        // ノートPC（速報エディタUI付き）またはメモ帳・一眼レフカメラマン
        const hasCamera = (rIdx >= 1 && (cIdx === 0 || cIdx === 5)) || (rIdx === 2 && cIdx === 2) || (rIdx === 0 && cIdx === 5);
        if (!hasCamera && (seed % 3 !== 0)) {
          const laptopBase = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.01, 0.18), laptopShellMat);
          laptopBase.position.set(rx, row.baseY + 0.688, row.z + 0.25);
          scene.add(laptopBase);

          const laptopLid = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.165, 0.01), laptopShellMat);
          laptopLid.position.set(rx, row.baseY + 0.768, row.z + 0.325);
          laptopLid.rotation.x = 0.24;
          scene.add(laptopLid);

          const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.23, 0.135), laptopScreenMats[seed % laptopScreenMats.length]);
          glow.position.set(rx, row.baseY + 0.768, row.z + 0.318);
          glow.rotation.y = Math.PI;
          glow.rotation.x = -0.24;
          scene.add(glow);
        } else if (!hasCamera) {
          // 紙の記者メモ帳＆ICレコーダー
          const padMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.008, 0.20), notepadMat);
          padMesh.position.set(rx - 0.04, row.baseY + 0.686, row.z + 0.26);
          padMesh.rotation.y = 0.14;
          scene.add(padMesh);
        }

        if (hasCamera) {
          const camBody = new THREE.Mesh(
            new THREE.BoxGeometry(0.14, 0.10, 0.095),
            new THREE.MeshStandardMaterial({ color: 0x090c11, roughness: 0.30, metalness: 0.78, envMapIntensity: 0.7 })
          );
          camBody.position.set(0.03, 0.98, 0.19);
          personGroup.add(camBody);

          const isWhiteLens = (repIdx % 2 === 0);
          const lensMat = new THREE.MeshStandardMaterial({
            color: isWhiteLens ? 0xaab4c2 : 0x161c26,
            roughness: 0.26,
            metalness: isWhiteLens ? 0.38 : 0.84,
            envMapIntensity: 0.85
          });
          const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.040, 0.22, 18), lensMat);
          lens.rotation.x = Math.PI / 2;
          lens.position.set(0.03, 0.98, 0.30);
          personGroup.add(lens);

          // 望遠レンズの赤いアクセントリング（プロレンズ感）
          const lensRing = new THREE.Mesh(
            new THREE.TorusGeometry(0.0365, 0.0018, 8, 20),
            new THREE.MeshBasicMaterial({ color: isWhiteLens ? 0xdc2626 : 0xd97706 })
          );
          lensRing.position.set(0.03, 0.98, 0.39);
          personGroup.add(lensRing);

          const glassFront = new THREE.Mesh(
            new THREE.CircleGeometry(0.030, 16),
            new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.05, metalness: 0.95, envMapIntensity: 1.8 })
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
          baseRotY,
          hasCamera,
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
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x141a24, roughness: 0.30, metalness: 0.84, envMapIntensity: 0.65 });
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
        new THREE.CircleGeometry(0.055, 18),
        new THREE.MeshStandardMaterial({ color: 0x60a5fa, roughness: 0.05, metalness: 0.95, envMapIntensity: 1.7 })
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
      { x: -3.2, y: 2.55, z: -7.8, s: 0.54, c: 0xbfe0ff, op: 0.24 },
      { x: -1.65, y: 2.85, z: -8.1, s: 0.42, c: 0x93c5fd, op: 0.20 },
      { x: 1.75, y: 2.80, z: -8.0, s: 0.46, c: 0xbfe0ff, op: 0.22 },
      { x: 3.3, y: 2.50, z: -7.8, s: 0.56, c: 0xfde68a, op: 0.16 },
      { x: -0.9, y: 2.25, z: -7.0, s: 0.28, c: 0xfca5a5, op: 0.16 },
      { x: 0.9, y: 2.25, z: -7.0, s: 0.28, c: 0xfca5a5, op: 0.16 },
      // 天井スポットの微細レンズグロー
      { x: -2.5, y: 3.96, z: -2.72, s: 0.52, c: 0xe0f2fe, op: 0.24 },
      { x: -0.85, y: 3.96, z: -2.72, s: 0.52, c: 0xe0f2fe, op: 0.24 },
      { x: 0.85, y: 3.96, z: -2.72, s: 0.52, c: 0xe0f2fe, op: 0.24 },
      { x: 2.5, y: 3.96, z: -2.72, s: 0.52, c: 0xe0f2fe, op: 0.24 }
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

    const dustCount = 96;
    const posArr = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      posArr[i * 3] = (Math.random() - 0.5) * 7.2;
      posArr[i * 3 + 1] = 0.8 + Math.random() * 2.9;
      posArr[i * 3 + 2] = -1.1 - Math.random() * 6.0;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0xdbeafe,
      size: 0.020,
      transparent: true,
      opacity: 0.26,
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
    const scaleX = 1.60 + Math.random() * 1.00;
    const scaleY = 0.64 + Math.random() * 0.36;
    sprite.position.set(
      em.x + (Math.random() - 0.5) * 0.16,
      em.y + (Math.random() - 0.5) * 0.08,
      em.z
    );
    sprite.scale.set(scaleX, scaleY, 1);
    scene.add(sprite);

    if (flashLight) {
      flashLight.position.set(sprite.position.x * 0.55, 1.9, -2.7);
      flashLight.intensity = 1.9 + Math.random() * 1.2;
    }
    if (deskFlashLight) {
      deskFlashLight.position.set(sprite.position.x * 0.28, 1.42, -1.08);
      deskFlashLight.intensity = 1.6 + Math.random() * 0.9;
    }
    camShake = Math.min(0.0052, camShake + 0.0019);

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
    answerPulseIntensity = intensity || 'normal';
    answerPulseUntil = performance.now() + (intensity === 'bold' ? 1900 : 1250);

    if (intensity === 'bold') {
      camFovTarget = baseFov - 3.0;
      triggerFlashes(15, 860);
    } else if (intensity === 'calm') {
      camFovTarget = baseFov + 0.6;
      triggerFlashes(4, 480);
    } else {
      camFovTarget = baseFov - 0.8;
      triggerFlashes(8, 560);
    }
  }

  function animate(now) {
    rafId = requestAnimationFrame(animate);
    if (!renderer || !scene || !camera) return;

    const elapsed = (now - startTime) * 0.001;
    const isAnswerReacting = now < answerPulseUntil;
    const reactFactor = isAnswerReacting ? Math.min(1, (answerPulseUntil - now) / 900) : 0;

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
      const leanBoost = (isAnswerReacting && answerPulseIntensity === 'bold' && r.targetLift < 0.05)
        ? reactFactor * 0.035
        : 0;
      r.group.position.y = r.baseY + r.currentLift + leanBoost;

      const wantArm = r.targetLift > 0.05 ? 1 : 0;
      r.armLift += (wantArm - r.armLift) * 0.12;
      r.rightArm.rotation.x = -1.25 * r.armLift;
      r.rightArm.rotation.z = 0.28 * r.armLift;

      if (!reducedMotion) {
        if (wantArm > 0.5) {
          r.headGroup.rotation.x = Math.sin(elapsed * 3.2) * 0.045 + (isAnswerReacting ? reactFactor * 0.12 : 0);
          r.headGroup.rotation.y = Math.sin(elapsed * 1.4) * 0.03;
        } else if (isAnswerReacting && !r.hasCamera) {
          // 回答直後に記者陣が一斉に手元メモ・キーボードへ視線を落とす動き
          const nodSpeed = answerPulseIntensity === 'bold' ? 4.8 : 2.6;
          r.headGroup.rotation.x = 0.16 * reactFactor + Math.sin(elapsed * nodSpeed + r.phase) * 0.04;
          r.headGroup.rotation.y = Math.cos(elapsed * 0.9 + r.phase) * 0.03;
        } else {
          r.headGroup.rotation.x = Math.sin(elapsed * 1.2 + r.phase) * 0.032;
          r.headGroup.rotation.y = Math.cos(elapsed * 0.75 + r.phase) * 0.045;
        }
      }
    });

    // グースネックマイクのON AIR赤LEDをわずかに脈動（回答選択時に明るく強調）
    const micPulse = isAnswerReacting ? 1.0 : (0.72 + 0.28 * Math.sin(elapsed * 2.4));
    micLedMeshes.forEach(m => {
      if (m.material) {
        m.material.color.setRGB(0.95 * micPulse, 0.22 * micPulse, 0.22 * micPulse);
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

  function getHostOverlay(containerEl) {
    if (!containerEl) return null;
    if (typeof containerEl.closest === 'function') {
      const ov = containerEl.closest('.gm-cinema-overlay');
      if (ov) return ov;
    }
    return containerEl.parentElement || null;
  }

  function ensureLoadingIndicator(containerEl) {
    const host = getHostOverlay(containerEl);
    if (!host) return null;
    let el = host.querySelector('.gm-press-3d-loading');
    if (!el) {
      el = document.createElement('div');
      el.className = 'gm-press-3d-loading';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      el.innerHTML = '<span class="gm-press-3d-spinner" aria-hidden="true"></span><span class="gm-press-3d-loading-text mono">会見場を準備中...</span>';
      host.appendChild(el);
    }
    return el;
  }

  function setLoadingState(containerEl, isLoading) {
    const host = getHostOverlay(containerEl);
    if (!host) return;
    if (isLoading) {
      ensureLoadingIndicator(containerEl);
      host.classList.add('is-press3d-loading');
    } else {
      host.classList.remove('is-press3d-loading');
    }
  }

  function yieldForPaint() {
    return new Promise(resolve => {
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => setTimeout(resolve, 0));
      } else {
        setTimeout(resolve, 16);
      }
    });
  }

  async function mount(containerEl, options = {}) {
    unmount({ keepBgmSuppress: true });
    if (!containerEl) {
      setPressBgmSuppressed(false);
      return false;
    }
    mountContainer = containerEl;
    setPressBgmSuppressed(true);
    setLoadingState(containerEl, true);
    reducedMotion = prefersReducedMotion();

    try {
      await yieldForPaint();
      if (mountContainer !== containerEl || !containerEl.isConnected || containerEl.classList.contains('hidden')) {
        unmount();
        return false;
      }

      const THREE = await ensureThreeLoaded();
      if (mountContainer !== containerEl || !containerEl.isConnected || containerEl.classList.contains('hidden')) {
        unmount();
        return false;
      }

      await yieldForPaint();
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
      answerPulseUntil = 0;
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

      // 初回フレームを描画完了させてからフェードインし、ロード中表記を閉じる
      renderer.render(scene, camera);
      containerEl.classList.add('is-ready');
      setLoadingState(containerEl, false);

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
    answerPulseUntil = 0;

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
      setLoadingState(mountContainer, false);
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
