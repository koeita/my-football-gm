/**
 * sim-pitch-engine.js
 * 0.2秒刻み（5Hz）の軽量2Dピッチ物理シミュレーション・マッチエンジン
 * - ブラウザ（window.SimPitchEngine）と Node.js（module.exports）の両対応
 * - 結果は先に決めず、22人とボールの物理・AIシミュレーションから自然に生まれる
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory();
  } else {
    root.SimPitchEngine = factory();
  }
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const PITCH_W = 105; // メートル (0..105, ホーム攻撃方向 = +X)
  const PITCH_H = 68;  // メートル (0..68)
  const GOAL_Y_MIN = (PITCH_H - 7.32) / 2;
  const GOAL_Y_MAX = (PITCH_H + 7.32) / 2;
  const GOAL_H = 2.44;
  const DT = 0.2; // 1ティック = 0.2秒

  const DEFAULT_CFG = {
    // 物理
    ballGrassFriction: 0.88,     // 接地時の水平減速係数 (0.2sあたり)
    ballAirDrag: 0.965,          // 空中時の水平減速
    ballGravity: 9.8,
    ballBounce: 0.55,
    // 速度・加速度 (m/s)
    playerMaxSpeedBase: 6.8,
    playerMaxSpeedOvrScale: 0.012, // OVR 80 -> 6.8 + 0.24 = 7.04 m/s
    playerAccel: 14.0,           // m/s^2
    // 判断・バランス
    passBaseSpeed: 17.5,
    passMaxDist: 42,
    passMinDist: 4.5,
    shootMaxDist: 26,
    gkSaveRadiusBase: 3.68,
    gkSaveRadiusOvrScale: 0.026,
    tackleRadius: 1.92,
    tackleProbBase: 0.160,
    shootDecisionBase: 0.019,
    // 記録
    recordFrameEvery: 1          // 1 = 0.2秒毎 (全27,000フレームだと大きいので再生時は必要に応じて間引き)
  };

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function closestPointOnSegment2D(px, py, ax, ay, bx, by) {
    const abx = bx - ax;
    const aby = by - ay;
    const lenSq = abx * abx + aby * aby;
    if (lenSq < 1e-6) {
      return { x: ax, y: ay, u: 1, dist: Math.hypot(px - ax, py - ay) };
    }
    const u = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
    const cx = ax + abx * u;
    const cy = ay + aby * u;
    return { x: cx, y: cy, u, dist: Math.hypot(px - cx, py - cy) };
  }

  function createRng(seed) {
    let s = (Math.abs(Math.floor(seed || 1)) % 2147483647) || 1337;
    return () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  // デフォルト4-3-3アンカー（ホーム視点 0..1）
  const DEFAULT_FORMATION = [
    { role: 'GK', x: 0.04, y: 0.50 },
    { role: 'LB', x: 0.22, y: 0.16 },
    { role: 'CB', x: 0.20, y: 0.38 },
    { role: 'CB', x: 0.20, y: 0.62 },
    { role: 'RB', x: 0.22, y: 0.84 },
    { role: 'DM', x: 0.36, y: 0.50 },
    { role: 'CM', x: 0.45, y: 0.30 },
    { role: 'CM', x: 0.45, y: 0.70 },
    { role: 'LW', x: 0.68, y: 0.18 },
    { role: 'CF', x: 0.72, y: 0.50 },
    { role: 'RW', x: 0.68, y: 0.82 }
  ];

  function buildTeamPlayers(team, side, cfg) {
    const isHome = side === 'home';
    const rawList = Array.isArray(team && team.players) && team.players.length >= 11
      ? team.players.slice(0, 11)
      : DEFAULT_FORMATION.map((f, i) => ({
          id: `${side}_${i}`,
          name: `${side.toUpperCase()}_${i + 1}`,
          role: f.role,
          ovr: (team && typeof team.ovr === 'number') ? team.ovr : 72
        }));

    return rawList.map((p, idx) => {
      const slot = DEFAULT_FORMATION[idx] || DEFAULT_FORMATION[DEFAULT_FORMATION.length - 1];
      const baseX = (typeof p.baseX === 'number' ? p.baseX : slot.x) * PITCH_W;
      const baseY = (typeof p.baseY === 'number' ? p.baseY : slot.y) * PITCH_H;
      const anchorX = isHome ? baseX : (PITCH_W - baseX);
      const anchorY = isHome ? baseY : (PITCH_H - baseY);
      const ovr = clamp(Number(p.ovr) || 72, 45, 99);
      const rawAttrs = (p.attrs && typeof p.attrs === 'object') ? p.attrs : null;
      const attrs = {
        finishing: clamp(Number(rawAttrs && rawAttrs.finishing) || ovr, 30, 99),
        dribbling: clamp(Number(rawAttrs && rawAttrs.dribbling) || ovr, 30, 99),
        passing:   clamp(Number(rawAttrs && rawAttrs.passing)   || ovr, 30, 99),
        pace:      clamp(Number(rawAttrs && rawAttrs.pace)      || ovr, 30, 99),
        defending: clamp(Number(rawAttrs && rawAttrs.defending) || ovr, 30, 99),
        stamina:   clamp(Number(rawAttrs && rawAttrs.stamina)   || ovr, 30, 99)
      };
      const traits = Array.isArray(p.traits) ? p.traits : [];
      const sm = (p.skillMods && typeof p.skillMods === 'object') ? p.skillMods : {};
      const isGk = (p.role || slot.role) === 'GK' || idx === 0;
      const sprintMult = 1.0 + clamp(Number(sm.sprintSpeedBonus) || 0, 0, 0.08);
      const maxSpeed = isGk
        ? (5.6 + (attrs.pace - 60) * 0.016) * sprintMult
        : (cfg.playerMaxSpeedBase + (attrs.pace - 60) * (cfg.playerMaxSpeedOvrScale * 1.15)) * sprintMult;

      return {
        id: p.id || `${side}_${idx}`,
        idx,
        side,
        name: p.name || `${side}_${idx + 1}`,
        role: p.role || slot.role,
        isGk,
        ovr,
        attrs,
        traits,
        preferredFoot: p.preferredFoot || 'Right',
        skillMods: sm,
        skillAct: null,
        maxSpeed,
        anchorX,
        anchorY,
        x: isHome ? Math.min(anchorX, PITCH_W * 0.48) : Math.max(anchorX, PITCH_W * 0.52),
        y: anchorY,
        vx: 0,
        vy: 0,
        act: 'idle',
        kickCooldown: 0,
        tackleProtect: 0,
        saveAnimTicks: 0,
        saveAnimAct: null,
        throwAnimTicks: 0,
        actAnimTicks: 0,
        actAnimName: null,
        faceX: null,
        faceY: null,
        cutInTicks: 0,
        breakawayTicks: 0,
        oneTouchReadyTicks: 0,
        feintCooldown: 0,
        holdTicks: 0,
        minHoldTicks: 0,
        receivePlan: 'settle',
        gkHoldTimer: 0,
        stamina: 1.0
      };
    });
  }

  // ロール種別ヘルパー（全8フォーメーションのポジションに対応）
  function isRoleFw(role) {
    return role === 'CF' || role === 'ST' || role === 'SS';
  }
  function isRoleWideAtk(role) {
    return role === 'LW' || role === 'RW' || role === 'WG';
  }
  function isRoleWideMid(role) {
    return role === 'LM' || role === 'RM' || role === 'SM';
  }
  function isRoleAm(role) {
    return role === 'AM' || role === 'CAM';
  }
  function isRoleCm(role) {
    return role === 'CM';
  }
  function isRoleDm(role) {
    return role === 'DM' || role === 'CDM';
  }
  function isRoleFb(role) {
    return role === 'LB' || role === 'RB' || role === 'LWB' || role === 'RWB' || role === 'SB';
  }
  function isRoleCb(role) {
    return role === 'CB';
  }
  function isRoleDef(role) {
    return isRoleCb(role) || isRoleFb(role);
  }
  function isRoleAtk(role) {
    return isRoleFw(role) || isRoleWideAtk(role) || isRoleAm(role);
  }

  function resetKickoff(players, ball, kickSide) {
    const cx = PITCH_W / 2;
    const cy = PITCH_H / 2;
    const safeCircleR = 10.2; // センターサークル半径(9.15m)の外側に整列させる
    const kicker = players.find(p => p.side === kickSide && !p.isGk && isRoleFw(p.role))
      || players.find(p => p.side === kickSide && !p.isGk && (isRoleAm(p.role) || p.idx === 9))
      || players.find(p => p.side === kickSide && !p.isGk);
    for (const p of players) {
      const isHome = p.side === 'home';
      const isKickingTeam = p.side === kickSide;
      // 各フォーメーション固有のライン間距離（GK/DF/DM/CM/AM/FW）を自陣内へ等比圧縮して戦術形状を維持
      const rawFrac = isHome ? (p.anchorX / PITCH_W) : ((PITCH_W - p.anchorX) / PITCH_W);
      const maxOwnFrac = isKickingTeam ? 0.468 : 0.438;
      const ownFrac = p.isGk
        ? 0.04
        : clamp(0.065 + (clamp(rawFrac, 0.10, 0.76) / 0.76) * (maxOwnFrac - 0.065), 0.10, maxOwnFrac);
      p.x = isHome ? (ownFrac * PITCH_W) : ((1.0 - ownFrac) * PITCH_W);
      p.y = p.anchorY;
      // キッカー以外は全員センターサークル外（半径10.2m以遠）へ押し出す
      if (!kicker || p.id !== kicker.id) {
        const dx = p.x - cx;
        const dy = p.y - cy;
        const dist = Math.hypot(dx, dy);
        if (dist < safeCircleR) {
          const pushX = isHome ? -Math.max(Math.abs(dx), 0.45) : Math.max(Math.abs(dx), 0.45);
          const pushLen = Math.hypot(pushX, dy) || 1;
          p.x = clamp(cx + (pushX / pushLen) * safeCircleR, 3, PITCH_W - 3);
          p.y = clamp(cy + (dy / pushLen) * safeCircleR, 4, PITCH_H - 4);
        }
      }
      p.vx = 0;
      p.vy = 0;
      p.act = 'idle';
      p.kickCooldown = 0;
      p.saveAnimTicks = 0;
      p.saveAnimAct = null;
      p.throwAnimTicks = 0;
      p.actAnimTicks = 0;
      p.actAnimName = null;
      p.faceX = null;
      p.faceY = null;
      p.cutInTicks = 0;
      p.breakawayTicks = 0;
      p.oneTouchReadyTicks = 0;
      p.feintCooldown = 0;
      p.minHoldTicks = 0;
      p.receivePlan = 'settle';
    }
    if (kicker) {
      kicker.x = kickSide === 'home' ? (cx - 0.8) : (cx + 0.8);
      kicker.y = cy;
    }
    ball.x = PITCH_W / 2;
    ball.y = PITCH_H / 2;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.spin = 0;
    ball.holderId = null;
    ball.lastTouchSide = kickSide;
    ball.lastTouchId = kicker ? kicker.id : null;
    ball.inFlight = false;
    ball.isShot = false;
    return kicker || null;
  }

  function dist2(ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    return Math.hypot(dx, dy);
  }

  function simulateMatch(homeTeam, awayTeam, options = {}) {
    const cfg = { ...DEFAULT_CFG, ...(options.config || {}) };
    const rng = createRng(options.seed != null ? options.seed : (Date.now() % 1000000));
    const totalMinutes = Number(options.minutes) || 90;
    const totalTicks = Math.round((totalMinutes * 60) / DT);
    const recordFrames = Boolean(options.recordFrames);

    const homePlayers = buildTeamPlayers(homeTeam, 'home', cfg);
    const awayPlayers = buildTeamPlayers(awayTeam, 'away', cfg);
    const allPlayers = homePlayers.concat(awayPlayers);
    const playerById = new Map(allPlayers.map(p => [p.id, p]));
    const designatedPkId = {
      home: homeTeam && homeTeam.pkKickerId ? String(homeTeam.pkKickerId) : null,
      away: awayTeam && awayTeam.pkKickerId ? String(awayTeam.pkKickerId) : null
    };
    const designatedSpId = {
      home: homeTeam && homeTeam.setPieceKickerId ? String(homeTeam.setPieceKickerId) : null,
      away: awayTeam && awayTeam.setPieceKickerId ? String(awayTeam.setPieceKickerId) : null
    };
    const pickDesignatedPkTaker = (sideKey, fallback) => {
      const list = (sideKey === 'home' ? homePlayers : awayPlayers).filter(m => !m.isGk);
      if (designatedPkId[sideKey]) {
        const hit = list.find(m => String(m.id) === designatedPkId[sideKey]);
        if (hit) return hit;
      }
      const pkRank = (m) => {
        if (isRoleFw(m.role)) return 16;
        if (isRoleAm(m.role)) return 12;
        if (isRoleWideAtk(m.role)) return 10;
        if (isRoleWideMid(m.role) || isRoleCm(m.role)) return 4;
        if (isRoleDm(m.role)) return -4;
        return -18; // DFには蹴らせない
      };
      return list.slice().sort((a, b) => (pkRank(b) + b.ovr) - (pkRank(a) + a.ovr))[0] || fallback;
    };
    const pickDesignatedSetPieceTaker = (sideKey, x, y, fallback) => {
      const list = (sideKey === 'home' ? homePlayers : awayPlayers).filter(m => !m.isGk);
      if (designatedSpId[sideKey]) {
        const hit = list.find(m => String(m.id) === designatedSpId[sideKey]);
        if (hit) return hit;
      }
      const spRank = (m) => {
        if (isRoleAm(m.role) || isRoleCm(m.role) || isRoleWideAtk(m.role) || isRoleWideMid(m.role)) return 5;
        if (isRoleFb(m.role) || isRoleDm(m.role)) return 2;
        if (isRoleFw(m.role)) return 0;
        return -8;
      };
      return list.slice().sort((a, b) => (spRank(b) + b.ovr * 0.25 - dist2(b.x, b.y, x, y) * 0.6) - (spRank(a) + a.ovr * 0.25 - dist2(a.x, a.y, x, y) * 0.6))[0] || fallback;
    };

    const ball = {
      x: PITCH_W / 2,
      y: PITCH_H / 2,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      spin: 0,
      holderId: null,
      lastTouchSide: 'home',
      lastTouchId: null,
      inFlight: false,
      isShot: false
    };
    let curTickTouchId = null;

    const TACTIC_PROFILES = {
      possession: { wingDrive: 0.92, throughPass: 0.98, oneTwo: 1.55, longShot: 1.12, press: 1.08, passTendency: 1.25, defLineShift: 5,   blockCompactX: 0.92, blockCompactY: 0.88, allDropBlock: false, pressTriggerCount: 2, transitionSec: 5.0, counterVerticalBias: 0.95 },
      gegenpress: { wingDrive: 1.12, throughPass: 1.35, oneTwo: 1.25, longShot: 1.08, press: 1.28, passTendency: 1.08, defLineShift: 11,  blockCompactX: 0.86, blockCompactY: 0.80, allDropBlock: false, pressTriggerCount: 3, transitionSec: 5.8, counterVerticalBias: 1.28 },
      counter:    { wingDrive: 1.12, throughPass: 1.78, oneTwo: 0.82, longShot: 1.08, press: 0.94, passTendency: 0.90, defLineShift: -5,  blockCompactX: 0.80, blockCompactY: 0.76, allDropBlock: false, pressTriggerCount: 2, transitionSec: 9.0, counterVerticalBias: 1.85 },
      wingplay:   { wingDrive: 1.62, throughPass: 1.10, oneTwo: 1.00, longShot: 0.95, press: 1.02, passTendency: 1.04, defLineShift: 0,   blockCompactX: 0.95, blockCompactY: 0.92, allDropBlock: false, pressTriggerCount: 2, transitionSec: 5.6, counterVerticalBias: 1.05 },
      parkthebus: { wingDrive: 0.88, throughPass: 1.55, oneTwo: 0.72, longShot: 1.18, press: 0.94, passTendency: 0.88, defLineShift: -12, blockCompactX: 0.68, blockCompactY: 0.66, allDropBlock: true,  pressTriggerCount: 2, transitionSec: 8.2, counterVerticalBias: 1.65 }
    };
    const resolveTacticProfile = (teamObj) => {
      const raw = teamObj && teamObj.tactic ? String(teamObj.tactic).toLowerCase() : 'possession';
      const key = raw === 'highpress' ? 'gegenpress' : (TACTIC_PROFILES[raw] ? raw : 'possession');
      return { key, ...TACTIC_PROFILES[key] };
    };
    const sideTactics = {
      home: resolveTacticProfile(homeTeam),
      away: resolveTacticProfile(awayTeam)
    };
    // 攻撃フェーズ状態（トランジション速攻 / カウンター起点追跡 / 相手の決定機直後判定 / ワンツー壁パス）
    const transitionUntil = { home: -1, away: -1 };
    const counterState = { home: null, away: null };
    const lastOppDangerAt = { home: -99, away: -99 }; // そのサイドが自陣ピンチに晒された最新時刻
    const lastCounterEventAt = { home: -99, away: -99 };
    let oneTwoState = null; // { passerId, receiverId, side, expireT, targetX, targetY }
    let lastPossSide = 'home';

    function markOppDanger(defSide, timeSec) {
      if (defSide === 'home' || defSide === 'away') {
        lastOppDangerAt[defSide] = Math.max(lastOppDangerAt[defSide] || -99, timeSec);
      }
    }

    function triggerCounterAttack(side, timeSec, originType, actor, x, y, minute) {
      if (side !== 'home' && side !== 'away') return;
      const tac = sideTactics[side] || TACTIC_PROFILES.possession;
      const ownGx = side === 'home' ? 0 : PITCH_W;
      const distFromOwn = Math.abs((typeof x === 'number' ? x : ball.x) - ownGx);
      const fromOppDanger = (timeSec - (lastOppDangerAt[side] || -99)) <= 5.5 || originType === 'save' || originType === 'block';
      const isOwnHalfWin = distFromOwn <= 50;
      const isDeepWin = distFromOwn <= 38;
      const isHighPressWin = tac.key === 'gegenpress' && distFromOwn >= 56 && (originType === 'tackle' || originType === 'interception');
      const dur = (tac.transitionSec || 5.2) + (fromOppDanger ? 2.2 : 0);
      transitionUntil[side] = Math.max(transitionUntil[side] || -1, timeSec + dur);
      if (isOwnHalfWin && (isDeepWin || fromOppDanger || tac.key === 'counter' || tac.key === 'parkthebus')) {
        counterState[side] = {
          activeUntil: timeSec + Math.max(8.5, dur + 2.5),
          originT: timeSec,
          originX: typeof x === 'number' ? x : ball.x,
          originY: typeof y === 'number' ? y : ball.y,
          originType: originType || 'turnover',
          originActorId: actor ? actor.id : null,
          originActorName: actor ? actor.name : '',
          fromOppDanger: Boolean(fromOppDanger),
          isHighPressWin: false
        };
        if ((fromOppDanger || (isDeepWin && (tac.key === 'counter' || tac.key === 'parkthebus'))) && (timeSec - (lastCounterEventAt[side] || -99)) >= 16.0) {
          lastCounterEventAt[side] = timeSec;
          events.push({
            type: 'counter_start',
            side,
            tactic: tac.key,
            originType: originType || 'turnover',
            fromOppDanger: Boolean(fromOppDanger),
            isHighPressWin: false,
            minute: minute || Math.min(totalMinutes, Math.floor(timeSec / 60) + 1),
            t: timeSec,
            actorId: actor ? actor.id : null,
            actorName: actor ? actor.name : '',
            x: typeof x === 'number' ? x : ball.x,
            y: typeof y === 'number' ? y : ball.y
          });
        }
      } else if (isHighPressWin) {
        counterState[side] = {
          activeUntil: timeSec + 4.8,
          originT: timeSec,
          originX: typeof x === 'number' ? x : ball.x,
          originY: typeof y === 'number' ? y : ball.y,
          originType: originType || 'tackle',
          originActorId: actor ? actor.id : null,
          originActorName: actor ? actor.name : '',
          fromOppDanger: false,
          isHighPressWin: true
        };
      }
    }

    function resolveShotSkillTrait(p, shotKind, curved) {
      if (!p || !Array.isArray(p.traits) || p.traits.length === 0) return null;
      const has = (name) => p.traits.includes(name);
      if (shotKind === 'cutin' && has('カットインマスター')) return 'カットインマスター';
      if ((shotKind === 'cutin' || shotKind === 'finesse' || curved) && has('コントロールカーブ')) return 'コントロールカーブ';
      if (shotKind === 'volley' && has('アクロバティックシュート')) return 'アクロバティックシュート';
      if (shotKind === 'one_touch' && has('ワンタッチシュート')) return 'ワンタッチシュート';
      if (shotKind === 'long' && has('ミドルシューター')) return 'ミドルシューター';
      if (shotKind === 'header' && has('空中戦の覇者')) return '空中戦の覇者';
      if (shotKind === 'breakaway' && (has('ラインブレイカー') || has('スピードスター'))) return has('ラインブレイカー') ? 'ラインブレイカー' : 'スピードスター';
      if (shotKind === 'fk' && has('高精度キッカー')) return '高精度キッカー';
      if (shotKind === 'pk' && has('PKキッカー')) return 'PKキッカー';
      return null;
    }

    function buildShotContextMeta(p, shotKind, curved, timeSec) {
      const side = p.side;
      const oppSide = side === 'home' ? 'away' : 'home';
      const cs = counterState[side];
      const ownGx = side === 'home' ? 0 : PITCH_W;
      const advanceDist = cs ? Math.abs(p.x - cs.originX) : 0;
      const isCounter = Boolean(cs && !cs.isHighPressWin && timeSec <= cs.activeUntil && (timeSec - cs.originT) <= 13.0 && advanceDist >= 22.0);
      const isHighPressShot = Boolean(cs && cs.isHighPressWin && timeSec <= cs.activeUntil && (timeSec - cs.originT) <= 5.5);
      const tac = sideTactics[side] || TACTIC_PROFILES.possession;
      const defTac = sideTactics[oppSide] || TACTIC_PROFILES.possession;
      return {
        tactic: tac.key,
        defTactic: defTac.key,
        isLowBlock: Boolean(defTac.allDropBlock || defTac.key === 'parkthebus'),
        isCounter,
        fromOppDanger: Boolean(isCounter && cs && cs.fromOppDanger),
        isHighPressWin: isHighPressShot,
        counterOriginT: (isCounter || isHighPressShot) && cs ? cs.originT : null,
        counterOriginType: (isCounter || isHighPressShot) && cs ? cs.originType : null,
        counterOriginActorName: (isCounter || isHighPressShot) && cs ? cs.originActorName : '',
        skillTrait: resolveShotSkillTrait(p, shotKind, curved)
      };
    }

    const stats = {
      home: { goals: 0, shots: 0, onTarget: 0, passes: 0, passCompleted: 0, clearances: 0, possTicks: 0, crosses: 0, cutbacks: 0, throughPasses: 0, oneTwos: 0, longShots: 0, headers: 0, volleys: 0, chips: 0, rebounds: 0, posts: 0, blocks: 0, freeKicks: 0, penalties: 0, corners: 0, saves: 0, tackles: 0, interceptions: 0, cutinShots: 0, finesseShots: 0, counterGoals: 0 },
      away: { goals: 0, shots: 0, onTarget: 0, passes: 0, passCompleted: 0, clearances: 0, possTicks: 0, crosses: 0, cutbacks: 0, throughPasses: 0, oneTwos: 0, longShots: 0, headers: 0, volleys: 0, chips: 0, rebounds: 0, posts: 0, blocks: 0, freeKicks: 0, penalties: 0, corners: 0, saves: 0, tackles: 0, interceptions: 0, cutinShots: 0, finesseShots: 0, counterGoals: 0 }
    };
    const events = [];
    const frames = recordFrames ? [] : null;

    let halfSwitched = false;
    let kickoffWaitState = null; // { side, kickerId, ticks, maxTicks, reason }
    const startKickoffWait = (side, kicker, waitSec, reason = 'start') => {
      kickoffWaitState = {
        side,
        kickerId: kicker ? kicker.id : null,
        ticks: 0,
        maxTicks: Math.max(1, Math.round((waitSec || 1.0) / DT)),
        reason
      };
    };
    const firstHalfKickSide = rng() < 0.5 ? 'home' : 'away';
    const secondHalfKickSide = firstHalfKickSide === 'home' ? 'away' : 'home';
    const initKicker = resetKickoff(allPlayers, ball, firstHalfKickSide);
    startKickoffWait(firstHalfKickSide, initKicker, 1.0);

    function movePlayerToward(p, tx, ty, speedRatio = 1.0, allowOut = false) {
      const dx = tx - p.x;
      const dy = ty - p.y;
      const d = Math.hypot(dx, dy);
      if (d < 0.25) {
        p.vx *= 0.6;
        p.vy *= 0.6;
        p.act = 'idle';
        return;
      }
      const maxV = p.maxSpeed * speedRatio;
      const desiredVx = (dx / d) * Math.min(maxV, d * 2.2);
      const desiredVy = (dy / d) * Math.min(maxV, d * 2.2);
      const maxDv = cfg.playerAccel * DT;
      const dvx = desiredVx - p.vx;
      const dvy = desiredVy - p.vy;
      const dv = Math.hypot(dvx, dvy);
      if (dv > maxDv) {
        p.vx += (dvx / dv) * maxDv;
        p.vy += (dvy / dv) * maxDv;
      } else {
        p.vx = desiredVx;
        p.vy = desiredVy;
      }
      if (allowOut) {
        p.x = clamp(p.x + p.vx * DT, -3.2, PITCH_W + 3.2);
        p.y = clamp(p.y + p.vy * DT, -2.8, PITCH_H + 2.8);
      } else {
        p.x = clamp(p.x + p.vx * DT, 1.5, PITCH_W - 1.5);
        p.y = clamp(p.y + p.vy * DT, 1.5, PITCH_H - 1.5);
      }
      p.act = Math.hypot(p.vx, p.vy) > p.maxSpeed * 0.72 ? 'sprint' : 'jog';
    }

    // 重力加速度 g と芝反発係数 e に従う厳密な解析的多段バウンド積分（再生補間と同一の物理法則）
    const BALL_RESTITUTION = 0.58;
    const BALL_MIN_BOUNCE_V = 0.95;
    function stepBallVerticalExact(z0, vz0, dt) {
      const g = cfg.ballGravity;
      let z = Math.max(0, z0 || 0);
      let vz = vz0 || 0;
      let rem = dt;
      let bounces = 0;
      for (let iter = 0; iter < 5 && rem > 1e-6; iter++) {
        if (z <= 1e-6 && vz <= 1e-6) {
          z = 0; vz = 0; break;
        }
        const disc = Math.max(0, vz * vz + 2 * g * z);
        const tHit = (vz + Math.sqrt(disc)) / g;
        if (rem < tHit) {
          z = Math.max(0, z + vz * rem - 0.5 * g * rem * rem);
          vz = vz - g * rem;
          rem = 0;
          break;
        }
        // 正確な接地瞬間 tHit で衝突速度を算出し、自然法則の反発係数で即座に跳ね返す
        const vImp = Math.sqrt(disc);
        rem -= tHit;
        z = 0;
        bounces++;
        if (vImp > BALL_MIN_BOUNCE_V) {
          vz = vImp * BALL_RESTITUTION;
        } else {
          vz = 0;
          rem = 0;
          break;
        }
      }
      return { z, vz, bounces };
    }

    function makeBallFrameArr(allowAirVz = true) {
      const hasSpin = Math.abs(ball.spin || 0) > 0.1;
      const isFreeAir = allowAirVz && (!ball.holderId) && (ball.inFlight || ball.z > 0.005 || Math.abs(ball.vz || 0) > 0.05);
      if (isFreeAir) {
        return [ball.x, ball.y, ball.z, hasSpin ? Number(ball.spin.toFixed(2)) : 0, Number((ball.vz || 0).toFixed(2))];
      }
      return hasSpin ? [ball.x, ball.y, ball.z, Number(ball.spin.toFixed(2))] : [ball.x, ball.y, ball.z];
    }

    function makePlayersFrameArr() {
      return allPlayers.map(p => (p.faceX != null && p.faceY != null) ? [p.x, p.y, p.act, p.faceX, p.faceY] : [p.x, p.y, p.act]);
    }

    function calcAirLoftZ(dist, horizSpeed, targetZ = 1.55) {
      const avgHoriz = Math.max(10, horizSpeed * 0.92);
      const tFlight = clamp(dist / avgHoriz, 0.50, 1.35);
      return clamp((targetZ + 0.5 * cfg.ballGravity * tFlight * tFlight) / tFlight, 4.0, 7.8);
    }

    // シュートの距離・球速・コース狙いから自然な弾道（低隅ライナー / 中段 / 上隅バー下）を物理逆算
    function calcShotLoftZ(dist, horizSpeed, shotKind = 'box', isOnTarget = true, startZ = 0) {
      const avgHoriz = Math.max(13, horizSpeed * 0.925);
      const tFlight = clamp(dist / avgHoriz, 0.22, 1.38);
      const r = rng();
      if (shotKind === 'chip') {
        const chipVz = (1.65 - startZ + 0.5 * cfg.ballGravity * tFlight * tFlight) / tFlight;
        return clamp(Math.max(chipVz, 6.0 + dist * 0.08), 5.6, 8.6);
      }
      if (shotKind === 'fk') {
        const fkTargetZ = isOnTarget ? (1.25 + rng() * 0.92) : (rng() < 0.5 ? (2.60 + rng() * 0.80) : (0.95 + rng() * 1.15));
        const fkVz = (fkTargetZ - startZ + 0.5 * cfg.ballGravity * tFlight * tFlight) / tFlight;
        return clamp(Math.max(fkVz, 4.3), 4.3, 8.4);
      }
      // カットイン・コントロールカーブ：GKの指先を越えてファー上隅〜中上段へ綺麗に巻いて落ちるアーチ弾道
      if (shotKind === 'cutin' || shotKind === 'finesse') {
        const finTargetZ = isOnTarget
          ? (r < 0.16 ? (0.55 + rng() * 0.45) : (1.32 + rng() * 0.86))
          : (r < 0.35 ? (2.55 + rng() * 0.65) : (1.20 + rng() * 0.95));
        const finVz = (finTargetZ - startZ + 0.5 * cfg.ballGravity * tFlight * tFlight) / tFlight;
        return clamp(finVz, 2.6, 8.4);
      }
      // 枠外シュートの一部はクロスバー上へふかす弾道
      if (!isOnTarget && r < 0.28 && shotKind !== 'pk' && shotKind !== 'breakaway') {
        const overZ = 2.65 + rng() * 0.85;
        return clamp((overZ - startZ + 0.5 * cfg.ballGravity * tFlight * tFlight) / tFlight, 4.0, 9.2);
      }
      // 低隅グラウンダー／低ライナー（芝スレスレ〜膝下：物理的に低初速にして確実に地を這うメリハリを作る）
      const lowRatio = shotKind === 'breakaway' ? 0.44 : (shotKind === 'pk' ? 0.36 : (shotKind === 'close' || shotKind === 'one_touch' || shotKind === 'rebound' ? 0.32 : (shotKind === 'box' ? 0.28 : (shotKind === 'long' ? 0.22 : (shotKind === 'header' ? 0.44 : 0.22)))));
      if (r < lowRatio) {
        if (shotKind === 'header') {
          // 叩きつけヘディング：頭上から地面へ鋭く打ち下ろしてワンバウンド
          return clamp(-1.8 - rng() * 1.6, -3.6, -1.2);
        }
        return clamp(0.45 + rng() * 1.55, 0.35, 2.1);
      }
      // 中段（腰〜胸：0.75〜1.45m）と豪快な上隅・クロスバー下（1.50〜2.18m）をバランス良く配分
      const midCut = lowRatio + 0.44;
      const targetZ = r < midCut
        ? (0.72 + rng() * 0.72)
        : (1.48 + rng() * 0.68);
      const vz = (targetZ - startZ + 0.5 * cfg.ballGravity * tFlight * tFlight) / tFlight;
      return clamp(vz, 1.4, 8.8);
    }

    // パス・ロングフィード・ロブスルーパスの距離と速度から自然な放物線(受け手で足元〜胸に落ちる)を算出
    function calcPassLoftZ(dist, horizSpeed, opts = {}) {
      const isThrough = Boolean(opts && opts.isThrough);
      const hasObstacle = Boolean(opts && opts.hasObstacle);
      const forceAir = Boolean(opts && opts.forceAir);
      const avgHoriz = Math.max(10.5, horizSpeed * 0.89);
      const tFlight = clamp(dist / avgHoriz, 0.35, 1.85);
      if (isThrough) {
        // 22m超は高確率でロブスルー、16〜22mは約38%で浮き球スルー、それ以下は基本グラウンダースルー
        const lobProb = dist >= 22 ? 0.66 : (dist >= 16 ? 0.38 : (dist >= 12 ? 0.14 : 0.03));
        if (forceAir || rng() < lobProb) {
          const arriveZ = 0.25 + rng() * 0.45;
          const vz = (arriveZ + 0.5 * cfg.ballGravity * tFlight * tFlight) / tFlight;
          return clamp(vz, 3.8, 8.4);
        }
        return rng() < 0.16 ? (0.8 + rng() * 0.8) : 0.08;
      }
      if (dist >= 21.0 || forceAir) {
        // ロングパス・サイドチェンジ：約76%で高く浮く放物線フィード、残りは鋭い中低弾道ライナー
        if (forceAir || rng() < 0.76) {
          const arriveZ = 0.30 + rng() * 0.55;
          const vz = (arriveZ + 0.5 * cfg.ballGravity * tFlight * tFlight) / tFlight;
          return clamp(vz, 4.4, 8.8);
        }
        return clamp(2.4 + rng() * 1.3, 2.2, 3.9);
      }
      if (dist >= 15.0) {
        // 中距離パス：相手がコース上にいる時は42%、それ以外は20%で浮き球パス
        const airProb = hasObstacle ? 0.42 : 0.20;
        if (rng() < airProb) {
          const arriveZ = 0.22 + rng() * 0.46;
          const vz = (arriveZ + 0.5 * cfg.ballGravity * tFlight * tFlight) / tFlight;
          return clamp(vz, 3.0, 6.0);
        }
        return rng() < 0.18 ? (0.9 + rng() * 0.9) : 0.05;
      }
      // ショートパス：基本は芝を滑るグラウンダー、ごくたまに軽い浮き
      return rng() < 0.08 ? (0.75 + rng() * 0.75) : 0;
    }

    // 枠外シュートをポスト外へ自然に逸らす（物理ゴール幅 GOAL_Y_MIN..GOAL_Y_MAX 基準）
    function pickShotTargetY(onTargetProb, isSetPiece = false) {
      if (rng() < onTargetProb) {
        return GOAL_Y_MIN + 0.4 + rng() * (GOAL_H_SPAN() - 0.8);
      }
      const goTop = rng() < 0.5;
      if (isSetPiece) {
        // 直接FKは壁を越えてポスト際すれすれ〜約2m横へ抜ける惜しい枠外にする
        return goTop ? (GOAL_Y_MIN - (0.45 + rng() * 1.85)) : (GOAL_Y_MAX + (0.45 + rng() * 1.85));
      }
      return goTop ? (GOAL_Y_MIN - (0.55 + rng() * 2.55)) : (GOAL_Y_MAX + (0.55 + rng() * 2.55));
    }

    function throwBallTo(p, tx, ty, speed, loftZ = 1.15) {
      // 投げ手の頭上両手位置からワープなしで自然にピッチ内へリリース
      const rawDx = tx - p.x;
      const rawDy = ty - p.y;
      const spread = (100 - p.ovr) * 0.0008;
      const angle = Math.atan2(rawDy, rawDx) + (rng() - 0.5) * spread;
      const dirX = Math.cos(angle);
      const dirY = Math.sin(angle);
      ball.x = p.x + dirX * 0.24;
      ball.y = p.y + dirY * 0.24;
      ball.z = 1.82;
      ball.vx = dirX * speed;
      ball.vy = dirY * speed;
      // ライン外から確実にピッチ内へ戻る内向き初速を保証（即アウト再発防止）
      if (ball.y <= 0.05 && ball.vy < 2.6) ball.vy = 2.6;
      else if (ball.y >= PITCH_H - 0.05 && ball.vy > -2.6) ball.vy = -2.6;
      ball.vz = loftZ;
      ball.spin = 0;
      ball.holderId = null;
      ball.lastTouchSide = p.side;
      ball.lastTouchId = p.id;
      ball.inFlight = true;
      ball.isShot = false;
      ball.lastKind = 'throw_in';
      ball.lastShotKind = null;
      p.kickCooldown = 0.7;
      p.throwAnimTicks = 2;
      p.faceX = Math.cos(angle);
      p.faceY = Math.sin(angle);
      p.act = 'throw';
      curTickTouchId = p.id;
    }

    const MAGNUS_K = 0.28;

    function kickBallTo(p, tx, ty, speed, loftZ = 0, kind = 'pass', shotMeta = null, spinVal = 0) {
      const dx = tx - ball.x;
      const dy = ty - ball.y;
      const d = Math.hypot(dx, dy) || 1;
      const isShotKind = (kind === 'shot');
      const sm = p.skillMods || {};
      const a = p.attrs || {};
      let accStat = isShotKind ? (a.finishing || p.ovr) : (a.passing || p.ovr);
      if (shotMeta === 'pk') accStat += (Number(sm.pkSuccessBonus) || 0) * 80;
      else if (shotMeta === 'fk') accStat += (Number(sm.freeKickBonus) || 0) * 90;
      else if (isShotKind) {
        accStat += (Number(sm.shotAccuracyBonus) || 0) * 65;
        if (shotMeta === 'one_touch') accStat += (Number(sm.oneTouchBonus) || 0) * 75;
        if (shotMeta === 'cutin' || shotMeta === 'finesse' || Math.abs(Number(spinVal) || 0) >= 1.1) accStat += (Number(sm.curveShotBonus) || 0) * 75;
        if (shotMeta === 'volley') accStat += (Number(sm.acrobaticBonus) || 0) * 70;
        if (shotMeta === 'header') accStat += (Number(sm.headerBonus) || 0) * 55;
      } else {
        if (kind === 'through') accStat += (Number(sm.throughPassBonus) || 0) * 80;
        else if (kind === 'cross' || kind === 'corner') accStat += (Number(sm.crossBonus) || 0) * 75;
        else if (kind === 'goal_kick' || p.isGk) accStat += (Number(sm.gkDistributionBonus) || 0) * 85;
        else accStat += (Number(sm.oneTouchPassBonus) || 0) * 55;
      }
      accStat = clamp(accStat, 30, 99);
      const spreadScale = shotMeta === 'pk' ? 0.0016 : (shotMeta === 'fk' ? 0.0028 : ((shotMeta === 'cutin' || shotMeta === 'finesse') ? 0.0026 : (isShotKind ? 0.0042 : 0.0012)));
      const spread = (100 - accStat) * spreadScale;
      const appliedSpin = Number(spinVal) || 0;
      // カーブ軌道が目標へ収束するよう、曲がる分だけ発射時に外側へ膨らませるリード角補正
      const tFlightEst = clamp(d / Math.max(10, speed * 0.90), 0.25, 1.45);
      const curveLeadAngle = Math.abs(appliedSpin) > 0.05 ? (-0.45 * appliedSpin * MAGNUS_K * tFlightEst) : 0;
      const baseAngle = Math.atan2(dy, dx);
      const angle = baseAngle + curveLeadAngle + (rng() - 0.5) * spread;
      ball.vx = Math.cos(angle) * speed;
      ball.vy = Math.sin(angle) * speed;
      ball.vz = loftZ;
      ball.spin = appliedSpin;
      ball.holderId = null;
      ball.lastPasserId = (!isShotKind && kind !== 'clearance') ? p.id : null;
      ball.lastPassTime = (!isShotKind && kind !== 'clearance') ? (ball._curTimeSec || 0) : -99;
      ball.lastTouchSide = p.side;
      ball.lastTouchId = p.id;
      ball.inFlight = true;
      ball.isShot = isShotKind;
      ball.lastKind = kind;
      ball.lastShotKind = isShotKind ? (shotMeta || 'open') : null;
      ball.lastShotCurved = isShotKind && Math.abs(appliedSpin) >= 1.1;
      ball.lastShotActorId = isShotKind ? p.id : null;
      ball.lastShotMeta = isShotKind ? buildShotContextMeta(p, shotMeta || 'open', Math.abs(appliedSpin) >= 1.1, ball._curTimeSec || 0) : null;
      if (isShotKind) {
        markOppDanger(p.side === 'home' ? 'away' : 'home', ball._curTimeSec || 0);
      }
      ball.gkChecked = false;
      p.kickCooldown = 0.7;
      p.faceX = Math.cos(baseAngle);
      p.faceY = Math.sin(baseAngle);
      const isCurveForm = Math.abs(appliedSpin) >= 1.1 && shotMeta !== 'header' && shotMeta !== 'volley' && shotMeta !== 'chip' && shotMeta !== 'long_kick' && shotMeta !== 'low_punt';
      const hasAcro = (Number(sm.acrobaticBonus) || 0) > 0 || p.skillAct === 'acrobatic_volley';
      const hasLongMod = (Number(sm.longShotBonus) || 0) > 0;
      const hasCrossMod = (Number(sm.crossBonus) || 0) > 0;
      if (shotMeta === 'header') {
        p.act = 'header'; p.actAnimName = 'header'; p.actAnimTicks = 4;
      } else if (shotMeta === 'volley') {
        const vAct = hasAcro ? 'acrobatic_volley' : 'volley';
        p.act = vAct; p.actAnimName = vAct; p.actAnimTicks = 4;
      } else if (shotMeta === 'chip') {
        p.act = 'chip'; p.actAnimName = 'chip'; p.actAnimTicks = 3;
      } else if (shotMeta === 'low_punt') {
        p.act = 'low_punt'; p.actAnimName = 'low_punt'; p.actAnimTicks = 4;
      } else if (shotMeta === 'long_kick' || (kind === 'goal_kick_long')) {
        p.act = 'long_kick'; p.actAnimName = 'long_kick'; p.actAnimTicks = 4;
      } else if (shotMeta === 'one_touch' || (shotMeta === 'rebound' && (Number(sm.oneTouchBonus) || 0) > 0)) {
        p.act = 'one_touch'; p.actAnimName = 'one_touch'; p.actAnimTicks = 3;
      } else if (shotMeta === 'long' && (hasLongMod || (!isCurveForm && speed >= 28.5))) {
        p.act = 'power_long'; p.actAnimName = 'power_long'; p.actAnimTicks = 4;
      } else if (!isShotKind && kind === 'through') {
        p.act = 'through_pass'; p.actAnimName = 'through_pass'; p.actAnimTicks = 3;
      } else if (!isShotKind && (kind === 'cross' || kind === 'corner') && (hasCrossMod || isCurveForm)) {
        p.act = 'pinpoint_cross'; p.actAnimName = 'pinpoint_cross'; p.actAnimTicks = 4;
      } else if (isCurveForm) {
        p.act = 'curve_kick'; p.actAnimName = 'curve_kick'; p.actAnimTicks = 3;
      } else {
        p.act = 'kick'; p.actAnimName = 'kick'; p.actAnimTicks = 2;
      }
      curTickTouchId = p.id;
    }

    function decideHolderAction(p, minute, timeSec) {
      ball._curTimeSec = timeSec;
      const isHome = p.side === 'home';
      const dir = isHome ? 1 : -1;
      const oppGoalX = isHome ? PITCH_W : 0;
      const oppGoalY = PITCH_H / 2;
      const distGoal = dist2(p.x, p.y, oppGoalX, oppGoalY);
      const oppDistX = Math.abs(oppGoalX - p.x);
      const mates = (isHome ? homePlayers : awayPlayers).filter(m => m.id !== p.id && !m.isGk);
      const opps = (isHome ? awayPlayers : homePlayers).filter(o => !o.isGk);
      const tac = sideTactics[p.side] || TACTIC_PROFILES.possession;
      const inTransition = timeSec <= (transitionUntil[p.side] || -1);

      // 最寄りDF・前方DFの距離を先に算出
      let nearestOppD = 99;
      let frontOppD = 99;
      for (const o of opps) {
        const od = dist2(p.x, p.y, o.x, o.y);
        if (od < nearestOppD) nearestOppD = od;
        const ahead = (o.x - p.x) * dir;
        if (ahead > -0.5 && ahead < 7.5 && Math.abs(o.y - p.y) < 3.6 && od < frontOppD) {
          frontOppD = od;
        }
      }

      // 0. ワンツー（壁パス）のリターン実行（トラップ直後に抜けた味方へワンタッチ返し）
      if (!p.isGk && oneTwoState && oneTwoState.side === p.side && oneTwoState.receiverId === p.id && timeSec <= oneTwoState.expireT) {
        const passer = playerById.get(oneTwoState.passerId);
        oneTwoState = null;
        if (passer && (passer.x - p.x) * dir > -2.0) {
          const leadX = clamp(passer.x + dir * 4.5 + passer.vx * 0.35, 4, PITCH_W - 4);
          const leadY = clamp(passer.y + passer.vy * 0.25, 5, PITCH_H - 5);
          const pd = dist2(p.x, p.y, leadX, leadY);
          kickBallTo(p, leadX, leadY, clamp(12.5 + pd * 0.48, 13.0, 22.5), 0.12, 'one_two_return');
          stats[p.side].passes += 1;
          stats[p.side].oneTwos += 1;
          return;
        }
      }

      // 0.5. カットバック／ワンツーリターン受取直後のワンタッチ・ダイレクトシュート
      if (!p.isGk && p.oneTouchReadyTicks > 0 && distGoal <= 21.5 && Math.abs(p.y - oppGoalY) <= 17.5) {
        p.oneTouchReadyTicks = 0;
        const otProb = clamp(0.62 + (Number(p.skillMods && p.skillMods.oneTouchBonus) || 0) * 1.4, 0.55, 0.86);
        if (rng() < otProb) {
          const targetY = pickShotTargetY(clamp(0.44 + (Number(p.skillMods && p.skillMods.oneTouchBonus) || 0) * 0.9, 0.40, 0.66));
          const finStat = (p.attrs && p.attrs.finishing) || p.ovr;
          const otSpeed = 28.2 + (finStat - 60) * 0.15 + rng() * 4.6;
          const otOnTgt = targetY >= GOAL_Y_MIN && targetY <= GOAL_Y_MAX;
          const otLoft = calcShotLoftZ(distGoal, otSpeed, 'one_touch', otOnTgt, ball.z || 0);
          kickBallTo(p, oppGoalX, targetY, otSpeed, otLoft, 'shot', 'one_touch');
          stats[p.side].shots += 1;
          events.push({ type: 'shot', side: p.side, shotKind: 'one_touch', ...ball.lastShotMeta, minute, t: timeSec, actorId: p.id, actorName: p.name, x: p.x, y: p.y });
          return;
        }
      }

      // 0.7. 裏抜けスルーパスからの1対1（流し込み or GK頭上を越すチップシュート）
      if (!p.isGk && p.breakawayTicks > 0 && distGoal <= 19.5 && distGoal >= 6.5 && Math.abs(p.y - oppGoalY) <= 14.0) {
        const hasOpenBreak = frontOppD >= 3.8;
        if (hasOpenBreak && (distGoal <= 13.0 || rng() < 0.14)) {
          p.breakawayTicks = 0;
          const oppGk = (isHome ? awayPlayers : homePlayers).find(o => o.isGk);
          const gkOutDist = oppGk ? Math.abs(oppGoalX - oppGk.x) : 3.5;
          const useChip = (distGoal >= 11.0 && distGoal <= 18.5) && (gkOutDist > 5.0 ? rng() < 0.28 : rng() < 0.16);
          if (useChip) {
            const targetY = pickShotTargetY(0.50);
            const chipSpeed = clamp(14.8 + distGoal * 0.30, 16.5, 21.5);
            const chipLoft = calcShotLoftZ(distGoal, chipSpeed, 'chip', true, 0);
            kickBallTo(p, oppGoalX, targetY, chipSpeed, chipLoft, 'shot', 'chip');
            stats[p.side].shots += 1;
            stats[p.side].chips += 1;
            events.push({ type: 'shot', side: p.side, shotKind: 'chip', ...ball.lastShotMeta, minute, t: timeSec, actorId: p.id, actorName: p.name, x: p.x, y: p.y });
            return;
          } else {
            const aimTop = oppGk ? (oppGk.y >= oppGoalY) : (rng() < 0.5);
            const targetY = rng() < 0.56
              ? (aimTop ? (GOAL_Y_MIN + 0.55 + rng() * 1.45) : (GOAL_Y_MAX - 0.55 - rng() * 1.45))
              : pickShotTargetY(0.0);
            const brFin = (p.attrs && p.attrs.finishing) || p.ovr;
            const brSpeed = 28.6 + (brFin - 60) * 0.15 + rng() * 4.4;
            const brOnTgt = targetY >= GOAL_Y_MIN && targetY <= GOAL_Y_MAX;
            const brLoft = calcShotLoftZ(distGoal, brSpeed, 'breakaway', brOnTgt, 0);
            kickBallTo(p, oppGoalX, targetY, brSpeed, brLoft, 'shot', 'breakaway');
            stats[p.side].shots += 1;
            events.push({ type: 'shot', side: p.side, shotKind: 'breakaway', ...ball.lastShotMeta, minute, t: timeSec, actorId: p.id, actorName: p.name, x: p.x, y: p.y });
            return;
          }
        }
      }

      const isSettling = !p.isGk && (p.minHoldTicks || 0) > 0;
      const isOneTouchWindow = !p.isGk && p.receivePlan === 'one_touch' && (p.holdTicks || 0) <= 2;
      const isWingerRole = p.role === 'LW' || p.role === 'RW' || p.role === 'LM' || p.role === 'RM' || p.role === 'WG' || p.role === 'SM' || p.role === 'AM';
      const smCur = p.skillMods || {};
      const hasCurveTrait = (Number(smCur.curveShotBonus) || 0) > 0 || (Array.isArray(p.traits) && p.traits.includes('コントロールカーブ'));
      const hasCutInTrait = (Number(smCur.cutInBonus) || 0) > 0 || (Array.isArray(p.traits) && p.traits.includes('カットインマスター'));

      // 0.85. サイドからのカットイン開始判定（クロス・横パスより前に意図を確定し、エリア角へ斜めに切り込む）
      if (!p.isGk && p.cutInTicks <= 0 && (p.cutInCooldown || 0) <= 0 && isWingerRole && oppDistX >= 11.0 && oppDistX <= 34.0 && Math.abs(p.y - oppGoalY) >= 10.5 && Math.abs(p.y - oppGoalY) <= 27.0) {
        const driCur = (p.attrs && p.attrs.dribbling) || p.ovr;
        const cutInStartProb = clamp(
          (tac.key === 'wingplay' ? 0.040 : 0.055)
          + (driCur - 70) * 0.0014
          + (hasCutInTrait ? 0.075 : 0)
          + (hasCurveTrait ? 0.045 : 0),
          0.025,
          0.22
        );
        if (rng() < cutInStartProb) {
          p.cutInTicks = 13;
          p.cutInCooldown = 6.0;
        }
      }

      // 1. シュート判断（至近距離・カットイン巻くコントロール・ハーフスペースコントロール・ボックス内・ミドル）
      // トラップ溜め中は至近距離ゴール前(8.5m以内)を除き、収めて顔を上げてから打つ
      if (!p.isGk && distGoal <= Math.max(cfg.shootMaxDist, 29.0) && (!isSettling || distGoal <= 8.5)) {
        const inGoalArea = oppDistX <= 8.5 && Math.abs(p.y - oppGoalY) <= 10.5;
        const inBox = distGoal <= 17.5 && Math.abs(p.y - oppGoalY) <= 19;
        const inFinessePocket = distGoal >= 11.0 && distGoal <= 24.5 && Math.abs(p.y - oppGoalY) >= 2.2 && Math.abs(p.y - oppGoalY) <= 18.5;
        const isCutInShot = p.cutInTicks > 0 && distGoal >= 10.5 && distGoal <= 24.5 && Math.abs(p.y - oppGoalY) <= 19.5;
        const angleFactor = inGoalArea
          ? 1.0
          : (isCutInShot ? (1.0 - Math.min(0.24, Math.abs(p.y - oppGoalY) / 40)) : (1.0 - Math.min(0.52, Math.abs(p.y - oppGoalY) / 28)));
        const hasShootingLane = frontOppD >= 2.8;
        const hasCurveLane = frontOppD >= 1.85; // カーブシュートはDF1枚の横を巻いて通せる
        const pressureFactor = inGoalArea
          ? 1.0
          : (hasShootingLane ? 1.25 : (nearestOppD < 2.0 ? 0.38 : 0.72));
        let shootProb = 0;
        let shotKind = 'box';
        if (inGoalArea) {
          shootProb = 0.036;
          shotKind = 'close';
        } else if (isCutInShot) {
          // サイドから斜めに切れ込んでファーへ巻くカットイン・コントロールシュート
          const sweetSpot = distGoal >= 12.0 && distGoal <= 21.5 && Math.abs(p.y - oppGoalY) <= 16.0;
          const traitMult = 1.0 + (hasCutInTrait ? 0.48 : 0) + (hasCurveTrait ? 0.48 : 0);
          const baseCutProb = hasCurveLane ? (sweetSpot ? 0.030 : 0.015) : 0.005;
          shootProb = clamp(baseCutProb * angleFactor * traitMult, 0.004, 0.070);
          shotKind = 'cutin';
        } else if (inFinessePocket && (isRoleAtk(p.role) || isRoleWideMid(p.role) || isRoleCm(p.role)) && hasCurveLane && (hasCurveTrait || rng() < 0.68)) {
          // ハーフスペース／エリア角からファーへ巻いて狙うコントロールカーブシュート
          const curveMult = 1.0 + (Number(smCur.curveShotBonus) || 0) * 5.0 + (hasCurveTrait ? 0.85 : 0);
          shootProb = clamp((hasShootingLane ? 0.022 : 0.008) * angleFactor * curveMult, 0.005, 0.065);
          shotKind = 'finesse';
        } else if (inBox) {
          const distBoost = clamp(1.15 - (distGoal - 8) / 16, 0.45, 1.15);
          shootProb = Math.min(0.024, 0.0084 * distBoost * angleFactor * pressureFactor);
          shotKind = 'box';
        } else if (Math.abs(p.y - oppGoalY) < 17.5) {
          // エリア外バイタル〜29mのミドルシュート（AM・CMを中心にコースが空いているとき狙う）
          const distFalloff = clamp(1.0 - (distGoal - 17.5) / 13.0, 0.25, 1.0);
          const midLongBonus = (isRoleAm(p.role) || isRoleCm(p.role)) ? 1.45 : (isRoleDm(p.role) ? 1.05 : 0.90);
          const longSkillMult = 1.0 + (Number(p.skillMods && p.skillMods.longShotBonus) || 0) * 4.0;
          shootProb = (hasShootingLane ? 0.0082 : 0.0018) * distFalloff * angleFactor * tac.longShot * midLongBonus * longSkillMult;
          shotKind = 'long';
        }
        if (rng() < shootProb) {
          const smShot = p.skillMods || {};
          // ファーへ巻くインスイング回転の正しい符号（spin<0=右足反時計回り / spin>0=左足時計回り）
          const farInswingSign = (p.y < oppGoalY ? -1 : 1) * (isHome ? 1 : -1);
          const isControlCurveShot = (shotKind === 'cutin' && rng() < 0.90) || (shotKind === 'finesse');
          const baseOnTarget = shotKind === 'close'
            ? 0.46
            : (isControlCurveShot ? 0.45 : (shotKind === 'box' ? 0.42 : 0.35));
          const onTargetBoost = (Number(smShot.shotAccuracyBonus) || 0) * 0.65
            + (isControlCurveShot ? (Number(smShot.curveShotBonus) || 0) * 1.05 : 0)
            + (shotKind === 'long' ? (Number(smShot.longShotBonus) || 0) * 0.55 : 0);
          const onTargetRate = clamp(baseOnTarget + onTargetBoost, 0.28, 0.72);
          let targetY;
          if (isControlCurveShot) {
            // ファーサイドのサイドネット際を狙う（枠外時もファーポストすぐ外へ巻いて抜ける惜しい軌道）
            if (rng() < onTargetRate) {
              targetY = p.y < oppGoalY
                ? (GOAL_Y_MAX - 0.32 - rng() * 1.15)
                : (GOAL_Y_MIN + 0.32 + rng() * 1.15);
            } else {
              targetY = p.y < oppGoalY
                ? (GOAL_Y_MAX + 0.38 + rng() * 1.45)
                : (GOAL_Y_MIN - 0.38 - rng() * 1.45);
            }
          } else {
            targetY = pickShotTargetY(onTargetRate);
          }
          const finStat = (p.attrs && p.attrs.finishing) || p.ovr;
          let shotSpeed;
          if (isControlCurveShot) {
            // コントロールカーブ：球速をやや抑えて滞空時間とマグヌス曲率をしっかり見せる
            shotSpeed = clamp(23.2 + (finStat - 60) * 0.08 + rng() * 2.8, 22.6, 26.8);
          } else {
            const baseV = shotKind === 'long' ? 31.6 : (shotKind === 'cutin' ? 28.4 : (shotKind === 'box' ? 28.8 : 28.4));
            shotSpeed = baseV + (finStat - 60) * 0.15 + (shotKind === 'long' ? (Number(smShot.longShotBonus) || 0) * 12 : 0) + rng() * 4.8;
          }
          const shotOnTgt = targetY >= GOAL_Y_MIN && targetY <= GOAL_Y_MAX;
          const loftZ = calcShotLoftZ(distGoal, shotSpeed, isControlCurveShot ? shotKind : shotKind, shotOnTgt, 0);
          let shotSpin = 0;
          if (isControlCurveShot) {
            const curveBonusSpin = (Number(smShot.curveShotBonus) || 0) * 6.5;
            shotSpin = farInswingSign * clamp(3.25 + rng() * 1.20 + curveBonusSpin, 3.1, 4.95);
          } else if (shotKind === 'long' && rng() < 0.38) {
            shotSpin = farInswingSign * (rng() < 0.78 ? 1 : -1) * (2.15 + rng() * 1.15);
          } else if (shotKind === 'box' && rng() < 0.28 && Math.abs(p.y - oppGoalY) > 3.5) {
            shotSpin = farInswingSign * (2.10 + rng() * 1.05);
          }
          kickBallTo(p, oppGoalX, targetY, shotSpeed, loftZ, 'shot', shotKind, shotSpin);
          p.cutInTicks = 0;
          stats[p.side].shots += 1;
          if (shotKind === 'long') stats[p.side].longShots += 1;
          if (shotKind === 'cutin') stats[p.side].cutinShots += 1;
          if (shotKind === 'finesse') stats[p.side].finesseShots += 1;
          events.push({ type: 'shot', side: p.side, shotKind, curved: Math.abs(shotSpin) >= 1.1, ...ball.lastShotMeta, minute, t: timeSec, actorId: p.id, actorName: p.name, x: p.x, y: p.y });
          return;
        }
      }

      // 1.4. サイド深い位置からのクロス／マイナス折り返し（カットバック）（カットイン仕掛け中は優先度を落とす）
      const inWideCrossingZone = !p.isGk && p.cutInTicks <= 0 && oppDistX < 24 && Math.abs(p.y - oppGoalY) > 14.5;
      if (inWideCrossingZone && (!isSettling || isOneTouchWindow || oppDistX < 9.0)) {
        const boxTargets = [];
        const cutbackTargets = [];
        for (const m of mates) {
          const mOppX = Math.abs(oppGoalX - m.x);
          const mAbsY = Math.abs(m.y - oppGoalY);
          if (mOppX < 15.8 && mAbsY < 14.5) {
            boxTargets.push(m);
          } else if (mOppX >= 9.0 && mOppX <= 23.0 && mAbsY < 16.0) {
            cutbackTargets.push(m);
          }
        }
        const crossSkillMult = 1.0 + (Number(p.skillMods && p.skillMods.crossBonus) || 0) * 2.2;
        const crossChance = (oppDistX < 13 ? 0.34 : 0.16) * tac.wingDrive * crossSkillMult;
        if ((boxTargets.length > 0 || cutbackTargets.length > 0) && rng() < crossChance) {
          // グラウンダーのマイナス折り返し（カットバック）比率を高め、浮き球クロス一辺倒を防ぐ
          const useCutback = cutbackTargets.length > 0 && (boxTargets.length === 0 || (oppDistX < 16 ? rng() < 0.60 : rng() < 0.42));
          if (useCutback) {
            const tm = cutbackTargets[Math.floor(rng() * cutbackTargets.length)];
            const tx = clamp(tm.x + tm.vx * 0.22, 6, PITCH_W - 6);
            const ty = clamp(tm.y + tm.vy * 0.22, 8, PITCH_H - 8);
            const pd = dist2(p.x, p.y, tx, ty);
            kickBallTo(p, tx, ty, clamp(13.8 + pd * 0.44, 15.0, 23.0), 0.10, 'cutback');
            stats[p.side].passes += 1;
            stats[p.side].cutbacks += 1;
            return;
          } else if (boxTargets.length > 0) {
            const tm = boxTargets[Math.floor(rng() * boxTargets.length)];
            const tx = clamp(tm.x + dir * 1.4 + tm.vx * 0.35, 5, PITCH_W - 5);
            const ty = clamp(tm.y + (oppGoalY - tm.y) * 0.18 + (rng() - 0.5) * 2.6, 12, PITCH_H - 12);
            const pd = dist2(p.x, p.y, tx, ty);
            const crossSpeed = clamp(15.5 + pd * 0.36, 16.5, 24.5);
            const crossLoft = calcAirLoftZ(pd, crossSpeed, 1.35 + rng() * 0.65);
            // 約46%でゴール方向へ巻く／逃げるカーブクロスを供給
            let crossSpin = 0;
            if (rng() < 0.46) {
              const inswingSign = (p.y < oppGoalY ? -1 : 1) * (isHome ? 1 : -1);
              crossSpin = inswingSign * (rng() < 0.68 ? 1 : -1) * (1.55 + rng() * 1.05);
            }
            kickBallTo(p, tx, ty, crossSpeed, crossLoft, 'cross', null, crossSpin);
            stats[p.side].passes += 1;
            stats[p.side].crosses += 1;
            return;
          }
        }
      }

      // 1.45. 裏抜けスルーパス（カウンター・トランジション時や相手最終ライン背後が空いているとき）
      if (!p.isGk && oppDistX > 16 && oppDistX < 76 && (!isSettling || isOneTouchWindow)) {
        // 相手最終DFライン（CB/SBの中で最もゴール寄りのライン）を推定
        let oppDefLineX = isHome ? PITCH_W - 18 : 18;
        const oppDefXs = opps.filter(o => isRoleDef(o.role)).map(o => o.x);
        if (oppDefXs.length > 0) {
          oppDefLineX = isHome ? Math.max(...oppDefXs) : Math.min(...oppDefXs);
        }
        let bestRunner = null;
        let bestThroughScore = -Infinity;
        for (const m of mates) {
          if (!isRoleFw(m.role) && !isRoleWideAtk(m.role) && !isRoleWideMid(m.role) && !isRoleAm(m.role) && !isRoleCm(m.role)) continue;
          const adv = (m.x - p.x) * dir;
          if (adv < 7 || adv > 38) continue;
          const spaceAhead = isHome ? (PITCH_W - 8 - m.x) : (m.x - 8);
          if (spaceAhead < 7) continue;
          // 相手最終ラインとほぼ並走か抜け出し中
          const relLine = (m.x - oppDefLineX) * dir;
          if (relLine < -9) continue;
          // スルーパス先スペースに相手DFがいないか確認
          const spotX = clamp(m.x + dir * Math.min(12, spaceAhead * 0.68), 8, PITCH_W - 8);
          const spotY = clamp(m.y + (oppGoalY - m.y) * 0.25, 9, PITCH_H - 9);
          let minSpotOpp = 99;
          for (const o of opps) {
            const od = dist2(spotX, spotY, o.x, o.y);
            if (od < minSpotOpp) minSpotOpp = od;
          }
          if (minSpotOpp < 3.0) continue;
          // ウイングのダイアゴナルランや2列目の飛び出しにも均等にスルーパスが出るようバランス調整
          const roleThroughBias = isRoleWideAtk(m.role)
            ? 2.5
            : ((isRoleAm(m.role) || isRoleWideMid(m.role))
              ? 2.6
              : (isRoleCm(m.role) ? 2.4 : 0.0));
          const sc = minSpotOpp * 1.8 + adv * 0.26 + (relLine > -3 ? 2.6 : 0) + roleThroughBias + (rng() - 0.5) * 4.5;
          if (sc > bestThroughScore) {
            bestThroughScore = sc;
            bestRunner = { m, spotX, spotY };
          }
        }
        const holdSecCur = (p.holdTicks || 0) * DT;
        const throughSkillMult = 1.0 + (Number(p.skillMods && p.skillMods.throughPassBonus) || 0) * 3.0;
        const csNow = counterState[p.side];
        const inCounterNow = Boolean(csNow && timeSec <= csNow.activeUntil);
        const counterBoost = inCounterNow ? (tac.counterVerticalBias || 1.25) : 1.0;
        const throughChance = (inTransition ? 0.088 : 0.020) * tac.throughPass * counterBoost * throughSkillMult * (holdSecCur >= 1.6 ? 1.25 : 1.0);
        if (bestRunner && rng() < throughChance) {
          const pd = dist2(p.x, p.y, bestRunner.spotX, bestRunner.spotY);
          const tpSpeed = clamp(12.8 + pd * 0.44, 15.0, 24.5);
          const loft = calcPassLoftZ(pd, tpSpeed, { isThrough: true });
          kickBallTo(p, bestRunner.spotX, bestRunner.spotY, tpSpeed, loft, 'through');
          stats[p.side].passes += 1;
          stats[p.side].throughPasses += 1;
          return;
        }
      }

      // 2. 通常パス評価（相手DFとの距離・パスコースの通りやすさ・サイド展開ボーナス・カウンター縦優先）
      const csPass = counterState[p.side];
      const inCounterPass = Boolean(csPass && timeSec <= csPass.activeUntil);
      const advanceWeight = inCounterPass ? (1.15 * (tac.counterVerticalBias || 1.2)) : 0.65;
      let bestMate = null;
      let bestMateBlocked = false;
      let bestScore = -Infinity;
      for (const m of mates) {
        const d = dist2(p.x, p.y, m.x, m.y);
        if (d < cfg.passMinDist || d > (inCounterPass ? cfg.passMaxDist + 8 : cfg.passMaxDist)) continue;
        const advance = (m.x - p.x) * dir;
        let minOppD = 99;
        let blockedPenalty = 0;
        const vx = m.x - p.x;
        const vy = m.y - p.y;
        const segLenSq = vx * vx + vy * vy || 1;
        for (const o of opps) {
          const od = dist2(m.x, m.y, o.x, o.y);
          if (od < minOppD) minOppD = od;
          const proj = clamp(((o.x - p.x) * vx + (o.y - p.y) * vy) / segLenSq, 0, 1);
          if (proj > 0.08 && proj < 0.94) {
            const cx = p.x + vx * proj;
            const cy = p.y + vy * proj;
            const lineD = dist2(o.x, o.y, cx, cy);
            if (lineD < 2.8) blockedPenalty += (2.8 - lineD) * 4.2;
          }
        }
        const isCrossFromWide = distGoal < 28 && Math.abs(p.y - oppGoalY) > 15;
        const mateInBox = dist2(m.x, m.y, oppGoalX, oppGoalY) < 16.5 && Math.abs(m.y - oppGoalY) < 16;
        const crossBonus = (isCrossFromWide && mateInBox) ? 9.5 : 0;
        // 中央からフリーのサイド（WG/SM/SB）へ展開するボーナス（wingplay で強化）
        const isWideTarget = (isRoleWideAtk(m.role) || isRoleWideMid(m.role) || isRoleFb(m.role)) && Math.abs(m.y - oppGoalY) > 15;
        const wideSwitchBonus = (Math.abs(p.y - oppGoalY) < 14 && isWideTarget && minOppD > 4.5) ? (3.8 * tac.wingDrive) : 0;
        const counterRunnerBonus = (inCounterPass && advance > 10 && (isRoleFw(m.role) || isRoleWideAtk(m.role) || isRoleAm(m.role))) ? 6.5 : 0;
        const isPingPongReturn = (ball.lastPasserId === m.id && (timeSec - (ball.lastPassTime || -99)) < 1.35);
        const pingPongPenalty = isPingPongReturn ? 9.5 : 0;
        const score = advance * advanceWeight + Math.min(minOppD, 12) * 1.25 - blockedPenalty - pingPongPenalty - Math.abs(d - (inCounterPass ? 22 : 14)) * 0.26 + crossBonus + wideSwitchBonus + counterRunnerBonus + (rng() - 0.5) * 6;
        if (score > bestScore) {
          bestScore = score;
          bestMate = m;
          bestMateBlocked = blockedPenalty > 1.2;
        }
      }

      // 1.5. 自陣ゴール前での即処理（プレッシャー下はクリア、余裕があれば味方へ繋ぐ）
      const ownGoalX = isHome ? 0 : PITCH_W;
      const distOwnGoal = dist2(p.x, p.y, ownGoalX, PITCH_H / 2);
      const ownDistX = Math.abs(p.x - ownGoalX);
      if (!p.isGk && ownDistX < 10.5) {
        if (nearestOppD < 5.2 || !bestMate) {
          const clearX = isHome ? clamp(p.x + 32 + rng() * 14, 38, 66) : clamp(p.x - 32 - rng() * 14, 39, 67);
          const clearY = clamp(p.y + (PITCH_H / 2 - p.y) * 0.45 + (rng() - 0.5) * 20, 12, PITCH_H - 12);
          stats[p.side].clearances += 1;
          kickBallTo(p, clearX, clearY, 20.5 + rng() * 4.5, 5.8 + rng() * 2.4, 'clearance');
          return;
        }
        const pd = dist2(p.x, p.y, bestMate.x, bestMate.y);
        const obSpd = clamp(10.0 + pd * 0.44, 11.0, 21.5);
        const obLoft = calcPassLoftZ(pd, obSpd, { hasObstacle: bestMateBlocked });
        kickBallTo(p, bestMate.x + bestMate.vx * 0.25, bestMate.y + bestMate.vy * 0.25, obSpd, obLoft, 'pass');
        stats[p.side].passes += 1;
        return;
      }
      if (!p.isGk && distOwnGoal < 24 && nearestOppD < 4.5 && rng() < 0.22) {
        const clearX = isHome ? clamp(p.x + 30 + rng() * 14, 38, 66) : clamp(p.x - 30 - rng() * 14, 39, 67);
        const clearY = clamp(p.y + (PITCH_H / 2 - p.y) * 0.45 + (rng() - 0.5) * 20, 12, PITCH_H - 12);
        stats[p.side].clearances += 1;
        kickBallTo(p, clearX, clearY, 20.0 + rng() * 4.0, 5.6 + rng() * 2.4, 'clearance');
        return;
      }

      // 1.6. 敵陣ゴールライン際での張り付き・コネコネ防止（折り返しパス優先、無ければシュート）
      if (!p.isGk && oppDistX < 9.0) {
        if (bestMate && (Math.abs(p.y - oppGoalY) > 5.5 || rng() < 0.85)) {
          const pd = dist2(p.x, p.y, bestMate.x, bestMate.y);
          const glSpd = clamp(10.0 + pd * 0.42, 10.5, 20.0);
          const glLoft = calcPassLoftZ(pd, glSpd, { hasObstacle: bestMateBlocked });
          kickBallTo(p, bestMate.x + bestMate.vx * 0.22, bestMate.y + bestMate.vy * 0.22, glSpd, glLoft, 'pass');
          stats[p.side].passes += 1;
          return;
        }
        const targetY = pickShotTargetY(0.42);
        const clSpd = 24.0 + rng() * 4.5;
        const clOnTgt = targetY >= GOAL_Y_MIN && targetY <= GOAL_Y_MAX;
        kickBallTo(p, oppGoalX, targetY, clSpd, calcShotLoftZ(distGoal, clSpd, 'close', clOnTgt, 0), 'shot', 'close');
        stats[p.side].shots += 1;
        events.push({ type: 'shot', side: p.side, shotKind: 'close', ...ball.lastShotMeta, minute, t: timeSec, actorId: p.id, actorName: p.name, x: p.x, y: p.y });
        return;
      }

      // GK はキャッチ直後に周囲を確認してから配球。カウンター局面・低弾道パント持ちは前線へ一気に速攻フィード！
      if (p.isGk) {
        if ((p.gkHoldTimer || 0) > 0 || (p.saveAnimTicks || 0) > 0) {
          p.vx *= 0.45;
          p.vy *= 0.45;
          p.act = (p.saveAnimTicks || 0) > 0 ? (p.saveAnimAct || 'idle') : 'idle';
          ball.x = p.x;
          ball.y = p.y;
          ball.z = 0.85;
          ball.vx = 0;
          ball.vy = 0;
          ball.vz = 0;
          return;
        }
        const hasLowPunt = (Number(p.skillMods && p.skillMods.gkDistributionBonus) || 0) > 0;
        const gkCounterActive = Boolean(counterState[p.side] && timeSec <= counterState[p.side].activeUntil);
        if (gkCounterActive && (tac.key === 'counter' || tac.key === 'parkthebus' || hasLowPunt || rng() < 0.45)) {
          // 前線へ飛び出すFW/WG/AMへピンポイント高速カウンターフィード（低弾道パントで一気にひっくり返す）
          const counterRunners = mates
            .filter(m => (isRoleFw(m.role) || isRoleWideAtk(m.role) || isRoleAm(m.role)) && ((m.x - p.x) * dir) > 24)
            .sort((a, b) => ((b.x - p.x) * dir) - ((a.x - p.x) * dir));
          const targetRunner = counterRunners[0] || null;
          if (targetRunner) {
            const leadX = clamp(targetRunner.x + dir * 10.5 + targetRunner.vx * 0.45, 16, PITCH_W - 16);
            const leadY = clamp(targetRunner.y + targetRunner.vy * 0.30, 8, PITCH_H - 8);
            const pdGk = dist2(p.x, p.y, leadX, leadY);
            const puntSpd = clamp((hasLowPunt ? 25.5 : 23.8) + pdGk * 0.06, 23.5, 29.0);
            const puntLoft = calcPassLoftZ(pdGk, puntSpd, { isThrough: true, forceAir: pdGk > 28 });
            kickBallTo(p, leadX, leadY, puntSpd, hasLowPunt ? Math.min(puntLoft, 6.4) : puntLoft, 'through', hasLowPunt ? 'low_punt' : 'long_kick');
            stats[p.side].passes += 1;
            stats[p.side].throughPasses += 1;
            return;
          }
        }
        if (nearestOppD < 7.5 || !bestMate || rng() < 0.34) {
          const clearX = isHome ? clamp(54 + rng() * 16, 52, 72) : clamp(PITCH_W - 54 - rng() * 16, 33, 53);
          const clearY = clamp(PITCH_H / 2 + (rng() - 0.5) * 28, 10, PITCH_H - 10);
          const puntSpd = (hasLowPunt ? 25.8 : 24.4) + rng() * 2.6;
          const puntLoft = hasLowPunt ? (6.4 + rng() * 1.1) : (8.0 + rng() * 1.4);
          stats[p.side].clearances += 1;
          kickBallTo(p, clearX, clearY, puntSpd, puntLoft, 'goal_kick_long', hasLowPunt ? 'low_punt' : 'long_kick');
          return;
        }
        const pd = dist2(p.x, p.y, bestMate.x, bestMate.y);
        const leadX = bestMate.x + bestMate.vx * 0.28;
        const leadY = bestMate.y + bestMate.vy * 0.28;
        const speed = clamp(10.0 + pd * 0.44, 11.5, 22.5);
        const loft = calcPassLoftZ(pd, speed, { hasObstacle: bestMateBlocked });
        // ゴロ配球時は足元(z=0)に落としてから蹴り出し、中距離浮き球・スローは手元高さから自然に発射
        if (loft <= 0.35) {
          ball.z = 0;
        }
        kickBallTo(p, leadX, leadY, speed, loft, 'pass');
        stats[p.side].passes += 1;
        return;
      }

      // 連続保持＆ワンタッチ/溜めのメリハリ制御：
      // ・one_touch枠は受けた瞬間に高確率でパンッとダイレクト捌き
      // ・settle/carry枠は minHoldTicks の間しっかり収めて1〜2歩運ぶ（超密着時のみ緊急パス許可）
      const holdSec = (p.holdTicks || 0) * DT;
      const isCleanBreakaway = p.breakawayTicks > 0 && frontOppD > 3.5;
      const passScaleStyle = isCleanBreakaway ? 0.16 : (p.cutInTicks > 0 ? 0.34 : 1.0);
      let passTendency = 0;
      if (isOneTouchWindow) {
        passTendency = clamp(0.56 * tac.passTendency * passScaleStyle, 0.25, 0.72);
      } else if (isSettling) {
        // 溜め期間中は1.7m以内の超密着プレッシャー時のみ逃げパスを許可
        passTendency = nearestOppD < 1.75 ? 0.18 : 0;
      } else {
        const holdRamp = holdSec >= 2.8 ? 0.17 : (holdSec >= 1.8 ? 0.105 : (holdSec >= 1.0 ? 0.062 : 0.025));
        const pressBoost = frontOppD < 4.2 ? 0.095 : (nearestOppD < 4.0 ? 0.058 : 0);
        passTendency = clamp((holdRamp + pressBoost) * tac.passTendency * passScaleStyle, 0.014, 0.38);
      }
      if (bestMate && passTendency > 0 && rng() < passTendency) {
        const pd = dist2(p.x, p.y, bestMate.x, bestMate.y);
        const leadX = bestMate.x + bestMate.vx * 0.28;
        const leadY = bestMate.y + bestMate.vy * 0.28;
        const speed = clamp(10.0 + pd * 0.46, 11.0, 22.8);
        const loft = calcPassLoftZ(pd, speed, { hasObstacle: bestMateBlocked });
        kickBallTo(p, leadX, leadY, speed, loft, 'pass');
        stats[p.side].passes += 1;
        // ペナルティエリア手前〜中盤で短いパスを出した際、ワンツー（壁パス）を積極的にトリガー
        if (oppDistX < 46 && oppDistX > 11 && pd < 18 && rng() < (0.42 * tac.oneTwo)) {
          oneTwoState = {
            passerId: p.id,
            receiverId: bestMate.id,
            side: p.side,
            expireT: timeSec + 2.4,
            targetX: clamp(p.x + dir * 9.5, 6, PITCH_W - 6),
            targetY: clamp(p.y + (oppGoalY - p.y) * 0.25, 8, PITCH_H - 8)
          };
        }
        return;
      }

      // 3. ドリブル（フェイント突破 / WG・SH・AMのカットイン切れ込み / サイドポケット縦突破 / 中央前進）
      const isWinger = p.role === 'LW' || p.role === 'RW' || p.role === 'LM' || p.role === 'RM' || p.role === 'WG' || p.role === 'SM' || p.role === 'AM';
      const isWidePlayer = isWinger || p.role === 'LB' || p.role === 'RB';
      const inWideLane = Math.abs(p.y - oppGoalY) > 10.5;
      const inCutInZone = isWinger && inWideLane && oppDistX >= 10 && oppDistX <= 38;
      const cutInBias = clamp((tac.key === 'wingplay' ? 0.45 : 0.64) + (Number(p.skillMods && p.skillMods.cutInBonus) || 0) * 1.8, 0.35, 0.85);

      // 相手DFが正面に迫ったとき、ドリブル能力＆フェイントスキルで1人剥がす
      if (!p.isGk && p.feintCooldown <= 0 && oppDistX < 36 && frontOppD < 4.0 && frontOppD > 1.2) {
        const driStat = (p.attrs && p.attrs.dribbling) || p.ovr;
        const feintSkill = Number(p.skillMods && p.skillMods.feintBonus) || 0;
        const feintProb = clamp(0.06 + (driStat - 65) * 0.0045 + (isWinger ? 0.04 : 0) + feintSkill, 0.04, 0.32);
        if (rng() < feintProb) {
          const hasDt = Array.isArray(p.traits) && p.traits.includes('ダブルタッチ');
          const hasSc = Array.isArray(p.traits) && p.traits.includes('シザース突破');
          const fAct = hasDt ? 'double_touch' : (hasSc ? 'scissors' : 'feint');
          p.actAnimName = fAct;
          p.skillAct = fAct;
          p.actAnimTicks = 4;
          p.tackleProtect = 0.7 + feintSkill * 1.5;
          p.feintCooldown = Math.max(2.2, 3.2 - feintSkill * 6);
          if (inWideLane) p.cutInTicks = Math.max(p.cutInTicks, 14);
          if (hasDt || hasSc) {
            events.push({
              type: 'feint',
              side: p.side,
              feintAct: fAct,
              skillTrait: hasDt ? 'ダブルタッチ' : 'シザース突破',
              minute,
              t: timeSec,
              actorId: p.id,
              actorName: p.name,
              x: p.x,
              y: p.y
            });
          }
          // 最寄りの正面DFをわずかに逆を突いて遅らせる
          let frontDef = null;
          let bestFd = 99;
          for (const o of opps) {
            const od = dist2(p.x, p.y, o.x, o.y);
            if ((o.x - p.x) * dir > -0.5 && od < bestFd) { bestFd = od; frontDef = o; }
          }
          if (frontDef) frontDef.kickCooldown = Math.max(frontDef.kickCooldown, 0.65);
        }
      }

      let dribTargetX, dribTargetY;
      if (p.cutInTicks > 0 || (inCutInZone && rng() < cutInBias)) {
        // ペナルティエリア角〜バイタル中央へ斜めに鋭く切れ込むカットインドリブル（ファーへ巻くシュート角度を作る）
        if (p.cutInTicks <= 0) p.cutInTicks = 14;
        dribTargetX = oppGoalX - dir * clamp(oppDistX - 5.2, 13.5, 22.0);
        const cutTargetY = p.y < oppGoalY ? (oppGoalY - 6.8) : (oppGoalY + 6.8);
        dribTargetY = clamp(p.y + (cutTargetY - p.y) * 0.74, 10, PITCH_H - 10);
      } else if (isWidePlayer && inWideLane && oppDistX > 10 && oppDistX < 52 && rng() < (0.62 * Math.min(1.3, tac.wingDrive))) {
        // タッチライン沿いの深いポケットへ持ち運ぶ
        dribTargetX = isHome ? clamp(p.x + 8.5, 2, PITCH_W - 7.5) : clamp(p.x - 8.5, 7.5, PITCH_W - 2);
        const sideRailY = p.y < oppGoalY ? 8.5 : (PITCH_H - 8.5);
        dribTargetY = clamp(p.y + (sideRailY - p.y) * 0.35 + (rng() - 0.5) * 2.5, 4.5, PITCH_H - 4.5);
      } else {
        dribTargetX = isHome ? clamp(p.x + 8, 2, PITCH_W - 2) : clamp(p.x - 8, 2, PITCH_W - 2);
        dribTargetY = clamp(p.y + (PITCH_H / 2 - p.y) * 0.16 + (rng() - 0.5) * 4, 4, PITCH_H - 4);
      }
      const isFeintAnim = p.actAnimTicks > 0 && (p.actAnimName === 'feint' || p.actAnimName === 'double_touch' || p.actAnimName === 'scissors');
      const isIntOrTrapAnim = p.actAnimTicks > 0 && (p.actAnimName === 'intercept_stretch' || p.actAnimName === 'trap');
      movePlayerToward(p, dribTargetX, dribTargetY, isFeintAnim ? 0.96 : (p.cutInTicks > 0 ? 0.90 : 0.84));
      if (isFeintAnim || isIntOrTrapAnim) {
        p.act = p.actAnimName;
      } else if (p.cutInTicks > 0 && !p.isGk) {
        p.act = 'cut_in';
      }
      const mvLen = Math.hypot(p.vx || 0, p.vy || 0);
      const leadDx = mvLen > 0.25 ? (p.vx / mvLen) : (isHome ? 1 : -1);
      const leadDy = mvLen > 0.25 ? (p.vy / mvLen) : 0;
      ball.x = clamp(p.x + leadDx * 0.52, 0.5, PITCH_W - 0.5);
      ball.y = clamp(p.y + leadDy * 0.52, 0.5, PITCH_H - 0.5);
      ball.z = 0;
      ball.vx = p.vx;
      ball.vy = p.vy;
    }

    function GOAL_H_SPAN() {
      return GOAL_Y_MAX - GOAL_Y_MIN;
    }

    let goalCelebrationTicks = 0;
    let pendingKickoffSide = null;
    let goalScorerId = null;
    let goalSpot = null;
    let outOfBoundsState = null; // { ticks, maxTicks, nextSetPiece }
    let setPieceState = null; // { type: 'corner'|'goal_kick'|'throw_in', side, takerId, x, y, ticks }

    for (let tick = 0; tick < totalTicks; tick++) {
      const timeSec = tick * DT;
      const minute = Math.min(totalMinutes, Math.floor(timeSec / 60) + 1);
      curTickTouchId = null;

      if (!halfSwitched && timeSec >= (totalMinutes * 60) / 2) {
        halfSwitched = true;
        goalCelebrationTicks = 0;
        pendingKickoffSide = null;
        goalScorerId = null;
        goalSpot = null;
        outOfBoundsState = null;
        setPieceState = null;
        const halfKicker = resetKickoff(allPlayers, ball, secondHalfKickSide);
        startKickoffWait(secondHalfKickSide, halfKicker, 1.0);
      }

      // キックオフ待機（整列して間を置いてから、必ず味方へ短いパスでリスタート）
      if (kickoffWaitState) {
        kickoffWaitState.ticks += 1;
        // ゴール後の再開キックオフは、蹴り出し直前（0.4秒前）に主審ホイッスルイベントを記録
        if (kickoffWaitState.reason === 'goal_restart' && kickoffWaitState.ticks === Math.max(1, kickoffWaitState.maxTicks - 2)) {
          events.push({ type: 'goal_kickoff', side: kickoffWaitState.side, minute, t: timeSec });
        }
        ball.x = PITCH_W / 2;
        ball.y = PITCH_H / 2;
        ball.z = 0;
        ball.vx = 0;
        ball.vy = 0;
        ball.vz = 0;
        ball.holderId = null;
        ball.inFlight = false;
        ball.isShot = false;
        for (const p of allPlayers) {
          p.vx = 0;
          p.vy = 0;
          p.act = 'idle';
        }
        if (kickoffWaitState.ticks >= kickoffWaitState.maxTicks) {
          const koSide = kickoffWaitState.side;
          const koKicker = kickoffWaitState.kickerId ? playerById.get(kickoffWaitState.kickerId) : null;
          kickoffWaitState = null;
          if (koKicker) {
            const mates = (koSide === 'home' ? homePlayers : awayPlayers).filter(m => !m.isGk && m.id !== koKicker.id);
            const deepMates = mates.filter(m => {
              const behind = koSide === 'home' ? m.x <= PITCH_W * 0.46 : m.x >= PITCH_W * 0.54;
              return behind && dist2(m.x, m.y, PITCH_W / 2, PITCH_H / 2) >= 6.0;
            });
            const backMates = deepMates.length > 0 ? deepMates : mates.filter(m => koSide === 'home' ? m.x <= PITCH_W * 0.48 : m.x >= PITCH_W * 0.52);
            const pool = backMates.length > 0 ? backMates : mates;
            pool.sort((a, b) => dist2(a.x, a.y, PITCH_W / 2, PITCH_H / 2) - dist2(b.x, b.y, PITCH_W / 2, PITCH_H / 2));
            const targetMate = pool[0];
            if (targetMate) {
              const passDist = dist2(targetMate.x, targetMate.y, ball.x, ball.y);
              const passSpeed = clamp(10.5 + passDist * 0.48, 12.0, 18.5);
              kickBallTo(koKicker, targetMate.x, targetMate.y, passSpeed, 0.05, 'pass', null);
            } else {
              ball.holderId = koKicker.id;
            }
          }
          if (recordFrames && (tick % cfg.recordFrameEvery === 0)) {
            frames.push({
              t: timeSec,
              min: minute,
              ball: [ball.x, ball.y, ball.z],
              holderId: ball.holderId,
              p: allPlayers.map(p => [p.x, p.y, p.act])
            });
          }
          continue;
        }
        if (recordFrames && (tick % cfg.recordFrameEvery === 0)) {
          frames.push({
            t: timeSec,
            min: minute,
            ball: [ball.x, ball.y, ball.z],
            holderId: null,
            p: allPlayers.map(p => [p.x, p.y, p.act])
          });
        }
        continue;
      }

      // ピッチ外転がり出し余韻フェーズ（ライン上で止めず看板手前まで外へ転がり出てからセットプレーへ移行）
      if (outOfBoundsState) {
        outOfBoundsState.ticks += 1;
        ball.x = clamp(ball.x + ball.vx * DT, -5.8, PITCH_W + 5.8);
        ball.y = clamp(ball.y + ball.vy * DT, -3.2, PITCH_H + 3.2);
        if (ball.z > 0 || ball.vz > 0) {
          const vStep = stepBallVerticalExact(ball.z, ball.vz, DT);
          ball.z = vStep.z;
          ball.vz = vStep.vz;
          if (vStep.bounces > 0) {
            const skid = Math.pow(0.84, vStep.bounces);
            ball.vx *= skid;
            ball.vy *= skid;
          } else {
            ball.vx *= 0.94;
            ball.vy *= 0.94;
          }
        } else {
          ball.vx *= 0.84;
          ball.vy *= 0.84;
        }
        ball.holderId = null;
        for (const p of allPlayers) {
          p.vx *= 0.65;
          p.vy *= 0.65;
          if (p.saveAnimTicks > 0) {
            p.saveAnimTicks -= 1;
            p.act = p.saveAnimAct || 'dive_r';
          } else {
            p.act = 'idle';
          }
        }
        if (recordFrames && (tick % cfg.recordFrameEvery === 0)) {
          frames.push({
            t: timeSec,
            min: minute,
            ball: makeBallFrameArr(true),
            holderId: null,
            p: makePlayersFrameArr()
          });
        }
        if (outOfBoundsState.ticks >= outOfBoundsState.maxTicks) {
          const nsp = outOfBoundsState.nextSetPiece;
          outOfBoundsState = null;
          if (nsp) {
            ball.x = nsp.x;
            ball.y = nsp.y;
            ball.z = 0;
            ball.vx = 0;
            ball.vy = 0;
            ball.vz = 0;
            ball.holderId = null;
            ball.lastTouchSide = nsp.side;
            ball.inFlight = false;
            ball.isShot = false;
            setPieceState = {
              type: nsp.type,
              side: nsp.side,
              takerId: nsp.takerId,
              x: nsp.x,
              y: nsp.y,
              ticks: 0
            };
          }
        }
        continue;
      }

      // セットプレー待機（キッカーの走り寄り＋助走の間(ため)＋コーナー/FK/PKの隊形整備）
      if (setPieceState) {
        setPieceState.ticks += 1;
        if (setPieceState.arrivedTicks == null) setPieceState.arrivedTicks = 0;
        ball.x = setPieceState.x;
        ball.y = setPieceState.y;
        ball.z = 0;
        ball.vx = 0;
        ball.vy = 0;
        ball.vz = 0;
        ball.holderId = null;
        const taker = setPieceState.takerId ? playerById.get(setPieceState.takerId) : null;
        const spSide = setPieceState.side;
        const spIsHome = spSide === 'home';
        const oppGx = spIsHome ? PITCH_W : 0;
        const dir = spIsHome ? 1 : -1;

        // 助走位置（ボールより後ろ・外側に下がって蹴り出し方向を向かせる）
        let runupX = setPieceState.x;
        let runupY = setPieceState.y;
        let ckUseLeftFoot = false;
        if (setPieceState.type === 'corner') {
          const takerFoot = (taker && taker.preferredFoot) || 'Right';
          const isTopCorner = setPieceState.y < PITCH_H / 2;
          // 右ゴール上(y<H/2)＆左ゴール下(y>H/2)はゴールが選手から左側 -> 右足インスイング(inswingIsLeft=false)
          // 右ゴール下(y>H/2)＆左ゴール上(y<H/2)はゴールが選手から右側 -> 左足インスイング(inswingIsLeft=true)
          const inswingIsLeft = spIsHome ? !isTopCorner : isTopCorner;
          ckUseLeftFoot = takerFoot === 'Left' ? true : (takerFoot === 'Both' ? inswingIsLeft : false);
          const isInswing = (ckUseLeftFoot === inswingIsLeft);
          // コーナーフラッグ (oppGx, 0 or PITCH_H) を確実に避ける実戦通りの助走位置
          // インスイング: ゴールライン外側から内向きに助走 / アウトスイング: タッチライン外側から助走
          if (isInswing) {
            runupX = clamp(oppGx + dir * 2.25, -3.2, PITCH_W + 3.2);
            runupY = clamp(isTopCorner ? 2.4 : (PITCH_H - 2.4), -3.0, PITCH_H + 3.0);
          } else {
            runupX = clamp(oppGx - dir * 2.45, -3.2, PITCH_W + 3.2);
            runupY = clamp(isTopCorner ? -2.05 : (PITCH_H + 2.05), -3.0, PITCH_H + 3.0);
          }
        } else if (setPieceState.type === 'free_kick' || setPieceState.type === 'penalty') {
          const angToGoal = Math.atan2(PITCH_H / 2 - setPieceState.y, oppGx - setPieceState.x);
          runupX = clamp(setPieceState.x - Math.cos(angToGoal) * 3.2, 2, PITCH_W - 2);
          runupY = clamp(setPieceState.y - Math.sin(angToGoal) * 3.2, 3, PITCH_H - 3);
        } else if (setPieceState.type === 'goal_kick') {
          // ゴールキック：GKが後ろへ下がって助走を取り、ラインが上がるのを待ってから大きく蹴り出す
          runupX = clamp(setPieceState.x - dir * 3.6, 1.2, PITCH_W - 1.2);
          runupY = clamp(setPieceState.y + (setPieceState.y < PITCH_H / 2 ? -1.4 : 1.4), 4, PITCH_H - 4);
        }

        const isSetPieceWithPause = (setPieceState.type === 'corner' || setPieceState.type === 'free_kick' || setPieceState.type === 'penalty' || setPieceState.type === 'goal_kick');
        const isThrowIn = setPieceState.type === 'throw_in';
        const isGoalKick = setPieceState.type === 'goal_kick';
        const requiredPauseTicks = setPieceState.type === 'penalty'
          ? 14
          : (setPieceState.type === 'goal_kick'
            ? 15
            : (setPieceState.type === 'free_kick'
              ? 12
              : (setPieceState.type === 'corner'
                ? 11
                : (isThrowIn ? 6 : 0))));

        // 壁を作る守備選手（直接FK用：開始時に1回だけ確定し、距離に応じて3〜4人で綺麗な壁を固定）
        let wallIds = null;
        if (setPieceState.type === 'free_kick') {
          if (!Array.isArray(setPieceState.wallIds) || setPieceState.wallIds.length === 0) {
            const fkGoalDist = dist2(setPieceState.x, setPieceState.y, oppGx, PITCH_H / 2);
            const wallCount = fkGoalDist <= 24.5 ? 4 : 3;
            const defField = (spIsHome ? awayPlayers : homePlayers)
              .filter(o => !o.isGk)
              .slice()
              .sort((a, b) => dist2(a.x, a.y, setPieceState.x, setPieceState.y) - dist2(b.x, b.y, setPieceState.x, setPieceState.y));
            setPieceState.wallIds = defField.slice(0, wallCount).map(o => o.id);
          }
          wallIds = setPieceState.wallIds;
        }

        for (const p of allPlayers) {
          if (taker && p.id === taker.id) {
            if (isSetPieceWithPause) {
              if (setPieceState.arrivedTicks === 0) {
                movePlayerToward(p, runupX, runupY, 1.38, setPieceState.type === 'corner');
              } else if (setPieceState.arrivedTicks < requiredPauseTicks - 3) {
                // ボールを見据えて構える間（ため）
                p.vx *= 0.35;
                p.vy *= 0.35;
                const lookAng = Math.atan2(setPieceState.y - p.y, setPieceState.x - p.x);
                p.faceX = Math.cos(lookAng);
                p.faceY = Math.sin(lookAng);
                p.act = 'idle';
              } else {
                // 助走してボールへ踏み込む
                movePlayerToward(p, setPieceState.x, setPieceState.y, 1.18, setPieceState.type === 'corner');
              }
            } else if (isThrowIn && setPieceState.arrivedTicks > 0) {
              // スローイン：タッチライン外側の定位置にピタッと立ち、両手で頭上にボールを保持
              p.x += (setPieceState.x - p.x) * 0.55;
              p.y += (setPieceState.y - p.y) * 0.55;
              p.vx *= 0.25;
              p.vy *= 0.25;
              p.faceX = 0;
              p.faceY = setPieceState.y < PITCH_H / 2 ? 1 : -1;
              p.act = 'throw_hold';
              ball.x = p.x;
              ball.y = p.y;
              ball.z = 1.82;
              ball.holderId = p.id;
            } else {
              movePlayerToward(p, setPieceState.x, setPieceState.y, 1.18, isThrowIn);
            }
          } else if (p.isGk) {
            const pIsHome = p.side === 'home';
            const isDefGk = p.side !== spSide;
            if (isDefGk && setPieceState.type === 'penalty') {
              const gx = pIsHome ? 1.4 : (PITCH_W - 1.4);
              movePlayerToward(p, gx, PITCH_H / 2, 0.95);
            } else if (isDefGk && setPieceState.type === 'free_kick') {
              const gx = pIsHome ? 2.2 : (PITCH_W - 2.2);
              const gy = clamp(PITCH_H / 2 + (setPieceState.y < PITCH_H / 2 ? 1.4 : -1.4), GOAL_Y_MIN + 0.8, GOAL_Y_MAX - 0.8);
              movePlayerToward(p, gx, gy, 0.9);
            } else {
              const gx = pIsHome ? 3.5 : (PITCH_W - 3.5);
              const gy = clamp(PITCH_H / 2 + (setPieceState.y - PITCH_H / 2) * 0.14, GOAL_Y_MIN + 0.8, GOAL_Y_MAX - 0.8);
              movePlayerToward(p, gx, gy, 0.85);
            }
          } else if (setPieceState.type === 'corner') {
            const isCkRunIn = setPieceState.arrivedTicks >= Math.max(2, requiredPauseTicks - 5);
            const ckNearSign = setPieceState.y < PITCH_H / 2 ? -1 : 1;
            if (p.side === spSide) {
              if (isRoleFw(p.role) || isRoleCb(p.role) || isRoleWideAtk(p.role) || isRoleAm(p.role)) {
                if (isCkRunIn) {
                  // キッカーの助走に連動してニア・中央・ファーポスト前へ一斉に飛び込むラン・イン
                  const lane = p.idx % 3; // 0:ニア, 1:中央, 2:ファー
                  const runX = oppGx - dir * (lane === 0 ? 5.8 : (lane === 1 ? 8.2 : 7.0));
                  const runY = clamp(PITCH_H / 2 + (lane === 0 ? ckNearSign * 4.2 : (lane === 1 ? ((p.idx % 2 === 0) ? -1.4 : 1.4) : -ckNearSign * 4.6)), 18, PITCH_H - 18);
                  movePlayerToward(p, runX, runY, 1.04);
                } else {
                  // 蹴る前はペナルティスポット〜エリア端で構えつつ小刻みに駆け引き（棒立ち解消）
                  const sway = Math.sin(timeSec * 2.8 + p.idx * 1.4) * 0.9;
                  const tx = oppGx - dir * (12.8 + (p.idx % 3) * 2.0);
                  const ty = clamp(PITCH_H / 2 + ((p.idx % 5) - 2) * 4.2 + sway, 16, PITCH_H - 16);
                  movePlayerToward(p, tx, ty, 0.86);
                }
              } else {
                const tx = oppGx - dir * (isRoleDm(p.role) ? 24 : 18.5);
                const ty = clamp(p.anchorY + Math.sin(timeSec * 1.8 + p.idx) * 0.7, 12, PITCH_H - 12);
                movePlayerToward(p, tx, ty, 0.82);
              }
            } else {
              const defDepth = isCkRunIn ? (5.6 + (p.idx % 4) * 1.9) : (8.0 + (p.idx % 4) * 2.2);
              const defSway = Math.sin(timeSec * 2.5 + p.idx * 1.7) * 0.6;
              const tx = oppGx - dir * defDepth;
              const ty = clamp(PITCH_H / 2 + ((p.idx % 5) - 2) * 3.8 + defSway, 16, PITCH_H - 16);
              movePlayerToward(p, tx, ty, isCkRunIn ? 0.96 : 0.86);
            }
          } else if (setPieceState.type === 'penalty') {
            // PK時：キッカーとGK以外の全選手はペナルティエリア外（18.5m以遠）へ整列
            const lineX = oppGx - dir * (18.5 + (p.idx % 3) * 1.4);
            const laneY = clamp(PITCH_H / 2 + ((p.idx % 7) - 3) * 5.2, 10, PITCH_H - 10);
            movePlayerToward(p, lineX, laneY, 0.95);
          } else if (setPieceState.type === 'free_kick') {
            // 攻撃側のラン・インはキッカーが踏み込む直前2ティックのみに抑え、事前のゴール前団子化を解消
            const isFkRunIn = setPieceState.arrivedTicks >= Math.max(2, requiredPauseTicks - 2);
            const wallIdx = wallIds ? wallIds.indexOf(p.id) : -1;
            const angToGoalFk = Math.atan2(PITCH_H / 2 - setPieceState.y, oppGx - setPieceState.x);
            if (wallIdx >= 0) {
              const wallN = wallIds.length;
              const perpX = -Math.sin(angToGoalFk);
              const perpY = Math.cos(angToGoalFk);
              const offset = (wallIdx - (wallN - 1) * 0.5) * 0.82;
              const wx = clamp(setPieceState.x + Math.cos(angToGoalFk) * 9.15 + perpX * offset, 4, PITCH_W - 4);
              const wy = clamp(setPieceState.y + Math.sin(angToGoalFk) * 9.15 + perpY * offset, 6, PITCH_H - 6);
              if (dist2(p.x, p.y, wx, wy) <= 0.45) {
                p.x = wx;
                p.y = wy;
                p.vx *= 0.2;
                p.vy *= 0.2;
                const faceKickerAng = Math.atan2(setPieceState.y - p.y, setPieceState.x - p.x);
                p.faceX = Math.cos(faceKickerAng);
                p.faceY = Math.sin(faceKickerAng);
                p.act = 'idle';
              } else {
                movePlayerToward(p, wx, wy, 1.05);
              }
            } else if (p.side === spSide) {
              // 攻撃側：DF/DMはカウンター警戒で中盤へ待機、前線4〜5人だけPA端ラインに並んで直前にこぼれ球へ飛び込む
              if (isRoleCb(p.role) || isRoleDm(p.role) || isRoleFb(p.role)) {
                const backDepth = isRoleCb(p.role) ? 44 : (isRoleDm(p.role) ? 35 : 31);
                const tx = oppGx - dir * backDepth;
                const ty = clamp(p.anchorY, 8, PITCH_H - 8);
                movePlayerToward(p, tx, ty, 0.82);
              } else {
                const fkDepth = isFkRunIn ? (11.2 + (p.idx % 3) * 1.9) : (16.4 + (p.idx % 3) * 1.4);
                const tx = oppGx - dir * fkDepth;
                const ty = clamp(PITCH_H / 2 + ((p.idx % 5) - 2) * 5.2, 11, PITCH_H - 11);
                movePlayerToward(p, tx, ty, isFkRunIn ? 0.96 : 0.80);
              }
            } else {
              // 守備側：FWはカウンター要員で少し前へ、残りの守備4〜5人のみPA内でマンマーク整列
              if (isRoleFw(p.role)) {
                const tx = oppGx - dir * 32;
                const ty = clamp(p.anchorY, 12, PITCH_H - 12);
                movePlayerToward(p, tx, ty, 0.82);
              } else {
                const defDepth = isFkRunIn ? (10.2 + (p.idx % 3) * 1.8) : (13.6 + (p.idx % 3) * 1.6);
                const tx = oppGx - dir * defDepth;
                const ty = clamp(PITCH_H / 2 + ((p.idx % 5) - 2) * 5.0, 11, PITCH_H - 11);
                movePlayerToward(p, tx, ty, isFkRunIn ? 0.92 : 0.84);
              }
            }
          } else if (setPieceState.type === 'goal_kick') {
            // ゴールキック時：FK/CK後のゴール前密集を解き、両チームともしっかりラインを押し上げて中盤へ展開する
            const ownGxGk = spIsHome ? 0 : PITCH_W;
            if (p.side === spSide) {
              let tx, ty;
              if (isRoleCb(p.role)) {
                tx = ownGxGk + dir * 24;
                ty = clamp(p.anchorY < PITCH_H / 2 ? 22 : (PITCH_H - 22), 12, PITCH_H - 12);
              } else if (isRoleFb(p.role)) {
                tx = ownGxGk + dir * 32;
                ty = clamp(p.anchorY < PITCH_H / 2 ? 9 : (PITCH_H - 9), 6, PITCH_H - 6);
              } else if (isRoleDm(p.role) || isRoleCm(p.role) || isRoleWideMid(p.role)) {
                tx = ownGxGk + dir * (isRoleDm(p.role) ? 43 : 51);
                ty = clamp(p.anchorY, 12, PITCH_H - 12);
              } else {
                // FW/WG/AMはハーフウェイを越えて中盤〜前線の競り合い位置へ押し上げる
                tx = ownGxGk + dir * (isRoleFw(p.role) ? 62 : 58);
                ty = clamp(p.anchorY, 10, PITCH_H - 10);
              }
              movePlayerToward(p, tx, ty, 1.05);
            } else {
              // 相手側もペナルティエリア前から中盤・自陣方向へラインを引き上げて密集を解消
              let tx, ty;
              if (isRoleAtk(p.role)) {
                tx = ownGxGk + dir * 30;
                ty = clamp(p.anchorY, 10, PITCH_H - 10);
              } else if (isRoleDm(p.role) || isRoleCm(p.role) || isRoleWideMid(p.role)) {
                tx = ownGxGk + dir * 52;
                ty = clamp(p.anchorY, 12, PITCH_H - 12);
              } else {
                tx = ownGxGk + dir * 68;
                ty = clamp(p.anchorY, 10, PITCH_H - 10);
              }
              movePlayerToward(p, tx, ty, 1.02);
            }
          } else {
            // スローイン時：相手は7m以上離れ、最寄りの味方2人が受けやすい位置へ寄る
            if (p.side !== spSide) {
              if (dist2(p.x, p.y, setPieceState.x, setPieceState.y) < 7.0) {
                const awayX = clamp(p.x + (p.x >= setPieceState.x ? 3.5 : -3.5), 3, PITCH_W - 3);
                const awayY = clamp(setPieceState.y < PITCH_H / 2 ? setPieceState.y + 7.5 : setPieceState.y - 7.5, 4, PITCH_H - 4);
                movePlayerToward(p, awayX, awayY, 0.85);
              } else {
                p.vx *= 0.6;
                p.vy *= 0.6;
                p.act = 'idle';
              }
            } else {
              const dT = dist2(p.x, p.y, setPieceState.x, setPieceState.y);
              if (dT < 22 && dT > 6.5) {
                const rx = clamp(setPieceState.x + (p.x >= setPieceState.x ? 5.5 : -5.5), 5, PITCH_W - 5);
                const ry = clamp(setPieceState.y < PITCH_H / 2 ? 7.5 : PITCH_H - 7.5, 5, PITCH_H - 5);
                movePlayerToward(p, rx, ry, 0.85);
              } else {
                p.vx *= 0.6;
                p.vy *= 0.6;
                p.act = 'idle';
              }
            }
          }
        }

        const checkX = isSetPieceWithPause && setPieceState.arrivedTicks === 0 ? runupX : setPieceState.x;
        const checkY = isSetPieceWithPause && setPieceState.arrivedTicks === 0 ? runupY : setPieceState.y;
        const takerDist = taker ? dist2(taker.x, taker.y, checkX, checkY) : 0;
        const takerBallDist = taker ? dist2(taker.x, taker.y, setPieceState.x, setPieceState.y) : 0;
        const arriveThresh = isThrowIn ? 0.55 : (setPieceState.type === 'corner' ? 1.15 : (isGoalKick ? 1.8 : 2.0));
        if ((isSetPieceWithPause || isThrowIn || isGoalKick) && (setPieceState.arrivedTicks > 0 || takerDist <= arriveThresh)) {
          setPieceState.arrivedTicks += 1;
        }
        const maxWaitTicks = isSetPieceWithPause ? 70 : (isGoalKick ? 45 : 34);
        const kickBallDistThresh = setPieceState.type === 'corner' ? 1.35 : 2.2;
        const readyToKick = isSetPieceWithPause
          ? (!taker || (setPieceState.arrivedTicks >= requiredPauseTicks && takerBallDist <= kickBallDistThresh) || setPieceState.ticks >= maxWaitTicks)
          : ((isThrowIn || isGoalKick)
            ? (!taker || setPieceState.arrivedTicks >= requiredPauseTicks || setPieceState.ticks >= maxWaitTicks)
            : (!taker || takerDist <= 1.8 || setPieceState.ticks >= maxWaitTicks));

        if (readyToKick) {
          if (taker) {
            if (setPieceState.type === 'corner') {
              // ノーバウンドでボックス内ニア/中央/ファーの頭へ届く放物線クロス
              const boxMates = (spIsHome ? homePlayers : awayPlayers).filter(m => m.id !== taker.id && !m.isGk && Math.abs(oppGx - m.x) < 16);
              const pickM = boxMates.length > 0 ? boxMates[Math.floor(rng() * boxMates.length)] : null;
              const targetX = pickM ? clamp(pickM.x + (rng() - 0.5) * 2.2, 5, PITCH_W - 5) : (oppGx - dir * (8.0 + rng() * 4.5));
              const targetY = pickM ? clamp(pickM.y + (rng() - 0.5) * 2.4, 22, PITCH_H - 22) : clamp(PITCH_H / 2 + (rng() - 0.5) * 10, 22, PITCH_H - 22);
              const pd = dist2(setPieceState.x, setPieceState.y, targetX, targetY);
              const ckSpeed = clamp(18.5 + pd * 0.22, 20.0, 25.5);
              const ckLoft = calcAirLoftZ(pd, ckSpeed, 1.85 + rng() * 0.45);
              // 利き足に一致する物理的カーブ回転（右足=左へ巻く(-)、左足=右へ巻く(+)）
              const footSpinSign = ckUseLeftFoot ? 1 : -1;
              const ckSpin = footSpinSign * (1.85 + rng() * 0.90);
              kickBallTo(taker, targetX, targetY, ckSpeed, ckLoft, 'corner', null, ckSpin);
              stats[spSide].passes += 1;
            } else if (setPieceState.type === 'penalty') {
              // PK: 左右いずれかのコースへ高速シュート
              const aimTop = rng() < 0.5;
              const targetY = aimTop ? (GOAL_Y_MIN + 0.55 + rng() * 1.4) : (GOAL_Y_MAX - 0.55 - rng() * 1.4);
              const pkFin = (taker.attrs && taker.attrs.finishing) || taker.ovr;
              const pkSpeed = 27.8 + (pkFin - 65) * 0.12 + (Number(taker.skillMods && taker.skillMods.pkSuccessBonus) || 0) * 8 + rng() * 3.5;
              const pkLoft = calcShotLoftZ(11.0, pkSpeed, 'pk', true, 0);
              kickBallTo(taker, oppGx, targetY, pkSpeed, pkLoft, 'shot', 'pk');
              stats[spSide].shots += 1;
              events.push({ type: 'shot', side: spSide, shotKind: 'pk', minute, t: timeSec, actorId: taker.id, actorName: taker.name, x: setPieceState.x, y: setPieceState.y });
            } else if (setPieceState.type === 'free_kick') {
              // 直接FK: 壁の上を越えてゴール枠内（z <= 2.44m）かポストすぐ横へ抜ける鋭いドライブ軌道
              const targetY = pickShotTargetY(0.58, true);
              const fkDist = dist2(setPieceState.x, setPieceState.y, oppGx, targetY);
              const fkStat = taker.attrs ? (taker.attrs.passing * 0.55 + taker.attrs.finishing * 0.45) : taker.ovr;
              const fkSpeed = 26.2 + (fkStat - 65) * 0.14 + (Number(taker.skillMods && taker.skillMods.freeKickBonus) || 0) * 10 + rng() * 4.0;
              const fkOnTgt = targetY >= GOAL_Y_MIN && targetY <= GOAL_Y_MAX;
              const fkLoft = calcShotLoftZ(fkDist, fkSpeed, 'fk', fkOnTgt, 0);
              const fkSpin = rng() < 0.62
                ? ((setPieceState.y < PITCH_H / 2 ? 1 : -1) * (spIsHome ? 1 : -1) * (1.85 + rng() * 1.0))
                : 0;
              kickBallTo(taker, oppGx, targetY, fkSpeed, fkLoft, 'shot', 'fk', fkSpin);
              stats[spSide].shots += 1;
              events.push({ type: 'shot', side: spSide, shotKind: 'fk', curved: Math.abs(fkSpin) >= 1.1, minute, t: timeSec, actorId: taker.id, actorName: taker.name, x: setPieceState.x, y: setPieceState.y });
            } else if (setPieceState.type === 'goal_kick') {
              // GKがラインを押し上げたハーフライン越えの中盤〜前線へ豪快なロングゴールキック（または完全に空いたCB/SBへ安全ビルドアップ）
              const mates = (spIsHome ? homePlayers : awayPlayers).filter(m => m.id !== taker.id && !m.isGk);
              const oppsGk = (spIsHome ? awayPlayers : homePlayers).filter(o => !o.isGk);
              const safeShortMates = mates.filter(m => {
                const dm = dist2(taker.x, taker.y, m.x, m.y);
                if (dm < 12 || dm > 26) return false;
                if (!oppsGk.every(o => dist2(m.x, m.y, o.x, o.y) > 8.5)) return false;
                return oppsGk.every(o => closestPointOnSegment2D(o.x, o.y, taker.x, taker.y, m.x, m.y).dist > 4.6);
              });
              const longKick = rng() < 0.82 || safeShortMates.length === 0;
              if (longKick) {
                // ハーフライン(52.5m)を越えて相手陣内(56〜72m / 33〜49m)へノーバウンドで届く高弾道キック
                const targetX = spIsHome ? clamp(57 + rng() * 15, 55, 73) : clamp(PITCH_W - 57 - rng() * 15, 32, 50);
                const targetY = clamp(PITCH_H / 2 + (rng() - 0.5) * 32, 9, PITCH_H - 9);
                const hasLowPuntGk = (Number(taker.skillMods && taker.skillMods.gkDistributionBonus) || 0) > 0;
                const pdGk = dist2(setPieceState.x, setPieceState.y, targetX, targetY);
                const gkSpeed = (hasLowPuntGk ? 26.2 : 24.8) + rng() * 2.8;
                const gkLoft = hasLowPuntGk
                  ? (6.8 + rng() * 1.1)
                  : (8.3 + rng() * 1.4);
                kickBallTo(taker, targetX, targetY, gkSpeed, gkLoft, 'goal_kick_long', hasLowPuntGk ? 'low_punt' : 'long_kick');
                stats[spSide].clearances += 1;
              } else {
                const tm = safeShortMates[Math.floor(rng() * safeShortMates.length)];
                const pd = dist2(taker.x, taker.y, tm.x, tm.y);
                kickBallTo(taker, tm.x, tm.y, clamp(12.5 + pd * 0.40, 14.0, 21.5), 0.25, 'pass');
                stats[spSide].passes += 1;
              }
            } else {
              const mates = (spIsHome ? homePlayers : awayPlayers).filter(m => m.id !== taker.id && !m.isGk);
              const opps = (spIsHome ? awayPlayers : homePlayers).filter(o => !o.isGk);
              const ownGoalX = spIsHome ? 0 : PITCH_W;
              const inOwnThird = Math.abs(taker.x - ownGoalX) < 30;
              let targetMate = null;
              let bestScore = -Infinity;
              for (const m of mates) {
                const d = dist2(taker.x, taker.y, m.x, m.y);
                if (d < 4.0 || d > 26.0) continue;
                let minOppD = 99;
                let blocked = 0;
                const vx = m.x - taker.x;
                const vy = m.y - taker.y;
                const lenSq = vx * vx + vy * vy || 1;
                for (const o of opps) {
                  const od = dist2(m.x, m.y, o.x, o.y);
                  if (od < minOppD) minOppD = od;
                  const proj = clamp(((o.x - taker.x) * vx + (o.y - taker.y) * vy) / lenSq, 0, 1);
                  if (proj > 0.06 && proj < 0.96) {
                    const cx = taker.x + vx * proj;
                    const cy = taker.y + vy * proj;
                    const ld = dist2(o.x, o.y, cx, cy);
                    if (ld < 3.6) blocked += (3.6 - ld) * 8.0;
                  }
                }
                // 自陣ゴールライン方向への危険なバックthrowを抑止し、前方・内側を優先
                const forwardGain = (m.x - taker.x) * dir;
                const backPenalty = forwardGain < -1.0
                  ? (inOwnThird ? 28.0 : 8.5) + Math.min(18.0, (-forwardGain) * (inOwnThird ? 1.5 : 0.45))
                  : 0;
                const sc = Math.min(minOppD, 12) * 2.2 - blocked - Math.abs(d - 9.5) * 0.45 - backPenalty + Math.min(6, Math.max(-2, forwardGain * 0.35));
                if (sc > bestScore) { bestScore = sc; targetMate = m; }
              }
              if (targetMate) {
                // 万一maxWaitTicks超過で未到着のまま発射する場合も手元からズレないよう最終位置揃え
                if (dist2(taker.x, taker.y, setPieceState.x, setPieceState.y) > 0.8) {
                  taker.x = setPieceState.x;
                  taker.y = setPieceState.y;
                }
                const pd = dist2(taker.x, taker.y, targetMate.x, targetMate.y);
                throwBallTo(taker, targetMate.x, targetMate.y, clamp(9.0 + pd * 0.28, 9.5, 14.5), 0.95 + Math.min(0.65, pd * 0.04));
                stats[spSide].passes += 1;
              } else {
                ball.holderId = taker.id;
                taker.tackleProtect = 0.6;
              }
            }
          }
          setPieceState = null;
        }
        if (recordFrames && (tick % cfg.recordFrameEvery === 0)) {
          const spFrame = {
            t: timeSec,
            min: minute,
            ball: makeBallFrameArr(!setPieceState),
            holderId: ball.holderId,
            p: makePlayersFrameArr()
          };
          if (curTickTouchId != null) spFrame.touchId = curTickTouchId;
          frames.push(spFrame);
        }
        continue;
      }

      // ゴール余韻・祝福フェーズ（ゴール枠内ネット衝突・重力落下・芝転がりを物理積分しつつ2.4秒間記録）
      if (goalCelebrationTicks > 0) {
        goalCelebrationTicks -= 1;
        if (goalSpot) {
          const isRightNet = Boolean(goalSpot.isRight);
          const netLineX = isRightNet ? PITCH_W : 0;
          const netBackX = isRightNet ? (PITCH_W + 2.15) : -2.15;
          const netMinY = GOAL_Y_MIN + 0.22;
          const netMaxY = GOAL_Y_MAX - 0.22;
          const netSubN = 4;
          const netSubDt = DT / netSubN;
          const netGrassDrag = Math.pow(0.76, 1 / netSubN);
          for (let sb = 0; sb < netSubN; sb++) {
            ball.x += ball.vx * netSubDt;
            ball.y += ball.vy * netSubDt;
            if (isRightNet) {
              if (ball.x > netBackX) {
                ball.x = netBackX;
                ball.vx = -Math.abs(ball.vx) * 0.24;
                ball.vy *= 0.45;
                ball.vz *= 0.45;
                ball.spin = 0;
              } else if (ball.x < netLineX + 0.18) {
                ball.x = netLineX + 0.18;
                ball.vx = Math.abs(ball.vx) * 0.18;
              }
            } else {
              if (ball.x < netBackX) {
                ball.x = netBackX;
                ball.vx = Math.abs(ball.vx) * 0.24;
                ball.vy *= 0.45;
                ball.vz *= 0.45;
                ball.spin = 0;
              } else if (ball.x > netLineX - 0.18) {
                ball.x = netLineX - 0.18;
                ball.vx = -Math.abs(ball.vx) * 0.18;
              }
            }
            if (ball.y < netMinY) {
              ball.y = netMinY;
              ball.vy = Math.abs(ball.vy) * 0.25;
              ball.vx *= 0.55;
            } else if (ball.y > netMaxY) {
              ball.y = netMaxY;
              ball.vy = -Math.abs(ball.vy) * 0.25;
              ball.vx *= 0.55;
            }
            if (ball.z > 0 || ball.vz > 0) {
              const vStep = stepBallVerticalExact(ball.z, ball.vz, netSubDt);
              ball.z = vStep.z;
              ball.vz = vStep.vz;
              if (ball.z > GOAL_H - 0.12) {
                ball.z = GOAL_H - 0.12;
                ball.vz = -Math.abs(ball.vz) * 0.25;
                ball.vx *= 0.55;
                ball.vy *= 0.55;
              }
              if (vStep.bounces > 0) {
                const skid = Math.pow(0.72, vStep.bounces);
                ball.vx *= skid;
                ball.vy *= skid;
              }
            } else {
              ball.vx *= netGrassDrag;
              ball.vy *= netGrassDrag;
              if (Math.hypot(ball.vx, ball.vy) < 0.18) {
                ball.vx = 0;
                ball.vy = 0;
              }
            }
          }
          ball.holderId = null;
          ball.inFlight = (ball.z > 0.01 || Math.hypot(ball.vx, ball.vy) > 0.18);
        }
        const scorer = goalScorerId ? playerById.get(goalScorerId) : null;
        const celebSide = scorer ? scorer.side : (pendingKickoffSide === 'home' ? 'away' : 'home');
        const celebTargetX = scorer ? clamp(scorer.x + (celebSide === 'home' ? -6 : 6), 8, PITCH_W - 8) : (PITCH_W / 2);
        const celebTargetY = scorer ? (scorer.y < PITCH_H / 2 ? 4 : PITCH_H - 4) : 6;
        for (const p of allPlayers) {
          if (scorer && p.id === scorer.id) {
            movePlayerToward(p, celebTargetX, celebTargetY, 0.72);
            p.act = 'celebrate';
          } else if (p.side === celebSide && !p.isGk && scorer && dist2(p.x, p.y, scorer.x, scorer.y) < 28) {
            movePlayerToward(p, scorer.x, scorer.y, 0.78);
            p.act = 'celebrate';
          } else {
            p.vx *= 0.4;
            p.vy *= 0.4;
            p.act = 'idle';
          }
        }
        if (recordFrames && (tick % cfg.recordFrameEvery === 0)) {
          frames.push({
            t: timeSec,
            min: minute,
            ball: makeBallFrameArr(true),
            holderId: null,
            p: makePlayersFrameArr()
          });
        }
        if (goalCelebrationTicks === 0 && pendingKickoffSide) {
          const postGoalKicker = resetKickoff(allPlayers, ball, pendingKickoffSide);
          startKickoffWait(pendingKickoffSide, postGoalKicker, 2.0, 'goal_restart');
          pendingKickoffSide = null;
          goalScorerId = null;
          goalSpot = null;
        }
        continue;
      }

      // クールダウン・アクションアニメ状態更新
      for (const p of allPlayers) {
        if (p.kickCooldown > 0) p.kickCooldown = Math.max(0, p.kickCooldown - DT);
        if (p.tackleProtect > 0) p.tackleProtect = Math.max(0, p.tackleProtect - DT);
        if (p.feintCooldown > 0) p.feintCooldown = Math.max(0, p.feintCooldown - DT);
        if (p.cutInCooldown > 0) p.cutInCooldown = Math.max(0, p.cutInCooldown - DT);
        if (p.gkHoldTimer > 0) p.gkHoldTimer = Math.max(0, p.gkHoldTimer - DT);
        if (p.saveAnimTicks > 0) p.saveAnimTicks -= 1;
        if (p.throwAnimTicks > 0) {
          p.throwAnimTicks -= 1;
          if (p.throwAnimTicks === 0 && p.actAnimTicks === 0) {
            p.faceX = null;
            p.faceY = null;
          }
        }
        if (p.actAnimTicks > 0) {
          p.actAnimTicks -= 1;
          if (p.actAnimTicks === 0) {
            p.actAnimName = null;
            if (p.throwAnimTicks === 0) {
              p.faceX = null;
              p.faceY = null;
            }
          }
        }
        if (p.cutInTicks > 0) p.cutInTicks -= 1;
        if (p.breakawayTicks > 0) p.breakawayTicks -= 1;
        if (p.oneTouchReadyTicks > 0) p.oneTouchReadyTicks -= 1;
      }

      const holder = ball.holderId ? playerById.get(ball.holderId) : null;
      for (const p of allPlayers) {
        if (holder && p.id === holder.id) {
          p.holdTicks = (p.holdTicks || 0) + 1;
          if (p.minHoldTicks > 0) p.minHoldTicks -= 1;
        } else {
          p.holdTicks = 0;
          p.minHoldTicks = 0;
        }
      }
      const possSide = holder ? holder.side : ball.lastTouchSide;
      if (possSide === 'home' || possSide === 'away') {
        stats[possSide].possTicks += 1;
        const oppOfPoss = possSide === 'home' ? 'away' : 'home';
        const oppGoalForPoss = possSide === 'home' ? PITCH_W : 0;
        if (Math.abs(ball.x - oppGoalForPoss) <= 26.0) {
          markOppDanger(oppOfPoss, timeSec);
        }
        if (possSide !== lastPossSide) {
          lastPossSide = possSide;
          const newTac = sideTactics[possSide] || TACTIC_PROFILES.possession;
          transitionUntil[possSide] = Math.max(transitionUntil[possSide] || -1, timeSec + (newTac.transitionSec || 5.2));
          if (!counterState[possSide] || timeSec > counterState[possSide].activeUntil) {
            triggerCounterAttack(possSide, timeSec, 'turnover', holder, ball.x, ball.y, minute);
          }
          oneTwoState = null;
        }
      }

      // 1. ボール保持者の行動決定
      const prevBallX = ball.x;
      const prevBallY = ball.y;
      const prevBallZ = ball.z;
      let prevBallVz = ball.vz || 0;
      let tickTouchId = null;
      let gkParriedThisTick = false;
      if (holder) {
        decideHolderAction(holder, minute, timeSec);
        prevBallVz = ball.vz || 0;
      }
      if (!ball.holderId) {
        // 2. 独立したボール物理の更新（4サブステップ=0.05秒精度で空気抵抗・芝摩擦・マグヌスカーブ・着地バウンドを滑らかに積分）
        const SUB_N = 4;
        const subDt = DT / SUB_N;
        const subGrassDrag = Math.pow(cfg.ballGrassFriction, 1 / SUB_N);
        const subAirDrag = Math.pow(cfg.ballAirDrag, 1 / SUB_N);
        const subSpinAir = Math.pow(0.96, 1 / SUB_N);
        const subSpinGrass = Math.pow(0.78, 1 / SUB_N);
        for (let sb = 0; sb < SUB_N; sb++) {
          if (Math.abs(ball.spin || 0) > 0.05) {
            const hSpd = Math.hypot(ball.vx, ball.vy);
            if (hSpd > 3.5) {
              const dTheta = ball.spin * MAGNUS_K * subDt;
              const cosD = Math.cos(dTheta);
              const sinD = Math.sin(dTheta);
              const nvx = ball.vx * cosD - ball.vy * sinD;
              const nvy = ball.vx * sinD + ball.vy * cosD;
              ball.vx = nvx;
              ball.vy = nvy;
            }
            ball.spin *= (ball.z > 0.05 ? subSpinAir : subSpinGrass);
            if (Math.abs(ball.spin) < 0.05) ball.spin = 0;
          }
          ball.x += ball.vx * subDt;
          ball.y += ball.vy * subDt;
          if (ball.z > 0 || ball.vz > 0) {
            const vStep = stepBallVerticalExact(ball.z, ball.vz, subDt);
            ball.z = vStep.z;
            ball.vz = vStep.vz;
            if (vStep.bounces > 0) {
              // 芝へ接地した瞬間の自然なスキッド減速（バウンド回数分だけ僅かに水平減衰）
              const skid = Math.pow(0.925, vStep.bounces);
              ball.vx *= skid;
              ball.vy *= skid;
            } else {
              ball.vx *= subAirDrag;
              ball.vy *= subAirDrag;
            }
          } else {
            ball.vx *= subGrassDrag;
            ball.vy *= subGrassDrag;
            if (Math.hypot(ball.vx, ball.vy) < 0.25) {
              ball.vx = 0;
              ball.vy = 0;
              ball.inFlight = false;
              break;
            }
          }
        }

        // 2.5. シュートが守備側GKのXラインを通過する瞬間に、GKの実際の位置で接触セーブ判定を行う
        if (ball.isShot && !ball.gkChecked && Math.abs(ball.vx) > 0.5) {
          const headingRight = ball.vx > 0;
          const defSide = headingRight ? 'away' : 'home';
          const atkSide = headingRight ? 'home' : 'away';
          const defGk = allPlayers.find(p => p.side === defSide && p.isGk);
          if (defGk) {
            const crossedGkX = headingRight
              ? (prevBallX < defGk.x && ball.x >= defGk.x)
              : (prevBallX > defGk.x && ball.x <= defGk.x);
            if (crossedGkX) {
              ball.gkChecked = true;
              const frac = clamp((defGk.x - prevBallX) / ((ball.x - prevBallX) || 1e-6), 0, 1);
              const hitX = defGk.x;
              const hitY = prevBallY + (ball.y - prevBallY) * frac;
              const hitZ = Math.max(0, prevBallZ + (ball.z - prevBallZ) * frac);
              const inSaveY = hitY >= GOAL_Y_MIN - 1.8 && hitY <= GOAL_Y_MAX + 1.8;
              const inSaveZ = hitZ <= GOAL_H + 0.65;
              const dyGk = Math.abs(defGk.y - hitY);
              const dxGk = Math.abs(defGk.x - (headingRight ? PITCH_W : 0));
              const shotSpeed = Math.hypot(ball.vx, ball.vy);
              const gkDefStat = (defGk.attrs && defGk.attrs.defending) || defGk.ovr;
              const gkSm = defGk.skillMods || {};
              const ovrBonus = (gkDefStat - 70) * 0.006 + (Number(gkSm.gkSaveBonus) || 0) * 0.55;
              const isPkShot = ball.lastShotKind === 'pk';
              const isFkShot = ball.lastShotKind === 'fk';
              const isHeaderShot = ball.lastShotKind === 'header';
              const isChipShot = ball.lastShotKind === 'chip';
              const isVolleyShot = ball.lastShotKind === 'volley';
              const isReboundShot = ball.lastShotKind === 'rebound';
              const isCutInShotKind = ball.lastShotKind === 'cutin' || ball.lastShotKind === 'finesse';
              const isLongShotKind = ball.lastShotKind === 'long';
              const isHighDangerShot = ball.lastShotKind === 'breakaway' || ball.lastShotKind === 'one_touch';
              const canReach = inSaveY && inSaveZ && dyGk <= 4.2 && dxGk <= 8.5 && !(isChipShot && hitZ > 2.28);
              let saveProb = 0;
              if (canReach) {
                if (isPkShot) {
                  saveProb = clamp(0.24 + ovrBonus * 0.6 + (Number(gkSm.pkSaveBonus) || 0) * 0.8, 0.16, 0.42);
                } else if (isFkShot) {
                  saveProb = clamp(0.79 - dyGk * 0.070 + ovrBonus, 0.38, 0.89);
                } else if (isReboundShot) {
                  saveProb = clamp(0.72 - dyGk * 0.078 + ovrBonus, 0.32, 0.84);
                } else if (isChipShot) {
                  saveProb = clamp(0.855 - dyGk * 0.068 + ovrBonus, 0.48, 0.92);
                } else if (isCutInShotKind) {
                  saveProb = clamp(0.845 - dyGk * 0.075 - (ball.lastShotCurved ? 0.025 : 0) + ovrBonus, 0.42, 0.90);
                } else if (isVolleyShot) {
                  saveProb = clamp(0.77 - dyGk * 0.076 + ovrBonus, 0.38, 0.88);
                } else if (isHeaderShot) {
                  saveProb = clamp(0.79 - dyGk * 0.072 + ovrBonus, 0.40, 0.89);
                } else if (isLongShotKind) {
                  saveProb = clamp(0.855 - dyGk * 0.074 - Math.max(0, shotSpeed - 28.5) * 0.012 + ovrBonus, 0.44, 0.91);
                } else if (isHighDangerShot) {
                  saveProb = clamp(0.84 - dyGk * 0.074 - Math.max(0, shotSpeed - 27.0) * 0.012 + ovrBonus + (Number(gkSm.oneOnOneSaveBonus) || 0) * 0.45, 0.42, 0.91);
                } else {
                  saveProb = clamp(0.87 - dyGk * 0.074 - Math.max(0, shotSpeed - 27.0) * 0.012 + ovrBonus, 0.45, 0.92);
                }
              }
              if (canReach && rng() < saveProb) {
                stats[atkSide].onTarget += 1;
                stats[defSide].saves += 1;
                const gkFacesRight = (defSide === 'home');
                const diveToGkRight = gkFacesRight ? (hitY >= defGk.y) : (hitY < defGk.y);
                const use1v1Spread = (ball.lastShotKind === 'breakaway' || (isHighDangerShot && (Number(gkSm.oneOnOneSaveBonus) || 0) > 0)) && dyGk < 1.85 && hitZ < 1.45;
                const diveAct = use1v1Spread
                  ? 'gk_1v1_spread'
                  : ((hitZ >= 0.85 && dyGk < 1.6) ? 'jump_save' : (diveToGkRight ? 'dive_r' : 'dive_l'));
                if (defGk.saveAnimTicks <= 0) {
                  defGk.saveAnimTicks = 5;
                  defGk.saveAnimAct = diveAct;
                }
                defGk.act = defGk.saveAnimAct || diveAct;
                // GKが実際にボールの通過点へ飛び込んで手で触る
                defGk.y = clamp(hitY, GOAL_Y_MIN - 1.2, GOAL_Y_MAX + 1.2);
                defGk._contactTick = tick;
                defGk.tackleProtect = 0.9;
                defGk.kickCooldown = 0.8;
                tickTouchId = defGk.id;

                // 接触点にボールを合わせてから、キャッチ / ピッチ内弾き / コーナー弾きへ分岐
                const outDirX = headingRight ? 1 : -1;
                const outDirY = hitY < PITCH_H / 2 ? -1 : 1;
                const parryRoll = rng();
                const isHardShot = dyGk > 1.35 || shotSpeed > 25.0 || hitZ > 1.1;

                if (isHardShot && parryRoll < 0.40) {
                  // コーナー方向へ鋭く弾き出す（GKの手元を起点にポスト外側へ物理飛行）
                  ball.x = hitX;
                  ball.y = defGk.y;
                  ball.z = clamp(hitZ, 0.45, 2.1);
                  ball.vx = outDirX * (5.0 + rng() * 2.2);
                  ball.vy = outDirY * (7.2 + rng() * 3.0);
                  ball.vz = 1.1 + rng() * 0.8;
                  ball.spin = 0;
                  ball.holderId = null;
                  ball.lastTouchSide = defSide;
                  ball.lastTouchId = defGk.id;
                  ball.inFlight = true;
                  ball.isShot = false;
                  ball.lastKind = 'parry';
                  gkParriedThisTick = true;
                  events.push({ type: 'save', side: defSide, saveKind: 'parry', isBigSave: true, minute, t: timeSec, actorId: defGk.id, actorName: defGk.name, x: hitX, y: defGk.y });
                } else if (isHardShot && parryRoll < 0.72) {
                  // ピッチ内斜め前方（ペナルティエリア端〜バイタル脇 8〜16m圏内）へ自然に弾き出す
                  ball.x = hitX - outDirX * 0.32;
                  ball.y = defGk.y;
                  ball.z = clamp(hitZ, 0.45, 1.9);
                  ball.vx = -outDirX * (5.6 + rng() * 3.2);
                  ball.vy = outDirY * (4.5 + rng() * 3.6);
                  ball.vz = 1.0 + rng() * 0.8;
                  ball.spin = 0;
                  ball.holderId = null;
                  ball.lastTouchSide = defSide;
                  ball.lastTouchId = defGk.id;
                  ball.inFlight = true;
                  ball.isShot = false;
                  ball.lastKind = 'parry';
                  gkParriedThisTick = true;
                  events.push({ type: 'save', side: defSide, saveKind: 'parry', isBigSave: true, minute, t: timeSec, actorId: defGk.id, actorName: defGk.name, x: hitX, y: defGk.y });
                } else {
                  // キャッチセーブ：通常は1.3秒保持、カウンター系戦術や低弾道パント持ちは素早く速攻へ移行
                  const defTacGk = sideTactics[defSide] || TACTIC_PROFILES.possession;
                  const gkFastCounter = defTacGk.key === 'counter' || defTacGk.key === 'parkthebus' || (Number(gkSm.gkDistributionBonus) || 0) > 0;
                  defGk.gkHoldTimer = gkFastCounter ? 0.72 : 1.25;
                  ball.x = defGk.x;
                  ball.y = defGk.y;
                  ball.z = diveAct === 'jump_save' ? 1.35 : 0.45;
                  ball.holderId = defGk.id;
                  ball.lastTouchSide = defSide;
                  ball.lastTouchId = defGk.id;
                  ball.vx = 0;
                  ball.vy = 0;
                  ball.vz = 0;
                  ball.inFlight = false;
                  ball.isShot = false;
                  ball.lastKind = 'catch';
                  const isBigCatch = Boolean(isHighDangerShot || dyGk > 1.55 || shotSpeed > 26.5);
                  const gkSaveTrait = use1v1Spread && Array.isArray(defGk.traits) && defGk.traits.includes('1対1の守護神')
                    ? '1対1の守護神'
                    : (Array.isArray(defGk.traits) && defGk.traits.includes('守護神の反射神経') && isBigCatch ? '守護神の反射神経' : null);
                  events.push({ type: 'save', side: defSide, saveKind: 'catch', isBigSave: isBigCatch, skillTrait: gkSaveTrait, tactic: defTacGk.key, minute, t: timeSec, actorId: defGk.id, actorName: defGk.name, x: defGk.x, y: defGk.y });
                  triggerCounterAttack(defSide, timeSec, 'save', defGk, defGk.x, defGk.y, minute);
                }
              }
            }
          }
        }
      }

      // 3. ゴール・アウトオブバウンズ判定（ゴールライン交差点を厳密補間して判定）
      if (ball.x <= 0 || ball.x >= PITCH_W) {
        const isRightGoal = ball.x >= PITCH_W;
        const goalLineX = isRightGoal ? PITCH_W : 0;
        const scoringSide = isRightGoal ? 'home' : 'away';
        const defendingSide = isRightGoal ? 'away' : 'home';
        const dxCross = ball.x - prevBallX;
        const crossFrac = Math.abs(dxCross) > 1e-5 ? clamp((goalLineX - prevBallX) / dxCross, 0, 1) : 1;
        const crossY = prevBallY + (ball.y - prevBallY) * crossFrac;
        const crossVStep = stepBallVerticalExact(prevBallZ, prevBallVz, crossFrac * DT);
        const crossZ = crossVStep.z;
        const inGoalY = crossY >= GOAL_Y_MIN && crossY <= GOAL_Y_MAX;
        const inGoalZ = crossZ <= GOAL_H;
        const isClearanceBall = ball.lastKind === 'clearance';

        // 3.1 ポスト／クロスバー直撃判定（シュートが枠の縁に当たってピッチ内へ跳ね返る）
        const hitPostEdge = ball.isShot && !isClearanceBall && crossZ <= GOAL_H + 0.24
          && (Math.abs(crossY - GOAL_Y_MIN) <= 0.34 || Math.abs(crossY - GOAL_Y_MAX) <= 0.34);
        const hitCrossbarEdge = ball.isShot && !isClearanceBall && inGoalY
          && crossZ > GOAL_H - 0.14 && crossZ <= GOAL_H + 0.32;
        if (hitPostEdge || hitCrossbarEdge) {
          const hitPart = hitCrossbarEdge && !hitPostEdge ? 'crossbar' : 'post';
          const reboundDirX = isRightGoal ? -1 : 1;
          const postSideY = crossY < PITCH_H / 2 ? -1 : 1;
          ball.x = goalLineX;
          ball.y = hitPart === 'post'
            ? (postSideY < 0 ? GOAL_Y_MIN : GOAL_Y_MAX)
            : clamp(crossY, GOAL_Y_MIN + 0.25, GOAL_Y_MAX - 0.25);
          ball.z = hitPart === 'crossbar' ? GOAL_H : clamp(crossZ, 0.35, GOAL_H - 0.12);
          ball.vx = reboundDirX * (9.0 + rng() * 5.5);
          ball.vy = postSideY * (3.5 + rng() * 5.0) * (rng() < 0.65 ? -1 : 1);
          ball.vz = hitPart === 'crossbar' ? (2.2 + rng() * 1.4) : (1.2 + rng() * 1.1);
          ball.spin = 0;
          ball.holderId = null;
          ball.inFlight = true;
          ball.isShot = false;
          ball.lastKind = 'post';
          ball.lastShotKind = null;
          stats[scoringSide].posts += 1;
          const shooterP = ball.lastShotActorId ? playerById.get(ball.lastShotActorId) : null;
          if (shooterP && !shooterP.isGk) {
            shooterP.act = 'miss_react';
            shooterP.actAnimName = 'miss_react';
            shooterP.actAnimTicks = 5;
          }
          events.push({
            type: 'post',
            side: scoringSide,
            hitPart,
            minute,
            t: timeSec,
            actorId: ball.lastShotActorId || ball.lastTouchId,
            x: ball.x,
            y: ball.y
          });
          if (recordFrames && (tick % cfg.recordFrameEvery === 0)) {
            frames.push({
              t: timeSec,
              min: minute,
              ball: makeBallFrameArr(true),
              holderId: null,
              p: makePlayersFrameArr()
            });
          }
          continue;
        }

        if (inGoalY && inGoalZ && !isClearanceBall) {
          const defGk = allPlayers.find(p => p.side === defendingSide && p.isGk);
          // GKが実際に届く範囲(dyGk <= 3.6m かつ ゴールライン付近)のみセーブ判定し、スルー後のワープ跳ね返りを防ぐ
          const dyGk = defGk ? Math.abs(defGk.y - crossY) : 99;
          const dxGk = defGk ? Math.abs(defGk.x - goalLineX) : 99;
          const shotSpeed = Math.hypot(ball.vx, ball.vy);
          const gkDefStat2 = defGk ? ((defGk.attrs && defGk.attrs.defending) || defGk.ovr) : 70;
          const gkSm2 = (defGk && defGk.skillMods) || {};
          const ovrBonus = defGk ? ((gkDefStat2 - 70) * 0.006 + (Number(gkSm2.gkSaveBonus) || 0) * 0.55) : 0;
          const isPkShot = ball.lastShotKind === 'pk';
          const isFkShot = ball.lastShotKind === 'fk';
          const isHeaderShot = ball.lastShotKind === 'header';
          const isChipShot = ball.lastShotKind === 'chip';
          const isVolleyShot = ball.lastShotKind === 'volley';
          const isReboundShot = ball.lastShotKind === 'rebound';
          const isHighDangerShot = ball.lastShotKind === 'breakaway' || ball.lastShotKind === 'one_touch';
          const canReach = Boolean(!ball.gkChecked && defGk && dyGk <= (isPkShot ? 4.2 : 3.35) && dxGk <= 5.4 && !(isChipShot && crossZ > 2.25));
          let saveProb = 0;
          if (canReach) {
            if (isPkShot) {
              saveProb = clamp(0.24 + ovrBonus * 0.6 + (Number(gkSm2.pkSaveBonus) || 0) * 0.8, 0.16, 0.42);
            } else if (isFkShot) {
              saveProb = clamp(0.81 - dyGk * 0.062 + ovrBonus, 0.42, 0.90);
            } else if (isReboundShot) {
              saveProb = clamp(0.74 - dyGk * 0.068 + ovrBonus, 0.36, 0.85);
            } else if (isChipShot) {
              saveProb = clamp(0.81 - dyGk * 0.065 + ovrBonus, 0.45, 0.90);
            } else if (isVolleyShot) {
              saveProb = clamp(0.84 - dyGk * 0.065 + ovrBonus, 0.46, 0.91);
            } else if (isHeaderShot) {
              saveProb = clamp(0.86 - dyGk * 0.062 + ovrBonus, 0.50, 0.93);
            } else if (isHighDangerShot) {
              saveProb = clamp(0.89 - dyGk * 0.064 - Math.max(0, shotSpeed - 25) * 0.010 + ovrBonus, 0.50, 0.94);
            } else {
              saveProb = clamp(0.93 - dyGk * 0.060 - Math.max(0, shotSpeed - 25) * 0.010 + ovrBonus, 0.56, 0.96);
            }
          }
          if (canReach && rng() < saveProb) {
            // GKセーブ（横っ飛びダイブ / ジャンプセーブを付与し、際どいコースはポスト外へ弾き出す）
            stats[scoringSide].onTarget += 1;
            stats[defendingSide].saves += 1;
            const gkFacesRight2 = (defendingSide === 'home');
            const diveToGkRight2 = gkFacesRight2 ? (crossY >= defGk.y) : (crossY < defGk.y);
            const use1v1Spread2 = (ball.lastShotKind === 'breakaway' || (isHighDangerShot && (Number(gkSm2.oneOnOneSaveBonus) || 0) > 0)) && dyGk < 1.85 && crossZ < 1.45;
            const diveAct = use1v1Spread2
              ? 'gk_1v1_spread'
              : ((crossZ >= 0.85 && dyGk < 1.6) ? 'jump_save' : (diveToGkRight2 ? 'dive_r' : 'dive_l'));
            if (defGk.saveAnimTicks <= 0) {
              defGk.saveAnimTicks = 5;
              defGk.saveAnimAct = diveAct;
            }
            defGk.act = defGk.saveAnimAct || diveAct;
            defGk.y = clamp(defGk.y + (crossY - defGk.y) * 0.78, GOAL_Y_MIN + 0.25, GOAL_Y_MAX - 0.25);

            const parryToCorner = (dyGk > 1.55 || shotSpeed > 27.0) && rng() < 0.36;
            if (parryToCorner) {
              const cornerSide = scoringSide;
              const cornerX = isRightGoal ? PITCH_W - 1.2 : 1.2;
              const cornerY = crossY < PITCH_H / 2 ? 1.5 : PITCH_H - 1.5;
              const takers = allPlayers.filter(p => p.side === cornerSide && !p.isGk);
              let bestTaker = takers[0] || null;
              let bestD = Infinity;
              for (const p of takers) {
                const d = dist2(p.x, p.y, cornerX, cornerY);
                if (d < bestD) { bestD = d; bestTaker = p; }
              }
              const outDirX = isRightGoal ? 1 : -1;
              const outDirY = crossY < PITCH_H / 2 ? -1 : 1;
              // ゴールライン手前のGK手元を起点にポスト外側へ自然に弾き出す（瞬間ワープさせない）
              ball.x = isRightGoal ? PITCH_W - 0.35 : 0.35;
              ball.y = clamp(crossY + outDirY * 0.55, GOAL_Y_MIN - 1.2, GOAL_Y_MAX + 1.2);
              ball.z = clamp(crossZ, 0.35, GOAL_H - 0.15);
              ball.vx = outDirX * 5.2;
              ball.vy = outDirY * 9.5;
              ball.vz = 1.6;
              ball.spin = 0;
              ball.holderId = null;
              ball.lastTouchSide = defendingSide;
              ball.inFlight = true;
              ball.isShot = false;
              events.push({ type: 'save', side: defendingSide, saveKind: 'parry', isBigSave: true, minute, t: timeSec, actorId: defGk.id, actorName: defGk.name, x: defGk.x, y: defGk.y });
              stats[cornerSide].corners += 1;
              events.push({ type: 'corner', side: cornerSide, minute, t: timeSec + 0.6, actorId: bestTaker ? bestTaker.id : null, x: cornerX, y: cornerY });
              outOfBoundsState = {
                ticks: 0,
                maxTicks: 4,
                nextSetPiece: {
                  type: 'corner',
                  side: cornerSide,
                  takerId: bestTaker ? bestTaker.id : null,
                  x: cornerX,
                  y: cornerY
                }
              };
              if (recordFrames && (tick % cfg.recordFrameEvery === 0)) {
                frames.push({
                  t: timeSec,
                  min: minute,
                  ball: makeBallFrameArr(true),
                  holderId: null,
                  p: makePlayersFrameArr()
                });
              }
              continue;
            }
            const defTacGk2 = sideTactics[defendingSide] || TACTIC_PROFILES.possession;
            const gkFastCounter2 = defTacGk2.key === 'counter' || defTacGk2.key === 'parkthebus' || (Number(gkSm2.gkDistributionBonus) || 0) > 0;
            defGk.tackleProtect = 1.0;
            defGk.kickCooldown = 0.8;
            defGk.gkHoldTimer = gkFastCounter2 ? 0.72 : 1.25;
            ball.x = defGk.x;
            ball.y = defGk.y;
            ball.z = diveAct === 'jump_save' ? 1.4 : 0.45;
            ball.holderId = defGk.id;
            ball.lastTouchSide = defendingSide;
            ball.vx = 0;
            ball.vy = 0;
            ball.vz = 0;
            ball.inFlight = false;
            ball.isShot = false;
            const isBigGoalLineSave = Boolean(dyGk > 1.40 || shotSpeed > 25.5);
            const gkSaveTrait2 = use1v1Spread2 && Array.isArray(defGk.traits) && defGk.traits.includes('1対1の守護神')
              ? '1対1の守護神'
              : (Array.isArray(defGk.traits) && defGk.traits.includes('守護神の反射神経') && isBigGoalLineSave ? '守護神の反射神経' : null);
            events.push({ type: 'save', side: defendingSide, saveKind: 'catch', isBigSave: isBigGoalLineSave, skillTrait: gkSaveTrait2, tactic: defTacGk2.key, minute, t: timeSec, actorId: defGk.id, actorName: defGk.name, x: defGk.x, y: defGk.y });
            triggerCounterAttack(defendingSide, timeSec, 'save', defGk, defGk.x, defGk.y, minute);
          } else {
            // GOAL（ゴールライン交点から勢いを残してネットへ突入させ、goalCelebrationTicks でネット反発・落下を継続）
            stats[scoringSide].goals += 1;
            stats[scoringSide].onTarget += 1;
            const goalMeta = ball.lastShotMeta || {};
            if (goalMeta.isCounter) stats[scoringSide].counterGoals += 1;
            const goalYClamped = clamp(crossY, GOAL_Y_MIN + 0.25, GOAL_Y_MAX - 0.25);
            const goalZClamped = clamp(crossZ, 0.05, GOAL_H - 0.10);
            events.push({
              type: 'goal',
              side: scoringSide,
              shotKind: ball.lastShotKind || 'open',
              curved: Boolean(ball.lastShotCurved),
              ...goalMeta,
              minute,
              t: timeSec,
              actorId: ball.lastShotActorId || ball.lastTouchId,
              x: goalLineX,
              y: goalYClamped
            });
            counterState.home = null;
            counterState.away = null;
            goalCelebrationTicks = Math.max(1, Math.round(2.4 / DT));
            pendingKickoffSide = defendingSide;
            goalScorerId = ball.lastTouchId;
            goalSpot = {
              isRight: isRightGoal,
              x: isRightGoal ? PITCH_W + 1.4 : -1.4,
              y: goalYClamped
            };
            const remNetDt = Math.max(0.02, (1 - crossFrac) * DT);
            const netBackX0 = isRightGoal ? (PITCH_W + 2.15) : -2.15;
            let gx0 = goalLineX + ball.vx * remNetDt;
            let gy0 = goalYClamped + ball.vy * remNetDt;
            let gvx0 = ball.vx;
            let gvy0 = ball.vy;
            let gvz0 = crossVStep.vz;
            let gz0 = stepBallVerticalExact(goalZClamped, gvz0, remNetDt).z;
            if (isRightGoal && gx0 > netBackX0) {
              gx0 = netBackX0;
              gvx0 = -Math.abs(gvx0) * 0.26;
              gvy0 *= 0.45;
              gvz0 *= 0.45;
            } else if (!isRightGoal && gx0 < netBackX0) {
              gx0 = netBackX0;
              gvx0 = Math.abs(gvx0) * 0.26;
              gvy0 *= 0.45;
              gvz0 *= 0.45;
            } else if (isRightGoal) {
              gx0 = Math.max(PITCH_W + 0.28, gx0);
            } else {
              gx0 = Math.min(-0.28, gx0);
            }
            ball.x = gx0;
            ball.y = clamp(gy0, GOAL_Y_MIN + 0.22, GOAL_Y_MAX - 0.22);
            ball.z = clamp(gz0, 0, GOAL_H - 0.12);
            ball.vx = gvx0;
            ball.vy = gvy0;
            ball.vz = gvz0;
            ball.spin = 0;
            ball.holderId = null;
            ball.inFlight = true;
            ball.isShot = false;
            if (recordFrames && (tick % cfg.recordFrameEvery === 0)) {
              frames.push({
                t: timeSec,
                min: minute,
                ball: makeBallFrameArr(true),
                holderId: null,
                p: makePlayersFrameArr()
              });
            }
            continue;
          }
        } else {
          // ゴールライン割れ（旧3D幅ハックによる強制ワープを廃止し、物理交点基準の自然な軌道のままライン外へ出す）
          const isCorner = ball.lastTouchSide === defendingSide;
          const outDirX = isRightGoal ? 1 : -1;
          if (ball.isShot && !isClearanceBall) {
            // 枠外シュート結果イベント（実況・ハイライト決着延長用）＋悔しがりリアクション
            const shooterMiss = ball.lastShotActorId ? playerById.get(ball.lastShotActorId) : null;
            const isOverBarMiss = Boolean(!inGoalZ && inGoalY);
            events.push({
              type: 'shot_miss',
              side: scoringSide,
              overBar: isOverBarMiss,
              shotKind: ball.lastShotKind || 'box',
              minute,
              t: timeSec,
              actorId: ball.lastShotActorId || (shooterMiss ? shooterMiss.id : null),
              actorName: shooterMiss ? shooterMiss.name : '',
              x: goalLineX,
              y: crossY
            });
            if (shooterMiss && !shooterMiss.isGk && Math.abs(goalLineX - shooterMiss.x) < 22) {
              shooterMiss.act = 'miss_react';
              shooterMiss.actAnimName = 'miss_react';
              shooterMiss.actAnimTicks = 4;
            }
          }
          if (Math.abs(ball.vx) < 4.5) ball.vx = outDirX * 5.2;
          ball.x = clamp(ball.x + outDirX * 0.6, -5.8, PITCH_W + 5.8);
          ball.holderId = null;
          ball.inFlight = false;
          ball.isShot = false;
          if (isCorner) {
            const cornerSide = scoringSide;
            const cornerX = isRightGoal ? PITCH_W - 1.2 : 1.2;
            const cornerY = ball.y < PITCH_H / 2 ? 1.5 : PITCH_H - 1.5;
            const takers = allPlayers.filter(p => p.side === cornerSide && !p.isGk);
            let bestTaker = takers[0] || null;
            let bestD = Infinity;
            for (const p of takers) {
              const d = dist2(p.x, p.y, cornerX, cornerY);
              if (d < bestD) { bestD = d; bestTaker = p; }
            }
            outOfBoundsState = {
              ticks: 0,
              maxTicks: 5,
              nextSetPiece: {
                type: 'corner',
                side: cornerSide,
                takerId: bestTaker ? bestTaker.id : null,
                x: cornerX,
                y: cornerY
              }
            };
            stats[cornerSide].corners += 1;
            events.push({ type: 'corner', side: cornerSide, minute, t: timeSec, actorId: bestTaker ? bestTaker.id : null, x: cornerX, y: cornerY });
          } else {
            const gk = allPlayers.find(p => p.side === defendingSide && p.isGk);
            const gkSpotX = defendingSide === 'home' ? 5.5 : (PITCH_W - 5.5);
            const gkSpotY = PITCH_H / 2;
            outOfBoundsState = {
              ticks: 0,
              maxTicks: 5,
              nextSetPiece: {
                type: 'goal_kick',
                side: defendingSide,
                takerId: gk ? gk.id : null,
                x: gkSpotX,
                y: gkSpotY
              }
            };
            events.push({ type: 'goal_kick', side: defendingSide, minute, t: timeSec, actorId: gk ? gk.id : null, x: gkSpotX, y: gkSpotY });
          }
          if (recordFrames && (tick % cfg.recordFrameEvery === 0)) {
            frames.push({
              t: timeSec,
              min: minute,
              ball: makeBallFrameArr(true),
              holderId: null,
              p: makePlayersFrameArr()
            });
          }
          continue;
        }
      }
      const enteringFromThrow = ball.lastKind === 'throw_in' && ball.inFlight && (
        (ball.y <= 0 && ball.vy > 0) || (ball.y >= PITCH_H && ball.vy < 0)
      );
      if (!enteringFromThrow && (ball.y <= 0 || ball.y >= PITCH_H)) {
        // タッチライン割れ -> ピッチ外へしっかり転がり出てからライン際でスローインへ
        const throwSide = ball.lastTouchSide === 'home' ? 'away' : 'home';
        const tx = clamp(ball.x, 3, PITCH_W - 3);
        const isTopOut = ball.y <= 0;
        // タッチラインの外側から投げ入れるため外側へ配置
        const ty = isTopOut ? -1.05 : PITCH_H + 1.05;
        const outDirY = isTopOut ? -1 : 1;
        if (Math.abs(ball.vy) < 5.5) ball.vy = outDirY * 6.0;
        ball.y = clamp(ball.y + outDirY * 1.4, -3.2, PITCH_H + 3.2);
        ball.holderId = null;
        ball.inFlight = false;
        ball.isShot = false;
        const throwers = allPlayers.filter(p => p.side === throwSide && !p.isGk);
        let bestThrower = throwers[0] || null;
        let bestD = Infinity;
        for (const p of throwers) {
          const d = dist2(p.x, p.y, tx, ty);
          if (d < bestD) { bestD = d; bestThrower = p; }
        }
        outOfBoundsState = {
          ticks: 0,
          maxTicks: 4,
          nextSetPiece: {
            type: 'throw_in',
            side: throwSide,
            takerId: bestThrower ? bestThrower.id : null,
            x: tx,
            y: ty
          }
        };
        events.push({ type: 'throw_in', side: throwSide, minute, t: timeSec, actorId: bestThrower ? bestThrower.id : null, x: tx, y: ty });
        if (recordFrames && (tick % cfg.recordFrameEvery === 0)) {
          frames.push({
            t: timeSec,
            min: minute,
            ball: makeBallFrameArr(true),
            holderId: null,
            p: makePlayersFrameArr()
          });
        }
        continue;
      }

      // 4. 全22選手の移動AI（役割ベース：1st DFプレス / 2nd DFカバー / サポート / アンカー連動スライド）
      const ballXRatio = (ball.x - PITCH_W / 2) / (PITCH_W / 2); // -1..+1
      for (const side of ['home', 'away']) {
        const isHome = side === 'home';
        const team = isHome ? homePlayers : awayPlayers;
        const isAtk = possSide === side;

        const isCrossFlightNow = !holder && !ball.isShot && (ball.lastKind === 'cross' || ball.lastKind === 'corner');
        const isLooseReboundNow = !holder && !ball.isShot && (ball.lastKind === 'parry' || ball.lastKind === 'post' || ball.lastKind === 'block');
        const isPassFlightNow = !holder && !ball.isShot && ball.inFlight && (ball.lastKind === 'pass' || ball.lastKind === 'through' || ball.lastKind === 'cutback');
        const leadSecChase = isCrossFlightNow ? 0.32 : (isLooseReboundNow ? 0.28 : 0);
        const chaseX = leadSecChase > 0 ? clamp(ball.x + ball.vx * leadSecChase, 3, PITCH_W - 3) : ball.x;
        const chaseY = leadSecChase > 0 ? clamp(ball.y + ball.vy * leadSecChase, 3, PITCH_H - 3) : ball.y;
        const sideOwnGx = isHome ? 0 : PITCH_W;
        const goalSideSign = isHome ? -1 : 1; // +方向が自陣ゴール側
        const scoreDefChase = (p) => {
          const d = dist2(p.x, p.y, chaseX, chaseY);
          if (!isAtk && holder && holder.side !== side) {
            // 既にドリブラーより背後へ置き去りにされたDFはペナルティを付け、ゴール側正面のDFが優先的に詰める
            const goalSideAdv = (p.x - holder.x) * goalSideSign;
            return d + (goalSideAdv < -1.0 ? 4.8 : (goalSideAdv < 0.8 ? 1.2 : 0));
          }
          return d;
        };
        const fieldSorted = team
          .filter(p => !p.isGk)
          .slice()
          .sort((a, b) => scoreDefChase(a) - scoreDefChase(b));
        const nearest1 = fieldSorted[0] || null;
        const nearest2 = fieldSorted[1] || null;
        const nearest3 = fieldSorted[2] || null;

        for (const p of team) {
          if (holder && p.id === holder.id) continue;
          if (p.saveAnimTicks > 0) {
            p.vx *= 0.5;
            p.vy *= 0.5;
            p.act = p.saveAnimAct || 'dive_r';
            continue;
          }
          if (p.throwAnimTicks > 0) {
            p.vx *= 0.5;
            p.vy *= 0.5;
            p.act = 'throw';
            continue;
          }
          const canBreakForRebound = isLooseReboundNow && nearest1 && p.id === nearest1.id
            && p.actAnimName !== 'slide_tackle' && p.actAnimName !== 'block_lunge' && p.actAnimName !== 'miss_react';
          if (p.actAnimTicks > 0 && p.actAnimName && !canBreakForRebound) {
            if (p.actAnimName === 'slide_tackle' || p.actAnimName === 'block_lunge') {
              p.vx *= 0.78;
              p.vy *= 0.78;
              p.x = clamp(p.x + p.vx * DT, 1.5, PITCH_W - 1.5);
              p.y = clamp(p.y + p.vy * DT, 1.5, PITCH_H - 1.5);
            } else if (p.actAnimName === 'miss_react') {
              p.vx *= 0.45;
              p.vy *= 0.45;
            } else {
              p.vx *= 0.62;
              p.vy *= 0.62;
            }
            p.act = p.actAnimName;
            continue;
          }
          if (p.isGk) {
            const ownGx = isHome ? 0 : PITCH_W;
            const ballDistOwnGoal = dist2(ball.x, ball.y, ownGx, PITCH_H / 2);
            const isLooseInBox = !holder && ballDistOwnGoal < 22;
            if (isLooseInBox) {
              movePlayerToward(p, ball.x, ball.y, 0.98);
            } else {
              const gx = isHome ? 3.5 : (PITCH_W - 3.5);
              const gy = clamp(PITCH_H / 2 + (ball.y - PITCH_H / 2) * 0.16, GOAL_Y_MIN + 0.8, GOAL_Y_MAX - 0.8);
              movePlayerToward(p, gx, gy, 0.85);
            }
            continue;
          }

          const ownGx = isHome ? 0 : PITCH_W;
          const oppGx = isHome ? PITCH_W : 0;
          const dir = isHome ? 1 : -1;
          const sideTac = sideTactics[side] || TACTIC_PROFILES.possession;
          const ballDistFromOwn = Math.abs(ball.x - ownGx);
          const inOwnFinalThird = ballDistFromOwn < (sideTac.allDropBlock ? 48 : (sideTac.key === 'counter' ? 40 : 34));
          const inOppFinalThird = Math.abs(ball.x - oppGx) < 34;

          const isOneTwoRunner = isAtk && oneTwoState && oneTwoState.side === side && oneTwoState.passerId === p.id && timeSec <= oneTwoState.expireT;
          const inSideTransition = isAtk && timeSec <= (transitionUntil[side] || -1);
          const inCounterSprint = isAtk && Boolean(counterState[side] && timeSec <= counterState[side].activeUntil);
          const isGegen3rdPress = !isAtk && sideTac.pressTriggerCount >= 3 && nearest3 && p.id === nearest3.id && !inOwnFinalThird && dist2(p.x, p.y, chaseX, chaseY) < 20.0;

          if (isOneTwoRunner) {
            // ワンツー壁パス直後の前線抜け出しスプリント
            movePlayerToward(p, oneTwoState.targetX, oneTwoState.targetY, 1.04);
          } else if (isLooseReboundNow && nearest1 && p.id === nearest1.id) {
            // ビッグセーブ・ポスト・ブロック直後のセカンドボール：最寄り1番手（攻守問わず）が落下予測点へ全力で詰める
            movePlayerToward(p, chaseX, chaseY, 1.09);
          } else if (isLooseReboundNow && nearest2 && p.id === nearest2.id && dist2(p.x, p.y, chaseX, chaseY) < 22) {
            // セカンドボール2番手も即座にゴール側・こぼれカバーへ連動スプリント（棒立ち解消）
            const covX = clamp(chaseX + (isAtk ? (oppGx - chaseX) * 0.16 : (ownGx - chaseX) * 0.18), 3, PITCH_W - 3);
            const covY = clamp(chaseY + (PITCH_H / 2 - chaseY) * 0.22, 4, PITCH_H - 4);
            movePlayerToward(p, covX, covY, 1.03);
          } else if (!isAtk && nearest1 && p.id === nearest1.id) {
            // 1st DF: ドリブラーの進行方向＋ゴール側へ先回りして進路を塞ぎながら寄せる（並走お見合い防止）
            // parkthebus時は敵陣へ深追いせず、自陣46m以内に入ったら即座に厳しく潰しに行く
            let ptx = chaseX;
            let pty = chaseY;
            const holdBlockOnly = sideTac.allDropBlock && ballDistFromOwn > 48 && !isCrossFlightNow;
            if (holdBlockOnly) {
              ptx = clamp(ownGx + dir * Math.min(38, ballDistFromOwn - 10), 8, PITCH_W - 8);
              pty = clamp(PITCH_H / 2 + (ball.y - PITCH_H / 2) * 0.45, 10, PITCH_H - 10);
            } else if (holder && holder.side !== side && !isCrossFlightNow) {
              const dHold = dist2(p.x, p.y, holder.x, holder.y);
              const leadT = clamp(dHold / 9.5, 0.14, 0.58);
              ptx = clamp(holder.x + (holder.vx || 0) * leadT + (ownGx - holder.x) * 0.055, 2.0, PITCH_W - 2.0);
              pty = clamp(holder.y + (holder.vy || 0) * leadT + (PITCH_H / 2 - holder.y) * 0.045, 2.0, PITCH_H - 2.0);
            }
            const lowBlockZonePress = (sideTac.allDropBlock && ballDistFromOwn <= 40) ? 1.07 : clamp(1.01 * sideTac.press, 0.90, 1.10);
            movePlayerToward(p, ptx, pty, isCrossFlightNow ? 1.05 : lowBlockZonePress);
          } else if (!isAtk && nearest2 && p.id === nearest2.id) {
            // 2nd DF: 1st DFが抜かれかけた時はゴール側 3m 手前へ即ステップアップして進路を封鎖、通常時はタイトカバー
            let cx = ball.x + (ownGx - ball.x) * 0.16;
            let cy = ball.y + (PITCH_H / 2 - ball.y) * 0.18;
            let spd2 = (sideTac.allDropBlock && ballDistFromOwn <= 40) ? 1.02 : clamp(0.92 * sideTac.press, 0.84, 1.05);
            if (sideTac.allDropBlock && ballDistFromOwn > 44) {
              cx = clamp(ownGx + dir * Math.min(32, ballDistFromOwn - 13), 8, PITCH_W - 8);
              cy = clamp(PITCH_H / 2 + (ball.y - PITCH_H / 2) * 0.40, 11, PITCH_H - 11);
            } else if (holder && holder.side !== side && nearest1) {
              const n1Behind = (nearest1.x - holder.x) * goalSideSign < -0.6;
              if (n1Behind) {
                cx = clamp(holder.x + (holder.vx || 0) * 0.45 + goalSideSign * 2.6, 2.5, PITCH_W - 2.5);
                cy = clamp(holder.y + (holder.vy || 0) * 0.35 + (PITCH_H / 2 - holder.y) * 0.10, 3.0, PITCH_H - 3.0);
                spd2 = clamp(1.02 * Math.max(1.0, sideTac.press), 0.92, 1.08);
              }
            }
            movePlayerToward(p, cx, cy, spd2);
          } else if (isGegen3rdPress) {
            // ゲーゲンプレス専用 3rd DF：ボール保持者の逆サイド・近いパスコースへ連動して3人で囲い込む！
            const oppSideBiasY = (p.y < ball.y) ? -4.2 : 4.2;
            const gx3 = clamp(ball.x + (oppGx - ball.x) * 0.08 + (ownGx - ball.x) * 0.10, 4, PITCH_W - 4);
            const gy3 = clamp(ball.y + oppSideBiasY, 6, PITCH_H - 6);
            movePlayerToward(p, gx3, gy3, 1.04);
          } else if (isAtk && nearest1 && p.id === nearest1.id && !holder) {
            // ルーズボール・クロス落下点へ走り込んで競り合う
            movePlayerToward(p, chaseX, chaseY, isCrossFlightNow ? 1.05 : 0.99);
          } else if ((inSideTransition || inCounterSprint) && !inOppFinalThird && (isRoleFw(p.role) || isRoleWideAtk(p.role) || isRoleWideMid(p.role) || isRoleAm(p.role) || (inCounterSprint && isRoleCm(p.role)))) {
            // カウンター・トランジション時の裏抜け一斉スプリント（カウンター時はさらに深く爆速で駆け上がる）
            const extraDepth = inCounterSprint ? 7.0 : 0;
            const runX = clamp(ball.x + dir * ((isRoleFw(p.role) ? 22 : (isRoleWideAtk(p.role) ? 24 : (isRoleCm(p.role) ? 16 : 20))) + extraDepth), 8, PITCH_W - 8);
            const runY = isRoleFw(p.role)
              ? clamp(PITCH_H / 2 + (ball.y < PITCH_H / 2 ? 5.5 : -5.5), 15, PITCH_H - 15)
              : (isRoleWideAtk(p.role) || isRoleWideMid(p.role)
                ? clamp(PITCH_H / 2 + (p.anchorY < PITCH_H / 2 ? -11.5 : 11.5), 9, PITCH_H - 9)
                : clamp(PITCH_H / 2 + (ball.y < PITCH_H / 2 ? -3.5 : 3.5), 13, PITCH_H - 13));
            movePlayerToward(p, runX, runY, inCounterSprint ? 1.07 : 1.02);
          } else if (!isAtk && inOwnFinalThird) {
            // 戦術別の守備ブロック形成（ボールサイドへ全体スライドし、PAライン〜バイタルを封鎖）：
            // ・parkthebus（ウルトラディフェンス）：FW・WG・AMまで含め10人全員が自陣PA前〜29mに堅固な2〜3ラインブロックを敷く
            // ・counter：DF/MFが自陣12〜24mにコンパクトブロックを構え、FWはハーフウェイ付近に待機して一撃カウンターに備える
            // ・gegenpress：最終ラインを高く保ち、自陣でも素早く奪い返しに出る
            const isParkBus = Boolean(sideTac.allDropBlock || sideTac.key === 'parkthebus');
            const isCounterDef = sideTac.key === 'counter';
            const isHighLineDef = sideTac.key === 'gegenpress' || sideTac.key === 'possession';
            const compactY = sideTac.blockCompactY || 0.84;
            const ballSideShiftY = (ball.y - PITCH_H / 2) * (isParkBus ? 0.44 : (isCounterDef ? 0.36 : 0.26));
            let tx, ty;
            if (isRoleCb(p.role)) {
              const cbMates = team.filter(m => !m.isGk && isRoleCb(m.role));
              const isBack3 = cbMates.length >= 3;
              const aCbPressing = cbMates.some(m => m.id !== p.id && ((nearest1 && m.id === nearest1.id) || (nearest2 && m.id === nearest2.id)));
              const cbSpread = (isBack3 ? (aCbPressing ? 0.36 : 0.46) : (aCbPressing ? 0.34 : 0.48)) * (isParkBus ? 0.86 : 1.0);
              const cbDepth = isParkBus ? 12.2 : (isCounterDef ? 12.4 : (isHighLineDef ? 13.5 : 11.0));
              tx = ownGx + dir * (cbDepth + (p.idx % 2) * 1.8);
              ty = clamp(PITCH_H / 2 + (p.anchorY - PITCH_H / 2) * cbSpread + ballSideShiftY * 0.72, 14, PITCH_H - 14);
            } else if (isRoleFb(p.role)) {
              const fbDepth = isParkBus ? 14.2 : (isCounterDef ? 14.5 : (isHighLineDef ? 16.0 : 13.5));
              tx = ownGx + dir * fbDepth;
              ty = clamp(PITCH_H / 2 + (p.anchorY - PITCH_H / 2) * (0.82 * compactY) + ballSideShiftY * 0.82, 6, PITCH_H - 6);
            } else if (isRoleDm(p.role) || isRoleCm(p.role) || isRoleWideMid(p.role)) {
              const dmDepth = isParkBus ? 18.8 : (isCounterDef ? 19.8 : (isHighLineDef ? 22.0 : 19.0));
              const cmDepth = isParkBus ? 22.0 : (isCounterDef ? 23.0 : (isHighLineDef ? 26.0 : 22.8));
              tx = ownGx + dir * (isRoleDm(p.role) ? dmDepth : cmDepth);
              const ySpread = (isRoleWideMid(p.role) ? 0.80 : 0.64) * compactY;
              ty = clamp(PITCH_H / 2 + (p.anchorY - PITCH_H / 2) * ySpread + ballSideShiftY * 0.82, 7, PITCH_H - 7);
            } else if (isParkBus) {
              // ウルトラディフェンス：WG/AMはバイタル横(23〜25m)、CFすら30m付近まで全員帰陣して10人ブロック！
              const dropDepth = isRoleFw(p.role) ? 30.0 : (isRoleAm(p.role) ? 24.5 : 22.8);
              tx = ownGx + dir * dropDepth;
              ty = clamp(PITCH_H / 2 + (p.anchorY - PITCH_H / 2) * 0.60 + ballSideShiftY * 0.78, 8, PITCH_H - 8);
            } else if (isCounterDef) {
              // カウンター：WG/AMは自陣28m付近まで戻ってサイドと中央を締め、CFは44〜48mで裏抜け待機
              tx = ownGx + dir * (isRoleFw(p.role) ? 46 : 27.5);
              ty = clamp(PITCH_H / 2 + (p.anchorY - PITCH_H / 2) * 0.76 + ballSideShiftY * 0.56, 7, PITCH_H - 7);
            } else {
              // FW/WG/AMは中盤〜ハーフライン付近まで張ってプレス・トランジションの奥行きを確保
              tx = ownGx + dir * (isRoleFw(p.role) ? 46 : 35);
              ty = clamp(PITCH_H / 2 + (p.anchorY - PITCH_H / 2) * 0.85 + ballSideShiftY * 0.30, 6, PITCH_H - 6);
            }
            movePlayerToward(p, tx, ty, isParkBus ? 0.96 : (isCounterDef ? 0.92 : 0.86));
          } else if (isAtk && inOppFinalThird) {
            // 攻撃側ファイナルサード立体崩し：
            // サイド深い位置時は「CF＝ニア潰れ役」「逆WG＝ファー飛び込み」「AM/近CM＝マイナス空間」「遠CM/DM＝バイタル＆逆展開」へ明確に役割分担
            const ballIsTop = ball.y < PITCH_H / 2;
            const ballWide = Math.abs(ball.y - PITCH_H / 2) > 13.5;
            const ballDeepWide = Math.abs(oppGx - ball.x) < 24 && ballWide;
            const teamHasAm = team.some(m => !m.isGk && isRoleAm(m.role));
            const fwList = team.filter(m => !m.isGk && isRoleFw(m.role));
            let tx, ty;
            let runSpd = isPassFlightNow ? 0.96 : 0.90;
            if (isRoleFw(p.role)) {
              const fwRank = fwList.findIndex(m => m.id === p.id);
              if (ballDeepWide) {
                if (fwRank <= 0) {
                  // 1st CF（ニア潰れ役）：ニアポスト前へ鋭く突っ込んでCBを引きつけ、中央マイナスに空間を空ける
                  tx = oppGx - dir * 6.8;
                  ty = clamp(PITCH_H / 2 + (ballIsTop ? -5.0 : 5.0), GOAL_Y_MIN - 4.2, GOAL_Y_MAX + 4.2);
                  runSpd = 0.99;
                } else {
                  // 2nd CF（2トップ時）：ファー寄りペナルティスポットで合わせる
                  tx = oppGx - dir * 10.2;
                  ty = clamp(PITCH_H / 2 + (ballIsTop ? 3.8 : -3.8), GOAL_Y_MIN - 5.5, GOAL_Y_MAX + 5.5);
                  runSpd = 0.96;
                }
              } else {
                tx = oppGx - dir * (fwRank === 1 ? 11.4 : 9.8);
                ty = clamp(p.anchorY * 0.45 + (PITCH_H / 2 + (ballIsTop ? -3.0 : 3.0)) * 0.55, GOAL_Y_MIN - 7.5, GOAL_Y_MAX + 7.5);
              }
            } else if (isRoleWideAtk(p.role) || isRoleWideMid(p.role)) {
              const isSameSide = (p.anchorY < PITCH_H / 2) === ballIsTop;
              const wideDepth = isRoleWideMid(p.role) ? (isSameSide ? 16.0 : (ballDeepWide ? 11.5 : 15.5)) : (isSameSide ? 12.8 : (ballDeepWide ? 8.4 : 14.5));
              tx = oppGx - dir * wideDepth;
              if (isSameSide) {
                ty = clamp(ballIsTop ? 6.5 : PITCH_H - 6.5, 4.2, PITCH_H - 4.2);
              } else if (ballDeepWide) {
                // 深いクロス局面：逆サイドWGがファーポスト奥へ斜めに飛び込む
                ty = clamp(PITCH_H / 2 + (ballIsTop ? 7.2 : -7.2), 11, PITCH_H - 11);
                runSpd = 0.98;
              } else {
                // 中央・浅いサイド時：逆サイドタッチライン際に広く張り、サイドチェンジの広大な受け口を作る
                ty = clamp(ballIsTop ? PITCH_H - 6.5 : 6.5, 4.5, PITCH_H - 4.5);
              }
            } else if (isRoleAm(p.role)) {
              // サイド攻撃時はCFがニアへ潰れて空けた中央マイナス（カットバック位置）へタイミングよく侵入
              tx = oppGx - dir * (ballDeepWide ? 12.6 : 15.2);
              ty = ballDeepWide
                ? clamp(PITCH_H / 2 + (ballIsTop ? -1.0 : 1.0), 14, PITCH_H - 14)
                : clamp(PITCH_H / 2 + (ballIsTop ? -3.8 : 3.8), 12, PITCH_H - 12);
              if (ballDeepWide) runSpd = 0.96;
            } else if (isRoleCm(p.role)) {
              const isNearCm = (p.anchorY < PITCH_H / 2) === ballIsTop;
              // ニア側CMはAM不在ならマイナス折り返しへ侵入、逆側CMはバイタル外（21〜23m）で段差を作り逆展開＆ミドル待機
              const nearDepth = teamHasAm ? (ballDeepWide ? 16.8 : 17.5) : (ballDeepWide ? 12.4 : 14.5);
              const farDepth = teamHasAm ? (ballWide ? 22.8 : 23.5) : (ballWide ? 20.5 : 21.5);
              tx = oppGx - dir * (isNearCm ? nearDepth : farDepth);
              ty = ballWide
                ? (isNearCm
                  ? clamp(PITCH_H / 2 + (ballIsTop ? -3.8 : 3.8), 12, PITCH_H - 12)
                  : clamp(PITCH_H / 2 + (ballIsTop ? 11.5 : -11.5), 9, PITCH_H - 9))
                : clamp(PITCH_H / 2 + (p.anchorY - PITCH_H / 2) * 0.65 + (ball.y - PITCH_H / 2) * 0.14, 9, PITCH_H - 9);
            } else if (isRoleDm(p.role)) {
              // DMはバイタル後方中央でセカンドボール回収＆逆サイドへのスイッチ役
              tx = oppGx - dir * 28.5;
              ty = clamp(PITCH_H / 2 + (ball.y - PITCH_H / 2) * 0.18, 16, PITCH_H - 16);
            } else if (isRoleFb(p.role)) {
              // 同サイドSBはオーバーラップ／後ろサポートへ押し上げ、逆サイドSBはカウンター警戒でバランス維持
              const isSameFb = (p.anchorY < PITCH_H / 2) === ballIsTop;
              tx = oppGx - dir * (isSameFb && ballWide ? 22.5 : 32.5);
              ty = clamp(p.anchorY < PITCH_H / 2 ? 6.2 : (PITCH_H - 6.2), 4.2, PITCH_H - 4.2);
            } else {
              // CBはハーフウェイ付近へ広めに構えてリスク管理
              tx = oppGx - dir * 48;
              ty = clamp(PITCH_H / 2 + (p.anchorY - PITCH_H / 2) * 0.80, 12, PITCH_H - 12);
            }
            movePlayerToward(p, tx, ty, runSpd);
          } else if (isAtk && (isRoleFw(p.role) || isRoleWideAtk(p.role) || isRoleAm(p.role)) && ballXRatio * dir > 0.1) {
            // 前線サポートラン（パス飛行中は受け手以外も前向きに動き出して次の展開を作る）
            const passRunBonus = isPassFlightNow ? 3.5 : 0;
            const tx = clamp(p.anchorX + ballXRatio * 23 + dir * passRunBonus, 10, PITCH_W - 10);
            const ty = isRoleWideAtk(p.role)
              ? clamp(p.anchorY < PITCH_H / 2 ? 6.8 : (PITCH_H - 6.8), 4.5, PITCH_H - 4.5)
              : clamp(p.anchorY + (ball.y - PITCH_H / 2) * 0.16, 6, PITCH_H - 6);
            movePlayerToward(p, tx, ty, isPassFlightNow ? 0.90 : 0.82);
          } else {
            // アンカー + ボール位置連動スライド（戦術別の守備ライン高さ・コンパクトさを反映）
            const shiftX = ballXRatio * 22 * (isAtk ? 0.90 : 0.72);
            let tx;
            if (!isAtk) {
              const tacDefShift = dir * (Number(sideTac.defLineShift) || 0);
              const rawOwnFrac = isHome ? (p.anchorX / PITCH_W) : ((PITCH_W - p.anchorX) / PITCH_W);
              const compactAnchorX = ownGx + dir * (rawOwnFrac * PITCH_W * (sideTac.blockCompactX || 0.92));
              tx = clamp(compactAnchorX + shiftX + tacDefShift, 6, PITCH_W - 6);
            } else {
              tx = clamp(p.anchorX + shiftX, 6, PITCH_W - 6);
            }
            let ty;
            if (isAtk && (isRoleWideAtk(p.role) || isRoleWideMid(p.role) || isRoleFb(p.role))) {
              const railY = p.anchorY < PITCH_H / 2 ? 7.0 : (PITCH_H - 7.0);
              ty = clamp(railY * 0.70 + (p.anchorY + (ball.y - PITCH_H / 2) * 0.12) * 0.30, 4.5, PITCH_H - 4.5);
            } else if (!isAtk && isRoleCb(p.role)) {
              const cbMates = team.filter(m => !m.isGk && isRoleCb(m.role));
              const isBack3 = cbMates.length >= 3;
              const aCbPressing = cbMates.some(m => m.id !== p.id && ((nearest1 && m.id === nearest1.id) || (nearest2 && m.id === nearest2.id)));
              // 守備中のCBは自陣ゴール正面を絶対に空けないよう中央へ絞る（3バックで1枚プレスに出た時は残りが強く中央カバー）
              const cbCompact = (isBack3 ? (aCbPressing ? 0.44 : 0.62) : (aCbPressing ? 0.42 : 0.68)) * (sideTac.blockCompactY || 0.88);
              ty = clamp(PITCH_H / 2 + (p.anchorY - PITCH_H / 2) * cbCompact + (ball.y - PITCH_H / 2) * 0.24, 14, PITCH_H - 14);
            } else if (!isAtk) {
              const compactYSlide = sideTac.blockCompactY || 0.88;
              ty = clamp(PITCH_H / 2 + (p.anchorY - PITCH_H / 2) * compactYSlide + (ball.y - PITCH_H / 2) * 0.20, 6, PITCH_H - 6);
            } else {
              ty = clamp(p.anchorY + (ball.y - PITCH_H / 2) * 0.15, 5, PITCH_H - 5);
            }
            movePlayerToward(p, tx, ty, (!isAtk && (isRoleCb(p.role) || sideTac.allDropBlock)) ? 0.84 : 0.72);
          }
        }
      }

      // 5. トラップ・空中戦ダイレクトヘディング/ボレー・シュートブロック・こぼれ球・タックル／ファウル判定
      if (!holder && !gkParriedThisTick) {
        const isAerialCross = (ball.lastKind === 'cross' || ball.lastKind === 'corner') && !ball.isShot;
        const isThrowInBall = ball.lastKind === 'throw_in' && !ball.isShot;
        const isReboundLoose = (ball.lastKind === 'parry' || ball.lastKind === 'post') && !ball.isShot;
        if (Math.min(prevBallZ, ball.z) <= 2.75) {
          let taker = null;
          let bestD = Infinity;
          let bestHit = null;
          for (const p of allPlayers) {
            if (p.kickCooldown > 0) continue;
            if (ball.lastTouchId === p.id && (isAerialCross || ball.isShot)) continue;
            const isGkNonShot = p.isGk && !ball.isShot;
            const isFkShotBall = ball.isShot && ball.lastShotKind === 'fk';
            const isMateThrow = isThrowInBall && p.side === ball.lastTouchSide && !p.isGk;
            // 線分スイープ判定（prevBall -> ball）で高速すり抜けを防ぎつつ、虚空からの不自然な遠距離ヒットを排除
            const seg = closestPointOnSegment2D(p.x, p.y, prevBallX, prevBallY, ball.x, ball.y);
            const hitZ = Math.max(0, prevBallZ + (ball.z - prevBallZ) * seg.u);
            if (ball.isShot) {
              if (p.isGk) continue;
              if (p.side === ball.lastTouchSide) continue;
              if (isFkShotBall && rng() < 0.72) continue;
              if (ball.lastShotKind === 'chip' && hitZ > 1.35) continue;
              const pDefTac = sideTactics[p.side] || TACTIC_PROFILES.possession;
              const maxBlockZ = pDefTac.allDropBlock ? 1.98 : (pDefTac.key === 'counter' ? 1.85 : 1.72);
              if (hitZ > maxBlockZ) continue;
              const blockReach = pDefTac.allDropBlock ? 1.65 : (pDefTac.key === 'counter' ? 1.40 : 1.18);
              if (seg.dist < blockReach && seg.dist < bestD) {
                bestD = seg.dist;
                taker = p;
                bestHit = { x: seg.x, y: seg.y, z: hitZ };
              }
              continue;
            }
            const maxZ = isGkNonShot ? 2.65 : (isAerialCross ? 2.45 : (isMateThrow ? 2.25 : 1.98));
            if (hitZ > maxZ) continue;
            const intBonus = (!p.isGk && p.side !== ball.lastTouchSide) ? clamp((Number(p.skillMods && p.skillMods.interceptBonus) || 0) * 2.2, 0, 0.22) : 0;
            const airDefBonus = (isAerialCross && !p.isGk && p.side !== ball.lastTouchSide) ? clamp((Number(p.skillMods && p.skillMods.aerialDefBonus) || 0) * 2.2, 0, 0.22) : 0;
            const reach = (isGkNonShot ? 1.35 : (isAerialCross ? 1.22 : (isMateThrow ? 1.20 : 1.05))) + intBonus + airDefBonus;
            if (seg.dist < reach && seg.dist < bestD) {
              bestD = seg.dist;
              taker = p;
              bestHit = { x: seg.x, y: seg.y, z: hitZ };
            }
          }
          if (taker && bestHit) {
            const oppGx = taker.side === 'home' ? PITCH_W : 0;
            const inOppBox = Math.abs(oppGx - taker.x) < 16.5 && Math.abs(taker.y - PITCH_H / 2) < 15.5;
            // 接触位置の自然一致ヘルパー：ボールを磁石のように選手へ吸い寄せず、選手側が実際のボール接触点へ踏み込んでその高さで受ける
            const snapContactToTaker = (targetZ) => {
              const cdx = bestHit.x - taker.x;
              const cdy = bestHit.y - taker.y;
              const cd = Math.hypot(cdx, cdy);
              if (cd > 0.20) {
                const step = Math.min(1.12, cd - 0.16);
                taker.x = clamp(taker.x + (cdx / cd) * step, 1.5, PITCH_W - 1.5);
                taker.y = clamp(taker.y + (cdy / cd) * step, 1.5, PITCH_H - 1.5);
              }
              const fdx = bestHit.x - taker.x;
              const fdy = bestHit.y - taker.y;
              const fd = Math.hypot(fdx, fdy);
              // ボール座標は原則 bestHit を維持（1.12m超の例外ケースのみ緩やかに寄せる）
              if (fd > 0.55) {
                ball.x = taker.x + (fdx / fd) * 0.42;
                ball.y = taker.y + (fdy / fd) * 0.42;
              } else {
                ball.x = bestHit.x;
                ball.y = bestHit.y;
              }
              ball.z = typeof targetZ === 'number' ? targetZ : bestHit.z;
              taker._contactTick = tick;
            };
            if (ball.isShot && !taker.isGk && taker.side !== ball.lastTouchSide) {
              // 守備DFの決死のスライディング／シュートブロック（確率でブロック、抜ければそのままGK勝負）
              const baseBlockProb = ball.lastShotKind === 'long' ? 0.48 : (ball.lastShotKind === 'close' ? 0.40 : 0.42);
              const blkDef = (taker.attrs && taker.attrs.defending) || taker.ovr;
              const takerDefTac = sideTactics[taker.side] || TACTIC_PROFILES.possession;
              const lowBlockBonus = takerDefTac.allDropBlock ? 0.16 : (takerDefTac.key === 'counter' ? 0.06 : 0);
              const blockProb = clamp(baseBlockProb + lowBlockBonus + (blkDef - 70) * 0.004 + (Number(taker.skillMods && taker.skillMods.blockBonus) || 0) * 1.4, 0.25, 0.82);
              if (rng() < blockProb) {
                snapContactToTaker(clamp(bestHit.z, 0.20, 1.10));
                const defDir = taker.side === 'home' ? 1 : -1;
                const blkAng = Math.atan2(prevBallY - taker.y, prevBallX - taker.x);
                taker.faceX = Math.cos(blkAng);
                taker.faceY = Math.sin(blkAng);
                taker.act = 'block_lunge';
                taker.actAnimName = 'block_lunge';
                taker.skillAct = 'block_lunge';
                taker.actAnimTicks = 4;
                taker.kickCooldown = 0.7;
                tickTouchId = taker.id;
                stats[taker.side].blocks += 1;
                // コーナー方向またはサイド前方へ自然な速度でブロック弾き
                const sideOutSign = taker.y < PITCH_H / 2 ? -1 : 1;
                const deflectToCorner = Math.abs((taker.side === 'home' ? 0 : PITCH_W) - taker.x) < 11.5 && rng() < 0.38;
                ball.vx = deflectToCorner ? (-defDir * (5.2 + rng() * 2.6)) : (defDir * (5.5 + rng() * 3.2));
                ball.vy = sideOutSign * (4.2 + rng() * 3.8);
                ball.vz = 1.1 + rng() * 0.9;
                ball.spin = 0;
                ball.holderId = null;
                ball.lastTouchSide = taker.side;
                ball.lastTouchId = taker.id;
                ball.inFlight = true;
                ball.isShot = false;
                ball.lastKind = 'block';
                ball.lastShotKind = null;
                const blkOwnGx = taker.side === 'home' ? 0 : PITCH_W;
                const blkInBox = Math.abs(taker.x - blkOwnGx) <= 16.5 && Math.abs(taker.y - PITCH_H / 2) <= 20.5;
                const blkTac = sideTactics[taker.side] || TACTIC_PROFILES.possession;
                const blkTrait = Array.isArray(taker.traits) && taker.traits.includes('ブロッカー') ? 'ブロッカー' : null;
                events.push({ type: 'block', side: taker.side, inBox: blkInBox, tactic: blkTac.key, isLowBlock: Boolean(blkTac.allDropBlock || blkTac.key === 'parkthebus'), skillTrait: blkTrait, minute, t: timeSec, actorId: taker.id, actorName: taker.name, x: taker.x, y: taker.y });
                triggerCounterAttack(taker.side, timeSec, 'block', taker, taker.x, taker.y, minute);
              }
            } else if (isReboundLoose && !taker.isGk && inOppBox && rng() < 0.78) {
              // GK弾き・ポスト跳ね返りのこぼれ球に攻撃側が即座に詰めて押し込む！
              const useVolley = bestHit.z > 0.45;
              snapContactToTaker(useVolley ? clamp(bestHit.z, 0.55, 1.25) : clamp(bestHit.z, 0.05, 0.35));
              tickTouchId = taker.id;
              const rebKind = 'rebound';
              stats[taker.side].shots += 1;
              stats[taker.side].rebounds += 1;
              if (useVolley) stats[taker.side].volleys += 1;
              const targetY = pickShotTargetY(0.60);
              const rebFin = (taker.attrs && taker.attrs.finishing) || taker.ovr;
              const rebSpeed = 27.6 + (rebFin - 60) * 0.15 + rng() * 4.8;
              const rebDist = dist2(taker.x, taker.y, oppGx, targetY);
              const rebOnTgt = targetY >= GOAL_Y_MIN && targetY <= GOAL_Y_MAX;
              const rebLoft = calcShotLoftZ(rebDist, rebSpeed, useVolley ? 'volley' : 'rebound', rebOnTgt, ball.z || 0);
              kickBallTo(taker, oppGx, targetY, rebSpeed, rebLoft, 'shot', useVolley ? 'volley' : rebKind);
              if (useVolley) ball.lastShotKind = 'rebound';
              events.push({ type: 'shot', side: taker.side, shotKind: 'rebound', ...ball.lastShotMeta, minute, t: timeSec, actorId: taker.id, actorName: taker.name, x: taker.x, y: taker.y });
            } else if (isAerialCross && !taker.isGk && taker.side === ball.lastTouchSide && inOppBox && rng() < clamp(0.42 + (Number(taker.skillMods && taker.skillMods.headerBonus) || 0) * 0.8 + (Number(taker.skillMods && taker.skillMods.acrobaticBonus) || 0) * 0.7, 0.38, 0.68)) {
              stats[taker.side].passCompleted += 1;
              stats[taker.side].shots += 1;
              const acroMod = Number(taker.skillMods && taker.skillMods.acrobaticBonus) || 0;
              const headMod = Number(taker.skillMods && taker.skillMods.headerBonus) || 0;
              const baseVolleyProb = bestHit.z < 1.35 ? 0.72 : (bestHit.z < 1.65 ? 0.35 : 0.12);
              const useVolley = rng() < clamp(baseVolleyProb + acroMod * 1.4 - headMod * 0.6, 0.08, 0.88);
              snapContactToTaker(useVolley ? clamp(bestHit.z, 0.55, 1.15) : clamp(bestHit.z, 1.45, 1.78));
              tickTouchId = taker.id;
              const aerFin = (taker.attrs && taker.attrs.finishing) || taker.ovr;
              const targetY = pickShotTargetY(clamp((useVolley ? 0.48 : 0.45) + (useVolley ? acroMod : headMod) * 0.7, 0.40, 0.68));
              if (useVolley) {
                stats[taker.side].volleys += 1;
                taker.skillAct = acroMod > 0 ? 'acrobatic_volley' : 'volley';
                const volSpeed = 28.4 + (aerFin - 60) * 0.16 + acroMod * 8 + rng() * 4.8;
                const volDist = dist2(taker.x, taker.y, oppGx, targetY);
                const volOnTgt = targetY >= GOAL_Y_MIN && targetY <= GOAL_Y_MAX;
                const volLoft = calcShotLoftZ(volDist, volSpeed, 'volley', volOnTgt, ball.z || 0.85);
                kickBallTo(taker, oppGx, targetY, volSpeed, volLoft, 'shot', 'volley');
                events.push({ type: 'shot', side: taker.side, shotKind: 'volley', skillAct: taker.skillAct, ...ball.lastShotMeta, minute, t: timeSec, actorId: taker.id, actorName: taker.name, x: taker.x, y: taker.y });
              } else {
                stats[taker.side].headers += 1;
                const hdSpeed = 21.5 + (aerFin - 60) * 0.14 + headMod * 8 + rng() * 4.0;
                const hdDist = dist2(taker.x, taker.y, oppGx, targetY);
                const hdOnTgt = targetY >= GOAL_Y_MIN && targetY <= GOAL_Y_MAX;
                const hdLoft = calcShotLoftZ(hdDist, hdSpeed, 'header', hdOnTgt, ball.z || 1.6);
                kickBallTo(taker, oppGx, targetY, hdSpeed, hdLoft, 'shot', 'header');
                events.push({ type: 'shot', side: taker.side, shotKind: 'header', ...ball.lastShotMeta, minute, t: timeSec, actorId: taker.id, actorName: taker.name, x: taker.x, y: taker.y });
              }
            } else if (isAerialCross && !taker.isGk && taker.side !== ball.lastTouchSide && Math.abs((taker.side === 'home' ? 0 : PITCH_W) - taker.x) < 16.5) {
              // 守備側が空中戦で競り勝ったら、接触点＆高さに応じた明確なヘディング／ボレークリア
              const isHighClear = bestHit.z >= 1.05;
              snapContactToTaker(isHighClear ? clamp(bestHit.z, 1.45, 1.78) : clamp(bestHit.z, 0.22, 0.85));
              tickTouchId = taker.id;
              const clrDir = taker.side === 'home' ? 1 : -1;
              const clrX = clamp(taker.x + clrDir * (20 + rng() * 12), 20, PITCH_W - 20);
              const clrY = clamp(taker.y + (rng() - 0.5) * 24, 8, PITCH_H - 8);
              stats[taker.side].clearances += 1;
              const clrMeta = isHighClear ? 'header' : (bestHit.z >= 0.45 ? 'volley' : 'long_kick');
              kickBallTo(taker, clrX, clrY, 19.0 + rng() * 4.0, 5.2 + rng() * 2.4, 'clearance', clrMeta);
              taker.actAnimTicks = 4;
            } else {
              const recvKind = ball.lastKind;
              const isPassLike = (recvKind === 'pass' || recvKind === 'cutback' || recvKind === 'through' || recvKind === 'one_two_return' || recvKind === 'throw_in' || isAerialCross);
              if (isPassLike && taker.side === ball.lastTouchSide && taker.id !== ball.lastTouchId) {
                stats[taker.side].passCompleted += 1;
                // 受取瞬間の周囲プレッシャー＆特性から「ワンタッチ」「トラップ→展開」「持ち運び」を明確に出し分け
                let recvOppD = 99;
                if (!taker.isGk) {
                  const recvOpps = taker.side === 'home' ? awayPlayers : homePlayers;
                  for (let oi = 0; oi < recvOpps.length; oi++) {
                    const op = recvOpps[oi];
                    if (op.isGk) continue;
                    const od = dist2(taker.x, taker.y, op.x, op.y);
                    if (od < recvOppD) recvOppD = od;
                  }
                  const isOneTwoTarget = Boolean(oneTwoState && oneTwoState.side === taker.side && oneTwoState.receiverId === taker.id && timeSec <= oneTwoState.expireT);
                  const isDirectBoxChance = (recvKind === 'cutback' || recvKind === 'one_two_return') && Math.abs(oppGx - taker.x) < 22;
                  const otPassMod = Number(taker.skillMods && taker.skillMods.oneTouchPassBonus) || 0;
                  const otShotMod = Number(taker.skillMods && taker.skillMods.oneTouchBonus) || 0;
                  const driStatR = (taker.attrs && taker.attrs.dribbling) || taker.ovr;
                  const isCarrierRole = isRoleWideAtk(taker.role) || isRoleAm(taker.role) || isRoleFw(taker.role) || isRoleWideMid(taker.role);

                  // ① 真のワンタッチ枠（約18〜24%）：ワンツー・カットバック・猛プレス下の落とし・ダイレクト巧者
                  const oneTouchProb = clamp(0.13 + otPassMod * 1.6 + otShotMod * 0.9 + (recvOppD < 2.6 ? 0.34 : 0), 0.12, 0.58);
                  if (isOneTwoTarget || isDirectBoxChance || rng() < oneTouchProb) {
                    taker.receivePlan = 'one_touch';
                    taker.minHoldTicks = 0;
                  } else if (recvOppD >= 3.8 && (isCarrierRole || driStatR >= 75) && rng() < (isCarrierRole ? 0.40 : 0.24)) {
                    // ③ ホールド＆仕掛け枠（約15〜22%）：スペースがある時に1.2〜2.0秒持ち運んでDFを引きつける
                    taker.receivePlan = 'carry';
                    taker.minHoldTicks = 6 + Math.floor(rng() * 5); // 1.2〜2.0秒
                  } else {
                    // ② スタンダード（約55〜65%）：しっかりトラップ→顔を上げて1〜2歩運んでから展開（0.6〜1.0秒）
                    taker.receivePlan = 'settle';
                    taker.minHoldTicks = 3 + Math.floor(rng() * 3); // 0.6〜1.0秒
                  }

                  if (taker.receivePlan !== 'one_touch') {
                    taker.act = 'trap';
                    taker.actAnimName = 'trap';
                    taker.actAnimTicks = 2;
                    const trAng = Math.atan2(ball.y - taker.y, ball.x - taker.x);
                    taker.faceX = Math.cos(trAng);
                    taker.faceY = Math.sin(trAng);
                  }
                }
                if (!taker.isGk && (recvKind === 'cutback' || recvKind === 'one_two_return') && Math.abs(oppGx - taker.x) < 22) {
                  taker.oneTouchReadyTicks = 2;
                } else if (!taker.isGk && recvKind === 'through' && Math.abs(oppGx - taker.x) < 34) {
                  taker.breakawayTicks = 12;
                }
              } else if (isPassLike && !taker.isGk && taker.side !== ball.lastTouchSide) {
                stats[taker.side].interceptions += 1;
                taker.act = 'intercept_stretch';
                taker.actAnimName = 'intercept_stretch';
                taker.actAnimTicks = 3;
                const ibAng = Math.atan2(ball.y - taker.y, ball.x - taker.x);
                taker.faceX = Math.cos(ibAng);
                taker.faceY = Math.sin(ibAng);
                taker.receivePlan = 'settle';
                taker.minHoldTicks = 2 + Math.floor(rng() * 3); // 奪取後も0.4〜0.8秒落ち着いて展開
                triggerCounterAttack(taker.side, timeSec, 'interception', taker, taker.x, taker.y, minute);
              }
              // 通常トラップ時は空中高さを0へ瞬間ワープさせず、実際の接触高度(bestHit.z)を維持（3D側で重力落下して足元へ収める）
              snapContactToTaker(taker.isGk ? clamp(bestHit.z, 0.35, 1.75) : clamp(bestHit.z, 0, 1.85));
              if (taker.isGk) {
                taker.gkHoldTimer = Math.max(taker.gkHoldTimer || 0, 1.0);
              }
              ball.holderId = taker.id;
              ball.lastTouchSide = taker.side;
              ball.lastTouchId = taker.id;
              ball.vx = 0;
              ball.vy = 0;
              ball.vz = 0;
              ball.spin = 0;
              ball.inFlight = false;
              ball.isShot = false;
            }
          }
        }
      } else if (ball.holderId && !holder.isGk && holder.tackleProtect <= 0) {
        // タックル判定＋ファウル判定（ペナルティエリア内 -> PK、ゴール前17〜31m -> 直接FK）
        const oppList = holder.side === 'home' ? awayPlayers : homePlayers;
        const holderIsHome = holder.side === 'home';
        const holderOppGx = holderIsHome ? PITCH_W : 0;
        for (const o of oppList) {
          if (o.kickCooldown > 0 || o.isGk) continue;
          const d = dist2(o.x, o.y, holder.x, holder.y);
          if (d < cfg.tackleRadius) {
            const defStat = (o.attrs && o.attrs.defending) || o.ovr;
            const driStat = (holder.attrs && holder.attrs.dribbling) || holder.ovr;
            const oSm = o.skillMods || {};
            const hSm = holder.skillMods || {};
            const skillTackleDelta = (Number(oSm.tackleBonus) || 0) * 0.7 + (Number(oSm.slideTackleBonus) || 0) * 0.6 + (Number(oSm.manMarkBonus) || 0) * 0.5 - (Number(hSm.pressResistBonus) || 0) * 0.6;
            const oDefTac = sideTactics[o.side] || TACTIC_PROFILES.possession;
            const oOwnGx = o.side === 'home' ? 0 : PITCH_W;
            const inOwnBlockZone = Math.abs(o.x - oOwnGx) <= 36.0;
            const blockTackleBonus = inOwnBlockZone
              ? (oDefTac.allDropBlock ? 0.085 : (oDefTac.key === 'counter' ? 0.045 : 0))
              : (oDefTac.key === 'gegenpress' ? 0.025 : 0);
            const ovrDiff = (defStat - driStat) * 0.0055 + skillTackleDelta + blockTackleBonus;
            if (rng() < clamp(cfg.tackleProbBase + ovrDiff, 0.05, 0.56)) {
              stats[o.side].tackles += 1;
              holder.kickCooldown = 1.4;
              o.tackleProtect = 0.6;
              if (rng() < 0.34) {
                o.act = 'slide_tackle';
                o.actAnimName = 'slide_tackle';
                o.actAnimTicks = 2;
              }
              ball.holderId = o.id;
              ball.lastTouchSide = o.side;
              ball.lastTouchId = o.id;
              triggerCounterAttack(o.side, timeSec, 'tackle', o, o.x, o.y, minute);
              break;
            } else {
              // タックル空振り・遅れによるファウル判定
              const inOppPenBox = Math.abs(holderOppGx - holder.x) <= 16.5 && Math.abs(holder.y - PITCH_H / 2) <= 20.15;
              const distOppG = dist2(holder.x, holder.y, holderOppGx, PITCH_H / 2);
              const foulDrawMult = (1.0 + (Number(holder.skillMods && holder.skillMods.foulDrawBonus) || 0) * 3.5) * (Number(o.skillMods && o.skillMods.cardRiskMult) || 1.0);
              if (inOppPenBox && rng() < 0.00026 * foulDrawMult) {
                // ペナルティキック獲得（指定PKキッカーを最優先）
                const pkSide = holder.side;
                const pkX = holderIsHome ? (PITCH_W - 11.0) : 11.0;
                const pkY = PITCH_H / 2;
                const pkTaker = pickDesignatedPkTaker(pkSide, holder);
                ball.x = pkX; ball.y = pkY; ball.z = 0;
                ball.vx = 0; ball.vy = 0; ball.vz = 0;
                ball.holderId = null;
                ball.inFlight = false;
                ball.isShot = false;
                setPieceState = { type: 'penalty', side: pkSide, takerId: pkTaker.id, x: pkX, y: pkY, ticks: 0, arrivedTicks: 0 };
                stats[pkSide].penalties += 1;
                events.push({ type: 'penalty', side: pkSide, minute, t: timeSec, actorId: pkTaker.id, actorName: pkTaker.name, x: pkX, y: pkY });
                break;
              } else if (!inOppPenBox && distOppG >= 17.5 && distOppG <= 31.0 && Math.abs(holder.y - PITCH_H / 2) <= 20 && rng() < 0.0022 * foulDrawMult) {
                // 直接フリーキック獲得（指定セットプレーキッカーを最優先）
                const fkSide = holder.side;
                const fkX = clamp(holder.x, 8, PITCH_W - 8);
                const fkY = clamp(holder.y, 8, PITCH_H - 8);
                const fkTaker = pickDesignatedSetPieceTaker(fkSide, fkX, fkY, holder);
                ball.x = fkX; ball.y = fkY; ball.z = 0;
                ball.vx = 0; ball.vy = 0; ball.vz = 0;
                ball.holderId = null;
                ball.inFlight = false;
                ball.isShot = false;
                setPieceState = { type: 'free_kick', side: fkSide, takerId: fkTaker.id, x: fkX, y: fkY, ticks: 0, arrivedTicks: 0 };
                stats[fkSide].freeKicks += 1;
                events.push({ type: 'free_kick', side: fkSide, minute, t: timeSec, actorId: fkTaker.id, actorName: fkTaker.name, x: fkX, y: fkY });
                break;
              }
            }
          }
        }
      }

      // 5.5. 選手同士の反発（敵味方の重なり解消・直接FK壁メンバー同士のみ肩を並べられるよう緩和）
      const activeFkWall = (setPieceState && setPieceState.type === 'free_kick' && Array.isArray(setPieceState.wallIds))
        ? setPieceState.wallIds
        : null;
      for (let i = 0; i < allPlayers.length; i++) {
        const a = allPlayers[i];
        const aInWall = Boolean(activeFkWall && activeFkWall.includes(a.id));
        const aInGoalArea = (a.x < 10 || a.x > PITCH_W - 10) && Math.abs(a.y - PITCH_H / 2) < 14;
        for (let j = i + 1; j < allPlayers.length; j++) {
          const b = allPlayers[j];
          const bothInWall = aInWall && Boolean(activeFkWall && activeFkWall.includes(b.id));
          const minSep = bothInWall ? 0.72 : (aInGoalArea ? 2.45 : 2.1);
          const minSepSq = minSep * minSep;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dSq = dx * dx + dy * dy;
          if (dSq > 0.0001 && dSq < minSepSq) {
            const d = Math.sqrt(dSq);
            const aLocked = (a._contactTick === tick);
            const bLocked = (b._contactTick === tick);
            if (aLocked && bLocked) continue;
            const overlap = minSep - d;
            const nx = dx / d;
            const ny = dy / d;
            const pushA = aLocked ? 0 : (bLocked ? overlap : overlap * 0.5);
            const pushB = bLocked ? 0 : (aLocked ? overlap : overlap * 0.5);
            if (pushA > 0) {
              a.x = clamp(a.x - nx * pushA, 1.5, PITCH_W - 1.5);
              a.y = clamp(a.y - ny * pushA, 1.5, PITCH_H - 1.5);
            }
            if (pushB > 0) {
              b.x = clamp(b.x + nx * pushB, 1.5, PITCH_W - 1.5);
              b.y = clamp(b.y + ny * pushB, 1.5, PITCH_H - 1.5);
            }
          }
        }
      }

      // 6. フレーム記録（再生機用：スピン・垂直速度vzを記録し60fps再生側で厳密なニュートン放物線・バウンドを再現）
      if (recordFrames && (tick % cfg.recordFrameEvery === 0)) {
        const recFrame = {
          t: timeSec,
          min: minute,
          ball: makeBallFrameArr(true),
          holderId: ball.holderId,
          p: makePlayersFrameArr()
        };
        const finalTouchId = tickTouchId != null ? tickTouchId : curTickTouchId;
        if (finalTouchId != null) recFrame.touchId = finalTouchId;
        frames.push(recFrame);
      }
    }

    const totalPoss = Math.max(1, stats.home.possTicks + stats.away.possTicks);
    return {
      firstHalfKickSide,
      homeGoals: stats.home.goals,
      awayGoals: stats.away.goals,
      homeShots: stats.home.shots,
      awayShots: stats.away.shots,
      homeOnTarget: stats.home.onTarget,
      awayOnTarget: stats.away.onTarget,
      homePossession: Math.round((stats.home.possTicks / totalPoss) * 100),
      awayPossession: Math.round((stats.away.possTicks / totalPoss) * 100),
      homePasses: stats.home.passes,
      homePassPct: stats.home.passes > 0 ? Math.round((stats.home.passCompleted / stats.home.passes) * 100) : 0,
      awayPasses: stats.away.passes,
      awayPassPct: stats.away.passes > 0 ? Math.round((stats.away.passCompleted / stats.away.passes) * 100) : 0,
      homeClearances: stats.home.clearances,
      awayClearances: stats.away.clearances,
      homeCorners: stats.home.corners,
      awayCorners: stats.away.corners,
      homeSaves: stats.home.saves,
      awaySaves: stats.away.saves,
      homeTackles: stats.home.tackles,
      awayTackles: stats.away.tackles,
      homeInterceptions: stats.home.interceptions,
      awayInterceptions: stats.away.interceptions,
      homeWoodwork: stats.home.posts,
      awayWoodwork: stats.away.posts,
      homeBlocks: stats.home.blocks,
      awayBlocks: stats.away.blocks,
      homeCrosses: stats.home.crosses,
      awayCrosses: stats.away.crosses,
      homeThroughPasses: stats.home.throughPasses,
      awayThroughPasses: stats.away.throughPasses,
      attackPatterns: {
        home: { crosses: stats.home.crosses, cutbacks: stats.home.cutbacks, throughPasses: stats.home.throughPasses, oneTwos: stats.home.oneTwos, longShots: stats.home.longShots, headers: stats.home.headers, volleys: stats.home.volleys, chips: stats.home.chips, rebounds: stats.home.rebounds, posts: stats.home.posts, blocks: stats.home.blocks, freeKicks: stats.home.freeKicks, penalties: stats.home.penalties, cutinShots: stats.home.cutinShots, finesseShots: stats.home.finesseShots, counterGoals: stats.home.counterGoals, tactic: sideTactics.home.key },
        away: { crosses: stats.away.crosses, cutbacks: stats.away.cutbacks, throughPasses: stats.away.throughPasses, oneTwos: stats.away.oneTwos, longShots: stats.away.longShots, headers: stats.away.headers, volleys: stats.away.volleys, chips: stats.away.chips, rebounds: stats.away.rebounds, posts: stats.away.posts, blocks: stats.away.blocks, freeKicks: stats.away.freeKicks, penalties: stats.away.penalties, cutinShots: stats.away.cutinShots, finesseShots: stats.away.finesseShots, counterGoals: stats.away.counterGoals, tactic: sideTactics.away.key }
      },
      homeMeta: homePlayers.map(p => ({ id: p.id, idx: p.idx, name: p.name, role: p.role, isGk: p.isGk })),
      awayMeta: awayPlayers.map(p => ({ id: p.id, idx: p.idx, name: p.name, role: p.role, isGk: p.isGk })),
      events,
      frames
    };
  }

  /**
   * 座標履歴の1フレームを Stadium3DViewer.applyMatchScriptFrame() 用の形式（0..100%）に変換する
   */
  function toViewerFrame(simResult, frameIdx, cameraMode = 'ambient', appearanceMeta = null) {
    if (!simResult || !Array.isArray(simResult.frames) || simResult.frames.length === 0) return null;
    const i = clamp(Math.floor(frameIdx), 0, simResult.frames.length - 1);
    const f = simResult.frames[i];
    const prev = i > 0 ? simResult.frames[i - 1] : f;
    const dt = Math.max(0.05, (f.t - prev.t) || DT);
    const toPctX = (mx) => clamp((mx / PITCH_W) * 100, 0, 100);
    const toPctY = (my) => clamp((my / PITCH_H) * 100, 0, 100);

    const buildSide = (metaList, offset, side) => (metaList || []).map((m, k) => {
      const idx = offset + k;
      const cur = f.p[idx] || [PITCH_W / 2, PITCH_H / 2, 'idle'];
      const prv = prev.p[idx] || cur;
      const x = toPctX(cur[0]);
      const y = toPctY(cur[1]);
      const px = toPctX(prv[0]);
      const py = toPctY(prv[1]);
      const app = appearanceMeta && appearanceMeta[side] && appearanceMeta[side][k] ? appearanceMeta[side][k] : null;
      return {
        side,
        idx: k,
        role: m.role,
        isGk: Boolean(m.isGk),
        sentOff: false,
        number: (app && app.number != null) ? app.number : (k + 1),
        name: (app && app.name) ? app.name : m.name,
        skinColor: app ? app.skinColor : undefined,
        hairColor: app ? app.hairColor : undefined,
        hairStyle: app ? app.hairStyle : undefined,
        facialHair: app ? app.facialHair : undefined,
        accessories: app ? app.accessories : undefined,
        browStyle: app ? app.browStyle : undefined,
        bootColor: app ? app.bootColor : undefined,
        isCaptain: app ? Boolean(app.isCaptain) : false,
        sleeveStyle: app ? app.sleeveStyle : undefined,
        innerShorts: app ? Boolean(app.innerShorts) : false,
        wristTape: app ? app.wristTape : 'none',
        wristTapeColor: app ? app.wristTapeColor : '#f8fafc',
        headband: app ? Boolean(app.headband) : false,
        headbandColor: app ? app.headbandColor : '#1e293b',
        heightScale: app ? app.heightScale : undefined,
        isBald: app ? Boolean(app.isBald) : false,
        preferredFoot: (app && app.preferredFoot) ? app.preferredFoot : 'Right',
        x,
        y,
        vx: (x - px) / dt,
        vy: (y - py) / dt,
        faceX: cur.length >= 5 && cur[3] != null ? cur[3] : null,
        faceY: cur.length >= 5 && cur[4] != null ? cur[4] : null,
        act: cur[2] || 'idle',
        isActive: f.holderId === m.id,
        isAssister: false
      };
    });

    const bx = toPctX(f.ball[0]);
    const by = toPctY(f.ball[1]);
    const pbx = toPctX(prev.ball[0]);
    const pby = toPctY(prev.ball[1]);
    return {
      cameraMode,
      homePlayers: buildSide(simResult.homeMeta, 0, 'home'),
      awayPlayers: buildSide(simResult.awayMeta, 11, 'away'),
      ball: {
        x: bx,
        y: by,
        z: Math.max(0, Number(f.ball[2]) || 0),
        isHeld: f.holderId != null,
        vx: (bx - pbx) / dt,
        vy: (by - pby) / dt,
        spin: f.ball.length >= 4 && f.ball[3] != null ? Number(f.ball[3]) : 0,
        isInFlight: f.holderId == null,
        isShot: false,
        isGoal: false
      }
    };
  }

  return {
    PITCH_W,
    PITCH_H,
    DT,
    DEFAULT_CFG,
    simulateMatch,
    toViewerFrame
  };
});
