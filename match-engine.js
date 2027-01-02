'use strict';

/**
 * match-engine.js - 試合計算エンジン・採点・大会別スタッツ集計・2Dライブマッチ演出・試合前後モーダル
 */

/**
 * 実データ統計モデル（MATCH_PATTERN_MODEL）用ヘルパー群
 */
function sampleMinuteFrom5MinBins(bins, minBound = 2, maxBound = 89) {
  if (!Array.isArray(bins) || bins.length !== 18) {
    return randInt(minBound, maxBound);
  }
  const weighted = [];
  let total = 0;
  for (let b = 0; b < 18; b++) {
    const start = b * 5 + 1;
    const end = Math.min(90, (b + 1) * 5);
    const lo = Math.max(minBound, start);
    const hi = Math.min(maxBound, end);
    if (lo > hi) continue;
    const w = Math.max(0.0001, Number(bins[b]) || 0.01);
    weighted.push({ lo, hi, w });
    total += w;
  }
  if (weighted.length === 0 || total <= 0) return randInt(minBound, maxBound);
  let r = Math.random() * total;
  for (const item of weighted) {
    r -= item.w;
    if (r <= 0) return randInt(item.lo, item.hi);
  }
  const last = weighted[weighted.length - 1];
  return randInt(last.lo, last.hi);
}

const GOAL_TYPE_META = {
  openPlay: { tag: '', phrases: ['華麗な崩しからネットを揺らす！', 'エリア内の冷静なシュートが突き刺さる！', '連携からフリーで受け流し込んだ！'] },
  counter: { tag: '', phrases: ['電光石火のカウンターから沈めた！', '高速カウンターでGKとの1対1を制した！'] },
  crossHeader: { tag: '', phrases: ['サイドからのクロスに打点の高いヘディング！', 'ファーサイドへ合わせた強烈なヘッドが炸裂！'] },
  longShot: { tag: '', phrases: ['エリア外から強烈なミドルシュートが突き刺さる！', '圧巻のロングシュートがゴール隅へ吸い込まれた！'] },
  corner: { tag: '', phrases: ['コーナーキックの混戦から豪快に押し込んだ！', 'CKにニアで合わせてネットを揺らす！'] },
  freeKick: { tag: 'FK', phrases: ['直接フリーキックが壁を越えてゴールへ！', '芸術的な直接FKを沈めた！'] },
  penalty: { tag: 'PK', phrases: ['ペナルティキックを冷静に右隅へ沈めた！', 'GKの逆を突くPKで追加点！'] },
  rebound: { tag: '', phrases: ['GKが弾いたこぼれ球に素早く詰めた！', '混戦のセカンドボールを押し込んだ！'] }
};

function resolveClubPkKicker(club, activePool = []) {
  const pool = Array.isArray(activePool) ? activePool.filter(Boolean) : [];
  if (pool.length === 0) return null;
  const designatedId = club && club.roles && club.roles.pkKickerId ? String(club.roles.pkKickerId) : null;
  if (designatedId) {
    const hit = pool.find(p => p && p.id != null && String(p.id) === designatedId && (p.assignedPos || p.pos) !== 'GK');
    if (hit) return hit;
  }
  const nonGk = pool.filter(p => (p.assignedPos || p.primaryPosition || p.pos) !== 'GK');
  const cands = nonGk.length > 0 ? nonGk : pool;
  const posScore = (pos) => {
    if (pos === 'CF' || pos === 'ST' || pos === 'SS') return 26;
    if (pos === 'AM' || pos === 'CAM') return 20;
    if (pos === 'LW' || pos === 'RW' || pos === 'WG') return 18;
    if (pos === 'LM' || pos === 'RM' || pos === 'CM') return 10;
    if (pos === 'DM' || pos === 'CDM') return 2;
    return -24; // DF/CB/SBは優先度を下げる
  };
  const scoreOf = (p) => {
    const pos = p.assignedPos || p.primaryPosition || p.pos || 'CM';
    const ovr = typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(p) : (p.ovr || 65);
    const attrs = typeof getPlayerFiveAttributes === 'function' ? getPlayerFiveAttributes(p) : null;
    const fin = attrs ? attrs.finishing : ovr;
    return posScore(pos) + fin * 0.6 + ovr * 0.4;
  };
  return cands.slice().sort((a, b) => scoreOf(b) - scoreOf(a))[0] || cands[0];
}

function buildSimPitchTeamPayload(club, calibratedOvr, tactic, startersList, options = {}) {
  const formKey = (club && club.formation && typeof FORMATIONS !== 'undefined' && FORMATIONS[club.formation])
    ? club.formation
    : '4-3-3';
  const formDef = (typeof FORMATIONS !== 'undefined' && FORMATIONS[formKey]) ? FORMATIONS[formKey] : null;
  const slots = (formDef && Array.isArray(formDef.slots) && formDef.slots.length === 11) ? formDef.slots : null;
  const starters = Array.isArray(startersList) && startersList.length >= 11
    ? startersList.slice(0, 11)
    : (club ? ensureClubStartersForMatch(club) : []);
  const rawOvrs = starters.map(p => (p && typeof getPlayerOverallRating === 'function') ? getPlayerOverallRating(p) : ((p && p.ovr) || calibratedOvr));
  const avgRawOvr = rawOvrs.length > 0 ? (rawOvrs.reduce((s, v) => s + v, 0) / rawOvrs.length) : calibratedOvr;
  const captainId = (club && club.roles && club.roles.captainId) ? String(club.roles.captainId) : null;
  const isBigMatch = Boolean(options && options.isBigMatch);
  const teamCalibShift = clamp((calibratedOvr - avgRawOvr) * 0.45, -7, 7);

  const cbSlotCount = slots ? slots.filter(s => s && s.pos === 'CB').length : 2;
  const players = starters.map((p, idx) => {
    const slot = slots ? slots[idx] : null;
    const role = (slot && slot.pos) || (p && (p.assignedPos || p.primaryPosition || p.pos)) || (idx === 0 ? 'GK' : 'CM');
    const isGk = role === 'GK' || idx === 0;
    const baseX = slot
      ? (isGk ? 0.04 : clamp(0.10 + ((86 - slot.y) / 76) * 0.64, 0.14, 0.76))
      : undefined;
    let baseY = slot
      ? clamp(slot.x / 100, 0.12, 0.88)
      : undefined;
    if (baseY != null && role === 'CB') {
      // 戦術UI上の広い配置(3バック17%/83%等)を試合ピッチ上の現実的なCB幅へ補正（3バック=31.5%/50%/68.5%、4バック=36%/64%）
      const cbWidthScale = cbSlotCount >= 3 ? 0.56 : 0.80;
      baseY = clamp(0.50 + (baseY - 0.50) * cbWidthScale, 0.28, 0.72);
    }
    const diff = clamp((rawOvrs[idx] - avgRawOvr) * 0.45, -6, 6);
    const effOvr = clamp(Math.round(calibratedOvr + diff), 48, 99);
    const isCaptain = Boolean(captainId && p && p.id != null && String(p.id) === captainId);
    const effData = (p && typeof getMatchEffectiveAttributes === 'function')
      ? getMatchEffectiveAttributes(p, { slot: role, tactic, isCaptain, isBigMatch })
      : null;
    const rawEffAttrs = effData ? effData.effAttrs : (p && typeof getPlayerFiveAttributes === 'function' ? getPlayerFiveAttributes(p) : null);
    const attrs = rawEffAttrs ? {
      finishing: clamp(Math.round(rawEffAttrs.finishing + teamCalibShift), 30, 99),
      dribbling: clamp(Math.round(rawEffAttrs.dribbling + teamCalibShift), 30, 99),
      passing:   clamp(Math.round(rawEffAttrs.passing   + teamCalibShift), 30, 99),
      pace:      clamp(Math.round(rawEffAttrs.pace      + teamCalibShift), 30, 99),
      defending: clamp(Math.round(rawEffAttrs.defending + teamCalibShift), 30, 99),
      stamina:   clamp(Math.round(rawEffAttrs.stamina), 30, 99)
    } : { finishing: effOvr, dribbling: effOvr, passing: effOvr, pace: effOvr, defending: effOvr, stamina: effOvr };
    const rawName = p && p.name ? String(p.name).trim() : '';
    const shortName = rawName.includes('・') ? rawName.split('・').pop() : (rawName.includes(' ') ? rawName.split(' ').pop() : rawName);
    return {
      id: (p && p.id != null) ? p.id : `${(club && club.id) || 'team'}_${idx}`,
      name: shortName || `P${idx + 1}`,
      role,
      ovr: effOvr,
      attrs,
      traits: (p && Array.isArray(p.traits)) ? p.traits.slice() : [],
      preferredFoot: (p && p.preferredFoot) ? p.preferredFoot : 'Right',
      skillMods: effData ? effData.matchMods : null,
      baseX,
      baseY
    };
  });

  return {
    ovr: calibratedOvr,
    tactic,
    players,
    pkKickerId: (club && club.roles && club.roles.pkKickerId) ? club.roles.pkKickerId : null,
    setPieceKickerId: (club && club.roles && club.roles.setPieceKickerId) ? club.roles.setPieceKickerId : null
  };
}

function pickWeightedGoalType(tactic = 'balanced', scorer = null, options = {}) {
  const opts = options || {};
  const simShotKind = opts.simShotKind || null;
  if (simShotKind) {
    const mappedKey = simShotKind === 'pk' ? 'penalty'
      : (simShotKind === 'fk' ? 'freeKick'
        : (simShotKind === 'header' ? 'crossHeader'
          : (simShotKind === 'long' ? 'longShot'
            : (simShotKind === 'rebound' ? 'rebound'
              : ((simShotKind === 'breakaway' || simShotKind === 'chip') ? 'counter' : 'openPlay')))));
    const mappedMeta = GOAL_TYPE_META[mappedKey] || GOAL_TYPE_META.openPlay;
    const avgXgMap = { penalty: 0.76, freeKick: 0.08, crossHeader: 0.14, longShot: 0.06, rebound: 0.28, counter: 0.24, openPlay: 0.18 };
    const baseXg = avgXgMap[mappedKey] || 0.18;
    return {
      goalType: mappedKey,
      goalTag: mappedMeta.tag,
      goalPhrase: mappedMeta.phrases[randInt(0, mappedMeta.phrases.length - 1)],
      goalXg: mappedKey === 'penalty' ? 0.76 : Number(clamp(baseXg * (0.85 + Math.random() * 0.3), 0.04, 0.85).toFixed(2)),
      noAssist: mappedKey === 'penalty' || mappedKey === 'freeKick'
    };
  }
  const mModel = (typeof MATCH_PATTERN_MODEL !== 'undefined' && MATCH_PATTERN_MODEL) ? MATCH_PATTERN_MODEL : null;
  const baseTypes = (mModel && mModel.goalTypes) ? mModel.goalTypes : {
    openPlay: { share: 0.42, avgXg: 0.18 },
    counter: { share: 0.12, avgXg: 0.22 },
    crossHeader: { share: 0.14, avgXg: 0.14 },
    longShot: { share: 0.08, avgXg: 0.05 },
    corner: { share: 0.09, avgXg: 0.12 },
    freeKick: { share: 0.03, avgXg: 0.07 },
    penalty: { share: 0.07, avgXg: 0.76 },
    rebound: { share: 0.05, avgXg: 0.28 }
  };
  const normTac = typeof normalizeTacticKey === 'function' ? normalizeTacticKey(tactic) : (tactic || 'balanced');
  const tacMults = (mModel && mModel.tacticGoalTypeMult && mModel.tacticGoalTypeMult[normTac])
    ? mModel.tacticGoalTypeMult[normTac]
    : {};
  const height = (scorer && typeof scorer.height === 'number') ? scorer.height : 180;
  const pos = (scorer && (scorer.assignedPos || scorer.primaryPosition || scorer.pos)) || 'CF';

  const entries = [];
  let total = 0;
  for (const [key, info] of Object.entries(baseTypes)) {
    if (opts.excludePenalty && key === 'penalty') continue;
    let w = Math.max(0.005, Number(info.share) || 0.05) * (Number(tacMults[key]) || 1.0);
    const scorerTraits = (scorer && Array.isArray(scorer.traits)) ? scorer.traits : [];
    if ((key === 'crossHeader' || key === 'corner') && height >= 186) w *= 1.38;
    if ((key === 'crossHeader' || key === 'corner') && pos === 'CB') w *= 2.4;
    if ((key === 'crossHeader' || key === 'corner') && scorerTraits.includes('空中戦の覇者')) w *= 1.35;
    if (key === 'longShot' && (pos === 'CM' || pos === 'AM' || pos === 'DM')) w *= 1.45;
    if (key === 'longShot' && scorerTraits.includes('ミドルシューター')) w *= 1.65;
    if (key === 'freeKick' && scorerTraits.includes('高精度キッカー')) w *= 1.55;
    if (key === 'counter' && (scorerTraits.includes('ラインブレイカー') || scorerTraits.includes('スピードスター'))) w *= 1.32;
    if ((key === 'rebound' || key === 'crossHeader') && (scorerTraits.includes('ワンタッチシュート') || scorerTraits.includes('アクロバティックシュート'))) w *= 1.25;
    if (key === 'penalty' && (scorerTraits.includes('PKキッカー') || scorerTraits.includes('マリーシア'))) w *= 1.28;
    entries.push({ key, w, avgXg: Number(info.avgXg) || 0.16 });
    total += w;
  }
  let r = Math.random() * total;
  let chosen = entries[0];
  for (const e of entries) {
    r -= e.w;
    if (r <= 0) { chosen = e; break; }
  }
  const meta = GOAL_TYPE_META[chosen.key] || GOAL_TYPE_META.openPlay;
  const phrase = meta.phrases[randInt(0, meta.phrases.length - 1)];
  return {
    goalType: chosen.key,
    goalTag: meta.tag,
    goalPhrase: phrase,
    goalXg: Number(clamp(chosen.avgXg * (0.85 + Math.random() * 0.3), 0.04, 0.85).toFixed(2)),
    noAssist: chosen.key === 'penalty' || chosen.key === 'freeKick'
  };
}

function pickWeightedCardPlayer(pool) {
  if (!Array.isArray(pool) || pool.length === 0) return null;
  const mModel = (typeof MATCH_PATTERN_MODEL !== 'undefined' && MATCH_PATTERN_MODEL) ? MATCH_PATTERN_MODEL : null;
  const posW = (mModel && mModel.posCardWeights) ? mModel.posCardWeights : null;
  if (!posW) return pool[randInt(0, pool.length - 1)];

  const mapToCardPos = (p) => {
    const raw = (p && (p.assignedPos || p.primaryPosition || p.pos)) || 'CM';
    if (raw === 'GK') return 'GK';
    if (raw === 'CB') return 'CB';
    if (raw === 'LB' || raw === 'RB' || raw === 'LWB' || raw === 'RWB' || raw === 'SB') return 'SB';
    if (raw === 'DM' || raw === 'CDM') return 'DM';
    if (raw === 'AM' || raw === 'CAM') return 'AM';
    if (raw === 'LW' || raw === 'RW' || raw === 'LM' || raw === 'RM' || raw === 'WG') return 'WG';
    if (raw === 'CF' || raw === 'ST') return 'CF';
    return 'CM';
  };

  let total = 0;
  const weights = pool.map(p => {
    const k = mapToCardPos(p);
    const pTraits = (p && Array.isArray(p.traits)) ? p.traits : [];
    const riskMult = pTraits.includes('スライディングタックル') ? 0.85 : 1.0;
    const w = Math.max(0.02, (Number(posW[k]) || 0.12) * riskMult);
    total += w;
    return w;
  });
  let r = Math.random() * total;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

function getMatchDivisionProfile(homeClub) {
  const mModel = (typeof MATCH_PATTERN_MODEL !== 'undefined' && MATCH_PATTERN_MODEL) ? MATCH_PATTERN_MODEL : null;
  if (!mModel || !mModel.divisionProfiles) return null;
  const divKey = (homeClub && typeof getClubDivision === 'function')
    ? getClubDivision(homeClub)
    : ((homeClub && homeClub.division) || 'd1');
  return mModel.divisionProfiles[divKey] || mModel.divisionProfiles.d1 || null;
}

/**
 * クイック試合・カップ戦用のシュート数＆枠内シュート数を整合性保証付きで算出（必ず スコア <= 枠内 <= 総シュート）
 */
function buildQuickMatchShotStats(homeScore, awayScore, simRes = null) {
  const rawHShots = (simRes && typeof simRes.homeShots === 'number')
    ? simRes.homeShots
    : (homeScore * 3 + Math.floor(Math.random() * 5 + 3));
  const rawAShots = (simRes && typeof simRes.awayShots === 'number')
    ? simRes.awayShots
    : (awayScore * 3 + Math.floor(Math.random() * 5 + 3));

  const homeShots = Math.max(homeScore, rawHShots);
  const awayShots = Math.max(awayScore, rawAShots);

  const rawHOnTarget = (simRes && typeof simRes.homeOnTarget === 'number')
    ? simRes.homeOnTarget
    : Math.round(homeShots * 0.45);
  const rawAOnTarget = (simRes && typeof simRes.awayOnTarget === 'number')
    ? simRes.awayOnTarget
    : Math.round(awayShots * 0.45);

  const homeOnTarget = Math.max(homeScore, Math.min(homeShots, rawHOnTarget));
  const awayOnTarget = Math.max(awayScore, Math.min(awayShots, rawAOnTarget));

  return { homeShots, awayShots, homeOnTarget, awayOnTarget };
}

/**
 * 決定論的疑似乱数（履歴再表示時のスタッツ数値ブレ防止用）
 */
function _createStatsDetRng(seedStr) {
  let h = 2166136261 >>> 0;
  const s = String(seedStr || 'match_stats');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  let state = (h % 2147483647) || 1337;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

/**
 * SimPitchEngineの高密度シュート・枠内シュート数を実試合レンジへ正規化（スコア <= 枠内 <= 総シュート）
 */
function normalizePitchShots(rawShots, rawOnT, score) {
  const safeScore = Math.max(0, Number(score) || 0);
  const safeRaw = Math.max(safeScore, Number(rawShots) || 0);
  const normShots = safeRaw > 16 ? Math.min(26, 16 + Math.round((safeRaw - 16) * 0.22)) : safeRaw;
  const shots = Math.max(safeScore, Math.round(normShots));
  const rawRatio = safeRaw > 0 ? clamp((Number(rawOnT) || 0) / safeRaw, 0.25, 0.48) : 0.36;
  const onTarget = Math.max(safeScore, Math.min(shots, Math.round(shots * rawRatio)));
  return { shots, onTarget };
}

/**
 * 試合詳細チームスタッツ19項目を整合性保証付きで算出・補完する共通関数
 * - 2Dライブ試合（simResult）の実測値、既存確定値（existing）、戦術・スコア・カードイベントを統合
 * - 厳密整合: 支配率合計100 / 得点 <= 枠内 <= 総シュート / GKセーブ = 相手枠内 - 失点 / ブロック <= 相手枠外 / ファウル >= カード数
 */
function buildDetailedMatchTeamStats(params = {}) {
  const existing = params.existing || {};
  const homeClub = params.homeClub || null;
  const awayClub = params.awayClub || null;
  const homeScore = Math.max(0, Number(params.homeScore != null ? params.homeScore : (existing.homeScore || 0)) || 0);
  const awayScore = Math.max(0, Number(params.awayScore != null ? params.awayScore : (existing.awayScore || 0)) || 0);
  const simResult = params.simResult || existing._simResult || null;
  const apHome = (simResult && simResult.attackPatterns && simResult.attackPatterns.home) || null;
  const apAway = (simResult && simResult.attackPatterns && simResult.attackPatterns.away) || null;

  const hTac = typeof normalizeTacticKey === 'function'
    ? normalizeTacticKey(params.homeTactic || existing.homeTactic || (homeClub && homeClub.tactic))
    : ((homeClub && homeClub.tactic) || 'possession');
  const aTac = typeof normalizeTacticKey === 'function'
    ? normalizeTacticKey(params.awayTactic || existing.awayTactic || (awayClub && awayClub.tactic))
    : ((awayClub && awayClub.tactic) || 'possession');

  const seedKey = [
    (homeClub && (homeClub.id || homeClub.name)) || 'H',
    (awayClub && (awayClub.id || awayClub.name)) || 'A',
    params.week != null ? params.week : (existing.week || 0),
    params.compKey || existing.compKey || 'league',
    homeScore,
    awayScore,
    params.homeShots != null ? params.homeShots : (existing.homeShots || 0),
    params.awayShots != null ? params.awayShots : (existing.awayShots || 0)
  ].join('|');
  const rng = _createStatsDetRng(seedKey);
  const detInt = (lo, hi) => lo + Math.floor(rng() * (Math.max(0, hi - lo) + 1));

  // 1. ポゼッション率（戦力差・中盤パス力・戦術相性の統計モデル主体＋物理シム補助のハイブリッド）
  const modelPossRes = (typeof computeModelHomePossession === 'function' && homeClub && awayClub)
    ? computeModelHomePossession(homeClub, awayClub, { homeTactic: hTac, awayTactic: aTac, jitter: detInt(-2, 2) })
    : null;
  let rawHomePoss;
  if (typeof params.homePossession === 'number' && !Number.isNaN(params.homePossession)) {
    rawHomePoss = params.homePossession;
  } else if (typeof existing.homePossession === 'number' && !Number.isNaN(existing.homePossession)) {
    rawHomePoss = existing.homePossession;
  } else if (simResult && typeof simResult.homePossession === 'number' && !Number.isNaN(simResult.homePossession)) {
    rawHomePoss = modelPossRes
      ? (modelPossRes.homePossession * 0.72 + simResult.homePossession * 0.28)
      : simResult.homePossession;
  } else {
    rawHomePoss = modelPossRes ? modelPossRes.homePossession : 50;
  }
  const homePossession = clamp(Math.round(rawHomePoss), 24, 76);
  const awayPossession = 100 - homePossession;

  // 2. 総シュート数・枠内シュート数（戦力差・支配率を反映したモデル値と物理シム値のハイブリッド）
  const divProf = typeof getMatchDivisionProfile === 'function' ? getMatchDivisionProfile(homeClub) : null;
  const sotRatio = (divProf && typeof divProf.onTargetRatio === 'number') ? divProf.onTargetRatio : 0.37;
  const hasSimHShots = Boolean(simResult && typeof simResult.homeShots === 'number' && !Number.isNaN(simResult.homeShots));
  const hasSimAShots = Boolean(simResult && typeof simResult.awayShots === 'number' && !Number.isNaN(simResult.awayShots));
  const simHNorm = hasSimHShots ? normalizePitchShots(simResult.homeShots, simResult.homeOnTarget, homeScore) : null;
  const simANorm = hasSimAShots ? normalizePitchShots(simResult.awayShots, simResult.awayOnTarget, awayScore) : null;
  const estModelShotsForSide = (myScore, myPoss, myOvr, oppOvr, myTac) => {
    const ovrDiff = (myOvr - oppOvr);
    let base = 10.5 + ovrDiff * 0.42 + (myPoss - 50) * 0.24 + myScore * 1.15 + detInt(-2, 2);
    if (myTac === 'gegenpress') base = base * 1.16 + 1;
    if (myTac === 'parkthebus') base = Math.min(base, Math.max(myScore + 2, 4 + detInt(0, 3)));
    return Math.max(myScore, clamp(Math.round(base), Math.max(2, myScore), 28));
  };
  const modelHShots = modelPossRes
    ? estModelShotsForSide(homeScore, homePossession, modelPossRes.homeOvr, modelPossRes.awayOvr, hTac)
    : (homeScore * 3 + detInt(4, 9));
  const modelAShots = modelPossRes
    ? estModelShotsForSide(awayScore, awayPossession, modelPossRes.awayOvr, modelPossRes.homeOvr, aTac)
    : (awayScore * 3 + detInt(3, 8));
  const rawHShots = (typeof params.homeShots === 'number' && !Number.isNaN(params.homeShots))
    ? params.homeShots
    : ((typeof existing.homeShots === 'number' && !Number.isNaN(existing.homeShots))
      ? existing.homeShots
      : (simHNorm ? Math.round(modelHShots * 0.70 + simHNorm.shots * 0.30) : modelHShots));
  const rawAShots = (typeof params.awayShots === 'number' && !Number.isNaN(params.awayShots))
    ? params.awayShots
    : ((typeof existing.awayShots === 'number' && !Number.isNaN(existing.awayShots))
      ? existing.awayShots
      : (simANorm ? Math.round(modelAShots * 0.70 + simANorm.shots * 0.30) : modelAShots));
  const homeShots = Math.max(homeScore, clamp(Math.round(rawHShots), Math.max(1, homeScore), 29));
  const awayShots = Math.max(awayScore, clamp(Math.round(rawAShots), Math.max(1, awayScore), 27));

  const hSotRate = modelPossRes ? clamp(0.29 + (modelPossRes.homeOvr - 60) * 0.0048, 0.25, 0.50) : sotRatio;
  const aSotRate = modelPossRes ? clamp(0.29 + (modelPossRes.awayOvr - 60) * 0.0048, 0.25, 0.50) : sotRatio;
  const rawHOn = (typeof params.homeOnTarget === 'number' && !Number.isNaN(params.homeOnTarget))
    ? params.homeOnTarget
    : ((typeof existing.homeOnTarget === 'number' && !Number.isNaN(existing.homeOnTarget))
      ? existing.homeOnTarget
      : (simHNorm ? Math.round(homeShots * (hSotRate * 0.70 + (simHNorm.onTarget / Math.max(1, simHNorm.shots)) * 0.30)) : Math.round(homeShots * hSotRate)));
  const rawAOn = (typeof params.awayOnTarget === 'number' && !Number.isNaN(params.awayOnTarget))
    ? params.awayOnTarget
    : ((typeof existing.awayOnTarget === 'number' && !Number.isNaN(existing.awayOnTarget))
      ? existing.awayOnTarget
      : (simANorm ? Math.round(awayShots * (aSotRate * 0.70 + (simANorm.onTarget / Math.max(1, simANorm.shots)) * 0.30)) : Math.round(awayShots * aSotRate)));
  const homeOnTarget = Math.max(homeScore, Math.min(homeShots, Math.round(rawHOn)));
  const awayOnTarget = Math.max(awayScore, Math.min(awayShots, Math.round(rawAOn)));

  // 3. ゴール期待値 (xG)
  const homeScorers = Array.isArray(params.homeScorers) ? params.homeScorers : (Array.isArray(existing.homeScorers) ? existing.homeScorers : []);
  const awayScorers = Array.isArray(params.awayScorers) ? params.awayScorers : (Array.isArray(existing.awayScorers) ? existing.awayScorers : []);
  const avgNonGoalShotXg = (typeof MATCH_PATTERN_MODEL !== 'undefined' && MATCH_PATTERN_MODEL && typeof MATCH_PATTERN_MODEL.avgShotXg === 'number')
    ? MATCH_PATTERN_MODEL.avgShotXg
    : 0.095;
  const fallbackXg = (scorers, score, shots, onTarget) => {
    const goalXgSum = (scorers || []).reduce((acc, s) => acc + (typeof s.goalXg === 'number' ? s.goalXg : 0.24), 0);
    const nonGoalShots = Math.max(0, shots - score);
    const base = Math.max(goalXgSum, goalXgSum + nonGoalShots * avgNonGoalShotXg * 0.7 + Math.max(0, onTarget - score) * 0.10);
    return Number(clamp(base, 0.08, 4.90).toFixed(2));
  };
  const homeXg = (typeof params.homeXg === 'number' && !Number.isNaN(params.homeXg))
    ? Number(params.homeXg.toFixed(2))
    : ((typeof existing.homeXg === 'number' && !Number.isNaN(existing.homeXg))
      ? Number(existing.homeXg.toFixed(2))
      : fallbackXg(homeScorers, homeScore, homeShots, homeOnTarget));
  const awayXg = (typeof params.awayXg === 'number' && !Number.isNaN(params.awayXg))
    ? Number(params.awayXg.toFixed(2))
    : ((typeof existing.awayXg === 'number' && !Number.isNaN(existing.awayXg))
      ? Number(existing.awayXg.toFixed(2))
      : fallbackXg(awayScorers, awayScore, awayShots, awayOnTarget));

  // 4. 決定機（Big Chances）
  const calcBigChances = (score, onTarget, xg, shots, existingVal) => {
    if (typeof existingVal === 'number' && !Number.isNaN(existingVal)) {
      return Math.max(score, Math.min(Math.max(score, shots), Math.round(existingVal)));
    }
    const missedBig = Math.max(0, Math.round((xg - score * 0.45) * 1.15) + (rng() < 0.25 ? 1 : 0));
    const maxCap = Math.max(score, Math.min(shots, onTarget + 2));
    return clamp(score + Math.min(missedBig, 3), score, maxCap);
  };
  const homeBigChances = calcBigChances(homeScore, homeOnTarget, homeXg, homeShots, params.homeBigChances != null ? params.homeBigChances : existing.homeBigChances);
  const awayBigChances = calcBigChances(awayScore, awayOnTarget, awayXg, awayShots, params.awayBigChances != null ? params.awayBigChances : existing.awayBigChances);

  // 5. ポスト（バー）直撃
  const calcWoodwork = (shots, score, simPosts, existingVal) => {
    if (typeof existingVal === 'number' && !Number.isNaN(existingVal)) return Math.max(0, Math.round(existingVal));
    const maxNonGoal = Math.max(0, shots - score);
    if (typeof simPosts === 'number' && !Number.isNaN(simPosts)) return clamp(Math.round(simPosts), 0, Math.min(4, maxNonGoal));
    if (maxNonGoal <= 1) return 0;
    const r = rng();
    const hitChance = Math.min(0.42, 0.08 + maxNonGoal * 0.022);
    if (r < hitChance * 0.22 && maxNonGoal >= 4) return 2;
    if (r < hitChance) return 1;
    return 0;
  };
  const homeWoodwork = calcWoodwork(homeShots, homeScore, simResult && typeof simResult.homeWoodwork === 'number' ? simResult.homeWoodwork : (apHome ? apHome.posts : null), params.homeWoodwork != null ? params.homeWoodwork : existing.homeWoodwork);
  const awayWoodwork = calcWoodwork(awayShots, awayScore, simResult && typeof simResult.awayWoodwork === 'number' ? simResult.awayWoodwork : (apAway ? apAway.posts : null), params.awayWoodwork != null ? params.awayWoodwork : existing.awayWoodwork);

  // 6. パス数（成功率）
  const baseTotalPasses = 850
    + (hTac === 'possession' ? 45 : (hTac === 'parkthebus' ? -35 : 0))
    + (aTac === 'possession' ? 45 : (aTac === 'parkthebus' ? -35 : 0))
    + detInt(-35, 35);
  const homePasses = (typeof params.homePasses === 'number' && !Number.isNaN(params.homePasses))
    ? Math.max(80, Math.round(params.homePasses))
    : ((typeof existing.homePasses === 'number' && !Number.isNaN(existing.homePasses))
      ? Math.max(80, Math.round(existing.homePasses))
      : Math.max(120, Math.round(baseTotalPasses * (homePossession / 100))));
  const awayPasses = (typeof params.awayPasses === 'number' && !Number.isNaN(params.awayPasses))
    ? Math.max(80, Math.round(params.awayPasses))
    : ((typeof existing.awayPasses === 'number' && !Number.isNaN(existing.awayPasses))
      ? Math.max(80, Math.round(existing.awayPasses))
      : Math.max(120, baseTotalPasses - homePasses));

  const fallbackPassAcc = (tac, oppTac, poss) => {
    let base = 79 + (poss - 50) * 0.18 + (tac === 'possession' ? 4 : 0) - (oppTac === 'gegenpress' ? 3 : 0) + detInt(-2, 2);
    if (tac === 'parkthebus') base -= 4;
    return clamp(Math.round(base), 66, 93);
  };
  const homePassAccuracy = (typeof params.homePassAccuracy === 'number' && !Number.isNaN(params.homePassAccuracy))
    ? clamp(Math.round(params.homePassAccuracy), 55, 96)
    : ((typeof existing.homePassAccuracy === 'number' && !Number.isNaN(existing.homePassAccuracy))
      ? clamp(Math.round(existing.homePassAccuracy), 55, 96)
      : fallbackPassAcc(hTac, aTac, homePossession));
  const awayPassAccuracy = (typeof params.awayPassAccuracy === 'number' && !Number.isNaN(params.awayPassAccuracy))
    ? clamp(Math.round(params.awayPassAccuracy), 55, 96)
    : ((typeof existing.awayPassAccuracy === 'number' && !Number.isNaN(existing.awayPassAccuracy))
      ? clamp(Math.round(existing.awayPassAccuracy), 55, 96)
      : fallbackPassAcc(aTac, hTac, awayPossession));

  // 7. スルーパス
  const calcThroughPasses = (tac, poss, shots, simVal, existingVal) => {
    if (typeof existingVal === 'number' && !Number.isNaN(existingVal)) return Math.max(0, Math.round(existingVal));
    if (typeof simVal === 'number' && !Number.isNaN(simVal) && simVal > 0) {
      // SimPitchEngineのtick高密度カウンタ（90〜140）を実試合レンジ（1〜9）へ正規化
      const scaled = simVal > 20 ? (simVal * 0.048) : (simVal * 0.45);
      return clamp(Math.round(scaled), 1, 10);
    }
    const tacAdd = tac === 'counter' ? 1.8 : (tac === 'possession' ? 1.2 : (tac === 'gegenpress' ? 1.0 : 0.3));
    return clamp(Math.round(shots * 0.20 + (poss - 50) * 0.03 + tacAdd + detInt(-1, 1)), 0, 10);
  };
  const homeThroughPasses = calcThroughPasses(hTac, homePossession, homeShots, simResult && typeof simResult.homeThroughPasses === 'number' ? simResult.homeThroughPasses : (apHome ? apHome.throughPasses : null), params.homeThroughPasses != null ? params.homeThroughPasses : existing.homeThroughPasses);
  const awayThroughPasses = calcThroughPasses(aTac, awayPossession, awayShots, simResult && typeof simResult.awayThroughPasses === 'number' ? simResult.awayThroughPasses : (apAway ? apAway.throughPasses : null), params.awayThroughPasses != null ? params.awayThroughPasses : existing.awayThroughPasses);

  // 8. クロス
  const calcCrosses = (tac, poss, shots, simVal, existingVal) => {
    if (typeof existingVal === 'number' && !Number.isNaN(existingVal)) return Math.max(0, Math.round(existingVal));
    if (typeof simVal === 'number' && !Number.isNaN(simVal) && simVal > 0) return clamp(Math.round(simVal), 2, 34);
    const tacMult = tac === 'wingplay' ? 1.48 : (tac === 'possession' ? 0.92 : (tac === 'parkthebus' ? 0.72 : 1.0));
    return clamp(Math.round((8 + shots * 0.55 + (poss - 50) * 0.12 + detInt(-2, 3)) * tacMult), 2, 32);
  };
  const homeCrosses = calcCrosses(hTac, homePossession, homeShots, simResult && typeof simResult.homeCrosses === 'number' ? simResult.homeCrosses : (apHome ? apHome.crosses : null), params.homeCrosses != null ? params.homeCrosses : existing.homeCrosses);
  const awayCrosses = calcCrosses(aTac, awayPossession, awayShots, simResult && typeof simResult.awayCrosses === 'number' ? simResult.awayCrosses : (apAway ? apAway.crosses : null), params.awayCrosses != null ? params.awayCrosses : existing.awayCrosses);

  // 9. コーナーキック
  const calcCorners = (shots, crosses, poss, simVal, existingVal) => {
    if (typeof existingVal === 'number' && !Number.isNaN(existingVal)) return Math.max(0, Math.round(existingVal));
    if (typeof simVal === 'number' && !Number.isNaN(simVal)) return clamp(Math.round(simVal), 0, 16);
    return clamp(Math.round(shots * 0.34 + crosses * 0.11 + (poss - 50) * 0.04 + detInt(-1, 2)), 0, 14);
  };
  const homeCorners = calcCorners(homeShots, homeCrosses, homePossession, simResult && typeof simResult.homeCorners === 'number' ? simResult.homeCorners : null, params.homeCorners != null ? params.homeCorners : existing.homeCorners);
  const awayCorners = calcCorners(awayShots, awayCrosses, awayPossession, simResult && typeof simResult.awayCorners === 'number' ? simResult.awayCorners : null, params.awayCorners != null ? params.awayCorners : existing.awayCorners);

  // 10. オフサイド
  const calcOffsides = (tac, oppTac, throughPasses, existingVal) => {
    if (typeof existingVal === 'number' && !Number.isNaN(existingVal)) return Math.max(0, Math.round(existingVal));
    const highLineBonus = (oppTac === 'gegenpress' || oppTac === 'possession') ? 0.65 : 0;
    const counterBonus = tac === 'counter' ? 0.85 : 0;
    return clamp(Math.round(throughPasses * 0.25 + highLineBonus + counterBonus + detInt(-1, 2)), 0, 7);
  };
  const homeOffsides = calcOffsides(hTac, aTac, homeThroughPasses, params.homeOffsides != null ? params.homeOffsides : existing.homeOffsides);
  const awayOffsides = calcOffsides(aTac, hTac, awayThroughPasses, params.awayOffsides != null ? params.awayOffsides : existing.awayOffsides);

  // 11. GKセーブ（厳密整合：相手枠内シュート - 失点）
  const homeSaves = Math.max(0, awayOnTarget - awayScore);
  const awaySaves = Math.max(0, homeOnTarget - homeScore);

  // 12. タックル成功・13. インターセプト・14. クリア・15. シュートブロック
  const calcTackles = (tac, oppPoss, simVal, existingVal) => {
    if (typeof existingVal === 'number' && !Number.isNaN(existingVal)) return Math.max(0, Math.round(existingVal));
    const tacAdd = tac === 'gegenpress' ? 3.5 : (tac === 'parkthebus' ? 2.5 : (tac === 'possession' ? -1.5 : 0));
    const base = 14 + (oppPoss - 50) * 0.14 + tacAdd + detInt(-3, 3);
    if (typeof simVal === 'number' && !Number.isNaN(simVal) && simVal > 0) {
      const normSim = simVal > 45 ? (simVal * 0.068) : (simVal * 0.55);
      return clamp(Math.round(base * 0.65 + clamp(normSim, 8, 26) * 0.35), 8, 28);
    }
    return clamp(Math.round(base), 8, 28);
  };
  const homeTackles = calcTackles(hTac, awayPossession, simResult && typeof simResult.homeTackles === 'number' ? simResult.homeTackles : null, params.homeTackles != null ? params.homeTackles : existing.homeTackles);
  const awayTackles = calcTackles(aTac, homePossession, simResult && typeof simResult.awayTackles === 'number' ? simResult.awayTackles : null, params.awayTackles != null ? params.awayTackles : existing.awayTackles);

  const calcInterceptions = (tac, oppPoss, oppPasses, simVal, existingVal) => {
    if (typeof existingVal === 'number' && !Number.isNaN(existingVal)) return Math.max(0, Math.round(existingVal));
    const tacAdd = tac === 'gegenpress' ? 2.0 : (tac === 'parkthebus' ? 1.6 : 0);
    const base = 8.5 + (oppPoss - 50) * 0.10 + (oppPasses - 400) * 0.008 + tacAdd + detInt(-2, 3);
    if (typeof simVal === 'number' && !Number.isNaN(simVal) && simVal > 0) {
      const normSim = simVal > 40 ? (simVal * 0.055) : (simVal * 0.45);
      return clamp(Math.round(base * 0.65 + clamp(normSim, 4, 20) * 0.35), 4, 20);
    }
    return clamp(Math.round(base), 4, 20);
  };
  const homeInterceptions = calcInterceptions(hTac, awayPossession, awayPasses, simResult && typeof simResult.homeInterceptions === 'number' ? simResult.homeInterceptions : null, params.homeInterceptions != null ? params.homeInterceptions : existing.homeInterceptions);
  const awayInterceptions = calcInterceptions(aTac, homePossession, homePasses, simResult && typeof simResult.awayInterceptions === 'number' ? simResult.awayInterceptions : null, params.awayInterceptions != null ? params.awayInterceptions : existing.awayInterceptions);

  const calcClearances = (tac, oppCrosses, oppCorners, oppPoss, simVal, existingVal) => {
    if (typeof existingVal === 'number' && !Number.isNaN(existingVal)) return Math.max(0, Math.round(existingVal));
    const tacMult = tac === 'parkthebus' ? 1.32 : (tac === 'possession' ? 0.78 : 1.0);
    const base = (8 + oppCrosses * 0.55 + oppCorners * 0.7 + (oppPoss - 50) * 0.14 + detInt(-2, 4)) * tacMult;
    if (typeof simVal === 'number' && !Number.isNaN(simVal) && simVal > 0) {
      const normSim = simVal > 45 ? (simVal * 0.12) : (simVal * 0.85);
      return clamp(Math.round(base * 0.60 + clamp(normSim, 6, 32) * 0.40), 5, 36);
    }
    return clamp(Math.round(base), 5, 36);
  };
  const homeClearances = calcClearances(hTac, awayCrosses, awayCorners, awayPossession, simResult && typeof simResult.homeClearances === 'number' ? simResult.homeClearances : null, params.homeClearances != null ? params.homeClearances : existing.homeClearances);
  const awayClearances = calcClearances(aTac, homeCrosses, homeCorners, homePossession, simResult && typeof simResult.awayClearances === 'number' ? simResult.awayClearances : null, params.awayClearances != null ? params.awayClearances : existing.awayClearances);

  const calcBlocks = (oppShots, oppOnTarget, tac, simVal, existingVal) => {
    const oppOffTarget = Math.max(0, oppShots - oppOnTarget);
    if (typeof existingVal === 'number' && !Number.isNaN(existingVal)) return clamp(Math.round(existingVal), 0, oppOffTarget);
    if (oppOffTarget <= 0) return 0;
    if (typeof simVal === 'number' && !Number.isNaN(simVal)) return clamp(Math.round(simVal), 0, oppOffTarget);
    const ratio = tac === 'parkthebus' ? 0.48 : 0.34;
    return clamp(Math.round(oppOffTarget * ratio + detInt(0, 1)), 0, oppOffTarget);
  };
  const homeBlocks = calcBlocks(awayShots, awayOnTarget, hTac, simResult && typeof simResult.homeBlocks === 'number' ? simResult.homeBlocks : (apHome ? apHome.blocks : null), params.homeBlocks != null ? params.homeBlocks : existing.homeBlocks);
  const awayBlocks = calcBlocks(homeShots, homeOnTarget, aTac, simResult && typeof simResult.awayBlocks === 'number' ? simResult.awayBlocks : (apAway ? apAway.blocks : null), params.awayBlocks != null ? params.awayBlocks : existing.awayBlocks);

  // 16. イエローカード / 17. レッドカード（試合イベントと完全一致）
  const yellowEvs = Array.isArray(params.yellowCardEvents) ? params.yellowCardEvents : (Array.isArray(existing.yellowCardEvents) ? existing.yellowCardEvents : null);
  const redEvs = Array.isArray(params.redCardEvents) ? params.redCardEvents : (Array.isArray(existing.redCardEvents) ? existing.redCardEvents : null);
  const hId = homeClub ? homeClub.id : (existing.homeId || null);
  const aId = awayClub ? awayClub.id : (existing.awayId || null);
  const countCardEvs = (evs, clubId, fallbackVal) => {
    if (Array.isArray(evs) && clubId) {
      return evs.filter(e => e && e.clubId === clubId).length;
    }
    return typeof fallbackVal === 'number' && !Number.isNaN(fallbackVal) ? Math.max(0, Math.round(fallbackVal)) : 0;
  };
  const homeYellowCards = countCardEvs(yellowEvs, hId, params.homeYellowCards != null ? params.homeYellowCards : existing.homeYellowCards);
  const awayYellowCards = countCardEvs(yellowEvs, aId, params.awayYellowCards != null ? params.awayYellowCards : existing.awayYellowCards);
  const homeRedCards = countCardEvs(redEvs, hId, params.homeRedCards != null ? params.homeRedCards : (existing.homeRedCards != null ? existing.homeRedCards : (existing.homeRedCard ? 1 : 0)));
  const awayRedCards = countCardEvs(redEvs, aId, params.awayRedCards != null ? params.awayRedCards : (existing.awayRedCards != null ? existing.awayRedCards : (existing.awayRedCard ? 1 : 0)));

  // 18. ファウル（カード数との整合保証）
  const calcFouls = (tac, oppPoss, yellows, reds, existingVal) => {
    const minFouls = yellows + reds * 2;
    if (typeof existingVal === 'number' && !Number.isNaN(existingVal)) return Math.max(minFouls, Math.round(existingVal));
    const tacAdd = tac === 'gegenpress' ? 2.5 : (tac === 'parkthebus' ? 1.8 : (tac === 'possession' ? -1.2 : 0));
    const raw = Math.round(8.5 + (oppPoss - 50) * 0.08 + tacAdd + yellows * 1.4 + reds * 2.0 + detInt(-2, 3));
    return clamp(Math.max(minFouls + (minFouls > 0 ? 2 : 0), raw), minFouls, 26);
  };
  const homeFouls = calcFouls(hTac, awayPossession, homeYellowCards, homeRedCards, params.homeFouls != null ? params.homeFouls : existing.homeFouls);
  const awayFouls = calcFouls(aTac, homePossession, awayYellowCards, awayRedCards, params.awayFouls != null ? params.awayFouls : existing.awayFouls);

  return {
    homePossession, awayPossession,
    homeXg, awayXg,
    homeShots, awayShots,
    homeOnTarget, awayOnTarget,
    homeBigChances, awayBigChances,
    homeWoodwork, awayWoodwork,
    homePasses, awayPasses,
    homePassAccuracy, awayPassAccuracy,
    homeThroughPasses, awayThroughPasses,
    homeCrosses, awayCrosses,
    homeCorners, awayCorners,
    homeOffsides, awayOffsides,
    homeSaves, awaySaves,
    homeTackles, awayTackles,
    homeInterceptions, awayInterceptions,
    homeClearances, awayClearances,
    homeBlocks, awayBlocks,
    homeFouls, awayFouls,
    homeYellowCards, awayYellowCards,
    homeRedCards, awayRedCards
  };
}

function applyDetailedMatchTeamStats(target, stats) {
  if (!target || !stats) return target;
  Object.assign(target, stats);
  return target;
}

/**
 * クラブ単位シーズンチームスタッツ（club.seasonTeamStats[compKey]）の初期化・取得
 */
function _createEmptyClubTeamStatsBucket() {
  return {
    played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, cleanSheets: 0,
    home: { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, pts: 0 },
    away: { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, pts: 0 },
    possessionSum: 0,
    xgFor: 0, xgAgainst: 0,
    shotsFor: 0, shotsAgainst: 0,
    onTargetFor: 0, onTargetAgainst: 0,
    bigChancesFor: 0, woodworkFor: 0,
    passesFor: 0, passAccSum: 0,
    throughPassesFor: 0, crossesFor: 0, cornersFor: 0, offsidesFor: 0,
    savesFor: 0, tacklesFor: 0, interceptionsFor: 0, clearancesFor: 0, blocksFor: 0,
    foulsFor: 0, yellowCards: 0, redCards: 0,
    goalsByPeriod: [0, 0, 0, 0, 0, 0],
    concededByPeriod: [0, 0, 0, 0, 0, 0],
    goalTypes: { openPlay: 0, counter: 0, crossHeader: 0, longShot: 0, corner: 0, freeKick: 0, penalty: 0, rebound: 0 },
    currentWinStreak: 0, maxWinStreak: 0,
    currentUnbeatenStreak: 0, maxUnbeatenStreak: 0
  };
}

function ensureClubSeasonTeamStatsBucket(club, compKey = 'all') {
  if (!club || typeof club !== 'object') return null;
  if (!club.seasonTeamStats || typeof club.seasonTeamStats !== 'object') {
    club.seasonTeamStats = {};
  }
  const key = String(compKey || 'all');
  if (!club.seasonTeamStats[key] || typeof club.seasonTeamStats[key] !== 'object') {
    club.seasonTeamStats[key] = _createEmptyClubTeamStatsBucket();
  }
  return club.seasonTeamStats[key];
}

function _applyOneClubTeamStatsDelta(bucket, sideData) {
  if (!bucket || !sideData) return;
  const gf = Math.max(0, Number(sideData.gf) || 0);
  const ga = Math.max(0, Number(sideData.ga) || 0);
  const isWin = gf > ga;
  const isDraw = gf === ga;
  const isLoss = gf < ga;

  bucket.played += 1;
  bucket.gf += gf;
  bucket.ga += ga;
  if (isWin) bucket.won += 1;
  else if (isDraw) bucket.drawn += 1;
  else bucket.lost += 1;
  if (ga === 0) bucket.cleanSheets += 1;

  const venue = sideData.isHome ? bucket.home : bucket.away;
  if (venue) {
    venue.played += 1;
    venue.gf += gf;
    venue.ga += ga;
    if (isWin) { venue.won += 1; venue.pts += 3; }
    else if (isDraw) { venue.drawn += 1; venue.pts += 1; }
    else venue.lost += 1;
  }

  bucket.possessionSum += Number(sideData.possession) || 0;
  bucket.xgFor = Number((bucket.xgFor + (Number(sideData.xgFor) || 0)).toFixed(2));
  bucket.xgAgainst = Number((bucket.xgAgainst + (Number(sideData.xgAgainst) || 0)).toFixed(2));
  bucket.shotsFor += Number(sideData.shotsFor) || 0;
  bucket.shotsAgainst += Number(sideData.shotsAgainst) || 0;
  bucket.onTargetFor += Number(sideData.onTargetFor) || 0;
  bucket.onTargetAgainst += Number(sideData.onTargetAgainst) || 0;
  bucket.bigChancesFor += Number(sideData.bigChancesFor) || 0;
  bucket.woodworkFor += Number(sideData.woodworkFor) || 0;
  bucket.passesFor += Number(sideData.passesFor) || 0;
  bucket.passAccSum += Number(sideData.passAcc) || 0;
  bucket.throughPassesFor += Number(sideData.throughPassesFor) || 0;
  bucket.crossesFor += Number(sideData.crossesFor) || 0;
  bucket.cornersFor += Number(sideData.cornersFor) || 0;
  bucket.offsidesFor += Number(sideData.offsidesFor) || 0;
  bucket.savesFor += Number(sideData.savesFor) || 0;
  bucket.tacklesFor += Number(sideData.tacklesFor) || 0;
  bucket.interceptionsFor += Number(sideData.interceptionsFor) || 0;
  bucket.clearancesFor += Number(sideData.clearancesFor) || 0;
  bucket.blocksFor += Number(sideData.blocksFor) || 0;
  bucket.foulsFor += Number(sideData.foulsFor) || 0;
  bucket.yellowCards += Number(sideData.yellowCards) || 0;
  bucket.redCards += Number(sideData.redCards) || 0;

  const toPeriodIdx = (min) => {
    const m = Math.max(1, Math.min(90, Number(min) || 45));
    return Math.min(5, Math.floor((m - 1) / 15));
  };
  if (Array.isArray(sideData.scorersFor)) {
    for (const s of sideData.scorersFor) {
      if (!s) continue;
      bucket.goalsByPeriod[toPeriodIdx(s.minute)] += 1;
      const gt = (s.goalType && Object.prototype.hasOwnProperty.call(bucket.goalTypes, s.goalType)) ? s.goalType : 'openPlay';
      bucket.goalTypes[gt] = (bucket.goalTypes[gt] || 0) + 1;
    }
  }
  if (Array.isArray(sideData.scorersAgainst)) {
    for (const s of sideData.scorersAgainst) {
      if (!s) continue;
      bucket.concededByPeriod[toPeriodIdx(s.minute)] += 1;
    }
  }

  if (isWin) {
    bucket.currentWinStreak += 1;
    if (bucket.currentWinStreak > bucket.maxWinStreak) bucket.maxWinStreak = bucket.currentWinStreak;
  } else {
    bucket.currentWinStreak = 0;
  }
  if (!isLoss) {
    bucket.currentUnbeatenStreak += 1;
    if (bucket.currentUnbeatenStreak > bucket.maxUnbeatenStreak) bucket.maxUnbeatenStreak = bucket.currentUnbeatenStreak;
  } else {
    bucket.currentUnbeatenStreak = 0;
  }
}

/**
 * 1試合分のチームスタッツを両クラブの club.seasonTeamStats へ記録する
 */
function recordMatchTeamStatsForClubs(compKey, homeClub, awayClub, md) {
  if (!md || md._teamStatsRecorded) return;
  const resolvedKey = String(compKey || md.compKey || 'd1');
  const isPreseason = Boolean(md.isPreseason || resolvedKey === 'preseasonCup');
  const dStats = buildDetailedMatchTeamStats({
    homeClub,
    awayClub,
    homeScore: md.homeScore,
    awayScore: md.awayScore,
    existing: md,
    simResult: md._simResult || null,
    homeScorers: md.homeScorers,
    awayScorers: md.awayScorers,
    yellowCardEvents: md.yellowCardEvents,
    redCardEvents: md.redCardEvents,
    compKey: resolvedKey,
    week: md.week
  });
  applyDetailedMatchTeamStats(md, dStats);

  const _findMirrorClubInstances = (club, compK) => {
    const list = [];
    const seen = new Set();
    const pushIf = (obj) => {
      if (!obj || typeof obj !== 'object' || seen.has(obj)) return;
      seen.add(obj);
      list.push(obj);
    };
    const cid = club && club.id ? String(club.id) : '';
    if (cid && typeof getClubById === 'function') {
      pushIf(getClubById(cid));
    }
    pushIf(club);
    if (cid && typeof gameState !== 'undefined' && gameState) {
      const compObj = gameState.competitions && gameState.competitions[compK];
      if (compObj && Array.isArray(compObj.participants)) {
        const part = compObj.participants.find(p => p && p.id === cid);
        pushIf(part);
      }
      if (gameState.foreignLeagues && typeof gameState.foreignLeagues === 'object') {
        for (const fl of Object.values(gameState.foreignLeagues)) {
          if (!fl || typeof fl !== 'object') continue;
          for (const dk of ['d1', 'd2', 'd3', 'd4']) {
            const arr = fl[dk] && Array.isArray(fl[dk].clubs) ? fl[dk].clubs : null;
            if (!arr) continue;
            const fc = arr.find(c => c && c.id === cid);
            if (fc) pushIf(fc);
          }
        }
      }
    }
    return list;
  };

  const recordSide = (club, isHome) => {
    if (!club || typeof club !== 'object') return;
    const payload = isHome ? {
      isHome: true,
      gf: md.homeScore, ga: md.awayScore,
      possession: dStats.homePossession,
      xgFor: dStats.homeXg, xgAgainst: dStats.awayXg,
      shotsFor: dStats.homeShots, shotsAgainst: dStats.awayShots,
      onTargetFor: dStats.homeOnTarget, onTargetAgainst: dStats.awayOnTarget,
      bigChancesFor: dStats.homeBigChances, woodworkFor: dStats.homeWoodwork,
      passesFor: dStats.homePasses, passAcc: dStats.homePassAccuracy,
      throughPassesFor: dStats.homeThroughPasses, crossesFor: dStats.homeCrosses,
      cornersFor: dStats.homeCorners, offsidesFor: dStats.homeOffsides,
      savesFor: dStats.homeSaves, tacklesFor: dStats.homeTackles,
      interceptionsFor: dStats.homeInterceptions, clearancesFor: dStats.homeClearances,
      blocksFor: dStats.homeBlocks, foulsFor: dStats.homeFouls,
      yellowCards: dStats.homeYellowCards, redCards: dStats.homeRedCards,
      scorersFor: md.homeScorers || [], scorersAgainst: md.awayScorers || []
    } : {
      isHome: false,
      gf: md.awayScore, ga: md.homeScore,
      possession: dStats.awayPossession,
      xgFor: dStats.awayXg, xgAgainst: dStats.homeXg,
      shotsFor: dStats.awayShots, shotsAgainst: dStats.homeShots,
      onTargetFor: dStats.awayOnTarget, onTargetAgainst: dStats.homeOnTarget,
      bigChancesFor: dStats.awayBigChances, woodworkFor: dStats.awayWoodwork,
      passesFor: dStats.awayPasses, passAcc: dStats.awayPassAccuracy,
      throughPassesFor: dStats.awayThroughPasses, crossesFor: dStats.awayCrosses,
      cornersFor: dStats.awayCorners, offsidesFor: dStats.awayOffsides,
      savesFor: dStats.awaySaves, tacklesFor: dStats.awayTackles,
      interceptionsFor: dStats.awayInterceptions, clearancesFor: dStats.awayClearances,
      blocksFor: dStats.awayBlocks, foulsFor: dStats.awayFouls,
      yellowCards: dStats.awayYellowCards, redCards: dStats.awayRedCards,
      scorersFor: md.awayScorers || [], scorersAgainst: md.homeScorers || []
    };
    const instances = _findMirrorClubInstances(club, resolvedKey);
    const primary = instances[0] || club;
    for (let idx = 1; idx < instances.length; idx++) {
      const other = instances[idx];
      if (!other || !other.seasonTeamStats) continue;
      if (other.seasonTeamStats[resolvedKey] && other.seasonTeamStats[resolvedKey].played > 0) {
        const curPrimary = primary.seasonTeamStats && primary.seasonTeamStats[resolvedKey];
        if (!curPrimary || (curPrimary.played || 0) < other.seasonTeamStats[resolvedKey].played) {
          if (!primary.seasonTeamStats || typeof primary.seasonTeamStats !== 'object') primary.seasonTeamStats = {};
          primary.seasonTeamStats[resolvedKey] = other.seasonTeamStats[resolvedKey];
        }
      }
      if (!isPreseason && other.seasonTeamStats.all && other.seasonTeamStats.all.played > 0) {
        const curAll = primary.seasonTeamStats && primary.seasonTeamStats.all;
        if (!curAll || (curAll.played || 0) < other.seasonTeamStats.all.played) {
          if (!primary.seasonTeamStats || typeof primary.seasonTeamStats !== 'object') primary.seasonTeamStats = {};
          primary.seasonTeamStats.all = other.seasonTeamStats.all;
        }
      }
    }
    const compBucket = ensureClubSeasonTeamStatsBucket(primary, resolvedKey);
    if (compBucket) _applyOneClubTeamStatsDelta(compBucket, payload);
    let allBucket = null;
    if (!isPreseason) {
      allBucket = ensureClubSeasonTeamStatsBucket(primary, 'all');
      if (allBucket) _applyOneClubTeamStatsDelta(allBucket, payload);
    }
    for (let idx = 1; idx < instances.length; idx++) {
      const other = instances[idx];
      if (!other) continue;
      if (!other.seasonTeamStats || typeof other.seasonTeamStats !== 'object') other.seasonTeamStats = {};
      if (compBucket) other.seasonTeamStats[resolvedKey] = compBucket;
      if (allBucket) other.seasonTeamStats.all = allBucket;
    }
  };

  recordSide(homeClub, true);
  recordSide(awayClub, false);
  md._teamStatsRecorded = true;
}

if (typeof window !== 'undefined') {
  window.buildDetailedMatchTeamStats = buildDetailedMatchTeamStats;
  window.recordMatchTeamStatsForClubs = recordMatchTeamStatsForClubs;
  window.ensureClubSeasonTeamStatsBucket = ensureClubSeasonTeamStatsBucket;
}

/**
 * 選手個人詳細スタッツの空オブジェクト生成
 */
function createEmptyPlayerExtStats() {
  return {
    starts: 0,
    subApps: 0,
    minutes: 0,
    shots: 0,
    shotsOnTarget: 0,
    xg: 0,
    matchWinningGoals: 0,
    pkGoals: 0,
    dribbles: 0,
    keyPasses: 0,
    xa: 0,
    passesAttempted: 0,
    passesCompleted: 0,
    crosses: 0,
    longBallsCompleted: 0,
    tackles: 0,
    interceptions: 0,
    clearances: 0,
    blocks: 0,
    aerialsWon: 0,
    fouls: 0,
    saves: 0,
    goalsConceded: 0,
    psxgFaced: 0,
    pkSaves: 0
  };
}

function ensurePlayerExtStats(p) {
  if (!p || typeof p !== 'object') return null;
  if (!p.seasonExtStats || typeof p.seasonExtStats !== 'object') {
    p.seasonExtStats = createEmptyPlayerExtStats();
  }
  return p.seasonExtStats;
}

function _applyPlayerMatchStatToBucket(target, pm) {
  if (!target || !pm) return;
  target.starts = (target.starts || 0) + (pm.isSub ? 0 : 1);
  target.subApps = (target.subApps || 0) + (pm.isSub ? 1 : 0);
  target.minutes = (target.minutes || 0) + (pm.min || 0);
  target.shots = (target.shots || 0) + (pm.sh || 0);
  target.shotsOnTarget = (target.shotsOnTarget || 0) + (pm.sot || 0);
  target.xg = Number(((target.xg || 0) + (pm.xg || 0)).toFixed(2));
  target.matchWinningGoals = (target.matchWinningGoals || 0) + (pm.mwg || 0);
  target.pkGoals = (target.pkGoals || 0) + (pm.pkg || 0);
  target.dribbles = (target.dribbles || 0) + (pm.dr || 0);
  target.keyPasses = (target.keyPasses || 0) + (pm.kp || 0);
  target.xa = Number(((target.xa || 0) + (pm.xa || 0)).toFixed(2));
  target.passesAttempted = (target.passesAttempted || 0) + (pm.pa || 0);
  target.passesCompleted = (target.passesCompleted || 0) + (pm.pc || 0);
  target.crosses = (target.crosses || 0) + (pm.cr || 0);
  target.longBallsCompleted = (target.longBallsCompleted || 0) + (pm.lb || 0);
  target.tackles = (target.tackles || 0) + (pm.tk || 0);
  target.interceptions = (target.interceptions || 0) + (pm.ic || 0);
  target.clearances = (target.clearances || 0) + (pm.cl || 0);
  target.blocks = (target.blocks || 0) + (pm.bl || 0);
  target.aerialsWon = (target.aerialsWon || 0) + (pm.aw || 0);
  target.fouls = (target.fouls || 0) + (pm.fl || 0);
  target.saves = (target.saves || 0) + (pm.sv || 0);
  target.goalsConceded = (target.goalsConceded || 0) + (pm.gc || 0);
  target.psxgFaced = Number(((target.psxgFaced || 0) + (pm.psxg || 0)).toFixed(2));
  target.pkSaves = (target.pkSaves || 0) + (pm.pks || 0);
}

/**
 * 1試合分の出場全選手の個人詳細スタッツをチームスタッツと整合性高く算出する
 * 決定論的RNGにより、過去試合履歴からの再生成時も数値がブレない
 */
function buildPlayerMatchStatsForMatch(params = {}) {
  const {
    homeClub, awayClub,
    homeStarters = [], awayStarters = [],
    homeSubs = [], awaySubs = [],
    homeSubEvents = [], awaySubEvents = [],
    homeScore = 0, awayScore = 0,
    homeScorers = [], awayScorers = [],
    yellowCardEvents = [], redCardEvents = [],
    cardsMap = null,
    ratingRes = null,
    dStats = null,
    isExtraTime = false,
    compKey = 'd1',
    week = 0
  } = params;

  const fullMin = isExtraTime ? 120 : 90;
  const resolvedStats = dStats || buildDetailedMatchTeamStats({
    homeClub, awayClub, homeScore, awayScore,
    homeScorers, awayScorers, yellowCardEvents, redCardEvents,
    compKey, week
  });

  const seedKey = [
    'pms',
    (homeClub && homeClub.id) || 'H',
    (awayClub && awayClub.id) || 'A',
    compKey || 'd1',
    week || 0,
    homeScore,
    awayScore,
    resolvedStats.homeShots,
    resolvedStats.awayShots
  ].join('|');
  const rng = _createStatsDetRng(seedKey);

  const playerMatchStats = {};

  const getPosGroup = (pos) => {
    if (!pos) return 'MF';
    if (pos === 'GK') return 'GK';
    if (typeof POS_ROLE_GROUP !== 'undefined' && POS_ROLE_GROUP[pos]) return POS_ROLE_GROUP[pos];
    if (['CB', 'LB', 'RB', 'LWB', 'RWB', 'SB'].includes(pos)) return 'DF';
    if (['CF', 'ST', 'LW', 'RW', 'WG'].includes(pos)) return 'FW';
    return 'MF';
  };

  const getPlayerAttr = (p, key, fallbackOvr = 70) => {
    if (p && p.attributes && typeof p.attributes[key] === 'number') return p.attributes[key];
    if (typeof getPlayerFiveAttributes === 'function' && p) {
      const five = getPlayerFiveAttributes(p);
      if (key === 'finishing' || key === 'shooting') return five.shooting || fallbackOvr;
      if (key === 'passing') return five.passing || fallbackOvr;
      if (key === 'dribbling') return five.dribbling || fallbackOvr;
      if (key === 'defending') return five.defending || fallbackOvr;
      if (key === 'pace') return five.pace || fallbackOvr;
    }
    return fallbackOvr;
  };

  const distributeInt = (total, entries, weightFn, key) => {
    let rem = Math.max(0, Math.round(total));
    if (rem <= 0 || entries.length === 0) return;
    const weights = entries.map(e => Math.max(0, Number(weightFn(e)) || 0));
    const wSum = weights.reduce((a, b) => a + b, 0);
    if (wSum <= 0) return;
    let allocated = 0;
    for (let i = 0; i < entries.length; i++) {
      const fl = Math.floor((rem * weights[i]) / wSum);
      if (fl > 0) {
        entries[i].stat[key] += fl;
        allocated += fl;
      }
    }
    let left = rem - allocated;
    while (left > 0) {
      let r = rng() * wSum;
      let picked = entries.length - 1;
      for (let i = 0; i < entries.length; i++) {
        r -= weights[i];
        if (r <= 0) { picked = i; break; }
      }
      entries[picked].stat[key] += 1;
      left -= 1;
    }
  };

  const processSide = (sideKey, club, starters, subs, subEvents, scorers, myScore, oppScore) => {
    const isHome = sideKey === 'home';
    const clubId = club ? club.id : null;
    const subOutMinMap = new Map();
    const subInMinMap = new Map();
    (subEvents || []).forEach(ev => {
      if (!ev) return;
      const m = typeof ev.minute === 'number' ? clamp(Math.round(ev.minute), 1, fullMin - 1) : 68;
      if (ev.outPlayer && ev.outPlayer.id) subOutMinMap.set(ev.outPlayer.id, m);
      if (ev.inPlayer && ev.inPlayer.id) subInMinMap.set(ev.inPlayer.id, m);
    });

    const redMinMap = new Map();
    const yellowCntMap = new Map();
    const redCntMap = new Map();
    (yellowCardEvents || []).forEach(ev => {
      if (!ev || !ev.player || !ev.player.id) return;
      if (clubId && ev.clubId && ev.clubId !== clubId) return;
      yellowCntMap.set(ev.player.id, (yellowCntMap.get(ev.player.id) || 0) + 1);
    });
    (redCardEvents || []).forEach(ev => {
      if (!ev || !ev.player || !ev.player.id) return;
      if (clubId && ev.clubId && ev.clubId !== clubId) return;
      redCntMap.set(ev.player.id, (redCntMap.get(ev.player.id) || 0) + 1);
      if (typeof ev.minute === 'number') redMinMap.set(ev.player.id, clamp(Math.round(ev.minute), 1, fullMin));
    });

    const seen = new Set();
    const entries = [];
    const addPlayer = (p, isSub) => {
      if (!p || !p.id || seen.has(p.id)) return;
      seen.add(p.id);
      const pos = p.assignedPos || p.primaryPosition || p.preferredPosition || p.pos || 'CM';
      const group = getPosGroup(pos);
      const ovr = (typeof getPlayerOverallRating === 'function') ? getPlayerOverallRating(p) : (p.ovr || 70);
      let mins = fullMin;
      if (!isSub) {
        const outM = subOutMinMap.get(p.id);
        const redM = redMinMap.get(p.id);
        if (outM != null && redM != null) mins = Math.min(outM, redM);
        else if (outM != null) mins = outM;
        else if (redM != null) mins = redM;
      } else {
        const inM = subInMinMap.has(p.id) ? subInMinMap.get(p.id) : (typeof p.lastMatchSubMinute === 'number' ? p.lastMatchSubMinute : 68);
        const endM = redMinMap.has(p.id) ? redMinMap.get(p.id) : fullMin;
        mins = Math.max(1, endM - inM);
      }

      const yCnt = cardsMap && cardsMap[p.id] ? (cardsMap[p.id].yellow || 0) : (yellowCntMap.get(p.id) || 0);
      const rCnt = cardsMap && cardsMap[p.id] ? (cardsMap[p.id].red || 0) : (redCntMap.get(p.id) || 0);
      const isMom = Boolean(ratingRes && ratingRes.momPlayer && ratingRes.momPlayer.id === p.id);
      const rat = typeof p.lastMatchRating === 'number' ? Number(p.lastMatchRating.toFixed(1)) : null;

      const stat = {
        side: isHome ? 'h' : 'a',
        slot: typeof p.slotIndex === 'number' ? p.slotIndex : null,
        min: mins,
        isSub: isSub ? 1 : 0,
        pos,
        g: 0, a: 0, mwg: 0, pkg: 0,
        sh: 0, sot: 0, xg: 0, dr: 0,
        kp: 0, xa: 0, pa: 0, pc: 0, cr: 0, lb: 0,
        tk: 0, ic: 0, cl: 0, bl: 0, aw: 0,
        fl: 0, yc: yCnt, rc: rCnt,
        sv: 0, gc: 0, psxg: 0, pks: 0,
        rat,
        isMom: isMom ? 1 : 0
      };
      entries.push({ p, pos, group, ovr, minRatio: mins / fullMin, stat });
      playerMatchStats[p.id] = stat;
    };

    (starters || []).forEach(p => addPlayer(p, false));
    (subs || []).forEach(p => addPlayer(p, true));
    if (entries.length === 0) return;

    const entryById = new Map(entries.map(e => [e.p.id, e]));

    // 1. ゴール・アシスト・PK得点・決勝ゴール
    const sortedScorers = (scorers || []).slice().sort((a, b) => (a.minute || 0) - (b.minute || 0));
    const isWinner = myScore > oppScore;
    const winningGoalIdx = isWinner ? oppScore : -1;
    let totalGoalXg = 0;
    let attributedGoals = 0;
    sortedScorers.forEach((s, idx) => {
      if (!s) return;
      const scorerId = (s.scorer && s.scorer.id) || s.scorerId;
      const assisterId = (s.assister && s.assister.id) || s.assisterId;
      const gXg = typeof s.goalXg === 'number' ? s.goalXg : 0.24;
      if (scorerId && entryById.has(scorerId)) {
        const se = entryById.get(scorerId);
        se.stat.g += 1;
        se.stat.sot += 1;
        se.stat.sh += 1;
        se.stat.xg = Number((se.stat.xg + gXg).toFixed(2));
        totalGoalXg += gXg;
        attributedGoals += 1;
        if (s.goalType === 'penalty') se.stat.pkg += 1;
        if (idx === winningGoalIdx) se.stat.mwg += 1;
      }
      if (assisterId && entryById.has(assisterId)) {
        const ae = entryById.get(assisterId);
        ae.stat.a += 1;
        ae.stat.kp += 1;
        const aXa = Number(clamp(gXg * 0.85, 0.08, 0.65).toFixed(2));
        ae.stat.xa = Number((ae.stat.xa + aXa).toFixed(2));
      }
    });

    const teamShots = isHome ? resolvedStats.homeShots : resolvedStats.awayShots;
    const teamOnTarget = isHome ? resolvedStats.homeOnTarget : resolvedStats.awayOnTarget;
    const teamXg = isHome ? resolvedStats.homeXg : resolvedStats.awayXg;
    const teamPasses = isHome ? resolvedStats.homePasses : resolvedStats.awayPasses;
    const teamPassAcc = isHome ? resolvedStats.homePassAccuracy : resolvedStats.awayPassAccuracy;
    const teamCrosses = isHome ? resolvedStats.homeCrosses : resolvedStats.awayCrosses;
    const teamThrough = isHome ? resolvedStats.homeThroughPasses : resolvedStats.awayThroughPasses;
    const teamSaves = isHome ? resolvedStats.homeSaves : resolvedStats.awaySaves;
    const teamTackles = isHome ? resolvedStats.homeTackles : resolvedStats.awayTackles;
    const teamInterceptions = isHome ? resolvedStats.homeInterceptions : resolvedStats.awayInterceptions;
    const teamClearances = isHome ? resolvedStats.homeClearances : resolvedStats.awayClearances;
    const teamBlocks = isHome ? resolvedStats.homeBlocks : resolvedStats.awayBlocks;
    const teamFouls = isHome ? resolvedStats.homeFouls : resolvedStats.awayFouls;
    const oppXg = isHome ? resolvedStats.awayXg : resolvedStats.homeXg;

    const outfield = entries.filter(e => e.group !== 'GK');
    const gks = entries.filter(e => e.group === 'GK');
    const atkPool = outfield.length > 0 ? outfield : entries;

    // 2. 枠内シュート残余 ＆ 枠外シュート残余を配分
    const shotWeight = (e) => {
      const base = e.pos === 'CF' || e.pos === 'ST' ? 24 : (['LW', 'RW', 'WG'].includes(e.pos) ? 16 : (e.pos === 'AM' ? 14 : (['LM', 'RM', 'SM'].includes(e.pos) ? 9 : (e.pos === 'CM' ? 7 : (e.pos === 'DM' ? 3.5 : (e.group === 'DF' ? 2.2 : 0))))));
      const atk = getPlayerAttr(e.p, 'finishing', e.ovr);
      return base * Math.max(0.5, 0.65 + (atk - 65) * 0.02) * e.minRatio;
    };
    const remOnTarget = Math.max(0, teamOnTarget - attributedGoals);
    const remOffTarget = Math.max(0, teamShots - Math.max(teamOnTarget, attributedGoals));
    distributeInt(remOnTarget, atkPool, shotWeight, 'sot');
    atkPool.forEach(e => { e.stat.sh = Math.max(e.stat.sh, e.stat.sot); });
    distributeInt(remOffTarget, atkPool, shotWeight, 'sh');

    // 個人xG残余配分（非ゴールシュートに比例）
    const remXg = Math.max(0, Number((teamXg - totalGoalXg).toFixed(2)));
    if (remXg > 0) {
      let nonGoalShotWeightSum = 0;
      const ngWeights = atkPool.map(e => {
        const ngSot = Math.max(0, e.stat.sot - e.stat.g);
        const ngOff = Math.max(0, e.stat.sh - e.stat.sot);
        const w = ngSot * 2.2 + ngOff * 0.7;
        nonGoalShotWeightSum += w;
        return w;
      });
      if (nonGoalShotWeightSum > 0) {
        atkPool.forEach((e, idx) => {
          if (ngWeights[idx] <= 0) return;
          const addXg = (remXg * ngWeights[idx]) / nonGoalShotWeightSum;
          e.stat.xg = Number((e.stat.xg + addXg).toFixed(2));
        });
      }
    }

    // 3. ドリブル成功
    const teamDribbles = clamp(Math.round(8 + (teamShots * 0.35) + (rng() * 5)), 5, 22);
    distributeInt(teamDribbles, atkPool, (e) => {
      const base = ['LW', 'RW', 'WG'].includes(e.pos) ? 20 : (['CF', 'ST', 'AM'].includes(e.pos) ? 14 : (['LM', 'RM', 'SM', 'LB', 'RB', 'LWB', 'RWB'].includes(e.pos) ? 10 : (e.pos === 'CM' ? 8 : 2)));
      const drb = getPlayerAttr(e.p, 'dribbling', e.ovr);
      return base * Math.max(0.45, 0.55 + (drb - 62) * 0.025) * e.minRatio;
    }, 'dr');

    // 4. キーパス ＆ 期待アシスト (xA)
    const teamKeyPasses = Math.max(sortedScorers.filter(s => s && s.assister).length, Math.round(teamShots * 0.72 + teamThrough * 0.35));
    const existingKp = entries.reduce((acc, e) => acc + e.stat.kp, 0);
    distributeInt(Math.max(0, teamKeyPasses - existingKp), atkPool, (e) => {
      const base = e.pos === 'AM' ? 20 : (['LW', 'RW', 'WG', 'CM'].includes(e.pos) ? 14 : (['LM', 'RM', 'SM', 'LB', 'RB', 'LWB', 'RWB'].includes(e.pos) ? 11 : (e.pos === 'DM' ? 7 : (['CF', 'ST'].includes(e.pos) ? 8 : 2.5))));
      const pas = getPlayerAttr(e.p, 'passing', e.ovr);
      return base * Math.max(0.5, 0.6 + (pas - 65) * 0.022) * e.minRatio;
    }, 'kp');
    atkPool.forEach(e => {
      const extraKp = Math.max(0, e.stat.kp - e.stat.a);
      if (extraKp > 0) {
        const addXa = extraKp * (0.06 + rng() * 0.09);
        e.stat.xa = Number((e.stat.xa + addXa).toFixed(2));
      }
    });

    // 5. パス試行 ＆ パス成功
    distributeInt(teamPasses, entries, (e) => {
      const base = e.pos === 'CM' || e.pos === 'DM' ? 18 : (e.pos === 'CB' ? 15 : (['LB', 'RB', 'LWB', 'RWB', 'AM'].includes(e.pos) ? 13 : (['LM', 'RM', 'SM', 'LW', 'RW', 'WG'].includes(e.pos) ? 10 : (e.group === 'GK' ? 7 : 6))));
      return base * e.minRatio;
    }, 'pa');
    entries.forEach(e => {
      if (e.stat.pa <= 0) return;
      const pas = getPlayerAttr(e.p, 'passing', e.ovr);
      const posMod = e.pos === 'CB' || e.pos === 'DM' ? 4 : (['CF', 'ST'].includes(e.pos) ? -6 : (e.group === 'GK' ? -5 : 0));
      const pAcc = clamp(teamPassAcc + posMod + (pas - 70) * 0.22 + (rng() * 6 - 3), 52, 97);
      e.stat.pc = clamp(Math.round(e.stat.pa * (pAcc / 100)), 0, e.stat.pa);
    });

    // 6. クロス成功 ＆ ロングボール成功
    const teamCrossCompleted = Math.max(0, Math.round(teamCrosses * (0.26 + rng() * 0.14)));
    distributeInt(teamCrossCompleted, atkPool, (e) => {
      const base = ['LW', 'RW', 'WG', 'LB', 'RB', 'LWB', 'RWB', 'LM', 'RM', 'SM'].includes(e.pos) ? 18 : (e.pos === 'AM' || e.pos === 'CM' ? 5 : 1);
      return base * e.minRatio;
    }, 'cr');
    const teamLongBalls = clamp(Math.round(14 + teamPasses * 0.035), 8, 36);
    distributeInt(teamLongBalls, entries, (e) => {
      const base = e.group === 'GK' ? 16 : (e.pos === 'CB' || e.pos === 'DM' ? 13 : (e.pos === 'CM' ? 10 : (['LB', 'RB', 'LWB', 'RWB'].includes(e.pos) ? 7 : 2)));
      return base * e.minRatio;
    }, 'lb');

    // 7. 守備スタッツ（タックル・インターセプト・クリア・ブロック・空中戦）
    distributeInt(teamTackles, atkPool, (e) => {
      const base = e.pos === 'DM' ? 18 : (['LB', 'RB', 'LWB', 'RWB'].includes(e.pos) ? 16 : (e.pos === 'CB' ? 13 : (e.pos === 'CM' ? 12 : (['LM', 'RM', 'SM'].includes(e.pos) ? 8 : 4))));
      const def = getPlayerAttr(e.p, 'defending', e.ovr);
      return base * Math.max(0.5, 0.6 + (def - 65) * 0.02) * e.minRatio;
    }, 'tk');
    distributeInt(teamInterceptions, atkPool, (e) => {
      const base = e.pos === 'CB' || e.pos === 'DM' ? 18 : (['LB', 'RB', 'LWB', 'RWB', 'CM'].includes(e.pos) ? 12 : 4);
      const def = getPlayerAttr(e.p, 'defending', e.ovr);
      return base * Math.max(0.5, 0.6 + (def - 65) * 0.02) * e.minRatio;
    }, 'ic');
    distributeInt(teamClearances, entries, (e) => {
      const base = e.pos === 'CB' ? 24 : (['LB', 'RB', 'LWB', 'RWB'].includes(e.pos) ? 11 : (e.pos === 'DM' ? 8 : (e.group === 'GK' ? 6 : 2)));
      return base * e.minRatio;
    }, 'cl');
    distributeInt(teamBlocks, atkPool, (e) => {
      const base = e.pos === 'CB' ? 22 : (e.pos === 'DM' ? 12 : (['LB', 'RB', 'LWB', 'RWB'].includes(e.pos) ? 10 : 3));
      return base * e.minRatio;
    }, 'bl');
    const teamAerials = clamp(Math.round(12 + rng() * 10), 10, 26);
    distributeInt(teamAerials, atkPool, (e) => {
      const h = (e.p && typeof e.p.height === 'number') ? e.p.height : 180;
      const heightMult = clamp(0.65 + (h - 172) * 0.035, 0.45, 1.85);
      const base = e.pos === 'CB' ? 20 : (['CF', 'ST'].includes(e.pos) ? 15 : (e.pos === 'DM' ? 11 : 5));
      return base * heightMult * e.minRatio;
    }, 'aw');

    // 8. GK専用（セーブ・失点・被xG・PKセーブ）
    if (gks.length > 0) {
      const gkMinSum = gks.reduce((acc, g) => acc + g.stat.min, 0) || fullMin;
      distributeInt(teamSaves, gks, (g) => g.stat.min, 'sv');
      distributeInt(oppScore, gks, (g) => g.stat.min, 'gc');
      gks.forEach(g => {
        g.stat.psxg = Number((oppXg * (g.stat.min / gkMinSum)).toFixed(2));
      });
    }

    // 9. ファウル（カード所持者の下限を保証してから残余配分）
    let minFoulsUsed = 0;
    entries.forEach(e => {
      const minF = e.stat.yc + e.stat.rc * 2;
      if (minF > 0) {
        e.stat.fl = minF;
        minFoulsUsed += minF;
      }
    });
    const remFouls = Math.max(0, teamFouls - minFoulsUsed);
    distributeInt(remFouls, atkPool, (e) => {
      const base = e.pos === 'DM' || e.pos === 'CB' ? 15 : (['CM', 'LB', 'RB', 'LWB', 'RWB'].includes(e.pos) ? 12 : (['CF', 'ST'].includes(e.pos) ? 9 : 7));
      return base * e.minRatio;
    }, 'fl');
  };

  processSide('home', homeClub, homeStarters, homeSubs, homeSubEvents, homeScorers, homeScore, awayScore);
  processSide('away', awayClub, awayStarters, awaySubs, awaySubEvents, awayScorers, awayScore, homeScore);

  return playerMatchStats;
}

/**
 * 試合当時の先発メンバー11名の軽量スナップショットを作成（過去サマリー復元用）
 */
function buildSlimMatchLineupSnapshot(starters) {
  return (Array.isArray(starters) ? starters : []).filter(Boolean).map(p => ({
    id: p.id,
    name: p.name || '',
    squadNumber: p.squadNumber != null ? p.squadNumber : null,
    pos: p.assignedPos || p.primaryPosition || p.pos || 'CM',
    slotIndex: typeof p.slotIndex === 'number' ? p.slotIndex : null
  }));
}

if (typeof window !== 'undefined') {
  window.createEmptyPlayerExtStats = createEmptyPlayerExtStats;
  window.ensurePlayerExtStats = ensurePlayerExtStats;
  window.buildPlayerMatchStatsForMatch = buildPlayerMatchStatsForMatch;
  window.buildSlimMatchLineupSnapshot = buildSlimMatchLineupSnapshot;
}

/**
 * 大会別個人スタッツ（gameState.competitionStats[compKey]）を取得・初期化
 */
function ensureCompetitionStatsBucket(compKey) {
  if (!compKey) return null;
  if (!gameState.competitionStats || typeof gameState.competitionStats !== 'object') {
    gameState.competitionStats = {};
  }
  if (!gameState.competitionStats[compKey] || typeof gameState.competitionStats[compKey] !== 'object') {
    gameState.competitionStats[compKey] = {};
  }
  return gameState.competitionStats[compKey];
}

const COMPETITION_SHORT_LABELS = {
  d1: 'ENG-D1',
  d2: 'ENG-D2',
  d3: 'ENG-D3',
  d4: 'ENG-D4',
  leagueCup: 'L-CUP',
  nationalCup: 'E-CUP',
  leagueTrophy: 'EFT',
  championsCup: 'ECT',
  europaCup: 'EPC',
  conferenceCup: 'ECS',
  preseasonCup: 'WCT'
};

/**
 * 大会キーまたは大会オブジェクトから略称ラベル（ENG-D1 / WCT / ECT 等）を解決する
 */
function resolveCompetitionShortLabel(compKey, compObj = null) {
  if (['d1', 'd2', 'd3', 'd4'].includes(compKey) && typeof getDivisionCode === 'function') {
    return getDivisionCode(compKey);
  }
  if (typeof compKey === 'string' && compKey.startsWith('foreign:')) {
    const parts = compKey.split(':');
    const cc = String(parts[1] || '').toUpperCase();
    const sub = String(parts[2] || '').toLowerCase();
    if (/^d[1-4]$/.test(sub) && cc) {
      return `${cc}-${sub.toUpperCase()}`;
    }
    if (sub === 'lcup') {
      return 'L-CUP';
    }
    if (sub === 'cup' && cc) {
      if (typeof getCountryLeagueConfig === 'function') {
        const cfg = getCountryLeagueConfig(cc);
        if (cfg && cfg.domesticCupCode) return cfg.domesticCupCode;
      }
      const cupFallback = { ENG: 'E-CUP', ESP: 'S-CUP', ITA: 'I-CUP', GER: 'G-CUP', FRA: 'F-CUP' };
      return cupFallback[cc] || `${cc}-CUP`;
    }
  }
  if (compKey === 'nationalCup' && typeof getCountryLeagueConfig === 'function') {
    const cfg = getCountryLeagueConfig();
    if (cfg && cfg.domesticCupCode) return cfg.domesticCupCode;
  }
  if (compKey && COMPETITION_SHORT_LABELS[compKey]) {
    return COMPETITION_SHORT_LABELS[compKey];
  }
  if (compObj && compObj.code) return String(compObj.code);
  if (compObj && compObj.name) return String(compObj.name);
  return typeof getDivisionCode === 'function' ? getDivisionCode('d1') : 'ENG-D1';
}

/**
 * matchData から大会統計キー（compKey）と表示用略称（compLabel）を解決する
 */
function resolveMatchCompetitionMeta(matchData) {
  if (matchData && matchData.compKey) {
    return {
      compKey: matchData.compKey,
      compLabel: matchData.compLabel || resolveCompetitionShortLabel(matchData.compKey)
    };
  }
  const title = String((matchData && matchData.compTitle) || '');
  const code = String((matchData && matchData.compCode) || '').toUpperCase();
  if ((matchData && matchData.isPreseason) || code === 'WCT' || title.includes('WCT')) {
    return { compKey: 'preseasonCup', compLabel: 'WCT' };
  }
  if (code === 'ECT' || title.includes('ECT') || title.includes('チャンピオンズ')) {
    return { compKey: 'championsCup', compLabel: 'ECT' };
  }
  if (code === 'EPC' || title.includes('EPC') || title.includes('プレステージ')) {
    return { compKey: 'europaCup', compLabel: 'EPC' };
  }
  if (code === 'ECS' || title.includes('ECS') || title.includes('カンファレンス')) {
    return { compKey: 'conferenceCup', compLabel: 'ECS' };
  }
  if (code === 'L-CUP' || title.includes('L-CUP') || title.includes('リーグ・カップ') || title.includes('リーグカップ') || title.includes('リーグ・トロフィー')) {
    return { compKey: 'leagueCup', compLabel: 'L-CUP' };
  }
  if (code === 'EFT' || title.includes('EFT') || title.includes('フットボール・トロフィー')) {
    return { compKey: 'leagueTrophy', compLabel: 'EFT' };
  }
  const natCupCodes = ['E-CUP', 'N-CUP', 'S-CUP', 'I-CUP', 'G-CUP', 'F-CUP'];
  const matchedNatCode = natCupCodes.find(nc => code === nc || title.includes(nc));
  if (matchedNatCode || title.includes('イングランド・カップ') || title.includes('イングランドカップ') || title.includes('ナショナル・カップ') || title.includes('スペイン・カップ') || title.includes('イタリア・カップ') || title.includes('ドイツ・カップ') || title.includes('フランス・カップ')) {
    const resolvedNat = (matchedNatCode === 'N-CUP' ? 'E-CUP' : matchedNatCode) || resolveCompetitionShortLabel('nationalCup');
    return { compKey: 'nationalCup', compLabel: resolvedNat };
  }
  const divMatch = title.match(/\b((?:ENG|ESP|ITA|GER|FRA)-D([1-4]))\b/i);
  if (divMatch) {
    return { compKey: `d${divMatch[2]}`, compLabel: divMatch[1].toUpperCase() };
  }
  const playerDiv = typeof getPlayerDivision === 'function' ? getPlayerDivision() : 'd1';
  return { compKey: playerDiv, compLabel: resolveCompetitionShortLabel(playerDiv) };
}

/**
 * 試合タイトル文字列が「大会の決勝戦（優勝決定戦）」を指すか厳密に判定する
 * （準々決勝・準決勝・決勝T・プレーオフの誤判定を防止）
 */
function isTournamentFinalTitle(titleStr) {
  const t = String(titleStr || '').trim();
  if (!t) return false;
  if (/(?:プレーオフ|準々決勝|準決勝|決勝T|決勝トーナメント)/.test(t)) return false;
  return /(?:^|[\s・])決勝(?:戦)?$/.test(t);
}

/**
 * matchData またはタイトルから「大会決勝戦（優勝決定戦）」かどうかを厳密に判定する
 */
function isTournamentFinalMatch(matchOrTitle) {
  if (!matchOrTitle) return false;
  if (typeof matchOrTitle === 'string') return isTournamentFinalTitle(matchOrTitle);
  if (typeof matchOrTitle.isTournamentFinal === 'boolean') {
    return matchOrTitle.isTournamentFinal;
  }
  const title = matchOrTitle.compTitle || matchOrTitle.title || '';
  if (String(title).includes('プレーオフ')) return false;
  if (matchOrTitle.roundKey === 'FINAL' || matchOrTitle.week === 'FINAL') return true;
  return isTournamentFinalTitle(title);
}

/**
 * 公式戦出場数（+1）および自クラブ選手のポジション特訓進捗（+15%・習得判定）を一括反映
 */
function applyOfficialAppearancesAndTraining(club, starters = [], playedSubs = [], options = {}) {
  const { recordOfficial = true, applyTraining = true } = options;
  if (!club) return;

  const advancePosTraining = (p) => {
    if (!applyTraining || !club.isPlayer || !p || !p.positionTraining || !p.positionTraining.active || !p.positionTraining.targetPos) return;
    p.positionTraining.progress = Math.min(100, (p.positionTraining.progress || 0) + 15);
    if (p.positionTraining.progress >= 100) {
      const tPos = p.positionTraining.targetPos;
      const mode = p.positionTraining.mode || 'sub';
      if (!Array.isArray(p.secondaryPositions)) p.secondaryPositions = [];
      if (!Array.isArray(p.majorPositions)) {
        const pri = p.primaryPosition || p.preferredPosition || p.pos;
        p.majorPositions = [pri];
      }
      if (!Array.isArray(p.mainPositions)) p.mainPositions = [...(p.majorPositions || [p.pos])];
      if (!Array.isArray(p.subPositions)) p.subPositions = [...(p.secondaryPositions || [])];
      if (mode === 'major') {
        if (!p.majorPositions.includes(tPos)) p.majorPositions.push(tPos);
        if (!p.mainPositions.includes(tPos)) p.mainPositions.push(tPos);
        p.secondaryPositions = p.secondaryPositions.filter(pos => pos !== tPos);
        p.subPositions = p.subPositions.filter(pos => pos !== tPos);
        addDailyLog(`【適性習得報告】実戦経験を経て、#${p.squadNumber || '-'} ${p.name} が [${tPos}] を本職水準で完全にモノにしました。`);
      } else {
        if (!p.secondaryPositions.includes(tPos)) p.secondaryPositions.push(tPos);
        if (!p.subPositions.includes(tPos)) p.subPositions.push(tPos);
        addDailyLog(`【適性習得報告】#${p.squadNumber || '-'} ${p.name} が実戦を通じて [${tPos}] でのプレー感覚を掴み、サブポジションとして起用可能な水準に達しました。`);
      }
      p.majorPositions = p.mainPositions;
      p.secondaryPositions = p.subPositions;
      p.positionTrainingCount = (p.positionTrainingCount || 0) + 1;
      p.positionTraining = null;
    }
  };

  const bumpApps = (p) => {
    if (!recordOfficial || !p) return;
    p.appearances = (p.appearances || 0) + 1;
    if (typeof recordPlayerSeasonClubAppearance === 'function' && club && club.id) {
      recordPlayerSeasonClubAppearance(p, club.id);
    }
    if (typeof recordPlayerClubStintDelta === 'function' && club && club.id) {
      recordPlayerClubStintDelta(p, club, club.name, { appearances: 1 });
    }
    if (typeof p.assists !== 'number') p.assists = 0;
    if (!p.careerStats) p.careerStats = { appearances: 0, goals: 0, assists: 0 };
    if (typeof p.careerStats.assists !== 'number') p.careerStats.assists = 0;
    p.careerStats.appearances = (p.careerStats.appearances || 0) + 1;
  };

  const seenAppIds = new Set();
  (starters || []).forEach(p => {
    if (p && p.id != null) {
      if (seenAppIds.has(p.id)) return;
      seenAppIds.add(p.id);
    }
    bumpApps(p);
    advancePosTraining(p);
  });
  (playedSubs || []).forEach(p => {
    if (p && p.id != null) {
      if (seenAppIds.has(p.id)) return;
      seenAppIds.add(p.id);
    }
    bumpApps(p);
  });
}
/**
 * カップ戦・欧州戦・2部背景進行用のスコアラー＆アシスター自動選定
 */
/**
 * ポジション別の現実的な得点確率と決定力・戦術に応じた重み付き得点者選出
 */
function selectWeightedMatchScorer(starters, rawTactic = 'balanced') {
  if (!Array.isArray(starters) || starters.length === 0) return null;
  const tactic = typeof normalizeTacticKey === 'function' ? normalizeTacticKey(rawTactic) : (rawTactic || 'balanced');
  const candidates = starters.filter(p => {
    if (!p) return false;
    const pos = p.assignedPos || p.primaryPosition || p.pos;
    return pos !== 'GK' && (typeof POS_ROLE_GROUP === 'undefined' || POS_ROLE_GROUP[pos] !== 'GK');
  });
  const pool = candidates.length > 0 ? candidates : starters;

  const basePosWeight = {
    CF: 16.5, ST: 16.5,
    LW: 17.5, RW: 17.5, WG: 17.5,
    AM: 14.5,
    LM: 10.5, RM: 10.5, SM: 10.5,
    CM: 8.5,
    DM: 4.0,
    CB: 3.5,
    LB: 3.0, RB: 3.0, LWB: 3.2, RWB: 3.2, SB: 3.0
  };

  let totalWeight = 0;
  const weights = pool.map(p => {
    const pos = p.assignedPos || p.primaryPosition || p.pos || 'CM';
    const roleGroup = (typeof POS_ROLE_GROUP !== 'undefined' && POS_ROLE_GROUP[pos]) ? POS_ROLE_GROUP[pos] : 'MF';
    let w = basePosWeight[pos];
    if (typeof w !== 'number') {
      w = roleGroup === 'FW' ? 16.5 : (roleGroup === 'DF' ? 3.0 : 7.5);
    }

    if (tactic === 'counter') {
      if (['LW', 'RW', 'WG'].includes(pos)) w *= 1.15;
      else if (roleGroup === 'FW') w *= 1.08;
      else if (pos === 'AM') w *= 1.08;
    } else if (tactic === 'wingplay') {
      if (['LW', 'RW', 'WG', 'LM', 'RM', 'SM', 'LWB', 'RWB'].includes(pos)) w *= 1.18;
    } else if (tactic === 'gegenpress') {
      if (roleGroup === 'FW') w *= 1.05;
      else if (pos === 'AM' || pos === 'CM') w *= 1.10;
    } else if (tactic === 'possession') {
      if (pos === 'AM' || pos === 'CM') w *= 1.14;
      else if (['LW', 'RW', 'WG'].includes(pos)) w *= 1.06;
    }

    const isSubPlayer = typeof p._subWeightMul === 'number' && p._subWeightMul < 1.0;
    const roleEval = typeof getPlayerMatchRoleEval === 'function'
      ? getPlayerMatchRoleEval(p, { slot: pos, tactic, isSub: isSubPlayer, includeCondition: false })
      : null;
    const playerOvr = roleEval ? roleEval.effOvr : ((typeof getPlayerOverallRating === 'function') ? getPlayerOverallRating(p) : (typeof p.ovr === 'number' ? p.ovr : 70));
    const atkVal = roleEval ? roleEval.atk : (typeof getPlayerAttackEval === 'function' ? getPlayerAttackEval(p, pos) : playerOvr);
    const effFin = roleEval ? roleEval.effAttrs.finishing : atkVal;
    const skillVal = playerOvr * 0.40 + atkVal * 0.35 + effFin * 0.25;
    const pTraits = Array.isArray(p.traits) ? p.traits : [];
    let traitScorerMult = 1.0;
    if (pTraits.includes('決定力の鬼')) traitScorerMult *= 1.12;
    if (pTraits.includes('ラインブレイカー') && (roleGroup === 'FW' || pos === 'AM')) traitScorerMult *= 1.08;
    if (pTraits.includes('ワンタッチシュート') || pTraits.includes('アクロバティックシュート')) traitScorerMult *= 1.06;
    if (pTraits.includes('ミドルシューター') || pTraits.includes('コントロールカーブ')) traitScorerMult *= 1.05;
    if (isSubPlayer && pTraits.includes('スーパーサブ')) traitScorerMult *= 1.25;
    const attrFactor = Math.max(0.72, Math.min(1.30, 0.78 + (skillVal - 74) * 0.020));
    const subMul = (typeof p._subWeightMul === 'number') ? p._subWeightMul : 1.0;
    const finalW = Math.max(0.1, w * attrFactor * traitScorerMult * subMul);
    totalWeight += finalW;
    return finalW;
  });

  if (totalWeight <= 0) return pool[0];
  let r = Math.random() * totalWeight;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

const ASSIST_POSITION_WEIGHTS = {
  AM: 18,
  LW: 15, RW: 15, WG: 15,
  LM: 12, RM: 12, SM: 12,
  CM: 11,
  LWB: 8.5, RWB: 8.5,
  LB: 7.5, RB: 7.5, SB: 7.5,
  CF: 6.0, ST: 6.0, FW: 6.0,
  DM: 5.0,
  CB: 1.8, DF: 2.5
};

/**
 * 選手ポジション・戦術・OVRに基づく重み付きアシスト選手選出
 */
function selectWeightedMatchAssister(pool, scorer, rawTactic = 'balanced') {
  if (!Array.isArray(pool) || pool.length === 0) return null;
  const tactic = typeof normalizeTacticKey === 'function' ? normalizeTacticKey(rawTactic) : (rawTactic || 'balanced');
  const cands = pool.filter(p => p && (!scorer || p.id !== scorer.id) && (p.assignedPos || p.pos) !== 'GK');
  if (cands.length === 0) return null;

  let totalW = 0;
  const weights = cands.map(p => {
    const pos = p.assignedPos || p.primaryPosition || p.pos || 'CM';
    let baseW = ASSIST_POSITION_WEIGHTS[pos] ?? 6.0;
    if (tactic === 'wingplay' && ['LW', 'RW', 'WG', 'LM', 'RM', 'SM', 'LB', 'RB', 'LWB', 'RWB', 'SB'].includes(pos)) {
      baseW *= 1.35;
    } else if (tactic === 'possession' && (pos === 'AM' || pos === 'CM')) {
      baseW *= 1.12;
    }
    const eff = typeof getMatchEffectiveAttributes === 'function'
      ? getMatchEffectiveAttributes(p, { slot: pos, tactic, includeCondition: false })
      : null;
    const ovr = typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(p) : (typeof p.ovr === 'number' ? p.ovr : 70);
    const passDri = eff ? (eff.effAttrs.passing * 0.65 + eff.effAttrs.dribbling * 0.35) : ovr;
    const pTraits = Array.isArray(p.traits) ? p.traits : [];
    let traitAssistMult = 1.0;
    if (pTraits.includes('チャンスメイカー')) traitAssistMult *= 1.12;
    if (pTraits.includes('スルーパス')) traitAssistMult *= 1.10;
    if (pTraits.includes('ピンポイントクロス')) traitAssistMult *= (tactic === 'wingplay' ? 1.16 : 1.09);
    if (pTraits.includes('高精度キッカー') || pTraits.includes('ワンタッチパス')) traitAssistMult *= 1.06;
    const skillMult = clamp(0.70 + (((ovr * 0.45 + passDri * 0.55) - 70) * 0.025), 0.65, 1.38);
    const w = Math.max(0.2, baseW * skillMult * traitAssistMult);
    totalW += w;
    return w;
  });

  if (totalW <= 0) return cands[0];
  let r = Math.random() * totalW;
  for (let i = 0; i < cands.length; i++) {
    r -= weights[i];
    if (r <= 0) return cands[i];
  }
  return cands[cands.length - 1];
}

function generateScorersForQuickMatch(homeClub, awayClub, homeScore, awayScore, options = {}) {
  const { recordOfficial = true, homeSubs = [], awaySubs = [] } = options;
  const homeStarters = ensureClubStartersForMatch(homeClub);
  const awayStarters = ensureClubStartersForMatch(awayClub);

  const pickScorer = (pool, club) => selectWeightedMatchScorer(pool, club && club.tactic);

  const pickAssister = (pool, scorer, club) => {
    if (Math.random() > 0.72) return null;
    return selectWeightedMatchAssister(pool, scorer, club && club.tactic);
  };

  const simResOpt = options.simResult || null;
  const buildSideQuickScorers = (starters, subs, totalScore, club, ftScore = null, sideKey = 'home') => {
    const list = [];
    const regLimit = (ftScore != null && ftScore >= 0) ? Math.min(totalScore, ftScore) : totalScore;
    const simGoalEvs = (simResOpt && Array.isArray(simResOpt.events))
      ? simResOpt.events.filter(ev => ev && ev.type === 'goal' && ev.side === sideKey)
      : [];
    const simMeta = simResOpt ? (sideKey === 'away' ? simResOpt.awayMeta : simResOpt.homeMeta) : null;
    for (let i = 0; i < totalScore; i++) {
      const isEtGoal = (ftScore != null && i >= regLimit);
      const simEv = (!isEtGoal && simGoalEvs[i]) ? simGoalEvs[i] : null;
      const goalBins = (typeof MATCH_PATTERN_MODEL !== 'undefined' && MATCH_PATTERN_MODEL && MATCH_PATTERN_MODEL.goalMinuteBins5)
        ? MATCH_PATTERN_MODEL.goalMinuteBins5
        : null;
      const minute = isEtGoal
        ? randInt(91, 120)
        : (simEv
          ? Math.max(1, Math.min(90, Number(simEv.minute) || (Math.floor((Number(simEv.t) || 0) / 60) + 1)))
          : sampleMinuteFrom5MinBins(goalBins, 2, 89));
      const activePool = (minute >= 65 && Array.isArray(subs) && subs.length > 0)
        ? [...starters.slice(0, Math.max(6, 11 - subs.length)), ...subs]
        : starters;
      let p = null;
      if (simEv && simEv.actorId != null) {
        p = activePool.find(x => x && String(x.id) === String(simEv.actorId))
          || starters.find(x => x && String(x.id) === String(simEv.actorId))
          || null;
        if (!p && Array.isArray(simMeta)) {
          const mIdx = simMeta.findIndex(m => m && String(m.id) === String(simEv.actorId));
          if (mIdx >= 0 && starters[mIdx]) p = starters[mIdx];
        }
      }
      if (!p) p = pickScorer(activePool, club);
      let gMeta = pickWeightedGoalType(club && club.tactic, p, simEv
        ? { simShotKind: simEv.shotKind || 'open', excludePenalty: simEv.shotKind !== 'pk' }
        : {});
      if (!simEv && gMeta.goalType === 'penalty') {
        // 物理シムを経由しないクイック試合のPK得点のみチームのPKキッカー（DF除外）へ差し替え
        const pkPlayer = resolveClubPkKicker(club, activePool);
        if (pkPlayer) p = pkPlayer;
      }
      const assister = gMeta.noAssist ? null : pickAssister(activePool, p, club);
      if (recordOfficial) {
        if (p) {
          p.goals = (p.goals || 0) + 1;
          if (!p.careerStats) p.careerStats = { appearances: p.appearances || 0, goals: 0, assists: p.assists || 0 };
          p.careerStats.goals = (p.careerStats.goals || 0) + 1;
          if (typeof recordPlayerClubStintDelta === 'function' && club && club.id) {
            recordPlayerClubStintDelta(p, club, club.name, { goals: 1 });
          }
        }
        if (assister) {
          assister.assists = (assister.assists || 0) + 1;
          if (!assister.careerStats) assister.careerStats = { appearances: assister.appearances || 0, goals: assister.goals || 0, assists: 0 };
          assister.careerStats.assists = (assister.careerStats.assists || 0) + 1;
          if (typeof recordPlayerClubStintDelta === 'function' && club && club.id) {
            recordPlayerClubStintDelta(assister, club, club.name, { assists: 1 });
          }
        }
      }
      if (p) list.push({
        minute,
        scorer: p,
        assister,
        name: p.name,
        isExtraTime: isEtGoal,
        goalType: gMeta.goalType,
        goalTag: gMeta.goalTag,
        goalPhrase: gMeta.goalPhrase,
        goalXg: gMeta.goalXg
      });
    }
    list.sort((a, b) => a.minute - b.minute);
    return list;
  };

  const ftH = (options.ftHomeScore != null) ? options.ftHomeScore : null;
  const ftA = (options.ftAwayScore != null) ? options.ftAwayScore : null;
  const homeScorers = buildSideQuickScorers(homeStarters, homeSubs, homeScore, homeClub, ftH, 'home');
  const awayScorers = buildSideQuickScorers(awayStarters, awaySubs, awayScore, awayClub, ftA, 'away');
  return { homeScorers, awayScorers };
}

/**
 * 1試合分の選手スタッツを指定大会（compKey）の個人スタッツ台帳へ記録する
 */
function recordCompetitionPlayerMatchStats(compKey, homeClub, awayClub, homeStarters, awayStarters, homeSubs, awaySubs, homeScore, awayScore, homeScorers, awayScorers, ratingRes, cardsMap = null, playerMatchStats = null) {
  const bucket = ensureCompetitionStatsBucket(compKey);
  if (!bucket) return;

  const DEFENDER_POSITIONS = ['GK', 'CB', 'LB', 'RB', 'LWB', 'RWB'];
  const isDefOrGk = (p) => {
    const pos = p.assignedPos || p.primaryPosition || p.preferredPosition || p.pos;
    return DEFENDER_POSITIONS.includes(pos) || POS_ROLE_GROUP[pos] === 'GK' || POS_ROLE_GROUP[pos] === 'DF';
  };

  const getOrCreateEntry = (p, club) => {
    const pid = p.id;
    if (!bucket[pid]) {
      bucket[pid] = {
        id: pid,
        name: p.name,
        fullName: p.fullName || p.name,
        nationality: p.nationality || null,
        pos: p.primaryPosition || p.preferredPosition || p.pos || 'MF',
        squadNumber: p.squadNumber || null,
        clubId: club ? club.id : null,
        clubName: club ? club.name : '不明',
        isPlayerClub: Boolean(club && club.isPlayer),
        apps: 0,
        ratedApps: 0,
        goals: 0,
        assists: 0,
        totalRating: 0,
        cleanSheets: 0,
        momCount: 0,
        yellowCards: 0,
        redCards: 0,
        ...createEmptyPlayerExtStats()
      };
    } else if (club) {
      bucket[pid].clubId = club.id;
      bucket[pid].clubName = club.name;
      bucket[pid].isPlayerClub = Boolean(club.isPlayer);
      bucket[pid].name = p.name || bucket[pid].name;
      if (p.fullName) bucket[pid].fullName = p.fullName;
      if (p.nationality) bucket[pid].nationality = p.nationality;
    }
    return bucket[pid];
  };

  const safeNum = (v) => (typeof v === 'number' && Number.isFinite(v)) ? v : 0;

  const recordSide = (club, starters, subs, conceded, scorers) => {
    const seenPlayedIds = new Set();
    const allPlayed = [...(starters || []).map(p => ({ p, isStarter: true })), ...(subs || []).map(p => ({ p, isStarter: false }))];
    allPlayed.forEach(({ p, isStarter }) => {
      if (!p || !p.id || seenPlayedIds.has(p.id)) return;
      seenPlayedIds.add(p.id);
      const entry = getOrCreateEntry(p, club);
      entry.apps = safeNum(entry.apps) + 1;
      if (p.lastMatchRating !== null) {
        const rat = typeof p.lastMatchRating === 'number' && Number.isFinite(p.lastMatchRating) ? p.lastMatchRating : (isStarter ? 6.7 : 6.6);
        entry.totalRating = Number((safeNum(entry.totalRating) + rat).toFixed(2));
        entry.ratedApps = safeNum(entry.ratedApps) + 1;
      }
      if (isStarter && conceded === 0 && isDefOrGk(p)) entry.cleanSheets = safeNum(entry.cleanSheets) + 1;
      if (ratingRes && ratingRes.momPlayer && ratingRes.momPlayer.id === p.id) entry.momCount = safeNum(entry.momCount) + 1;
      if (cardsMap && cardsMap[p.id]) {
        entry.yellowCards = safeNum(entry.yellowCards) + safeNum(cardsMap[p.id].yellow);
        entry.redCards = safeNum(entry.redCards) + safeNum(cardsMap[p.id].red);
      }
      if (playerMatchStats && playerMatchStats[p.id]) {
        _applyPlayerMatchStatToBucket(entry, playerMatchStats[p.id]);
      }
    });
    (scorers || []).forEach(s => {
      if (s && s.scorer && s.scorer.id) {
        const scEntry = getOrCreateEntry(s.scorer, club);
        scEntry.goals = safeNum(scEntry.goals) + 1;
      }
      if (s && s.assister && s.assister.id) {
        const asEntry = getOrCreateEntry(s.assister, club);
        asEntry.assists = safeNum(asEntry.assists) + 1;
      }
    });
  };

  recordSide(homeClub, homeStarters, homeSubs, awayScore, homeScorers);
  recordSide(awayClub, awayStarters, awaySubs, homeScore, awayScorers);
}

/**
 * クイックシミュレーション試合の選手個人スタッツ一括算出＆大会記録
 */
function simulateAndRecordQuickMatchPlayerStats(compKey, homeClub, awayClub, homeScore, awayScore, options = {}) {
  const { recordOfficial = true, applyTraining = false } = options;
  if (!homeClub || !awayClub) {
    return { homeScorers: [], awayScorers: [], momPlayer: null, momClub: homeClub, momRating: '7.5' };
  }

  const compCat = typeof resolveDisciplineCategory === 'function' ? resolveDisciplineCategory(compKey || 'd1') : 'league';
  const preSuspendedIds = new Set();
  if (recordOfficial) {
    [homeClub, awayClub].forEach(c => {
      if (c && Array.isArray(c.players)) {
        c.players.forEach(p => {
          if (typeof isPlayerSuspendedForComp === 'function' && isPlayerSuspendedForComp(p, compCat)) {
            preSuspendedIds.add(p.id);
          }
        });
      }
    });
  }

  const homeStarters = ensureClubStartersForMatch(homeClub);
  const awayStarters = ensureClubStartersForMatch(awayClub);
  const homeBenchLimit = typeof getEffectiveBenchLimit === 'function' ? getEffectiveBenchLimit(homeClub) : 9;
  const awayBenchLimit = typeof getEffectiveBenchLimit === 'function' ? getEffectiveBenchLimit(awayClub) : 9;
  const getBenchForQuick = (c, starters, limit) => {
    const starterIds = new Set((starters || []).filter(Boolean).map(p => p.id));
    const elig = (c.players || []).filter(p => p && !p.isStarter && !starterIds.has(p.id) && !p.isRetired && !(p.loanStatus && p.loanStatus.isLoanOut) && !p.onIntlDuty && !(typeof isPlayerSuspendedForComp === 'function' && isPlayerSuspendedForComp(p, compCat)));
    const benchSet = elig.filter(p => p.isBench !== false);
    const reserveSet = elig.filter(p => p.isBench === false);
    return benchSet.concat(reserveSet).slice(0, limit);
  };
  const homeBench = getBenchForQuick(homeClub, homeStarters, homeBenchLimit);
  const awayBench = getBenchForQuick(awayClub, awayStarters, awayBenchLimit);
  const homeSubRes = typeof executeAutoSubstitutions === 'function' ? executeAutoSubstitutions(homeClub, homeStarters, homeBench, 62, homeScore - awayScore, homeClub.subPolicy, 0) : { subsIn: [] };
  const awaySubRes = typeof executeAutoSubstitutions === 'function' ? executeAutoSubstitutions(awayClub, awayStarters, awayBench, 62, awayScore - homeScore, awayClub.subPolicy, 0) : { subsIn: [] };
  const homeSubs = homeSubRes.subsIn || [];
  const awaySubs = awaySubRes.subsIn || [];

  applyOfficialAppearancesAndTraining(homeClub, homeStarters, homeSubs, { recordOfficial, applyTraining });
  applyOfficialAppearancesAndTraining(awayClub, awayStarters, awaySubs, { recordOfficial, applyTraining });

  const { homeScorers, awayScorers } = generateScorersForQuickMatch(homeClub, awayClub, homeScore, awayScore, {
    recordOfficial,
    homeSubs,
    awaySubs,
    ftHomeScore: options.ftHomeScore != null ? options.ftHomeScore : null,
    ftAwayScore: options.ftAwayScore != null ? options.ftAwayScore : null,
    simResult: options.simResult || null
  });

  const DEFENDER_POSITIONS = ['GK', 'CB', 'LB', 'RB', 'LWB', 'RWB'];
  const isDefOrGk = (p) => {
    const pos = p.assignedPos || p.primaryPosition || p.preferredPosition || p.pos;
    return DEFENDER_POSITIONS.includes(pos) || POS_ROLE_GROUP[pos] === 'GK' || POS_ROLE_GROUP[pos] === 'DF';
  };
  if (recordOfficial) {
    if (awayScore === 0) {
      homeStarters.forEach(p => {
        if (isDefOrGk(p)) {
          p.cleanSheets = (p.cleanSheets || 0) + 1;
          if (!p.careerStats) p.careerStats = { appearances: p.appearances || 0, goals: p.goals || 0, assists: p.assists || 0, cleanSheets: 0 };
          p.careerStats.cleanSheets = (p.careerStats.cleanSheets || 0) + 1;
          if (typeof recordPlayerClubStintDelta === 'function' && homeClub && homeClub.id) {
            recordPlayerClubStintDelta(p, homeClub, homeClub.name, { cleanSheets: 1 });
          }
        }
      });
    }
    if (homeScore === 0) {
      awayStarters.forEach(p => {
        if (isDefOrGk(p)) {
          p.cleanSheets = (p.cleanSheets || 0) + 1;
          if (!p.careerStats) p.careerStats = { appearances: p.appearances || 0, goals: p.goals || 0, assists: p.assists || 0, cleanSheets: 0 };
          p.careerStats.cleanSheets = (p.careerStats.cleanSheets || 0) + 1;
          if (typeof recordPlayerClubStintDelta === 'function' && awayClub && awayClub.id) {
            recordPlayerClubStintDelta(p, awayClub, awayClub.name, { cleanSheets: 1 });
          }
        }
      });
    }
  }

  const cardsMap = {};
  const yellowCardEvents = [];
  const redCardEvents = [];
  const hasForcedHomeRedProp = Object.prototype.hasOwnProperty.call(options || {}, 'homeRedCard');
  const hasForcedAwayRedProp = Object.prototype.hasOwnProperty.call(options || {}, 'awayRedCard');
  const buildQuickCardPoolAtMinute = (starters, subEvents, minute = null, forRedCard = false) => {
    const events = Array.isArray(subEvents) ? subEvents : [];
    const outMinById = new Map();
    const inEntries = [];
    events.forEach(ev => {
      if (!ev) return;
      const evMin = typeof ev.minute === 'number' ? ev.minute : 68;
      if (ev.outPlayer && ev.outPlayer.id) outMinById.set(ev.outPlayer.id, evMin);
      if (ev.inPlayer && ev.inPlayer.id) inEntries.push({ player: ev.inPlayer, inMin: evMin });
    });
    const merged = [];
    const pushUnique = (p) => { if (p && p.id && !merged.some(x => x && x.id === p.id)) merged.push(p); };
    if (forRedCard) {
      // 退場対象は「この試合で交代OUTされないスタメン」または「退場時刻より前に途中出場済みの選手」に限定
      // （退場した選手がそれより後に交代OUTされる矛盾を根本防止）
      (starters || []).forEach(p => {
        if (!p || !p.id) return;
        if (outMinById.has(p.id)) return;
        pushUnique(p);
      });
      if (minute !== null) {
        inEntries.forEach(e => {
          if (e.inMin < minute) pushUnique(e.player);
        });
      }
    } else if (minute === null) {
      (starters || []).forEach(pushUnique);
      inEntries.forEach(e => pushUnique(e.player));
    } else {
      (starters || []).forEach(p => {
        if (!p || !p.id) return;
        const outMin = outMinById.get(p.id);
        if (outMin !== undefined && outMin <= minute) return;
        pushUnique(p);
      });
      inEntries.forEach(e => {
        if (e.inMin <= minute) pushUnique(e.player);
      });
    }
    const nonGk = merged.filter(p => p && (p.assignedPos || p.pos) !== 'GK');
    return nonGk.length > 0 ? nonGk : merged.filter(Boolean);
  };
  const simQuickCards = (starters, subEvents, club, hasForcedProp = false, forcedRed = false, forcedRedMinute = null) => {
    const cardWeights = [48, 36, 13, 3];
    const numYellow = typeof avatarWeightedPick === 'function' ? avatarWeightedPick(cardWeights, Math.random) : randInt(0, 1);
    const outIdSet = new Set((subEvents || []).map(ev => ev && ev.outPlayer && ev.outPlayer.id).filter(Boolean));
    const inMinById = new Map();
    (subEvents || []).forEach(ev => {
      if (ev && ev.inPlayer && ev.inPlayer.id) inMinById.set(ev.inPlayer.id, typeof ev.minute === 'number' ? ev.minute : 68);
    });
    const pool = buildQuickCardPoolAtMinute(starters, subEvents, null, false);
    const redEligibleBase = buildQuickCardPoolAtMinute(starters, subEvents, forcedRedMinute, true);
    const forcedMinutePool = (forcedRed && forcedRedMinute != null)
      ? (redEligibleBase.length > 0 ? redEligibleBase : buildQuickCardPoolAtMinute(starters, subEvents, forcedRedMinute, false))
      : (redEligibleBase.length > 0 ? redEligibleBase : pool);
    const sentOffIds = new Set();
    let hasRed = false;
    for (let c = 0; c < numYellow; c++) {
      const rawCand = (forcedRed && !hasRed && c === numYellow - 1) ? forcedMinutePool : pool;
      const avail = rawCand.filter(p => p && p.id && !sentOffIds.has(p.id));
      if (avail.length === 0) break;
      const target = avail[randInt(0, avail.length - 1)];
      if (target && target.id) {
        if (!cardsMap[target.id]) cardsMap[target.id] = { yellow: 0, red: 0 };
        cardsMap[target.id].yellow += 1;
        // 2枚目イエロー退場時：交代OUT予定の選手・退場時刻未出場の途中IN選手は退場させない
        if (cardsMap[target.id].yellow >= 2) {
          const isOutSubbed = outIdSet.has(target.id);
          const inMin = inMinById.get(target.id);
          const violatesForcedMin = Boolean(forcedRed && !hasRed && forcedRedMinute != null && inMin !== undefined && inMin >= forcedRedMinute);
          if (isOutSubbed || violatesForcedMin || (forcedRed && !hasRed && !forcedMinutePool.some(x => x && x.id === target.id))) {
            cardsMap[target.id].yellow -= 1;
            continue;
          }
        }
        yellowCardEvents.push({ minute: null, clubId: club ? club.id : null, player: target });
        if (recordOfficial) {
          target.yellowCards = (target.yellowCards || 0) + 1;
          if (!target.careerStats) target.careerStats = { appearances: target.appearances || 0, goals: target.goals || 0, assists: target.assists || 0 };
          target.careerStats.yellowCards = (target.careerStats.yellowCards || 0) + 1;
        }
        // イエロー2枚目は退場（レッドカード付与）
        if (cardsMap[target.id].yellow >= 2 && !sentOffIds.has(target.id)) {
          sentOffIds.add(target.id);
          hasRed = true;
          cardsMap[target.id].red += 1;
          const inMin = inMinById.get(target.id);
          const resolvedRedMin = (forcedRed && forcedRedMinute != null)
            ? forcedRedMinute
            : (inMin !== undefined ? clamp(inMin + randInt(3, 18), Math.min(89, inMin + 1), 89) : null);
          redCardEvents.push({
            minute: resolvedRedMin,
            clubId: club ? club.id : null,
            player: target,
            isSecondYellow: true
          });
          if (recordOfficial) {
            target.redCards = (target.redCards || 0) + 1;
            if (!target.careerStats) target.careerStats = { appearances: target.appearances || 0, goals: target.goals || 0, assists: target.assists || 0 };
            target.careerStats.redCards = (target.careerStats.redCards || 0) + 1;
          }
        }
      }
    }
    const shouldDirectRed = hasForcedProp ? (forcedRed && !hasRed) : (!hasRed && Math.random() < 0.02);
    if (shouldDirectRed) {
      const redMin = forcedRedMinute != null ? forcedRedMinute : null;
      const avail = buildQuickCardPoolAtMinute(starters, subEvents, redMin, true).filter(p => p && p.id && !sentOffIds.has(p.id));
      const fallbackAvail = avail.length > 0
        ? avail
        : buildQuickCardPoolAtMinute(starters, subEvents, redMin, false).filter(p => p && p.id && !sentOffIds.has(p.id) && !outIdSet.has(p.id));
      const finalAvail = fallbackAvail.length > 0 ? fallbackAvail : pool.filter(p => p && p.id && !sentOffIds.has(p.id));
      if (finalAvail.length > 0) {
        const target = finalAvail[randInt(0, finalAvail.length - 1)];
        if (target && target.id) {
          sentOffIds.add(target.id);
          if (!cardsMap[target.id]) cardsMap[target.id] = { yellow: 0, red: 0 };
          cardsMap[target.id].red += 1;
          redCardEvents.push({ minute: redMin, clubId: club ? club.id : null, player: target, isSecondYellow: false });
          if (recordOfficial) {
            target.redCards = (target.redCards || 0) + 1;
            if (!target.careerStats) target.careerStats = { appearances: target.appearances || 0, goals: target.goals || 0, assists: target.assists || 0 };
            target.careerStats.redCards = (target.careerStats.redCards || 0) + 1;
          }
        }
      }
    }
  };
  simQuickCards(homeStarters, homeSubRes.subEvents || [], homeClub, hasForcedHomeRedProp, Boolean(options.homeRedCard), options.homeRedMinute != null ? options.homeRedMinute : null);
  simQuickCards(awayStarters, awaySubRes.subEvents || [], awayClub, hasForcedAwayRedProp, Boolean(options.awayRedCard), options.awayRedMinute != null ? options.awayRedMinute : null);

  if (recordOfficial && typeof applyPostMatchDiscipline === 'function') {
    applyPostMatchDiscipline(compCat, homeClub, awayClub, [...homeStarters, ...homeSubs], [...awayStarters, ...awaySubs], cardsMap, preSuspendedIds);
  }

  const resolvedWeek = options.week != null ? options.week : 0;
  const quickDetailTeamStats = buildDetailedMatchTeamStats({
    homeClub,
    awayClub,
    homeScore,
    awayScore,
    homeScorers,
    awayScorers,
    yellowCardEvents,
    redCardEvents,
    homePossession: options.homePossession,
    homeShots: options.homeShots,
    awayShots: options.awayShots,
    homeOnTarget: options.homeOnTarget,
    awayOnTarget: options.awayOnTarget,
    homeXg: options.homeXg,
    awayXg: options.awayXg,
    simResult: options.simResult || null,
    compKey: compKey || 'd1',
    week: resolvedWeek
  });
  const playerMatchStats = buildPlayerMatchStatsForMatch({
    homeClub,
    awayClub,
    homeStarters,
    awayStarters,
    homeSubs,
    awaySubs,
    homeSubEvents: homeSubRes.subEvents || [],
    awaySubEvents: awaySubRes.subEvents || [],
    homeScore,
    awayScore,
    homeScorers,
    awayScorers,
    yellowCardEvents,
    redCardEvents,
    cardsMap,
    ratingRes: null,
    dStats: quickDetailTeamStats,
    isExtraTime: Boolean(options.isExtraTime),
    compKey: compKey || 'd1',
    week: resolvedWeek
  });

  const ratingRes = calculateAndAssignMatchRatings(
    homeClub, awayClub,
    homeStarters, awayStarters,
    homeSubs, awaySubs,
    homeScore, awayScore,
    homeScorers.concat(awayScorers),
    { recordOfficial, playerMatchStats, cardsMap, redCardEvents }
  );

  if (recordOfficial && typeof updatePlayerMoraleAndStatuses === 'function') {
    updatePlayerMoraleAndStatuses(homeClub, homeStarters, homeSubs, homeScore > awayScore, homeScore === awayScore);
    updatePlayerMoraleAndStatuses(awayClub, awayStarters, awaySubs, awayScore > homeScore, homeScore === awayScore);
  }

  if (recordOfficial) {
    [...homeStarters, ...homeSubs, ...awayStarters, ...awaySubs].forEach(p => {
      if (p && p.id && playerMatchStats[p.id]) {
        _applyPlayerMatchStatToBucket(ensurePlayerExtStats(p), playerMatchStats[p.id]);
      }
    });
  }

  if (compKey) {
    recordCompetitionPlayerMatchStats(compKey, homeClub, awayClub, homeStarters, awayStarters, homeSubs, awaySubs, homeScore, awayScore, homeScorers, awayScorers, ratingRes, cardsMap, playerMatchStats);
  }

  return {
    homeScorers,
    awayScorers,
    homeStarters,
    awayStarters,
    homeSubs,
    awaySubs,
    homeSubEvents: homeSubRes.subEvents || [],
    awaySubEvents: awaySubRes.subEvents || [],
    yellowCardEvents,
    redCardEvents,
    dStats: quickDetailTeamStats,
    playerMatchStats,
    momPlayer: ratingRes.momPlayer,
    momClub: ratingRes.momClub,
    momRating: ratingRes.momRating
  };
}
window.simulateAndRecordQuickMatchPlayerStats = simulateAndRecordQuickMatchPlayerStats;

/**
 * 試合出場選手の疲労蓄積および不出場控え選手の軽微回復（出場数加算は重複防止のため分離）
 */
function applyPostMatchPlayerFatigue(club, playedStarters = null, playedSubs = [], options = {}) {
  if (!club || !club.players) return;
  const starters = playedStarters || club.players.filter(p => p.isStarter && !p.isRetired);
  const subIds = new Set((playedSubs || []).map(p => p.id));
  const starterIds = new Set(starters.map(p => p.id));

  const tKey = normalizeTacticKey(club.tactic);
  const tacticMult = tKey === 'gegenpress' ? 1.25 : (tKey === 'counter' ? 0.85 : 1.0);
  const coaching = typeof getClubCoachingEffects === 'function' ? getClubCoachingEffects(club) : { staDrainMult: 1.0 };

  const curDay = typeof getCurrentCalendarDay === 'function' ? getCurrentCalendarDay() : null;
  const isPreseasonMatch = Boolean(curDay && (curDay.cupCompType === 'preseasonCup' || curDay.preseasonRound));
  const preseasonMult = isPreseasonMatch ? 0.5 : 1.0;
  const etMult = options && options.isExtraTime ? 1.28 : 1.0;
  const mgrFatigueMult = (club.manager && typeof getManagerRankEffects === 'function') ? getManagerRankEffects(club.manager).fatigueMult : 1.0;
  const captainId = (club.roles && club.roles.captainId) ? String(club.roles.captainId) : null;
  const captainPlayed = captainId ? starters.find(p => p && String(p.id) === captainId) : null;
  const captainHasLeadership = Boolean(captainPlayed && Array.isArray(captainPlayed.traits) && captainPlayed.traits.includes('キャプテンシー'));
  const teamTraitFatigueMult = captainHasLeadership ? 0.94 : 1.0;
  const drainMult = tacticMult * (coaching.staDrainMult || 1.0) * mgrFatigueMult * preseasonMult * etMult * teamTraitFatigueMult;

  starters.forEach(p => {
    const eff = typeof getMatchEffectiveAttributes === 'function' ? getMatchEffectiveAttributes(p, { tactic: tKey, includeCondition: false }) : null;
    const staVal = eff ? eff.effAttrs.stamina : (typeof getPlayerStaminaVal === 'function' ? getPlayerStaminaVal(p) : 70);
    const staFactor = clamp(1.12 - ((staVal - 65) * 0.006), 0.82, 1.18);
    const traitFatigueMult = eff ? eff.matchMods.fatigueMult : ((Array.isArray(p.traits) && p.traits.includes('無尽蔵のスタミナ')) ? 0.80 : 1.0);
    const fatigueDelta = Math.round(randInt(22, 27) * staFactor * drainMult * traitFatigueMult);
    p.fatigue = clamp((p.fatigue || 0) + fatigueDelta, 0, 100);
  });

  (playedSubs || []).forEach(p => {
    const eff = typeof getMatchEffectiveAttributes === 'function' ? getMatchEffectiveAttributes(p, { tactic: tKey, isSub: true, includeCondition: false }) : null;
    const staVal = eff ? eff.effAttrs.stamina : (typeof getPlayerStaminaVal === 'function' ? getPlayerStaminaVal(p) : 70);
    const staFactor = clamp(1.10 - ((staVal - 65) * 0.005), 0.82, 1.15);
    const traitFatigueMult = eff ? eff.matchMods.fatigueMult : ((Array.isArray(p.traits) && p.traits.includes('無尽蔵のスタミナ')) ? 0.80 : 1.0);
    const fatigueDelta = Math.round(randInt(10, 15) * staFactor * drainMult * traitFatigueMult);
    p.fatigue = clamp((p.fatigue || 0) + fatigueDelta, 0, 100);
  });

  club.players.forEach(p => {
    if (!starterIds.has(p.id) && !subIds.has(p.id)) {
      if (typeof p.fatigue === 'number' && p.fatigue > 0) {
        p.fatigue = Math.max(0, p.fatigue - 2);
      }
    }
  });

  if (typeof processMatchInjuriesForClub === 'function') {
    const playedList = [...starters, ...(playedSubs || [])];
    processMatchInjuriesForClub(club, playedList, { isPreseasonMatch });
  }
}

/**
 * 本日のカップ戦（ミッドウィーク / 欧州戦）の試合を消化する（2Dピッチ観戦対応）
 */
function playCurrentCupMatchday(skipAnimation = false, quickSummary = false) {
  if (gameState.isGameOver || gameState.isSeasonOver || gameState.isSimulating) return;

  const currentDay = getCurrentCalendarDay();
  if (!currentDay || !currentDay.isCupMatchDay || currentDay.played) return;

  const playerClub = getPlayerClub();
  if (!playerClub) return;

  if (gameState.managerDelegationEnabled) {
    applyManagerPreMatchDelegation(playerClub, true);
  }

  const resolveCupOpponentClub = (m, isHome) => {
    const rawOpp = isHome ? m.awayClub : m.homeClub;
    const oppId = isHome ? m.awayId : m.homeId;
    const canonical = (oppId && typeof getClubById === 'function') ? getClubById(oppId) : null;
    const picked = (canonical && Array.isArray(canonical.players) && canonical.players.length > 0) ? canonical : (canonical || rawOpp);
    if (picked && (!Array.isArray(picked.players) || picked.players.length < 11) && typeof ensurePlayableClubStructure === 'function') {
      ensurePlayableClubStructure(picked, picked.country === 'ENG' ? null : 'd1');
    }
    if (picked && Array.isArray(picked.players) && picked.players.length > 11 && !picked.players.some(p => p && !p.isStarter && p.isBench === true) && typeof optimizeClubBench === 'function') {
      optimizeClubBench(picked, currentDay.cupCompType || 'nationalCup');
    }
    return picked;
  };

  // 0. プレシーズン親善杯（ワールド・チャレンジ・トロフィー）の場合
  if (currentDay.cupCompType === 'preseasonCup') {
    if (typeof repairPreseasonCupInvalidMatches === 'function') {
      repairPreseasonCupInvalidMatches();
    }
    const comp = gameState.competitions && gameState.competitions.preseasonCup;
    const roundNum = currentDay.preseasonRound || 1;
    const myMatch = comp && comp.matches && comp.matches.find(m => m.round === roundNum);

    if (!myMatch || !comp) {
      currentDay.played = true;
      if (!skipAnimation && !(typeof isFastForwardingSeason !== 'undefined' && isFastForwardingSeason)) {
        startAdvancingToNextMatch();
      }
      return;
    }

    const isHome = myMatch.homeId === playerClub.id;
    const oppClub = resolveCupOpponentClub(myMatch, isHome);
    const matchHomeClub = isHome ? playerClub : oppClub;
    const matchAwayClub = isHome ? oppClub : playerClub;
    ensureClubStartersForMatch(playerClub);
    ensureClubStartersForMatch(oppClub);

    const simRes = simQuickMatch(matchHomeClub, matchAwayClub, 'preseasonCup');
    const homeScore = simRes.homeScore;
    const awayScore = simRes.awayScore;
    myMatch.homeScore = homeScore;
    myMatch.awayScore = awayScore;
    myMatch.played = true;

    // 同ラウンドの招待クラブ同士の裏カードもシミュレートし、WCT全4クラブの個人スタッツを公平に記録
    if (myMatch.otherHomeClub && myMatch.otherAwayClub) {
      const otherRes = simQuickMatch(myMatch.otherHomeClub, myMatch.otherAwayClub, 'preseasonCup');
      simulateAndRecordQuickMatchPlayerStats(
        'preseasonCup',
        myMatch.otherHomeClub,
        myMatch.otherAwayClub,
        otherRes.homeScore,
        otherRes.awayScore,
        {
          recordOfficial: false,
          applyTraining: false,
          homeRedCard: Boolean(otherRes.homeRedCard),
          awayRedCard: Boolean(otherRes.awayRedCard),
          homeRedMinute: otherRes.homeRedMinute || null,
          awayRedMinute: otherRes.awayRedMinute || null
        }
      );
    }

    // プレシーズン親善試合：公式戦通算成績には加算せず、WCT大会スタッツ・特訓進捗・疲労半減のみ反映
    const cupRatings = simulateAndRecordQuickMatchPlayerStats(
      'preseasonCup',
      matchHomeClub,
      matchAwayClub,
      homeScore,
      awayScore,
      {
        recordOfficial: false,
        applyTraining: true,
        week: roundNum,
        simResult: simRes._simResult || null,
        homePossession: simRes.homePossession,
        homeShots: simRes.homeShots,
        awayShots: simRes.awayShots,
        homeOnTarget: simRes.homeOnTarget,
        awayOnTarget: simRes.awayOnTarget,
        homeXg: simRes.homeXg,
        awayXg: simRes.awayXg,
        homeRedCard: Boolean(simRes.homeRedCard),
        awayRedCard: Boolean(simRes.awayRedCard),
        homeRedMinute: simRes.homeRedMinute || null,
        awayRedMinute: simRes.awayRedMinute || null
      }
    );
    const homeScorers = cupRatings.homeScorers;
    const awayScorers = cupRatings.awayScorers;
    applyPostMatchPlayerFatigue(
      playerClub,
      isHome ? cupRatings.homeStarters : cupRatings.awayStarters,
      isHome ? cupRatings.homeSubs : cupRatings.awaySubs
    );
    if (oppClub && Array.isArray(oppClub.players) && oppClub.players.length > 0 && typeof processMatchInjuriesForClub === 'function') {
      const oppPlayed = [
        ...(isHome ? (cupRatings.awayStarters || []) : (cupRatings.homeStarters || [])),
        ...(isHome ? (cupRatings.awaySubs || []) : (cupRatings.homeSubs || []))
      ];
      processMatchInjuriesForClub(oppClub, oppPlayed, { isPreseasonMatch: true });
    }

    const myScore = isHome ? homeScore : awayScore;
    const oppScore = isHome ? awayScore : homeScore;
    const userWon = myScore > oppScore;
    const userDraw = myScore === oppScore;

    // 親善大会賞金とホーム入場料・グッズ売上
    let prize = 300; // 参加賞 £300K
    let fanGain = 400;
    let moraleGain = 4;
    if (userWon) {
      prize += 500; // 勝利ボーナス +£500K
      fanGain += 800;
      moraleGain += 8;
      if (roundNum === 3) {
        prize += 1500; // 決勝制覇ボーナス +£1.5M
        fanGain += 1500;
        moraleGain += 15;
      }
    } else if (userDraw) {
      prize += 200; // 引き分け +£200K
      fanGain += 300;
      moraleGain += 3;
    }

    const stadiumLvPre = (gameState.facilities && gameState.facilities.stadium) ? gameState.facilities.stadium : 1;
    const sponsorMatchMultPre = typeof getClubSponsorMatchIncomeMultiplier === 'function' ? getClubSponsorMatchIncomeMultiplier(playerClub) : 1.0;
    const stadiumMultPre = (1 + (stadiumLvPre - 1) * 0.10) * sponsorMatchMultPre;
    const sfPre = typeof evaluateSpecialFixtureContext === 'function'
      ? evaluateSpecialFixtureContext(matchHomeClub, matchAwayClub, { title: `WCT ${myMatch.roundName}` })
      : null;
    const preComm = (isHome && typeof calculateProjectedMatchdayCommercial === 'function')
      ? calculateProjectedMatchdayCommercial(playerClub, {
          matchType: 'preseason',
          opponentClub: oppClub,
          specialTurnoutBonus: sfPre ? sfPre.attendanceBoost : 0,
          addVariance: true
        })
      : null;
    const gateIncome = isHome
      ? (preComm ? Math.max(-500, preComm.netMatchdayIncomeK) : Math.round(((playerClub.supporters || 15000) * 0.055 * stadiumMultPre) / 10) * 10)
      : 0;
    const totalPreseasonIncome = prize + gateIncome;

    playerClub.funds = (playerClub.funds || 0) + totalPreseasonIncome;
    const specialFanBonusPre = (userWon && sfPre && sfPre.fanWinMult > 1) ? Math.round(Math.max(40, fanGain) * (sfPre.fanWinMult - 1)) : 0;
    const preMoodFanGain = preComm ? Math.round((preComm.supporterMoodDelta || 0) * 0.4) : 0;
    const totalPreFanGain = fanGain + specialFanBonusPre + preMoodFanGain;
    if (typeof adjustClubSupporters === 'function') {
      adjustClubSupporters(playerClub, totalPreFanGain);
    } else {
      playerClub.supporters = Math.min(50000, Math.max(5000, (playerClub.supporters || 10000) + totalPreFanGain));
    }
    playerClub.morale = Math.min(100, (playerClub.morale || 70) + moraleGain);

    const resText = userWon ? '勝利！' : (userDraw ? '引分' : '敗戦');
    const finalBonusText = (roundNum === 3 && userWon) ? ' WCTトロフィー獲得！' : '';
    const gateNoteText = gateIncome > 0
      ? (preComm
        ? ` / 興行純収支+${formatMoney(gateIncome)}（入場${preComm.totalAttendance.toLocaleString()}人・チケット+${formatMoney(preComm.ticketRevenueK)}・グッズ${preComm.merchNetK >= 0 ? '+' : ''}${formatMoney(preComm.merchNetK)}）`
        : ` / 入場・グッズ+${formatMoney(gateIncome)}`)
      : '';
    const emitPreseasonPostMatchLogAndToast = () => {
      addDailyLog(`【WCT ${myMatch.roundName}】vs ${oppClub.name} (${isHome ? 'H' : 'A'}) ${myScore}-${oppScore} で${resText}${finalBonusText}（賞金+${formatMoney(prize)}${gateNoteText} / サポーター${totalPreFanGain >= 0 ? '+' : ''}${totalPreFanGain}人）`);
    };

    myMatch.played = true;
    myMatch.homeScore = homeScore;
    myMatch.awayScore = awayScore;
    if (comp) {
      comp.currentRound = Math.max(Number(comp.currentRound || 1), roundNum);
      if (roundNum >= 3) comp.completed = true;
    }
    currentDay.played = true;
    currentDay.matchResult = {
      isHome,
      homeScore,
      awayScore,
      oppClub,
      title: `WCT ${myMatch.roundName}`,
      scorers: homeScorers.concat(awayScorers)
    };

    const preDetailStats = cupRatings.dStats || buildDetailedMatchTeamStats({
      homeClub: matchHomeClub,
      awayClub: matchAwayClub,
      homeScore,
      awayScore,
      homeScorers,
      awayScorers,
      yellowCardEvents: cupRatings.yellowCardEvents || [],
      redCardEvents: cupRatings.redCardEvents || [],
      simResult: simRes._simResult || null,
      compKey: 'preseasonCup',
      week: roundNum
    });
    const matchData = {
      week: roundNum,
      compKey: 'preseasonCup',
      compLabel: 'WCT',
      compTitle: `WCT ${myMatch.roundName}`,
      compCode: 'WCT',
      isPreseason: true,
      isTournamentFinal: roundNum === 3,
      userWon,
      homeClub: matchHomeClub,
      awayClub: matchAwayClub,
      homeFormation: matchHomeClub ? matchHomeClub.formation : null,
      awayFormation: matchAwayClub ? matchAwayClub.formation : null,
      homeLineup: buildSlimMatchLineupSnapshot(cupRatings.homeStarters),
      awayLineup: buildSlimMatchLineupSnapshot(cupRatings.awayStarters),
      homeScore,
      awayScore,
      momPlayer: cupRatings.momPlayer,
      momClub: cupRatings.momClub,
      momRating: cupRatings.momRating,
      ...preDetailStats,
      isPlayerHome: isHome,
      isPlayerMatch: true,
      matchIncome: totalPreseasonIncome,
      prizeIncome: prize,
      gateIncome,
      awayBroadcastingFee: isHome ? 0 : totalPreseasonIncome,
      playerSupportersDelta: totalPreFanGain,
      specialContext: sfPre,
      homeSubEvents: cupRatings.homeSubEvents || [],
      awaySubEvents: cupRatings.awaySubEvents || [],
      yellowCardEvents: cupRatings.yellowCardEvents || [],
      redCardEvents: cupRatings.redCardEvents || [],
      homeScorers,
      awayScorers,
      playerMatchStats: cupRatings.playerMatchStats || null,
      prizeText: `+${formatMoney(totalPreseasonIncome)}`,
      fanGainText: `${totalPreFanGain >= 0 ? '+' : ''}${totalPreFanGain.toLocaleString()}人`,
      _simResult: simRes._simResult || null
    };
    recordMatchTeamStatsForClubs('preseasonCup', matchHomeClub, matchAwayClub, matchData);
    currentDay.matchResult = {
      ...matchData,
      _simResult: null,
      isHome,
      oppClub,
      title: `WCT ${myMatch.roundName}`,
      scorers: homeScorers.concat(awayScorers)
    };

    if (skipAnimation) {
      emitPreseasonPostMatchLogAndToast();
      if (typeof handlePlayerMatchCompleted === 'function') {
        handlePlayerMatchCompleted(matchData, { suppressModal: true });
      }
      if (!(typeof isFastForwardingSeason !== 'undefined' && isFastForwardingSeason)) {
        renderAll();
      }
      return;
    }

    // 2Dピッチ試合経過アニメーション＆マッチサマリーを表示（ログ・秘書報告は試合終了後に表示）
    openMatchEventModal(matchData, homeScorers, awayScorers, () => {
      emitPreseasonPostMatchLogAndToast();
      if (typeof handlePlayerMatchCompleted === 'function') {
        handlePlayerMatchCompleted(matchData, { suppressModal: false });
      }
      renderAll();
    }, { quickSummary });
    return;
  }

  // 1. 欧州リーグフェーズ（MD1〜8）の場合
  if (currentDay.cupCompType === 'euroLeaguePhase' || currentDay.euroMd) {
    const euroMd = currentDay.euroMd || 1;
    const euroRes = typeof advanceEuroLeaguePhase === 'function' ? advanceEuroLeaguePhase(euroMd, currentDay.euroCompKeys || null) : null;
    const myMatch = euroRes && euroRes.playerMatch;
    const comp = (euroRes && euroRes.playerComp) || (gameState.competitions && gameState.competitions.championsCup);

    // 自クラブが不出場または試合なし
    if (!myMatch || !comp) {
      currentDay.played = true;
      if (!skipAnimation && !(typeof isFastForwardingSeason !== 'undefined' && isFastForwardingSeason)) {
        startAdvancingToNextMatch();
      }
      return;
    }

    const euroCompKey = ['championsCup', 'europaCup', 'conferenceCup'].find(
      k => gameState.competitions && gameState.competitions[k] === comp
    ) || 'championsCup';
    const isHome = myMatch.homeId === playerClub.id;
    const oppClub = resolveCupOpponentClub(myMatch, isHome);
    ensureClubStartersForMatch(playerClub);
    ensureClubStartersForMatch(oppClub);

    const simRes = simQuickMatch(isHome ? playerClub : oppClub, isHome ? oppClub : playerClub, euroCompKey, false, { roundKey: 'LP' });
    const homeScore = simRes.homeScore;
    const awayScore = simRes.awayScore;
    myMatch.homeScore = homeScore;
    myMatch.awayScore = awayScore;
    myMatch.played = true;

    // 星取表・順位表の更新
    const h = comp.participants.find(c => c.id === myMatch.homeId);
    const a = comp.participants.find(c => c.id === myMatch.awayId);
    if (h && a) {
      h.played++;
      a.played++;
      h.gf += homeScore;
      h.ga += awayScore;
      a.gf += awayScore;
      a.ga += homeScore;
      h.gd = h.gf - h.ga;
      a.gd = a.gf - a.ga;
      if (homeScore > awayScore) { h.won++; h.pts += 3; a.lost++; }
      else if (homeScore < awayScore) { a.won++; a.pts += 3; h.lost++; }
      else { h.drawn++; a.drawn++; h.pts++; a.pts++; }
    }
    const totalEuroMds = (comp && Array.isArray(comp.leagueSchedule) && comp.leagueSchedule.length > 0)
      ? comp.leagueSchedule.length
      : ((comp && comp.leagueMatchCount) || (euroCompKey === 'conferenceCup' ? 6 : 8));
    if (euroMd >= totalEuroMds && typeof finalizeEuroLeaguePhaseToKnockout === 'function') {
      finalizeEuroLeaguePhaseToKnockout(comp);
    }

    // 選手出場・疲労・大会別個人スタッツ反映
    const cupRatings = simulateAndRecordQuickMatchPlayerStats(
      euroCompKey,
      isHome ? playerClub : oppClub,
      isHome ? oppClub : playerClub,
      homeScore,
      awayScore,
      {
        recordOfficial: true,
        applyTraining: true,
        week: euroMd,
        simResult: simRes._simResult || null,
        homePossession: simRes.homePossession,
        homeShots: simRes.homeShots,
        awayShots: simRes.awayShots,
        homeOnTarget: simRes.homeOnTarget,
        awayOnTarget: simRes.awayOnTarget,
        homeXg: simRes.homeXg,
        awayXg: simRes.awayXg,
        homeRedCard: Boolean(simRes.homeRedCard),
        awayRedCard: Boolean(simRes.awayRedCard),
        homeRedMinute: simRes.homeRedMinute || null,
        awayRedMinute: simRes.awayRedMinute || null
      }
    );
    const homeScorers = cupRatings.homeScorers;
    const awayScorers = cupRatings.awayScorers;
    applyPostMatchPlayerFatigue(
      playerClub,
      isHome ? cupRatings.homeStarters : cupRatings.awayStarters,
      isHome ? cupRatings.homeSubs : cupRatings.awaySubs
    );
    if (oppClub && Array.isArray(oppClub.players) && oppClub.players.length > 0 && typeof processMatchInjuriesForClub === 'function') {
      const oppPlayed = [
        ...(isHome ? (cupRatings.awayStarters || []) : (cupRatings.homeStarters || [])),
        ...(isHome ? (cupRatings.awaySubs || []) : (cupRatings.homeSubs || []))
      ];
      processMatchInjuriesForClub(oppClub, oppPlayed, { isPreseasonMatch: false });
    }

    const myScore = isHome ? homeScore : awayScore;
    const oppScore = isHome ? awayScore : homeScore;
    const userWon = myScore > oppScore;
    const userDraw = myScore === oppScore;
    const resText = userWon ? '勝利！' : (userDraw ? '引分' : '敗戦');
    const sfEuro = typeof evaluateSpecialFixtureContext === 'function'
      ? evaluateSpecialFixtureContext(isHome ? playerClub : oppClub, isHome ? oppClub : playerClub, { title: `${comp.name} リーグフェーズ第${euroMd}節` })
      : null;
    const euroFin = applyCupMatchFinancialsAndSupporters(playerClub, isHome, userWon, userDraw, 'euroLeague', { opponentClub: oppClub, specialContext: sfEuro });
    addDailyLog(`【${comp.name} 第${euroMd}節】vs ${oppClub.name} (${isHome ? 'H' : 'A'}) ${myScore}-${oppScore} で${resText}`);

    const euroDetailStats = cupRatings.dStats || buildDetailedMatchTeamStats({
      homeClub: isHome ? playerClub : oppClub,
      awayClub: isHome ? oppClub : playerClub,
      homeScore,
      awayScore,
      homeScorers,
      awayScorers,
      yellowCardEvents: cupRatings.yellowCardEvents || [],
      redCardEvents: cupRatings.redCardEvents || [],
      simResult: simRes._simResult || null,
      compKey: euroCompKey,
      week: euroMd
    });
    const euroShortLabel = resolveCompetitionShortLabel(euroCompKey, comp);
    const matchData = {
      week: euroMd,
      compKey: euroCompKey,
      compLabel: euroShortLabel,
      compCode: euroShortLabel,
      compTitle: `${euroShortLabel} 第${euroMd}節`,
      isEuroLeague: true,
      isKnockout: false,
      userWon,
      homeClub: isHome ? playerClub : oppClub,
      awayClub: isHome ? oppClub : playerClub,
      homeFormation: (isHome ? playerClub : oppClub) ? (isHome ? playerClub : oppClub).formation : null,
      awayFormation: (isHome ? oppClub : playerClub) ? (isHome ? oppClub : playerClub).formation : null,
      homeLineup: buildSlimMatchLineupSnapshot(cupRatings.homeStarters),
      awayLineup: buildSlimMatchLineupSnapshot(cupRatings.awayStarters),
      homeScore,
      awayScore,
      momPlayer: cupRatings.momPlayer,
      momClub: cupRatings.momClub,
      momRating: cupRatings.momRating,
      ...euroDetailStats,
      isPlayerHome: isHome,
      isPlayerMatch: true,
      matchIncome: euroFin.matchIncome,
      commercialBreakdown: euroFin.commercialBreakdown || null,
      awayBroadcastingFee: euroFin.awayBroadcastingFee,
      homeSubEvents: cupRatings.homeSubEvents || [],
      awaySubEvents: cupRatings.awaySubEvents || [],
      yellowCardEvents: cupRatings.yellowCardEvents || [],
      redCardEvents: cupRatings.redCardEvents || [],
      playerSupportersDelta: euroFin.playerSupportersDelta,
      specialContext: sfEuro,
      homeScorers,
      awayScorers,
      playerMatchStats: cupRatings.playerMatchStats || null,
      _simResult: simRes._simResult || null
    };
    recordMatchTeamStatsForClubs(euroCompKey, matchData.homeClub, matchData.awayClub, matchData);
    if (myMatch) {
      applyDetailedMatchTeamStats(myMatch, buildDetailedMatchTeamStats({ homeClub: matchData.homeClub, awayClub: matchData.awayClub, existing: matchData }));
    }

    currentDay.played = true;
    currentDay.matchResult = {
      ...matchData,
      _simResult: null,
      isHome,
      oppClub,
      title: matchData.compTitle,
      scorers: homeScorers.concat(awayScorers)
    };
    if (typeof generateCupMatchNews === 'function') {
      generateCupMatchNews(comp.name, oppClub, isHome, myScore, oppScore, userWon, `第${euroMd}節`);
    }

    if (skipAnimation) {
      if (typeof handlePlayerMatchCompleted === 'function') {
        handlePlayerMatchCompleted(matchData, { suppressModal: true });
      }
      if (!(typeof isFastForwardingSeason !== 'undefined' && isFastForwardingSeason)) {
        renderAll();
      }
      return;
    }

    openMatchEventModal(matchData, homeScorers, awayScorers, () => {
      if (typeof handlePlayerMatchCompleted === 'function') {
        handlePlayerMatchCompleted(matchData, { suppressModal: false });
      }
      renderAll();
    }, { quickSummary });
    return;
  }

  // 2. 欧州プレーオフ（PO：1st/2ndレグ制）の場合
  if (currentDay.cupCompType === 'euroPlayoff') {
    const legNum = currentDay.cupLeg ? Number(currentDay.cupLeg) : null;
    const poRes = typeof advanceEuroPlayoffRound === 'function' ? advanceEuroPlayoffRound(legNum) : null;
    const myMatch = poRes && poRes.playerMatch;
    const comp = poRes && poRes.playerComp;

    if (!myMatch || !comp) {
      currentDay.played = true;
      if (!skipAnimation && !(typeof isFastForwardingSeason !== 'undefined' && isFastForwardingSeason)) {
        startAdvancingToNextMatch();
      }
      return;
    }

    const poEuroCompKey = ['championsCup', 'europaCup', 'conferenceCup'].find(
      k => gameState.competitions && gameState.competitions[k] === comp
    ) || 'championsCup';
    const isTwoLeg = Boolean(myMatch.isTwoLeg);
    const activeLeg = isTwoLeg
      ? (legNum || ((myMatch.leg1 && myMatch.leg1.played) ? 2 : 1))
      : null;
    const isHome = (isTwoLeg && activeLeg === 2)
      ? (myMatch.awayId === playerClub.id)
      : (myMatch.homeId === playerClub.id);
    const oppClub = isHome ? resolveCupOpponentClub(myMatch, myMatch.homeId === playerClub.id) : resolveCupOpponentClub(myMatch, myMatch.homeId === playerClub.id);
    const matchHomeClub = isHome ? playerClub : oppClub;
    const matchAwayClub = isHome ? oppClub : playerClub;
    ensureClubStartersForMatch(playerClub);
    ensureClubStartersForMatch(oppClub);

    if (isTwoLeg && activeLeg === 2 && myMatch.leg1 && !myMatch.leg1.played) {
      const autoLeg1 = simKnockoutMatch(myMatch.homeClub, myMatch.awayClub, poEuroCompKey, { roundKey: 'PO', legNumber: 1 });
      myMatch.leg1.homeScore = autoLeg1.homeScore;
      myMatch.leg1.awayScore = autoLeg1.awayScore;
      myMatch.leg1.ftHomeScore = autoLeg1.ftHomeScore;
      myMatch.leg1.ftAwayScore = autoLeg1.ftAwayScore;
      myMatch.leg1.played = true;
      const autoLeg1Stats = simulateAndRecordQuickMatchPlayerStats(poEuroCompKey, myMatch.homeClub, myMatch.awayClub, autoLeg1.homeScore, autoLeg1.awayScore, {
        recordOfficial: true,
        week: 'PO_L1',
        homePossession: autoLeg1.homePossession,
        simResult: autoLeg1._simResult || null
      });
      if (autoLeg1Stats) {
        if (autoLeg1Stats.dStats) Object.assign(myMatch.leg1, autoLeg1Stats.dStats);
        myMatch.leg1.homeScorers = autoLeg1Stats.homeScorers || [];
        myMatch.leg1.awayScorers = autoLeg1Stats.awayScorers || [];
        myMatch.leg1.yellowCardEvents = autoLeg1Stats.yellowCardEvents || [];
        myMatch.leg1.redCardEvents = autoLeg1Stats.redCardEvents || [];
        myMatch.leg1.playerMatchStats = autoLeg1Stats.playerMatchStats || null;
      }
      myMatch.leg1.week = 'PO_L1';
      recordMatchTeamStatsForClubs(poEuroCompKey, myMatch.homeClub, myMatch.awayClub, myMatch.leg1);
    }

    let aggHomeBefore = 0;
    let aggAwayBefore = 0;
    let leg1HomeForCurrent = null;
    let leg1AwayForCurrent = null;
    if (isTwoLeg && activeLeg === 2 && myMatch.leg1) {
      // leg1.homeId === myMatch.homeId === matchAwayClub.id, leg1.awayId === myMatch.awayId === matchHomeClub.id
      aggHomeBefore = Number(myMatch.leg1.awayScore) || 0;
      aggAwayBefore = Number(myMatch.leg1.homeScore) || 0;
      leg1HomeForCurrent = aggHomeBefore;
      leg1AwayForCurrent = aggAwayBefore;
    }

    const simRes = simKnockoutMatch(matchHomeClub, matchAwayClub, poEuroCompKey, {
      roundKey: 'PO',
      legNumber: activeLeg,
      aggHomeBefore,
      aggAwayBefore
    });
    const homeScore = simRes.homeScore;
    const awayScore = simRes.awayScore;

    let userWon = false;
    let userDraw = false;
    let aggPlayer = null;
    let aggOpp = null;
    if (isTwoLeg && activeLeg === 1) {
      if (!myMatch.leg1) myMatch.leg1 = { played: false, homeId: myMatch.homeId, awayId: myMatch.awayId, homeScore: null, awayScore: null };
      myMatch.leg1.homeScore = homeScore;
      myMatch.leg1.awayScore = awayScore;
      myMatch.leg1.ftHomeScore = simRes.ftHomeScore;
      myMatch.leg1.ftAwayScore = simRes.ftAwayScore;
      myMatch.leg1.played = true;
      myMatch.aggHome = homeScore;
      myMatch.aggAway = awayScore;
      const mySc = isHome ? homeScore : awayScore;
      const opSc = isHome ? awayScore : homeScore;
      userWon = mySc > opSc;
      userDraw = mySc === opSc;
    } else if (isTwoLeg && activeLeg === 2) {
      if (!myMatch.leg2) myMatch.leg2 = { played: false, homeId: myMatch.awayId, awayId: myMatch.homeId, homeScore: null, awayScore: null, ftHomeScore: null, ftAwayScore: null, isExtraTime: false, pkHome: null, pkAway: null, pkHistory: [] };
      myMatch.leg2.homeScore = homeScore;
      myMatch.leg2.awayScore = awayScore;
      myMatch.leg2.ftHomeScore = simRes.ftHomeScore;
      myMatch.leg2.ftAwayScore = simRes.ftAwayScore;
      myMatch.leg2.isExtraTime = Boolean(simRes.isExtraTime);
      myMatch.leg2.pkHome = simRes.pkHome;
      myMatch.leg2.pkAway = simRes.pkAway;
      myMatch.leg2.pkHistory = simRes.pkHistory || [];
      myMatch.leg2.played = true;

      myMatch.aggHome = (myMatch.leg1 ? (myMatch.leg1.homeScore || 0) : 0) + awayScore;
      myMatch.aggAway = (myMatch.leg1 ? (myMatch.leg1.awayScore || 0) : 0) + homeScore;
      myMatch.homeScore = myMatch.aggHome;
      myMatch.awayScore = myMatch.aggAway;
      myMatch.ftHomeScore = (myMatch.leg1 ? (myMatch.leg1.homeScore || 0) : 0) + (simRes.ftAwayScore != null ? simRes.ftAwayScore : awayScore);
      myMatch.ftAwayScore = (myMatch.leg1 ? (myMatch.leg1.awayScore || 0) : 0) + (simRes.ftHomeScore != null ? simRes.ftHomeScore : homeScore);
      myMatch.isExtraTime = Boolean(simRes.isExtraTime);
      myMatch.pkHome = simRes.pkAway != null ? simRes.pkAway : null;
      myMatch.pkAway = simRes.pkHome != null ? simRes.pkHome : null;
      myMatch.pkHistory = simRes.pkHistory || [];
      userWon = simRes.winnerId === playerClub.id;
      myMatch.winnerId = simRes.winnerId;
      myMatch.winnerClub = userWon ? playerClub : oppClub;
      myMatch.played = true;
      aggPlayer = isHome ? (aggHomeBefore + homeScore) : (aggAwayBefore + awayScore);
      aggOpp = isHome ? (aggAwayBefore + awayScore) : (aggHomeBefore + homeScore);
      if (typeof finalizeEuroPlayoffToR16 === 'function') {
        finalizeEuroPlayoffToR16(comp);
      }
    } else {
      userWon = simRes.winnerId === playerClub.id;
      myMatch.homeScore = homeScore;
      myMatch.awayScore = awayScore;
      myMatch.ftHomeScore = simRes.ftHomeScore;
      myMatch.ftAwayScore = simRes.ftAwayScore;
      myMatch.isExtraTime = Boolean(simRes.isExtraTime);
      myMatch.pkHome = simRes.pkHome;
      myMatch.pkAway = simRes.pkAway;
      myMatch.pkHistory = simRes.pkHistory || [];
      myMatch.winnerId = simRes.winnerId;
      myMatch.winnerClub = userWon ? playerClub : oppClub;
      myMatch.played = true;
      if (typeof finalizeEuroPlayoffToR16 === 'function') {
        finalizeEuroPlayoffToR16(comp);
      }
    }

    const poRatings = simulateAndRecordQuickMatchPlayerStats(
      poEuroCompKey,
      matchHomeClub,
      matchAwayClub,
      homeScore,
      awayScore,
      {
        recordOfficial: true,
        applyTraining: true,
        week: 'PO',
        ftHomeScore: simRes.ftHomeScore,
        ftAwayScore: simRes.ftAwayScore,
        isExtraTime: simRes.isExtraTime,
        simResult: simRes._simResult || null,
        homePossession: simRes.homePossession,
        homeShots: simRes.homeShots,
        awayShots: simRes.awayShots,
        homeOnTarget: simRes.homeOnTarget,
        awayOnTarget: simRes.awayOnTarget,
        homeXg: simRes.homeXg,
        awayXg: simRes.awayXg,
        homeRedCard: Boolean(simRes.homeRedCard),
        awayRedCard: Boolean(simRes.awayRedCard),
        homeRedMinute: simRes.homeRedMinute || null,
        awayRedMinute: simRes.awayRedMinute || null
      }
    );
    const homeScorers = poRatings.homeScorers;
    const awayScorers = poRatings.awayScorers;
    applyPostMatchPlayerFatigue(
      playerClub,
      isHome ? poRatings.homeStarters : poRatings.awayStarters,
      isHome ? poRatings.homeSubs : poRatings.awaySubs,
      { isExtraTime: Boolean(simRes.isExtraTime) }
    );
    if (oppClub && Array.isArray(oppClub.players) && oppClub.players.length > 0 && typeof processMatchInjuriesForClub === 'function') {
      const oppPlayed = [
        ...(isHome ? (poRatings.awayStarters || []) : (poRatings.homeStarters || [])),
        ...(isHome ? (poRatings.awaySubs || []) : (poRatings.homeSubs || []))
      ];
      processMatchInjuriesForClub(oppClub, oppPlayed, { isPreseasonMatch: false });
    }

    const myScore = isHome ? homeScore : awayScore;
    const oppScore = isHome ? awayScore : homeScore;
    const pkText = simRes.pkHome != null ? ` (PK ${isHome ? simRes.pkHome : simRes.pkAway}-${isHome ? simRes.pkAway : simRes.pkHome})` : '';
    const etText = simRes.isExtraTime ? ' (AET)' : '';
    const aggLogText = (isTwoLeg && activeLeg === 2) ? ` (2戦合計 ${aggPlayer}-${aggOpp})` : '';
    const resText = (isTwoLeg && activeLeg === 1)
      ? (userWon ? '先勝（第2戦へ）' : (userDraw ? '引き分け（第2戦へ）' : '第1戦黒星（第2戦へ）'))
      : (userWon ? '勝利・決勝T進出！' : '惜敗・欧州敗退');
    const legTitleSuffix = (activeLeg === 1 || activeLeg === 2) ? ` 第${activeLeg}戦` : '';
    const sfPo = typeof evaluateSpecialFixtureContext === 'function'
      ? evaluateSpecialFixtureContext(matchHomeClub, matchAwayClub, { title: `${comp.name} 決勝T進出プレーオフ${legTitleSuffix}` })
      : null;
    const poFin = applyCupMatchFinancialsAndSupporters(playerClub, isHome, userWon, userDraw, 'euroPlayoff', { opponentClub: oppClub, specialContext: sfPo });
    addDailyLog(`【${comp.name} PO${legTitleSuffix}】vs ${oppClub.name} (${isHome ? 'H' : 'A'}) ${myScore}-${oppScore}${etText}${pkText}${aggLogText} で${resText}`);

    const poDetailStats = poRatings.dStats || buildDetailedMatchTeamStats({
      homeClub: matchHomeClub,
      awayClub: matchAwayClub,
      homeScore,
      awayScore,
      homeScorers,
      awayScorers,
      yellowCardEvents: poRatings.yellowCardEvents || [],
      redCardEvents: poRatings.redCardEvents || [],
      simResult: simRes._simResult || null,
      compKey: poEuroCompKey,
      week: 'PO'
    });
    const twoLegContext = isTwoLeg ? {
      isTwoLeg: true,
      leg: activeLeg,
      leg1HomeScore: myMatch.leg1 ? myMatch.leg1.homeScore : null,
      leg1AwayScore: myMatch.leg1 ? myMatch.leg1.awayScore : null,
      firstLegForCurrentHome: leg1HomeForCurrent,
      firstLegForCurrentAway: leg1AwayForCurrent,
      aggHome: activeLeg === 2 ? (aggHomeBefore + homeScore) : homeScore,
      aggAway: activeLeg === 2 ? (aggAwayBefore + awayScore) : awayScore,
      aggPlayer: activeLeg === 2 ? aggPlayer : myScore,
      aggOpp: activeLeg === 2 ? aggOpp : oppScore
    } : null;

    const poEuroShortLabel = resolveCompetitionShortLabel(poEuroCompKey, comp);
    const matchData = {
      week: 'PO',
      compKey: poEuroCompKey,
      compLabel: poEuroShortLabel,
      compCode: poEuroShortLabel,
      compTitle: `${poEuroShortLabel} PO${legTitleSuffix}`,
      isEuroLeague: false,
      isKnockout: true,
      isTwoLeg,
      legNumber: activeLeg,
      twoLegContext,
      canDrawThisLeg: Boolean(isTwoLeg && activeLeg === 1),
      hasExtraTimeRule: Boolean(simRes.hasExtraTimeRule),
      isExtraTime: Boolean(simRes.isExtraTime),
      ftHomeScore: simRes.ftHomeScore,
      ftAwayScore: simRes.ftAwayScore,
      userWon,
      pkHome: simRes.pkHome,
      pkAway: simRes.pkAway,
      pkHistory: simRes.pkHistory || [],
      homeClub: matchHomeClub,
      awayClub: matchAwayClub,
      homeFormation: matchHomeClub ? matchHomeClub.formation : null,
      awayFormation: matchAwayClub ? matchAwayClub.formation : null,
      homeLineup: buildSlimMatchLineupSnapshot(poRatings.homeStarters),
      awayLineup: buildSlimMatchLineupSnapshot(poRatings.awayStarters),
      homeScore,
      awayScore,
      momPlayer: poRatings.momPlayer,
      momClub: poRatings.momClub,
      momRating: poRatings.momRating,
      ...poDetailStats,
      isPlayerHome: isHome,
      isPlayerMatch: true,
      matchIncome: poFin.matchIncome,
      commercialBreakdown: poFin.commercialBreakdown || null,
      awayBroadcastingFee: poFin.awayBroadcastingFee,
      homeSubEvents: poRatings.homeSubEvents || [],
      awaySubEvents: poRatings.awaySubEvents || [],
      yellowCardEvents: poRatings.yellowCardEvents || [],
      redCardEvents: poRatings.redCardEvents || [],
      playerSupportersDelta: poFin.playerSupportersDelta,
      specialContext: sfPo,
      homeScorers,
      awayScorers,
      playerMatchStats: poRatings.playerMatchStats || null,
      _simResult: simRes._simResult || null
    };
    recordMatchTeamStatsForClubs(poEuroCompKey, matchHomeClub, matchAwayClub, matchData);
    const poTargetObj = (isTwoLeg && activeLeg === 1 && myMatch.leg1)
      ? myMatch.leg1
      : ((isTwoLeg && activeLeg === 2 && myMatch.leg2) ? myMatch.leg2 : myMatch);
    if (poTargetObj) {
      applyDetailedMatchTeamStats(poTargetObj, buildDetailedMatchTeamStats({ homeClub: matchHomeClub, awayClub: matchAwayClub, existing: matchData }));
    }

    currentDay.played = true;
    currentDay.matchResult = {
      ...matchData,
      _simResult: null,
      isHome,
      oppClub,
      title: matchData.compTitle,
      scorers: homeScorers.concat(awayScorers)
    };
    if (typeof generateCupMatchNews === 'function') {
      generateCupMatchNews(comp.name, oppClub, isHome, myScore, oppScore, userWon, `プレーオフ${legTitleSuffix}`);
    }

    if (skipAnimation) {
      if (typeof handlePlayerMatchCompleted === 'function') {
        handlePlayerMatchCompleted(matchData, { suppressModal: true });
      }
      if (!(typeof isFastForwardingSeason !== 'undefined' && isFastForwardingSeason)) {
        renderAll();
      }
      return;
    }

    openMatchEventModal(matchData, homeScorers, awayScorers, () => {
      if (typeof handlePlayerMatchCompleted === 'function') {
        handlePlayerMatchCompleted(matchData, { suppressModal: false });
      }
      renderAll();
    }, { quickSummary });
    return;
  }

  // 2.5 昇格・入替プレーオフ（全5カ国レギュレーション準拠）
  if (currentDay.cupCompType === 'promotionPlayoff') {
    const comp = gameState.competitions && gameState.competitions.promotionPlayoff;
    const roundKey = currentDay.cupRoundKey || 'SF';
    const legNum = currentDay.cupLeg ? Number(currentDay.cupLeg) : null;
    const roundMatches = comp && comp.rounds && Array.isArray(comp.rounds[roundKey]) ? comp.rounds[roundKey] : [];
    const myMatch = roundMatches.find(m => m && (m.homeId === playerClub.id || m.awayId === playerClub.id));

    if (!comp || !myMatch) {
      if (comp && typeof advancePromotionPlayoffRound === 'function') {
        advancePromotionPlayoffRound(roundKey, legNum, false);
      }
      currentDay.played = true;
      if (!skipAnimation && !(typeof isFastForwardingSeason !== 'undefined' && isFastForwardingSeason)) {
        renderAll();
      }
      return;
    }

    const isTwoLeg = Boolean(myMatch.isTwoLeg);
    const activeLeg = isTwoLeg
      ? (legNum || ((myMatch.leg1 && myMatch.leg1.played) ? 2 : 1))
      : null;
    const isHome = (isTwoLeg && activeLeg === 2)
      ? (myMatch.awayId === playerClub.id)
      : (myMatch.homeId === playerClub.id);
    const oppClub = resolveCupOpponentClub(myMatch, myMatch.homeId === playerClub.id);
    const matchHomeClub = isHome ? playerClub : oppClub;
    const matchAwayClub = isHome ? oppClub : playerClub;
    ensureClubStartersForMatch(playerClub);
    ensureClubStartersForMatch(oppClub);

    if (isTwoLeg && activeLeg === 2 && myMatch.leg1 && !myMatch.leg1.played) {
      const autoLeg1 = simKnockoutMatch(myMatch.homeClub, myMatch.awayClub, 'promotionPlayoff', { roundKey, legNumber: 1 });
      myMatch.leg1.homeScore = autoLeg1.homeScore;
      myMatch.leg1.awayScore = autoLeg1.awayScore;
      myMatch.leg1.ftHomeScore = autoLeg1.ftHomeScore;
      myMatch.leg1.ftAwayScore = autoLeg1.ftAwayScore;
      myMatch.leg1.played = true;
    }

    let aggHomeBefore = 0;
    let aggAwayBefore = 0;
    let leg1HomeForCurrent = null;
    let leg1AwayForCurrent = null;
    if (isTwoLeg && activeLeg === 2 && myMatch.leg1) {
      aggHomeBefore = Number(myMatch.leg1.awayScore) || 0;
      aggAwayBefore = Number(myMatch.leg1.homeScore) || 0;
      leg1HomeForCurrent = aggHomeBefore;
      leg1AwayForCurrent = aggAwayBefore;
    }

    const simRes = simKnockoutMatch(matchHomeClub, matchAwayClub, 'promotionPlayoff', {
      roundKey,
      legNumber: activeLeg,
      aggHomeBefore,
      aggAwayBefore
    });
    const homeScore = simRes.homeScore;
    const awayScore = simRes.awayScore;

    let userWon = false;
    let userDraw = false;
    let aggPlayer = null;
    let aggOpp = null;
    const myScore = isHome ? homeScore : awayScore;
    const oppScore = isHome ? awayScore : homeScore;

    if (isTwoLeg && activeLeg === 1) {
      if (!myMatch.leg1) myMatch.leg1 = { played: false, homeId: myMatch.homeId, awayId: myMatch.awayId, homeScore: null, awayScore: null };
      myMatch.leg1.homeScore = homeScore;
      myMatch.leg1.awayScore = awayScore;
      myMatch.leg1.ftHomeScore = simRes.ftHomeScore;
      myMatch.leg1.ftAwayScore = simRes.ftAwayScore;
      myMatch.leg1.played = true;
      myMatch.aggHome = homeScore;
      myMatch.aggAway = awayScore;
      userWon = myScore > oppScore;
      userDraw = myScore === oppScore;
    } else if (isTwoLeg && activeLeg === 2) {
      if (!myMatch.leg2) myMatch.leg2 = { played: false, homeId: myMatch.awayId, awayId: myMatch.homeId, homeScore: null, awayScore: null, ftHomeScore: null, ftAwayScore: null, isExtraTime: false, pkHome: null, pkAway: null, pkHistory: [] };
      myMatch.leg2.homeScore = homeScore;
      myMatch.leg2.awayScore = awayScore;
      myMatch.leg2.ftHomeScore = simRes.ftHomeScore;
      myMatch.leg2.ftAwayScore = simRes.ftAwayScore;
      myMatch.leg2.isExtraTime = Boolean(simRes.isExtraTime);
      myMatch.leg2.pkHome = simRes.pkHome;
      myMatch.leg2.pkAway = simRes.pkAway;
      myMatch.leg2.pkHistory = simRes.pkHistory || [];
      myMatch.leg2.played = true;

      myMatch.aggHome = (myMatch.leg1 ? (myMatch.leg1.homeScore || 0) : 0) + awayScore;
      myMatch.aggAway = (myMatch.leg1 ? (myMatch.leg1.awayScore || 0) : 0) + homeScore;
      myMatch.homeScore = myMatch.aggHome;
      myMatch.awayScore = myMatch.aggAway;
      myMatch.ftHomeScore = (myMatch.leg1 ? (myMatch.leg1.homeScore || 0) : 0) + (simRes.ftAwayScore != null ? simRes.ftAwayScore : awayScore);
      myMatch.ftAwayScore = (myMatch.leg1 ? (myMatch.leg1.awayScore || 0) : 0) + (simRes.ftHomeScore != null ? simRes.ftHomeScore : homeScore);
      myMatch.isExtraTime = Boolean(simRes.isExtraTime);
      myMatch.pkHome = simRes.pkAway != null ? simRes.pkAway : null;
      myMatch.pkAway = simRes.pkHome != null ? simRes.pkHome : null;
      myMatch.pkHistory = simRes.pkHistory || [];
      userWon = simRes.winnerId === playerClub.id;
      myMatch.winnerId = simRes.winnerId;
      myMatch.winnerClub = userWon ? playerClub : oppClub;
      myMatch.played = true;
      aggPlayer = isHome ? (aggHomeBefore + homeScore) : (aggAwayBefore + awayScore);
      aggOpp = isHome ? (aggAwayBefore + awayScore) : (aggHomeBefore + homeScore);
    } else {
      myMatch.homeScore = homeScore;
      myMatch.awayScore = awayScore;
      myMatch.ftHomeScore = simRes.ftHomeScore;
      myMatch.ftAwayScore = simRes.ftAwayScore;
      myMatch.isExtraTime = Boolean(simRes.isExtraTime);
      myMatch.pkHome = simRes.pkHome;
      myMatch.pkAway = simRes.pkAway;
      myMatch.pkHistory = simRes.pkHistory || [];
      userWon = simRes.winnerId === playerClub.id;
      myMatch.winnerId = simRes.winnerId;
      myMatch.winnerClub = userWon ? playerClub : oppClub;
      myMatch.played = true;
    }

    // 同ラウンドの他カード消化＆次ラウンド生成（敗退時は残りPOを裏完走）
    if (typeof advancePromotionPlayoffRound === 'function') {
      advancePromotionPlayoffRound(roundKey, activeLeg, true);
    }

    const cupRatings = simulateAndRecordQuickMatchPlayerStats(
      'promotionPlayoff',
      matchHomeClub,
      matchAwayClub,
      homeScore,
      awayScore,
      {
        recordOfficial: true,
        applyTraining: true,
        week: isTwoLeg ? `${roundKey}_L${activeLeg}` : roundKey,
        simResult: simRes._simResult || null,
        homePossession: simRes.homePossession,
        homeShots: simRes.homeShots,
        awayShots: simRes.awayShots,
        homeOnTarget: simRes.homeOnTarget,
        awayOnTarget: simRes.awayOnTarget,
        homeXg: simRes.homeXg,
        awayXg: simRes.awayXg,
        homeRedCard: Boolean(simRes.homeRedCard),
        awayRedCard: Boolean(simRes.awayRedCard),
        homeRedMinute: simRes.homeRedMinute || null,
        awayRedMinute: simRes.awayRedMinute || null
      }
    );
    const homeScorers = cupRatings.homeScorers || [];
    const awayScorers = cupRatings.awayScorers || [];
    applyPostMatchPlayerFatigue(
      playerClub,
      isHome ? cupRatings.homeStarters : cupRatings.awayStarters,
      isHome ? cupRatings.homeSubs : cupRatings.awaySubs
    );

    const isFinalDecider = roundKey === 'FINAL' || (comp.type === 'relegation_playoff' && activeLeg === 2);
    const basePoPrize = isFinalDecider ? (userWon ? 1500 : 400) : (userWon ? 400 : 150);
    const poComm = (isHome && roundKey !== 'FINAL' && typeof calculateProjectedMatchdayCommercial === 'function')
      ? calculateProjectedMatchdayCommercial(playerClub, { matchType: 'cup', opponentClub: oppClub, addVariance: true })
      : null;
    const gateIncome = poComm ? Math.max(0, poComm.netMatchdayIncomeK) : (isHome ? 350 : 0);
    const totalIncome = basePoPrize + gateIncome;
    playerClub.funds = (playerClub.funds || 0) + totalIncome;
    const fanDelta = userWon ? (isFinalDecider ? 1200 : 450) : (userDraw ? 100 : -200);
    if (typeof adjustClubSupporters === 'function') {
      adjustClubSupporters(playerClub, fanDelta);
    }
    playerClub.morale = clamp((playerClub.morale || 70) + (userWon ? 8 : (userDraw ? 1 : -7)), 20, 100);

    const roundLabel = comp.type === 'relegation_playoff'
      ? `入替戦 第${activeLeg || 1}戦`
      : (roundKey === 'QF' ? '準々決勝' : (roundKey === 'FINAL' ? '決勝' : `準決勝 第${activeLeg || 1}戦`));
    const aggNote = (isTwoLeg && activeLeg === 2 && aggPlayer != null) ? `（2戦合計 ${aggPlayer}-${aggOpp}）` : '';
    const pkNote = (simRes.pkHome != null && simRes.pkAway != null) ? ` PK(${isHome ? simRes.pkHome : simRes.pkAway}-${isHome ? simRes.pkAway : simRes.pkHome})` : '';
    const resWord = (isTwoLeg && activeLeg === 1)
      ? (userWon ? '先勝' : (userDraw ? '引き分け' : '敗戦'))
      : (userWon ? (isFinalDecider ? '勝利・昇格/残留決定！' : '突破！') : '敗退');

    if (typeof addDailyLog === 'function') {
      addDailyLog(`【${comp.name} ${roundLabel}】vs ${oppClub.name} ${myScore}-${oppScore}${pkNote}${aggNote} ${resWord}`);
    }

    currentDay.played = true;

    const poDetailStats = cupRatings.dStats || buildDetailedMatchTeamStats({
      homeClub: matchHomeClub,
      awayClub: matchAwayClub,
      homeScore,
      awayScore,
      homeScorers,
      awayScorers,
      yellowCardEvents: cupRatings.yellowCardEvents || [],
      redCardEvents: cupRatings.redCardEvents || [],
      simResult: simRes._simResult || null,
      compKey: 'promotionPlayoff',
      week: roundKey
    });
    const twoLegContext = isTwoLeg ? {
      isTwoLeg: true,
      legNumber: activeLeg,
      leg1HomeScore: leg1HomeForCurrent,
      leg1AwayScore: leg1AwayForCurrent,
      aggHomeBefore,
      aggAwayBefore,
      aggHomeAfter: aggHomeBefore + homeScore,
      aggAwayAfter: aggAwayBefore + awayScore
    } : null;

    const matchData = {
      week: roundKey,
      compKey: 'promotionPlayoff',
      compLabel: 'PO',
      compTitle: `PO ${roundLabel}`,
      compCode: 'PO',
      isTournamentFinal: false,
      isPlayoffFinal: isFinalDecider,
      isTwoLeg,
      legNumber: activeLeg,
      twoLegContext,
      canDrawThisLeg: Boolean(isTwoLeg && activeLeg === 1),
      userWon,
      homeClub: matchHomeClub,
      awayClub: matchAwayClub,
      homeFormation: matchHomeClub ? matchHomeClub.formation : null,
      awayFormation: matchAwayClub ? matchAwayClub.formation : null,
      homeLineup: buildSlimMatchLineupSnapshot(cupRatings.homeStarters),
      awayLineup: buildSlimMatchLineupSnapshot(cupRatings.awayStarters),
      homeScore,
      awayScore,
      ftHomeScore: simRes.ftHomeScore,
      ftAwayScore: simRes.ftAwayScore,
      isExtraTime: Boolean(simRes.isExtraTime),
      pkHome: simRes.pkHome,
      pkAway: simRes.pkAway,
      pkHistory: simRes.pkHistory || [],
      momPlayer: cupRatings.momPlayer,
      momClub: cupRatings.momClub,
      momRating: cupRatings.momRating,
      ...poDetailStats,
      isPlayerHome: isHome,
      isPlayerMatch: true,
      matchIncome: totalIncome,
      prizeIncome: basePoPrize,
      gateIncome,
      playerSupportersDelta: fanDelta,
      homeSubEvents: cupRatings.homeSubEvents || [],
      awaySubEvents: cupRatings.awaySubEvents || [],
      yellowCardEvents: cupRatings.yellowCardEvents || [],
      redCardEvents: cupRatings.redCardEvents || [],
      homeScorers,
      awayScorers,
      playerMatchStats: cupRatings.playerMatchStats || null,
      prizeText: `+${formatMoney(totalIncome)}`,
      fanGainText: `${fanDelta >= 0 ? '+' : ''}${fanDelta.toLocaleString()}人`,
      _simResult: simRes._simResult || null
    };
    currentDay.matchResult = {
      ...matchData,
      _simResult: null,
      isHome,
      oppClub,
      title: matchData.compTitle,
      scorers: homeScorers.concat(awayScorers)
    };

    const canEndSeasonAfterPo = (gameState.currentWeek >= gameState.totalWeeks)
      && (typeof hasRemainingCupMatches !== 'function' || !hasRemainingCupMatches());

    if (skipAnimation) {
      if (typeof handlePlayerMatchCompleted === 'function') {
        handlePlayerMatchCompleted(matchData, { suppressModal: true, isSeasonClosing: canEndSeasonAfterPo });
      }
      if (canEndSeasonAfterPo) {
        processSeasonEnd(Boolean(typeof isFastForwardingSeason !== 'undefined' && isFastForwardingSeason));
      }
      if (!(typeof isFastForwardingSeason !== 'undefined' && isFastForwardingSeason)) {
        renderAll();
      }
      return;
    }

    openMatchEventModal(matchData, homeScorers, awayScorers, () => {
      if (typeof handlePlayerMatchCompleted === 'function') {
        handlePlayerMatchCompleted(matchData, { suppressModal: canEndSeasonAfterPo, isSeasonClosing: canEndSeasonAfterPo });
      }
      if (canEndSeasonAfterPo) {
        processSeasonEnd(false);
      }
      renderAll();
    }, { quickSummary });
    return;
  }

  // 3. 国内カップ戦（リーグ杯 / イングランド・カップ等）または欧州決勝トーナメント
  const compType = currentDay.cupCompType;
  const roundKey = currentDay.cupRoundKey;
  const legNum = currentDay.cupLeg ? Number(currentDay.cupLeg) : null;
  const comp = gameState.competitions && gameState.competitions[compType];
  if (!comp || !comp.rounds || !comp.rounds[roundKey]) {
    currentDay.played = true;
    if (gameState.currentWeek >= gameState.totalWeeks && (typeof hasRemainingCupMatches !== 'function' || !hasRemainingCupMatches())) {
      if (!(typeof maybeSchedulePlayerPromotionPlayoff === 'function' && maybeSchedulePlayerPromotionPlayoff())) {
        processSeasonEnd(Boolean(typeof isFastForwardingSeason !== 'undefined' && isFastForwardingSeason));
      }
      if (!(typeof isFastForwardingSeason !== 'undefined' && isFastForwardingSeason)) {
        renderAll();
      }
      return;
    }
    if (!skipAnimation && !(typeof isFastForwardingSeason !== 'undefined' && isFastForwardingSeason)) {
      startAdvancingToNextMatch();
    }
    return;
  }

  const roundMatches = comp.rounds[roundKey];
  const myMatch = roundMatches.find(m => {
    if (m.homeId !== playerClub.id && m.awayId !== playerClub.id) return false;
    if (m.isTwoLeg) {
      if (legNum === 1) return !(m.leg1 && m.leg1.played);
      if (legNum === 2) return !(m.leg2 && m.leg2.played);
    }
    return !m.played;
  });

  if (!myMatch) {
    // 自クラブが敗退または不出場：他クラブの対戦を自動シミュレート
    if (typeof processCupMatchDay === 'function') {
      processCupMatchDay(compType, roundKey, false, legNum);
    }
    currentDay.played = true;
    if (gameState.currentWeek >= gameState.totalWeeks && (typeof hasRemainingCupMatches !== 'function' || !hasRemainingCupMatches())) {
      if (!(typeof maybeSchedulePlayerPromotionPlayoff === 'function' && maybeSchedulePlayerPromotionPlayoff())) {
        processSeasonEnd(Boolean(typeof isFastForwardingSeason !== 'undefined' && isFastForwardingSeason));
      }
      if (!(typeof isFastForwardingSeason !== 'undefined' && isFastForwardingSeason)) {
        renderAll();
      }
      return;
    }
    if (!skipAnimation && !(typeof isFastForwardingSeason !== 'undefined' && isFastForwardingSeason)) {
      startAdvancingToNextMatch();
    }
    return;
  }

  // 他クラブの対戦を高速ダイジェスト計算
  if (typeof processCupMatchDay === 'function') {
    processCupMatchDay(compType, roundKey, false, legNum);
  }

  const isTwoLeg = Boolean(myMatch.isTwoLeg);
  const activeLeg = isTwoLeg
    ? (legNum || ((myMatch.leg1 && myMatch.leg1.played) ? 2 : 1))
    : null;
  const isHome = (isTwoLeg && activeLeg === 2)
    ? (myMatch.awayId === playerClub.id)
    : (myMatch.homeId === playerClub.id);
  const oppClub = resolveCupOpponentClub(myMatch, myMatch.homeId === playerClub.id);
  const matchHomeClub = isHome ? playerClub : oppClub;
  const matchAwayClub = isHome ? oppClub : playerClub;
  ensureClubStartersForMatch(playerClub);
  ensureClubStartersForMatch(oppClub);

  if (isTwoLeg && activeLeg === 2 && myMatch.leg1 && !myMatch.leg1.played) {
    const autoLeg1 = simKnockoutMatch(myMatch.homeClub, myMatch.awayClub, compType, { roundKey, legNumber: 1 });
    myMatch.leg1.homeScore = autoLeg1.homeScore;
    myMatch.leg1.awayScore = autoLeg1.awayScore;
    myMatch.leg1.ftHomeScore = autoLeg1.ftHomeScore;
    myMatch.leg1.ftAwayScore = autoLeg1.ftAwayScore;
    myMatch.leg1.played = true;
    const autoLeg1Stats = simulateAndRecordQuickMatchPlayerStats(compType, myMatch.homeClub, myMatch.awayClub, autoLeg1.homeScore, autoLeg1.awayScore, {
      recordOfficial: true,
      week: `${roundKey}_L1`,
      homePossession: autoLeg1.homePossession,
      simResult: autoLeg1._simResult || null
    });
    if (autoLeg1Stats) {
      if (autoLeg1Stats.dStats) Object.assign(myMatch.leg1, autoLeg1Stats.dStats);
      myMatch.leg1.homeScorers = autoLeg1Stats.homeScorers || [];
      myMatch.leg1.awayScorers = autoLeg1Stats.awayScorers || [];
      myMatch.leg1.yellowCardEvents = autoLeg1Stats.yellowCardEvents || [];
      myMatch.leg1.redCardEvents = autoLeg1Stats.redCardEvents || [];
      myMatch.leg1.playerMatchStats = autoLeg1Stats.playerMatchStats || null;
    }
    myMatch.leg1.week = `${roundKey}_L1`;
    recordMatchTeamStatsForClubs(compType, myMatch.homeClub, myMatch.awayClub, myMatch.leg1);
  }

  let aggHomeBefore = 0;
  let aggAwayBefore = 0;
  let leg1HomeForCurrent = null;
  let leg1AwayForCurrent = null;
  if (isTwoLeg && activeLeg === 2 && myMatch.leg1) {
    aggHomeBefore = Number(myMatch.leg1.awayScore) || 0;
    aggAwayBefore = Number(myMatch.leg1.homeScore) || 0;
    leg1HomeForCurrent = aggHomeBefore;
    leg1AwayForCurrent = aggAwayBefore;
  }

  const simRes = simKnockoutMatch(matchHomeClub, matchAwayClub, compType, {
    roundKey,
    legNumber: activeLeg,
    aggHomeBefore,
    aggAwayBefore
  });
  const homeScore = simRes.homeScore;
  const awayScore = simRes.awayScore;
  const myScore = isHome ? homeScore : awayScore;
  const oppScore = isHome ? awayScore : homeScore;

  const userWon = (isTwoLeg && activeLeg === 1)
    ? (myScore > oppScore)
    : (simRes.winnerId === playerClub.id);
  const userDraw = Boolean(isTwoLeg && activeLeg === 1 && myScore === oppScore);
  const aggPlayer = (isTwoLeg && activeLeg === 2)
    ? (isHome ? (aggHomeBefore + homeScore) : (aggAwayBefore + awayScore))
    : myScore;
  const aggOpp = (isTwoLeg && activeLeg === 2)
    ? (isHome ? (aggAwayBefore + awayScore) : (aggHomeBefore + homeScore))
    : oppScore;

  finalizeCupMatch(compType, roundKey, myMatch, userWon, homeScore, awayScore, simRes.pkHome, simRes.pkAway, {
    legNumber: activeLeg,
    ftHomeScore: simRes.ftHomeScore,
    ftAwayScore: simRes.ftAwayScore,
    isExtraTime: simRes.isExtraTime,
    pkHistory: simRes.pkHistory
  });

  const cupFinalRatings = simulateAndRecordQuickMatchPlayerStats(
    compType,
    matchHomeClub,
    matchAwayClub,
    homeScore,
    awayScore,
    {
      recordOfficial: true,
      applyTraining: true,
      week: roundKey,
      ftHomeScore: simRes.ftHomeScore,
      ftAwayScore: simRes.ftAwayScore,
      isExtraTime: simRes.isExtraTime,
      simResult: simRes._simResult || null,
      homePossession: simRes.homePossession,
      homeShots: simRes.homeShots,
      awayShots: simRes.awayShots,
      homeOnTarget: simRes.homeOnTarget,
      awayOnTarget: simRes.awayOnTarget,
      homeXg: simRes.homeXg,
      awayXg: simRes.awayXg,
      homeRedCard: Boolean(simRes.homeRedCard),
      awayRedCard: Boolean(simRes.awayRedCard),
      homeRedMinute: simRes.homeRedMinute || null,
      awayRedMinute: simRes.awayRedMinute || null
    }
  );
  const homeScorers = cupFinalRatings.homeScorers;
  const awayScorers = cupFinalRatings.awayScorers;
  applyPostMatchPlayerFatigue(
    playerClub,
    isHome ? cupFinalRatings.homeStarters : cupFinalRatings.awayStarters,
    isHome ? cupFinalRatings.homeSubs : cupFinalRatings.awaySubs,
    { isExtraTime: Boolean(simRes.isExtraTime) }
  );
  if (oppClub && Array.isArray(oppClub.players) && oppClub.players.length > 0 && typeof processMatchInjuriesForClub === 'function') {
    const oppPlayed = [
      ...(isHome ? (cupFinalRatings.awayStarters || []) : (cupFinalRatings.homeStarters || [])),
      ...(isHome ? (cupFinalRatings.awaySubs || []) : (cupFinalRatings.homeSubs || []))
    ];
    processMatchInjuriesForClub(oppClub, oppPlayed, { isPreseasonMatch: false });
  }

  currentDay.played = true;

  let cupRoundTitle = '';
  const isEftComp = compType === 'leagueTrophy' || Boolean(comp && (comp.shortCode === 'EFT' || comp.isEftSeeded));
  const is64DomCup = compType === 'nationalCup' && Boolean(comp && (comp.is64ClubCup || (comp.rounds && Array.isArray(comp.rounds.R64))));
  const is92DomCup = (compType === 'leagueCup' || compType === 'nationalCup') && !is64DomCup && Boolean(comp && comp.is92ClubSeeded);
  const isEuroCupComp = (compType === 'championsCup' || compType === 'europaCup' || compType === 'conferenceCup');
  const roundLabelMap = isEftComp
    ? { R1: '1回戦', R32: '2回戦', R16: '3回戦', QF: '準々決勝', SF: '準決勝', FINAL: '決勝' }
    : (is64DomCup
      ? { R64: '1回戦', R32: '2回戦', R16: '3回戦', QF: '準々決勝', SF: '準決勝', FINAL: '決勝' }
      : (is92DomCup
        ? { R1: '1回戦', R2: '2回戦', R3: '3回戦', R32: '4回戦', R16: '5回戦', QF: '準々決勝', SF: '準決勝', FINAL: '決勝' }
        : (isEuroCupComp
          ? { R16: '決勝T 1回戦', QF: '準々決勝', SF: '準決勝', FINAL: '決勝' }
          : { R32: '1回戦', R16: '2回戦', QF: '準々決勝', SF: '準決勝', FINAL: '決勝' })));
  if (roundLabelMap[roundKey]) {
    cupRoundTitle = roundLabelMap[roundKey];
  } else if (currentDay.cupLabel) {
    cupRoundTitle = String(currentDay.cupLabel).replace(/^(?:L-CUP|E-CUP|N-CUP|S-CUP|I-CUP|G-CUP|F-CUP|EFT|ECT|EPC|ECS)\s+/, '').trim() || roundKey;
  } else {
    cupRoundTitle = roundKey;
  }
  const legTitleSuffix = (activeLeg === 1 || activeLeg === 2) ? ` 第${activeLeg}戦` : '';
  const fullRoundTitle = `${cupRoundTitle}${legTitleSuffix}`;

  const pkText = simRes.pkHome != null ? ` (PK ${isHome ? simRes.pkHome : simRes.pkAway}-${isHome ? simRes.pkAway : simRes.pkHome})` : '';
  const etText = simRes.isExtraTime ? ' (AET)' : '';
  const aggLogText = (isTwoLeg && activeLeg === 2) ? ` (2戦合計 ${aggPlayer}-${aggOpp})` : '';
  const resultText = (isTwoLeg && activeLeg === 1)
    ? (userWon ? '先勝（第2戦へ）' : (userDraw ? '引き分け（第2戦へ）' : '第1戦黒星（第2戦へ）'))
    : (userWon ? (roundKey === 'FINAL' ? '勝利・優勝！' : '勝利・次ラウンド進出！') : '惜敗・敗退');
  const isEuroKo = (compType === 'championsCup' || compType === 'europaCup' || compType === 'conferenceCup');
  const isDomCupKo = (compType === 'leagueCup' || compType === 'nationalCup' || compType === 'leagueTrophy');
  const sfKo = typeof evaluateSpecialFixtureContext === 'function'
    ? evaluateSpecialFixtureContext(matchHomeClub, matchAwayClub, { title: `${comp.name} ${fullRoundTitle}`, isDomesticCup: isDomCupKo })
    : null;
  const upsetGap = (isDomCupKo && typeof getCupUpsetDivisionGap === 'function') ? getCupUpsetDivisionGap(playerClub, oppClub) : 0;
  const koFin = applyCupMatchFinancialsAndSupporters(playerClub, isHome, userWon, userDraw, isEuroKo ? 'euroPlayoff' : 'domestic', {
    opponentClub: oppClub,
    specialContext: sfKo,
    isDerby: Boolean(sfKo && sfKo.kind === 'derby'),
    isGiantKillingMatch: upsetGap >= 1,
    upsetGap
  });
  addDailyLog(`【${comp.name} ${fullRoundTitle}】vs ${oppClub.name} (${isHome ? 'H' : 'A'}) ${myScore}-${oppScore}${etText}${pkText}${aggLogText} で${resultText}`);
  if (userWon && upsetGap >= 1 && (!isTwoLeg || activeLeg === 2)) {
    const oppDivCode = typeof getDivisionCode === 'function' && typeof getClubDivision === 'function'
      ? getDivisionCode(getClubDivision(oppClub))
      : '上位';
    addDailyLog(`ジャイアントキリング達成：${oppDivCode}所属の ${oppClub.name} を撃破し、クラブの注目度とサポーター支持が大きく高まりました。`);
    if (typeof addNewsItem === 'function') {
      addNewsItem({
        category: 'カップ',
        headline: `歴史的番狂わせ！${playerClub.name}が格上 ${oppClub.name} を撃破`,
        body: `${comp.name} ${fullRoundTitle}で${upsetGap}部格上の${oppClub.name}（${oppDivCode}）に${myScore}-${oppScore}${etText}${pkText}で勝利。満員の歓声の中で見事なジャイアントキリングを達成した。`,
        highlight: true
      });
    }
  }

  const koDetailStats = cupFinalRatings.dStats || buildDetailedMatchTeamStats({
    homeClub: matchHomeClub,
    awayClub: matchAwayClub,
    homeScore,
    awayScore,
    homeScorers,
    awayScorers,
    yellowCardEvents: cupFinalRatings.yellowCardEvents || [],
    redCardEvents: cupFinalRatings.redCardEvents || [],
    simResult: simRes._simResult || null,
    compKey: compType,
    week: roundKey
  });
  const twoLegContext = isTwoLeg ? {
    isTwoLeg: true,
    leg: activeLeg,
    leg1HomeScore: myMatch.leg1 ? myMatch.leg1.homeScore : null,
    leg1AwayScore: myMatch.leg1 ? myMatch.leg1.awayScore : null,
    firstLegForCurrentHome: leg1HomeForCurrent,
    firstLegForCurrentAway: leg1AwayForCurrent,
    aggHome: activeLeg === 2 ? (aggHomeBefore + homeScore) : homeScore,
    aggAway: activeLeg === 2 ? (aggAwayBefore + awayScore) : awayScore,
    aggPlayer,
    aggOpp
  } : null;

  const koShortLabel = resolveCompetitionShortLabel(compType, comp);
  const matchData = {
    week: roundKey,
    compKey: compType,
    compLabel: koShortLabel,
    compCode: koShortLabel,
    compTitle: `${koShortLabel} ${fullRoundTitle}`,
    isEuroLeague: false,
    isKnockout: true,
    isTournamentFinal: roundKey === 'FINAL',
    isTwoLeg,
    legNumber: activeLeg,
    twoLegContext,
    canDrawThisLeg: Boolean(isTwoLeg && activeLeg === 1),
    hasExtraTimeRule: Boolean(simRes.hasExtraTimeRule),
    isExtraTime: Boolean(simRes.isExtraTime),
    ftHomeScore: simRes.ftHomeScore,
    ftAwayScore: simRes.ftAwayScore,
    userWon,
    pkHome: simRes.pkHome,
    pkAway: simRes.pkAway,
    pkHistory: simRes.pkHistory || [],
    homeClub: matchHomeClub,
    awayClub: matchAwayClub,
    homeFormation: matchHomeClub ? matchHomeClub.formation : null,
    awayFormation: matchAwayClub ? matchAwayClub.formation : null,
    homeLineup: buildSlimMatchLineupSnapshot(cupFinalRatings.homeStarters),
    awayLineup: buildSlimMatchLineupSnapshot(cupFinalRatings.awayStarters),
    homeScore,
    awayScore,
    momPlayer: cupFinalRatings.momPlayer,
    momClub: cupFinalRatings.momClub,
    momRating: cupFinalRatings.momRating,
    ...koDetailStats,
    isPlayerHome: isHome,
    isPlayerMatch: true,
    matchIncome: koFin.matchIncome,
    commercialBreakdown: koFin.commercialBreakdown || null,
    awayBroadcastingFee: koFin.awayBroadcastingFee,
    homeSubEvents: cupFinalRatings.homeSubEvents || [],
    awaySubEvents: cupFinalRatings.awaySubEvents || [],
    yellowCardEvents: cupFinalRatings.yellowCardEvents || [],
    redCardEvents: cupFinalRatings.redCardEvents || [],
    playerSupportersDelta: koFin.playerSupportersDelta,
    specialContext: sfKo,
    homeScorers,
    awayScorers,
    playerMatchStats: cupFinalRatings.playerMatchStats || null,
    _simResult: simRes._simResult || null
  };
  recordMatchTeamStatsForClubs(compType, matchHomeClub, matchAwayClub, matchData);
  const koTargetObj = (isTwoLeg && activeLeg === 1 && myMatch.leg1)
    ? myMatch.leg1
    : ((isTwoLeg && activeLeg === 2 && myMatch.leg2) ? myMatch.leg2 : myMatch);
  if (koTargetObj) {
    applyDetailedMatchTeamStats(koTargetObj, buildDetailedMatchTeamStats({ homeClub: matchHomeClub, awayClub: matchAwayClub, existing: matchData }));
  }

  currentDay.matchResult = {
    ...matchData,
    _simResult: null,
    isHome,
    oppClub,
    title: matchData.compTitle,
    scorers: homeScorers.concat(awayScorers)
  };
  const canEndSeasonAfterCup = gameState.currentWeek >= gameState.totalWeeks && (typeof hasRemainingCupMatches !== 'function' || !hasRemainingCupMatches());
  if (typeof generateCupMatchNews === 'function') {
    generateCupMatchNews(comp.name, oppClub, isHome, myScore, oppScore, userWon, fullRoundTitle);
  }

  if (skipAnimation) {
    const poScheduledOnCupEnd = canEndSeasonAfterCup && typeof maybeSchedulePlayerPromotionPlayoff === 'function' && maybeSchedulePlayerPromotionPlayoff();
    const effectiveEndAfterCup = canEndSeasonAfterCup && !poScheduledOnCupEnd;
    if (typeof handlePlayerMatchCompleted === 'function') {
      handlePlayerMatchCompleted(matchData, { suppressModal: true, isSeasonClosing: effectiveEndAfterCup });
    }
    if (effectiveEndAfterCup) {
      processSeasonEnd(Boolean(typeof isFastForwardingSeason !== 'undefined' && isFastForwardingSeason));
    }
    if (!(typeof isFastForwardingSeason !== 'undefined' && isFastForwardingSeason)) {
      renderAll();
    }
    return;
  }

  openMatchEventModal(matchData, homeScorers, awayScorers, () => {
    const poScheduledOnCupEnd = canEndSeasonAfterCup && typeof maybeSchedulePlayerPromotionPlayoff === 'function' && maybeSchedulePlayerPromotionPlayoff();
    const effectiveEndAfterCup = canEndSeasonAfterCup && !poScheduledOnCupEnd;
    if (typeof handlePlayerMatchCompleted === 'function') {
      handlePlayerMatchCompleted(matchData, { suppressModal: effectiveEndAfterCup, isSeasonClosing: effectiveEndAfterCup });
    }
    if (effectiveEndAfterCup) {
      processSeasonEnd(false);
    }
    renderAll();
  }, { quickSummary });
}

function applyCupMatchFinancialsAndSupporters(playerClub, isHome, userWon, userDraw, mode = 'domestic', options = {}) {
  if (!playerClub) {
    return { matchIncome: 0, awayBroadcastingFee: 0, playerSupportersDelta: 0, commercialBreakdown: null };
  }
  const stadiumLv = (gameState.facilities && gameState.facilities.stadium) ? gameState.facilities.stadium : 1;
  const pClubLeague = typeof getPlayerClub === 'function' ? getPlayerClub() : null;
  const sponsorMatchMultLeague = (pClubLeague && typeof getClubSponsorMatchIncomeMultiplier === 'function') ? getClubSponsorMatchIncomeMultiplier(pClubLeague) : 1.0;
  const stadiumMultiplier = (1 + (stadiumLv - 1) * 0.10) * sponsorMatchMultLeague;
  const sfCtx = options && options.specialContext ? options.specialContext : null;

  const isDerbyFlag = Boolean((options && options.isDerby) || (sfCtx && sfCtx.kind === 'derby'));
  const upsetGap = Number((options && options.upsetGap) || (sfCtx && sfCtx.upsetGap) || 0);
  const comm = (isHome && typeof calculateProjectedMatchdayCommercial === 'function')
    ? calculateProjectedMatchdayCommercial(playerClub, {
        matchType: mode,
        opponentClub: (options && options.opponentClub) || null,
        isDerby: isDerbyFlag,
        isGiantKillingMatch: Boolean((options && options.isGiantKillingMatch) || upsetGap >= 1),
        specialTurnoutBonus: sfCtx ? (sfCtx.attendanceBoost || 0) : 0,
        addVariance: true
      })
    : null;

  let matchIncome = 0;
  let awayBroadcastingFee = 0;
  let playerSupportersDelta = 0;

  if (mode === 'euroLeague') {
    matchIncome = isHome
      ? (comm ? Math.max(-1500, comm.netMatchdayIncomeK) : Math.round(((playerClub.supporters || 15000) * 0.095 * stadiumMultiplier) / 10) * 10)
      : 0;
    awayBroadcastingFee = !isHome ? 2200 : 0;
    playerSupportersDelta = (userWon ? 180 : (userDraw ? 40 : -50)) + (comm ? Math.round((comm.supporterMoodDelta || 0) * 0.6) : 0);
  } else if (mode === 'euroPlayoff') {
    matchIncome = isHome
      ? (comm ? Math.max(-1500, comm.netMatchdayIncomeK) : Math.round(((playerClub.supporters || 15000) * 0.10 * stadiumMultiplier) / 10) * 10)
      : 0;
    awayBroadcastingFee = !isHome ? 2500 : 0;
    playerSupportersDelta = (userWon ? 200 : -60) + (comm ? Math.round((comm.supporterMoodDelta || 0) * 0.6) : 0);
  } else {
    matchIncome = isHome
      ? (comm ? Math.max(-1500, comm.netMatchdayIncomeK) : Math.round(((playerClub.supporters || 15000) * 0.08 * stadiumMultiplier) / 10) * 10)
      : 0;
    awayBroadcastingFee = !isHome ? 1500 : 0;
    playerSupportersDelta = (userWon ? 160 : -40) + (comm ? Math.round((comm.supporterMoodDelta || 0) * 0.6) : 0);
  }

  playerClub.funds = (playerClub.funds || 0) + matchIncome + awayBroadcastingFee;
  if (userWon && sfCtx && sfCtx.fanWinMult > 1) {
    playerSupportersDelta += Math.round(Math.max(40, playerSupportersDelta) * (sfCtx.fanWinMult - 1));
  }
  if (userWon && mode === 'domestic' && upsetGap >= 1) {
    // 現実準拠：架空の現金賞金は支給せず、注目度・サポーター急増・信頼度・士気のみ上昇
    const upsetFanGain = Math.min(450, upsetGap * 180);
    playerSupportersDelta += upsetFanGain;
    const confGain = Math.min(12, upsetGap * 3 + 3);
    playerClub.boardConfidence = clamp((playerClub.boardConfidence || 60) + confGain, 0, 100);
    if (Array.isArray(playerClub.players)) {
      playerClub.players.forEach(p => {
        if (p && !p.isRetired) p.morale = clamp((p.morale || 70) + 6, 0, 100);
      });
    }
  } else if (userWon && isDerbyFlag && Array.isArray(playerClub.players)) {
    playerClub.players.forEach(p => {
      if (p && !p.isRetired) p.morale = clamp((p.morale || 70) + 4, 0, 100);
    });
  }
  if (typeof adjustClubSupporters === 'function') {
    adjustClubSupporters(playerClub, playerSupportersDelta);
  } else {
    playerClub.supporters = Math.min(50000, Math.max(5000, (playerClub.supporters || 10000) + playerSupportersDelta));
  }
  updateManagerTrustAfterMatch(playerClub, Boolean(userWon), Boolean(userDraw));

  const commercialBreakdown = comm
    ? {
        stadiumName: comm.stadium ? comm.stadium.name : '',
        totalAttendance: comm.totalAttendance,
        totalCapacity: comm.totalCapacity,
        fillRatePct: comm.fillRatePct,
        ticketRevenueK: comm.ticketRevenueK,
        merchRevenueK: comm.merchRevenueK,
        merchCostK: comm.merchCostK,
        merchNetK: comm.merchNetK,
        maintenanceK: comm.maintenanceK,
        netMatchdayIncomeK: matchIncome
      }
    : null;

  return { matchIncome, awayBroadcastingFee, playerSupportersDelta, commercialBreakdown };
}

function sortLeagueClubsList(clubs) {
  return [...(clubs || [])].filter(Boolean).sort((a, b) => {
    if ((b.pts || 0) !== (a.pts || 0)) return (b.pts || 0) - (a.pts || 0);
    if ((b.gd || 0) !== (a.gd || 0)) return (b.gd || 0) - (a.gd || 0);
    if ((b.gf || 0) !== (a.gf || 0)) return (b.gf || 0) - (a.gf || 0);
    return String(a.id || '').localeCompare(String(b.id || ''));
  });
}

function snapshotLeaguePrevRanks(clubs) {
  if (!Array.isArray(clubs) || clubs.length === 0) return;
  const anyPlayed = clubs.some(c => c && (c.played || 0) > 0);
  if (!anyPlayed) {
    clubs.forEach(c => { if (c) c.prevRank = null; });
    return;
  }
  const sorted = sortLeagueClubsList(clubs);
  sorted.forEach((c, idx) => {
    if (c) c.prevRank = idx + 1;
  });
}

function advanceFirstDivisionBackgroundWeek() {
  if (!Array.isArray(gameState.clubs) || gameState.clubs.length < 2) return;
  const playedSoFar = gameState.clubs[0] ? (gameState.clubs[0].played || 0) : 0;
  if (playedSoFar >= 38) return;

  if (!Array.isArray(gameState.d1BackgroundSchedule) || gameState.d1BackgroundSchedule.length === 0) {
    gameState.d1BackgroundSchedule = generateSeasonSchedule(gameState.clubs);
  }
  const weekMatches = gameState.d1BackgroundSchedule[playedSoFar];
  if (!Array.isArray(weekMatches)) return;
  snapshotLeaguePrevRanks(gameState.clubs);

  for (const m of weekMatches) {
    if (m.played) continue;
    const h = gameState.clubs.find(c => c.id === m.homeId);
    const a = gameState.clubs.find(c => c.id === m.awayId);
    if (!h || !a) continue;
    if (typeof optimizeClubStarters === 'function') {
      if (!h.isPlayer) optimizeClubStarters(h, 'league');
      if (!a.isPlayer) optimizeClubStarters(a, 'league');
    }
    const res = simulateMatch(h, a);
    m.homeScore = res.homeScore;
    m.awayScore = res.awayScore;
    m.played = true;

    h.funds = (h.funds || 0) + Math.round(((h.supporters || 15000) * 0.085) / 10) * 10;
    a.funds = (a.funds || 0) + 1600;
    h.played = (h.played || 0) + 1;
    a.played = (a.played || 0) + 1;
    h.gf = (h.gf || 0) + res.homeScore;
    h.ga = (h.ga || 0) + res.awayScore;
    h.gd = h.gf - h.ga;
    a.gf = (a.gf || 0) + res.awayScore;
    a.ga = (a.ga || 0) + res.homeScore;
    a.gd = a.gf - a.ga;

    const pushFormBg = (clubObj, ch) => {
      if (!Array.isArray(clubObj.recentForm)) clubObj.recentForm = [];
      clubObj.recentForm.push(ch);
      if (clubObj.recentForm.length > 5) clubObj.recentForm.shift();
    };
    if (res.homeScore > res.awayScore) { h.won++; h.pts += 3; a.lost++; pushFormBg(h, 'W'); pushFormBg(a, 'L'); }
    else if (res.homeScore < res.awayScore) { a.won++; a.pts += 3; h.lost++; pushFormBg(h, 'L'); pushFormBg(a, 'W'); }
    else { h.drawn++; a.drawn++; h.pts += 1; a.pts += 1; pushFormBg(h, 'D'); pushFormBg(a, 'D'); }
    const bgRatings = processMatchScorersAndRatings(m, h, a, res.homeScore, res.awayScore, 'd1');
    m.homePossession = res.homePossession;
    m.awayPossession = res.awayPossession;
    m.homeShots = res.homeShots;
    m.awayShots = res.awayShots;
    m.homeOnTarget = res.homeOnTarget;
    m.awayOnTarget = res.awayOnTarget;
    m.homeXg = res.homeXg;
    m.awayXg = res.awayXg;
    m.homePasses = res.homePasses;
    m.awayPasses = res.awayPasses;
    m.homePassAccuracy = res.homePassAccuracy;
    m.awayPassAccuracy = res.awayPassAccuracy;
    m.homeScorers = (bgRatings && bgRatings.homeScorers) || [];
    m.awayScorers = (bgRatings && bgRatings.awayScorers) || [];
    recordMatchTeamStatsForClubs('d1', h, a, {
      week: playedSoFar + 1,
      compKey: 'd1',
      homeScore: res.homeScore,
      awayScore: res.awayScore,
      homePossession: res.homePossession,
      awayPossession: res.awayPossession,
      homeShots: res.homeShots,
      awayShots: res.awayShots,
      homeOnTarget: res.homeOnTarget,
      awayOnTarget: res.awayOnTarget,
      homeXg: res.homeXg,
      awayXg: res.awayXg,
      homePasses: res.homePasses,
      awayPasses: res.awayPasses,
      homePassAccuracy: res.homePassAccuracy,
      awayPassAccuracy: res.awayPassAccuracy,
      homeScorers: m.homeScorers,
      awayScorers: m.awayScorers,
      yellowCardEvents: m.yellowCardEvents || [],
      redCardEvents: m.redCardEvents || []
    });
    applyDetailedMatchTeamStats(m, buildDetailedMatchTeamStats({ homeClub: h, awayClub: a, existing: m }));
  }
}
function playCurrentMatchday(skipAnimation = false, quickSummary = false) {
  if (gameState.isGameOver || gameState.isSeasonOver || gameState.isSimulating) return;

  const currentDay = getCurrentCalendarDay();
  if (!currentDay) {
    if (!skipAnimation && !(typeof isFastForwardingSeason !== 'undefined' && isFastForwardingSeason)) {
      startAdvancingToNextMatch();
    }
    return;
  }

  // カップ戦の消化
  if (currentDay.isCupMatchDay && !currentDay.played) {
    playCurrentCupMatchday(skipAnimation, quickSummary);
    return;
  }

  if (!currentDay.isMatchDay || currentDay.played) {
    if (!skipAnimation && !(typeof isFastForwardingSeason !== 'undefined' && isFastForwardingSeason)) {
      startAdvancingToNextMatch();
    }
    return;
  }

  if (!(typeof isFastForwardingSeason !== 'undefined' && isFastForwardingSeason)) {
    if (typeof blockIfPreseasonCommercialOrSponsorRequired === 'function' && blockIfPreseasonCommercialOrSponsorRequired({ forceCheck: true })) {
      return;
    }
  }

  const pClubForMatch = getPlayerClub();
  if (gameState.managerDelegationEnabled && pClubForMatch) {
    applyManagerPreMatchDelegation(pClubForMatch, true);
  }

  // 当日オブジェクトを消化済みに更新（観戦モーダル起動時オートセーブでの1節ズレを防止）
  currentDay.played = true;

  // 試合シミュレーションを実行
  playNextMatchweek(skipAnimation, quickSummary);

  // 同日の他ディビジョン試合を同時進行（最終節スキップ等で既にシーズン終了済みの場合は二重進行しない）
  if (!gameState.isSeasonOver) {
    if (typeof advanceOtherDivisionsOnMatchday === 'function') {
      advanceOtherDivisionsOnMatchday(currentDay.dayOfWeek, false);
    } else if (typeof isPlayerInSecondDivision === 'function' && isPlayerInSecondDivision()) {
      if (typeof advanceFirstDivisionBackgroundWeek === 'function') advanceFirstDivisionBackgroundWeek();
    } else if (typeof advanceChampionshipWeek === 'function') {
      advanceChampionshipWeek();
    }
  }

  const publishMatchdayFeed = () => {
    const playerMatch = gameState.lastWeekResults ? gameState.lastWeekResults.find(r => r.isPlayerMatch) : null;
    if (playerMatch) {
      const opp = playerMatch.isPlayerHome ? playerMatch.awayClub : playerMatch.homeClub;
      const myScore = playerMatch.isPlayerHome ? playerMatch.homeScore : playerMatch.awayScore;
      const oppScore = playerMatch.isPlayerHome ? playerMatch.awayScore : playerMatch.homeScore;
      const res = myScore > oppScore ? '勝利' : (myScore < oppScore ? '敗戦' : '引分');
      addDailyLog(`【第${playerMatch.week}節】vs ${opp.name} (${playerMatch.isPlayerHome ? 'H' : 'A'}) ${myScore}-${oppScore} で${res}！`);
    }
    if (typeof generateMatchweekNews === 'function') {
      generateMatchweekNews(playerMatch ? playerMatch.week : gameState.currentWeek);
    }
    if (!(typeof isFastForwardingSeason !== 'undefined' && isFastForwardingSeason)) {
      renderAll();
    }
  };
  if (!skipAnimation && !quickSummary && gameState.isSimulating && typeof matchLiveState !== 'undefined' && matchLiveState) {
    const prevOnComplete = typeof matchLiveState.onComplete === 'function' ? matchLiveState.onComplete : null;
    matchLiveState.onComplete = () => {
      publishMatchdayFeed();
      if (prevOnComplete) prevOnComplete();
    };
  } else {
    publishMatchdayFeed();
  }
}


/**
 * チームのスタメン11名の戦術・フォーメーション・複数ポジション適性(100%/92%/80%)・6大能力・怪我状態を考慮した実効能力を計算
 */
function getTeamStarterStats(club) {
  if (!club || !Array.isArray(club.players) || club.players.length === 0) {
    const bp = Number((club && (club.avgOvr || club.basePower)) || 70);
    const tac = typeof normalizeTacticKey === 'function' ? normalizeTacticKey(club && club.tactic) : 'possession';
    const fKey = (club && club.formation && typeof FORMATIONS !== 'undefined' && FORMATIONS[club.formation]) ? club.formation : '4-3-3';
    return {
      atk: bp,
      def: bp,
      sta: bp,
      avgEffOvr: bp,
      cmDmPassScore: bp,
      fwPaceScore: bp,
      wideOvrScore: bp,
      tactic: tac,
      formationKey: fKey,
      startersCount: 0,
      avgFatigue: 0,
      tacticBonus: 0,
      teamChemistry: 75,
      staminaConsumptionRate: tac === 'gegenpress' ? 1.30 : (tac === 'counter' ? 0.78 : (tac === 'parkthebus' ? 0.90 : 1.00))
    };
  }
  const starters = club.players.filter(p => p && p.isStarter && !p.isRetired);
  const tactic = normalizeTacticKey(club.tactic);
  const formationKey = (club.formation && FORMATIONS[club.formation]) ? club.formation : '4-3-3';

  let totalAtk = 0;
  let totalDef = 0;
  let totalSta = 0;
  let totalEffOvr = 0;

  let cmDmPassSum = 0;
  let cmDmCount = 0;
  let fwPaceSum = 0;
  let fwCount = 0;
  let wideOvrSum = 0;
  let wideCount = 0;

  const CENTRAL_MIDS = ['CM', 'DM', 'AM'];
  const WIDE_POSITIONS = ['LW', 'RW', 'LM', 'RM', 'LB', 'RB', 'LWB', 'RWB'];
  const FW_POSITIONS = ['CF', 'LW', 'RW'];

  const captainId = (club && club.roles && club.roles.captainId) ? String(club.roles.captainId) : null;
  const curDayForMatch = typeof getCurrentCalendarDay === 'function' ? getCurrentCalendarDay() : null;
  const isBigMatchCtx = Boolean(curDayForMatch && (curDayForMatch.cupRoundKey === 'FINAL' || curDayForMatch.cupRoundKey === 'SF' || curDayForMatch.cupCompType === 'championsCup'));

  for (const p of starters) {
    const slot = p.assignedPos || p.pos;
    const roleGroup = POS_ROLE_GROUP[slot] || 'MF';
    const isCaptain = Boolean(captainId && p && p.id != null && String(p.id) === captainId);

    const roleEval = typeof getPlayerMatchRoleEval === 'function'
      ? getPlayerMatchRoleEval(p, { slot, tactic, isCaptain, isBigMatch: isBigMatchCtx })
      : null;
    const effAttrs = roleEval ? roleEval.effAttrs : getPlayerFiveAttributes(p);
    const matchMods = roleEval ? roleEval.matchMods : null;
    const effOvr = roleEval ? roleEval.effOvr : getEffectivePlayerRatingForSlot(p, slot);
    totalEffOvr += effOvr;

    let pAtk = roleEval ? roleEval.atk : (getPlayerAttackEval(p, slot) * getPositionFitInfo(p, slot).factor);
    let pDef = roleEval ? roleEval.def : (getPlayerDefenseEval(p, slot) * getPositionFitInfo(p, slot).factor);

    if (CENTRAL_MIDS.includes(slot)) {
      cmDmPassSum += (effAttrs.passing * 0.6 + effOvr * 0.4);
      cmDmCount += 1;
    }
    if (FW_POSITIONS.includes(slot) || roleGroup === 'FW') {
      fwPaceSum += (effAttrs.pace * 0.65 + effAttrs.finishing * 0.35);
      fwCount += 1;
    }
    if (WIDE_POSITIONS.includes(slot)) {
      wideOvrSum += (effOvr * 0.5 + effAttrs.dribbling * 0.25 + effAttrs.passing * 0.25);
      wideCount += 1;
    }

    if (tactic === 'possession') {
      if (CENTRAL_MIDS.includes(slot) || roleGroup === 'MF') {
        const passBonus = 1.08 + Math.max(0, (effAttrs.passing - 68) * 0.0028);
        pAtk *= passBonus;
        pDef *= (passBonus + 0.02);
      }
    } else if (tactic === 'gegenpress') {
      pAtk *= 1.08;
      if (roleGroup === 'FW' || roleGroup === 'MF') pDef *= 1.07;
      else pDef *= 0.96;
    } else if (tactic === 'counter') {
      if (roleGroup === 'DF' || slot === 'DM') pDef *= 1.06;
      if (roleGroup === 'FW' || FW_POSITIONS.includes(slot)) {
        pAtk *= (1.04 + Math.max(0, (effAttrs.pace - 68) * 0.0028));
      }
    } else if (tactic === 'wingplay') {
      if (WIDE_POSITIONS.includes(slot)) {
        pAtk *= (1.08 + Math.max(0, (effOvr - 68) * 0.0028));
        pDef *= 1.02;
      } else if (slot === 'CF') {
        pAtk *= 1.04;
      }
    } else if (tactic === 'parkthebus') {
      pDef *= 1.20;
      pAtk *= 0.85;
    }

    if (matchMods) {
      if (matchMods.tacticalSynergyBonus > 0) {
        pAtk *= (1 + matchMods.tacticalSynergyBonus);
        pDef *= (1 + matchMods.tacticalSynergyBonus);
      }
      if (matchMods.pressIntensityBonus > 0 && tactic === 'gegenpress') pDef *= (1 + matchMods.pressIntensityBonus * 0.5);
      if (matchMods.gkSaveBonus > 0 && slot === 'GK') pDef *= (1 + matchMods.gkSaveBonus * 0.5);
    }

    totalAtk += pAtk;
    totalDef += pDef;
    totalSta += (roleEval ? roleEval.sta : (effAttrs.stamina || 70));
  }

  // フォーメーション構造特性によるボーナス
  if (formationKey === '3-4-3') {
    totalAtk *= 1.07; // 超攻撃的ワイド
    totalDef *= 0.96;
  } else if (formationKey === '5-3-2') {
    totalDef *= 1.10; // 堅守ブロック
    totalAtk *= 0.95;
  } else if (formationKey === '4-1-2-3') {
    totalAtk *= 1.03; // 攻撃的ポゼッション（前掛かりトレードオフ）
    totalDef *= 0.98;
  } else if (formationKey === '4-3-1-2') {
    totalAtk *= 1.03; // 中央突破・中盤密集（サイド手薄トレードオフ）
    totalDef *= 0.98;
  }

  const count = starters.length || 1;
  const rawAvgSta = Math.round(totalSta / count);
  let avgSta = rawAvgSta;

  // 戦術スタイルに応じた実効スタミナ負荷表示（ゲーゲンプレスは1.3倍消費相当、カウンターは省エネ）
  const staminaConsumptionRate = tactic === 'gegenpress' ? 1.30 : (tactic === 'counter' ? 0.78 : (tactic === 'parkthebus' ? 0.90 : 1.00));
  if (tactic === 'gegenpress') {
    avgSta = Math.max(30, Math.round(rawAvgSta - 5));
  } else if (tactic === 'counter') {
    avgSta = Math.min(99, Math.round(rawAvgSta + 2));
  }

  // 監督（ヘッドコーチ）哲学一致・現場信頼度による戦術浸透度補正
  let managerBonusOvr = 0;
  if (club.manager) {
    const mgrTrust = club.manager.trust ?? 80;
    if (club.formation === club.manager.preferredFormation) {
      managerBonusOvr += 1;
    }
    if (normalizeTacticKey(club.tactic) === normalizeTacticKey(club.manager.preferredTactic)) {
      managerBonusOvr += 1;
    }
    if (mgrTrust < 40) {
      // 現場との軋轢（信頼度40%未満）時は戦術浸透効果が消失し、ロッカールーム動揺で攻守連携が低下
      managerBonusOvr = 0;
      totalAtk *= 0.97;
      totalDef *= 0.97;
    } else if (managerBonusOvr > 0) {
      const mgrEff = typeof getManagerRankEffects === 'function' ? getManagerRankEffects(club.manager) : { buffPerMatch: 0.02, highTrustBonus: 0.01 };
      const highTrustExtra = (mgrTrust >= 80 && managerBonusOvr === 2) ? mgrEff.highTrustBonus : 0;
      const fam = clamp(typeof club.tacticalFamiliarity === 'number' ? club.tacticalFamiliarity : 75, 40, 99);
      const famScale = clamp(0.65 + ((fam - 40) / 59) * 0.45, 0.65, 1.10);
      const buff = 1.0 + ((managerBonusOvr * mgrEff.buffPerMatch) + highTrustExtra) * famScale;
      totalAtk *= buff;
      totalDef *= buff;
    }
  }

  const baseAvgEffOvr = Math.round(totalEffOvr / count);
  const avgEffOvr = baseAvgEffOvr + managerBonusOvr;
  const cmDmPassScore = cmDmCount > 0 ? (cmDmPassSum / cmDmCount) : avgEffOvr;
  const fwPaceScore = fwCount > 0 ? (fwPaceSum / fwCount) : avgEffOvr;
  const wideOvrScore = wideCount > 0 ? (wideOvrSum / wideCount) : avgEffOvr;

  return {
    totalAtk,
    totalDef,
    avgSta,
    rawAvgSta,
    avgEffOvr,
    cmDmPassScore,
    fwPaceScore,
    wideOvrScore,
    wideCount,
    formationKey,
    tactic,
    staminaConsumptionRate
  };
}

/**
 * 2チームの「チーム戦術スタイル」×「フォーメーション実効OVR・適性値」から
 * ポゼッション率・シュート数・得失点を算出する数理モデル
 */
function computeCalibratedSimPitchOvrPair(homeLambda, awayLambda) {
  const safeH = Math.max(0.15, Number(homeLambda) || 1.35);
  const safeA = Math.max(0.15, Number(awayLambda) || 1.25);
  const logRatio = Math.log(safeH / safeA);
  // SimPitchEngine 実測: ln(avgHG/avgAG) ≈ 0.172 * (simHomeOvr - simAwayOvr)
  // よって片側オフセットは ln(λH/λA) * 2.9。極端な格差（カップ戦等）のみ ±6.5 でクランプ。
  const halfDiff = clamp(logRatio * 2.9, -6.5, 6.5);
  return {
    homeOvr: clamp(Math.round((75 + halfDiff) * 100) / 100, 65, 85),
    awayOvr: clamp(Math.round((75 - halfDiff) * 100) / 100, 65, 85)
  };
}

function computeModelHomePossession(homeClub, awayClub, options = {}) {
  const opts = options || {};
  const homeStats = opts.homeStats || (homeClub && Array.isArray(homeClub.players) && homeClub.players.length > 0 && typeof getTeamStarterStats === 'function' ? getTeamStarterStats(homeClub) : null);
  const awayStats = opts.awayStats || (awayClub && Array.isArray(awayClub.players) && awayClub.players.length > 0 && typeof getTeamStarterStats === 'function' ? getTeamStarterStats(awayClub) : null);
  const hOvr = homeStats && typeof homeStats.avgEffOvr === 'number'
    ? homeStats.avgEffOvr
    : Number((homeClub && (homeClub.avgOvr || homeClub.basePower)) || 70);
  const aOvr = awayStats && typeof awayStats.avgEffOvr === 'number'
    ? awayStats.avgEffOvr
    : Number((awayClub && (awayClub.avgOvr || awayClub.basePower)) || 70);
  const hPassScore = homeStats && typeof homeStats.cmDmPassScore === 'number' ? homeStats.cmDmPassScore : hOvr;
  const aPassScore = awayStats && typeof awayStats.cmDmPassScore === 'number' ? awayStats.cmDmPassScore : aOvr;
  const hTac = opts.homeTactic || (homeStats && homeStats.tactic) || (typeof normalizeTacticKey === 'function' ? normalizeTacticKey(homeClub && homeClub.tactic) : 'possession');
  const aTac = opts.awayTactic || (awayStats && awayStats.tactic) || (typeof normalizeTacticKey === 'function' ? normalizeTacticKey(awayClub && awayClub.tactic) : 'possession');
  const hForm = opts.homeFormation || (homeStats && homeStats.formationKey) || (homeClub && homeClub.formation) || '4-3-3';
  const aForm = opts.awayFormation || (awayStats && awayStats.formationKey) || (awayClub && awayClub.formation) || '4-3-3';

  let homePossWeight = 50 + (hOvr - aOvr) * 0.65 + 1.0; // 戦力差＋ホーム微優位
  if (hTac === 'possession') {
    homePossWeight += 5.5 + Math.max(0, (hPassScore - 64) * 0.18);
  } else if (hTac === 'gegenpress') {
    homePossWeight += 3;
  } else if (hTac === 'wingplay') {
    homePossWeight += 1.5;
  } else if (hTac === 'counter') {
    homePossWeight -= 5.5;
  } else if (hTac === 'parkthebus') {
    homePossWeight -= 9.5;
  }

  if (aTac === 'possession') {
    homePossWeight -= (5.5 + Math.max(0, (aPassScore - 64) * 0.18));
  } else if (aTac === 'gegenpress') {
    homePossWeight -= 3;
  } else if (aTac === 'wingplay') {
    homePossWeight -= 1.5;
  } else if (aTac === 'counter') {
    homePossWeight += 5.5;
  } else if (aTac === 'parkthebus') {
    homePossWeight += 9.5;
  }

  if (hForm === '4-1-2-3' || hForm === '3-5-2' || hForm === '4-3-1-2') homePossWeight += 1.5;
  if (aForm === '4-1-2-3' || aForm === '3-5-2' || aForm === '4-3-1-2') homePossWeight -= 1.5;

  const jitter = typeof opts.jitter === 'number' ? opts.jitter : randInt(-2, 2);
  const homePossession = clamp(Math.round(homePossWeight + jitter), 26, 74);
  return {
    homePossession,
    awayPossession: 100 - homePossession,
    homeOvr: hOvr,
    awayOvr: aOvr
  };
}

function simulateMatch(homeClub, awayClub) {
  const homeStats = getTeamStarterStats(homeClub);
  const awayStats = getTeamStarterStats(awayClub);

  const hTactic = homeStats.tactic;
  const aTactic = awayStats.tactic;
  const hForm = homeStats.formationKey;
  const aForm = awayStats.formationKey;

  // 1. ポゼッション率（支配率）の算出（戦力差・中盤パス力・戦術相性を反映、レンジ: 26%〜74%）
  const possModel = computeModelHomePossession(homeClub, awayClub, {
    homeStats,
    awayStats,
    homeTactic: hTactic,
    awayTactic: aTactic,
    homeFormation: hForm,
    awayFormation: aForm
  });
  const homePossession = possModel.homePossession;
  const awayPossession = possModel.awayPossession;

  // 2. 実効攻守と戦術・フォーメーション相性による得点期待値（Lambda）の算出
  const homeStaFactor = 0.88 + (homeStats.avgSta / 100) * 0.24;
  const awayStaFactor = 0.88 + (awayStats.avgSta / 100) * 0.24;

  const homeEffAtk = homeStats.totalAtk * homeStaFactor * 1.04;
  const homeEffDef = homeStats.totalDef * homeStaFactor * 1.04;
  const awayEffAtk = awayStats.totalAtk * awayStaFactor;
  const awayEffDef = awayStats.totalDef * awayStaFactor;

  const divProf = getMatchDivisionProfile(homeClub);
  let rawHomeLambda = 1.46 * Math.pow(homeEffAtk / Math.max(awayEffDef, 200), 0.96);
  let rawAwayLambda = 1.24 * Math.pow(awayEffAtk / Math.max(homeEffDef, 200), 0.96);
  if (divProf && typeof divProf.avgHomeGoals === 'number' && typeof divProf.avgAwayGoals === 'number') {
    const homeDivScale = (1.46 * 0.70 + divProf.avgHomeGoals * 0.30) / 1.46;
    const awayDivScale = (1.24 * 0.70 + divProf.avgAwayGoals * 0.30) / 1.24;
    rawHomeLambda *= homeDivScale;
    rawAwayLambda *= awayDivScale;
  }
  // 全体得点ペース補正（同格平均2.6〜2.8点・大量点頻発の抑制）
  rawHomeLambda *= 0.93;
  rawAwayLambda *= 0.91;

  // --- 指導陣（COACHING STAFF）の効果反映 ---
  const hCoaching = getClubCoachingEffects(homeClub);
  const aCoaching = getClubCoachingEffects(awayClub);

  // オフェンスコーチ：攻撃決定機を微増
  rawHomeLambda *= hCoaching.attMult;
  rawAwayLambda *= aCoaching.attMult;

  // ディフェンスコーチ：被決定機を抑制
  rawAwayLambda *= hCoaching.defSuppression;
  rawHomeLambda *= aCoaching.defSuppression;

  // GKコーチ：枠内シュートのセーブ率を底上げ
  rawAwayLambda *= hCoaching.gkSaveBonus;
  rawHomeLambda *= aCoaching.gkSaveBonus;

  const CENTRAL_DEF_FORMATIONS = ['5-3-2', '4-3-1-2', '3-5-2'];

  // --- 5大戦術の基本特性＆相性マトリックス（均衡バランス・三すくみ設計） ---
  const applyTacticAndMatchup = (myTac, oppTac, myStats, oppStats, oppForm, isHome) => {
    let attMult = 1.0;
    let oppAttMult = 1.0;

    if (myTac === 'possession') {
      // ① ポゼッション：中盤パス力に応じて被決定機を抑え、格下相手に取りこぼしにくい。引いた相手(parkthebus)を揺さぶり崩す
      const midQuality = clamp((myStats.cmDmPassScore - 60) / 30, 0, 1);
      attMult *= 1.02;
      oppAttMult *= (0.95 - midQuality * 0.04);
      if (myStats.avgEffOvr >= oppStats.avgEffOvr + 2) {
        attMult *= 1.02;
        oppAttMult *= 0.96;
      }
      if (oppTac === 'parkthebus') {
        attMult *= 1.10;
      } else if (oppTac === 'gegenpress') {
        oppAttMult *= 1.06; // ハイプレスにビルドアップが狙われやすい
      }
    } else if (myTac === 'gegenpress') {
      // ② ゲーゲンプレス：高い位置で奪い決定機UP、ただし被リスクも微増。ポゼッション・ワイドに強く、カウンターに裏を突かれやすい
      attMult *= 1.07;
      oppAttMult *= 1.04;
      if (oppTac === 'possession') {
        attMult *= 1.07;
      } else if (oppTac === 'wingplay') {
        attMult *= 1.05;
      } else if (oppTac === 'counter') {
        oppAttMult *= 1.08;
      }
    } else if (myTac === 'counter') {
      // ③ ダイレクトカウンター：FWスピード連動、格上相手に金星を挙げやすい。ポゼッション・ゲーゲンプレスに強く、ブロック守備・ワイドに苦戦
      const paceBonus = 0.99 + clamp((myStats.fwPaceScore - 60) / 60, 0, 0.07);
      attMult *= paceBonus;
      oppAttMult *= 0.99;
      if (oppStats.avgEffOvr >= myStats.avgEffOvr + 2) {
        attMult *= 1.08; // ジャイアントキリング補正
        oppAttMult *= 0.94;
      }
      if (oppTac === 'possession' || oppTac === 'gegenpress') {
        attMult *= 1.06;
      } else if (oppTac === 'parkthebus' || oppTac === 'wingplay') {
        attMult *= 0.92;
      }
    } else if (myTac === 'wingplay') {
      // ④ ワイドアタック：サイド能力連動。中央固め(5バック/parkthebus/counter)を外から攻略しやすい
      const wideBonus = 1.00 + clamp((myStats.wideOvrScore - 60) / 65, 0, 0.06);
      attMult *= wideBonus;
      if (CENTRAL_DEF_FORMATIONS.includes(oppForm) || oppTac === 'parkthebus' || oppTac === 'counter') {
        attMult *= 1.07;
      } else if (oppTac === 'gegenpress') {
        attMult *= 0.94;
      }
    } else if (myTac === 'parkthebus') {
      // ⑤ ウルトラディフェンス：堅守ブロックで失点を大幅カットしつつ最小限のカウンター機会を残す（勝点1〜ウノゼロ狙い）
      attMult *= 0.80;
      oppAttMult *= 0.72;
      if (oppTac === 'counter') {
        oppAttMult *= 0.88; // スペースを消してカウンターを封じる
      } else if (oppTac === 'wingplay') {
        oppAttMult *= 1.07; // サイドアタックにはやや揺さぶられやすい
      }
    }

    if (isHome) {
      rawHomeLambda *= attMult;
      rawAwayLambda *= oppAttMult;
    } else {
      rawAwayLambda *= attMult;
      rawHomeLambda *= oppAttMult;
    }
  };

  applyTacticAndMatchup(hTactic, aTactic, homeStats, awayStats, aForm, true);
  applyTacticAndMatchup(aTactic, hTactic, awayStats, homeStats, hForm, false);

  // --- チーム連携・役割（キャプテン・セットプレー）補正 ---
  const hChem = typeof homeClub.teamChemistry === 'number' ? homeClub.teamChemistry : 75;
  const aChem = typeof awayClub.teamChemistry === 'number' ? awayClub.teamChemistry : 75;
  rawHomeLambda *= clamp(0.92 + (hChem / 100) * 0.14, 0.92, 1.07);
  rawAwayLambda *= clamp(0.92 + (aChem / 100) * 0.14, 0.92, 1.07);

  if (homeClub.roles && homeClub.roles.setPieceKickerId) {
    const sp = (homeClub.players || []).find(p => p.id === homeClub.roles.setPieceKickerId);
    if (sp && sp.isStarter) {
      const spPass = (typeof getPlayerFiveAttributes === 'function' ? getPlayerFiveAttributes(sp).passing : 70) || 70;
      rawHomeLambda *= (1 + clamp((spPass - 65) / 400, 0, 0.08));
    }
  }
  if (awayClub.roles && awayClub.roles.setPieceKickerId) {
    const sp = (awayClub.players || []).find(p => p.id === awayClub.roles.setPieceKickerId);
    if (sp && sp.isStarter) {
      const spPass = (typeof getPlayerFiveAttributes === 'function' ? getPlayerFiveAttributes(sp).passing : 70) || 70;
      rawAwayLambda *= (1 + clamp((spPass - 65) / 400, 0, 0.08));
    }
  }

  // --- 試合中レッドカード（10人戦の数的不利シミュレーション） ---
  const homeRedCard = Math.random() < 0.025;
  const awayRedCard = Math.random() < 0.025;
  const homeRedMinute = homeRedCard ? randInt(18, 78) : null;
  const awayRedMinute = awayRedCard ? randInt(18, 78) : null;
  if (homeRedCard) {
    const remainRatio = Math.max(0.15, (90 - homeRedMinute) / 90);
    rawHomeLambda *= (1 - 0.35 * remainRatio);
    rawAwayLambda *= (1 + 0.28 * remainRatio);
  }
  if (awayRedCard) {
    const remainRatio = Math.max(0.15, (90 - awayRedMinute) / 90);
    rawAwayLambda *= (1 - 0.35 * remainRatio);
    rawHomeLambda *= (1 + 0.28 * remainRatio);
  }

  const baseHomeLambda = clamp(rawHomeLambda, 0.18, 3.05);
  const baseAwayLambda = clamp(rawAwayLambda, 0.15, 2.75);

  // --- 途中交代（subPolicy）＆ベンチ層・疲労度を反映した前後半2フェーズ得点シミュレーション ---
  const computeSubPolicySecondHalfMult = (club, scoreDiffAtHalf) => {
    const policy = (club && club.subPolicy) ? club.subPolicy : 'balanced';
    const players = (club && Array.isArray(club.players)) ? club.players : [];
    const starters = players.filter(p => p && p.isStarter && !p.isRetired && (p.assignedPos || p.pos) !== 'GK');
    const isInj = (p) => (typeof isPlayerInjured === 'function' ? isPlayerInjured(p) : Boolean((p.injuryDays || 0) > 0 || (p.injuryWeeks || 0) > 0));
    const benchPool = players.filter(p =>
      p && !p.isStarter && !p.isRetired &&
      !(p.loanStatus && p.loanStatus.isLoanOut) && !p.onIntlDuty && !isInj(p) &&
      (p.primaryPosition || p.pos) !== 'GK'
    );
    const getOvr = (p) => (typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(p) : (p.ovr || 65));
    const starterAvg = starters.length > 0
      ? starters.reduce((s, p) => s + getOvr(p), 0) / starters.length
      : 68;
    const starterAvgFatigue = starters.length > 0
      ? starters.reduce((s, p) => s + (p.fatigue || 0), 0) / starters.length
      : 20;

    // フィールドベンチ上位4名でベンチ層を評価
    const sortedBench = [...benchPool].sort((a, b) => getOvr(b) - getOvr(a));
    const topBench = sortedBench.slice(0, 4);
    const benchAvg = topBench.length > 0
      ? topBench.reduce((s, p) => s + getOvr(p), 0) / topBench.length
      : Math.max(45, starterAvg - 12);
    // ベンチがスタメンに近いほど後半のフレッシュ投入が効く（-15〜+5 -> -0.05〜+0.06）
    const benchQualityFactor = clamp((benchAvg - (starterAvg - 7)) / 120, -0.05, 0.06);
    // スタメンが疲れているほど交代による後半リカバリー効果が大きくなる
    const fatigueRelief = clamp((starterAvgFatigue - 25) / 500, 0, 0.07);

    // ロール別ベンチ品質（守備固めはDF/DM、攻勢はFW/MF）
    const roleGroupOf = (p) => (typeof POS_ROLE_GROUP !== 'undefined' && POS_ROLE_GROUP[p.primaryPosition || p.pos]) || 'MF';
    const defBench = sortedBench.filter(p => roleGroupOf(p) === 'DF' || (p.primaryPosition || p.pos) === 'DM');
    const atkBench = sortedBench.filter(p => roleGroupOf(p) === 'FW' || (p.primaryPosition || p.pos) === 'AM' || (p.primaryPosition || p.pos) === 'LW' || (p.primaryPosition || p.pos) === 'RW');
    const defQuality = defBench.length > 0 ? clamp((getOvr(defBench[0]) - (starterAvg - 7)) / 140, -0.03, 0.05) : -0.02;
    const atkQuality = atkBench.length > 0 ? clamp((getOvr(atkBench[0]) - (starterAvg - 7)) / 140, -0.03, 0.05) : -0.02;

    let attMult = 1.0 + benchQualityFactor * 0.6 + fatigueRelief * 0.4;
    let oppAttMult = 1.0 - benchQualityFactor * 0.5 - fatigueRelief * 0.4;

    if (policy === 'fatigue') {
      // 疲労温存重視：早期交代で後半の失速を防ぐが、ベンチ層が薄いと攻撃力はやや落ちる
      attMult = 1.0 + benchQualityFactor * 1.15 + fatigueRelief * 0.9 - 0.025;
      oppAttMult = 1.0 - benchQualityFactor * 0.7 - fatigueRelief * 0.8 + 0.015;
    } else if (policy === 'defensive_lead') {
      if (scoreDiffAtHalf > 0) {
        // リード時守備固め：相手の後半得点を強く抑える代わり、自軍の追加点も抑制
        attMult = 0.89 + benchQualityFactor * 0.4;
        oppAttMult = clamp(0.84 - defQuality, 0.76, 0.92);
      } else if (scoreDiffAtHalf === 0) {
        attMult = 0.97 + benchQualityFactor * 0.5;
        oppAttMult = 0.96 - defQuality * 0.5;
      }
    } else if (policy === 'attack_chase') {
      if (scoreDiffAtHalf < 0) {
        // ビハインド時攻勢：攻撃陣を早期投入して得点力を引き上げるが、カウンター被弾リスクも増す
        attMult = clamp(1.15 + atkQuality + fatigueRelief * 0.5, 1.08, 1.24);
        oppAttMult = clamp(1.12 - benchQualityFactor * 0.3, 1.05, 1.18);
      } else if (scoreDiffAtHalf === 0) {
        attMult = clamp(1.09 + atkQuality * 0.8, 1.04, 1.16);
        oppAttMult = clamp(1.07 - benchQualityFactor * 0.2, 1.02, 1.12);
      }
    }

    return {
      policy,
      attMult: clamp(attMult, 0.78, 1.26),
      oppAttMult: clamp(oppAttMult, 0.75, 1.22)
    };
  };

  // 前半（46%ウェイト）
  const homeLambda1 = baseHomeLambda * 0.46;
  const awayLambda1 = baseAwayLambda * 0.46;
  const htHomeScore = samplePoisson(homeLambda1);
  const htAwayScore = samplePoisson(awayLambda1);
  const htDiff = htHomeScore - htAwayScore;

  // 後半（54%ウェイト × 両チームの交代方針・ベンチ層補正）
  const homeSubAdj = computeSubPolicySecondHalfMult(homeClub, htDiff);
  const awaySubAdj = computeSubPolicySecondHalfMult(awayClub, -htDiff);
  const homeLambda2 = clamp(baseHomeLambda * 0.54 * homeSubAdj.attMult * awaySubAdj.oppAttMult, 0.08, 1.85);
  const awayLambda2 = clamp(baseAwayLambda * 0.54 * awaySubAdj.attMult * homeSubAdj.oppAttMult, 0.07, 1.65);

  const shHomeScore = samplePoisson(homeLambda2);
  const shAwayScore = samplePoisson(awayLambda2);

  const homeLambda = clamp(homeLambda1 + homeLambda2, 0.18, 3.25);
  const awayLambda = clamp(awayLambda1 + awayLambda2, 0.15, 2.95);

  const homeScore = htHomeScore + shHomeScore;
  const awayScore = htAwayScore + shAwayScore;

  // 3. シュート数の算出（ゲーゲンプレスでUP、ウルトラディフェンスで少なめ、スコア以上のシュート数を保証）
  let baseHomeShots = Math.round(homeLambda * 5.2 + (homePossession - 50) * 0.12 + randInt(1, 4));
  let baseAwayShots = Math.round(awayLambda * 5.2 + (awayPossession - 50) * 0.12 + randInt(1, 4));
  if (hTactic === 'gegenpress') baseHomeShots = Math.round(baseHomeShots * 1.25 + 1);
  if (aTactic === 'gegenpress') baseAwayShots = Math.round(baseAwayShots * 1.25 + 1);
  if (hTactic === 'parkthebus') baseHomeShots = Math.min(baseHomeShots, Math.max(homeScore + 2, randInt(3, 6)));
  if (aTactic === 'parkthebus') baseAwayShots = Math.min(baseAwayShots, Math.max(awayScore + 2, randInt(3, 6)));

  const homeShots = Math.max(homeScore, clamp(baseHomeShots, 1, 28));
  const awayShots = Math.max(awayScore, clamp(baseAwayShots, 1, 26));

  // 4. 枠内シュート数（スコア以上、シュート数以下の妥当な枠内率: 約30%〜46%）
  const homeSotRatio = clamp(0.28 + (homeStats.avgEffOvr - 60) * 0.0045 + (Math.random() * 0.08 - 0.04), 0.24, 0.50);
  const awaySotRatio = clamp(0.28 + (awayStats.avgEffOvr - 60) * 0.0045 + (Math.random() * 0.08 - 0.04), 0.24, 0.50);
  const homeOnTarget = Math.max(homeScore, Math.min(homeShots, Math.round(homeShots * homeSotRatio)));
  const awayOnTarget = Math.max(awayScore, Math.min(awayShots, Math.round(awayShots * awaySotRatio)));

  // 5. ゴール期待値（xG: Expected Goals）：長期平均が実得点・lambdaと整合する現実レンジへ補正
  const rawHomeXg = (homeLambda * 0.48) + (homeShots * 0.045) + (homeOnTarget * 0.05) + (randInt(-12, 12) * 0.01);
  const rawAwayXg = (awayLambda * 0.48) + (awayShots * 0.045) + (awayOnTarget * 0.05) + (randInt(-12, 12) * 0.01);
  const homeXg = Math.round(clamp(rawHomeXg, 0.08, 4.40) * 100) / 100;
  const awayXg = Math.round(clamp(rawAwayXg, 0.08, 4.20) * 100) / 100;

  // 6. パス総数およびパス成功率：ボール支配率、戦術テンポ、中盤（CM/DM）の能力から算出
  const baseMatchPasses = 860
    + (hTactic === 'possession' ? 45 : (hTactic === 'parkthebus' ? -35 : 0))
    + (aTactic === 'possession' ? 45 : (aTactic === 'parkthebus' ? -35 : 0))
    + randInt(-30, 30);
  const homePasses = Math.round(baseMatchPasses * (homePossession / 100));
  const awayPasses = Math.max(120, baseMatchPasses - homePasses);

  const homePassAccBase = 74 + (homeStats.cmDmPassScore - 65) * 0.32 + (homePossession - 50) * 0.10 + (hTactic === 'possession' ? 3 : 0) - (aTactic === 'gegenpress' ? 2.5 : 0) - (hTactic === 'parkthebus' ? 3 : 0);
  const awayPassAccBase = 74 + (awayStats.cmDmPassScore - 65) * 0.32 + (awayPossession - 50) * 0.10 + (aTactic === 'possession' ? 3 : 0) - (hTactic === 'gegenpress' ? 2.5 : 0) - (aTactic === 'parkthebus' ? 3 : 0);
  const homePassAccuracy = clamp(Math.round(homePassAccBase + randInt(-2, 2)), 66, 92);
  const awayPassAccuracy = clamp(Math.round(awayPassAccBase + randInt(-2, 2)), 66, 92);

  const isPlayerInvolvedSim = Boolean((homeClub && homeClub.isPlayer) || (awayClub && awayClub.isPlayer));
  const isFastFwdLeague = typeof isFastForwardingSeason !== 'undefined' && Boolean(isFastForwardingSeason);
  if (isPlayerInvolvedSim && !isFastFwdLeague && typeof SimPitchEngine !== 'undefined' && SimPitchEngine && typeof SimPitchEngine.simulateMatch === 'function') {
    const { homeOvr: simHomeOvr, awayOvr: simAwayOvr } = computeCalibratedSimPitchOvrPair(homeLambda, awayLambda);
    const simHomeStarters = ensureClubStartersForMatch(homeClub);
    const simAwayStarters = ensureClubStartersForMatch(awayClub);
    const pitchSim = SimPitchEngine.simulateMatch(
      buildSimPitchTeamPayload(homeClub, simHomeOvr, hTactic, simHomeStarters),
      buildSimPitchTeamPayload(awayClub, simAwayOvr, aTactic, simAwayStarters),
      { minutes: 90, seed: (Date.now() ^ Math.floor(Math.random() * 1000000)) >>> 0, recordFrames: true }
    );
    const pHomeScore = pitchSim.homeGoals;
    const pAwayScore = pitchSim.awayGoals;
    const pHNorm = normalizePitchShots(pitchSim.homeShots, pitchSim.homeOnTarget, pHomeScore);
    const pANorm = normalizePitchShots(pitchSim.awayShots, pitchSim.awayOnTarget, pAwayScore);
    // 案A: スコア・得点者は物理シムを維持しつつ、スタッツは統計モデル主体(70〜72%)＋物理シム補助(28〜30%)のハイブリッドで戦力差・戦術差を明瞭に反映
    const simPossRaw = (typeof pitchSim.homePossession === 'number' && !Number.isNaN(pitchSim.homePossession))
      ? pitchSim.homePossession
      : homePossession;
    const pHomePoss = clamp(Math.round(homePossession * 0.72 + simPossRaw * 0.28), 26, 74);
    const pAwayPoss = 100 - pHomePoss;
    const blendedHShots = Math.round(homeShots * 0.70 + pHNorm.shots * 0.30 + clamp(pHomeScore - homeScore, -2, 3) * 0.9);
    const blendedAShots = Math.round(awayShots * 0.70 + pANorm.shots * 0.30 + clamp(pAwayScore - awayScore, -2, 3) * 0.9);
    const pHomeShots = Math.max(pHomeScore, clamp(blendedHShots, Math.max(2, pHomeScore), 28));
    const pAwayShots = Math.max(pAwayScore, clamp(blendedAShots, Math.max(2, pAwayScore), 26));
    const pHRawSotRatio = pHNorm.shots > 0 ? clamp(pHNorm.onTarget / pHNorm.shots, 0.24, 0.50) : homeSotRatio;
    const pARawSotRatio = pANorm.shots > 0 ? clamp(pANorm.onTarget / pANorm.shots, 0.24, 0.50) : awaySotRatio;
    const pHomeOnTarget = Math.max(pHomeScore, Math.min(pHomeShots, Math.round(pHomeShots * (homeSotRatio * 0.70 + pHRawSotRatio * 0.30))));
    const pAwayOnTarget = Math.max(pAwayScore, Math.min(pAwayShots, Math.round(pAwayShots * (awaySotRatio * 0.70 + pARawSotRatio * 0.30))));
    const pHomeXg = Math.round(clamp(
      (homeLambda * 0.42) + (pHomeShots * 0.042) + (pHomeOnTarget * 0.075) + (pHomeScore * 0.14) + (randInt(-8, 8) * 0.01),
      Math.max(0.08, pHomeScore * 0.18),
      4.60
    ) * 100) / 100;
    const pAwayXg = Math.round(clamp(
      (awayLambda * 0.42) + (pAwayShots * 0.042) + (pAwayOnTarget * 0.075) + (pAwayScore * 0.14) + (randInt(-8, 8) * 0.01),
      Math.max(0.08, pAwayScore * 0.18),
      4.40
    ) * 100) / 100;
    const pHomePasses = Math.round(baseMatchPasses * (pHomePoss / 100));
    const pAwayPasses = Math.max(120, baseMatchPasses - pHomePasses);
    const pHomePassAcc = clamp(Math.round(homePassAccBase + (pHomePoss - homePossession) * 0.10 + randInt(-1, 1)), 66, 92);
    const pAwayPassAcc = clamp(Math.round(awayPassAccBase + (pAwayPoss - awayPossession) * 0.10 + randInt(-1, 1)), 66, 92);
    return {
      homeScore: pHomeScore,
      awayScore: pAwayScore,
      homePossession: pHomePoss,
      awayPossession: pAwayPoss,
      homeShots: pHomeShots,
      awayShots: pAwayShots,
      homeOnTarget: pHomeOnTarget,
      awayOnTarget: pAwayOnTarget,
      homeXg: pHomeXg,
      awayXg: pAwayXg,
      homePasses: pHomePasses,
      awayPasses: pAwayPasses,
      homePassAccuracy: pHomePassAcc,
      awayPassAccuracy: pAwayPassAcc,
      homeTactic: hTactic,
      awayTactic: aTactic,
      homeFormation: hForm,
      awayFormation: aForm,
      homeRedCard,
      awayRedCard,
      homeRedMinute,
      awayRedMinute,
      _simResult: pitchSim
    };
  }

  return {
    homeScore,
    awayScore,
    homePossession,
    awayPossession,
    homeShots,
    awayShots,
    homeOnTarget,
    awayOnTarget,
    homeXg,
    awayXg,
    homePasses,
    awayPasses,
    homePassAccuracy,
    awayPassAccuracy,
    homeTactic: hTactic,
    awayTactic: aTactic,
    homeFormation: hForm,
    awayFormation: aForm,
    homeRedCard,
    awayRedCard,
    homeRedMinute,
    awayRedMinute
  };
}

/**
 * FotMob型の機械採点ロジックで試合出場選手の評価点を一括算出・付与し、MOMを選定する
 * - 個人詳細スタッツ（シュート/xG・決定機逸・キーパス/xA・パス成功率・ドリブル・守備貢献・GK PSxG抑止/セーブ・ファウル・警告/退場）を直接反映
 * - チーム勝敗バイアスは控えめ（勝 +0.16 / 負 -0.15）とし、勝チームの低調選手(6点台)や敗戦チームの躍動選手(7〜8点台)を自然に表現
 * - レッドカード（一発退場・警告2枚目・早期退場）は大幅減点＋上限キャップを適用
 */
function calculateAndAssignMatchRatings(homeClub, awayClub, homeStarters, awayStarters, homeSubs = [], awaySubs = [], homeScore = 0, awayScore = 0, allMatchGoals = [], options = {}) {
  const { recordOfficial = true, playerMatchStats = null, cardsMap = null, redCardEvents = null } = options;
  const isHomeWin = homeScore > awayScore;
  const isDraw = homeScore === awayScore;
  const isAwayWin = homeScore < awayScore;

  const sampleNormal01 = () => {
    const u1 = Math.max(1e-7, Math.random());
    const u2 = Math.random();
    return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  };

  const redEventByPlayerId = new Map();
  if (Array.isArray(redCardEvents)) {
    redCardEvents.forEach(ev => {
      if (ev && ev.player && ev.player.id != null) {
        redEventByPlayerId.set(String(ev.player.id), ev);
      }
    });
  }

  const getCardCounts = (p, pm) => {
    const ycFromMap = (cardsMap && p && p.id && cardsMap[p.id]) ? (cardsMap[p.id].yellow || 0) : 0;
    const rcFromMap = (cardsMap && p && p.id && cardsMap[p.id]) ? (cardsMap[p.id].red || 0) : 0;
    const yc = pm && typeof pm.yc === 'number' ? pm.yc : ycFromMap;
    const rc = pm && typeof pm.rc === 'number' ? pm.rc : rcFromMap;
    return { yc, rc };
  };

  const resolveDetailRole = (pos) => {
    if (pos === 'GK') return 'GK';
    if (pos === 'CB') return 'CB';
    if (['LB', 'RB', 'LWB', 'RWB', 'SB'].includes(pos)) return 'SB';
    if (pos === 'DM') return 'DM';
    if (pos === 'AM') return 'AM';
    if (['LW', 'RW', 'WG', 'LM', 'RM', 'SM'].includes(pos)) return 'WG';
    if (['CF', 'ST'].includes(pos)) return 'CF';
    return 'CM';
  };

  const calcGoalAssistBonus = (goalsCount, assistsCount, pkGoalsCount, isMatchWinner) => {
    let bonus = 0;
    let remPk = Math.min(goalsCount, pkGoalsCount || 0);
    for (let i = 0; i < goalsCount; i++) {
      const isPk = remPk > 0;
      if (isPk) remPk -= 1;
      const baseG = isPk ? 0.65 : 0.82;
      const decay = i === 0 ? 1.0 : (i === 1 ? 0.84 : 0.68);
      bonus += baseG * decay;
    }
    if (isMatchWinner && goalsCount > 0) bonus += 0.14;
    for (let i = 0; i < assistsCount; i++) {
      bonus += i === 0 ? 0.54 : 0.42;
    }
    return bonus;
  };

  const calcStatDrivenDelta = (p, pm, detailRole, roleGroup, conceded, isSub, playedMins) => {
    if (!pm) return 0;
    let delta = 0;
    const minScale = isSub ? clamp(playedMins / 45, 0.35, 1.0) : 1.0;

    if (detailRole === 'GK') {
      const gc = typeof pm.gc === 'number' ? pm.gc : conceded;
      const sv = pm.sv || 0;
      const psxg = typeof pm.psxg === 'number' ? pm.psxg : gc;
      // FotMob GK評価の核：期待失点(PSxG)よりどれだけ防いだか＋セーブ本数
      const goalsPrevented = psxg - gc;
      delta += clamp(goalsPrevented * 0.58, -1.05, 1.25);
      delta += clamp(sv * 0.11 - 0.16, -0.24, 0.72);
      if (conceded === 0 && !isSub) delta += 0.46;
      else if (gc >= 4) delta -= 0.52;
      else if (gc === 3) delta -= 0.30;
      else if (gc === 2) delta -= 0.12;
      delta += clamp((pm.lb || 0) * 0.035, 0, 0.20);
      if ((pm.pa || 0) >= 12) {
        const acc = ((pm.pc || 0) / pm.pa) * 100;
        delta += clamp((acc - 70) * 0.014, -0.18, 0.18);
      }
      return delta;
    }

    // 1. シュート・決定機逸（xG超過/未達）
    const sh = pm.sh || 0;
    const sot = pm.sot || 0;
    const g = pm.g || 0;
    const a = pm.a || 0;
    const xg = pm.xg || 0;
    const nonGoalSot = Math.max(0, sot - g);
    delta += clamp(nonGoalSot * 0.085, 0, 0.30);
    if (xg > g + 0.18) {
      // 決定機を外した減点（高xGで無得点ほど明確に下がる）
      delta -= clamp((xg - g - 0.12) * 0.52, 0, 0.68);
    }
    if (!isSub && (detailRole === 'CF' || detailRole === 'WG') && playedMins >= 60 && sh === 0 && (pm.kp || 0) === 0 && g === 0 && a === 0) {
      // 前線の選手が試合から消えた場合
      delta -= 0.36;
    }

    // 2. チャンスメイク（非アシストのキーパス・xA・ドリブル・クロス）
    const extraKp = Math.max(0, (pm.kp || 0) - a);
    const extraXa = Math.max(0, (pm.xa || 0) - a * 0.22);
    delta += clamp(extraKp * 0.12, 0, 0.50);
    delta += clamp(extraXa * 0.65, 0, 0.42);
    delta += clamp((pm.dr || 0) * 0.09, 0, 0.38);
    delta += clamp((pm.cr || 0) * 0.07, 0, 0.24);

    // 3. パス精度・ゲーム支配（期待成功率との差分）
    const pa = pm.pa || 0;
    const pc = pm.pc || 0;
    if (pa >= 12) {
      const acc = (pc / pa) * 100;
      const expAcc = (detailRole === 'CB' || detailRole === 'DM') ? 84
        : ((detailRole === 'CM' || detailRole === 'SB') ? 80
          : ((detailRole === 'AM' || detailRole === 'WG') ? 76 : 71));
      delta += clamp((acc - expAcc) * 0.026, -0.38, 0.36);
    }
    if (!isSub && (roleGroup === 'MF' || roleGroup === 'DF') && pc >= 44) {
      delta += clamp((pc - 42) * 0.0085, 0, 0.28);
    }
    delta += clamp((pm.lb || 0) * 0.048, 0, 0.24);

    // 4. 守備貢献（タックル・インターセプト・クリア・ブロック・空中戦）
    const defScore = (pm.tk || 0) * 0.11 + (pm.ic || 0) * 0.12 + (pm.cl || 0) * 0.055 + (pm.bl || 0) * 0.13 + (pm.aw || 0) * 0.055;
    const expDefBase = detailRole === 'CB' ? 0.78
      : ((detailRole === 'SB' || detailRole === 'DM') ? 0.60
        : (detailRole === 'CM' ? 0.40 : (detailRole === 'AM' || detailRole === 'WG' ? 0.20 : 0.16)));
    const expDef = expDefBase * minScale;
    delta += clamp((defScore - expDef) * 0.80, -0.38 * minScale, 0.70);

    // 5. 守備陣・DMの失点/無失点評価
    if (!isSub && roleGroup === 'DF') {
      if (conceded === 0) delta += 0.38;
      else if (conceded >= 4) delta -= 0.72;
      else if (conceded === 3) delta -= 0.46;
      else if (conceded === 2) delta -= 0.20;
    } else if (!isSub && detailRole === 'DM') {
      if (conceded === 0) delta += 0.18;
      else if (conceded >= 4) delta -= 0.34;
      else if (conceded === 3) delta -= 0.18;
    }

    // 6. ファウル過多
    const fl = pm.fl || 0;
    if (fl >= 3) {
      delta -= clamp((fl - 2) * 0.09, 0, 0.34);
    }

    return delta;
  };

  const applyDisciplinePenalty = (r, p, yc, rc, goalsInMatch) => {
    let next = r;
    if (rc > 0) {
      const redEv = p && p.id != null ? redEventByPlayerId.get(String(p.id)) : null;
      const isSecondYellow = Boolean((redEv && redEv.isSecondYellow) || yc >= 2);
      const redMin = (redEv && typeof redEv.minute === 'number') ? redEv.minute : 62;
      if (isSecondYellow) {
        const earlyExtra = clamp((65 - redMin) * 0.008, 0, 0.30);
        next -= (1.35 + earlyExtra);
      } else {
        // 一発退場：前半〜中盤の早期退場ほど厳しい減点
        const earlyExtra = clamp((65 - redMin) * 0.013, 0, 0.50);
        next -= (1.55 + earlyExtra);
      }
      const redCap = goalsInMatch > 0 ? Math.min(6.4, 5.5 + goalsInMatch * 0.55) : 5.6;
      next = Math.min(next, redCap);
    } else if (yc > 0) {
      next -= 0.25 * yc;
    }
    return next;
  };

  const assignGroup = (club, starters, subs, scored, conceded, isWin, isDraw) => {
    const goalDiff = scored - conceded;
    starters.forEach(p => {
      const pm = (playerMatchStats && p && p.id) ? (playerMatchStats[p.id] || null) : null;
      const pos = (pm && pm.pos) || p.assignedPos || p.primaryPosition || p.pos || 'CM';
      const detailRole = resolveDetailRole(pos);
      const roleGroup = POS_ROLE_GROUP[pos] || (detailRole === 'GK' ? 'GK' : ((detailRole === 'CB' || detailRole === 'SB') ? 'DF' : ((detailRole === 'CF' || detailRole === 'WG') ? 'FW' : 'MF')));
      const { yc, rc } = getCardCounts(p, pm);
      const playedMins = (pm && typeof pm.min === 'number') ? pm.min : 90;

      // ベース評価（中立 6.45：勝敗バイアスは控えめにし、個人スタッツと個人波で差がつく設計）
      let r = 6.45;
      const pBaseOvr = typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(p) : 70;
      r += clamp((pBaseOvr - 70) * 0.008, -0.08, 0.14);

      if (isWin) r += 0.16 + (goalDiff >= 3 ? 0.08 : 0);
      else if (!isDraw) r -= 0.15 + (goalDiff <= -3 ? 0.10 : 0);

      const goalsInMatch = (allMatchGoals || []).filter(s => s && s.scorer && s.scorer.id === p.id).length;
      const assistsInMatch = (allMatchGoals || []).filter(s => s && s.assister && s.assister.id === p.id).length;
      const pkGoalsInMatch = pm ? (pm.pkg || 0) : (allMatchGoals || []).filter(s => s && s.scorer && s.scorer.id === p.id && s.goalType === 'penalty').length;
      const isMwg = pm ? Boolean(pm.mwg) : false;
      r += calcGoalAssistBonus(goalsInMatch, assistsInMatch, pkGoalsInMatch, isMwg);

      if (pm) {
        r += calcStatDrivenDelta(p, pm, detailRole, roleGroup, conceded, false, playedMins);
      } else {
        // 単独呼び出しフォールバック（playerMatchStats なし）
        if (conceded === 0 && (roleGroup === 'GK' || roleGroup === 'DF')) r += 0.42;
        else if (conceded >= 4 && (roleGroup === 'GK' || roleGroup === 'DF')) r -= 0.65;
        else if (conceded === 3 && (roleGroup === 'GK' || roleGroup === 'DF')) r -= 0.40;
        else if (conceded === 2 && (roleGroup === 'GK' || roleGroup === 'DF')) r -= 0.18;
      }

      if (p.assignedPos) {
        const fitInfo = getPositionFitInfo(p, p.assignedPos);
        if (fitInfo.type === 'sub') r -= 0.08;
        else if (fitInfo.type === 'out') r -= 0.24;
      }

      const ftg = typeof p.fatigue === 'number' ? p.fatigue : 0;
      if (ftg >= 80) r -= 0.15;

      // スタッツに表れないデュエル・ロスト・ポジショニング等の個人パフォーマンス波
      const waveStd = pm ? 0.36 : 0.46;
      const waveCap = pm ? 0.82 : 0.95;
      r += clamp(sampleNormal01() * waveStd, -waveCap, waveCap);

      // カード・退場ペナルティ（退場時は上限キャップも適用）
      r = applyDisciplinePenalty(r, p, yc, rc, goalsInMatch);

      r = clamp(r, 3.2, 9.9);
      p.lastMatchRating = Number(r.toFixed(1));
      if (pm) pm.rat = p.lastMatchRating;
      if (recordOfficial) {
        p.totalRating = (p.totalRating || 0) + p.lastMatchRating;
        p.ratedAppearances = (p.ratedAppearances || 0) + 1;
        if (typeof recordPlayerClubStintDelta === 'function' && club && club.id) {
          recordPlayerClubStintDelta(p, club, club.name, { totalRating: p.lastMatchRating, ratedAppearances: 1 });
        }
        if (typeof applyPostMatchRealTimeGrowth === 'function') {
          applyPostMatchRealTimeGrowth(p, club, p.lastMatchRating, goalsInMatch, assistsInMatch);
        }
      }
    });

    (subs || []).forEach(p => {
      const pm = (playerMatchStats && p && p.id) ? (playerMatchStats[p.id] || null) : null;
      const inMin = typeof p.lastMatchSubMinute === 'number' ? p.lastMatchSubMinute : 68;
      const playedMins = (pm && typeof pm.min === 'number') ? pm.min : Math.max(1, 90 - inMin);
      const goalsInMatch = (allMatchGoals || []).filter(s => s && s.scorer && s.scorer.id === p.id).length;
      const assistsInMatch = (allMatchGoals || []).filter(s => s && s.assister && s.assister.id === p.id).length;
      const { yc, rc } = getCardCounts(p, pm);

      // 15分未満かつ得点・アシスト・退場いずれも無しの場合は評価なし
      if (playedMins < 15 && goalsInMatch === 0 && assistsInMatch === 0 && rc === 0) {
        p.lastMatchRating = null;
        if (pm) pm.rat = null;
        return;
      }

      const pos = (pm && pm.pos) || p.assignedPos || p.primaryPosition || p.pos || 'CM';
      const detailRole = resolveDetailRole(pos);
      const roleGroup = POS_ROLE_GROUP[pos] || (detailRole === 'GK' ? 'GK' : ((detailRole === 'CB' || detailRole === 'SB') ? 'DF' : ((detailRole === 'CF' || detailRole === 'WG') ? 'FW' : 'MF')));

      let r = playedMins >= 30 ? 6.35 : (playedMins >= 15 ? 6.20 : 6.05);
      if (isWin) r += 0.12;
      else if (!isDraw) r -= 0.10;

      const pkGoalsInMatch = pm ? (pm.pkg || 0) : 0;
      const isMwg = pm ? Boolean(pm.mwg) : false;
      r += calcGoalAssistBonus(goalsInMatch, assistsInMatch, pkGoalsInMatch, isMwg);
      if (pm) {
        r += calcStatDrivenDelta(p, pm, detailRole, roleGroup, conceded, true, playedMins) * 0.78;
      }
      r += clamp(sampleNormal01() * 0.28, -0.58, 0.58);
      r = applyDisciplinePenalty(r, p, yc, rc, goalsInMatch);

      r = clamp(r, 3.2, 9.6);
      p.lastMatchRating = Number(r.toFixed(1));
      if (pm) pm.rat = p.lastMatchRating;
      if (recordOfficial) {
        p.totalRating = (p.totalRating || 0) + p.lastMatchRating;
        p.ratedAppearances = (p.ratedAppearances || 0) + 1;
        if (typeof recordPlayerClubStintDelta === 'function' && club && club.id) {
          recordPlayerClubStintDelta(p, club, club.name, { totalRating: p.lastMatchRating, ratedAppearances: 1 });
        }
        if (typeof applyPostMatchRealTimeGrowth === 'function') {
          applyPostMatchRealTimeGrowth(p, club, p.lastMatchRating, goalsInMatch, assistsInMatch);
        }
      }
    });
  };

  assignGroup(homeClub, homeStarters, homeSubs, homeScore, awayScore, isHomeWin, isDraw);
  assignGroup(awayClub, awayStarters, awaySubs, awayScore, homeScore, isAwayWin, isDraw);

  // 全出場選手から MOM（Man of the Match）を選出（評価あり選手のみ対象・退場者は原則除外）
  const allEntries = [];
  const pushEntry = (p, club, isWinner) => {
    if (!p || typeof p.lastMatchRating !== 'number') return;
    const pm = (playerMatchStats && p.id) ? (playerMatchStats[p.id] || null) : null;
    const { rc } = getCardCounts(p, pm);
    allEntries.push({ p, club, isWinner, hasRed: rc > 0 });
  };
  homeStarters.forEach(p => pushEntry(p, homeClub, isHomeWin));
  awayStarters.forEach(p => pushEntry(p, awayClub, isAwayWin));
  (homeSubs || []).forEach(p => pushEntry(p, homeClub, isHomeWin));
  (awaySubs || []).forEach(p => pushEntry(p, awayClub, isAwayWin));

  allEntries.sort((a, b) => {
    if (a.hasRed !== b.hasRed) return a.hasRed ? 1 : -1;
    const ratDiff = (b.p.lastMatchRating || 6.5) - (a.p.lastMatchRating || 6.5);
    if (Math.abs(ratDiff) > 0.01) return ratDiff;
    if (a.isWinner !== b.isWinner) return b.isWinner ? 1 : -1;
    const goalsA = (allMatchGoals || []).filter(s => s && s.scorer && s.scorer.id === a.p.id).length;
    const goalsB = (allMatchGoals || []).filter(s => s && s.scorer && s.scorer.id === b.p.id).length;
    if (goalsB !== goalsA) return goalsB - goalsA;
    return (b.p.goals || 0) - (a.p.goals || 0);
  });

  const momEntry = allEntries[0];
  allEntries.forEach(entry => {
    const isMom = Boolean(momEntry && entry.p.id === momEntry.p.id);
    entry.p.isMOM = isMom;
    if (playerMatchStats && entry.p && entry.p.id && playerMatchStats[entry.p.id]) {
      playerMatchStats[entry.p.id].isMom = isMom ? 1 : 0;
    }
    if (isMom && recordOfficial) {
      entry.p.momCount = (entry.p.momCount || 0) + 1;
      if (!entry.p.careerStats) entry.p.careerStats = { appearances: entry.p.appearances || 0, goals: entry.p.goals || 0, assists: entry.p.assists || 0 };
      entry.p.careerStats.momCount = (entry.p.careerStats.momCount || 0) + 1;
      if (typeof recordPlayerClubStintDelta === 'function' && entry.club && entry.club.id) {
        recordPlayerClubStintDelta(entry.p, entry.club, entry.club.name, { momCount: 1 });
      }
    }
    if (isMom && typeof clamp === 'function') {
      entry.p.morale = clamp((entry.p.morale || 75) + 3, 10, 100);
    }
    if (typeof updatePlayerFormAfterMatch === 'function') {
      const isHomeP = entry.club === homeClub;
      const conceded = isHomeP ? awayScore : homeScore;
      const role = POS_ROLE_GROUP[entry.p.assignedPos || entry.p.pos];
      const goalsInMatch = (allMatchGoals || []).filter(s => s && s.scorer && s.scorer.id === entry.p.id).length;
      const assistsInMatch = (allMatchGoals || []).filter(s => s && s.assister && s.assister.id === entry.p.id).length;
      updatePlayerFormAfterMatch(entry.p, {
        rating: entry.p.lastMatchRating,
        goals: goalsInMatch,
        assists: assistsInMatch,
        isMom,
        isWin: entry.isWinner,
        isDraw,
        isCleanSheet: conceded === 0 && (role === 'GK' || role === 'DF')
      });
    }
  });

  return {
    momPlayer: momEntry ? momEntry.p : null,
    momClub: momEntry ? momEntry.club : homeClub,
    momRating: momEntry ? (momEntry.p.lastMatchRating || 7.5).toFixed(1) : '7.5'
  };
}

/**
 * 試合中の自動選手交代（最大5人枠・交代方針対応）を実行
 */
function executeAutoSubstitutions(club, starters, bench, matchMinute = 68, scoreDiff = 0, subPolicy = null, alreadySubbedCount = 0) {
  if (!club || !Array.isArray(starters) || !Array.isArray(bench)) return { subsIn: [], subEvents: [] };
  const maxSubs = 5;
  const remainSlots = Math.max(0, maxSubs - (alreadySubbedCount || 0));
  if (remainSlots <= 0 || bench.length === 0) return { subsIn: [], subEvents: [] };

  const policy = subPolicy || club.subPolicy || 'balanced';
  const starterIdSet = new Set(starters.filter(Boolean).map(p => p.id));
  const availBench = bench.filter(p => p && !starterIdSet.has(p.id) && !p.isRetired && !(p.injuryDays > 0 || p.injuryWeeks > 0) && !(p.loanStatus && p.loanStatus.isLoanOut) && !p.onIntlDuty && (p.primaryPosition || p.pos) !== 'GK');
  if (availBench.length === 0) return { subsIn: [], subEvents: [] };

  let desiredCount = 3;
  if (policy === 'fatigue') desiredCount = 4;
  else if (policy === 'defensive_lead' && scoreDiff > 0) desiredCount = 4;
  else if (policy === 'attack_chase' && scoreDiff <= 0) desiredCount = 4;
  if (Math.random() < 0.35) desiredCount = Math.min(5, desiredCount + 1);
  desiredCount = Math.min(remainSlots, desiredCount, availBench.length);

  const getPosSubOutBias = (pos) => {
    if (pos === 'CB') return -13;
    if (pos === 'LW' || pos === 'RW' || pos === 'WG' || pos === 'LM' || pos === 'RM' || pos === 'SM') return 10;
    if (pos === 'CF' || pos === 'ST' || pos === 'AM') return 9;
    if (pos === 'LB' || pos === 'RB' || pos === 'LWB' || pos === 'RWB' || pos === 'SB') return 7;
    if (pos === 'CM' || pos === 'DM') return 7;
    return 4;
  };

  const outScored = starters
    .filter(p => p && (p.assignedPos || p.pos) !== 'GK')
    .map(p => {
      const pos = p.assignedPos || p.pos || 'CM';
      const role = POS_ROLE_GROUP[pos] || 'MF';
      const ftg = p.fatigue || 0;
      const sta = typeof getPlayerStaminaVal === 'function' ? getPlayerStaminaVal(p) : 70;
      const posBias = getPosSubOutBias(pos);
      const jitter = (Math.random() - 0.5) * 10;
      let score = 0;

      if (policy === 'fatigue') {
        score = ftg * 1.15 + (pos === 'CB' ? -9 : posBias * 0.5) + jitter;
      } else if (policy === 'defensive_lead' && scoreDiff > 0) {
        const leadBonus = role === 'FW' ? 14 : ((pos === 'AM' || pos === 'LM' || pos === 'RM') ? 7 : 0);
        const cbHold = pos === 'CB' ? -18 : posBias * 0.55;
        score = ftg * 0.65 + leadBonus + cbHold + jitter;
      } else if (policy === 'attack_chase' && scoreDiff <= 0) {
        const chaseBonus = (pos === 'LB' || pos === 'RB' || pos === 'LWB' || pos === 'RWB' || pos === 'DM')
          ? 11
          : (pos === 'CB' ? -8 : posBias * 0.75);
        score = ftg * 0.65 + (75 - sta) * 0.2 + chaseBonus + jitter;
      } else {
        score = ftg * 0.85 + (75 - sta) * 0.25 + posBias + jitter;
      }
      return { p, pos, role, score };
    })
    .sort((a, b) => b.score - a.score);

  const subsIn = [];
  const subEvents = [];
  const usedBenchIds = new Set();
  let cbSubbedOutCount = 0;

  const isPlayerNaturalOrSubForPos = (player, targetPos) => {
    if (!player || !targetPos) return { type: 'none', factor: 0.6 };
    if (typeof getPositionFitInfo === 'function') {
      return getPositionFitInfo(player, targetPos);
    }
    const pPos = player.primaryPosition || player.pos || 'CM';
    if (pPos === targetPos) return { type: 'main', factor: 1.0 };
    const subs = Array.isArray(player.subPositions) ? player.subPositions : (Array.isArray(player.secondaryPositions) ? player.secondaryPositions : []);
    if (subs.includes(targetPos)) return { type: 'sub', factor: 0.92 };
    if ((POS_ROLE_GROUP[pPos] || 'MF') === (POS_ROLE_GROUP[targetPos] || 'MF')) return { type: 'semi', factor: 0.80 };
    return { type: 'none', factor: 0.60 };
  };

  const scoreBenchCandidateForOutPos = (b, outPos, outRole, tacticalSwapMode = null) => {
    const bPos = b.primaryPosition || b.pos || 'CM';
    const bRole = POS_ROLE_GROUP[bPos] || 'MF';
    const ovr = typeof getEffectivePlayerRatingForSlot === 'function'
      ? getEffectivePlayerRatingForSlot(b, outPos)
      : getPlayerOverallRating(b);
    const rawOvr = getPlayerOverallRating(b);
    const isSuperSub = Array.isArray(b.traits) && b.traits.includes('スーパーサブ');
    const superSubBonus = isSuperSub ? (scoreDiff <= 0 ? 12 : 6) : 0;

    // 戦術的な守備固め・攻撃投入の1人目（例：リード時にFW/AM→DF/DM、ビハインド時にSB/DM→FW/AM）
    if (tacticalSwapMode === 'defensive_lead') {
      const isDefReinforce = bRole === 'DF' || bPos === 'DM';
      if (!isDefReinforce) return -Infinity;
      return (bPos === 'DM' || bPos === 'CB' ? 80 : 65) + rawOvr;
    }
    if (tacticalSwapMode === 'attack_chase') {
      const isAtkReinforce = bRole === 'FW' || bPos === 'AM';
      if (!isAtkReinforce) return -Infinity;
      return (bPos === 'CF' || bPos === 'ST' || bPos === 'LW' || bPos === 'RW' ? 80 : 68) + rawOvr;
    }

    const fit = isPlayerNaturalOrSubForPos(b, outPos);
    if (fit.type === 'main') {
      return 200 + ovr + superSubBonus;
    }
    if (fit.type === 'sub') {
      return 145 + ovr + superSubBonus;
    }
    // CB枠にSB/DM、SB枠に反対SB/CB等、明確な同系列近接のみ限定的に許容（完全不適性や別ライン選手は投入しない）
    if (fit.type === 'semi' || fit.type === 'adjacent') {
      const isCbSlot = outPos === 'CB';
      if (isCbSlot && bRole !== 'DF' && bPos !== 'DM') return -Infinity;
      if (!isCbSlot && bPos === 'CB' && outRole !== 'DF') return -Infinity;
      return 70 + ovr;
    }
    // 同一ロール内でも適性が無い場合（例：CFにCBなど）は拒否。MF内/FW内の最低限の互換のみ低スコアで許容
    if (bRole === outRole && outRole !== 'DF') {
      return 25 + ovr;
    }
    return -Infinity;
  };

  for (const cand of outScored) {
    if (subsIn.length >= desiredCount) break;
    const outP = cand.p;
    if (!outP) continue;
    const outPos = cand.pos;
    const outRole = cand.role;
    const subIdx = subsIn.length;

    const pool = availBench.filter(b => !usedBenchIds.has(b.id));
    if (pool.length === 0) break;

    // 戦術的ロール変更は明確な状況かつ該当ポジションのOUT時のみ適用
    let tacticalSwapMode = null;
    if (policy === 'defensive_lead' && scoreDiff > 0 && subIdx === 0 && (outRole === 'FW' || outPos === 'AM')) {
      tacticalSwapMode = 'defensive_lead';
    } else if (policy === 'attack_chase' && scoreDiff <= 0 && subIdx === 0 && (outPos === 'DM' || outPos === 'LB' || outPos === 'RB' || outPos === 'LWB' || outPos === 'RWB' || outPos === 'CM')) {
      tacticalSwapMode = 'attack_chase';
    }

    // CB交代は1試合最大1名まで、かつ本適性/サブ適性のCB（またはDF）がベンチにいる場合のみ実施
    if (outPos === 'CB') {
      if (cbSubbedOutCount >= 1) continue;
      const hasBenchCb = pool.some(b => {
        const f = isPlayerNaturalOrSubForPos(b, 'CB');
        return f.type === 'main' || f.type === 'sub' || (POS_ROLE_GROUP[b.primaryPosition || b.pos] || 'MF') === 'DF';
      });
      if (!hasBenchCb) continue;
    }

    let scoredPool = pool
      .map(b => ({ b, score: scoreBenchCandidateForOutPos(b, outPos, outRole, tacticalSwapMode) }))
      .filter(x => Number.isFinite(x.score));

    // 戦術的ロール変更候補がベンチにいなければ、通常の同ポジション適性交代へフォールバック
    if (scoredPool.length === 0 && tacticalSwapMode !== null) {
      tacticalSwapMode = null;
      scoredPool = pool
        .map(b => ({ b, score: scoreBenchCandidateForOutPos(b, outPos, outRole, null) }))
        .filter(x => Number.isFinite(x.score));
    }

    // ポジションの合う控えがベンチに1人もいない場合は、無理やり別ポジション選手を投入せず次のOUT候補へ回す
    if (scoredPool.length === 0) continue;

    scoredPool.sort((a, b) => b.score - a.score);
    const inP = scoredPool[0].b;
    if (!inP) continue;

    if (outPos === 'CB') cbSubbedOutCount++;
    usedBenchIds.add(inP.id);
    const stateKey = scoreDiff > 0 ? 'leading' : (scoreDiff < 0 ? 'trailing' : 'tied');
    const subBins = (typeof MATCH_PATTERN_MODEL !== 'undefined' && MATCH_PATTERN_MODEL && MATCH_PATTERN_MODEL.subMinuteBins5ByState)
      ? MATCH_PATTERN_MODEL.subMinuteBins5ByState[stateKey]
      : null;
    const min = subBins
      ? clamp(sampleMinuteFrom5MinBins(subBins, Math.max(52, (matchMinute || 58) - 4 + subIdx * 3), 89), 52, 89)
      : clamp((matchMinute || 65) + subIdx * 5 + randInt(0, 4), 55, 89);
    inP.lastMatchSubMinute = min;
    const assignedInPos = tacticalSwapMode ? (inP.primaryPosition || inP.pos || outPos) : outPos;
    subsIn.push(inP);
    subEvents.push({ minute: min, clubId: club.id, outPlayer: outP, inPlayer: inP, outPos, inPos: assignedInPos });
  }
  return { subsIn, subEvents };
}

/**
 * 試合後の累積警告・退場ルール適用（出場停止の付与と消化）
 */
function applyPostMatchDiscipline(compCategory, homeClub, awayClub, homePlayed, awayPlayed, cardsMap, preSuspendedIds = null) {
  if (!compCategory || compCategory === 'preseason') return;
  const decrementClub = (club) => {
    if (!club || !Array.isArray(club.players)) return;
    for (const p of club.players) {
      if (preSuspendedIds && preSuspendedIds.has(p.id) && p.suspensionMatches && p.suspensionMatches[compCategory] > 0) {
        p.suspensionMatches[compCategory] = Math.max(0, p.suspensionMatches[compCategory] - 1);
      }
    }
  };
  decrementClub(homeClub);
  decrementClub(awayClub);

  const applyForClub = (club, playedList) => {
    if (!club || !Array.isArray(playedList)) return;
    for (const p of playedList) {
      if (!p || !p.id) continue;
      if (typeof ensurePlayerRealismFields === 'function') ensurePlayerRealismFields(p);
      const cardInfo = cardsMap && cardsMap[p.id];
      if (!cardInfo) continue;

      if (cardInfo.yellow > 0) {
        p.compYellowAccum[compCategory] = (p.compYellowAccum[compCategory] || 0) + cardInfo.yellow;
        const threshold = compCategory === 'league' ? 5 : 2;
        if (p.compYellowAccum[compCategory] % threshold === 0) {
          p.suspensionMatches[compCategory] = (p.suspensionMatches[compCategory] || 0) + 1;
          if (club.isPlayer && typeof addDailyLog === 'function') {
            addDailyLog(`【出場停止】#${p.squadNumber || '-'} ${p.name} が累積警告により次節の公式戦を出場停止となります。`);
          }
        }
      }
      if (cardInfo.red > 0) {
        p.suspensionMatches[compCategory] = (p.suspensionMatches[compCategory] || 0) + 1;
        if (club.isPlayer && typeof addDailyLog === 'function') {
          addDailyLog(`【退場処分】#${p.squadNumber || '-'} ${p.name} がレッドカードにより次節出場停止となりました。`);
        }
      }
    }
  };
  applyForClub(homeClub, homePlayed);
  applyForClub(awayClub, awayPlayed);
}

/**
 * 試合から得点者を抽出し、今季＆キャリア通算スタッツを更新する
 */
function processMatchScorersAndRatings(match, homeClub, awayClub, homeScore, awayScore, compKey = null, simResult = null) {
  const compCat = typeof resolveDisciplineCategory === 'function' ? resolveDisciplineCategory(compKey || 'd1') : 'league';
  const preSuspendedIds = new Set();
  [homeClub, awayClub].forEach(c => {
    if (c && Array.isArray(c.players)) {
      c.players.forEach(p => {
        if (typeof isPlayerSuspendedForComp === 'function' && isPlayerSuspendedForComp(p, compCat)) {
          preSuspendedIds.add(p.id);
        }
      });
    }
  });

  const homeStarters = (typeof ensureClubStartersForMatch === 'function')
    ? ensureClubStartersForMatch(homeClub)
    : homeClub.players.filter(p => p.isStarter && !p.isRetired);
  const awayStarters = (typeof ensureClubStartersForMatch === 'function')
    ? ensureClubStartersForMatch(awayClub)
    : awayClub.players.filter(p => p.isStarter && !p.isRetired);
  const homeBenchLimit = typeof getEffectiveBenchLimit === 'function' ? getEffectiveBenchLimit(homeClub) : 9;
  const awayBenchLimit = typeof getEffectiveBenchLimit === 'function' ? getEffectiveBenchLimit(awayClub) : 9;
  const isBenchPlayerInjured = (p) => (typeof isPlayerInjured === 'function' ? isPlayerInjured(p) : Boolean(p && ((p.injuryDays || 0) > 0 || (p.injuryWeeks || 0) > 0)));
  const homeStarterIds = new Set(homeStarters.filter(Boolean).map(p => p.id));
  const awayStarterIds = new Set(awayStarters.filter(Boolean).map(p => p.id));
  const buildMatchBench = (clubObj, starterIdSet, limit) => {
    const elig = (clubObj.players || []).filter(p => p && !p.isStarter && !starterIdSet.has(p.id) && !p.isRetired && !(p.loanStatus && p.loanStatus.isLoanOut) && !p.onIntlDuty && !isBenchPlayerInjured(p) && !(typeof isPlayerSuspendedForComp === 'function' && isPlayerSuspendedForComp(p, compCat)));
    const registeredBench = elig.filter(p => p.isBench !== false);
    const reserves = elig.filter(p => p.isBench === false);
    return registeredBench.concat(reserves).slice(0, limit);
  };
  const homeBench = buildMatchBench(homeClub, homeStarterIds, homeBenchLimit);
  const awayBench = buildMatchBench(awayClub, awayStarterIds, awayBenchLimit);

  const homeSubRes = executeAutoSubstitutions(homeClub, homeStarters, homeBench, 62, homeScore - awayScore, homeClub.subPolicy, 0);
  const awaySubRes = executeAutoSubstitutions(awayClub, awayStarters, awayBench, 62, awayScore - homeScore, awayClub.subPolicy, 0);
  const homeSubs = homeSubRes.subsIn || [];
  const awaySubs = awaySubRes.subsIn || [];

  const homeSubEvents = homeSubRes.subEvents || [];
  const awaySubEvents = awaySubRes.subEvents || [];

  applyOfficialAppearancesAndTraining(homeClub, homeStarters, homeSubs, { recordOfficial: true, applyTraining: true });
  applyOfficialAppearancesAndTraining(awayClub, awayStarters, awaySubs, { recordOfficial: true, applyTraining: true });

  const getScorer = (starters, rawTactic) => selectWeightedMatchScorer(starters, rawTactic);

  const getAssister = (starters, scorer, rawTactic) => {
    // 約75%の確率でアシストが発生（残り25%は単独突破やPK/相手ミスなど）
    if (Math.random() < 0.25) return null;
    return selectWeightedMatchAssister(starters, scorer, rawTactic);
  };

  const hTacticNorm = normalizeTacticKey(homeClub.tactic);
  const aTacticNorm = normalizeTacticKey(awayClub.tactic);

  const buildSideScorers = (sideStarters, sideSubEvents, sideScore, sideTactic, oppTactic, sideKey) => {
    const scorers = [];
    const goalBins = (typeof MATCH_PATTERN_MODEL !== 'undefined' && MATCH_PATTERN_MODEL && MATCH_PATTERN_MODEL.goalMinuteBins5)
      ? MATCH_PATTERN_MODEL.goalMinuteBins5
      : null;
    const simGoalEvs = (simResult && Array.isArray(simResult.events))
      ? simResult.events.filter(ev => ev && ev.type === 'goal' && ev.side === sideKey)
      : [];
    const simMeta = simResult ? (sideKey === 'away' ? simResult.awayMeta : simResult.homeMeta) : null;
    for (let i = 0; i < sideScore; i++) {
      const simEv = simGoalEvs[i] || null;
      // 相手がゲーゲンプレスの場合、終盤（70〜89分）のスタミナ切れ失点が発生しやすい演出
      const minute = simEv
        ? Math.max(1, Math.min(90, Number(simEv.minute) || (Math.floor((Number(simEv.t) || 0) / 60) + 1)))
        : ((oppTactic === 'gegenpress' && Math.random() < 0.45)
          ? randInt(70, 89)
          : sampleMinuteFrom5MinBins(goalBins, 2, 89));
      const subMap = new Map();
      for (const ev of sideSubEvents) {
        if (ev && ev.minute <= minute && ev.outPlayer && ev.inPlayer) {
          subMap.set(ev.outPlayer.id, ev.inPlayer);
        }
      }
      const activePitchPlayers = subMap.size > 0
        ? sideStarters.map(p => (p && subMap.has(p.id)) ? subMap.get(p.id) : p)
        : sideStarters;
      let scorer = null;
      if (simEv && simEv.actorId != null) {
        scorer = activePitchPlayers.find(x => x && String(x.id) === String(simEv.actorId))
          || sideStarters.find(x => x && String(x.id) === String(simEv.actorId))
          || null;
        if (!scorer && Array.isArray(simMeta)) {
          const mIdx = simMeta.findIndex(m => m && String(m.id) === String(simEv.actorId));
          if (mIdx >= 0 && sideStarters[mIdx]) {
            scorer = activePitchPlayers[mIdx] || sideStarters[mIdx];
          }
        }
      }
      if (!scorer) scorer = getScorer(activePitchPlayers, sideTactic);
      if (scorer) {
        const sideClubRef = sideKey === 'home' ? homeClub : awayClub;
        let gMeta = pickWeightedGoalType(sideTactic, scorer, simEv
          ? { simShotKind: simEv.shotKind || 'open', excludePenalty: simEv.shotKind !== 'pk' }
          : {});
        if (!simEv && gMeta.goalType === 'penalty') {
          // 物理シムを経由しない試合のPK得点のみチームの指定PKキッカー（DF/GK除外）へ整合
          const pkPlayer = resolveClubPkKicker(sideClubRef, activePitchPlayers);
          if (pkPlayer) scorer = pkPlayer;
        }
        scorer.goals = (scorer.goals || 0) + 1;
        if (!scorer.careerStats) scorer.careerStats = { appearances: scorer.appearances || 0, goals: 0, assists: scorer.assists || 0 };
        scorer.careerStats.goals = (scorer.careerStats.goals || 0) + 1;
        if (typeof recordPlayerClubStintDelta === 'function' && sideClubRef && sideClubRef.id) {
          recordPlayerClubStintDelta(scorer, sideClubRef, sideClubRef.name, { goals: 1 });
        }
        const assister = gMeta.noAssist ? null : getAssister(activePitchPlayers, scorer, sideTactic);
        if (assister) {
          assister.assists = (assister.assists || 0) + 1;
          if (!assister.careerStats) assister.careerStats = { appearances: assister.appearances || 0, goals: assister.goals || 0, assists: 0 };
          assister.careerStats.assists = (assister.careerStats.assists || 0) + 1;
          if (typeof recordPlayerClubStintDelta === 'function' && sideClubRef && sideClubRef.id) {
            recordPlayerClubStintDelta(assister, sideClubRef, sideClubRef.name, { assists: 1 });
          }
        }
        scorers.push({
          scorer,
          assister,
          minute,
          goalType: gMeta.goalType,
          goalTag: gMeta.goalTag,
          goalPhrase: gMeta.goalPhrase,
          goalXg: gMeta.goalXg
        });
      }
    }
    return scorers;
  };

  const homeScorers = buildSideScorers(homeStarters, homeSubEvents, homeScore, hTacticNorm, aTacticNorm, 'home');
  const awayScorers = buildSideScorers(awayStarters, awaySubEvents, awayScore, aTacticNorm, hTacticNorm, 'away');

  const allMatchGoals = homeScorers.concat(awayScorers);

  // 守備陣・GKのクリーンシート（CS: 完封数）加算
  const DEFENDER_POSITIONS = ['GK', 'CB', 'LB', 'RB', 'LWB', 'RWB'];
  const isDefenderOrGk = (p) => {
    const pos = p.assignedPos || p.primaryPosition || p.preferredPosition || p.pos;
    return DEFENDER_POSITIONS.includes(pos) || POS_ROLE_GROUP[pos] === 'GK' || POS_ROLE_GROUP[pos] === 'DF';
  };

  if (awayScore === 0) {
    // ホーム側が無失点（完封）
    homeStarters.forEach(p => {
      if (isDefenderOrGk(p)) {
        p.cleanSheets = (p.cleanSheets || 0) + 1;
        if (!p.careerStats) p.careerStats = { appearances: p.appearances || 0, goals: p.goals || 0, assists: p.assists || 0, cleanSheets: 0 };
        p.careerStats.cleanSheets = (p.careerStats.cleanSheets || 0) + 1;
        if (typeof recordPlayerClubStintDelta === 'function' && homeClub && homeClub.id) {
          recordPlayerClubStintDelta(p, homeClub, homeClub.name, { cleanSheets: 1 });
        }
      }
    });
  }

  if (homeScore === 0) {
    // アウェイ側が無失点（完封）
    awayStarters.forEach(p => {
      if (isDefenderOrGk(p)) {
        p.cleanSheets = (p.cleanSheets || 0) + 1;
        if (!p.careerStats) p.careerStats = { appearances: p.appearances || 0, goals: p.goals || 0, assists: p.assists || 0, cleanSheets: 0 };
        p.careerStats.cleanSheets = (p.careerStats.cleanSheets || 0) + 1;
        if (typeof recordPlayerClubStintDelta === 'function' && awayClub && awayClub.id) {
          recordPlayerClubStintDelta(p, awayClub, awayClub.name, { cleanSheets: 1 });
        }
      }
    });
  }

  // 警告（イエロー）・退場（レッド）カードの記録シミュレーション
  const cardsMap = {};
  const yellowCardEvents = [];
  const redCardEvents = [];
  const buildCardPoolAtMinute = (starters, subEvents, minute = null, forRedCard = false) => {
    const events = Array.isArray(subEvents) ? subEvents : [];
    const outMinById = new Map();
    const inEntries = [];
    events.forEach(ev => {
      if (!ev) return;
      const evMin = typeof ev.minute === 'number' ? ev.minute : 68;
      if (ev.outPlayer && ev.outPlayer.id) outMinById.set(ev.outPlayer.id, evMin);
      if (ev.inPlayer && ev.inPlayer.id) inEntries.push({ player: ev.inPlayer, inMin: evMin });
    });
    const merged = [];
    const pushUnique = (p) => { if (p && p.id && !merged.some(x => x && x.id === p.id)) merged.push(p); };
    if (forRedCard) {
      // レッドカード対象は交代OUTされないフル出場スタメン、または退場時刻より前に途中出場済みの選手に限定
      // （退場後に交代OUTされるタイムライン矛盾を根本防止）
      (starters || []).forEach(p => {
        if (!p || !p.id) return;
        if (outMinById.has(p.id)) return;
        pushUnique(p);
      });
      if (minute !== null) {
        inEntries.forEach(e => {
          if (e.inMin < minute) pushUnique(e.player);
        });
      }
    } else if (minute === null) {
      // 時刻指定なし：全スタメン（途中OUT前含む）＋途中IN
      (starters || []).forEach(pushUnique);
      inEntries.forEach(e => pushUnique(e.player));
    } else {
      // 指定時刻にピッチ上にいる選手のみを対象にする（前半退場に後半IN選手が選ばれる矛盾を防止）
      (starters || []).forEach(p => {
        if (!p || !p.id) return;
        const outMin = outMinById.get(p.id);
        if (outMin !== undefined && outMin <= minute) return;
        pushUnique(p);
      });
      inEntries.forEach(e => {
        if (e.inMin <= minute) pushUnique(e.player);
      });
    }
    const nonGk = merged.filter(p => (p.assignedPos || p.pos) !== 'GK');
    return nonGk.length > 0 ? nonGk : (merged.length > 0 ? merged : (starters || []));
  };
  const simulateCardsForSquad = (starters, subEvents, club, forcedRed = false, forcedRedMinute = null) => {
    const tac = typeof normalizeTacticKey === 'function' ? normalizeTacticKey(club && club.tactic) : 'balanced';
    const divProf = getMatchDivisionProfile(club);
    const avgTeamYellows = (divProf && typeof divProf.avgYellowsPerMatch === 'number') ? (divProf.avgYellowsPerMatch / 2) : 1.75;
    const tacCardMult = (tac === 'gegenpress' || tac === 'parkthebus') ? 1.18 : (tac === 'possession' ? 0.88 : 1.0);
    const expectedYellows = avgTeamYellows * tacCardMult;
    const cardWeights = expectedYellows >= 2.0 ? [22, 36, 26, 12, 4] : [32, 38, 20, 8, 2];
    const numYellow = typeof avatarWeightedPick === 'function' ? avatarWeightedPick(cardWeights, Math.random) : randInt(0, 2);
    const cardBins = (typeof MATCH_PATTERN_MODEL !== 'undefined' && MATCH_PATTERN_MODEL && MATCH_PATTERN_MODEL.cardMinuteBins5)
      ? MATCH_PATTERN_MODEL.cardMinuteBins5
      : null;
    const outIdSet = new Set((subEvents || []).map(ev => ev && ev.outPlayer && ev.outPlayer.id).filter(Boolean));
    const inMinById = new Map();
    (subEvents || []).forEach(ev => {
      if (ev && ev.inPlayer && ev.inPlayer.id) inMinById.set(ev.inPlayer.id, typeof ev.minute === 'number' ? ev.minute : 68);
    });
    const sentOffIds = new Set();
    let hasRedEvent = false;
    const basePool = buildCardPoolAtMinute(starters, subEvents, null, false);
    const redBasePool = buildCardPoolAtMinute(starters, subEvents, forcedRedMinute, true);
    const forcedMinutePool = forcedRed && forcedRedMinute != null
      ? (redBasePool.length > 0 ? redBasePool : buildCardPoolAtMinute(starters, subEvents, forcedRedMinute, false))
      : (redBasePool.length > 0 ? redBasePool : basePool);
    const recordRedForPlayer = (target, redMin, isSecondYellow = false) => {
      if (!target || !target.id || sentOffIds.has(target.id)) return false;
      sentOffIds.add(target.id);
      hasRedEvent = true;
      if (!cardsMap[target.id]) cardsMap[target.id] = { yellow: 0, red: 0 };
      cardsMap[target.id].red += 1;
      target.redCards = (target.redCards || 0) + 1;
      if (!target.careerStats) target.careerStats = { appearances: target.appearances || 0, goals: target.goals || 0, assists: target.assists || 0 };
      target.careerStats.redCards = (target.careerStats.redCards || 0) + 1;
      const inMin = inMinById.get(target.id);
      const rawMin = redMin != null ? redMin : sampleMinuteFrom5MinBins(cardBins, 22, 85);
      const safeMin = (inMin !== undefined) ? clamp(rawMin, Math.min(89, inMin + 2), 89) : rawMin;
      redCardEvents.push({
        minute: safeMin,
        clubId: club ? club.id : null,
        player: target,
        isSecondYellow: Boolean(isSecondYellow)
      });
      return true;
    };

    for (let c = 0; c < numYellow; c++) {
      // forcedRed がある場合は退場時刻時点でピッチ上かつ交代OUT予定外の選手を優先対象にする
      const rawCandidates = (forcedRed && !hasRedEvent && c === numYellow - 1) ? forcedMinutePool : basePool;
      const avail = rawCandidates.filter(p => p && p.id && !sentOffIds.has(p.id));
      if (avail.length === 0) break;
      const target = pickWeightedCardPlayer(avail);
      if (target && target.id) {
        if (!cardsMap[target.id]) cardsMap[target.id] = { yellow: 0, red: 0 };
        cardsMap[target.id].yellow += 1;
        // 2枚目イエロー時：交代OUT予定選手または退場時刻未出場の途中IN選手には2枚目を出さない（時刻・交代矛盾防止）
        if (cardsMap[target.id].yellow >= 2) {
          const isOutSubbed = outIdSet.has(target.id);
          const inMin = inMinById.get(target.id);
          const violatesForcedMin = Boolean(forcedRed && !hasRedEvent && forcedRedMinute != null && inMin !== undefined && inMin >= forcedRedMinute);
          if (isOutSubbed || violatesForcedMin || (forcedRed && !hasRedEvent && !forcedMinutePool.some(x => x && x.id === target.id))) {
            cardsMap[target.id].yellow -= 1;
            continue;
          }
        }
        yellowCardEvents.push({
          minute: null,
          clubId: club ? club.id : null,
          player: target
        });
        target.yellowCards = (target.yellowCards || 0) + 1;
        if (!target.careerStats) target.careerStats = { appearances: target.appearances || 0, goals: target.goals || 0, assists: target.assists || 0 };
        target.careerStats.yellowCards = (target.careerStats.yellowCards || 0) + 1;
        // 同一選手が2枚目のイエローを受けた場合は退場（レッドカードへ昇格）
        if (cardsMap[target.id].yellow >= 2 && !sentOffIds.has(target.id)) {
          const inMin = inMinById.get(target.id);
          const minFloor = inMin !== undefined ? Math.min(88, inMin + 2) : 35;
          const redMin = (forcedRed && !hasRedEvent && forcedRedMinute != null)
            ? forcedRedMinute
            : sampleMinuteFrom5MinBins(cardBins, minFloor, 89);
          recordRedForPlayer(target, redMin, true);
        }
      }
    }

    const redProb = (divProf && typeof divProf.avgRedsPerMatch === 'number') ? clamp(divProf.avgRedsPerMatch / 2, 0.015, 0.07) : 0.025;
    if ((forcedRed && !hasRedEvent) || (!match && !hasRedEvent && Math.random() < redProb)) {
      const redMin = forcedRedMinute != null ? forcedRedMinute : sampleMinuteFrom5MinBins(cardBins, 22, 85);
      const redPool = buildCardPoolAtMinute(starters, subEvents, redMin, true).filter(p => p && p.id && !sentOffIds.has(p.id));
      const fallbackPool = redPool.length > 0
        ? redPool
        : buildCardPoolAtMinute(starters, subEvents, redMin, false).filter(p => p && p.id && !sentOffIds.has(p.id) && !outIdSet.has(p.id));
      const target = pickWeightedCardPlayer(fallbackPool.length > 0 ? fallbackPool : basePool.filter(p => p && p.id && !sentOffIds.has(p.id)));
      if (target) {
        recordRedForPlayer(target, redMin, false);
      }
    }
  };
  simulateCardsForSquad(homeStarters, homeSubEvents, homeClub, Boolean(match && match.homeRedCard), match && match.homeRedMinute);
  simulateCardsForSquad(awayStarters, awaySubEvents, awayClub, Boolean(match && match.awayRedCard), match && match.awayRedMinute);
  if (match) {
    match.yellowCardEvents = yellowCardEvents;
    match.redCardEvents = redCardEvents;
    match.homeSubEvents = homeSubRes.subEvents || [];
    match.awaySubEvents = awaySubRes.subEvents || [];
  }

  if (typeof applyPostMatchDiscipline === 'function') {
    applyPostMatchDiscipline(compCat, homeClub, awayClub, [...homeStarters, ...homeSubs], [...awayStarters, ...awaySubs], cardsMap, preSuspendedIds);
  }

  const resolvedLeagueKey = compKey || (
    typeof getClubDivision === 'function'
      ? getClubDivision(homeClub)
      : ((gameState.competitions && gameState.competitions.championship && Array.isArray(gameState.competitions.championship.clubs)
        && gameState.competitions.championship.clubs.some(c => c && c.id === homeClub.id))
        ? 'd2'
        : 'd1')
  );
  const resolvedWeek = (match && match.week != null) ? match.week : 0;
  const leagueDetailStats = buildDetailedMatchTeamStats({
    homeClub,
    awayClub,
    homeScore,
    awayScore,
    existing: match,
    simResult: simResult || null,
    homeScorers,
    awayScorers,
    yellowCardEvents,
    redCardEvents,
    compKey: resolvedLeagueKey,
    week: resolvedWeek
  });
  const playerMatchStats = buildPlayerMatchStatsForMatch({
    homeClub,
    awayClub,
    homeStarters,
    awayStarters,
    homeSubs,
    awaySubs,
    homeSubEvents: homeSubRes.subEvents || [],
    awaySubEvents: awaySubRes.subEvents || [],
    homeScore,
    awayScore,
    homeScorers,
    awayScorers,
    yellowCardEvents,
    redCardEvents,
    cardsMap,
    ratingRes: null,
    dStats: leagueDetailStats,
    compKey: resolvedLeagueKey,
    week: resolvedWeek
  });

  // FotMob型機械採点（カード・個人詳細スタッツ確定後に算出し、playerMatchStatsへ同期）
  const ratingRes = calculateAndAssignMatchRatings(
    homeClub, awayClub,
    homeStarters, awayStarters,
    homeSubs, awaySubs,
    homeScore, awayScore,
    allMatchGoals,
    { recordOfficial: true, playerMatchStats, cardsMap, redCardEvents }
  );

  [...homeStarters, ...homeSubs, ...awayStarters, ...awaySubs].forEach(p => {
    if (p && p.id && playerMatchStats[p.id]) {
      _applyPlayerMatchStatToBucket(ensurePlayerExtStats(p), playerMatchStats[p.id]);
    }
  });

  recordCompetitionPlayerMatchStats(
    resolvedLeagueKey,
    homeClub, awayClub,
    homeStarters, awayStarters,
    homeSubs, awaySubs,
    homeScore, awayScore,
    homeScorers, awayScorers,
    ratingRes, cardsMap, playerMatchStats
  );

  const isHomeWin = homeScore > awayScore;
  const isDraw = homeScore === awayScore;
  const isAwayWin = homeScore < awayScore;

  // 監督現場信頼度の更新（GM現場介入ペナルティ＆勝敗連動）
  updateManagerTrustAfterMatch(homeClub, isHomeWin, isDraw);
  updateManagerTrustAfterMatch(awayClub, isAwayWin, isDraw);

  if (typeof updatePlayerMoraleAndStatuses === 'function') {
    updatePlayerMoraleAndStatuses(homeClub, homeStarters, homeSubs, isHomeWin, isDraw);
    updatePlayerMoraleAndStatuses(awayClub, awayStarters, awaySubs, isAwayWin, isDraw);
  }
  if (typeof updateBoardConfidenceAfterMatch === 'function') {
    updateBoardConfidenceAfterMatch(homeClub, compCat, isHomeWin, isDraw);
    updateBoardConfidenceAfterMatch(awayClub, compCat, isAwayWin, isDraw);
  }
  if (typeof calculateClubChemistryAndFamiliarity === 'function') {
    calculateClubChemistryAndFamiliarity(homeClub, { isPostMatch: true });
    calculateClubChemistryAndFamiliarity(awayClub, { isPostMatch: true });
  }

  // 試合出場に伴う疲労度（0〜100数値）蓄積（戦術・コーチング効果連動）
  applyPostMatchPlayerFatigue(homeClub, homeStarters, homeSubs);
  applyPostMatchPlayerFatigue(awayClub, awayStarters, awaySubs);

  return {
    homeScorers,
    awayScorers,
    homeStarters,
    awayStarters,
    momPlayer: ratingRes.momPlayer,
    momClub: ratingRes.momClub,
    momRating: ratingRes.momRating,
    homeSubEvents: homeSubRes.subEvents || [],
    awaySubEvents: awaySubRes.subEvents || [],
    yellowCardEvents,
    redCardEvents,
    playerMatchStats
  };
}

/**
 * 自チームの試合におけるテキスト速報用イベントログを生成
 */
function generateMatchTickerEvents(playerMatch, homeScorers, awayScorers) {
  const {
    homeClub, awayClub, homeScore, awayScore, isPlayerHome,
    matchIncome, awayBroadcastingFee,
    homePossession, awayPossession, homeShots, awayShots
  } = playerMatch;
  const events = [];

  const hForm = homeClub.formation || '4-3-3';
  const aForm = awayClub.formation || '4-3-3';
  const hTacBadge = (TACTICS_DEFINITIONS[normalizeTacticKey(homeClub.tactic)] || TACTICS_DEFINITIONS.possession).badge;
  const aTacBadge = (TACTICS_DEFINITIONS[normalizeTacticKey(awayClub.tactic)] || TACTICS_DEFINITIONS.possession).badge;

  events.push({
    time: "0'",
    type: 'normal',
    text: `試合開始！ ${homeClub.name} [${hForm}/${hTacBadge}] vs ${awayClub.name} [${aForm}/${aTacBadge}]`
  });

  const goalEvents = [];
  homeScorers.forEach(item => {
    goalEvents.push({
      minute: item.minute,
      text: `ゴール！ ${homeClub.name} (${item.scorer.pos} ${item.scorer.name})`,
      type: 'goal'
    });
  });

  awayScorers.forEach(item => {
    goalEvents.push({
      minute: item.minute,
      text: `ゴール！ ${awayClub.name} (${item.scorer.pos} ${item.scorer.name})`,
      type: 'goal'
    });
  });

  goalEvents.sort((a, b) => a.minute - b.minute);
  for (const g of goalEvents) {
    events.push({
      time: `${g.minute}'`,
      type: g.type,
      text: g.text
    });
  }

  const statsSummary = (typeof homePossession === 'number' && typeof homeShots === 'number')
    ? ` （支配率 ${homePossession}%:${awayPossession}% / シュート ${homeShots}:${awayShots}本）`
    : '';

  events.push({
    time: "90'",
    type: 'final',
    text: `試合終了！ 最終結果：${homeClub.name} ${homeScore} - ${awayScore} ${awayClub.name}${statsSummary}`
  });

  if (isPlayerHome && matchIncome > 0) {
    const stadiumLv = (gameState.facilities && gameState.facilities.stadium) ? gameState.facilities.stadium : 1;
    const bonusNote = stadiumLv > 1 ? ` (スタジアムLv.${stadiumLv}効果 +${(stadiumLv - 1) * 15}%)` : '';
    events.push({
      time: 'FINANCE',
      type: 'revenue',
      text: `ホーム開催：マッチデイ入場料・グッズ売上 +${formatMoney(matchIncome)}${bonusNote} を計上`
    });
  } else if (!isPlayerHome) {
    events.push({
      time: 'FINANCE',
      type: 'revenue',
      text: `アウェイ開催：リーグ放映権分配金 +${formatMoney(awayBroadcastingFee || 500)} を計上`
    });
  }

  return events;
}

/**
 * 毎節終了時に負傷日数の未設定プレイヤーのみ残り週数を更新（injuryDaysがある場合は日次カウントと同期）
 */
function advanceInjuryRecovery() {
  for (const club of getAllManagedLeagueClubs()) {
    for (const p of (club.players || [])) {
      if (p.injuryDays && p.injuryDays > 0) {
        p.injuryWeeks = Math.ceil(p.injuryDays / 7);
      } else if (p.injuryWeeks && p.injuryWeeks > 0) {
        p.injuryWeeks = Math.max(0, p.injuryWeeks - 1);
      }
    }
  }
}

/**
 * 1節分（10試合）を進行する
 */
function playQuickMatchResult() {
  if (gameState.isGameOver || gameState.isSeasonOver || gameState.isSimulating) return;
  if (!isTodayMatchDayPending()) return;
  const curDayForGate = typeof getCurrentCalendarDay === 'function' ? getCurrentCalendarDay() : null;
  const isPreseasonMatchDay = Boolean(curDayForGate && (curDayForGate.cupCompType === 'preseasonCup' || curDayForGate.preseasonRound));
  if (!isPreseasonMatchDay && typeof blockIfPreseasonCommercialOrSponsorRequired === 'function' && blockIfPreseasonCommercialOrSponsorRequired({ forceCheck: true })) return;
  const playerClub = getPlayerClub();
  if (playerClub) {
    if (gameState.managerDelegationEnabled) {
      applyManagerPreMatchDelegation(playerClub, true);
    } else {
      ensureValidSquadAndStarters(playerClub);
    }
    const activeList = (playerClub.players || []).filter(p => p && !p.isRetired && !(p.loanStatus && p.loanStatus.isLoanOut));
    const injCheck = (p) => typeof isPlayerInjured === 'function' ? isPlayerInjured(p) : ((p.injuryDays || 0) > 0 || (p.injuryWeeks || 0) > 0);
    const injuredStarters = activeList.filter(p => p.isStarter && injCheck(p));
    const healthyCount = activeList.filter(p => !injCheck(p)).length;
    if (injuredStarters.length > 0 && healthyCount >= 11) {
      openMatchPrecheckModal();
      return;
    }
    const quickDiscCat = typeof resolveCurrentDisciplineCategory === 'function'
      ? resolveCurrentDisciplineCategory(playerClub)
      : 'league';
    if (quickDiscCat !== 'preseason' && typeof isPlayerSuspendedForComp === 'function') {
      const suspendedStarters = activeList.filter(p => p.isStarter && isPlayerSuspendedForComp(p, quickDiscCat));
      if (suspendedStarters.length > 0 && typeof showToast === 'function') {
        showToast(`出場停止中の先発選手がいます（${suspendedStarters.map(p => p.name).join(' / ')}）`, 'warning');
      }
    }
  }
  closeMatchPrecheckModal(true);
  playCurrentMatchday(false, true);
}

function playNextMatchweek(skipAnimation = false, quickSummary = false) {
  if (gameState.isGameOver || gameState.isSeasonOver || gameState.currentWeek >= gameState.totalWeeks) {
    return;
  }
  if (gameState.isSimulating) {
    return;
  }

  advanceInjuryRecovery();

  const activeLeagueClubs = typeof getActivePlayerLeagueClubs === 'function' ? getActivePlayerLeagueClubs() : gameState.clubs;
  snapshotLeaguePrevRanks(activeLeagueClubs);

  const weekIndex = gameState.currentWeek;
  const weekMatches = gameState.schedule[weekIndex];
  const results = [];
  let playerMatchData = null;
  let playerHomeScorers = [];
  let playerAwayScorers = [];

  const stadiumLv = (gameState.facilities && gameState.facilities.stadium) ? gameState.facilities.stadium : 1;
  const pClubLeague = typeof getPlayerClub === 'function' ? getPlayerClub() : null;
  const sponsorMatchMultLeague = (pClubLeague && typeof getClubSponsorMatchIncomeMultiplier === 'function') ? getClubSponsorMatchIncomeMultiplier(pClubLeague) : 1.0;
  const stadiumMultiplier = (1 + (stadiumLv - 1) * 0.10) * sponsorMatchMultLeague;

  for (const match of weekMatches) {
    const homeClub = getClubById(match.homeId);
    const awayClub = getClubById(match.awayId);

    if (typeof optimizeClubStarters === 'function') {
      if (!homeClub.isPlayer) optimizeClubStarters(homeClub);
      if (!awayClub.isPlayer) optimizeClubStarters(awayClub);
    }

    const simResult = simulateMatch(homeClub, awayClub);
    const {
      homeScore, awayScore, homePossession, awayPossession, homeShots, awayShots,
      homeOnTarget, awayOnTarget, homeXg, awayXg, homePasses, awayPasses, homePassAccuracy, awayPassAccuracy
    } = simResult;
    match.homeRedCard = Boolean(simResult.homeRedCard);
    match.awayRedCard = Boolean(simResult.awayRedCard);
    match.homeRedMinute = simResult.homeRedMinute || null;
    match.awayRedMinute = simResult.awayRedMinute || null;
    match.homeScore = homeScore;
    match.awayScore = awayScore;
    match.homePossession = homePossession;
    match.awayPossession = awayPossession;
    match.homeShots = homeShots;
    match.awayShots = awayShots;
    match.homeOnTarget = homeOnTarget;
    match.awayOnTarget = awayOnTarget;
    match.homeXg = homeXg;
    match.awayXg = awayXg;
    match.homePasses = homePasses;
    match.awayPasses = awayPasses;
    match.homePassAccuracy = homePassAccuracy;
    match.awayPassAccuracy = awayPassAccuracy;
    match.played = true;

    const leagueDivKey = typeof getPlayerDivision === 'function' ? getPlayerDivision() : 'd1';
    const divMeta = typeof getDivisionMeta === 'function' ? getDivisionMeta(leagueDivKey) : null;
    const gateUnit = divMeta ? divMeta.gateUnit : 0.085;
    const rawIncome = homeClub.supporters * gateUnit + randInt(-30, 30);
    let matchIncome = Math.round((homeClub.isPlayer ? rawIncome * stadiumMultiplier : rawIncome) / 10) * 10;
    let leagueCommercialBreakdown = null;
    let commercialMoodDelta = 0;
    const isPlayerInvolvedLeague = Boolean(homeClub.isPlayer || awayClub.isPlayer);
    const leagueSpecialCtx = (isPlayerInvolvedLeague && typeof evaluateSpecialFixtureContext === 'function')
      ? evaluateSpecialFixtureContext(homeClub, awayClub, { title: `第${weekIndex + 1}節` })
      : null;
    if (homeClub.isPlayer && typeof calculateProjectedMatchdayCommercial === 'function') {
      const isLeagueDerby = typeof isLocalDerbyMatch === 'function' ? isLocalDerbyMatch(homeClub, awayClub) : Boolean(leagueSpecialCtx && leagueSpecialCtx.kind === 'derby');
      const comm = calculateProjectedMatchdayCommercial(homeClub, {
        matchType: `league_${leagueDivKey}`,
        opponentClub: awayClub,
        isDerby: isLeagueDerby,
        specialTurnoutBonus: leagueSpecialCtx ? (leagueSpecialCtx.attendanceBoost || 0) : 0,
        addVariance: true
      });
      if (comm) {
        matchIncome = Math.max(-1500, comm.netMatchdayIncomeK);
        commercialMoodDelta = comm.supporterMoodDelta || 0;
        leagueCommercialBreakdown = {
          stadiumName: comm.stadium ? comm.stadium.name : '',
          totalAttendance: comm.totalAttendance,
          totalCapacity: comm.totalCapacity,
          fillRatePct: comm.fillRatePct,
          ticketRevenueK: comm.ticketRevenueK,
          merchRevenueK: comm.merchRevenueK,
          merchCostK: comm.merchCostK,
          merchNetK: comm.merchNetK,
          maintenanceK: comm.maintenanceK,
          netMatchdayIncomeK: matchIncome
        };
      }
    }
    homeClub.funds += matchIncome;
    match.homeRevenue = matchIncome;
    if (leagueCommercialBreakdown) {
      match.commercialBreakdown = leagueCommercialBreakdown;
    }

    // アウェイ戦：1部はプレミア放映権料 £1.6M、2部 £450K、3部 £160K、4部 £70K
    const awayBroadcastingFee = divMeta ? divMeta.awayTvFee : 1600;
    awayClub.funds += awayBroadcastingFee;
    match.awayRevenue = awayBroadcastingFee;

    homeClub.played += 1;
    awayClub.played += 1;
    homeClub.gf += homeScore;
    homeClub.ga += awayScore;
    homeClub.gd = homeClub.gf - homeClub.ga;

    awayClub.gf += awayScore;
    awayClub.ga += homeScore;
    awayClub.gd = awayClub.gf - awayClub.ga;

    const prevHomeSupporters = homeClub.supporters;
    const prevAwaySupporters = awayClub.supporters;

    const adjSup = (c, d) => {
      if (typeof adjustClubSupporters === 'function') return adjustClubSupporters(c, d);
      c.supporters = Math.min(50000, Math.max(5000, (c.supporters || 10000) + d));
      return c.supporters;
    };
    if (homeScore > awayScore) {
      homeClub.won += 1;
      homeClub.pts += 3;
      awayClub.lost += 1;
      adjSup(homeClub, randInt(90, 240));
      adjSup(awayClub, -randInt(20, 80));
    } else if (homeScore < awayScore) {
      awayClub.won += 1;
      awayClub.pts += 3;
      homeClub.lost += 1;
      adjSup(awayClub, randInt(90, 240));
      adjSup(homeClub, -randInt(20, 80));
    } else {
      homeClub.drawn += 1;
      awayClub.drawn += 1;
      homeClub.pts += 1;
      awayClub.pts += 1;
      adjSup(homeClub, randInt(-10, 60));
      adjSup(awayClub, randInt(-10, 60));
    }
    if (homeClub.isPlayer && commercialMoodDelta !== 0) {
      adjSup(homeClub, commercialMoodDelta);
    }
    if (leagueSpecialCtx && leagueSpecialCtx.fanWinMult > 1 && homeScore !== awayScore) {
      const winnerClub = homeScore > awayScore ? homeClub : awayClub;
      if (winnerClub && winnerClub.isPlayer) {
        adjSup(winnerClub, Math.round(140 * (leagueSpecialCtx.fanWinMult - 1)));
        if (leagueSpecialCtx.kind === 'derby' && Array.isArray(winnerClub.players)) {
          winnerClub.players.forEach(p => {
            if (p && !p.isRetired) p.morale = clamp((p.morale || 70) + 4, 0, 100);
          });
        }
      }
    }

    const homeSupportersDelta = homeClub.supporters - prevHomeSupporters;
    const awaySupportersDelta = awayClub.supporters - prevAwaySupporters;

    const leagueCompKey = leagueDivKey;
    if (match.week == null) match.week = weekIndex + 1;
    const { homeScorers, awayScorers, homeStarters: matchHomeStarters, awayStarters: matchAwayStarters, momPlayer, momClub, momRating, playerMatchStats } = processMatchScorersAndRatings(match, homeClub, awayClub, homeScore, awayScore, leagueCompKey, simResult._simResult || null);
    match.homeScorers = homeScorers;
    match.awayScorers = awayScorers;
    match.momPlayer = momPlayer;
    match.momClub = momClub;
    match.momRating = momRating;
    if (homeClub.isPlayer || awayClub.isPlayer) {
      match.playerMatchStats = playerMatchStats;
      match.homeLineup = buildSlimMatchLineupSnapshot(matchHomeStarters);
      match.awayLineup = buildSlimMatchLineupSnapshot(matchAwayStarters);
      match.homeFormation = homeClub ? homeClub.formation : null;
      match.awayFormation = awayClub ? awayClub.formation : null;
    }

    const matchObj = {
      week: weekIndex + 1,
      compKey: leagueCompKey,
      compLabel: resolveCompetitionShortLabel(leagueCompKey),
      homeClub,
      awayClub,
      homeFormation: homeClub ? homeClub.formation : null,
      awayFormation: awayClub ? awayClub.formation : null,
      homeLineup: (homeClub.isPlayer || awayClub.isPlayer) ? buildSlimMatchLineupSnapshot(matchHomeStarters) : null,
      awayLineup: (homeClub.isPlayer || awayClub.isPlayer) ? buildSlimMatchLineupSnapshot(matchAwayStarters) : null,
      homeScore,
      awayScore,
      momPlayer,
      momClub,
      momRating,
      homeSubEvents: match.homeSubEvents || [],
      awaySubEvents: match.awaySubEvents || [],
      yellowCardEvents: match.yellowCardEvents || [],
      redCardEvents: match.redCardEvents || [],
      homePossession,
      awayPossession,
      homeShots,
      awayShots,
      homeOnTarget,
      awayOnTarget,
      homeXg,
      awayXg,
      homePasses,
      awayPasses,
      homePassAccuracy,
      awayPassAccuracy,
      isPlayerHome: homeClub.isPlayer,
      isPlayerMatch: homeClub.isPlayer || awayClub.isPlayer,
      matchIncome,
      commercialBreakdown: match.commercialBreakdown || null,
      awayBroadcastingFee,
      playerSupportersDelta: homeClub.isPlayer ? homeSupportersDelta : awaySupportersDelta,
      specialContext: leagueSpecialCtx,
      homeScorers,
      awayScorers,
      playerMatchStats: (homeClub.isPlayer || awayClub.isPlayer) ? (playerMatchStats || null) : null,
      _simResult: simResult._simResult || null
    };
    recordMatchTeamStatsForClubs(leagueCompKey, homeClub, awayClub, matchObj);
    applyDetailedMatchTeamStats(match, buildDetailedMatchTeamStats({ homeClub, awayClub, existing: matchObj }));
    results.push(matchObj);

    if (matchObj.isPlayerMatch) {
      playerMatchData = matchObj;
      playerHomeScorers = homeScorers;
      playerAwayScorers = awayScorers;
      if (!gameState.matchHistory) gameState.matchHistory = [];
      matchObj.compKey = matchObj.compKey || 'league';
      matchObj.isLeagueMatch = true;
      matchObj.historyKey = `league_w${matchObj.week}`;
      if (matchObj.homeClub && !matchObj.homeId) matchObj.homeId = matchObj.homeClub.id;
      if (matchObj.awayClub && !matchObj.awayId) matchObj.awayId = matchObj.awayClub.id;
      const existIdx = gameState.matchHistory.findIndex(m => m && ((m.historyKey && m.historyKey === matchObj.historyKey) || (!m.isCupMatch && (!m.compKey || m.compKey === 'league') && m.week === matchObj.week)));
      if (existIdx !== -1) {
        gameState.matchHistory[existIdx] = matchObj;
      } else {
        gameState.matchHistory.push(matchObj);
      }
    }
  }

  gameState.currentWeek += 1;
  gameState.lastWeekResults = results;

  if (playerMatchData) {
    const afterSorted = sortLeagueClubsList(activeLeagueClubs);
    const pClubAfterIdx = afterSorted.findIndex(c => c && c.isPlayer);
    const pClubAfter = pClubAfterIdx >= 0 ? afterSorted[pClubAfterIdx] : null;
    playerMatchData.prevRank = (pClubAfter && typeof pClubAfter.prevRank === 'number') ? pClubAfter.prevRank : null;
    playerMatchData.newRank = pClubAfterIdx >= 0 ? (pClubAfterIdx + 1) : null;
  }

  const tickerEvents = playerMatchData
    ? generateMatchTickerEvents(playerMatchData, playerHomeScorers, playerAwayScorers)
    : [];

  gameState.lastMatchTicker = {
    week: weekIndex + 1,
    events: tickerEvents,
    completed: true
  };

  if (typeof advanceEuropeanTransferListMatchweek === 'function') {
    advanceEuropeanTransferListMatchweek();
  }

  const isFinalWeek = gameState.currentWeek === gameState.totalWeeks;
  const canEndSeasonNow = isFinalWeek && (typeof hasRemainingCupMatches !== 'function' || !hasRemainingCupMatches());

  if (skipAnimation) {
    let effectiveEndNow = canEndSeasonNow;
    if (canEndSeasonNow) {
      if (typeof advanceOtherDivisionsOnMatchday === 'function') {
        const curDayForSync = typeof getCurrentCalendarDay === 'function' ? getCurrentCalendarDay() : null;
        advanceOtherDivisionsOnMatchday(curDayForSync ? curDayForSync.dayOfWeek : 6, true);
      }
      if (typeof maybeSchedulePlayerPromotionPlayoff === 'function' && maybeSchedulePlayerPromotionPlayoff()) {
        effectiveEndNow = false;
      }
    }
    if (playerMatchData && typeof handlePlayerMatchCompleted === 'function') {
      handlePlayerMatchCompleted(playerMatchData, { suppressModal: true, isSeasonClosing: effectiveEndNow });
    }
    if (effectiveEndNow) {
      processSeasonEnd(Boolean(typeof isFastForwardingSeason !== 'undefined' && isFastForwardingSeason));
    } else if (typeof checkPostMatchEvents === 'function') {
      checkPostMatchEvents();
    }
    if (!(typeof isFastForwardingSeason !== 'undefined' && isFastForwardingSeason)) {
      renderAll();
    }
    return;
  }

  if (playerMatchData) {
    openMatchEventModal(playerMatchData, playerHomeScorers, playerAwayScorers, () => {
      const poScheduled = canEndSeasonNow && typeof maybeSchedulePlayerPromotionPlayoff === 'function' && maybeSchedulePlayerPromotionPlayoff();
      const effectiveEndNow = canEndSeasonNow && !poScheduled;
      if (typeof handlePlayerMatchCompleted === 'function') {
        handlePlayerMatchCompleted(playerMatchData, { suppressModal: effectiveEndNow, isSeasonClosing: effectiveEndNow });
      }
      if (effectiveEndNow) {
        processSeasonEnd(false);
      } else {
        checkPostMatchEvents();
      }
      renderAll();
    }, { quickSummary });
  } else {
    const poScheduled = canEndSeasonNow && typeof maybeSchedulePlayerPromotionPlayoff === 'function' && maybeSchedulePlayerPromotionPlayoff();
    if (canEndSeasonNow && !poScheduled) {
      processSeasonEnd(false);
    } else {
      checkPostMatchEvents();
    }
    renderAll();
  }
}

/**
 * 試合経過（2Dサッカーコート）＆マッチサマリー（案A）の2段階モーダル制御
 */
const matchLiveState = {
  timerId: null,
  popupTimeoutId: null,
  autoSummaryTimeoutId: null,
  goalFreezeActive: false,
  goalResumeTimeoutId: null,
  goalFxResetTimeoutId: null,
  goalKeyListener: null,
  minute: 0,
  speed: 1,
  status: 'IDLE', // 'FIRST_HALF' | 'HALFTIME' | 'SECOND_HALF' | 'ET_BREAK_START' | 'EXTRA_FIRST_HALF' | 'ET_HALFTIME' | 'EXTRA_SECOND_HALF' | 'PENALTY_SHOOTOUT' | 'FULLTIME' | 'SUMMARY'
  matchData: null,
  homeScorers: [],
  awayScorers: [],
  timelineByMinute: {},
  allHighlights: [],
  liveHomeScore: 0,
  liveAwayScore: 0,
  liveHomeShots: 0,
  liveAwayShots: 0,
  liveHomeOnTarget: 0,
  liveAwayOnTarget: 0,
  momentumBuckets: [],
  momentumGoals: [],
  momentumReds: [],
  etMomentumExpanded: false,
  pkCursor: 0,
  pkLiveHome: 0,
  pkLiveAway: 0,
  homeBaseTokens: [],
  awayBaseTokens: [],
  highlightActive: false,
  highlightRafId: null,
  highlightFadeTimeoutId: null,
  highlightScript: null,
  highlightMinuteSet: null,
  onComplete: null,
  eventsBound: false
};

function buildMomentumGoalIconSvg() {
  return '<svg class="momentum-goal-svg" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.2" fill="#ffffff" stroke="#101316" stroke-width="1.8"/><polygon points="12,6.8 16.3,9.9 14.7,14.9 9.3,14.9 7.7,9.9" fill="#101316"/><line x1="12" y1="2" x2="12" y2="6.8" stroke="#101316" stroke-width="1.4"/><line x1="21" y1="8.8" x2="16.3" y2="9.9" stroke="#101316" stroke-width="1.4"/><line x1="18" y1="19.2" x2="14.7" y2="14.9" stroke="#101316" stroke-width="1.4"/><line x1="6" y1="19.2" x2="9.3" y2="14.9" stroke="#101316" stroke-width="1.4"/><line x1="3" y1="8.8" x2="7.7" y2="9.9" stroke="#101316" stroke-width="1.4"/></svg>';
}

function buildMomentumRedCardIconSvg() {
  return '<svg class="momentum-red-svg" viewBox="0 0 16 20" aria-hidden="true"><rect x="2" y="1" width="12" height="18" rx="2" fill="#e74c3c" stroke="#101316" stroke-width="1.6"/></svg>';
}

function collectMomentumRedEvents(md, timelineByMinute) {
  const maxMin = (md && md.isExtraTime) ? 120 : 90;
  const maxIdx = maxMin > 90 ? 23 : 17;
  const reds = [];
  const seen = new Set();
  const homeId = md && md.homeClub ? md.homeClub.id : null;
  const pushRed = (rawMin, side, tSec = null) => {
    const m = Number(rawMin);
    if (!Number.isFinite(m) || m <= 0) return;
    const min = clamp(Math.round(m), 1, maxMin);
    const s = side === 'away' ? 'away' : 'home';
    const key = `${min}|${s}`;
    if (seen.has(key)) return;
    seen.add(key);
    reds.push({
      minute: min,
      t: tSec != null ? Number(tSec) : null,
      bucketIdx: Math.min(maxIdx, Math.floor((min - 1) / 5)),
      side: s
    });
  };
  if (md && Array.isArray(md.redCardEvents)) {
    md.redCardEvents.forEach(rc => {
      if (!rc) return;
      const side = rc.side || (homeId != null && rc.clubId === homeId ? 'home' : 'away');
      pushRed(rc.minute, side, rc.t != null ? rc.t : null);
    });
  }
  if (timelineByMinute && typeof timelineByMinute === 'object') {
    Object.keys(timelineByMinute).forEach(k => {
      const m = parseInt(k, 10);
      const ev = timelineByMinute[k];
      if (!Number.isNaN(m) && ev && ev.type === 'red') {
        pushRed(m, ev.side === 'away' ? 'away' : 'home', ev.t != null ? ev.t : null);
      }
    });
  }
  reds.sort((a, b) => a.minute - b.minute);
  return reds;
}

function collectMomentumGoalEvents(md, timelineByMinute) {
  const maxMin = (md && md.isExtraTime) ? 120 : 90;
  const maxIdx = maxMin > 90 ? 23 : 17;
  const goals = [];
  if (timelineByMinute && typeof timelineByMinute === 'object') {
    Object.keys(timelineByMinute).forEach(k => {
      const m = parseInt(k, 10);
      const ev = timelineByMinute[k];
      if (!Number.isNaN(m) && ev && ev.type === 'goal') {
        const min = clamp(m, 1, maxMin);
        goals.push({
          minute: min,
          bucketIdx: Math.min(maxIdx, Math.floor((min - 1) / 5)),
          side: ev.side === 'away' ? 'away' : 'home'
        });
      }
    });
  } else if (md) {
    (md.homeScorers || []).forEach(g => {
      if (g && typeof g.minute === 'number') {
        const min = clamp(g.minute, 1, maxMin);
        goals.push({ minute: min, bucketIdx: Math.min(maxIdx, Math.floor((min - 1) / 5)), side: 'home' });
      }
    });
    (md.awayScorers || []).forEach(g => {
      if (g && typeof g.minute === 'number') {
        const min = clamp(g.minute, 1, maxMin);
        goals.push({ minute: min, bucketIdx: Math.min(maxIdx, Math.floor((min - 1) / 5)), side: 'away' });
      }
    });
  }
  goals.sort((a, b) => a.minute - b.minute);
  return goals;
}

function buildMatchMomentumSeriesFromSim(simResult, matchData) {
  const isET = Boolean(matchData && matchData.isExtraTime);
  const totalMins = isET ? 120 : 90;
  const frames = (simResult && Array.isArray(simResult.frames)) ? simResult.frames : [];
  if (frames.length === 0) return null;

  const pitchW = (typeof SimPitchEngine !== 'undefined' && SimPitchEngine && SimPitchEngine.PITCH_W) ? SimPitchEngine.PITCH_W : 105;
  const homeIdSet = new Set();
  const awayIdSet = new Set();
  (Array.isArray(simResult.homeMeta) ? simResult.homeMeta : []).forEach(m => { if (m && m.id != null) homeIdSet.add(m.id); });
  (Array.isArray(simResult.awayMeta) ? simResult.awayMeta : []).forEach(m => { if (m && m.id != null) awayIdSet.add(m.id); });

  const sumScore = new Array(totalMins).fill(0);
  const frameCount = new Array(totalMins).fill(0);

  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    if (!f) continue;
    const mIdx = Math.max(0, Math.min(totalMins - 1, Math.floor((Number(f.t) || 0) / 60)));
    let s = 0;
    const bx = (f.ball && f.ball[0] != null) ? Number(f.ball[0]) : (pitchW * 0.5);
    const normX = Math.max(-1, Math.min(1, ((bx / pitchW) - 0.5) * 2));
    s += normX * 26;
    if (f.holderId != null) {
      if (homeIdSet.has(f.holderId)) {
        s += 22;
        if (normX > 0.35) s += 16 * normX;
      } else if (awayIdSet.has(f.holderId)) {
        s -= 22;
        if (normX < -0.35) s += 16 * normX;
      }
    }
    sumScore[mIdx] += s;
    frameCount[mIdx] += 1;
  }

  const raw = new Array(totalMins).fill(0);
  for (let m = 0; m < totalMins; m++) {
    raw[m] = frameCount[m] > 0 ? (sumScore[m] / frameCount[m]) : 0;
  }

  const evList = Array.isArray(simResult.events) ? simResult.events : [];
  for (let i = 0; i < evList.length; i++) {
    const ev = evList[i];
    if (!ev) continue;
    const minNum = ev.minute != null ? Number(ev.minute) : (Math.floor((Number(ev.t) || 0) / 60) + 1);
    const mIdx = Math.max(0, Math.min(totalMins - 1, Math.round(minNum) - 1));
    const sign = ev.side === 'away' ? -1 : 1;
    if (ev.type === 'goal') raw[mIdx] += sign * 62;
    else if (ev.type === 'save' || ev.type === 'woodwork' || ev.type === 'big_chance') raw[mIdx] += sign * 38;
    else if (ev.type === 'shot') raw[mIdx] += sign * 24;
    else if (ev.type === 'corner' || ev.type === 'free_kick') raw[mIdx] += sign * 12;
    else if (ev.type === 'red') raw[mIdx] -= sign * 36;
  }

  // 滑らかな移動平均（ピークを保ちつつ自然な山谷へ）
  const smooth = new Array(totalMins).fill(0);
  for (let m = 0; m < totalMins; m++) {
    const prev = m > 0 ? raw[m - 1] : raw[m] * 0.5;
    const cur = raw[m];
    const next = m < totalMins - 1 ? raw[m + 1] : raw[m] * 0.5;
    smooth[m] = prev * 0.22 + cur * 0.56 + next * 0.22;
  }

  const maxAbs = smooth.reduce((mx, v) => Math.max(mx, Math.abs(v)), 0);
  const scale = maxAbs > 0 ? (92 / Math.max(maxAbs, 28)) : 1;
  return smooth.map(v => clamp(Math.round(v * scale), -100, 100));
}

function buildMatchMomentumBuckets(matchData, timelineByMinute, simResult = null) {
  if (simResult && Array.isArray(simResult.frames) && simResult.frames.length > 0) {
    const simSeries = buildMatchMomentumSeriesFromSim(simResult, matchData);
    if (simSeries && simSeries.length > 0) return simSeries;
  }

  const totalMins = (matchData && matchData.isExtraTime) ? 120 : 90;
  const buckets = new Array(totalMins).fill(0);
  const posBias = (((matchData && typeof matchData.homePossession === 'number') ? matchData.homePossession : 50) - 50) * 0.65;
  const phase = Math.random() * Math.PI * 2;
  const phase2 = Math.random() * Math.PI * 2;
  let prev = posBias;

  for (let m = 0; m < totalMins; m++) {
    const wave = Math.sin(phase + m * 0.24) * 26 + Math.cos(phase2 + m * 0.43) * 16 + Math.sin(phase * 0.5 + m * 0.11) * 12;
    let val = (prev * 0.42) + posBias + wave + randInt(-14, 14);
    const ev = timelineByMinute && timelineByMinute[m + 1];
    if (ev) {
      const sign = ev.side === 'away' ? -1 : 1;
      if (ev.type === 'goal') val += sign * 70;
      else if (ev.type === 'save') val += sign * 48;
      else if (ev.type === 'shot') val += sign * 32;
      else if (ev.type === 'red') val -= sign * 44;
    }
    buckets[m] = val;
    prev = val;
  }

  // 滑らか化
  const smooth = new Array(totalMins).fill(0);
  for (let m = 0; m < totalMins; m++) {
    const p = m > 0 ? buckets[m - 1] : 0;
    const c = buckets[m];
    const n = m < totalMins - 1 ? buckets[m + 1] : 0;
    smooth[m] = p * 0.24 + c * 0.52 + n * 0.24;
  }

  const maxAbs = smooth.reduce((mx, v) => Math.max(mx, Math.abs(v)), 0);
  const scale = maxAbs > 0 ? (92 / Math.max(maxAbs, 30)) : 1;
  return smooth.map(v => clamp(Math.round(v * scale), -100, 100));
}

function buildMomentumSmoothAreaPath(series, width, height) {
  const midY = height / 2;
  const maxAmp = midY - 3;
  const n = Array.isArray(series) ? series.length : 0;
  if (n === 0) return `M 0 ${midY} L ${width} ${midY} Z`;

  const pts = [{ x: 0, y: midY }];
  for (let i = 0; i < n; i++) {
    const v = Math.max(-100, Math.min(100, Number(series[i]) || 0));
    const x = ((i + 0.5) / n) * width;
    const y = midY - (v / 100) * maxAmp;
    pts.push({ x, y });
  }
  pts.push({ x: width, y: midY });

  // Catmull-Rom スプラインを3次ベジェ曲線へ変換（オーバーシュートを抑えた自然な曲線）
  let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = Math.max(1.5, Math.min(height - 1.5, p1.y + (p2.y - p0.y) / 6));
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = Math.max(1.5, Math.min(height - 1.5, p2.y - (p3.y - p1.y) / 6));
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  d += ` L ${width.toFixed(2)} ${midY.toFixed(2)} L 0 ${midY.toFixed(2)} Z`;
  return d;
}

function buildMomentumWaveMarkup(series, opts = {}) {
  const isET = Boolean(opts.isExtraTime || (Array.isArray(series) && series.length > 90) || (Array.isArray(series) && series.length === 24));
  const maxMinute = isET ? 120 : 90;
  const uid = opts.uid || 'live';
  const homeColor = opts.homeColor || '#2ecc71';
  const awayColor = opts.awayColor || '#38bdf8';
  const progressRatio = typeof opts.progressRatio === 'number' ? Math.max(0, Math.min(1, opts.progressRatio)) : 1;
  const W = 360;
  const H = 72;
  const midY = H / 2;
  const areaPath = buildMomentumSmoothAreaPath(series, W, H);
  const htX = isET ? (W * (45 / 120)) : (W * 0.5);
  const ft90X = isET ? (W * (90 / 120)) : null;
  const progW = (progressRatio * W).toFixed(2);

  const goals = Array.isArray(opts.goals) ? opts.goals : [];
  const reds = Array.isArray(opts.reds) ? opts.reds : [];
  const goalIconSvg = buildMomentumGoalIconSvg();
  const redIconSvg = buildMomentumRedCardIconSvg();
  const showAllMarkers = opts.showAllMarkers !== false;

  const buildMarkersHtml = (items, type) => items.map((ev, idx) => {
    if (!ev) return '';
    const min = clamp(Number(ev.minute) || 1, 1, maxMinute);
    const pct = Math.max(2.5, Math.min(97.5, ((min - 0.5) / maxMinute) * 100));
    const sideCls = ev.side === 'away' ? 'down' : 'up';
    const visCls = showAllMarkers ? 'is-visible' : '';
    const tAttr = ev.t != null ? ` data-ev-t="${Number(ev.t).toFixed(2)}"` : '';
    const svg = type === 'goal' ? goalIconSvg : redIconSvg;
    return `<span class="momentum-wave-marker ${sideCls} ${visCls}" data-ev-type="${type}" data-ev-min="${min}" data-ev-idx="${idx}"${tAttr} style="left:${pct.toFixed(2)}%;">${svg}</span>`;
  }).join('');

  const markersHtml = buildMarkersHtml(goals, 'goal') + buildMarkersHtml(reds, 'red');
  const axisHtml = isET
    ? `<span class="momentum-axis-label">0'</span><span class="momentum-axis-dots" aria-hidden="true"></span><span class="momentum-axis-label">HT</span><span class="momentum-axis-dots" aria-hidden="true"></span><span class="momentum-axis-label">90'</span><span class="momentum-axis-dots" aria-hidden="true"></span><span class="momentum-axis-label">ET</span>`
    : `<span class="momentum-axis-label">0'</span><span class="momentum-axis-dots" aria-hidden="true"></span><span class="momentum-axis-label">HT</span><span class="momentum-axis-dots" aria-hidden="true"></span><span class="momentum-axis-label">FT</span>`;

  return `
    <div class="momentum-wave-stage ${isET ? 'is-extra-time' : ''}" data-max-minute="${maxMinute}">
      <div class="momentum-wave-markers">${markersHtml}</div>
      <svg class="momentum-wave-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <clipPath id="mm-clip-up-${uid}">
            <rect x="0" y="0" width="${W}" height="${midY}" />
          </clipPath>
          <clipPath id="mm-clip-down-${uid}">
            <rect x="0" y="${midY}" width="${W}" height="${midY}" />
          </clipPath>
          <clipPath id="mm-clip-prog-${uid}">
            <rect class="momentum-progress-rect" id="mm-prog-rect-${uid}" x="0" y="0" width="${progW}" height="${H}" />
          </clipPath>
        </defs>
        <line x1="${htX.toFixed(2)}" y1="2" x2="${htX.toFixed(2)}" y2="${H - 2}" stroke="rgba(255,255,255,0.22)" stroke-width="1.2" stroke-dasharray="1.5 4.5" stroke-linecap="round" vector-effect="non-scaling-stroke" />
        ${ft90X != null ? `<line x1="${ft90X.toFixed(2)}" y1="2" x2="${ft90X.toFixed(2)}" y2="${H - 2}" stroke="rgba(255,255,255,0.22)" stroke-width="1.2" stroke-dasharray="1.5 4.5" stroke-linecap="round" vector-effect="non-scaling-stroke" />` : ''}
        <line x1="0" y1="${midY}" x2="${W}" y2="${midY}" stroke="rgba(255,255,255,0.14)" stroke-width="1" vector-effect="non-scaling-stroke" />
        <g clip-path="url(#mm-clip-prog-${uid})">
          <path d="${areaPath}" fill="${homeColor}" fill-opacity="0.92" clip-path="url(#mm-clip-up-${uid})" />
          <path d="${areaPath}" fill="${awayColor}" fill-opacity="0.92" clip-path="url(#mm-clip-down-${uid})" />
        </g>
      </svg>
    </div>
    <div class="momentum-wave-axis mono">${axisHtml}</div>
  `;
}

function initMatchMomentumBar(matchData) {
  const wrap = document.getElementById('match-momentum-bar-wrap');
  const barsEl = document.getElementById('match-momentum-bars');
  if (!wrap || !barsEl || !matchData) return;

  const { homeClub, awayClub } = matchData;
  const { homeTheme, awayTheme } = resolveSummaryKitThemes(homeClub, awayClub);
  const homeColor = homeTheme.barColor || '#2ecc71';
  const awayColor = awayTheme.barColor || '#38bdf8';

  const isET = Boolean(matchLiveState.etMomentumExpanded);
  const buckets = Array.isArray(matchLiveState.momentumBuckets) ? matchLiveState.momentumBuckets : [];
  const series = isET ? buckets : (buckets.length > 90 ? buckets.slice(0, 90) : buckets);

  barsEl.classList.toggle('has-extra-time', isET);
  barsEl.classList.add('is-wave-mode');
  barsEl.innerHTML = buildMomentumWaveMarkup(series, {
    uid: 'live',
    isExtraTime: isET,
    homeColor,
    awayColor,
    progressRatio: 0,
    goals: matchLiveState.momentumGoals || [],
    reds: matchLiveState.momentumReds || [],
    showAllMarkers: false
  });
}

function expandMomentumBarForExtraTime() {
  if (matchLiveState.etMomentumExpanded) return;
  const barsEl = document.getElementById('match-momentum-bars');
  const md = matchLiveState.matchData;
  if (!barsEl || !md) return;
  matchLiveState.etMomentumExpanded = true;
  initMatchMomentumBar(md);
  updateMatchMomentumBar(Math.max(90, matchLiveState.currentMinute || 90));
}

function updateMatchMomentumBar(minute, curTimeSec = null) {
  const barsEl = document.getElementById('match-momentum-bars');
  const buckets = matchLiveState.momentumBuckets || [];
  if (!barsEl || buckets.length === 0) return;

  const progRect = document.getElementById('mm-prog-rect-live');
  if (!progRect) {
    if (matchLiveState.matchData) initMatchMomentumBar(matchLiveState.matchData);
  }
  const rectEl = document.getElementById('mm-prog-rect-live');
  const stageEl = barsEl.querySelector('.momentum-wave-stage');
  const maxMinute = stageEl ? (Number(stageEl.dataset.maxMinute) || 90) : (matchLiveState.etMomentumExpanded ? 120 : 90);
  const ratio = curTimeSec != null
    ? Math.max(0, Math.min(1, curTimeSec / (maxMinute * 60)))
    : Math.max(0, Math.min(1, (Number(minute) || 0) / maxMinute));
  if (rectEl) {
    rectEl.setAttribute('width', (ratio * 360).toFixed(2));
  }

  const markers = barsEl.querySelectorAll('.momentum-wave-marker');
  markers.forEach((el) => {
    const evT = el.dataset.evT != null ? Number(el.dataset.evT) : null;
    const evMin = Number(el.dataset.evMin) || 0;
    const reached = (curTimeSec != null && evT != null)
      ? (evT <= curTimeSec + 0.05)
      : (evMin <= minute);
    el.classList.toggle('is-visible', reached);
  });
}

function buildSummaryMomentumHtml(md, homeTheme, awayTheme) {
  if (!md) return '';
  const isET = Boolean(md.isExtraTime);
  const validLen = isET ? [24, 120] : [18, 90];
  let buckets = (Array.isArray(md.momentumBuckets) && validLen.includes(md.momentumBuckets.length)) ? md.momentumBuckets : null;
  if (!buckets) {
    const maxMin = isET ? 120 : 90;
    const pseudoTl = {};
    (md.homeScorers || []).forEach(g => {
      if (g && typeof g.minute === 'number') pseudoTl[clamp(g.minute, 1, maxMin)] = { type: 'goal', side: 'home' };
    });
    (md.awayScorers || []).forEach(g => {
      if (g && typeof g.minute === 'number') pseudoTl[clamp(g.minute, 1, maxMin)] = { type: 'goal', side: 'away' };
    });
    buckets = buildMatchMomentumBuckets(md, pseudoTl);
    md.momentumBuckets = buckets;
  }

  const goals = Array.isArray(md.momentumGoals) ? md.momentumGoals : collectMomentumGoalEvents(md, null);
  const reds = Array.isArray(md.momentumReds) ? md.momentumReds : collectMomentumRedEvents(md, null);
  const homeColor = (homeTheme && homeTheme.barColor) ? homeTheme.barColor : '#2ecc71';
  const awayColor = (awayTheme && awayTheme.barColor) ? awayTheme.barColor : '#38bdf8';

  const waveHtml = buildMomentumWaveMarkup(buckets, {
    uid: 'summary',
    isExtraTime: isET,
    homeColor,
    awayColor,
    progressRatio: 1,
    goals,
    reds,
    showAllMarkers: true
  });

  return `
    <div class="summary-momentum-body">
      <div class="summary-momentum-bars is-wave-mode ${isET ? 'has-extra-time' : ''}" id="summary-momentum-bars">${waveHtml}</div>
    </div>`;
}

function buildHalftimeDetailsHtml(md) {
  if (!md) return '';
  const isPlayerHome = Boolean(md.homeClub && md.homeClub.isPlayer);
  const focusClub = isPlayerHome
    ? md.homeClub
    : (md.awayClub && md.awayClub.isPlayer ? md.awayClub : md.homeClub);
  if (!focusClub || !Array.isArray(focusClub.players)) return '';
  const focusSide = (focusClub === md.homeClub) ? 'home' : 'away';

  const starters = ensureClubStartersForMatch(focusClub);
  const tl = matchLiveState.timelineByMinute || {};
  const playerGoals = {};
  const playerBoost = {};
  let redWarning = '';

  for (let m = 1; m <= 45; m++) {
    const ev = tl[m];
    if (!ev) continue;
    if (ev.type === 'red' && ev.side === focusSide) {
      const rName = (ev.actor && ev.actor.name) ? ev.actor.name : '選手';
      redWarning = `前半${m}' ${rName} が退場処分（10人での戦い）`;
    }
    if (ev.side === focusSide) {
      if (ev.type === 'goal' && ev.actor && ev.actor.id) {
        playerGoals[ev.actor.id] = (playerGoals[ev.actor.id] || 0) + 1;
        playerBoost[ev.actor.id] = (playerBoost[ev.actor.id] || 0) + 1.1;
        if (ev.assister && ev.assister.id) {
          playerBoost[ev.assister.id] = (playerBoost[ev.assister.id] || 0) + 0.65;
        }
      } else if (ev.type === 'save' || ev.type === 'shot') {
        if (ev.actor && ev.actor.id) {
          playerBoost[ev.actor.id] = (playerBoost[ev.actor.id] || 0) + (ev.type === 'save' ? 0.35 : 0.2);
        }
      }
    } else if (ev.type === 'save') {
      const gk = starters.find(p => (p.assignedPos || p.pos) === 'GK');
      if (gk && gk.id) {
        playerBoost[gk.id] = (playerBoost[gk.id] || 0) + 0.35;
      }
    }
  }

  const ranked = starters.map(p => {
    const baseOvr = typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(p) : (p.ovr || 70);
    const estRaw = 6.3 + ((baseOvr - 68) * 0.025) + (playerBoost[p.id] || 0);
    const estRating = clamp(Number(estRaw.toFixed(1)), 5.8, 9.5);
    return { p, goals: playerGoals[p.id] || 0, estRating };
  }).sort((a, b) => b.estRating - a.estRating).slice(0, 3);

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const rowsHtml = ranked.map(item => {
    const pos = item.p.assignedPos || item.p.pos || '-';
    const goalTag = item.goals > 0 ? `${item.goals}G ` : '';
    return `
      <div class="halftime-row">
        <div class="halftime-row-left">
          <span class="halftime-pos mono">${esc(pos)}</span>
          <span class="halftime-name">${esc(item.p.name || '')}</span>
        </div>
        <div class="halftime-row-right mono">${goalTag}${item.estRating.toFixed(1)}</div>
      </div>`;
  }).join('');

  return `
    <div class="halftime-section-title">前半の注目選手（${esc(getClubShortCode(focusClub))}）</div>
    <div class="halftime-list">${rowsHtml}</div>
    ${redWarning ? `<div class="halftime-warn mono">${esc(redWarning)}</div>` : ''}
  `;
}

function clearMatchLiveTimers() {
  if (matchLiveState.timerId) {
    clearInterval(matchLiveState.timerId);
    matchLiveState.timerId = null;
  }
  if (matchLiveState.popupTimeoutId) {
    clearTimeout(matchLiveState.popupTimeoutId);
    matchLiveState.popupTimeoutId = null;
  }
  if (matchLiveState.autoSummaryTimeoutId) {
    clearTimeout(matchLiveState.autoSummaryTimeoutId);
    matchLiveState.autoSummaryTimeoutId = null;
  }
  if (matchLiveState.goalResumeTimeoutId) {
    clearTimeout(matchLiveState.goalResumeTimeoutId);
    matchLiveState.goalResumeTimeoutId = null;
  }
  if (matchLiveState.goalFxResetTimeoutId) {
    clearTimeout(matchLiveState.goalFxResetTimeoutId);
    matchLiveState.goalFxResetTimeoutId = null;
  }
  if (matchLiveState.goalDelayTimeoutId) {
    clearTimeout(matchLiveState.goalDelayTimeoutId);
    matchLiveState.goalDelayTimeoutId = null;
  }
  if (Array.isArray(matchLiveState.goalStepTimeoutIds)) {
    matchLiveState.goalStepTimeoutIds.forEach(id => clearTimeout(id));
    matchLiveState.goalStepTimeoutIds = [];
  }
  if (Array.isArray(matchLiveState.subStepTimeoutIds)) {
    matchLiveState.subStepTimeoutIds.forEach(id => clearTimeout(id));
    matchLiveState.subStepTimeoutIds = [];
  }
  if (matchLiveState.miniBannerTimeoutId) {
    clearTimeout(matchLiveState.miniBannerTimeoutId);
    matchLiveState.miniBannerTimeoutId = null;
  }
  if (typeof cancelMatchPrematchIntro === 'function') {
    cancelMatchPrematchIntro();
  }
  if (typeof stopHighlightScriptPlayer === 'function') {
    stopHighlightScriptPlayer();
  }
  matchLiveState.goalFreezeActive = false;
  if (typeof document !== 'undefined') {
    if (matchLiveState.goalKeyListener) {
      document.removeEventListener('keydown', matchLiveState.goalKeyListener, true);
      matchLiveState.goalKeyListener = null;
    }
    const tickerEl = document.getElementById('match-score-goal-ticker');
    if (tickerEl) {
      tickerEl.classList.add('hidden');
      tickerEl.classList.remove('is-leaving', 'is-home', 'is-away', 'is-dramatic');
      tickerEl.removeAttribute('data-venue-side');
      tickerEl.removeAttribute('data-player-goal');
      tickerEl.onclick = null;
      tickerEl.innerHTML = '';
    }
    const bcEl = document.getElementById('match-pitch-goal-broadcast');
    if (bcEl) {
      bcEl.classList.add('hidden');
      bcEl.classList.remove('is-leaving', 'is-top-cutin', 'is-home', 'is-away', 'is-dramatic');
      bcEl.removeAttribute('data-venue-side');
      bcEl.removeAttribute('data-player-goal');
      bcEl.onclick = null;
      bcEl.innerHTML = '';
    }
    const fsEl = document.getElementById('match-goal-fullscreen');
    if (fsEl) {
      fsEl.classList.add('hidden');
      fsEl.classList.remove('is-leaving');
      fsEl.removeAttribute('data-venue-side');
      fsEl.removeAttribute('data-player-goal');
      fsEl.onclick = null;
      fsEl.innerHTML = '';
    }
    const pitchEl = document.getElementById('match-2d-pitch');
    if (pitchEl) {
      pitchEl.classList.remove('is-goal-flash-home', 'is-goal-flash-away');
      pitchEl.querySelectorAll('.pitch-goal-net.is-net-hit').forEach(el => el.classList.remove('is-net-hit'));
    }
    const shEl = document.getElementById('match-live-score-home');
    const saEl = document.getElementById('match-live-score-away');
    if (shEl) shEl.classList.remove('is-score-bump');
    if (saEl) saEl.classList.remove('is-score-bump');
  }
  if (typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer && typeof Stadium3DViewer.endMatchGoalFocus === 'function') {
    Stadium3DViewer.endMatchGoalFocus();
  }
  matchLiveState.simGoalResumeFn = null;
}

/**
 * クラブの国コード等から NATIONALITY_NAME_DATABASE の国籍キーへ解決
 */
function resolveClubCountryToNationality(countryCode, clubId = '') {
  const raw = String(countryCode || '').trim();
  const code = raw.toUpperCase();
  if (typeof COUNTRY_CODE_TO_NATIONALITY !== 'undefined') {
    if (COUNTRY_CODE_TO_NATIONALITY[raw]) return COUNTRY_CODE_TO_NATIONALITY[raw];
    if (COUNTRY_CODE_TO_NATIONALITY[code]) return COUNTRY_CODE_TO_NATIONALITY[code];
  }
  const map = {
    ENG: 'England', SCO: 'Scotland', WAL: 'Wales', IRL: 'Ireland',
    ESP: 'Spain', GER: 'Germany', ITA: 'Italy', FRA: 'France',
    NED: 'Netherlands', POR: 'Portugal', BEL: 'Belgium', CRO: 'Croatia',
    AUT: 'Austria', SUI: 'Switzerland', DEN: 'Denmark', NOR: 'Norway',
    SWE: 'Sweden', TUR: 'Turkey', GRE: 'Greece', UKR: 'Ukraine',
    POL: 'Poland', CZE: 'Czechia', SRB: 'Serbia', HUN: 'Hungary',
    ROU: 'Romania', BUL: 'Bulgaria', SVK: 'Slovakia', SVN: 'Slovenia',
    CYP: 'Cyprus', AZE: 'Azerbaijan', ISR: 'Israel', ISL: 'Iceland',
    FIN: 'Finland', BRA: 'Brazil', ARG: 'Argentina', URU: 'Uruguay',
    COL: 'Colombia', JPN: 'Japan', KOR: 'SouthKorea', USA: 'USA'
  };
  if (map[code]) return map[code];
  const cid = String(clubId || '').toLowerCase();
  if (cid.startsWith('es') || cid.includes('madrid')) return 'Spain';
  if (cid.startsWith('de') || cid.includes('bayern')) return 'Germany';
  if (cid.startsWith('it') || cid.includes('milan')) return 'Italy';
  if (cid.startsWith('fr') || cid.includes('paris')) return 'France';
  return 'England';
}

/**
 * シード値に基づき NATIONALITY_NAME_DATABASE から決定論的にアルファベット選手名を生成
 */
function generateDeterministicAlphabetPlayerIdentity(seedBase, slotIdx, homeNationality, usedNames = null) {
  const natList = (typeof NATIONALITIES !== 'undefined' && Array.isArray(NATIONALITIES) && NATIONALITIES.length > 0)
    ? NATIONALITIES
    : Object.keys(NATIONALITY_NAME_DATABASE);
  const homeKey = NATIONALITY_NAME_DATABASE[homeNationality] ? homeNationality : 'England';
  const leagueProf = (typeof LEAGUE_NATIONALITY_PROFILES !== 'undefined') ? LEAGUE_NATIONALITY_PROFILES[homeKey] : null;
  const homeRatio = (leagueProf && typeof leagueProf.homeRatio === 'number') ? leagueProf.homeRatio : 0.65;
  let s = ((seedBase * 1103515245 + slotIdx * 2654435761 + 12345) >>> 0);
  const detRng = () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const rawNat = (typeof pickWeightedNationality === 'function')
    ? pickWeightedNationality(homeRatio, homeKey, homeKey, detRng)
    : ((slotIdx % 3 !== 2) ? homeKey : natList[(seedBase + slotIdx * 11) % natList.length]);
  const natKey = NATIONALITY_NAME_DATABASE[rawNat] ? rawNat : homeKey;
  const natData = NATIONALITY_NAME_DATABASE[natKey] || NATIONALITY_NAME_DATABASE.England;
  const firstPool = natData.firstNames;
  const lastPool = natData.lastNames;

  for (let attempt = 0; attempt < lastPool.length; attempt++) {
    const fIdx = (seedBase + slotIdx * 7 + attempt * 3) % firstPool.length;
    const lIdx = (seedBase + slotIdx * 13 + attempt * 5) % lastPool.length;
    const firstName = firstPool[fIdx];
    const lastName = lastPool[lIdx];
    const displayName = `${firstName.charAt(0)}. ${lastName}`;
    const fullName = `${firstName} ${lastName}`;
    if (!usedNames || (!usedNames.has(displayName) && !usedNames.has(fullName))) {
      if (usedNames) {
        usedNames.add(displayName);
        usedNames.add(fullName);
      }
      return { displayName, fullName, nationality: natKey };
    }
  }

  const fallbackFirst = firstPool[(seedBase + slotIdx) % firstPool.length];
  const fallbackLast = lastPool[(seedBase + slotIdx * 3) % lastPool.length];
  return {
    displayName: `${fallbackFirst.charAt(0)}. ${fallbackLast}`,
    fullName: `${fallbackFirst} ${fallbackLast}`,
    nationality: natKey
  };
}

/**
 * 試合相手クラブ（他国クラブや2部クラブなど）のスタメン配列を保証
 */
/**
 * 欧州他国クラブが裏リーグ未消化により常に疲労0で出場するハンデを緩和するため、
 * 公式戦出場時に軽度の実戦疲労（10〜22）をベースラインとして付与する（同一試合日の重複適用を防止）。
 */
function applyForeignEuroMatchFatigueBaseline(club, starters) {
  if (!club || club.isPlayer || !Array.isArray(starters) || starters.length === 0) return;
  const isForeign = typeof isForeignEuroClub === 'function'
    ? isForeignEuroClub(club)
    : Boolean((club.country && club.country !== 'ENG') || /^[a-z]{2}\d+$/.test(String(club.id || '')));
  if (!isForeign) return;
  const curDay = typeof getCurrentCalendarDay === 'function' ? getCurrentCalendarDay() : null;
  const isPreseasonDay = Boolean(curDay && (curDay.cupCompType === 'preseasonCup' || curDay.preseasonRound));
  const curWeek = (typeof gameState !== 'undefined' && gameState && typeof gameState.currentWeek === 'number') ? gameState.currentWeek : 0;
  const isEuroOfficialDay = Boolean(curDay && ['euroLeaguePhase', 'euroPlayoff', 'championsCup', 'europaCup', 'conferenceCup'].includes(curDay.cupCompType));
  if (isPreseasonDay || (curWeek === 0 && !isEuroOfficialDay)) return;
  const curDayIdx = (typeof gameState !== 'undefined' && gameState && typeof gameState.currentDayIndex === 'number') ? gameState.currentDayIndex : 0;
  if (club._euroFatigueAppliedDayIndex === curDayIdx) return;
  const prevDayIdx = typeof club._euroFatigueAppliedDayIndex === 'number' ? club._euroFatigueAppliedDayIndex : null;
  const elapsedDays = prevDayIdx !== null ? Math.max(0, curDayIdx - prevDayIdx) : 0;
  const seedBase = String(club.id || club.name || 'euro').split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 19, 11);
  starters.forEach((p, idx) => {
    if (!p || p.isRetired) return;
    const prevFtg = typeof p.fatigue === 'number' ? p.fatigue : 0;
    const decayed = elapsedDays > 0 ? Math.max(0, prevFtg - elapsedDays * 6) : prevFtg;
    const baseline = 10 + ((seedBase + idx * 5 + curDayIdx * 7) % 13); // 10..22
    p.fatigue = clamp(Math.max(decayed, baseline), 0, 100);
  });
  club._euroFatigueAppliedDayIndex = curDayIdx;
}
if (typeof window !== 'undefined') {
  window.applyForeignEuroMatchFatigueBaseline = applyForeignEuroMatchFatigueBaseline;
}

function ensureClubStartersForMatch(club) {
  if (!club) return [];
  const legacyPreIdMap = { pre_leeds: 'c02', pre_sheff: 'c01' };
  const lookupId = legacyPreIdMap[club.id] || club.id;
  const managedRef = (lookupId && typeof getClubById === 'function') ? getClubById(lookupId) : null;
  const targetClub = (managedRef && Array.isArray(managedRef.players) && managedRef.players.length >= 11) ? managedRef : club;

  const seedBase = String(targetClub.id || targetClub.name || 'club').split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 17, 7);
  const homeNat = resolveClubCountryToNationality(targetClub.country, targetClub.id);

  // 旧データのカタカナ仮想選手名が残っている場合はアルファベット名へ自動変換
  if (Array.isArray(targetClub.players) && targetClub.players.some(p => p && /[\u30A0-\u30FF]/.test(p.name || ''))) {
    const usedFixNames = new Set();
    targetClub.players.forEach((p, idx) => {
      if (p && !/[\u30A0-\u30FF]/.test(p.name || '')) {
        usedFixNames.add(p.name);
        if (p.fullName) usedFixNames.add(p.fullName);
      } else if (p) {
        const ident = generateDeterministicAlphabetPlayerIdentity(seedBase, idx, homeNat, usedFixNames);
        p.name = ident.displayName;
        p.fullName = ident.fullName;
        p.nationality = p.nationality || ident.nationality;
      }
    });
  }

  const preCid = String(targetClub.id || '');
  const preIsForeignEuro = typeof isForeignEuroClub === 'function'
    ? isForeignEuroClub(targetClub)
    : Boolean((targetClub.country && targetClub.country !== 'ENG') || /^[a-z]{2}\d+$/.test(preCid));
  if (!preIsForeignEuro && (!Array.isArray(targetClub.players) || targetClub.players.length < 11) && typeof ensurePlayableClubStructure === 'function') {
    ensurePlayableClubStructure(targetClub);
  }
  const canonicalEuroIdMap = { pre_madrid: 'es01', pre_bayern: 'de01', pre_milan: 'it01', pre_paris: 'fr01' };
  const euroLookupId = canonicalEuroIdMap[targetClub.id] || targetClub.id;
  const benchLimitForClub = typeof getEffectiveBenchLimit === 'function' ? getEffectiveBenchLimit(targetClub) : 9;

  // 外国クラブの控え選手を euroTransferList または決定論的プレースホルダーから補完し、ベンチ9名(GK1+FP8)を整えるヘルパー
  const ensureForeignBenchAndFlags = (clubObj, startersArr) => {
    if (!clubObj || !Array.isArray(clubObj.players)) return;
    const starterIdSet = new Set((startersArr || []).filter(Boolean).map(p => p.id));
    const existingIdSet = new Set(clubObj.players.filter(Boolean).map(p => p.id));
    const usedNames = new Set();
    const usedNums = new Set();
    clubObj.players.forEach(p => {
      if (!p) return;
      if (p.name) usedNames.add(p.name);
      if (p.fullName) usedNames.add(p.fullName);
      if (p.squadNumber) usedNums.add(p.squadNumber);
    });

    // 1. euroTransferList に所属する同クラブの残り選手をすべて合流（最大25名まで）
    if (typeof gameState !== 'undefined' && Array.isArray(gameState.euroTransferList)) {
      const affiliatedRest = gameState.euroTransferList.filter(ep =>
        ep && !ep.isRetired && (ep.euroClubId === euroLookupId || ep.clubId === euroLookupId) && !existingIdSet.has(ep.id)
      );
      for (const ep of affiliatedRest) {
        if (clubObj.players.length >= 25) break;
        ep.isStarter = false;
        clubObj.players.push(ep);
        existingIdSet.add(ep.id);
        if (ep.name) usedNames.add(ep.name);
        if (ep.fullName) usedNames.add(ep.fullName);
        if (ep.squadNumber) usedNums.add(ep.squadNumber);
      }
    }

    // 2. euroTransferList 未登録の中小クラブ等で控えが不足している場合のみベンチ用プレースホルダーを補完
    const nonStartersNow = clubObj.players.filter(p => p && !p.isRetired && !starterIdSet.has(p.id) && !(p.loanStatus && p.loanStatus.isLoanOut));
    if (nonStartersNow.length < benchLimitForClub) {
      const benchSlots = ['GK', 'CB', 'LB', 'DM', 'CM', 'AM', 'LW', 'CF', 'RW'];
      const benchDefaultNums = [13, 15, 16, 14, 18, 20, 17, 19, 21];
      const calBase = typeof getCalibratedForeignClubPower === 'function'
        ? getCalibratedForeignClubPower(clubObj)
        : (clubObj.basePower || clubObj.ovr || 66);
      const benchBaseP = clamp(Math.round(calBase + 2), 50, 82);
      const curW = (typeof gameState !== 'undefined' && typeof gameState.currentWeek === 'number') ? gameState.currentWeek : 0;
      const isForeignClub = Boolean(clubObj.country && clubObj.country !== 'ENG');
      const needCount = benchLimitForClub - nonStartersNow.length;
      const hasBenchGk = nonStartersNow.some(p => (p.primaryPosition || p.pos) === 'GK');
      const candidatePositions = hasBenchGk ? benchSlots.slice(1).concat(['CB']) : benchSlots;
      for (let bIdx = 0; bIdx < needCount; bIdx++) {
        const pos = candidatePositions[bIdx % candidatePositions.length];
        const phSeedIdx = 11 + bIdx;
        const ident = generateDeterministicAlphabetPlayerIdentity(seedBase, phSeedIdx, homeNat, usedNames);
        usedNames.add(ident.displayName);
        const offset = ((seedBase + phSeedIdx * 7) % 7) - 3;
        const age = 19 + ((seedBase + phSeedIdx * 5) % 12);
        const preferredFoot = (pos === 'LB' || pos === 'LW') ? 'Left' : (((seedBase + phSeedIdx) % 5 === 0) ? 'Left' : 'Right');
        const phAttrs = typeof generatePositionAttributes === 'function'
          ? generatePositionAttributes(pos, clamp(Math.round(benchBaseP + offset), 44, 85), { spreadScale: 0.4 })
          : { finishing: benchBaseP, dribbling: benchBaseP, passing: benchBaseP, pace: benchBaseP, defending: benchBaseP, stamina: clamp(Math.round(benchBaseP + 2), 58, 86) };
        const phWage = typeof calculatePlayerWage === 'function' ? calculatePlayerWage(pos, phAttrs, age) : Math.max(4, Math.round(benchBaseP * 0.5));
        let sqNum = benchDefaultNums[bIdx] || (12 + bIdx);
        while (usedNums.has(sqNum) && sqNum < 99) sqNum++;
        usedNums.add(sqNum);
        const benchPh = {
          id: `${clubObj.id}_b${bIdx + 1}`,
          name: ident.displayName,
          fullName: ident.fullName,
          nationality: ident.nationality,
          age,
          preferredFoot,
          squadNumber: sqNum,
          pos,
          primaryPosition: pos,
          secondaryPositions: [],
          assignedPos: null,
          attributes: phAttrs,
          wage: phWage,
          salary: phWage * 52,
          contractYears: 2 + ((seedBase + phSeedIdx) % 3),
          fatigue: 0,
          injuryDays: 0,
          injuryWeeks: 0,
          isRetired: false,
          isStarter: false,
          isBench: true,
          slotIndex: null,
          appearances: 0,
          ratedAppearances: 0,
          goals: 0,
          assists: 0,
          totalRating: 0,
          careerStats: { appearances: 0, goals: 0, assists: 0 },
          lastMatchRating: 6.5,
          _isMatchPlaceholder: true
        };
        if (isForeignClub && curW > 0 && typeof applyInitialEuropeanDomesticStats === 'function') {
          applyInitialEuropeanDomesticStats(benchPh, curW);
        }
        clubObj.players.push(benchPh);
        existingIdSet.add(benchPh.id);
      }
    }

    // 3. 先発11名と控えの isStarter / isBench フラグを整合（GK1名＋高OVR順に最大benchLimit名をベンチ登録）
    clubObj.players.forEach(p => {
      if (!p) return;
      if (starterIdSet.has(p.id)) {
        p.isStarter = true;
        p.isBench = false;
      } else {
        p.isStarter = false;
      }
    });
    const nonStartersFinal = clubObj.players.filter(p => p && !p.isRetired && !starterIdSet.has(p.id) && !(p.loanStatus && p.loanStatus.isLoanOut));
    const sortedSubs = nonStartersFinal.slice().sort((a, b) => {
      const aInj = ((a.injuryDays || 0) > 0 || (a.injuryWeeks || 0) > 0) ? 1 : 0;
      const bInj = ((b.injuryDays || 0) > 0 || (b.injuryWeeks || 0) > 0) ? 1 : 0;
      if (aInj !== bInj) return aInj - bInj;
      const aOvr = typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(a) : 65;
      const bOvr = typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(b) : 65;
      return bOvr - aOvr;
    });
    const benchSelectedIds = new Set();
    const bestSubGk = sortedSubs.find(p => (p.primaryPosition || p.pos) === 'GK');
    if (bestSubGk) benchSelectedIds.add(bestSubGk.id);
    for (const cand of sortedSubs) {
      if (benchSelectedIds.size >= benchLimitForClub) break;
      benchSelectedIds.add(cand.id);
    }
    nonStartersFinal.forEach(p => {
      p.isBench = benchSelectedIds.has(p.id);
    });
  };

  if (targetClub.players && targetClub.players.length >= 11) {
    if (typeof ensureValidSquadAndStarters === 'function' && targetClub.isPlayer) {
      ensureValidSquadAndStarters(targetClub);
    }
    // スタメン11名を厳格に抽出（代表招集中選手がいる場合は出場可能な選手で試合用代替）
    let starters = targetClub.players.filter(p => p.isStarter && !p.isRetired && !(p.loanStatus && p.loanStatus.isLoanOut));
    if (starters.some(p => p.onIntlDuty)) {
      const availPool = targetClub.players.filter(p => p && !p.isRetired && !(p.loanStatus && p.loanStatus.isLoanOut) && !p.onIntlDuty);
      if (availPool.length >= 11) {
        const usedIds = new Set(starters.filter(p => !p.onIntlDuty).map(p => p.id));
        starters = starters.map(p => {
          if (!p.onIntlDuty) return p;
          const slotPos = p.assignedPos || p.pos;
          const isGk = slotPos === 'GK' || p.pos === 'GK';
          const cands = availPool.filter(c => !usedIds.has(c.id) && !((c.injuryDays || 0) > 0 || (c.injuryWeeks || 0) > 0));
          const pool = cands.length > 0 ? cands : availPool.filter(c => !usedIds.has(c.id));
          pool.sort((a, b) => {
            if (isGk) {
              const aGk = a.pos === 'GK' ? 1 : 0;
              const bGk = b.pos === 'GK' ? 1 : 0;
              if (aGk !== bGk) return bGk - aGk;
            }
            const aEff = typeof getEffectivePlayerRatingForSlot === 'function' ? getEffectivePlayerRatingForSlot(a, slotPos) : (typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(a) : 65);
            const bEff = typeof getEffectivePlayerRatingForSlot === 'function' ? getEffectivePlayerRatingForSlot(b, slotPos) : (typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(b) : 65);
            return bEff - aEff;
          });
          const sub = pool[0];
          if (sub) {
            usedIds.add(sub.id);
            return sub;
          }
          return p;
        });
      }
    }
    let resolvedStarters;
    if (starters.length === 11) {
      resolvedStarters = starters.slice();
    } else if (starters.length > 0 && starters.length <= 11) {
      const remaining = targetClub.players.filter(p => !starters.some(s => s.id === p.id) && !p.isRetired && !(p.loanStatus && p.loanStatus.isLoanOut));
      resolvedStarters = starters.concat(remaining.slice(0, 11 - starters.length));
    } else {
      resolvedStarters = targetClub.players.slice(0, 11);
    }

    // フォーメーションのスロット順（0:GK 〜 10:FW）に厳密整列させ、配列順ズレによるポジション崩壊を防ぐ
    if (resolvedStarters.length === 11) {
      const formKey = (targetClub.formation && typeof FORMATIONS !== 'undefined' && FORMATIONS[targetClub.formation])
        ? targetClub.formation
        : '4-3-3';
      const slots = (typeof FORMATIONS !== 'undefined' && FORMATIONS[formKey] && Array.isArray(FORMATIONS[formKey].slots))
        ? FORMATIONS[formKey].slots
        : null;
      const hasValidUniqueSlots = resolvedStarters.every(p => p && Number.isInteger(p.slotIndex) && p.slotIndex >= 0 && p.slotIndex < 11)
        && new Set(resolvedStarters.map(p => p.slotIndex)).size === 11;
      if (hasValidUniqueSlots) {
        resolvedStarters.sort((a, b) => a.slotIndex - b.slotIndex);
      } else if (slots && slots.length === 11) {
        const ordered = new Array(11).fill(null);
        const unassigned = [];
        for (const p of resolvedStarters) {
          if (p && Number.isInteger(p.slotIndex) && p.slotIndex >= 0 && p.slotIndex < 11 && !ordered[p.slotIndex]) {
            ordered[p.slotIndex] = p;
          } else {
            unassigned.push(p);
          }
        }
        // まずGKスロット（0）にGKを確実に割り当てる
        if (!ordered[0] && unassigned.length > 0) {
          const gkIdx = unassigned.findIndex(p => p && (p.assignedPos === 'GK' || p.primaryPosition === 'GK' || p.pos === 'GK'));
          ordered[0] = unassigned.splice(gkIdx >= 0 ? gkIdx : 0, 1)[0];
        }
        // 残りの空きスロットをポジション適性が高い順に埋める
        for (let sIdx = 0; sIdx < 11; sIdx++) {
          if (ordered[sIdx] || unassigned.length === 0) continue;
          const slotPos = slots[sIdx].pos;
          let bestU = 0;
          let bestScore = -Infinity;
          for (let u = 0; u < unassigned.length; u++) {
            const cand = unassigned[u];
            const eff = typeof getEffectivePlayerRatingForSlot === 'function'
              ? getEffectivePlayerRatingForSlot(cand, slotPos)
              : ((cand && (cand.assignedPos || cand.pos) === slotPos) ? 100 : 50);
            const exactBonus = (cand && (cand.assignedPos === slotPos || cand.primaryPosition === slotPos || cand.pos === slotPos)) ? 25 : 0;
            const sc = eff + exactBonus;
            if (sc > bestScore) { bestScore = sc; bestU = u; }
          }
          ordered[sIdx] = unassigned.splice(bestU, 1)[0];
        }
        resolvedStarters = ordered.filter(Boolean);
      }
    }

    // 外国クラブで控えが未合流（11名のみ等）またはベンチ未整理の場合は自動補完
    if (preIsForeignEuro && !targetClub.isPlayer) {
      const hasBenchPlayers = targetClub.players.some(p => p && !p.isRetired && !resolvedStarters.some(s => s && s.id === p.id) && p.isBench === true);
      if (targetClub.players.length <= 11 || !hasBenchPlayers) {
        ensureForeignBenchAndFlags(targetClub, resolvedStarters);
      }
    }

    applyForeignEuroMatchFatigueBaseline(targetClub, resolvedStarters);
    return resolvedStarters;
  }
  if (!targetClub.players || targetClub.players.length === 0) {
    const cid = String(targetClub.id || '');
    const isForeignEuroClubFlag = typeof isForeignEuroClub === 'function'
      ? isForeignEuroClub(targetClub)
      : Boolean((targetClub.country && targetClub.country !== 'ENG') || /^[a-z]{2}\d+$/.test(cid));
    const calBase = (isForeignEuroClubFlag && typeof getCalibratedForeignClubPower === 'function')
      ? getCalibratedForeignClubPower(targetClub)
      : (targetClub.basePower || targetClub.ovr || 66);
    // 世界共通 basePower スケールでは実スタメンOVR ≒ basePower + 6 のため、プレースホルダー補完も同水準へ揃える
    const baseP = clamp(Math.round(calBase + 5), 55, 85);
    const positions = ['GK', 'LB', 'CB', 'CB', 'RB', 'DM', 'CM', 'AM', 'LW', 'CF', 'RW'];
    const defaultSquadNumbers = [1, 3, 4, 5, 2, 6, 8, 10, 11, 9, 7];
    const affiliatedEuro = Array.isArray(gameState.euroTransferList)
      ? gameState.euroTransferList.filter(ep => ep && !ep.isRetired && (ep.euroClubId === euroLookupId || ep.clubId === euroLookupId))
      : [];
    // OVRの高い順に先発候補を選べるようソート
    affiliatedEuro.sort((a, b) => {
      const aSt = a.isStarter ? 1 : 0;
      const bSt = b.isStarter ? 1 : 0;
      if (aSt !== bSt) return bSt - aSt;
      const aOvr = typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(a) : 65;
      const bOvr = typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(b) : 65;
      return bOvr - aOvr;
    });
    const usedEuroIds = new Set();
    const usedNames = new Set();
    affiliatedEuro.forEach(ep => {
      if (ep && ep.name) usedNames.add(ep.name);
      if (ep && ep.fullName) usedNames.add(ep.fullName);
    });

    const curW = (typeof gameState !== 'undefined' && typeof gameState.currentWeek === 'number') ? gameState.currentWeek : 0;
    const isForeignClub = Boolean(targetClub.country && targetClub.country !== 'ENG');

    const starterPlayers = positions.map((pos, idx) => {
      const matchEp = affiliatedEuro.find(ep => !usedEuroIds.has(ep.id) && (ep.pos === pos || POS_ROLE_GROUP[ep.pos] === POS_ROLE_GROUP[pos]));
      if (matchEp) {
        usedEuroIds.add(matchEp.id);
        matchEp.isStarter = true;
        matchEp.isBench = false;
        matchEp.slotIndex = idx;
        if (!matchEp.assignedPos) matchEp.assignedPos = pos;
        return matchEp;
      }
      const ident = generateDeterministicAlphabetPlayerIdentity(seedBase, idx, homeNat, usedNames);
      usedNames.add(ident.displayName);
      const offset = ((seedBase + idx * 7) % 7) - 3;
      const age = 21 + ((seedBase + idx * 5) % 11);
      const preferredFoot = (pos === 'LB' || pos === 'LW') ? 'Left' : (((seedBase + idx) % 5 === 0) ? 'Left' : 'Right');
      const phAttrs = typeof generatePositionAttributes === 'function'
        ? generatePositionAttributes(pos, clamp(Math.round(baseP + offset), 45, 88), { spreadScale: 0.4 })
        : { finishing: baseP, dribbling: baseP, passing: baseP, pace: baseP, defending: baseP, stamina: clamp(Math.round(baseP + 2), 60, 88) };
      const phWage = typeof calculatePlayerWage === 'function' ? calculatePlayerWage(pos, phAttrs, age) : Math.max(5, Math.round(baseP * 0.6));
      const newPlayer = {
        id: `${targetClub.id}_p${idx + 1}`,
        name: ident.displayName,
        fullName: ident.fullName,
        nationality: ident.nationality,
        age,
        preferredFoot,
        squadNumber: defaultSquadNumbers[idx] || (idx + 1),
        pos: pos,
        primaryPosition: pos,
        secondaryPositions: [],
        assignedPos: pos,
        attributes: phAttrs,
        wage: phWage,
        salary: phWage * 52,
        contractYears: 2 + ((seedBase + idx) % 3),
        fatigue: 0,
        injuryDays: 0,
        injuryWeeks: 0,
        isRetired: false,
        isStarter: true,
        isBench: false,
        slotIndex: idx,
        appearances: 0,
        ratedAppearances: 0,
        goals: 0,
        assists: 0,
        totalRating: 0,
        careerStats: { appearances: 0, goals: 0, assists: 0 },
        lastMatchRating: 6.7,
        _isMatchPlaceholder: true
      };
      if (isForeignClub && curW > 0 && typeof applyInitialEuropeanDomesticStats === 'function') {
        applyInitialEuropeanDomesticStats(newPlayer, curW);
      }
      return newPlayer;
    });

    targetClub.players = starterPlayers.slice();
    // 先発11名に加えて控え選手（euroTransferListの残り全員＋不足分はベンチ用プレースホルダー）を合流
    ensureForeignBenchAndFlags(targetClub, starterPlayers);
  }
  const generatedStarters = targetClub.players.filter(p => p && p.isStarter).slice(0, 11);
  const finalStarters = generatedStarters.length === 11 ? generatedStarters : targetClub.players.slice(0, 11);
  applyForeignEuroMatchFatigueBaseline(targetClub, finalStarters);
  return finalStarters;
}

/**
 * 90分間の詳細な試合経過タイムライン（ゴール・セーブ・シュート・攻防）を構築
 */
function buildLiveMatchTimeline(matchData, homeScorers, awayScorers) {
  const { homeClub, awayClub, homeShots, awayShots } = matchData;
  const byMinute = {};
  const highlights = [];
  const isEt = Boolean(matchData && matchData.isExtraTime);

  const homeStarters = ensureClubStartersForMatch(homeClub);
  const awayStarters = ensureClubStartersForMatch(awayClub);
  const homeGk = homeStarters.find(p => (p.assignedPos || p.pos) === 'GK') || homeStarters[0];
  const awayGk = awayStarters.find(p => (p.assignedPos || p.pos) === 'GK') || awayStarters[0];

  const getFreeMinute = (rawMin, periodPref = null) => {
    let minBound = 2;
    let maxBound = isEt ? 119 : 89;
    if (periodPref === true || periodPref === 'FH') {
      minBound = 2; maxBound = 44;
    } else if (periodPref === false || periodPref === 'SH') {
      minBound = 46; maxBound = 89;
    } else if (periodPref === 'ET1') {
      minBound = 91; maxBound = 104;
    } else if (periodPref === 'ET2') {
      minBound = 106; maxBound = 119;
    }
    let m = clamp(rawMin, minBound, maxBound);
    if (m === 45) m = 44;
    if (m === 90) m = 89;
    if (m === 105) m = 104;
    let offset = 0;
    const span = maxBound - minBound + 1;
    while (offset < span) {
      const cand1 = m + offset;
      if (cand1 <= maxBound && cand1 !== 45 && cand1 !== 90 && cand1 !== 105 && !byMinute[cand1]) return cand1;
      const cand2 = m - offset;
      if (cand2 >= minBound && cand2 !== 45 && cand2 !== 90 && cand2 !== 105 && !byMinute[cand2]) return cand2;
      offset++;
    }
    return m;
  };

  const fmtNum = (p) => (p && p.squadNumber ? `#${p.squadNumber} ` : '');
  const { compKey, compLabel } = resolveMatchCompetitionMeta(matchData);
  const statsBucket = (typeof gameState !== 'undefined' && gameState && gameState.competitionStats && compKey)
    ? gameState.competitionStats[compKey]
    : null;

  const getPlayerKey = (p) => (p && p.id) ? String(p.id) : ((p && p.name) ? `name:${p.name}` : '');
  const matchTotalByPlayer = {};
  [...(homeScorers || []), ...(awayScorers || [])].forEach(g => {
    const pid = getPlayerKey(g && g.scorer);
    if (!pid) return;
    matchTotalByPlayer[pid] = (matchTotalByPlayer[pid] || 0) + 1;
  });
  const preMatchByPlayer = {};
  Object.keys(matchTotalByPlayer).forEach(pid => {
    const entry = statsBucket && statsBucket[pid];
    const postGoals = Math.max(matchTotalByPlayer[pid], (entry && typeof entry.goals === 'number') ? entry.goals : 0);
    preMatchByPlayer[pid] = Math.max(0, postGoals - matchTotalByPlayer[pid]);
  });

  // 1. ゴールイベントを配置
  const resolvePeriodPrefForGoal = (g) => {
    if (g && (g.isExtraTime || g.minute > 90)) {
      return g.minute <= 105 ? 'ET1' : 'ET2';
    }
    return g.minute <= 45 ? 'FH' : 'SH';
  };
  const goalEventsList = [];
  (homeScorers || []).forEach(g => {
    const periodPref = resolvePeriodPrefForGoal(g);
    const min = getFreeMinute(g.minute, periodPref);
    g.minute = min;
    const assistText = g.assister ? ` (アシスト: ${fmtNum(g.assister)}${g.assister.name})` : '';
    const goalPhrase = g.goalPhrase || 'ネットを揺らす！';
    const goalTagText = g.goalTag ? ` [${g.goalTag}]` : '';
    const ev = {
      minute: min,
      type: 'goal',
      side: 'home',
      club: homeClub,
      actor: g.scorer,
      assister: g.assister || null,
      goalType: g.goalType || 'openPlay',
      compKey,
      compLabel,
      text: `GOAL!! ${homeClub.name} ${fmtNum(g.scorer)}${g.scorer.name} ${goalPhrase}${goalTagText}${assistText}`
    };
    byMinute[min] = ev;
    highlights.push(ev);
    goalEventsList.push(ev);
  });

  (awayScorers || []).forEach(g => {
    const periodPref = resolvePeriodPrefForGoal(g);
    const min = getFreeMinute(g.minute, periodPref);
    g.minute = min;
    const assistText = g.assister ? ` (アシスト: ${fmtNum(g.assister)}${g.assister.name})` : '';
    const goalPhrase = g.goalPhrase || 'ゴールを決めた！';
    const goalTagText = g.goalTag ? ` [${g.goalTag}]` : '';
    const ev = {
      minute: min,
      type: 'goal',
      side: 'away',
      club: awayClub,
      actor: g.scorer,
      assister: g.assister || null,
      goalType: g.goalType || 'openPlay',
      compKey,
      compLabel,
      text: `GOAL!! ${awayClub.name} ${fmtNum(g.scorer)}${g.scorer.name} ${goalPhrase}${goalTagText}${assistText}`
    };
    byMinute[min] = ev;
    highlights.push(ev);
    goalEventsList.push(ev);
  });

  // 時系列順にスコア推移・大会通算ゴール数・ドラマ文脈を算出
  goalEventsList.sort((a, b) => a.minute - b.minute);
  let simHome = 0;
  let simAway = 0;
  let homeHadTrailed = false;
  let awayHadTrailed = false;
  const matchGoalSoFar = {};
  const isFinalMatch = isTournamentFinalMatch(matchData);
  const specialCtx = (matchData && matchData.specialContext) ? matchData.specialContext : null;

  goalEventsList.forEach(ev => {
    const prevHome = simHome;
    const prevAway = simAway;
    const isHomeGoal = ev.side === 'home';
    const afterHome = isHomeGoal ? prevHome + 1 : prevHome;
    const afterAway = isHomeGoal ? prevAway : prevAway + 1;
    const prevDiff = isHomeGoal ? (prevHome - prevAway) : (prevAway - prevHome);
    const afterDiff = isHomeGoal ? (afterHome - afterAway) : (afterAway - afterHome);
    const scorerHadTrailed = isHomeGoal ? homeHadTrailed : awayHadTrailed;

    if (afterHome < afterAway) homeHadTrailed = true;
    if (afterAway < afterHome) awayHadTrailed = true;
    simHome = afterHome;
    simAway = afterAway;

    const pid = getPlayerKey(ev.actor);
    if (pid) {
      matchGoalSoFar[pid] = (matchGoalSoFar[pid] || 0) + 1;
    }
    const matchOrdinal = pid ? matchGoalSoFar[pid] : 1;
    const preGoals = pid ? (preMatchByPlayer[pid] || 0) : 0;
    const compGoalNumber = preGoals + matchOrdinal;

    let dramaTag = '';
    let dramaSub = '';
    let isDramaticFullscreen = false;
    const isScoringPlayerClub = Boolean(ev.club && ev.club.isPlayer);

    if (matchOrdinal >= 3) {
      dramaTag = 'HAT-TRICK';
      dramaSub = 'ハットトリック達成';
      isDramaticFullscreen = true;
    } else if (ev.minute > 90 && prevDiff <= 0 && afterDiff > 0) {
      dramaTag = 'ET WINNER';
      dramaSub = '延長戦の勝ち越し弾';
      isDramaticFullscreen = true;
    } else if (ev.minute > 90 && afterHome === afterAway) {
      dramaTag = 'ET EQUALIZER';
      dramaSub = '延長戦の劇的同点弾';
      isDramaticFullscreen = true;
    } else if (ev.minute > 90) {
      dramaTag = 'ET GOAL';
      dramaSub = '延長戦ゴール';
      isDramaticFullscreen = true;
    } else if (ev.minute >= 80 && prevDiff <= 0 && afterDiff > 0) {
      dramaTag = 'LATE WINNER';
      dramaSub = '終盤の勝ち越し弾';
      isDramaticFullscreen = true;
    } else if (ev.minute >= 80 && afterHome === afterAway) {
      dramaTag = 'LATE EQUALIZER';
      dramaSub = '終盤の劇的同点弾';
      isDramaticFullscreen = true;
    } else if (scorerHadTrailed && prevDiff === 0 && afterDiff > 0) {
      dramaTag = 'COMEBACK GOAL';
      dramaSub = '逆転ゴール';
      isDramaticFullscreen = true;
    } else if (isFinalMatch) {
      dramaTag = 'FINAL GOAL';
      dramaSub = '決勝戦ゴール';
      isDramaticFullscreen = true;
    } else if (specialCtx && (isScoringPlayerClub || afterDiff >= 0)) {
      dramaTag = specialCtx.kind === 'derby' ? 'DERBY GOAL' : 'BIG MATCH GOAL';
      dramaSub = specialCtx.label || '大一番のゴール';
      isDramaticFullscreen = true;
    } else if (matchOrdinal === 2) {
      dramaTag = 'BRACE';
      dramaSub = '本日2点目';
    } else if (afterHome === afterAway) {
      dramaTag = 'EQUALIZER';
      dramaSub = '同点ゴール';
    } else if (prevHome === prevAway && prevHome > 0) {
      dramaTag = 'GO-AHEAD GOAL';
      dramaSub = '勝ち越しゴール';
    } else if (prevHome === 0 && prevAway === 0) {
      dramaTag = 'OPENING GOAL';
      dramaSub = '先制ゴール';
    }

    ev.prevHomeScore = prevHome;
    ev.prevAwayScore = prevAway;
    ev.afterHomeScore = afterHome;
    ev.afterAwayScore = afterAway;
    ev.matchGoalOrdinal = matchOrdinal;
    ev.compGoalNumber = compGoalNumber;
    ev.dramaTag = dramaTag;
    ev.dramaSub = dramaSub;
    ev.isDramaticFullscreen = isDramaticFullscreen;
    ev.text = `${ev.text}（${compLabel} 今季${compGoalNumber}点目）`;
  });

  // 2. 決定機・セーブ・シュートイベントを前後半にバランス良く配置
  const pickAttacker = (starters) => {
    const attackers = starters.filter(p => (p.assignedPos || p.pos) !== 'GK');
    return attackers[randInt(0, Math.max(0, attackers.length - 1))] || starters[0];
  };

  const extraHomeShots = Math.max(2, Math.min(5, (homeShots || 6) - homeScorers.length));
  const extraAwayShots = Math.max(2, Math.min(5, (awayShots || 6) - awayScorers.length));
  const subHighlights = [];

  for (let i = 0; i < extraHomeShots; i++) {
    const isFH = i % 2 === 0;
    const rawMin = isFH ? randInt(4, 42) : randInt(48, 87);
    const min = getFreeMinute(rawMin, isFH);
    const shooter = pickAttacker(homeStarters);
    const isSave = i % 2 === 0;
    const ev = {
      minute: min,
      type: isSave ? 'save' : 'shot',
      side: 'home',
      club: homeClub,
      actor: shooter,
      keeper: awayGk,
      text: isSave
        ? `SUPER SAVE! ${homeClub.name} ${fmtNum(shooter)}${shooter.name} の鋭いシュートをGK ${awayGk.name} が好セーブ！`
        : `惜しい！ ${homeClub.name} ${fmtNum(shooter)}${shooter.name} のミドルシュートはわずかに枠の外！`
    };
    byMinute[min] = ev;
    if (isSave) subHighlights.push(ev);
  }

  for (let i = 0; i < extraAwayShots; i++) {
    const isFH = i % 2 === 1;
    const rawMin = isFH ? randInt(5, 43) : randInt(49, 88);
    const min = getFreeMinute(rawMin, isFH);
    const shooter = pickAttacker(awayStarters);
    const isSave = i % 2 === 0;
    const ev = {
      minute: min,
      type: isSave ? 'save' : 'shot',
      side: 'away',
      club: awayClub,
      actor: shooter,
      keeper: homeGk,
      text: isSave
        ? `ナイスセーブ！ ${awayClub.name} ${fmtNum(shooter)}${shooter.name} の決定機をGK ${fmtNum(homeGk)}${homeGk.name} が阻止！`
        : `${awayClub.name} ${fmtNum(shooter)}${shooter.name} がペナルティエリア内から狙うも枠を捉えきれず！`
    };
    byMinute[min] = ev;
    if (isSave) subHighlights.push(ev);
  }

  if (isEt) {
    // 延長戦（91'〜120'）用の決定機・シュート配置
    for (let i = 0; i < 3; i++) {
      const side = i % 2 === 0 ? 'home' : 'away';
      const period = i === 0 ? 'ET1' : 'ET2';
      const min = getFreeMinute(period === 'ET1' ? randInt(93, 103) : randInt(108, 118), period);
      const atkClub = side === 'home' ? homeClub : awayClub;
      const shooter = pickAttacker(side === 'home' ? homeStarters : awayStarters);
      const keeper = side === 'home' ? awayGk : homeGk;
      const isSave = i !== 1;
      const ev = {
        minute: min,
        type: isSave ? 'save' : 'shot',
        side,
        club: atkClub,
        actor: shooter,
        keeper,
        text: isSave
          ? `延長戦の攻防！ ${atkClub.name} ${fmtNum(shooter)}${shooter.name} の決定機をGK ${fmtNum(keeper)}${keeper.name} がビッグセーブ！`
          : `延長戦、${atkClub.name} ${fmtNum(shooter)}${shooter.name} が渾身のミドルシュートを放つも枠外！`
      };
      byMinute[min] = ev;
      if (isSave) subHighlights.push(ev);
    }
  }

  // 2.5 退場（レッドカード）および自動選手交代イベントをタイムラインへ配置
  const redEvs = Array.isArray(matchData.redCardEvents) ? matchData.redCardEvents : [];
  redEvs.forEach(rc => {
    if (!rc || !rc.player) return;
    const min = getFreeMinute(rc.minute || 55, (rc.minute || 55) <= 45);
    const isHome = rc.clubId === homeClub.id;
    const cName = isHome ? homeClub.name : awayClub.name;
    const ev = {
      minute: min,
      type: 'red',
      side: isHome ? 'home' : 'away',
      club: isHome ? homeClub : awayClub,
      actor: rc.player,
      text: `RED CARD!! ${cName} ${fmtNum(rc.player)}${rc.player.name} が一発退場！残りを10人で戦う厳しい展開！`
    };
    byMinute[min] = ev;
    highlights.push(ev);
  });

  const allSubs = [
    ...(Array.isArray(matchData.homeSubEvents) ? matchData.homeSubEvents.map(s => ({ ...s, side: 'home', club: homeClub })) : []),
    ...(Array.isArray(matchData.awaySubEvents) ? matchData.awaySubEvents.map(s => ({ ...s, side: 'away', club: awayClub })) : [])
  ];
  allSubs.forEach(sub => {
    if (!sub || !sub.inPlayer || !sub.outPlayer) return;
    const min = getFreeMinute(sub.minute || 68, false);
    const ev = {
      minute: min,
      type: 'sub',
      side: sub.side,
      club: sub.club,
      actor: sub.inPlayer,
      outPlayer: sub.outPlayer,
      inPlayer: sub.inPlayer,
      text: `選手交代（${sub.club.name}）OUT ${fmtNum(sub.outPlayer)}${sub.outPlayer.name} → IN ${fmtNum(sub.inPlayer)}${sub.inPlayer.name}`
    };
    byMinute[min] = ev;
  });

  // ゴールを最優先しつつ最大4件のハイライトを時系列順に構成
  for (const sh of subHighlights) {
    if (highlights.length >= 4) break;
    highlights.push(sh);
  }
  highlights.sort((a, b) => a.minute - b.minute);
  return { byMinute, highlights };
}

/**
 * 2Dサッカーコート上の22名の選手ピン初期配置を計算・生成
 */
function setupMatch2DPitchTokens(homeClub, awayClub) {
  const tokensLayer = document.getElementById('match-pitch-tokens');
  const svgEl = document.getElementById('match-pitch-svg');
  if (!tokensLayer) return;
  tokensLayer.innerHTML = '';
  if (svgEl) svgEl.innerHTML = '';

  const hDef = getClubFormationDef(homeClub);
  const aDef = getClubFormationDef(awayClub);
  const homeStarters = ensureClubStartersForMatch(homeClub);
  const awayStarters = ensureClubStartersForMatch(awayClub);

  matchLiveState.homeBaseTokens = [];
  matchLiveState.awayBaseTokens = [];

  const selectedKitOpts = (matchLiveState.matchData && matchLiveState.matchData.selectedKitTypes) || null;
  const kits = matchLiveState.matchKits || (typeof resolveMatchKits === 'function'
    ? resolveMatchKits(homeClub, awayClub, selectedKitOpts)
    : {
        home: { primary: '#2ecc71', secondary: '#ffffff', text: '#0b1a10' },
        away: { primary: '#e74c3c', secondary: '#ffffff', text: '#ffffff' },
        homeGk: { primary: '#f1c40f', secondary: '#111827', text: '#111827' },
        awayGk: { primary: '#00d2d3', secondary: '#111827', text: '#111827' }
      });

  const applyBoxKitTint = (boxEl, kitObj) => {
    if (!boxEl || !kitObj) return;
    const rgb = typeof parseHexToRgb === 'function'
      ? parseHexToRgb(kitObj.primary)
      : { r: 46, g: 204, b: 113 };
    const lum = 0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b;
    const borderRgb = (lum < 35 && typeof parseHexToRgb === 'function' && kitObj.secondary)
      ? parseHexToRgb(kitObj.secondary)
      : rgb;
    boxEl.style.setProperty('--team-tint-bg', `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.22)`);
    boxEl.style.setProperty('--team-tint-border', `rgba(${borderRgb.r}, ${borderRgb.g}, ${borderRgb.b}, 0.55)`);
    boxEl.style.setProperty('--team-tint-glow', `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.18)`);
    boxEl.style.setProperty('--sb-kit-color', kitObj.primary || '#2ecc71');
    boxEl.style.setProperty('--sb-kit-sub', kitObj.secondary || '#ffffff');
  };
  applyBoxKitTint(document.getElementById('match-live-home-box'), kits.home);
  applyBoxKitTint(document.getElementById('match-live-away-box'), kits.away);

  // ホーム（左コート ➔ 右へ攻める）
  const isHomePlayer = Boolean(homeClub.isPlayer);
  const isAwayPlayer = Boolean(awayClub.isPlayer);
  hDef.slots.forEach((slot, idx) => {
    const p = homeStarters[idx];
    const isGk = slot.pos === 'GK';
    const baseX = isGk ? 6 : clamp(10 + ((90 - slot.y) / 75) * 36, 12, 46);
    const baseY = clamp(slot.x, 12, 88);
    const el = document.createElement('div');
    el.className = `pitch-2d-token home-token ${isHomePlayer ? 'token-player' : 'token-opponent'} ${isGk ? 'is-gk' : ''}`;
    el.style.left = `${baseX}%`;
    el.style.top = `${baseY}%`;
    const tkKit = isGk ? kits.homeGk : kits.home;
    el.style.setProperty('--kit-bg', tkKit.primary);
    el.style.setProperty('--kit-border', tkKit.secondary);
    el.style.setProperty('--kit-text', tkKit.text);
    el.textContent = p ? (p.squadNumber || idx + 1) : idx + 1;
    tokensLayer.appendChild(el);
    matchLiveState.homeBaseTokens.push({ el, player: p, pos: slot.pos, isGk, baseX, baseY, curX: baseX, curY: baseY, isPlayer: isHomePlayer });
  });

  // アウェイ（右コート ➔ 左へ攻める）
  aDef.slots.forEach((slot, idx) => {
    const p = awayStarters[idx];
    const isGk = slot.pos === 'GK';
    const baseX = isGk ? 94 : clamp(90 - ((90 - slot.y) / 75) * 36, 54, 88);
    const baseY = clamp(100 - slot.x, 12, 88);
    const el = document.createElement('div');
    el.className = `pitch-2d-token away-token ${isAwayPlayer ? 'token-player' : 'token-opponent'} ${isGk ? 'is-gk' : ''}`;
    el.style.left = `${baseX}%`;
    el.style.top = `${baseY}%`;
    const tkKit = isGk ? kits.awayGk : kits.away;
    el.style.setProperty('--kit-bg', tkKit.primary);
    el.style.setProperty('--kit-border', tkKit.secondary);
    el.style.setProperty('--kit-text', tkKit.text);
    el.textContent = p ? (p.squadNumber || idx + 1) : idx + 1;
    tokensLayer.appendChild(el);
    matchLiveState.awayBaseTokens.push({ el, player: p, pos: slot.pos, isGk, baseX, baseY, curX: baseX, curY: baseY, isPlayer: isAwayPlayer });
  });

  const ballEl = document.getElementById('match-pitch-ball');
  if (ballEl) {
    ballEl.style.left = '50%';
    ballEl.style.top = '50%';
  }
  matchLiveState.possessionSide = 'home';
  matchLiveState.possessionRemain = randInt(3, 5);
  matchLiveState.attackPhase = 'buildup';
  matchLiveState.attackFlank = Math.random() < 0.5 ? 'top' : 'bottom';
  matchLiveState.phaseStepsLeft = randInt(3, 5);
  matchLiveState.lastBallHolderId = null;
  matchLiveState.lastBallX = 50;
  matchLiveState.lastBallY = 50;
  matchLiveState.lastShiftX = 0;
  matchLiveState.ballHoldStepsLeft = 0;
  matchLiveState.pendingSetPiece = null;
  matchLiveState.matchKits = kits;
}

/**
 * 後半・延長後半で左右コートを入れ替えるかどうか判定
 */
function isMatchSidesSwapped() {
  return matchLiveState.status === 'SECOND_HALF' || matchLiveState.status === 'EXTRA_SECOND_HALF';
}

function toRenderedPitchCoord(x, y) {
  if (isMatchSidesSwapped()) {
    return { x: 100 - x, y: 100 - y };
  }
  return { x, y };
}

/* ==========================================================================
   ハイライト台本生成 ＆ 純粋再生評価器（Hybrid Scripted Highlight Engine）
   ========================================================================== */

/**
 * 決定論的な疑似乱数（台本生成内の自然なばらつき用・再現可能）
 */
/**
 * 顔アバター（avatar.js）から3D選手コマ用の肌色・髪色・スキンヘッド有無を取得
 */
function resolvePlayer3dAppearance(player) {
  let skinColor = '#d29462';
  let hairColor = '#1a1a1a';
  let hairStyle = 'short';
  let facialHair = 'none';
  let accessories = 'none';
  let browStyle = 'normal';
  let isBald = false;
  let bootColor = '#111827';
  let sleeveStyle = 'short';
  let innerShorts = false;
  let wristTape = 'none';
  let wristTapeColor = '#f8fafc';
  let headband = false;
  let headbandColor = '#1e293b';
  let heightScale = 1.0;
  if (player) {
    const ad = (typeof ensurePlayerAvatarData === 'function')
      ? ensurePlayerAvatarData(player)
      : (player.avatarData || null);
    if (ad) {
      if (typeof findSkinPalette === 'function' && ad.skinColor) {
        const sp = findSkinPalette(ad.skinColor);
        if (sp && sp.base) skinColor = sp.base;
      }
      if (typeof findHairPalette === 'function' && ad.hairColor) {
        const hp = findHairPalette(ad.hairColor);
        if (hp && hp.base) hairColor = hp.base;
      }
      if (ad.hairStyle) hairStyle = String(ad.hairStyle);
      if (ad.facialHair) facialHair = String(ad.facialHair);
      if (ad.accessories) accessories = String(ad.accessories);
      if (ad.browStyle) browStyle = String(ad.browStyle);
      if (hairStyle === 'bald') {
        isBald = true;
      }
    }
    const seedStr = String(player.id || player.name || player.squadNumber || 'p');
    let h = 2166136261;
    for (let i = 0; i < seedStr.length; i++) {
      h ^= seedStr.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const hu = h >>> 0;
    const bootPalette = ['#111827', '#111827', '#f8fafc', '#ef4444', '#2563eb', '#eab308', '#10b981', '#f97316', '#ec4899'];
    bootColor = bootPalette[hu % bootPalette.length];
    const pos = String(player.pos || '').toUpperCase();
    const sleeveRoll = (hu >>> 16) % 100;
    if (pos === 'GK') {
      sleeveStyle = sleeveRoll < 65 ? 'long' : (sleeveRoll < 85 ? 'inner' : 'short');
      innerShorts = ((hu >>> 24) % 100) < 45;
    } else {
      sleeveStyle = sleeveRoll < 55 ? 'short' : (sleeveRoll < 82 ? 'inner' : 'long');
      innerShorts = ((hu >>> 24) % 100) < 32;
    }
    // 2次ハッシュで手首テーピング＆スポーツヘアバンドを決定論的に割り当て（俯瞰カメラでの個性強化）
    const h2 = Math.imul(hu ^ 0x9e3779b9, 2246822519) >>> 0;
    const tapeRoll = h2 % 100;
    if (pos !== 'GK') {
      if (tapeRoll < 14) wristTape = 'right';
      else if (tapeRoll < 26) wristTape = 'left';
      else if (tapeRoll < 38) wristTape = 'both';
    }
    const tapeColRoll = (h2 >>> 8) % 100;
    wristTapeColor = tapeColRoll < 66 ? '#f8fafc' : (tapeColRoll < 84 ? '#111827' : 'team');

    const canBand = !isBald && hairStyle !== 'buzz' && hairStyle !== 'afro' && hairStyle !== 'mohawk';
    const bandRoll = (h2 >>> 16) % 100;
    const bandRate = (hairStyle === 'long' || hairStyle === 'ponytail' || hairStyle === 'centerpart' || hairStyle === 'perm') ? 28 : 14;
    headband = (accessories === 'band') || (canBand && bandRoll < bandRate);
    // 髪色とコントラストが出るバンド色を選定（黒髪・茶髪には白やチームカラーを優先して遠目でも映えるように）
    const hcLower = String(hairColor || '#1a1a1a').toLowerCase();
    const isDarkHair = hcLower.startsWith('#0') || hcLower.startsWith('#1') || hcLower.startsWith('#2') || hcLower.startsWith('#3') || hcLower.startsWith('#4') || hcLower.startsWith('#5');
    const hbColRoll = (h2 >>> 24) % 100;
    if (isDarkHair) {
      headbandColor = hbColRoll < 48 ? '#f8fafc' : (hbColRoll < 80 ? 'team' : '#1e293b');
    } else {
      headbandColor = hbColRoll < 48 ? '#1e293b' : (hbColRoll < 80 ? 'team' : '#f8fafc');
    }

    const posBias = (pos === 'GK' || pos === 'CB') ? 0.032 : (pos === 'CF' || pos === 'ST' || pos === 'DM' ? 0.014 : ((pos === 'LW' || pos === 'RW' || pos === 'AM' || pos === 'LM' || pos === 'RM') ? -0.018 : 0));
    const jitter = (((hu >>> 8) % 100) / 100 - 0.5) * 0.055;
    heightScale = Math.max(0.94, Math.min(1.06, Number((1.0 + posBias + jitter).toFixed(3))));
  }
  return { skinColor, hairColor, hairStyle, facialHair, accessories, browStyle, bootColor, sleeveStyle, innerShorts, wristTape, wristTapeColor, headband, headbandColor, heightScale, isBald };
}

/**
 * トロフィーリフト3D演出用の実メンバー11人＆クラブユニフォーム情報を組み立てる
 */
function buildTrophyLiftPayload(club) {
  if (!club) return {};
  const kitSpec = (typeof resolveClubKit === 'function')
    ? resolveClubKit(club)
    : { home: { primary: club.primaryColor || '#2ecc71', secondary: club.secondaryColor || '#f8fafc', pattern: 'solid' } };
  const h = (kitSpec && kitSpec.home) || {};
  const homeKit = {
    primary: h.primary || club.primaryColor || '#2ecc71',
    secondary: h.secondary || club.secondaryColor || '#f8fafc',
    accent: h.accent || h.secondary || club.secondaryColor || '#f8fafc',
    pattern: h.pattern || 'solid',
    sleeve: h.sleeve || null,
    collar: h.collar || null
  };
  const gkCandidates = [
    { primary: '#f1c40f', secondary: '#111827' },
    { primary: '#00d2d3', secondary: '#111827' },
    { primary: '#ff6b35', secondary: '#ffffff' },
    { primary: '#a855f7', secondary: '#ffffff' },
    { primary: '#10b981', secondary: '#ffffff' }
  ];
  const homeGk = (typeof isKitColorClash === 'function'
    ? gkCandidates.find(c => !isKitColorClash(c.primary, homeKit.primary))
    : gkCandidates[0]) || gkCandidates[0];

  const starters = (typeof ensureClubStartersForMatch === 'function')
    ? ensureClubStartersForMatch(club).slice(0, 11)
    : (Array.isArray(club.players) ? club.players.slice(0, 11) : []);
  const fDef = (typeof getClubFormationDef === 'function') ? getClubFormationDef(club) : null;
  const slots = (fDef && Array.isArray(fDef.slots)) ? fDef.slots : [];
  const captainId = (club.roles && club.roles.captainId) ? club.roles.captainId : null;

  const trophyPlayers = starters.map((p, idx) => {
    const app = resolvePlayer3dAppearance(p);
    const slotPos = slots[idx] && slots[idx].pos;
    const isGk = slotPos === 'GK' || Boolean(p && p.pos === 'GK');
    return {
      id: p && p.id,
      number: (p && p.squadNumber != null) ? p.squadNumber : (idx + 1),
      isGk,
      isCaptain: Boolean(captainId && p && p.id === captainId),
      skinColor: app.skinColor,
      hairColor: app.hairColor,
      hairStyle: app.hairStyle,
      facialHair: app.facialHair,
      accessories: app.accessories,
      browStyle: app.browStyle,
      bootColor: app.bootColor,
      sleeveStyle: app.sleeveStyle,
      innerShorts: Boolean(app.innerShorts),
      wristTape: app.wristTape,
      wristTapeColor: app.wristTapeColor,
      headband: Boolean(app.headband),
      headbandColor: app.headbandColor,
      heightScale: app.heightScale,
      isBald: Boolean(app.isBald)
    };
  });

  if (trophyPlayers.length > 0 && !trophyPlayers.some(p => p.isCaptain)) {
    const firstFieldIdx = trophyPlayers.findIndex(p => !p.isGk);
    trophyPlayers[firstFieldIdx >= 0 ? firstFieldIdx : 0].isCaptain = true;
  }

  return {
    kits: { home: homeKit, homeGk },
    trophyPlayers
  };
}

function _hlSeededRng(seedNum) {
  let s = Math.abs(Math.floor(seedNum || 1)) % 2147483647;
  if (s <= 0) s = 1337;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * 1つの決定機・ゴールイベントから「連続したボール物理区間＋関与選手キーフレーム＋演出キュー」の台本を生成する。
 * すべての座標は論理ピッチ座標 (0..100, ホーム攻撃方向 = +X) で記述し、描画時に左右反転を適用する。
 */
function buildHighlightScript(ev, ctx = {}) {
  const homeTokens = Array.isArray(ctx.homeTokens) ? ctx.homeTokens : (matchLiveState.homeBaseTokens || []);
  const awayTokens = Array.isArray(ctx.awayTokens) ? ctx.awayTokens : (matchLiveState.awayBaseTokens || []);
  const homeClub = ctx.homeClub || (matchLiveState.matchData && matchLiveState.matchData.homeClub) || null;
  const awayClub = ctx.awayClub || (matchLiveState.matchData && matchLiveState.matchData.awayClub) || null;

  const isHome = (ev && ev.side) !== 'away';
  const atkSide = isHome ? 'home' : 'away';
  const defSide = isHome ? 'away' : 'home';
  const atkTokens = isHome ? homeTokens : awayTokens;
  const defTokens = isHome ? awayTokens : homeTokens;
  const atkClub = isHome ? homeClub : awayClub;

  const minute = Number(ev && ev.minute) || 45;
  const outcome = (ev && ev.type === 'goal') ? 'goal' : ((ev && ev.type === 'save') ? 'save' : 'shot');
  const rng = _hlSeededRng(minute * 997 + (isHome ? 31 : 73) + (outcome === 'goal' ? 17 : 5));
  const rf = (lo, hi) => lo + rng() * (hi - lo);

  // 座標変換ヘルパー：攻撃側基準 (depth: 0=自陣ゴール..100=相手ゴール, lat: 0..100) -> 論理ピッチ (0..100)
  const toPitch = (depth, lat) => ({
    x: isHome ? depth : (100 - depth),
    y: isHome ? lat : (100 - lat)
  });

  // パターン決定（イベントの goalType を最優先、なければ攻撃側戦術スタイルを反映）
  let pattern = (ev && ev.goalType) || '';
  if (!pattern) {
    const tac = String((atkClub && atkClub.tactic) || 'balanced').toLowerCase();
    const r = rng();
    if (tac.includes('counter')) {
      pattern = r < 0.48 ? 'counter' : (r < 0.72 ? 'wing_cross' : 'openPlay');
    } else if (tac.includes('wing') || tac.includes('side')) {
      pattern = r < 0.50 ? 'wing_cross' : (r < 0.72 ? 'corner' : 'openPlay');
    } else if (tac.includes('possession') || tac.includes('tiki')) {
      pattern = r < 0.62 ? 'openPlay' : (r < 0.84 ? 'wing_cross' : 'longShot');
    } else {
      pattern = r < 0.36 ? 'openPlay' : (r < 0.62 ? 'wing_cross' : (r < 0.80 ? 'counter' : 'longShot'));
    }
  }
  if (pattern === 'crossHeader') pattern = 'wing_cross';

  // 選手スロット抽出（退場者除外）
  const activeAtk = atkTokens.map((t, i) => ({ tok: t, idx: i, role: getPitchTokenRole(t) })).filter(x => x.tok && !x.tok.sentOff);
  const activeDef = defTokens.map((t, i) => ({ tok: t, idx: i, role: getPitchTokenRole(t) })).filter(x => x.tok && !x.tok.sentOff);

  const findSlotByPlayer = (list, playerObj) => {
    if (!playerObj) return null;
    return list.find(x => x.tok.player && x.tok.player.id === playerObj.id) || null;
  };
  const pickByRoles = (list, roles, excludeIdxSet) => {
    for (const r of roles) {
      const cand = list.find(x => !x.tok.isGk && x.role === r && !excludeIdxSet.has(x.idx));
      if (cand) return cand;
    }
    return list.find(x => !x.tok.isGk && !excludeIdxSet.has(x.idx)) || list[0] || null;
  };

  const usedAtk = new Set();
  let shooter = findSlotByPlayer(activeAtk, ev && ev.actor)
    || pickByRoles(activeAtk, ['CF', 'WG', 'AM', 'CM'], usedAtk);
  if (shooter) usedAtk.add(shooter.idx);

  let assister = findSlotByPlayer(activeAtk, ev && ev.assister);
  if (!assister || usedAtk.has(assister.idx)) {
    const preferRoles = (pattern === 'wing_cross' || pattern === 'corner')
      ? ['WG', 'SB', 'AM', 'CM']
      : ['AM', 'CM', 'WG', 'DM', 'SB'];
    assister = pickByRoles(activeAtk, preferRoles, usedAtk);
  }
  if (assister) usedAtk.add(assister.idx);

  const passer = pickByRoles(activeAtk, ['CM', 'DM', 'AM', 'SB', 'CB'], usedAtk);
  if (passer) usedAtk.add(passer.idx);

  const support1 = pickByRoles(activeAtk, ['WG', 'AM', 'CF', 'CM', 'SB'], usedAtk);
  if (support1) usedAtk.add(support1.idx);

  const usedDef = new Set();
  const oppGk = activeDef.find(x => x.tok.isGk) || activeDef[0] || null;
  if (oppGk) usedDef.add(oppGk.idx);
  const defPress1 = pickByRoles(activeDef, ['CB', 'DM', 'SB', 'CM'], usedDef);
  if (defPress1) usedDef.add(defPress1.idx);
  const defPress2 = pickByRoles(activeDef, ['CB', 'SB', 'DM', 'CM'], usedDef);
  if (defPress2) usedDef.add(defPress2.idx);

  const mdGoal = matchLiveState.matchData;
  const { homeTheme, awayTheme } = (typeof resolveSummaryKitThemes === 'function')
    ? resolveSummaryKitThemes(homeClub, awayClub)
    : { homeTheme: { accentColor: '#2ecc71' }, awayTheme: { accentColor: '#e74c3c' } };
  const goalColor = (isHome ? homeTheme.accentColor : awayTheme.accentColor) || (isHome ? '#2ecc71' : '#e74c3c');
  const shotTrailColor = outcome === 'goal' ? goalColor : (outcome === 'save' ? '#60a5fa' : '#cbd5e1');

  const flankSign = rng() < 0.5 ? -1 : 1; // -1=上サイド, +1=下サイド
  const flankY = flankSign < 0 ? rf(12, 20) : rf(80, 88);
  const oppFlankY = 100 - flankY;

  const trackMap = {}; // key: `${side}_${idx}` -> [{ t, x, y, act }]
  const addKey = (side, slotObj, t, depth, lat, act = 'jog') => {
    if (!slotObj) return;
    const key = `${side}_${slotObj.idx}`;
    if (!trackMap[key]) trackMap[key] = [];
    const p = toPitch(clamp(depth, 3, 97), clamp(lat, 5, 95));
    trackMap[key].push({ t, x: p.x, y: p.y, act });
  };

  const ballSegments = [];
  const cues = [];
  const pushBallSeg = (seg) => {
    const fromP = toPitch(seg.fromDepth, seg.fromLat);
    const toP = toPitch(seg.toDepth, seg.toLat);
    ballSegments.push({
      t0: seg.t0,
      t1: seg.t1,
      type: seg.type,
      from: [fromP.x, fromP.y],
      to: [toP.x, toP.y],
      peakZ: seg.peakZ || 0,
      holder: seg.holder || null,
      passer: seg.passer || null,
      receiver: seg.receiver || null,
      showTrail: Boolean(seg.showTrail),
      trailColor: seg.trailColor || '#ffffff',
      isGoal: Boolean(seg.isGoal),
      isShot: Boolean(seg.isShot),
      startZ: typeof seg.startZ === 'number' ? seg.startZ : 0,
      endZ: typeof seg.endZ === 'number' ? seg.endZ : 0
    });
  };

  // フィニッシュ地点と着弾地点（共通の決着フェーズ）
  let shootDepth = rf(81, 87);
  let shootLat = rf(40, 60);
  let tShotStart = 3.2;
  let shotDur = 0.52;
  let shotPeakZ = 0.42;

  if (pattern === 'penalty') {
    shootDepth = 88;
    shootLat = 50;
    tShotStart = 1.95;
    shotDur = 0.46;
    shotPeakZ = 0.36;

    addKey(atkSide, shooter, 0.0, 83.5, 50, 'idle');
    addKey(atkSide, shooter, 1.20, 83.5, 50, 'idle');
    addKey(atkSide, shooter, tShotStart, 88.0, 50, 'kick');
    addKey(atkSide, assister, 0.0, 74, 38, 'idle');
    addKey(atkSide, support1, 0.0, 74, 62, 'idle');
    addKey(defSide, defPress1, 0.0, 76, 42, 'idle');
    addKey(defSide, defPress2, 0.0, 76, 58, 'idle');

    pushBallSeg({ t0: 0.0, t1: tShotStart, type: 'hold', holder: shooter ? { side: atkSide, idx: shooter.idx } : null, fromDepth: 88, fromLat: 50, toDepth: 88, toLat: 50 });
  } else if (pattern === 'freeKick') {
    shootDepth = rf(72, 76);
    shootLat = rf(36, 64);
    tShotStart = 2.05;
    shotDur = 0.72;
    shotPeakZ = 1.15;

    addKey(atkSide, shooter, 0.0, shootDepth - 4, shootLat - flankSign * 2, 'idle');
    addKey(atkSide, shooter, 1.35, shootDepth - 4, shootLat - flankSign * 2, 'idle');
    addKey(atkSide, shooter, tShotStart, shootDepth, shootLat, 'kick');
    addKey(atkSide, assister, 0.0, 82, 42, 'jog');
    addKey(atkSide, assister, tShotStart, 86, 46, 'sprint');
    addKey(atkSide, support1, 0.0, 82, 58, 'jog');
    addKey(atkSide, support1, tShotStart, 87, 55, 'sprint');
    // 壁を作るDF2人
    addKey(defSide, defPress1, 0.0, shootDepth + 9, shootLat - 2.5, 'idle');
    addKey(defSide, defPress2, 0.0, shootDepth + 9, shootLat + 2.5, 'idle');

    pushBallSeg({ t0: 0.0, t1: tShotStart, type: 'hold', holder: shooter ? { side: atkSide, idx: shooter.idx } : null, fromDepth: shootDepth, fromLat: shootLat, toDepth: shootDepth, toLat: shootLat });
  } else if (pattern === 'corner') {
    const cLat = flankSign < 0 ? 5 : 95;
    shootDepth = rf(87, 91);
    shootLat = rf(43, 57);
    const tCrossStart = 1.45;
    const tCrossEnd = 2.65;
    tShotStart = 2.75;
    shotDur = 0.44;
    shotPeakZ = 0.34;

    addKey(atkSide, assister, 0.0, 96.5, cLat, 'idle');
    addKey(atkSide, assister, tCrossStart, 97.5, cLat, 'kick');
    addKey(atkSide, shooter, 0.0, 80, shootLat - flankSign * 10, 'jog');
    addKey(atkSide, shooter, tCrossStart, 82, shootLat - flankSign * 6, 'sprint');
    addKey(atkSide, shooter, tCrossEnd, shootDepth, shootLat, 'kick');
    addKey(atkSide, support1, 0.0, 84, 50 + flankSign * 12, 'jog');
    addKey(atkSide, support1, tCrossEnd, 89, 50 + flankSign * 8, 'sprint');
    addKey(defSide, defPress1, 0.0, 88, shootLat - 4, 'jog');
    addKey(defSide, defPress1, tCrossEnd, shootDepth + 1.5, shootLat - 2.5, 'sprint');
    addKey(defSide, defPress2, 0.0, 90, 50 + flankSign * 9, 'jog');
    addKey(defSide, defPress2, tCrossEnd, 91, 50 + flankSign * 5, 'jog');

    pushBallSeg({ t0: 0.0, t1: tCrossStart, type: 'hold', holder: assister ? { side: atkSide, idx: assister.idx } : null, fromDepth: 97.5, fromLat: cLat, toDepth: 97.5, toLat: cLat });
    cues.push({ t: tCrossStart, type: 'kick', vol: 0.75 });
    pushBallSeg({
      t0: tCrossStart, t1: tCrossEnd, type: 'lob', peakZ: 2.05,
      passer: assister ? { side: atkSide, idx: assister.idx } : null,
      receiver: shooter ? { side: atkSide, idx: shooter.idx } : null,
      fromDepth: 97.5, fromLat: cLat, toDepth: shootDepth, toLat: shootLat,
      showTrail: true, trailColor: '#f1c40f'
    });
    pushBallSeg({ t0: tCrossEnd, t1: tShotStart, type: 'hold', holder: shooter ? { side: atkSide, idx: shooter.idx } : null, fromDepth: shootDepth, fromLat: shootLat, toDepth: shootDepth, toLat: shootLat });
  } else if (pattern === 'wing_cross') {
    const pStartD = rf(48, 56);
    const pStartL = rf(40, 60);
    const wRecD = rf(64, 72);
    const wCrossD = rf(84, 90);
    shootDepth = rf(85, 90);
    shootLat = rf(42, 58);

    const tP1 = 0.45;
    const tP1End = 1.25;
    const tDribEnd = 2.25;
    const tCrossEnd = 3.25;
    tShotStart = 3.35;
    shotDur = 0.46;
    shotPeakZ = 0.36;

    addKey(atkSide, passer, 0.0, pStartD, pStartL, 'jog');
    addKey(atkSide, passer, tP1, pStartD + 3, pStartL, 'kick');
    addKey(atkSide, passer, tCrossEnd, pStartD + 12, pStartL, 'jog');

    addKey(atkSide, assister, 0.0, wRecD - 6, flankY, 'jog');
    addKey(atkSide, assister, tP1End, wRecD, flankY, 'sprint');
    addKey(atkSide, assister, tDribEnd, wCrossD, flankY, 'kick');

    addKey(atkSide, shooter, 0.0, 66, 50 - flankSign * 8, 'jog');
    addKey(atkSide, shooter, tDribEnd, 78, shootLat - flankSign * 5, 'sprint');
    addKey(atkSide, shooter, tCrossEnd, shootDepth, shootLat, 'kick');

    addKey(atkSide, support1, 0.0, 62, oppFlankY, 'jog');
    addKey(atkSide, support1, tCrossEnd, 82, 50 - flankSign * 14, 'sprint');

    addKey(defSide, defPress1, 0.0, wRecD + 5, flankY - flankSign * 5, 'jog');
    addKey(defSide, defPress1, tDribEnd, wCrossD + 2, flankY - flankSign * 4, 'sprint');
    addKey(defSide, defPress2, 0.0, 74, 50, 'jog');
    addKey(defSide, defPress2, tCrossEnd, shootDepth + 3, shootLat + 2, 'sprint');

    pushBallSeg({ t0: 0.0, t1: tP1, type: 'hold', holder: passer ? { side: atkSide, idx: passer.idx } : null, fromDepth: pStartD + 3, fromLat: pStartL, toDepth: pStartD + 3, toLat: pStartL });
    cues.push({ t: tP1, type: 'kick', vol: 0.55 });
    pushBallSeg({
      t0: tP1, t1: tP1End, type: 'ground_pass',
      passer: passer ? { side: atkSide, idx: passer.idx } : null,
      receiver: assister ? { side: atkSide, idx: assister.idx } : null,
      fromDepth: pStartD + 3, fromLat: pStartL, toDepth: wRecD, toLat: flankY,
      showTrail: true, trailColor: '#ffffff'
    });
    pushBallSeg({
      t0: tP1End, t1: tDribEnd, type: 'dribble',
      holder: assister ? { side: atkSide, idx: assister.idx } : null,
      fromDepth: wRecD, fromLat: flankY, toDepth: wCrossD, toLat: flankY
    });
    cues.push({ t: tDribEnd, type: 'kick', vol: 0.72 });
    pushBallSeg({
      t0: tDribEnd, t1: tCrossEnd, type: 'lob', peakZ: 1.75,
      passer: assister ? { side: atkSide, idx: assister.idx } : null,
      receiver: shooter ? { side: atkSide, idx: shooter.idx } : null,
      fromDepth: wCrossD, fromLat: flankY, toDepth: shootDepth, toLat: shootLat,
      showTrail: true, trailColor: '#ffffff'
    });
    pushBallSeg({ t0: tCrossEnd, t1: tShotStart, type: 'hold', holder: shooter ? { side: atkSide, idx: shooter.idx } : null, fromDepth: shootDepth, fromLat: shootLat, toDepth: shootDepth, toLat: shootLat });
  } else if (pattern === 'counter') {
    const startD = rf(34, 42);
    const startL = rf(34, 66);
    const recD = rf(62, 69);
    const recL = clamp(startL + flankSign * rf(8, 16), 22, 78);
    shootDepth = rf(82, 87);
    shootLat = clamp(recL + (50 - recL) * 0.45, 34, 66);

    const tPass = 0.55;
    const tRec = 1.65;
    tShotStart = 2.95;
    shotDur = 0.48;
    shotPeakZ = 0.36;

    addKey(atkSide, assister, 0.0, startD, startL, 'jog');
    addKey(atkSide, assister, tPass, startD + 4, startL, 'kick');
    addKey(atkSide, assister, tShotStart, startD + 22, startL, 'jog');

    addKey(atkSide, shooter, 0.0, 50, recL, 'jog');
    addKey(atkSide, shooter, tRec, recD, recL, 'sprint');
    addKey(atkSide, shooter, tShotStart, shootDepth, shootLat, 'kick');

    addKey(atkSide, support1, 0.0, 48, 100 - recL, 'jog');
    addKey(atkSide, support1, tShotStart, 78, 50 + (50 - shootLat) * 0.5, 'sprint');

    addKey(defSide, defPress1, 0.0, 58, recL + 3, 'jog');
    addKey(defSide, defPress1, tRec, recD + 3, recL + 2, 'sprint');
    addKey(defSide, defPress1, tShotStart, shootDepth + 4, shootLat + 2, 'sprint');
    addKey(defSide, defPress2, 0.0, 62, 50, 'jog');
    addKey(defSide, defPress2, tShotStart, 86, 50 - flankSign * 6, 'sprint');

    pushBallSeg({ t0: 0.0, t1: tPass, type: 'hold', holder: assister ? { side: atkSide, idx: assister.idx } : null, fromDepth: startD + 4, fromLat: startL, toDepth: startD + 4, toLat: startL });
    cues.push({ t: tPass, type: 'kick', vol: 0.68 });
    pushBallSeg({
      t0: tPass, t1: tRec, type: 'lob', peakZ: 1.55,
      passer: assister ? { side: atkSide, idx: assister.idx } : null,
      receiver: shooter ? { side: atkSide, idx: shooter.idx } : null,
      fromDepth: startD + 4, fromLat: startL, toDepth: recD, toLat: recL,
      showTrail: true, trailColor: '#ffffff'
    });
    pushBallSeg({
      t0: tRec, t1: tShotStart, type: 'dribble',
      holder: shooter ? { side: atkSide, idx: shooter.idx } : null,
      fromDepth: recD, fromLat: recL, toDepth: shootDepth, toLat: shootLat
    });
  } else if (pattern === 'longShot') {
    const pD = rf(52, 58);
    const pL = flankSign < 0 ? rf(24, 34) : rf(66, 76);
    const recD = rf(66, 71);
    const recL = rf(40, 60);
    shootDepth = recD + rf(4, 6);
    shootLat = clamp(recL + (50 - recL) * 0.25, 36, 64);

    const tP = 0.55;
    const tRec = 1.40;
    tShotStart = 2.35;
    shotDur = 0.68;
    shotPeakZ = 0.88;

    addKey(atkSide, assister, 0.0, pD, pL, 'jog');
    addKey(atkSide, assister, tP, pD + 2, pL, 'kick');
    addKey(atkSide, shooter, 0.0, recD - 4, recL, 'jog');
    addKey(atkSide, shooter, tRec, recD, recL, 'jog');
    addKey(atkSide, shooter, tShotStart, shootDepth, shootLat, 'kick');
    addKey(atkSide, support1, 0.0, 78, 50 - flankSign * 12, 'jog');
    addKey(atkSide, support1, tShotStart, 84, 50 - flankSign * 8, 'sprint');
    addKey(defSide, defPress1, 0.0, recD + 8, recL, 'jog');
    addKey(defSide, defPress1, tShotStart, shootDepth + 5, shootLat, 'sprint');
    addKey(defSide, defPress2, 0.0, 82, 50, 'jog');

    pushBallSeg({ t0: 0.0, t1: tP, type: 'hold', holder: assister ? { side: atkSide, idx: assister.idx } : null, fromDepth: pD + 2, fromLat: pL, toDepth: pD + 2, toLat: pL });
    cues.push({ t: tP, type: 'kick', vol: 0.55 });
    pushBallSeg({
      t0: tP, t1: tRec, type: 'ground_pass',
      passer: assister ? { side: atkSide, idx: assister.idx } : null,
      receiver: shooter ? { side: atkSide, idx: shooter.idx } : null,
      fromDepth: pD + 2, fromLat: pL, toDepth: recD, toLat: recL,
      showTrail: true, trailColor: '#ffffff'
    });
    pushBallSeg({
      t0: tRec, t1: tShotStart, type: 'dribble',
      holder: shooter ? { side: atkSide, idx: shooter.idx } : null,
      fromDepth: recD, fromLat: recL, toDepth: shootDepth, toLat: shootLat
    });
  } else {
    // openPlay（ビルドアップ → ライン間パス → 裏抜けスルーパス → トラップ＆フィニッシュ）
    const p1D = rf(46, 54);
    const p1L = rf(32, 68);
    const aD = rf(64, 72);
    const aL = clamp(p1L + flankSign * rf(10, 18), 22, 78);
    const sRecD = rf(77, 82);
    const sRecL = clamp(50 - flankSign * rf(4, 12), 34, 66);
    shootDepth = clamp(sRecD + rf(4, 6), 80, 88);
    shootLat = clamp(sRecL + (50 - sRecL) * 0.3, 36, 64);

    const tP1 = 0.45;
    const tP1End = 1.25;
    const tAWait = 1.65;
    const tP2End = 2.45;
    tShotStart = 3.15;
    shotDur = 0.50;
    shotPeakZ = 0.38;

    addKey(atkSide, passer, 0.0, p1D, p1L, 'jog');
    addKey(atkSide, passer, tP1, p1D + 2, p1L, 'kick');
    addKey(atkSide, passer, tShotStart, p1D + 12, p1L, 'jog');

    addKey(atkSide, assister, 0.0, aD - 4, aL, 'jog');
    addKey(atkSide, assister, tP1End, aD, aL, 'jog');
    addKey(atkSide, assister, tAWait, aD + 2, aL, 'kick');

    addKey(atkSide, shooter, 0.0, 68, sRecL + flankSign * 6, 'jog');
    addKey(atkSide, shooter, tAWait, 73, sRecL + flankSign * 3, 'sprint');
    addKey(atkSide, shooter, tP2End, sRecD, sRecL, 'sprint');
    addKey(atkSide, shooter, tShotStart, shootDepth, shootLat, 'kick');

    addKey(atkSide, support1, 0.0, 66, oppFlankY, 'jog');
    addKey(atkSide, support1, tShotStart, 82, 50 + flankSign * 14, 'sprint');

    addKey(defSide, defPress1, 0.0, aD + 7, aL, 'jog');
    addKey(defSide, defPress1, tAWait, aD + 4, aL, 'sprint');
    addKey(defSide, defPress2, 0.0, 76, sRecL, 'jog');
    addKey(defSide, defPress2, tP2End, sRecD + 3.5, sRecL + 1.5, 'sprint');
    addKey(defSide, defPress2, tShotStart, shootDepth + 4, shootLat + 2, 'sprint');

    pushBallSeg({ t0: 0.0, t1: tP1, type: 'hold', holder: passer ? { side: atkSide, idx: passer.idx } : null, fromDepth: p1D + 2, fromLat: p1L, toDepth: p1D + 2, toLat: p1L });
    cues.push({ t: tP1, type: 'kick', vol: 0.55 });
    pushBallSeg({
      t0: tP1, t1: tP1End, type: 'ground_pass',
      passer: passer ? { side: atkSide, idx: passer.idx } : null,
      receiver: assister ? { side: atkSide, idx: assister.idx } : null,
      fromDepth: p1D + 2, fromLat: p1L, toDepth: aD, toLat: aL,
      showTrail: true, trailColor: '#ffffff'
    });
    pushBallSeg({
      t0: tP1End, t1: tAWait, type: 'dribble',
      holder: assister ? { side: atkSide, idx: assister.idx } : null,
      fromDepth: aD, fromLat: aL, toDepth: aD + 2, toLat: aL
    });
    cues.push({ t: tAWait, type: 'kick', vol: 0.65 });
    pushBallSeg({
      t0: tAWait, t1: tP2End, type: 'ground_pass',
      passer: assister ? { side: atkSide, idx: assister.idx } : null,
      receiver: shooter ? { side: atkSide, idx: shooter.idx } : null,
      fromDepth: aD + 2, fromLat: aL, toDepth: sRecD, toLat: sRecL,
      showTrail: true, trailColor: '#ffffff'
    });
    pushBallSeg({
      t0: tP2End, t1: tShotStart, type: 'dribble',
      holder: shooter ? { side: atkSide, idx: shooter.idx } : null,
      fromDepth: sRecD, fromLat: sRecL, toDepth: shootDepth, toLat: shootLat
    });
  }

  // --- シュート発射〜決着〜余韻 ---
  const tImpact = tShotStart + shotDur;
  cues.push({ t: tShotStart, type: 'kick', vol: 1.0 });

  let durationSec = tImpact + 1.0;
  let impactLat = 50;

  if (outcome === 'goal') {
    impactLat = rf(45.2, 54.8);
    const impactDepth = 105.0; // ゴールラインを越えて奥のネットにしっかり当てる
    const netEndDepth = 103.8; // ネットから少し跳ね返ってネット内で落ち着く
    const netEndLat = clamp(impactLat + (impactLat >= 50 ? 1.0 : -1.0), 44.5, 55.5);
    const tBounceEnd = tImpact + 0.90;
    const tCard = tImpact + 0.95;
    durationSec = tImpact + 1.05;
    // クロスバー高を超えずネット中段〜上段へ突き刺さる高さに調整
    const goalShotPeak = Math.min(shotPeakZ, 0.54);
    const netHitZ = clamp(goalShotPeak * 0.58, 0.22, 0.42);

    pushBallSeg({
      t0: tShotStart, t1: tImpact, type: 'shot', peakZ: goalShotPeak,
      fromDepth: shootDepth, fromLat: shootLat, toDepth: impactDepth, toLat: impactLat,
      showTrail: true, trailColor: shotTrailColor, isGoal: true, isShot: true,
      endZ: netHitZ
    });
    pushBallSeg({
      t0: tImpact, t1: tBounceEnd, type: 'net_bounce', peakZ: Math.max(0.18, netHitZ * 0.52),
      fromDepth: impactDepth, fromLat: impactLat, toDepth: netEndDepth, toLat: netEndLat,
      startZ: netHitZ
    });
    pushBallSeg({
      t0: tBounceEnd, t1: durationSec, type: 'hold', holder: null,
      fromDepth: netEndDepth, fromLat: netEndLat, toDepth: netEndDepth, toLat: netEndLat
    });

    // GKは飛びつくが届かず
    addKey(defSide, oppGk, 0.0, 95, 50, 'idle');
    addKey(defSide, oppGk, tShotStart, 95, clamp(50 + (shootLat - 50) * 0.2, 45, 55), 'idle');
    addKey(defSide, oppGk, tImpact, 95.5, clamp(impactLat + (impactLat >= 50 ? -2.5 : 2.5), 43, 57), 'dive');

    // スコアラー＆味方の駆け寄りセレブレーション（余韻 0.8〜1.3秒）
    const celDepth = clamp(shootDepth + 3, 76, 92);
    const celLat = clamp(shootLat + (flankSign < 0 ? -7 : 7), 18, 82);
    addKey(atkSide, shooter, tImpact + 0.25, celDepth, celLat, 'celebrate');
    addKey(atkSide, shooter, durationSec, celDepth + 1, celLat, 'celebrate');
    addKey(atkSide, assister, durationSec, clamp(celDepth - 4, 68, 90), clamp(celLat + 5, 16, 84), 'celebrate');
    addKey(atkSide, support1, durationSec, clamp(celDepth - 3, 68, 90), clamp(celLat - 5, 16, 84), 'celebrate');

    cues.push({ t: tImpact, type: 'goal_impact', side: atkSide, goalColor, pitchPos: toPitch(100.5, impactLat) });
    cues.push({ t: tCard, type: 'show_goal_card' });
  } else if (outcome === 'save') {
    impactLat = rng() < 0.5 ? rf(43.5, 47) : rf(53, 56.5);
    const deflectDepth = 91.0;
    const deflectLat = impactLat < 50 ? rf(24, 34) : rf(66, 76);
    durationSec = tImpact + 0.95;

    pushBallSeg({
      t0: tShotStart, t1: tImpact, type: 'shot', peakZ: shotPeakZ,
      fromDepth: shootDepth, fromLat: shootLat, toDepth: 94.5, toLat: impactLat,
      showTrail: true, trailColor: shotTrailColor, isShot: true
    });
    pushBallSeg({
      t0: tImpact, t1: durationSec, type: 'gk_deflect', peakZ: 0.45,
      fromDepth: 94.5, fromLat: impactLat, toDepth: deflectDepth, toLat: deflectLat
    });

    addKey(defSide, oppGk, 0.0, 95, 50, 'idle');
    addKey(defSide, oppGk, tShotStart, 95, clamp(50 + (shootLat - 50) * 0.2, 45, 55), 'idle');
    addKey(defSide, oppGk, tImpact, 94.8, impactLat, 'dive');
    addKey(defSide, oppGk, durationSec, 94.8, impactLat, 'dive');

    cues.push({ t: tImpact, type: 'save_impact', side: atkSide });
  } else {
    impactLat = rng() < 0.5 ? rf(24, 36) : rf(64, 76);
    durationSec = tImpact + 0.85;

    pushBallSeg({
      t0: tShotStart, t1: tImpact, type: 'shot', peakZ: shotPeakZ + 0.25,
      fromDepth: shootDepth, fromLat: shootLat, toDepth: 100.5, toLat: impactLat,
      showTrail: true, trailColor: shotTrailColor, isShot: true
    });
    pushBallSeg({
      t0: tImpact, t1: durationSec, type: 'out_roll', peakZ: 0.12,
      fromDepth: 100.5, fromLat: impactLat, toDepth: 104.5, toLat: clamp(impactLat + (impactLat >= 50 ? 3 : -3), 10, 90)
    });

    addKey(defSide, oppGk, 0.0, 95, 50, 'idle');
    addKey(defSide, oppGk, tImpact, 95, clamp(50 + (impactLat - 50) * 0.22, 43, 57), 'jog');

    cues.push({ t: tImpact, type: 'shot_miss', side: atkSide });
  }

  // 各トラックのキーを時刻昇順にソート
  Object.keys(trackMap).forEach((k) => {
    trackMap[k].sort((a, b) => a.t - b.t);
  });
  cues.sort((a, b) => a.t - b.t);

  const isSetPiece = pattern === 'corner' || pattern === 'freeKick' || pattern === 'penalty';
  const seamlessFrom = (ctx && ctx.seamlessFrom) ? ctx.seamlessFrom : null;
  let seamlessBlendSec = 0;

  // 流れの中の決定機・ゴールは、直前の通常時間帯のボール・全22選手位置から暗転なしでシームレス接続
  let tShotStartOut = tShotStart;
  let tImpactOut = tImpact;
  if (seamlessFrom && ballSegments.length > 0) {
    const startBx = clamp(Number(seamlessFrom.ballX) || 50, 5, 95);
    const startBy = clamp(Number(seamlessFrom.ballY) || 50, 6, 94);
    const firstSeg = ballSegments[0];
    const bridgeDist = Math.hypot(firstSeg.from[0] - startBx, firstSeg.from[1] - startBy);
    const leadSec = clamp(0.45 + bridgeDist * 0.014, 0.55, 1.05);
    seamlessBlendSec = leadSec;

    ballSegments.forEach((seg) => {
      seg.t0 += leadSec;
      seg.t1 += leadSec;
    });
    Object.keys(trackMap).forEach((k) => {
      trackMap[k].forEach((kf) => {
        kf.t += leadSec;
      });
      const [sideKey, idxStr] = k.split('_');
      const pIdx = Number(idxStr);
      const posArr = sideKey === 'home' ? seamlessFrom.homePos : seamlessFrom.awayPos;
      const startPos = Array.isArray(posArr) && posArr[pIdx] ? posArr[pIdx] : null;
      if (startPos) {
        trackMap[k].unshift({
          t: 0,
          x: clamp(Number(startPos.x) || 50, 3, 97),
          y: clamp(Number(startPos.y) || 50, 5, 95),
          act: 'jog'
        });
      }
    });
    cues.forEach((c) => {
      c.t += leadSec;
    });
    tShotStartOut += leadSec;
    tImpactOut += leadSec;
    durationSec += leadSec;

    const bridgeType = bridgeDist > 26 ? 'lob' : (bridgeDist > 8 ? 'ground_pass' : 'dribble');
    ballSegments.unshift({
      t0: 0,
      t1: leadSec,
      type: bridgeType,
      from: [startBx, startBy],
      to: [firstSeg.from[0], firstSeg.from[1]],
      peakZ: bridgeType === 'lob' ? 0.85 : 0,
      holder: bridgeType === 'dribble' ? (firstSeg.holder || firstSeg.passer || null) : null,
      passer: null,
      receiver: firstSeg.holder || firstSeg.passer || null,
      showTrail: false,
      trailColor: '#ffffff',
      isGoal: false,
      isShot: false
    });
  }

  // 全22選手のメタ情報＋反応遅延（0.15〜0.40s）＋シームレス開始位置を確定
  const buildRosterMeta = (tokens, side) => {
    const posArr = seamlessFrom ? (side === 'home' ? seamlessFrom.homePos : seamlessFrom.awayPos) : null;
    return (tokens || []).map((t, idx) => {
      const p = t && t.player;
      const rawName = p && p.name ? String(p.name).trim() : '';
      const shortName = rawName.includes('・') ? rawName.split('・').pop() : (rawName.includes(' ') ? rawName.split(' ').pop() : rawName);
      const role = t ? getPitchTokenRole(t) : 'CM';
      const key = `${side}_${idx}`;
      const sp = Array.isArray(posArr) && posArr[idx] ? posArr[idx] : null;
      const appearance = resolvePlayer3dAppearance(p);
      return {
        side,
        idx,
        role,
        isGk: Boolean(t && t.isGk),
        sentOff: Boolean(t && t.sentOff),
        number: p ? (p.squadNumber || idx + 1) : (idx + 1),
        name: shortName,
        skinColor: appearance.skinColor,
        hairColor: appearance.hairColor,
        isBald: appearance.isBald,
        preferredFoot: (p && p.preferredFoot) ? p.preferredFoot : 'Right',
        baseX: t ? t.baseX : 50,
        baseY: t ? t.baseY : 50,
        startX: sp ? clamp(Number(sp.x) || 50, 3, 97) : null,
        startY: sp ? clamp(Number(sp.y) || 50, 5, 95) : null,
        reactionDelay: 0.15 + ((idx * 37 + (side === 'home' ? 11 : 23)) % 26) * 0.01,
        track: trackMap[key] || null
      };
    });
  };

  return {
    id: `min_${minute}_${outcome}`,
    minute,
    outcome,
    pattern,
    isSetPiece,
    seamlessBlendSec,
    atkSide,
    defSide,
    goalColor,
    tShotStart: tShotStartOut,
    tImpact: tImpactOut,
    durationSec,
    ballSegments,
    cues,
    roster: {
      home: buildRosterMeta(homeTokens, 'home'),
      away: buildRosterMeta(awayTokens, 'away')
    }
  };
}

/**
 * ボール区間配列から時刻 t のボール位置 (x, y, z)・速度・状態・保持者情報を評価する純粋関数
 */
function _evalHighlightBallAt(segments, t) {
  if (!segments || segments.length === 0) {
    return { x: 50, y: 50, z: 0, vx: 0, vy: 0, type: 'hold', holder: null, passer: null, showTrail: false };
  }
  let seg = segments[segments.length - 1];
  for (let i = 0; i < segments.length; i++) {
    if (t <= segments[i].t1 || i === segments.length - 1) {
      seg = segments[i];
      break;
    }
  }
  const dur = Math.max(0.001, seg.t1 - seg.t0);
  const u = clamp((t - seg.t0) / dur, 0, 1);
  const dx = seg.to[0] - seg.from[0];
  const dy = seg.to[1] - seg.from[1];

  let posU = u;
  let z = 0;
  if (seg.type === 'ground_pass') {
    // グラウンダーパス：初速あり＋芝摩擦で減速
    posU = 1 - Math.pow(1 - u, 2.05);
    z = 0;
  } else if (seg.type === 'lob') {
    // 浮き球：高放物線＋緩やかな空気抵抗
    posU = 1 - Math.pow(1 - u, 1.32);
    z = Math.sin(u * Math.PI) * (seg.peakZ || 1.6);
  } else if (seg.type === 'shot') {
    // ゴールシュートは終盤まで勢いが落ちないようにしてネット着弾の迫力を出す
    posU = seg.isGoal ? Math.pow(u, 0.92) : (1 - Math.pow(1 - u, 1.38));
    const endZ = typeof seg.endZ === 'number' ? seg.endZ : 0;
    const arcScale = seg.isGoal ? 0.55 : 1.0;
    z = Math.sin(u * Math.PI) * (seg.peakZ || 0.42) * arcScale + endZ * u;
  } else if (seg.type === 'net_bounce') {
    // 奥のネットに当たってから落下・小バウンドしながら減速
    posU = 1 - Math.pow(1 - u, 2.35);
    const startZ = typeof seg.startZ === 'number' ? seg.startZ : 0;
    const drop = startZ * Math.pow(1 - u, 1.7);
    const bounce = Math.abs(Math.sin(u * Math.PI * 2.0)) * (seg.peakZ || 0.24) * (1 - u);
    z = Math.max(drop, bounce);
  } else if (seg.type === 'gk_deflect' || seg.type === 'out_roll') {
    posU = 1 - Math.pow(1 - u, 2.2);
    z = Math.abs(Math.sin(u * Math.PI * 1.5)) * (seg.peakZ || 0.32) * (1 - u);
  } else if (seg.type === 'dribble') {
    // ドリブル：前方への小刻みな蹴り出しと追走
    const stepWave = Math.sin(u * Math.PI * 4.0) * 0.018;
    posU = clamp(u + stepWave, 0, 1);
    z = Math.abs(Math.sin(u * Math.PI * 4.0)) * 0.05;
  }

  const x = seg.from[0] + dx * posU;
  const y = seg.from[1] + dy * posU;
  const vx = dx / dur;
  const vy = dy / dur;

  const isInFlight = seg.type === 'ground_pass' || seg.type === 'lob' || seg.type === 'shot';
  let holder = seg.holder || null;
  if (!holder && seg.receiver && u >= 0.88) {
    holder = seg.receiver;
  }

  return {
    x,
    y,
    z,
    vx,
    vy,
    type: seg.type,
    u,
    isInFlight,
    holder,
    passer: seg.passer || null,
    showTrail: Boolean(seg.showTrail && u > 0.02),
    trailFrom: seg.from,
    trailTo: seg.to,
    trailPeakZ: seg.peakZ || 0,
    trailColor: seg.trailColor || '#ffffff',
    isGoal: Boolean(seg.isGoal),
    isShot: Boolean(seg.isShot)
  };
}

/**
 * 1選手トラックの時刻 t における位置・速度・アクションを滑らかに評価する
 */
function _evalPlayerTrackAt(keys, t) {
  if (!keys || keys.length === 0) return null;
  if (t <= keys[0].t) {
    return { x: keys[0].x, y: keys[0].y, vx: 0, vy: 0, act: keys[0].act || 'idle' };
  }
  const last = keys[keys.length - 1];
  if (t >= last.t) {
    return { x: last.x, y: last.y, vx: 0, vy: 0, act: last.act || 'idle' };
  }
  for (let i = 0; i < keys.length - 1; i++) {
    const k0 = keys[i];
    const k1 = keys[i + 1];
    if (t >= k0.t && t <= k1.t) {
      const dur = Math.max(0.001, k1.t - k0.t);
      const u = clamp((t - k0.t) / dur, 0, 1);
      // 滑らかな加減速（smoothstep）で氷上の等速滑走感を排除
      const s = u * u * (3 - 2 * u);
      const ds = (6 * u * (1 - u)) / dur;
      const dx = k1.x - k0.x;
      const dy = k1.y - k0.y;
      const act = (u > 0.82 && k1.act === 'kick') ? 'kick' : (k1.act || k0.act || 'jog');
      return {
        x: k0.x + dx * s,
        y: k0.y + dy * s,
        vx: dx * ds,
        vy: dy * ds,
        act
      };
    }
  }
  return { x: last.x, y: last.y, vx: 0, vy: 0, act: last.act || 'idle' };
}

/**
 * ハイライト台本の時刻 t における全22選手・ボール・カメラの論理フレームを純粋に評価する。
 */
function evaluateHighlightScriptAt(script, rawT) {
  const t = clamp(Number(rawT) || 0, 0, script.durationSec || 1);
  const ball = _evalHighlightBallAt(script.ballSegments, t);
  const isGoalCelebration = script.outcome === 'goal' && t >= script.tImpact;

  const evalSide = (metaList, side) => {
    const isAtkSide = side === script.atkSide;
    const isHomeSide = side === 'home';
    const ownGoalX = isHomeSide ? 4 : 96;
    const dir = isHomeSide ? 1 : -1;

    return metaList.map((m) => {
      if (m.sentOff) {
        return { ...m, x: m.baseX, y: m.baseY, vx: 0, vy: 0, act: 'idle', isActive: false, isAssister: false };
      }

      let x = m.baseX;
      let y = m.baseY;
      let vx = 0;
      let vy = 0;
      let act = 'idle';

      if (m.track) {
        const res = _evalPlayerTrackAt(m.track, t);
        if (res) {
          x = res.x;
          y = res.y;
          vx = res.vx;
          vy = res.vy;
          act = res.act;
        }
      } else {
        // 残りの選手：各自の反応遅延 (0.15..0.40s) を挟んでボールと自陣ゴールのライン基準で控えめにスライド
        const delayedT = Math.max(0, t - m.reactionDelay);
        const dBall = _evalHighlightBallAt(script.ballSegments, delayedT);
        const prevBall = _evalHighlightBallAt(script.ballSegments, Math.max(0, delayedT - 0.12));

        const computeRestPos = (bPos) => {
          if (m.isGk) {
            return {
              rx: isHomeSide ? 6 : 94,
              ry: clamp(50 + (bPos.y - 50) * 0.18, 43, 57)
            };
          }
          const ballRatio = (bPos.x - 50) / 50; // -1..+1
          const shiftFactor = isAtkSide
            ? (m.role === 'CB' ? 0.58 : (m.role === 'DM' || m.role === 'SB' ? 0.64 : 0.66))
            : (m.role === 'CB' ? 0.44 : (m.role === 'DM' || m.role === 'SB' ? 0.50 : 0.46));
          let rx = m.baseX + ballRatio * 26 * shiftFactor;
          if (isAtkSide) {
            // 決定機・ゴール時は攻撃側の最終ラインもハーフウェーライン付近までしっかり押し上げる
            const atkBallDepth = isHomeSide ? bPos.x : (100 - bPos.x);
            const maxCbLine = script.pattern === 'counter' ? 47 : 56;
            const toX = (depth) => (isHomeSide ? depth : (100 - depth));
            if (m.role === 'CB') {
              const targetDepth = clamp(atkBallDepth - 30, 34, maxCbLine);
              rx = rx * 0.22 + toX(targetDepth) * 0.78;
            } else if (m.role === 'SB' || m.role === 'DM') {
              const targetDepth = clamp(atkBallDepth - 18, 42, script.pattern === 'counter' ? 58 : 68);
              rx = rx * 0.28 + toX(targetDepth) * 0.72;
            } else if (m.role === 'CM') {
              const targetDepth = clamp(atkBallDepth - 12, 48, 74);
              rx = rx * 0.35 + toX(targetDepth) * 0.65;
            } else if (m.role === 'CF' || m.role === 'WG' || m.role === 'AM') {
              rx += dir * 8;
            }
          } else {
            // 守備側は自陣ゴールとボールの間にラインを揃える
            if (m.role === 'CB' || m.role === 'SB') {
              const targetLine = ownGoalX + (bPos.x - ownGoalX) * 0.52;
              rx = rx * 0.42 + targetLine * 0.58;
            }
          }
          const ry = 50 + (m.baseY - 50) * 0.86 + (bPos.y - 50) * 0.22;
          return { rx: clamp(rx, 8, 92), ry: clamp(ry, 8, 92) };
        };

        const curP = computeRestPos(dBall);
        const oldP = computeRestPos(prevBall);
        const blendSec = Number(script.seamlessBlendSec) || 0;
        if (blendSec > 0 && t < blendSec && typeof m.startX === 'number' && typeof m.startY === 'number') {
          const bu = clamp(t / blendSec, 0, 1);
          const bs = bu * bu * (3 - 2 * bu);
          const bds = (6 * bu * (1 - bu)) / blendSec;
          x = m.startX + (curP.rx - m.startX) * bs;
          y = m.startY + (curP.ry - m.startY) * bs;
          vx = (curP.rx - m.startX) * bds + ((curP.rx - oldP.rx) / 0.12) * bs;
          vy = (curP.ry - m.startY) * bds + ((curP.ry - oldP.ry) / 0.12) * bs;
        } else {
          x = curP.rx;
          y = curP.ry;
          vx = (curP.rx - oldP.rx) / 0.12;
          vy = (curP.ry - oldP.ry) / 0.12;
        }
        act = Math.hypot(vx, vy) > 1.2 ? 'jog' : 'idle';
      }

      const isActive = Boolean(ball.holder && ball.holder.side === side && ball.holder.idx === m.idx);
      const isAssister = Boolean(ball.passer && ball.passer.side === side && ball.passer.idx === m.idx && ball.isInFlight);
      return {
        side,
        idx: m.idx,
        role: m.role,
        isGk: m.isGk,
        sentOff: false,
        number: m.number,
        name: m.name,
        skinColor: m.skinColor,
        hairColor: m.hairColor,
        isBald: Boolean(m.isBald),
        preferredFoot: m.preferredFoot || 'Right',
        x: clamp(x, 3, 97),
        y: clamp(y, 5, 95),
        vx,
        vy,
        act,
        isActive,
        isAssister
      };
    });
  };

  const homePlayers = evalSide(script.roster.home, 'home');
  const awayPlayers = evalSide(script.roster.away, 'away');

  // 選手間の重なり防止（決定論的1パス反発、GK除く）
  const fieldAll = [...homePlayers, ...awayPlayers].filter(p => !p.sentOff && !p.isGk);
  const minD = 4.6;
  const minDSq = minD * minD;
  for (let i = 0; i < fieldAll.length; i++) {
    const a = fieldAll[i];
    for (let j = i + 1; j < fieldAll.length; j++) {
      const b = fieldAll[j];
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let dSq = dx * dx + dy * dy;
      if (dSq < minDSq) {
        if (dSq < 0.01) {
          dx = (j % 2 === 0 ? 1 : -1) * 0.4;
          dy = (i % 2 === 0 ? 1 : -1) * 0.4;
          dSq = dx * dx + dy * dy;
        }
        const d = Math.sqrt(dSq);
        const push = (minD - d) * 0.48;
        const nx = dx / d;
        const ny = dy / d;
        if (!a.isActive) { a.x = clamp(a.x - nx * push, 6, 94); a.y = clamp(a.y - ny * push, 7, 93); }
        if (!b.isActive) { b.x = clamp(b.x + nx * push, 6, 94); b.y = clamp(b.y + ny * push, 7, 93); }
      }
    }
  }

  return {
    t,
    homePlayers,
    awayPlayers,
    ball,
    camera: {
      mode: isGoalCelebration ? 'goal' : 'highlight',
      focusX: ball.x,
      focusY: ball.y
    },
    isGoalCelebration,
    goalScoringSide: isGoalCelebration ? script.atkSide : null
  };
}

/**
 * 1試合のタイムラインからハイライト再生するキーシーン（分）を選定する（全ゴール必須＋主要セーブ優先、計4〜6本目安）
 */
function selectHighlightMinutesForMatch(byMinute) {
  const chosen = new Set();
  if (!byMinute || typeof byMinute !== 'object') return chosen;
  const mins = Object.keys(byMinute).map(Number).filter(Number.isFinite).sort((a, b) => a - b);
  const saves = [];
  const shots = [];
  for (const m of mins) {
    const ev = byMinute[m];
    if (!ev) continue;
    if (ev.type === 'goal') {
      chosen.add(m);
    } else if (ev.type === 'save') {
      saves.push(m);
    } else if (ev.type === 'shot') {
      shots.push(m);
    }
  }
  // セーブを優先的に追加（合計最大6シーン、ただしゴールが多い試合でも主要セーブは最大2本まで採用）
  const maxTotal = Math.max(6, chosen.size + 1);
  const saveBudget = Math.min(saves.length, Math.max(2, maxTotal - chosen.size));
  if (saveBudget > 0 && saves.length > 0) {
    const step = saves.length / saveBudget;
    for (let i = 0; i < saveBudget; i++) {
      chosen.add(saves[Math.min(saves.length - 1, Math.floor(i * step))]);
    }
  }
  // まだ4シーン未満なら枠外シュートから補完
  if (chosen.size < 4 && shots.length > 0) {
    const need = Math.min(shots.length, 4 - chosen.size);
    const step = shots.length / need;
    for (let i = 0; i < need; i++) {
      chosen.add(shots[Math.min(shots.length - 1, Math.floor(i * step))]);
    }
  }
  return chosen;
}

/**
 * 短フェード演出（シーン切り替え時のワープ感を隠す 0.24秒ワイプ）
 */
function triggerMatchSceneFade(onMidpoint, onComplete) {
  if (matchLiveState.highlightFadeTimeoutId) {
    clearTimeout(matchLiveState.highlightFadeTimeoutId);
    matchLiveState.highlightFadeTimeoutId = null;
  }
  const stageEl = typeof document !== 'undefined' ? document.getElementById('match-pitch-stage') : null;
  if (!stageEl) {
    if (typeof onMidpoint === 'function') onMidpoint();
    if (typeof onComplete === 'function') onComplete();
    return;
  }
  stageEl.classList.add('is-scene-fading');
  matchLiveState.highlightFadeTimeoutId = setTimeout(() => {
    matchLiveState.highlightFadeTimeoutId = null;
    if (typeof onMidpoint === 'function') onMidpoint();
    stageEl.classList.remove('is-scene-fading');
    matchLiveState.highlightFadeTimeoutId = setTimeout(() => {
      matchLiveState.highlightFadeTimeoutId = null;
      if (typeof onComplete === 'function') onComplete();
    }, 120);
  }, 130);
}

/**
 * 再生中のハイライトプレイヤーを安全に停止・リセットする
 */
function stopHighlightScriptPlayer() {
  if (matchLiveState.highlightRafId !== null && matchLiveState.highlightRafId !== undefined) {
    if (typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(matchLiveState.highlightRafId);
    }
    matchLiveState.highlightRafId = null;
  }
  if (matchLiveState.highlightFadeTimeoutId) {
    clearTimeout(matchLiveState.highlightFadeTimeoutId);
    matchLiveState.highlightFadeTimeoutId = null;
  }
  matchLiveState.highlightActive = false;
  matchLiveState.highlightScript = null;
  if (typeof document !== 'undefined') {
    const stageEl = document.getElementById('match-pitch-stage');
    if (stageEl) stageEl.classList.remove('is-scene-fading');
  }
  if (typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer && typeof Stadium3DViewer.clearMatchScriptMode === 'function') {
    Stadium3DViewer.clearMatchScriptMode('ambient');
  }
}

/**
 * ハイライト評価フレームを 2D ピッチ DOM へ直接反映する（2D/3D 共通データソース）
 */
function applyHighlightFrameTo2dDom(frame) {
  if (!frame || typeof document === 'undefined') return;
  const applySide = (players, tokens) => {
    if (!Array.isArray(players) || !Array.isArray(tokens)) return;
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      const p = players[i];
      if (!tok || !tok.el || !p) continue;
      if (p.sentOff) continue;
      tok.curX = p.x;
      tok.curY = p.y;
      const rc = toRenderedPitchCoord(p.x, p.y);
      tok.el.style.transition = 'none';
      tok.el.style.left = `${rc.x}%`;
      tok.el.style.top = `${rc.y}%`;
      tok.el.classList.toggle('active-actor', Boolean(p.isActive));
      tok.el.classList.toggle('is-assister', Boolean(p.isAssister));
      tok.el.classList.toggle('is-gk-diving', p.act === 'dive');
    }
  };
  applySide(frame.homePlayers, matchLiveState.homeBaseTokens);
  applySide(frame.awayPlayers, matchLiveState.awayBaseTokens);

  const ballEl = document.getElementById('match-pitch-ball');
  if (ballEl && frame.ball) {
    const bc = toRenderedPitchCoord(clamp(frame.ball.x, 0, 100), clamp(frame.ball.y, 0, 100));
    ballEl.style.transition = 'none';
    ballEl.style.left = `${bc.x}%`;
    ballEl.style.top = `${bc.y}%`;
  }
  const svgEl = document.getElementById('match-pitch-svg');
  if (svgEl && frame.ball) {
    if (frame.ball.showTrail && frame.ball.trailFrom && frame.ball.trailTo) {
      const fc = toRenderedPitchCoord(clamp(frame.ball.trailFrom[0], 0, 100), clamp(frame.ball.trailFrom[1], 0, 100));
      const tc = toRenderedPitchCoord(clamp(frame.ball.trailTo[0], 0, 100), clamp(frame.ball.trailTo[1], 0, 100));
      const col = frame.ball.trailColor || '#ffffff';
      const sw = frame.ball.isGoal ? '2.0' : (frame.ball.isShot ? '1.5' : '1.15');
      const dash = frame.ball.isGoal ? 'none' : '2.5,2';
      svgEl.innerHTML = `<line x1="${fc.x}" y1="${fc.y}" x2="${tc.x}" y2="${tc.y}" stroke="${col}" stroke-width="${sw}" stroke-dasharray="${dash}" />`;
    } else {
      svgEl.innerHTML = '';
    }
  }
}

/**
 * 通常時間帯（アンビエント進行）：
 * 保持チームを数分単位で固定し、中盤〜後方で近い味方同士へゆったりパスを回す。
 * 守備側は保持者に最も近い1人だけがプレスに出て、残りはブロックを保ってスライドする。
 * （頭上プレート・派手な軌跡は出さず、ハイライト時とのメリハリを維持）
 */
function animateAmbientPitchStep(min, stepDurMs) {
  const md = matchLiveState.matchData || {};
  const homePoss = Number(md.homePossession) || 50;
  const buckets = Array.isArray(matchLiveState.momentumBuckets) ? matchLiveState.momentumBuckets : [];
  const bIdx = clamp(Math.floor((Math.max(1, min) - 1) / 5), 0, Math.max(0, buckets.length - 1));
  const momVal = buckets[bIdx] && typeof buckets[bIdx].value === 'number' ? buckets[bIdx].value : 0;

  // 0. 1〜3分先にハイライトがあるか先読みし、通常時間帯のうちから攻撃側へ保持＆前進を繋げる
  const isHighSpeedNow = (matchLiveState.speed || 1) >= 4;
  const hlSetNow = matchLiveState.highlightMinuteSet;
  const tlMap = matchLiveState.timelineByMinute || {};
  let upcomingHl = null;
  let upcomingDistMin = 0;
  for (let dm = 1; dm <= 3; dm++) {
    const cand = tlMap[min + dm];
    if (cand && (cand.type === 'goal' || (!isHighSpeedNow && (cand.type === 'save' || cand.type === 'shot') && hlSetNow && hlSetNow.has(min + dm)))) {
      upcomingHl = cand;
      upcomingDistMin = dm;
      break;
    }
  }

  // 1. 保持チームを5〜8分単位で固定（ハイライト接近時は攻撃側へ自然に切り替え）
  let possChanged = false;
  if (upcomingHl && upcomingHl.side) {
    if (matchLiveState.ambientPossSide !== upcomingHl.side) {
      possChanged = Boolean(matchLiveState.ambientPossSide);
      matchLiveState.ambientPossSide = upcomingHl.side;
      matchLiveState.ambientPossRemain = upcomingDistMin + 2;
      matchLiveState.ambientPassCooldown = 0;
    }
  } else if (!matchLiveState.ambientPossSide || (matchLiveState.ambientPossRemain || 0) <= 0) {
    const homeProb = clamp(homePoss + momVal * 0.8, 22, 78);
    const nextSide = Math.random() * 100 < homeProb ? 'home' : 'away';
    possChanged = Boolean(matchLiveState.ambientPossSide && nextSide !== matchLiveState.ambientPossSide);
    matchLiveState.ambientPossSide = nextSide;
    matchLiveState.ambientPossRemain = randInt(5, 8);
    matchLiveState.ambientPassCooldown = 0;
  } else {
    matchLiveState.ambientPossRemain -= 1;
  }
  const atkSide = matchLiveState.ambientPossSide;
  const isHomeAtk = atkSide === 'home';

  const atkTokens = (isHomeAtk ? matchLiveState.homeBaseTokens : matchLiveState.awayBaseTokens).filter(t => t && !t.sentOff);
  const defTokens = (isHomeAtk ? matchLiveState.awayBaseTokens : matchLiveState.homeBaseTokens).filter(t => t && !t.sentOff);
  const allTokens = atkTokens.concat(defTokens);
  allTokens.forEach(t => {
    if (t.el) t.el.classList.remove('active-actor', 'is-assister', 'is-gk-diving', 'is-subbed-in');
  });

  // 2. 現在のボール保持者（未設定・攻守切替時・1〜2分おきに中盤〜後方へ短いパス）
  let holder = matchLiveState.ambientHolderId
    ? atkTokens.find(t => t.player && t.player.id === matchLiveState.ambientHolderId)
    : null;
  const prevBallX = typeof matchLiveState.lastBallX === 'number' ? matchLiveState.lastBallX : 50;
  const prevBallY = typeof matchLiveState.lastBallY === 'number' ? matchLiveState.lastBallY : 50;

  let shouldPass = false;
  if (!holder || possChanged) {
    shouldPass = true;
  } else {
    matchLiveState.ambientPassCooldown = (matchLiveState.ambientPassCooldown || 0) - 1;
    if (matchLiveState.ambientPassCooldown <= 0) {
      shouldPass = true;
    }
  }

  const buildUpPool = atkTokens.filter(t => {
    if (t.isGk) return false;
    const r = getPitchTokenRole(t);
    if (upcomingHl) {
      return r === 'DM' || r === 'CM' || r === 'AM' || r === 'SB' || r === 'WG';
    }
    return r === 'CB' || r === 'SB' || r === 'DM' || r === 'CM' || r === 'AM';
  });
  const pool = buildUpPool.length >= 2 ? buildUpPool : atkTokens.filter(t => !t.isGk);

  if (shouldPass && pool.length > 0) {
    const prevId = holder && holder.player ? holder.player.id : null;
    let cands = pool.filter(t => !(t.player && prevId && t.player.id === prevId));
    if (cands.length === 0) cands = pool;
    if (upcomingHl) {
      // ハイライト接近時は相手陣内の起点エリアへ前進する味方を優先
      const goalDepth = upcomingDistMin === 1 ? 72 : (upcomingDistMin === 2 ? 64 : 58);
      const aimX = isHomeAtk ? goalDepth : (100 - goalDepth);
      cands = cands.slice().sort((a, b) => {
        const da = Math.hypot((a.curX ?? a.baseX) - prevBallX, (a.curY ?? a.baseY) - prevBallY) * 0.45
          + Math.abs((a.curX ?? a.baseX) - aimX) * 0.85;
        const db = Math.hypot((b.curX ?? b.baseX) - prevBallX, (b.curY ?? b.baseY) - prevBallY) * 0.45
          + Math.abs((b.curX ?? b.baseX) - aimX) * 0.85;
        return da - db;
      });
      holder = cands[0];
      matchLiveState.ambientHolderId = holder && holder.player ? holder.player.id : null;
      matchLiveState.ambientPassCooldown = 1;
    } else {
      // 通常時は現在ボールに近い味方（2〜3人）から選んでゆったり回す
      cands = cands.slice().sort((a, b) =>
        Math.hypot((a.curX ?? a.baseX) - prevBallX, (a.curY ?? a.baseY) - prevBallY)
        - Math.hypot((b.curX ?? b.baseX) - prevBallX, (b.curY ?? b.baseY) - prevBallY)
      );
      const pickTop = Math.min(3, cands.length);
      holder = cands[randInt(0, Math.max(0, pickTop - 1))];
      matchLiveState.ambientHolderId = holder && holder.player ? holder.player.id : null;
      matchLiveState.ambientPassCooldown = randInt(2, 3);
    }
  }

  const targetBallX = holder ? (holder.curX ?? holder.baseX) : 50;
  const targetBallY = holder ? (holder.curY ?? holder.baseY) : 50;

  // 3. チーム全体の穏やかなスライド（ハイライト接近時は徐々に押し上げて前兆を作る）
  const wave = Math.sin(min * 0.35) * 3.5;
  const approachPush = upcomingHl ? (4 - upcomingDistMin) * 4.5 : 0;
  const centerX = clamp(targetBallX + (wave + approachPush) * (isHomeAtk ? 1 : -1), 24, 76);
  const ratio = (centerX - 50) / 50;

  const shiftSide = (tokens, isHomeTeam) => {
    const isAtkTeam = isHomeTeam === isHomeAtk;
    const toTeamX = (depth) => (isHomeTeam ? depth : (100 - depth));
    const ballDepthFromOwn = isHomeTeam ? targetBallX : (100 - targetBallX);
    tokens.forEach(t => {
      if (t.isGk) {
        t.curX = isHomeTeam ? 6 : 94;
        t.curY = clamp(50 + (targetBallY - 50) * 0.14, 43, 57);
      } else {
        const role = getPitchTokenRole(t);
        if (isAtkTeam) {
          const shiftFactor = role === 'CB' ? 0.42 : (role === 'DM' || role === 'SB' ? 0.50 : 0.56);
          const basePush = isHomeTeam ? (5 + approachPush * 0.60) : -(5 + approachPush * 0.60);
          let nx = t.baseX + ratio * 20 * shiftFactor + basePush;
          if (role === 'CB') {
            const atkCbDepth = clamp(ballDepthFromOwn - 22 + approachPush * 0.4, 28, 48);
            nx = nx * 0.35 + toTeamX(atkCbDepth) * 0.65;
          }
          t.curX = clamp(nx, 10, 90);
        } else {
          // 守備側：ボール位置に応じてミドル〜ハイラインを保ち、自陣ベタ引きを防止
          const defCbDepth = clamp(ballDepthFromOwn - 18 - approachPush * 0.45, 18, 45);
          let targetDepth = defCbDepth;
          if (role === 'CB') {
            targetDepth = defCbDepth;
          } else if (role === 'SB') {
            targetDepth = clamp(defCbDepth + 2, 20, 47);
          } else if (role === 'DM') {
            targetDepth = clamp(defCbDepth + 11, 28, 56);
          } else if (role === 'CM') {
            targetDepth = clamp(defCbDepth + 15, 32, 62);
          } else if (role === 'AM' || role === 'WG') {
            targetDepth = clamp(defCbDepth + 21, 38, 68);
          } else {
            targetDepth = clamp(defCbDepth + 26, 44, 74);
          }
          const baseMapped = t.baseX + ratio * 16 * 0.42;
          t.curX = clamp(baseMapped * 0.25 + toTeamX(targetDepth) * 0.75, 12, 88);
        }
        t.curY = clamp(50 + (t.baseY - 50) * 0.88 + (targetBallY - 50) * 0.18, 10, 90);
      }
    });
  };
  shiftSide(matchLiveState.homeBaseTokens.filter(t => t && !t.sentOff), true);
  shiftSide(matchLiveState.awayBaseTokens.filter(t => t && !t.sentOff), false);

  // 4. 保持チーム側の三角形サポート（近い味方2人が斜め前・斜め後ろに少し動く）
  const atkSupports = pool
    .filter(t => t !== holder)
    .sort((a, b) => Math.hypot(a.curX - targetBallX, a.curY - targetBallY) - Math.hypot(b.curX - targetBallX, b.curY - targetBallY))
    .slice(0, 2);
  atkSupports.forEach((sup, idx) => {
    const dir = isHomeAtk ? 1 : -1;
    const latSign = (sup.baseY < targetBallY) ? -1 : 1;
    const sx = clamp(targetBallX + (idx === 0 ? dir * 8 : -dir * 4), 14, 86);
    const sy = clamp(targetBallY + latSign * (idx === 0 ? 10 : 12), 12, 88);
    sup.curX = clamp(sup.curX + (sx - sup.curX) * 0.45, 12, 88);
    sup.curY = clamp(sup.curY + (sy - sup.curY) * 0.45, 10, 90);
  });

  // 5. 攻守切替時は「相手にパスした感」を消すため、新保持者をボール付近へ踏み込ませて奪取
  if (possChanged && holder) {
    const dInt = Math.hypot(holder.curX - prevBallX, holder.curY - prevBallY);
    if (dInt > 4.5) {
      const pull = Math.min(1, 10.5 / dInt);
      holder.curX = clamp(prevBallX + (holder.curX - prevBallX) * (1 - pull * 0.65), 14, 86);
      holder.curY = clamp(prevBallY + (holder.curY - prevBallY) * (1 - pull * 0.65), 12, 88);
    }
    matchLiveState.ambientPassCooldown = 1;
  }

  // 6. 守備側の連動プレス（1st DF: 正面寄せ、2nd DF: パスコース切り、3rd DF: ボールサイド絞り）
  const ballX = holder ? holder.curX : targetBallX;
  const ballY = holder ? holder.curY : targetBallY;
  const pressGoalX = isHomeAtk ? 96 : 4;
  const defSorted = defTokens
    .filter(t => !t.isGk)
    .slice()
    .sort((a, b) => Math.hypot(a.curX - ballX, a.curY - ballY) - Math.hypot(b.curX - ballX, b.curY - ballY));

  const firstDef = defSorted[0] || null;
  if (firstDef) {
    const gx = pressGoalX - ballX;
    const gy = 50 - ballY;
    const gl = Math.hypot(gx, gy) || 1;
    const px = clamp(ballX + (gx / gl) * 3.8, 11, 89);
    const py = clamp(ballY + (gy / gl) * 3.8, 10, 90);
    firstDef.curX = clamp(firstDef.curX + (px - firstDef.curX) * 0.78, 11, 89);
    firstDef.curY = clamp(firstDef.curY + (py - firstDef.curY) * 0.78, 10, 90);
  }
  const secondDef = defSorted[1] || null;
  const nearestSupport = atkSupports[0] || null;
  if (secondDef && nearestSupport) {
    const cx = clamp((ballX + nearestSupport.curX) * 0.5, 11, 89);
    const cy = clamp((ballY + nearestSupport.curY) * 0.5, 10, 90);
    secondDef.curX = clamp(secondDef.curX + (cx - secondDef.curX) * 0.58, 11, 89);
    secondDef.curY = clamp(secondDef.curY + (cy - secondDef.curY) * 0.58, 10, 90);
  }
  const thirdDef = defSorted[2] || null;
  if (thirdDef) {
    const sx = clamp(thirdDef.curX + (ballX - thirdDef.curX) * 0.22, 11, 89);
    const sy = clamp(thirdDef.curY + (ballY - thirdDef.curY) * 0.28, 10, 90);
    thirdDef.curX = sx;
    thirdDef.curY = sy;
  }

  // 2D DOM反映
  allTokens.forEach(t => {
    if (!t.el) return;
    const rc = toRenderedPitchCoord(t.curX, t.curY);
    t.el.style.left = `${rc.x}%`;
    t.el.style.top = `${rc.y}%`;
  });

  matchLiveState.lastBallX = ballX;
  matchLiveState.lastBallY = ballY;

  const ballEl = typeof document !== 'undefined' ? document.getElementById('match-pitch-ball') : null;
  if (ballEl) {
    const bc = toRenderedPitchCoord(ballX, ballY);
    ballEl.style.left = `${bc.x}%`;
    ballEl.style.top = `${bc.y}%`;
  }
  const svgEl = typeof document !== 'undefined' ? document.getElementById('match-pitch-svg') : null;
  if (svgEl) svgEl.innerHTML = '';

  syncMatchPitch3dFrame({
    fromX: prevBallX,
    fromY: prevBallY,
    arcHeight: shouldPass ? 0.12 : 0.03,
    durationMs: Math.max(480, Math.round((stepDurMs || 520) * (shouldPass ? 1.35 : 1.05))),
    showTrail: false,
    isDribble: !shouldPass,
    cameraMode: 'ambient'
  });
}

/**
 * 台本ベースのハイライトシーンを単一 rAF クロックで等速（倍速係数連動）再生する
 */
function playHighlightScriptPlayer(ev, onComplete) {
  if (typeof _simPitchRafId !== 'undefined' && _simPitchRafId) {
    if (typeof onComplete === 'function') onComplete();
    return;
  }
  stopHighlightScriptPlayer();
  if (!ev) {
    if (typeof onComplete === 'function') onComplete();
    return;
  }

  const seamlessFrom = {
    ballX: typeof matchLiveState.lastBallX === 'number' ? matchLiveState.lastBallX : 50,
    ballY: typeof matchLiveState.lastBallY === 'number' ? matchLiveState.lastBallY : 50,
    homePos: (matchLiveState.homeBaseTokens || []).map(t => ({
      x: t ? (t.curX ?? t.baseX) : 50,
      y: t ? (t.curY ?? t.baseY) : 50
    })),
    awayPos: (matchLiveState.awayBaseTokens || []).map(t => ({
      x: t ? (t.curX ?? t.baseX) : 50,
      y: t ? (t.curY ?? t.baseY) : 50
    }))
  };

  const script = buildHighlightScript(ev, {
    homeTokens: matchLiveState.homeBaseTokens,
    awayTokens: matchLiveState.awayBaseTokens,
    homeClub: matchLiveState.matchData && matchLiveState.matchData.homeClub,
    awayClub: matchLiveState.matchData && matchLiveState.matchData.awayClub,
    seamlessFrom
  });

  matchLiveState.highlightActive = true;
  matchLiveState.highlightScript = script;

  const playMatchSfx = (key, opts) => {
    if (typeof SoundEngine !== 'undefined' && SoundEngine && typeof SoundEngine.playSfx === 'function') {
      SoundEngine.playSfx(key, opts);
    }
  };

  const mdNow = matchLiveState.matchData;
  const isHomeGoal = ev.side === 'home';
  const isPlayerGoal = Boolean(
    (isHomeGoal && mdNow?.homeClub?.isPlayer)
    || (!isHomeGoal && mdNow?.awayClub?.isPlayer)
  );
  const firedCueIdx = new Set();
  let sceneT = 0;
  let lastTs = 0;
  let handoffToGoalCard = false;

  const renderFrameAt = (t) => {
    const frame = evaluateHighlightScriptAt(script, t);
    applyHighlightFrameTo2dDom(frame);
    if (matchLiveState.pitchViewMode === '3d'
      && typeof Stadium3DViewer !== 'undefined'
      && Stadium3DViewer
      && typeof Stadium3DViewer.applyMatchScriptFrame === 'function') {
      const to3dList = (list) => (list || []).map((p) => {
        const rc = toRenderedPitchCoord(p.x, p.y);
        const swapped = isMatchSidesSwapped();
        return {
          ...p,
          x: rc.x,
          y: rc.y,
          vx: swapped ? -p.vx : p.vx,
          vy: swapped ? -p.vy : p.vy
        };
      });
      const bSwapped = isMatchSidesSwapped();
      const bX = bSwapped ? (100 - frame.ball.x) : frame.ball.x;
      const bY = bSwapped ? (100 - frame.ball.y) : frame.ball.y;
      const tf = frame.ball.trailFrom
        ? [bSwapped ? (100 - frame.ball.trailFrom[0]) : frame.ball.trailFrom[0], bSwapped ? (100 - frame.ball.trailFrom[1]) : frame.ball.trailFrom[1]]
        : null;
      const tt = frame.ball.trailTo
        ? [bSwapped ? (100 - frame.ball.trailTo[0]) : frame.ball.trailTo[0], bSwapped ? (100 - frame.ball.trailTo[1]) : frame.ball.trailTo[1]]
        : null;
      const camFocusX = bSwapped ? (100 - frame.camera.focusX) : frame.camera.focusX;
      const camFocusY = bSwapped ? (100 - frame.camera.focusY) : frame.camera.focusY;
      Stadium3DViewer.applyMatchScriptFrame({
        playerSide: getMatchPlayerSide(),
        sidesSwapped: isMatchSidesSwapped(),
        homePlayers: to3dList(frame.homePlayers),
        awayPlayers: to3dList(frame.awayPlayers),
        ball: {
          ...frame.ball,
          x: bX,
          y: bY,
          vx: bSwapped ? -frame.ball.vx : frame.ball.vx,
          vy: bSwapped ? -frame.ball.vy : frame.ball.vy,
          trailFrom: tf,
          trailTo: tt
        },
        camera: {
          mode: frame.camera.mode,
          focusX: camFocusX,
          focusY: camFocusY
        }
      });
    }
    matchLiveState.lastBallX = clamp(frame.ball.x, 2, 98);
    matchLiveState.lastBallY = clamp(frame.ball.y, 4, 96);
  };

  const processCues = (curT) => {
    for (let i = 0; i < script.cues.length; i++) {
      if (firedCueIdx.has(i)) continue;
      const cue = script.cues[i];
      if (curT < cue.t) continue;
      firedCueIdx.add(i);

      if (cue.type === 'kick') {
        playMatchSfx('sfx_kick', { volumeScale: cue.vol || 0.7 });
      } else if (cue.type === 'goal_impact') {
        if (ev.side === 'home') {
          matchLiveState.liveHomeScore += 1;
          matchLiveState.liveHomeShots += 1;
          matchLiveState.liveHomeOnTarget += 1;
        } else {
          matchLiveState.liveAwayScore += 1;
          matchLiveState.liveAwayShots += 1;
          matchLiveState.liveAwayOnTarget += 1;
        }
        const shEl = document.getElementById('match-live-score-home');
        const saEl = document.getElementById('match-live-score-away');
        if (shEl) shEl.textContent = matchLiveState.liveHomeScore;
        if (saEl) saEl.textContent = matchLiveState.liveAwayScore;
        if (typeof updateMatchLiveScoreboardBanner === 'function') updateMatchLiveScoreboardBanner();
        appendLiveCommentary(`${ev.minute}'`, ev.text, 'ev-goal');

        const pitchGoalEl = document.getElementById('match-2d-pitch');
        if (pitchGoalEl) {
          const visualRightGoal = isHomeGoal !== isMatchSidesSwapped();
          const netTarget = pitchGoalEl.querySelector(visualRightGoal ? '.pitch-goal-net.right' : '.pitch-goal-net.left');
          if (netTarget) {
            netTarget.classList.remove('is-net-hit');
            void netTarget.offsetWidth;
            netTarget.classList.add('is-net-hit');
          }
        }
        if (matchLiveState.pitchViewMode === '3d'
          && typeof Stadium3DViewer !== 'undefined'
          && Stadium3DViewer
          && typeof Stadium3DViewer.triggerMatchGoalFx === 'function') {
          const gp = cue.pitchPos || { x: isHomeGoal ? 100.5 : -0.5, y: 50 };
          const bSwapped = isMatchSidesSwapped();
          const goalActor = ev.actor || null;
          Stadium3DViewer.triggerMatchGoalFx(
            bSwapped ? (100 - gp.x) : gp.x,
            bSwapped ? (100 - gp.y) : gp.y,
            ev.side,
            {
              number: goalActor && goalActor.squadNumber,
              name: goalActor && goalActor.name,
              durationMs: 5200
            }
          );
        }
        if (isPlayerGoal) {
          playMatchSfx('sfx_goal_cheer', {
            delayMs: 20,
            volumeScale: isHomeGoal ? 1.12 : 0.92,
            isHomeGoal,
            isDramatic: Boolean(ev.isDramaticFullscreen)
          });
          if (ev.isDramaticFullscreen && isHomeGoal) {
            playMatchSfx('sfx_applause', { delayMs: 320, volumeScale: 0.72 });
          }
        } else {
          playMatchSfx('sfx_goal_cheer', {
            delayMs: 30,
            volumeScale: isHomeGoal ? 1.0 : 0.9,
            isHomeGoal,
            isDramatic: Boolean(ev.isDramaticFullscreen)
          });
        }
      } else if (cue.type === 'save_impact') {
        if (ev.side === 'home') {
          matchLiveState.liveHomeShots += 1;
          matchLiveState.liveHomeOnTarget += 1;
        } else {
          matchLiveState.liveAwayShots += 1;
          matchLiveState.liveAwayOnTarget += 1;
        }
        appendLiveCommentary(`${ev.minute}'`, ev.text, 'ev-save');
        playMatchSfx('sfx_applause', { delayMs: 40, volumeScale: 0.72 });
      } else if (cue.type === 'shot_miss') {
        if (ev.side === 'home') matchLiveState.liveHomeShots += 1;
        else matchLiveState.liveAwayShots += 1;
        appendLiveCommentary(`${ev.minute}'`, ev.text, '');
        playMatchSfx('sfx_crowd_groan', { delayMs: 50, volumeScale: 0.55 });
      } else if (cue.type === 'show_goal_card') {
        handoffToGoalCard = true;
      }
    }
  };

  const stepRaf = (ts) => {
    if (!matchLiveState.highlightActive || matchLiveState.highlightScript !== script) return;
    if (!['FIRST_HALF', 'SECOND_HALF', 'EXTRA_FIRST_HALF', 'EXTRA_SECOND_HALF'].includes(matchLiveState.status)) {
      stopHighlightScriptPlayer();
      return;
    }
    const rawDt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    const sp = matchLiveState.speed === 4 ? 4 : (matchLiveState.speed === 2 ? 2 : 1);
    const speedMult = sp === 4 ? 2.1 : (sp === 2 ? 1.55 : 1.0);
    sceneT += rawDt * speedMult;

    renderFrameAt(sceneT);
    processCues(sceneT);

    if (handoffToGoalCard) {
      matchLiveState.highlightRafId = null;
      matchLiveState.highlightActive = false;
      matchLiveState.highlightScript = null;
      presentMatchGoalSequence(ev);
      return;
    }

    if (sceneT >= script.durationSec) {
      matchLiveState.highlightRafId = null;
      matchLiveState.highlightActive = false;
      matchLiveState.highlightScript = null;
      if (typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer && typeof Stadium3DViewer.clearMatchScriptMode === 'function') {
        Stadium3DViewer.clearMatchScriptMode('ambient');
      }
      // 暗転せず、セーブ・枠外後のリスタート（守備側GK/DF保持）へシームレスに引き継ぐ
      matchLiveState.ambientPossSide = ev.side === 'home' ? 'away' : 'home';
      matchLiveState.ambientPossRemain = randInt(4, 7);
      matchLiveState.ambientHolderId = null;
      matchLiveState.ambientPassCooldown = 1;
      animateAmbientPitchStep(matchLiveState.minute, 520);
      if (typeof onComplete === 'function') onComplete();
      return;
    }

    matchLiveState.highlightRafId = requestAnimationFrame(stepRaf);
  };

  // セットプレー（CK/FK/PK）も含め暗転なしでシームレスに突入
  renderFrameAt(0);
  lastTs = 0;
  matchLiveState.highlightRafId = requestAnimationFrame(stepRaf);
}

/**
 * 3Dスタジアム試合表示へ現在の22選手・ボール・弾道を同期する
 */
function setMatch3dLoadingState(isLoading, pitchEl) {
  const active = Boolean(isLoading);
  const pEl = pitchEl || document.getElementById('match-2d-pitch');
  if (pEl) pEl.classList.toggle('is-3d-loading', active);
  const phaseEl = document.getElementById('match-phase-pitch');
  if (phaseEl) phaseEl.classList.toggle('is-3d-loading', active);
  const modalEl = document.getElementById('match-event-modal');
  if (modalEl) modalEl.classList.toggle('is-3d-loading', active);
}

function setMatchPrematchIntroUiState(isActive) {
  const active = Boolean(isActive);
  const modalEl = document.getElementById('match-event-modal');
  if (modalEl) modalEl.classList.toggle('is-prematch-intro', active);
  const phaseEl = document.getElementById('match-phase-pitch');
  if (phaseEl) phaseEl.classList.toggle('is-prematch-intro', active);
  const hudEl = document.getElementById('match-prematch-cinematic-hud');
  if (hudEl) {
    hudEl.classList.toggle('hidden', !active);
    if (!active) hudEl.classList.remove('is-lineup-cut');
  }
  const lineupEl = document.getElementById('match-intro-lineup-stage');
  if (!active && lineupEl) {
    lineupEl.classList.add('hidden');
    lineupEl.innerHTML = '';
  }
  if (!active) {
    const barEl = document.getElementById('match-intro-progress-bar');
    if (barEl) barEl.style.transform = 'scaleX(0)';
    const capEl = document.getElementById('match-intro-caption');
    if (capEl) capEl.classList.remove('is-hidden-cut');
  }
}

function resolveMatchIntroFocusTarget(matchData) {
  const md = matchData || (matchLiveState && matchLiveState.matchData) || null;
  const playerSide = getMatchPlayerSide();
  const focusClub = playerSide === 'away' ? (md && md.awayClub) : (md && md.homeClub);
  const tokens = playerSide === 'away'
    ? (matchLiveState && matchLiveState.awayBaseTokens) || []
    : (matchLiveState && matchLiveState.homeBaseTokens) || [];
  const capId = (focusClub && focusClub.roles && focusClub.roles.captainId) ? String(focusClub.roles.captainId) : null;

  let bestIdx = -1;
  let isCaptainTarget = false;
  if (capId) {
    const capIdx = tokens.findIndex(t => t && !t.isGk && t.player && t.player.id != null && String(t.player.id) === capId);
    if (capIdx >= 0) {
      bestIdx = capIdx;
      isCaptainTarget = true;
    }
  }
  if (bestIdx < 0) {
    let bestOvr = -1;
    tokens.forEach((t, idx) => {
      if (!t || t.isGk) return;
      const ovr = Number((t.player && t.player.ovr) || 0);
      if (ovr > bestOvr) {
        bestOvr = ovr;
        bestIdx = idx;
      }
    });
  }
  if (bestIdx < 0 && tokens.length > 0) bestIdx = Math.min(1, tokens.length - 1);

  const chosenTok = bestIdx >= 0 ? tokens[bestIdx] : null;
  const p = chosenTok && chosenTok.player;
  const rawName = p && p.name ? String(p.name).trim() : '';
  const num = p ? (p.squadNumber || bestIdx + 1) : (bestIdx + 1);
  const pos = (p && (p.mainPos || p.pos)) || (chosenTok && typeof getPitchTokenRole === 'function' ? getPitchTokenRole(chosenTok) : '');
  return {
    focusSide: playerSide,
    focusIndex: bestIdx >= 0 ? bestIdx : null,
    playerName: rawName || `#${num}`,
    number: num,
    posLabel: String(pos || '').toUpperCase(),
    isCaptain: isCaptainTarget,
    clubName: (focusClub && focusClub.name) || ''
  };
}

function getShortDisplayPlayerName(rawName) {
  const s = String(rawName || '').trim();
  if (!s) return '';
  if (s.includes('・')) return s.split('・').pop().trim();
  if (s.includes(' ')) return s.split(' ').pop().trim();
  return s;
}

function collectClubBenchPlayersForIntro(club, starterTokens) {
  if (!club || !Array.isArray(club.players)) return [];
  const starterIdSet = new Set(
    (starterTokens || [])
      .map(t => (t && t.player && t.player.id != null) ? String(t.player.id) : null)
      .filter(Boolean)
  );
  const posOrder = { GK: 0, CB: 1, LB: 2, RB: 2, LWB: 2, RWB: 2, SB: 2, DM: 3, CM: 4, LM: 4, RM: 4, SM: 4, AM: 5, LW: 6, RW: 6, WG: 6, CF: 7, ST: 7 };
  const avail = club.players.filter(p => {
    if (!p || p.isRetired) return false;
    if (p.loanStatus && p.loanStatus.isLoanOut) return false;
    if (p.id != null && starterIdSet.has(String(p.id))) return false;
    if (p.injuryDays && p.injuryDays > 0) return false;
    return true;
  });
  const flaggedBench = avail.filter(p => p.isBench !== false);
  const pool = flaggedBench.length > 0 ? flaggedBench : avail;
  return pool
    .slice()
    .sort((a, b) => {
      const pa = posOrder[String(a.mainPos || a.pos || 'CM').toUpperCase()] ?? 4;
      const pb = posOrder[String(b.mainPos || b.pos || 'CM').toUpperCase()] ?? 4;
      if (pa !== pb) return pa - pb;
      return (Number(b.ovr) || 0) - (Number(a.ovr) || 0);
    })
    .slice(0, 9);
}

function buildPrematchLineupBoardHtml(club, tokens, kitSide, gkKitSide, broadcastTheme, sideKey) {
  if (!club) return '';
  const esc = (typeof escapeHtml === 'function')
    ? escapeHtml
    : (v => String(v || '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])));

  const formationKey = club.formation || '4-3-3';
  const fDef = (typeof getClubFormationDef === 'function') ? getClubFormationDef(club) : null;
  const presetCoords = (typeof CLUB_DETAIL_FORMATION_COORDS !== 'undefined' && CLUB_DETAIL_FORMATION_COORDS[formationKey])
    ? CLUB_DETAIL_FORMATION_COORDS[formationKey]
    : null;
  const capId = (club.roles && club.roles.captainId != null) ? String(club.roles.captainId) : null;

  const teamPri = (kitSide && kitSide.primary) || '#2ecc71';
  const teamSec = (kitSide && kitSide.secondary) || '#ffffff';
  const teamFg = (typeof getContrastTextColor === 'function') ? getContrastTextColor(teamPri) : '#ffffff';
  const gkPri = (gkKitSide && gkKitSide.primary) || '#f1c40f';
  const gkSec = (gkKitSide && gkKitSide.secondary) || '#111827';
  const gkFg = (typeof getContrastTextColor === 'function') ? getContrastTextColor(gkPri) : '#111827';

  // 先発11名の座標を抽出し、GK（下 y大）から FW（上 y小）へ1ラインずつクラスタリング
  const rawNodes = (tokens || []).slice(0, 11).map((tok, idx) => {
    const p = tok && tok.player;
    const coord = (presetCoords && presetCoords[idx])
      ? presetCoords[idx]
      : (fDef && fDef.slots && fDef.slots[idx]
        ? { x: Number(fDef.slots[idx].x) || 50, y: Number(fDef.slots[idx].y) || 50 }
        : { x: 50, y: 88 - idx * 7 });
    const num = p ? (p.squadNumber || idx + 1) : (idx + 1);
    const shortName = getShortDisplayPlayerName(p && p.name) || `#${num}`;
    const isGk = Boolean((tok && tok.isGk) || idx === 0);
    const isCap = Boolean(capId && p && p.id != null && String(p.id) === capId);
    return {
      idx,
      player: p || null,
      x: Math.max(11, Math.min(89, Number(coord.x) || 50)),
      y: Math.max(12, Math.min(88, Number(coord.y) || 50)),
      num,
      shortName,
      isGk,
      isCap
    };
  });

  // y降順（GK→DF→MF→FW）に並べて1ライン（y差 11.5以内）単位で0.44秒ずつ遅延を割り当て
  const byLine = rawNodes.slice().sort((a, b) => b.y - a.y);
  const lineGroups = [];
  byLine.forEach((node) => {
    const lastGrp = lineGroups[lineGroups.length - 1];
    if (!lastGrp || Math.abs(lastGrp.anchorY - node.y) > 11.5) {
      lineGroups.push({ anchorY: node.y, items: [node] });
    } else {
      lastGrp.items.push(node);
    }
  });
  const lineDelayMap = new Map();
  lineGroups.forEach((grp, lineIdx) => {
    const dSec = (0.22 + lineIdx * 0.44).toFixed(2);
    grp.items.forEach((node) => lineDelayMap.set(node.idx, dSec));
  });
  const footerDelaySec = (0.24 + lineGroups.length * 0.44).toFixed(2);

  const nodesHtml = rawNodes.map((n) => {
    const bg = n.isGk ? gkPri : teamPri;
    const fg = n.isGk ? gkFg : teamFg;
    const sec = n.isGk ? gkSec : teamSec;
    const delay = lineDelayMap.get(n.idx) || '0.22';
    const capHtml = n.isCap ? '<span class="lu-cap-dot mono" aria-label="主将">C</span>' : '';
    const avatarHtml = (n.player && typeof getPlayerAvatarHtml === 'function')
      ? getPlayerAvatarHtml(n.player, club, 'lu-avatar-canvas', 48)
      : '';
    return `
      <div class="lu-player-node" style="--lu-x:${n.x}%;--lu-y:${n.y}%;--lu-delay:${delay}s;--lu-node-bg:${esc(bg)};--lu-node-fg:${esc(fg)};--lu-node-sec:${esc(sec)};">
        <div class="lu-avatar-wrap">
          ${avatarHtml}
          <span class="lu-num-badge mono">${esc(n.num)}</span>
          ${capHtml}
        </div>
        <span class="lu-player-name">${esc(n.shortName)}</span>
      </div>
    `;
  }).join('');

  const benchList = collectClubBenchPlayersForIntro(club, tokens);
  const benchHtml = benchList.length > 0
    ? benchList.map((bp, bi) => {
        const bNum = bp.squadNumber || (12 + bi);
        const bName = getShortDisplayPlayerName(bp.name) || `#${bNum}`;
        return `<span class="lu-bench-item"><span class="lu-bench-num mono">${esc(bNum)}</span><span>${esc(bName)}</span></span>`;
      }).join('')
    : '<span class="lu-bench-item">-</span>';

  const mgrName = (club.manager && club.manager.name) ? String(club.manager.name) : '—';
  const embHtml = typeof getClubEmblemSvg === 'function' ? getClubEmblemSvg(club, 26, 'lu-emblem-svg') : '';
  const sideLabel = sideKey === 'away' ? 'AWAY STARTING XI' : 'HOME STARTING XI';
  const compCode = (broadcastTheme && broadcastTheme.compCode) ? String(broadcastTheme.compCode) : '';

  return `
    <div class="lu-board" style="--lu-team-pri:${esc(teamPri)};--lu-team-sec:${esc(teamSec)};">
      <div class="lu-header-wrap">
        <div class="lu-header">
          <div class="lu-header-left">
            <span class="lu-comp-tag mono">${esc(compCode)}</span>
            <span class="lu-kit-bar" aria-hidden="true"></span>
            <span class="lu-emblem">${embHtml}</span>
            <div class="lu-club-meta">
              <div class="lu-club-name">${esc(club.name || '')}</div>
              <div class="lu-side-sub mono">${sideLabel}</div>
            </div>
          </div>
          <div class="lu-header-right">
            <span class="lu-formation-box mono">${esc(formationKey)}</span>
          </div>
        </div>
        <div class="lu-header-subbar mono">${esc(compCode || 'MATCHDAY')} · ${sideKey === 'away' ? 'AWAY' : 'HOME'}</div>
      </div>

      <div class="lu-pitch-map">
        <svg class="lu-pitch-lines-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <rect x="2" y="2" width="96" height="96" fill="none" stroke="#ffffff" stroke-width="0.6"/>
          <line x1="2" y1="50" x2="98" y2="50" stroke="#ffffff" stroke-width="0.5"/>
          <circle cx="50" cy="50" r="11" fill="none" stroke="#ffffff" stroke-width="0.5"/>
          <rect x="22" y="81" width="56" height="17" fill="none" stroke="#ffffff" stroke-width="0.55"/>
          <rect x="36" y="91" width="28" height="7" fill="none" stroke="#ffffff" stroke-width="0.5"/>
          <rect x="22" y="2" width="56" height="17" fill="none" stroke="#ffffff" stroke-width="0.45"/>
        </svg>
        ${nodesHtml}
      </div>

      <div class="lu-footer" style="--lu-footer-delay:${footerDelaySec}s;">
        <div class="lu-bench-row">
          <span class="lu-footer-label mono">SUBS</span>
          <div class="lu-bench-list">${benchHtml}</div>
        </div>
        <div class="lu-mgr-row">
          <span class="lu-footer-label mono">MANAGER</span>
          <span class="lu-mgr-name">${esc(mgrName)}</span>
        </div>
      </div>
    </div>
  `;
}

function updateMatchPrematchIntroCutUi(cutIndex, meta) {
  const hudEl = document.getElementById('match-prematch-cinematic-hud');
  const lineupEl = document.getElementById('match-intro-lineup-stage');
  const capEl = document.getElementById('match-intro-caption');
  const compPillEl = document.getElementById('match-intro-comp-pill');
  const titleEl = document.getElementById('match-intro-title');
  const subEl = document.getElementById('match-intro-sub');
  if (!hudEl || !capEl || !titleEl || !subEl) return;

  const isLineupCut = (cutIndex === 2 || cutIndex === 3);
  hudEl.classList.toggle('is-lineup-cut', isLineupCut);

  if (isLineupCut && lineupEl) {
    capEl.classList.add('is-hidden-cut');
    lineupEl.classList.remove('hidden');
    lineupEl.innerHTML = cutIndex === 2 ? (meta.homeLineupHtml || '') : (meta.awayLineupHtml || '');
    if (typeof renderAvatarCanvases === 'function') {
      renderAvatarCanvases(lineupEl);
    }
    return;
  }

  if (lineupEl) {
    lineupEl.classList.add('hidden');
    lineupEl.innerHTML = '';
  }

  if (cutIndex >= 4) {
    capEl.classList.add('is-hidden-cut');
    return;
  }

  capEl.classList.remove('is-hidden-cut');
  if (compPillEl) {
    compPillEl.textContent = (meta.broadcastTheme && meta.broadcastTheme.compCode) || '';
  }
  if (cutIndex === 0) {
    titleEl.textContent = meta.venueText || meta.compText || 'MATCHDAY';
    subEl.textContent = [meta.compText, meta.attendanceText].filter(Boolean).join(' · ');
  } else if (cutIndex === 1) {
    titleEl.textContent = `${meta.homeName}  vs  ${meta.awayName}`;
    subEl.textContent = `${meta.homeFormation}  ·  ${meta.awayFormation}`;
  }
}

function cancelMatchPrematchIntro() {
  matchLiveState.prematchIntroToken = (matchLiveState.prematchIntroToken || 0) + 1;
  matchLiveState.prematchIntroActive = false;
  matchLiveState.prematchIntroAdvanceFn = null;
  matchLiveState.prematchIntroFinishFn = null;
  if (matchLiveState.prematchIntroFallbackId) {
    clearTimeout(matchLiveState.prematchIntroFallbackId);
    matchLiveState.prematchIntroFallbackId = null;
  }
  setMatchPrematchIntroUiState(false);
  if (typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer && typeof Stadium3DViewer.skipMatchPrematchIntro === 'function') {
    Stadium3DViewer.skipMatchPrematchIntro({ silent: true });
  }
}

function syncMatchPitch3dFrame(options = {}) {
  if (typeof Stadium3DViewer === 'undefined' || !Stadium3DViewer || typeof Stadium3DViewer.updateMatchState !== 'function') {
    return;
  }
  if (matchLiveState.pitchViewMode !== '3d') return;
  const mdRef = matchLiveState && matchLiveState.matchData;
  const simF0 = (
    matchLiveState.minute === 0
    && mdRef
    && mdRef._simResult
    && Array.isArray(mdRef._simResult.frames)
    && mdRef._simResult.frames.length > 0
    && Array.isArray(mdRef._simResult.frames[0].p)
    && mdRef._simResult.frames[0].p.length >= 22
  ) ? mdRef._simResult.frames[0] : null;
  const simPitchW = (typeof SimPitchEngine !== 'undefined' && SimPitchEngine && SimPitchEngine.PITCH_W) ? SimPitchEngine.PITCH_W : 105;
  const simPitchH = (typeof SimPitchEngine !== 'undefined' && SimPitchEngine && SimPitchEngine.PITCH_H) ? SimPitchEngine.PITCH_H : 68;
  const toPayloadList = (tokens, clubObj, sideOffset = 0) => {
    const capId = (clubObj && clubObj.roles && clubObj.roles.captainId) ? String(clubObj.roles.captainId) : null;
    const list = (tokens || []).map((t, idx) => {
      let rawX = t.curX;
      let rawY = t.curY;
      // 試合開始前（0分）：SimPitchEngine の実フォーメーション＆先攻後攻キックオフ初期配置（frames[0]）をそのまま使用
      if (simF0 && simF0.p[sideOffset + idx]) {
        const sp = simF0.p[sideOffset + idx];
        if (typeof sp[0] === 'number' && typeof sp[1] === 'number') {
          rawX = clamp((sp[0] / simPitchW) * 100, 0, 100);
          rawY = clamp((sp[1] / simPitchH) * 100, 0, 100);
        }
      }
      const c = toRenderedPitchCoord(rawX, rawY);
      const p = t.player;
      const rawName = p && p.name ? String(p.name).trim() : '';
      const shortName = rawName.includes('・') ? rawName.split('・').pop() : (rawName.includes(' ') ? rawName.split(' ').pop() : rawName);
      const role = typeof getPitchTokenRole === 'function' ? getPitchTokenRole(t) : 'CM';
      const appearance = resolvePlayer3dAppearance(p);
      return {
        x: c.x,
        y: c.y,
        number: p ? (p.squadNumber || idx + 1) : (idx + 1),
        name: shortName,
        role,
        isCaptain: Boolean(capId && p && p.id != null && String(p.id) === capId),
        skinColor: appearance.skinColor,
        hairColor: appearance.hairColor,
        hairStyle: appearance.hairStyle,
        facialHair: appearance.facialHair,
        accessories: appearance.accessories,
        browStyle: appearance.browStyle,
        bootColor: appearance.bootColor,
        sleeveStyle: appearance.sleeveStyle,
        innerShorts: Boolean(appearance.innerShorts),
        wristTape: appearance.wristTape,
        wristTapeColor: appearance.wristTapeColor,
        headband: Boolean(appearance.headband),
        headbandColor: appearance.headbandColor,
        heightScale: appearance.heightScale,
        isBald: Boolean(appearance.isBald),
        preferredFoot: (p && p.preferredFoot) ? p.preferredFoot : 'Right',
        isGk: Boolean(t.isGk),
        sentOff: Boolean(t.sentOff),
        isActive: Boolean(t.el && t.el.classList.contains('active-actor')),
        isAssister: Boolean(t.el && t.el.classList.contains('is-assister'))
      };
    });
    if (list.length > 1 && !list.some(item => item.isCaptain)) {
      list[1].isCaptain = true;
    }
    return list;
  };
  const speed = Math.max(1, Number(matchLiveState.speed) || 1);
  const baseDur = speed === 4 ? 140 : (speed === 2 ? 280 : 560);
  const rawFromX = typeof options.fromX === 'number' ? options.fromX : matchLiveState.lastBallX;
  const rawFromY = typeof options.fromY === 'number' ? options.fromY : matchLiveState.lastBallY;
  const fromC = toRenderedPitchCoord(rawFromX, rawFromY);
  const toC = toRenderedPitchCoord(matchLiveState.lastBallX, matchLiveState.lastBallY);
  Stadium3DViewer.updateMatchState({
    immediate: Boolean(options.immediate),
    cameraMode: options.cameraMode || 'ambient',
    playerSide: getMatchPlayerSide(),
    sidesSwapped: isMatchSidesSwapped(),
    homePlayers: toPayloadList(matchLiveState.homeBaseTokens, mdRef && mdRef.homeClub, 0),
    awayPlayers: toPayloadList(matchLiveState.awayBaseTokens, mdRef && mdRef.awayClub, 11),
    ball: options.ball || {
      fromX: fromC.x,
      fromY: fromC.y,
      toX: toC.x,
      toY: toC.y,
      arcHeight: typeof options.arcHeight === 'number' ? options.arcHeight : 0.22,
      durationMs: options.durationMs || baseDur,
      showTrail: Boolean(options.showTrail),
      trailColor: options.trailColor || '#ffffff',
      isGoal: Boolean(options.isGoal),
      isShot: Boolean(options.isShot),
      isDribble: Boolean(options.isDribble),
      scoringSide: options.scoringSide || null
    }
  });
}

function getMatchPlayerSide() {
  const md = matchLiveState && matchLiveState.matchData;
  if (md && md.awayClub && md.awayClub.isPlayer && !(md.homeClub && md.homeClub.isPlayer)) {
    return 'away';
  }
  return 'home';
}

/**
 * 試合の大会・節・カード種別・季節に応じて 3D スタジアムの時間帯（day / evening / night）を自動決定する
 */
function resolveMatchTimePreset(matchData) {
  const md = matchData || {};
  const meta = typeof resolveMatchCompetitionMeta === 'function'
    ? resolveMatchCompetitionMeta(md)
    : { compKey: String(md.compKey || 'd1'), compLabel: '' };
  const compKey = String(meta.compKey || md.compKey || 'd1');
  const title = String(md.compTitle || md.title || '');
  const curDay = typeof getCurrentCalendarDay === 'function' ? getCurrentCalendarDay() : null;
  const roundKey = String(md.roundKey || (curDay && curDay.cupRoundKey) || '').toUpperCase();
  const month = Number((curDay && curDay.month) || md.month || 9);
  const dayOfWeek = (curDay && typeof curDay.dayOfWeek === 'number') ? curDay.dayOfWeek : 6; // 0:日, 6:土
  const weekNum = Number(md.week || (typeof gameState !== 'undefined' && gameState && gameState.currentWeek) || 1) || 1;
  const seasonNum = Number((typeof gameState !== 'undefined' && gameState && gameState.season) || 1) || 1;

  // 試合ごとの決定論的ハッシュ（0..99）
  const homeId = String((md.homeClub && md.homeClub.id) || md.homeId || '');
  const awayId = String((md.awayClub && md.awayClub.id) || md.awayId || '');
  const seedStr = `${seasonNum}|${compKey}|${weekNum}|${roundKey}|${homeId}|${awayId}`;
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const roll = (h >>> 0) % 100;

  // 1. 欧州大会（ECT / EPC / ECS）：ナイター中心、一部夕暮れ
  const isEuroComp = compKey === 'championsCup' || compKey === 'europaCup' || compKey === 'conferenceCup';
  if (isEuroComp) {
    const isLateEuro = roundKey === 'QF' || roundKey === 'SF' || roundKey === 'FINAL'
      || /(?:準々決勝|準決勝|決勝)/.test(title);
    if (isLateEuro) return 'night';
    return roll < 76 ? 'night' : 'evening';
  }

  // 2. プレシーズン（WCT）：夏のデーゲーム中心、決勝のみ夕暮れ
  if (compKey === 'preseasonCup' || md.isPreseason) {
    if (roundKey === 'FINAL' || /決勝/.test(title)) return 'evening';
    return roll < 68 ? 'day' : 'evening';
  }

  // 3. 国内カップ戦（E-CUP / L-CUP / EFT）：終盤は夕暮れ〜ナイター
  const isDomesticCup = compKey === 'nationalCup' || compKey === 'leagueCup' || compKey === 'leagueTrophy';
  if (isDomesticCup) {
    const isFinalOrSf = roundKey === 'FINAL' || roundKey === 'SF'
      || (/(?:準決勝|決勝)/.test(title) && !/準々決勝/.test(title));
    if (isFinalOrSf) {
      // 決勝・準決勝は格別のナイターまたは夕暮れ
      return (roundKey === 'FINAL' || roll < 72) ? 'night' : 'evening';
    }
    const isQf = roundKey === 'QF' || /準々決勝/.test(title);
    if (isQf) {
      return roll < 58 ? 'night' : 'evening';
    }
    const isMidweek = dayOfWeek >= 2 && dayOfWeek <= 4;
    if (isMidweek) {
      return roll < 65 ? 'night' : 'evening';
    }
    return roll < 52 ? 'day' : 'evening';
  }

  // 4. リーグ戦（昇格プレーオフ・ダービー・ビッグマッチ判定）
  const isPlayoff = Boolean(md.isPlayoff) || /プレーオフ/.test(title);
  if (isPlayoff) {
    return (roundKey === 'FINAL' || /決勝/.test(title) || roll < 60) ? 'night' : 'evening';
  }

  const spKind = md.specialContext && md.specialContext.kind ? String(md.specialContext.kind) : '';
  const isBigMatch = Boolean(
    md.isDerby
    || md.isBigMatch
    || spKind === 'derby'
    || spKind === 'top_clash'
    || spKind === 'title_decider'
    || spKind === 'relegation_six_pointer'
  );
  if (isBigMatch) {
    // ダービー・首位決戦・優勝決定戦などは夕暮れまたはナイターで特別感を演出
    return roll < 56 ? 'night' : 'evening';
  }

  // 5. 通常リーグ戦：平日・冬場は夕暮れが多め、週末の春夏秋はデーゲーム中心
  const isMidweek = dayOfWeek >= 2 && dayOfWeek <= 4;
  const isWinter = month === 11 || month === 12 || month === 1 || month === 2;
  if (isMidweek) {
    return isWinter ? (roll < 55 ? 'evening' : 'night') : (roll < 72 ? 'evening' : 'day');
  }
  const dayThreshold = isWinter ? 56 : 70;
  return roll < dayThreshold ? 'day' : 'evening';
}

/**
 * ライブ試合の 2D / 3D ピッチ表示モードを切り替え・マウントする（ロード完了Promise返却）
 */
function syncMatchPitchViewMode(mountOpts = {}) {
  const canUse3d = typeof Stadium3DViewer !== 'undefined'
    && Stadium3DViewer
    && typeof Stadium3DViewer.mount === 'function'
    && (typeof Stadium3DViewer.is3dEnabledBySettings !== 'function' || Stadium3DViewer.is3dEnabledBySettings());

  // 試合観戦は3D専用（WebGL非対応/無効時のみ安全フォールバック）
  matchLiveState.pitchViewMode = canUse3d ? '3d' : '2d';

  const pitchEl = document.getElementById('match-2d-pitch');
  if (!pitchEl) return Promise.resolve(false);
  if (matchLiveState.pitchViewMode === '3d' && canUse3d) {
    const md = matchLiveState.matchData;
    const homeClub = md ? md.homeClub : null;
    const stadiumInfo = (homeClub && typeof getClubStadiumInfo === 'function')
      ? getClubStadiumInfo(homeClub)
      : null;
    const stadiumId = (stadiumInfo && stadiumInfo.id) || 'heritage_ground';
    const kits = matchLiveState.matchKits || (typeof resolveMatchKits === 'function' && md ? resolveMatchKits(md.homeClub, md.awayClub) : null);
    const primaryColor = (kits && kits.home && kits.home.primary) || '#2ecc71';
    const secondaryColor = (kits && kits.home && kits.home.secondary) || '#f39c12';
    const cap = Math.max(1000, Number((stadiumInfo && stadiumInfo.capacity) || 32000));
    const rawAtt = Number((md && (md.attendance || md.matchAttendance)) || 0);
    const attendanceRatio = rawAtt > 0 ? clamp(rawAtt / cap, 0.22, 1.0) : 0.86;
    const timePreset = resolveMatchTimePreset(md);
    const awayClub = md ? md.awayClub : null;
    const homeShortCode = (homeClub && typeof getClubShortCode === 'function')
      ? getClubShortCode(homeClub)
      : ((homeClub && homeClub.name) ? String(homeClub.name).slice(0, 4) : 'HOME');
    const awayShortCode = (awayClub && typeof getClubShortCode === 'function')
      ? getClubShortCode(awayClub)
      : ((awayClub && awayClub.name) ? String(awayClub.name).slice(0, 4) : 'AWAY');
    const homeEmblem = homeClub
      ? (typeof resolveClubEmblemConfig === 'function' ? resolveClubEmblemConfig(homeClub) : (homeClub.emblem || null))
      : null;
    const awayEmblem = awayClub
      ? (typeof resolveClubEmblemConfig === 'function' ? resolveClubEmblemConfig(awayClub) : (awayClub.emblem || null))
      : null;
    const wantPrematchIntro = Boolean(mountOpts && mountOpts.prematchIntro);

    setMatch3dLoadingState(true, pitchEl);
    Stadium3DViewer.setViewMode('3d');
    const mountPromise = Stadium3DViewer.mount(pitchEl, {
      mode: 'match',
      stadiumId,
      timePreset,
      prematchIntro: wantPrematchIntro,
      clubName: (homeClub && homeClub.name) || '',
      homeShortCode,
      awayShortCode,
      homeEmblem,
      awayEmblem,
      homeScore: Number(matchLiveState.liveHomeScore || 0),
      awayScore: Number(matchLiveState.liveAwayScore || 0),
      clockText: matchLiveState.minute ? `${matchLiveState.minute}'` : "00'",
      primaryColor,
      secondaryColor,
      kits,
      attendanceRatio,
      playerSide: getMatchPlayerSide(),
      sidesSwapped: isMatchSidesSwapped()
    }).then((ok) => {
      if (ok) {
        if (matchLiveState.status === 'PENALTY_SHOOTOUT') {
          renderLivePenaltyStage();
        } else {
          syncMatchPitch3dFrame({ immediate: true });
        }
      }
      setMatch3dLoadingState(false, pitchEl);
      return ok;
    }).catch(() => {
      setMatch3dLoadingState(false, pitchEl);
      return false;
    });
    const timeoutPromise = new Promise((resolve) => {
      setTimeout(() => {
        setMatch3dLoadingState(false, pitchEl);
        resolve(false);
      }, 8000);
    });
    return Promise.race([mountPromise, timeoutPromise]);
  } else {
    setMatch3dLoadingState(false, pitchEl);
    if (typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer && typeof Stadium3DViewer.unmount === 'function') {
      Stadium3DViewer.unmount();
    }
    pitchEl.classList.remove('is-3d-active');
    if (matchLiveState.status === 'PENALTY_SHOOTOUT') {
      renderLivePenaltyStage();
    }
    return Promise.resolve(false);
  }
}

/**
 * 交代・レッドカード用の非ブロッキング中継テロップを2Dピッチ下端へ一時表示
 */
function showMatchPitchMiniBanner(ev) {
  const pitchEl = document.getElementById('match-2d-pitch');
  if (!pitchEl || !ev) return;

  let bannerEl = document.getElementById('match-pitch-mini-banner');
  if (!bannerEl) {
    bannerEl = document.createElement('div');
    bannerEl.id = 'match-pitch-mini-banner';
    bannerEl.className = 'match-pitch-mini-banner hidden';
    pitchEl.appendChild(bannerEl);
  }

  if (matchLiveState.miniBannerTimeoutId) {
    clearTimeout(matchLiveState.miniBannerTimeoutId);
    matchLiveState.miniBannerTimeoutId = null;
  }

  const speed = Math.max(1, Number(matchLiveState.speed) || 1);
  const durMs = Math.max(700, Math.round(2200 / Math.sqrt(speed)));
  const clubCode = ev.club && typeof getClubShortCode === 'function' ? getClubShortCode(ev.club) : '';
  const fmtP = (p) => (p ? `${p.squadNumber ? `#${p.squadNumber} ` : ''}${p.name}` : '');

  if (ev.type === 'sub') {
    bannerEl.className = 'match-pitch-mini-banner is-sub';
    bannerEl.innerHTML = `
      <span class="mini-banner-club mono">${escapeGoalHtml(clubCode)}</span>
      <span class="mini-banner-sub-item is-in">
        <svg class="mini-banner-icon" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 2L10.5 8.5H1.5Z" fill="currentColor"/></svg>
        <span class="mini-banner-label mono">IN</span>
        <span class="mini-banner-name text-truncate">${escapeGoalHtml(fmtP(ev.inPlayer || ev.actor))}</span>
      </span>
      <span class="mini-banner-sub-item is-out">
        <svg class="mini-banner-icon" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 10L10.5 3.5H1.5Z" fill="currentColor"/></svg>
        <span class="mini-banner-label mono">OUT</span>
        <span class="mini-banner-name text-truncate">${escapeGoalHtml(fmtP(ev.outPlayer))}</span>
      </span>
    `;
  } else if (ev.type === 'red') {
    bannerEl.className = 'match-pitch-mini-banner is-red';
    bannerEl.innerHTML = `
      <svg class="mini-banner-card-svg" viewBox="0 0 12 16" aria-hidden="true"><rect x="1.5" y="1" width="9" height="14" rx="1.5" fill="#e74c3c"/></svg>
      <span class="mini-banner-red-tag mono">RED CARD</span>
      <span class="mini-banner-club mono">${escapeGoalHtml(clubCode)}</span>
      <span class="mini-banner-name text-truncate">${escapeGoalHtml(fmtP(ev.actor))}</span>
    `;
  } else {
    return;
  }

  bannerEl.classList.remove('hidden');
  matchLiveState.miniBannerTimeoutId = setTimeout(() => {
    bannerEl.classList.add('hidden');
  }, durMs);
}

/**
 * 選手ピンの戦術ロールカテゴリを判定（GK/CB/SB/DM/CM/AM/WG/CF）
 */
function getPitchTokenRole(t) {
  if (!t || t.isGk) return 'GK';
  const raw = String(t.pos || (t.player && (t.player.assignedPos || t.player.primaryPosition || t.player.pos)) || 'CM').toUpperCase();
  if (raw === 'CB') return 'CB';
  if (raw === 'LB' || raw === 'RB' || raw === 'LWB' || raw === 'RWB' || raw === 'SB') return 'SB';
  if (raw === 'DM' || raw === 'CDM') return 'DM';
  if (raw === 'AM' || raw === 'CAM') return 'AM';
  if (raw === 'LW' || raw === 'RW' || raw === 'WG') return 'WG';
  if (raw === 'CF' || raw === 'ST') return 'CF';
  return 'CM';
}

/**
 * 攻撃フェーズ（buildup / between_lines / wing_break / counter）と守備圧縮に応じた22選手の戦術配置を更新
 */
function updateTacticalTeamPositions(attackingSide, phase, flank, ballX, ballY, upcomingAtkEv) {
  const isHomeAtk = attackingSide === 'home';
  const atkTokens = isHomeAtk ? matchLiveState.homeBaseTokens : matchLiveState.awayBaseTokens;
  const defTokens = isHomeAtk ? matchLiveState.awayBaseTokens : matchLiveState.homeBaseTokens;

  // 攻撃方向（ホーム: +1 ➔ 右, アウェイ: -1 ➔ 左）
  const dir = isHomeAtk ? 1 : -1;
  const atkZone = isHomeAtk ? ballX : (100 - ballX); // 攻撃側ゴールから見たボール前進度 (0..100)
  const flankY = flank === 'top' ? 13 : 87;
  const isTopFlank = flank === 'top';
  const toWorldX = (depth) => (isHomeAtk ? clamp(depth, 10, 90) : clamp(100 - depth, 10, 90));

  // 相手DFライン・MFライン・FWラインの深さ（攻撃側ゴール基準 0..100）
  // 攻撃側がボールを持っている間は守備ブロックを押し下げ、両チームが噛み合う基準座標にする
  const oppDefDepth = phase === 'counter'
    ? clamp(Math.max(64, atkZone + 12), 62, 84)
    : (phase === 'buildup'
      ? clamp(Math.max(64, atkZone + 18), 62, 80)
      : clamp(Math.max(70, atkZone + 15), 68, 85));
  const oppMidDepth = clamp(oppDefDepth - 17, 42, 68);
  const oppFwdDepth = clamp(oppMidDepth - 16, 26, 54);

  const oppDefX = toWorldX(oppDefDepth);
  const oppMidX = toWorldX(oppMidDepth);
  const pocketDepth = (oppDefDepth + oppMidDepth) * 0.5; // 相手DFとMFのライン間

  // --- 1. 攻撃側の戦術的ポジショニング（全フェーズで押し上げ、相手各ラインと常時マッチアップ） ---
  let pocketAssigned = false;
  atkTokens.forEach((t) => {
    if (t.sentOff) return;
    const role = getPitchTokenRole(t);
    const isSameFlank = (isTopFlank && t.baseY < 50) || (!isTopFlank && t.baseY >= 50);

    if (role === 'GK') {
      t.curX = toWorldX(clamp(6 + atkZone * 0.06, 6, 12));
      t.curY = 50 + (ballY - 50) * 0.12;
    } else if (phase === 'counter') {
      // カウンター：FW・WG・AMが相手CBラインと並走・裏抜け（数的優位形成）
      if (role === 'CF') {
        t.curX = toWorldX(clamp(oppDefDepth + 2, 68, 88));
        t.curY = clamp(50 + (isTopFlank ? -8 : 8) + randInt(-3, 3), 26, 74);
      } else if (role === 'WG' || role === 'AM') {
        t.curX = toWorldX(clamp(oppDefDepth - 1, 62, 86));
        t.curY = t.baseY < 50 ? randInt(16, 30) : randInt(70, 84);
      } else if (role === 'CM' || role === 'DM') {
        t.curX = toWorldX(clamp(oppDefDepth - 18, 42, 70));
        t.curY = clamp(t.baseY + (ballY - 50) * 0.22, 18, 82);
      } else {
        // DFラインはハーフウェー付近まで押し上げて押し返す
        t.curX = toWorldX(clamp(34 + atkZone * 0.24, 32, 52));
        t.curY = clamp(t.baseY, 16, 84);
      }
    } else if (phase === 'wing_break') {
      // サイド突破：同サイドWGとSBが相手DFラインを突破、CF・逆WGが相手CBとゴール前でマッチアップ
      if (role === 'WG' && isSameFlank) {
        t.curX = toWorldX(clamp(oppDefDepth + 3, 72, 90));
        t.curY = clamp(flankY + (isTopFlank ? 3 : -3), 10, 90);
      } else if (role === 'SB' && isSameFlank) {
        t.curX = toWorldX(clamp(oppDefDepth - 1, 66, 87));
        t.curY = clamp(flankY + (isTopFlank ? -2 : 2), 8, 92);
      } else if (role === 'CF') {
        t.curX = toWorldX(clamp(oppDefDepth + 2, 74, 90));
        t.curY = isTopFlank ? randInt(36, 45) : randInt(55, 64);
      } else if (role === 'WG' && !isSameFlank) {
        t.curX = toWorldX(clamp(oppDefDepth + 1, 72, 89));
        t.curY = isTopFlank ? randInt(58, 68) : randInt(32, 42);
      } else if (role === 'AM' || role === 'CM') {
        t.curX = toWorldX(clamp(pocketDepth + 2, 60, 80));
        t.curY = clamp(50 + (t.baseY - 50) * 0.45 + (ballY - 50) * 0.18, 22, 78);
      } else if (role === 'DM') {
        t.curX = toWorldX(clamp(oppMidDepth - 5, 46, 68));
        t.curY = clamp(50 + (ballY - 50) * 0.25, 28, 72);
      } else {
        // 逆サイドSBとCBはハーフウェーを越えて押し上げ
        t.curX = toWorldX(clamp(oppFwdDepth + 4, 38, 58));
        t.curY = clamp(50 + (t.baseY - 50) * 0.68, 20, 80);
      }
    } else if (phase === 'between_lines') {
      // ライン間侵入：CF・WGが相手DFラインに張り付き、AM/CMが相手DF-MF間（ハーフスペース）へ潜り込む
      if ((role === 'AM' || (role === 'CM' && !pocketAssigned))) {
        pocketAssigned = true;
        t.curX = toWorldX(clamp(pocketDepth + randInt(-2, 2), 54, 80));
        t.curY = isSameFlank ? (isTopFlank ? randInt(28, 38) : randInt(62, 72)) : randInt(44, 56);
      } else if (role === 'CF') {
        t.curX = toWorldX(clamp(oppDefDepth + 1, 70, 89));
        t.curY = clamp(50 + randInt(-8, 8), 32, 68);
      } else if (role === 'WG') {
        t.curX = toWorldX(clamp(oppDefDepth - 1, 68, 87));
        t.curY = t.baseY < 50 ? randInt(12, 20) : randInt(80, 88);
      } else if (role === 'DM' || role === 'CM') {
        t.curX = toWorldX(clamp(oppMidDepth - 4, 46, 70));
        t.curY = clamp(t.baseY + (ballY - 50) * 0.22, 20, 80);
      } else if (role === 'SB') {
        t.curX = toWorldX(clamp(oppMidDepth - 1, 48, 74));
        t.curY = t.baseY < 50 ? randInt(14, 24) : randInt(76, 86);
      } else {
        t.curX = toWorldX(clamp(oppFwdDepth + 3, 36, 56));
        t.curY = clamp(t.baseY, 24, 76);
      }
    } else {
      // buildup（後方組み立て時でも、FWは相手DFとマッチアップ・MFは相手MFと噛み合い・CBは押し上げる）
      if (role === 'CF') {
        t.curX = toWorldX(clamp(oppDefDepth - 1 + randInt(-2, 2), 66, 86));
        t.curY = clamp(50 + (t.baseY - 50) * 0.55 + randInt(-4, 4), 28, 72);
      } else if (role === 'WG') {
        t.curX = toWorldX(clamp(oppDefDepth - 3 + randInt(-2, 2), 62, 84));
        t.curY = t.baseY < 50 ? randInt(14, 24) : randInt(76, 86);
      } else if (role === 'AM') {
        t.curX = toWorldX(clamp(pocketDepth, 56, 76));
        t.curY = clamp(50 + (ballY - 50) * 0.25 + randInt(-4, 4), 28, 72);
      } else if (role === 'CM') {
        t.curX = toWorldX(clamp(oppMidDepth + 2 + randInt(-3, 3), 48, 70));
        t.curY = clamp(t.baseY + (ballY - 50) * 0.20, 18, 82);
      } else if (role === 'DM') {
        t.curX = toWorldX(clamp(oppMidDepth - 8, 40, 62));
        t.curY = clamp(50 + (ballY - 50) * 0.22, 30, 70);
      } else if (role === 'SB') {
        t.curX = toWorldX(clamp(oppMidDepth - 4, 44, 66));
        t.curY = t.baseY < 50 ? randInt(12, 20) : randInt(80, 88);
      } else {
        // CBは相手FWのプレスライン付近まで押し上げ、ピッチ全体がコンパクトに噛み合う
        t.curX = toWorldX(clamp(oppFwdDepth - 2, 28, 52));
        t.curY = t.baseY < 50 ? clamp(t.baseY - 3, 24, 44) : clamp(t.baseY + 3, 56, 76);
      }
    }
  });

  // --- 2. 守備側の戦術的ポジショニング（ボールサイド圧縮＋最寄りプレス＋カウンター帰陣遅れ） ---
  const ballSideShiftY = (ballY - 50) * 0.24;
  let nearestPresser = null;
  let nearestDist = Infinity;

  defTokens.forEach((t) => {
    if (t.sentOff) return;
    const role = getPitchTokenRole(t);
    if (role === 'GK') {
      t.curX = isHomeAtk ? 94 : 6;
      t.curY = clamp(50 + (ballY - 50) * 0.18, 42, 58);
      return;
    }

    if (phase === 'counter') {
      // カウンター時：CB2人は後退して必死に対応、SB・MFは帰陣が遅れて数的不利（2対3）が生じる
      if (role === 'CB') {
        t.curX = clamp(oppDefX, 12, 88);
        t.curY = clamp(50 + (t.baseY < 50 ? -10 : 10) + ballSideShiftY * 0.4, 26, 74);
      } else if (role === 'SB' || role === 'DM') {
        t.curX = toWorldX(clamp(oppDefDepth - 16, 16, 84));
        t.curY = clamp(t.baseY + ballSideShiftY * 0.5, 16, 84);
      } else {
        t.curX = toWorldX(clamp(oppDefDepth - 28, 20, 78));
        t.curY = clamp(t.baseY + ballSideShiftY * 0.3, 18, 82);
      }
    } else {
      // 通常・サイド突破・ライン間守備：コンパクトブロックでボールサイドへ横スライド圧縮
      if (role === 'CB' || role === 'SB') {
        t.curX = toWorldX(clamp(oppDefDepth + (role === 'SB' ? -2 : 0), 12, 88));
        t.curY = clamp(50 + (t.baseY - 50) * 0.86 + ballSideShiftY, 10, 90);
      } else if (role === 'DM' || role === 'CM') {
        t.curX = toWorldX(clamp(oppMidDepth + (role === 'DM' ? 3 : 0), 16, 84));
        t.curY = clamp(50 + (t.baseY - 50) * 0.82 + ballSideShiftY * 0.9, 12, 88);
      } else {
        // 守備側FWは攻撃側CB・ボランチにプレスをかける位置（攻撃陣形の中へ食い込む）
        t.curX = toWorldX(clamp(oppFwdDepth, 18, 82));
        t.curY = clamp(50 + (t.baseY - 50) * 0.76 + ballSideShiftY * 0.75, 14, 86);
      }
    }

    const d = Math.hypot(t.curX - ballX, t.curY - ballY);
    if (d < nearestDist) {
      nearestDist = d;
      nearestPresser = t;
    }
  });

  // 相手FW/WGやボールが自陣深くへ侵入した場合、CBはラインを下げてゴール前を固める
  const defGoalX = isHomeAtk ? 98 : 2;
  if (atkZone >= 54) {
    const retreatDepth = clamp(oppDefDepth + (atkZone - 54) * 0.22, oppDefDepth, 90);
    defTokens.forEach((t) => {
      if (t.sentOff) return;
      const role = getPitchTokenRole(t);
      if (role === 'CB') {
        const dropX = toWorldX(retreatDepth);
        t.curX = clamp(t.curX + (dropX - t.curX) * 0.65, 10, 90);
        t.curY = clamp(50 + (t.curY - 50) * 0.80, 26, 74);
      }
    });
  }

  // 最も近い守備者1人は「ボール保持者と自陣ゴール中心を結ぶ線上の手前」に入り、シュートコースを切る
  if (nearestPresser && nearestDist > 3 && nearestDist < 30) {
    const toGoalX = defGoalX - ballX;
    const toGoalY = 50 - ballY;
    const toGoalLen = Math.hypot(toGoalX, toGoalY) || 1;
    const blockDist = atkZone >= 62 ? 4.2 : 5.6;
    const laneX = clamp(ballX + (toGoalX / toGoalLen) * blockDist, 10, 90);
    const laneY = clamp(ballY + (toGoalY / toGoalLen) * blockDist, 10, 90);
    nearestPresser.curX = clamp(nearestPresser.curX + (laneX - nearestPresser.curX) * 0.72, 10, 90);
    nearestPresser.curY = clamp(nearestPresser.curY + (laneY - nearestPresser.curY) * 0.72, 10, 90);
  }

  // 密集・団子防止の軽量反発パス（2D/3D共通でスペースとフォーメーション視認性を維持）
  const activePitchTokens = [...atkTokens, ...defTokens].filter(t => t && !t.sentOff && !t.isGk);
  const minDistPct = 5.6;
  const minDistSq = minDistPct * minDistPct;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < activePitchTokens.length; i++) {
      const a = activePitchTokens[i];
      for (let j = i + 1; j < activePitchTokens.length; j++) {
        const b = activePitchTokens[j];
        let dx = b.curX - a.curX;
        let dy = b.curY - a.curY;
        let dSq = dx * dx + dy * dy;
        if (dSq < minDistSq) {
          if (dSq < 0.01) {
            dx = (j % 2 === 0 ? 1 : -1) * 0.5;
            dy = (i % 2 === 0 ? 1 : -1) * 0.5;
            dSq = dx * dx + dy * dy;
          }
          const dist = Math.sqrt(dSq);
          const push = (minDistPct - dist) * 0.52;
          const nx = dx / dist;
          const ny = dy / dist;
          a.curX = clamp(a.curX - nx * push, 10, 90);
          a.curY = clamp(a.curY - ny * push, 9, 91);
          b.curX = clamp(b.curX + nx * push, 10, 90);
          b.curY = clamp(b.curY + ny * push, 9, 91);
        }
      }
    }
  }

  // DOM（2Dピン）へ反映
  const applyDom = (list) => {
    list.forEach((t) => {
      if (t.sentOff) return;
      const rc = toRenderedPitchCoord(t.curX, t.curY);
      t.el.style.left = `${rc.x}%`;
      t.el.style.top = `${rc.y}%`;
    });
  };
  applyDom(atkTokens);
  applyDom(defTokens);
}

/**
 * 1分ごとの2D/3Dコート上の選手ピン・ボール・シュート軌跡のアニメーション更新
 * （通常時は戦術フェーズに応じたドリブル・ライン間パス・サイド突破・カウンターを展開）
 */
function animatePitchStep(minute, ev, subStepOpts = null) {
  const ballEl = document.getElementById('match-pitch-ball');
  const svgEl = document.getElementById('match-pitch-svg');
  if (svgEl) svgEl.innerHTML = '';

  const allTokens = matchLiveState.homeBaseTokens.concat(matchLiveState.awayBaseTokens);
  allTokens.forEach(t => {
    t.el.classList.remove('active-actor', 'is-assister', 'is-gk-diving', 'is-subbed-in');
  });

  const isSubStep = Boolean(subStepOpts && subStepOpts.isSubStep);
  const stepDurMs = (subStepOpts && subStepOpts.stepDurMs) || 300;
  const homePoss = (matchLiveState.matchData && matchLiveState.matchData.homePossession) || 50;
  const tl = matchLiveState.timelineByMinute || {};
  let upcomingAtkEv = null;
  let upcomingDist = 0;
  if (!ev) {
    for (let d = 1; d <= 2; d++) {
      const cand = tl[minute + d];
      if (cand && (cand.type === 'goal' || cand.type === 'save' || cand.type === 'shot')) {
        upcomingAtkEv = cand;
        upcomingDist = d;
        break;
      }
    }
  }

  let attackingSide;
  let switchedPossession = false;
  if (ev) {
    attackingSide = ev.side;
    matchLiveState.possessionSide = ev.side;
    matchLiveState.possessionRemain = randInt(2, 4);
  } else if (upcomingAtkEv) {
    if (matchLiveState.possessionSide !== upcomingAtkEv.side) switchedPossession = true;
    attackingSide = upcomingAtkEv.side;
    matchLiveState.possessionSide = upcomingAtkEv.side;
    matchLiveState.possessionRemain = Math.max(2, upcomingDist);
    // 近づくイベントのゴール種別に合わせて事前フェーズを連動
    if (upcomingAtkEv.goalType === 'counter') matchLiveState.attackPhase = 'counter';
    else if (upcomingAtkEv.goalType === 'crossHeader' || upcomingAtkEv.goalType === 'corner') matchLiveState.attackPhase = 'wing_break';
    else if (matchLiveState.attackPhase === 'buildup') matchLiveState.attackPhase = 'between_lines';
  } else {
    if (!isSubStep) {
      matchLiveState.possessionRemain = (matchLiveState.possessionRemain || 0) - 1;
      if (!matchLiveState.possessionSide || matchLiveState.possessionRemain <= 0) {
        const nextSide = Math.random() * 100 < homePoss ? 'home' : 'away';
        if (matchLiveState.possessionSide && nextSide !== matchLiveState.possessionSide) {
          switchedPossession = true;
        }
        matchLiveState.possessionSide = nextSide;
        matchLiveState.possessionRemain = randInt(3, 5);
        // 攻守切替直後は約35%でカウンターフェーズへ！
        matchLiveState.attackPhase = (switchedPossession && Math.random() < 0.38)
          ? 'counter'
          : (Math.random() < 0.45 ? 'buildup' : (Math.random() < 0.5 ? 'between_lines' : 'wing_break'));
        matchLiveState.attackFlank = Math.random() < 0.5 ? 'top' : 'bottom';
        matchLiveState.phaseStepsLeft = randInt(3, 5);
      }
    }
    attackingSide = matchLiveState.possessionSide || 'home';
  }

  // 戦術フェーズの自然遷移（buildup -> between_lines / wing_break）
  if (!ev && !switchedPossession) {
    matchLiveState.phaseStepsLeft = (matchLiveState.phaseStepsLeft || 1) - 1;
    if (matchLiveState.phaseStepsLeft <= 0) {
      const curP = matchLiveState.attackPhase || 'buildup';
      if (curP === 'buildup') {
        matchLiveState.attackPhase = Math.random() < 0.52 ? 'between_lines' : 'wing_break';
      } else if (curP === 'counter') {
        matchLiveState.attackPhase = Math.random() < 0.5 ? 'wing_break' : 'between_lines';
      } else {
        matchLiveState.attackPhase = Math.random() < 0.45 ? 'wing_break' : (Math.random() < 0.7 ? 'between_lines' : 'buildup');
      }
      matchLiveState.attackFlank = Math.random() < 0.5 ? 'top' : 'bottom';
      matchLiveState.phaseStepsLeft = randInt(3, 5);
    }
  }

  const curPhase = matchLiveState.attackPhase || 'buildup';
  const curFlank = matchLiveState.attackFlank || 'top';
  const prevX = typeof matchLiveState.lastBallX === 'number' ? matchLiveState.lastBallX : 50;
  const prevY = typeof matchLiveState.lastBallY === 'number' ? matchLiveState.lastBallY : 50;
  const isKickoffProtected = (matchLiveState.kickoffProtectSteps || 0) > 0;
  if (isKickoffProtected && !ev) {
    matchLiveState.kickoffProtectSteps -= 1;
  }

  // 交代・レッドカード時の処理
  if (ev && ev.type === 'sub') {
    updateTacticalTeamPositions(attackingSide, curPhase, curFlank, prevX, prevY, null);
    const subTokens = ev.side === 'home' ? matchLiveState.homeBaseTokens : matchLiveState.awayBaseTokens;
    const outTok = ev.outPlayer
      ? subTokens.find(t => !t.sentOff && !t.isGk && t.player && t.player.id === ev.outPlayer.id)
      : null;
    const targetTok = outTok || subTokens.find(t => !t.sentOff && !t.isGk);
    if (targetTok && ev.inPlayer) {
      targetTok.player = ev.inPlayer;
      if (ev.inPlayer.squadNumber) targetTok.el.textContent = ev.inPlayer.squadNumber;
      targetTok.el.classList.add('is-subbed-in');
    }
    showMatchPitchMiniBanner(ev);
    syncMatchPitch3dFrame({ durationMs: stepDurMs });
    return;
  }

  if (ev && ev.type === 'red') {
    updateTacticalTeamPositions(attackingSide, curPhase, curFlank, prevX, prevY, null);
    const redTokens = ev.side === 'home' ? matchLiveState.homeBaseTokens : matchLiveState.awayBaseTokens;
    const redTok = ev.actor
      ? redTokens.find(t => !t.sentOff && t.player && t.player.id === ev.actor.id)
      : null;
    const targetTok = redTok || redTokens.find(t => !t.sentOff && !t.isGk);
    if (targetTok) {
      targetTok.sentOff = true;
      targetTok.el.classList.add('is-sent-off');
    }
    showMatchPitchMiniBanner(ev);
    syncMatchPitch3dFrame({ durationMs: stepDurMs });
    return;
  }

  if (!ev) {
    // まず現在のボール位置基準で22選手の戦術ポジションを更新
    updateTacticalTeamPositions(attackingSide, curPhase, curFlank, prevX, prevY, upcomingAtkEv);

    const sideTokens = (attackingSide === 'home' ? matchLiveState.homeBaseTokens : matchLiveState.awayBaseTokens)
      .filter(t => !t.isGk && !t.sentOff);
    const isHomeAtk = attackingSide === 'home';
    const dir = isHomeAtk ? 1 : -1;
    const prevId = matchLiveState.lastBallHolderId;
    const curHolder = !switchedPossession && prevId
      ? sideTokens.find(t => t.player && t.player.id === prevId)
      : null;

    // ステップ2：アウト・オブ・プレーからのセットプレー再開（ゴールキック / コーナーキック）
    if (matchLiveState.pendingSetPiece && !upcomingAtkEv) {
      const sp = matchLiveState.pendingSetPiece;
      matchLiveState.pendingSetPiece = null;
      const isSpHome = sp.side === 'home';
      const spTokens = (isSpHome ? matchLiveState.homeBaseTokens : matchLiveState.awayBaseTokens).filter(t => !t.sentOff);
      const spOppTokens = (isSpHome ? matchLiveState.awayBaseTokens : matchLiveState.homeBaseTokens).filter(t => !t.sentOff);
      matchLiveState.possessionSide = sp.side;
      matchLiveState.possessionRemain = randInt(2, 4);

      if (sp.type === 'goal_kick') {
        // GKがボールを置いて味方CB/SBへショート配球
        const gkTok = spTokens.find(t => t.isGk) || spTokens[0];
        const targetTok = spTokens.find(t => !t.isGk && (getPitchTokenRole(t) === 'CB' || getPitchTokenRole(t) === 'SB')) || spTokens.find(t => !t.isGk);
        const startX = isSpHome ? 6 : 94;
        const startY = 50;
        const endX = targetTok ? (isSpHome ? clamp(targetTok.curX, 16, 30) : clamp(targetTok.curX, 70, 84)) : (isSpHome ? 24 : 76);
        const endY = targetTok ? clamp(targetTok.curY, 20, 80) : 50;
        if (gkTok) {
          gkTok.curX = startX;
          gkTok.curY = startY;
          const gc = toRenderedPitchCoord(startX, startY);
          gkTok.el.style.left = `${gc.x}%`;
          gkTok.el.style.top = `${gc.y}%`;
        }
        if (targetTok) {
          targetTok.curX = endX;
          targetTok.curY = endY;
          targetTok.el.classList.add('active-actor');
          const tc = toRenderedPitchCoord(endX, endY);
          targetTok.el.style.left = `${tc.x}%`;
          targetTok.el.style.top = `${tc.y}%`;
          if (ballEl) {
            ballEl.style.left = `${tc.x}%`;
            ballEl.style.top = `${tc.y}%`;
          }
          matchLiveState.lastBallHolderId = targetTok.player ? targetTok.player.id : null;
        }
        if (svgEl) {
          const sc = toRenderedPitchCoord(startX, startY);
          const ec = toRenderedPitchCoord(endX, endY);
          svgEl.innerHTML = `<line class="pitch-pass-trail" x1="${sc.x}" y1="${sc.y}" x2="${ec.x}" y2="${ec.y}" stroke="rgba(255,255,255,0.45)" stroke-width="1.2" stroke-dasharray="2.5,2.5"/>`;
        }
        matchLiveState.lastBallX = endX;
        matchLiveState.lastBallY = endY;
        matchLiveState.ballHoldStepsLeft = 1;
        syncMatchPitch3dFrame({
          fromX: startX,
          fromY: startY,
          arcHeight: 1.55,
          durationMs: Math.max(460, Math.round(stepDurMs * 1.15)),
          showTrail: true,
          trailColor: '#ffffff'
        });
        return;
      }

      if (sp.type === 'corner') {
        // コーナーキック：キッカーからペナルティエリア中央へクロス
        const cornerX = isSpHome ? 97 : 3;
        const cornerY = sp.y < 50 ? 6 : 94;
        const kickerTok = spTokens.find(t => !t.isGk && (getPitchTokenRole(t) === 'WG' || getPitchTokenRole(t) === 'SB')) || spTokens.find(t => !t.isGk);
        const boxTargetTok = spTokens.find(t => !t.isGk && t !== kickerTok && (getPitchTokenRole(t) === 'CF' || getPitchTokenRole(t) === 'CB')) || spTokens.find(t => !t.isGk && t !== kickerTok);
        const boxX = isSpHome ? randInt(84, 91) : randInt(9, 16);
        const boxY = randInt(40, 60);
        if (kickerTok) {
          kickerTok.curX = cornerX;
          kickerTok.curY = cornerY;
          kickerTok.el.classList.add('is-assister');
          const kc = toRenderedPitchCoord(cornerX, cornerY);
          kickerTok.el.style.left = `${kc.x}%`;
          kickerTok.el.style.top = `${kc.y}%`;
        }
        if (boxTargetTok) {
          boxTargetTok.curX = boxX;
          boxTargetTok.curY = boxY;
          boxTargetTok.el.classList.add('active-actor');
          const bc = toRenderedPitchCoord(boxX, boxY);
          boxTargetTok.el.style.left = `${bc.x}%`;
          boxTargetTok.el.style.top = `${bc.y}%`;
          if (ballEl) {
            ballEl.style.left = `${bc.x}%`;
            ballEl.style.top = `${bc.y}%`;
          }
          matchLiveState.lastBallHolderId = boxTargetTok.player ? boxTargetTok.player.id : null;
        }
        // 守備側CB・GKもゴール前へ寄せる
        const oppGk = spOppTokens.find(t => t.isGk);
        if (oppGk) {
          oppGk.curX = isSpHome ? 95 : 5;
          oppGk.curY = 50;
        }
        if (svgEl) {
          const kc = toRenderedPitchCoord(cornerX, cornerY);
          const bc = toRenderedPitchCoord(boxX, boxY);
          svgEl.innerHTML = `<line class="pitch-pass-trail" x1="${kc.x}" y1="${kc.y}" x2="${bc.x}" y2="${bc.y}" stroke="rgba(255,255,255,0.65)" stroke-width="1.3" stroke-dasharray="2.5,2.5"/>`;
        }
        matchLiveState.lastBallX = boxX;
        matchLiveState.lastBallY = boxY;
        matchLiveState.ballHoldStepsLeft = 1;
        syncMatchPitch3dFrame({
          fromX: cornerX,
          fromY: cornerY,
          arcHeight: 2.10,
          durationMs: Math.max(520, Math.round(stepDurMs * 1.25)),
          showTrail: true,
          trailColor: '#f1c40f'
        });
        return;
      }
    }

    // ステップ1：ボール保持ステート（トラップ/キープの「間」＋ワープ防止＋自然なシュート判断）
    const curRole = curHolder ? getPitchTokenRole(curHolder) : null;
    if (switchedPossession) {
      matchLiveState.ballHoldStepsLeft = 0;
    }

    // 1. ペナルティエリア〜バイタル付近で前が空いた時の自然なシュート（枠外・GKセーブ演出のみ、スコア非変更）
    const distToGoal = isHomeAtk ? (100 - prevX) : prevX;
    const isShooterZone = Boolean(curHolder) && !switchedPossession && !upcomingAtkEv
      && distToGoal >= 8 && distToGoal <= 24 && Math.abs(prevY - 50) <= 22;
    const canAmbientShot = isShooterZone
      && (curRole === 'CF' || curRole === 'WG' || curRole === 'AM' || curRole === 'CM')
      && (matchLiveState.ballHoldStepsLeft || 0) <= 0
      && Math.random() < (distToGoal <= 16 ? 0.34 : 0.18);

    if (canAmbientShot && curHolder) {
      const oppTokensAll = (isHomeAtk ? matchLiveState.awayBaseTokens : matchLiveState.homeBaseTokens).filter(t => !t.sentOff);
      const isSaved = Math.random() < 0.45;
      const targetX = isHomeAtk ? (isSaved ? 94 : 99) : (isSaved ? 6 : 1);
      const targetY = isSaved
        ? (Math.random() < 0.5 ? randInt(42, 46) : randInt(54, 58))
        : (Math.random() < 0.5 ? randInt(22, 34) : randInt(66, 78));
      curHolder.el.classList.add('active-actor');
      const scDraw = toRenderedPitchCoord(prevX, prevY);
      const tcDraw = toRenderedPitchCoord(targetX, targetY);
      if (isSaved) {
        const oppGk = oppTokensAll.find(t => t.isGk);
        if (oppGk) {
          oppGk.curX = targetX;
          oppGk.curY = targetY;
          oppGk.el.style.left = `${tcDraw.x}%`;
          oppGk.el.style.top = `${tcDraw.y}%`;
          oppGk.el.classList.add('is-gk-diving');
        }
      }
      if (svgEl) {
        const sColor = isSaved ? '#60a5fa' : '#94a3b8';
        svgEl.innerHTML = `<line x1="${scDraw.x}" y1="${scDraw.y}" x2="${tcDraw.x}" y2="${tcDraw.y}" stroke="${sColor}" stroke-width="1.3" stroke-dasharray="2.5,2"/>`;
      }
      if (ballEl) {
        ballEl.style.left = `${tcDraw.x}%`;
        ballEl.style.top = `${tcDraw.y}%`;
      }
      matchLiveState.lastBallX = targetX;
      matchLiveState.lastBallY = targetY;
      matchLiveState.ballHoldStepsLeft = 1;
      // 枠外ならゴールキック、GKセーブの一部はコーナーキックへ遷移
      if (!isSaved) {
        matchLiveState.pendingSetPiece = { type: 'goal_kick', side: isHomeAtk ? 'away' : 'home', y: 50 };
      } else if (Math.random() < 0.45) {
        matchLiveState.pendingSetPiece = { type: 'corner', side: attackingSide, y: targetY };
      }
      syncMatchPitch3dFrame({
        fromX: prevX,
        fromY: prevY,
        arcHeight: isSaved ? 0.28 : 0.46,
        durationMs: Math.round(stepDurMs * 0.88),
        showTrail: true,
        isShot: true,
        trailColor: isSaved ? '#60a5fa' : '#e2e8f0'
      });
      return;
    }

    // 2. パス受信後の「間（トラップ・キープ・小さな持ち運び）」
    if (curHolder && !switchedPossession && (matchLiveState.ballHoldStepsLeft || 0) > 0) {
      matchLiveState.ballHoldStepsLeft -= 1;
      const gentleStepX = curHolder.curX + dir * (Math.random() < 0.55 ? randInt(1, 3) : 0);
      const gentleStepY = curHolder.curY + randInt(-2, 2);
      const dribX = clamp(gentleStepX, 12, 88);
      const dribY = clamp(gentleStepY, 10, 90);
      curHolder.curX = dribX;
      curHolder.curY = dribY;
      const dc = toRenderedPitchCoord(dribX, dribY);
      curHolder.el.style.left = `${dc.x}%`;
      curHolder.el.style.top = `${dc.y}%`;
      curHolder.el.classList.add('active-actor');
      if (ballEl) {
        ballEl.style.left = `${dc.x}%`;
        ballEl.style.top = `${dc.y}%`;
      }
      matchLiveState.lastBallX = dribX;
      matchLiveState.lastBallY = dribY;
      syncMatchPitch3dFrame({
        fromX: prevX,
        fromY: prevY,
        arcHeight: 0.04,
        durationMs: Math.round(stepDurMs * 0.90),
        showTrail: false,
        isDribble: true
      });
      return;
    }

    // 3. ドリブル持ち運び判定（サイド突破のWG/SBやカウンター時の前線、または中盤での運ぶドリブル）
    const canDribble = Boolean(curHolder) && !switchedPossession && (
      (curPhase === 'wing_break' && (curRole === 'WG' || curRole === 'SB') && Math.random() < 0.48)
      || (curPhase === 'counter' && (curRole === 'CF' || curRole === 'WG' || curRole === 'AM') && Math.random() < 0.46)
      || (Math.random() < 0.22)
    );

    if (canDribble && curHolder) {
      const dribX = clamp(curHolder.curX + dir * randInt(4, 8), 13, 87);
      const dribY = clamp(curHolder.curY + randInt(-4, 4), 10, 90);
      curHolder.curX = dribX;
      curHolder.curY = dribY;
      const dc = toRenderedPitchCoord(dribX, dribY);
      curHolder.el.style.left = `${dc.x}%`;
      curHolder.el.style.top = `${dc.y}%`;
      curHolder.el.classList.add('active-actor');
      if (ballEl) {
        ballEl.style.left = `${dc.x}%`;
        ballEl.style.top = `${dc.y}%`;
      }
      matchLiveState.lastBallX = dribX;
      matchLiveState.lastBallY = dribY;
      matchLiveState.ballHoldStepsLeft = 0;
      syncMatchPitch3dFrame({
        fromX: prevX,
        fromY: prevY,
        arcHeight: 0.05,
        durationMs: Math.round(stepDurMs * 0.92),
        showTrail: false,
        isDribble: true
      });
      return;
    }

    // 4. パス先／インターセプト役の選定（攻守切替時は最寄り選手による奪取でワープを防止）
    let candidates = sideTokens.filter(t => !(t.player && prevId && t.player.id === prevId));
    if (candidates.length === 0) candidates = sideTokens;
    let holder = null;
    if (switchedPossession) {
      // 攻守切替時は現在ボールに最も近い新攻撃側選手が奪取（ボールの逆サイドワープ防止）
      candidates = candidates.slice().sort((a, b) =>
        Math.hypot(a.curX - prevX, a.curY - prevY) - Math.hypot(b.curX - prevX, b.curY - prevY)
      );
      holder = candidates[0] || null;
      if (holder) {
        const dInt = Math.hypot(holder.curX - prevX, holder.curY - prevY);
        if (dInt > 14) {
          holder.curX = clamp(prevX + (holder.curX - prevX) * (10 / dInt), 12, 88);
          holder.curY = clamp(prevY + (holder.curY - prevY) * (10 / dInt), 10, 90);
          const ic = toRenderedPitchCoord(holder.curX, holder.curY);
          holder.el.style.left = `${ic.x}%`;
          holder.el.style.top = `${ic.y}%`;
        }
      }
    } else {
      const realisticCandidates = candidates.filter(t => Math.hypot(t.curX - prevX, t.curY - prevY) <= 34);
      if (realisticCandidates.length > 0) candidates = realisticCandidates;

      candidates = candidates.slice().sort((a, b) => {
        const scoreToken = (tok) => {
          const dist = Math.hypot(tok.curX - prevX, tok.curY - prevY);
          const r = getPitchTokenRole(tok);
          let bonus = 0;
          if (curPhase === 'between_lines' && (r === 'AM' || r === 'CM')) bonus -= 18;
          if (curPhase === 'wing_break' && (r === 'WG' || r === 'SB' || r === 'CF')) bonus -= 16;
          if (curPhase === 'counter' && (r === 'CF' || r === 'WG' || r === 'AM')) bonus -= 24;
          if (upcomingAtkEv) bonus -= (isHomeAtk ? tok.curX : (100 - tok.curX)) * 0.45;
          return dist + bonus;
        };
        return scoreToken(a) - scoreToken(b);
      });

      const topN = Math.min(2, candidates.length);
      holder = candidates[randInt(0, Math.max(0, topN - 1))];
    }
    if (holder && ballEl) {
      holder.el.classList.add('active-actor');
      const hc = toRenderedPitchCoord(holder.curX, holder.curY);
      const pc = toRenderedPitchCoord(prevX, prevY);
      ballEl.style.left = `${hc.x}%`;
      ballEl.style.top = `${hc.y}%`;
      const passDist = Math.hypot(holder.curX - prevX, holder.curY - prevY);
      if (svgEl && !switchedPossession && passDist >= 4) {
        svgEl.innerHTML = `<line class="pitch-pass-trail" x1="${pc.x}" y1="${pc.y}" x2="${hc.x}" y2="${hc.y}" stroke="rgba(255,255,255,0.34)" stroke-width="1.15" stroke-dasharray="2.5,2.5"/>`;
      }
      matchLiveState.lastBallHolderId = holder.player ? holder.player.id : null;
      matchLiveState.lastBallX = holder.curX;
      matchLiveState.lastBallY = holder.curY;
      // パスを受けた直後は1サブステップ分の「間（トラップ・確認）」を確保
      matchLiveState.ballHoldStepsLeft = switchedPossession ? 1 : (Math.random() < 0.85 ? 1 : 0);
      syncMatchPitch3dFrame({
        fromX: prevX,
        fromY: prevY,
        arcHeight: curPhase === 'counter'
          ? Math.min(1.85, 0.45 + passDist * 0.036)
          : (passDist >= 20 ? Math.min(1.65, 0.48 + passDist * 0.032) : Math.min(0.55, 0.14 + passDist * 0.012)),
        durationMs: Math.max(420, Math.round(stepDurMs * (passDist >= 20 ? 1.22 : 1.05))),
        showTrail: !switchedPossession && passDist >= 6,
        trailColor: '#ffffff'
      });
    }
    return;
  }

  // イベント発生時（セーブ・シュート）
  if (isKickoffProtected && ev && (ev.type === 'shot' || ev.type === 'save')) {
    // キックオフ直後に中央からいきなり相手ゴール前へワープするのを防止
    matchLiveState.kickoffProtectSteps = 0;
  }
  updateTacticalTeamPositions(attackingSide, curPhase, curFlank, prevX, prevY, null);
  const isHome = ev.side === 'home';
  const sideTokens = (isHome ? matchLiveState.homeBaseTokens : matchLiveState.awayBaseTokens).filter(t => !t.sentOff);
  const oppTokens = (isHome ? matchLiveState.awayBaseTokens : matchLiveState.homeBaseTokens).filter(t => !t.sentOff);
  let actorToken = sideTokens.find(t => t.player && ev.actor && t.player.id === ev.actor.id);
  if (!actorToken) {
    const fieldTokens = sideTokens.filter(t => !t.isGk);
    actorToken = fieldTokens[fieldTokens.length - 1] || sideTokens[0];
  }

  const gType = ev.goalType || 'openPlay';
  let shootX = isHome ? randInt(78, 88) : randInt(12, 22);
  let shootY = randInt(30, 70);

  if (ev.type === 'goal') {
    if (gType === 'penalty') {
      shootX = isHome ? 88 : 12;
      shootY = 50;
    } else if (gType === 'longShot' || gType === 'freeKick') {
      shootX = isHome ? randInt(68, 75) : randInt(25, 32);
      shootY = randInt(32, 68);
    } else if (gType === 'crossHeader' || gType === 'corner') {
      shootX = isHome ? randInt(86, 91) : randInt(9, 14);
      shootY = randInt(38, 62);
    } else if (gType === 'counter') {
      shootX = isHome ? randInt(80, 87) : randInt(13, 20);
      shootY = randInt(36, 64);
    }
  }

  if (actorToken) {
    actorToken.curX = shootX;
    actorToken.curY = shootY;
    const sc = toRenderedPitchCoord(shootX, shootY);
    actorToken.el.style.left = `${sc.x}%`;
    actorToken.el.style.top = `${sc.y}%`;
    actorToken.el.classList.add('active-actor');
  }

  // アシスト選手（ev.assister）連動の2段階軌道構築
  let assistSvgHtml = '';
  if (ev.type === 'goal' && ev.assister && gType !== 'penalty' && gType !== 'freeKick') {
    let assisterToken = sideTokens.find(t => t.player && t.player.id === ev.assister.id && t !== actorToken);
    if (!assisterToken) {
      assisterToken = sideTokens.find(t => !t.isGk && t !== actorToken) || null;
    }
    if (assisterToken) {
      let ax = assisterToken.curX;
      let ay = assisterToken.curY;
      if (gType === 'corner') {
        ax = isHome ? 97 : 3;
        ay = Math.random() < 0.5 ? 6 : 94;
      } else if (gType === 'crossHeader') {
        ax = isHome ? randInt(76, 88) : randInt(12, 24);
        ay = Math.random() < 0.5 ? randInt(10, 18) : randInt(82, 90);
      } else if (gType === 'counter') {
        ax = isHome ? randInt(36, 52) : randInt(48, 64);
        ay = randInt(28, 72);
      } else {
        ax = isHome ? clamp(shootX - randInt(10, 18), 46, 80) : clamp(shootX + randInt(10, 18), 20, 54);
        ay = clamp(shootY + (Math.random() < 0.5 ? -randInt(12, 22) : randInt(12, 22)), 14, 86);
      }
      assisterToken.curX = ax;
      assisterToken.curY = ay;
      const ac = toRenderedPitchCoord(ax, ay);
      const sc2 = toRenderedPitchCoord(shootX, shootY);
      assisterToken.el.style.left = `${ac.x}%`;
      assisterToken.el.style.top = `${ac.y}%`;
      assisterToken.el.classList.add('is-assister');

      if (gType === 'crossHeader' || gType === 'corner') {
        const ctrlX = (ac.x + sc2.x) / 2 + ((isHome !== isMatchSidesSwapped()) ? 4 : -4);
        const ctrlY = (ac.y + sc2.y) / 2 + (ac.y < 50 ? -6 : 6);
        assistSvgHtml = `<path class="pitch-assist-path" d="M ${ac.x} ${ac.y} Q ${ctrlX} ${ctrlY} ${sc2.x} ${sc2.y}" fill="none" stroke="rgba(255,255,255,0.68)" stroke-width="1.3" stroke-dasharray="2.5,2"/>`;
      } else {
        assistSvgHtml = `<line class="pitch-assist-path" x1="${ac.x}" y1="${ac.y}" x2="${sc2.x}" y2="${sc2.y}" stroke="rgba(255,255,255,0.65)" stroke-width="1.3" stroke-dasharray="2.5,2"/>`;
      }
    }
  }

  let targetX = isHome ? 98.5 : 1.5;
  let targetY = 50;
  let lineColor = '#f1c40f';

  if (ev.type === 'goal') {
    const mdGoal = matchLiveState.matchData;
    const { homeTheme, awayTheme } = resolveSummaryKitThemes(mdGoal && mdGoal.homeClub, mdGoal && mdGoal.awayClub);
    const goalTheme = isHome ? homeTheme : awayTheme;
    lineColor = goalTheme.accentColor || '#2ecc71';
    targetY = randInt(44, 56);
  } else if (ev.type === 'save') {
    targetX = isHome ? 93.5 : 6.5;
    targetY = Math.random() < 0.5 ? randInt(41, 46) : randInt(54, 59);
    lineColor = '#60a5fa';
    // 相手GKピンをシュートコースへダイビング移動
    const oppGkToken = oppTokens.find(t => t.isGk);
    if (oppGkToken) {
      oppGkToken.curX = targetX;
      oppGkToken.curY = targetY;
      const gkc = toRenderedPitchCoord(targetX, targetY);
      oppGkToken.el.style.left = `${gkc.x}%`;
      oppGkToken.el.style.top = `${gkc.y}%`;
      oppGkToken.el.classList.add('is-gk-diving');
    }
  } else if (ev.type === 'shot') {
    targetX = isHome ? 99 : 1;
    targetY = Math.random() < 0.5 ? randInt(18, 32) : randInt(68, 82);
    lineColor = '#94a3b8';
  }

  const scDraw = toRenderedPitchCoord(shootX, shootY);
  const tcDraw = toRenderedPitchCoord(targetX, targetY);
  if (svgEl) {
    let impactRing = '';
    if (ev.type === 'goal') {
      impactRing = `<circle class="pitch-goal-impact-ring" cx="${tcDraw.x}" cy="${tcDraw.y}" r="3.6" fill="none" stroke="${lineColor}" stroke-width="1.4" />`;
    } else if (ev.type === 'save') {
      impactRing = `<circle class="pitch-save-impact-ring" cx="${tcDraw.x}" cy="${tcDraw.y}" r="3.2" fill="none" stroke="#60a5fa" stroke-width="1.5" />`;
    }
    svgEl.innerHTML = `
      ${assistSvgHtml}
      <line x1="${scDraw.x}" y1="${scDraw.y}" x2="${tcDraw.x}" y2="${tcDraw.y}"
        stroke="${lineColor}" stroke-width="${ev.type === 'goal' ? '2.1' : '1.2'}" stroke-dasharray="${ev.type === 'goal' ? 'none' : '2,2'}" />
      ${impactRing}
    `;
  }

  if (ballEl) {
    ballEl.style.left = `${tcDraw.x}%`;
    ballEl.style.top = `${tcDraw.y}%`;
  }
  matchLiveState.lastBallHolderId = (ev.type === 'goal' && actorToken && actorToken.player) ? actorToken.player.id : null;
  matchLiveState.lastBallX = targetX;
  matchLiveState.lastBallY = targetY;

  // イベント側の枠外シュート／GKセーブでも保持者を解除し、ゴールキック／コーナーキックへ自然に連動
  if (ev.type === 'shot' || ev.type === 'save') {
    if (actorToken) actorToken.el.classList.remove('active-actor');
    if (ev.type === 'shot') {
      matchLiveState.pendingSetPiece = { type: 'goal_kick', side: isHome ? 'away' : 'home', y: 50 };
    } else if (ev.type === 'save') {
      if (Math.random() < 0.48) {
        matchLiveState.pendingSetPiece = { type: 'corner', side: ev.side, y: targetY };
      } else {
        matchLiveState.pendingSetPiece = { type: 'goal_kick', side: isHome ? 'away' : 'home', y: 50 };
      }
    }
  }

  const shotArc = (gType === 'crossHeader' || gType === 'corner')
    ? 1.35
    : ((gType === 'freeKick' || gType === 'longShot') ? 0.75 : (ev.type === 'shot' ? 0.92 : 0.42));
  syncMatchPitch3dFrame({
    fromX: shootX,
    fromY: shootY,
    arcHeight: shotArc,
    durationMs: ev.type === 'goal' ? 420 : 320,
    showTrail: true,
    trailColor: lineColor,
    isGoal: ev.type === 'goal',
    isShot: ev.type === 'shot' || ev.type === 'save' || ev.type === 'goal'
  });
}

/**
 * ゴールやスーパーセーブ発生時にコート中央へポップアップバナーを表示
 */
function showMatchPitchPopup(ev) {
  const popupEl = document.getElementById('match-pitch-event-popup');
  if (!popupEl) return;

  if (matchLiveState.popupTimeoutId) {
    clearTimeout(matchLiveState.popupTimeoutId);
  }

  const isGoal = ev.type === 'goal';
  const md = matchLiveState.matchData;
  const homeClub = md ? md.homeClub : null;
  const awayClub = md ? md.awayClub : null;

  // スーパーセーブの主役は守護神（キーパー）！
  // シューター側がhomeならkeeperはaway、シューター側がawayならkeeperはhome
  const keeperClub = ev.side === 'home' ? awayClub : homeClub;
  const isPlayerSuccess = isGoal
    ? Boolean(ev.club && ev.club.isPlayer)
    : Boolean(keeperClub && keeperClub.isPlayer);

  const targetSide = isGoal ? ev.side : (ev.side === 'home' ? 'away' : 'home');
  const { homeTheme, awayTheme } = resolveSummaryKitThemes(homeClub, awayClub);
  const targetTheme = targetSide === 'away' ? awayTheme : homeTheme;
  const speed = Math.max(1, Number(matchLiveState.speed) || 1);
  const popupDurationMs = Math.max(350, Math.round(2000 / speed));
  const animDurationMs = Math.max(90, Math.round(220 / Math.sqrt(speed)));

  popupEl.style.setProperty('--popup-border', targetTheme.tintBorder);
  popupEl.style.setProperty('--popup-glow', targetTheme.tintGlow);
  popupEl.style.setProperty('--popup-accent', targetTheme.accentColor);
  popupEl.style.setProperty('--popup-bg', targetTheme.tintBg);
  popupEl.style.setProperty('--popup-anim-dur', `${animDurationMs}ms`);

  popupEl.className = `match-pitch-event-popup ${isGoal ? 'popup-goal' : 'popup-save'} ${isPlayerSuccess ? 'popup-player' : 'popup-opponent'}`;

  const targetPlayer = isGoal ? ev.actor : (ev.keeper || ev.actor);
  const targetClub = isGoal ? ev.club : (keeperClub || ev.club);
  const playerName = targetPlayer ? targetPlayer.name : '';
  const clubName = (targetClub && targetClub.name) ? targetClub.name : '';
  const clubParen = clubName ? `（${clubName}）` : '';
  const badgeText = isGoal ? `GOAL!! (${ev.minute}')` : `SUPER SAVE! (${ev.minute}')`;
  const assistText = (isGoal && ev.assister) ? `（Assist: ${ev.assister.name}）` : '';
  const subText = isGoal
    ? `${playerName}${clubParen}がゴールを決めた！${assistText}`
    : `GK ${playerName}${clubParen}が決定機を阻止！`;
  const numLabel = targetPlayer && targetPlayer.squadNumber ? `#${targetPlayer.squadNumber} ` : '';
  const avatarHtml = (targetPlayer && targetClub && typeof getPlayerAvatarHtml === 'function')
    ? getPlayerAvatarHtml(targetPlayer, targetClub, 'avatar-md', 42)
    : '';

  popupEl.innerHTML = `
    ${avatarHtml}
    <div class="event-popup-info">
      <span class="event-popup-badge">${badgeText}</span>
      <span class="event-popup-player">${numLabel}${targetPlayer ? targetPlayer.name : ''}</span>
      <span class="event-popup-sub">${subText}</span>
    </div>
  `;

  popupEl.classList.remove('hidden');
  if (typeof renderAvatarCanvases === 'function') {
    renderAvatarCanvases(popupEl);
  }

  matchLiveState.popupTimeoutId = setTimeout(() => {
    popupEl.classList.add('hidden');
  }, popupDurationMs);
}

function escapeGoalHtml(text) {
  if (typeof escapeCommHtml === 'function') {
    return escapeCommHtml(text);
  }
  return String(text ?? '').replace(/[&<>"']/g, ch => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  ));
}

/**
 * 再生速度・演出規模・ホーム/アウェイ・自/相手チームに応じたゴール一時停止時間(ms)を算出
 */
function computeGoalPresentationDurationMs(speed, isFullscreen, isHomeGoal, isPlayerGoal) {
  const sp = Number(speed) === 4 ? 4 : (Number(speed) === 1 ? 1 : 2);
  const table = (isHomeGoal || isFullscreen)
    ? { 1: 4600, 2: 4000, 4: 2800 }
    : { 1: 4000, 2: 3400, 4: 2300 };
  const base = table[sp] || 4000;
  return isPlayerGoal ? base : Math.max(2000, Math.round(base * 0.88));
}

/**
 * ゴール後・後半開始時に両チームを自陣キックオフ配置・ボールをセンタースポットへ戻す
 */
function resetPitchToKickoff(kickoffSide = 'home') {
  const isHomeKick = kickoffSide === 'home';
  const ballEl = document.getElementById('match-pitch-ball');
  if (ballEl) {
    ballEl.style.left = '50%';
    ballEl.style.top = '50%';
  }
  const svgEl = document.getElementById('match-pitch-svg');
  if (svgEl) svgEl.innerHTML = '';

  const resetSide = (tokens, isKickerTeam) => {
    let kickerAssigned = false;
    (tokens || []).forEach(t => {
      if (t.sentOff) return;
      t.el.classList.remove('active-actor', 'is-assister', 'is-gk-diving', 'is-subbed-in');
      const role = getPitchTokenRole(t);
      if (isKickerTeam && !kickerAssigned && (role === 'CF' || role === 'AM')) {
        kickerAssigned = true;
        t.curX = 50;
        t.curY = 50;
        t.el.classList.add('active-actor');
        matchLiveState.lastBallHolderId = t.player ? t.player.id : null;
      } else {
        t.curX = t.baseX;
        t.curY = t.baseY;
      }
      const rc = toRenderedPitchCoord(t.curX, t.curY);
      t.el.style.left = `${rc.x}%`;
      t.el.style.top = `${rc.y}%`;
    });
  };
  resetSide(matchLiveState.homeBaseTokens, isHomeKick);
  resetSide(matchLiveState.awayBaseTokens, !isHomeKick);

  matchLiveState.possessionSide = kickoffSide;
  matchLiveState.possessionRemain = randInt(3, 5);
  matchLiveState.attackPhase = 'buildup';
  matchLiveState.phaseStepsLeft = randInt(2, 4);
  matchLiveState.lastBallX = 50;
  matchLiveState.lastBallY = 50;
  matchLiveState.ballHoldStepsLeft = 1;
  matchLiveState.kickoffProtectSteps = 2;
  syncMatchPitch3dFrame({ immediate: true });
}

/**
 * ゴール一時停止演出を終了し、センターサークルからのキックオフで試合時計を再開する
 */
function finishMatchGoalPresentation() {
  if (matchLiveState.goalResumeTimeoutId) {
    clearTimeout(matchLiveState.goalResumeTimeoutId);
    matchLiveState.goalResumeTimeoutId = null;
  }
  if (matchLiveState.goalFxResetTimeoutId) {
    clearTimeout(matchLiveState.goalFxResetTimeoutId);
    matchLiveState.goalFxResetTimeoutId = null;
  }
  if (!matchLiveState.goalFreezeActive) return;
  matchLiveState.goalFreezeActive = false;

  if (typeof document !== 'undefined') {
    if (matchLiveState.goalKeyListener) {
      document.removeEventListener('keydown', matchLiveState.goalKeyListener, true);
      matchLiveState.goalKeyListener = null;
    }
    const tickerEl = document.getElementById('match-score-goal-ticker');
    if (tickerEl) {
      tickerEl.classList.add('hidden');
      tickerEl.classList.remove('is-leaving', 'is-home', 'is-away', 'is-dramatic');
      tickerEl.removeAttribute('data-venue-side');
      tickerEl.removeAttribute('data-player-goal');
      tickerEl.onclick = null;
      tickerEl.innerHTML = '';
    }
    const bcEl = document.getElementById('match-pitch-goal-broadcast');
    if (bcEl) {
      bcEl.classList.add('hidden');
      bcEl.classList.remove('is-leaving', 'is-top-cutin', 'is-home', 'is-away', 'is-dramatic');
      bcEl.removeAttribute('data-venue-side');
      bcEl.removeAttribute('data-player-goal');
      bcEl.onclick = null;
      bcEl.innerHTML = '';
    }
    const fsEl = document.getElementById('match-goal-fullscreen');
    if (fsEl) {
      fsEl.classList.add('hidden');
      fsEl.classList.remove('is-leaving');
      fsEl.removeAttribute('data-venue-side');
      fsEl.removeAttribute('data-player-goal');
      fsEl.onclick = null;
      fsEl.innerHTML = '';
    }
    const pitchEl = document.getElementById('match-2d-pitch');
    if (pitchEl) {
      pitchEl.classList.remove('is-goal-flash-home', 'is-goal-flash-away');
      pitchEl.querySelectorAll('.pitch-goal-net.is-net-hit').forEach(el => el.classList.remove('is-net-hit'));
    }
    const shEl = document.getElementById('match-live-score-home');
    const saEl = document.getElementById('match-live-score-away');
    if (shEl) shEl.classList.remove('is-score-bump');
    if (saEl) saEl.classList.remove('is-score-bump');
  }
  if (typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer && typeof Stadium3DViewer.endMatchGoalFocus === 'function') {
    Stadium3DViewer.endMatchGoalFocus();
  }
  if (typeof matchLiveState.simGoalResumeFn === 'function') {
    const resumeSim = matchLiveState.simGoalResumeFn;
    matchLiveState.simGoalResumeFn = null;
    resumeSim();
  }

  // SIM物理シミュレーション再生中は旧タイマーやキックオフ強制リセットを走らせない
  if (typeof _simPitchRafId !== 'undefined' && _simPitchRafId) {
    return;
  }

  // 失点側チームのセンターサークルからのキックオフへ短フェードで復帰
  const kickoffSide = matchLiveState.lastGoalSide === 'home' ? 'away' : 'home';
  if (typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer && typeof Stadium3DViewer.clearMatchScriptMode === 'function') {
    Stadium3DViewer.clearMatchScriptMode('ambient');
  }
  resetPitchToKickoff(kickoffSide);
  playMatchSfx('sfx_whistle_short', { delayMs: 120, volumeScale: 0.82 });

  if (['FIRST_HALF', 'SECOND_HALF', 'EXTRA_FIRST_HALF', 'EXTRA_SECOND_HALF'].includes(matchLiveState.status)) {
    startMatchLiveTimer();
  }
}

/**
 * ゴール時の専用演出（通常ブロードキャスト / 劇的フルスクリーン）を再生して時計を一時停止する
 */
function presentMatchGoalSequence(ev) {
  if (!ev || typeof document === 'undefined') return;
  matchLiveState.lastGoalSide = ev.side || 'home';
  const md = matchLiveState.matchData;
  const homeClub = md ? md.homeClub : null;
  const awayClub = md ? md.awayClub : null;
  const isHomeGoal = ev.side === 'home';
  const venueSide = isHomeGoal ? 'home' : 'away';
  const isPlayerGoal = Boolean(ev.club && ev.club.isPlayer);
  const isFullscreen = Boolean(ev.isDramaticFullscreen);

  const popupEl = document.getElementById('match-pitch-event-popup');
  if (popupEl) popupEl.classList.add('hidden');

  if (matchLiveState.goalResumeTimeoutId) {
    clearTimeout(matchLiveState.goalResumeTimeoutId);
    matchLiveState.goalResumeTimeoutId = null;
  }
  if (matchLiveState.goalFxResetTimeoutId) {
    clearTimeout(matchLiveState.goalFxResetTimeoutId);
    matchLiveState.goalFxResetTimeoutId = null;
  }
  if (matchLiveState.goalKeyListener) {
    document.removeEventListener('keydown', matchLiveState.goalKeyListener, true);
    matchLiveState.goalKeyListener = null;
  }

  const { homeTheme, awayTheme } = resolveSummaryKitThemes(homeClub, awayClub);
  const targetTheme = isHomeGoal ? homeTheme : awayTheme;
  const evDurRaw = Number(ev.durationMs);
  const durationMs = (Number.isFinite(evDurRaw) && evDurRaw >= 1200)
    ? evDurRaw
    : computeGoalPresentationDurationMs(matchLiveState.speed, isFullscreen, isHomeGoal, isPlayerGoal);

  // ピッチ＆スコアボード連動エフェクト
  const pitchEl = document.getElementById('match-2d-pitch');
  if (pitchEl) {
    pitchEl.classList.remove('is-goal-flash-home', 'is-goal-flash-away');
    void pitchEl.offsetWidth;
    pitchEl.classList.add(isHomeGoal ? 'is-goal-flash-home' : 'is-goal-flash-away');
    const netSelector = isHomeGoal ? '.pitch-goal-net.right' : '.pitch-goal-net.left';
    const netEl = pitchEl.querySelector(netSelector);
    if (netEl) {
      netEl.classList.remove('is-net-hit');
      void netEl.offsetWidth;
      netEl.classList.add('is-net-hit');
    }
  }
  const scoreTargetEl = document.getElementById(isHomeGoal ? 'match-live-score-home' : 'match-live-score-away');
  if (scoreTargetEl) {
    scoreTargetEl.classList.remove('is-score-bump');
    void scoreTargetEl.offsetWidth;
    scoreTargetEl.classList.add('is-score-bump');
  }

  const targetPlayer = ev.actor || null;
  const targetClub = ev.club || (isHomeGoal ? homeClub : awayClub);
  const numLabel = targetPlayer && targetPlayer.squadNumber ? `#${targetPlayer.squadNumber}` : '';
  const playerName = targetPlayer && targetPlayer.name ? targetPlayer.name : '選手';
  const clubNameEsc = escapeGoalHtml((targetClub && targetClub.name) ? targetClub.name : '');
  const scorerDisplayHtml = `${numLabel ? `<span class="goal-fx-num mono">${escapeGoalHtml(numLabel)}</span>` : ''}<span class="goal-fx-player-name">${escapeGoalHtml(playerName)}</span>`;
  const venueLabel = isHomeGoal ? 'HOME GOAL' : 'AWAY GOAL';
  const minuteStr = `${ev.minute}'`;
  const compMeta = resolveMatchCompetitionMeta(md);
  const compLabelEsc = escapeGoalHtml(ev.compLabel || compMeta.compLabel || 'ENG-D1');
  const compGoalRaw = Number(ev.compGoalNumber);
  const hasCompGoalNum = Number.isFinite(compGoalRaw) && compGoalRaw >= 1;
  const compGoalNum = hasCompGoalNum ? Math.floor(compGoalRaw) : 0;
  const assistName = (ev.assister && ev.assister.name) ? `${ev.assister.squadNumber ? `#${ev.assister.squadNumber} ` : ''}${ev.assister.name}` : '';

  const tickerEl = document.getElementById('match-score-goal-ticker');
  const bcEl = document.getElementById('match-pitch-goal-broadcast');
  const fsEl = document.getElementById('match-goal-fullscreen');
  if (tickerEl) { tickerEl.classList.add('hidden'); tickerEl.innerHTML = ''; tickerEl.onclick = null; }
  if (fsEl) { fsEl.classList.add('hidden'); fsEl.innerHTML = ''; fsEl.onclick = null; }

  const targetContainer = bcEl || tickerEl;
  if (!targetContainer) return;

  const isLightHexCol = (hex) => {
    const clean = String(hex || '').replace('#', '');
    if (clean.length !== 6) return false;
    const r = parseInt(clean.slice(0, 2), 16) || 0;
    const g = parseInt(clean.slice(2, 4), 16) || 0;
    const b = parseInt(clean.slice(4, 6), 16) || 0;
    return (0.299 * r + 0.587 * g + 0.114 * b) >= 165;
  };
  const goalPrimaryHex = targetTheme.primaryHex || '#2ecc71';
  const goalAccentHex = targetTheme.accentColor || (isLightHexCol(goalPrimaryHex) ? '#f0f3f6' : goalPrimaryHex);
  const goalBandTextHex = isLightHexCol(goalPrimaryHex) ? '#121417' : '#ffffff';

  matchLiveState.goalFreezeActive = true;
  targetContainer.style.setProperty('--goal-primary', goalPrimaryHex);
  targetContainer.style.setProperty('--goal-accent', goalAccentHex);
  targetContainer.style.setProperty('--goal-band-text', goalBandTextHex);
  targetContainer.style.setProperty('--goal-border', targetTheme.tintBorder || 'rgba(46, 204, 113, 0.55)');
  targetContainer.style.setProperty('--goal-bg', targetTheme.tintBg || 'rgba(46, 204, 113, 0.14)');
  targetContainer.style.setProperty('--goal-dur', `${Math.max(1200, Math.round(durationMs))}ms`);
  targetContainer.setAttribute('data-venue-side', venueSide);
  targetContainer.setAttribute('data-player-goal', isPlayerGoal ? '1' : '0');
  targetContainer.classList.add('is-top-cutin');
  targetContainer.classList.toggle('is-home', isHomeGoal);
  targetContainer.classList.toggle('is-away', !isHomeGoal);
  targetContainer.classList.toggle('is-dramatic', isFullscreen);

  const cutinAvatarHtml = (targetPlayer && targetClub && typeof getPlayerAvatarHtml === 'function')
    ? getPlayerAvatarHtml(targetPlayer, targetClub, 'goal-cutin-avatar', 52)
    : '';
  const cutinEmblemHtml = (targetClub && typeof getClubEmblemSvg === 'function')
    ? getClubEmblemSvg(targetClub, 20, 'goal-cutin-emblem')
    : '';
  const clubCode = escapeGoalHtml(typeof getClubShortCode === 'function' ? getClubShortCode(targetClub) : ((targetClub && targetClub.shortCode) || clubNameEsc));
  const clubLabelHtml = clubNameEsc || clubCode;

  const hasScorePair = (ev.afterHomeScore != null && ev.afterAwayScore != null)
    || (matchLiveState && matchLiveState.liveHomeScore != null && matchLiveState.liveAwayScore != null);
  const scoreH = ev.afterHomeScore != null ? ev.afterHomeScore : (matchLiveState ? matchLiveState.liveHomeScore : 0);
  const scoreA = ev.afterAwayScore != null ? ev.afterAwayScore : (matchLiveState ? matchLiveState.liveAwayScore : 0);
  const scoreBlockHtml = hasScorePair ? `
    <div class="goal-cutin-score mono" aria-label="スコア">
      <span class="goal-cutin-score-num${isHomeGoal ? ' is-scorer-side' : ''}">${scoreH}</span>
      <span class="goal-cutin-score-sep">-</span>
      <span class="goal-cutin-score-num${!isHomeGoal ? ' is-scorer-side' : ''}">${scoreA}</span>
    </div>
  ` : '';

  const subParts = [];
  if (assistName) {
    subParts.push(`<span class="goal-cutin-meta-item"><span class="goal-cutin-meta-label mono">A</span>${escapeGoalHtml(assistName)}</span>`);
  }
  if (hasCompGoalNum) {
    subParts.push(`<span class="goal-cutin-meta-item"><span class="goal-cutin-meta-label mono">${compLabelEsc}</span>今季 ${compGoalNum}点目</span>`);
  }
  const subRowHtml = subParts.length > 0
    ? `<div class="goal-cutin-sub">${subParts.join('')}</div>`
    : '';

  targetContainer.innerHTML = `
    <div class="goal-cutin-bar ${isHomeGoal ? 'is-home' : 'is-away'}">
      <div class="goal-cutin-sweep" aria-hidden="true"></div>
      <div class="goal-cutin-lead">
        <span class="goal-cutin-word mono">GOAL</span>
        <span class="goal-cutin-min mono">${minuteStr}</span>
      </div>
      <div class="goal-cutin-media">
        ${cutinAvatarHtml ? `<div class="goal-cutin-avatar-wrap">${cutinAvatarHtml}</div>` : ''}
        ${cutinEmblemHtml ? `<div class="goal-cutin-emblem-wrap">${cutinEmblemHtml}</div>` : ''}
      </div>
      <div class="goal-cutin-body">
        <div class="goal-cutin-kicker">
          <span class="goal-cutin-club">${clubLabelHtml}</span>
        </div>
        <div class="goal-cutin-scorer">${scorerDisplayHtml}</div>
        ${subRowHtml}
      </div>
      ${scoreBlockHtml}
      <div class="goal-cutin-timer" aria-hidden="true"></div>
    </div>
  `;

  targetContainer.classList.remove('hidden', 'is-leaving');
  void targetContainer.offsetWidth;
  if (typeof renderAvatarCanvases === 'function') {
    renderAvatarCanvases(targetContainer);
  }

  targetContainer.onclick = (e) => {
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
    finishMatchGoalPresentation();
  };
  matchLiveState.goalKeyListener = (e) => {
    if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      finishMatchGoalPresentation();
    }
  };
  document.addEventListener('keydown', matchLiveState.goalKeyListener, true);
  matchLiveState.goalResumeTimeoutId = setTimeout(() => {
    finishMatchGoalPresentation();
  }, durationMs);
}

/**
 * 実況ティッカーに1行追加
 */
function appendLiveCommentary(minLabel, text, typeClass = '') {
  const feedEl = document.getElementById('match-live-commentary-feed');
  if (!feedEl) return;
  const line = document.createElement('div');
  line.className = `commentary-line ${typeClass}`;
  line.innerHTML = `<span class="commentary-min">${minLabel}</span><span>${text}</span>`;
  feedEl.appendChild(line);
  feedEl.scrollTop = feedEl.scrollHeight;
}

/**
 * ゴール時の多段階シーケンス（展開 → ラストパス／クロス → フィニッシュ＆着弾）を2D/3D同期で再生
 */
function playGoalSequenceOnPitch(minute, ev, onImpactDone) {
  const ballEl = document.getElementById('match-pitch-ball');
  const svgEl = document.getElementById('match-pitch-svg');
  const isHome = ev.side === 'home';
  const gType = ev.goalType || 'openPlay';
  const speed = Math.max(1, Number(matchLiveState.speed) || 1);
  const stepMs = speed >= 4 ? 210 : (speed === 2 ? 380 : 720);
  const finishDelayMs = speed >= 4 ? 480 : (speed === 2 ? 1150 : 2100);

  if (!Array.isArray(matchLiveState.goalStepTimeoutIds)) {
    matchLiveState.goalStepTimeoutIds = [];
  }
  const scheduleStep = (fn, delay) => {
    const id = setTimeout(fn, delay);
    matchLiveState.goalStepTimeoutIds.push(id);
  };

  const playKickSfx = (vol = 1.0) => {
    if (typeof SoundEngine !== 'undefined' && SoundEngine && typeof SoundEngine.playSfx === 'function') {
      SoundEngine.playSfx('sfx_kick', { volumeScale: vol });
    }
  };

  const sideTokens = (isHome ? matchLiveState.homeBaseTokens : matchLiveState.awayBaseTokens).filter(t => !t.sentOff);
  const allTokens = matchLiveState.homeBaseTokens.concat(matchLiveState.awayBaseTokens);
  allTokens.forEach(t => t.el.classList.remove('active-actor', 'is-assister', 'is-gk-diving', 'is-subbed-in'));

  // 押し込んだ戦術陣形を維持（初期位置へ散らばらせない）
  const goalPhase = gType === 'counter'
    ? 'counter'
    : ((gType === 'crossHeader' || gType === 'corner') ? 'wing_break' : 'between_lines');
  const goalFlank = matchLiveState.attackFlank || (Math.random() < 0.5 ? 'top' : 'bottom');
  const pushBallX = isHome ? 80 : 20;
  const pushBallY = typeof matchLiveState.lastBallY === 'number' ? matchLiveState.lastBallY : 50;
  updateTacticalTeamPositions(ev.side, goalPhase, goalFlank, pushBallX, pushBallY, ev);

  // シューター＆シュート位置決定
  let actorToken = sideTokens.find(t => t.player && ev.actor && t.player.id === ev.actor.id);
  if (!actorToken) {
    const fieldTokens = sideTokens.filter(t => !t.isGk);
    actorToken = fieldTokens[fieldTokens.length - 1] || sideTokens[0];
  }

  let shootX = isHome ? randInt(79, 88) : randInt(12, 21);
  let shootY = randInt(34, 66);
  if (gType === 'penalty') {
    shootX = isHome ? 88 : 12;
    shootY = 50;
  } else if (gType === 'longShot' || gType === 'freeKick') {
    shootX = isHome ? randInt(68, 75) : randInt(25, 32);
    shootY = randInt(34, 66);
  } else if (gType === 'crossHeader' || gType === 'corner') {
    shootX = isHome ? randInt(86, 91) : randInt(9, 14);
    shootY = randInt(40, 60);
  } else if (gType === 'counter') {
    shootX = isHome ? randInt(80, 87) : randInt(13, 20);
    shootY = randInt(38, 62);
  }

  const mdGoal = matchLiveState.matchData;
  const { homeTheme, awayTheme } = resolveSummaryKitThemes(mdGoal && mdGoal.homeClub, mdGoal && mdGoal.awayClub);
  const goalTheme = isHome ? homeTheme : awayTheme;
  const lineColor = goalTheme.accentColor || '#2ecc71';
  const targetX = isHome ? 100 : 0;
  const targetY = randInt(44, 56);

  // アシスト選手探索
  let assisterToken = null;
  if (ev.assister && gType !== 'penalty' && gType !== 'freeKick') {
    assisterToken = sideTokens.find(t => t.player && t.player.id === ev.assister.id && t !== actorToken)
      || sideTokens.find(t => !t.isGk && t !== actorToken)
      || null;
  }

  const startBallX = typeof matchLiveState.lastBallX === 'number' ? matchLiveState.lastBallX : 50;
  const startBallY = typeof matchLiveState.lastBallY === 'number' ? matchLiveState.lastBallY : 50;

  const fireFinishShot = (assistLineHtml = '') => {
    if (actorToken) {
      actorToken.curX = shootX;
      actorToken.curY = shootY;
      const sc = toRenderedPitchCoord(shootX, shootY);
      actorToken.el.style.left = `${sc.x}%`;
      actorToken.el.style.top = `${sc.y}%`;
      actorToken.el.classList.add('active-actor');
    }
    const scDraw = toRenderedPitchCoord(shootX, shootY);
    const tcDraw = toRenderedPitchCoord(targetX, targetY);
    if (svgEl) {
      svgEl.innerHTML = `
        ${assistLineHtml}
        <line x1="${scDraw.x}" y1="${scDraw.y}" x2="${tcDraw.x}" y2="${tcDraw.y}"
          stroke="${lineColor}" stroke-width="2.1" />
        <circle class="pitch-goal-impact-ring" cx="${tcDraw.x}" cy="${tcDraw.y}" r="3.6" fill="none" stroke="${lineColor}" stroke-width="1.4" />
      `;
    }
    if (ballEl) {
      ballEl.style.left = `${tcDraw.x}%`;
      ballEl.style.top = `${tcDraw.y}%`;
    }
    matchLiveState.lastBallHolderId = actorToken && actorToken.player ? actorToken.player.id : null;
    matchLiveState.lastBallX = targetX;
    matchLiveState.lastBallY = targetY;

    playKickSfx(1.0);
    const pitchGoalEl = document.getElementById('match-2d-pitch');
    if (pitchGoalEl) {
      const visualRightGoal = isHome !== isMatchSidesSwapped();
      const netTarget = pitchGoalEl.querySelector(visualRightGoal ? '.pitch-goal-net.right-net' : '.pitch-goal-net.left-net');
      if (netTarget) {
        netTarget.classList.remove('is-net-hit');
        void netTarget.offsetWidth;
        netTarget.classList.add('is-net-hit');
      }
    }

    const shotArc = (gType === 'freeKick' || gType === 'longShot') ? 0.72 : 0.36;
    syncMatchPitch3dFrame({
      fromX: shootX,
      fromY: shootY,
      arcHeight: shotArc,
      durationMs: Math.max(220, Math.round(stepMs * 0.85)),
      showTrail: true,
      trailColor: lineColor,
      isGoal: true,
      isShot: true,
      scoringSide: isHome ? 'home' : 'away'
    });

    scheduleStep(() => {
      if (typeof onImpactDone === 'function') onImpactDone();
    }, finishDelayMs);
  };

  if (assisterToken) {
    // 3段階：Step 1(アシスト選手へ展開) -> Step 2(ラストパス/クロス) -> Step 3(フィニッシュ)
    let ax = assisterToken.curX;
    let ay = assisterToken.curY;
    if (gType === 'corner') {
      ax = isHome ? 97 : 3;
      ay = Math.random() < 0.5 ? 6 : 94;
    } else if (gType === 'crossHeader') {
      ax = isHome ? randInt(76, 88) : randInt(12, 24);
      ay = Math.random() < 0.5 ? randInt(10, 18) : randInt(82, 90);
    } else if (gType === 'counter') {
      ax = isHome ? randInt(44, 58) : randInt(42, 56);
      ay = randInt(28, 72);
    } else {
      ax = isHome ? clamp(shootX - randInt(12, 18), 48, 80) : clamp(shootX + randInt(12, 18), 20, 52);
      ay = clamp(shootY + (Math.random() < 0.5 ? -randInt(14, 22) : randInt(14, 22)), 14, 86);
    }

    // Step 1: アシスト選手がボールを受け、シューターが少し手前から走り込む
    assisterToken.curX = ax;
    assisterToken.curY = ay;
    const ac = toRenderedPitchCoord(ax, ay);
    assisterToken.el.style.left = `${ac.x}%`;
    assisterToken.el.style.top = `${ac.y}%`;
    assisterToken.el.classList.add('is-assister');

    if (actorToken) {
      const preRunX = isHome ? clamp(shootX - 8, 50, 88) : clamp(shootX + 8, 12, 50);
      const preRunY = clamp(shootY + (ay < 50 ? 6 : -6), 16, 84);
      actorToken.curX = preRunX;
      actorToken.curY = preRunY;
      const prc = toRenderedPitchCoord(preRunX, preRunY);
      actorToken.el.style.left = `${prc.x}%`;
      actorToken.el.style.top = `${prc.y}%`;
    }

    const s0c = toRenderedPitchCoord(startBallX, startBallY);
    if (svgEl) {
      svgEl.innerHTML = `<line class="pitch-pass-trail" x1="${s0c.x}" y1="${s0c.y}" x2="${ac.x}" y2="${ac.y}" stroke="rgba(255,255,255,0.45)" stroke-width="1.2" stroke-dasharray="2.5,2.5"/>`;
    }
    if (ballEl) {
      ballEl.style.left = `${ac.x}%`;
      ballEl.style.top = `${ac.y}%`;
    }
    matchLiveState.lastBallX = ax;
    matchLiveState.lastBallY = ay;
    syncMatchPitch3dFrame({
      fromX: startBallX,
      fromY: startBallY,
      arcHeight: 0.28,
      durationMs: Math.max(180, Math.round(stepMs * 0.85)),
      showTrail: true,
      trailColor: '#ffffff'
    });

    // Step 2: アシスト選手からシューターへラストパス／クロス
    scheduleStep(() => {
      if (actorToken) {
        actorToken.curX = shootX;
        actorToken.curY = shootY;
        const sc = toRenderedPitchCoord(shootX, shootY);
        actorToken.el.style.left = `${sc.x}%`;
        actorToken.el.style.top = `${sc.y}%`;
        actorToken.el.classList.add('active-actor');
      }
      const sc2 = toRenderedPitchCoord(shootX, shootY);
      let assistLineHtml = '';
      if (gType === 'crossHeader' || gType === 'corner') {
        const ctrlX = (ac.x + sc2.x) / 2 + ((isHome !== isMatchSidesSwapped()) ? 4 : -4);
        const ctrlY = (ac.y + sc2.y) / 2 + (ac.y < 50 ? -6 : 6);
        assistLineHtml = `<path class="pitch-assist-path" d="M ${ac.x} ${ac.y} Q ${ctrlX} ${ctrlY} ${sc2.x} ${sc2.y}" fill="none" stroke="rgba(255,255,255,0.72)" stroke-width="1.35" stroke-dasharray="2.5,2"/>`;
      } else {
        assistLineHtml = `<line class="pitch-assist-path" x1="${ac.x}" y1="${ac.y}" x2="${sc2.x}" y2="${sc2.y}" stroke="rgba(255,255,255,0.70)" stroke-width="1.35" stroke-dasharray="2.5,2"/>`;
      }
      if (svgEl) svgEl.innerHTML = assistLineHtml;
      if (ballEl) {
        ballEl.style.left = `${sc2.x}%`;
        ballEl.style.top = `${sc2.y}%`;
      }
      matchLiveState.lastBallX = shootX;
      matchLiveState.lastBallY = shootY;
      playKickSfx(0.55);
      const passArc = (gType === 'crossHeader' || gType === 'corner') ? 1.45 : (gType === 'counter' ? 0.65 : 0.25);
      syncMatchPitch3dFrame({
        fromX: ax,
        fromY: ay,
        arcHeight: passArc,
        durationMs: Math.max(180, Math.round(stepMs * 0.88)),
        showTrail: true,
        trailColor: '#ffffff'
      });

      // Step 3: フィニッシュ＆ゴールイン
      scheduleStep(() => fireFinishShot(assistLineHtml), stepMs);
    }, stepMs);
  } else {
    // 2段階（単独突破 / PK / 直接FK）：Step 1(シューターへセット＆持ち込み) -> Step 2(フィニッシュ)
    if (actorToken) {
      actorToken.curX = shootX;
      actorToken.curY = shootY;
      const sc = toRenderedPitchCoord(shootX, shootY);
      actorToken.el.style.left = `${sc.x}%`;
      actorToken.el.style.top = `${sc.y}%`;
      actorToken.el.classList.add('active-actor');
      if (ballEl) {
        ballEl.style.left = `${sc.x}%`;
        ballEl.style.top = `${sc.y}%`;
      }
    }
    matchLiveState.lastBallX = shootX;
    matchLiveState.lastBallY = shootY;
    syncMatchPitch3dFrame({
      fromX: startBallX,
      fromY: startBallY,
      arcHeight: gType === 'penalty' || gType === 'freeKick' ? 0 : 0.22,
      durationMs: Math.max(160, Math.round(stepMs * 0.8)),
      showTrail: gType !== 'penalty' && gType !== 'freeKick',
      trailColor: '#ffffff'
    });
    scheduleStep(() => fireFinishShot(''), stepMs);
  }
}

/**
 * 試合経過タイマーの開始・再開
 */
function startMatchLiveTimer() {
  if (typeof _simPitchRafId !== 'undefined' && _simPitchRafId) {
    _simPitchWasTimerRunning = true;
    return;
  }
  if (matchLiveState.timerId) {
    clearInterval(matchLiveState.timerId);
    matchLiveState.timerId = null;
  }
  if (Array.isArray(matchLiveState.subStepTimeoutIds)) {
    matchLiveState.subStepTimeoutIds.forEach(id => clearTimeout(id));
    matchLiveState.subStepTimeoutIds = [];
  } else {
    matchLiveState.subStepTimeoutIds = [];
  }

  // ハイブリッド通常進行速度（1x: 520ms/分, 2x: 280ms/分, 4x: 110ms/分）
  const sp = matchLiveState.speed === 4 ? 4 : (matchLiveState.speed === 2 ? 2 : 1);
  const baseInterval = sp === 4 ? 110 : (sp === 2 ? 280 : 520);

  // 通常時間帯の滑らかな2D陣形スライド用トランジション
  const moveDuration = Math.round(baseInterval * 0.92);
  const pitchTokens = document.querySelectorAll('.pitch-2d-token');
  pitchTokens.forEach(el => {
    el.style.transition = `left ${moveDuration}ms ease-out, top ${moveDuration}ms ease-out`;
  });
  const ballEl = document.getElementById('match-pitch-ball');
  if (ballEl) {
    ballEl.style.transition = `left ${Math.round(moveDuration * 0.90)}ms ease-out, top ${Math.round(moveDuration * 0.90)}ms ease-out`;
  }

  matchLiveState.timerId = setInterval(() => {
    if (!['FIRST_HALF', 'SECOND_HALF', 'EXTRA_FIRST_HALF', 'EXTRA_SECOND_HALF'].includes(matchLiveState.status)) {
      clearInterval(matchLiveState.timerId);
      matchLiveState.timerId = null;
      return;
    }
    if (matchLiveState.highlightActive || matchLiveState.goalFreezeActive) return;

    matchLiveState.minute += 1;
    const min = matchLiveState.minute;

    const clockEl = document.getElementById('match-live-clock');
    if (clockEl) clockEl.textContent = `${String(min).padStart(2, '0')}'`;

    const ev = matchLiveState.timelineByMinute[min] || null;
    updateMatchMomentumBar(min);

    const isHighSpeed = (matchLiveState.speed || 1) >= 4;
    const playMatchSfx = (key, opts) => {
      if (typeof SoundEngine !== 'undefined' && SoundEngine && typeof SoundEngine.playSfx === 'function') {
        SoundEngine.playSfx(key, opts);
      }
    };

    const hlSet = matchLiveState.highlightMinuteSet;
    const shouldPlayHighlight = Boolean(
      ev && (
        ev.type === 'goal'
        || (!isHighSpeed && (ev.type === 'save' || ev.type === 'shot') && hlSet && hlSet.has(min))
      )
    );

    if (shouldPlayHighlight) {
      // 時計を止めて台本ベースのハイライトシーンを等速再生
      clearInterval(matchLiveState.timerId);
      matchLiveState.timerId = null;
      playHighlightScriptPlayer(ev, () => {
        if (['FIRST_HALF', 'SECOND_HALF', 'EXTRA_FIRST_HALF', 'EXTRA_SECOND_HALF'].includes(matchLiveState.status)
          && !matchLiveState.goalFreezeActive) {
          startMatchLiveTimer();
        }
      });
      return;
    }

    if (ev && (ev.type === 'sub' || ev.type === 'red')) {
      // 交代・退場はトークン状態とミニバナーのみ即反映
      animatePitchStep(min, ev, { isSubStep: false, stepDurMs: baseInterval });
    } else {
      // 通常分およびログ流しイベント：引きカメラのゆったりしたアンビエント陣形押し引き
      animateAmbientPitchStep(min, baseInterval);
    }

    if (ev) {
      if (ev.type === 'save') {
        if (ev.side === 'home') {
          matchLiveState.liveHomeShots += 1;
          matchLiveState.liveHomeOnTarget += 1;
        } else {
          matchLiveState.liveAwayShots += 1;
          matchLiveState.liveAwayOnTarget += 1;
        }
        appendLiveCommentary(`${min}'`, ev.text, 'ev-save');
        if (!isHighSpeed) {
          playMatchSfx('sfx_kick');
          playMatchSfx('sfx_applause', { delayMs: 80, volumeScale: 0.72 });
        }
      } else if (ev.type === 'shot') {
        if (ev.side === 'home') matchLiveState.liveHomeShots += 1;
        else matchLiveState.liveAwayShots += 1;
        appendLiveCommentary(`${min}'`, ev.text, '');
        if (!isHighSpeed) {
          playMatchSfx('sfx_kick');
          playMatchSfx('sfx_crowd_groan', { delayMs: 90, volumeScale: 0.55 });
        }
      } else if (ev.type === 'sub') {
        appendLiveCommentary(`${min}'`, ev.text, 'ev-sub');
        if (!isHighSpeed) {
          playMatchSfx('sfx_applause', { volumeScale: 0.45 });
        }
      } else if (ev.type === 'red') {
        appendLiveCommentary(`${min}'`, ev.text, 'ev-red');
        playMatchSfx('sfx_whistle_short');
        playMatchSfx('sfx_crowd_boo', { delayMs: 110 });
      }
    } else if ((min % 9 === 0 && min < 44) || (min > 46 && min < 88 && min % 9 === 0) || (min > 91 && min < 119 && min % 7 === 0)) {
      const md = matchLiveState.matchData;
      if (md) {
        const isHomeAtk = Math.random() * 100 < (md.homePossession || 50);
        const atkClub = isHomeAtk ? md.homeClub : md.awayClub;
        const playTexts = [
          `${atkClub.name} が中盤でパスを繋ぎながら相手ブロックの隙を窺う。`,
          `${atkClub.name} がサイドへ大きく展開し、クロスからチャンスを模索。`,
          `中盤での激しいボールの奪い合い。両チーム集中した守備を見せる。`,
          `${atkClub.name} が前線から連動したプレスをかけてボールを奪取！`
        ];
        appendLiveCommentary(`${min}'`, playTexts[randInt(0, playTexts.length - 1)], '');
      }
    }

    // 前半45分到達時：環境設定「ハーフタイム自動進行」がONなら自動で後半開始、OFFなら一時停止
    if (min >= 45 && matchLiveState.status === 'FIRST_HALF') {
      clearInterval(matchLiveState.timerId);
      matchLiveState.timerId = null;
      matchLiveState.status = 'HALFTIME';
      playMatchSfx('sfx_whistle_short');

      if (appSettings.autoHalftimeResume) {
        appendLiveCommentary(`45'`, '前半終了！ハーフタイム自動進行によりそのまま後半へ入ります。', 'ev-period');
        resumeSecondHalfMatch();
        return;
      }

      appendLiveCommentary(`45'`, '前半終了のホイッスル！ハーフタイムに入ります。', 'ev-period');

      const htOverlay = document.getElementById('match-halftime-overlay');
      const htBadge = document.getElementById('match-halftime-badge');
      const htBtn = document.getElementById('btn-match-resume-second-half');
      const htScore = document.getElementById('halftime-score-display');
      const htStats = document.getElementById('halftime-stats-mini');
      const htDetails = document.getElementById('halftime-details');
      const md = matchLiveState.matchData;
      if (htBadge) htBadge.textContent = '前半終了';
      if (htBtn) htBtn.textContent = '▶ 後半キックオフ';
      if (htScore) htScore.textContent = `${matchLiveState.liveHomeScore} - ${matchLiveState.liveAwayScore}`;
      if (htStats && md) {
        htStats.textContent = `支配率 ${md.homePossession}% : ${md.awayPossession}% ｜ シュート ${matchLiveState.liveHomeShots}(枠内${matchLiveState.liveHomeOnTarget}) : ${matchLiveState.liveAwayShots}(枠内${matchLiveState.liveAwayOnTarget})`;
      }
      if (htDetails && md) {
        htDetails.innerHTML = buildHalftimeDetailsHtml(md);
      }
      if (htOverlay) htOverlay.classList.remove('hidden');
      return;
    }

    // 後半90分到達時：延長戦 / 即PK / FULLTIME の分岐
    if (min >= 90 && matchLiveState.status === 'SECOND_HALF') {
      clearInterval(matchLiveState.timerId);
      updateMatchMomentumBar(90);
      matchLiveState.timerId = null;
      const md = matchLiveState.matchData;

      if (md && md.isExtraTime) {
        matchLiveState.status = 'ET_BREAK_START';
        playMatchSfx('sfx_whistle_short');
        const msg90 = md.twoLegContext && md.twoLegContext.leg === 2
          ? '90分終了！2戦合計スコア同点のため延長戦（30分）へ突入します！'
          : '90分終了！決着がつかず延長戦（30分）へ突入します！';
        if (appSettings.autoHalftimeResume) {
          appendLiveCommentary(`90'`, `${msg90} そのまま延長前半へ入ります。`, 'ev-period');
          startExtraTimeFirstHalf();
          return;
        }
        appendLiveCommentary(`90'`, msg90, 'ev-period');
        const htOverlay = document.getElementById('match-halftime-overlay');
        const htBadge = document.getElementById('match-halftime-badge');
        const htBtn = document.getElementById('btn-match-resume-second-half');
        const htScore = document.getElementById('halftime-score-display');
        const htStats = document.getElementById('halftime-stats-mini');
        const htDetails = document.getElementById('halftime-details');
        if (htBadge) htBadge.textContent = '90分終了　延長戦へ';
        if (htBtn) htBtn.textContent = '延長前半キックオフ';
        if (htScore) htScore.textContent = `${matchLiveState.liveHomeScore} - ${matchLiveState.liveAwayScore}`;
        if (htStats) {
          const aggLine = (md.twoLegContext && md.twoLegContext.leg === 2)
            ? `2戦合計 ${(md.twoLegContext.firstLegForCurrentHome || 0) + matchLiveState.liveHomeScore} - ${(md.twoLegContext.firstLegForCurrentAway || 0) + matchLiveState.liveAwayScore}（前後半15分ずつ延長戦）`
            : '前後半15分ずつの延長戦を行います';
          htStats.textContent = aggLine;
        }
        if (htDetails) htDetails.innerHTML = buildHalftimeDetailsHtml(md);
        if (htOverlay) htOverlay.classList.remove('hidden');
        return;
      }

      if (md && !md.isExtraTime && md.pkHome != null && md.pkAway != null) {
        playMatchSfx('sfx_whistle_short');
        appendLiveCommentary(`90'`, '90分終了・同点！大会規定により延長なし・即PK戦へ突入します！', 'ev-period');
        startPenaltyShootoutStage();
        return;
      }

      matchLiveState.status = 'FULLTIME';
      playMatchSfx('sfx_whistle_long');
      if (md) {
        const shEl = document.getElementById('match-live-score-home');
        const saEl = document.getElementById('match-live-score-away');
        if (shEl) shEl.textContent = md.homeScore;
        if (saEl) saEl.textContent = md.awayScore;
        if (typeof updateMatchLiveScoreboardBanner === 'function') updateMatchLiveScoreboardBanner();
        const aggEndNote = (md.twoLegContext && md.twoLegContext.leg === 2)
          ? ` (2戦合計 ${md.twoLegContext.aggHome} - ${md.twoLegContext.aggAway})`
          : (md.twoLegContext && md.twoLegContext.leg === 1 ? ' (第1戦終了・第2戦へ)' : '');
        appendLiveCommentary(`90'`, `試合終了！ ${md.homeClub.name} ${md.homeScore} - ${md.awayScore} ${md.awayClub.name}${aggEndNote}`, 'ev-period');
      }

      const btnSkipLive = document.getElementById('btn-match-skip-to-summary');
      if (btnSkipLive) btnSkipLive.classList.add('hidden');
      const btnSummaryFooter = document.getElementById('btn-match-to-summary-footer');
      if (btnSummaryFooter) {
        btnSummaryFooter.classList.remove('hidden');
        btnSummaryFooter.classList.add('btn-match-to-summary-pulse');
      }
      return;
    }

    // 延長前半105分到達時：延長ハーフタイム
    if (min >= 105 && matchLiveState.status === 'EXTRA_FIRST_HALF') {
      clearInterval(matchLiveState.timerId);
      updateMatchMomentumBar(105);
      matchLiveState.timerId = null;
      matchLiveState.status = 'ET_HALFTIME';
      playMatchSfx('sfx_whistle_short');
      const md = matchLiveState.matchData;

      if (appSettings.autoHalftimeResume) {
        appendLiveCommentary(`105'`, '延長前半終了！そのまま延長後半へ入ります。', 'ev-period');
        startExtraTimeSecondHalf();
        return;
      }
      appendLiveCommentary(`105'`, '延長前半終了。コートチェンジして残り15分へ臨みます。', 'ev-period');
      const htOverlay = document.getElementById('match-halftime-overlay');
      const htBadge = document.getElementById('match-halftime-badge');
      const htBtn = document.getElementById('btn-match-resume-second-half');
      const htScore = document.getElementById('halftime-score-display');
      const htStats = document.getElementById('halftime-stats-mini');
      const htDetails = document.getElementById('halftime-details');
      if (htBadge) htBadge.textContent = '延長前半終了';
      if (htBtn) htBtn.textContent = '▶ 延長後半キックオフ';
      if (htScore) htScore.textContent = `${matchLiveState.liveHomeScore} - ${matchLiveState.liveAwayScore}`;
      if (htStats) {
        htStats.textContent = (md && md.twoLegContext && md.twoLegContext.leg === 2)
          ? `2戦合計 ${(md.twoLegContext.firstLegForCurrentHome || 0) + matchLiveState.liveHomeScore} - ${(md.twoLegContext.firstLegForCurrentAway || 0) + matchLiveState.liveAwayScore}`
          : '残り15分（決着しない場合はPK戦）';
      }
      if (htDetails) htDetails.innerHTML = '';
      if (htOverlay) htOverlay.classList.remove('hidden');
      return;
    }

    // 延長後半120分到達時：PK戦または試合終了 (AET)
    if (min >= 120 && matchLiveState.status === 'EXTRA_SECOND_HALF') {
      clearInterval(matchLiveState.timerId);
      updateMatchMomentumBar(120);
      matchLiveState.timerId = null;
      const md = matchLiveState.matchData;

      if (md && md.pkHome != null && md.pkAway != null) {
        playMatchSfx('sfx_whistle_short');
        appendLiveCommentary(`120'`, '延長戦120分終了！勝敗の行方はPK戦へ委ねられます！', 'ev-period');
        startPenaltyShootoutStage();
        return;
      }

      matchLiveState.status = 'FULLTIME';
      playMatchSfx('sfx_whistle_long');
      if (md) {
        const shEl = document.getElementById('match-live-score-home');
        const saEl = document.getElementById('match-live-score-away');
        if (shEl) shEl.textContent = md.homeScore;
        if (saEl) saEl.textContent = md.awayScore;
        if (typeof updateMatchLiveScoreboardBanner === 'function') updateMatchLiveScoreboardBanner();
        const aggEndNote = (md.twoLegContext && md.twoLegContext.leg === 2)
          ? ` / 2戦合計 ${md.twoLegContext.aggHome} - ${md.twoLegContext.aggAway}`
          : '';
        appendLiveCommentary(`120'`, `延長戦終了！ ${md.homeClub.name} ${md.homeScore} - ${md.awayScore} ${md.awayClub.name} (AET${aggEndNote})`, 'ev-period');
      }

      const btnSkipLive = document.getElementById('btn-match-skip-to-summary');
      if (btnSkipLive) btnSkipLive.classList.add('hidden');
      const btnSummaryFooter = document.getElementById('btn-match-to-summary-footer');
      if (btnSummaryFooter) {
        btnSummaryFooter.classList.remove('hidden');
        btnSummaryFooter.classList.add('btn-match-to-summary-pulse');
      }
    }
  }, baseInterval);
}

function updateMatchLiveScoreboardBanner() {
  const aggEl = document.getElementById('match-live-agg-note');
  const md = matchLiveState.matchData;
  if (typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer && typeof Stadium3DViewer.updateMatchScoreboard === 'function') {
    const isFt = matchLiveState.status === 'FULLTIME';
    const isPk = matchLiveState.status === 'PENALTY_SHOOTOUT';
    Stadium3DViewer.updateMatchScoreboard({
      homeScore: Number(matchLiveState.liveHomeScore || 0),
      awayScore: Number(matchLiveState.liveAwayScore || 0),
      clockText: isPk ? 'PENALTIES' : (isFt ? 'FULL TIME' : (matchLiveState.minute ? `${matchLiveState.minute}'` : "00'"))
    });
  }
  if (!aggEl || !md) return;
  const parts = [];
  if (md.twoLegContext && md.twoLegContext.isTwoLeg && md.twoLegContext.leg === 2) {
    const fH = md.twoLegContext.firstLegForCurrentHome || 0;
    const fA = md.twoLegContext.firstLegForCurrentAway || 0;
    const liveAggH = fH + (matchLiveState.liveHomeScore || 0);
    const liveAggA = fA + (matchLiveState.liveAwayScore || 0);
    parts.push(`(${liveAggH}-${liveAggA})`);
  }
  if (matchLiveState.status === 'PENALTY_SHOOTOUT' || (matchLiveState.status === 'FULLTIME' && md.pkHome != null)) {
    parts.push(`PK ${matchLiveState.pkLiveHome}-${matchLiveState.pkLiveAway}`);
  } else if (matchLiveState.status === 'EXTRA_FIRST_HALF' || matchLiveState.status === 'ET_HALFTIME' || matchLiveState.status === 'EXTRA_SECOND_HALF') {
    parts.push('ET');
  }
  if (parts.length > 0) {
    aggEl.textContent = parts.join(' ');
    aggEl.classList.remove('hidden');
  } else {
    aggEl.textContent = '';
    aggEl.classList.add('hidden');
  }
}

function startExtraTimeFirstHalf() {
  if (typeof SoundEngine !== 'undefined' && SoundEngine && typeof SoundEngine.playSfx === 'function') {
    SoundEngine.playSfx('sfx_whistle_short');
  }
  const htOverlay = document.getElementById('match-halftime-overlay');
  if (htOverlay) htOverlay.classList.add('hidden');
  const popupEl = document.getElementById('match-pitch-event-popup');
  if (popupEl) popupEl.classList.add('hidden');

  matchLiveState.minute = 90;
  matchLiveState.status = 'EXTRA_FIRST_HALF';
  expandMomentumBarForExtraTime();
  updateMatchLiveScoreboardBanner();

  const clockEl = document.getElementById('match-live-clock');
  if (clockEl) clockEl.textContent = "91'";
  const ballEl = document.getElementById('match-pitch-ball');
  if (ballEl) {
    ballEl.style.left = '50%';
    ballEl.style.top = '50%';
  }
  appendLiveCommentary(`91'`, '延長前半キックオフ！', 'ev-period');
  startMatchLiveTimer();
}

function startExtraTimeSecondHalf() {
  if (typeof SoundEngine !== 'undefined' && SoundEngine && typeof SoundEngine.playSfx === 'function') {
    SoundEngine.playSfx('sfx_whistle_short');
  }
  const htOverlay = document.getElementById('match-halftime-overlay');
  if (htOverlay) htOverlay.classList.add('hidden');
  const popupEl = document.getElementById('match-pitch-event-popup');
  if (popupEl) popupEl.classList.add('hidden');

  matchLiveState.minute = 105;
  matchLiveState.status = 'EXTRA_SECOND_HALF';
  updateMatchLiveScoreboardBanner();

  const clockEl = document.getElementById('match-live-clock');
  if (clockEl) clockEl.textContent = "106'";
  const ballEl = document.getElementById('match-pitch-ball');
  if (ballEl) {
    ballEl.style.left = '50%';
    ballEl.style.top = '50%';
  }
  matchLiveState.lastBallX = 50;
  matchLiveState.lastBallY = 50;
  syncMatchPitch3dFrame({ immediate: true });
  appendLiveCommentary(`106'`, '延長後半キックオフ！最後の15分間が始まります！', 'ev-period');
  startMatchLiveTimer();
}

function buildPkOutcomeIconSvg(outcome) {
  if (outcome === 'goal') {
    return '<svg class="pk-icon-svg" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.4L6.6 11.4L12.6 4.8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }
  if (outcome === 'saved') {
    return '<svg class="pk-icon-svg" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 9.2V5.2a.8.8 0 0 1 1.6 0V7.5V4.4a.8.8 0 0 1 1.6 0V7.5V4.8a.8.8 0 0 1 1.6 0V7.8V6a.8.8 0 0 1 1.6 0v3.8c0 1.9-1.3 3.2-3.2 3.2H7.4C5.9 13 5 11.8 5 10.2V9.2z" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round"/></svg>';
  }
  if (outcome === 'missed') {
    return '<svg class="pk-icon-svg" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5L11.5 11.5M11.5 4.5L4.5 11.5" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/></svg>';
  }
  return '';
}

function buildPkGoalVisualSvg(kick, animate = false, gkAccentHex = '#f39c12') {
  // 正面ゴール枠: x=42..198 (幅156), y=18..76 (高さ58), スポット=(120, 95)
  const netLines = [];
  for (let x = 56; x <= 184; x += 16) {
    netLines.push(`<line x1="${x}" y1="18" x2="${x}" y2="76"/>`);
  }
  for (let y = 30; y <= 66; y += 12) {
    netLines.push(`<line x1="42" y1="${y}" x2="198" y2="${y}"/>`);
  }

  let ballTx = 0;
  let ballTy = 0;
  let impactX = 120;
  let impactY = 95;
  let gkClass = 'is-idle';
  let netClass = '';
  let impactHtml = '';
  let trailHtml = '';
  let outcomeCls = 'is-idle';

  if (kick) {
    const aimX = kick.aimX || 'left';
    const aimY = kick.aimY || 'bottom';
    const gkDive = kick.gkDive || (kick.outcome === 'saved' ? aimX : 'center');

    let tx = aimX === 'left' ? 66 : (aimX === 'right' ? 174 : 120);
    let ty = aimY === 'top' ? 32 : 62;

    if (kick.outcome === 'missed') {
      if (kick.missType === 'bar') {
        ty = 16;
      } else if (kick.missType === 'post') {
        tx = aimX === 'right' ? 200 : 40;
        ty = 44;
      } else {
        tx = aimX === 'right' ? 220 : 20;
        ty = 34;
      }
    } else if (kick.outcome === 'saved') {
      tx = aimX === 'left' ? 74 : (aimX === 'right' ? 166 : 120);
      ty = aimY === 'top' ? 38 : 58;
    }

    ballTx = tx - 120;
    ballTy = ty - 95;
    impactX = tx;
    impactY = ty;
    gkClass = gkDive === 'left' ? 'is-dive-left' : (gkDive === 'right' ? 'is-dive-right' : 'is-dive-center');
    outcomeCls = kick.scored ? 'is-goal' : (kick.outcome === 'saved' ? 'is-saved' : 'is-missed');
    if (kick.scored) netClass = 'is-net-hit';

    const trailColor = kick.scored ? '#2ecc71' : (kick.outcome === 'saved' ? '#f39c12' : '#e74c3c');
    trailHtml = `<line class="pk-ball-trail ${animate ? 'is-anim' : ''}" x1="120" y1="95" x2="${tx}" y2="${ty}" stroke="${trailColor}" stroke-width="1.6" stroke-dasharray="3 3"/>`;
    impactHtml = `<circle class="pk-impact-ring ${outcomeCls} ${animate ? 'is-anim' : ''}" cx="${tx}" cy="${ty}" r="9" fill="none" stroke="${trailColor}" stroke-width="2"/>`;
  }

  return `
    <div class="pk-goal-visual ${outcomeCls} ${animate ? 'is-animating' : ''}">
      <svg class="pk-goal-svg" viewBox="0 0 240 106" aria-hidden="true">
        <line x1="12" y1="76" x2="228" y2="76" stroke="rgba(255,255,255,0.16)" stroke-width="1.2"/>
        <ellipse cx="120" cy="95" rx="4.5" ry="1.8" fill="rgba(255,255,255,0.32)"/>
        <g class="pk-goal-net ${netClass}" stroke="rgba(255,255,255,0.10)" stroke-width="0.9">
          ${netLines.join('')}
        </g>
        <path class="pk-goal-frame" d="M42 76V18H198V76" fill="none" stroke="#e5e7eb" stroke-width="3" stroke-linecap="square" stroke-linejoin="miter"/>
        ${trailHtml}
        <g class="pk-gk-figure ${gkClass} ${animate ? 'is-anim' : ''}" style="--gk-color:${gkAccentHex};">
          <circle cx="120" cy="48" r="5" fill="var(--gk-color)"/>
          <path d="M112 63L116 54H124L128 63" fill="none" stroke="var(--gk-color)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M108 55L116 55M124 55L132 55" stroke="#f8fafc" stroke-width="2.4" stroke-linecap="round"/>
          <path d="M117 63L115 74M123 63L125 74" stroke="var(--gk-color)" stroke-width="2.2" stroke-linecap="round"/>
        </g>
        ${impactHtml}
        <g class="pk-ball-node ${animate ? 'is-anim' : (kick ? 'is-settled' : 'is-idle')}" style="--pk-tx:${ballTx}px; --pk-ty:${ballTy}px;">
          <circle cx="120" cy="95" r="5.2" fill="#f8fafc" stroke="#111827" stroke-width="1.2"/>
          <circle cx="118.6" cy="93.6" r="1.4" fill="#111827"/>
        </g>
      </svg>
    </div>
  `;
}

function resolveClubStarterGk(club) {
  if (!club || !Array.isArray(club.players)) return null;
  const gks = club.players.filter(p => p && !p.isRetired && (p.primaryPosition || p.assignedPos || p.pos) === 'GK');
  return gks.find(p => p.isStarter) || gks[0] || null;
}

function resolveKickPlayerObj(club, kick) {
  if (!club || !kick || !Array.isArray(club.players)) return null;
  return club.players.find(p => p && (p.id === kick.kickerId || p.name === kick.kickerName)) || null;
}

function renderLivePenaltyStage(options = {}) {
  const stageEl = document.getElementById('match-pk-stage');
  const md = matchLiveState.matchData;
  if (!stageEl || !md) return;

  const animateLastKick = Boolean(options && options.animateLastKick);
  const history = Array.isArray(md.pkHistory) ? md.pkHistory : [];
  const revealed = history.slice(0, matchLiveState.pkCursor);
  const isFinished = matchLiveState.pkCursor >= history.length;
  const maxShownRound = Math.max(5, revealed.reduce((mx, k) => Math.max(mx, k.round || 5), 5));

  const renderSideDots = (side) => {
    const items = [];
    for (let r = 1; r <= maxShownRound; r++) {
      const k = revealed.find(x => x.side === side && x.round === r);
      if (!k) {
        items.push(`<span class="pk-dot pending" title="${r}巡目 未実施" aria-label="未実施"></span>`);
      } else if (k.scored) {
        items.push(`<span class="pk-dot goal" title="${r}巡目 ${k.kickerName} 成功" aria-label="成功">${buildPkOutcomeIconSvg('goal')}</span>`);
      } else if (k.outcome === 'saved') {
        items.push(`<span class="pk-dot saved" title="${r}巡目 ${k.kickerName} GKセーブ" aria-label="セーブ">${buildPkOutcomeIconSvg('saved')}</span>`);
      } else {
        items.push(`<span class="pk-dot missed" title="${r}巡目 ${k.kickerName} 枠外" aria-label="枠外">${buildPkOutcomeIconSvg('missed')}</span>`);
      }
    }
    return items.join('');
  };

  const lastKick = revealed.length > 0 ? revealed[revealed.length - 1] : null;
  const nextKick = !isFinished ? history[matchLiveState.pkCursor] : null;
  const homeCode = typeof getClubShortCode === 'function' ? getClubShortCode(md.homeClub) : ((md.homeClub && md.homeClub.shortCode) || 'HOM');
  const awayCode = typeof getClubShortCode === 'function' ? getClubShortCode(md.awayClub) : ((md.awayClub && md.awayClub.shortCode) || 'AWY');
  const homeEmblem = typeof getClubEmblemSvg === 'function' ? getClubEmblemSvg(md.homeClub, 16, 'pk-team-emblem') : '';
  const awayEmblem = typeof getClubEmblemSvg === 'function' ? getClubEmblemSvg(md.awayClub, 16, 'pk-team-emblem') : '';

  // 局面インジケーター（次キック優先、決着後は空）
  const activePressure = (!isFinished && nextKick && nextKick.pressureTag) ? nextKick.pressureTag : '';
  const pressureCls = activePressure === 'MATCH POINT'
    ? 'is-match-point'
    : (activePressure === 'MUST SCORE' ? 'is-must-score' : 'is-sudden-death');
  const pressureHtml = activePressure
    ? `<span class="pk-stage-pressure mono ${pressureCls}">${activePressure}</span>`
    : '';

  // 対決表示用の選手＆GK（蹴った直後は直前キックの2人、それ以外は次キックの2人）
  const focusKick = (animateLastKick || isFinished) ? (lastKick || nextKick) : (nextKick || lastKick);
  const kickerClub = focusKick ? (focusKick.side === 'home' ? md.homeClub : md.awayClub) : md.homeClub;
  const gkClub = focusKick ? (focusKick.side === 'home' ? md.awayClub : md.homeClub) : md.awayClub;
  const kickerObj = resolveKickPlayerObj(kickerClub, focusKick);
  const gkObj = resolveClubStarterGk(gkClub);

  const kickerAvatarHtml = (kickerObj && kickerClub && typeof getPlayerAvatarHtml === 'function')
    ? getPlayerAvatarHtml(kickerObj, kickerClub, 'pk-duel-avatar', 34)
    : '<span class="pk-duel-avatar-fallback mono">PK</span>';
  const gkAvatarHtml = (gkObj && gkClub && typeof getPlayerAvatarHtml === 'function')
    ? getPlayerAvatarHtml(gkObj, gkClub, 'pk-duel-avatar', 34)
    : '<span class="pk-duel-avatar-fallback mono">GK</span>';
  const kickerNameDisp = focusKick
    ? `${focusKick.kickerNum ? `#${focusKick.kickerNum} ` : ''}${focusKick.kickerName}`
    : (kickerObj ? kickerObj.name : '-');
  const gkNameDisp = gkObj
    ? `${gkObj.squadNumber ? `#${gkObj.squadNumber} ` : ''}${gkObj.name}`
    : `${gkClub ? getClubShortCode(gkClub) : ''} GK`;

  const { homeTheme, awayTheme } = resolveSummaryKitThemes(md.homeClub, md.awayClub);
  const gkAccentHex = (focusKick && focusKick.side === 'home')
    ? (awayTheme.accentColor || '#f39c12')
    : (homeTheme.accentColor || '#f39c12');
  const goalVisualHtml = buildPkGoalVisualSvg(animateLastKick ? lastKick : (isFinished ? lastKick : null), animateLastKick, gkAccentHex);

  let statusHtml = '';
  if (lastKick) {
    const clubName = lastKick.side === 'home' ? md.homeClub.name : md.awayClub.name;
    const outcomeWord = lastKick.scored ? '成功！' : (lastKick.outcome === 'saved' ? 'GKがストップ！' : '枠の外！');
    const cls = lastKick.scored ? 'is-goal' : 'is-miss';
    statusHtml = `<div class="pk-stage-last ${cls}">${lastKick.round}巡目　${clubName} ${lastKick.kickerName}：${outcomeWord}</div>`;
  } else {
    statusHtml = `<div class="pk-stage-last">タップで1本ずつPK戦を進行します</div>`;
  }

  let actionHtml = '';
  if (isFinished) {
    const pkWinner = matchLiveState.pkLiveHome > matchLiveState.pkLiveAway ? md.homeClub : md.awayClub;
    const winEmblem = (pkWinner && typeof getClubEmblemSvg === 'function') ? getClubEmblemSvg(pkWinner, 18, 'pk-winner-emblem') : '';
    actionHtml = `
      <div class="pk-stage-result mono">
        ${winEmblem}
        <span>決着　PK ${matchLiveState.pkLiveHome} - ${matchLiveState.pkLiveAway} で ${pkWinner ? pkWinner.name : '勝者'} 勝利！</span>
      </div>`;
  } else if (nextKick) {
    const nextClub = nextKick.side === 'home' ? md.homeClub : md.awayClub;
    const numStr = nextKick.kickerNum ? `#${nextKick.kickerNum} ` : '';
    actionHtml = `
      <div class="pk-stage-next-kicker">
        次のキッカー（${nextKick.round}巡目）：<strong>${nextClub ? nextClub.name : ''} ${numStr}${nextKick.kickerName}</strong>
      </div>
      <button type="button" class="btn btn-primary btn-pk-next-kick" id="btn-match-pk-next-kick">
        ${nextKick.round}巡目（${nextKick.side === 'home' ? homeCode : awayCode}）を蹴る ▶
      </button>`;
  }

  const is3dPkHud = Boolean(
    matchLiveState.pitchViewMode === '3d'
    && typeof Stadium3DViewer !== 'undefined'
    && Stadium3DViewer
    && typeof Stadium3DViewer.playMatchPkVisual === 'function'
    && document.getElementById('match-2d-pitch')
    && document.getElementById('match-2d-pitch').classList.contains('is-3d-active')
  );

  stageEl.classList.toggle('is-3d-hud', is3dPkHud);

  if (is3dPkHud) {
    Stadium3DViewer.playMatchPkVisual({
      side: focusKick ? focusKick.side : 'home',
      kick: animateLastKick ? lastKick : (isFinished ? lastKick : null),
      animate: animateLastKick
    });
    stageEl.innerHTML = `
      <div class="pk-3d-hud-top">
        <div class="pk-stage-head">
          <div class="pk-stage-head-left">
            <span class="pk-stage-title mono">PENALTY SHOOTOUT</span>
            ${pressureHtml}
          </div>
          <span class="pk-stage-score mono">${matchLiveState.pkLiveHome} - ${matchLiveState.pkLiveAway}</span>
        </div>
        <div class="pk-stage-rows is-compact-3d">
          <div class="pk-stage-row ${md.homeClub && md.homeClub.isPlayer ? 'is-player' : ''}">
            <span class="pk-team-id">${homeEmblem}<span class="pk-team-code mono">${homeCode}</span></span>
            <div class="pk-dots-list">${renderSideDots('home')}</div>
          </div>
          <div class="pk-stage-row ${md.awayClub && md.awayClub.isPlayer ? 'is-player' : ''}">
            <span class="pk-team-id">${awayEmblem}<span class="pk-team-code mono">${awayCode}</span></span>
            <div class="pk-dots-list">${renderSideDots('away')}</div>
          </div>
        </div>
      </div>
      <div class="pk-3d-hud-bottom">
        ${statusHtml}
        <div class="pk-stage-actions is-inline-3d">${actionHtml}</div>
      </div>
    `;
  } else {
    stageEl.innerHTML = `
      <div class="pk-stage-card">
        <div class="pk-stage-col-left">
          <div class="pk-stage-head">
            <div class="pk-stage-head-left">
              <span class="pk-stage-title mono">PENALTY SHOOTOUT</span>
              ${pressureHtml}
            </div>
            <span class="pk-stage-score mono">${matchLiveState.pkLiveHome} - ${matchLiveState.pkLiveAway}</span>
          </div>
          <div class="pk-stage-rows">
            <div class="pk-stage-row ${md.homeClub && md.homeClub.isPlayer ? 'is-player' : ''}">
              <span class="pk-team-id">${homeEmblem}<span class="pk-team-code mono">${homeCode}</span></span>
              <div class="pk-dots-list">${renderSideDots('home')}</div>
            </div>
            <div class="pk-stage-row ${md.awayClub && md.awayClub.isPlayer ? 'is-player' : ''}">
              <span class="pk-team-id">${awayEmblem}<span class="pk-team-code mono">${awayCode}</span></span>
              <div class="pk-dots-list">${renderSideDots('away')}</div>
            </div>
          </div>
          ${statusHtml}
          <div class="pk-stage-actions">${actionHtml}</div>
        </div>
        <div class="pk-stage-col-right">
          ${goalVisualHtml}
          <div class="pk-duel-bar">
            <div class="pk-duel-side is-kicker">
              <div class="pk-duel-avatar-wrap">${kickerAvatarHtml}</div>
              <div class="pk-duel-meta">
                <span class="pk-duel-role mono">KICKER</span>
                <span class="pk-duel-name text-truncate">${kickerNameDisp}</span>
              </div>
            </div>
            <span class="pk-duel-vs mono">VS</span>
            <div class="pk-duel-side is-gk">
              <div class="pk-duel-meta is-right">
                <span class="pk-duel-role mono">GK</span>
                <span class="pk-duel-name text-truncate">${gkNameDisp}</span>
              </div>
              <div class="pk-duel-avatar-wrap">${gkAvatarHtml}</div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  if (typeof renderAvatarCanvases === 'function') {
    renderAvatarCanvases(stageEl);
  }

  const nextBtn = document.getElementById('btn-match-pk-next-kick');
  if (nextBtn) {
    nextBtn.onclick = () => advanceLivePenaltyKick();
  }
}

function advanceLivePenaltyKick() {
  const md = matchLiveState.matchData;
  if (!md || matchLiveState.status !== 'PENALTY_SHOOTOUT') return;
  const history = Array.isArray(md.pkHistory) ? md.pkHistory : [];
  if (matchLiveState.pkCursor >= history.length) return;

  const kick = history[matchLiveState.pkCursor];
  matchLiveState.pkCursor += 1;
  matchLiveState.pkLiveHome = kick.pkHomeAfter;
  matchLiveState.pkLiveAway = kick.pkAwayAfter;

  const playSfx = (key, opts) => {
    if (typeof SoundEngine !== 'undefined' && SoundEngine && typeof SoundEngine.playSfx === 'function') {
      SoundEngine.playSfx(key, opts);
    }
  };
  playSfx('sfx_kick');
  if (kick.scored) {
    playSfx('sfx_goal_cheer', { delayMs: 320, volumeScale: 1.0 });
  } else {
    playSfx('sfx_crowd_groan', { delayMs: 320, volumeScale: 0.9 });
  }

  const kickClub = kick.side === 'home' ? md.homeClub : md.awayClub;
  const numStr = kick.kickerNum ? `#${kick.kickerNum} ` : '';
  const outcomeDesc = kick.scored
    ? 'が落ち着いてネットに突き刺した！'
    : (kick.outcome === 'saved' ? 'のキックを相手GKが鋭くセーブ！' : 'のシュートは枠を外れた！');
  appendLiveCommentary(
    `PK${kick.round}`,
    `${kickClub ? kickClub.name : ''} ${numStr}${kick.kickerName}${outcomeDesc} (PK ${kick.pkHomeAfter}-${kick.pkAwayAfter})`,
    kick.scored ? 'ev-goal' : 'ev-save'
  );
  updateMatchLiveScoreboardBanner();

  if (matchLiveState.pkCursor >= history.length) {
    matchLiveState.status = 'FULLTIME';
    playSfx('sfx_whistle_long', { delayMs: 420 });
    const winnerClub = matchLiveState.pkLiveHome > matchLiveState.pkLiveAway ? md.homeClub : md.awayClub;
    appendLiveCommentary(
      `PK終了`,
      `PK戦 ${matchLiveState.pkLiveHome} - ${matchLiveState.pkLiveAway} で ${winnerClub ? winnerClub.name : ''} が勝利！`,
      'ev-period'
    );
    const btnSkipLive = document.getElementById('btn-match-skip-to-summary');
    if (btnSkipLive) btnSkipLive.classList.add('hidden');
    const btnSummaryFooter = document.getElementById('btn-match-to-summary-footer');
    if (btnSummaryFooter) {
      btnSummaryFooter.classList.remove('hidden');
      btnSummaryFooter.classList.add('btn-match-to-summary-pulse');
    }
  }
  renderLivePenaltyStage({ animateLastKick: true });
}

function startPenaltyShootoutStage() {
  const md = matchLiveState.matchData;
  if (!md) return;
  const history = Array.isArray(md.pkHistory) ? md.pkHistory : [];
  if (history.length === 0) {
    // 履歴がない万一のフォールバック：即FULLTIMEへ
    matchLiveState.status = 'FULLTIME';
    matchLiveState.pkLiveHome = md.pkHome || 0;
    matchLiveState.pkLiveAway = md.pkAway || 0;
    const btnSkipLive = document.getElementById('btn-match-skip-to-summary');
    if (btnSkipLive) btnSkipLive.classList.add('hidden');
    const btnSummaryFooter = document.getElementById('btn-match-to-summary-footer');
    if (btnSummaryFooter) btnSummaryFooter.classList.remove('hidden');
    return;
  }

  matchLiveState.status = 'PENALTY_SHOOTOUT';
  matchLiveState.pkCursor = 0;
  matchLiveState.pkLiveHome = 0;
  matchLiveState.pkLiveAway = 0;

  const htOverlay = document.getElementById('match-halftime-overlay');
  if (htOverlay) htOverlay.classList.add('hidden');
  const popupEl = document.getElementById('match-pitch-event-popup');
  if (popupEl) popupEl.classList.add('hidden');
  const clockEl = document.getElementById('match-live-clock');
  if (clockEl) clockEl.textContent = 'PK';

  const stageEl = document.getElementById('match-pk-stage');
  if (stageEl) stageEl.classList.remove('hidden');
  const pitchEl = document.getElementById('match-2d-pitch');
  if (pitchEl) pitchEl.classList.add('is-pk-active');
  updateMatchLiveScoreboardBanner();
  renderLivePenaltyStage();
}

/**
 * ハーフタイム／延長前小休止からの再開
 */
function resumeSecondHalfMatch() {
  if (matchLiveState.status === 'ET_BREAK_START') {
    startExtraTimeFirstHalf();
    return;
  }
  if (matchLiveState.status === 'ET_HALFTIME') {
    startExtraTimeSecondHalf();
    return;
  }
  if (matchLiveState.status !== 'HALFTIME') return;
  if (typeof SoundEngine !== 'undefined' && SoundEngine && typeof SoundEngine.playSfx === 'function') {
    SoundEngine.playSfx('sfx_whistle_short');
  }
  const htOverlay = document.getElementById('match-halftime-overlay');
  if (htOverlay) htOverlay.classList.add('hidden');

  const popupEl = document.getElementById('match-pitch-event-popup');
  if (popupEl) popupEl.classList.add('hidden');

  matchLiveState.status = 'SECOND_HALF';
  if (typeof _simPitchHalftimeResumeFn === 'function') {
    const resumeSim = _simPitchHalftimeResumeFn;
    _simPitchHalftimeResumeFn = null;
    appendLiveCommentary(`46'`, '後半キックオフ！', 'ev-period');
    resumeSim();
    return;
  }

  const ballEl = document.getElementById('match-pitch-ball');
  if (ballEl) {
    ballEl.style.left = '50%';
    ballEl.style.top = '50%';
  }
  matchLiveState.lastBallX = 50;
  matchLiveState.lastBallY = 50;
  syncMatchPitch3dFrame({ immediate: true });

  appendLiveCommentary(`46'`, '後半キックオフ！', 'ev-period');
  startMatchLiveTimer();
}

/**
 * Phase 2（案A：王道マッチサマリー＆GMレポート画面）へ遷移・描画
 */

/**
 * ユニフォーム色からUI（背景網掛け・枠線・アクセント文字・バー色）向けのテーマ変数を算出
 * 低輝度ユニフォーム（黒・濃紺等）でも暗いパネル上で視認性を確保する
 */
function buildKitUiTheme(kitObj, fallbackHex = '#2ecc71') {
  const safeFallback = fallbackHex || '#2ecc71';
  const primaryHex = (kitObj && kitObj.primary) ? kitObj.primary : safeFallback;
  const secondaryHex = (kitObj && kitObj.secondary) ? kitObj.secondary : '#ffffff';

  const toRgb = (hex) => {
    if (typeof parseHexToRgb === 'function') return parseHexToRgb(hex);
    const clean = String(hex || safeFallback).replace(/[^0-9a-fA-F]/g, '').padEnd(6, '0').slice(0, 6);
    const num = parseInt(clean, 16) || 0;
    return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
  };
  const clampByte = (v) => Math.max(0, Math.min(255, Math.round(v)));

  const rgb = toRgb(primaryHex);
  const secRgb = toRgb(secondaryHex);
  const lum = 0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b;
  const secLum = 0.299 * secRgb.r + 0.587 * secRgb.g + 0.114 * secRgb.b;

  const borderRgb = lum < 45
    ? (secLum >= 60 ? secRgb : { r: clampByte(rgb.r + 95), g: clampByte(rgb.g + 95), b: clampByte(rgb.b + 95) })
    : rgb;

  let accentColor = primaryHex;
  if (lum < 45 && secLum >= 80) {
    accentColor = `rgb(${secRgb.r}, ${secRgb.g}, ${secRgb.b})`;
  } else if (lum < 90) {
    const blend = Math.min(0.68, Math.max(0.32, (115 - lum) / 145));
    accentColor = `rgb(${clampByte(rgb.r + (255 - rgb.r) * blend)}, ${clampByte(rgb.g + (255 - rgb.g) * blend)}, ${clampByte(rgb.b + (255 - rgb.b) * blend)})`;
  }

  const barColor = lum < 38
    ? `rgb(${clampByte(rgb.r + 48)}, ${clampByte(rgb.g + 48)}, ${clampByte(rgb.b + 48)})`
    : primaryHex;
  const pillRgb = lum < 48
    ? { r: clampByte(rgb.r + 56), g: clampByte(rgb.g + 56), b: clampByte(rgb.b + 56) }
    : rgb;
  const pillLum = 0.299 * pillRgb.r + 0.587 * pillRgb.g + 0.114 * pillRgb.b;
  const pillBg = lum < 48 ? `rgb(${pillRgb.r}, ${pillRgb.g}, ${pillRgb.b})` : primaryHex;
  const pillText = pillLum >= 152 ? '#0d1117' : '#ffffff';
  const pillBorder = `rgba(${borderRgb.r}, ${borderRgb.g}, ${borderRgb.b}, ${lum < 48 ? 0.90 : 0.65})`;
  const barBorder = `rgba(${borderRgb.r}, ${borderRgb.g}, ${borderRgb.b}, ${lum < 45 ? 0.85 : 0.45})`;
  const tintBg = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${lum < 38 ? 0.34 : 0.18})`;
  const tintHeaderBg = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${lum < 38 ? 0.42 : 0.24})`;
  const tintBorder = `rgba(${borderRgb.r}, ${borderRgb.g}, ${borderRgb.b}, 0.55)`;
  const tintSubBorder = `rgba(${borderRgb.r}, ${borderRgb.g}, ${borderRgb.b}, 0.28)`;
  const tintGlow = `rgba(${borderRgb.r}, ${borderRgb.g}, ${borderRgb.b}, 0.16)`;

  const inlineVars = `--team-tint-bg:${tintBg};--team-tint-header-bg:${tintHeaderBg};--team-tint-border:${tintBorder};--team-tint-sub-border:${tintSubBorder};--team-tint-glow:${tintGlow};--team-accent-color:${accentColor};--team-bar-color:${barColor};--team-bar-border:${barBorder};--team-pill-bg:${pillBg};--team-pill-text:${pillText};--team-pill-border:${pillBorder};`;

  return {
    primaryHex,
    secondaryHex,
    accentColor,
    barColor,
    barBorder,
    pillBg,
    pillText,
    pillBorder,
    tintBg,
    tintHeaderBg,
    tintBorder,
    tintSubBorder,
    tintGlow,
    inlineVars
  };
}

/**
 * カレンダーの大会・カテゴリ別カラーと国別放送レイアウトを解決
 */
function resolveMatchBroadcastTheme(matchData, currentDayOverride = null) {
  const md = matchData || {};
  const curDay = currentDayOverride || (typeof getCurrentCalendarDay === 'function' ? getCurrentCalendarDay() : null);
  const codeStr = String(md.compCode || md.compLabel || '').toUpperCase();
  const titleStr = String(md.compTitle || md.title || md.compLabel || '').toUpperCase();
  const compKey = String(md.compKey || md.compType || (curDay && curDay.cupCompType) || '').trim();
  const matchType = String(md.matchType || '').trim();

  const playerClub = (typeof getPlayerClub === 'function') ? getPlayerClub() : null;
  const rawCountry = String(
    md.country
    || (md.homeClub && md.homeClub.country)
    || (playerClub && playerClub.country)
    || (typeof gameState !== 'undefined' && gameState && gameState.playerCountry)
    || 'ENG'
  ).toUpperCase();
  const rawDiv = String(
    md.division
    || (matchType.startsWith('league_') ? matchType.replace('league_', '') : '')
    || (playerClub && playerClub.division)
    || (typeof gameState !== 'undefined' && gameState && gameState.playerDivision)
    || 'd1'
  ).toLowerCase();

  const divColors = {
    d1: { bg: '#058fbd', accent: '#52d4ff', text: '#ffffff', tag: `${rawCountry}-D1` },
    d2: { bg: '#334155', accent: '#94a3b8', text: '#ffffff', tag: `${rawCountry}-D2` },
    d3: { bg: '#157545', accent: '#63eea8', text: '#ffffff', tag: `${rawCountry}-D3` },
    d4: { bg: '#477915', accent: '#a8ee63', text: '#ffffff', tag: `${rawCountry}-D4` }
  };

  // 1) 欧州大会（ECT / EPC / ECS）
  const isEct = compKey === 'championsCup' || codeStr === 'ECT' || titleStr.includes('ECT') || md.euroTier === 'ect';
  const isEpc = compKey === 'europaCup' || codeStr === 'EPC' || titleStr.includes('EPC') || md.euroTier === 'epc';
  const isEcs = compKey === 'conferenceCup' || codeStr === 'ECS' || titleStr.includes('ECS') || md.euroTier === 'ecs';
  if (isEct || isEpc || isEcs) {
    if (isEct) {
      return {
        layout: 'euro',
        tier: 'ect',
        compCode: 'ECT',
        compBg: '#3b3bce',
        compAccent: '#6c6ce5',
        compText: '#ffffff',
        scoreDivider: '-'
      };
    }
    if (isEpc) {
      return {
        layout: 'euro',
        tier: 'epc',
        compCode: 'EPC',
        compBg: '#c0420c',
        compAccent: '#fd8653',
        compText: '#ffffff',
        scoreDivider: '-'
      };
    }
    return {
      layout: 'euro',
      tier: 'ecs',
      compCode: 'ECS',
      compBg: '#772cba',
      compAccent: '#ac6ae7',
      compText: '#ffffff',
      scoreDivider: '-'
    };
  }

  // 2) WCT（プレシーズン大会）
  if (compKey === 'preseasonCup' || matchType === 'preseason' || codeStr === 'WCT' || titleStr.includes('WCT')) {
    return {
      layout: 'cup',
      tier: 'wct',
      compCode: 'WCT',
      compBg: '#cbd5e1',
      compAccent: '#f1f5f9',
      compText: '#0f172a',
      scoreDivider: '-'
    };
  }

  // 3) リーグトロフィー（EFT）
  if (compKey === 'leagueTrophy' || codeStr === 'EFT' || titleStr.includes('EFT')) {
    return {
      layout: 'cup',
      tier: 'eft',
      compCode: 'EFT',
      compBg: '#a6a107',
      compAccent: '#fff952',
      compText: '#0f172a',
      scoreDivider: '-'
    };
  }

  // 4) リーグカップ（L-CUP）
  if (compKey === 'leagueCup' || codeStr === 'L-CUP' || codeStr === 'LGC' || titleStr.includes('L-CUP') || titleStr.includes('リーグカップ')) {
    return {
      layout: 'cup',
      tier: 'lcup',
      compCode: 'L-CUP',
      compBg: '#b42297',
      compAccent: '#ec65d1',
      compText: '#ffffff',
      scoreDivider: '-'
    };
  }

  // 5) 国内カップ（E-CUP / N-CUP）
  if (compKey === 'nationalCup' || codeStr === 'E-CUP' || codeStr === 'N-CUP' || codeStr === 'NAT' || titleStr.includes('E-CUP') || titleStr.includes('N-CUP') || titleStr.includes('カップ')) {
    const cupCode = (codeStr === 'E-CUP' || titleStr.includes('E-CUP')) ? 'E-CUP' : ((codeStr === 'N-CUP' || titleStr.includes('N-CUP')) ? 'N-CUP' : 'CUP');
    return {
      layout: 'cup',
      tier: 'ncup',
      compCode: cupCode,
      compBg: '#b81e3d',
      compAccent: '#ef617e',
      compText: '#ffffff',
      scoreDivider: '-'
    };
  }

  // 6) 昇格プレーオフ（PO）
  if (compKey === 'promotionPlayoff' || codeStr === 'PO' || titleStr.includes('プレーオフ') || titleStr.includes('PO')) {
    const poDiv = divColors[rawDiv] || divColors.d2;
    return {
      layout: 'cup',
      tier: `po_${rawDiv}`,
      compCode: 'PO',
      compBg: poDiv.bg,
      compAccent: poDiv.accent,
      compText: poDiv.text,
      scoreDivider: '-'
    };
  }

  // 7) 各国リーグ戦（国ごとのデザイン構造 × カレンダーのカテゴリ色）
  const dCol = divColors[rawDiv] || divColors.d1;
  const countryLayoutMap = { ENG: 'eng', ESP: 'esp', GER: 'ger', ITA: 'ita', FRA: 'fra' };
  const layout = countryLayoutMap[rawCountry] || 'eng';
  return {
    layout,
    tier: `${layout}_${rawDiv}`,
    compCode: dCol.tag,
    compBg: dCol.bg,
    compAccent: dCol.accent,
    compText: dCol.text,
    scoreDivider: layout === 'ger' ? ':' : '-'
  };
}

function applyMatchdayBadgeCalendarColor(badgeEl, theme) {
  if (!badgeEl || !theme) return;
  badgeEl.style.setProperty('--badge-comp-bg', theme.compBg);
  badgeEl.style.setProperty('--badge-comp-accent', theme.compAccent);
  badgeEl.style.setProperty('--badge-comp-text', theme.compText);
  badgeEl.classList.add('has-comp-theme');
}

if (typeof window !== 'undefined') {
  window.resolveMatchBroadcastTheme = resolveMatchBroadcastTheme;
  window.applyMatchdayBadgeCalendarColor = applyMatchdayBadgeCalendarColor;
}

/**
 * 試合のHome/AwayユニフォームからUIテーマを一括解決
 */
function resolveSummaryKitThemes(homeClub, awayClub, resolvedKits = null) {
  let effectiveKits = resolvedKits;
  if (!effectiveKits && typeof matchLiveState !== 'undefined' && matchLiveState && matchLiveState.matchKits && matchLiveState.matchData) {
    const md = matchLiveState.matchData;
    const hId = homeClub && homeClub.id;
    const aId = awayClub && awayClub.id;
    const mdHId = md.homeClub && md.homeClub.id;
    const mdAId = md.awayClub && md.awayClub.id;
    if ((hId && hId === mdHId && aId && aId === mdAId) || (homeClub === md.homeClub && awayClub === md.awayClub)) {
      effectiveKits = matchLiveState.matchKits;
    }
  }
  const kits = effectiveKits || (typeof resolveMatchKits === 'function'
    ? resolveMatchKits(homeClub, awayClub)
    : {
        home: { primary: '#2ecc71', secondary: '#ffffff', text: '#0b1a10' },
        away: { primary: '#3b82f6', secondary: '#ffffff', text: '#ffffff' }
      });
  return {
    kits,
    homeTheme: buildKitUiTheme(kits.home, '#2ecc71'),
    awayTheme: buildKitUiTheme(kits.away, '#3b82f6')
  };
}

/**
 * マッチサマリー用：FotMob / Sofascore風 フルピッチ上下対向評価点ボードHTMLを構築
 */
function buildSummaryPlayerRatingsHtml(homeClub, awayClub, md, resolvedKits = null) {
  const { homeTheme, awayTheme } = resolveSummaryKitThemes(homeClub, awayClub, resolvedKits);

  const isPastSummary = Boolean(md && md._isPastSummary);
  const savedPmMap = (md && md.playerMatchStats && typeof md.playerMatchStats === 'object' && Object.keys(md.playerMatchStats).length > 0)
    ? md.playerMatchStats
    : null;
  const homeScorers = (md && Array.isArray(md.homeScorers)) ? md.homeScorers : [];
  const awayScorers = (md && Array.isArray(md.awayScorers)) ? md.awayScorers : [];
  const homeSubEvs = (md && Array.isArray(md.homeSubEvents)) ? md.homeSubEvents : [];
  const awaySubEvs = (md && Array.isArray(md.awaySubEvents)) ? md.awaySubEvents : [];

  const sameId = (a, b) => a != null && b != null && String(a) === String(b);
  const getScorerId = (s) => (s && s.scorer && s.scorer.id) || (s && s.scorerId) || null;
  const getAssisterId = (s) => (s && s.assister && s.assister.id) || (s && s.assisterId) || null;

  const homeRosterIds = new Set(((homeClub && Array.isArray(homeClub.players)) ? homeClub.players : []).filter(Boolean).map(p => String(p.id)));
  const awayRosterIds = new Set(((awayClub && Array.isArray(awayClub.players)) ? awayClub.players : []).filter(Boolean).map(p => String(p.id)));

  // イベントから選手IDごとの所属サイド・フォールバック基本情報を収集（退団済み選手・既存セーブ対応）
  const homeEventIds = new Set();
  const awayEventIds = new Set();
  const fallbackPlayerMetaById = new Map();
  const registerFallbackMeta = (obj, side) => {
    if (!obj || obj.id == null) return;
    const key = String(obj.id);
    if (side === 'h') homeEventIds.add(key);
    else if (side === 'a') awayEventIds.add(key);
    const prev = fallbackPlayerMetaById.get(key) || { id: obj.id };
    fallbackPlayerMetaById.set(key, {
      id: obj.id,
      name: obj.name || prev.name || '選手',
      squadNumber: obj.squadNumber != null ? obj.squadNumber : (prev.squadNumber != null ? prev.squadNumber : null),
      pos: obj.pos || obj.assignedPos || obj.primaryPosition || prev.pos || 'CM',
      assignedPos: obj.assignedPos || obj.pos || prev.assignedPos || prev.pos || 'CM',
      slotIndex: typeof obj.slotIndex === 'number' ? obj.slotIndex : (typeof prev.slotIndex === 'number' ? prev.slotIndex : null)
    });
  };
  homeScorers.forEach(s => {
    if (s && s.scorer) registerFallbackMeta(s.scorer, 'h');
    else if (s && s.scorerId) registerFallbackMeta({ id: s.scorerId, name: s.name }, 'h');
    if (s && s.assister) registerFallbackMeta(s.assister, 'h');
  });
  awayScorers.forEach(s => {
    if (s && s.scorer) registerFallbackMeta(s.scorer, 'a');
    else if (s && s.scorerId) registerFallbackMeta({ id: s.scorerId, name: s.name }, 'a');
    if (s && s.assister) registerFallbackMeta(s.assister, 'a');
  });
  homeSubEvs.forEach(ev => {
    if (ev && ev.outPlayer) registerFallbackMeta(ev.outPlayer, 'h');
    if (ev && ev.inPlayer) registerFallbackMeta(ev.inPlayer, 'h');
  });
  awaySubEvs.forEach(ev => {
    if (ev && ev.outPlayer) registerFallbackMeta(ev.outPlayer, 'a');
    if (ev && ev.inPlayer) registerFallbackMeta(ev.inPlayer, 'a');
  });
  if (md && Array.isArray(md.yellowCardEvents)) {
    md.yellowCardEvents.forEach(ev => {
      if (!ev || !ev.player) return;
      const side = (homeClub && sameId(ev.clubId, homeClub.id)) ? 'h' : ((awayClub && sameId(ev.clubId, awayClub.id)) ? 'a' : null);
      registerFallbackMeta(ev.player, side);
    });
  }
  if (md && Array.isArray(md.redCardEvents)) {
    md.redCardEvents.forEach(ev => {
      if (!ev || !ev.player) return;
      const side = (homeClub && sameId(ev.clubId, homeClub.id)) ? 'h' : ((awayClub && sameId(ev.clubId, awayClub.id)) ? 'a' : null);
      registerFallbackMeta(ev.player, side);
    });
  }
  if (md && md.momPlayer && md.momPlayer.id != null) {
    const momSide = (md.momClub && homeClub && sameId(md.momClub.id, homeClub.id))
      ? 'h'
      : ((md.momClub && awayClub && sameId(md.momClub.id, awayClub.id)) ? 'a' : null);
    registerFallbackMeta(md.momPlayer, momSide);
  }

  const resolvePlayerForMatch = (pid, club, overrideMeta = null) => {
    if (pid == null && !overrideMeta) return null;
    const targetId = pid != null ? pid : overrideMeta.id;
    let base = null;
    if (club && Array.isArray(club.players)) {
      base = club.players.find(x => x && sameId(x.id, targetId)) || null;
    }
    if (!base && typeof findPlayerWithContextById === 'function' && targetId != null) {
      try {
        const ctx = findPlayerWithContextById(targetId);
        if (ctx && ctx.player) base = ctx.player;
      } catch (_) {}
    }
    const fb = targetId != null ? fallbackPlayerMetaById.get(String(targetId)) : null;
    if (!base) {
      const src = overrideMeta || fb;
      if (!src) return null;
      return {
        id: targetId,
        name: (overrideMeta && overrideMeta.name) || (fb && fb.name) || '選手',
        squadNumber: (overrideMeta && overrideMeta.squadNumber != null) ? overrideMeta.squadNumber : (fb && fb.squadNumber != null ? fb.squadNumber : null),
        pos: (overrideMeta && (overrideMeta.pos || overrideMeta.assignedPos)) || (fb && fb.pos) || 'CM',
        primaryPosition: (overrideMeta && (overrideMeta.pos || overrideMeta.assignedPos)) || (fb && fb.pos) || 'CM',
        assignedPos: (overrideMeta && (overrideMeta.assignedPos || overrideMeta.pos)) || (fb && fb.assignedPos) || 'CM',
        slotIndex: (overrideMeta && typeof overrideMeta.slotIndex === 'number') ? overrideMeta.slotIndex : (fb && typeof fb.slotIndex === 'number' ? fb.slotIndex : null)
      };
    }
    if (!overrideMeta) return base;
    const nextPos = overrideMeta.assignedPos || overrideMeta.pos || base.assignedPos || base.primaryPosition || base.pos;
    const hasExplicitSlot = typeof overrideMeta.slotIndex === 'number';
    const keepBaseSlot = !hasExplicitSlot && nextPos && base.assignedPos && nextPos === base.assignedPos && typeof base.slotIndex === 'number';
    return {
      ...base,
      assignedPos: nextPos,
      slotIndex: hasExplicitSlot ? overrideMeta.slotIndex : (keepBaseSlot ? base.slotIndex : null)
    };
  };

  const resolvePmSide = (pidStr, pm) => {
    if (pm && (pm.side === 'h' || pm.side === 'a')) return pm.side;
    const inH = homeRosterIds.has(pidStr);
    const inA = awayRosterIds.has(pidStr);
    if (inH && !inA) return 'h';
    if (inA && !inH) return 'a';
    const evH = homeEventIds.has(pidStr);
    const evA = awayEventIds.has(pidStr);
    if (evH && !evA) return 'h';
    if (evA && !evH) return 'a';
    return null;
  };

  const getCurrentStartersFallback = (club) => {
    if (!club || !club.players) return [];
    if (!isPastSummary && club.isPlayer && typeof ensureValidSquadAndStarters === 'function') {
      ensureValidSquadAndStarters(club);
    }
    const starters = club.players.filter(p => p && p.isStarter && !p.isRetired);
    if (starters.length === 11) return starters;
    if (starters.length > 0) {
      const rest = club.players.filter(p => p && !starters.some(s => sameId(s.id, p.id)) && !p.isRetired);
      return starters.concat(rest.slice(0, 11 - starters.length));
    }
    return club.players.filter(Boolean).slice(0, 11);
  };

  const resolveHistoricalStarters = (club, sideKey, lineupSnap, subEvs, scorers) => {
    const subInIds = new Set(subEvs.map(ev => ev && ev.inPlayer && ev.inPlayer.id).filter(v => v != null).map(String));

    // 1. 試合保存時の先発スナップショット（最優先）
    if (Array.isArray(lineupSnap) && lineupSnap.length > 0) {
      const list = [];
      const seen = new Set();
      lineupSnap.forEach(item => {
        if (!item || item.id == null) return;
        const k = String(item.id);
        if (seen.has(k)) return;
        const resolved = resolvePlayerForMatch(item.id, club, item);
        if (resolved) {
          seen.add(k);
          list.push(resolved);
        }
      });
      if (list.length > 0) return list;
    }

    // 2. 既存セーブ含む playerMatchStats（isSub === 0）から当時の先発を復元
    if (savedPmMap) {
      const fromPm = [];
      const seen = new Set();
      Object.entries(savedPmMap).forEach(([pidStr, pm]) => {
        if (!pm || pm.isSub) return;
        if (resolvePmSide(pidStr, pm) !== sideKey) return;
        if (seen.has(pidStr)) return;
        const resolved = resolvePlayerForMatch(pidStr, club, {
          id: pidStr,
          pos: pm.pos || null,
          assignedPos: pm.pos || null,
          slotIndex: typeof pm.slot === 'number' ? pm.slot : null
        });
        if (resolved) {
          seen.add(pidStr);
          fromPm.push(resolved);
        }
      });
      if (fromPm.length > 0) {
        if (fromPm.length < 11) {
          const fallbackPool = getCurrentStartersFallback(club);
          for (const fp of fallbackPool) {
            if (fromPm.length >= 11) break;
            if (!fp || seen.has(String(fp.id)) || subInIds.has(String(fp.id))) continue;
            seen.add(String(fp.id));
            fromPm.push(fp);
          }
        }
        return fromPm.slice(0, 11);
      }
    }

    // 3. フォールバック（現在スタメンを軸に、交代OUTや先発得点者が抜けていれば差し替えて整合）
    const baseStarters = getCurrentStartersFallback(club).slice();
    const baseIds = new Set(baseStarters.map(p => String(p.id)));
    const mustBeStarterIds = [];
    subEvs.forEach(ev => {
      if (ev && ev.outPlayer && ev.outPlayer.id != null && !subInIds.has(String(ev.outPlayer.id))) {
        mustBeStarterIds.push(ev.outPlayer.id);
      }
    });
    scorers.forEach(s => {
      const sid = getScorerId(s);
      if (sid != null && !subInIds.has(String(sid))) mustBeStarterIds.push(sid);
    });
    const protectedIds = new Set(mustBeStarterIds.map(String));
    scorers.forEach(s => {
      const aid = getAssisterId(s);
      if (aid != null && !subInIds.has(String(aid))) protectedIds.add(String(aid));
    });
    for (const reqId of mustBeStarterIds) {
      const key = String(reqId);
      if (baseIds.has(key)) continue;
      const resolved = resolvePlayerForMatch(reqId, club, fallbackPlayerMetaById.get(key) || null);
      if (!resolved) continue;
      if (baseStarters.length < 11) {
        baseStarters.push(resolved);
        baseIds.add(key);
      } else {
        const replaceIdx = baseStarters.findIndex(p => p && !protectedIds.has(String(p.id)));
        if (replaceIdx >= 0) {
          baseIds.delete(String(baseStarters[replaceIdx].id));
          baseStarters[replaceIdx] = resolved;
          baseIds.add(key);
        }
      }
    }
    return baseStarters;
  };

  const homeStarters = resolveHistoricalStarters(homeClub, 'h', md && md.homeLineup, homeSubEvs, homeScorers);
  const awayStarters = resolveHistoricalStarters(awayClub, 'a', md && md.awayLineup, awaySubEvs, awayScorers);

  const buildSubEntries = (club, sideKey, evList, fallbackList, startersList, scorersList) => {
    const starterIdSet = new Set((startersList || []).filter(Boolean).map(p => String(p.id)));
    const byId = new Map();
    if (Array.isArray(evList) && evList.length > 0) {
      evList.forEach(ev => {
        if (!ev || !ev.inPlayer || ev.inPlayer.id == null) return;
        const k = String(ev.inPlayer.id);
        if (starterIdSet.has(k) || byId.has(k)) return;
        const pm = savedPmMap && savedPmMap[k];
        const fullIn = resolvePlayerForMatch(ev.inPlayer.id, club, {
          ...ev.inPlayer,
          pos: (pm && pm.pos) || ev.inPlayer.pos || null
        });
        if (fullIn) byId.set(k, { p: fullIn, inMinute: ev.minute || 68 });
      });
    }
    // savedPmMap に isSub === 1 として記録されている途中出場選手を漏れなく補完
    if (savedPmMap) {
      Object.entries(savedPmMap).forEach(([pidStr, pm]) => {
        if (!pm || !pm.isSub) return;
        if (resolvePmSide(pidStr, pm) !== sideKey) return;
        if (starterIdSet.has(pidStr) || byId.has(pidStr)) return;
        const fullIn = resolvePlayerForMatch(pidStr, club, { id: pidStr, pos: pm.pos || null });
        if (fullIn) {
          const estInMin = typeof pm.min === 'number' ? Math.max(1, Math.min(89, 90 - pm.min)) : 68;
          byId.set(pidStr, { p: fullIn, inMinute: estInMin });
        }
      });
    }
    // ライブ試合直後（過去サマリーではない）かつ上記が空の場合のみ matchLiveState フォールバックを使用
    if (!isPastSummary && byId.size === 0 && !savedPmMap && Array.isArray(fallbackList) && fallbackList.length > 0) {
      fallbackList.forEach(p => {
        if (!p || p.id == null) return;
        const k = String(p.id);
        if (starterIdSet.has(k) || byId.has(k)) return;
        byId.set(k, { p, inMinute: p.lastMatchSubMinute || 68 });
      });
    }
    // 最終安全網：スコア欄の得点者・アシスト者が先発にも交代にもいない場合は途中出場として確実に表示
    (scorersList || []).forEach(s => {
      const checkAndEnsure = (pid, fallbackObj) => {
        if (pid == null) return;
        const k = String(pid);
        if (starterIdSet.has(k) || byId.has(k)) return;
        const resolved = resolvePlayerForMatch(pid, club, fallbackObj || fallbackPlayerMetaById.get(k) || null);
        if (resolved) {
          const estInMin = Math.max(1, Math.min(85, (s.minute || 70) - 5));
          byId.set(k, { p: resolved, inMinute: estInMin });
        }
      };
      checkAndEnsure(getScorerId(s), s && s.scorer ? s.scorer : { id: getScorerId(s), name: s && s.name });
      checkAndEnsure(getAssisterId(s), s && s.assister ? s.assister : null);
    });
    return Array.from(byId.values());
  };
  const buildSubOutMap = (evList) => {
    const outMap = new Map();
    if (Array.isArray(evList)) {
      evList.forEach(ev => {
        if (ev && ev.outPlayer && ev.outPlayer.id != null) {
          outMap.set(String(ev.outPlayer.id), ev.minute || 68);
        }
      });
    }
    return outMap;
  };

  const homeSubEntries = buildSubEntries(homeClub, 'h', homeSubEvs, (!isPastSummary && typeof matchLiveState !== 'undefined' && matchLiveState.homeSubs) ? matchLiveState.homeSubs : [], homeStarters, homeScorers);
  const awaySubEntries = buildSubEntries(awayClub, 'a', awaySubEvs, (!isPastSummary && typeof matchLiveState !== 'undefined' && matchLiveState.awaySubs) ? matchLiveState.awaySubs : [], awayStarters, awayScorers);
  const homeSubOutMap = buildSubOutMap(homeSubEvs);
  const awaySubOutMap = buildSubOutMap(awaySubEvs);

  const yellowByPlayerId = new Map();
  if (md && Array.isArray(md.yellowCardEvents)) {
    md.yellowCardEvents.forEach(yc => {
      if (yc && yc.player && yc.player.id != null) {
        const k = String(yc.player.id);
        yellowByPlayerId.set(k, (yellowByPlayerId.get(k) || 0) + 1);
      }
    });
  }
  const redByPlayerId = new Map();
  if (md && Array.isArray(md.redCardEvents)) {
    md.redCardEvents.forEach(rc => {
      if (rc && rc.player && rc.player.id != null) {
        redByPlayerId.set(String(rc.player.id), rc.minute || null);
      }
    });
  }

  const getSavedRatingForPlayer = (p) => {
    if (!p || p.id == null) return undefined;
    if (savedPmMap) {
      const pm = savedPmMap[p.id] || savedPmMap[String(p.id)];
      if (pm && Object.prototype.hasOwnProperty.call(pm, 'rat')) {
        return pm.rat;
      }
    }
    return isPastSummary ? undefined : p.lastMatchRating;
  };

  const POS_ORDER = {
    GK: 1,
    CB: 2, LB: 3, RB: 4, LWB: 5, RWB: 6,
    DM: 7, CM: 8, LM: 9, RM: 10, AM: 11,
    LW: 12, RW: 13, CF: 14, ST: 15
  };

  const FALLBACK_COORDS_433 = [
    { x: 50, y: 88 },
    { x: 14, y: 68 }, { x: 38, y: 70 }, { x: 62, y: 70 }, { x: 86, y: 68 },
    { x: 50, y: 52 }, { x: 26, y: 42 }, { x: 74, y: 42 },
    { x: 18, y: 21 }, { x: 50, y: 14 }, { x: 82, y: 21 }
  ];

  const goalBallSvg = typeof buildMomentumGoalIconSvg === 'function'
    ? buildMomentumGoalIconSvg()
    : '<svg class="momentum-goal-svg" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.2" fill="#ffffff" stroke="#101316" stroke-width="1.8"/><polygon points="12,6.8 16.3,9.9 14.7,14.9 9.3,14.9 7.7,9.9" fill="#101316"/><line x1="12" y1="2" x2="12" y2="6.8" stroke="#101316" stroke-width="1.4"/><line x1="21" y1="8.8" x2="16.3" y2="9.9" stroke="#101316" stroke-width="1.4"/><line x1="18" y1="19.2" x2="14.7" y2="14.9" stroke="#101316" stroke-width="1.4"/><line x1="6" y1="19.2" x2="9.3" y2="14.9" stroke="#101316" stroke-width="1.4"/><line x1="3" y1="8.8" x2="7.7" y2="9.9" stroke="#101316" stroke-width="1.4"/></svg>';
  const assistBootSvg = '<svg width="12" height="12" viewBox="0 0 24 24" fill="#38bdf8" aria-hidden="true"><path d="M3 16.5V7.5h4.5l2.3 2.8 6.7 1.6c3 .7 4.5 2.2 4.5 4v.6H3z"/><rect x="4" y="17.5" width="2.5" height="2.5" rx="0.4"/><rect x="10.75" y="17.5" width="2.5" height="2.5" rx="0.4"/><rect x="17.5" y="17.5" width="2.5" height="2.5" rx="0.4"/></svg>';
  const yellowCardSvg = '<svg width="9" height="11" viewBox="0 0 16 20" aria-hidden="true"><rect x="2" y="1" width="12" height="18" rx="2" fill="#fbbf24" stroke="#101316" stroke-width="1.6"/></svg>';
  const redCardSvg = '<svg width="9" height="11" viewBox="0 0 16 20" aria-hidden="true"><rect x="2" y="1" width="12" height="18" rx="2" fill="#e74c3c" stroke="#101316" stroke-width="1.6"/></svg>';
  const momCrownSvg = '<svg width="9" height="9" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="2,18 4,7 9,12 12,5 15,12 20,7 22,18"/></svg>';
  const subOutSvg = '<svg width="8" height="8" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M6 2v8M3 7l3 3 3-3" stroke="#e74c3c" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  const getRatInfo = (p, isSub, playedMins, goalsCount, assistsCount, unusedBench = false) => {
    if (unusedBench) {
      return { isNoRating: true, rat: '-', numRat: 0, isMom: false, ratClass: 'summary-rat-none', pillClass: 'is-rat-none' };
    }
    const rawRat = getSavedRatingForPlayer(p);
    const isNoRating = (rawRat === null) || (isSub && playedMins < 15 && goalsCount === 0 && assistsCount === 0 && typeof rawRat !== 'number');
    const hasNumRating = !isNoRating && typeof rawRat === 'number';
    const fallbackRat = (goalsCount > 0 || assistsCount > 0)
      ? Math.min(9.5, 6.7 + goalsCount * 0.8 + assistsCount * 0.4).toFixed(1)
      : '6.7';
    const rat = isNoRating ? '-' : (hasNumRating ? rawRat.toFixed(1) : fallbackRat);
    const numRat = isNoRating ? 0 : Number(rat);
    const explicitMomId = (md && md.momPlayer && md.momPlayer.id != null) ? md.momPlayer.id : null;
    const savedPm = (savedPmMap && p && p.id != null) ? (savedPmMap[p.id] || savedPmMap[String(p.id)]) : null;
    const isMom = !isNoRating && (explicitMomId != null
      ? sameId(p.id, explicitMomId)
      : (savedPm ? Boolean(savedPm.isMom) : (!isPastSummary && Boolean(p.isMOM))));
    let ratClass = 'summary-rat-mid';
    let pillClass = 'is-rat-mid';
    if (isNoRating) {
      ratClass = 'summary-rat-none';
      pillClass = 'is-rat-none';
    } else if (numRat >= 8.0) {
      ratClass = 'summary-rat-elite';
      pillClass = 'is-rat-elite';
    } else if (numRat >= 7.0) {
      ratClass = 'summary-rat-high';
      pillClass = 'is-rat-high';
    } else if (numRat >= 6.0) {
      ratClass = 'summary-rat-mid';
      pillClass = 'is-rat-mid';
    } else {
      ratClass = 'summary-rat-low';
      pillClass = 'is-rat-low';
    }
    return { isNoRating, rat, numRat, isMom, ratClass, pillClass };
  };

  const buildBenchEntries = (club, starters, subEntries) => {
    const starterIds = new Set(starters.filter(Boolean).map(p => String(p.id)));
    const subInMap = new Map();
    (subEntries || []).forEach(se => {
      if (se && se.p && !starterIds.has(String(se.p.id))) {
        subInMap.set(String(se.p.id), se.inMinute || 68);
      }
    });
    const benchMap = new Map();
    // 1. 途中出場した選手（ベンチ外から呼ばれた例外も漏れなく含める）
    (subEntries || []).forEach(se => {
      if (se && se.p && !starterIds.has(String(se.p.id))) {
        benchMap.set(String(se.p.id), { p: se.p, playedSub: true, inMinute: se.inMinute || 68 });
      }
    });
    // 2. ベンチ入り未出場選手も含めて全員追加
    const allPlayers = (club && Array.isArray(club.players)) ? club.players : [];
    const benchLimit = typeof getEffectiveBenchLimit === 'function' ? getEffectiveBenchLimit(club) : 9;
    const benchCandidates = allPlayers
      .filter(p => p && !starterIds.has(String(p.id)) && !p.isRetired && !(p.loanStatus && p.loanStatus.isLoanOut) && p.isBench !== false)
      .sort((a, b) => (POS_ORDER[a.primaryPosition || a.pos] || 99) - (POS_ORDER[b.primaryPosition || b.pos] || 99));
    benchCandidates.forEach(p => {
      const k = String(p.id);
      if (!benchMap.has(k) && benchMap.size < Math.max(benchLimit, subInMap.size)) {
        benchMap.set(k, { p, playedSub: false, inMinute: null });
      }
    });
    // 途中出場（早い順）→ 未出場ベンチ（ポジション順）
    return Array.from(benchMap.values()).sort((a, b) => {
      if (a.playedSub && !b.playedSub) return -1;
      if (!a.playedSub && b.playedSub) return 1;
      if (a.playedSub && b.playedSub) return (a.inMinute || 0) - (b.inMinute || 0);
      return (POS_ORDER[a.p.primaryPosition || a.p.pos] || 99) - (POS_ORDER[b.p.primaryPosition || b.p.pos] || 99);
    });
  };

  const getAvgRatingInfo = (club, starters, subEntries) => {
    const benchEntries = buildBenchEntries(club, starters, subEntries);
    const playedSubs = benchEntries.filter(be => be.playedSub).map(be => be.p);
    const ratedNums = starters.concat(playedSubs)
      .map(p => getSavedRatingForPlayer(p))
      .filter(v => typeof v === 'number');
    const hasAvg = ratedNums.length > 0;
    const avgStr = hasAvg ? (ratedNums.reduce((s, v) => s + v, 0) / ratedNums.length).toFixed(1) : '-';
    const avgNum = hasAvg ? Number(avgStr) : 0;
    let avgClass = 'is-rat-none';
    if (hasAvg) {
      if (avgNum >= 8.0) avgClass = 'is-rat-elite';
      else if (avgNum >= 7.0) avgClass = 'is-rat-high';
      else if (avgNum >= 6.0) avgClass = 'is-rat-mid';
      else avgClass = 'is-rat-low';
    }
    return { avgStr, avgClass, benchEntries };
  };

  const assignSlotCoords = (club, starters, isHome) => {
    const formationKey = (isHome ? (md && md.homeFormation) : (md && md.awayFormation)) || (club && club.formation) || '4-3-3';
    const preset = (typeof CLUB_DETAIL_FORMATION_COORDS !== 'undefined' && CLUB_DETAIL_FORMATION_COORDS[formationKey])
      ? CLUB_DETAIL_FORMATION_COORDS[formationKey]
      : FALLBACK_COORDS_433;
    const usedSlots = new Set();
    const assigned = new Map();

    // 1. 有効な slotIndex を持つ選手を先に確保
    starters.forEach(p => {
      const si = typeof p.slotIndex === 'number' ? p.slotIndex : null;
      if (si !== null && si >= 0 && si < preset.length && !usedSlots.has(si)) {
        usedSlots.add(si);
        assigned.set(p.id, si);
      }
    });
    // 2. 未割り当て選手をポジション順に空きスロットへ配置（重複回避）
    const remainingSlots = [];
    for (let i = 0; i < preset.length; i++) {
      if (!usedSlots.has(i)) remainingSlots.push(i);
    }
    const unassigned = starters
      .filter(p => !assigned.has(p.id))
      .sort((a, b) => (POS_ORDER[a.assignedPos || a.pos] || 99) - (POS_ORDER[b.assignedPos || b.pos] || 99));
    unassigned.forEach((p, idx) => {
      const fallbackIdx = remainingSlots[idx] !== undefined ? remainingSlots[idx] : Math.min(idx, preset.length - 1);
      assigned.set(p.id, fallbackIdx);
    });

    return starters.map(p => {
      const slotIdx = assigned.get(p.id) || 0;
      const raw = preset[slotIdx] || FALLBACK_COORDS_433[slotIdx] || { x: 50, y: 50 };
      const clampedY = Math.max(12, Math.min(90, Number(raw.y) || 50));
      const clampedX = Math.max(11, Math.min(89, Number(raw.x) || 50));
      // HOME = 上ハーフ（GK上端 6.5% 〜 FW中央寄り 44%・左右反転でマッチアップ一致）
      // AWAY = 下ハーフ（GK下端 93.5% 〜 FW中央寄り 56%）
      const yOffset = ((90 - clampedY) / 78) * 37.5;
      const topPct = isHome ? (6.5 + yOffset) : (93.5 - yOffset);
      const leftPct = isHome ? (100 - clampedX) : clampedX;
      return { p, leftPct, topPct };
    });
  };

  const buildPitchNodesHtml = (club, starters, scorers, subOutMap, isHome) => {
    const placements = assignSlotCoords(club, starters, isHome);
    const captainId = (club && club.roles && club.roles.captainId) ? club.roles.captainId : null;
    return placements.map(({ p, leftPct, topPct }) => {
      const pidStr = String(p.id);
      const goalsCount = scorers.filter(s => sameId(getScorerId(s), p.id)).length;
      const assistsCount = scorers.filter(s => sameId(getAssisterId(s), p.id)).length;
      const yellowCount = yellowByPlayerId.get(pidStr) || 0;
      const isSentOff = redByPlayerId.has(pidStr);
      const redMinute = isSentOff ? redByPlayerId.get(pidStr) : null;
      const subOutMin = subOutMap.has(pidStr) ? subOutMap.get(pidStr) : null;
      const { rat, isMom, pillClass } = getRatInfo(p, false, 90, goalsCount, assistsCount, false);
      const shortName = String(p.name || '').split(' ').slice(-1)[0] || p.name;
      const isCap = Boolean(captainId && p.id === captainId);
      const capHtml = isCap ? `<span class="cd-node-cap is-armband is-avatar-corner" title="主将" aria-label="主将">${typeof getUiIconSvg === 'function' ? getUiIconSvg('captain-band', { size: 14 }) : 'C'}</span>` : '';
      const avatarHtml = typeof getPlayerAvatarHtml === 'function'
        ? getPlayerAvatarHtml(p, club, 'cd-pitch-avatar', 40)
        : '';

      const assistBadge = assistsCount > 0
        ? `<span class="sbn-corner-bl sbn-event-group" title="${assistsCount}アシスト">${`<span class="sbn-icon-dot">${assistBootSvg}</span>`.repeat(assistsCount)}</span>`
        : '';
      const goalBadge = goalsCount > 0
        ? `<span class="sbn-corner-br sbn-event-group" title="${goalsCount}得点">${`<span class="sbn-icon-dot">${goalBallSvg}</span>`.repeat(goalsCount)}</span>`
        : '';

      let cardMidLeft = '';
      if (isSentOff || yellowCount > 0) {
        if (yellowCount >= 2 && isSentOff) {
          cardMidLeft = `<span class="sbn-mid-left" title="${redMinute ? `${redMinute}分 警告2枚で退場` : '警告2枚で退場'}"><span class="sbn-card-stack"><span class="sbn-card-back">${yellowCardSvg}</span><span class="sbn-card-front">${redCardSvg}</span></span></span>`;
        } else {
          const yIcons = yellowCount > 0 ? `<span class="sbn-icon-dot">${yellowCardSvg}</span>`.repeat(Math.min(yellowCount, 2)) : '';
          const rIcon = isSentOff ? `<span class="sbn-icon-dot">${redCardSvg}</span>` : '';
          cardMidLeft = `<span class="sbn-mid-left sbn-event-group" title="${isSentOff ? (redMinute ? `${redMinute}分 退場` : '退場') : '警告'}">${yIcons}${rIcon}</span>`;
        }
      }

      const subOutBadge = subOutMin !== null
        ? `<span class="sbn-corner-tl mono" title="${subOutMin}分 交代">${subOutSvg}${subOutMin}'</span>`
        : '';

      const momBadge = isMom ? `<span class="sbn-mom-mark" title="MAN OF THE MATCH">${momCrownSvg}</span>` : '';

      return `
        <button type="button"
          class="summary-board-node ${isHome ? 'is-home' : 'is-away'}"
          data-player-id="${p.id}"
          style="left:${leftPct.toFixed(1)}%; top:${topPct.toFixed(1)}%;"
          title="${p.name} (${p.assignedPos || p.pos || '-'}) ${rat}">
          <span class="sbn-avatar-wrap${isCap ? ' has-cap' : ''}">
            <span class="cd-node-avatar-circle sbn-avatar-circle">${avatarHtml}</span>
            ${subOutBadge}
            ${cardMidLeft}
            ${capHtml}
            <span class="cd-node-ovr sbn-rating-pill mono ${pillClass}">${momBadge}${rat}</span>
            ${assistBadge}
            ${goalBadge}
          </span>
          <span class="cd-node-label sbn-name-label">
            ${p.squadNumber ? `<span class="cd-node-num mono">${p.squadNumber}</span>` : ''}
            <span class="cd-node-name">${shortName}</span>
          </span>
        </button>
      `;
    }).join('');
  };

  const buildTeamStripHtml = (club, isHome, avgStr, avgClass) => {
    const formationKey = (isHome ? (md && md.homeFormation) : (md && md.awayFormation)) || (club && club.formation) || '4-3-3';
    return `
      <div class="summary-board-team-strip ${isHome ? 'is-home' : 'is-away'}">
        <div class="sbts-left" ${club ? `data-open-club-id="${club.id || ''}" data-open-club-name="${club.name || ''}"` : ''}>
          ${getClubEmblemSvg(club, 18, 'sbts-emblem')}
          <span class="sbts-code mono">${getClubShortCode(club)}</span>
          <span class="sbts-side mono">${isHome ? 'HOME' : 'AWAY'}</span>
          <span class="sbts-formation mono">${formationKey}</span>
        </div>
        <div class="sbts-right">
          <span class="sbts-avg-label">平均</span>
          <span class="cd-node-ovr sbn-rating-pill sbts-avg-pill mono ${avgClass}">${avgStr}</span>
        </div>
      </div>
    `;
  };

  const buildSubsColHtml = (club, benchEntries, scorers, isHome) => {
    const captainId = (club && club.roles && club.roles.captainId) ? club.roles.captainId : null;
    const rowsHtml = benchEntries.length > 0
      ? benchEntries.map(({ p, playedSub, inMinute }) => {
          const pidStr = String(p.id);
          const pos = p.assignedPos || p.pos || 'MF';
          const playedMins = playedSub ? Math.max(1, 90 - (inMinute || 68)) : 0;
          const goalsCount = playedSub ? scorers.filter(s => sameId(getScorerId(s), p.id)).length : 0;
          const assistsCount = playedSub ? scorers.filter(s => sameId(getAssisterId(s), p.id)).length : 0;
          const yellowCount = playedSub ? (yellowByPlayerId.get(pidStr) || 0) : 0;
          const isSentOff = playedSub && redByPlayerId.has(pidStr);
          const { rat, isMom, pillClass } = getRatInfo(p, true, playedMins, goalsCount, assistsCount, !playedSub);
          const shortName = String(p.name || '').split(' ').slice(-1)[0] || p.name;
          const isCap = Boolean(captainId && p.id === captainId);
          const capHtml = isCap ? `<span class="cd-node-cap is-armband is-avatar-corner sbsr-cap" title="主将" aria-label="主将">${typeof getUiIconSvg === 'function' ? getUiIconSvg('captain-band', { size: 12 }) : 'C'}</span>` : '';
          const avatarHtml = typeof getPlayerAvatarHtml === 'function'
            ? getPlayerAvatarHtml(p, club, 'cd-pitch-avatar', 32)
            : '';

          let eventBadges = '';
          if (yellowCount >= 2 && isSentOff) {
            eventBadges += `<span class="sbsr-ev" title="警告2枚で退場"><span class="sbn-card-stack is-sm"><span class="sbn-card-back">${yellowCardSvg}</span><span class="sbn-card-front">${redCardSvg}</span></span></span>`;
          } else {
            if (yellowCount > 0) eventBadges += `<span class="sbsr-ev" title="警告">${`<span class="sbn-icon-dot is-sm">${yellowCardSvg}</span>`.repeat(Math.min(yellowCount, 2))}</span>`;
            if (isSentOff) eventBadges += `<span class="sbsr-ev" title="退場"><span class="sbn-icon-dot is-sm">${redCardSvg}</span></span>`;
          }
          if (assistsCount > 0) eventBadges += `<span class="sbsr-ev" title="${assistsCount}アシスト">${`<span class="sbn-icon-dot is-sm">${assistBootSvg}</span>`.repeat(assistsCount)}</span>`;
          if (goalsCount > 0) eventBadges += `<span class="sbsr-ev" title="${goalsCount}得点">${`<span class="sbn-icon-dot is-sm">${goalBallSvg}</span>`.repeat(goalsCount)}</span>`;

          const statusHtml = playedSub
            ? `<span class="sbsr-in mono">IN ${inMinute || 68}'</span>`
            : `<span class="sbsr-unused">未出場</span>`;

          return `
            <button type="button" class="summary-board-sub-row ${playedSub ? '' : 'is-unused'}" data-player-id="${p.id}" title="${p.name} (${pos})">
              <span class="sbsr-avatar-wrap">
                <span class="sbsr-avatar-circle">${avatarHtml}</span>
                ${capHtml}
              </span>
              <span class="sbsr-body">
                <span class="sbsr-name-line">
                  ${p.squadNumber ? `<span class="sbsr-num mono">${p.squadNumber}</span>` : ''}
                  <span class="sbsr-name">${shortName}</span>
                </span>
                <span class="sbsr-meta-line">
                  <span class="pos-inline pos-${pos} mono sbsr-pos">${pos}</span>
                  ${statusHtml}
                  ${eventBadges}
                </span>
              </span>
              <span class="cd-node-ovr sbn-rating-pill sbts-avg-pill sbsr-rat mono ${pillClass}">${isMom ? `<span class="sbn-mom-mark">${momCrownSvg}</span>` : ''}${rat}</span>
            </button>
          `;
        }).join('')
      : '<div class="summary-board-sub-empty">ベンチ入りなし</div>';

    return `
      <div class="summary-board-subs-col">
        <div class="summary-board-subs-head">
          ${getClubEmblemSvg(club, 14)}
          <span class="mono">${getClubShortCode(club)}</span>
          <span class="summary-board-subs-side">${isHome ? 'HOME' : 'AWAY'}</span>
          <span class="summary-board-subs-count mono">${benchEntries.length}名</span>
        </div>
        <div class="summary-board-subs-list">
          ${rowsHtml}
        </div>
      </div>
    `;
  };

  const homeAvg = getAvgRatingInfo(homeClub, homeStarters, homeSubEntries);
  const awayAvg = getAvgRatingInfo(awayClub, awayStarters, awaySubEntries);

  // 試合個人詳細スタッツマップの解決（既存データ優先、無ければ決定論的フォールバック生成）
  const homePlayedSubs = homeAvg.benchEntries.filter(be => be.playedSub).map(be => be.p);
  const awayPlayedSubs = awayAvg.benchEntries.filter(be => be.playedSub).map(be => be.p);
  const pmMap = (md && md.playerMatchStats && Object.keys(md.playerMatchStats).length > 0)
    ? md.playerMatchStats
    : (() => {
        const fbWeek = (md && md.week != null) ? md.week : 0;
        const fbCompKey = (md && md.compKey) || 'd1';
        const fbScoreH = (md && md.homeScore) || 0;
        const fbScoreA = (md && md.awayScore) || 0;
        const fbDStats = buildDetailedMatchTeamStats({
          homeClub,
          awayClub,
          homeScore: fbScoreH,
          awayScore: fbScoreA,
          existing: md || {},
          simResult: (md && md._simResult) || null,
          homeScorers,
          awayScorers,
          yellowCardEvents: (md && md.yellowCardEvents) || [],
          redCardEvents: (md && md.redCardEvents) || [],
          compKey: fbCompKey,
          week: fbWeek
        });
        return buildPlayerMatchStatsForMatch({
          homeClub,
          awayClub,
          homeStarters,
          awayStarters,
          homeSubs: homePlayedSubs,
          awaySubs: awayPlayedSubs,
          homeSubEvents: (md && md.homeSubEvents) || [],
          awaySubEvents: (md && md.awaySubEvents) || [],
          homeScore: fbScoreH,
          awayScore: fbScoreA,
          homeScorers,
          awayScorers,
          yellowCardEvents: (md && md.yellowCardEvents) || [],
          redCardEvents: (md && md.redCardEvents) || [],
          ratingRes: md && md.momPlayer ? { momPlayer: md.momPlayer } : null,
          dStats: fbDStats,
          isExtraTime: Boolean(md && md.isExtraTime),
          compKey: fbCompKey,
          week: fbWeek
        });
      })();

  // 全選手（スタメン＋ベンチ）のインライン帯メタデータを構築
  const stripEntriesById = {};
  let defaultSelectedId = null;
  let bestFallbackScore = -1;
  const registerStripEntry = (p, club, isHome, isSub, played, inMin) => {
    if (!p || !p.id) return;
    const pm = played ? (pmMap[p.id] || null) : null;
    const pos = (pm && pm.pos) || p.assignedPos || p.primaryPosition || p.pos || 'CM';
    const scorersSide = isHome ? homeScorers : awayScorers;
    const gCnt = played ? scorersSide.filter(s => sameId(getScorerId(s), p.id)).length : 0;
    const aCnt = played ? scorersSide.filter(s => sameId(getAssisterId(s), p.id)).length : 0;
    const playedMins = pm ? pm.min : (played ? (isSub ? Math.max(1, 90 - (inMin || 68)) : 90) : 0);
    const ratInfo = getRatInfo(p, isSub, playedMins, gCnt, aCnt, !played);
    stripEntriesById[p.id] = {
      p,
      club,
      isHome,
      pos,
      played,
      pm,
      rat: ratInfo.rat,
      isMom: ratInfo.isMom,
      pillClass: ratInfo.pillClass
    };
    if (played) {
      if (ratInfo.isMom) {
        defaultSelectedId = p.id;
        bestFallbackScore = 999;
      } else {
        const score = (parseFloat(ratInfo.rat) || 0) + (club && club.isPlayer ? 0.5 : 0);
        if (score > bestFallbackScore) {
          bestFallbackScore = score;
          defaultSelectedId = p.id;
        }
      }
    }
  };
  homeStarters.forEach(p => registerStripEntry(p, homeClub, true, false, true, null));
  awayStarters.forEach(p => registerStripEntry(p, awayClub, false, false, true, null));
  homeAvg.benchEntries.forEach(be => registerStripEntry(be.p, homeClub, true, true, be.playedSub, be.inMinute));
  awayAvg.benchEntries.forEach(be => registerStripEntry(be.p, awayClub, false, true, be.playedSub, be.inMinute));

  const stripRenderId = `spms_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  if (!window._summaryPlayerStripRegistry) window._summaryPlayerStripRegistry = {};
  const regKeys = Object.keys(window._summaryPlayerStripRegistry);
  if (regKeys.length > 6) delete window._summaryPlayerStripRegistry[regKeys[0]];
  window._summaryPlayerStripRegistry[stripRenderId] = stripEntriesById;

  return `
    <div class="summary-rating-board-wrap" data-strip-registry-id="${stripRenderId}">
      <div class="summary-pitch-card">
        ${buildTeamStripHtml(homeClub, true, homeAvg.avgStr, homeAvg.avgClass)}
        <div class="summary-full-pitch" role="region" aria-label="両チーム選手評価点ピッチボード">
          <div class="sfp-lines" aria-hidden="true">
            <span class="sfp-box top"></span>
            <span class="sfp-six top"></span>
            <span class="sfp-arc top"></span>
            <span class="sfp-half-line"></span>
            <span class="sfp-center-circle"></span>
            <span class="sfp-center-dot"></span>
            <span class="sfp-arc bottom"></span>
            <span class="sfp-six bottom"></span>
            <span class="sfp-box bottom"></span>
          </div>
          <div class="sfp-nodes-layer">
            ${buildPitchNodesHtml(homeClub, homeStarters, homeScorers, homeSubOutMap, true)}
            ${buildPitchNodesHtml(awayClub, awayStarters, awayScorers, awaySubOutMap, false)}
          </div>
        </div>
        ${buildTeamStripHtml(awayClub, false, awayAvg.avgStr, awayAvg.avgClass)}
      </div>
      <div class="summary-board-subs-section">
        <div class="summary-board-subs-title mono">ベンチメンバー</div>
        <div class="summary-board-subs-grid">
          ${buildSubsColHtml(homeClub, homeAvg.benchEntries, homeScorers, true)}
          ${buildSubsColHtml(awayClub, awayAvg.benchEntries, awayScorers, false)}
        </div>
      </div>
      <div class="summary-player-match-popover hidden" id="summary-player-match-strip" data-selected-player-id="" role="dialog" aria-label="選択選手の試合個人スタッツ"></div>
    </div>
  `;
}

/**
 * 試合サマリー「選手採点」タブ用：選択中選手のアイコン直下ポップアップHTMLを構築
 */
function buildSummaryPlayerMatchStripInnerHtml(entry) {
  if (!entry || !entry.p) return '';
  const { p, club, pos, played, pm, rat, isMom, pillClass } = entry;
  const avatarHtml = typeof getPlayerAvatarHtml === 'function' ? getPlayerAvatarHtml(p, club, 'spms-avatar', 32) : '';
  const embHtml = typeof getClubEmblemSvg === 'function' && club ? getClubEmblemSvg(club, 14, 'spms-emblem') : '';
  const clubCode = club ? getClubShortCode(club) : '';
  const numStr = p.squadNumber ? `#${p.squadNumber}` : '';
  const isGk = pos === 'GK';

  const cell = (label, val, toneCls = '') => `
    <div class="spms-metric-cell">
      <span class="spms-metric-label">${label}</span>
      <span class="spms-metric-val mono ${toneCls}">${val}</span>
    </div>
  `;

  let metricsHtml = '';
  if (!played || !pm) {
    metricsHtml = `<div class="spms-unused-note mono">この試合の出場はありません</div>`;
  } else {
    const passAcc = pm.pa > 0 ? Math.round((pm.pc / pm.pa) * 100) : 0;
    if (isGk) {
      metricsHtml = [
        cell('出場', `${pm.min}'`),
        cell('セーブ', `${pm.sv}`, pm.sv >= 3 ? 'accent-green' : ''),
        cell('失点', `${pm.gc}`, pm.gc === 0 ? 'accent-green' : (pm.gc >= 3 ? 'text-danger' : '')),
        cell('被xG', `${Number(pm.psxg || 0).toFixed(2)}`),
        cell('パス成功率', pm.pa > 0 ? `${passAcc}%` : '-'),
        cell('ロングボール', `${pm.lb}`),
        cell('クリア', `${pm.cl}`)
      ].join('');
    } else {
      metricsHtml = [
        cell('出場', `${pm.min}'`),
        cell('G', `${pm.g}`, pm.g > 0 ? 'accent-green' : ''),
        cell('A', `${pm.a}`),
        cell('シュート(枠内)', `${pm.sh}(${pm.sot})`),
        cell('xG', `${Number(pm.xg || 0).toFixed(2)}`),
        cell('キーパス', `${pm.kp}`),
        cell('パス成功率', pm.pa > 0 ? `${passAcc}%` : '-'),
        cell('ドリブル', `${pm.dr}`),
        cell('タックル', `${pm.tk}`),
        cell('インターセプト', `${pm.ic}`),
        cell('クリア', `${pm.cl}`)
      ].join('');
    }
  }

  return `
    <div class="spms-header">
      <button type="button" class="spms-identity spms-identity-trigger" data-open-summary-profile="${p.id}" title="${p.name} のプロフィールを表示">
        <span class="spms-avatar-wrap">${avatarHtml}</span>
        <div class="spms-name-block">
          <div class="spms-name-line">
            ${embHtml}
            <span class="spms-club mono">${clubCode}</span>
            ${numStr ? `<span class="spms-num mono">${numStr}</span>` : ''}
            <span class="spms-name">${p.name}</span>
            <span class="pos-inline pos-${pos} mono spms-pos">${pos}</span>
            ${isMom ? '<span class="spms-mom mono">MOM</span>' : ''}
          </div>
        </div>
      </button>
      <div class="spms-actions">
        <span class="cd-node-ovr sbn-rating-pill sbts-avg-pill mono ${pillClass}">${rat}</span>
        <button type="button" class="spms-close-btn mono" data-close-summary-popover aria-label="閉じる">✕</button>
      </div>
    </div>
    <div class="spms-metrics-grid">
      ${metricsHtml}
    </div>
  `;
}

/**
 * 公式戦マッチサマリーのHTML文字列を構築（試合直後 ＆ カレンダー振り返り共通）
 * @param {Object} md 試合結果データオブジェクト
 */
function buildMatchSummaryHtml(md) {
  const { homeClub, awayClub, homeScore, awayScore, homePossession, awayPossession, homeShots, awayShots, isPlayerHome, matchIncome, awayBroadcastingFee, playerSupportersDelta } = md;
  const homeScorers = md.homeScorers || [];
  const awayScorers = md.awayScorers || [];

  const myScore = isPlayerHome ? homeScore : awayScore;
  const oppScore = isPlayerHome ? awayScore : homeScore;
  let resType = myScore > oppScore ? 'win' : (myScore < oppScore ? 'lose' : 'draw');
  if (md.isKnockout && !md.canDrawThisLeg) {
    resType = Boolean(md.userWon) ? 'win' : 'lose';
  }

  const homeScorersHtml = homeScorers.length > 0
    ? homeScorers.slice().sort((a, b) => a.minute - b.minute).map(s => {
        const pid = (s.scorer && s.scorer.id) || s.scorerId || '';
        const sName = s.scorer ? s.scorer.name : (s.name || '得点');
        return `<div class="scorer-item">${s.minute}' <span ${pid ? `data-open-player-id="${pid}"` : ''}>${sName}</span>${s.goalTag ? ` (${s.goalTag})` : ''}</div>`;
      }).join('')
    : '<div class="scorer-item" style="color:var(--text-muted);">-</div>';

  const awayScorersHtml = awayScorers.length > 0
    ? awayScorers.slice().sort((a, b) => a.minute - b.minute).map(s => {
        const pid = (s.scorer && s.scorer.id) || s.scorerId || '';
        const sName = s.scorer ? s.scorer.name : (s.name || '得点');
        return `<div class="scorer-item">${s.minute}' <span ${pid ? `data-open-player-id="${pid}"` : ''}>${sName}</span>${s.goalTag ? ` (${s.goalTag})` : ''}</div>`;
      }).join('')
    : '<div class="scorer-item" style="color:var(--text-muted);">-</div>';

  // 詳細チームスタッツ19項目を一括取得・整合補完
  const dStats = buildDetailedMatchTeamStats({
    homeClub,
    awayClub,
    homeScore,
    awayScore,
    existing: md,
    simResult: md._simResult || null,
    homeScorers,
    awayScorers,
    yellowCardEvents: md.yellowCardEvents,
    redCardEvents: md.redCardEvents,
    compKey: md.compKey,
    week: md.week
  });
  const safeHomePossession = dStats.homePossession;
  const safeAwayPossession = dStats.awayPossession;
  const safeHomeShots = dStats.homeShots;
  const safeAwayShots = dStats.awayShots;
  const homeOnTarget = dStats.homeOnTarget;
  const awayOnTarget = dStats.awayOnTarget;
  const homeXg = dStats.homeXg;
  const awayXg = dStats.awayXg;
  const homePasses = dStats.homePasses;
  const awayPasses = dStats.awayPasses;
  const homePassAccuracy = dStats.homePassAccuracy;
  const awayPassAccuracy = dStats.awayPassAccuracy;

  const totalShots = Math.max(1, safeHomeShots + safeAwayShots);
  const homeShotsPct = Math.round((safeHomeShots / totalShots) * 100);
  const awayShotsPct = 100 - homeShotsPct;

  const totalXg = Math.max(0.1, homeXg + awayXg);
  const homeXgPct = Math.round((homeXg / totalXg) * 100);
  const awayXgPct = 100 - homeXgPct;

  const totalPasses = Math.max(1, homePasses + awayPasses);
  const homePassesPct = Math.round((homePasses / totalPasses) * 100);
  const awayPassesPct = 100 - homePassesPct;

  // ハイライト一覧（過去サマリーでは別試合の matchLiveState にフォールバックしない）
  const isPastSummaryMode = Boolean(md && md._isPastSummary);
  const highlights = md.highlights || (!isPastSummaryMode && typeof matchLiveState !== 'undefined' ? matchLiveState.allHighlights : []) || [];
  let highlightsHtml = '';
  if (highlights.length > 0) {
    highlightsHtml = highlights.slice(0, 3).map(h => `<div class="summary-highlight-item"><span class="mono" style="color:#f1c40f;font-weight:700;min-width:26px;">[${h.minute}']</span><span>${h.text}</span></div>`).join('');
  } else {
    if (homeScorers.length > 0 || awayScorers.length > 0) {
      const allScorers = [...homeScorers.map(s => ({ ...s, club: homeClub })), ...awayScorers.map(s => ({ ...s, club: awayClub }))].sort((a,b) => a.minute - b.minute);
      highlightsHtml = allScorers.slice(0, 3).map(s => {
        const pid = (s.scorer && s.scorer.id) || s.scorerId || '';
        const sName = s.scorer ? s.scorer.name : (s.name || '');
        const cId = (s.club && s.club.id) || '';
        const cName = (s.club && s.club.name) || '';
        return `<div class="summary-highlight-item"><span class="mono" style="color:#f1c40f;font-weight:700;min-width:26px;">[${s.minute}']</span><span>GOAL!! <span ${cName ? `data-open-club-id="${cId}" data-open-club-name="${cName}"` : ''}>${cName}</span> <span ${pid ? `data-open-player-id="${pid}"` : ''}>${sName}</span> が鮮やかなゴールを記録！</span></div>`;
      }).join('');
    } else {
      highlightsHtml = `<div class="summary-highlight-item" style="color:var(--text-muted);">両チーム堅い守備で決定機を許さずタイムアップ。</div>`;
    }
  }

  // GM収支＆サポーター増減
  const revenueAmount = md.isPreseason
    ? (md.matchIncome || 0)
    : (isPlayerHome ? (md.matchIncome || 1800) : (md.awayBroadcastingFee || 1600));
  const revenueTypeLabel = md.isPreseason
    ? (md.gateIncome > 0 ? '賞金・入場・グッズ' : 'WCT大会賞金')
    : (isPlayerHome ? '入場料・グッズ' : '放映権分配金');
  const supDelta = typeof md.playerSupportersDelta === 'number' ? md.playerSupportersDelta : (resType === 'win' ? 150 : (resType === 'draw' ? 30 : -40));
  const supSign = supDelta >= 0 ? '+' : '';
  const supColor = supDelta >= 0 ? 'var(--accent-green)' : '#e74c3c';
  const playerClub = getPlayerClub() || (isPlayerHome ? homeClub : awayClub);

  // MOM（最優秀選手）選出（全選手評価点一覧の王冠と完全同期）
  let momPlayer = md.momPlayer;
  let momClub = md.momClub || homeClub;
  let momRating = md.momRating || null;

  if (momPlayer && momPlayer.id) {
    const fullHome = (homeClub && Array.isArray(homeClub.players)) ? homeClub.players.find(p => p.id === momPlayer.id) : null;
    const fullAway = (awayClub && Array.isArray(awayClub.players)) ? awayClub.players.find(p => p.id === momPlayer.id) : null;
    if (fullHome) {
      momPlayer = fullHome;
      momClub = homeClub;
    } else if (fullAway) {
      momPlayer = fullAway;
      momClub = awayClub;
    }
  }

  if (!momPlayer && homeClub && awayClub) {
    const hStarters = ensureClubStartersForMatch(homeClub);
    const aStarters = ensureClubStartersForMatch(awayClub);
    const hSubs = (!isPastSummaryMode && typeof matchLiveState !== 'undefined' && Array.isArray(matchLiveState.homeSubs)) ? matchLiveState.homeSubs : [];
    const aSubs = (!isPastSummaryMode && typeof matchLiveState !== 'undefined' && Array.isArray(matchLiveState.awaySubs)) ? matchLiveState.awaySubs : [];
    const isTieDecided = Boolean(md.isKnockout && !md.canDrawThisLeg);
    const isPlayerTieWin = Boolean(md.userWon);
    const isHomeWin = isTieDecided
      ? (isPlayerHome ? isPlayerTieWin : !isPlayerTieWin)
      : (homeScore > awayScore);
    const isAwayWin = isTieDecided
      ? (!isPlayerHome ? isPlayerTieWin : !isPlayerTieWin)
      : (awayScore > homeScore);
    const allGoals = homeScorers.concat(awayScorers);

    const allPlayed = [
      ...hStarters.map(p => ({ p, club: homeClub, isWinner: isHomeWin })),
      ...aStarters.map(p => ({ p, club: awayClub, isWinner: isAwayWin })),
      ...hSubs.map(p => ({ p, club: homeClub, isWinner: isHomeWin })),
      ...aSubs.map(p => ({ p, club: awayClub, isWinner: isAwayWin }))
    ];

    const flaggedMom = allPlayed.find(x => x.p && x.p.isMOM);
    if (flaggedMom) {
      momPlayer = flaggedMom.p;
      momClub = flaggedMom.club;
    } else if (allPlayed.length > 0) {
      allPlayed.sort((a, b) => {
        const ratDiff = (b.p.lastMatchRating || 6.7) - (a.p.lastMatchRating || 6.7);
        if (Math.abs(ratDiff) > 0.01) return ratDiff;
        if (a.isWinner !== b.isWinner) return b.isWinner ? 1 : -1;
        const gA = allGoals.filter(s => s && s.scorer && s.scorer.id === a.p.id).length;
        const gB = allGoals.filter(s => s && s.scorer && s.scorer.id === b.p.id).length;
        if (gB !== gA) return gB - gA;
        return (b.p.goals || 0) - (a.p.goals || 0);
      });
      momPlayer = allPlayed[0].p;
      momClub = allPlayed[0].club;
    }
    if (momPlayer) {
      md.momPlayer = momPlayer;
      md.momClub = momClub;
      momRating = (typeof momPlayer.lastMatchRating === 'number') ? momPlayer.lastMatchRating.toFixed(1) : '7.5';
      md.momRating = momRating;
    }
  }
  if (!momRating) {
    momRating = (momPlayer && typeof momPlayer.lastMatchRating === 'number')
      ? momPlayer.lastMatchRating.toFixed(1)
      : '7.5';
    md.momRating = momRating;
  }

  const { kits, homeTheme, awayTheme } = resolveSummaryKitThemes(homeClub, awayClub);
  const toSideCssVars = (prefix, t) => [
    `--${prefix}-kit-bg:${t.tintBg}`,
    `--${prefix}-kit-border:${t.tintBorder}`,
    `--${prefix}-kit-sub-border:${t.tintSubBorder}`,
    `--${prefix}-kit-glow:${t.tintGlow}`,
    `--${prefix}-kit-accent:${t.accentColor}`,
    `--${prefix}-kit-bar:${t.barColor}`,
    `--${prefix}-kit-bar-border:${t.barBorder}`,
    `--${prefix}-kit-pill-bg:${t.pillBg}`,
    `--${prefix}-kit-pill-text:${t.pillText}`,
    `--${prefix}-kit-pill-border:${t.pillBorder}`
  ].join(';');
  const summaryWrapperVars = `${toSideCssVars('home', homeTheme)};${toSideCssVars('away', awayTheme)};`;

  const ratingsHtml = buildSummaryPlayerRatingsHtml(homeClub, awayClub, md, kits);

  const hasPk = md.pkHome != null && md.pkAway != null;
  const isEt = Boolean(md.isExtraTime);
  const twoLeg = md.twoLegContext && md.twoLegContext.isTwoLeg ? md.twoLegContext : null;
  const ftH = md.ftHomeScore != null ? md.ftHomeScore : homeScore;
  const ftA = md.ftAwayScore != null ? md.ftAwayScore : awayScore;
  const summaryMetaLines = [];
  if (twoLeg && twoLeg.leg === 1) {
    summaryMetaLines.push(`<div class="summary-score-subline mono">第1戦（第2戦へ持ち越し）</div>`);
  } else if (twoLeg && twoLeg.leg === 2) {
    const leg1Str = (twoLeg.firstLegForCurrentHome != null && twoLeg.firstLegForCurrentAway != null)
      ? `第1戦 ${twoLeg.firstLegForCurrentHome}-${twoLeg.firstLegForCurrentAway}`
      : '';
    const outcomeWord = md.userWon
      ? `${isPlayerHome ? getClubShortCode(homeClub) : getClubShortCode(awayClub)} 勝ち抜け`
      : `${isPlayerHome ? getClubShortCode(awayClub) : getClubShortCode(homeClub)} 勝ち抜け`;
    summaryMetaLines.push(`<div class="summary-score-subline is-agg mono">2戦合計 ${twoLeg.aggHome} - ${twoLeg.aggAway}${leg1Str ? ` (${leg1Str})` : ''}　${outcomeWord}</div>`);
  }
  if (isEt || hasPk) {
    const parts = [];
    if (isEt) parts.push(`AET (90分 ${ftH} - ${ftA})`);
    if (hasPk) parts.push(`PK ${md.pkHome} - ${md.pkAway}`);
    summaryMetaLines.push(`<div class="summary-score-subline is-pk mono">${parts.join('　')}</div>`);
  }

  let pkBreakdownHtml = '';
  if (hasPk) {
    const pkHist = Array.isArray(md.pkHistory) ? md.pkHistory : [];
    const maxR = pkHist.reduce((mx, k) => Math.max(mx, k.round || 0), 5);
    const homeCodePk = getClubShortCode(homeClub);
    const awayCodePk = getClubShortCode(awayClub);
    const renderPkCells = (side) => {
      if (pkHist.length === 0) return '';
      const rows = [];
      for (let r = 1; r <= maxR; r++) {
        const k = pkHist.find(x => x.side === side && x.round === r);
        if (!k) continue;
        const markCls = k.scored ? 'is-goal' : (k.outcome === 'saved' ? 'is-saved' : 'is-missed');
        const markIcon = buildPkOutcomeIconSvg(k.scored ? 'goal' : (k.outcome === 'saved' ? 'saved' : 'missed'));
        const kName = k.kickerName || `キッカー#${r}`;
        rows.push(`<div class="summary-pk-kick-row"><span class="summary-pk-round mono">${r}</span><span class="summary-pk-mark ${markCls}">${markIcon}</span><span class="summary-pk-kicker text-truncate">${kName}</span></div>`);
      }
      return rows.join('');
    };
    const pkColumnsHtml = pkHist.length > 0
      ? `
        <div class="summary-pk-columns">
          <div class="summary-pk-col ${md.pkHome > md.pkAway ? 'is-pk-winner' : ''}">
            <div class="summary-pk-col-head mono"><span>${homeCodePk}</span><strong>${md.pkHome}</strong></div>
            ${renderPkCells('home')}
          </div>
          <div class="summary-pk-col ${md.pkAway > md.pkHome ? 'is-pk-winner' : ''}">
            <div class="summary-pk-col-head mono"><span>${awayCodePk}</span><strong>${md.pkAway}</strong></div>
            ${renderPkCells('away')}
          </div>
        </div>`
      : '';
    pkBreakdownHtml = `
      <div class="summary-pk-breakdown">
        <div class="summary-pk-breakdown-head mono">
          <span>PK戦結果</span>
          <strong>${homeCodePk} ${md.pkHome} - ${md.pkAway} ${awayCodePk}</strong>
        </div>
        ${pkColumnsHtml}
      </div>`;
  }

  const scoreHeroHtml = `
    <div class="summary-hero-box is-flat-summary">
      <div class="summary-score-row">
        <div class="summary-club-col home ${homeClub.isPlayer ? 'is-player' : ''}" style="${homeTheme.inlineVars}">
          <div class="summary-club-header-wrap">
            ${getClubEmblemSvg(homeClub, 22, 'summary-club-emblem')}
            <span class="summary-club-name mono">${getClubShortCode(homeClub)}</span>
          </div>
          <span class="mono summary-club-role">HOME</span>
        </div>
        <div class="summary-score-center">
          <div class="summary-final-score mono">${homeScore} - ${awayScore}</div>
          <div class="summary-score-ft mono">${isEt ? 'AET' : 'FT'}</div>
          ${summaryMetaLines.join('')}
        </div>
        <div class="summary-club-col away ${awayClub.isPlayer ? 'is-player' : ''}" style="${awayTheme.inlineVars}">
          <div class="summary-club-header-wrap">
            <span class="summary-club-name mono">${getClubShortCode(awayClub)}</span>
            ${getClubEmblemSvg(awayClub, 22, 'summary-club-emblem')}
          </div>
          <span class="mono summary-club-role">AWAY</span>
        </div>
      </div>
      ${(homeScorersHtml || awayScorersHtml) ? `
      <div class="summary-scorers-grid">
        <div class="summary-scorers-col home">${homeScorersHtml}</div>
        <div class="summary-scorers-col away">${awayScorersHtml}</div>
      </div>` : ''}
      ${pkBreakdownHtml}
    </div>
  `;

  const buildDetailStatRowsHtml = () => {
    const buildPillRow = (label, homeDisp, awayDisp, homeCmp, awayCmp, lowerIsBetter = false) => {
      let homeCls = '';
      let awayCls = '';
      if (homeCmp !== awayCmp) {
        const homeBetter = lowerIsBetter ? (homeCmp < awayCmp) : (homeCmp > awayCmp);
        if (homeBetter) {
          homeCls = ' is-better is-better-home';
          awayCls = ' is-worse';
        } else {
          awayCls = ' is-better is-better-away';
          homeCls = ' is-worse';
        }
      }
      return `
        <div class="detail-stat-row">
          <div class="detail-stat-side is-home">
            <span class="detail-stat-val mono${homeCls}">${homeDisp}</span>
          </div>
          <span class="detail-stat-label">${label}</span>
          <div class="detail-stat-side is-away">
            <span class="detail-stat-val mono${awayCls}">${awayDisp}</span>
          </div>
        </div>
      `;
    };

    const passHomeCmp = homePassAccuracy * 10000 + homePasses;
    const passAwayCmp = awayPassAccuracy * 10000 + awayPasses;

    const possessionBarHtml = `
      <div class="detail-stat-possession-row">
        <div class="stat-compare-labels mono">
          <span class="stat-val-home" style="color:${homeTheme.accentColor};">${safeHomePossession}%</span>
          <span class="detail-stat-label">ポゼッション率</span>
          <span class="stat-val-away" style="color:${awayTheme.accentColor};">${safeAwayPossession}%</span>
        </div>
        <div class="stat-compare-bar-track">
          <div class="stat-bar-home" style="width:${safeHomePossession}%;"></div>
          <div class="stat-bar-away" style="width:${safeAwayPossession}%;"></div>
        </div>
      </div>
    `;

    const pillRows = [
      buildPillRow('ゴール期待値', homeXg.toFixed(2), awayXg.toFixed(2), homeXg, awayXg, false),
      buildPillRow('総シュート数', `${safeHomeShots}`, `${safeAwayShots}`, safeHomeShots, safeAwayShots, false),
      buildPillRow('枠内シュート数', `${homeOnTarget}`, `${awayOnTarget}`, homeOnTarget, awayOnTarget, false),
      buildPillRow('決定機', `${dStats.homeBigChances}`, `${dStats.awayBigChances}`, dStats.homeBigChances, dStats.awayBigChances, false),
      buildPillRow('ポスト（バー）', `${dStats.homeWoodwork}`, `${dStats.awayWoodwork}`, dStats.homeWoodwork, dStats.awayWoodwork, false),
      buildPillRow('パス数（成功率）', `${homePasses} (${homePassAccuracy}%)`, `${awayPasses} (${awayPassAccuracy}%)`, passHomeCmp, passAwayCmp, false),
      buildPillRow('スルーパス', `${dStats.homeThroughPasses}`, `${dStats.awayThroughPasses}`, dStats.homeThroughPasses, dStats.awayThroughPasses, false),
      buildPillRow('クロス', `${dStats.homeCrosses}`, `${dStats.awayCrosses}`, dStats.homeCrosses, dStats.awayCrosses, false),
      buildPillRow('コーナー', `${dStats.homeCorners}`, `${dStats.awayCorners}`, dStats.homeCorners, dStats.awayCorners, false),
      buildPillRow('オフサイド', `${dStats.homeOffsides}`, `${dStats.awayOffsides}`, dStats.homeOffsides, dStats.awayOffsides, true),
      buildPillRow('GKセーブ', `${dStats.homeSaves}`, `${dStats.awaySaves}`, dStats.homeSaves, dStats.awaySaves, false),
      buildPillRow('タックル成功', `${dStats.homeTackles}`, `${dStats.awayTackles}`, dStats.homeTackles, dStats.awayTackles, false),
      buildPillRow('インターセプト', `${dStats.homeInterceptions}`, `${dStats.awayInterceptions}`, dStats.homeInterceptions, dStats.awayInterceptions, false),
      buildPillRow('クリア', `${dStats.homeClearances}`, `${dStats.awayClearances}`, dStats.homeClearances, dStats.awayClearances, false),
      buildPillRow('シュートブロック', `${dStats.homeBlocks}`, `${dStats.awayBlocks}`, dStats.homeBlocks, dStats.awayBlocks, false),
      buildPillRow('ファウル', `${dStats.homeFouls}`, `${dStats.awayFouls}`, dStats.homeFouls, dStats.awayFouls, true),
      buildPillRow('イエローカード', `${dStats.homeYellowCards}`, `${dStats.awayYellowCards}`, dStats.homeYellowCards, dStats.awayYellowCards, true),
      buildPillRow('レッドカード', `${dStats.homeRedCards}`, `${dStats.awayRedCards}`, dStats.homeRedCards, dStats.awayRedCards, true)
    ].join('');

    return `${possessionBarHtml}<div class="summary-detail-stats-list">${pillRows}</div>`;
  };

  const miniScoreBarHtml = `
    <div class="summary-mini-score-bar">
      <span class="mini-score-club home mono ${homeClub.isPlayer ? 'accent-green' : ''}" style="color:${homeTheme.accentColor};">${getClubShortCode(homeClub)}</span>
      <span class="mini-score-nums mono"><strong>${homeScore} - ${awayScore}</strong>${isEt ? ' <small>AET</small>' : ''}${hasPk ? ` <small>PK ${md.pkHome}-${md.pkAway}</small>` : ''}</span>
      <span class="mini-score-club away mono ${awayClub.isPlayer ? 'accent-green' : ''}" style="color:${awayTheme.accentColor};">${getClubShortCode(awayClub)}</span>
    </div>
  `;

  return `
    <div class="summary-wrapper" style="${summaryWrapperVars}">
      <!-- サマリー内3タブ切り替えバー（試合概要 / 詳細スタッツ / 選手採点） -->
      <div class="summary-subnav-bar" role="tablist" aria-label="試合サマリーメニュー">
        <button type="button" class="summary-subnav-btn active" data-subnav="stats" role="tab" aria-selected="true">
          試合概要
        </button>
        <button type="button" class="summary-subnav-btn" data-subnav="details" role="tab" aria-selected="false">
          詳細スタッツ
        </button>
        <button type="button" class="summary-subnav-btn" data-subnav="ratings" role="tab" aria-selected="false">
          選手採点
        </button>
      </div>

      <!-- タブ1：試合概要（左右2列レイアウト維持） -->
      <div class="summary-tab-pane" id="summary-tab-stats">
        <div class="summary-grid-layout">
          <!-- 左列：スコアボード ＆ 主要スタッツ比較 -->
          <div class="summary-col-left">
            ${scoreHeroHtml}
            <div class="summary-section-card summary-stats-card">
              <div class="flat-section-label mono">チームスタッツ比較</div>
              <div class="stat-compare-row">
                <div class="stat-compare-labels mono">
                  <span class="stat-val-home" style="color:${homeTheme.accentColor};">${safeHomePossession}%</span>
                  <span style="color:var(--text-muted);font-size:9.5px;">ポゼッション率</span>
                  <span class="stat-val-away" style="color:${awayTheme.accentColor};">${safeAwayPossession}%</span>
                </div>
                <div class="stat-compare-bar-track">
                  <div class="stat-bar-home" style="width:${safeHomePossession}%;"></div>
                  <div class="stat-bar-away" style="width:${safeAwayPossession}%;"></div>
                </div>
              </div>
              <div class="stat-compare-row">
                <div class="stat-compare-labels mono">
                  <span class="stat-val-home" style="color:${homeTheme.accentColor};">${safeHomeShots}本 (${homeOnTarget})</span>
                  <span style="color:var(--text-muted);font-size:9.5px;">シュート (枠内)</span>
                  <span class="stat-val-away" style="color:${awayTheme.accentColor};">${safeAwayShots}本 (${awayOnTarget})</span>
                </div>
                <div class="stat-compare-bar-track">
                  <div class="stat-bar-home" style="width:${homeShotsPct}%;"></div>
                  <div class="stat-bar-away" style="width:${awayShotsPct}%;"></div>
                </div>
              </div>
              <div class="stat-compare-row">
                <div class="stat-compare-labels mono">
                  <span class="stat-val-home" style="color:${homeTheme.accentColor};">${homeXg.toFixed(2)}</span>
                  <span style="color:var(--text-muted);font-size:9.5px;">ゴール期待値 (xG)</span>
                  <span class="stat-val-away" style="color:${awayTheme.accentColor};">${awayXg.toFixed(2)}</span>
                </div>
                <div class="stat-compare-bar-track">
                  <div class="stat-bar-home" style="width:${homeXgPct}%;"></div>
                  <div class="stat-bar-away" style="width:${awayXgPct}%;"></div>
                </div>
              </div>
              <div class="stat-compare-row">
                <div class="stat-compare-labels mono">
                  <span class="stat-val-home" style="color:${homeTheme.accentColor};">${homePasses}本 (${homePassAccuracy}%)</span>
                  <span style="color:var(--text-muted);font-size:9.5px;">パス数（成功率）</span>
                  <span class="stat-val-away" style="color:${awayTheme.accentColor};">${awayPasses}本 (${awayPassAccuracy}%)</span>
                </div>
                <div class="stat-compare-bar-track">
                  <div class="stat-bar-home" style="width:${homePassesPct}%;"></div>
                  <div class="stat-bar-away" style="width:${awayPassesPct}%;"></div>
                </div>
              </div>
              <button type="button" class="summary-detail-jump-btn" data-jump-subnav="details">
                <span>詳細スタッツを見る</span>
                <span class="summary-detail-jump-chevron" aria-hidden="true">›</span>
              </button>
            </div>
          </div>

          <!-- 右列：試合の流れ ＆ GM収支・MOM -->
          <div class="summary-col-right">
            <div class="summary-section-card summary-momentum-card">
              <div class="flat-section-label mono">試合の流れ</div>
              ${typeof buildSummaryMomentumHtml === 'function' ? buildSummaryMomentumHtml(md, homeTheme, awayTheme) : ''}
            </div>

            <div class="summary-section-card summary-gm-card">
              <div class="flat-section-label mono">試合収支 ＆ MOM</div>
              <div class="ui-plate-grid cols-2" style="margin: 8px 0;">
                <div class="ui-stat-plate is-gold">
                  <span class="ui-plate-label">${revenueTypeLabel}</span>
                  <span class="ui-plate-val" data-countup-money="${Math.max(0, Math.round(revenueAmount || 0))}">+${formatMoney(revenueAmount)}</span>
                </div>
                <div class="ui-stat-plate">
                  <span class="ui-plate-label">ファン増減</span>
                  <span class="ui-plate-val" style="color:${supColor};">${typeof formatGlobalFansDelta === 'function' ? formatGlobalFansDelta(playerClub, supDelta) : `${supSign}${supDelta.toLocaleString()}人`}</span>
                </div>
              </div>
              ${momPlayer ? `
                <div class="summary-mom-box">
                  <div class="mom-left">
                    ${typeof getPlayerAvatarHtml === 'function' ? getPlayerAvatarHtml(momPlayer, momClub, 'summary-mom-avatar', 40) : ''}
                    <div class="mom-info">
                      <span class="mom-tag">MAN OF THE MATCH</span>
                      <span class="mom-name">${typeof getClubEmblemSvg === 'function' && momClub ? getClubEmblemSvg(momClub, 14, 'mom-club-emblem') : ''}${momPlayer.squadNumber ? '#' + momPlayer.squadNumber + ' ' : ''}${momPlayer.name} (${momPlayer.assignedPos || momPlayer.pos})</span>
                    </div>
                  </div>
                  <span class="mom-rating-badge ${typeof getRatingTierInfo === 'function' ? getRatingTierInfo(momRating).textClass : ''}">Rating ${momRating}</span>
                </div>
              ` : ''}
            </div>
          </div>
        </div>
      </div>

      <!-- タブ2：詳細スタッツ（指定19項目フラットリスト） -->
      <div class="summary-tab-pane hidden" id="summary-tab-details">
        ${miniScoreBarHtml}
        <div class="summary-detail-stats-panel">
          ${buildDetailStatRowsHtml()}
        </div>
      </div>

      <!-- タブ3：全選手評価点一覧 -->
      <div class="summary-tab-pane hidden" id="summary-tab-ratings">
        ${miniScoreBarHtml}
        ${ratingsHtml}
      </div>
    </div>
  `;
}

function transitionToMatchSummary(isQuickResult = false) {
  if (matchLiveState.status === 'SUMMARY') return;
  matchLiveState.matchSessionSeq = (matchLiveState.matchSessionSeq || 0) + 1;
  clearMatchLiveTimers();
  if (typeof stopSimPitchPlayback === 'function') stopSimPitchPlayback();
  if (matchLiveState && matchLiveState.matchData && matchLiveState.matchData._simResult) { delete matchLiveState.matchData._simResult; }
  if (typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer && typeof Stadium3DViewer.unmount === 'function') {
    Stadium3DViewer.unmount();
  }
  matchLiveState.status = 'SUMMARY';

  if (typeof SoundEngine !== 'undefined' && SoundEngine) {
    SoundEngine.setScene('office');
    const mdSound = matchLiveState.matchData;
    const isPlayerHome = Boolean(mdSound && mdSound.homeClub && mdSound.homeClub.isPlayer);
    const isPlayerAway = Boolean(mdSound && mdSound.awayClub && mdSound.awayClub.isPlayer);
    if (mdSound && (isPlayerHome || isPlayerAway)) {
      const pGoals = isPlayerHome ? mdSound.homeScore : mdSound.awayScore;
      const oGoals = isPlayerHome ? mdSound.awayScore : mdSound.homeScore;
      const isDecidedKo = Boolean(mdSound.isKnockout && !mdSound.canDrawThisLeg);
      const isWinSound = isDecidedKo ? Boolean(mdSound.userWon) : (pGoals > oGoals);
      const isDrawSound = !isDecidedKo && (pGoals === oGoals);
      if (isQuickResult) {
        SoundEngine.playSfx('sfx_whistle_long');
      }
      const dMs = isQuickResult ? 150 : 40;
      if (isWinSound) {
        SoundEngine.playSfx('sfx_applause', { delayMs: dMs });
      } else if (isDrawSound) {
        SoundEngine.playSfx('sfx_applause', { delayMs: dMs, volumeScale: 0.6 });
      } else if (isQuickResult) {
        // defeat alert sfx removed
      }
    } else if (isQuickResult) {
      SoundEngine.playSfx('sfx_whistle_long');
    }
  }

  const phasePitch = document.getElementById('match-phase-pitch');
  const phaseSummary = document.getElementById('match-phase-summary');
  const btnSkip = document.getElementById('btn-match-skip-to-summary');
  const btnPause = document.getElementById('btn-match-toggle-pause');
  const btnMenu = document.getElementById('btn-match-open-menu');
  const btnClose = document.getElementById('btn-close-match-modal');
  const summaryBody = document.getElementById('match-summary-body');

  if (typeof setMatch3dLoadingState === 'function') setMatch3dLoadingState(false);
  if (typeof syncMatchPauseButtonUi === 'function') syncMatchPauseButtonUi(false, false);
  if (phasePitch) phasePitch.classList.add('hidden');
  if (phaseSummary) phaseSummary.classList.remove('hidden');
  if (btnSkip) btnSkip.classList.add('hidden');
  if (btnPause) btnPause.classList.add('hidden');
  if (btnMenu) btnMenu.classList.add('hidden');
  if (btnClose) btnClose.classList.add('hidden'); // ユーザー指示：マッチサマリー右上の✕ボタンをなくす
  if (!summaryBody || !matchLiveState.matchData) return;

  const md = matchLiveState.matchData;
  if (!md.highlights && Array.isArray(matchLiveState.allHighlights) && matchLiveState.allHighlights.length > 0) {
    md.highlights = matchLiveState.allHighlights.slice(0, 3);
  }

  summaryBody.innerHTML = buildMatchSummaryHtml(md);
  if (typeof animateNumberText === 'function' && typeof formatMoney === 'function') {
    summaryBody.querySelectorAll('[data-countup-money]').forEach((el) => {
      const targetVal = parseFloat(el.dataset.countupMoney);
      if (Number.isFinite(targetVal) && targetVal > 0) {
        animateNumberText(el, 0, targetVal, (v) => `+${formatMoney(Math.round(v))}`, 420);
      }
    });
  }

  bindSummarySubnavEvents(summaryBody);

  if (typeof renderAvatarCanvases === 'function') {
    renderAvatarCanvases(summaryBody);
  }

  if (md && md.isPlayerMatch && !isFastForwardingSeason && !md._snsGenerated) {
    md._snsGenerated = true;
    if (typeof generateEventSnsReactions === 'function') {
      generateEventSnsReactions('match_result', { matchData: md });
    }
  }
  if (typeof CinematicOverlay !== 'undefined' && CinematicOverlay && md && md.isPlayerMatch) {
    const isPlayerHome = Boolean(md.homeClub && md.homeClub.isPlayer);
    const myScore = isPlayerHome ? md.homeScore : md.awayScore;
    const oppScore = isPlayerHome ? md.awayScore : md.homeScore;
    const isFinalMatch = isTournamentFinalMatch(md);

    const wonFinalTrophy = isFinalMatch && ((md.isKnockout && !md.canDrawThisLeg) ? Boolean(md.userWon) : (myScore > oppScore));
    if (wonFinalTrophy) {
      const playerClubObj = isPlayerHome ? md.homeClub : md.awayClub;
      const compLabel = String(md.compTitle || '').replace(/\s*決勝戦?$/, '').trim() || '大会';
      const isEuroEct = /ECT/.test(compLabel);
      const isEuroTrophy = /ECT|EPC|ECS|欧州/.test(compLabel);
      const resolvedTrophyType = isEuroEct ? 'euro_ect' : (isEuroTrophy ? 'euro_epc' : 'cup');
      const trophyEtNote = md.isExtraTime ? ' (AET)' : '';
      const trophyPkNote = (md.pkHome != null && md.pkAway != null) ? ` (PK ${md.pkHome}-${md.pkAway})` : '';
      const trophyStadiumId = (typeof getEffectivePlanningStadiumId === 'function' ? getEffectivePlanningStadiumId(playerClubObj) : null)
        || (playerClubObj && playerClubObj.stadium && playerClubObj.stadium.id)
        || 'modern_bowl';
      CinematicOverlay.enqueue({
        type: 'trophy_championship',
        tier: 'major',
        theme: 'gold',
        stadiumId: trophyStadiumId,
        trophyType: resolvedTrophyType,
        eyebrow: `${compLabel} 優勝`,
        title: `${playerClubObj ? playerClubObj.name : ''} タイトル獲得`,
        subtitle: `${md.homeClub ? md.homeClub.name : ''} ${md.homeScore}-${md.awayScore} ${md.awayClub ? md.awayClub.name : ''}${trophyEtNote}${trophyPkNote}`,
        club: playerClubObj,
        ...(buildTrophyLiftPayload(playerClubObj)),
        confetti: true,
        sfx: 'sfx_goal_cheer',
        durationMs: 4800
      });
    } else if (
      md.isLeagueMatch
      && !md.isCupMatch
      && !md.isKnockout
      && !md.isPreseason
      && typeof gameState !== 'undefined'
      && gameState
      && gameState.leagueTitleClinchedSeason !== gameState.season
      && typeof getActivePlayerLeagueClubs === 'function'
    ) {
      const leagueClubs = getActivePlayerLeagueClubs();
      const playerClubObj = isPlayerHome ? md.homeClub : md.awayClub;
      if (playerClubObj && Array.isArray(leagueClubs) && leagueClubs.length >= 2) {
        const totalMatches = (leagueClubs.length - 1) * 2;
        const myPts = Number(playerClubObj.pts) || 0;
        const rivals = leagueClubs.filter(c => c && c.id !== playerClubObj.id);
        const clinched = rivals.length > 0 && rivals.every(c => {
          const played = Number(c.played) || 0;
          const rem = Math.max(0, totalMatches - played);
          return ((Number(c.pts) || 0) + rem * 3) < myPts;
        });
        if (clinched) {
          gameState.leagueTitleClinchedSeason = gameState.season;
          const pDiv = (typeof getPlayerDivision === 'function') ? getPlayerDivision() : 'd1';
          const leagueTrophyType = pDiv === 'd2' ? 'league_d2' : ((pDiv === 'd3' || pDiv === 'd4') ? 'league_d34' : 'league_d1');
          const divLabel = (typeof getDivisionCode === 'function') ? getDivisionCode(pDiv) : String(pDiv || 'ENG-D1').toUpperCase();
          const remMy = Math.max(0, totalMatches - (Number(playerClubObj.played) || 0));
          const subText = remMy > 0
            ? `残り${remMy}試合を残して優勝確定（勝点${myPts}）`
            : `${typeof formatSeasonSlash === 'function' ? formatSeasonSlash(gameState.season) : `${2025 + (gameState.season || 1)}/${String((2026 + (gameState.season || 1)) % 100).padStart(2, '0')}`} シーズン 第1位（勝点${myPts}）`;
          const trophyStadiumId = (typeof getEffectivePlanningStadiumId === 'function' ? getEffectivePlanningStadiumId(playerClubObj) : null)
            || (playerClubObj && playerClubObj.stadium && playerClubObj.stadium.id)
            || 'modern_bowl';
          if (typeof generateEventSnsReactions === 'function') {
            generateEventSnsReactions('trophy_championship', { club: playerClubObj, season: gameState.season, rank: 1 });
          }
          if (typeof addDailyLog === 'function') {
            addDailyLog(`${divLabel} リーグ優勝確定：${playerClubObj.name}（${subText}）`);
          }
          CinematicOverlay.enqueue({
            type: 'trophy_championship',
            tier: 'major',
            theme: 'gold',
            stadiumId: trophyStadiumId,
            trophyType: leagueTrophyType,
            eyebrow: `${divLabel} リーグ優勝確定`,
            title: `${playerClubObj.name} リーグ制覇`,
            subtitle: subText,
            club: playerClubObj,
            ...(buildTrophyLiftPayload(playerClubObj)),
            confetti: true,
            sfx: 'sfx_goal_cheer',
            durationMs: 4800
          });
        }
      }
    }
  }
}

function bindSummarySubnavEvents(container) {
  if (!container) return;
  const tabBtns = container.querySelectorAll('.summary-subnav-btn');
  const switchSummaryTab = (target) => {
    tabBtns.forEach(b => {
      const isActive = b.dataset.subnav === target;
      b.classList.toggle('active', isActive);
      b.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });
    const statsView = container.querySelector('#summary-tab-stats');
    const detailsView = container.querySelector('#summary-tab-details');
    const ratingsView = container.querySelector('#summary-tab-ratings');
    if (statsView) statsView.classList.toggle('hidden', target !== 'stats');
    if (detailsView) {
      detailsView.classList.toggle('hidden', target !== 'details');
      if (target === 'details') detailsView.scrollTop = 0;
    }
    if (ratingsView) ratingsView.classList.toggle('hidden', target !== 'ratings');
    if (target === 'ratings' && typeof renderAvatarCanvases === 'function') {
      renderAvatarCanvases(ratingsView || container);
    }
  };

  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      switchSummaryTab(btn.dataset.subnav);
    });
  });

  container.querySelectorAll('[data-jump-subnav]').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.jumpSubnav;
      if (target) switchSummaryTab(target);
    });
  });

  if (typeof renderAvatarCanvases === 'function') {
    renderAvatarCanvases(container);
  }

  const boardWrap = container.querySelector('.summary-rating-board-wrap');
  const stripEl = container.querySelector('#summary-player-match-strip');
  const regId = boardWrap ? boardWrap.dataset.stripRegistryId : null;
  const stripEntriesById = (regId && window._summaryPlayerStripRegistry && window._summaryPlayerStripRegistry[regId]) || null;

  const syncSelectedNodeHighlight = (pid) => {
    container.querySelectorAll('.summary-board-node[data-player-id], .summary-board-sub-row[data-player-id]').forEach(el => {
      el.classList.toggle('is-selected', Boolean(pid && el.dataset.playerId === pid));
    });
  };

  const closePlayerPopover = () => {
    if (!stripEl) return;
    stripEl.classList.add('hidden');
    stripEl.dataset.selectedPlayerId = '';
    syncSelectedNodeHighlight(null);
  };

  const positionPlayerPopover = (anchorEl) => {
    if (!boardWrap || !stripEl || !anchorEl) return;
    const wrapRect = boardWrap.getBoundingClientRect();
    const elRect = anchorEl.getBoundingClientRect();
    const wrapW = Math.max(240, wrapRect.width);
    const popW = Math.min(330, Math.max(220, wrapW - 12));
    stripEl.style.width = `${popW}px`;

    const anchorCenterX = (elRect.left - wrapRect.left) + (elRect.width / 2);
    const leftPx = clamp(anchorCenterX - (popW / 2), 6, Math.max(6, wrapW - popW - 6));
    const topPx = (elRect.bottom - wrapRect.top) + 6;
    const arrowX = clamp(anchorCenterX - leftPx, 18, popW - 18);

    stripEl.style.left = `${Math.round(leftPx)}px`;
    stripEl.style.top = `${Math.round(topPx)}px`;
    stripEl.style.setProperty('--spms-arrow-x', `${Math.round(arrowX)}px`);

    // 画面下端からはみ出す場合は控えめに視界内へ寄せる
    const scrollHost = container.querySelector('#summary-tab-ratings');
    if (scrollHost) {
      const hostRect = scrollHost.getBoundingClientRect();
      const popRect = stripEl.getBoundingClientRect();
      if (popRect.bottom > hostRect.bottom - 8) {
        scrollHost.scrollTop += (popRect.bottom - hostRect.bottom) + 16;
      }
    }
  };

  const bindStripActions = () => {
    if (!stripEl) return;
    const profBtn = stripEl.querySelector('[data-open-summary-profile]');
    if (profBtn) {
      profBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const targetPid = profBtn.dataset.openSummaryProfile;
        if (targetPid && typeof openPlayerProfileModal === 'function') {
          openPlayerProfileModal(targetPid);
        }
      });
    }
    const closeBtn = stripEl.querySelector('[data-close-summary-popover]');
    if (closeBtn) {
      closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        closePlayerPopover();
      });
    }
  };

  container.querySelectorAll('.summary-board-node[data-player-id], .summary-board-sub-row[data-player-id]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const pid = el.dataset.playerId;
      if (!pid) return;
      if (stripEl && stripEntriesById && stripEntriesById[pid]) {
        // 同じ選手を再タップしたら閉じる
        if (!stripEl.classList.contains('hidden') && stripEl.dataset.selectedPlayerId === pid) {
          closePlayerPopover();
          return;
        }
        stripEl.dataset.selectedPlayerId = pid;
        stripEl.innerHTML = buildSummaryPlayerMatchStripInnerHtml(stripEntriesById[pid]);
        stripEl.classList.remove('hidden');
        syncSelectedNodeHighlight(pid);
        bindStripActions();
        if (typeof renderAvatarCanvases === 'function') renderAvatarCanvases(stripEl);
        positionPlayerPopover(el);
      } else if (typeof openPlayerProfileModal === 'function') {
        openPlayerProfileModal(pid);
      }
    });
  });

  if (boardWrap && stripEl) {
    boardWrap.addEventListener('click', (e) => {
      if (stripEl.classList.contains('hidden')) return;
      if (e.target.closest('#summary-player-match-strip')) return;
      if (e.target.closest('.summary-board-node[data-player-id], .summary-board-sub-row[data-player-id]')) return;
      closePlayerPopover();
    });
  }
}

/**
 * 試合モーダルを閉じて本部画面へ戻る
 */
function closeMatchEventModal() {
  matchLiveState.matchSessionSeq = (matchLiveState.matchSessionSeq || 0) + 1;
  clearMatchLiveTimers();
  if (typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer && typeof Stadium3DViewer.unmount === 'function') {
    Stadium3DViewer.unmount();
  }
  matchLiveState.status = 'IDLE';
  gameState.isSimulating = false;
  if (typeof SoundEngine !== 'undefined' && SoundEngine) {
    SoundEngine.setScene('office');
  }
  const toastContainer = document.getElementById('toast-container');
  if (toastContainer) toastContainer.innerHTML = '';

  const modal = document.getElementById('match-event-modal');
  if (modal) modal.classList.add('hidden');

  if (typeof setBodyModalLock === 'function') {
    setBodyModalLock(false);
  } else {
    document.documentElement.classList.remove('modal-open', 'modal-locked');
    document.body.classList.remove('modal-open', 'modal-locked');
  }

  const completedMatchData = matchLiveState.matchData;
  const cb = matchLiveState.onComplete;
  matchLiveState.onComplete = null;
  if (typeof cb === 'function') {
    cb();
  } else {
    renderAll();
  }
  if (completedMatchData && typeof maybeTriggerPostMatchPressConference === 'function') {
    maybeTriggerPostMatchPressConference(completedMatchData);
  }
}

/**
 * 試合前 作戦最終確認モーダルの開閉
 */
function closeMatchPrecheckModal(preserveScene = false) {
  const modal = document.getElementById('match-precheck-modal');
  if (modal) modal.classList.add('hidden');
  if (!preserveScene && typeof SoundEngine !== 'undefined' && SoundEngine) {
    SoundEngine.setScene('office');
  }
  const hasOtherOpenOverlay = typeof isAnyBlockingOverlayOpen === 'function' ? isAnyBlockingOverlayOpen() : false;
  if (!hasOtherOpenOverlay) {
    if (typeof setBodyModalLock === 'function') {
      setBodyModalLock(false);
    } else {
      document.documentElement.classList.remove('modal-open', 'modal-locked');
      document.body.classList.remove('modal-open', 'modal-locked');
    }
  }
}

function openMatchPrecheckModal() {
  if (gameState.isGameOver || gameState.isSeasonOver || gameState.isSimulating) return;
  const currentDay = getCurrentCalendarDay();
  if (!currentDay || (!currentDay.isMatchDay && !currentDay.isCupMatchDay) || currentDay.played) return;

  const playerClub = getPlayerClub();
  if (!playerClub) return;

  // 自クラブの対戦カードを取得
  const matchInfo = getCalendarDayPlayerMatch(currentDay);
  if (!matchInfo) {
    if (currentDay.isCupMatchDay) {
      // 自クラブの試合がないカップ戦日は自動シミュレーション
      playCurrentCupMatchday(false);
      return;
    }
    return;
  }

  if (gameState.managerDelegationEnabled) {
    applyManagerPreMatchDelegation(playerClub, true);
  } else {
    ensureValidSquadAndStarters(playerClub);
  }

  const modal = document.getElementById('match-precheck-modal');
  const body = document.getElementById('precheck-modal-body');
  const weekBadge = document.getElementById('precheck-week-badge');
  if (!modal || !body) {
    playCurrentMatchday(false);
    return;
  }

  if (weekBadge) {
    weekBadge.textContent = matchInfo.title;
    const preThemeBadge = resolveMatchBroadcastTheme({
      compTitle: matchInfo.title,
      compKey: matchInfo.compKey || (currentDay && currentDay.cupCompType),
      compCode: matchInfo.compCode,
      compLabel: matchInfo.compCode,
      homeClub: matchInfo.isHome ? playerClub : matchInfo.oppClub,
      country: playerClub.country || gameState.playerCountry,
      division: playerClub.division || gameState.playerDivision
    }, currentDay);
    applyMatchdayBadgeCalendarColor(weekBadge, preThemeBadge);
  }

  const isHome = matchInfo.isHome;
  const opponentClub = matchInfo.oppClub;
  const oppName = opponentClub ? opponentClub.name : '対戦相手';
  const oppOvr = (() => {
    if (!opponentClub) return 70;
    if (Array.isArray(opponentClub.players) && opponentClub.players.length > 0) {
      const st = opponentClub.players.filter(p => p && p.isStarter && !p.isRetired && !(p.loanStatus && p.loanStatus.isLoanOut));
      const lineup = st.length >= 11 ? st.slice(0, 11) : opponentClub.players.filter(p => p && !p.isRetired).slice(0, 11);
      if (lineup.length > 0) return Math.round(lineup.reduce((s, p) => s + getPlayerOverallRating(p), 0) / lineup.length);
    }
    if (typeof getClubMatchPowerForSim === 'function') return Math.round(getClubMatchPowerForSim(opponentClub));
    return opponentClub.ovr || 72;
  })();

  const formationKey = playerClub.formation || '4-3-3';
  const formationDef = getClubFormationDef(playerClub);
  const tacticKey = normalizeTacticKey(playerClub.tactic);
  const tacticDef = TACTICS_DEFINITIONS[tacticKey] || TACTICS_DEFINITIONS.possession;

  const oppFormationKey = (opponentClub && opponentClub.formation) || '4-3-3';
  const oppTacticKey = normalizeTacticKey(opponentClub && opponentClub.tactic);
  const oppTacticDef = TACTICS_DEFINITIONS[oppTacticKey] || TACTICS_DEFINITIONS.possession;

  // 自チームスタメン情報
  const starters = playerClub.players.filter(p => p.isStarter);
  const homeAvgOvr = starters.length > 0
    ? Math.round(starters.reduce((s, p) => s + getPlayerOverallRating(p), 0) / starters.length)
    : 70;

  // 各スロットの作戦ボード同一ピッチノードHTML（FotMob風ダークピッチ統一）
  const presetCoords = (typeof CLUB_DETAIL_FORMATION_COORDS !== 'undefined' && CLUB_DETAIL_FORMATION_COORDS[formationKey])
    ? CLUB_DETAIL_FORMATION_COORDS[formationKey]
    : null;
  const captainId = playerClub.roles ? playerClub.roles.captainId : null;
  const precheckDiscCat = typeof resolveCurrentDisciplineCategory === 'function'
    ? resolveCurrentDisciplineCategory(playerClub)
    : 'league';
  let startersPitchNodesHtml = '';
  formationDef.slots.forEach((slot, idx) => {
    const p = playerClub.players.find(x => x.isStarter && x.slotIndex === slot.slotIndex);
    if (!p) return;
    const baseOvr = getPlayerOverallRating(p);
    const shortName = String(p.name || '').split(' ').slice(-1)[0] || p.name;
    const roleGroup = POS_ROLE_GROUP[slot.pos] || 'MF';
    const posCoord = (presetCoords && presetCoords[slot.slotIndex])
      ? presetCoords[slot.slotIndex]
      : (presetCoords && presetCoords[idx]
        ? presetCoords[idx]
        : { x: Math.max(12, Math.min(88, Number(slot.x) || 50)), y: Math.max(12, Math.min(89, Number(slot.y) || 50)) });

    const ftgVal = getPlayerFatigue(p);
    const ftgPct = Math.max(0, Math.min(100, ftgVal));
    const ftgColor = ftgVal >= 65 ? '#ef4444' : (ftgVal >= 35 ? '#f59e0b' : '#2ecc71');
    const ovrTierCls = typeof getOvrTierClass === 'function' ? getOvrTierClass(baseOvr) : '';
    const avatarHtml = typeof getPlayerAvatarHtml === 'function' ? getPlayerAvatarHtml(p, playerClub, 'cd-pitch-avatar', 48) : '';
    const pInjured = typeof isPlayerInjured === 'function' ? isPlayerInjured(p) : ((p.injuryDays || 0) > 0 || (p.injuryWeeks || 0) > 0);
    const cornerHtml = typeof _buildTacticalBoardLeftCornerHtml === 'function'
      ? _buildTacticalBoardLeftCornerHtml(p, precheckDiscCat)
      : (pInjured ? '<span class="tb-node-corner-badge is-inj" title="負傷離脱中">+</span>' : '');
    const capHtml = (captainId && p.id === captainId) ? `<span class="cd-node-cap is-armband is-avatar-corner" title="主将" aria-label="主将">${typeof getUiIconSvg === 'function' ? getUiIconSvg('captain-band', { size: 14 }) : 'C'}</span>` : '';
    const numHtml = p.squadNumber ? `<span class="cd-node-num mono">${p.squadNumber}</span>` : '';
    const flagHtml = typeof getPlayerFlagBadgeHtml === 'function' ? getPlayerFlagBadgeHtml(p) : '';

    startersPitchNodesHtml += `
      <div class="pitch-node club-detail-pitch-node tb-fotmob-node precheck-pitch-node pos-group-${roleGroup} ${pInjured ? 'is-injured' : ''}" data-precheck-player-id="${p.id}" role="button" tabindex="0" style="left:${posCoord.x}%; top:${posCoord.y}%; cursor:pointer;" title="${p.name} (${slot.pos})">
        <span class="cd-node-avatar-wrap">
          <span class="cd-node-avatar-circle">${avatarHtml}</span>
          ${cornerHtml}
          ${capHtml}
          <span class="cd-node-ovr mono ${ovrTierCls}">${baseOvr}</span>
          ${flagHtml}
        </span>
        <span class="cd-node-label">${numHtml}<span class="cd-node-name">${shortName}</span></span>
        <span class="precheck-node-ftg-track" aria-hidden="true">
          <span class="precheck-node-ftg-fill" style="width:${ftgPct}%;background:${ftgColor};"></span>
        </span>
      </div>
    `;
  });

  const preHomeClub = isHome ? playerClub : (opponentClub || { name: oppName });
  const preAwayClub = isHome ? (opponentClub || { name: oppName }) : playerClub;
  const preMatchKitKey = `${gameState.season || 1}_${gameState.currentDayIndex || 0}_${(preHomeClub && preHomeClub.id) || preHomeClub.name || 'H'}_${(preAwayClub && preAwayClub.id) || preAwayClub.name || 'A'}`;
  const defaultResolvedPreKits = typeof resolveMatchKits === 'function'
    ? resolveMatchKits(preHomeClub, preAwayClub)
    : { homeKitType: 'home', awayKitType: 'away', isClash: false };
  if (!window._precheckMatchKitSelection || window._precheckMatchKitSelection.matchKey !== preMatchKitKey) {
    window._precheckMatchKitSelection = {
      matchKey: preMatchKitKey,
      homeId: (preHomeClub && preHomeClub.id) || null,
      awayId: (preAwayClub && preAwayClub.id) || null,
      homeKitType: defaultResolvedPreKits.homeKitType || 'home',
      awayKitType: ['home', 'away', 'third'].includes(defaultResolvedPreKits.awayKitType) ? defaultResolvedPreKits.awayKitType : null
    };
  }
  const activeKitSel = window._precheckMatchKitSelection;
  const currentPreKits = typeof resolveMatchKits === 'function'
    ? resolveMatchKits(preHomeClub, preAwayClub, {
        homeKitType: activeKitSel.homeKitType,
        awayKitType: activeKitSel.awayKitType
      })
    : defaultResolvedPreKits;
  const preThemes = typeof resolveSummaryKitThemes === 'function'
    ? resolveSummaryKitThemes(preHomeClub, preAwayClub, currentPreKits)
    : { homeTheme: { inlineVars: '' }, awayTheme: { inlineVars: '' } };
  const myPreTheme = isHome ? preThemes.homeTheme : preThemes.awayTheme;
  const oppPreTheme = isHome ? preThemes.awayTheme : preThemes.homeTheme;
  const myKitTypeCur = isHome ? activeKitSel.homeKitType : activeKitSel.awayKitType;
  const oppKitTypeCur = isHome ? activeKitSel.awayKitType : activeKitSel.homeKitType;

  const buildPrecheckKitMiniSvg = (clubRef, kt) => {
    if (typeof buildClubUniformSvg !== 'function') return '';
    const resolvedSpec = (typeof resolveClubKit === 'function' && clubRef) ? resolveClubKit(clubRef) : null;
    const effKt = ['home', 'away', 'third'].includes(kt) ? kt : 'away';
    const ovSpec = resolvedSpec ? (resolvedSpec[effKt] || resolvedSpec.home) : null;
    return buildClubUniformSvg(clubRef, { squadNumber: 10 }, {
      kitType: effKt,
      viewSide: 'front',
      overrideKitSpec: ovSpec || undefined,
      showFullKit: true,
      width: 22,
      height: 40,
      compact: true,
      hideName: true,
      allowGkOverride: false
    });
  };
  const buildPrecheckKitBtnsHtml = (sideTag, curKt) => {
    const items = [
      { id: 'home', label: 'H' },
      { id: 'away', label: 'A' },
      { id: 'third', label: '3rd' }
    ];
    return items.map(it => {
      const act = curKt === it.id;
      return `<button type="button" class="precheck-kit-btn mono ${act ? 'is-active' : ''}" data-precheck-kit-side="${sideTag}" data-precheck-kit-type="${it.id}" aria-pressed="${act ? 'true' : 'false'}">${it.label}</button>`;
    }).join('');
  };
  const precheckKitStripHtml = `
    <div class="precheck-kit-strip" id="precheck-kit-strip">
      <div class="precheck-kit-side is-my">
        <span class="precheck-kit-mini" id="precheck-kit-mini-my">${buildPrecheckKitMiniSvg(playerClub, myKitTypeCur)}</span>
        <div class="precheck-kit-btn-group" role="group" aria-label="自チームユニフォーム">${buildPrecheckKitBtnsHtml('my', myKitTypeCur)}</div>
      </div>
      <span class="precheck-kit-center mono ${currentPreKits.isClash ? 'is-clash' : ''}" id="precheck-kit-center-label">${currentPreKits.isClash ? '色被り' : 'KIT'}</span>
      <div class="precheck-kit-side is-opp">
        <div class="precheck-kit-btn-group" role="group" aria-label="相手チームユニフォーム">${buildPrecheckKitBtnsHtml('opp', oppKitTypeCur)}</div>
        <span class="precheck-kit-mini" id="precheck-kit-mini-opp">${buildPrecheckKitMiniSvg(opponentClub || { name: oppName }, oppKitTypeCur)}</span>
      </div>
    </div>
  `;
  const myTacticShort = tacticDef.name.split('（')[0].split('(')[0];
  const oppTacticShort = oppTacticDef.name.split('（')[0].split('(')[0];
  const natEval = typeof evaluateClubNationalityRules === 'function' ? evaluateClubNationalityRules(playerClub) : null;
  const natWarnHtml = (natEval && natEval.isWarning)
    ? `<div class="nationality-rule-warning precheck-nat-warn">登録枠超過（シニア ${natEval.seniorCount}/${natEval.maxSenior}・非HG ${natEval.nonHgCount}/${natEval.maxNonHg}）: ベンチ枠 ${natEval.effectiveMaxBench}名制限</div>`
    : '';

  const activePlayers = (playerClub.players || []).filter(p => p && !p.isRetired && !(p.loanStatus && p.loanStatus.isLoanOut));
  const injuredStarters = starters.filter(p => typeof isPlayerInjured === 'function' ? isPlayerInjured(p) : ((p.injuryDays || 0) > 0 || (p.injuryWeeks || 0) > 0));
  const injuredBench = activePlayers.filter(p => !p.isStarter && p.isBench === true && (typeof isPlayerInjured === 'function' ? isPlayerInjured(p) : ((p.injuryDays || 0) > 0 || (p.injuryWeeks || 0) > 0)));
  const healthyActiveCount = activePlayers.filter(p => !(typeof isPlayerInjured === 'function' ? isPlayerInjured(p) : ((p.injuryDays || 0) > 0 || (p.injuryWeeks || 0) > 0))).length;
  const blockKickoffByInjury = injuredStarters.length > 0 && healthyActiveCount >= 11;
  const allInjuredInLineup = [...injuredStarters, ...injuredBench];
  const injuryWarnHtml = allInjuredInLineup.length > 0 ? `
    <div class="precheck-injury-warn">
      <div class="precheck-injury-warn-text">
        ${typeof buildInjuryCrossSvg === 'function' ? buildInjuryCrossSvg(12) : '+'}
        <span><strong>負傷選手が出場枠に含まれています</strong>（${allInjuredInLineup.map(p => `${p.name}:${p.injuryType || '負傷'}`).join(' / ')}）${blockKickoffByInjury ? ' — 入れ替えるまでキックオフできません' : ' — 健康な選手が11名未満のため例外進行'}</span>
      </div>
      ${healthyActiveCount >= 11 ? '<button type="button" class="btn btn-danger btn-sm mono" id="btn-precheck-auto-replace-injured">負傷者を自動入れ替え</button>' : ''}
    </div>
  ` : '';
  const suspendedInLineup = (precheckDiscCat !== 'preseason' && typeof isPlayerSuspendedForComp === 'function')
    ? activePlayers.filter(p => (p.isStarter || p.isBench === true) && isPlayerSuspendedForComp(p, precheckDiscCat))
    : [];
  const suspWarnHtml = suspendedInLineup.length > 0 ? `
    <div class="precheck-susp-warn">
      <div class="precheck-susp-warn-text">
        <span><strong>出場停止選手が出場枠に含まれています</strong>（${suspendedInLineup.map(p => p.name).join(' / ')}）</span>
      </div>
    </div>
  ` : '';

  body.innerHTML = `
    <div class="precheck-body-grid precheck-one-screen">
      <div class="precheck-top-summary">
        <div class="precheck-vs-row">
          <div class="precheck-club-box is-player" style="${myPreTheme.inlineVars || ''}">
            <div class="precheck-club-title-wrap" data-open-club-id="${playerClub.id || ''}" data-open-club-name="${playerClub.name || ''}">
              ${getClubEmblemSvg(playerClub, 22, 'precheck-emblem')}
              <span class="precheck-club-name mono">${getClubShortCode(playerClub)}</span>
              <span class="precheck-club-ovr mono"><strong class="${typeof getOvrTierClass === 'function' ? getOvrTierClass(homeAvgOvr) : ''}">${homeAvgOvr}</strong></span>
              <span class="precheck-venue-tag">${isHome ? 'H' : 'A'}</span>
            </div>
            <div class="precheck-club-form-row">
              ${typeof buildFormDotsHtml === 'function' && typeof getClubRecentFormResults === 'function' ? buildFormDotsHtml(getClubRecentFormResults(playerClub, 5), 'xs', 5) : ''}
            </div>
            <div class="precheck-club-tactic-row">
              <span class="precheck-formation-val mono">${formationKey}</span>
              <span class="precheck-tactic-name"><strong style="color:#ffffff;">${myTacticShort}</strong></span>
            </div>
          </div>
          <div class="precheck-vs-badge">VS</div>
          <div class="precheck-club-box" style="${oppPreTheme.inlineVars || ''}" data-side="opp">
            <div class="precheck-club-title-wrap" ${(opponentClub || oppName) ? `data-open-club-id="${(opponentClub && opponentClub.id) || ''}" data-open-club-name="${(opponentClub && opponentClub.name) || oppName || ''}"` : ''}>
              <span class="precheck-venue-tag">${isHome ? 'A' : 'H'}</span>
              <span class="precheck-club-ovr mono"><strong class="${typeof getOvrTierClass === 'function' ? getOvrTierClass(oppOvr) : ''}">${oppOvr}</strong></span>
              <span class="precheck-club-name mono">${getClubShortCode(opponentClub || oppName)}</span>
              ${getClubEmblemSvg(opponentClub || oppName, 22, 'precheck-emblem')}
            </div>
            <div class="precheck-club-form-row is-right">
              ${opponentClub && typeof buildFormDotsHtml === 'function' && typeof getClubRecentFormResults === 'function' ? buildFormDotsHtml(getClubRecentFormResults(opponentClub, 5), 'xs', 5) : ''}
            </div>
            <div class="precheck-club-tactic-row is-right">
              <span class="precheck-tactic-name">${oppTacticShort}</span>
              <span class="precheck-formation-val mono">${oppFormationKey}</span>
            </div>
          </div>
        </div>
        ${precheckKitStripHtml}
        ${natWarnHtml}
        ${injuryWarnHtml}
        ${suspWarnHtml}
      </div>

      <div class="precheck-pitch-stage">
        <div class="pitch-container precheck-pitch-container is-fotmob-precheck">
          <div class="cd-pitch-lines" aria-hidden="true">
            <span class="cd-pitch-halfway-line"></span>
            <span class="cd-pitch-center-circle"></span>
            <span class="cd-pitch-center-dot"></span>
            <span class="cd-pitch-pen-arc"></span>
            <span class="cd-pitch-pen-box"></span>
            <span class="cd-pitch-goal-box"></span>
          </div>
          <div class="pitch-nodes-layer precheck-nodes-layer">
            ${startersPitchNodesHtml}
          </div>
        </div>
      </div>
    </div>
  `;

  if (typeof renderAvatarCanvases === 'function') {
    renderAvatarCanvases(body);
  }

  // ユニフォーム切替（自チーム／相手チーム 双方の HOME / AWAY / 3RD）
  const kitStripEl = body.querySelector('#precheck-kit-strip');
  if (kitStripEl) {
    const refreshPrecheckKitUi = () => {
      const sel = window._precheckMatchKitSelection;
      if (!sel) return;
      const nextKits = typeof resolveMatchKits === 'function'
        ? resolveMatchKits(preHomeClub, preAwayClub, {
            homeKitType: sel.homeKitType,
            awayKitType: sel.awayKitType
          })
        : { isClash: false };
      const nextThemes = typeof resolveSummaryKitThemes === 'function'
        ? resolveSummaryKitThemes(preHomeClub, preAwayClub, nextKits)
        : null;
      const myKt = isHome ? sel.homeKitType : sel.awayKitType;
      const oppKt = isHome ? sel.awayKitType : sel.homeKitType;
      const miniMy = body.querySelector('#precheck-kit-mini-my');
      const miniOpp = body.querySelector('#precheck-kit-mini-opp');
      if (miniMy) miniMy.innerHTML = buildPrecheckKitMiniSvg(playerClub, myKt);
      if (miniOpp) miniOpp.innerHTML = buildPrecheckKitMiniSvg(opponentClub || { name: oppName }, oppKt);
      kitStripEl.querySelectorAll('[data-precheck-kit-side]').forEach(btn => {
        const s = btn.dataset.precheckKitSide;
        const kt = btn.dataset.precheckKitType;
        const isAct = (s === 'my' ? myKt : oppKt) === kt;
        btn.classList.toggle('is-active', isAct);
        btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
      });
      const centerLbl = body.querySelector('#precheck-kit-center-label');
      if (centerLbl) {
        centerLbl.textContent = nextKits.isClash ? '色被り' : 'KIT';
        centerLbl.classList.toggle('is-clash', Boolean(nextKits.isClash));
      }
      if (nextThemes) {
        const myBox = body.querySelector('.precheck-club-box.is-player');
        const oppBox = body.querySelector('.precheck-club-box[data-side="opp"]');
        const myT = isHome ? nextThemes.homeTheme : nextThemes.awayTheme;
        const oppT = isHome ? nextThemes.awayTheme : nextThemes.homeTheme;
        if (myBox && myT && myT.inlineVars) myBox.setAttribute('style', myT.inlineVars);
        if (oppBox && oppT && oppT.inlineVars) oppBox.setAttribute('style', oppT.inlineVars);
      }
    };
    kitStripEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-precheck-kit-side][data-precheck-kit-type]');
      if (!btn || !window._precheckMatchKitSelection) return;
      const side = btn.dataset.precheckKitSide;
      const kt = btn.dataset.precheckKitType;
      if (!['home', 'away', 'third'].includes(kt)) return;
      if (side === 'my') {
        if (isHome) window._precheckMatchKitSelection.homeKitType = kt;
        else window._precheckMatchKitSelection.awayKitType = kt;
      } else {
        if (isHome) window._precheckMatchKitSelection.awayKitType = kt;
        else window._precheckMatchKitSelection.homeKitType = kt;
      }
      refreshPrecheckKitUi();
    });
  }

  // ピッチ上の選手ノードタップで選手詳細プロフィールを開く
  body.querySelectorAll('.precheck-pitch-node[data-precheck-player-id]').forEach(nodeEl => {
    const openProf = (e) => {
      e.stopPropagation();
      const pid = nodeEl.dataset.precheckPlayerId;
      if (pid && typeof openPlayerProfileModal === 'function') {
        openPlayerProfileModal(pid);
      }
    };
    nodeEl.addEventListener('click', openProf);
    nodeEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openProf(e);
      }
    });
  });

  // イベントバインド
  if (modal) {
    modal.onclick = (e) => {
      if (e.target === modal) closeMatchPrecheckModal(false);
    };
  }
  const btnClose = document.getElementById('btn-close-precheck-modal');
  if (btnClose) {
    btnClose.onclick = () => closeMatchPrecheckModal(false);
  }
  const btnGotoRoster = document.getElementById('btn-precheck-goto-roster');
  if (btnGotoRoster) {
    btnGotoRoster.onclick = () => {
      closeMatchPrecheckModal(false);
      switchTab('roster');
    };
  }
  const btnAutoReplaceInj = document.getElementById('btn-precheck-auto-replace-injured');
  if (btnAutoReplaceInj) {
    btnAutoReplaceInj.onclick = () => {
      if (typeof autoReplaceInjuredSquadMembers === 'function') {
        autoReplaceInjuredSquadMembers(playerClub);
      }
      if (typeof renderAll === 'function') renderAll();
      if (typeof showToast === 'function') showToast('負傷選手を健康な選手へ自動入れ替えしました。', 'success');
      openMatchPrecheckModal();
    };
  }
  const btnQuickResult = document.getElementById('btn-precheck-quick-result');
  if (btnQuickResult) {
    btnQuickResult.disabled = blockKickoffByInjury;
    btnQuickResult.title = blockKickoffByInjury ? '負傷中の先発選手を入れ替えてください' : '';
    btnQuickResult.onclick = () => {
      if (blockKickoffByInjury) {
        if (typeof showToast === 'function') showToast('負傷中の先発選手がいるため試合を開始できません。', 'warning');
        return;
      }
      playQuickMatchResult();
    };
  }
  const btnStartMatch = document.getElementById('btn-precheck-start-match');
  if (btnStartMatch) {
    btnStartMatch.disabled = blockKickoffByInjury;
    btnStartMatch.title = blockKickoffByInjury ? '負傷中の先発選手を入れ替えてください' : '';
    btnStartMatch.onclick = () => {
      if (blockKickoffByInjury) {
        if (typeof showToast === 'function') showToast('負傷中の先発選手がいるためキックオフできません。', 'warning');
        return;
      }
      const isPreseasonDay = Boolean(currentDay && (currentDay.cupCompType === 'preseasonCup' || currentDay.preseasonRound));
      if (!isPreseasonDay && typeof blockIfPreseasonCommercialOrSponsorRequired === 'function' && blockIfPreseasonCommercialOrSponsorRequired({ forceCheck: true })) {
        return;
      }
      setTimeout(() => {
        closeMatchPrecheckModal(true);
        playCurrentMatchday(false, false);
      }, 25);
    };
  }

  modal.classList.remove('hidden');
  if (typeof setBodyModalLock === 'function') {
    setBodyModalLock(true);
  } else {
    document.documentElement.classList.add('modal-open');
    document.body.classList.add('modal-open');
  }
  if (typeof SoundEngine !== 'undefined' && SoundEngine) {
    SoundEngine.setScene('prematch');
  }
}

/**
 * ダービー・大一番試合のキックオフ前フルスクリーン演出を共通処理として再生する
 */
function playBigMatchKickoffCinematicIfNeeded(matchData, homeClub, awayClub, onDone) {
  if (typeof onDone === 'function') onDone();
}

/**
 * 試合モーダル（Phase 1: サッカーコート試合経過 ➔ Phase 2: マッチサマリー）を開く
 */
function openMatchEventModal(matchData, homeScorers, awayScorers, onComplete, options = {}) {
  if (gameState.hasStartedOnce && typeof saveGameToStorage === 'function') {
    saveGameToStorage(false);
  }
  clearMatchLiveTimers();
  matchLiveState.matchSessionSeq = (matchLiveState.matchSessionSeq || 0) + 1;
  const sessionSeq = matchLiveState.matchSessionSeq;
  gameState.isSimulating = true;

  if (typeof setBodyModalLock === 'function') {
    setBodyModalLock(true);
  } else {
    document.documentElement.classList.add('modal-open');
    document.body.classList.add('modal-open');
  }

  matchLiveState.minute = 0;
  matchLiveState.status = 'FIRST_HALF';
  matchLiveState.speed = 2;
  matchLiveState.matchData = matchData;
  matchLiveState.homeScorers = homeScorers || [];
  matchLiveState.awayScorers = awayScorers || [];
  matchLiveState.liveHomeScore = 0;
  matchLiveState.liveAwayScore = 0;
  matchLiveState.liveHomeShots = 0;
  matchLiveState.liveAwayShots = 0;
  matchLiveState.liveHomeOnTarget = 0;
  matchLiveState.liveAwayOnTarget = 0;
  matchLiveState.etMomentumExpanded = false;
  matchLiveState.pkCursor = 0;
  matchLiveState.pkLiveHome = 0;
  matchLiveState.pkLiveAway = 0;
  matchLiveState.onComplete = onComplete;

  // 作戦最終確認で選択されたユニフォームをこの試合へ確定適用
  const preSel = window._precheckMatchKitSelection;
  if (preSel && matchData && matchData.homeClub && matchData.awayClub) {
    const hMatch = !preSel.homeId || preSel.homeId === matchData.homeClub.id;
    const aMatch = !preSel.awayId || preSel.awayId === matchData.awayClub.id;
    if (hMatch && aMatch) {
      matchData.selectedKitTypes = {
        homeKitType: preSel.homeKitType || 'home',
        awayKitType: preSel.awayKitType || null
      };
    }
    window._precheckMatchKitSelection = null;
  }
  matchLiveState.matchKits = (typeof resolveMatchKits === 'function' && matchData && matchData.homeClub && matchData.awayClub)
    ? resolveMatchKits(matchData.homeClub, matchData.awayClub, matchData.selectedKitTypes || null)
    : null;

  const { byMinute, highlights } = buildLiveMatchTimeline(matchData, matchLiveState.homeScorers, matchLiveState.awayScorers);
  matchLiveState.timelineByMinute = byMinute;
  matchLiveState.allHighlights = highlights;
  matchLiveState.highlightMinuteSet = selectHighlightMinutesForMatch(byMinute);
  matchLiveState.momentumBuckets = buildMatchMomentumBuckets(matchData, byMinute);
  matchLiveState.momentumGoals = collectMomentumGoalEvents(matchData, byMinute);
  matchLiveState.momentumReds = collectMomentumRedEvents(matchData, byMinute);
  matchData.momentumBuckets = matchLiveState.momentumBuckets;
  matchData.momentumGoals = matchLiveState.momentumGoals;
  matchData.momentumReds = matchLiveState.momentumReds;
  initMatchMomentumBar(matchData);
  const htDetailsReset = document.getElementById('halftime-details');
  if (htDetailsReset) htDetailsReset.innerHTML = '';

  const modal = document.getElementById('match-event-modal');
  const phasePitch = document.getElementById('match-phase-pitch');
  const phaseSummary = document.getElementById('match-phase-summary');
  const btnSkip = document.getElementById('btn-match-skip-to-summary');
  const btnClose = document.getElementById('btn-close-match-modal');
  const btnSummaryFooter = document.getElementById('btn-match-to-summary-footer');
  const htOverlay = document.getElementById('match-halftime-overlay');
  const popupEl = document.getElementById('match-pitch-event-popup');

  if (!modal) {
    gameState.isSimulating = false;
    if (onComplete) onComplete();
    return;
  }

  // ヘッダー情報設定
  const { homeClub, awayClub, week } = matchData;
  const weekBadge = document.getElementById('match-modal-week-badge');
  const venueEl = document.getElementById('match-modal-venue');
  const attEl = document.getElementById('match-modal-attendance');
  const commAtt = matchData && matchData.commercialBreakdown && typeof matchData.commercialBreakdown.totalAttendance === 'number'
    ? matchData.commercialBreakdown.totalAttendance
    : null;
  const homeSupporters = (homeClub && typeof homeClub.supporters === 'number' && Number.isFinite(homeClub.supporters)) ? homeClub.supporters : 28000;
  const attendance = commAtt !== null && Number.isFinite(commAtt)
    ? Math.max(0, Math.round(commAtt))
    : Math.min(60000, Math.round(homeSupporters * 0.95 + randInt(120, 850)));

  const broadcastTheme = resolveMatchBroadcastTheme(matchData);
  if (weekBadge) {
    weekBadge.textContent = matchData.compTitle || `第${week}節 公式戦`;
    applyMatchdayBadgeCalendarColor(weekBadge, broadcastTheme);
  }
  if (venueEl) venueEl.textContent = `${homeClub.name}・スタジアム`;
  if (attEl) attEl.textContent = `観客 ${attendance.toLocaleString()}人`;

  // スコアボード初期化（大会別ブロードキャスト・スコアバグ）
  const scoreboardEl = document.getElementById('match-live-scoreboard');
  const compTagEl = document.getElementById('match-sb-comp-tag');
  const dividerEl = document.getElementById('match-live-score-divider');
  if (scoreboardEl) {
    scoreboardEl.setAttribute('data-broadcast-layout', broadcastTheme.layout);
    scoreboardEl.setAttribute('data-broadcast-tier', broadcastTheme.tier || '');
    scoreboardEl.style.setProperty('--sb-comp-bg', broadcastTheme.compBg);
    scoreboardEl.style.setProperty('--sb-comp-accent', broadcastTheme.compAccent);
    scoreboardEl.style.setProperty('--sb-comp-text', broadcastTheme.compText);
  }
  if (compTagEl) {
    compTagEl.textContent = broadcastTheme.compCode || '';
  }
  if (dividerEl) {
    dividerEl.textContent = broadcastTheme.scoreDivider || '-';
  }

  const homeBox = document.getElementById('match-live-home-box');
  const awayBox = document.getElementById('match-live-away-box');
  const homeName = document.getElementById('match-live-home-name');
  const awayName = document.getElementById('match-live-away-name');
  const homeSub = document.getElementById('match-live-home-sub');
  const awaySub = document.getElementById('match-live-away-sub');
  const shEl = document.getElementById('match-live-score-home');
  const saEl = document.getElementById('match-live-score-away');
  const clockEl = document.getElementById('match-live-clock');

  const hTac = (TACTICS_DEFINITIONS[normalizeTacticKey(homeClub.tactic)] || TACTICS_DEFINITIONS.possession).badge;
  const aTac = (TACTICS_DEFINITIONS[normalizeTacticKey(awayClub.tactic)] || TACTICS_DEFINITIONS.possession).badge;

  if (homeBox) {
    homeBox.classList.toggle('is-player', Boolean(homeClub.isPlayer));
    homeBox.classList.toggle('is-opponent', !homeClub.isPlayer);
  }
  if (awayBox) {
    awayBox.classList.toggle('is-player', Boolean(awayClub.isPlayer));
    awayBox.classList.toggle('is-opponent', !awayClub.isPlayer);
  }
  // 現実の中継と同様に自チーム専用ラベルは付けず、ホーム／アウェイを対等表示
  if (homeName) {
    homeName.innerHTML = `${getClubEmblemSvg(homeClub, 15, 'match-live-emblem')}<span class="match-live-team-name-text mono">${getClubShortCode(homeClub)}</span>`;
  }
  if (awayName) {
    awayName.innerHTML = `<span class="match-live-team-name-text mono">${getClubShortCode(awayClub)}</span>${getClubEmblemSvg(awayClub, 15, 'match-live-emblem')}`;
  }
  if (homeSub) homeSub.textContent = `${homeClub.formation || '4-3-3'} / ${hTac}`;
  if (awaySub) awaySub.textContent = `${awayClub.formation || '4-3-3'} / ${aTac}`;
  if (shEl) shEl.textContent = '0';
  if (saEl) saEl.textContent = '0';
  if (clockEl) clockEl.textContent = "00'";

  // 表示状態リセット
  if (phasePitch) phasePitch.classList.remove('hidden');
  if (phaseSummary) phaseSummary.classList.add('hidden');
  if (btnSkip) btnSkip.classList.remove('hidden');
  const btnMenuShow = document.getElementById('btn-match-open-menu');
  if (btnMenuShow) btnMenuShow.classList.remove('hidden');
  if (btnClose) btnClose.classList.add('hidden');
  if (btnSummaryFooter) btnSummaryFooter.classList.add('hidden');
  if (htOverlay) htOverlay.classList.add('hidden');
  if (popupEl) popupEl.classList.add('hidden');
  const pkStageEl = document.getElementById('match-pk-stage');
  if (pkStageEl) { pkStageEl.classList.add('hidden'); pkStageEl.classList.remove('is-3d-hud'); pkStageEl.innerHTML = ''; }
  const miniBannerResetEl = document.getElementById('match-pitch-mini-banner');
  if (miniBannerResetEl) { miniBannerResetEl.classList.add('hidden'); miniBannerResetEl.innerHTML = ''; }
  const pitchResetEl = document.getElementById('match-2d-pitch');
  if (pitchResetEl) pitchResetEl.classList.remove('is-pk-active');
  setMatch3dLoadingState(false, pitchResetEl);

  // 試合前3Dロード画面の対戦カード情報を反映
  const loadCompEl = document.getElementById('match-load-comp');
  const loadHomeEmbEl = document.getElementById('match-load-home-emblem');
  const loadAwayEmbEl = document.getElementById('match-load-away-emblem');
  const loadHomeNameEl = document.getElementById('match-load-home-name');
  const loadAwayNameEl = document.getElementById('match-load-away-name');
  const loadHomeSubEl = document.getElementById('match-load-home-sub');
  const loadAwaySubEl = document.getElementById('match-load-away-sub');
  const loadVenueEl = document.getElementById('match-load-venue');
  if (loadCompEl) loadCompEl.textContent = (weekBadge && weekBadge.textContent) || matchData.compTitle || `第${week}節 公式戦`;
  if (loadHomeEmbEl) loadHomeEmbEl.innerHTML = typeof getClubEmblemSvg === 'function' ? getClubEmblemSvg(homeClub, 56, 'match-load-emblem') : '';
  if (loadAwayEmbEl) loadAwayEmbEl.innerHTML = typeof getClubEmblemSvg === 'function' ? getClubEmblemSvg(awayClub, 56, 'match-load-emblem') : '';
  if (loadHomeNameEl) loadHomeNameEl.textContent = homeClub.name || 'HOME';
  if (loadAwayNameEl) loadAwayNameEl.textContent = awayClub.name || 'AWAY';
  if (loadHomeSubEl) loadHomeSubEl.textContent = homeClub.formation || '4-3-3';
  if (loadAwaySubEl) loadAwaySubEl.textContent = awayClub.formation || '4-3-3';
  if (loadVenueEl) {
    const vText = (venueEl && venueEl.textContent) ? venueEl.textContent : `${homeClub.name}・スタジアム`;
    const aText = (attEl && attEl.textContent) ? attEl.textContent : `観客 ${attendance.toLocaleString()}人`;
    loadVenueEl.textContent = `${vText} · ${aText}`;
  }
  if (typeof updateMatchLiveScoreboardBanner === 'function') updateMatchLiveScoreboardBanner();

  const feedEl = document.getElementById('match-live-commentary-feed');
  if (feedEl) feedEl.innerHTML = '';

  // 2Dコート上の選手ピン・ボール初期配置（3Dマウントは試合前シネマティック完了後に実行して競合を防止）
  setupMatch2DPitchTokens(homeClub, awayClub);
  const canStart3d = typeof Stadium3DViewer !== 'undefined'
    && Stadium3DViewer
    && typeof Stadium3DViewer.mount === 'function'
    && (typeof Stadium3DViewer.is3dEnabledBySettings !== 'function' || Stadium3DViewer.is3dEnabledBySettings());
  if (canStart3d && pitchResetEl && !(options && options.quickSummary)) {
    setMatch3dLoadingState(true, pitchResetEl);
  }
  appendLiveCommentary(`00'`, `前半キックオフ！ ${homeClub.name} vs ${awayClub.name}`, 'ev-period');

  // イベントバインド（初回のみ）
  if (!matchLiveState.eventsBound) {
    matchLiveState.eventsBound = true;

    if (btnSkip) {
      btnSkip.addEventListener('click', () => {
        transitionToMatchSummary();
      });
    }
    const btnPauseInit = document.getElementById('btn-match-toggle-pause');
    if (btnPauseInit) {
      btnPauseInit.addEventListener('click', () => {
        if (typeof toggleSimPitchPause === 'function') toggleSimPitchPause();
      });
    }
    const btnMenuInit = document.getElementById('btn-match-open-menu');
    if (btnMenuInit) {
      btnMenuInit.addEventListener('click', () => {
        if (typeof openSettingsModal === 'function') openSettingsModal();
      });
    }
    const btnResume = document.getElementById('btn-match-resume-second-half');
    if (btnResume) {
      btnResume.addEventListener('click', () => {
        resumeSecondHalfMatch();
      });
    }
    if (btnSummaryFooter) {
      btnSummaryFooter.addEventListener('click', () => {
        transitionToMatchSummary();
      });
    }
    const btnSummaryOk = document.getElementById('btn-match-summary-ok');
    if (btnSummaryOk) {
      btnSummaryOk.addEventListener('click', () => {
        closeMatchEventModal();
      });
    }
    if (btnClose) {
      btnClose.addEventListener('click', () => {
        closeMatchEventModal();
      });
    }
    const introHudEl = document.getElementById('match-prematch-cinematic-hud');
    if (introHudEl) {
      let lastTapTs = 0;
      introHudEl.addEventListener('click', (ev) => {
        if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
        const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        if (now - lastTapTs < 120) return;
        lastTapTs = now;
        if (typeof matchLiveState.prematchIntroAdvanceFn === 'function') {
          matchLiveState.prematchIntroAdvanceFn();
        }
      });
    }
  }

  modal.classList.remove('hidden');
  if (options && options.quickSummary) {
    playBigMatchKickoffCinematicIfNeeded(matchData, homeClub, awayClub, () => {
      transitionToMatchSummary(true);
    });
  } else {
    const startLiveTimerAndAudio = () => {
      let hasKickedOff = false;
      const syncMatchStadiumAcoustics = () => {
        if (typeof SoundEngine === 'undefined' || !SoundEngine || typeof SoundEngine.setStadiumAcoustics !== 'function') return;
        const stInfo = (homeClub && typeof getClubStadiumInfo === 'function') ? getClubStadiumInfo(homeClub) : null;
        const cap = Math.max(1500, Number((stInfo && stInfo.capacity) || 32000));
        const rawAtt = Number((matchData && (matchData.attendance || matchData.matchAttendance)) || 0);
        const attRatio = rawAtt > 0 ? clamp(rawAtt / cap, 0.22, 1.0) : 0.86;
        const spKind = matchData && matchData.specialContext && matchData.specialContext.kind ? String(matchData.specialContext.kind) : '';
        const isBig = Boolean(
          (matchData && (matchData.isDerby || matchData.isBigMatch || matchData.isPlayoff))
          || spKind === 'derby' || spKind === 'top_clash' || spKind === 'title_decider'
        );
        SoundEngine.setStadiumAcoustics({
          capacity: cap,
          attendanceRatio: attRatio,
          isBigMatch: isBig,
          isHomePlayer: Boolean(homeClub && homeClub.isPlayer)
        });
      };

      const beginMatchNow = (audioAlreadyInMatch = false) => {
        if (hasKickedOff) return;
        if (matchLiveState.matchSessionSeq !== sessionSeq) return;
        if (matchLiveState.status !== 'FIRST_HALF') return;
        hasKickedOff = true;
        if (typeof SoundEngine !== 'undefined' && SoundEngine) {
          syncMatchStadiumAcoustics();
          if (!audioAlreadyInMatch) {
            SoundEngine.setScene('match');
          }
          if (typeof SoundEngine.setCrowdExcitement === 'function') {
            SoundEngine.setCrowdExcitement(0.14);
          }
          SoundEngine.playSfx('sfx_whistle_short', { delayMs: 20 });
        }
        if (typeof playSimPitchMatchOn3d === 'function' && typeof SimPitchEngine !== 'undefined' && SimPitchEngine) {
          playSimPitchMatchOn3d({
            minutes: 90,
            speed: 1.25,
            skipSpeed: 12.0,
            highlightMode: true,
            simResult: (matchData && matchData._simResult) ? matchData._simResult : null
          });
        } else {
          startMatchLiveTimer();
        }
      };

      const startPrematchIntroThenKickoff = (mountedOk) => {
        if (matchLiveState.matchSessionSeq !== sessionSeq) return;
        if (matchLiveState.status !== 'FIRST_HALF') return;

        // 試合前演出開始時点でスタジアム環境音（歓声）を途切れず接続
        if (typeof SoundEngine !== 'undefined' && SoundEngine) {
          syncMatchStadiumAcoustics();
          SoundEngine.setScene('match');
        }

        const canRunIntro = Boolean(
          mountedOk
          && typeof Stadium3DViewer !== 'undefined'
          && Stadium3DViewer
          && typeof Stadium3DViewer.startMatchPrematchIntro === 'function'
        );
        if (!canRunIntro) {
          beginMatchNow(true);
          return;
        }

        const introToken = (matchLiveState.prematchIntroToken || 0) + 1;
        matchLiveState.prematchIntroToken = introToken;
        matchLiveState.prematchIntroActive = true;

        if (typeof SoundEngine !== 'undefined' && SoundEngine) {
          if (typeof SoundEngine.setCrowdExcitement === 'function') {
            SoundEngine.setCrowdExcitement(0.32);
          }
          SoundEngine.playSfx('sfx_applause', { volumeScale: 0.42, delayMs: 180 });
        }

        const focus = resolveMatchIntroFocusTarget(matchData);
        const stadiumInfo = (homeClub && typeof getClubStadiumInfo === 'function')
          ? getClubStadiumInfo(homeClub)
          : null;
        const kitsObj = matchLiveState.matchKits || {};
        const introHudApplyEl = document.getElementById('match-prematch-cinematic-hud');
        if (introHudApplyEl && broadcastTheme) {
          introHudApplyEl.setAttribute('data-broadcast-layout', broadcastTheme.layout || 'eng');
          introHudApplyEl.setAttribute('data-broadcast-tier', broadcastTheme.tier || '');
          introHudApplyEl.style.setProperty('--sb-comp-bg', broadcastTheme.compBg || '#058fbd');
          introHudApplyEl.style.setProperty('--sb-comp-accent', broadcastTheme.compAccent || '#52d4ff');
          introHudApplyEl.style.setProperty('--sb-comp-text', broadcastTheme.compText || '#ffffff');
        }
        const homeLineupHtml = buildPrematchLineupBoardHtml(
          homeClub,
          matchLiveState.homeBaseTokens,
          kitsObj.home,
          kitsObj.homeGk,
          broadcastTheme,
          'home'
        );
        const awayLineupHtml = buildPrematchLineupBoardHtml(
          awayClub,
          matchLiveState.awayBaseTokens,
          kitsObj.away,
          kitsObj.awayGk,
          broadcastTheme,
          'away'
        );
        const captionMeta = {
          venueText: (stadiumInfo && stadiumInfo.name) || (venueEl && venueEl.textContent) || `${homeClub.name}・スタジアム`,
          compText: (weekBadge && weekBadge.textContent) || matchData.compTitle || `第${week}節 公式戦`,
          attendanceText: `観客 ${attendance.toLocaleString()}人`,
          homeName: homeClub.name || 'HOME',
          awayName: awayClub.name || 'AWAY',
          homeFormation: homeClub.formation || '4-3-3',
          awayFormation: awayClub.formation || '4-3-3',
          broadcastTheme,
          homeLineupHtml,
          awayLineupHtml,
          focus
        };

        const INTRO_CUT_ENDS_MS = [2200, 7400, 12600, 17800, 18800];
        const INTRO_DURATION_MS = INTRO_CUT_ENDS_MS[INTRO_CUT_ENDS_MS.length - 1];
        const armIntroFallback = (ms) => {
          if (matchLiveState.prematchIntroFallbackId) {
            clearTimeout(matchLiveState.prematchIntroFallbackId);
          }
          matchLiveState.prematchIntroFallbackId = setTimeout(() => {
            finishIntroAndKickoff(true);
          }, Math.max(2500, ms));
        };
        const finishIntroAndKickoff = (skippedByUser = false) => {
          if (matchLiveState.prematchIntroToken !== introToken) return;
          matchLiveState.prematchIntroToken = introToken + 1;
          matchLiveState.prematchIntroActive = false;
          matchLiveState.prematchIntroAdvanceFn = null;
          matchLiveState.prematchIntroFinishFn = null;
          if (matchLiveState.prematchIntroFallbackId) {
            clearTimeout(matchLiveState.prematchIntroFallbackId);
            matchLiveState.prematchIntroFallbackId = null;
          }
          if (skippedByUser && typeof Stadium3DViewer.skipMatchPrematchIntro === 'function') {
            Stadium3DViewer.skipMatchPrematchIntro({ silent: true });
          }
          setMatchPrematchIntroUiState(false);
          beginMatchNow(true);
        };
        matchLiveState.prematchIntroFinishFn = finishIntroAndKickoff;
        matchLiveState.prematchIntroAdvanceFn = () => {
          if (matchLiveState.prematchIntroToken !== introToken) return;
          if (typeof Stadium3DViewer.advanceMatchPrematchIntroCut === 'function') {
            const res = Stadium3DViewer.advanceMatchPrematchIntroCut();
            if (res && res.finished) {
              finishIntroAndKickoff(false);
            } else {
              const idx = res && typeof res.cutIndex === 'number' ? res.cutIndex : 0;
              const remMs = Math.max(2500, INTRO_DURATION_MS - (idx > 0 ? INTRO_CUT_ENDS_MS[idx - 1] : 0) + 2400);
              armIntroFallback(remMs);
            }
          } else {
            finishIntroAndKickoff(true);
          }
        };

        setMatchPrematchIntroUiState(true);
        updateMatchPrematchIntroCutUi(0, captionMeta);
        const progressBarEl = document.getElementById('match-intro-progress-bar');

        const started = Stadium3DViewer.startMatchPrematchIntro({
          focusSide: focus.focusSide,
          focusIndex: focus.focusIndex,
          cutEnds: INTRO_CUT_ENDS_MS,
          durationMs: INTRO_DURATION_MS,
          onCutChange: (cutIdx) => {
            if (matchLiveState.prematchIntroToken !== introToken) return;
            updateMatchPrematchIntroCutUi(cutIdx, captionMeta);
          },
          onProgress: (p) => {
            if (matchLiveState.prematchIntroToken !== introToken) return;
            if (progressBarEl) {
              progressBarEl.style.transform = `scaleX(${Math.max(0, Math.min(1, p)).toFixed(4)})`;
            }
          },
          onComplete: () => {
            finishIntroAndKickoff(false);
          }
        });

        if (!started) {
          finishIntroAndKickoff(true);
          return;
        }

        // タブ非表示等でもハングしない安全フォールバック
        armIntroFallback(INTRO_DURATION_MS + 2400);
      };

      // 3Dスタジアムを確実にマウントしてから試合前シネマティック→キックオフへシームレス接続
      const readyPromise = syncMatchPitchViewMode({ prematchIntro: true });
      if (readyPromise && typeof readyPromise.then === 'function') {
        readyPromise.then(startPrematchIntroThenKickoff);
      } else {
        startPrematchIntroThenKickoff(false);
      }
    };
    playBigMatchKickoffCinematicIfNeeded(matchData, homeClub, awayClub, startLiveTimerAndAudio);
  }
}

/**
 * SimPitchEngine 座標履歴の3Dシームレス再生（プロトタイプ連携）
 */
let _simPitchRafId = null;
let _simPitchWasTimerRunning = false;
let _simPitchHalftimeResumeFn = null;
let _simPitchUserPaused = false;
let _simPitchPauseToggleFn = null;

function syncMatchPauseButtonUi(paused, visible = true) {
  if (typeof document === 'undefined') return;
  const btn = document.getElementById('btn-match-toggle-pause');
  const iconEl = document.getElementById('match-pause-icon');
  const labelEl = document.getElementById('match-pause-label');
  const clockEl = document.getElementById('match-live-clock');
  if (btn) {
    btn.classList.toggle('hidden', !visible);
    btn.classList.toggle('is-paused', Boolean(paused));
    btn.setAttribute('aria-pressed', paused ? 'true' : 'false');
    btn.disabled = !visible;
  }
  if (iconEl) {
    iconEl.innerHTML = paused
      ? '<svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor"><polygon points="4,2.5 13,8 4,13.5"/></svg>'
      : '<svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor"><rect x="3" y="2.5" width="3.5" height="11" rx="0.8"/><rect x="9.5" y="2.5" width="3.5" height="11" rx="0.8"/></svg>';
  }
  if (labelEl) labelEl.textContent = paused ? '再開' : '停止';
  if (clockEl) clockEl.classList.toggle('is-paused', Boolean(paused && visible));
}

function isSimPitchPlaybackPaused() {
  return Boolean(_simPitchUserPaused);
}

function setSimPitchPlaybackPaused(wantPaused) {
  if (typeof _simPitchPauseToggleFn !== 'function') return false;
  const target = Boolean(wantPaused);
  if (Boolean(_simPitchUserPaused) === target) return false;
  _simPitchPauseToggleFn();
  return Boolean(_simPitchUserPaused) === target;
}

function toggleSimPitchPause() {
  if (typeof _simPitchPauseToggleFn === 'function') {
    return _simPitchPauseToggleFn();
  }
  return false;
}

function stopSimPitchPlayback(opts = null) {
  if (_simPitchRafId) {
    cancelAnimationFrame(_simPitchRafId);
    _simPitchRafId = null;
  }
  const keepFtPose = Boolean(opts && opts.preserveFullTimePose);
  if (keepFtPose && typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer && typeof Stadium3DViewer.enterMatchFullTimeHold === 'function') {
    Stadium3DViewer.enterMatchFullTimeHold((opts && opts.winnerSide) || 'draw');
  } else if (typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer && typeof Stadium3DViewer.clearMatchScriptMode === 'function') {
    Stadium3DViewer.clearMatchScriptMode('ambient');
  }
  // ジャンプピル・フェード状態を確実にリセット
  if (typeof document !== 'undefined') {
    const pill = document.getElementById('sim-jump-pill');
    if (pill) pill.style.opacity = '0';
    const wrap = document.getElementById('match-pitch-3d-wrap') || document.getElementById('match-pitch-stage');
    if (wrap) wrap.style.opacity = '1';
  }
  // SIM再生終了・停止時に旧エンジンのタイマーを自動再開しない（スコア・時計の上書き防止）
  if (typeof SoundEngine !== 'undefined' && SoundEngine && typeof SoundEngine.setCrowdExcitement === 'function') {
    SoundEngine.setCrowdExcitement(0);
  }
  _simPitchWasTimerRunning = false;
  _simPitchHalftimeResumeFn = null;
  _simPitchUserPaused = false;
  _simPitchPauseToggleFn = null;
  syncMatchPauseButtonUi(false, false);
}

function playSimPitchMatchOn3d(options = {}) {
  if (typeof SimPitchEngine === 'undefined' || !SimPitchEngine || typeof SimPitchEngine.simulateMatch !== 'function') {
    console.warn('SimPitchEngine is not loaded.');
    return null;
  }
  const canUse3dApply = typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer && typeof Stadium3DViewer.applyMatchScriptFrame === 'function';
  stopSimPitchPlayback();

  // 従来の試合タイマー・ハイライト再生と競合しないよう一時停止
  if (typeof matchLiveState !== 'undefined' && matchLiveState) {
    if (matchLiveState.timerId) {
      clearInterval(matchLiveState.timerId);
      matchLiveState.timerId = null;
      _simPitchWasTimerRunning = true;
    }
    if (typeof stopHighlightScriptPlayer === 'function') {
      stopHighlightScriptPlayer();
    }
  }

  const buildAppearanceMeta = (tokens, clubObj) => {
    const capId = (clubObj && clubObj.roles && clubObj.roles.captainId) ? clubObj.roles.captainId : null;
    const list = (tokens || []).map((t, idx) => {
      const p = t && t.player;
      const rawName = p && p.name ? String(p.name).trim() : '';
      const shortName = rawName.includes('・') ? rawName.split('・').pop() : (rawName.includes(' ') ? rawName.split(' ').pop() : rawName);
      const app = (typeof resolvePlayer3dAppearance === 'function') ? resolvePlayer3dAppearance(p) : { skinColor: '#d29462', hairColor: '#1a1a1a', isBald: false };
      return {
        number: p ? (p.squadNumber || idx + 1) : (idx + 1),
        name: shortName || `P${idx + 1}`,
        isCaptain: Boolean(capId && p && p.id === capId),
        skinColor: app.skinColor,
        hairColor: app.hairColor,
        hairStyle: app.hairStyle,
        facialHair: app.facialHair,
        accessories: app.accessories,
        browStyle: app.browStyle,
        bootColor: app.bootColor,
        sleeveStyle: app.sleeveStyle,
        innerShorts: Boolean(app.innerShorts),
        wristTape: app.wristTape,
        wristTapeColor: app.wristTapeColor,
        headband: Boolean(app.headband),
        headbandColor: app.headbandColor,
        heightScale: app.heightScale,
        isBald: Boolean(app.isBald),
        preferredFoot: (p && p.preferredFoot) ? p.preferredFoot : 'Right'
      };
    });
    if (list.length > 1 && !list.some(item => item.isCaptain)) {
      list[1].isCaptain = true;
    }
    return list;
  };

  const mdTac = (typeof matchLiveState !== 'undefined' && matchLiveState && matchLiveState.matchData) ? matchLiveState.matchData : null;
  const hFallbackTac = (mdTac && (mdTac.homeTactic || (mdTac.homeClub && mdTac.homeClub.tactic))) || 'possession';
  const aFallbackTac = (mdTac && (mdTac.awayTactic || (mdTac.awayClub && mdTac.awayClub.tactic))) || 'possession';
  const homeTeam = options.homeTeam || { ovr: 75, tactic: hFallbackTac };
  const awayTeam = options.awayTeam || { ovr: 75, tactic: aFallbackTac };
  const simResult = options.simResult || SimPitchEngine.simulateMatch(homeTeam, awayTeam, {
    minutes: Number(options.minutes) || 90,
    seed: options.seed != null ? options.seed : (Date.now() % 1000000),
    recordFrames: true
  });
  // 観戦再生は確定済みの matchData（スコア・シュート・枠内・支配率・得点者）を読み取り専用として扱い、
  // 観戦とクイック結果の間で結果やスタッツが上書きされて食い違うのを防ぐ。
  const appearanceMeta = {
    home: buildAppearanceMeta(matchLiveState && matchLiveState.homeBaseTokens, mdTac && mdTac.homeClub),
    away: buildAppearanceMeta(matchLiveState && matchLiveState.awayBaseTokens, mdTac && mdTac.awayClub)
  };
  const baseSpeed = Number(options.speed) || 1.25;
  const highlightMode = options.highlightMode !== false;
  const rawTotalSec = simResult.frames.length > 0 ? simResult.frames[simResult.frames.length - 1].t : 0;
  const totalSec = Math.max(rawTotalSec, (Number(options.minutes) || 90) * 60);
  let simTimeSec = 0;
  let lastTs = performance.now();
  let goalPreCelRoll = 0;
  let goalPendingPauseSec = 0;
  let goalPauseRemaining = 0;
  let lastGoalSimSec = -1;
  let lastGoalCount = 0;
  let lastFrameIdx = -1;
  let lastShownSec = -1;
  let lastRenderTs = 0;
  let activeWinIdx = 0;
  let clockJumpState = null; // { fromSec, toSec, elapsed, duration }
  const clockEl = typeof document !== 'undefined' ? document.getElementById('match-live-clock') : null;
  const scoreHomeEl = typeof document !== 'undefined' ? document.getElementById('match-live-score-home') : null;
  const scoreAwayEl = typeof document !== 'undefined' ? document.getElementById('match-live-score-away') : null;
  const goalBannerEl = typeof document !== 'undefined' ? document.getElementById('match-pitch-goal-broadcast') : null;
  const pitch3dWrapEl = typeof document !== 'undefined' ? (document.getElementById('match-pitch-3d-wrap') || (goalBannerEl && goalBannerEl.parentElement) || document.getElementById('match-pitch-stage')) : null;
  let simJumpPillEl = typeof document !== 'undefined' ? document.getElementById('sim-jump-pill') : null;
  if (!simJumpPillEl && pitch3dWrapEl && typeof document !== 'undefined') {
    simJumpPillEl = document.createElement('div');
    simJumpPillEl.id = 'sim-jump-pill';
    simJumpPillEl.style.cssText = [
      'position:absolute',
      'left:50%',
      'top:50%',
      'transform:translate(-50%,-50%)',
      'padding:6px 14px',
      'border-radius:999px',
      'background:rgba(15,23,42,0.86)',
      'color:#f8fafc',
      'font-size:13px',
      'font-weight:700',
      'letter-spacing:0.06em',
      'font-variant-numeric:tabular-nums',
      'pointer-events:none',
      'z-index:25',
      'opacity:0',
      'transition:opacity 120ms ease'
    ].join(';');
    if (typeof getComputedStyle === 'function' && getComputedStyle(pitch3dWrapEl).position === 'static') {
      pitch3dWrapEl.style.position = 'relative';
    }
    pitch3dWrapEl.appendChild(simJumpPillEl);
  }
  const allEvents = Array.isArray(simResult.events) ? simResult.events : [];
  const goalEvents = allEvents.filter(e => e.type === 'goal');
  const goalKickoffEvents = allEvents
    .filter(e => e && e.type === 'goal_kickoff')
    .map(e => ({ sec: e.t != null ? Number(e.t) : Number(e.minute || 0) * 60 }))
    .sort((a, b) => a.sec - b.sec);
  let nextGoalKickoffIdx = 0;
  const shotLeadEvents = allEvents
    .filter(e => e && (e.type === 'shot' || e.type === 'goal' || e.type === 'post' || e.type === 'free_kick' || e.type === 'penalty'))
    .map(e => ({ sec: e.t != null ? Number(e.t) : Number(e.minute || 0) * 60, side: e.side || 'home', type: e.type }))
    .sort((a, b) => a.sec - b.sec);
  let lastCrowdLevel = 0;
  let lastAnticipationSwellAt = 0;
  const updateCrowdAnticipation = (curSec, ballPos, hasHolder) => {
    let targetLevel = 0;
    let exciteSide = null;
    // 1. ボールがペナルティエリア付近に入ったら控えめにざわめきを上げる（シュート前との落差を残す）
    if (ballPos) {
      const bx = Number(ballPos[0]) || 52.5;
      const by = Number(ballPos[1]) || 34;
      const distRight = Math.hypot(pitchW - bx, by - (pitchH / 2));
      const distLeft = Math.hypot(bx, by - (pitchH / 2));
      const minGoalDist = Math.min(distRight, distLeft);
      if (minGoalDist < 24) {
        const prox = Math.max(0, Math.min(1, (24 - minGoalDist) / 16));
        targetLevel = Math.max(targetLevel, prox * (hasHolder ? 0.38 : 0.24));
        exciteSide = distRight < distLeft ? 'home' : 'away';
      }
    }
    // 2. シュート・ゴール・FK・PKの 3.4秒前から先読みして一気にボルテージを引き上げる
    for (let i = 0; i < shotLeadEvents.length; i++) {
      const se = shotLeadEvents[i];
      const dt = se.sec - curSec;
      if (dt < -0.5) continue;
      if (dt > 3.4) break;
      const lead = dt >= 0 ? (1 - dt / 3.4) : 1.0;
      const boost = 0.28 + Math.pow(lead, 1.15) * 0.72;
      if (boost > targetLevel) {
        targetLevel = boost;
        exciteSide = se.side;
      }
      break;
    }
    if (Math.abs(targetLevel - lastCrowdLevel) > 0.03 || (targetLevel === 0 && lastCrowdLevel > 0)) {
      lastCrowdLevel = targetLevel;
      if (typeof SoundEngine !== 'undefined' && SoundEngine && typeof SoundEngine.setCrowdExcitement === 'function') {
        SoundEngine.setCrowdExcitement(targetLevel);
      }
    }
    const nowMs = performance.now();
    if (targetLevel >= 0.62 && nowMs - lastAnticipationSwellAt > 2400) {
      lastAnticipationSwellAt = nowMs;
      if (typeof SoundEngine !== 'undefined' && SoundEngine && typeof SoundEngine.playCrowdAnticipationSwell === 'function') {
        SoundEngine.playCrowdAnticipationSwell(targetLevel);
      }
      if (typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer && typeof Stadium3DViewer.triggerMatchCrowdReaction === 'function') {
        Stadium3DViewer.triggerMatchCrowdReaction('anticipation', exciteSide);
      }
    }
  };

  // ハイライト区間を厳選構築（必須：ゴール・PK・ポスト全収録 / その他：重要度＆5〜6分間隔＆上限で厳選し1試合2分前後のテンポへ）
  const rawWindows = [];
  if (highlightMode) {
    // キックオフ直後の導入2.6秒だけ見せてテンポよく最初の見せ場へ
    rawWindows.push([0, Math.min(totalSec, 2.6)]);

    const halfSec = totalSec / 2;
    // ゴール時だけ導入尺が長くなって結果が読めるのを防ぐため、主要アクションの導入幅を 4.6〜5.6秒に統一
    const calcUnifiedPreSec = (secVal) => 4.6 + ((Math.abs(Math.round(secVal * 13)) % 11) * 0.1);
    const getEvSec = (ev) => (ev && ev.t != null ? Math.max(0, Number(ev.t)) : Math.max(0, Number((ev && ev.minute) || 0) * 60));
    const isOutcomeEv = (t) => (t === 'goal' || t === 'save' || t === 'post' || t === 'block' || t === 'shot_miss');
    const buildEvWin = (ev, sec, minStart = 0, maxEnd = totalSec) => {
      const isSetPieceStart = ev.type === 'free_kick' || ev.type === 'penalty' || ev.type === 'corner';
      let pre = isSetPieceStart
        ? (ev.type === 'corner' ? 3.2 : 2.4)
        : calcUnifiedPreSec(sec);
      // 相手のピンチ阻止・自陣奪取からのカウンターやハイプレス奪取は、起点（セーブ・ブロック・奪取直前）まで遡って丸ごと1クリップで映す
      if (!isSetPieceStart && ev.counterOriginT != null && (ev.isCounter || ev.isHighPressWin)) {
        const leadBeforeOrigin = ev.fromOppDanger ? 3.2 : (ev.isCounter ? 2.2 : 1.8);
        const spanFromOrigin = (sec - Number(ev.counterOriginT)) + leadBeforeOrigin;
        if (spanFromOrigin > pre && spanFromOrigin <= 16.0) {
          pre = spanFromOrigin;
        } else if (spanFromOrigin > 16.0) {
          pre = 16.0;
        }
      }
      let post = 2.2;
      if (ev.type === 'goal') post = 4.4;
      else if (ev.type === 'corner') post = 7.4;
      else if (ev.type === 'penalty') post = 7.6;
      else if (ev.type === 'free_kick') post = 8.4;
      else if (ev.type === 'post') post = 2.8;
      else if (ev.type === 'save') post = ev.saveKind === 'catch' ? 1.8 : 2.4;
      else if (ev.type === 'block') post = 2.2;
      let winEnd = sec + post;
      // セットプレーやシュートの後続決着（シュート→ゴール/セーブ/ポスト/ブロック/枠外）まで必ず映し切る
      if (isSetPieceStart || ev.type === 'shot') {
        const searchLimit = isSetPieceStart ? (sec + 14.5) : (sec + 3.6);
        let latestShotSec = ev.type === 'shot' ? sec : -1;
        let resolvedOutcome = null;
        for (let ei = 0; ei < allEvents.length; ei++) {
          const fe = allEvents[ei];
          if (!fe || !fe.type) continue;
          const fs = getEvSec(fe);
          if (fs < sec - 0.05 || fs > searchLimit) continue;
          if (fe.type === 'shot' && fs >= sec) {
            latestShotSec = Math.max(latestShotSec, fs);
          } else if (isOutcomeEv(fe.type) && fs >= sec) {
            resolvedOutcome = { type: fe.type, sec: fs };
            if (fe.type === 'goal') break;
          }
        }
        if (resolvedOutcome) {
          const tail = resolvedOutcome.type === 'goal' ? 4.4 : (resolvedOutcome.type === 'post' ? 2.8 : 2.3);
          winEnd = Math.max(winEnd, resolvedOutcome.sec + tail);
        } else if (latestShotSec > sec) {
          winEnd = Math.max(winEnd, latestShotSec + 3.0);
        }
      }
      return [Math.max(minStart, sec - pre), Math.min(maxEnd, winEnd)];
    };

    const mandatorySecs = [];
    const optionalCands = [];
    const pitchWRef = SimPitchEngine.PITCH_W || 105;
    const pitchHRef = SimPitchEngine.PITCH_H || 68;

    for (const ev of allEvents) {
      if (!ev || !ev.type) continue;
      const sec = getEvSec(ev);
      if (ev.type === 'goal' || ev.type === 'penalty' || ev.type === 'post') {
        rawWindows.push(buildEvWin(ev, sec));
        mandatorySecs.push(sec);
      } else if (ev.type === 'save' || ev.type === 'block' || ev.type === 'corner' || ev.type === 'free_kick' || ev.type === 'shot') {
        let score = 0;
        if (ev.type === 'save') {
          score = (ev.isBigSave || ev.saveKind === 'parry') ? 86 : 30;
          if (ev.skillTrait) score += 8;
        } else if (ev.type === 'free_kick') {
          score = 68;
        } else if (ev.type === 'block') {
          score = ev.inBox ? 56 : 20;
          if (ev.isLowBlock) score += 10;
          if (ev.skillTrait) score += 8;
        } else if (ev.type === 'corner') {
          score = 46;
        } else if (ev.type === 'shot') {
          const oppGx = ev.side === 'home' ? pitchWRef : 0;
          const distG = (ev.x != null && ev.y != null) ? Math.hypot(ev.x - oppGx, ev.y - (pitchHRef / 2)) : 18;
          const kindBonus = (ev.shotKind === 'volley' || ev.shotKind === 'chip' || ev.shotKind === 'breakaway' || ev.shotKind === 'one_touch' || ev.shotKind === 'rebound' || ev.shotKind === 'header' || ev.shotKind === 'cutin' || ev.shotKind === 'finesse' || ev.shotKind === 'close') ? 18 : 0;
          const curveBonus = (ev.curved || ev.shotKind === 'cutin' || ev.shotKind === 'finesse') ? 14 : 0;
          const counterBonus = (ev.isCounter && ev.fromOppDanger) ? 24 : (ev.isCounter ? 14 : (ev.isHighPressWin ? 10 : 0));
          const traitBonus = ev.skillTrait ? 8 : 0;
          score = 24 + kindBonus + curveBonus + counterBonus + traitBonus + Math.max(0, 22 - distG);
        }
        // 終盤（75分以降）の見せ場を優先しやすいよう軽微なボーナス
        if (sec >= 75 * 60) score += 8;
        optionalCands.push({ ev, sec, score });
      }
    }

    const selectHalfHighlights = (startSec, endSec) => {
      const mandInHalf = mandatorySecs.filter(s => s >= startSec && s < endSec);
      // 1ハーフあたり合計 4〜5 シーン目安（ゴールが多いハーフは任意シーンを減らして間延びを防止）
      const targetTotal = 4;
      const maxOpt = Math.max(1, targetTotal - mandInHalf.length);
      const halfCands = optionalCands
        .filter(c => c.sec >= startSec + 18 && c.sec <= endSec - 12)
        .sort((a, b) => (b.score - a.score) || (a.sec - b.sec));

      const chosenSecs = mandInHalf.slice();
      const picked = [];
      const tryPick = (minGapSec, minScore) => {
        for (const c of halfCands) {
          if (picked.length >= maxOpt) break;
          if (c.score < minScore) continue;
          if (picked.includes(c)) continue;
          if (chosenSecs.some(s => Math.abs(s - c.sec) < minGapSec)) continue;
          picked.push(c);
          chosenSecs.push(c.sec);
          rawWindows.push(buildEvWin(c.ev, c.sec, startSec, endSec));
        }
      };

      // 第1パス：試合内 330秒（5.5分）以上の間隔を空けて重要度の高い見せ場から厳選
      tryPick(330, 44);
      // 第2パス：まだ目標件数に満たなければ間隔を 210秒（3.5分）へ緩和
      if (picked.length < maxOpt) tryPick(210, 28);
      // 第3パス：最低2シーン/ハーフを保証
      if (mandInHalf.length + picked.length < 2) tryPick(110, 0);

      // 万が一シュート系イベントが1件も無い場合のみ中央付近を1シーン表示
      if (mandInHalf.length + picked.length === 0) {
        const fallbackT = startSec + (endSec - startSec) * 0.55;
        rawWindows.push([Math.max(startSec, fallbackT - 2.8), Math.min(endSec, fallbackT + 3.2)]);
      }
    };

    selectHalfHighlights(0, halfSec);
    selectHalfHighlights(halfSec, totalSec);
    // 試合終了間際（89:57〜90:00）を短く収録し、最後の見せ場から90:00への空スキップぶつ切りを解消
    rawWindows.push([Math.max(halfSec, totalSec - 2.6), totalSec]);
    rawWindows.sort((a, b) => a[0] - b[0]);
  }
  const highlightWindows = [];
  for (const w of rawWindows) {
    if (highlightWindows.length === 0) {
      highlightWindows.push([w[0], w[1]]);
    } else {
      const prev = highlightWindows[highlightWindows.length - 1];
      if (w[0] <= prev[1] + 2.5) {
        prev[1] = Math.max(prev[1], w[1]);
      } else {
        highlightWindows.push([w[0], w[1]]);
      }
    }
  }
  if (highlightMode && highlightWindows.length > 0) {
    simTimeSec = highlightWindows[0][0];
  }
  const reusableVf = simResult.frames.length > 0
    ? SimPitchEngine.toViewerFrame(simResult, 0, options.cameraMode || 'highlight', appearanceMeta)
    : null;
  const commTypeOrder = { counter_start: 0, feint: 0, penalty: 0, free_kick: 0, shot: 1, block: 2, post: 2, save: 2, shot_miss: 2, corner: 3, goal: 4 };
  const isSecInAnyHighlightWin = (s) => {
    if (!highlightMode || highlightWindows.length === 0) return true;
    for (let wi = 0; wi < highlightWindows.length; wi++) {
      if (s >= highlightWindows[wi][0] - 0.5 && s <= highlightWindows[wi][1] + 0.5) return true;
    }
    return false;
  };
  const commentaryEvents = allEvents
    .filter(e => {
      if (e.type === 'counter_start' || e.type === 'feint') {
        const s = e.t != null ? Number(e.t) : Number(e.minute || 0) * 60;
        return isSecInAnyHighlightWin(s);
      }
      return e.type === 'goal' || e.type === 'save' || e.type === 'post' || e.type === 'block' || e.type === 'shot_miss' || e.type === 'shot' || e.type === 'corner' || e.type === 'free_kick' || e.type === 'penalty';
    })
    .map((e, i) => ({ ev: e, sec: e.t != null ? Number(e.t) : Number(e.minute || 0) * 60, idx: i }))
    .sort((a, b) => {
      if (Math.abs(a.sec - b.sec) > 0.001) return a.sec - b.sec;
      return ((commTypeOrder[a.ev.type] || 9) - (commTypeOrder[b.ev.type] || 9)) || (a.idx - b.idx);
    });
  let nextCommentaryIdx = 0;
  const commentaryFeedEl = typeof document !== 'undefined' ? document.getElementById('match-live-commentary-feed') : null;
  const mdClubsPre = (typeof matchLiveState !== 'undefined' && matchLiveState && matchLiveState.matchData) ? matchLiveState.matchData : null;
  const koHomeName = (mdClubsPre && mdClubsPre.homeClub && mdClubsPre.homeClub.name) || 'HOME';
  const koAwayName = (mdClubsPre && mdClubsPre.awayClub && mdClubsPre.awayClub.name) || 'AWAY';
  if (commentaryFeedEl) {
    commentaryFeedEl.innerHTML = '';
    if (typeof appendLiveCommentary === 'function') {
      appendLiveCommentary("00'", `前半キックオフ！ ${koHomeName} vs ${koAwayName}`, 'ev-period');
    }
  }
  const mdClubs = (typeof matchLiveState !== 'undefined' && matchLiveState && matchLiveState.matchData) ? matchLiveState.matchData : null;
  const homeTeamName = (mdClubs && mdClubs.homeClub && (mdClubs.homeClub.shortName || mdClubs.homeClub.name)) || 'HOME';
  const awayTeamName = (mdClubs && mdClubs.awayClub && (mdClubs.awayClub.shortName || mdClubs.awayClub.name)) || 'AWAY';
  const playSimSfx = (key, opts = {}) => {
    if (typeof SoundEngine !== 'undefined' && SoundEngine && typeof SoundEngine.playSfx === 'function') {
      SoundEngine.playSfx(key, opts);
    }
  };
  const resolveSimActorPlayer = (ev) => {
    const side = ev && ev.side === 'away' ? 'away' : 'home';
    const metaList = side === 'away' ? simResult.awayMeta : simResult.homeMeta;
    const tokenList = (typeof matchLiveState !== 'undefined' && matchLiveState)
      ? (side === 'away' ? matchLiveState.awayBaseTokens : matchLiveState.homeBaseTokens)
      : null;
    if (Array.isArray(metaList) && Array.isArray(tokenList) && ev && ev.actorId != null) {
      const idx = metaList.findIndex(m => m && m.id === ev.actorId);
      if (idx >= 0 && tokenList[idx] && tokenList[idx].player) return tokenList[idx].player;
    }
    if (ev && ev.type === 'save' && Array.isArray(tokenList) && tokenList[0] && tokenList[0].player) {
      return tokenList[0].player;
    }
    return null;
  };

  // 途中交代イベント（homeSubEvents / awaySubEvents）を時間順で管理し、3D/2Dラベル・見た目・実況へ即時反映
  const simSubEvents = [];
  if (mdClubs) {
    const pushSubs = (list, side) => {
      if (!Array.isArray(list)) return;
      for (const s of list) {
        if (!s || !s.outPlayer || !s.inPlayer) continue;
        const m = Math.max(1, Math.min(89, Number(s.minute) || 65));
        simSubEvents.push({ side, minute: m, sec: m * 60, outPlayer: s.outPlayer, inPlayer: s.inPlayer, applied: false });
      }
    };
    pushSubs(mdClubs.homeSubEvents, 'home');
    pushSubs(mdClubs.awaySubEvents, 'away');
    simSubEvents.sort((a, b) => a.sec - b.sec);
  }
  const applySimSubsUpTo = (curSec, emitLog = true) => {
    for (const sub of simSubEvents) {
      if (sub.applied || sub.sec > curSec) continue;
      sub.applied = true;
      const side = sub.side;
      const tokenList = (typeof matchLiveState !== 'undefined' && matchLiveState)
        ? (side === 'away' ? matchLiveState.awayBaseTokens : matchLiveState.homeBaseTokens)
        : null;
      const metaList = side === 'away' ? simResult.awayMeta : simResult.homeMeta;
      const appList = appearanceMeta && appearanceMeta[side] ? appearanceMeta[side] : null;
      const vfList = reusableVf ? (side === 'away' ? reusableVf.awayPlayers : reusableVf.homePlayers) : null;
      let slotIdx = -1;
      if (Array.isArray(tokenList)) {
        slotIdx = tokenList.findIndex(t => t && t.player && t.player.id === sub.outPlayer.id);
      }
      if (slotIdx < 0 && Array.isArray(metaList)) {
        slotIdx = metaList.findIndex(m => m && String(m.id) === String(sub.outPlayer.id));
      }
      if (slotIdx >= 0) {
        const inp = sub.inPlayer;
        const rawInName = inp && inp.name ? String(inp.name).trim() : '';
        const shortInName = rawInName.includes('・') ? rawInName.split('・').pop() : (rawInName.includes(' ') ? rawInName.split(' ').pop() : rawInName);
        const inApp = (typeof resolvePlayer3dAppearance === 'function')
          ? resolvePlayer3dAppearance(inp)
          : { skinColor: '#d29462', hairColor: '#1a1a1a', isBald: false };
        const inNum = inp ? (inp.squadNumber || slotIdx + 1) : (slotIdx + 1);
        const inName = shortInName || `P${slotIdx + 1}`;
        if (Array.isArray(tokenList) && tokenList[slotIdx]) {
          tokenList[slotIdx].player = inp;
          if (tokenList[slotIdx].el) tokenList[slotIdx].el.textContent = String(inNum);
        }
        if (Array.isArray(appList) && appList[slotIdx]) {
          appList[slotIdx].number = inNum;
          appList[slotIdx].name = inName;
          appList[slotIdx].skinColor = inApp.skinColor;
          appList[slotIdx].hairColor = inApp.hairColor;
          appList[slotIdx].hairStyle = inApp.hairStyle;
          appList[slotIdx].facialHair = inApp.facialHair;
          appList[slotIdx].accessories = inApp.accessories;
          appList[slotIdx].browStyle = inApp.browStyle;
          appList[slotIdx].bootColor = inApp.bootColor;
          appList[slotIdx].sleeveStyle = inApp.sleeveStyle;
          appList[slotIdx].innerShorts = Boolean(inApp.innerShorts);
          appList[slotIdx].wristTape = inApp.wristTape;
          appList[slotIdx].wristTapeColor = inApp.wristTapeColor;
          appList[slotIdx].headband = Boolean(inApp.headband);
          appList[slotIdx].headbandColor = inApp.headbandColor;
          appList[slotIdx].heightScale = inApp.heightScale;
          appList[slotIdx].isBald = Boolean(inApp.isBald);
          appList[slotIdx].preferredFoot = (inp && inp.preferredFoot) ? inp.preferredFoot : 'Right';
        }
        if (Array.isArray(vfList) && vfList[slotIdx]) {
          vfList[slotIdx].number = inNum;
          vfList[slotIdx].name = inName;
          vfList[slotIdx].skinColor = inApp.skinColor;
          vfList[slotIdx].hairColor = inApp.hairColor;
          vfList[slotIdx].hairStyle = inApp.hairStyle;
          vfList[slotIdx].facialHair = inApp.facialHair;
          vfList[slotIdx].accessories = inApp.accessories;
          vfList[slotIdx].browStyle = inApp.browStyle;
          vfList[slotIdx].bootColor = inApp.bootColor;
          vfList[slotIdx].sleeveStyle = inApp.sleeveStyle;
          vfList[slotIdx].innerShorts = Boolean(inApp.innerShorts);
          vfList[slotIdx].wristTape = inApp.wristTape;
          vfList[slotIdx].wristTapeColor = inApp.wristTapeColor;
          vfList[slotIdx].headband = Boolean(inApp.headband);
          vfList[slotIdx].headbandColor = inApp.headbandColor;
          vfList[slotIdx].heightScale = inApp.heightScale;
          vfList[slotIdx].isBald = Boolean(inApp.isBald);
          vfList[slotIdx].preferredFoot = (inp && inp.preferredFoot) ? inp.preferredFoot : 'Right';
        }
      }
      if (emitLog && typeof appendLiveCommentary === 'function') {
        const teamLbl = side === 'home' ? homeTeamName : awayTeamName;
        const minLbl = `${String(sub.minute).padStart(2, '0')}'`;
        appendLiveCommentary(minLbl, `【選手交代】${teamLbl}：${sub.outPlayer.name} OUT → ${sub.inPlayer.name} IN`, '');
      }
    }
  };
  const resolveSimActorName = (ev) => {
    const side = ev.side === 'away' ? 'away' : 'home';
    const metaList = side === 'away' ? simResult.awayMeta : simResult.homeMeta;
    const appList = appearanceMeta && appearanceMeta[side] ? appearanceMeta[side] : null;
    if (Array.isArray(metaList) && Array.isArray(appList) && ev.actorId != null) {
      const idx = metaList.findIndex(m => m && m.id === ev.actorId);
      if (idx >= 0 && appList[idx] && appList[idx].name) return appList[idx].name;
    }
    if (ev.type === 'save' && Array.isArray(appList) && appList[0] && appList[0].name) {
      return appList[0].name;
    }
    if (ev.actorName && !/^(HOME|AWAY)_\d+$/i.test(String(ev.actorName))) return ev.actorName;
    return '';
  };
  let simCommHomeGoals = 0;
  let simCommAwayGoals = 0;
  let simHalfTimeLogged = false;
  let simHalftimePaused = false;
  let simHalftimeHandled = false;
  const triggerSimHalftimeBreak = (afterResumeTargetSec = null) => {
    if (simHalftimeHandled) return false;
    simHalftimeHandled = true;
    const htSec = 45 * 60;
    updateClockText(htSec);
    emitSimCommentaryUpTo(htSec, false);
    if (typeof updateMatchMomentumBar === 'function') updateMatchMomentumBar(45, htSec);
    const autoResume = typeof appSettings !== 'undefined' && appSettings && Boolean(appSettings.autoHalftimeResume);
    if (autoResume) {
      if (typeof matchLiveState !== 'undefined' && matchLiveState) matchLiveState.status = 'SECOND_HALF';
      return false;
    }
    const htOverlay = typeof document !== 'undefined' ? document.getElementById('match-halftime-overlay') : null;
    if (!htOverlay) return false;
    simHalftimePaused = true;
    lastCrowdLevel = 0;
    if (typeof SoundEngine !== 'undefined' && SoundEngine && typeof SoundEngine.setCrowdExcitement === 'function') {
      SoundEngine.setCrowdExcitement(0);
    }
    if (pitch3dWrapEl) pitch3dWrapEl.style.opacity = '1';
    if (simJumpPillEl) simJumpPillEl.style.opacity = '0';
    if (typeof matchLiveState !== 'undefined' && matchLiveState) {
      matchLiveState.status = 'HALFTIME';
      matchLiveState.liveHomeScore = simCommHomeGoals;
      matchLiveState.liveAwayScore = simCommAwayGoals;
    }
    const htBadge = document.getElementById('match-halftime-badge');
    const htBtn = document.getElementById('btn-match-resume-second-half');
    const htScore = document.getElementById('halftime-score-display');
    const htStats = document.getElementById('halftime-stats-mini');
    const htDetails = document.getElementById('halftime-details');
    if (htBadge) htBadge.textContent = '前半終了';
    if (htBtn) htBtn.textContent = '▶ 後半キックオフ';
    if (htScore) htScore.textContent = `${simCommHomeGoals} - ${simCommAwayGoals}`;
    if (htStats && mdClubs) {
      const hShotsHt = allEvents.filter(ev => ev.type === 'shot' && ev.side === 'home' && (ev.t != null ? ev.t : ev.minute * 60) <= htSec).length;
      const aShotsHt = allEvents.filter(ev => ev.type === 'shot' && ev.side === 'away' && (ev.t != null ? ev.t : ev.minute * 60) <= htSec).length;
      htStats.textContent = `支配率 ${mdClubs.homePossession || 50}% : ${mdClubs.awayPossession || 50}% ｜ シュート ${hShotsHt} : ${aShotsHt}`;
    }
    if (htDetails && mdClubs && typeof buildHalftimeDetailsHtml === 'function') {
      htDetails.innerHTML = buildHalftimeDetailsHtml(mdClubs);
    }
    htOverlay.classList.remove('hidden');
    syncMatchPauseButtonUi(false, false);
    _simPitchHalftimeResumeFn = () => {
      simHalftimePaused = false;
      _simPitchUserPaused = false;
      syncMatchPauseButtonUi(false, true);
      lastTs = performance.now();
      if (afterResumeTargetSec != null && afterResumeTargetSec > htSec + 1) {
        const jumpSpan = afterResumeTargetSec - htSec;
        const jumpDur = Math.max(0.32, Math.min(0.58, 0.28 + (jumpSpan / 1800) * 0.28));
        clockJumpState = { fromSec: htSec, toSec: afterResumeTargetSec, elapsed: 0, duration: jumpDur };
      } else {
        simTimeSec = Math.max(simTimeSec, htSec + 0.2);
      }
      _simPitchRafId = requestAnimationFrame(step);
    };
    return true;
  };
  const pickTpl = (list, seed) => list[Math.abs(seed) % list.length];
  const emitSimCommentaryUpTo = (curSec, silent = false) => {
    applySimSubsUpTo(curSec, !silent);
    if (typeof appendLiveCommentary !== 'function') return;
    if (!simHalfTimeLogged && curSec >= 45 * 60) {
      simHalfTimeLogged = true;
      appendLiveCommentary("45'", `前半終了。${homeTeamName} ${simCommHomeGoals} - ${simCommAwayGoals} ${awayTeamName} で折り返し。`, 'ev-period');
      if (!silent) playSimSfx('sfx_whistle_short', { volumeScale: 0.85 });
    }
    while (nextCommentaryIdx < commentaryEvents.length && commentaryEvents[nextCommentaryIdx].sec <= curSec) {
      const item = commentaryEvents[nextCommentaryIdx++];
      const e = item.ev;
      const minNum = Math.max(1, Number(e.minute) || (Math.floor(item.sec / 60) + 1));
      const minLabel = `${String(minNum).padStart(2, '0')}'`;
      const sideLabel = e.side === 'home' ? homeTeamName : awayTeamName;
      const actorRaw = resolveSimActorName(e);
      const actor = actorRaw ? `${actorRaw}` : sideLabel;
      const seed = item.idx * 7 + minNum;
      if (e.type === 'goal') {
        const prevH = simCommHomeGoals;
        const prevA = simCommAwayGoals;
        if (e.side === 'home') simCommHomeGoals++; else simCommAwayGoals++;
        const isFirst = (prevH + prevA === 0);
        const isEqualizer = (simCommHomeGoals === simCommAwayGoals);
        const isComeback = (e.side === 'home' && prevH === prevA && prevH > 0) || (e.side === 'away' && prevA === prevH && prevA > 0)
          || (e.side === 'home' && prevH < prevA && simCommHomeGoals > simCommAwayGoals)
          || (e.side === 'away' && prevA < prevH && simCommAwayGoals > simCommHomeGoals);
        let msg;
        if (minNum >= 85 && (isEqualizer || isComeback || isFirst)) {
          msg = e.isCounter
            ? `GOAL!! 終盤に電光石火のカウンター完結！${sideLabel} ${actor}が劇的な一撃を沈めた！`
            : pickTpl([
                `GOAL!! ${sideLabel} ${actor}が終盤に劇的な一撃！スタジアムが沸く！`,
                `GOAL!! 土壇場で${sideLabel} ${actor}がネットを揺らした！`
              ], seed);
        } else if (e.isCounter && e.fromOppDanger) {
          msg = pickTpl([
            `GOAL!! ピンチを凌いで電光石火のカウンター完結！${sideLabel} ${actor}が一気に仕留めた！`,
            `GOAL!! 相手の決定機から完璧なロングカウンター！${sideLabel} ${actor}が鮮やかに沈めた！`
          ], seed);
        } else if (e.isCounter) {
          msg = pickTpl([
            `GOAL!! 高速カウンター炸裂！${sideLabel} ${actor}が相手守備を切り裂いてネットを揺らす！`,
            `GOAL!! 電光石火の速攻！${sideLabel} ${actor}が鮮やかなフィニッシュで沈めた！`
          ], seed);
        } else if (e.isHighPressWin) {
          msg = pickTpl([
            `GOAL!! 前線からのハイプレスで奪い切り、${sideLabel} ${actor}がそのまま流し込んだ！`,
            `GOAL!! 高い位置での即時奪回からショートカウンター！${sideLabel} ${actor}が決め切る！`
          ], seed);
        } else if ((e.shotKind === 'cutin' || e.shotKind === 'finesse') && e.curved) {
          msg = e.shotKind === 'cutin'
            ? pickTpl([
                `GOAL!! 鮮やかなカットインからファーへ巻いた！${sideLabel} ${actor}の極上コントロールシュートが突き刺さる！`,
                `GOAL!! 美しい弧を描いてファーサイドネットへ！${sideLabel} ${actor}が得意のカットインで沈めた！`
              ], seed)
            : pickTpl([
                `GOAL!! 完璧なコントロールカーブ！${sideLabel} ${actor}がファーの隅へ美しく巻き込んだ！`,
                `GOAL!! GKの指先を越えてファーへ落ちる芸術弾！${sideLabel} ${actor}が鮮やかにネットを揺らす！`
              ], seed);
        } else if (isFirst) {
          msg = pickTpl([
            `GOAL!! 均衡を破る先制点！${sideLabel} ${actor}が鮮やかに沈めた！`,
            `GOAL!! ${sideLabel} ${actor}が先制ゴール！試合が動いた！`
          ], seed);
        } else if (isEqualizer) {
          msg = pickTpl([
            `GOAL!! ${sideLabel} ${actor}が同点弾！試合を振り出しに戻した！`,
            `GOAL!! 追いついた！${sideLabel} ${actor}が冷静に決め切る！`
          ], seed);
        } else if (isComeback) {
          msg = pickTpl([
            `GOAL!! ${sideLabel} ${actor}が勝ち越しゴール！一気に流れを引き寄せる！`,
            `GOAL!! ついにリードを奪った！${sideLabel} ${actor}の見事なフィニッシュ！`
          ], seed);
        } else if (e.shotKind === 'volley') {
          msg = e.skillTrait === 'アクロバティックシュート'
            ? `GOAL!! 圧巻のアクロバティックボレー！${sideLabel} ${actor}が豪快にネットへ叩き込んだ！`
            : pickTpl([
                `GOAL!! ${sideLabel} ${actor}が豪快なダイレクトボレーを突き刺した！`,
                `GOAL!! 鮮やかなボレー弾！${sideLabel} ${actor}がネットを揺らす！`
              ], seed);
        } else if (e.shotKind === 'chip') {
          msg = pickTpl([
            `GOAL!! 芸術的なチップシュート！${sideLabel} ${actor}がGKの頭上を越して沈めた！`,
            `GOAL!! ${sideLabel} ${actor}が冷静なループシュートでネットへ流し込む！`
          ], seed);
        } else if (e.shotKind === 'one_touch') {
          msg = pickTpl([
            `GOAL!! 鮮やかなワンタッチフィニッシュ！${sideLabel} ${actor}がダイレクトで仕留めた！`,
            `GOAL!! ${sideLabel} ${actor}、折り返しにダイレクトで合わせてネットを揺らす！`
          ], seed);
        } else if (e.shotKind === 'rebound') {
          msg = pickTpl([
            `GOAL!! こぼれ球に素早く詰めた！${sideLabel} ${actor}が執念で押し込んだ！`,
            `GOAL!! セカンドボールを逃さない！${sideLabel} ${actor}がネットへ叩き込む！`
          ], seed);
        } else if (e.curved) {
          msg = pickTpl([
            `GOAL!! 鮮やかなカーブ弾！${sideLabel} ${actor}が美しい弧を描いてネットへ沈めた！`,
            `GOAL!! 強烈な回転をかけたコントロールショット！${sideLabel} ${actor}がゴール隅を射抜いた！`
          ], seed);
        } else {
          msg = pickTpl([
            `GOAL!! ${sideLabel} ${actor}がネットを揺らした！`,
            `GOAL!! ${sideLabel} ${actor}、見事なコースへ突き刺した！`,
            `GOAL!! 追加点！${sideLabel} ${actor}がチャンスを確実に仕留めた！`
          ], seed);
        }
        appendLiveCommentary(minLabel, msg, 'commentary-goal');
      } else if (e.type === 'counter_start') {
        let msg;
        if (e.fromOppDanger && e.originType === 'save') {
          msg = pickTpl([
            `ピンチを防いだ${sideLabel} GK ${actor}から一気に前線へ！電光石火のカウンター発動！`,
            `${sideLabel} GK ${actor}のセーブを起点に速攻へ転じる！前線が一斉に駆け上がる！`
          ], seed);
        } else if (e.fromOppDanger) {
          msg = pickTpl([
            `相手の決定機を奪い返した！${sideLabel} ${actor}を起点に一気にカウンターへ！`,
            `ピンチから一転！${sideLabel}、ボールを奪い切って高速カウンター発動！`
          ], seed);
        } else if (e.tactic === 'parkthebus') {
          msg = pickTpl([
            `全員で敷いた堅固なブロックで跳ね返し、${sideLabel}が鋭いカウンターへ転じる！`,
            `分厚い守備網でボールを奪い切った${sideLabel}、一気に前線へ縦パスを狙う！`
          ], seed);
        } else {
          msg = pickTpl([
            `${sideLabel} ${actor}がボールを奪い返す！素早い切り替えからカウンター発動！`,
            `ボール奪取から一気に加速！${sideLabel}が前線のスペースへ駆け上がる！`
          ], seed);
        }
        appendLiveCommentary(minLabel, msg, '');
      } else if (e.type === 'feint') {
        const msg = e.feintAct === 'double_touch'
          ? pickTpl([
              `${sideLabel} ${actor}が華麗なダブルタッチで相手DFを剥がした！`,
              `キレのあるダブルタッチ！${sideLabel} ${actor}が1対1を鮮やかに突破！`
            ], seed)
          : pickTpl([
              `${sideLabel} ${actor}、鋭いシザースフェイントでDFを振り切る！`,
              `華麗なシザース突破！${sideLabel} ${actor}がマークを外して前へ運ぶ！`
            ], seed);
        appendLiveCommentary(minLabel, msg, '');
      } else if (e.type === 'post') {
        const isBar = e.hitPart === 'crossbar';
        const msg = isBar
          ? pickTpl([
              `クロスバー直撃！！ ${sideLabel} ${actor}の一撃は惜しくもバーに嫌われた！`,
              `バーを叩いた！！ 会場から大きいため息が漏れる！`
            ], seed)
          : pickTpl([
              `ポスト直撃！！ ${sideLabel} ${actor}のシュートは惜しくも枠に跳ね返された！`,
              `右ポストを直撃！！ 紙一重でゴールならず！`
            ], seed);
        appendLiveCommentary(minLabel, msg, '');
        if (!silent) {
          if (typeof SoundEngine !== 'undefined' && SoundEngine && typeof SoundEngine.playPostHitSound === 'function') {
            SoundEngine.playPostHitSound(1.0);
          } else {
            playSimSfx('sfx_kick', { volumeScale: 0.75 });
          }
          if (typeof AppNative !== 'undefined' && AppNative && typeof AppNative.hapticImpact === 'function') {
            AppNative.hapticImpact('light');
          }
          playSimSfx('sfx_crowd_groan', { delayMs: 90, volumeScale: 0.88 });
          if (typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer && typeof Stadium3DViewer.triggerMatchCrowdReaction === 'function') {
            Stadium3DViewer.triggerMatchCrowdReaction('save', e.side === 'home' ? 'away' : 'home');
          }
        }
      } else if (e.type === 'block') {
        const msg = e.isLowBlock
          ? pickTpl([
              `全員で敷いた堅固な守備ブロック！${sideLabel} ${actor}がシュートコースを完全に塞ぐ！`,
              `分厚い守備網を敷く${sideLabel}、${actor}がエリア内で体を張ってブロック！`
            ], seed)
          : (e.skillTrait === 'ブロッカー'
            ? `危機察知が光る${sideLabel} ${actor}、体を投げ出して決死のシュートブロック！`
            : pickTpl([
                `決死のシュートブロック！ ${sideLabel} ${actor}がシュートコースを塞ぐ！`,
                `体を投げ出した！ ${sideLabel} ${actor}が間一髪でシュートをブロック！`
              ], seed));
        appendLiveCommentary(minLabel, msg, '');
        if (!silent) {
          playSimSfx('sfx_kick', { volumeScale: 0.55 });
          if (e.side === 'home') {
            playSimSfx('sfx_applause', { delayMs: 70, volumeScale: 0.56 });
          } else {
            playSimSfx('sfx_crowd_groan', { delayMs: 50, volumeScale: 0.54 });
          }
        }
      } else if (e.type === 'save') {
        const msg = e.skillTrait === '1対1の守護神'
          ? `1対1の決定機を完璧に塞いだ！${sideLabel} GK ${actor}の圧巻の飛び出しセーブ！`
          : (e.skillTrait === '守護神の反射神経'
            ? `驚異の反射神経！${sideLabel} GK ${actor}がスーパーセーブでゴールを死守！`
            : (e.saveKind === 'parry'
              ? pickTpl([
                  `${sideLabel} GK ${actor}が横っ飛びで弾き出した！ビッグセーブ！`,
                  `${sideLabel} GK ${actor}が指先で弾くファインセーブ！`,
                  `決定機を阻止！${sideLabel} GK ${actor}が力強くパンチングで弾き返す！`
                ], seed)
              : pickTpl([
                  `${sideLabel} GK ${actor}が鋭い反応でしっかりキャッチ！`,
                  `${sideLabel} GK ${actor}が正面でガッチリとセーブ！`,
                  `決定機を阻止！${sideLabel} GK ${actor}の安定したセービング！`
                ], seed)));
        appendLiveCommentary(minLabel, msg, '');
        if (!silent) {
          playSimSfx('sfx_kick', { volumeScale: 0.62 });
          if (e.side === 'home') {
            // ホームGKのビッグセーブ：安堵のどよめき＋厚い拍手
            playSimSfx('sfx_crowd_groan', { delayMs: 55, volumeScale: 0.44 });
            playSimSfx('sfx_applause', { delayMs: 170, volumeScale: 0.66 });
          } else {
            // アウェイGKに止められたホームの決定機：大きいため息
            playSimSfx('sfx_crowd_groan', { delayMs: 60, volumeScale: 0.84 });
            playSimSfx('sfx_applause', { delayMs: 260, volumeScale: 0.24 });
          }
          if (typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer) {
            if (typeof Stadium3DViewer.triggerMatchSaveFx === 'function') {
              const is2ndSave = item.sec >= 45 * 60;
              const rawSx = e.x != null ? (e.x / pitchW) * 100 : (e.side === 'home' ? 4 : 96);
              const rawSy = e.y != null ? (e.y / pitchH) * 100 : 50;
              Stadium3DViewer.triggerMatchSaveFx(is2ndSave ? (100 - rawSx) : rawSx, is2ndSave ? (100 - rawSy) : rawSy, e.side);
            } else if (typeof Stadium3DViewer.triggerMatchCrowdReaction === 'function') {
              Stadium3DViewer.triggerMatchCrowdReaction('save', e.side);
            }
          }
        }
      } else if (e.type === 'penalty') {
        appendLiveCommentary(minLabel, `ペナルティエリア内でファウル！主審がペナルティスポットを指差す！${sideLabel}にPKの絶好機！`, 'ev-period');
        if (!silent) playSimSfx('sfx_whistle_short', { volumeScale: 0.9 });
      } else if (e.type === 'free_kick') {
        const msg = pickTpl([
          `ゴール前絶好の位置でファウル！${sideLabel}が直接フリーキックを獲得！`,
          `ファウルの笛！${sideLabel}、直接狙える位置からのフリーキック。`
        ], seed);
        appendLiveCommentary(minLabel, msg, '');
        if (!silent) playSimSfx('sfx_whistle_short', { volumeScale: 0.78 });
      } else if (e.type === 'shot') {
        const oppGx = e.side === 'home' ? pitchW : 0;
        const distG = (e.x != null && e.y != null) ? Math.hypot(e.x - oppGx, e.y - (pitchH / 2)) : 16;
        let msg;
        if (e.shotKind === 'pk') {
          msg = `${sideLabel} ${actor}が助走を取ってペナルティキックを蹴り込む！`;
        } else if (e.shotKind === 'fk') {
          msg = pickTpl([
            `${sideLabel} ${actor}が壁の上を越える直接フリーキックを放つ！`,
            `${sideLabel} ${actor}、右足一閃！直接ゴールを狙ったフリーキック！`
          ], seed);
        } else if (e.shotKind === 'volley') {
          msg = pickTpl([
            `浮き球に合わせた！ ${sideLabel} ${actor}が豪快なダイレクトボレー！`,
            `${sideLabel} ${actor}、体勢を倒しながらのボレーシュート！`
          ], seed);
        } else if (e.shotKind === 'one_touch') {
          msg = pickTpl([
            `折り返しにダイレクト！ ${sideLabel} ${actor}がワンタッチで狙う！`,
            `${sideLabel} ${actor}、流れる連携からダイレクトシュート！`
          ], seed);
        } else if (e.shotKind === 'chip') {
          msg = pickTpl([
            `GKの頭上を狙った！ ${sideLabel} ${actor}が絶妙なチップシュート！`,
            `冷静な判断！ ${sideLabel} ${actor}がふわりと浮かせるループシュート！`
          ], seed);
        } else if (e.shotKind === 'breakaway') {
          msg = pickTpl([
            `裏へ抜け出してGKと1対1！ ${sideLabel} ${actor}が冷静に流し込む！`,
            `スルーパスに完璧に反応！ ${sideLabel} ${actor}がGKとの勝負へ！`
          ], seed);
        } else if (e.shotKind === 'rebound') {
          msg = pickTpl([
            `こぼれ球に詰めた！ ${sideLabel} ${actor}がセカンドボールを押し込む！`,
            `弾かれたボールに素早く反応！ ${sideLabel} ${actor}のダイレクトシュート！`
          ], seed);
        } else if (e.shotKind === 'cutin') {
          msg = e.curved
            ? pickTpl([
                `${sideLabel} ${actor}がサイドから鋭くカットイン！ファーへ大きく巻くコントロールシュート！`,
                `内へ切れ込んでファーの隅を狙う！${sideLabel} ${actor}の美しいコントロールカーブ！`
              ], seed)
            : pickTpl([
                `${sideLabel} ${actor}がサイドからカットインしてファーを狙うコントロールシュート！`,
                `鋭い切り返し！${sideLabel} ${actor}が内へ切れ込んで足を振り抜く！`
              ], seed);
        } else if (e.shotKind === 'finesse') {
          msg = pickTpl([
            `${sideLabel} ${actor}、ファーサイドへ大きく巻くコントロールシュート！`,
            `エリア角から絶妙なカーブ軌道！${sideLabel} ${actor}がファーの隅を狙い澄ます！`
          ], seed);
        } else if (e.isCounter && e.fromOppDanger) {
          msg = pickTpl([
            `相手のピンチを凌いで一気にカウンター！${sideLabel} ${actor}がフィニッシュへ持ち込む！`,
            `電光石火のロングカウンター！${sideLabel} ${actor}がゴールへ襲いかかる！`
          ], seed);
        } else if (e.isHighPressWin) {
          msg = pickTpl([
            `前線からのハイプレスで奪い切った！${sideLabel} ${actor}がすかさずシュート！`,
            `高い位置でのボール奪取からショートカウンター！${sideLabel} ${actor}が振り抜く！`
          ], seed);
        } else if (e.shotKind === 'header') {
          msg = pickTpl([
            `${sideLabel} ${actor}が高い打点で合わせるヘディングシュート！`,
            `クロスに飛び込んだ！${sideLabel} ${actor}がダイレクトで頭を合わせる！`
          ], seed);
        } else if (distG > 19) {
          msg = pickTpl([
            `${sideLabel} ${actor}がペナルティエリア外から思い切ったミドルシュート！`,
            `${sideLabel} ${actor}、遠目から強烈な一撃を放つ！`,
            `${sideLabel} ${actor}がコースを狙ってミドルレンジから振り抜く！`
          ], seed);
        } else {
          msg = pickTpl([
            `${sideLabel} ${actor}がボックス内からシュート！`,
            `${sideLabel} ${actor}がゴール前へ抜け出して右足を振り抜く！`,
            `チャンス！${sideLabel} ${actor}が際どいコースへシュートを放つ！`,
            `${sideLabel} ${actor}が素早く反転してシュート！`
          ], seed);
        }
        appendLiveCommentary(minLabel, msg, '');
        if (!silent) {
          playSimSfx('sfx_kick', { volumeScale: 0.78 });
          if (typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer && typeof Stadium3DViewer.triggerMatchCrowdReaction === 'function') {
            Stadium3DViewer.triggerMatchCrowdReaction('shot', e.side);
          }
        }
      } else if (e.type === 'shot_miss') {
        const msg = e.overBar
          ? pickTpl([
              `惜しくもクロスバーの上へ越えていった！`,
              `わずかに枠の上！ ${sideLabel}、決定機を逃す。`
            ], seed)
          : (e.shotKind === 'fk'
            ? pickTpl([
                `壁を越えた一撃はわずかにポストの外側へ外れた！`,
                `惜しい！直接フリーキックは紙一重で枠を捉えきれず！`
              ], seed)
            : pickTpl([
                `わずかにゴールの枠を外れた！ 会場からため息が漏れる。`,
                `惜しくもポストの横を抜けてゴールキック。`,
                `シュートは枠を捉えきれず！ ${sideLabel}、あと一歩及ばず。`
              ], seed));
        appendLiveCommentary(minLabel, msg, '');
        if (!silent) {
          playSimSfx('sfx_crowd_groan', { delayMs: 40, volumeScale: 0.56 });
        }
      } else if (e.type === 'corner') {
        const msg = pickTpl([
          `${sideLabel}がコーナーキックを獲得。セットプレーのチャンス！`,
          `ボールはゴールラインを割り、${sideLabel}のコーナーキック。`,
          `${sideLabel}、コーナーからゴール前へ選手が集まる。`
        ], seed);
        appendLiveCommentary(minLabel, msg, '');
        if (!silent) playSimSfx('sfx_kick', { volumeScale: 0.45 });
      }
    }
  };
  const emitSimFullTimeCommentary = () => {
    emitSimCommentaryUpTo(totalSec + 1, true);
    if (typeof updateMatchMomentumBar === 'function') updateMatchMomentumBar(90);
    playSimSfx('sfx_whistle_long', { volumeScale: 0.9 });
    if (typeof appendLiveCommentary === 'function') {
      const hG = simResult.homeGoals != null ? simResult.homeGoals : 0;
      const aG = simResult.awayGoals != null ? simResult.awayGoals : 0;
      let ftMsg = `試合終了！ ${homeTeamName} ${hG} - ${aG} ${awayTeamName}`;
      if (hG === 0 && aG === 0) {
        ftMsg = `試合終了！ 緊迫のスコアレスドロー。${homeTeamName} 0 - 0 ${awayTeamName}`;
      } else if (hG === aG) {
        ftMsg = `試合終了！ 激戦は痛み分けのドロー。${homeTeamName} ${hG} - ${aG} ${awayTeamName}`;
      } else {
        const winnerName = hG > aG ? homeTeamName : awayTeamName;
        ftMsg = `試合終了！ ${winnerName}が勝利を収めた！ (${homeTeamName} ${hG} - ${aG} ${awayTeamName})`;
      }
      appendLiveCommentary("90'", ftMsg, 'ev-period');
    }
  };
  if (typeof matchLiveState !== 'undefined' && matchLiveState) {
    const simTimelineByMinute = {};
    const prio = { goal: 4, red: 3, save: 3, shot: 2, corner: 1 };
    for (const ev of allEvents) {
      const m = Math.max(1, Math.min(90, Number(ev.minute) || (Math.floor((Number(ev.t) || 0) / 60) + 1)));
      const prev = simTimelineByMinute[m];
      if (!prev || (prio[ev.type] || 0) > (prio[prev.type] || 0)) {
        simTimelineByMinute[m] = ev;
      }
    }
    if (typeof buildMatchMomentumBuckets === 'function') {
      const actualHomePoss = (typeof simResult.homePossession === 'number' && !Number.isNaN(simResult.homePossession))
        ? Math.max(22, Math.min(78, Math.round(simResult.homePossession)))
        : ((matchLiveState.matchData && typeof matchLiveState.matchData.homePossession === 'number') ? matchLiveState.matchData.homePossession : 50);
      matchLiveState.momentumBuckets = buildMatchMomentumBuckets({ isExtraTime: false, homePossession: actualHomePoss }, simTimelineByMinute, simResult);
      if (matchLiveState.matchData) {
        matchLiveState.matchData.momentumBuckets = matchLiveState.momentumBuckets;
      }
    }
    matchLiveState.momentumGoals = goalEvents.map(ev => {
      const sec = ev.t != null ? Number(ev.t) : Number(ev.minute || 0) * 60;
      const m = Math.max(1, Math.min(90, Number(ev.minute) || (Math.floor(sec / 60) + 1)));
      return { minute: m, t: sec, side: ev.side, bucketIdx: Math.max(0, Math.min(17, Math.floor((m - 1) / 5))) };
    });
    if (matchLiveState.matchData) {
      matchLiveState.matchData.momentumGoals = matchLiveState.momentumGoals;
    }
    matchLiveState.momentumReds = collectMomentumRedEvents(matchLiveState.matchData, simTimelineByMinute);
    if (matchLiveState.matchData) {
      matchLiveState.matchData.momentumReds = matchLiveState.momentumReds;
    }
    matchLiveState.etMomentumExpanded = false;
    if (typeof initMatchMomentumBar === 'function' && matchLiveState.matchData) {
      initMatchMomentumBar(matchLiveState.matchData);
    }
    if (typeof updateMatchMomentumBar === 'function') {
      updateMatchMomentumBar(0, 0);
    }
  }
  const pitchW = SimPitchEngine.PITCH_W || 105;
  const pitchH = SimPitchEngine.PITCH_H || 68;
  const updateClockText = (sec) => {
    const s = Math.max(0, Math.floor(sec));
    const minNum = Math.floor(s / 60);
    const mm = String(minNum).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    if (clockEl) clockEl.textContent = `${mm}:${ss}`;
    if (typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer && typeof Stadium3DViewer.updateMatchScoreboard === 'function') {
      Stadium3DViewer.updateMatchScoreboard({ clockText: `${mm}'` });
    }
  };
  let goalBannerTimer = null;
  const showSimGoalBanner = (side) => {
    if (goalBannerEl) {
      goalBannerEl.classList.add('hidden');
      goalBannerEl.textContent = '';
      goalBannerEl.style.background = '';
      goalBannerEl.style.backdropFilter = '';
      goalBannerEl.style.pointerEvents = '';
    }
  };

  const ball2dEl = typeof document !== 'undefined' ? document.getElementById('match-pitch-ball') : null;
  const renderSimFrameToPitch = (vf) => {
    if (!vf) return;
    const is2dMode = (typeof matchLiveState !== 'undefined' && matchLiveState && matchLiveState.pitchViewMode === '2d') || !canUse3dApply;
    if (!is2dMode && canUse3dApply) {
      Stadium3DViewer.applyMatchScriptFrame(vf);
      return;
    }
    if (ball2dEl && vf.ball) {
      const rawBx2d = Number(vf.ball.x);
      const rawBy2d = Number(vf.ball.y);
      const bx2d = Math.max(0, Math.min(100, Number.isFinite(rawBx2d) ? rawBx2d : 50));
      const by2d = Math.max(0, Math.min(100, Number.isFinite(rawBy2d) ? rawBy2d : 50));
      ball2dEl.style.left = `${bx2d.toFixed(2)}%`;
      ball2dEl.style.top = `${by2d.toFixed(2)}%`;
    }
    const sync2dTokens = (players, tokens) => {
      if (!Array.isArray(players) || !Array.isArray(tokens)) return;
      const len = Math.min(players.length, tokens.length);
      for (let i = 0; i < len; i++) {
        const p = players[i];
        const tk = tokens[i];
        if (!p || !tk || !tk.el) continue;
        tk.curX = p.x;
        tk.curY = p.y;
        tk.el.style.left = `${Math.max(2, Math.min(98, p.x)).toFixed(2)}%`;
        tk.el.style.top = `${Math.max(3, Math.min(97, p.y)).toFixed(2)}%`;
      }
    };
    if (typeof matchLiveState !== 'undefined' && matchLiveState) {
      sync2dTokens(vf.homePlayers, matchLiveState.homeBaseTokens);
      sync2dTokens(vf.awayPlayers, matchLiveState.awayBaseTokens);
    }
  };
  const finishSim90Minutes = () => {
    updateClockText(totalSec);
    if (scoreHomeEl && simResult.homeGoals != null) scoreHomeEl.textContent = String(simResult.homeGoals);
    if (scoreAwayEl && simResult.awayGoals != null) scoreAwayEl.textContent = String(simResult.awayGoals);
    if (typeof matchLiveState !== 'undefined' && matchLiveState) {
      matchLiveState.liveHomeScore = simResult.homeGoals != null ? simResult.homeGoals : 0;
      matchLiveState.liveAwayScore = simResult.awayGoals != null ? simResult.awayGoals : 0;
    }
    if (typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer && typeof Stadium3DViewer.updateMatchScoreboard === 'function') {
      Stadium3DViewer.updateMatchScoreboard({
        homeScore: simResult.homeGoals != null ? simResult.homeGoals : 0,
        awayScore: simResult.awayGoals != null ? simResult.awayGoals : 0,
        clockText: "90'"
      });
    }
    const mdEnd = (typeof matchLiveState !== 'undefined' && matchLiveState) ? matchLiveState.matchData : null;
    if (mdEnd && mdEnd.isExtraTime && typeof startExtraTimeFirstHalf === 'function') {
      emitSimCommentaryUpTo(totalSec + 1, true);
      stopSimPitchPlayback();
      playSimSfx('sfx_whistle_short', { volumeScale: 0.9 });
      matchLiveState.status = 'ET_BREAK_START';
      const autoRes = typeof appSettings !== 'undefined' && appSettings && Boolean(appSettings.autoHalftimeResume);
      if (autoRes) {
        if (typeof appendLiveCommentary === 'function') appendLiveCommentary("90'", '90分終了！決着がつかず延長戦（30分）へ突入します！', 'ev-period');
        startExtraTimeFirstHalf();
        return;
      }
      if (typeof appendLiveCommentary === 'function') appendLiveCommentary("90'", '90分終了！決着がつかず延長戦（30分）へ突入します！', 'ev-period');
      const htOverlay = document.getElementById('match-halftime-overlay');
      const htBadge = document.getElementById('match-halftime-badge');
      const htBtn = document.getElementById('btn-match-resume-second-half');
      const htScore = document.getElementById('halftime-score-display');
      const htStats = document.getElementById('halftime-stats-mini');
      const htDetails = document.getElementById('halftime-details');
      if (htBadge) htBadge.textContent = '90分終了　延長戦へ';
      if (htBtn) htBtn.textContent = '延長前半キックオフ';
      if (htScore) htScore.textContent = `${matchLiveState.liveHomeScore} - ${matchLiveState.liveAwayScore}`;
      if (htStats) htStats.textContent = '前後半15分ずつの延長戦を行います';
      if (htDetails && typeof buildHalftimeDetailsHtml === 'function') htDetails.innerHTML = buildHalftimeDetailsHtml(mdEnd);
      if (htOverlay) htOverlay.classList.remove('hidden');
      return;
    }
    if (mdEnd && mdEnd.pkHome != null && typeof startPenaltyShootoutStage === 'function') {
      emitSimCommentaryUpTo(totalSec + 1, true);
      stopSimPitchPlayback();
      playSimSfx('sfx_whistle_short', { volumeScale: 0.9 });
      if (typeof appendLiveCommentary === 'function') appendLiveCommentary("90'", '90分終了！勝敗はPK戦へ！', 'ev-period');
      startPenaltyShootoutStage();
      return;
    }
    emitSimFullTimeCommentary();
    const hFinal = simResult.homeGoals != null ? simResult.homeGoals : 0;
    const aFinal = simResult.awayGoals != null ? simResult.awayGoals : 0;
    const ftWinnerSide = hFinal > aFinal ? 'home' : (aFinal > hFinal ? 'away' : 'draw');
    stopSimPitchPlayback({ preserveFullTimePose: true, winnerSide: ftWinnerSide });
    if (typeof AppNative !== 'undefined' && AppNative && typeof AppNative.hapticNotification === 'function') {
      AppNative.hapticNotification('success');
    }
    if (typeof matchLiveState !== 'undefined' && matchLiveState) {
      matchLiveState.status = 'FULL_TIME';
    }
    const btnSkipEnd = typeof document !== 'undefined' ? document.getElementById('btn-match-skip-to-summary') : null;
    const btnFooterEnd = typeof document !== 'undefined' ? document.getElementById('btn-match-to-summary-footer') : null;
    if (btnSkipEnd) btnSkipEnd.classList.add('hidden');
    if (btnFooterEnd) btnFooterEnd.classList.remove('hidden');
    if (typeof options.onComplete === 'function') options.onComplete(simResult);
  };

  const step = (ts) => {
    const dtReal = Math.min(0.1, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;
    if (simHalftimePaused || _simPitchUserPaused) {
      return;
    }
    if (goalPreCelRoll > 0) {
      goalPreCelRoll -= dtReal;
      if (goalPreCelRoll <= 0) {
        goalPreCelRoll = 0;
        goalPauseRemaining = goalPendingPauseSec;
        goalPendingPauseSec = 0;
      }
    } else if (goalPauseRemaining > 0) {
      goalPauseRemaining -= dtReal;
      if (goalPauseRemaining <= 0) {
        goalPauseRemaining = 0;
        // セレブレーション終了：元のゴール配置へ引き戻さず、即座にオフセット解除＆キックオフ／次ハイライトへシームレス遷移
        if (typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer && typeof Stadium3DViewer.endMatchGoalFocus === 'function') {
          Stadium3DViewer.endMatchGoalFocus();
        }
        const postCelKickoffSec = lastGoalSimSec >= 0 ? Math.min(totalSec, lastGoalSimSec + 2.65) : simTimeSec;
        if (highlightMode && highlightWindows.length > 0 && activeWinIdx < highlightWindows.length) {
          const curWinDone = highlightWindows[activeWinIdx];
          if (curWinDone && postCelKickoffSec >= curWinDone[1] - 0.5) {
            // ウィンドウ終端に近い場合は中間フレームを挟まず次ハイライトへ直行
            activeWinIdx += 1;
            const nextWin = highlightWindows[activeWinIdx];
            const targetSec = nextWin ? nextWin[0] : totalSec;
            if (!simHalftimeHandled && curWinDone[1] < 45 * 60 && targetSec >= 45 * 60) {
              if (triggerSimHalftimeBreak(targetSec)) return;
            }
            const jumpSpan = Math.max(0, targetSec - postCelKickoffSec);
            const jumpDur = Math.max(0.32, Math.min(0.58, 0.28 + (jumpSpan / 1800) * 0.28));
            clockJumpState = { fromSec: postCelKickoffSec, toSec: targetSec, elapsed: 0, duration: jumpDur };
            lastFrameIdx = -1;
            _simPitchRafId = requestAnimationFrame(step);
            return;
          }
        }
        // キックオフ整列済みのフレームへ直接進める（その後キックオフ直前にホイッスルが鳴って再開）
        simTimeSec = Math.max(simTimeSec, postCelKickoffSec);
        lastFrameIdx = -1;
      } else {
        _simPitchRafId = requestAnimationFrame(step);
        return;
      }
    }
    if (clockJumpState) {
      if (lastCrowdLevel > 0) {
        lastCrowdLevel = 0;
        if (typeof SoundEngine !== 'undefined' && SoundEngine && typeof SoundEngine.setCrowdExcitement === 'function') {
          SoundEngine.setCrowdExcitement(0);
        }
      }
      clockJumpState.elapsed += dtReal;
      const pRaw = Math.min(1, clockJumpState.elapsed / clockJumpState.duration);
      // 終盤の減速で一瞬止まったように見えないよう緩やかな easeInOutQuad を使用
      const p = pRaw < 0.5 ? (2 * pRaw * pRaw) : (1 - Math.pow(-2 * pRaw + 2, 2) / 2);
      const curSec = clockJumpState.fromSec + (clockJumpState.toSec - clockJumpState.fromSec) * p;
      updateClockText(curSec);
      if (typeof updateMatchMomentumBar === 'function') {
        const jumpMin = Math.max(1, Math.min(90, Math.floor(curSec / 60) + 1));
        updateMatchMomentumBar(jumpMin, curSec);
      }
      if (pRaw < 1) {
        if (pitch3dWrapEl) {
          pitch3dWrapEl.style.transition = 'opacity 100ms ease';
          pitch3dWrapEl.style.opacity = '0.82';
        }
        if (simJumpPillEl) {
          const tgtTs = Math.max(0, Math.floor(clockJumpState.toSec));
          const mm = String(Math.floor(tgtTs / 60)).padStart(2, '0');
          const ss = String(tgtTs % 60).padStart(2, '0');
          simJumpPillEl.textContent = `>> ${mm}:${ss}`;
          simJumpPillEl.style.opacity = '1';
        }
        // ジャンプ中も早送りフレームを描画して3D画面が一瞬フリーズするのを防ぐ
        if (reusableVf && simResult.frames.length > 0 && ts - lastRenderTs >= 33) {
          const jfIdx = Math.min(simResult.frames.length - 1, Math.max(0, Math.floor(curSec / SimPitchEngine.DT)));
          const jf = simResult.frames[jfIdx];
          if (jf) {
            const isSh = (jf.t || 0) >= 45 * 60;
            if (reusableVf.ball && jf.ball) {
              const rbx = Math.max(-6, Math.min(106, (jf.ball[0] / pitchW) * 100));
              const rby = Math.max(-5, Math.min(105, (jf.ball[1] / pitchH) * 100));
              reusableVf.ball.x = isSh ? (100 - rbx) : rbx;
              reusableVf.ball.y = isSh ? (100 - rby) : rby;
              reusableVf.ball.z = Math.min(1.75, Math.max(0, Number(jf.ball[2]) || 0) * 0.245);
              if (!reusableVf.camera) reusableVf.camera = { mode: 'highlight', focusX: 50, focusY: 50 };
              reusableVf.camera.focusX = Math.max(0, Math.min(100, reusableVf.ball.x));
              reusableVf.camera.focusY = Math.max(0, Math.min(100, reusableVf.ball.y));
              reusableVf.camera.mode = 'highlight';
            }
            if (Array.isArray(jf.p)) {
              const syncFast = (list, offset) => {
                if (!Array.isArray(list)) return;
                for (let i = 0; i < list.length; i++) {
                  const pObj = list[i];
                  const pt = jf.p[offset + i];
                  if (pObj && pt) {
                    const rpx = Math.max(0, Math.min(100, (pt[0] / pitchW) * 100));
                    const rpy = Math.max(0, Math.min(100, (pt[1] / pitchH) * 100));
                    pObj.x = isSh ? (100 - rpx) : rpx;
                    pObj.y = isSh ? (100 - rpy) : rpy;
                    pObj.act = pt[2] || 'jog';
                    pObj.isActive = false;
                  }
                }
              };
              syncFast(reusableVf.homePlayers, 0);
              syncFast(reusableVf.awayPlayers, 11);
            }
            lastRenderTs = ts;
            renderSimFrameToPitch(reusableVf);
          }
        }
        _simPitchRafId = requestAnimationFrame(step);
        return;
      }
      // 完了時は return せずそのまま toSec のフレーム描画へフォールスルーして途切れをゼロにする
      simTimeSec = clockJumpState.toSec;
      while (nextGoalKickoffIdx < goalKickoffEvents.length && goalKickoffEvents[nextGoalKickoffIdx].sec <= simTimeSec) {
        nextGoalKickoffIdx++;
      }
      clockJumpState = null;
      lastFrameIdx = -1;
      lastRenderTs = 0;
      if (pitch3dWrapEl) {
        pitch3dWrapEl.style.opacity = '1';
      }
      if (simJumpPillEl) {
        simJumpPillEl.style.opacity = '0';
      }
    }

    if (highlightMode && highlightWindows.length > 0) {
      const curWin = highlightWindows[activeWinIdx];
      if (!curWin) {
        finishSim90Minutes();
        return;
      }
      const prevSimSec = simTimeSec;
      simTimeSec += dtReal * baseSpeed;
      if (!simHalftimeHandled && prevSimSec < 45 * 60 && simTimeSec >= 45 * 60) {
        if (triggerSimHalftimeBreak(null)) return;
      }
      // 安全弁：直前2.2秒以内にシュート発射中 or 非保持ボールが高速飛行中なら最大+2.4秒延長して決着まで絶対に見せる
      let holdMidFlight = false;
      if (simTimeSec > curWin[1] && goalPreCelRoll <= 0 && goalPendingPauseSec <= 0) {
        const capExt = (curWin._origEnd != null ? curWin._origEnd : (curWin._origEnd = curWin[1])) + 2.4;
        if (simTimeSec < Math.min(totalSec, capExt)) {
          const recentShotInFlight = allEvents.some(e => e && e.type === 'shot' && e.t != null && (simTimeSec - e.t) >= 0 && (simTimeSec - e.t) <= 2.2);
          const fNowIdx = Math.min(simResult.frames.length - 1, Math.max(0, Math.floor(simTimeSec / SimPitchEngine.DT)));
          const fNow = simResult.frames[fNowIdx];
          const fNxt = simResult.frames[Math.min(simResult.frames.length - 1, fNowIdx + 1)];
          const fastFreeBall = Boolean(fNow && fNxt && !fNow.holderId && fNow.ball && fNxt.ball && Math.hypot(fNxt.ball[0] - fNow.ball[0], fNxt.ball[1] - fNow.ball[1]) > 2.2);
          if (recentShotInFlight && fastFreeBall) holdMidFlight = true;
        }
      }
      if (simTimeSec > curWin[1] && !holdMidFlight && goalPreCelRoll <= 0 && goalPendingPauseSec <= 0) {
        activeWinIdx += 1;
        const nextWin = highlightWindows[activeWinIdx];
        const targetSec = nextWin ? nextWin[0] : totalSec;
        if (!simHalftimeHandled && curWin[1] < 45 * 60 && targetSec >= 45 * 60) {
          if (triggerSimHalftimeBreak(targetSec)) return;
        }
        const jumpSpan = Math.max(0, targetSec - curWin[1]);
        const jumpDur = Math.max(0.32, Math.min(0.58, 0.28 + (jumpSpan / 1800) * 0.28));
        clockJumpState = { fromSec: curWin[1], toSec: targetSec, elapsed: 0, duration: jumpDur };
        _simPitchRafId = requestAnimationFrame(step);
        return;
      }
    } else {
      simTimeSec += dtReal * baseSpeed;
      if (simTimeSec >= totalSec) {
        finishSim90Minutes();
        return;
      }
    }
    const frameIdx = Math.min(simResult.frames.length - 1, Math.floor(simTimeSec / SimPitchEngine.DT));
    const curFrame = simResult.frames[frameIdx];
    if (typeof updateMatchMomentumBar === 'function') {
      const liveMin = Math.max(1, Math.min(90, Math.floor(simTimeSec / 60) + 1));
      updateMatchMomentumBar(liveMin, simTimeSec);
    }
    if (frameIdx !== lastFrameIdx) {
      lastFrameIdx = frameIdx;
      if (curFrame) {
        applySimSubsUpTo(curFrame.t || 0, true);
        updateCrowdAnticipation(curFrame.t || 0, curFrame.ball, Boolean(curFrame.holderId));
        // ポスト直撃・セーブ・ブロック・シュート音とボール軌道を完全同期させるため毎フレーム(0.2s粒度)で発火
        emitSimCommentaryUpTo(curFrame.t || 0);
        const totalClockSec = Math.max(0, Math.floor(curFrame.t || 0));
        if (totalClockSec !== lastShownSec) {
          lastShownSec = totalClockSec;
          const mm = String(Math.floor(totalClockSec / 60)).padStart(2, '0');
          const ss = String(totalClockSec % 60).padStart(2, '0');
          if (clockEl) clockEl.textContent = `${mm}:${ss}`;
          const curMin = Math.max(1, Math.min(90, Math.floor(totalClockSec / 60) + 1));
          if (typeof updateMatchMomentumBar === 'function') {
            updateMatchMomentumBar(curMin, curFrame.t || 0);
          }
          if (typeof SoundEngine !== 'undefined' && SoundEngine && typeof SoundEngine.setCrowdMomentum === 'function') {
            const momArr = (typeof matchLiveState !== 'undefined' && matchLiveState && Array.isArray(matchLiveState.momentumBuckets))
              ? matchLiveState.momentumBuckets
              : null;
            const rawMom = momArr && momArr[curMin - 1] != null ? Number(momArr[curMin - 1]) : 0;
            const momNorm = Math.max(-1, Math.min(1, rawMom / 100));
            SoundEngine.setCrowdMomentum(momNorm, simCommHomeGoals - simCommAwayGoals);
          }
        }
        // ゴール後の再開キックオフ直前ホイッスル（0.2秒粒度で蹴り出し直前に発火）
        while (nextGoalKickoffIdx < goalKickoffEvents.length && goalKickoffEvents[nextGoalKickoffIdx].sec <= (curFrame.t || 0) + 0.01) {
          nextGoalKickoffIdx++;
          playSimSfx('sfx_whistle_short', { volumeScale: 0.85 });
        }
        // ゴール判定は毎フレーム（0.2秒粒度）で即座に検知し、ネットインと歓声・ネット揺れのズレを解消
        let hG = 0;
        let aG = 0;
        let lastGoalSide = null;
        let lastGoalEv = null;
        for (const ev of goalEvents) {
          const evSec = ev.t != null ? Number(ev.t) : Number(ev.minute || 0) * 60;
          if (evSec <= (curFrame.t || 0) + 0.01) {
            if (ev.side === 'home') hG++; else aG++;
            lastGoalSide = ev.side;
            lastGoalEv = ev;
          }
        }
        if (scoreHomeEl) scoreHomeEl.textContent = String(hG);
        if (scoreAwayEl) scoreAwayEl.textContent = String(aG);
        if (typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer && typeof Stadium3DViewer.updateMatchScoreboard === 'function') {
          Stadium3DViewer.updateMatchScoreboard({ homeScore: hG, awayScore: aG });
        }
        if (hG + aG > lastGoalCount) {
          emitSimCommentaryUpTo((curFrame.t || 0) + 0.05);
          if (typeof updateMatchMomentumBar === 'function') {
            const curMinGoal = Math.max(1, Math.min(90, Math.floor(totalClockSec / 60) + 1));
            updateMatchMomentumBar(curMinGoal, (curFrame.t || 0) + 0.05);
          }
          const prevTotalG = lastGoalCount;
          lastGoalCount = hG + aG;
          lastGoalSimSec = lastGoalEv && lastGoalEv.t != null ? Number(lastGoalEv.t) : (curFrame.t || 0);
          const gSide = lastGoalSide === 'away' ? 'away' : 'home';
          const gClub = mdClubs ? (gSide === 'home' ? mdClubs.homeClub : mdClubs.awayClub) : null;
          const gActorPlayer = lastGoalEv ? resolveSimActorPlayer(lastGoalEv) : null;
          const gActorName = lastGoalEv ? (resolveSimActorName(lastGoalEv) || (gSide === 'home' ? homeTeamName : awayTeamName)) : (gSide === 'home' ? homeTeamName : awayTeamName);
          const gIsHome = gSide === 'home';
          const gIsPlayer = Boolean(gClub && gClub.isPlayer);
          const gMin = lastGoalEv ? Math.max(1, Number(lastGoalEv.minute) || (Math.floor((lastGoalEv.t || 0) / 60) + 1)) : 1;
          const isDramaticGoal = prevTotalG === 0 || hG === aG || gMin >= 85;
          const curSpd = (typeof matchLiveState !== 'undefined' && matchLiveState) ? matchLiveState.speed : 2;
          const goalHoldMs = typeof computeGoalPresentationDurationMs === 'function'
            ? computeGoalPresentationDurationMs(curSpd, isDramaticGoal, gIsHome, gIsPlayer)
            : 4000;
          // 最初の0.45秒はネットイン＆GK着地を流し、その後セレブレーション余韻ホールドへ移行
          const preRollSec = 0.45;
          const totalGoalMs = goalHoldMs + Math.round(preRollSec * 1000);
          goalPreCelRoll = preRollSec;
          goalPendingPauseSec = Math.max(1.8, goalHoldMs / 1000);
          goalPauseRemaining = 0;
          if (typeof matchLiveState !== 'undefined' && matchLiveState) {
            matchLiveState.liveHomeScore = hG;
            matchLiveState.liveAwayScore = aG;
            matchLiveState.simGoalResumeFn = () => {
              goalPreCelRoll = 0;
              goalPendingPauseSec = 0;
              goalPauseRemaining = 0;
              if (typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer && typeof Stadium3DViewer.endMatchGoalFocus === 'function') {
                Stadium3DViewer.endMatchGoalFocus();
              }
            };
          }
          playSimSfx('sfx_kick', { volumeScale: 0.92 });
          playSimSfx('sfx_goal_cheer', {
            delayMs: 70,
            volumeScale: isDramaticGoal ? 1.12 : 1.0,
            isHomeGoal: gIsHome,
            isDramatic: isDramaticGoal
          });
          if (typeof AppNative !== 'undefined' && AppNative && typeof AppNative.hapticImpact === 'function') {
            AppNative.hapticImpact('heavy');
          }
          if (typeof presentMatchGoalSequence === 'function' && lastGoalEv) {
            presentMatchGoalSequence({
              side: gSide,
              minute: gMin,
              club: gClub,
              actor: gActorPlayer || { name: gActorName },
              goalType: lastGoalEv.shotKind || '',
              curved: Boolean(lastGoalEv.curved),
              afterHomeScore: hG,
              afterAwayScore: aG,
              durationMs: totalGoalMs,
              isDramaticFullscreen: false
            });
          } else {
            showSimGoalBanner(lastGoalSide);
          }
          if (typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer && typeof Stadium3DViewer.triggerMatchGoalFx === 'function') {
            const isSecondHalfGoal = (curFrame.t || 0) >= 45 * 60;
            const bx = (curFrame.ball && curFrame.ball[0] != null) ? (curFrame.ball[0] / pitchW) * 100 : (lastGoalSide === 'away' ? 0 : 100);
            const by = (curFrame.ball && curFrame.ball[1] != null) ? (curFrame.ball[1] / pitchH) * 100 : 50;
            const rawGx = (lastGoalEv && lastGoalEv.x != null) ? (lastGoalEv.x / pitchW) * 100 : bx;
            const rawGy = (lastGoalEv && lastGoalEv.y != null) ? (lastGoalEv.y / pitchH) * 100 : by;
            const gx = isSecondHalfGoal ? (100 - rawGx) : rawGx;
            const gy = isSecondHalfGoal ? (100 - rawGy) : rawGy;
            Stadium3DViewer.triggerMatchGoalFx(gx, gy, gSide, {
              number: gActorPlayer && gActorPlayer.squadNumber,
              name: gActorName,
              durationMs: totalGoalMs
            });
          }
        }
      }
    }
    if (reusableVf && curFrame) {
      const dtStep = SimPitchEngine.DT || 0.2;
      const nextIdx = Math.min(simResult.frames.length - 1, frameIdx + 1);
      const nextFrame = simResult.frames[nextIdx] || curFrame;
      const alpha = nextIdx > frameIdx ? Math.max(0, Math.min(1, (simTimeSec / dtStep) - frameIdx)) : 0;
      const isSecondHalfFrame = (curFrame.t || 0) >= 45 * 60;
      const signFlip = isSecondHalfFrame ? -1 : 1;
      const b0 = curFrame.ball;
      const b1 = nextFrame.ball || b0;
      const prevFrame = frameIdx > 0 ? simResult.frames[frameIdx - 1] : null;
      const next2Frame = (nextIdx + 1 < simResult.frames.length) ? simResult.frames[nextIdx + 1] : null;
      const isKickReleaseStep = Boolean(curFrame.holderId != null && nextFrame.holderId == null);
      if (reusableVf.ball && b0) {
        const dx1 = b1[0] - b0[0];
        const dy1 = b1[1] - b0[1];
        const ballStepDist = Math.hypot(dx1, dy1);
        const isBallTeleport = ballStepDist > 18.0;
        let interpX = b0[0];
        let interpY = b0[1];
        let instVx = 0;
        let instVy = 0;
        let rawBz = Math.max(0, b0[2] || 0);
        if (!isBallTeleport && nextIdx > frameIdx) {
          const u = alpha;
          const bPrev = prevFrame && prevFrame.ball;
          const bNext = next2Frame && next2Frame.ball;
          const isFlyingSeg = (curFrame.holderId == null || isKickReleaseStep) && ballStepDist > 0.15;
          if (isFlyingSeg) {
            // 水平XY: 滑らかな曲線(Catmull-Rom Hermite)補間（急反射・バウンド・キック時は自動で直線端へフォールバックしオーバーシュートゼロ）
            let mx0 = dx1, my0 = dy1;
            if (bPrev && prevFrame.holderId == null && curFrame.holderId == null) {
              const dx0 = b0[0] - bPrev[0], dy0 = b0[1] - bPrev[1];
              const d0 = Math.hypot(dx0, dy0);
              if (d0 > 0.15 && d0 <= 18.0) {
                const cos0 = (dx0 * dx1 + dy0 * dy1) / (d0 * ballStepDist);
                if (cos0 > 0.45 && Math.abs(ballStepDist - d0) < Math.max(2.8, ballStepDist * 0.65)) {
                  mx0 = 0.5 * (dx0 + dx1);
                  my0 = 0.5 * (dy0 + dy1);
                }
              }
            }
            let mx1 = dx1, my1 = dy1;
            if (bNext && nextFrame.holderId == null) {
              const dx2 = bNext[0] - b1[0], dy2 = bNext[1] - b1[1];
              const d2 = Math.hypot(dx2, dy2);
              if (d2 > 0.15 && d2 <= 18.0) {
                const cos1 = (dx1 * dx2 + dy1 * dy2) / (ballStepDist * d2);
                if (cos1 > 0.45 && Math.abs(d2 - ballStepDist) < Math.max(2.8, ballStepDist * 0.65)) {
                  mx1 = 0.5 * (dx1 + dx2);
                  my1 = 0.5 * (dy1 + dy2);
                }
              }
            }
            const u2 = u * u, u3 = u2 * u;
            const h00 = 2 * u3 - 3 * u2 + 1;
            const h10 = u3 - 2 * u2 + u;
            const h01 = -2 * u3 + 3 * u2;
            const h11 = u3 - u2;
            interpX = h00 * b0[0] + h10 * mx0 + h01 * b1[0] + h11 * mx1;
            interpY = h00 * b0[1] + h10 * my0 + h01 * b1[1] + h11 * my1;
            const dh00 = 6 * u2 - 6 * u;
            const dh10 = 3 * u2 - 4 * u + 1;
            const dh01 = -6 * u2 + 6 * u;
            const dh11 = 3 * u2 - 2 * u;
            instVx = (dh00 * b0[0] + dh10 * mx0 + dh01 * b1[0] + dh11 * mx1) / dtStep;
            instVy = (dh00 * b0[1] + dh10 * my0 + dh01 * b1[1] + dh11 * my1) / dtStep;
          } else {
            interpX = b0[0] + dx1 * u;
            interpY = b0[1] + dy1 * u;
            instVx = dx1 / dtStep;
            instVy = dy1 / dtStep;
          }
          // 高さZ: 厳密なニュートン重力・多段バウンド解析解（g=9.8, 反発係数e=0.58）で自然法則通りの落下加速とV字バウンドを完全再現
          const z0 = Math.max(0, b0[2] || 0);
          const z1 = Math.max(0, b1[2] || 0);
          const hasVz0 = (!isKickReleaseStep) && (curFrame.holderId == null) && (b0.length >= 5) && (b0[4] != null);
          const evalExactZ = (startZ, startVz, elapsed) => {
            const g = 9.8;
            const e = 0.58;
            const minV = 0.95;
            let z = Math.max(0, startZ);
            let vz = startVz;
            let rem = elapsed;
            for (let it = 0; it < 5 && rem > 1e-6; it++) {
              if (z <= 1e-6 && vz <= 1e-6) return 0;
              const disc = Math.max(0, vz * vz + 2 * g * z);
              const tHit = (vz + Math.sqrt(disc)) / g;
              if (rem < tHit) {
                return Math.max(0, z + vz * rem - 0.5 * g * rem * rem);
              }
              const vImp = Math.sqrt(disc);
              rem -= tHit;
              z = 0;
              if (vImp > minV) {
                vz = vImp * e;
              } else {
                return 0;
              }
            }
            return Math.max(0, z);
          };
          const tau = u * dtStep;
          if (hasVz0 && (z0 > 0.004 || Math.abs(b0[4]) > 0.04)) {
            const vz0 = Number(b0[4]) || 0;
            const predEnd = evalExactZ(z0, vz0, dtStep);
            const predNow = evalExactZ(z0, vz0, tau);
            // 途中のブロック・トラップ等で終端高さが物理軌道から逸れた時だけ緩やかに終端整合
            const endErr = z1 - predEnd;
            rawBz = Math.max(0, Math.abs(endErr) > 0.14 ? (predNow + endErr * u) : predNow);
          } else if (isKickReleaseStep && ballStepDist > 0.25 && (z0 > 0.004 || z1 > 0.004)) {
            // 蹴り出し・投げ出し直後の0.2秒間のみ、発射初速の放物線 (z0 + vz*tau - 0.5*g*tau^2) を評価
            const vzLaunch = (z1 - z0 + 0.5 * 9.8 * dtStep * dtStep) / dtStep;
            rawBz = evalExactZ(z0, vzLaunch, tau);
          } else {
            // 保持中・セットプレー待機・拾い上げ区間は偽放物線を絶対に足さず線形遷移
            rawBz = Math.max(0, z0 + (z1 - z0) * u);
          }
        }
        const rawBx = Math.max(-6, Math.min(106, (interpX / pitchW) * 100));
        const rawBy = Math.max(-5, Math.min(105, (interpY / pitchH) * 100));
        const goalHalfY = 3.66;
        const inGoalNetRange = (interpX <= 0.05 || interpX >= pitchW - 0.05)
          && interpY >= (pitchH * 0.5 - goalHalfY - 0.45)
          && interpY <= (pitchH * 0.5 + goalHalfY + 0.45);
        const isGoalPhaseNow = Boolean(
          goalPreCelRoll > 0 || goalPauseRemaining > 0
          || (lastGoalSimSec >= 0 && (curFrame.t || 0) >= lastGoalSimSec - 0.05 && (curFrame.t || 0) <= lastGoalSimSec + 2.65)
        );
        reusableVf.ball.x = isSecondHalfFrame ? (100 - rawBx) : rawBx;
        reusableVf.ball.y = isSecondHalfFrame ? (100 - rawBy) : rawBy;
        reusableVf.ball.z = Math.min(2.45, rawBz * 0.245);
        reusableVf.ball.isHeld = Boolean(curFrame.holderId != null && !isKickReleaseStep);
        reusableVf.ball.isGoal = Boolean(inGoalNetRange && isGoalPhaseNow);
        reusableVf.ball.isTeleport = isBallTeleport;
        reusableVf.ball.touchId = curFrame.touchId || null;
        reusableVf.ball.showTrail = false;
        reusableVf.ball.isHeavyStrike = Boolean(isKickReleaseStep && Math.hypot(instVx, instVy) > 26.5);
        reusableVf.ball.vx = isBallTeleport ? 0 : (instVx / pitchW) * 100 * signFlip;
        reusableVf.ball.vy = isBallTeleport ? 0 : (instVy / pitchH) * 100 * signFlip;
        reusableVf.ball.spin = (b0.length >= 4 && b0[3] != null) ? Number(b0[3]) : 0;
        if (!reusableVf.camera) reusableVf.camera = { mode: 'highlight', focusX: 50, focusY: 50 };
        reusableVf.camera.focusX = Math.max(0, Math.min(100, reusableVf.ball.x));
        reusableVf.camera.focusY = Math.max(0, Math.min(100, reusableVf.ball.y));
        const inBoxZone = reusableVf.camera.focusX < 28 || reusableVf.camera.focusX > 72;
        reusableVf.camera.mode = inBoxZone ? 'box' : 'highlight';
      }
      if (Array.isArray(curFrame.p)) {
        const isStrikeAct = (a) => (a === 'kick' || a === 'long_kick' || a === 'curve_kick' || a === 'header' || a === 'volley' || a === 'acrobatic_volley' || a === 'chip' || a === 'power_long' || a === 'one_touch' || a === 'through_pass' || a === 'pinpoint_cross' || a === 'low_punt');
        const updateSide = (list, offset, metaList) => {
          if (!Array.isArray(list)) return;
          for (let i = 0; i < list.length; i++) {
            const idx = offset + i;
            const pObj = list[i];
            const p0 = curFrame.p[idx];
            const p1 = (nextFrame.p && nextFrame.p[idx]) || p0;
            const p2 = (next2Frame && next2Frame.p && next2Frame.p[idx]) || p1;
            if (pObj && p0) {
              const pStepDist = Math.hypot((p1[0] - p0[0]), (p1[1] - p0[1]));
              const pAlpha = pStepDist > 6.5 ? 0 : alpha;
              const rawPx = Math.max(-4, Math.min(104, ((p0[0] + (p1[0] - p0[0]) * pAlpha) / pitchW) * 100));
              const rawPy = Math.max(-4, Math.min(104, ((p0[1] + (p1[1] - p0[1]) * pAlpha) / pitchH) * 100));
              pObj.x = isSecondHalfFrame ? (100 - rawPx) : rawPx;
              pObj.y = isSecondHalfFrame ? (100 - rawPy) : rawPy;
              pObj.vx = pStepDist > 6.5 ? 0 : (((p1[0] - p0[0]) / dtStep) / pitchW) * 100 * signFlip;
              pObj.vy = pStepDist > 6.5 ? 0 : (((p1[1] - p0[1]) / dtStep) / pitchH) * 100 * signFlip;
              const curAct = p0[2] || 'idle';
              const nextAct = (p1 && p1[2]) ? p1[2] : 'idle';
              const next2Act = (p2 && p2[2]) ? p2[2] : 'idle';
              const m = metaList && metaList[i];
              const isKickingNow = isKickReleaseStep && Boolean(m && curFrame.holderId === m.id) && !isStrikeAct(curAct) && isStrikeAct(nextAct) && pStepDist <= 6.5;
              const doWindupNext = !isKickingNow && !isStrikeAct(curAct) && isStrikeAct(nextAct) && pStepDist <= 6.5 && alpha > 0.12;
              const doWindup2 = !isKickingNow && !doWindupNext && !isStrikeAct(curAct) && !isStrikeAct(nextAct) && isStrikeAct(next2Act) && Boolean(m && curFrame.holderId === m.id) && pStepDist <= 6.5 && alpha > 0.05;
              pObj.act = isKickingNow ? nextAct : curAct;
              pObj.preKickAct = doWindupNext ? nextAct : (doWindup2 ? next2Act : null);
              pObj.preKickAlpha = doWindupNext ? Math.min(1, (alpha - 0.12) / 0.88) : (doWindup2 ? Math.min(1, (alpha - 0.05) / 0.95) : 0);
              if (isKickingNow && p1 && p1.length >= 5 && p1[3] != null) {
                pObj.faceX = p1[3] * signFlip;
                pObj.faceY = p1[4] * signFlip;
              } else if (p0.length >= 5 && p0[3] != null) {
                pObj.faceX = p0[3] * signFlip;
                pObj.faceY = p0[4] * signFlip;
              } else if (doWindupNext && p1 && p1.length >= 5 && p1[3] != null) {
                pObj.faceX = p1[3] * signFlip;
                pObj.faceY = p1[4] * signFlip;
              } else if (doWindup2 && p2 && p2.length >= 5 && p2[3] != null) {
                pObj.faceX = p2[3] * signFlip;
                pObj.faceY = p2[4] * signFlip;
              } else {
                pObj.faceX = null;
                pObj.faceY = null;
              }
              pObj.isActive = Boolean(m && curFrame.holderId === m.id && !isKickReleaseStep);
              const isReleaseKicker = Boolean(m && (isKickingNow || (curFrame.holderId === m.id && isKickReleaseStep)));
              pObj.isDirectTouch = Boolean(m && ((curFrame.touchId != null && curFrame.touchId === m.id) || isReleaseKicker));
            }
          }
        };
        updateSide(reusableVf.homePlayers, 0, simResult.homeMeta);
        updateSide(reusableVf.awayPlayers, 11, simResult.awayMeta);
      }
      lastRenderTs = ts;
      renderSimFrameToPitch(reusableVf);
    }
    _simPitchRafId = requestAnimationFrame(step);
  };
  _simPitchUserPaused = false;
  _simPitchPauseToggleFn = () => {
    if (simHalftimePaused) return false;
    _simPitchUserPaused = !_simPitchUserPaused;
    if (_simPitchUserPaused) {
      if (_simPitchRafId) {
        cancelAnimationFrame(_simPitchRafId);
        _simPitchRafId = null;
      }
      lastCrowdLevel = 0;
      if (typeof SoundEngine !== 'undefined' && SoundEngine && typeof SoundEngine.setCrowdExcitement === 'function') {
        SoundEngine.setCrowdExcitement(0);
      }
      syncMatchPauseButtonUi(true, true);
    } else {
      syncMatchPauseButtonUi(false, true);
      lastTs = performance.now();
      _simPitchRafId = requestAnimationFrame(step);
    }
    return _simPitchUserPaused;
  };
  syncMatchPauseButtonUi(false, true);
  _simPitchRafId = requestAnimationFrame(step);
  return simResult;
}
