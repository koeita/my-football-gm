// ==========================================================================
// 3D スタジアム・ジオラマ ビューアー (GLB 専用 PBR レンダラー)
// (stadium-3d.js)
// ==========================================================================

const Stadium3DViewer = (() => {
  const THREE_SCRIPT_URL = 'assets/vendor/three.min.js';
  const GLTF_LOADER_SCRIPT_URL = 'assets/vendor/GLTFLoader.js';
  const GLB_MODEL_BASE_URL = 'assets/models/stadiums';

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
  let envMapDay = null;
  let rafId = null;
  let resizeObserver = null;
  let activeMountEl = null;
  let activeStageEl = null;
  let activeState = null;

  let viewMode = '3d'; // '3d' | '2d'
  let timeOfDay = 'night'; // 'night' | 'day'

  // カメラ軌道状態
  let camTheta = Math.PI * 0.24;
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

  function getStadiumModelUrl(stadiumId) {
    const safeId = String(stadiumId || 'heritage_ground').replace(/[^a-z0-9_-]/gi, '');
    return `${GLB_MODEL_BASE_URL}/${safeId}.glb`;
  }

  function parseSafeColor(hex, fallbackHex) {
    const raw = String(hex || '').trim();
    if (/^#[0-9a-fA-F]{6}$/.test(raw) || /^#[0-9a-fA-F]{3}$/.test(raw)) {
      return raw;
    }
    return fallbackHex;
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
    const task = fetch(url, { cache: 'default' })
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
                      m.envMapIntensity = Math.max(m.envMapIntensity, 1.18);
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
      envScene.background = new THREE.Color(isNight ? 0x161c24 : 0x7cb0e0);

      const topPanel = new THREE.Mesh(
        new THREE.PlaneGeometry(20, 12),
        new THREE.MeshBasicMaterial({ color: isNight ? 0x8ea9cc : 0xfffaf0, side: THREE.DoubleSide })
      );
      topPanel.position.set(0, 15, 0);
      topPanel.rotation.x = Math.PI / 2;
      envScene.add(topPanel);

      const warmPanel = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 7),
        new THREE.MeshBasicMaterial({ color: isNight ? 0xffd58a : 0xffe9c2, side: THREE.DoubleSide })
      );
      warmPanel.position.set(16, 7, 12);
      warmPanel.lookAt(0, 0, 0);
      envScene.add(warmPanel);

      const coolPanel = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 7),
        new THREE.MeshBasicMaterial({ color: isNight ? 0x5d8fc9 : 0xc0dfff, side: THREE.DoubleSide })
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

    scene.background = new THREE.Color(isNight ? 0x13181f : 0x3a5f84);
    scene.fog = new THREE.FogExp2(isNight ? 0x13181f : 0x3a5f84, isNight ? 0.0052 : 0.0038);
    scene.environment = isNight ? envMapNight : envMapDay;

    if (renderer) {
      renderer.toneMappingExposure = isNight ? 1.18 : 1.08;
    }

    const hemi = new THREE.HemisphereLight(
      isNight ? 0xc2d8f5 : 0xfffaf0,
      isNight ? 0x1d2630 : 0x324234,
      isNight ? 0.72 : 0.96
    );
    lightingGroup.add(hemi);

    const keyDir = new THREE.DirectionalLight(isNight ? 0xfff2dc : 0xffffff, isNight ? 1.35 : 1.55);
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

    const rimDir = new THREE.DirectionalLight(isNight ? 0x80b4f5 : 0xc4e0ff, isNight ? 0.62 : 0.45);
    rimDir.position.set(-22, 18, -20);
    lightingGroup.add(rimDir);

    if (isNight) {
      const pitchLight = new THREE.PointLight(0xfff3d4, 1.1, 40, 1.4);
      pitchLight.position.set(0, 12, 0);
      lightingGroup.add(pitchLight);
    }

    scene.add(lightingGroup);

    // 昼夜切替に合わせて GLB 内の発光強度を調整
    if (stadiumGroup) {
      stadiumGroup.traverse((obj) => {
        if (!obj.isMesh || !obj.material || Array.isArray(obj.material)) return;
        const mn = obj.material.name || '';
        if (mn === 'Mat_FacadeGlass') {
          obj.material.emissiveIntensity = isNight ? 0.72 : 0.14;
        } else if (mn === 'Mat_WarmGlow') {
          obj.material.emissiveIntensity = isNight ? 2.1 : 0.25;
        } else if (mn === 'Mat_Lamp') {
          obj.material.emissiveIntensity = isNight ? 2.6 : 0.2;
        } else if (mn === 'Mat_LED') {
          obj.material.emissiveIntensity = isNight ? 1.15 : 0.22;
        } else if (mn === 'Mat_Trim') {
          obj.material.emissiveIntensity = isNight ? 0.42 : 0.08;
        }
      });
    }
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
        if (obj.material && !Array.isArray(obj.material)) {
          const mn = obj.material.name || '';
          if (mn === 'Mat_Trim' || mn === 'Mat_LED') {
            const clonedMat = obj.material.clone();
            clonedMat.color.copy(primaryColor);
            if (clonedMat.emissive) {
              clonedMat.emissive.copy(primaryColor);
              clonedMat.emissiveIntensity = mn === 'Mat_LED'
                ? (isNight ? 1.15 : 0.22)
                : (isNight ? 0.42 : 0.08);
            }
            obj.material = clonedMat;
            obj.userData.isSharedGlbAsset = false;
            obj.userData.isSharedGlbGeoOnly = true;
          } else if (mn === 'Mat_FacadeGlass' || mn === 'Mat_WarmGlow' || mn === 'Mat_Lamp') {
            const clonedMat = obj.material.clone();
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

    // 外部生成 GLB で台座がない場合のみ控えめな建築台座を付与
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

    targetRadius = Math.max(31, Math.min(44, Math.max(scaledSize.x, scaledSize.z) * 1.08));
    camRadius = targetRadius;
    return root;
  }

  function updateCameraTransform() {
    if (!camera) return;
    const x = camRadius * Math.sin(camPhi) * Math.sin(camTheta);
    const y = camRadius * Math.cos(camPhi);
    const z = camRadius * Math.sin(camPhi) * Math.cos(camTheta);
    camera.position.set(x, y, z);
    camera.lookAt(0, 2.2, 0);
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
      if (Math.abs(velTheta) > 0.0005) {
        camTheta += velTheta;
        velTheta *= 0.92;
      } else {
        camTheta += dt * 0.20;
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
      targetRadius = Math.max(20, Math.min(60, targetRadius + e.deltaY * 0.018));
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
    const stadiumId = options.stadiumId || 'heritage_ground';

    return ensureThreeLoaded().then((THREE) => {
      if (reqId !== mountSeq || !stageEl.isConnected || !mountEl.isConnected || !is3dEnabledBySettings() || viewMode === '2d') {
        return false;
      }

      return loadGlbTemplate(THREE, stadiumId).then((loadedScene) => {
        if (!loadedScene) {
          // GLB 不在・file:// 直開き時は既存 .webp イラストをそのまま維持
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
          renderer.toneMappingExposure = timeOfDay === 'night' ? 1.18 : 1.08;
          renderer.shadowMap.enabled = true;
          renderer.shadowMap.type = THREE.PCFSoftShadowMap;
          renderer.domElement.className = 'stadium-3d-canvas';
          renderer.domElement.setAttribute('aria-label', '3Dスタジアムプレビュー（ドラッグで回転）');
          bindPointerControls(renderer.domElement);
        }

        if (!scene) scene = new THREE.Scene();
        if (!camera) camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.5, 200);

        if (stadiumGroup) {
          scene.remove(stadiumGroup);
          disposeGroup(stadiumGroup);
          stadiumGroup = null;
        }

        stadiumGroup = buildGlbStadiumGroup(THREE, loadedScene, options);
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
      timeOfDay,
      stadiumId: activeState ? activeState.stadiumId : null,
      modelSource: (activeMountEl && activeMountEl.isConnected) ? 'glb' : null,
      modelUrl: activeState && activeState.stadiumId ? getStadiumModelUrl(activeState.stadiumId) : null,
      camTheta,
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
    getTimeOfDay,
    setTimeOfDay,
    mount,
    unmount,
    getDebugState
  };
})();
