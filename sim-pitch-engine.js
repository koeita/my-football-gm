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
    passMaxDist: 34,
    passMinDist: 4.5,
    shootMaxDist: 22,
    gkSaveRadiusBase: 3.45,
    gkSaveRadiusOvrScale: 0.025,
    tackleRadius: 1.75,
    tackleProbBase: 0.13,
    shootDecisionBase: 0.019,
    // 記録
    recordFrameEvery: 1          // 1 = 0.2秒毎 (全27,000フレームだと大きいので再生時は必要に応じて間引き)
  };

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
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
      const isGk = (p.role || slot.role) === 'GK' || idx === 0;
      const maxSpeed = isGk
        ? 5.6 + (ovr - 60) * 0.015
        : cfg.playerMaxSpeedBase + (ovr - 60) * cfg.playerMaxSpeedOvrScale;

      return {
        id: p.id || `${side}_${idx}`,
        idx,
        side,
        name: p.name || `${side}_${idx + 1}`,
        role: p.role || slot.role,
        isGk,
        ovr,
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
        stamina: 1.0
      };
    });
  }

  function resetKickoff(players, ball, kickSide) {
    for (const p of players) {
      const isHome = p.side === 'home';
      p.x = isHome ? Math.min(p.anchorX, PITCH_W * 0.47) : Math.max(p.anchorX, PITCH_W * 0.53);
      p.y = p.anchorY;
      p.vx = 0;
      p.vy = 0;
      p.act = 'idle';
      p.kickCooldown = 0;
    }
    const kicker = players.find(p => p.side === kickSide && !p.isGk && (p.role === 'CF' || p.idx === 9))
      || players.find(p => p.side === kickSide && !p.isGk);
    if (kicker) {
      kicker.x = kickSide === 'home' ? (PITCH_W / 2 - 0.8) : (PITCH_W / 2 + 0.8);
      kicker.y = PITCH_H / 2;
    }
    ball.x = PITCH_W / 2;
    ball.y = PITCH_H / 2;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.holderId = kicker ? kicker.id : null;
    ball.lastTouchSide = kickSide;
    ball.lastTouchId = kicker ? kicker.id : null;
    ball.inFlight = false;
    ball.isShot = false;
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

    const ball = {
      x: PITCH_W / 2,
      y: PITCH_H / 2,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      holderId: null,
      lastTouchSide: 'home',
      lastTouchId: null,
      inFlight: false,
      isShot: false
    };

    const stats = {
      home: { goals: 0, shots: 0, onTarget: 0, passes: 0, passCompleted: 0, clearances: 0, possTicks: 0 },
      away: { goals: 0, shots: 0, onTarget: 0, passes: 0, passCompleted: 0, clearances: 0, possTicks: 0 }
    };
    const events = [];
    const frames = recordFrames ? [] : null;

    let halfSwitched = false;
    resetKickoff(allPlayers, ball, 'home');

    function movePlayerToward(p, tx, ty, speedRatio = 1.0) {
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
      p.x = clamp(p.x + p.vx * DT, 1.5, PITCH_W - 1.5);
      p.y = clamp(p.y + p.vy * DT, 1.5, PITCH_H - 1.5);
      p.act = Math.hypot(p.vx, p.vy) > p.maxSpeed * 0.72 ? 'sprint' : 'jog';
    }

    function kickBallTo(p, tx, ty, speed, loftZ = 0, kind = 'pass') {
      const dx = tx - ball.x;
      const dy = ty - ball.y;
      const d = Math.hypot(dx, dy) || 1;
      const spread = (100 - p.ovr) * (kind === 'shot' ? 0.0042 : 0.0012);
      const angle = Math.atan2(dy, dx) + (rng() - 0.5) * spread;
      ball.vx = Math.cos(angle) * speed;
      ball.vy = Math.sin(angle) * speed;
      ball.vz = loftZ;
      ball.holderId = null;
      ball.lastTouchSide = p.side;
      ball.lastTouchId = p.id;
      ball.inFlight = true;
      ball.isShot = (kind === 'shot');
      ball.lastKind = kind;
      p.kickCooldown = 0.7;
      p.act = 'kick';
    }

    function decideHolderAction(p, minute, timeSec) {
      const isHome = p.side === 'home';
      const oppGoalX = isHome ? PITCH_W : 0;
      const oppGoalY = PITCH_H / 2;
      const distGoal = dist2(p.x, p.y, oppGoalX, oppGoalY);
      const mates = (isHome ? homePlayers : awayPlayers).filter(m => m.id !== p.id && !m.isGk);
      const opps = (isHome ? awayPlayers : homePlayers).filter(o => !o.isGk);

      // 1. シュート判断（ゴール前でのコネコネ防止＆適正なシュート数・得点数の両立）
      const oppDistX = Math.abs(oppGoalX - p.x);
      if (!p.isGk && distGoal <= cfg.shootMaxDist) {
        let minOppShootD = 99;
        for (const o of opps) {
          const od = dist2(p.x, p.y, o.x, o.y);
          if (od < minOppShootD) minOppShootD = od;
        }
        const inGoalArea = oppDistX <= 8.5 && Math.abs(p.y - oppGoalY) <= 10.5;
        const inBox = distGoal <= 16.5;
        const pressurePenalty = inGoalArea
          ? 1.0
          : (inBox
            ? (minOppShootD < 1.8 ? 0.55 : 1.0)
            : (minOppShootD < 2.5 ? 0.30 : (minOppShootD < 4.2 ? 0.60 : 1.0)));
        const angleFactor = inGoalArea
          ? 1.0
          : (1.0 - Math.min(0.62, Math.abs(p.y - oppGoalY) / 24));
        const distFactor = 1.0 - (distGoal / (cfg.shootMaxDist + 4));
        let shootProb;
        if (inGoalArea) {
          // ゴールエリア〜GK目の前ではコネコネせず即フィニッシュ（ただし近くに味方がいれば後段パスも選ばれるよう0.55）
          shootProb = 0.55;
        } else if (inBox) {
          shootProb = Math.min(0.055, cfg.shootDecisionBase * 0.95 * Math.max(0.20, distFactor * 1.35) * angleFactor * pressurePenalty);
        } else {
          shootProb = cfg.shootDecisionBase * 0.28 * Math.max(0.10, distFactor * 1.20) * angleFactor * pressurePenalty;
        }
        if (rng() < shootProb) {
          const aimSpread = inGoalArea ? 8.2 : 10.8;
          const targetY = GOAL_Y_MIN + (rng() - 0.5) * aimSpread + 0.5 + rng() * (GOAL_H_SPAN() - 1.0);
          const shotSpeed = (inGoalArea ? 25.5 : 23.5) + (p.ovr - 60) * 0.14 + rng() * 5.5;
          kickBallTo(p, oppGoalX, targetY, shotSpeed, (inGoalArea ? 0.8 : 1.1) + rng() * 1.9, 'shot');
          stats[p.side].shots += 1;
          events.push({ type: 'shot', side: p.side, minute, t: timeSec, actorId: p.id, actorName: p.name, x: p.x, y: p.y });
          return;
        }
      }

      // 2. パス評価（相手DFとの距離・パスコースの通りやすさも評価）
      let bestMate = null;
      let bestScore = -Infinity;
      for (const m of mates) {
        const d = dist2(p.x, p.y, m.x, m.y);
        if (d < cfg.passMinDist || d > cfg.passMaxDist) continue;
        const advance = isHome ? (m.x - p.x) : (p.x - m.x);
        // 近い相手の圧力を減点
        let minOppD = 99;
        let blockedPenalty = 0;
        const vx = m.x - p.x;
        const vy = m.y - p.y;
        const segLenSq = vx * vx + vy * vy || 1;
        for (const o of opps) {
          const od = dist2(m.x, m.y, o.x, o.y);
          if (od < minOppD) minOppD = od;
          // パスライン上(p -> m)に相手DFが近い場合はカットされるリスクとして減点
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
        const score = advance * 0.65 + Math.min(minOppD, 12) * 1.25 - blockedPenalty - Math.abs(d - 14) * 0.30 + crossBonus + (rng() - 0.5) * 6;
        if (score > bestScore) {
          bestScore = score;
          bestMate = m;
        }
      }

      // 最寄りDFの距離
      let nearestOppD = 99;
      for (const o of opps) {
        const od = dist2(p.x, p.y, o.x, o.y);
        if (od < nearestOppD) nearestOppD = od;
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
          kickBallTo(p, clearX, clearY, 19 + rng() * 4, 1.8 + rng() * 0.9, 'clearance');
          return;
        }
        const pd = dist2(p.x, p.y, bestMate.x, bestMate.y);
        kickBallTo(p, bestMate.x + bestMate.vx * 0.25, bestMate.y + bestMate.vy * 0.25, clamp(9.5 + pd * 0.44, 10.5, 21), pd > 26 ? 1.4 : 0, 'pass');
        stats[p.side].passes += 1;
        return;
      }
      if (!p.isGk && distOwnGoal < 24 && nearestOppD < 4.5 && rng() < 0.22) {
        const clearX = isHome ? clamp(p.x + 30 + rng() * 14, 38, 66) : clamp(p.x - 30 - rng() * 14, 39, 67);
        const clearY = clamp(p.y + (PITCH_H / 2 - p.y) * 0.45 + (rng() - 0.5) * 20, 12, PITCH_H - 12);
        stats[p.side].clearances += 1;
        kickBallTo(p, clearX, clearY, 18.5 + rng() * 4, 1.6 + rng() * 0.8, 'clearance');
        return;
      }

      // 1.6. 敵陣ゴールライン際での張り付き・コネコネ防止（折り返しパス優先、無ければシュート）
      if (!p.isGk && oppDistX < 9.0) {
        if (bestMate && (Math.abs(p.y - oppGoalY) > 6.5 || rng() < 0.65)) {
          const pd = dist2(p.x, p.y, bestMate.x, bestMate.y);
          kickBallTo(p, bestMate.x + bestMate.vx * 0.22, bestMate.y + bestMate.vy * 0.22, clamp(9.5 + pd * 0.42, 10, 19.5), pd > 22 ? 1.2 : 0.3, 'pass');
          stats[p.side].passes += 1;
          return;
        }
        const targetY = GOAL_Y_MIN + (rng() - 0.5) * 9.0 + 0.5 + rng() * (GOAL_H_SPAN() - 1.0);
        kickBallTo(p, oppGoalX, targetY, 23 + rng() * 4.5, 0.8 + rng() * 1.4, 'shot');
        stats[p.side].shots += 1;
        events.push({ type: 'shot', side: p.side, minute, t: timeSec, actorId: p.id, actorName: p.name, x: p.x, y: p.y });
        return;
      }

      // GK は相手に突っ込んでドリブルせず、持ったら味方へパスまたは安全な中盤へクリア
      if (p.isGk) {
        if (nearestOppD < 7.5 || !bestMate || rng() < 0.22) {
          const clearX = isHome ? clamp(p.x + 36 + rng() * 14, 40, 66) : clamp(p.x - 36 - rng() * 14, 39, 65);
          const clearY = clamp(PITCH_H / 2 + (rng() - 0.5) * 26, 12, PITCH_H - 12);
          stats[p.side].clearances += 1;
          kickBallTo(p, clearX, clearY, 20.5 + rng() * 3.5, 2.0 + rng() * 0.9, 'clearance');
          return;
        }
        const pd = dist2(p.x, p.y, bestMate.x, bestMate.y);
        const leadX = bestMate.x + bestMate.vx * 0.28;
        const leadY = bestMate.y + bestMate.vy * 0.28;
        const speed = clamp(9.5 + pd * 0.44, 11, 21.5);
        const loft = pd > 26 ? 1.5 : 0;
        kickBallTo(p, leadX, leadY, speed, loft, 'pass');
        stats[p.side].passes += 1;
        return;
      }

      const passTendency = nearestOppD < 4.2 ? 0.036 : 0.010;
      if (bestMate && rng() < passTendency) {
        const pd = dist2(p.x, p.y, bestMate.x, bestMate.y);
        const leadX = bestMate.x + bestMate.vx * 0.28;
        const leadY = bestMate.y + bestMate.vy * 0.28;
        const speed = clamp(9.0 + pd * 0.44, 10, 21.5);
        const loft = pd > 28 ? 1.4 : 0;
        kickBallTo(p, leadX, leadY, speed, loft, 'pass');
        stats[p.side].passes += 1;
        return;
      }

      // 3. ドリブル（相手ゴール方向へ少し運ぶ）
      const dribTargetX = isHome ? clamp(p.x + 8, 2, PITCH_W - 2) : clamp(p.x - 8, 2, PITCH_W - 2);
      const dribTargetY = clamp(p.y + (PITCH_H / 2 - p.y) * 0.16 + (rng() - 0.5) * 4, 4, PITCH_H - 4);
      movePlayerToward(p, dribTargetX, dribTargetY, 0.82);
      ball.x = p.x + (isHome ? 0.55 : -0.55);
      ball.y = p.y;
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

      if (!halfSwitched && timeSec >= (totalMinutes * 60) / 2) {
        halfSwitched = true;
        goalCelebrationTicks = 0;
        pendingKickoffSide = null;
        goalScorerId = null;
        goalSpot = null;
        outOfBoundsState = null;
        setPieceState = null;
        resetKickoff(allPlayers, ball, 'away');
      }

      // ピッチ外転がり出し余韻フェーズ（ライン上で止めず看板手前まで外へ転がり出てからセットプレーへ移行）
      if (outOfBoundsState) {
        outOfBoundsState.ticks += 1;
        ball.x = clamp(ball.x + ball.vx * DT, -5.8, PITCH_W + 5.8);
        ball.y = clamp(ball.y + ball.vy * DT, -3.2, PITCH_H + 3.2);
        if (ball.z > 0 || ball.vz > 0) {
          ball.z += ball.vz * DT;
          ball.vz -= cfg.ballGravity * DT;
          if (ball.z <= 0) {
            ball.z = 0;
            ball.vz = Math.abs(ball.vz) > 3.2 ? -ball.vz * 0.25 : 0;
          }
          ball.vx *= 0.94;
          ball.vy *= 0.94;
        } else {
          ball.vx *= 0.84;
          ball.vy *= 0.84;
        }
        ball.holderId = null;
        for (const p of allPlayers) {
          p.vx *= 0.65;
          p.vy *= 0.65;
          p.act = 'idle';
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

      // セットプレー待機（キッカーがワープせずボール位置へ走り寄ってから蹴る／投げる）
      if (setPieceState) {
        setPieceState.ticks += 1;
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

        for (const p of allPlayers) {
          if (taker && p.id === taker.id) {
            movePlayerToward(p, setPieceState.x, setPieceState.y, setPieceState.type === 'corner' ? 1.25 : 1.12);
          } else if (p.isGk) {
            const pIsHome = p.side === 'home';
            const gx = pIsHome ? 3.5 : (PITCH_W - 3.5);
            const gy = clamp(PITCH_H / 2 + (setPieceState.y - PITCH_H / 2) * 0.14, GOAL_Y_MIN + 0.8, GOAL_Y_MAX - 0.8);
            movePlayerToward(p, gx, gy, 0.85);
          } else if (setPieceState.type === 'corner') {
            if (p.side === spSide) {
              if (p.role === 'CF' || p.role === 'CB' || p.role === 'LW' || p.role === 'RW') {
                const tx = oppGx - dir * (8.5 + (p.idx % 3) * 2.5);
                const ty = clamp(PITCH_H / 2 + ((p.idx % 5) - 2) * 4.2, 16, PITCH_H - 16);
                movePlayerToward(p, tx, ty, 0.85);
              } else {
                const tx = oppGx - dir * (p.role === 'DM' ? 25 : 19);
                const ty = clamp(p.anchorY, 12, PITCH_H - 12);
                movePlayerToward(p, tx, ty, 0.8);
              }
            } else {
              const tx = oppGx - dir * (7.0 + (p.idx % 4) * 2.4);
              const ty = clamp(PITCH_H / 2 + ((p.idx % 5) - 2) * 4.0, 14, PITCH_H - 14);
              movePlayerToward(p, tx, ty, 0.85);
            }
          } else if (setPieceState.type === 'goal_kick') {
            // ゴールキック時：相手はペナルティエリア外へ下がり、味方はビルドアップ位置へ
            if (p.side !== spSide) {
              const minSafeX = spIsHome ? 21 : 0;
              const maxSafeX = spIsHome ? PITCH_W : (PITCH_W - 21);
              if ((spIsHome && p.x < minSafeX) || (!spIsHome && p.x > maxSafeX)) {
                movePlayerToward(p, spIsHome ? 23 : (PITCH_W - 23), p.y, 0.85);
              } else {
                p.vx *= 0.6;
                p.vy *= 0.6;
                p.act = 'idle';
              }
            } else {
              p.vx *= 0.6;
              p.vy *= 0.6;
              p.act = 'idle';
            }
          } else {
            // スローイン時：相手は6.5m以上離れ、最寄りの味方2人が受けやすい位置へ寄る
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

        const takerDist = taker ? dist2(taker.x, taker.y, setPieceState.x, setPieceState.y) : 0;
        const maxWaitTicks = setPieceState.type === 'corner' ? 14 : 16;
        if (!taker || takerDist <= 1.8 || setPieceState.ticks >= maxWaitTicks) {
          if (taker) {
            if (setPieceState.type === 'corner') {
              // ボックス内中央へ向けてクロスを蹴り込む
              const targetX = oppGx - dir * (9.0 + rng() * 5.0);
              const targetY = clamp(PITCH_H / 2 + (rng() - 0.5) * 14, 18, PITCH_H - 18);
              kickBallTo(taker, targetX, targetY, 21 + rng() * 4, 2.6 + rng() * 1.2, 'pass');
              stats[spSide].passes += 1;
            } else if (setPieceState.type === 'goal_kick') {
              // GKが中盤〜前線または近いDFへ蹴り出す（相手ゴールラインまで突き抜けない初速）
              const mates = (spIsHome ? homePlayers : awayPlayers).filter(m => m.id !== taker.id && !m.isGk);
              const longKick = rng() < 0.45 || mates.length === 0;
              if (longKick) {
                const targetX = spIsHome ? clamp(42 + rng() * 16, 38, 62) : clamp(PITCH_W - 42 - rng() * 16, 43, 67);
                const targetY = clamp(PITCH_H / 2 + (rng() - 0.5) * 26, 12, PITCH_H - 12);
                kickBallTo(taker, targetX, targetY, 20.5 + rng() * 3.5, 2.2 + rng() * 0.9, 'clearance');
                stats[spSide].clearances += 1;
              } else {
                const shortMates = mates.slice().sort((a, b) => dist2(taker.x, taker.y, a.x, a.y) - dist2(taker.x, taker.y, b.x, b.y));
                const tm = shortMates[0];
                const pd = dist2(taker.x, taker.y, tm.x, tm.y);
                kickBallTo(taker, tm.x, tm.y, clamp(9.5 + pd * 0.42, 10.5, 19), 0.4, 'pass');
                stats[spSide].passes += 1;
              }
            } else {
              const mates = (spIsHome ? homePlayers : awayPlayers).filter(m => m.id !== taker.id && !m.isGk);
              const opps = (spIsHome ? awayPlayers : homePlayers).filter(o => !o.isGk);
              let targetMate = null;
              let bestScore = -Infinity;
              for (const m of mates) {
                const d = dist2(taker.x, taker.y, m.x, m.y);
                if (d < 4.0 || d > 28.0) continue;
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
                const sc = Math.min(minOppD, 12) * 2.2 - blocked - Math.abs(d - 10) * 0.45;
                if (sc > bestScore) { bestScore = sc; targetMate = m; }
              }
              if (targetMate) {
                const pd = dist2(taker.x, taker.y, targetMate.x, targetMate.y);
                kickBallTo(taker, targetMate.x, targetMate.y, clamp(13 + pd * 0.35, 13, 20), 0.9, 'pass');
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

      // ゴール余韻・祝福フェーズ（即キックオフへワープさせず2.4秒間ネット揺れ＆祝福を記録）
      if (goalCelebrationTicks > 0) {
        goalCelebrationTicks -= 1;
        if (goalSpot) {
          ball.x = goalSpot.x;
          ball.y = goalSpot.y;
          ball.z = 0;
          ball.vx = 0;
          ball.vy = 0;
          ball.vz = 0;
          ball.holderId = null;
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
            ball: [ball.x, ball.y, ball.z],
            holderId: null,
            p: allPlayers.map(p => [p.x, p.y, p.act])
          });
        }
        if (goalCelebrationTicks === 0 && pendingKickoffSide) {
          resetKickoff(allPlayers, ball, pendingKickoffSide);
          pendingKickoffSide = null;
          goalScorerId = null;
          goalSpot = null;
        }
        continue;
      }

      // クールダウン更新
      for (const p of allPlayers) {
        if (p.kickCooldown > 0) p.kickCooldown = Math.max(0, p.kickCooldown - DT);
        if (p.tackleProtect > 0) p.tackleProtect = Math.max(0, p.tackleProtect - DT);
      }

      const holder = ball.holderId ? playerById.get(ball.holderId) : null;
      const possSide = holder ? holder.side : ball.lastTouchSide;
      if (possSide === 'home' || possSide === 'away') {
        stats[possSide].possTicks += 1;
      }

      // 1. ボール保持者の行動決定
      if (holder) {
        decideHolderAction(holder, minute, timeSec);
      } else {
        // 2. 独立したボール物理の更新
        ball.x += ball.vx * DT;
        ball.y += ball.vy * DT;
        if (ball.z > 0 || ball.vz > 0) {
          ball.z += ball.vz * DT;
          ball.vz -= cfg.ballGravity * DT;
          if (ball.z <= 0) {
            ball.z = 0;
            ball.vz = Math.abs(ball.vz) > 3.8 ? -ball.vz * 0.22 : 0;
          }
          ball.vx *= cfg.ballAirDrag;
          ball.vy *= cfg.ballAirDrag;
        } else {
          ball.vx *= cfg.ballGrassFriction;
          ball.vy *= cfg.ballGrassFriction;
          if (Math.hypot(ball.vx, ball.vy) < 0.25) {
            ball.vx = 0;
            ball.vy = 0;
            ball.inFlight = false;
          }
        }
      }

      // 3. ゴール・アウトオブバウンズ判定
      if (ball.x <= 0 || ball.x >= PITCH_W) {
        const isRightGoal = ball.x >= PITCH_W;
        const scoringSide = isRightGoal ? 'home' : 'away';
        const defendingSide = isRightGoal ? 'away' : 'home';
        const inGoalY = ball.y >= GOAL_Y_MIN && ball.y <= GOAL_Y_MAX;
        const inGoalZ = ball.z <= GOAL_H;
        const isClearanceBall = ball.lastKind === 'clearance';

        if (inGoalY && inGoalZ && !isClearanceBall) {
          const defGk = allPlayers.find(p => p.side === defendingSide && p.isGk);
          // GKが実際に届く範囲(dyGk <= 3.6m かつ ゴールライン付近)のみセーブ判定し、スルー後のワープ跳ね返りを防ぐ
          const dyGk = defGk ? Math.abs(defGk.y - ball.y) : 99;
          const dxGk = defGk ? Math.abs(defGk.x - (isRightGoal ? PITCH_W : 0)) : 99;
          const shotSpeed = Math.hypot(ball.vx, ball.vy);
          const ovrBonus = defGk ? (defGk.ovr - 70) * 0.006 : 0;
          const canReach = Boolean(defGk && dyGk <= 3.6 && dxGk <= 8.5);
          const saveProb = canReach
            ? clamp(0.86 - dyGk * 0.088 - Math.max(0, shotSpeed - 24) * 0.015 + ovrBonus, 0.28, 0.91)
            : 0;
          if (canReach && rng() < saveProb) {
            // GKセーブ（際どいコースや強シュートはコーナーへ弾き出し、正面はキャッチ）
            stats[scoringSide].onTarget += 1;
            const parryToCorner = (dyGk > 1.65 || shotSpeed > 27.5) && rng() < 0.36;
            if (parryToCorner) {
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
              const outDirX = isRightGoal ? 1 : -1;
              const outDirY = ball.y < PITCH_H / 2 ? -1 : 1;
              defGk.y = clamp(ball.y, GOAL_Y_MIN + 0.3, GOAL_Y_MAX - 0.3);
              ball.x = clamp(isRightGoal ? PITCH_W + 0.8 : -0.8, -5.8, PITCH_W + 5.8);
              ball.y = clamp(ball.y + outDirY * 1.4, -3.2, PITCH_H + 3.2);
              ball.vx = outDirX * 5.0;
              ball.vy = outDirY * 4.2;
              ball.vz = 1.2;
              ball.holderId = null;
              ball.lastTouchSide = defendingSide;
              ball.inFlight = false;
              ball.isShot = false;
              events.push({ type: 'save', side: defendingSide, minute, t: timeSec, actorId: defGk.id, actorName: defGk.name, x: defGk.x, y: defGk.y });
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
                  ball: [ball.x, ball.y, ball.z],
                  holderId: null,
                  p: allPlayers.map(p => [p.x, p.y, p.act])
                });
              }
              continue;
            }
            defGk.y = clamp(ball.y, GOAL_Y_MIN + 0.3, GOAL_Y_MAX - 0.3);
            defGk.tackleProtect = 0.9;
            defGk.kickCooldown = 0.6;
            ball.x = defGk.x;
            ball.y = defGk.y;
            ball.z = 0.4;
            ball.holderId = defGk.id;
            ball.lastTouchSide = defendingSide;
            ball.vx = 0;
            ball.vy = 0;
            ball.vz = 0;
            ball.inFlight = false;
            ball.isShot = false;
            events.push({ type: 'save', side: defendingSide, minute, t: timeSec, actorId: defGk.id, actorName: defGk.name, x: defGk.x, y: defGk.y });
          } else {
            // GOAL
            stats[scoringSide].goals += 1;
            stats[scoringSide].onTarget += 1;
            events.push({
              type: 'goal',
              side: scoringSide,
              minute,
              t: timeSec,
              actorId: ball.lastTouchId,
              x: ball.x,
              y: ball.y
            });
            goalCelebrationTicks = Math.max(1, Math.round(2.4 / DT));
            pendingKickoffSide = defendingSide;
            goalScorerId = ball.lastTouchId;
            goalSpot = {
              x: isRightGoal ? PITCH_W + 1.1 : -1.1,
              y: clamp(ball.y, GOAL_Y_MIN + 0.5, GOAL_Y_MAX - 0.5)
            };
            ball.x = goalSpot.x;
            ball.y = goalSpot.y;
            ball.z = 0;
            ball.vx = 0;
            ball.vy = 0;
            ball.vz = 0;
            ball.holderId = null;
            ball.inFlight = false;
            ball.isShot = false;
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
        } else {
          // ゴールライン割れ -> まずピッチ外へ転がり出る余韻を再生してからコーナー／ゴールキックへ
          const isCorner = ball.lastTouchSide === defendingSide;
          const outDirX = isRightGoal ? 1 : -1;
          if (Math.abs(ball.vx) < 4.5) ball.vx = outDirX * 5.2;
          ball.x = clamp(ball.x + outDirX * 0.9, -5.8, PITCH_W + 5.8);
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
              ball: [ball.x, ball.y, ball.z],
              holderId: null,
              p: allPlayers.map(p => [p.x, p.y, p.act])
            });
          }
          continue;
        }
      }
      if (ball.y <= 0 || ball.y >= PITCH_H) {
        // タッチライン割れ -> ピッチ外へしっかり転がり出てからライン際でスローインへ
        const throwSide = ball.lastTouchSide === 'home' ? 'away' : 'home';
        const tx = clamp(ball.x, 3, PITCH_W - 3);
        const isTopOut = ball.y <= 0;
        const ty = isTopOut ? 0.25 : PITCH_H - 0.25;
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
            ball: [ball.x, ball.y, ball.z],
            holderId: null,
            p: allPlayers.map(p => [p.x, p.y, p.act])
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

        const fieldSorted = team
          .filter(p => !p.isGk)
          .slice()
          .sort((a, b) => dist2(a.x, a.y, ball.x, ball.y) - dist2(b.x, b.y, ball.x, ball.y));
        const nearest1 = fieldSorted[0] || null;
        const nearest2 = fieldSorted[1] || null;

        for (const p of team) {
          if (holder && p.id === holder.id) continue;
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
          const inOwnFinalThird = Math.abs(ball.x - ownGx) < 34;
          const inOppFinalThird = Math.abs(ball.x - oppGx) < 34;

          if (!isAtk && nearest1 && p.id === nearest1.id) {
            // 1st DF: ボールへプレス
            movePlayerToward(p, ball.x, ball.y, 0.96);
          } else if (!isAtk && nearest2 && p.id === nearest2.id) {
            // 2nd DF: 自陣ゴールとボールの間をカバー
            const cx = ball.x + (ownGx - ball.x) * 0.25;
            const cy = ball.y + (PITCH_H / 2 - ball.y) * 0.22;
            movePlayerToward(p, cx, cy, 0.88);
          } else if (isAtk && nearest1 && p.id === nearest1.id && !holder) {
            // ルーズボールを追いに行く
            movePlayerToward(p, ball.x, ball.y, 0.98);
          } else if (!isAtk && inOwnFinalThird) {
            // 守備側ファイナルサード密集ブロック（ボックス内〜バイタルをコンパクトに固める）
            const ballSideShiftY = (ball.y - PITCH_H / 2) * 0.34;
            let tx, ty;
            if (p.role === 'CB') {
              tx = ownGx + dir * (8.5 + (p.idx % 2) * 2.2);
              ty = clamp(PITCH_H / 2 + (p.anchorY - PITCH_H / 2) * 0.42 + ballSideShiftY * 0.65, 14, PITCH_H - 14);
            } else if (p.role === 'LB' || p.role === 'RB') {
              tx = ownGx + dir * 11.5;
              ty = clamp(PITCH_H / 2 + (p.anchorY - PITCH_H / 2) * 0.56 + ballSideShiftY * 0.75, 10, PITCH_H - 10);
            } else if (p.role === 'DM' || p.role === 'CM') {
              tx = ownGx + dir * (p.role === 'DM' ? 16.5 : 19.5);
              ty = clamp(PITCH_H / 2 + (p.anchorY - PITCH_H / 2) * 0.52 + ballSideShiftY * 0.85, 12, PITCH_H - 12);
            } else {
              // FW/WGも中盤付近まで戻ってカウンター待機
              tx = ownGx + dir * (p.role === 'CF' ? 38 : 28);
              ty = clamp(PITCH_H / 2 + (p.anchorY - PITCH_H / 2) * 0.72 + ballSideShiftY * 0.4, 8, PITCH_H - 8);
            }
            movePlayerToward(p, tx, ty, 0.86);
          } else if (isAtk && inOppFinalThird) {
            // 攻撃側ファイナルサード密集（ボックス内ニア/ファー/バイタルへ飛び込む）
            const ballIsTop = ball.y < PITCH_H / 2;
            let tx, ty;
            if (p.role === 'CF') {
              tx = oppGx - dir * 9.5;
              ty = clamp(PITCH_H / 2 + (ballIsTop ? 3.5 : -3.5), GOAL_Y_MIN - 4, GOAL_Y_MAX + 4);
            } else if (p.role === 'LW' || p.role === 'RW') {
              const isSameSide = (p.anchorY < PITCH_H / 2) === ballIsTop;
              tx = oppGx - dir * (isSameSide ? 13.5 : 10.5);
              ty = isSameSide
                ? clamp(ballIsTop ? 13 : PITCH_H - 13, 6, PITCH_H - 6)
                : clamp(PITCH_H / 2 + (ballIsTop ? 9.5 : -9.5), 14, PITCH_H - 14);
            } else if (p.role === 'CM') {
              const isNearCm = (p.anchorY < PITCH_H / 2) === ballIsTop;
              tx = oppGx - dir * (isNearCm ? 15.5 : 19.5);
              ty = clamp(PITCH_H / 2 + (p.anchorY - PITCH_H / 2) * 0.55 + (ball.y - PITCH_H / 2) * 0.2, 12, PITCH_H - 12);
            } else if (p.role === 'DM') {
              tx = oppGx - dir * 26;
              ty = clamp(PITCH_H / 2 + (ball.y - PITCH_H / 2) * 0.35, 16, PITCH_H - 16);
            } else if (p.role === 'LB' || p.role === 'RB') {
              tx = oppGx - dir * 29;
              ty = clamp(p.anchorY + (ball.y - PITCH_H / 2) * 0.15, 6, PITCH_H - 6);
            } else {
              // CBはハーフウェイ付近まで押し上げてリスク管理
              tx = oppGx - dir * 44;
              ty = clamp(PITCH_H / 2 + (p.anchorY - PITCH_H / 2) * 0.65, 16, PITCH_H - 16);
            }
            movePlayerToward(p, tx, ty, 0.88);
          } else if (isAtk && (p.role === 'CF' || p.role === 'LW' || p.role === 'RW') && ballXRatio * dir > 0.1) {
            // 前線サポートラン
            const tx = clamp(p.anchorX + ballXRatio * 20, 12, PITCH_W - 12);
            const ty = clamp(p.anchorY + (ball.y - PITCH_H / 2) * 0.25, 6, PITCH_H - 6);
            movePlayerToward(p, tx, ty, 0.82);
          } else {
            // アンカー + ボール位置連動スライド
            const shiftX = ballXRatio * 22 * (isAtk ? 0.88 : 0.72);
            const tx = clamp(p.anchorX + shiftX, 6, PITCH_W - 6);
            const ty = clamp(p.anchorY + (ball.y - PITCH_H / 2) * 0.28, 5, PITCH_H - 5);
            movePlayerToward(p, tx, ty, 0.72);
          }
        }
      }

      // 5. トラップ・インターセプト・タックル判定（GKはハイボールも広くキャッチしてスルーを防ぐ）
      if (!holder) {
        if (ball.z <= 2.7) {
          let taker = null;
          let bestD = Infinity;
          for (const p of allPlayers) {
            if (p.kickCooldown > 0) continue;
            const isGkNonShot = p.isGk && !ball.isShot;
            const maxZ = isGkNonShot ? 2.7 : 1.8;
            if (ball.z > maxZ) continue;
            const reach = isGkNonShot ? 2.8 : cfg.tackleRadius;
            const d = dist2(p.x, p.y, ball.x, ball.y);
            if (d < reach && d < bestD) {
              bestD = d;
              taker = p;
            }
          }
          if (taker) {
            if (ball.lastKind === 'pass' && taker.side === ball.lastTouchSide && taker.id !== ball.lastTouchId) {
              stats[taker.side].passCompleted += 1;
            }
            ball.holderId = taker.id;
            ball.lastTouchSide = taker.side;
            ball.lastTouchId = taker.id;
            ball.vx = 0;
            ball.vy = 0;
            ball.vz = 0;
            ball.inFlight = false;
            ball.isShot = false;
          }
        }
      } else if (!holder.isGk && holder.tackleProtect <= 0) {
        // タックル判定（GK保持中・奪取直後の保護中はタックル不可にしてごちゃつき防止）
        const oppList = holder.side === 'home' ? awayPlayers : homePlayers;
        for (const o of oppList) {
          if (o.kickCooldown > 0 || o.isGk) continue;
          const d = dist2(o.x, o.y, holder.x, holder.y);
          if (d < cfg.tackleRadius) {
            const ovrDiff = (o.ovr - holder.ovr) * 0.0065;
            if (rng() < clamp(cfg.tackleProbBase + ovrDiff, 0.05, 0.48)) {
              holder.kickCooldown = 1.4;
              o.tackleProtect = 0.6;
              ball.holderId = o.id;
              ball.lastTouchSide = o.side;
              ball.lastTouchId = o.id;
              break;
            }
          }
        }
      }

      // 5.5. 選手同士の反発（敵味方の重なり解消・ゴールエリア付近はやや広めに分離）
      for (let i = 0; i < allPlayers.length; i++) {
        const a = allPlayers[i];
        const aInGoalArea = (a.x < 10 || a.x > PITCH_W - 10) && Math.abs(a.y - PITCH_H / 2) < 14;
        for (let j = i + 1; j < allPlayers.length; j++) {
          const b = allPlayers[j];
          const minSep = aInGoalArea ? 2.45 : 2.1;
          const minSepSq = minSep * minSep;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dSq = dx * dx + dy * dy;
          if (dSq > 0.0001 && dSq < minSepSq) {
            const d = Math.sqrt(dSq);
            const push = (minSep - d) * 0.5;
            const nx = dx / d;
            const ny = dy / d;
            a.x = clamp(a.x - nx * push, 1.5, PITCH_W - 1.5);
            a.y = clamp(a.y - ny * push, 1.5, PITCH_H - 1.5);
            b.x = clamp(b.x + nx * push, 1.5, PITCH_W - 1.5);
            b.y = clamp(b.y + ny * push, 1.5, PITCH_H - 1.5);
          }
        }
      }

      // 6. フレーム記録（再生機用）
      if (recordFrames && (tick % cfg.recordFrameEvery === 0)) {
        frames.push({
          t: timeSec,
          min: minute,
          ball: [ball.x, ball.y, ball.z],
          holderId: ball.holderId,
          p: allPlayers.map(p => [p.x, p.y, p.act])
        });
      }
    }

    const totalPoss = Math.max(1, stats.home.possTicks + stats.away.possTicks);
    return {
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
        isBald: app ? Boolean(app.isBald) : false,
        x,
        y,
        vx: (x - px) / dt,
        vy: (y - py) / dt,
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
        vx: (bx - pbx) / dt,
        vy: (by - pby) / dt,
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
