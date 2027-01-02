'use strict';

/**
 * models.js - 選手・スタッフ生成、適性・OVR・市場価値算出、成長/引退計算、最適編成アルゴリズム、人件費/予算計算
 * data.js / avatar.js の後に読み込まれ、competitions.js / main.js から参照されるドメインモデル層
 */

// 選手ID採番カウンタ（セーブ＆ロード・新規ゲーム初期化とグローバル共有）
let playerIdCounter = 1;

// ==========================================================================
// 1. 監督（ヘッドコーチ）・指導陣生成 ＆ 効果・信頼度計算
// ==========================================================================

/**
 * 監督オブジェクトの生成（完全架空名ジェネレーターによる動的命名）
 */
function getStaffStatRank(val) {
  const v = typeof val === 'number' ? val : 68;
  if (v >= 88) return 'S';
  if (v >= 78) return 'A';
  if (v >= 68) return 'B';
  if (v >= 58) return 'C';
  if (v >= 48) return 'D';
  return 'E';
}

function inferManagerRankFromWage(wage = 70) {
  if (wage >= 110) return 'S';
  if (wage >= 80) return 'A';
  if (wage >= 55) return 'B';
  if (wage >= 36) return 'C';
  if (wage >= 24) return 'D';
  return 'E';
}

function ensureManagerRankAndStats(mgr, focusHint = null) {
  if (!mgr || typeof mgr !== 'object') return mgr;
  if (!mgr.rank || !['S', 'A', 'B', 'C', 'D', 'E'].includes(mgr.rank)) {
    mgr.rank = inferManagerRankFromWage(mgr.weeklyWage || 70);
  }
  const baseRange = mgr.rank === 'S'
    ? [78, 92]
    : (mgr.rank === 'A' ? [68, 84] : (mgr.rank === 'B' ? [56, 76] : (mgr.rank === 'C' ? [46, 66] : (mgr.rank === 'D' ? [42, 58] : [35, 50]))));
  if (!mgr.stats || typeof mgr.stats !== 'object') {
    const pick = () => randInt(baseRange[0], baseRange[1]);
    const stats = { tactics: pick(), motivation: pick(), development: pick(), discipline: pick() };
    const focus = focusHint || mgr.focus || ['tactics', 'motivation', 'development', 'discipline'][randInt(0, 3)];
    if (stats[focus] !== undefined) {
      stats[focus] = clamp(stats[focus] + randInt(6, 10), 45, 99);
    }
    mgr.stats = stats;
  } else {
    ['tactics', 'motivation', 'development', 'discipline'].forEach(k => {
      if (typeof mgr.stats[k] !== 'number') mgr.stats[k] = randInt(baseRange[0], baseRange[1]);
    });
  }
  if (!mgr.specialty) {
    const entries = Object.entries(mgr.stats);
    entries.sort((a, b) => b[1] - a[1]);
    const topKey = entries[0] ? entries[0][0] : 'tactics';
    const labels = { tactics: '戦術の鬼', motivation: '人心掌握', development: '育成の名匠', discipline: '規律重視' };
    mgr.specialty = labels[topKey] || 'バランス型';
  }
  return mgr;
}

function getManagerRankEffects(manager) {
  if (!manager) {
    return { minReputation: 0, buffPerMatch: 0.01, highTrustBonus: 0.005, youthGrowthBonus: 0, allGrowthBonus: 0, fatigueMult: 1.0 };
  }
  ensureManagerRankAndStats(manager);
  const st = manager.stats || { tactics: 70, motivation: 70, development: 70, discipline: 70 };
  const avgStat = (st.tactics + st.motivation + st.development + st.discipline) / 4;
  const minReputation = avgStat >= 85 ? 6200 : (avgStat >= 77 ? 4500 : 0);
  const tacRank = getStaffStatRank(st.tactics);
  const motRank = getStaffStatRank(st.motivation);
  const devRank = getStaffStatRank(st.development);
  const buffPerMatch = tacRank === 'S' ? 0.036 : (tacRank === 'A' ? 0.027 : (tacRank === 'B' ? 0.018 : 0.011));
  const highTrustBonus = motRank === 'S' ? 0.016 : (motRank === 'A' ? 0.011 : 0.007);
  const youthGrowthBonus = devRank === 'S' ? 0.35 : (devRank === 'A' ? 0.24 : (devRank === 'B' ? 0.14 : 0.06));
  const allGrowthBonus = avgStat >= 84 ? 0.20 : (avgStat >= 76 ? 0.10 : 0);
  const discMult = clamp(1.0 - Math.max(0, (st.discipline - 65) * 0.003), 0.90, 1.0);
  return {
    minReputation,
    buffPerMatch,
    highTrustBonus,
    youthGrowthBonus,
    allGrowthBonus,
    fatigueMult: discMult
  };
}

function createManager(def, clubId = null, usedNames = null) {
  const mgrModel = (typeof MANAGER_PATTERN_MODEL !== 'undefined' && MANAGER_PATTERN_MODEL) ? MANAGER_PATTERN_MODEL : null;
  const pickWeightedKey = (probMap, fallback) => {
    if (!probMap || typeof probMap !== 'object') return fallback;
    const entries = Object.entries(probMap).filter(([, v]) => typeof v === 'number' && v > 0);
    if (entries.length === 0) return fallback;
    const total = entries.reduce((s, [, v]) => s + v, 0);
    let r = Math.random() * total;
    for (const [k, v] of entries) {
      r -= v;
      if (r <= 0) return k;
    }
    return entries[entries.length - 1][0];
  };

  let age = def.age;
  if (!age) {
    if (mgrModel && mgrModel.ageStats) {
      const u1 = Math.max(1e-7, Math.random());
      const u2 = Math.random();
      const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
      age = clamp(Math.round(mgrModel.ageStats.meanActiveAge + z * mgrModel.ageStats.stdActiveAge), mgrModel.ageStats.minAge || 34, mgrModel.ageStats.maxAge || 68);
    } else {
      age = randInt(44, 62);
    }
  }
  const nat = def.nationality || 'England';
  const genKey = age < 45 ? 'young' : (age <= 56 ? 'prime' : 'veteran');
  const preferredFormation = def.preferredFormation || (mgrModel && mgrModel.formationByGeneration
    ? pickWeightedKey(mgrModel.formationByGeneration[genKey], '4-3-3')
    : '4-3-3');
  const preferredTactic = def.preferredTactic || (mgrModel && mgrModel.tacticByRegion
    ? pickWeightedKey(mgrModel.tacticByRegion[nat] || mgrModel.tacticByRegion.default, 'possession')
    : 'possession');
  const nameData = typeof generateRandomStaffName === 'function'
    ? generateRandomStaffName(nat, usedNames)
    : { displayName: `M. Staff`, fullName: `Manager Staff` };

  const genes = typeof generateAvatarData === 'function' ? generateAvatarData(nat, age) : null;
  if (genes) {
    if (Math.random() < 0.6) genes.facialHair = 'beard';
    if (Math.random() < 0.4) genes.accessories = 'glasses';
  }
  const rank = def.rank || inferManagerRankFromWage(def.weeklyWage || 80);
  const mgr = {
    id: 'mgr_' + Math.random().toString(36).substr(2, 8),
    name: nameData.displayName,
    fullName: nameData.fullName,
    nationality: nat,
    age: age,
    rank,
    focus: def.focus || null,
    preferredFormation,
    preferredTactic,
    stats: def.stats ? { ...def.stats } : null,
    trust: typeof def.trust === 'number' ? def.trust : 80,
    interventionStreak: 0,
    weeklyWage: def.weeklyWage || 80,
    contractYears: typeof def.contractYears === 'number' ? def.contractYears : 3,
    bio: def.bio || '現代的な戦術眼と指導力でチームを牽引する指揮官。',
    avatarData: genes
  };
  return ensureManagerRankAndStats(mgr, def.focus || null);
}

/**
 * 監督の解任違約金を計算（契約残り年数 × 年俸の40%）
 */
function getManagerBuyoutFee(manager) {
  if (!manager) return 0;
  const annual = (manager.weeklyWage || 80) * 52;
  const years = typeof manager.contractYears === 'number' ? Math.max(0, manager.contractYears) : 1;
  return years === 0 ? 0 : Math.max(150, Math.round(annual * 0.40 * years));
}

/**
 * コーチの解任・途中交代違約金を計算（契約残り年数 × 年俸の40%、満了時は£0）
 */
function getCoachBuyoutFee(coach) {
  if (!coach) return 0;
  const annual = (coach.weeklyWage || 20) * 52;
  const years = (typeof coach.contractYears === 'number' && !Number.isNaN(coach.contractYears))
    ? Math.max(0, coach.contractYears)
    : 1;
  return years === 0 ? 0 : Math.max(50, Math.round(annual * 0.40 * years));
}

function ensureCoachStats(coach, focusHint = null) {
  if (!coach || typeof coach !== 'object') return coach;
  const r = coach.rank || 'B';
  const baseRange = r === 'S'
    ? [78, 92]
    : (r === 'A' ? [68, 86] : (r === 'B' ? [56, 76] : (r === 'C' ? [45, 66] : (r === 'D' ? [40, 56] : [35, 48]))));
  if (!coach.stats || typeof coach.stats !== 'object') {
    const pick = () => randInt(baseRange[0], baseRange[1]);
    const stats = { coaching: pick(), youthDev: pick(), analysis: pick() };
    const focus = focusHint || coach.focus || ['coaching', 'youthDev', 'analysis'][randInt(0, 2)];
    if (stats[focus] !== undefined) {
      stats[focus] = clamp(stats[focus] + randInt(7, 10), 45, 99);
    }
    coach.stats = stats;
  } else {
    ['coaching', 'youthDev', 'analysis'].forEach(k => {
      if (typeof coach.stats[k] !== 'number') coach.stats[k] = randInt(baseRange[0], baseRange[1]);
    });
  }
  if (!coach.specialty) {
    const entries = Object.entries(coach.stats).sort((a, b) => b[1] - a[1]);
    const topKey = entries[0] ? entries[0][0] : 'coaching';
    const labels = { coaching: '実戦指導型', youthDev: '若手育成型', analysis: '戦術分析型' };
    coach.specialty = labels[topKey] || 'バランス型';
  }
  if (typeof coach.contractYears !== 'number' || Number.isNaN(coach.contractYears)) {
    coach.contractYears = 2;
  }
  return coach;
}

function createCoach(def, category, usedNames = null) {
  const roleLabels = {
    attacking: 'オフェンス',
    defending: 'ディフェンス',
    goalkeeping: 'GK',
    fitness: 'フィジカル'
  };
  const roleLabel = roleLabels[category] || category;
  const nat = def.nationality || 'England';
  const age = def.age || randInt(40, 58);
  const nameData = typeof generateRandomStaffName === 'function'
    ? generateRandomStaffName(nat, usedNames)
    : { displayName: `C. Coach`, fullName: `Coach Staff` };

  const coach = {
    id: `coach_${category}_${Math.random().toString(36).substr(2, 9)}`,
    name: nameData.displayName,
    fullName: nameData.fullName,
    category,
    roleLabel,
    rank: def.rank || 'B',
    focus: def.focus || null,
    stats: def.stats ? { ...def.stats } : null,
    tag: roleLabel,
    nationality: nat,
    age,
    weeklyWage: def.weeklyWage || 20,
    contractYears: typeof def.contractYears === 'number' ? def.contractYears : randInt(2, 3),
    bio: def.bio || '熱心な指導で選手の能力を最大化する専門コーチ。',
    avatarData: null
  };
  return ensureCoachStats(coach, def.focus || null);
}

function createInitialCoaches(isPlayer = false, usedNames = null) {
  return {
    attacking: [ createCoach(COACHES_DATABASE.attacking[0], 'attacking', usedNames) ],
    defending: [ createCoach(COACHES_DATABASE.defending[0], 'defending', usedNames) ],
    goalkeeping: createCoach(COACHES_DATABASE.goalkeeping[0], 'goalkeeping', usedNames),
    fitness: createCoach(COACHES_DATABASE.fitness[0], 'fitness', usedNames)
  };
}

function ensureClubCoaches(club) {
  if (!club) return;
  if (!club.coaches || typeof club.coaches !== 'object') {
    club.coaches = createInitialCoaches(club.isPlayer);
    return;
  }
  if (!Array.isArray(club.coaches.attacking)) club.coaches.attacking = [];
  if (!Array.isArray(club.coaches.defending)) club.coaches.defending = [];
  if (club.coaches.goalkeeping === undefined) club.coaches.goalkeeping = null;
  if (club.coaches.fitness === undefined) club.coaches.fitness = null;
  club.coaches.attacking.forEach(c => { if (c) ensureCoachStats(c); });
  club.coaches.defending.forEach(c => { if (c) ensureCoachStats(c); });
  if (club.coaches.goalkeeping) ensureCoachStats(club.coaches.goalkeeping);
  if (club.coaches.fitness) ensureCoachStats(club.coaches.fitness);
}

function getClubCoachingStaffWeeklyWage(club) {
  if (!club || !club.coaches) return 0;
  let total = 0;
  if (Array.isArray(club.coaches.attacking)) {
    club.coaches.attacking.forEach(c => { if (c) total += (c.weeklyWage || 0); });
  }
  if (Array.isArray(club.coaches.defending)) {
    club.coaches.defending.forEach(c => { if (c) total += (c.weeklyWage || 0); });
  }
  if (club.coaches.goalkeeping) {
    total += (club.coaches.goalkeeping.weeklyWage || 0);
  }
  if (club.coaches.fitness) {
    total += (club.coaches.fitness.weeklyWage || 0);
  }
  return total;
}

function getClubCoachingEffects(club) {
  if (!club || !club.coaches) {
    return { attMult: 1.0, defSuppression: 1.0, gkSaveBonus: 1.0, staDrainMult: 1.0, injuryProbMult: 1.0, analysisBonus: 0, youthDevBonus: 0 };
  }
  const calcCoachPower = (c) => {
    if (!c) return 0;
    ensureCoachStats(c);
    const cVal = (c.stats && typeof c.stats.coaching === 'number') ? c.stats.coaching : 70;
    const cRk = getStaffStatRank(cVal);
    const rankBase = cRk === 'S' ? 0.95 : (cRk === 'A' ? 0.80 : (cRk === 'B' ? 0.58 : 0.36));
    const statBonus = Math.max(0, (cVal - 60) * 0.006);
    return rankBase + statBonus;
  };
  let attScore = 0;
  (club.coaches.attacking || []).forEach(c => { attScore += calcCoachPower(c); });

  let defScore = 0;
  (club.coaches.defending || []).forEach(c => { defScore += calcCoachPower(c); });

  let gkScore = club.coaches.goalkeeping ? calcCoachPower(club.coaches.goalkeeping) : 0;
  let fitScore = club.coaches.fitness ? calcCoachPower(club.coaches.fitness) : 0;

  const allCoaches = [
    ...(club.coaches.attacking || []),
    ...(club.coaches.defending || []),
    club.coaches.goalkeeping,
    club.coaches.fitness
  ].filter(Boolean);
  let analysisSum = 0;
  let youthDevSum = 0;
  allCoaches.forEach(c => {
    ensureCoachStats(c);
    analysisSum += (c.stats && c.stats.analysis) || 65;
    youthDevSum += (c.stats && c.stats.youthDev) || 65;
  });
  const avgAnalysis = allCoaches.length > 0 ? analysisSum / allCoaches.length : 65;
  const avgYouthDev = allCoaches.length > 0 ? youthDevSum / allCoaches.length : 65;

  return {
    attMult: 1.0 + attScore * 0.05,
    defSuppression: Math.max(0.75, 1.0 - defScore * 0.05),
    gkSaveBonus: Math.max(0.80, 1.0 - gkScore * 0.07),
    staDrainMult: Math.max(0.60, 1.0 - fitScore * 0.20),
    injuryProbMult: Math.max(0.40, 1.0 - fitScore * 0.35),
    analysisBonus: Math.max(0, (avgAnalysis - 65) * 0.015),
    youthDevBonus: Math.max(0, (avgYouthDev - 65) * 0.012)
  };
}

/**
 * 試合終了時の監督信頼度（Trust）更新および現場介入トレードオフ
 */
function updateManagerTrustAfterMatch(club, won, drawn) {
  if (!club || !club.manager) return;
  const mgr = club.manager;
  const isFormMatch = club.formation === mgr.preferredFormation;
  const isTacticMatch = normalizeTacticKey(club.tactic) === normalizeTacticKey(mgr.preferredTactic);
  const isIntervention = !isFormMatch || !isTacticMatch;
  const isDelegated = Boolean(club.isPlayer && gameState.managerDelegationEnabled && !isIntervention);

  let delta = 0;
  if (isDelegated) {
    mgr.interventionStreak = 0;
    delta = won ? 4 : (drawn ? 2 : -1);
  } else if (!isIntervention) {
    mgr.interventionStreak = 0;
    delta = won ? 3 : (drawn ? 1 : -1);
  } else {
    mgr.interventionStreak = (mgr.interventionStreak || 0) + 1;
    const streakPenalty = mgr.interventionStreak >= 3 ? 2 : (mgr.interventionStreak >= 2 ? 1 : 0);
    if (won) {
      delta = 1;
    } else if (drawn) {
      delta = -1 - Math.min(1, streakPenalty);
    } else {
      delta = -3 - streakPenalty;
    }
    if (club.isPlayer && !won && mgr.interventionStreak >= 2 && typeof addDailyLog === 'function') {
      addDailyLog(`【現場との軋轢】${mgr.name}監督がフロント主導の戦術指定（得意哲学と相違）に対する不満を漏らしています。`);
    }
  }

  mgr.trust = Math.max(0, Math.min(100, (mgr.trust ?? 80) + delta));
  if (club.isPlayer && mgr.trust <= 10 && !gameState.isSeasonOver) {
    gameState.pendingManagerCrisis = true;
  }
}

/**
 * 監督一任モードがONの際、監督の得意陣形・戦術へ同期し、疲労・負傷を考慮したローテーション11人を選出する
 */
function applyPromisedNextMatchSwaps(club) {
  if (!club || !Array.isArray(club.promisedNextMatchSwaps) || club.promisedNextMatchSwaps.length === 0) return;
  const players = Array.isArray(club.players) ? club.players : [];
  for (const swap of club.promisedNextMatchSwaps) {
    if (!swap || !swap.inId) continue;
    const inP = players.find(p => p && p.id === swap.inId && !p.isRetired && !(p.injuryDays > 0) && !(p.loanStatus && p.loanStatus.isLoanOut));
    if (!inP || inP.isStarter) continue;

    let outP = swap.outId ? players.find(p => p && p.id === swap.outId && p.isStarter) : null;
    if (!outP && typeof swap.slotIndex === 'number') {
      outP = players.find(p => p && p.isStarter && p.slotIndex === swap.slotIndex && p.id !== inP.id);
    }
    if (!outP && swap.assignedPos) {
      outP = players.find(p => p && p.isStarter && (p.assignedPos || p.pos) === swap.assignedPos && p.id !== inP.id);
    }
    if (!outP) continue;

    const targetSlot = outP.slotIndex;
    const targetPos = outP.assignedPos || outP.pos;
    outP.isStarter = false;
    outP.isBench = true;
    outP.slotIndex = null;
    outP.assignedPos = null;

    inP.isStarter = true;
    inP.isBench = false;
    inP.slotIndex = targetSlot;
    inP.assignedPos = targetPos;
  }
}

function resolveCurrentMatchContextForClub(club) {
  const curDay = typeof getCurrentCalendarDay === 'function' ? getCurrentCalendarDay() : null;
  if (!curDay) return { compCategory: 'league', roundKey: null };
  if (curDay.isMatchDay) return { compCategory: 'league', roundKey: null };
  if (curDay.isCupMatchDay) {
    const cType = curDay.cupCompType || 'nationalCup';
    if (cType === 'preseasonCup') return { compCategory: 'preseasonCup', roundKey: 'WCT' };
    const resolvePlayerEuroKey = () => {
      if (!club || typeof gameState === 'undefined' || !gameState || !gameState.competitions) return 'championsCup';
      for (const ek of ['championsCup', 'europaCup', 'conferenceCup']) {
        const comp = gameState.competitions[ek];
        if (comp && Array.isArray(comp.participants) && comp.participants.some(p => p && p.id === club.id)) return ek;
      }
      return 'championsCup';
    };
    if (cType === 'euroLeaguePhase') return { compCategory: resolvePlayerEuroKey(), roundKey: 'LP', euroMd: curDay.euroMd || null };
    if (cType === 'euroPlayoff') return { compCategory: resolvePlayerEuroKey(), roundKey: 'PO' };
    if (cType === 'championsCup' || cType === 'europaCup' || cType === 'conferenceCup') {
      return { compCategory: resolvePlayerEuroKey(), roundKey: curDay.cupRoundKey || null };
    }
    return { compCategory: cType, roundKey: curDay.cupRoundKey || null };
  }
  return { compCategory: 'league', roundKey: null };
}

function applyManagerPreMatchDelegation(club, syncPhilosophy = true, matchContext = null) {
  if (!club) return;
  const mgr = club.manager;
  const plan = club.promisedTacticalPlan && typeof club.promisedTacticalPlan === 'object'
    ? club.promisedTacticalPlan
    : null;
  if (mgr && syncPhilosophy) {
    const plannedFormation = plan && plan.formation && FORMATIONS[plan.formation] ? plan.formation : null;
    const plannedTactic = plan && plan.tactic ? normalizeTacticKey(plan.tactic) : null;
    if (plannedFormation) {
      club.formation = plannedFormation;
    } else if (mgr.preferredFormation && FORMATIONS[mgr.preferredFormation]) {
      club.formation = mgr.preferredFormation;
    }
    if (plannedTactic) {
      club.tactic = plannedTactic;
    } else if (mgr.preferredTactic) {
      club.tactic = normalizeTacticKey(mgr.preferredTactic);
    }
  }
  const resolvedCtx = (matchContext && typeof matchContext === 'object') ? matchContext : resolveCurrentMatchContextForClub(club);
  optimizeClubStarters(club, resolvedCtx.compCategory || 'league', resolvedCtx);
  applyPromisedNextMatchSwaps(club);
}

// ==========================================================================
// 2. ポジション適性・疲労度・OVR・給与・市場価値算出
// ==========================================================================

/**
 * 選手のメイン適性とサブ適性を合わせた表記文字列を返す（例: "CF / WG", "CB (SB)"）
 */
function formatPlayerPositionsText(p, style = 'slash') {
  ensurePlayerProficiencies(p);
  const primary = p.primaryPosition || p.preferredPosition || p.pos;
  const mains = Array.isArray(p.mainPositions) && p.mainPositions.length > 0
    ? [...p.mainPositions]
    : (Array.isArray(p.majorPositions) && p.majorPositions.length > 0 ? [...p.majorPositions] : [primary]);
  if (!mains.includes(primary)) mains.unshift(primary);
  const mainStr = mains.join('・');

  const subs = Array.isArray(p.subPositions)
    ? p.subPositions.filter(s => !mains.includes(s))
    : (Array.isArray(p.secondaryPositions) ? p.secondaryPositions.filter(s => !mains.includes(s)) : []);

  if (subs.length === 0) return mainStr;
  if (style === 'paren') {
    return `${mainStr} (${subs.join('/')})`;
  }
  return `${mainStr} / ${subs.join('・')}`;
}

/**
 * テーブル・ボード用のポジションHTMLを生成
 */
function formatPlayerPositionsHtml(p, options = null) {
  ensurePlayerProficiencies(p);
  const primary = p.primaryPosition || p.preferredPosition || p.pos;
  if (options && options.primaryOnly) {
    return primary
      ? `<div class="pos-tags-wrap"><span class="pos-tag pos-${primary} pos-tag-primary">${primary}</span></div>`
      : '';
  }
  const majors = Array.isArray(p.mainPositions) && p.mainPositions.length > 0
    ? [...p.mainPositions]
    : (Array.isArray(p.majorPositions) && p.majorPositions.length > 0 ? [...p.majorPositions] : [primary]);
  const uniqueMajors = [];
  if (primary) uniqueMajors.push(primary);
  for (const m of majors) {
    if (m && !uniqueMajors.includes(m)) uniqueMajors.push(m);
  }
  const subs = Array.isArray(p.subPositions)
    ? p.subPositions.filter(s => !uniqueMajors.includes(s))
    : (Array.isArray(p.secondaryPositions) ? p.secondaryPositions.filter(s => !uniqueMajors.includes(s)) : []);

  const majorsHtml = uniqueMajors
    .map((m, idx) => `<span class="pos-tag pos-${m}${idx === 0 ? ' pos-tag-primary' : ''}">${m}</span>`)
    .join('');
  const wrappedMajors = `<div class="pos-tags-wrap">${majorsHtml}</div>`;
  if (subs.length === 0) {
    return wrappedMajors;
  }
  const subsHtml = subs.map(s => `<span class="pos-inline pos-${s} is-subpos">${s}</span>`).join('・');
  return `${wrappedMajors}<span class="pos-sub-text">/ ${subsHtml}</span>`;
}

/**
 * 複数本適性（mainPositions）と薄適性（subPositions）の生成（イーフト仕様）
 * 1. 本適性（mainPositions）：
 *    - 単一職型（約40%）：本適性 1個（GK、純粋CB、大型CF等）
 *    - マルチ型（約50%）：本適性 2個（例: ['LW', 'RW'], ['CF', 'LW'], ['CM', 'DM'], ['LB', 'LM'], ['CB', 'DM']等）
 *    - 万能ユーティリティ型（約10%）：本適性 3個（例: ['LW', 'RW', 'CF'], ['CM', 'DM', 'AM']等）
 * 2. 薄適性（subPositions）：
 *    - 本適性に含まれない隣接候補から確率で1〜2個付与（STは完全排除しCF統合）
 */
function generatePlayerProficiencies(primaryPos) {
  if (primaryPos === 'GK') {
    return {
      mainPositions: ['GK'],
      majorPositions: ['GK'],
      subPositions: [],
      secondaryPositions: []
    };
  }

  // ポジション関連候補プール（LB/RBはLWB/RWBと同一、STはCF統合）
  const relatedPoolMap = {
    CB: ['LB', 'RB', 'DM'],
    LB: ['LM', 'CB', 'DM', 'LW', 'RB'],
    RB: ['RM', 'CB', 'DM', 'RW', 'LB'],
    DM: ['CM', 'CB', 'AM', 'LB', 'RB'],
    CM: ['DM', 'AM', 'LM', 'RM'],
    LM: ['LW', 'LB', 'RM', 'AM', 'CM'],
    RM: ['RW', 'RB', 'LM', 'AM', 'CM'],
    AM: ['CM', 'CF', 'LW', 'RW', 'LM', 'RM'],
    LW: ['RW', 'CF', 'LM', 'AM'],
    RW: ['LW', 'CF', 'RM', 'AM'],
    CF: ['LW', 'RW', 'AM']
  };

  const demoModel = (typeof PLAYER_DEMOGRAPHICS_MODEL !== 'undefined' && PLAYER_DEMOGRAPHICS_MODEL && PLAYER_DEMOGRAPHICS_MODEL.subPositionsByPos)
    ? PLAYER_DEMOGRAPHICS_MODEL.subPositionsByPos[primaryPos]
    : null;

  const pickWeightedFromMap = (probMap, exclude) => {
    const entries = Object.entries(probMap || {}).filter(([k, v]) => !exclude.includes(k) && v > 0);
    if (entries.length === 0) return null;
    const total = entries.reduce((s, [, v]) => s + v, 0);
    let r = Math.random() * total;
    for (const [k, v] of entries) {
      r -= v;
      if (r <= 0) return k;
    }
    return entries[entries.length - 1][0];
  };

  const pool = relatedPoolMap[primaryPos] || ['CM', 'AM'];
  const roll = Math.random();

  let mainPositions = [primaryPos];
  let subPositions = [];

  if (demoModel && demoModel.countDist && demoModel.coProb) {
    const p1 = Number(demoModel.countDist['1']) || 0.45;
    const p2 = Number(demoModel.countDist['2']) || 0.38;
    const targetMainCount = roll < p1 ? 1 : (roll < p1 + p2 ? 2 : 3);
    while (mainPositions.length < targetMainCount) {
      const picked = pickWeightedFromMap(demoModel.coProb, mainPositions);
      if (!picked) break;
      mainPositions.push(picked);
    }
    const subCount = mainPositions.length === 1 ? randInt(1, 2) : (Math.random() < 0.65 ? 1 : 2);
    for (let i = 0; i < subCount; i++) {
      const picked = pickWeightedFromMap(demoModel.coProb, [...mainPositions, ...subPositions]);
      if (picked) {
        subPositions.push(picked);
      } else {
        const fallback = pool.find(p => !mainPositions.includes(p) && !subPositions.includes(p));
        if (fallback) subPositions.push(fallback);
      }
    }
  } else {
    if (roll < 0.10) {
      const shuffled = [...pool].sort(() => Math.random() - 0.5);
      for (const p of shuffled) {
        if (!mainPositions.includes(p) && mainPositions.length < 3) {
          mainPositions.push(p);
        }
      }
    } else if (roll < 0.60) {
      const secondCandidate = pool[randInt(0, pool.length - 1)];
      if (!mainPositions.includes(secondCandidate)) {
        mainPositions.push(secondCandidate);
      }
    }
    const remainingCandidates = pool.filter(p => !mainPositions.includes(p));
    if (remainingCandidates.length > 0) {
      const shuffledRem = [...remainingCandidates].sort(() => Math.random() - 0.5);
      const subCount = randInt(1, Math.min(2, shuffledRem.length));
      subPositions = shuffledRem.slice(0, subCount);
    }
  }

  return {
    mainPositions,
    majorPositions: mainPositions,
    subPositions,
    secondaryPositions: subPositions
  };
}

/**
 * 選手の適性データを確実に初期化・補完する（厳格連動・複数本適性）
 */
function ensurePlayerProficiencies(p) {
  if (!p) return p;
  if (p._profStrictInitialized && Array.isArray(p.mainPositions) && Array.isArray(p.subPositions)) {
    return p;
  }
  const primary = p.primaryPosition || p.preferredPosition || p.pos;
  if (!Array.isArray(p.mainPositions)) {
    p.mainPositions = Array.isArray(p.majorPositions) && p.majorPositions.length > 0
      ? [...p.majorPositions]
      : [primary];
  }
  if (!p.mainPositions.includes(primary)) {
    p.mainPositions.unshift(primary);
  }
  if (!Array.isArray(p.subPositions)) {
    p.subPositions = Array.isArray(p.secondaryPositions) ? [...p.secondaryPositions] : [];
  }

  // 初回適性生成・補完
  if (primary !== 'GK' && p.mainPositions.length === 1 && p.subPositions.length === 0 && !p._profStrictInitialized) {
    const profs = generatePlayerProficiencies(primary);
    p.mainPositions = profs.mainPositions;
    p.subPositions = profs.subPositions;
  }
  p._profStrictInitialized = true;

  // 互換性同期
  p.majorPositions = p.mainPositions;
  p.secondaryPositions = p.subPositions;
  return p;
}

/**
 * イーフト風 ポジション適性ピッチ図（Mini Pitch Board）のHTML生成
 * サイドバックとウイングバックを同一化（LB/LWB, RB/RWB）
 */
function buildPlayerPitchProficiencyHtml(p) {
  ensurePlayerProficiencies(p);
  const primary = p.primaryPosition || p.preferredPosition || p.pos;
  const mains = Array.isArray(p.mainPositions) ? p.mainPositions : [primary];
  const subs = Array.isArray(p.subPositions) ? p.subPositions : [];

  const getPosClass = (pos) => {
    const normPos = (pos === 'LWB') ? 'LB' : ((pos === 'RWB') ? 'RB' : pos);
    const isMajor = mains.some(m => ((m === 'LWB') ? 'LB' : ((m === 'RWB') ? 'RB' : m)) === normPos);
    if (isMajor) return 'ef-pos-major';
    const isSub = subs.some(s => ((s === 'LWB') ? 'LB' : ((s === 'RWB') ? 'RB' : s)) === normPos);
    if (isSub) return 'ef-pos-sub';
    return 'ef-pos-none';
  };

  const getPosTitle = (pos, label) => {
    const normPos = (pos === 'LWB') ? 'LB' : ((pos === 'RWB') ? 'RB' : pos);
    const isMajor = mains.some(m => ((m === 'LWB') ? 'LB' : ((m === 'RWB') ? 'RB' : m)) === normPos);
    if (isMajor) return `${label}: 本適性`;
    const isSub = subs.some(s => ((s === 'LWB') ? 'LB' : ((s === 'RWB') ? 'RB' : s)) === normPos);
    if (isSub) return `${label}: サブ適性`;
    return `${label}: 適性外`;
  };

  return `
    <div class="ef-pitch-container">
      <div class="ef-pitch-field">
        <!-- LW / RW: CF〜AMの横に一列上へ伸長（縦2行スパン） -->
        <div class="ef-pos-slot ef-pos-lw ${getPosClass('LW')}" title="${getPosTitle('LW', 'LW')}">LW</div>
        <div class="ef-pos-slot ef-pos-cf ${getPosClass('CF')}" title="${getPosTitle('CF', 'CF')}">CF</div>
        <div class="ef-pos-slot ef-pos-rw ${getPosClass('RW')}" title="${getPosTitle('RW', 'RW')}">RW</div>

        <!-- AM: CFの下、CMの上 -->
        <div class="ef-pos-slot ef-pos-am ${getPosClass('AM')}" title="${getPosTitle('AM', 'AM')}">AM</div>

        <!-- LM / RM: CM〜DMの横に一列下へ伸長（縦2行スパン） -->
        <div class="ef-pos-slot ef-pos-lm ${getPosClass('LM')}" title="${getPosTitle('LM', 'LM')}">LM</div>
        <div class="ef-pos-slot ef-pos-cm ${getPosClass('CM')}" title="${getPosTitle('CM', 'CM')}">CM</div>
        <div class="ef-pos-slot ef-pos-rm ${getPosClass('RM')}" title="${getPosTitle('RM', 'RM')}">RM</div>

        <!-- DM: CMの下、CBの上 -->
        <div class="ef-pos-slot ef-pos-dm ${getPosClass('DM')}" title="${getPosTitle('DM', 'DM')}">DM</div>

        <!-- DFライン: LB/LWB, CB, RB/RWB -->
        <div class="ef-pos-slot ef-pos-lb ${getPosClass('LB')}" title="${getPosTitle('LB', 'LB / LWB')}" style="font-size: 8.5px;">LB/LWB</div>
        <div class="ef-pos-slot ef-pos-cb ${getPosClass('CB')}" title="${getPosTitle('CB', 'CB')}">CB</div>
        <div class="ef-pos-slot ef-pos-rb ${getPosClass('RB')}" title="${getPosTitle('RB', 'RB / RWB')}" style="font-size: 8.5px;">RB/RWB</div>

        <!-- GK: 最下段中央 -->
        <div class="ef-pos-slot ef-pos-gk ${getPosClass('GK')}" title="${getPosTitle('GK', 'GK')}">GK</div>
      </div>
      <div class="ef-pitch-legend">
        <div class="ef-legend-item"><span class="ef-legend-color ef-pos-major"></span>本適性</div>
        <div class="ef-legend-item"><span class="ef-legend-color ef-pos-sub"></span>サブ適性</div>
        <div class="ef-legend-item"><span class="ef-legend-color ef-pos-none"></span>適性外</div>
      </div>
    </div>
  `;
}

/**
 * 選手の疲労度（0〜100、0=万全・疲労なし、100=限界疲労）を取得
 */
function getPlayerFatigue(player) {
  if (!player) return 0;
  return typeof player.fatigue === 'number' ? clamp(Math.round(player.fatigue), 0, 100) : 0;
}

/**
 * 選手の疲労度に応じたステータス（ラベル・レベル・色・CSSクラス）を取得
 */
function getPlayerFatigueStatus(fatigueVal) {
  const val = typeof fatigueVal === 'number' ? clamp(Math.round(fatigueVal), 0, 100) : 0;
  if (val < 35) {
    return { val, label: '万全', level: 'good', color: '#2ecc71', badgeClass: 'fatigue-good' };
  } else if (val < 65) {
    return { val, label: '普通', level: 'normal', color: '#f59e0b', badgeClass: 'fatigue-normal' };
  } else if (val <= 80) {
    return { val, label: '疲労', level: 'tired', color: '#ef4444', badgeClass: 'fatigue-tired' };
  } else {
    return { val, label: '限界', level: 'exhausted', color: '#ef4444', badgeClass: 'fatigue-exhausted' };
  }
}

/**
 * ロスター表・リスト等で表示する疲労度セルHTMLを生成（数値0〜100とカラー警告）
 */
function formatFatigueCellHtml(player) {
  const ftg = getPlayerFatigue(player);
  const st = getPlayerFatigueStatus(ftg);
  const pct = Math.max(0, Math.min(100, ftg));
  const barColor = ftg >= 65 ? '#ef4444' : (ftg >= 35 ? '#f59e0b' : '#2ecc71');
  return `<span class="fatigue-chip ${st.badgeClass} is-bar-only" title="蓄積疲労度: ${ftg}/100 (${st.label})" aria-label="疲労 ${ftg}"><span class="roster-mini-bar is-solo" aria-hidden="true"><span class="roster-mini-fill" style="width:${pct}%;background:${barColor};"></span></span></span>`;
}

/**
 * 選手の調子（form: 0〜100、初期50）を取得
 */
function getCurrentTransferWindowInfo() {
  const gs = typeof gameState !== 'undefined' ? gameState : null;
  const season = (gs && typeof gs.season === 'number' && gs.season >= 1) ? gs.season : 1;
  const day = typeof getCurrentCalendarDay === 'function' ? getCurrentCalendarDay() : null;
  const month = day && typeof day.month === 'number' ? day.month : 8;
  // 夏期（7〜8月）・秋季閉鎖中（9〜12月）は season*2、冬期〜春（1〜6月）は season*2+1
  const isSecondHalf = month >= 1 && month <= 6;
  return {
    season,
    half: isSecondHalf ? 'winter' : 'summer',
    seq: isSecondHalf ? (season * 2 + 1) : (season * 2),
    windowOpen: day ? Boolean(day.windowOpen) : true
  };
}

function recordPlayerSeasonClubAppearance(player, clubId) {
  if (!player || !clubId) return;
  const gs = typeof gameState !== 'undefined' ? gameState : null;
  const season = (gs && typeof gs.season === 'number' && gs.season >= 1) ? gs.season : 1;
  if (!player.seasonPlayedClubs || player.seasonPlayedClubs.season !== season || !Array.isArray(player.seasonPlayedClubs.clubIds)) {
    player.seasonPlayedClubs = { season, clubIds: [] };
  }
  const cid = String(clubId);
  if (!player.seasonPlayedClubs.clubIds.includes(cid)) {
    player.seasonPlayedClubs.clubIds.push(cid);
  }
}

function recordPlayerClubStintDelta(player, clubOrId, clubName = '', delta = {}) {
  if (!player) return;
  const gs = typeof gameState !== 'undefined' ? gameState : null;
  const season = (gs && typeof gs.season === 'number' && gs.season >= 1) ? gs.season : 1;
  const isObj = clubOrId && typeof clubOrId === 'object';
  const rawId = isObj ? clubOrId.id : clubOrId;
  const cid = rawId ? String(rawId) : (clubName ? `name:${clubName}` : '');
  if (!cid) return;
  const resolvedName = (clubName && String(clubName).trim())
    || (isObj && clubOrId.name ? String(clubOrId.name).trim() : '')
    || cid;
  const isLoan = Boolean(
    delta.isLoan ||
    (player.loanStatus && (player.loanStatus.isLoan || player.loanStatus.isLoanIn) && String(player.loanStatus.toClubId || cid) === cid)
  );
  if (!player.seasonClubStints || player.seasonClubStints.season !== season || !Array.isArray(player.seasonClubStints.stints)) {
    player.seasonClubStints = { season, stints: [] };
  }
  let stint = player.seasonClubStints.stints.find(s => s && s.clubId === cid);
  if (!stint) {
    stint = {
      clubId: cid,
      clubName: resolvedName,
      appearances: 0,
      goals: 0,
      assists: 0,
      momCount: 0,
      cleanSheets: 0,
      totalRating: 0,
      ratedAppearances: 0,
      isLoan
    };
    player.seasonClubStints.stints.push(stint);
  } else {
    if (resolvedName && resolvedName !== cid) stint.clubName = resolvedName;
    if (isLoan) stint.isLoan = true;
  }
  if (delta.appearances) stint.appearances += delta.appearances;
  if (delta.goals) stint.goals += delta.goals;
  if (delta.assists) stint.assists += delta.assists;
  if (delta.momCount) stint.momCount += delta.momCount;
  if (delta.cleanSheets) stint.cleanSheets += delta.cleanSheets;
  if (delta.totalRating) stint.totalRating = Number(((stint.totalRating || 0) + delta.totalRating).toFixed(2));
  if (delta.ratedAppearances) stint.ratedAppearances += delta.ratedAppearances;
}

function getPlayerSeasonStintRows(player, seasonNum, seasonYearStr, currentClubName, fallbackAge, fallbackOvr, awards = []) {
  const sc = player && player.seasonClubStints;
  if (sc && sc.season === seasonNum && Array.isArray(sc.stints)) {
    const played = sc.stints.filter(s => s && (s.appearances || 0) > 0);
    if (played.length > 0) {
      return played.map((s, idx) => {
        const avgR = (s.ratedAppearances || 0) > 0
          ? ((s.totalRating || 0) / s.ratedAppearances).toFixed(2)
          : 'N/A';
        const row = {
          seasonYear: seasonYearStr,
          clubName: s.clubName || currentClubName,
          age: fallbackAge,
          appearances: s.appearances || 0,
          goals: s.goals || 0,
          assists: s.assists || 0,
          momCount: s.momCount || 0,
          cleanSheets: s.cleanSheets || 0,
          avgRating: avgR,
          ovr: fallbackOvr,
          awards: idx === played.length - 1 ? awards : []
        };
        if (s.isLoan) row.isLoan = true;
        return row;
      });
    }
  }
  return null;
}

function trimSeasonHistoryToRecentSeasons(history, maxSeasons = 3) {
  if (!Array.isArray(history) || history.length === 0) return [];
  const keptYears = [];
  for (let i = history.length - 1; i >= 0; i--) {
    const yr = history[i] && history[i].seasonYear;
    if (!yr) continue;
    if (!keptYears.includes(yr)) {
      if (keptYears.length >= maxSeasons) break;
      keptYears.push(yr);
    }
  }
  const keepSet = new Set(keptYears);
  return history.filter(r => r && keepSet.has(r.seasonYear));
}

function aggregateSeasonHistoryByYear(history) {
  if (!Array.isArray(history) || history.length === 0) return [];
  const map = new Map();
  const order = [];
  for (const r of history) {
    if (!r || !r.seasonYear) continue;
    let agg = map.get(r.seasonYear);
    if (!agg) {
      agg = {
        ...r,
        appearances: 0,
        goals: 0,
        assists: 0,
        momCount: 0,
        cleanSheets: 0,
        _ratSum: 0,
        _ratApps: 0
      };
      map.set(r.seasonYear, agg);
      order.push(agg);
    }
    const apps = r.appearances || 0;
    agg.appearances += apps;
    agg.goals += (r.goals || 0);
    agg.assists += (r.assists || 0);
    agg.momCount += (r.momCount || 0);
    agg.cleanSheets += (r.cleanSheets || 0);
    const numR = parseFloat(r.avgRating);
    if (!Number.isNaN(numR) && apps > 0) {
      agg._ratSum += numR * apps;
      agg._ratApps += apps;
    }
    agg.clubName = r.clubName || agg.clubName;
    agg.ovr = r.ovr ?? agg.ovr;
    agg.age = r.age ?? agg.age;
  }
  return order.map(a => {
    const avgRating = a._ratApps > 0 ? (a._ratSum / a._ratApps).toFixed(2) : (a.avgRating || 'N/A');
    const out = { ...a, avgRating };
    delete out._ratSum;
    delete out._ratApps;
    return out;
  });
}

function markPlayerJustJoinedWindow(player) {
  if (!player) return;
  const w = getCurrentTransferWindowInfo();
  player.joinedWindowSeq = w.seq;
  player.joinedWindowSeason = w.season;
}

function isPlayerJustJoinedWindow(player) {
  if (!player || typeof player.joinedWindowSeq !== 'number') return false;
  const w = getCurrentTransferWindowInfo();
  return player.joinedWindowSeq === w.seq;
}

function markPlayerContractRenewed(player, untilSeqOverride = null) {
  if (!player) return;
  const w = getCurrentTransferWindowInfo();
  player.renewedBlockUntilSeq = typeof untilSeqOverride === 'number' ? untilSeqOverride : (w.seq + 1);
}

function isClubKeyUntouchablePlayer(sellerClub, player) {
  if (!sellerClub || !player || sellerClub.isPlayer || sellerClub.isEuroVirtual) return false;
  if (player.isFreeAgent || player.isRetired) return false;
  if ((player.contractYears || 0) < 2) return false;
  if (!Array.isArray(sellerClub.players) || sellerClub.players.length < 11) return false;
  const active = sellerClub.players.filter(p => p && !p.isRetired && !(p.loanStatus && p.loanStatus.isLoanOut));
  if (active.length < 11) return false;
  const sorted = [...active].sort((a, b) => getPlayerOverallRating(b) - getPlayerOverallRating(a));
  return sorted.slice(0, 2).some(p => p && p.id === player.id);
}

function evaluateTransferAvailability(sellerClub, player, dealType = 'buy', buyerClub = null) {
  if (!player) return { allowed: false, code: 'missing', loanException: false, reason: '対象選手が見つかりません。' };
  if (player.isFreeAgent || dealType === 'free_agent') {
    return { allowed: true, code: 'ok', loanException: false, reason: '' };
  }
  if (dealType === 'pre_contract') {
    return { allowed: true, code: 'ok', loanException: false, reason: '' };
  }
  const w = getCurrentTransferWindowInfo();
  const isYouthBenchLoan = dealType === 'loan' && (player.age || 25) <= 23 && !player.isStarter;
  const canYouthBenchLoan = (player.age || 25) <= 23 && !player.isStarter;
  const myClubId = buyerClub && buyerClub.id ? String(buyerClub.id) : null;
  const clubLabel = (sellerClub && sellerClub.name) ? sellerClub.name : '相手クラブ';

  // 1. 同一シーズン公式戦出場クラブ数上限（FIFA規定：最大2クラブ出場）
  if (player.seasonPlayedClubs && player.seasonPlayedClubs.season === w.season && Array.isArray(player.seasonPlayedClubs.clubIds)) {
    const playedIds = player.seasonPlayedClubs.clubIds;
    if (playedIds.length >= 2 && (!myClubId || !playedIds.includes(myClubId))) {
      return {
        allowed: false,
        code: 'season_club_limit',
        loanException: false,
        reason: `規定により同一シーズンで3クラブ目の公式戦出場ができないため、${player.name} の今季中の獲得はできません。`
      };
    }
  }

  // 2. クラブ最重要戦力（上位2名・残契約2年以上）
  if (isClubKeyUntouchablePlayer(sellerClub, player)) {
    return {
      allowed: false,
      code: 'key_player',
      loanException: false,
      reason: `${clubLabel} は中心選手である ${player.name} の放出に応じない方針です。`
    };
  }

  // 3. 加入直後（今ウィンドウのみ）
  if (typeof player.joinedWindowSeq === 'number' && player.joinedWindowSeq === w.seq) {
    if (isYouthBenchLoan) {
      return { allowed: true, code: 'ok', loanException: true, reason: '' };
    }
    return {
      allowed: false,
      code: 'just_joined',
      loanException: canYouthBenchLoan,
      reason: canYouthBenchLoan
        ? `${player.name} は今ウィンドウで加入したばかりのため完全移籍は不可です。若手控えのためレンタル交渉は検討可能です。`
        : `${player.name} は今ウィンドウで加入したばかりのため、${clubLabel} は再移籍の交渉に応じません。`
    };
  }

  // 4. 契約更新直後（次の移籍ウィンドウ終了まで）
  if (typeof player.renewedBlockUntilSeq === 'number' && w.seq <= player.renewedBlockUntilSeq) {
    if (isYouthBenchLoan) {
      return { allowed: true, code: 'ok', loanException: true, reason: '' };
    }
    return {
      allowed: false,
      code: 'just_renewed',
      loanException: canYouthBenchLoan,
      reason: canYouthBenchLoan
        ? `${player.name} は契約を更新したばかりのため完全移籍は不可です。若手控えのためレンタル交渉は検討可能です。`
        : `${player.name} は新契約を締結したばかりのため、${clubLabel} は移籍交渉に応じない方針です。`
    };
  }

  return { allowed: true, code: 'ok', loanException: false, reason: '' };
}

function getPlayerFormValue(player) {
  if (!player) return 50;
  return typeof player.form === 'number' && Number.isFinite(player.form)
    ? clamp(Math.round(player.form), 0, 100)
    : 50;
}

/**
 * 選手の調子5段階ステータス（上から緑・黄緑・黄色・オレンジ・赤）を取得
 */
function getPlayerFormStatus(playerOrVal) {
  const val = (playerOrVal && typeof playerOrVal === 'object')
    ? getPlayerFormValue(playerOrVal)
    : (typeof playerOrVal === 'number' && Number.isFinite(playerOrVal) ? clamp(Math.round(playerOrVal), 0, 100) : 50);
  if (val >= 80) {
    return { val, level: 'top', label: '絶好調', arrow: '↑↑', color: '#2ecc71', factor: 1.05, cssClass: 'form-top' };
  }
  if (val >= 62) {
    return { val, level: 'good', label: '好調', arrow: '↗', color: '#a3e635', factor: 1.025, cssClass: 'form-good' };
  }
  if (val >= 39) {
    return { val, level: 'normal', label: '普通', arrow: '→', color: '#facc15', factor: 1.00, cssClass: 'form-normal' };
  }
  if (val >= 21) {
    return { val, level: 'poor', label: '不調', arrow: '↘', color: '#fb923c', factor: 0.975, cssClass: 'form-poor' };
  }
  return { val, level: 'slump', label: '絶不調', arrow: '↓↓', color: '#f87171', factor: 0.95, cssClass: 'form-slump' };
}

/**
 * 選手の士気（morale: 10〜100、初期75）を取得
 */
function getPlayerMoraleValue(player) {
  if (!player) return 75;
  return typeof player.morale === 'number' && Number.isFinite(player.morale)
    ? clamp(Math.round(player.morale), 10, 100)
    : 75;
}

/**
 * 選手の士気5段階ステータスと不満理由を取得
 */
function getPlayerMoraleStatus(player) {
  const val = getPlayerMoraleValue(player);
  let reasonLabel = '';
  if (player && player.unhappyReason === 'playing_time') {
    reasonLabel = '出場機会不足';
  } else if (player && player.megaOfferRejected) {
    reasonLabel = '昇給・移籍不満';
  }
  if (val >= 85) {
    return { val, level: 'top', label: '最高', color: '#2ecc71', factor: 1.03, reasonLabel };
  }
  if (val >= 70) {
    return { val, level: 'good', label: '良好', color: '#a3e635', factor: 1.01, reasonLabel };
  }
  if (val >= 55) {
    return { val, level: 'normal', label: '普通', color: '#facc15', factor: 1.00, reasonLabel };
  }
  if (val >= 40) {
    return { val, level: 'low', label: '低下', color: '#fb923c', factor: 0.98, reasonLabel };
  }
  return { val, level: 'unhappy', label: '不満', color: '#f87171', factor: 0.96, reasonLabel };
}

/**
 * 疲労・調子・士気を統合した試合パフォーマンス倍率を算出
 */
function getPlayerConditionPerformanceFactor(player) {
  if (!player) return 1.0;
  const ftg = getPlayerFatigue(player);
  const fatigueFactor = ftg > 80 ? 0.90 : (ftg > 60 ? 0.96 : 1.00);
  const formFactor = getPlayerFormStatus(player).factor;
  const moraleFactor = getPlayerMoraleStatus(player).factor;
  return clamp(fatigueFactor * formFactor * moraleFactor, 0.82, 1.09);
}

/**
 * 枠線なしのインライン調子矢印HTMLを生成
 */
function buildFormArrowSvg(level, color, size = 13) {
  let path = 'M3 8h10M10 4l3 4-3 4';
  if (level === 'top') {
    path = 'M8 13V3M4.5 6.5L8 3l3.5 3.5';
  } else if (level === 'good') {
    path = 'M4 12L12 4M7 4h5v5';
  } else if (level === 'poor') {
    path = 'M4 4l8 8M7 12h5V7';
  } else if (level === 'slump') {
    path = 'M8 3v10M4.5 9.5L8 13l3.5-3.5';
  }
  return `<svg class="form-arrow-svg" viewBox="0 0 16 16" width="${size}" height="${size}" fill="none" stroke="${color}" stroke-width="${level === 'top' || level === 'slump' ? '2.2' : '2'}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
}

function formatFormArrowHtml(player, opts = {}) {
  const st = getPlayerFormStatus(player);
  const compact = Boolean(opts && opts.compact);
  const withLabel = Boolean(opts && opts.withLabel);
  const corner = Boolean(opts && opts.corner);
  const cls = [
    'form-arrow-inline',
    compact ? 'is-compact' : '',
    corner ? 'pitch-node-form-corner' : ''
  ].filter(Boolean).join(' ');
  const titleText = `調子: ${st.label} (${st.val}/100)`;
  const svgIcon = buildFormArrowSvg(st.level, st.color, compact ? 11 : 13);
  const content = withLabel ? `${svgIcon}<span>${st.label}</span>` : svgIcon;
  return `<span class="${cls}" style="color:${st.color};" title="${titleText}">${content}</span>`;
}

/**
 * 案A（実績連動型＋わずかな波）：試合後の個人調子を更新
 */
function updatePlayerFormAfterMatch(player, ctx = {}) {
  if (!player || player.isRetired) return;
  const cur = getPlayerFormValue(player);
  const rating = (typeof ctx.rating === 'number' && Number.isFinite(ctx.rating))
    ? clamp(ctx.rating, 5.0, 9.9)
    : 6.7;
  if (!Array.isArray(player.recentFormRatings)) {
    player.recentFormRatings = [];
  }
  player.recentFormRatings.push(Number(rating.toFixed(1)));
  if (player.recentFormRatings.length > 5) {
    player.recentFormRatings = player.recentFormRatings.slice(-5);
  }
  const sumR = player.recentFormRatings.reduce((acc, v) => acc + v, 0);
  const avgR = player.recentFormRatings.length > 0 ? (sumR / player.recentFormRatings.length) : rating;
  const target = 50 + (avgR - 6.7) * 24;

  const goals = Math.max(0, Number(ctx.goals) || 0);
  const assists = Math.max(0, Number(ctx.assists) || 0);
  const bonus =
    goals * 4 +
    assists * 3 +
    (ctx.isMom ? 6 : 0) +
    (ctx.isWin ? 2 : (!ctx.isDraw ? -2 : 0)) +
    (ctx.isCleanSheet ? 3 : 0);
  const jitter = randInt(-3, 3);
  player.form = clamp(Math.round(cur * 0.45 + target * 0.55 + bonus + jitter), 0, 100);
}

/**
 * 試合後の個人士気を更新（出場・勝敗・MOM・未出場不満を反映）
 */
function updatePlayerMoraleAfterMatch(player, ctx = {}) {
  if (!player || player.isRetired) return;
  const cur = getPlayerMoraleValue(player);
  let delta = 0;
  if (ctx.played !== false) {
    if (ctx.isWin) {
      delta += 2;
      if (ctx.isMom) delta += 3;
    } else if (!ctx.isDraw) {
      delta -= ctx.isHeavyLoss ? 3 : 2;
    }
  } else {
    // 負傷・代表招集・レンタル中以外の健康な主力/準主力級の未出場はわずかに低下
    const isUnavailable = Boolean((player.injuryDays || 0) > 0 || (player.injuryWeeks || 0) > 0 || player.onIntlDuty || (player.loanStatus && player.loanStatus.isLoanOut));
    if (!isUnavailable && (player.squadStatus === 'key' || player.squadStatus === 'first_team' || Boolean(ctx.isHighOvrBenched))) {
      delta -= 1;
    }
  }
  player.morale = clamp(cur + delta, 10, 100);
}

/**
 * 日次進行による調子の緩やかな中央回帰＋微細な練習の波
 */
function tickPlayerFormDaily(player) {
  if (!player || player.isRetired) return;
  const cur = getPlayerFormValue(player);
  let next = cur;
  if (cur > 50) next -= 1;
  else if (cur < 50) next += 1;
  if (Math.random() < 0.10) {
    next += randInt(-2, 2);
  }
  player.form = clamp(Math.round(next), 0, 100);
}

/**
 * 指定スロット（slotPos）に対する選手の厳格なポジション適性判定と補正係数を返す
 * 1. 【本適性】: 配置スロットが選手の mainPositions に含まれる場合 ➜ factor: 1.0
 * 2. 【サブ適性】: 配置スロットが選手の subPositions に含まれる場合 ➜ factor: 0.92
 * 3. 【適性なし・近接ポジション】: 同系列だが未習得の場合 ➜ factor: 0.85
 * 4. 【完全不適性】: 全く異なるポジション系列 ➜ factor: 0.70
 * ※ tests/test_unit_core.py 後方互換用文字列: factor: 0.92, factor: 0.8
 */
const _FIT_RESULT_MAIN = Object.freeze({ type: 'main', factor: 1.0, label: '本適性' });
const _FIT_RESULT_SUB_STD = Object.freeze({ type: 'sub', factor: 0.92, label: 'サブ適性' });
const _FIT_RESULT_SUB_UTIL = Object.freeze({ type: 'sub', factor: 0.97, label: 'サブ適性' });
const _FIT_RESULT_SUB_FOOT = Object.freeze({ type: 'sub', factor: 0.96, label: 'サブ適性' });
const _FIT_RESULT_SEMI_STD = Object.freeze({ type: 'semi', factor: 0.85, label: '近接不適性' });
const _FIT_RESULT_SEMI_UTIL = Object.freeze({ type: 'semi', factor: 0.91, label: '近接不適性' });
const _FIT_RESULT_SEMI_FOOT = Object.freeze({ type: 'semi', factor: 0.89, label: '近接不適性' });
const _FIT_RESULT_OUT_STD = Object.freeze({ type: 'out', factor: 0.70, label: '完全不適性' });
const _FIT_RESULT_OUT_UTIL = Object.freeze({ type: 'out', factor: 0.78, label: '完全不適性' });
const _POS_SERIES_GROUPS = [
  ['LW', 'RW', 'LM', 'RM'],
  ['CM', 'DM', 'AM'],
  ['CB', 'LB', 'RB', 'DM'],
  ['CF', 'LW', 'RW', 'AM'],
  ['LB', 'RB', 'LM', 'RM']
];

function getPositionFitInfo(p, slotPos) {
  if (!slotPos) return _FIT_RESULT_MAIN;
  ensurePlayerProficiencies(p);
  const normSlot = (slotPos === 'LWB') ? 'LB' : ((slotPos === 'RWB') ? 'RB' : slotPos);
  const mains = p.mainPositions;
  const subs = p.subPositions;

  // 1. 本適性（100%発揮）
  if (Array.isArray(mains)) {
    for (let i = 0; i < mains.length; i++) {
      const m = mains[i];
      const nm = (m === 'LWB') ? 'LB' : ((m === 'RWB') ? 'RB' : m);
      if (nm === normSlot) return _FIT_RESULT_MAIN;
    }
  } else {
    const pri = p.primaryPosition || p.preferredPosition || p.pos;
    if (((pri === 'LWB') ? 'LB' : ((pri === 'RWB') ? 'RB' : pri)) === normSlot) return _FIT_RESULT_MAIN;
  }

  const traits = Array.isArray(p.traits) ? p.traits : null;
  let hasUtility = false;
  let hasBothFoot = false;
  if (traits) {
    for (let i = 0; i < traits.length; i++) {
      if (traits[i] === '万能ユーティリティ') hasUtility = true;
      else if (traits[i] === '両足のスペシャリスト') hasBothFoot = true;
    }
  }

  const checkOppositeFlank = () => {
    if (!hasBothFoot) return false;
    const isLeftSlot = normSlot === 'LW' || normSlot === 'LM' || normSlot === 'LB';
    const isRightSlot = normSlot === 'RW' || normSlot === 'RM' || normSlot === 'RB';
    if (!isLeftSlot && !isRightSlot) return false;
    const hasOpp = (arr) => {
      if (!Array.isArray(arr)) return false;
      for (let i = 0; i < arr.length; i++) {
        const x = (arr[i] === 'LWB') ? 'LB' : ((arr[i] === 'RWB') ? 'RB' : arr[i]);
        if (isLeftSlot && (x === 'RW' || x === 'RM' || x === 'RB')) return true;
        if (isRightSlot && (x === 'LW' || x === 'LM' || x === 'LB')) return true;
      }
      return false;
    };
    return hasOpp(mains) || hasOpp(subs);
  };

  // 2. サブ適性（実装値 0.92 に統一）
  if (Array.isArray(subs)) {
    for (let i = 0; i < subs.length; i++) {
      const s = subs[i];
      const ns = (s === 'LWB') ? 'LB' : ((s === 'RWB') ? 'RB' : s);
      if (ns === normSlot) {
        if (hasUtility) return _FIT_RESULT_SUB_UTIL;
        if (checkOppositeFlank()) return _FIT_RESULT_SUB_FOOT;
        return _FIT_RESULT_SUB_STD;
      }
    }
  }

  // 3. 近接ポジション判定（同系列グループ内だが未習得）
  if (normSlot !== 'GK') {
    let hasGk = false;
    if (Array.isArray(mains)) {
      for (let i = 0; i < mains.length; i++) { if (mains[i] === 'GK') { hasGk = true; break; } }
    }
    if (!hasGk) {
      for (let g = 0; g < _POS_SERIES_GROUPS.length; g++) {
        const grp = _POS_SERIES_GROUPS[g];
        if (!grp.includes(normSlot)) continue;
        let matched = false;
        if (Array.isArray(mains)) {
          for (let i = 0; i < mains.length; i++) {
            const nm = (mains[i] === 'LWB') ? 'LB' : ((mains[i] === 'RWB') ? 'RB' : mains[i]);
            if (grp.includes(nm)) { matched = true; break; }
          }
        }
        if (!matched && Array.isArray(subs)) {
          for (let i = 0; i < subs.length; i++) {
            const ns = (subs[i] === 'LWB') ? 'LB' : ((subs[i] === 'RWB') ? 'RB' : subs[i]);
            if (grp.includes(ns)) { matched = true; break; }
          }
        }
        if (matched) {
          if (hasUtility) return _FIT_RESULT_SEMI_UTIL;
          if (checkOppositeFlank()) return _FIT_RESULT_SEMI_FOOT;
          return _FIT_RESULT_SEMI_STD;
        }
      }
    }
  }

  // 4. 完全不適性（70%発揮・重度ペナルティ）
  return hasUtility ? _FIT_RESULT_OUT_UTIL : _FIT_RESULT_OUT_STD;
}

const PLAYER_ATTR_KEYS = ['finishing', 'dribbling', 'passing', 'pace', 'defending', 'stamina'];

const POSITION_OVR_WEIGHTS = {
  GK:  { finishing: 0.00, dribbling: 0.00, passing: 0.16, pace: 0.06, defending: 0.74, stamina: 0.04 },
  CB:  { finishing: 0.02, dribbling: 0.04, passing: 0.14, pace: 0.14, defending: 0.56, stamina: 0.10 },
  LB:  { finishing: 0.02, dribbling: 0.10, passing: 0.14, pace: 0.22, defending: 0.32, stamina: 0.20 },
  RB:  { finishing: 0.02, dribbling: 0.10, passing: 0.14, pace: 0.22, defending: 0.32, stamina: 0.20 },
  SB:  { finishing: 0.02, dribbling: 0.10, passing: 0.14, pace: 0.22, defending: 0.32, stamina: 0.20 },
  LWB: { finishing: 0.02, dribbling: 0.10, passing: 0.14, pace: 0.22, defending: 0.32, stamina: 0.20 },
  RWB: { finishing: 0.02, dribbling: 0.10, passing: 0.14, pace: 0.22, defending: 0.32, stamina: 0.20 },
  DM:  { finishing: 0.04, dribbling: 0.10, passing: 0.24, pace: 0.06, defending: 0.38, stamina: 0.18 },
  CM:  { finishing: 0.08, dribbling: 0.16, passing: 0.28, pace: 0.10, defending: 0.18, stamina: 0.20 },
  LM:  { finishing: 0.10, dribbling: 0.20, passing: 0.20, pace: 0.24, defending: 0.08, stamina: 0.18 },
  RM:  { finishing: 0.10, dribbling: 0.20, passing: 0.20, pace: 0.24, defending: 0.08, stamina: 0.18 },
  SM:  { finishing: 0.10, dribbling: 0.20, passing: 0.20, pace: 0.24, defending: 0.08, stamina: 0.18 },
  AM:  { finishing: 0.20, dribbling: 0.26, passing: 0.30, pace: 0.12, defending: 0.04, stamina: 0.08 },
  LW:  { finishing: 0.20, dribbling: 0.26, passing: 0.14, pace: 0.28, defending: 0.02, stamina: 0.10 },
  RW:  { finishing: 0.20, dribbling: 0.26, passing: 0.14, pace: 0.28, defending: 0.02, stamina: 0.10 },
  WG:  { finishing: 0.20, dribbling: 0.26, passing: 0.14, pace: 0.28, defending: 0.02, stamina: 0.10 },
  CF:  { finishing: 0.40, dribbling: 0.16, passing: 0.12, pace: 0.22, defending: 0.02, stamina: 0.08 },
  ST:  { finishing: 0.40, dribbling: 0.16, passing: 0.12, pace: 0.22, defending: 0.02, stamina: 0.08 }
};

function getPositionOvrWeights(pos) {
  return POSITION_OVR_WEIGHTS[pos] || POSITION_OVR_WEIGHTS.CF;
}

/**
 * ポジション別の6能力ベース攻撃貢献ウェイト（各行合計 1.00）
 */
const POSITION_ATK_WEIGHTS = {
  GK:  { finishing: 0.00, dribbling: 0.04, passing: 0.72, pace: 0.12, defending: 0.10, stamina: 0.02 },
  CB:  { finishing: 0.10, dribbling: 0.10, passing: 0.46, pace: 0.24, defending: 0.04, stamina: 0.06 },
  LB:  { finishing: 0.06, dribbling: 0.22, passing: 0.30, pace: 0.32, defending: 0.00, stamina: 0.10 },
  RB:  { finishing: 0.06, dribbling: 0.22, passing: 0.30, pace: 0.32, defending: 0.00, stamina: 0.10 },
  SB:  { finishing: 0.06, dribbling: 0.22, passing: 0.30, pace: 0.32, defending: 0.00, stamina: 0.10 },
  LWB: { finishing: 0.06, dribbling: 0.24, passing: 0.30, pace: 0.30, defending: 0.00, stamina: 0.10 },
  RWB: { finishing: 0.06, dribbling: 0.24, passing: 0.30, pace: 0.30, defending: 0.00, stamina: 0.10 },
  DM:  { finishing: 0.08, dribbling: 0.18, passing: 0.50, pace: 0.14, defending: 0.04, stamina: 0.06 },
  CM:  { finishing: 0.14, dribbling: 0.24, passing: 0.42, pace: 0.14, defending: 0.00, stamina: 0.06 },
  LM:  { finishing: 0.14, dribbling: 0.28, passing: 0.26, pace: 0.26, defending: 0.00, stamina: 0.06 },
  RM:  { finishing: 0.14, dribbling: 0.28, passing: 0.26, pace: 0.26, defending: 0.00, stamina: 0.06 },
  SM:  { finishing: 0.14, dribbling: 0.28, passing: 0.26, pace: 0.26, defending: 0.00, stamina: 0.06 },
  AM:  { finishing: 0.22, dribbling: 0.28, passing: 0.36, pace: 0.12, defending: 0.00, stamina: 0.02 },
  LW:  { finishing: 0.18, dribbling: 0.34, passing: 0.18, pace: 0.28, defending: 0.00, stamina: 0.02 },
  RW:  { finishing: 0.18, dribbling: 0.34, passing: 0.18, pace: 0.28, defending: 0.00, stamina: 0.02 },
  WG:  { finishing: 0.18, dribbling: 0.34, passing: 0.18, pace: 0.28, defending: 0.00, stamina: 0.02 },
  CF:  { finishing: 0.48, dribbling: 0.16, passing: 0.10, pace: 0.24, defending: 0.00, stamina: 0.02 },
  ST:  { finishing: 0.48, dribbling: 0.16, passing: 0.10, pace: 0.24, defending: 0.00, stamina: 0.02 }
};

/**
 * ポジション別の6能力ベース守備貢献ウェイト（各行合計 1.00）
 */
const POSITION_DEF_WEIGHTS = {
  GK:  { finishing: 0.00, dribbling: 0.00, passing: 0.08, pace: 0.04, defending: 0.88, stamina: 0.00 },
  CB:  { finishing: 0.00, dribbling: 0.00, passing: 0.06, pace: 0.16, defending: 0.72, stamina: 0.06 },
  LB:  { finishing: 0.00, dribbling: 0.00, passing: 0.04, pace: 0.24, defending: 0.58, stamina: 0.14 },
  RB:  { finishing: 0.00, dribbling: 0.00, passing: 0.04, pace: 0.24, defending: 0.58, stamina: 0.14 },
  SB:  { finishing: 0.00, dribbling: 0.00, passing: 0.04, pace: 0.24, defending: 0.58, stamina: 0.14 },
  LWB: { finishing: 0.00, dribbling: 0.00, passing: 0.04, pace: 0.24, defending: 0.56, stamina: 0.16 },
  RWB: { finishing: 0.00, dribbling: 0.00, passing: 0.04, pace: 0.24, defending: 0.56, stamina: 0.16 },
  DM:  { finishing: 0.00, dribbling: 0.00, passing: 0.08, pace: 0.12, defending: 0.64, stamina: 0.16 },
  CM:  { finishing: 0.00, dribbling: 0.00, passing: 0.08, pace: 0.14, defending: 0.54, stamina: 0.24 },
  LM:  { finishing: 0.00, dribbling: 0.00, passing: 0.04, pace: 0.24, defending: 0.44, stamina: 0.28 },
  RM:  { finishing: 0.00, dribbling: 0.00, passing: 0.04, pace: 0.24, defending: 0.44, stamina: 0.28 },
  SM:  { finishing: 0.00, dribbling: 0.00, passing: 0.04, pace: 0.24, defending: 0.44, stamina: 0.28 },
  AM:  { finishing: 0.00, dribbling: 0.00, passing: 0.06, pace: 0.22, defending: 0.42, stamina: 0.30 },
  LW:  { finishing: 0.00, dribbling: 0.00, passing: 0.04, pace: 0.26, defending: 0.40, stamina: 0.30 },
  RW:  { finishing: 0.00, dribbling: 0.00, passing: 0.04, pace: 0.26, defending: 0.40, stamina: 0.30 },
  WG:  { finishing: 0.00, dribbling: 0.00, passing: 0.04, pace: 0.26, defending: 0.40, stamina: 0.30 },
  CF:  { finishing: 0.00, dribbling: 0.00, passing: 0.04, pace: 0.24, defending: 0.42, stamina: 0.30 },
  ST:  { finishing: 0.00, dribbling: 0.00, passing: 0.04, pace: 0.24, defending: 0.42, stamina: 0.30 }
};

function getPositionAtkWeights(pos) {
  return POSITION_ATK_WEIGHTS[pos] || POSITION_ATK_WEIGHTS.CM;
}

function getPositionDefWeights(pos) {
  return POSITION_DEF_WEIGHTS[pos] || POSITION_DEF_WEIGHTS.CM;
}

function _evalWeightedSixAttrs(attrs, weights) {
  return (
    (attrs.finishing || 50) * (weights.finishing || 0) +
    (attrs.dribbling || 50) * (weights.dribbling || 0) +
    (attrs.passing || 50) * (weights.passing || 0) +
    (attrs.pace || 50) * (weights.pace || 0) +
    (attrs.defending || 50) * (weights.defending || 0) +
    (attrs.stamina || 50) * (weights.stamina || 0)
  );
}

/**
 * 6大能力（決定力・ドリブル・パス・スピード・守備・スタミナ）と配置ポジションから攻撃・守備・スタミナ評価を算出
 */
function getPlayerAttackEval(p, slotOverride = null, attrsOverride = null) {
  const a = attrsOverride || getPlayerFiveAttributes(p);
  const slot = slotOverride || (p && (p.assignedPos || p.primaryPosition || p.preferredPosition || p.position || p.pos)) || 'CM';
  return _evalWeightedSixAttrs(a, getPositionAtkWeights(slot));
}

function getPlayerDefenseEval(p, slotOverride = null, attrsOverride = null) {
  const a = attrsOverride || getPlayerFiveAttributes(p);
  const slot = slotOverride || (p && (p.assignedPos || p.primaryPosition || p.preferredPosition || p.position || p.pos)) || 'CM';
  return _evalWeightedSixAttrs(a, getPositionDefWeights(slot));
}

function getPlayerStaminaVal(p, attrsOverride = null) {
  const a = attrsOverride || getPlayerFiveAttributes(p);
  return a.stamina;
}

/**
 * 選手の6大能力に基づく総合評価値（1〜99スケール）を算出
 */
function getPlayerOverallRating(p) {
  if (!p) return 50;
  const prefPos = p.primaryPosition || p.preferredPosition || p.position || p.pos || 'CF';
  const a = getPlayerFiveAttributes(p);
  const w = getPositionOvrWeights(prefPos);
  const raw =
    a.finishing * w.finishing +
    a.dribbling * w.dribbling +
    a.passing * w.passing +
    a.pace * w.pace +
    a.defending * w.defending +
    a.stamina * w.stamina;
  return clamp(Math.round(raw), 1, 99);
}

/**
 * メイン適性(100%)・サブ適性(92%)・適性外配置(80%)や負傷時を考慮した「実効総合力」を算出
 */
function getEffectivePlayerRating(p) {
  const baseOvr = getPlayerOverallRating(p);
  let factor = 1.0;

  if (p.isStarter && p.assignedPos) {
    const fitInfo = getPositionFitInfo(p, p.assignedPos);
    factor *= fitInfo.factor;
  }

  // 負傷中にもかかわらず強行出場している場合はさらに低下
  if (typeof isPlayerInjured === 'function' ? isPlayerInjured(p) : ((p.injuryDays || 0) > 0 || (p.injuryWeeks || 0) > 0)) {
    factor *= 0.75;
  }

  // 疲労度・調子・士気の統合補正
  factor *= getPlayerConditionPerformanceFactor(p);

  return clamp(Math.round(baseOvr * factor), 1, 99);
}

/**
 * 指定されたポジション枠（slotPos）に配置した場合の実効総合力をシミュレーション算出
 */
function getEffectivePlayerRatingForSlot(p, slotPos) {
  const baseOvr = getPlayerOverallRating(p);
  let factor = 1.0;

  if (slotPos) {
    const fitInfo = getPositionFitInfo(p, slotPos);
    factor *= fitInfo.factor;
  }
  if (typeof isPlayerInjured === 'function' ? isPlayerInjured(p) : ((p.injuryDays || 0) > 0 || (p.injuryWeeks || 0) > 0)) {
    factor *= 0.75;
  }

  // 疲労度・調子・士気の統合補正
  factor *= getPlayerConditionPerformanceFactor(p);

  return clamp(Math.round(baseOvr * factor), 1, 99);
}

/**
 * 選手の能力値と年齢に応じた週給（単位：£1K/週、£1K〜£260K/w）を算出
 * 呼び出し形式：
 *   - calculatePlayerWage(player, divKey)
 *   - calculatePlayerWage(pos, attributes, age, divKey)
 */
function calculatePlayerWage(posOrPlayer, attrsOrDiv, ageArg, divKeyArg = null) {
  let ovr;
  let age;
  let divKey = null;
  if (posOrPlayer && typeof posOrPlayer === 'object') {
    ovr = getPlayerOverallRating(posOrPlayer);
    age = posOrPlayer.age || 25;
    divKey = typeof attrsOrDiv === 'string' ? attrsOrDiv : null;
  } else if (attrsOrDiv && typeof attrsOrDiv === 'object') {
    ovr = getPlayerOverallRating({ pos: posOrPlayer, attributes: attrsOrDiv });
    age = ageArg || 25;
    divKey = divKeyArg;
  } else {
    // 旧シグネチャフォールバック (pos, atk, def, sta, age, divKey)
    const legacyOvr = getPlayerOverallRating({ pos: posOrPlayer, atk: attrsOrDiv, def: ageArg, sta: divKeyArg });
    ovr = legacyOvr;
    age = arguments[4] || 25;
    divKey = arguments[5] || null;
  }
  let baseWage;
  if (ovr <= 50) {
    baseWage = 1 + Math.max(0, ovr - 40) * 0.30;
  } else if (ovr <= 58) {
    baseWage = 4 + Math.max(0, ovr - 50) * 0.9;
  } else if (ovr <= 68) {
    baseWage = 12 + Math.pow(ovr - 58, 1.35) * 2.2;
  } else if (ovr <= 78) {
    baseWage = 38 + Math.pow(ovr - 68, 1.4) * 4.6;
  } else if (ovr <= 86) {
    baseWage = 95 + Math.pow(ovr - 78, 1.45) * 11.0;
  } else {
    baseWage = 185 + Math.pow(ovr - 86, 1.35) * 16.5;
  }

  // 実データ統計モデル（PLAYER_DEMOGRAPHICS_MODEL.wageModel）による週給カーブ＆年齢非対称性ブレンド
  const wModel = (typeof PLAYER_DEMOGRAPHICS_MODEL !== 'undefined' && PLAYER_DEMOGRAPHICS_MODEL && PLAYER_DEMOGRAPHICS_MODEL.wageModel)
    ? PLAYER_DEMOGRAPHICS_MODEL.wageModel
    : null;

  let ageFactor = 1.0;
  if (wModel && wModel.ageMult) {
    const clampedAge = clamp(Math.round(age || 25), 17, 38);
    const statAgeMult = wModel.ageMult[String(clampedAge)];
    if (typeof statAgeMult === 'number' && statAgeMult > 0) {
      ageFactor = statAgeMult;
    }
  } else {
    if (age <= 20) ageFactor = 0.82;
    else if (age >= 26 && age <= 29) ageFactor = 1.08;
    else if (age >= 32) ageFactor = 0.92;
  }

  if (wModel && wModel.baseWageKByOvr) {
    const clampedOvr = clamp(Math.round(ovr), 50, 94);
    const statBase = wModel.baseWageKByOvr[String(clampedOvr)];
    if (typeof statBase === 'number' && statBase > 0) {
      // ゲーム内経済レンジを維持しつつ実測カーブの傾きを45%ブレンド
      baseWage = baseWage * 0.55 + (statBase * 1.15) * 0.45;
    }
  }

  let divFactor = 1.0;
  if (divKey && wModel && wModel.divMult && typeof wModel.divMult[divKey] === 'number') {
    // クラブ階層による給与水準差を穏やかに反映
    divFactor = 0.60 + 0.40 * wModel.divMult[divKey];
  }

  const rounded = Math.round(baseWage * ageFactor * divFactor);
  return clamp(rounded, 1, 260);
}

/**
 * 選手の能力値と年齢に応じた年俸（週給 × 52、年間総年俸）を算出
 */
function calculatePlayerSalary(posOrPlayer, attrsOrDiv, ageArg) {
  const wage = calculatePlayerWage(posOrPlayer, attrsOrDiv, ageArg, arguments[3], arguments[4], arguments[5]);
  return wage * 52;
}

/**
 * 欧州サッカーの現実的な相場感に適合した市場価値（Market Value / 単位：£1K）を算出
 * 基準額テーブル（OVR 65〜85+）：
 *   - OVR 65〜69: £1.5M 〜 £4.0M
 *   - OVR 70〜74: £5.0M 〜 £15.0M
 *   - OVR 75〜79: £16.0M 〜 £35.0M
 *   - OVR 80〜84: £40.0M 〜 £75.0M
 *   - OVR 85以上（ワールドクラス）: £80.0M 〜 最大£130.0M
 * 補正係数：
 *   - 年齢補正：18〜23歳（x1.2〜1.4）、24〜28歳（x1.0）、29〜32歳（x0.75）、33歳以上（x0.4〜0.5）
 *   - 契約残り補正：残り1年未満は市場価値が半減（フリー移籍リスク）
 */

/**
 * 選手の利き足バッジHTMLを生成（全ポジション共通：右足 / 左足 / 両足）
 */
function formatFootBadge(player) {
  if (!player) return '';
  const foot = player.preferredFoot || 'Right';
  const isLeft = foot === 'Left';
  const isBoth = foot === 'Both';
  const label = isLeft ? '左利き' : (isBoth ? '両利き' : '右利き');
  const leftFill = '#ffffff';
  const rightFill = '#ffffff';
  const leftOp = (isLeft || isBoth) ? '1' : '0.24';
  const rightOp = (!isLeft || isBoth) ? '1' : '0.24';
  const footPath = 'M6.8 2.2c-1.8 0-3 2.1-2.7 5.2.2 2 .9 3.6 1 4.9.1 1.1-.3 2-.1 3.2.2 1.2 1.1 1.9 2.1 1.9 1.1 0 1.9-.8 2-2 .1-1.2-.3-2.3-.1-3.6.3-1.5 1.1-3.2 1-5.4-.1-2.6-1.5-4.2-3.2-4.2z';
  return `<span class="foot-badge ${isBoth ? 'foot-badge-both' : ''}" title="${label}" aria-label="${label}"><svg class="foot-print-svg" width="22" height="17" viewBox="0 0 24 20" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="${footPath}" fill="${leftFill}" opacity="${leftOp}"/><g transform="translate(24,0) scale(-1,1)"><path d="${footPath}" fill="${rightFill}" opacity="${rightOp}"/></g></svg></span>`;
}

function getFootShortText(player) {
  if (!player) return '右足';
  const foot = player.preferredFoot || 'Right';
  if (foot === 'Left') return '左足';
  if (foot === 'Both') return '両足';
  return '右足';
}

/**
 * OVR・年齢・残り契約年数・成績実績（任意）から市場価値（£k単位）を算出するコアロジック
 * 学習済み統計モデル（MARKET_VALUE_MODEL）が存在する場合は実測OVRカーブ・年齢倍率・ポジション倍率を参照する
 */
/**
 * 本ゲームのOVR分布（1部中堅68〜72・強豪78〜82・2部60〜66）を
 * 学習元統計モデル（MARKET_VALUE_MODEL）のOVRスケールへ非線形マッピングする
 */
function mapGameOvrToMarketLookupOvr(gameOvr) {
  const anchors = [
    [50, 55.0],
    [55, 61.0],
    [60, 66.5],
    [65, 72.0],
    [70, 76.5],
    [75, 80.0],
    [80, 83.5],
    [85, 87.0],
    [90, 90.5],
    [94, 94.0]
  ];
  if (gameOvr <= anchors[0][0]) return anchors[0][1] - (anchors[0][0] - gameOvr);
  if (gameOvr >= anchors[anchors.length - 1][0]) return gameOvr;
  for (let i = 0; i < anchors.length - 1; i++) {
    const [x0, y0] = anchors[i];
    const [x1, y1] = anchors[i + 1];
    if (gameOvr >= x0 && gameOvr <= x1) {
      const t = (gameOvr - x0) / (x1 - x0);
      return y0 + (y1 - y0) * t;
    }
  }
  return gameOvr;
}

const MV_POS_MULT_OVERRIDES = {
  GK: 0.64,
  CB: 0.90,
  SB: 0.85,
  DM: 0.90,
  CM: 1.00,
  AM: 1.00,
  WG: 1.00,
  CF: 1.02
};

const MV_SOFT_CAP_BY_POS = {
  GK: { th: 20000, max: 72000 },
  CB: { th: 58000, max: 152000 },
  SB: { th: 42000, max: 120000 },
  DM: { th: 55000, max: 150000 },
  CM: { th: 95000, max: 220000 },
  AM: { th: 135000, max: 270000 },
  WG: { th: 135000, max: 270000 },
  CF: { th: 140000, max: 280000 }
};

function applyMarketValueSoftCap(val, threshold, maxCap) {
  if (val <= threshold || maxCap <= threshold) return val;
  const excess = val - threshold;
  const room = maxCap - threshold;
  return threshold + room * (excess / (excess + room));
}

function calculateMarketValueFromOvrAndAge(ovr, age = 25, contractYears = 2, perfStats = null, marketBoostMult = 1.0) {
  const safeOvr = (typeof ovr === 'number' && !Number.isNaN(ovr)) ? ovr : 70;
  const safeAge = (typeof age === 'number' && !Number.isNaN(age)) ? age : 25;
  const safeContractYears = (typeof contractYears === 'number' && !Number.isNaN(contractYears)) ? contractYears : 2;
  const rawPos = (perfStats && typeof perfStats === 'object' && perfStats.pos) ? String(perfStats.pos).toUpperCase() : '';

  const resolveDetailPosForMV = (pos) => {
    if (pos === 'GK') return 'GK';
    if (pos === 'CB' || pos === 'DF') return 'CB';
    if (['LB', 'RB', 'SB', 'LWB', 'RWB'].includes(pos)) return 'SB';
    if (pos === 'DM') return 'DM';
    if (pos === 'AM') return 'AM';
    if (['LW', 'RW', 'WG', 'LM', 'RM', 'SM'].includes(pos)) return 'WG';
    if (['CF', 'ST', 'FW'].includes(pos)) return 'CF';
    return 'CM';
  };
  const detailPos = resolveDetailPosForMV(rawPos);
  const mvModel = (typeof MARKET_VALUE_MODEL !== 'undefined' && MARKET_VALUE_MODEL) ? MARKET_VALUE_MODEL : null;
  const lookupOvr = mapGameOvrToMarketLookupOvr(safeOvr);

  let baseVal = 0;
  if (mvModel && mvModel.baseValueByOvr) {
    const clampedOvr = clamp(lookupOvr, 50, 95);
    const lo = Math.floor(clampedOvr);
    const hi = Math.min(94, Math.ceil(clampedOvr));
    const vLo = Number(mvModel.baseValueByOvr[String(Math.min(94, lo))]) || 300;
    const vHi = Number(mvModel.baseValueByOvr[String(hi)]) || vLo;
    const frac = clampedOvr - lo;
    baseVal = vLo + (vHi - vLo) * frac;
    if (lookupOvr > 94) {
      baseVal *= Math.pow(1.08, Math.min(4, lookupOvr - 94));
    }
  } else {
    if (lookupOvr < 60) {
      baseVal = 200 + Math.max(0, lookupOvr - 50) * 25;
    } else if (lookupOvr <= 64) {
      baseVal = 450 + ((lookupOvr - 60) / 4) * 750;
    } else if (lookupOvr <= 69) {
      baseVal = 1300 + ((lookupOvr - 65) / 4) * 1500;
    } else if (lookupOvr <= 74) {
      baseVal = 3000 + ((lookupOvr - 70) / 4) * 6000;
    } else if (lookupOvr <= 79) {
      baseVal = 10500 + ((lookupOvr - 75) / 4) * 11500;
    } else if (lookupOvr <= 84) {
      baseVal = 24000 + ((lookupOvr - 80) / 4) * 22000;
    } else if (lookupOvr <= 87) {
      baseVal = 50000 + ((lookupOvr - 85) / 2) * 26000;
    } else {
      baseVal = 84000 + (Math.min(7, lookupOvr - 88) / 7) * 61000;
    }
  }

  // 年齢補正：学習済み統計カーブ（OUTFIELD / GK 別）を参照。若手プレミアムは高OVR帯の暴騰を抑えつつ自然に適用
  let ageFactor = 1.0;
  if (mvModel && mvModel.ageMultiplierByGroup) {
    const grp = detailPos === 'GK' ? 'GK' : 'OUTFIELD';
    const grpTable = mvModel.ageMultiplierByGroup[grp] || mvModel.ageMultiplierByGroup.OUTFIELD;
    const ageKey = String(clamp(Math.round(safeAge), 17, 38));
    const rawAgeM = (grpTable && typeof grpTable[ageKey] === 'number') ? grpTable[ageKey] : 1.0;
    // 若手・成長期の将来性プレミアムは17〜25歳を通して同じ減衰式を適用し、23〜24歳の逆転と高OVR帯の暴騰を抑制
    if (rawAgeM > 1.0) {
      const ovrPotScale = 1.0 - clamp((safeOvr - 80) / 14, 0, 1) * 0.50;
      ageFactor = 1.0 + Math.min(0.32, (rawAgeM - 1.0) * 0.58 * ovrPotScale);
    } else if (detailPos === 'GK' && safeAge >= 31) {
      // GKはフィールド選手より選手寿命が長いため31歳以上の下落をややマイルドに補正
      ageFactor = Math.max(0.22, rawAgeM * 1.15);
    } else {
      ageFactor = clamp(rawAgeM, 0.14, 1.32);
    }
  } else {
    if (safeAge <= 19) ageFactor = 1.18;
    else if (safeAge <= 21) ageFactor = 1.12;
    else if (safeAge <= 23) ageFactor = 1.06;
    else if (safeAge <= 25) ageFactor = 1.02;
    else if (safeAge <= 28) ageFactor = 1.00;
    else if (safeAge === 29) ageFactor = 0.86;
    else if (safeAge === 30) ageFactor = 0.72;
    else if (safeAge === 31) ageFactor = 0.58;
    else if (safeAge === 32) ageFactor = 0.46;
    else if (safeAge === 33) ageFactor = 0.36;
    else if (safeAge === 34) ageFactor = 0.28;
    else ageFactor = 0.22;
  }

  // 契約残り年数による補正
  let contractFactor = 1.0;
  if (safeContractYears <= 1) {
    contractFactor = 0.92;
  } else if (safeContractYears === 2) {
    contractFactor = 0.97;
  } else if (safeContractYears >= 4) {
    contractFactor = 1.04;
  }

  // ポジションによる市場相場補正（守備的ポジションの高騰を抑えた補正テーブルを優先）
  let posFactor = 1.0;
  if (typeof MV_POS_MULT_OVERRIDES[detailPos] === 'number') {
    posFactor = MV_POS_MULT_OVERRIDES[detailPos];
  } else if (mvModel && mvModel.positionMultiplier && typeof mvModel.positionMultiplier[detailPos] === 'number') {
    posFactor = mvModel.positionMultiplier[detailPos];
  } else if (rawPos === 'GK') {
    posFactor = 0.85;
  } else if (rawPos === 'CB' || rawPos === 'LB' || rawPos === 'RB' || rawPos === 'LWB' || rawPos === 'RWB' || rawPos === 'SB' || rawPos === 'DF') {
    posFactor = 0.94;
  } else if (rawPos === 'CF' || rawPos === 'ST' || rawPos === 'LW' || rawPos === 'RW' || rawPos === 'WG' || rawPos === 'AM' || rawPos === 'FW') {
    posFactor = 1.05;
  }

  // 年別成績（出場数・平均評価点・G/A貢献）に基づく活躍度補正（上限を抑えてOVR超えの暴騰を防止）
  let perfFactor = 1.0;
  if (perfStats && typeof perfStats === 'object') {
    const apps = typeof perfStats.appearances === 'number' ? perfStats.appearances : null;
    const avgR = typeof perfStats.avgRating === 'number' && !Number.isNaN(perfStats.avgRating) ? perfStats.avgRating : null;
    const goals = typeof perfStats.goals === 'number' ? perfStats.goals : 0;
    const assists = typeof perfStats.assists === 'number' ? perfStats.assists : 0;

    let mod = 0;
    if (avgR !== null && (apps === null || apps > 0)) {
      mod += clamp((avgR - 6.75) * 0.11, -0.11, 0.10);
    }
    if (apps !== null) {
      if (apps === 0) mod -= 0.10;
      else if (apps <= 8) mod -= 0.05;
      else if (apps >= 28) mod += 0.03;
    }
    if (rawPos !== 'GK' && apps !== null && apps >= 10) {
      const gaRate = (goals + assists * 0.8) / apps;
      if (gaRate >= 0.65) mod += 0.05;
      else if (gaRate >= 0.35) mod += 0.025;
    }
    perfFactor = clamp(1.0 + mod, 0.82, 1.14);
  }

  // プロ通算出場実績に基づく未証明ディスカウント（実戦実績ゼロでの超高額評価を防止）
  let careerFactor = 1.0;
  if (perfStats && typeof perfStats.careerApps === 'number') {
    const cApps = perfStats.careerApps;
    if (cApps <= 0) careerFactor = 0.50;
    else if (cApps < 10) careerFactor = 0.65 + (cApps / 10) * 0.15;
    else if (cApps < 25) careerFactor = 0.80 + ((cApps - 10) / 15) * 0.20;
  }

  const safeBoostMult = (typeof marketBoostMult === 'number' && !Number.isNaN(marketBoostMult) && marketBoostMult > 1.0)
    ? marketBoostMult
    : 1.0;
  let rawFee = baseVal * ageFactor * contractFactor * posFactor * perfFactor * careerFactor;
  // ワールドトップ層（OVR 88+・全盛期前〜27歳中心）の攻撃系・CMをさらに引き離す
  const isSuperstarAttPos = (detailPos === 'CF' || detailPos === 'WG' || detailPos === 'AM');
  const isSuperstarCmPos = (detailPos === 'CM');
  if ((isSuperstarAttPos || isSuperstarCmPos) && safeOvr > 87) {
    const ovrEx = Math.min(7, safeOvr - 87);
    // 25歳以下=1.00 -> 27歳=0.66 -> 28歳=0.49 -> 30歳以上=0.15（段差なく線形減衰）
    const ageWeight = 1.0 - clamp((safeAge - 25) / 5, 0, 1) * 0.85;
    const posWeight = isSuperstarAttPos ? 1.0 : 0.55;
    const superstarMult = 1.0 + Math.min(0.75, Math.pow(ovrEx, 1.15) * 0.135 * posWeight * ageWeight);
    rawFee *= superstarMult;
  }
  rawFee *= safeBoostMult;
  const softCapCfg = MV_SOFT_CAP_BY_POS[detailPos] || MV_SOFT_CAP_BY_POS.CM;
  const effMax = safeBoostMult > 1.0 ? Math.round(softCapCfg.max * 1.08) : softCapCfg.max;
  const fee = Math.round(applyMarketValueSoftCap(rawFee, softCapCfg.th, effMax) / 100) * 100;
  return clamp(fee, safeBoostMult > 1.0 ? 100 : 200, effMax);
}

function isWchMarketBoostActive(player) {
  const boost = player && player.wchMarketBoost;
  if (!boost || typeof boost.mult !== 'number' || boost.mult <= 1) return false;
  const curSeason = (typeof gameState !== 'undefined' && gameState && typeof gameState.season === 'number')
    ? gameState.season
    : 1;
  return typeof boost.expiresSeason === 'number' ? boost.expiresSeason >= curSeason : true;
}

function calculatePlayerMarketValue(player) {
  if (!player) return 1000;

  // 6大能力からの動的OVR算出を最優先し、成長・衰えを即座に反映
  let ovr = 70;
  if (typeof getPlayerOverallRating === 'function' && (player.attributes || typeof player.ovr === 'number' || typeof player.atk === 'number')) {
    const calc = getPlayerOverallRating(player);
    if (typeof calc === 'number' && !Number.isNaN(calc)) {
      ovr = calc;
    }
  } else if (typeof player.ovr === 'number' && !Number.isNaN(player.ovr)) {
    ovr = player.ovr;
  }

  const age = typeof player.age === 'number' && !Number.isNaN(player.age) ? player.age : 25;
  const contractYears = player.contractYears !== undefined ? player.contractYears : 2;
  const curApps = typeof player.appearances === 'number' ? player.appearances : 0;
  const histAppsSum = Array.isArray(player.seasonHistory)
    ? player.seasonHistory.reduce((sum, r) => sum + (r && typeof r.appearances === 'number' ? r.appearances : 0), 0)
    : 0;
  const careerStatApps = (player.careerStats && typeof player.careerStats.appearances === 'number')
    ? player.careerStats.appearances
    : 0;
  const careerApps = Math.max(careerStatApps, histAppsSum + curApps, curApps);

  const posStr = player.primaryPosition || player.pos || '';
  const lastSh = (Array.isArray(player.seasonHistory) && player.seasonHistory.length > 0)
    ? player.seasonHistory[player.seasonHistory.length - 1]
    : null;
  let perfStats = { careerApps, pos: posStr };

  if (curApps >= 15 || (curApps >= 5 && !lastSh)) {
    const avgR = getPlayerAverageRating(player);
    perfStats = {
      appearances: curApps,
      goals: player.goals || 0,
      assists: player.assists || 0,
      avgRating: avgR,
      pos: posStr,
      careerApps
    };
  } else if (curApps >= 1 && lastSh) {
    // 序盤（1〜14試合）は過去直近シーズンと今季実績を出場比率でブレンドし、開幕直後の急落・急騰を抑制
    const wCur = curApps / 15;
    const wPrev = 1 - wCur;
    const curAvgR = getPlayerAverageRating(player);
    const parsedPrevR = parseFloat(lastSh.avgRating);
    const hasPrevR = !Number.isNaN(parsedPrevR);

    const prevApps = typeof lastSh.appearances === 'number' ? lastSh.appearances : curApps;
    const prevGaDenom = Math.max(1, prevApps);
    const blendedGoalRate = wPrev * ((lastSh.goals || 0) / prevGaDenom) + wCur * ((player.goals || 0) / curApps);
    const blendedAssistRate = wPrev * ((lastSh.assists || 0) / prevGaDenom) + wCur * ((player.assists || 0) / curApps);
    const projectedApps = clamp(Math.round(prevApps * wPrev + Math.min(38, curApps * 2.1) * wCur), 1, 38);

    let blendedAvgR = null;
    if (curAvgR !== null && hasPrevR) {
      blendedAvgR = wPrev * parsedPrevR + wCur * curAvgR;
    } else if (curAvgR !== null) {
      blendedAvgR = curAvgR;
    } else if (hasPrevR) {
      blendedAvgR = parsedPrevR;
    }

    perfStats = {
      appearances: projectedApps,
      goals: Math.round(blendedGoalRate * projectedApps),
      assists: Math.round(blendedAssistRate * projectedApps),
      avgRating: blendedAvgR,
      pos: posStr,
      careerApps
    };
  } else if (lastSh) {
    // 開幕前（0試合）は直近の過去シーズン実績を引き継いで連続性を保つ
    const parsedR = parseFloat(lastSh.avgRating);
    perfStats = {
      appearances: typeof lastSh.appearances === 'number' ? lastSh.appearances : curApps,
      goals: lastSh.goals || 0,
      assists: lastSh.assists || 0,
      avgRating: Number.isNaN(parsedR) ? null : parsedR,
      pos: posStr,
      careerApps
    };
  }
  const wchBoostMult = isWchMarketBoostActive(player) ? player.wchMarketBoost.mult : 1.0;
  const baseMarketVal = calculateMarketValueFromOvrAndAge(ovr, age, contractYears, perfStats, wchBoostMult);
  const injMult = typeof getInjuryMarketValueMultiplier === 'function'
    ? getInjuryMarketValueMultiplier(player)
    : 1.0;
  const maxCap = Math.round(MV_SOFT_CAP_BY_POS.CF.max * 1.08);
  return injMult < 1.0
    ? clamp(Math.round((baseMarketVal * injMult) / 100) * 100, 100, maxCap)
    : baseMarketVal;
}

/**
 * 移籍市場における要求移籍金（Ask Price / 取引目安価格）の算出
 * すべての有償移籍対象選手で「要求移籍金 >= 市場価値」を保証する。
 * 契約残り1年や売却リスト選手は上乗せ幅が小さく（1.00倍〜1.10倍）、長期契約・主力ほど契約保護プレミアムが乗る。
 */
function calculateTransferFee(player) {
  if (!player || player.isFreeAgent) return 0;
  const contractYears = player.contractYears !== undefined ? player.contractYears : 2;
  if (contractYears <= 0) return 0;

  const MAX_ASK_FEE = 360000;
  const marketVal = calculatePlayerMarketValue(player);
  const ovr = typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(player) : (player.ovr || 70);
  const age = player.age || 25;

  if (player.transferListed) {
    // 売却リスト掲載時はプレミアなしの市場価値相当額（市場価値は下回らない）
    return clamp(marketVal, 200, MAX_ASK_FEE);
  }

  if (contractYears <= 1) {
    // 市場価値側で既に契約残1年補正(0.95x)が反映されているため、要求移籍金は市場価値以上（1.00x〜1.10x）とする
    let expiringRatio = 1.02;
    if (age <= 23 && ovr >= 80) {
      expiringRatio = 1.10;
    } else if (age <= 23 || ovr >= 80) {
      expiringRatio = 1.06;
    } else if (age >= 32) {
      expiringRatio = 1.00;
    }
    const expiringFee = clamp(Math.round((marketVal * expiringRatio) / 100) * 100, marketVal, MAX_ASK_FEE);
    return Math.max(marketVal, expiringFee);
  }

  // 契約残2年以上は契約保護プレミアム・主力評価・将来性による要求移籍金（市場価値以上を厳密保証）
  let askRatio = contractYears >= 4 ? 1.28 : (contractYears === 3 ? 1.18 : 1.08);
  if (player.isStarter) {
    askRatio += 0.08;
  }
  if ((age <= 23 && ovr >= 78) || ovr >= 83) {
    askRatio += 0.07;
  } else if (age >= 30 && !player.isStarter) {
    askRatio -= 0.04;
  }

  const keyStr = String(player.id || player.name || '');
  let idHash = 0;
  for (let i = 0; i < keyStr.length; i++) {
    idHash = ((idHash << 5) - idHash) + keyStr.charCodeAt(i);
    idHash |= 0;
  }
  askRatio += ((Math.abs(idHash) % 6) - 2) * 0.01;
  askRatio = Math.max(1.02, askRatio);

  let askFee = clamp(Math.round((marketVal * askRatio) / 100) * 100, marketVal, MAX_ASK_FEE);
  if (askFee <= marketVal && marketVal < MAX_ASK_FEE) {
    askFee = clamp(marketVal + 100, marketVal, MAX_ASK_FEE);
  }
  return Math.max(marketVal, askFee);
}

// ==========================================================================
// 3. 人名・特徴タグ・初期キャリア・背番号・6大パラメータ算出
// ==========================================================================

/**
 * 国籍に応じたリアルな架空欧州選手名（表示名・フルネーム）を生成
 * 例: displayName: "J. Bennett", fullName: "Jack Bennett"
 */
function generatePlayerName(nationality, usedNames) {
  const natKey = (nationality && NATIONALITY_NAME_DATABASE[nationality]) ? nationality : 'England';
  const natData = NATIONALITY_NAME_DATABASE[natKey] || NATIONALITY_NAME_DATABASE.England;
  const firstPool = natData.firstNames;
  const lastPool = natData.lastNames;

  // 1. 通常の名＋姓（フルネーム単位での重複を回避。別クラブの同イニシャル異名は現実通り許容）
  for (let attempt = 0; attempt < 120; attempt++) {
    const firstName = firstPool[randInt(0, firstPool.length - 1)];
    const lastName = lastPool[randInt(0, lastPool.length - 1)];
    const initial = firstName.charAt(0);
    const displayName = `${initial}. ${lastName}`;
    const fullName = `${firstName} ${lastName}`;

    if (!usedNames || !usedNames.has(fullName)) {
      if (usedNames) {
        usedNames.add(fullName);
      }
      return {
        displayName,
        fullName,
        firstName,
        lastName,
        nationality: natKey
      };
    }
  }

  // 2. プール飽和時のフォールバック：数字は付けず複合姓（ハイフン繋ぎ）で自然な名前を生成
  for (let attempt = 0; attempt < 80; attempt++) {
    const firstName = firstPool[randInt(0, firstPool.length - 1)];
    const lastA = lastPool[randInt(0, lastPool.length - 1)];
    const lastB = lastPool[randInt(0, lastPool.length - 1)];
    if (lastA === lastB) continue;
    const compoundLast = `${lastA}-${lastB}`;
    const displayName = `${firstName.charAt(0)}. ${compoundLast}`;
    const fullName = `${firstName} ${compoundLast}`;
    if (!usedNames || !usedNames.has(fullName)) {
      if (usedNames) {
        usedNames.add(fullName);
      }
      return {
        displayName,
        fullName,
        firstName,
        lastName: compoundLast,
        nationality: natKey
      };
    }
  }

  // 3. 最終フォールバック：ミドルイニシャル付与（数字サフィックスは一切使用しない）
  const fName = firstPool[randInt(0, firstPool.length - 1)];
  const lName = lastPool[randInt(0, lastPool.length - 1)];
  const midInitial = firstPool[randInt(0, firstPool.length - 1)].charAt(0);
  const displayName = `${fName.charAt(0)}.${midInitial}. ${lName}`;
  const fullName = `${fName} ${midInitial}. ${lName}`;
  if (usedNames) {
    usedNames.add(fullName);
  }
  return {
    displayName,
    fullName,
    firstName: `${fName} ${midInitial}.`,
    lastName: lName,
    nationality: natKey
  };
}

/**
 * 従来の互換用: 重複しない選手名（表示名）を生成
 */
function generateUniqueName(usedNames, nationality = null) {
  const nat = nationality || NATIONALITIES[randInt(0, NATIONALITIES.length - 1)];
  const res = generatePlayerName(nat, usedNames);
  return res.displayName;
}

/**
 * 監督・コーチ・GM等のスタッフ用架空欧州人名ジェネレーター
 * 例: { displayName: "L. Vance", fullName: "Lucas Vance", nationality: "England" }
 */
function generateRandomStaffName(nationality = null, usedNames = null) {
  const natKeys = (typeof NATIONALITIES !== 'undefined' && Array.isArray(NATIONALITIES) && NATIONALITIES.length > 0)
    ? NATIONALITIES
    : (typeof NATIONALITY_NAME_DATABASE !== 'undefined' ? Object.keys(NATIONALITY_NAME_DATABASE) : ['England', 'France', 'Spain', 'Germany', 'Italy', 'Netherlands', 'Portugal']);

  const nat = (nationality && typeof NATIONALITY_NAME_DATABASE !== 'undefined' && NATIONALITY_NAME_DATABASE[nationality])
    ? nationality
    : natKeys[randInt(0, natKeys.length - 1)];

  return generatePlayerName(nat, usedNames);
}

/**
 * 利き足（'Right', 'Left', 'Both'）を生成
 */
/**
 * ポジションおよび現代サッカーの戦術傾向に応じた利き足の生成
 * 【RW（右ウイング）】：左利き 55%、右利き 35%、両足 10%
 * 【LW（左ウイング）】：右利き 55%、左利き 35%、両足 10%
 * 【他ポジション（CF, CM, CB, SB等）】：右利き 70%、左利き 25%、両足 5%
 */
function generatePreferredFoot(pos) {
  const r = Math.random();
  const footModel = (typeof PLAYER_DEMOGRAPHICS_MODEL !== 'undefined' && PLAYER_DEMOGRAPHICS_MODEL && PLAYER_DEMOGRAPHICS_MODEL.footByPos)
    ? PLAYER_DEMOGRAPHICS_MODEL.footByPos[pos]
    : null;
  if (footModel && typeof footModel.Right === 'number' && typeof footModel.Left === 'number') {
    if (r < footModel.Right) return 'Right';
    if (r < footModel.Right + footModel.Left) return 'Left';
    return 'Both';
  }
  if (pos === 'RW') {
    if (r < 0.55) return 'Left';   // 左利き 55%
    if (r < 0.90) return 'Right';  // 右利き 35%
    return 'Both';                 // 両足 10%
  }
  if (pos === 'LW') {
    if (r < 0.55) return 'Right';  // 右利き 55%
    if (r < 0.90) return 'Left';   // 左利き 35%
    return 'Both';                 // 両足 10%
  }
  // 他ポジション（CF, CM, CB, SB, GK, DM, AM, LB, RB等）
  if (r < 0.70) return 'Right';    // 右利き 70%
  if (r < 0.95) return 'Left';     // 左利き 25%
  return 'Both';                   // 両足 5%
}

/**
 * ポジションに応じたリアルな身長（実測正規分布ベース）を生成
 */
function generatePlayerHeight(pos) {
  const heightModel = (typeof PLAYER_DEMOGRAPHICS_MODEL !== 'undefined' && PLAYER_DEMOGRAPHICS_MODEL && PLAYER_DEMOGRAPHICS_MODEL.heightByPos)
    ? (PLAYER_DEMOGRAPHICS_MODEL.heightByPos[pos] || PLAYER_DEMOGRAPHICS_MODEL.heightByPos.CM)
    : null;
  if (heightModel && typeof heightModel.mean === 'number' && typeof heightModel.std === 'number') {
    // Box-Muller 法で実測平均・標準偏差の正規分布からサンプリング
    const u1 = Math.max(1e-7, Math.random());
    const u2 = Math.random();
    const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
    const sampled = Math.round(heightModel.mean + z * heightModel.std);
    return clamp(sampled, heightModel.min || 165, heightModel.max || 202);
  }
  switch (pos) {
    case 'GK':
      return randInt(186, 195);
    case 'CB':
      return randInt(183, 194);
    case 'CF':
      return randInt(177, 193);
    case 'DM':
      return randInt(176, 190);
    case 'LB':
    case 'RB':
    case 'SB':
    case 'LM':
    case 'RM':
    case 'SM':
    case 'LW':
    case 'RW':
    case 'WG':
    default:
      return randInt(172, 186);
  }
}

/**
 * 選手特徴カテゴリ定義（7カテゴリ）
 */
const PLAYER_TRAIT_CATEGORIES = {
  shooting:  { key: 'shooting',  label: 'シュート',       accentClass: 'is-cat-shooting' },
  dribbling: { key: 'dribbling', label: 'ドリブル・突破', accentClass: 'is-cat-dribbling' },
  passing:   { key: 'passing',   label: 'パス・SP',       accentClass: 'is-cat-passing' },
  defending: { key: 'defending', label: '守備・デュエル', accentClass: 'is-cat-defending' },
  gk:        { key: 'gk',        label: 'GK専用',         accentClass: 'is-cat-gk' },
  physical:  { key: 'physical',  label: 'フィジカル・適性', accentClass: 'is-cat-physical' },
  mental:    { key: 'mental',    label: 'メンタル・状況', accentClass: 'is-cat-mental' }
};

const TRAIT_STAT_LABELS_JA = {
  finishing: '決定力',
  dribbling: 'ドリブル',
  passing:   'パス',
  pace:      '走力',
  defending: '守備',
  stamina:   'スタミナ'
};

const TRAIT_STAT_BUFF_CAP = 12;
const PLAYER_TRAIT_SYSTEM_VERSION = 2;

/**
 * 構造化・選手特徴（スキル）カタログ（UI説明・実効6能力バフ・試合補正の単一ソース）
 */
const PLAYER_TRAIT_CATALOG = {
  '決定力の鬼': {
    category: 'shooting',
    condition: '常時',
    description: 'ゴール前での高いシュート精度により、決定力を大きく引き上げて枠内決定率を高める。',
    statBuffs: { finishing: 5 },
    matchMods: { shotAccuracyBonus: 0.04 }
  },
  'ラインブレイカー': {
    category: 'shooting',
    condition: 'FW・AM配置時（戦術「カウンター」選択時はさらに強化）',
    description: 'DFラインの背後へ抜け出す動きに優れ、前線での得点機会を増やす。チーム戦術に「カウンター」を選択すると裏抜けの威力がさらに高まる。',
    slotBuffs: { FW: { finishing: 3, pace: 4 }, AM: { finishing: 3, pace: 4 } },
    tacticBuffs: { counter: { pace: 3, finishing: 1 } },
    matchMods: { breakawayBonus: 0.05 }
  },
  '空中戦の覇者': {
    category: 'shooting',
    condition: 'FW・CB・GK配置時（戦術「ワイドアタック」選択時はFW強化）',
    description: 'ハイボールやクロスに対する競り合いに強く、前線のヘディング得点力と最終ライン・GKの空中対応力を高める。',
    slotBuffs: { FW: { finishing: 4 }, CB: { defending: 4 }, GK: { defending: 3 } },
    tacticBuffs: { wingplay: { finishing: 2 } },
    matchMods: { headerBonus: 0.14 }
  },
  'スピードスター': {
    category: 'dribbling',
    condition: '常時（戦術「カウンター」「ワイドアタック」選択時はさらに強化）',
    description: '爆発的な加速力と突破力で試合中の走行スピードを引き上げる。チーム戦術「カウンター」または「ワイドアタック」選択時に真価を発揮する。',
    statBuffs: { pace: 5, dribbling: 2 },
    tacticBuffs: { counter: { pace: 3 }, wingplay: { pace: 3 } },
    matchMods: { sprintSpeedBonus: 0.04 }
  },
  'チャンスメイカー': {
    category: 'passing',
    condition: '常時',
    description: '決定的なパスやドリブル突破で味方の得点機を演出し、攻撃の創造性を高める。',
    statBuffs: { passing: 4, dribbling: 3 },
    matchMods: { throughPassBonus: 0.04 }
  },
  '高精度キッカー': {
    category: 'passing',
    condition: '常時',
    description: '正確無比なキック精度を備え、流れの中での配球に加えて直接FKやコーナーキックの精度を高める。',
    statBuffs: { passing: 4, finishing: 2 },
    matchMods: { freeKickBonus: 0.08, crossBonus: 0.05 }
  },
  'ビルドアップの起点': {
    category: 'passing',
    condition: '常時（戦術「ポゼッション」選択時はさらに強化）',
    description: '後方・中盤からの落ち着いた配球でプレスを回避する。チーム戦術に「ポゼッション」を選択すると組み立ての安定感がさらに増す。',
    statBuffs: { passing: 4, defending: 2 },
    tacticBuffs: { possession: { passing: 3, dribbling: 2 } },
    matchMods: { pressResistBonus: 0.04 }
  },
  '鉄壁の対人守備': {
    category: 'defending',
    condition: '常時',
    description: '1対1のデュエルと粘り強いマークで相手の突破を封じ込め、守備ラインを安定させる。',
    statBuffs: { defending: 5 },
    matchMods: { tackleBonus: 0.05 }
  },
  '守護神の反射神経': {
    category: 'gk',
    condition: 'GK配置時',
    description: '鋭い反応速度によるビッグセーブで失点を防ぎ、ゴール前の守備力を大きく高める。',
    slotBuffs: { GK: { defending: 6 } },
    matchMods: { gkSaveBonus: 0.05 }
  },
  '万能ユーティリティ': {
    category: 'physical',
    condition: '本適性以外のポジション配置時',
    description: '本適性以外のポジションに配置された際の能力低下を大きく緩和し、複数ポジションを高水準でこなす。',
    matchMods: { utilityFitBonus: true }
  },
  '両足のスペシャリスト': {
    category: 'physical',
    condition: '常時（逆サイド配置時は適性低下も緩和）',
    description: '左右の足による精度差がなく、逆サイド配置時の適応力とシュート・パス精度を高める。',
    statBuffs: { finishing: 2, passing: 2 },
    matchMods: { bothFootBonus: true }
  },
  '無尽蔵のスタミナ': {
    category: 'physical',
    condition: '常時',
    description: '豊富な運動量とタフネスにより、試合出場による疲労の蓄積を大きく軽減し怪我リスクも抑える。',
    statBuffs: { stamina: 6 },
    matchMods: { fatigueMult: 0.80, injuryRiskDelta: -6 }
  },
  'ハードワーカー': {
    category: 'physical',
    condition: '常時（戦術「ゲーゲンプレス」選択時はさらに強化）',
    description: '攻守の切り替えと献身的なプレスで守備強度を引き上げる。チーム戦術「ゲーゲンプレス」選択時にハイプレス性能が大きく向上する。',
    statBuffs: { defending: 3, stamina: 4 },
    tacticBuffs: { gegenpress: { defending: 3, pace: 2 } },
    matchMods: { pressIntensityBonus: 0.04 }
  },
  '戦術理解度◎': {
    category: 'mental',
    condition: '常時',
    description: '戦術やフォーメーションへの適応力が高く、攻守両面のポジショニングと連携を底上げする。',
    statBuffs: { passing: 2, defending: 2 },
    matchMods: { tacticalSynergyBonus: 0.025 }
  },
  '冷静沈着': {
    category: 'mental',
    condition: '常時（準決勝・決勝・欧州CL戦／PK時はさらに強化）',
    description: 'プレッシャーのかかる準決勝・決勝・欧州CL戦やPK戦でも動じず、安定した判断力と決定力を発揮する。',
    statBuffs: { finishing: 2, passing: 2 },
    conditionBuffs: { bigMatch: { finishing: 2, dribbling: 2, passing: 2, pace: 1, defending: 2, stamina: 1 } },
    matchMods: { pkSuccessBonus: 0.05 }
  },
  // --- 新規追加23種（全38種体系） ---
  'ワンタッチシュート': {
    category: 'shooting',
    condition: 'FW・AM配置時',
    description: 'クロスや折り返しをトラップせずダイレクトで正確に枠へ叩き込み、決定機を逃さない。',
    slotBuffs: { FW: { finishing: 3 }, AM: { finishing: 3 } },
    matchMods: { oneTouchBonus: 0.08 }
  },
  'ミドルシューター': {
    category: 'shooting',
    condition: '常時',
    description: 'ペナルティエリア外から強烈なミドルシュートを放ち、引いた守備ブロックをこじ開ける。',
    statBuffs: { finishing: 3, passing: 1 },
    matchMods: { longShotBonus: 0.12 }
  },
  'コントロールカーブ': {
    category: 'shooting',
    condition: '常時',
    description: 'ファーサイドへ大きく曲げて落とすコントロールシュートを得意とし、角度のない位置からも得点を狙う。',
    statBuffs: { finishing: 3, dribbling: 2 },
    matchMods: { curveShotBonus: 0.08 }
  },
  'アクロバティックシュート': {
    category: 'shooting',
    condition: 'FW・AM配置時',
    description: '体勢を崩した場面や浮き球でもボレーやダイビングで強引に枠へ飛ばす高い身体能力を備える。',
    slotBuffs: { FW: { finishing: 3, dribbling: 1 }, AM: { finishing: 3, dribbling: 1 } },
    matchMods: { acrobaticBonus: 0.10 }
  },
  'ダブルタッチ': {
    category: 'dribbling',
    condition: '常時',
    description: '素早い左右の足捌きで正面のDFを一瞬でかわし、密集地帯でも前へ運ぶ力を持つ。',
    statBuffs: { dribbling: 5 },
    matchMods: { feintBonus: 0.07 }
  },
  'カットインマスター': {
    category: 'dribbling',
    condition: 'WG・SH・AM配置時（戦術「ワイドアタック」選択時はさらに強化）',
    description: 'サイドから中央へ鋭く切れ込むカットインドリブルで守備を崩し、シュートやラストパスへ繋げる。',
    slotBuffs: { LW: { dribbling: 4, finishing: 3 }, RW: { dribbling: 4, finishing: 3 }, WG: { dribbling: 4, finishing: 3 }, LM: { dribbling: 4, finishing: 3 }, RM: { dribbling: 4, finishing: 3 }, SM: { dribbling: 4, finishing: 3 }, AM: { dribbling: 4, finishing: 3 } },
    tacticBuffs: { wingplay: { dribbling: 2 } },
    matchMods: { cutInBonus: 0.08 }
  },
  'シザース突破': {
    category: 'dribbling',
    condition: '常時',
    description: '鋭いシザースフェイントから一気に縦へ加速し、1対1の局面で相手DFを振り切る。',
    statBuffs: { dribbling: 4, pace: 3 },
    matchMods: { feintBonus: 0.05, sprintSpeedBonus: 0.02 }
  },
  'マリーシア': {
    category: 'dribbling',
    condition: '常時',
    description: '巧みなボディコンタクトと駆け引きで相手DFのファウルを誘い、危険な位置のFKやPKを引き出す。',
    statBuffs: { dribbling: 2, finishing: 1 },
    matchMods: { foulDrawBonus: 0.10 }
  },
  'スルーパス': {
    category: 'passing',
    condition: '常時（戦術「カウンター」「ポゼッション」選択時はさらに強化）',
    description: 'DFラインのわずかな隙間を通すキラーパスで、前線選手の決定機を幾度も演出する。',
    statBuffs: { passing: 5 },
    tacticBuffs: { counter: { passing: 2 }, possession: { passing: 2 } },
    matchMods: { throughPassBonus: 0.08 }
  },
  'ピンポイントクロス': {
    category: 'passing',
    condition: 'WG・SH・SB配置時（戦術「ワイドアタック」選択時はさらに強化）',
    description: 'サイドから味方FWの頭や足元へピンポイントに合わせる高精度クロスを供給する。',
    slotBuffs: { LW: { passing: 5 }, RW: { passing: 5 }, WG: { passing: 5 }, LM: { passing: 5 }, RM: { passing: 5 }, SM: { passing: 5 }, LB: { passing: 5 }, RB: { passing: 5 }, SB: { passing: 5 }, LWB: { passing: 5 }, RWB: { passing: 5 } },
    tacticBuffs: { wingplay: { passing: 3 } },
    matchMods: { crossBonus: 0.12 }
  },
  'ワンタッチパス': {
    category: 'passing',
    condition: '常時（戦術「ポゼッション」選択時はさらに強化）',
    description: 'ダイレクトでの素早いパスワークで相手のプレス網を無効化し、攻撃のテンポを引き上げる。',
    statBuffs: { passing: 4, dribbling: 1 },
    tacticBuffs: { possession: { passing: 2 } },
    matchMods: { oneTouchPassBonus: 0.08, pressResistBonus: 0.03 }
  },
  'PKキッカー': {
    category: 'passing',
    condition: '常時（PK蹴り手時はさらに強化）',
    description: 'GKとの駆け引きに長けたペナルティキックの名手。試合中PKやPK戦で極めて高い成功率を誇る。',
    statBuffs: { finishing: 2 },
    matchMods: { pkSuccessBonus: 0.10 }
  },
  'インターセプト': {
    category: 'defending',
    condition: '常時（戦術「ゲーゲンプレス」選択時はさらに強化）',
    description: '相手のパスコースを先読みして鋭くカットし、そのままショートカウンターの起点になる。',
    statBuffs: { defending: 4, passing: 2 },
    tacticBuffs: { gegenpress: { defending: 2 } },
    matchMods: { interceptBonus: 0.08 }
  },
  'ブロッカー': {
    category: 'defending',
    condition: 'DF・DM配置時（戦術「ウルトラディフェンス」選択時はさらに強化）',
    description: 'シュートコースへ体を投げ出してブロックする危機察知能力が高く、被枠内シュートを減らす。',
    slotBuffs: { DF: { defending: 5 }, DM: { defending: 5 } },
    tacticBuffs: { parkthebus: { defending: 3 } },
    matchMods: { blockBonus: 0.09 }
  },
  'スライディングタックル': {
    category: 'defending',
    condition: '常時',
    description: '正確なタイミングのスライディングでボールだけをクリーンに刈り取り、反則やカードも抑える。',
    statBuffs: { defending: 4, pace: 2 },
    matchMods: { slideTackleBonus: 0.08, cardRiskMult: 0.85 }
  },
  'マンマーク': {
    category: 'defending',
    condition: 'DF・DM配置時',
    description: 'マーク対象に粘り強く密着して自由を奪い、相手攻撃陣の決定機を未然に封じる。',
    slotBuffs: { DF: { defending: 4, stamina: 2 }, DM: { defending: 4, stamina: 2 } },
    matchMods: { manMarkBonus: 0.07 }
  },
  'エアバトル': {
    category: 'defending',
    condition: 'DF・DM配置時',
    description: 'ゴール前へ入るクロスやコーナーキックを高い打点で跳ね返し、空中戦での失点を防ぐ。',
    slotBuffs: { DF: { defending: 4 }, DM: { defending: 4 } },
    matchMods: { aerialDefBonus: 0.10 }
  },
  'PKストッパー': {
    category: 'gk',
    condition: 'GK配置時（PK守備時はさらに強化）',
    description: 'キッカーの助走と視線を読むPK阻止のスペシャリスト。試合中PKやPK戦で大きな威力を発揮する。',
    slotBuffs: { GK: { defending: 2 } },
    matchMods: { pkSaveBonus: 0.12 }
  },
  '1対1の守護神': {
    category: 'gk',
    condition: 'GK配置時',
    description: '果敢な飛び出しと的確なコース限定で、裏へ抜け出された1対1のピンチを食い止める。',
    slotBuffs: { GK: { defending: 4, pace: 3 } },
    matchMods: { oneOnOneSaveBonus: 0.10 }
  },
  '低弾道パントキック': {
    category: 'gk',
    condition: 'GK配置時（戦術「カウンター」選択時はさらに強化）',
    description: '低く鋭い軌道で前線の味方へ正確に届けるフィードにより、セーブ直後から一気に速攻へ繋げる。',
    slotBuffs: { GK: { passing: 6 } },
    tacticBuffs: { counter: { passing: 3 } },
    matchMods: { gkDistributionBonus: 0.08 }
  },
  'スーパーサブ': {
    category: 'mental',
    condition: 'ベンチから途中出場時',
    description: 'ベンチからの途中投入でギアを一気に上げ、疲労した相手守備陣を切り裂くジョーカーとして躍動する。',
    conditionBuffs: { sub: { finishing: 5, dribbling: 5, passing: 4, pace: 5, defending: 3, stamina: 6 } }
  },
  'キャプテンシー': {
    category: 'mental',
    condition: '主将（キャプテン）として先発出場時',
    description: '卓越した統率力でピッチ上の仲間を鼓舞し、主将として出場するとチーム全体の疲労と集中力低下を抑える。',
    conditionBuffs: { captain: { passing: 2, defending: 2, stamina: 2 } },
    matchMods: { teamFatigueMult: 0.94 }
  },
  '闘争心': {
    category: 'mental',
    condition: '常時（試合終盤・疲労蓄積時はさらに強化）',
    description: '苦しい時間帯でも決して足を止めない不屈のメンタリティを備え、疲労時の能力低下を抑えて終盤に粘り強さを発揮する。',
    statBuffs: { stamina: 3, defending: 1 },
    conditionBuffs: { lateGame: { finishing: 2, dribbling: 2, passing: 2, pace: 2, defending: 2, stamina: 2 } },
    matchMods: { fatiguePenaltyMitigation: 0.40 }
  }
};

/**
 * 後方互換マップ（特徴名 -> 説明文）
 */
const PLAYER_TRAIT_DEFINITIONS = Object.keys(PLAYER_TRAIT_CATALOG).reduce((acc, k) => {
  acc[k] = PLAYER_TRAIT_CATALOG[k].description;
  return acc;
}, {});

function getPlayerTraitMeta(traitName) {
  if (!traitName || !Object.prototype.hasOwnProperty.call(PLAYER_TRAIT_CATALOG, traitName)) return null;
  const entry = PLAYER_TRAIT_CATALOG[traitName];
  const cat = PLAYER_TRAIT_CATEGORIES[entry.category] || PLAYER_TRAIT_CATEGORIES.mental;
  return { name: traitName, ...entry, categoryMeta: cat };
}

function getPlayerTraitDescription(traitName) {
  const meta = getPlayerTraitMeta(traitName);
  return (meta && meta.description) || '選手固有のプレイスタイルとして試合でのパフォーマンスに影響する。';
}

function getAllPlayerTraitCatalogList(categoryFilter = null) {
  const catOrder = ['shooting', 'dribbling', 'passing', 'defending', 'gk', 'physical', 'mental'];
  return Object.keys(PLAYER_TRAIT_CATALOG)
    .map(name => getPlayerTraitMeta(name))
    .filter(m => m && (!categoryFilter || categoryFilter === 'ALL' || m.category === categoryFilter))
    .sort((a, b) => catOrder.indexOf(a.category) - catOrder.indexOf(b.category));
}

function getPlayerTraitEffectBadges(traitName) {
  return [];
}

function _resolveTraitSlotRoleGroup(slot) {
  if (!slot) return 'MF';
  if (typeof POS_ROLE_GROUP !== 'undefined' && POS_ROLE_GROUP && POS_ROLE_GROUP[slot]) {
    return POS_ROLE_GROUP[slot];
  }
  if (slot === 'GK') return 'GK';
  if (['CB', 'LB', 'RB', 'SB', 'LWB', 'RWB'].includes(slot)) return 'DF';
  if (['CF', 'ST', 'LW', 'RW', 'WG'].includes(slot)) return 'FW';
  return 'MF';
}

function createDefaultMatchTraitMods() {
  return {
    fatigueMult: 1.0,
    teamFatigueMult: 1.0,
    cardRiskMult: 1.0,
    fatiguePenaltyMitigation: 0,
    sprintSpeedBonus: 0,
    shotAccuracyBonus: 0,
    breakawayBonus: 0,
    headerBonus: 0,
    longShotBonus: 0,
    oneTouchBonus: 0,
    curveShotBonus: 0,
    acrobaticBonus: 0,
    feintBonus: 0,
    cutInBonus: 0,
    foulDrawBonus: 0,
    throughPassBonus: 0,
    crossBonus: 0,
    oneTouchPassBonus: 0,
    freeKickBonus: 0,
    pkSuccessBonus: 0,
    pressResistBonus: 0,
    tackleBonus: 0,
    slideTackleBonus: 0,
    interceptBonus: 0,
    blockBonus: 0,
    manMarkBonus: 0,
    aerialDefBonus: 0,
    gkSaveBonus: 0,
    pkSaveBonus: 0,
    oneOnOneSaveBonus: 0,
    gkDistributionBonus: 0,
    pressIntensityBonus: 0,
    tacticalSynergyBonus: 0,
    injuryRiskDelta: 0,
    utilityFitBonus: false,
    bothFootBonus: false
  };
}

/**
 * 試合中実効6能力と特徴モディファイアを算出（match-engine / sim-pitch-engine / UI 共通の単一ソース）
 */
function getMatchEffectiveAttributes(player, ctx = {}) {
  const baseAttrs = getPlayerFiveAttributes(player);
  const slot = (ctx && ctx.slot) || (player && (player.assignedPos || player.primaryPosition || player.preferredPosition || player.position || player.pos)) || 'CM';
  const roleGroup = _resolveTraitSlotRoleGroup(slot);
  const rawTactic = (ctx && ctx.tactic) || 'balanced';
  const tactic = typeof normalizeTacticKey === 'function' ? normalizeTacticKey(rawTactic) : String(rawTactic || 'balanced').toLowerCase();
  const includeCondition = !(ctx && ctx.includeCondition === false);
  const isSub = Boolean(ctx && ctx.isSub);
  const isBigMatch = Boolean(ctx && ctx.isBigMatch);
  const isCaptain = Boolean(ctx && ctx.isCaptain);
  const isLateGame = Boolean(ctx && ctx.isLateGame);

  const traits = (player && Array.isArray(player.traits)) ? player.traits : [];
  const traitBuffs = { finishing: 0, dribbling: 0, passing: 0, pace: 0, defending: 0, stamina: 0 };
  const matchMods = createDefaultMatchTraitMods();
  const activeTraits = [];

  const addBuffs = (buf) => {
    if (!buf || typeof buf !== 'object') return false;
    let added = false;
    for (let i = 0; i < PLAYER_ATTR_KEYS.length; i++) {
      const k = PLAYER_ATTR_KEYS[i];
      const v = buf[k];
      if (typeof v === 'number' && v !== 0) {
        traitBuffs[k] += v;
        added = true;
      }
    }
    return added;
  };

  for (let tIdx = 0; tIdx < traits.length; tIdx++) {
    const tName = traits[tIdx];
    const meta = getPlayerTraitMeta(tName);
    if (!meta) continue;
    let triggered = false;
    if (meta.statBuffs && addBuffs(meta.statBuffs)) triggered = true;
    if (meta.slotBuffs && typeof meta.slotBuffs === 'object') {
      let slotMatched = false;
      if (meta.slotBuffs[slot] && addBuffs(meta.slotBuffs[slot])) { slotMatched = true; triggered = true; }
      else if (meta.slotBuffs[roleGroup] && addBuffs(meta.slotBuffs[roleGroup])) { slotMatched = true; triggered = true; }
      else if (slot !== 'GK' && meta.slotBuffs.OUTFIELD && addBuffs(meta.slotBuffs.OUTFIELD)) { slotMatched = true; triggered = true; }
      // slotBuffs専用スキルでスロット不一致時は戦術追加バフを抑止
      if (meta.tacticBuffs && meta.tacticBuffs[tactic] && (slotMatched || meta.statBuffs)) {
        if (addBuffs(meta.tacticBuffs[tactic])) triggered = true;
      }
    } else if (meta.tacticBuffs && meta.tacticBuffs[tactic]) {
      if (addBuffs(meta.tacticBuffs[tactic])) triggered = true;
    }
    if (meta.conditionBuffs && typeof meta.conditionBuffs === 'object') {
      if (isSub && meta.conditionBuffs.sub && addBuffs(meta.conditionBuffs.sub)) triggered = true;
      if (isBigMatch && meta.conditionBuffs.bigMatch && addBuffs(meta.conditionBuffs.bigMatch)) triggered = true;
      if (isCaptain && meta.conditionBuffs.captain && addBuffs(meta.conditionBuffs.captain)) triggered = true;
      if (isLateGame && meta.conditionBuffs.lateGame && addBuffs(meta.conditionBuffs.lateGame)) triggered = true;
    }
    if (meta.matchMods && typeof meta.matchMods === 'object') {
      const allowMods = !meta.slotBuffs || Boolean(meta.slotBuffs[slot] || meta.slotBuffs[roleGroup] || (slot !== 'GK' && meta.slotBuffs.OUTFIELD));
      if (allowMods) {
        for (const [mk, mv] of Object.entries(meta.matchMods)) {
          if (mk === 'fatigueMult' || mk === 'teamFatigueMult' || mk === 'cardRiskMult') {
            if (typeof mv === 'number') { matchMods[mk] *= mv; triggered = true; }
          } else if (typeof mv === 'boolean') {
            if (mv) { matchMods[mk] = true; triggered = true; }
          } else if (typeof mv === 'number' && typeof matchMods[mk] === 'number') {
            matchMods[mk] += mv;
            triggered = true;
          }
        }
      }
    }
    if (triggered) activeTraits.push(tName);
  }

  for (let i = 0; i < PLAYER_ATTR_KEYS.length; i++) {
    const k = PLAYER_ATTR_KEYS[i];
    traitBuffs[k] = clamp(Math.round(traitBuffs[k]), -8, TRAIT_STAT_BUFF_CAP);
  }
  matchMods.fatigueMult = clamp(matchMods.fatigueMult, 0.65, 1.25);
  matchMods.teamFatigueMult = clamp(matchMods.teamFatigueMult, 0.85, 1.10);
  matchMods.cardRiskMult = clamp(matchMods.cardRiskMult, 0.60, 1.40);

  const fitInfo = (player && includeCondition && typeof getPositionFitInfo === 'function')
    ? getPositionFitInfo(player, slot)
    : { type: 'main', factor: 1.0, label: '本適性' };
  const isInjured = Boolean(player && includeCondition && (typeof isPlayerInjured === 'function' ? isPlayerInjured(player) : ((player.injuryDays || 0) > 0 || (player.injuryWeeks || 0) > 0)));
  const injuryFactor = isInjured ? 0.75 : 1.0;
  let condFactor = (player && includeCondition && typeof getPlayerConditionPerformanceFactor === 'function')
    ? getPlayerConditionPerformanceFactor(player)
    : 1.0;
  if (condFactor < 1.0 && matchMods.fatiguePenaltyMitigation > 0) {
    condFactor = 1.0 - (1.0 - condFactor) * clamp(1.0 - matchMods.fatiguePenaltyMitigation, 0.35, 1.0);
  }
  const effFactor = includeCondition ? (fitInfo.factor * injuryFactor * condFactor) : 1.0;
  const staScale = includeCondition ? clamp(condFactor, 0.88, 1.05) : 1.0;

  const effAttrs = {
    finishing: clamp(Math.round((baseAttrs.finishing || 50) * effFactor + traitBuffs.finishing), 1, 99),
    dribbling: clamp(Math.round((baseAttrs.dribbling || 50) * effFactor + traitBuffs.dribbling), 1, 99),
    passing:   clamp(Math.round((baseAttrs.passing || 50)   * effFactor + traitBuffs.passing), 1, 99),
    pace:      clamp(Math.round((baseAttrs.pace || 50)      * effFactor + traitBuffs.pace), 1, 99),
    defending: clamp(Math.round((baseAttrs.defending || 50) * effFactor + traitBuffs.defending), 1, 99),
    stamina:   clamp(Math.round((baseAttrs.stamina || 50)   * staScale  + traitBuffs.stamina), 1, 99)
  };

  return {
    slot,
    roleGroup,
    baseAttrs,
    traitBuffs,
    effAttrs,
    fitInfo,
    injuryFactor,
    condFactor,
    effFactor,
    matchMods,
    activeTraits
  };
}

/**
 * 実効6能力ベースの個人試合評価（攻撃・守備・スタミナ・実効OVR）を一括取得
 */
function getPlayerMatchRoleEval(player, ctx = {}) {
  const eff = getMatchEffectiveAttributes(player, ctx);
  const atk = getPlayerAttackEval(player, eff.slot, eff.effAttrs);
  const def = getPlayerDefenseEval(player, eff.slot, eff.effAttrs);
  const sta = eff.effAttrs.stamina;
  const ovrW = getPositionOvrWeights(eff.slot);
  const effOvr = clamp(Math.round(_evalWeightedSixAttrs(eff.effAttrs, ovrW)), 1, 99);
  return { ...eff, atk, def, sta, effOvr };
}

function _createDeterministicTraitRng(seedStr) {
  let h = 2166136261 >>> 0;
  const s = String(seedStr || 'trait_seed');
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return () => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return h / 4294967296; };
}

function resolveTargetTraitCount(ovr, opts = {}) {
  const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
  const r = rng();
  const n = Number(ovr) || 65;
  if (opts && opts.isYouth) {
    if (n >= 70) return r < 0.45 ? 3 : 2;
    if (n >= 62) return r < 0.60 ? 2 : 1;
    return r < 0.35 ? 2 : 1;
  }
  if (n >= 85) return r < 0.55 ? 6 : 5;
  if (n >= 80) return r < 0.50 ? 5 : 4;
  if (n >= 75) return r < 0.45 ? 4 : 3;
  if (n >= 70) return r < 0.45 ? 3 : 2;
  if (n >= 65) return r < 0.25 ? 3 : 2;
  return r < 0.55 ? 2 : 1;
}

function buildWeightedTraitCandidatesForPlayer(pos, attributes, secondaryPositions, height, preferredFoot, opts = {}) {
  const a = (attributes && typeof attributes === 'object') ? attributes : {};
  const p = String(pos || 'CM').toUpperCase();
  const age = Number(opts && opts.age) || 24;
  const isStarter = opts && opts.isStarter === true;
  const isYouth = Boolean(opts && opts.isYouth);
  const h = Number(height) || 180;
  const fin = Number(a.finishing) || 50, dri = Number(a.dribbling) || 50, pas = Number(a.passing) || 50;
  const pac = Number(a.pace) || 50, def = Number(a.defending) || 50, sta = Number(a.stamina) || 50;
  const isGk = p === 'GK', isCb = p === 'CB', isDm = p === 'DM', isCm = p === 'CM', isAm = p === 'AM';
  const isSb = p === 'LB' || p === 'RB' || p === 'SB' || p === 'LWB' || p === 'RWB';
  const isSh = p === 'LM' || p === 'RM' || p === 'SM';
  const isWg = p === 'LW' || p === 'RW' || p === 'WG';
  const isCf = p === 'CF' || p === 'ST';
  const isWide = isWg || isSh || isSb;
  const pool = new Map();
  const addW = (name, weight) => {
    if (!Object.prototype.hasOwnProperty.call(PLAYER_TRAIT_CATALOG, name) || weight <= 0) return;
    pool.set(name, (pool.get(name) || 0) + weight);
  };
  if (isGk) {
    if (def >= 62) addW('守護神の反射神経', 26 + Math.max(0, def - 68) * 0.7);
    addW('1対1の守護神', 20 + Math.max(0, def - 64) * 0.5 + Math.max(0, pac - 50) * 0.3);
    addW('PKストッパー', 15 + Math.max(0, def - 65) * 0.4);
    addW('低弾道パントキック', 14 + Math.max(0, pas - 60) * 0.8);
    if (h >= 188) addW('空中戦の覇者', 18);
    addW('冷静沈着', 16); addW('戦術理解度◎', 10); addW('闘争心', 10);
    if (age >= 25) addW('キャプテンシー', 14 + Math.min(10, (age - 25) * 1.5));
    if (pas >= 68) addW('ビルドアップの起点', 12);
    return [...pool.entries()].map(([name, weight]) => ({ name, weight }));
  }
  if (Array.isArray(secondaryPositions) && secondaryPositions.length >= 2) addW('万能ユーティリティ', 22);
  if (preferredFoot === 'Both') addW('両足のスペシャリスト', 22);
  if (sta >= 70) addW('無尽蔵のスタミナ', 14 + (sta - 70) * 0.9);
  if (sta >= 65 && !isCf) addW('ハードワーカー', 10 + (sta - 65) * 0.6);
  if (age >= 26) addW('キャプテンシー', 8 + Math.min(12, (age - 25) * 1.5));
  if (!isStarter && !isYouth && (isCf || isWg || isAm || isSh)) addW('スーパーサブ', 14);
  else if (isCf || isWg || isAm) addW('スーパーサブ', 5);
  addW('闘争心', 8 + (sta >= 72 ? 5 : 0));
  addW('戦術理解度◎', (isCm || isDm || isCb || isAm) ? 14 : 8);
  addW('冷静沈着', 10 + (fin >= 74 || pas >= 74 ? 5 : 0));
  if (isCf) {
    addW('決定力の鬼', 24 + Math.max(0, fin - 66) * 0.8);
    addW('ラインブレイカー', 20 + Math.max(0, pac - 64) * 0.7);
    addW('ワンタッチシュート', 18 + Math.max(0, fin - 66) * 0.6);
    addW('アクロバティックシュート', 13 + Math.max(0, fin - 68) * 0.5);
    if (h >= 184) addW('空中戦の覇者', 20 + (h - 184) * 1.2);
    if (fin >= 70) addW('PKキッカー', 12 + (fin - 70) * 0.5);
    if (fin >= 68 && dri >= 66) addW('コントロールカーブ', 12);
    if (fin >= 68) addW('ミドルシューター', 10);
    if (dri >= 68) addW('マリーシア', 10);
  }
  if (isWg || isSh) {
    addW('スピードスター', 20 + Math.max(0, pac - 66) * 0.9);
    addW('カットインマスター', (isWg ? 20 : 14) + Math.max(0, dri - 66) * 0.7);
    addW('シザース突破', 17 + Math.max(0, dri - 64) * 0.6 + Math.max(0, pac - 66) * 0.4);
    addW('ダブルタッチ', 16 + Math.max(0, dri - 66) * 0.7);
    addW('ピンポイントクロス', (isSh ? 20 : 15) + Math.max(0, pas - 64) * 0.7);
    if (isWg) { addW('コントロールカーブ', 14 + Math.max(0, fin - 66) * 0.6); addW('ラインブレイカー', 13 + Math.max(0, pac - 68) * 0.5); addW('ワンタッチシュート', 9); addW('アクロバティックシュート', 8); }
    addW('チャンスメイカー', 13 + Math.max(0, pas - 66) * 0.6); addW('マリーシア', 11 + Math.max(0, dri - 68) * 0.4);
    if (pas >= 68) addW('高精度キッカー', 11); if (fin >= 68) addW('ミドルシューター', 9);
  }
  if (isAm) {
    addW('チャンスメイカー', 22 + Math.max(0, pas - 66) * 0.7); addW('スルーパス', 20 + Math.max(0, pas - 66) * 0.8);
    addW('ダブルタッチ', 16 + Math.max(0, dri - 66) * 0.7); addW('ワンタッチパス', 16 + Math.max(0, pas - 66) * 0.6);
    addW('高精度キッカー', 15 + Math.max(0, pas - 66) * 0.5); addW('コントロールカーブ', 14 + Math.max(0, fin - 66) * 0.5);
    addW('ミドルシューター', 14 + Math.max(0, fin - 66) * 0.6); addW('カットインマスター', 11); addW('ワンタッチシュート', 10); addW('マリーシア', 10);
    if (fin >= 70) addW('PKキッカー', 11); if (pac >= 68) addW('ラインブレイカー', 10);
  }
  if (isCm) {
    addW('ビルドアップの起点', 20 + Math.max(0, pas - 64) * 0.7); addW('ワンタッチパス', 18 + Math.max(0, pas - 64) * 0.6);
    addW('スルーパス', 16 + Math.max(0, pas - 66) * 0.7); addW('チャンスメイカー', 14 + Math.max(0, pas - 66) * 0.5);
    addW('高精度キッカー', 13 + Math.max(0, pas - 66) * 0.5); addW('ミドルシューター', 12 + Math.max(0, fin - 62) * 0.5);
    addW('インターセプト', 14 + Math.max(0, def - 62) * 0.6); addW('ハードワーカー', 14 + Math.max(0, sta - 66) * 0.5);
    if (dri >= 68) addW('ダブルタッチ', 11); if (def >= 66) addW('スライディングタックル', 10);
  }
  if (isDm) {
    addW('インターセプト', 22 + Math.max(0, def - 64) * 0.7); addW('ビルドアップの起点', 20 + Math.max(0, pas - 64) * 0.7);
    addW('鉄壁の対人守備', 18 + Math.max(0, def - 66) * 0.7); addW('ブロッカー', 16 + Math.max(0, def - 64) * 0.6);
    addW('マンマーク', 15 + Math.max(0, def - 64) * 0.5); addW('スライディングタックル', 14 + Math.max(0, def - 64) * 0.5);
    addW('エアバトル', 12 + (h >= 184 ? 8 : 0)); addW('ワンタッチパス', 12 + Math.max(0, pas - 66) * 0.5);
    if (pas >= 68) addW('スルーパス', 10); if (fin >= 62) addW('ミドルシューター', 8);
  }
  if (isSb) {
    addW('スピードスター', 18 + Math.max(0, pac - 66) * 0.8); addW('ピンポイントクロス', 20 + Math.max(0, pas - 62) * 0.8);
    addW('スライディングタックル', 16 + Math.max(0, def - 62) * 0.6); addW('インターセプト', 16 + Math.max(0, def - 62) * 0.6);
    addW('鉄壁の対人守備', 14 + Math.max(0, def - 64) * 0.6); addW('マンマーク', 13 + Math.max(0, def - 62) * 0.5);
    addW('ブロッカー', 11); addW('シザース突破', 10 + Math.max(0, dri - 64) * 0.5); addW('ハードワーカー', 14 + Math.max(0, sta - 66) * 0.5);
    if (pas >= 66) addW('高精度キッカー', 10); if (h >= 183) addW('エアバトル', 10);
  }
  if (isCb) {
    addW('鉄壁の対人守備', 24 + Math.max(0, def - 66) * 0.8); addW('ブロッカー', 22 + Math.max(0, def - 64) * 0.7);
    addW('エアバトル', 20 + (h >= 186 ? 10 : 0)); if (h >= 186) addW('空中戦の覇者', 18 + (h - 186) * 1.2);
    addW('マンマーク', 18 + Math.max(0, def - 64) * 0.6); addW('インターセプト', 16 + Math.max(0, def - 64) * 0.5);
    addW('スライディングタックル', 15 + Math.max(0, def - 64) * 0.5);
    if (pas >= 62) addW('ビルドアップの起点', 14 + (pas - 62) * 0.7);
  }
  if (isWide && pac >= 74) addW('スピードスター', 10);
  if (fin >= 76 && !isCb && !isSb) addW('決定力の鬼', 12);
  if (pas >= 76 && !isCb) addW('スルーパス', 10);
  if (def >= 76 && (isCb || isDm || isSb)) addW('鉄壁の対人守備', 10);
  return [...pool.entries()].map(([name, weight]) => ({ name, weight }));
}

/**
 * 選手の6大能力・ポジション・OVR帯・身長・利き足に応じた特徴タグ（1〜6個）を生成
 */
function generatePlayerTraits(pos, attributes, secondaryPositions, height, preferredFoot, opts = {}) {
  const a = (attributes && typeof attributes === 'object') ? attributes : {};
  const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
  const approxOvr = (typeof opts.ovr === 'number' && Number.isFinite(opts.ovr))
    ? opts.ovr
    : Math.round(_evalWeightedSixAttrs(a, getPositionOvrWeights(pos)));
  const targetCount = (typeof opts.targetCount === 'number' && opts.targetCount > 0)
    ? clamp(Math.round(opts.targetCount), 1, 6)
    : resolveTargetTraitCount(approxOvr, { isYouth: Boolean(opts.isYouth), rng });

  const result = [];
  const existing = Array.isArray(opts.existingTraits) ? opts.existingTraits : [];
  for (const t of existing) {
    if (t && Object.prototype.hasOwnProperty.call(PLAYER_TRAIT_CATALOG, t) && !result.includes(t)) {
      result.push(t);
    }
  }
  if (result.length >= targetCount) {
    return result.slice(0, Math.max(result.length, 6));
  }

  const weighted = buildWeightedTraitCandidatesForPlayer(pos, a, secondaryPositions, height, preferredFoot, opts)
    .filter(item => !result.includes(item.name));

  while (result.length < targetCount && weighted.length > 0) {
    let totalW = 0;
    for (let i = 0; i < weighted.length; i++) totalW += weighted[i].weight;
    if (totalW <= 0) break;
    let r = rng() * totalW;
    let pickIdx = weighted.length - 1;
    for (let i = 0; i < weighted.length; i++) {
      r -= weighted[i].weight;
      if (r <= 0) { pickIdx = i; break; }
    }
    result.push(weighted[pickIdx].name);
    weighted.splice(pickIdx, 1);
  }

  if (result.length === 0) {
    result.push(pos === 'GK' ? '守護神の反射神経' : '戦術理解度◎');
  }
  return result;
}

/**
 * 既存セーブの選手に全38種・OVR帯別（1〜6個）の特徴を自動補完する（既存特徴は維持・冪等）
 */
function ensurePlayerTraitsExpanded(player, opts = {}) {
  if (!player || typeof player !== 'object') return false;
  if (player.traitsVersion === PLAYER_TRAIT_SYSTEM_VERSION && Array.isArray(player.traits) && player.traits.length > 0) {
    return false;
  }
  const pos = player.primaryPosition || player.preferredPosition || player.position || player.pos || 'CM';
  const attrs = getPlayerFiveAttributes(player);
  const ovr = getPlayerOverallRating(player);
  const subPos = Array.isArray(player.subPositions) ? player.subPositions : (Array.isArray(player.secondaryPositions) ? player.secondaryPositions : []);
  const height = Number(player.height) || 180;
  const foot = player.preferredFoot || 'Right';
  const isYouth = Boolean(opts.isYouth || player.isYouth);
  const rng = _createDeterministicTraitRng(`${player.id || ''}_${player.name || ''}_${pos}_v2`);
  const existing = Array.isArray(player.traits) ? player.traits : [];
  player.traits = generatePlayerTraits(pos, attrs, subPos, height, foot, {
    ovr,
    age: player.age || 24,
    isStarter: Boolean(player.isStarter),
    isYouth,
    existingTraits: existing,
    rng
  });
  player.traitsVersion = PLAYER_TRAIT_SYSTEM_VERSION;
  return true;
}

/**
 * gameState 配下の全選手（クラブ・ユース・他国・市場・発掘レポート等）の特徴を一括自動補完
 */
function expandAllGameStatePlayerTraits(stateObj) {
  if (!stateObj || typeof stateObj !== 'object') return 0;
  let expanded = 0;
  const visitList = (arr, isYouth = false) => {
    if (!Array.isArray(arr)) return;
    for (let i = 0; i < arr.length; i++) {
      if (arr[i] && ensurePlayerTraitsExpanded(arr[i], { isYouth })) expanded++;
    }
  };
  const visitClub = (club) => {
    if (!club || typeof club !== 'object') return;
    visitList(club.players, false);
    visitList(club.youthSquad, true);
  };
  if (Array.isArray(stateObj.clubs)) stateObj.clubs.forEach(visitClub);
  if (stateObj.competitions && typeof stateObj.competitions === 'object') {
    Object.values(stateObj.competitions).forEach(comp => {
      if (comp && Array.isArray(comp.clubs)) comp.clubs.forEach(visitClub);
    });
  }
  if (stateObj.foreignLeagues && typeof stateObj.foreignLeagues === 'object') {
    Object.values(stateObj.foreignLeagues).forEach(fl => {
      if (!fl || typeof fl !== 'object') return;
      ['d1', 'd2', 'd3', 'd4'].forEach(dk => {
        if (Array.isArray(fl[dk])) fl[dk].forEach(visitClub);
      });
      if (Array.isArray(fl.clubs)) fl.clubs.forEach(visitClub);
    });
  }
  visitList(stateObj.transferMarket, false);
  visitList(stateObj.euroTransferList, false);
  visitList(stateObj.expiredMarketPool, false);
  visitList(stateObj.preContractPlayers, false);
  visitList(stateObj.youthCandidates, true);
  visitList(stateObj.youthScoutReports, true);
  return expanded;
}

/**
 * 年齢とポジション・怪我しやすさに応じた初期キャリア通算成績を生成
 */
function generateInitialCareerStats(pos, age, isStarter = false, approxPower = 70, injuryProneness = 50) {
  const availFactor = typeof getInjuryAvailabilityFactor === 'function'
    ? getInjuryAvailabilityFactor(injuryProneness)
    : 1.0;
  const isProdigy = isStarter && approxPower >= 78 && age <= 19;
  const activeYears = isProdigy ? Math.max(1, age - 16) : Math.max(0, age - 18);
  if (activeYears === 0) {
    const rawApps = isStarter ? randInt(8, 22) : randInt(2, 10);
    const apps = Math.max(1, Math.round(rawApps * clamp(availFactor, 0.62, 1.08)));
    const goals = (pos === 'CF' || pos === 'LW' || pos === 'RW' || pos === 'WG') ? randInt(0, apps > 8 ? 4 : 1) : 0;
    return { appearances: apps, goals };
  }

  let appsPerYear = randInt(12, 25);
  let cupBonus = randInt(0, 4);
  if (isStarter) {
    if (approxPower >= 78) {
      appsPerYear = randInt(32, 44);
      cupBonus = randInt(3, 10);
    } else {
      appsPerYear = randInt(28, 40);
      cupBonus = randInt(2, 7);
    }
  } else if (approxPower >= 76) {
    appsPerYear = randInt(18, 30);
    cupBonus = randInt(1, 5);
  }
  const rawTotalApps = activeYears * appsPerYear + cupBonus;
  const totalApps = Math.max(activeYears * 6, Math.min(activeYears * 48, Math.round(rawTotalApps * availFactor)));

  // 同カテゴリ内での得点ペースを基準とし、絶対OVR低下による過度な得点減を防ぐ
  const starterGoalMod = isStarter ? 0.08 : -0.05;
  const atkScale = clamp(0.92 + (approxPower - 68) * 0.014 + starterGoalMod, 0.84, 1.32);
  const midScale = clamp(0.94 + (approxPower - 68) * 0.010 + starterGoalMod * 0.6, 0.86, 1.22);

  let goalRate = 0.055;
  if (pos === 'GK') goalRate = 0;
  else if (pos === 'CB' || pos === 'LB' || pos === 'RB' || pos === 'SB' || pos === 'LWB' || pos === 'RWB') goalRate = 0.055;
  else if (pos === 'DM') goalRate = 0.06;
  else if (pos === 'CM') goalRate = 0.095 * midScale;
  else if (pos === 'LM' || pos === 'RM' || pos === 'SM') goalRate = 0.125 * midScale;
  else if (pos === 'AM') goalRate = 0.21 * atkScale;
  else if (pos === 'LW' || pos === 'RW' || pos === 'WG') goalRate = 0.27 * atkScale;
  else if (pos === 'CF' || pos === 'ST') goalRate = 0.45 * atkScale;

  const totalGoals = pos === 'GK'
    ? 0
    : Math.max(0, Math.round(totalApps * goalRate * (0.85 + Math.random() * 0.35)));

  let assistRate = 0.02;
  if (pos === 'GK') assistRate = 0;
  else if (pos === 'CB') assistRate = 0.02;
  else if (pos === 'LB' || pos === 'RB' || pos === 'SB') assistRate = 0.08;
  else if (pos === 'DM') assistRate = 0.06;
  else if (pos === 'CM') assistRate = 0.12;
  else if (pos === 'LM' || pos === 'RM' || pos === 'SM') assistRate = 0.16;
  else if (pos === 'AM') assistRate = 0.20;
  else if (pos === 'LW' || pos === 'RW' || pos === 'WG') assistRate = 0.18;
  else if (pos === 'CF') assistRate = 0.10;

  const totalAssists = pos === 'GK'
    ? 0
    : Math.max(0, Math.round(totalApps * assistRate * (0.75 + Math.random() * 0.5)));

  return {
    appearances: totalApps,
    goals: totalGoals,
    assists: totalAssists
  };
}

/**
 * クラブ内の未使用背番号（1〜99）からポジションに合った背番号を割り当てる
 */
function pickAvailableSquadNumber(pos, usedNumbers) {
  const prefList = PREFERRED_SQUAD_NUMBERS[pos] || [14, 15, 16, 17, 18, 19, 20];
  for (const num of prefList) {
    if (!usedNumbers.has(num)) {
      usedNumbers.add(num);
      return num;
    }
  }
  for (let n = 1; n <= 99; n++) {
    if (!usedNumbers.has(n)) {
      usedNumbers.add(n);
      return n;
    }
  }
  return randInt(1, 99);
}

/**
 * クラブ所属全選手の背番号（1〜99）を重複なく整理・補完する
 */
function ensureClubSquadNumbers(club) {
  const usedNumbers = new Set();
  if (club && Array.isArray(club.retiredNumbers)) {
    club.retiredNumbers.forEach(r => {
      const n = Number(r && r.number);
      if (n >= 1 && n <= 99) usedNumbers.add(n);
    });
  }
  for (const p of club.players) {
    if (p.squadNumber && p.squadNumber >= 1 && p.squadNumber <= 99 && !usedNumbers.has(p.squadNumber)) {
      usedNumbers.add(p.squadNumber);
    } else {
      p.squadNumber = null;
    }
  }
  for (const p of club.players) {
    if (!p.squadNumber) {
      p.squadNumber = pickAvailableSquadNumber(p.primaryPosition || p.pos, usedNumbers);
    }
  }
}

/**
 * ポジションと基準値 center から6大能力（決定力・ドリブル・パス・スピード・守備・スタミナ）を直接生成する
 */
function generatePositionAttributes(pos, center, { minVal = 1, maxVal = 99, spreadScale = 1.0 } = {}) {
  const r = (lo, hi) => {
    const sLo = Math.round(lo * spreadScale);
    const sHi = Math.round(hi * spreadScale);
    return randInt(Math.min(sLo, sHi), Math.max(sLo, sHi));
  };
  const c = (v) => clamp(Math.round(v), minVal, maxVal);
  let finishing, dribbling, passing, pace, defending, stamina;

  switch (pos) {
    case 'GK':
      finishing = c(randInt(12, 26));
      dribbling = c(randInt(16, 34));
      passing   = c(center - 6 + r(-6, 8));
      pace      = c(center - 14 + r(-6, 6));
      defending = c(center + 2 + r(-4, 8));
      stamina   = c(center - 10 + r(-6, 6));
      break;
    case 'CB':
      finishing = c(center - 24 + r(-6, 6));
      dribbling = c(center - 16 + r(-6, 6));
      passing   = c(center - 6 + r(-6, 8));
      pace      = c(center - 4 + r(-6, 8));
      defending = c(center + 4 + r(-5, 8));
      stamina   = c(center + r(-5, 7));
      break;
    case 'LB':
    case 'RB':
    case 'SB':
    case 'LWB':
    case 'RWB':
      finishing = c(center - 19 + r(-6, 6));
      dribbling = c(center - 5 + r(-6, 7));
      passing   = c(center - 3 + r(-6, 7));
      pace      = c(center + 2 + r(-5, 8));
      defending = c(center - 1 + r(-5, 7));
      stamina   = c(center + 2 + r(-5, 8));
      break;
    case 'DM':
      finishing = c(center - 14 + r(-6, 6));
      dribbling = c(center - 5 + r(-6, 7));
      passing   = c(center + 1 + r(-5, 7));
      pace      = c(center - 6 + r(-6, 7));
      defending = c(center + 3 + r(-5, 7));
      stamina   = c(center + 3 + r(-5, 7));
      break;
    case 'CM':
      finishing = c(center - 6 + r(-6, 7));
      dribbling = c(center + r(-6, 7));
      passing   = c(center + 3 + r(-5, 7));
      pace      = c(center - 3 + r(-6, 7));
      defending = c(center - 2 + r(-6, 7));
      stamina   = c(center + 3 + r(-5, 7));
      break;
    case 'LM':
    case 'RM':
    case 'SM':
      finishing = c(center - 2 + r(-6, 7));
      dribbling = c(center + 4 + r(-5, 8));
      passing   = c(center + 3 + r(-5, 7));
      pace      = c(center + 5 + r(-5, 8));
      defending = c(center - 8 + r(-6, 7));
      stamina   = c(center + 4 + r(-5, 7));
      break;
    case 'AM':
      finishing = c(center + 3 + r(-6, 8));
      dribbling = c(center + 5 + r(-5, 8));
      passing   = c(center + 6 + r(-5, 8));
      pace      = c(center + r(-6, 7));
      defending = c(center - 15 + r(-6, 6));
      stamina   = c(center - 1 + r(-6, 7));
      break;
    case 'LW':
    case 'RW':
    case 'WG':
      finishing = c(center - 1 + r(-6, 8));
      dribbling = c(center + 2 + r(-5, 8));
      passing   = c(center - 4 + r(-6, 7));
      pace      = c(center + 3 + r(-5, 8));
      defending = c(center - 22 + r(-6, 6));
      stamina   = c(center - 1 + r(-6, 7));
      break;
    case 'CF':
    case 'ST':
    default:
      finishing = c(center + 5 + r(-5, 8));
      dribbling = c(center + r(-6, 8));
      passing   = c(center - 6 + r(-6, 7));
      pace      = c(center + 2 + r(-6, 8));
      defending = c(center - 24 + r(-6, 6));
      stamina   = c(center - 2 + r(-6, 7));
      break;
  }

  return { finishing, dribbling, passing, pace, defending, stamina };
}

/**
 * 選手の6大パラメータ（決定力・ドリブル・パス・守備・スピード・スタミナ）を一貫して取得・補完する
 * 旧セーブデータ（atk/def/sta のみ保有）の場合は初回アクセス時に自動移行し旧フィールドを削除する
 */
function getPlayerFiveAttributes(p) {
  if (!p) {
    return { finishing: 50, dribbling: 50, passing: 50, pace: 50, defending: 50, stamina: 50 };
  }
  if (
    p.attributes &&
    typeof p.attributes.finishing === 'number' &&
    typeof p.attributes.dribbling === 'number' &&
    typeof p.attributes.passing === 'number' &&
    typeof p.attributes.pace === 'number' &&
    typeof p.attributes.defending === 'number' &&
    typeof p.attributes.stamina === 'number'
  ) {
    return p.attributes;
  }
  const pos = p.primaryPosition || p.preferredPosition || p.position || p.pos || 'CM';
  const hasLegacy = typeof p.atk === 'number' || typeof p.def === 'number' || typeof p.sta === 'number';
  if (!hasLegacy) {
    const base = typeof p.ovr === 'number' ? p.ovr : 65;
    p.attributes = generatePositionAttributes(pos, base, { spreadScale: 0 });
    return p.attributes;
  }

  const atk = typeof p.atk === 'number' ? p.atk : 50;
  const def = typeof p.def === 'number' ? p.def : 50;
  const sta = typeof p.sta === 'number' ? p.sta : 50;
  const traits = Array.isArray(p.traits) ? p.traits : [];

  let finishing, dribbling, passing, pace, defending, stamina;
  stamina = clamp(Math.round(sta), 1, 99);

  switch (pos) {
    case 'CF':
    case 'ST':
      finishing = clamp(Math.round(atk * 0.98 + (traits.includes('決定力の鬼') ? 4 : 0)), 1, 99);
      dribbling = clamp(Math.round(atk * 0.84 + sta * 0.10 + (traits.includes('スピードスター') ? 4 : 0)), 1, 99);
      passing = clamp(Math.round(atk * 0.70 + def * 0.12), 1, 99);
      pace = clamp(Math.round(sta * 0.40 + atk * 0.55 + (traits.includes('スピードスター') ? 5 : 0)), 1, 99);
      defending = clamp(Math.round(def * 0.80), 1, 99);
      break;
    case 'LW':
    case 'RW':
    case 'WG':
      finishing = clamp(Math.round(atk * 0.86), 1, 99);
      dribbling = clamp(Math.round(atk * 0.95 + sta * 0.05 + (traits.includes('スピードスター') ? 5 : 0)), 1, 99);
      passing = clamp(Math.round(atk * 0.82 + (traits.includes('チャンスメイカー') ? 4 : 0)), 1, 99);
      pace = clamp(Math.round(sta * 0.45 + atk * 0.52 + (traits.includes('スピードスター') ? 6 : 0)), 1, 99);
      defending = clamp(Math.round(def * 0.85), 1, 99);
      break;
    case 'LM':
    case 'RM':
    case 'SM':
      finishing = clamp(Math.round(atk * 0.76), 1, 99);
      dribbling = clamp(Math.round(atk * 0.88 + sta * 0.08 + (traits.includes('チャンスメイカー') ? 4 : 0)), 1, 99);
      passing = clamp(Math.round(atk * 0.85 + def * 0.12 + (traits.includes('高精度キッカー') ? 4 : 0)), 1, 99);
      pace = clamp(Math.round(sta * 0.50 + atk * 0.46 + (traits.includes('スピードスター') ? 5 : 0)), 1, 99);
      defending = clamp(Math.round(def * 0.90), 1, 99);
      break;
    case 'AM':
      finishing = clamp(Math.round(atk * 0.82), 1, 99);
      dribbling = clamp(Math.round(atk * 0.90 + (traits.includes('チャンスメイカー') ? 4 : 0)), 1, 99);
      passing = clamp(Math.round(atk * 0.94 + (traits.includes('高精度キッカー') ? 5 : 0)), 1, 99);
      pace = clamp(Math.round(sta * 0.42 + atk * 0.50), 1, 99);
      defending = clamp(Math.round(def * 0.75), 1, 99);
      break;
    case 'CM':
      finishing = clamp(Math.round(atk * 0.72), 1, 99);
      dribbling = clamp(Math.round(atk * 0.80 + def * 0.12), 1, 99);
      passing = clamp(Math.round(atk * 0.86 + def * 0.10 + (traits.includes('高精度キッカー') ? 4 : 0)), 1, 99);
      pace = clamp(Math.round(sta * 0.55 + atk * 0.35), 1, 99);
      defending = clamp(Math.round(def * 0.95), 1, 99);
      break;
    case 'DM':
      finishing = clamp(Math.round(atk * 0.58), 1, 99);
      dribbling = clamp(Math.round(atk * 0.68 + def * 0.20), 1, 99);
      passing = clamp(Math.round(atk * 0.80 + def * 0.15), 1, 99);
      pace = clamp(Math.round(sta * 0.50 + def * 0.35), 1, 99);
      defending = clamp(Math.round(def * 1.0 + (traits.includes('鉄壁の対人守備') ? 4 : 0)), 1, 99);
      break;
    case 'LB':
    case 'RB':
    case 'SB':
    case 'LWB':
    case 'RWB':
      finishing = clamp(Math.round(atk * 0.52), 1, 99);
      dribbling = clamp(Math.round(atk * 0.65 + sta * 0.25), 1, 99);
      passing = clamp(Math.round(def * 0.45 + atk * 0.45), 1, 99);
      pace = clamp(Math.round(sta * 0.55 + atk * 0.38 + (traits.includes('スピードスター') ? 5 : 0)), 1, 99);
      defending = clamp(Math.round(def * 0.98), 1, 99);
      break;
    case 'CB':
      finishing = clamp(Math.round(atk * 0.36), 1, 99);
      dribbling = clamp(Math.round(atk * 0.42 + def * 0.28), 1, 99);
      passing = clamp(Math.round(def * 0.40 + atk * 0.35), 1, 99);
      pace = clamp(Math.round(def * 0.45 + sta * 0.40), 1, 99);
      defending = clamp(Math.round(def * 1.02 + (traits.includes('鉄壁の対人守備') ? 4 : 0)), 1, 99);
      break;
    case 'GK':
    default:
      finishing = clamp(Math.round(atk * 0.20), 1, 99);
      dribbling = clamp(Math.round(atk * 0.28 + def * 0.18), 1, 99);
      passing = clamp(Math.round(def * 0.72 + atk * 0.18), 1, 99);
      pace = clamp(Math.round(sta * 0.45 + def * 0.30), 1, 99);
      defending = clamp(Math.round(def * 1.02 + (traits.includes('守護神の反射神経') ? 4 : 0)), 1, 99);
      break;
  }

  p.attributes = { finishing, dribbling, passing, pace, defending, stamina };
  delete p.atk;
  delete p.def;
  delete p.sta;
  return p.attributes;
}

/**
 * 能力値（1〜99）に応じたUIクラス（90以上：青、80台：緑、70台：オレンジ、70未満：赤）を返す
 */
function getStatTierClass(val) {
  if (val >= 90) return { valClass: 'stat-elite', barClass: 'bar-elite' };
  if (val >= 80) return { valClass: 'stat-high', barClass: 'bar-high' };
  if (val >= 70) return { valClass: 'stat-mid', barClass: 'bar-mid' };
  return { valClass: 'stat-low', barClass: 'bar-low' };
}

// ==========================================================================
// 4. 選手・ユース・初期スカッド・移籍リスト生成
// ==========================================================================

/**
 * 9ポジション＋複数適性＋詳細プロフィールに対応した選手1名を生成
 */
function createPlayer(pos, basePower, isStarter, usedNames, customAgeRange = null, forcedCurve = null, forcedNationality = null) {
  const activeHomeNat = typeof getActiveHomeNationality === 'function' ? getActiveHomeNationality() : 'England';
  const activeCCProfile = typeof getActiveCountry === 'function' ? getActiveCountry() : 'ENG';
  const nationality = forcedNationality || (typeof pickWeightedNationality === 'function' ? pickWeightedNationality(0.28, activeHomeNat, activeCCProfile) : NATIONALITIES[randInt(0, NATIONALITIES.length - 1)]);
  const nameData = generatePlayerName(nationality, usedNames);
  const age = customAgeRange ? randInt(customAgeRange[0], customAgeRange[1]) : randInt(18, 33);
  const growthCurve = forcedCurve || pickRandomGrowthCurve();

  // ガラスの天才（fragile_genius / 旧fragile）は初期能力に+4〜+7のボーナス（控え若手は抑えめ）
  const normCurve = typeof normalizeGrowthCurveId === 'function' ? normalizeGrowthCurveId(growthCurve) : growthCurve;
  const rawFragileBonus = normCurve === 'fragile_genius' ? randInt(4, 7) : 0;
  const fragileBonus = (!isStarter && age <= 20) ? Math.floor(rawFragileBonus / 2) : rawFragileBonus;
  const starterBonus = isStarter ? randInt(1, 5) : randInt(-5, 0);
  const rawCenter = basePower + starterBonus + fragileBonus;
  const center = isStarter ? rawCenter : Math.min(82, rawCenter);

  const attributes = generatePositionAttributes(pos, center);

  const wage = calculatePlayerWage(pos, attributes, age);
  const salary = wage * 52;
  const contractYears = randInt(1, 5);

  const profs = generatePlayerProficiencies(pos);
  const mainPositions = profs.mainPositions;
  const subPositions = profs.subPositions;
  const majorPositions = mainPositions;
  const secondaryPositions = subPositions;
  const preferredFoot = generatePreferredFoot(pos);
  const height = generatePlayerHeight(pos);
  const traits = generatePlayerTraits(pos, attributes, secondaryPositions, height, preferredFoot, { age, isStarter, isYouth: false });
  const injuryProneness = generatePlayerInjuryProneness(growthCurve, pos, traits);
  const careerStats = generateInitialCareerStats(pos, age, isStarter, center, injuryProneness);
  const defaultSquadNum = (PREFERRED_SQUAD_NUMBERS[pos] || [14])[0];

  const created = {
    id: `p_${playerIdCounter++}`,
    name: nameData.displayName,
    fullName: nameData.fullName,
    firstName: nameData.firstName,
    lastName: nameData.lastName,
    age,
    pos,
    position: pos,
    preferredPosition: pos,
    primaryPosition: pos,
    mainPositions,
    subPositions,
    majorPositions,
    secondaryPositions,
    nationality,
    isHomegrown: nationality === (typeof getActiveHomeNationality === 'function' ? getActiveHomeNationality() : ((typeof SQUAD_NATIONALITY_RULES !== 'undefined' && SQUAD_NATIONALITY_RULES.HOME_NATIONALITY) || 'England')),
    isYouthGraduate: false,
    avatarData: typeof generateAvatarData === 'function' ? generateAvatarData(nationality, age) : null,
    preferredFoot,
    height,
    squadNumber: defaultSquadNum,
    traits,
    traitsVersion: PLAYER_TRAIT_SYSTEM_VERSION,
    careerStats,
    attributes,
    assignedPos: isStarter ? pos : null,
    slotIndex: null,
    fatigue: 0,
    form: 50,
    recentFormRatings: [],
    wage,
    salary,
    contractYears,
    growthCurve,
    growthType: growthCurve,
    injuryProneness,
    injuryWeeks: 0,
    injuryDays: 0,
    isRetired: false,
    isStarter,
    isYouth: false,
    appearances: 0,
    ratedAppearances: 0,
    goals: 0,
    assists: 0,
    totalRating: 0,
    lastDiff: null,
    growthProgress: {},
    seasonGrowthDelta: {},
    squadStatus: isStarter ? ((basePower >= 75) ? 'key' : 'first_team') : (age <= 21 ? 'prospect' : 'rotation'),
    morale: 75,
    unhappyReason: null,
    transferRequested: false,
    adaptationDays: 0,
    suspensionMatches: { league: 0, domesticCup: 0, euroCup: 0 },
    compYellowAccum: { league: 0, domesticCup: 0, euroCup: 0 },
    contractClauses: { releaseClause: null, appearanceBonus: 0, goalBonus: 0, sellOnPct: 0 },
    loanTerms: null,
    onIntlDuty: false
  };
  ensurePlayerPotential(created);
  return created;
}

/**
 * 1名のユース選手（U-21アカデミー生：16〜19歳）を生成
 */
const YOUTH_MIN_PROMOTION_AGE = 16;

function createYouthPlayer(pos, usedNames, forcedNationality = null, divisionOverride = null) {
  const age = randInt(14, 18);
  const homeRatio = (typeof SQUAD_NATIONALITY_RULES !== 'undefined' ? SQUAD_NATIONALITY_RULES.YOUTH_HOME_RATIO : 0.80);
  const nationality = forcedNationality || pickWeightedNationality(homeRatio);
  const nameData = generatePlayerName(nationality, usedNames);
  const divKey = (typeof normalizeDivisionKey === 'function') ? normalizeDivisionKey(divisionOverride || 'd1') : (divisionOverride || 'd1');
  const youthCurveByDiv = {
    d4: { center: 38, minDelta: -4, maxDelta: 4, capMin: 26, capMax: 48, staMax: 54, gkCap: 50, roleAdd: 3, wageMin: 1, wageMax: 1 },
    d3: { center: 43, minDelta: -4, maxDelta: 4, capMin: 30, capMax: 54, staMax: 58, gkCap: 56, roleAdd: 3, wageMin: 1, wageMax: 1 },
    d2: { center: 49, minDelta: -4, maxDelta: 4, capMin: 33, capMax: 61, staMax: 65, gkCap: 63, roleAdd: 4, wageMin: 1, wageMax: 2 },
    d1: { center: 55, minDelta: -4, maxDelta: 5, capMin: 36, capMax: 68, staMax: 72, gkCap: 70, roleAdd: 5, wageMin: 1, wageMax: 3 }
  };
  const cfg = youthCurveByDiv[divKey] || youthCurveByDiv.d1;
  // 14〜15歳の年少選手は成長余地を残すため初期能力を控えめに設定
  const youngAgePenalty = age <= 14 ? -4 : (age === 15 ? -2 : 0);
  const baseCenter = cfg.center + randInt(cfg.minDelta, cfg.maxDelta) + youngAgePenalty;

  const attributes = generatePositionAttributes(pos, baseCenter, {
    minVal: Math.max(12, cfg.capMin - 10),
    maxVal: pos === 'GK' ? cfg.gkCap : (cfg.capMax + 2),
    spreadScale: 0.75
  });

  const potentialRoll = Math.random();
  let potential = 'B';
  if (potentialRoll < 0.03) potential = 'S';
  else if (potentialRoll < 0.17) potential = 'A';
  else if (potentialRoll < 0.70) potential = 'B';
  else potential = 'C';

  const profs = generatePlayerProficiencies(pos);
  const majorPositions = profs.majorPositions;
  const secondaryPositions = profs.secondaryPositions;
  const preferredFoot = generatePreferredFoot(pos);
  const height = generatePlayerHeight(pos);
  const growthCurve = pickRandomGrowthCurve();
  const traits = generatePlayerTraits(pos, attributes, secondaryPositions, height, preferredFoot, { age, isStarter: false, isYouth: true });

  const wage = randInt(cfg.wageMin, cfg.wageMax); // ディビジョン別ユース週給 £1K〜£3K

  const created = {
    id: `p_${playerIdCounter++}`,
    name: nameData.displayName,
    fullName: nameData.fullName,
    firstName: nameData.firstName,
    lastName: nameData.lastName,
    age,
    pos,
    position: pos,
    preferredPosition: pos,
    primaryPosition: pos,
    mainPositions: profs.mainPositions,
    subPositions: profs.subPositions,
    majorPositions: profs.mainPositions,
    secondaryPositions: profs.subPositions,
    nationality,
    isHomegrown: true,
    isYouthGraduate: true,
    promotedFromYouth: false,
    avatarData: typeof generateAvatarData === 'function' ? generateAvatarData(nationality, age) : null,
    preferredFoot,
    height,
    squadNumber: null,
    traits,
    traitsVersion: PLAYER_TRAIT_SYSTEM_VERSION,
    careerStats: { appearances: 0, goals: 0, assists: 0 },
    seasonHistory: [],
    attributes,
    assignedPos: null,
    slotIndex: null,
    fatigue: 0,
    form: 50,
    recentFormRatings: [],
    wage,
    salary: wage * 52,
    contractYears: 3,
    growthCurve,
    growthType: growthCurve,
    potential,
    injuryProneness: generatePlayerInjuryProneness(growthCurve, pos, traits),
    injuryWeeks: 0,
    injuryDays: 0,
    isRetired: false,
    isStarter: false,
    isYouth: true,
    appearances: 0,
    ratedAppearances: 0,
    goals: 0,
    assists: 0,
    totalRating: 0,
    lastDiff: null,
    growthProgress: {},
    seasonGrowthDelta: {},
    squadStatus: 'prospect',
    morale: 80,
    unhappyReason: null,
    transferRequested: false,
    adaptationDays: 0,
    suspensionMatches: { league: 0, domesticCup: 0, euroCup: 0 },
    compYellowAccum: { league: 0, domesticCup: 0, euroCup: 0 },
    contractClauses: { releaseClause: null, appearanceBonus: 0, goalBonus: 0, sellOnPct: 0 },
    loanTerms: null,
    onIntlDuty: false
  };
  ensurePlayerPotential(created);
  return created;
}

/**
 * 1クラブ分の常設ユースチーム（U-21 Squad：6〜8名）を生成
 */
function createYouthSquad(usedNames, options = {}) {
  const squad = [];
  const youthPositions = ['GK', 'CB', 'RB', 'LB', 'DM', 'CM', 'RW', 'CF'];
  const homeRatio = typeof options.homeRatio === 'number'
    ? options.homeRatio
    : (typeof SQUAD_NATIONALITY_RULES !== 'undefined' ? SQUAD_NATIONALITY_RULES.YOUTH_HOME_RATIO : 0.80);
  const divKey = options.division || 'd1';
  for (const pos of youthPositions) {
    const nat = pickWeightedNationality(homeRatio);
    squad.push(createYouthPlayer(pos, usedNames, nat, divKey));
  }
  return squad;
}

/**
 * 目標スカッド人数に応じたポジション別構成配列を返す（D1:27名 / D2・欧州4大:25名 / D3・D4・その他欧州:23名）
 */
function getSquadCompositionForTargetSize(targetSize = 27) {
  const size = Number(targetSize) || 27;
  if (size <= 23) {
    return [
      { pos: 'GK', total: 2, starters: 1 },
      { pos: 'CB', total: 4, starters: 2 },
      { pos: 'LB', total: 2, starters: 1 },
      { pos: 'RB', total: 2, starters: 1 },
      { pos: 'DM', total: 2, starters: 1 },
      { pos: 'CM', total: 3, starters: 2 },
      { pos: 'LM', total: 1, starters: 0 },
      { pos: 'RM', total: 1, starters: 0 },
      { pos: 'AM', total: 1, starters: 0 },
      { pos: 'LW', total: 1, starters: 1 },
      { pos: 'RW', total: 1, starters: 1 },
      { pos: 'CF', total: 3, starters: 1 }
    ];
  }
  if (size <= 25) {
    return [
      { pos: 'GK', total: 3, starters: 1 },
      { pos: 'CB', total: 4, starters: 2 },
      { pos: 'LB', total: 2, starters: 1 },
      { pos: 'RB', total: 2, starters: 1 },
      { pos: 'DM', total: 2, starters: 1 },
      { pos: 'CM', total: 3, starters: 2 },
      { pos: 'LM', total: 1, starters: 0 },
      { pos: 'RM', total: 1, starters: 0 },
      { pos: 'AM', total: 2, starters: 0 },
      { pos: 'LW', total: 1, starters: 1 },
      { pos: 'RW', total: 1, starters: 1 },
      { pos: 'CF', total: 3, starters: 1 }
    ];
  }
  return SQUAD_COMPOSITION;
}

/**
 * 1クラブ分の初期スカッドを生成（D1:27名 / D2:25名 / D3・D4:23名、重複なし背番号・国籍比率リアル化）
 */
function createSquad(basePower, usedNames, options = {}) {
  const players = [];
  const usedNumbers = new Set();
  const rules = typeof SQUAD_NATIONALITY_RULES !== 'undefined' ? SQUAD_NATIONALITY_RULES : null;
  const activeCC = typeof getActiveCountry === 'function' ? getActiveCountry() : 'ENG';
  const countryHomeNatMap = { ENG: 'England', ESP: 'Spain', ITA: 'Italy', GER: 'Germany', FRA: 'France' };
  const homeNat = options.homeNationality || countryHomeNatMap[activeCC] || (rules && rules.HOME_NATIONALITY) || 'England';
  const divKey = options.division || null;
  const defaultSizeMap = (typeof SQUAD_TARGET_SIZE_BY_DIVISION !== 'undefined' && SQUAD_TARGET_SIZE_BY_DIVISION)
    ? SQUAD_TARGET_SIZE_BY_DIVISION
    : { d1: 27, d2: 25, d3: 23, d4: 23 };
  const targetSize = typeof options.targetSize === 'number'
    ? options.targetSize
    : (divKey && defaultSizeMap[divKey] ? defaultSizeMap[divKey] : 27);
  const homeRatio = typeof options.homeRatio === 'number' ? options.homeRatio : (rules ? rules.D1_HOME_RATIO : 0.48);
  const rawMinHome = typeof options.minHomeCount === 'number' ? options.minHomeCount : (rules ? rules.D1_MIN_HOME_COUNT : 10);
  const leagueProfileKey = options.leagueProfileKey || ((homeNat === 'England' && homeRatio >= 0.70) ? 'ENG_D2' : homeNat);

  const compList = getSquadCompositionForTargetSize(targetSize);
  const slots = [];
  for (const group of compList) {
    for (let i = 0; i < group.total; i++) {
      slots.push({ pos: group.pos, isStarter: i < group.starters, isYouthSlot: false });
    }
  }
  const minHomeCount = Math.min(rawMinHome, slots.length);

  // 国籍リストを事前に決定し、最低自国籍人数を保証
  const nats = slots.map(() => pickWeightedNationality(homeRatio, homeNat, leagueProfileKey));
  let homeCount = nats.filter(n => n === homeNat).length;
  if (homeCount < minHomeCount) {
    const nonHomeIndices = [];
    nats.forEach((n, idx) => { if (n !== homeNat) nonHomeIndices.push(idx); });
    for (let k = nonHomeIndices.length - 1; k > 0; k--) {
      const r = randInt(0, k);
      const tmp = nonHomeIndices[k];
      nonHomeIndices[k] = nonHomeIndices[r];
      nonHomeIndices[r] = tmp;
    }
    for (let k = 0; k < nonHomeIndices.length && homeCount < minHomeCount; k++) {
      nats[nonHomeIndices[k]] = homeNat;
      homeCount++;
    }
  }
  // EU外枠制限のある国（ESP/ITA: 3名, FRA: 4名）は初期ロスターで上限を超過しないよう調整
  const activeCfgForSquad = typeof getCountryLeagueConfig === 'function' ? getCountryLeagueConfig(activeCC) : null;
  const maxNonEuInit = (activeCfgForSquad && activeCfgForSquad.registrationRule === 'non_eu' && typeof activeCfgForSquad.maxForeignSlots === 'number')
    ? activeCfgForSquad.maxForeignSlots
    : (activeCC === 'ESP' ? 3 : null);
  if (maxNonEuInit && typeof isEuNationality === 'function') {
    const nonEuIdx = [];
    nats.forEach((n, idx) => { if (!isEuNationality(n)) nonEuIdx.push(idx); });
    if (nonEuIdx.length > maxNonEuInit) {
      for (let k = nonEuIdx.length - 1; k > 0; k--) {
        const r = randInt(0, k);
        [nonEuIdx[k], nonEuIdx[r]] = [nonEuIdx[r], nonEuIdx[k]];
      }
      const euPool = [homeNat, homeNat, 'Spain', 'France', 'Portugal', 'Italy', 'Germany', 'Netherlands'];
      for (let k = maxNonEuInit; k < nonEuIdx.length; k++) {
        nats[nonEuIdx[k]] = euPool[randInt(0, euPool.length - 1)];
      }
    }
  }

  // 25人シニア登録ルールに余裕を持たせるため、控え枠からU-21（18〜21歳）を確保（D1:6名 / D2:5名 / D3・D4:4名）
  const benchIndices = [];
  slots.forEach((s, idx) => {
    if (!s.isStarter) benchIndices.push(idx);
  });
  const desiredU21Count = targetSize >= 27 ? 6 : (targetSize >= 25 ? 5 : 4);
  const u21SlotSet = new Set();
  const stride = Math.max(1, Math.floor(benchIndices.length / Math.max(1, desiredU21Count)));
  for (let b = benchIndices.length - 1; b >= 0 && u21SlotSet.size < Math.min(desiredU21Count, benchIndices.length); b -= stride) {
    u21SlotSet.add(benchIndices[b]);
  }
  for (let b = benchIndices.length - 1; b >= 0 && u21SlotSet.size < Math.min(desiredU21Count, benchIndices.length); b--) {
    u21SlotSet.add(benchIndices[b]);
  }

  let benchAssigned = 0;
  slots.forEach((slot, idx) => {
    const isU21 = u21SlotSet.has(idx);
    const ageRange = isU21
      ? [18, 21]
      : (slot.isStarter ? (Math.random() < 0.85 ? [22, 31] : [19, 33]) : [22, 33]);
    const slotBasePower = isU21 ? Math.max(48, basePower - randInt(4, 8)) : basePower;
    const p = createPlayer(slot.pos, slotBasePower, slot.isStarter, usedNames, ageRange, null, nats[idx]);
    p.squadNumber = pickAvailableSquadNumber(slot.pos, usedNumbers);
    if (!slot.isStarter) {
      p.isBench = benchAssigned < 9;
      benchAssigned++;
    }
    players.push(p);
  });
  return players;
}

/**
 * 初期生成された2部選手・フリー選手・市場リスト選手のOVRを指定上限以内に比率維持で丸め、給与・市場価値を再計算する
 */
function capGeneratedPlayerOvr(player, maxOvr) {
  if (!player || typeof getPlayerOverallRating !== 'function') return player;
  const attrs = getPlayerFiveAttributes(player);
  const curOvr = getPlayerOverallRating(player);
  if (curOvr <= maxOvr) return player;

  const ratio = maxOvr / Math.max(1, curOvr);
  for (const k of PLAYER_ATTR_KEYS) {
    attrs[k] = clamp(Math.round((attrs[k] || 50) * ratio), 10, 99);
  }
  const pos = player.primaryPosition || player.preferredPosition || player.pos || 'CM';
  const w = getPositionOvrWeights(pos);
  const keysByWeight = [...PLAYER_ATTR_KEYS].sort((a, b) => (w[b] || 0) - (w[a] || 0));
  let guard = 0;
  while (getPlayerOverallRating(player) > maxOvr && guard < 30) {
    const targetKey = keysByWeight[guard % keysByWeight.length];
    if ((w[targetKey] || 0) > 0 && attrs[targetKey] > 10) {
      attrs[targetKey] = Math.max(10, attrs[targetKey] - 1);
    }
    guard++;
  }

  player.attributes = attrs;
  player.wage = calculatePlayerWage(player);
  player.salary = player.wage * 52;
  if (!player.isFreeAgent) {
    player.transferFee = calculateTransferFee(player);
  } else {
    player.transferFee = 0;
  }
  player.valueHistory = null;
  return player;
}

const NON_EURO_PAST_CLUBS_BY_NATIONALITY = {
  // 南米
  Brazil: ['サンパウロ R', 'フラメンゴ R', 'サントス W', 'グレミオ B', 'ミネイロ K'],
  Argentina: ['ボカ B', 'リーベル W', 'ラプラタ R', 'ロサリオ Y', 'ラシン S'],
  Uruguay: ['モンテビデオ Y', 'モンテビデオ B', 'マルドナド G', 'コロニア W', 'リベラ R'],
  Colombia: ['メデジン G', 'ボゴタ B', 'カリ R', 'バランキージャ W', 'マニサレス O'],
  Ecuador: ['キト W', 'グアヤキル Y', 'サンゴルキ B', 'クエンカ R'],
  Chile: ['サンティアゴ W', 'サンティアゴ B', 'ビニャデルマル Y', 'コンセプシオン R'],
  // アフリカ
  Nigeria: ['ラゴス B', 'カノ Y', 'アバ G', 'エヌグ R'],
  Senegal: ['ダカール G', 'ティエス Y', 'サンルイ R', 'リュフィスク B'],
  Morocco: ['カサブランカ R', 'カサブランカ G', 'ラバト K', 'タンジェ B'],
  IvoryCoast: ['アビジャン Y', 'アビジャン G', 'サンペドロ O', 'ブアケ B'],
  Ghana: ['アクラ R', 'クマシ W', 'テマ G', 'ケープコースト Y'],
  Egypt: ['カイロ R', 'カイロ W', 'アレクサンドリア G', 'イスマイリア Y'],
  Cameroon: ['ヤウンデ G', 'ドゥアラ B', 'ガルア W', 'バフサム R'],
  // アジア・オセアニア
  Japan: ['東京 B', '横浜 B', '川崎 S', '大阪 B', '名古屋 R'],
  SouthKorea: ['ソウル R', '蔚山 B', '全州 G', '浦項 K', '水原 W'],
  Australia: ['シドニー S', 'メルボルン B', 'ブリスベン O', 'アデレード R'],
  // 北中米
  USA: ['ニューヨーク B', 'ロサンゼルス K', 'アトランタ R', 'シアトル G', 'マイアミ P'],
  Mexico: ['メキシコシティ Y', 'グアダラハラ R', 'モンテレイ B', 'トルーカ W', 'パチューカ S'],
  Canada: ['トロント R', 'モントリオール B', 'バンクーバー W', 'オタワ K']
};

function hasNonEuroHomeClubs(nationality) {
  return Boolean(nationality && Array.isArray(NON_EURO_PAST_CLUBS_BY_NATIONALITY[nationality]) && NON_EURO_PAST_CLUBS_BY_NATIONALITY[nationality].length > 0);
}

function isNonEuroHomeClubName(clubName) {
  if (!clubName) return false;
  return Object.values(NON_EURO_PAST_CLUBS_BY_NATIONALITY).some(arr => arr.includes(clubName));
}

let _cachedForbiddenRivalKeySet = null;
function _getForbiddenRivalKeySet() {
  if (_cachedForbiddenRivalKeySet) return _cachedForbiddenRivalKeySet;
  const set = new Set();
  const addPair = (n1, n2) => {
    if (!n1 || !n2 || n1 === n2) return;
    set.add(`${n1}||${n2}`);
    set.add(`${n2}||${n1}`);
  };
  if (typeof FORBIDDEN_RIVAL_CLUB_PAIRS !== 'undefined' && Array.isArray(FORBIDDEN_RIVAL_CLUB_PAIRS)) {
    for (const pair of FORBIDDEN_RIVAL_CLUB_PAIRS) {
      if (Array.isArray(pair) && pair.length >= 2) addPair(pair[0], pair[1]);
    }
  }
  if (typeof DERBY_MATCHUPS !== 'undefined' && Array.isArray(DERBY_MATCHUPS)) {
    const idToName = new Map();
    const pools = [
      typeof CLUB_DEFINITIONS !== 'undefined' ? CLUB_DEFINITIONS : [],
      typeof CHAMPIONSHIP_CLUBS_DEFINITIONS !== 'undefined' ? CHAMPIONSHIP_CLUBS_DEFINITIONS : [],
      typeof LEAGUE_ONE_CLUBS_DEFINITIONS !== 'undefined' ? LEAGUE_ONE_CLUBS_DEFINITIONS : [],
      typeof LEAGUE_TWO_CLUBS_DEFINITIONS !== 'undefined' ? LEAGUE_TWO_CLUBS_DEFINITIONS : []
    ];
    for (const arr of pools) {
      if (!Array.isArray(arr)) continue;
      for (const c of arr) {
        if (c && c.id && c.name) idToName.set(c.id, c.name);
      }
    }
    for (const m of DERBY_MATCHUPS) {
      if (!m || !m.a || !m.b) continue;
      addPair(idToName.get(m.a), idToName.get(m.b));
    }
  }
  _cachedForbiddenRivalKeySet = set;
  return set;
}

/**
 * 2クラブが「禁断の移籍」にあたる宿敵・主要ダービーライバル関係かを判定する
 */
function isForbiddenRivalPair(clubNameA, clubNameB) {
  if (!clubNameA || !clubNameB || clubNameA === clubNameB) return false;
  return _getForbiddenRivalKeySet().has(`${clubNameA}||${clubNameB}`);
}

/**
 * 選手の国籍・実力ティア（elite / upper / mid_lower）およびID・名前から決定論的に前所属クラブ名を選出する
 */
function pickFormerClubForPlayer(player, seedOffset = 0, excludeClubName = null, options = {}) {
  const tier = (options && options.tier) || 'mid_lower';
  const preferHomeCountry = Boolean(options && options.preferHomeCountry);
  const preferEuropean = Boolean(options && options.preferEuropean);
  const avoidRivalsOf = (options && options.avoidRivalsOf) || null;
  const allowRareRival = Boolean(options && options.allowRareRival);
  const excludeSet = new Set();
  if (excludeClubName) excludeSet.add(excludeClubName);
  if (options && options.excludeSet) {
    for (const ex of options.excludeSet) {
      if (ex) excludeSet.add(ex);
    }
  }
  const playerClub = typeof getPlayerClub === 'function' ? getPlayerClub() : null;
  if (playerClub && playerClub.name && !(options && options.allowPlayerClub)) {
    excludeSet.add(playerClub.name);
  }

  const seedStr = `${(player && player.id) || 'p'}_${(player && player.name) || 'player'}_${tier}_${seedOffset}`;
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const absHash = Math.abs(hash);

  // 案A: レンタル・ユース引き抜きでは宿敵を100%除外。完全移籍（allowRareRival: true）のみ 0.6% の歴史的レアケースを許容
  const skipRivalFilter = allowRareRival && (((absHash >>> 7) % 1000) < 6);
  const isAllowedCandidate = (name) => {
    if (!name || excludeSet.has(name)) return false;
    if (avoidRivalsOf && !skipRivalFilter && isForbiddenRivalPair(name, avoidRivalsOf)) return false;
    return true;
  };

  const nat = player && player.nationality;
  const engElite = (typeof CLUB_DEFINITIONS !== 'undefined' && Array.isArray(CLUB_DEFINITIONS))
    ? CLUB_DEFINITIONS.filter(c => c && c.targetRank <= 6).map(c => c.name).filter(Boolean)
    : ['マンチェスター B', 'リヴァプール R', 'ノースロンドン R', 'ウエストロンドン B', 'マンチェスター R', 'ハーリンゲイ W'];
  const engUpper = (typeof CLUB_DEFINITIONS !== 'undefined' && Array.isArray(CLUB_DEFINITIONS))
    ? CLUB_DEFINITIONS.filter(c => c && c.targetRank >= 5 && c.targetRank <= 12).map(c => c.name).filter(Boolean)
    : ['ニューカッスル K', 'ミッドランズ C', 'ブライトン G', 'イーストロンドン C'];

  const euroDefs = (typeof getEuropeanMajorClubDefinitions === 'function')
    ? getEuropeanMajorClubDefinitions()
    : [];
  const euroElite = euroDefs.length > 0
    ? euroDefs.filter(c => c && (c.basePower || 0) >= 73).map(c => c.name).filter(Boolean)
    : ['マドリード W', 'バルセロナ G', 'カスティーリャ R', 'ロンバルディア B', 'ミラノ R', 'ピエモンテ W', 'ナポリ B', 'ミュンヘン R', 'レバークーゼン R', 'ドルトムント Y', 'ライプツィヒ R', 'パリ B', 'モナコ R', 'マルセイユ S'];
  const euroUpper = euroDefs.length > 0
    ? euroDefs.filter(c => c && (c.basePower || 0) >= 67 && (c.basePower || 0) <= 73).map(c => c.name).filter(Boolean)
    : ['サンセバスティアン B', 'ビジャレアル Y', 'セビージャ W', 'ローマ R', 'テヴェレ S', 'フィレンツェ V', 'シュトゥットガルト W', 'フランクフルト K', 'リヨン W', 'リール R', 'アムステルダム W', 'アイントホーフェン R', 'リスボン R', 'ポルト B', 'テージョ G'];

  const natToCountryCode = {
    England: 'ENG', Spain: 'ESP', Italy: 'ITA', Germany: 'GER', France: 'FRA',
    Portugal: 'POR', Netherlands: 'NED', Belgium: 'BEL', Scotland: 'SCO', Turkey: 'TUR'
  };
  const natCode = nat ? natToCountryCode[nat] : null;

  // 母国クラブ優先指定（特にブラジル・アルゼンチン・日本など非欧州選手のユース＆プロデビュー時）
  if (preferHomeCountry && nat && NON_EURO_PAST_CLUBS_BY_NATIONALITY[nat]) {
    const homePool = NON_EURO_PAST_CLUBS_BY_NATIONALITY[nat].filter(isAllowedCandidate);
    if (homePool.length > 0) return homePool[absHash % homePool.length];
    const fallbackHome = NON_EURO_PAST_CLUBS_BY_NATIONALITY[nat].filter(n => n && !excludeSet.has(n));
    if (fallbackHome.length > 0) return fallbackHome[absHash % fallbackHome.length];
    return NON_EURO_PAST_CLUBS_BY_NATIONALITY[nat][absHash % NON_EURO_PAST_CLUBS_BY_NATIONALITY[nat].length];
  }

  if (tier === 'elite') {
    const allElite = [...new Set([...euroElite, ...engElite])];
    const sameNatElite = natCode === 'ENG'
      ? engElite
      : (natCode && euroDefs.length > 0
        ? euroDefs.filter(c => c && c.country === natCode && (c.basePower || 0) >= 72).map(c => c.name)
        : []);
    // ビッグクラブ渡り歩きは国際移籍も多いため、同国ビッグクラブ45% / 欧州全体ビッグクラブ55%のバランス
    const useSameNat = sameNatElite.length > 0 && (absHash % 100) < 45;
    let pool = (useSameNat ? sameNatElite : allElite).filter(isAllowedCandidate);
    if (pool.length === 0) pool = allElite.filter(isAllowedCandidate);
    if (pool.length > 0) return pool[absHash % pool.length];
  }

  if (tier === 'upper') {
    const allUpper = [...new Set([...euroUpper, ...engUpper])];
    const sameNatUpper = natCode === 'ENG'
      ? engUpper
      : (natCode && euroDefs.length > 0
        ? euroDefs.filter(c => c && c.country === natCode && (c.basePower || 0) >= 65 && (c.basePower || 0) <= 73).map(c => c.name)
        : []);
    const useSameNat = sameNatUpper.length > 0 && (absHash % 100) < 55;
    let pool = (useSameNat ? sameNatUpper : allUpper).filter(isAllowedCandidate);
    if (pool.length === 0) pool = allUpper.filter(isAllowedCandidate);
    if (pool.length > 0) return pool[absHash % pool.length];
  }

  const fallbackEng = [
    'シェフィールド B', 'バーンリー C', 'ノリッジ Y', 'ワトフォード Y', 'ミドルズブラ R',
    'サンドウェル B', 'プレストン W', 'ブリストル R', 'ストーク R', 'スウォンジー W',
    'ダービー W', 'ポーツマス B', 'ブラックバーン B', 'バーミンガム B'
  ];
  const champClubs = (typeof CHAMPIONSHIP_CLUBS_DEFINITIONS !== 'undefined' && Array.isArray(CHAMPIONSHIP_CLUBS_DEFINITIONS) && CHAMPIONSHIP_CLUBS_DEFINITIONS.length > 0)
    ? CHAMPIONSHIP_CLUBS_DEFINITIONS.map(c => c.name).filter(Boolean)
    : fallbackEng;
  const d1MidLower = (typeof CLUB_DEFINITIONS !== 'undefined' && Array.isArray(CLUB_DEFINITIONS))
    ? CLUB_DEFINITIONS.filter(c => c && c.targetRank >= 10).map(c => c.name).filter(Boolean)
    : [];
  const engPool = [...new Set([...champClubs, ...d1MidLower])];

  const PAST_CLUBS_BY_NATIONALITY = {
    England: engPool,
    Spain: ['ビトリア B', 'カタルーニャ B', 'バジャドリード V', 'レガネス B', 'パンプローナ R', 'マジョルカ R', 'ビーゴ S', 'バレンシア O', 'セビージャ W'],
    Italy: ['パルマ W', 'コモ B', 'レッチェ Y', 'エンポリ B', 'ヴェネツィア O', 'ウディーネ K', 'カリアリ B', 'トリノ G', 'ボローニャ R'],
    Germany: ['オストベルリン R', 'ハイデンハイム B', 'エルベ K', 'キール B', 'ボーフム B', 'ブレーメン G', 'アウクスブルク R', 'マインツ R', 'フライブルク R'],
    France: ['オセール W', 'ルアーヴル S', 'アンジェ K', 'サンテティエンヌ G', 'ストラスブール B', 'ナント Y', 'モンペリエ O', 'ブレスト R', 'ランス G'],
    Netherlands: ['アムステルダム W', 'アイントホーフェン R', 'ロッテルダム R', 'アルクマール R', 'トゥウェンテ R', 'ユトレヒト R'],
    Portugal: ['テージョ G', 'ポルト B', 'リスボン R', 'ブラガ R', 'ギマランイス W'],
    Belgium: ['ブルージュ B', 'ブラバン Y', 'ブリュッセル V', 'ゲント B', 'ヘンク B'],
    Croatia: ['ザグレブ B', 'スプリト W', 'リエカ W'],
    ...NON_EURO_PAST_CLUBS_BY_NATIONALITY
  };

  const euroMidLower = euroDefs.length > 0
    ? euroDefs.filter(c => c && (c.basePower || 0) <= 67).map(c => c.name).filter(Boolean)
    : [];
  const fallbackPool = ['コペンハーゲン W', 'プラハ M', 'グラスゴー G', 'ウィーン G', 'バーゼル R', ...engPool.slice(0, 8), ...euroMidLower.slice(0, 12)];
  const useEuroOnlyPool = preferEuropean && hasNonEuroHomeClubs(nat);
  const basePool = (!useEuroOnlyPool && nat && PAST_CLUBS_BY_NATIONALITY[nat]) ? PAST_CLUBS_BY_NATIONALITY[nat] : fallbackPool;

  let candidates = basePool.filter(isAllowedCandidate);
  if (candidates.length === 0) {
    candidates = fallbackPool.filter(isAllowedCandidate);
  }
  if (candidates.length === 0) {
    candidates = basePool.filter(name => name && !excludeSet.has(name));
  }
  if (candidates.length === 0) {
    candidates = basePool.length > 0 ? basePool : ['ウエストロンドン B'];
  }

  return candidates[absHash % candidates.length];
}

/**
 * 移籍市場候補選手（無所属フリー選手 ＆ 欧州主要クラブ移籍リストアップ選手）を生成
 */
function generateTransferMarket() {
  const scoutingLv = (gameState.facilities && gameState.facilities.scouting) ? gameState.facilities.scouting : 1;
  const count = randInt(6, 8) + Math.floor((scoutingLv - 1) * 1.0);
  const usedNames = new Set();
  const managedList = typeof getAllManagedLeagueClubs === 'function' ? getAllManagedLeagueClubs() : (gameState.clubs || []);
  for (const club of managedList) {
    for (const p of (club.players || [])) {
      usedNames.add(p.name);
      if (p.fullName) usedNames.add(p.fullName);
    }
    if (club.youthSquad) {
      for (const y of club.youthSquad) {
        usedNames.add(y.name);
        if (y.fullName) usedNames.add(y.fullName);
      }
    }
  }
  if (Array.isArray(gameState.preContractPlayers)) {
    for (const preP of gameState.preContractPlayers) {
      if (preP && preP.name) usedNames.add(preP.name);
    }
  }

  const usedMarketNums = new Set();
  const candidates = [];

  // シーズン終了時に実際のクラブから契約満了で退団した選手プールを優先編入
  const expiredPool = (typeof gameState !== 'undefined' && Array.isArray(gameState.expiredMarketPool))
    ? gameState.expiredMarketPool
    : [];
  for (const expP of expiredPool) {
    if (!expP || expP.isRetired) continue;
    if (candidates.some(c => c.id === expP.id)) continue;
    if (expP.name && usedNames.has(expP.name)) continue;
    if (expP.name) usedNames.add(expP.name);
    if (expP.fullName) usedNames.add(expP.fullName);
    expP.isFreeAgent = true;
    expP.contractYears = 0;
    expP.transferFee = 0;
    expP.squadNumber = pickAvailableSquadNumber(expP.pos, usedMarketNums);
    if (!expP.lastClubName) {
      expP.lastClubName = pickFormerClubForPlayer(expP, 0);
    }
    if (typeof ensurePlayerHistoryAndCareer === 'function') {
      ensurePlayerHistoryAndCareer(expP, '無所属 (Free Agent)');
    }
    candidates.push(expP);
  }
  if (typeof gameState !== 'undefined') {
    gameState.expiredMarketPool = [];
  }

  // 無所属フリー選手は現実的に OVR 60〜72 中心（掘り出し物でも最大 73〜76）とする
  const freeMinGen = 56 + Math.min(3, Math.floor((scoutingLv - 1) / 3));
  const freeMaxGen = 63 + Math.min(4, Math.floor((scoutingLv - 1) / 2));
  const freeMaxOvrCap = 73 + Math.min(3, Math.floor((scoutingLv - 1) / 3));

  const freeCount = count + 2;
  const remainingFreeCount = Math.max(4, freeCount - candidates.length);
  const marketHomeRatio = (typeof SQUAD_NATIONALITY_RULES !== 'undefined' ? SQUAD_NATIONALITY_RULES.MARKET_HOME_RATIO : 0.35);
  for (let f = 0; f < remainingFreeCount; f++) {
    const pos = ALL_POSITIONS[randInt(0, ALL_POSITIONS.length - 1)];
    const basePower = randInt(freeMinGen, freeMaxGen);
    const freeNat = pickWeightedNationality(marketHomeRatio);
    const freePlayer = createPlayer(pos, basePower, false, usedNames, [20, 34], null, freeNat);
    freePlayer.squadNumber = pickAvailableSquadNumber(pos, usedMarketNums);
    freePlayer.isFreeAgent = true;
    freePlayer.contractYears = 0;
    freePlayer.transferFee = 0;
    freePlayer.lastClubName = pickFormerClubForPlayer(freePlayer, 0);
    capGeneratedPlayerOvr(freePlayer, freeMaxOvrCap);
    freePlayer.salary = calculatePlayerSalary(freePlayer);
    freePlayer.wage = Math.max(5, Math.round(freePlayer.salary / 52));
    if (typeof gameState !== 'undefined' && gameState.isSeasonOver) {
      freePlayer._generatedInOffseasonOfSeason = gameState.season || 1;
    }
    if (typeof ensurePlayerHistoryAndCareer === 'function') {
      ensurePlayerHistoryAndCareer(freePlayer, '無所属 (Free Agent)');
    }
    candidates.push(freePlayer);
  }

  candidates.sort((a, b) => getPlayerOverallRating(b) - getPlayerOverallRating(a));
  gameState.transferMarket = candidates;

  // 欧州主要クラブ（ESP / ITA / GER / FRA）からのリストアップ選手を生成（28〜48名、スカウト網Lv連動）
  generateEuropeanTransferList(usedNames, scoutingLv);
}

/**
 * 海外クラブ（euroTransferList）1クラブ分の選手配列に対して、
 * 先発11名（4-3-3基準スロット0〜10）・ベンチ9名（GK1名優先＋高OVR8名）・リザーブを一貫設定する
 */
function normalizeForeignClubLineupFlags(clubPlayers, benchLimit = 9) {
  if (!Array.isArray(clubPlayers) || clubPlayers.length === 0) return;
  const active = clubPlayers.filter(p => p && !p.isRetired);
  const slotPositions = ['GK', 'LB', 'CB', 'CB', 'RB', 'DM', 'CM', 'AM', 'LW', 'CF', 'RW'];
  const getOvr = (p) => (typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(p) : 65);
  const sorted = active.slice().sort((a, b) => getOvr(b) - getOvr(a));
  const usedIds = new Set();
  const chosenStarters = [];

  for (let idx = 0; idx < slotPositions.length; idx++) {
    const pos = slotPositions[idx];
    const roleGrp = (typeof POS_ROLE_GROUP !== 'undefined' && POS_ROLE_GROUP[pos]) ? POS_ROLE_GROUP[pos] : null;
    let pick = sorted.find(p => !usedIds.has(p.id) && (p.primaryPosition === pos || p.pos === pos));
    if (!pick && roleGrp) {
      pick = sorted.find(p => !usedIds.has(p.id) && (typeof POS_ROLE_GROUP !== 'undefined' && POS_ROLE_GROUP[p.primaryPosition || p.pos] === roleGrp));
    }
    if (!pick) {
      pick = sorted.find(p => !usedIds.has(p.id) && (pos === 'GK' || (p.primaryPosition || p.pos) !== 'GK'));
    }
    if (!pick) {
      pick = sorted.find(p => !usedIds.has(p.id));
    }
    if (pick) {
      usedIds.add(pick.id);
      pick.isStarter = true;
      pick.isBench = false;
      pick.assignedPos = pos;
      pick.slotIndex = idx;
      chosenStarters.push(pick);
    }
  }

  const nonStarters = sorted.filter(p => !usedIds.has(p.id));
  const benchIds = new Set();
  const subGk = nonStarters.find(p => (p.primaryPosition || p.pos) === 'GK');
  if (subGk) benchIds.add(subGk.id);
  for (const cand of nonStarters) {
    if (benchIds.size >= benchLimit) break;
    benchIds.add(cand.id);
  }
  nonStarters.forEach(p => {
    p.isStarter = false;
    p.assignedPos = null;
    p.slotIndex = null;
    p.isBench = benchIds.has(p.id);
  });
}

/**
 * 欧州全クラブ（他4カ国全ディビジョン＋その他欧州76クラブ）の常時フルスカッドを生成・オフシーズン補充する
 */
function generateEuropeanTransferList(existingUsedNames = null, scoutingLv = 1, options = null) {
  if (typeof getEuropeanMajorClubDefinitions !== 'function') {
    if (!(options && options.onlyMissingClubs)) gameState.euroTransferList = [];
    return;
  }
  const onlyMissingClubs = Boolean(options && options.onlyMissingClubs);
  const activeCC = typeof getActiveCountry === 'function' ? String(getActiveCountry() || 'ENG').toUpperCase() : 'ENG';
  const euroClubsRaw = getEuropeanMajorClubDefinitions();
  const euroClubIdSet = new Set();
  const euroClubs = [];
  const pushEuroClubDef = (c, divHint = null) => {
    if (!c || !c.id || euroClubIdSet.has(c.id)) return;
    euroClubIdSet.add(c.id);
    const resolvedDiv = divHint || c.division || (String(c.id).startsWith('l2_') ? 'd4' : (String(c.id).startsWith('l1_') ? 'd3' : ((String(c.id).includes('_d2_') || /^c\d+$/.test(String(c.id))) ? 'd2' : 'd1')));
    euroClubs.push({ ...c, division: resolvedDiv });
  };
  for (const c of (Array.isArray(euroClubsRaw) ? euroClubsRaw : [])) {
    pushEuroClubDef(c, 'd1');
  }
  // 他4カ国の全ディビジョン（1部・2部・ENGが海外なら3部/4部もすべて）を最初から生成対象に含める
  if (typeof gameState !== 'undefined' && gameState && gameState.foreignLeagues && typeof gameState.foreignLeagues === 'object') {
    for (const [cc, entry] of Object.entries(gameState.foreignLeagues)) {
      if (!entry || String(cc).toUpperCase() === activeCC) continue;
      for (const dk of ['d1', 'd2', 'd3', 'd4']) {
        if (!entry[dk] || !Array.isArray(entry[dk].clubs)) continue;
        for (const fc of entry[dk].clubs) {
          pushEuroClubDef({ ...fc, country: fc.country || cc }, dk);
        }
      }
    }
  }
  if (typeof getCountryDivDefinitions === 'function' && typeof getForeignLeagueDivKeys === 'function') {
    for (const cc of ['ENG', 'ESP', 'ITA', 'GER', 'FRA']) {
      if (cc === activeCC) continue;
      for (const dk of getForeignLeagueDivKeys(cc)) {
        const defs = getCountryDivDefinitions(cc, dk) || [];
        for (const d of defs) {
          pushEuroClubDef({ ...d, country: d.country || cc }, dk);
        }
      }
    }
  }
  if (euroClubs.length === 0) {
    if (!onlyMissingClubs) gameState.euroTransferList = [];
    return;
  }

  const usedNames = existingUsedNames instanceof Set ? existingUsedNames : new Set();
  const preContractIds = new Set((gameState.preContractPlayers || []).map(x => x.id));
  const BIG_FOUR_COUNTRIES = new Set(['ENG', 'ESP', 'ITA', 'GER', 'FRA']);
  const sizeCfg = (typeof SQUAD_TARGET_SIZE_BY_DIVISION !== 'undefined' && SQUAD_TARGET_SIZE_BY_DIVISION)
    ? SQUAD_TARGET_SIZE_BY_DIVISION
    : { euro_major: 25, euro_other: 23 };
  const curW = (typeof gameState !== 'undefined' && typeof gameState.currentWeek === 'number') ? gameState.currentWeek : 0;

  // 既存の欧州選手がいれば継続性を維持し、高齢引退・契約更新を処理してクラブ別に集計
  const existingList = Array.isArray(gameState.euroTransferList) ? gameState.euroTransferList : [];
  const isSeasonRefresh = existingList.length >= euroClubs.length * 10;
  const playersByClub = new Map();
  const euroClubDefById = new Map();
  const preservedOutsideEuro = [];
  for (const c of euroClubs) {
    playersByClub.set(c.id, []);
    euroClubDefById.set(c.id, c);
  }

  for (const p of existingList) {
    if (!p || p.isRetired) continue;
    const isPre = Boolean(p.preContract || preContractIds.has(p.id));
    const cid = p.euroClubId || p.clubId;
    const clubDef = cid ? euroClubDefById.get(cid) : null;
    if (isSeasonRefresh && !isPre && !onlyMissingClubs) {
      const age = p.age || 25;
      const curOvr = getPlayerOverallRating(p);
      const clubBp = clubDef && typeof getCalibratedForeignClubPower === 'function'
        ? getCalibratedForeignClubPower(clubDef)
        : ((clubDef && clubDef.basePower) || 66);
      const clubOvrCap = clubBp >= 77 ? 91 : (clubBp >= 74 ? 88 : (clubBp >= 70 ? 84 : (clubBp >= 65 ? 79 : 75)));
      if (age >= 36 || (age >= 34 && Math.random() < 0.48) || (age === 33 && Math.random() < 0.22) || (age >= 30 && curOvr < Math.max(48, clubBp - 14))) {
        continue;
      }
      if ((p.contractYears || 0) <= 0) {
        if (Math.random() < 0.72) {
          p.contractYears = randInt(2, 4);
        } else {
          continue;
        }
      }
      // 欧州クラブ選手も年次で自然な成長・衰えを反映し、国内リーグとのデフレ乖離を防ぐ
      const pAttrs = getPlayerFiveAttributes(p);
      const posW = getPositionGrowthWeights(p.primaryPosition || p.pos || 'CM');
      const headroom = Math.max(0, clubOvrCap - curOvr);
      let baseDelta = 0;
      if (age <= 21) baseDelta = headroom > 4 ? randInt(1, 3) : (headroom > 0 ? 1 : 0);
      else if (age <= 24) baseDelta = headroom > 3 ? randInt(1, 2) : (headroom > 0 && Math.random() < 0.5 ? 1 : 0);
      else if (age <= 27) baseDelta = (headroom > 2 && Math.random() < 0.35) ? 1 : 0;
      else if (age >= 31) baseDelta = -randInt(1, age >= 33 ? 3 : 2);
      if (baseDelta !== 0) {
        for (const k of PLAYER_ATTR_KEYS) {
          if ((p.primaryPosition || p.pos) === 'GK' && (k === 'finishing' || k === 'dribbling')) continue;
          const step = baseDelta > 0
            ? Math.round(baseDelta * clamp(posW[k] || 0.7, 0.4, 1.35))
            : Math.round(baseDelta * ((k === 'pace' || k === 'stamina') ? 1.15 : 0.75));
          pAttrs[k] = clamp((pAttrs[k] || 50) + step, 18, 96);
        }
        p.attributes = pAttrs;
        if (getPlayerOverallRating(p) > clubOvrCap) {
          capGeneratedPlayerOvr(p, clubOvrCap);
        } else {
          p.wage = calculatePlayerWage(p);
          p.salary = p.wage * 52;
          p.transferFee = calculateTransferFee(p);
        }
      }
    }
    if (!cid || !playersByClub.has(cid)) {
      if (onlyMissingClubs) preservedOutsideEuro.push(p);
      continue;
    }
    if (!isSeasonRefresh && !isPre && !onlyMissingClubs) continue;
    playersByClub.get(cid).push(p);
    if (p.name) usedNames.add(p.name);
    if (p.fullName) usedNames.add(p.fullName);
  }

  if (onlyMissingClubs) {
    const missingClubs = euroClubs.filter(c => (playersByClub.get(c.id) || []).length === 0);
    if (missingClubs.length === 0) return;
  }

  const resolveForeignClubGenPowerAndCap = (clubDef) => {
    const cid = String((clubDef && clubDef.id) || '');
    const divKey = (clubDef && clubDef.division) || 'd1';
    const rawBp = (clubDef && typeof clubDef.basePower === 'number') ? clubDef.basePower : 66;
    if (divKey === 'd4') {
      const bp = clamp(rawBp - 14, 36, 44);
      const cap = rawBp >= 55 ? 62 : (rawBp >= 52 ? 60 : 58);
      return { clubBasePower: bp, clubOvrCap: cap };
    }
    if (divKey === 'd3') {
      const bp = clamp(rawBp - 14, 43, 51);
      const cap = rawBp >= 63 ? 69 : (rawBp >= 60 ? 67 : 65);
      return { clubBasePower: bp, clubOvrCap: cap };
    }
    if (divKey === 'd2') {
      const isEngD2Scale = cid.startsWith('c') || rawBp >= 64;
      const bp = isEngD2Scale ? clamp(rawBp - 14, 50, 60) : clamp(rawBp, 48, 60);
      const cap = rawBp >= 72 ? 76 : (rawBp >= 69 ? 74 : (bp >= 56 ? 71 : 68));
      return { clubBasePower: bp, clubOvrCap: cap };
    }
    const calBp = typeof getCalibratedForeignClubPower === 'function'
      ? getCalibratedForeignClubPower(clubDef)
      : rawBp;
    const cap = calBp >= 77 ? 91 : (calBp >= 74 ? 88 : (calBp >= 70 ? 84 : (calBp >= 65 ? 79 : 75)));
    return { clubBasePower: calBp, clubOvrCap: cap };
  };

  const buildEuroPlayer = (clubDef, pos, isStarter, isU21, usedNums, mappedNat, euroHomeRatio) => {
    const { clubBasePower, clubOvrCap } = resolveForeignClubGenPowerAndCap(clubDef);
    let rawGenPower;
    if (isU21) {
      rawGenPower = clamp(clubBasePower - randInt(4, 8), 36, 72);
    } else if (isStarter) {
      rawGenPower = clamp(clubBasePower + randInt(-1, 1), 39, 79);
    } else {
      rawGenPower = clamp(clubBasePower - randInt(1, 3), 37, 75);
    }
    const ageRange = isU21
      ? [18, 21]
      : (isStarter ? (Math.random() < 0.85 ? [22, 31] : [19, 33]) : [22, 33]);
    const euroNat = mappedNat ? pickWeightedNationality(euroHomeRatio, mappedNat, mappedNat) : null;
    const p = createPlayer(pos, rawGenPower, isStarter, usedNames, ageRange, null, euroNat);
    p.squadNumber = pickAvailableSquadNumber(pos, usedNums);
    p.contractYears = Math.random() < 0.22 ? 1 : randInt(2, 5);
    p.isFreeAgent = false;
    p.isEuroListed = true;
    p.euroClubId = clubDef.id;
    p.clubId = clubDef.id;
    capGeneratedPlayerOvr(p, clubOvrCap);
    if (curW > 0) {
      applyInitialEuropeanDomesticStats(p, curW);
    }
    p.transferFee = calculateTransferFee(p);
    return p;
  };

  const euroList = [];
  for (const clubDef of euroClubs) {
    const isMajorD1 = BIG_FOUR_COUNTRIES.has(String(clubDef.country || '').toUpperCase()) && (clubDef.division || 'd1') === 'd1';
    const targetSize = isMajorD1 ? (sizeCfg.euro_major || 25) : (sizeCfg.euro_other || 23);
    const clubPlayers = playersByClub.get(clubDef.id) || [];
    const usedNums = new Set(clubPlayers.map(x => x.squadNumber).filter(Boolean));

    const rawCountry = clubDef.country || '';
    const mappedNat = (typeof COUNTRY_CODE_TO_NATIONALITY !== 'undefined' && rawCountry)
      ? (COUNTRY_CODE_TO_NATIONALITY[rawCountry] || COUNTRY_CODE_TO_NATIONALITY[String(rawCountry).toUpperCase()] || null)
      : (typeof resolveClubCountryToNationality === 'function' ? resolveClubCountryToNationality(rawCountry, clubDef.id) : null);
    const leagueProf = (typeof LEAGUE_NATIONALITY_PROFILES !== 'undefined' && mappedNat) ? LEAGUE_NATIONALITY_PROFILES[mappedNat] : null;
    const euroHomeRatio = leagueProf && typeof leagueProf.homeRatio === 'number' ? leagueProf.homeRatio : 0.62;

    if (!(onlyMissingClubs && clubPlayers.length > 0) && clubPlayers.length < targetSize) {
      const compList = getSquadCompositionForTargetSize(targetSize);
      const posCounts = {};
      for (const ep of clubPlayers) {
        const k = ep.primaryPosition || ep.pos || 'CM';
        posCounts[k] = (posCounts[k] || 0) + 1;
      }
      const missingSlots = [];
      for (const grp of compList) {
        const have = posCounts[grp.pos] || 0;
        const need = Math.max(0, grp.total - have);
        for (let k = 0; k < need; k++) {
          const isStarter = (have + k) < grp.starters;
          missingSlots.push({ pos: grp.pos, isStarter });
        }
      }
      const deficit = targetSize - clubPlayers.length;
      const desiredU21Total = targetSize >= 25 ? 5 : 4;
      const existingU21 = clubPlayers.filter(x => (x.age || 25) <= 21).length;
      let u21Need = Math.max(0, desiredU21Total - existingU21);

      for (let i = 0; i < deficit; i++) {
        const slot = missingSlots[i] || { pos: ALL_POSITIONS[randInt(0, ALL_POSITIONS.length - 1)], isStarter: false };
        const isU21 = !slot.isStarter && u21Need > 0;
        if (isU21) u21Need--;
        const newP = buildEuroPlayer(clubDef, slot.pos, slot.isStarter, isU21, usedNums, mappedNat, euroHomeRatio);
        clubPlayers.push(newP);
      }
    }

    // 全海外クラブで先発11名・ベンチ9名（GK1＋高OVR8）の序列フラグを統一整備
    normalizeForeignClubLineupFlags(clubPlayers, 9);

    for (const p of clubPlayers) {
      euroList.push(p);
    }
  }

  for (const p of preservedOutsideEuro) {
    euroList.push(p);
  }
  euroList.sort((a, b) => getPlayerOverallRating(b) - getPlayerOverallRating(a));
  gameState.euroTransferList = euroList;

  // 欧州コンペ・プレシーズン杯参加クラブの players 配列を正本（euroTransferList / 自国クラブ）と完全同期
  if (typeof syncAllEuropeanCompetitionClubPlayers === 'function') {
    syncAllEuropeanCompetitionClubPlayers();
  } else if (typeof getEuropeanCompetitionClubsWithPlayers === 'function') {
    const validEuroIds = new Set(euroList.map(p => p && p.id).filter(Boolean));
    for (const ec of getEuropeanCompetitionClubsWithPlayers()) {
      if (!ec || !Array.isArray(ec.players)) continue;
      ec.players = ec.players.filter(p => p && !p._isMatchPlaceholder && !p.isRetired && validEuroIds.has(p.id));
    }
  }
}

/**
 * 途中週に生成された他国クラブ選手へ、現在週までの自国リーグ出場数・成績を初期反映する
 */
function applyInitialEuropeanDomesticStats(p, curW) {
  if (!p || !curW || curW <= 0) return;
  if ((p.appearances || 0) > 0) return;
  const pos = p.primaryPosition || p.pos || 'CM';
  const pOvr = getPlayerOverallRating(p);
  const availFactor = typeof getInjuryAvailabilityFactor === 'function' ? getInjuryAvailabilityFactor(p) : 1.0;
  const euroCid = p.euroClubId || p.clubId;
  const euroDef = (typeof findEuropeanClubDefinitionById === 'function' && euroCid)
    ? findEuropeanClubDefinitionById(euroCid)
    : null;
  const clubRefOvr = (euroDef && typeof euroDef.basePower === 'number' && euroDef.basePower > 0)
    ? (euroDef.basePower + 1.5)
    : pOvr;
  const relOvr = clamp(pOvr - clubRefOvr, -10, 12);
  const basePlayProb = p.isStarter
    ? clamp(0.84 + relOvr * 0.014, 0.72, 0.94)
    : (relOvr >= 1 ? 0.64 : (relOvr >= -2 ? 0.50 : 0.34));
  const playProb = clamp(basePlayProb * availFactor, 0.22, 0.96);
  const effectiveW = Math.min(curW, 38);
  const estApps = Math.max(1, Math.min(42, effectiveW + 2, Math.round(effectiveW * playProb + ((p.isStarter || relOvr >= 3) && availFactor >= 0.85 ? randInt(0, 2) : 0))));
  const gRate = (pos === 'CF' || pos === 'ST') ? 0.42 : (['LW', 'RW', 'WG'].includes(pos) ? 0.28 : (pos === 'AM' ? 0.22 : (['LM', 'RM', 'SM'].includes(pos) ? 0.13 : (pos === 'CM' ? 0.10 : (pos === 'DM' ? 0.06 : (pos === 'GK' ? 0 : 0.055))))));
  const aRate = pos === 'GK' ? 0 : (pos === 'AM' ? 0.22 : (['LW', 'RW', 'WG', 'LM', 'RM', 'SM'].includes(pos) ? 0.18 : (pos === 'CM' ? 0.13 : 0.06)));
  const estGoals = pos === 'GK' ? 0 : Math.max(0, Math.round(estApps * gRate * (0.75 + Math.random() * 0.5)));
  const estAssists = pos === 'GK' ? 0 : Math.max(0, Math.round(estApps * aRate * (0.75 + Math.random() * 0.5)));
  const avgRt = clamp(6.6 + relOvr * 0.032 + clamp((pOvr - 68) * 0.012, -0.14, 0.30), 6.2, 7.9);
  p.appearances = (p.appearances || 0) + estApps;
  p.ratedAppearances = (p.ratedAppearances || 0) + estApps;
  p.goals = (p.goals || 0) + estGoals;
  p.assists = (p.assists || 0) + estAssists;
  p.totalRating = Number(((p.totalRating || 0) + estApps * avgRt).toFixed(2));
  if (!p.careerStats) p.careerStats = { appearances: 0, goals: 0, assists: 0 };
  p.careerStats.appearances = (p.careerStats.appearances || 0) + estApps;
  p.careerStats.goals = (p.careerStats.goals || 0) + estGoals;
  p.careerStats.assists = (p.careerStats.assists || 0) + estAssists;
}

/**
 * 欧州4大リーグ移籍リストおよび欧州コンペ出場他国クラブ選手の自国リーグ出場数を週次で自然進行させる
 */
function advanceEuropeanTransferListMatchweek() {
  if (typeof gameState === 'undefined') return;
  const processedIds = new Set();
  const curW = Math.max(1, gameState.currentWeek || 1);
  const maxSeasonApps = Math.min(44, Math.min(38, curW) + 4);
  const managedForeignClubIds = (typeof getForeignManagedClubIdSet === 'function')
    ? getForeignManagedClubIdSet()
    : null;

  const stepPlayerMatchweek = (p, fallbackClubId = null) => {
    if (!p || p.isRetired || !p.id || processedIds.has(p.id)) return;
    processedIds.add(p.id);
    // 方式A: foreignLeagues で試合スコアが同期されているクラブ所属選手は週次ランダム加算を行わない
    const pClubId = p.euroClubId || p.clubId || fallbackClubId;
    if (managedForeignClubIds && managedForeignClubIds.size > 0 && pClubId && managedForeignClubIds.has(pClubId)) {
      return;
    }
    if ((p.appearances || 0) >= maxSeasonApps) return;
    const ovr = getPlayerOverallRating(p);
    const availFactor = typeof getInjuryAvailabilityFactor === 'function' ? getInjuryAvailabilityFactor(p) : 1.0;
    const euroCid = p.euroClubId || p.clubId;
    const euroDefObj = (typeof findEuropeanClubDefinitionById === 'function' && euroCid) ? findEuropeanClubDefinitionById(euroCid) : null;
    const clubRefOvr = (euroDefObj && typeof euroDefObj.basePower === 'number' && euroDefObj.basePower > 0)
      ? (euroDefObj.basePower + 1.5)
      : ovr;
    const relOvr = clamp(ovr - clubRefOvr, -10, 12);
    const basePlayProb = p.isStarter
      ? clamp(0.84 + relOvr * 0.014, 0.72, 0.94)
      : (relOvr >= 1 ? 0.64 : (relOvr >= -2 ? 0.48 : 0.32));
    const playProb = clamp(basePlayProb * availFactor, 0.20, 0.96);
    if (Math.random() > playProb) return;

    const pos = p.primaryPosition || p.pos || 'CM';
    const gProb = (pos === 'CF' || pos === 'ST') ? 0.42 : (['LW', 'RW', 'WG'].includes(pos) ? 0.28 : (pos === 'AM' ? 0.22 : (['LM', 'RM', 'SM'].includes(pos) ? 0.13 : (pos === 'CM' ? 0.10 : (pos === 'DM' ? 0.06 : (pos === 'GK' ? 0 : 0.055))))));
    const aProb = pos === 'GK' ? 0 : (pos === 'AM' ? 0.22 : (['LW', 'RW', 'WG', 'LM', 'RM', 'SM'].includes(pos) ? 0.18 : (pos === 'CM' ? 0.12 : 0.05)));
    const g = (pos !== 'GK' && Math.random() < gProb) ? 1 : 0;
    const a = (pos !== 'GK' && Math.random() < aProb) ? 1 : 0;
    const rt = clamp(6.45 + relOvr * 0.032 + clamp((ovr - 68) * 0.012, -0.14, 0.30) + (g * 0.65) + (a * 0.4) + (Math.random() * 0.8 - 0.35), 5.8, 9.2);

    p.appearances = (p.appearances || 0) + 1;
    recordPlayerSeasonClubAppearance(p, euroCid);
    recordPlayerClubStintDelta(p, euroCid, (euroDefObj && euroDefObj.name) || '欧州クラブ', {
      appearances: 1,
      goals: g,
      assists: a,
      totalRating: rt,
      ratedAppearances: 1
    });
    p.ratedAppearances = (p.ratedAppearances || 0) + 1;
    p.goals = (p.goals || 0) + g;
    p.assists = (p.assists || 0) + a;
    p.totalRating = Number(((p.totalRating || 0) + rt).toFixed(2));
    if (!p.careerStats) p.careerStats = { appearances: 0, goals: 0, assists: 0 };
    p.careerStats.appearances = (p.careerStats.appearances || 0) + 1;
    p.careerStats.goals = (p.careerStats.goals || 0) + g;
    p.careerStats.assists = (p.careerStats.assists || 0) + a;
  };

  if (Array.isArray(gameState.euroTransferList)) {
    for (const p of gameState.euroTransferList) {
      stepPlayerMatchweek(p);
    }
  }
  if (typeof getEuropeanCompetitionClubsWithPlayers === 'function') {
    for (const c of getEuropeanCompetitionClubsWithPlayers()) {
      for (const p of (c.players || [])) {
        stepPlayerMatchweek(p, c.id);
      }
    }
  }
}

/**
 * 欧州コンペ（ECT / EPC / ECS）に現在参加しており選手データが存在する欧州クラブ一覧を重複排除して返す
 */
function getEuropeanCompetitionClubsWithPlayers() {
  const clubMap = new Map();
  if (typeof gameState === 'undefined' || !gameState.competitions) return [];
  for (const ek of ['championsCup', 'europaCup', 'conferenceCup']) {
    const comp = gameState.competitions[ek];
    if (!comp || !Array.isArray(comp.participants)) continue;
    for (const c of comp.participants) {
      const activeCC = typeof getActiveCountry === 'function' ? getActiveCountry() : 'ENG';
      if (!c || !c.id || c.isPlayer) continue;
      if (!c.country || c.country === activeCC) continue;
      if (!Array.isArray(c.players) || c.players.length === 0) continue;
      if (!clubMap.has(c.id)) {
        clubMap.set(c.id, c);
      }
    }
  }
  return Array.from(clubMap.values());
}

/**
 * 移籍交渉・オファー処理用：1部・2部・欧州コンペ所属クラブ・欧州主要クラブリスト・無所属市場から対象選手と所属元クラブを一元検索
 */
function findTransferTargetWithSeller(playerId) {
  if (!playerId) return null;

  const d1Clubs = Array.isArray(gameState.clubs) ? gameState.clubs : [];
  for (const c of d1Clubs) {
    const p = (c.players || []).find(x => x.id === playerId);
    if (p) {
      return { player: p, sellerClub: c, category: 'ENG_D1', isFreeAgent: false, isEuroListed: false };
    }
  }

  const d2Clubs = (gameState.competitions && gameState.competitions.championship && Array.isArray(gameState.competitions.championship.clubs))
    ? gameState.competitions.championship.clubs : [];
  for (const c of d2Clubs) {
    const p = (c.players || []).find(x => x.id === playerId);
    if (p) return { player: p, sellerClub: c, category: 'ENG_D2', isFreeAgent: false, isEuroListed: false };
  }
  const d3Clubs = (gameState.competitions && gameState.competitions.leagueOne && Array.isArray(gameState.competitions.leagueOne.clubs))
    ? gameState.competitions.leagueOne.clubs : [];
  for (const c of d3Clubs) {
    const p = (c.players || []).find(x => x.id === playerId);
    if (p) return { player: p, sellerClub: c, category: 'ENG_D3', isFreeAgent: false, isEuroListed: false };
  }
  const d4Clubs = (gameState.competitions && gameState.competitions.leagueTwo && Array.isArray(gameState.competitions.leagueTwo.clubs))
    ? gameState.competitions.leagueTwo.clubs : [];
  for (const c of d4Clubs) {
    const p = (c.players || []).find(x => x.id === playerId);
    if (p) return { player: p, sellerClub: c, category: 'ENG_D4', isFreeAgent: false, isEuroListed: false };
  }

  for (const c of getEuropeanCompetitionClubsWithPlayers()) {
    const p = (c.players || []).find(x => x && x.id === playerId);
    if (p) {
      return { player: p, sellerClub: c, category: 'EUROPE', isFreeAgent: false, isEuroListed: false };
    }
  }

  if (Array.isArray(gameState.euroTransferList)) {
    const euroP = gameState.euroTransferList.find(x => x && x.id === playerId);
    if (euroP) {
      const euroDef = (typeof findEuropeanClubDefinitionById === 'function')
        ? findEuropeanClubDefinitionById(euroP.euroClubId || euroP.clubId)
        : null;
      const virtualClub = euroDef
        ? { ...euroDef, shortCode: euroDef.shortName, isPlayer: false, isEuroVirtual: true }
        : { id: euroP.euroClubId || 'euro_club', name: '欧州クラブ', shortName: 'EUR', shortCode: 'EUR', primaryColor: '#1e3a8a', secondaryColor: '#f8fafc', isPlayer: false, isEuroVirtual: true };
      return { player: euroP, sellerClub: virtualClub, category: 'EUROPE', isFreeAgent: false, isEuroListed: true };
    }
  }

  if (Array.isArray(gameState.transferMarket)) {
    const mktP = gameState.transferMarket.find(x => x && x.id === playerId);
    if (mktP) {
      return {
        player: mktP,
        sellerClub: null,
        category: 'FREE_AGENT',
        isFreeAgent: Boolean(mktP.isFreeAgent || mktP.contractYears === 0),
        isEuroListed: false
      };
    }
  }

  return null;
}

/**
 * ユースアカデミー（下部組織）の昇格候補選手2名（16〜18歳）を生成
 */
function generateYouthAcademyCandidates() {
  const usedNames = new Set();
  for (const club of gameState.clubs) {
    for (const p of club.players) {
      usedNames.add(p.name);
      if (p.fullName) usedNames.add(p.fullName);
    }
    if (club.youthSquad) {
      for (const y of club.youthSquad) {
        usedNames.add(y.name);
        if (y.fullName) usedNames.add(y.fullName);
      }
    }
  }
  if (Array.isArray(gameState.transferMarket)) {
    gameState.transferMarket.forEach(p => {
      usedNames.add(p.name);
      if (p.fullName) usedNames.add(p.fullName);
    });
  }

  const trainingLv = (gameState.facilities && gameState.facilities.training) ? gameState.facilities.training : 1;
  const scoutingLv = (gameState.facilities && gameState.facilities.scouting) ? gameState.facilities.scouting : 1;
  const facilityBonus = Math.floor(((trainingLv - 1) + (scoutingLv - 1)) * 0.4);
  const pDiv = typeof getPlayerDivision === 'function' ? getPlayerDivision() : 'd1';
  const youthRangeByDiv = {
    d4: { min: 46, max: 53, capMin: 45, capMax: 61, salary: 150, wageMin: 3 },
    d3: { min: 51, max: 58, capMin: 50, capMax: 65, salary: 280, wageMin: 5 },
    d2: { min: 56, max: 63, capMin: 55, capMax: 69, salary: 500, wageMin: 8 },
    d1: { min: 60, max: 68, capMin: 59, capMax: 73, salary: 800, wageMin: 10 }
  };
  const yCfg = youthRangeByDiv[pDiv] || youthRangeByDiv.d1;

  const youthCurves = ['early', 'late', 'early', 'fragile'];
  const usedYouthNums = new Set([41, 42, 45, 47]);
  const prospects = [];

  for (let i = 0; i < 2; i++) {
    const pos = ALL_POSITIONS[randInt(0, ALL_POSITIONS.length - 1)];
    const curve = youthCurves[randInt(0, youthCurves.length - 1)];
    const basePower = clamp(randInt(yCfg.min, yCfg.max) + facilityBonus, yCfg.capMin, yCfg.capMax);
    const prospect = createPlayer(pos, basePower, false, usedNames, [16, 18], curve);
    prospect.isYouth = true;
    prospect.isYouthGraduate = true;
    prospect.isHomegrown = true;
    prospect.promotedFromYouth = false;
    prospect.seasonHistory = [];
    prospect.careerStats = { appearances: 0, goals: 0, assists: 0 };
    prospect.salary = yCfg.salary;
    prospect.wage = Math.max(yCfg.wageMin, Math.round(prospect.salary / 52));
    prospect.contractYears = 4;
    prospect.transferFee = 0;
    prospect.squadNumber = pickAvailableSquadNumber(pos, usedYouthNums);
    prospects.push(prospect);
  }

  gameState.youthCandidates = prospects;
}

// ==========================================================================
// 5. フォーメーションスロット配置・スカッド検証・おまかせ最適編成アルゴリズム
// ==========================================================================

/**
 * クラブの現在選択されているフォーメーション定義を取得
 */
function getClubFormationDef(club) {
  const fKey = (club && club.formation && FORMATIONS[club.formation]) ? club.formation : '4-3-3';
  return FORMATIONS[fKey];
}

/**
 * スタメン11名をクラブの現在フォーメーションの11スロット（0〜10）に割り当てる
 * forceReassign = true の場合（フォーメーション変更時など）、メイン適性 ➔ サブ適性 ➔ 同系統ロール ➔ 空き枠の順で最適再配置する
 */
function assignStartersToFormationSlots(club, forceReassign = false) {
  const formationDef = getClubFormationDef(club);
  const slots = formationDef.slots;
  const starters = club.players.filter(p => p.isStarter && !p.isRetired);

  club.players.forEach(p => {
    if (!p.isStarter) {
      p.slotIndex = null;
      p.assignedPos = null;
    }
  });

  const claimedSlotIndices = new Set();
  const remainingStarters = [];

  if (!forceReassign) {
    for (const s of starters) {
      if (
        Number.isInteger(s.slotIndex) &&
        s.slotIndex >= 0 &&
        s.slotIndex < slots.length &&
        !claimedSlotIndices.has(s.slotIndex)
      ) {
        claimedSlotIndices.add(s.slotIndex);
        s.assignedPos = slots[s.slotIndex].pos;
      } else {
        remainingStarters.push(s);
      }
    }
  } else {
    remainingStarters.push(...starters);
  }

  if (remainingStarters.length === 0) return;

  const unassignedPlayers = [...remainingStarters];

  // 第1パス：メイン適性（MAIN 100%）と一致するスロットへ優先配置
  for (const sl of slots) {
    if (claimedSlotIndices.has(sl.slotIndex)) continue;
    const matchIdx = unassignedPlayers.findIndex(p => getPositionFitInfo(p, sl.pos).type === 'main');
    if (matchIdx !== -1) {
      const p = unassignedPlayers.splice(matchIdx, 1)[0];
      p.slotIndex = sl.slotIndex;
      p.assignedPos = sl.pos;
      claimedSlotIndices.add(sl.slotIndex);
    }
  }

  // 第2パス：サブ適性（SUB-POS 92%）に含まれるスロットへ優先配置
  for (const sl of slots) {
    if (claimedSlotIndices.has(sl.slotIndex)) continue;
    const subIdx = unassignedPlayers.findIndex(p => getPositionFitInfo(p, sl.pos).type === 'sub');
    if (subIdx !== -1) {
      const p = unassignedPlayers.splice(subIdx, 1)[0];
      p.slotIndex = sl.slotIndex;
      p.assignedPos = sl.pos;
      claimedSlotIndices.add(sl.slotIndex);
    }
  }

  // 第3パス：同系統ロール（GK/DF/MF/FW）が一致するスロットへ配置
  for (const sl of slots) {
    if (claimedSlotIndices.has(sl.slotIndex)) continue;
    const targetGroup = POS_ROLE_GROUP[sl.pos];
    const groupIdx = unassignedPlayers.findIndex(p => POS_ROLE_GROUP[p.primaryPosition || p.pos] === targetGroup);
    if (groupIdx !== -1) {
      const p = unassignedPlayers.splice(groupIdx, 1)[0];
      p.slotIndex = sl.slotIndex;
      p.assignedPos = sl.pos;
      claimedSlotIndices.add(sl.slotIndex);
    }
  }

  // 第4パス：残りの選手を空いているスロットへ順に配置
  const finalOpenSlots = slots.filter(sl => !claimedSlotIndices.has(sl.slotIndex));
  for (let i = 0; i < unassignedPlayers.length; i++) {
    const p = unassignedPlayers[i];
    const sl = finalOpenSlots[i] || slots[0];
    p.slotIndex = sl.slotIndex;
    p.assignedPos = sl.pos;
  }
}

/**
 * クラブの総人数（最低11名）とスタメン11枠（フォーメーション11スロット）を検証・補完する
 */
function ensureValidSquadAndStarters(club, noticeLogs = null, options = null) {
  if (!club.formation || !FORMATIONS[club.formation]) {
    club.formation = '4-3-3';
  }
  const formationDef = getClubFormationDef(club);
  const usedNames = new Set(club.players.map(p => p.name));

  // レンタル放出中（isLoanOut）の選手はスタメン・控えから確実に外す
  club.players.forEach(p => {
    if (p.loanStatus && p.loanStatus.isLoanOut) {
      p.isStarter = false;
      p.isBench = false;
      p.assignedPos = null;
      p.slotIndex = null;
    }
  });

  const isActiveSquadMember = (p) => !p.isRetired && (!p.loanStatus || !p.loanStatus.isLoanOut);

  // GKが最低1名いることを保証（レンタル放出中を除く）
  const gkPlayers = club.players.filter(p => p.pos === 'GK' && isActiveSquadMember(p));
  if (gkPlayers.length === 0) {
    const youthGk = createPlayer('GK', 54, true, usedNames, [18, 19]);
    youthGk.wage = 15;
    youthGk.salary = 15 * 52;
    youthGk.contractYears = 3;
    club.players.push(youthGk);
    if (noticeLogs && club.isPlayer) {
      noticeLogs.push(`【ユース緊急昇格】GK ${youthGk.name} (${youthGk.age || 18}歳) がトップチームに昇格しました`);
    }
  }

  // 出場可能人数が11名未満になった場合は不足ポジションのユース選手を昇格
  while (club.players.filter(isActiveSquadMember).length < 11) {
    const missingPos = ALL_POSITIONS.find(pos => {
      const count = club.players.filter(p => p.pos === pos && isActiveSquadMember(p)).length;
      return count < (REQUIRED_STARTERS[pos] || 1);
    }) || 'CM';
    const youth = createPlayer(missingPos, 54, false, usedNames, [18, 19]);
    youth.salary = 800;
    youth.wage = Math.max(10, Math.round(youth.salary / 52));
    youth.contractYears = 3;
    club.players.push(youth);
    if (noticeLogs && club.isPlayer) {
      noticeLogs.push(`【ユース昇格】${missingPos} ${youth.name} (${youth.age}歳) がトップチームに昇格しました`);
    }
  }

  ensureClubSquadNumbers(club);

  const isSquadPlayerInjured = (p) => Boolean(p && ((p.injuryDays || 0) > 0 || (p.injuryWeeks || 0) > 0));
  const isDelegatedMode = typeof gameState !== 'undefined' && Boolean(gameState && gameState.managerDelegationEnabled);
  const isSkippingMode = typeof isFastForwardingSeason !== 'undefined' && Boolean(isFastForwardingSeason);
  const forceAutoReplaceInjured = Boolean(options && options.autoReplaceInjured);
  const shouldAutoDemoteInjured = !club.isPlayer || isDelegatedMode || isSkippingMode || forceAutoReplaceInjured;
  let starters = club.players.filter(p => p.isStarter && isActiveSquadMember(p));
  let bench = club.players.filter(p => !p.isStarter && isActiveSquadMember(p));

  // CPU・監督一任・スキップ進行時は負傷中のスタメンを健康な控え・ベンチ外と自動で入れ替える
  // 自クラブの手動編成時は自動降格させず、作戦ボード表示・試合前警告・自動入替ボタンを機能させる
  const healthyNonStartersCount = bench.filter(p => !isSquadPlayerInjured(p)).length;
  const injuredStarters = starters.filter(p => isSquadPlayerInjured(p));
  if (shouldAutoDemoteInjured && injuredStarters.length > 0 && healthyNonStartersCount > 0) {
    let replaceable = healthyNonStartersCount;
    injuredStarters.forEach(p => {
      if (replaceable <= 0) return;
      p.isStarter = false;
      p.isBench = false;
      p.assignedPos = null;
      p.slotIndex = null;
      replaceable -= 1;
    });
    starters = club.players.filter(p => p.isStarter && isActiveSquadMember(p));
    bench = club.players.filter(p => !p.isStarter && isActiveSquadMember(p));
  }

  // スタメンが11名より少ない場合はベンチから補充（健康な選手を最優先）
  while (starters.length < 11 && bench.length > 0) {
    const filledCounts = {};
    starters.forEach(s => {
      const slot = s.assignedPos || s.pos;
      filledCounts[slot] = (filledCounts[slot] || 0) + 1;
    });

    const neededSlot = formationDef.slots.find(sl => {
      const reqCount = formationDef.slots.filter(x => x.pos === sl.pos).length;
      return (filledCounts[sl.pos] || 0) < reqCount;
    });
    const neededPos = neededSlot ? neededSlot.pos : 'CM';

    const isGkNeeded = neededPos === 'GK';
    bench.sort((a, b) => {
      const aIsGk = (a.primaryPosition || a.pos) === 'GK' ? 1 : 0;
      const bIsGk = (b.primaryPosition || b.pos) === 'GK' ? 1 : 0;
      if (aIsGk !== bIsGk) return isGkNeeded ? (bIsGk - aIsGk) : (aIsGk - bIsGk);
      const aInj = isSquadPlayerInjured(a) ? 1 : 0;
      const bInj = isSquadPlayerInjured(b) ? 1 : 0;
      if (aInj !== bInj) return aInj - bInj;
      const aFit = getPositionFitInfo(a, neededPos).factor;
      const bFit = getPositionFitInfo(b, neededPos).factor;
      if (aFit !== bFit) return bFit - aFit;
      return getEffectivePlayerRatingForSlot(b, neededPos) - getEffectivePlayerRatingForSlot(a, neededPos);
    });

    const promoted = bench.shift();
    promoted.isStarter = true;
    promoted.assignedPos = neededPos;
    starters.push(promoted);
  }

  // スタメンが11名より多い場合は11名に絞る
  if (starters.length > 11) {
    starters.slice(11).forEach(p => {
      p.isStarter = false;
      p.assignedPos = null;
      p.slotIndex = null;
    });
    starters = starters.slice(0, 11);
  }

  // 控え（ベンチ最大benchLimit名）とベンチ外（リザーブ）の厳格な選抜・振り分け（レンタル放出中は除外）
  const benchLimit = typeof getEffectiveBenchLimit === 'function' ? getEffectiveBenchLimit(club) : 9;
  const nonStarters = club.players.filter(p => !p.isStarter && isActiveSquadMember(p));
  let currentBench = nonStarters.filter(p => p.isBench === true);
  let currentReserves = nonStarters.filter(p => p.isBench !== true);

  const isBenchInjured = (p) => ((p.injuryDays || 0) > 0 || (p.injuryWeeks || 0) > 0);
  const sortByHealthAndOvr = (a, b) => {
    const injA = isBenchInjured(a) ? 1 : 0;
    const injB = isBenchInjured(b) ? 1 : 0;
    if (injA !== injB) return injA - injB;
    return getPlayerOverallRating(b) - getPlayerOverallRating(a);
  };

  // 負傷選手は控え枠から外してベンチ外（リザーブ）へ隔離する（自クラブ手動編成時は保持）
  if (shouldAutoDemoteInjured) {
    const injuredInBench = currentBench.filter(p => isBenchInjured(p));
    if (injuredInBench.length > 0) {
      currentBench = currentBench.filter(p => !isBenchInjured(p));
      currentReserves.push(...injuredInBench);
    }
  }

  const healthyReserves = currentReserves.filter(p => !isBenchInjured(p));
  const injuredReserves = currentReserves.filter(p => isBenchInjured(p));
  if (currentBench.length < benchLimit && healthyReserves.length > 0) {
    healthyReserves.sort(sortByHealthAndOvr);
    const hasHealthyGk = currentBench.some(p => (p.primaryPosition || p.pos) === 'GK' && !isBenchInjured(p));
    if (!hasHealthyGk) {
      const gkIdx = healthyReserves.findIndex(p => (p.primaryPosition || p.pos) === 'GK');
      if (gkIdx !== -1) {
        currentBench.push(healthyReserves.splice(gkIdx, 1)[0]);
      }
    }
    while (currentBench.length < benchLimit && healthyReserves.length > 0) {
      currentBench.push(healthyReserves.shift());
    }
    currentReserves = [...healthyReserves, ...injuredReserves];
  } else if (currentBench.length > benchLimit) {
    // 上限を超えている場合は健康なGK1名＋OVR上位の健康な選手のみベンチとし、溢れた選手はリザーブへ
    currentBench.sort(sortByHealthAndOvr);
    const bestGkIdx = currentBench.findIndex(p => (p.primaryPosition || p.pos) === 'GK' && !isBenchInjured(p));
    let keptBench = [];
    if (bestGkIdx !== -1) {
      keptBench.push(currentBench.splice(bestGkIdx, 1)[0]);
    }
    keptBench.push(...currentBench.slice(0, Math.max(0, benchLimit - keptBench.length)));
    const overflow = currentBench.slice(Math.max(0, benchLimit - (bestGkIdx !== -1 ? 1 : 0)));
    currentBench = keptBench;
    currentReserves.push(...overflow);
  }

  currentBench.forEach(p => { p.isBench = true; });
  currentReserves.forEach(p => { p.isBench = false; });

  assignStartersToFormationSlots(club, false);
  if (typeof autoAssignClubRoles === 'function') {
    autoAssignClubRoles(club);
  }
}

/**
 * ユース昇格選手のキャリア経歴・スタッツ基準値を初期化（前年以前の架空トップ実績を付与しない）
 */
function initPromotedYouthCareerFields(player, clubName, seasonOffset = null) {
  if (!player) return player;
  const baseSeason = (typeof gameState !== 'undefined' && gameState.season) ? gameState.season : 1;
  const resolvedOffset = (typeof seasonOffset === 'number')
    ? seasonOffset
    : ((typeof gameState !== 'undefined' && gameState.isSeasonOver) ? 1 : 0);
  const promoSeason = Math.max(1, baseSeason + resolvedOffset);
  player.isYouth = false;
  player.isYouthGraduate = true;
  player.isHomegrown = true;
  player.promotedFromYouth = true;
  player.youthPromotedSeason = promoSeason;
  player.youthPromotedYear = 2025 + promoSeason;
  player.youthPromotedAge = player.age || 18;
  if (clubName) {
    player.lastClubName = clubName;
    player.youthOriginClubName = clubName;
  }
  player.seasonHistory = [];
  player.valueHistory = null;
  player.appearances = 0;
  player.ratedAppearances = 0;
  player.goals = 0;
  player.assists = 0;
  player.totalRating = 0;
  player.careerStats = { appearances: 0, goals: 0, assists: 0 };
  return player;
}

const CPU_MIN_ACTIVE_SQUAD_SIZE = 16;
const CPU_MIN_ACTIVE_GK_COUNT = 2;

function getClubActiveSquadPlayers(club) {
  if (!club) return [];
  const base = Array.isArray(club.players) ? club.players : [];
  const activeCC = typeof getActiveCountry === 'function' ? getActiveCountry() : 'ENG';
  const isForeign = !club.isPlayer && Boolean(club.country) && club.country !== activeCC;
  let merged = base;
  if (isForeign && typeof gameState !== 'undefined' && gameState && Array.isArray(gameState.euroTransferList)) {
    const seenIds = new Set();
    merged = [];
    for (const p of base) {
      if (p && p.id && !seenIds.has(p.id)) {
        seenIds.add(p.id);
        merged.push(p);
      }
    }
    for (const p of gameState.euroTransferList) {
      if (p && p.id && (p.euroClubId === club.id || p.clubId === club.id) && !seenIds.has(p.id)) {
        seenIds.add(p.id);
        merged.push(p);
      }
    }
  }
  return merged.filter(p => p && !p.isRetired && !(p.loanStatus && p.loanStatus.isLoanOut));
}

/**
 * CPUクラブの実働選手数・GK最低枠を自前アカデミー昇格で下限以上に維持する
 */
function replenishCpuSquadToMinimum(club, minActive = CPU_MIN_ACTIVE_SQUAD_SIZE, minGks = CPU_MIN_ACTIVE_GK_COUNT, usedNames = null) {
  if (!club || club.isPlayer || !Array.isArray(club.players)) return 0;
  const maxSquad = typeof MAX_SQUAD_SIZE === 'number' ? MAX_SQUAD_SIZE : 50;
  const nameSet = (usedNames instanceof Set) ? usedNames : new Set();
  if (nameSet.size === 0) {
    club.players.forEach(p => { if (p && p.name) nameSet.add(p.name); });
  }

  const clubDiv = typeof getClubDivision === 'function' ? getClubDivision(club) : (club.division || 'd1');
  const baseTierOvr = clubDiv === 'd4'
    ? clamp(Math.round((club.basePower || 53) - 10), 40, 51)
    : (clubDiv === 'd3'
      ? clamp(Math.round((club.basePower || 61) - 10), 47, 58)
      : (clubDiv === 'd2'
        ? clamp(Math.round((club.basePower || 60) - 2), 54, 65)
        : clamp(Math.round((club.basePower || 70) - 4), 60, 74)));
  const minGradOvr = clubDiv === 'd4' ? 39 : (clubDiv === 'd3' ? 46 : (clubDiv === 'd2' ? 53 : 58));
  const maxGradOvr = clubDiv === 'd4' ? 56 : (clubDiv === 'd3' ? 62 : (clubDiv === 'd2' ? 68 : 77));

  const dfPositions = ['CB', 'LB', 'RB'];
  const mfPositions = ['DM', 'CM', 'LM', 'RM', 'AM'];
  const fwPositions = ['LW', 'RW', 'CF'];
  const fallbackPositions = ['CB', 'CM', 'CF', 'LB', 'RB', 'DM', 'LW', 'RW', 'AM'];
  const homeRatioByDiv = { d1: 0.48, d2: 0.75, d3: 0.82, d4: 0.88 };
  const activeHomeNat = typeof getActiveHomeNationality === 'function' ? getActiveHomeNationality() : 'England';
  const pickLeastPopulatedPos = (actList, candidates) => {
    let bestPos = candidates[0];
    let minCnt = Infinity;
    for (const cPos of candidates) {
      const cnt = actList.filter(p => p && p.pos === cPos).length;
      if (cnt < minCnt) {
        minCnt = cnt;
        bestPos = cPos;
      }
    }
    return bestPos;
  };

  const createGraduate = (pos, ageRange = [17, 20]) => {
    const targetOvr = clamp(baseTierOvr + randInt(-4, 4), minGradOvr, maxGradOvr);
    const forcedNat = typeof pickWeightedNationality === 'function'
      ? pickWeightedNationality(homeRatioByDiv[clubDiv] || 0.55, activeHomeNat)
      : null;
    const p = createPlayer(pos, targetOvr + 2, false, nameSet, ageRange, null, forcedNat);
    p.clubId = club.id;
    p.isFreeAgent = false;
    p.contractYears = randInt(3, 5);
    p.wage = calculatePlayerWage(p, clubDiv);
    p.salary = p.wage * 52;
    p.isStarter = false;
    p.isBench = false;
    initPromotedYouthCareerFields(p, club.name, 1);
    if (typeof ensurePlayerHistoryAndCareer === 'function') {
      ensurePlayerHistoryAndCareer(p, club.name);
    }
    club.players.push(p);
    return p;
  };

  let added = 0;
  let guard = 0;
  while (getClubActiveSquadPlayers(club).filter(p => p.pos === 'GK').length < minGks && club.players.length < maxSquad && guard < 4) {
    guard++;
    createGraduate('GK', [18, 20]);
    added++;
  }

  const targetDf = minActive >= 22 ? 7 : 5;
  const targetMf = minActive >= 22 ? 7 : 5;
  const targetFw = minActive >= 22 ? 5 : 3;
  guard = 0;
  while (getClubActiveSquadPlayers(club).length < minActive && club.players.length < maxSquad && guard < 20) {
    guard++;
    const act = getClubActiveSquadPlayers(club);
    const dfCount = act.filter(p => dfPositions.includes(p.pos)).length;
    const mfCount = act.filter(p => mfPositions.includes(p.pos)).length;
    const fwCount = act.filter(p => fwPositions.includes(p.pos)).length;
    let nextPos;
    if (dfCount < targetDf) nextPos = pickLeastPopulatedPos(act, dfPositions);
    else if (mfCount < targetMf) nextPos = pickLeastPopulatedPos(act, mfPositions);
    else if (fwCount < targetFw) nextPos = pickLeastPopulatedPos(act, fwPositions);
    else nextPos = pickLeastPopulatedPos(act, fallbackPositions);
    createGraduate(nextPos, [17, 20]);
    added++;
  }

  if (added > 0 && typeof ensureClubSquadNumbers === 'function') {
    ensureClubSquadNumbers(club);
  }
  return added;
}

/**
 * オフシーズンにCPUクラブのスカッド人数・GK最低枠・U-21世代交代を自前アカデミー昇格で維持する
 */
function replenishCpuSquadOffseason(club, usedNames = null) {
  if (!club || club.isPlayer || !Array.isArray(club.players)) return 0;
  const maxSquad = typeof MAX_SQUAD_SIZE === 'number' ? MAX_SQUAD_SIZE : 50;
  const nameSet = (usedNames instanceof Set) ? usedNames : new Set();
  if (nameSet.size === 0) {
    club.players.forEach(p => { if (p && p.name) nameSet.add(p.name); });
  }

  let added = replenishCpuSquadToMinimum(club, 23, CPU_MIN_ACTIVE_GK_COUNT, nameSet);

  const clubDiv = typeof getClubDivision === 'function' ? getClubDivision(club) : (club.division || 'd1');
  const baseTierOvr = clubDiv === 'd4'
    ? clamp(Math.round((club.basePower || 53) - 10), 40, 51)
    : (clubDiv === 'd3'
      ? clamp(Math.round((club.basePower || 61) - 10), 47, 58)
      : (clubDiv === 'd2'
        ? clamp(Math.round((club.basePower || 60) - 2), 54, 65)
        : clamp(Math.round((club.basePower || 70) - 4), 60, 74)));
  const minGradOvr = clubDiv === 'd4' ? 39 : (clubDiv === 'd3' ? 46 : (clubDiv === 'd2' ? 53 : 58));
  const maxGradOvr = clubDiv === 'd4' ? 56 : (clubDiv === 'd3' ? 62 : (clubDiv === 'd2' ? 68 : 77));
  const fallbackPositions = ['CB', 'CM', 'CF', 'LB', 'RB', 'DM', 'LW', 'RW', 'AM'];

  // 長期高齢化防止：各CPUクラブにU-21世代が最低3名在籍するよう毎年若手枠を補充
  const homeRatioByDivOff = { d1: 0.48, d2: 0.75, d3: 0.82, d4: 0.88 };
  const activeHomeNatOff = typeof getActiveHomeNationality === 'function' ? getActiveHomeNationality() : 'England';
  let guard = 0;
  while (getClubActiveSquadPlayers(club).filter(p => (p.age || 25) <= 21).length < 3 && club.players.length < 27 && guard < 2) {
    guard++;
    const act = getClubActiveSquadPlayers(club);
    const pos = fallbackPositions[(act.length + guard) % fallbackPositions.length];
    const targetOvr = clamp(baseTierOvr + randInt(-4, 4), minGradOvr, maxGradOvr);
    const forcedNatOff = typeof pickWeightedNationality === 'function'
      ? pickWeightedNationality(homeRatioByDivOff[clubDiv] || 0.55, activeHomeNatOff)
      : null;
    const p = createPlayer(pos, targetOvr + 2, false, nameSet, [17, 19], null, forcedNatOff);
    p.clubId = club.id;
    p.isFreeAgent = false;
    p.contractYears = randInt(3, 5);
    p.wage = calculatePlayerWage(p, clubDiv);
    p.salary = p.wage * 52;
    p.isStarter = false;
    p.isBench = false;
    initPromotedYouthCareerFields(p, club.name, 1);
    if (typeof ensurePlayerHistoryAndCareer === 'function') {
      ensurePlayerHistoryAndCareer(p, club.name);
    }
    club.players.push(p);
    added++;
  }

  if (added > 0 && typeof ensureClubSquadNumbers === 'function') {
    ensureClubSquadNumbers(club);
  }
  return added;
}

/**
 * スタメン・控え最適編成時に代表招集中（onIntlDuty）の選手を除外すべきか判定する
 * 公式戦のない夏大会・代表ウィーク期間は除外せず、公式戦と並行する冬大会等のみ除外する
 */
function shouldExcludeIntlDutyForLineup(options = {}) {
  if (options && options.ignoreIntlDuty) return false;
  const curDay = typeof getCurrentCalendarDay === 'function' ? getCurrentCalendarDay() : null;
  if (curDay && !curDay.isMatchDay && !curDay.isCupMatchDay && (curDay.summerTournamentBlocked || curDay.isIntlBreak)) {
    return false;
  }
  return true;
}

/**
 * 中3日以内（前回試合から4日以内、または次回試合まで3日以内）の過密日程かを判定する
 */
function calculateTeamRating(club) {
  if (!club) return 70;
  const plist = Array.isArray(club.players) ? club.players.filter(p => p && !p.isRetired && !(p.loanStatus && p.loanStatus.isLoanOut)) : [];
  if (plist.length === 0) return Math.round(Number(club.ovr || club.basePower || 70));
  const starters = plist.filter(p => p.isStarter);
  const pool = starters.length >= 11
    ? starters.slice(0, 11)
    : [...plist].sort((a, b) => getPlayerOverallRating(b) - getPlayerOverallRating(a)).slice(0, 11);
  return Math.round(pool.reduce((s, p) => s + getPlayerOverallRating(p), 0) / Math.max(1, pool.length));
}

function isScheduleCongestedForTurnover(club = null, options = {}) {
  if (options && typeof options.isCongested === 'boolean') return options.isCongested;
  if (typeof gameState === 'undefined' || !gameState || !Array.isArray(gameState.calendar) || gameState.currentDayIndex == null) return false;
  const curIdx = gameState.currentDayIndex;
  const cal = gameState.calendar;
  const isPlayer = Boolean(club && club.isPlayer);
  for (let i = Math.max(0, curIdx - 4); i <= Math.min(cal.length - 1, curIdx + 3); i++) {
    if (i === curIdx) continue;
    const d = cal[i];
    if (!d) continue;
    if (d.isMatchDay) return true;
    if (d.isCupMatchDay) {
      if (isPlayer) {
        const hasPlayerMatch = typeof getCalendarDayPlayerMatch === 'function' ? Boolean(getCalendarDayPlayerMatch(d)) : true;
        if (hasPlayerMatch) return true;
      } else {
        return true;
      }
    }
  }
  return false;
}

/**
 * 大会種別・ラウンド・CPU/自チーム区分からターンオーバー強度（L0〜L3）とカップGK枠を解決する
 */
function resolveTurnoverProfile(compCategory = 'league', options = {}) {
  const isCpu = Boolean(options && options.isCpuTurnover);
  const rk = String((options && options.roundKey) || '').toUpperCase();
  const clubDiv = String((options && options.clubDivision) || 'd1').toLowerCase();
  const isCongested = Boolean(options && options.isCongested);
  const ovrAdvantage = (options && typeof options.ovrAdvantage === 'number') ? options.ovrAdvantage : 0;

  if (options && typeof options.turnoverLevelOverride === 'number') {
    const forcedLevel = clamp(Math.round(options.turnoverLevelOverride), 0, 3);
    const forcedCupGk = typeof options.allowCupGkOverride === 'boolean'
      ? options.allowCupGkOverride
      : (forcedLevel >= 2);
    return { level: forcedLevel, allowCupGk: forcedCupGk, isCongested };
  }

  const isFinalOrSf = (rk === 'SF' || rk === 'FINAL');
  const isQf = (rk === 'QF');
  const isEuroLate = (rk === 'QF' || rk === 'SF' || rk === 'FINAL');
  const isEuroPoR16 = (rk === 'PO' || rk === 'R16');

  let level = 0;
  let allowCupGk = false;
  if (compCategory === 'preseasonCup') {
    level = 2; allowCupGk = true;
  } else if (compCategory === 'championsCup') {
    level = 0;
  } else if (compCategory === 'europaCup') {
    level = (!isEuroLate && !isEuroPoR16) ? 1 : 0;
  } else if (compCategory === 'conferenceCup') {
    if (isEuroLate) level = 0;
    else if (isEuroPoR16) level = 1;
    else { level = isCpu ? 2 : 1; allowCupGk = isCpu; }
  } else if (compCategory === 'leagueCup') {
    if (isFinalOrSf) level = 0;
    else if (isQf) { level = isCpu ? 2 : 1; allowCupGk = isCpu; }
    else { level = isCpu ? 3 : 2; allowCupGk = true; }
  } else if (compCategory === 'leagueTrophy') {
    if (isFinalOrSf) level = isCpu ? 1 : 0;
    else { level = isCpu ? 3 : 2; allowCupGk = true; }
  } else if (compCategory === 'nationalCup' || compCategory === 'faCup' || compCategory === 'domesticCup') {
    if (isFinalOrSf) level = 0;
    else if (isQf) level = 1;
    else { level = isCpu ? (clubDiv === 'd1' ? 3 : 2) : 2; allowCupGk = true; }
  }

  // 過密日程時（前4日〜後3日）および明確な格下戦では重要ノックアウト以外で1段階ローテーション強度を引き上げ
  const isHighStakesMatch = isFinalOrSf || (compCategory === 'championsCup' && isEuroLate);
  if (!isHighStakesMatch) {
    if (isCongested && level < 2) {
      level = Math.min(2, level + 1);
    }
    if ((ovrAdvantage >= 10 || (ovrAdvantage >= 7 && isCongested)) && level < 2) {
      level = Math.min(2, level + 1);
    }
  }
  return { level, allowCupGk, isCongested };
}

/**
 * 左右CBスロットと選手の利き足の一致度を評価する（左CBに左利き・右CBに右利きを優先配置）
 */
function getCbFootCompatibilityBonus(player, slotOrLabel, slotX = null) {
  if (!player) return 0;
  let slotPos = null;
  let label = '';
  let x = slotX;
  if (slotOrLabel && typeof slotOrLabel === 'object') {
    slotPos = slotOrLabel.pos || null;
    label = String(slotOrLabel.label || '').toUpperCase();
    if (typeof slotOrLabel.x === 'number') x = slotOrLabel.x;
  } else if (typeof slotOrLabel === 'string') {
    label = slotOrLabel.toUpperCase();
    if (label === 'LCB' || label === 'RCB' || label === 'CB') slotPos = 'CB';
  }
  if (slotPos && slotPos !== 'CB') return 0;
  const isLeftCb = label === 'LCB' || (typeof x === 'number' && x < 45);
  const isRightCb = label === 'RCB' || (typeof x === 'number' && x > 55);
  if (!isLeftCb && !isRightCb) return 0;

  const foot = String(player.preferredFoot || 'Right');
  if (foot === 'Both') return 1.0;
  if (isLeftCb) return foot === 'Left' ? 3.0 : -3.0;
  return foot === 'Right' ? 3.0 : -3.0;
}

/**
 * スロットと選手の最適マッチング用スコア計算
 */
function calculateSlotPlayerScore(player, slotPos, compCategory = 'league', options = {}) {
  ensurePlayerProficiencies(player);
  const discCat = typeof resolveDisciplineCategory === 'function' ? resolveDisciplineCategory(compCategory) : compCategory;
  let score = 0;

  // 1. 負傷・出場停止・代表招集・レンタル放出除外ペナルティ
  const isInjured = (player.injuryWeeks > 0) || (player.injuryDays > 0);
  if (isInjured) {
    score -= 2000;
  }
  if (typeof isPlayerSuspendedForComp === 'function' && isPlayerSuspendedForComp(player, discCat)) {
    score -= 8000;
  }
  if (player.onIntlDuty && shouldExcludeIntlDutyForLineup(options)) {
    score -= 8000;
  }
  if (player.loanStatus && player.loanStatus.isLoanOut) {
    score -= 20000;
  }

  // 2. GKとフィールドプレイヤーの明確な分離
  const isGkPlayer = player.pos === 'GK' || (Array.isArray(player.mainPositions) && player.mainPositions.includes('GK'));
  const isGkSlot = slotPos === 'GK';

  if (isGkSlot) {
    if (isGkPlayer) {
      score += 1000;
    } else {
      score -= 9500; // GK適性のない選手をGKに置かない
    }
  } else {
    if (isGkPlayer) {
      score -= 9500; // GKをフィールドに置かない（出場停止/代表招集ペナルティより優先）
    }
  }

  // 3. 適性タイプ（main / sub / adjacent / none）と実効OVR（疲労・出場数補正に負けて不適性起用されない重み付け）
  const fitInfo = getPositionFitInfo(player, slotPos);
  const effOvr = getEffectivePlayerRatingForSlot(player, slotPos);
  score += effOvr;

  if (fitInfo.type === 'main') {
    score += 18;  // 本職適性を明確に最優先
  } else if (fitInfo.type === 'sub') {
    score += 6;   // サブ適性（factor: 0.92）
  } else if (fitInfo.type === 'semi' || fitInfo.type === 'adjacent') {
    score -= 22;  // 同系列未習得は本職・サブ控え不在時のみ
  } else {
    score -= 90;  // 完全不適性は緊急穴埋め時以外起用しない
  }

  if (slotPos === 'CB' && options && options.slot) {
    score += getCbFootCompatibilityBonus(player, options.slot);
  }

  const isEuroComp = (compCategory === 'championsCup' || compCategory === 'europaCup' || compCategory === 'conferenceCup');
  const isCpu = Boolean(options && options.isCpuTurnover);
  const profile = resolveTurnoverProfile(compCategory, options);
  const fatigueMult = profile.isCongested ? 1.25 : 1.0;

  // 4. 蓄積疲労度を考慮したローテーション補正（過密日程時は疲労ペナルティ1.25倍）＆ 基礎スタミナ微調整
  const ftg = typeof player.fatigue === 'number' ? player.fatigue : 0;
  let ftgPenalty = 0;
  let freshBonus = 0;
  if (profile.level === 3) {
    if (ftg >= 65) ftgPenalty = 24;
    else if (ftg >= 45) ftgPenalty = 14;
    else if (ftg >= 25) ftgPenalty = 6;
    else if (ftg <= 12) freshBonus = 5;
  } else if (profile.level === 2) {
    if (ftg >= 75) ftgPenalty = 26;
    else if (ftg >= 55) ftgPenalty = 15;
    else if (ftg >= 35) ftgPenalty = 6;
    else if (ftg <= 12) freshBonus = 4;
  } else if (profile.level === 1) {
    if (ftg >= 80) ftgPenalty = 26;
    else if (ftg >= 65) ftgPenalty = 14;
    else if (ftg >= 50) ftgPenalty = 6;
    else if (ftg <= 12) freshBonus = 3;
  } else if (isCpu) {
    if (isEuroComp) {
      if (ftg >= 80) ftgPenalty = 26;
      else if (ftg >= 65) ftgPenalty = 12;
      else if (ftg <= 12) freshBonus = 2;
    } else if (ftg >= 80) {
      if (!profile.isCongested) score -= 28;
      else ftgPenalty = 28;
    } else if (ftg >= 60) ftgPenalty = 18;
    else if (ftg >= 42) ftgPenalty = 10;
    else if (ftg >= 28) ftgPenalty = 5;
    else if (ftg <= 12) freshBonus = 4;
  } else {
    if (ftg >= 75) ftgPenalty = 22;
    else if (ftg >= 58) ftgPenalty = 12;
    else if (ftg >= 44) ftgPenalty = 5;
    else if (ftg <= 12) freshBonus = 2;
  }
  if (ftgPenalty > 0) score -= ftgPenalty * fatigueMult;
  if (freshBonus > 0) score += freshBonus;

  const staVal = getPlayerStaminaVal(player);
  if (staVal) {
    score += (staVal - 70) * 0.05;
  }

  // 5. 大会別・ラウンド別ターンオーバー（控え・若手起用・カップGK枠）＆ CPU過密出場抑制
  const apps = typeof player.appearances === 'number' ? player.appearances : 0;
  const age = typeof player.age === 'number' ? player.age : 25;
  if (profile.level === 3) {
    score -= Math.min(28, apps * 0.65);
    if (apps <= 12) score += 10;
    if (age <= 21) score += 5;
  } else if (profile.level === 2) {
    score -= Math.min(18, apps * 0.45);
    if (apps <= 12) score += 7;
    if (age <= 21) score += 3;
  } else if (profile.level === 1) {
    score -= Math.min(10, apps * 0.25);
    if (apps <= 12) score += 4;
  }

  if (isGkSlot && isGkPlayer && profile.allowCupGk && options && options.cupGkId && player.id === options.cupGkId) {
    score += 10;
  }

  if (isCpu) {
    if (!isEuroComp) {
      if (apps >= 40) score -= Math.min(50, (apps - 39) * 2.2);
      if (apps >= 52) score -= 25;
    } else if (apps >= 55) {
      score -= 12;
    }
  }

  return score;
}

/**
 * 最小費用流（最長路）による大域的最適二部マッチング
 * 所属全選手 (N人) から フォーメーション枠 (M=11枠) へ、
 * チーム全体の合計スコア（実効OVR・適性・健康度）が最大となる一意の配置を求める
 */
function findOptimalAssignment(players, slots, compCategory = 'league', options = {}) {
  const N = players.length; // 候補選手数 (通常20〜25人)
  const M = slots.length;   // スロット数 (11枠)
  if (N < M) return null;

  // スロット非依存の選手スコア・係数を1回だけ事前計算（11倍の重複計算を排除）
  const discCat = typeof resolveDisciplineCategory === 'function' ? resolveDisciplineCategory(compCategory) : compCategory;
  const excludeIntl = shouldExcludeIntlDutyForLineup(options);
  const isEuroComp = (compCategory === 'championsCup' || compCategory === 'europaCup' || compCategory === 'conferenceCup');
  const isCpu = Boolean(options && options.isCpuTurnover);
  const profile = resolveTurnoverProfile(compCategory, options);
  const fatigueMult = profile.isCongested ? 1.25 : 1.0;
  const cupGkId = (profile.allowCupGk && options && options.cupGkId) ? options.cupGkId : null;

  const baseScores = new Float64Array(N);
  const baseOvrs = new Float64Array(N);
  const nonFitFactors = new Float64Array(N);
  const isGkArr = new Uint8Array(N);

  for (let i = 0; i < N; i++) {
    const pl = players[i];
    ensurePlayerProficiencies(pl);
    let bs = 0;
    const isInjured = (pl.injuryWeeks > 0) || (pl.injuryDays > 0);
    if (isInjured) bs -= 2000;
    if (typeof isPlayerSuspendedForComp === 'function' && isPlayerSuspendedForComp(pl, discCat)) bs -= 8000;
    if (pl.onIntlDuty && excludeIntl) bs -= 8000;
    if (pl.loanStatus && pl.loanStatus.isLoanOut) bs -= 20000;

    isGkArr[i] = (pl.pos === 'GK' || (Array.isArray(pl.mainPositions) && pl.mainPositions.includes('GK'))) ? 1 : 0;
    baseOvrs[i] = getPlayerOverallRating(pl);
    const condF = getPlayerConditionPerformanceFactor(pl);
    nonFitFactors[i] = (isInjured ? 0.75 : 1.0) * condF;

    const ftg = typeof pl.fatigue === 'number' ? pl.fatigue : 0;
    let ftgPenalty = 0;
    let freshBonus = 0;
    if (profile.level === 3) {
      if (ftg >= 65) ftgPenalty = 24;
      else if (ftg >= 45) ftgPenalty = 14;
      else if (ftg >= 25) ftgPenalty = 6;
      else if (ftg <= 12) freshBonus = 5;
    } else if (profile.level === 2) {
      if (ftg >= 75) ftgPenalty = 26;
      else if (ftg >= 55) ftgPenalty = 15;
      else if (ftg >= 35) ftgPenalty = 6;
      else if (ftg <= 12) freshBonus = 4;
    } else if (profile.level === 1) {
      if (ftg >= 80) ftgPenalty = 26;
      else if (ftg >= 65) ftgPenalty = 14;
      else if (ftg >= 50) ftgPenalty = 6;
      else if (ftg <= 12) freshBonus = 3;
    } else if (isCpu) {
      if (isEuroComp) {
        if (ftg >= 80) ftgPenalty = 26;
        else if (ftg >= 65) ftgPenalty = 12;
        else if (ftg <= 12) freshBonus = 2;
      } else if (ftg >= 80) {
        if (!profile.isCongested) bs -= 28;
        else ftgPenalty = 28;
      } else if (ftg >= 60) ftgPenalty = 18;
      else if (ftg >= 42) ftgPenalty = 10;
      else if (ftg >= 28) ftgPenalty = 5;
      else if (ftg <= 12) freshBonus = 4;
    } else {
      if (ftg >= 80) ftgPenalty = 18;
      else if (ftg >= 65) ftgPenalty = 8;
      else if (ftg >= 50) ftgPenalty = 3;
      else if (ftg <= 12) freshBonus = 2;
    }
    if (ftgPenalty > 0) bs -= ftgPenalty * fatigueMult;
    if (freshBonus > 0) bs += freshBonus;

    const staVal = getPlayerStaminaVal(pl);
    if (staVal) bs += (staVal - 70) * 0.05;

    const apps = typeof pl.appearances === 'number' ? pl.appearances : 0;
    const age = typeof pl.age === 'number' ? pl.age : 25;
    if (profile.level === 3) {
      bs -= Math.min(28, apps * 0.65);
      if (apps <= 12) bs += 10;
      if (age <= 21) bs += 5;
    } else if (profile.level === 2) {
      bs -= Math.min(18, apps * 0.45);
      if (apps <= 12) bs += 7;
      if (age <= 21) bs += 3;
    } else if (profile.level === 1) {
      bs -= Math.min(10, apps * 0.25);
      if (apps <= 12) bs += 4;
    }
    if (isCpu) {
      if (!isEuroComp) {
        if (apps >= 40) bs -= Math.min(50, (apps - 39) * 2.2);
        if (apps >= 52) bs -= 25;
      } else if (apps >= 55) {
        bs -= 12;
      }
    }
    baseScores[i] = bs;
  }

  // コスト行列 W[j][i]: スロット j と 選手 i のスコア
  const W = Array.from({ length: M }, () => new Float64Array(N));
  for (let j = 0; j < M; j++) {
    const slotPos = slots[j].pos;
    const isGkSlot = slotPos === 'GK';
    const rowW = W[j];
    for (let i = 0; i < N; i++) {
      let sc = baseScores[i];
      const isGkP = isGkArr[i] === 1;
      if (isGkSlot) {
        sc += isGkP ? 1000 : -9500;
        if (isGkP && cupGkId && players[i].id === cupGkId) sc += 10;
      } else if (isGkP) {
        sc -= 9500;
      }
      const fitInfo = getPositionFitInfo(players[i], slotPos);
      const effOvr = clamp(Math.round(baseOvrs[i] * fitInfo.factor * nonFitFactors[i]), 1, 99);
      sc += effOvr;
      if (fitInfo.type === 'main') sc += 18;
      else if (fitInfo.type === 'sub') sc += 6;
      else if (fitInfo.type === 'semi' || fitInfo.type === 'adjacent') sc -= 22;
      else sc -= 90;
      if (slotPos === 'CB') {
        sc += getCbFootCompatibilityBonus(players[i], slots[j]);
      }
      rowW[i] = sc;
    }
  }

  // ハンガリアン法（Kuhn-Munkres法 / O(M^2 * N)）
  // 負閉路による無限ループのリスクが原理的にゼロで、有限回ステップで必ず数学的大域最適解を導出する
  const u = new Float64Array(M + 1);
  const v = new Float64Array(N + 1);
  const p = new Int32Array(N + 1);
  const way = new Int32Array(N + 1);

  for (let i = 1; i <= M; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = new Float64Array(N + 1).fill(Infinity);
    const used = new Uint8Array(N + 1);

    do {
      used[j0] = 1;
      const i0 = p[j0];
      let delta = Infinity;
      let j1 = 0;

      for (let j = 1; j <= N; j++) {
        if (!used[j]) {
          // スコア最大化のため、コストは -W[i0-1][j-1]
          const cur = -W[i0 - 1][j - 1] - u[i0] - v[j];
          if (cur < minv[j]) {
            minv[j] = cur;
            way[j] = j0;
          }
          if (minv[j] < delta) {
            delta = minv[j];
            j1 = j;
          }
        }
      }

      for (let j = 0; j <= N; j++) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else {
          minv[j] -= delta;
        }
      }
      j0 = j1;
    } while (p[j0] !== 0);

    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0 !== 0);
  }

  // マッチング結果の抽出: slot (p[j] - 1) -> player (j - 1)
  const assignment = {};
  for (let j = 1; j <= N; j++) {
    if (p[j] > 0 && p[j] <= M) {
      const slotIdx = p[j] - 1;
      const playerIdx = j - 1;
      assignment[slotIdx] = players[playerIdx];
    }
  }

  return assignment;
}

/**
 * 選択されているフォーメーションで組める一番バランスのいい組み方を自動選定する
 */
function optimizeClubStarters(club, compCategory = 'league', matchContext = null) {
  if (!club.formation || !FORMATIONS[club.formation]) {
    club.formation = '4-3-3';
  }
  const formationDef = getClubFormationDef(club);
  const slots = formationDef.slots;
  const nonRetiredPool = club.players.filter(p => p && !p.isRetired && !(p.loanStatus && p.loanStatus.isLoanOut));
  const ctx = (matchContext && typeof matchContext === 'object') ? matchContext : {};
  const isCpuTurnover = !club.isPlayer;
  const excludeIntl = shouldExcludeIntlDutyForLineup({ isCpuTurnover });
  const intlAvailable = excludeIntl ? nonRetiredPool.filter(p => !p.onIntlDuty) : nonRetiredPool;
  const availablePlayers = intlAvailable.length >= 11 ? intlAvailable : nonRetiredPool;

  const isCongested = isScheduleCongestedForTurnover(club, ctx);
  const clubDivision = club.division || (club.isPlayer && typeof getPlayerDivision === 'function' ? getPlayerDivision() : 'd1');
  let ovrAdvantage = typeof ctx.ovrAdvantage === 'number' ? ctx.ovrAdvantage : 0;
  if (!ovrAdvantage && ctx.opponentClub && typeof calculateTeamRating === 'function') {
    const myOvr = calculateTeamRating(club) || (club.basePower || 70);
    const oppOvr = calculateTeamRating(ctx.opponentClub) || (ctx.opponentClub.basePower || 70);
    ovrAdvantage = myOvr - oppOvr;
  } else if (!ovrAdvantage && typeof ctx.opponentAvgOvr === 'number' && typeof calculateTeamRating === 'function') {
    const myOvr = calculateTeamRating(club) || (club.basePower || 70);
    ovrAdvantage = myOvr - ctx.opponentAvgOvr;
  }
  const assignOptions = {
    isCpuTurnover,
    roundKey: ctx.roundKey || null,
    clubDivision,
    isCongested,
    ovrAdvantage
  };
  if (typeof ctx.turnoverLevelOverride === 'number') {
    assignOptions.turnoverLevelOverride = ctx.turnoverLevelOverride;
  }
  if (typeof ctx.allowCupGkOverride === 'boolean') {
    assignOptions.allowCupGkOverride = ctx.allowCupGkOverride;
  }
  const turnoverProfile = resolveTurnoverProfile(compCategory, assignOptions);
  if (turnoverProfile.allowCupGk) {
    const discCatGk = typeof resolveDisciplineCategory === 'function' ? resolveDisciplineCategory(compCategory) : compCategory;
    const healthyGks = availablePlayers
      .filter(p => {
        const isGk = p.pos === 'GK' || (Array.isArray(p.mainPositions) && p.mainPositions.includes('GK'));
        const injured = (p.injuryWeeks > 0) || (p.injuryDays > 0);
        const suspended = typeof isPlayerSuspendedForComp === 'function' && isPlayerSuspendedForComp(p, discCatGk);
        return isGk && !injured && !suspended;
      })
      .sort((a, b) => (getPlayerOverallRating(b) || 0) - (getPlayerOverallRating(a) || 0));
    if (healthyGks.length >= 2) {
      const ovrGap = (getPlayerOverallRating(healthyGks[0]) || 0) - (getPlayerOverallRating(healthyGks[1]) || 0);
      if (ovrGap <= 12 && (healthyGks[1].appearances || 0) <= (healthyGks[0].appearances || 0)) {
        assignOptions.cupGkId = healthyGks[1].id;
      }
    }
  }

  // 最適マッチングの実行
  const assignment = findOptimalAssignment(availablePlayers, slots, compCategory, assignOptions);

  club.players.forEach(p => {
    p.isStarter = false;
    p.isBench = false;
    p.assignedPos = null;
    p.slotIndex = null;
  });

  let totalEffOvr = 0;
  let starterCount = 0;

  for (let j = 0; j < slots.length; j++) {
    const p = assignment && assignment[j];
    if (p) {
      p.isStarter = true;
      p.isBench = false;
      p.slotIndex = slots[j].slotIndex;
      p.assignedPos = slots[j].pos;
      totalEffOvr += getEffectivePlayerRatingForSlot(p, slots[j].pos);
      starterCount++;
    }
  }

  optimizeClubBench(club, compCategory);
  ensureValidSquadAndStarters(club);

  const avgEffOvr = starterCount > 0 ? Math.round(totalEffOvr / starterCount) : 0;
  return { avgEffOvr, starterCount };
}

/**
 * 非スタメン全体から、健康状態・出場可否・ポジションバランス・OVR・フレッシュさを考慮してベンチ枠（最大9名）を動的選抜する
 */
function optimizeClubBench(club, compCategory = 'league') {
  if (!club || !Array.isArray(club.players)) return;
  const benchLimit = typeof getEffectiveBenchLimit === 'function' ? getEffectiveBenchLimit(club) : 9;
  const nonStarters = club.players.filter(p => p && !p.isStarter && !p.isRetired && !(p.loanStatus && p.loanStatus.isLoanOut));
  const discCat = typeof resolveDisciplineCategory === 'function' ? resolveDisciplineCategory(compCategory) : compCategory;

  const excludeIntl = shouldExcludeIntlDutyForLineup({ isCpuTurnover: !club.isPlayer });
  const isUnavailable = (p) => {
    const injured = (p.injuryWeeks > 0) || (p.injuryDays > 0);
    const suspended = typeof isPlayerSuspendedForComp === 'function' && isPlayerSuspendedForComp(p, discCat);
    return injured || suspended || (excludeIntl && Boolean(p.onIntlDuty));
  };

  const scoreBenchCandidate = (p) => {
    const ovr = typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(p) : 65;
    const ftg = typeof p.fatigue === 'number' ? p.fatigue : 0;
    const unavailPenalty = isUnavailable(p) ? -5000 : 0;
    return unavailPenalty + ovr - (ftg * 0.18);
  };

  const sorted = [...nonStarters].sort((a, b) => scoreBenchCandidate(b) - scoreBenchCandidate(a));
  const selected = [];
  const selectedIds = new Set();

  // 1. 控えGKを1名優先確保（出場可能なGKがいる場合）
  const bestGk = sorted.find(p => (p.primaryPosition || p.pos) === 'GK' && !isUnavailable(p));
  if (bestGk && selected.length < benchLimit) {
    selected.push(bestGk);
    selectedIds.add(bestGk.id);
  }

  // 2. DF / MF / FW 各役割グループから最低1名ずつ出場可能な選手を確保してバランス維持
  for (const role of ['DF', 'MF', 'FW']) {
    if (selected.length >= benchLimit) break;
    const cand = sorted.find(p => !selectedIds.has(p.id) && !isUnavailable(p) && ((POS_ROLE_GROUP[p.primaryPosition || p.pos] || 'MF') === role));
    if (cand) {
      selected.push(cand);
      selectedIds.add(cand.id);
    }
  }

  // 3. 残りのベンチ枠を総合スコア順に補充
  for (const p of sorted) {
    if (selected.length >= benchLimit) break;
    if (!selectedIds.has(p.id)) {
      selected.push(p);
      selectedIds.add(p.id);
    }
  }

  nonStarters.forEach(p => {
    p.isBench = selectedIds.has(p.id);
  });
}

/**
 * CPUクラブおよび共通の自動スタメン編成
 */
function autoSelectStarters(club) {
  return optimizeClubStarters(club);
}

// ==========================================================================
// 6. クラブ人件費・実質可処分移籍予算（Safe Transfer Budget）算出
// ==========================================================================

/**
 * クラブの年間総年俸（単位：£1K）を計算
 */
function getClubTotalPayroll(club) {
  const playerPayroll = (club.players || [])
    .filter(p => !p.isRetired && (!p.loanStatus || !p.loanStatus.isLoanOut))
    .reduce((sum, p) => sum + (p.salary || 0), 0);

  const managerAnnual = (club.manager && club.manager.weeklyWage) ? club.manager.weeklyWage * 52 : 0;
  const coachWeekly = getClubCoachingStaffWeeklyWage(club);
  const coachAnnual = coachWeekly * 52;

  return playerPayroll + managerAnnual + coachAnnual;
}

/**
 * クラブの週次総人件費（単位：£1K / 週）を計算（選手週給 ＋ 監督週給 ＋ コーチ週給）
 */
function getClubWeeklyPayroll(club) {
  if (!club) return 0;
  const annual = getClubTotalPayroll(club);
  return Math.max(0, Math.round(annual / 52));
}

/**
 * 意図せぬ債務超過（破産）を防ぐための「実質可処分移籍予算（Safe Transfer Budget）」（単位：£1K）を算出
 * 今季残り週（オフシーズンは来季52週）の未払人件費と、確実に見込めるリーグ戦マッチデイ・放映権収入および開幕前運転資金バッファを考慮
 */
function getSafeTransferBudget(club) {
  if (!club) return 0;
  const funds = typeof club.funds === 'number' ? club.funds : 0;
  const weeklyPayroll = getClubWeeklyPayroll(club);
  const hasState = typeof gameState !== 'undefined' && gameState;
  const stadiumLv = (hasState && gameState.facilities && gameState.facilities.stadium) ? gameState.facilities.stadium : 1;
  const stadiumMult = club.isPlayer ? (1 + (stadiumLv - 1) * 0.07) : 1.0;

  const currentDiv = club.isPlayer
    ? (typeof getPlayerDivision === 'function' ? getPlayerDivision() : 'd1')
    : (typeof getClubDivision === 'function' ? getClubDivision(club) : (club.division || 'd1'));
  const rel = (hasState && gameState.isSeasonOver) ? gameState.lastPromotionRelegation : null;
  let effectiveDiv = currentDiv;
  if (rel) {
    if (club.isPlayer && rel.playerToDiv) {
      effectiveDiv = rel.playerToDiv;
    } else if (rel.transitions) {
      const { d1_d2, d2_d3, d3_d4 } = rel.transitions;
      if (d1_d2 && Array.isArray(d1_d2.relegatedIds) && d1_d2.relegatedIds.includes(club.id)) effectiveDiv = 'd2';
      else if (d1_d2 && Array.isArray(d1_d2.promotedIds) && d1_d2.promotedIds.includes(club.id)) effectiveDiv = 'd1';
      else if (d2_d3 && Array.isArray(d2_d3.relegatedIds) && d2_d3.relegatedIds.includes(club.id)) effectiveDiv = 'd3';
      else if (d2_d3 && Array.isArray(d2_d3.promotedIds) && d2_d3.promotedIds.includes(club.id)) effectiveDiv = 'd2';
      else if (d3_d4 && Array.isArray(d3_d4.relegatedIds) && d3_d4.relegatedIds.includes(club.id)) effectiveDiv = 'd4';
      else if (d3_d4 && Array.isArray(d3_d4.promotedIds) && d3_d4.promotedIds.includes(club.id)) effectiveDiv = 'd3';
    } else {
      if (club.isPlayer) {
        if (rel.isPlayerRelegated) effectiveDiv = 'd2';
        else if (rel.isPlayerPromoted) effectiveDiv = 'd1';
      } else {
        if (Array.isArray(rel.relegatedIds) && rel.relegatedIds.includes(club.id)) effectiveDiv = 'd2';
        else if (Array.isArray(rel.promotedIds) && rel.promotedIds.includes(club.id)) effectiveDiv = 'd1';
      }
    }
  }

  const divMeta = typeof getDivisionMeta === 'function' ? getDivisionMeta(effectiveDiv) : null;
  const isLowerClub = effectiveDiv !== 'd1';
  const gateUnit = divMeta ? divMeta.gateUnit : (isLowerClub ? 0.055 : 0.085);
  let estHomeGate = Math.round(((club.supporters || (divMeta ? divMeta.defaultSupporters : 14000)) * gateUnit) * stadiumMult);
  if (club.isPlayer && typeof calculateProjectedMatchdayCommercial === 'function') {
    const proj = calculateProjectedMatchdayCommercial(club, { matchType: `league_${effectiveDiv}` });
    if (proj && typeof proj.netMatchdayIncomeK === 'number') {
      estHomeGate = Math.max(80, Math.min(proj.netMatchdayIncomeK, estHomeGate * 1.45));
    }
  }
  const estAwayTv = divMeta ? divMeta.awayTvFee : (isLowerClub ? 450 : 1600);
  let estSponsorBase = typeof getClubTotalBaseSponsorIncome === 'function'
    ? getClubTotalBaseSponsorIncome(club, isLowerClub)
    : ((club.sponsor && typeof club.sponsor.baseAnnual === 'number') ? club.sponsor.baseAnnual : 3200);
  const estMinLeaguePrize = divMeta ? divMeta.minLeaguePrize : (isLowerClub ? 1500 : 5000);
  const estGuaranteedEndRev = estSponsorBase + estMinLeaguePrize;

  if (hasState && gameState.isSeasonOver) {
    const totalMatches = (divMeta && divMeta.totalRounds) || (effectiveDiv !== 'd1' ? 46 : 38);
    const halfMatches = Math.floor(totalMatches / 2);
    const estNextLeagueRev = halfMatches * estHomeGate + halfMatches * estAwayTv + estGuaranteedEndRev;
    const nextAnnualPayroll = weeklyPayroll * 52;
    const netSeasonBurn = Math.max(0, nextAnnualPayroll - estNextLeagueRev);
    const preseasonBuffer = weeklyPayroll * 7; // 7月〜8月開幕までの無収入期間バッファ
    const requiredReserve = Math.max(weeklyPayroll * 8, netSeasonBurn + preseasonBuffer);
    return Math.round(funds - requiredReserve);
  }

  const paidWeeks = clamp((hasState && gameState.paidPayrollWeeks) || 0, 0, 52);
  const remWeeks = Math.max(0, 52 - paidWeeks);
  const curDivMeta = typeof getDivisionMeta === 'function' ? getDivisionMeta(currentDiv) : null;
  const totalWeeks = (hasState && gameState.totalWeeks) || (curDivMeta && curDivMeta.totalRounds) || (currentDiv !== 'd1' ? 46 : 38);
  const remMatches = Math.max(0, totalWeeks - ((hasState && gameState.currentWeek) || 0));
  const remHome = Math.floor(remMatches / 2);
  const remAway = remMatches - remHome;
  const estRemLeagueRev = remHome * estHomeGate + remAway * estAwayTv + estGuaranteedEndRev;
  const preseasonWeeksAhead = ((hasState && gameState.currentWeek) || 0) === 0 ? Math.min(remWeeks, 6) : 2;
  const netRemBurn = Math.max(0, (weeklyPayroll * remWeeks) - estRemLeagueRev);
  const requiredReserve = Math.max(weeklyPayroll * Math.min(remWeeks, 6), netRemBurn + (weeklyPayroll * preseasonWeeksAhead));
  return Math.round(funds - requiredReserve);
}

/**
 * 選手売却益のうち移籍予算へ還元される割合（健全度に応じた還元率）を返す
 */
function getTransferRetentionInfo(club) {
  if (!club) return { rate: 0.75, label: '標準' };
  const funds = typeof club.funds === 'number' ? club.funds : 0;
  const psr = typeof evaluateClubPSR === 'function' ? evaluateClubPSR(club) : { total3YrNet: 0 };
  const psrNet = typeof psr.total3YrNet === 'number' ? psr.total3YrNet : 0;
  if (funds < 0 || psrNet < -25000) {
    return { rate: 0.50, label: '財政再建' };
  }
  if (funds < 10000 || psrNet < -10000) {
    return { rate: 0.65, label: '慎重運用' };
  }
  if (funds >= 40000 && psrNet >= 0) {
    return { rate: 0.85, label: '健全黒字' };
  }
  return { rate: 0.75, label: '標準' };
}

function getTransferRetentionRate(club) {
  return getTransferRetentionInfo(club).rate;
}

/**
 * シーズン開始・新設クラブの移籍予算と週給予算枠を算出して設定する
 */
function allocateSeasonBudgets(club, options = {}) {
  if (!club) return { transferBudget: 0, wageBudgetWeekly: 0 };
  const weeklyPayroll = getClubWeeklyPayroll(club);
  const funds = typeof club.funds === 'number' ? club.funds : 0;
  const safeDisposable = Math.max(0, getSafeTransferBudget(club));

  let transferBudget = 0;
  let wageBudgetWeekly = weeklyPayroll;

  if (funds <= 0) {
    transferBudget = 0;
    wageBudgetWeekly = weeklyPayroll;
  } else if (safeDisposable > 0) {
    let extraWage = Math.max(15, Math.round(Math.min(weeklyPayroll * 0.22, (safeDisposable * 0.25) / 52)));
    if (extraWage * 52 > safeDisposable * 0.6) {
      extraWage = Math.max(5, Math.floor((safeDisposable * 0.25) / 52));
    }
    if (safeDisposable < 5 * 52) {
      extraWage = Math.max(0, Math.floor(safeDisposable / 52));
    }
    const extraWageCostAnnual = extraWage * 52;
    transferBudget = Math.max(0, Math.round(Math.min(funds, Math.max(0, safeDisposable - extraWageCostAnnual))));
    wageBudgetWeekly = weeklyPayroll + extraWage;
  } else {
    transferBudget = Math.max(0, Math.round(funds * 0.2));
    wageBudgetWeekly = Math.max(weeklyPayroll, Math.round(weeklyPayroll * 1.03));
  }

  club.transferBudget = Math.max(0, Math.round(transferBudget));
  club.wageBudgetWeekly = Math.max(0, Math.round(wageBudgetWeekly));
  club.initialTransferBudget = club.transferBudget;
  club.initialWageBudgetWeekly = club.wageBudgetWeekly;
  club.budgetInitializedSeason = (typeof gameState !== 'undefined' && gameState && gameState.season) ? gameState.season : 1;
  return {
    transferBudget: club.transferBudget,
    wageBudgetWeekly: club.wageBudgetWeekly
  };
}

/**
 * 旧セーブデータを含むクラブの分割予算フィールドを後方互換補完する
 */
function ensureClubBudgetFields(club) {
  if (!club) return null;
  const missingTransfer = typeof club.transferBudget !== 'number' || Number.isNaN(club.transferBudget);
  const missingWage = typeof club.wageBudgetWeekly !== 'number' || Number.isNaN(club.wageBudgetWeekly);
  if (missingTransfer || missingWage) {
    allocateSeasonBudgets(club);
  } else {
    if (typeof club.initialTransferBudget !== 'number' || Number.isNaN(club.initialTransferBudget)) {
      club.initialTransferBudget = Math.max(0, Math.round(club.transferBudget));
    }
    if (typeof club.initialWageBudgetWeekly !== 'number' || Number.isNaN(club.initialWageBudgetWeekly)) {
      club.initialWageBudgetWeekly = Math.max(0, Math.round(club.wageBudgetWeekly));
    }
  }
  return {
    transferBudget: Math.max(0, Math.round(club.transferBudget || 0)),
    wageBudgetWeekly: Math.max(0, Math.round(club.wageBudgetWeekly || 0))
  };
}

/**
 * 施設費や週次給与等でクラブ資金が減少した際、移籍予算が総資金を超えないよう同期する
 */
function syncTransferBudgetWithFunds(club) {
  if (!club) return;
  ensureClubBudgetFields(club);
  const cashCap = Math.max(0, Math.round(club.funds || 0));
  if ((club.transferBudget || 0) > cashCap) {
    club.transferBudget = cashCap;
  }
}

/**
 * クラブの予算・給与・スライダー可動範囲サマリーを一括算出する
 */
function getClubBudgetSummary(club) {
  ensureClubBudgetFields(club);
  const stepTransfer = 52;
  const funds = club && typeof club.funds === 'number' ? Math.round(club.funds) : 0;
  const transferBudget = club ? Math.max(0, Math.round(club.transferBudget || 0)) : 0;
  const wageBudgetWeekly = club ? Math.max(0, Math.round(club.wageBudgetWeekly || 0)) : 0;
  const initialTransferBudget = club ? Math.max(0, Math.round(club.initialTransferBudget ?? transferBudget)) : 0;
  const initialWageBudgetWeekly = club ? Math.max(0, Math.round(club.initialWageBudgetWeekly ?? wageBudgetWeekly)) : 0;
  const weeklyPayroll = getClubWeeklyPayroll(club);
  const annualPayroll = getClubTotalPayroll(club);
  const remainingWageWeekly = wageBudgetWeekly - weeklyPayroll;
  const wageUsagePct = wageBudgetWeekly > 0
    ? Math.round((weeklyPayroll / wageBudgetWeekly) * 100)
    : (weeklyPayroll > 0 ? 100 : 0);
  const effectiveTransferBudget = Math.max(0, Math.min(transferBudget, Math.max(0, funds)));
  const safeBudget = getSafeTransferBudget(club);
  const retInfo = getTransferRetentionInfo(club);

  const maxShiftToWageSteps = Math.floor(transferBudget / stepTransfer);
  const maxShiftToTransferByWage = Math.max(0, wageBudgetWeekly - weeklyPayroll);
  const cashHeadroomForTransfer = Math.max(0, funds - transferBudget);
  const maxShiftToTransferByCash = Math.floor(cashHeadroomForTransfer / stepTransfer);
  const maxShiftToTransferSteps = Math.max(0, Math.min(maxShiftToTransferByWage, maxShiftToTransferByCash));

  const minTransferBudget = transferBudget - maxShiftToWageSteps * stepTransfer;
  const maxTransferBudget = transferBudget + maxShiftToTransferSteps * stepTransfer;

  return {
    funds,
    transferBudget,
    initialTransferBudget,
    wageBudgetWeekly,
    initialWageBudgetWeekly,
    weeklyPayroll,
    annualPayroll,
    remainingWageWeekly,
    wageUsagePct,
    effectiveTransferBudget,
    safeBudget,
    retentionRate: retInfo.rate,
    retentionLabel: retInfo.label,
    stepTransfer,
    minTransferBudget,
    maxTransferBudget,
    canReallocate: maxTransferBudget > minTransferBudget
  };
}

/**
 * 移籍予算と給与予算枠を指定移籍予算値（£52K = £1K/週の整数刻み）へ再配分する
 */
function reallocateClubBudget(club, targetTransferBudget) {
  if (!club) return null;
  const summary = getClubBudgetSummary(club);
  const step = summary.stepTransfer || 52;
  const rawNum = Number(targetTransferBudget);
  if (Number.isNaN(rawNum)) return summary;

  const clamped = Math.max(summary.minTransferBudget, Math.min(summary.maxTransferBudget, rawNum));
  const stepDiff = Math.round((clamped - summary.transferBudget) / step);
  const newTransfer = summary.transferBudget + stepDiff * step;
  const newWage = summary.wageBudgetWeekly - stepDiff;

  if (newTransfer < 0 || newWage < summary.weeklyPayroll) {
    return summary;
  }

  club.transferBudget = newTransfer;
  club.wageBudgetWeekly = newWage;
  return getClubBudgetSummary(club);
}

/**
 * 完全移籍などの移籍金頭金が移籍予算とクラブ総資金の範囲内か厳格検証する
 */
function checkTransferBudgetAvailability(club, upfrontFee) {
  if (!club) {
    return { ok: false, type: 'club', shortfall: upfrontFee || 0, reason: 'クラブ情報が見つかりません。' };
  }
  ensureClubBudgetFields(club);
  const fmtMoney = typeof formatMoney === 'function' ? formatMoney : (v) => `£${Math.round(v)}k`;
  const need = Math.max(0, Math.round(upfrontFee || 0));
  if (need <= 0) return { ok: true, shortfall: 0 };

  const tBudget = Math.max(0, Math.round(club.transferBudget || 0));
  const funds = Math.round(club.funds || 0);
  if (tBudget < need) {
    return {
      ok: false,
      type: 'transfer_budget',
      shortfall: need - tBudget,
      reason: `移籍予算が不足しています（必要頭金 ${fmtMoney(need)} / 移籍予算残高 ${fmtMoney(tBudget)}）。クラブタブの財務・予算で配分を調整するか選手売却で枠を確保してください。`
    };
  }
  if (funds < need) {
    return {
      ok: false,
      type: 'funds',
      shortfall: need - funds,
      reason: `クラブ総資金が不足しています（必要頭金 ${fmtMoney(need)} / 総資金 ${fmtMoney(funds)}）。`
    };
  }
  return { ok: true, shortfall: 0 };
}

/**
 * 新規加入・契約延長・スタッフ招聘による追加週給が給与予算枠以内か厳格検証する
 */
function checkWageBudgetAvailability(club, deltaWeeklyWage) {
  if (!club) {
    return { ok: false, type: 'club', shortfall: deltaWeeklyWage || 0, remaining: 0, reason: 'クラブ情報が見つかりません。' };
  }
  ensureClubBudgetFields(club);
  const fmtWage = typeof formatWage === 'function' ? formatWage : (v) => `£${Math.round(v)}k/週`;
  const delta = Math.round(deltaWeeklyWage || 0);
  const remaining = Math.round((club.wageBudgetWeekly || 0) - getClubWeeklyPayroll(club));
  if (delta <= 0) return { ok: true, shortfall: 0, remaining };
  if (delta > remaining) {
    return {
      ok: false,
      type: 'wage_budget',
      shortfall: delta - remaining,
      remaining,
      reason: `給与予算の残枠を超過します（必要追加週給 +${fmtWage(delta)} / 給与残枠 ${fmtWage(Math.max(0, remaining))}）。クラブタブの財務・予算で配分を調整するか人件費を整理してください。`
    };
  }
  return { ok: true, shortfall: 0, remaining };
}

/**
 * 選手売却益をクラブ総資金へ100%入金し、健全度に応じた還元率分を移籍予算へ加算する
 */
function applyPlayerSaleBudgetProceeds(club, netFee) {
  const fee = Math.max(0, Math.round(netFee || 0));
  if (!club) {
    return { netFee: fee, addedTransferBudget: 0, retainedReserve: fee, retentionRate: 0, retentionLabel: '' };
  }
  ensureClubBudgetFields(club);
  const info = getTransferRetentionInfo(club);
  club.funds = (club.funds || 0) + fee;
  if (fee > 0) {
    club.seasonTransferProfit = (club.seasonTransferProfit || 0) + fee;
  }
  const addedTransferBudget = Math.round(fee * info.rate);
  club.transferBudget = Math.max(0, Math.round((club.transferBudget || 0) + addedTransferBudget));
  syncTransferBudgetWithFunds(club);
  return {
    netFee: fee,
    addedTransferBudget,
    retainedReserve: fee - addedTransferBudget,
    retentionRate: info.rate,
    retentionLabel: info.label
  };
}

// ==========================================================================
// 7. シーズン末の選手成長・加齢変動・現役引退判定
// ==========================================================================

/**
 * 成長曲線（growthCurve）・年齢・トレーニング施設Lvに応じた能力変動値を算出
 */
function computeStatGrowth(player, isPlayerClub = false, clubContext = null) {
  const age = player.age;
  const curve = typeof normalizeGrowthCurveId === 'function'
    ? normalizeGrowthCurveId(player.growthCurve || player.growthType)
    : (player.growthCurve || 'standard');

  let atkRange, defRange, staRange;

  if (curve === 'early_fade') {
    if (age <= 21) {
      atkRange = [2, 5]; defRange = [2, 5]; staRange = [1, 4];
    } else if (age <= 26) {
      atkRange = [-1, 1]; defRange = [-1, 1]; staRange = [-1, 1];
    } else {
      atkRange = [-4, -1]; defRange = [-4, -1]; staRange = [-5, -2];
    }
  } else if (curve === 'early_long') {
    if (age <= 22) {
      atkRange = [1, 4]; defRange = [1, 4]; staRange = [1, 3];
    } else if (age <= 29) {
      atkRange = [-1, 1]; defRange = [-1, 1]; staRange = [-1, 1];
    } else {
      atkRange = [-3, -1]; defRange = [-3, -1]; staRange = [-3, -1];
    }
  } else if (curve === 'steady_iron') {
    if (age <= 25) {
      atkRange = [1, 3]; defRange = [1, 3]; staRange = [1, 3];
    } else if (age <= 31) {
      atkRange = [-1, 1]; defRange = [-1, 1]; staRange = [-1, 1];
    } else {
      atkRange = [-2, 0]; defRange = [-2, 0]; staRange = [-2, 0];
    }
  } else if (curve === 'late_bloom') {
    if (age <= 24) {
      atkRange = [0, 2]; defRange = [0, 2]; staRange = [0, 2];
    } else if (age <= 29) {
      atkRange = [1, 3]; defRange = [1, 3]; staRange = [0, 2];
    } else if (age <= 32) {
      atkRange = [-1, 1]; defRange = [-1, 1]; staRange = [-2, 1];
    } else {
      atkRange = [-2, 0]; defRange = [-2, 0]; staRange = [-3, 0];
    }
  } else if (curve === 'fragile_genius') {
    if (age <= 24) {
      atkRange = [2, 5]; defRange = [2, 5]; staRange = [-1, 2];
    } else if (age <= 29) {
      atkRange = [-1, 2]; defRange = [-1, 2]; staRange = [-2, 1];
    } else {
      atkRange = [-4, 0]; defRange = [-4, 0]; staRange = [-5, -1];
    }
  } else {
    if (age <= 24) {
      atkRange = [1, 3]; defRange = [1, 3]; staRange = [0, 3];
    } else if (age <= 29) {
      atkRange = [-1, 1];
      defRange = [-1, 1];
      staRange = [-1, 1];
    } else if (age === 30) {
      atkRange = [-1, 1];
      defRange = [-1, 1];
      staRange = [-2, 0];
    } else {
      atkRange = [-3, 0];
      defRange = [-3, 0];
      staRange = [-5, -1];
    }
  }

  let dAtk = randInt(atkRange[0], atkRange[1]);
  let dDef = randInt(defRange[0], defRange[1]);
  let dSta = randInt(staRange[0], staRange[1]);

  // ポジション別の実測ピーク年齢・衰退速度係数（GK/CBは緩やか、WG/SBは30歳以降の低下が早い）
  const ageProfileMap = (typeof PLAYER_DEMOGRAPHICS_MODEL !== 'undefined' && PLAYER_DEMOGRAPHICS_MODEL && PLAYER_DEMOGRAPHICS_MODEL.ageProfileByPos)
    ? PLAYER_DEMOGRAPHICS_MODEL.ageProfileByPos
    : null;
  const posKeyForAge = player.primaryPosition || player.pos || 'CM';
  const posAgeProf = ageProfileMap ? ageProfileMap[posKeyForAge] : null;
  if (posAgeProf && typeof posAgeProf.declineMult === 'number' && age >= 30) {
    const dm = posAgeProf.declineMult;
    if (dAtk < 0) dAtk = Math.round(dAtk * dm);
    if (dDef < 0) dDef = Math.round(dDef * dm);
    if (dSta < 0) dSta = Math.round(dSta * dm);
  }

  // 実戦出場・好成績ボーナス（試合に出て活躍した若手はさらに伸びる）
  const growthAvgR = getPlayerAverageRating(player);
  if (age <= 23 && (player.appearances || 0) >= 20 && growthAvgR !== null) {
    const avgR = growthAvgR;
    if (avgR >= 7.1) {
      dAtk += 1;
      dDef += 1;
    }
  }

  // レンタル（レンタル放出中）の若手選手は成長率が通常控え時の+30%加速
  if (player.loanStatus && player.loanStatus.isLoanOut) {
    if (dAtk > 0) dAtk = Math.max(dAtk + 1, Math.round(dAtk * 1.30));
    if (dDef > 0) dDef = Math.max(dDef + 1, Math.round(dDef * 1.30));
    if (dSta > 0) dSta = Math.max(dSta + 1, Math.round(dSta * 1.30));
  }

  // トレーニング＆メディカル施設Lvによる成長期ボーナス（最大+1）
  if (isPlayerClub) {
    const trainingLv = (gameState.facilities && gameState.facilities.training) ? gameState.facilities.training : 1;
    if (trainingLv > 1 && age <= 25) {
      const bonusChance = (trainingLv - 1) * 0.09;
      if (Math.random() < bonusChance) dAtk += 1;
      if (Math.random() < bonusChance) dDef += 1;
      if (Math.random() < bonusChance) dSta += 1;
    }

    // 指導陣（COACHING STAFF）専門育成補正（成長期は+1上限・衰え期は劣化緩和のみ）
    const playerClub = getPlayerClub();
    if (playerClub && playerClub.coaches) {
      const coaches = playerClub.coaches;
      const pos = player.primaryPosition || player.pos || 'CM';
      const getFieldCoachChance = (rank) => (rank === 'S' ? 0.42 : (rank === 'A' ? 0.32 : (rank === 'B' ? 0.22 : 0.14)));
      const applyFieldCoachGroup = (coachList, eligiblePositions, deltaVal) => {
        if (!Array.isArray(coachList) || coachList.length === 0) return deltaVal;
        const isDirect = eligiblePositions.includes(pos);
        const isHalf = pos === 'CM';
        if (!isDirect && !isHalf) return deltaVal;
        let totalChance = 0;
        coachList.forEach(c => {
          if (!c) return;
          ensureCoachStats(c);
          totalChance += getFieldCoachChance(getStaffStatRank(c.stats.youthDev));
        });
        if (isHalf) totalChance *= 0.5;
        totalChance = Math.min(0.65, totalChance);
        if (age <= 26) {
          if (Math.random() < totalChance) deltaVal += 1;
        } else if (age >= 30 && deltaVal < 0) {
          if (Math.random() < Math.min(0.35, totalChance * 0.55)) deltaVal += 1;
        }
        return deltaVal;
      };

      // 1. オフェンスコーチ（最大2名）：攻撃陣成長＆ベテラン衰え緩和
      dAtk = applyFieldCoachGroup(coaches.attacking, ['CF', 'ST', 'LW', 'RW', 'WG', 'AM', 'LM', 'RM', 'SM'], dAtk);

      // 2. ディフェンスコーチ（最大2名）：守備陣成長＆ベテラン衰え緩和
      dDef = applyFieldCoachGroup(coaches.defending, ['CB', 'LB', 'RB', 'SB', 'LWB', 'RWB', 'DM'], dDef);

      // 3. GKコーチ（1名）：GK成長＆衰え緩和
      if (pos === 'GK' && coaches.goalkeeping) {
        const c = coaches.goalkeeping;
        ensureCoachStats(c);
        const yRk = getStaffStatRank(c.stats.youthDev);
        const gkChance = yRk === 'S' ? 0.65 : (yRk === 'A' ? 0.50 : (yRk === 'B' ? 0.35 : 0.22));
        if (age <= 26) {
          if (Math.random() < gkChance) dDef += 1;
          if (yRk === 'S' && Math.random() < 0.20) dDef += 1;
        } else if (age >= 30 && dDef < 0) {
          if (Math.random() < gkChance * 0.55) dDef += 1;
        }
      }

      // 4. フィジカルコーチ（1名）：スタミナ成長＆ベテラン体力衰え緩和
      if (coaches.fitness) {
        const c = coaches.fitness;
        ensureCoachStats(c);
        const cRk = getStaffStatRank(c.stats.coaching);
        const fitChance = cRk === 'S' ? 0.60 : (cRk === 'A' ? 0.45 : (cRk === 'B' ? 0.30 : 0.18));
        if (age <= 26) {
          if (Math.random() < fitChance) dSta += 1;
        } else if (age >= 30 && dSta < 0) {
          if (Math.random() < fitChance * 0.60) dSta += 1;
        }
      }

      // 5. コーチ陣の若手育成(youthDev) ＆ 監督の育成手腕(development)・ランク補正
      const coachEff = getClubCoachingEffects(playerClub);
      if (age <= 22 && coachEff.youthDevBonus > 0 && Math.random() < coachEff.youthDevBonus) {
        if (pos === 'GK') dDef += 1;
        else { dAtk += 1; dDef += 1; }
      }
      if (playerClub.manager) {
        const mgrEff = getManagerRankEffects(playerClub.manager);
        if (age <= 22 && Math.random() < mgrEff.youthGrowthBonus) {
          dAtk += 1;
          dDef += 1;
        } else if (age <= 26 && mgrEff.allGrowthBonus > 0 && Math.random() < mgrEff.allGrowthBonus) {
          dAtk += 1;
        }
      }
    }
  }

  // 調子（form）・士気（morale）との成長連動（全クラブ共通）
  const pPos = player.primaryPosition || player.pos || 'CM';
  const formVal = getPlayerFormValue(player);
  const moraleVal = getPlayerMoraleValue(player);
  const recentRatings = Array.isArray(player.recentFormRatings) ? player.recentFormRatings : [];
  const recentAvgRating = recentRatings.length > 0
    ? (recentRatings.reduce((acc, v) => acc + v, 0) / recentRatings.length)
    : 0;
  if (age <= 26 && (formVal >= 80 || recentAvgRating >= 7.2)) {
    const boostProb = formVal >= 80 ? 0.55 : 0.35;
    if (Math.random() < boostProb) {
      if (pPos === 'GK') {
        dDef += 1;
      } else {
        const roll = Math.random();
        if (roll < 0.4) dAtk += 1;
        else if (roll < 0.8) dDef += 1;
        else dSta += 1;
      }
    }
  } else if (formVal <= 20 && moraleVal <= 45) {
    if (Math.random() < 0.55) {
      if (dAtk > -2) dAtk -= 1;
      if (dDef > -2) dDef -= 1;
    }
  }

  // 高OVR帯（80+）の収穫逓減（成長インフレ・全員99化を防止）＆下部CPUクラブの能力収束抑制
  const cpuDiv = !isPlayerClub && clubContext
    ? (typeof getClubDivision === 'function' ? getClubDivision(clubContext) : (clubContext.division || 'd1'))
    : 'd1';
  const applySoftCap = (delta, curVal) => {
    if (delta <= 0) return delta;
    if (!isPlayerClub && cpuDiv === 'd4') {
      if (curVal >= 51) return 0;
      if (curVal >= 47) return Math.min(1, Math.round(delta * 0.25));
      if (curVal >= 44) return Math.min(1, Math.round(delta * 0.50));
    } else if (!isPlayerClub && cpuDiv === 'd3') {
      if (curVal >= 58) return 0;
      if (curVal >= 54) return Math.min(1, Math.round(delta * 0.25));
      if (curVal >= 50) return Math.min(1, Math.round(delta * 0.55));
    } else if (!isPlayerClub && cpuDiv === 'd2') {
      if (curVal >= 66) return 0;
      if (curVal >= 61) return Math.min(1, Math.round(delta * 0.28));
      if (curVal >= 57) return Math.min(2, Math.round(delta * 0.55));
    }
    if (curVal >= 86) return Math.min(1, Math.round(delta * 0.25));
    if (curVal >= 81) return Math.min(2, Math.max(delta >= 2 ? 1 : 0, Math.round(delta * 0.45)));
    if (curVal >= 76) return Math.min(2, Math.max(1, Math.round(delta * 0.65)));
    return Math.min(4, delta);
  };
  const attrs = getPlayerFiveAttributes(player);
  const rawDeltas = {
    finishing: dAtk,
    dribbling: dAtk,
    passing: age >= 30 && dAtk < 0 ? Math.min(0, Math.round(dAtk * 0.55)) : dAtk,
    pace: age >= 30 && dSta < 0 ? dSta : Math.round((dSta * 0.65) + (dAtk * 0.35)),
    defending: dDef,
    stamina: dSta
  };
  const result = {};
  for (const k of PLAYER_ATTR_KEYS) {
    result[k] = applySoftCap(rawDeltas[k], attrs[k] || 70);
  }
  return result;
}

/**
 * 全選手共通の内部潜在能力（potentialCap / potential）を保証する（案A-1）
 * ユース出身・既存トップ選手・移籍市場選手・旧セーブデータすべてを同一基準で扱う
 */
function ensurePlayerPotential(player) {
  if (!player) return 75;
  const curOvr = typeof getPlayerOverallRating === 'function'
    ? getPlayerOverallRating(player)
    : 65;

  if (typeof player.potentialCap === 'number' && Number.isFinite(player.potentialCap)) {
    if (curOvr > player.potentialCap) player.potentialCap = Math.min(96, curOvr);
    return player.potentialCap;
  }

  // 選手IDから決定的な0〜1揺らぎ値を生成（ロード毎にブレない）
  const idStr = String(player.id || player.name || '0');
  let h = 2166136261;
  for (let i = 0; i < idStr.length; i++) {
    h ^= idStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const unitRand = ((h >>> 0) % 1000) / 1000;

  const explicitRank = player.potential || player.potentialGrade;
  let cap;
  if (explicitRank && ['S', 'A', 'B', 'C', 'D'].includes(explicitRank)) {
    const rankBounds = {
      S: [89, 95],
      A: [82, 88],
      B: [75, 81],
      C: [68, 74],
      D: [61, 67]
    };
    const [lo, hi] = rankBounds[explicitRank];
    const fromRank = Math.round(lo + (hi - lo) * unitRand);
    cap = Math.max(curOvr + (player.age <= 21 ? 3 : 0), fromRank);
    if (typeof player.potentialRating === 'number' && player.potentialRating > cap) {
      cap = Math.min(96, Math.round(player.potentialRating));
    }
  } else {
    const age = player.age || 24;
    const curve = typeof normalizeGrowthCurveId === 'function'
      ? normalizeGrowthCurveId(player.growthCurve || player.growthType)
      : (player.growthCurve || 'standard');
    let headroomMin = 0;
    let headroomMax = 1;
    if (age <= 17) { headroomMin = 10; headroomMax = 20; }
    else if (age <= 19) { headroomMin = 7; headroomMax = 16; }
    else if (age <= 21) { headroomMin = 5; headroomMax = 12; }
    else if (age <= 23) { headroomMin = 3; headroomMax = 8; }
    else if (age <= 25) { headroomMin = 1; headroomMax = 5; }
    else if (age <= 28 && curve === 'late_bloom') { headroomMin = 2; headroomMax = 5; }
    else if (age <= 27) { headroomMin = 0; headroomMax = 2; }

    if (curve === 'fragile_genius' || curve === 'early_fade') {
      headroomMax += 2;
    }
    const headroom = Math.round(headroomMin + (headroomMax - headroomMin) * unitRand);
    cap = clamp(curOvr + headroom, curOvr, 95);
    // 内部ランクも同期（UI表示は従来どおりユースのみ）
    if (cap >= 89) player.potential = 'S';
    else if (cap >= 82) player.potential = 'A';
    else if (cap >= 75) player.potential = 'B';
    else if (cap >= 68) player.potential = 'C';
    else player.potential = 'D';
  }

  player.potentialCap = clamp(Math.round(cap), Math.max(45, curOvr), 96);
  return player.potentialCap;
}

/**
 * ポテンシャルランク変更後に potentialCap を再計算・同期する
 */
function syncPlayerPotentialCap(player, { preserveHigher = false } = {}) {
  if (!player) return 75;
  const prevCap = (typeof player.potentialCap === 'number' && Number.isFinite(player.potentialCap)) ? player.potentialCap : null;
  delete player.potentialCap;
  const nextCap = ensurePlayerPotential(player);
  if (preserveHigher && prevCap !== null && prevCap > nextCap) {
    player.potentialCap = prevCap;
  }
  return player.potentialCap;
}

/**
 * ポジション別の成長配分ウェイト（6大能力）
 */
function getPositionGrowthWeights(pos) {
  const w = getPositionOvrWeights(pos);
  const out = {};
  for (const k of PLAYER_ATTR_KEYS) {
    const baseW = w[k] || 0;
    out[k] = pos === 'GK' && (k === 'finishing' || k === 'dribbling')
      ? 0.05
      : Number((0.25 + baseW * 3.2).toFixed(2));
  }
  return out;
}

/**
 * 内部成長ゲージ（growthProgress）へ6能力の小数点増分を加算し、1.0到達で即座に能力値へ反映
 */
function applyGrowthProgressDelta(player, attrDeltas) {
  if (!player || player.isRetired || !attrDeltas || typeof attrDeltas !== 'object') {
    return { changed: false, beforeOvr: 0, afterOvr: 0, deltas: {} };
  }
  const attrs = getPlayerFiveAttributes(player);
  if (!player.growthProgress || typeof player.growthProgress !== 'object') {
    player.growthProgress = {};
  }
  if (!player.seasonGrowthDelta || typeof player.seasonGrowthDelta !== 'object') {
    player.seasonGrowthDelta = {};
  }

  const beforeOvr = typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(player) : 65;
  if (typeof player.seasonGrowthDelta.startOvr !== 'number') {
    player.seasonGrowthDelta.startOvr = beforeOvr;
  }

  const applied = {};
  let changed = false;

  for (const key of PLAYER_ATTR_KEYS) {
    const delta = attrDeltas[key];
    if (!Number.isFinite(delta) || delta === 0) {
      applied[key] = 0;
      continue;
    }
    const nextProg = (player.growthProgress[key] || 0) + delta;
    let intChange = 0;
    if (nextProg >= 1.0) {
      intChange = Math.floor(nextProg);
      player.growthProgress[key] = Number((nextProg - intChange).toFixed(4));
    } else if (nextProg <= -1.0) {
      intChange = Math.ceil(nextProg);
      player.growthProgress[key] = Number((nextProg - intChange).toFixed(4));
    } else {
      player.growthProgress[key] = Number(nextProg.toFixed(4));
    }
    if (intChange !== 0) {
      const oldVal = attrs[key] || 50;
      const newVal = clamp(oldVal + intChange, 15, 99);
      const actual = newVal - oldVal;
      attrs[key] = newVal;
      player.seasonGrowthDelta[key] = (player.seasonGrowthDelta[key] || 0) + actual;
      applied[key] = actual;
      if (actual !== 0) changed = true;
    } else {
      applied[key] = 0;
    }
  }

  let afterOvr = beforeOvr;
  if (changed) {
    player.attributes = attrs;
    afterOvr = typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(player) : beforeOvr;
    player.lastDiff = {
      finishing: player.seasonGrowthDelta.finishing || 0,
      dribbling: player.seasonGrowthDelta.dribbling || 0,
      passing: player.seasonGrowthDelta.passing || 0,
      pace: player.seasonGrowthDelta.pace || 0,
      defending: player.seasonGrowthDelta.defending || 0,
      stamina: player.seasonGrowthDelta.stamina || 0,
      ovr: afterOvr - (player.seasonGrowthDelta.startOvr || beforeOvr)
    };
  }
  return { changed, beforeOvr, afterOvr, deltas: applied };
}

/**
 * 潜在上限（potentialCap）までの余地に応じた成長倍率
 */
function getPotentialHeadroomFactor(player, curOvr) {
  const cap = ensurePlayerPotential(player);
  const gap = cap - curOvr;
  if (gap >= 12) return 1.25;
  if (gap >= 6) return 1.05;
  if (gap >= 2) return 0.72;
  if (gap >= 1) return 0.40;
  if (gap === 0) return 0.02;
  return 0.0;
}

/**
 * 自クラブの月間OVR成長・変化を gameState.monthlyGrowthLog にマージ記録する（月次定例会表示用）
 */
function recordMonthlyPlayerGrowthEvent(entry) {
  if (typeof gameState === 'undefined' || !gameState || !entry || !entry.id) return;
  if (!Array.isArray(gameState.monthlyGrowthLog)) gameState.monthlyGrowthLog = [];
  const existing = gameState.monthlyGrowthLog.find(x => x && x.id === entry.id);
  if (existing) {
    existing.afterOvr = entry.afterOvr;
    existing.age = entry.age;
    existing.isYouth = Boolean(entry.isYouth);
    if (entry.source === 'match') existing.source = 'match';
  } else {
    gameState.monthlyGrowthLog.push({
      id: entry.id,
      name: entry.name,
      pos: entry.pos,
      age: entry.age,
      isYouth: Boolean(entry.isYouth),
      beforeOvr: entry.beforeOvr,
      afterOvr: entry.afterOvr,
      source: entry.source || 'training'
    });
  }
}

/**
 * 公式戦出場直後のリアルタイム実戦成長
 */
function applyPostMatchRealTimeGrowth(player, club, rating, goals = 0, assists = 0) {
  if (!player || player.isRetired || !club) return null;
  if (typeof rating !== 'number' || !Number.isFinite(rating)) return null;

  const age = player.age || 24;
  const curve = typeof normalizeGrowthCurveId === 'function'
    ? normalizeGrowthCurveId(player.growthCurve || player.growthType)
    : (player.growthCurve || 'standard');
  const maxGrowthAge = curve === 'late_bloom' ? 29 : (curve === 'steady_iron' ? 26 : 25);
  if (age > maxGrowthAge) return null;

  const curOvr = typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(player) : 65;
  const potFactor = getPotentialHeadroomFactor(player, curOvr);
  const ageFactor = age <= 19 ? 1.35 : (age <= 22 ? 1.10 : (age <= 24 ? 0.80 : 0.55));
  const perfBonus = Math.max(0, (rating - 6.0) * 0.045) + (goals * 0.028) + (assists * 0.020);
  const baseExp = (0.045 + perfBonus) * ageFactor * potFactor;

  const isPlayerClub = Boolean(club.isPlayer);
  const divKey = !isPlayerClub && typeof getClubDivision === 'function' ? getClubDivision(club) : 'd1';
  let divScale = 1.0;
  if (!isPlayerClub) {
    if (divKey === 'd4') {
      if (curOvr >= 51) divScale = 0.08;
      else if (curOvr >= 47) divScale = 0.25;
      else divScale = 0.55;
    } else if (divKey === 'd3') {
      if (curOvr >= 58) divScale = 0.10;
      else if (curOvr >= 54) divScale = 0.30;
      else divScale = 0.60;
    } else if (divKey === 'd2') {
      if (curOvr >= 66) divScale = 0.12;
      else if (curOvr >= 61) divScale = 0.35;
      else divScale = 0.68;
    } else if (curOvr >= 78) {
      divScale = 0.45;
    } else if (curOvr >= 73) {
      divScale = 0.70;
    }
  } else {
    // 自クラブにも高OVR帯の成長減衰を適用し、全員OVR90+への過剰インフレを防ぐ
    if (curOvr >= 88) divScale = 0.18;
    else if (curOvr >= 83) divScale = 0.35;
    else if (curOvr >= 78) divScale = 0.55;
  }

  const w = getPositionGrowthWeights(player.primaryPosition || player.pos || 'CM');
  const matchDeltas = {};
  for (const k of PLAYER_ATTR_KEYS) {
    matchDeltas[k] = baseExp * (w[k] || 0.5) * divScale;
  }
  const res = applyGrowthProgressDelta(player, matchDeltas);

  if (isPlayerClub && res.changed && res.afterOvr !== res.beforeOvr) {
    recordMonthlyPlayerGrowthEvent({
      id: player.id,
      name: player.name,
      pos: player.primaryPosition || player.pos || 'CM',
      age: player.age,
      isYouth: false,
      beforeOvr: res.beforeOvr,
      afterOvr: res.afterOvr,
      source: 'match'
    });
    if (res.afterOvr > res.beforeOvr && typeof addDailyLog === 'function' && !(typeof isFastForwardingSeason !== 'undefined' && isFastForwardingSeason)) {
      addDailyLog(`【実戦成長】${player.pos} ${player.name}（${player.age}歳）が試合経験で成長しました（OVR ${res.beforeOvr} → ${res.afterOvr}）`);
    }
  }
  return res;
}

/**
 * 毎月1日のトレーニングによるリアルタイム成長（トップチーム＆ユース全員）
 */
function applyMonthlyRealTimeGrowthForClub(club, isPlayerClub = false) {
  if (!club) return { topLevelUps: [], youthLevelUps: [] };
  const topLevelUps = [];
  const youthLevelUps = [];

  // 1. トップチーム選手の月次トレーニング成長・ベテラン緩やか減衰
  for (const p of (club.players || [])) {
    if (!p || p.isRetired) continue;
    // 長期負傷中はトレーニング成長停止（軽傷は通常通り）
    if ((p.injuryDays || 0) >= 21 || (p.injuryWeeks || 0) >= 3) continue;

    ensurePlayerPotential(p);
    const curOvr = typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(p) : 65;
    const annual = computeStatGrowth(p, isPlayerClub, club);
    const potFactor = getPotentialHeadroomFactor(p, curOvr);
    const w = getPositionGrowthWeights(p.primaryPosition || p.pos || 'CM');
    const isLoanedOut = Boolean(p.loanStatus && p.loanStatus.isLoanOut);

    // 成長期は年間トレーニング分（約65%）を12分割、レンタル組は実戦相当を上乗せ、衰えは12分割で緩やかに進行
    const scaleDelta = (val, weight) => {
      if (val > 0) {
        const trainShare = isLoanedOut ? 1.05 : 0.65;
        return (val / 12) * trainShare * potFactor * weight;
      }
      if (val < 0) {
        return (val / 12) * Math.max(0.75, weight);
      }
      return 0;
    };

    const monthlyDeltas = {};
    for (const k of PLAYER_ATTR_KEYS) {
      monthlyDeltas[k] = scaleDelta(annual[k] || 0, w[k] || 0.5);
    }
    const res = applyGrowthProgressDelta(p, monthlyDeltas);
    if (res.changed && res.afterOvr !== res.beforeOvr) {
      if (isPlayerClub) {
        recordMonthlyPlayerGrowthEvent({
          id: p.id,
          name: p.name,
          pos: p.primaryPosition || p.pos || 'CM',
          age: p.age,
          isYouth: false,
          beforeOvr: res.beforeOvr,
          afterOvr: res.afterOvr,
          source: 'training'
        });
      }
      if (res.afterOvr > res.beforeOvr) {
        topLevelUps.push({ name: p.name, pos: p.pos, age: p.age, beforeOvr: res.beforeOvr, afterOvr: res.afterOvr });
      }
    }
  }

  // 2. ユースチーム選手の月次アカデミー成長（施設・コーチ連動＋ポジション配分＋頭打ちキャップ）
  if (Array.isArray(club.youthSquad) && club.youthSquad.length > 0) {
    const trainingLv = isPlayerClub && gameState && gameState.facilities ? (gameState.facilities.training || 1) : 2;
    const trainEff = isPlayerClub && typeof getFacilityConditionEfficiency === 'function' ? getFacilityConditionEfficiency('training') : 1.0;
    const facilityMult = Math.min(1.22, 1.0 + (trainingLv - 1) * 0.028 * trainEff);
    let coachMult = 1.0;
    if (isPlayerClub && typeof getClubCoachingEffects === 'function') {
      const ce = getClubCoachingEffects(club);
      coachMult = 1.0 + Math.min(0.16, (ce.youthDevBonus || 0) * 0.40);
    }
    const topReadyThreshold = typeof getYouthTopTeamReadyThreshold === 'function'
      ? getYouthTopTeamReadyThreshold(club)
      : 66;

    for (const yp of club.youthSquad) {
      if (!yp || yp.isRetired) continue;
      const cap = ensurePlayerPotential(yp);
      const curOvr = typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(yp) : 50;
      const potRank = yp.potential || yp.potentialGrade || 'B';
      const annualBaseByPot = { S: 2.8, A: 2.2, B: 1.6, C: 1.1, D: 0.7 };
      const annualBase = annualBaseByPot[potRank] || 1.6;

      // 14〜16歳はやや伸びが良く、トップ水準（または最大72）を超えるとアカデミーのままでは頭打ちになる
      const ageMult = yp.age <= 16 ? 1.05 : (yp.age <= 18 ? 0.92 : 0.70);
      const academySoftCap = Math.min(72, Math.max(topReadyThreshold + 2, Math.round(cap * 0.80)));
      const academyCapMult = curOvr >= academySoftCap ? 0.25 : (curOvr >= academySoftCap - 3 ? 0.60 : 1.0);
      const potFactor = getPotentialHeadroomFactor(yp, curOvr);

      const monthlyBase = (annualBase / 12) * ageMult * facilityMult * coachMult * academyCapMult * potFactor;
      const w = getPositionGrowthWeights(yp.primaryPosition || yp.pos || 'CM');
      const youthDeltas = {};
      for (const k of PLAYER_ATTR_KEYS) {
        youthDeltas[k] = monthlyBase * (w[k] || 0.5);
      }
      const res = applyGrowthProgressDelta(yp, youthDeltas);
      if (res.changed && res.afterOvr !== res.beforeOvr) {
        if (isPlayerClub) {
          recordMonthlyPlayerGrowthEvent({
            id: yp.id,
            name: yp.name,
            pos: yp.primaryPosition || yp.pos || 'CM',
            age: yp.age,
            isYouth: true,
            beforeOvr: res.beforeOvr,
            afterOvr: res.afterOvr,
            source: 'youth'
          });
        }
        if (res.afterOvr > res.beforeOvr) {
          youthLevelUps.push({ name: yp.name, pos: yp.pos, age: yp.age, beforeOvr: res.beforeOvr, afterOvr: res.afterOvr });
        }
      }
    }
  }

  return { topLevelUps, youthLevelUps };
}

/**
 * 33歳以上の選手の現役引退判定
 */
function shouldPlayerRetire(player, divKey = null) {
  if (!player) return false;
  if (player.retirementStatus === 'persuaded') return false;
  if (player.retirementStatus === 'accepted') return true;
  const ovr = typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(player) : 60;
  // 極端な低OVRで衰えきった選手の長期滞留を防止
  if ((player.age || 25) >= 28 && ovr <= 34) return true;
  const minFloorByDiv = { d1: 52, d2: 45, d3: 40, d4: 35 };
  const floorOvr = divKey && minFloorByDiv[divKey] ? minFloorByDiv[divKey] : 42;
  if ((player.age || 25) >= 31 && ovr < floorOvr && Math.random() < 0.60) return true;
  const isGk = (player.pos === 'GK' || player.primaryPosition === 'GK');
  if (isGk) {
    if (player.age < 35) return false;
  } else if (player.age < 33) {
    return false;
  }
  let baseProb = 0.28;
  if (isGk) {
    if (player.age === 35) baseProb = 0.22;
    else if (player.age === 36) baseProb = 0.35;
    else if (player.age === 37) baseProb = 0.50;
    else if (player.age === 38) baseProb = 0.65;
    else if (player.age >= 39) baseProb = 0.85;
  } else {
    if (player.age === 34) baseProb = 0.45;
    else if (player.age === 35) baseProb = 0.65;
    else if (player.age >= 36) baseProb = 0.85;
  }
  if (ovr < floorOvr + 4) baseProb += 0.18;

  const normCurve = typeof normalizeGrowthCurveId === 'function' ? normalizeGrowthCurveId(player.growthCurve) : player.growthCurve;
  if (normCurve === 'late_bloom' || normCurve === 'steady_iron') baseProb -= 0.15;
  if (normCurve === 'early_fade') baseProb += 0.15;
  if (normCurve === 'fragile_genius') baseProb += 0.10;

  return Math.random() < clamp(baseProb, 0.05, 0.98);
}

/**
 * シーズン中の現役引退相談（検討）対象スコア・確率を算出
 * 年齢が上がるほど確率が上がり、出場機会や市場価値は年齢に応じて優先度と確率を調整する
 */
function calculateRetirementConsultationScore(player, club = null) {
  if (!player || player.isRetired || (player.age || 0) < 33) {
    return { eligible: false, prob: 0, priority: 0 };
  }
  if (player.loanStatus && (player.loanStatus.isLoan || player.loanStatus.isLoanOut)) {
    return { eligible: false, prob: 0, priority: 0 };
  }
  if (player.retirementStatus) {
    return { eligible: false, prob: 0, priority: 0 };
  }

  const age = Number(player.age || 33);
  let prob = 0.26;
  if (age === 34) prob = 0.42;
  else if (age === 35) prob = 0.62;
  else if (age >= 36) prob = 0.84 + Math.min(0.10, (age - 36) * 0.04);

  const normCurve = typeof normalizeGrowthCurveId === 'function' ? normalizeGrowthCurveId(player.growthCurve) : player.growthCurve;
  if (normCurve === 'late_bloom' || normCurve === 'steady_iron') prob -= 0.12;
  if (normCurve === 'early_fade') prob += 0.12;
  if (normCurve === 'fragile_genius') prob += 0.08;

  const prevPersuaded = Number(player.persuadedRetirementCount || 0);
  prob += prevPersuaded * 0.18;

  const apps = Number(player.appearances || 0);
  const activeStarter = Boolean(player.isStarter) || apps >= 12;
  const mv = typeof calculatePlayerMarketValue === 'function' ? Number(calculatePlayerMarketValue(player) || 0) : 0;
  const highValue = mv >= 5000;
  const midValue = mv >= 1800;

  let priority = (age - 32) * 18 + prevPersuaded * 12;

  if (age <= 34) {
    // 33〜34歳で出場機会が多い・価値が残る選手は「まだやれる」ため確率はやや抑えつつ、相談対象としての優先度を上げる
    if (activeStarter) {
      prob -= 0.08;
      priority += 32;
    }
    if (highValue) {
      prob -= 0.06;
      priority += 28;
    } else if (midValue) {
      priority += 14;
    }
  } else {
    // 35歳以降は年齢上昇に応じて確率も上がり、主力・有価値選手ほど重要な決断対象として優先度を高くする
    prob += Math.min(0.12, (age - 34) * 0.05);
    if (activeStarter) priority += 26 + (age - 34) * 6;
    if (highValue) priority += 24 + (age - 34) * 5;
    else if (midValue) priority += 12;
  }

  return {
    eligible: true,
    prob: clamp(prob, 0.08, 0.96),
    priority
  };
}

/**
 * 現役引退を検討している選手の引き留め成功率（0.10〜0.92）を算出
 */
function calculateRetirementPersuasionChance(player, club = null) {
  if (!player) return 0.5;
  const age = Number(player.age || 33);
  let chance = 0.72;
  if (age === 34) chance = 0.58;
  else if (age === 35) chance = 0.42;
  else if (age >= 36) chance = 0.24 - Math.min(0.08, (age - 36) * 0.04);

  if (player.isStarter || (player.appearances || 0) >= 12) chance += 0.12;
  if ((player.morale || 70) >= 80) chance += 0.08;
  if (club) {
    let actualRank = typeof club.rank === 'number' && club.rank > 0 ? club.rank : 0;
    if (!actualRank && typeof getClubDivision === 'function' && typeof getLeagueClubsByDivision === 'function') {
      const divList = getLeagueClubsByDivision(getClubDivision(club)) || [];
      const sortedDiv = [...divList].sort((a, b) => (b.pts || 0) - (a.pts || 0) || (b.gd || 0) - (a.gd || 0) || (b.gf || 0) - (a.gf || 0));
      const foundIdx = sortedDiv.findIndex(c => c && c.id === club.id);
      if (foundIdx !== -1) actualRank = foundIdx + 1;
    }
    const targetR = (club.boardExpectations && club.boardExpectations.targetRank) || club.targetRank || 10;
    if (actualRank > 0 && actualRank <= targetR) {
      chance += 0.06;
    }
  }
  const prevPersuaded = Number(player.persuadedRetirementCount || 0);
  chance -= prevPersuaded * 0.25;

  return clamp(chance, 0.10, 0.92);
}

// ==========================================================================
// 8. リアルシミュレーション拡張ドメインロジック（規律・霧スカウト・連携・PSR・心理・理事会）
// ==========================================================================

/**
 * 成長型・ポジション・特徴から選手の怪我しやすさ（10〜96）を生成
 */
function generatePlayerInjuryProneness(growthCurve, pos = 'CM', traits = []) {
  const normCurve = typeof normalizeGrowthCurveId === 'function' ? normalizeGrowthCurveId(growthCurve) : (growthCurve || 'standard');
  let val;
  if (normCurve === 'fragile_genius') {
    val = randInt(78, 96);
  } else if (normCurve === 'steady_iron') {
    val = randInt(10, 24);
  } else if (normCurve === 'early_fade') {
    val = randInt(42, 68);
  } else if (normCurve === 'early_long') {
    val = randInt(24, 52);
  } else if (normCurve === 'late_bloom') {
    val = randInt(22, 50);
  } else {
    val = randInt(20, 74);
  }

  if (pos === 'GK') {
    val -= 6;
  }
  if (Array.isArray(traits) && traits.includes('無尽蔵のスタミナ') && normCurve !== 'fragile_genius') {
    val -= 6;
  }

  if (normCurve === 'fragile_genius') {
    return clamp(Math.round(val), 76, 96);
  }
  if (normCurve === 'steady_iron') {
    return clamp(Math.round(val), 10, 26);
  }
  return clamp(Math.round(val), 10, 96);
}

/**
 * 既存・旧セーブ選手の怪我しやすさ（injuryProneness）を後方互換補完＆成長型と整合
 */
function ensurePlayerInjuryProneness(player) {
  if (!player) return 50;
  const normCurve = typeof normalizeGrowthCurveId === 'function'
    ? normalizeGrowthCurveId(player.growthCurve || player.growthType)
    : (player.growthCurve || 'standard');

  const hasMajorInj = Boolean(player.injuryHistory && player.injuryHistory.majorInjuryCount > 0);
  if (typeof player.injuryProneness === 'number' && !Number.isNaN(player.injuryProneness)) {
    if (normCurve === 'fragile_genius') {
      player.injuryProneness = clamp(Math.round(player.injuryProneness), 76, 96);
    } else if (normCurve === 'steady_iron' && !hasMajorInj) {
      player.injuryProneness = clamp(Math.round(player.injuryProneness), 10, 26);
    } else {
      player.injuryProneness = clamp(Math.round(player.injuryProneness), 10, 96);
    }
    return player.injuryProneness;
  }

  const keyStr = `${player.id || ''}_${player.name || ''}`;
  let hash = 0;
  for (let i = 0; i < keyStr.length; i++) {
    hash = ((hash * 31) + keyStr.charCodeAt(i)) | 0;
  }
  const unit = (Math.abs(hash) % 1000) / 999;

  let minR = 20;
  let maxR = 74;
  if (normCurve === 'fragile_genius') {
    minR = 78; maxR = 96;
  } else if (normCurve === 'steady_iron') {
    minR = 10; maxR = 24;
  } else if (normCurve === 'early_fade') {
    minR = 42; maxR = 68;
  } else if (normCurve === 'early_long') {
    minR = 24; maxR = 52;
  } else if (normCurve === 'late_bloom') {
    minR = 22; maxR = 50;
  }

  let val = Math.round(minR + unit * (maxR - minR));
  const pos = player.primaryPosition || player.pos || 'CM';
  if (pos === 'GK') val -= 6;
  if (Array.isArray(player.traits) && player.traits.includes('無尽蔵のスタミナ') && normCurve !== 'fragile_genius') {
    val -= 6;
  }

  if (normCurve === 'fragile_genius') {
    player.injuryProneness = clamp(val, 76, 96);
  } else if (normCurve === 'steady_iron') {
    player.injuryProneness = clamp(val, 10, 26);
  } else {
    player.injuryProneness = clamp(val, 10, 96);
  }
  return player.injuryProneness;
}

/**
 * 選手の怪我しやすさランク・表示色・発生確率倍率を取得
 */
function getInjuryPronenessInfo(player) {
  const score = ensurePlayerInjuryProneness(player);
  if (score >= 75) {
    return {
      score,
      level: 'very_high',
      label: '非常に高い',
      color: '#ef4444',
      riskMultiplier: Number((2.4 + (score - 75) * 0.04).toFixed(2))
    };
  }
  if (score >= 60) {
    return {
      score,
      level: 'high',
      label: 'やや高い',
      color: '#f97316',
      riskMultiplier: Number((1.55 + (score - 60) * 0.04).toFixed(2))
    };
  }
  if (score >= 38) {
    return {
      score,
      level: 'normal',
      label: '標準',
      color: '#94a3b8',
      riskMultiplier: Number((0.85 + (score - 38) * 0.025).toFixed(2))
    };
  }
  if (score >= 25) {
    return {
      score,
      level: 'low',
      label: '低い',
      color: '#38bdf8',
      riskMultiplier: Number((0.55 + (score - 25) * 0.02).toFixed(2))
    };
  }
  return {
    score,
    level: 'iron',
    label: '極めて低い',
    color: '#2ecc71',
    riskMultiplier: Number((0.35 + (score - 10) * 0.013).toFixed(2))
  };
}

/**
 * 怪我しやすさ（injuryProneness）から年間平均稼働率係数を算出
 * 高い選手（ガラスの天才等）は年間出場ペースが明確に下がり、鉄人系は安定して高稼働になる
 */
function getInjuryAvailabilityFactor(scoreOrPlayer) {
  let score = 50;
  if (typeof scoreOrPlayer === 'number' && !Number.isNaN(scoreOrPlayer)) {
    score = clamp(Math.round(scoreOrPlayer), 10, 96);
  } else if (scoreOrPlayer && typeof scoreOrPlayer === 'object') {
    score = ensurePlayerInjuryProneness(scoreOrPlayer);
  }
  if (score >= 75) {
    // 非常に高い（75..96）: 0.72 .. 0.58（離脱シーズンが多く年平均20〜30試合ペース）
    return Number((0.72 - ((score - 75) / 21) * 0.14).toFixed(3));
  }
  if (score >= 60) {
    // やや高い（60..74）: 0.86 .. 0.76
    return Number((0.86 - ((score - 60) / 15) * 0.10).toFixed(3));
  }
  if (score >= 38) {
    // 標準（38..59）: 1.00 .. 0.94
    return Number((1.00 - ((score - 38) / 22) * 0.06).toFixed(3));
  }
  // 低い・極めて低い（10..37）: 1.02 .. 1.08（鉄人系の安定稼働）
  return Number((1.02 + ((38 - score) / 28) * 0.06).toFixed(3));
}

/**
 * 4段階の現実準拠・負傷重症度テーブル
 */
const INJURY_SEVERITY_TABLE = {
  1: {
    grade: 1,
    label: '軽傷',
    minDays: 3,
    maxDays: 10,
    diagnoses: ['打撲', 'ふくらはぎの張り', '太ももの張り', '足首の軽度ねんざ', '筋肉疲労'],
    specialistBaseCostK: 0
  },
  2: {
    grade: 2,
    label: '中傷',
    minDays: 14,
    maxDays: 42,
    diagnoses: ['ハムストリング肉離れ', '内転筋損傷', '足首靭帯損傷', '大腿四頭筋損傷', '鼠径部痛'],
    specialistBaseCostK: 400
  },
  3: {
    grade: 3,
    label: '重傷',
    minDays: 60,
    maxDays: 120,
    diagnoses: ['半月板損傷', '重度ハムストリング断裂', '中足骨骨折', '膝内側側副靭帯損傷', '肩関節脱臼'],
    specialistBaseCostK: 900
  },
  4: {
    grade: 4,
    label: '超長期',
    minDays: 150,
    maxDays: 240,
    diagnoses: ['前十字靭帯断裂', 'アキレス腱断裂', '脛骨疲労骨折'],
    specialistBaseCostK: 1500
  }
};

/**
 * 選手の負傷履歴オブジェクトを補完
 */
function ensurePlayerInjuryHistory(player) {
  if (!player) return null;
  if (!player.injuryHistory || typeof player.injuryHistory !== 'object') {
    player.injuryHistory = {
      seasonInjuryDays: 0,
      prevSeasonInjuryDays: 0,
      seasonGrade2PlusCount: 0,
      majorInjuryCount: 0,
      lastMajorInjurySeason: null
    };
  } else {
    const h = player.injuryHistory;
    if (typeof h.seasonInjuryDays !== 'number' || Number.isNaN(h.seasonInjuryDays)) h.seasonInjuryDays = 0;
    if (typeof h.prevSeasonInjuryDays !== 'number' || Number.isNaN(h.prevSeasonInjuryDays)) h.prevSeasonInjuryDays = 0;
    if (typeof h.seasonGrade2PlusCount !== 'number' || Number.isNaN(h.seasonGrade2PlusCount)) h.seasonGrade2PlusCount = 0;
    if (typeof h.majorInjuryCount !== 'number' || Number.isNaN(h.majorInjuryCount)) h.majorInjuryCount = 0;
    if (h.lastMajorInjurySeason === undefined) h.lastMajorInjurySeason = null;
  }
  if (player.injuryType === undefined) player.injuryType = null;
  if (typeof player.injuryGrade !== 'number') player.injuryGrade = 0;
  if (typeof player.injuryInitialDays !== 'number') player.injuryInitialDays = 0;
  if (typeof player.injurySpecialistUsed !== 'boolean') player.injurySpecialistUsed = false;
  return player.injuryHistory;
}

/**
 * 状況（公式戦/練習/代表）・疲労度・怪我体質から負傷の程度（Grade 1〜4）と診断名・日数を抽選
 */
function rollInjurySeverityAndDetails(player, context = {}) {
  const source = context.source || 'match';
  const fatigue = player && typeof player.fatigue === 'number' ? player.fatigue : 30;
  const score = player ? ensurePlayerInjuryProneness(player) : 50;
  const divKey = context.division || (typeof getPlayerDivision === 'function' ? getPlayerDivision() : 'd1');
  const divScaleMap = { d4: 0.35, d3: 0.55, d2: 0.80, d1: 1.0 };
  const divScale = divScaleMap[divKey] || 1.0;

  // 実データ疫学モデル（SEASON_OPS_MODEL.injuryModel）による部位別抽選＋対数正規離脱日数
  const opsInj = (typeof SEASON_OPS_MODEL !== 'undefined' && SEASON_OPS_MODEL && SEASON_OPS_MODEL.injuryModel && Array.isArray(SEASON_OPS_MODEL.injuryModel.types))
    ? SEASON_OPS_MODEL.injuryModel
    : null;

  if (opsInj && opsInj.types.length > 0) {
    const pos = (player && (player.primaryPosition || player.pos)) || 'CM';
    const age = (player && typeof player.age === 'number') ? player.age : 25;
    const posMuscleMult = (opsInj.positionMuscleRisk && typeof opsInj.positionMuscleRisk[pos] === 'number')
      ? opsInj.positionMuscleRisk[pos]
      : 1.0;
    const ageKey = age <= 22 ? 'under22' : (age <= 28 ? 'prime23_28' : (age <= 31 ? 'age29_31' : (age <= 34 ? 'age32_34' : 'age35Plus')));
    const ageMult = (opsInj.ageRiskCurve && typeof opsInj.ageRiskCurve[ageKey] === 'number')
      ? opsInj.ageRiskCurve[ageKey]
      : 1.0;
    const prevTypeId = (player && player.injuryHistory && player.injuryHistory.lastInjuryTypeId) || null;
    const recurMult = Number(opsInj.recurrenceSameTypeMult) || 1.45;
    const severeShift = context.isPreseason
      ? 0.45
      : (1.0 + Math.max(0, (fatigue - 50) * 0.012) + Math.max(0, (score - 55) * 0.010));

    let totalW = 0;
    const weighted = opsInj.types.map(t => {
      let w = Math.max(0.005, Number(t.share) || 0.05);
      if (t.isMuscle) w *= posMuscleMult * ageMult;
      if (t.grade >= 3) w *= severeShift;
      if (prevTypeId && prevTypeId === t.id) w *= recurMult;
      totalW += w;
      return { t, w };
    });

    let r = Math.random() * totalW;
    let picked = weighted[0].t;
    for (const item of weighted) {
      r -= item.w;
      if (r <= 0) { picked = item.t; break; }
    }

    // 対数正規分布から離脱日数をサンプリング（軽症が多く稀に長期化する現実の偏りを再現）
    const u1 = Math.max(1e-7, Math.random());
    const u2 = Math.random();
    const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
    const rawDays = Math.round(Math.exp((picked.logMean || 2.5) + z * (picked.logStd || 0.42)));
    const days = clamp(rawDays, picked.minDays || 3, picked.maxDays || 240);
    const weeks = Math.max(1, Math.ceil(days / 7));
    const specialistCostK = (picked.specialistBaseCostK || 0) > 0
      ? Math.max(100, Math.round((picked.specialistBaseCostK * divScale) / 50) * 50)
      : 0;

    if (player && player.injuryHistory) {
      player.injuryHistory.lastInjuryTypeId = picked.id;
    }

    return {
      grade: picked.grade || 1,
      label: picked.label || '軽傷',
      diagnosis: picked.diagnosis || '負傷',
      injuryTypeId: picked.id,
      days,
      weeks,
      specialistCostK
    };
  }

  let weights = source === 'intl'
    ? [0.58, 0.34, 0.07, 0.01]
    : [0.55, 0.33, 0.09, 0.03];

  if (context.isPreseason) {
    weights = [0.70, 0.25, 0.045, 0.005];
  } else {
    let shift = 0;
    if (fatigue >= 65) shift += 0.06;
    else if (fatigue >= 50) shift += 0.03;
    if (score >= 75) shift += 0.06;
    else if (score >= 60) shift += 0.03;
    shift = Math.min(0.12, shift);
    if (shift > 0) {
      weights = [
        Math.max(0.35, weights[0] - shift),
        weights[1] + shift * 0.60,
        weights[2] + shift * 0.28,
        weights[3] + shift * 0.12
      ];
    }
  }

  const totalW = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * totalW;
  let grade = 1;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0) {
      grade = i + 1;
      break;
    }
  }

  const def = INJURY_SEVERITY_TABLE[grade] || INJURY_SEVERITY_TABLE[1];
  const days = randInt(def.minDays, def.maxDays);
  const weeks = Math.max(1, Math.ceil(days / 7));
  const diagList = def.diagnoses || ['負傷'];
  const diagnosis = diagList[randInt(0, diagList.length - 1)];

  const specialistCostK = def.specialistBaseCostK > 0
    ? Math.max(100, Math.round((def.specialistBaseCostK * divScale) / 50) * 50)
    : 0;

  return {
    grade: def.grade,
    label: def.label,
    diagnosis,
    days,
    weeks,
    specialistCostK
  };
}

/**
 * 選手に負傷を適用し、負傷歴・能力変動・怪我しやすさ上昇を反映
 */
function applyPlayerInjury(player, injurySpec, options = {}) {
  if (!player || !injurySpec) return null;
  const hist = ensurePlayerInjuryHistory(player);
  const grade = Number(injurySpec.grade || 1);
  const specialistUsed = Boolean(options.specialistUsed && grade >= 2);

  const rawDays = Math.max(1, Number(injurySpec.days || 7));
  const finalDays = specialistUsed
    ? Math.max(3, Math.round(rawDays * 0.75))
    : rawDays;
  const finalWeeks = Math.max(1, Math.ceil(finalDays / 7));

  player.injuryDays = finalDays;
  player.injuryWeeks = finalWeeks;
  player.injuryType = injurySpec.diagnosis || '負傷';
  player.injuryGrade = grade;
  player.injuryInitialDays = finalDays;
  player.injurySpecialistUsed = specialistUsed;
  if (!player.isStarter) {
    player.isBench = false;
  }

  hist.seasonInjuryDays += finalDays;
  if (grade >= 2) {
    hist.seasonGrade2PlusCount += 1;
  }
  const curSeason = (typeof gameState !== 'undefined' && gameState && gameState.season) ? gameState.season : 1;
  if (grade >= 3) {
    hist.majorInjuryCount += 1;
    hist.lastMajorInjurySeason = curSeason;
  }

  const oldOvr = typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(player) : 70;
  const age = typeof player.age === 'number' ? player.age : 25;
  const pos = String(player.primaryPosition || player.pos || 'CM').toUpperCase();
  const isDefensivePos = ['GK', 'CB', 'LB', 'RB', 'SB', 'DM'].includes(pos);

  let staDrop = 0;
  let primaryDrop = 0;
  let paceDrop = 0;
  let driDrop = 0;
  let proneGain = 0;

  if (grade === 2) {
    if (!specialistUsed && (age >= 28 || hist.seasonGrade2PlusCount >= 2) && Math.random() < 0.45) {
      staDrop = 1;
      paceDrop = 1;
    }
    if (hist.seasonGrade2PlusCount >= 2) {
      proneGain = specialistUsed ? 1 : randInt(1, 2);
    }
  } else if (grade === 3) {
    staDrop = (specialistUsed || age <= 23) ? 1 : randInt(1, 2);
    paceDrop = staDrop;
    primaryDrop = (specialistUsed && age <= 23) ? 0 : 1;
    proneGain = specialistUsed ? randInt(1, 3) : randInt(3, 6);
  } else if (grade >= 4) {
    staDrop = specialistUsed ? randInt(1, 2) : randInt(2, 3);
    primaryDrop = specialistUsed ? 1 : randInt(1, 2);
    paceDrop = specialistUsed ? randInt(1, 2) : randInt(2, 4);
    driDrop = specialistUsed ? 1 : randInt(1, 2);
    proneGain = specialistUsed ? randInt(4, 6) : randInt(8, 12);
  }

  const attrs = typeof getPlayerFiveAttributes === 'function' ? getPlayerFiveAttributes(player) : player.attributes;
  const prevSta = (attrs && typeof attrs.stamina === 'number') ? attrs.stamina : 50;
  const prevPace = (attrs && typeof attrs.pace === 'number') ? attrs.pace : 50;
  const prevDef = (attrs && typeof attrs.defending === 'number') ? attrs.defending : 50;
  const prevFin = (attrs && typeof attrs.finishing === 'number') ? attrs.finishing : 50;

  if (attrs && typeof attrs === 'object') {
    player.attributes = attrs;
    if (staDrop > 0 && typeof attrs.stamina === 'number') {
      attrs.stamina = clamp(attrs.stamina - staDrop, 25, 99);
    }
    if (paceDrop > 0 && typeof attrs.pace === 'number') {
      attrs.pace = clamp(attrs.pace - paceDrop, 25, 99);
    }
    if (driDrop > 0 && typeof attrs.dribbling === 'number') {
      attrs.dribbling = clamp(attrs.dribbling - driDrop, 25, 99);
    }
    if (primaryDrop > 0) {
      if (isDefensivePos && typeof attrs.defending === 'number') {
        attrs.defending = clamp(attrs.defending - primaryDrop, 25, 99);
      } else if (!isDefensivePos && typeof attrs.finishing === 'number') {
        attrs.finishing = clamp(attrs.finishing - primaryDrop, 25, 99);
      }
    }
  }

  const prevProne = ensurePlayerInjuryProneness(player);
  if (proneGain > 0) {
    player.injuryProneness = clamp(prevProne + proneGain, 10, 96);
  }

  const newOvr = typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(player) : oldOvr;
  if (typeof player.ovr === 'number') {
    player.ovr = newOvr;
  }

  const aftermath = {
    grade,
    finalDays,
    finalWeeks,
    specialistUsed,
    oldOvr,
    newOvr,
    ovrDelta: newOvr - oldOvr,
    staDelta: ((attrs && attrs.stamina) || 50) - prevSta,
    paceDelta: ((attrs && attrs.pace) || 50) - prevPace,
    defDelta: ((attrs && attrs.defending) || 50) - prevDef,
    finDelta: ((attrs && attrs.finishing) || 50) - prevFin,
    proneDelta: (player.injuryProneness || prevProne) - prevProne
  };
  player.lastInjuryAftermath = aftermath;
  return aftermath;
}

/**
 * 現在の負傷離脱状態と過去の負傷歴に基づく市場価値補正倍率（0.45〜1.00）を算出
 */
function getInjuryMarketValueMultiplier(player) {
  if (!player) return 1.0;
  let activeMult = 1.0;
  const days = (typeof player.injuryDays === 'number' && player.injuryDays > 0)
    ? player.injuryDays
    : ((player.injuryWeeks || 0) * 7);

  if (days > 10 && days <= 45) {
    const t = clamp((days - 10) / 35, 0, 1);
    activeMult = 0.92 - t * 0.07; // 0.92 .. 0.85
  } else if (days > 45 && days <= 120) {
    const t = clamp((days - 45) / 75, 0, 1);
    activeMult = 0.80 - t * 0.10; // 0.80 .. 0.70
  } else if (days > 120) {
    const t = clamp((days - 120) / 120, 0, 1);
    activeMult = 0.65 - t * 0.10; // 0.65 .. 0.55
  }

  const h = (player.injuryHistory && typeof player.injuryHistory === 'object') ? player.injuryHistory : null;
  let histMult = 1.0;
  if (h) {
    const recentDays = (h.seasonInjuryDays || 0) + (h.prevSeasonInjuryDays || 0);
    const majorCnt = h.majorInjuryCount || 0;
    if (recentDays >= 180 || majorCnt >= 2) {
      histMult = 0.80;
    } else if (recentDays >= 100 || majorCnt >= 1) {
      histMult = 0.88;
    } else if (recentDays >= 60) {
      histMult = 0.94;
    }
  }

  const prone = (typeof player.injuryProneness === 'number' && !Number.isNaN(player.injuryProneness))
    ? player.injuryProneness
    : 50;
  if (prone >= 75) {
    histMult *= 0.95;
  }

  return Number(clamp(activeMult * histMult, 0.45, 1.00).toFixed(3));
}

/**
 * シーズン終了時の負傷履歴ローリング＆健康稼働によるリスク回復
 */
function rollSeasonEndInjuryHistoryDecay(player) {
  if (!player) return;
  const h = ensurePlayerInjuryHistory(player);
  const prevG2 = h.seasonGrade2PlusCount || 0;
  h.prevSeasonInjuryDays = h.seasonInjuryDays || 0;
  h.seasonInjuryDays = 0;
  h.seasonGrade2PlusCount = 0;

  if ((player.appearances || 0) >= 25 && prevG2 === 0) {
    if (h.majorInjuryCount > 0) {
      h.majorInjuryCount = Math.max(0, h.majorInjuryCount - 1);
    }
    if (typeof player.injuryProneness === 'number') {
      player.injuryProneness = clamp(player.injuryProneness - 2, 10, 96);
    }
  }
}

/**
 * 負傷離脱期間をメタ表現（節・試合）を使わず自然な表現へ整形
 */
function formatPlayerInjuryDurationText(player) {
  if (!player) return '';
  const days = (typeof player.injuryDays === 'number' && player.injuryDays > 0)
    ? player.injuryDays
    : ((player.injuryWeeks || 0) * 7);
  if (days <= 0) return '';
  if (days >= 60) {
    return `あと約${Math.max(2, Math.round(days / 30))}か月（${days}日）`;
  }
  if (days >= 14) {
    return `あと約${Math.max(2, Math.round(days / 7))}週間`;
  }
  return `あと約${days}日`;
}

/**
 * 選手が負傷離脱中かどうかを判定
 */
function isPlayerInjured(player) {
  return Boolean(player && ((player.injuryDays || 0) > 0 || (player.injuryWeeks || 0) > 0));
}

/**
 * 負傷の残り日数を取得
 */
function getPlayerInjuryRemainingDays(player) {
  if (!player) return 0;
  if (typeof player.injuryDays === 'number' && player.injuryDays > 0) {
    return Math.round(player.injuryDays);
  }
  if (typeof player.injuryWeeks === 'number' && player.injuryWeeks > 0) {
    return Math.round(player.injuryWeeks * 7);
  }
  return 0;
}

/**
 * 負傷の重症度区分を取得（軽傷: 〜7日 / 中傷: 8〜30日 / 長期離脱: 31日〜）
 */
function getPlayerInjurySeverity(player) {
  const days = getPlayerInjuryRemainingDays(player);
  const grade = Number((player && player.injuryGrade) || 0);
  if (days >= 31 || grade >= 3) {
    return { level: 'severe', label: grade >= 4 ? '超長期離脱' : '長期離脱', color: '#dc2626' };
  }
  if (days >= 8 || grade === 2) {
    return { level: 'moderate', label: '中傷', color: '#ef4444' };
  }
  return { level: 'minor', label: '軽傷', color: '#f59e0b' };
}

/**
 * カード表示用のコンパクトな離脱期間文字列（例: 5日 / 3週 / 2ヶ月）
 */
function formatPlayerInjuryShortDuration(player) {
  const days = getPlayerInjuryRemainingDays(player);
  if (days <= 0) return '';
  if (days >= 60) return `${Math.max(2, Math.round(days / 30))}ヶ月`;
  if (days >= 14) return `${Math.max(2, Math.round(days / 7))}週`;
  return `${days}日`;
}

/**
 * 現在カレンダー日付から負傷復帰予定日テキスト（例: 11/24頃）を算出
 */
function getPlayerInjuryReturnDateText(player) {
  const days = getPlayerInjuryRemainingDays(player);
  if (days <= 0) return '';
  const calendar = (typeof gameState !== 'undefined' && gameState && Array.isArray(gameState.calendar))
    ? gameState.calendar
    : null;
  if (!calendar) {
    return '';
  }
  const curIdx = Number(gameState.currentDayIndex || 0);
  const curDay = calendar[curIdx];
  const targetIdx = curIdx + days;
  if (targetIdx < calendar.length && calendar[targetIdx]) {
    const td = calendar[targetIdx];
    if (td.month && td.day) return `${td.month}/${td.day}頃`;
  }
  if (curDay && curDay.year && curDay.month && curDay.day) {
    const dt = new Date(curDay.year, curDay.month - 1, curDay.day + days);
    return `${dt.getMonth() + 1}/${dt.getDate()}頃`;
  }
  return '';
}

/**
 * インラインSVGのメディカルクロス（十字）アイコンを生成
 */
function buildInjuryCrossSvg(size = 10) {
  return `<svg class="injury-cross-svg" viewBox="0 0 12 12" width="${size}" height="${size}" aria-hidden="true"><path d="M4.6 1.5h2.8v3.1h3.1v2.8H7.4v3.1H4.6V7.4H1.5V4.6h3.1V1.5z" fill="currentColor"/></svg>`;
}

/**
 * 用途別の負傷バッジHTMLを生成（card / overlay / roster）
 */
function buildPlayerInjuryBadgeHtml(player, mode = 'card') {
  if (!isPlayerInjured(player)) return '';
  const sev = getPlayerInjurySeverity(player);
  const diag = (player && player.injuryType) ? player.injuryType : '負傷';
  const fullDur = formatPlayerInjuryDurationText(player);
  const shortDur = formatPlayerInjuryShortDuration(player);
  const retText = getPlayerInjuryReturnDateText(player);
  const titleText = `${diag}（${sev.label}・${fullDur}${retText ? ` / 復帰予定 ${retText}` : ''}）`;
  if (mode === 'overlay') {
    return `<span class="pitch-node-injury-overlay is-${sev.level}" title="${titleText}" aria-label="負傷離脱中">${buildInjuryCrossSvg(10)}</span>`;
  }
  if (mode === 'roster') {
    const remDays = getPlayerInjuryRemainingDays(player);
    const daysLabel = remDays > 0 ? `あと${remDays}日` : (shortDur || '負傷');
    return `<span class="sub-badge badge-injury is-${sev.level}" title="${titleText}">${buildInjuryCrossSvg(10)}<span>${daysLabel}</span></span>`;
  }
  return `<span class="pitch-node-injury is-${sev.level}" title="${titleText}">${buildInjuryCrossSvg(9)}<span>${shortDur}</span></span>`;
}

/**
 * クラブのスタメン・控えにいる負傷選手を健康な選手へ自動入れ替えする
 */
function autoReplaceInjuredSquadMembers(club) {
  if (!club || !Array.isArray(club.players)) return { replacedCount: 0 };
  const isActive = (p) => p && !p.isRetired && !(p.loanStatus && p.loanStatus.isLoanOut);
  const active = club.players.filter(isActive);
  const injuredStarters = active.filter(p => p.isStarter && isPlayerInjured(p));
  const injuredBench = active.filter(p => !p.isStarter && p.isBench === true && isPlayerInjured(p));
  let replacedCount = 0;
  injuredBench.forEach(p => {
    p.isBench = false;
    replacedCount += 1;
  });
  const healthyPool = active.filter(p => !p.isStarter && !isPlayerInjured(p));
  let replaceable = healthyPool.length;
  injuredStarters.forEach(p => {
    if (replaceable <= 0) return;
    p.isStarter = false;
    p.isBench = false;
    p.assignedPos = null;
    p.slotIndex = null;
    replaceable -= 1;
    replacedCount += 1;
  });
  ensureValidSquadAndStarters(club, null, { autoReplaceInjured: true });
  return { replacedCount };
}

/**
 * 選手オブジェクトのリアリティ拡張フィールドを後方互換補完
 */
function ensurePlayerRealismFields(player, isStarterHint = false) {
  if (!player) return;
  ensurePlayerInjuryProneness(player);
  ensurePlayerInjuryHistory(player);
  if (!player.squadStatus) {
    const ovr = typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(player) : 70;
    if (player.isYouth || player.age <= 20) player.squadStatus = 'prospect';
    else if (isStarterHint || player.isStarter) player.squadStatus = ovr >= 77 ? 'key' : 'first_team';
    else player.squadStatus = 'rotation';
  }
  if (typeof player.morale !== 'number') player.morale = 75;
  if (typeof player.form !== 'number') player.form = 50;
  if (!Array.isArray(player.recentFormRatings)) player.recentFormRatings = [];
  if (player.unhappyReason === undefined) player.unhappyReason = null;
  if (typeof player.transferRequested !== 'boolean') player.transferRequested = false;
  if (typeof player.adaptationDays !== 'number') player.adaptationDays = 0;
  if (!player.suspensionMatches || typeof player.suspensionMatches !== 'object') {
    player.suspensionMatches = { league: 0, domesticCup: 0, euroCup: 0 };
  }
  if (!player.compYellowAccum || typeof player.compYellowAccum !== 'object') {
    player.compYellowAccum = { league: 0, domesticCup: 0, euroCup: 0 };
  }
  if (!player.contractClauses || typeof player.contractClauses !== 'object') {
    player.contractClauses = { releaseClause: null, appearanceBonus: 0, goalBonus: 0, sellOnPct: 0 };
  }
  if (player.loanTerms === undefined) player.loanTerms = null;
  if (typeof player.onIntlDuty !== 'boolean') player.onIntlDuty = false;
  if (typeof player.isYouthGraduate !== 'boolean') player.isYouthGraduate = Boolean(player.isYouth);
  if (typeof player.isHomegrown !== 'boolean') {
    const homeNat = typeof getActiveHomeNationality === 'function' ? getActiveHomeNationality() : ((typeof SQUAD_NATIONALITY_RULES !== 'undefined' && SQUAD_NATIONALITY_RULES.HOME_NATIONALITY) || 'England');
    player.isHomegrown = player.isYouthGraduate || player.nationality === homeNat;
  }
}

/**
 * クラブオブジェクトのリアリティ拡張フィールドを後方互換補完
 */
function getClubMaxSupporters(club) {
  if (!club) return 45000;
  const div = typeof getClubDivision === 'function' ? getClubDivision(club) : (club.division || 'd1');
  const divMeta = typeof getDivisionMeta === 'function' ? getDivisionMeta(div) : null;
  const defaultSup = divMeta ? divMeta.defaultSupporters : 26000;
  const initSup = club.initialSupporters || club.supporters || defaultSup;
  if (club.isPlayer) {
    const stadiumLv = (typeof gameState !== 'undefined' && gameState.facilities && gameState.facilities.stadium)
      ? Math.max(1, Math.min(10, Number(gameState.facilities.stadium || 1)))
      : 1;
    let stCap = 20000;
    if (typeof getClubStadiumInfo === 'function') {
      const stInfo = getClubStadiumInfo(club);
      if (stInfo && stInfo.capacity) {
        stCap = stInfo.capacity;
      }
    }
    const minPlayerCap = div === 'd4' ? 8500 : (div === 'd3' ? 12000 : (div === 'd2' ? 18000 : 26000));
    const baseCap = Math.max(minPlayerCap, Math.round(initSup * 1.18), Math.round(stCap * 1.05));
    const stadiumEff = typeof getFacilityConditionEfficiency === 'function' ? getFacilityConditionEfficiency('stadium') : 1.0;
    const lvBonus = Math.round((stadiumLv - 1) * 2500 * stadiumEff);
    // タイトル獲得実績・長期クラブ格付けによる動的ファンベース上限拡張
    let trophyBonus = 0;
    if (typeof gameState !== 'undefined' && gameState && gameState.clubHallOfFame && Array.isArray(gameState.clubHallOfFame.seasonTimeline)) {
      const tl = gameState.clubHallOfFame.seasonTimeline;
      const majorTitles = tl.filter(x => x && (x.leagueTitle || x.euroTitle || x.cupTitle)).length;
      trophyBonus = Math.min(25000, majorTitles * 2500);
    }
    // Phase 4C: クラブミュージアム＆レジェンド銅像によるファン上限拡張
    let prestigeCapBonus = 0;
    if (typeof getClubPrestigeState === 'function') {
      const pr = getClubPrestigeState();
      const mDefs = typeof CLUB_MUSEUM_LEVELS !== 'undefined' ? CLUB_MUSEUM_LEVELS : [];
      const mDef = mDefs.find(m => m && m.level === (pr.museumLevel || 0));
      if (mDef) prestigeCapBonus += (mDef.fanCapBonus || 0);
      const statuePer = (typeof LEGEND_STATUE_CONFIG !== 'undefined' && LEGEND_STATUE_CONFIG.fanCapBonusPerStatue) || 2500;
      prestigeCapBonus += (Array.isArray(pr.legendStatues) ? pr.legendStatues.length : 0) * statuePer;
    }
    return Math.min(125000, baseCap + lvBonus + trophyBonus + prestigeCapBonus);
  }
  if (divMeta && div !== 'd1') {
    return Math.min(divMeta.maxCpuSupporters, Math.max(Math.round(divMeta.minSupporters * 2), Math.round(initSup * 1.20)));
  }
  return Math.min(65000, Math.max(24000, Math.round(initSup * 1.25)));
}

function adjustClubSupporters(club, delta) {
  if (!club) return 10000;
  const div = typeof getClubDivision === 'function' ? getClubDivision(club) : (club.division || 'd1');
  const divMeta = typeof getDivisionMeta === 'function' ? getDivisionMeta(div) : null;
  const minSup = divMeta ? divMeta.minSupporters : 5000;
  const maxSup = getClubMaxSupporters(club);
  club.supporters = clamp(Math.round((club.supporters || 10000) + (delta || 0)), minSup, maxSup);
  return club.supporters;
}

/**
 * 内部動員規模（club.supporters）から世界規模のファン総数へ単調変換する
 */
function convertSupportersToGlobalFans(supportersVal) {
  const s = Math.max(1000, Number(supportersVal || 18000));
  // 地元コアファン基盤（線形）＋国内・世界展開ファン（べき乗）による単調連続カーブ
  // 目安: D4(約4万〜13万人), D3(約13万〜54万人), D2(約73万〜412万人), D1(約412万〜4,812万人), 上限75k(約2.49億人)
  return Math.round(s * 16 + 480000 * Math.pow(s / 10000, 3.1));
}

function getClubGlobalFans(club) {
  return convertSupportersToGlobalFans(club ? club.supporters : 18000);
}

function formatGlobalFans(fans) {
  const val = Math.round(Number(fans || 0));
  const abs = Math.abs(val);
  if (abs >= 100000000) {
    return `${(val / 100000000).toFixed(2)}億人`;
  }
  if (abs >= 10000) {
    return `${Math.round(val / 10000).toLocaleString()}万人`;
  }
  return `${val.toLocaleString()}人`;
}

function formatGlobalFansDelta(clubOrSupporters, supportersDelta) {
  const delta = Number(supportersDelta || 0);
  if (delta === 0) return '±0人';
  const rawSup = typeof clubOrSupporters === 'object' && clubOrSupporters
    ? (clubOrSupporters.supporters || 18000)
    : Number(clubOrSupporters || 18000);
  const curSup = Math.max(1000, rawSup);
  const prevSup = Math.max(1000, curSup - delta);
  const diff = convertSupportersToGlobalFans(curSup) - convertSupportersToGlobalFans(prevSup);
  if (diff === 0) return '±0人';
  const sign = diff > 0 ? '+' : '-';
  return `${sign}${formatGlobalFans(Math.abs(diff))}`;
}

/**
 * 2クラブが同一都市またはライバル関係のローカルダービーか判定する
 */
function isLocalDerbyMatch(clubA, clubB) {
  if (!clubA || !clubB || clubA.id === clubB.id) return false;
  if (typeof getRivalryInfo === 'function' && getRivalryInfo(clubA.id, clubB.id)) return true;
  if (typeof DERBY_MATCHUPS !== 'undefined' && Array.isArray(DERBY_MATCHUPS)) {
    if (DERBY_MATCHUPS.some(d => (d.a === clubA.id && d.b === clubB.id) || (d.a === clubB.id && d.b === clubA.id))) {
      return true;
    }
  }
  const londonIds = typeof LONDON_DERBY_CLUB_IDS !== 'undefined' && Array.isArray(LONDON_DERBY_CLUB_IDS) ? LONDON_DERBY_CLUB_IDS : [];
  if (londonIds.includes(clubA.id) && londonIds.includes(clubB.id)) return true;
  const cityA = clubA.city ? String(clubA.city).trim() : '';
  const cityB = clubB.city ? String(clubB.city).trim() : '';
  if (cityA && cityB && cityA === cityB && cityA !== 'ロンドン') return true;
  const extractMetro = (nameStr) => {
    const s = String(nameStr || '');
    if (s.includes('マンチェスター')) return 'マンチェスター';
    if (s.includes('リヴァプール') || s.includes('マージーサイド')) return 'マージーサイド';
    if (s.includes('バーミンガム') || s.includes('ミッドランズ')) return 'ウェストミッドランズ';
    if (s.includes('シェフィールド')) return 'シェフィールド';
    if (s.includes('ブリストル') || s.includes('エイヴォン')) return 'ブリストル';
    return '';
  };
  const mA = extractMetro(clubA.name);
  const mB = extractMetro(clubB.name);
  return Boolean(mA && mB && mA === mB);
}

/**
 * カップ戦等において挑戦クラブ（lowerClub）が相手（upperClub）より何段階下位かを返す（格上対戦時のみ正数）
 */
function getCupUpsetDivisionGap(lowerClub, upperClub) {
  if (!lowerClub || !upperClub) return 0;
  const rankMap = { d1: 1, d2: 2, d3: 3, d4: 4 };
  const dLow = typeof getClubDivision === 'function' ? getClubDivision(lowerClub) : (lowerClub.division || 'd1');
  const dUp = typeof getClubDivision === 'function' ? getClubDivision(upperClub) : (upperClub.division || 'd1');
  const rLow = rankMap[dLow] || 1;
  const rUp = rankMap[dUp] || 1;
  return Math.max(0, rLow - rUp);
}

/**
 * クラブの初期ファン規模に応じた標準初期スタジアムIDを返す
 */
function getDefaultStadiumIdForClub(club, clubDiv = null) {
  const resolvedDiv = clubDiv
    || (club && club.isPlayer
      ? (typeof getPlayerDivision === 'function' ? getPlayerDivision() : 'd1')
      : (typeof getClubDivision === 'function' ? getClubDivision(club) : (club && club.division) || 'd1'));
  const divMeta = typeof getDivisionMeta === 'function' ? getDivisionMeta(resolvedDiv) : null;
  const defaultSup = divMeta ? divMeta.defaultSupporters : 26000;
  const sup = Number((club && (club.initialSupporters || club.supporters)) || defaultSup);
  if (sup >= 56000) return 'grand_cathedral';
  if (sup >= 42000) return 'sky_arch_dome';
  if (sup >= 34000) return 'modern_bowl';
  if (sup >= 26000) return 'compact_fortress';
  if (sup >= 17500) return 'heritage_ground';
  if (sup >= 10000) return 'county_arena';
  if (sup >= 5200) return 'borough_ground';
  return 'community_park';
}

/**
 * クラブの興行状態（スタジアム・席別チケット価格・グッズ展開設定）を安全に補完する
 */
function ensureClubCommercialState(club) {
  if (!club) return null;
  const presets = typeof STADIUM_PRESETS !== 'undefined' && Array.isArray(STADIUM_PRESETS) ? STADIUM_PRESETS : [];
  const tiers = typeof TICKET_SEAT_TIERS !== 'undefined' && Array.isArray(TICKET_SEAT_TIERS) ? TICKET_SEAT_TIERS : [];
  const catalog = typeof MERCHANDISE_CATALOG !== 'undefined' && Array.isArray(MERCHANDISE_CATALOG) ? MERCHANDISE_CATALOG : [];
  const clubDiv = club.isPlayer
    ? (typeof getPlayerDivision === 'function' ? getPlayerDivision() : 'd1')
    : (typeof getClubDivision === 'function' ? getClubDivision(club) : (club.division || 'd1'));
  const divMeta = typeof getDivisionMeta === 'function' ? getDivisionMeta(clubDiv) : null;
  const isLower = clubDiv !== 'd1';
  const defaultStadiumId = getDefaultStadiumIdForClub(club, clubDiv);

  if (!club.commercial || typeof club.commercial !== 'object') {
    club.commercial = {};
  }
  const c = club.commercial;
  const validPresetIds = new Set(presets.map(p => p.id));
  if (!c.stadiumId || (validPresetIds.size > 0 && !validPresetIds.has(c.stadiumId))) {
    c.stadiumId = (validPresetIds.size === 0 || validPresetIds.has(defaultStadiumId)) ? defaultStadiumId : 'heritage_ground';
  }
  if (!Array.isArray(c.ownedStadiumIds) || c.ownedStadiumIds.length === 0) {
    c.ownedStadiumIds = [c.stadiumId];
  }
  if (!c.ownedStadiumIds.includes(c.stadiumId)) {
    c.ownedStadiumIds.push(c.stadiumId);
  }
  if (!c.draftStadiumId || (validPresetIds.size > 0 && !validPresetIds.has(c.draftStadiumId))) {
    c.draftStadiumId = null;
  }
  if (!c.ticketPrices || typeof c.ticketPrices !== 'object') {
    c.ticketPrices = {};
  }
  const priceMult = (divMeta && divMeta.ticketPriceMult) ? divMeta.ticketPriceMult : 1.0;
  for (const tier of tiers) {
    const raw = c.ticketPrices[tier.id];
    const baseFair = isLower ? tier.d2FairPrice : tier.d1FairPrice;
    const fair = Math.round((baseFair * priceMult) / (tier.step || 1)) * (tier.step || 1);
    c.ticketPrices[tier.id] = typeof raw === 'number' && !Number.isNaN(raw)
      ? clamp(Math.round(raw), tier.minPrice, tier.maxPrice)
      : clamp(fair, tier.minPrice, tier.maxPrice);
  }
  if (!c.merchandise || typeof c.merchandise !== 'object') {
    c.merchandise = {};
  }
  const defaultEnabledIds = new Set(['scarf', 'food_drink', 'replica_kit']);
  for (const item of catalog) {
    const cur = c.merchandise[item.id];
    if (!cur || typeof cur !== 'object') {
      c.merchandise[item.id] = {
        enabled: defaultEnabledIds.has(item.id),
        price: item.defaultPrice
      };
    } else {
      cur.enabled = Boolean(cur.enabled);
      cur.price = typeof cur.price === 'number' && !Number.isNaN(cur.price)
        ? clamp(Math.round(cur.price), item.minPrice, item.maxPrice)
        : item.defaultPrice;
    }
  }
  return c;
}

/**
 * 興行計画で現在参照している下書きまたは確定済みスタジアムIDを返す
 */
function getEffectivePlanningStadiumId(club) {
  const comm = ensureClubCommercialState(club);
  if (!comm) return getDefaultStadiumIdForClub(club);
  const hasPending = typeof gameState !== 'undefined' && Boolean(gameState && gameState.pendingCommercialSetup);
  if (hasPending && comm.draftStadiumId) {
    return comm.draftStadiumId;
  }
  return comm.stadiumId || getDefaultStadiumIdForClub(club);
}

/**
 * クラブの所属ディビジョン・格付けに応じた初期施設レベル（Lv.1〜Lv.10）を返す
 */
function getInitialFacilitiesForClub(club, divisionOverride = null) {
  const div = divisionOverride
    || (club && typeof getClubDivision === 'function' ? getClubDivision(club) : null)
    || (club && club.division)
    || 'd1';
  const rep = Number((club && club.reputation) || 4000);
  let baseLv = 1;
  if (div === 'd4') {
    baseLv = 1;
  } else if (div === 'd3') {
    baseLv = 2;
  } else if (div === 'd2') {
    baseLv = rep >= 4200 ? 4 : 3;
  } else {
    if (rep >= 6500) baseLv = 8;
    else if (rep >= 5500) baseLv = 7;
    else if (rep >= 4700) baseLv = 6;
    else baseLv = 5;
  }
  return { stadium: baseLv, training: baseLv, scouting: baseLv };
}

/**
 * クラブの現在スタジアム仕様と固定収容人数・商業設備補正を返す
 */
function getClubStadiumInfo(club, overrideStadiumId = null) {
  const presets = typeof STADIUM_PRESETS !== 'undefined' && Array.isArray(STADIUM_PRESETS) ? STADIUM_PRESETS : [];
  const comm = ensureClubCommercialState(club);
  const defaultId = getDefaultStadiumIdForClub(club);
  const defaultPreset = presets.find(p => p.id === defaultId) || presets.find(p => p.id === 'heritage_ground') || presets[0];
  const fallback = defaultPreset || {
    id: 'heritage_ground',
    name: 'ヘリテージ・ブリック・グラウンド',
    styleLabel: '伝統レンガ建築',
    capacity: 20000,
    baseCapacity: 20000,
    buildCostK: 14000,
    maintenancePerMatchK: 140,
    turnoutBonus: 0,
    ticketDemandBonus: 1.0,
    merchDemandBonus: 1.0,
    vipToleranceBonus: 0,
    supporterGrowthBonus: 15,
    seatShare: { goal: 0.34, back: 0.30, main: 0.28, vip: 0.08 },
    summary: ''
  };
  const targetId = overrideStadiumId || (comm && comm.stadiumId) || defaultId;
  const preset = presets.find(p => p.id === targetId) || fallback;
  const stadiumLv = (club && club.isPlayer && typeof gameState !== 'undefined' && gameState.facilities && gameState.facilities.stadium)
    ? Math.max(1, Math.min(10, Number(gameState.facilities.stadium || 1)))
    : 1;
  const stadiumEff = (club && club.isPlayer && typeof getFacilityConditionEfficiency === 'function')
    ? getFacilityConditionEfficiency('stadium')
    : 1.0;
  let prestigeMerchPct = 0;
  if (club && club.isPlayer && typeof getClubPrestigeState === 'function') {
    const pr = getClubPrestigeState();
    const mDefs = typeof CLUB_MUSEUM_LEVELS !== 'undefined' ? CLUB_MUSEUM_LEVELS : [];
    const mDef = mDefs.find(m => m && m.level === (pr.museumLevel || 0));
    if (mDef && mDef.merchPct) {
      prestigeMerchPct += mDef.merchPct;
      const tl = (typeof gameState !== 'undefined' && gameState.clubHallOfFame && Array.isArray(gameState.clubHallOfFame.seasonTimeline))
        ? gameState.clubHallOfFame.seasonTimeline
        : [];
      const trophyCount = tl.reduce((acc, x) => acc + ((x && Array.isArray(x.titles)) ? x.titles.length : 0), 0);
      prestigeMerchPct += Math.min(6, trophyCount * 0.5);
    }
    const satDefs = typeof SATELLITE_CLUB_REGIONS !== 'undefined' ? SATELLITE_CLUB_REGIONS : [];
    (Array.isArray(pr.satelliteClubs) ? pr.satelliteClubs : []).forEach(sid => {
      const sd = satDefs.find(x => x && x.id === sid);
      if (sd && sd.merchPct) prestigeMerchPct += sd.merchPct;
    });
  }
  const capacity = preset.capacity || preset.baseCapacity || 20000;
  const maintenancePerMatchK = preset.maintenancePerMatchK || 140;
  return {
    ...preset,
    stadiumLv,
    facilityLv: stadiumLv,
    facilityMerchMult: 1 + (stadiumLv - 1) * 0.03 * stadiumEff + (prestigeMerchPct / 100),
    facilityPriceTolerance: (stadiumLv - 1) * 0.015 * stadiumEff,
    capacity,
    maintenancePerMatchK
  };
}

/**
 * 1試合あたりの興行収支（座席別チケット収入＋グッズ別売上・原価・純利益−維持費）を試算/算出する
 */
function calculateProjectedMatchdayCommercial(club, options = {}) {
  const comm = ensureClubCommercialState(club);
  const resolvedStadiumId = options.overrideStadiumId
    || (options.useDraft ? getEffectivePlanningStadiumId(club) : (comm && comm.stadiumId));
  const stadium = getClubStadiumInfo(club, resolvedStadiumId);
  const tiers = typeof TICKET_SEAT_TIERS !== 'undefined' && Array.isArray(TICKET_SEAT_TIERS) ? TICKET_SEAT_TIERS : [];
  const catalog = typeof MERCHANDISE_CATALOG !== 'undefined' && Array.isArray(MERCHANDISE_CATALOG) ? MERCHANDISE_CATALOG : [];

  const clubDiv = (club && club.isPlayer)
    ? (typeof getPlayerDivision === 'function' ? getPlayerDivision() : 'd1')
    : (typeof getClubDivision === 'function' ? getClubDivision(club) : (club && club.division) || 'd1');
  const divMeta = typeof getDivisionMeta === 'function' ? getDivisionMeta(clubDiv) : null;
  const isLower = clubDiv !== 'd1';
  const matchType = options.matchType || `league_${clubDiv}`;
  const attModel = (typeof SEASON_OPS_MODEL !== 'undefined' && SEASON_OPS_MODEL && SEASON_OPS_MODEL.attendanceModel)
    ? SEASON_OPS_MODEL.attendanceModel
    : null;
  const divFill = (attModel && attModel.byDivision && attModel.byDivision[clubDiv] && typeof attModel.byDivision[clubDiv].baseFillRate === 'number')
    ? attModel.byDivision[clubDiv].baseFillRate
    : null;
  const matchBaseTurnoutMap = {
    preseason: 0.55,
    league_d4: divFill && clubDiv === 'd4' ? (0.58 * 0.5 + divFill * 0.5) : 0.58,
    league_d3: divFill && clubDiv === 'd3' ? (0.68 * 0.5 + divFill * 0.5) : 0.68,
    league_d2: divFill && clubDiv === 'd2' ? (0.78 * 0.5 + divFill * 0.5) : 0.78,
    league_d1: divFill && clubDiv === 'd1' ? (0.85 * 0.5 + divFill * 0.5) : 0.85,
    league: divFill ? ((divMeta ? divMeta.baseTurnout : (isLower ? 0.78 : 0.85)) * 0.5 + divFill * 0.5) : (divMeta ? divMeta.baseTurnout : (isLower ? 0.78 : 0.85)),
    domestic: clubDiv === 'd4' ? 0.60 : (clubDiv === 'd3' ? 0.70 : 0.82),
    euroLeague: 0.90,
    euroPlayoff: 0.93
  };
  let baseMatchTurnout = matchBaseTurnoutMap[matchType] || 0.85;
  if (attModel && attModel.contextMult) {
    if (options.isMidweek) baseMatchTurnout *= (attModel.contextMult.midweek || 0.91);
    else if (options.isWeekend) baseMatchTurnout *= (attModel.contextMult.weekend || 1.04);
    if (options.isTitleOrRelegationRunIn) baseMatchTurnout *= (attModel.contextMult.titleOrRelegationRunIn || 1.08);
  }

  let oppFactor = 1.0;
  let oppTurnoutBonus = 0;
  if (options.opponentClub) {
    const oppSup = Number(options.opponentClub.supporters || 18000);
    if (oppSup >= 38000) {
      oppFactor = 1.12;
      oppTurnoutBonus = 0.05;
    } else if (oppSup >= 28000) {
      oppFactor = 1.05;
      oppTurnoutBonus = 0.025;
    }
  }
  const minSup = divMeta ? divMeta.minSupporters : 5000;
  const supporters = Math.max(minSup, Math.round(Number((club && club.supporters) || (divMeta ? divMeta.defaultSupporters : 15000))));
  const maxSupporters = typeof getClubMaxSupporters === 'function' ? getClubMaxSupporters(club) : 50000;
  const sponsorMult = typeof getClubSponsorMatchIncomeMultiplier === 'function'
    ? getClubSponsorMatchIncomeMultiplier(club)
    : 1.0;
  const extraSpecialBonus = (options.isDerby ? 0.08 : 0) + (options.isGiantKillingMatch ? 0.10 : 0);
  const baseTurnoutRate = clamp(baseMatchTurnout + (stadium.turnoutBonus || 0) + oppTurnoutBonus + (Number(options.specialTurnoutBonus) || 0) + extraSpecialBonus, 0.35, 0.98);

  // クラブ自身のディビジョン・格に基づく固有のファン層構成（大型スタジアムへ移ってもVIPファンが急に湧かない）
  const clubRep = Number((club && club.reputation) || 4000);
  const fanShare = isLower
    ? { goal: 0.38, back: 0.32, main: 0.24, vip: 0.06 }
    : (clubRep >= 6200
      ? { goal: 0.32, back: 0.29, main: 0.27, vip: 0.12 }
      : { goal: 0.35, back: 0.30, main: 0.26, vip: 0.09 });

  let totalAttendance = 0;
  let ticketRevenueK = 0;
  let vipAttendance = 0;
  let backMainAttendance = 0;
  let supporterMoodDelta = 0;
  let assignedPotentialSum = 0;
  let assignedCapSum = 0;

  // スタジアムに実在する席種（seatShare > 0）のみを対象とし、潜在ファン層も実在席種間で正規化する
  const activeTiers = tiers.filter((tier) => {
    const rawRatio = stadium.seatShare && Object.prototype.hasOwnProperty.call(stadium.seatShare, tier.id)
      ? Number(stadium.seatShare[tier.id])
      : 0.25;
    return Number.isFinite(rawRatio) && rawRatio > 0;
  });
  const effectiveTiers = activeTiers.length > 0 ? activeTiers : tiers;
  const activeSeatRatioSum = effectiveTiers.reduce((acc, tier) => {
    const rawRatio = stadium.seatShare && Object.prototype.hasOwnProperty.call(stadium.seatShare, tier.id)
      ? Number(stadium.seatShare[tier.id])
      : 0.25;
    return acc + (Number.isFinite(rawRatio) && rawRatio > 0 ? rawRatio : 0.25);
  }, 0) || 1;
  const activeFanShareSum = effectiveTiers.reduce((acc, tier) => acc + (fanShare[tier.id] || 0.25), 0) || 1;

  const zoneResults = effectiveTiers.map((tier, idx) => {
    const rawRatio = stadium.seatShare && Object.prototype.hasOwnProperty.call(stadium.seatShare, tier.id)
      ? Number(stadium.seatShare[tier.id])
      : 0.25;
    const seatRatio = (Number.isFinite(rawRatio) && rawRatio > 0 ? rawRatio : 0.25) / activeSeatRatioSum;
    const zoneCapacity = idx === effectiveTiers.length - 1
      ? Math.max(50, stadium.capacity - assignedCapSum)
      : Math.max(50, Math.round(stadium.capacity * seatRatio));
    assignedCapSum += zoneCapacity;
    const potShare = (fanShare[tier.id] || 0.25) / activeFanShareSum;
    const zonePotential = idx === effectiveTiers.length - 1
      ? Math.max(0, supporters - assignedPotentialSum)
      : Math.round(supporters * potShare);
    assignedPotentialSum += zonePotential;

    const price = comm && comm.ticketPrices ? (comm.ticketPrices[tier.id] || tier.d1FairPrice) : tier.d1FairPrice;
    const priceMult = (divMeta && divMeta.ticketPriceMult) ? divMeta.ticketPriceMult : 1.0;
    const baseFair = (isLower ? tier.d2FairPrice : tier.d1FairPrice) * priceMult;
    const fairPrice = Math.max(tier.minPrice, Math.round(baseFair * (oppFactor > 1.05 ? 1.06 : 1.0)));

    const priceRatio = price / Math.max(1, fairPrice);
    const tol = (stadium.facilityPriceTolerance || 0) + (tier.id === 'vip' ? (stadium.vipToleranceBonus || 0) : 0);
    const effectiveRatio = priceRatio / (1 + tol);

    // 値下げによる動員増は最大+10%まで。値上げ時は弾力性＋割高域での買い控え（ボイコット）を反映
    let priceTurnoutMult;
    if (effectiveRatio <= 1) {
      priceTurnoutMult = 1 + Math.min(0.10, (1 - effectiveRatio) * 0.25);
    } else {
      const effElasticity = (tier.elasticity || 1.2) + 0.35;
      const baseDrop = Math.pow(1 / effectiveRatio, effElasticity);
      const excessOver = Math.max(0, effectiveRatio - 1.15);
      const boycottDrop = excessOver > 0 ? Math.exp(-excessOver * 2.4) : 1.0;
      priceTurnoutMult = Math.max(0.06, baseDrop * boycottDrop);
    }

    // サポーター総数が収容数を大きく上回る場合でも、超過分の穴埋めクッションは圧縮して「何をしても満員」を防ぐ
    const effectivePotential = zonePotential > zoneCapacity
      ? Math.round(zoneCapacity + Math.min(zoneCapacity * 0.22, (zonePotential - zoneCapacity) * 0.32))
      : zonePotential;

    // 強気後半〜割高域（effectiveRatio > 1.12）では買い控え・ボイコットにより収容率自体にも上限がかかる
    const overpriceFillCap = effectiveRatio > 1.12
      ? clamp(1.0 - Math.pow(effectiveRatio - 1.12, 1.2) * 1.45, 0.14, 0.95)
      : 1.0;
    const effectiveCap = Math.max(1, Math.round(zoneCapacity * overpriceFillCap));

    const zoneTurnoutRate = clamp(baseTurnoutRate * priceTurnoutMult, 0.04, 0.98);
    const attendance = clamp(Math.round(effectivePotential * zoneTurnoutRate), 0, Math.min(effectiveCap, zonePotential));
    const occupancyPct = Math.round((attendance / Math.max(1, zoneCapacity)) * 100);
    const revenueK = Math.round((attendance * price) / 1000);

    let ratingLabel = '適正';
    let ratingClass = 'accent-green';
    let zoneMood = 4;
    if (effectiveRatio <= 0.88) {
      ratingLabel = '良心的';
      ratingClass = 'accent-green';
      zoneMood = 14;
    } else if (effectiveRatio <= 1.08) {
      ratingLabel = '適正';
      ratingClass = 'accent-green';
      zoneMood = 5;
    } else if (effectiveRatio <= 1.22) {
      if (occupancyPct >= 95) {
        // ほぼ満員〜満員の強い需要に支えられている場合は適正として扱う
        ratingLabel = '適正';
        ratingClass = 'accent-green';
        zoneMood = 2;
      } else {
        ratingLabel = '強気';
        ratingClass = 'accent-gold';
        zoneMood = -10;
      }
    } else {
      if (occupancyPct >= 92) {
        ratingLabel = '強気';
        ratingClass = 'accent-gold';
        zoneMood = -6;
      } else {
        ratingLabel = '割高';
        ratingClass = 'accent-red';
        zoneMood = -28;
      }
    }

    totalAttendance += attendance;
    ticketRevenueK += revenueK;
    if (tier.id === 'vip') vipAttendance += attendance;
    if (tier.id === 'back' || tier.id === 'main') backMainAttendance += attendance;
    supporterMoodDelta += zoneMood * (tier.moodWeight || 1.0);

    return {
      id: tier.id,
      name: tier.name,
      subLabel: tier.subLabel,
      capacity: zoneCapacity,
      potentialSupporters: zonePotential,
      attendance,
      occupancyPct,
      price,
      fairPrice,
      minPrice: tier.minPrice,
      maxPrice: tier.maxPrice,
      step: tier.step,
      revenueK,
      ratingLabel,
      ratingClass
    };
  });

  totalAttendance = clamp(totalAttendance, 0, Math.min(stadium.capacity, supporters));
  const fillRatePct = Math.round((totalAttendance / Math.max(1, stadium.capacity)) * 100);
  const supporterTurnoutPct = Math.round((totalAttendance / Math.max(1, supporters)) * 100);
  if (fillRatePct >= 82) {
    supporterMoodDelta += Math.round((stadium.supporterGrowthBonus || 15) * (fillRatePct / 100));
  } else if (fillRatePct < 50) {
    // 空席が目立ちすぎるとスタジアムの雰囲気低下でファン熱意が下がる
    supporterMoodDelta -= 15;
  }

  // 稼働率60%未満の空席過多スタジアムでは物販購買意欲が低下する（最低0.65倍）
  const emptyAtmosphereMerchMult = fillRatePct < 60
    ? clamp(0.65 + (fillRatePct / 60) * 0.35, 0.65, 1.0)
    : 1.0;

  const squadNumBonus = typeof calculateClubSquadNumberMerchBonus === 'function'
    ? calculateClubSquadNumberMerchBonus(club)
    : { bonusPct: 0, mult: 1.0 };

  let merchRevenueK = 0;
  let merchCostK = 0;
  let enabledMerchCount = 0;
  const merchFixedScale = clamp((stadium.capacity || 20000) / 20000, 0.18, 1.0);

  const merchResults = catalog.map(item => {
    const cfg = comm && comm.merchandise && comm.merchandise[item.id]
      ? comm.merchandise[item.id]
      : { enabled: false, price: item.defaultPrice };
    const price = cfg.price || item.defaultPrice;
    const enabled = Boolean(cfg.enabled);
    const targetAudience = item.audienceScope === 'vip'
      ? vipAttendance
      : (item.audienceScope === 'back_main' ? backMainAttendance : totalAttendance);
    const priceRatio = price / Math.max(1, item.defaultPrice);
    const demandMult = Math.max(0.12, Math.pow(1 / Math.max(0.5, priceRatio), item.elasticity || 1.2))
      * (stadium.merchDemandBonus || 1.0)
      * (stadium.facilityMerchMult || 1.0)
      * emptyAtmosphereMerchMult
      * squadNumBonus.mult;
    const unitsSold = Math.max(0, Math.round(targetAudience * (item.baseBuyRate || 0.1) * demandMult));
    const revenueK = Math.round((unitsSold * price) / 1000);
    const variableCostK = Math.round((unitsSold * (item.unitCost || 0)) / 1000);
    const effectiveFixedCostK = (item.fixedCostK || 0) > 0
      ? Math.max(1, Math.round((item.fixedCostK || 0) * merchFixedScale))
      : 0;
    const totalCostK = effectiveFixedCostK + variableCostK;
    const netProfitK = revenueK - totalCostK;

    if (enabled) {
      enabledMerchCount += 1;
      merchRevenueK += revenueK;
      merchCostK += totalCostK;
      if (priceRatio > 1.25) {
        supporterMoodDelta -= Math.min(10, Math.round((priceRatio - 1.25) * 22));
      } else if (netProfitK >= 0) {
        supporterMoodDelta += Math.round((item.supporterBonus || 0) * Math.min(1.2, supporterTurnoutPct / 80));
      }
    }

    return {
      id: item.id,
      name: item.name,
      targetLabel: item.targetLabel,
      enabled,
      price,
      defaultPrice: item.defaultPrice,
      minPrice: item.minPrice,
      maxPrice: item.maxPrice,
      step: item.step,
      fixedCostK: effectiveFixedCostK,
      unitCost: item.unitCost,
      unitsSold,
      revenueK,
      variableCostK,
      totalCostK,
      netProfitK,
      isDeficit: netProfitK < 0
    };
  });

  const merchNetK = merchRevenueK - merchCostK;
  const sponsorBonusK = Math.round((ticketRevenueK + merchRevenueK) * Math.max(0, sponsorMult - 1.0));
  const varianceMult = options.addVariance ? (0.97 + Math.random() * 0.06) : 1.0;
  const effectiveMaintenanceK = stadium.id === 'heritage_ground'
    ? (clubDiv === 'd4' ? Math.round(stadium.maintenancePerMatchK * 0.25) : (clubDiv === 'd3' ? Math.round(stadium.maintenancePerMatchK * 0.50) : stadium.maintenancePerMatchK))
    : stadium.maintenancePerMatchK;
  const rawNetK = (ticketRevenueK + merchNetK + sponsorBonusK - effectiveMaintenanceK) * varianceMult;
  const netMatchdayIncomeK = Math.round(rawNetK / 10) * 10;
  const isOwned = Boolean(comm && Array.isArray(comm.ownedStadiumIds) && comm.ownedStadiumIds.includes(stadium.id));
  const buildCostK = isOwned ? 0 : (stadium.buildCostK || 0);

  return {
    stadium,
    isOwned,
    buildCostK,
    isDeficit: netMatchdayIncomeK < 0,
    supporters,
    maxSupporters,
    maxPossibleAttendance: Math.min(stadium.capacity, supporters),
    supporterTurnoutPct,
    totalCapacity: stadium.capacity,
    totalAttendance,
    fillRatePct,
    ticketRevenueK,
    merchRevenueK,
    merchCostK,
    merchNetK,
    squadNumberMerchBonusPct: squadNumBonus.bonusPct,
    enabledMerchCount,
    sponsorBonusK,
    sponsorMult,
    maintenanceK: effectiveMaintenanceK,
    netMatchdayIncomeK,
    supporterMoodDelta: clamp(Math.round(supporterMoodDelta), -120, 160),
    zoneResults,
    merchResults
  };
}

function ensureClubRealismFields(club) {
  if (!club) return;
  ensureClubCommercialState(club);
  const clubDivInit = typeof getClubDivision === 'function' ? getClubDivision(club) : (club.division || 'd1');
  const divMetaInit = typeof getDivisionMeta === 'function' ? getDivisionMeta(clubDivInit) : null;
  if (typeof club.initialSupporters !== 'number') {
    club.initialSupporters = club.supporters || (divMetaInit ? divMetaInit.defaultSupporters : 26000);
  }
  if (typeof club.basePower !== 'number') {
    const defMatch = (typeof CLUB_DEFINITIONS !== 'undefined' && Array.isArray(CLUB_DEFINITIONS) ? CLUB_DEFINITIONS.find(d => d.id === club.id) : null)
      || (typeof CHAMPIONSHIP_CLUBS_DEFINITIONS !== 'undefined' && Array.isArray(CHAMPIONSHIP_CLUBS_DEFINITIONS) ? CHAMPIONSHIP_CLUBS_DEFINITIONS.find(d => d.id === club.id) : null)
      || (typeof LEAGUE_ONE_CLUBS_DEFINITIONS !== 'undefined' && Array.isArray(LEAGUE_ONE_CLUBS_DEFINITIONS) ? LEAGUE_ONE_CLUBS_DEFINITIONS.find(d => d.id === club.id) : null)
      || (typeof LEAGUE_TWO_CLUBS_DEFINITIONS !== 'undefined' && Array.isArray(LEAGUE_TWO_CLUBS_DEFINITIONS) ? LEAGUE_TWO_CLUBS_DEFINITIONS.find(d => d.id === club.id) : null)
      || (typeof getEuropeanMajorClubDefinitions === 'function' ? getEuropeanMajorClubDefinitions().find(d => d.id === club.id) : null);
    if (defMatch && typeof defMatch.basePower === 'number') {
      club.basePower = defMatch.basePower;
    }
  }
  if (typeof club.reputation !== 'number') {
    const bp = typeof club.basePower === 'number' ? club.basePower : 70;
    if (clubDivInit === 'd4') {
      club.reputation = clamp(Math.round((bp - 48) * 90 + 600), 500, 1500);
    } else if (clubDivInit === 'd3') {
      club.reputation = clamp(Math.round((bp - 56) * 110 + 1200), 1100, 2400);
    } else if (clubDivInit === 'd2') {
      const isD2OvrScale = String(club.id || '').startsWith('c') || bp >= 64;
      const effBp = isD2OvrScale ? Math.max(50, bp - 14) : Math.max(50, bp);
      club.reputation = clamp(Math.round((effBp - 50) * 180 + 1600), 1200, 4200);
    } else {
      club.reputation = clamp(Math.round((bp - 50) * 180 + 2800), 1200, 9500);
    }
  }
  if (typeof club.tacticalFamiliarity !== 'number') club.tacticalFamiliarity = 75;
  if (typeof club.teamChemistry !== 'number') club.teamChemistry = 75;
  if (!club.subPolicy) club.subPolicy = 'balanced';
  if (!club.roles || typeof club.roles !== 'object') {
    club.roles = { captainId: null, pkKickerId: null, setPieceKickerId: null };
  }
  if (!club.sponsors || typeof club.sponsors !== 'object') {
    club.sponsors = {
      chest: club.sponsor || null,
      sleeve: null,
      training: null,
      stadium: null,
      partners: []
    };
  }
  if (!club.sponsors.chest && club.sponsor) {
    club.sponsors.chest = club.sponsor;
  }
  if (!Array.isArray(club.sponsors.partners)) {
    club.sponsors.partners = [];
  }
  const skipSet = new Set(Array.isArray(club._skipAutoSponsorSlots) ? club._skipAutoSponsorSlots : []);
  const rep = club.reputation || 4000;
  const spScaleMult = divMetaInit ? (divMetaInit.sponsorScaleMult || 1.0) : 1.0;
  for (const slotKey of ['chest', 'sleeve', 'training', 'stadium']) {
    if (!club.sponsors[slotKey] && !skipSet.has(slotKey)) {
      const templates = typeof getSponsorSlotTemplates === 'function'
        ? getSponsorSlotTemplates(slotKey)
        : (typeof SPONSOR_TEMPLATES !== 'undefined' ? SPONSOR_TEMPLATES : []);
      const matched = templates.find(s => rep >= (s.minReputation || 1000)) || templates[templates.length - 1];
      if (matched) {
        const scaledTpl = spScaleMult < 0.7
          ? {
              ...matched,
              baseAnnual: Math.max(60, Math.round(((matched.baseAnnual || 0) * spScaleMult) / 10) * 10),
              signingBonus: Math.round(((matched.signingBonus || 0) * spScaleMult) / 10) * 10,
              clBonus: Math.round(((matched.clBonus || 0) * spScaleMult) / 10) * 10,
              titleBonus: Math.round(((matched.titleBonus || 0) * spScaleMult) / 10) * 10
            }
          : matched;
        club.sponsors[slotKey] = createSponsorContractFromTemplate(scaledTpl, slotKey, club);
      }
    }
  }
  if (club.sponsors.partners.length === 0 && !skipSet.has('partners')) {
    const pTemplates = typeof getSponsorSlotTemplates === 'function' ? getSponsorSlotTemplates('partners') : [];
    const rawScale = 0.16 * (rep >= 6600 ? 16000 : rep >= 5200 ? 11500 : rep >= 3800 ? 7500 : rep >= 2000 ? 4000 : rep >= 1100 ? 2200 : 1200);
    const scale = Math.max(80, rawScale);
    pTemplates.slice(0, 2).forEach(pt => {
      club.sponsors.partners.push(createSponsorContractFromTemplate({
        ...pt,
        baseAnnual: Math.round(scale / 10) * 10,
        clBonus: Math.round((scale * 0.3) / 10) * 10,
        titleBonus: Math.round((scale * 0.4) / 10) * 10,
        relegationPenaltyPct: 20,
        contractYears: 2
      }, 'partners', club));
    });
  }
  club.sponsor = club.sponsors.chest || null;
  if (!Array.isArray(club.psrHistory)) club.psrHistory = [];
  if (!club.psrSanction || typeof club.psrSanction !== 'object') {
    club.psrSanction = { transferBanWindows: 0, pointsDeductedThisSeason: 0 };
  }
  if (typeof club.boardConfidence !== 'number') club.boardConfidence = 75;
  if (!club.boardExpectations || typeof club.boardExpectations !== 'object') {
    club.boardExpectations = {
      targetRank: club.targetRank || 10,
      youthMinutesTarget: 5,
      stylePhilosophy: club.defaultTactic || club.tactic || 'possession'
    };
  }
  if (Array.isArray(club.players)) {
    club.players.forEach((p, idx) => ensurePlayerRealismFields(p, idx < 11));
  }
  autoAssignClubRoles(club);
}

/**
 * 所属リーグ・目標順位・クラブ格に応じた現実的なスポンサー成果ボーナス条件（2段階）を返す
 */
function resolveClubSponsorBonusProfile(club) {
  const clubDiv = club && club.isPlayer
    ? (typeof getPlayerDivision === 'function' ? getPlayerDivision() : (club.division || 'd1'))
    : (typeof getClubDivision === 'function' ? getClubDivision(club) : ((club && club.division) || 'd1'));
  const targetRank = (club && club.boardExpectations && club.boardExpectations.targetRank)
    || (club && club.targetRank)
    || 10;
  const rep = (club && club.reputation) || 4000;

  if (clubDiv === 'd4') {
    return {
      bonus1Type: 'd4_top7',
      bonus1Label: 'D4 PO圏内',
      bonus2Type: 'd4_promote',
      bonus2Label: 'D3昇格',
      bonusPerkLabel: 'PO圏内・D3昇格ボーナス特化'
    };
  }
  if (clubDiv === 'd3') {
    return {
      bonus1Type: 'd3_top6',
      bonus1Label: 'D3 PO圏内',
      bonus2Type: 'd3_promote',
      bonus2Label: 'D2昇格',
      bonusPerkLabel: 'PO圏内・D2昇格ボーナス特化'
    };
  }
  if (clubDiv === 'd2') {
    return {
      bonus1Type: 'd2_top8',
      bonus1Label: 'D2 PO圏内',
      bonus2Type: 'd2_promote',
      bonus2Label: 'D1昇格',
      bonusPerkLabel: 'PO圏内・D1昇格ボーナス特化'
    };
  }
  // ENG-D1：クラブ格・目標順位に応じて3区分
  if (targetRank <= 6 || rep >= 5600) {
    return {
      bonus1Type: 'ect_qualify',
      bonus1Label: 'ECT出場',
      bonus2Type: 'd1_title',
      bonus2Label: 'D1優勝',
      bonusPerkLabel: 'ECT出場・D1優勝ボーナス特化'
    };
  }
  if (targetRank <= 12 || rep >= 4000) {
    return {
      bonus1Type: 'd1_top8',
      bonus1Label: 'D1トップ8',
      bonus2Type: 'euro_qualify',
      bonus2Label: '欧州大会出場',
      bonusPerkLabel: 'トップ8・欧州出場ボーナス特化'
    };
  }
  return {
    bonus1Type: 'd1_stay',
    bonus1Label: 'D1残留',
    bonus2Type: 'd1_top10',
    bonus2Label: 'D1トップ10',
    bonusPerkLabel: '1部残留・トップ10ボーナス特化'
  };
}

/**
 * シーズン終了時にスポンサー契約の成果ボーナス達成を判定する
 */
function isSponsorBonusConditionMet(bonusType, club, ctx = {}) {
  if (!bonusType || !club) return false;
  const { d1Idx = -1, d2Idx = -1, d3Idx = -1, d4Idx = -1, ectQualifiedIds, euroQualifiedIds, d2PromotedIds, d3PromotedIds, d4PromotedIds } = ctx;
  switch (bonusType) {
    case 'ect_qualify':
      return Boolean(ectQualifiedIds && ectQualifiedIds.has(club.id));
    case 'euro_qualify':
      return Boolean(euroQualifiedIds && euroQualifiedIds.has(club.id));
    case 'd1_title':
      return d1Idx === 0;
    case 'd1_top8':
      return d1Idx >= 0 && d1Idx < 8;
    case 'd1_top10':
      return d1Idx >= 0 && d1Idx < 10;
    case 'd1_stay':
      return d1Idx >= 0 && d1Idx < 17;
    case 'd2_top8':
    case 'd2_top6':
      return d2Idx >= 0 && d2Idx < 8;
    case 'd2_promote':
      return Boolean((d2PromotedIds && d2PromotedIds.has(club.id)) || (d2Idx >= 0 && d2Idx < 2));
    case 'd3_top6':
      return d3Idx >= 0 && d3Idx < 6;
    case 'd3_promote':
      return Boolean((d3PromotedIds && d3PromotedIds.has(club.id)) || (d3Idx >= 0 && d3Idx < 2));
    case 'd4_top7':
      return d4Idx >= 0 && d4Idx < 7;
    case 'd4_promote':
      return Boolean((d4PromotedIds && d4PromotedIds.has(club.id)) || (d4Idx >= 0 && d4Idx < 3));
    default:
      return false;
  }
}

function resolveSponsorSignedDivision(sp) {
  if (!sp || typeof sp !== 'object') return 'd1';
  if (sp.signedDivision && ['d1', 'd2', 'd3', 'd4'].includes(sp.signedDivision)) return sp.signedDivision;
  const b1 = String(sp.bonus1Type || '');
  const b2 = String(sp.bonus2Type || '');
  if (b1.startsWith('d4_') || b2.startsWith('d4_')) return 'd4';
  if (b1.startsWith('d3_') || b2.startsWith('d3_')) return 'd3';
  if (b1.startsWith('d2_') || b2.startsWith('d2_')) return 'd2';
  return 'd1';
}

function isSponsorRelegationPenaltyApplicable(sp, currentDiv = 'd1') {
  if (!sp || !sp.relegationPenaltyPct) return false;
  const rankMap = { d1: 1, d2: 2, d3: 3, d4: 4 };
  const curRank = rankMap[currentDiv] || 1;
  const signedRank = rankMap[resolveSponsorSignedDivision(sp)] || 1;
  return curRank > signedRank;
}

function createSponsorContractFromTemplate(tpl, slotKey = 'chest', club = null) {
  if (!tpl) return null;
  const signedDivision = tpl.signedDivision || (club
    ? (club.isPlayer && typeof getPlayerDivision === 'function' ? getPlayerDivision() : (typeof getClubDivision === 'function' ? getClubDivision(club) : (club.division || 'd1')))
    : 'd1');
  const fallbackProf = club ? resolveClubSponsorBonusProfile(club) : {
    bonus1Type: 'ect_qualify',
    bonus1Label: 'ECT出場',
    bonus2Type: 'd1_title',
    bonus2Label: 'D1優勝'
  };
  return {
    id: tpl.id || `sp_${slotKey}_${Date.now()}`,
    slot: slotKey,
    signedDivision,
    name: tpl.name,
    sector: tpl.sector || 'パートナー',
    style: tpl.style || 'balanced',
    baseAnnual: tpl.baseAnnual || 0,
    signingBonus: tpl.signingBonus || 0,
    clBonus: tpl.clBonus || 0,
    titleBonus: tpl.titleBonus || 0,
    bonus1Type: tpl.bonus1Type || fallbackProf.bonus1Type,
    bonus1Label: tpl.bonus1Label || fallbackProf.bonus1Label,
    bonus2Type: tpl.bonus2Type || fallbackProf.bonus2Type,
    bonus2Label: tpl.bonus2Label || fallbackProf.bonus2Label,
    matchIncomeBonusPct: tpl.matchIncomeBonusPct || 0,
    relegationPenaltyPct: tpl.relegationPenaltyPct || 0,
    yearsRemaining: tpl.contractYears || randInt(1, 2),
    perkLabel: tpl.perkLabel || ''
  };
}

function getAllClubSponsorContracts(club) {
  if (!club) return [];
  if (club.sponsors && typeof club.sponsors === 'object') {
    const singleList = ['chest', 'sleeve', 'training', 'stadium'].map(k => club.sponsors[k]).filter(Boolean);
    const partnerList = Array.isArray(club.sponsors.partners) ? club.sponsors.partners.filter(Boolean) : [];
    return [...singleList, ...partnerList];
  }
  return club.sponsor ? [club.sponsor] : [];
}

function getClubTotalBaseSponsorIncome(club, isD2Club = false) {
  const slots = getAllClubSponsorContracts(club);
  if (slots.length === 0) return 0;
  const currentDiv = (typeof isD2Club === 'string' && ['d1', 'd2', 'd3', 'd4'].includes(isD2Club))
    ? isD2Club
    : (isD2Club
      ? (club && club.isPlayer && typeof getPlayerDivision === 'function' ? getPlayerDivision() : (club && typeof getClubDivision === 'function' ? getClubDivision(club) : ((club && club.division) || 'd2')))
      : 'd1');
  let total = 0;
  for (const sp of slots) {
    let val = typeof sp.baseAnnual === 'number' ? sp.baseAnnual : 0;
    if (isSponsorRelegationPenaltyApplicable(sp, currentDiv)) {
      val = Math.round(val * (1 - sp.relegationPenaltyPct / 100));
    }
    total += val;
  }
  return total;
}

function getClubSponsorMatchIncomeMultiplier(club) {
  const slots = getAllClubSponsorContracts(club);
  if (slots.length === 0) return 1.0;
  const sumPct = slots.reduce((acc, sp) => acc + (Number(sp.matchIncomeBonusPct) || 0), 0);
  return 1 + Math.min(0.25, Math.max(0, sumPct / 100));
}

function isPlayerSuspendedForComp(player, compCategory = 'league') {
  if (!player || !player.suspensionMatches) return false;
  const cat = compCategory === 'preseason' ? null : compCategory;
  if (!cat) return false;
  return (player.suspensionMatches[cat] || 0) > 0;
}

function resolveDisciplineCategory(compKey) {
  if (!compKey || compKey === 'd1' || compKey === 'd2' || compKey === 'd3' || compKey === 'd4' || compKey === 'league') return 'league';
  if (compKey === 'leagueCup' || compKey === 'nationalCup' || compKey === 'domesticCup' || compKey === 'faCup' || compKey === 'leagueTrophy') return 'domesticCup';
  if (compKey === 'championsCup' || compKey === 'europaCup' || compKey === 'conferenceCup' || compKey === 'euroCup' || compKey === 'euroLeaguePhase' || compKey === 'euroPlayoff') return 'euroCup';
  return 'preseason';
}

function resolveCurrentDisciplineCategory(club = null) {
  const isEuroType = (t) => t === 'euroLeaguePhase' || t === 'euroPlayoff' || t === 'championsCup' || t === 'europaCup' || t === 'conferenceCup';
  const isClubInEuro = (targetClub) => {
    if (!targetClub || typeof gameState === 'undefined' || !gameState || !gameState.competitions) return false;
    return ['championsCup', 'europaCup', 'conferenceCup'].some(ek => {
      const comp = gameState.competitions[ek];
      return Boolean(comp && Array.isArray(comp.participants) && comp.participants.some(p => p && p.id === targetClub.id));
    });
  };
  const fromDay = (d) => {
    if (!d) return null;
    if (d.isMatchDay) return 'league';
    if (d.isCupMatchDay) {
      const cType = d.cupCompType || 'nationalCup';
      if (isEuroType(cType) && club && !isClubInEuro(club)) return null;
      return resolveDisciplineCategory(cType);
    }
    return null;
  };
  const curDay = typeof getCurrentCalendarDay === 'function' ? getCurrentCalendarDay() : null;
  if (curDay && !curDay.played) {
    const todayCat = fromDay(curDay);
    if (todayCat) return todayCat;
  }
  if (typeof gameState !== 'undefined' && gameState && Array.isArray(gameState.calendar)) {
    const startIdx = Math.max(0, Number(gameState.currentDayIndex) || 0);
    for (let i = startIdx; i < gameState.calendar.length; i++) {
      const d = gameState.calendar[i];
      if (!d || d.played) continue;
      const cat = fromDay(d);
      if (cat) return cat;
    }
  }
  return 'league';
}

function autoAssignClubRoles(club) {
  if (!club || !Array.isArray(club.players) || club.players.length === 0) return;
  if (!club.roles) club.roles = { captainId: null, pkKickerId: null, setPieceKickerId: null };
  const active = club.players.filter(p => p && !p.isRetired && !(p.loanStatus && p.loanStatus.isLoanOut));
  if (active.length === 0) return;
  const isInj = (p) => Boolean((p.injuryDays || 0) > 0 || (p.injuryWeeks || 0) > 0);
  const healthyActive = active.filter(p => !isInj(p));
  const starters = healthyActive.filter(p => p.isStarter);
  const rolePool = starters.length >= 8 ? starters : (healthyActive.length > 0 ? healthyActive : active);
  const isRoleHolderValid = (id) => {
    if (!id) return false;
    const p = active.find(x => x.id === id);
    if (!p) return false;
    if (isInj(p) && healthyActive.length > 0) return false;
    // スタメンから外れている場合（控え落ち）は健康なスタメンへ自動切替
    if (starters.length >= 8 && !p.isStarter) return false;
    return true;
  };

  if (!isRoleHolderValid(club.roles.captainId)) {
    const cap = [...rolePool].sort((a, b) => ((b.age >= 25 ? 10 : 0) + getPlayerOverallRating(b)) - ((a.age >= 25 ? 10 : 0) + getPlayerOverallRating(a)))[0];
    club.roles.captainId = cap ? cap.id : null;
  }
  const nonGkPool = rolePool.filter(p => (p.assignedPos || p.primaryPosition || p.pos) !== 'GK');
  const kickPool = nonGkPool.length > 0 ? nonGkPool : rolePool;
  if (!isRoleHolderValid(club.roles.pkKickerId)) {
    const pkPosBonus = (p) => {
      const pos = p.assignedPos || p.primaryPosition || p.pos || 'CM';
      if (pos === 'CF' || pos === 'ST' || pos === 'SS') return 18;
      if (pos === 'AM' || pos === 'CAM' || pos === 'LW' || pos === 'RW') return 12;
      if (pos === 'LM' || pos === 'RM' || pos === 'CM') return 4;
      return -10;
    };
    const pk = [...kickPool].sort((a, b) => ((getPlayerFiveAttributes(b).finishing || 50) + pkPosBonus(b)) - ((getPlayerFiveAttributes(a).finishing || 50) + pkPosBonus(a)))[0] || rolePool[0];
    club.roles.pkKickerId = pk ? pk.id : null;
  }
  if (!isRoleHolderValid(club.roles.setPieceKickerId)) {
    const sp = [...kickPool].sort((a, b) => {
      const sa = (getPlayerFiveAttributes(a).passing || 50) + (['AM', 'CM', 'LW', 'RW', 'LM', 'RM'].includes(a.assignedPos || a.primaryPosition || a.pos) ? 10 : 0);
      const sb = (getPlayerFiveAttributes(b).passing || 50) + (['AM', 'CM', 'LW', 'RW', 'LM', 'RM'].includes(b.assignedPos || b.primaryPosition || b.pos) ? 10 : 0);
      return sb - sa;
    })[0] || rolePool[0];
    club.roles.setPieceKickerId = sp ? sp.id : null;
  }
}

/**
 * 霧（Fog of War）を適用した選手表示データを返す
 */
function getPlayerScoutedView(player, isPlayerClub = false) {
  if (!player) return null;
  const trueOvr = typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(player) : 70;
  if (isPlayerClub) {
    return {
      isScouted: true,
      scoutLevel: 2,
      ovrDisplay: `${trueOvr}`,
      ovrMin: trueOvr,
      ovrMax: trueOvr,
      curveDisplay: '',
      feeKnown: true
    };
  }
  const intel = (typeof gameState !== 'undefined' && gameState.scoutingIntel && gameState.scoutingIntel[player.id])
    ? gameState.scoutingIntel[player.id]
    : { progress: 0, level: 0 };
  const lv = intel.level || 0;
  if (lv >= 2) {
    return {
      isScouted: true,
      scoutLevel: 2,
      ovrDisplay: `${trueOvr}`,
      ovrMin: trueOvr,
      ovrMax: trueOvr,
      curveDisplay: '',
      feeKnown: true
    };
  }
  const hash = String(player.id || 'p').split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 13, 0);
  const spread = lv === 1 ? 2 : 5;
  const shift = (hash % (spread + 1)) - Math.floor(spread / 2);
  const minOvr = clamp(trueOvr - spread + shift, 45, trueOvr);
  const maxOvr = clamp(Math.max(minOvr + (lv === 1 ? 2 : 4), trueOvr + spread + shift), trueOvr, 99);
  return {
    isScouted: false,
    scoutLevel: lv,
    ovrDisplay: `${minOvr}~${maxOvr}`,
    ovrMin: minOvr,
    ovrMax: maxOvr,
    curveDisplay: '',
    feeKnown: true
  };
}

function assignScoutToPlayer(playerId) {
  if (!playerId || typeof gameState === 'undefined') return { ok: false, reason: 'invalid' };
  if (!gameState.scoutingIntel) gameState.scoutingIntel = {};
  if (!Array.isArray(gameState.activeScoutAssignments)) gameState.activeScoutAssignments = [];
  const existingIntel = gameState.scoutingIntel[playerId];
  if (existingIntel && existingIntel.level >= 2) {
    return { ok: false, reason: 'already_complete' };
  }
  if (gameState.activeScoutAssignments.some(a => a.playerId === playerId)) {
    return { ok: false, reason: 'already_assigned' };
  }
  const sLv = (gameState.facilities && gameState.facilities.scouting) ? gameState.facilities.scouting : 1;
  const maxSlots = 2 + (sLv - 1);
  if (gameState.activeScoutAssignments.length >= maxSlots) {
    return { ok: false, reason: 'slots_full', maxSlots };
  }
  const baseDays = Math.max(3, 8 - Math.floor((sLv - 1) / 2));
  const gmPassive = typeof getGmBackgroundPassive === 'function' ? getGmBackgroundPassive(gameState) : null;
  const scoutMult = gmPassive && typeof gmPassive.scoutDaysMultiplier === 'number' ? gmPassive.scoutDaysMultiplier : 1.0;
  const totalDays = Math.max(2, Math.round(baseDays * scoutMult));
  gameState.activeScoutAssignments.push({ playerId, daysRemaining: totalDays, totalDays });
  if (!gameState.scoutingIntel[playerId]) {
    gameState.scoutingIntel[playerId] = { progress: 0, level: 0, discoveredAtDay: null };
  }
  if (!Array.isArray(gameState.targetShortlist)) {
    gameState.targetShortlist = [];
  }
  if (!gameState.targetShortlist.includes(playerId)) {
    gameState.targetShortlist.push(playerId);
  }
  return { ok: true, totalDays };
}

function advanceScoutingProgressDaily() {
  if (typeof gameState === 'undefined' || !Array.isArray(gameState.activeScoutAssignments) || gameState.activeScoutAssignments.length === 0) return;
  if (!gameState.scoutingIntel) gameState.scoutingIntel = {};
  const playerClub = typeof getPlayerClub === 'function' ? getPlayerClub() : null;
  const ownedIds = new Set(playerClub && Array.isArray(playerClub.players) ? playerClub.players.map(p => p && p.id).filter(Boolean) : []);
  const remaining = [];
  const completedReports = [];
  for (const task of gameState.activeScoutAssignments) {
    if (!task || !task.playerId) continue;
    // 調査完了前にすでに自クラブへ加入済みの選手はタスクを静かに解除（調査結果を出さない）
    if (ownedIds.has(task.playerId)) {
      gameState.scoutingIntel[task.playerId] = { progress: 100, level: 2, discoveredAtDay: gameState.currentDayIndex || 0 };
      continue;
    }
    task.daysRemaining = Math.max(0, (task.daysRemaining || 1) - 1);
    const doneRatio = 1 - (task.daysRemaining / Math.max(1, task.totalDays || 5));
    const intel = gameState.scoutingIntel[task.playerId] || { progress: 0, level: 0, discoveredAtDay: null };
    intel.progress = Math.round(doneRatio * 100);
    if (doneRatio >= 0.5 && intel.level < 1) intel.level = 1;
    if (task.daysRemaining <= 0) {
      intel.level = 2;
      intel.progress = 100;
      intel.discoveredAtDay = gameState.currentDayIndex || 0;
      gameState.scoutingIntel[task.playerId] = intel;
      if (typeof findTransferTargetWithSeller === 'function') {
        const res = findTransferTargetWithSeller(task.playerId);
        if (!res || !res.player) continue;
        const p = res.player;
        const pName = p.name || task.playerId;
        const pPos = p.primaryPosition || p.pos || '';
        const pOvr = typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(p) : null;
        completedReports.push({ playerId: task.playerId, player: p, club: res.sellerClub || null, name: pName, pos: pPos, ovr: pOvr });
        if (typeof addDailyLog === 'function') {
          addDailyLog(`【スカウト報告】${pName} の詳細調査が完了し、全能力・成長曲線・契約条件が判明しました。`);
        }
        if (typeof addInboxMessage === 'function') {
          addInboxMessage({
            senderType: 'scout',
            senderName: 'チーフスカウト',
            title: `詳細スカウト完了：${pPos ? pPos + ' ' : ''}${pName}`,
            body: `${pName}の詳細調査が完了し、プレースタイルや実力評価、獲得条件がすべて判明しました。交渉や獲得候補の検討にお役立てください。`,
            actionType: 'open-player-profile',
            actionLabel: '選手詳細を見る',
            actionPayload: task.playerId
          });
        }
      }
    } else {
      gameState.scoutingIntel[task.playerId] = intel;
      remaining.push(task);
    }
  }
  gameState.activeScoutAssignments = remaining;

  // 同日完了したスカウトレポートを1つのモーダルに集約して表示
  if (completedReports.length > 0 && typeof showSecretaryModal === 'function') {
    const isSingle = completedReports.length === 1;
    const first = completedReports[0];
    const rowsHtml = completedReports.map(r => {
      const avHtml = typeof getPlayerAvatarHtml === 'function' ? getPlayerAvatarHtml(r.player, r.club, 'avatar-xs', 28) : '';
      const ovrCls = r.ovr && typeof getOvrTierClass === 'function' ? getOvrTierClass(r.ovr) : '';
      const posBadge = r.pos ? `<span class="pos-inline pos-${r.pos} mono" style="font-weight:800;margin-right:4px;">${r.pos}</span>` : '';
      return `
        <div class="gm-modal-flat-row" style="cursor:pointer;" data-open-player-id="${r.playerId}">
          <span class="gm-modal-flat-label" style="display:inline-flex;align-items:center;gap:8px;color:var(--text-main);">
            ${avHtml}
            <span>${posBadge}<strong>${r.name}</strong> <span class="text-muted mono" style="font-size:11px;">${r.player.age || '-'}歳</span></span>
          </span>
          <span class="gm-modal-flat-val mono ${ovrCls}">OVR ${r.ovr || '-'}</span>
        </div>
      `;
    }).join('');
    showSecretaryModal({
      topic: 'スカウト報告',
      title: isSingle
        ? `詳細調査完了：${first.pos ? first.pos + ' ' : ''}${first.name}`
        : `詳細調査完了（${completedReports.length}名）`,
      speech: isSingle
        ? `チーフスカウトより ${first.name} の詳細調査レポートが届きました。実力評価と契約条件のすべてが判明しております。`
        : `チーフスカウトより本日 ${completedReports.length}名 の詳細調査レポートが届きました。各選手の実力評価と契約条件が判明しております。`,
      detailHtml: `<div class="gm-modal-flat-list">${rowsHtml}</div>`,
      actions: isSingle
        ? [
            {
              label: '選手詳細を確認する',
              className: 'btn btn-primary',
              onClick: () => {
                if (typeof openPlayerProfileModal === 'function') openPlayerProfileModal(first.playerId);
              }
            },
            {
              label: '閉じる',
              className: 'btn btn-secondary',
              onClick: () => { if (typeof renderAll === 'function') renderAll(); }
            }
          ]
        : [
            {
              label: '獲得ターゲットを見る',
              className: 'btn btn-primary',
              onClick: () => {
                if (typeof switchTab === 'function') switchTab('market');
                if (typeof renderAll === 'function') renderAll();
              }
            },
            {
              label: '閉じる',
              className: 'btn btn-secondary',
              onClick: () => { if (typeof renderAll === 'function') renderAll(); }
            }
          ]
    });
  }
}

/**
 * クラブのチーム連携＆戦術浸透度(%)を算出・同期する（浸透度は試合終了時のみ増減）
 */
function calculateClubChemistryAndFamiliarity(club, options = {}) {
  if (!club) return { chemistry: 75, familiarity: 75 };
  const starters = (club.players || []).filter(p => p && p.isStarter && !p.isRetired);
  if (starters.length === 0) return { chemistry: 75, familiarity: 75 };

  const avgMorale = starters.reduce((acc, p) => acc + (typeof p.morale === 'number' ? p.morale : 75), 0) / starters.length;
  const adaptingCount = starters.filter(p => (p.adaptationDays || 0) > 0).length;
  const captainInXI = Boolean(club.roles && club.roles.captainId && starters.some(p => p.id === club.roles.captainId));
  const chem = clamp(Math.round(68 + (avgMorale - 70) * 0.35 - adaptingCount * 4 + (captainInXI ? 3 : 0)), 35, 99);

  const curFam = typeof club.tacticalFamiliarity === 'number' ? club.tacticalFamiliarity : 75;
  let fam = clamp(Math.round(curFam), 40, 99);
  if (options && options.isPostMatch) {
    const mgr = club.manager;
    const mgrTrust = mgr && typeof mgr.trust === 'number' ? mgr.trust : 80;
    if (!mgr || mgrTrust < 40) {
      fam = clamp(Math.round(curFam - 4), 40, 99);
    } else {
      const formMatch = club.formation === mgr.preferredFormation ? 1 : 0;
      const tacMatch = normalizeTacticKey(club.tactic) === normalizeTacticKey(mgr.preferredTactic) ? 1 : 0;
      const matches = formMatch + tacMatch;
      let delta = 0;
      if (matches === 2) delta = 3;
      else if (matches === 1) delta = curFam < 78 ? 1 : (curFam > 82 ? -1 : 0);
      else delta = -4;
      fam = clamp(Math.round(curFam + delta), 40, 99);
    }
  }

  club.teamChemistry = chem;
  club.tacticalFamiliarity = fam;
  return { chemistry: chem, familiarity: fam };
}

/**
 * 試合後の選手モラル・序列不満・キャプテン仲裁を更新
 */
function updatePlayerMoraleAndStatuses(club, starters = [], playedSubs = [], won = false, drawn = false) {
  if (!club || !Array.isArray(club.players)) return;
  const playedIds = new Set([...starters, ...playedSubs].filter(Boolean).map(p => p.id));
  const captain = club.roles && club.roles.captainId ? club.players.find(p => p.id === club.roles.captainId) : null;
  const captainLeadership = captain ? (captain.age >= 26 ? 1.2 : 0.8) : 0.5;

  for (const p of club.players) {
    if (!p || p.isRetired || (p.loanStatus && p.loanStatus.isLoanOut)) continue;
    ensurePlayerRealismFields(p);
    if ((p.injuryDays || 0) > 0 || (p.injuryWeeks || 0) > 0) continue;

    const didPlay = playedIds.has(p.id);
    let delta = won ? 2 : (drawn ? 0 : -2);

    if (didPlay) {
      delta += 2;
      if (p.unhappyReason === 'playing_time' && p.morale >= 55) {
        p.unhappyReason = null;
        p.transferRequested = false;
      }
    } else {
      if (p.squadStatus === 'key') delta -= 6;
      else if (p.squadStatus === 'first_team') delta -= 4;
      else if (p.squadStatus === 'rotation') delta -= 1;
    }

    if (delta < 0 && captainLeadership >= 1.0 && Math.random() < 0.35) {
      delta = Math.min(0, delta + 2);
    }

    p.morale = clamp((p.morale || 75) + delta, 10, 100);
    if (p.morale <= 35 && !didPlay && (p.squadStatus === 'key' || p.squadStatus === 'first_team')) {
      p.unhappyReason = 'playing_time';
      if (p.morale <= 22 && !p.transferRequested) {
        p.transferRequested = true;
        if (club.isPlayer && typeof addDailyLog === 'function') {
          addDailyLog(`【ロッカー不満】#${p.squadNumber || '-'} ${p.name} が出場機会の少なさに不満を募らせ、移籍志願を申し出ました！`);
        }
      }
    }
  }
}

/**
 * 3年累積赤字に基づくPSR（収益性と持続可能性に関する規則）評価
 */
function evaluateClubPSR(club) {
  if (!club || !Array.isArray(club.psrHistory)) return { total3YrNet: 0, isBreach: false, pointsDeduction: 0 };
  const recent3 = club.psrHistory.slice(-3);
  const total3YrNet = recent3.reduce((acc, row) => acc + (row.netProfit || 0), 0);
  const clubDiv = typeof getClubDivision === 'function' ? getClubDivision(club) : (club.division || 'd1');
  const limitByDiv = {
    d1: typeof PSR_MAX_3YR_DEFICIT === 'number' ? PSR_MAX_3YR_DEFICIT : -105000,
    d2: -39000,
    d3: -12000,
    d4: -5000
  };
  const limit = limitByDiv[clubDiv] || -105000;
  const severeMargin = clubDiv === 'd1' ? 30000 : (clubDiv === 'd2' ? 12000 : (clubDiv === 'd3' ? 4000 : 2000));
  const isBreach = total3YrNet < limit;
  const pointsDeduction = isBreach ? (total3YrNet < limit - severeMargin ? 10 : 6) : 0;
  return { total3YrNet, isBreach, pointsDeduction, limit };
}

/**
 * 試合後の理事会（ボード）信頼度更新
 */
function updateBoardConfidenceAfterMatch(club, compCategory, won, drawn) {
  if (!club) return;
  ensureClubRealismFields(club);
  let rank = 0;
  let totalClubs = 20;
  const clubDiv = typeof getClubDivision === 'function' ? getClubDivision(club) : (club.division || 'd1');
  const divMeta = typeof getDivisionMeta === 'function' ? getDivisionMeta(clubDiv) : null;
  const target = (club.boardExpectations && club.boardExpectations.targetRank) || club.targetRank || 8;
  if (compCategory === 'league' && typeof getSortedStandings === 'function') {
    const rawClubs = (clubDiv !== 'd1' && typeof getLeagueClubsByDivision === 'function')
      ? getLeagueClubsByDivision(clubDiv)
      : null;
    const table = (Array.isArray(rawClubs) && rawClubs.length > 0)
      ? [...rawClubs].sort((a, b) => (b.pts || 0) - (a.pts || 0) || (b.gd || 0) - (a.gd || 0))
      : getSortedStandings();
    totalClubs = table.length || (divMeta && (divMeta.clubCount || divMeta.clubsCount)) || 20;
    rank = table.findIndex(c => c.id === club.id) + 1;
  }

  const curWeek = (typeof gameState !== 'undefined' && gameState && typeof gameState.currentWeek === 'number') ? gameState.currentWeek : 0;
  const totalWeeks = (typeof gameState !== 'undefined' && gameState && gameState.totalWeeks) ? gameState.totalWeeks : 38;
  const relCount = (divMeta && typeof divMeta.relegateCount === 'number') ? divMeta.relegateCount : 3;
  const isInRelegationDanger = relCount > 0 && rank > 0 && rank > (totalClubs - relCount);

  const isInToleranceZone = compCategory === 'league' && rank > 0 && rank <= target + 3;
  let delta = won ? 2 : (drawn ? 0 : (isInToleranceZone ? -1 : -2));

  // 開幕から第8節までは順位の変動が大きいため、順位ペナルティを免除（目標圏内ボーナスのみ適用）
  if (compCategory === 'league' && rank > 0) {
    if (rank <= target) {
      delta += 1;
    } else if (curWeek >= 9) {
      if ((isInRelegationDanger && target < totalClubs - relCount) || rank >= target + 6) {
        delta -= 2;
      } else if (rank >= target + 4) {
        delta -= 1;
      }
    }
  }

  // 監督実データ統計（短命任期率に基づくプレッシャー係数）を順位未達時の理事会信頼低下に穏やかに反映
  if (delta < 0 && typeof MANAGER_PATTERN_MODEL !== 'undefined' && MANAGER_PATTERN_MODEL && MANAGER_PATTERN_MODEL.boardPressure) {
    const pScale = Number(MANAGER_PATTERN_MODEL.boardPressure.sackingPressureScale) || 1.0;
    delta = Math.round(delta * clamp(pScale, 0.9, 1.25));
  }

  // 昇格初年度または途中就任シーズンの前半戦はハネムーン期間として減点を緩和（約0.7倍）
  if (delta < 0 && club.isPlayer && typeof gameState !== 'undefined' && gameState) {
    const isPromotedFirstYear = Boolean(gameState.lastPromotionRelegation && gameState.lastPromotionRelegation.isPlayerPromoted);
    const isMidSeasonRescue = Boolean(gameState.midSeasonAppointment && gameState.midSeasonAppointment.season === gameState.season && gameState.midSeasonAppointment.clubId === club.id);
    if ((isPromotedFirstYear && curWeek <= Math.floor(totalWeeks * 0.5)) || isMidSeasonRescue) {
      delta = Math.ceil(delta * 0.7);
    }
  }

  // 緊急理事会の短期公約（5試合の猶予期間）進行中は途中での強制解任をブロック
  const hasActiveShortPledge = Boolean(
    club.isPlayer && typeof gameState !== 'undefined' && gameState &&
    gameState.gmShortTermPledge && gameState.gmShortTermPledge.active &&
    gameState.gmShortTermPledge.clubId === club.id
  );
  const minConf = hasActiveShortPledge ? 11 : 0;
  club.boardConfidence = clamp((club.boardConfidence ?? 75) + delta, minConf, 100);

  const customRules = (club.isPlayer && typeof AppMonetization !== 'undefined' && AppMonetization && typeof AppMonetization.getCustomRules === 'function')
    ? AppMonetization.getCustomRules()
    : { noSacking: false, boardTolerance: 1.0 };
  if (club.isPlayer && customRules.noSacking) {
    gameState.pendingBoardCrisis = false;
    club.boardConfidence = Math.max(40, club.boardConfidence || 40);
    return;
  }
  if (club.isPlayer && club.boardConfidence >= 25 && gameState.pendingBoardCrisis) {
    gameState.pendingBoardCrisis = false;
  }
  const sackThreshold = Math.max(3, Math.round(10 / Math.max(0.8, customRules.boardTolerance || 1.0)));
  if (club.isPlayer && !hasActiveShortPledge && club.boardConfidence <= sackThreshold && !gameState.isSeasonOver && !gameState.isGameOver) {
    gameState.pendingBoardCrisis = true;
    gameState.pendingBoardCrisisReason = 'confidence';
  }
}

// ==========================================================================
// 9. 国籍比率生成・25人登録ルール＆ホームグロウン（HG）評価
// ==========================================================================

/**
 * 指定確率 homeRatio で自国籍（homeNat）を抽選し、それ以外は他国から均等抽選する
 */
function pickWeightedNationality(homeRatio = 0.48, homeNat = null, leagueProfileKey = null, rng = Math.random) {
  const rules = typeof SQUAD_NATIONALITY_RULES !== 'undefined' ? SQUAD_NATIONALITY_RULES : null;
  const targetHome = homeNat || (rules && rules.HOME_NATIONALITY) || 'England';
  const natList = (typeof NATIONALITIES !== 'undefined' && Array.isArray(NATIONALITIES) && NATIONALITIES.length > 0)
    ? NATIONALITIES
    : ['England', 'France', 'Spain', 'Germany', 'Italy', 'Netherlands', 'Portugal', 'Brazil', 'Argentina', 'Belgium', 'Croatia', 'Japan'];

  // 実データ統計（PLAYER_DEMOGRAPHICS_MODEL.nationalityByDiv）によるイングランド1〜4部の自国籍＆外国人比率参照
  const divNatModel = (typeof PLAYER_DEMOGRAPHICS_MODEL !== 'undefined' && PLAYER_DEMOGRAPHICS_MODEL && PLAYER_DEMOGRAPHICS_MODEL.nationalityByDiv)
    ? PLAYER_DEMOGRAPHICS_MODEL.nationalityByDiv
    : null;
  const divKeyMatch = (leagueProfileKey && divNatModel && divNatModel[leagueProfileKey]) ? leagueProfileKey : null;
  const effectiveHomeRatio = (divKeyMatch && targetHome === 'England' && typeof divNatModel[divKeyMatch].homeRatio === 'number')
    ? divNatModel[divKeyMatch].homeRatio
    : homeRatio;

  if (rng() < effectiveHomeRatio) {
    return targetHome;
  }
  const others = natList.filter(n => n !== targetHome);
  if (others.length === 0) return targetHome;

  const baseWeights = (typeof NATIONALITY_DEFAULT_WEIGHTS !== 'undefined') ? NATIONALITY_DEFAULT_WEIGHTS : {};
  const profKey = leagueProfileKey || targetHome;
  const leagueProf = (typeof LEAGUE_NATIONALITY_PROFILES !== 'undefined' && profKey) ? LEAGUE_NATIONALITY_PROFILES[profKey] : null;
  const boosts = (leagueProf && leagueProf.foreignBoosts) ? leagueProf.foreignBoosts : {};
  const statForeignWeights = (divKeyMatch && divNatModel[divKeyMatch].foreignWeights)
    ? divNatModel[divKeyMatch].foreignWeights
    : null;

  let totalWeight = 0;
  const weights = others.map(n => {
    const base = typeof baseWeights[n] === 'number' ? baseWeights[n] : 1;
    const mult = typeof boosts[n] === 'number' ? boosts[n] : 1;
    const statW = (statForeignWeights && typeof statForeignWeights[n] === 'number')
      ? statForeignWeights[n] * 25
      : null;
    const w = Math.max(0.05, statW !== null ? (base * 0.4 + statW * 0.6) * mult : base * mult);
    totalWeight += w;
    return w;
  });

  if (totalWeight <= 0) {
    return others[Math.floor(rng() * others.length)];
  }
  let roll = rng() * totalWeight;
  for (let i = 0; i < others.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return others[i];
  }
  return others[others.length - 1];
}

/**
 * 選手がホームグロウン（HG）資格を持つか判定する
 * （England国籍、または自クラブユース昇格選手 isYouthGraduate）
 */
function isPlayerEuEligible(player) {
  if (!player) return false;
  if (player.isYouthGraduate === true) return true;
  if (typeof isEuNationality === 'function') return isEuNationality(player.nationality);
  return player.nationality === 'Spain';
}
if (typeof window !== 'undefined') {
  window.isPlayerEuEligible = isPlayerEuEligible;
}

function isPlayerHomegrown(player) {
  if (!player) return false;
  const activeCC = typeof getActiveCountry === 'function' ? getActiveCountry() : 'ENG';
  if (player.isYouthGraduate === true) return true;
  if (activeCC === 'ENG') {
    if (player.isHomegrown === true) return true;
    const homeNat = (typeof SQUAD_NATIONALITY_RULES !== 'undefined' && SQUAD_NATIONALITY_RULES.HOME_NATIONALITY) || 'England';
    return player.nationality === homeNat;
  }
  const countryHomeNatMap = { ENG: 'England', ESP: 'Spain', ITA: 'Italy', GER: 'Germany', FRA: 'France' };
  const homeNat = countryHomeNatMap[activeCC] || 'England';
  return player.nationality === homeNat;
}

/**
 * 21歳以下（U-21免除対象）か判定する
 */
function isPlayerU21Exempt(player) {
  if (!player) return false;
  const maxAge = (typeof SQUAD_NATIONALITY_RULES !== 'undefined' && SQUAD_NATIONALITY_RULES.U21_EXEMPT_MAX_AGE) || 21;
  return (player.age || 22) <= maxAge;
}

/**
 * クラブの25人シニア登録ルール＆ホームグロウン／非HG枠の使用状況を評価する
 */
function evaluateClubNationalityRules(club) {
  const rules = typeof SQUAD_NATIONALITY_RULES !== 'undefined' ? SQUAD_NATIONALITY_RULES : {
    MAX_SENIOR_SQUAD: 25,
    MIN_HOMEGROWN_TARGET: 8,
    MAX_NON_HG_SLOTS: 17,
    U21_EXEMPT_MAX_AGE: 21,
    BASE_BENCH_LIMIT: 9,
    MIN_BENCH_LIMIT: 3
  };
  const activePlayers = (club && Array.isArray(club.players))
    ? club.players.filter(p => p && !p.isRetired && !(p.loanStatus && p.loanStatus.isLoanOut))
    : [];

  const activeCC = typeof getActiveCountry === 'function' ? getActiveCountry() : 'ENG';
  const clubCountry = (club && club.country) ? String(club.country).toUpperCase() : null;
  const isForeignClub = Boolean(
    club && !club.isPlayer && (
      (clubCountry && clubCountry !== activeCC)
      || club.isForeign
      || club.isEuroClub
      || (activePlayers.length > 0 && activePlayers.some(p => p && p.euroClubId))
    )
  );
  const activeCfg = typeof getCountryLeagueConfig === 'function' ? getCountryLeagueConfig(activeCC) : null;
  const ruleMode = isForeignClub
    ? 'open'
    : ((activeCfg && activeCfg.registrationRule) || (activeCC === 'ENG' ? 'hg' : 'non_eu'));
  const isNonEuRule = ruleMode === 'non_eu';
  const isOpenRule = ruleMode === 'open';

  let seniorCount = 0;
  let seniorHgCount = 0;
  let totalHgCount = 0;
  let nonHgCount = 0;
  let u21ExemptCount = 0;

  for (const p of activePlayers) {
    const eligible = isOpenRule ? true : (isNonEuRule ? isPlayerEuEligible(p) : isPlayerHomegrown(p));
    const u21 = isPlayerU21Exempt(p);
    if (eligible) totalHgCount++;
    if (u21) {
      u21ExemptCount++;
    } else {
      seniorCount++;
      if (eligible) seniorHgCount++;
      else nonHgCount++;
    }
  }

  const maxSenior = rules.MAX_SENIOR_SQUAD || 25;
  const maxNonHg = isOpenRule
    ? null
    : (isNonEuRule
      ? ((activeCfg && typeof activeCfg.maxForeignSlots === 'number') ? activeCfg.maxForeignSlots : (rules.ESP_MAX_NON_EU_SLOTS || 3))
      : (rules.MAX_NON_HG_SLOTS || 17));
  const minHgTarget = (isNonEuRule || isOpenRule) ? 0 : (rules.MIN_HOMEGROWN_TARGET || 8);
  const baseBench = rules.BASE_BENCH_LIMIT || 9;
  const minBench = rules.MIN_BENCH_LIMIT || 3;

  const excessSenior = isForeignClub ? 0 : Math.max(0, seniorCount - maxSenior);
  const excessNonHg = isOpenRule ? 0 : Math.max(0, nonHgCount - maxNonHg);
  const benchPenaltySlots = isForeignClub ? 0 : Math.max(excessSenior, excessNonHg);
  const effectiveMaxBench = Math.max(minBench, baseBench - benchPenaltySlots);
  const isWarning = !isForeignClub && (excessSenior > 0 || excessNonHg > 0);

  return {
    ruleMode,
    totalCount: activePlayers.length,
    seniorCount,
    maxSenior,
    seniorHgCount,
    totalHgCount,
    minHgTarget,
    nonHgCount,
    maxNonHg,
    u21ExemptCount,
    excessSenior,
    excessNonHg,
    benchPenaltySlots,
    effectiveMaxBench,
    isWarning
  };
}

/**
 * 登録枠ペナルティを反映した公式戦ベンチ入り上限人数を返す
 */
function getEffectiveBenchLimit(club) {
  const evalRes = evaluateClubNationalityRules(club);
  return evalRes.effectiveMaxBench;
}

// ==========================================================================
// 10. ユーススカウト派遣・選手発掘システム
// ==========================================================================

function getYouthScoutMaxSlots() {
  const sLv = (typeof gameState !== 'undefined' && gameState.facilities && gameState.facilities.scouting)
    ? gameState.facilities.scouting : 1;
  const curSeason = (typeof gameState !== 'undefined' && gameState.season) ? Number(gameState.season) : 1;
  const bonusSeason = (typeof gameState !== 'undefined' && Number(gameState.bonusYouthScoutSlotsSeasonNum) === curSeason)
    ? Math.max(0, Number(gameState.bonusYouthScoutSlotsSeason) || 0)
    : 0;
  return 1 + Math.floor((sLv - 1) / 3) + bonusSeason; // Lv1-3: 1枠, Lv4-6: 2枠, Lv7-9: 3枠, Lv10: 4枠（+リワード1枠）
}

function createYouthScoutProspect(regionDef, targetRole = 'ANY') {
  const usedNames = new Set();
  const managedList = typeof getAllManagedLeagueClubs === 'function' ? getAllManagedLeagueClubs() : (gameState.clubs || []);
  for (const c of managedList) {
    (c.players || []).forEach(p => usedNames.add(p.name));
    (c.youthSquad || []).forEach(y => usedNames.add(y.name));
  }
  (gameState.youthScoutReports || []).forEach(y => usedNames.add(y.name));

  let rolePool = ALL_POSITIONS;
  if (targetRole === 'GK') rolePool = ['GK'];
  else if (targetRole === 'DF') rolePool = ['CB', 'LB', 'RB'];
  else if (targetRole === 'MF') rolePool = ['DM', 'CM', 'LM', 'RM', 'AM'];
  else if (targetRole === 'FW') rolePool = ['CF', 'LW', 'RW'];
  const pos = rolePool[randInt(0, rolePool.length - 1)];

  const activeHomeNat = typeof getActiveHomeNationality === 'function' ? getActiveHomeNationality() : 'England';
  let nat = activeHomeNat;
  if (Math.random() >= (regionDef.homeProb || 0.5)) {
    const nats = regionDef.nationalities || [activeHomeNat];
    nat = nats[randInt(0, nats.length - 1)];
  }

  const sLv = (gameState.facilities && gameState.facilities.scouting) ? gameState.facilities.scouting : 1;
  const tLv = (gameState.facilities && gameState.facilities.training) ? gameState.facilities.training : 1;
  const pDiv = typeof getPlayerDivision === 'function' ? getPlayerDivision() : 'd1';
  const prospect = createYouthPlayer(pos, usedNames, nat, pDiv);
  prospect.age = randInt(14, 17);
  if (typeof ensurePlayerAvatarData === 'function') {
    delete prospect.avatarData;
    ensurePlayerAvatarData(prospect);
  }
  prospect.isHomegrown = (nat === activeHomeNat);
  prospect.isYouthGraduate = (nat === activeHomeNat);
  prospect.promotedFromYouth = false;
  prospect.seasonHistory = [];
  prospect.careerStats = { appearances: 0, goals: 0, assists: 0 };

  // スカウト網・練習施設Lvと地域ボーナスを反映した能力＆ポテンシャル再評価
  const boost = Math.floor((sLv - 1) * 0.45 + (tLv - 1) * 0.25 + (regionDef.potentialBonus || 0) * 0.5);
  const scoutCapByDiv = { d4: 55, d3: 61, d2: 67, d1: 74 };
  const sCap = scoutCapByDiv[pDiv] || 74;
  if (boost > 0) {
    const pAttrs = getPlayerFiveAttributes(prospect);
    for (const k of PLAYER_ATTR_KEYS) {
      if (pos === 'GK' && (k === 'finishing' || k === 'dribbling')) continue;
      pAttrs[k] = clamp((pAttrs[k] || 40) + randInt(0, boost), 20, k === 'stamina' ? sCap + 4 : sCap);
    }
    prospect.attributes = pAttrs;
  }
  const sBonusRoll = Math.random() - ((sLv - 1) * 0.004) - ((regionDef.potentialBonus || 0) * 0.006);
  if (sBonusRoll < 0.025) prospect.potential = 'S';
  else if (sBonusRoll < 0.155) prospect.potential = 'A';
  else if (sBonusRoll < 0.70) prospect.potential = 'B';
  else prospect.potential = 'C';
  prospect.potentialGrade = prospect.potential;
  if (typeof syncPlayerPotentialCap === 'function') {
    syncPlayerPotentialCap(prospect, { preserveHigher: false });
  }

  prospect.scoutRegionName = regionDef.name;
  return prospect;
}

function getYouthScoutMissionCost(region, durationMonths = 3) {
  if (!region) return 400;
  const base = region.cost || 400;
  const months = [3, 6, 9].includes(Number(durationMonths)) ? Number(durationMonths) : 3;
  const mult = months === 9 ? 2.5 : (months === 6 ? 1.8 : 1.0);
  return Math.round((base * mult) / 10) * 10;
}

function dispatchYouthScout(regionId, targetRole = 'ANY', durationMonths = 3) {
  const playerClub = typeof getPlayerClub === 'function' ? getPlayerClub() : null;
  if (!playerClub) return { ok: false, reason: 'クラブが見つかりません' };
  const regions = typeof YOUTH_SCOUT_REGIONS !== 'undefined' ? YOUTH_SCOUT_REGIONS : {};
  const region = regions[regionId];
  if (!region) return { ok: false, reason: '無効な地域です' };

  if (!Array.isArray(gameState.activeYouthScouts)) gameState.activeYouthScouts = [];
  const maxSlots = getYouthScoutMaxSlots();
  if (gameState.activeYouthScouts.length >= maxSlots) {
    return { ok: false, reason: `派遣枠の上限（${maxSlots}枠）に達しています` };
  }
  const months = [3, 6, 9].includes(Number(durationMonths)) ? Number(durationMonths) : 3;
  const totalCost = getYouthScoutMissionCost(region, months);
  if ((playerClub.funds || 0) < totalCost) {
    return { ok: false, reason: `資金不足です（必要費用: ${formatMoney(totalCost)}）` };
  }

  const totalDays = months * 30;
  const reportInterval = 30;
  playerClub.funds -= totalCost;
  if (typeof syncTransferBudgetWithFunds === 'function') syncTransferBudgetWithFunds(playerClub);
  gameState.activeYouthScouts.push({
    id: 'yscout_' + Math.random().toString(36).substr(2, 8),
    regionId: region.id,
    regionName: region.name,
    targetRole: targetRole || 'ANY',
    durationMonths: months,
    totalDays,
    daysRemaining: totalDays,
    reportInterval,
    daysUntilNextReport: reportInterval,
    reportsDelivered: 0,
    cost: totalCost
  });

  if (typeof addDailyLog === 'function') {
    addDailyLog(`【ユーススカウト派遣】${region.name}へ ${targetRole === 'ANY' ? '全ポジション' : targetRole} 担当スカウトを${months}ヶ月間派遣しました（毎月定期レポート送付 / 費用: -${formatMoney(totalCost)}）。`);
  }
  return { ok: true };
}

function recallYouthScout(taskId) {
  if (!Array.isArray(gameState.activeYouthScouts)) return false;
  const idx = gameState.activeYouthScouts.findIndex(t => t && t.id === taskId);
  if (idx === -1) return false;
  const [removed] = gameState.activeYouthScouts.splice(idx, 1);
  if (typeof addDailyLog === 'function') {
    addDailyLog(`【ユーススカウト帰還】${removed.regionName}のスカウトを呼び戻しました。`);
  }
  return true;
}

function advanceYouthScoutingDaily() {
  if (!Array.isArray(gameState.activeYouthScouts) || gameState.activeYouthScouts.length === 0) return;
  if (!Array.isArray(gameState.youthScoutReports)) gameState.youthScoutReports = [];
  const regions = typeof YOUTH_SCOUT_REGIONS !== 'undefined' ? YOUTH_SCOUT_REGIONS : {};
  const remaining = [];

  for (const task of gameState.activeYouthScouts) {
    if (!task) continue;
    const interval = task.reportInterval || 30;
    task.daysRemaining = Math.max(0, (task.daysRemaining || 1) - 1);
    task.daysUntilNextReport = Math.max(0, (typeof task.daysUntilNextReport === 'number' ? task.daysUntilNextReport : interval) - 1);

    if (task.daysUntilNextReport === 0 || task.daysRemaining === 0) {
      const activeHomeNat = typeof getActiveHomeNationality === 'function' ? getActiveHomeNationality() : 'England';
      const baseReg = (typeof getYouthScoutRegionDef === 'function' ? getYouthScoutRegionDef(task.regionId) : regions[task.regionId]) || { name: task.regionName || '国内', homeProb: 0.8, nationalities: [activeHomeNat], potentialBonus: 0 };
      const reg = { ...baseReg };
      const sLv = (gameState.facilities && gameState.facilities.scouting) ? gameState.facilities.scouting : 1;
      const scoutEff = typeof getFacilityConditionEfficiency === 'function' ? getFacilityConditionEfficiency('scouting') : 1.0;
      let satMatched = false;
      if (typeof getClubPrestigeState === 'function' && typeof SATELLITE_CLUB_REGIONS !== 'undefined') {
        const pr = getClubPrestigeState();
        const activeSats = Array.isArray(pr.satelliteClubs) ? pr.satelliteClubs : [];
        const regKey = String(task.regionId || '').toLowerCase();
        for (const sid of activeSats) {
          const sd = SATELLITE_CLUB_REGIONS.find(x => x && x.id === sid);
          if (sd && Array.isArray(sd.matchScoutRegions) && sd.matchScoutRegions.some(k => regKey.includes(k))) {
            reg.potentialBonus = (reg.potentialBonus || 0) + (sd.youthPotBonus || 2);
            satMatched = true;
            break;
          }
        }
      }
      const doubleChance = Math.min(0.75, (sLv >= 5 ? 0.45 * scoutEff : 0) + (satMatched ? 0.20 : 0));
      const foundCount = (doubleChance > 0 && Math.random() < doubleChance) ? 2 : 1;
      const foundNames = [];
      const foundInboxLabels = [];
      for (let i = 0; i < foundCount; i++) {
        if (gameState.youthScoutReports.length >= 12) gameState.youthScoutReports.shift();
        const prospect = createYouthScoutProspect(reg, task.targetRole);
        gameState.youthScoutReports.push(prospect);
        foundNames.push(`${prospect.pos} ${prospect.name} (${prospect.age}歳/POT:${prospect.potential})`);
        foundInboxLabels.push(`${prospect.pos} ${prospect.name}（${prospect.age}歳）`);
      }
      task.reportsDelivered = (task.reportsDelivered || 0) + 1;
      task.daysUntilNextReport = interval;

      if (typeof addDailyLog === 'function') {
        const suffix = task.daysRemaining === 0 ? '（任期満了・帰還）' : `（定期報告 #${task.reportsDelivered}）`;
        addDailyLog(`【ユース定期スカウト報告】${reg.name}からレポートが届き、${foundNames.join('・')} を発掘しました！${suffix}`);
      }
      if (typeof addInboxMessage === 'function' && foundNames.length > 0) {
        const suffix = task.daysRemaining === 0 ? '今回の報告をもって派遣期間を満了しました。' : '引き続き現地での発掘を継続します。';
        addInboxMessage({
          senderType: 'scout',
          senderName: `ユーススカウト（${reg.name}）`,
          title: `ユース発掘レポート到着（${foundNames.length}名）`,
          body: `${reg.name}での視察により、${foundInboxLabels.join('、')} を新たに発掘しました。${suffix}アカデミーでの育成やトップチーム昇格をご検討ください。`,
          actionType: 'goto-youth',
          actionLabel: 'ユース画面を確認',
          actionPayload: null
        });
        if (typeof showSecretaryModal === 'function') {
          showSecretaryModal({
            topic: 'ユース発掘報告',
            title: `ユーススカウト発掘レポート到着（${reg.name}）`,
            speech: `${reg.name}へ派遣していたユーススカウトから定期レポートが届きました。新たな原石が見つかっております。`,
            detailHtml: `<div class="gm-modal-flat-list"><div class="gm-modal-flat-row"><span class="gm-modal-flat-label">発掘候補</span><span class="gm-modal-flat-val">${foundNames.join(' / ')}</span></div></div>`,
            actions: [
              {
                label: 'ユース画面を確認する',
                className: 'btn btn-primary',
                onClick: () => {
                  if (typeof switchTab === 'function' && typeof switchFacilitiesSubtab === 'function') {
                    switchTab('facilities');
                    switchFacilitiesSubtab('youth');
                  }
                }
              },
              {
                label: '後で確認する',
                className: 'btn btn-secondary',
                onClick: () => { if (typeof renderAll === 'function') renderAll(); }
              }
            ]
          });
        }
      }
    }

    if (task.daysRemaining > 0) {
      remaining.push(task);
    }
  }
  gameState.activeYouthScouts = remaining;
}

function signYouthScoutReportToAcademy(playerId) {
  const playerClub = typeof getPlayerClub === 'function' ? getPlayerClub() : null;
  if (!playerClub || !Array.isArray(gameState.youthScoutReports)) return false;
  const idx = gameState.youthScoutReports.findIndex(p => p.id === playerId);
  if (idx === -1) return false;

  if (!Array.isArray(playerClub.youthSquad)) playerClub.youthSquad = [];
  const maxYouth = typeof MAX_YOUTH_SQUAD_SIZE === 'number' ? MAX_YOUTH_SQUAD_SIZE : 20;
  if (playerClub.youthSquad.length >= maxYouth) {
    if (typeof showToast === 'function') showToast(`ユースチーム所属上限（${maxYouth}名）に達しています`, 'warn');
    return false;
  }

  const [prospect] = gameState.youthScoutReports.splice(idx, 1);
  prospect.isYouth = true;
  prospect.isYouthGraduate = true;
  playerClub.youthSquad.push(prospect);
  if (typeof addDailyLog === 'function') {
    addDailyLog(`【ユース入団】発掘選手 ${prospect.pos} ${prospect.name}（${prospect.age}歳 / POT:${prospect.potential}）がユースチームに入団しました。`);
  }
  return true;
}

function promoteYouthScoutReportDirectly(playerId) {
  const playerClub = typeof getPlayerClub === 'function' ? getPlayerClub() : null;
  if (!playerClub || !Array.isArray(gameState.youthScoutReports)) return false;
  const idx = gameState.youthScoutReports.findIndex(p => p.id === playerId);
  if (idx === -1) return false;
  const targetProspect = gameState.youthScoutReports[idx];
  const minPromoteAge = typeof YOUTH_MIN_PROMOTION_AGE === 'number' ? YOUTH_MIN_PROMOTION_AGE : 16;
  if (targetProspect && (targetProspect.age || 18) < minPromoteAge) {
    if (typeof showToast === 'function') {
      showToast(`トップチーム昇格は${minPromoteAge}歳以上から可能です（現在 ${targetProspect.age}歳）`, 'warning');
    }
    return false;
  }
  const maxTop = typeof MAX_SQUAD_SIZE === 'number' ? MAX_SQUAD_SIZE : 50;
  if ((playerClub.players || []).length >= maxTop) {
    if (typeof showToast === 'function') showToast(`トップチーム枠上限（${maxTop}名）に達しています`, 'warn');
    return false;
  }

  const projectedDirectWage = 15;
  if (typeof checkWageBudgetAvailability === 'function') {
    const wCheck = checkWageBudgetAvailability(playerClub, projectedDirectWage);
    if (!wCheck.ok) {
      if (typeof showToast === 'function') showToast(wCheck.reason, 'warning');
      return false;
    }
  }
  const [prospect] = gameState.youthScoutReports.splice(idx, 1);
  const usedNums = new Set((playerClub.players || []).map(p => p.squadNumber).filter(n => typeof n === 'number'));
  if (Array.isArray(playerClub.retiredNumbers)) {
    playerClub.retiredNumbers.forEach(r => { if (r && r.number) usedNums.add(Number(r.number)); });
  }
  initPromotedYouthCareerFields(prospect, playerClub.name);
  prospect.wage = projectedDirectWage;
  prospect.salary = projectedDirectWage * 52;
  prospect.contractYears = 4;
  prospect.squadNumber = typeof pickAvailableSquadNumber === 'function' ? pickAvailableSquadNumber(prospect.pos, usedNums) : 45;
  prospect.squadStatus = 'prospect';
  prospect.transferFee = calculateTransferFee(prospect);
  if (typeof initPlayerClubHofBaseline === 'function') initPlayerClubHofBaseline(prospect, true);
  playerClub.players.push(prospect);
  if (typeof ensureValidSquadAndStarters === 'function') ensureValidSquadAndStarters(playerClub);
  if (typeof addDailyLog === 'function') {
    addDailyLog(`【発掘即昇格】${prospect.pos} #${prospect.squadNumber} ${prospect.name}（${prospect.age}歳）とプロ契約を締結しトップチームへ昇格させました！`);
  }
  return true;
}

function dismissYouthScoutReport(playerId) {
  if (!Array.isArray(gameState.youthScoutReports)) return false;
  const idx = gameState.youthScoutReports.findIndex(p => p.id === playerId);
  if (idx === -1) return false;
  gameState.youthScoutReports.splice(idx, 1);
  return true;
}

// ==========================================================================
// 11. 秘書役ブリーフィング ＆ 監督からの補強希望分析
// ==========================================================================

/**
 * 現在担当中の秘書オブジェクトを返す
 */
function getActiveSecretary() {
  const list = (typeof SECRETARIES_DATABASE !== 'undefined' && Array.isArray(SECRETARIES_DATABASE))
    ? SECRETARIES_DATABASE
    : [];
  if (list.length === 0) {
    return {
      id: 'sec_claire',
      name: 'C. Bennett',
      fullName: 'Claire Bennett',
      nationality: 'England',
      age: 27,
      roleLabel: 'チーフセクレタリー',
      specialty: '財務・日程管理',
      tone: 'polite',
      kitColors: ['#1e293b', '#38bdf8'],
      bio: 'クラブの財務管理とスケジュール調整を統括するチーフ秘書。',
      avatarData: { skinColor: 'fair', hairStyle: 'long', hairColor: 'blond', facialHair: 'none', accessories: 'glasses', eyeVariant: 2, isFemale: true }
    };
  }
  const secId = (typeof gameState !== 'undefined' && gameState.secretaryId) ? gameState.secretaryId : list[0].id;
  return list.find(s => s.id === secId) || list[0];
}

/**
 * 秘書の口調・現在状況に応じた進行ブリーフィング文を生成
 */
function getSecretaryBriefingText(club) {
  const sec = getActiveSecretary();
  const tone = sec.tone || 'polite';
  const curDay = (typeof getCurrentCalendarDay === 'function') ? getCurrentCalendarDay() : null;
  const isMatchPending = (typeof isTodayMatchDayPending === 'function') ? isTodayMatchDayPending() : false;
  const unreadCount = (typeof gameState !== 'undefined' && Array.isArray(gameState.inboxMessages))
    ? gameState.inboxMessages.filter(m => m && !m.read).length
    : 0;
  const activeOffers = (typeof gameState !== 'undefined' && Array.isArray(gameState.incomingOffers))
    ? gameState.incomingOffers.filter(o => o && (o.status === 'pending' || o.status === 'negotiating' || o.status === 'counter_agreed') && ((o.daysLeft ?? 1) > 0))
    : [];
  const wish = (typeof gameState !== 'undefined') ? gameState.managerWishes : null;
  const injuredStarters = club && Array.isArray(club.players)
    ? club.players.filter(p => p && p.isStarter && (p.injuryWeeks || 0) > 0)
    : [];
  const expiringCount = club && Array.isArray(club.players)
    ? club.players.filter(p => p && p.contractYears <= 1 && !p.contractRefused && !(p.loanStatus && (p.loanStatus.isLoan || p.loanStatus.isLoanOut))).length
    : 0;

  if (typeof gameState !== 'undefined' && gameState.isGameOver) {
    return tone === 'active'
      ? '理事会から厳しい決定が下りました。次のキャリアへ再出発の準備を整えましょう。'
      : (tone === 'calm'
        ? '残念ながら現行体制での継続は困難となりました。記録を確認し、新たな一歩をご検討ください。'
        : '残念なお知らせですが、債務超過により解任通告が届いております。');
  }

  if (club && (club.funds || 0) < 0) {
    return tone === 'active'
      ? `クラブ資金が赤字（${typeof formatMoney === 'function' ? formatMoney(club.funds) : club.funds}）です。選手売却や給与整理を急ぎましょう。`
      : (tone === 'calm'
        ? `資金繰りがマイナス圏に入っています。次季開幕前の黒字転換へ向けた財務対策が最優先です。`
        : `現在クラブ資金が赤字となっております。契約・放出による早急な収支改善をご検討ください。`);
  }

  if (typeof gameState !== 'undefined' && gameState.isSeasonOver) {
    return tone === 'active'
      ? 'オフシーズンに入りました。契約更新と移籍市場の補強を終えたら、新シーズン開幕へ進みましょう。'
      : (tone === 'calm'
        ? 'シーズン総括の時期です。契約満了選手の整理と来季に向けた補強完了後、新シーズンへ移行できます。'
        : '全日程お疲れさまでした。オフシーズンの契約更新や補強が整いましたら、新シーズン開幕へお進みください。');
  }

  if (typeof isPlayerSeasonMatchesCompleted === 'function' && isPlayerSeasonMatchesCompleted()) {
    return tone === 'active'
      ? '今季の公式戦はすべて終了しました。シーズン終了日（6/30）へ進んで、総括会見と各大会結果を確認しましょう。'
      : (tone === 'calm'
        ? '自チームの全公式戦が完了しています。「シーズン終了へ」で6/30へ進み、シーズン総括と各大会の最終結果を確認できます。'
        : '今季の全公式戦、誠にお疲れさまでございました。シーズン終了日へお進みいただき、総括をご確認ください。');
  }

  if (isMatchPending) {
    const mInfo = curDay && typeof getCalendarDayPlayerMatch === 'function' ? getCalendarDayPlayerMatch(curDay) : null;
    const mTitle = mInfo ? mInfo.title : '公式戦';
    if (injuredStarters.length > 0) {
      return tone === 'active'
        ? `本日は ${mTitle} の試合日ですが、スタメンに負傷者（${injuredStarters[0].name}）がいます。キックオフ前に交代を確認してください。`
        : `本日は ${mTitle} です。スタメンに負傷中の選手が含まれておりますので、編成をご確認のうえ試合へお臨みください。`;
    }
    return tone === 'active'
      ? `本日は ${mTitle} の試合日です。作戦ボードで準備が整っていれば、いつでもキックオフできます。`
      : (tone === 'calm'
        ? `本日 ${mTitle} を迎えます。相手の戦術とスタメンの疲労状態を見極めた上で試合へ進みましょう。`
        : `本日は ${mTitle} の試合日です。スタメンと戦術の最終確認がお済みでしたら、キックオフへお進みください。`);
  }

  if (activeOffers.length > 0) {
    return tone === 'active'
      ? `他クラブから ${activeOffers.length}件の移籍オファーが来ています。期限切れになる前に移籍タブから回答しましょう。`
      : `他クラブより ${activeOffers.length}件の獲得打診が届いております。条件をご確認のうえご判断ください。`;
  }

  if (curDay && curDay.isTransferDeadline) {
    return tone === 'active'
      ? '本日は移籍市場の最終日です。やり残した獲得交渉や放出がないか、最後のチェックを行いましょう。'
      : '本日をもって移籍ウィンドウが閉幕いたします。駆け込みの補強案件があればお早めにご対応ください。';
  }

  if (wish && !wish.fulfilled && Array.isArray(wish.positions) && wish.positions.length > 0 && curDay && curDay.windowOpen) {
    const posStr = wish.positions.join('・');
    return tone === 'active'
      ? `移籍市場が開いています。監督からは ${posStr} の補強希望が届いていますので、メッセージ欄で推薦選手を確認しましょう。`
      : (tone === 'calm'
        ? `市場開放中です。監督が求める ${posStr} の戦力補強に応えられれば、現場の信頼も大きく高まります。`
        : `移籍市場が開いております。監督より ${posStr} の補強要望書が提出されておりますので、受信箱をご確認ください。`);
  }

  if (unreadCount > 0) {
    return tone === 'active'
      ? `未読メッセージが ${unreadCount}件届いています。重要な報告を見落とさないよう受信箱をチェックしましょう。`
      : (tone === 'calm'
        ? `未確認の通達が ${unreadCount}件ございます。時間のあるうちに目を通しておくことをお勧めします。`
        : `未読のメッセージが ${unreadCount}件届いております。下部の受信箱より内容をご確認ください。`);
  }

  if (expiringCount > 0) {
    return tone === 'active'
      ? `契約残り1年以下の選手が ${expiringCount}名います。主力の流出を防ぐため早めの延長交渉が安心です。`
      : `契約満了が近い選手が ${expiringCount}名在籍しております。編成画面より契約状況をご確認ください。`;
  }

  return tone === 'active'
    ? '現在の緊急案件はありません。戦術の確認やスカウト指示を終えたら、日程を次戦へ進めましょう。'
    : (tone === 'calm'
      ? 'クラブ運営は安定して推移しています。次戦への調整と中長期のスカウティングを着実に進めましょう。'
      : '大きな懸案事項はございません。次戦に向けて準備が整いましたら、日程を進めてまいりましょう。');
}

/**
 * 監督の得意フォーメーション・現有戦力を分析し、手薄なポジションと具体的な推薦選手（2〜3名）を算出する
 */
function evaluateManagerReinforcementWishes(club) {
  if (!club || !club.manager) return null;
  const mgr = club.manager;
  const formKey = (mgr.preferredFormation && typeof FORMATIONS !== 'undefined' && FORMATIONS[mgr.preferredFormation])
    ? mgr.preferredFormation
    : (club.formation && typeof FORMATIONS !== 'undefined' && FORMATIONS[club.formation] ? club.formation : '4-3-3');
  const formDef = (typeof FORMATIONS !== 'undefined' && FORMATIONS[formKey]) ? FORMATIONS[formKey] : null;
  if (!formDef || !Array.isArray(formDef.slots)) return null;

  const activePlayers = (club.players || []).filter(p => p && !p.isRetired && !(p.loanStatus && p.loanStatus.isLoanOut));
  const normPos = (pos) => (pos === 'LWB' ? 'LB' : (pos === 'RWB' ? 'RB' : (pos === 'ST' ? 'CF' : pos)));

  // 陣形内の各必要ポジション枠数
  const slotCounts = {};
  formDef.slots.forEach(sl => {
    const np = normPos(sl.pos);
    slotCounts[np] = (slotCounts[np] || 0) + 1;
  });

  // 自チームの平均スタメンOVRを基準値として算出
  const starterOvrs = activePlayers.filter(p => p.isStarter).map(p => getPlayerOverallRating(p));
  const avgTeamOvr = starterOvrs.length > 0
    ? Math.round(starterOvrs.reduce((a, b) => a + b, 0) / starterOvrs.length)
    : (club.basePower || 72);

  // 各必要ポジションの手薄度スコアを算出
  const needScores = [];
  for (const [pos, reqSlots] of Object.entries(slotCounts)) {
    const specialists = activePlayers.filter(p => {
      ensurePlayerProficiencies(p);
      const mains = (p.mainPositions || [p.pos]).map(normPos);
      return mains.includes(pos);
    }).sort((a, b) => getPlayerOverallRating(b) - getPlayerOverallRating(a));

    const bestPlayer = specialists[0] || null;
    const bestOvr = bestPlayer ? getPlayerOverallRating(bestPlayer) : 55;
    const count = specialists.length;
    const targetDepth = reqSlots * 2; // スタメン枠あたり2名（控え込み）が理想

    let score = 0;
    let reason = '';
    if (count < reqSlots) {
      score += 50 + (reqSlots - count) * 20;
      reason = `本職が${count}名のみで人数が不足`;
    } else if (count < targetDepth) {
      score += 24 + (targetDepth - count) * 8;
      reason = `控え層を含め選手層が薄い（本職${count}名）`;
    }
    if (bestOvr < avgTeamOvr - 2) {
      score += (avgTeamOvr - bestOvr) * 4;
      reason = reason || 'チームの主力水準に対して質が不足';
    }
    if (bestPlayer && (bestPlayer.age || 25) >= 31) {
      score += 10;
      reason = reason || `主力の高齢化（${bestPlayer.name} ${bestPlayer.age}歳）に伴い後継が必要`;
    }
    if (bestPlayer && (bestPlayer.contractYears || 2) <= 1) {
      score += 8;
    }
    if (pos === 'GK' && count >= 2 && bestOvr >= avgTeamOvr - 3) {
      score = Math.max(0, score - 20);
    }

    if (score > 0 || count <= reqSlots) {
      needScores.push({ pos, score, count, reqSlots, bestOvr, reason: reason || `${pos}の戦力底上げを希望` });
    }
  }

  needScores.sort((a, b) => b.score - a.score);
  const topNeeds = needScores.slice(0, 2);
  if (topNeeds.length === 0) {
    topNeeds.push({ pos: 'CM', score: 10, count: 2, reqSlots: 2, bestOvr: avgTeamOvr, reason: '中盤の層を厚くしローテーション力を高めたい' });
  }
  const targetPositions = topNeeds.map(n => n.pos);

  // 市場プールから予算・格に合う推薦選手を最大3名選定
  const safeBudget = typeof getSafeTransferBudget === 'function' ? getSafeTransferBudget(club) : (club.funds || 20000);
  const maxFeeBudget = Math.max(2500, Math.round(Math.max(safeBudget, (club.funds || 0) * 0.75) * 1.15));
  const clubRep = club.reputation || 4500;
  const maxRepOvr = clubRep >= 5800 ? 92 : (clubRep >= 4200 ? 84 : 81);
  const minTargetOvr = clamp(avgTeamOvr - 3, 60, 82);
  const maxTargetOvr = clamp(Math.min(maxRepOvr, avgTeamOvr + 7), minTargetOvr + 3, 90);

  const poolCandidates = [];
  const seenIds = new Set();
  const pushIfEligible = (p, clubName, isFree = false) => {
    if (!p || !p.id || seenIds.has(p.id) || p.isRetired) return;
    if (p.preContract && p.preContract.toClubId === club.id) return;
    ensurePlayerProficiencies(p);
    const mains = (p.mainPositions || [p.pos]).map(normPos);
    const matchedPos = targetPositions.find(tp => mains.includes(tp));
    if (!matchedPos) return;

    const ovr = getPlayerOverallRating(p);
    if (ovr < minTargetOvr || ovr > maxTargetOvr) return;
    const estFee = isFree ? 0 : (typeof calculateTransferFee === 'function' ? calculateTransferFee(p) : (p.transferFee || 5000));
    if (!isFree && estFee > maxFeeBudget) return;

    seenIds.add(p.id);
    const ageScore = (p.age || 25) <= 24 ? 8 : ((p.age || 25) <= 28 ? 4 : -4);
    const posPriority = matchedPos === targetPositions[0] ? 12 : 6;
    const fitScore = ovr * 2 + ageScore + posPriority + (isFree ? 6 : 0) - Math.round(estFee / 5000);
    poolCandidates.push({
      playerId: p.id,
      name: p.name,
      pos: normPos(p.primaryPosition || p.pos),
      matchedPos,
      age: p.age || 24,
      ovr,
      clubName: clubName || '無所属',
      estimatedFee: estFee,
      wage: p.wage || 20,
      isFreeAgent: isFree,
      _score: fitScore
    });
  };

  const managedClubs = typeof getAllManagedLeagueClubs === 'function' ? getAllManagedLeagueClubs() : (gameState.clubs || []);
  for (const c of managedClubs) {
    if (!c || c.id === club.id || c.isPlayer) continue;
    for (const p of (c.players || [])) {
      pushIfEligible(p, c.name, false);
    }
  }
  if (typeof gameState !== 'undefined' && Array.isArray(gameState.euroTransferList)) {
    for (const ep of gameState.euroTransferList) {
      const eDef = (ep && (ep.euroClubId || ep.clubId) && typeof findEuropeanClubDefinitionById === 'function')
        ? findEuropeanClubDefinitionById(ep.euroClubId || ep.clubId)
        : null;
      pushIfEligible(ep, (eDef && eDef.name) || ep.lastClubName || '欧州クラブ', false);
    }
  }
  if (typeof gameState !== 'undefined' && Array.isArray(gameState.transferMarket)) {
    for (const fp of gameState.transferMarket) {
      pushIfEligible(fp, '無所属', true);
    }
  }

  poolCandidates.sort((a, b) => b._score - a._score);
  const picked = [];
  // ポジションが偏らないよう第1希望・第2希望から優先確保して最大3名
  for (const tp of targetPositions) {
    const hit = poolCandidates.find(c => c.matchedPos === tp && !picked.some(x => x.playerId === c.playerId));
    if (hit) picked.push(hit);
  }
  for (const c of poolCandidates) {
    if (picked.length >= 3) break;
    if (!picked.some(x => x.playerId === c.playerId)) {
      picked.push(c);
    }
  }
  const candidates = picked.map(({ _score, ...rest }) => rest);

  return {
    id: `wish_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    managerId: mgr.id,
    managerName: mgr.name,
    formation: formKey,
    tactic: mgr.preferredTactic || club.tactic || 'possession',
    positions: targetPositions,
    reasons: topNeeds.map(n => `${n.pos}: ${n.reason}`),
    candidates,
    fulfilled: false,
    fulfilledPlayerName: null,
    season: (typeof gameState !== 'undefined' ? gameState.season : 1) || 1,
    createdDayIndex: (typeof gameState !== 'undefined' ? gameState.currentDayIndex : 0) || 0
  };
}

const ICONIC_SQUAD_NUMBERS = [1, 7, 9, 10, 11];

/**
 * 選手の希望背番号を取得（未設定時はIDとポジションから決定論的に設定）
 */
function getPlayerPreferredNumber(player) {
  if (!player) return 10;
  const existing = Number(player.preferredNumber);
  if (Number.isInteger(existing) && existing >= 1 && existing <= 99) {
    return existing;
  }
  const pos = String(player.primaryPosition || player.pos || 'CM').toUpperCase();
  const pools = {
    GK: [1, 13, 23, 31],
    CB: [4, 5, 2, 6, 15],
    SB: [2, 3, 12, 22],
    LB: [3, 12, 22, 18],
    RB: [2, 12, 22, 19],
    DM: [6, 4, 5, 16],
    CM: [8, 6, 10, 14],
    AM: [10, 8, 20, 21],
    WG: [7, 11, 17, 20],
    LW: [7, 11, 17, 20],
    RW: [7, 11, 17, 20],
    CF: [9, 10, 11, 19, 29],
    ST: [9, 10, 11, 19, 29]
  };
  const pool = pools[pos] || [8, 14, 18, 24];
  const rawId = String(player.id || player.name || 'player');
  let hash = 0;
  for (let i = 0; i < rawId.length; i++) {
    hash = ((hash * 31) + rawId.charCodeAt(i)) >>> 0;
  }
  const chosen = pool[hash % pool.length];
  player.preferredNumber = chosen;
  return chosen;
}

/**
 * 背番号構成によるユニフォーム・グッズ売上ボーナスを算出（0〜12%）
 */
function calculateClubSquadNumberMerchBonus(club) {
  if (!club || !Array.isArray(club.players)) {
    return { bonusPct: 0, mult: 1.0 };
  }
  let bonusPct = 0;
  for (const p of club.players) {
    if (!p || p.isRetired || (p.loanStatus && p.loanStatus.isLoanOut)) continue;
    const ovr = typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(p) : 65;
    if (ovr < 76) continue;
    const num = Number(p.squadNumber);
    if (!Number.isInteger(num) || num < 1 || num > 99) continue;
    const isGk = String(p.pos || '').toUpperCase() === 'GK';
    if ((isGk && num === 1) || (!isGk && [7, 9, 10, 11].includes(num))) {
      bonusPct += 2;
    } else if (num >= 2 && num <= 8) {
      bonusPct += 1;
    }
  }
  const clamped = Math.max(0, Math.min(12, bonusPct));
  return { bonusPct: clamped, mult: 1 + (clamped / 100) };
}

if (typeof window !== 'undefined') {
  window.INJURY_SEVERITY_TABLE = INJURY_SEVERITY_TABLE;
  window.ensurePlayerInjuryHistory = ensurePlayerInjuryHistory;
  window.rollInjurySeverityAndDetails = rollInjurySeverityAndDetails;
  window.applyPlayerInjury = applyPlayerInjury;
  window.getInjuryMarketValueMultiplier = getInjuryMarketValueMultiplier;
  window.rollSeasonEndInjuryHistoryDecay = rollSeasonEndInjuryHistoryDecay;
}



/**
 * 評価対象となった試合数（ratedAppearances）を返す。
 * 15分未満の途中出場など「評価なし（lastMatchRating === null）」試合を平均評価の分母から除外する。
 * 旧セーブデータ等で ratedAppearances が未設定かつ平均が5.2未満（評価なし試合混入）の場合は妥当な分母へ補正する。
 */
function getPlayerRatedAppearances(player) {
  if (!player || typeof player !== 'object') return 0;
  const apps = Math.max(0, Number(player.appearances != null ? player.appearances : (player.apps || 0)));
  const tot = Number(player.totalRating || 0);
  if (tot <= 0 || apps <= 0) return 0;
  if (typeof player.ratedAppearances === 'number' && !Number.isNaN(player.ratedAppearances)) {
    return Math.min(apps, Math.max(0, Math.round(player.ratedAppearances)));
  }
  if (typeof player.ratedApps === 'number' && !Number.isNaN(player.ratedApps)) {
    return Math.min(apps, Math.max(0, Math.round(player.ratedApps)));
  }
  if (tot / apps < 5.2) {
    return Math.min(apps, Math.max(1, Math.round(tot / 6.5)));
  }
  return apps;
}

/**
 * 選手の平均評価点（数値）を返す。評価対象試合がない場合は null。
 */
function getPlayerAverageRating(player) {
  if (!player || typeof player !== 'object') return null;
  const denom = getPlayerRatedAppearances(player);
  const tot = Number(player.totalRating || 0);
  if (denom <= 0 || tot <= 0) return null;
  return tot / denom;
}

/**
 * 選手の平均評価点を表示用文字列にフォーマットする。
 */
function formatPlayerAverageRating(player, decimals = 1, emptyLabel = 'N/A') {
  const avg = getPlayerAverageRating(player);
  return avg !== null ? avg.toFixed(decimals) : emptyLabel;
}

/**
 * セーブデータ読み込み時などに ratedAppearances / ratedApps を正規化・補正する。
 */
function normalizePlayerRatedAppearances(obj, isCompEntry = false) {
  if (!obj || typeof obj !== 'object') return;
  const key = isCompEntry ? 'ratedApps' : 'ratedAppearances';
  const apps = Math.max(0, Number(isCompEntry ? (obj.apps || 0) : (obj.appearances || 0)));
  const tot = Number(obj.totalRating || 0);
  if (tot <= 0 || apps <= 0) {
    obj[key] = 0;
    return;
  }
  const cur = obj[key];
  if (typeof cur === 'number' && !Number.isNaN(cur) && cur > 0) {
    const clamped = Math.min(apps, Math.max(1, Math.round(cur)));
    obj[key] = (tot / clamped < 5.2) ? Math.min(apps, Math.max(1, Math.round(tot / 6.5))) : clamped;
    return;
  }
  obj[key] = (tot / apps < 5.2) ? Math.min(apps, Math.max(1, Math.round(tot / 6.5))) : apps;
}

/* ==========================================================================
   代理人介入システム（4タイプ・関係値・一時金/手数料・出場確約・先行アプローチ）
   ========================================================================== */
const AGENT_TYPE_CONFIG = {
  super: {
    key: 'super',
    label: '敏腕ビジネス型',
    shortLabel: '敏腕型',
    colorClass: 'accent-gold',
    bonusMult: 1.35,
    feeRate: 0.095,
    renewalWageMult: 1.04,
    approachSuccessBonus: 0.18,
    approachDiscountRange: [0.16, 0.22],
    approachFeeMult: 1.25,
    promiseStrictness: 1.0,
    traitsSummary: '一時金・手数料が高め。先行アプローチと移籍金交渉に強い'
  },
  balanced: {
    key: 'balanced',
    label: '堅実相場型',
    shortLabel: '堅実型',
    colorClass: 'text-main',
    bonusMult: 1.0,
    feeRate: 0.06,
    renewalWageMult: 1.0,
    approachSuccessBonus: 0.0,
    approachDiscountRange: [0.12, 0.18],
    approachFeeMult: 1.0,
    promiseStrictness: 1.0,
    traitsSummary: '条件は相場通り。誠実な取引で関係値が上がりやすい'
  },
  career: {
    key: 'career',
    label: 'キャリア重視型',
    shortLabel: 'キャリア型',
    colorClass: 'accent-green',
    bonusMult: 0.85,
    feeRate: 0.05,
    renewalWageMult: 0.99,
    approachSuccessBonus: 0.22,
    approachDiscountRange: [0.14, 0.20],
    approachFeeMult: 0.85,
    promiseStrictness: 1.35,
    traitsSummary: '手数料は控えめ。出場機会の確約を最重視し、控え選手の獲得に強い'
  },
  loyal: {
    key: 'loyal',
    label: 'ロイヤル家族型',
    shortLabel: 'ロイヤル型',
    colorClass: 'accent-cyan',
    bonusMult: 0.65,
    feeRate: 0.035,
    renewalWageMult: 0.93,
    approachSuccessBonus: -0.24,
    approachDiscountRange: [0.10, 0.14],
    approachFeeMult: 0.8,
    promiseStrictness: 0.85,
    traitsSummary: '手数料・一時金が低く延長に協力的。他クラブからの引き抜きには警戒心が強い'
  }
};

const AGENT_MASTER_POOL = [
  // super (6)
  { id: 'ag_s1', name: 'M. Conti', agency: 'Conti Elite Sports', type: 'super', nationality: 'Italy', age: 52 },
  { id: 'ag_s2', name: 'J. Mendes-Silva', agency: 'Lusitania Pro', type: 'super', nationality: 'Portugal', age: 49 },
  { id: 'ag_s3', name: 'P. Zahavi-Kahn', agency: 'Apex Global', type: 'super', nationality: 'Germany', age: 56 },
  { id: 'ag_s4', name: 'R. Delgado', agency: 'Iberia Prime', type: 'super', nationality: 'Spain', age: 47 },
  { id: 'ag_s5', name: 'D. Sterling', agency: 'Mayfair Football', type: 'super', nationality: 'England', age: 51 },
  { id: 'ag_s6', name: 'A. Moreau', agency: 'Etoile Management', type: 'super', nationality: 'France', age: 45 },
  // balanced (6)
  { id: 'ag_b1', name: 'T. Weber', agency: 'Rhein Sport', type: 'balanced', nationality: 'Germany', age: 46 },
  { id: 'ag_b2', name: 'C. Henderson', agency: 'Albion Advisory', type: 'balanced', nationality: 'England', age: 48 },
  { id: 'ag_b3', name: 'L. Bellini', agency: 'Studio Bellini', type: 'balanced', nationality: 'Italy', age: 44 },
  { id: 'ag_b4', name: 'S. Navarro', agency: 'Navarro Partners', type: 'balanced', nationality: 'Spain', age: 43 },
  { id: 'ag_b5', name: 'N. Laurent', agency: 'Hexagone Conseil', type: 'balanced', nationality: 'France', age: 47 },
  { id: 'ag_b6', name: 'K. van Dijk', agency: 'Oranje Agency', type: 'balanced', nationality: 'Netherlands', age: 45 },
  // career (6)
  { id: 'ag_c1', name: 'E. Lindqvist', agency: 'Nordic Pathway', type: 'career', nationality: 'Sweden', age: 39 },
  { id: 'ag_c2', name: 'H. Takahashi', agency: 'NextGen Pitch', type: 'career', nationality: 'Japan', age: 41 },
  { id: 'ag_c3', name: 'F. Alvarez', agency: 'Cono Sur Talent', type: 'career', nationality: 'Argentina', age: 42 },
  { id: 'ag_c4', name: 'O. Mensah', agency: 'Horizon Youth Pro', type: 'career', nationality: 'Ghana', age: 40 },
  { id: 'ag_c5', name: 'B. Novak', agency: 'Central Talent Lab', type: 'career', nationality: 'Croatia', age: 38 },
  { id: 'ag_c6', name: 'G. Brooks', agency: 'Meridian Players', type: 'career', nationality: 'England', age: 42 },
  // loyal (6)
  { id: 'ag_l1', name: 'R. Bennett', agency: 'Family Counsel', type: 'loyal', nationality: 'England', age: 55 },
  { id: 'ag_l2', name: 'M. Rossi', agency: 'Casa Sport', type: 'loyal', nationality: 'Italy', age: 53 },
  { id: 'ag_l3', name: 'J. Morales', agency: 'Familia Futbol', type: 'loyal', nationality: 'Spain', age: 54 },
  { id: 'ag_l4', name: 'K. Fischer', agency: 'Treue Beratung', type: 'loyal', nationality: 'Germany', age: 57 },
  { id: 'ag_l5', name: 'P. Dubois', agency: 'Maison Dubois', type: 'loyal', nationality: 'France', age: 51 },
  { id: 'ag_l6', name: 'C. Ribeiro', agency: 'Raiz Sports', type: 'loyal', nationality: 'Brazil', age: 50 }
];

const SQUAD_STATUS_PROMISE_META = {
  key: { key: 'key', label: '絶対的主力', minRate: 0.70, rateLabel: '出場70%+' },
  first_team: { key: 'first_team', label: 'レギュラー', minRate: 0.45, rateLabel: '出場45%+' },
  rotation: { key: 'rotation', label: 'ローテーション', minRate: 0.20, rateLabel: '出場20%+' },
  backup: { key: 'backup', label: 'バックアップ', minRate: 0, rateLabel: '確約なし' }
};

function _hashAgentSeed(str) {
  let h = 2166136261;
  const s = String(str || 'player');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

function getPlayerAgent(player) {
  if (!player) return AGENT_MASTER_POOL[6];
  if (player.agentId) {
    const found = AGENT_MASTER_POOL.find(a => a.id === player.agentId);
    if (found) return found;
  }
  const ovr = typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(player) : (player.ovr || 70);
  const age = Number(player.age || 24);
  const seed = _hashAgentSeed(`${player.id || ''}_${player.name || ''}`);
  const roll = seed % 100;
  let type = 'balanced';
  if (ovr >= 80) {
    if (roll < 52) type = 'super';
    else if (roll < 76) type = 'balanced';
    else if (roll < 88) type = 'career';
    else type = 'loyal';
  } else if (age <= 22) {
    if (roll < 48) type = 'career';
    else if (roll < 72) type = 'balanced';
    else if (roll < 86) type = 'super';
    else type = 'loyal';
  } else if (age >= 30 || player.isYouthGrad) {
    if (roll < 42) type = 'loyal';
    else if (roll < 74) type = 'balanced';
    else if (roll < 88) type = 'super';
    else type = 'career';
  } else {
    if (roll < 22) type = 'super';
    else if (roll < 56) type = 'balanced';
    else if (roll < 80) type = 'career';
    else type = 'loyal';
  }
  const group = AGENT_MASTER_POOL.filter(a => a.type === type);
  const picked = group[seed % group.length] || AGENT_MASTER_POOL[0];
  player.agentId = picked.id;
  return picked;
}

function getAgentTypeConfig(agentOrType) {
  const key = typeof agentOrType === 'string' ? agentOrType : (agentOrType && agentOrType.type);
  return AGENT_TYPE_CONFIG[key] || AGENT_TYPE_CONFIG.balanced;
}

function getAgentRelationValue(agentId) {
  if (!agentId || typeof gameState === 'undefined' || !gameState) return 0;
  if (!gameState.agentRelations || typeof gameState.agentRelations !== 'object') {
    gameState.agentRelations = {};
  }
  const v = Number(gameState.agentRelations[agentId]);
  return Number.isFinite(v) ? clamp(Math.round(v), -100, 100) : 0;
}

function adjustAgentRelation(agentId, delta) {
  if (!agentId || typeof gameState === 'undefined' || !gameState) return 0;
  if (!gameState.agentRelations || typeof gameState.agentRelations !== 'object') {
    gameState.agentRelations = {};
  }
  const cur = getAgentRelationValue(agentId);
  const next = clamp(cur + Math.round(Number(delta) || 0), -100, 100);
  gameState.agentRelations[agentId] = next;
  return next;
}

function getAgentRelationTier(agentId) {
  const val = getAgentRelationValue(agentId);
  if (val >= 30) {
    return {
      key: 'good',
      label: '良好',
      value: val,
      colorClass: 'accent-green',
      feeMult: 0.80,
      bonusMult: 0.90,
      wageMult: 0.97,
      approachBonus: 0.12
    };
  }
  if (val <= -30) {
    return {
      key: 'wary',
      label: '警戒',
      value: val,
      colorClass: 'danger-red',
      feeMult: 1.25,
      bonusMult: 1.15,
      wageMult: 1.05,
      approachBonus: -0.15
    };
  }
  return {
    key: 'neutral',
    label: '普通',
    value: val,
    colorClass: 'text-muted',
    feeMult: 1.0,
    bonusMult: 1.0,
    wageMult: 1.0,
    approachBonus: 0
  };
}

function getDesiredSquadStatusForPlayer(player, club = null) {
  if (!player) return 'first_team';
  const ovr = typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(player) : (player.ovr || 70);
  const clubPlayers = club && Array.isArray(club.players) ? club.players : [];
  let teamAvgOvr = 72;
  if (clubPlayers.length >= 11) {
    const top11 = [...clubPlayers]
      .sort((a, b) => (typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(b) - getPlayerOverallRating(a) : 0))
      .slice(0, 11);
    teamAvgOvr = top11.reduce((s, pl) => s + (typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(pl) : 72), 0) / 11;
  }
  const diff = ovr - teamAvgOvr;
  if (diff >= 3 || ovr >= 82) return 'key';
  if (diff >= -3 || ovr >= 73) return 'first_team';
  if (diff >= -8 || (player.age || 22) <= 21) return 'rotation';
  return 'backup';
}

function getSquadStatusRank(status) {
  const order = { backup: 0, rotation: 1, first_team: 2, key: 3 };
  return order[status] ?? 2;
}

function computeAgentContractTerms(opts = {}) {
  const {
    player,
    mode = 'personal_terms', // 'personal_terms' | 'renewal' | 'free_agent' | 'pre_contract' | 'agent_approach' | 'bulk_renewal'
    demandedWage = 20,
    offeredWage = demandedWage,
    offeredYears = 3,
    agreedFee = 0,
    squadStatus = 'first_team',
    desiredSquadStatus = 'first_team'
  } = opts;

  const agent = getPlayerAgent(player);
  const cfg = getAgentTypeConfig(agent);
  const rel = getAgentRelationTier(agent.id);

  const annualDemanded = Math.max(100, Math.round(demandedWage * 52));
  const annualOffered = Math.max(100, Math.round(offeredWage * 52));

  // 要求契約一時金（£1k単位）
  let baseBonusRatio = 0.22;
  if (mode === 'free_agent' || mode === 'pre_contract') baseBonusRatio = 0.50;
  else if (mode === 'renewal' || mode === 'bulk_renewal') baseBonusRatio = 0.18;
  else if (mode === 'agent_approach') baseBonusRatio = 0.28;

  const rawBonus = annualDemanded * baseBonusRatio * cfg.bonusMult * rel.bonusMult;
  const demandedSigningBonus = Math.max(25, Math.round(rawBonus / 25) * 25);

  // 代理人手数料（£1k単位）
  let baseFee = 0;
  if ((mode === 'personal_terms' || mode === 'agent_approach') && agreedFee > 0) {
    baseFee = agreedFee * cfg.feeRate;
  } else {
    baseFee = annualOffered * Math.max(1, offeredYears) * cfg.feeRate * 0.55;
  }
  // 希望以上の序列を確約すると代理人手数料 -15%
  const promiseDiscount = getSquadStatusRank(squadStatus) > getSquadStatusRank(desiredSquadStatus) ? 0.85 : 1.0;
  const rawAgentFee = baseFee * rel.feeMult * promiseDiscount;
  const maxFeeCap = agreedFee > 0 ? Math.max(150, Math.round(agreedFee * 0.12)) : Math.max(150, Math.round(annualOffered * 0.45));
  const agentFee = clamp(Math.max(20, Math.round(rawAgentFee / 10) * 10), 20, maxFeeCap);

  // 先行アプローチの口利き料は廃止（失敗時は相手発覚リスクのみ）
  const approachRetainerFee = 0;

  return {
    agent,
    cfg,
    rel,
    demandedSigningBonus,
    agentFee,
    approachRetainerFee
  };
}

function getAgentSigningBonusWageFactor(offeredBonus, demandedBonus) {
  const dem = Math.max(25, Number(demandedBonus) || 25);
  const off = Math.max(0, Number(offeredBonus) || 0);
  const ratio = (off - dem) / dem;
  // 一時金を厚くすると要求週給が最大 -12% 低下、削ると最大 +12% 上昇
  return clamp(1 - ratio * 0.10, 0.88, 1.12);
}

function getAgentSquadPromiseWageFactor(offeredStatus, desiredStatus, agentType = 'balanced') {
  const cfg = getAgentTypeConfig(agentType);
  const diff = getSquadStatusRank(offeredStatus) - getSquadStatusRank(desiredStatus);
  if (diff >= 1) return clamp(1 - 0.05 * cfg.promiseStrictness, 0.92, 0.96);
  if (diff === 0) return 1.0;
  // 希望より低い序列を提示すると、キャリア重視型は強いペナルティ
  return clamp(1 + Math.abs(diff) * 0.07 * cfg.promiseStrictness, 1.04, 1.24);
}

function getAgentIntroSpeech(agent, mode, relTier, player) {
  const cfg = getAgentTypeConfig(agent);
  const pName = (player && player.name) || 'クライアント';
  if (mode === 'personal_terms') {
    if (relTier && relTier.key === 'good') return `「クラブ間はまとまった。これまでの信頼関係もあるし、${pName}の待遇面を気持ちよく詰めよう。」`;
    if (relTier && relTier.key === 'wary') return `「クラブ間合意は把握しているが、待遇面の妥協はしない。${pName}に見合う条件を提示してくれ。」`;
    if (cfg.key === 'super') return `「クラブ間がまとまった以上、ここからは我々の時間だ。${pName}に相応しい週給と一時金を用意してほしい。」`;
    if (cfg.key === 'career') return `「クラブ間の話は済んだな。${pName}が新天地で主役を張れる役割と待遇を確約してほしい。」`;
    if (cfg.key === 'loyal') return `「新天地での挑戦に向け、${pName}が落ち着いてプレーできる誠実な条件を整えたい。」`;
    return `「クラブ間合意の知らせは受けている。${pName}の個人条件をまとめて契約を仕上げよう。」`;
  }
  if (mode === 'agent_approach') {
    if (cfg.key === 'super') return `「クラブ間が難航しているようだな。先に条件を固めれば、${pName}の移籍希望を通じて価格を動かせる。」`;
    if (cfg.key === 'career') return `「${pName}は出場機会を求めている。役割を確約してくれるなら、本人を説得して移籍を後押ししよう。」`;
    if (cfg.key === 'loyal') return `「${pName}は現クラブへの愛着が強い。よほど誠意ある条件でない限り、先走った接触は難しいぞ。」`;
    return `「先に本人側の条件を詰めておけば、クラブ間交渉も進めやすくなる。現実的な提示を期待する。」`;
  }
  if (relTier && relTier.key === 'good') {
    return `「これまでの誠実な取引を評価している。手数料も抑えて前向きに話をまとめよう。」`;
  }
  if (relTier && relTier.key === 'wary') {
    return `「前回の経緯もあり慎重にならざるを得ない。今回は相応の保証と条件を求める。」`;
  }
  if (cfg.key === 'super') return `「${pName}の価値は市場が証明している。相応の一時金と手数料を用意してほしい。」`;
  if (cfg.key === 'career') return `「年俸以上にピッチでの立ち位置が重要だ。約束した出場機会は必ず守ってもらう。」`;
  if (cfg.key === 'loyal') return `「無理な要求はしない。${pName}が腰を据えて戦える契約をまとめたい。」`;
  return `「相場に見合った条件であればスムーズに合意できる。まずは提示を聞かせてもらおう。」`;
}

function canUseAgentApproachForTransfer(session, target, sellerClub, playerClub) {
  if (!session || !target || !sellerClub || !playerClub) return { allowed: false, reason: '' };
  if (session.mode !== 'transfer' || session.dealType !== 'buy') return { allowed: false, reason: '' };
  if (session.completed || session.isFreeAgent) return { allowed: false, reason: '' };
  if (session.agentApproachUsed) return { allowed: false, reason: '' };
  if (target.agentApproachAgreed && target.agentApproachAgreed.clubId === playerClub.id && target.agentApproachAgreed.season === gameState.season) {
    return { allowed: false, reason: '' };
  }
  if ((target.transferFailCount || 0) >= 2) return { allowed: false, reason: '' };
  if (typeof isTransferWindowCurrentlyOpen === 'function' && !isTransferWindowCurrentlyOpen()) {
    return { allowed: false, reason: '' };
  }
  const marketVal = typeof calculatePlayerMarketValue === 'function' ? calculatePlayerMarketValue(target) : (session.demandedFee || 1000);
  const isOverpriced = (session.demandedFee || 0) >= Math.round(marketVal * 1.15);
  const isBlockedByClub = Boolean(session.dealBlocked && !String(session.dealBlockedReason || '').includes('登録上限') && !String(session.dealBlockedReason || '').includes('ウィンドウ'));
  if (!isOverpriced && !session.isRivalClub && !isBlockedByClub) {
    return { allowed: false, reason: '' };
  }
  return { allowed: true, isOverpriced, isBlockedByClub };
}

function getAgentApproachSuccessChance(target, sellerClub, playerClub, agent, relTier, offeredWage, requiredWage, offeredStatus, desiredStatus) {
  const cfg = getAgentTypeConfig(agent);
  let chance = 0.58 + cfg.approachSuccessBonus + (relTier ? relTier.approachBonus : 0);
  // 提示条件が要求を上回るほど成功率上昇
  const wageRatio = offeredWage / Math.max(1, requiredWage);
  if (wageRatio >= 1.0) chance += Math.min(0.22, (wageRatio - 1.0) * 1.1 + 0.08);
  else chance -= Math.min(0.45, (1.0 - wageRatio) * 1.8);
  // 序列確約
  const sDiff = getSquadStatusRank(offeredStatus) - getSquadStatusRank(desiredStatus);
  chance += sDiff * 0.10;
  // 現クラブで控え・契約残1年は引き抜きやすい
  if (!target.isStarter) chance += 0.14;
  if ((target.contractYears || 2) <= 1) chance += 0.12;
  // 自クラブが格上ならさらに有利
  const myRep = playerClub ? (playerClub.reputation || 70) : 70;
  const sellRep = sellerClub ? (sellerClub.reputation || 70) : 70;
  chance += clamp((myRep - sellRep) * 0.008, -0.15, 0.15);
  return clamp(chance, 0.10, 0.92);
}

function recordPlayerSquadPromise(player, squadStatus, seasonNum) {
  if (!player) return;
  const status = squadStatus || 'first_team';
  const meta = SQUAD_STATUS_PROMISE_META[status] || SQUAD_STATUS_PROMISE_META.first_team;
  player.squadStatus = status;
  player.squadPromise = {
    status,
    requiredRate: meta.minRate,
    season: seasonNum || (typeof gameState !== 'undefined' && gameState ? gameState.season : 1),
    warningSent: false,
    broken: false
  };
}

/**
 * 出場機会の確約（代理人公約）を半期（1月1日）およびシーズン終了時に判定する
 */
function evaluateSquadPromises(phase = 'midseason') {
  if (typeof gameState === 'undefined' || !gameState) return [];
  const playerClub = typeof getPlayerClub === 'function' ? getPlayerClub() : null;
  if (!playerClub || !Array.isArray(playerClub.players)) return [];

  if (!gameState.promiseEvalHistory || typeof gameState.promiseEvalHistory !== 'object') {
    gameState.promiseEvalHistory = {};
  }
  const evalKey = `s${gameState.season || 1}_${phase}`;
  if (gameState.promiseEvalHistory[evalKey]) return [];

  const curSeason = Number(gameState.season || 1);
  const teamMatches = Number(playerClub.played || 0);
  if (teamMatches < 5) return [];

  gameState.promiseEvalHistory[evalKey] = true;
  const alerts = [];

  for (const p of playerClub.players) {
    if (!p || p.isRetired || (p.loanStatus && (p.loanStatus.isLoan || p.loanStatus.isLoanOut))) continue;
    const prom = p.squadPromise;
    if (!prom || !prom.requiredRate || prom.requiredRate <= 0) continue;
    // シーズンを跨いでいる場合は警告フラグをリセット（新シーズンに継続判定）
    if (prom.season && prom.season < curSeason) {
      prom.season = curSeason;
      prom.warningSent = false;
      prom.broken = false;
    }

    const apps = Math.max(0, Number(p.appearances || 0));
    const rate = apps / Math.max(1, teamMatches);
    const agent = getPlayerAgent(p);
    const meta = SQUAD_STATUS_PROMISE_META[prom.status] || SQUAD_STATUS_PROMISE_META.first_team;

    // 怪我離脱中の選手は警告対象から除外
    const isInjured = typeof isPlayerInjured === 'function'
      ? isPlayerInjured(p)
      : Boolean((p.injuryDays && p.injuryDays > 0) || (p.injuryWeeks && p.injuryWeeks > 0));
    if (isInjured && rate < prom.requiredRate) continue;

    if (rate >= prom.requiredRate) {
      adjustAgentRelation(agent.id, 6);
      p.morale = clamp((p.morale || 75) + 4, 10, 100);
      prom.warningSent = false;
      prom.broken = false;
      continue;
    }

    const ratePct = Math.round(rate * 100);
    const reqPct = Math.round(prom.requiredRate * 100);
    if (!prom.warningSent) {
      prom.warningSent = true;
      adjustAgentRelation(agent.id, -10);
      p.morale = clamp((p.morale || 75) - 8, 10, 100);
      const msg = `${p.name}の代理人 ${agent.name} から出場機会についての警告（約束: ${meta.label} ${reqPct}%+ / 現在 ${ratePct}%）。`;
      alerts.push({ player: p, agent, level: 'warn', msg });
      if (typeof addDailyLog === 'function') addDailyLog(`【代理人警告】${msg}`);
      if (typeof addInboxMessage === 'function') {
        addInboxMessage({
          senderType: 'agent',
          senderName: `代理人 ${agent.name}`,
          title: `出場機会の確約について：${p.name}`,
          body: `${p.name}との「${meta.label}（出場${reqPct}%以上）」の約束に対し、現在の出場率は${ratePct}%に留まっています。今後の起用改善を強く求めます。`,
          actionType: 'goto-pitch',
          actionLabel: '作戦ボードへ',
          actionPayload: null
        });
      }
    } else {
      prom.broken = true;
      adjustAgentRelation(agent.id, -20);
      p.morale = clamp((p.morale || 75) - 16, 10, 100);
      p.transferRequested = true;
      const msg = `${p.name}の出場機会の約束（${meta.label}）が履行されず、代理人 ${agent.name} との関係が悪化しました。`;
      alerts.push({ player: p, agent, level: 'broken', msg });
      if (typeof addDailyLog === 'function') addDailyLog(`【出場確約違反】${msg}`);
      if (typeof addInboxMessage === 'function') {
        addInboxMessage({
          senderType: 'agent',
          senderName: `代理人 ${agent.name}`,
          title: `出場確約の未達：${p.name}`,
          body: `再三の要望にもかかわらず${p.name}の出場機会（現在${ratePct}% / 約束${reqPct}%+）が改善されませんでした。クライアントは移籍を含めた進路の再検討を望んでいます。`,
          actionType: 'goto-roster-table',
          actionLabel: '選手一覧へ',
          actionPayload: null
        });
      }
    }
  }
  return alerts;
}


