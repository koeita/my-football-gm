// ==========================================================================
// 一人称視点（First-Person POV）3D就任記者会見エンジン (gm-press-3d.js)
// GM自身の目線から、目の前のマイク並ぶ会見デスク越しに報道陣・TVカメラ・フラッシュと対峙する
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
  let flashTexture = null;
  let beamTexture = null;

  let reporters = [];
  let flashEmitters = [];
  let flashLight = null;
  let activeQuestionIdx = 0;
  let lookCurrent = { x: 0, y: 1.18, z: -4.0 };
  let lookTarget = { x: 0, y: 1.18, z: -4.0 };
  let camFovCurrent = 52;
  let camFovTarget = 52;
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

  function createFlashBurstTexture(THREE) {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const cx = size / 2;
    const grad = ctx.createRadialGradient(cx, cx, 1, cx, cx, cx);
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(0.18, 'rgba(235, 246, 255, 0.92)');
    grad.addColorStop(0.45, 'rgba(170, 215, 255, 0.35)');
    grad.addColorStop(1.0, 'rgba(120, 180, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // 十字レンズフレア筋
    ctx.save();
    ctx.translate(cx, cx);
    for (let i = 0; i < 2; i++) {
      const lg = ctx.createLinearGradient(-cx, 0, cx, 0);
      lg.addColorStop(0, 'rgba(255,255,255,0)');
      lg.addColorStop(0.5, 'rgba(255,255,255,0.85)');
      lg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = lg;
      ctx.fillRect(-cx, -2, size, 4);
      ctx.rotate(Math.PI / 2);
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  function createSpotlightBeamTexture(THREE) {
    const w = 64;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, 'rgba(215, 235, 255, 0.20)');
    grad.addColorStop(0.45, 'rgba(195, 222, 250, 0.08)');
    grad.addColorStop(1.0, 'rgba(180, 210, 245, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  function parseClubHex(hexStr, fallbackHex) {
    if (typeof hexStr === 'string' && /^#[0-9a-fA-F]{6}$/.test(hexStr.trim())) {
      return parseInt(hexStr.trim().slice(1), 16);
    }
    return fallbackHex;
  }

  function buildScene(THREE, club) {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x06080c);
    scene.fog = new THREE.FogExp2(0x06080c, 0.095);

    const clubPrimary = parseClubHex(club && club.color, 0x2ecc71);
    const clubSecondary = parseClubHex(club && club.subColor, 0x1e293b);

    // ライティング：客席は暗い逆光シルエットにし、手前のマイクとリムライトを際立たせる映画調照明
    const ambient = new THREE.AmbientLight(0x131922, 0.65);
    scene.add(ambient);

    const hemi = new THREE.HemisphereLight(0x3b4f6b, 0x080a0e, 0.55);
    scene.add(hemi);

    // 手前のGMデスクと放送マイク群をくっきり照らすウォームキーライト
    const podiumLight = new THREE.SpotLight(0xfff3e0, 3.2, 8, Math.PI / 3.2, 0.5, 1.1);
    podiumLight.position.set(0.2, 2.9, 0.4);
    podiumLight.target.position.set(0, 1.05, -0.58);
    scene.add(podiumLight);
    scene.add(podiumLight.target);

    // 報道陣の輪郭（肩と頭部のエッジ）だけをクールに浮かび上がらせる後方バックリムライト
    const backRimLight = new THREE.DirectionalLight(0x6ea8fe, 1.35);
    backRimLight.position.set(0, 3.8, -9.5);
    scene.add(backRimLight);

    const sideRimLight = new THREE.DirectionalLight(0x475569, 0.5);
    sideRimLight.position.set(-4.0, 2.6, -3.5);
    scene.add(sideRimLight);

    // 質問中の記者だけを浮かび上がらせるピンスポットライト
    const activeSpot = new THREE.SpotLight(0xe2e8f0, 3.4, 14, Math.PI / 9, 0.58, 1.1);
    activeSpot.position.set(0, 4.4, -1.0);
    scene.add(activeSpot);
    scene.add(activeSpot.target);
    scene.userData.activeReporterSpot = activeSpot;

    // カメラフラッシュ用ダイナミックPointLight（発火時のみ客席とマイクを白く照らす）
    flashLight = new THREE.PointLight(0xf0f7ff, 0, 16, 1.35);
    flashLight.position.set(0, 1.8, -3.0);
    scene.add(flashLight);

    // 1. 会見ホール空間（床・階段・壁・天井リグ）
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x0b0e13, roughness: 0.85, metalness: 0.12 });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 18), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -5.5);
    scene.add(floor);

    // 後方記者席の階段ライザー（4段）
    const riserMat = new THREE.MeshStandardMaterial({ color: 0x0f131a, roughness: 0.88, metalness: 0.08 });
    const tierConfigs = [
      { z: -3.25, h: 0.08, d: 1.35 },
      { z: -4.55, h: 0.30, d: 1.35 },
      { z: -5.85, h: 0.54, d: 1.45 },
      { z: -7.35, h: 0.80, d: 1.65 }
    ];
    tierConfigs.forEach(t => {
      const step = new THREE.Mesh(new THREE.BoxGeometry(10.4, t.h, t.d), riserMat);
      step.position.set(0, t.h / 2, t.z);
      scene.add(step);
    });

    // 奥壁と左右の重厚なダークウォルナット吸音ルーバー壁
    const backWallMat = new THREE.MeshStandardMaterial({ color: 0x080b10, roughness: 0.92, metalness: 0.05 });
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(16, 6.5), backWallMat);
    backWall.position.set(0, 2.8, -8.8);
    scene.add(backWall);

    const slatMat = new THREE.MeshStandardMaterial({ color: 0x1a130e, roughness: 0.62, metalness: 0.15 });
    const warmStripMat = new THREE.MeshBasicMaterial({ color: 0x6b4c2a });
    for (const side of [-1, 1]) {
      for (let i = 0; i < 12; i++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.14, 4.6, 0.26), slatMat);
        slat.position.set(side * 5.2, 2.1, -1.0 - i * 0.66);
        scene.add(slat);
      }
      // 控えめなウォームアンバーの建築間接ライン
      const wallStrip = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.03, 7.8), warmStripMat);
      wallStrip.position.set(side * 5.08, 2.45, -4.6);
      scene.add(wallStrip);
    }

    // 天井照明トラス＆柔らかい光条コーン
    beamTexture = createSpotlightBeamTexture(THREE);
    const beamMat = new THREE.MeshBasicMaterial({
      map: beamTexture,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
    const rigPositions = [-2.3, -0.75, 0.75, 2.3];
    rigPositions.forEach(rx => {
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.15, 12), lampMat);
      lamp.position.set(rx, 4.1, -2.6);
      scene.add(lamp);

      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.25, 4.0, 18, 1, true), beamMat);
      cone.position.set(rx * 0.85, 2.15, -2.8);
      cone.rotation.z = -rx * 0.05;
      scene.add(cone);
    });

    // 2. 一人称近景：選択肢UIの上にくっきり覗く会見デスク＆5本の放送マイク群
    buildForegroundDeskAndMics(THREE, clubPrimary, clubSecondary);

    // 3. 中景〜遠景：シルエット調の報道陣・ノートPC照り返し・TVカメラ群
    buildReportersAndCameras(THREE, clubPrimary);
  }

  function buildForegroundDeskAndMics(THREE, clubPrimary, clubSecondary) {
    const deskGroup = new THREE.Group();

    // ウォールナット天板
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x2b1d14, roughness: 0.36, metalness: 0.14 });
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.07, 0.68), woodMat);
    deskTop.position.set(0, 0.90, -0.58);
    deskGroup.add(deskTop);

    // デスク前面フロントパネル（クラブカラー帯）
    const frontMat = new THREE.MeshStandardMaterial({ color: 0x141922, roughness: 0.6, metalness: 0.2 });
    const frontPanel = new THREE.Mesh(new THREE.BoxGeometry(2.76, 0.86, 0.06), frontMat);
    frontPanel.position.set(0, 0.44, -0.90);
    deskGroup.add(frontPanel);

    const trimLine = new THREE.Mesh(
      new THREE.BoxGeometry(2.80, 0.014, 0.018),
      new THREE.MeshBasicMaterial({ color: clubPrimary })
    );
    trimLine.position.set(0, 0.938, -0.915);
    deskGroup.add(trimLine);

    // 手元の黒革デスクマット＆就任ブリーフィング資料
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.72, metalness: 0.08 });
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.008, 0.40), leatherMat);
    pad.position.set(0, 0.939, -0.49);
    deskGroup.add(pad);

    const paperMat = new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.9, metalness: 0.02 });
    const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.004, 0.34), paperMat);
    sheet.position.set(-0.06, 0.945, -0.48);
    sheet.rotation.y = 0.06;
    deskGroup.add(sheet);

    // 万年筆
    const penMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.85 });
    const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.004, 0.16, 8), penMat);
    pen.rotation.z = Math.PI / 2;
    pen.rotation.y = -0.22;
    pen.position.set(0.16, 0.947, -0.47);
    deskGroup.add(pen);

    // 水入りグラス（右前方）
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xcbe7ff,
      roughness: 0.12,
      metalness: 0.1,
      transparent: true,
      opacity: 0.42
    });
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.031, 0.11, 16), glassMat);
    glass.position.set(0.56, 0.99, -0.52);
    deskGroup.add(glass);

    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.029, 0.072, 16),
      new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.15, transparent: true, opacity: 0.35 })
    );
    water.position.set(0.56, 0.975, -0.52);
    deskGroup.add(water);

    // グースネックマイク 2本（GM正面左右）
    const metalDark = new THREE.MeshStandardMaterial({ color: 0x1e242d, roughness: 0.35, metalness: 0.78 });
    const ledMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    micLedMeshes = [];

    [-0.22, 0.22].forEach((mx, idx) => {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.022, 0.11), metalDark);
      base.position.set(mx, 0.946, -0.66);
      deskGroup.add(base);

      // 湾曲アーム（2セグメントでGMの口元へ伸びる）
      const lowerStem = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0055, 0.19, 8), metalDark);
      lowerStem.position.set(mx, 1.04, -0.65);
      lowerStem.rotation.x = 0.18;
      deskGroup.add(lowerStem);

      const upperStem = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.0045, 0.15, 8), metalDark);
      upperStem.position.set(mx, 1.17, -0.58);
      upperStem.rotation.x = 0.58;
      deskGroup.add(upperStem);

      const ledRing = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.01, 10), ledMat.clone());
      ledRing.position.set(mx, 1.225, -0.53);
      ledRing.rotation.x = 0.62;
      deskGroup.add(ledRing);
      micLedMeshes.push(ledRing);

      const foam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.011, 0.042, 10),
        new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.95 })
      );
      foam.position.set(mx, 1.242, -0.515);
      foam.rotation.x = 0.62;
      deskGroup.add(foam);
    });

    // 放送局マイク3本（下部選択肢HUDの上から立体的に顔を出す高さに配置）
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.25, metalness: 0.88 });
    const mediaMics = [
      { x: -0.26, z: -0.62, rotY: 0.20, flagColor: 0x16a34a, foamColor: 0x12151b },
      { x: -0.01, z: -0.65, rotY: -0.03, flagColor: 0x0284c7, foamColor: 0x171b22 },
      { x: 0.25, z: -0.62, rotY: -0.20, flagColor: 0xd97706, foamColor: 0x12151b }
    ];
    mediaMics.forEach(m => {
      const g = new THREE.Group();
      g.position.set(m.x, 0.94, m.z);
      g.rotation.y = m.rotY;

      const standBase = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.052, 0.014, 16), metalDark);
      g.add(standBase);

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.17, 10), chromeMat);
      post.position.y = 0.09;
      g.add(post);

      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.010, 0.14, 12), metalDark);
      body.position.set(0, 0.20, 0.03);
      body.rotation.x = 0.46;
      g.add(body);

      const flagCube = new THREE.Mesh(
        new THREE.BoxGeometry(0.046, 0.040, 0.046),
        new THREE.MeshStandardMaterial({ color: m.flagColor, roughness: 0.35, metalness: 0.2 })
      );
      flagCube.position.set(0, 0.222, 0.042);
      flagCube.rotation.x = 0.46;
      g.add(flagCube);

      const sponge = new THREE.Mesh(
        new THREE.SphereGeometry(0.027, 14, 12),
        new THREE.MeshStandardMaterial({ color: m.foamColor, roughness: 0.95 })
      );
      sponge.scale.set(1, 1.35, 1);
      sponge.position.set(0, 0.268, 0.068);
      sponge.rotation.x = 0.46;
      g.add(sponge);

      deskGroup.add(g);
    });

    // 手前のマイク群が画面中央下（選択肢UIのすぐ上）に覗くようデスク高さを微調整
    deskGroup.position.y = 0.07;
    scene.add(deskGroup);
  }

  function buildReportersAndCameras(THREE, clubPrimary) {
    reporters = [];
    flashEmitters = [];
    recLampMeshes = [];

    // 逆光シルエットに馴染むダークスーツ・落ち着いたシャドウ肌トーン
    const suitPalette = [0x0f141c, 0x141a24, 0x121820, 0x181619, 0x0e1319, 0x161d27];
    const skinPalette = [0x6e5646, 0x614b3d, 0x7a604e, 0x4f3b2f, 0x685041];
    const hairPalette = [0x0c0b0a, 0x171310, 0x241c15, 0x2e333b, 0x101317];
    const tiePalette = [0x2a181c, 0x17253b, 0x182b24, 0x222934, 0x2b2118];
    const tableMat = new THREE.MeshStandardMaterial({ color: 0x10151d, roughness: 0.76, metalness: 0.18 });
    const screenMat = new THREE.MeshBasicMaterial({ color: 0x60a5fa });
    const laptopShellMat = new THREE.MeshStandardMaterial({ color: 0x27303f, roughness: 0.42, metalness: 0.68 });

    const rows = [
      { z: -3.15, baseY: 0.08, xs: [-2.35, -1.42, -0.48, 0.48, 1.42, 2.35] },
      { z: -4.45, baseY: 0.30, xs: [-2.60, -1.56, -0.52, 0.52, 1.56, 2.60] },
      { z: -5.75, baseY: 0.54, xs: [-2.40, -1.45, -0.48, 0.48, 1.45, 2.40] }
    ];

    let repIdx = 0;
    rows.forEach((row, rIdx) => {
      // 記者席の長机
      const rowTable = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.68, 0.44), tableMat);
      rowTable.position.set(0, row.baseY + 0.34, row.z + 0.28);
      scene.add(rowTable);

      row.xs.forEach((rx, cIdx) => {
        const seed = repIdx * 17 + rIdx * 7 + cIdx * 3;
        const suitMat = new THREE.MeshStandardMaterial({
          color: suitPalette[seed % suitPalette.length],
          roughness: 0.84,
          metalness: 0.05
        });
        const skinMat = new THREE.MeshStandardMaterial({
          color: skinPalette[seed % skinPalette.length],
          roughness: 0.72
        });
        const hairMat = new THREE.MeshStandardMaterial({
          color: hairPalette[(seed + 2) % hairPalette.length],
          roughness: 0.88
        });

        const personGroup = new THREE.Group();
        const seatedY = row.baseY;
        personGroup.position.set(rx, seatedY, row.z);

        // 継ぎ目のない滑らかなスーツチェスト＆なだらかな肩ライン
        const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.155, 0.50, 24), suitMat);
        torso.scale.set(1.22, 1, 0.68);
        torso.position.set(0, 0.68, 0);
        personGroup.add(torso);

        // 控えめなシャツVゾーン＆落ち着いたダークネクタイ
        const collar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.052, 0.044, 0.07, 14),
          new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.82 })
        );
        collar.position.set(0, 0.935, 0.015);
        personGroup.add(collar);

        const tie = new THREE.Mesh(
          new THREE.BoxGeometry(0.026, 0.16, 0.016),
          new THREE.MeshStandardMaterial({ color: tiePalette[seed % tiePalette.length], roughness: 0.78 })
        );
        tie.position.set(0, 0.82, 0.108);
        personGroup.add(tie);

        // 首＋頭部＋髪シルエット
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.048, 0.08, 10), skinMat);
        neck.position.set(0, 0.97, 0.015);
        personGroup.add(neck);

        const headGroup = new THREE.Group();
        headGroup.position.set(0, 1.08, 0.02);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 14), skinMat);
        head.scale.set(0.90, 1.08, 0.95);
        headGroup.add(head);

        const hair = new THREE.Mesh(new THREE.SphereGeometry(0.111, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.64), hairMat);
        hair.position.set(0, 0.012, -0.008);
        hair.rotation.x = -0.18;
        headGroup.add(hair);

        // 一部の記者にメガネのレンズ反射を追加
        if (seed % 4 === 1) {
          const glassRim = new THREE.Mesh(
            new THREE.BoxGeometry(0.12, 0.024, 0.01),
            new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.2, metalness: 0.85 })
          );
          glassRim.position.set(0, 0.01, 0.098);
          headGroup.add(glassRim);
        }
        personGroup.add(headGroup);

        // 質問時にハンドマイク/ICレコーダーを掲げる右腕（丸みのあるシリンダー）
        const rightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.34, 10), suitMat);
        rightArm.position.set(0.22, 0.72, 0.08);
        personGroup.add(rightArm);

        // 机上のノートPC（画面のクールな青白い照り返し）またはスチールカメラマン
        const hasCamera = (rIdx >= 1 && (cIdx === 0 || cIdx === 5)) || (rIdx === 2 && cIdx === 2);
        if (!hasCamera && (seed % 3 !== 0)) {
          const laptopBase = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.01, 0.17), laptopShellMat);
          laptopBase.position.set(rx, row.baseY + 0.69, row.z + 0.24);
          scene.add(laptopBase);

          const laptopLid = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.16, 0.01), laptopShellMat);
          laptopLid.position.set(rx, row.baseY + 0.765, row.z + 0.315);
          laptopLid.rotation.x = 0.22;
          scene.add(laptopLid);

          const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.13), screenMat);
          glow.position.set(rx, row.baseY + 0.765, row.z + 0.308);
          glow.rotation.y = Math.PI;
          glow.rotation.x = -0.22;
          scene.add(glow);
        }

        if (hasCamera) {
          const camBody = new THREE.Mesh(
            new THREE.BoxGeometry(0.14, 0.10, 0.10),
            new THREE.MeshStandardMaterial({ color: 0x0b0d11, roughness: 0.38, metalness: 0.68 })
          );
          camBody.position.set(0.05, 0.98, 0.18);
          personGroup.add(camBody);

          const lens = new THREE.Mesh(
            new THREE.CylinderGeometry(0.035, 0.039, 0.19, 14),
            new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.22, metalness: 0.85 })
          );
          lens.rotation.x = Math.PI / 2;
          lens.position.set(0.05, 0.98, 0.28);
          personGroup.add(lens);

          flashEmitters.push({ x: rx + 0.05, y: seatedY + 1.03, z: row.z + 0.36 });
        }

        scene.add(personGroup);
        reporters.push({
          idx: repIdx,
          group: personGroup,
          headGroup,
          rightArm,
          baseX: rx,
          baseY: seatedY,
          baseZ: row.z,
          currentLift: 0,
          targetLift: 0,
          phase: (seed % 11) * 0.6
        });
        repIdx++;
      });
    });

    // 4. 最上段（4段目）：三脚付きENG放送テレビカメラ4台＋カメラマン＋フラッシュ発火点
    const tvXs = [-2.5, -0.85, 0.85, 2.5];
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x1e2530, roughness: 0.35, metalness: 0.75 });
    const recMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

    tvXs.forEach((tx, idx) => {
      const baseY = 0.74;
      const tz = -7.15;
      const camGroup = new THREE.Group();
      camGroup.position.set(tx, baseY, tz);

      // 三脚3本足
      for (let leg = 0; leg < 3; leg++) {
        const ang = (leg / 3) * Math.PI * 2;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.012, 1.18, 6), metalMat);
        pole.position.set(Math.sin(ang) * 0.14, 0.56, Math.cos(ang) * 0.14);
        pole.rotation.z = -Math.sin(ang) * 0.14;
        pole.rotation.x = Math.cos(ang) * 0.14;
        camGroup.add(pole);
      }

      // ENGカメラ本体＋大型ボックスレンズ
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.44), metalMat);
      box.position.set(0, 1.22, 0);
      camGroup.add(box);

      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.15, 0.16), new THREE.MeshStandardMaterial({ color: 0x0b0e13, roughness: 0.8 }));
      hood.position.set(0, 1.22, 0.29);
      camGroup.add(hood);

      // 赤いRECタリーランプ
      const tally = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), recMat.clone());
      tally.position.set(0, 1.37, 0.20);
      camGroup.add(tally);
      recLampMeshes.push(tally);

      scene.add(camGroup);
      flashEmitters.push({ x: tx + (idx % 2 === 0 ? 0.35 : -0.35), y: baseY + 1.22, z: tz + 0.32 });
    });

    flashTexture = createFlashBurstTexture(THREE);
  }

  function spawnSingleFlash(THREE) {
    if (!scene || !flashTexture || flashEmitters.length === 0 || reducedMotion) return;
    const em = flashEmitters[Math.floor(Math.random() * flashEmitters.length)];
    const mat = new THREE.SpriteMaterial({
      map: flashTexture,
      color: 0xffffff,
      transparent: true,
      opacity: 1.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const sprite = new THREE.Sprite(mat);
    const scale = 0.85 + Math.random() * 0.65;
    sprite.position.set(
      em.x + (Math.random() - 0.5) * 0.14,
      em.y + (Math.random() - 0.5) * 0.08,
      em.z
    );
    sprite.scale.set(scale, scale, 1);
    scene.add(sprite);

    if (flashLight) {
      flashLight.position.set(sprite.position.x * 0.6, 1.9, -2.4);
      flashLight.intensity = 4.2 + Math.random() * 2.5;
    }

    activeFlashes.push({
      sprite,
      born: performance.now(),
      life: 130 + Math.random() * 90,
      baseScale: scale
    });
  }

  function triggerFlashes(count = 7, spreadMs = 520) {
    if (!window.THREE || !scene || reducedMotion) return;
    const THREE = window.THREE;
    const n = Math.max(1, Math.min(18, count));
    for (let i = 0; i < n; i++) {
      const delay = i === 0 ? 10 : Math.round(Math.random() * spreadMs);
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
      r.targetLift = r.idx === targetRepIdx ? 0.28 : 0;
    });

    const activeRep = reporters.find(r => r.idx === targetRepIdx);
    if (activeRep) {
      // GMの一人称視線を質問記者へ向けつつ、手前のマイク群も視界下部にしっかり残す角度に調整
      lookTarget.x = activeRep.baseX * 0.58;
      lookTarget.y = activeRep.baseY + 0.96;
      lookTarget.z = activeRep.baseZ;
      camFovTarget = mountContainer && mountContainer.clientWidth < mountContainer.clientHeight ? 60 : 52;

      if (scene && scene.userData.activeReporterSpot) {
        scene.userData.activeReporterSpot.target.position.set(
          activeRep.baseX,
          activeRep.baseY + 1.05,
          activeRep.baseZ
        );
      }
    } else {
      lookTarget.x = 0;
      lookTarget.y = 1.02;
      lookTarget.z = -4.0;
      camFovTarget = 54;
    }

    if (options.flash !== false) {
      triggerFlashes(options.flashCount || 5, 420);
    }
  }

  function onAnswerSelected(intensity = 'normal') {
    // 回答発言時：少し会場全体へ視線を戻しつつフラッシュが焚かれる
    camFovTarget = intensity === 'bold' ? 48 : 50.5;
    const burst = intensity === 'bold' ? 14 : (intensity === 'calm' ? 5 : 8);
    triggerFlashes(burst, intensity === 'bold' ? 780 : 500);
  }

  function animate(now) {
    rafId = requestAnimationFrame(animate);
    if (!renderer || !scene || !camera) return;

    const elapsed = (now - startTime) * 0.001;

    // 1. 一人称カメラの自然な呼吸揺れ＆視線パン補間
    const breathX = reducedMotion ? 0 : Math.sin(elapsed * 1.15) * 0.008;
    const breathY = reducedMotion ? 0 : Math.cos(elapsed * 1.7) * 0.005;
    camera.position.set(breathX, 1.33 + breathY, 0.14);

    const lerpRate = 0.075;
    lookCurrent.x += (lookTarget.x - lookCurrent.x) * lerpRate;
    lookCurrent.y += (lookTarget.y - lookCurrent.y) * lerpRate;
    lookCurrent.z += (lookTarget.z - lookCurrent.z) * lerpRate;
    camera.lookAt(lookCurrent.x, lookCurrent.y, lookCurrent.z);

    if (Math.abs(camFovTarget - camFovCurrent) > 0.02) {
      camFovCurrent += (camFovTarget - camFovCurrent) * 0.08;
      camera.fov = camFovCurrent;
      camera.updateProjectionMatrix();
    }

    // 2. 記者たちの立ち上がり補間＆微細なうなずき動作
    reporters.forEach(r => {
      r.currentLift += (r.targetLift - r.currentLift) * 0.12;
      r.group.position.y = r.baseY + r.currentLift;
      const isStanding = r.targetLift > 0.05;
      if (isStanding) {
        r.rightArm.rotation.x = -0.85;
        r.rightArm.position.y = 0.84;
        if (!reducedMotion) {
          r.headGroup.rotation.x = Math.sin(elapsed * 3.4) * 0.04;
        }
      } else {
        r.rightArm.rotation.x = 0;
        r.rightArm.position.y = 0.72;
        if (!reducedMotion) {
          r.headGroup.rotation.x = Math.sin(elapsed * 1.3 + r.phase) * 0.035;
          r.headGroup.rotation.y = Math.cos(elapsed * 0.8 + r.phase) * 0.04;
        }
      }
    });

    // 3. TVカメラのRECランプ点滅
    const recOn = Math.sin(elapsed * 3.2) > -0.2;
    recLampMeshes.forEach(m => {
      if (m.material) m.material.color.setHex(recOn ? 0xef4444 : 0x450a0a);
    });

    // 4. カメラフラッシュの減衰更新
    if (flashLight && flashLight.intensity > 0.01) {
      flashLight.intensity *= 0.76;
      if (flashLight.intensity < 0.03) flashLight.intensity = 0;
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
        const s = f.baseScale * (1 + t * 0.6);
        f.sprite.scale.set(s, s, 1);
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
    // 縦長モバイル画面では視野角を自動調整して手前のマイク群と記者席が両方フレーム内に収まるようにする
    const portraitBoost = w < h ? Math.min(12, ((h / w) - 1) * 9.5) : 0;
    camFovTarget = 50 + portraitBoost;
    camFovCurrent = camFovTarget;
    camera.fov = camFovCurrent;
    camera.updateProjectionMatrix();
  }

  async function mount(containerEl, options = {}) {
    unmount();
    if (!containerEl) return false;
    mountContainer = containerEl;
    reducedMotion = prefersReducedMotion();

    try {
      const THREE = await ensureThreeLoaded();
      if (mountContainer !== containerEl) return false;

      const w = Math.max(1, containerEl.clientWidth || window.innerWidth || 375);
      const h = Math.max(1, containerEl.clientHeight || window.innerHeight || 812);

      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance'
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
      if ('outputColorSpace' in renderer && THREE.SRGBColorSpace) {
        renderer.outputColorSpace = THREE.SRGBColorSpace;
      }
      renderer.domElement.className = 'gm-press-3d-canvas';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';

      containerEl.innerHTML = '';
      containerEl.appendChild(renderer.domElement);

      camera = new THREE.PerspectiveCamera(54, w / h, 0.08, 30);
      camera.position.set(0, 1.33, 0.14);

      buildScene(THREE, options.club || null);
      syncSize();

      startTime = performance.now();
      lookCurrent = { x: 0, y: 1.18, z: -4.0 };
      lookTarget = { x: 0, y: 1.18, z: -4.0 };

      focusQuestion(options.questionIndex || 0, { flash: true, flashCount: 9 });

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => syncSize());
        resizeObserver.observe(containerEl);
      } else {
        window.addEventListener('resize', syncSize);
      }

      rafId = requestAnimationFrame(animate);
      return true;
    } catch (_) {
      unmount();
      return false;
    }
  }

  function clearPendingTimers() {
    while (pendingFlashTimers.length > 0) {
      clearTimeout(pendingFlashTimers.pop());
    }
  }

  function unmount() {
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
    activeFlashes = [];
    reporters = [];
    flashEmitters = [];
    recLampMeshes = [];
    micLedMeshes = [];

    if (flashTexture) {
      try { flashTexture.dispose(); } catch (_) {}
      flashTexture = null;
    }
    if (beamTexture) {
      try { beamTexture.dispose(); } catch (_) {}
      beamTexture = null;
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
        renderer.dispose();
        if (renderer.domElement && renderer.domElement.parentNode) {
          renderer.domElement.parentNode.removeChild(renderer.domElement);
        }
      } catch (_) {}
      renderer = null;
    }
    camera = null;
    mountContainer = null;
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
