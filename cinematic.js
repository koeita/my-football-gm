// ==========================================================================
// フルスクリーン演出エンジン（cinematic.js）
// 選手獲得・放出・昇格・契約更新・試合終了・優勝・昇降格・就任・スタジアム完成・個人賞等
// ==========================================================================

const CinematicOverlay = (() => {
  const queue = [];
  let current = null;
  let autoTimerId = null;
  let fadeTimerId = null;
  let isClosing = false;
  let keyListener = null;
  let clickListener = null;
  let prevBodyLocked = false;
  let activeStadium3dMounted = false;

  function cleanupCinematicStadium3d(restoreBackgroundMount = false) {
    if (!activeStadium3dMounted) return;
    activeStadium3dMounted = false;
    if (typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer && typeof Stadium3DViewer.unmount === 'function') {
      Stadium3DViewer.unmount();
    }
    if (restoreBackgroundMount && typeof window !== 'undefined' && typeof window.syncActiveStadium3dIfNeeded === 'function') {
      try { window.syncActiveStadium3dIfNeeded(); } catch (_) {}
    }
  }

  function escapeHtml(text) {
    if (typeof escapeCommHtml === 'function') {
      return escapeCommHtml(text);
    }
    return String(text ?? '').replace(/[&<>"']/g, ch => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
    ));
  }

  function hasAnyOpenModal() {
    if (typeof document === 'undefined') return false;
    const overlays = document.querySelectorAll('.modal-overlay, #match-event-modal, #comm-detail-sheet-overlay, #info-popup-modal');
    for (const el of overlays) {
      if (el && el.id !== 'cinematic-overlay' && !el.classList.contains('hidden')) {
        return true;
      }
    }
    return false;
  }

  function clearTimers() {
    if (autoTimerId) {
      clearTimeout(autoTimerId);
      autoTimerId = null;
    }
    if (fadeTimerId) {
      clearTimeout(fadeTimerId);
      fadeTimerId = null;
    }
  }

  function detachListeners(overlay) {
    if (typeof document !== 'undefined' && keyListener) {
      document.removeEventListener('keydown', keyListener, true);
      keyListener = null;
    }
    if (overlay && clickListener) {
      overlay.removeEventListener('click', clickListener);
      clickListener = null;
    }
  }

  function prefersReducedMotion() {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {
      return false;
    }
  }

  function canPlay(tier = 'normal') {
    if (typeof document === 'undefined') return false;
    if (typeof isFastForwardingSeason !== 'undefined' && isFastForwardingSeason) {
      return false;
    }
    if (typeof gameState !== 'undefined' && gameState && gameState._suppressCinematics) {
      return false;
    }
    const mode = (typeof appSettings !== 'undefined' && appSettings && appSettings.cinematicMode)
      ? appSettings.cinematicMode
      : 'all';
    if (mode === 'off') return false;
    if (mode === 'major' && tier !== 'major') return false;
    return true;
  }

  function renderEmblem(club, size = 56) {
    if (!club || typeof getClubEmblemSvg !== 'function') return '';
    return getClubEmblemSvg(club, size, 'cinematic-emblem');
  }

  function resolveTrophyImagePath(trophyType = 'league') {
    const t = String(trophyType || 'league').toLowerCase();
    if (t === 'euro_ect' || t.includes('ect')) return 'assets/images/trophies/trophy_euro_ect.webp';
    if (t === 'euro_epc' || t === 'euro_ecs' || t === 'euro' || t.includes('epc') || t.includes('ecs')) {
      return 'assets/images/trophies/trophy_euro_epc.webp';
    }
    if (t === 'cup' || t.includes('cup') || t.includes('eft')) return 'assets/images/trophies/trophy_cup_domestic.webp';
    if (t === 'league_d2' || t === 'd2' || t.includes('eng-d2')) return 'assets/images/trophies/trophy_league_d2.webp';
    if (t === 'league_d34' || t === 'league_d3' || t === 'league_d4' || t === 'd3' || t === 'd4' || t.includes('eng-d3') || t.includes('eng-d4')) {
      return 'assets/images/trophies/trophy_league_d34.webp';
    }
    return 'assets/images/trophies/trophy_league_d1.webp';
  }

  function resolveAwardImagePath(code = 'MVP', label = '') {
    const c = String(code || '').toUpperCase();
    const l = String(label || '');
    if (c === 'TOP_SCORER' || l.includes('得点王')) return 'assets/images/trophies/award_top_scorer.webp';
    if (c === 'TOP_ASSISTER' || l.includes('アシスト')) return 'assets/images/trophies/award_top_assister.webp';
    if (c === 'BEST_GK' || l.includes('最優秀GK')) return 'assets/images/trophies/award_best_gk.webp';
    if (c === 'YOUNG_PLAYER' || l.includes('若手')) return 'assets/images/trophies/award_young_player.webp';
    if (c === 'BEST_MANAGER' || l.includes('最優秀監督')) return 'assets/images/trophies/award_best_manager.webp';
    return 'assets/images/trophies/award_mvp.webp';
  }

  function buildTrophySvg(trophyType = 'league') {
    const src = resolveTrophyImagePath(trophyType);
    return `<img class="cinematic-trophy-img" src="${src}" alt="優勝トロフィー" width="104" height="104" loading="eager" decoding="async" />`;
  }

  function buildMediaHtml(cfg) {
    const type = cfg.type || '';
    if (type === 'big_match_kickoff') {
      const hEmblem = renderEmblem(cfg.club, 68);
      const aEmblem = renderEmblem(cfg.awayClub, 68);
      const hName = cfg.club ? escapeHtml(cfg.club.name) : 'HOME';
      const aName = cfg.awayClub ? escapeHtml(cfg.awayClub.name) : 'AWAY';
      return `
        <div class="cinematic-matchup-stage">
          <div class="cinematic-scoreboard is-kickoff-hero">
            <div class="cinematic-score-side ${cfg.club && cfg.club.isPlayer ? 'is-player' : ''}">
              <div class="cinematic-emblem-wrap">${hEmblem}</div>
              <div class="cinematic-score-team">${hName}</div>
            </div>
            <div class="cinematic-score-center">
              <div class="cinematic-matchup-vs mono">VS</div>
            </div>
            <div class="cinematic-score-side ${cfg.awayClub && cfg.awayClub.isPlayer ? 'is-player' : ''}">
              <div class="cinematic-emblem-wrap">${aEmblem}</div>
              <div class="cinematic-score-team">${aName}</div>
            </div>
          </div>
        </div>
      `;
    }

    if (type === 'match_fulltime' && cfg.score) {
      const hEmblem = renderEmblem(cfg.club, 52);
      const aEmblem = renderEmblem(cfg.awayClub, 52);
      const hName = cfg.club ? escapeHtml(cfg.club.name) : 'HOME';
      const aName = cfg.awayClub ? escapeHtml(cfg.awayClub.name) : 'AWAY';
      const etLine = cfg.score.isExtraTime
        ? `<div class="cinematic-pk-note mono">AET${(cfg.score.ftHome != null && cfg.score.ftAway != null) ? ` (90分 ${cfg.score.ftHome}-${cfg.score.ftAway})` : ''}</div>`
        : '';
      const pkLine = (cfg.score.pkHome != null && cfg.score.pkAway != null)
        ? `<div class="cinematic-pk-note mono">PK ${cfg.score.pkHome} - ${cfg.score.pkAway}</div>`
        : '';
      return `
        <div class="cinematic-scoreboard">
          <div class="cinematic-score-side ${cfg.club && cfg.club.isPlayer ? 'is-player' : ''}">
            <div class="cinematic-emblem-wrap">${hEmblem}</div>
            <div class="cinematic-score-team">${hName}</div>
          </div>
          <div class="cinematic-score-center">
            <div class="cinematic-score-nums mono">${cfg.score.home}<span>-</span>${cfg.score.away}</div>
            ${etLine}
            ${pkLine}
          </div>
          <div class="cinematic-score-side ${cfg.awayClub && cfg.awayClub.isPlayer ? 'is-player' : ''}">
            <div class="cinematic-emblem-wrap">${aEmblem}</div>
            <div class="cinematic-score-team">${aName}</div>
          </div>
        </div>
      `;
    }

    if (type === 'stadium_inauguration') {
      const canUse3d = typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer
        && (!Stadium3DViewer.is3dEnabledBySettings || Stadium3DViewer.is3dEnabledBySettings())
        && (typeof window === 'undefined' || !window.location || window.location.protocol !== 'file:');
      if (!canUse3d && cfg.stadiumId && typeof getStadiumIllustrationSvg === 'function') {
        const stSvg = getStadiumIllustrationSvg(cfg.stadiumId, cfg.club, cfg.stadiumLv || 1, false);
        return `<div class="cinematic-stadium-stage">${stSvg}</div>`;
      }
      return cfg.club
        ? `<div class="cinematic-media-pair"><div class="cinematic-emblem-wrap">${renderEmblem(cfg.club, 68)}</div></div>`
        : '';
    }

    if (type === 'trophy_championship') {
      return `
        <div class="cinematic-media-pair">
          <div class="cinematic-trophy-wrap">${buildTrophySvg(cfg.trophyType || 'league')}</div>
          ${cfg.club ? `<div class="cinematic-emblem-wrap">${renderEmblem(cfg.club, 56)}</div>` : ''}
        </div>
      `;
    }

    if (type === 'player_signing' && cfg.isMarqueeSigning) {
      const avatarHtml = (cfg.player && typeof getPlayerAvatarHtml === 'function')
        ? `<div class="cinematic-avatar-frame">${getPlayerAvatarHtml(cfg.player, cfg.club, 'cinematic-avatar', 96)}</div>`
        : '';
      const emblemHtml = cfg.club
        ? `<div class="cinematic-emblem-wrap">${renderEmblem(cfg.club, 56)}</div>`
        : '';
      const resolvedNum = cfg.squadNumber || (cfg.player && cfg.player.squadNumber) || null;
      const numText = resolvedNum ? `#${escapeHtml(String(resolvedNum))}` : 'NEW';
      const kitHtml = (cfg.club && typeof buildClubUniformSvg === 'function')
        ? `<div class="cinematic-marquee-kit-wrap">${buildClubUniformSvg(cfg.club, cfg.player || {}, { overrideNumber: resolvedNum || 'NEW', width: 102, height: 112, extraClass: 'cinematic-marquee-kit' })}</div>`
        : `<div class="cinematic-marquee-num mono">${numText}</div>`;
      const sigSvg = `
        <svg class="cinematic-signature-svg" viewBox="0 0 220 34" width="200" height="30" aria-hidden="true">
          <path class="cinematic-signature-path" d="M12 24 C28 6, 36 30, 50 14 C58 6, 62 24, 76 18 C92 12, 100 8, 114 20 C128 30, 146 8, 168 18 C182 24, 196 14, 210 16" fill="none" stroke="#f1c40f" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>`;
      return `
        <div class="cinematic-marquee-stage">
          <div class="cinematic-media-pair">
            ${emblemHtml}
            ${avatarHtml}
            ${kitHtml}
          </div>
          <div class="cinematic-signature-wrap">${sigSvg}</div>
        </div>
      `;
    }

    const avatarHtml = (cfg.player && typeof getPlayerAvatarHtml === 'function')
      ? `<div class="cinematic-avatar-frame">${getPlayerAvatarHtml(cfg.player, cfg.club, 'cinematic-avatar', 96)}</div>`
      : '';
    const emblemHtml = (cfg.club && type !== 'player_departure')
      ? `<div class="cinematic-emblem-wrap">${renderEmblem(cfg.club, avatarHtml ? 46 : 64)}</div>`
      : '';
    const signingKitHtml = (type === 'player_signing' && cfg.club && (cfg.squadNumber || (cfg.player && cfg.player.squadNumber)) && typeof buildClubUniformSvg === 'function')
      ? `<div class="cinematic-signing-kit-wrap">${buildClubUniformSvg(cfg.club, cfg.player || {}, { overrideNumber: cfg.squadNumber || cfg.player.squadNumber, width: 72, height: 80, extraClass: 'cinematic-signing-kit' })}</div>`
      : '';
    const awardIconHtml = (type === 'individual_award' || (type === 'season_digest' && cfg.awardCode))
      ? `<div class="cinematic-award-icon-wrap"><img class="cinematic-award-img" src="${resolveAwardImagePath(cfg.awardCode || 'MVP', cfg.eyebrow || cfg.title || '')}" alt="個人賞トロフィー" width="76" height="76" loading="eager" decoding="async" /></div>`
      : '';
    const milestoneTagHtml = (type === 'player_milestone' && cfg.milestoneTag)
      ? `<div class="cinematic-milestone-tag mono">${escapeHtml(cfg.milestoneTag)}</div>`
      : '';
    const retiredNumHtml = (type === 'legend_retirement' && cfg.retiredNum)
      ? `<div class="cinematic-retired-num mono">#${escapeHtml(String(cfg.retiredNum))}</div>`
      : '';
    const closedTagHtml = (type === 'deadline_closed')
      ? `<div class="cinematic-milestone-tag mono">WINDOW CLOSED</div>`
      : '';
    const digestRankHtml = (type === 'season_digest' && cfg.digestRank)
      ? `<div class="cinematic-digest-rank mono">${escapeHtml(String(cfg.digestRank))}</div>`
      : '';
    const digestBadgeHtml = (type === 'season_digest' && cfg.digestBadge)
      ? `<div class="cinematic-milestone-tag mono">${escapeHtml(String(cfg.digestBadge))}</div>`
      : '';

    const pairHtml = `${awardIconHtml}${milestoneTagHtml}${retiredNumHtml}${closedTagHtml}${digestRankHtml}${digestBadgeHtml}${avatarHtml}${signingKitHtml}${emblemHtml}`;
    if (!pairHtml) return '';

    if (type === 'season_digest' && cfg.digestStep) {
      const stepHtml = `<div class="cinematic-digest-step mono">${escapeHtml(String(cfg.digestStep))}</div>`;
      return `<div class="cinematic-digest-media-col">${stepHtml}<div class="cinematic-media-pair">${pairHtml}</div></div>`;
    }

    return `<div class="cinematic-media-pair">${pairHtml}</div>`;
  }

  function buildConfettiHtml(enabled) {
    if (!enabled || prefersReducedMotion()) return '';
    const pieces = [];
    for (let i = 0; i < 20; i++) {
      const left = ((i * 19 + 7) % 94) + 3;
      const delay = ((i % 7) * 0.11).toFixed(2);
      const dur = (1.9 + (i % 5) * 0.25).toFixed(2);
      const toneClass = i % 3 === 0 ? 'is-gold' : (i % 3 === 1 ? 'is-green' : 'is-silver');
      pieces.push(`<span class="cinematic-confetti-piece ${toneClass}" style="left:${left}%; animation-delay:${delay}s; animation-duration:${dur}s;"></span>`);
    }
    return `<div class="cinematic-confetti-layer" aria-hidden="true">${pieces.join('')}</div>`;
  }

  function resolveCinematicBgImageUrl(cfg) {
    if (!cfg) return '';
    if (cfg.bgImage) return cfg.bgImage;
    const type = cfg.type || '';
    if (['player_signing', 'contract_renewal', 'manager_appointed', 'sponsor_deal', 'youth_promotion', 'player_breakthrough'].includes(type)) {
      return 'assets/images/ui/cin_signing_bg.webp';
    }
    if (['trophy_championship', 'individual_award', 'season_digest', 'division_change'].includes(type)) {
      return 'assets/images/ui/cin_trophy_bg.webp';
    }
    if (type === 'deadline_closed') {
      return 'assets/images/ui/cin_deadline_bg.webp';
    }
    if (type === 'stadium_inauguration' && cfg.stadiumId) {
      return `assets/images/stadiums/${cfg.stadiumId}.webp`;
    }
    if (['big_match_kickoff', 'match_fulltime', 'legend_retirement', 'player_milestone', 'player_departure'].includes(type)) {
      return 'assets/images/ui/cin_tunnel_bg.webp';
    }
    return '';
  }

  function buildOverlayHtml(cfg) {
    const mediaHtml = buildMediaHtml(cfg);
    const bgUrl = resolveCinematicBgImageUrl(cfg);
    const bgPhotoHtml = bgUrl
      ? `<div class="cinematic-bg-photo" style="background-image: url('${escapeHtml(bgUrl)}');" aria-hidden="true"></div>`
      : '';
    const isBg3dType = cfg.type === 'big_match_kickoff' || cfg.type === 'stadium_inauguration';
    const bg3dMode = cfg.type === 'stadium_inauguration' ? 'inauguration' : 'kickoff';
    const bg3dHtml = (isBg3dType && cfg.stadiumId)
      ? `<div class="cinematic-bg-3d-stage" data-cin-stadium-stage="${bg3dMode}" aria-hidden="true"><div class="stadium-3d-mount" data-stadium-3d-mount></div></div>`
      : '';
    const metricsList = Array.isArray(cfg.metrics) ? cfg.metrics.slice(0, 3) : [];
    const metricsHtml = metricsList.length > 0
      ? `<div class="cinematic-metrics" data-count="${metricsList.length}">${metricsList.map(m => {
        const toneCls = m.tone ? `tone-${escapeHtml(m.tone)}` : '';
        return `
          <div class="cinematic-metric-item">
            <span class="cinematic-metric-label">${escapeHtml(m.label)}</span>
            <span class="cinematic-metric-value mono ${toneCls}">${escapeHtml(m.value)}</span>
          </div>
        `;
      }).join('')}</div>`
      : '';

    const subHtml = cfg.subtitle
      ? `<div class="cinematic-subtitle">${escapeHtml(cfg.subtitle)}</div>`
      : '';
    let titleHtml = '';
    if (cfg.type !== 'big_match_kickoff' && cfg.title) {
      const rawTitle = String(cfg.title);
      const inaugMatch = cfg.type === 'stadium_inauguration' ? rawTitle.match(/^(.+?)\s+(完成)$/) : null;
      if (inaugMatch) {
        titleHtml = `<h2 class="cinematic-title is-stadium-inauguration"><span class="cinematic-title-main">${escapeHtml(inaugMatch[1])}</span> <span class="cinematic-title-suffix">${escapeHtml(inaugMatch[2])}</span></h2>`;
      } else {
        titleHtml = `<h2 class="cinematic-title">${escapeHtml(rawTitle)}</h2>`;
      }
    }

    return `
      ${bgPhotoHtml}
      ${bg3dHtml}
      ${buildConfettiHtml(Boolean(cfg.confetti))}
      <div class="cinematic-backdrop" aria-hidden="true"></div>
      <div class="cinematic-band" aria-hidden="true"></div>
      <div class="cinematic-stage">
        <div class="cinematic-eyebrow mono">${escapeHtml(cfg.eyebrow || '')}</div>
        ${mediaHtml}
        ${titleHtml}
        ${subHtml}
        ${metricsHtml}
        <div class="cinematic-skip-hint">タップまたはキーでスキップ</div>
      </div>
    `;
  }

  function finishCurrent() {
    const overlay = typeof document !== 'undefined' ? document.getElementById('cinematic-overlay') : null;
    clearTimers();
    detachListeners(overlay);

    const finished = current;
    current = null;
    isClosing = false;

    if (queue.length > 0) {
      cleanupCinematicStadium3d(false);
      if (finished && typeof finished.onComplete === 'function') {
        try { finished.onComplete(); } catch (e) {}
      }
      _playNext();
      return;
    }

    cleanupCinematicStadium3d(true);

    if (overlay) {
      overlay.classList.add('hidden');
      overlay.classList.remove('is-entering', 'is-leaving');
      overlay.removeAttribute('data-theme');
      overlay.innerHTML = '';
    }

    if (!prevBodyLocked && !hasAnyOpenModal() && typeof setBodyModalLock === 'function') {
      setBodyModalLock(false);
    }

    if (finished && typeof finished.onComplete === 'function') {
      try { finished.onComplete(); } catch (e) {}
    }
    if (typeof flushNextGmModalOrUnlock === 'function') {
      flushNextGmModalOrUnlock();
    }
  }

  function skip() {
    if (!current || isClosing) return;
    isClosing = true;
    clearTimers();

    const overlay = typeof document !== 'undefined' ? document.getElementById('cinematic-overlay') : null;
    if (!overlay) {
      finishCurrent();
      return;
    }
    overlay.classList.remove('is-entering');
    overlay.classList.add('is-leaving');
    fadeTimerId = setTimeout(finishCurrent, 220);
  }

  function clear() {
    queue.length = 0;
    const overlay = typeof document !== 'undefined' ? document.getElementById('cinematic-overlay') : null;
    clearTimers();
    detachListeners(overlay);
    const active = current;
    current = null;
    isClosing = false;
    cleanupCinematicStadium3d(true);
    if (overlay) {
      overlay.classList.add('hidden');
      overlay.classList.remove('is-entering', 'is-leaving');
      overlay.removeAttribute('data-theme');
      overlay.innerHTML = '';
    }
    if (!prevBodyLocked && !hasAnyOpenModal() && typeof setBodyModalLock === 'function') {
      setBodyModalLock(false);
    }
    if (active && typeof active.onComplete === 'function') {
      try { active.onComplete(); } catch (e) {}
    }
  }

  function _playNext() {
    if (current || queue.length === 0) return;
    const entry = queue.shift();
    const overlay = typeof document !== 'undefined' ? document.getElementById('cinematic-overlay') : null;
    if (!overlay) {
      if (typeof entry.onComplete === 'function') entry.onComplete();
      if (queue.length > 0) _playNext();
      return;
    }

    const wasOpenBefore = !overlay.classList.contains('hidden');
    if (!wasOpenBefore) {
      prevBodyLocked = Boolean(document.body && (document.body.classList.contains('modal-open') || document.body.classList.contains('modal-locked')));
    }

    current = entry;
    isClosing = false;
    clearTimers();
    detachListeners(overlay);

    const cfg = entry.config || {};
    overlay.setAttribute('data-theme', cfg.theme || 'green');
    overlay.innerHTML = buildOverlayHtml(cfg);
    overlay.classList.remove('hidden', 'is-leaving');
    void overlay.offsetWidth;
    overlay.classList.add('is-entering');

    if (typeof setBodyModalLock === 'function') {
      setBodyModalLock(true);
    }
    if (typeof renderAvatarCanvases === 'function') {
      renderAvatarCanvases(overlay);
    }

    if (cfg.sfx && typeof SoundEngine !== 'undefined' && SoundEngine && typeof SoundEngine.playSfx === 'function') {
      SoundEngine.playSfx(cfg.sfx);
    }

    clickListener = (e) => {
      e.preventDefault();
      e.stopPropagation();
      skip();
    };
    overlay.addEventListener('click', clickListener);

    keyListener = (e) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        skip();
      }
    };
    document.addEventListener('keydown', keyListener, true);

    const rawDur = Math.max(800, Number(cfg.durationMs) || 2400);
    const dur = prefersReducedMotion() ? Math.min(rawDur, 1100) : rawDur;

    if ((cfg.type === 'stadium_inauguration' || cfg.type === 'big_match_kickoff') && cfg.stadiumId && typeof Stadium3DViewer !== 'undefined' && Stadium3DViewer && typeof Stadium3DViewer.mount === 'function') {
      const stageEl = overlay.querySelector('[data-cin-stadium-stage]');
      if (stageEl && (!Stadium3DViewer.is3dEnabledBySettings || Stadium3DViewer.is3dEnabledBySettings())) {
        const clubObj = cfg.club || {};
        activeStadium3dMounted = true;
        Stadium3DViewer.mount(stageEl, {
          mode: cfg.type === 'stadium_inauguration' ? 'inauguration' : 'kickoff',
          stadiumId: cfg.stadiumId,
          clubName: clubObj.name || '',
          sponsorNames: Array.isArray(cfg.sponsorNames) ? cfg.sponsorNames : [],
          primaryColor: clubObj.primaryColor || '#2ecc71',
          secondaryColor: clubObj.secondaryColor || '#f39c12',
          stadiumLv: cfg.stadiumLv || 1,
          durationMs: dur
        }).then((ok) => {
          if (!ok && (!current || current.config === cfg)) {
            activeStadium3dMounted = false;
          }
        }).catch(() => {
          activeStadium3dMounted = false;
        });
      }
    }

    autoTimerId = setTimeout(skip, dur);
  }

  function enqueue(config, onComplete = null) {
    if (!config) {
      if (typeof onComplete === 'function') onComplete();
      return false;
    }
    if (!canPlay(config.tier || 'normal')) {
      if (typeof onComplete === 'function') onComplete();
      return false;
    }
    const overlay = typeof document !== 'undefined' ? document.getElementById('cinematic-overlay') : null;
    if (!overlay) {
      if (typeof onComplete === 'function') onComplete();
      return false;
    }
    queue.push({ config, onComplete });
    if (!current) {
      _playNext();
    }
    return true;
  }

  function isActive() {
    return Boolean(current);
  }

  return {
    enqueue,
    skip,
    clear,
    canPlay,
    isActive,
    resolveTrophyImagePath,
    resolveAwardImagePath
  };
})();
