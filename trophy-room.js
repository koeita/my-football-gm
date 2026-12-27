// ==========================================================================
// トロフィールーム（全5大国リーグ・国内カップ・欧州/世界コンペ収集システム）
// 全セーブデータ横断（RECORDS_STORAGE_KEY.trophyRoom）＆ 現キャリア切替対応
// ==========================================================================
(function (global) {
  'use strict';

  const FALLBACK_RECORDS_KEY = 'my_football_gm_records_v1';

  const TROPHY_GROUPS = [
    { id: 'continental', label: '欧州' },
    { id: 'ENG', label: 'イングランド' },
    { id: 'ESP', label: 'スペイン' },
    { id: 'ITA', label: 'イタリア' },
    { id: 'GER', label: 'ドイツ' },
    { id: 'FRA', label: 'フランス' }
  ];

  const TROPHY_IMG_VER = 'alpha2';
  const trophyImgUrl = (name) => `assets/images/trophies/${name}?v=${TROPHY_IMG_VER}`;

  const TROPHY_CATALOG = [
    // 欧州コンペ（3）
    {
      id: 'euro_ect',
      group: 'continental',
      row: 0,
      code: 'ECT',
      name: '欧州チャンピオンズ・トロフィー',
      shortName: '欧州 ECT',
      tier: 'major',
      img: trophyImgUrl('trophy_euro_ect.webp'),
      requirement: '欧州最高峰クラブ大会 ECT で優勝する'
    },
    {
      id: 'euro_epc',
      group: 'continental',
      row: 0,
      code: 'EPC',
      name: '欧州プレミア・カップ',
      shortName: '欧州 EPC',
      tier: 'major',
      img: trophyImgUrl('trophy_euro_epc.webp'),
      requirement: '欧州クラブ大会 EPC で優勝する'
    },
    {
      id: 'euro_ecs',
      group: 'continental',
      row: 0,
      code: 'ECS',
      name: '欧州コンフェデレーション・シールド',
      shortName: '欧州 ECS',
      tier: 'standard',
      img: trophyImgUrl('trophy_euro_ecs.webp'),
      requirement: '欧州クラブ大会 ECS で優勝する'
    },

    // イングランド（上段3 + 下段4 = 7）
    {
      id: 'eng_d1',
      group: 'ENG',
      row: 0,
      code: 'ENG-D1',
      name: 'イングランド1部リーグ',
      shortName: 'ENG-D1',
      tier: 'major',
      img: trophyImgUrl('trophy_league_d1.webp'),
      requirement: 'イングランド1部（ENG-D1）で優勝する'
    },
    {
      id: 'eng_cup',
      group: 'ENG',
      row: 0,
      code: 'E-CUP',
      name: 'イングランド・カップ',
      shortName: 'E-CUP',
      tier: 'major',
      img: trophyImgUrl('trophy_cup_domestic.webp'),
      requirement: 'イングランド国内杯（E-CUP）で優勝する'
    },
    {
      id: 'eng_lcup',
      group: 'ENG',
      row: 0,
      code: 'L-CUP',
      name: 'リーグ・カップ',
      shortName: 'L-CUP',
      tier: 'standard',
      img: trophyImgUrl('trophy_eng_lcup.webp'),
      requirement: 'リーグ・カップ（L-CUP）で優勝する'
    },
    {
      id: 'eng_d2',
      group: 'ENG',
      row: 1,
      code: 'ENG-D2',
      name: 'イングランド2部リーグ',
      shortName: 'ENG-D2',
      tier: 'standard',
      img: trophyImgUrl('trophy_league_d2.webp'),
      requirement: 'イングランド2部（ENG-D2）で優勝する'
    },
    {
      id: 'eng_d3',
      group: 'ENG',
      row: 1,
      code: 'ENG-D3',
      name: 'イングランド3部リーグ',
      shortName: 'ENG-D3',
      tier: 'lower',
      img: trophyImgUrl('trophy_league_d34.webp'),
      requirement: 'イングランド3部（ENG-D3）で優勝する'
    },
    {
      id: 'eng_d4',
      group: 'ENG',
      row: 1,
      code: 'ENG-D4',
      name: 'イングランド4部リーグ',
      shortName: 'ENG-D4',
      tier: 'lower',
      img: trophyImgUrl('trophy_eng_d4.webp'),
      requirement: 'イングランド4部（ENG-D4）で優勝する'
    },
    {
      id: 'eng_eft',
      group: 'ENG',
      row: 1,
      code: 'EFT',
      name: 'フットボール・トロフィー',
      shortName: 'EFT',
      tier: 'lower',
      img: trophyImgUrl('trophy_eng_eft.webp'),
      requirement: '下部リーグ杯（EFT）で優勝する'
    },

    // スペイン（3）
    {
      id: 'esp_d1',
      group: 'ESP',
      row: 0,
      code: 'ESP-D1',
      name: 'スペイン1部リーグ',
      shortName: 'ESP-D1',
      tier: 'major',
      img: trophyImgUrl('trophy_esp_d1.webp'),
      requirement: 'スペイン1部（ESP-D1）で優勝する'
    },
    {
      id: 'esp_cup',
      group: 'ESP',
      row: 0,
      code: 'S-CUP',
      name: 'スペイン・カップ',
      shortName: 'S-CUP',
      tier: 'major',
      img: trophyImgUrl('trophy_esp_cup.webp'),
      requirement: 'スペイン国内杯（S-CUP）で優勝する'
    },
    {
      id: 'esp_d2',
      group: 'ESP',
      row: 0,
      code: 'ESP-D2',
      name: 'スペイン2部リーグ',
      shortName: 'ESP-D2',
      tier: 'standard',
      img: trophyImgUrl('trophy_esp_d2.webp'),
      requirement: 'スペイン2部（ESP-D2）で優勝する'
    },

    // イタリア（3）
    {
      id: 'ita_d1',
      group: 'ITA',
      row: 0,
      code: 'ITA-D1',
      name: 'イタリア1部リーグ',
      shortName: 'ITA-D1',
      tier: 'major',
      img: trophyImgUrl('trophy_ita_d1.webp'),
      requirement: 'イタリア1部（ITA-D1）で優勝する'
    },
    {
      id: 'ita_cup',
      group: 'ITA',
      row: 0,
      code: 'I-CUP',
      name: 'イタリア・カップ',
      shortName: 'I-CUP',
      tier: 'major',
      img: trophyImgUrl('trophy_ita_cup.webp'),
      requirement: 'イタリア国内杯（I-CUP）で優勝する'
    },
    {
      id: 'ita_d2',
      group: 'ITA',
      row: 0,
      code: 'ITA-D2',
      name: 'イタリア2部リーグ',
      shortName: 'ITA-D2',
      tier: 'standard',
      img: trophyImgUrl('trophy_ita_d2.webp'),
      requirement: 'イタリア2部（ITA-D2）で優勝する'
    },

    // ドイツ（3）
    {
      id: 'ger_d1',
      group: 'GER',
      row: 0,
      code: 'GER-D1',
      name: 'ドイツ1部リーグ',
      shortName: 'GER-D1',
      tier: 'major',
      img: trophyImgUrl('trophy_ger_d1.webp'),
      requirement: 'ドイツ1部（GER-D1）で優勝する'
    },
    {
      id: 'ger_cup',
      group: 'GER',
      row: 0,
      code: 'G-CUP',
      name: 'ドイツ・カップ',
      shortName: 'G-CUP',
      tier: 'major',
      img: trophyImgUrl('trophy_ger_cup.webp'),
      requirement: 'ドイツ国内杯（G-CUP）で優勝する'
    },
    {
      id: 'ger_d2',
      group: 'GER',
      row: 0,
      code: 'GER-D2',
      name: 'ドイツ2部リーグ',
      shortName: 'GER-D2',
      tier: 'standard',
      img: trophyImgUrl('trophy_ger_d2.webp'),
      requirement: 'ドイツ2部（GER-D2）で優勝する'
    },

    // フランス（3）
    {
      id: 'fra_d1',
      group: 'FRA',
      row: 0,
      code: 'FRA-D1',
      name: 'フランス1部リーグ',
      shortName: 'FRA-D1',
      tier: 'major',
      img: trophyImgUrl('trophy_fra_d1.webp'),
      requirement: 'フランス1部（FRA-D1）で優勝する'
    },
    {
      id: 'fra_cup',
      group: 'FRA',
      row: 0,
      code: 'F-CUP',
      name: 'フランス・カップ',
      shortName: 'F-CUP',
      tier: 'major',
      img: trophyImgUrl('trophy_fra_cup.webp'),
      requirement: 'フランス国内杯（F-CUP）で優勝する'
    },
    {
      id: 'fra_d2',
      group: 'FRA',
      row: 0,
      code: 'FRA-D2',
      name: 'フランス2部リーグ',
      shortName: 'FRA-D2',
      tier: 'standard',
      img: trophyImgUrl('trophy_fra_d2.webp'),
      requirement: 'フランス2部（FRA-D2）で優勝する'
    }
  ];

  const TROPHY_BY_ID = Object.create(null);
  TROPHY_CATALOG.forEach(item => { TROPHY_BY_ID[item.id] = item; });

  const TROPHY_MILESTONES = [
    {
      id: 'domestic_double',
      title: '国内二冠',
      desc: '同一シーズンに1部リーグと国内カップを制覇'
    },
    {
      id: 'season_treble',
      title: 'シーズン三冠',
      desc: '同一シーズンに公式タイトルを3冠以上獲得'
    },
    {
      id: 'unbeaten_league',
      title: '無敗優勝',
      desc: 'リーグ戦を無敗（0敗）で制覇'
    },
    {
      id: 'euro_sweep',
      title: '欧州三大会制覇',
      desc: 'ECT・EPC・ECS の全3大会を獲得'
    },
    {
      id: 'eng_pyramid',
      title: 'イングランド下剋上',
      desc: 'ENG-D3 または D4 と ENG-D1 の両方を制覇'
    },
    {
      id: 'five_nations_d1',
      title: '欧州五大リーグ完全制覇',
      desc: 'ENG・ESP・ITA・GER・FRA の全1部リーグを制覇'
    }
  ];

  let uiState = {
    scope: 'all', // 'all' | 'career'
    modalOpen: false
  };

  function escHtml(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getRecordsStorageKey() {
    return (typeof RECORDS_STORAGE_KEY !== 'undefined' && RECORDS_STORAGE_KEY)
      ? RECORDS_STORAGE_KEY
      : FALLBACK_RECORDS_KEY;
  }

  function createEmptyStore() {
    return {
      version: 1,
      trophies: {},
      milestones: {}
    };
  }

  function loadGlobalStore() {
    try {
      const raw = localStorage.getItem(getRecordsStorageKey());
      if (!raw) return createEmptyStore();
      const parsed = JSON.parse(raw);
      const tr = parsed && parsed.trophyRoom && typeof parsed.trophyRoom === 'object'
        ? parsed.trophyRoom
        : createEmptyStore();
      return {
        version: 1,
        trophies: (tr.trophies && typeof tr.trophies === 'object') ? tr.trophies : {},
        milestones: (tr.milestones && typeof tr.milestones === 'object') ? tr.milestones : {}
      };
    } catch (_) {
      return createEmptyStore();
    }
  }

  function saveGlobalStore(store) {
    try {
      const key = getRecordsStorageKey();
      const raw = localStorage.getItem(key);
      const base = raw ? JSON.parse(raw) : {};
      base.trophyRoom = {
        version: 1,
        trophies: (store && store.trophies) ? store.trophies : {},
        milestones: (store && store.milestones) ? store.milestones : {}
      };
      localStorage.setItem(key, JSON.stringify(base));
      return true;
    } catch (_) {
      return false;
    }
  }

  function detectCountryFromText(text, fallbackCC) {
    const t = String(text || '').toUpperCase();
    if (t.includes('ESP') || t.includes('S-CUP') || t.includes('スペイン')) return 'ESP';
    if (t.includes('ITA') || t.includes('I-CUP') || t.includes('イタリア')) return 'ITA';
    if (t.includes('GER') || t.includes('G-CUP') || t.includes('ドイツ')) return 'GER';
    if (t.includes('FRA') || t.includes('F-CUP') || t.includes('フランス')) return 'FRA';
    if (t.includes('ENG') || t.includes('E-CUP') || t.includes('L-CUP') || t.includes('EFT') || t.includes('イングランド')) return 'ENG';
    const fb = String(fallbackCC || 'ENG').toUpperCase();
    return ['ENG', 'ESP', 'ITA', 'GER', 'FRA'].includes(fb) ? fb : 'ENG';
  }

  function resolveTrophyIdFromTitle(titleStr, fallbackCountry = 'ENG') {
    const t = String(titleStr || '').toUpperCase().trim();
    if (!t) return null;
    if (t.includes('ECT')) return 'euro_ect';
    if (t.includes('EPC')) return 'euro_epc';
    if (t.includes('ECS')) return 'euro_ecs';
    if (t.includes('L-CUP') || t.includes('リーグ・カップ') || t.includes('リーグカップ') || t.includes('リーグ・トロフィー')) return 'eng_lcup';
    if (t.includes('EFT') || t.includes('フットボール・トロフィー')) return 'eng_eft';

    const cc = detectCountryFromText(t, fallbackCountry);
    const ccLower = cc.toLowerCase();

    if (t.includes('E-CUP') || t.includes('S-CUP') || t.includes('I-CUP') || t.includes('G-CUP') || t.includes('F-CUP') || t.includes('N-CUP') || t.includes('CUP') || t.includes('カップ')) {
      return `${ccLower}_cup`;
    }
    if (/-D4\b/.test(t) || t.includes('4部') || t.includes('フォース')) return 'eng_d4';
    if (/-D3\b/.test(t) || t.includes('3部') || t.includes('サード')) return 'eng_d3';
    if (/-D2\b/.test(t) || t.includes('2部') || t.includes('セカンド')) return `${ccLower}_d2`;
    if (/-D1\b/.test(t) || t.includes('1部') || t.includes('ファースト')) return `${ccLower}_d1`;
    return null;
  }

  function resolveTrophyIdFromCompKey(compKey, countryCode = 'ENG') {
    const ccLower = detectCountryFromText('', countryCode).toLowerCase();
    switch (compKey) {
      case 'championsCup': return 'euro_ect';
      case 'europaCup': return 'euro_epc';
      case 'conferenceCup': return 'euro_ecs';
      case 'leagueCup': return 'eng_lcup';
      case 'leagueTrophy': return 'eng_eft';
      case 'nationalCup': return `${ccLower}_cup`;
      default: return null;
    }
  }

  function getTrophyImageForTitle(titleStr, fallbackCountry = 'ENG') {
    const id = resolveTrophyIdFromTitle(titleStr, fallbackCountry);
    if (id && TROPHY_BY_ID[id]) return TROPHY_BY_ID[id].img;
    return 'assets/images/trophies/trophy_league_d1.webp';
  }

  function getTrophyImageForDivision(divKey, countryCode = 'ENG') {
    const ccLower = detectCountryFromText('', countryCode).toLowerCase();
    const d = String(divKey || 'd1').toLowerCase();
    const id = (d === 'd3' || d === 'd4') ? `eng_${d}` : `${ccLower}_${d}`;
    return (TROPHY_BY_ID[id] && TROPHY_BY_ID[id].img) || 'assets/images/trophies/trophy_league_d1.webp';
  }

  function addRecordToStore(store, trophyId, rec) {
    if (!store || !trophyId || !TROPHY_BY_ID[trophyId] || !rec) return false;
    if (!store.trophies[trophyId]) {
      store.trophies[trophyId] = { count: 0, records: [] };
    }
    const bucket = store.trophies[trophyId];
    if (!Array.isArray(bucket.records)) bucket.records = [];
    const dedupeKey = rec.dedupeKey || `${rec.gmName || 'GM'}|${rec.clubId || rec.clubName || ''}|S${rec.season || 1}|${trophyId}`;
    if (bucket.records.some(r => r && r.dedupeKey === dedupeKey)) {
      return false;
    }
    bucket.records.unshift({
      dedupeKey,
      season: Number(rec.season || 1),
      seasonYear: rec.seasonYear || '',
      clubId: rec.clubId || '',
      clubName: rec.clubName || '',
      gmName: rec.gmName || '',
      managerName: rec.managerName || '',
      gmBg: rec.gmBg || '',
      recordText: rec.recordText || '',
      wonAt: rec.wonAt || new Date().toISOString()
    });
    bucket.records = bucket.records.slice(0, 30);
    bucket.count = Math.max(bucket.count || 0, bucket.records.length);
    return true;
  }

  function unlockMilestone(store, milestoneId, meta) {
    if (!store || !milestoneId) return false;
    if (!store.milestones) store.milestones = {};
    if (store.milestones[milestoneId]) return false;
    store.milestones[milestoneId] = {
      unlockedAt: new Date().toISOString(),
      clubName: (meta && meta.clubName) || '',
      seasonYear: (meta && meta.seasonYear) || '',
      detail: (meta && meta.detail) || ''
    };
    return true;
  }

  function evaluateCollectionMilestones(store) {
    if (!store || !store.trophies) return;
    const has = (id) => Boolean(store.trophies[id] && store.trophies[id].count > 0);
    if (has('euro_ect') && has('euro_epc') && has('euro_ecs')) {
      unlockMilestone(store, 'euro_sweep', { detail: 'ECT・EPC・ECS を全制覇' });
    }
    if ((has('eng_d3') || has('eng_d4')) && has('eng_d1')) {
      unlockMilestone(store, 'eng_pyramid', { detail: '下部リーグと ENG-D1 を制覇' });
    }
    if (has('eng_d1') && has('esp_d1') && has('ita_d1') && has('ger_d1') && has('fra_d1')) {
      unlockMilestone(store, 'five_nations_d1', { detail: '5大国の1部リーグを完全制覇' });
    }
  }

  function extractCareerStoreFromState(state) {
    const careerStore = createEmptyStore();
    if (!state || typeof state !== 'object') return careerStore;

    const activeCC = state.activeCountry || 'ENG';
    const gmName = state.gmName || 'L. Vance';
    let gmBg = '';
    if (state.gmProfile && state.gmProfile.backgroundId && typeof getGmBackgroundDef === 'function') {
      const def = getGmBackgroundDef(state.gmProfile.backgroundId);
      if (def) gmBg = def.shortTitle || def.name || '';
    }

    const playerClub = typeof getPlayerClub === 'function' ? getPlayerClub() : null;
    const curMgrName = (playerClub && playerClub.manager && playerClub.manager.name) ? playerClub.manager.name : '';

    // 1. 過去シーズンのタイムライン（clubHallOfFame.seasonTimeline）から収集
    const timeline = (state.clubHallOfFame && Array.isArray(state.clubHallOfFame.seasonTimeline))
      ? state.clubHallOfFame.seasonTimeline
      : [];

    timeline.forEach(entry => {
      if (!entry) return;
      const entryCC = detectCountryFromText(entry.division, activeCC);
      const titles = Array.isArray(entry.titles) ? entry.titles : [];
      const officialIds = new Set();
      const sYear = entry.yearStr || (typeof formatSeasonSlash === 'function' ? formatSeasonSlash(entry.season || 1) : `S${entry.season || 1}`);
      const recStr = (typeof entry.won === 'number' && typeof entry.pts === 'number')
        ? `${entry.won}勝${entry.drawn || 0}分${entry.lost || 0}敗 / 勝点${entry.pts}`
        : '';

      titles.forEach(titleStr => {
        const tid = resolveTrophyIdFromTitle(titleStr, entryCC);
        if (!tid) return;
        officialIds.add(tid);
        addRecordToStore(careerStore, tid, {
          season: entry.season || 1,
          seasonYear: sYear,
          clubId: entry.clubId || (playerClub ? playerClub.id : ''),
          clubName: entry.clubName || (playerClub ? playerClub.name : ''),
          gmName,
          managerName: entry.managerName || '',
          gmBg,
          recordText: recStr
        });
      });

      // シーズン単位の偉業判定
      const d1Id = `${entryCC.toLowerCase()}_d1`;
      const cupId = `${entryCC.toLowerCase()}_cup`;
      if (officialIds.has(d1Id) && officialIds.has(cupId)) {
        unlockMilestone(careerStore, 'domestic_double', {
          clubName: entry.clubName || '',
          seasonYear: sYear,
          detail: `${entry.clubName || ''}（${sYear}）`
        });
      }
      if (officialIds.size >= 3) {
        unlockMilestone(careerStore, 'season_treble', {
          clubName: entry.clubName || '',
          seasonYear: sYear,
          detail: `${entry.clubName || ''}（${sYear}・${officialIds.size}冠）`
        });
      }
      if (Number(entry.rank) === 1 && Number(entry.played || 0) >= 20 && Number(entry.lost) === 0) {
        unlockMilestone(careerStore, 'unbeaten_league', {
          clubName: entry.clubName || '',
          seasonYear: sYear,
          detail: `${entry.clubName || ''} ${entry.division || ''}（${sYear}・${entry.won}勝${entry.drawn}分0敗）`
        });
      }
    });

    // 2. 今季すでに優勝が決まっているカップ戦をリアルタイム収集
    const comps = state.competitions || {};
    const curSeason = Number(state.season || 1);
    const curYear = typeof formatSeasonSlash === 'function' ? formatSeasonSlash(curSeason) : `S${curSeason}`;
    if (playerClub) {
      ['nationalCup', 'leagueCup', 'leagueTrophy', 'championsCup', 'europaCup', 'conferenceCup'].forEach(compKey => {
        const comp = comps[compKey];
        if (!comp || !comp.winner || comp.winner.id !== playerClub.id) return;
        const tid = resolveTrophyIdFromCompKey(compKey, activeCC);
        if (!tid) return;
        addRecordToStore(careerStore, tid, {
          season: curSeason,
          seasonYear: curYear,
          clubId: playerClub.id || '',
          clubName: playerClub.name || '',
          gmName,
          managerName: curMgrName,
          gmBg,
          recordText: ''
        });
      });
    }

    evaluateCollectionMilestones(careerStore);
    return careerStore;
  }

  function syncFromGameState(state) {
    const st = state || (typeof gameState !== 'undefined' ? gameState : null);
    if (!st) return loadGlobalStore();
    const careerStore = extractCareerStoreFromState(st);
    const globalStore = loadGlobalStore();
    let changed = false;

    Object.keys(careerStore.trophies).forEach(tid => {
      const bucket = careerStore.trophies[tid];
      if (!bucket || !Array.isArray(bucket.records)) return;
      bucket.records.forEach(r => {
        if (addRecordToStore(globalStore, tid, r)) changed = true;
      });
    });

    Object.keys(careerStore.milestones).forEach(mid => {
      if (unlockMilestone(globalStore, mid, careerStore.milestones[mid])) changed = true;
    });

    const prevMilestones = Object.keys(globalStore.milestones || {}).length;
    evaluateCollectionMilestones(globalStore);
    if (Object.keys(globalStore.milestones || {}).length !== prevMilestones) changed = true;

    if (changed) saveGlobalStore(globalStore);
    return globalStore;
  }

  function getStoreForScope(scope = 'all') {
    const hasActiveCareer = Boolean(typeof gameState !== 'undefined' && gameState && gameState.hasStartedOnce);
    if (scope === 'career' && hasActiveCareer) {
      return extractCareerStoreFromState(gameState);
    }
    if (hasActiveCareer) {
      return syncFromGameState(gameState);
    }
    return loadGlobalStore();
  }

  function getCollectionSummary(scope = 'all') {
    const store = getStoreForScope(scope);
    let earnedCount = 0;
    let totalWins = 0;
    TROPHY_CATALOG.forEach(item => {
      const b = store.trophies && store.trophies[item.id];
      if (b && b.count > 0) {
        earnedCount += 1;
        totalWins += b.count;
      }
    });
    const milestoneCount = TROPHY_MILESTONES.filter(m => store.milestones && store.milestones[m.id]).length;
    const totalCount = TROPHY_CATALOG.length;
    const pct = totalCount > 0 ? Math.round((earnedCount / totalCount) * 100) : 0;
    return {
      earnedCount,
      totalCount,
      totalWins,
      milestoneCount,
      milestoneTotal: TROPHY_MILESTONES.length,
      pct
    };
  }

  function renderTrophyRoomHtml(options = {}) {
    const context = options.context || 'records'; // 'records' | 'menu'
    const hasActiveCareer = Boolean(typeof gameState !== 'undefined' && gameState && gameState.hasStartedOnce);
    const scope = (options.scope === 'career' && hasActiveCareer) ? 'career' : (options.scope === 'all' ? 'all' : uiState.scope);

    const store = getStoreForScope(scope);
    const summary = getCollectionSummary(scope);

    const scopeSwitchHtml = hasActiveCareer
      ? `
        <div class="tr-scope-switch" role="tablist" aria-label="表示範囲">
          <button type="button" class="tr-scope-btn ${scope === 'all' ? 'active' : ''}" data-tr-scope="all" role="tab" aria-selected="${scope === 'all' ? 'true' : 'false'}">全キャリア通算</button>
          <button type="button" class="tr-scope-btn ${scope === 'career' ? 'active' : ''}" data-tr-scope="career" role="tab" aria-selected="${scope === 'career' ? 'true' : 'false'}">このキャリア</button>
        </div>
      `
      : '';

    const visibleGroups = TROPHY_GROUPS;

    const shelvesHtml = visibleGroups.map(g => {
      const items = TROPHY_CATALOG.filter(item => item.group === g.id);
      const earnedInGroup = items.filter(item => store.trophies && store.trophies[item.id] && store.trophies[item.id].count > 0).length;

      // row 属性ごとに段を分割（例: ENG は上段3枠 + 下段4枠で各段ごとに木製棚板が付く）
      const rowKeys = [...new Set(items.map(it => it.row || 0))].sort((a, b) => a - b);
      const cabinetRowsHtml = rowKeys.map(rk => {
        const rowItems = items.filter(it => (it.row || 0) === rk);
        const colsCls = rowItems.length === 4 ? 'cols-4' : 'cols-3';

        const trophiesCellsHtml = rowItems.map(item => {
          const data = (store.trophies && store.trophies[item.id]) || null;
          const count = data ? (data.count || 0) : 0;
          const isEarned = count > 0;
          return `
            <button type="button" class="tr-alcove-slot ${isEarned ? 'is-earned' : 'is-locked'} tier-${item.tier}" data-tr-detail="${item.id}" data-tr-detail-scope="${scope}" aria-label="${escHtml(item.name)}">
              <span class="tr-downlight-bulb" aria-hidden="true"></span>
              <span class="tr-light-cone" aria-hidden="true"></span>
              ${isEarned ? `<span class="tr-win-count mono">×${count}</span>` : ''}
              <span class="tr-trophy-figure">
                <img class="tr-trophy-img" src="${item.img}" alt="${escHtml(item.name)}" width="112" height="112" decoding="async" />
              </span>
              <span class="tr-contact-shadow" aria-hidden="true"></span>
            </button>
          `;
        }).join('');

        const plaquesCellsHtml = rowItems.map(item => {
          const data = (store.trophies && store.trophies[item.id]) || null;
          const count = data ? (data.count || 0) : 0;
          const isEarned = count > 0;
          const latestRec = (data && Array.isArray(data.records) && data.records.length > 0)
            ? data.records[0]
            : null;
          const subText = isEarned && latestRec
            ? `${latestRec.seasonYear || ''}`.trim() || (latestRec.clubName || '')
            : '未獲得';
          return `
            <button type="button" class="tr-brass-plate ${isEarned ? 'is-earned' : 'is-locked'}" data-tr-detail="${item.id}" data-tr-detail-scope="${scope}" aria-label="${escHtml(item.name)}の詳細">
              <span class="tr-brass-code mono">${escHtml(item.code)}</span>
              <span class="tr-brass-sub mono">${escHtml(subText)}</span>
            </button>
          `;
        }).join('');

        return `
          <div class="tr-cabinet-tier ${g.id === 'continental' ? 'is-hero-tier' : ''}">
            <div class="tr-alcove-stage ${colsCls}">
              <div class="tr-glass-sheen" aria-hidden="true"></div>
              ${trophiesCellsHtml}
            </div>
            <div class="tr-wood-shelf-top" aria-hidden="true"></div>
            <div class="tr-wood-shelf-front ${colsCls}">
              ${plaquesCellsHtml}
            </div>
          </div>
        `;
      }).join('');

      return `
        <section class="tr-shelf-section">
          <div class="tr-shelf-head">
            <span class="tr-shelf-title">${escHtml(g.label)}</span>
            <span class="tr-shelf-count mono ${earnedInGroup === items.length ? 'accent-green' : ''}">${earnedInGroup} / ${items.length}</span>
          </div>
          <div class="tr-cabinet-frame">
            ${cabinetRowsHtml}
          </div>
        </section>
      `;
    }).join('');

    const milestonesHtml = TROPHY_MILESTONES.map(m => {
      const unlocked = store.milestones && store.milestones[m.id];
      return `
        <div class="tr-milestone-row ${unlocked ? 'is-unlocked' : 'is-locked'}">
          <div class="tr-milestone-main">
            <span class="tr-milestone-title">${escHtml(m.title)}</span>
            <span class="tr-milestone-desc">${escHtml(unlocked && unlocked.detail ? unlocked.detail : m.desc)}</span>
          </div>
          <span class="tr-milestone-status mono ${unlocked ? 'accent-green' : 'text-muted'}">${unlocked ? '達成' : '未達成'}</span>
        </div>
      `;
    }).join('');

    return `
      <div class="tr-room-root" data-tr-context="${escHtml(context)}">
        <div class="tr-summary-hero">
          <div class="tr-summary-top">
            <div class="tr-summary-nums">
              <span class="tr-summary-label">収集状況</span>
              <strong class="tr-summary-val mono">${summary.earnedCount} <span class="text-muted">/ ${summary.totalCount}</span></strong>
              <span class="tr-summary-sub mono">通算 <strong class="accent-gold">${summary.totalWins}冠</strong></span>
            </div>
            <span class="tr-summary-pct mono accent-green">${summary.pct}%</span>
          </div>
          <div class="tr-progress-track" role="progressbar" aria-valuenow="${summary.pct}" aria-valuemin="0" aria-valuemax="100">
            <div class="tr-progress-fill" style="width:${summary.pct}%;"></div>
          </div>
          ${scopeSwitchHtml}
        </div>

        <div class="tr-shelves-wrap">
          ${shelvesHtml}
        </div>

        <section class="tr-milestones-section">
          <div class="tr-shelf-head">
            <span class="tr-shelf-title">偉業プレート</span>
            <span class="tr-shelf-count mono ${summary.milestoneCount === summary.milestoneTotal ? 'accent-green' : ''}">${summary.milestoneCount} / ${summary.milestoneTotal}</span>
          </div>
          <div class="tr-milestone-list">${milestonesHtml}</div>
        </section>
      </div>
    `;
  }

  function openTrophyDetailModal(trophyId, scopeOverride) {
    const item = TROPHY_BY_ID[trophyId];
    const overlay = document.getElementById('trophy-detail-modal');
    const bodyEl = document.getElementById('trophy-detail-body');
    const titleEl = document.getElementById('trophy-detail-title');
    if (!item || !overlay || !bodyEl) return;

    const scope = scopeOverride || uiState.scope || 'all';
    const store = getStoreForScope(scope);
    const data = (store.trophies && store.trophies[item.id]) || null;
    const count = data ? (data.count || 0) : 0;
    const isEarned = count > 0;
    const records = (data && Array.isArray(data.records)) ? data.records : [];

    if (titleEl) titleEl.textContent = item.name;

    const historyHtml = records.length > 0
      ? records.map(r => {
          const metaParts = [r.gmName ? `GM ${r.gmName}` : '', r.managerName ? `監督 ${r.managerName}` : '', r.gmBg || ''].filter(Boolean);
          return `
            <div class="tr-detail-history-row">
              <div class="tr-detail-history-top">
                <strong class="tr-detail-club">${escHtml(r.clubName || '-')}</strong>
                <span class="mono accent-gold">${escHtml(r.seasonYear || `S${r.season || 1}`)}</span>
              </div>
              ${r.recordText ? `<div class="tr-detail-history-stat mono">${escHtml(r.recordText)}</div>` : ''}
              ${metaParts.length > 0 ? `<div class="tr-detail-history-meta">${escHtml(metaParts.join('　'))}</div>` : ''}
            </div>
          `;
        }).join('')
      : `<div class="tr-detail-empty">${escHtml(item.requirement)}</div>`;

    bodyEl.innerHTML = `
      <div class="tr-detail-stage ${isEarned ? 'is-earned' : 'is-locked'}">
        <span class="tr-downlight-bulb" aria-hidden="true"></span>
        <div class="tr-detail-spotlight" aria-hidden="true"></div>
        <img class="tr-detail-img" src="${item.img}" alt="${escHtml(item.name)}" width="190" height="190" decoding="async" />
        <div class="tr-detail-contact-shadow" aria-hidden="true"></div>
        <div class="tr-detail-shelf-top" aria-hidden="true"></div>
        <div class="tr-detail-shelf-front mono">
          <span class="tr-detail-brass-code">${escHtml(item.code)}</span>
          <strong class="${isEarned ? 'accent-gold' : 'text-muted'}">${isEarned ? `獲得 ${count}回` : '未獲得'}</strong>
        </div>
      </div>
      <div class="flat-section-label mono">${isEarned ? '獲得履歴' : '獲得条件'}</div>
      <div class="tr-detail-history-list">${historyHtml}</div>
    `;

    overlay.classList.remove('hidden');
    if (typeof setBodyModalLock === 'function') setBodyModalLock(true);
  }

  function closeTrophyDetailModal() {
    const overlay = document.getElementById('trophy-detail-modal');
    if (overlay) overlay.classList.add('hidden');
    const roomModal = document.getElementById('trophy-room-modal');
    const roomStillOpen = Boolean(roomModal && !roomModal.classList.contains('hidden'));
    if (!roomStillOpen && typeof setBodyModalLock === 'function') {
      setBodyModalLock(false);
    }
  }

  function renderTrophyRoomModalBody() {
    const bodyEl = document.getElementById('trophy-room-modal-body');
    if (!bodyEl) return;
    bodyEl.innerHTML = renderTrophyRoomHtml({
      scope: uiState.scope,
      context: 'menu'
    });
  }

  function openTrophyRoomModal(options = {}) {
    const overlay = document.getElementById('trophy-room-modal');
    if (!overlay) return;
    if (options.scope) uiState.scope = options.scope;
    else uiState.scope = 'all';
    uiState.modalOpen = true;
    renderTrophyRoomModalBody();
    overlay.classList.remove('hidden');
    if (typeof setBodyModalLock === 'function') setBodyModalLock(true);
  }

  function closeTrophyRoomModal() {
    const overlay = document.getElementById('trophy-room-modal');
    if (overlay) overlay.classList.add('hidden');
    uiState.modalOpen = false;
    closeTrophyDetailModal();
    if (typeof setBodyModalLock === 'function') setBodyModalLock(false);
  }

  function handleContainerClick(e, onRerender) {
    const scopeBtn = e.target.closest('[data-tr-scope]');
    if (scopeBtn) {
      uiState.scope = scopeBtn.dataset.trScope === 'career' ? 'career' : 'all';
      if (typeof onRerender === 'function') onRerender();
      return true;
    }
    const detailBtn = e.target.closest('[data-tr-detail]');
    if (detailBtn && detailBtn.dataset.trDetail) {
      openTrophyDetailModal(detailBtn.dataset.trDetail, detailBtn.dataset.trDetailScope || uiState.scope);
      return true;
    }
    return false;
  }

  function updateMainMenuTrophyBadge() {
    const subEl = document.getElementById('menu-trophy-meta');
    if (!subEl) return;
    const sum = getCollectionSummary('all');
    subEl.textContent = `${sum.earnedCount} / ${sum.totalCount} 獲得`;
  }

  function bindGlobalModalEvents() {
    const roomOverlay = document.getElementById('trophy-room-modal');
    const roomBody = document.getElementById('trophy-room-modal-body');
    const roomClose = document.getElementById('btn-close-trophy-room-modal');
    if (roomClose && !roomClose._trBound) {
      roomClose._trBound = true;
      roomClose.addEventListener('click', closeTrophyRoomModal);
    }
    if (roomOverlay && !roomOverlay._trBound) {
      roomOverlay._trBound = true;
      roomOverlay.addEventListener('click', (e) => {
        if (e.target === roomOverlay) closeTrophyRoomModal();
      });
    }
    if (roomBody && !roomBody._trBound) {
      roomBody._trBound = true;
      roomBody.addEventListener('click', (e) => {
        handleContainerClick(e, renderTrophyRoomModalBody);
      });
    }

    const detailOverlay = document.getElementById('trophy-detail-modal');
    const detailClose = document.getElementById('btn-close-trophy-detail-modal');
    if (detailClose && !detailClose._trBound) {
      detailClose._trBound = true;
      detailClose.addEventListener('click', closeTrophyDetailModal);
    }
    if (detailOverlay && !detailOverlay._trBound) {
      detailOverlay._trBound = true;
      detailOverlay.addEventListener('click', (e) => {
        if (e.target === detailOverlay) closeTrophyDetailModal();
      });
    }

    const menuBtn = document.getElementById('btn-menu-trophy-room');
    if (menuBtn && !menuBtn._trBound) {
      menuBtn._trBound = true;
      menuBtn.addEventListener('click', () => {
        openTrophyRoomModal({ scope: 'all' });
      });
    }
    updateMainMenuTrophyBadge();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', bindGlobalModalEvents);
    } else {
      bindGlobalModalEvents();
    }
  }

  global.TrophyRoom = {
    TROPHY_GROUPS,
    TROPHY_CATALOG,
    TROPHY_MILESTONES,
    resolveTrophyIdFromTitle,
    resolveTrophyIdFromCompKey,
    getTrophyImageForTitle,
    getTrophyImageForDivision,
    loadGlobalStore,
    saveGlobalStore,
    syncFromGameState,
    getStoreForScope,
    getCollectionSummary,
    renderTrophyRoomHtml,
    openTrophyRoomModal,
    closeTrophyRoomModal,
    openTrophyDetailModal,
    closeTrophyDetailModal,
    handleContainerClick,
    updateMainMenuTrophyBadge,
    bindGlobalModalEvents
  };
})(typeof window !== 'undefined' ? window : globalThis);
