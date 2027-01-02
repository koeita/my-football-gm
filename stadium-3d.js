// ==========================================================================
// 3D スタジアム・ジオラマ ビューアー (ナイター専用 GLB PBR レンダラー)
// プレビューモード & 屋根カットアウェイ3D座席マップ対応
// (stadium-3d.js)
// ==========================================================================

const Stadium3DViewer = (() => {
  const THREE_SCRIPT_URL = 'assets/vendor/three.min.js';
  const GLTF_LOADER_SCRIPT_URL = 'assets/vendor/GLTFLoader.js';
  const GLB_MODEL_BASE_URL = 'assets/models/stadiums';
  const PLAYER_GLB_URL = 'assets/models/player/soccer_player.glb?v=20270102_2140';
  let playerGlbTemplate = null;
  let playerGlbLoadPromise = null;
  const GLB_ASSET_VERSION = '20261231-seated-sectors-v3';

  const SUPPORTED_STADIUM_IDS = [
    'community_park',
    'borough_ground',
    'county_arena',
    'heritage_ground',
    'compact_fortress',
    'modern_bowl',
    'sky_arch_dome',
    'grand_cathedral'
  ];

  // カットアウェイ（屋根・上空構造非表示）対象ノード名パターン
  const CUTAWAY_NODE_RE = /(?:^|_)(?:Roof|Roof_Outer|Roof_Skylight|RoofTruss|RoofLED|Roof_LED_Ring|Truss|Trim|OuterTrim|EntGable|Pediment|FortBeam|ExoTie|Arch_Top|Arch_BL|Arch_BR|Arch_DiagL|Arch_DiagR|Arch_Cross|Arch_CableIn|ButtressArm|ButtressHeader|WingPylonLamp|WingPylonLampFrame)(?:_|$)/i;

  let threeLoadPromise = null;
  let gltfLoaderLoadPromise = null;
  let gltfLoaderInstance = null;
  const glbTemplateCache = new Map();
  const glbInFlight = new Map();
  let mountSeq = 0;

  let renderer = null;
  let scene = null;
  let camera = null;
  let stadiumGroup = null;
  let lightingGroup = null;
  let pmremGenerator = null;
  let envMapNight = null;
  let activeTimePreset = 'day'; // 'day' | 'evening' | 'night'
  const envMapCache = { day: null, evening: null, night: null };
  const envRtCache = { day: null, evening: null, night: null };
  let rafId = null;
  let resizeObserver = null;
  let activeMountEl = null;
  let activeStageEl = null;
  let activeState = null;
  let activeMountOptions = null;
  let qualityModeOverride = null; // null | 'low' | 'standard' | 'high'
  let matchCameraModeOverride = null; // null | 'tv' | 'vip' | 'bench' | 'goal'
  let activeRendererAntialias = null;

  let viewMode = '3d'; // '3d' | '2d'
  let activeMode = 'preview'; // 'preview' | 'seatmap' | 'inauguration' | 'kickoff' | 'match'
  let cinematicStartTs = 0;
  let cinematicDurationMs = 3200;
  let cinematicBaseRadius = 38;

  // 3Dライブ試合モード状態
  let match3d = null;
  let trophyLiftRig = null;
  let matchRoofCutawayState = null;
  let activeScoreboardState = null;

  function createMatchCrowdSeatTexture(THREE, homeHex, awayHex, attendanceRatio) {
    if (typeof document === 'undefined') return null;
    const qProfile = getQualityProfile();
    const texScale = qProfile.crowdTexScale;
    const draw2dCrowd = !qProfile.render3dSeats;
    // GLB UV(1物理段=V 0..1, 1タイル=横8席)に完全一致させる (flipY=false)
    // y=0..riserY0 (uv.y 0.00..0.66): 踏み面（上=奥/背もたれ側, 下=前/段鼻）
    // y=riserY0..H (uv.y 0.66..1.00): 蹴上げコンクリート
    const W = 512;
    const H = 256;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(W * texScale);
    canvas.height = Math.round(H * texScale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    if (texScale !== 1) ctx.scale(texScale, texScale);

    const riserY0 = Math.round(H * 0.66); // 169
    const homeBase = homeHex || '#2ecc71';
    const awayBase = awayHex || '#e74c3c';
    const fillRate = Math.max(0.24, Math.min(0.96, typeof attendanceRatio === 'number' ? attendanceRatio : 0.88));

    let seed = 1337;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // 1. 蹴上げ (y=riserY0..H): コンクリート段差 + 段鼻直下の落ち影
    ctx.fillStyle = '#2b3440';
    ctx.fillRect(0, riserY0, W, H - riserY0);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.fillRect(0, riserY0, W, 12);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.fillRect(0, H - 10, W, 10);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    for (let gx = 0; gx < W; gx += 128) {
      ctx.fillRect(gx, riserY0, 2, H - riserY0);
    }

    // 2. 踏み面 (y=0..riserY0): コンクリート床 + 段鼻ハイライト + 奥影
    ctx.fillStyle = '#333d4a';
    ctx.fillRect(0, 0, W, riserY0);
    // 奥の落ち影
    ctx.fillStyle = 'rgba(0, 0, 0, 0.46)';
    ctx.fillRect(0, 0, W, 20);
    // 踏み面前端の段鼻エッジ
    ctx.fillStyle = '#5f6b7a';
    ctx.fillRect(0, riserY0 - 11, W, 11);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
    ctx.fillRect(0, riserY0 - 15, W, 4);

    // 3. 8席分の座席ベース（standard/highは3Dシート下地の自然な影・色味、lowは精密2D座席+観客）
    const seatN = 8;
    const seatW = W / seatN;
    const clothPalette = [
      homeBase, homeBase, homeBase, homeBase,
      '#e2e8f0', '#cbd5e1', '#334155', '#1e293b', '#475569', awayBase
    ];
    const hairPalette = ['#1f1a17', '#2f241d', '#4a3728', '#6b4f35', '#b5935f', '#787e85', '#151517'];
    const skinPalette = ['#f0cfb3', '#e4bc9a', '#d3a27d', '#ba8662', '#8f6041'];

    for (let si = 0; si < seatN; si++) {
      const sx = si * seatW;
      if (draw2dCrowd) {
        // low画質モード: 1段8席のくっきりしたプラスチック座席＋2D着座観客
        ctx.fillStyle = homeBase;
        ctx.fillRect(sx + 6, 20, seatW - 12, 46);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.fillRect(sx + 6, 20, seatW - 12, 9);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
        ctx.fillRect(sx + 8, 66, seatW - 16, 46);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.fillRect(sx, 16, 5, 102);
        ctx.fillRect(sx + seatW - 5, 16, 5, 102);

        if (rnd() <= fillRate) {
          const cx = sx + seatW * 0.5 + (rnd() - 0.5) * 4;
          const cloth = clothPalette[Math.floor(rnd() * clothPalette.length)];
          const skin = skinPalette[Math.floor(rnd() * skinPalette.length)];
          const hair = hairPalette[Math.floor(rnd() * hairPalette.length)];
          ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
          ctx.fillRect(cx - 21, 98, 42, 16);
          ctx.fillStyle = cloth;
          ctx.fillRect(cx - 19, 54, 38, 48);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
          ctx.fillRect(cx - 16, 56, 32, 9);
          ctx.fillStyle = skin;
          ctx.beginPath();
          ctx.arc(cx, 44, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = hair;
          ctx.beginPath();
          ctx.arc(cx, 40, 13.5, Math.PI * 1.05, Math.PI * -0.05, false);
          ctx.fill();
        }
      } else {
        // standard/highモード: 立体3D個別シートが載るため、下地は落ち着いた足元影＋座席間隔ベース
        ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
        ctx.fillRect(sx + 6, 22, seatW - 12, 94);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
        ctx.fillRect(sx + 8, 122, seatW - 16, 24);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.flipY = false;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 1);
    if (typeof tex.anisotropy === 'number') {
      tex.anisotropy = getSafeMaxAnisotropy();
    }
    if ('encoding' in tex && THREE.sRGBEncoding !== undefined) {
      tex.encoding = THREE.sRGBEncoding;
    }
    tex.userData = { isDynamicTexture: true };
    tex.needsUpdate = true;
    return tex;
  }

  // 座席マップ3D状態
  let seatZoneRegistry = {}; // { [zoneId]: { fillMats: [], edgeMats: [], meshes: [], crowdMeshes: [], totalSlots: 0, visibleSlots: 0 } }
  let seatZoneFocus = {}; // { [zoneId]: { x, y, z, radius, theta, phi } }
  let seatZoneHitMeshes = [];
  let activeSeatZoneId = null;
  let activeSeatZones = [];
  let activeOnSelectZone = null;
  let cutawayHiddenCount = 0;
  let raycaster = null;

  // 時間帯別演出状態（ライトビーム・発光グレア・スクロールLEDボード・背景街並み）
  let floodGlowTexture = null;
  let roofGlowTexture = null;
  let streetGlowTexture = null;
  let activeLedTextures = [];
  let activeLedMaterials = [];
  let activeGlareSprites = [];
  let activeBeamCount = 0;
  let activeGlareCount = 0;
  let activeLedRibbonCount = 0;
  let activeMatchCrowdGroup = null;
  let activeMatchCrowdMeta = null;
  let activeSeatSlotCount = 0;
  let activeInstancedSeatCount = 0;
  let contactShadowTexture = null;
  let cachedPitchTexture = null;
  let cachedGoalNetTexture = null;
  let cachedSkyGradientTexture = null;
  const skyDomeTextureCache = { day: null, evening: null, night: null };
  let cachedGroundTexture = null;
  let cachedRoadTexture = null;
  let cachedParkingTexture = null;
  let cachedTrainingPitchTexture = null;
  const cityFacadeTextureCache = {};
  let activeSkyDome = null;
  let activeCrowdFlagMeshes = [];
  const glbCacheOrder = []; // LRU順（古いほど先頭）

  // カメラ軌道状態
  let camTheta = Math.PI * 0.24;
  let camPhi = 0.94;
  let targetTheta = Math.PI * 0.24;
  let targetPhi = 0.94;
  let camRadius = 38;
  let targetRadius = 38;
  let camLookAtX = 0;
  let camLookAtY = 2.2;
  let camLookAtZ = 0;
  let targetLookAtX = 0;
  let targetLookAtY = 2.2;
  let targetLookAtZ = 0;
  let camFov = 35;
  let targetFov = 35;
  let velTheta = 0;
  let userManualOrbit = false;
  let manualZoomActive = false;
  let lastManualOrbitTs = 0;
  let lastTapTs = 0;
  let pinchStartDist = 0;
  let pinchStartRadius = 0;
  let isDragging = false;
  let pointerStartX = 0;
  let pointerStartY = 0;
  let pointerLastX = 0;
  let pointerLastY = 0;
  let dragLockedHorizontal = null;
  let lastFrameTs = 0;
  let lastDragRenderTs = 0;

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

  function getStadiumModelUrl(stadiumId) {
    const safeId = String(stadiumId || 'heritage_ground').replace(/[^a-z0-9_-]/gi, '');
    return `${GLB_MODEL_BASE_URL}/${safeId}.glb?v=${GLB_ASSET_VERSION}`;
  }

  function parseSafeColor(hex, fallbackHex) {
    const raw = String(hex || '').trim();
    if (/^#[0-9a-fA-F]{6}$/.test(raw) || /^#[0-9a-fA-F]{3}$/.test(raw)) {
      return raw;
    }
    return fallbackHex;
  }

  function shortestAngleDelta(from, to) {
    let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return diff;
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

  function disposeGlbScene(loadedScene) {
    if (!loadedScene) return;
    loadedScene.traverse((obj) => {
      if (obj.geometry && typeof obj.geometry.dispose === 'function') obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if (!m) return;
          if (m.map && typeof m.map.dispose === 'function') m.map.dispose();
          if (m.emissiveMap && typeof m.emissiveMap.dispose === 'function') m.emissiveMap.dispose();
          if (m.normalMap && typeof m.normalMap.dispose === 'function') m.normalMap.dispose();
          if (m.roughnessMap && typeof m.roughnessMap.dispose === 'function') m.roughnessMap.dispose();
          if (m.metalnessMap && typeof m.metalnessMap.dispose === 'function') m.metalnessMap.dispose();
          if (typeof m.dispose === 'function') m.dispose();
        });
      }
    });
  }

  function touchGlbCacheLru(stadiumId) {
    const idx = glbCacheOrder.indexOf(stadiumId);
    if (idx !== -1) glbCacheOrder.splice(idx, 1);
    glbCacheOrder.push(stadiumId);
  }

  function evictGlbCacheIfNeeded(keepId) {
    // モバイル・軽量設定は直近1スタジアムのみ保持してタブ強制リロード（OOM）を防止
    const maxEntries = getQualityProfile().maxGlbCache;
    const activeId = activeState && activeState.stadiumId;
    let guard = 0;
    while (glbCacheOrder.length > maxEntries && guard < 16) {
      guard++;
      const oldestId = glbCacheOrder.shift();
      if (!oldestId) continue;
      if (oldestId === keepId || oldestId === activeId) {
        glbCacheOrder.push(oldestId);
        if (glbCacheOrder.every((id) => id === keepId || id === activeId)) break;
        continue;
      }
      const entry = glbTemplateCache.get(oldestId);
      glbTemplateCache.delete(oldestId);
      if (entry && entry.status === 'ok' && entry.scene) {
        disposeGlbScene(entry.scene);
      }
    }
  }

  function loadGlbTemplate(THREE, stadiumId) {
    if (!stadiumId) return Promise.resolve(null);
    if (typeof window !== 'undefined' && window.location && window.location.protocol === 'file:') {
      return Promise.resolve(null);
    }
    const cached = glbTemplateCache.get(stadiumId);
    if (cached) {
      touchGlbCacheLru(stadiumId);
      return Promise.resolve(cached.status === 'ok' ? cached.scene : null);
    }
    if (glbInFlight.has(stadiumId)) {
      return glbInFlight.get(stadiumId);
    }
    if (typeof fetch !== 'function') {
      glbTemplateCache.set(stadiumId, { status: 'missing' });
      return Promise.resolve(null);
    }

    const url = getStadiumModelUrl(stadiumId);
    const fallbackIfNeeded = () => (stadiumId !== 'heritage_ground' ? loadGlbTemplate(THREE, 'heritage_ground') : Promise.resolve(null));
    const task = fetch(url, { cache: 'default' })
      .then((res) => (res && res.ok ? res.arrayBuffer() : null))
      .then((arrayBuffer) => {
        if (!arrayBuffer || arrayBuffer.byteLength < 12) {
          return fallbackIfNeeded();
        }
        return ensureGltfLoaderLoaded(THREE).then((loader) => new Promise((resolve) => {
          loader.parse(
            arrayBuffer,
            `${GLB_MODEL_BASE_URL}/`,
            (gltf) => {
              const loadedScene = gltf && (gltf.scene || (Array.isArray(gltf.scenes) && gltf.scenes[0]));
              if (!loadedScene) {
                resolve(fallbackIfNeeded());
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
                      m.envMapIntensity = Math.max(m.envMapIntensity, 1.05);
                    }
                  });
                }
              });
              glbTemplateCache.set(stadiumId, { status: 'ok', scene: loadedScene });
              touchGlbCacheLru(stadiumId);
              evictGlbCacheIfNeeded(stadiumId);
              resolve(loadedScene);
            },
            () => {
              resolve(fallbackIfNeeded());
            }
          );
        }));
      })
      .catch(() => fallbackIfNeeded())
      .finally(() => {
        glbInFlight.delete(stadiumId);
      });

    glbInFlight.set(stadiumId, task);
    return task;
  }

  function loadPlayerGlbTemplate(THREE) {
    if (playerGlbTemplate) return Promise.resolve(playerGlbTemplate);
    if (typeof window !== 'undefined' && window.location && window.location.protocol === 'file:') {
      return Promise.resolve(null);
    }
    if (playerGlbLoadPromise) return playerGlbLoadPromise;
    if (typeof fetch !== 'function') return Promise.resolve(null);

    playerGlbLoadPromise = fetch(PLAYER_GLB_URL, { cache: 'default' })
      .then((res) => (res && res.ok ? res.arrayBuffer() : null))
      .then((arrayBuffer) => {
        if (!arrayBuffer || arrayBuffer.byteLength < 12) return null;
        return ensureGltfLoaderLoaded(THREE).then((loader) => new Promise((resolve) => {
          loader.parse(
            arrayBuffer,
            'assets/models/player/',
            (gltf) => {
              const scene = gltf && (gltf.scene || (Array.isArray(gltf.scenes) && gltf.scenes[0]));
              if (!scene) {
                resolve(null);
                return;
              }
              let hasVertexColors = false;
              scene.traverse((obj) => {
                if (!obj.userData) obj.userData = {};
                obj.userData.isSharedGlbAsset = true;
                if (obj.isSkinnedMesh) {
                  obj.frustumCulled = false;
                  obj.castShadow = false;
                  obj.receiveShadow = false;
                  if (obj.geometry && obj.geometry.attributes && obj.geometry.attributes.color) {
                    hasVertexColors = true;
                  }
                  if (obj.material && obj.material.name) {
                    obj.userData.origMatName = obj.material.name;
                  }
                }
              });
              const animations = Array.isArray(gltf.animations) ? gltf.animations : [];
              const clipMap = {};
              for (let i = 0; i < animations.length; i++) {
                const c = animations[i];
                if (c && c.name) clipMap[c.name] = c;
              }
              playerGlbTemplate = { scene, animations, clipMap, hasVertexColors };
              resolve(playerGlbTemplate);
            },
            () => resolve(null)
          );
        }));
      })
      .catch(() => null);
    return playerGlbLoadPromise;
  }

  // Three.js r147 互換の軽量 SkinnedMesh 複製（SkeletonUtils.clone 相当：ジオメトリ共有＋骨格のみ独立複製）
  function cloneSkinnedPlayerGltf(THREE, templateScene) {
    const sourceLookup = new Map();
    const cloneLookup = new Map();
    const clone = templateScene.clone(true);

    const parallelTraverse = (a, b, cb) => {
      cb(a, b);
      const ac = a.children || [];
      const bc = b.children || [];
      const len = Math.min(ac.length, bc.length);
      for (let i = 0; i < len; i++) {
        parallelTraverse(ac[i], bc[i], cb);
      }
    };
    parallelTraverse(templateScene, clone, (srcNode, dstNode) => {
      sourceLookup.set(dstNode, srcNode);
      cloneLookup.set(srcNode, dstNode);
    });

    const sharedSkeletons = new Map();
    clone.traverse((node) => {
      if (!node.userData) node.userData = {};
      node.userData.isSharedGlbAsset = true;
      if (!node.isSkinnedMesh) return;
      const srcMesh = sourceLookup.get(node);
      if (!srcMesh || !srcMesh.skeleton) return;
      const srcBones = srcMesh.skeleton.bones || [];
      const skelKey = srcBones.map((b) => (b && b.name) || '').join('|');
      let skel = sharedSkeletons.get(skelKey);
      if (!skel) {
        const dstBones = new Array(srcBones.length);
        for (let i = 0; i < srcBones.length; i++) {
          dstBones[i] = cloneLookup.get(srcBones[i]) || srcBones[i];
        }
        const boneInverses = (srcMesh.skeleton.boneInverses || []).map((m) => m.clone());
        skel = new THREE.Skeleton(dstBones, boneInverses);
        sharedSkeletons.set(skelKey, skel);
      }
      node.bind(skel, srcMesh.bindMatrix ? srcMesh.bindMatrix.clone() : new THREE.Matrix4());
      node.frustumCulled = false;
      node.castShadow = false;
      node.receiveShadow = false;
      if (srcMesh.userData && srcMesh.userData.origMatName) {
        node.userData.origMatName = srcMesh.userData.origMatName;
      }
    });
    return clone;
  }

  function disposeGroup(group) {
    if (!group) return;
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
          if (m.userData && m.userData.isSharedMaterial) return;
          if (m.map && m.map.userData && (m.map.userData.isDynamicLedTexture || m.map.userData.isDynamicTexture) && typeof m.map.dispose === 'function') {
            m.map.dispose();
          }
          if (typeof m.dispose === 'function') m.dispose();
        });
      }
    });
  }

  function clearModelCache() {
    glbTemplateCache.forEach((entry) => {
      if (entry && entry.status === 'ok' && entry.scene) {
        disposeGlbScene(entry.scene);
      }
    });
    glbTemplateCache.clear();
    glbCacheOrder.length = 0;
    glbInFlight.clear();
  }

  function normalizeTimePreset(preset) {
    if (preset === 'day' || preset === 'evening' || preset === 'night') return preset;
    return 'day';
  }

  function resolveTimePresetForMount(options, mode) {
    if (options && (options.timePreset === 'day' || options.timePreset === 'evening' || options.timePreset === 'night')) {
      return options.timePreset;
    }
    if (mode === 'trophy_lift') return 'night';
    if (mode === 'inauguration') return 'evening';
    if (mode === 'match') return 'evening';
    // 施設・興行プレビュー / 座席マップは実寸感が映える明るい昼プリセットを自動適用
    return 'day';
  }

  function disposeSharedEnvAndWorldCaches() {
    ['day', 'evening', 'night'].forEach((k) => {
      if (envRtCache[k] && typeof envRtCache[k].dispose === 'function') {
        envRtCache[k].dispose();
      } else if (envMapCache[k] && typeof envMapCache[k].dispose === 'function') {
        envMapCache[k].dispose();
      }
      envRtCache[k] = null;
      envMapCache[k] = null;
      if (skyDomeTextureCache[k] && typeof skyDomeTextureCache[k].dispose === 'function') {
        skyDomeTextureCache[k].dispose();
      }
      skyDomeTextureCache[k] = null;
    });
    envMapNight = null;
    cachedSkyGradientTexture = null;
    if (cachedGroundTexture && typeof cachedGroundTexture.dispose === 'function') {
      cachedGroundTexture.dispose();
    }
    cachedGroundTexture = null;
    if (cachedRoadTexture && typeof cachedRoadTexture.dispose === 'function') {
      cachedRoadTexture.dispose();
    }
    cachedRoadTexture = null;
    if (cachedParkingTexture && typeof cachedParkingTexture.dispose === 'function') {
      cachedParkingTexture.dispose();
    }
    cachedParkingTexture = null;
    if (cachedTrainingPitchTexture && typeof cachedTrainingPitchTexture.dispose === 'function') {
      cachedTrainingPitchTexture.dispose();
    }
    cachedTrainingPitchTexture = null;
    Object.keys(cityFacadeTextureCache).forEach((k) => {
      const entry = cityFacadeTextureCache[k];
      if (entry) {
        if (entry.map && typeof entry.map.dispose === 'function') entry.map.dispose();
        if (entry.emissiveMap && typeof entry.emissiveMap.dispose === 'function') entry.emissiveMap.dispose();
      }
      delete cityFacadeTextureCache[k];
    });
    if (floodGlowTexture && typeof floodGlowTexture.dispose === 'function') floodGlowTexture.dispose();
    if (roofGlowTexture && typeof roofGlowTexture.dispose === 'function') roofGlowTexture.dispose();
    if (streetGlowTexture && typeof streetGlowTexture.dispose === 'function') streetGlowTexture.dispose();
    floodGlowTexture = null;
    roofGlowTexture = null;
    streetGlowTexture = null;
  }

  function ensureNightEnvMap(THREE, presetOverride) {
    if (!renderer) return null;
    const preset = normalizeTimePreset(presetOverride || activeTimePreset);
    if (!pmremGenerator && typeof THREE.PMREMGenerator === 'function') {
      pmremGenerator = new THREE.PMREMGenerator(renderer);
      if (typeof pmremGenerator.compileEquirectangularShader === 'function') {
        pmremGenerator.compileEquirectangularShader();
      }
    }
    if (!pmremGenerator) return null;
    if (envMapCache[preset]) {
      envMapNight = envMapCache[preset];
      return envMapCache[preset];
    }

    const envScene = new THREE.Scene();
    let bgHex = 0x162234;
    let topHex = 0x527198;
    let warmHex = 0xffdc9e;
    let coolHex = 0x3b6092;
    let groundHex = 0x20303d;

    if (preset === 'day') {
      bgHex = 0x6ba2d6;
      topHex = 0xb8d8f5;
      warmHex = 0xfff0cc;
      coolHex = 0x6ea6df;
      groundHex = 0x3b4f3e;
    } else if (preset === 'evening') {
      bgHex = 0x4b4462;
      topHex = 0x7384b6;
      warmHex = 0xf5ab62;
      coolHex = 0x4866a2;
      groundHex = 0x3d3b46;
    }

    envScene.background = new THREE.Color(bgHex);

    const topPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 16),
      new THREE.MeshBasicMaterial({ color: topHex, side: THREE.DoubleSide })
    );
    topPanel.position.set(0, 15, 0);
    topPanel.rotation.x = Math.PI / 2;
    envScene.add(topPanel);

    const groundPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(28, 28),
      new THREE.MeshBasicMaterial({ color: groundHex, side: THREE.DoubleSide })
    );
    groundPanel.position.set(0, -14, 0);
    groundPanel.rotation.x = -Math.PI / 2;
    envScene.add(groundPanel);

    const warmPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 8),
      new THREE.MeshBasicMaterial({ color: warmHex, side: THREE.DoubleSide })
    );
    warmPanel.position.set(16, preset === 'evening' ? 5 : 9, 12);
    warmPanel.lookAt(0, 0, 0);
    envScene.add(warmPanel);

    const coolPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 8),
      new THREE.MeshBasicMaterial({ color: coolHex, side: THREE.DoubleSide })
    );
    coolPanel.position.set(-16, 7, -12);
    coolPanel.lookAt(0, 0, 0);
    envScene.add(coolPanel);

    const rt = pmremGenerator.fromScene(envScene, 0.04);
    disposeGroup(envScene);
    envRtCache[preset] = rt;
    envMapCache[preset] = rt.texture;
    envMapNight = rt.texture;
    return rt.texture;
  }

  function isCompactViewport() {
    if (typeof window === 'undefined') return false;
    return (window.innerWidth || 0) < 768
      || (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches);
  }

  function normalizeMatchCameraMode(mode) {
    return (mode === 'vip' || mode === 'bench' || mode === 'goal') ? mode : 'tv';
  }

  function getMatchCameraMode() {
    if (matchCameraModeOverride) return matchCameraModeOverride;
    if (typeof appSettings !== 'undefined' && appSettings && appSettings.matchCameraMode) {
      return normalizeMatchCameraMode(appSettings.matchCameraMode);
    }
    return 'tv';
  }

  function getFixedMatchCamAnchor(mode) {
    if (!match3d || !match3d.viewAnchors) return null;
    const va = match3d.viewAnchors;
    const pSide = match3d.playerSide === 'away' ? 'away' : 'home';
    const swapped = Boolean(match3d.sidesSwapped);
    if (mode === 'vip') return va.vip;
    if (mode === 'bench') {
      return (pSide === 'away' ? (va.benchAway || va.benchHome) : (va.benchHome || va.benchAway));
    }
    if (mode === 'goal') {
      // 自チーム側のゴール裏（エンドチェンジ時は自動反転）
      const defendRight = (pSide === 'home') ? swapped : !swapped;
      return defendRight ? va.goalRight : va.goalLeft;
    }
    return null;
  }

  function setMatchCameraMode(mode, immediate = false) {
    const nextMode = normalizeMatchCameraMode(mode);
    matchCameraModeOverride = nextMode;
    userManualOrbit = false;
    manualZoomActive = false;
    velTheta = 0;
    if (match3d) {
      if (nextMode === 'tv') {
        match3d._fixedCamReady = false;
        if (immediate && match3d.bounds) {
          targetTheta = 0.0;
          camTheta = 0.0;
          targetPhi = 1.03;
          camPhi = 1.03;
          targetRadius = match3d.bounds.baseRadius * 1.08;
          camRadius = targetRadius;
          targetLookAtX = 0;
          camLookAtX = 0;
          targetLookAtY = match3d.bounds.y + 0.42;
          camLookAtY = targetLookAtY;
          targetLookAtZ = 0;
          camLookAtZ = 0;
          targetFov = 41.0;
          camFov = 41.0;
        }
      } else {
        const anchor = getFixedMatchCamAnchor(nextMode);
        if (anchor && (immediate || !match3d._fixedCamReady)) {
          match3d._fixedCamX = anchor.x;
          match3d._fixedCamY = anchor.y;
          match3d._fixedCamZ = anchor.z;
          match3d._fixedCamReady = true;
          if (immediate && match3d.bounds) {
            targetLookAtX = 0;
            camLookAtX = 0;
            targetLookAtY = match3d.bounds.y + 0.28;
            camLookAtY = targetLookAtY;
            targetLookAtZ = 0;
            camLookAtZ = 0;
          }
        }
      }
      if (camera && renderer && scene) {
        applyMatchRoofVisibility(false);
        updateCameraTransform();
        renderer.render(scene, camera);
      }
    }
    return nextMode;
  }

  function computeMatchViewAnchors(bounds, standBox, hasStand, dugoutBoxes, clubhouseBox, hasClubhouse) {
    const spanX = Math.max(4.0, bounds.maxX - bounds.minX);
    const spanZ = Math.max(3.0, bounds.maxZ - bounds.minZ);
    const py = bounds.y;
    const standTopY = hasStand ? Math.max(py + 2.4, standBox.max.y) : (py + spanZ * 0.45);
    const standMaxZ = hasStand ? Math.max(bounds.maxZ + 2.4, standBox.max.z) : (bounds.maxZ + 3.8);
    const standHeight = Math.max(2.0, standTopY - py);

    // 0. TV画面（メインスタンド正面中央固定・広角パース＋少し低めの仰角で奥スタンドと空を取り込む）
    const tvR = bounds.baseRadius * 1.08;
    const tvPhi = 1.03;
    const tv = {
      x: 0,
      y: py + 0.42 + tvR * Math.cos(tvPhi),
      z: tvR * Math.sin(tvPhi)
    };

    // 1. VIP席（community_park で Clubhouse があればその前面寄り、他7種はメインスタンド中央上段）
    let vip;
    if (hasClubhouse) {
      const cCenter = {
        x: (clubhouseBox.min.x + clubhouseBox.max.x) * 0.5,
        z: (clubhouseBox.min.z + clubhouseBox.max.z) * 0.5
      };
      const chZ = cCenter.z < 0
        ? Math.min(bounds.minZ - 1.2, clubhouseBox.max.z + 0.45)
        : Math.max(bounds.maxZ + 1.2, clubhouseBox.min.z - 0.45);
      const chX = Math.max(-spanX * 0.34, Math.min(spanX * 0.34, cCenter.x));
      const chY = Math.max(py + 2.6, Math.min(py + 5.2, clubhouseBox.max.y + 0.25));
      vip = { x: chX, y: chY, z: chZ };
    } else {
      const depthZ = Math.max(2.9, Math.min(5.8, (standMaxZ - bounds.maxZ) * 0.68));
      vip = {
        x: 0,
        y: Math.max(py + 3.6, Math.min(py + 6.2, py + standHeight * 0.68)),
        z: bounds.maxZ + depthZ
      };
    }

    // 2. ベンチ裏（全8スタジアムの Dugout 実測＋フォールバック）
    const makeBenchFromBox = (box, fallbackX) => {
      if (box) {
        const cx = (box.min.x + box.max.x) * 0.5;
        const cz = (box.min.z + box.max.z) * 0.5;
        const isMainSide = cz >= 0;
        const zOff = isMainSide
          ? Math.max(bounds.maxZ + 1.15, box.max.z + 0.58)
          : Math.min(bounds.minZ - 1.15, box.min.z - 0.58);
        return {
          x: cx,
          y: Math.max(py + 1.45, Math.min(py + 2.35, box.max.y + 0.85)),
          z: zOff
        };
      }
      return {
        x: fallbackX,
        y: py + 1.65,
        z: bounds.maxZ + 1.35
      };
    };
    const sortedDugouts = (dugoutBoxes || []).slice().sort((a, b) => ((a.min.x + a.max.x) * 0.5) - ((b.min.x + b.max.x) * 0.5));
    const leftDugout = sortedDugouts.length > 0 ? sortedDugouts[0] : null;
    const rightDugout = sortedDugouts.length > 1 ? sortedDugouts[sortedDugouts.length - 1] : leftDugout;
    const benchHome = makeBenchFromBox(leftDugout, -spanX * 0.16);
    const benchAway = makeBenchFromBox(rightDugout, spanX * 0.16);

    // 3. ゴール裏（実測ネット背面よりさらに後ろ・クロスバー上の安全視点）
    const leftBackX = typeof bounds.leftNetBackX === 'number' ? bounds.leftNetBackX : (bounds.minX - 0.8);
    const rightBackX = typeof bounds.rightNetBackX === 'number' ? bounds.rightNetBackX : (bounds.maxX + 0.8);
    const goalY = Math.max(py + 2.65, Math.min(py + 3.45, py + spanZ * 0.34));
    const goalLeft = { x: leftBackX - 1.85, y: goalY, z: 0 };
    const goalRight = { x: rightBackX + 1.85, y: goalY, z: 0 };

    return { tv, vip, benchHome, benchAway, goalLeft, goalRight };
  }

  function normalizeQualityMode(mode) {
    return (mode === 'low' || mode === 'standard' || mode === 'high') ? mode : 'high';
  }

  function getQualityMode() {
    if (qualityModeOverride) return qualityModeOverride;
    if (typeof appSettings !== 'undefined' && appSettings && appSettings.stadium3dQuality) {
      return normalizeQualityMode(appSettings.stadium3dQuality);
    }
    return 'high';
  }

  function getQualityProfile() {
    const mode = getQualityMode();
    const compact = isCompactViewport();
    const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) ? window.devicePixelRatio : 1;
    if (mode === 'low') {
      return {
        mode: 'low',
        pixelRatio: 1.0,
        antialias: false,
        powerPreference: 'default',
        shadowSize: 512,
        shadowRadius: 1.0,
        maxAnisotropy: 1,
        pitchW: 1024,
        pitchH: 712,
        ledW: 1024,
        ledH: 64,
        ledShadowBlur: false,
        crowdTexScale: 1,
        kitTexScale: 1,
        crowdStep: 0.44,
        crowdRings: 6,
        crowdLowGeo: true,
        render3dSeats: false,
        seatPitch: 0.215,
        seatDetailGeo: false,
        beamSegs: 8,
        skipBeamsInMatch: true,
        alphaTest: 0,
        pillarCastShadow: false,
        minFrameGap: 45,
        maxGlbCache: 1
      };
    }
    if (mode === 'high') {
      return {
        mode: 'high',
        pixelRatio: compact ? Math.min(dpr, 1.5) : Math.min(dpr, 2.0),
        antialias: true,
        powerPreference: 'high-performance',
        shadowSize: compact ? 1024 : 2048,
        shadowRadius: 2.0,
        maxAnisotropy: 4,
        pitchW: compact ? 1536 : 2048,
        pitchH: compact ? 1068 : 1424,
        ledW: 1536,
        ledH: 96,
        ledShadowBlur: true,
        crowdTexScale: compact ? 1 : 2,
        kitTexScale: 2,
        crowdStep: compact ? 0.34 : 0.30,
        crowdRings: 9,
        crowdLowGeo: false,
        render3dSeats: true,
        seatPitch: compact ? 0.170 : 0.146,
        seatDetailGeo: true,
        beamSegs: 14,
        skipBeamsInMatch: false,
        alphaTest: compact ? 0 : 0.08,
        pillarCastShadow: true,
        minFrameGap: compact ? 25 : 16,
        maxGlbCache: compact ? 1 : 3
      };
    }
    // standard: 従来の自動最適化と同一の安全基準
    return {
      mode: 'standard',
      pixelRatio: compact ? 1.0 : Math.min(dpr, 1.25),
      antialias: !compact,
      powerPreference: compact ? 'default' : 'high-performance',
      shadowSize: compact ? 512 : 1024,
      shadowRadius: compact ? 1.0 : 2.0,
      maxAnisotropy: compact ? 2 : 4,
      pitchW: compact ? 1024 : 1536,
      pitchH: compact ? 712 : 1068,
      ledW: compact ? 1024 : 1536,
      ledH: compact ? 64 : 96,
      ledShadowBlur: !compact,
      crowdTexScale: 1,
      kitTexScale: 1,
      crowdStep: compact ? 0.38 : 0.32,
      crowdRings: compact ? 7 : 9,
      crowdLowGeo: compact,
      render3dSeats: true,
      seatPitch: compact ? 0.188 : 0.162,
      seatDetailGeo: !compact,
      beamSegs: compact ? 10 : 12,
      skipBeamsInMatch: compact,
      alphaTest: compact ? 0 : 0.08,
      pillarCastShadow: !compact,
      minFrameGap: compact ? 40 : 33,
      maxGlbCache: compact ? 1 : 3
    };
  }

  function clearQualityDependentCaches() {
    if (cachedPitchTexture && typeof cachedPitchTexture.dispose === 'function') {
      cachedPitchTexture.dispose();
    }
    cachedPitchTexture = null;
    if (cachedGoalNetTexture && typeof cachedGoalNetTexture.dispose === 'function') {
      cachedGoalNetTexture.dispose();
    }
    cachedGoalNetTexture = null;
  }

  function resetRendererForRecreate() {
    stopLoop();
    if (scene && stadiumGroup) {
      scene.remove(stadiumGroup);
      disposeGroup(stadiumGroup);
      stadiumGroup = null;
    }
    if (scene && lightingGroup) {
      scene.remove(lightingGroup);
      disposeGroup(lightingGroup);
      lightingGroup = null;
      activeSkyDome = null;
    }
    disposeSharedEnvAndWorldCaches();
    if (pmremGenerator && typeof pmremGenerator.dispose === 'function') {
      pmremGenerator.dispose();
    }
    pmremGenerator = null;
    if (scene) {
      scene.environment = null;
    }
    if (renderer) {
      if (renderer.domElement && renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
      if (typeof renderer.dispose === 'function') {
        renderer.dispose();
      }
      renderer = null;
    }
    activeRendererAntialias = null;
  }

  function setQualityMode(mode) {
    const nextMode = normalizeQualityMode(mode);
    const prevMode = getQualityMode();
    qualityModeOverride = nextMode;
    clearQualityDependentCaches();
    evictGlbCacheIfNeeded(activeState && activeState.stadiumId);

    const profile = getQualityProfile();
    if (!renderer) return nextMode;

    const isMounted = Boolean(activeMountEl && activeMountEl.isConnected && activeStageEl && activeStageEl.isConnected);
    // 試合中は選手リグや進行状態を失わないよう軽量な即時反映に留める（AA・観客密度等は次回反映）
    if (activeMode === 'match') {
      renderer.setPixelRatio(profile.pixelRatio);
      resizeRenderer();
      if (stadiumGroup && window.THREE) {
        applyEnhancedPitchSurface(window.THREE, stadiumGroup, stadiumGroup);
      }
      applyNightLighting();
      if (scene && camera) renderer.render(scene, camera);
      return nextMode;
    }

    const needsRecreate = (activeRendererAntialias !== null && activeRendererAntialias !== profile.antialias);
    if (needsRecreate) {
      const savedStage = activeStageEl;
      const savedOpts = activeMountOptions ? { ...activeMountOptions } : null;
      resetRendererForRecreate();
      if (isMounted && savedStage && savedOpts && is3dEnabledBySettings() && getViewMode() === '3d') {
        mount(savedStage, savedOpts);
      }
      return nextMode;
    }

    renderer.setPixelRatio(profile.pixelRatio);
    resizeRenderer();
    if (isMounted && activeStageEl && activeMountOptions && prevMode !== nextMode && is3dEnabledBySettings() && getViewMode() === '3d') {
      mount(activeStageEl, { ...activeMountOptions });
    } else if (isMounted) {
      applyNightLighting();
      if (scene && camera) renderer.render(scene, camera);
    }
    return nextMode;
  }

  function getSafeMaxAnisotropy() {
    if (!renderer || !renderer.capabilities || typeof renderer.capabilities.getMaxAnisotropy !== 'function') {
      return 1;
    }
    try {
      const maxAniso = renderer.capabilities.getMaxAnisotropy() || 1;
      const cap = getQualityProfile().maxAnisotropy;
      return Math.max(1, Math.min(cap, maxAniso));
    } catch (_) {
      return 1;
    }
  }

  function ensureContactShadowTexture(THREE) {
    if (contactShadowTexture) return contactShadowTexture;
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0.0, 'rgba(0, 0, 0, 0.58)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
    grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    contactShadowTexture = tex;
    return tex;
  }

  // --------------------------------------------------------------------------
  // 共通ヘルパー：試合観戦・トロフィーリフト共用ユニフォーム柄＆ミニチュア選手リグ
  // --------------------------------------------------------------------------
  function isLightHexColor(hex) {
    const clean = String(hex || '').replace('#', '');
    if (clean.length !== 6) return false;
    const r = parseInt(clean.slice(0, 2), 16) || 0;
    const g = parseInt(clean.slice(2, 4), 16) || 0;
    const b = parseInt(clean.slice(4, 6), 16) || 0;
    return (0.299 * r + 0.587 * g + 0.114 * b) >= 162;
  }

  // 左胸用ミニクラブエンブレム描画（512px高精細ユニフォームCanvas上でシャープに描画）
  function drawClubEmblemMini3d(ctx, emblem, cx, cy, r, fallbackPri, fallbackSec, fallbackAcc) {
    const emb = (emblem && typeof emblem === 'object') ? emblem : {};
    const shape = String(emb.shape || 'shield').toLowerCase();
    const pri = parseSafeColor(emb.primaryColor, fallbackPri || '#1e3a8a');
    const sec = parseSafeColor(emb.secondaryColor, fallbackSec || '#ffffff');
    const acc = parseSafeColor(emb.accentColor, fallbackAcc || '#f5c542');
    const pat = String(emb.pattern || 'split-vertical').toLowerCase();
    const code = String(emb.code || '').trim().toUpperCase().slice(0, 3);

    const traceShape = (rad) => {
      ctx.beginPath();
      if (shape === 'circle' || shape === 'laurel-circle' || shape === 'star-wreath') {
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
      } else if (shape === 'oval') {
        ctx.ellipse(0, 0, rad * 0.84, rad * 1.06, 0, 0, Math.PI * 2);
      } else if (shape === 'diamond') {
        ctx.moveTo(0, -rad * 1.08);
        ctx.lineTo(rad * 0.92, 0);
        ctx.lineTo(0, rad * 1.08);
        ctx.lineTo(-rad * 0.92, 0);
        ctx.closePath();
      } else if (shape === 'hexagon' || shape === 'octagon') {
        const sides = shape === 'octagon' ? 8 : 6;
        for (let k = 0; k < sides; k++) {
          const a = -Math.PI / 2 + (k / sides) * Math.PI * 2;
          const px = Math.cos(a) * rad * 0.96;
          const py = Math.sin(a) * rad * 1.02;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      } else {
        // クラシック盾・クレスト系
        ctx.moveTo(-rad * 0.86, -rad * 0.90);
        ctx.quadraticCurveTo(0, -rad * 1.05, rad * 0.86, -rad * 0.90);
        ctx.lineTo(rad * 0.86, rad * 0.08);
        ctx.quadraticCurveTo(rad * 0.72, rad * 0.76, 0, rad * 1.06);
        ctx.quadraticCurveTo(-rad * 0.72, rad * 0.76, -rad * 0.86, rad * 0.08);
        ctx.closePath();
      }
    };

    ctx.save();
    ctx.translate(cx, cy);

    // ベース形状＆クリップ内にエンブレム柄を描画
    traceShape(r);
    ctx.fillStyle = pri;
    ctx.fill();
    ctx.save();
    ctx.clip();

    if (pat === 'stripes-vertical' || pat === 'pinstripes' || pat === 'royal-stripes') {
      ctx.fillStyle = sec;
      const w = r * 0.34;
      ctx.fillRect(-r * 0.62, -r * 1.2, w, r * 2.4);
      ctx.fillRect(r * 0.28, -r * 1.2, w, r * 2.4);
    } else if (pat === 'stripes-horizontal' || pat === 'hoops') {
      ctx.fillStyle = sec;
      ctx.fillRect(-r * 1.2, -r * 0.56, r * 2.4, r * 0.36);
      ctx.fillRect(-r * 1.2, r * 0.16, r * 2.4, r * 0.36);
    } else if (pat === 'split-vertical') {
      ctx.fillStyle = sec;
      ctx.fillRect(0, -r * 1.2, r * 1.2, r * 2.4);
    } else if (pat === 'halves-horizontal') {
      ctx.fillStyle = sec;
      ctx.fillRect(-r * 1.2, 0, r * 2.4, r * 1.2);
    } else if (pat === 'quarters' || pat === 'checkers') {
      ctx.fillStyle = sec;
      ctx.fillRect(0, -r * 1.2, r * 1.2, r * 1.2);
      ctx.fillRect(-r * 1.2, 0, r * 1.2, r * 1.2);
    } else if (pat === 'sash-diagonal') {
      ctx.fillStyle = sec;
      ctx.beginPath();
      ctx.moveTo(-r * 1.1, -r * 0.8);
      ctx.lineTo(-r * 0.4, -r * 1.1);
      ctx.lineTo(r * 1.1, r * 0.7);
      ctx.lineTo(r * 0.4, r * 1.1);
      ctx.closePath();
      ctx.fill();
    } else if (pat === 'cross' || pat === 'saltire') {
      ctx.fillStyle = sec;
      ctx.fillRect(-r * 0.22, -r * 1.2, r * 0.44, r * 2.4);
      ctx.fillRect(-r * 1.2, -r * 0.22, r * 2.4, r * 0.44);
    } else if (pat === 'chevron' || pat === 'double-chevron') {
      ctx.strokeStyle = sec;
      ctx.lineWidth = r * 0.34;
      ctx.beginPath();
      ctx.moveTo(-r, -r * 0.2);
      ctx.lineTo(0, r * 0.45);
      ctx.lineTo(r, -r * 0.2);
      ctx.stroke();
    } else if (pat === 'center-band') {
      ctx.fillStyle = sec;
      ctx.fillRect(-r * 0.32, -r * 1.2, r * 0.64, r * 2.4);
    } else {
      // ソリッド系でも映える小さな斜めグロスハイライト
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.moveTo(-r, -r);
      ctx.lineTo(r * 0.35, -r);
      ctx.lineTo(-r, r * 0.45);
      ctx.closePath();
      ctx.fill();
    }

    // 中央帯＆シンボル（星／クラブ略称）
    ctx.fillStyle = 'rgba(10,16,28,0.66)';
    ctx.fillRect(-r * 0.96, -r * 0.28, r * 1.92, r * 0.54);
    ctx.fillStyle = acc;
    ctx.fillRect(-r * 0.96, -r * 0.31, r * 1.92, r * 0.08);
    ctx.fillRect(-r * 0.96, r * 0.24, r * 1.92, r * 0.08);

    if (code) {
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${(r * 0.44).toFixed(2)}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(code, 0, 0.02 * r, r * 1.48);
    } else {
      ctx.fillStyle = acc;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }

    // 上部ミニスター（クラウン・栄誉アクセント）
    ctx.fillStyle = acc;
    ctx.beginPath();
    ctx.arc(0, -r * 0.58, r * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 立体感のある外枠縁取り（暗いベースと同化しない二重縁）
    traceShape(r);
    ctx.strokeStyle = 'rgba(12,18,28,0.55)';
    ctx.lineWidth = Math.max(0.9, r * 0.22);
    ctx.stroke();
    ctx.strokeStyle = acc;
    ctx.lineWidth = Math.max(0.55, r * 0.12);
    ctx.stroke();
    ctx.restore();
  }

  // 高精細（standard/high: 512x512, low: 256x256）CanvasTexture で全柄＋襟＋裾パイピング＋左胸クラブエンブレムを描画
  function createKitPatternTexture3d(THREE, kitSpec, baseHex, secHex, accHex, opts = {}) {
    if (typeof document === 'undefined') return null;
    const pattern = String((kitSpec && kitSpec.pattern) || 'solid').toLowerCase();
    const collarStyle = String((kitSpec && kitSpec.collar) || 'crew').toLowerCase();
    const W = 128;
    const H = 128;
    const HW = 64; // 半周（正面 -32..+32 / 背面 -32..+32）
    const qMode = getQualityProfile().mode;
    const kitScale = (qMode === 'low') ? 2 : 4; // low: 256x256, standard/high: 512x512
    const cv = document.createElement('canvas');
    cv.width = W * kitScale;
    cv.height = H * kitScale;
    const ctx = cv.getContext('2d');
    if (!ctx) return null;
    ctx.scale(kitScale, kitScale);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, W, H);

    // GLB(flipY=false)・Cylinder(flipY=true)ともに u=0(x=0/128) が正面中央(+Z)、u=0.5(x=64) が背面中央(-Z)、y=0 が襟・y=128 が裾
    const drawCenteredAt = (cx, mirrorX = false) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(cx - HW / 2, 0, HW, H);
      ctx.clip();
      ctx.translate(cx, 0);
      if (mirrorX) ctx.scale(-1, 1);

      if (pattern === 'stripes-vertical' || pattern === 'stripes') {
        ctx.fillStyle = secHex;
        [-25, -4, 17].forEach(x => ctx.fillRect(x, 0, 8, H));
      } else if (pattern === 'pinstripes') {
        ctx.fillStyle = secHex;
        [-24, -12, 0, 12, 24].forEach(x => ctx.fillRect(x - 1, 0, 2, H));
      } else if (pattern === 'hoops' || pattern === 'stripes-horizontal') {
        ctx.fillStyle = secHex;
        [14, 42, 70, 98].forEach(y => ctx.fillRect(-HW / 2, y, HW, 12));
      } else if (pattern === 'split-vertical') {
        ctx.fillStyle = secHex;
        ctx.fillRect(0, 0, HW / 2, H);
      } else if (pattern === 'halves-horizontal') {
        ctx.fillStyle = secHex;
        ctx.fillRect(-HW / 2, H / 2, HW, H / 2);
        ctx.fillStyle = accHex;
        ctx.fillRect(-HW / 2, H / 2 - 2, HW, 4);
      } else if (pattern === 'quarters') {
        ctx.fillStyle = secHex;
        ctx.fillRect(0, 0, HW / 2, H / 2);
        ctx.fillRect(-HW / 2, H / 2, HW / 2, H / 2);
      } else if (pattern === 'sash-diagonal') {
        ctx.fillStyle = secHex;
        ctx.beginPath();
        ctx.moveTo(-26, 0); ctx.lineTo(-8, 0); ctx.lineTo(26, H); ctx.lineTo(8, H);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = accHex; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(-26, 0); ctx.lineTo(8, H); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(26, H); ctx.stroke();
      } else if (pattern === 'diagonal-stripes') {
        ctx.fillStyle = secHex;
        ctx.translate(0, H / 2);
        ctx.rotate(-0.55);
        for (let y = -96; y <= 96; y += 28) ctx.fillRect(-80, y, 160, 10);
      } else if (pattern === 'cross') {
        ctx.fillStyle = secHex;
        ctx.fillRect(-7, 0, 14, H);
        ctx.fillRect(-HW / 2, 40, HW, 14);
        ctx.fillStyle = accHex;
        ctx.fillRect(-1.75, 0, 3.5, H);
        ctx.fillRect(-HW / 2, 45.25, HW, 3.5);
      } else if (pattern === 'center-band') {
        ctx.fillStyle = secHex;
        ctx.fillRect(-10, 0, 20, H);
        ctx.fillStyle = accHex;
        ctx.fillRect(-14.5, 0, 3, H);
        ctx.fillRect(11.5, 0, 3, H);
      } else if (pattern === 'chest-band') {
        ctx.fillStyle = secHex;
        ctx.fillRect(-HW / 2, 42, HW, 20);
        ctx.fillStyle = accHex;
        ctx.fillRect(-HW / 2, 38.5, HW, 3);
        ctx.fillRect(-HW / 2, 62.5, HW, 3);
      } else if (pattern === 'chevron') {
        ctx.fillStyle = secHex;
        ctx.beginPath();
        ctx.moveTo(-HW / 2, 26); ctx.lineTo(0, 52); ctx.lineTo(HW / 2, 26);
        ctx.lineTo(HW / 2, 42); ctx.lineTo(0, 68); ctx.lineTo(-HW / 2, 42);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = accHex; ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-HW / 2, 47); ctx.lineTo(0, 73); ctx.lineTo(HW / 2, 47);
        ctx.stroke();
      } else if (pattern === 'checkers') {
        ctx.fillStyle = secHex;
        const sq = 16;
        for (let r = 0; r < H / sq; r++) {
          for (let c = 0; c < 4; c++) {
            if ((r + c) % 2 === 1) ctx.fillRect(-HW / 2 + c * sq, r * sq, sq, sq);
          }
        }
      } else if (pattern === 'diamond' || pattern === 'argyle') {
        ctx.fillStyle = secHex;
        const step = 18;
        for (let r = 0; r < 8; r++) {
          for (let c = -2; c <= 2; c++) {
            const dx = c * step + ((r % 2) * step * 0.5);
            const dy = r * step;
            ctx.beginPath();
            ctx.moveTo(dx, dy - 7); ctx.lineTo(dx + 7, dy);
            ctx.lineTo(dx, dy + 7); ctx.lineTo(dx - 7, dy);
            ctx.closePath(); ctx.fill();
          }
        }
      } else if (pattern === 'gradient' || pattern === 'fade') {
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0.0, baseHex);
        g.addColorStop(0.55, baseHex);
        g.addColorStop(1.0, secHex);
        ctx.fillStyle = g;
        ctx.fillRect(-HW / 2, 0, HW, H);
      } else if (pattern === 'ring') {
        ctx.fillStyle = secHex;
        ctx.fillRect(-HW / 2, 4, HW, 5);
        ctx.fillRect(-HW / 2, 108, HW, 9);
        ctx.fillStyle = accHex;
        ctx.fillRect(-HW / 2, 101, HW, 3.5);
      } else {
        // solid / sleeve-split にも控えめな立体ジャカード調シェーディングを入れて高級感を出す
        const subGrad = ctx.createLinearGradient(0, 0, 0, H);
        subGrad.addColorStop(0.0, 'rgba(255,255,255,0.06)');
        subGrad.addColorStop(0.5, 'rgba(255,255,255,0.0)');
        subGrad.addColorStop(1.0, 'rgba(0,0,0,0.08)');
        ctx.fillStyle = subGrad;
        ctx.fillRect(-HW / 2, 0, HW, H);
      }
      ctx.restore();
    };

    const isAsymSplit = pattern === 'split-vertical' || pattern === 'quarters' || pattern === 'sash-diagonal';
    drawCenteredAt(0, false);
    drawCenteredAt(W, false);
    drawCenteredAt(W / 2, isAsymSplit);

    // サイドメッシュパネル（脇腹 u=0.25 / u=0.75 に立体切替ライン）
    const isBaseLight = isLightHexColor(baseHex);
    const seamTint = isBaseLight ? 'rgba(15,23,42,0.11)' : 'rgba(255,255,255,0.10)';
    [32, 96].forEach((sx) => {
      ctx.fillStyle = seamTint;
      ctx.fillRect(sx - 3.6, 22, 7.2, H - 30);
      ctx.fillStyle = accHex;
      ctx.globalAlpha = 0.52;
      ctx.fillRect(sx - 0.85, 24, 1.7, H - 32);
      ctx.globalAlpha = 1.0;
    });

    // 裾パイピング＆ダブルステッチ（全ユニフォーム共通で下端を引き締める）
    ctx.fillStyle = secHex;
    ctx.fillRect(0, H - 6.5, W, 6.5);
    ctx.fillStyle = accHex;
    ctx.fillRect(0, H - 8.2, W, 1.8);
    ctx.fillStyle = isBaseLight ? 'rgba(15,23,42,0.16)' : 'rgba(255,255,255,0.16)';
    ctx.fillRect(0, H - 10.0, W, 0.9);

    // 襟元の精密ディテール（Vネック / 襟付きポロ / 丸首クルー）正面(cx=0,128) & 背面(cx=64)
    const drawCollarAtFront = (cx) => {
      ctx.save();
      ctx.translate(cx, 0);
      if (collarStyle === 'vneck' || collarStyle === 'v-neck') {
        ctx.fillStyle = secHex;
        ctx.beginPath();
        ctx.moveTo(-15, 0); ctx.lineTo(15, 0);
        ctx.lineTo(0, 17.5);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = accHex;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-13.5, 1.5); ctx.lineTo(0, 16.0); ctx.lineTo(13.5, 1.5);
        ctx.stroke();
        // 内側Vシャープライン
        ctx.fillStyle = baseHex;
        ctx.beginPath();
        ctx.moveTo(-9.5, 0); ctx.lineTo(9.5, 0);
        ctx.lineTo(0, 11.2);
        ctx.closePath(); ctx.fill();
      } else if (collarStyle === 'polo' || collarStyle === 'collared') {
        // 襟付きポロ：折り返し襟ウィング＋前立てボタン
        ctx.fillStyle = secHex;
        ctx.fillRect(-16, 0, 32, 6.5);
        ctx.beginPath();
        ctx.moveTo(-15, 4); ctx.lineTo(-2, 13.5); ctx.lineTo(-2, 5); ctx.closePath(); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(15, 4); ctx.lineTo(2, 13.5); ctx.lineTo(2, 5); ctx.closePath(); ctx.fill();
        ctx.fillStyle = accHex;
        ctx.fillRect(-16, 5.2, 32, 1.4);
        // プラケット＆ボタン2点
        ctx.fillStyle = secHex;
        ctx.fillRect(-2.3, 6.0, 4.6, 15.5);
        ctx.strokeStyle = isBaseLight ? 'rgba(15,23,42,0.28)' : 'rgba(255,255,255,0.30)';
        ctx.lineWidth = 0.7;
        ctx.strokeRect(-2.3, 6.0, 4.6, 15.5);
        ctx.fillStyle = isBaseLight ? '#334155' : '#f8fafc';
        ctx.beginPath(); ctx.arc(0, 11.5, 1.05, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(0, 17.0, 1.05, 0, Math.PI * 2); ctx.fill();
      } else {
        // クルーネック：リブ二重縁＋アクセント細線
        ctx.fillStyle = secHex;
        ctx.beginPath();
        ctx.moveTo(-16, 0); ctx.lineTo(16, 0);
        ctx.quadraticCurveTo(0, 12.0, -16, 0);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = accHex;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-14.5, 1.2);
        ctx.quadraticCurveTo(0, 10.6, 14.5, 1.2);
        ctx.stroke();
      }
      ctx.restore();
    };
    drawCollarAtFront(0);
    drawCollarAtFront(W);
    // 背面ネックライン縁取り
    ctx.fillStyle = secHex;
    ctx.fillRect(W / 2 - 15, 0, 30, 5.2);
    ctx.fillStyle = accHex;
    ctx.fillRect(W / 2 - 15, 4.6, 30, 1.4);

    // 左胸のクラブエンブレム（GLB UV: +X = 選手左胸 → u ≈ 0.095 → x ≈ +12.2）
    if (!opts.skipEmblem) {
      drawClubEmblemMini3d(ctx, opts.emblem, 12.4, 34.0, 6.6, baseHex, secHex, accHex);
    }

    // 右胸のメーカーシンボル（u ≈ 0.90 → x ≈ 115.6、控えめなスポーティマーク）
    const makerInk = isBaseLight ? 'rgba(15,23,42,0.82)' : 'rgba(255,255,255,0.88)';
    ctx.save();
    ctx.translate(W - 12.6, 33.6);
    ctx.fillStyle = makerInk;
    ctx.beginPath();
    ctx.moveTo(-4.2, 1.8);
    ctx.lineTo(-1.0, -2.4);
    ctx.lineTo(1.2, 0.2);
    ctx.lineTo(4.4, -2.8);
    ctx.lineTo(1.4, 2.4);
    ctx.lineTo(-0.9, -0.1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    const tex = new THREE.CanvasTexture(cv);
    tex.userData = { isDynamicTexture: true };
    if (opts && opts.flipY === false) tex.flipY = false;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    if (THREE.RepeatWrapping) tex.wrapS = THREE.RepeatWrapping;
    if (THREE.ClampToEdgeWrapping) tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = getSafeMaxAnisotropy();
    tex.needsUpdate = true;
    return tex;
  }

  // ショーツ用高精細ディテールテクスチャ（サイド2本ライン＋裾パイピング）
  function createShortsTexture3d(THREE, shortsHex, secHex, accHex, opts = {}) {
    if (typeof document === 'undefined') return null;
    const S = (getQualityProfile().mode === 'low') ? 128 : 256;
    const cv = document.createElement('canvas');
    cv.width = S; cv.height = S;
    const ctx = cv.getContext('2d');
    if (!ctx) return null;
    const k = S / 128;
    ctx.scale(k, k);

    ctx.fillStyle = shortsHex;
    ctx.fillRect(0, 0, 128, 128);

    // わずかな布地グラデ（ウエスト〜裾へ立体感）
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0.0, 'rgba(0,0,0,0.06)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.04)');
    g.addColorStop(1.0, 'rgba(0,0,0,0.08)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);

    // サイドライン（u=0.25 / u=0.75 → x=32, 96）にシャープなダブルストライプ
    const stripeCol = (parseSafeColor(accHex, '') !== parseSafeColor(shortsHex, '')) ? accHex : (isLightHexColor(shortsHex) ? '#1e293b' : '#ffffff');
    [32, 96].forEach((sx) => {
      ctx.fillStyle = stripeCol;
      ctx.fillRect(sx - 4.2, 8, 2.8, 108);
      ctx.fillRect(sx + 1.4, 8, 2.8, 108);
    });

    // 裾パイピング（y=118..128）
    ctx.fillStyle = stripeCol;
    ctx.fillRect(0, 120, 128, 5.2);
    ctx.fillStyle = secHex;
    ctx.globalAlpha = 0.45;
    ctx.fillRect(0, 117.5, 128, 1.8);
    ctx.globalAlpha = 1.0;

    const tex = new THREE.CanvasTexture(cv);
    tex.userData = { isDynamicTexture: true };
    if (opts && opts.flipY === false) tex.flipY = false;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    if (THREE.RepeatWrapping) tex.wrapS = THREE.RepeatWrapping;
    if (THREE.ClampToEdgeWrapping) tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = getSafeMaxAnisotropy();
    tex.needsUpdate = true;
    return tex;
  }

  // ソックス用テクスチャ（折り返しダブルフープライン＋細かい縦リブ編み）
  function createSocksTexture3d(THREE, socksHex, trimHex, accHex, opts = {}) {
    if (typeof document === 'undefined') return null;
    const S = 128;
    const cv = document.createElement('canvas');
    cv.width = S; cv.height = S;
    const ctx = cv.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = socksHex;
    ctx.fillRect(0, 0, S, S);

    // 繊細な縦リブ編み
    const isLight = isLightHexColor(socksHex);
    ctx.fillStyle = isLight ? 'rgba(15,23,42,0.06)' : 'rgba(255,255,255,0.07)';
    for (let x = 0; x < S; x += 6) ctx.fillRect(x, 0, 2, S);

    // 折り返しライン（GLBのMat_Socks UVは v≈0.14..0.53 → flipY=falseで y≈60..110、上部折り返しは y≈62..74）
    const stripeCol = (parseSafeColor(trimHex, '') !== parseSafeColor(socksHex, '')) ? trimHex : (isLight ? '#1e293b' : '#ffffff');
    const isGlbUv = opts && opts.flipY === false;
    const bandY = isGlbUv ? 63 : 16;
    ctx.fillStyle = stripeCol;
    ctx.fillRect(0, bandY, S, 5.5);
    ctx.fillStyle = (parseSafeColor(accHex, '') !== parseSafeColor(socksHex, '')) ? accHex : stripeCol;
    ctx.fillRect(0, bandY + 8.5, S, 3.2);

    const tex = new THREE.CanvasTexture(cv);
    tex.userData = { isDynamicTexture: true };
    if (opts && opts.flipY === false) tex.flipY = false;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    if (THREE.RepeatWrapping) tex.wrapS = THREE.RepeatWrapping;
    if (THREE.ClampToEdgeWrapping) tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = getSafeMaxAnisotropy();
    tex.needsUpdate = true;
    return tex;
  }

  // スパイクアッパー用テクスチャ（サイドスピードライン＋シューレース＋ヒールカウンター）
  const cachedBootTexMap = new Map();
  function getBootDetailTexture3d(THREE, bootHex, flipY = false) {
    if (typeof document === 'undefined') return null;
    const key = `${parseSafeColor(bootHex, '#111827')}_${flipY ? '1' : '0'}`;
    if (cachedBootTexMap.has(key)) return cachedBootTexMap.get(key);
    const S = (getQualityProfile().mode === 'low') ? 128 : 256;
    const cv = document.createElement('canvas');
    cv.width = S; cv.height = S;
    const ctx = cv.getContext('2d');
    if (!ctx) return null;
    const k = S / 128;
    ctx.scale(k, k);

    const base = parseSafeColor(bootHex, '#111827');
    const isLight = isLightHexColor(base);
    const stripeCol = isLight ? '#0f172a' : '#f8fafc';
    const accentCol = isLight ? '#2563eb' : '#38bdf8';

    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 128, 128);

    // ヒールカウンターのメタリック切替（GLB: v=0 が踵 → flipY=falseで y=96..128）
    ctx.fillStyle = isLight ? 'rgba(15,23,42,0.14)' : 'rgba(255,255,255,0.14)';
    ctx.fillRect(0, 96, 128, 32);
    ctx.fillStyle = accentCol;
    ctx.fillRect(0, 94, 128, 2.5);

    // 両サイド（u=0 / 0.5 / 1.0 → x=0, 64, 128）の斜めスピードライン3本
    [0, 64, 128].forEach((sx) => {
      ctx.save();
      ctx.translate(sx, 62);
      ctx.fillStyle = stripeCol;
      for (let si = -1; si <= 1; si++) {
        ctx.beginPath();
        ctx.moveTo(-12 + si * 7, 16);
        ctx.lineTo(-7 + si * 7, 16);
        ctx.lineTo(10 + si * 7, -20);
        ctx.lineTo(5 + si * 7, -20);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    });

    // 甲（u=0.25 → x=32）のシュータン＆シューレース表現
    ctx.fillStyle = isLight ? 'rgba(15,23,42,0.20)' : 'rgba(0,0,0,0.34)';
    ctx.fillRect(24, 34, 16, 46);
    ctx.strokeStyle = stripeCol;
    ctx.lineWidth = 2.0;
    for (let ly = 42; ly <= 74; ly += 8) {
      ctx.beginPath();
      ctx.moveTo(25.5, ly);
      ctx.lineTo(38.5, ly + 3.2);
      ctx.moveTo(38.5, ly);
      ctx.lineTo(25.5, ly + 3.2);
      ctx.stroke();
    }

    // トゥキャップ（つま先側 y=6..28）のステッチライン
    ctx.strokeStyle = isLight ? 'rgba(15,23,42,0.22)' : 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, 22); ctx.lineTo(128, 22);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(cv);
    tex.flipY = Boolean(flipY);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    if (THREE.RepeatWrapping) tex.wrapS = THREE.RepeatWrapping;
    if (THREE.ClampToEdgeWrapping) tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = getSafeMaxAnisotropy();
    tex.needsUpdate = true;
    cachedBootTexMap.set(key, tex);
    return tex;
  }

  function buildTeamKitMaterials3d(THREE, kitSpec, fieldHex, secHex, gkHex, gkSecHex, opts = {}) {
    const accHex = parseSafeColor(kitSpec && kitSpec.accent, secHex);
    const shortsHex = parseSafeColor(kitSpec && kitSpec.shortsColor, secHex);
    const socksHex = parseSafeColor(kitSpec && kitSpec.socksColor, fieldHex);
    const pattern = String((kitSpec && kitSpec.pattern) || 'solid').toLowerCase();
    const sleeveStyle = String((kitSpec && kitSpec.sleeve) || '').toLowerCase();
    const flipKitY = !(opts && opts.flipKitY === false);
    const bodyTex = createKitPatternTexture3d(THREE, kitSpec, fieldHex, secHex, accHex, {
      flipY: flipKitY,
      emblem: opts && opts.emblem
    });
    const gkBodyTex = createKitPatternTexture3d(THREE, { pattern: 'chevron', collar: (kitSpec && kitSpec.collar) || 'crew' }, gkHex, gkSecHex || '#111827', '#ffffff', {
      flipY: flipKitY,
      emblem: opts && opts.emblem
    });
    const shortsTex = createShortsTexture3d(THREE, shortsHex, fieldHex, accHex, { flipY: flipKitY });
    const socksTex = createSocksTexture3d(THREE, socksHex, secHex, accHex, { flipY: flipKitY });
    const gkShortsTex = createShortsTexture3d(THREE, gkSecHex || '#111827', gkHex, gkHex, { flipY: flipKitY });
    const gkSocksTex = createSocksTexture3d(THREE, gkSecHex || '#111827', gkHex, '#ffffff', { flipY: flipKitY });
    const useAltSleeve = pattern === 'sleeve-split' || sleeveStyle === 'raglan';
    const useVc = Boolean(opts && opts.useVertexColors);
    const fabricBump = ensureFabricBumpTexture(THREE);

    const fieldBody = new THREE.MeshStandardMaterial({
      color: bodyTex ? 0xffffff : new THREE.Color(fieldHex),
      map: bodyTex || null,
      bumpMap: fabricBump || null,
      bumpScale: fabricBump ? 0.00028 : 0,
      roughness: 0.74,
      metalness: 0.0,
      envMapIntensity: 0.36,
      vertexColors: useVc
    });
    const fieldShorts = new THREE.MeshStandardMaterial({
      color: shortsTex ? 0xffffff : new THREE.Color(shortsHex),
      map: shortsTex || null,
      bumpMap: fabricBump || null,
      bumpScale: fabricBump ? 0.00026 : 0,
      roughness: 0.78,
      metalness: 0.0,
      envMapIntensity: 0.34,
      vertexColors: useVc
    });
    const fieldSleeve = new THREE.MeshStandardMaterial({
      color: new THREE.Color(useAltSleeve ? secHex : fieldHex),
      bumpMap: fabricBump || null,
      bumpScale: fabricBump ? 0.00028 : 0,
      roughness: 0.74,
      metalness: 0.0,
      envMapIntensity: 0.36,
      vertexColors: useVc
    });
    const fieldSocks = new THREE.MeshStandardMaterial({
      color: socksTex ? 0xffffff : new THREE.Color(socksHex),
      map: socksTex || null,
      bumpMap: fabricBump || null,
      bumpScale: fabricBump ? 0.00034 : 0,
      roughness: 0.82,
      metalness: 0.0,
      envMapIntensity: 0.28,
      vertexColors: useVc
    });
    const gkBody = new THREE.MeshStandardMaterial({
      color: gkBodyTex ? 0xffffff : new THREE.Color(gkHex),
      map: gkBodyTex || null,
      bumpMap: fabricBump || null,
      bumpScale: fabricBump ? 0.00028 : 0,
      roughness: 0.74,
      metalness: 0.0,
      envMapIntensity: 0.36,
      vertexColors: useVc
    });
    const gkShorts = new THREE.MeshStandardMaterial({
      color: gkShortsTex ? 0xffffff : new THREE.Color(gkSecHex || '#111827'),
      map: gkShortsTex || null,
      bumpMap: fabricBump || null,
      bumpScale: fabricBump ? 0.00026 : 0,
      roughness: 0.78,
      metalness: 0.0,
      envMapIntensity: 0.34,
      vertexColors: useVc
    });
    const gkSleeve = new THREE.MeshStandardMaterial({
      color: new THREE.Color(gkHex),
      bumpMap: fabricBump || null,
      bumpScale: fabricBump ? 0.00028 : 0,
      roughness: 0.74,
      metalness: 0.0,
      envMapIntensity: 0.36,
      vertexColors: useVc
    });
    const gkSocks = new THREE.MeshStandardMaterial({
      color: gkSocksTex ? 0xffffff : new THREE.Color(gkSecHex || '#111827'),
      map: gkSocksTex || null,
      bumpMap: fabricBump || null,
      bumpScale: fabricBump ? 0.00034 : 0,
      roughness: 0.82,
      metalness: 0.0,
      envMapIntensity: 0.28,
      vertexColors: useVc
    });
    const gkGlove = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#f8fafc'),
      bumpMap: fabricBump || null,
      bumpScale: fabricBump ? 0.00024 : 0,
      roughness: 0.58,
      metalness: 0.02,
      envMapIntensity: 0.40,
      vertexColors: useVc
    });
    // サッカー公式競技規則（第4条）準拠：長袖インナー＝袖と同色、インナースパッツ＝ショーツと同色
    const makeCompressionMat = (hexStr, darken) => {
      const col = new THREE.Color(hexStr);
      col.multiplyScalar(darken);
      return new THREE.MeshStandardMaterial({
        color: col,
        bumpMap: fabricBump || null,
        bumpScale: fabricBump ? 0.00018 : 0,
        roughness: 0.68,
        metalness: 0.02,
        envMapIntensity: 0.36,
        vertexColors: useVc
      });
    };
    const fieldInnerArm = makeCompressionMat(useAltSleeve ? secHex : fieldHex, 0.95);
    const fieldInnerShorts = makeCompressionMat(shortsHex, 0.94);
    const gkInnerArm = makeCompressionMat(gkHex, 0.95);
    const gkInnerShorts = makeCompressionMat(gkSecHex || '#111827', 0.94);
    const fieldAccessoryMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(fieldHex),
      roughness: 0.78,
      metalness: 0.02,
      side: THREE.DoubleSide
    });
    const gkAccessoryMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(gkHex),
      roughness: 0.78,
      metalness: 0.02,
      side: THREE.DoubleSide
    });
    return {
      fieldBody, fieldShorts, fieldSleeve, fieldSocks, fieldInnerArm, fieldInnerShorts, fieldAccessoryMat,
      gkBody, gkShorts, gkSleeve, gkSocks, gkInnerArm, gkInnerShorts, gkAccessoryMat, gkGlove,
      fieldHex, gkHex
    };
  }

  let cachedPlayerFaceTexture = null;
  const cachedPlayerFaceMatMap = new Map();

  function getPlayerFaceMaterial(THREE, facialHair = 'none', hairHex = '#1a1a1a', browStyle = 'normal', expression = 'normal', isBlink = false) {
    const fh = String(facialHair || 'none');
    const hc = parseSafeColor(hairHex, '#1a1a1a');
    const bs = String(browStyle || 'normal');
    const expr = (expression === 'intense' || expression === 'happy' || expression === 'frustrated') ? expression : 'normal';
    const blinkFlag = Boolean(isBlink) && (expr === 'normal' || expr === 'intense');
    const key = `${fh}|${hc}|${bs}|${expr}|${blinkFlag ? 'b1' : 'b0'}`;
    if (cachedPlayerFaceMatMap.has(key)) return cachedPlayerFaceMatMap.get(key);
    if (typeof document === 'undefined') return null;

    // 高解像度（幅512相当）のアニメ調フェイス Canvas（アップでもクッキリ＆滑らかな曲線）
    const W = 512;
    const H = 352;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.clearRect(0, 0, W, H);

    // 髪色から自然な虹彩カラーを導出（黒・茶・金・赤毛などに合わせた深みのあるアニメ調グラデ）
    const hcClean = hc.replace('#', '');
    const hr = parseInt(hcClean.slice(0, 2), 16) || 26;
    const hg = parseInt(hcClean.slice(2, 4), 16) || 26;
    const hb = parseInt(hcClean.slice(4, 6), 16) || 26;
    const hLum = 0.299 * hr + 0.587 * hg + 0.114 * hb;
    let irisTop = '#18141c';
    let irisMid = '#3b2b24';
    let irisBot = '#7c5a44';
    if (hLum > 145) {
      // 金髪・ライト系：涼やかなブルーグレー〜ディープブルー瞳
      irisTop = '#162844';
      irisMid = '#28527a';
      irisBot = '#6ea8d8';
    } else if (hr > hg + 28 && hr > hb + 28) {
      // 赤毛・チェスナット系：深みのあるヘーゼルグリーン瞳
      irisTop = '#1a2c22';
      irisMid = '#385e40';
      irisBot = '#7da66c';
    } else if (hLum > 78) {
      // 茶髪系：温かなアンバーブラウン瞳
      irisTop = '#241712';
      irisMid = '#5a3a26';
      irisBot = '#a87448';
    }

    // 1. 眉毛（髪色＆browStyle＋表情4種＋先細りテーパー）
    const browW = (bs === 'thick' ? 24 : (bs === 'thin' ? 14 : 19)) + (expr === 'intense' ? 3.5 : 0);
    ctx.save();
    ctx.strokeStyle = hc;
    ctx.fillStyle = hc;
    ctx.globalAlpha = 0.94;
    ctx.lineWidth = browW;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    if (expr === 'intense') {
      ctx.moveTo(96, 76); ctx.quadraticCurveTo(154, 92, 208, 114);
      ctx.moveTo(416, 76); ctx.quadraticCurveTo(358, 92, 304, 114);
    } else if (expr === 'happy') {
      ctx.moveTo(100, 86); ctx.quadraticCurveTo(152, 54, 202, 78);
      ctx.moveTo(412, 86); ctx.quadraticCurveTo(360, 54, 310, 78);
    } else if (expr === 'frustrated') {
      ctx.moveTo(102, 108); ctx.quadraticCurveTo(152, 92, 202, 76);
      ctx.moveTo(410, 108); ctx.quadraticCurveTo(360, 92, 310, 76);
    } else if (bs === 'angled') {
      ctx.moveTo(102, 86); ctx.lineTo(152, 82); ctx.lineTo(202, 98);
      ctx.moveTo(410, 86); ctx.lineTo(360, 82); ctx.lineTo(310, 98);
    } else {
      ctx.moveTo(102, 92); ctx.quadraticCurveTo(152, 74, 202, 90);
      ctx.moveTo(410, 92); ctx.quadraticCurveTo(360, 74, 310, 90);
    }
    ctx.stroke();
    ctx.restore();

    // 2. 目（白目・虹彩グラデ・瞳孔・ハイライト2点・上まつ毛＆目尻ニュアンス・まばたき対応）
    const drawAnimeEye = (cx, cy, isRightEye) => {
      const dir = isRightEye ? 1 : -1; // 外側（目尻）方向
      if (blinkFlag) {
        // 自然なまばたき（柔らかな閉じ上まつ毛＋目尻の跳ね）
        ctx.save();
        ctx.strokeStyle = '#18141a';
        ctx.lineWidth = 14;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - dir * 36, cy + 4);
        ctx.quadraticCurveTo(cx, cy + 20, cx + dir * 42, cy + 2);
        ctx.stroke();
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(72, 42, 34, 0.36)';
        ctx.beginPath();
        ctx.moveTo(cx - dir * 28, cy - 16);
        ctx.quadraticCurveTo(cx, cy - 26, cx + dir * 30, cy - 14);
        ctx.stroke();
        ctx.restore();
        return;
      }
      if (expr === 'happy') {
        // 満面の笑顔アーチ目
        ctx.save();
        ctx.strokeStyle = '#18141a';
        ctx.lineWidth = 16;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(cx, cy + 12, 33, Math.PI * 1.12, Math.PI * 1.88, false);
        ctx.stroke();
        ctx.restore();
        return;
      }
      if (expr === 'frustrated') {
        // 悔しがり閉じ目（> <）
        ctx.save();
        ctx.strokeStyle = '#18141a';
        ctx.lineWidth = 15;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(cx + dir * 32, cy - 18);
        ctx.lineTo(cx - dir * 28, cy + 2);
        ctx.lineTo(cx + dir * 32, cy + 22);
        ctx.stroke();
        ctx.restore();
        return;
      }

      const rx = 40;
      const ry = expr === 'intense' ? 28 : 34;

      // 白目クリップ領域
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.clip();

      // 白目ベース＋上まぶた落ち影グラデーション
      const scleraGrad = ctx.createLinearGradient(cx, cy - ry, cx, cy + ry);
      scleraGrad.addColorStop(0.0, '#d8e0ec');
      scleraGrad.addColorStop(0.28, '#fafcff');
      scleraGrad.addColorStop(1.0, '#ffffff');
      ctx.fillStyle = scleraGrad;
      ctx.fillRect(cx - rx - 2, cy - ry - 2, rx * 2 + 4, ry * 2 + 4);

      // 虹彩（縦長楕円＋3段グラデーション）
      const irX = cx - dir * 3;
      const irY = cy + 1;
      const irRx = expr === 'intense' ? 23 : 26;
      const irRy = expr === 'intense' ? 25 : 29;
      const irisGrad = ctx.createLinearGradient(irX, irY - irRy, irX, irY + irRy);
      irisGrad.addColorStop(0.0, irisTop);
      irisGrad.addColorStop(0.54, irisMid);
      irisGrad.addColorStop(1.0, irisBot);
      ctx.fillStyle = irisGrad;
      ctx.beginPath();
      ctx.ellipse(irX, irY, irRx, irRy, 0, 0, Math.PI * 2);
      ctx.fill();

      // 虹彩下部の三日月反射光（アニメ調の澄んだ輝き）
      ctx.fillStyle = 'rgba(255, 255, 255, 0.30)';
      ctx.beginPath();
      ctx.ellipse(irX, irY + irRy * 0.48, irRx * 0.62, irRy * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();

      // 虹彩外周リム引き締め
      ctx.strokeStyle = 'rgba(12, 12, 18, 0.72)';
      ctx.lineWidth = 4.0;
      ctx.beginPath();
      ctx.ellipse(irX, irY, irRx, irRy, 0, 0, Math.PI * 2);
      ctx.stroke();

      // 中央の黒瞳孔
      ctx.fillStyle = '#0c0d12';
      ctx.beginPath();
      ctx.ellipse(irX, irY, irRx * 0.46, irRy * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();

      // ハイライト2点（右上・大きな主キャッチライト ＋ 左下・小さな副キャッチライト）
      ctx.fillStyle = 'rgba(255, 255, 255, 0.98)';
      ctx.beginPath();
      ctx.ellipse(irX + 10.5, irY - 11.5, 8.8, 7.6, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.beginPath();
      ctx.arc(irX - 10.0, irY + 11.0, 4.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 上まつ毛ライン（目尻にかけてシャープに厚み＆軽い跳ねニュアンス）
      ctx.save();
      ctx.strokeStyle = '#15131a';
      ctx.lineWidth = expr === 'intense' ? 13.5 : 12.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - dir * (rx - 2), cy - 3);
      ctx.quadraticCurveTo(cx, cy - ry - 6, cx + dir * (rx + 5), cy - 4);
      ctx.stroke();

      // 目尻の繊細なアクセントまつ毛
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(cx + dir * (rx - 2), cy - 4);
      ctx.lineTo(cx + dir * (rx + 9), cy - 11);
      ctx.stroke();

      // 下まぶたの控えめな締まりライン
      ctx.strokeStyle = 'rgba(42, 28, 24, 0.42)';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(cx - dir * (rx * 0.65), cy + ry - 2);
      ctx.quadraticCurveTo(cx, cy + ry + 3, cx + dir * (rx * 0.72), cy + ry - 3);
      ctx.stroke();

      // 繊細な二重まぶたライン
      ctx.strokeStyle = 'rgba(84, 48, 36, 0.36)';
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(cx - dir * (rx * 0.72), cy - ry - 8);
      ctx.quadraticCurveTo(cx, cy - ry - 18, cx + dir * (rx * 0.76), cy - ry - 7);
      ctx.stroke();
      ctx.restore();
    };

    drawAnimeEye(160, 152, false);
    drawAnimeEye(352, 152, true);

    // 3. 頬の柔らかなチーク＆立体鼻に合わせた小さな鼻影
    const drawCheek = (cx, cy) => {
      const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, 38);
      const a0 = expr === 'happy' ? 0.34 : 0.21;
      cg.addColorStop(0.0, `rgba(242, 122, 110, ${a0})`);
      cg.addColorStop(0.65, `rgba(236, 128, 112, ${(a0 * 0.42).toFixed(3)})`);
      cg.addColorStop(1.0, 'rgba(236, 128, 112, 0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 38, 20, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    drawCheek(104, 198);
    drawCheek(408, 198);

    // 立体鼻の底面に添える小さな柔らかい影（鼻筋のシャープさを補強）
    ctx.fillStyle = 'rgba(92, 52, 36, 0.22)';
    ctx.beginPath();
    ctx.ellipse(256, 198, 12, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // 4. 口元（表情4種：下唇のわずかな立体影付き）
    if (expr === 'happy') {
      ctx.fillStyle = '#882026';
      ctx.beginPath();
      ctx.arc(256, 224, 46, 0, Math.PI, false);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(216, 224, 80, 15);
      ctx.fillStyle = '#d86670';
      ctx.beginPath();
      ctx.ellipse(256, 258, 24, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(58, 24, 20, 0.78)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(256, 224, 46, 0, Math.PI, false);
      ctx.closePath();
      ctx.stroke();
    } else if (expr === 'intense') {
      ctx.fillStyle = '#741e22';
      ctx.strokeStyle = 'rgba(46, 18, 16, 0.86)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(212, 224, 88, 34, 14);
      else ctx.rect(212, 224, 88, 34);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.fillRect(222, 230, 68, 11);
    } else if (expr === 'frustrated') {
      ctx.strokeStyle = 'rgba(76, 36, 28, 0.88)';
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(256, 266, 36, Math.PI * 1.18, Math.PI * 1.82, false);
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(82, 38, 30, 0.84)';
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(256, 228, 34, Math.PI * 0.16, Math.PI * 0.84, false);
      ctx.stroke();
      // 下唇の柔らかな影アクセント
      ctx.fillStyle = 'rgba(130, 68, 56, 0.22)';
      ctx.beginPath();
      ctx.ellipse(256, 269, 16, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. ヒゲ（avatar.js の facialHair 6種に連動・512幅スケーリング）
    if (fh !== 'none') {
      ctx.save();
      ctx.scale(4, 4);
      ctx.fillStyle = hc;
      ctx.strokeStyle = hc;
      if (fh === 'stubble') {
        ctx.globalAlpha = 0.25;
        ctx.beginPath();
        ctx.arc(64, 56, 28, Math.PI * 0.08, Math.PI * 0.92, false);
        ctx.lineTo(42, 62);
        ctx.quadraticCurveTo(64, 70, 86, 62);
        ctx.closePath();
        ctx.fill();
      } else if (fh === 'mustache') {
        ctx.globalAlpha = 0.88;
        ctx.beginPath();
        ctx.moveTo(47, 57);
        ctx.quadraticCurveTo(64, 51, 81, 57);
        ctx.quadraticCurveTo(64, 59, 47, 57);
        ctx.fill();
      } else if (fh === 'goatee') {
        ctx.globalAlpha = 0.88;
        ctx.beginPath();
        ctx.moveTo(49, 57);
        ctx.quadraticCurveTo(64, 52, 79, 57);
        ctx.quadraticCurveTo(64, 59, 49, 57);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(64, 73, 12.5, 8.5, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (fh === 'beard' || fh === 'full_beard') {
        const isFull = fh === 'full_beard';
        ctx.globalAlpha = isFull ? 0.92 : 0.82;
        ctx.beginPath();
        ctx.moveTo(31, isFull ? 48 : 54);
        ctx.quadraticCurveTo(33, 79, 64, isFull ? 85 : 81);
        ctx.quadraticCurveTo(95, 79, 97, isFull ? 48 : 54);
        ctx.lineTo(88, isFull ? 54 : 58);
        ctx.quadraticCurveTo(85, 72, 64, 73);
        ctx.quadraticCurveTo(43, 72, 40, 58);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(47, 57);
        ctx.quadraticCurveTo(64, 52, 81, 57);
        ctx.quadraticCurveTo(64, 60, 47, 57);
        ctx.fill();
      }
      ctx.restore();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = getSafeMaxAnisotropy();
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    else if ('encoding' in tex && THREE.sRGBEncoding !== undefined) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    // 顔色が影で沈まない明るめシェーディング（ソフト環境光＋微弱暖色リフト）
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      alphaTest: 0.04,
      roughness: 0.56,
      metalness: 0.0,
      envMapIntensity: 0.44,
      emissive: new THREE.Color(0x201612),
      emissiveIntensity: 0.16,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });
    mat.userData = { isSharedMaterial: true };
    if (cachedPlayerFaceMatMap.size > 240) {
      const oldestKey = cachedPlayerFaceMatMap.keys().next().value;
      if (oldestKey && oldestKey !== key) {
        const oldMat = cachedPlayerFaceMatMap.get(oldestKey);
        if (oldMat) {
          if (oldMat.map && oldMat.map !== cachedPlayerFaceTexture && typeof oldMat.map.dispose === 'function') oldMat.map.dispose();
          if (typeof oldMat.dispose === 'function') oldMat.dispose();
        }
        cachedPlayerFaceMatMap.delete(oldestKey);
      }
    }
    cachedPlayerFaceMatMap.set(key, mat);
    if (fh === 'none' && !blinkFlag && expr === 'normal' && !cachedPlayerFaceTexture) cachedPlayerFaceTexture = tex;
    return mat;
  }

  function ensurePlayerFaceTexture(THREE) {
    if (cachedPlayerFaceTexture) return cachedPlayerFaceTexture;
    getPlayerFaceMaterial(THREE, 'none', '#1a1a1a', 'normal');
    return cachedPlayerFaceTexture;
  }

  let cachedHairStrandTexture = null;
  function ensureHairStrandTexture(THREE) {
    if (cachedHairStrandTexture) return cachedHairStrandTexture;
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    // 頭頂が明るく生え際・襟足へ自然な陰影が落ちるグラデーション（暗く沈まない明るめ設計）
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0.0, '#ffffff');
    grad.addColorStop(0.30, '#f6f6f6');
    grad.addColorStop(0.70, '#dcdcdc');
    grad.addColorStop(1.0, '#b8b8b8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    // 繊細な縦の毛筋ライン（明暗交互で立体毛束感を強調）
    for (let x = 0; x < 128; x += 3) {
      const dark = ((x * 7) % 11) < 5;
      ctx.fillStyle = dark ? 'rgba(0, 0, 0, 0.11)' : 'rgba(255, 255, 255, 0.18)';
      ctx.fillRect(x, 0, dark ? 1.5 : 1.3, 128);
    }
    // 頭頂のやわらかな天使の輪ハイライト帯
    const hl = ctx.createLinearGradient(0, 14, 0, 44);
    hl.addColorStop(0.0, 'rgba(255,255,255,0)');
    hl.addColorStop(0.5, 'rgba(255,255,255,0.30)');
    hl.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = hl;
    ctx.fillRect(0, 14, 128, 30);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    else if ('encoding' in tex && THREE.sRGBEncoding !== undefined) tex.encoding = THREE.sRGBEncoding;
    tex.needsUpdate = true;
    cachedHairStrandTexture = tex;
    return tex;
  }

  let cachedFabricBumpTexture = null;
  function ensureFabricBumpTexture(THREE) {
    if (cachedFabricBumpTexture) return cachedFabricBumpTexture;
    if (typeof document === 'undefined') return null;
    const S = 256;
    const canvas = document.createElement('canvas');
    canvas.width = S;
    canvas.height = S;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const img = ctx.createImageData(S, S);
    const d = img.data;
    // 極微細マイクロニット織り目（粗いワッフル感を出さず滑らかなスポーツ生地の光沢拡散だけを作る）
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const w1 = Math.sin(x * Math.PI * 0.5) * Math.sin(y * Math.PI * 0.5);
        const w2 = Math.cos((x + y) * Math.PI * 0.5) * 0.25;
        const v = Math.max(0, Math.min(255, Math.round(128 + (w1 * 18 + w2 * 10))));
        const idx = (y * S + x) * 4;
        d[idx] = v;
        d[idx + 1] = v;
        d[idx + 2] = v;
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    if (THREE.RepeatWrapping) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
    }
    tex.needsUpdate = true;
    cachedFabricBumpTexture = tex;
    return tex;
  }

  function createMiniPlayerRigParts(THREE) {
    // バランス寄りデフォルメ（約2.7頭身）＋丸みのある関節球（肩・肘・膝・足首）で俯瞰シルエットと関節の滑らかさを両立
    const torsoGeo = new THREE.CylinderGeometry(0.078, 0.063, 0.158, 12);
    const collarGeo = new THREE.TorusGeometry(0.036, 0.0085, 6, 14);
    collarGeo.rotateX(Math.PI / 2);
    const shortsGeo = new THREE.CylinderGeometry(0.066, 0.072, 0.068, 12);
    const thighGeo = new THREE.CylinderGeometry(0.030, 0.025, 0.076, 10);
    thighGeo.translate(0, -0.038, 0);
    const kneeJointGeo = new THREE.SphereGeometry(0.0255, 10, 8);
    const shinGeo = new THREE.CylinderGeometry(0.0245, 0.0205, 0.070, 10);
    shinGeo.translate(0, -0.035, 0);
    const sockTrimGeo = new THREE.CylinderGeometry(0.0260, 0.0252, 0.013, 10);
    sockTrimGeo.translate(0, -0.0065, 0);
    const ankleJointGeo = new THREE.SphereGeometry(0.0205, 8, 6);

    // 立体スパイク（俯瞰でも蹴り足がはっきり映える大きめシルエット）
    const bootHeelGeo = new THREE.SphereGeometry(0.020, 10, 8);
    bootHeelGeo.scale(1.02, 0.74, 1.16);
    bootHeelGeo.translate(0, -0.012, -0.004);
    const bootToeGeo = new THREE.SphereGeometry(0.0195, 10, 8);
    bootToeGeo.scale(0.96, 0.64, 1.72);
    bootToeGeo.translate(0, -0.013, 0.025);
    const bootSoleGeo = new THREE.CylinderGeometry(0.0185, 0.0185, 0.0055, 8);
    bootSoleGeo.scale(0.98, 1.0, 2.02);
    bootSoleGeo.translate(0, -0.023, 0.012);

    const shoulderGeo = new THREE.SphereGeometry(0.0275, 10, 8);
    const sleeveGeo = new THREE.CylinderGeometry(0.0255, 0.0225, 0.058, 10);
    sleeveGeo.translate(0, -0.029, 0);
    const cuffGeo = new THREE.CylinderGeometry(0.0235, 0.0230, 0.0095, 10);
    cuffGeo.translate(0, -0.054, 0);
    const elbowJointGeo = new THREE.SphereGeometry(0.0205, 8, 6);
    const foreArmGeo = new THREE.CylinderGeometry(0.0195, 0.0170, 0.078, 8);
    foreArmGeo.translate(0, -0.038, 0);
    const handGeo = new THREE.SphereGeometry(0.0175, 8, 6);
    handGeo.translate(0, -0.076, 0.003);
    const gloveGeo = new THREE.SphereGeometry(0.0245, 10, 8);
    gloveGeo.scale(0.95, 1.08, 1.22);
    gloveGeo.translate(0, -0.080, 0.006);

    // 頭部を Blender GLB (generate_player_glb.py) と完全同一の数式で立体整形（頬・顎・立体鼻・目元フラット化）
    const shapeHeadGeo = (geo, includeNose = false) => {
      const pos = geo && geo.attributes && geo.attributes.position;
      if (!pos) return geo;
      for (let vi = 0; vi < pos.count; vi++) {
        let vx = pos.getX(vi);
        let vy = pos.getY(vi);
        let vz = pos.getZ(vi);
        const r0 = Math.max(0.0001, Math.hypot(vx, vy, vz));
        const nx = vx / r0;
        const ny = vy / r0;
        const nz = vz / r0;

        const chinTaper = ny < 0 ? (1.0 - 0.19 * (-ny) * (-ny)) : (1.0 - 0.025 * ny);
        const sideTaper = 0.955 * chinTaper;
        const depthTaper = (nz < 0 ? 1.03 : 0.985) * chinTaper;

        const frontMask = Math.max(0, nz);
        const cheekY = Math.exp(-Math.pow((ny + 0.24) / 0.34, 2));
        const cheekX = Math.exp(-Math.pow((Math.abs(nx) - 0.56) / 0.32, 2));
        const cheekBulge = 0.0030 * frontMask * cheekY * cheekX;

        const chinTip = 0.0022 * Math.pow(frontMask, 1.5) * Math.exp(-Math.pow((ny + 0.78) / 0.22, 2)) * Math.exp(-Math.pow(nx / 0.36, 2));
        const eyeFlat = 0.0014 * Math.pow(frontMask, 2.0) * Math.exp(-Math.pow((ny - 0.08) / 0.22, 2)) * Math.exp(-Math.pow(nx / 0.55, 2));
        const noseProt = includeNose
          ? 0.0046 * Math.pow(frontMask, 3.0) * Math.exp(-Math.pow((ny + 0.14) / 0.13, 2)) * Math.exp(-Math.pow(nx / 0.125, 2))
          : 0;

        const sxSign = nx >= 0 ? 1 : -1;
        vx = vx * sideTaper + sxSign * cheekBulge * 0.65;
        vy = vy * (ny < 0 ? 1.06 : 1.04) - chinTip * 0.35;
        vz = vz * depthTaper + cheekBulge * 0.55 + chinTip * 0.85 - eyeFlat + noseProt;
        pos.setXYZ(vi, vx, vy, vz);
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
      return geo;
    };

    const neckGeo = new THREE.CylinderGeometry(0.022, 0.026, 0.034, 10);
    const headGeo = shapeHeadGeo(new THREE.SphereGeometry(0.062, 22, 16), true);
    const earGeo = new THREE.SphereGeometry(0.0112, 8, 6);
    earGeo.scale(0.52, 1.16, 0.76);
    // 顔デカール球面パッチ（立体輪郭＆小さな鼻に完全密着するよう同一の shapeHeadGeo(true) を適用）
    const faceGeo = shapeHeadGeo(new THREE.SphereGeometry(0.0640, 20, 14, Math.PI * 0.22, Math.PI * 0.56, Math.PI * 0.29, Math.PI * 0.51), true);
    const faceMat = getPlayerFaceMaterial(THREE, 'none', '#1a1a1a', 'normal');

    // 全15種の3D毛束シルエット・ヘアスタイル用共有ジオメトリ（前髪房・サイド毛束・襟足を含む立体造形）
    const capFull = shapeHeadGeo(new THREE.SphereGeometry(0.0658, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), false);
    const capLow = shapeHeadGeo(new THREE.SphereGeometry(0.0638, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.54), false);
    const capHigh = shapeHeadGeo(new THREE.SphereGeometry(0.0656, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.40), false);
    const backShell = shapeHeadGeo(new THREE.SphereGeometry(0.0658, 16, 10, Math.PI * 0.76, Math.PI * 1.48, Math.PI * 0.34, Math.PI * 0.40), false);

    // 立体的な前髪房（緩やかに前面カーブして先細る毛束）
    const createCurvedHairLock = (rTop, rBot, len, curveZ, scaleX = 1.0, segs = 7) => {
      const geo = new THREE.CylinderGeometry(rTop, rBot, len, segs, 3);
      const p = geo.attributes.position;
      for (let vi = 0; vi < p.count; vi++) {
        const lx = p.getX(vi);
        const ly = p.getY(vi);
        const lz = p.getZ(vi);
        const t = (0.5 - ly / len); // 0=根元(上) .. 1=毛先(下)
        const arch = Math.sin(t * Math.PI) * curveZ;
        const tipTaper = 1.0 - 0.38 * t * t;
        p.setXYZ(vi, lx * scaleX * tipTaper, ly, lz * 0.72 + arch);
      }
      p.needsUpdate = true;
      geo.computeVertexNormals();
      return geo;
    };
    const bangLock = createCurvedHairLock(0.0115, 0.0022, 0.044, 0.0095, 1.35, 7);
    const sideLock = createCurvedHairLock(0.0110, 0.0025, 0.052, 0.0055, 0.85, 7);
    const napeLock = createCurvedHairLock(0.0125, 0.0030, 0.038, -0.0065, 1.40, 7);
    const topSweep = createCurvedHairLock(0.0160, 0.0055, 0.064, 0.0115, 1.55, 8);
    topSweep.rotateX(Math.PI * 0.5);

    const puffS = new THREE.SphereGeometry(0.025, 10, 8);
    const puffM = new THREE.SphereGeometry(0.032, 12, 10);
    const puffL = new THREE.SphereGeometry(0.044, 14, 10);
    // アフロ：有機的なソフトカール凹凸を持つ一体型シェル
    const afroMain = new THREE.SphereGeometry(0.082, 18, 14);
    {
      const ap = afroMain.attributes && afroMain.attributes.position;
      if (ap) {
        for (let vi = 0; vi < ap.count; vi++) {
          const ax = ap.getX(vi), ay = ap.getY(vi), az = ap.getZ(vi);
          const wave = 1.0 + 0.058 * Math.sin(ax * 62.0 + ay * 45.0) * Math.cos(az * 58.0 - ay * 34.0);
          ap.setXYZ(vi, ax * 1.02 * wave, ay * 0.94 * wave, az * 1.01 * wave);
        }
        ap.needsUpdate = true;
        afroMain.computeVertexNormals();
      }
    }
    const spikeCone = new THREE.ConeGeometry(0.0170, 0.038, 7);
    const mohawkPuff = new THREE.SphereGeometry(0.019, 10, 8);
    mohawkPuff.scale(0.58, 1.28, 1.18);
    const dreadLock = new THREE.CylinderGeometry(0.0080, 0.0066, 0.078, 6);
    const cornrowRidge = new THREE.CylinderGeometry(0.0082, 0.0082, 0.094, 7);
    cornrowRidge.rotateX(Math.PI / 2);
    const waveLock = new THREE.SphereGeometry(0.031, 12, 8);
    waveLock.scale(1.26, 0.56, 0.88);
    const longBack = new THREE.CylinderGeometry(0.055, 0.064, 0.096, 14, 1, false, Math.PI * 0.38, Math.PI * 1.24);
    const sideCurtain = new THREE.SphereGeometry(0.024, 10, 8);
    sideCurtain.scale(0.68, 1.48, 0.86);
    const ponytailTail = new THREE.ConeGeometry(0.022, 0.092, 10);
    ponytailTail.rotateX(-Math.PI * 0.82); // 根元が結び目側、先端が後ろ下(-Y,-Z)へ垂れる向き
    const hairTieGeo = new THREE.TorusGeometry(0.014, 0.0042, 6, 12);
    // ヘアバンド：新立体ヘッド輪郭（sideTaper=0.955）に隙間・貫通なく密着するオープンシリンダー
    const headbandGeo = new THREE.CylinderGeometry(0.0616, 0.0634, 0.0155, 24, 1, true);
    headbandGeo.scale(0.968, 1.0, 1.028);

    const hairGeos = {
      capFull, capLow, capHigh, backShell,
      bangLock, sideLock, napeLock, topSweep,
      puffS, puffM, puffL, afroMain,
      spikeCone, mohawkPuff, dreadLock, cornrowRidge,
      waveLock, longBack, sideCurtain, ponytailTail, hairTieGeo
    };

    const armbandGeo = new THREE.CylinderGeometry(0.0275, 0.0265, 0.020, 8);
    armbandGeo.translate(0, -0.034, 0);
    // GLB選手専用・実測メッシュ表面に完全密着するキャプテンマーク＆手首テーピング
    const glbArmbandGeo = new THREE.CylinderGeometry(0.0235, 0.0239, 0.0145, 16);
    const glbWristTapeGeo = new THREE.CylinderGeometry(0.0154, 0.0166, 0.0155, 14);
    const backNumGeo = new THREE.PlaneGeometry(0.134, 0.118);
    // GLB背中曲面フィット背番号メッシュ（背中楕円に合わせ左右端を強く巻き込み、斜め視点の端浮きを解消）
    const glbBackNumGeo = new THREE.PlaneGeometry(0.106, 0.092, 6, 2);
    {
      const bp = glbBackNumGeo.attributes && glbBackNumGeo.attributes.position;
      if (bp) {
        for (let vi = 0; vi < bp.count; vi++) {
          const bx = bp.getX(vi);
          const u = bx / 0.053;
          bp.setZ(vi, -0.0145 * u * u);
        }
        bp.needsUpdate = true;
        glbBackNumGeo.computeVertexNormals();
      }
    }
    const ringGeo = new THREE.RingGeometry(0.130, 0.178, 20);
    ringGeo.rotateX(-Math.PI / 2);
    const contactTex = ensureContactShadowTexture(THREE);
    const contactGeo = new THREE.PlaneGeometry(0.48, 0.48);
    contactGeo.rotateX(-Math.PI / 2);
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.30, metalness: 0.16, envMapIntensity: 0.55 });
    const soleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.44, metalness: 0.12, envMapIntensity: 0.42 });
    const glbSoleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.44, metalness: 0.14, envMapIntensity: 0.45, vertexColors: true });
    let armbandTex = null;
    if (typeof document !== 'undefined') {
      const acv = document.createElement('canvas');
      acv.width = 64; acv.height = 32;
      const actx = acv.getContext('2d');
      if (actx) {
        actx.fillStyle = '#facc15';
        actx.fillRect(0, 0, 64, 32);
        actx.fillStyle = '#ffffff';
        actx.fillRect(0, 12, 64, 8);
        actx.fillStyle = '#111827';
        actx.font = '900 13px system-ui, sans-serif';
        actx.textAlign = 'center';
        actx.textBaseline = 'middle';
        actx.fillText('C', 16, 16);
        actx.fillText('C', 48, 16);
        armbandTex = new THREE.CanvasTexture(acv);
        if (THREE.SRGBColorSpace) armbandTex.colorSpace = THREE.SRGBColorSpace;
        armbandTex.needsUpdate = true;
      }
    }
    const armbandMat = new THREE.MeshStandardMaterial({ color: armbandTex ? 0xffffff : 0xfacc15, map: armbandTex || null, roughness: 0.50, metalness: 0.08 });
    const hairTieMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.70, metalness: 0.05 });
    const headbandMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.84, metalness: 0.02, side: THREE.DoubleSide });
    const headbandWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.82, metalness: 0.02, side: THREE.DoubleSide });
    const wristTapeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.86, metalness: 0.00 });
    const wristTapeDarkMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.84, metalness: 0.02 });
    [bootMat, soleMat, glbSoleMat, armbandMat, hairTieMat, headbandMat, headbandWhiteMat, wristTapeWhiteMat, wristTapeDarkMat].forEach((m) => {
      if (m) m.userData = { isSharedMaterial: true };
    });

    return {
      torsoGeo, collarGeo, shortsGeo, thighGeo, kneeJointGeo, shinGeo, sockTrimGeo, ankleJointGeo,
      bootHeelGeo, bootToeGeo, bootSoleGeo,
      shoulderGeo, sleeveGeo, cuffGeo, elbowJointGeo, foreArmGeo, handGeo, gloveGeo,
      neckGeo, headGeo, earGeo, faceGeo, faceMat,
      hairGeos, _mergedHairCache: {}, headbandGeo, armbandGeo, glbArmbandGeo, glbWristTapeGeo, backNumGeo, glbBackNumGeo, ringGeo, contactTex, contactGeo,
      bootMat, soleMat, glbSoleMat, armbandMat, hairTieMat, headbandMat, headbandWhiteMat, wristTapeWhiteMat, wristTapeDarkMat
    };
  }

  function mergeStaticHairPieces3d(THREE, pieces) {
    if (!Array.isArray(pieces) || pieces.length === 0) return null;
    let totalVerts = 0;
    let totalIndices = 0;
    for (let i = 0; i < pieces.length; i++) {
      const geo = pieces[i].geo;
      const pos = geo && geo.attributes && geo.attributes.position;
      if (!pos) continue;
      totalVerts += pos.count;
      totalIndices += geo.index ? geo.index.count : pos.count;
    }
    if (totalVerts <= 0) return null;
    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    const uvs = new Float32Array(totalVerts * 2);
    const indices = totalVerts > 65535 ? new Uint32Array(totalIndices) : new Uint16Array(totalIndices);
    const mat4 = new THREE.Matrix4();
    const normMat3 = new THREE.Matrix3();
    const tmpPos = new THREE.Vector3();
    const tmpNorm = new THREE.Vector3();
    const tmpEuler = new THREE.Euler();
    const tmpQuat = new THREE.Quaternion();
    const tmpVec = new THREE.Vector3();
    const tmpScale = new THREE.Vector3();
    let vOff = 0;
    let iOff = 0;
    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i];
      const geo = p.geo;
      const posAttr = geo && geo.attributes && geo.attributes.position;
      if (!posAttr) continue;
      const normAttr = geo.attributes.normal;
      const uvAttr = geo.attributes.uv;
      tmpVec.set(p.x, p.y, p.z);
      tmpEuler.set(p.rx || 0, p.ry || 0, p.rz || 0);
      tmpQuat.setFromEuler(tmpEuler);
      tmpScale.set(p.sx || 1, p.sy || 1, p.sz || 1);
      mat4.compose(tmpVec, tmpQuat, tmpScale);
      normMat3.getNormalMatrix(mat4);
      const count = posAttr.count;
      for (let vi = 0; vi < count; vi++) {
        tmpPos.fromBufferAttribute(posAttr, vi).applyMatrix4(mat4);
        const o3 = (vOff + vi) * 3;
        positions[o3] = tmpPos.x;
        positions[o3 + 1] = tmpPos.y;
        positions[o3 + 2] = tmpPos.z;
        if (normAttr) {
          tmpNorm.fromBufferAttribute(normAttr, vi).applyMatrix3(normMat3).normalize();
          normals[o3] = tmpNorm.x;
          normals[o3 + 1] = tmpNorm.y;
          normals[o3 + 2] = tmpNorm.z;
        } else {
          normals[o3 + 1] = 1;
        }
        const o2 = (vOff + vi) * 2;
        if (uvAttr) {
          uvs[o2] = uvAttr.getX(vi);
          uvs[o2 + 1] = uvAttr.getY(vi);
        }
      }
      if (geo.index) {
        const idxArr = geo.index.array;
        for (let ii = 0; ii < idxArr.length; ii++) {
          indices[iOff++] = idxArr[ii] + vOff;
        }
      } else {
        for (let vi = 0; vi < count; vi++) {
          indices[iOff++] = vOff + vi;
        }
      }
      vOff += count;
    }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    merged.setIndex(new THREE.BufferAttribute(indices, 1));
    return merged;
  }

  function buildPlayerHairStyleGroup(THREE, parts, styleKey, hairMat) {
    const g = new THREE.Group();
    const hg = parts && parts.hairGeos;
    if (!hg) return g;
    const st = String(styleKey || 'short');
    if (st === 'bald') {
      g.visible = false;
      return g;
    }
    const cache = parts._mergedHairCache || (parts._mergedHairCache = {});
    let cached = cache[st];
    if (!cached) {
      const hairPieces = [];
      const extraPieces = [];
      const addM = (geo, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1, customMat = null) => {
        const entry = { geo, x, y, z, rx, ry, rz, sx, sy, sz, customMat };
        if (customMat) extraPieces.push(entry);
        else hairPieces.push(entry);
      };

      if (st === 'buzz') {
        addM(hg.capLow, 0, 0.001, 0);
        addM(hg.backShell, 0, -0.002, -0.001, 0, 0, 0, 0.985, 0.96, 0.985);
      } else if (st === 'fade') {
        addM(hg.capHigh, 0, 0.005, 0, 0, 0, 0, 0.98, 1.02, 0.99);
        addM(hg.topSweep, 0, 0.055, 0.008, -0.10, 0, 0, 1.38, 1.0, 1.12);
        addM(hg.bangLock, -0.018, 0.046, 0.046, -0.28, -0.16, 0.24, 1.10, 0.82, 1.0);
        addM(hg.bangLock, 0.002, 0.049, 0.050, -0.32, 0.0, 0.06, 1.16, 0.86, 1.0);
        addM(hg.bangLock, 0.022, 0.046, 0.044, -0.26, 0.18, -0.24, 1.05, 0.80, 1.0);
      } else if (st === 'spiky') {
        addM(hg.capFull, 0, 0.002, 0);
        addM(hg.backShell, 0, -0.004, -0.002);
        const spikes = [
          [0, 0.080, 0.018, 0.36, 0, 0, 1.22, 1.44, 1.18],
          [-0.026, 0.074, 0.012, 0.28, 0, 0.42, 1.10, 1.28, 1.08],
          [0.026, 0.074, 0.012, 0.28, 0, -0.42, 1.10, 1.28, 1.08],
          [0, 0.078, -0.018, -0.26, 0, 0, 1.14, 1.30, 1.12],
          [-0.034, 0.065, -0.014, -0.20, 0, 0.54, 1.04, 1.16, 1.02],
          [0.034, 0.065, -0.014, -0.20, 0, -0.54, 1.04, 1.16, 1.02],
          [0, 0.064, 0.048, 0.62, 0, 0, 1.24, 1.14, 1.04]
        ];
        for (const s of spikes) addM(hg.spikeCone, s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7], s[8]);
        // サイド＆襟足のシャープな毛束
        addM(hg.sideLock, -0.056, 0.014, 0.016, 0.06, -0.18, 0.14, 0.95, 0.85, 0.95);
        addM(hg.sideLock, 0.056, 0.014, 0.016, 0.06, 0.18, -0.14, 0.95, 0.85, 0.95);
        addM(hg.napeLock, -0.024, -0.024, -0.058, -0.24, 0, 0.16, 1.0, 0.92, 1.0);
        addM(hg.napeLock, 0, -0.026, -0.062, -0.28, 0, 0, 1.1, 0.95, 1.0);
        addM(hg.napeLock, 0.024, -0.024, -0.058, -0.24, 0, -0.16, 1.0, 0.92, 1.0);
      } else if (st === 'perm') {
        addM(hg.capFull, 0, 0.004, 0, 0, 0, 0, 1.03, 1.04, 1.03);
        addM(hg.backShell, 0, -0.003, -0.002, 0, 0, 0, 1.03, 1.02, 1.03);
        addM(hg.puffL, 0, 0.047, 0.002, 0, 0, 0, 1.26, 0.70, 1.28);
        addM(hg.waveLock, -0.026, 0.050, 0.032, 0.14, -0.22, 0.22, 1.04, 0.88, 0.96);
        addM(hg.waveLock, 0.026, 0.050, 0.032, 0.14, 0.22, -0.22, 1.04, 0.88, 0.96);
        addM(hg.bangLock, -0.022, 0.034, 0.052, 0.12, -0.18, 0.22, 1.15, 0.90, 1.05);
        addM(hg.bangLock, 0.004, 0.036, 0.055, 0.14, 0.08, -0.10, 1.18, 0.92, 1.05);
        addM(hg.bangLock, 0.028, 0.032, 0.048, 0.12, 0.24, -0.26, 1.10, 0.86, 1.05);
        addM(hg.sideLock, -0.056, 0.008, 0.012, 0.04, -0.12, 0.14, 1.10, 0.92, 1.05);
        addM(hg.sideLock, 0.056, 0.008, 0.012, 0.04, 0.12, -0.14, 1.10, 0.92, 1.05);
        addM(hg.napeLock, 0, -0.026, -0.062, -0.20, 0, 0, 1.25, 0.95, 1.1);
      } else if (st === 'afro') {
        addM(hg.afroMain, 0, 0.030, -0.008, 0, 0, 0, 1.10, 1.10, 1.10);
        addM(hg.puffL, 0, 0.074, -0.004, 0, 0, 0, 1.44, 0.92, 1.36);
      } else if (st === 'dreads') {
        addM(hg.capFull, 0, 0.004, 0);
        const locks = [
          [-0.056, 0.002, 0.018, 0.08, 0, 0.24], [0.056, 0.002, 0.018, 0.08, 0, -0.24],
          [-0.062, -0.004, -0.008, -0.06, 0, 0.22], [0.062, -0.004, -0.008, -0.06, 0, -0.22],
          [-0.048, -0.008, -0.040, -0.20, 0, 0.14], [0.048, -0.008, -0.040, -0.20, 0, -0.14],
          [-0.022, -0.010, -0.058, -0.26, 0, 0.05], [0.022, -0.010, -0.058, -0.26, 0, -0.05],
          [0, -0.012, -0.062, -0.28, 0, 0],
          [-0.024, 0.048, 0.036, 0.45, 0, 0.28], [0.024, 0.048, 0.036, 0.45, 0, -0.28]
        ];
        for (const lk of locks) addM(hg.dreadLock, lk[0], lk[1], lk[2], lk[3], lk[4], lk[5]);
      } else if (st === 'cornrows') {
        addM(hg.capLow, 0, 0.001, 0);
        const xs = [-0.034, -0.017, 0, 0.017, 0.034];
        for (const rx of xs) {
          const yOff = 0.059 - Math.abs(rx) * 0.28;
          addM(hg.cornrowRidge, rx, yOff, -0.004, 0.12, 0, 0, 1.0, 1.0, 1.0);
        }
        addM(hg.backShell, 0, -0.004, -0.002);
      } else if (st === 'centerpart') {
        addM(hg.capFull, 0, 0.003, 0);
        addM(hg.backShell, 0, -0.005, -0.002);
        // 中央分けの立体前髪アーチ房＋左右サイド毛束＋襟足
        addM(hg.bangLock, -0.022, 0.036, 0.052, 0.08, -0.24, 0.34, 1.24, 1.05, 1.05);
        addM(hg.bangLock, 0.022, 0.036, 0.052, 0.08, 0.24, -0.34, 1.24, 1.05, 1.05);
        addM(hg.bangLock, -0.042, 0.026, 0.038, 0.06, -0.42, 0.24, 1.10, 1.02, 1.0);
        addM(hg.bangLock, 0.042, 0.026, 0.038, 0.06, 0.42, -0.24, 1.10, 1.02, 1.0);
        addM(hg.sideLock, -0.057, 0.006, 0.014, 0.02, -0.14, 0.12, 1.06, 1.04, 1.0);
        addM(hg.sideLock, 0.057, 0.006, 0.014, 0.02, 0.14, -0.12, 1.06, 1.04, 1.0);
        addM(hg.napeLock, -0.022, -0.026, -0.058, -0.22, 0, 0.12, 1.10, 0.98, 1.0);
        addM(hg.napeLock, 0, -0.028, -0.062, -0.24, 0, 0, 1.18, 1.0, 1.0);
        addM(hg.napeLock, 0.022, -0.026, -0.058, -0.22, 0, -0.12, 1.10, 0.98, 1.0);
      } else if (st === 'sidepart') {
        addM(hg.capFull, 0, 0.002, 0);
        addM(hg.backShell, 0, -0.004, -0.002);
        addM(hg.topSweep, 0.010, 0.054, 0.012, -0.08, 0.22, -0.14, 1.38, 1.0, 1.12);
        addM(hg.bangLock, -0.014, 0.038, 0.052, 0.08, -0.16, -0.28, 1.24, 0.96, 1.05);
        addM(hg.bangLock, 0.016, 0.039, 0.052, 0.06, 0.14, -0.34, 1.32, 1.00, 1.05);
        addM(hg.bangLock, 0.042, 0.028, 0.038, 0.04, 0.36, -0.26, 1.12, 0.94, 1.0);
        addM(hg.sideLock, -0.056, 0.010, 0.014, 0.02, -0.16, 0.12, 1.0, 0.92, 1.0);
        addM(hg.sideLock, 0.057, 0.008, 0.016, 0.04, 0.16, -0.14, 1.08, 0.98, 1.0);
        addM(hg.napeLock, 0, -0.025, -0.061, -0.22, 0, 0, 1.16, 0.92, 1.0);
      } else if (st === 'slickback') {
        addM(hg.capFull, 0, 0.003, -0.002);
        addM(hg.backShell, 0, -0.004, -0.004);
        addM(hg.topSweep, -0.018, 0.054, -0.002, -0.22, -0.08, 0.10, 1.15, 0.96, 1.26);
        addM(hg.topSweep, 0, 0.058, 0.002, -0.24, 0, 0, 1.30, 1.02, 1.32);
        addM(hg.topSweep, 0.018, 0.054, -0.002, -0.22, 0.08, -0.10, 1.15, 0.96, 1.26);
        addM(hg.napeLock, -0.020, -0.024, -0.060, -0.26, 0, 0.10, 1.05, 0.94, 1.0);
        addM(hg.napeLock, 0.020, -0.024, -0.060, -0.26, 0, -0.10, 1.05, 0.94, 1.0);
      } else if (st === 'long') {
        addM(hg.capFull, 0, 0.003, 0);
        addM(hg.longBack, 0, -0.026, -0.006);
        addM(hg.napeLock, -0.042, -0.052, -0.044, -0.18, 0, 0.18, 1.25, 1.35, 1.12);
        addM(hg.napeLock, -0.016, -0.058, -0.056, -0.20, 0, 0.06, 1.30, 1.42, 1.15);
        addM(hg.napeLock, 0.016, -0.058, -0.056, -0.20, 0, -0.06, 1.30, 1.42, 1.15);
        addM(hg.napeLock, 0.042, -0.052, -0.044, -0.18, 0, -0.18, 1.25, 1.35, 1.12);
        addM(hg.sideCurtain, -0.054, -0.008, 0.010, 0, 0, 0.10);
        addM(hg.sideCurtain, 0.054, -0.008, 0.010, 0, 0, -0.10);
        addM(hg.bangLock, -0.026, 0.036, 0.050, 0.10, -0.24, 0.30, 1.18, 1.05, 1.0);
        addM(hg.bangLock, 0.026, 0.036, 0.050, 0.10, 0.24, -0.30, 1.18, 1.05, 1.0);
      } else if (st === 'mohawk') {
        addM(hg.capLow, 0, 0.000, 0, 0, 0, 0, 0.985, 0.98, 0.985);
        const crest = [
          [0, 0.072, 0.030, 0.28], [0, 0.082, 0.010, 0.08],
          [0, 0.080, -0.012, -0.12], [0, 0.068, -0.034, -0.35],
          [0, 0.048, -0.054, -0.62]
        ];
        for (const cr of crest) addM(hg.mohawkPuff, cr[0], cr[1], cr[2], cr[3], 0, 0, 1.15, 1.28, 1.15);
      } else if (st === 'ponytail') {
        addM(hg.capFull, 0, 0.002, 0);
        addM(hg.backShell, 0, -0.004, -0.002);
        addM(hg.bangLock, -0.028, 0.036, 0.048, 0.06, -0.26, 0.28, 1.02, 0.88, 0.96);
        addM(hg.bangLock, 0.028, 0.036, 0.048, 0.06, 0.26, -0.28, 1.02, 0.88, 0.96);
        addM(hg.hairTieGeo, 0, 0.014, -0.067, -0.28, 0, 0, 1.14, 1.14, 1.14, parts.hairTieMat);
        addM(hg.ponytailTail, 0, -0.018, -0.090, 0, 0, 0, 1.24, 1.24, 1.24);
      } else {
        // short（定番スポーツ短髪）：立体的な前髪毛束房4本＋サイド毛束＋襟足シルエット
        addM(hg.capFull, 0, 0.002, 0);
        addM(hg.backShell, 0, -0.005, -0.002);
        addM(hg.topSweep, 0, 0.054, 0.006, -0.06, 0.06, 0, 1.42, 0.96, 1.16);
        addM(hg.bangLock, -0.030, 0.036, 0.048, 0.12, -0.28, 0.26, 1.12, 0.90, 1.0);
        addM(hg.bangLock, -0.008, 0.038, 0.054, 0.14, -0.08, 0.10, 1.20, 0.96, 1.04);
        addM(hg.bangLock, 0.014, 0.039, 0.053, 0.14, 0.10, -0.14, 1.18, 0.92, 1.04);
        addM(hg.bangLock, 0.034, 0.034, 0.045, 0.10, 0.30, -0.28, 1.06, 0.86, 1.0);
        addM(hg.sideLock, -0.056, 0.010, 0.015, 0.04, -0.16, 0.12, 1.02, 0.90, 1.0);
        addM(hg.sideLock, 0.056, 0.010, 0.015, 0.04, 0.16, -0.12, 1.02, 0.90, 1.0);
        addM(hg.napeLock, -0.022, -0.024, -0.059, -0.22, 0, 0.14, 1.06, 0.90, 1.0);
        addM(hg.napeLock, 0, -0.026, -0.062, -0.24, 0, 0, 1.14, 0.92, 1.0);
        addM(hg.napeLock, 0.022, -0.024, -0.059, -0.22, 0, -0.14, 1.06, 0.90, 1.0);
      }
      cached = {
        mergedGeo: mergeStaticHairPieces3d(THREE, hairPieces),
        extraPieces
      };
      cache[st] = cached;
    }

    const meshes = [];
    if (cached.mergedGeo) {
      const hm = new THREE.Mesh(cached.mergedGeo, hairMat);
      hm.userData.isSharedGlbGeoOnly = true;
      g.add(hm);
      meshes.push(hm);
    }
    for (let ei = 0; ei < cached.extraPieces.length; ei++) {
      const ep = cached.extraPieces[ei];
      const em = new THREE.Mesh(ep.geo, ep.customMat);
      em.position.set(ep.x, ep.y, ep.z);
      if (ep.rx || ep.ry || ep.rz) em.rotation.set(ep.rx, ep.ry, ep.rz);
      if (ep.sx !== 1 || ep.sy !== 1 || ep.sz !== 1) em.scale.set(ep.sx, ep.sy, ep.sz);
      em.userData.isSharedGlbGeoOnly = true;
      g.add(em);
    }
    g.userData.hairMeshes = meshes;
    return g;
  }

  function createMiniPlayerMeshNode(THREE, parts, teamMats, opts = {}) {
    const isGk = Boolean(opts.isGk);
    const g = new THREE.Group();
    const rig = new THREE.Group();
    rig.rotation.order = 'YXZ';
    g.add(rig);

    const initBodyMat = isGk ? teamMats.gkBody : teamMats.fieldBody;
    const initShortsMat = isGk ? teamMats.gkShorts : teamMats.fieldShorts;
    const initSleeveMat = isGk ? teamMats.gkSleeve : teamMats.fieldSleeve;
    const initSocksMat = isGk ? teamMats.gkSocks : teamMats.fieldSocks;
    const initTrimMat = isGk ? teamMats.gkShorts : teamMats.fieldShorts;
    const initSkinMat = opts.skinMat;
    const initHairMat = opts.hairMat;
    const initBootMat = opts.bootMat || parts.bootMat;

    const castShadow = Boolean(opts.castShadow);
    // スクワッシュ＆ストレッチ＋骨盤ひねりを担うボディルート（rig.scale の身長差と干渉しない分離構造）
    const bodyRoot = new THREE.Group();
    bodyRoot.rotation.order = 'YXZ';
    rig.add(bodyRoot);

    const shorts = new THREE.Mesh(parts.shortsGeo, initShortsMat);
    shorts.scale.set(1.12, 1.0, 0.80);
    shorts.position.y = 0.162;
    shorts.castShadow = castShadow;
    bodyRoot.add(shorts);

    const upperBody = new THREE.Group();
    upperBody.position.y = 0.180;
    upperBody.rotation.order = 'YXZ';
    bodyRoot.add(upperBody);

    const torso = new THREE.Mesh(parts.torsoGeo, initBodyMat);
    torso.scale.set(1.18, 1.0, 0.78);
    torso.position.y = 0.080;
    torso.castShadow = castShadow;
    upperBody.add(torso);

    const collar = new THREE.Mesh(parts.collarGeo, initTrimMat);
    collar.position.y = 0.158;
    upperBody.add(collar);

    let backNumMesh = null;
    let backNumMat = null;
    if (opts.includeBackNum !== false) {
      backNumMat = new THREE.MeshStandardMaterial({
        map: opts.backNumTex || null,
        transparent: true,
        depthWrite: false,
        alphaTest: 0.08,
        roughness: 0.78,
        metalness: 0.0,
        envMapIntensity: 0.25,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
      });
      backNumMesh = new THREE.Mesh(parts.backNumGeo, backNumMat);
      backNumMesh.position.set(0, 0.084, -0.062);
      backNumMesh.rotation.y = Math.PI;
      backNumMesh.visible = Boolean(opts.backNumTex);
      upperBody.add(backNumMesh);
    }

    const shinMeshes = [];
    const sockTrimMeshes = [];
    const thighMeshes = [];
    const bootMeshes = [];
    const buildLegRig = (offsetX) => {
      const hip = new THREE.Group();
      hip.position.set(offsetX, 0.148, 0);
      const thigh = new THREE.Mesh(parts.thighGeo, initSkinMat);
      thigh.castShadow = false;
      thighMeshes.push(thigh);
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.set(0, -0.072, 0);
      if (parts.kneeJointGeo) {
        const kneeBall = new THREE.Mesh(parts.kneeJointGeo, initSkinMat);
        thighMeshes.push(kneeBall);
        knee.add(kneeBall);
      }
      const shin = new THREE.Mesh(parts.shinGeo, initSocksMat);
      shin.castShadow = false;
      shinMeshes.push(shin);
      knee.add(shin);

      const sockTrim = new THREE.Mesh(parts.sockTrimGeo, initTrimMat);
      sockTrimMeshes.push(sockTrim);
      knee.add(sockTrim);

      const ankle = new THREE.Group();
      ankle.position.set(0, -0.068, 0);
      if (parts.ankleJointGeo) {
        const ankleBall = new THREE.Mesh(parts.ankleJointGeo, initSocksMat);
        shinMeshes.push(ankleBall);
        ankle.add(ankleBall);
      }
      const bHeel = new THREE.Mesh(parts.bootHeelGeo, initBootMat);
      const bToe = new THREE.Mesh(parts.bootToeGeo, initBootMat);
      const bSole = new THREE.Mesh(parts.bootSoleGeo, parts.soleMat);
      ankle.add(bHeel);
      ankle.add(bToe);
      ankle.add(bSole);
      bootMeshes.push(bHeel, bToe);
      knee.add(ankle);

      hip.add(knee);
      bodyRoot.add(hip);
      return { hip, knee, ankle };
    };
    const leftLegRig = buildLegRig(-0.038);
    const rightLegRig = buildLegRig(0.038);

    const shoulderMeshes = [];
    const cuffMeshes = [];
    const handMeshes = [];
    const foreArmMeshes = [];
    const buildArmRig = (offsetX, tiltZ, withArmband) => {
      const arm = new THREE.Group();
      arm.position.set(offsetX, 0.144, 0);
      arm.rotation.z = tiltZ;
      const shoulder = new THREE.Mesh(parts.shoulderGeo, initSleeveMat);
      shoulderMeshes.push(shoulder);
      arm.add(shoulder);
      const sleeve = new THREE.Mesh(parts.sleeveGeo, initSleeveMat);
      arm.add(sleeve);
      const cuff = new THREE.Mesh(parts.cuffGeo, initTrimMat);
      cuffMeshes.push(cuff);
      arm.add(cuff);
      if (withArmband) {
        const band = new THREE.Mesh(parts.armbandGeo, parts.armbandMat);
        arm.add(band);
      }
      const elbow = new THREE.Group();
      elbow.position.set(0, -0.056, 0);
      const initForeMat = isGk ? teamMats.gkSleeve : initSkinMat;
      if (parts.elbowJointGeo) {
        const elbowBall = new THREE.Mesh(parts.elbowJointGeo, initForeMat);
        foreArmMeshes.push(elbowBall);
        elbow.add(elbowBall);
      }
      const foreArm = new THREE.Mesh(parts.foreArmGeo, initForeMat);
      foreArmMeshes.push(foreArm);
      elbow.add(foreArm);
      const hand = new THREE.Mesh(parts.handGeo, initSkinMat);
      hand.visible = !isGk;
      handMeshes.push(hand);
      elbow.add(hand);
      const glove = new THREE.Mesh(parts.gloveGeo, teamMats.gkGlove);
      glove.visible = isGk;
      elbow.add(glove);
      arm.add(elbow);
      upperBody.add(arm);
      return { arm, elbow, sleeve, foreArm, glove };
    };
    const leftArmRig = buildArmRig(-0.102, 0.12, Boolean(opts.isCaptain));
    const rightArmRig = buildArmRig(0.102, -0.12, false);

    // 頭部：B案バランス寄りデフォルメ（1.35倍スケールで全15種髪型・ヒゲ・顔パーツの相対配置を無誤差で拡大）
    const headGroup = new THREE.Group();
    headGroup.position.y = 0.160;
    headGroup.scale.setScalar(1.35);
    headGroup.rotation.order = 'YXZ';
    upperBody.add(headGroup);

    const neck = new THREE.Mesh(parts.neckGeo, initSkinMat);
    neck.position.y = 0.010;
    headGroup.add(neck);

    const head = new THREE.Mesh(parts.headGeo, initSkinMat);
    head.position.y = 0.058;
    head.castShadow = castShadow;
    headGroup.add(head);

    const earL = new THREE.Mesh(parts.earGeo, initSkinMat);
    earL.position.set(-0.055, 0.056, -0.002);
    headGroup.add(earL);
    const earR = new THREE.Mesh(parts.earGeo, initSkinMat);
    earR.position.set(0.055, 0.056, -0.002);
    headGroup.add(earR);

    let faceMesh = null;
    if (parts.faceGeo) {
      const initFaceMat = opts.faceMat || parts.faceMat;
      if (initFaceMat) {
        faceMesh = new THREE.Mesh(parts.faceGeo, initFaceMat);
        faceMesh.position.y = 0.058;
        headGroup.add(faceMesh);
      }
    }

    const headbandMesh = new THREE.Mesh(parts.headbandGeo, parts.headbandMat);
    headbandMesh.position.set(0, 0.080, 0.001);
    headbandMesh.rotation.x = -0.20;
    headbandMesh.visible = (opts.accessories === 'band');
    headGroup.add(headbandMesh);

    const hairAnchor = new THREE.Group();
    hairAnchor.position.y = 0.059;
    headGroup.add(hairAnchor);

    let curHairMat = initHairMat;
    let curHairStyle = opts.isBald ? 'bald' : (typeof opts.hairStyle === 'string' ? opts.hairStyle : 'short');
    let curHairSub = buildPlayerHairStyleGroup(THREE, parts, curHairStyle, curHairMat);
    hairAnchor.add(curHairSub);
    hairAnchor.visible = !opts.isBald && curHairStyle !== 'bald';

    const setHairStyle = (nextStyle) => {
      const st = String(nextStyle || 'short');
      if (st === curHairStyle) return;
      curHairStyle = st;
      if (curHairSub && curHairSub.parent === hairAnchor) {
        hairAnchor.remove(curHairSub);
      }
      curHairSub = buildPlayerHairStyleGroup(THREE, parts, curHairStyle, curHairMat);
      hairAnchor.add(curHairSub);
      hairAnchor.visible = curHairStyle !== 'bald';
    };

    const hair = {
      get visible() { return hairAnchor.visible; },
      set visible(v) { hairAnchor.visible = Boolean(v) && curHairStyle !== 'bald'; },
      get material() { return curHairMat; },
      set material(m) {
        curHairMat = m;
        const list = curHairSub && curHairSub.userData && curHairSub.userData.hairMeshes;
        if (Array.isArray(list)) {
          for (let k = 0; k < list.length; k++) list[k].material = m;
        }
      },
      setStyle: setHairStyle
    };

    if (typeof opts.heightScale === 'number' && Number.isFinite(opts.heightScale)) {
      const hs = Math.max(0.92, Math.min(1.08, opts.heightScale));
      const bs = 1.0 + (hs - 1.0) * 0.55;
      rig.scale.set(bs, hs, bs);
    }

    let ring = null;
    let ringMat = null;
    if (opts.includeRing) {
      ringMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(opts.secHex || '#ffffff'),
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide
      });
      ring = new THREE.Mesh(parts.ringGeo, ringMat);
      ring.position.y = 0.018;
      g.add(ring);
    }

    let contactShadow = null;
    if (opts.includeContactShadow !== false && parts.contactTex) {
      const csMat = new THREE.MeshBasicMaterial({
        map: parts.contactTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false
      });
      contactShadow = new THREE.Mesh(parts.contactGeo, csMat);
      contactShadow.position.y = 0.011;
      contactShadow.renderOrder = 2;
      g.add(contactShadow);
    }

    return {
      group: g,
      rig,
      bodyRoot,
      upperBody,
      headGroup,
      torso,
      collar,
      backNumMesh,
      backNumMat,
      shorts,
      head,
      faceMesh,
      headbandMesh,
      hairMesh: hair,
      skinExtraMeshes: [neck, earL, earR],
      thighMeshes,
      shinMeshes,
      sockTrimMeshes,
      bootMeshes,
      sleeveMeshes: [leftArmRig.sleeve, rightArmRig.sleeve, ...shoulderMeshes],
      cuffMeshes,
      foreArmMeshes,
      handMeshes,
      gloveMeshes: [leftArmRig.glove, rightArmRig.glove],
      leftLeg: leftLegRig.hip,
      rightLeg: rightLegRig.hip,
      leftKnee: leftLegRig.knee,
      rightKnee: rightLegRig.knee,
      leftAnkle: leftLegRig.ankle,
      rightAnkle: rightLegRig.ankle,
      leftArm: leftArmRig.arm,
      rightArm: rightArmRig.arm,
      leftElbow: leftArmRig.elbow,
      rightElbow: rightArmRig.elbow,
      ring,
      ringMat,
      contactShadow
    };
  }

  function createGlbPlayerMeshNode(THREE, glbTemplate, parts, teamMats, opts = {}) {
    const isGk = Boolean(opts.isGk);
    const g = new THREE.Group();
    const rig = new THREE.Group();
    rig.rotation.order = 'YXZ';
    g.add(rig);

    const bodyRoot = new THREE.Group();
    bodyRoot.rotation.order = 'YXZ';
    rig.add(bodyRoot);

    const glbRoot = cloneSkinnedPlayerGltf(THREE, glbTemplate.scene);
    bodyRoot.add(glbRoot);

    const initBodyMat = isGk ? teamMats.gkBody : teamMats.fieldBody;
    const initShortsMat = isGk ? teamMats.gkShorts : teamMats.fieldShorts;
    const initSleeveMat = isGk ? teamMats.gkSleeve : teamMats.fieldSleeve;
    const initSocksMat = isGk ? teamMats.gkSocks : teamMats.fieldSocks;
    const initTrimMat = isGk ? teamMats.gkShorts : teamMats.fieldShorts;
    const initSkinMat = opts.skinMat;
    const initHairMat = opts.hairMat;
    const initBootMat = opts.bootMat || parts.bootMat;
    const initBootSoleMat = opts.bootSoleMat || (glbTemplate && glbTemplate.hasVertexColors ? parts.glbSoleMat : parts.soleMat);

    const initSleeveStyle = (opts.sleeveStyle === 'long' || opts.sleeveStyle === 'inner') ? opts.sleeveStyle : (isGk ? 'long' : 'short');
    const initInnerShorts = Boolean(opts.innerShorts);
    const initInnerArmMat = isGk ? (teamMats.gkInnerArm || initSleeveMat) : (teamMats.fieldInnerArm || initSleeveMat);
    const initInnerShortsMat = isGk ? (teamMats.gkInnerShorts || initShortsMat) : (teamMats.fieldInnerShorts || initShortsMat);

    let torso = null;
    let collar = null;
    let shorts = null;
    let skinMesh = null;
    const sleeveMeshes = [];
    const sleeveCuffMeshes = [];
    const longSleeveMeshes = [];
    const longSleeveCuffMeshes = [];
    const foreArmMeshes = [];
    const innerShortsMeshes = [];
    const shinMeshes = [];
    const sockTrimMeshes = [];
    const bootMeshes = [];
    const gloveMeshes = [];
    const bones = {};

    glbRoot.traverse((obj) => {
      if (obj.isBone && obj.name) {
        bones[obj.name] = obj;
      }
      if (!obj.isSkinnedMesh) return;
      const mName = (obj.userData && obj.userData.origMatName) || (obj.material && obj.material.name) || '';
      if (mName === 'Mat_Jersey') {
        obj.material = initBodyMat;
        torso = obj;
      } else if (mName === 'Mat_Collar') {
        obj.material = initTrimMat;
        collar = obj;
      } else if (mName === 'Mat_Sleeve') {
        obj.material = initSleeveMat;
        obj.visible = (initSleeveStyle !== 'long');
        sleeveMeshes.push(obj);
      } else if (mName === 'Mat_SleeveCuff') {
        obj.material = initTrimMat;
        obj.visible = (initSleeveStyle !== 'long');
        sleeveCuffMeshes.push(obj);
      } else if (mName === 'Mat_LongSleeve') {
        obj.material = initSleeveMat;
        obj.visible = (initSleeveStyle === 'long');
        longSleeveMeshes.push(obj);
      } else if (mName === 'Mat_LongSleeveCuff') {
        obj.material = initTrimMat;
        obj.visible = (initSleeveStyle === 'long');
        longSleeveCuffMeshes.push(obj);
      } else if (mName === 'Mat_ForeArm') {
        obj.material = initSleeveStyle === 'inner' ? initInnerArmMat : (initSleeveStyle === 'long' ? initSleeveMat : initSkinMat);
        foreArmMeshes.push(obj);
      } else if (mName === 'Mat_InnerShorts') {
        obj.material = initInnerShorts ? initInnerShortsMat : initSkinMat;
        innerShortsMeshes.push(obj);
      } else if (mName === 'Mat_Shorts') {
        obj.material = initShortsMat;
        shorts = obj;
      } else if (mName === 'Mat_Skin') {
        obj.material = initSkinMat;
        skinMesh = obj;
      } else if (mName === 'Mat_Socks') {
        obj.material = initSocksMat;
        shinMeshes.push(obj);
      } else if (mName === 'Mat_SockTrim') {
        obj.material = initTrimMat;
        sockTrimMeshes.push(obj);
      } else if (mName === 'Mat_Boot') {
        obj.material = initBootMat;
        bootMeshes.push(obj);
      } else if (mName === 'Mat_BootSole') {
        obj.material = initBootSoleMat;
      } else if (mName === 'Mat_Glove') {
        obj.material = teamMats.gkGlove;
        obj.visible = isGk;
        gloveMeshes.push(obj);
      }
    });

    // 背番号を Chest ボーン背面（肩甲骨中央）へ曲面フィット直結（走行・ひねり・ダイブに完全追従）
    let backNumMesh = null;
    let backNumMat = null;
    if (opts.includeBackNum !== false) {
      backNumMat = new THREE.MeshStandardMaterial({
        map: opts.backNumTex || null,
        transparent: true,
        depthWrite: false,
        alphaTest: 0.08,
        roughness: 0.78,
        metalness: 0.0,
        envMapIntensity: 0.25,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
      });
      backNumMesh = new THREE.Mesh(parts.glbBackNumGeo || parts.backNumGeo, backNumMat);
      backNumMesh.rotation.y = Math.PI;
      backNumMesh.visible = Boolean(opts.backNumTex);
      if (bones.Chest) {
        backNumMesh.position.set(0, 0.011, -0.0452);
        bones.Chest.add(backNumMesh);
      } else {
        backNumMesh.position.set(0, 0.321, -0.0452);
        bodyRoot.add(backNumMesh);
      }
    }

    // キャプテンマーク（左二の腕 UpperArm_L へ直結・半袖/長袖どちらでも密着）
    let captainArmbandMesh = null;
    if (bones.UpperArm_L && parts.glbArmbandGeo && parts.armbandMat) {
      captainArmbandMesh = new THREE.Mesh(parts.glbArmbandGeo, parts.armbandMat);
      captainArmbandMesh.position.set(0, 0.036, 0);
      captainArmbandMesh.visible = Boolean(opts.isCaptain);
      bones.UpperArm_L.add(captainArmbandMesh);
    }

    // 手首テーピング／スポーツリストバンド（左右 ForeArm ボーン手首直前へ直結・長袖/GK時は自動非表示）
    let wristTapeL = null;
    let wristTapeR = null;
    if (parts.glbWristTapeGeo && parts.wristTapeWhiteMat) {
      if (bones.ForeArm_L) {
        wristTapeL = new THREE.Mesh(parts.glbWristTapeGeo, parts.wristTapeWhiteMat);
        wristTapeL.position.set(0, 0.0475, 0);
        wristTapeL.visible = false;
        bones.ForeArm_L.add(wristTapeL);
      }
      if (bones.ForeArm_R) {
        wristTapeR = new THREE.Mesh(parts.glbWristTapeGeo, parts.wristTapeWhiteMat);
        wristTapeR.position.set(0, 0.0475, 0);
        wristTapeR.visible = false;
        bones.ForeArm_R.add(wristTapeR);
      }
    }

    // 頭部装飾（顔デカール・ヘッドバンド・全15種3D毛束髪型）を約2.95頭身GLB頭メッシュと完全同一形状(scale 1.32)で密着装着
    const headDecorGroup = new THREE.Group();
    headDecorGroup.position.set(0, 0.0860, 0);
    headDecorGroup.scale.setScalar(1.32);
    if (bones.Head) {
      bones.Head.add(headDecorGroup);
    } else {
      headDecorGroup.position.set(0, 0.4420, 0);
      bodyRoot.add(headDecorGroup);
    }

    let faceMesh = null;
    if (parts.faceGeo) {
      const initFaceMat = opts.faceMat || parts.faceMat;
      if (initFaceMat) {
        faceMesh = new THREE.Mesh(parts.faceGeo, initFaceMat);
        faceMesh.position.set(0, 0, 0.0008);
        headDecorGroup.add(faceMesh);
      }
    }

    const headbandMesh = new THREE.Mesh(parts.headbandGeo, parts.headbandMat);
    headbandMesh.position.set(0, 0.022, 0.0012);
    headbandMesh.rotation.x = -0.19;
    headbandMesh.visible = Boolean(opts.headband) || (opts.accessories === 'band');
    headDecorGroup.add(headbandMesh);

    const hairAnchor = new THREE.Group();
    hairAnchor.position.set(0, 0.002, 0);
    headDecorGroup.add(hairAnchor);

    let curHairMat = initHairMat;
    let curHairStyle = opts.isBald ? 'bald' : (typeof opts.hairStyle === 'string' ? opts.hairStyle : 'short');
    let curHairSub = buildPlayerHairStyleGroup(THREE, parts, curHairStyle, curHairMat);
    hairAnchor.add(curHairSub);
    hairAnchor.visible = !opts.isBald && curHairStyle !== 'bald';

    const setHairStyle = (nextStyle) => {
      const st = String(nextStyle || 'short');
      if (st === curHairStyle) return;
      curHairStyle = st;
      if (curHairSub && curHairSub.parent === hairAnchor) {
        hairAnchor.remove(curHairSub);
      }
      curHairSub = buildPlayerHairStyleGroup(THREE, parts, curHairStyle, curHairMat);
      hairAnchor.add(curHairSub);
      hairAnchor.visible = curHairStyle !== 'bald';
    };

    const hair = {
      get visible() { return hairAnchor.visible; },
      set visible(v) { hairAnchor.visible = Boolean(v) && curHairStyle !== 'bald'; },
      get material() { return curHairMat; },
      set material(m) {
        curHairMat = m;
        const list = curHairSub && curHairSub.userData && curHairSub.userData.hairMeshes;
        if (Array.isArray(list)) {
          for (let k = 0; k < list.length; k++) list[k].material = m;
        }
      },
      setStyle: setHairStyle
    };

    // スローイン両手ロック用ソケットを Hand_L / Hand_R ボーン先端へ装着
    const throwHandAnchors = [];
    if (bones.Hand_L && bones.Hand_R) {
      const aL = new THREE.Object3D();
      aL.position.set(0, 0.022, 0);
      bones.Hand_L.add(aL);
      const aR = new THREE.Object3D();
      aR.position.set(0, 0.022, 0);
      bones.Hand_R.add(aR);
      throwHandAnchors.push(aL, aR);
    }

    // AnimationMixer + 全24クリップを事前バインド
    const mixer = new THREE.AnimationMixer(glbRoot);
    const actions = {};
    const clipMap = glbTemplate.clipMap || {};
    const clipNames = Object.keys(clipMap);
    for (let ci = 0; ci < clipNames.length; ci++) {
      const cname = clipNames[ci];
      const actObj = mixer.clipAction(clipMap[cname]);
      actions[cname] = actObj;
    }
    const initClip = actions.idle || actions[clipNames[0]] || null;
    if (initClip) {
      initClip.reset().play();
      mixer.update(0.001);
    }

    if (typeof opts.heightScale === 'number' && Number.isFinite(opts.heightScale)) {
      const hs = Math.max(0.92, Math.min(1.08, opts.heightScale));
      const bs = 1.0 + (hs - 1.0) * 0.55;
      rig.scale.set(bs, hs, bs);
    }

    let ring = null;
    let ringMat = null;
    if (opts.includeRing) {
      ringMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(opts.secHex || '#ffffff'),
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide
      });
      ring = new THREE.Mesh(parts.ringGeo, ringMat);
      ring.position.y = 0.018;
      g.add(ring);
    }

    let contactShadow = null;
    if (opts.includeContactShadow !== false && parts.contactTex) {
      const csMat = new THREE.MeshBasicMaterial({
        map: parts.contactTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false
      });
      contactShadow = new THREE.Mesh(parts.contactGeo, csMat);
      contactShadow.position.y = 0.011;
      contactShadow.renderOrder = 2;
      g.add(contactShadow);
    }

    return {
      isGlbPlayer: true,
      group: g,
      rig,
      bodyRoot,
      glbRoot,
      mixer,
      actions,
      curClipName: initClip ? 'idle' : '',
      curAction: initClip,
      bones,
      throwHandAnchors,
      upperBody: null,
      headGroup: bones.Head || null,
      torso,
      collar,
      backNumMesh,
      backNumMat,
      shorts,
      head: skinMesh,
      faceMesh,
      headbandMesh,
      captainArmbandMesh,
      wristTapeL,
      wristTapeR,
      partsRef: parts,
      isCaptain: Boolean(opts.isCaptain),
      wristTape: opts.wristTape || 'none',
      wristTapeColor: opts.wristTapeColor || '#f8fafc',
      headband: Boolean(opts.headband) || (opts.accessories === 'band'),
      headbandColor: opts.headbandColor || '#1e293b',
      hairMesh: hair,
      skinExtraMeshes: skinMesh ? [skinMesh] : [],
      thighMeshes: [],
      shinMeshes,
      sockTrimMeshes,
      bootMeshes,
      sleeveMeshes,
      sleeveCuffMeshes,
      longSleeveMeshes,
      longSleeveCuffMeshes,
      innerShortsMeshes,
      sleeveStyle: initSleeveStyle,
      innerShorts: initInnerShorts,
      cuffMeshes: [],
      foreArmMeshes,
      handMeshes: [],
      gloveMeshes,
      leftLeg: null,
      rightLeg: null,
      leftKnee: null,
      rightKnee: null,
      leftAnkle: null,
      rightAnkle: null,
      leftArm: null,
      rightArm: null,
      leftElbow: null,
      rightElbow: null,
      ring,
      ringMat,
      contactShadow
    };
  }

  function applyPlayerWearStyle3d(node, skinMat) {
    if (!node || !node.teamMats) return;
    const tm = node.teamMats;
    const isGk = Boolean(node.isGk);
    const st = (node.sleeveStyle === 'long' || node.sleeveStyle === 'inner') ? node.sleeveStyle : 'short';
    const hasSpats = Boolean(node.innerShorts);
    const slMat = isGk ? tm.gkSleeve : tm.fieldSleeve;
    const trimMat = isGk ? tm.gkShorts : tm.fieldShorts;
    const innerArmMat = isGk ? (tm.gkInnerArm || slMat) : (tm.fieldInnerArm || slMat);
    const innerShortsMat = isGk ? (tm.gkInnerShorts || trimMat) : (tm.fieldInnerShorts || trimMat);
    const isLong = st === 'long';
    const isInner = st === 'inner';

    if (node.isGlbPlayer) {
      if (node.sleeveMeshes) node.sleeveMeshes.forEach(m => { if (m) { m.material = slMat; m.visible = !isLong; } });
      if (node.sleeveCuffMeshes) node.sleeveCuffMeshes.forEach(m => { if (m) { m.material = trimMat; m.visible = !isLong; } });
      if (node.longSleeveMeshes) node.longSleeveMeshes.forEach(m => { if (m) { m.material = slMat; m.visible = isLong; } });
      if (node.longSleeveCuffMeshes) node.longSleeveCuffMeshes.forEach(m => { if (m) { m.material = trimMat; m.visible = isLong; } });
      if (node.foreArmMeshes) {
        const fm = isInner ? innerArmMat : (isLong ? slMat : skinMat);
        if (fm) node.foreArmMeshes.forEach(m => { if (m) m.material = fm; });
      }
      if (node.innerShortsMeshes) {
        const im = hasSpats ? innerShortsMat : skinMat;
        if (im) node.innerShortsMeshes.forEach(m => { if (m) m.material = im; });
      }
      if (node.captainArmbandMesh) {
        node.captainArmbandMesh.visible = Boolean(node.isCaptain);
      }
      const pr = node.partsRef;
      const teamAccMat = isGk ? (tm.gkAccessoryMat || tm.gkBody) : (tm.fieldAccessoryMat || tm.fieldBody);
      if (node.wristTapeL || node.wristTapeR) {
        const canTape = !isGk && !isLong;
        const wt = canTape ? (node.wristTape || 'none') : 'none';
        const wtc = node.wristTapeColor || '#f8fafc';
        const tapeMat = (wtc === 'team')
          ? teamAccMat
          : ((wtc === '#111827' && pr && pr.wristTapeDarkMat) ? pr.wristTapeDarkMat : (pr && pr.wristTapeWhiteMat) || teamAccMat);
        if (node.wristTapeL) {
          node.wristTapeL.visible = (wt === 'left' || wt === 'both');
          if (tapeMat) node.wristTapeL.material = tapeMat;
        }
        if (node.wristTapeR) {
          node.wristTapeR.visible = (wt === 'right' || wt === 'both');
          if (tapeMat) node.wristTapeR.material = tapeMat;
        }
      }
      if (node.headbandMesh) {
        const showHb = Boolean(node.headband);
        node.headbandMesh.visible = showHb;
        if (showHb && pr) {
          const hbc = node.headbandColor || '#1e293b';
          node.headbandMesh.material = (hbc === 'team')
            ? teamAccMat
            : (hbc === '#f8fafc' ? (pr.headbandWhiteMat || pr.headbandMat) : pr.headbandMat);
        }
      }
    } else if (node.foreArmMeshes) {
      const fm = (isGk || isLong) ? slMat : (isInner ? innerArmMat : skinMat);
      if (fm) node.foreArmMeshes.forEach(m => { if (m) m.material = fm; });
    }
  }

  function drawSeamlessSkyCloudPuff(ctx, W, cx, cy, rx, ry, colorTop, colorBot) {
    const offsets = [-W, 0, W];
    for (let i = 0; i < offsets.length; i++) {
      const x = cx + offsets[i];
      if (x + rx < -4 || x - rx > W + 4) continue;
      ctx.save();
      ctx.translate(x, cy);
      ctx.scale(1, ry / Math.max(1, rx));
      const g = ctx.createRadialGradient(0, -rx * 0.22, rx * 0.08, 0, 0, rx);
      g.addColorStop(0.0, colorTop);
      g.addColorStop(0.62, colorBot);
      g.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function ensureSkyGradientTexture(THREE, presetOverride) {
    const preset = normalizeTimePreset(presetOverride || activeTimePreset);
    if (skyDomeTextureCache[preset]) {
      cachedSkyGradientTexture = skyDomeTextureCache[preset];
      return skyDomeTextureCache[preset];
    }
    if (typeof document === 'undefined') return null;

    // 512x256 軽量プロシージャル雲付きスカイドーム（横シームレス・低メモリ）
    const W = 512;
    const H = 256;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // 1. 時間帯別ベース空グラデーション（y=0: 天頂, y=128: 地平線, y=256: 下側）
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    if (preset === 'day') {
      grad.addColorStop(0.00, '#367fd2');
      grad.addColorStop(0.22, '#5ca3e8');
      grad.addColorStop(0.41, '#98caf5');
      grad.addColorStop(0.495, '#d5eafb');
      grad.addColorStop(0.53, '#dce8f2');
      grad.addColorStop(0.64, '#a6bcc9');
      grad.addColorStop(1.00, '#6e828f');
    } else if (preset === 'evening') {
      grad.addColorStop(0.00, '#2a4072');
      grad.addColorStop(0.18, '#4a5489');
      grad.addColorStop(0.34, '#926787');
      grad.addColorStop(0.44, '#db8472');
      grad.addColorStop(0.498, '#f8b36d');
      grad.addColorStop(0.54, '#d98f6a');
      grad.addColorStop(0.66, '#76565a');
      grad.addColorStop(1.00, '#342c3c');
    } else {
      grad.addColorStop(0.00, '#0d182c');
      grad.addColorStop(0.24, '#152540');
      grad.addColorStop(0.42, '#223859');
      grad.addColorStop(0.495, '#344c6c');
      grad.addColorStop(0.535, '#2b3d54');
      grad.addColorStop(0.66, '#182436');
      grad.addColorStop(1.00, '#101824');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // 2. 太陽・夕日グロー / ナイター地平線の都市明かり＆星空
    let seed = preset === 'day' ? 104729 : (preset === 'evening' ? 224737 : 350377);
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    if (preset === 'day') {
      const sunX = W * 0.28;
      const sunY = H * 0.28;
      const sunG = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 108);
      sunG.addColorStop(0.0, 'rgba(255, 253, 240, 0.92)');
      sunG.addColorStop(0.22, 'rgba(255, 248, 220, 0.42)');
      sunG.addColorStop(0.65, 'rgba(218, 238, 255, 0.12)');
      sunG.addColorStop(1.0, 'rgba(218, 238, 255, 0.0)');
      ctx.fillStyle = sunG;
      ctx.fillRect(0, 0, W, H * 0.6);
    } else if (preset === 'evening') {
      const sunX = W * 0.24;
      const sunY = H * 0.465;
      const sunG = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 165);
      sunG.addColorStop(0.0, 'rgba(255, 244, 206, 0.95)');
      sunG.addColorStop(0.18, 'rgba(255, 200, 126, 0.68)');
      sunG.addColorStop(0.48, 'rgba(246, 146, 106, 0.28)');
      sunG.addColorStop(1.0, 'rgba(246, 146, 106, 0.0)');
      ctx.fillStyle = sunG;
      ctx.fillRect(0, 0, W, H * 0.65);
    } else {
      // ナイター：上空の控えめな星空＋地平線の温かな街明かり帯
      for (let i = 0; i < 95; i++) {
        const sx = rnd() * W;
        const sy = 6 + rnd() * (H * 0.34);
        const r = 0.55 + rnd() * 0.9;
        const a = 0.22 + rnd() * 0.48;
        ctx.fillStyle = `rgba(225, 238, 255, ${a.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // 地平線の都市光害グロー（全周のベース＋数箇所の明るい街区）
      const horizonGlow = ctx.createLinearGradient(0, H * 0.40, 0, H * 0.55);
      horizonGlow.addColorStop(0.0, 'rgba(130, 108, 80, 0.0)');
      horizonGlow.addColorStop(0.62, 'rgba(148, 118, 84, 0.22)');
      horizonGlow.addColorStop(0.84, 'rgba(165, 130, 88, 0.30)');
      horizonGlow.addColorStop(1.0, 'rgba(54, 72, 96, 0.0)');
      ctx.fillStyle = horizonGlow;
      ctx.fillRect(0, H * 0.40, W, H * 0.15);

      for (let i = 0; i < 6; i++) {
        const gx = (i + 0.3 + rnd() * 0.4) * (W / 6);
        const gy = H * 0.498;
        const cg = ctx.createRadialGradient(gx, gy, 3, gx, gy, 56 + rnd() * 24);
        cg.addColorStop(0.0, 'rgba(220, 178, 116, 0.32)');
        cg.addColorStop(0.55, 'rgba(145, 120, 92, 0.12)');
        cg.addColorStop(1.0, 'rgba(145, 120, 92, 0.0)');
        ctx.fillStyle = cg;
        ctx.fillRect(0, H * 0.38, W, H * 0.18);
      }
    }

    // 3. プロシージャル積雲レイヤー（遠景薄雲＋中空の立体雲）
    const cloudCount = preset === 'night' ? 14 : 20;
    for (let c = 0; c < cloudCount; c++) {
      const isFarBand = c < Math.floor(cloudCount * 0.45);
      const cx = (c / cloudCount) * W + (rnd() - 0.5) * 26;
      const cy = isFarBand
        ? (H * 0.40 + rnd() * (H * 0.075))
        : (H * 0.17 + rnd() * (H * 0.22));
      const baseRx = isFarBand ? (24 + rnd() * 24) : (18 + rnd() * 20);
      const baseRy = isFarBand ? (5 + rnd() * 4.5) : (7 + rnd() * 6.5);
      const puffs = isFarBand ? 4 : 6;

      let shadowCol;
      let mainTopCol;
      let mainBotCol;
      if (preset === 'day') {
        shadowCol = 'rgba(170, 198, 224, 0.38)';
        mainTopCol = isFarBand ? 'rgba(255, 255, 255, 0.68)' : 'rgba(255, 255, 255, 0.88)';
        mainBotCol = isFarBand ? 'rgba(228, 240, 252, 0.32)' : 'rgba(218, 234, 248, 0.46)';
      } else if (preset === 'evening') {
        shadowCol = 'rgba(92, 72, 114, 0.46)';
        mainTopCol = isFarBand ? 'rgba(255, 214, 158, 0.72)' : 'rgba(255, 192, 140, 0.78)';
        mainBotCol = isFarBand ? 'rgba(228, 134, 116, 0.34)' : 'rgba(176, 108, 126, 0.40)';
      } else {
        shadowCol = 'rgba(20, 34, 56, 0.42)';
        mainTopCol = isFarBand ? 'rgba(72, 96, 128, 0.34)' : 'rgba(56, 82, 116, 0.38)';
        mainBotCol = isFarBand ? 'rgba(52, 72, 100, 0.16)' : 'rgba(38, 58, 86, 0.18)';
      }

      // 雲底の柔らかい影
      drawSeamlessSkyCloudPuff(ctx, W, cx, cy + baseRy * 0.36, baseRx * 1.05, baseRy * 0.72, shadowCol, 'rgba(0,0,0,0)');
      // 積雲パフの重ね塗り
      for (let p = 0; p < puffs; p++) {
        const t = (p / Math.max(1, puffs - 1)) - 0.5;
        const px = cx + t * baseRx * 1.45 + (rnd() - 0.5) * 6;
        const arch = 1.0 - Math.abs(t) * 1.1;
        const py = cy - arch * baseRy * 0.55 + (rnd() - 0.5) * 2.5;
        const prx = baseRx * (0.48 + arch * 0.36) * (0.85 + rnd() * 0.3);
        const pry = baseRy * (0.52 + arch * 0.42) * (0.85 + rnd() * 0.25);
        drawSeamlessSkyCloudPuff(ctx, W, px, py, prx, pry, mainTopCol, mainBotCol);
      }
    }

    // 地平線付近の薄い霞ブレンド（フォグとスカイドームを滑らかに繋ぐ）
    const mistG = ctx.createLinearGradient(0, H * 0.44, 0, H * 0.56);
    if (preset === 'day') {
      mistG.addColorStop(0.0, 'rgba(205, 226, 242, 0.0)');
      mistG.addColorStop(0.5, 'rgba(205, 226, 242, 0.42)');
      mistG.addColorStop(1.0, 'rgba(205, 226, 242, 0.0)');
    } else if (preset === 'evening') {
      mistG.addColorStop(0.0, 'rgba(206, 140, 114, 0.0)');
      mistG.addColorStop(0.5, 'rgba(206, 140, 114, 0.38)');
      mistG.addColorStop(1.0, 'rgba(206, 140, 114, 0.0)');
    } else {
      mistG.addColorStop(0.0, 'rgba(28, 44, 68, 0.0)');
      mistG.addColorStop(0.5, 'rgba(28, 44, 68, 0.42)');
      mistG.addColorStop(1.0, 'rgba(28, 44, 68, 0.0)');
    }
    ctx.fillStyle = mistG;
    ctx.fillRect(0, H * 0.44, W, H * 0.12);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    if ('encoding' in tex && THREE.sRGBEncoding !== undefined) {
      tex.encoding = THREE.sRGBEncoding;
    }
    tex.needsUpdate = true;
    skyDomeTextureCache[preset] = tex;
    cachedSkyGradientTexture = tex;
    return tex;
  }

  function createNightSkyDome(THREE, presetOverride) {
    const preset = normalizeTimePreset(presetOverride || activeTimePreset);
    const tex = ensureSkyGradientTexture(THREE, preset);
    if (!tex) return null;
    const geo = new THREE.SphereGeometry(185, 24, 14);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false
    });
    const dome = new THREE.Mesh(geo, mat);
    dome.name = 'NightSkyDome';
    dome.renderOrder = -10;
    return dome;
  }

  function applyNightLighting(presetOverride) {
    if (!scene || !window.THREE) return;
    const THREE = window.THREE;
    const preset = normalizeTimePreset(presetOverride || activeTimePreset);
    activeTimePreset = preset;
    const envTex = ensureNightEnvMap(THREE, preset);

    if (lightingGroup) {
      scene.remove(lightingGroup);
      disposeGroup(lightingGroup);
    }
    lightingGroup = new THREE.Group();

    const isMatch = activeMode === 'match';
    const isSeatMap = activeMode === 'seatmap';
    const isPreviewLike = !isMatch && !isSeatMap;

    // 時間帯ごとのベースカラー・フォグ・露出・ライト設計（白飛びせず立体感と発色が出る調整）
    let bgHex = 0x162336;
    let fogHex = 0x1b2c44;
    let fogDensity = isMatch ? 0.0024 : 0.0028;
    let exposure = isSeatMap ? 1.12 : (isMatch ? 1.08 : 1.04);
    let hemiSky = 0x94b8e2;
    let hemiGround = 0x283846;
    let hemiInt = isSeatMap ? 0.74 : (isMatch ? 0.84 : 0.68);
    let keyColor = 0xfff4de;
    let keyInt = isSeatMap ? 1.32 : (isMatch ? 1.38 : 1.34);
    let keyPos = [isMatch ? 14 : 22, isMatch ? 48 : 34, isMatch ? 12 : 18];
    let rimColor = 0x6ea0e6;
    let rimInt = isMatch ? 0.74 : 0.64;
    let rimPos = [-22, 18, -20];
    let pitchLightColor = 0xfff3d8;
    let pitchLightInt = isSeatMap ? 1.18 : (isMatch ? 1.02 : 0.96);

    if (preset === 'day') {
      bgHex = 0x8abce6;
      fogHex = 0x9ec6e6;
      fogDensity = isMatch ? 0.0016 : 0.0019;
      exposure = isSeatMap ? 1.00 : (isMatch ? 0.98 : 0.94);
      hemiSky = 0xc6e2ff;
      hemiGround = 0x394d3d;
      hemiInt = isSeatMap ? 0.74 : (isMatch ? 0.82 : 0.66);
      keyColor = 0xfff5e0;
      keyInt = isSeatMap ? 1.20 : (isMatch ? 1.28 : 1.18);
      keyPos = [28, 42, 22];
      rimColor = 0x7cb0ef;
      rimInt = isMatch ? 0.42 : 0.36;
      rimPos = [-24, 22, -20];
      pitchLightColor = 0xfffcf2;
      pitchLightInt = isSeatMap ? 0.18 : 0.12;
    } else if (preset === 'evening') {
      bgHex = 0xc88464;
      fogHex = 0xb97e6a;
      fogDensity = isMatch ? 0.0022 : 0.0026;
      exposure = isSeatMap ? 1.04 : (isMatch ? 1.02 : 0.99);
      hemiSky = 0xd6a6c0;
      hemiGround = 0x423d4a;
      hemiInt = isSeatMap ? 0.82 : (isMatch ? 0.88 : 0.76);
      keyColor = 0xffca96;
      keyInt = isSeatMap ? 1.32 : (isMatch ? 1.40 : 1.34);
      keyPos = [32, 23, 18];
      rimColor = 0x7392e0;
      rimInt = isMatch ? 0.72 : 0.62;
      rimPos = [-24, 20, -20];
      pitchLightColor = 0xfff0d0;
      pitchLightInt = isSeatMap ? 0.80 : 0.70;
    }

    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(fogHex, fogDensity);
    scene.environment = envTex || envMapNight;

    // 雲付きプロシージャルスカイドーム（モバイル・PC共通）
    activeSkyDome = createNightSkyDome(THREE, preset);
    if (activeSkyDome) lightingGroup.add(activeSkyDome);

    if (renderer) {
      renderer.toneMappingExposure = exposure;
      renderer.shadowMap.needsUpdate = true;
    }

    const hemi = new THREE.HemisphereLight(hemiSky, hemiGround, hemiInt);
    lightingGroup.add(hemi);

    const keyDir = new THREE.DirectionalLight(keyColor, keyInt);
    keyDir.position.set(keyPos[0], keyPos[1], keyPos[2]);
    keyDir.castShadow = true;
    const qProfile = getQualityProfile();
    // 画質設定に応じて投影範囲 d とシャドウ解像度を調整
    const shadowSize = qProfile.shadowSize;
    keyDir.shadow.mapSize.width = shadowSize;
    keyDir.shadow.mapSize.height = shadowSize;
    keyDir.shadow.camera.near = 6;
    keyDir.shadow.camera.far = 104;
    const d = isMatch ? 12.5 : (isPreviewLike ? 24 : 20);
    keyDir.shadow.camera.left = -d;
    keyDir.shadow.camera.right = d;
    keyDir.shadow.camera.top = d;
    keyDir.shadow.camera.bottom = -d;
    keyDir.shadow.bias = -0.0005;
    if ('normalBias' in keyDir.shadow) keyDir.shadow.normalBias = 0.025;
    if ('radius' in keyDir.shadow) keyDir.shadow.radius = qProfile.shadowRadius;
    lightingGroup.add(keyDir);

    const rimDir = new THREE.DirectionalLight(rimColor, rimInt);
    rimDir.position.set(rimPos[0], rimPos[1], rimPos[2]);
    lightingGroup.add(rimDir);

    const pitchLight = new THREE.PointLight(
      pitchLightColor,
      pitchLightInt,
      50,
      1.32
    );
    pitchLight.position.set(0, 12.5, 0);
    lightingGroup.add(pitchLight);

    scene.add(lightingGroup);
  }

  // --------------------------------------------------------------------------
  // 屋根カットアウェイ ＆ 3D座席ゾーンオーバーレイ生成
  // --------------------------------------------------------------------------
  function createSlopedZoneGeometry(THREE, x0, x1, zNear, zFar, yNear, yFar, thickness) {
    // ピッチ側 (zNear, yNear) から外周側 (zFar, yFar) へ傾斜する3Dスロープスラブ
    const t = thickness || 0.22;
    const verts = new Float32Array([
      // top face (0..3)
      x0, yNear + t, zNear,
      x1, yNear + t, zNear,
      x1, yFar + t,  zFar,
      x0, yFar + t,  zFar,
      // bottom face (4..7)
      x0, yNear, zNear,
      x1, yNear, zNear,
      x1, yFar,  zFar,
      x0, yFar,  zFar
    ]);
    const indices = [
      0, 1, 2, 0, 2, 3, // top
      4, 6, 5, 4, 7, 6, // bottom
      0, 4, 5, 0, 5, 1, // near
      2, 6, 7, 2, 7, 3, // far
      0, 3, 7, 0, 7, 4, // left
      1, 5, 6, 1, 6, 2  // right
    ];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  function createSlopedZoneGeometryX(THREE, z0, z1, xNear, xFar, yNear, yFar, thickness) {
    // X軸方向（ゴール裏左右）へ傾斜する3Dスロープスラブ
    const t = thickness || 0.22;
    const verts = new Float32Array([
      xNear, yNear + t, z0,
      xNear, yNear + t, z1,
      xFar,  yFar + t,  z1,
      xFar,  yFar + t,  z0,
      xNear, yNear, z0,
      xNear, yNear, z1,
      xFar,  yFar,  z1,
      xFar,  yFar,  z0
    ]);
    const indices = [
      0, 1, 2, 0, 2, 3,
      4, 6, 5, 4, 7, 6,
      0, 4, 5, 0, 5, 1,
      2, 6, 7, 2, 7, 3,
      0, 3, 7, 0, 7, 4,
      1, 5, 6, 1, 6, 2
    ];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  function registerSeatZoneMesh(THREE, parentGroup, zoneId, geo, renderOrder) {
    const fillMat = new THREE.MeshStandardMaterial({
      color: zoneId === 'vip' ? 0xfbbf24 : 0x2ecc71,
      emissive: zoneId === 'vip' ? 0xfbbf24 : 0x2ecc71,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.02,
      roughness: 0.4,
      metalness: 0.1,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geo, fillMat);
    mesh.renderOrder = renderOrder || 2;
    mesh.userData = { seatZoneId: zoneId, isSeatZoneHit: true };
    parentGroup.add(mesh);

    const edgesGeo = new THREE.EdgesGeometry(geo, 22);
    const edgeMat = new THREE.LineBasicMaterial({
      color: zoneId === 'vip' ? 0xfbbf24 : 0x94a3b8,
      transparent: true,
      opacity: 0.22
    });
    const edgeLines = new THREE.LineSegments(edgesGeo, edgeMat);
    edgeLines.renderOrder = (renderOrder || 2) + 1;
    parentGroup.add(edgeLines);

    if (!seatZoneRegistry[zoneId]) {
      seatZoneRegistry[zoneId] = { fillMats: [], edgeMats: [], meshes: [], crowdMeshes: [], totalSlots: 0, visibleSlots: 0 };
    }
    seatZoneRegistry[zoneId].fillMats.push(fillMat);
    seatZoneRegistry[zoneId].edgeMats.push(edgeMat);
    seatZoneRegistry[zoneId].meshes.push(mesh);
    seatZoneHitMeshes.push(mesh);
  }

  function createSeededRng(seedNum) {
    let s = (seedNum >>> 0) || 123456789;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  let cachedCrowdHeadFaceTexture = null;
  function ensureCrowdHeadFaceTexture(THREE) {
    if (cachedCrowdHeadFaceTexture) return cachedCrowdHeadFaceTexture;
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    // 白ベース（InstancedMesh の instanceColor 肌色をそのまま乗算反映）
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 64, 64);
    // 頭頂〜後頭部の髪キャップ帯（別メッシュを削減しつつ自然な頭部シルエットを形成）
    ctx.fillStyle = '#332822';
    ctx.fillRect(0, 0, 64, 21);
    ctx.fillRect(28, 21, 36, 15);
    ctx.fillRect(0, 21, 6, 12);
    // Three.js SphereGeometry: u=0.25 (x=16px) が +Z 正面
    ctx.fillStyle = '#241c18';
    ctx.fillRect(12, 31, 2.6, 3.2);
    ctx.fillRect(18, 31, 2.6, 3.2);
    // 控えめな口元
    ctx.fillStyle = 'rgba(72, 40, 32, 0.72)';
    ctx.fillRect(14.5, 37.5, 3.6, 1.4);

    const tex = new THREE.CanvasTexture(canvas);
    if ('encoding' in tex && THREE.sRGBEncoding !== undefined) {
      tex.encoding = THREE.sRGBEncoding;
    }
    tex.needsUpdate = true;
    cachedCrowdHeadFaceTexture = tex;
    return tex;
  }

  // 観客の上半身＋肩〜腕シルエットを1つの軽量 BufferGeometry へ結合（ドローコール増なし）
  function createCrowdTorsoArmsGeometry(THREE, scale, pose, lowGeo) {
    const positions = [];
    const normals = [];

    const pushPart = (cx, cy, cz, sx, sy, sz, rotX, rotZ, topWidthScale = 1.0) => {
      const hx = sx * 0.5;
      const hy = sy * 0.5;
      const hz = sz * 0.5;
      const thx = hx * topWidthScale;
      const cxR = Math.cos(rotX), sxR = Math.sin(rotX);
      const czR = Math.cos(rotZ), szR = Math.sin(rotZ);

      const xformP = (x, y, z) => {
        // 先にZ回転（腕の開き）、次にX回転（前後傾き）
        const x1 = x * czR - y * szR;
        const y1 = x * szR + y * czR;
        const y2 = y1 * cxR - z * sxR;
        const z2 = y1 * sxR + z * cxR;
        return [x1 + cx, y2 + cy, z2 + cz];
      };
      const xformN = (nx, ny, nz) => {
        const x1 = nx * czR - ny * szR;
        const y1 = nx * szR + ny * czR;
        const y2 = y1 * cxR - nz * sxR;
        const z2 = y1 * sxR + nz * cxR;
        return [x1, y2, z2];
      };

      const faces = [
        { n: [0, 1, 0], v: [[-thx, hy, hz], [thx, hy, hz], [thx, hy, -hz], [-thx, hy, -hz]] },
        { n: [0, -1, 0], v: [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz]] },
        { n: [0, 0, 1], v: [[-hx, -hy, hz], [hx, -hy, hz], [thx, hy, hz], [-thx, hy, hz]] },
        { n: [0, 0, -1], v: [[hx, -hy, -hz], [-hx, -hy, -hz], [-thx, hy, -hz], [thx, hy, -hz]] },
        { n: [1, 0, 0], v: [[hx, -hy, hz], [hx, -hy, -hz], [thx, hy, -hz], [thx, hy, hz]] },
        { n: [-1, 0, 0], v: [[-hx, -hy, -hz], [-hx, -hy, hz], [-thx, hy, hz], [-thx, hy, -hz]] }
      ];
      for (let fi = 0; fi < faces.length; fi++) {
        const f = faces[fi];
        const fn = xformN(f.n[0], f.n[1], f.n[2]);
        const p0 = xformP(f.v[0][0], f.v[0][1], f.v[0][2]);
        const p1 = xformP(f.v[1][0], f.v[1][1], f.v[1][2]);
        const p2 = xformP(f.v[2][0], f.v[2][1], f.v[2][2]);
        const p3 = xformP(f.v[3][0], f.v[3][1], f.v[3][2]);
        const triPts = [p0, p1, p2, p0, p2, p3];
        for (let k = 0; k < triPts.length; k++) {
          positions.push(triPts[k][0], triPts[k][1], triPts[k][2]);
          normals.push(fn[0], fn[1], fn[2]);
        }
      }
    };

    // 1. 胴体（肩がやや広く腰が締まったテーパード上半身）
    pushPart(0, 0.165 * scale, 0, 0.215 * scale, 0.33 * scale, 0.145 * scale, 0, 0, 1.24);
    // 2. 肩ブロック（人型シルエットの張り出し）
    if (!lowGeo) {
      pushPart(0, 0.295 * scale, 0, 0.315 * scale, 0.082 * scale, 0.142 * scale, 0, 0, 0.94);
    }

    if (pose === 'cheer') {
      // 両手挙げ応援ポーズ：肩から斜め上へ高々とV字に掲げた両腕
      [-1, 1].forEach((side) => {
        pushPart(
          side * 0.195 * scale,
          0.415 * scale,
          0.032 * scale,
          0.072 * scale,
          0.295 * scale,
          0.074 * scale,
          -0.22,
          side * -0.40,
          0.86
        );
      });
    } else {
      // 通常応援ポーズ：腕を自然に下げた／胸前で軽く構えた姿勢
      [-1, 1].forEach((side) => {
        if (lowGeo) {
          pushPart(
            side * 0.165 * scale,
            0.185 * scale,
            0.025 * scale,
            0.068 * scale,
            0.245 * scale,
            0.072 * scale,
            -0.22,
            side * 0.10,
            0.92
          );
        } else {
          // 上腕（肩から下へ）
          pushPart(
            side * 0.168 * scale,
            0.215 * scale,
            0.008 * scale,
            0.068 * scale,
            0.165 * scale,
            0.070 * scale,
            -0.14,
            side * 0.11,
            0.95
          );
          // 前腕（少し前方へ構える応援姿勢）
          pushPart(
            side * 0.148 * scale,
            0.135 * scale,
            0.075 * scale,
            0.060 * scale,
            0.135 * scale,
            0.062 * scale,
            -1.10,
            side * -0.18,
            0.88
          );
        }
      });
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    return geo;
  }

  function addCrowdMeeplesForZone(THREE, parentGroup, zoneId, slots, primaryColor, secondaryColor) {
    if (!slots || slots.length === 0 || typeof THREE.InstancedMesh !== 'function') return null;

    // 決定論的にシャッフル（中央・前列ほど先に埋まりやすい重み付き）
    const rng = createSeededRng(zoneId.charCodeAt(0) * 997 + slots.length * 31);
    const ordered = slots.map((slot) => ({
      ...slot,
      score: (slot.priority || 0.5) * 0.45 + rng() * 0.55
    })).sort((a, b) => a.score - b.score);

    const count = ordered.length;
    const isVip = zoneId === 'vip';
    const isMatchCrowd = zoneId.startsWith('match_');
    const isSeated = Boolean(ordered[0] && ordered[0].isSeatedSlot);
    // ミニチュア感を解消するため1人あたりのスケールを引き締め、実寸の座席幅に対する自然な体格へ調整
    const scale = isSeated
      ? (isMatchCrowd ? 0.35 : (isVip ? 0.44 : 0.40))
      : (isMatchCrowd ? 0.41 : (isVip ? 0.68 : 0.58));
    const lowGeo = getQualityProfile().crowdLowGeo;

    // 通常応援ポーズ（約70%）と両手挙げ応援ポーズ（約30%、VIPは控えめ14%）の2系統に分離
    const cheerRatio = isVip ? 0.14 : (isMatchCrowd ? 0.31 : 0.22);
    const normalSlots = [];
    const cheerSlots = [];
    for (let i = 0; i < count; i++) {
      if (rng() < cheerRatio) cheerSlots.push({ slot: ordered[i], origIdx: i });
      else normalSlots.push({ slot: ordered[i], origIdx: i });
    }
    if (normalSlots.length === 0 && cheerSlots.length > 0) {
      normalSlots.push(cheerSlots.pop());
    }

    const bodyNormalGeo = createCrowdTorsoArmsGeometry(THREE, scale, 'normal', lowGeo);
    const bodyCheerGeo = cheerSlots.length > 0 ? createCrowdTorsoArmsGeometry(THREE, scale, 'cheer', lowGeo) : null;
    const headGeo = new THREE.SphereGeometry(0.094 * scale, lowGeo ? 6 : 8, lowGeo ? 4 : 6);
    headGeo.translate(0, 0.415 * scale, 0);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.66,
      metalness: isVip ? 0.14 : 0.04
    });
    const crowdFaceTex = ensureCrowdHeadFaceTexture(THREE);
    const headMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: crowdFaceTex || null,
      roughness: 0.66,
      metalness: 0.02
    });

    const normalSubGroup = new THREE.Group();
    normalSubGroup.name = `${zoneId}_NormalCrowd`;
    const cheerSubGroup = new THREE.Group();
    cheerSubGroup.name = `${zoneId}_CheerCrowd`;

    const bodyNormalMesh = new THREE.InstancedMesh(bodyNormalGeo, bodyMat, normalSlots.length);
    const headNormalMesh = new THREE.InstancedMesh(headGeo, headMat, normalSlots.length);
    bodyNormalMesh.userData = { maxInstances: normalSlots.length };
    headNormalMesh.userData = { maxInstances: normalSlots.length };
    bodyNormalMesh.castShadow = false;
    bodyNormalMesh.receiveShadow = true;
    headNormalMesh.castShadow = false;
    headNormalMesh.receiveShadow = true;

    let bodyCheerMesh = null;
    let headCheerMesh = null;
    if (cheerSlots.length > 0 && bodyCheerGeo) {
      bodyCheerMesh = new THREE.InstancedMesh(bodyCheerGeo, bodyMat, cheerSlots.length);
      headCheerMesh = new THREE.InstancedMesh(headGeo, headMat, cheerSlots.length);
      bodyCheerMesh.userData = { maxInstances: cheerSlots.length, isCheerPose: true };
      headCheerMesh.userData = { maxInstances: cheerSlots.length, isCheerPose: true };
      bodyCheerMesh.castShadow = false;
      bodyCheerMesh.receiveShadow = true;
      headCheerMesh.castShadow = false;
      headCheerMesh.receiveShadow = true;
    }

    const dummy = new THREE.Object3D();
    const tmpColor = new THREE.Color();
    const skinTones = isMatchCrowd
      ? [0xd8b294, 0xc99c7a, 0xb68662, 0xe4c4a8, 0x8d6346, 0x5c3e2b]
      : [0xf2d2b6, 0xe8be9b, 0xd4a37a, 0xf7dec6, 0xc9966f];
    // カラフルな欧州サポーター私服パレット（60%比率で画面密度・情報量を大幅向上）
    const casualColors = [
      0x1e3a5f, // ネイビー
      0x334155, // スレート
      0x881337, // バーガンディ
      0x166534, // フォレストグリーン
      0xb45309, // マスタードアンバー
      0x1e293b, // チャコール
      0x2563eb, // デニムブルー
      0x475569, // ブルーグレー
      0xd97706, // オーカー
      0x581c87, // ワインパープル
      0x0f766e, // ディープティール
      0xe2e8f0, // オフホワイト
      0xc2a887, // トレンチベージュ
      0xc2410c, // テラコッタオレンジ
      0x3f6212, // オリーブ
      0x9f1239  // クリムゾン
    ];
    const priLum = 0.299 * primaryColor.r + 0.587 * primaryColor.g + 0.114 * primaryColor.b;
    const secLum = 0.299 * secondaryColor.r + 0.587 * secondaryColor.g + 0.114 * secondaryColor.b;
    const isLightPrimary = priLum > 0.72;
    const vipBodyColors = [0xfbbf24, 0xfde68a, 0xd97706, 0xe2e8f0, 0x1e293b, 0x334155];

    // チームカラー応援フラッグ／マフラー（両手挙げ応援勢を優先して試合中のみ配置）
    let flagMesh = null;
    const flagSlots = [];
    const flagChance = lowGeo ? 0.14 : 0.24;
    if (isMatchCrowd && count > 0) {
      for (let i = 0; i < count; i++) {
        if (rng() < flagChance) {
          flagSlots.push({
            slotIndex: i,
            phase: rng() * Math.PI * 2,
            isScarf: rng() < 0.62,
            useSecondary: rng() < 0.36
          });
        }
      }
      if (flagSlots.length > 0) {
        const flagGeo = new THREE.PlaneGeometry(0.22 * scale, 0.088 * scale);
        const flagMat = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          side: THREE.DoubleSide
        });
        flagMesh = new THREE.InstancedMesh(flagGeo, flagMat, flagSlots.length);
        flagMesh.castShadow = false;
        flagMesh.receiveShadow = false;
      }
    }

    const posJitterRange = isSeated ? (isMatchCrowd ? 0.036 : 0.020) : (isMatchCrowd ? 0.12 : 0.07);
    const hMin = isMatchCrowd ? 0.80 : 0.88;
    const hSpan = isMatchCrowd ? 0.34 : 0.20;
    const wMin = isMatchCrowd ? 0.82 : 0.90;
    const wSpan = isMatchCrowd ? 0.30 : 0.16;
    const yawSpan = isSeated ? (isMatchCrowd ? 0.42 : 0.22) : (isMatchCrowd ? 0.52 : 0.26);
    const leanSpan = isSeated ? (isMatchCrowd ? 0.18 : 0.08) : (isMatchCrowd ? 0.14 : 0.08);
    const flagSlotMap = new Map();
    flagSlots.forEach((f, idx) => flagSlotMap.set(f.slotIndex, { ...f, flagIdx: idx }));

    const pickCrowdShirtColor = (isCheerPose) => {
      if (isVip) {
        tmpColor.setHex(vipBodyColors[Math.floor(rng() * vipBodyColors.length)]);
        return;
      }
      const r = rng();
      // 要件：チームカラー系 40% ＋ カラフルな私服 60%（両手挙げ応援勢はわずかにチームカラー寄り）
      const teamTotal = isCheerPose ? 0.46 : 0.37;
      const priRatio = (isMatchCrowd && isLightPrimary)
        ? (secLum < 0.78 ? teamTotal * 0.56 : teamTotal * 0.72)
        : teamTotal * 0.70;
      if (r < priRatio) {
        tmpColor.copy(primaryColor).offsetHSL((rng() - 0.5) * 0.04, (rng() - 0.5) * 0.14, (rng() - 0.5) * 0.16);
      } else if (r < teamTotal) {
        tmpColor.copy(secondaryColor).offsetHSL((rng() - 0.5) * 0.04, (rng() - 0.5) * 0.14, (rng() - 0.5) * 0.15);
      } else {
        tmpColor.setHex(casualColors[Math.floor(rng() * casualColors.length)])
          .offsetHSL((rng() - 0.5) * 0.04, (rng() - 0.5) * 0.10, (rng() - 0.5) * 0.12);
      }
      if (isMatchCrowd) {
        tmpColor.multiplyScalar(0.88 + rng() * 0.12);
      }
    };

    const populateCrowdGroup = (list, bMesh, hMesh, isCheerPose) => {
      for (let i = 0; i < list.length; i++) {
        const entry = list[i];
        const slot = entry.slot;
        const origIdx = entry.origIdx;
        const isForegroundMain = isMatchCrowd && (slot.seatmapZone === 'main' || slot.seatmapZone === 'vip');
        const fgScale = isForegroundMain ? 0.85 : 1.0;
        const fgDropY = isForegroundMain ? -0.020 : 0.0;
        const jitterX = (rng() - 0.5) * posJitterRange;
        const jitterZ = (rng() - 0.5) * posJitterRange;
        const hScale = (hMin + rng() * hSpan) * fgScale;
        const wScale = (wMin + rng() * wSpan) * fgScale;
        const yawJitter = (rng() - 0.5) * yawSpan;
        const leanJitter = (rng() - 0.5) * leanSpan + (isCheerPose ? -0.05 : 0);
        const crowdBaseY = (typeof slot.crowdY === 'number' ? slot.crowdY : slot.y) + fgDropY + (isMatchCrowd ? (rng() - 0.5) * 0.014 : 0);
        dummy.position.set(slot.x + jitterX, crowdBaseY, slot.z + jitterZ);
        dummy.rotation.set(leanJitter, (slot.rotY || 0) + yawJitter, (rng() - 0.5) * (isMatchCrowd ? 0.14 : 0.02));
        dummy.scale.set(wScale, hScale, wScale);
        dummy.updateMatrix();
        bMesh.setMatrixAt(i, dummy.matrix);
        hMesh.setMatrixAt(i, dummy.matrix);

        if (flagMesh && flagSlotMap.has(origIdx)) {
          const fInfo = flagSlotMap.get(origIdx);
          const fY = crowdBaseY + (fInfo.isScarf ? 0.54 : 0.62) * scale * hScale;
          const sideOff = fInfo.isScarf ? 0 : (0.15 * scale);
          const yaw = (slot.rotY || 0) + yawJitter;
          dummy.position.set(
            slot.x + jitterX + Math.cos(yaw) * sideOff,
            fY,
            slot.z + jitterZ - Math.sin(yaw) * sideOff
          );
          dummy.rotation.set((rng() - 0.5) * 0.22, yaw + (rng() - 0.5) * 0.35, (rng() - 0.5) * 0.28);
          dummy.scale.set(fInfo.isScarf ? 1.55 : 1.05, fInfo.isScarf ? 0.70 : 1.28, 1.0);
          dummy.updateMatrix();
          flagMesh.setMatrixAt(fInfo.flagIdx, dummy.matrix);
          if (typeof flagMesh.setColorAt === 'function') {
            tmpColor.copy(fInfo.useSecondary ? secondaryColor : primaryColor)
              .offsetHSL((rng() - 0.5) * 0.02, 0.0, (rng() - 0.5) * 0.08);
            flagMesh.setColorAt(fInfo.flagIdx, tmpColor);
          }
        }

        if (typeof bMesh.setColorAt === 'function') {
          pickCrowdShirtColor(isCheerPose);
          bMesh.setColorAt(i, tmpColor);
        }
        if (typeof hMesh.setColorAt === 'function') {
          tmpColor.setHex(skinTones[Math.floor(rng() * skinTones.length)]);
          hMesh.setColorAt(i, tmpColor);
        }
      }
      bMesh.instanceMatrix.needsUpdate = true;
      hMesh.instanceMatrix.needsUpdate = true;
      if (bMesh.instanceColor) bMesh.instanceColor.needsUpdate = true;
      if (hMesh.instanceColor) hMesh.instanceColor.needsUpdate = true;
    };

    populateCrowdGroup(normalSlots, bodyNormalMesh, headNormalMesh, false);
    normalSubGroup.add(bodyNormalMesh);
    normalSubGroup.add(headNormalMesh);
    parentGroup.add(normalSubGroup);

    const createdMeshes = [bodyNormalMesh, headNormalMesh];
    if (bodyCheerMesh && headCheerMesh) {
      populateCrowdGroup(cheerSlots, bodyCheerMesh, headCheerMesh, true);
      cheerSubGroup.add(bodyCheerMesh);
      cheerSubGroup.add(headCheerMesh);
      parentGroup.add(cheerSubGroup);
      createdMeshes.push(bodyCheerMesh, headCheerMesh);
    }

    if (flagMesh) {
      flagMesh.instanceMatrix.needsUpdate = true;
      if (flagMesh.instanceColor) flagMesh.instanceColor.needsUpdate = true;
      flagMesh.userData = { isCrowdFlagMesh: true, totalFlags: flagSlots.length };
      cheerSubGroup.add(flagMesh);
      activeCrowdFlagMeshes.push(flagMesh);
    }

    if (!seatZoneRegistry[zoneId]) {
      seatZoneRegistry[zoneId] = { fillMats: [], edgeMats: [], meshes: [], crowdMeshes: [], flagMeshes: [], totalSlots: 0, visibleSlots: 0 };
    }
    seatZoneRegistry[zoneId].crowdMeshes.push(...createdMeshes);
    if (flagMesh) {
      if (!seatZoneRegistry[zoneId].flagMeshes) seatZoneRegistry[zoneId].flagMeshes = [];
      seatZoneRegistry[zoneId].flagMeshes.push(flagMesh);
    }
    seatZoneRegistry[zoneId].totalSlots = count;
    seatZoneRegistry[zoneId].visibleSlots = count;

    return { normalSubGroup, cheerSubGroup };
  }

  function buildSeatZoneOverlays(THREE, root, model, opts, seatLayout) {
    seatZoneRegistry = {};
    seatZoneFocus = {};
    seatZoneHitMeshes = [];

    const zones = Array.isArray(opts && opts.zones) ? opts.zones : [];
    const hasZone = (id) => zones.some((z) => z && z.id === id && Number(z.capacity || 0) > 0);
    const stadiumId = (opts && opts.stadiumId) || 'heritage_ground';
    const primaryColor = new THREE.Color(parseSafeColor(opts && opts.primaryColor, '#2ecc71'));
    const secondaryColor = new THREE.Color(parseSafeColor(opts && opts.secondaryColor, '#f39c12'));
    const seatedByZone = { main: [], back: [], goal: [], vip: [] };
    if (seatLayout && Array.isArray(seatLayout.slots)) {
      for (let i = 0; i < seatLayout.slots.length; i++) {
        const sl = seatLayout.slots[i];
        const zk = sl.seatmapZone || 'main';
        if (seatedByZone[zk]) seatedByZone[zk].push(sl);
      }
    }

    // ピッチ・スタンド・クラブハウスの実座標を計測
    const pitchBox = new THREE.Box3();
    const standBox = new THREE.Box3();
    const clubhouseBox = new THREE.Box3();
    let hasPitch = false;
    let hasStand = false;
    let hasClubhouse = false;

    model.updateMatrixWorld(true);
    model.traverse((obj) => {
      if (!obj.isMesh || !obj.visible) return;
      const n = obj.name || '';
      if (/^Pitch_Turf$/i.test(n)) {
        pitchBox.expandByObject(obj);
        hasPitch = true;
      } else if (/^Clubhouse$/i.test(n)) {
        clubhouseBox.expandByObject(obj);
        hasClubhouse = true;
      } else if (/^(?:Bowl_Seating|Stand_(?:Main|Back|West|East)_Step_)/i.test(n)) {
        standBox.expandByObject(obj);
        hasStand = true;
      }
    });

    const pMinX = hasPitch ? pitchBox.min.x : -6.2;
    const pMaxX = hasPitch ? pitchBox.max.x : 6.2;
    const pMinZ = hasPitch ? pitchBox.min.z : -4.3;
    const pMaxZ = hasPitch ? pitchBox.max.z : 4.3;
    const pitchY = hasPitch ? pitchBox.max.y : 0.9;
    const pw = Math.max(4, pMaxX - pMinX);

    const sTopY = hasStand ? Math.max(pitchY + 1.2, standBox.max.y) : pitchY + 3.4;
    const sMaxZ = hasStand ? Math.max(pMaxZ + 1.8, standBox.max.z) : pMaxZ + 3.6;
    const sMinZ = hasStand ? Math.min(pMinZ - 1.8, standBox.min.z) : pMinZ - 3.6;
    const sMaxX = hasStand ? Math.max(pMaxX + 1.8, standBox.max.x) : pMaxX + 3.6;
    const sMinX = hasStand ? Math.min(pMinX - 1.8, standBox.min.x) : pMinX - 3.6;

    const overlayGroup = new THREE.Group();
    overlayGroup.name = 'SeatZoneOverlays';

    const yLow = pitchY + 0.30;
    const yHigh = sTopY + 0.14;
    const nearGap = 0.65;
    const zSpanMain = Math.max(1.2, sMaxZ - (pMaxZ + nearGap));
    const vipHalfW = pw * (stadiumId === 'sky_arch_dome' ? 0.24 : 0.20);
    const hasInlineVip = hasZone('vip') && !(stadiumId === 'community_park' && hasClubhouse);

    // 1. メインスタンド（+Z 手前側）
    if (hasZone('main')) {
      const geo = createSlopedZoneGeometry(
        THREE,
        pMinX - 0.15, pMaxX + 0.15,
        pMaxZ + nearGap, sMaxZ - 0.15,
        yLow, yHigh, 0.18
      );
      registerSeatZoneMesh(THREE, overlayGroup, 'main', geo, 2);

      // メインスタンドの観客コマスロット（実座席スロット優先、未取得時フォールバック）
      let mainSlots = seatedByZone.main.length > 0 ? seatedByZone.main : [];
      if (mainSlots.length === 0) {
        const rows = stadiumId === 'community_park' ? 4 : 6;
        const cols = 22;
        for (let r = 0; r < rows; r++) {
          const tf = (r + 0.45) / rows;
          const z = pMaxZ + nearGap + 0.15 + (zSpanMain - 0.45) * tf;
          const y = yLow + (yHigh - yLow) * tf + 0.12;
          for (let c = 0; c < cols; c++) {
            const cf = (c + 0.5) / cols;
            const x = (pMinX + 0.25) + (pw - 0.50) * cf;
            if (hasInlineVip && tf >= 0.74 && Math.abs(x) <= vipHalfW + 0.25) continue;
            const centerBias = Math.abs(cf - 0.5) * 1.4;
            mainSlots.push({ x, y, z, rotY: Math.PI, priority: centerBias * 0.6 + tf * 0.4 });
          }
        }
      }
      addCrowdMeeplesForZone(THREE, overlayGroup, 'main', mainSlots, primaryColor, secondaryColor);
      seatZoneFocus.main = {
        x: 0,
        y: (yLow + yHigh) * 0.52,
        z: pMaxZ + nearGap + zSpanMain * 0.45,
        radius: 17.5,
        theta: Math.PI * 0.86,
        phi: 0.84
      };
    }

    // 2. バックスタンド（-Z 奥側）
    if (hasZone('back')) {
      const zSpanBack = Math.max(1.2, (pMinZ - nearGap) - sMinZ);
      const geo = createSlopedZoneGeometry(
        THREE,
        pMinX - 0.15, pMaxX + 0.15,
        pMinZ - nearGap, sMinZ + 0.15,
        yLow, yHigh, 0.18
      );
      registerSeatZoneMesh(THREE, overlayGroup, 'back', geo, 2);

      let backSlots = seatedByZone.back.length > 0 ? seatedByZone.back : [];
      if (backSlots.length === 0) {
        const rows = 6;
        const cols = 22;
        for (let r = 0; r < rows; r++) {
          const tf = (r + 0.45) / rows;
          const z = (pMinZ - nearGap - 0.15) - (zSpanBack - 0.45) * tf;
          const y = yLow + (yHigh - yLow) * tf + 0.12;
          for (let c = 0; c < cols; c++) {
            const cf = (c + 0.5) / cols;
            const x = (pMinX + 0.25) + (pw - 0.50) * cf;
            const centerBias = Math.abs(cf - 0.5) * 1.4;
            backSlots.push({ x, y, z, rotY: 0, priority: centerBias * 0.6 + tf * 0.4 });
          }
        }
      }
      addCrowdMeeplesForZone(THREE, overlayGroup, 'back', backSlots, primaryColor, secondaryColor);
      seatZoneFocus.back = {
        x: 0,
        y: (yLow + yHigh) * 0.52,
        z: (pMinZ - nearGap) - zSpanBack * 0.45,
        radius: 17.5,
        theta: Math.PI * 0.14,
        phi: 0.84
      };
    }

    // 3. ゴール裏（-X 左 & +X 右の両エンド）
    if (hasZone('goal')) {
      const xSpanW = Math.max(1.2, (pMinX - nearGap) - sMinX);
      const xSpanE = Math.max(1.2, sMaxX - (pMaxX + nearGap));
      const geoWest = createSlopedZoneGeometryX(
        THREE,
        pMinZ - 0.15, pMaxZ + 0.15,
        pMinX - nearGap, sMinX + 0.15,
        yLow, yHigh * 0.96, 0.18
      );
      const geoEast = createSlopedZoneGeometryX(
        THREE,
        pMinZ - 0.15, pMaxZ + 0.15,
        pMaxX + nearGap, sMaxX - 0.15,
        yLow, yHigh * 0.96, 0.18
      );
      registerSeatZoneMesh(THREE, overlayGroup, 'goal', geoWest, 2);
      registerSeatZoneMesh(THREE, overlayGroup, 'goal', geoEast, 2);

      let goalSlots = seatedByZone.goal.length > 0 ? seatedByZone.goal : [];
      if (goalSlots.length === 0) {
        const rows = 5;
        const cols = 15;
        const pd = Math.max(3, pMaxZ - pMinZ);
        for (let side = -1; side <= 1; side += 2) {
          const span = side < 0 ? xSpanW : xSpanE;
          for (let r = 0; r < rows; r++) {
            const tf = (r + 0.45) / rows;
            const x = side < 0
              ? (pMinX - nearGap - 0.15) - (span - 0.45) * tf
              : (pMaxX + nearGap + 0.15) + (span - 0.45) * tf;
            const y = yLow + (yHigh * 0.96 - yLow) * tf + 0.12;
            for (let c = 0; c < cols; c++) {
              const cf = (c + 0.5) / cols;
              const z = (pMinZ + 0.25) + (pd - 0.50) * cf;
              const centerBias = Math.abs(cf - 0.5) * 1.4;
              goalSlots.push({ x, y, z, rotY: side < 0 ? Math.PI / 2 : -Math.PI / 2, priority: centerBias * 0.55 + tf * 0.45 });
            }
          }
        }
      }
      addCrowdMeeplesForZone(THREE, overlayGroup, 'goal', goalSlots, primaryColor, secondaryColor);
      seatZoneFocus.goal = {
        x: (pMinX - nearGap) - xSpanW * 0.42,
        y: (yLow + yHigh) * 0.50,
        z: 0,
        radius: 17.5,
        theta: Math.PI * 0.56,
        phi: 0.84
      };
    }

    // 4. VIPボックス（community_park は右手前クラブハウス、その他はメイン中央・最上段1列のみ）
    if (hasZone('vip')) {
      if (stadiumId === 'community_park' && hasClubhouse) {
        const cSize = new THREE.Vector3();
        const cCenter = new THREE.Vector3();
        clubhouseBox.getSize(cSize);
        clubhouseBox.getCenter(cCenter);
        const boxGeo = new THREE.BoxGeometry(cSize.x + 0.35, cSize.y + 0.35, cSize.z + 0.35);
        boxGeo.translate(cCenter.x, cCenter.y + 0.10, cCenter.z);
        registerSeatZoneMesh(THREE, overlayGroup, 'vip', boxGeo, 4);

        const vipSlots = [];
        const cols = 8;
        for (let c = 0; c < cols; c++) {
          const cf = (c + 0.5) / cols;
          const x = (cCenter.x - cSize.x * 0.42) + cSize.x * 0.84 * cf;
          vipSlots.push({ x, y: clubhouseBox.min.y + 0.25, z: clubhouseBox.min.z - 0.35, rotY: Math.PI, priority: Math.abs(cf - 0.5) });
        }
        addCrowdMeeplesForZone(THREE, overlayGroup, 'vip', vipSlots, primaryColor, secondaryColor);
        seatZoneFocus.vip = {
          x: cCenter.x,
          y: cCenter.y + 0.3,
          z: cCenter.z,
          radius: 14.0,
          theta: Math.PI * 0.24,
          phi: 0.82
        };
      } else {
        // メインスタンド真ん中・上段1列のみのスリムなVIPボックス
        const vipZNear = pMaxZ + nearGap + zSpanMain * 0.78;
        const vipZFar = pMaxZ + nearGap + zSpanMain * 0.96;
        const vipYNear = yLow + (yHigh - yLow) * 0.78 + 0.14;
        const vipYFar = yHigh + 0.16;
        const vipGeo = createSlopedZoneGeometry(
          THREE,
          -vipHalfW, vipHalfW,
          vipZNear, vipZFar,
          vipYNear, vipYFar, 0.22
        );
        registerSeatZoneMesh(THREE, overlayGroup, 'vip', vipGeo, 4);

        let vipSlots = seatedByZone.vip.length > 0 ? seatedByZone.vip : [];
        const vipRowZ = (vipZNear + vipZFar) * 0.5;
        const vipRowY = (vipYNear + vipYFar) * 0.5 + 0.16;
        if (vipSlots.length === 0) {
          const vipCols = 14;
          for (let c = 0; c < vipCols; c++) {
            const cf = (c + 0.5) / vipCols;
            const x = -vipHalfW + 0.22 + (vipHalfW * 2 - 0.44) * cf;
            vipSlots.push({ x, y: vipRowY, z: vipRowZ, rotY: Math.PI, priority: Math.abs(cf - 0.5) * 1.5 });
          }
        }
        addCrowdMeeplesForZone(THREE, overlayGroup, 'vip', vipSlots, primaryColor, secondaryColor);
        seatZoneFocus.vip = {
          x: 0,
          y: vipRowY + 0.2,
          z: vipRowZ,
          radius: 13.5,
          theta: Math.PI * 0.94,
          phi: 0.82
        };
      }
    }

    root.add(overlayGroup);
  }

  function applySeatZoneVisuals(pulsePhase) {
    if (activeMode !== 'seatmap') return;
    const pulse = typeof pulsePhase === 'number' ? (0.5 + 0.5 * Math.sin(pulsePhase)) : 0.5;
    const zoneMap = {};
    (activeSeatZones || []).forEach((z) => {
      if (z && z.id) zoneMap[z.id] = z;
    });
    const primaryHex = parseSafeColor(activeState && activeState.primaryColor, '#2ecc71');
    const primaryInt = new window.THREE.Color(primaryHex).getHex();

    Object.keys(seatZoneRegistry).forEach((zoneId) => {
      const entry = seatZoneRegistry[zoneId];
      const info = zoneMap[zoneId];
      const isActive = zoneId === activeSeatZoneId;
      const occRatio = info ? Math.max(0, Math.min(1, Number(info.occupancyPct || 0) / 100)) : 0.7;

      // 観客の埋まり具合は「人のコマ（InstancedMesh）」の表示数で表現（通常・両手挙げ両系統へ比率適用）
      if (entry.crowdMeshes && entry.crowdMeshes.length > 0 && entry.totalSlots > 0) {
        const visibleCount = occRatio <= 0 ? 0 : Math.max(1, Math.min(entry.totalSlots, Math.round(entry.totalSlots * occRatio)));
        entry.visibleSlots = visibleCount;
        entry.crowdMeshes.forEach((im) => {
          const maxN = (im.userData && typeof im.userData.maxInstances === 'number') ? im.userData.maxInstances : entry.totalSlots;
          im.count = occRatio <= 0 ? 0 : Math.max(1, Math.min(maxN, Math.round(maxN * occRatio)));
        });
      }

      // オーバーレイ色は埋まり具合ではなく「選択中ゾーンの控えめなガイド枠」のみ
      const accentHex = zoneId === 'vip' ? 0xfbbf24 : primaryInt;
      entry.fillMats.forEach((m) => {
        m.color.setHex(accentHex);
        m.emissive.setHex(accentHex);
        if (isActive) {
          m.opacity = 0.11 + pulse * 0.05;
          m.emissiveIntensity = 0.45 + pulse * 0.20;
        } else {
          m.opacity = 0.015;
          m.emissiveIntensity = 0.05;
        }
      });

      entry.edgeMats.forEach((m) => {
        m.color.setHex(isActive ? (zoneId === 'vip' ? 0xfde68a : 0xffffff) : accentHex);
        m.opacity = isActive ? (0.78 + pulse * 0.20) : 0.18;
      });
    });
  }

  function focusCameraOnSeatZone(zoneId, immediate) {
    if (activeMode !== 'seatmap') return;
    const focus = seatZoneFocus[zoneId] || seatZoneFocus.main || {
      x: 0, y: 1.8, z: 0, radius: 19.0, theta: Math.PI * 0.86, phi: 0.84
    };

    targetTheta = focus.theta;
    targetPhi = focus.phi;
    targetRadius = focus.radius;
    targetLookAtX = focus.x;
    targetLookAtY = focus.y;
    targetLookAtZ = focus.z;
    userManualOrbit = false;

    if (immediate) {
      camTheta = focus.theta;
      camPhi = focus.phi;
      camRadius = focus.radius;
      camLookAtX = focus.x;
      camLookAtY = focus.y;
      camLookAtZ = focus.z;
    }
  }

  function updateSeatMapState(params = {}) {
    if (activeMode !== 'seatmap' || !activeMountEl || !activeMountEl.isConnected || !stadiumGroup) {
      return false;
    }
    if (params.stadiumId && activeState && params.stadiumId !== activeState.stadiumId) {
      return false;
    }
    if (Array.isArray(params.zones)) {
      activeSeatZones = params.zones;
    }
    const prevZone = activeSeatZoneId;
    if (params.activeZoneId) {
      activeSeatZoneId = params.activeZoneId;
    }
    if (typeof params.onSelectZone === 'function') {
      activeOnSelectZone = params.onSelectZone;
    }
    applySeatZoneVisuals();
    if (params.activeZoneId && params.activeZoneId !== prevZone) {
      focusCameraOnSeatZone(params.activeZoneId, false);
    }
    if (renderer && scene && camera) {
      renderer.render(scene, camera);
    }
    return true;
  }

  // --------------------------------------------------------------------------
  // 無限地面・直結道路網・主要スタジアム周辺4区画・都市スカイライン (InstancedMesh)
  // --------------------------------------------------------------------------
  function ensureSurroundingGroundTexture(THREE) {
    if (cachedGroundTexture) return cachedGroundTexture;
    if (typeof document === 'undefined') return null;

    const S = 512;
    const canvas = document.createElement('canvas');
    canvas.width = S;
    canvas.height = S;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // ベース：白飛びしない落ち着いた欧州の草地・都市緑地グリーン
    ctx.fillStyle = '#3b5639';
    ctx.fillRect(0, 0, S, S);

    let seed = 48271;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // 有機的な草地パッチと落ち着いた石畳・舗装区画（単調な白格子を廃止）
    for (let i = 0; i < 42; i++) {
      const px = rnd() * S;
      const py = rnd() * S;
      const pr = 26 + rnd() * 68;
      const isWarmGrass = rnd() < 0.65;
      const col = isWarmGrass
        ? (rnd() < 0.5 ? 'rgba(72, 102, 65, 0.36)' : 'rgba(48, 72, 46, 0.36)')
        : 'rgba(72, 79, 86, 0.28)';
      const offsets = [-S, 0, S];
      for (let ox = 0; ox < 3; ox++) {
        for (let oy = 0; oy < 3; oy++) {
          const cx = px + offsets[ox];
          const cy = py + offsets[oy];
          if (cx + pr < 0 || cx - pr > S || cy + pr < 0 || cy - pr > S) continue;
          const g = ctx.createRadialGradient(cx, cy, pr * 0.1, cx, cy, pr);
          g.addColorStop(0.0, col);
          g.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(cx, cy, pr, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 微細な芝・土・舗装の粒状テクスチャ
    for (let i = 0; i < 1400; i++) {
      const nx = rnd() * S;
      const ny = rnd() * S;
      const nw = 1.5 + rnd() * 3.5;
      ctx.fillStyle = rnd() > 0.45 ? 'rgba(220, 235, 210, 0.045)' : 'rgba(18, 28, 20, 0.075)';
      ctx.fillRect(nx, ny, nw, nw);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(14, 14);
    tex.anisotropy = getSafeMaxAnisotropy();
    if ('encoding' in tex && THREE.sRGBEncoding !== undefined) {
      tex.encoding = THREE.sRGBEncoding;
    }
    tex.needsUpdate = true;
    cachedGroundTexture = tex;
    return tex;
  }

  function ensureRoadSurfaceTexture(THREE) {
    if (cachedRoadTexture) return cachedRoadTexture;
    if (typeof document === 'undefined') return null;

    // 縦(V)方向に走る2車線ダークアスファルト道路（GLB Plaza_Surface 道路色に完全調和）
    const W = 256;
    const H = 256;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // 両端の歩道縁石（幅 14px）
    ctx.fillStyle = '#535c66';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#3f4750';
    ctx.fillRect(10, 0, W - 20, H);

    // 濃いチャコールアスファルト路面（GLB周回道路と同系色）
    ctx.fillStyle = '#2c323b';
    ctx.fillRect(14, 0, W - 28, H);

    // 微妙なタイヤ走行痕とアスファルト粒状感
    ctx.fillStyle = 'rgba(20, 24, 30, 0.25)';
    ctx.fillRect(46, 0, 42, H);
    ctx.fillRect(W - 88, 0, 42, H);

    let seed = 71239;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 600; i++) {
      const rx = 14 + rnd() * (W - 28);
      const ry = rnd() * H;
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(rx, ry, 2, 2);
    }

    // 路側帯の薄い白線
    ctx.fillStyle = 'rgba(186, 196, 206, 0.55)';
    ctx.fillRect(20, 0, 3, H);
    ctx.fillRect(W - 23, 0, 3, H);

    // 中央破線（白灰）
    ctx.fillStyle = 'rgba(206, 214, 222, 0.78)';
    for (let y = 12; y < H; y += 64) {
      ctx.fillRect(W * 0.5 - 3, y, 6, 34);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = getSafeMaxAnisotropy();
    if ('encoding' in tex && THREE.sRGBEncoding !== undefined) {
      tex.encoding = THREE.sRGBEncoding;
    }
    tex.needsUpdate = true;
    cachedRoadTexture = tex;
    return tex;
  }

  function ensureParkingLotTexture(THREE) {
    if (cachedParkingTexture) return cachedParkingTexture;
    if (typeof document === 'undefined') return null;

    const W = 256;
    const H = 256;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#2d333c';
    ctx.fillRect(0, 0, W, H);

    // 外周縁石
    ctx.strokeStyle = '#58626d';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, W - 6, H - 6);

    // 4列分の白線駐車マス＋中央車路
    ctx.fillStyle = 'rgba(198, 206, 214, 0.68)';
    const bands = [
      { y0: 14, y1: 58 },
      { y0: 84, y1: 126 },
      { y0: 130, y1: 172 },
      { y0: 198, y1: 242 }
    ];
    bands.forEach((b) => {
      ctx.fillRect(14, b.y0, W - 28, 2);
      ctx.fillRect(14, b.y1, W - 28, 2);
      for (let x = 14; x <= W - 14; x += 22) {
        ctx.fillRect(x, b.y0, 2, b.y1 - b.y0);
      }
    });

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = getSafeMaxAnisotropy();
    if ('encoding' in tex && THREE.sRGBEncoding !== undefined) {
      tex.encoding = THREE.sRGBEncoding;
    }
    tex.needsUpdate = true;
    cachedParkingTexture = tex;
    return tex;
  }

  function ensureTrainingPitchTexture(THREE) {
    if (cachedTrainingPitchTexture) return cachedTrainingPitchTexture;
    if (typeof document === 'undefined') return null;

    const W = 256;
    const H = 192;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // 刈り目ストライプの天然芝
    const stripes = 12;
    const sw = W / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#2b6a37' : '#32783e';
      ctx.fillRect(i * sw, 0, sw + 1, H);
    }

    // 鮮明なサッカーコート白線
    ctx.strokeStyle = 'rgba(238, 246, 240, 0.88)';
    ctx.lineWidth = 2.5;
    const padX = 16;
    const padY = 14;
    const fw = W - padX * 2;
    const fh = H - padY * 2;
    ctx.strokeRect(padX, padY, fw, fh);
    // ハーフウェイライン＆センターサークル
    ctx.beginPath();
    ctx.moveTo(W * 0.5, padY);
    ctx.lineTo(W * 0.5, H - padY);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(W * 0.5, H * 0.5, 22, 0, Math.PI * 2);
    ctx.stroke();
    // 両ペナルティエリア
    ctx.strokeRect(padX, H * 0.5 - 38, 34, 76);
    ctx.strokeRect(W - padX - 34, H * 0.5 - 38, 34, 76);
    ctx.strokeRect(padX, H * 0.5 - 18, 12, 36);
    ctx.strokeRect(W - padX - 12, H * 0.5 - 18, 12, 36);

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = getSafeMaxAnisotropy();
    if ('encoding' in tex && THREE.sRGBEncoding !== undefined) {
      tex.encoding = THREE.sRGBEncoding;
    }
    tex.needsUpdate = true;
    cachedTrainingPitchTexture = tex;
    return tex;
  }

  function createGableRoofGeometry(THREE) {
    // 単位サイズ(1x1x1)の切妻三角屋根プリズム（底面 y=0, 棟 y=1, X方向が棟ライン）
    const verts = new Float32Array([
      // 屋根スロープ(+Z側)
      -0.52, 0,  0.54,   0.52, 0,  0.54,   0.52, 1,  0.0,
      -0.52, 0,  0.54,   0.52, 1,  0.0,   -0.52, 1,  0.0,
      // 屋根スロープ(-Z側)
       0.52, 0, -0.54,  -0.52, 0, -0.54,  -0.52, 1,  0.0,
       0.52, 0, -0.54,  -0.52, 1,  0.0,    0.52, 1,  0.0,
      // 妻壁(+X)
       0.50, 0,  0.52,   0.50, 0, -0.52,   0.50, 1,  0.0,
      // 妻壁(-X)
      -0.50, 0, -0.52,  -0.50, 0,  0.52,  -0.50, 1,  0.0
    ]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    return geo;
  }

  function ensureCityFacadeTextures(THREE, presetOverride, style) {
    const preset = normalizeTimePreset(presetOverride || activeTimePreset);
    const key = `${style}_${preset}`;
    if (cityFacadeTextureCache[key]) return cityFacadeTextureCache[key];
    if (typeof document === 'undefined') return null;

    const W = 256;
    const H = 256;
    const diffCanvas = document.createElement('canvas');
    diffCanvas.width = W;
    diffCanvas.height = H;
    const dCtx = diffCanvas.getContext('2d');
    if (!dCtx) return null;

    const isLitTime = preset === 'evening' || preset === 'night';
    let emCanvas = null;
    let eCtx = null;
    if (isLitTime) {
      emCanvas = document.createElement('canvas');
      emCanvas.width = W;
      emCanvas.height = H;
      eCtx = emCanvas.getContext('2d');
      if (eCtx) {
        eCtx.fillStyle = '#000000';
        eCtx.fillRect(0, 0, W, H);
      }
    }

    let seed = (style === 'brick' ? 91827 : 31415) + (preset === 'night' ? 777 : (preset === 'evening' ? 333 : 111));
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    if (style === 'brick') {
      // 欧州レンガ・石造り建築ファサード（深みのある自然な中明度ベース）
      dCtx.fillStyle = preset === 'night' ? '#7a6c62' : '#9c8b7e';
      dCtx.fillRect(0, 0, W, H);

      const rowH = 8;
      for (let y = 0; y < H; y += rowH) {
        dCtx.fillStyle = 'rgba(38, 28, 22, 0.22)';
        dCtx.fillRect(0, y, W, 1);
        const shift = ((y / rowH) % 2) * 10;
        for (let x = -10; x < W; x += 20) {
          const shade = (rnd() - 0.5) * 0.14;
          dCtx.fillStyle = shade > 0 ? `rgba(255,240,224,${shade.toFixed(3)})` : `rgba(28,18,14,${(-shade).toFixed(3)})`;
          dCtx.fillRect(x + shift, y + 1, 19, rowH - 1);
        }
      }

      const cols = 6;
      const rows = 4;
      const cellW = W / cols;
      const cellH = H / rows;
      for (let r = 0; r < rows; r++) {
        const y0 = r * cellH;
        dCtx.fillStyle = 'rgba(225, 218, 206, 0.26)';
        dCtx.fillRect(0, y0 + cellH - 4, W, 3);
        for (let c = 0; c < cols; c++) {
          const wx = c * cellW + 9;
          const wy = y0 + 12;
          const ww = cellW - 18;
          const wh = cellH - 22;
          dCtx.fillStyle = 'rgba(228, 222, 212, 0.45)';
          dCtx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);

          const litChance = preset === 'night' ? 0.62 : (preset === 'evening' ? 0.46 : 0);
          const isLit = isLitTime && rnd() < litChance;
          if (isLit) {
            const warmCol = rnd() < 0.65 ? '#ffdf9e' : (rnd() < 0.85 ? '#ffca78' : '#fff0cc');
            dCtx.fillStyle = warmCol;
            dCtx.fillRect(wx, wy, ww, wh);
            if (eCtx) {
              eCtx.fillStyle = warmCol;
              eCtx.fillRect(wx, wy, ww, wh);
            }
          } else {
            dCtx.fillStyle = preset === 'day' ? '#364d63' : '#1f2b3a';
            dCtx.fillRect(wx, wy, ww, wh);
            if (preset === 'day') {
              dCtx.fillStyle = 'rgba(182, 216, 245, 0.28)';
              dCtx.fillRect(wx + 1, wy + 1, ww - 2, Math.floor(wh * 0.42));
            }
          }
          dCtx.fillStyle = 'rgba(26, 32, 40, 0.50)';
          dCtx.fillRect(wx + ww * 0.5 - 1, wy, 2, wh);
          dCtx.fillRect(wx, wy + wh * 0.5 - 1, ww, 2);
        }
      }
    } else {
      // モダン中〜高層オフィス・ホテルファサード
      dCtx.fillStyle = preset === 'night' ? '#5c697a' : '#8a96a3';
      dCtx.fillRect(0, 0, W, H);

      const cols = 8;
      const rows = 8;
      const cellW = W / cols;
      const cellH = H / rows;
      for (let r = 0; r < rows; r++) {
        const y0 = r * cellH;
        dCtx.fillStyle = preset === 'night' ? 'rgba(28, 36, 48, 0.58)' : 'rgba(208, 218, 228, 0.42)';
        dCtx.fillRect(0, y0, W, 6);
        const floorLitBias = isLitTime ? (0.30 + rnd() * 0.48) : 0;
        for (let c = 0; c < cols; c++) {
          const wx = c * cellW + 4;
          const wy = y0 + 8;
          const ww = cellW - 8;
          const wh = cellH - 11;
          const litProb = preset === 'night' ? floorLitBias * 1.05 : floorLitBias * 0.72;
          const isLit = isLitTime && rnd() < litProb;
          if (isLit) {
            const pick = rnd();
            const litCol = pick < 0.56 ? '#ffe2a6' : (pick < 0.84 ? '#ffd085' : '#e6f2ff');
            dCtx.fillStyle = litCol;
            dCtx.fillRect(wx, wy, ww, wh);
            if (eCtx) {
              eCtx.fillStyle = litCol;
              eCtx.fillRect(wx, wy, ww, wh);
            }
          } else {
            dCtx.fillStyle = preset === 'day' ? '#405d7a' : (preset === 'evening' ? '#324258' : '#1b2838');
            dCtx.fillRect(wx, wy, ww, wh);
            if (preset === 'day') {
              dCtx.fillStyle = 'rgba(194, 222, 248, 0.34)';
              dCtx.fillRect(wx, wy, ww, Math.floor(wh * 0.46));
            } else if (preset === 'evening') {
              dCtx.fillStyle = 'rgba(244, 172, 120, 0.22)';
              dCtx.fillRect(wx, wy, ww, Math.floor(wh * 0.38));
            }
          }
        }
      }
    }

    const diffTex = new THREE.CanvasTexture(diffCanvas);
    diffTex.wrapS = THREE.RepeatWrapping;
    diffTex.wrapT = THREE.RepeatWrapping;
    diffTex.anisotropy = getSafeMaxAnisotropy();
    if ('encoding' in diffTex && THREE.sRGBEncoding !== undefined) {
      diffTex.encoding = THREE.sRGBEncoding;
    }
    diffTex.needsUpdate = true;

    let emTex = null;
    if (emCanvas) {
      emTex = new THREE.CanvasTexture(emCanvas);
      emTex.wrapS = THREE.RepeatWrapping;
      emTex.wrapT = THREE.RepeatWrapping;
      if ('encoding' in emTex && THREE.sRGBEncoding !== undefined) {
        emTex.encoding = THREE.sRGBEncoding;
      }
      emTex.needsUpdate = true;
    }

    const result = { map: diffTex, emissiveMap: emTex };
    cityFacadeTextureCache[key] = result;
    return result;
  }

  function buildSurroundingCityWorld(THREE, root, model, opts) {
    const preset = normalizeTimePreset((opts && opts.timePreset) || activeTimePreset);
    const isLitTime = preset === 'evening' || preset === 'night';
    const isSeatMap = Boolean(opts && opts.isSeatMap);
    const qProfile = getQualityProfile();

    // Plaza_Surface または Pitch_Turf から実測した地面高さ・外周寸法を取得し段差ゼロで接続
    model.updateMatrixWorld(true);
    const plazaBox = new THREE.Box3();
    const pitchBox = new THREE.Box3();
    model.traverse((obj) => {
      if (!obj.isMesh) return;
      const n = obj.name || '';
      if (/^Plaza_Surface$/i.test(n)) plazaBox.expandByObject(obj);
      else if (/^Pitch_Turf$/i.test(n)) pitchBox.expandByObject(obj);
    });

    const hasPlaza = !plazaBox.isEmpty();
    const groundY = hasPlaza
      ? plazaBox.max.y
      : (!pitchBox.isEmpty() ? pitchBox.min.y - 0.09 : 0.95);
    const plazaHalfX = hasPlaza ? Math.max(15.0, (plazaBox.max.x - plazaBox.min.x) * 0.5) : 17.5;
    const plazaHalfZ = hasPlaza ? Math.max(12.5, (plazaBox.max.z - plazaBox.min.z) * 0.5) : 14.5;

    const worldGroup = new THREE.Group();
    worldGroup.name = 'SurroundingCityWorld';

    // 1. 地平線（フォグ境界）まで続く無限地面プレート（白飛びしない自然な欧州緑地ベース）
    const groundTex = ensureSurroundingGroundTexture(THREE);
    const groundMat = new THREE.MeshStandardMaterial({
      color: preset === 'day' ? 0xbec8bc : (preset === 'evening' ? 0xb0a096 : 0x7e8a94),
      map: groundTex || null,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.14
    });
    const groundDisc = new THREE.Mesh(new THREE.CircleGeometry(182, 48), groundMat);
    groundDisc.name = 'InfiniteGroundPlate';
    groundDisc.rotation.x = -Math.PI / 2;
    groundDisc.position.y = groundY - 0.036;
    groundDisc.receiveShadow = true;
    groundDisc.castShadow = false;
    worldGroup.add(groundDisc);

    // 2. GLB内周回道路にシームレス直結する4方向アクセス道路＋外周環状アベニュー
    const roadTex = ensureRoadSurfaceTexture(THREE);
    const makeRoadSegment = (length, width, cx, cz, alongX, yOff) => {
      const segGeo = new THREE.PlaneGeometry(width, length);
      const uvAttr = segGeo.attributes.uv;
      const repV = Math.max(1, length / 7.5);
      for (let i = 0; i < uvAttr.count; i++) {
        uvAttr.setY(i, uvAttr.getY(i) * repV);
      }
      uvAttr.needsUpdate = true;
      const segMat = new THREE.MeshStandardMaterial({
        color: preset === 'day' ? 0xd2d8de : (preset === 'evening' ? 0xbaaeb0 : 0x9aa4b0),
        map: roadTex || null,
        roughness: 0.94,
        metalness: 0.02,
        envMapIntensity: 0.10,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2
      });
      const mesh = new THREE.Mesh(segGeo, segMat);
      mesh.rotation.x = -Math.PI / 2;
      if (alongX) mesh.rotation.z = Math.PI / 2;
      mesh.position.set(cx, groundY + yOff, cz);
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      worldGroup.add(mesh);
    };

    const asphaltPatchMat = new THREE.MeshStandardMaterial({
      color: preset === 'day' ? 0x2f3640 : (preset === 'evening' ? 0x2b303a : 0x222832),
      roughness: 0.95,
      metalness: 0.02,
      envMapIntensity: 0.10,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3
    });
    const addAsphaltPatch = (w, d, cx, cz, yOff) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), asphaltPatchMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(cx, groundY + yOff, cz);
      m.receiveShadow = true;
      m.castShadow = false;
      worldGroup.add(m);
    };

    const roadW = 3.9;
    // GLB Plaza_Surface 内の周回道路外縁（中心から 0.918 付近）に少し食い込ませて完全T字接続
    const connX = plazaHalfX * 0.905;
    const connZ = plazaHalfZ * 0.905;
    const ringX = Math.max(plazaHalfX + 20.5, 38.0);
    const ringZ = Math.max(plazaHalfZ + 19.5, 34.0);
    const farRoadEnd = 166;

    // 4方向メインアクセス道路（GLB周回道路から地平線まで途切れず接続）
    const lenNS = farRoadEnd - connZ;
    makeRoadSegment(lenNS, roadW, 0, -(connZ + lenNS * 0.5), false, 0.013);
    makeRoadSegment(lenNS, roadW, 0, (connZ + lenNS * 0.5), false, 0.013);
    const lenEW = farRoadEnd - connX;
    makeRoadSegment(lenEW, roadW, -(connX + lenEW * 0.5), 0, true, 0.013);
    makeRoadSegment(lenEW, roadW, (connX + lenEW * 0.5), 0, true, 0.013);

    // GLB周回道路とのT字接合部アスファルトパッチ（白帯を完全に跨いで一体化）
    addAsphaltPatch(roadW - 0.3, 2.6, 0, -connZ - 0.4, 0.015);
    addAsphaltPatch(roadW - 0.3, 2.6, 0, connZ + 0.4, 0.015);
    addAsphaltPatch(2.6, roadW - 0.3, -connX - 0.4, 0, 0.015);
    addAsphaltPatch(2.6, roadW - 0.3, connX + 0.4, 0, 0.015);

    // 外周環状アベニュー（リングロード：4象限の施設・住宅街・駅を周回連絡）
    makeRoadSegment(ringX * 2 + roadW, roadW, 0, -ringZ, true, 0.010);
    makeRoadSegment(ringX * 2 + roadW, roadW, 0, ringZ, true, 0.010);
    makeRoadSegment(ringZ * 2 + roadW, roadW, -ringX, 0, false, 0.010);
    makeRoadSegment(ringZ * 2 + roadW, roadW, ringX, 0, false, 0.010);

    // 十字交差点・コーナー交差点の無地アスファルト舗装パッチ
    [
      [0, -ringZ], [0, ringZ], [-ringX, 0], [ringX, 0],
      [-ringX, -ringZ], [ringX, -ringZ], [-ringX, ringZ], [ringX, ringZ]
    ].forEach(([ix, iz]) => {
      addAsphaltPatch(roadW + 0.4, roadW + 0.4, ix, iz, 0.016);
    });

    // スタジアム敷地と外周区画を自然に繋ぐ落ち着いた舗装・緑地縁枠（白い隙間を完全排除）
    const sidewalkMat = new THREE.MeshStandardMaterial({
      color: preset === 'day' ? 0x576069 : (preset === 'evening' ? 0x4b5058 : 0x39404a),
      roughness: 0.94,
      metalness: 0.02,
      envMapIntensity: 0.12
    });
    const addSidewalk = (w, d, cx, cz, yOff) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), sidewalkMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(cx, groundY + yOff, cz);
      m.receiveShadow = true;
      worldGroup.add(m);
    };

    // ------------------------------------------------------------------
    // 3. 主要スタジアム周辺の4つの個性ある都市・スポーツパーク区画（半径 20〜46m）
    // ------------------------------------------------------------------
    let seed = 20270102;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const densityScale = qProfile.mode === 'low' ? 0.60 : (qProfile.mode === 'standard' ? 0.84 : 1.0);
    const modernList = [];
    const brickList = [];
    const gableBrickList = [];
    const gableRoofList = [];
    const roofList = [];
    const broadTreeList = [];
    const pineTreeList = [];
    const lampList = [];
    const vehicleList = []; // { x, z, rotY, len, w, h, colorHex, isBus }

    const modernPalette = [0xa8b4c0, 0x98a8b8, 0xb6bec6, 0x8e9fae, 0xa2acb6, 0xb0bac4];
    const brickPalette = [0xb67258, 0xa6644c, 0xc28f70, 0x965b46, 0xb29a82, 0x8e7c72];
    const gableRoofPalette = [0x8b4636, 0x763b2e, 0x4b5460, 0x565e69, 0x6f4034];
    const roofPalette = [0x4c5661, 0x424b55, 0x5b646e, 0x60524a];
    const broadFoliagePalette = [0x2e5e32, 0x3b6e3c, 0x26522b, 0x487a42, 0x356438];
    const pineFoliagePalette = [0x22492a, 0x295432, 0x1d3f25, 0x2f5e38];
    const carPalette = [0xd8dee4, 0x8c96a2, 0x2b3a50, 0x9e3232, 0x2a2f36, 0x366494, 0xb8a272, 0x3f6a48];

    // ------------------------------------------------------------------
    // 区画A（北東 +X, -Z）：天然芝トレーニング・サブピッチ＆スポーツパーク
    // ------------------------------------------------------------------
    const tpX = plazaHalfX + 9.2;
    const tpZ = -(plazaHalfZ + 8.5);
    const tpW = 13.4;
    const tpD = 8.6;
    // スポーツパークの芝生グラウンド敷き＋遊歩道
    const parkLawnMat = new THREE.MeshStandardMaterial({
      color: preset === 'day' ? 0x39613a : (preset === 'evening' ? 0x314e34 : 0x223828),
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.12
    });
    const parkLawn = new THREE.Mesh(new THREE.PlaneGeometry(19.5, 16.5), parkLawnMat);
    parkLawn.rotation.x = -Math.PI / 2;
    parkLawn.position.set(tpX, groundY - 0.004, tpZ);
    parkLawn.receiveShadow = true;
    worldGroup.add(parkLawn);

    const tpTex = ensureTrainingPitchTexture(THREE);
    const tpMat = new THREE.MeshStandardMaterial({
      color: preset === 'day' ? 0xd8e2d8 : (preset === 'evening' ? 0xc2bcb6 : 0x98a6a0),
      map: tpTex || null,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.12,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });
    const tpMesh = new THREE.Mesh(new THREE.PlaneGeometry(tpW, tpD), tpMat);
    tpMesh.name = 'TrainingSubPitch';
    tpMesh.rotation.x = -Math.PI / 2;
    tpMesh.position.set(tpX, groundY + 0.014, tpZ);
    tpMesh.receiveShadow = true;
    worldGroup.add(tpMesh);

    // サブピッチのミニゴール2基（白フレーム）
    const miniGoalMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.2 });
    [-1, 1].forEach((side) => {
      const gx = tpX + side * (tpW * 0.5 - 0.72);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 1.9), miniGoalMat);
      bar.position.set(gx, groundY + 0.78, tpZ);
      worldGroup.add(bar);
      [-0.9, 0.9].forEach((oz) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.78, 0.12), miniGoalMat);
        post.position.set(gx, groundY + 0.39, tpZ + oz);
        worldGroup.add(post);
      });
    });

    // サブピッチ脇のモダン練習場クラブハウス（低層）
    modernList.push({ x: tpX, z: tpZ - 6.8, w: 8.6, d: 3.4, h: 3.1, rotY: 0, colorHex: 0x9eabba });
    roofList.push({ x: tpX, y: groundY + 3.35, z: tpZ - 6.8, w: 7.4, d: 2.6, h: 0.55, rotY: 0, colorHex: 0x48525e });

    // スポーツパークの木立クラスター（広葉樹＋針葉樹）
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const lx = tpX + Math.cos(angle) * (tpW * 0.5 + 1.8 + rnd() * 2.0);
      const lz = tpZ + Math.sin(angle) * (tpD * 0.5 + 1.8 + rnd() * 2.0);
      if (lx < 3.6 || lz > -3.6 || lx > ringX - 2.6 || lz < -(ringZ - 2.6)) continue;
      if (lx < plazaHalfX + 1.4 && lz > -(plazaHalfZ + 1.4)) continue;
      if (Math.abs(lx - tpX) < 5.0 && Math.abs(lz - (tpZ - 6.8)) < 2.6) continue;
      if (rnd() < 0.42) {
        pineTreeList.push({ x: lx, z: lz, scale: 0.95 + rnd() * 0.55, colorHex: pineFoliagePalette[Math.floor(rnd() * pineFoliagePalette.length)] });
      } else {
        broadTreeList.push({ x: lx, z: lz, scale: 0.9 + rnd() * 0.55, colorHex: broadFoliagePalette[Math.floor(rnd() * broadFoliagePalette.length)] });
      }
    }

    // ------------------------------------------------------------------
    // 区画B（南西 -X, +Z）：大型マッチデー駐車場＆駐車車両・バス・ファンゾーン
    // ------------------------------------------------------------------
    const pkX = -(plazaHalfX + 9.2);
    const pkZ = plazaHalfZ + 8.6;
    const pkW = 14.6;
    const pkD = 10.6;
    addSidewalk(pkW + 2.2, pkD + 2.2, pkX, pkZ, 0.002);
    const pkTex = ensureParkingLotTexture(THREE);
    const pkMat = new THREE.MeshStandardMaterial({
      color: preset === 'day' ? 0xd4dae0 : (preset === 'evening' ? 0xbcb2b2 : 0x9aa4b0),
      map: pkTex || null,
      roughness: 0.94,
      metalness: 0.02,
      envMapIntensity: 0.11,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });
    const pkMesh = new THREE.Mesh(new THREE.PlaneGeometry(pkW, pkD), pkMat);
    pkMesh.name = 'MatchdayParkingLot';
    pkMesh.rotation.x = -Math.PI / 2;
    pkMesh.position.set(pkX, groundY + 0.014, pkZ);
    pkMesh.receiveShadow = true;
    worldGroup.add(pkMesh);

    // 駐車場と西・南アクセス路を結ぶ連絡車路
    addAsphaltPatch(3.2, 5.0, pkX, pkZ - pkD * 0.5 - 2.0, 0.012);
    addAsphaltPatch(5.2, 3.0, pkX + pkW * 0.5 + 2.2, pkZ, 0.012);

    // 駐車場内の整然とした駐車乗用車（4列）＋サポーターバス
    const parkRowsZ = [pkZ - 3.6, pkZ - 0.9, pkZ + 0.9, pkZ + 3.6];
    const parkCols = qProfile.mode === 'low' ? 6 : 9;
    parkRowsZ.forEach((rz, rowIdx) => {
      for (let c = 0; c < parkCols; c++) {
        if (rnd() < 0.20) continue; // 自然な空きスペース
        const cx = pkX - pkW * 0.42 + (c / Math.max(1, parkCols - 1)) * (pkW * 0.84);
        vehicleList.push({
          x: cx + (rnd() - 0.5) * 0.15,
          z: rz + (rnd() - 0.5) * 0.12,
          rotY: (rowIdx % 2 === 0 ? Math.PI * 0.5 : -Math.PI * 0.5) + (rnd() - 0.5) * 0.08,
          len: 1.55 + rnd() * 0.25,
          w: 0.78 + rnd() * 0.10,
          h: 0.56 + rnd() * 0.12,
          colorHex: carPalette[Math.floor(rnd() * carPalette.length)],
          isBus: false
        });
      }
    });
    // 大型サポーターバス4台（駐車場外縁のバスベイ）
    for (let b = 0; b < 4; b++) {
      vehicleList.push({
        x: pkX - 5.2 + b * 3.4,
        z: pkZ + pkD * 0.5 + 1.45,
        rotY: 0,
        len: 3.1,
        w: 1.05,
        h: 1.15,
        colorHex: b % 2 === 0 ? 0xdde3ea : 0x2c4a6e,
        isBus: true
      });
    }

    // 南西区画のスタジアム寄り角にクラブショップ＆パブ・ファンゾーン棟（低層）
    const pubX = -(plazaHalfX * 0.52);
    const pubZ = plazaHalfZ + 8.4;
    addSidewalk(10.5, 8.8, pubX, pubZ, 0.004);
    gableBrickList.push({ x: pubX - 1.8, z: pubZ, w: 5.2, d: 4.0, h: 3.4, rotY: 0, colorHex: 0xa8644c });
    gableRoofList.push({ x: pubX - 1.8, y: groundY + 3.4, z: pubZ, w: 5.2, d: 4.0, h: 1.45, rotY: 0, colorHex: 0x7a3d2f });
    modernList.push({ x: pubX + 2.8, z: pubZ + 0.3, w: 3.8, d: 3.4, h: 3.0, rotY: 0, colorHex: 0x9aa8b6 });

    // ------------------------------------------------------------------
    // 区画C（北西 -X, -Z）：欧州レンガ・切妻屋根テラスハウス住宅街＆運河・橋
    // ------------------------------------------------------------------
    const thBaseX = -(plazaHalfX + 4.2);
    const thRowsZ = [-(plazaHalfZ + 4.8), -(plazaHalfZ + 12.6)];
    thRowsZ.forEach((rz, rIdx) => {
      const count = 4;
      for (let i = 0; i < count; i++) {
        const hx = thBaseX - i * 4.2;
        if (hx < -(ringX - 4.0)) continue;
        const hw = 3.85;
        const hd = 3.4;
        const hh = 3.3 + (i % 2) * 0.35;
        const bCol = brickPalette[(rIdx * 3 + i) % brickPalette.length];
        const rCol = gableRoofPalette[(rIdx + i) % gableRoofPalette.length];
        gableBrickList.push({ x: hx, z: rz, w: hw, d: hd, h: hh, rotY: 0, colorHex: bCol });
        gableRoofList.push({ x: hx, y: groundY + hh, z: rz, w: hw, d: hd, h: 1.35, rotY: 0, colorHex: rCol });
      }
    });
    // 北側通り沿い（-X, 住宅街区東側）のテラスハウス列
    for (let i = 0; i < 3; i++) {
      const hx = -6.8 - i * 4.1;
      const hz = -(plazaHalfZ + 8.6);
      const hh = 3.5 + (i % 2) * 0.3;
      gableBrickList.push({ x: hx, z: hz, w: 3.8, d: 3.5, h: hh, rotY: 0, colorHex: brickPalette[(i + 2) % brickPalette.length] });
      gableRoofList.push({ x: hx, y: groundY + hh, z: hz, w: 3.8, d: 3.5, h: 1.4, rotY: 0, colorHex: gableRoofPalette[(i + 1) % gableRoofPalette.length] });
    }

    // 北側外周を横切る運河（カナール）＋両岸の石積み護岸＋北アクセス道路の橋
    const canalZ = -(ringZ + 9.2);
    const canalLen = 172;
    const canalW = 6.2;
    const canalWaterMat = new THREE.MeshStandardMaterial({
      color: preset === 'day' ? 0x26546e : (preset === 'evening' ? 0x454f68 : 0x16293d),
      roughness: 0.24,
      metalness: 0.35,
      envMapIntensity: 0.55
    });
    const canalMesh = new THREE.Mesh(new THREE.PlaneGeometry(canalLen, canalW), canalWaterMat);
    canalMesh.name = 'CityCanalWater';
    canalMesh.rotation.x = -Math.PI / 2;
    canalMesh.position.set(0, groundY + 0.004, canalZ);
    worldGroup.add(canalMesh);

    const bankMat = new THREE.MeshStandardMaterial({ color: 0x5c646d, roughness: 0.90, metalness: 0.05, envMapIntensity: 0.14 });
    [-1, 1].forEach((side) => {
      const bank = new THREE.Mesh(new THREE.BoxGeometry(canalLen, 0.24, 0.85), bankMat);
      bank.position.set(0, groundY + 0.08, canalZ + side * (canalW * 0.5 + 0.38));
      worldGroup.add(bank);
    });
    // 運河を渡る北アクセス道路の橋（欄干付き）
    const bridgeRailMat = new THREE.MeshStandardMaterial({ color: 0x8e99a4, roughness: 0.55, metalness: 0.35 });
    [-1, 1].forEach((side) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.65, canalW + 2.4), bridgeRailMat);
      rail.position.set(side * (roadW * 0.5 + 0.15), groundY + 0.34, canalZ);
      worldGroup.add(rail);
    });

    // ------------------------------------------------------------------
    // 区画D（南東 +X, +Z）：スタジアム駅（ガラス屋根駅舎＋複線線路＋電車）＆駅前広場
    // ------------------------------------------------------------------
    const stX = plazaHalfX + 8.6;
    const stZ = plazaHalfZ + 8.4;
    // 駅前プロムナード広場（落ち着いた石畳舗装）
    addSidewalk(18.5, 14.5, stX, stZ, 0.004);

    // 複線鉄道軌道（南東から東へ伸びるバラスト＋レール2線）
    const railZ = stZ + 4.4;
    const railLen = 112;
    const railStartX = 4.2;
    const railCenterX = railStartX + railLen * 0.5;
    const ballastMat = new THREE.MeshStandardMaterial({ color: 0x4b4a48, roughness: 0.96, metalness: 0.0, envMapIntensity: 0.10 });
    const ballast = new THREE.Mesh(new THREE.PlaneGeometry(railLen, 3.6), ballastMat);
    ballast.rotation.x = -Math.PI / 2;
    ballast.position.set(railCenterX, groundY + 0.011, railZ);
    worldGroup.add(ballast);

    const railSteelMat = new THREE.MeshStandardMaterial({ color: 0x8a95a2, roughness: 0.45, metalness: 0.72 });
    [-1.1, -0.45, 0.45, 1.1].forEach((rzOff) => {
      const railBar = new THREE.Mesh(new THREE.BoxGeometry(railLen, 0.08, 0.09), railSteelMat);
      railBar.position.set(railCenterX, groundY + 0.05, railZ + rzOff);
      worldGroup.add(railBar);
    });

    // スタジアム駅ホーム＋ガラス＆鉄骨アーチキャノピー＋駅舎本体
    const platMat = new THREE.MeshStandardMaterial({ color: 0x76808a, roughness: 0.85, metalness: 0.08, envMapIntensity: 0.18 });
    const platform = new THREE.Mesh(new THREE.BoxGeometry(13.8, 0.45, 2.2), platMat);
    platform.position.set(stX, groundY + 0.22, railZ - 2.6);
    worldGroup.add(platform);

    const canopyGlassMat = new THREE.MeshStandardMaterial({
      color: preset === 'day' ? 0x7ba4c6 : (preset === 'evening' ? 0x8c8ea8 : 0x4a6684),
      emissive: isLitTime ? new THREE.Color(0xffdfa8) : new THREE.Color(0x000000),
      emissiveIntensity: isLitTime ? (preset === 'night' ? 0.35 : 0.22) : 0.0,
      roughness: 0.28,
      metalness: 0.32,
      transparent: true,
      opacity: 0.82
    });
    const canopyRoof = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.75, 12.6, 10, 1, true, 0, Math.PI),
      canopyGlassMat
    );
    canopyRoof.rotation.z = Math.PI / 2;
    canopyRoof.scale.set(0.55, 1, 1);
    canopyRoof.position.set(stX, groundY + 2.15, railZ - 2.6);
    worldGroup.add(canopyRoof);

    // 駅舎コンコース棟（ガラス＆コンクリ）
    modernList.push({ x: stX, z: stZ - 2.6, w: 9.8, d: 3.8, h: 3.6, rotY: 0, colorHex: 0xa6b2be });
    roofList.push({ x: stX, y: groundY + 3.85, z: stZ - 2.6, w: 8.4, d: 2.8, h: 0.55, rotY: 0, colorHex: 0x4b5560 });

    // ホームに停車中の3両編成通勤電車
    const trainBodyMat = new THREE.MeshStandardMaterial({ color: 0xd4dce4, roughness: 0.38, metalness: 0.25 });
    const trainStripeMat = new THREE.MeshStandardMaterial({ color: 0x2a669c, roughness: 0.45, metalness: 0.2 });
    for (let tc = -1; tc <= 1; tc++) {
      const carX = stX + tc * 4.4;
      const car = new THREE.Mesh(new THREE.BoxGeometry(4.0, 1.15, 0.96), trainBodyMat);
      car.position.set(carX, groundY + 0.66, railZ - 0.78);
      worldGroup.add(car);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(4.04, 0.28, 0.99), trainStripeMat);
      stripe.position.set(carX, groundY + 0.78, railZ - 0.78);
      worldGroup.add(stripe);
    }

    // 駅前商業・ホテル棟（スタジアム南東角）
    const hotelX = plazaHalfX * 0.52;
    const hotelZ = plazaHalfZ + 8.6;
    addSidewalk(10.0, 8.2, hotelX, hotelZ, 0.004);
    modernList.push({ x: hotelX, z: hotelZ, w: 6.4, d: 4.4, h: 5.4, rotY: 0, colorHex: 0xb0bac4 });
    roofList.push({ x: hotelX, y: groundY + 5.75, z: hotelZ, w: 5.0, d: 3.2, h: 0.7, rotY: 0, colorHex: 0x4e5864 });

    // 4方向アクセス道路＆環状アベニュー上の走行車両（生き生きした交通感）
    const roadCarSpots = [
      { x: -0.95, z: plazaHalfZ + 6.5, rotY: Math.PI * 0.5 },
      { x: 0.95, z: plazaHalfZ + 12.2, rotY: -Math.PI * 0.5 },
      { x: -0.95, z: -(plazaHalfZ + 7.5), rotY: Math.PI * 0.5 },
      { x: 0.95, z: -(plazaHalfZ + 14.0), rotY: -Math.PI * 0.5 },
      { x: plazaHalfX + 7.0, z: 0.95, rotY: 0 },
      { x: plazaHalfX + 13.5, z: -0.95, rotY: Math.PI },
      { x: -(plazaHalfX + 6.8), z: 0.95, rotY: 0 },
      { x: -(plazaHalfX + 13.2), z: -0.95, rotY: Math.PI },
      { x: -16, z: ringZ - 0.95, rotY: 0 },
      { x: 14, z: ringZ + 0.95, rotY: Math.PI },
      { x: -18, z: -ringZ + 0.95, rotY: Math.PI },
      { x: 18, z: -ringZ - 0.95, rotY: 0 },
      { x: ringX - 0.95, z: -12, rotY: Math.PI * 0.5 },
      { x: -ringX + 0.95, z: 10, rotY: -Math.PI * 0.5 }
    ];
    roadCarSpots.forEach((rc) => {
      vehicleList.push({
        x: rc.x,
        z: rc.z,
        rotY: rc.rotY,
        len: 1.6 + rnd() * 0.22,
        w: 0.80,
        h: 0.58 + rnd() * 0.1,
        colorHex: carPalette[Math.floor(rnd() * carPalette.length)],
        isBus: false
      });
    });

    // ------------------------------------------------------------------
    // 4. 外周環状アベニューの外側（半径 43〜88m）：多層スカイライン＆住宅街・公園
    // ------------------------------------------------------------------
    const isBlockedForOuterBuilding = (x, z, halfW, halfD) => {
      // 環状アベニュー内側（4区画配置済み）は除外
      if (Math.abs(x) < ringX + 3.2 + halfW && Math.abs(z) < ringZ + 3.2 + halfD) return true;
      // 4方向アクセス大通りコリジョン
      if (Math.abs(x) < 3.6 + halfW || Math.abs(z) < 3.6 + halfD) return true;
      // 北側の運河コリジョン
      if (Math.abs(z - canalZ) < canalW * 0.5 + 2.4 + halfD) return true;
      // 南東〜東側の鉄道路線コリジョン
      if (x > 2 && Math.abs(z - railZ) < 3.2 + halfD) return true;
      return false;
    };

    const placedFootprints = [];
    const overlapsExisting = (x, z, rad) => {
      for (let i = 0; i < placedFootprints.length; i++) {
        const p = placedFootprints[i];
        const dx = x - p.x;
        const dz = z - p.z;
        const minD = rad + p.r;
        if (dx * dx + dz * dz < minD * minD) return true;
      }
      return false;
    };

    const rings = [
      { rMin: 43, rMax: 62, count: Math.round(76 * densityScale), hMin: 5.2, hMax: 13.5, wMin: 4.0, wMax: 7.4 },
      { rMin: 63, rMax: 86, count: Math.round(68 * densityScale), hMin: 11.5, hMax: 25.0, wMin: 4.8, wMax: 9.0 }
    ];

    rings.forEach((ring, ringIdx) => {
      let attempts = ring.count * 4;
      let added = 0;
      while (added < ring.count && attempts-- > 0) {
        const ang = (added / Math.max(1, ring.count)) * Math.PI * 2 + (rnd() - 0.5) * 0.36;
        const dist = ring.rMin + rnd() * (ring.rMax - ring.rMin);
        const bx = Math.cos(ang) * dist;
        const bz = Math.sin(ang) * dist;
        const bw = ring.wMin + rnd() * (ring.wMax - ring.wMin);
        const bd = ring.wMin * 0.82 + rnd() * (ring.wMax - ring.wMin) * 0.82;
        const fpRad = Math.hypot(bw, bd) * 0.56 + 0.9;
        if (isBlockedForOuterBuilding(bx, bz, bw * 0.55, bd * 0.55)) continue;
        if (overlapsExisting(bx, bz, fpRad)) continue;

        // 地域ゾーニング：西〜北西はレンガ＆切妻屋根住宅街、北・東・南東は都市オフィス・タワー群
        const isWestResidential = bx < -12 && ringIdx === 0;
        let skyBoost = 1.0;
        if (ringIdx === 1) {
          if (bz < -24) skyBoost = 1.22;
          else if (bx > 36) skyBoost = 1.15;
        }
        const rotY = Math.floor(rnd() * 4) * Math.PI * 0.5;
        placedFootprints.push({ x: bx, z: bz, r: fpRad });

        if (isWestResidential && rnd() < 0.75) {
          const hh = 3.8 + rnd() * 3.4;
          gableBrickList.push({
            x: bx, z: bz, w: Math.min(5.6, bw), d: Math.min(4.6, bd), h: hh, rotY,
            colorHex: brickPalette[Math.floor(rnd() * brickPalette.length)]
          });
          gableRoofList.push({
            x: bx, y: groundY + hh, z: bz, w: Math.min(5.6, bw), d: Math.min(4.6, bd), h: 1.5 + rnd() * 0.6, rotY,
            colorHex: gableRoofPalette[Math.floor(rnd() * gableRoofPalette.length)]
          });
        } else {
          const isBrick = ringIdx === 0 ? rnd() < 0.42 : rnd() < 0.16;
          const bh = (ring.hMin + rnd() * (ring.hMax - ring.hMin)) * skyBoost;
          const item = {
            x: bx, z: bz, w: bw, d: bd, h: bh, rotY,
            colorHex: isBrick
              ? brickPalette[Math.floor(rnd() * brickPalette.length)]
              : modernPalette[Math.floor(rnd() * modernPalette.length)]
          };
          if (isBrick) brickList.push(item);
          else modernList.push(item);

          if (rnd() < 0.62) {
            const rw = bw * (0.48 + rnd() * 0.28);
            const rd = bd * (0.48 + rnd() * 0.28);
            const rh = isBrick ? (0.7 + rnd() * 0.9) : (1.2 + rnd() * 2.4);
            roofList.push({
              x: bx, y: groundY + bh + rh * 0.5 - 0.04, z: bz,
              w: rw, d: rd, h: rh, rotY,
              colorHex: roofPalette[Math.floor(rnd() * roofPalette.length)]
            });
          }
        }
        added++;
      }
    });

    // 並木：運河沿い＋4方向アクセス道路の街路樹＋外周公園の木立（広葉樹＋針葉樹の2種混成）
    const aveTreeStep = qProfile.mode === 'low' ? 9.5 : 6.6;
    for (let d = 22; d <= 72; d += aveTreeStep) {
      if (Math.abs(d - ringX) < 3.4 || Math.abs(d - ringZ) < 3.4) continue;
      [
        [d, 3.05], [d, -3.05], [-d, 3.05], [-d, -3.05],
        [3.05, d], [-3.05, d], [3.05, -d], [-3.05, -d]
      ].forEach(([tx, tz]) => {
        if (Math.abs(tx) < plazaHalfX + 1.4 && Math.abs(tz) < plazaHalfZ + 1.4) return;
        if (Math.abs(tz - canalZ) < canalW * 0.5 + 1.5) return;
        if (tx > 2 && Math.abs(tz - railZ) < 2.6) return;
        const sc = 0.85 + rnd() * 0.45;
        if (rnd() < 0.28) {
          pineTreeList.push({ x: tx, z: tz, scale: sc, colorHex: pineFoliagePalette[Math.floor(rnd() * pineFoliagePalette.length)] });
        } else {
          broadTreeList.push({ x: tx, z: tz, scale: sc, colorHex: broadFoliagePalette[Math.floor(rnd() * broadFoliagePalette.length)] });
        }
      });
    }
    // 運河両岸の並木
    for (let cx = -72; cx <= 72; cx += (qProfile.mode === 'low' ? 11 : 7.5)) {
      if (Math.abs(cx) < 4.8) continue;
      [-1, 1].forEach((side) => {
        const tz = canalZ + side * (canalW * 0.5 + 1.8);
        if (rnd() < 0.35) {
          pineTreeList.push({ x: cx + (rnd() - 0.5) * 1.2, z: tz, scale: 0.95 + rnd() * 0.5, colorHex: pineFoliagePalette[Math.floor(rnd() * pineFoliagePalette.length)] });
        } else {
          broadTreeList.push({ x: cx + (rnd() - 0.5) * 1.2, z: tz, scale: 0.95 + rnd() * 0.55, colorHex: broadFoliagePalette[Math.floor(rnd() * broadFoliagePalette.length)] });
        }
      });
    }
    // 外周街区間の自然な木立
    const extraTrees = Math.round(52 * densityScale);
    for (let i = 0; i < extraTrees; i++) {
      const ang = rnd() * Math.PI * 2;
      const dist = 42 + rnd() * 38;
      const tx = Math.cos(ang) * dist;
      const tz = Math.sin(ang) * dist;
      if (isBlockedForOuterBuilding(tx, tz, 1.2, 1.2)) continue;
      if (overlapsExisting(tx, tz, 1.6)) continue;
      const sc = 0.95 + rnd() * 0.65;
      if (rnd() < 0.42) {
        pineTreeList.push({ x: tx, z: tz, scale: sc, colorHex: pineFoliagePalette[Math.floor(rnd() * pineFoliagePalette.length)] });
      } else {
        broadTreeList.push({ x: tx, z: tz, scale: sc, colorHex: broadFoliagePalette[Math.floor(rnd() * broadFoliagePalette.length)] });
      }
    }

    // 街灯：4方向大通り＆外周環状アベニュー沿い
    const lampDistList = qProfile.mode === 'low' ? [22, 34, 52] : [20, 29, 44, 58];
    lampDistList.forEach((d, idx) => {
      const side = idx % 2 === 0 ? 2.45 : -2.45;
      lampList.push({ x: d, z: side });
      lampList.push({ x: -d, z: -side });
      lampList.push({ x: side, z: d });
      lampList.push({ x: -side, z: -d });
    });
    // 環状アベニュー沿い＆駅前広場の街灯
    [-22, 22].forEach((p) => {
      lampList.push({ x: p, z: -ringZ + 2.3 });
      lampList.push({ x: p, z: ringZ - 2.3 });
      lampList.push({ x: -ringX + 2.3, z: p * 0.85 });
      lampList.push({ x: ringX - 2.3, z: p * 0.85 });
    });

    const dummy = new THREE.Object3D();
    const tmpCol = new THREE.Color();

    // InstancedMesh 1: モダン中〜高層ビル＆駅舎・商業棟
    if (modernList.length > 0) {
      const texPack = ensureCityFacadeTextures(THREE, preset, 'modern');
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: texPack ? texPack.map : null,
        emissive: isLitTime ? new THREE.Color(0xffdfa6) : new THREE.Color(0x000000),
        emissiveMap: isLitTime && texPack ? texPack.emissiveMap : null,
        emissiveIntensity: preset === 'night' ? 1.25 : (preset === 'evening' ? 0.85 : 0.0),
        roughness: 0.76,
        metalness: 0.18,
        envMapIntensity: 0.45
      });
      const geo = new THREE.BoxGeometry(1, 1, 1);
      const im = new THREE.InstancedMesh(geo, mat, modernList.length);
      im.name = 'CitySkyline_Towers';
      im.castShadow = false;
      im.receiveShadow = false;
      modernList.forEach((b, i) => {
        dummy.position.set(b.x, groundY + b.h * 0.5 - 0.05, b.z);
        dummy.rotation.set(0, b.rotY, 0);
        dummy.scale.set(b.w, b.h, b.d);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
        tmpCol.setHex(b.colorHex);
        im.setColorAt(i, tmpCol);
      });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      worldGroup.add(im);
    }

    // InstancedMesh 2: レンガ建築（中層ビル＋テラスハウス本体を1ドローコールへ統合）
    const allBrickList = brickList.concat(gableBrickList);
    if (allBrickList.length > 0) {
      const texPack = ensureCityFacadeTextures(THREE, preset, 'brick');
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: texPack ? texPack.map : null,
        emissive: isLitTime ? new THREE.Color(0xffd28e) : new THREE.Color(0x000000),
        emissiveMap: isLitTime && texPack ? texPack.emissiveMap : null,
        emissiveIntensity: preset === 'night' ? 1.15 : (preset === 'evening' ? 0.78 : 0.0),
        roughness: 0.88,
        metalness: 0.04,
        envMapIntensity: 0.24
      });
      const geo = new THREE.BoxGeometry(1, 1, 1);
      const im = new THREE.InstancedMesh(geo, mat, allBrickList.length);
      im.name = 'CitySkyline_BrickBuildings';
      im.castShadow = false;
      im.receiveShadow = false;
      allBrickList.forEach((b, i) => {
        dummy.position.set(b.x, groundY + b.h * 0.5 - 0.05, b.z);
        dummy.rotation.set(0, b.rotY, 0);
        dummy.scale.set(b.w, b.h, b.d);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
        tmpCol.setHex(b.colorHex);
        im.setColorAt(i, tmpCol);
      });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      worldGroup.add(im);
    }

    // InstancedMesh 3: 欧州テラスハウスの切妻三角屋根群
    if (gableRoofList.length > 0) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.86,
        metalness: 0.06,
        envMapIntensity: 0.22
      });
      const geo = createGableRoofGeometry(THREE);
      const im = new THREE.InstancedMesh(geo, mat, gableRoofList.length);
      im.name = 'CitySkyline_GableRoofs';
      im.castShadow = false;
      im.receiveShadow = false;
      gableRoofList.forEach((r, i) => {
        dummy.position.set(r.x, r.y - 0.05, r.z);
        dummy.rotation.set(0, r.rotY, 0);
        dummy.scale.set(r.w, r.h, r.d);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
        tmpCol.setHex(r.colorHex);
        im.setColorAt(i, tmpCol);
      });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      worldGroup.add(im);
    }

    // InstancedMesh 4: ビル屋上ペントハウス・段差ディテール
    if (roofList.length > 0) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.86,
        metalness: 0.12,
        envMapIntensity: 0.28
      });
      const geo = new THREE.BoxGeometry(1, 1, 1);
      const im = new THREE.InstancedMesh(geo, mat, roofList.length);
      im.name = 'CitySkyline_Roofs';
      im.castShadow = false;
      im.receiveShadow = false;
      roofList.forEach((r, i) => {
        dummy.position.set(r.x, r.y, r.z);
        dummy.rotation.set(0, r.rotY, 0);
        dummy.scale.set(r.w, r.h, r.d);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
        tmpCol.setHex(r.colorHex);
        im.setColorAt(i, tmpCol);
      });
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      worldGroup.add(im);
    }

    // InstancedMesh 5 & 6: 駐車車両・サポーターバス・走行車（車体＋キャビン/窓の2ドローコール）
    if (vehicleList.length > 0) {
      const bodyGeo = new THREE.BoxGeometry(1, 1, 1);
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.35, envMapIntensity: 0.45 });
      const bodyIm = new THREE.InstancedMesh(bodyGeo, bodyMat, vehicleList.length);
      bodyIm.name = 'CityWorld_VehicleBodies';
      bodyIm.castShadow = false;
      bodyIm.receiveShadow = false;

      const cabinGeo = new THREE.BoxGeometry(1, 1, 1);
      const cabinMat = new THREE.MeshStandardMaterial({ color: 0x2a394a, roughness: 0.28, metalness: 0.4, envMapIntensity: 0.55 });
      const cabinIm = new THREE.InstancedMesh(cabinGeo, cabinMat, vehicleList.length);
      cabinIm.name = 'CityWorld_VehicleCabins';
      cabinIm.castShadow = false;
      cabinIm.receiveShadow = false;

      vehicleList.forEach((v, i) => {
        const lowerH = v.isBus ? v.h * 0.78 : v.h * 0.56;
        dummy.position.set(v.x, groundY + lowerH * 0.5 + 0.06, v.z);
        dummy.rotation.set(0, v.rotY, 0);
        dummy.scale.set(v.len, lowerH, v.w);
        dummy.updateMatrix();
        bodyIm.setMatrixAt(i, dummy.matrix);
        tmpCol.setHex(v.colorHex);
        bodyIm.setColorAt(i, tmpCol);

        const cabH = v.isBus ? v.h * 0.32 : v.h * 0.48;
        const cabLen = v.isBus ? v.len * 0.90 : v.len * 0.54;
        const cabW = v.isBus ? v.w * 0.96 : v.w * 0.86;
        dummy.position.set(v.x, groundY + lowerH + cabH * 0.42 + 0.04, v.z);
        dummy.rotation.set(0, v.rotY, 0);
        dummy.scale.set(cabLen, cabH, cabW);
        dummy.updateMatrix();
        cabinIm.setMatrixAt(i, dummy.matrix);
      });
      bodyIm.instanceMatrix.needsUpdate = true;
      if (bodyIm.instanceColor) bodyIm.instanceColor.needsUpdate = true;
      cabinIm.instanceMatrix.needsUpdate = true;
      worldGroup.add(bodyIm);
      worldGroup.add(cabinIm);
    }

    // InstancedMesh 7, 8, 9: 樹木（幹共通＋広葉樹クラウン＋針葉樹円錐の3ドローコール）
    const totalTrees = broadTreeList.length + pineTreeList.length;
    if (totalTrees > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.11, 0.17, 1.0, 5);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4e3b2c, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.12 });
      const trunkIm = new THREE.InstancedMesh(trunkGeo, trunkMat, totalTrees);
      trunkIm.name = 'CitySkyline_TreeTrunks';
      trunkIm.castShadow = false;
      trunkIm.receiveShadow = false;

      let tIdx = 0;
      if (broadTreeList.length > 0) {
        const canopyGeo = new THREE.DodecahedronGeometry(0.92, 0);
        const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.90, metalness: 0.0, envMapIntensity: 0.16 });
        const canopyIm = new THREE.InstancedMesh(canopyGeo, canopyMat, broadTreeList.length);
        canopyIm.name = 'CitySkyline_TreeCanopies';
        canopyIm.castShadow = false;
        canopyIm.receiveShadow = false;
        broadTreeList.forEach((t, i) => {
          const sc = t.scale;
          const trunkH = 1.15 * sc;
          dummy.position.set(t.x, groundY + trunkH * 0.5 - 0.04, t.z);
          dummy.rotation.set(0, i * 0.7, 0);
          dummy.scale.set(sc, trunkH, sc);
          dummy.updateMatrix();
          trunkIm.setMatrixAt(tIdx++, dummy.matrix);

          dummy.position.set(t.x, groundY + trunkH + 0.58 * sc, t.z);
          dummy.rotation.set((i % 5) * 0.25, i * 1.1, 0);
          dummy.scale.set(sc * 1.08, sc * 0.90, sc * 1.02);
          dummy.updateMatrix();
          canopyIm.setMatrixAt(i, dummy.matrix);
          tmpCol.setHex(t.colorHex);
          canopyIm.setColorAt(i, tmpCol);
        });
        canopyIm.instanceMatrix.needsUpdate = true;
        if (canopyIm.instanceColor) canopyIm.instanceColor.needsUpdate = true;
        worldGroup.add(canopyIm);
      }

      if (pineTreeList.length > 0) {
        const pineGeo = new THREE.ConeGeometry(0.88, 2.35, 6);
        const pineMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.15 });
        const pineIm = new THREE.InstancedMesh(pineGeo, pineMat, pineTreeList.length);
        pineIm.name = 'CitySkyline_PineTrees';
        pineIm.castShadow = false;
        pineIm.receiveShadow = false;
        pineTreeList.forEach((t, i) => {
          const sc = t.scale;
          const trunkH = 0.85 * sc;
          dummy.position.set(t.x, groundY + trunkH * 0.5 - 0.04, t.z);
          dummy.rotation.set(0, i * 0.5, 0);
          dummy.scale.set(sc, trunkH, sc);
          dummy.updateMatrix();
          trunkIm.setMatrixAt(tIdx++, dummy.matrix);

          dummy.position.set(t.x, groundY + trunkH + 1.05 * sc, t.z);
          dummy.rotation.set(0, i * 0.9, 0);
          dummy.scale.set(sc * 0.95, sc * 1.10, sc * 0.95);
          dummy.updateMatrix();
          pineIm.setMatrixAt(i, dummy.matrix);
          tmpCol.setHex(t.colorHex);
          pineIm.setColorAt(i, tmpCol);
        });
        pineIm.instanceMatrix.needsUpdate = true;
        if (pineIm.instanceColor) pineIm.instanceColor.needsUpdate = true;
        worldGroup.add(pineIm);
      }

      trunkIm.instanceMatrix.needsUpdate = true;
      worldGroup.add(trunkIm);
    }

    // InstancedMesh 10 & 11: 外周街灯（ポール＋光源ヘッド）＋夕暮れ/ナイター近景グロースプライト
    if (lampList.length > 0) {
      const postGeo = new THREE.CylinderGeometry(0.055, 0.085, 1.0, 5);
      const postMat = new THREE.MeshStandardMaterial({ color: 0x363f4a, roughness: 0.58, metalness: 0.55 });
      const postIm = new THREE.InstancedMesh(postGeo, postMat, lampList.length);
      postIm.name = 'CitySkyline_LampPosts';
      postIm.castShadow = false;
      postIm.receiveShadow = false;

      const bulbGeo = new THREE.SphereGeometry(0.17, 6, 5);
      const bulbMat = isLitTime
        ? new THREE.MeshBasicMaterial({ color: preset === 'night' ? 0xffe4a8 : 0xffd796 })
        : new THREE.MeshStandardMaterial({ color: 0xcbd2da, roughness: 0.4, metalness: 0.1 });
      const bulbIm = new THREE.InstancedMesh(bulbGeo, bulbMat, lampList.length);
      bulbIm.name = 'CitySkyline_LampBulbs';
      bulbIm.castShadow = false;
      bulbIm.receiveShadow = false;

      const streetTex = isLitTime ? ensureGlowTexture(THREE, 'street') : null;
      const maxCityLampSprites = isSeatMap ? 0 : (qProfile.mode === 'low' ? 8 : (qProfile.mode === 'standard' ? 12 : 16));
      let addedLampSprites = 0;

      lampList.forEach((l, i) => {
        const postH = 2.65;
        dummy.position.set(l.x, groundY + postH * 0.5 - 0.04, l.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, postH, 1);
        dummy.updateMatrix();
        postIm.setMatrixAt(i, dummy.matrix);

        const bulbY = groundY + postH + 0.05;
        dummy.position.set(l.x, bulbY, l.z);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bulbIm.setMatrixAt(i, dummy.matrix);

        if (streetTex && addedLampSprites < maxCityLampSprites) {
          const dist = Math.hypot(l.x, l.z);
          if (dist <= 46) {
            const spMat = new THREE.SpriteMaterial({
              map: streetTex,
              color: 0xffd68a,
              transparent: true,
              opacity: preset === 'night' ? 0.56 : 0.42,
              depthWrite: false,
              blending: THREE.AdditiveBlending
            });
            const sp = new THREE.Sprite(spMat);
            sp.position.set(l.x, bulbY, l.z);
            const sc = preset === 'night' ? 1.55 : 1.32;
            sp.scale.set(sc, sc, 1);
            sp.renderOrder = 4;
            sp.userData = { baseScale: sc, baseScaleX: sc, baseScaleY: sc, phase: i * 0.85, baseOpacity: spMat.opacity };
            worldGroup.add(sp);
            activeGlareSprites.push(sp);
            activeGlareCount++;
            addedLampSprites++;
          }
        }
      });
      postIm.instanceMatrix.needsUpdate = true;
      bulbIm.instanceMatrix.needsUpdate = true;
      worldGroup.add(postIm);
      worldGroup.add(bulbIm);
    }

    root.add(worldGroup);
  }

  function resolveMatchRoofCutMode(optsOverride) {
    if (match3d && match3d.prematchIntro && match3d.prematchIntro.active) {
      if (match3d.prematchIntro.cutIndex === 0) return 'none';
    } else if (optsOverride && optsOverride.prematchIntro) {
      return 'none';
    }
    const camMode = getMatchCameraMode();
    if (match3d && match3d.pkActive) return 'south_east';
    if (camMode === 'goal') {
      const pSide = (match3d && match3d.playerSide) || (optsOverride && optsOverride.playerSide) || 'home';
      const swapped = Boolean((match3d && match3d.sidesSwapped) || (optsOverride && optsOverride.sidesSwapped));
      const defendRight = (pSide === 'home') ? swapped : !swapped;
      return defendRight ? 'east' : 'west';
    }
    return 'south';
  }

  function applyMatchRoofVisibility(force = false, optsOverride = null) {
    if (!matchRoofCutawayState || activeMode !== 'match') return;
    const st = matchRoofCutawayState;
    const nextCut = resolveMatchRoofCutMode(optsOverride);
    if (!force && st.lastCutMode === nextCut) return;
    st.lastCutMode = nextCut;

    const cp = st.clipPlane;
    if (cp) {
      if (nextCut === 'none') {
        // 全周屋根をフル表示（試合前スタジアム俯瞰カット用）
        cp.normal.set(0, 1, 0);
        cp.constant = 9999;
      } else if (nextCut === 'west') {
        cp.normal.set(1, 0, 0);
        cp.constant = -(st.pitchMinX * 0.90);
      } else if (nextCut === 'east') {
        cp.normal.set(-1, 0, 0);
        cp.constant = st.pitchMaxX * 0.90;
      } else if (nextCut === 'south_east') {
        cp.normal.set(-0.65, 0, -0.76).normalize();
        cp.constant = Math.max(st.pitchMaxX, st.pitchMaxZ) * 0.86;
      } else {
        // 'south': TV / VIP / ベンチ視点は手前(+Z)メインスタンド側と近接トラスをクリーンにカット
        cp.normal.set(0, 0, -1);
        cp.constant = st.pitchMaxZ * 0.72;
      }
    }

    let hiddenCount = 0;
    const isSideHidden = (side) => {
      if (!side || nextCut === 'none') return false;
      if (nextCut === 'south_east') return side === 'south' || side === 'east';
      return side === nextCut;
    };

    for (let i = 0; i < st.nodes.length; i++) {
      const item = st.nodes[i];
      if (!item || !item.obj) continue;
      if (item.isBowlRing) {
        // ボウルリング本体は表示し、clipPlaneでカメラ側のみ綺麗にカット
        item.obj.visible = true;
      } else if (item.standSide) {
        const hide = isSideHidden(item.standSide);
        item.obj.visible = !hide;
        if (hide) hiddenCount++;
      } else if (cp && item.center) {
        // ボウル型の個別トラス・アーチ・バットレス等はカメラ側にあるものだけ非表示
        const d = cp.distanceToPoint(item.center);
        const hide = d < -0.35;
        item.obj.visible = !hide;
        if (hide) hiddenCount++;
      }
    }

    // 屋根裏グロースプライトも表示側の屋根のみ点灯（浮遊グローを防止）
    if (Array.isArray(st.roofSprites)) {
      for (let i = 0; i < st.roofSprites.length; i++) {
        const sp = st.roofSprites[i];
        if (!sp) continue;
        const side = sp.userData && sp.userData.roofStandSide;
        if (side) {
          sp.visible = !isSideHidden(side);
        } else if (cp) {
          sp.visible = cp.distanceToPoint(sp.position) >= -0.25;
        }
      }
    }
    cutawayHiddenCount = hiddenCount;
  }

  function buildGlbStadiumGroup(THREE, templateScene, opts) {
    const root = new THREE.Group();
    const isSeatMap = opts && opts.mode === 'seatmap';
    const isMatchMode = opts && opts.mode === 'match';
    const isTrophyLift = opts && opts.mode === 'trophy_lift';
    const primaryHex = parseSafeColor(opts && opts.primaryColor, '#2ecc71');
    const secondaryHex = parseSafeColor(opts && opts.secondaryColor, '#f39c12');
    const primaryColor = new THREE.Color(primaryHex);
    const secondaryColor = new THREE.Color(secondaryHex);
    const seatTintColor = new THREE.Color(0xffffff).lerp(primaryColor, isSeatMap ? 0.35 : 0.58);
    const matchCrowdTex = (isMatchMode || isTrophyLift)
      ? createMatchCrowdSeatTexture(
        THREE,
        primaryHex,
        secondaryHex,
        typeof (opts && opts.attendanceRatio) === 'number' ? opts.attendanceRatio : (isTrophyLift ? 0.96 : 0.88)
      )
      : null;

    cutawayHiddenCount = 0;
    matchRoofCutawayState = null;
    const model = templateScene.clone(true);
    const currentPreset = normalizeTimePreset((opts && opts.timePreset) || activeTimePreset);
    const matchRoofCandidates = [];
    const matchRoofClipPlane = isMatchMode ? new THREE.Plane(new THREE.Vector3(0, 0, -1), 5.0) : null;
    model.traverse((obj) => {
      if (!obj.userData) obj.userData = {};
      obj.userData.isSharedGlbAsset = true;
      const n = obj.name || '';
      // 台座メッシュ（Plinth / Plinth_Slab / Plinth_Rim）を非表示にしてジオラマプレート感を解消
      if (/^(?:Plinth|Plinth_Slab|Plinth_Rim)$/i.test(n)) {
        obj.visible = false;
        obj.castShadow = false;
        obj.receiveShadow = false;
        return;
      }

      if ((isSeatMap || isTrophyLift) && CUTAWAY_NODE_RE.test(n)) {
        obj.visible = false;
        cutawayHiddenCount++;
        return;
      }

      let isMatchBowlRing = false;
      if (isMatchMode && CUTAWAY_NODE_RE.test(n)) {
        const isBowlRing = /^(?:Bowl_Roof_Outer|Bowl_Roof_Skylight|Roof_LED_Ring)$/i.test(n);
        isMatchBowlRing = isBowlRing;
        let standSide = null;
        if (/^Stand_Main_/i.test(n)) standSide = 'south';
        else if (/^Stand_Back_/i.test(n)) standSide = 'north';
        else if (/^Stand_West_/i.test(n)) standSide = 'west';
        else if (/^Stand_East_/i.test(n)) standSide = 'east';
        else if (/^Clubhouse_Roof$/i.test(n)) standSide = 'south';
        if (obj.isMesh) {
          obj.castShadow = false;
          obj.receiveShadow = true;
        }
        matchRoofCandidates.push({ obj, isBowlRing, standSide });
      }

      if (obj.isMesh) {
        // 平面・床・ネット・看板・遠景小物・階段通路等は影を落とさず受けるのみにしてシャドウパスを大幅高速化
        const skipCast = /^(?:Pitch_Turf|Pitch_Apron|Plaza_Surface|Plinth|LED_|Goal_Net_|Dugout_|Flag|Tree_|Bowl_Aisles|Bowl_FrontParapet|Bowl_AisleRail|Bowl_Vomitory|Stand_.*_(?:Aisles|AislePosts|AisleRail|Vomitory|FrontParapet|FrontRail))/i.test(n);
        const skipMatchStandShadow = isMatchMode && /^(?:Bowl_|Stand_|Tier_|Facade|OuterWall|Corner_|Concourse|Canopy|Roof)/i.test(n);
        obj.castShadow = !skipCast && !skipMatchStandShadow;
        obj.receiveShadow = true;
        if (obj.material && !Array.isArray(obj.material)) {
          const mn = obj.material.name || '';
          if (/^Flag_\-?\d+_\-?\d+$/i.test(n)) {
            // コーナーフラッグ：クラブカラーに影響されず視認性の高い定番ブライトオレンジに統一
            const clonedMat = obj.material.clone();
            clonedMat.color.set('#f97316');
            if (clonedMat.emissive) {
              clonedMat.emissive.set('#000000');
              clonedMat.emissiveIntensity = 0;
            }
            if (typeof clonedMat.roughness === 'number') clonedMat.roughness = 0.68;
            if (typeof clonedMat.metalness === 'number') clonedMat.metalness = 0.0;
            obj.material = clonedMat;
            obj.userData.isSharedGlbAsset = false;
            obj.userData.isSharedGlbGeoOnly = true;
          } else if (/^FlagPole_/i.test(n)) {
            const clonedMat = obj.material.clone();
            clonedMat.color.set('#f1f5f9');
            if (clonedMat.emissive) {
              clonedMat.emissive.set('#000000');
              clonedMat.emissiveIntensity = 0;
            }
            obj.material = clonedMat;
            obj.userData.isSharedGlbAsset = false;
            obj.userData.isSharedGlbGeoOnly = true;
          } else if (mn === 'Mat_Trim' || mn === 'Mat_LED' || mn === 'Mat_PlinthEdge') {
            const clonedMat = obj.material.clone();
            clonedMat.color.copy(primaryColor);
            if (clonedMat.emissive) {
              clonedMat.emissive.copy(primaryColor);
              clonedMat.emissiveIntensity = mn === 'Mat_LED' ? 1.05 : (mn === 'Mat_PlinthEdge' ? 0.28 : 0.45);
            }
            obj.material = clonedMat;
            obj.userData.isSharedGlbAsset = false;
            obj.userData.isSharedGlbGeoOnly = true;
          } else if (mn === 'Mat_Secondary') {
            const clonedMat = obj.material.clone();
            clonedMat.color.copy(secondaryColor);
            if (clonedMat.emissive) {
              clonedMat.emissive.copy(secondaryColor);
              clonedMat.emissiveIntensity = 0.32;
            }
            obj.material = clonedMat;
            obj.userData.isSharedGlbAsset = false;
            obj.userData.isSharedGlbGeoOnly = true;
          } else if (mn === 'Mat_Seats') {
            const clonedMat = obj.material.clone();
            const use3dSeats = getQualityProfile().render3dSeats;
            if ((isMatchMode || isTrophyLift) && matchCrowdTex) {
              clonedMat.map = matchCrowdTex;
              clonedMat.color.setHex(0xffffff);
              if (typeof clonedMat.roughness === 'number') clonedMat.roughness = 0.86;
              if (typeof clonedMat.envMapIntensity === 'number') clonedMat.envMapIntensity = 0.35;
              clonedMat.needsUpdate = true;
            } else if (use3dSeats) {
              // 立体3Dシートの下地は落ち着いたコンクリート調に保ち、椅子と階段通路のコントラストを引き立てる
              clonedMat.color.setHex(0x98a4b3);
              if (typeof clonedMat.roughness === 'number') clonedMat.roughness = 0.88;
              if (typeof clonedMat.envMapIntensity === 'number') clonedMat.envMapIntensity = 0.32;
            } else {
              clonedMat.color.copy(seatTintColor);
            }
            obj.material = clonedMat;
            obj.userData.isSharedGlbAsset = false;
            obj.userData.isSharedGlbGeoOnly = true;
          } else if (mn === 'Mat_Aisle') {
            const clonedMat = obj.material.clone();
            clonedMat.color.setHex(0xffffff);
            if (typeof clonedMat.roughness === 'number') clonedMat.roughness = 0.86;
            if (typeof clonedMat.envMapIntensity === 'number') clonedMat.envMapIntensity = 0.36;
            obj.material = clonedMat;
            obj.userData.isSharedGlbAsset = false;
            obj.userData.isSharedGlbGeoOnly = true;
          } else if (mn === 'Mat_Lamp' || mn === 'Mat_WarmGlow') {
            const clonedMat = obj.material.clone();
            if (clonedMat.emissive) {
              clonedMat.emissiveIntensity = currentPreset === 'day'
                ? 0.14
                : (currentPreset === 'evening' ? 0.85 : 1.15);
            }
            obj.material = clonedMat;
            obj.userData.isSharedGlbAsset = false;
            obj.userData.isSharedGlbGeoOnly = true;
          } else if (/(?:FrontRail|AisleRail|AisleRails)$/i.test(n)) {
            // スタンド手すり：メタリック明色で段差・通路のディテールコントラストを引き締め
            const clonedMat = obj.material.clone();
            clonedMat.color.setHex(0xd2dce6);
            if (typeof clonedMat.roughness === 'number') clonedMat.roughness = 0.36;
            if (typeof clonedMat.metalness === 'number') clonedMat.metalness = 0.62;
            obj.material = clonedMat;
            obj.userData.isSharedGlbAsset = false;
            obj.userData.isSharedGlbGeoOnly = true;
          } else if (/(?:FrontParapet)$/i.test(n)) {
            // スタンド最前列パラペット：暗めスレートで手すり・横断幕・芝とのコントラストを強化
            const clonedMat = obj.material.clone();
            clonedMat.color.setHex(0x28323e);
            if (typeof clonedMat.roughness === 'number') clonedMat.roughness = 0.86;
            if (typeof clonedMat.metalness === 'number') clonedMat.metalness = 0.10;
            obj.material = clonedMat;
            obj.userData.isSharedGlbAsset = false;
            obj.userData.isSharedGlbGeoOnly = true;
          }
        }
        // ボウル屋根リング（Roof_LED_Ring / Bowl_Roof_Outer / Bowl_Roof_Skylight）のクリップ面は
        // Mat_Lamp 等のマテリアルクローン完了後に必ずライブ参照の matchRoofClipPlane を割り当てる
        // （Three.js Material.clone() が clippingPlanes を別 Plane へ複製・固定化するのを防ぐ）
        if (isMatchBowlRing && obj.material && !Array.isArray(obj.material) && matchRoofClipPlane) {
          let ringMat = obj.material;
          if (obj.userData.isSharedGlbAsset !== false) {
            ringMat = obj.material.clone();
            obj.material = ringMat;
            obj.userData.isSharedGlbAsset = false;
            obj.userData.isSharedGlbGeoOnly = true;
          }
          ringMat.clippingPlanes = [matchRoofClipPlane];
          ringMat.clipShadows = false;
          if (ringMat.side !== THREE.DoubleSide) ringMat.side = THREE.DoubleSide;
          ringMat.needsUpdate = true;
        }
      }
    });

    // バウンディングボックスから自動で中央揃え・底面接地・スケール正規化
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    box.getSize(size);
    const maxHoriz = Math.max(size.x || 0, size.z || 0, 0.001);
    const targetSpan = 35.0;
    model.scale.multiplyScalar(targetSpan / maxHoriz);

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

    // 試合モード：カメラの視界を遮る手前側のみ屋根を非表示／クリップし、奥と左右の屋根・軒下ライトを表示
    if (isMatchMode && matchRoofCandidates.length > 0) {
      model.updateMatrixWorld(true);
      const pBoxRoof = new THREE.Box3();
      model.traverse((o) => {
        if (o.isMesh && /^Pitch_Turf$/i.test(o.name || '')) pBoxRoof.expandByObject(o);
      });
      const pitchMinX = pBoxRoof.isEmpty() ? -6.2 : pBoxRoof.min.x;
      const pitchMaxX = pBoxRoof.isEmpty() ? 6.2 : pBoxRoof.max.x;
      const pitchMinZ = pBoxRoof.isEmpty() ? -4.3 : pBoxRoof.min.z;
      const pitchMaxZ = pBoxRoof.isEmpty() ? 4.3 : pBoxRoof.max.z;
      const tmpB = new THREE.Box3();
      const nodesWithCenter = matchRoofCandidates.map((c) => {
        let center = null;
        if (!c.isBowlRing && !c.standSide) {
          tmpB.setFromObject(c.obj);
          if (!tmpB.isEmpty()) {
            center = new THREE.Vector3();
            tmpB.getCenter(center);
          }
        }
        return { ...c, center };
      });
      matchRoofCutawayState = {
        nodes: nodesWithCenter,
        clipPlane: matchRoofClipPlane,
        pitchMinX,
        pitchMaxX,
        pitchMinZ,
        pitchMaxZ,
        roofSprites: [],
        lastCutMode: null
      };
      applyMatchRoofVisibility(true, opts);
    }

    // 深いエメラルド芝＋シャープ白線（1枚統合テクスチャ・省メモリ）を適用
    applyEnhancedPitchSurface(THREE, root, model);

    // ゴールネット網目・後部フレーム & ダグアウト（ガラスキャノピー・座席・接地シャドウ）強化
    enhanceGoalsAndDugouts(THREE, root, model, opts);

    // 時間帯別の投光器・屋根裏ライトグロースプライト・契約中スポンサー連動LEDボードを構築
    buildNightAtmosphereEffects(THREE, root, model, opts, isSeatMap);
    buildScrollingLedRibbons(THREE, root, model, opts);
    if (isMatchMode && matchRoofCutawayState) {
      applyMatchRoofVisibility(true, opts);
    }

    // 無限地面・外周道路・全スタジアム共通の街並みスカイラインを構築（ミニチュア台座感の解消）
    buildSurroundingCityWorld(THREE, root, model, { timePreset: currentPreset, isSeatMap });

    // GLBの座席専用メッシュから区画・段に沿った正確な座席スロットを抽出し、立体個別シートを配置
    const seatLayout = extractStadiumSeatSlots(THREE, model, opts);
    activeSeatSlotCount = (seatLayout && Array.isArray(seatLayout.slots)) ? seatLayout.slots.length : 0;
    activeInstancedSeatCount = 0;
    if (getQualityProfile().render3dSeats && seatLayout && seatLayout.slots.length > 0) {
      const seatIm = buildInstancedStadiumSeats(THREE, root, seatLayout, opts);
      if (seatIm) activeInstancedSeatCount = seatIm.count || seatLayout.slots.length;
    }

    activeMatchCrowdGroup = null;
    trophyLiftRig = null;
    activeMatchCrowdMeta = null;
    activeCrowdFlagMeshes = [];
    if (isSeatMap) {
      if (match3d && match3d.prematchIntro) {
        match3d.prematchIntro.active = false;
        match3d.prematchIntro.onComplete = null;
        match3d.prematchIntro.onCutChange = null;
        match3d.prematchIntro.onProgress = null;
        match3d.prematchIntro = null;
      }
      match3d = null;
      trophyLiftRig = null;
      buildSeatZoneOverlays(THREE, root, model, opts, seatLayout);
      targetRadius = Math.max(26, Math.min(36, Math.max(scaledSize.x, scaledSize.z) * 0.88));
    } else if (isMatchMode) {
      trophyLiftRig = null;
      seatZoneRegistry = {};
      seatZoneHitMeshes = [];
      buildMatchCrowdMeeples(THREE, root, model, opts, seatLayout);
      buildMatch3dLayer(THREE, root, model, opts);
      targetRadius = Math.max(15.5, Math.min(22.5, Math.max(scaledSize.x, scaledSize.z) * 0.54));
    } else if (isTrophyLift) {
      if (match3d && match3d.prematchIntro) {
        match3d.prematchIntro.active = false;
        match3d.prematchIntro.onComplete = null;
        match3d.prematchIntro.onCutChange = null;
        match3d.prematchIntro.onProgress = null;
        match3d.prematchIntro = null;
      }
      match3d = null;
      seatZoneRegistry = {};
      seatZoneHitMeshes = [];
      buildMatchCrowdMeeples(THREE, root, model, opts, seatLayout);
      trophyLiftRig = buildTrophyLiftRig(THREE, root, model, opts);
      targetRadius = 9.0;
    } else {
      if (match3d && match3d.prematchIntro) {
        match3d.prematchIntro.active = false;
        match3d.prematchIntro.onComplete = null;
        match3d.prematchIntro.onCutChange = null;
        match3d.prematchIntro.onProgress = null;
        match3d.prematchIntro = null;
      }
      match3d = null;
      trophyLiftRig = null;
      seatZoneRegistry = {};
      seatZoneHitMeshes = [];
      targetRadius = Math.max(31, Math.min(44, Math.max(scaledSize.x, scaledSize.z) * 1.08));
    }
    cinematicBaseRadius = targetRadius;
    camRadius = targetRadius;
    return root;
  }

  // --------------------------------------------------------------------------
  // GLB座席メッシュ（通路・ヴォミトリー除外済み）の踏み面から正確な座席スロットを抽出
  // --------------------------------------------------------------------------
  function extractStadiumSeatSlots(THREE, model, opts) {
    model.updateMatrixWorld(true);
    const pitchBox = new THREE.Box3();
    const standBox = new THREE.Box3();
    const seatingMeshes = [];
    let hasPitch = false;
    let hasStand = false;
    model.traverse((obj) => {
      if (!obj.isMesh || !obj.visible) return;
      const n = obj.name || '';
      if (/^Pitch_Turf$/i.test(n)) {
        pitchBox.expandByObject(obj);
        hasPitch = true;
      } else if (/^(?:Bowl_Seating|Stand_(?:Main|Back|West|East)_Step_)/i.test(n)) {
        standBox.expandByObject(obj);
        seatingMeshes.push(obj);
        hasStand = true;
      }
    });

    const pMinX = hasPitch ? pitchBox.min.x : -6.2;
    const pMaxX = hasPitch ? pitchBox.max.x : 6.2;
    const pMinZ = hasPitch ? pitchBox.min.z : -4.3;
    const pMaxZ = hasPitch ? pitchBox.max.z : 4.3;
    const pitchY = hasPitch ? pitchBox.max.y : 0.9;
    const pitchW = Math.max(4.0, pMaxX - pMinX);
    const pitchD = Math.max(3.0, pMaxZ - pMinZ);
    const sMinY = hasStand ? Math.max(pitchY + 0.05, standBox.min.y) : (pitchY + 0.25);
    const sMaxY = hasStand ? Math.max(sMinY + 0.8, standBox.max.y) : (pitchY + 3.4);
    const stadiumId = (opts && opts.stadiumId) || 'heritage_ground';

    const qProfile = getQualityProfile();
    const seatPitch = qProfile.seatPitch || 0.28;
    const slots = [];
    let treadDepthSum = 0;
    let treadDepthCount = 0;

    const vA = new THREE.Vector3();
    const vB = new THREE.Vector3();
    const vC = new THREE.Vector3();
    const e1 = new THREE.Vector3();
    const e2 = new THREE.Vector3();
    const norm = new THREE.Vector3();

    const quantPtKey = (p) => `${Math.round(p.x * 200)}_${Math.round(p.z * 200)}`;
    const distXZ = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

    seatingMeshes.forEach((mesh, meshIdx) => {
      const geo = mesh.geometry;
      if (!geo || !geo.attributes || !geo.attributes.position) return;
      const posAttr = geo.attributes.position;
      const uvAttr = geo.attributes.uv;
      const idxAttr = geo.index;
      const triCount = idxAttr ? Math.floor(idxAttr.count / 3) : Math.floor(posAttr.count / 3);
      if (triCount <= 0) return;

      // 段高さ yKey ごとに水平踏み面三角形を収集
      const trisByY = new Map();
      for (let t = 0; t < triCount; t++) {
        const i0 = idxAttr ? idxAttr.getX(t * 3) : t * 3;
        const i1 = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;
        vA.fromBufferAttribute(posAttr, i0).applyMatrix4(mesh.matrixWorld);
        vB.fromBufferAttribute(posAttr, i1).applyMatrix4(mesh.matrixWorld);
        vC.fromBufferAttribute(posAttr, i2).applyMatrix4(mesh.matrixWorld);

        e1.subVectors(vB, vA);
        e2.subVectors(vC, vA);
        norm.crossVectors(e1, e2);
        const area2 = norm.length();
        if (area2 < 0.002) continue;
        if (Math.abs(norm.y / area2) < 0.84) continue;

        const avgY = (vA.y + vB.y + vC.y) / 3;
        if (avgY < pitchY + 0.06) continue;
        const yKey = Math.round(avgY * 80);
        const triVerts = [
          { x: vA.x, y: vA.y, z: vA.z, u: uvAttr ? uvAttr.getX(i0) : 0, v: uvAttr ? uvAttr.getY(i0) : 0 },
          { x: vB.x, y: vB.y, z: vB.z, u: uvAttr ? uvAttr.getX(i1) : 0, v: uvAttr ? uvAttr.getY(i1) : 0 },
          { x: vC.x, y: vC.y, z: vC.z, u: uvAttr ? uvAttr.getX(i2) : 0, v: uvAttr ? uvAttr.getY(i2) : 0 }
        ];
        triVerts.forEach((tv) => { tv.k = quantPtKey(tv); });
        if (!trisByY.has(yKey)) trisByY.set(yKey, []);
        trisByY.get(yKey).push({ verts: triVerts, used: false, avgY });
      }

      // 段高さ昇順に走査
      const sortedYKeys = Array.from(trisByY.keys()).sort((a, b) => a - b);
      sortedYKeys.forEach((yKey, rowOrderIdx) => {
        const tris = trisByY.get(yKey);
        const segments = [];

        // 共有辺（2頂点一致）を持つ三角形ペアを踏み面Quadへ復元
        for (let i = 0; i < tris.length; i++) {
          if (tris[i].used) continue;
          const ti = tris[i];
          let pairIdx = -1;
          for (let j = i + 1; j < tris.length; j++) {
            if (tris[j].used) continue;
            const tj = tris[j];
            let shared = 0;
            for (let a = 0; a < 3; a++) {
              for (let b = 0; b < 3; b++) {
                if (ti.verts[a].k === tj.verts[b].k) shared++;
              }
            }
            if (shared === 2) {
              pairIdx = j;
              break;
            }
          }
          if (pairIdx === -1) continue;
          ti.used = true;
          tris[pairIdx].used = true;

          // 4頂点を重複排除して抽出
          const uniqMap = new Map();
          ti.verts.forEach((v) => { if (!uniqMap.has(v.k)) uniqMap.set(v.k, v); });
          tris[pairIdx].verts.forEach((v) => { if (!uniqMap.has(v.k)) uniqMap.set(v.k, v); });
          const qVerts = Array.from(uniqMap.values());
          if (qVerts.length !== 4) continue;

          // GLB踏み面UV: v=0.0付近が後縁(壁側)、v=0.65付近が前縁(ピッチ側)
          qVerts.sort((a, b) => a.v - b.v);
          let backPts = [qVerts[0], qVerts[1]];
          let frontPts = [qVerts[2], qVerts[3]];
          backPts.sort((a, b) => a.u - b.u);
          frontPts.sort((a, b) => a.u - b.u);

          // 念のためピッチ中心距離で前後方向を安全確認
          const fMidX = (frontPts[0].x + frontPts[1].x) * 0.5;
          const fMidZ = (frontPts[0].z + frontPts[1].z) * 0.5;
          const bMidX = (backPts[0].x + backPts[1].x) * 0.5;
          const bMidZ = (backPts[0].z + backPts[1].z) * 0.5;
          const fDist2 = fMidX * fMidX + fMidZ * fMidZ;
          const bDist2 = bMidX * bMidX + bMidZ * bMidZ;
          if (fDist2 > bDist2 + 0.08) {
            const tmp = frontPts;
            frontPts = backPts;
            backPts = tmp;
          }

          // 同じ端同士を確実にペアリング（交差防止）
          if (distXZ(frontPts[0], backPts[0]) + distXZ(frontPts[1], backPts[1]) >
              distXZ(frontPts[0], backPts[1]) + distXZ(frontPts[1], backPts[0])) {
            const tSwap = backPts[0];
            backPts[0] = backPts[1];
            backPts[1] = tSwap;
          }

          const fmx = (frontPts[0].x + frontPts[1].x) * 0.5;
          const fmz = (frontPts[0].z + frontPts[1].z) * 0.5;
          const bmx = (backPts[0].x + backPts[1].x) * 0.5;
          const bmz = (backPts[0].z + backPts[1].z) * 0.5;
          const inXRaw = fmx - bmx;
          const inZRaw = fmz - bmz;
          const rawDepth = Math.hypot(inXRaw, inZRaw);
          if (rawDepth < 0.06 || rawDepth > 1.2) continue;

          // 座席中心ライン（やや後ろ寄り58%に配置して前側に足元空間を確保）
          const backBias = 0.58;
          const c0 = {
            x: frontPts[0].x + (backPts[0].x - frontPts[0].x) * backBias,
            y: (frontPts[0].y + backPts[0].y) * 0.5,
            z: frontPts[0].z + (backPts[0].z - frontPts[0].z) * backBias
          };
          const c1 = {
            x: frontPts[1].x + (backPts[1].x - frontPts[1].x) * backBias,
            y: (frontPts[1].y + backPts[1].y) * 0.5,
            z: frontPts[1].z + (backPts[1].z - frontPts[1].z) * backBias
          };
          const segLen = distXZ(c0, c1);
          if (segLen < 0.08) continue;

          // 踏み面ライン(c0->c1)に対して厳密に90度垂直なピッチ側法線を算出（ボウル型での放射状斜め向きを解消）
          const tanX = (c1.x - c0.x) / segLen;
          const tanZ = (c1.z - c0.z) / segLen;
          let inX = -tanZ;
          let inZ = tanX;
          if (inX * inXRaw + inZ * inZRaw < 0) {
            inX = -inX;
            inZ = -inZ;
          }
          const treadD = Math.max(0.06, Math.abs(inXRaw * inX + inZRaw * inZ));

          segments.push({ c0, c1, segLen, treadD, inX, inZ, used: false });
          treadDepthSum += treadD;
          treadDepthCount++;
        }

        // 同じ段で連続するセグメント（ボウル型の1ブロック=7セグメント等）をポリラインへ連結
        const linkTol = 0.12;
        let blockSeq = 0;
        for (let si = 0; si < segments.length; si++) {
          if (segments[si].used) continue;
          segments[si].used = true;
          const chain = [segments[si]];

          // 末尾方向へ連結
          let extended = true;
          while (extended) {
            extended = false;
            const tail = chain[chain.length - 1];
            for (let sj = 0; sj < segments.length; sj++) {
              if (segments[sj].used) continue;
              const cand = segments[sj];
              if (distXZ(tail.c1, cand.c0) < linkTol) {
                cand.used = true;
                chain.push(cand);
                extended = true;
                break;
              } else if (distXZ(tail.c1, cand.c1) < linkTol) {
                cand.used = true;
                const tmp = cand.c0;
                cand.c0 = cand.c1;
                cand.c1 = tmp;
                chain.push(cand);
                extended = true;
                break;
              }
            }
          }
          // 先頭方向へ連結
          extended = true;
          while (extended) {
            extended = false;
            const head = chain[0];
            for (let sj = 0; sj < segments.length; sj++) {
              if (segments[sj].used) continue;
              const cand = segments[sj];
              if (distXZ(cand.c1, head.c0) < linkTol) {
                cand.used = true;
                chain.unshift(cand);
                extended = true;
                break;
              } else if (distXZ(cand.c0, head.c0) < linkTol) {
                cand.used = true;
                const tmp = cand.c0;
                cand.c0 = cand.c1;
                cand.c1 = tmp;
                chain.unshift(cand);
                extended = true;
                break;
              }
            }
          }

          // ポリライン全長を算出し、両端マージンを取って等間隔に座席をサンプリング
          let totalLen = 0;
          for (let ci = 0; ci < chain.length; ci++) totalLen += chain[ci].segLen;
          if (totalLen < seatPitch * 0.65) continue;

          const endPad = Math.min(seatPitch * 0.56, totalLen * 0.24);
          const usableLen = Math.max(0, totalLen - endPad * 2);
          const seatCount = Math.max(1, Math.floor(usableLen / seatPitch) + 1);
          const stepGap = seatCount > 1 ? usableLen / (seatCount - 1) : 0;

          const blockId = `${meshIdx}_${rowOrderIdx}_${blockSeq++}`;
          for (let k = 0; k < seatCount; k++) {
            const targetDist = seatCount === 1 ? (totalLen * 0.5) : (endPad + k * stepGap);
            let acc = 0;
            let chosen = chain[chain.length - 1];
            let localT = 0.5;
            for (let ci = 0; ci < chain.length; ci++) {
              const seg = chain[ci];
              if (targetDist <= acc + seg.segLen + 1e-4 || ci === chain.length - 1) {
                chosen = seg;
                localT = seg.segLen > 1e-4 ? Math.max(0, Math.min(1, (targetDist - acc) / seg.segLen)) : 0.5;
                break;
              }
              acc += seg.segLen;
            }

            const sx = chosen.c0.x + (chosen.c1.x - chosen.c0.x) * localT;
            const sy = chosen.c0.y + (chosen.c1.y - chosen.c0.y) * localT;
            const sz = chosen.c0.z + (chosen.c1.z - chosen.c0.z) * localT;
            const rotY = Math.atan2(chosen.inX, chosen.inZ);
            const tierFrac = Math.max(0, Math.min(1, (sy - sMinY) / Math.max(0.5, sMaxY - sMinY)));

            // ゾーン分類（VIP / アウェイ / 一般ホーム & 座席マップ4ゾーン）
            const isMainSide = sz > pMaxZ * 0.55 && Math.abs(sx) <= pMaxX + 1.1;
            const isBackSide = sz < pMinZ * 0.55 && Math.abs(sx) <= pMaxX + 1.1;
            const isAwayZone = sx > pMaxX + 0.15 && Math.abs(sz) < pitchD * 0.44;
            const isVipZone = stadiumId !== 'community_park'
              && isMainSide
              && Math.abs(sx) < pitchW * 0.21
              && tierFrac >= 0.56;

            let zoneType = 'home';
            if (isVipZone) zoneType = 'vip';
            else if (isAwayZone) zoneType = 'away';

            let seatmapZone = 'goal';
            if (isVipZone) seatmapZone = 'vip';
            else if (isMainSide) seatmapZone = 'main';
            else if (isBackSide) seatmapZone = 'back';

            // 動員率に応じた埋まり優先度（中央・下段・ゴール裏コアほど先に埋まる）
            const centerXBias = Math.min(1.0, Math.abs(sx) / Math.max(1.0, pMaxX));
            const centerZBias = Math.min(1.0, Math.abs(sz) / Math.max(1.0, pMaxZ));
            const priority = (isMainSide || isBackSide)
              ? (centerXBias * 0.48 + tierFrac * 0.52)
              : (centerZBias * 0.45 + tierFrac * 0.55);

            // 段の奥行きが広いステップ(treadD >= 0.28)は前後2列に細分化してスタジアムらしい高密度な階段席を形成
            const subRows = chosen.treadD >= 0.28
              ? [{ off: chosen.treadD * 0.24, dy: 0.0 }, { off: -chosen.treadD * 0.22, dy: 0.044 }]
              : [{ off: 0.0, dy: 0.0 }];
            const seatForward = Math.min(0.034, chosen.treadD * 0.11);
            for (let sri = 0; sri < subRows.length; sri++) {
              const sr = subRows[sri];
              const subSx = sx + chosen.inX * sr.off;
              const subSz = sz + chosen.inZ * sr.off;
              const subSy = sy + sr.dy;
              slots.push({
                x: subSx + chosen.inX * seatForward,
                y: subSy,
                crowdY: subSy + 0.034,
                seatX: subSx,
                seatZ: subSz,
                z: subSz + chosen.inZ * seatForward,
                rotY,
                treadDepth: subRows.length > 1 ? (chosen.treadD * 0.52) : chosen.treadD,
                tierFrac,
                rowIdx: rowOrderIdx * 2 + sri,
                seatIdx: k,
                blockId,
                zoneType,
                seatmapZone,
                priority,
                isSeatedSlot: true
              });
            }
          }
        }
      });
    });

    const avgTreadDepth = treadDepthCount > 0 ? (treadDepthSum / treadDepthCount) : 0.24;
    return {
      slots,
      seatPitch,
      avgTreadDepth,
      pitchBox,
      standBox,
      hasPitch,
      hasStand
    };
  }

  // --------------------------------------------------------------------------
  // 成形プラスチック座席の軽量結合ジオメトリ（座面＋後傾背もたれ＋台座）
  // --------------------------------------------------------------------------
  function createStadiumSeatGeometry(THREE, seatW, seatD, seatH, detail) {
    const positions = [];
    const normals = [];

    const pushBox = (cx, cy, cz, sx, sy, sz, tiltX = 0) => {
      const hx = sx * 0.5;
      const hy = sy * 0.5;
      const hz = sz * 0.5;
      const ct = Math.cos(tiltX);
      const st = Math.sin(tiltX);
      const xformP = (x, y, z) => {
        const ry = y * ct - z * st;
        const rz = y * st + z * ct;
        return [x + cx, ry + cy, rz + cz];
      };
      const xformN = (nx, ny, nz) => {
        return [nx, ny * ct - nz * st, ny * st + nz * ct];
      };
      const faces = [
        { n: [0, 1, 0], v: [[-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz]] },   // top
        { n: [0, -1, 0], v: [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz]] }, // bottom
        { n: [0, 0, 1], v: [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]] },    // front (+Z)
        { n: [0, 0, -1], v: [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]] }, // back (-Z)
        { n: [1, 0, 0], v: [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]] },    // right
        { n: [-1, 0, 0], v: [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]] } // left
      ];
      for (let fi = 0; fi < faces.length; fi++) {
        const f = faces[fi];
        const fn = xformN(f.n[0], f.n[1], f.n[2]);
        const p0 = xformP(f.v[0][0], f.v[0][1], f.v[0][2]);
        const p1 = xformP(f.v[1][0], f.v[1][1], f.v[1][2]);
        const p2 = xformP(f.v[2][0], f.v[2][1], f.v[2][2]);
        const p3 = xformP(f.v[3][0], f.v[3][1], f.v[3][2]);
        const triPts = [p0, p1, p2, p0, p2, p3];
        for (let k = 0; k < triPts.length; k++) {
          positions.push(triPts[k][0], triPts[k][1], triPts[k][2]);
          normals.push(fn[0], fn[1], fn[2]);
        }
      }
    };

    const panY = seatH * 0.34;
    const panThick = Math.max(0.024, seatH * 0.14);
    const panDepth = seatD * 0.64;
    // 1. 座面（前傾/水平プラスチック座面）
    pushBox(0, panY, seatD * 0.08, seatW * 0.86, panThick, panDepth, 0.04);

    // 2. 背もたれ（やや後傾した成形背板：空席でも座席列として際立つ高さ）
    const backH = seatH * 0.92;
    const backThick = Math.max(0.026, seatD * 0.16);
    pushBox(0, panY + backH * 0.45, -seatD * 0.24, seatW * 0.88, backH, backThick, -0.14);

    // 3. 詳細モードでは脚支柱（台座）を追加して段差からの浮き感を演出
    if (detail) {
      pushBox(0, panY * 0.48, -seatD * 0.02, seatW * 0.34, panY * 0.96, seatD * 0.30, 0);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    return geo;
  }

  // --------------------------------------------------------------------------
  // 全座席を単一InstancedMeshで一括描画（クラブカラー＋VIPダーク/ゴールド＋アウェイ区画）
  // --------------------------------------------------------------------------
  function buildInstancedStadiumSeats(THREE, root, seatLayout, opts) {
    if (!seatLayout || !Array.isArray(seatLayout.slots) || seatLayout.slots.length === 0) return null;
    if (typeof THREE.InstancedMesh !== 'function') return null;

    const slots = seatLayout.slots;
    const qProfile = getQualityProfile();
    const seatPitch = seatLayout.seatPitch || 0.19;
    const avgDepth = seatLayout.avgTreadDepth || 0.22;
    const seatW = seatPitch * 0.82;
    const seatD = Math.max(0.092, Math.min(0.142, avgDepth * 0.54));
    const seatH = Math.max(0.112, Math.min(0.152, seatPitch * 0.76));

    const seatGeo = createStadiumSeatGeometry(THREE, seatW, seatD, seatH, Boolean(qProfile.seatDetailGeo));
    const seatMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.54,
      metalness: 0.08,
      envMapIntensity: 0.48
    });

    const seatMesh = new THREE.InstancedMesh(seatGeo, seatMat, slots.length);
    seatMesh.name = 'Stadium_InstancedSeats';
    seatMesh.castShadow = false;
    seatMesh.receiveShadow = true;

    const primaryHex = parseSafeColor(opts && opts.primaryColor, '#2ecc71');
    const secondaryHex = parseSafeColor(opts && opts.secondaryColor, '#f39c12');
    const homeBaseCol = new THREE.Color(primaryHex);
    const homeDeepCol = homeBaseCol.clone().multiplyScalar(0.76);
    const homeAccentCol = new THREE.Color(secondaryHex).lerp(homeBaseCol, 0.35);
    const vipDarkCol = new THREE.Color(0x1f2733);
    const vipGoldCol = new THREE.Color(0xc99a3a);
    const awaySlateCol = new THREE.Color(0x3a4758);
    const awaySlateAlt = new THREE.Color(0x47566a);

    const dummy = new THREE.Object3D();
    const tmpCol = new THREE.Color();
    const rng = createSeededRng(slots.length * 73 + 19);

    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      dummy.position.set(s.seatX, s.y, s.seatZ);
      dummy.rotation.set(0, s.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      seatMesh.setMatrixAt(i, dummy.matrix);

      if (typeof seatMesh.setColorAt === 'function') {
        const isMatchSeatMode = Boolean(opts && opts.mode === 'match');
        const microVar = (rng() - 0.5) * (isMatchSeatMode ? 0.095 : 0.05);
        if (s.zoneType === 'vip') {
          // VIP区画: ダークチャコール基調＋最前列／アクセント列にウォームゴールド
          const isVipTrimRow = (s.rowIdx % 3 === 0);
          tmpCol.copy(isVipTrimRow ? vipGoldCol : vipDarkCol);
          tmpCol.offsetHSL(0, 0, microVar * 0.5);
        } else if (s.zoneType === 'away') {
          // アウェイ区画: ホーム側と明確に区別できるダークスレート基調
          tmpCol.copy((s.rowIdx % 2 === 0) ? awaySlateCol : awaySlateAlt);
          tmpCol.offsetHSL(0, 0, microVar * 0.6);
        } else {
          // ホーム一般席: 試合中は背もたれの縦縞コントラストを和らげ、観客と自然に馴染ませる
          const isAccentBand = !isMatchSeatMode && (s.rowIdx > 0 && s.rowIdx % 7 === 0);
          if (isAccentBand) {
            tmpCol.copy(homeAccentCol);
          } else {
            const tierShade = s.tierFrac < 0.45 ? 0.88 : (s.tierFrac < 0.78 ? 0.96 : 1.02);
            tmpCol.copy((s.rowIdx % 2 === 0) ? homeBaseCol : homeDeepCol);
            tmpCol.multiplyScalar(tierShade * (isMatchSeatMode ? 0.78 : 1.0));
          }
          tmpCol.offsetHSL(0, isMatchSeatMode ? -0.06 : 0, microVar);
        }
        seatMesh.setColorAt(i, tmpCol);
      }
    }

    seatMesh.instanceMatrix.needsUpdate = true;
    if (seatMesh.instanceColor) seatMesh.instanceColor.needsUpdate = true;
    root.add(seatMesh);
    return seatMesh;
  }

  // --------------------------------------------------------------------------
  // 3Dライブ試合用：動員率に連動したスタンド全周（座席スロット準拠）の3D観客コマ
  // --------------------------------------------------------------------------
  function buildMatchCrowdMeeples(THREE, root, model, opts, seatLayout) {
    model.updateMatrixWorld(true);
    const pitchBox = (seatLayout && seatLayout.pitchBox) || new THREE.Box3();
    const standBox = (seatLayout && seatLayout.standBox) || new THREE.Box3();
    let hasPitch = Boolean(seatLayout && seatLayout.hasPitch);
    let hasStand = Boolean(seatLayout && seatLayout.hasStand);
    if (!hasPitch || !hasStand) {
      model.traverse((obj) => {
        if (!obj.isMesh || !obj.visible) return;
        const n = obj.name || '';
        if (/^Pitch_Turf$/i.test(n)) {
          pitchBox.expandByObject(obj);
          hasPitch = true;
        } else if (/^(?:Bowl_Seating|Stand_(?:Main|Back|West|East)_Step_)/i.test(n)) {
          standBox.expandByObject(obj);
          hasStand = true;
        }
      });
    }

    const pMinX = hasPitch ? pitchBox.min.x : -6.2;
    const pMaxX = hasPitch ? pitchBox.max.x : 6.2;
    const pMinZ = hasPitch ? pitchBox.min.z : -4.3;
    const pMaxZ = hasPitch ? pitchBox.max.z : 4.3;
    const pitchY = hasPitch ? pitchBox.max.y : 0.9;

    const sTopY = hasStand ? Math.max(pitchY + 1.2, standBox.max.y) : pitchY + 3.4;
    const sMaxZ = hasStand ? Math.max(pMaxZ + 1.8, standBox.max.z) : pMaxZ + 3.6;
    const sMinZ = hasStand ? Math.min(pMinZ - 1.8, standBox.min.z) : pMinZ - 3.6;
    const sMaxX = hasStand ? Math.max(pMaxX + 1.8, standBox.max.x) : pMaxX + 3.6;
    const sMinX = hasStand ? Math.min(pMinX - 1.8, standBox.min.x) : pMinX - 3.6;

    const kitsOpt = (opts && opts.kits) || {};
    const primaryColor = new THREE.Color(parseSafeColor(opts && opts.primaryColor, '#2ecc71'));
    const secondaryColor = new THREE.Color(parseSafeColor(opts && opts.secondaryColor, '#f39c12'));
    const awayColor = new THREE.Color(parseSafeColor(kitsOpt.away && kitsOpt.away.primary, '#e74c3c'));
    const awaySecColor = new THREE.Color(parseSafeColor(kitsOpt.away && kitsOpt.away.secondary, '#ffffff'));
    const attendanceRatio = Math.max(0.15, Math.min(1.0, typeof (opts && opts.attendanceRatio) === 'number' ? opts.attendanceRatio : 0.85));

    const crowdGroup = new THREE.Group();
    crowdGroup.name = 'Match3D_CrowdGroup';

    const homeSlots = [];
    const awaySlots = [];

    const qProfile = getQualityProfile();
    if (seatLayout && Array.isArray(seatLayout.slots) && seatLayout.slots.length > 0) {
      // 抽出した正確な座席スロットに観客を1対1で着座割り当て（通路・ヴォミトリーには一切配置されない）
      for (let i = 0; i < seatLayout.slots.length; i++) {
        const sl = seatLayout.slots[i];
        if (sl.zoneType === 'away') {
          awaySlots.push(sl);
        } else {
          homeSlots.push(sl);
        }
      }
    }

    // 万一座席スロットが取得できなかった場合の全周楕円フォールバック
    if (homeSlots.length === 0) {
      const yLow = pitchY + 0.30;
      const yHigh = Math.max(yLow + 0.85, sTopY - 0.12);
      const rings = qProfile.crowdRings;
      for (let r = 0; r < rings; r++) {
        const rf = (r + 0.5) / rings;
        const rx = (pMaxX + 0.65) + ((sMaxX - 0.35) - (pMaxX + 0.65)) * rf;
        const rz = (pMaxZ + 0.65) + ((sMaxZ - 0.35) - (pMaxZ + 0.65)) * rf;
        const y = yLow + (yHigh - yLow) * rf + 0.12;
        const segs = qProfile.crowdLowGeo ? (42 + r * 6) : (68 + r * 8);
        for (let i = 0; i < segs; i++) {
          const ang = (i / segs) * Math.PI * 2;
          const x = Math.cos(ang) * rx;
          const z = Math.sin(ang) * rz;
          const slot = { x, y, z, rotY: Math.atan2(-x, -z), priority: rf };
          if (x > pMaxX + 0.20 && Math.abs(z) < pMaxZ * 0.82) {
            awaySlots.push(slot);
          } else {
            homeSlots.push(slot);
          }
        }
      }
    }

    const homeGroupA = new THREE.Group();
    const homeGroupB = new THREE.Group();
    const awayGroup = new THREE.Group();
    const homeSlotsA = [];
    const homeSlotsB = [];
    for (let i = 0; i < homeSlots.length; i++) {
      if ((i & 1) === 0) homeSlotsA.push(homeSlots[i]);
      else homeSlotsB.push(homeSlots[i]);
    }
    const homeResA = addCrowdMeeplesForZone(THREE, homeGroupA, 'match_home_a', homeSlotsA, primaryColor, secondaryColor);
    const homeResB = addCrowdMeeplesForZone(THREE, homeGroupB, 'match_home_b', homeSlotsB, primaryColor, secondaryColor);
    crowdGroup.add(homeGroupA);
    crowdGroup.add(homeGroupB);
    let awayRes = null;
    if (awaySlots.length > 0) {
      awayRes = addCrowdMeeplesForZone(THREE, awayGroup, 'match_goal_away', awaySlots, awayColor, awaySecColor);
      crowdGroup.add(awayGroup);
    }

    // 動員率に応じて各エリアの観客コマ表示数（およびフラッグ表示数）を調整（満員時でも約8%の自然な空席抜けを残して整列感を解消）
    const organicRatio = Math.min(0.92, attendanceRatio);
    ['match_home_a', 'match_home_b', 'match_goal_away'].forEach((zk) => {
      const entry = seatZoneRegistry[zk];
      if (!entry || !entry.crowdMeshes || entry.totalSlots <= 0) return;
      const visibleCount = Math.max(1, Math.min(entry.totalSlots, Math.round(entry.totalSlots * organicRatio)));
      entry.visibleSlots = visibleCount;
      entry.crowdMeshes.forEach((im) => {
        const maxN = (im.userData && typeof im.userData.maxInstances === 'number') ? im.userData.maxInstances : entry.totalSlots;
        im.count = Math.max(1, Math.min(maxN, Math.round(maxN * organicRatio)));
      });
      if (Array.isArray(entry.flagMeshes)) {
        entry.flagMeshes.forEach((fm) => {
          const totalFlags = (fm.userData && fm.userData.totalFlags) || 0;
          fm.count = Math.max(0, Math.min(totalFlags, Math.round(totalFlags * attendanceRatio)));
        });
      }
    });

    const homeCheerGroups = [];
    if (homeResA && homeResA.cheerSubGroup) homeCheerGroups.push(homeResA.cheerSubGroup);
    if (homeResB && homeResB.cheerSubGroup) homeCheerGroups.push(homeResB.cheerSubGroup);
    const awayCheerGroups = [];
    if (awayRes && awayRes.cheerSubGroup) awayCheerGroups.push(awayRes.cheerSubGroup);

    activeMatchCrowdGroup = crowdGroup;
    activeMatchCrowdMeta = { homeGroupA, homeGroupB, awayGroup, homeCheerGroups, awayCheerGroups };
    root.add(crowdGroup);
  }

  // --------------------------------------------------------------------------
  // 3Dライブ試合レイヤー（22体選手コマ・放物線ボール・3D弾道・放送カメラ）
  // --------------------------------------------------------------------------
  function buildMatch3dLayer(THREE, root, model, opts) {
    model.updateMatrixWorld(true);
    const pitchBox = new THREE.Box3();
    const standBox = new THREE.Box3();
    const clubhouseBox = new THREE.Box3();
    const dugoutBoxes = [];
    const goalNetBoxes = { left: null, right: null };
    const goalNetMeshes = { left: null, right: null };
    let hasPitch = false;
    let hasStand = false;
    let hasClubhouse = false;
    model.traverse((obj) => {
      if (!obj.isMesh) return;
      const n = obj.name || '';
      if (/^Pitch_Turf$/i.test(n)) {
        pitchBox.expandByObject(obj);
        hasPitch = true;
      } else if (/^(?:Bowl_Seating|Stand_(?:Main|Back|West|East)_Step_)/i.test(n)) {
        standBox.expandByObject(obj);
        hasStand = true;
      } else if (/^Clubhouse$/i.test(n)) {
        clubhouseBox.expandByObject(obj);
        hasClubhouse = true;
      } else if (/^Dugout_/i.test(n)) {
        const db = new THREE.Box3().setFromObject(obj);
        if (!db.isEmpty()) dugoutBoxes.push(db);
      } else if (/^Goal_Net_/i.test(n)) {
        const nb = new THREE.Box3().setFromObject(obj);
        if (!nb.isEmpty()) {
          const nc = new THREE.Vector3();
          nb.getCenter(nc);
          const customRig = obj.userData && obj.userData.customGoalNetRig ? obj.userData.customGoalNetRig : null;
          if (nc.x >= 0) {
            goalNetBoxes.right = nb;
            goalNetMeshes.right = customRig || {
              mesh: obj,
              baseX: obj.position.x,
              baseScaleX: obj.scale.x,
              sign: 1
            };
          } else {
            goalNetBoxes.left = nb;
            goalNetMeshes.left = customRig || {
              mesh: obj,
              baseX: obj.position.x,
              baseScaleX: obj.scale.x,
              sign: -1
            };
          }
        }
      }
    });

    const rawMinX = hasPitch ? pitchBox.min.x : -6.2;
    const rawMaxX = hasPitch ? pitchBox.max.x : 6.2;
    const rawMinZ = hasPitch ? pitchBox.min.z : -4.3;
    const rawMaxZ = hasPitch ? pitchBox.max.z : 4.3;
    const pitchY = hasPitch ? pitchBox.max.y + 0.02 : 0.92;

    const spanX = Math.max(4.0, rawMaxX - rawMinX);
    const spanZ = Math.max(3.0, rawMaxZ - rawMinZ);
    const padX = spanX * 0.055;
    const padZ = spanZ * 0.065;
    const leftGoalLineX = goalNetBoxes.left ? goalNetBoxes.left.max.x : (rawMinX + spanX * 0.045);
    const leftNetBackX = goalNetBoxes.left ? goalNetBoxes.left.min.x : (rawMinX + spanX * 0.006);
    const rightGoalLineX = goalNetBoxes.right ? goalNetBoxes.right.min.x : (rawMaxX - spanX * 0.045);
    const rightNetBackX = goalNetBoxes.right ? goalNetBoxes.right.max.x : (rawMaxX - spanX * 0.006);
    const leftNetMinZ = goalNetBoxes.left ? goalNetBoxes.left.min.z : -1.0;
    const leftNetMaxZ = goalNetBoxes.left ? goalNetBoxes.left.max.z : 1.0;
    const rightNetMinZ = goalNetBoxes.right ? goalNetBoxes.right.min.z : -1.0;
    const rightNetMaxZ = goalNetBoxes.right ? goalNetBoxes.right.max.z : 1.0;
    const leftNetMaxY = goalNetBoxes.left ? Math.max(0.42, goalNetBoxes.left.max.y - pitchY) : 0.68;
    const rightNetMaxY = goalNetBoxes.right ? Math.max(0.42, goalNetBoxes.right.max.y - pitchY) : 0.68;
    const bounds = {
      minX: rawMinX + padX,
      maxX: rawMaxX - padX,
      minZ: rawMinZ + padZ,
      maxZ: rawMaxZ - padZ,
      leftGoalLineX,
      leftNetBackX,
      rightGoalLineX,
      rightNetBackX,
      leftNetMinZ,
      leftNetMaxZ,
      rightNetMinZ,
      rightNetMaxZ,
      leftNetMaxY,
      rightNetMaxY,
      y: pitchY,
      baseRadius: Math.max(12.2, Math.min(16.8, spanX * 1.15))
    };
    const viewAnchors = computeMatchViewAnchors(bounds, standBox, hasStand, dugoutBoxes, clubhouseBox, hasClubhouse);

    const kits = (opts && opts.kits) || {};
    const homeKit = kits.home || {};
    const awayKit = kits.away || {};
    const homeGkKit = kits.homeGk || {};
    const awayGkKit = kits.awayGk || {};
    const homeKitHex = parseSafeColor(homeKit.primary, '#2ecc71');
    const homeSecHex = parseSafeColor(homeKit.secondary, '#ffffff');
    const awayKitHex = parseSafeColor(awayKit.primary, '#e74c3c');
    const awaySecHex = parseSafeColor(awayKit.secondary, '#ffffff');
    const homeGkHex = parseSafeColor(homeGkKit.primary, '#f1c40f');
    const awayGkHex = parseSafeColor(awayGkKit.primary, '#00d2d3');

    const useGlbRigForMatch = Boolean(playerGlbTemplate && playerGlbTemplate.scene);
    const useGlbVc = Boolean(useGlbRigForMatch && playerGlbTemplate.hasVertexColors);
    const homeTeamMats = buildTeamKitMaterials3d(THREE, homeKit, homeKitHex, homeSecHex, homeGkHex, parseSafeColor(homeGkKit.secondary, '#111827'), {
      useVertexColors: useGlbVc,
      flipKitY: !useGlbRigForMatch,
      emblem: opts && opts.homeEmblem
    });
    const awayTeamMats = buildTeamKitMaterials3d(THREE, awayKit, awayKitHex, awaySecHex, awayGkHex, parseSafeColor(awayGkKit.secondary, '#111827'), {
      useVertexColors: useGlbVc,
      flipKitY: !useGlbRigForMatch,
      emblem: opts && opts.awayEmblem
    });

    // 肌色・髪色・スパイクマテリアルをキャッシュ共有（顔色が影で沈まない明るめ暖色バランス）
    const skinMatCache = new Map();
    const hairMatCache = new Map();
    const sharedHairTex = ensureHairStrandTexture(THREE);
    const getSharedSkinMat = (hex) => {
      const key = parseSafeColor(hex, '#d29462');
      if (!skinMatCache.has(key)) {
        const baseCol = new THREE.Color(key);
        const warmLift = baseCol.clone().lerp(new THREE.Color('#ffdec8'), 0.25);
        skinMatCache.set(key, new THREE.MeshStandardMaterial({
          color: baseCol,
          roughness: 0.56,
          metalness: 0.01,
          envMapIntensity: 0.48,
          emissive: warmLift,
          emissiveIntensity: 0.14,
          vertexColors: useGlbVc
        }));
      }
      return skinMatCache.get(key);
    };
    const getSharedHairMat = (hex) => {
      const key = parseSafeColor(hex, '#1a1a1a');
      if (!hairMatCache.has(key)) {
        const baseCol = new THREE.Color(key);
        const hairLift = baseCol.clone().lerp(new THREE.Color('#3b2f28'), 0.18);
        hairMatCache.set(key, new THREE.MeshStandardMaterial({
          color: baseCol,
          map: sharedHairTex || null,
          roughness: 0.54,
          metalness: 0.03,
          envMapIntensity: 0.48,
          emissive: hairLift,
          emissiveIntensity: 0.11
        }));
      }
      return hairMatCache.get(key);
    };
    const bootMatCache = new Map();
    const getSharedBootMat = (hex) => {
      const key = parseSafeColor(hex, '#111827');
      if (!bootMatCache.has(key)) {
        const bootTex = getBootDetailTexture3d(THREE, key, !useGlbRigForMatch);
        bootMatCache.set(key, new THREE.MeshStandardMaterial({
          color: bootTex ? 0xffffff : new THREE.Color(key),
          map: bootTex || null,
          roughness: 0.30,
          metalness: 0.16,
          envMapIntensity: 0.56,
          vertexColors: useGlbVc
        }));
      }
      return bootMatCache.get(key);
    };
    const getSharedFaceMat = (facialHair, hairHex, browStyle, expression = 'normal', isBlink = false) => getPlayerFaceMaterial(THREE, facialHair, hairHex, browStyle, expression, isBlink);

    const isLightHex = isLightHexColor;
    const backNumTexCache = new Map();
    const getBackNumberTex = (numVal, darkText) => {
      if (typeof document === 'undefined') return null;
      const txt = String(numVal != null && numVal !== '' ? numVal : '').slice(0, 2);
      if (!txt) return null;
      const key = `${txt}_${darkText ? 'd' : 'l'}`;
      if (backNumTexCache.has(key)) return backNumTexCache.get(key);
      const cv = document.createElement('canvas');
      cv.width = 128;
      cv.height = 128;
      const ctx = cv.getContext('2d');
      if (!ctx) return null;
      ctx.clearRect(0, 0, 128, 128);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 88px system-ui, -apple-system, sans-serif';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 13.6;
      ctx.strokeStyle = darkText ? 'rgba(255,255,255,0.94)' : 'rgba(10,14,20,0.94)';
      ctx.fillStyle = darkText ? '#111827' : '#ffffff';
      ctx.strokeText(txt, 64, 66);
      ctx.fillText(txt, 64, 66);
      const tex = new THREE.CanvasTexture(cv);
      tex.userData = { isDynamicTexture: true };
      if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      backNumTexCache.set(key, tex);
      return tex;
    };

    const group = new THREE.Group();
    group.name = 'Match3D_DynamicLayer';

    const playerParts = createMiniPlayerRigParts(THREE);

    const createPlayerNodes = (side, count, secHex, teamMats) => {
      const nodes = [];
      for (let i = 0; i < count; i++) {
        const isGk = i === 0;
        const initSkinMat = getSharedSkinMat('#d29462');
        const initHairMat = getSharedHairMat('#1a1a1a');
        const initDarkNum = isLightHex(isGk ? teamMats.gkHex : teamMats.fieldHex);
        const initNumTex = getBackNumberTex(i + 1, initDarkNum);
        const useGlbRig = Boolean(playerGlbTemplate && playerGlbTemplate.scene);
        const nodeOpts = {
          isGk,
          skinMat: initSkinMat,
          hairMat: initHairMat,
          bootMat: getSharedBootMat('#111827'),
          bootSoleMat: useGlbVc ? playerParts.glbSoleMat : playerParts.soleMat,
          hairStyle: 'short',
          isBald: false,
          backNumTex: initNumTex,
          includeRing: false,
          includeContactShadow: true,
          includeBackNum: true,
          secHex
        };
        const meshNode = useGlbRig
          ? createGlbPlayerMeshNode(THREE, playerGlbTemplate, playerParts, teamMats, nodeOpts)
          : createMiniPlayerMeshNode(THREE, playerParts, teamMats, nodeOpts);
        // 5.4頭身GLB選手は0.82xでスリムな脚線美と広大なピッチ感を両立（フォールバック時は0.76x）
        meshNode.group.scale.setScalar(useGlbRig ? 0.84 : 0.76);
        meshNode.group.position.set(0, bounds.y, 0);
        group.add(meshNode.group);
        nodes.push({
          side,
          ...meshNode,
          _numTexKey: initNumTex ? `${i + 1}_${initDarkNum ? 'd' : 'l'}` : '',
          teamMats,
          skinHex: '#d29462',
          hairHex: '#1a1a1a',
          _ringMode: '',
          _lastHopY: -1,
          curHopY: 0,
          _actBlendTimer: 0,
          _actBlendKind: 'normal',
          curX: 0,
          curZ: 0,
          targetX: 0,
          targetZ: 0,
          vx: 0,
          vz: 0,
          walkPhase: i * 0.9,
          yaw: side === 'home' ? Math.PI / 2 : -Math.PI / 2,
          tiltX: 0,
          tiltZ: 0,
          torsoYaw: 0,
          torsoPitch: 0,
          torsoRoll: 0,
          headYaw: 0,
          headPitch: 0,
          preferredFoot: 'Right',
          number: i + 1,
          name: '',
          isGk,
          sentOff: false,
          isActive: false
        });
      }
      return nodes;
    };

    const homeNodes = createPlayerNodes('home', 11, homeSecHex, homeTeamMats);
    const awayNodes = createPlayerNodes('away', 11, awaySecHex, awayTeamMats);

    // 選手頭上ネームプレートは WebGL 画質低下の影響を受けないよう DOM 投影オーバーレイで描画する
    const activeLabelSprite = null;
    const activeLabelCanvas = null;
    const activeLabelTex = null;
    const allyLabelEntries = [];

    // 3Dサッカーボール用・高視認性クラシック五角形パネルテクスチャ（512x256・白飛び防止）
    let ballTex = null;
    if (typeof document !== 'undefined') {
      const bc = document.createElement('canvas');
      bc.width = 512;
      bc.height = 256;
      const bctx = bc.getContext('2d');
      if (bctx) {
        bctx.fillStyle = '#f8fafc';
        bctx.fillRect(0, 0, 512, 256);

        // パネル同士をつなぐくっきりした縫い目（白ユニフォーム上でも輪郭が沈まない濃いシーム）
        bctx.strokeStyle = '#1e293b';
        bctx.lineWidth = 5.2;
        const patches = [
          // 北緯帯
          [64, 62], [192, 62], [320, 62], [448, 62],
          // 赤道帯（シームレスラップ用に0と512両方）
          [0, 128], [128, 128], [256, 128], [384, 128], [512, 128],
          // 南緯帯
          [64, 194], [192, 194], [320, 194], [448, 194]
        ];
        // 極キャップ（上下端に黒パネルを置いて縦回転も見やすくする）
        bctx.fillStyle = '#090d14';
        bctx.fillRect(0, 0, 512, 20);
        bctx.fillRect(0, 236, 512, 20);

        // パネル間の六角縫い目ライン
        bctx.beginPath();
        for (let i = 0; i < patches.length; i++) {
          const [px, py] = patches[i];
          const xScale = py === 128 ? 1.0 : 1.18;
          bctx.moveTo(px - 44 * xScale, py); bctx.lineTo(px + 44 * xScale, py);
          bctx.moveTo(px, py - 38); bctx.lineTo(px, py + 38);
          bctx.moveTo(px - 32 * xScale, py - 28); bctx.lineTo(px + 32 * xScale, py + 28);
          bctx.moveTo(px + 32 * xScale, py - 28); bctx.lineTo(px - 32 * xScale, py + 28);
        }
        bctx.stroke();

        // 大きめ＆純黒の高コントラスト五角形パネル（極歪みを横スケール補正）
        bctx.fillStyle = '#090d14';
        for (let i = 0; i < patches.length; i++) {
          const [px, py] = patches[i];
          const theta = (py / 256) * Math.PI;
          const xScale = Math.min(1.45, 1 / Math.max(0.55, Math.sin(theta)));
          bctx.beginPath();
          for (let k = 0; k < 5; k++) {
            const ang = -Math.PI / 2 + (k * Math.PI * 2) / 5;
            const vx = px + Math.cos(ang) * 33 * xScale;
            const vy = py + Math.sin(ang) * 31;
            if (k === 0) bctx.moveTo(vx, vy);
            else bctx.lineTo(vx, vy);
          }
          bctx.closePath();
          bctx.fill();
        }
        ballTex = new THREE.CanvasTexture(bc);
        if (THREE.SRGBColorSpace) {
          ballTex.colorSpace = THREE.SRGBColorSpace;
        } else if ('encoding' in ballTex && THREE.sRGBEncoding !== undefined) {
          ballTex.encoding = THREE.sRGBEncoding;
        }
        ballTex.anisotropy = getSafeMaxAnisotropy();
        ballTex.needsUpdate = true;
      }
    }

    // 3Dボール＋ソフトグラデーション接地影（0.84x GLB選手スケールとのバランス・視認性を両立）
    const ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.044, 20, 16),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: ballTex,
        emissive: 0x000000,
        roughness: 0.42,
        metalness: 0.04
      })
    );
    ballMesh.castShadow = false;
    ballMesh.position.set(0, bounds.y + 0.044, 0);
    group.add(ballMesh);

    const ballShadowTex = ensureContactShadowTexture(THREE);
    const ballShadow = new THREE.Mesh(
      ballShadowTex ? new THREE.PlaneGeometry(0.155, 0.155) : new THREE.CircleGeometry(0.050, 14),
      new THREE.MeshBasicMaterial({
        color: ballShadowTex ? 0xffffff : 0x000000,
        map: ballShadowTex || null,
        transparent: true,
        opacity: ballShadowTex ? 0.88 : 0.54,
        depthWrite: false
      })
    );
    ballShadow.rotation.x = -Math.PI / 2;
    ballShadow.renderOrder = 3;
    ballShadow.position.set(0, bounds.y + 0.015, 0);
    group.add(ballShadow);

    // 厚みのある3D弾道リボンメッシュ（18セグメント × 左右2頂点）
    const trailSegs = 18;
    const trailPositions = new Float32Array((trailSegs + 1) * 2 * 3);
    const trailIndices = [];
    for (let i = 0; i < trailSegs; i++) {
      const a = i * 2;
      const bIdx = a + 1;
      const c = a + 2;
      const d = a + 3;
      trailIndices.push(a, bIdx, c, bIdx, d, c);
    }
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
    trailGeo.setIndex(trailIndices);
    const trailMat = new THREE.MeshBasicMaterial({
      color: 0x2ecc71,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const trailRibbonMesh = new THREE.Mesh(trailGeo, trailMat);
    trailRibbonMesh.frustumCulled = false;
    trailRibbonMesh.renderOrder = 8;
    group.add(trailRibbonMesh);

    // 足元波紋リングは非表示（選手足元のサークル演出を撤去）
    const receivePulseMat = null;
    const receivePulseMesh = null;

    // ダイレクト接触（ヘディングクリア・ボレー・ブロック・GK弾き）の控えめな3Dインパクトリング
    const touchSparkGeo = new THREE.RingGeometry(0.055, 0.095, 18);
    const touchSparkMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const touchSparkMesh = new THREE.Mesh(touchSparkGeo, touchSparkMat);
    touchSparkMesh.visible = false;
    group.add(touchSparkMesh);

    // 足元の軽い芝煙・土煙パーティクルプール（InstancedMesh 36粒・1ドローコール・ゼロGC）
    const TURF_DUST_COUNT = 36;
    const turfDustGeo = new THREE.IcosahedronGeometry(0.042, 0);
    const turfDustMat = new THREE.MeshBasicMaterial({
      color: 0xdce6cf,
      transparent: true,
      opacity: 0.50,
      depthWrite: false
    });
    const turfDustMesh = new THREE.InstancedMesh(turfDustGeo, turfDustMat, TURF_DUST_COUNT);
    turfDustMesh.frustumCulled = false;
    turfDustMesh.visible = false;
    const turfDustDummy = new THREE.Object3D();
    turfDustDummy.scale.set(0, 0, 0);
    turfDustDummy.updateMatrix();
    const turfDustParticles = [];
    for (let di = 0; di < TURF_DUST_COUNT; di++) {
      turfDustMesh.setMatrixAt(di, turfDustDummy.matrix);
      turfDustParticles.push({
        active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
        age: 0, life: 0.42, baseScale: 1.0, rot: di * 0.7
      });
    }
    turfDustMesh.instanceMatrix.needsUpdate = true;
    group.add(turfDustMesh);

    // ゴール着弾ショックウェーブリング
    const goalWaveGeo = new THREE.RingGeometry(0.24, 0.42, 32);
    goalWaveGeo.rotateX(-Math.PI / 2);
    const goalWaveMat = new THREE.MeshBasicMaterial({
      color: 0x2ecc71,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const goalWaveMesh = new THREE.Mesh(goalWaveGeo, goalWaveMat);
    goalWaveMesh.position.set(0, bounds.y + 0.03, 0);
    goalWaveMesh.visible = false;
    group.add(goalWaveMesh);

    // ゴール時のクラブカラー紙吹雪（64枚 InstancedMesh 1ドローコール）
    const CONFETTI_COUNT = 64;
    let confettiMesh = null;
    let confettiMat = null;
    const confettiParticles = [];
    if (typeof THREE.InstancedMesh === 'function') {
      const confettiGeo = new THREE.PlaneGeometry(0.13, 0.08);
      confettiMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      confettiMesh = new THREE.InstancedMesh(confettiGeo, confettiMat, CONFETTI_COUNT);
      confettiMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      confettiMesh.visible = false;
      confettiMesh.frustumCulled = false;
      confettiMesh.renderOrder = 14;
      group.add(confettiMesh);
      for (let i = 0; i < CONFETTI_COUNT; i++) {
        confettiParticles.push({
          x: 0, y: bounds.y, z: 0,
          vx: 0, vy: 0, vz: 0,
          rx: 0, ry: 0, rz: 0,
          vrx: 0, vry: 0, vrz: 0,
          phase: i * 0.73
        });
      }
    }

    // 観客席カメラフラッシュ（試合中の大観衆感・軽量スプライト）
    const flashSprites = [];
    const flashTex = ensureGlowTexture(THREE, 'flood');
    if (flashTex) {
      const rx = spanX * 0.62;
      const rz = spanZ * 0.72;
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2 + (i % 3) * 0.12;
        const fx = Math.cos(ang) * (rx + (i % 2) * 1.4);
        const fz = Math.sin(ang) * (rz + (i % 3) * 0.9);
        const fy = bounds.y + 1.1 + (i % 4) * 0.65;
        const spMat = new THREE.SpriteMaterial({
          map: flashTex,
          color: 0xffffff,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const sp = new THREE.Sprite(spMat);
        sp.position.set(fx, fy, fz);
        sp.scale.set(0.55, 0.55, 1);
        sp.userData = { nextFlashTs: performance.now() + 400 + i * 260, flashDur: 160 };
        group.add(sp);
        flashSprites.push(sp);
      }
    }

    root.add(group);
    match3d = {
      bounds,
      group,
      homeNodes,
      awayNodes,
      getSharedSkinMat,
      getSharedHairMat,
      getSharedBootMat,
      getSharedFaceMat,
      getBackNumberTex,
      isLightHex,
      ballMesh,
      ballShadow,
      trailLine: trailRibbonMesh,
      trailRibbonMesh,
      trailSegs,
      trailGeo,
      trailMat,
      activeLabelSprite,
      activeLabelCanvas,
      activeLabelTex,
      allyLabelEntries,
      lastLabelKey: '',
      domLabelLayer: null,
      domActiveLabel: null,
      domAllyLabels: [],
      _domLabelProjVec: new THREE.Vector3(),
      _domLabelFrame: { active: null, allies: [] },
      viewAnchors,
      playerSide: (opts && opts.playerSide === 'away') ? 'away' : 'home',
      sidesSwapped: Boolean(opts && opts.sidesSwapped),
      _fixedCamX: viewAnchors.vip.x,
      _fixedCamY: viewAnchors.vip.y,
      _fixedCamZ: viewAnchors.vip.z,
      _fixedCamReady: false,
      receivePulseMesh,
      receivePulseMat,
      receivePulseProgress: 1,
      touchSparkMesh,
      touchSparkMat,
      touchSparkProgress: 1,
      turfDustMesh,
      turfDustParticles,
      turfDustDummy,
      turfDustCursor: 0,
      lastTouchNode: null,
      lastTouchUntilTs: 0,
      goalWaveMesh,
      goalWaveMat,
      goalWaveProgress: 1,
      confettiMesh,
      confettiMat,
      confettiParticles,
      confettiDummy: new THREE.Object3D(),
      confettiElapsedSec: 99,
      confettiDurationSec: 2.2,
      flashSprites,
      ballFromX: 0,
      ballFromZ: 0,
      ballToX: 0,
      ballToZ: 0,
      ballCurX: 0,
      ballCurZ: 0,
      ballArcHeight: 0.25,
      ballTargetYOffset: 0.095,
      ballProgress: 1,
      ballDurationSec: 0.38,
      ballIsDribble: false,
      ballClearHolder: false,
      lastHolderNode: null,
      scriptActive: false,
      scriptCameraMode: 'ambient',
      scriptFocusX: 0,
      scriptFocusZ: 0,
      scriptBallHeight: 0,
      lastScriptTrailKey: '',
      trailOpacity: 0,
      goalFocusUntilTs: 0,
      goalScoringSide: null,
      goalNetMeshes,
      netShakeSide: null,
      netShakeProgress: 1,
      crowdExciteUntilTs: 0,
      crowdExciteKind: null,
      crowdExciteSide: null,
      goalAccentHex: homeKitHex,
      pkActive: false,
      pkGkNode: null,
      pkGkStartZ: 0,
      pkGkTargetZ: 0,
      pkGkTargetTilt: 0,
      pkDiveProgress: 1,
      homeKitHex,
      homeSecHex,
      awayKitHex,
      awaySecHex,
      homeGkHex,
      awayGkHex
    };
  }

  function updateMatchTrailRibbon(fromX, fromZ, toX, toZ, arcHeight, endYOff, halfWidth, colorHex, initialOpacity) {
    if (!match3d || !match3d.trailGeo || !match3d.trailMat) return;
    const b = match3d.bounds;
    const segs = match3d.trailSegs || 18;
    const posAttr = match3d.trailGeo.getAttribute('position');
    const dx = toX - fromX;
    const dz = toZ - fromZ;
    const len = Math.hypot(dx, dz) || 0.001;
    // 進行方向に対して水平に直交する法線ベクトル
    const nx = -dz / len;
    const nz = dx / len;
    const yEnd = typeof endYOff === 'number' ? endYOff : 0.12;
    const hwBase = Math.max(0.03, Number(halfWidth) || 0.06);

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const lx = fromX + dx * t;
      const lz = fromZ + dz * t;
      const ly = b.y + 0.13 + (yEnd - 0.12) * t + Math.sin(t * Math.PI) * arcHeight;
      // 始点は細く、中盤〜終盤にかけて幅を出しつつ先端でシャープに絞る
      const widthFactor = 0.35 + 0.65 * Math.sin(Math.min(1, t * 0.92 + 0.08) * Math.PI);
      const hw = hwBase * widthFactor;
      posAttr.setXYZ(i * 2, lx + nx * hw, ly, lz + nz * hw);
      posAttr.setXYZ(i * 2 + 1, lx - nx * hw, ly, lz - nz * hw);
    }
    posAttr.needsUpdate = true;
    match3d.trailMat.color.set(parseSafeColor(colorHex, '#ffffff'));
    match3d.trailOpacity = initialOpacity;
    match3d.trailMat.opacity = initialOpacity;
  }

  function ensureDomMatchLabels() {
    if (!match3d || !activeMountEl || typeof document === 'undefined') return;
    if (match3d.domLabelLayer && match3d.domLabelLayer.parentNode === activeMountEl) return;
    if (match3d.domLabelLayer && match3d.domLabelLayer.parentNode) {
      match3d.domLabelLayer.parentNode.removeChild(match3d.domLabelLayer);
    }
    const layer = document.createElement('div');
    layer.className = 'stadium-3d-labels-layer';
    const makeChip = (isActiveChip) => {
      const el = document.createElement('div');
      el.className = isActiveChip ? 'stadium-3d-player-label is-active' : 'stadium-3d-player-label is-ally';
      const bar = document.createElement('span');
      bar.className = 's3d-lbl-bar';
      const num = document.createElement('span');
      num.className = 's3d-lbl-num mono';
      const name = document.createElement('span');
      name.className = 's3d-lbl-name';
      el.appendChild(bar);
      el.appendChild(num);
      el.appendChild(name);
      el.style.display = 'none';
      layer.appendChild(el);
      return { el, bar, num, name, lastKey: '', visible: false };
    };
    match3d.domLabelLayer = layer;
    match3d.domActiveLabel = makeChip(true);
    match3d.domAllyLabels = [];
    activeMountEl.appendChild(layer);
  }

  function clearDomMatchLabels() {
    if (match3d && match3d.domLabelLayer && match3d.domLabelLayer.parentNode) {
      match3d.domLabelLayer.parentNode.removeChild(match3d.domLabelLayer);
    }
    if (match3d) {
      match3d.domLabelLayer = null;
      match3d.domActiveLabel = null;
      match3d.domAllyLabels = [];
    }
  }

  function updateDomMatchLabels() {
    if (!match3d || !camera || !activeMountEl || activeMode !== 'match') return;
    ensureDomMatchLabels();
    const layer = match3d.domLabelLayer;
    if (!layer) return;
    if (match3d.prematchIntro && match3d.prematchIntro.active) {
      if (match3d.domActiveLabel && match3d.domActiveLabel.visible) {
        match3d.domActiveLabel.el.style.display = 'none';
        match3d.domActiveLabel.visible = false;
      }
      for (let i = 0; i < match3d.domAllyLabels.length; i++) {
        const c = match3d.domAllyLabels[i];
        if (c && c.visible) {
          c.el.style.display = 'none';
          c.visible = false;
        }
      }
      return;
    }
    const width = activeMountEl.clientWidth || (renderer && renderer.domElement ? renderer.domElement.clientWidth : 0);
    const height = activeMountEl.clientHeight || (renderer && renderer.domElement ? renderer.domElement.clientHeight : 0);
    if (width <= 0 || height <= 0) return;

    const frame = match3d._domLabelFrame || { active: null, allies: [] };
    const vec = match3d._domLabelProjVec;

    const placeChip = (chip, item) => {
      if (!chip) return;
      if (!item) {
        if (chip.visible) {
          chip.el.style.display = 'none';
          chip.visible = false;
        }
        return;
      }
      vec.set(item.x, item.y, item.z);
      vec.project(camera);
      if (vec.z > 1 || vec.z < -1 || vec.x < -1.08 || vec.x > 1.08 || vec.y < -1.08 || vec.y > 1.08) {
        if (chip.visible) {
          chip.el.style.display = 'none';
          chip.visible = false;
        }
        return;
      }
      const sx = (vec.x * 0.5 + 0.5) * width;
      const sy = (-vec.y * 0.5 + 0.5) * height;
      const key = `${item.num}|${item.name}|${item.accent}|${item.opacity}`;
      if (chip.lastKey !== key) {
        chip.lastKey = key;
        chip.bar.style.backgroundColor = item.accent;
        chip.num.textContent = item.num;
        chip.num.style.display = item.num ? '' : 'none';
        chip.name.textContent = item.name;
        chip.name.style.display = item.name ? '' : 'none';
        chip.el.style.opacity = String(item.opacity);
      }
      if (!chip.visible) {
        chip.el.style.display = 'inline-flex';
        chip.visible = true;
      }
      chip.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
    };

    placeChip(match3d.domActiveLabel, frame.active);
    const allies = frame.allies || [];
    for (let i = 0; i < match3d.domAllyLabels.length; i++) {
      placeChip(match3d.domAllyLabels[i], allies[i] || null);
    }
  }

  function redrawActivePlayerLabel(node, teamHex) {
    if (!match3d || !match3d.activeLabelCanvas || !match3d.activeLabelTex) return;
    const numStr = node.number ? `#${node.number}` : '';
    const rawName = String(node.name || '').trim();
    const shortName = rawName.length > 11 ? rawName.slice(0, 11) : rawName;
    const key = `${node.side}|${numStr}|${shortName}|${teamHex}`;
    if (match3d.lastLabelKey === key) return;
    match3d.lastLabelKey = key;

    const canvas = match3d.activeLabelCanvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.textBaseline = 'middle';
    ctx.font = '800 34px "Barlow Condensed", "Roboto Mono", sans-serif';
    const numW = numStr ? ctx.measureText(numStr).width : 0;
    ctx.font = '700 30px "M PLUS Rounded 1c", "Barlow Condensed", sans-serif';
    const nameW = shortName ? ctx.measureText(shortName).width : 0;

    const padLeft = 26;
    const padRight = 24;
    const gap = (numStr && shortName) ? 14 : 0;
    const boxW = Math.min(w - 6, Math.max(136, Math.ceil(padLeft + numW + gap + nameW + padRight)));
    const boxX = Math.floor((w - boxW) / 2);
    const boxY = 12;
    const boxH = h - 24;

    // フラットダークプレート＋左端チームカラー帯（DESIGN.md準拠・テキスト幅フィット）
    ctx.fillStyle = 'rgba(18, 20, 23, 0.90)';
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.fillStyle = parseSafeColor(teamHex, '#2ecc71');
    ctx.fillRect(boxX, boxY, 9, boxH);

    let curX = boxX + padLeft;
    if (numStr) {
      ctx.font = '800 34px "Barlow Condensed", "Roboto Mono", sans-serif';
      ctx.fillStyle = '#f39c12';
      ctx.fillText(numStr, curX, h / 2 + 1);
      curX += numW + gap;
    }
    if (shortName) {
      ctx.font = '700 30px "M PLUS Rounded 1c", "Barlow Condensed", sans-serif';
      ctx.fillStyle = '#f0f3f6';
      ctx.fillText(shortName, curX, h / 2 + 1);
    }

    match3d.activeLabelTex.needsUpdate = true;
  }

  function redrawAllyMiniLabel(entry, node, teamHex) {
    if (!entry || !entry.canvas || !entry.tex) return;
    const numStr = node.number ? `${node.number}` : '';
    const rawName = String(node.name || '').trim();
    const shortName = rawName.length > 8 ? rawName.slice(0, 8) : rawName;
    const accentHex = parseSafeColor(teamHex, '#2ecc71');
    const key = `${numStr}|${shortName}|${accentHex}`;
    if (entry.lastKey === key) return;
    entry.lastKey = key;

    const canvas = entry.canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.textBaseline = 'middle';
    ctx.font = '800 24px "Barlow Condensed", "Roboto Mono", sans-serif';
    const numW = numStr ? ctx.measureText(numStr).width : 0;
    ctx.font = '700 22px "M PLUS Rounded 1c", "Barlow Condensed", sans-serif';
    const nameW = shortName ? ctx.measureText(shortName).width : 0;

    const padL = 16;
    const padR = 14;
    const gap = (numStr && shortName) ? 8 : 0;
    const boxW = Math.min(w - 6, Math.max(88, Math.ceil(padL + numW + gap + nameW + padR)));
    const boxX = Math.floor((w - boxW) / 2);
    const boxY = 8;
    const boxH = h - 16;

    ctx.fillStyle = 'rgba(18, 20, 23, 0.78)';
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.fillStyle = accentHex;
    ctx.fillRect(boxX, boxY, 5, boxH);

    let cx = boxX + padL;
    if (numStr) {
      ctx.font = '800 24px "Barlow Condensed", "Roboto Mono", sans-serif';
      ctx.fillStyle = '#fbbf24';
      ctx.fillText(numStr, cx, h / 2 + 1);
      cx += numW + gap;
    }
    if (shortName) {
      ctx.font = '700 22px "M PLUS Rounded 1c", "Barlow Condensed", sans-serif';
      ctx.fillStyle = '#f0f3f6';
      ctx.fillText(shortName, cx, h / 2 + 1);
    }
    entry.tex.needsUpdate = true;
  }

  function triggerMatchGoalDioramaEffects(x, z, scoringSide) {
    if (!match3d || !window.THREE) return;
    const THREE = window.THREE;
    const b = match3d.bounds;
    const isHomeScore = scoringSide !== 'away';
    const priHex = isHomeScore ? match3d.homeKitHex : match3d.awayKitHex;
    const secHex = isHomeScore ? match3d.homeSecHex : match3d.awaySecHex;
    match3d.goalScoringSide = isHomeScore ? 'home' : 'away';
    match3d.goalAccentHex = priHex;
    // ボール着弾側のゴールネットを揺らす（着弾Z位置を保存して部分波打ち変形させる）
    match3d.netShakeSide = x >= 0 ? 'right' : 'left';
    match3d.netShakeImpactZ = Number.isFinite(z) ? z : 0;
    match3d.netShakeProgress = 0;

    // ゴール着弾波紋
    if (match3d.goalWaveMesh && match3d.goalWaveMat) {
      match3d.goalWaveMesh.position.set(x, b.y + 0.03, z);
      match3d.goalWaveMesh.scale.set(0.4, 0.4, 1);
      match3d.goalWaveMat.color.set(parseSafeColor(priHex, '#2ecc71'));
      match3d.goalWaveMat.opacity = 0.92;
      match3d.goalWaveMesh.visible = true;
      match3d.goalWaveProgress = 0;
    }

    // クラブカラー紙吹雪パーティクル放出
    if (match3d.confettiMesh && match3d.confettiMat && match3d.confettiParticles.length > 0) {
      const palette = [
        new THREE.Color(parseSafeColor(priHex, '#2ecc71')),
        new THREE.Color(parseSafeColor(secHex, '#ffffff')),
        new THREE.Color(0xf39c12)
      ];
      for (let i = 0; i < match3d.confettiParticles.length; i++) {
        const p = match3d.confettiParticles[i];
        const ang = Math.random() * Math.PI * 2;
        const spd = 1.2 + Math.random() * 3.4;
        p.x = x + (Math.random() - 0.5) * 1.4;
        p.y = b.y + 0.45 + Math.random() * 0.9;
        p.z = z + (Math.random() - 0.5) * 1.8;
        p.vx = Math.cos(ang) * spd;
        p.vy = 2.6 + Math.random() * 3.2;
        p.vz = Math.sin(ang) * spd;
        p.rx = Math.random() * Math.PI;
        p.ry = Math.random() * Math.PI;
        p.rz = Math.random() * Math.PI;
        p.vrx = (Math.random() - 0.5) * 9.0;
        p.vry = (Math.random() - 0.5) * 9.0;
        p.vrz = (Math.random() - 0.5) * 9.0;
        if (typeof match3d.confettiMesh.setColorAt === 'function') {
          match3d.confettiMesh.setColorAt(i, palette[i % palette.length]);
        }
      }
      if (match3d.confettiMesh.instanceColor) {
        match3d.confettiMesh.instanceColor.needsUpdate = true;
      }
      match3d.confettiElapsedSec = 0;
      match3d.confettiMat.opacity = 0.95;
      match3d.confettiMesh.visible = true;
    }
  }

  function pitchPctToWorld(pctX, pctY) {
    if (!match3d || !match3d.bounds) return { x: 0, z: 0 };
    const b = match3d.bounds;
    const nx = Number(pctX);
    const ny = Number(pctY);
    const fx = Math.max(0, Math.min(100, Number.isFinite(nx) ? nx : 50)) / 100;
    const fy = Math.max(0, Math.min(100, Number.isFinite(ny) ? ny : 50)) / 100;
    return {
      x: b.minX + fx * (b.maxX - b.minX),
      z: b.minZ + fy * (b.maxZ - b.minZ)
    };
  }

  // 2D物理ゴール半幅 (3.66m / 68m = 0.05382) を3D実測ゴールポスト幅へ連続マッピング（選手・ボール共通でズレゼロ）
  function mapPitchGoalZoneXZ(b, fx, fy) {
    const rawZ = b.minZ + fy * (b.maxZ - b.minZ);
    const gHalfPct = 3.66 / 68;
    const mapGoalZ = (netMinZ, netMaxZ, blend) => {
      if (blend <= 0.001 || typeof netMinZ !== 'number' || typeof netMaxZ !== 'number') return rawZ;
      const gzCenter = (netMinZ + netMaxZ) * 0.5;
      const gzHalf = Math.max(0.35, (netMaxZ - netMinZ) * 0.5);
      const dy = fy - 0.5;
      let targetZ;
      if (Math.abs(dy) <= gHalfPct) {
        targetZ = gzCenter + (dy / gHalfPct) * gzHalf;
      } else if (dy < -gHalfPct) {
        const outT = (-dy - gHalfPct) / Math.max(0.01, 0.5 - gHalfPct);
        targetZ = netMinZ + outT * (b.minZ - netMinZ);
      } else {
        const outT = (dy - gHalfPct) / Math.max(0.01, 0.5 - gHalfPct);
        targetZ = netMaxZ + outT * (b.maxZ - netMaxZ);
      }
      return rawZ + (targetZ - rawZ) * blend;
    };
    let z = rawZ;
    let xOff = 0;
    if (fx > 0.76) {
      const u = Math.max(0, Math.min(1, (fx - 0.76) / 0.24));
      const blend = u * u * (3 - 2 * u);
      z = mapGoalZ(b.rightNetMinZ, b.rightNetMaxZ, blend);
      if (typeof b.rightGoalLineX === 'number') {
        xOff = blend * (b.rightGoalLineX - b.maxX);
      }
    } else if (fx < 0.24) {
      const u = Math.max(0, Math.min(1, (0.24 - fx) / 0.24));
      const blend = u * u * (3 - 2 * u);
      z = mapGoalZ(b.leftNetMinZ, b.leftNetMaxZ, blend);
      if (typeof b.leftGoalLineX === 'number') {
        xOff = blend * (b.leftGoalLineX - b.minX);
      }
    }
    return { x: b.minX + fx * (b.maxX - b.minX) + xOff, z };
  }

  function pitchPctToWorldAllowOut(pctX, pctY) {
    if (!match3d || !match3d.bounds) return { x: 0, z: 0 };
    const b = match3d.bounds;
    const nx = Number(pctX);
    const ny = Number(pctY);
    const fx = Math.max(-4, Math.min(104, Number.isFinite(nx) ? nx : 50)) / 100;
    const fy = Math.max(-4, Math.min(104, Number.isFinite(ny) ? ny : 50)) / 100;
    return mapPitchGoalZoneXZ(b, fx, fy);
  }

  function pitchPctToWorldAllowGoal(pctX, pctY, clampToGoalWidth = false) {
    if (!match3d || !match3d.bounds) return { x: 0, z: 0 };
    const b = match3d.bounds;
    const nx = Number(pctX);
    const ny = Number(pctY);
    const fx = Number.isFinite(nx) ? nx / 100 : 0.5;
    const fy = Math.max(-0.05, Math.min(1.05, (Number.isFinite(ny) ? ny : 50) / 100));
    const mapped = mapPitchGoalZoneXZ(b, fx, fy);
    const z = mapped.z;
    const ballPad = 0.05;
    if (fx > 1.0) {
      const startX = typeof b.rightGoalLineX === 'number' ? b.rightGoalLineX : b.maxX;
      if (clampToGoalWidth) {
        const t = Math.max(0, Math.min(1, (fx - 1.0) / 0.05));
        const targetBack = (typeof b.rightNetBackX === 'number' ? b.rightNetBackX : b.maxX + 0.85) - ballPad;
        const zMin = (typeof b.rightNetMinZ === 'number' ? b.rightNetMinZ : -1.0) + 0.08;
        const zMax = (typeof b.rightNetMaxZ === 'number' ? b.rightNetMaxZ : 1.0) - 0.08;
        return { x: startX + t * Math.max(0.1, targetBack - startX), z: Math.max(zMin, Math.min(zMax, z)) };
      }
      const outX = startX + Math.min(0.07, fx - 1.0) * (b.maxX - b.minX);
      return { x: Math.max(startX + 0.05, outX), z };
    }
    if (fx < 0.0) {
      const startX = typeof b.leftGoalLineX === 'number' ? b.leftGoalLineX : b.minX;
      if (clampToGoalWidth) {
        const t = Math.max(0, Math.min(1, (-fx) / 0.05));
        const targetBack = (typeof b.leftNetBackX === 'number' ? b.leftNetBackX : b.minX - 0.85) + ballPad;
        const zMin = (typeof b.leftNetMinZ === 'number' ? b.leftNetMinZ : -1.0) + 0.08;
        const zMax = (typeof b.leftNetMaxZ === 'number' ? b.leftNetMaxZ : 1.0) - 0.08;
        return { x: startX - t * Math.max(0.1, startX - targetBack), z: Math.max(zMin, Math.min(zMax, z)) };
      }
      const outX = startX - Math.min(0.07, -fx) * (b.maxX - b.minX);
      return { x: Math.min(startX - 0.05, outX), z };
    }
    return mapped;
  }

  /**
   * 台本再生機からの純粋描画フレームを3Dピッチへ反映（ランダム判定・独自補間なし）
   */
  function applyMatchScriptFrame(frame) {
    if (activeMode !== 'match' || !match3d || !window.THREE || !frame) return false;
    match3d.fullTimeHold = false;
    match3d.fullTimeWinnerSide = null;
    match3d.scriptActive = true;
    match3d.pkActive = false;
    match3d.pkGkNode = null;
    if (frame.playerSide === 'home' || frame.playerSide === 'away') match3d.playerSide = frame.playerSide;
    if (typeof frame.sidesSwapped === 'boolean') match3d.sidesSwapped = frame.sidesSwapped;
    const b = match3d.bounds;

    const syncScriptSide = (list, nodes, fieldHex, gkHex) => {
      if (!Array.isArray(list)) return;
      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        const item = list[i];
        if (!item || item.sentOff) {
          node.group.visible = false;
          node.sentOff = Boolean(item && item.sentOff);
          continue;
        }
        node.sentOff = false;
        node.group.visible = true;
        const w = pitchPctToWorldAllowOut(item.x, item.y);
        const prevCurX = typeof node.curX === 'number' ? node.curX : w.x;
        const prevCurZ = typeof node.curZ === 'number' ? node.curZ : w.z;
        if (Math.hypot(w.x - prevCurX, w.z - prevCurZ) > 1.2) {
          node._celOffX = 0;
          node._celOffZ = 0;
        }
        node.curX = w.x;
        node.curZ = w.z;
        node.targetX = w.x;
        node.targetZ = w.z;
        node.vx = (Number(item.vx) || 0) * ((b.maxX - b.minX) / 100);
        node.vz = (Number(item.vy) || 0) * ((b.maxZ - b.minZ) / 100);
        if (typeof item.faceX === 'number' && typeof item.faceY === 'number') {
          node.faceX = item.faceX;
          node.faceZ = item.faceY;
        } else {
          node.faceX = null;
          node.faceZ = null;
        }
        node.scriptAct = item.act || 'idle';
        node.preKickAct = item.preKickAct || null;
        node.preKickAlpha = Number(item.preKickAlpha) || 0;

        const isGk = Boolean(item.isGk);
        let wearDirty = false;
        if (node.isGk !== isGk && node.teamMats) {
          node.isGk = isGk;
          wearDirty = true;
          const tm = node.teamMats;
          if (node.torso) node.torso.material = isGk ? tm.gkBody : tm.fieldBody;
          if (node.shorts) node.shorts.material = isGk ? tm.gkShorts : tm.fieldShorts;
          if (node.collar) node.collar.material = isGk ? tm.gkShorts : tm.fieldShorts;
          if (node.cuffMeshes) node.cuffMeshes.forEach(m => { if (m) m.material = isGk ? tm.gkShorts : tm.fieldShorts; });
          if (node.sockTrimMeshes) node.sockTrimMeshes.forEach(m => { if (m) m.material = isGk ? tm.gkShorts : tm.fieldShorts; });
          if (node.sleeveMeshes) node.sleeveMeshes.forEach(m => { if (m) m.material = isGk ? tm.gkSleeve : tm.fieldSleeve; });
          if (node.shinMeshes) node.shinMeshes.forEach(m => { if (m) m.material = isGk ? tm.gkSocks : tm.fieldSocks; });
          if (node.handMeshes) node.handMeshes.forEach(m => { if (m) m.visible = !isGk; });
          if (node.gloveMeshes) node.gloveMeshes.forEach(m => { if (m) m.visible = isGk; });
        }
        const nextSleeveStyle = (item.sleeveStyle === 'long' || item.sleeveStyle === 'inner' || item.sleeveStyle === 'short')
          ? item.sleeveStyle
          : (node.sleeveStyle || (isGk ? 'long' : 'short'));
        const nextInnerShorts = (typeof item.innerShorts === 'boolean') ? item.innerShorts : Boolean(node.innerShorts);
        const nextIsCaptain = (typeof item.isCaptain === 'boolean') ? item.isCaptain : Boolean(node.isCaptain);
        const nextWristTape = (typeof item.wristTape === 'string') ? item.wristTape : (node.wristTape || 'none');
        const nextWristTapeColor = (typeof item.wristTapeColor === 'string') ? item.wristTapeColor : (node.wristTapeColor || '#f8fafc');
        const nextHeadband = (typeof item.headband === 'boolean') ? item.headband : (item.accessories === 'band' || Boolean(node.headband));
        const nextHeadbandColor = (typeof item.headbandColor === 'string') ? item.headbandColor : (node.headbandColor || '#1e293b');
        if (
          node.sleeveStyle !== nextSleeveStyle ||
          Boolean(node.innerShorts) !== nextInnerShorts ||
          Boolean(node.isCaptain) !== nextIsCaptain ||
          node.wristTape !== nextWristTape ||
          node.wristTapeColor !== nextWristTapeColor ||
          Boolean(node.headband) !== nextHeadband ||
          node.headbandColor !== nextHeadbandColor
        ) {
          node.sleeveStyle = nextSleeveStyle;
          node.innerShorts = nextInnerShorts;
          node.isCaptain = nextIsCaptain;
          node.wristTape = nextWristTape;
          node.wristTapeColor = nextWristTapeColor;
          node.headband = nextHeadband;
          node.headbandColor = nextHeadbandColor;
          wearDirty = true;
        }
        if (item.skinColor && node.skinHex !== item.skinColor && match3d.getSharedSkinMat) {
          node.skinHex = item.skinColor;
          wearDirty = true;
          const sm = match3d.getSharedSkinMat(item.skinColor);
          if (node.head) node.head.material = sm;
          if (node.skinExtraMeshes) node.skinExtraMeshes.forEach(m => { if (m) m.material = sm; });
          if (node.handMeshes) node.handMeshes.forEach(m => { if (m) m.material = sm; });
          if (node.thighMeshes) node.thighMeshes.forEach(m => { if (m) m.material = sm; });
        }
        if (wearDirty) {
          const curSkinMat = match3d.getSharedSkinMat ? match3d.getSharedSkinMat(node.skinHex) : null;
          applyPlayerWearStyle3d(node, curSkinMat);
        }
        const nextHairStyle = item.isBald ? 'bald' : (typeof item.hairStyle === 'string' && item.hairStyle ? item.hairStyle : null);
        if (nextHairStyle && node.hairStyleKey !== nextHairStyle && node.hairMesh && typeof node.hairMesh.setStyle === 'function') {
          node.hairStyleKey = nextHairStyle;
          node.hairMesh.setStyle(nextHairStyle);
        }
        if (item.hairColor && node.hairHex !== item.hairColor && match3d.getSharedHairMat) {
          node.hairHex = item.hairColor;
          if (node.hairMesh) node.hairMesh.material = match3d.getSharedHairMat(item.hairColor);
        }
        if (node.hairMesh && typeof item.isBald === 'boolean') {
          node.hairMesh.visible = !item.isBald;
        }
        if (node.faceMesh && match3d.getSharedFaceMat) {
          const fh = item.facialHair || 'none';
          const bs = item.browStyle || 'normal';
          node.facialHair = fh;
          node.browStyle = bs;
          const expr = node._faceExpr || 'normal';
          const fKey = `${fh}|${node.hairHex || '#1a1a1a'}|${bs}|${expr}`;
          if (node._faceMatKey !== fKey) {
            node._faceMatKey = fKey;
            const fMat = match3d.getSharedFaceMat(fh, node.hairHex || '#1a1a1a', bs, expr);
            if (fMat) node.faceMesh.material = fMat;
          }
        }
        if (node.headbandMesh && !node.isGlbPlayer) {
          node.headbandMesh.visible = Boolean(item.headband) || (item.accessories === 'band');
        }
        if (item.bootColor && node.bootHex !== item.bootColor && match3d.getSharedBootMat && node.bootMeshes) {
          node.bootHex = item.bootColor;
          const bm = match3d.getSharedBootMat(item.bootColor);
          node.bootMeshes.forEach(m => { if (m) m.material = bm; });
        }
        if (typeof item.heightScale === 'number' && Number.isFinite(item.heightScale) && node._heightScale !== item.heightScale && node.rig) {
          node._heightScale = item.heightScale;
          const hs = Math.max(0.92, Math.min(1.08, item.heightScale));
          const bs = 1.0 + (hs - 1.0) * 0.55;
          node.rig.scale.set(bs, hs, bs);
        }
        if (item.number != null) node.number = item.number;
        if (node.backNumMesh && node.backNumMat && match3d.getBackNumberTex && node.teamMats) {
          const darkNum = match3d.isLightHex ? match3d.isLightHex(node.isGk ? node.teamMats.gkHex : node.teamMats.fieldHex) : false;
          const nKey = `${node.number}_${darkNum ? 'd' : 'l'}`;
          if (node._numTexKey !== nKey) {
            node._numTexKey = nKey;
            const nTex = match3d.getBackNumberTex(node.number, darkNum);
            node.backNumMat.map = nTex || null;
            node.backNumMat.needsUpdate = true;
            node.backNumMesh.visible = Boolean(nTex);
          }
        }
        if (typeof item.name === 'string') node.name = item.name;
        if (typeof item.role === 'string') node.role = item.role;
        if (item.preferredFoot === 'Left' || item.preferredFoot === 'Right' || item.preferredFoot === 'Both') {
          node.preferredFoot = item.preferredFoot;
        }

        const wasActive = node.isActive;
        node.isActive = Boolean(item.isActive);
        node.isAssister = Boolean(item.isAssister);
        const wasDirectTouch = Boolean(node.isDirectTouch);
        node.isDirectTouch = Boolean(item.isDirectTouch);
        if (node.isDirectTouch && !wasDirectTouch) {
          const nowT = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
          match3d.lastTouchNode = node;
          match3d.lastTouchUntilTs = nowT + 1250;
          if (match3d.receivePulseMesh && match3d.receivePulseMat) {
            match3d.receivePulseMesh.position.set(w.x, b.y + 0.025, w.z);
            match3d.receivePulseMesh.scale.set(1.05, 1.05, 1);
            match3d.receivePulseMat.color.set(parseSafeColor(node.side === 'home' ? match3d.homeKitHex : match3d.awayKitHex, '#f1c40f'));
            match3d.receivePulseMat.opacity = 0.86;
            match3d.receivePulseMesh.visible = true;
            match3d.receivePulseProgress = 0;
          }
          if (match3d.touchSparkMesh && match3d.touchSparkMat && frame.ball) {
            const spW = pitchPctToWorldAllowGoal(frame.ball.x, frame.ball.y, false);
            const spH = Math.max(0, Number(frame.ball.z) || 0);
            match3d.touchSparkMesh.position.set(spW.x, b.y + 0.06 + spH, spW.z);
            match3d.touchSparkMesh.scale.set(0.85, 0.85, 1);
            match3d.touchSparkMat.opacity = 0.82;
            match3d.touchSparkMesh.visible = true;
            match3d.touchSparkProgress = 0;
          }
        }
        if (node.isActive && !wasActive) {
          const nowTAct = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
          match3d.lastTouchNode = node;
          match3d.lastTouchUntilTs = nowTAct + 1100;
        }
        if (node.isActive && !wasActive && match3d.receivePulseMesh && match3d.receivePulseMat) {
          match3d.receivePulseMesh.position.set(w.x, b.y + 0.025, w.z);
          match3d.receivePulseMesh.scale.set(1, 1, 1);
          match3d.receivePulseMat.color.set(parseSafeColor(node.side === 'home' ? match3d.homeKitHex : match3d.awayKitHex, '#f1c40f'));
          match3d.receivePulseMat.opacity = 0.78;
          match3d.receivePulseMesh.visible = true;
          match3d.receivePulseProgress = 0;
        }
      }
    };

    syncScriptSide(frame.homePlayers, match3d.homeNodes, match3d.homeKitHex, match3d.homeGkHex);
    syncScriptSide(frame.awayPlayers, match3d.awayNodes, match3d.awayKitHex, match3d.awayGkHex);

    if (frame.ball) {
      const fb = frame.ball;
      const isGoalBall = Boolean(fb.isGoal);
      const bw = pitchPctToWorldAllowGoal(fb.x, fb.y, isGoalBall);
      let bzH = Math.max(0, Number(fb.z) || 0);
      const fxBall = Number.isFinite(Number(fb.x)) ? Number(fb.x) / 100 : 0.5;
      if (bzH > 0.01 && (fxBall > 0.68 || fxBall < 0.32)) {
        const gMaxY = fxBall > 0.5
          ? (typeof b.rightNetMaxY === 'number' ? b.rightNetMaxY : 0.80)
          : (typeof b.leftNetMaxY === 'number' ? b.leftNetMaxY : 0.80);
        const rawHB = fxBall > 0.5
          ? Math.max(0, Math.min(1, (fxBall - 0.68) / 0.32))
          : Math.max(0, Math.min(1, (0.32 - fxBall) / 0.32));
        const hBlend = rawHB * rawHB * (3 - 2 * rawHB);
        // 物理クロスバー 2.44m * 0.245 = 0.5978 を3D実測バー高さへ緩やかに整合（反重力感を抑制）
        const barRatio = Math.max(0.90, Math.min(1.55, gMaxY / 0.5978));
        bzH = bzH * (1 + (barRatio - 1) * hBlend);
      }
      match3d.scriptBallX = bw.x;
      match3d.scriptBallZ = bw.z;
      match3d.scriptBallHeight = bzH;
      match3d.scriptBallTeleport = Boolean(fb.isTeleport);
      match3d.ballClearHolder = Boolean(fb.isShot && !fb.isGoal);
      match3d.ballIsDribble = fb.type === 'dribble';
      match3d.scriptBallHeld = Boolean(fb.isHeld);
      match3d.ballProgress = fb.isInFlight ? (typeof fb.u === 'number' ? fb.u : 0.5) : 1;

      const bvx = (Number(fb.vx) || 0) * ((b.maxX - b.minX) / 100);
      const bvz = (Number(fb.vy) || 0) * ((b.maxZ - b.minZ) / 100);
      match3d.ballVx = bvx;
      match3d.ballVz = bvz;
      match3d.scriptBallSpin = Number(fb.spin) || 0;
      if (fb.isHeavyStrike && (match3d._shotShakeCd || 0) <= 0) {
        match3d._shotShakeTimer = 0.17;
        match3d._shotShakeCd = 0.45;
      }

      // 初回フレームや長距離リセット時のみ即時反映（通常フレームの最終描画・連続ブレンドは tickMatch3dFrame へ一元化）
      if (typeof match3d._visBallX !== 'number' || fb.isTeleport) {
        match3d._visBallX = bw.x;
        match3d._visBallY = b.y + 0.044 + bzH;
        match3d._visBallZ = bw.z;
        match3d._ballBlendOffX = 0;
        match3d._ballBlendOffY = 0;
        match3d._ballBlendOffZ = 0;
        match3d._dribBall = null;
        match3d.ballCurX = bw.x;
        match3d.ballCurZ = bw.z;
        match3d.ballMesh.position.set(bw.x, b.y + 0.044 + bzH, bw.z);
        match3d.ballShadow.position.set(bw.x, b.y + 0.015, bw.z);
      }

      if ((fb.isShot || fb.isGoal) && fb.showTrail && fb.trailFrom && fb.trailTo) {
        const tKey = `${fb.trailFrom[0].toFixed(1)},${fb.trailFrom[1].toFixed(1)}->${fb.trailTo[0].toFixed(1)},${fb.trailTo[1].toFixed(1)}`;
        if (match3d.lastScriptTrailKey !== tKey) {
          match3d.lastScriptTrailKey = tKey;
          const tfW = pitchPctToWorldAllowGoal(fb.trailFrom[0], fb.trailFrom[1], false);
          const ttW = pitchPctToWorldAllowGoal(fb.trailTo[0], fb.trailTo[1], Boolean(fb.isGoal));
          updateMatchTrailRibbon(
            tfW.x, tfW.z, ttW.x, ttW.z,
            Number(fb.trailPeakZ) || 0.16,
            0.13,
            fb.isGoal ? 0.072 : 0.058,
            fb.trailColor || '#f8fafc',
            fb.isGoal ? 0.62 : 0.42
          );
        }
      } else if (!fb.showTrail) {
        match3d.lastScriptTrailKey = '';
      }
    }

    if (frame.camera) {
      match3d.scriptCameraMode = frame.camera.mode || 'highlight';
      const fw = pitchPctToWorld(frame.camera.focusX, frame.camera.focusY);
      match3d.scriptFocusX = fw.x;
      match3d.scriptFocusZ = fw.z;
    }
    return true;
  }

  function findGoalScorerNode(scoringSide, scorerInfo) {
    if (!match3d) return null;
    const list = scoringSide === 'away' ? match3d.awayNodes : match3d.homeNodes;
    if (!Array.isArray(list) || list.length === 0) return null;
    const info = scorerInfo && typeof scorerInfo === 'object' ? scorerInfo : null;
    if (info) {
      if (info.number != null && info.number !== '') {
        const numStr = String(info.number);
        const byNum = list.find(nd => nd && nd.group && nd.group.visible && nd.number != null && String(nd.number) === numStr);
        if (byNum) return byNum;
      }
      if (info.name) {
        const targetName = String(info.name).trim().toLowerCase();
        if (targetName) {
          const byExact = list.find(nd => nd && nd.group && nd.group.visible && nd.name && String(nd.name).trim().toLowerCase() === targetName);
          if (byExact) return byExact;
          const byPart = list.find(nd => nd && nd.group && nd.group.visible && nd.name && (
            String(nd.name).toLowerCase().includes(targetName) || targetName.includes(String(nd.name).toLowerCase())
          ));
          if (byPart) return byPart;
        }
      }
    }
    const byFlag = list.find(nd => nd && nd.group && nd.group.visible && (nd.isActive || nd.scriptAct === 'celebrate'));
    if (byFlag) return byFlag;
    // 最終フォールバック：ボール（ゴール方向）に最も近い攻撃側フィールドプレーヤー
    const refX = typeof match3d._celRefX === 'number' ? match3d._celRefX : match3d.ballCurX;
    const refZ = typeof match3d._celRefZ === 'number' ? match3d._celRefZ : match3d.ballCurZ;
    let best = null;
    let bestDist = Infinity;
    for (let i = 0; i < list.length; i++) {
      const nd = list[i];
      if (!nd || !nd.group || !nd.group.visible || nd.isGk) continue;
      const d = Math.hypot(nd.curX - refX, nd.curZ - refZ);
      if (d < bestDist) { bestDist = d; best = nd; }
    }
    return best;
  }

  function triggerMatchGoalFx(pitchX, pitchY, scoringSide, scorerInfo) {
    if (activeMode !== 'match' || !match3d) return false;
    const w = pitchPctToWorldAllowGoal(pitchX, pitchY, true);
    const side = scoringSide || 'home';
    const rawDur = scorerInfo && Number(scorerInfo.durationMs);
    const durMs = (Number.isFinite(rawDur) && rawDur >= 1200) ? rawDur : 4600;
    match3d.goalFocusUntilTs = performance.now() + durMs;
    match3d.goalScoringSide = side;
    match3d._celRefX = w.x;
    match3d._celRefZ = w.z;
    match3d._celScorerInfo = scorerInfo && typeof scorerInfo === 'object' ? { number: scorerInfo.number, name: scorerInfo.name } : null;
    match3d._celScorerNode = findGoalScorerNode(side, match3d._celScorerInfo);
    if (match3d._celScorerNode) {
      match3d._celScorerX = match3d._celScorerNode.curX;
      match3d._celScorerZ = match3d._celScorerNode.curZ;
    }
    match3d._celStartTs = performance.now();
    match3d._celGoalSeq = (match3d._celGoalSeq || 0) + 1;
    // 得点者のセレブレーション走行方向（ゴール中央・ピッチ内側へ自然な角度）を決定
    // 得点者・全選手のセレブレーション変位キャッシュを初期化
    const resetCelList = (arr) => {
      if (!Array.isArray(arr)) return;
      for (let ci = 0; ci < arr.length; ci++) {
        const cn = arr[ci];
        if (!cn) continue;
        cn._celOffX = 0;
        cn._celOffZ = 0;
        cn._prevCelWX = cn.curX;
        cn._prevCelWZ = cn.curZ;
      }
    };
    resetCelList(match3d.homeNodes);
    resetCelList(match3d.awayNodes);
    if (match3d._celScorerNode) {
      const sn = match3d._celScorerNode;
      const goalSideSign = sn.curX >= 0 ? -1 : 1;
      const zToEdge = sn.curZ >= 0 ? 1 : -1;
      const rawDx = goalSideSign * 0.72;
      const rawDz = zToEdge * 0.69;
      const dLen = Math.hypot(rawDx, rawDz) || 1;
      match3d._celDirX = rawDx / dLen;
      match3d._celDirZ = rawDz / dLen;
    } else {
      match3d._celDirX = 0;
      match3d._celDirZ = 1;
    }
    triggerMatchGoalDioramaEffects(w.x, w.z, side);
    return true;
  }

  function endMatchGoalFocus() {
    if (!match3d) return false;
    match3d.goalFocusUntilTs = 0;
    match3d.goalScoringSide = null;
    match3d._celScorerNode = null;
    match3d._celScorerInfo = null;
    match3d._celScorerX = undefined;
    match3d._celScorerZ = undefined;
    match3d._celStartTs = 0;
    const clearOff = (nodes) => {
      if (!Array.isArray(nodes)) return;
      for (let i = 0; i < nodes.length; i++) {
        if (nodes[i]) {
          nodes[i]._celOffX = 0;
          nodes[i]._celOffZ = 0;
        }
      }
    };
    clearOff(match3d.homeNodes);
    clearOff(match3d.awayNodes);
    return true;
  }

  function triggerMatchSaveFx(pitchX, pitchY, saveSide) {
    if (activeMode !== 'match' || !match3d || !match3d.bounds) return false;
    const w = pitchPctToWorldAllowGoal(pitchX, pitchY, false);
    const b = match3d.bounds;
    if (match3d.receivePulseMesh && match3d.receivePulseMat) {
      match3d.receivePulseMesh.position.set(w.x, b.y + 0.04, w.z);
      match3d.receivePulseMesh.scale.set(1.5, 1.5, 1);
      match3d.receivePulseMat.color.set('#fde047');
      match3d.receivePulseMat.opacity = 0.95;
      match3d.receivePulseMesh.visible = true;
      match3d.receivePulseProgress = 0;
    }
    triggerMatchCrowdReaction('save', saveSide);
    return true;
  }

  function triggerMatchCrowdReaction(kind = 'shot', side = null) {
    if (activeMode !== 'match' || !match3d) return false;
    const dur = kind === 'save' ? 1400 : (kind === 'anticipation' ? 950 : 1050);
    match3d.crowdExciteUntilTs = Math.max(match3d.crowdExciteUntilTs || 0, performance.now() + dur);
    match3d.crowdExciteKind = kind;
    match3d.crowdExciteSide = side;
    return true;
  }

  function enterMatchFullTimeHold(winnerSide = 'draw') {
    if (!match3d) return;
    // 試合終了時はセンターサークルへリセットせず、最後のプレー位置のまま勝敗リアクションで静止
    match3d.fullTimeHold = true;
    match3d.fullTimeWinnerSide = winnerSide || 'draw';
    match3d.scriptActive = true;
    match3d.scriptBallHeld = false;
    match3d.ballVx = 0;
    match3d.ballVz = 0;
    match3d.lastScriptTrailKey = '';
    const stopNodes = (nodes) => {
      if (!Array.isArray(nodes)) return;
      for (let i = 0; i < nodes.length; i++) {
        const nd = nodes[i];
        if (!nd) continue;
        nd.vx = 0;
        nd.vz = 0;
        nd.isActive = false;
        nd.preKickAct = null;
        nd.preKickAlpha = 0;
        nd.scriptAct = 'idle';
      }
    };
    stopNodes(match3d.homeNodes);
    stopNodes(match3d.awayNodes);
  }

  function clearMatchScriptMode(cameraMode = 'ambient') {
    if (!match3d) return;
    match3d.fullTimeHold = false;
    match3d.fullTimeWinnerSide = null;
    match3d.scriptActive = false;
    match3d.scriptCameraMode = cameraMode || 'ambient';
    match3d.lastScriptTrailKey = '';
  }

  function updateMatchState(payload = {}) {
    if (activeMode !== 'match' || !match3d || !window.THREE) return false;
    match3d.fullTimeHold = false;
    match3d.fullTimeWinnerSide = null;
    match3d.scriptActive = false;
    match3d.scriptCameraMode = (payload && payload.cameraMode) || 'ambient';
    if (payload.playerSide === 'home' || payload.playerSide === 'away') match3d.playerSide = payload.playerSide;
    if (typeof payload.sidesSwapped === 'boolean') match3d.sidesSwapped = payload.sidesSwapped;
    match3d.pkActive = false;
    match3d.pkGkNode = null;
    match3d.ballTargetYOffset = 0.095;
    const immediate = Boolean(payload.immediate);

    const syncSide = (list, nodes, fieldHex, gkHex) => {
      if (!Array.isArray(list)) return;
      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        const item = list[i];
        if (!item) {
          node.group.visible = false;
          continue;
        }
        node.sentOff = Boolean(item.sentOff);
        node.group.visible = !node.sentOff;
        if (node.sentOff) continue;

        const w = pitchPctToWorld(item.x, item.y);
        node.targetX = w.x;
        node.targetZ = w.z;
        if (immediate) {
          node.curX = w.x;
          node.curZ = w.z;
          node.vx = 0;
          node.vz = 0;
          node.group.position.set(w.x, match3d.bounds.y, w.z);
        }

        const isGk = Boolean(item.isGk);
        let wearDirty = false;
        if (node.isGk !== isGk && node.teamMats) {
          node.isGk = isGk;
          wearDirty = true;
          const tm = node.teamMats;
          if (node.torso) node.torso.material = isGk ? tm.gkBody : tm.fieldBody;
          if (node.shorts) node.shorts.material = isGk ? tm.gkShorts : tm.fieldShorts;
          if (node.collar) node.collar.material = isGk ? tm.gkShorts : tm.fieldShorts;
          if (node.cuffMeshes) node.cuffMeshes.forEach(m => { if (m) m.material = isGk ? tm.gkShorts : tm.fieldShorts; });
          if (node.sockTrimMeshes) node.sockTrimMeshes.forEach(m => { if (m) m.material = isGk ? tm.gkShorts : tm.fieldShorts; });
          if (node.sleeveMeshes) node.sleeveMeshes.forEach(m => { if (m) m.material = isGk ? tm.gkSleeve : tm.fieldSleeve; });
          if (node.shinMeshes) node.shinMeshes.forEach(m => { if (m) m.material = isGk ? tm.gkSocks : tm.fieldSocks; });
          if (node.handMeshes) node.handMeshes.forEach(m => { if (m) m.visible = !isGk; });
          if (node.gloveMeshes) node.gloveMeshes.forEach(m => { if (m) m.visible = isGk; });
        }
        const nextSleeveStyle = (item.sleeveStyle === 'long' || item.sleeveStyle === 'inner' || item.sleeveStyle === 'short')
          ? item.sleeveStyle
          : (node.sleeveStyle || (isGk ? 'long' : 'short'));
        const nextInnerShorts = (typeof item.innerShorts === 'boolean') ? item.innerShorts : Boolean(node.innerShorts);
        const nextIsCaptain = (typeof item.isCaptain === 'boolean') ? item.isCaptain : Boolean(node.isCaptain);
        const nextWristTape = (typeof item.wristTape === 'string') ? item.wristTape : (node.wristTape || 'none');
        const nextWristTapeColor = (typeof item.wristTapeColor === 'string') ? item.wristTapeColor : (node.wristTapeColor || '#f8fafc');
        const nextHeadband = (typeof item.headband === 'boolean') ? item.headband : (item.accessories === 'band' || Boolean(node.headband));
        const nextHeadbandColor = (typeof item.headbandColor === 'string') ? item.headbandColor : (node.headbandColor || '#1e293b');
        if (
          node.sleeveStyle !== nextSleeveStyle ||
          Boolean(node.innerShorts) !== nextInnerShorts ||
          Boolean(node.isCaptain) !== nextIsCaptain ||
          node.wristTape !== nextWristTape ||
          node.wristTapeColor !== nextWristTapeColor ||
          Boolean(node.headband) !== nextHeadband ||
          node.headbandColor !== nextHeadbandColor
        ) {
          node.sleeveStyle = nextSleeveStyle;
          node.innerShorts = nextInnerShorts;
          node.isCaptain = nextIsCaptain;
          node.wristTape = nextWristTape;
          node.wristTapeColor = nextWristTapeColor;
          node.headband = nextHeadband;
          node.headbandColor = nextHeadbandColor;
          wearDirty = true;
        }
        if (item.skinColor && node.skinHex !== item.skinColor && match3d.getSharedSkinMat) {
          node.skinHex = item.skinColor;
          wearDirty = true;
          const sm = match3d.getSharedSkinMat(item.skinColor);
          if (node.head) node.head.material = sm;
          if (node.skinExtraMeshes) node.skinExtraMeshes.forEach(m => { if (m) m.material = sm; });
          if (node.handMeshes) node.handMeshes.forEach(m => { if (m) m.material = sm; });
          if (node.thighMeshes) node.thighMeshes.forEach(m => { if (m) m.material = sm; });
        }
        if (wearDirty) {
          const curSkinMat = match3d.getSharedSkinMat ? match3d.getSharedSkinMat(node.skinHex) : null;
          applyPlayerWearStyle3d(node, curSkinMat);
        }
        const nextHairStyle = item.isBald ? 'bald' : (typeof item.hairStyle === 'string' && item.hairStyle ? item.hairStyle : null);
        if (nextHairStyle && node.hairStyleKey !== nextHairStyle && node.hairMesh && typeof node.hairMesh.setStyle === 'function') {
          node.hairStyleKey = nextHairStyle;
          node.hairMesh.setStyle(nextHairStyle);
        }
        if (item.hairColor && node.hairHex !== item.hairColor && match3d.getSharedHairMat) {
          node.hairHex = item.hairColor;
          if (node.hairMesh) node.hairMesh.material = match3d.getSharedHairMat(item.hairColor);
        }
        if (node.hairMesh && typeof item.isBald === 'boolean') {
          node.hairMesh.visible = !item.isBald;
        }
        if (node.faceMesh && match3d.getSharedFaceMat) {
          const fh = item.facialHair || 'none';
          const bs = item.browStyle || 'normal';
          node.facialHair = fh;
          node.browStyle = bs;
          const expr = node._faceExpr || 'normal';
          const fKey = `${fh}|${node.hairHex || '#1a1a1a'}|${bs}|${expr}`;
          if (node._faceMatKey !== fKey) {
            node._faceMatKey = fKey;
            const fMat = match3d.getSharedFaceMat(fh, node.hairHex || '#1a1a1a', bs, expr);
            if (fMat) node.faceMesh.material = fMat;
          }
        }
        if (node.headbandMesh && !node.isGlbPlayer) {
          node.headbandMesh.visible = Boolean(item.headband) || (item.accessories === 'band');
        }
        if (item.bootColor && node.bootHex !== item.bootColor && match3d.getSharedBootMat && node.bootMeshes) {
          node.bootHex = item.bootColor;
          const bm = match3d.getSharedBootMat(item.bootColor);
          node.bootMeshes.forEach(m => { if (m) m.material = bm; });
        }
        if (typeof item.heightScale === 'number' && Number.isFinite(item.heightScale) && node._heightScale !== item.heightScale && node.rig) {
          node._heightScale = item.heightScale;
          const hs = Math.max(0.92, Math.min(1.08, item.heightScale));
          const bs = 1.0 + (hs - 1.0) * 0.55;
          node.rig.scale.set(bs, hs, bs);
        }
        if (item.number != null) node.number = item.number;
        if (node.backNumMesh && node.backNumMat && match3d.getBackNumberTex && node.teamMats) {
          const darkNum = match3d.isLightHex ? match3d.isLightHex(node.isGk ? node.teamMats.gkHex : node.teamMats.fieldHex) : false;
          const nKey = `${node.number}_${darkNum ? 'd' : 'l'}`;
          if (node._numTexKey !== nKey) {
            node._numTexKey = nKey;
            const nTex = match3d.getBackNumberTex(node.number, darkNum);
            node.backNumMat.map = nTex || null;
            node.backNumMat.needsUpdate = true;
            node.backNumMesh.visible = Boolean(nTex);
          }
        }
        if (typeof item.name === 'string') node.name = item.name;
        if (typeof item.role === 'string') node.role = item.role;
        if (item.preferredFoot === 'Left' || item.preferredFoot === 'Right' || item.preferredFoot === 'Both') {
          node.preferredFoot = item.preferredFoot;
        }
        const wasActive = node.isActive;
        node.isActive = Boolean(item.isActive);
        node.pendingReceivePulse = Boolean(node.isActive && !wasActive && !immediate);
        node.isAssister = Boolean(item.isAssister);
        if (immediate && node.ring && node.ringMat) {
          if (item.isActive) {
            node.ringMat.color.setHex(0xfbbf24);
            node.ringMat.opacity = 0.98;
            node.ring.scale.set(1.55, 1.55, 1);
          } else if (item.isAssister) {
            node.ringMat.color.setHex(0xffffff);
            node.ringMat.opacity = 0.78;
            node.ring.scale.set(1.25, 1.25, 1);
          } else {
            node.ringMat.color.setHex(0xffffff);
            node.ringMat.opacity = 0.22;
            node.ring.scale.set(1, 1, 1);
          }
        }
      }
    };

    syncSide(payload.homePlayers, match3d.homeNodes, match3d.homeKitHex, match3d.homeGkHex);
    syncSide(payload.awayPlayers, match3d.awayNodes, match3d.awayKitHex, match3d.awayGkHex);

    // 3D空間での選手コマ重なり防止（最小距離反発クランプ・2パス）
    const allVisible = [];
    for (let i = 0; i < match3d.homeNodes.length; i++) {
      if (match3d.homeNodes[i].group.visible) allVisible.push(match3d.homeNodes[i]);
    }
    for (let i = 0; i < match3d.awayNodes.length; i++) {
      if (match3d.awayNodes[i].group.visible) allVisible.push(match3d.awayNodes[i]);
    }
    const minSep = 0.58;
    const minSepSq = minSep * minSep;
    const mb = match3d.bounds;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < allVisible.length; i++) {
        const a = allVisible[i];
        for (let j = i + 1; j < allVisible.length; j++) {
          const c = allVisible[j];
          let dx = c.targetX - a.targetX;
          let dz = c.targetZ - a.targetZ;
          let dSq = dx * dx + dz * dz;
          if (dSq < minSepSq) {
            if (dSq < 0.0001) {
              dx = (j % 2 === 0 ? 1 : -1) * 0.05;
              dz = (i % 2 === 0 ? 1 : -1) * 0.05;
              dSq = dx * dx + dz * dz;
            }
            const dist = Math.sqrt(dSq);
            const push = (minSep - dist) * 0.52;
            const nx = dx / dist;
            const nz = dz / dist;
            if (!a.isGk) {
              a.targetX = Math.max(mb.minX, Math.min(mb.maxX, a.targetX - nx * push));
              a.targetZ = Math.max(mb.minZ, Math.min(mb.maxZ, a.targetZ - nz * push));
            }
            if (!c.isGk) {
              c.targetX = Math.max(mb.minX, Math.min(mb.maxX, c.targetX + nx * push));
              c.targetZ = Math.max(mb.minZ, Math.min(mb.maxZ, c.targetZ + nz * push));
            }
          }
        }
      }
    }
    if (immediate) {
      for (let i = 0; i < allVisible.length; i++) {
        const n = allVisible[i];
        n.curX = n.targetX;
        n.curZ = n.targetZ;
        n.group.position.set(n.curX, mb.y, n.curZ);
      }
    }

    if (payload.ball) {
      const b = payload.ball;
      const toW = pitchPctToWorld(b.toX, b.toY);
      // ゴール時は実測の奥ネット内側（幅内）までしっかり突き刺さらせる
      if (b.isGoal) {
        const isRightGoal = toW.x >= 0;
        const rightTarget = (typeof mb.rightNetBackX === 'number' ? mb.rightNetBackX : mb.maxX + 0.85) - 0.05;
        const leftTarget = (typeof mb.leftNetBackX === 'number' ? mb.leftNetBackX : mb.minX - 0.85) + 0.05;
        toW.x = isRightGoal ? rightTarget : leftTarget;
        const zMin = (isRightGoal ? mb.rightNetMinZ : mb.leftNetMinZ);
        const zMax = (isRightGoal ? mb.rightNetMaxZ : mb.leftNetMaxZ);
        if (typeof zMin === 'number' && typeof zMax === 'number') {
          toW.z = Math.max(zMin + 0.14, Math.min(zMax - 0.14, toW.z));
        }
      }
      match3d.ballIsGoalShot = Boolean(b.isGoal);
      match3d.ballTargetYOffset = b.isGoal ? 0.30 : (immediate ? 0.044 : 0.095);
      const fromW = (typeof b.fromX === 'number' && typeof b.fromY === 'number')
        ? pitchPctToWorld(b.fromX, b.fromY)
        : { x: match3d.ballCurX, z: match3d.ballCurZ };
      match3d.ballFromX = fromW.x;
      match3d.ballFromZ = fromW.z;
      match3d.ballToX = toW.x;
      match3d.ballToZ = toW.z;
      match3d.ballIsDribble = Boolean(b.isDribble);
      match3d.ballClearHolder = Boolean(b.isShot && !b.isGoal);
      match3d.ballArcHeight = typeof b.arcHeight === 'number' ? b.arcHeight : 0.36;
      match3d.ballDurationSec = Math.max(0.16, (Number(b.durationMs) || 560) / 1000);
      match3d.ballProgress = immediate ? 1 : 0;

      if (immediate) {
        match3d.ballCurX = toW.x;
        match3d.ballCurZ = toW.z;
        match3d.ballMesh.position.set(toW.x, match3d.bounds.y + 0.046, toW.z);
        match3d.ballShadow.position.set(toW.x, match3d.bounds.y + 0.015, toW.z);
      }

      if (b.showTrail) {
        const isHeavyTrail = Boolean(b.isGoal || b.isShot);
        updateMatchTrailRibbon(
          fromW.x,
          fromW.z,
          toW.x,
          toW.z,
          match3d.ballArcHeight,
          0.12,
          isHeavyTrail ? 0.105 : 0.055,
          b.trailColor || '#ffffff',
          b.isGoal ? 0.90 : (b.isShot ? 0.72 : 0.48)
        );
      }

      if (b.isGoal) {
        const gSide = b.scoringSide || (toW.x >= 0 ? 'home' : 'away');
        match3d.goalFocusUntilTs = performance.now() + 4600;
        match3d.goalScoringSide = gSide;
        match3d._celRefX = toW.x;
        match3d._celRefZ = toW.z;
        match3d._celScorerNode = findGoalScorerNode(gSide, null);
        if (match3d._celScorerNode) {
          match3d._celScorerX = match3d._celScorerNode.curX;
          match3d._celScorerZ = match3d._celScorerNode.curZ;
        }
        match3d._celStartTs = performance.now();
        triggerMatchGoalDioramaEffects(toW.x, toW.z, gSide);
      }
    }
    return true;
  }

  /**
   * 3D PK戦モードの配置・カメラ遷移・キック＆GKダイブアニメーション再生
   */
  function playMatchPkVisual(payload = {}) {
    if (activeMode !== 'match' || !match3d || !window.THREE) return false;
    const b = match3d.bounds;
    match3d.scriptActive = false;
    match3d.pkActive = true;
    match3d.pkPendingGoalFx = null;
    userManualOrbit = false;

    const kickSide = payload.side === 'away' ? 'away' : 'home';
    const kickerNodes = kickSide === 'home' ? match3d.homeNodes : match3d.awayNodes;
    const gkNodes = kickSide === 'home' ? match3d.awayNodes : match3d.homeNodes;

    // 右側ペナルティエリアを使用（実測ゴールライン・裏ネット・枠幅/高さ基準）
    const goalX = typeof b.rightGoalLineX === 'number' ? b.rightGoalLineX : (b.maxX + 0.05);
    const netBackX = (typeof b.rightNetBackX === 'number' ? b.rightNetBackX : (goalX + 0.65)) - 0.06;
    const netMinZ = typeof b.rightNetMinZ === 'number' ? b.rightNetMinZ : -1.05;
    const netMaxZ = typeof b.rightNetMaxZ === 'number' ? b.rightNetMaxZ : 1.05;
    const netHalfZ = Math.max(0.45, (netMaxZ - netMinZ) * 0.5);
    const netCenterZ = (netMinZ + netMaxZ) * 0.5;
    const netMaxY = typeof b.rightNetMaxY === 'number' ? b.rightNetMaxY : 0.78;
    const spotX = b.minX + (b.maxX - b.minX) * 0.865;
    const spotZ = netCenterZ;

    const playPkGlbClip = (node, clipName, loopOnce = false, speed = 1.0) => {
      if (!node || !node.isGlbPlayer || !node.mixer || !node.actions) return;
      const actObj = node.actions[clipName] || node.actions.idle;
      if (!actObj) return;
      if (node.curAction && node.curAction !== actObj) {
        node.curAction.fadeOut(0.08);
      }
      actObj.reset();
      actObj.setLoop(loopOnce ? THREE.LoopOnce : THREE.LoopRepeat, loopOnce ? 1 : Infinity);
      actObj.clampWhenFinished = loopOnce;
      actObj.setEffectiveTimeScale(speed);
      actObj.setEffectiveWeight(1.0);
      actObj.fadeIn(0.08);
      actObj.play();
      node.curClipName = clipName;
      node.curAction = actObj;
      node.mixer.update(0.001);
    };

    const kick = payload.kick || null;
    const isAnimatingKick = Boolean(kick && payload.animate);
    match3d.ballIsGoalShot = Boolean(isAnimatingKick && kick && kick.scored);
    match3d.pkKickerNode = null;

    // キッカー（index 1）をペナルティスポット後方へ、相手GK（index 0）をゴールライン中央へ
    // 他の選手はセンターサークル付近に整列させる
    const placeLineup = (nodes, isKickerTeam) => {
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        n.group.visible = true;
        n.group.rotation.set(0, 0, 0);
        if (isKickerTeam && i === 1) {
          const kx = spotX - (isAnimatingKick ? 0.24 : 0.55);
          n.curX = kx; n.curZ = spotZ;
          n.targetX = kx; n.targetZ = spotZ;
          n.yaw = Math.PI / 2;
          n.group.position.set(kx, b.y, spotZ);
          if (n.rig) n.rig.rotation.set(0, n.yaw, 0);
          if (n.ring && n.ringMat) {
            n.ringMat.color.setHex(0xf1c40f);
            n.ringMat.opacity = 0.95;
            n.ring.scale.set(1.35, 1.35, 1);
          }
          match3d.pkKickerNode = n;
          if (!isAnimatingKick) playPkGlbClip(n, 'idle_offense', false, 0.95);
        } else if (!isKickerTeam && i === 0) {
          const gx = goalX - 0.12;
          n.curX = gx; n.curZ = netCenterZ;
          n.targetX = gx; n.targetZ = netCenterZ;
          n.yaw = -Math.PI / 2;
          n.group.position.set(gx, b.y, netCenterZ);
          if (n.rig) n.rig.rotation.set(0, n.yaw, 0);
          if (n.ring && n.ringMat) {
            n.ringMat.color.setHex(0x60a5fa);
            n.ringMat.opacity = 0.85;
            n.ring.scale.set(1.25, 1.25, 1);
          }
          match3d.pkGkNode = n;
          if (!isAnimatingKick) playPkGlbClip(n, 'gk_ready', false, 1.0);
        } else {
          const idx = isKickerTeam ? i : i + 1;
          const zOff = ((idx % 5) - 2) * 0.48 + (isKickerTeam ? -0.9 : 0.9);
          const xOff = -0.5 - Math.floor(idx / 5) * 0.45;
          n.curX = xOff; n.curZ = zOff;
          n.targetX = xOff; n.targetZ = zOff;
          n.yaw = Math.PI / 2;
          n.group.position.set(xOff, b.y, zOff);
          if (n.rig) n.rig.rotation.set(0, n.yaw, 0);
          if (n.ring && n.ringMat) {
            n.ringMat.opacity = 0.22;
            n.ring.scale.set(1, 1, 1);
          }
          playPkGlbClip(n, 'idle', false, 0.92);
        }
      }
    };

    placeLineup(kickerNodes, true);
    placeLineup(gkNodes, false);

    if (!isAnimatingKick) {
      // 待機状態：スポットにボール静止、GK中央
      match3d.ballFromX = spotX;
      match3d.ballFromZ = spotZ;
      match3d.ballToX = spotX;
      match3d.ballToZ = spotZ;
      match3d.ballCurX = spotX;
      match3d.ballCurZ = spotZ;
      match3d.ballArcHeight = 0;
      match3d.ballTargetYOffset = 0.044;
      match3d.ballProgress = 1;
      match3d.ballMesh.position.set(spotX, b.y + 0.044, spotZ);
      match3d.ballShadow.position.set(spotX, b.y + 0.015, spotZ);
      match3d.trailOpacity = 0;
      match3d.trailMat.opacity = 0;
      match3d.pkDiveProgress = 1;
      return true;
    }

    // キック実行：狙いコースとGKダイブ方向を実測ゴール枠へマッピング
    // カメラはキッカー後方(-X側)から+Xのゴールを見るので、キッカーから見て左 = -Z, 右 = +Z
    const aimX = kick.aimX || 'left';
    const aimY = kick.aimY || 'bottom';
    const gkDive = kick.gkDive || (kick.outcome === 'saved' ? aimX : 'center');

    let targetZ = aimX === 'left'
      ? (netCenterZ - netHalfZ * 0.80)
      : (aimX === 'right' ? (netCenterZ + netHalfZ * 0.80) : netCenterZ);
    let targetX = netBackX;
    let targetYOff = aimY === 'top' ? (netMaxY * 0.82) : 0.14;
    let arcH = aimY === 'top' ? 0.24 : 0.08;

    if (kick.outcome === 'saved') {
      targetX = goalX - 0.16;
      targetZ = aimX === 'left'
        ? (netCenterZ - netHalfZ * 0.72)
        : (aimX === 'right' ? (netCenterZ + netHalfZ * 0.72) : netCenterZ);
      targetYOff = aimY === 'top' ? (netMaxY * 0.66) : 0.18;
    } else if (kick.outcome === 'missed') {
      if (kick.missType === 'bar') {
        targetX = goalX;
        targetYOff = netMaxY + 0.04;
        arcH = 0.28;
      } else if (kick.missType === 'post') {
        targetX = goalX;
        targetZ = aimX === 'right' ? (netMaxZ + 0.04) : (netMinZ - 0.04);
        targetYOff = netMaxY * 0.56;
      } else {
        targetX = goalX + 0.65;
        targetZ = aimX === 'right' ? (netMaxZ + 0.52) : (netMinZ - 0.52);
        targetYOff = netMaxY * 0.72;
      }
    }

    match3d.ballFromX = spotX;
    match3d.ballFromZ = spotZ;
    match3d.ballToX = targetX;
    match3d.ballToZ = targetZ;
    match3d.ballArcHeight = arcH;
    match3d.ballTargetYOffset = targetYOff;
    match3d.ballDurationSec = 0.34;
    match3d.ballProgress = 0;

    // 厚みのあるPK弾道リボン
    const tCol = kick.scored ? '#2ecc71' : (kick.outcome === 'saved' ? '#f39c12' : '#e74c3c');
    updateMatchTrailRibbon(spotX, spotZ, targetX, targetZ, arcH, targetYOff, 0.11, tCol, 0.90);

    // キッカー＆GKのGLBアクション再生（GKは-X向きなので、キッカー左=-ZがGK右=gk_dive_r、キッカー右=+ZがGK左=gk_dive_l）
    if (match3d.pkKickerNode) {
      const kLeft = match3d.pkKickerNode.preferredFoot === 'Left';
      const kClip = match3d.pkKickerNode.actions && match3d.pkKickerNode.actions[kLeft ? 'kick_power_l' : 'kick_power_r']
        ? (kLeft ? 'kick_power_l' : 'kick_power_r')
        : (kLeft ? 'kick_l' : 'kick_r');
      playPkGlbClip(match3d.pkKickerNode, kClip, true, 1.30);
    }
    if (match3d.pkGkNode) {
      const gkClip = gkDive === 'left'
        ? 'gk_dive_r'
        : (gkDive === 'right' ? 'gk_dive_l' : (aimY === 'top' ? 'gk_catch_high' : 'gk_body_block'));
      playPkGlbClip(match3d.pkGkNode, gkClip, true, 1.25);
    }

    // GKダイビング設定
    match3d.pkGkStartZ = netCenterZ;
    match3d.pkGkTargetZ = gkDive === 'left'
      ? (netCenterZ - netHalfZ * 0.64)
      : (gkDive === 'right' ? (netCenterZ + netHalfZ * 0.64) : netCenterZ);
    match3d.pkGkTargetTilt = gkDive === 'left' ? -1.12 : (gkDive === 'right' ? 1.12 : 0);
    match3d.pkDiveProgress = 0;

    if (kick.scored) {
      // ゴールエフェクト＆ネット揺れはボール到達瞬間（ballProgress >= 0.88）に発火させる
      match3d.pkPendingGoalFx = {
        x: targetX,
        z: targetZ,
        side: kick.side === 'away' ? 'away' : 'home'
      };
    }
    return true;
  }

  function tickMatch3dFrame(dt, ts) {
    if (!match3d) return;
    const b = match3d.bounds;
    const playerEase = Math.min(1, dt * 6.0);

    const isGoalCelebration = ts < match3d.goalFocusUntilTs;
    const isBallInFlight = !match3d.pkActive && !match3d.ballIsDribble && match3d.ballProgress < 0.88;
    const isShotUnheld = !match3d.pkActive && match3d.ballClearHolder;
    let activeHolderNode = null;
    let rawActiveNode = null;
    // 得点者座標キャッシュ（味方駆け寄り・寄りカメラ追従用）
    if (isGoalCelebration && match3d.goalScoringSide) {
      let scorerNode = (match3d._celScorerNode && match3d._celScorerNode.group && match3d._celScorerNode.group.visible)
        ? match3d._celScorerNode
        : null;
      if (!scorerNode) {
        scorerNode = findGoalScorerNode(match3d.goalScoringSide, match3d._celScorerInfo);
        match3d._celScorerNode = scorerNode;
      }
      if (scorerNode) {
        match3d._celScorerX = scorerNode.curX + (scorerNode._celOffX || 0);
        match3d._celScorerZ = scorerNode.curZ + (scorerNode._celOffZ || 0);
      }
      if (!match3d._celStartTs) match3d._celStartTs = ts;
      if (typeof match3d._celDirX !== 'number' || (match3d._celDirX === 0 && match3d._celDirZ === 0)) {
        const refNx = scorerNode ? scorerNode.curX : match3d.ballCurX;
        const refNz = scorerNode ? scorerNode.curZ : match3d.ballCurZ;
        const rawDx = (refNx >= 0 ? -1 : 1) * 0.72;
        const rawDz = (refNz >= 0 ? 1 : -1) * 0.69;
        const dLen = Math.hypot(rawDx, rawDz) || 1;
        match3d._celDirX = rawDx / dLen;
        match3d._celDirZ = rawDz / dLen;
      }
    } else {
      match3d._celStartTs = 0;
      match3d._celScorerNode = null;
      match3d._celScorerInfo = null;
    }
    const celElapsedSec = match3d._celStartTs ? Math.max(0, (ts - match3d._celStartTs) * 0.001) : 0;
    const CEL_STYLES = ['knee_slide', 'airplane', 'jump_open', 'fist_pump', 'thank_sky'];
    const getNodeCelStyle = (nd) => {
      const seed = `${nd.name || ''}_${nd.number || 0}_${match3d._celGoalSeq || 0}`;
      if (nd._celStyle && nd._celSeed === seed) return nd._celStyle;
      let h = 0;
      for (let k = 0; k < seed.length; k++) h = (h * 31 + seed.charCodeAt(k)) | 0;
      nd._celSeed = seed;
      nd._celStyle = CEL_STYLES[Math.abs(h) % CEL_STYLES.length];
      return nd._celStyle;
    };

    // GLBボーンの長手方向(+Y)をキャラ空間(glbRoot基準: +X=左, +Y=上, +Z=前)の目標方向へ最短円弧slerpで向けるゼロGCヘルパー
    const _aimChain = match3d._aimChain || (match3d._aimChain = []);
    const _aimQParent = match3d._aimQParent || (match3d._aimQParent = new THREE.Quaternion());
    const _aimQInv = match3d._aimQInv || (match3d._aimQInv = new THREE.Quaternion());
    const _aimQDelta = match3d._aimQDelta || (match3d._aimQDelta = new THREE.Quaternion());
    const _aimQTarget = match3d._aimQTarget || (match3d._aimQTarget = new THREE.Quaternion());
    const _aimVCur = match3d._aimVCur || (match3d._aimVCur = new THREE.Vector3());
    const _aimVTgt = match3d._aimVTgt || (match3d._aimVTgt = new THREE.Vector3());
    const _aimFallbackAxis = match3d._aimFallbackAxis || (match3d._aimFallbackAxis = new THREE.Vector3(0, 0, 1));
    const aimGlbBoneDir = (bone, rootObj, tx, ty, tz, weight = 1.0) => {
      if (!bone || !rootObj || weight <= 0.001) return;
      _aimChain.length = 0;
      let curP = bone.parent;
      while (curP && curP !== rootObj) {
        _aimChain.push(curP);
        curP = curP.parent;
      }
      _aimQParent.identity();
      for (let ci = _aimChain.length - 1; ci >= 0; ci--) {
        _aimQParent.multiply(_aimChain[ci].quaternion);
      }
      _aimVTgt.set(tx, ty, tz);
      if (_aimVTgt.lengthSq() < 1e-6) return;
      _aimVTgt.normalize();
      _aimQInv.copy(_aimQParent).invert();
      _aimVTgt.applyQuaternion(_aimQInv).normalize();
      _aimVCur.set(0, 1, 0).applyQuaternion(bone.quaternion).normalize();
      const dot = _aimVCur.dot(_aimVTgt);
      if (dot < -0.999) {
        _aimQDelta.setFromAxisAngle(_aimFallbackAxis, Math.PI);
      } else {
        _aimQDelta.setFromUnitVectors(_aimVCur, _aimVTgt);
      }
      _aimQTarget.copy(_aimQDelta).multiply(bone.quaternion).normalize();
      bone.quaternion.slerp(_aimQTarget, Math.min(1, weight));
    };

    if (!match3d.pkActive) {
      const safeDt = Math.max(0.008, dt);
      const tiltEase = Math.min(1, dt * 9.0);
      const pitchWorldW = Math.max(4.0, (b.maxX - b.minX) || 12.0);
      const worldToMeters = 105.0 / pitchWorldW;
      const isPrematchIntroNow = Boolean(match3d.prematchIntro && match3d.prematchIntro.active && !match3d.prematchIntro.awaitingStart);
      if (isPrematchIntroNow) {
        const intro = match3d.prematchIntro;
        if (!intro.startTs) intro.startTs = ts;
        const introElapsedMs = Math.max(0, ts - intro.startTs);
        if (!intro.playersInitialized) setupPrematchEntranceChoreography(intro);
        updatePrematchPlayerChoreography(intro, introElapsedMs, false);
      }
      let curHolderNode = null;
      if (!isShotUnheld && (!isBallInFlight || isGoalCelebration)) {
        for (let hi = 0; hi < match3d.homeNodes.length; hi++) {
          const hn = match3d.homeNodes[hi];
          if (hn && hn.group && hn.group.visible && hn.isActive) { curHolderNode = hn; break; }
        }
        if (!curHolderNode) {
          for (let ai = 0; ai < match3d.awayNodes.length; ai++) {
            const an = match3d.awayNodes[ai];
            if (an && an.group && an.group.visible && an.isActive) { curHolderNode = an; break; }
          }
        }
      }
      const updateList = (nodes) => {
        for (let i = 0; i < nodes.length; i++) {
          const n = nodes[i];
          if (!n.group.visible) continue;
          let stepX = 0;
          let stepZ = 0;
          let speed = 0;

          if (match3d.scriptActive) {
            // 台本再生モード：座標は再生機が直接供給、ここではフェイク物理の傾き・弾みのみ算出
            stepX = (n.vx || 0) * safeDt;
            stepZ = (n.vz || 0) * safeDt;
            speed = Math.hypot(n.vx || 0, n.vz || 0);
          } else if (isPrematchIntroNow && n._introDirectPos) {
            // 試合前入場・整列フェーズ：決定的ウェイポイント移動（バネ跳ね返りによる逆向き反転ゼロ）
            stepX = (n.vx || 0) * safeDt;
            stepZ = (n.vz || 0) * safeDt;
            speed = Math.hypot(n.vx || 0, n.vz || 0);
          } else {
            const prevX = n.curX;
            const prevZ = n.curZ;
            // 通常アンビエントモード（試合前散開時はゆったりジョグ速度＆過減衰で跳ね返りゼロ）
            let stiffness = isPrematchIntroNow ? 5.5 : 12.0;
            let maxSpeed = isPrematchIntroNow ? 1.45 : 3.2;
            if (!isPrematchIntroNow) {
              if (n.isActive) { stiffness = 16.0; maxSpeed = 4.0; }
              else if (n.isGk || n.role === 'GK') { stiffness = 8.0; maxSpeed = 2.2; }
              else if (n.role === 'CB') { stiffness = 10.0; maxSpeed = 2.8; }
              else if (n.role === 'WG' || n.role === 'CF' || n.role === 'AM') { stiffness = 14.0; maxSpeed = 3.6; }
            }
            const damping = Math.max(0.0, 1.0 - safeDt * (isPrematchIntroNow ? 7.8 : 6.5));
            const ax = (n.targetX - n.curX) * stiffness;
            const az = (n.targetZ - n.curZ) * stiffness;
            n.vx = (n.vx || 0) * damping + ax * safeDt;
            n.vz = (n.vz || 0) * damping + az * safeDt;
            const vMag = Math.hypot(n.vx, n.vz);
            if (vMag > maxSpeed) {
              const vScale = maxSpeed / vMag;
              n.vx *= vScale;
              n.vz *= vScale;
            }
            n.curX += n.vx * safeDt;
            n.curZ += n.vz * safeDt;
            stepX = n.curX - prevX;
            stepZ = n.curZ - prevZ;
            speed = Math.hypot(stepX, stepZ) / safeDt;
          }

          if (n.isActive) rawActiveNode = n;
          const showAsHolder = n.isActive && !isShotUnheld && (!isBallInFlight || isGoalCelebration);
          const nextRingMode = showAsHolder ? 'holder' : (n.isAssister ? 'assister' : 'idle');
          if (n.ring && n.ringMat && n._ringMode !== nextRingMode) {
            n._ringMode = nextRingMode;
            if (nextRingMode === 'holder') {
              n.ringMat.color.setHex(0xfbbf24);
              n.ringMat.opacity = 0.98;
              n.ring.scale.set(1.55, 1.55, 1);
            } else if (nextRingMode === 'assister') {
              n.ringMat.color.setHex(0xffffff);
              n.ringMat.opacity = 0.72;
              n.ring.scale.set(1.22, 1.22, 1);
            } else {
              n.ringMat.color.setHex(0xffffff);
              n.ringMat.opacity = 0.20;
              n.ring.scale.set(1, 1, 1);
            }
          }
          if (showAsHolder && n.pendingReceivePulse && match3d.receivePulseMesh && match3d.receivePulseMat) {
            n.pendingReceivePulse = false;
            match3d.receivePulseMesh.position.set(n.curX, b.y + 0.025, n.curZ);
            match3d.receivePulseMesh.scale.set(1, 1, 1);
            match3d.receivePulseMat.color.set(parseSafeColor(n.side === 'home' ? match3d.homeKitHex : match3d.awayKitHex, '#f1c40f'));
            match3d.receivePulseMat.opacity = 0.80;
            match3d.receivePulseMesh.visible = true;
            match3d.receivePulseProgress = 0;
          }

          // 人型フィギュアの向き（Yaw）＋前傾チルト＋腕・脚・足首・骨盤・伸縮・頭セカンダリ揺れ
          let targetPitch = 0;
          let targetRoll = 0;
          let hopY = 0;
          let targetLatOff = 0;
          let targetSquashY = 1.0;
          let targetPelvisYaw = 0;
          let targetLeftLeg = 0;
          let targetRightLeg = 0;
          let targetLeftLegZ = 0;
          let targetRightLegZ = 0;
          let targetLeftKnee = 0;
          let targetRightKnee = 0;
          let targetLeftAnkle = 0;
          let targetRightAnkle = 0;
          let targetLeftArm = 0;
          let targetRightArm = 0;
          let targetLeftArmZ = 0.14;
          let targetRightArmZ = -0.14;
          let targetTorsoYaw = 0;
          let targetTorsoPitch = 0;
          let targetTorsoRoll = 0;
          let targetLeftElbow = -0.22;
          let targetRightElbow = -0.22;
          let targetHeadYaw = 0;
          let targetHeadPitch = 0;
          let targetHeadRoll = 0;
          let overrideHeadGaze = false;

          const rawAct = match3d.scriptActive ? (n.scriptAct || 'idle') : 'jog';
          const isLocomotionRaw = (rawAct === 'idle' || rawAct === 'jog' || rawAct === 'run' || rawAct === 'sprint' || rawAct === 'dribble' || rawAct === 'cut_in');
          const hasPreKick = Boolean(match3d.scriptActive && n.preKickAct && (n.preKickAlpha || 0) > 0.02 && (isLocomotionRaw || rawAct === 'trap'));
          let act = hasPreKick ? '__pre_kick__' : rawAct;
          const isSpecialActName = (a) => Boolean(a && a !== 'idle' && a !== 'jog' && a !== 'run' && a !== 'sprint' && a !== 'dribble' && a !== 'cut_in');

          // 3D側アクション完結ロック：0.2秒刻み切替でシュート／ヘディング／ダイブ等の振り抜きが途中打ち切りになるのを防ぐ
          const getActMinLockDur = (a) => {
            if (a === 'acrobatic_volley' || a === 'volley') return 0.56;
            if (a === 'low_punt') return 0.62;
            if (a === 'power_long' || a === 'long_kick' || a === 'curve_kick' || a === 'pinpoint_cross') return 0.50;
            if (a === 'header') return 0.52;
            if (a === 'kick' || a === 'chip' || a === 'through_pass') return 0.38;
            if (a === 'one_touch') return 0.28;
            if (a === 'trap') return 0.44;
            if (a === 'slide_tackle') return 0.78;
            if (a === 'block_lunge') return 0.52;
            if (a === 'intercept_stretch') return 0.38;
            if (a === 'dive_l' || a === 'dive_r' || a === 'dive' || a === 'jump_save') return 0.80;
            if (a === 'gk_1v1_spread') return 0.66;
            if (a === 'throw') return 0.44;
            if (a === 'double_touch') return 0.44;
            if (a === 'scissors') return 0.50;
            return 0;
          };
          if (isGoalCelebration) {
            n._actLockName = null;
            n._actLockRem = 0;
          } else if ((n._actLockRem || 0) > 0 && n._actLockName) {
            n._actLockRem = Math.max(0, n._actLockRem - safeDt);
            if (isLocomotionRaw && !hasPreKick && n._actLockRem > 0) {
              act = n._actLockName;
            } else if (!isLocomotionRaw && act !== n._actLockName) {
              n._actLockName = null;
              n._actLockRem = 0;
            } else if (n._actLockRem <= 0) {
              n._actLockName = null;
            }
          }

          if (n._lastAct !== act) {
            const prevAct = n._lastAct;
            n._hadPreKick = (prevAct === '__pre_kick__');
            if ((prevAct === 'dive_l' || prevAct === 'dive_r' || prevAct === 'dive') && act !== 'dive_l' && act !== 'dive_r' && act !== 'dive') {
              n._diveRecoverSec = 0.38;
            }
            const prevSpec = isSpecialActName(prevAct), nextSpec = isSpecialActName(act);
            if (nextSpec) { n._actBlendKind = 'attack'; n._actBlendTimer = 0.12; }
            else if (prevSpec) { n._actBlendKind = 'release'; n._actBlendTimer = 0.24; }
            else { n._actBlendKind = 'normal'; n._actBlendTimer = 0; }
            const lockDur = getActMinLockDur(act);
            if (lockDur > 0 && !isGoalCelebration) {
              n._actLockName = act;
              n._actLockRem = lockDur;
            } else {
              n._actLockName = null;
              n._actLockRem = 0;
            }
            n._lastAct = act;
            n._kickElapsed = 0;
            n._diveElapsed = 0;
            if (act === 'dive_l' || act === 'dive_r' || act === 'dive') {
              const lrd0 = Math.cos(n.yaw || 0) * (match3d.ballCurX - n.curX) - Math.sin(n.yaw || 0) * (match3d.ballCurZ - n.curZ);
              n._diveLockedDir = Math.abs(lrd0) > 0.04 ? (lrd0 > 0 ? -1 : 1) : (act === 'dive_l' ? 1 : -1);
              n._diveGlbLeft = Math.abs(lrd0) > 0.04 ? (lrd0 > 0) : (act === 'dive_l');
              n._diveDir = n._diveLockedDir;
            }
            if (n.preferredFoot === 'Left') {
              n._kickUseLeftFoot = true;
            } else if (n.preferredFoot === 'Both') {
              const nearXEdge = Math.abs(n.curX) > ((b.maxX - b.minX) * 0.42);
              const nearZEdge = Math.abs(n.curZ) > ((b.maxZ - b.minZ) * 0.40);
              if (Math.abs(match3d.scriptBallSpin || 0) > 0.25) {
                // 実際のカーブ回転符号に蹴り足を完全一致（spin>0=左足、spin<0=右足）
                n._kickUseLeftFoot = (match3d.scriptBallSpin > 0);
              } else if (nearXEdge && nearZEdge) {
                // コーナー助走〜事前タメ中はインスイング側の足へ一致（右ゴール下＆左ゴール上=左足）
                n._kickUseLeftFoot = (n.curX >= 0) ? (n.curZ > 0) : (n.curZ < 0);
              } else {
                const bxRel = match3d.ballCurX - n.curX;
                const bzRel = match3d.ballCurZ - n.curZ;
                const localLeft = Math.cos(n.yaw || 0) * bxRel - Math.sin(n.yaw || 0) * bzRel;
                n._kickUseLeftFoot = Math.abs(localLeft) > 0.02 ? (localLeft > 0) : (((Number(n.number) || i) % 2) === 1);
              }
            } else {
              n._kickUseLeftFoot = false;
            }
          }
          const kickIsLeftFoot = Boolean(n._kickUseLeftFoot);

          // 向き：蹴り・ヘディング・ボレー・スローイン時は必ず蹴り先／ボール方向を向き、後ろ向きキックを防ぐ
          const isDirectionalAction = (
            act === '__pre_kick__' || act === 'trap'
            || act === 'kick' || act === 'long_kick' || act === 'curve_kick' || act === 'header' || act === 'volley' || act === 'chip'
            || act === 'acrobatic_volley' || act === 'power_long' || act === 'one_touch'
            || act === 'through_pass' || act === 'pinpoint_cross' || act === 'low_punt'
            || act === 'block_lunge' || act === 'intercept_stretch' || act === 'gk_1v1_spread'
            || act === 'throw' || act === 'throw_hold'
          );
          // 実世界換算速度(m/s)と急減速・守備ジョッキー判定
          const speedMps = speed * worldToMeters;
          const prevSpdMps = typeof n._prevSpeedMps === 'number' ? n._prevSpeedMps : speedMps;
          const rawDecel = Math.max(0, (prevSpdMps - speedMps) / Math.max(0.016, safeDt));
          n._brakeSmooth = (n._brakeSmooth || 0) + (Math.min(1, Math.max(0, (rawDecel - 5.5) / 14.0)) - (n._brakeSmooth || 0)) * Math.min(1, safeDt * 12.0);
          n._prevSpeedMps = speedMps;
          const toHolderX = curHolderNode ? (curHolderNode.curX - n.curX) : 0;
          const toHolderZ = curHolderNode ? (curHolderNode.curZ - n.curZ) : 0;
          const distToHolderM = curHolderNode ? (Math.hypot(toHolderX, toHolderZ) * worldToMeters) : 999;
          const isDefJockey = Boolean(
            !isPrematchIntroNow && !n.isGk && !showAsHolder && !isGoalCelebration && !isDirectionalAction
            && act !== 'slide_tackle' && act !== 'block_lunge' && act !== 'intercept_stretch'
            && act !== 'feint' && act !== 'double_touch' && act !== 'scissors' && act !== 'cut_in' && act !== 'miss_react'
            && curHolderNode && curHolderNode.side !== n.side
            && distToHolderM > 0.9 && distToHolderM < 7.2 && speedMps < 5.8
          );

          const gkToBallX = match3d.ballCurX - n.curX;
          const gkToBallZ = match3d.ballCurZ - n.curZ;
          const gkBallDistW = Math.hypot(gkToBallX, gkToBallZ);
          const gkUpfieldYaw = (n.curX < 0) ? (Math.PI / 2) : (-Math.PI / 2);
          const isGkSaveFreeze = Boolean(
            !isPrematchIntroNow && n.isGk && (
              act === 'dive_l' || act === 'dive_r' || act === 'dive'
              || act === 'jump_save' || act === 'gk_1v1_spread'
              || (n._diveRecoverSec > 0)
            )
          );
          const isGkDistributeAction = Boolean(
            !isPrematchIntroNow && n.isGk && isDirectionalAction && act !== 'trap' && act !== 'gk_1v1_spread'
          );
          const isGkCatchHold = Boolean(
            !isPrematchIntroNow && n.isGk && !isGoalCelebration && !isGkSaveFreeze && !isGkDistributeAction
            && (showAsHolder || act === 'trap')
          );
          const isGkFaceBall = Boolean(
            !isPrematchIntroNow && n.isGk && !showAsHolder && !isGoalCelebration && !isDirectionalAction && !isGkSaveFreeze
            && (speedMps < 6.8 || (gkBallDistW * worldToMeters) < 30.0)
          );

          let desiredYaw = typeof n.yaw === 'number' ? n.yaw : gkUpfieldYaw;
          let snapYaw = false;
          if (isGkSaveFreeze) {
            // ダイブ・ジャンプセーブ・1対1ブロック・起き上がり中は体軸を固定（手元ボール追従による足軸1回転を完全防止）
            desiredYaw = typeof n.yaw === 'number' ? n.yaw : gkUpfieldYaw;
          } else if (isGkCatchHold) {
            // GKキャッチ・保持中は自分の手元ボールを追いかけず、落ち着いた速度でピッチ前方へ向き直す
            if (act === 'trap') {
              let backDiff = gkUpfieldYaw - desiredYaw;
              while (backDiff > Math.PI) backDiff -= Math.PI * 2;
              while (backDiff < -Math.PI) backDiff += Math.PI * 2;
              if (Math.abs(backDiff) > Math.PI * 0.52) {
                desiredYaw = gkUpfieldYaw;
              }
            } else if (speed > 0.28 && ((n.curX < 0 ? stepX : -stepX) > 0.01)) {
              desiredYaw = Math.atan2(stepX, stepZ);
            } else {
              desiredYaw = gkUpfieldYaw;
            }
          } else if (isDirectionalAction && typeof n.faceX === 'number' && typeof n.faceZ === 'number' && Math.hypot(n.faceX, n.faceZ) > 0.001) {
            desiredYaw = Math.atan2(n.faceX, n.faceZ);
            snapYaw = true;
          } else if (isDirectionalAction) {
            if (n.isGk) {
              desiredYaw = gkUpfieldYaw;
            } else if (gkBallDistW > 0.06) {
              desiredYaw = Math.atan2(gkToBallX, gkToBallZ);
              snapYaw = true;
            }
          } else if (isGkFaceBall) {
            // GKは後退・横移動中もボールへ正対しつつ、至近通過時の背面反転（180〜360度回転）を防ぐ
            if (gkBallDistW > 0.22) {
              const rawBallYaw = Math.atan2(gkToBallX, gkToBallZ);
              let relUp = rawBallYaw - gkUpfieldYaw;
              while (relUp > Math.PI) relUp -= Math.PI * 2;
              while (relUp < -Math.PI) relUp += Math.PI * 2;
              const maxAng = gkBallDistW < 0.75 ? (Math.PI * 0.52) : (Math.PI * 0.68);
              const clampedRel = Math.max(-maxAng, Math.min(maxAng, relUp));
              desiredYaw = gkUpfieldYaw + clampedRel;
            }
          } else if (isDefJockey) {
            // 守備ジョッキー中はボール保持者へ正対し続ける
            desiredYaw = Math.atan2(toHolderX, toHolderZ);
          } else if (isPrematchIntroNow && typeof n._prematchForcedYaw === 'number') {
            desiredYaw = n._prematchForcedYaw;
          } else if (speed > 0.14) {
            desiredYaw = Math.atan2(stepX, stepZ);
          } else if (typeof n._prematchFaceYaw === 'number') {
            desiredYaw = n._prematchFaceYaw;
          } else {
            if (!n.isGk && gkBallDistW > 0.2) {
              desiredYaw = Math.atan2(gkToBallX, gkToBallZ);
            }
          }
          let yawDiff = desiredYaw - (typeof n.yaw === 'number' ? n.yaw : 0);
          while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
          while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
          n._yawDiff = yawDiff;
          const yawSpeed = isGkSaveFreeze ? 0 : (isGkCatchHold ? 6.0 : (snapYaw ? 28.0 : (isGkFaceBall ? 14.0 : 10.5)));
          n.yaw = (typeof n.yaw === 'number' ? n.yaw : 0) + yawDiff * Math.min(1, safeDt * yawSpeed);
          const isGoalSide = Boolean(isGoalCelebration && match3d.goalScoringSide === n.side);
          const curWX = n.curX + (n._celOffX || 0);
          const curWZ = n.curZ + (n._celOffZ || 0);
          const distToScorer = (isGoalSide && typeof match3d._celScorerX === 'number')
            ? Math.hypot(curWX - match3d._celScorerX, curWZ - match3d._celScorerZ)
            : Math.hypot(curWX - match3d.ballCurX, curWZ - match3d.ballCurZ);
          const isPrimaryScorer = (isGoalSide && (
            (match3d._celScorerNode && n === match3d._celScorerNode)
            || (!match3d._celScorerNode && n.isActive)
          )) || (act === 'celebrate' && n.isActive);
          const isTeammateCelebrate = !isPrimaryScorer && (
            act === 'celebrate'
            || (isGoalSide && !n.isGk && distToScorer < 9.0)
          );
          const isCelebrating = isPrimaryScorer || isTeammateCelebrate;
          const isConcedingReaction = isGoalCelebration && match3d.goalScoringSide
            && n.side !== match3d.goalScoringSide
            && act !== 'dive' && act !== 'dive_l' && act !== 'dive_r' && act !== 'jump_save' && act !== 'gk_1v1_spread'
            && (n.isGk || Math.hypot(curWX - match3d.ballCurX, curWZ - match3d.ballCurZ) < 6.8);

          // セレブレーション専用オフセット更新（短い駆け出し後にしっかり立ち止まって歓喜モーションへ移行）
          let celMoveSpeed = 0;
          let celMoveDx = 0;
          let celMoveDz = 0;
          if (!isGoalCelebration) {
            n._prevCelWX = n.curX;
            n._prevCelWZ = n.curZ;
            if (n._celOffX || n._celOffZ) {
              const decay = Math.max(0, 1 - safeDt * 5.0);
              n._celOffX = (n._celOffX || 0) * decay;
              n._celOffZ = (n._celOffZ || 0) * decay;
              if (Math.abs(n._celOffX) < 0.005) n._celOffX = 0;
              if (Math.abs(n._celOffZ) < 0.005) n._celOffZ = 0;
            }
          } else if (isPrimaryScorer) {
            const style = getNodeCelStyle(n);
            const cDx = match3d._celDirX || 0;
            const cDz = match3d._celDirZ || 1;
            let desiredOffX = 0;
            let desiredOffZ = 0;
            if (style === 'knee_slide') {
              const tRun = Math.min(1, celElapsedSec / 0.42);
              const tSlide = Math.max(0, Math.min(1, (celElapsedSec - 0.42) / 1.32));
              const slideEase = 1 - Math.pow(1 - tSlide, 2.3);
              const dist = tRun * 0.46 + slideEase * 1.18;
              desiredOffX = cDx * dist;
              desiredOffZ = cDz * dist;
            } else if (style === 'airplane') {
              // 1.70秒かけて翼を広げて優雅に曲線滑空し、その後減速停止して歓喜
              const airT = Math.min(1, celElapsedSec / 1.70);
              const airEase = 1 - Math.pow(1 - airT, 1.85);
              const dist = airEase * 1.65;
              const curve = Math.sin(airT * Math.PI) * 0.44;
              desiredOffX = cDx * dist - cDz * curve;
              desiredOffZ = cDz * dist + cDx * curve;
            } else if (style === 'jump_open') {
              // 0.45秒短く助走→ジャンプして着地ドスン！で止まる
              const jt = Math.min(1, celElapsedSec / 0.85);
              const dist = (1 - Math.pow(1 - jt, 2.2)) * 0.68;
              desiredOffX = cDx * dist;
              desiredOffZ = cDz * dist;
            } else if (style === 'fist_pump') {
              const ft = Math.min(1, celElapsedSec / 0.55);
              const dist = (1 - Math.pow(1 - ft, 2.2)) * 0.48;
              desiredOffX = cDx * dist;
              desiredOffZ = cDz * dist;
            } else {
              const tt = Math.min(1, celElapsedSec / 0.45);
              const dist = (1 - Math.pow(1 - tt, 2.2)) * 0.34;
              desiredOffX = cDx * dist;
              desiredOffZ = cDz * dist;
            }
            const clampedX = Math.max(b.minX + 0.55, Math.min(b.maxX - 0.55, n.curX + desiredOffX));
            const clampedZ = Math.max(b.minZ + 0.55, Math.min(b.maxZ - 0.55, n.curZ + desiredOffZ));
            const nextOffX = clampedX - n.curX;
            const nextOffZ = clampedZ - n.curZ;
            celMoveDx = nextOffX - (n._celOffX || 0);
            celMoveDz = nextOffZ - (n._celOffZ || 0);
            n._celOffX = nextOffX;
            n._celOffZ = nextOffZ;
          } else if (isTeammateCelebrate && typeof match3d._celScorerX === 'number') {
            // 味方：得点者の周りへ駆け寄り、到着後（または1.45秒経過後）はピタッと止まって一緒に歓喜する
            const ringAng = (i * 1.73) % (Math.PI * 2);
            const ringRad = 0.78 + (i % 3) * 0.22;
            const goalX = Math.max(b.minX + 0.55, Math.min(b.maxX - 0.55, match3d._celScorerX + Math.cos(ringAng) * ringRad));
            const goalZ = Math.max(b.minZ + 0.55, Math.min(b.maxZ - 0.55, match3d._celScorerZ + Math.sin(ringAng) * ringRad));
            const toX = goalX - curWX;
            const toZ = goalZ - curWZ;
            const dist = Math.hypot(toX, toZ);
            if (dist > 0.18 && celElapsedSec < 1.55) {
              const runSpd = Math.min(dist / safeDt, 2.25);
              celMoveDx = (toX / dist) * runSpd * safeDt;
              celMoveDz = (toZ / dist) * runSpd * safeDt;
              n._celOffX = (n._celOffX || 0) + celMoveDx;
              n._celOffZ = (n._celOffZ || 0) + celMoveDz;
            } else if (dist > 0.05) {
              // 停止後は得点者の方を向いてガッツポーズ
              const faceScYaw = Math.atan2(match3d._celScorerX - curWX, match3d._celScorerZ - curWZ);
              let fyDiff = faceScYaw - n.yaw;
              while (fyDiff > Math.PI) fyDiff -= Math.PI * 2;
              while (fyDiff < -Math.PI) fyDiff += Math.PI * 2;
              n.yaw += fyDiff * Math.min(1, safeDt * 8.0);
            }
          }
          // ホールド中に凍結した古い n.vx/n.vz に引きずられないよう、実際の1フレーム描画座標変位からセレブレーション速度を算出
          if (isGoalCelebration) {
            const newCelWX = n.curX + (n._celOffX || 0);
            const newCelWZ = n.curZ + (n._celOffZ || 0);
            const prevCelWX = typeof n._prevCelWX === 'number' ? n._prevCelWX : newCelWX;
            const prevCelWZ = typeof n._prevCelWZ === 'number' ? n._prevCelWZ : newCelWZ;
            const realDx = newCelWX - prevCelWX;
            const realDz = newCelWZ - prevCelWZ;
            const realSpdW = Math.hypot(realDx, realDz) / safeDt;
            celMoveSpeed = realSpdW;
            if (realSpdW > 0.18) {
              celMoveDx = realDx;
              celMoveDz = realDz;
            }
            n._prevCelWX = newCelWX;
            n._prevCelWZ = newCelWZ;
          }
          if (celMoveSpeed > 0.18) {
            const celYaw = Math.atan2(celMoveDx, celMoveDz);
            let cyDiff = celYaw - n.yaw;
            while (cyDiff > Math.PI) cyDiff -= Math.PI * 2;
            while (cyDiff < -Math.PI) cyDiff += Math.PI * 2;
            n.yaw += cyDiff * Math.min(1, safeDt * 11.0);
          }

          // 座標系メモ: 正面+Z / 上+Y のため、leftLeg・leftArm(-X) = キャラ自身の右半身、rightLeg・rightArm(+X) = キャラ自身の左半身
          // そのため右利き(isL=false)の蹴り足は leftLeg(-X)・軸足は rightLeg(+X)・軸足側傾きは roll < 0
          const applyKickRig = (isL, kickLegX, kickKnee, kickInwardZ, plantLegX, plantKnee, kickArmX, kickArmOutZ, plantArmX, plantArmOutZ, leanToPlant, twistToKick, kickAnkle = 0.45) => {
            if (!isL) {
              // キャラ自身の右足(-X = leftLeg)で蹴り、左足(+X = rightLeg)を軸足にする
              targetLeftLeg = kickLegX;
              targetLeftKnee = kickKnee;
              targetLeftLegZ = kickInwardZ;
              targetLeftAnkle = kickAnkle;
              targetRightLeg = plantLegX;
              targetRightKnee = plantKnee;
              targetRightAnkle = -0.14;
              targetRoll = -leanToPlant;
              targetTorsoYaw = twistToKick;
              targetPelvisYaw = twistToKick * 0.38;
              targetLeftArm = kickArmX;
              targetLeftArmZ = -kickArmOutZ;
              targetRightArm = plantArmX;
              targetRightArmZ = plantArmOutZ;
            } else {
              // キャラ自身の左足(+X = rightLeg)で蹴り、右足(-X = leftLeg)を軸足にする
              targetRightLeg = kickLegX;
              targetRightKnee = kickKnee;
              targetRightLegZ = -kickInwardZ;
              targetRightAnkle = kickAnkle;
              targetLeftLeg = plantLegX;
              targetLeftKnee = plantKnee;
              targetLeftAnkle = -0.14;
              targetRoll = leanToPlant;
              targetTorsoYaw = -twistToKick;
              targetPelvisYaw = -twistToKick * 0.38;
              targetRightArm = kickArmX;
              targetRightArmZ = kickArmOutZ;
              targetLeftArm = plantArmX;
              targetLeftArmZ = -plantArmOutZ;
            }
          };
          // 誇張されたメリハリ蹴りカーブ（深いバックスイングのタメ → 鋭い振り抜き＆インステップ伸ばし → 優雅な着地復帰）
          const evalKickArc = (p, windupPeak, strikePeak, preKicked) => {
            const wBoost = windupPeak * 1.18;
            const sBoost = Math.min(1.66, strikePeak * 1.24);
            const st = preKicked ? 0.05 : 0.24;
            const pk = preKicked ? 0.38 : 0.54;
            if (p < st) {
              const u = p / Math.max(0.01, st);
              const easeIn = u * u;
              return { sw: -wBoost * easeIn, knee: 0.38 + 0.96 * easeIn, ankle: 0.22 * easeIn, follow: 0, squash: 1.0 - 0.08 * easeIn };
            }
            if (p < pk) {
              const u = (p - st) / Math.max(0.01, pk - st);
              const e = 1 - Math.pow(1 - u, 2.5);
              const sw = -wBoost + (wBoost + sBoost) * e;
              const knee = u < 0.34 ? (1.28 * (1 - u / 0.34) + 0.12 * (u / 0.34)) : (0.12 + 0.14 * ((u - 0.34) / 0.66));
              const ankle = 0.22 + 0.42 * Math.sin(Math.min(1, u * 1.25) * Math.PI * 0.5);
              const squash = 1.0 + 0.09 * Math.sin(u * Math.PI);
              return { sw, knee, ankle, follow: e, squash };
            }
            const u = (p - pk) / Math.max(0.01, 1 - pk);
            const drop = u * u * (3 - 2 * u);
            const sw = sBoost * (1 - drop * 0.82);
            const knee = 0.24 + Math.sin(u * Math.PI) * 0.48;
            const ankle = 0.56 * (1 - drop);
            const squash = 1.0 - 0.05 * Math.sin(u * Math.PI);
            return { sw, knee, ankle, follow: Math.max(0, 1 - drop * 0.88), squash };
          };

          if (n.isGlbPlayer) {
            // GLB選手はプロシージャル四肢ターゲット計算（約800行）をバイパスし、必要な経過タイマー・バンク・最寄りDFのみ軽量更新
            if (act === 'dive_l' || act === 'dive_r' || act === 'dive') {
              n._kickElapsed = 0;
              n._diveElapsed = (n._diveElapsed || 0) + safeDt;
              overrideHeadGaze = true;
            } else if (isSpecialActName(act) && act !== '__pre_kick__' && act !== 'throw_hold') {
              n._kickElapsed = (n._kickElapsed || 0) + safeDt;
              if (act === 'header' || act === 'miss_react' || act === 'slide_tackle' || act === 'block_lunge') {
                overrideHeadGaze = true;
              }
            } else {
              n._kickElapsed = 0;
              if (n._diveRecoverSec > 0) n._diveRecoverSec = Math.max(0, n._diveRecoverSec - safeDt);
              if (isConcedingReaction) overrideHeadGaze = true;
            }
            if ((n._dribTouchTimer || 0) > 0) n._dribTouchTimer = Math.max(0, n._dribTouchTimer - safeDt);
            if (showAsHolder && !n.isGk) {
              const oppNodesH = n.side === 'home' ? match3d.awayNodes : match3d.homeNodes;
              let nearOppH = null, nearD2H = 999;
              for (let oi = 0; oi < oppNodesH.length; oi++) {
                const op = oppNodesH[oi];
                if (!op || !op.group || !op.group.visible) continue;
                const d2 = (op.curX - n.curX) * (op.curX - n.curX) + (op.curZ - n.curZ) * (op.curZ - n.curZ);
                if (d2 < nearD2H) { nearD2H = d2; nearOppH = op; }
              }
              const nearDistW = nearOppH ? Math.sqrt(nearD2H) : 99;
              const nearDistM = nearDistW * worldToMeters;
              n._nearOppDistM = nearDistM;
              if (nearOppH && nearDistW > 0.001) {
                const odx = (nearOppH.curX - n.curX) / nearDistW;
                const odz = (nearOppH.curZ - n.curZ) / nearDistW;
                n._nearOppDirX = odx;
                n._nearOppDirZ = odz;
                n._nearOppRelLeft = Math.cos(n.yaw || 0) * odx - Math.sin(n.yaw || 0) * odz;
                n._nearOppRelFwd = Math.sin(n.yaw || 0) * odx + Math.cos(n.yaw || 0) * odz;
                n._shieldW = Math.max(0, Math.min(1, (2.85 - nearDistM) / 1.45));
              } else {
                n._nearOppDirX = 0; n._nearOppDirZ = 0; n._nearOppRelLeft = 0; n._nearOppRelFwd = 0; n._shieldW = 0;
              }
            } else if (!n.isGk) {
              n._nearOppDistM = 99; n._shieldW = 0;
            }
            targetRoll = Math.max(-0.24, Math.min(0.24, yawDiff * Math.min(1.0, speedMps / 5.5) * 0.42));
            if (speedMps > 0.2) n.walkPhase += Math.min(1.0, safeDt * (4.5 + speedMps * 1.4));
          } else if (act === '__pre_kick__') {
            const pk = n.preKickAct || 'kick';
            const w = Math.min(1, Math.max(0.18, n.preKickAlpha || 0.5));
            const isL = kickIsLeftFoot;
            if (pk === 'header') {
              // 接触直前フレームで踏み切りから大きく跳び上がり、胸と大きな頭を後ろへ強く反らして待つ
              const wantBallH = Math.max(0.24, Number(match3d.scriptBallHeight) || 0.40);
              const dynPeak = Math.max(0.10, Math.min(0.26, (wantBallH + 0.052) - 0.418));
              n._headerPeakHop = dynPeak;
              const preArc = Math.sin(Math.min(1, w) * Math.PI * 0.5);
              targetPitch = -0.18 * w; targetTorsoPitch = -0.46 * w; targetHeadPitch = -0.44 * w; overrideHeadGaze = true;
              targetLeftLeg = -0.36 * preArc; targetRightLeg = 0.34 * preArc; targetLeftKnee = 0.82 * preArc; targetRightKnee = 0.72 * preArc;
              targetLeftAnkle = 0.38 * preArc; targetRightAnkle = 0.38 * preArc;
              targetLeftArm = 0.36 * w; targetRightArm = 0.36 * w; targetLeftArmZ = -1.16 * preArc - 0.16; targetRightArmZ = 1.16 * preArc + 0.16;
              targetLeftElbow = -0.94; targetRightElbow = -0.94;
              targetSquashY = w < 0.28 ? (1.0 - 0.12 * (1 - w / 0.28)) : (1.0 + 0.10 * preArc);
              hopY = dynPeak * (0.22 + 0.78 * preArc);
            } else if (pk === 'volley' || pk === 'acrobatic_volley') {
              const isAcro = pk === 'acrobatic_volley';
              targetPitch = (isAcro ? -0.18 : 0.05) * w;
              applyKickRig(isL, 0.76 * w, 1.05 * w, -0.06 * w, -0.22 * w, 0.48 * w, -0.45 * w, 0.55 * w, 0.58 * w, 0.88 * w, (isAcro ? 0.52 : 0.28) * w, -0.34 * w);
              targetLeftElbow = -0.82; targetRightElbow = -0.82; hopY = (isAcro ? 0.12 : 0.06) * w;
            } else {
              const isHeavy = (pk === 'power_long' || pk === 'long_kick' || pk === 'pinpoint_cross' || pk === 'curve_kick' || pk === 'low_punt');
              const backAmt = (pk === 'one_touch' ? 0.36 : (isHeavy ? 0.86 : 0.64)) * w;
              targetPitch = 0.08 * w; targetTorsoPitch = 0.10 * w;
              applyKickRig(
                isL,
                backAmt, (isHeavy ? 1.08 : 0.84) * w, 0,
                -0.26 * w, 0.36 * w,
                -0.44 * w, 0.38 * w,
                0.56 * w, (isHeavy ? 0.84 : 0.62) * w,
                (isHeavy ? 0.20 : 0.10) * w,
                (isHeavy ? -0.38 : -0.26) * w
              );
              targetLeftElbow = -0.86; targetRightElbow = -0.86; hopY = -0.018 * w;
            }
          } else if (act === 'trap') {
            const trP = Math.min(1, (n._kickElapsed || 0) / 0.28);
            n._kickElapsed = (n._kickElapsed || 0) + safeDt;
            const isL = kickIsLeftFoot, cushion = Math.sin(trP * Math.PI);
            targetPitch = 0.10 * cushion; targetTorsoPitch = 0.12 * cushion;
            applyKickRig(isL, -0.48 * cushion, 0.54 * cushion, 0.16 * cushion, -0.14 * cushion, 0.38 * cushion, -0.26 * cushion, 0.58 * cushion, -0.26 * cushion, 0.68 * cushion, 0.08 * cushion, 0.16 * cushion);
            targetLeftElbow = -0.82; targetRightElbow = -0.82; hopY = -0.020 * cushion;
          } else if (act === 'dive_l' || act === 'dive_r' || act === 'dive') {
            n._kickElapsed = 0;
            n._diveElapsed = (n._diveElapsed || 0) + safeDt;
            const dSec = n._diveElapsed;
            const diveDir = (n._diveLockedDir === 1 || n._diveLockedDir === -1) ? n._diveLockedDir : (act === 'dive_l' ? 1 : -1);
            n._diveDir = diveDir;
            const airPhase = Math.min(1, dSec / 0.48);
            const landPhase = Math.max(0, Math.min(1, (dSec - 0.40) / 0.28));
            const arcH = Math.sin(airPhase * Math.PI);
            // 腕を一直線に伸ばして水平ダイブ → 着地ロール＋スクワッシュ
            targetRoll = diveDir * (1.38 + 0.18 * (1 - landPhase));
            targetPitch = landPhase * 0.28;
            targetTorsoYaw = -diveDir * (0.22 + landPhase * 0.26);
            targetPelvisYaw = -diveDir * 0.14;
            targetLeftArm = -2.84 + landPhase * 0.88;
            targetRightArm = -2.84 + landPhase * 0.88;
            targetLeftArmZ = -0.18;
            targetRightArmZ = 0.18;
            targetLeftElbow = -0.04 - landPhase * 0.86;
            targetRightElbow = -0.04 - landPhase * 0.86;
            targetLeftLeg = 0.34 - landPhase * 0.44;
            targetRightLeg = -0.26 + landPhase * 0.22;
            targetLeftKnee = 0.12 + landPhase * 0.78;
            targetRightKnee = 0.12 + landPhase * 0.68;
            targetLeftAnkle = 0.46 * (1 - landPhase);
            targetRightAnkle = 0.46 * (1 - landPhase);
            targetSquashY = landPhase > 0.1 ? (1.0 - 0.10 * Math.sin(landPhase * Math.PI)) : (1.0 + 0.12 * arcH);
            hopY = Math.max(-0.088, 0.24 * arcH - landPhase * 0.088);
          } else if (act === 'jump_save') {
            const jsP = Math.min(1, (n._kickElapsed || 0) / 0.50);
            n._kickElapsed = (n._kickElapsed || 0) + safeDt;
            const jsArc = Math.sin(Math.min(1, 0.15 + jsP * 0.85) * Math.PI);
            targetPitch = -0.14 * jsArc;
            targetTorsoPitch = -0.16 * jsArc;
            targetLeftArm = -2.88 * (0.35 + 0.65 * jsArc);
            targetRightArm = -2.88 * (0.35 + 0.65 * jsArc);
            targetLeftArmZ = -0.16;
            targetRightArmZ = 0.16;
            targetLeftElbow = -0.08;
            targetRightElbow = -0.08;
            targetLeftLeg = -0.24 * jsArc;
            targetRightLeg = 0.20 * jsArc;
            targetLeftKnee = 0.54 * jsArc;
            targetRightKnee = 0.42 * jsArc;
            targetLeftAnkle = 0.44 * jsArc;
            targetRightAnkle = 0.44 * jsArc;
            targetSquashY = 1.0 + 0.12 * jsArc;
            hopY = 0.28 * jsArc;
          } else if (act === 'gk_1v1_spread') {
            const spPhase = Math.min(1, (n._kickElapsed || 0) / 0.44);
            n._kickElapsed = (n._kickElapsed || 0) + safeDt;
            const spW = spPhase < 0.78 ? Math.min(1, spPhase / 0.22) : Math.max(0.3, 1 - (spPhase - 0.78) / 0.22);
            targetPitch = 0.14 * spW; targetTorsoPitch = 0.16 * spW; targetRoll = 0.16 * spW;
            targetLeftLeg = -0.78 * spW; targetLeftKnee = 1.38 * spW;
            targetRightLeg = -0.42 * spW; targetRightKnee = 0.35 * spW;
            targetLeftArm = -0.35 * spW; targetRightArm = -0.35 * spW;
            targetLeftArmZ = -1.48 * spW; targetRightArmZ = 1.48 * spW;
            targetLeftElbow = -0.22 * spW; targetRightElbow = -0.22 * spW;
            hopY = -0.052 * spW;
          } else if (act === 'throw_hold') {
            n._kickElapsed = 0;
            targetPitch = -0.06;
            targetTorsoPitch = -0.14;
            targetLeftArm = -2.72;
            targetRightArm = -2.72;
            targetLeftArmZ = 0.14;
            targetRightArmZ = -0.14;
            targetLeftElbow = -0.92;
            targetRightElbow = -0.92;
            hopY = 0.005;
          } else if (act === 'throw') {
            n._kickElapsed = 0;
            targetPitch = 0.10;
            targetTorsoPitch = 0.20;
            targetLeftArm = -1.05;
            targetRightArm = -1.05;
            targetLeftArmZ = -0.10;
            targetRightArmZ = 0.10;
            targetLeftElbow = -0.22;
            targetRightElbow = -0.22;
            hopY = 0.02;
          } else if (act === 'header') {
            if ((n._kickElapsed || 0) < 0.001) {
              const bH = Math.max(0.24, Number(match3d.scriptBallHeight) || 0.40);
              n._headerPeakHop = Math.max(0.10, Math.min(0.26, (bH + 0.052) - 0.418));
            }
            const hdP = Math.min(1, (n._kickElapsed || 0) / 0.44);
            n._kickElapsed = (n._kickElapsed || 0) + safeDt;
            const peakHop = (typeof n._headerPeakHop === 'number') ? n._headerPeakHop : 0.18;
            const jumpPhase = n._hadPreKick ? (0.42 + hdP * 0.58) : (0.16 + hdP * 0.84);
            const jumpArc = Math.max(0, Math.sin(jumpPhase * Math.PI));
            const splitT = n._hadPreKick ? 0.08 : 0.22;
            const snap = hdP < splitT ? (-0.48 * (1 - hdP / splitT)) : (hdP < 0.68 ? (Math.min(1, (hdP - splitT) / 0.15) * 0.68) : (0.68 * (1 - (hdP - 0.68) / 0.32)));
            targetPitch = snap * 0.42; targetTorsoPitch = snap * 0.96;
            targetHeadPitch = hdP < splitT ? -0.44 : (0.68 * Math.min(1, (hdP - splitT) / 0.14));
            overrideHeadGaze = true;
            targetLeftLeg = -0.38 * jumpArc; targetRightLeg = 0.42 * jumpArc;
            targetLeftKnee = 0.86 * jumpArc; targetRightKnee = 0.76 * jumpArc;
            targetLeftAnkle = 0.42 * jumpArc; targetRightAnkle = 0.42 * jumpArc;
            targetLeftArm = -0.24 + snap * 0.68; targetRightArm = -0.24 + snap * 0.68;
            targetLeftArmZ = -1.24 * jumpArc - 0.20; targetRightArmZ = 1.24 * jumpArc + 0.20;
            targetLeftElbow = -0.92; targetRightElbow = -0.92;
            targetSquashY = hdP > 0.78 ? (1.0 - 0.11 * Math.sin(((hdP - 0.78) / 0.22) * Math.PI)) : (1.0 + 0.11 * jumpArc);
            hopY = peakHop * jumpArc;
          } else if (act === 'volley') {
            const vP = Math.min(1, (n._kickElapsed || 0) / 0.48);
            n._kickElapsed = (n._kickElapsed || 0) + safeDt;
            const isL = kickIsLeftFoot, jumpArc = Math.sin(vP * Math.PI);
            const k = evalKickArc(vP, 0.82, 1.38, n._hadPreKick);
            targetPitch = 0.08 + Math.max(0, k.sw) * 0.10;
            targetTorsoRoll = (isL ? 0.24 : -0.24) * jumpArc;
            applyKickRig(isL, -k.sw, k.knee, 0.18 * k.follow, 0.38 * jumpArc, 0.56 * jumpArc, 0.78 * k.follow, 0.56, -0.94 * k.follow, 1.14, 0.52 * (0.35 + 0.65 * jumpArc), -0.42 + k.follow * 0.92, k.ankle);
            targetLeftElbow = -0.76; targetRightElbow = -0.76;
            targetSquashY = 1.0 + 0.11 * jumpArc; hopY = 0.21 * jumpArc;
          } else if (act === 'chip') {
            const cP = Math.min(1, (n._kickElapsed || 0) / 0.38);
            n._kickElapsed = (n._kickElapsed || 0) + safeDt;
            const isL = kickIsLeftFoot, cArc = Math.sin(cP * Math.PI);
            const k = evalKickArc(cP, 0.38, 0.96, n._hadPreKick);
            targetPitch = -0.10 * cArc; targetTorsoPitch = -0.12 * cArc;
            applyKickRig(isL, -k.sw, Math.max(0.16, k.knee * 0.82), 0.10 * k.follow, 0.22 * cArc, 0.30 * cArc, -0.42, 0.72, -0.42, 0.80, 0.14 * k.follow, -0.18 + k.follow * 0.42, 0.58 * k.follow);
            targetLeftElbow = -0.68; targetRightElbow = -0.68;
            targetSquashY = k.squash; hopY = 0.036 * cArc;
          } else if (act === 'slide_tackle') {
            const sP = Math.min(1, (n._kickElapsed || 0) / 0.54);
            n._kickElapsed = (n._kickElapsed || 0) + safeDt;
            const sw = sP < 0.14 ? (sP / 0.14) : (sP < 0.76 ? 1.0 : Math.max(0.20, 1.0 - (sP - 0.76) / 0.24));
            targetPitch = -1.10 * sw; targetRoll = 0.38 * sw; targetTorsoYaw = -0.46 * sw; targetPelvisYaw = -0.26 * sw;
            targetLeftLeg = -1.48 * sw; targetLeftKnee = 0.08; targetLeftAnkle = 0.52 * sw;
            targetRightLeg = -0.56 * sw; targetRightKnee = 1.66 * sw; targetRightAnkle = 0.25 * sw;
            targetLeftArm = 0.62 * sw; targetRightArm = -0.54 * sw; targetLeftArmZ = -1.12 * sw; targetRightArmZ = 0.94 * sw;
            targetLeftElbow = -0.74 * sw; targetRightElbow = -0.60 * sw;
            targetSquashY = 1.0 - 0.08 * sw; hopY = -0.098 * sw;
          } else if (act === 'feint') {
            const fT = (n._kickElapsed || 0);
            n._kickElapsed = fT + safeDt;
            const sway = Math.sin(fT * 15.5);
            targetPitch = 0.16; targetTorsoPitch = 0.22; targetRoll = sway * 0.30; targetTorsoRoll = sway * 0.24;
            targetPelvisYaw = sway * 0.24; targetTorsoYaw = -sway * 0.46;
            targetLatOff = sway * 0.13; targetLeftElbow = -1.04; targetRightElbow = -1.04;
            targetLeftLeg = sway * 0.88; targetRightLeg = -sway * 0.88; targetLeftLegZ = -Math.max(0, sway) * 0.38; targetRightLegZ = Math.max(0, -sway) * 0.38;
            targetLeftKnee = 0.62 + Math.max(0, sway) * 0.56; targetRightKnee = 0.62 + Math.max(0, -sway) * 0.56;
            targetLeftAnkle = Math.max(0, sway) * 0.36; targetRightAnkle = Math.max(0, -sway) * 0.36;
            targetLeftArm = -0.34 - sway * 0.62; targetRightArm = -0.34 + sway * 0.62; targetLeftArmZ = -0.82; targetRightArmZ = 0.82;
            targetSquashY = 0.94 + Math.abs(sway) * 0.08; hopY = Math.abs(sway) * 0.036 - 0.022;
          } else if (act === 'miss_react') {
            // 決定機を外して両手で頭を抱え、首を振って悔しがる大袈裟リアクション
            n._kickElapsed = (n._kickElapsed || 0) + safeDt;
            const shake = Math.sin(ts * 0.017 + i);
            targetPitch = -0.10; targetTorsoPitch = -0.20 + Math.sin(ts * 0.009) * 0.08;
            targetHeadPitch = -0.44; targetHeadYaw = shake * 0.28; targetHeadRoll = shake * 0.10; overrideHeadGaze = true;
            targetLeftArm = -2.48; targetRightArm = -2.48;
            targetLeftArmZ = -0.52; targetRightArmZ = 0.52; targetLeftElbow = -1.92; targetRightElbow = -1.92;
            targetLeftLeg = 0.12; targetRightLeg = -0.12; targetLeftKnee = 0.32; targetRightKnee = 0.32;
            targetSquashY = 0.94; hopY = -0.020;
          } else if (act === 'long_kick') {
            const lkP = Math.min(1, (n._kickElapsed || 0) / 0.48);
            n._kickElapsed = (n._kickElapsed || 0) + safeDt;
            const isL = kickIsLeftFoot, wArc = Math.sin(lkP * Math.PI);
            const k = evalKickArc(lkP, 0.98, 1.40, n._hadPreKick);
            targetPitch = lkP < 0.26 ? 0.10 : -0.16 * wArc;
            targetTorsoPitch = lkP < 0.26 ? 0.14 : -0.22 * wArc;
            applyKickRig(isL, -k.sw, k.knee, 0.16 * k.follow, 0.34 * wArc, 0.36 * wArc, 0.82 * k.follow, 0.56, -0.94 * k.follow, 1.14, 0.30 * wArc, -0.38 + k.follow * 0.88, k.ankle);
            targetLeftElbow = -0.82; targetRightElbow = -0.82; targetSquashY = k.squash; hopY = 0.088 * wArc;
          } else if (act === 'curve_kick') {
            const cvP = Math.min(1, (n._kickElapsed || 0) / 0.46);
            n._kickElapsed = (n._kickElapsed || 0) + safeDt;
            const isL = kickIsLeftFoot, wArc = Math.sin(cvP * Math.PI);
            const k = evalKickArc(cvP, 0.86, 1.28, n._hadPreKick);
            targetPitch = 0.06; targetTorsoPitch = 0.08 - 0.12 * k.follow;
            targetTorsoRoll = (isL ? 0.24 : -0.24) * wArc;
            applyKickRig(isL, -k.sw, k.knee, 0.30 * k.follow, 0.30 * wArc, 0.38 * wArc, 0.72 * k.follow, 0.52, -0.84 * k.follow, 1.14, 0.34 * wArc, -0.44 + k.follow * 0.96, k.ankle);
            targetLeftElbow = -0.82; targetRightElbow = -0.82; targetSquashY = k.squash; hopY = 0.064 * wArc;
          } else if (act === 'kick') {
            const kP = Math.min(1, (n._kickElapsed || 0) / 0.38);
            n._kickElapsed = (n._kickElapsed || 0) + safeDt;
            const isL = kickIsLeftFoot, wArc = Math.sin(kP * Math.PI);
            const k = evalKickArc(kP, 0.74, 1.16, n._hadPreKick);
            targetPitch = 0.08 + k.follow * 0.06; targetTorsoPitch = 0.10 + k.follow * 0.06;
            applyKickRig(isL, -k.sw, k.knee, 0.12 * k.follow, 0.28 * wArc, 0.34 * wArc, 0.68 * k.follow, 0.46, -0.72 * k.follow, 0.94, 0.20 * wArc, -0.32 + k.follow * 0.68, k.ankle);
            targetLeftElbow = -0.80; targetRightElbow = -0.80; targetSquashY = k.squash; hopY = 0.045 * wArc;
          } else if (act === 'acrobatic_volley') {
            const avP = Math.min(1, (n._kickElapsed || 0) / 0.50);
            n._kickElapsed = (n._kickElapsed || 0) + safeDt;
            const isL = kickIsLeftFoot, jumpArc = Math.sin(avP * Math.PI);
            const k = evalKickArc(avP, 0.88, 1.50, n._hadPreKick);
            targetPitch = -0.48 * jumpArc; targetTorsoPitch = -0.30 * jumpArc;
            targetTorsoRoll = (isL ? 0.44 : -0.44) * jumpArc;
            applyKickRig(isL, -k.sw, k.knee, 0.22 * k.follow, 0.82 * jumpArc, 0.92 * jumpArc, 0.92 * jumpArc, 0.92, -1.16 * jumpArc, 1.34, 0.86 * (0.35 + 0.65 * jumpArc), -0.42 + k.follow * 1.04, k.ankle);
            targetLeftElbow = -0.68; targetRightElbow = -0.68; targetSquashY = 1.0 + 0.12 * jumpArc; hopY = 0.30 * jumpArc;
          } else if (act === 'power_long') {
            const plP = Math.min(1, (n._kickElapsed || 0) / 0.48);
            n._kickElapsed = (n._kickElapsed || 0) + safeDt;
            const isL = kickIsLeftFoot, wArc = Math.sin(plP * Math.PI);
            const k = evalKickArc(plP, 1.08, 1.52, n._hadPreKick);
            targetPitch = plP < 0.26 ? 0.14 : -0.20 * wArc;
            targetTorsoPitch = plP < 0.26 ? 0.18 : -0.24 * wArc;
            applyKickRig(isL, -k.sw, k.knee, 0.18 * k.follow, 0.36 * wArc, 0.42 * wArc, 0.90 * k.follow, 0.58, -1.06 * k.follow, 1.22, 0.34 * wArc, -0.46 + k.follow * 1.02, k.ankle);
            targetLeftElbow = -0.86; targetRightElbow = -0.86; targetSquashY = k.squash; hopY = 0.105 * wArc;
          } else if (act === 'one_touch') {
            const otP = Math.min(1, (n._kickElapsed || 0) / 0.28);
            n._kickElapsed = (n._kickElapsed || 0) + safeDt;
            const isL = kickIsLeftFoot, wArc = Math.sin(otP * Math.PI);
            const k = evalKickArc(otP, 0.42, 1.12, true);
            targetPitch = 0.14; targetTorsoPitch = 0.18;
            applyKickRig(isL, -k.sw, k.knee, 0.20 * k.follow, 0.28 * wArc, 0.38 * wArc, 0.58 * k.follow, 0.44, -0.74 * k.follow, 0.90, 0.20 * wArc, -0.24 + k.follow * 0.56, k.ankle);
            targetLeftElbow = -0.84; targetRightElbow = -0.84; targetSquashY = k.squash; hopY = 0.032 * wArc;
          } else if (act === 'through_pass') {
            const tpP = Math.min(1, (n._kickElapsed || 0) / 0.36);
            n._kickElapsed = (n._kickElapsed || 0) + safeDt;
            const isL = kickIsLeftFoot, wArc = Math.sin(tpP * Math.PI);
            const k = evalKickArc(tpP, 0.52, 1.08, n._hadPreKick);
            targetPitch = 0.12; targetTorsoPitch = 0.18;
            applyKickRig(isL, -k.sw, Math.max(0.20, k.knee * 0.85), 0.26 * k.follow, 0.34 * wArc, 0.48 * wArc, 0.54 * k.follow, 0.46, -0.78 * k.follow, 0.98, 0.22 * wArc, -0.28 + k.follow * 0.70, k.ankle);
            targetLeftElbow = -0.78; targetRightElbow = -0.78; targetSquashY = k.squash; hopY = -0.022 * wArc;
          } else if (act === 'pinpoint_cross') {
            // インフロント巻き上げクロス：軸足側へ大きく体を預け、利き足を内斜め前へ豪快に振り抜く
            const pcP = Math.min(1, (n._kickElapsed || 0) / 0.48);
            n._kickElapsed = (n._kickElapsed || 0) + safeDt;
            const isL = kickIsLeftFoot, wArc = Math.sin(pcP * Math.PI);
            const k = evalKickArc(pcP, 0.88, 1.34, n._hadPreKick);
            targetPitch = 0.05; targetTorsoPitch = -0.12 * wArc;
            targetTorsoRoll = (isL ? 0.22 : -0.22) * wArc;
            applyKickRig(isL, -k.sw, k.knee, 0.32 * k.follow, 0.32 * wArc, 0.40 * wArc, 0.76 * k.follow, 0.52, -0.90 * k.follow, 1.20, 0.36 * wArc, -0.44 + k.follow * 0.98, k.ankle);
            targetLeftElbow = -0.76; targetRightElbow = -0.76; targetSquashY = k.squash; hopY = 0.068 * wArc;
          } else if (act === 'low_punt') {
            const lpP = Math.min(1, (n._kickElapsed || 0) / 0.46);
            n._kickElapsed = (n._kickElapsed || 0) + safeDt;
            const isL = kickIsLeftFoot, wArc = Math.sin(lpP * Math.PI);
            const k = evalKickArc(lpP, 0.78, 1.30, n._hadPreKick);
            targetPitch = 0.10; targetTorsoPitch = lpP < 0.25 ? 0.16 : -0.12 * wArc;
            const dropArm = lpP < 0.26 ? -0.94 : -0.24;
            applyKickRig(isL, -k.sw, k.knee, 0.24 * k.follow, 0.30 * wArc, 0.38 * wArc, 0.62 * k.follow, 0.50, dropArm, 1.02, 0.36 * wArc, -0.38 + k.follow * 0.82, k.ankle);
            targetLeftElbow = lpP < 0.26 ? -1.04 : -0.60; targetRightElbow = lpP < 0.26 ? -1.04 : -0.60; targetSquashY = k.squash; hopY = 0.056 * wArc;
          } else if (act === 'block_lunge') {
            const blP = Math.min(1, (n._kickElapsed || 0) / 0.46);
            n._kickElapsed = (n._kickElapsed || 0) + safeDt;
            const blW = blP < 0.72 ? Math.min(1, blP / 0.14) : Math.max(0.2, 1 - (blP - 0.72) / 0.28);
            targetPitch = 0.22 * blW; targetTorsoPitch = 0.26 * blW; targetRoll = 0.40 * blW; targetTorsoYaw = 0.56 * blW; targetPelvisYaw = 0.28 * blW;
            targetLeftLeg = -1.24 * blW; targetLeftLegZ = -0.28 * blW; targetLeftKnee = 0.14; targetLeftAnkle = 0.50 * blW;
            targetRightLeg = -0.60 * blW; targetRightKnee = 1.60 * blW; targetRightAnkle = 0.22 * blW;
            targetLeftArm = 0.68 * blW; targetRightArm = 0.68 * blW; targetLeftArmZ = 0.20; targetRightArmZ = -0.20;
            targetLeftElbow = -1.32 * blW; targetRightElbow = -1.32 * blW; targetSquashY = 1.0 - 0.08 * blW; hopY = -0.082 * blW;
          } else if (act === 'intercept_stretch') {
            const isP = Math.min(1, (n._kickElapsed || 0) / 0.38);
            n._kickElapsed = (n._kickElapsed || 0) + safeDt;
            const isL = kickIsLeftFoot, reachW = Math.sin(isP * Math.PI);
            targetPitch = 0.34 * reachW; targetTorsoPitch = 0.28 * reachW;
            applyKickRig(isL, -1.34 * reachW, 0.12, 0.18 * reachW, 0.68 * reachW, 0.88 * reachW, 0.76 * reachW, 0.52, -0.92 * reachW, 0.96, 0.20 * reachW, 0.42 * reachW, 0.56 * reachW);
            targetLeftElbow = -0.70; targetRightElbow = -0.70; targetSquashY = 1.0 - 0.07 * reachW; hopY = -0.056 * reachW;
          } else if (act === 'double_touch') {
            const dtSec = (n._kickElapsed || 0);
            n._kickElapsed = dtSec + safeDt;
            const dtP = Math.min(1, dtSec / 0.46);
            const shift = dtP < 0.44 ? Math.sin((dtP / 0.44) * Math.PI) : -Math.sin(((dtP - 0.44) / 0.56) * Math.PI) * 1.25;
            const burst = dtP > 0.58 ? ((dtP - 0.58) / 0.42) : 0;
            targetPitch = 0.18 + burst * 0.16; targetTorsoPitch = 0.22 + burst * 0.14;
            targetRoll = shift * 0.34; targetTorsoRoll = shift * 0.24; targetPelvisYaw = shift * 0.30; targetTorsoYaw = -shift * 0.48;
            targetLatOff = shift * 0.055;
            targetLeftLeg = shift * 0.96 - burst * 0.44; targetRightLeg = -shift * 0.96 + burst * 0.44;
            targetLeftLegZ = -Math.max(0, shift) * 0.42; targetRightLegZ = Math.max(0, -shift) * 0.42;
            targetLeftKnee = 0.68 + Math.max(0, shift) * 0.56; targetRightKnee = 0.68 + Math.max(0, -shift) * 0.56;
            targetLeftAnkle = Math.max(0, shift) * 0.44; targetRightAnkle = Math.max(0, -shift) * 0.44;
            targetLeftArm = -0.38 - shift * 0.68; targetRightArm = -0.38 + shift * 0.68;
            targetLeftArmZ = -0.92; targetRightArmZ = 0.92; targetLeftElbow = -1.12; targetRightElbow = -1.12;
            targetSquashY = 0.93 + burst * 0.12; hopY = -0.032 + Math.abs(shift) * 0.032;
          } else if (act === 'scissors') {
            const scSec = (n._kickElapsed || 0);
            n._kickElapsed = scSec + safeDt;
            const scP = Math.min(1, scSec / 0.50);
            const stepWave = Math.sin(scP * Math.PI * 3.0);
            const burst = scP > 0.64 ? ((scP - 0.64) / 0.36) : 0;
            targetPitch = 0.16 + burst * 0.18; targetTorsoPitch = 0.20 + burst * 0.14;
            targetRoll = stepWave * 0.30 * (1 - burst * 0.4); targetTorsoRoll = stepWave * 0.26 * (1 - burst * 0.4);
            targetPelvisYaw = -stepWave * 0.26; targetTorsoYaw = stepWave * 0.50; targetLatOff = stepWave * 0.045;
            targetLeftLeg = stepWave * 1.10; targetRightLeg = -stepWave * 1.10;
            targetLeftLegZ = -Math.max(0, stepWave) * 0.58; targetRightLegZ = Math.max(0, -stepWave) * 0.58;
            targetLeftKnee = 0.54 + Math.max(0, stepWave) * 0.92; targetRightKnee = 0.54 + Math.max(0, -stepWave) * 0.92;
            targetLeftAnkle = Math.max(0, stepWave) * 0.46; targetRightAnkle = Math.max(0, -stepWave) * 0.46;
            targetLeftArm = -0.34 - stepWave * 0.74; targetRightArm = -0.34 + stepWave * 0.74;
            targetLeftArmZ = -0.92; targetRightArmZ = 0.92; targetLeftElbow = -1.08; targetRightElbow = -1.08;
            targetSquashY = 0.94 + Math.abs(stepWave) * 0.08 + burst * 0.08; hopY = -0.022 + Math.abs(stepWave) * 0.052;
          } else {
            // 通常移動・ドリブル・カットイン（固定斜めバンクを廃止し、実旋回に応じた自然な姿勢へ統一）
            n._kickElapsed = 0;
            const moveBlend = Math.min(1, Math.max(0, (speedMps - 0.28) / 0.90));
            const walkOnlyW = Math.min(1, Math.max(0, 1 - (speedMps - 2.2) / 1.4));
            const jogW = Math.min(1, Math.max(0, (speedMps - 1.8) / 2.2)) * Math.min(1, Math.max(0, 1 - (speedMps - 4.8) / 1.6));
            const normSpeed = Math.min(1.0, speedMps / 7.2);
            const sprintW = Math.min(1.0, Math.max(0, (speedMps - 4.4) / 2.6));
            const brakeW = Math.min(1.0, Math.max(n._brakeSmooth || 0, Math.min(1, Math.abs(yawDiff) * 0.45 * normSpeed)));
            const isDribbling = Boolean((showAsHolder || act === 'cut_in') && !n.isGk && moveBlend > 0.14);
            if ((n._dribTouchTimer || 0) > 0) n._dribTouchTimer = Math.max(0, n._dribTouchTimer - safeDt);
            if (showAsHolder && !n.isGk) {
              const oppNodesH = n.side === 'home' ? match3d.awayNodes : match3d.homeNodes;
              let nearOppH = null, nearD2H = 999;
              for (let oi = 0; oi < oppNodesH.length; oi++) {
                const op = oppNodesH[oi]; if (!op || !op.group || !op.group.visible) continue;
                const d2 = (op.curX - n.curX) * (op.curX - n.curX) + (op.curZ - n.curZ) * (op.curZ - n.curZ);
                if (d2 < nearD2H) { nearD2H = d2; nearOppH = op; }
              }
              const nearDistW = nearOppH ? Math.sqrt(nearD2H) : 99;
              const nearDistM = nearDistW * worldToMeters;
              n._nearOppDistM = nearDistM;
              if (nearOppH && nearDistW > 0.001) {
                const odx = (nearOppH.curX - n.curX) / nearDistW;
                const odz = (nearOppH.curZ - n.curZ) / nearDistW;
                n._nearOppDirX = odx;
                n._nearOppDirZ = odz;
                // +X_local = キャラの左(rightArm側)、-X_local = キャラの右(leftArm側)
                n._nearOppRelLeft = Math.cos(n.yaw || 0) * odx - Math.sin(n.yaw || 0) * odz;
                n._nearOppRelFwd = Math.sin(n.yaw || 0) * odx + Math.cos(n.yaw || 0) * odz;
                n._shieldW = Math.max(0, Math.min(1, (2.85 - nearDistM) / 1.45));
              } else {
                n._nearOppDirX = 0; n._nearOppDirZ = 0; n._nearOppRelLeft = 0; n._nearOppRelFwd = 0; n._shieldW = 0;
              }
            } else if (!n.isGk) {
              n._nearOppDistM = 99; n._shieldW = 0;
            }
            if (n._diveRecoverSec > 0) {
              n._diveRecoverSec = Math.max(0, n._diveRecoverSec - safeDt);
              const recW = n._diveRecoverSec / 0.34, dDir = n._diveDir || 1;
              targetRoll = dDir * 0.82 * recW; targetPitch = 0.28 * recW; targetTorsoPitch = 0.20 * recW;
              targetLeftLeg = -0.38 * recW; targetRightLeg = -0.18 * recW;
              targetLeftKnee = 0.92 * recW; targetRightKnee = 0.78 * recW;
              targetLeftArm = -0.75 * recW; targetRightArm = -0.75 * recW;
              targetLeftElbow = -0.65 * recW - 0.25; targetRightElbow = -0.65 * recW - 0.25;
              hopY = -0.055 * recW;
            } else if (isGkFaceBall && moveBlend > 0.03) {
              // GK専用フットワーク：後退はバックステップ、横移動はサイドシャッフル（両手グローブ構え＋ボール正対維持）
              const fwdX = Math.sin(n.yaw || 0), fwdZ = Math.cos(n.yaw || 0);
              const leftX = Math.cos(n.yaw || 0), leftZ = -Math.sin(n.yaw || 0);
              const localFwd = (n.vx || 0) * fwdX + (n.vz || 0) * fwdZ;
              const localLeft = (n.vx || 0) * leftX + (n.vz || 0) * leftZ;
              const isBackstep = localFwd < -0.03 && Math.abs(localFwd) >= Math.abs(localLeft) * 0.65;
              const isSideShuffle = Math.abs(localLeft) > 0.03 && !isBackstep;
              const distM = speedMps * safeDt;
              n.walkPhase += Math.min(1.05, Math.max(safeDt * 7.2, (distM / (isSideShuffle ? 0.54 : 0.60)) * Math.PI));
              const stepW = Math.min(1, Math.max(0.28, moveBlend));
              const sw = Math.sin(n.walkPhase) * (0.44 + normSpeed * 0.30) * stepW;
              if (isSideShuffle) {
                const sideDir = localLeft >= 0 ? 1 : -1;
                const openW = Math.abs(Math.sin(n.walkPhase)) * stepW;
                targetPitch = 0.14; targetTorsoPitch = 0.20;
                targetRoll = Math.max(-0.18, Math.min(0.18, -sideDir * (0.08 + normSpeed * 0.10)));
                targetPelvisYaw = sideDir * 0.12; targetTorsoYaw = -sideDir * 0.10;
                targetLeftLeg = -0.26 + sw * 0.42; targetRightLeg = -0.26 - sw * 0.42;
                targetLeftLegZ = -0.18 - openW * 0.34; targetRightLegZ = 0.18 + openW * 0.34;
                targetLeftKnee = 0.62 + Math.max(0, sw) * 0.42; targetRightKnee = 0.62 + Math.max(0, -sw) * 0.42;
                targetLeftAnkle = -0.16; targetRightAnkle = -0.16;
                hopY = -0.034 + openW * 0.024;
              } else if (isBackstep) {
                // バックステップ：前傾を保ちつつ足を小刻みに後ろへ運ぶ（逆回転ステップ）
                targetPitch = 0.10; targetTorsoPitch = 0.18;
                targetRoll = Math.max(-0.12, Math.min(0.12, -localLeft * worldToMeters * 0.025));
                targetPelvisYaw = -sw * 0.14; targetTorsoYaw = sw * 0.16;
                targetLeftLeg = -0.18 - sw * 0.85; targetRightLeg = -0.18 + sw * 0.85;
                targetLeftLegZ = -0.12; targetRightLegZ = 0.12;
                targetLeftKnee = 0.50 + Math.max(0, -sw) * 0.54; targetRightKnee = 0.50 + Math.max(0, sw) * 0.54;
                targetLeftAnkle = -0.22 + Math.max(0, -sw) * 0.25; targetRightAnkle = -0.22 + Math.max(0, sw) * 0.25;
                hopY = -0.026 + Math.abs(Math.sin(n.walkPhase)) * 0.024 * stepW;
              } else {
                // 前進詰めステップ
                targetPitch = 0.16; targetTorsoPitch = 0.20;
                targetLeftLeg = sw * 0.88; targetRightLeg = -sw * 0.88;
                targetLeftKnee = 0.46 + Math.max(0, sw) * 0.52; targetRightKnee = 0.46 + Math.max(0, -sw) * 0.52;
                hopY = -0.022 + Math.abs(Math.sin(n.walkPhase)) * 0.026 * stepW;
              }
              // 構えの両手グローブは常に体の前〜横へ準備
              targetLeftArm = -0.54 - sw * 0.20; targetRightArm = -0.54 + sw * 0.20;
              targetLeftArmZ = -0.66; targetRightArmZ = 0.66;
              targetLeftElbow = -1.04; targetRightElbow = -1.04;
            } else if (isDefJockey) {
              const fwdX = Math.sin(n.yaw || 0), fwdZ = Math.cos(n.yaw || 0);
              const leftX = Math.cos(n.yaw || 0), leftZ = -Math.sin(n.yaw || 0);
              const localFwd = (n.vx || 0) * fwdX + (n.vz || 0) * fwdZ;
              const localLeft = (n.vx || 0) * leftX + (n.vz || 0) * leftZ;
              const distM = speedMps * safeDt;
              n.walkPhase += Math.min(0.95, Math.max(safeDt * 6.0, (distM / 0.72) * Math.PI));
              const stepW = Math.min(1, Math.max(0.24, moveBlend));
              const sw = Math.sin(n.walkPhase) * (0.40 + normSpeed * 0.28) * stepW;
              targetPitch = 0.14 + (localFwd < -0.05 ? -0.06 : 0); targetTorsoPitch = 0.20;
              targetRoll = Math.max(-0.14, Math.min(0.14, -localLeft * worldToMeters * 0.03));
              targetTorsoYaw = Math.max(-0.22, Math.min(0.22, localLeft * worldToMeters * 0.04)) - sw * 0.18;
              targetLeftLeg = -0.26 + sw; targetRightLeg = -0.26 - sw;
              targetLeftLegZ = -0.14; targetRightLegZ = 0.14;
              targetLeftKnee = 0.60 + Math.max(0, sw) * 0.44; targetRightKnee = 0.60 + Math.max(0, -sw) * 0.44;
              targetLeftArm = -0.44 - sw * 0.36; targetRightArm = -0.44 + sw * 0.36;
              targetLeftArmZ = -0.72; targetRightArmZ = 0.72;
              targetLeftElbow = -1.08; targetRightElbow = -1.08;
              hopY = -0.028 + Math.abs(Math.sin(n.walkPhase)) * 0.018 * stepW;
            } else if (moveBlend > 0.01) {
              const distStepM = speedMps * safeDt;
              const strideLenM = isDribbling
                ? (0.82 + normSpeed * 0.36)
                : (0.80 * walkOnlyW + 1.08 * jogW + 1.38 * sprintW + 0.98 * Math.max(0, 1 - walkOnlyW - jogW - sprintW));
              n.walkPhase += Math.min(1.12, (distStepM / Math.max(0.58, strideLenM)) * Math.PI);
              const legAmp = (isDribbling
                ? (0.56 + normSpeed * 0.58)
                : (0.44 * walkOnlyW + 0.88 * (1 - walkOnlyW) + sprintW * 0.42)) * moveBlend;
              const swing = Math.sin(n.walkPhase) * legAmp;
              targetLeftLeg = swing * (1 - brakeW * 0.30);
              targetRightLeg = -swing * (1 - brakeW * 0.30);
              const kneeAmp = (0.34 * walkOnlyW + 0.88 * (1 - walkOnlyW) + sprintW * 0.52) * moveBlend;
              targetLeftKnee = Math.max(0, Math.sin(n.walkPhase + 0.55)) * kneeAmp + (isDribbling ? 0.22 : 0) + brakeW * 0.40;
              targetRightKnee = Math.max(0, Math.sin(n.walkPhase + Math.PI + 0.55)) * kneeAmp + (isDribbling ? 0.22 : 0) + brakeW * 0.40;
              // 足首の蹴り出し＆つま先引き上げ（走るリズムに明確な躍動感を付与）
              targetLeftAnkle = (Math.max(0, swing) * 0.34 - Math.max(0, -swing) * 0.22) * moveBlend;
              targetRightAnkle = (Math.max(0, -swing) * 0.34 - Math.max(0, swing) * 0.22) * moveBlend;
              // 足元連動タッチ発火時：実際に触る足(左/右)＋種別(通常・セット・ターン・逃がし)で足首とスイングを出し分け
              if ((isDribbling || (showAsHolder && !n.isGk)) && (n._dribTouchTimer || 0) > 0) {
                const dur = n._dribTouchDur || 0.20;
                const tp = 1 - Math.min(1, n._dribTouchTimer / Math.max(0.10, dur));
                const snap = Math.sin(Math.pow(tp, 0.68) * Math.PI);
                const useLeftFoot = (typeof n._dribTouchUseLeft === 'boolean') ? n._dribTouchUseLeft : (n.preferredFoot === 'Left');
                const tKind = n._dribTouchKind || 'drib';
                const isLateral = (tKind === 'set' || tKind === 'evade' || tKind === 'turn');
                const legFwd = isLateral ? -0.78 : -1.04;
                const legOut = isLateral ? 0.28 : 0.14;
                const kneeB = isLateral ? 0.34 : 0.20;
                const ankT = isLateral ? 0.44 : 0.52;
                if (!useLeftFoot) {
                  // 右足（ローカル-X側 = leftLeg）
                  targetLeftLeg = legFwd * snap + targetLeftLeg * (1 - snap * 0.82);
                  targetLeftKnee = kneeB * snap + targetLeftKnee * (1 - snap * 0.82);
                  targetLeftLegZ = legOut * snap;
                  targetLeftAnkle = ankT * snap;
                } else {
                  // 左足（ローカル+X側 = rightLeg）
                  targetRightLeg = legFwd * snap + targetRightLeg * (1 - snap * 0.82);
                  targetRightKnee = kneeB * snap + targetRightKnee * (1 - snap * 0.82);
                  targetRightLegZ = -legOut * snap;
                  targetRightAnkle = ankT * snap;
                }
                targetTorsoPitch += (isLateral ? 0.06 : 0.08) * snap;
                targetPelvisYaw += (useLeftFoot ? -0.15 : 0.15) * snap;
              }
              const armScale = isDribbling ? 0.78 : (0.48 * walkOnlyW + 0.96 * (1 - walkOnlyW) + sprintW * 0.40);
              targetLeftArm = -swing * armScale;
              targetRightArm = swing * armScale;
              const elbowBase = (0.28 * walkOnlyW + 0.88 * (1 - walkOnlyW) + sprintW * 0.56) * moveBlend;
              targetLeftElbow = -(elbowBase + Math.max(0, -swing) * 0.52) - 0.16 * (1 - moveBlend);
              targetRightElbow = -(elbowBase + Math.max(0, swing) * 0.52) - 0.16 * (1 - moveBlend);
              // スプリント時は深い前傾＋明確な腰＆胸のひねり＋力強い上下バウンド
              targetPitch = (0.03 * walkOnlyW + 0.11 * (1 - walkOnlyW) + sprintW * 0.14 - brakeW * 0.14) * moveBlend;
              targetTorsoPitch = (0.03 * walkOnlyW + 0.13 * (1 - walkOnlyW) + sprintW * 0.16 + (isDribbling ? 0.10 : 0) - brakeW * 0.15) * moveBlend;
              targetPelvisYaw = swing * (0.08 * walkOnlyW + 0.16 * (1 - walkOnlyW) + sprintW * 0.12) * moveBlend;
              targetTorsoYaw = -swing * (0.14 * walkOnlyW + 0.26 * (1 - walkOnlyW) + sprintW * 0.18) * moveBlend;
              const stepArc = Math.abs(Math.sin(n.walkPhase));
              const bounceAmp = (0.012 * walkOnlyW + 0.038 * (1 - walkOnlyW) + sprintW * 0.044) * moveBlend;
              hopY = stepArc * bounceAmp - (isDribbling ? 0.018 : 0) - brakeW * 0.024;
              targetSquashY = 1.0 + (stepArc - 0.45) * (0.06 + sprintW * 0.06) * moveBlend - brakeW * 0.06;
              // 切り返し・旋回時のメリハリのあるバンク（直線走行はデッドゾーンで水平維持）
              const adjYawDiff = Math.abs(yawDiff) > 0.07 ? (yawDiff - Math.sign(yawDiff) * 0.07) : 0;
              const bankMax = isDribbling ? 0.28 : 0.24;
              targetRoll = Math.max(-bankMax, Math.min(bankMax, -adjYawDiff * (isDribbling ? 0.34 : 0.28) * normSpeed));
              targetHeadRoll = -targetRoll * 0.35;
              if (showAsHolder && !n.isGk) {
                const shW = n._shieldW || 0;
                if ((n._nearOppDistM || 99) < 3.4) {
                  const relLeft = n._nearOppRelLeft || 0;
                  const armW = 0.55 + 0.45 * shW;
                  if (relLeft >= 0) {
                    // 左側に相手DF：左腕を張ってブロックし、上半身と腰をわずかに右へ半身で逃がしてボールを隠す
                    targetRightArmZ = 0.84 * armW; targetRightArm = -0.36 * armW; targetRightElbow = -0.82 * armW;
                    targetTorsoYaw += 0.22 * armW; targetPelvisYaw += 0.12 * shW;
                  } else {
                    // 右側に相手DF：右腕を張ってブロックし、上半身と腰をわずかに左へ半身で逃がす
                    targetLeftArmZ = -0.84 * armW; targetLeftArm = -0.36 * armW; targetLeftElbow = -0.82 * armW;
                    targetTorsoYaw -= 0.22 * armW; targetPelvisYaw -= 0.12 * shW;
                  }
                  if (shW > 0.1) {
                    // 重心を落として踏ん張るボディシールド姿勢
                    hopY -= 0.015 * shW;
                    targetTorsoPitch += 0.07 * shW;
                    targetLeftKnee += 0.12 * shW;
                    targetRightKnee += 0.12 * shW;
                  }
                } else {
                  targetLeftArmZ = -0.34; targetRightArmZ = 0.34;
                }
              }
            }
            if (n.isGk && !isCelebrating && !(n._diveRecoverSec > 0)) {
              if (showAsHolder) {
                targetTorsoPitch += 0.10; targetLeftArm = -0.72; targetRightArm = -0.72;
                targetLeftArmZ = 0.32; targetRightArmZ = -0.32; targetLeftElbow = -1.28; targetRightElbow = -1.28;
              } else if (moveBlend < 0.78) {
                const toGkX = n.curX - match3d.ballCurX, toGkZ = n.curZ - match3d.ballCurZ;
                const bDistW = Math.hypot(toGkX, toGkZ), bDistM = bDistW * worldToMeters;
                const approachMps = bDistW > 0.01 ? (((match3d.ballVx || 0) * toGkX + (match3d.ballVz || 0) * toGkZ) / bDistW) * worldToMeters : 0;
                if ((n._gkPreJumpCd || 0) > 0) n._gkPreJumpCd = Math.max(0, n._gkPreJumpCd - safeDt);
                if (approachMps > 11.5 && bDistM > 3.2 && bDistM < 25.0 && !(n._gkPreJumpTimer > 0) && !(n._gkPreJumpCd > 0)) {
                  n._gkPreJumpTimer = 0.28; n._gkPreJumpCd = 1.25;
                }
                let pjHop = 0, pjSquat = 0;
                if ((n._gkPreJumpTimer || 0) > 0) {
                  n._gkPreJumpTimer = Math.max(0, n._gkPreJumpTimer - safeDt);
                  const pjP = 1 - (n._gkPreJumpTimer / 0.28);
                  if (pjP < 0.55) pjHop = Math.sin((pjP / 0.55) * Math.PI) * 0.068;
                  else pjSquat = Math.sin(((pjP - 0.55) / 0.45) * Math.PI) * 0.34;
                }
                const readyW = 1 - moveBlend * 0.85;
                targetPitch += (0.08 + pjSquat * 0.16) * readyW; targetTorsoPitch += (0.10 + pjSquat * 0.18) * readyW;
                targetLeftLeg += (-0.22 - pjSquat * 0.22) * readyW; targetRightLeg += (-0.22 - pjSquat * 0.22) * readyW;
                targetLeftKnee += (0.42 + pjSquat * 0.42) * readyW; targetRightKnee += (0.42 + pjSquat * 0.42) * readyW;
                targetLeftArm += -0.45 * readyW; targetRightArm += -0.45 * readyW;
                targetLeftArmZ = 0.12 + (0.38 + pjSquat * 0.22) * readyW; targetRightArmZ = -0.12 - (0.38 + pjSquat * 0.22) * readyW;
                targetLeftElbow = targetLeftElbow * (1 - readyW) - 0.94 * readyW; targetRightElbow = targetRightElbow * (1 - readyW) - 0.94 * readyW;
                hopY += (pjHop - 0.018 - pjSquat * 0.025) * readyW;
              }
            } else if (!n.isGk && !isCelebrating && !isDefJockey) {
              // オフザボール演出1：攻撃側のフリー選手が片手をスッと挙げてパスを要求
              const isAtkSupport = Boolean(
                !showAsHolder && curHolderNode && curHolderNode.side === n.side
                && distToHolderM > 6.0 && distToHolderM < 28.0 && speedMps < 5.6
                && ((i % 3) !== 0)
              );
              const callWave = isAtkSupport ? Math.sin(ts * 0.0022 + i * 2.1) : -1;
              if (isAtkSupport && callWave > 0.42) {
                const callW = Math.min(1, (callWave - 0.42) / 0.28);
                const waveOsc = Math.sin(ts * 0.011 + i) * 0.18;
                // 画面映えするよう片腕を高く挙げて軽く振る
                if ((i % 2) === 0) {
                  targetRightArm = targetRightArm * (1 - callW) + (-2.38 + waveOsc) * callW;
                  targetRightArmZ = targetRightArmZ * (1 - callW) + 0.26 * callW;
                  targetRightElbow = targetRightElbow * (1 - callW) + (-0.34) * callW;
                } else {
                  targetLeftArm = targetLeftArm * (1 - callW) + (-2.38 + waveOsc) * callW;
                  targetLeftArmZ = targetLeftArmZ * (1 - callW) + (-0.26) * callW;
                  targetLeftElbow = targetLeftElbow * (1 - callW) + (-0.34) * callW;
                }
              } else if (moveBlend < 0.34) {
                const idleW = 1 - (moveBlend / 0.34);
                const isDefAlert = Boolean(!showAsHolder && curHolderNode && curHolderNode.side !== n.side && distToHolderM >= 7.0 && distToHolderM < 20.0);
                if (isDefAlert) {
                  // オフザボール演出2：守備側の中距離警戒スタンス（腰を軽く落とし両肘を構える）
                  targetPitch += 0.08 * idleW;
                  targetTorsoPitch += 0.14 * idleW;
                  targetLeftLeg += -0.14 * idleW; targetRightLeg += -0.14 * idleW;
                  targetLeftKnee += 0.36 * idleW; targetRightKnee += 0.36 * idleW;
                  targetLeftArm += -0.34 * idleW; targetRightArm += -0.34 * idleW;
                  targetLeftArmZ = targetLeftArmZ * (1 - idleW) - 0.48 * idleW;
                  targetRightArmZ = targetRightArmZ * (1 - idleW) + 0.48 * idleW;
                  targetLeftElbow = targetLeftElbow * (1 - idleW) - 0.88 * idleW;
                  targetRightElbow = targetRightElbow * (1 - idleW) - 0.88 * idleW;
                  hopY += -0.018 * idleW;
                } else {
                  const breath = Math.sin(ts * 0.0028 + i * 1.1), sway = Math.sin(ts * 0.0016 + i * 1.7);
                  targetTorsoPitch += (0.04 + Math.max(0, breath) * 0.022) * idleW;
                  targetTorsoRoll += sway * 0.032 * idleW;
                  targetLeftKnee += (0.12 + Math.max(0, sway) * 0.05) * idleW; targetRightKnee += (0.12 + Math.max(0, -sway) * 0.05) * idleW;
                  targetLeftElbow = targetLeftElbow * (1 - idleW) - 0.32 * idleW; targetRightElbow = targetRightElbow * (1 - idleW) - 0.32 * idleW;
                  targetLeftArmZ = 0.14 * idleW + targetLeftArmZ * (1 - idleW); targetRightArmZ = -0.14 * idleW + targetRightArmZ * (1 - idleW);
                }
              }
            }
          }

          if (isPrimaryScorer) {
            const style = getNodeCelStyle(n);
            if (style === 'knee_slide') {
              if (celElapsedSec < 0.45) {
                // 走り出し（しっかり脚と腕を振る）
                n.walkPhase += safeDt * 17.5;
                const sw = Math.sin(n.walkPhase) * 0.92;
                targetLeftLeg = sw;
                targetRightLeg = -sw;
                targetLeftKnee = Math.max(0, Math.sin(n.walkPhase + 0.5)) * 0.85;
                targetRightKnee = Math.max(0, Math.sin(n.walkPhase + Math.PI + 0.5)) * 0.85;
                targetPitch = 0.24;
                targetLeftArm = -0.35;
                targetRightArm = -0.35;
                targetLeftArmZ = -1.15;
                targetRightArmZ = 1.15;
                hopY = Math.abs(Math.sin(n.walkPhase)) * 0.045;
              } else if (celElapsedSec < 2.05) {
                // 膝スライディングで芝を滑りながら両手を広げて反る
                targetPitch = -0.24;
                targetRoll = Math.sin(ts * 0.008) * 0.06;
                targetLeftLeg = -1.08;
                targetRightLeg = -1.08;
                targetLeftKnee = 1.68;
                targetRightKnee = 1.68;
                targetLeftArm = -0.32;
                targetRightArm = -0.32;
                targetLeftArmZ = -1.55;
                targetRightArmZ = 1.55;
                hopY = -0.058;
              } else {
                // 立ち上がって両拳を突き上げジャンプ（余韻）
                hopY = Math.abs(Math.sin(ts * 0.014)) * 0.11;
                targetPitch = -0.08;
                targetRoll = 0;
                targetLeftLeg = 0.08;
                targetRightLeg = -0.08;
                targetLeftKnee = 0.15;
                targetRightKnee = 0.15;
                targetLeftArm = -2.45 + Math.sin(ts * 0.016) * 0.30;
                targetRightArm = -2.45 - Math.sin(ts * 0.016) * 0.30;
                targetLeftArmZ = -0.26;
                targetRightArmZ = 0.26;
              }
            } else if (style === 'airplane') {
              n.walkPhase += safeDt * 16.0;
              const sw = Math.sin(n.walkPhase) * 0.85;
              targetLeftLeg = sw;
              targetRightLeg = -sw;
              targetLeftKnee = Math.max(0, Math.sin(n.walkPhase + 0.5)) * 0.72;
              targetRightKnee = Math.max(0, Math.sin(n.walkPhase + Math.PI + 0.5)) * 0.72;
              targetPitch = 0.24;
              targetRoll = Math.sin(ts * 0.0065 + i) * 0.30;
              targetLeftArm = 0.05;
              targetRightArm = 0.05;
              targetLeftArmZ = -1.64;
              targetRightArmZ = 1.64;
              hopY = Math.abs(Math.sin(n.walkPhase)) * 0.05;
            } else if (style === 'jump_open') {
              const p = (celElapsedSec % 1.25) / 1.25;
              if (p < 0.46) {
                const jp = Math.sin((p / 0.46) * Math.PI);
                hopY = Math.max(hopY, jp * 0.22);
                targetLeftArmZ = -2.25;
                targetRightArmZ = 2.25;
                targetLeftArm = -0.28;
                targetRightArm = -0.28;
                targetLeftKnee = 0.25;
                targetRightKnee = 0.25;
              } else {
                targetPitch = -0.16;
                targetLeftArmZ = -1.10;
                targetRightArmZ = 1.10;
                targetLeftArm = 0.52;
                targetRightArm = 0.52;
                targetLeftKnee = 0.24;
                targetRightKnee = 0.24;
                hopY = -0.015;
              }
            } else if (style === 'fist_pump') {
              hopY = Math.max(hopY, Math.abs(Math.sin(ts * 0.013 + i)) * 0.10);
              targetPitch = -0.08;
              targetRightArm = -2.35 + Math.sin(ts * 0.018) * 0.48;
              targetRightArmZ = -0.20;
              targetRightElbow = -0.95;
              targetLeftArm = -1.45 + Math.cos(ts * 0.018) * 0.42;
              targetLeftArmZ = 0.22;
              targetLeftElbow = -0.88;
            } else {
              // thank_sky（天を仰いで余韻に浸る→途中から拳を掲げる）
              if (celElapsedSec < 2.2) {
                targetPitch = -0.10;
                targetTorsoPitch = -0.18 + Math.sin(ts * 0.005) * 0.04;
                targetHeadPitch = -0.34;
                overrideHeadGaze = true;
                targetRoll = Math.sin(ts * 0.0035) * 0.08;
                targetLeftArm = -2.62;
                targetRightArm = -2.62;
                targetLeftArmZ = -0.38;
                targetRightArmZ = 0.38;
                targetLeftKnee = 0.12;
                targetRightKnee = 0.12;
                hopY = 0;
              } else {
                hopY = Math.abs(Math.sin(ts * 0.012)) * 0.08;
                targetPitch = -0.10;
                targetLeftArm = -2.35;
                targetRightArm = -2.35 + Math.sin(ts * 0.016) * 0.32;
                targetLeftArmZ = -0.45;
                targetRightArmZ = 0.45;
              }
            }
          } else if (isTeammateCelebrate) {
            if (celMoveSpeed > 0.32) {
              // 得点者へ駆け寄る間は全力ランモーション＋片腕上げ
              n.walkPhase += safeDt * 15.5;
              const sw = Math.sin(n.walkPhase) * 0.85;
              targetLeftLeg = sw;
              targetRightLeg = -sw;
              targetLeftKnee = Math.max(0, Math.sin(n.walkPhase + 0.5)) * 0.78;
              targetRightKnee = Math.max(0, Math.sin(n.walkPhase + Math.PI + 0.5)) * 0.78;
              targetPitch = 0.18;
              targetRightArm = -2.15 + Math.sin(ts * 0.014 + i) * 0.25;
              targetRightArmZ = -0.22;
              targetLeftArm = -sw * 0.75;
              hopY = Math.abs(Math.sin(n.walkPhase)) * 0.042;
            } else {
              // 到着したら跳ねて祝福の輪
              hopY = Math.max(hopY, Math.abs(Math.sin(ts * 0.014 + i * 0.85)) * 0.11);
              if ((i % 2) === 0) {
                targetLeftArmZ = -2.25;
                targetRightArmZ = 2.25;
                targetLeftArm = -0.25;
                targetRightArm = -0.25;
              } else {
                targetRightArm = -2.38 + Math.sin(ts * 0.017 + i) * 0.40;
                targetRightArmZ = -0.20;
                targetLeftArm = -0.35;
                targetLeftArmZ = 0.22;
              }
            }
          } else if (match3d.fullTimeHold) {
            // 試合終了ホイッスル後：最後のプレー位置のまま勝者は穏やかなガッツポーズ、敗者は肩を落とす
            const wSide = match3d.fullTimeWinnerSide || 'draw';
            if (wSide === n.side) {
              const pulse = Math.sin(ts * 0.0055 + i * 1.1) * 0.14;
              targetPitch = -0.04;
              targetTorsoPitch = -0.06;
              targetLeftArm = -2.15 + pulse;
              targetRightArm = -2.20 - pulse;
              targetLeftArmZ = -0.35;
              targetRightArmZ = 0.35;
              targetLeftElbow = -0.35;
              targetRightElbow = -0.35;
              hopY = Math.max(0, Math.sin(ts * 0.006 + i * 0.9)) * 0.022;
            } else if (wSide !== 'draw') {
              targetPitch = 0.08;
              targetTorsoPitch = 0.18;
              targetHeadPitch = 0.30;
              overrideHeadGaze = true;
              targetLeftArm = 0.18;
              targetRightArm = 0.18;
              targetLeftArmZ = 0.08;
              targetRightArmZ = -0.08;
              targetLeftElbow = -0.18;
              targetRightElbow = -0.18;
            } else {
              // 引き分け：両手を腰付近で息を整える自然な佇み
              targetTorsoPitch = 0.08;
              targetHeadPitch = 0.10;
              targetLeftArm = -0.10;
              targetRightArm = -0.10;
              targetLeftArmZ = -0.32;
              targetRightArmZ = 0.32;
              targetLeftElbow = -0.82;
              targetRightElbow = -0.82;
            }
          } else if (isConcedingReaction) {
            // 失点側のうなだれ（肩を落として首を垂れる）
            targetPitch = 0.10;
            targetTorsoPitch = 0.22;
            targetHeadPitch = 0.36;
            overrideHeadGaze = true;
            targetRoll = 0;
            targetLeftArm = 0.22;
            targetRightArm = 0.22;
            targetLeftArmZ = 0.10;
            targetRightArmZ = -0.10;
            targetLeftElbow = -0.30;
            targetRightElbow = -0.30;
            targetLeftKnee = 0.18;
            targetRightKnee = 0.18;
            hopY = -0.014;
          }

          // 表情テクスチャ動的切替＆自然なまばたき（気合 / 笑顔 / 悔しがり / 通常・キャッシュ共有で負荷ゼロ）
          if (n.faceMesh && match3d.getSharedFaceMat) {
            let desiredExpr = 'normal';
            if (isPrimaryScorer || isTeammateCelebrate) {
              desiredExpr = 'happy';
            } else if (isConcedingReaction || act === 'miss_react') {
              desiredExpr = 'frustrated';
            } else if (
              act === 'power_long' || act === 'long_kick' || act === 'curve_kick' || act === 'pinpoint_cross'
              || act === 'volley' || act === 'acrobatic_volley' || act === 'header' || act === 'kick'
              || act === 'slide_tackle' || act === 'block_lunge' || act === 'intercept_stretch'
              || act === 'double_touch' || act === 'scissors' || act === 'dive_l' || act === 'dive_r' || act === 'dive'
              || act === 'jump_save' || act === 'gk_1v1_spread' || (speedMps > 5.8 && !n.isGk)
            ) {
              desiredExpr = 'intense';
            }
            // 個体ごとにランダム周期（3.2〜6.8秒）で0.13秒の自然なまばたきを実行
            if (!n._nextBlinkTs) {
              n._nextBlinkTs = ts + 1400 + ((i * 733 + 419) % 3900);
              n._blinkUntilTs = 0;
            }
            let isBlinking = false;
            if (desiredExpr === 'normal' || desiredExpr === 'intense') {
              if (ts >= n._nextBlinkTs) {
                n._blinkUntilTs = ts + 130;
                n._nextBlinkTs = ts + 3200 + ((Math.floor(ts * 0.37) + i * 977) % 3600);
              }
              isBlinking = ts < (n._blinkUntilTs || 0);
            }
            const fh = n.facialHair || 'none';
            const bs = n.browStyle || 'normal';
            const fKey = `${fh}|${n.hairHex || '#1a1a1a'}|${bs}|${desiredExpr}|${isBlinking ? 'b1' : 'b0'}`;
            if (n._faceMatKey !== fKey) {
              n._faceExpr = desiredExpr;
              n._faceMatKey = fKey;
              const fMat = match3d.getSharedFaceMat(fh, n.hairHex || '#1a1a1a', bs, desiredExpr, isBlinking);
              if (fMat) n.faceMesh.material = fMat;
            }
          }

          // 足元の軽い芝煙パーティクル発生（スライディング・ダイブ着地・急ブレーキ・強キック・膝スラ祝福）
          if (match3d.turfDustParticles) {
            n._dustCd = (n._dustCd || 0) > 0 ? Math.max(0, n._dustCd - safeDt) : 0;
            const emitDust = (count, spread, lift, scaleMul) => {
              const pool = match3d.turfDustParticles;
              const pLen = pool.length;
              const wx = n.curX + (n._celOffX || 0);
              const wz = n.curZ + (n._celOffZ || 0);
              for (let di = 0; di < count; di++) {
                const slot = pool[match3d.turfDustCursor % pLen];
                match3d.turfDustCursor = (match3d.turfDustCursor + 1) % pLen;
                const ang = (di / Math.max(1, count)) * Math.PI * 2 + (ts * 0.013 + i * 1.7 + di * 2.1);
                const sp = spread * (0.55 + ((di * 37) % 10) * 0.06);
                slot.active = true;
                slot.x = wx + Math.cos(ang) * 0.06;
                slot.y = b.y + 0.025;
                slot.z = wz + Math.sin(ang) * 0.06;
                slot.vx = Math.cos(ang) * sp - (n.vx || 0) * 0.25;
                slot.vy = lift * (0.75 + ((di * 23) % 10) * 0.04);
                slot.vz = Math.sin(ang) * sp - (n.vz || 0) * 0.25;
                slot.age = 0;
                slot.life = 0.34 + ((di * 17) % 10) * 0.018;
                slot.baseScale = scaleMul * (0.85 + ((di * 19) % 10) * 0.04);
              }
            };
            const isKneeSlideNow = Boolean(isPrimaryScorer && getNodeCelStyle(n) === 'knee_slide' && celElapsedSec >= 0.45 && celElapsedSec < 1.95);
            if ((act === 'slide_tackle' || act === 'block_lunge' || isKneeSlideNow) && n._dustCd <= 0) {
              emitDust(2, 0.34, 0.32, 1.05);
              n._dustCd = 0.085;
            } else if ((act === 'dive_l' || act === 'dive_r' || act === 'dive') && (n._diveElapsed || 0) > 0.36 && (n._diveElapsed || 0) < 0.56 && n._dustCd <= 0) {
              emitDust(4, 0.48, 0.36, 1.15);
              n._dustCd = 0.45;
            } else if (
              (act === 'power_long' || act === 'long_kick' || act === 'curve_kick' || act === 'pinpoint_cross' || act === 'volley' || act === 'acrobatic_volley')
              && (n._kickElapsed || 0) > 0.04 && (n._kickElapsed || 0) < 0.18 && n._dustCd <= 0
            ) {
              emitDust(3, 0.40, 0.30, 0.92);
              n._dustCd = 0.35;
            } else if (
              ((act === 'double_touch' || act === 'scissors') || ((n._brakeSmooth || 0) > 0.58 && speedMps > 3.2))
              && n._dustCd <= 0
            ) {
              emitDust(2, 0.30, 0.24, 0.80);
              n._dustCd = 0.22;
            }
          }

          // ボール視線追従（試合前入場・整列中は正面を向かせるため抑制）
          if (!overrideHeadGaze && !isCelebrating && !isPrematchIntroNow) {
            const gazeDx = match3d.ballCurX - curWX;
            const gazeDz = match3d.ballCurZ - curWZ;
            const gazeHoriz = Math.hypot(gazeDx, gazeDz);
            if (gazeHoriz > 0.14) {
              const ballYaw = Math.atan2(gazeDx, gazeDz);
              let relYaw = ballYaw - ((typeof n.yaw === 'number' ? n.yaw : 0) + (n.torsoYaw || 0));
              while (relYaw > Math.PI) relYaw -= Math.PI * 2;
              while (relYaw < -Math.PI) relYaw += Math.PI * 2;
              const absRel = Math.abs(relYaw);
              const gazeW = absRel <= 1.25 ? 1.0 : Math.max(0, 1.0 - (absRel - 1.25) / 1.0);
              targetHeadYaw = Math.max(-0.68, Math.min(0.68, relYaw)) * gazeW;
              const ballCurY = (match3d.ballMesh && match3d.ballMesh.position) ? match3d.ballMesh.position.y : (b.y + 0.052);
              const eyeY = b.y + hopY + 0.42;
              const rawHeadPitch = -Math.atan2(ballCurY - eyeY, Math.max(0.45, gazeHoriz));
              targetHeadPitch = Math.max(-0.36, Math.min(0.24, rawHeadPitch)) * gazeW;
            }
          }

          // 2次スプリング・ダンパー補間（GLB選手はバンクと視線3変数のみ軽量追従、ミニリグは全身バネ物理を実行）
          let curHopY = 0;
          let sy = 1.0;
          let sxz = 1.0;
          let limbOmega = 21.0;
          let springZeta = 0.84;
          let limbEase = 1 - Math.exp(-21.0 * safeDt);
          let stepSpring = null;
          if (n.isGlbPlayer) {
            const glbEase = 1 - Math.exp(-14.0 * safeDt);
            n.tiltZ = (n.tiltZ || 0) + (targetRoll - (n.tiltZ || 0)) * glbEase;
            n.headYaw = (n.headYaw || 0) + (targetHeadYaw - (n.headYaw || 0)) * glbEase;
            n.headPitch = (n.headPitch || 0) + (targetHeadPitch - (n.headPitch || 0)) * glbEase;
          } else {
            const inSpecialAct = isSpecialActName(act);
            let bodyOmega = inSpecialAct ? 22.0 : 15.0;
            limbOmega = inSpecialAct ? 28.0 : 21.0;
            let hopOmega = (act === 'header' || (act === '__pre_kick__' && n.preKickAct === 'header')) ? 30.0 : (inSpecialAct ? 24.0 : 18.0);
            springZeta = inSpecialAct ? 0.78 : 0.84;
            if ((n._actBlendTimer || 0) > 0) {
              n._actBlendTimer = Math.max(0, n._actBlendTimer - safeDt);
              if (n._actBlendKind === 'attack') { bodyOmega = 26.0; limbOmega = 32.0; hopOmega = Math.max(hopOmega, 26.0); springZeta = 0.76; }
              else if (n._actBlendKind === 'release') { bodyOmega = 13.0; limbOmega = 16.0; hopOmega = 15.0; springZeta = 0.90; }
            }
            const sv = n._springVel || (n._springVel = {});
            const subSteps = safeDt > 0.022 ? 2 : 1;
            const hDt = Math.min(0.020, safeDt / subSteps);
            stepSpring = (key, cur, tgt, omega, zeta) => {
              let x = (typeof cur === 'number' && Number.isFinite(cur)) ? cur : tgt;
              let v = (typeof sv[key] === 'number' && Number.isFinite(sv[key])) ? sv[key] : 0;
              const k = omega * omega;
              const c = 2 * zeta * omega;
              for (let si = 0; si < subSteps; si++) {
                const acc = (tgt - x) * k - v * c;
                v += acc * hDt;
                x += v * hDt;
              }
              sv[key] = v;
              return x;
            };

            const prevHop = typeof n.curHopY === 'number' ? n.curHopY : 0;
            n.curHopY = stepSpring('hopY', prevHop, hopY, hopOmega, 0.80);
            curHopY = Math.max(-0.115, Math.min(0.38, n.curHopY));
            const hopVel = sv.hopY || 0;

            n.tiltX = stepSpring('tiltX', n.tiltX, targetPitch, bodyOmega, springZeta);
            n.tiltZ = stepSpring('tiltZ', n.tiltZ, targetRoll, bodyOmega, springZeta);
            n.pelvisYaw = stepSpring('pelvisYaw', n.pelvisYaw || 0, targetPelvisYaw, bodyOmega, springZeta);
            n.torsoYaw = stepSpring('torsoYaw', n.torsoYaw || 0, targetTorsoYaw, bodyOmega, springZeta);
            n.torsoPitch = stepSpring('torsoPitch', n.torsoPitch || 0, targetTorsoPitch, bodyOmega, springZeta);
            n.torsoRoll = stepSpring('torsoRoll', n.torsoRoll || 0, targetTorsoRoll, bodyOmega, springZeta);

            // 大きな頭のセカンダリ遅れ揺れ（着地・加減速・振り抜きに柔らかく遅れて追従し生き生き感を演出）
            const secHeadPitchOff = overrideHeadGaze ? 0 : Math.max(-0.18, Math.min(0.18, -hopVel * 0.14 - (sv.torsoPitch || 0) * 0.035));
            const secHeadRollOff = Math.max(-0.16, Math.min(0.16, -(sv.tiltZ || 0) * 0.04));
            n.headYaw = stepSpring('headYaw', n.headYaw || 0, targetHeadYaw, 15.5, 0.78);
            n.headPitch = stepSpring('headPitch', n.headPitch || 0, targetHeadPitch + secHeadPitchOff, 14.5, 0.72);
            n.headRoll = stepSpring('headRoll', n.headRoll || 0, targetHeadRoll + secHeadRollOff, 14.0, 0.72);

            // スクワッシュ＆ストレッチ（着地速度にも連動して一瞬グッと弾む）
            const landSquash = (prevHop > 0.025 && curHopY <= 0.015 && hopVel < -0.35) ? Math.max(-0.12, hopVel * 0.09) : 0;
            const clampedSquashTgt = Math.max(0.84, Math.min(1.14, targetSquashY + landSquash));
            n.curSquashY = stepSpring('squashY', n.curSquashY || 1.0, clampedSquashTgt, 20.0, 0.68);
            sy = Math.max(0.84, Math.min(1.15, n.curSquashY));
            sxz = 1.0 / Math.sqrt(sy);
            limbEase = 1 - Math.exp(-limbOmega * safeDt);
          }

          let glbExtraHopY = 0;
          if (n.isGlbPlayer && n.mixer && n.actions) {
            // 骨格ボーン付きGLB選手：全43クリップを自然速度同期・ヒステリシス・位相引継ぎ・__pre_kick__先行タメで制御
            let clipName = 'idle';
            let clipSpeed = 1.0;
            let clipFade = 0.14;
            let loopOnce = false;
            const isDribNow = Boolean((showAsHolder || act === 'cut_in') && !n.isGk && speedMps > 0.55);

            // 体の正面向き(yaw)と実移動ベクトル(stepX, stepZ)の内積・外積で前／横左／横右／後退を判定
            const bodyYaw = n.yaw || 0;
            const bodyFwdX = Math.sin(bodyYaw);
            const bodyFwdZ = Math.cos(bodyYaw);
            const bodyLeftX = Math.cos(bodyYaw);
            const bodyLeftZ = -Math.sin(bodyYaw);
            const stepLenW = Math.hypot(stepX, stepZ);
            const actWorldSpd = stepLenW / safeDt;
            const hScaleGlb = (n.rig && n.rig.scale && n.rig.scale.y > 0.1) ? n.rig.scale.y : 1.0;
            const mvNormX = stepLenW > 1e-4 ? (stepX / stepLenW) : bodyFwdX;
            const mvNormZ = stepLenW > 1e-4 ? (stepZ / stepLenW) : bodyFwdZ;
            const moveDotFwd = mvNormX * bodyFwdX + mvNormZ * bodyFwdZ;
            const moveDotLeft = mvNormX * bodyLeftX + mvNormZ * bodyLeftZ;
            const isAtkTeamNow = Boolean(curHolderNode && curHolderNode.side === n.side);
            const ballCurYNow = (match3d.ballMesh && match3d.ballMesh.position) ? match3d.ballMesh.position.y : (b.y + 0.05);
            const hasClip = (cname) => Boolean(n.actions[cname]);

            // GLB実測ストライド基準の自然ワールド速度テーブル（足滑り・空回りを最小化）
            const NAT_WORLD_SPD = {
              walk: 0.282, jog: 0.185, run: 0.295, sprint: 0.506,
              dribble: 0.180, strafe_l: 0.360, strafe_r: 0.290, backpedal: 0.240,
              gk_sidestep_l: 0.240, gk_sidestep_r: 0.240
            };
            const syncLocoSpeed = (cname, minSp = 0.68, maxSp = 1.65) => {
              const nat = NAT_WORLD_SPD[cname] || 0.28;
              return Math.max(minSp, Math.min(maxSp, actWorldSpd / Math.max(0.08, nat * hScaleGlb)));
            };
            const resolveKickClip = (kAct) => {
              if (kAct === 'header') {
                const useStandH = hasClip('header_stand') && (ballCurYNow < b.y + 0.58) && speedMps < 2.2;
                return useStandH ? 'header_stand' : 'header';
              }
              if (kAct === 'acrobatic_volley') return hasClip('volley_scissor') ? 'volley_scissor' : 'volley';
              if (kAct === 'volley') return 'volley';
              if (kAct === 'one_touch' || kAct === 'chip') {
                const qName = kickIsLeftFoot ? 'kick_quick_l' : 'kick_quick_r';
                return hasClip(qName) ? qName : (kickIsLeftFoot ? 'pass_l' : 'pass_r');
              }
              if (kAct === 'through_pass' || kAct === 'intercept_stretch') return kickIsLeftFoot ? 'pass_l' : 'pass_r';
              if (kAct === 'low_punt') {
                const pName = kickIsLeftFoot ? 'kick_power_l' : 'kick_power_r';
                return (n.isGk && hasClip('gk_drop_kick')) ? 'gk_drop_kick' : (hasClip(pName) ? pName : (kickIsLeftFoot ? 'kick_l' : 'kick_r'));
              }
              if (kAct === 'power_long' || kAct === 'long_kick' || kAct === 'pinpoint_cross') {
                const pName = kickIsLeftFoot ? 'kick_power_l' : 'kick_power_r';
                return hasClip(pName) ? pName : (kickIsLeftFoot ? 'kick_l' : 'kick_r');
              }
              const pName = kickIsLeftFoot ? 'kick_power_l' : 'kick_power_r';
              const rName = kickIsLeftFoot ? 'kick_l' : 'kick_r';
              return (speedMps < 3.4 && hasClip(pName)) ? pName : rName;
            };

            // 通常移動時の瞬間的な後退・横移動点滅を防ぐ継続タイマー
            const wantsLatBack = (!isDefJockey && !n.isGk && !isDribNow && speedMps >= 0.55 && speedMps < 3.6 && (moveDotFwd < -0.55 || Math.abs(moveDotLeft) > 0.65));
            n._latMoveHoldSec = wantsLatBack ? Math.min(0.4, (n._latMoveHoldSec || 0) + safeDt) : 0;

            if (isPrematchIntroNow) {
              // 試合前入場・整列・散開中：GKも含め全22選手が自然な直立歩行／ジョグ／直立待機を使用（GK構え・横ステップを抑止）
              if (speed < 0.08) {
                clipName = 'idle';
                clipSpeed = 0.88;
                clipFade = 0.22;
              } else if (speed < 0.95) {
                clipName = 'walk';
                clipSpeed = Math.max(0.72, Math.min(1.38, speed / 0.42));
                clipFade = 0.16;
              } else {
                clipName = 'jog';
                clipSpeed = Math.max(0.82, Math.min(1.35, speed / 1.05));
                clipFade = 0.16;
              }
            } else if (match3d.fullTimeHold) {
              const wSideFt = match3d.fullTimeWinnerSide || 'draw';
              clipName = wSideFt === n.side ? 'celebrate' : (wSideFt !== 'draw' ? 'defeat' : 'idle');
              clipSpeed = wSideFt === n.side ? 0.85 : 0.75;
              clipFade = 0.25;
            } else if (isGoalCelebration) {
              if (isPrimaryScorer || isTeammateCelebrate || isGoalSide) {
                // ホールド中に凍結した古い speedMps を使わず、実描画座標変位 celMoveSpeed のみで走行/歓喜を判定
                const celSpdMps = celMoveSpeed * worldToMeters;
                const celStyle = isPrimaryScorer ? getNodeCelStyle(n) : '';
                if (isPrimaryScorer) {
                  if (celStyle === 'knee_slide') {
                    if (celElapsedSec < 0.42) {
                      clipName = 'sprint'; clipSpeed = 1.15;
                    } else if (celElapsedSec < 1.75) {
                      clipName = 'idle'; clipSpeed = 0.5;
                    } else {
                      clipName = 'celebrate'; clipSpeed = 1.12;
                    }
                  } else if (celStyle === 'airplane') {
                    if (celElapsedSec < 1.70 && celSpdMps > 0.75) {
                      clipName = 'run'; clipSpeed = Math.max(0.92, Math.min(1.30, celSpdMps / 3.8));
                    } else {
                      clipName = 'celebrate'; clipSpeed = 1.10;
                    }
                  } else if (celStyle === 'jump_open') {
                    if (celElapsedSec < 0.45 && celSpdMps > 0.9) {
                      clipName = 'run'; clipSpeed = 1.12;
                    } else {
                      clipName = 'idle'; clipSpeed = 0.6;
                    }
                  } else if (celStyle === 'fist_pump' || celStyle === 'thank_sky') {
                    if (celSpdMps > 1.35) {
                      clipName = 'run'; clipSpeed = 1.08;
                    } else {
                      clipName = 'idle'; clipSpeed = 0.65;
                    }
                  } else {
                    clipName = celSpdMps > 1.35 ? 'run' : 'celebrate';
                    clipSpeed = 1.12;
                  }
                } else {
                  // 味方・遠方チームメイト：駆け寄り時は走行、停止後は3パターン（両手celebrate／片手ガッツ／両手広げ）に分散
                  if (celSpdMps > 3.6) {
                    clipName = 'sprint';
                    clipSpeed = Math.max(0.95, Math.min(1.30, celSpdMps / 5.5));
                  } else if (celSpdMps > 1.35) {
                    clipName = 'run';
                    clipSpeed = Math.max(0.88, Math.min(1.28, celSpdMps / 3.8));
                  } else {
                    const mateVar = i % 3;
                    if (mateVar === 0) {
                      clipName = 'celebrate';
                      clipSpeed = 1.02 + (i % 4) * 0.06;
                    } else {
                      clipName = 'idle';
                      clipSpeed = 0.75;
                    }
                  }
                }
              } else if (n.isGk && (act === 'dive_l' || act === 'dive_r' || act === 'dive')) {
                const useLeftDiveG = typeof n._diveGlbLeft === 'boolean' ? n._diveGlbLeft : (act === 'dive_l');
                clipName = useLeftDiveG ? 'gk_dive_l' : 'gk_dive_r';
                clipSpeed = 1.15;
                loopOnce = true;
              } else {
                clipName = 'defeat';
                clipSpeed = 0.85;
              }
              clipFade = 0.14;
            } else if (act === '__pre_kick__') {
              // キック前タメ：本キックと同じクリップを先行再生し、ボール離脱瞬間にインパクトへ自然連結させる
              const pkTarget = n.preKickAct || 'kick';
              clipName = resolveKickClip(pkTarget);
              clipSpeed = (pkTarget === 'header' || pkTarget === 'volley' || pkTarget === 'acrobatic_volley') ? 1.10 : 1.05;
              clipFade = 0.08;
              loopOnce = true;
            } else if (act === 'throw_hold') {
              clipName = 'throw_hold'; clipSpeed = 0.90; clipFade = 0.12;
            } else if (act === 'throw') {
              clipName = (n.isGk && hasClip('gk_throw')) ? 'gk_throw' : 'throw';
              clipSpeed = n.isGk ? 1.25 : 1.30; clipFade = 0.08; loopOnce = true;
            } else if (act === 'dive_l' || act === 'dive_r' || act === 'dive') {
              const useLeftDive = typeof n._diveGlbLeft === 'boolean' ? n._diveGlbLeft : (act === 'dive_l');
              clipName = useLeftDive ? 'gk_dive_l' : 'gk_dive_r';
              clipSpeed = 1.18; clipFade = 0.07; loopOnce = true;
            } else if (act === 'jump_save') {
              clipName = hasClip('gk_catch_high') ? 'gk_catch_high' : 'gk_dive_r';
              clipSpeed = 1.22; clipFade = 0.07; loopOnce = true;
            } else if (act === 'gk_1v1_spread') {
              clipName = hasClip('gk_body_block') ? 'gk_body_block' : 'gk_dive_r';
              clipSpeed = 1.20; clipFade = 0.07; loopOnce = true;
            } else if (act === 'block_lunge') {
              clipName = hasClip('block_lunge') ? 'block_lunge' : 'slide_tackle';
              clipSpeed = 1.25; clipFade = 0.07; loopOnce = true;
            } else if (act === 'slide_tackle') {
              clipName = 'slide_tackle'; clipSpeed = 1.25; clipFade = 0.07; loopOnce = true;
            } else if (act === 'header') {
              clipName = resolveKickClip('header');
              clipSpeed = 1.25; clipFade = 0.07; loopOnce = true;
            } else if (act === 'acrobatic_volley' || act === 'volley') {
              clipName = resolveKickClip(act);
              clipSpeed = act === 'acrobatic_volley' ? 1.22 : 1.25; clipFade = 0.07; loopOnce = true;
            } else if (act === 'double_touch') {
              clipName = 'double_touch'; clipSpeed = 1.08; clipFade = 0.06; loopOnce = true;
            } else if (act === 'scissors' || act === 'feint') {
              clipName = 'scissors'; clipSpeed = 1.24; clipFade = 0.06; loopOnce = true;
            } else if (act === 'trap') {
              if (n.isGk) {
                // GKは空中球／バウンド球のみ手キャッチ・スクープ、低い足元バックパス等は足トラップ
                const isAirOrShotBall = (ballCurYNow > b.y + 0.14) || isBallInFlight;
                if (!isAirOrShotBall) {
                  clipName = 'trap';
                  clipSpeed = 1.25;
                } else {
                  clipName = (ballCurYNow < b.y + 0.24 && hasClip('gk_scoop'))
                    ? 'gk_scoop'
                    : (hasClip('gk_catch') ? 'gk_catch' : 'trap');
                  clipSpeed = 1.20;
                }
              } else {
                clipName = 'trap';
                clipSpeed = 1.30;
              }
              clipFade = 0.08; loopOnce = true;
            } else if (act === 'miss_react') {
              clipName = 'defeat'; clipSpeed = 0.95; clipFade = 0.16;
            } else if (
              act === 'one_touch' || act === 'chip' || act === 'through_pass' || act === 'intercept_stretch'
              || act === 'low_punt' || act === 'power_long' || act === 'long_kick' || act === 'pinpoint_cross'
              || act === 'kick' || act === 'curve_kick'
            ) {
              clipName = resolveKickClip(act);
              clipSpeed = (act === 'through_pass' || act === 'intercept_stretch') ? 1.35 : 1.26;
              clipFade = 0.06; loopOnce = true;
            } else if (n.isGk && !showAsHolder) {
              // GK移動：ゴールライン上の横スライド／後退／構えを専用モキャップで出し分け
              if (speedMps < 0.38) {
                clipName = 'gk_ready'; clipSpeed = 0.95; clipFade = 0.16;
              } else if (Math.abs(moveDotLeft) > 0.45 && speedMps < 5.6) {
                const ss = moveDotLeft > 0 ? 'gk_sidestep_l' : 'gk_sidestep_r';
                clipName = hasClip(ss) ? ss : 'gk_ready';
                clipSpeed = syncLocoSpeed(clipName, 0.75, 1.60);
                clipFade = 0.12;
              } else if (moveDotFwd < -0.45 && speedMps < 5.2 && hasClip('backpedal')) {
                clipName = 'backpedal';
                clipSpeed = syncLocoSpeed('backpedal', 0.75, 1.50);
                clipFade = 0.14;
              } else if (speedMps < 2.2) {
                clipName = 'gk_ready'; clipSpeed = 1.05; clipFade = 0.16;
              } else if (speedMps < 4.5) {
                clipName = 'jog'; clipSpeed = syncLocoSpeed('jog', 0.85, 1.55); clipFade = 0.14;
              } else {
                clipName = 'sprint'; clipSpeed = syncLocoSpeed('sprint', 0.92, 1.48); clipFade = 0.12;
              }
            } else if (isDefJockey) {
              // 守備ジョッキー：保持者に正対したまま後退・横スライド・構えを8方向で出し分け
              if (speedMps < 0.45) {
                clipName = 'jockey'; clipSpeed = 0.92; clipFade = 0.16;
              } else if (moveDotFwd < -0.45 && hasClip('backpedal')) {
                clipName = 'backpedal';
                clipSpeed = syncLocoSpeed('backpedal', 0.75, 1.55);
                clipFade = 0.13;
              } else if (Math.abs(moveDotLeft) > 0.45) {
                const st = moveDotLeft > 0 ? 'strafe_l' : 'strafe_r';
                clipName = hasClip(st) ? st : 'jockey';
                clipSpeed = syncLocoSpeed(clipName, 0.75, 1.55);
                clipFade = 0.13;
              } else if (speedMps > 3.1) {
                clipName = 'jog';
                clipSpeed = syncLocoSpeed('jog', 0.84, 1.55);
                clipFade = 0.14;
              } else {
                clipName = 'jockey';
                clipSpeed = Math.max(0.80, Math.min(1.45, 0.72 + speedMps * 0.18));
                clipFade = 0.14;
              }
            } else if (isDribNow) {
              // 高速スプリントドリブル時は run/sprint へ段階移行し、dribbleクリップの氷上滑走を解消
              const prevC = n.curClipName;
              const hiSprintDrib = prevC === 'sprint' ? 5.65 : 6.15;
              const hiRunDrib = prevC === 'run' ? 3.85 : 4.35;
              if (speedMps >= hiSprintDrib) {
                clipName = 'sprint';
                clipSpeed = syncLocoSpeed('sprint', 0.92, 1.52);
                clipFade = 0.11;
              } else if (speedMps >= hiRunDrib) {
                clipName = 'run';
                clipSpeed = syncLocoSpeed('run', 0.88, 1.58);
                clipFade = 0.12;
              } else {
                clipName = 'dribble';
                clipSpeed = syncLocoSpeed('dribble', 0.78, 1.62);
                clipFade = 0.12;
              }
            } else {
              // ヒステリシス付き速度帯遷移（idle <-> walk <-> jog <-> run <-> sprint の境界チャタリングを防止）
              const prevC = n.curClipName;
              const idleThresh = (prevC === 'idle' || prevC === 'idle_offense') ? 0.55 : 0.34;
              const walkMax = prevC === 'walk' ? 2.55 : 2.15;
              const jogMax = prevC === 'jog' ? 4.55 : 4.10;
              const runMax = prevC === 'run' ? 6.15 : 5.70;
              if (speedMps < idleThresh) {
                const isFwdRole = /^(ST|CF|LW|RW|AM|WG|SS)/i.test(n.role || '');
                const useOffIdle = hasClip('idle_offense') && (isAtkTeamNow || isFwdRole);
                clipName = useOffIdle ? 'idle_offense' : 'idle';
                clipSpeed = 0.92; clipFade = 0.20;
              } else if (n._latMoveHoldSec >= 0.12 && moveDotFwd < -0.55 && hasClip('backpedal')) {
                clipName = 'backpedal';
                clipSpeed = syncLocoSpeed('backpedal', 0.75, 1.52);
                clipFade = 0.15;
              } else if (n._latMoveHoldSec >= 0.12 && Math.abs(moveDotLeft) > 0.65 && hasClip(moveDotLeft > 0 ? 'strafe_l' : 'strafe_r')) {
                clipName = moveDotLeft > 0 ? 'strafe_l' : 'strafe_r';
                clipSpeed = syncLocoSpeed(clipName, 0.75, 1.52);
                clipFade = 0.15;
              } else if (speedMps < walkMax) {
                clipName = 'walk';
                clipSpeed = syncLocoSpeed('walk', 0.65, 1.45);
                clipFade = 0.16;
              } else if (speedMps < jogMax) {
                clipName = 'jog';
                clipSpeed = syncLocoSpeed('jog', 0.85, 1.62);
                clipFade = 0.14;
              } else if (speedMps < runMax) {
                clipName = 'run';
                clipSpeed = syncLocoSpeed('run', 0.88, 1.58);
                clipFade = 0.12;
              } else {
                clipName = 'sprint';
                clipSpeed = syncLocoSpeed('sprint', 0.92, 1.52);
                clipFade = 0.10;
              }
            }

            const LOCO_SYNC_MAP = {
              walk: true, jog: true, run: true, sprint: true, dribble: true,
              strafe_l: true, strafe_r: true, backpedal: true, gk_sidestep_l: true, gk_sidestep_r: true
            };
            const nextActObj = n.actions[clipName] || n.actions.idle;
            if (nextActObj) {
              const continueFromPreKick = Boolean(n._prevGlbAct === '__pre_kick__' && n.curClipName === clipName && loopOnce);
              const forceReplayOneShot = loopOnce && act !== n._prevGlbAct && !continueFromPreKick;
              if (n.curClipName !== clipName || forceReplayOneShot) {
                let syncNormTime = -1;
                if (!loopOnce && n.curAction && LOCO_SYNC_MAP[n.curClipName] && LOCO_SYNC_MAP[clipName]) {
                  const prevClip = n.curAction.getClip && n.curAction.getClip();
                  if (prevClip && prevClip.duration > 0.05) {
                    syncNormTime = ((n.curAction.time || 0) / prevClip.duration) % 1;
                    if (syncNormTime < 0) syncNormTime += 1;
                  }
                }
                if (n.curAction && n.curAction !== nextActObj) {
                  n.curAction.fadeOut(clipFade);
                }
                nextActObj.reset();
                if (syncNormTime >= 0) {
                  const nextClip = nextActObj.getClip && nextActObj.getClip();
                  if (nextClip && nextClip.duration > 0.05) {
                    nextActObj.time = syncNormTime * nextClip.duration;
                  }
                }
                nextActObj.setLoop(loopOnce ? THREE.LoopOnce : THREE.LoopRepeat, loopOnce ? 1 : Infinity);
                nextActObj.clampWhenFinished = loopOnce;
                nextActObj.setEffectiveTimeScale(clipSpeed);
                nextActObj.setEffectiveWeight(1.0);
                nextActObj.fadeIn(clipFade);
                nextActObj.play();
                n.curClipName = clipName;
                n.curAction = nextActObj;
              } else {
                nextActObj.setEffectiveTimeScale(clipSpeed);
              }
            }
            n._prevGlbAct = act;
            n.mixer.update(safeDt);

            // 高打点ヘディング／ハイボールジャンプセーブ時の動的ジャンプ補助（頭上の虚空ヘディングを解消）
            if ((clipName === 'header' || clipName === 'gk_catch_high') && (act === 'header' || act === 'jump_save' || act === '__pre_kick__')) {
              const bAirH = Math.max(0, Number(match3d.scriptBallHeight) || 0);
              const wantExtra = Math.max(0, Math.min(0.14, (bAirH - 0.44) * 0.72));
              if (wantExtra > 0.005) {
                const jArc = act === '__pre_kick__'
                  ? Math.sin(Math.min(1, n.preKickAlpha || 0.5) * Math.PI * 0.5)
                  : Math.sin(Math.min(1, (n._kickElapsed || 0) / 0.54) * Math.PI);
                glbExtraHopY = wantExtra * jArc;
              }
            }

            // ルート向き＋急旋回時の自然なバンク（飛行機セレブレーション時は左右に翼バンク）
            let glbBank = (isSpecialActName(act) || isGoalCelebration || match3d.fullTimeHold)
              ? 0
              : Math.max(-0.15, Math.min(0.15, n.tiltZ * 0.55));
            if (isGoalCelebration && isPrimaryScorer && getNodeCelStyle(n) === 'airplane' && celElapsedSec < 1.70 && (celMoveSpeed * worldToMeters) > 0.75) {
              glbBank = Math.sin(celElapsedSec * 5.0) * 0.28;
            }
            n.rig.rotation.set(0, n.yaw, glbBank);
            if (n.bodyRoot) {
              n.bodyRoot.rotation.set(0, 0, 0);
              n.bodyRoot.scale.set(1, 1, 1);
            }
            // アニメーション後の Head ボーンへ穏やかなボール視線追従を加算（ダイブ・タックル中は首ねじれ防止のため抑制）
            const suppressHeadTrack = overrideHeadGaze || isCelebrating || match3d.fullTimeHold
              || act === 'dive_l' || act === 'dive_r' || act === 'dive'
              || act === 'slide_tackle' || act === 'block_lunge' || act === 'volley' || act === 'acrobatic_volley';
            if (n.bones && n.bones.Head && !suppressHeadTrack) {
              n.bones.Head.rotation.y += Math.max(-0.42, Math.min(0.42, (n.headYaw || 0) * 0.65));
              n.bones.Head.rotation.x += Math.max(-0.22, Math.min(0.18, (n.headPitch || 0) * 0.55));
            }
            // GLB選手 5種ゴールセレブレーション＋味方3種バリエーション（ボーン方向slerpで破綻なく差別化）
            if (isGoalCelebration && n.bones && n.glbRoot && (isPrimaryScorer || isTeammateCelebrate || isGoalSide)) {
              const bn = n.bones;
              const rootG = n.glbRoot;
              const celSpdNow = celMoveSpeed * worldToMeters;
              if (isPrimaryScorer) {
                const st = getNodeCelStyle(n);
                if (st === 'knee_slide') {
                  if (celElapsedSec < 0.42) {
                    // 助走ダッシュ中：両腕を横に広げて勢いづけ
                    aimGlbBoneDir(bn.UpperArm_L, rootG, 0.90, -0.25, -0.25, 0.65);
                    aimGlbBoneDir(bn.ForeArm_L, rootG, 0.92, -0.15, -0.25, 0.65);
                    aimGlbBoneDir(bn.UpperArm_R, rootG, -0.90, -0.25, -0.25, 0.65);
                    aimGlbBoneDir(bn.ForeArm_R, rootG, -0.92, -0.15, -0.25, 0.65);
                  } else if (celElapsedSec < 1.75) {
                    // 本格膝スライディング：両膝を芝につけて反り、両腕を大きく左右へ広げる
                    const wIn = Math.min(1, (celElapsedSec - 0.42) / 0.14);
                    const wOut = Math.min(1, (1.75 - celElapsedSec) / 0.18);
                    const kw = Math.min(wIn, wOut);
                    if (bn.Hips) {
                      bn.Hips.position.y = bn.Hips.position.y * (1 - kw) + 0.120 * kw;
                    }
                    aimGlbBoneDir(bn.Spine, rootG, 0, 0.94, -0.34, kw * 0.85);
                    aimGlbBoneDir(bn.Chest, rootG, 0, 0.90, -0.44, kw * 0.90);
                    aimGlbBoneDir(bn.Head, rootG, 0, 0.86, -0.50, kw * 0.75);
                    aimGlbBoneDir(bn.Thigh_L, rootG, 0.18, -0.50, 0.84, kw * 0.96);
                    aimGlbBoneDir(bn.Shin_L, rootG, 0.14, -0.12, -0.98, kw * 0.96);
                    aimGlbBoneDir(bn.Thigh_R, rootG, -0.18, -0.50, 0.84, kw * 0.96);
                    aimGlbBoneDir(bn.Shin_R, rootG, -0.14, -0.12, -0.98, kw * 0.96);
                    aimGlbBoneDir(bn.UpperArm_L, rootG, 0.94, 0.28, -0.20, kw * 0.95);
                    aimGlbBoneDir(bn.ForeArm_L, rootG, 0.90, 0.40, -0.12, kw * 0.95);
                    aimGlbBoneDir(bn.UpperArm_R, rootG, -0.94, 0.28, -0.20, kw * 0.95);
                    aimGlbBoneDir(bn.ForeArm_R, rootG, -0.90, 0.40, -0.12, kw * 0.95);
                  }
                } else if (st === 'airplane') {
                  if (celElapsedSec < 1.70 && celSpdNow > 0.75) {
                    // 飛行機走り：両腕を真横水平にピンッと広げて滑空
                    const aw = Math.min(1, celElapsedSec / 0.16) * Math.min(1, (1.70 - celElapsedSec) / 0.22);
                    aimGlbBoneDir(bn.Chest, rootG, 0, 0.95, 0.30, aw * 0.55);
                    aimGlbBoneDir(bn.UpperArm_L, rootG, 0.99, 0.10, -0.10, aw * 0.96);
                    aimGlbBoneDir(bn.ForeArm_L, rootG, 0.99, 0.12, -0.12, aw * 0.96);
                    aimGlbBoneDir(bn.UpperArm_R, rootG, -0.99, 0.10, -0.10, aw * 0.96);
                    aimGlbBoneDir(bn.ForeArm_R, rootG, -0.99, 0.12, -0.12, aw * 0.96);
                  }
                } else if (st === 'jump_open') {
                  if (celElapsedSec >= 0.45 && celElapsedSec < 1.00) {
                    // ジャンプ上昇〜頂点：大きく跳び上がり胸前で両腕を溜める
                    const jp = (celElapsedSec - 0.45) / 0.55;
                    glbExtraHopY = Math.max(glbExtraHopY, Math.sin(jp * Math.PI) * 0.20);
                    aimGlbBoneDir(bn.UpperArm_L, rootG, 0.45, 0.25, 0.85, 0.88);
                    aimGlbBoneDir(bn.ForeArm_L, rootG, -0.35, 0.45, 0.82, 0.88);
                    aimGlbBoneDir(bn.UpperArm_R, rootG, -0.45, 0.25, 0.85, 0.88);
                    aimGlbBoneDir(bn.ForeArm_R, rootG, 0.35, 0.45, 0.82, 0.88);
                    aimGlbBoneDir(bn.Thigh_L, rootG, 0.22, -0.82, 0.52, 0.65);
                    aimGlbBoneDir(bn.Thigh_R, rootG, -0.22, -0.82, 0.52, 0.65);
                  } else if (celElapsedSec >= 1.00) {
                    // SIUUU着地決めポーズ：両脚を開いて踏ん張り、両腕を斜め下横へバッと開く
                    const sw = Math.min(1, (celElapsedSec - 1.00) / 0.14);
                    aimGlbBoneDir(bn.Chest, rootG, 0, 0.94, -0.34, sw * 0.85);
                    aimGlbBoneDir(bn.Head, rootG, 0, 0.92, -0.38, sw * 0.65);
                    aimGlbBoneDir(bn.Thigh_L, rootG, 0.34, -0.92, 0.18, sw * 0.88);
                    aimGlbBoneDir(bn.Shin_L, rootG, 0.28, -0.95, -0.10, sw * 0.88);
                    aimGlbBoneDir(bn.Thigh_R, rootG, -0.34, -0.92, 0.18, sw * 0.88);
                    aimGlbBoneDir(bn.Shin_R, rootG, -0.28, -0.95, -0.10, sw * 0.88);
                    aimGlbBoneDir(bn.UpperArm_L, rootG, 0.88, -0.42, -0.22, sw * 0.96);
                    aimGlbBoneDir(bn.ForeArm_L, rootG, 0.84, -0.50, -0.22, sw * 0.96);
                    aimGlbBoneDir(bn.UpperArm_R, rootG, -0.88, -0.42, -0.22, sw * 0.96);
                    aimGlbBoneDir(bn.ForeArm_R, rootG, -0.84, -0.50, -0.22, sw * 0.96);
                  }
                } else if (st === 'fist_pump' && celSpdNow <= 1.35) {
                  // 片手突き上げガッツポーズ：右腕を天へ高々パンピング＋左腕を肘曲げ引き下ろし＋小ジャンプ
                  const ph = (ts * 0.011) + i;
                  const pump = Math.sin(ph);
                  glbExtraHopY = Math.max(glbExtraHopY, Math.abs(Math.sin(ph * 0.7)) * 0.065);
                  aimGlbBoneDir(bn.Chest, rootG, 0.08, 0.96, -0.24, 0.75);
                  aimGlbBoneDir(bn.UpperArm_R, rootG, -0.22, 0.94 + pump * 0.05, 0.16 + pump * 0.18, 0.95);
                  aimGlbBoneDir(bn.ForeArm_R, rootG, -0.15, 0.97, 0.14 + pump * 0.22, 0.95);
                  aimGlbBoneDir(bn.UpperArm_L, rootG, 0.52, -0.72 + pump * 0.18, 0.38, 0.90);
                  aimGlbBoneDir(bn.ForeArm_L, rootG, 0.18, 0.42 - pump * 0.25, 0.88, 0.90);
                } else if (st === 'thank_sky' && celSpdNow <= 1.35) {
                  // 天を仰ぐ感謝ポーズ：顔を空へ仰ぎ、両腕をV字に真っ直ぐ高く掲げる
                  const sway = Math.sin(ts * 0.004) * 0.08;
                  aimGlbBoneDir(bn.Chest, rootG, sway, 0.93, -0.36, 0.85);
                  aimGlbBoneDir(bn.Head, rootG, 0, 0.80, -0.60, 0.90);
                  aimGlbBoneDir(bn.UpperArm_L, rootG, 0.42, 0.89, 0.16, 0.95);
                  aimGlbBoneDir(bn.ForeArm_L, rootG, 0.36, 0.92, 0.14, 0.95);
                  aimGlbBoneDir(bn.UpperArm_R, rootG, -0.42, 0.89, 0.16, 0.95);
                  aimGlbBoneDir(bn.ForeArm_R, rootG, -0.36, 0.92, 0.14, 0.95);
                }
              } else if (celSpdNow > 1.35) {
                // 味方が駆け寄り中：片腕を高く挙げながら走る
                if ((i % 2) === 0) {
                  aimGlbBoneDir(bn.UpperArm_R, rootG, -0.32, 0.92, 0.20, 0.85);
                  aimGlbBoneDir(bn.ForeArm_R, rootG, -0.24, 0.95, 0.18, 0.85);
                } else {
                  aimGlbBoneDir(bn.UpperArm_L, rootG, 0.32, 0.92, 0.20, 0.85);
                  aimGlbBoneDir(bn.ForeArm_L, rootG, 0.24, 0.95, 0.18, 0.85);
                }
              } else {
                // 味方停止後：i % 3 === 0 はモキャップ celebrate、1 は片手ガッツポーズ、2 は両腕広げジャンプ歓喜
                const mateVar = i % 3;
                const mph = ts * 0.010 + i * 1.4;
                if (mateVar === 1) {
                  const mp = Math.sin(mph);
                  glbExtraHopY = Math.max(glbExtraHopY, Math.abs(Math.sin(mph * 0.65)) * 0.05);
                  const useLeftUp = (i % 2) === 1;
                  if (useLeftUp) {
                    aimGlbBoneDir(bn.UpperArm_L, rootG, 0.26, 0.94, 0.18 + mp * 0.18, 0.92);
                    aimGlbBoneDir(bn.ForeArm_L, rootG, 0.18, 0.96, 0.16 + mp * 0.20, 0.92);
                    aimGlbBoneDir(bn.UpperArm_R, rootG, -0.48, -0.78, 0.34, 0.85);
                    aimGlbBoneDir(bn.ForeArm_R, rootG, -0.18, 0.32, 0.92, 0.85);
                  } else {
                    aimGlbBoneDir(bn.UpperArm_R, rootG, -0.26, 0.94, 0.18 + mp * 0.18, 0.92);
                    aimGlbBoneDir(bn.ForeArm_R, rootG, -0.18, 0.96, 0.16 + mp * 0.20, 0.92);
                    aimGlbBoneDir(bn.UpperArm_L, rootG, 0.48, -0.78, 0.34, 0.85);
                    aimGlbBoneDir(bn.ForeArm_L, rootG, 0.18, 0.32, 0.92, 0.85);
                  }
                } else if (mateVar === 2) {
                  const mw = Math.sin(mph * 0.85) * 0.14;
                  glbExtraHopY = Math.max(glbExtraHopY, Math.abs(Math.sin(mph * 0.7)) * 0.055);
                  aimGlbBoneDir(bn.Chest, rootG, 0, 0.95, -0.28, 0.75);
                  aimGlbBoneDir(bn.UpperArm_L, rootG, 0.84, 0.48 + mw, -0.12, 0.92);
                  aimGlbBoneDir(bn.ForeArm_L, rootG, 0.78, 0.58 + mw, -0.08, 0.92);
                  aimGlbBoneDir(bn.UpperArm_R, rootG, -0.84, 0.48 + mw, -0.12, 0.92);
                  aimGlbBoneDir(bn.ForeArm_R, rootG, -0.78, 0.58 + mw, -0.08, 0.92);
                }
              }
            }
            n.curLatOff = 0;
            n.curHopY = glbExtraHopY;
            n.group.rotation.set(0, 0, 0);
            n.group.position.set(n.curX + (n._celOffX || 0), b.y + glbExtraHopY, n.curZ + (n._celOffZ || 0));
          } else if (n.rig) {
            n.rig.rotation.set(n.tiltX, n.yaw, n.tiltZ);
            if (n.bodyRoot) {
              n.bodyRoot.rotation.y = n.pelvisYaw || 0;
              n.bodyRoot.scale.set(sxz, sy, sxz);
            }
            if (n.upperBody) n.upperBody.rotation.set(n.torsoPitch, n.torsoYaw, n.torsoRoll);
            if (n.headGroup) n.headGroup.rotation.set(n.headPitch, n.headYaw, n.headRoll || 0);
            if (n.leftLeg) {
              n.leftLeg.rotation.x = stepSpring('lLegX', n.leftLeg.rotation.x, targetLeftLeg, limbOmega, springZeta);
              n.leftLeg.rotation.z = stepSpring('lLegZ', n.leftLeg.rotation.z, targetLeftLegZ, limbOmega, springZeta);
            }
            if (n.rightLeg) {
              n.rightLeg.rotation.x = stepSpring('rLegX', n.rightLeg.rotation.x, targetRightLeg, limbOmega, springZeta);
              n.rightLeg.rotation.z = stepSpring('rLegZ', n.rightLeg.rotation.z, targetRightLegZ, limbOmega, springZeta);
            }
            if (n.leftKnee) n.leftKnee.rotation.x = stepSpring('lKnee', n.leftKnee.rotation.x, targetLeftKnee, limbOmega, springZeta);
            if (n.rightKnee) n.rightKnee.rotation.x = stepSpring('rKnee', n.rightKnee.rotation.x, targetRightKnee, limbOmega, springZeta);
            if (n.leftAnkle) n.leftAnkle.rotation.x = stepSpring('lAnkle', n.leftAnkle.rotation.x, targetLeftAnkle, limbOmega, 0.82);
            if (n.rightAnkle) n.rightAnkle.rotation.x = stepSpring('rAnkle', n.rightAnkle.rotation.x, targetRightAnkle, limbOmega, 0.82);
            if (n.leftArm) {
              n.leftArm.rotation.x = stepSpring('lArmX', n.leftArm.rotation.x, targetLeftArm, limbOmega * 0.95, springZeta);
              n.leftArm.rotation.z = stepSpring('lArmZ', n.leftArm.rotation.z, targetLeftArmZ, limbOmega * 0.95, springZeta);
            }
            if (n.rightArm) {
              n.rightArm.rotation.x = stepSpring('rArmX', n.rightArm.rotation.x, targetRightArm, limbOmega * 0.95, springZeta);
              n.rightArm.rotation.z = stepSpring('rArmZ', n.rightArm.rotation.z, targetRightArmZ, limbOmega * 0.95, springZeta);
            }
            if (n.leftElbow) n.leftElbow.rotation.x = stepSpring('lElbow', n.leftElbow.rotation.x, targetLeftElbow, limbOmega * 0.95, springZeta);
            if (n.rightElbow) n.rightElbow.rotation.x = stepSpring('rElbow', n.rightElbow.rotation.x, targetRightElbow, limbOmega * 0.95, springZeta);
            n.curLatOff = (n.curLatOff || 0) + (targetLatOff - (n.curLatOff || 0)) * limbEase;
            const latX = Math.cos(n.yaw || 0) * n.curLatOff, latZ = -Math.sin(n.yaw || 0) * n.curLatOff;
            n.group.position.set(n.curX + (n._celOffX || 0) + latX, b.y + curHopY, n.curZ + (n._celOffZ || 0) + latZ);
          } else {
            n.group.rotation.set(n.tiltX, 0, n.tiltZ);
            n.group.position.set(n.curX + (n._celOffX || 0), b.y + curHopY, n.curZ + (n._celOffZ || 0));
          }
          const pRigScale = (n.group && n.group.scale && n.group.scale.y > 0.1) ? n.group.scale.y : 1.0;
          const effHopY = n.isGlbPlayer ? glbExtraHopY : curHopY;
          if (n.ring && n.ring.position) {
            n.ring.position.y = (0.016 - effHopY) / pRigScale;
          }
          if (n.contactShadow) {
            if (n.isGlbPlayer && n.bones && n.bones.Hips) {
              // GLB選手の接地影を Hips ボーンの実変位＋補助ジャンプ高に連動
              const hp = n.bones.Hips.position;
              const rSx = (n.rig && n.rig.scale && n.rig.scale.x > 0.1) ? n.rig.scale.x : 1.0;
              const rSy = (n.rig && n.rig.scale && n.rig.scale.y > 0.1) ? n.rig.scale.y : 1.0;
              const dxLoc = hp.x || 0;
              const dyLoc = (hp.y != null ? hp.y : 0.224) - 0.224;
              const dzLoc = hp.z || 0;
              const cy = Math.cos(n.yaw || 0), syYaw = Math.sin(n.yaw || 0);
              const offX = (cy * dxLoc + syYaw * dzLoc) * rSx;
              const offZ = (-syYaw * dxLoc + cy * dzLoc) * rSx;
              const hipAir = Math.max(0, dyLoc) * rSy + glbExtraHopY;
              const hipDrop = Math.max(0, -dyLoc) * rSy;
              const latSpan = Math.min(0.28, Math.abs(dxLoc) * rSx);
              n.contactShadow.position.set(offX, (0.010 - glbExtraHopY) / pRigScale, offZ);
              const baseScale = Math.max(0.48, 1.0 - hipAir * 2.8 + Math.min(0.22, hipDrop * 1.4));
              const stretchX = baseScale * (1.0 + latSpan * 1.8);
              const stretchZ = baseScale * (1.0 + Math.min(0.32, hipDrop * 1.8));
              n.contactShadow.scale.set(stretchX, 1, stretchZ);
              if (n.contactShadow.rotation) n.contactShadow.rotation.y = n.yaw || 0;
              if (n.contactShadow.material) {
                const baseOp = 0.72 - hipAir * 3.2 + Math.min(0.14, hipDrop * 0.8);
                n.contactShadow.material.opacity = Math.max(0.18, Math.min(0.86, baseOp));
              }
            } else {
              const absTiltX = Math.abs(n.tiltX || 0), absTiltZ = Math.abs(n.tiltZ || 0);
              const tiltKey = Math.round((absTiltX + absTiltZ) * 40);
              if (Math.abs(effHopY - (n._lastHopY || -1)) > 0.0025 || tiltKey !== n._lastShadowTiltKey) {
                n._lastHopY = effHopY;
                n._lastShadowTiltKey = tiltKey;
                n.contactShadow.position.set(0, (0.010 - effHopY) / pRigScale, 0);
                const airH = Math.max(0, effHopY);
                const crouchBoost = effHopY < 0 ? Math.min(0.18, -effHopY * 2.2) : 0;
                const baseScale = Math.max(0.50, 1.0 - airH * 1.45 + crouchBoost);
                const stretchX = baseScale * (1.0 + Math.min(0.58, absTiltZ * 0.44));
                const stretchZ = baseScale * (1.0 + Math.min(0.58, absTiltX * 0.48));
                n.contactShadow.scale.set(stretchX, 1, stretchZ);
                if (n.contactShadow.rotation) n.contactShadow.rotation.y = n.yaw || 0;
                if (n.contactShadow.material) {
                  const baseOp = 0.72 - airH * 1.85 + crouchBoost * 0.65 + Math.min(0.12, (absTiltX + absTiltZ) * 0.08);
                  n.contactShadow.material.opacity = Math.max(0.20, Math.min(0.86, baseOp));
                }
              }
            }
          }

          if (showAsHolder) {
            activeHolderNode = n;
            match3d.lastHolderNode = n;
          }
        }
      };
      updateList(match3d.homeNodes);
      updateList(match3d.awayNodes);

      // 近接選手のソフトセパレーション（ボックス内混戦での頭・体のめり込みを軽減、最大22人軽量計算）
      {
        const allActive = match3d._sepBuf || (match3d._sepBuf = []);
        allActive.length = 0;
        for (let hi = 0; hi < match3d.homeNodes.length; hi++) {
          const hn = match3d.homeNodes[hi];
          if (hn && hn.group && hn.group.visible) allActive.push(hn);
        }
        for (let ai = 0; ai < match3d.awayNodes.length; ai++) {
          const an = match3d.awayNodes[ai];
          if (an && an.group && an.group.visible) allActive.push(an);
        }
        const nLen = allActive.length;
        for (let si = 0; si < nLen; si++) {
          allActive[si]._sepTgtX = 0;
          allActive[si]._sepTgtZ = 0;
        }
        const MIN_SEP = 0.235;
        const MIN_SEP_SQ = MIN_SEP * MIN_SEP;
        for (let a = 0; a < nLen; a++) {
          const na = allActive[a];
          const ax = na.group.position.x, az = na.group.position.z;
          const aAnchor = (na === activeHolderNode || na === rawActiveNode || (na._actLockRem || 0) > 0);
          for (let c = a + 1; c < nLen; c++) {
            const nc = allActive[c];
            const dx = nc.group.position.x - ax;
            const dz = nc.group.position.z - az;
            const d2 = dx * dx + dz * dz;
            if (d2 >= MIN_SEP_SQ) continue;
            const d = Math.sqrt(d2);
            const overlap = MIN_SEP - d;
            const nx = d > 0.002 ? (dx / d) : Math.cos((a * 1.7 + c * 2.3));
            const nz = d > 0.002 ? (dz / d) : Math.sin((a * 1.7 + c * 2.3));
            const cAnchor = (nc === activeHolderNode || nc === rawActiveNode || (nc._actLockRem || 0) > 0);
            const wa = (aAnchor && !cAnchor) ? 0.22 : ((!aAnchor && cAnchor) ? 0.78 : 0.50);
            const wc = 1.0 - wa;
            na._sepTgtX -= nx * overlap * wa;
            na._sepTgtZ -= nz * overlap * wa;
            nc._sepTgtX += nx * overlap * wc;
            nc._sepTgtZ += nz * overlap * wc;
          }
        }
        const sepEase = 1 - Math.exp(-14.0 * safeDt);
        const MAX_SEP_OFF = 0.12;
        for (let si = 0; si < nLen; si++) {
          const nd = allActive[si];
          let tx = nd._sepTgtX || 0, tz = nd._sepTgtZ || 0;
          const tLen = Math.hypot(tx, tz);
          if (tLen > MAX_SEP_OFF) {
            tx = (tx / tLen) * MAX_SEP_OFF;
            tz = (tz / tLen) * MAX_SEP_OFF;
          }
          nd._sepOffX = (nd._sepOffX || 0) + (tx - (nd._sepOffX || 0)) * sepEase;
          nd._sepOffZ = (nd._sepOffZ || 0) + (tz - (nd._sepOffZ || 0)) * sepEase;
          nd.group.position.x += nd._sepOffX;
          nd.group.position.z += nd._sepOffZ;
        }
      }

      // 3Dボール最終更新（スローイン両手ロック＋トラップ重力落下＋物理飛行の完全連続描画）
      if (match3d.scriptActive && match3d.ballMesh && match3d.ballShadow) {
        let throwHoldNode = null;
        if (!isGoalCelebration) {
          const checkThrowLists = [match3d.homeNodes, match3d.awayNodes];
          for (let li = 0; li < checkThrowLists.length && !throwHoldNode; li++) {
            const arr = checkThrowLists[li];
            for (let ni = 0; ni < arr.length; ni++) {
              const nd = arr[ni];
              if (nd && nd.group && nd.group.visible && nd.scriptAct === 'throw_hold') {
                throwHoldNode = nd;
                break;
              }
            }
          }
        }
        const hNode = (match3d.scriptBallHeld && !isGoalCelebration) ? (activeHolderNode || rawActiveNode) : null;
        const useHeldBall = Boolean(!throwHoldNode && hNode && hNode.group && hNode.group.visible && hNode.scriptAct !== 'throw_hold' && hNode.scriptAct !== 'throw');
        let tgtX = (typeof match3d.scriptBallX === 'number') ? match3d.scriptBallX : (match3d.ballCurX || 0);
        let tgtZ = (typeof match3d.scriptBallZ === 'number') ? match3d.scriptBallZ : (match3d.ballCurZ || 0);
        let tgtH = Math.max(0, Number(match3d.scriptBallHeight) || 0);
        let tgtY = b.y + 0.044 + tgtH;
        let rollVx = match3d.ballVx || 0;
        let rollVz = match3d.ballVz || 0;
        let rollSpin = match3d.scriptBallSpin || 0;
        let shadowScale = Math.max(0.28, 1.0 - tgtH * 0.44);
        let shadowOp = Math.max(0.14, 0.62 - tgtH * 0.28);

        if (throwHoldNode) {
          // スローイン構え中：投げ手の左右の手メッシュのワールド座標中点へボールを1ミリもズレず完全ロック
          match3d._dribBall = null;
          throwHoldNode.group.updateMatrixWorld(true);
          const vL = match3d._tmpHandL || (match3d._tmpHandL = new THREE.Vector3());
          const vR = match3d._tmpHandR || (match3d._tmpHandR = new THREE.Vector3());
          const hYawT = throwHoldNode.yaw || 0;
          const fX = Math.sin(hYawT), fZ = Math.cos(hYawT);
          const handSrc = (Array.isArray(throwHoldNode.throwHandAnchors) && throwHoldNode.throwHandAnchors.length >= 2)
            ? throwHoldNode.throwHandAnchors
            : ((Array.isArray(throwHoldNode.handMeshes) && throwHoldNode.handMeshes.length >= 2) ? throwHoldNode.handMeshes : null);
          if (handSrc) {
            handSrc[0].getWorldPosition(vL);
            handSrc[1].getWorldPosition(vR);
            tgtX = (vL.x + vR.x) * 0.5 + fX * 0.012;
            tgtY = Math.max(b.y + 0.26, (vL.y + vR.y) * 0.5 + (throwHoldNode.isGlbPlayer ? 0.004 : 0.018));
            tgtZ = (vL.z + vR.z) * 0.5 + fZ * 0.012;
          } else {
            tgtX = throwHoldNode.group.position.x + fX * 0.03;
            tgtY = b.y + 0.36;
            tgtZ = throwHoldNode.group.position.z + fZ * 0.03;
          }
          const hAbove = Math.max(0, tgtY - (b.y + 0.044));
          rollVx = 0; rollVz = 0; rollSpin = 0;
          shadowScale = Math.max(0.45, 1.0 - hAbove * 0.44);
          shadowOp = Math.max(0.22, 0.56 - hAbove * 0.28);
        } else if (useHeldBall) {
          const hYaw = hNode.yaw || 0;
          const fwdX = Math.sin(hYaw), fwdZ = Math.cos(hYaw);
          const leftX = Math.cos(hYaw), leftZ = -Math.sin(hYaw);
          const baseX = hNode.group.position.x, baseZ = hNode.group.position.z;
          const hAct = (hNode.preKickAct && (hNode.preKickAlpha || 0) > 0.02) ? '__pre_kick__' : (hNode.scriptAct || 'idle');
          const isL = hNode.preferredFoot === 'Left';
          const ps = (hNode.group && hNode.group.scale && hNode.group.scale.y > 0.1) ? hNode.group.scale.y : 0.76; // 選手実スケールと足元ボール距離を完全同期
          const footLat = (isL ? 0.030 : -0.030) * ps; // +X_local=左足, -X_local=右足

          const pSpdW0 = Math.hypot(hNode.vx || 0, hNode.vz || 0);
          const mvX0 = pSpdW0 > 0.06 ? ((hNode.vx || 0) / pSpdW0) : fwdX;
          const mvZ0 = pSpdW0 > 0.06 ? ((hNode.vz || 0) / pSpdW0) : fwdZ;
          const nearOppDistM = typeof hNode._nearOppDistM === 'number' ? hNode._nearOppDistM : 99;
          const nearOppRelLeft = hNode._nearOppRelLeft || 0;
          const nearOppDirX = hNode._nearOppDirX || 0;
          const nearOppDirZ = hNode._nearOppDirZ || 0;
          const shieldW = hNode._shieldW || 0;
          const hYawDiff = hNode._yawDiff || 0;
          // 遠い足キープ：相手DFが左にいるなら右足側(-X)、右にいるなら左足側(+X)へボールを隠す
          const shieldLat = shieldW > 0.05 ? ((nearOppRelLeft >= 0 ? -0.098 : 0.098) * ps * shieldW) : 0;
          const desiredLat = footLat * (1 - shieldW * 0.75) + shieldLat;

          if (!match3d._dribBall || match3d._dribBall.holder !== hNode) {
            const curVisX = (typeof match3d._visBallX === 'number') ? match3d._visBallX : tgtX;
            const curVisZ = (typeof match3d._visBallZ === 'number') ? match3d._visBallZ : tgtZ;
            const initDist = Math.hypot(curVisX - baseX, curVisZ - baseZ);
            // 後ろ向きトラップ／急ターン検知：飛来方向や現在の体の向きと進行方向のズレが大きい場合、
            // ボールを体に接着回転させず「独立した1stタッチ転がし」または「芝上アンカー固定ターン」へ分離する
            const inVx = Number(match3d.ballVx) || 0;
            const inVz = Number(match3d.ballVz) || 0;
            const inSpd = Math.hypot(inVx, inVz);
            const dotFwdMv = fwdX * mvX0 + fwdZ * mvZ0;
            const dotInMv = inSpd > 0.25 ? ((inVx / inSpd) * mvX0 + (inVz / inSpd) * mvZ0) : 1;
            const isBackReceive = (dotFwdMv < 0.45) || (dotInMv < -0.15) || Math.abs(hYawDiff) > 0.65;
            const isTightTurn = isBackReceive && (nearOppDistM < 2.8 || dotFwdMv < -0.25);

            let initVx = (hNode.vx || 0) * 0.58;
            let initVz = (hNode.vz || 0) * 0.58;
            if (isBackReceive) {
              if (isTightTurn) {
                // 狭い・急反転：芝の上にピタッと足裏/インサイドで止めて体だけ回り込む（ボール速度ほぼゼロ）
                initVx = (inSpd > 0.25 ? (inVx / inSpd) * 0.14 : 0) - nearOppDirX * 0.18 * shieldW;
                initVz = (inSpd > 0.25 ? (inVz / inSpd) * 0.14 : 0) - nearOppDirZ * 0.18 * shieldW;
              } else {
                // オープンターン：体が向き切る前に足先だけで進行方向へスッと流し出すファーストタッチ
                const openSpd = Math.max(0.75, Math.min(1.65, pSpdW0 * 1.45 + 0.35));
                initVx = mvX0 * openSpd - nearOppDirX * 0.20 * shieldW;
                initVz = mvZ0 * openSpd - nearOppDirZ * 0.20 * shieldW;
              }
            } else if (inSpd > 0.35) {
              // 通常クッション・トラップ：飛来速度の約28%を引き継いで自然に吸収
              const capCarry = Math.min(1.10, inSpd * 0.28);
              initVx += (inVx / inSpd) * capCarry * 0.65;
              initVz += (inVz / inSpd) * capCarry * 0.65;
            }
            const curVisY0 = (typeof match3d._visBallY === 'number') ? match3d._visBallY : (b.y + 0.044);
            const initAirH = Math.max(0, Math.min(0.42, curVisY0 - (b.y + 0.044)));
            const bx0 = initDist < (0.92 * ps) ? curVisX : (baseX + fwdX * (0.17 * ps) + leftX * desiredLat);
            const bz0 = initDist < (0.92 * ps) ? curVisZ : (baseZ + fwdZ * (0.17 * ps) + leftZ * desiredLat);
            match3d._dribBall = {
              holder: hNode,
              x: bx0,
              z: bz0,
              h: initAirH,
              vy: initAirH > 0.025 ? 0.10 : 0,
              vx: initVx,
              vz: initVz,
              touchCd: isBackReceive ? 0.20 : 0.12,
              bounceT: (initAirH <= 0.025 && inSpd > 1.2) ? 0.10 : 0,
              spinBoost: inSpd > 0.8 ? 0.16 : 0,
              turnTimer: isBackReceive ? (isTightTurn ? 0.36 : 0.28) : 0,
              turnNeedExit: isTightTurn,
              evadeCd: 0.22,
              preKickSetDone: false
            };
            if (isBackReceive && !hNode.isGk) {
              const relBallLeft = (bx0 - baseX) * leftX + (bz0 - baseZ) * leftZ;
              hNode._dribTouchUseLeft = relBallLeft >= 0;
              hNode._dribTouchKind = 'turn';
              hNode._dribTouchDur = 0.18;
              hNode._dribTouchTimer = 0.18;
            }
          }
          const db = match3d._dribBall;
          db.touchCd = Math.max(0, (db.touchCd || 0) - safeDt);
          db.bounceT = Math.max(0, (db.bounceT || 0) - safeDt);
          db.turnTimer = Math.max(0, (db.turnTimer || 0) - safeDt);
          db.evadeCd = Math.max(0, (db.evadeCd || 0) - safeDt);
          if (hAct !== '__pre_kick__') db.preKickSetDone = false;

          if (hNode.isGk) {
            const gkHandSrc = (Array.isArray(hNode.throwHandAnchors) && hNode.throwHandAnchors.length >= 2) ? hNode.throwHandAnchors : null;
            if (hNode.isGlbPlayer && gkHandSrc) {
              // GLB GK保持中（ダイブ・ジャンプキャッチ含む）：両手ボーン中点へ追従し宙浮きを防止
              hNode.group.updateMatrixWorld(true);
              const gvL = match3d._tmpHandL || (match3d._tmpHandL = new THREE.Vector3());
              const gvR = match3d._tmpHandR || (match3d._tmpHandR = new THREE.Vector3());
              gkHandSrc[0].getWorldPosition(gvL);
              gkHandSrc[1].getWorldPosition(gvR);
              const gbx = (gvL.x + gvR.x) * 0.5 + fwdX * (0.025 * ps);
              const gbz = (gvL.z + gvR.z) * 0.5 + fwdZ * (0.025 * ps);
              const gby = Math.max(b.y + 0.044, (gvL.y + gvR.y) * 0.5);
              const gPull = 1 - Math.exp(-22.0 * safeDt);
              db.x += (gbx - db.x) * gPull;
              db.z += (gbz - db.z) * gPull;
              db.vx = 0; db.vz = 0;
              tgtX = db.x; tgtZ = db.z;
              tgtY = gby;
              const gkAirH = Math.max(0, tgtY - (b.y + 0.044));
              rollVx = 0; rollVz = 0; rollSpin = 0;
              shadowScale = Math.max(0.55, 1.0 - gkAirH * 0.45);
              shadowOp = Math.max(0.22, 0.52 - gkAirH * 0.28);
            } else {
              const gbx = baseX + fwdX * (0.115 * ps);
              const gbz = baseZ + fwdZ * (0.115 * ps);
              const gPull = 1 - Math.exp(-18.0 * safeDt);
              db.x += (gbx - db.x) * gPull;
              db.z += (gbz - db.z) * gPull;
              db.vx = 0; db.vz = 0;
              tgtX = db.x; tgtZ = db.z;
              tgtY = b.y + (hNode.curHopY || 0) + (0.255 * ps);
              rollVx = 0; rollVz = 0; rollSpin = 0;
              shadowScale = 0.84; shadowOp = 0.42;
            }
          } else {
            const pSpdW = pSpdW0;
            const hSpdMps = pSpdW * worldToMeters;
            const normSp = Math.min(1, hSpdMps / 7.2);
            const mvX = mvX0;
            const mvZ = mvZ0;
            const tightW = Math.max(0, Math.min(1, (3.2 - nearOppDistM) / 1.1));
            const isActivePivot = (db.turnTimer > 0) || (Math.abs(hYawDiff) > 0.52 && hAct !== '__pre_kick__' && hAct !== 'double_touch' && hAct !== 'scissors');

            if (hAct === '__pre_kick__') {
              // キック前の「セットタッチ（いい位置への置き直し）」：蹴る方向の斜め前＋利き足スイートスポットへポンと押し出す
              let kDirX = fwdX, kDirZ = fwdZ;
              if (typeof hNode.faceX === 'number' && typeof hNode.faceZ === 'number') {
                const fl = Math.hypot(hNode.faceX, hNode.faceZ);
                if (fl > 0.01) { kDirX = hNode.faceX / fl; kDirZ = hNode.faceZ / fl; }
              }
              const kLeftX = kDirZ, kLeftZ = -kDirX;
              const pkName = hNode.preKickAct || 'kick';
              const isBigStrike = (pkName === 'long_kick' || pkName === 'power_long' || pkName === 'curve_kick' || pkName === 'pinpoint_cross' || pkName === 'through_pass');
              const aheadOff = (isBigStrike ? 0.265 : 0.210) * ps;
              const latOff = (isL ? 1 : -1) * (isBigStrike ? 0.082 : 0.056) * ps;
              const spotX = baseX + kDirX * aheadOff + kLeftX * latOff;
              const spotZ = baseZ + kDirZ * aheadOff + kLeftZ * latOff;

              if (!db.preKickSetDone) {
                db.preKickSetDone = true;
                const dSpotX = spotX - db.x;
                const dSpotZ = spotZ - db.z;
                const dSpot = Math.hypot(dSpotX, dSpotZ);
                if (dSpot > 0.045) {
                  // スイートスポットへ軽快な置き直しタッチ（約0.18秒で転がり着く初速）
                  const setSpd = Math.max(0.45, Math.min(2.1, dSpot * 5.8));
                  db.vx = (dSpotX / dSpot) * setSpd + (hNode.vx || 0) * 0.45;
                  db.vz = (dSpotZ / dSpot) * setSpd + (hNode.vz || 0) * 0.45;
                  db.spinBoost = 0.16;
                  db.bounceT = 0.07;
                  hNode._dribTouchUseLeft = isL;
                  hNode._dribTouchKind = 'set';
                  hNode._dribTouchDur = 0.15;
                  hNode._dribTouchTimer = 0.15;
                }
              }
              const dragK = Math.exp(-4.8 * safeDt);
              db.vx *= dragK; db.vz *= dragK;
              db.x += db.vx * safeDt; db.z += db.vz * safeDt;
              // 踏み込み直前だけスイートスポットへソフトに収束（強制ワープせず自然な減速着地）
              const settlePull = 1 - Math.exp(-(4.5 + (hNode.preKickAlpha || 0) * 7.5) * safeDt);
              db.x += (spotX - db.x) * settlePull;
              db.z += (spotZ - db.z) * settlePull;
            } else if (hAct === 'double_touch') {
              // ダブルタッチ（ラ・クロケータ）：新18fクリップのフェーズ(0..0.38右足横運び -> 0.38..0.76左足前方押し出し -> 0.76..1.0抜き去り)へ1:1同期
              const dtP = Math.min(1, (hNode._kickElapsed || 0) / 0.46);
              if (dtP < 0.76) {
                let latDt = 0;
                let aheadDt = 0.165 * ps;
                if (dtP < 0.38) {
                  const u1 = dtP / 0.38;
                  const s1 = u1 * u1 * (3 - 2 * u1);
                  latDt = (-0.048 + 0.138 * s1) * ps; // 右足(-0.048) -> 左足(+0.090)へスッと横スライド
                  aheadDt = (0.155 + 0.025 * s1) * ps;
                } else {
                  const u2 = (dtP - 0.38) / 0.38;
                  const s2 = u2 * u2 * (3 - 2 * u2);
                  latDt = (0.090 - 0.028 * s2) * ps; // 左足インサイドで前方へ押し出す
                  aheadDt = (0.180 + 0.145 * s2) * ps;
                }
                const ptX = baseX + fwdX * aheadDt + leftX * latDt;
                const ptZ = baseZ + fwdZ * aheadDt + leftZ * latDt;
                const pull = 1 - Math.exp(-18.0 * safeDt);
                const ox = db.x, oz = db.z;
                db.x += (ptX - db.x) * pull;
                db.z += (ptZ - db.z) * pull;
                db.vx = (db.x - ox) / Math.max(0.016, safeDt);
                db.vz = (db.z - oz) / Math.max(0.016, safeDt);
              } else {
                // Phase3: 抜き去り後の自然な前転がりリリース
                if (db.touchCd <= 0) {
                  const burstSpd = Math.max(0.95, Math.min(2.45, pSpdW * 1.65));
                  db.vx = mvX * burstSpd;
                  db.vz = mvZ * burstSpd;
                  db.touchCd = 0.28;
                  db.spinBoost = 0.20;
                }
                const dragDt = Math.exp(-2.8 * safeDt);
                db.vx *= dragDt; db.vz *= dragDt;
                db.x += db.vx * safeDt; db.z += db.vz * safeDt;
              }
            } else if (hAct === 'scissors') {
              const scEl = hNode._kickElapsed || 0;
              if (scEl < 0.30) {
                const dragS = Math.exp(-5.0 * safeDt);
                db.vx *= dragS; db.vz *= dragS;
                db.x += db.vx * safeDt; db.z += db.vz * safeDt;
              } else {
                if (db.touchCd <= 0) {
                  const pushSpd = Math.max(1.15, pSpdW * 1.95);
                  db.vx = mvX * pushSpd;
                  db.vz = mvZ * pushSpd;
                  db.touchCd = 0.35;
                  db.bounceT = 0.22;
                }
                const drag = Math.exp(-2.6 * safeDt);
                db.vx *= drag; db.vz *= drag;
                db.x += db.vx * safeDt; db.z += db.vz * safeDt;
              }
            } else if (hAct === 'trap' || isActivePivot) {
              // 後ろ向きトラップ＆ターン分離：体は独立して回り、ボールは芝の上で自然に転がり／留まる（fwdへ接着回転しない）
              const dragT = Math.exp(-3.6 * safeDt);
              db.vx *= dragT;
              db.vz *= dragT;
              db.x += db.vx * safeDt;
              db.z += db.vz * safeDt;
              const dxB = db.x - baseX;
              const dzB = db.z - baseZ;
              const distB = Math.hypot(dxB, dzB);
              if (distB < (0.115 * ps) && distB > 0.001) {
                // 胴体へのめり込みだけボール自身の方向へ最小限押し出す（yawで連れ回さない）
                const pushR = (0.12 * ps) - distB;
                db.x += (dxB / distB) * pushR;
                db.z += (dzB / distB) * pushR;
              } else if (distB > (0.44 * ps)) {
                const pullT = 1 - Math.exp(-5.5 * safeDt);
                const anchorX = baseX + (dxB / distB) * (0.26 * ps);
                const anchorZ = baseZ + (dzB / distB) * (0.26 * ps);
                db.x += (anchorX - db.x) * pullT;
                db.z += (anchorZ - db.z) * pullT;
              }
              // 体の向きが進行方向へ揃った瞬間に「前へ押し出す出口タッチ」を1発入れてドリブルへ繋ぐ
              if (db.turnNeedExit && Math.abs(hYawDiff) < 0.40 && hSpdMps > 0.55 && db.touchCd <= 0) {
                db.turnNeedExit = false;
                db.turnTimer = 0;
                const exitSpd = Math.max(0.72, Math.min(2.15, pSpdW * (1.55 - tightW * 0.28)));
                db.vx = mvX * exitSpd - nearOppDirX * 0.22 * shieldW;
                db.vz = mvZ * exitSpd - nearOppDirZ * 0.22 * shieldW;
                db.touchCd = 0.22;
                db.bounceT = 0.10;
                db.spinBoost = 0.18;
                hNode._dribTouchUseLeft = (shieldW > 0.2) ? (nearOppRelLeft < 0) : isL;
                hNode._dribTouchKind = 'turn';
                hNode._dribTouchDur = 0.18;
                hNode._dribTouchTimer = 0.18;
              }
            } else if (hSpdMps > 0.65) {
              // 物理ベース＋空間粒度適応ドリブル：オープンは大きめ推進、密集＆シールド時は遠い足で細かくキープ
              const drag = Math.exp(-(2.70 + tightW * 1.15) * safeDt);
              db.vx *= drag;
              db.vz *= drag;
              db.x += db.vx * safeDt;
              db.z += db.vz * safeDt;
              if ((db.spinBoost || 0) > 0) db.spinBoost = Math.max(0, db.spinBoost - safeDt);

              const dxB = db.x - baseX;
              const dzB = db.z - baseZ;
              const distB = Math.hypot(dxB, dzB);
              const ahead = dxB * mvX + dzB * mvZ;
              const sideVal = dxB * (-mvZ) + dzB * mvX; // +左(mv基準), -右
              const sideErr = Math.abs(sideVal - desiredLat);

              // 相手DFが 1.55m 以内へ詰めてきた瞬間の「逃がしタッチ（ボール隠し）」
              if (nearOppDistM < 1.55 && db.evadeCd <= 0 && distB < 0.36) {
                const evSpd = Math.max(0.55, Math.min(1.55, pSpdW * 1.15 + 0.38));
                db.vx = mvX * evSpd * 0.78 - nearOppDirX * 0.55;
                db.vz = mvZ * evSpd * 0.78 - nearOppDirZ * 0.55;
                db.evadeCd = 0.55;
                db.touchCd = 0.16;
                db.bounceT = 0.08;
                db.spinBoost = 0.18;
                hNode._dribTouchUseLeft = (nearOppRelLeft < 0);
                hNode._dribTouchKind = 'evade';
                hNode._dribTouchDur = 0.16;
                hNode._dribTouchTimer = 0.16;
              } else {
                // 足の振り出し位相(walkPhase)と同期してタッチ発火（緊急接近時は即タッチ）
                const wp = hNode.walkPhase || 0;
                const touchFootLeft = (shieldW > 0.25) ? (nearOppRelLeft < 0) : (sideVal >= 0.02 ? true : (sideVal <= -0.02 ? false : isL));
                // 右足(leftLeg)=sin(wp)が負→0付近で前スイング、左足(rightLeg)=sin(wp)が正→0付近で前スイング
                const footSwingForward = touchFootLeft ? (Math.cos(wp) < 0.35) : (Math.cos(wp) > -0.35);
                const reachLine = (0.135 + normSp * 0.032 - tightW * 0.015) * ps;
                const footReached = (ahead <= reachLine && db.touchCd <= 0 && (footSwingForward || ahead <= (0.115 * ps))) || (ahead <= (0.095 * ps));
                const needCutTouch = (sideErr > (0.19 - tightW * 0.05) * ps && ahead < (0.34 * ps) && db.touchCd <= 0.05);
                if (footReached || needCutTouch) {
                  db.touchCount = (db.touchCount || 0) + 1;
                  if (ahead < (0.105 * ps)) {
                    const pushOut = (0.115 * ps) - ahead;
                    db.x += mvX * pushOut;
                    db.z += mvZ * pushOut;
                  }
                  // オープン：大きく運ぶ / 密集：足元から離さない細かなタッチ
                  const openMult = 1.78 + normSp * 0.60;
                  const tightMult = 1.24 + normSp * 0.26;
                  const pushMult = openMult * (1 - tightW) + tightMult * tightW;
                  const pushSpd = Math.max(0.52, Math.min(2.80, pSpdW * pushMult));
                  // 相手DFから遠い足ライン(desiredLat)へ滑らかに寄せる横成分
                  const latCorr = Math.max(-0.28, Math.min(0.28, (desiredLat - sideVal) * (2.5 + shieldW * 1.4)));
                  db.vx = mvX * pushSpd + (-mvZ) * latCorr;
                  db.vz = mvZ * pushSpd + mvX * latCorr;
                  db.touchCd = (0.26 + normSp * 0.13) * (1 - tightW) + (0.14 + (1 - normSp) * 0.06) * tightW;
                  db.bounceT = (0.08 + normSp * 0.06) * (1 - tightW * 0.45);
                  db.spinBoost = 0.20;
                  hNode._dribTouchAlt = db.touchCount;
                  hNode._dribTouchUseLeft = touchFootLeft;
                  hNode._dribTouchKind = 'drib';
                  hNode._dribTouchDur = tightW > 0.5 ? 0.15 : 0.20;
                  hNode._dribTouchTimer = hNode._dribTouchDur;
                } else {
                  const maxRunDist = ((0.42 + normSp * 0.16) * (1 - tightW) + (0.26 + normSp * 0.06) * tightW) * ps;
                  if (distB > maxRunDist) {
                    const brake = Math.exp(-6.5 * safeDt);
                    db.vx *= brake;
                    db.vz *= brake;
                    if (distB > maxRunDist + (0.22 * ps)) {
                      const pull = 1 - Math.exp(-7.5 * safeDt);
                      const keepAhead = (0.24 + normSp * 0.08) * (1 - tightW * 0.35) * ps;
                      const tgtX2 = baseX + mvX * keepAhead + leftX * desiredLat;
                      const tgtZ2 = baseZ + mvZ * keepAhead + leftZ * desiredLat;
                      db.x += (tgtX2 - db.x) * pull;
                      db.z += (tgtZ2 - db.z) * pull;
                    }
                  }
                }
              }
            } else {
              // 低速・停止キープ：旋回中に体へ接着させず芝摩擦で静止させ、相手が近い時だけ遠い足ポケットへ小さく隠す
              const drag = Math.exp(-5.8 * safeDt);
              db.vx *= drag; db.vz *= drag;
              db.x += db.vx * safeDt; db.z += db.vz * safeDt;
              const dxB = db.x - baseX;
              const dzB = db.z - baseZ;
              const distB = Math.hypot(dxB, dzB);
              if (Math.abs(hYawDiff) < 0.28 && (distB > (0.28 * ps) || shieldW > 0.25)) {
                const ptX = baseX + fwdX * (0.17 - shieldW * 0.03) * ps + leftX * desiredLat;
                const ptZ = baseZ + fwdZ * (0.17 - shieldW * 0.03) * ps + leftZ * desiredLat;
                const pull = 1 - Math.exp(-(shieldW > 0.25 ? 6.0 : 4.2) * safeDt);
                db.x += (ptX - db.x) * pull;
                db.z += (ptZ - db.z) * pull;
              } else if (distB < (0.11 * ps) && distB > 0.001) {
                const pushR = (0.115 * ps) - distB;
                db.x += (dxB / distB) * pushR;
                db.z += (dzB / distB) * pushR;
              }
            }

            db.x = Math.max(b.minX - 0.35, Math.min(b.maxX + 0.35, db.x));
            db.z = Math.max(b.minZ - 0.35, Math.min(b.maxZ + 0.35, db.z));
            // 空中トラップ後の自然な重力落下＆小バウンド（gWorld = 9.8 * 0.245 ≒ 2.401）
            if ((db.h || 0) > 0.001 || Math.abs(db.vy || 0) > 0.001) {
              const gWorld = 9.8 * 0.245;
              db.vy = (db.vy || 0) - gWorld * safeDt;
              db.h = (db.h || 0) + db.vy * safeDt;
              if (db.h <= 0) {
                db.h = 0;
                const impV = Math.abs(db.vy);
                db.vy = impV > 0.24 ? (impV * 0.38) : 0;
              }
            }
            const airDropH = Math.max(0, db.h || 0);
            const bounceY = airDropH > 0.002 ? airDropH : (db.bounceT > 0 ? Math.sin((db.bounceT / 0.22) * Math.PI) * (0.008 + normSp * 0.008) : 0);
            tgtX = db.x; tgtZ = db.z;
            tgtY = b.y + 0.044 + bounceY;
            rollVx = db.vx || 0; rollVz = db.vz || 0; rollSpin = 0;
            shadowScale = Math.max(0.45, 1.0 - bounceY * 0.55);
            shadowOp = Math.max(0.24, 0.58 - bounceY * 0.35);
          }
        } else if (match3d._dribBall) {
          match3d._dribBall = null;
        }

        // 所有切替・受取・蹴り出し時の段差をゼロにする連続オフセット減衰（キックオフ等の大移動のみ即スナップ）
        const prevTgtX = (typeof match3d._prevTgtBallX === 'number') ? match3d._prevTgtBallX : tgtX;
        const prevTgtZ = (typeof match3d._prevTgtBallZ === 'number') ? match3d._prevTgtBallZ : tgtZ;
        const curVisX = (typeof match3d._visBallX === 'number') ? match3d._visBallX : tgtX;
        const curVisY = (typeof match3d._visBallY === 'number') ? match3d._visBallY : tgtY;
        const curVisZ = (typeof match3d._visBallZ === 'number') ? match3d._visBallZ : tgtZ;
        const tgtJump = Math.hypot(tgtX - prevTgtX, tgtZ - prevTgtZ);
        const visGap = Math.hypot(tgtX - curVisX, tgtZ - curVisZ);
        const isBallLockedToHand = Boolean(throwHoldNode);
        const modeChanged = (match3d._prevBallHeld !== useHeldBall) || (match3d._prevBallThrowHold !== isBallLockedToHand) || (useHeldBall && match3d._prevBallHolder !== hNode);

        const jumpThresh = useHeldBall ? 0.28 : 0.92;
        if (isBallLockedToHand || match3d.scriptBallTeleport || tgtJump > 2.6 || visGap > 2.8) {
          // スローイン両手保持中・テレポート時は一切オフセットを残さず即座に正確な座標へ一致
          match3d._ballBlendOffX = 0;
          match3d._ballBlendOffY = 0;
          match3d._ballBlendOffZ = 0;
          match3d.scriptBallTeleport = false;
        } else if (modeChanged || tgtJump > jumpThresh) {
          match3d._ballBlendOffX = curVisX - tgtX;
          // 反重力のフワ浮き着地を完全廃止（空中トラップは _dribBall の重力物理で自然落下、飛行は厳密解析解）
          match3d._ballBlendOffY = 0;
          match3d._ballBlendOffZ = curVisZ - tgtZ;
        }

        const isJustReleased = Boolean(!useHeldBall && (match3d._prevBallHeld || match3d._prevBallThrowHold));
        const decayRate = isJustReleased ? 54.0 : (useHeldBall ? 22.0 : 36.0);
        const offDecay = Math.exp(-decayRate * safeDt);
        match3d._ballBlendOffX = (match3d._ballBlendOffX || 0) * offDecay;
        match3d._ballBlendOffY = 0;
        match3d._ballBlendOffZ = (match3d._ballBlendOffZ || 0) * offDecay;
        if (Math.abs(match3d._ballBlendOffX) < 0.001) match3d._ballBlendOffX = 0;
        if (Math.abs(match3d._ballBlendOffY) < 0.001) match3d._ballBlendOffY = 0;
        if (Math.abs(match3d._ballBlendOffZ) < 0.001) match3d._ballBlendOffZ = 0;

        const visX = tgtX + match3d._ballBlendOffX;
        const visY = Math.max(b.y + 0.044, tgtY + match3d._ballBlendOffY);
        const visZ = tgtZ + match3d._ballBlendOffZ;
        match3d._visBallX = visX;
        match3d._visBallY = visY;
        match3d._visBallZ = visZ;
        match3d._prevTgtBallX = tgtX;
        match3d._prevTgtBallZ = tgtZ;
        match3d._prevBallHeld = useHeldBall;
        match3d._prevBallThrowHold = isBallLockedToHand;
        match3d._prevBallHolder = hNode || null;

        match3d.ballCurX = visX;
        match3d.ballCurZ = visZ;
        match3d.ballMesh.position.set(visX, visY, visZ);
        match3d.ballShadow.position.set(visX, b.y + 0.015, visZ);
        const visAirH = Math.max(0, visY - (b.y + 0.044));
        const hasSoftBallShadow = Boolean(match3d.ballShadow.material && match3d.ballShadow.material.map);
        if (hasSoftBallShadow) {
          // ソフト影：高くなるほどわずかに広がりつつ薄くなる自然なボケ影
          const softScale = 1.0 + Math.min(0.58, visAirH * 0.48);
          const softOp = Math.max(0.16, 0.88 - visAirH * 0.46);
          match3d.ballShadow.scale.set(softScale, softScale, 1);
          match3d.ballShadow.material.opacity = softOp;
        } else {
          match3d.ballShadow.scale.set(shadowScale, shadowScale, 1);
          if (match3d.ballShadow.material) match3d.ballShadow.material.opacity = shadowOp;
        }

        // ワールド軸クォータニオン回転（オイラー軸破綻の解消・接地転がりと空中スピンの分離・マグヌス回転符号整合）
        const rollSpd = Math.hypot(rollVx, rollVz);
        const rotAxis = match3d._ballRotAxis || (match3d._ballRotAxis = new THREE.Vector3());
        const rotQuat = match3d._ballRotQuat || (match3d._ballRotQuat = new THREE.Quaternion());
        const isGroundRoll = visAirH < 0.032 || useHeldBall;
        if (rollSpd > 0.05) {
          // 進行方向 (rollVx, 0, rollVz) に対する転がり軸 = up(0,1,0) × dir = (rollVz, 0, -rollVx)
          rotAxis.set(rollVz / rollSpd, 0, -rollVx / rollSpd);
          if (isGroundRoll) {
            const dribSpinMul = (match3d._dribBall && (match3d._dribBall.spinBoost || 0) > 0) ? 1.45 : 1.05;
            const dAng = (rollSpd / 0.044) * safeDt * dribSpinMul;
            rotQuat.setFromAxisAngle(rotAxis, dAng);
            match3d.ballMesh.quaternion.premultiply(rotQuat);
          } else {
            // 空中飛行時は接地転がり式を使わず、球速に応じた自然なバックスピン（緩やかな逆回転）
            const backSpinRate = Math.min(18.0, 3.8 + rollSpd * 2.2);
            rotQuat.setFromAxisAngle(rotAxis, -backSpinRate * safeDt);
            match3d.ballMesh.quaternion.premultiply(rotQuat);
          }
        }
        if (Math.abs(rollSpin) > 0.1) {
          // マグヌス整合：spin > 0 は進行右側へ曲がる（上から見て時計回り＝ワールド -Y 回転）
          rotAxis.set(0, 1, 0);
          rotQuat.setFromAxisAngle(rotAxis, -rollSpin * safeDt * 13.5);
          match3d.ballMesh.quaternion.premultiply(rotQuat);
        }
      }
    } else {
      // PK戦モード：全22人のGLBアニメーションを継続更新し、GKダイブを自然再生
      const pkDt = Math.max(0.008, dt);
      const tickPkMixers = (nodes) => {
        if (!Array.isArray(nodes)) return;
        for (let pi = 0; pi < nodes.length; pi++) {
          const pn = nodes[pi];
          if (pn && pn.group && pn.group.visible && pn.isGlbPlayer && pn.mixer) {
            pn.mixer.update(pkDt);
            if (pn.contactShadow && pn.bones && pn.bones.Hips) {
              const pRigS = (pn.group.scale && pn.group.scale.y > 0.1) ? pn.group.scale.y : 1.0;
              const hp = pn.bones.Hips.position;
              const rSx = (pn.rig && pn.rig.scale && pn.rig.scale.x > 0.1) ? pn.rig.scale.x : 1.0;
              const rSy = (pn.rig && pn.rig.scale && pn.rig.scale.y > 0.1) ? pn.rig.scale.y : 1.0;
              const dxL = hp.x || 0, dyL = (hp.y != null ? hp.y : 0.224) - 0.224, dzL = hp.z || 0;
              const cy = Math.cos(pn.yaw || 0), sy = Math.sin(pn.yaw || 0);
              const hipAir = Math.max(0, dyL) * rSy;
              pn.contactShadow.position.set((cy * dxL + sy * dzL) * rSx, 0.010 / pRigS, (-sy * dxL + cy * dzL) * rSx);
              const cs = Math.max(0.50, 1.0 - hipAir * 2.6);
              pn.contactShadow.scale.set(cs * (1 + Math.min(0.45, Math.abs(dxL) * 1.6)), 1, cs);
              if (pn.contactShadow.material) pn.contactShadow.material.opacity = Math.max(0.20, 0.72 - hipAir * 3.0);
            }
          }
        }
      };
      tickPkMixers(match3d.homeNodes);
      tickPkMixers(match3d.awayNodes);

      if (match3d.pkGkNode && match3d.pkDiveProgress < 1) {
        match3d.pkDiveProgress = Math.min(1, match3d.pkDiveProgress + dt / 0.34);
        const dtEase = 1 - Math.pow(1 - match3d.pkDiveProgress, 2.4);
        const gz = match3d.pkGkStartZ + (match3d.pkGkTargetZ - match3d.pkGkStartZ) * dtEase;
        if (match3d.pkGkNode.isGlbPlayer) {
          // GLB選手は gk_dive_l/r の骨格アクションに任せ、水平移動のみ補間（棒倒し回転しない）
          match3d.pkGkNode.group.position.set(match3d.pkGkNode.curX, b.y, gz);
          match3d.pkGkNode.group.rotation.x = 0;
        } else {
          const pkHop = Math.sin(dtEase * Math.PI) * 0.16;
          match3d.pkGkNode.group.position.set(match3d.pkGkNode.curX, b.y + pkHop, gz);
          match3d.pkGkNode.group.rotation.x = match3d.pkGkTargetTilt * dtEase;
          if (match3d.pkGkNode.contactShadow) {
            const pRigS = (match3d.pkGkNode.group.scale && match3d.pkGkNode.group.scale.y > 0.1) ? match3d.pkGkNode.group.scale.y : 1.0;
            match3d.pkGkNode.contactShadow.position.y = (0.011 - pkHop) / pRigS;
            const pks = Math.max(0.58, 1.0 - pkHop * 1.35);
            match3d.pkGkNode.contactShadow.scale.set(pks, 1, pks * (1 + Math.abs(match3d.pkGkTargetTilt) * dtEase * 0.35));
          }
        }
      }
    }

    // 3Dボールの放物線移動＋影追従（台本再生時は applyMatchScriptFrame で直接更新済み）
    let bx = match3d.ballCurX;
    let bz = match3d.ballCurZ;
    if (!match3d.scriptActive) {
    if (match3d.ballProgress < 1) {
      match3d.ballProgress = Math.min(1, match3d.ballProgress + dt / Math.max(0.08, match3d.ballDurationSec));
    }
    const t = match3d.ballProgress;
    if (match3d.pkActive && match3d.pkPendingGoalFx && t >= 0.88) {
      const fx = match3d.pkPendingGoalFx;
      match3d.pkPendingGoalFx = null;
      match3d.goalFocusUntilTs = performance.now() + 1200;
      triggerMatchGoalDioramaEffects(fx.x, fx.z, fx.side);
    }
    // ゴールシュートは終盤まで勢いを維持して奥ネットへ鋭く突き刺す
    const easeT = match3d.ballIsGoalShot ? Math.pow(t, 0.90) : (1 - Math.pow(1 - t, 2.2));
    let bx = match3d.ballFromX + (match3d.ballToX - match3d.ballFromX) * easeT;
    let bz = match3d.ballFromZ + (match3d.ballToZ - match3d.ballFromZ) * easeT;
    const endYOff = typeof match3d.ballTargetYOffset === 'number' ? match3d.ballTargetYOffset : 0.044;
    let baseYOff = 0.044 + (endYOff - 0.044) * easeT;
    let arcY = Math.sin(t * Math.PI) * (match3d.ballIsGoalShot ? Math.min(match3d.ballArcHeight, 0.38) : match3d.ballArcHeight);
    if (match3d.prematchIntro && match3d.prematchIntro.active) {
      // 試合前演出中はボールをセンタースポットの芝上へぴったり接地固定する
      bx = 0;
      bz = 0;
      baseYOff = 0.044;
      arcY = 0;
    }

    const rotAxisNs = match3d._ballRotAxis || (match3d._ballRotAxis = new THREE.Vector3());
    const rotQuatNs = match3d._ballRotQuat || (match3d._ballRotQuat = new THREE.Quaternion());
    if (match3d.ballIsDribble && rawActiveNode && !match3d.pkActive && !isGoalCelebration) {
      const vLen = Math.hypot(rawActiveNode.vx || 0, rawActiveNode.vz || 0);
      const lead = 0.22;
      const dirX = vLen > 0.08 ? (rawActiveNode.vx / vLen) : (rawActiveNode.side === 'home' ? 1 : -1);
      const dirZ = vLen > 0.08 ? (rawActiveNode.vz / vLen) : 0;
      bx = rawActiveNode.curX + dirX * lead;
      bz = rawActiveNode.curZ + dirZ * lead;
      baseYOff = 0.044;
      arcY = Math.abs(Math.sin((rawActiveNode.walkPhase || 0) * 0.8)) * 0.024;
      if (vLen > 0.08) {
        rotAxisNs.set(dirZ, 0, -dirX);
        rotQuatNs.setFromAxisAngle(rotAxisNs, (vLen / 0.044) * dt);
        match3d.ballMesh.quaternion.premultiply(rotQuatNs);
      }
    } else if (match3d.ballProgress < 1) {
      const bdx = match3d.ballToX - match3d.ballFromX;
      const bdz = match3d.ballToZ - match3d.ballFromZ;
      const bDist = Math.hypot(bdx, bdz);
      if (bDist > 0.01) {
        const bSpeed = bDist / Math.max(0.12, match3d.ballDurationSec);
        rotAxisNs.set(bdz / bDist, 0, -bdx / bDist);
        const airHNs = baseYOff + arcY - 0.044;
        const angRate = airHNs > 0.04 ? -Math.min(16.0, 4.0 + bSpeed * 2.0) : Math.min(26.0, bSpeed / 0.044);
        rotQuatNs.setFromAxisAngle(rotAxisNs, angRate * dt);
        match3d.ballMesh.quaternion.premultiply(rotQuatNs);
      }
    }
    match3d.ballCurX = bx;
    match3d.ballCurZ = bz;
    match3d.ballMesh.position.set(bx, b.y + baseYOff + arcY, bz);
    match3d.ballShadow.position.set(bx, b.y + 0.015, bz);
    const nsAirH = Math.max(0, baseYOff + arcY - 0.044);
    const hasSoftBallShadowNs = Boolean(match3d.ballShadow.material && match3d.ballShadow.material.map);
    if (hasSoftBallShadowNs) {
      const softScaleNs = 1.0 + Math.min(0.58, nsAirH * 0.48);
      match3d.ballShadow.scale.set(softScaleNs, softScaleNs, 1);
      match3d.ballShadow.material.opacity = Math.max(0.16, 0.88 - nsAirH * 0.46);
    } else {
      const shadowScale = Math.max(0.35, 1.0 - nsAirH * 0.28);
      match3d.ballShadow.scale.set(shadowScale, shadowScale, 1);
      if (match3d.ballShadow.material) {
        match3d.ballShadow.material.opacity = Math.max(0.16, 0.54 - nsAirH * 0.16);
      }
    }
    }

    if (match3d.trailOpacity > 0) {
      match3d.trailOpacity = Math.max(0, match3d.trailOpacity - dt * (match3d.pkActive ? 0.55 : 1.15));
      match3d.trailMat.opacity = match3d.trailOpacity;
    }

    // ボール保持者＆味方選手の頭上ネームプレート情報（DOMオーバーレイ投影用に毎フレーム収集）
    let activeLabeledNode = null;
    const domFrame = match3d._domLabelFrame || (match3d._domLabelFrame = { active: null, allies: [] });
    domFrame.active = null;
    domFrame.allies.length = 0;

    const celPlateNode = (isGoalCelebration && match3d._celScorerNode && match3d._celScorerNode.group && match3d._celScorerNode.group.visible)
      ? match3d._celScorerNode
      : null;
    const recentTouchNode = (match3d.lastTouchNode && ts < (match3d.lastTouchUntilTs || 0) && match3d.lastTouchNode.group && match3d.lastTouchNode.group.visible)
      ? match3d.lastTouchNode
      : null;
    const plateNode = match3d.fullTimeHold ? null : (celPlateNode || activeHolderNode || rawActiveNode || recentTouchNode || (isBallInFlight ? match3d.lastHolderNode : null));
    if (plateNode && !match3d.pkActive && plateNode.group && plateNode.group.visible && (plateNode.name || plateNode.number)) {
      activeLabeledNode = plateNode;
      const tHex = parseSafeColor(plateNode.side === 'home' ? match3d.homeKitHex : match3d.awayKitHex, '#2ecc71');
      const isFadedPasser = !activeHolderNode && !rawActiveNode && !celPlateNode;
      const rawName = String(plateNode.name || '').trim();
      domFrame.active = { x: plateNode.curX + (plateNode._celOffX || 0), y: plateNode.group.position.y + (isGoalCelebration ? 0.50 : 0.56), z: plateNode.curZ + (plateNode._celOffZ || 0), num: plateNode.number ? `#${plateNode.number}` : '', name: rawName.length > 11 ? rawName.slice(0, 11) : rawName, accent: tHex, opacity: isFadedPasser ? 0.65 : 0.98 };
    }

    // 自チーム全員ラベルは表示せず、ボール保持者（および得点者）の1人だけを表示

    // パス受信・ダイレクト接触時の足元波紋リング更新
    if (match3d.receivePulseMesh && match3d.receivePulseMat && match3d.receivePulseProgress < 1) {
      match3d.receivePulseProgress = Math.min(1, match3d.receivePulseProgress + dt / 0.44);
      const rp = match3d.receivePulseProgress;
      const sc = 1.0 + rp * 1.45;
      match3d.receivePulseMesh.scale.set(sc, sc, 1);
      match3d.receivePulseMat.opacity = (1 - rp) * 0.72;
      if (rp >= 1) match3d.receivePulseMesh.visible = false;
    }
    // ボール接触点インパクトリング更新（カメラ方向を向いて0.20秒でフェード）
    if (match3d.touchSparkMesh && match3d.touchSparkMat && match3d.touchSparkProgress < 1) {
      match3d.touchSparkProgress = Math.min(1, match3d.touchSparkProgress + dt / 0.20);
      const sp = match3d.touchSparkProgress;
      const sc = 0.85 + sp * 1.45;
      match3d.touchSparkMesh.scale.set(sc, sc, 1);
      if (camera && match3d.touchSparkMesh.quaternion) {
        match3d.touchSparkMesh.quaternion.copy(camera.quaternion);
      }
      match3d.touchSparkMat.opacity = (1 - sp) * 0.78;
      if (sp >= 1) match3d.touchSparkMesh.visible = false;
    }

    // 足元の芝煙パーティクル更新（InstancedMesh 1ドローコール）
    if (match3d.turfDustMesh && match3d.turfDustParticles && match3d.turfDustDummy) {
      const pool = match3d.turfDustParticles;
      const dum = match3d.turfDustDummy;
      let anyActive = false;
      const dragD = Math.exp(-3.6 * dt);
      for (let di = 0; di < pool.length; di++) {
        const pt = pool[di];
        if (!pt.active) continue;
        pt.age += dt;
        if (pt.age >= pt.life) {
          pt.active = false;
          dum.position.set(0, -10, 0);
          dum.scale.set(0, 0, 0);
          dum.updateMatrix();
          match3d.turfDustMesh.setMatrixAt(di, dum.matrix);
          continue;
        }
        anyActive = true;
        pt.vx *= dragD;
        pt.vz *= dragD;
        pt.vy -= 0.72 * dt;
        pt.x += pt.vx * dt;
        pt.y = Math.max(b.y + 0.015, pt.y + pt.vy * dt);
        pt.z += pt.vz * dt;
        pt.rot += dt * 3.5;
        const p = pt.age / pt.life;
        const grow = p < 0.25 ? (0.45 + (p / 0.25) * 0.75) : (1.20 * (1 - (p - 0.25) / 0.75));
        const sc = Math.max(0.001, pt.baseScale * grow);
        dum.position.set(pt.x, pt.y, pt.z);
        dum.rotation.set(pt.rot, pt.rot * 0.7, 0);
        dum.scale.set(sc * 1.15, sc * 0.75, sc * 1.15);
        dum.updateMatrix();
        match3d.turfDustMesh.setMatrixAt(di, dum.matrix);
      }
      if (anyActive || match3d.turfDustMesh.visible) {
        match3d.turfDustMesh.instanceMatrix.needsUpdate = true;
        match3d.turfDustMesh.visible = anyActive;
      }
    }

    // ゴール着弾ショックウェーブ更新
    if (match3d.goalWaveMesh && match3d.goalWaveMat && match3d.goalWaveProgress < 1) {
      match3d.goalWaveProgress = Math.min(1, match3d.goalWaveProgress + dt / 0.78);
      const gp = match3d.goalWaveProgress;
      const gEase = 1 - Math.pow(1 - gp, 2.2);
      const sc = 0.4 + gEase * 3.4;
      match3d.goalWaveMesh.scale.set(sc, sc, 1);
      match3d.goalWaveMat.opacity = (1 - gp) * 0.88;
      if (gp >= 1) match3d.goalWaveMesh.visible = false;
    }

    // ゴールネット揺れアニメーション（着弾点を中心に奥へ膨らみ波紋状に減衰振動する頂点変形）
    if (match3d.goalNetMeshes && match3d.netShakeSide && match3d.netShakeProgress < 1) {
      const target = match3d.goalNetMeshes[match3d.netShakeSide];
      match3d.netShakeProgress = Math.min(1, match3d.netShakeProgress + dt / 1.35);
      if (target && Array.isArray(target.panels) && target.panels.length > 0) {
        const p = match3d.netShakeProgress;
        const impactZ = typeof match3d.netShakeImpactZ === 'number' ? match3d.netShakeImpactZ : (target.centerZ || 0);
        const spanZ = Math.max(0.5, target.spanZ || 2.0);
        const bulgeAmp = Math.max(0.18, (target.depthX || 0.45) * 0.72);
        const done = p >= 1;
        for (let pi = 0; pi < target.panels.length; pi++) {
          const pan = target.panels[pi];
          const posAttr = pan.geo && pan.geo.attributes && pan.geo.attributes.position;
          if (!posAttr || !pan.basePos || !pan.weights) continue;
          const arr = posAttr.array;
          const base = pan.basePos;
          const wts = pan.weights;
          const vCount = wts.length;
          if (done) {
            arr.set(base);
          } else {
            const damp = Math.pow(1 - p, 1.55);
            // 着弾直後は奥へ大きく押し出され、続けて波打つ減衰振動
            const initialPush = Math.sin(Math.min(1, p * 4.2) * Math.PI) * Math.pow(1 - p, 2.2) * 0.75;
            for (let vi = 0; vi < vCount; vi++) {
              const w = wts[vi];
              const o = vi * 3;
              if (w <= 0.001) {
                arr[o] = base[o];
                arr[o + 1] = base[o + 1];
                arr[o + 2] = base[o + 2];
                continue;
              }
              const vzWorld = pan.kind === 'back'
                ? (pan.meshPosZ + (target.sign > 0 ? -base[o] : base[o]))
                : (pan.kind === 'top' ? (pan.meshPosZ - base[o + 1]) : pan.meshPosZ);
              const zDistNorm = Math.abs(vzWorld - impactZ) / (spanZ * 0.65);
              const focus = 0.42 + 0.58 * Math.exp(-zDistNorm * zDistNorm * 1.4);
              const ripple = Math.sin(p * Math.PI * 6.0 - zDistNorm * 2.1) * damp;
              const disp = (initialPush + ripple * 0.85) * bulgeAmp * w * focus;
              if (pan.kind === 'back') {
                // PlaneGeometryローカルZが奥行き方向（回転によりワールド+X/-Xに対応）
                arr[o] = base[o];
                arr[o + 1] = base[o + 1] + Math.sin(p * Math.PI * 5.0 - zDistNorm) * damp * bulgeAmp * 0.14 * w;
                arr[o + 2] = base[o + 2] + pan.localBulgeSign * disp;
              } else if (pan.kind === 'top') {
                arr[o] = base[o] + target.sign * disp * 0.55;
                arr[o + 1] = base[o + 1];
                arr[o + 2] = base[o + 2] + Math.abs(disp) * 0.28;
              } else {
                // 左右側面：奥側の頂点が奥と外側へ引っ張られて波打つ
                arr[o] = base[o] + pan.localBackSign * disp * 0.55;
                arr[o + 1] = base[o + 1];
                arr[o + 2] = base[o + 2] + pan.localOutSign * disp * 0.34;
              }
            }
          }
          posAttr.needsUpdate = true;
        }
      } else if (target && target.mesh) {
        if (match3d.netShakeProgress >= 1) {
          target.mesh.position.x = target.baseX;
          target.mesh.scale.x = target.baseScaleX;
        } else {
          const p = match3d.netShakeProgress;
          const damp = Math.pow(1 - p, 1.65);
          const wave = Math.sin(p * Math.PI * 5.0) * damp;
          target.mesh.position.x = target.baseX + target.sign * wave * 0.12;
          target.mesh.scale.x = target.baseScaleX * (1 + Math.max(0, wave) * 0.25);
        }
      }
    }

    // ゴール時クラブカラー紙吹雪パーティクル更新
    if (match3d.confettiMesh && match3d.confettiMat && match3d.confettiElapsedSec < match3d.confettiDurationSec) {
      match3d.confettiElapsedSec += dt;
      const frac = Math.min(1, match3d.confettiElapsedSec / match3d.confettiDurationSec);
      const dummy = match3d.confettiDummy;
      for (let i = 0; i < match3d.confettiParticles.length; i++) {
        const p = match3d.confettiParticles[i];
        p.vy -= 6.8 * dt;
        p.vx *= Math.max(0.85, 1 - 1.4 * dt);
        p.vz *= Math.max(0.85, 1 - 1.4 * dt);
        p.x += (p.vx + Math.sin(ts * 0.006 + p.phase) * 0.45) * dt;
        p.y = Math.max(b.y + 0.03, p.y + p.vy * dt);
        p.z += (p.vz + Math.cos(ts * 0.005 + p.phase) * 0.45) * dt;
        p.rx += p.vrx * dt;
        p.ry += p.vry * dt;
        p.rz += p.vrz * dt;
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(p.rx, p.ry, p.rz);
        const s = 1 - frac * 0.35;
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        match3d.confettiMesh.setMatrixAt(i, dummy.matrix);
      }
      match3d.confettiMesh.instanceMatrix.needsUpdate = true;
      match3d.confettiMat.opacity = frac < 0.7 ? 0.95 : Math.max(0, (1 - frac) / 0.3 * 0.95);
      if (frac >= 1) {
        match3d.confettiMesh.visible = false;
      }
    }

    // 観客の3段階リアクション（通常揺れ / チャンス・セーブ立ち上がり / ゴール総立ちウェーブ＋両手挙げ応援躍動）
    if (activeMatchCrowdGroup) {
      const isCrowdExcited = ts < (match3d.crowdExciteUntilTs || 0);
      if (activeMatchCrowdMeta) {
        const { homeGroupA, homeGroupB, awayGroup, homeCheerGroups, awayCheerGroups } = activeMatchCrowdMeta;
        const hCheers = Array.isArray(homeCheerGroups) ? homeCheerGroups : [];
        const aCheers = Array.isArray(awayCheerGroups) ? awayCheerGroups : [];
        if (isGoalCelebration) {
          const isAwayGoal = match3d.goalScoringSide === 'away';
          const hAmp = isAwayGoal ? 0.022 : 0.25;
          const aAmp = isAwayGoal ? 0.26 : 0.018;
          homeGroupA.position.y = Math.abs(Math.sin(ts * 0.021)) * hAmp;
          homeGroupB.position.y = Math.abs(Math.sin(ts * 0.021 + 1.25)) * hAmp;
          awayGroup.position.y = Math.abs(Math.sin(ts * 0.023 + 0.55)) * aAmp;
          homeGroupA.position.x = isAwayGoal ? 0 : Math.sin(ts * 0.017) * 0.036;
          homeGroupB.position.x = isAwayGoal ? 0 : Math.sin(ts * 0.017 + 1.4) * 0.036;
          awayGroup.position.x = isAwayGoal ? Math.sin(ts * 0.019) * 0.036 : 0;
          // 両手挙げ応援ポーズ勢はさらに大きく弾み・左右に躍動
          for (let i = 0; i < hCheers.length; i++) {
            hCheers[i].position.y = isAwayGoal ? 0 : (0.04 + Math.abs(Math.sin(ts * 0.026 + i * 1.1)) * 0.14);
            hCheers[i].position.x = isAwayGoal ? 0 : Math.sin(ts * 0.022 + i * 1.5) * 0.032;
          }
          for (let i = 0; i < aCheers.length; i++) {
            aCheers[i].position.y = isAwayGoal ? (0.04 + Math.abs(Math.sin(ts * 0.027 + i)) * 0.15) : 0;
            aCheers[i].position.x = isAwayGoal ? Math.sin(ts * 0.023 + i) * 0.032 : 0;
          }
        } else if (isCrowdExcited) {
          const isSave = match3d.crowdExciteKind === 'save';
          const isAnticipation = match3d.crowdExciteKind === 'anticipation';
          const lift = isSave ? 0.088 : (isAnticipation ? 0.048 : 0.064);
          const amp = isSave ? 0.092 : (isAnticipation ? 0.046 : 0.078);
          homeGroupA.position.y = lift + Math.abs(Math.sin(ts * 0.016)) * amp;
          homeGroupB.position.y = lift + Math.abs(Math.sin(ts * 0.016 + 1.0)) * amp;
          awayGroup.position.y = lift * 0.88 + Math.abs(Math.sin(ts * 0.017 + 0.45)) * (amp * 0.94);
          homeGroupA.position.x = Math.sin(ts * 0.013) * 0.018;
          homeGroupB.position.x = Math.sin(ts * 0.013 + 1.2) * 0.018;
          awayGroup.position.x = Math.sin(ts * 0.014 + 0.5) * 0.018;
          for (let i = 0; i < hCheers.length; i++) {
            hCheers[i].position.y = 0.024 + Math.abs(Math.sin(ts * 0.021 + i * 0.9)) * 0.068;
            hCheers[i].position.x = Math.sin(ts * 0.016 + i) * 0.016;
          }
          for (let i = 0; i < aCheers.length; i++) {
            aCheers[i].position.y = 0.022 + Math.abs(Math.sin(ts * 0.022 + i * 0.9)) * 0.062;
            aCheers[i].position.x = Math.sin(ts * 0.016 + i) * 0.016;
          }
        } else {
          homeGroupA.position.y = (Math.sin(ts * 0.0032) + 1) * 0.008;
          homeGroupB.position.y = (Math.sin(ts * 0.0032 + 1.9) + 1) * 0.008;
          awayGroup.position.y = (Math.sin(ts * 0.0036 + 0.9) + 1) * 0.009;
          homeGroupA.position.x = 0;
          homeGroupB.position.x = 0;
          awayGroup.position.x = 0;
          for (let i = 0; i < hCheers.length; i++) {
            hCheers[i].position.y = (Math.sin(ts * 0.0085 + i * 1.3) + 1) * 0.012;
            hCheers[i].position.x = Math.sin(ts * 0.0062 + i) * 0.005;
          }
          for (let i = 0; i < aCheers.length; i++) {
            aCheers[i].position.y = (Math.sin(ts * 0.0090 + i) + 1) * 0.012;
            aCheers[i].position.x = Math.sin(ts * 0.0065 + i) * 0.005;
          }
        }
        activeMatchCrowdGroup.position.y = 0;
      } else if (isGoalCelebration) {
        activeMatchCrowdGroup.position.y = Math.abs(Math.sin(ts * 0.018)) * 0.16;
      } else if (activeMatchCrowdGroup.position.y !== 0) {
        activeMatchCrowdGroup.position.y = 0;
      }
      if (activeCrowdFlagMeshes.length > 0) {
        for (let i = 0; i < activeCrowdFlagMeshes.length; i++) {
          const fm = activeCrowdFlagMeshes[i];
          if (fm && fm.visible !== false) {
            fm.position.y = isGoalCelebration
              ? 0.06 + Math.abs(Math.sin(ts * 0.025 + i)) * 0.15
              : (isCrowdExcited ? 0.025 + Math.abs(Math.sin(ts * 0.018 + i)) * 0.062 : (Math.sin(ts * 0.007 + i) + 1) * 0.008);
            fm.position.x = isGoalCelebration
              ? Math.sin(ts * 0.021 + i * 1.3) * 0.055
              : (isCrowdExcited ? Math.sin(ts * 0.015 + i) * 0.022 : Math.sin(ts * 0.005 + i) * 0.006);
          }
        }
      }
    }

    // スタンドのカメラフラッシュ粒子アニメーション
    if (Array.isArray(match3d.flashSprites) && match3d.flashSprites.length > 0) {
      const isGoalBurst = ts < match3d.goalFocusUntilTs;
      for (let i = 0; i < match3d.flashSprites.length; i++) {
        const sp = match3d.flashSprites[i];
        const ud = sp.userData;
        if (!ud) continue;
        const delta = ts - ud.nextFlashTs;
        if (delta >= 0 && delta <= ud.flashDur) {
          const p = delta / ud.flashDur;
          sp.material.opacity = Math.sin(p * Math.PI) * (isGoalBurst ? 0.95 : 0.65);
        } else {
          sp.material.opacity = 0;
          if (delta > ud.flashDur) {
            const gap = isGoalBurst ? (280 + Math.random() * 650) : (1600 + Math.random() * 3800);
            ud.nextFlashTs = ts + gap;
          }
        }
      }
    }

    if ((match3d._shotShakeCd || 0) > 0) match3d._shotShakeCd = Math.max(0, match3d._shotShakeCd - dt);
    if ((match3d._shotShakeTimer || 0) > 0) match3d._shotShakeTimer = Math.max(0, match3d._shotShakeTimer - dt);

    // 試合前4カット・シネマティック演出の進行（完了またはスキップで通常カメラへシームレス接続）
    if (match3d.prematchIntro && match3d.prematchIntro.active) {
      tickMatchPrematchIntro(dt, ts);
      applyMatchRoofVisibility(false);
      return;
    }

    applyMatchRoofVisibility(false);

    // カメラ制御（PK戦・得点シーンは専用アングルへ切替、TV時は中央固定＋ボール方向ズーム、固定席時は座席固定＋パン）
    const activeCamMode = getMatchCameraMode();
    const camAspect = (camera && camera.aspect > 0) ? camera.aspect : 1.0;
    const portraitFovBoost = camAspect < 1.0 ? Math.min(22, (1.0 - camAspect) * 34) : 0;
    const isGoalZoom = ts < match3d.goalFocusUntilTs || (match3d.scriptActive && match3d.scriptCameraMode === 'goal');
    match3d._isGoalCamActive = Boolean(isGoalZoom);
    const isFixedSeatCam = !match3d.pkActive && !isGoalZoom && activeCamMode !== 'tv';
    if (isFixedSeatCam) {
      const fxRaw = match3d.scriptActive ? match3d.scriptFocusX : bx;
      const fzRaw = match3d.scriptActive ? match3d.scriptFocusZ : bz;
      const halfSpanX = Math.max(2.0, (b.maxX - b.minX) * 0.5);
      const nearGoalRatio = Math.min(1, Math.abs(fxRaw) / halfSpanX);
      if (activeCamMode === 'vip') {
        // ゴール接近時でもゴールライン・枠がフレームアウトしないよう注視追従とFOVを拡大
        targetFov = 42.0 + portraitFovBoost * 0.95 + Math.max(0, nearGoalRatio - 0.55) * 9.0;
      } else {
        targetFov = 39.5 + portraitFovBoost * 0.78;
      }
      const anchor = getFixedMatchCamAnchor(activeCamMode);
      if (anchor) {
        if (!match3d._fixedCamReady) {
          match3d._fixedCamX = anchor.x;
          match3d._fixedCamY = anchor.y;
          match3d._fixedCamZ = anchor.z;
          match3d._fixedCamReady = true;
        } else {
          const posEase = Math.min(1, dt * 5.2);
          match3d._fixedCamX += (anchor.x - match3d._fixedCamX) * posEase;
          match3d._fixedCamY += (anchor.y - match3d._fixedCamY) * posEase;
          match3d._fixedCamZ += (anchor.z - match3d._fixedCamZ) * posEase;
        }
      }
      if (activeCamMode === 'vip') {
        targetLookAtX = fxRaw * 0.92;
        targetLookAtY = b.y + 0.26;
        targetLookAtZ = fzRaw * 0.54;
      } else if (activeCamMode === 'bench') {
        targetLookAtX = fxRaw * 0.86;
        targetLookAtY = b.y + 0.42;
        targetLookAtZ = fzRaw * 0.58;
      } else {
        // ゴール裏：奥の相手ゴールやボール方向へ自然に首振り
        targetLookAtX = fxRaw * 0.72;
        targetLookAtY = b.y + 0.34;
        targetLookAtZ = fzRaw * 0.58;
      }
    } else if (!isDragging && (userManualOrbit || manualZoomActive) && !match3d.pkActive && !isGoalZoom) {
      targetFov = 39.5;
      const isZoomedIn = targetRadius < b.baseRadius * 0.85;
      if (isZoomedIn) {
        const fxZoom = match3d.scriptActive ? match3d.scriptFocusX : bx;
        const fzZoom = match3d.scriptActive ? match3d.scriptFocusZ : bz;
        const zoomFactor = Math.max(0, Math.min(1, (b.baseRadius - targetRadius) / Math.max(1, b.baseRadius * 0.6)));
        const panXRate = 0.76 + zoomFactor * 0.18;
        const panZRate = 0.42 + zoomFactor * 0.16;
        targetLookAtX = fxZoom * panXRate;
        targetLookAtY = b.y + 0.28;
        targetLookAtZ = fzZoom * panZRate;
      } else {
        targetLookAtX = 0;
        targetLookAtY = b.y + 0.24;
        targetLookAtZ = 0;
      }
      if (!manualZoomActive && userManualOrbit && lastManualOrbitTs && (ts - lastManualOrbitTs) > 4000) {
        userManualOrbit = false;
      }
    }
    if (!isDragging && (!userManualOrbit && !manualZoomActive || isGoalZoom || match3d.pkActive)) {
      if (match3d.pkActive) {
        targetFov = 39.0 + portraitFovBoost * 0.50;
        const goalX = b.maxX;
        targetLookAtX = goalX - 0.85;
        targetLookAtY = b.y + 0.46;
        targetLookAtZ = 0;
        targetTheta = -Math.PI * 0.44;
        targetPhi = 1.09;
        targetRadius = 7.0;
      } else {
        const fx = match3d.scriptActive ? match3d.scriptFocusX : bx;
        const fz = match3d.scriptActive ? match3d.scriptFocusZ : bz;
        if (isGoalZoom) {
          // ゴール時：全視点から得点者ロックオン＆回り込み専用カメラへ切替（低めの迫力ローアングル）
          targetFov = 39.0 + portraitFovBoost * 0.50;
          const celNode = (isGoalCelebration && match3d._celScorerNode && match3d._celScorerNode.group && match3d._celScorerNode.group.visible)
            ? match3d._celScorerNode
            : null;
          if (celNode) {
            const celX = celNode.curX + (celNode._celOffX || 0);
            const celZ = celNode.curZ + (celNode._celOffZ || 0);
            targetLookAtX = celX;
            targetLookAtY = b.y + 0.46;
            targetLookAtZ = celZ;
            const sideSign = celX >= 0 ? 1 : -1;
            const panSweep = Math.sin(Math.min(1, celElapsedSec / 3.8) * Math.PI * 0.5) * 0.34;
            targetTheta = sideSign * (0.18 + panSweep);
            targetPhi = 1.12;
            targetRadius = Math.max(4.4, Math.min(5.8, b.baseRadius * 0.34));
          } else {
            targetLookAtX = fx * 0.92;
            targetLookAtY = b.y + 0.42;
            targetLookAtZ = fz * 0.72;
            targetTheta = fx >= 0 ? 0.22 : -0.22;
            targetPhi = 1.10;
            targetRadius = Math.max(5.5, Math.min(7.0, b.baseRadius * 0.44));
          }
        } else if (activeCamMode === 'tv') {
          // TV画面：中央固定ポジションから広角寄りパース(FOV 38〜42°)＋低め仰角で奥スタンドと空を取り込む
          const tvAnchor = match3d.viewAnchors && match3d.viewAnchors.tv;
          if (tvAnchor) {
            targetLookAtX = fx * 0.74;
            targetLookAtY = b.y + 0.42;
            targetLookAtZ = fz * 0.44;
            const halfSpanX = Math.max(1, (b.maxX - b.minX) * 0.5);
            const distFrac = Math.min(1, Math.hypot(fx / halfSpanX, fz / Math.max(1, (b.maxZ - b.minZ) * 0.5)));
            if (match3d.scriptActive && match3d.scriptCameraMode === 'box') {
              targetFov = 32.5 - distFrac * 1.5 + portraitFovBoost;
            } else if (match3d.scriptActive && match3d.scriptCameraMode === 'highlight') {
              targetFov = 36.5 - distFrac * 2.0 + portraitFovBoost;
            } else {
              // 通常時間帯：FOV 39.3〜41.5° でチルトシフト風ミニチュア感を軽減しつつピッチ全体を明瞭に収める
              targetFov = 41.5 - distFrac * 2.2 + portraitFovBoost;
            }
          }
          targetTheta = 0.0;
          targetPhi = 1.03;
          targetRadius = b.baseRadius * 1.08;
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // 試合前シネマティック演出（4カット：俯瞰パン → ピッチレベル整列 → 注目選手アップ → キックオフ遷移）
  // --------------------------------------------------------------------------
  function computeMatchLiveBaseCameraPose() {
    const b = (match3d && match3d.bounds) || { y: 0.9, baseRadius: 14, minX: -6.2, maxX: 6.2, minZ: -4.3, maxZ: 4.3 };
    const camMode = getMatchCameraMode();
    const camAspect = (camera && camera.aspect > 0) ? camera.aspect : 1.0;
    const portraitFovBoost = camAspect < 1.0 ? Math.min(22, (1.0 - camAspect) * 34) : 0;

    if (camMode !== 'tv') {
      const anchor = getFixedMatchCamAnchor(camMode);
      const fov = camMode === 'vip' ? (42.0 + portraitFovBoost * 0.95) : (39.5 + portraitFovBoost * 0.78);
      const lookY = b.y + (camMode === 'vip' ? 0.26 : (camMode === 'bench' ? 0.42 : 0.34));
      if (anchor) {
        return { camX: anchor.x, camY: anchor.y, camZ: anchor.z, lookX: 0, lookY, lookZ: 0, fov };
      }
    }
    const tvPos = match3d && match3d.viewAnchors && match3d.viewAnchors.tv;
    const fov = 41.5 + portraitFovBoost;
    const lookY = b.y + 0.42;
    if (tvPos) {
      return { camX: tvPos.x, camY: tvPos.y, camZ: tvPos.z, lookX: 0, lookY, lookZ: 0, fov };
    }
    const r = b.baseRadius * 1.08;
    const phi = 1.03;
    return {
      camX: 0,
      camY: lookY + r * Math.cos(phi),
      camZ: r * Math.sin(phi),
      lookX: 0,
      lookY,
      lookZ: 0,
      fov
    };
  }

  function resolvePrematchHeroNode(intro) {
    if (!match3d) return null;
    const list = intro.focusSide === 'away' ? match3d.awayNodes : match3d.homeNodes;
    if (!Array.isArray(list) || list.length === 0) return null;
    if (typeof intro.focusIndex === 'number' && list[intro.focusIndex] && list[intro.focusIndex].group && list[intro.focusIndex].group.visible) {
      return list[intro.focusIndex];
    }
    const cap = list.find(n => n && n.isCaptain && !n.isGk && n.group && n.group.visible);
    if (cap) return cap;
    const outfield = list.find(n => n && !n.isGk && n.group && n.group.visible);
    return outfield || list[0] || null;
  }

  function pickPrematchHeroCameraAngle(heroNode) {
    // 注目選手の前方〜斜め前で他選手に遮られない最適なカメラ方位角を選ぶ
    const px = heroNode.curX;
    const pz = heroNode.curZ;
    // 基準方向：手前スタンド(+Z)＆ピッチ中央(0,0)寄り（背景に奥スタンドと空が入る向き）
    const toCenterX = -px * 0.45;
    const toCenterZ = 1.15 - pz * 0.18;
    const baseAng = Math.atan2(toCenterX, toCenterZ);
    const candidates = [baseAng, baseAng + 0.48, baseAng - 0.48, baseAng + 0.85, baseAng - 0.85];
    const allNodes = [...(match3d.homeNodes || []), ...(match3d.awayNodes || [])];
    let bestAng = baseAng;
    let bestScore = -999;
    for (let ci = 0; ci < candidates.length; ci++) {
      const ang = candidates[ci];
      const cx = px + Math.sin(ang) * 0.95;
      const cz = pz + Math.cos(ang) * 0.95;
      let minClear = 99;
      for (let j = 0; j < allNodes.length; j++) {
        const other = allNodes[j];
        if (!other || other === heroNode || !other.group || !other.group.visible) continue;
        // 線分 (hero -> cam) からの距離を計算
        const dx = cx - px, dz = cz - pz;
        const ox = other.curX - px, oz = other.curZ - pz;
        const tProj = Math.max(0, Math.min(1, (ox * dx + oz * dz) / Math.max(1e-4, dx * dx + dz * dz)));
        const dist = Math.hypot(ox - dx * tProj, oz - dz * tProj);
        if (dist < minClear) minClear = dist;
      }
      // 中央寄り・南寄りの自然さボーナスを加味
      const score = Math.min(1.4, minClear) - Math.abs(ci) * 0.04;
      if (score > bestScore) {
        bestScore = score;
        bestAng = ang;
      }
    }
    return bestAng;
  }

  function computePrematchAerialPose(u) {
    const b = (match3d && match3d.bounds) || { y: 0.9, baseRadius: 14 };
    const camAspect = (camera && camera.aspect > 0) ? camera.aspect : 1.0;
    const isPortrait = camAspect < 0.82;
    const e = u * u * (3 - 2 * u);
    const theta = -0.62 + e * 0.86;
    const phi = 0.84 + e * 0.11;
    const r = b.baseRadius * ((isPortrait ? 2.15 : 1.78) - e * 0.28);
    const lookY = b.y + 0.65 - e * 0.15;
    return {
      camX: r * Math.sin(phi) * Math.sin(theta),
      camY: lookY + r * Math.cos(phi),
      camZ: r * Math.sin(phi) * Math.cos(theta),
      lookX: 0,
      lookY,
      lookZ: 0,
      fov: isPortrait ? 45.0 : 41.0
    };
  }

  // 5カット構成: Cut0 俯瞰パン(2.2s) → Cut1 選手入場＆横一列整列(5.2s) → Cut2 ホームスタメン(5.2s) → Cut3 アウェイスタメン(5.2s) → Cut4 キックオフ遷移(1.0s)
  const PREMATCH_CUT_ENDS_MS = [2200, 7400, 12600, 17800, 18800];

  function setupPrematchEntranceChoreography(intro) {
    if (!match3d || !match3d.bounds) return;
    const b = match3d.bounds;
    // メインスタンド／ベンチ側（手前 +Z）から入場し、センターサークル手前(zLine = +0.15)へ横一列に整列
    const zTunnel = b.maxZ - 0.30;
    const zLine = 0.15;
    const halfSpanX = Math.max(3.6, (b.maxX - b.minX) * 0.44);
    const stepX = Math.min(0.33, (halfSpanX - 0.52) / 10);

    const initSide = (nodes, sideSign) => {
      if (!Array.isArray(nodes)) return;
      const count = nodes.length;
      for (let i = 0; i < count; i++) {
        const n = nodes[i];
        if (!n) continue;
        n._origKickoffX = typeof n.targetX === 'number' ? n.targetX : n.curX;
        n._origKickoffZ = typeof n.targetZ === 'number' ? n.targetZ : n.curZ;
        // メインスタンド側(+Z)トンネルから2列縦隊で北向き(-Z)へ入場開始
        const startX = sideSign * 0.32;
        const startZ = zTunnel + i * 0.22;
        n._introStartX = startX;
        n._introStartZ = startZ;
        // 横一列整列位置（先頭 i=0 が最外側、最後尾 i=10 がセンター寄り → 全員すれ違いなく同時整列）
        const lineSlot = (count - 1) - i;
        n._introLineX = sideSign * (0.42 + lineSlot * stepX);
        n._introLineZ = zLine;
        n._introDirectPos = true;
        n._prematchFaceYaw = 0;
        n._prematchForcedYaw = Math.PI; // 入場時は北(-Z)向きに直進
        n.curX = startX;
        n.curZ = startZ;
        n.targetX = startX;
        n.targetZ = startZ;
        n.vx = 0;
        n.vz = 0;
        n.yaw = Math.PI;
        if (n.group) {
          n.group.rotation.set(0, 0, 0);
          n.group.position.x = startX;
          n.group.position.z = startZ;
        }
        if (n.rig) {
          n.rig.rotation.set(0, Math.PI, 0);
        }
      }
    };
    initSide(match3d.homeNodes, -1);
    initSide(match3d.awayNodes, 1);
    intro.playersInitialized = true;
    intro.scatteredToKickoff = false;
  }

  function updatePrematchPlayerChoreography(intro, elapsedMs, snappedToCut = false) {
    if (!match3d || !intro.playersInitialized) return;
    const ends = Array.isArray(intro.cutEnds) && intro.cutEnds.length === 5 ? intro.cutEnds : PREMATCH_CUT_ENDS_MS;
    const e1 = ends[1];
    const walkSpd = 1.42; // 手前(+Z)から約5.0秒で22名全員が整列完了し、残り2.4秒メインスタンド向きで並ぶペース
    const tSec = Math.max(0, elapsedMs * 0.001);

    const updateSide = (nodes, sideSign) => {
      if (!Array.isArray(nodes)) return;
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (!n) continue;
        if (elapsedMs < e1) {
          // Cut 0〜Cut 1：手前(+Z)トンネルから北(-Z)へ直進 → 整列ラインで左右展開 → メインスタンド(+Z)を向いて停止整列
          const sx = n._introStartX;
          const sz = n._introStartZ;
          const lx = n._introLineX;
          const lz = n._introLineZ;
          const seg1Len = Math.max(0.01, sz - lz);           // 北向き(-Z)の行進距離
          const seg2Len = Math.max(0.01, Math.abs(lx - sx)); // 横展開距離
          const totalDist = seg1Len + seg2Len;
          const traveled = Math.max(0, tSec * walkSpd);

          let px = sx;
          let pz = sz;
          let vx = 0;
          let vz = 0;
          let forcedYaw = Math.PI;

          if (traveled <= 0.001) {
            px = sx;
            pz = sz;
            vx = 0;
            vz = 0;
            forcedYaw = Math.PI;
          } else if (traveled < seg1Len) {
            // 区間1：メインスタンド側(+Z)からセンターラインへ真っ直ぐ北向き(-Z)に歩く
            px = sx;
            pz = sz - traveled;
            vx = 0;
            vz = -walkSpd;
            forcedYaw = Math.PI;
          } else if (traveled < totalDist) {
            // 区間2：横一列の立ち位置へ左(-X)または右(+X)へ歩く
            const rem = traveled - seg1Len;
            const dirX = lx >= sx ? 1 : -1;
            px = sx + dirX * rem;
            pz = lz;
            vx = dirX * walkSpd;
            vz = 0;
            forcedYaw = dirX > 0 ? (Math.PI * 0.5) : (-Math.PI * 0.5);
          } else {
            // 区間3：整列完了！横一列に静止してメインスタンド／カメラ側(+Z)を真っ直ぐ向く
            px = lx;
            pz = lz;
            vx = 0;
            vz = 0;
            forcedYaw = 0;
          }

          n._introDirectPos = true;
          n.curX = px;
          n.curZ = pz;
          n.targetX = px;
          n.targetZ = pz;
          n.vx = vx;
          n.vz = vz;
          n._prematchFaceYaw = 0;
          n._prematchForcedYaw = forcedYaw;
          if (snappedToCut) {
            n.yaw = forcedYaw;
            if (n.rig) n.rig.rotation.set(0, forcedYaw, 0);
          }
          if (n.group) {
            n.group.rotation.set(0, 0, 0);
            n.group.position.x = px;
            n.group.position.z = pz;
          }
        } else {
          // Cut 2 以降（スタメン紹介・ピッチ背景）：整列から各選手のキックオフポジションへゆったりジョグ散開
          const kx = typeof n._origKickoffX === 'number' ? n._origKickoffX : n.targetX;
          const kz = typeof n._origKickoffZ === 'number' ? n._origKickoffZ : n.targetZ;
          n._introDirectPos = false;
          n._prematchForcedYaw = null;
          n.targetX = kx;
          n.targetZ = kz;
          n._prematchFaceYaw = sideSign < 0 ? (Math.PI * 0.5) : (-Math.PI * 0.5);
          if (snappedToCut && elapsedMs >= ends[2]) {
            n.curX = kx;
            n.curZ = kz;
            n.vx = 0;
            n.vz = 0;
            n.yaw = n._prematchFaceYaw;
            if (n.group) {
              n.group.rotation.set(0, 0, 0);
              n.group.position.x = kx;
              n.group.position.z = kz;
            }
            if (n.rig) n.rig.rotation.set(0, n.yaw, 0);
          }
        }
      }
    };

    updateSide(match3d.homeNodes, -1);
    updateSide(match3d.awayNodes, 1);
    if (elapsedMs >= e1) intro.scatteredToKickoff = true;
  }

  function restorePrematchPlayersToKickoff() {
    if (!match3d) return;
    const restoreSide = (nodes, defaultYaw) => {
      if (!Array.isArray(nodes)) return;
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (!n) continue;
        if (typeof n._origKickoffX === 'number' && typeof n._origKickoffZ === 'number') {
          n.curX = n._origKickoffX;
          n.curZ = n._origKickoffZ;
          n.targetX = n._origKickoffX;
          n.targetZ = n._origKickoffZ;
          n.vx = 0;
          n.vz = 0;
          n.yaw = defaultYaw;
          if (n.group) {
            // 重要：GLB選手は n.rig.rotation.y で向きを制御するため、n.group.rotation は必ず (0,0,0) を維持する
            n.group.rotation.set(0, 0, 0);
            n.group.position.x = n.curX;
            n.group.position.z = n.curZ;
          }
          if (n.rig) {
            n.rig.rotation.set(0, defaultYaw, 0);
          }
        }
        delete n._origKickoffX;
        delete n._origKickoffZ;
        delete n._introStartX;
        delete n._introStartZ;
        delete n._introLineX;
        delete n._introLineZ;
        delete n._introDirectPos;
        delete n._prematchFaceYaw;
        delete n._prematchForcedYaw;
      }
    };
    restoreSide(match3d.homeNodes, Math.PI * 0.5);
    restoreSide(match3d.awayNodes, -Math.PI * 0.5);
  }

  function computePrematchCutPose(intro, elapsedMs) {
    const b = (match3d && match3d.bounds) || { y: 0.9, baseRadius: 14, minX: -6.2, maxX: 6.2, minZ: -4.3, maxZ: 4.3 };
    const ends = Array.isArray(intro.cutEnds) && intro.cutEnds.length === 5 ? intro.cutEnds : PREMATCH_CUT_ENDS_MS;
    const [e0, e1, e2, e3, total] = ends;
    const camAspect = (camera && camera.aspect > 0) ? camera.aspect : 1.0;
    const isPortrait = camAspect < 0.82;
    const portraitFovBoost = camAspect < 1.0 ? Math.min(18, (1.0 - camAspect) * 28) : 0;

    // Cut 0: スタジアム俯瞰パン（全周屋根表示・トンネルから2列入場開始）
    if (elapsedMs < e0) {
      const u = Math.max(0, Math.min(1, elapsedMs / Math.max(1, e0)));
      return { cutIndex: 0, pose: computePrematchAerialPose(u) };
    }

    // Cut 1: 手前(+Z)メインスタンド側からの選手入場＆横一列整列カット（入場〜展開を捉えた後、正面を左→右へパン）
    if (elapsedMs < e1) {
      const u = Math.max(0, Math.min(1, (elapsedMs - e0) / Math.max(1, e1 - e0)));
      const spanX = Math.min(3.3, (b.maxX - b.minX) * 0.28);
      const closeZ = isPortrait ? 2.65 : 2.30;
      if (u < 0.46) {
        const uA = u / 0.46;
        const eA = uA * uA * (3 - 2 * uA);
        return {
          cutIndex: 1,
          pose: {
            camX: -spanX * 0.85 * eA - 0.85 * (1 - eA),
            camY: b.y + 1.15 - eA * 0.59,
            camZ: (isPortrait ? 3.65 : 3.15) - eA * ((isPortrait ? 3.65 : 3.15) - closeZ),
            lookX: -spanX * 0.65 * eA,
            lookY: b.y + 0.36,
            lookZ: 1.05 - eA * 0.90,
            fov: 40.5 - eA * 2.0 + portraitFovBoost * 0.52
          }
        };
      }
      const uB = (u - 0.46) / 0.54;
      const eB = uB * uB * (3 - 2 * uB);
      return {
        cutIndex: 1,
        pose: {
          camX: -spanX * 0.85 + eB * (spanX * 1.70),
          camY: b.y + 0.56 + Math.sin(uB * Math.PI) * 0.06,
          camZ: closeZ,
          lookX: -spanX * 0.65 + eB * (spanX * 1.30),
          lookY: b.y + 0.34,
          lookZ: 0.15,
          fov: 38.5 + portraitFovBoost * 0.52
        }
      };
    }

    const computePitchBackdropPose = (sideSign, uP) => {
      const e = uP * uP * (3 - 2 * uP);
      const pSpanX = Math.min(3.8, (b.maxX - b.minX) * 0.30);
      const pSpanZ = Math.max(3.6, (b.maxZ - b.minZ) * 0.58);
      return {
        camX: sideSign * pSpanX * 0.42 - sideSign * e * (pSpanX * 0.34),
        camY: b.y + (isPortrait ? 3.55 : 3.15) + e * 0.24,
        camZ: pSpanZ * (isPortrait ? 1.18 : 1.06) - e * 0.32,
        lookX: sideSign * pSpanX * 0.22 - sideSign * e * (pSpanX * 0.22),
        lookY: b.y + 0.14,
        lookZ: -0.22,
        fov: 40.0 + portraitFovBoost * 0.45
      };
    };

    // Cut 2: ホームチーム スタメン紹介（ピッチ背景・選手がポジションへ散開）
    if (elapsedMs < e2) {
      const u = Math.max(0, Math.min(1, (elapsedMs - e1) / Math.max(1, e2 - e1)));
      return { cutIndex: 2, pose: computePitchBackdropPose(-1, u) };
    }

    // Cut 3: アウェイチーム スタメン紹介（ピッチ背景）
    if (elapsedMs < e3) {
      const u = Math.max(0, Math.min(1, (elapsedMs - e2) / Math.max(1, e3 - e2)));
      return { cutIndex: 3, pose: computePitchBackdropPose(1, u) };
    }

    // Cut 4: ピッチ背景から通常の試合観戦カメラへ滑らかにズームアウト＆キックオフ接続
    const u4 = Math.max(0, Math.min(1, (elapsedMs - e3) / Math.max(1, total - e3)));
    const e4 = u4 < 0.5 ? (4 * u4 * u4 * u4) : (1 - Math.pow(-2 * u4 + 2, 3) / 2);
    const fromPose = intro.cut4StartPose || computePitchBackdropPose(1, 1.0);
    intro.cut4StartPose = fromPose;
    const toPose = computeMatchLiveBaseCameraPose();
    const arcLift = Math.sin(u4 * Math.PI) * 0.75;
    return {
      cutIndex: 4,
      pose: {
        camX: fromPose.camX + (toPose.camX - fromPose.camX) * e4,
        camY: fromPose.camY + (toPose.camY - fromPose.camY) * e4 + arcLift,
        camZ: fromPose.camZ + (toPose.camZ - fromPose.camZ) * e4,
        lookX: fromPose.lookX + (toPose.lookX - fromPose.lookX) * e4,
        lookY: fromPose.lookY + (toPose.lookY - fromPose.lookY) * e4,
        lookZ: fromPose.lookZ + (toPose.lookZ - fromPose.lookZ) * e4,
        fov: fromPose.fov + (toPose.fov - fromPose.fov) * e4
      }
    };
  }

  function restorePrematchHeroPose(intro) {
    if (!intro || !intro.heroNode) return;
    const hero = intro.heroNode;
    if (typeof intro.heroOrigYaw === 'number') {
      hero.yaw = intro.heroOrigYaw;
      if (hero.group) hero.group.rotation.y = hero.yaw;
    }
    if (hero.faceMesh && match3d && match3d.getSharedFaceMat) {
      const fh = hero.facialHair || 'none';
      const bs = hero.browStyle || 'normal';
      const fKey = `${fh}|${hero.hairHex || '#1a1a1a'}|${bs}|normal|b0`;
      hero._faceExpr = 'normal';
      hero._faceMatKey = fKey;
      const fMat = match3d.getSharedFaceMat(fh, hero.hairHex || '#1a1a1a', bs, 'normal', false);
      if (fMat) hero.faceMesh.material = fMat;
    }
  }

  function snapCameraToLiveMatchBase() {
    const live = computeMatchLiveBaseCameraPose();
    const mMode = getMatchCameraMode();
    userManualOrbit = false;
    manualZoomActive = false;
    velTheta = 0;
    camLookAtX = live.lookX; targetLookAtX = live.lookX;
    camLookAtY = live.lookY; targetLookAtY = live.lookY;
    camLookAtZ = live.lookZ; targetLookAtZ = live.lookZ;
    camFov = live.fov; targetFov = live.fov;
    if (match3d) {
      if (mMode !== 'tv') {
        match3d._fixedCamX = live.camX;
        match3d._fixedCamY = live.camY;
        match3d._fixedCamZ = live.camZ;
        match3d._fixedCamReady = true;
      } else if (match3d.bounds) {
        camTheta = 0.0; targetTheta = 0.0;
        camPhi = 1.03; targetPhi = 1.03;
        camRadius = match3d.bounds.baseRadius * 1.08;
        targetRadius = camRadius;
      }
    }
    if (camera) {
      camera.fov = camFov;
      camera.updateProjectionMatrix();
    }
  }

  function tickMatchPrematchIntro(dt, ts) {
    if (!match3d || !match3d.prematchIntro || !match3d.prematchIntro.active) return;
    const intro = match3d.prematchIntro;
    if (intro.awaitingStart) return;
    if (!intro.startTs) intro.startTs = ts;
    const elapsedMs = Math.max(0, ts - intro.startTs);
    const total = Math.max(3000, intro.durationMs || 18800);
    const progress = Math.max(0, Math.min(1, elapsedMs / total));

    const res = computePrematchCutPose(intro, elapsedMs);
    intro.pose = res.pose;
    const prevCut = intro.cutIndex;
    intro.cutIndex = res.cutIndex;

    // 観客に試合前の期待感のある軽いウェーブと応援ポーズの揺れを付与
    if (activeMatchCrowdMeta) {
      const cm = activeMatchCrowdMeta;
      const waveA = Math.max(0, Math.sin(ts * 0.0062)) * 0.036;
      const waveB = Math.max(0, Math.sin(ts * 0.0062 + 1.8)) * 0.036;
      if (cm.homeGroupA) cm.homeGroupA.position.y = waveA;
      if (cm.homeGroupB) cm.homeGroupB.position.y = waveB;
      if (cm.awayGroup) cm.awayGroup.position.y = waveA * 0.85;
    }

    if (typeof intro.onProgress === 'function') {
      intro.onProgress(progress, res.cutIndex);
    }
    if (prevCut !== res.cutIndex && typeof intro.onCutChange === 'function') {
      intro.onCutChange(res.cutIndex);
    }

    if (elapsedMs >= total) {
      finishMatchPrematchIntroInternal(false);
    }
  }

  function finishMatchPrematchIntroInternal(silent = false) {
    if (!match3d || !match3d.prematchIntro) return false;
    const intro = match3d.prematchIntro;
    const wasActive = Boolean(intro.active);
    const cb = intro.onComplete;
    intro.active = false;
    intro.onComplete = null;
    intro.onCutChange = null;
    intro.onProgress = null;
    restorePrematchPlayersToKickoff();
    match3d.prematchIntro = null;
    if (activeMatchCrowdMeta) {
      const cm = activeMatchCrowdMeta;
      if (cm.homeGroupA) cm.homeGroupA.position.y = 0;
      if (cm.homeGroupB) cm.homeGroupB.position.y = 0;
      if (cm.awayGroup) cm.awayGroup.position.y = 0;
    }
    snapCameraToLiveMatchBase();
    applyMatchRoofVisibility(true);
    updateCameraTransform();
    if (wasActive && !silent && typeof cb === 'function') {
      cb();
    }
    return wasActive;
  }

  function startMatchPrematchIntro(opts = {}) {
    if (activeMode !== 'match' || !match3d) return false;
    const cutEnds = Array.isArray(opts.cutEnds) && opts.cutEnds.length === 5 ? opts.cutEnds.slice() : PREMATCH_CUT_ENDS_MS.slice();
    const durationMs = Math.max(3000, Number(opts.durationMs) || cutEnds[cutEnds.length - 1]);
    cutEnds[cutEnds.length - 1] = durationMs;
    const nowTs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    const intro = {
      active: true,
      startTs: nowTs,
      durationMs,
      cutEnds,
      cutIndex: 0,
      playersInitialized: false,
      scatteredToKickoff: false,
      cut4StartPose: null,
      pose: computePrematchAerialPose(0),
      onCutChange: typeof opts.onCutChange === 'function' ? opts.onCutChange : null,
      onProgress: typeof opts.onProgress === 'function' ? opts.onProgress : null,
      onComplete: typeof opts.onComplete === 'function' ? opts.onComplete : null
    };
    match3d.prematchIntro = intro;
    setupPrematchEntranceChoreography(intro);
    updatePrematchPlayerChoreography(intro, 0, false);
    applyMatchRoofVisibility(true);
    updateCameraTransform();
    if (typeof intro.onCutChange === 'function') {
      intro.onCutChange(0);
    }
    return true;
  }

  function advanceMatchPrematchIntroCut() {
    if (activeMode !== 'match' || !match3d || !match3d.prematchIntro || !match3d.prematchIntro.active) {
      return { finished: true, cutIndex: 4 };
    }
    const intro = match3d.prematchIntro;
    const ends = Array.isArray(intro.cutEnds) && intro.cutEnds.length === 5 ? intro.cutEnds : PREMATCH_CUT_ENDS_MS;
    const curCut = Number(intro.cutIndex) || 0;
    // Cut 3（アウェイスタメン紹介）または Cut 4（キックオフ遷移）からのタップは即キックオフ完了へ
    if (curCut >= 3) {
      finishMatchPrematchIntroInternal(false);
      return { finished: true, cutIndex: 4 };
    }
    const nextElapsed = ends[curCut] + 10;
    const nowTs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    intro.startTs = nowTs - nextElapsed;
    intro.cut4StartPose = null;
    if (!intro.playersInitialized) {
      setupPrematchEntranceChoreography(intro);
    }
    updatePrematchPlayerChoreography(intro, nextElapsed, true);
    const res = computePrematchCutPose(intro, nextElapsed);
    intro.cutIndex = res.cutIndex;
    intro.pose = res.pose;
    applyMatchRoofVisibility(true);
    updateCameraTransform();
    if (typeof intro.onProgress === 'function') {
      intro.onProgress(Math.max(0, Math.min(1, nextElapsed / Math.max(1, intro.durationMs))), res.cutIndex);
    }
    if (typeof intro.onCutChange === 'function') {
      intro.onCutChange(res.cutIndex);
    }
    return { finished: false, cutIndex: res.cutIndex };
  }

  function skipMatchPrematchIntro(opts = {}) {
    return finishMatchPrematchIntroInternal(Boolean(opts && opts.silent));
  }

  function isMatchPrematchIntroActive() {
    return Boolean(activeMode === 'match' && match3d && match3d.prematchIntro && match3d.prematchIntro.active);
  }

  // --------------------------------------------------------------------------
  // 照明演出：投光器・屋根裏ライトの軽量グロースプライト＆ライトビーム（時間帯連動）
  // --------------------------------------------------------------------------
  function ensureGlowTexture(THREE, kind) {
    if (kind === 'street' && streetGlowTexture) return streetGlowTexture;
    if (kind === 'roof' && roofGlowTexture) return roofGlowTexture;
    if (kind !== 'street' && kind !== 'roof' && floodGlowTexture) return floodGlowTexture;
    if (typeof document === 'undefined') return null;

    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const cx = 64;
    const cy = 64;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, 64);
    if (kind === 'street') {
      grad.addColorStop(0.0, 'rgba(255, 244, 210, 0.96)');
      grad.addColorStop(0.24, 'rgba(255, 206, 120, 0.50)');
      grad.addColorStop(0.58, 'rgba(243, 156, 18, 0.16)');
      grad.addColorStop(1.0, 'rgba(243, 156, 18, 0.0)');
    } else if (kind === 'roof') {
      grad.addColorStop(0.0, 'rgba(255, 252, 242, 0.95)');
      grad.addColorStop(0.20, 'rgba(255, 240, 204, 0.62)');
      grad.addColorStop(0.50, 'rgba(255, 220, 158, 0.22)');
      grad.addColorStop(0.80, 'rgba(255, 204, 130, 0.06)');
      grad.addColorStop(1.0, 'rgba(255, 198, 120, 0.0)');
    } else {
      grad.addColorStop(0.0, 'rgba(255, 254, 248, 1.0)');
      grad.addColorStop(0.16, 'rgba(255, 244, 214, 0.84)');
      grad.addColorStop(0.38, 'rgba(255, 226, 168, 0.42)');
      grad.addColorStop(0.68, 'rgba(255, 204, 126, 0.13)');
      grad.addColorStop(1.0, 'rgba(255, 190, 95, 0.0)');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    if (kind === 'street') {
      streetGlowTexture = tex;
    } else if (kind === 'roof') {
      roofGlowTexture = tex;
    } else {
      floodGlowTexture = tex;
    }
    return tex;
  }

  function createVolumetricBeamMesh(THREE, originVec, targetVec, topRadius, bottomRadius, opacity) {
    const dir = new THREE.Vector3().subVectors(targetVec, originVec);
    const len = dir.length();
    if (len < 0.8) return null;

    const segs = getQualityProfile().beamSegs;
    const geo = new THREE.CylinderGeometry(topRadius, bottomRadius, len, segs, 1, true);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xfff1cf) },
        uOpacity: { value: opacity || 0.16 }
      },
      vertexShader: [
        'varying vec2 vUv;',
        'varying vec3 vNormalView;',
        'varying vec3 vViewDir;',
        'void main() {',
        '  vUv = uv;',
        '  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);',
        '  vNormalView = normalize(normalMatrix * normal);',
        '  vViewDir = normalize(-mvPos.xyz);',
        '  gl_Position = projectionMatrix * mvPos;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uColor;',
        'uniform float uOpacity;',
        'varying vec2 vUv;',
        'varying vec3 vNormalView;',
        'varying vec3 vViewDir;',
        'void main() {',
        '  float edgeFade = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.55);',
        '  float topFade = smoothstep(1.0, 0.88, vUv.y);',
        '  float bottomFade = pow(smoothstep(0.0, 0.92, vUv.y), 1.45);',
        '  float alpha = edgeFade * topFade * bottomFade * uOpacity;',
        '  gl_FragColor = vec4(uColor, alpha);',
        '}'
      ].join('\n'),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });

    const mesh = new THREE.Mesh(geo, mat);
    const mid = new THREE.Vector3().addVectors(originVec, targetVec).multiplyScalar(0.5);
    mesh.position.copy(mid);
    const quat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, -1, 0),
      dir.clone().normalize()
    );
    mesh.quaternion.copy(quat);
    mesh.renderOrder = 5;
    return mesh;
  }

  function buildNightAtmosphereEffects(THREE, root, model, opts, isSeatMap) {
    activeGlareSprites = [];
    activeBeamCount = 0;
    activeGlareCount = 0;

    const preset = normalizeTimePreset((opts && opts.timePreset) || activeTimePreset);
    // デーゲーム時は投光器ビーム・発光グレア・街灯グローを非表示にして自然な日中表現と描画軽量化を両立
    if (preset === 'day') return;

    const isEvening = preset === 'evening';
    const glowScaleMult = isEvening ? 0.92 : 1.08;
    const glowOpacityMult = isEvening ? 0.74 : 1.0;
    const beamOpacityMult = isEvening ? 0.62 : 1.0;
    const floodTintHex = isEvening ? 0xffebc2 : 0xfff5dc;
    const roofTintHex = isEvening ? 0xffe6b8 : 0xfff2d2;

    const fxGroup = new THREE.Group();
    fxGroup.name = 'NightAtmosphereFX';

    model.updateMatrixWorld(true);
    const pitchBox = new THREE.Box3();
    let hasPitch = false;
    const floodCenters = [];
    const roofGlowPoints = [];
    const streetCenters = [];
    let roofRingBox = null;

    const tmpBox = new THREE.Box3();
    const isMatchFx = Boolean(opts && opts.mode === 'match');
    model.traverse((obj) => {
      if (!obj.isMesh) return;
      const n = obj.name || '';
      if (!obj.visible && !(isMatchFx && /_RoofLED$/i.test(n))) return;
      if (/^Pitch_Turf$/i.test(n)) {
        pitchBox.expandByObject(obj);
        hasPitch = true;
      } else if (/^(?:Tower_.*_HeadLamp|WingPylonLamp_\d+)$/i.test(n)) {
        tmpBox.setFromObject(obj);
        if (!tmpBox.isEmpty()) {
          const c = new THREE.Vector3();
          tmpBox.getCenter(c);
          floodCenters.push(c);
        }
      } else if (/^Roof_LED_Ring$/i.test(n)) {
        tmpBox.setFromObject(obj);
        if (!tmpBox.isEmpty()) {
          roofRingBox = tmpBox.clone();
        }
      } else if (/_RoofLED$/i.test(n)) {
        tmpBox.setFromObject(obj);
        if (!tmpBox.isEmpty()) {
          const c = new THREE.Vector3();
          const sz = new THREE.Vector3();
          tmpBox.getCenter(c);
          tmpBox.getSize(sz);
          const isLongX = sz.x >= sz.z;
          const span = Math.max(sz.x, sz.z);
          const offsets = span > 4.5 ? [-0.34, 0, 0.34] : [-0.24, 0.24];
          let roofStandSide = null;
          if (/^Stand_Main_/i.test(n)) roofStandSide = 'south';
          else if (/^Stand_Back_/i.test(n)) roofStandSide = 'north';
          else if (/^Stand_West_/i.test(n)) roofStandSide = 'west';
          else if (/^Stand_East_/i.test(n)) roofStandSide = 'east';
          offsets.forEach((f) => {
            roofGlowPoints.push({
              pos: new THREE.Vector3(
                c.x + (isLongX ? sz.x * f : 0),
                tmpBox.min.y - 0.04,
                c.z + (isLongX ? 0 : sz.z * f)
              ),
              scaleX: Math.max(2.1, Math.min(3.8, span * 0.28)),
              scaleY: 1.55,
              roofStandSide
            });
          });
        }
      } else if (/^LampBulb_\d+$/i.test(n)) {
        tmpBox.setFromObject(obj);
        if (!tmpBox.isEmpty()) {
          const c = new THREE.Vector3();
          tmpBox.getCenter(c);
          streetCenters.push(c);
        }
      }
    });

    const pitchCenter = new THREE.Vector3(0, 1.0, 0);
    if (hasPitch) {
      pitchBox.getCenter(pitchCenter);
      pitchCenter.y = pitchBox.max.y + 0.35;
    }

    // 内周リング照明を持つスタジアムはリング周囲8点に柔らかな屋根裏ライトグローを配置
    if (!isSeatMap && roofRingBox) {
      const rc = new THREE.Vector3();
      const rs = new THREE.Vector3();
      roofRingBox.getCenter(rc);
      roofRingBox.getSize(rs);
      const rx = rs.x * 0.42;
      const rz = rs.z * 0.42;
      const ry = roofRingBox.min.y + 0.04;
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + Math.PI * 0.125;
        const px = rc.x + Math.cos(ang) * rx;
        const pz = rc.z + Math.sin(ang) * rz;
        roofGlowPoints.push({
          pos: new THREE.Vector3(px, ry, pz),
          scaleX: 2.9,
          scaleY: 2.0
        });
      }
      // 独立投光器がないスタジアムはリング4隅を投光ビーム起点にする
      if (floodCenters.length === 0) {
        const bx = rs.x * 0.35;
        const bz = rs.z * 0.35;
        [
          [rc.x - bx, ry, rc.z - bz],
          [rc.x + bx, ry, rc.z - bz],
          [rc.x - bx, ry, rc.z + bz],
          [rc.x + bx, ry, rc.z + bz]
        ].forEach(([x, y, z]) => floodCenters.push(new THREE.Vector3(x, y, z)));
      }
    }

    const floodTex = ensureGlowTexture(THREE, 'flood');
    const roofTex = ensureGlowTexture(THREE, 'roof');
    const streetTex = ensureGlowTexture(THREE, 'street');

    // 1. 投光器のライトビーム（光の筋）＋放射グロースプライト（擬似ブルーム）
    // モバイルの試合中はフィルレート負荷の大きい加算ライトビームを省略し動作を優先
    const skipBeamsForMobileMatch = getQualityProfile().skipBeamsInMatch && activeMode === 'match';
    if (!isSeatMap && floodCenters.length > 0) {
      const isRingBased = Boolean(roofRingBox && !model.getObjectByName('WingPylonLamp_0') && !model.getObjectByName('Tower_1_1_HeadLamp'));
      floodCenters.forEach((origin, idx) => {
        if (!skipBeamsForMobileMatch) {
          const aimOffset = new THREE.Vector3(
            (origin.x > 0 ? -1 : 1) * 1.4,
            0,
            (origin.z > 0 ? -1 : 1) * 1.0
          );
          const beamTarget = pitchCenter.clone().add(aimOffset);
          const beamMesh = createVolumetricBeamMesh(
            THREE,
            origin,
            beamTarget,
            isRingBased ? 0.55 : 0.72,
            isRingBased ? 3.8 : 4.6,
            (isRingBased ? 0.105 : 0.14) * beamOpacityMult
          );
          if (beamMesh) {
            fxGroup.add(beamMesh);
            activeBeamCount++;
          }
        }

        if (floodTex) {
          const spMat = new THREE.SpriteMaterial({
            map: floodTex,
            color: floodTintHex,
            transparent: true,
            opacity: Math.min(0.95, (isRingBased ? 0.54 : 0.88) * glowOpacityMult),
            depthWrite: false,
            blending: THREE.AdditiveBlending
          });
          const sp = new THREE.Sprite(spMat);
          sp.position.copy(origin);
          const baseScale = (isRingBased ? 3.5 : 5.0) * glowScaleMult;
          sp.scale.set(baseScale, baseScale, 1);
          sp.renderOrder = 6;
          sp.userData = { baseScale, baseScaleX: baseScale, baseScaleY: baseScale, phase: idx * 1.35, baseOpacity: spMat.opacity };
          fxGroup.add(sp);
          activeGlareSprites.push(sp);
          activeGlareCount++;
        }
      });
    }

    // 2. 屋根裏ライト（スタンド屋根裏LED・リング照明）の柔らかい擬似ブルーム
    if (!isSeatMap && roofTex && roofGlowPoints.length > 0) {
      roofGlowPoints.forEach((pt, idx) => {
        const spMat = new THREE.SpriteMaterial({
          map: roofTex,
          color: roofTintHex,
          transparent: true,
          opacity: Math.min(0.75, 0.52 * glowOpacityMult),
          depthWrite: false,
          blending: THREE.AdditiveBlending
        });
        const sp = new THREE.Sprite(spMat);
        sp.position.copy(pt.pos);
        const sx = pt.scaleX * glowScaleMult;
        const sy = pt.scaleY * glowScaleMult;
        sp.scale.set(sx, sy, 1);
        sp.renderOrder = 5;
        sp.userData = {
          baseScale: sx,
          baseScaleX: sx,
          baseScaleY: sy,
          phase: idx * 0.72 + 0.5,
          baseOpacity: spMat.opacity,
          roofStandSide: pt.roofStandSide || null
        };
        fxGroup.add(sp);
        activeGlareSprites.push(sp);
        if (matchRoofCutawayState && Array.isArray(matchRoofCutawayState.roofSprites)) {
          matchRoofCutawayState.roofSprites.push(sp);
        }
        activeGlareCount++;
      });
    }

    // 3. 外周広場街灯の暖色グレア（夕暮れ・ナイター時）
    if (streetTex && streetCenters.length > 0) {
      streetCenters.forEach((pos, idx) => {
        const spMat = new THREE.SpriteMaterial({
          map: streetTex,
          color: 0xffd280,
          transparent: true,
          opacity: Math.min(0.85, (isSeatMap ? 0.42 : 0.68) * glowOpacityMult),
          depthWrite: false,
          blending: THREE.AdditiveBlending
        });
        const sp = new THREE.Sprite(spMat);
        sp.position.copy(pos);
        const baseScale = (isSeatMap ? 1.05 : 1.45) * glowScaleMult;
        sp.scale.set(baseScale, baseScale, 1);
        sp.renderOrder = 4;
        sp.userData = { baseScale, baseScaleX: baseScale, baseScaleY: baseScale, phase: idx * 0.9, baseOpacity: spMat.opacity };
        fxGroup.add(sp);
        activeGlareSprites.push(sp);
        activeGlareCount++;
      });
    }

    root.add(fxGroup);
  }

  function createUnifiedPitchTexture(THREE) {
    // 芝＋シャープ白線を1枚に統合し、テクスチャメモリ・オーバードローを半減
    if (cachedPitchTexture) return cachedPitchTexture;
    if (typeof document === 'undefined') return null;
    const qProfile = getQualityProfile();
    const W = qProfile.pitchW;
    const H = qProfile.pitchH;
    const S = W / 1024;
    const padX = 54 * S;
    const padY = 44 * S;
    const fw = W - padX * 2;
    const fh = H - padY * 2;
    const midX = W * 0.5;
    const midY = H * 0.5;

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#0e361c';
    ctx.fillRect(0, 0, W, H);

    // 18本刈り目ストライプ（深いエメラルド）
    const stripes = 18;
    const stripeW = W / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = (i % 2 === 0) ? '#1b5a2f' : '#144924';
      ctx.fillRect(i * stripeW, 0, Math.ceil(stripeW) + 1, H);
    }

    const yBands = 12;
    const bandH = H / yBands;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
    for (let j = 0; j < yBands; j += 2) {
      ctx.fillRect(0, j * bandH, W, bandH);
    }

    ctx.fillStyle = 'rgba(5, 16, 10, 0.24)';
    ctx.fillRect(0, 0, W, padY);
    ctx.fillRect(0, H - padY, W, padY);
    ctx.fillRect(0, padY, padX, fh);
    ctx.fillRect(W - padX, padY, padX, fh);

    // 控えめな芝ノイズ
    const rng = createSeededRng(20261220);
    const grainCount = qProfile.crowdLowGeo ? 1800 : 4000;
    for (let i = 0; i < grainCount; i++) {
      const gx = rng() * W;
      const gy = rng() * H;
      ctx.fillStyle = rng() > 0.5 ? 'rgba(130, 210, 140, 0.055)' : 'rgba(6, 20, 10, 0.075)';
      ctx.fillRect(gx, gy, 2.0, 1.6);
    }

    // ゴール前・センターの控えめな踏圧
    [
      [padX + 28 * S, midY, 44 * S, 64 * S, 0.22],
      [padX + fw - 28 * S, midY, 44 * S, 64 * S, 0.22],
      [midX, midY, 64 * S, 64 * S, 0.11]
    ].forEach(([wx, wy, rx, ry, alpha]) => {
      ctx.save();
      ctx.translate(wx, wy);
      ctx.scale(1, ry / rx);
      const wg = ctx.createRadialGradient(0, 0, 4, 0, 0, rx);
      wg.addColorStop(0.0, `rgba(68, 86, 40, ${alpha})`);
      wg.addColorStop(1.0, 'rgba(68, 86, 40, 0.0)');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    const vig = ctx.createRadialGradient(midX, midY, fh * 0.28, midX, midY, W * 0.62);
    vig.addColorStop(0.0, 'rgba(255, 255, 255, 0.04)');
    vig.addColorStop(0.7, 'rgba(0, 0, 0, 0.0)');
    vig.addColorStop(1.0, 'rgba(0, 8, 4, 0.28)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    // シャープな極細白線
    ctx.strokeStyle = 'rgba(236, 244, 238, 0.94)';
    ctx.fillStyle = 'rgba(236, 244, 238, 0.94)';
    ctx.lineWidth = Math.max(1.8, 2.0 * S);
    ctx.lineCap = 'square';
    ctx.lineJoin = 'miter';
    ctx.strokeRect(padX, padY, fw, fh);

    ctx.beginPath();
    ctx.moveTo(midX, padY);
    ctx.lineTo(midX, padY + fh);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(midX, midY, 82 * S, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(midX, midY, 3.0 * S, 0, Math.PI * 2);
    ctx.fill();

    const penW = 144 * S;
    const penH = 330 * S;
    const goalW = 52 * S;
    const goalH = 154 * S;
    ctx.strokeRect(padX, midY - penH / 2, penW, penH);
    ctx.strokeRect(padX, midY - goalH / 2, goalW, goalH);
    ctx.strokeRect(padX + fw - penW, midY - penH / 2, penW, penH);
    ctx.strokeRect(padX + fw - goalW, midY - goalH / 2, goalW, goalH);

    const leftSpotX = padX + 104 * S;
    const rightSpotX = padX + fw - 104 * S;
    ctx.beginPath();
    ctx.arc(leftSpotX, midY, 2.7 * S, 0, Math.PI * 2);
    ctx.arc(rightSpotX, midY, 2.7 * S, 0, Math.PI * 2);
    ctx.fill();

    const arcR = 68 * S;
    const dxArc = penW - 104 * S;
    const arcHalfAngle = Math.acos(Math.max(-1, Math.min(1, dxArc / arcR)));
    ctx.beginPath();
    ctx.arc(leftSpotX, midY, arcR, -arcHalfAngle, arcHalfAngle);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rightSpotX, midY, arcR, Math.PI - arcHalfAngle, Math.PI + arcHalfAngle);
    ctx.stroke();

    const cr = 18 * S;
    ctx.lineWidth = Math.max(1.6, 1.8 * S);
    ctx.beginPath();
    ctx.arc(padX, padY, cr, 0, Math.PI * 0.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(padX + fw, padY, cr, Math.PI * 0.5, Math.PI);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(padX + fw, padY + fh, cr, Math.PI, Math.PI * 1.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(padX, padY + fh, cr, Math.PI * 1.5, Math.PI * 2);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = getSafeMaxAnisotropy();
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    if ('encoding' in tex && THREE.sRGBEncoding !== undefined) {
      tex.encoding = THREE.sRGBEncoding;
    }
    tex.needsUpdate = true;
    cachedPitchTexture = tex;
    return tex;
  }

  function applyEnhancedPitchSurface(THREE, root, model) {
    let pitchMesh = null;
    model.updateMatrixWorld(true);
    model.traverse((obj) => {
      if (obj.isMesh && /^Pitch_Turf$/i.test(obj.name || '')) {
        pitchMesh = obj;
      }
    });
    if (!pitchMesh) return;

    const pitchTex = createUnifiedPitchTexture(THREE);
    if (!pitchTex) return;

    if (pitchMesh.material && !Array.isArray(pitchMesh.material)) {
      const cloned = pitchMesh.material.clone();
      cloned.map = pitchTex;
      if (cloned.color && typeof cloned.color.setHex === 'function') {
        cloned.color.setHex(0xffffff);
      }
      if (typeof cloned.roughness === 'number') cloned.roughness = 0.90;
      if (typeof cloned.metalness === 'number') cloned.metalness = 0.0;
      if (typeof cloned.envMapIntensity === 'number') cloned.envMapIntensity = 0.36;
      cloned.needsUpdate = true;
      pitchMesh.material = cloned;
      pitchMesh.userData.isSharedGlbAsset = false;
      pitchMesh.userData.isSharedGlbGeoOnly = true;
    }
  }

  function createGoalNetTexture(THREE) {
    if (cachedGoalNetTexture) return cachedGoalNetTexture;
    if (typeof document === 'undefined') return null;
    // 高解像度＋柔らかい半透明網目で遠景モアレ・白チカチカを完全に抑止
    const S = 256;
    const canvas = document.createElement('canvas');
    canvas.width = S;
    canvas.height = S;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.clearRect(0, 0, S, S);
    ctx.fillStyle = 'rgba(224, 232, 240, 0.07)';
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = 'rgba(228, 236, 244, 0.78)';
    ctx.lineWidth = 4.2;
    const step = 32;
    ctx.beginPath();
    for (let i = 0; i <= S; i += step) {
      ctx.moveTo(i, 0);
      ctx.lineTo(i, S);
      ctx.moveTo(0, i);
      ctx.lineTo(S, i);
    }
    ctx.stroke();

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 2);
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = getSafeMaxAnisotropy();
    tex.needsUpdate = true;
    cachedGoalNetTexture = tex;
    return tex;
  }

  function redrawLedScoreboardCanvas(st) {
    if (!st || !st.ctx || !st.canvas) return;
    const ctx = st.ctx;
    const W = st.canvas.width;
    const H = st.canvas.height;
    const isMatchMode = Boolean(st.isMatchMode);

    // 漆黒LEDドットマトリクス地＋周囲のダークフレーム
    ctx.fillStyle = '#05080d';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, W - 4, H - 4);

    // 上部アクセント帯（チームカラー＋明るい視認ライン）
    ctx.fillStyle = st.primaryHex || '#2ecc71';
    ctx.fillRect(6, 6, W - 12, 8);
    ctx.fillStyle = st.secondaryHex || '#f39c12';
    ctx.fillRect(6, H - 12, W - 12, 6);

    // 上部ステータス（鮮やかな発光黄色テキスト：試合中は経過時間を同期表示）
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 16px "Barlow Condensed", "Roboto Mono", monospace';
    ctx.fillStyle = '#fde047';
    const topLabel = isMatchMode
      ? (st.clockText ? `LIVE  ${st.clockText}` : 'MATCHDAY  LIVE')
      : 'STADIUM  ARENA';
    ctx.fillText(topLabel, W * 0.5, 29);

    // メインスコア／クロック行（白＋黄LEDドット風くっきりコントラスト）
    ctx.font = '900 32px "Barlow Condensed", "Roboto Mono", monospace';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(st.cleanHome, W * 0.20, 68, 82);
    ctx.fillText(st.cleanAway, W * 0.80, 68, 82);

    // 中央スコアボックス（発光イエロー）
    ctx.fillStyle = '#111827';
    ctx.fillRect(W * 0.37, 46, W * 0.26, 42);
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(W * 0.37, 46, W * 0.26, 42);
    ctx.font = '900 30px "Barlow Condensed", "Roboto Mono", monospace';
    ctx.fillStyle = '#fde047';
    const scoreStr = isMatchMode
      ? `${st.homeScore} - ${st.awayScore}`
      : '90:00';
    ctx.fillText(scoreStr, W * 0.5, 68);

    // 下部インフォライン（白テキスト）
    ctx.font = '700 14px "Barlow Condensed", "Roboto Mono", monospace';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(isMatchMode ? 'OFFICIAL FIXTURE' : 'WELCOME SUPPORTERS', W * 0.5, 102);

    // 微細LEDスキャンライン（電光掲示板の粒感）
    ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
    for (let y = 14; y < H - 12; y += 3) {
      ctx.fillRect(6, y, W - 12, 1);
    }

    if (st.texture) {
      st.texture.needsUpdate = true;
    }
  }

  function updateMatchScoreboard(payload = {}) {
    if (!activeScoreboardState || !activeScoreboardState.isMatchMode) return false;
    const st = activeScoreboardState;
    const nextH = (typeof payload.homeScore === 'number' && Number.isFinite(payload.homeScore))
      ? Math.max(0, Math.floor(payload.homeScore))
      : st.homeScore;
    const nextA = (typeof payload.awayScore === 'number' && Number.isFinite(payload.awayScore))
      ? Math.max(0, Math.floor(payload.awayScore))
      : st.awayScore;
    const nextClock = (typeof payload.clockText === 'string') ? payload.clockText : st.clockText;
    if (nextH === st.homeScore && nextA === st.awayScore && nextClock === st.clockText) {
      return false;
    }
    st.homeScore = nextH;
    st.awayScore = nextA;
    st.clockText = nextClock;
    redrawLedScoreboardCanvas(st);
    return true;
  }

  function createLedScoreboardTexture(THREE, clubName, primaryHex, secondaryHex, isMatchMode, extraOpts = null) {
    if (typeof document === 'undefined') return null;
    const W = 256;
    const H = 128;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const homeRaw = (extraOpts && extraOpts.homeShortCode) || clubName || 'HOME';
    const awayRaw = (extraOpts && extraOpts.awayShortCode) || (isMatchMode ? 'AWAY' : 'CLUB');
    const cleanHome = String(homeRaw).replace(/[\s・]+/g, '').slice(0, 4).toUpperCase() || 'HOME';
    const cleanAway = String(awayRaw).replace(/[\s・]+/g, '').slice(0, 4).toUpperCase() || (isMatchMode ? 'AWAY' : 'CLUB');

    const tex = new THREE.CanvasTexture(canvas);
    // GLBメッシュのglTF UVは flipY=false が正立、自前PlaneGeometryは flipY=true が正立
    if (extraOpts && typeof extraOpts.flipY === 'boolean') {
      tex.flipY = extraOpts.flipY;
    }
    tex.anisotropy = getSafeMaxAnisotropy();
    if ('encoding' in tex && THREE.sRGBEncoding !== undefined) {
      tex.encoding = THREE.sRGBEncoding;
    }
    tex.userData = { isDynamicTexture: true };

    const st = {
      canvas,
      ctx,
      texture: tex,
      cleanHome,
      cleanAway,
      primaryHex: primaryHex || '#2ecc71',
      secondaryHex: secondaryHex || '#f39c12',
      isMatchMode: Boolean(isMatchMode),
      homeScore: (extraOpts && typeof extraOpts.homeScore === 'number') ? Math.max(0, Math.floor(extraOpts.homeScore)) : 0,
      awayScore: (extraOpts && typeof extraOpts.awayScore === 'number') ? Math.max(0, Math.floor(extraOpts.awayScore)) : 0,
      clockText: (extraOpts && typeof extraOpts.clockText === 'string') ? extraOpts.clockText : ''
    };
    redrawLedScoreboardCanvas(st);
    activeScoreboardState = st;
    return tex;
  }

  function createSupporterBannerTexture(THREE) {
    if (typeof document === 'undefined') return null;
    const W = 128;
    const H = 32;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // ベース白（InstancedMesh の instanceColor が乗算される）
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, 0, W, H);
    // 上下の黒縁ストライプ
    ctx.fillStyle = 'rgba(15, 23, 42, 0.62)';
    ctx.fillRect(0, 0, W, 4);
    ctx.fillRect(0, H - 4, W, 4);
    // 中央の応援文字風グラフィックバー（高コントラスト）
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    for (let x = 10; x < W - 14; x += 14) {
      ctx.fillRect(x, 10, 9, 12);
    }
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    for (let x = 12; x < W - 14; x += 28) {
      ctx.fillRect(x, 13, 5, 6);
    }

    const tex = new THREE.CanvasTexture(canvas);
    if ('encoding' in tex && THREE.sRGBEncoding !== undefined) {
      tex.encoding = THREE.sRGBEncoding;
    }
    tex.userData = { isDynamicTexture: true };
    tex.needsUpdate = true;
    return tex;
  }

  function enhanceGoalsAndDugouts(THREE, root, model, opts) {
    const primaryHex = parseSafeColor(opts && opts.primaryColor, '#2ecc71');
    const secondaryHex = parseSafeColor(opts && opts.secondaryColor, '#f39c12');
    const isMatchMode = Boolean(opts && opts.mode === 'match');
    const isSeatMap = Boolean(opts && opts.mode === 'seatmap');
    const currentPreset = normalizeTimePreset((opts && opts.timePreset) || activeTimePreset);
    const isLitTime = currentPreset === 'evening' || currentPreset === 'night';
    const qProfile = getQualityProfile();
    const detailGroup = new THREE.Group();
    detailGroup.name = 'PitchPropsEnhancement';

    const netMeshes = [];
    const dugoutMeshes = [];
    const scoreboardScreens = [];
    const roofLedPoints = [];
    let roofRingBox = null;
    const pitchBox = new THREE.Box3();
    let hasPitch = false;

    model.updateMatrixWorld(true);
    const scanBox = new THREE.Box3();
    model.traverse((obj) => {
      if (!obj.isMesh) return;
      const n = obj.name || '';
      const mn = (obj.material && !Array.isArray(obj.material)) ? (obj.material.name || '') : '';
      if (/^Pitch_Turf$/i.test(n)) {
        pitchBox.expandByObject(obj);
        hasPitch = true;
      } else if (/^Goal_Net_/i.test(n)) {
        netMeshes.push(obj);
      } else if (/^Dugout_/i.test(n)) {
        dugoutMeshes.push(obj);
      } else if (mn === 'Mat_Scoreboard' || /^Scoreboard_.*_Scr/i.test(n)) {
        scoreboardScreens.push(obj);
      } else if (obj.visible && /^Roof_LED_Ring$/i.test(n)) {
        scanBox.setFromObject(obj);
        if (!scanBox.isEmpty()) roofRingBox = scanBox.clone();
      } else if ((obj.visible || isMatchMode) && /_RoofLED$/i.test(n)) {
        scanBox.setFromObject(obj);
        if (!scanBox.isEmpty()) {
          const c = new THREE.Vector3();
          const s = new THREE.Vector3();
          scanBox.getCenter(c);
          scanBox.getSize(s);
          const isLongX = s.x >= s.z;
          const span = Math.max(s.x, s.z);
          const offsets = span > 4.5 ? [-0.34, 0, 0.34] : [-0.24, 0.24];
          offsets.forEach((f) => {
            roofLedPoints.push({
              x: c.x + (isLongX ? s.x * f : 0),
              y: scanBox.min.y - 0.02,
              z: c.z + (isLongX ? 0 : s.z * f),
              rotY: isLongX ? 0 : Math.PI * 0.5
            });
          });
        }
      }
    });

    // 1. ゴールネットを高分割・アンチエイリアス自前メッシュへ置換（白チカチカ解消＋頂点波打ち揺れ対応）
    if (netMeshes.length > 0) {
      const netTex = createGoalNetTexture(THREE);
      const customNetMat = new THREE.MeshBasicMaterial({
        map: netTex || null,
        color: 0xe2e8f0,
        transparent: true,
        opacity: 0.74,
        alphaTest: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
      });
      const frameMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.35,
        metalness: 0.45
      });
      const tmpBox = new THREE.Box3();
      const sz = new THREE.Vector3();
      const ctr = new THREE.Vector3();

      netMeshes.forEach((nm) => {
        tmpBox.setFromObject(nm);
        if (tmpBox.isEmpty()) return;
        tmpBox.getSize(sz);
        tmpBox.getCenter(ctr);

        // 元のGLBネットはモアレ・チカチカ原因になるため非表示化（Box3計測は維持）
        nm.visible = false;
        nm.castShadow = false;

        // 寸法算出
        const isRight = ctr.x >= 0;
        const sign = isRight ? 1 : -1;
        const backX = isRight ? tmpBox.max.x : tmpBox.min.x;
        const frontX = isRight ? tmpBox.min.x : tmpBox.max.x;
        const topY = tmpBox.max.y;
        const botY = tmpBox.min.y;
        const h = Math.max(0.2, topY - botY);
        const depthX = Math.max(0.15, Math.abs(backX - frontX));
        const z0 = tmpBox.min.z;
        const z1 = tmpBox.max.z;
        const spanZ = Math.max(0.3, z1 - z0);

        const netGroup = new THREE.Group();
        netGroup.name = isRight ? 'CustomGoalNetRight' : 'CustomGoalNetLeft';
        const panels = [];

        // (a) 背面ネット（16 x 8 分割：上下端と左右端の枠際を固定し中央〜奥が大きく波打つ）
        const backGeo = new THREE.PlaneGeometry(spanZ, h, 16, 8);
        const backPos = backGeo.attributes.position;
        const backWts = new Float32Array(backPos.count);
        for (let i = 0; i < backPos.count; i++) {
          const u = (backPos.getX(i) / spanZ) + 0.5; // 0..1
          const v = (backPos.getY(i) / h) + 0.5;     // 0=地面..1=上バー
          const edgeZ = Math.sin(Math.max(0, Math.min(1, u)) * Math.PI);
          const edgeY = Math.sin(Math.max(0, Math.min(1, v)) * Math.PI);
          // 地面際(v=0)と上バー際(v=1)を弱めつつ、中腹が大きく膨らむ
          backWts[i] = Math.pow(edgeZ, 0.55) * (0.25 + 0.75 * Math.pow(edgeY, 0.7));
        }
        const backMesh = new THREE.Mesh(backGeo, customNetMat);
        backMesh.position.set(backX, botY + h * 0.5, ctr.z);
        backMesh.rotation.y = isRight ? (Math.PI / 2) : (-Math.PI / 2);
        backMesh.renderOrder = 4;
        netGroup.add(backMesh);
        panels.push({
          kind: 'back',
          geo: backGeo,
          basePos: new Float32Array(backPos.array),
          weights: backWts,
          meshPosZ: ctr.z,
          localBulgeSign: 1
        });

        // (b) 上面ネット（8 x 16 分割：前縁クロスバー側を固定し奥側が揺れる）
        const topGeo = new THREE.PlaneGeometry(depthX, spanZ, 8, 16);
        const topPos = topGeo.attributes.position;
        const topWts = new Float32Array(topPos.count);
        for (let i = 0; i < topPos.count; i++) {
          const lx = topPos.getX(i); // -depthX/2 .. +depthX/2
          const depthFrac = isRight ? ((lx / depthX) + 0.5) : (0.5 - (lx / depthX)); // 0=前縁, 1=奥縁
          const u = (topPos.getY(i) / spanZ) + 0.5;
          topWts[i] = Math.max(0, Math.min(1, depthFrac)) * Math.pow(Math.sin(Math.max(0, Math.min(1, u)) * Math.PI), 0.5);
        }
        const topMesh = new THREE.Mesh(topGeo, customNetMat);
        topMesh.position.set((frontX + backX) * 0.5, topY, ctr.z);
        topMesh.rotation.x = -Math.PI / 2;
        topMesh.renderOrder = 4;
        netGroup.add(topMesh);
        panels.push({
          kind: 'top',
          geo: topGeo,
          basePos: new Float32Array(topPos.array),
          weights: topWts,
          meshPosZ: ctr.z
        });

        // (c) 左右側面ネット（8 x 8 分割：前ポスト側を固定し奥側が連動して波打つ）
        [z0, z1].forEach((zPos, sIdx) => {
          const sideGeo = new THREE.PlaneGeometry(depthX, h, 8, 8);
          const sidePos = sideGeo.attributes.position;
          const sideWts = new Float32Array(sidePos.count);
          for (let i = 0; i < sidePos.count; i++) {
            const lx = sidePos.getX(i);
            const depthFrac = isRight ? ((lx / depthX) + 0.5) : (0.5 - (lx / depthX));
            const v = (sidePos.getY(i) / h) + 0.5;
            sideWts[i] = Math.max(0, Math.min(1, depthFrac)) * (0.25 + 0.75 * Math.sin(Math.max(0, Math.min(1, v)) * Math.PI));
          }
          const sideMesh = new THREE.Mesh(sideGeo, customNetMat);
          sideMesh.position.set((frontX + backX) * 0.5, botY + h * 0.5, zPos);
          sideMesh.renderOrder = 4;
          netGroup.add(sideMesh);
          panels.push({
            kind: 'side',
            geo: sideGeo,
            basePos: new Float32Array(sidePos.array),
            weights: sideWts,
            meshPosZ: zPos,
            localBackSign: sign,
            localOutSign: sIdx === 0 ? -1 : 1
          });
        });

        detailGroup.add(netGroup);
        nm.userData.customGoalNetRig = {
          group: netGroup,
          panels,
          sign,
          depthX,
          spanZ,
          centerZ: ctr.z
        };

        // 後部サポートフレーム（ゴール奥側を細パイプで引き締め）
        const r = Math.max(0.018, h * 0.025);
        const backPostGeo = new THREE.CylinderGeometry(r, r, h, 6);
        [z0, z1].forEach((zPos) => {
          const bp = new THREE.Mesh(backPostGeo, frameMat);
          bp.position.set(backX, botY + h * 0.5, zPos);
          detailGroup.add(bp);

          const sideRail = new THREE.Mesh(new THREE.BoxGeometry(depthX, r * 2, r * 2), frameMat);
          sideRail.position.set((frontX + backX) * 0.5, topY, zPos);
          detailGroup.add(sideRail);
        });
        const backBar = new THREE.Mesh(new THREE.BoxGeometry(r * 2, r * 2, Math.max(0.2, z1 - z0)), frameMat);
        backBar.position.set(backX, topY, ctr.z);
        detailGroup.add(backBar);
      });
    }

    // 2. ダグアウト（元の灰色ボックスを半透明ガラスキャノピー・金属フレーム・チームカラー座席・接地影へ置換）
    if (dugoutMeshes.length > 0) {
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.65 });
      const glassMat = new THREE.MeshStandardMaterial({
        color: 0xa5d8ff,
        roughness: 0.14,
        metalness: 0.12,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const baseMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.78, metalness: 0.15 });
      const seatColorA = new THREE.Color(primaryHex);
      const seatColorB = new THREE.Color(secondaryHex);
      const seatMatA = new THREE.MeshStandardMaterial({ color: seatColorA, roughness: 0.48, metalness: 0.08 });
      const seatMatB = new THREE.MeshStandardMaterial({ color: seatColorB, roughness: 0.48, metalness: 0.08 });
      const contactTex = ensureContactShadowTexture(THREE);

      const tmpBox = new THREE.Box3();
      const sz = new THREE.Vector3();
      const ctr = new THREE.Vector3();

      dugoutMeshes.forEach((dm, idx) => {
        tmpBox.setFromObject(dm);
        if (tmpBox.isEmpty()) return;
        tmpBox.getSize(sz);
        tmpBox.getCenter(ctr);

        // 元の箱を非表示にしてジオメトリは触らない
        dm.visible = false;

        const w = Math.max(0.8, sz.x);
        const h = Math.max(0.32, sz.y);
        const d = Math.max(0.32, sz.z);
        const botY = tmpBox.min.y;
        const backSign = ctr.z >= 0 ? 1 : -1; // +Z側が背面、-Z(ピッチ側)が開口
        const backZ = ctr.z + backSign * (d * 0.46);
        const dg = new THREE.Group();
        dg.position.set(ctr.x, botY, ctr.z);

        // ベース台座
        const base = new THREE.Mesh(new THREE.BoxGeometry(w, 0.055, d), baseMat);
        base.position.y = 0.0275;
        base.receiveShadow = true;
        dg.add(base);

        // 金属ピラー（左右＋中央）
        const pillarGeo = new THREE.BoxGeometry(0.045, h, 0.045);
        const pillarCast = getQualityProfile().pillarCastShadow;
        [-w * 0.47, 0, w * 0.47].forEach((px) => {
          const p = new THREE.Mesh(pillarGeo, frameMat);
          p.position.set(px, h * 0.5, backZ - ctr.z);
          p.castShadow = pillarCast;
          dg.add(p);
        });

        // 半透明ガラスバックパネル & 側面パネル
        const backGlass = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.96, h * 0.88), glassMat);
        backGlass.position.set(0, h * 0.5, backZ - ctr.z);
        dg.add(backGlass);

        const sideGlassGeo = new THREE.PlaneGeometry(d * 0.92, h * 0.86);
        [-w * 0.48, w * 0.48].forEach((sx) => {
          const sg = new THREE.Mesh(sideGlassGeo, glassMat);
          sg.rotation.y = Math.PI / 2;
          sg.position.set(sx, h * 0.48, 0);
          dg.add(sg);
        });

        // 傾斜／アーチ風ガラスキャノピー屋根＋フロントフレーム
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, 0.028, d * 1.06), glassMat);
        canopy.position.set(0, h * 0.97, -backSign * d * 0.04);
        canopy.rotation.x = backSign * -0.10;
        dg.add(canopy);

        const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, 0.036, 0.036), frameMat);
        frontTrim.position.set(0, h * 0.92, -backSign * d * 0.50);
        dg.add(frontTrim);

        // チームカラーバケットシート（6席）
        const seatCount = 6;
        const seatGeo = new THREE.BoxGeometry((w * 0.78) / seatCount, 0.14, 0.16);
        const backRestGeo = new THREE.BoxGeometry((w * 0.78) / seatCount, 0.18, 0.045);
        for (let s = 0; s < seatCount; s++) {
          const sx = -w * 0.39 + ((s + 0.5) / seatCount) * (w * 0.78);
          const sMat = (idx === 0) ? seatMatA : seatMatB;
          const seat = new THREE.Mesh(seatGeo, sMat);
          seat.position.set(sx, 0.14, (backZ - ctr.z) * 0.62);
          dg.add(seat);
          const rest = new THREE.Mesh(backRestGeo, sMat);
          rest.position.set(sx, 0.25, (backZ - ctr.z) * 0.80);
          dg.add(rest);
        }

        // ダグアウト下の接地シャドウ
        if (contactTex) {
          const csMat = new THREE.MeshBasicMaterial({
            map: contactTex,
            transparent: true,
            opacity: 0.62,
            depthWrite: false
          });
          const cs = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.24, d * 1.5), csMat);
          cs.rotation.x = -Math.PI / 2;
          cs.position.y = 0.008;
          cs.renderOrder = 1;
          dg.add(cs);
        }

        // テクニカルエリア白線枠（ピッチ側エプロン上に描画）
        const taMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.78 });
        const taW = w * 1.18;
        const taD = 0.44;
        const taCz = -backSign * (d * 0.5 + taD * 0.5 + 0.05);
        const taFront = new THREE.Mesh(new THREE.PlaneGeometry(taW, 0.032), taMat);
        taFront.rotation.x = -Math.PI / 2;
        taFront.position.set(0, 0.016, taCz - backSign * taD * 0.5);
        dg.add(taFront);
        [-taW * 0.5, taW * 0.5].forEach((sx) => {
          const taSide = new THREE.Mesh(new THREE.PlaneGeometry(0.032, taD), taMat);
          taSide.rotation.x = -Math.PI / 2;
          taSide.position.set(sx, 0.016, taCz);
          dg.add(taSide);
        });

        // ベンチ脇の給水ボトルクレート＆控えサッカーボール
        const crate = new THREE.Mesh(
          new THREE.BoxGeometry(0.20, 0.14, 0.14),
          new THREE.MeshStandardMaterial({ color: idx === 0 ? primaryHex : secondaryHex, roughness: 0.6 })
        );
        crate.position.set(w * 0.58, 0.07, -backSign * 0.06);
        dg.add(crate);
        const spareBallMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
        const spareBallGeo = new THREE.SphereGeometry(0.052, 6, 5);
        [-0.08, 0.07].forEach((bxOff) => {
          const sb = new THREE.Mesh(spareBallGeo, spareBallMat);
          sb.position.set(-w * 0.58 + bxOff, 0.054, -backSign * 0.08);
          dg.add(sb);
        });

        detailGroup.add(dg);
      });

      // 第4審判テーブル＆LED交代ボード（2つのダグアウトの中間）
      if (dugoutMeshes.length >= 2) {
        const b0 = new THREE.Box3().setFromObject(dugoutMeshes[0]);
        const b1 = new THREE.Box3().setFromObject(dugoutMeshes[1]);
        if (!b0.isEmpty() && !b1.isEmpty()) {
          const midX = ((b0.min.x + b0.max.x) + (b1.min.x + b1.max.x)) * 0.25;
          const midZ = ((b0.min.z + b0.max.z) + (b1.min.z + b1.max.z)) * 0.25;
          const midY = Math.min(b0.min.y, b1.min.y);
          const tableG = new THREE.Group();
          tableG.position.set(midX, midY, midZ);
          const tbl = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 0.28), frameMat);
          tbl.position.y = 0.17;
          tableG.add(tbl);
          const subBoard = new THREE.Mesh(
            new THREE.BoxGeometry(0.32, 0.18, 0.03),
            new THREE.MeshBasicMaterial({ color: 0x0b1118 })
          );
          subBoard.position.set(0, 0.44, 0);
          tableG.add(subBoard);
          const subGreen = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.11), new THREE.MeshBasicMaterial({ color: 0x22c55e, toneMapped: false }));
          subGreen.position.set(-0.07, 0.44, -0.018);
          subGreen.rotation.y = Math.PI;
          tableG.add(subGreen);
          const subRed = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.11), new THREE.MeshBasicMaterial({ color: 0xef4444, toneMapped: false }));
          subRed.position.set(0.07, 0.44, -0.018);
          subRed.rotation.y = Math.PI;
          tableG.add(subRed);
          detailGroup.add(tableG);
        }
      }
    }

    // 3. LED風スコアボード強化（既存GLB画面は flipY=false で正立、無設置球場の自前Planeは flipY=true で正立）
    activeScoreboardState = null;
    const useGlbScoreboard = scoreboardScreens.length > 0;
    const sbTex = createLedScoreboardTexture(THREE, opts && opts.clubName, primaryHex, secondaryHex, isMatchMode, {
      homeShortCode: opts && opts.homeShortCode,
      awayShortCode: opts && opts.awayShortCode,
      homeScore: opts && typeof opts.homeScore === 'number' ? opts.homeScore : 0,
      awayScore: opts && typeof opts.awayScore === 'number' ? opts.awayScore : 0,
      clockText: opts && typeof opts.clockText === 'string' ? opts.clockText : '',
      flipY: !useGlbScoreboard
    });
    if (sbTex) {
      const sbLedMat = new THREE.MeshBasicMaterial({
        map: sbTex,
        color: 0xffffff,
        toneMapped: false
      });
      if (useGlbScoreboard) {
        scoreboardScreens.forEach((scMesh) => {
          scMesh.material = sbLedMat;
          scMesh.userData.isSharedGlbAsset = false;
          scMesh.userData.isSharedGlbGeoOnly = true;
        });
      } else if (hasPitch && !isSeatMap) {
        // community_park 等スコアボード未搭載スタジアムにも北側奥へ小型LEDスコアボードを設置
        const pCtr = new THREE.Vector3();
        pitchBox.getCenter(pCtr);
        const sbGroup = new THREE.Group();
        sbGroup.name = 'AutoLedScoreboard';
        const sbY = pitchBox.max.y + 2.35;
        const sbZ = pitchBox.min.z - 2.45;
        const housingMat = new THREE.MeshStandardMaterial({ color: 0x161c24, roughness: 0.65, metalness: 0.45 });
        const housing = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.25, 0.24), housingMat);
        housing.position.set(pCtr.x, sbY, sbZ);
        sbGroup.add(housing);
        const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.96, 1.06), sbLedMat);
        screen.position.set(pCtr.x, sbY, sbZ + 0.13);
        sbGroup.add(screen);
        [-1.1, 1.1].forEach((px) => {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 2.35, 6), housingMat);
          pole.position.set(pCtr.x + px, pitchBox.max.y + 1.15, sbZ);
          sbGroup.add(pole);
        });
        detailGroup.add(sbGroup);
      }
    }

    // 4. 屋根裏の軒下ライト器具（Step 1 の軽量グロースプライトと同座標に連動配置）
    if (!isSeatMap && roofRingBox) {
      const rc = new THREE.Vector3();
      const rs = new THREE.Vector3();
      roofRingBox.getCenter(rc);
      roofRingBox.getSize(rs);
      const rx = rs.x * 0.42;
      const rz = rs.z * 0.42;
      const ry = roofRingBox.min.y + 0.03;
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + Math.PI * 0.125;
        roofLedPoints.push({
          x: rc.x + Math.cos(ang) * rx,
          y: ry,
          z: rc.z + Math.sin(ang) * rz,
          rotY: -ang
        });
      }
    }
    if (!isSeatMap && roofLedPoints.length > 0 && typeof THREE.InstancedMesh === 'function') {
      const dummy = new THREE.Object3D();
      const roofClipPlanes = (isMatchMode && matchRoofCutawayState && matchRoofCutawayState.clipPlane)
        ? [matchRoofCutawayState.clipPlane]
        : null;
      const fixGeo = new THREE.BoxGeometry(0.62, 0.10, 0.24);
      const fixMat = new THREE.MeshStandardMaterial({
        color: 0x1e2630,
        roughness: 0.55,
        metalness: 0.55,
        clippingPlanes: roofClipPlanes
      });
      const fixIm = new THREE.InstancedMesh(fixGeo, fixMat, roofLedPoints.length);
      fixIm.name = 'RoofEaves_Fixtures';

      const lensGeo = new THREE.BoxGeometry(0.52, 0.05, 0.16);
      const lensMat = isLitTime
        ? new THREE.MeshBasicMaterial({ color: currentPreset === 'night' ? 0xfff6dc : 0xffe8b8, toneMapped: false, clippingPlanes: roofClipPlanes })
        : new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.35, metalness: 0.2, clippingPlanes: roofClipPlanes });
      const lensIm = new THREE.InstancedMesh(lensGeo, lensMat, roofLedPoints.length);
      lensIm.name = 'RoofEaves_Lenses';

      roofLedPoints.forEach((pt, i) => {
        dummy.position.set(pt.x, pt.y + 0.04, pt.z);
        dummy.rotation.set(0, pt.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        fixIm.setMatrixAt(i, dummy.matrix);

        dummy.position.set(pt.x, pt.y - 0.02, pt.z);
        dummy.updateMatrix();
        lensIm.setMatrixAt(i, dummy.matrix);
      });
      fixIm.instanceMatrix.needsUpdate = true;
      lensIm.instanceMatrix.needsUpdate = true;
      detailGroup.add(fixIm);
      detailGroup.add(lensIm);
    }

    // 5. ピッチ周辺の細かい基準物（カメラマン＆TV中継カメラ・コーナー広告看板・スタンド最前列横断幕）
    if (hasPitch && typeof THREE.InstancedMesh === 'function') {
      const pCtr = new THREE.Vector3();
      const pSz = new THREE.Vector3();
      pitchBox.getCenter(pCtr);
      pitchBox.getSize(pSz);
      const halfX = pSz.x * 0.5;
      const halfZ = pSz.z * 0.5;
      const py = pitchBox.max.y;
      const dummy = new THREE.Object3D();
      const tmpCol = new THREE.Color();

      // (a) タッチライン＆ゴール裏の中継カメラマン小シルエット（三脚カメラ＋ビブス姿カメラマン）
      const camSpots = [
        // 左ゴール裏（広告看板後ろ）
        { x: pCtr.x - halfX - 0.88, z: pCtr.z - 2.25, rotY: Math.PI * 0.5 },
        { x: pCtr.x - halfX - 0.88, z: pCtr.z - 1.55, rotY: Math.PI * 0.48 },
        { x: pCtr.x - halfX - 0.88, z: pCtr.z + 1.55, rotY: Math.PI * 0.52 },
        { x: pCtr.x - halfX - 0.88, z: pCtr.z + 2.25, rotY: Math.PI * 0.5 },
        // 右ゴール裏
        { x: pCtr.x + halfX + 0.88, z: pCtr.z - 2.25, rotY: -Math.PI * 0.5 },
        { x: pCtr.x + halfX + 0.88, z: pCtr.z - 1.55, rotY: -Math.PI * 0.48 },
        { x: pCtr.x + halfX + 0.88, z: pCtr.z + 1.55, rotY: -Math.PI * 0.52 },
        { x: pCtr.x + halfX + 0.88, z: pCtr.z + 2.25, rotY: -Math.PI * 0.5 },
        // バックスタンド側タッチライン中央・コーナー付近
        { x: pCtr.x - 3.6, z: pCtr.z - halfZ - 0.96, rotY: 0 },
        { x: pCtr.x, z: pCtr.z - halfZ - 0.96, rotY: 0 },
        { x: pCtr.x + 3.6, z: pCtr.z - halfZ - 0.96, rotY: 0 },
        // メインスタンド側コーナー付近
        { x: pCtr.x - 4.4, z: pCtr.z + halfZ + 0.96, rotY: Math.PI },
        { x: pCtr.x + 4.4, z: pCtr.z + halfZ + 0.96, rotY: Math.PI }
      ];
      const useCamSpots = qProfile.mode === 'low' ? camSpots.slice(0, 8) : camSpots;
      if (useCamSpots.length > 0) {
        const bibGeo = new THREE.CylinderGeometry(0.068, 0.082, 0.24, 6);
        const bibMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, metalness: 0.05 });
        const bibIm = new THREE.InstancedMesh(bibGeo, bibMat, useCamSpots.length);
        bibIm.name = 'Pitchside_Cameramen';

        const camRigGeo = new THREE.BoxGeometry(0.11, 0.11, 0.26);
        const camRigMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.55 });
        const camRigIm = new THREE.InstancedMesh(camRigGeo, camRigMat, useCamSpots.length);
        camRigIm.name = 'Pitchside_TvCameras';

        const tripodGeo = new THREE.CylinderGeometry(0.02, 0.08, 0.24, 4);
        const tripodIm = new THREE.InstancedMesh(tripodGeo, camRigMat, useCamSpots.length);
        tripodIm.name = 'Pitchside_CameraTripods';

        useCamSpots.forEach((sp, i) => {
          const fwdX = Math.sin(sp.rotY);
          const fwdZ = Math.cos(sp.rotY);
          // カメラマン本体（高視認オレンジ／イエロービブス）
          dummy.position.set(sp.x - fwdX * 0.14, py + 0.14, sp.z - fwdZ * 0.14);
          dummy.rotation.set(0.12, sp.rotY, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          bibIm.setMatrixAt(i, dummy.matrix);
          tmpCol.setHex(i % 2 === 0 ? 0xf97316 : 0xeab308);
          bibIm.setColorAt(i, tmpCol);

          // 三脚＆大型TVレンズボディ
          dummy.position.set(sp.x + fwdX * 0.06, py + 0.12, sp.z + fwdZ * 0.06);
          dummy.rotation.set(0, sp.rotY, 0);
          dummy.updateMatrix();
          tripodIm.setMatrixAt(i, dummy.matrix);

          dummy.position.set(sp.x + fwdX * 0.10, py + 0.27, sp.z + fwdZ * 0.10);
          dummy.updateMatrix();
          camRigIm.setMatrixAt(i, dummy.matrix);
        });
        bibIm.instanceMatrix.needsUpdate = true;
        if (bibIm.instanceColor) bibIm.instanceColor.needsUpdate = true;
        tripodIm.instanceMatrix.needsUpdate = true;
        camRigIm.instanceMatrix.needsUpdate = true;
        detailGroup.add(bibIm);
        detailGroup.add(tripodIm);
        detailGroup.add(camRigIm);
      }

      // (b) コーナー4隅のサブ広告看板（ピッチ外周の引き締め基準物）
      const cornerAdGeo = new THREE.BoxGeometry(1.15, 0.26, 0.06);
      const cornerAdMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55, metalness: 0.25 });
      const cornerAdStripeMat = new THREE.MeshBasicMaterial({ color: primaryHex, toneMapped: false });
      const cornerAdStripeGeo = new THREE.PlaneGeometry(1.06, 0.08);
      [
        { sx: -1, sz: -1, rotY: Math.PI * 0.25 },
        { sx: 1, sz: -1, rotY: -Math.PI * 0.25 },
        { sx: -1, sz: 1, rotY: Math.PI * 0.75 },
        { sx: 1, sz: 1, rotY: -Math.PI * 0.75 }
      ].forEach((ca) => {
        const cx = pCtr.x + ca.sx * (halfX + 0.62);
        const cz = pCtr.z + ca.sz * (halfZ + 0.62);
        const cg = new THREE.Group();
        cg.position.set(cx, py + 0.14, cz);
        cg.rotation.y = ca.rotY;
        cg.add(new THREE.Mesh(cornerAdGeo, cornerAdMat));
        const st = new THREE.Mesh(cornerAdStripeGeo, cornerAdStripeMat);
        st.position.set(0, 0.02, 0.036);
        cg.add(st);
        detailGroup.add(cg);
      });

      // (c) スタンド最前列のサポーター横断幕（バナー：1ドローコール InstancedMesh）
      const bannerList = [];
      const bSpanX = halfX * 0.88;
      const bSpanZ = halfZ * 0.84;
      const northCols = qProfile.mode === 'low' ? 5 : 7;
      for (let i = 0; i < northCols; i++) {
        const f = ((i + 0.5) / northCols) * 2 - 1;
        bannerList.push({ x: pCtr.x + f * bSpanX, y: py + 0.44, z: pCtr.z - halfZ - 1.24, rotY: 0, w: 1.45, colorIdx: i });
        bannerList.push({ x: pCtr.x + f * bSpanX, y: py + 0.44, z: pCtr.z + halfZ + 1.24, rotY: Math.PI, w: 1.45, colorIdx: i + 1 });
      }
      const sideCols = qProfile.mode === 'low' ? 3 : 5;
      for (let i = 0; i < sideCols; i++) {
        const f = ((i + 0.5) / sideCols) * 2 - 1;
        bannerList.push({ x: pCtr.x - halfX - 1.18, y: py + 0.44, z: pCtr.z + f * bSpanZ, rotY: Math.PI * 0.5, w: 1.32, colorIdx: i + 2 });
        bannerList.push({ x: pCtr.x + halfX + 1.18, y: py + 0.44, z: pCtr.z + f * bSpanZ, rotY: -Math.PI * 0.5, w: 1.32, colorIdx: i + 3 });
      }
      if (bannerList.length > 0) {
        const bannerTex = createSupporterBannerTexture(THREE);
        const bannerGeo = new THREE.PlaneGeometry(1.0, 0.25);
        const bannerMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: bannerTex || null,
          roughness: 0.78,
          metalness: 0.04,
          side: THREE.DoubleSide
        });
        const bannerIm = new THREE.InstancedMesh(bannerGeo, bannerMat, bannerList.length);
        bannerIm.name = 'StandFront_SupporterBanners';
        const bannerPalette = [primaryHex, secondaryHex, '#f8fafc', '#1e293b'];
        bannerList.forEach((bn, i) => {
          dummy.position.set(bn.x, bn.y, bn.z);
          dummy.rotation.set(0, bn.rotY, 0);
          dummy.scale.set(bn.w, 1.0, 1.0);
          dummy.updateMatrix();
          bannerIm.setMatrixAt(i, dummy.matrix);
          tmpCol.set(bannerPalette[bn.colorIdx % bannerPalette.length]);
          bannerIm.setColorAt(i, tmpCol);
        });
        bannerIm.instanceMatrix.needsUpdate = true;
        if (bannerIm.instanceColor) bannerIm.instanceColor.needsUpdate = true;
        detailGroup.add(bannerIm);
      }
    }

    if (detailGroup.children.length > 0) {
      root.add(detailGroup);
    }
  }

  function createLedBoardTexture(THREE, clubName, sponsorNames, primaryHex, secondaryHex) {
    if (typeof document === 'undefined') return null;
    const qProfile = getQualityProfile();
    const W = qProfile.ledW;
    const H = qProfile.ledH;
    const S = W / 1024;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // ベース：ダークLEDパネル
    ctx.fillStyle = '#070c12';
    ctx.fillRect(0, 0, W, H);

    // 上下チームカラー発光帯
    const band = Math.round(7 * S);
    ctx.fillStyle = primaryHex;
    ctx.fillRect(0, 0, W, band);
    ctx.fillRect(0, H - band, W, band);

    // グラデーションの背景アクセント
    const bgGrad = ctx.createLinearGradient(0, 0, W, 0);
    bgGrad.addColorStop(0.0, 'rgba(255,255,255,0.0)');
    bgGrad.addColorStop(0.25, `${primaryHex}33`);
    bgGrad.addColorStop(0.5, 'rgba(255,255,255,0.0)');
    bgGrad.addColorStop(0.75, `${secondaryHex}33`);
    bgGrad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, band, W, H - band * 2);

    // 表示するスポンサー＆クラブ名セグメントを組み立て
    const cleanClub = String(clubName || 'MATCHDAY LIVE').trim().toUpperCase().slice(0, 22);
    const cleanSponsors = (Array.isArray(sponsorNames) ? sponsorNames : [])
      .map((s) => String(s || '').trim().toUpperCase())
      .filter(Boolean)
      .slice(0, 4);
    const segments = cleanSponsors.length > 0
      ? [cleanClub, ...cleanSponsors]
      : [cleanClub, 'OFFICIAL MATCHDAY', cleanClub, 'FOOTBALL CLUB'];

    ctx.font = `900 ${Math.round(27 * S)}px system-ui, -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';

    const segW = W / segments.length;
    segments.forEach((label, idx) => {
      const cx = segW * idx + segW * 0.5;
      // 区切りバー（セカンダリ／プライマリ交互）
      ctx.fillStyle = idx % 2 === 0 ? secondaryHex : primaryHex;
      ctx.fillRect(segW * idx + 4 * S, 16 * S, 6 * S, 32 * S);

      // 発光テキスト（軽量設定時は shadowBlur=0 にして Canvas 生成負荷を削減）
      if (qProfile.ledShadowBlur) {
        ctx.shadowColor = idx % 2 === 0 ? primaryHex : secondaryHex;
        ctx.shadowBlur = 8;
      }
      ctx.fillStyle = idx === 0 ? '#ffffff' : (idx % 2 === 1 ? '#fde68a' : '#f1f5f9');
      const maxTextW = Math.max(60 * S, segW - 28 * S);
      ctx.fillText(label, cx + 4 * S, 33 * S, maxTextW);
      if (qProfile.ledShadowBlur) ctx.shadowBlur = 0;
    });

    // LEDドットマトリクス風スキャンライン
    ctx.fillStyle = 'rgba(0, 0, 0, 0.20)';
    for (let y = Math.round(8 * S); y < H - band; y += Math.round(4 * S)) {
      ctx.fillRect(0, y, W, Math.max(1, S));
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = getSafeMaxAnisotropy();
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    if ('encoding' in tex && THREE.sRGBEncoding !== undefined) {
      tex.encoding = THREE.sRGBEncoding;
    }
    tex.userData = { isDynamicLedTexture: true };
    tex.needsUpdate = true;
    return tex;
  }

  function buildScrollingLedRibbons(THREE, root, model, opts) {
    activeLedTextures = [];
    activeLedMaterials = [];
    activeLedRibbonCount = 0;

    const primaryHex = parseSafeColor(opts && opts.primaryColor, '#2ecc71');
    const secondaryHex = parseSafeColor(opts && opts.secondaryColor, '#f39c12');
    const clubName = (opts && opts.clubName) || '';
    const sponsorNames = (opts && opts.sponsorNames) || [];

    const ledNodes = [];
    const tmpBox = new THREE.Box3();
    model.updateMatrixWorld(true);
    model.traverse((obj) => {
      if (!obj.isMesh || !obj.visible) return;
      if (/^LED_(?:North|South|East|West)$/i.test(obj.name || '')) {
        tmpBox.setFromObject(obj);
        if (!tmpBox.isEmpty()) {
          ledNodes.push({ name: obj.name, box: tmpBox.clone() });
        }
      }
    });

    if (ledNodes.length === 0) return;

    const baseTex = createLedBoardTexture(THREE, clubName, sponsorNames, primaryHex, secondaryHex);
    if (!baseTex) return;

    const ribbonGroup = new THREE.Group();
    ribbonGroup.name = 'ScrollingLedRibbons';

    // 4面すべて同一の1枚テクスチャを共有してGPUメモリ・アップロード回数を1/4に削減
    baseTex.userData = { isDynamicLedTexture: true };
    baseTex.wrapS = THREE.RepeatWrapping;
    baseTex.wrapT = THREE.ClampToEdgeWrapping;
    baseTex.anisotropy = getSafeMaxAnisotropy();
    baseTex.minFilter = THREE.LinearMipmapLinearFilter;
    baseTex.magFilter = THREE.LinearFilter;
    baseTex.repeat.set(1.5, 1);
    baseTex.needsUpdate = true;
    activeLedTextures.push(baseTex);

    const sharedLedMat = new THREE.MeshBasicMaterial({
      map: baseTex,
      transparent: false,
      toneMapped: false
    });
    activeLedMaterials.push(sharedLedMat);

    ledNodes.forEach((item) => {
      const sz = new THREE.Vector3();
      const ctr = new THREE.Vector3();
      item.box.getSize(sz);
      item.box.getCenter(ctr);

      const isLongX = sz.x >= sz.z;
      const width = Math.max(2.0, isLongX ? sz.x : sz.z);
      const height = Math.max(0.30, Math.min(0.75, sz.y * 1.15));

      const plane = new THREE.Mesh(new THREE.PlaneGeometry(width, height), sharedLedMat);
      // ピッチ中心側（内側面）を向くように配置
      if (isLongX) {
        if (ctr.z > 0) {
          // 南側(+Z) → -Z(ピッチ中心)向き
          plane.position.set(ctr.x, ctr.y + 0.04, item.box.min.z - 0.04);
          plane.rotation.y = Math.PI;
        } else {
          // 北側(-Z) → +Z(ピッチ中心)向き
          plane.position.set(ctr.x, ctr.y + 0.04, item.box.max.z + 0.04);
          plane.rotation.y = 0;
        }
      } else {
        if (ctr.x > 0) {
          // 東側(+X) → -X(ピッチ中心)向き
          plane.position.set(item.box.min.x - 0.04, ctr.y + 0.04, ctr.z);
          plane.rotation.y = -Math.PI / 2;
        } else {
          // 西側(-X) → +X(ピッチ中心)向き
          plane.position.set(item.box.max.x + 0.04, ctr.y + 0.04, ctr.z);
          plane.rotation.y = Math.PI / 2;
        }
      }
      ribbonGroup.add(plane);
      activeLedRibbonCount++;
    });

    root.add(ribbonGroup);
  }

  function pickSeatZoneAtClientPos(clientX, clientY) {
    if (activeMode !== 'seatmap' || !renderer || !camera || seatZoneHitMeshes.length === 0 || !window.THREE) {
      return null;
    }
    const THREE = window.THREE;
    if (!raycaster) raycaster = new THREE.Raycaster();
    const rect = renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(seatZoneHitMeshes, false);
    if (!hits || hits.length === 0) return null;
    // VIP帯がメインスタンドと重なるため、ヒット内にVIPが含まれていれば優先
    const vipHit = hits.find((h) => h.object && h.object.userData && h.object.userData.seatZoneId === 'vip');
    const chosen = vipHit || hits[0];
    return (chosen && chosen.object && chosen.object.userData && chosen.object.userData.seatZoneId) || null;
  }

  function updateCameraTransform() {
    if (!camera) return;
    if (activeMode === 'match' && match3d && match3d.prematchIntro && match3d.prematchIntro.active && match3d.prematchIntro.pose) {
      const p = match3d.prematchIntro.pose;
      camera.position.set(p.camX, p.camY, p.camZ);
      camera.lookAt(p.lookX, p.lookY, p.lookZ);
      if (typeof p.fov === 'number' && Math.abs(camera.fov - p.fov) > 0.05) {
        camera.fov = p.fov;
        camFov = p.fov;
        targetFov = p.fov;
        camera.updateProjectionMatrix();
      }
      return;
    }
    let shkX = 0, shkY = 0;
    if (activeMode === 'match' && match3d && (match3d._shotShakeTimer || 0) > 0) {
      const sp = match3d._shotShakeTimer / 0.17;
      const amp = 0.036 * sp * sp;
      const phase = match3d._shotShakeTimer * 145.0;
      shkX = Math.sin(phase) * amp;
      shkY = Math.cos(phase * 1.37) * amp * 0.85;
    }
    if (activeMode === 'match' && match3d && !match3d.pkActive && !match3d._isGoalCamActive) {
      const mCam = getMatchCameraMode();
      if (mCam !== 'tv' && match3d._fixedCamReady) {
        camera.position.set(match3d._fixedCamX + shkX, match3d._fixedCamY + shkY, match3d._fixedCamZ);
        camera.lookAt(camLookAtX + shkX * 0.4, camLookAtY + shkY * 0.4, camLookAtZ);
        return;
      }
      if (mCam === 'tv' && !userManualOrbit && !manualZoomActive && match3d.viewAnchors && match3d.viewAnchors.tv) {
        const tvPos = match3d.viewAnchors.tv;
        camera.position.set(tvPos.x + shkX, tvPos.y + shkY, tvPos.z);
        camera.lookAt(camLookAtX + shkX * 0.4, camLookAtY + shkY * 0.4, camLookAtZ);
        return;
      }
    }
    const x = camRadius * Math.sin(camPhi) * Math.sin(camTheta);
    const y = camRadius * Math.cos(camPhi);
    const z = camRadius * Math.sin(camPhi) * Math.cos(camTheta);
    camera.position.set(camLookAtX + x + shkX, camLookAtY + y + shkY, camLookAtZ + z);
    camera.lookAt(camLookAtX + shkX * 0.4, camLookAtY + shkY * 0.4, camLookAtZ);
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

  function buildTrophyLiftRig(THREE, root, model, opts) {
    model.updateMatrixWorld(true);
    let pitchY = 0.18;
    let pitchMinZ = -4.3;
    let pitchMaxZ = 4.3;
    model.traverse((obj) => {
      if (obj.isMesh && /^Pitch_Turf$/i.test(obj.name || '')) {
        const bx = new THREE.Box3().setFromObject(obj);
        if (!bx.isEmpty()) {
          pitchY = bx.max.y;
          pitchMinZ = bx.min.z;
          pitchMaxZ = bx.max.z;
        }
      }
    });

    // 選手11人をバックスタンド前の芝の上へ寄せ、手前メインスタンドまでの空間を広く確保してスマホ縦画面でもカメラがスタンド外に出ないよう配置
    const pitchSpanZ = Math.max(4.0, pitchMaxZ - pitchMinZ);
    const rigZ = pitchMinZ + pitchSpanZ * 0.24;
    const LIFT_SCALE = 1.25;
    const rigGroup = new THREE.Group();
    rigGroup.name = 'TrophyLiftRig';
    rigGroup.position.set(0, pitchY, rigZ);
    rigGroup.scale.setScalar(LIFT_SCALE);

    const kits = (opts && opts.kits) || {};
    const homeKit = kits.home || {
      primary: opts && opts.primaryColor,
      secondary: opts && opts.secondaryColor
    };
    const homeGkKit = kits.homeGk || {};
    const primaryHex = parseSafeColor(homeKit.primary, '#2ecc71');
    const secondaryHex = parseSafeColor(homeKit.secondary, '#f8fafc');
    const gkHex = parseSafeColor(homeGkKit.primary, '#f1c40f');
    const gkSecHex = parseSafeColor(homeGkKit.secondary, '#111827');

    const tType = String((opts && opts.trophyType) || 'league').toLowerCase();
    const isSilverCup = tType === 'league_d2' || tType === 'league_d34' || tType === 'euro_epc' || tType === 'euro_ecs';
    const cupColor = isSilverCup ? 0xdbe4ee : 0xeab308;

    // 試合観戦と完全同一の柄マテリアル・選手リグパーツを共有利用
    const teamMats = buildTeamKitMaterials3d(THREE, homeKit, primaryHex, secondaryHex, gkHex, gkSecHex, {
      emblem: opts && opts.homeEmblem
    });
    const playerParts = createMiniPlayerRigParts(THREE);

    const skinMatCache = new Map();
    const hairMatCache = new Map();
    const trophyHairTex = ensureHairStrandTexture(THREE);
    const getSkinMat = (hex) => {
      const key = parseSafeColor(hex, '#d29462');
      if (!skinMatCache.has(key)) {
        const baseCol = new THREE.Color(key);
        const warmLift = baseCol.clone().lerp(new THREE.Color('#ffdec8'), 0.25);
        skinMatCache.set(key, new THREE.MeshStandardMaterial({
          color: baseCol,
          roughness: 0.58,
          metalness: 0.01,
          envMapIntensity: 0.48,
          emissive: warmLift,
          emissiveIntensity: 0.14
        }));
      }
      return skinMatCache.get(key);
    };
    const getHairMat = (hex) => {
      const key = parseSafeColor(hex, '#1a1a1a');
      if (!hairMatCache.has(key)) {
        const baseCol = new THREE.Color(key);
        const hairLift = baseCol.clone().lerp(new THREE.Color('#3b2f28'), 0.18);
        hairMatCache.set(key, new THREE.MeshStandardMaterial({
          color: baseCol,
          map: trophyHairTex || null,
          roughness: 0.56,
          metalness: 0.03,
          envMapIntensity: 0.46,
          emissive: hairLift,
          emissiveIntensity: 0.11
        }));
      }
      return hairMatCache.get(key);
    };

    // 実メンバー11人を整形（キャプテンが中央、残り10人が周囲2列）
    const rawList = Array.isArray(opts && opts.trophyPlayers) && opts.trophyPlayers.length > 0
      ? opts.trophyPlayers.slice(0, 11)
      : [];
    const fallbackSkins = ['#f1c7a5', '#e0ac82', '#d29462', '#8d5524'];
    const fallbackHairs = ['#1a1a1a', '#4a3525', '#b89356', '#2c221e'];
    while (rawList.length < 11) {
      const i = rawList.length;
      rawList.push({
        isGk: i === 0,
        isCaptain: i === 1,
        skinColor: fallbackSkins[i % fallbackSkins.length],
        hairColor: fallbackHairs[(i * 3) % fallbackHairs.length],
        isBald: false,
        number: i + 1
      });
    }
    let capIdx = rawList.findIndex(p => p && p.isCaptain);
    if (capIdx < 0) capIdx = rawList.findIndex(p => p && !p.isGk);
    if (capIdx < 0) capIdx = 0;
    const captainData = rawList[capIdx];
    const othersData = rawList.filter((_, i) => i !== capIdx);

    // 隊形（ローカル座標・全幅約1.30m × LIFT_SCALE 1.25 ≈ 1.63m）：スマホ縦画面でも11人全員がピッチ内カメラに収まる集合隊形
    const formationSpots = [
      // 前列（キャプテン両脇）
      [-0.23, 0.02], [0.23, 0.02],
      [-0.45, -0.06], [0.45, -0.06],
      // 後列（隙間を埋めて6人）
      [-0.12, -0.24], [0.12, -0.24],
      [-0.35, -0.28], [0.35, -0.28],
      [-0.56, -0.32], [0.56, -0.32]
    ];

    const addSquadPlayer = (idx, pData, x, z, isCaptain) => {
      const trophyHairStyles = ['short', 'fade', 'spiky', 'sidepart', 'centerpart', 'perm', 'slickback', 'buzz', 'afro', 'long', 'ponytail'];
      const tHairHex = (pData && pData.hairColor) || '#1a1a1a';
      const node = createMiniPlayerMeshNode(THREE, playerParts, teamMats, {
        isGk: Boolean(pData && pData.isGk),
        isCaptain,
        skinMat: getSkinMat(pData && pData.skinColor),
        hairMat: getHairMat(tHairHex),
        faceMat: getPlayerFaceMaterial(THREE, (pData && pData.facialHair) || 'none', tHairHex, (pData && pData.browStyle) || 'normal'),
        bootMat: (pData && pData.bootColor) ? new THREE.MeshStandardMaterial({ color: new THREE.Color(parseSafeColor(pData.bootColor, '#111827')), roughness: 0.40, metalness: 0.20 }) : playerParts.bootMat,
        hairStyle: (pData && pData.hairStyle) ? pData.hairStyle : trophyHairStyles[idx % trophyHairStyles.length],
        accessories: (pData && pData.accessories) || 'none',
        heightScale: (pData && typeof pData.heightScale === 'number') ? pData.heightScale : 1.0,
        isBald: Boolean(pData && pData.isBald),
        includeRing: false,
        includeContactShadow: true,
        includeBackNum: false
      });
      node.group.position.set(x, 0, z);
      // 全員カメラ側(+Z)の正面を向く（わずかに中央寄り）
      node.rig.rotation.y = Math.atan2(-x * 0.08, 1);
      rigGroup.add(node.group);
      return {
        group: node.group,
        leftArmPivot: node.leftArm,
        rightArmPivot: node.rightArm,
        isCaptain,
        phase: idx * 0.72
      };
    };

    const players = [];
    players.push(addSquadPlayer(0, captainData, 0, 0.18, true));
    formationSpots.forEach(([ax, az], idx) => {
      players.push(addSquadPlayer(idx + 1, othersData[idx], ax, az, false));
    });

    // 軽量3Dトロフィーカップ（試合観戦モデル身長0.43m比・ローカル座標）
    const trophyGroup = new THREE.Group();
    const cupMat = new THREE.MeshStandardMaterial({ color: cupColor, metalness: 0.78, roughness: 0.24 });
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x1a1d20, metalness: 0.35, roughness: 0.42 });
    const baseMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.044, 12), baseMat);
    baseMesh.position.y = 0.022;
    trophyGroup.add(baseMesh);
    const stemMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.025, 0.068, 10), cupMat);
    stemMesh.position.y = 0.078;
    trophyGroup.add(stemMesh);
    const bowlMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.036, 0.106, 14), cupMat);
    bowlMesh.position.y = 0.160;
    trophyGroup.add(bowlMesh);
    const rimMesh = new THREE.Mesh(new THREE.TorusGeometry(0.076, 0.008, 8, 18), cupMat);
    rimMesh.rotation.x = Math.PI / 2;
    rimMesh.position.y = 0.213;
    trophyGroup.add(rimMesh);
    const handleGeo = new THREE.TorusGeometry(0.032, 0.007, 6, 12, Math.PI * 1.2);
    const hLeft = new THREE.Mesh(handleGeo, cupMat);
    hLeft.position.set(-0.068, 0.164, 0);
    hLeft.rotation.z = Math.PI * 0.4;
    trophyGroup.add(hLeft);
    const hRight = new THREE.Mesh(handleGeo, cupMat);
    hRight.position.set(0.068, 0.164, 0);
    hRight.rotation.z = -Math.PI * 0.4;
    trophyGroup.add(hRight);
    trophyGroup.position.set(0, 0.24, 0.32);
    rigGroup.add(trophyGroup);

    // 3D紙吹雪（InstancedMesh 72枚・ローカル座標）
    const confettiCount = 72;
    const cfGeo = new THREE.PlaneGeometry(0.048, 0.026);
    const cfMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    const confettiMesh = new THREE.InstancedMesh(cfGeo, cfMat, confettiCount);
    const cfColors = [new THREE.Color(cupColor), new THREE.Color(primaryHex), new THREE.Color(0xf8fafc)];
    const cfSeeds = [];
    const dummy = new THREE.Object3D();
    for (let i = 0; i < confettiCount; i++) {
      cfSeeds.push({
        x: ((i * 73) % 100 - 50) * 0.028,
        z: ((i * 41) % 100 - 50) * 0.018,
        yBase: 0.78 + ((i * 19) % 30) * 0.068,
        spd: 0.30 + (i % 5) * 0.08,
        rot: i * 0.6,
        sway: 0.12 + (i % 4) * 0.05
      });
      if (typeof confettiMesh.setColorAt === 'function') {
        confettiMesh.setColorAt(i, cfColors[i % cfColors.length]);
      }
      dummy.position.set(cfSeeds[i].x, cfSeeds[i].yBase, cfSeeds[i].z);
      dummy.updateMatrix();
      confettiMesh.setMatrixAt(i, dummy.matrix);
    }
    confettiMesh.instanceMatrix.needsUpdate = true;
    if (confettiMesh.instanceColor) confettiMesh.instanceColor.needsUpdate = true;
    rigGroup.add(confettiMesh);

    root.add(rigGroup);
    return {
      group: rigGroup,
      players,
      trophyGroup,
      confettiMesh,
      cfSeeds,
      pitchY,
      pitchMinZ,
      pitchMaxZ,
      rigZ,
      scale: LIFT_SCALE,
      dummy
    };
  }

  function tickTrophyLiftFrame(ts) {
    if (!trophyLiftRig) return;
    if (!cinematicStartTs) cinematicStartTs = ts || performance.now();
    const elapsedSec = Math.max(0, ((ts || performance.now()) - cinematicStartTs) * 0.001);
    const liftT = Math.max(0, Math.min(1, (elapsedSec - 0.9) / 0.55));
    const liftEase = 1 - Math.pow(1 - liftT, 2.5);
    const afterLift = elapsedSec >= 1.1;

    for (let i = 0; i < trophyLiftRig.players.length; i++) {
      const pl = trophyLiftRig.players[i];
      if (pl.isCaptain) {
        const armAngle = -1.30 - liftEase * 1.56;
        pl.leftArmPivot.rotation.x = armAngle;
        pl.rightArmPivot.rotation.x = armAngle;
        pl.leftArmPivot.rotation.z = -0.16;
        pl.rightArmPivot.rotation.z = 0.16;
        pl.group.position.y = afterLift ? Math.abs(Math.sin((elapsedSec - 1.1) * 5.2)) * 0.035 : 0;
      } else {
        const jumpAmp = afterLift ? 0.078 : 0.012;
        pl.group.position.y = Math.abs(Math.sin(elapsedSec * (afterLift ? 6.8 : 2.6) + pl.phase)) * jumpAmp;
        const armTarget = afterLift ? (-2.35 + Math.sin(elapsedSec * 7.5 + pl.phase) * 0.25) : -0.36;
        pl.leftArmPivot.rotation.x = armTarget;
        pl.rightArmPivot.rotation.x = armTarget;
        pl.leftArmPivot.rotation.z = afterLift ? -0.32 : -0.10;
        pl.rightArmPivot.rotation.z = afterLift ? 0.32 : 0.10;
      }
    }

    // カップを頭上へリフト（キャプテン両手の間に収まるローカル座標）
    const capBounce = afterLift ? Math.abs(Math.sin((elapsedSec - 1.1) * 5.2)) * 0.035 : 0;
    trophyLiftRig.trophyGroup.position.y = 0.24 + liftEase * 0.17 + capBounce;
    trophyLiftRig.trophyGroup.position.z = 0.32 - liftEase * 0.11;
    trophyLiftRig.trophyGroup.rotation.y = Math.sin(elapsedSec * 0.9) * 0.18;

    // 紙吹雪の降下
    const d = trophyLiftRig.dummy;
    const cf = trophyLiftRig.cfSeeds;
    for (let i = 0; i < cf.length; i++) {
      const s = cf[i];
      const y = ((s.yBase - elapsedSec * s.spd) % 2.1 + 2.1) % 2.1 + 0.06;
      const x = s.x + Math.sin(elapsedSec * 2.1 + s.rot) * s.sway;
      d.position.set(x, y, s.z);
      d.rotation.set(elapsedSec * 2.8 + s.rot, elapsedSec * 1.9, s.rot);
      d.updateMatrix();
      trophyLiftRig.confettiMesh.setMatrixAt(i, d.matrix);
    }
    trophyLiftRig.confettiMesh.instanceMatrix.needsUpdate = true;

    if (activeMatchCrowdGroup) {
      activeMatchCrowdGroup.position.y = afterLift ? Math.abs(Math.sin(ts * 0.016)) * 0.12 : 0;
    }
  }

  function isCinematicMode() {
    return activeMode === 'inauguration' || activeMode === 'kickoff' || activeMode === 'trophy_lift';
  }

  function applyCinematicCameraPose(ts) {
    if (!cinematicStartTs) cinematicStartTs = ts || performance.now();
    const elapsedMs = Math.max(0, (ts || performance.now()) - cinematicStartTs);
    const dur = Math.max(1500, Number(cinematicDurationMs) || 3200);
    const t = Math.min(1, elapsedMs / dur);
    const ease = 1 - Math.pow(1 - t, 2.4);
    const extraSec = Math.max(0, (elapsedMs - dur) / 1000);

    if (activeMode === 'trophy_lift') {
      // 完全真正面固定（バックスタンド前の選手11人をピッチ内の安全な距離から撮影し、スタンドや屋根・木へのめり込みを防ぐ）
      const basePy = trophyLiftRig ? trophyLiftRig.pitchY : 0.18;
      const rigZ = trophyLiftRig ? trophyLiftRig.rigZ : -2.2;
      const pitchMaxZ = trophyLiftRig ? trophyLiftRig.pitchMaxZ : 4.3;
      const sc = trophyLiftRig ? trophyLiftRig.scale : 1.25;
      const aspect = (camera && camera.aspect > 0) ? camera.aspect : 1.0;
      const isPortrait = aspect < 0.78;
      const phi = isPortrait ? 1.32 : 1.28;
      const halfW = 0.88; // 11人集合隊形(±0.65 * 1.25)＋左右余白
      const tanHalfV = 0.3153; // tan(35deg / 2)
      const desiredDist = Math.max(2.6, halfW / (tanHalfV * Math.max(0.42, aspect)));
      // カメラZ座標が必ずピッチ内（pitchMaxZ - 0.18）に収まる最大距離
      const maxPitchDist = Math.max(2.4, (pitchMaxZ - 0.18 - rigZ) / Math.max(0.5, Math.sin(phi)));
      const fitDist = Math.min(desiredDist, maxPitchDist);
      camTheta = 0;
      camPhi = phi;
      targetRadius = fitDist;
      camRadius = targetRadius;
      targetLookAtX = 0;
      targetLookAtY = basePy + 0.30 * sc;
      targetLookAtZ = rigZ;
      camLookAtX = 0;
      camLookAtY = targetLookAtY;
      camLookAtZ = targetLookAtZ;
    } else if (activeMode === 'inauguration') {
      camTheta = Math.PI * 0.12 + ease * 0.84 + extraSec * 0.22;
      camPhi = 0.60 + ease * 0.38;
      targetRadius = cinematicBaseRadius * (1.28 - ease * 0.42);
      camRadius = targetRadius;
      targetLookAtX = 0;
      targetLookAtY = 3.2 - ease * 1.3;
      targetLookAtZ = 0;
      camLookAtX = 0;
      camLookAtY = targetLookAtY;
      camLookAtZ = 0;
    } else {
      camTheta = Math.PI * 0.62 + ease * 0.78 + extraSec * 0.24;
      camPhi = 0.72 + ease * 0.34;
      targetRadius = cinematicBaseRadius * (1.14 - ease * 0.38);
      camRadius = targetRadius;
      targetLookAtX = 0;
      targetLookAtY = 2.4 - ease * 1.0;
      targetLookAtZ = 0;
      camLookAtX = 0;
      camLookAtY = targetLookAtY;
      camLookAtZ = 0;
    }
  }

  function animate(ts) {
    rafId = null;
    if (!renderer || !scene || !camera) return;
    if (!isMountVisible()) return;

    const dt = lastFrameTs ? Math.min(0.05, (ts - lastFrameTs) / 1000) : 0.016;
    lastFrameTs = ts;

    if (isCinematicMode()) {
      applyCinematicCameraPose(ts);
      if (activeMode === 'trophy_lift') tickTrophyLiftFrame(ts);
    } else if (!isDragging) {
      if (activeMode === 'seatmap') {
        if (!userManualOrbit) {
          const dTheta = shortestAngleDelta(camTheta, targetTheta);
          const ease = Math.min(1, dt * 6.5);
          camTheta += dTheta * ease;
          camPhi += (targetPhi - camPhi) * ease;
        } else if (Math.abs(velTheta) > 0.0005) {
          camTheta += velTheta;
          velTheta *= 0.90;
        }
        applySeatZoneVisuals(ts * 0.0045);
      } else if (activeMode === 'match') {
        tickMatch3dFrame(dt, ts);
        if (!userManualOrbit) {
          const dTheta = shortestAngleDelta(camTheta, targetTheta);
          const ease = Math.min(1, dt * 5.2);
          camTheta += dTheta * ease;
          camPhi += (targetPhi - camPhi) * ease;
        } else if (Math.abs(velTheta) > 0.0005) {
          camTheta += velTheta;
          velTheta *= 0.90;
        }
      } else {
        if (Math.abs(velTheta) > 0.0005) {
          camTheta += velTheta;
          velTheta *= 0.92;
        } else {
          camTheta += dt * 0.20;
        }
      }
    } else if (activeMode === 'match') {
      tickMatch3dFrame(dt, ts);
    }
    if (!isCinematicMode()) {
      const isGoalCamNow = activeMode === 'match' && match3d && ts < match3d.goalFocusUntilTs;
      const isSeatCamNow = activeMode === 'match' && getMatchCameraMode() !== 'tv';
      const camEase = Math.min(1, dt * (activeMode === 'match' ? (isGoalCamNow ? 4.8 : (isSeatCamNow ? 5.8 : 4.4)) : 7.0));
      camRadius += (targetRadius - camRadius) * camEase;
      camLookAtX += (targetLookAtX - camLookAtX) * camEase;
      camLookAtY += (targetLookAtY - camLookAtY) * camEase;
      camLookAtZ += (targetLookAtZ - camLookAtZ) * camEase;
      const desiredFov = (activeMode === 'match') ? targetFov : 35;
      camFov += (desiredFov - camFov) * camEase;
      if (camera && Math.abs(camera.fov - camFov) > 0.05) {
        camera.fov = camFov;
        camera.updateProjectionMatrix();
      }
    } else if (camera && Math.abs(camera.fov - 35) > 0.05) {
      camFov = 35;
      targetFov = 35;
      camera.fov = 35;
      camera.updateProjectionMatrix();
    }

    // ピッチ周囲LEDボードの横スクロール（ゴール演出中は高速スクロール＋チームカラー点滅）
    if (activeLedTextures.length > 0) {
      const isGoalLedFlash = activeMode === 'match' && match3d && ts < match3d.goalFocusUntilTs;
      const scrollStep = dt * (isGoalLedFlash ? 0.78 : 0.22);
      for (let i = 0; i < activeLedTextures.length; i++) {
        activeLedTextures[i].offset.x = (activeLedTextures[i].offset.x + scrollStep) % 1;
      }
      if (activeLedMaterials.length > 0) {
        if (isGoalLedFlash) {
          const pulseOn = Math.sin(ts * 0.022) > 0;
          const flashHex = pulseOn ? parseSafeColor(match3d.goalAccentHex, '#2ecc71') : '#ffffff';
          for (let i = 0; i < activeLedMaterials.length; i++) {
            activeLedMaterials[i].color.set(flashHex);
          }
        } else {
          for (let i = 0; i < activeLedMaterials.length; i++) {
            if (activeLedMaterials[i].color.getHex() !== 0xc8d0da) {
              activeLedMaterials[i].color.setHex(0xc8d0da);
            }
          }
        }
      }
    }

    // 投光器・屋根裏ライト・街灯グレアの微細な空気揺らぎ
    if (activeGlareSprites.length > 0) {
      const tSec = ts * 0.0022;
      for (let i = 0; i < activeGlareSprites.length; i++) {
        const sp = activeGlareSprites[i];
        const ud = sp.userData;
        if (!ud) continue;
        const pulse = 1.0 + Math.sin(tSec + ud.phase) * 0.042;
        const scX = (ud.baseScaleX || ud.baseScale) * pulse;
        const scY = (ud.baseScaleY || ud.baseScale) * pulse;
        sp.scale.set(scX, scY, 1);
      }
    }

    updateCameraTransform();
    const minFrameGap = getQualityProfile().minFrameGap;
    if (!animate._lastRenderTs || (ts - animate._lastRenderTs) >= minFrameGap) {
      animate._lastRenderTs = ts;
      renderer.render(scene, camera);
      if (activeMode === 'match') {
        camera.updateMatrixWorld();
        updateDomMatchLabels();
      }
    }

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

  function isMatchCamInputLocked() {
    return (activeMode === 'match' && getMatchCameraMode() === 'tv') || isMatchPrematchIntroActive();
  }

  function adjustZoom(delta) {
    if (isCinematicMode() || isMatchCamInputLocked()) return targetRadius;
    const minR = activeMode === 'match' ? 6.5 : 9.5;
    const maxR = activeMode === 'match' ? 32.0 : 58.0;
    targetRadius = Math.max(minR, Math.min(maxR, targetRadius + (Number(delta) || 0)));
    if (activeMode === 'match') {
      manualZoomActive = true;
      lastManualOrbitTs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    }
    return targetRadius;
  }

  function resetCamera() {
    userManualOrbit = false;
    manualZoomActive = false;
    velTheta = 0;
    if (activeMode === 'match' && match3d && match3d.bounds) {
      const mMode = getMatchCameraMode();
      if (mMode !== 'tv') {
        const anchor = getFixedMatchCamAnchor(mMode);
        if (anchor) {
          match3d._fixedCamX = anchor.x;
          match3d._fixedCamY = anchor.y;
          match3d._fixedCamZ = anchor.z;
          match3d._fixedCamReady = true;
        }
        targetLookAtX = 0;
        targetLookAtY = match3d.bounds.y + 0.28;
        targetLookAtZ = 0;
      } else {
        targetTheta = 0.0;
        targetPhi = 1.03;
        targetLookAtX = 0;
        targetLookAtY = match3d.bounds.y + 0.42;
        targetLookAtZ = 0;
        targetRadius = match3d.bounds.baseRadius * 1.08;
        targetFov = 41.0;
      }
    }
  }

  function bindPointerControls(canvas) {
    if (!canvas || canvas._stadium3dBound) return;
    canvas._stadium3dBound = true;

    canvas.addEventListener('pointerdown', (e) => {
      if (isCinematicMode() || isMatchCamInputLocked()) return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (e.stopPropagation) e.stopPropagation();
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

    // 親のサブタブスワイプや画面スクロールへのタッチ伝播を遮断＋2本指ピンチイン／ピンチアウト対応
    canvas.addEventListener('touchstart', (e) => {
      if (isCinematicMode() || isMatchCamInputLocked()) return;
      if (e.stopPropagation) e.stopPropagation();
      if (e.touches && e.touches.length === 2) {
        isDragging = false;
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        pinchStartDist = Math.hypot(dx, dy);
        pinchStartRadius = targetRadius;
      }
    }, { passive: true });
    canvas.addEventListener('touchmove', (e) => {
      if (isCinematicMode() || isMatchCamInputLocked()) return;
      if (e.stopPropagation) e.stopPropagation();
      if (e.touches && e.touches.length === 2 && pinchStartDist > 8) {
        if (e.cancelable) e.preventDefault();
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const curDist = Math.max(8, Math.hypot(dx, dy));
        const minR = activeMode === 'match' ? 6.5 : 9.5;
        const maxR = activeMode === 'match' ? 32.0 : 58.0;
        const nextRadius = pinchStartRadius * (pinchStartDist / curDist);
        targetRadius = Math.max(minR, Math.min(maxR, nextRadius));
        if (activeMode === 'match') {
          manualZoomActive = true;
          lastManualOrbitTs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        }
        return;
      }
      if (activeMode !== 'match' && e.cancelable) e.preventDefault();
    }, { passive: false });
    const endPinch = (e) => {
      if (!e.touches || e.touches.length < 2) {
        pinchStartDist = 0;
      }
    };
    canvas.addEventListener('touchend', endPinch, { passive: true });
    canvas.addEventListener('touchcancel', endPinch, { passive: true });

    canvas.addEventListener('pointermove', (e) => {
      if (isMatchCamInputLocked()) {
        isDragging = false;
        return;
      }
      if (!isDragging) {
        if (activeMode === 'seatmap') {
          const hoverZone = pickSeatZoneAtClientPos(e.clientX, e.clientY);
          canvas.style.cursor = hoverZone ? 'pointer' : 'grab';
        }
        return;
      }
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
        userManualOrbit = true;
        lastManualOrbitTs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        camTheta -= dx * 0.0085;
        velTheta = -dx * 0.0055;
        camPhi = Math.max(0.52, Math.min(1.26, camPhi - dy * 0.004));
        updateCameraTransform();
        const nowTs = lastManualOrbitTs;
        const dragGap = getQualityProfile().minFrameGap;
        if (renderer && scene && camera && (nowTs - lastDragRenderTs) >= dragGap) {
          lastDragRenderTs = nowTs;
          renderer.render(scene, camera);
        }
      }
      pointerLastX = e.clientX;
      pointerLastY = e.clientY;
    });

    const endDrag = (e) => {
      const wasDragging = isDragging;
      isDragging = false;
      dragLockedHorizontal = null;
      if (wasDragging && e && e.type === 'pointerup') {
        const dist = Math.hypot(e.clientX - pointerStartX, e.clientY - pointerStartY);
        if (activeMode === 'match' && dist < 8) {
          const nowTs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
          if (nowTs - lastTapTs < 320) {
            // ダブルタップで標準中継カメラ＆ズームへ即時リセット
            resetCamera();
            lastTapTs = 0;
          } else {
            lastTapTs = nowTs;
          }
        }
      }
      if (wasDragging && e && e.type === 'pointerup' && activeMode === 'seatmap') {
        const dist = Math.hypot(e.clientX - pointerStartX, e.clientY - pointerStartY);
        if (dist < 7) {
          const hitZone = pickSeatZoneAtClientPos(e.clientX, e.clientY);
          if (hitZone) {
            activeSeatZoneId = hitZone;
            applySeatZoneVisuals();
            focusCameraOnSeatZone(hitZone, false);
            if (typeof activeOnSelectZone === 'function') {
              activeOnSelectZone(hitZone);
            }
          }
        }
      }
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    canvas.addEventListener('wheel', (e) => {
      if (isCinematicMode() || isMatchCamInputLocked()) return;
      e.preventDefault();
      adjustZoom(e.deltaY * 0.018);
    }, { passive: false });
  }

  function bindWebGLContextHandlers(canvas) {
    if (!canvas || canvas.dataset.webglCtxBound === '1') return;
    canvas.dataset.webglCtxBound = '1';
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      stopLoop();
      if (activeStageEl) {
        activeStageEl.classList.remove('is-3d-active');
      }
    }, false);
    canvas.addEventListener('webglcontextrestored', () => {
      const restoreStage = activeStageEl;
      const restoreOpts = activeMountOptions ? { ...activeMountOptions } : null;
      clearQualityDependentCaches();
      resetRendererForRecreate();
      if (restoreStage && restoreStage.isConnected && restoreOpts && is3dEnabledBySettings() && viewMode !== '2d') {
        mount(restoreStage, restoreOpts);
      }
    }, false);
  }

  function unmount() {
    mountSeq++;
    stopLoop();
    if (resizeObserver) {
      try { resizeObserver.disconnect(); } catch (_) {}
      resizeObserver = null;
    }
    if (renderer && renderer.domElement) {
      renderer.domElement.style.pointerEvents = '';
    }
    if (activeMountEl && renderer && renderer.domElement && renderer.domElement.parentNode === activeMountEl) {
      activeMountEl.removeChild(renderer.domElement);
    }
    clearDomMatchLabels();
    if (activeStageEl) {
      activeStageEl.classList.remove('is-3d-active');
    }
    // アンマウント時にシーン内ジオメトリ・動的マテリアルを確実に解放しGPUメモリを返却
    if (scene && stadiumGroup) {
      scene.remove(stadiumGroup);
      disposeGroup(stadiumGroup);
      stadiumGroup = null;
    }
    if (scene && lightingGroup) {
      scene.remove(lightingGroup);
      disposeGroup(lightingGroup);
      lightingGroup = null;
      activeSkyDome = null;
    }
    activeMountEl = null;
    activeStageEl = null;
    activeMountOptions = null;
    activeOnSelectZone = null;
    activeMatchCrowdGroup = null;
    trophyLiftRig = null;
    activeMatchCrowdMeta = null;
    activeCrowdFlagMeshes = [];
    activeLedTextures = [];
    activeLedMaterials = [];
    activeGlareSprites = [];
    if (match3d && match3d.prematchIntro) {
      match3d.prematchIntro.active = false;
      match3d.prematchIntro.onComplete = null;
      match3d.prematchIntro.onCutChange = null;
      match3d.prematchIntro.onProgress = null;
      match3d.prematchIntro = null;
    }
    match3d = null;
    matchRoofCutawayState = null;
    activeScoreboardState = null;
  }

  function mount(stageEl, options = {}) {
    if (!stageEl) return Promise.resolve(false);
    activeState = options;
    activeMode = (options.mode === 'seatmap' || options.mode === 'inauguration' || options.mode === 'kickoff' || options.mode === 'match' || options.mode === 'trophy_lift')
      ? options.mode
      : 'preview';
    activeTimePreset = resolveTimePresetForMount(options, activeMode);
    cinematicStartTs = 0;
    cinematicDurationMs = Number(options.durationMs) || 3200;
    activeSeatZoneId = options.activeZoneId || null;
    activeSeatZones = Array.isArray(options.zones) ? options.zones : [];
    activeOnSelectZone = typeof options.onSelectZone === 'function' ? options.onSelectZone : null;
    const reqId = ++mountSeq;

    if (!is3dEnabledBySettings() || viewMode === '2d') {
      unmount();
      stageEl.classList.remove('is-3d-active');
      return Promise.resolve(false);
    }

    const mountEl = stageEl.querySelector('[data-stadium-3d-mount]');
    if (!mountEl) return Promise.resolve(false);
    const stadiumId = options.stadiumId || 'heritage_ground';

    return ensureThreeLoaded().then((THREE) => {
      if (reqId !== mountSeq || !stageEl.isConnected || !mountEl.isConnected || !is3dEnabledBySettings() || viewMode === '2d') {
        return false;
      }

      const needsPlayerGlb = (activeMode === 'match');
      const loadTasks = needsPlayerGlb
        ? Promise.all([loadGlbTemplate(THREE, stadiumId), loadPlayerGlbTemplate(THREE)]).then(([sc]) => sc)
        : loadGlbTemplate(THREE, stadiumId);
      return loadTasks.then((loadedScene) => {
        if (!loadedScene) {
          if (reqId === mountSeq) stageEl.classList.remove('is-3d-active');
          return false;
        }
        if (reqId !== mountSeq || !stageEl.isConnected || !mountEl.isConnected || !is3dEnabledBySettings() || viewMode === '2d') {
          return false;
        }

        if (!renderer) {
          const qProfile = getQualityProfile();
          try {
            renderer = new THREE.WebGLRenderer({
              antialias: qProfile.antialias,
              alpha: false,
              powerPreference: qProfile.powerPreference
            });
          } catch (err) {
            stageEl.classList.remove('is-3d-active');
            return false;
          }
          activeRendererAntialias = qProfile.antialias;
          renderer.setPixelRatio(qProfile.pixelRatio);
          if ('outputEncoding' in renderer && THREE.sRGBEncoding !== undefined) {
            renderer.outputEncoding = THREE.sRGBEncoding;
          }
          renderer.toneMapping = THREE.ACESFilmicToneMapping;
          renderer.toneMappingExposure = 1.08;
          renderer.shadowMap.enabled = true;
          renderer.shadowMap.type = THREE.PCFSoftShadowMap;
          renderer.shadowMap.autoUpdate = false;
          renderer.shadowMap.needsUpdate = true;
          renderer.localClippingEnabled = true;
          renderer.domElement.className = 'stadium-3d-canvas';
          bindPointerControls(renderer.domElement);
          bindWebGLContextHandlers(renderer.domElement);
        }

        renderer.domElement.style.pointerEvents = isCinematicMode() ? 'none' : '';
        renderer.domElement.setAttribute(
          'aria-label',
          activeMode === 'seatmap'
            ? '3D座席マップ（スタンドをクリックで選択・ドラッグで回転）'
            : (isCinematicMode() ? '3Dスタジアム演出' : '3Dスタジアムプレビュー（ドラッグで回転）')
        );

        if (!scene) scene = new THREE.Scene();
        if (!camera) camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.18, 300);

        if (stadiumGroup) {
          scene.remove(stadiumGroup);
          disposeGroup(stadiumGroup);
          stadiumGroup = null;
        }

        stadiumGroup = buildGlbStadiumGroup(THREE, loadedScene, options);
        scene.add(stadiumGroup);
        applyNightLighting(activeTimePreset);

        if (activeMode === 'seatmap') {
          applySeatZoneVisuals();
          focusCameraOnSeatZone(activeSeatZoneId || (activeSeatZones[0] && activeSeatZones[0].id) || 'main', true);
        } else if (activeMode === 'match') {
          userManualOrbit = false;
          manualZoomActive = false;
          camTheta = 0.0;
          targetTheta = 0.0;
          camPhi = 1.03;
          targetPhi = 1.03;
          camFov = 41.0;
          targetFov = 41.0;
          const mY = (match3d && match3d.bounds) ? match3d.bounds.y + 0.42 : 1.32;
          camLookAtX = 0; targetLookAtX = 0;
          camLookAtY = mY; targetLookAtY = mY;
          camLookAtZ = 0; targetLookAtZ = 0;
          if (match3d && match3d.bounds) {
            camRadius = match3d.bounds.baseRadius * 1.08;
            targetRadius = match3d.bounds.baseRadius * 1.08;
          }
          const mCamMode = getMatchCameraMode();
          if (mCamMode !== 'tv') {
            setMatchCameraMode(mCamMode, true);
          }
          if (options && options.prematchIntro && match3d) {
            match3d.prematchIntro = {
              active: true,
              awaitingStart: true,
              startTs: 0,
              durationMs: Number(options.prematchIntroDurationMs) || 15800,
              cutEnds: PREMATCH_CUT_ENDS_MS.slice(),
              cutIndex: 0,
              playersInitialized: false,
              scatteredToKickoff: false,
              cut4StartPose: null,
              pose: computePrematchAerialPose(0),
              onCutChange: null,
              onProgress: null,
              onComplete: null
            };
            applyMatchRoofVisibility(true, options);
          }
        } else if (isCinematicMode()) {
          userManualOrbit = false;
          cinematicStartTs = performance.now();
          applyCinematicCameraPose(cinematicStartTs);
        } else {
          userManualOrbit = false;
          camPhi = 0.94;
          targetLookAtX = 0;
          targetLookAtY = 2.2;
          targetLookAtZ = 0;
          camLookAtX = 0;
          camLookAtY = 2.2;
          camLookAtZ = 0;
        }

        activeStageEl = stageEl;
        activeMountEl = mountEl;
        activeMountOptions = { ...options };
        if (renderer.domElement.parentNode !== mountEl) {
          mountEl.innerHTML = '';
          mountEl.appendChild(renderer.domElement);
        }
        if (activeMode === 'match') {
          ensureDomMatchLabels();
        }
        stageEl.classList.add('is-3d-active');

        resizeRenderer();
        if (isCinematicMode()) {
          applyCinematicCameraPose(cinematicStartTs);
        }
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
        return true;
      });
    }).catch(() => {
      if (stageEl) stageEl.classList.remove('is-3d-active');
      return false;
    });
  }

  function getDebugState() {
    let totalCrowdSlots = 0;
    let visibleCrowdSlots = 0;
    Object.keys(seatZoneRegistry).forEach((k) => {
      totalCrowdSlots += seatZoneRegistry[k].totalSlots || 0;
      visibleCrowdSlots += seatZoneRegistry[k].visibleSlots || 0;
    });
    const activeEntry = activeSeatZoneId && seatZoneRegistry[activeSeatZoneId];
    return {
      hasThree: typeof window !== 'undefined' && Boolean(window.THREE),
      hasRenderer: Boolean(renderer),
      hasEnvMap: Boolean(scene && scene.environment),
      shadowsEnabled: Boolean(renderer && renderer.shadowMap && renderer.shadowMap.enabled),
      toneMappingACES: Boolean(renderer && window.THREE && renderer.toneMapping === window.THREE.ACESFilmicToneMapping),
      isMounted: Boolean(activeMountEl && activeMountEl.isConnected && activeStageEl && activeStageEl.classList.contains('is-3d-active')),
      viewMode: getViewMode(),
      qualityMode: getQualityMode(),
      matchCameraMode: getMatchCameraMode(),
      camFov,
      pixelRatio: renderer && typeof renderer.getPixelRatio === 'function' ? renderer.getPixelRatio() : null,
      allyLabelsVisible: Boolean(match3d && Array.isArray(match3d.allyLabelEntries) && match3d.allyLabelEntries.some(e => e.sprite && e.sprite.visible)),
      viewAnchors: match3d && match3d.viewAnchors ? match3d.viewAnchors : null,
      mode: activeMode,
      timePreset: activeTimePreset,
      stadiumId: activeState ? activeState.stadiumId : null,
      modelSource: (activeMountEl && activeMountEl.isConnected) ? 'glb' : null,
      modelUrl: activeState && activeState.stadiumId ? getStadiumModelUrl(activeState.stadiumId) : null,
      camTheta,
      camPhi,
      camRadius,
      targetRadius,
      camLookAt: [camLookAtX, camLookAtY, camLookAtZ],
      activeSeatZoneId,
      seatZoneCount: Object.keys(seatZoneRegistry).length,
      seatSlotCount: activeSeatSlotCount,
      instancedSeatCount: activeInstancedSeatCount,
      totalCrowdSlots,
      visibleCrowdSlots,
      activeZoneCrowdVisible: activeEntry ? activeEntry.visibleSlots : 0,
      activeZoneCrowdTotal: activeEntry ? activeEntry.totalSlots : 0,
      cutawayHiddenCount,
      beamCount: activeBeamCount,
      glareCount: activeGlareCount,
      ledRibbonCount: activeLedRibbonCount,
      supportedIds: [...SUPPORTED_STADIUM_IDS]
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
    SUPPORTED_STADIUM_IDS,
    getStadiumModelUrl,
    clearModelCache,
    is3dEnabledBySettings,
    getViewMode,
    setViewMode,
    getQualityMode,
    setQualityMode,
    getMatchCameraMode,
    setMatchCameraMode,
    mount,
    unmount,
    updateSeatMapState,
    updateMatchState,
    updateMatchScoreboard,
    applyMatchScriptFrame,
    triggerMatchGoalFx,
    endMatchGoalFocus,
    triggerMatchSaveFx,
    triggerMatchCrowdReaction,
    enterMatchFullTimeHold,
    clearMatchScriptMode,
    playMatchPkVisual,
    startMatchPrematchIntro,
    advanceMatchPrematchIntroCut,
    skipMatchPrematchIntro,
    isMatchPrematchIntroActive,
    adjustZoom,
    resetCamera,
    getDebugState
  };
})();
