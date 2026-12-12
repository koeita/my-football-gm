// ==========================================================================
// 3D スタジアム・ジオラマ ビューアー (Three.js PBR 建築模型クオリティ)
// (stadium-3d.js)
// ==========================================================================

const Stadium3DViewer = (() => {
  const THREE_SCRIPT_URL = 'assets/vendor/three.min.js';
  const GLTF_LOADER_SCRIPT_URL = 'assets/vendor/GLTFLoader.js';
  const GLB_MODEL_BASE_URL = 'assets/models/stadiums';

  let threeLoadPromise = null;
  let gltfLoaderLoadPromise = null;
  let gltfLoaderInstance = null;
  const glbTemplateCache = new Map();
  const glbInFlight = new Map();
  let mountSeq = 0;
  let activeModelSource = null; // 'glb' | 'procedural' | null

  let renderer = null;
  let scene = null;
  let camera = null;
  let stadiumGroup = null;
  let lightingGroup = null;
  let pmremGenerator = null;
  let envMapNight = null;
  let envMapDay = null;
  let sharedTextures = null;
  let rafId = null;
  let resizeObserver = null;
  let activeMountEl = null;
  let activeStageEl = null;
  let activeState = null;

  let viewMode = '3d'; // '3d' | '2d'
  let timeOfDay = 'night'; // 'night' | 'day'

  // カメラ軌道状態
  let camTheta = Math.PI * 0.23;
  let camPhi = 0.94;
  let camRadius = 38;
  let targetRadius = 38;
  let velTheta = 0;
  let isDragging = false;
  let pointerStartX = 0;
  let pointerStartY = 0;
  let pointerLastX = 0;
  let pointerLastY = 0;
  let dragLockedHorizontal = null;
  let lastFrameTs = 0;

  // 8種スタジアムの建築パラメータ定義
  const STADIUM_CONFIGS = {
    community_park: {
      tiers: 1,
      standHeight: 1.7,
      standDepth: 2.3,
      sides: { main: true, back: false, left: false, right: false },
      corners: 'none',
      roof: 'small_main',
      wallStyle: 'concrete',
      wallColor: 0x45505c,
      roofColor: 0x586573,
      floodlights: 'poles',
      trees: 10,
      streetLamps: 6,
      arch: false,
      scoreboard: 0,
      camDist: 30
    },
    borough_ground: {
      tiers: 1,
      standHeight: 2.3,
      standDepth: 2.9,
      sides: { main: true, back: true, left: true, right: true },
      corners: 'none',
      roof: 'gable_sides',
      wallStyle: 'concrete',
      wallColor: 0x3b4652,
      roofColor: 0x62707f,
      floodlights: 'towers',
      trees: 8,
      streetLamps: 8,
      arch: false,
      scoreboard: 1,
      camDist: 33
    },
    county_arena: {
      tiers: 1,
      standHeight: 2.8,
      standDepth: 3.5,
      sides: { main: true, back: true, left: true, right: true },
      corners: 'open_small',
      roof: 'flat_all',
      wallStyle: 'panel',
      wallColor: 0x384554,
      roofColor: 0x738291,
      floodlights: 'towers',
      trees: 6,
      streetLamps: 10,
      arch: false,
      scoreboard: 1,
      camDist: 35
    },
    heritage_ground: {
      tiers: 2,
      standHeight: 3.9,
      standDepth: 4.2,
      sides: { main: true, back: true, left: true, right: true },
      corners: 'pillars',
      roof: 'truss_all',
      wallStyle: 'brick',
      wallColor: 0x8c4a38,
      roofColor: 0x6b7785,
      floodlights: 'classic_towers',
      trees: 4,
      streetLamps: 10,
      arch: false,
      scoreboard: 1,
      camDist: 38
    },
    compact_fortress: {
      tiers: 2,
      standHeight: 4.5,
      standDepth: 4.1,
      sides: { main: true, back: true, left: true, right: true },
      corners: 'closed',
      roof: 'canopy_trim',
      wallStyle: 'panel',
      wallColor: 0x2c3846,
      roofColor: 0x526171,
      floodlights: 'roof_led',
      trees: 4,
      streetLamps: 12,
      arch: false,
      scoreboard: 2,
      camDist: 39
    },
    modern_bowl: {
      tiers: 2,
      standHeight: 4.8,
      standDepth: 4.7,
      sides: { main: true, back: true, left: true, right: true },
      corners: 'bowl',
      roof: 'ring_bowl',
      wallStyle: 'glass',
      wallColor: 0x314357,
      roofColor: 0x9eb0c4,
      glassFacade: true,
      floodlights: 'ring_led',
      trees: 6,
      streetLamps: 12,
      arch: false,
      scoreboard: 2,
      camDist: 41
    },
    sky_arch_dome: {
      tiers: 2,
      standHeight: 5.2,
      standDepth: 5.0,
      sides: { main: true, back: true, left: true, right: true },
      corners: 'bowl',
      roof: 'ring_bowl',
      wallStyle: 'glass',
      wallColor: 0x2c4057,
      roofColor: 0xb6c7d9,
      glassFacade: true,
      vipGlass: true,
      floodlights: 'ring_led',
      trees: 6,
      streetLamps: 14,
      arch: true,
      scoreboard: 2,
      camDist: 44
    },
    grand_cathedral: {
      tiers: 3,
      standHeight: 6.4,
      standDepth: 5.9,
      sides: { main: true, back: true, left: true, right: true },
      corners: 'bowl',
      roof: 'mega_cantilever',
      wallStyle: 'glass',
      wallColor: 0x27384b,
      roofColor: 0xc5d3e0,
      glassFacade: true,
      vipGlass: true,
      masts: true,
      floodlights: 'mega_ring',
      trees: 8,
      streetLamps: 16,
      arch: false,
      scoreboard: 2,
      camDist: 48
    }
  };

  function is3dEnabledBySettings() {
    if (typeof appSettings !== 'undefined' && appSettings && appSettings.stadium3dEnabled === false) {
      return false;
    }
    return true;
  }

  function getViewMode() {
    if (!is3dEnabledBySettings()) return '2d';
    return viewMode;
  }

  function setViewMode(mode) {
    viewMode = mode === '2d' ? '2d' : '3d';
    return getViewMode();
  }

  function getTimeOfDay() {
    return timeOfDay;
  }

  function setTimeOfDay(tod) {
    timeOfDay = tod === 'day' ? 'day' : 'night';
    if (scene && lightingGroup) {
      applyLightingTheme();
    }
    return timeOfDay;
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
      script.onload = () => {
        if (window.THREE) resolve(window.THREE);
        else reject(new Error('THREE global missing'));
      };
      script.onerror = () => {
        threeLoadPromise = null;
        reject(new Error('Failed to load Three.js'));
      };
      document.head.appendChild(script);
    });
    return threeLoadPromise;
  }

  function getStadiumModelUrl(stadiumId) {
    const safeId = String(stadiumId || 'heritage_ground').replace(/[^a-z0-9_-]/gi, '');
    return `${GLB_MODEL_BASE_URL}/${safeId}.glb`;
  }

  function ensureGltfLoaderLoaded(THREE) {
    if (!THREE) return Promise.reject(new Error('THREE unavailable'));
    if (gltfLoaderInstance) return Promise.resolve(gltfLoaderInstance);
    if (THREE.GLTFLoader) {
      gltfLoaderInstance = new THREE.GLTFLoader();
      return Promise.resolve(gltfLoaderInstance);
    }
    if (gltfLoaderLoadPromise) return gltfLoaderLoadPromise;

    gltfLoaderLoadPromise = new Promise((resolve, reject) => {
      const existing = document.querySelector('script[data-gltf-loader-vendor]');
      if (existing) {
        existing.addEventListener('load', () => {
          if (THREE.GLTFLoader) {
            gltfLoaderInstance = new THREE.GLTFLoader();
            resolve(gltfLoaderInstance);
          } else {
            reject(new Error('GLTFLoader unavailable'));
          }
        });
        existing.addEventListener('error', () => reject(new Error('Failed to load GLTFLoader')));
        return;
      }
      const script = document.createElement('script');
      script.src = GLTF_LOADER_SCRIPT_URL;
      script.async = true;
      script.dataset.gltfLoaderVendor = '1';
      script.onload = () => {
        if (THREE.GLTFLoader) {
          gltfLoaderInstance = new THREE.GLTFLoader();
          resolve(gltfLoaderInstance);
        } else {
          gltfLoaderLoadPromise = null;
          reject(new Error('GLTFLoader missing after load'));
        }
      };
      script.onerror = () => {
        gltfLoaderLoadPromise = null;
        reject(new Error('Failed to load GLTFLoader'));
      };
      document.head.appendChild(script);
    });
    return gltfLoaderLoadPromise;
  }

  function loadGlbTemplate(THREE, stadiumId) {
    if (!stadiumId) return Promise.resolve(null);
    if (typeof window !== 'undefined' && window.location && window.location.protocol === 'file:') {
      return Promise.resolve(null);
    }
    const cached = glbTemplateCache.get(stadiumId);
    if (cached) {
      return Promise.resolve(cached.status === 'ok' ? cached.scene : null);
    }
    if (glbInFlight.has(stadiumId)) {
      return glbInFlight.get(stadiumId);
    }

    const url = getStadiumModelUrl(stadiumId);
    if (typeof fetch !== 'function') {
      glbTemplateCache.set(stadiumId, { status: 'missing' });
      return Promise.resolve(null);
    }

    const task = fetch(url, { cache: 'default' })
      .then((res) => {
        if (!res || !res.ok) return null;
        return res.arrayBuffer();
      })
      .then((arrayBuffer) => {
        if (!arrayBuffer || arrayBuffer.byteLength < 12) {
          glbTemplateCache.set(stadiumId, { status: 'missing' });
          return null;
        }
        return ensureGltfLoaderLoaded(THREE).then((loader) => new Promise((resolve) => {
          loader.parse(
            arrayBuffer,
            `${GLB_MODEL_BASE_URL}/`,
            (gltf) => {
              const loadedScene = gltf && (gltf.scene || (Array.isArray(gltf.scenes) && gltf.scenes[0]));
              if (!loadedScene) {
                glbTemplateCache.set(stadiumId, { status: 'missing' });
                resolve(null);
                return;
              }
              loadedScene.traverse((obj) => {
                if (!obj.userData) obj.userData = {};
                obj.userData.isSharedGlbAsset = true;
                if (obj.isMesh) {
                  obj.castShadow = true;
                  obj.receiveShadow = true;
                  const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
                  mats.forEach((m) => {
                    if (m && typeof m.envMapIntensity === 'number') {
                      m.envMapIntensity = Math.max(m.envMapIntensity, 1.15);
                    }
                  });
                }
              });
              glbTemplateCache.set(stadiumId, { status: 'ok', scene: loadedScene });
              resolve(loadedScene);
            },
            () => {
              glbTemplateCache.set(stadiumId, { status: 'missing' });
              resolve(null);
            }
          );
        }));
      })
      .catch(() => {
        glbTemplateCache.set(stadiumId, { status: 'missing' });
        return null;
      })
      .finally(() => {
        glbInFlight.delete(stadiumId);
      });

    glbInFlight.set(stadiumId, task);
    return task;
  }

  function buildGlbStadiumGroup(THREE, templateScene, opts) {
    const root = new THREE.Group();
    const primaryHex = parseSafeColor(opts && opts.primaryColor, '#2ecc71');
    const primaryColor = new THREE.Color(primaryHex);
    const isNight = timeOfDay === 'night';

    const model = templateScene.clone(true);
    let hasBuiltInPlinth = false;
    model.traverse((obj) => {
      if (!obj.userData) obj.userData = {};
      obj.userData.isSharedGlbAsset = true;
      if (obj.name && /plinth/i.test(obj.name)) hasBuiltInPlinth = true;
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        // クラブカラー連動マテリアル（Mat_Trim / Mat_LED）を自クラブ色へ動的反映
        if (obj.material && !Array.isArray(obj.material) && (obj.material.name === 'Mat_Trim' || obj.material.name === 'Mat_LED')) {
          const clonedMat = obj.material.clone();
          clonedMat.color.copy(primaryColor);
          if (clonedMat.emissive) {
            clonedMat.emissive.copy(primaryColor);
            clonedMat.emissiveIntensity = obj.material.name === 'Mat_LED'
              ? (isNight ? 1.15 : 0.25)
              : (isNight ? 0.45 : 0.08);
          }
          obj.material = clonedMat;
          obj.userData.isSharedGlbAsset = false; // クローンマテリアルは破棄対象に（ジオメトリは後段保護）
          obj.userData.isSharedGlbGeoOnly = true;
        }
      }
    });

    // バウンディングボックスから自動で中央揃え・接地・スケール正規化
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxHoriz = Math.max(size.x || 0, size.z || 0, 0.001);
    const targetSpan = 34.0;
    const scale = targetSpan / maxHoriz;
    model.scale.multiplyScalar(scale);

    // スケール後に再計測して正確に接地
    model.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(model);
    const scaledCenter = new THREE.Vector3();
    const scaledSize = new THREE.Vector3();
    scaledBox.getCenter(scaledCenter);
    scaledBox.getSize(scaledSize);

    model.position.x -= scaledCenter.x;
    model.position.z -= scaledCenter.z;
    model.position.y -= scaledBox.min.y;
    root.add(model);

    // GLB側に台座が含まれていない外部AIモデルの場合のみ、控えめな建築台座を敷く
    if (!hasBuiltInPlinth) {
      const baseRadius = Math.max(18.0, Math.min(24.0, Math.max(scaledSize.x, scaledSize.z) * 0.58));
      const matPlinth = new THREE.MeshStandardMaterial({
        color: 0x10161e,
        roughness: 0.78,
        metalness: 0.2
      });
      const matRim = new THREE.MeshStandardMaterial({
        color: primaryColor.clone().multiplyScalar(0.8),
        roughness: 0.42,
        metalness: 0.5
      });
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(baseRadius, baseRadius + 0.6, 0.85, 48), matPlinth);
      plinth.position.y = -0.46;
      plinth.receiveShadow = true;
      root.add(plinth);

      const rim = new THREE.Mesh(new THREE.TorusGeometry(baseRadius - 0.05, 0.11, 8, 64), matRim);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = -0.06;
      root.add(rim);
    }

    targetRadius = Math.max(30, Math.min(44, Math.max(scaledSize.x, scaledSize.z) * 1.12));
    camRadius = targetRadius;
    return root;
  }

  function clearModelCache() {
    glbTemplateCache.forEach((entry) => {
      if (entry && entry.status === 'ok' && entry.scene) {
        entry.scene.traverse((obj) => {
          if (obj.geometry && typeof obj.geometry.dispose === 'function') obj.geometry.dispose();
          if (obj.material) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach((m) => { if (m && typeof m.dispose === 'function') m.dispose(); });
          }
        });
      }
    });
    glbTemplateCache.clear();
    glbInFlight.clear();
  }

  function parseSafeColor(hex, fallbackHex) {
    const raw = String(hex || '').trim();
    if (/^#[0-9a-fA-F]{6}$/.test(raw) || /^#[0-9a-fA-F]{3}$/.test(raw)) {
      return raw;
    }
    return fallbackHex;
  }

  function markColorTexture(THREE, tex) {
    if (!tex) return tex;
    if ('encoding' in tex && THREE.sRGBEncoding !== undefined) {
      tex.encoding = THREE.sRGBEncoding;
    }
    tex.anisotropy = 4;
    return tex;
  }

  // ==========================================================================
  // 高精細プロシージャルテクスチャ生成群（ピッチ・レンガ・屋根・座席・光柱・コンコース）
  // ==========================================================================
  function getSharedTextures(THREE) {
    if (sharedTextures) return sharedTextures;
    sharedTextures = {
      pitch: createPitchTexture(THREE),
      brick: createBrickTexture(THREE),
      concrete: createConcretePanelTexture(THREE),
      roof: createCorrugatedRoofTexture(THREE),
      seats: createSeatingRowsTexture(THREE),
      plaza: createConcoursePlazaTexture(THREE),
      beam: createLightBeamTexture(THREE),
      scoreboard: createScoreboardTexture(THREE),
      glow: createGlowSpriteTexture(THREE)
    };
    return sharedTextures;
  }

  function createPitchTexture(THREE) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 712;
    const ctx = canvas.getContext('2d');

    // 縦芝刈りストライプ＋微細な芝目テクスチャ
    const stripes = 16;
    const stripeW = canvas.width / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#2a8541' : '#237337';
      ctx.fillRect(i * stripeW, 0, stripeW + 1, canvas.height);
    }
    // 横方向の淡い芝目クロスハッチ
    for (let j = 0; j < 10; j++) {
      ctx.fillStyle = j % 2 === 0 ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.028)';
      ctx.fillRect(0, j * (canvas.height / 10), canvas.width, canvas.height / 10);
    }
    // 決定論的芝グレイン
    for (let n = 0; n < 3200; n++) {
      const gx = (n * 197) % canvas.width;
      const gy = (n * 313 + (n % 17) * 19) % canvas.height;
      ctx.fillStyle = n % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(10,35,16,0.05)';
      ctx.fillRect(gx, gy, 3, 2);
    }

    // ゴール前の微妙な芝の摩耗感
    const padX = 52;
    const padY = 44;
    const fw = canvas.width - padX * 2;
    const fh = canvas.height - padY * 2;
    const midY = canvas.height / 2;
    [padX + 22, padX + fw - 22].forEach((cx) => {
      const grad = ctx.createRadialGradient(cx, midY, 8, cx, midY, 62);
      grad.addColorStop(0, 'rgba(130, 118, 72, 0.22)');
      grad.addColorStop(1, 'rgba(130, 118, 72, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(cx - 70, midY - 70, 140, 140);
    });

    // 白線描画
    ctx.strokeStyle = 'rgba(248, 252, 249, 0.94)';
    ctx.lineWidth = 5;
    ctx.strokeRect(padX, padY, fw, fh);

    // ハーフウェイライン＆センターサークル
    ctx.beginPath();
    ctx.moveTo(canvas.width / 2, padY);
    ctx.lineTo(canvas.width / 2, padY + fh);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(canvas.width / 2, midY, 84, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(canvas.width / 2, midY, 6, 0, Math.PI * 2);
    ctx.fill();

    // ペナルティエリア＆ゴールエリア＆スポット
    const penW = 144;
    const penH = 332;
    const goalW = 52;
    const goalH = 156;
    ctx.strokeRect(padX, midY - penH / 2, penW, penH);
    ctx.strokeRect(padX, midY - goalH / 2, goalW, goalH);
    ctx.strokeRect(padX + fw - penW, midY - penH / 2, penW, penH);
    ctx.strokeRect(padX + fw - goalW, midY - goalH / 2, goalW, goalH);

    // ペナルティスポット＆アーク
    [padX + 104, padX + fw - 104].forEach((px, idx) => {
      ctx.beginPath();
      ctx.arc(px, midY, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      if (idx === 0) ctx.arc(px, midY, 68, -0.68, 0.68);
      else ctx.arc(px, midY, 68, Math.PI - 0.68, Math.PI + 0.68);
      ctx.stroke();
    });

    // 4隅コーナーアーク
    const cr = 18;
    ctx.beginPath(); ctx.arc(padX, padY, cr, 0, Math.PI * 0.5); ctx.stroke();
    ctx.beginPath(); ctx.arc(padX + fw, padY, cr, Math.PI * 0.5, Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.arc(padX + fw, padY + fh, cr, Math.PI, Math.PI * 1.5); ctx.stroke();
    ctx.beginPath(); ctx.arc(padX, padY + fh, cr, Math.PI * 1.5, Math.PI * 2); ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    return markColorTexture(THREE, tex);
  }

  function createBrickTexture(THREE) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#53453d'; // モルタル目地
    ctx.fillRect(0, 0, 256, 256);

    const rows = 16;
    const cols = 8;
    const bh = 256 / rows;
    const bw = 256 / cols;
    const palette = ['#8f4a39', '#7d3f31', '#9c5442', '#743a2d', '#864536'];
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (bw / 2);
      for (let c = -1; c <= cols; c++) {
        ctx.fillStyle = palette[(r * 7 + c * 3 + 16) % palette.length];
        ctx.fillRect(c * bw + offset + 1.5, r * bh + 1.5, bw - 3, bh - 3);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 1.5);
    return markColorTexture(THREE, tex);
  }

  function createConcretePanelTexture(THREE) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#475361';
    ctx.fillRect(0, 0, 256, 256);

    // 建築パネル目地と縦リブ
    ctx.strokeStyle = 'rgba(18, 24, 32, 0.55)';
    ctx.lineWidth = 2;
    for (let x = 0; x <= 256; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 256); ctx.stroke();
    }
    for (let y = 0; y <= 256; y += 64) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
    }
    // 微妙な明暗グラデーション
    for (let x = 0; x < 256; x += 32) {
      ctx.fillStyle = (x / 32) % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.05)';
      ctx.fillRect(x + 2, 0, 28, 256);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    return markColorTexture(THREE, tex);
  }

  function createCorrugatedRoofTexture(THREE) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#9aa8b8';
    ctx.fillRect(0, 0, 256, 256);

    for (let x = 0; x < 256; x += 8) {
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(x, 0, 3, 256);
      ctx.fillStyle = 'rgba(20,28,38,0.22)';
      ctx.fillRect(x + 4, 0, 3, 256);
    }
    // 横方向の構造パネル継ぎ目
    ctx.strokeStyle = 'rgba(20, 28, 38, 0.45)';
    ctx.lineWidth = 3;
    for (let y = 64; y < 256; y += 64) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 2);
    return markColorTexture(THREE, tex);
  }

  function createSeatingRowsTexture(THREE) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#222b35';
    ctx.fillRect(0, 0, 256, 256);

    // 座席列と通路階段（白っぽいコンクリート階段）
    for (let y = 0; y < 256; y += 16) {
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(0, y + 3, 256, 8);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(0, y + 12, 256, 4);
    }
    // 縦のコンクリート階段通路（3本）
    [42, 128, 214].forEach((ax) => {
      ctx.fillStyle = '#5a6572';
      ctx.fillRect(ax - 5, 0, 10, 256);
      ctx.fillStyle = '#e5b84b';
      ctx.fillRect(ax - 5, 0, 1.5, 256);
      ctx.fillRect(ax + 3.5, 0, 1.5, 256);
    });
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    return markColorTexture(THREE, tex);
  }

  function createConcoursePlazaTexture(THREE) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#1b232d';
    ctx.fillRect(0, 0, 512, 512);

    // 舗装タイルグリッド
    const step = 32;
    for (let y = 0; y < 512; y += step) {
      for (let x = 0; x < 512; x += step) {
        const shade = ((x + y) / step) % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.04)';
        ctx.fillStyle = shade;
        ctx.fillRect(x + 1, y + 1, step - 2, step - 2);
      }
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.045)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 512; i += step) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 512); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(512, i); ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    return markColorTexture(THREE, tex);
  }

  function createLightBeamTexture(THREE) {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, 'rgba(255, 245, 210, 0.42)');
    grad.addColorStop(0.35, 'rgba(255, 238, 190, 0.16)');
    grad.addColorStop(0.85, 'rgba(255, 235, 180, 0.03)');
    grad.addColorStop(1.0, 'rgba(255, 235, 180, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 256);
    return new THREE.CanvasTexture(canvas);
  }

  function createGlowSpriteTexture(THREE) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    grad.addColorStop(0.0, 'rgba(255, 250, 224, 0.95)');
    grad.addColorStop(0.28, 'rgba(255, 228, 158, 0.45)');
    grad.addColorStop(0.65, 'rgba(255, 210, 120, 0.10)');
    grad.addColorStop(1.0, 'rgba(255, 200, 100, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(canvas);
  }

  function createScoreboardTexture(THREE) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0c131c';
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = '#2ecc71';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 88);

    ctx.fillStyle = '#e6edf3';
    ctx.font = 'bold 28px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('HOME  2 - 0  AWAY', 128, 52);

    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 15px monospace';
    ctx.fillText('MATCHDAY LIVE · 78:24', 128, 78);
    const tex = new THREE.CanvasTexture(canvas);
    return markColorTexture(THREE, tex);
  }

  // ==========================================================================
  // PMREM プロシージャル環境反射マップ（昼 / 夜）
  // ==========================================================================
  function ensureEnvMaps(THREE) {
    if (!renderer) return;
    if (!pmremGenerator && typeof THREE.PMREMGenerator === 'function') {
      pmremGenerator = new THREE.PMREMGenerator(renderer);
      if (typeof pmremGenerator.compileEquirectangularShader === 'function') {
        pmremGenerator.compileEquirectangularShader();
      }
    }
    if (!pmremGenerator) return;

    const buildEnv = (isNight) => {
      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(isNight ? 0x0b1220 : 0x6ca0d8);

      const panelGeo = new THREE.PlaneGeometry(18, 8);
      const topPanel = new THREE.Mesh(
        panelGeo,
        new THREE.MeshBasicMaterial({ color: isNight ? 0x4a6fa5 : 0xfff8e8, side: THREE.DoubleSide })
      );
      topPanel.position.set(0, 14, 0);
      topPanel.rotation.x = Math.PI / 2;
      envScene.add(topPanel);

      const warmPanel = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 6),
        new THREE.MeshBasicMaterial({ color: isNight ? 0xffd27d : 0xffe8ba, side: THREE.DoubleSide })
      );
      warmPanel.position.set(16, 7, 10);
      warmPanel.lookAt(0, 0, 0);
      envScene.add(warmPanel);

      const coolPanel = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 6),
        new THREE.MeshBasicMaterial({ color: isNight ? 0x3b82f6 : 0xb3d9ff, side: THREE.DoubleSide })
      );
      coolPanel.position.set(-16, 6, -12);
      coolPanel.lookAt(0, 0, 0);
      envScene.add(coolPanel);

      const rt = pmremGenerator.fromScene(envScene, 0.04);
      disposeGroup(envScene);
      return rt.texture;
    };

    if (!envMapNight) envMapNight = buildEnv(true);
    if (!envMapDay) envMapDay = buildEnv(false);
  }

  function disposeGroup(group) {
    if (!group) return;
    const sharedSet = new Set(sharedTextures ? Object.values(sharedTextures) : []);
    group.traverse((obj) => {
      if (obj.userData && obj.userData.isSharedGlbAsset) return;
      if (!(obj.userData && obj.userData.isSharedGlbGeoOnly)) {
        if (obj.geometry && typeof obj.geometry.dispose === 'function') {
          obj.geometry.dispose();
        }
      }
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if (!m) return;
          if (m.map && !sharedSet.has(m.map) && typeof m.map.dispose === 'function') {
            m.map.dispose();
          }
          if (typeof m.dispose === 'function') m.dispose();
        });
      }
    });
  }

  function applyLightingTheme() {
    if (!scene || !window.THREE) return;
    const THREE = window.THREE;
    ensureEnvMaps(THREE);

    if (lightingGroup) {
      scene.remove(lightingGroup);
      disposeGroup(lightingGroup);
    }
    lightingGroup = new THREE.Group();
    const isNight = timeOfDay === 'night';

    scene.background = new THREE.Color(isNight ? 0x0d131b : 0x35587c);
    scene.fog = new THREE.FogExp2(isNight ? 0x0d131b : 0x35587c, isNight ? 0.0068 : 0.0046);
    scene.environment = isNight ? envMapNight : envMapDay;

    if (renderer) {
      renderer.toneMappingExposure = isNight ? 1.15 : 1.06;
    }

    const hemi = new THREE.HemisphereLight(
      isNight ? 0x9ec5ff : 0xfff8eb,
      isNight ? 0x151e27 : 0x2b3e30,
      isNight ? 0.52 : 0.88
    );
    lightingGroup.add(hemi);

    // メイン指向性ライト（ソフトシャドウ有効）
    const dir = new THREE.DirectionalLight(isNight ? 0xffe8c2 : 0xfffaf0, isNight ? 1.15 : 1.45);
    dir.position.set(24, 34, 18);
    dir.castShadow = true;
    dir.shadow.mapSize.width = 1024;
    dir.shadow.mapSize.height = 1024;
    dir.shadow.camera.near = 6;
    dir.shadow.camera.far = 90;
    const d = 26;
    dir.shadow.camera.left = -d;
    dir.shadow.camera.right = d;
    dir.shadow.camera.top = d;
    dir.shadow.camera.bottom = -d;
    dir.shadow.bias = -0.0008;
    lightingGroup.add(dir);

    // リム／フィルライト（建築エッジを際立たせる）
    const rim = new THREE.DirectionalLight(isNight ? 0x60a5fa : 0xb8dcff, isNight ? 0.52 : 0.42);
    rim.position.set(-22, 16, -20);
    lightingGroup.add(rim);

    if (isNight) {
      // ピッチ中央のナイター照明バウンス光
      const pitchGlow = new THREE.PointLight(0xfff1cc, 1.35, 42, 1.35);
      pitchGlow.position.set(0, 11.5, 0);
      lightingGroup.add(pitchGlow);
    }

    scene.add(lightingGroup);

    // 照明発光パーツ・光柱・街灯の表示を昼夜切替
    if (stadiumGroup) {
      stadiumGroup.traverse((obj) => {
        if (!obj.userData) return;
        if (obj.userData.isFloodLamp && obj.material) {
          obj.material.emissiveIntensity = isNight ? 2.2 : 0.15;
          obj.material.color.setHex(isNight ? 0xfff8e2 : 0xbcc7d4);
        }
        if (obj.userData.isLightBeam || obj.userData.isNightGlow) {
          obj.visible = isNight;
        }
        if (obj.userData.isStreetLampBulb && obj.material) {
          obj.material.emissiveIntensity = isNight ? 2.0 : 0.08;
        }
      });
    }
  }

  function buildStadiumSceneGroup(THREE, opts) {
    const stadiumId = opts.stadiumId || 'heritage_ground';
    const cfg = STADIUM_CONFIGS[stadiumId] || STADIUM_CONFIGS.heritage_ground;
    const primaryHex = parseSafeColor(opts.primaryColor, '#2ecc71');
    const secondaryHex = parseSafeColor(opts.secondaryColor, '#f39c12');
    const fillRates = opts.zoneFillRates || { goal: 75, back: 75, main: 75, vip: 70 };
    const isNight = timeOfDay === 'night';
    const tex = getSharedTextures(THREE);

    const root = new THREE.Group();
    const primaryColor = new THREE.Color(primaryHex);
    const secondaryColor = new THREE.Color(secondaryHex);
    const seatBaseColor = primaryColor.clone().multiplyScalar(0.62);

    // ========================================================================
    // PBR マテリアル群
    // ========================================================================
    const matPlinth = new THREE.MeshStandardMaterial({
      color: 0x10161e,
      roughness: 0.72,
      metalness: 0.22
    });
    const matPlinthRim = new THREE.MeshStandardMaterial({
      color: primaryColor.clone().multiplyScalar(0.75),
      roughness: 0.45,
      metalness: 0.5
    });
    const matPlaza = new THREE.MeshStandardMaterial({
      map: tex.plaza,
      color: isNight ? 0xcfd9e6 : 0xe4edf5,
      roughness: 0.86,
      metalness: 0.08
    });
    const matApron = new THREE.MeshStandardMaterial({
      color: 0x1d2935,
      roughness: 0.85,
      metalness: 0.05
    });
    const matWall = new THREE.MeshStandardMaterial({
      map: cfg.wallStyle === 'brick' ? tex.brick : tex.concrete,
      color: cfg.wallStyle === 'brick' ? 0xd9a899 : cfg.wallColor,
      roughness: cfg.wallStyle === 'brick' ? 0.88 : 0.72,
      metalness: cfg.wallStyle === 'brick' ? 0.05 : 0.18
    });
    const matConcrete = new THREE.MeshStandardMaterial({
      map: tex.concrete,
      color: 0x5c6978,
      roughness: 0.82,
      metalness: 0.12
    });
    const matRoof = new THREE.MeshStandardMaterial({
      map: tex.roof,
      color: cfg.roofColor,
      roughness: 0.44,
      metalness: 0.56
    });
    const matTrim = new THREE.MeshStandardMaterial({
      color: primaryColor,
      emissive: primaryColor,
      emissiveIntensity: isNight ? 0.25 : 0.05,
      roughness: 0.38,
      metalness: 0.35
    });
    const matSeatStep = new THREE.MeshStandardMaterial({
      map: tex.seats,
      color: seatBaseColor,
      roughness: 0.78,
      metalness: 0.08
    });
    const matGlass = new THREE.MeshPhysicalMaterial({
      color: 0x8ad0f5,
      emissive: 0x163854,
      emissiveIntensity: isNight ? 0.65 : 0.12,
      roughness: 0.12,
      metalness: 0.15,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      transparent: true,
      opacity: 0.78
    });
    const matSteel = new THREE.MeshStandardMaterial({
      color: 0xb0bcc9,
      roughness: 0.32,
      metalness: 0.82
    });
    const matDarkSteel = new THREE.MeshStandardMaterial({
      color: 0x3b4754,
      roughness: 0.42,
      metalness: 0.72
    });
    const matLamp = new THREE.MeshStandardMaterial({
      color: isNight ? 0xfff8e2 : 0xbcc7d4,
      emissive: 0xffdf8c,
      emissiveIntensity: isNight ? 2.2 : 0.15,
      roughness: 0.2,
      metalness: 0.1
    });
    const matBeam = new THREE.MeshBasicMaterial({
      map: tex.beam,
      color: 0xfff0c4,
      transparent: true,
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const matStreetBulb = new THREE.MeshStandardMaterial({
      color: 0xfff2cc,
      emissive: 0xffc864,
      emissiveIntensity: isNight ? 2.0 : 0.08,
      roughness: 0.2
    });

    // ========================================================================
    // 1. 建築模型台座（ジオラマベース＋外周コンコース広場）
    // ========================================================================
    const isBowl = cfg.corners === 'bowl';
    const plazaW = isBowl ? 44 : 40;
    const plazaD = isBowl ? 35 : 32;

    if (isBowl) {
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(23.8, 24.4, 1.0, 48), matPlinth);
      plinth.position.y = -0.6;
      plinth.receiveShadow = true;
      root.add(plinth);

      const rim = new THREE.Mesh(new THREE.TorusGeometry(23.75, 0.12, 8, 64), matPlinthRim);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = -0.12;
      root.add(rim);

      const plaza = new THREE.Mesh(new THREE.CylinderGeometry(23.2, 23.4, 0.18, 48), matPlaza);
      plaza.position.y = -0.02;
      plaza.receiveShadow = true;
      root.add(plaza);
    } else {
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(plazaW + 1.2, 1.0, plazaD + 1.2), matPlinth);
      plinth.position.y = -0.6;
      plinth.receiveShadow = true;
      root.add(plinth);

      const rim = new THREE.Mesh(new THREE.BoxGeometry(plazaW + 0.5, 0.14, plazaD + 0.5), matPlinthRim);
      rim.position.y = -0.1;
      root.add(rim);

      const plaza = new THREE.Mesh(new THREE.BoxGeometry(plazaW, 0.18, plazaD), matPlaza);
      plaza.position.y = -0.02;
      plaza.receiveShadow = true;
      root.add(plaza);
    }

    // エントランス歩道（前後アプローチ）
    const walkwayMat = new THREE.MeshStandardMaterial({ color: 0x2b3643, roughness: 0.85, metalness: 0.06 });
    const walkMain = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.05, 5.2), walkwayMat);
    walkMain.position.set(0, 0.08, plazaD / 2 - 2.6);
    walkMain.receiveShadow = true;
    root.add(walkMain);

    // ピッチ周囲エプロン
    const apron = new THREE.Mesh(new THREE.BoxGeometry(19.8, 0.14, 14.4), matApron);
    apron.position.y = 0.06;
    apron.receiveShadow = true;
    root.add(apron);

    // ========================================================================
    // 2. 高精細芝ピッチ・ゴール＆ネット・ベンチ・コーナーフラッグ・LEDボード
    // ========================================================================
    const pitchW = 16.0;
    const pitchD = 11.0;
    const pitchMat = new THREE.MeshStandardMaterial({
      map: tex.pitch,
      roughness: 0.92,
      metalness: 0.02
    });
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(pitchW, pitchD), pitchMat);
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.y = 0.15;
    pitch.receiveShadow = true;
    root.add(pitch);

    // ゴールポスト＋半透明ネット
    const goalPostMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fa, roughness: 0.35, metalness: 0.45 });
    const goalNetMat = new THREE.MeshStandardMaterial({
      color: 0xe6eef6,
      roughness: 0.9,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide
    });
    [-1, 1].forEach((dir) => {
      const gx = dir * (pitchW / 2 - 0.72);
      const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.25, 8), goalPostMat);
      crossbar.rotation.x = Math.PI / 2;
      crossbar.position.set(gx, 0.98, 0);
      crossbar.castShadow = true;
      root.add(crossbar);

      [-1.1, 1.1].forEach((gz) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.98, 8), goalPostMat);
        post.position.set(gx, 0.49, gz);
        post.castShadow = true;
        root.add(post);
      });

      // ゴールネットボックス
      const net = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.94, 2.18), goalNetMat);
      net.position.set(gx + dir * 0.32, 0.49, 0);
      root.add(net);
    });

    // チームベンチ（ダグアウト）2基
    [-2.4, 2.4].forEach((bx) => {
      const dugout = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.48, 0.55), matGlass);
      dugout.position.set(bx, 0.36, pitchD / 2 + 0.52);
      dugout.castShadow = true;
      root.add(dugout);
    });

    // コーナーフラッグ4本
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
      const fx = sx * (pitchW / 2 - 0.78);
      const fz = sz * (pitchD / 2 - 0.65);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 5), goalPostMat);
      pole.position.set(fx, 0.42, fz);
      root.add(pole);
      const flag = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.02), matTrim);
      flag.position.set(fx + sx * 0.08, 0.62, fz);
      root.add(flag);
    });

    // 発光LED広告ボード（4辺）
    const ledMat = new THREE.MeshStandardMaterial({
      color: primaryColor,
      emissive: primaryColor,
      emissiveIntensity: isNight ? 0.85 : 0.18,
      roughness: 0.35
    });
    const ledMain = new THREE.Mesh(new THREE.BoxGeometry(14.8, 0.28, 0.14), ledMat);
    ledMain.position.set(0, 0.25, pitchD / 2 + 0.92);
    root.add(ledMain);
    const ledBack = new THREE.Mesh(new THREE.BoxGeometry(14.8, 0.28, 0.14), ledMat);
    ledBack.position.set(0, 0.25, -(pitchD / 2 + 0.92));
    root.add(ledBack);
    [-1, 1].forEach((dir) => {
      const ledEnd = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 9.6), ledMat);
      ledEnd.position.set(dir * (pitchW / 2 + 0.68), 0.25, 0);
      root.add(ledEnd);
    });

    // ========================================================================
    // 3. 4方向スタンド・トラス屋根・VIPガラス・観客ドット収集
    // ========================================================================
    const crowdPoints = [];

    const addSideStand = (sideKey, length, depth, height, tiers, posX, posZ, rotY, zoneId, hasVipBox) => {
      const g = new THREE.Group();
      g.position.set(posX, 0, posZ);
      g.rotation.y = rotY;

      // 背面外壁（ガラスまたはレンガ／建築パネル）
      const backWallMat = cfg.glassFacade ? matGlass : matWall;
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(length, height, 0.5), backWallMat);
      backWall.position.set(0, height / 2, depth / 2);
      backWall.castShadow = true;
      backWall.receiveShadow = true;
      g.add(backWall);

      // 外壁の構造柱リブ（建築模型らしい立体感）
      const ribCount = Math.max(4, Math.floor(length / 2.6));
      for (let r = 0; r <= ribCount; r++) {
        const rx = -length / 2 + (r / ribCount) * length;
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.24, height + 0.18, 0.68), matDarkSteel);
        rib.position.set(rx, height / 2, depth / 2 + 0.08);
        rib.castShadow = true;
        g.add(rib);
      }

      // 側面エンド壁
      [-length / 2, length / 2].forEach((ex) => {
        const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.32, height * 0.88, depth), matWall);
        sideWall.position.set(ex, height * 0.44, 0);
        sideWall.castShadow = true;
        sideWall.receiveShadow = true;
        g.add(sideWall);
      });

      // 多層ファサード帯（2層・3層スタジアムの階層区切りLEDリボン）
      if (tiers >= 2) {
        for (let t = 1; t < tiers; t++) {
          const tierY = (height * t) / tiers;
          const tierZ = -depth / 2 + (depth * t) / tiers;
          const fascia = new THREE.Mesh(new THREE.BoxGeometry(length - 0.3, 0.24, 0.22), matTrim);
          fascia.position.set(0, tierY, tierZ);
          g.add(fascia);
        }
      }

      // 階段状ステップ（段数 = tiers * 3）
      const totalSteps = Math.max(3, tiers * 3);
      const stepD = (depth - 0.55) / totalSteps;
      const stepH = (height - 0.58) / totalSteps;

      for (let s = 0; s < totalSteps; s++) {
        const y = 0.36 + s * stepH;
        const z = -depth / 2 + 0.35 + s * stepD;
        const stepMesh = new THREE.Mesh(
          new THREE.BoxGeometry(length - 0.55, stepH + 0.14, stepD + 0.08),
          matSeatStep
        );
        stepMesh.position.set(0, y, z);
        stepMesh.receiveShadow = true;
        g.add(stepMesh);

        // 観客ドット候補点を登録
        const fillZone = (hasVipBox && s >= totalSteps - 2) ? 'vip' : zoneId;
        const fillPct = Math.max(0, Math.min(100, Number(fillRates[fillZone] ?? 70)));
        const cols = Math.max(10, Math.floor(length * 1.55));
        for (let c = 0; c < cols; c++) {
          const hash = ((s * 73 + c * 37 + (sideKey.charCodeAt(0) * 19)) % 100);
          if (hash < fillPct) {
            const lx = -length / 2 + 0.65 + (c / Math.max(1, cols - 1)) * (length - 1.3);
            const localV = new THREE.Vector3(lx, y + stepH * 0.72, z);
            localV.applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
            localV.x += posX;
            localV.z += posZ;
            crowdPoints.push({
              x: localV.x,
              y: localV.y,
              z: localV.z,
              isVip: fillZone === 'vip',
              tone: (hash % 3)
            });
          }
        }
      }

      // VIP ガラスボックス（メイン側上段）
      if (hasVipBox && (cfg.vipGlass || tiers >= 2)) {
        const vipBox = new THREE.Mesh(new THREE.BoxGeometry(length * 0.74, 0.78, 0.76), matGlass);
        vipBox.position.set(0, height - 0.82, depth / 2 - 0.56);
        g.add(vipBox);
      }

      // 屋根＋構造トラス梁
      const buildRoof = (
        (cfg.roof === 'small_main' && sideKey === 'main') ||
        (cfg.roof === 'gable_sides' && (sideKey === 'main' || sideKey === 'back')) ||
        ['flat_all', 'truss_all', 'canopy_trim', 'ring_bowl', 'mega_cantilever'].includes(cfg.roof)
      );
      if (buildRoof) {
        const roofDepth = cfg.roof === 'mega_cantilever' ? depth * 1.2 : depth * 1.04;
        const roofThick = cfg.roof === 'mega_cantilever' ? 0.34 : 0.2;
        const roofMesh = new THREE.Mesh(new THREE.BoxGeometry(length + 0.5, roofThick, roofDepth), matRoof);
        roofMesh.position.set(0, height + 0.28, -0.18);
        roofMesh.rotation.x = 0.065;
        roofMesh.castShadow = true;
        roofMesh.receiveShadow = true;
        g.add(roofMesh);

        // 屋根上の構造トラスリブ
        const trussCount = Math.max(4, Math.floor(length / 2.8));
        for (let tr = 0; tr <= trussCount; tr++) {
          const tx = -length / 2 + (tr / trussCount) * length;
          const beam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, roofDepth + 0.12), matSteel);
          beam.position.set(tx, height + 0.44, -0.18);
          beam.rotation.x = 0.065;
          beam.castShadow = true;
          g.add(beam);
        }

        // 屋根先端のクラブカラートリム
        const trimMesh = new THREE.Mesh(new THREE.BoxGeometry(length + 0.52, 0.16, 0.22), matTrim);
        trimMesh.position.set(0, height + 0.16, -roofDepth / 2 - 0.18);
        g.add(trimMesh);

        // 屋根内蔵LEDストリップ＋光柱
        if (['roof_led', 'ring_led', 'mega_ring'].includes(cfg.floodlights)) {
          const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(length * 0.88, 0.14, 0.18), matLamp);
          ledStrip.position.set(0, height + 0.04, -roofDepth / 2 + 0.24);
          ledStrip.userData.isFloodLamp = true;
          g.add(ledStrip);
        }
      }

      root.add(g);
    };

    const mainLen = 16.6;
    const goalLen = 11.6;
    const standOffsetZ = pitchD / 2 + 1.1 + cfg.standDepth / 2;
    const standOffsetX = pitchW / 2 + 1.1 + cfg.standDepth / 2;

    if (cfg.sides.main) {
      addSideStand('main', mainLen, cfg.standDepth, cfg.standHeight, cfg.tiers, 0, standOffsetZ, 0, 'main', true);
    }
    if (cfg.sides.back) {
      addSideStand('back', mainLen, cfg.standDepth, cfg.standHeight, cfg.tiers, 0, -standOffsetZ, Math.PI, 'back', false);
    } else {
      const bank = new THREE.Mesh(
        new THREE.BoxGeometry(15.8, 0.72, 2.3),
        new THREE.MeshStandardMaterial({ color: 0x2a663c, roughness: 0.92 })
      );
      bank.position.set(0, 0.36, -(pitchD / 2 + 2.2));
      bank.receiveShadow = true;
      root.add(bank);
    }
    if (cfg.sides.left) {
      addSideStand('left', goalLen, cfg.standDepth * 0.92, cfg.standHeight * 0.94, cfg.tiers, -standOffsetX, 0, -Math.PI / 2, 'goal', false);
    }
    if (cfg.sides.right) {
      addSideStand('right', goalLen, cfg.standDepth * 0.92, cfg.standHeight * 0.94, cfg.tiers, standOffsetX, 0, Math.PI / 2, 'goal', false);
    }

    // ========================================================================
    // 4. コーナー接続・巨大アーチ・メガマスト
    // ========================================================================
    const cornerPositions = [
      [standOffsetX - 0.25, standOffsetZ - 0.25],
      [-standOffsetX + 0.25, standOffsetZ - 0.25],
      [standOffsetX - 0.25, -standOffsetZ + 0.25],
      [-standOffsetX + 0.25, -standOffsetZ + 0.25]
    ];
    if (cfg.corners === 'pillars' || cfg.corners === 'closed' || cfg.corners === 'bowl') {
      const cSize = cfg.corners === 'bowl' ? cfg.standDepth * 0.98 : cfg.standDepth * 0.84;
      const cH = cfg.standHeight * (cfg.corners === 'bowl' ? 0.99 : 0.93);
      cornerPositions.forEach(([cx, cz]) => {
        const geo = cfg.corners === 'bowl'
          ? new THREE.CylinderGeometry(cSize * 0.66, cSize * 0.74, cH, 16)
          : new THREE.BoxGeometry(cSize, cH, cSize);
        const mesh = new THREE.Mesh(geo, cfg.glassFacade ? matGlass : matWall);
        mesh.position.set(cx, cH / 2, cz);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        root.add(mesh);

        if (cfg.corners === 'bowl' || cfg.corners === 'closed') {
          const capGeo = cfg.corners === 'bowl'
            ? new THREE.CylinderGeometry(cSize * 0.78, cSize * 0.78, 0.26, 16)
            : new THREE.BoxGeometry(cSize + 0.42, 0.22, cSize + 0.42);
          const cap = new THREE.Mesh(capGeo, matRoof);
          cap.position.set(cx, cH + 0.24, cz);
          cap.castShadow = true;
          root.add(cap);
        }
      });
    }

    // スカイアーチ・ガラスドーム特有の巨大トラスアーチ
    if (cfg.arch) {
      const archGeo = new THREE.TorusGeometry(13.6, 0.45, 12, 56, Math.PI);
      const arch = new THREE.Mesh(archGeo, matSteel);
      arch.position.set(0, cfg.standHeight * 0.72, 0);
      arch.castShadow = true;
      root.add(arch);

      const archLight = new THREE.Mesh(new THREE.TorusGeometry(13.6, 0.14, 8, 56, Math.PI), matLamp);
      archLight.position.set(0, cfg.standHeight * 0.72 - 0.34, 0);
      archLight.userData.isFloodLamp = true;
      root.add(archLight);
    }

    // グランド・カテドラル用の4隅メガマスト＋テンションケーブル
    if (cfg.masts) {
      cornerPositions.forEach(([mx, mz]) => {
        const mastH = cfg.standHeight + 4.8;
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.34, mastH, 8), matSteel);
        mast.position.set(mx * 1.04, mastH / 2, mz * 1.04);
        mast.castShadow = true;
        root.add(mast);

        // ピッチ側屋根へ向かう斜張ケーブル2本
        const topPt = new THREE.Vector3(mx * 1.04, mastH - 0.4, mz * 1.04);
        const targetPts = [
          new THREE.Vector3(mx * 0.45, cfg.standHeight + 0.4, mz * 0.85),
          new THREE.Vector3(mx * 0.85, cfg.standHeight + 0.4, mz * 0.45)
        ];
        targetPts.forEach((tp) => {
          const dist = topPt.distanceTo(tp);
          const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, dist, 5), matSteel);
          cable.position.copy(topPt).add(tp).multiplyScalar(0.5);
          cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tp.clone().sub(topPt).normalize());
          root.add(cable);
        });
      });
    }

    // ========================================================================
    // 5. ナイター照明塔・ボリュメトリック風光柱（ライトコーン）＆グロースプライト
    // ========================================================================
    const addLightBeamFromTo = (originVec, targetVec, coneRadius = 3.8) => {
      const dirVec = targetVec.clone().sub(originVec);
      const len = dirVec.length();
      const coneGeo = new THREE.ConeGeometry(coneRadius, len, 18, 1, true);
      // Coneの頂点を原点(0,0,0)に、底面を -len 方向へシフト
      coneGeo.translate(0, -len / 2, 0);
      const beamMesh = new THREE.Mesh(coneGeo, matBeam);
      beamMesh.position.copy(originVec);
      beamMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dirVec.normalize());
      beamMesh.visible = isNight;
      beamMesh.userData.isLightBeam = true;
      root.add(beamMesh);
    };

    const addLampHalo = (posVec, scale = 3.2) => {
      const spMat = new THREE.SpriteMaterial({
        map: tex.glow,
        color: 0xffebb8,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const sprite = new THREE.Sprite(spMat);
      sprite.position.copy(posVec);
      sprite.scale.set(scale, scale, 1);
      sprite.visible = isNight;
      sprite.userData.isNightGlow = true;
      root.add(sprite);
    };

    if (['poles', 'towers', 'classic_towers'].includes(cfg.floodlights)) {
      const poleH = cfg.floodlights === 'classic_towers' ? 11.2 : (cfg.floodlights === 'towers' ? 8.8 : 6.8);
      const headW = cfg.floodlights === 'poles' ? 1.25 : 2.35;
      const headH = cfg.floodlights === 'poles' ? 0.6 : 1.15;
      const towerCoords = [
        [pitchW / 2 + 2.2, pitchD / 2 + 2.2],
        [-(pitchW / 2 + 2.2), pitchD / 2 + 2.2],
        [pitchW / 2 + 2.2, -(pitchD / 2 + 2.2)],
        [-(pitchW / 2 + 2.2), -(pitchD / 2 + 2.2)]
      ];
      towerCoords.forEach(([tx, tz]) => {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.28, poleH, 8), matSteel);
        pole.position.set(tx, poleH / 2, tz);
        pole.castShadow = true;
        root.add(pole);

        const headPos = new THREE.Vector3(tx, poleH, tz);
        const head = new THREE.Mesh(new THREE.BoxGeometry(headW, headH, 0.34), matLamp);
        head.position.copy(headPos);
        head.lookAt(0, 0.2, 0);
        head.userData.isFloodLamp = true;
        root.add(head);

        // ピッチ中心付近へ降り注ぐナイター光柱とハロー
        const aimPt = new THREE.Vector3(tx * 0.22, 0.15, tz * 0.22);
        addLightBeamFromTo(headPos, aimPt, cfg.floodlights === 'poles' ? 2.8 : 4.1);
        addLampHalo(headPos, cfg.floodlights === 'poles' ? 2.6 : 4.2);
      });
    } else {
      // 屋根内蔵LED型（4隅の屋根下からピッチへ光柱を落とす）
      const roofLightY = cfg.standHeight + 0.1;
      const beamOrigins = [
        [pitchW * 0.42, roofLightY, pitchD * 0.58],
        [-pitchW * 0.42, roofLightY, pitchD * 0.58],
        [pitchW * 0.42, roofLightY, -pitchD * 0.58],
        [-pitchW * 0.42, roofLightY, -pitchD * 0.58]
      ];
      beamOrigins.forEach(([bx, by, bz]) => {
        const o = new THREE.Vector3(bx, by, bz);
        const t = new THREE.Vector3(bx * 0.25, 0.15, bz * 0.2);
        addLightBeamFromTo(o, t, 3.6);
        addLampHalo(o, 2.8);
      });
    }

    // ========================================================================
    // 6. 大型スコアボード（試合グラフィック付き）
    // ========================================================================
    if (cfg.scoreboard >= 1) {
      const sbMat = new THREE.MeshStandardMaterial({
        map: tex.scoreboard,
        emissive: 0xffffff,
        emissiveMap: tex.scoreboard,
        emissiveIntensity: isNight ? 0.95 : 0.35,
        roughness: 0.3
      });
      const sbPositions = cfg.scoreboard >= 2
        ? [[-(pitchW / 2 + cfg.standDepth + 0.5), 0, -Math.PI / 2], [pitchW / 2 + cfg.standDepth + 0.5, 0, Math.PI / 2]]
        : [[0, -(pitchD / 2 + cfg.standDepth + 0.55), 0]];
      sbPositions.forEach(([sx, sz, ry]) => {
        const sbGroup = new THREE.Group();
        sbGroup.position.set(sx, cfg.standHeight + 1.35, sz);
        sbGroup.rotation.y = ry;
        const frame = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.65, 0.3), matDarkSteel);
        frame.castShadow = true;
        sbGroup.add(frame);
        const screen = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.35), sbMat);
        screen.position.z = 0.16;
        sbGroup.add(screen);
        const screenBack = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 1.35), sbMat);
        screenBack.position.z = -0.16;
        screenBack.rotation.y = Math.PI;
        sbGroup.add(screenBack);
        root.add(sbGroup);
      });
    }

    // ========================================================================
    // 7. コンコース周辺の街灯＆植栽（ジオラマ建築模型の仕上げ）
    // ========================================================================
    const lampCount = cfg.streetLamps || 8;
    const lampRadiusX = isBowl ? 21.0 : plazaW / 2 - 2.0;
    const lampRadiusZ = isBowl ? 19.2 : plazaD / 2 - 2.0;
    const lampPoolMat = new THREE.MeshBasicMaterial({
      map: tex.glow,
      color: 0xffcf70,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    for (let i = 0; i < lampCount; i++) {
      const ang = (i / lampCount) * Math.PI * 2 + 0.25;
      const lx = Math.cos(ang) * lampRadiusX;
      const lz = Math.sin(ang) * lampRadiusZ;

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, 2.2, 6), matDarkSteel);
      post.position.set(lx, 1.1, lz);
      post.castShadow = true;
      root.add(post);

      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), matStreetBulb);
      bulb.position.set(lx, 2.25, lz);
      bulb.userData.isStreetLampBulb = true;
      root.add(bulb);

      const pool = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.5), lampPoolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(lx, 0.1, lz);
      pool.visible = isNight;
      pool.userData.isNightGlow = true;
      root.add(pool);
    }

    const treeCount = cfg.trees || 0;
    if (treeCount > 0) {
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5d4431, roughness: 0.92 });
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x26623b, roughness: 0.86 });
      for (let i = 0; i < treeCount; i++) {
        const ang = (i / treeCount) * Math.PI * 2 + 0.55;
        const tx = Math.cos(ang) * (lampRadiusX - 0.8);
        const tz = Math.sin(ang) * (lampRadiusZ - 0.8);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 0.95, 6), trunkMat);
        trunk.position.set(tx, 0.48, tz);
        trunk.castShadow = true;
        root.add(trunk);

        const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.78, 0), leafMat);
        crown.position.set(tx, 1.48, tz);
        crown.scale.set(1, 1.15, 1);
        crown.castShadow = true;
        root.add(crown);
      }
    }

    // ========================================================================
    // 8. 観客ドット（InstancedMesh・1ドローコール）
    // ========================================================================
    if (crowdPoints.length > 0) {
      const crowdGeo = new THREE.BoxGeometry(0.22, 0.34, 0.22);
      const crowdMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65, metalness: 0.05 });
      const inst = new THREE.InstancedMesh(crowdGeo, crowdMat, crowdPoints.length);
      const dummy = new THREE.Object3D();
      const cPrimary = primaryColor.clone().lerp(new THREE.Color(0xffffff), 0.18);
      const cSecondary = secondaryColor.clone().lerp(new THREE.Color(0xffffff), 0.15);
      const cNeutral = new THREE.Color(0xdbe4ee);
      const cVip = new THREE.Color(0xf6d365);

      for (let i = 0; i < crowdPoints.length; i++) {
        const pt = crowdPoints[i];
        dummy.position.set(pt.x, pt.y, pt.z);
        dummy.scale.set(1, pt.isVip ? 1.1 : 0.95, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        if (pt.isVip) {
          inst.setColorAt(i, cVip);
        } else if (pt.tone === 0) {
          inst.setColorAt(i, cPrimary);
        } else if (pt.tone === 1) {
          inst.setColorAt(i, cSecondary);
        } else {
          inst.setColorAt(i, cNeutral);
        }
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.userData.crowdCount = crowdPoints.length;
      root.add(inst);
    }

    targetRadius = cfg.camDist || 38;
    camRadius = targetRadius;
    return root;
  }

  function updateCameraTransform() {
    if (!camera) return;
    const x = camRadius * Math.sin(camPhi) * Math.sin(camTheta);
    const y = camRadius * Math.cos(camPhi);
    const z = camRadius * Math.sin(camPhi) * Math.cos(camTheta);
    camera.position.set(x, y, z);
    camera.lookAt(0, 1.6, 0);
  }

  function resizeRenderer() {
    if (!renderer || !camera || !activeMountEl) return;
    const w = Math.max(160, activeMountEl.clientWidth || 480);
    const h = Math.max(90, activeMountEl.clientHeight || Math.round(w * 9 / 16));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }

  function isMountVisible() {
    if (!activeMountEl || !activeMountEl.isConnected) return false;
    if (typeof document !== 'undefined' && document.hidden) return false;
    if (activeMountEl.offsetParent === null && activeMountEl.clientWidth === 0) return false;
    return true;
  }

  function animate(ts) {
    rafId = null;
    if (!renderer || !scene || !camera) return;
    if (!isMountVisible()) {
      return;
    }
    const dt = lastFrameTs ? Math.min(0.05, (ts - lastFrameTs) / 1000) : 0.016;
    lastFrameTs = ts;

    if (!isDragging) {
      if (Math.abs(velTheta) > 0.0005) {
        camTheta += velTheta;
        velTheta *= 0.92;
      } else {
        camTheta += dt * 0.22;
      }
    }
    camRadius += (targetRadius - camRadius) * 0.12;
    updateCameraTransform();
    renderer.render(scene, camera);

    rafId = requestAnimationFrame(animate);
  }

  function startLoop() {
    if (rafId !== null) return;
    if (!renderer || !scene || !camera) return;
    lastFrameTs = 0;
    rafId = requestAnimationFrame(animate);
  }

  function stopLoop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function bindPointerControls(canvas) {
    if (!canvas || canvas._stadium3dBound) return;
    canvas._stadium3dBound = true;

    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      isDragging = true;
      dragLockedHorizontal = null;
      pointerStartX = e.clientX;
      pointerStartY = e.clientY;
      pointerLastX = e.clientX;
      pointerLastY = e.clientY;
      velTheta = 0;
      if (canvas.setPointerCapture) {
        try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!isDragging) return;
      const dx = e.clientX - pointerLastX;
      const dy = e.clientY - pointerLastY;
      if (dragLockedHorizontal === null) {
        const totalDx = Math.abs(e.clientX - pointerStartX);
        const totalDy = Math.abs(e.clientY - pointerStartY);
        if (totalDx + totalDy > 5) {
          dragLockedHorizontal = totalDx >= totalDy * 0.7;
        }
      }
      if (dragLockedHorizontal !== false) {
        camTheta -= dx * 0.0085;
        velTheta = -dx * 0.0055;
        camPhi = Math.max(0.56, Math.min(1.26, camPhi - dy * 0.004));
        updateCameraTransform();
        if (renderer && scene && camera) renderer.render(scene, camera);
      }
      pointerLastX = e.clientX;
      pointerLastY = e.clientY;
    });

    const endDrag = () => {
      isDragging = false;
      dragLockedHorizontal = null;
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      targetRadius = Math.max(20, Math.min(62, targetRadius + e.deltaY * 0.018));
    }, { passive: false });
  }

  function unmount() {
    stopLoop();
    if (resizeObserver) {
      try { resizeObserver.disconnect(); } catch (_) {}
      resizeObserver = null;
    }
    if (activeMountEl && renderer && renderer.domElement && renderer.domElement.parentNode === activeMountEl) {
      activeMountEl.removeChild(renderer.domElement);
    }
    if (activeStageEl) {
      activeStageEl.classList.remove('is-3d-active');
    }
    activeMountEl = null;
    activeStageEl = null;
    activeModelSource = null;
  }

  function mount(stageEl, options = {}) {
    if (!stageEl) return Promise.resolve(false);
    activeState = options;
    const reqId = ++mountSeq;

    if (!is3dEnabledBySettings() || viewMode === '2d') {
      unmount();
      stageEl.classList.remove('is-3d-active');
      return Promise.resolve(false);
    }

    const mountEl = stageEl.querySelector('[data-stadium-3d-mount]');
    if (!mountEl) return Promise.resolve(false);

    return ensureThreeLoaded().then((THREE) => {
      if (reqId !== mountSeq || !stageEl.isConnected || !mountEl.isConnected || !is3dEnabledBySettings() || viewMode === '2d') {
        return false;
      }

      if (!renderer) {
        try {
          renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
        } catch (err) {
          stageEl.classList.remove('is-3d-active');
          return false;
        }
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        if ('outputEncoding' in renderer && THREE.sRGBEncoding !== undefined) {
          renderer.outputEncoding = THREE.sRGBEncoding;
        }
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = timeOfDay === 'night' ? 1.15 : 1.06;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.domElement.className = 'stadium-3d-canvas';
        renderer.domElement.setAttribute('aria-label', '3Dスタジアムプレビュー（ドラッグで回転）');
        bindPointerControls(renderer.domElement);
      }

      if (!scene) {
        scene = new THREE.Scene();
      }
      if (!camera) {
        camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.5, 200);
      }

      const stadiumId = options.stadiumId || 'heritage_ground';
      const applySceneGroup = (nextGroup, sourceKind) => {
        if (stadiumGroup) {
          scene.remove(stadiumGroup);
          disposeGroup(stadiumGroup);
          stadiumGroup = null;
        }
        stadiumGroup = nextGroup;
        activeModelSource = sourceKind;
        scene.add(stadiumGroup);
        applyLightingTheme();

        activeStageEl = stageEl;
        activeMountEl = mountEl;
        if (renderer.domElement.parentNode !== mountEl) {
          mountEl.innerHTML = '';
          mountEl.appendChild(renderer.domElement);
        }
        stageEl.classList.add('is-3d-active');

        resizeRenderer();
        updateCameraTransform();
        renderer.render(scene, camera);
        startLoop();

        if (resizeObserver) {
          try { resizeObserver.disconnect(); } catch (_) {}
        }
        if (typeof ResizeObserver !== 'undefined') {
          resizeObserver = new ResizeObserver(() => resizeRenderer());
          resizeObserver.observe(mountEl);
        }
      };

      const cachedGlb = glbTemplateCache.get(stadiumId);
      if (cachedGlb && cachedGlb.status === 'ok' && cachedGlb.scene) {
        applySceneGroup(buildGlbStadiumGroup(THREE, cachedGlb.scene, options), 'glb');
        return true;
      }

      // まずプロシージャル3Dを即描画（待ち時間ゼロ）
      applySceneGroup(buildStadiumSceneGroup(THREE, options), 'procedural');

      // assets/models/stadiums/{id}.glb が配置されていれば非同期ロードして高品質モデルへ自動差し替え
      if (!cachedGlb) {
        loadGlbTemplate(THREE, stadiumId).then((loadedScene) => {
          if (!loadedScene) return;
          if (reqId !== mountSeq || !stageEl.isConnected || activeStageEl !== stageEl || !is3dEnabledBySettings() || viewMode === '2d') {
            return;
          }
          applySceneGroup(buildGlbStadiumGroup(THREE, loadedScene, options), 'glb');
        });
      }
      return true;
    }).catch(() => {
      if (stageEl) stageEl.classList.remove('is-3d-active');
      return false;
    });
  }

  function getDebugState() {
    let crowdCount = 0;
    let lightBeamCount = 0;
    let streetLampCount = 0;
    if (stadiumGroup) {
      stadiumGroup.traverse((obj) => {
        if (!obj.userData) return;
        if (typeof obj.userData.crowdCount === 'number') crowdCount += obj.userData.crowdCount;
        if (obj.userData.isLightBeam) lightBeamCount += 1;
        if (obj.userData.isStreetLampBulb) streetLampCount += 1;
      });
    }
    return {
      hasThree: typeof window !== 'undefined' && Boolean(window.THREE),
      hasRenderer: Boolean(renderer),
      hasEnvMap: Boolean(scene && scene.environment),
      shadowsEnabled: Boolean(renderer && renderer.shadowMap && renderer.shadowMap.enabled),
      toneMappingACES: Boolean(renderer && window.THREE && renderer.toneMapping === window.THREE.ACESFilmicToneMapping),
      isMounted: Boolean(activeMountEl && activeMountEl.isConnected && activeStageEl && activeStageEl.classList.contains('is-3d-active')),
      viewMode: getViewMode(),
      timeOfDay,
      stadiumId: activeState ? activeState.stadiumId : null,
      modelSource: activeModelSource,
      modelUrl: activeState && activeState.stadiumId ? getStadiumModelUrl(activeState.stadiumId) : null,
      camTheta,
      crowdCount,
      lightBeamCount,
      streetLampCount,
      supportedIds: Object.keys(STADIUM_CONFIGS)
    };
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        stopLoop();
      } else if (activeMountEl && activeMountEl.isConnected && getViewMode() === '3d') {
        startLoop();
      }
    });
  }

  return {
    STADIUM_CONFIGS,
    getStadiumModelUrl,
    clearModelCache,
    is3dEnabledBySettings,
    getViewMode,
    setViewMode,
    getTimeOfDay,
    setTimeOfDay,
    mount,
    unmount,
    getDebugState
  };
})();
