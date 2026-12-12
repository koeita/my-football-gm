// ==========================================================================
// 3D スタジアム・ジオラマ ビューアー (ナイター専用 GLB PBR レンダラー)
// プレビューモード & 屋根カットアウェイ3D座席マップ対応
// (stadium-3d.js)
// ==========================================================================

const Stadium3DViewer = (() => {
  const THREE_SCRIPT_URL = 'assets/vendor/three.min.js';
  const GLTF_LOADER_SCRIPT_URL = 'assets/vendor/GLTFLoader.js';
  const GLB_MODEL_BASE_URL = 'assets/models/stadiums';
  const GLB_ASSET_VERSION = '20261213-aframe3';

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
  let rafId = null;
  let resizeObserver = null;
  let activeMountEl = null;
  let activeStageEl = null;
  let activeState = null;

  let viewMode = '3d'; // '3d' | '2d'
  let activeMode = 'preview'; // 'preview' | 'seatmap'

  // 座席マップ3D状態
  let seatZoneRegistry = {}; // { [zoneId]: { fillMats: [], edgeMats: [], meshes: [] } }
  let seatZoneHitMeshes = [];
  let activeSeatZoneId = null;
  let activeSeatZones = [];
  let activeOnSelectZone = null;
  let cutawayHiddenCount = 0;
  let raycaster = null;

  // カメラ軌道状態
  let camTheta = Math.PI * 0.24;
  let camPhi = 0.94;
  let targetTheta = Math.PI * 0.24;
  let targetPhi = 0.94;
  let camRadius = 38;
  let targetRadius = 38;
  let velTheta = 0;
  let userManualOrbit = false;
  let isDragging = false;
  let pointerStartX = 0;
  let pointerStartY = 0;
  let pointerLastX = 0;
  let pointerLastY = 0;
  let dragLockedHorizontal = null;
  let lastFrameTs = 0;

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
    if (typeof fetch !== 'function') {
      glbTemplateCache.set(stadiumId, { status: 'missing' });
      return Promise.resolve(null);
    }

    const url = getStadiumModelUrl(stadiumId);
    const task = fetch(url, { cache: 'no-cache' })
      .then((res) => (res && res.ok ? res.arrayBuffer() : null))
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
                      m.envMapIntensity = Math.max(m.envMapIntensity, 1.05);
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
          if (m && typeof m.dispose === 'function') m.dispose();
        });
      }
    });
  }

  function clearModelCache() {
    glbTemplateCache.forEach((entry) => {
      if (entry && entry.status === 'ok' && entry.scene) {
        entry.scene.traverse((obj) => {
          if (obj.geometry && typeof obj.geometry.dispose === 'function') obj.geometry.dispose();
          if (obj.material) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach((m) => {
              if (!m) return;
              if (m.map && typeof m.map.dispose === 'function') m.map.dispose();
              if (m.emissiveMap && typeof m.emissiveMap.dispose === 'function') m.emissiveMap.dispose();
              if (typeof m.dispose === 'function') m.dispose();
            });
          }
        });
      }
    });
    glbTemplateCache.clear();
    glbInFlight.clear();
  }

  function ensureNightEnvMap(THREE) {
    if (!renderer) return;
    if (!pmremGenerator && typeof THREE.PMREMGenerator === 'function') {
      pmremGenerator = new THREE.PMREMGenerator(renderer);
      if (typeof pmremGenerator.compileEquirectangularShader === 'function') {
        pmremGenerator.compileEquirectangularShader();
      }
    }
    if (!pmremGenerator || envMapNight) return;

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x0c1118);

    const topPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 10),
      new THREE.MeshBasicMaterial({ color: 0x3b5270, side: THREE.DoubleSide })
    );
    topPanel.position.set(0, 15, 0);
    topPanel.rotation.x = Math.PI / 2;
    envScene.add(topPanel);

    const warmPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 6),
      new THREE.MeshBasicMaterial({ color: 0xf39c12, side: THREE.DoubleSide })
    );
    warmPanel.position.set(16, 7, 12);
    warmPanel.lookAt(0, 0, 0);
    envScene.add(warmPanel);

    const coolPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 6),
      new THREE.MeshBasicMaterial({ color: 0x2c4b75, side: THREE.DoubleSide })
    );
    coolPanel.position.set(-16, 6, -12);
    coolPanel.lookAt(0, 0, 0);
    envScene.add(coolPanel);

    const rt = pmremGenerator.fromScene(envScene, 0.05);
    disposeGroup(envScene);
    envMapNight = rt.texture;
  }

  function applyNightLighting() {
    if (!scene || !window.THREE) return;
    const THREE = window.THREE;
    ensureNightEnvMap(THREE);

    if (lightingGroup) {
      scene.remove(lightingGroup);
      disposeGroup(lightingGroup);
    }
    lightingGroup = new THREE.Group();

    scene.background = new THREE.Color(0x13181d);
    scene.fog = new THREE.FogExp2(0x13181d, 0.0055);
    scene.environment = envMapNight;

    if (renderer) {
      renderer.toneMappingExposure = activeMode === 'seatmap' ? 1.14 : 1.08;
    }

    const hemi = new THREE.HemisphereLight(0x88a8d0, 0x10161e, activeMode === 'seatmap' ? 0.72 : 0.56);
    lightingGroup.add(hemi);

    const keyDir = new THREE.DirectionalLight(0xffe6bf, activeMode === 'seatmap' ? 1.28 : 1.18);
    keyDir.position.set(24, 34, 20);
    keyDir.castShadow = true;
    keyDir.shadow.mapSize.width = 1024;
    keyDir.shadow.mapSize.height = 1024;
    keyDir.shadow.camera.near = 6;
    keyDir.shadow.camera.far = 92;
    const d = 26;
    keyDir.shadow.camera.left = -d;
    keyDir.shadow.camera.right = d;
    keyDir.shadow.camera.top = d;
    keyDir.shadow.camera.bottom = -d;
    keyDir.shadow.bias = -0.0007;
    lightingGroup.add(keyDir);

    const rimDir = new THREE.DirectionalLight(0x4b7ec4, 0.56);
    rimDir.position.set(-22, 18, -20);
    lightingGroup.add(rimDir);

    const pitchLight = new THREE.PointLight(0xffe8b5, activeMode === 'seatmap' ? 1.45 : 1.25, 42, 1.35);
    pitchLight.position.set(0, 12.0, 0);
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
      color: 0x2ecc71,
      emissive: 0x2ecc71,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.28,
      roughness: 0.35,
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
      color: 0x2ecc71,
      transparent: true,
      opacity: 0.85
    });
    const edgeLines = new THREE.LineSegments(edgesGeo, edgeMat);
    edgeLines.renderOrder = (renderOrder || 2) + 1;
    parentGroup.add(edgeLines);

    if (!seatZoneRegistry[zoneId]) {
      seatZoneRegistry[zoneId] = { fillMats: [], edgeMats: [], meshes: [] };
    }
    seatZoneRegistry[zoneId].fillMats.push(fillMat);
    seatZoneRegistry[zoneId].edgeMats.push(edgeMat);
    seatZoneRegistry[zoneId].meshes.push(mesh);
    seatZoneHitMeshes.push(mesh);
  }

  function buildSeatZoneOverlays(THREE, root, model, opts) {
    seatZoneRegistry = {};
    seatZoneHitMeshes = [];

    const zones = Array.isArray(opts && opts.zones) ? opts.zones : [];
    const hasZone = (id) => zones.some((z) => z && z.id === id && Number(z.capacity || 0) > 0);
    const stadiumId = (opts && opts.stadiumId) || 'heritage_ground';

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
    const pd = Math.max(3, pMaxZ - pMinZ);

    const sTopY = hasStand ? Math.max(pitchY + 1.2, standBox.max.y) : pitchY + 3.4;
    const sMaxZ = hasStand ? Math.max(pMaxZ + 1.8, standBox.max.z) : pMaxZ + 3.6;
    const sMinZ = hasStand ? Math.min(pMinZ - 1.8, standBox.min.z) : pMinZ - 3.6;
    const sMaxX = hasStand ? Math.max(pMaxX + 1.8, standBox.max.x) : pMaxX + 3.6;
    const sMinX = hasStand ? Math.min(pMinX - 1.8, standBox.min.x) : pMinX - 3.6;

    const overlayGroup = new THREE.Group();
    overlayGroup.name = 'SeatZoneOverlays';

    const yLow = pitchY + 0.32;
    const yHigh = sTopY + 0.22;
    const nearGap = 0.65;

    // 1. メインスタンド（+Z 手前側）
    if (hasZone('main')) {
      const geo = createSlopedZoneGeometry(
        THREE,
        pMinX - 0.15, pMaxX + 0.15,
        pMaxZ + nearGap, sMaxZ - 0.15,
        yLow, yHigh, 0.24
      );
      registerSeatZoneMesh(THREE, overlayGroup, 'main', geo, 2);
    }

    // 2. バックスタンド（-Z 奥側）
    if (hasZone('back')) {
      const geo = createSlopedZoneGeometry(
        THREE,
        pMinX - 0.15, pMaxX + 0.15,
        pMinZ - nearGap, sMinZ + 0.15,
        yLow, yHigh, 0.24
      );
      registerSeatZoneMesh(THREE, overlayGroup, 'back', geo, 2);
    }

    // 3. ゴール裏（-X 左 & +X 右の両エンド）
    if (hasZone('goal')) {
      const geoWest = createSlopedZoneGeometryX(
        THREE,
        pMinZ - 0.15, pMaxZ + 0.15,
        pMinX - nearGap, sMinX + 0.15,
        yLow, yHigh * 0.96, 0.24
      );
      const geoEast = createSlopedZoneGeometryX(
        THREE,
        pMinZ - 0.15, pMaxZ + 0.15,
        pMaxX + nearGap, sMaxX - 0.15,
        yLow, yHigh * 0.96, 0.24
      );
      registerSeatZoneMesh(THREE, overlayGroup, 'goal', geoWest, 2);
      registerSeatZoneMesh(THREE, overlayGroup, 'goal', geoEast, 2);
    }

    // 4. VIPボックス（community_park は右手前クラブハウス、その他はメイン中央の特等席帯）
    if (hasZone('vip')) {
      if (stadiumId === 'community_park' && hasClubhouse) {
        const cSize = new THREE.Vector3();
        const cCenter = new THREE.Vector3();
        clubhouseBox.getSize(cSize);
        clubhouseBox.getCenter(cCenter);
        const boxGeo = new THREE.BoxGeometry(cSize.x + 0.45, cSize.y + 0.45, cSize.z + 0.45);
        boxGeo.translate(cCenter.x, cCenter.y + 0.12, cCenter.z);
        registerSeatZoneMesh(THREE, overlayGroup, 'vip', boxGeo, 4);
      } else {
        const vipHalfW = pw * (stadiumId === 'sky_arch_dome' ? 0.34 : 0.28);
        const zSpan = Math.max(1.2, (sMaxZ - (pMaxZ + nearGap)));
        const vipZNear = pMaxZ + nearGap + zSpan * 0.18;
        const vipZFar = pMaxZ + nearGap + zSpan * 0.68;
        const vipYNear = yLow + (yHigh - yLow) * 0.18 + 0.32;
        const vipYFar = yLow + (yHigh - yLow) * 0.68 + 0.32;
        const vipGeo = createSlopedZoneGeometry(
          THREE,
          -vipHalfW, vipHalfW,
          vipZNear, vipZFar,
          vipYNear, vipYFar, 0.34
        );
        registerSeatZoneMesh(THREE, overlayGroup, 'vip', vipGeo, 4);
      }
    }

    root.add(overlayGroup);
  }

  function getZoneThemeColorHex(zone) {
    if (!zone) return 0x2ecc71;
    if (zone.ratingClass === 'accent-red') return 0xef4444;
    if (zone.ratingClass === 'accent-gold') return 0xf59e0b;
    if (zone.id === 'vip') return 0xfbbf24;
    return 0x2ecc71;
  }

  function applySeatZoneVisuals(pulsePhase) {
    if (activeMode !== 'seatmap') return;
    const pulse = typeof pulsePhase === 'number' ? (0.5 + 0.5 * Math.sin(pulsePhase)) : 0.5;
    const zoneMap = {};
    (activeSeatZones || []).forEach((z) => {
      if (z && z.id) zoneMap[z.id] = z;
    });

    Object.keys(seatZoneRegistry).forEach((zoneId) => {
      const entry = seatZoneRegistry[zoneId];
      const info = zoneMap[zoneId];
      const isActive = zoneId === activeSeatZoneId;
      const occ = info ? Math.max(0.12, Math.min(1.0, Number(info.occupancyPct || 0) / 100)) : 0.7;
      const hex = getZoneThemeColorHex(info);

      entry.fillMats.forEach((m) => {
        m.color.setHex(hex);
        m.emissive.setHex(hex);
        if (isActive) {
          m.opacity = 0.36 + occ * 0.20 + pulse * 0.08;
          m.emissiveIntensity = 0.72 + pulse * 0.32;
        } else {
          // 非選択ゾーンは稼働率が高いほど鮮やか、空席過多だと控えめ
          m.opacity = 0.10 + occ * 0.20;
          m.emissiveIntensity = 0.18 + occ * 0.28;
        }
      });

      entry.edgeMats.forEach((m) => {
        m.color.setHex(isActive ? 0xffffff : hex);
        m.opacity = isActive ? (0.85 + pulse * 0.15) : (0.30 + occ * 0.35);
      });
    });
  }

  function focusCameraOnSeatZone(zoneId, immediate) {
    if (activeMode !== 'seatmap') return;
    const stadiumId = activeState && activeState.stadiumId;
    let nextTheta = Math.PI * 0.84;
    let nextPhi = 0.82;

    if (zoneId === 'main') {
      // +Z側メインスタンドの座席面を奥側斜めから見下ろす
      nextTheta = Math.PI * 0.84;
      nextPhi = 0.82;
    } else if (zoneId === 'back') {
      // -Z側バックスタンドの座席面を手前斜めから見下ろす
      nextTheta = Math.PI * 0.16;
      nextPhi = 0.82;
    } else if (zoneId === 'goal') {
      // 左右ゴール裏が見渡せる斜め横俯瞰
      nextTheta = Math.PI * 0.56;
      nextPhi = 0.80;
    } else if (zoneId === 'vip') {
      if (stadiumId === 'community_park') {
        nextTheta = Math.PI * 0.28;
        nextPhi = 0.80;
      } else {
        nextTheta = Math.PI * 0.92;
        nextPhi = 0.78;
      }
    }

    targetTheta = nextTheta;
    targetPhi = nextPhi;
    userManualOrbit = false;
    if (immediate) {
      camTheta = nextTheta;
      camPhi = nextPhi;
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

  function buildGlbStadiumGroup(THREE, templateScene, opts) {
    const root = new THREE.Group();
    const isSeatMap = opts && opts.mode === 'seatmap';
    const primaryHex = parseSafeColor(opts && opts.primaryColor, '#2ecc71');
    const secondaryHex = parseSafeColor(opts && opts.secondaryColor, '#f39c12');
    const primaryColor = new THREE.Color(primaryHex);
    const secondaryColor = new THREE.Color(secondaryHex);
    const seatTintColor = new THREE.Color(0xffffff).lerp(primaryColor, isSeatMap ? 0.35 : 0.58);

    cutawayHiddenCount = 0;
    const model = templateScene.clone(true);
    let hasBuiltInPlinth = false;
    model.traverse((obj) => {
      if (!obj.userData) obj.userData = {};
      obj.userData.isSharedGlbAsset = true;
      const n = obj.name || '';
      if (/plinth/i.test(n)) hasBuiltInPlinth = true;

      if (isSeatMap && CUTAWAY_NODE_RE.test(n)) {
        obj.visible = false;
        cutawayHiddenCount++;
        return;
      }

      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (obj.material && !Array.isArray(obj.material)) {
          const mn = obj.material.name || '';
          if (mn === 'Mat_Trim' || mn === 'Mat_LED' || mn === 'Mat_PlinthEdge') {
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
            clonedMat.color.copy(seatTintColor);
            obj.material = clonedMat;
            obj.userData.isSharedGlbAsset = false;
            obj.userData.isSharedGlbGeoOnly = true;
          }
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

    if (!hasBuiltInPlinth) {
      const baseRadius = Math.max(18.0, Math.min(24.0, Math.max(scaledSize.x, scaledSize.z) * 0.58));
      const plinth = new THREE.Mesh(
        new THREE.CylinderGeometry(baseRadius, baseRadius + 0.6, 0.85, 48),
        new THREE.MeshStandardMaterial({ color: 0x10161e, roughness: 0.78, metalness: 0.2 })
      );
      plinth.position.y = -0.46;
      plinth.receiveShadow = true;
      root.add(plinth);
    }

    if (isSeatMap) {
      buildSeatZoneOverlays(THREE, root, model, opts);
      targetRadius = Math.max(26, Math.min(36, Math.max(scaledSize.x, scaledSize.z) * 0.88));
    } else {
      seatZoneRegistry = {};
      seatZoneHitMeshes = [];
      targetRadius = Math.max(31, Math.min(44, Math.max(scaledSize.x, scaledSize.z) * 1.08));
    }
    camRadius = targetRadius;
    return root;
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
    const x = camRadius * Math.sin(camPhi) * Math.sin(camTheta);
    const y = camRadius * Math.cos(camPhi);
    const z = camRadius * Math.sin(camPhi) * Math.cos(camTheta);
    camera.position.set(x, y, z);
    camera.lookAt(0, activeMode === 'seatmap' ? 1.6 : 2.2, 0);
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
    if (!isMountVisible()) return;

    const dt = lastFrameTs ? Math.min(0.05, (ts - lastFrameTs) / 1000) : 0.016;
    lastFrameTs = ts;

    if (!isDragging) {
      if (activeMode === 'seatmap') {
        if (!userManualOrbit) {
          const dTheta = shortestAngleDelta(camTheta, targetTheta);
          const ease = Math.min(1, dt * 6.0);
          camTheta += dTheta * ease;
          camPhi += (targetPhi - camPhi) * ease;
        } else if (Math.abs(velTheta) > 0.0005) {
          camTheta += velTheta;
          velTheta *= 0.90;
        }
        applySeatZoneVisuals(ts * 0.0045);
      } else {
        if (Math.abs(velTheta) > 0.0005) {
          camTheta += velTheta;
          velTheta *= 0.92;
        } else {
          camTheta += dt * 0.20;
        }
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
        camTheta -= dx * 0.0085;
        velTheta = -dx * 0.0055;
        camPhi = Math.max(0.52, Math.min(1.26, camPhi - dy * 0.004));
        updateCameraTransform();
        if (renderer && scene && camera) renderer.render(scene, camera);
      }
      pointerLastX = e.clientX;
      pointerLastY = e.clientY;
    });

    const endDrag = (e) => {
      const wasDragging = isDragging;
      isDragging = false;
      dragLockedHorizontal = null;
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
      e.preventDefault();
      targetRadius = Math.max(18, Math.min(58, targetRadius + e.deltaY * 0.018));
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
    activeOnSelectZone = null;
  }

  function mount(stageEl, options = {}) {
    if (!stageEl) return Promise.resolve(false);
    activeState = options;
    activeMode = options.mode === 'seatmap' ? 'seatmap' : 'preview';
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

      return loadGlbTemplate(THREE, stadiumId).then((loadedScene) => {
        if (!loadedScene) {
          if (reqId === mountSeq) stageEl.classList.remove('is-3d-active');
          return false;
        }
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
          renderer.toneMappingExposure = 1.08;
          renderer.shadowMap.enabled = true;
          renderer.shadowMap.type = THREE.PCFSoftShadowMap;
          renderer.domElement.className = 'stadium-3d-canvas';
          bindPointerControls(renderer.domElement);
        }

        renderer.domElement.setAttribute(
          'aria-label',
          activeMode === 'seatmap'
            ? '3D座席マップ（スタンドをクリックで選択・ドラッグで回転）'
            : '3Dスタジアムプレビュー（ドラッグで回転）'
        );

        if (!scene) scene = new THREE.Scene();
        if (!camera) camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.5, 200);

        if (stadiumGroup) {
          scene.remove(stadiumGroup);
          disposeGroup(stadiumGroup);
          stadiumGroup = null;
        }

        stadiumGroup = buildGlbStadiumGroup(THREE, loadedScene, options);
        scene.add(stadiumGroup);
        applyNightLighting();

        if (activeMode === 'seatmap') {
          applySeatZoneVisuals();
          focusCameraOnSeatZone(activeSeatZoneId || (activeSeatZones[0] && activeSeatZones[0].id) || 'main', true);
        } else {
          userManualOrbit = false;
          camPhi = 0.94;
        }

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
        return true;
      });
    }).catch(() => {
      if (stageEl) stageEl.classList.remove('is-3d-active');
      return false;
    });
  }

  function getDebugState() {
    return {
      hasThree: typeof window !== 'undefined' && Boolean(window.THREE),
      hasRenderer: Boolean(renderer),
      hasEnvMap: Boolean(scene && scene.environment),
      shadowsEnabled: Boolean(renderer && renderer.shadowMap && renderer.shadowMap.enabled),
      toneMappingACES: Boolean(renderer && window.THREE && renderer.toneMapping === window.THREE.ACESFilmicToneMapping),
      isMounted: Boolean(activeMountEl && activeMountEl.isConnected && activeStageEl && activeStageEl.classList.contains('is-3d-active')),
      viewMode: getViewMode(),
      mode: activeMode,
      stadiumId: activeState ? activeState.stadiumId : null,
      modelSource: (activeMountEl && activeMountEl.isConnected) ? 'glb' : null,
      modelUrl: activeState && activeState.stadiumId ? getStadiumModelUrl(activeState.stadiumId) : null,
      camTheta,
      camPhi,
      activeSeatZoneId,
      seatZoneCount: Object.keys(seatZoneRegistry).length,
      cutawayHiddenCount,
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
    mount,
    unmount,
    updateSeatMapState,
    getDebugState
  };
})();
