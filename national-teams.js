/**
 * 全52か国の代表チーム区分・代表23人選出・国際大会抽選モジュール
 * ブラウザ（グローバル関数）および Node.js（module.exports）の両方で利用可能
 */
(function (root) {
  'use strict';

  // data.js の NATIONAL_TEAM_STRENGTHS（全52か国）を5地域に完全分類
  const NATIONAL_TEAM_REGIONS = {
    // EUROPE (33)
    England: 'EUROPE',
    France: 'EUROPE',
    Spain: 'EUROPE',
    Germany: 'EUROPE',
    Portugal: 'EUROPE',
    Italy: 'EUROPE',
    Netherlands: 'EUROPE',
    Belgium: 'EUROPE',
    Croatia: 'EUROPE',
    Denmark: 'EUROPE',
    Scotland: 'EUROPE',
    Wales: 'EUROPE',
    Ireland: 'EUROPE',
    Austria: 'EUROPE',
    Switzerland: 'EUROPE',
    Norway: 'EUROPE',
    Sweden: 'EUROPE',
    Turkey: 'EUROPE',
    Greece: 'EUROPE',
    Ukraine: 'EUROPE',
    Poland: 'EUROPE',
    Czechia: 'EUROPE',
    Serbia: 'EUROPE',
    Hungary: 'EUROPE',
    Romania: 'EUROPE',
    Bulgaria: 'EUROPE',
    Slovakia: 'EUROPE',
    Slovenia: 'EUROPE',
    Cyprus: 'EUROPE',
    Azerbaijan: 'EUROPE',
    Israel: 'EUROPE',
    Iceland: 'EUROPE',
    Finland: 'EUROPE',

    // SOUTH_AMERICA (6)
    Brazil: 'SOUTH_AMERICA',
    Argentina: 'SOUTH_AMERICA',
    Uruguay: 'SOUTH_AMERICA',
    Colombia: 'SOUTH_AMERICA',
    Ecuador: 'SOUTH_AMERICA',
    Chile: 'SOUTH_AMERICA',

    // NORTH_AMERICA (3)
    USA: 'NORTH_AMERICA',
    Mexico: 'NORTH_AMERICA',
    Canada: 'NORTH_AMERICA',

    // AFRICA (7)
    Nigeria: 'AFRICA',
    Senegal: 'AFRICA',
    Morocco: 'AFRICA',
    IvoryCoast: 'AFRICA',
    Ghana: 'AFRICA',
    Egypt: 'AFRICA',
    Cameroon: 'AFRICA',

    // ASIA_OCEANIA (3)
    Japan: 'ASIA_OCEANIA',
    SouthKorea: 'ASIA_OCEANIA',
    Australia: 'ASIA_OCEANIA'
  };

  const COUNTRY_NAME_JA = {
    England: 'イングランド',
    France: 'フランス',
    Spain: 'スペイン',
    Germany: 'ドイツ',
    Portugal: 'ポルトガル',
    Italy: 'イタリア',
    Netherlands: 'オランダ',
    Belgium: 'ベルギー',
    Croatia: 'クロアチア',
    Denmark: 'デンマーク',
    Scotland: 'スコットランド',
    Wales: 'ウェールズ',
    Ireland: 'アイルランド',
    Austria: 'オーストリア',
    Switzerland: 'スイス',
    Norway: 'ノルウェー',
    Sweden: 'スウェーデン',
    Turkey: 'トルコ',
    Greece: 'ギリシャ',
    Ukraine: 'ウクライナ',
    Poland: 'ポーランド',
    Czechia: 'チェコ',
    Serbia: 'セルビア',
    Hungary: 'ハンガリー',
    Romania: 'ルーマニア',
    Bulgaria: 'ブルガリア',
    Slovakia: 'スロバキア',
    Slovenia: 'スロベニア',
    Cyprus: 'キプロス',
    Azerbaijan: 'アゼルバイジャン',
    Israel: 'イスラエル',
    Iceland: 'アイスランド',
    Finland: 'フィンランド',
    Brazil: 'ブラジル',
    Argentina: 'アルゼンチン',
    Uruguay: 'ウルグアイ',
    Colombia: 'コロンビア',
    Ecuador: 'エクアドル',
    Chile: 'チリ',
    USA: 'アメリカ',
    Mexico: 'メキシコ',
    Canada: 'カナダ',
    Nigeria: 'ナイジェリア',
    Senegal: 'セネガル',
    Morocco: 'モロッコ',
    IvoryCoast: 'コートジボワール',
    Ghana: 'ガーナ',
    Egypt: 'エジプト',
    Cameroon: 'カメルーン',
    Japan: '日本',
    SouthKorea: '韓国',
    Australia: 'オーストラリア'
  };

  function getCountryNameJa(country) {
    return COUNTRY_NAME_JA[country] || String(country || '');
  }

  function getPlayerPositionGroup(player) {
    const pos = String(
      (player && (player.position || (Array.isArray(player.mainPositions) && player.mainPositions[0]))) || 'CM'
    ).toUpperCase();
    if (pos === 'GK') return 'GK';
    if (['CB', 'LB', 'RB', 'LWB', 'RWB', 'SB', 'DF'].includes(pos)) return 'DF';
    if (['DM', 'CM', 'LM', 'RM', 'SM', 'AM', 'MF'].includes(pos)) return 'MF';
    if (['LW', 'RW', 'WG', 'CF', 'ST', 'FW'].includes(pos)) return 'FW';
    return 'MF';
  }

  /**
   * 決定的シード付きPRNG（FNV-1a ハッシュ + Mulberry32）
   */
  function hashStringSeed(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function createSeededRng(seedStr) {
    let a = hashStringSeed(seedStr) || 1;
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * 指定国の代表チーム23人をポジション別上位から選出
   * @param {string} country 国籍キー（例: 'Japan', 'England'）
   * @param {Array} clubs 管理対象クラブ一覧
   * @param {Function} getOvrFn 選手OVR取得関数
   * @returns {Array<{player: Object, club: Object, ovr: number, posGroup: string}>}
   */
  function selectNationalSquad(country, clubs, getOvrFn) {
    const ovrFn = typeof getOvrFn === 'function'
      ? getOvrFn
      : (p => (typeof p.ovr === 'number' ? p.ovr : 70));
    const pool = [];
    const seenIds = new Set();

    for (const club of (clubs || [])) {
      if (!club || !Array.isArray(club.players)) continue;
      for (const p of club.players) {
        if (!p || p.isRetired) continue;
        if (p.nationality !== country) continue;
        if ((p.injuryDays || 0) > 0 || (p.injuryWeeks || 0) > 0) continue;
        const uid = p.id || `${club.id}_${p.name}_${pool.length}`;
        if (seenIds.has(uid)) continue;
        seenIds.add(uid);
        pool.push({
          player: p,
          club,
          ovr: ovrFn(p),
          posGroup: getPlayerPositionGroup(p),
          uid
        });
      }
    }

    pool.sort((a, b) => b.ovr - a.ovr);

    const quotas = { GK: 3, DF: 8, MF: 7, FW: 5 };
    const picked = [];
    const pickedUids = new Set();

    for (const group of ['GK', 'DF', 'MF', 'FW']) {
      const groupList = pool.filter(item => item.posGroup === group);
      const limit = quotas[group];
      for (let i = 0; i < groupList.length && i < limit; i++) {
        picked.push(groupList[i]);
        pickedUids.add(groupList[i].uid);
      }
    }

    // ポジション枠に空きがあれば同国籍の他ポジション上位から23人まで補充
    if (picked.length < 23) {
      for (const item of pool) {
        if (picked.length >= 23) break;
        if (!pickedUids.has(item.uid)) {
          picked.push(item);
          pickedUids.add(item.uid);
        }
      }
    }

    return picked;
  }

  /**
   * 複数国の代表メンバーを一括選出
   */
  function selectAllNationalSquads(countries, clubs, getOvrFn) {
    const result = {};
    for (const country of (countries || [])) {
      result[country] = selectNationalSquad(country, clubs, getOvrFn);
    }
    return result;
  }

  /**
   * 国際大会の出場国一覧を取得
   */
  function getTournamentParticipants(tournamentDef, strengthsMap) {
    const strengths = strengthsMap || (typeof NATIONAL_TEAM_STRENGTHS !== 'undefined' ? NATIONAL_TEAM_STRENGTHS : {});
    const allCountries = Object.keys(strengths);
    const regions = (tournamentDef && tournamentDef.regions) || ['ALL'];

    let filtered;
    if (regions.includes('ALL')) {
      filtered = [...allCountries];
    } else {
      filtered = allCountries.filter(c => regions.includes(NATIONAL_TEAM_REGIONS[c]));
    }

    filtered.sort((a, b) => (strengths[b] || 70) - (strengths[a] || 70));
    if (tournamentDef && typeof tournamentDef.maxTeams === 'number' && tournamentDef.maxTeams > 0) {
      return filtered.slice(0, tournamentDef.maxTeams);
    }
    return filtered;
  }

  /**
   * 実戦なしで戦力値から重みづけ抽選して上位4か国（1〜4位）を決定
   * シード固定（calYear + tournamentCode）によりセーブ・ロード不変
   */
  function drawTournamentPodium(tournamentCode, calYear, participants, strengthsMap, options = {}) {
    const strengths = strengthsMap || (typeof NATIONAL_TEAM_STRENGTHS !== 'undefined' ? NATIONAL_TEAM_STRENGTHS : {});
    const list = Array.isArray(participants) ? [...participants] : [];
    const k = typeof options.temperature === 'number' && options.temperature > 0 ? options.temperature : 3.5;

    if (list.length === 0) {
      return { year: calYear, code: tournamentCode, podium: [], winner: null, runnerUp: null };
    }

    const mean = list.reduce((sum, c) => sum + (strengths[c] || 75), 0) / list.length;
    const rng = createSeededRng(`${calYear}:${tournamentCode}${options.salt ? ':' + options.salt : ''}`);

    const remaining = list.map(c => ({
      country: c,
      strength: strengths[c] || 75,
      weight: Math.exp(((strengths[c] || 75) - mean) / k)
    }));

    const podium = [];
    const podiumCount = Math.min(4, remaining.length);

    for (let pos = 0; pos < podiumCount; pos++) {
      let totalWeight = 0;
      for (const item of remaining) totalWeight += item.weight;
      let r = rng() * totalWeight;
      let pickedIdx = remaining.length - 1;
      for (let i = 0; i < remaining.length; i++) {
        r -= remaining[i].weight;
        if (r <= 0) {
          pickedIdx = i;
          break;
        }
      }
      const chosen = remaining.splice(pickedIdx, 1)[0];
      podium.push(chosen.country);
    }

    return {
      year: calYear,
      code: tournamentCode,
      podium,
      winner: podium[0] || null,
      runnerUp: podium[1] || null
    };
  }

  const exported = {
    NATIONAL_TEAM_REGIONS,
    COUNTRY_NAME_JA,
    getCountryNameJa,
    getPlayerPositionGroup,
    selectNationalSquad,
    selectAllNationalSquads,
    getTournamentParticipants,
    drawTournamentPodium
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  }
  if (root) {
    for (const key of Object.keys(exported)) {
      root[key] = exported[key];
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
