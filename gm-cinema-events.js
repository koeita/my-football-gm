// ==========================================================================
// 汎用フルスクリーン・シネマティックイベント統合モジュール (gm-cinema-events.js)
// 案A: 節目の3D記者会見 / 案B: シーズン・エピローグ＆移籍就任 / 案C: 大型契約サイン / 案D: 理事会緊急招集＆短期公約
// ==========================================================================
(function (global) {
  'use strict';

  const CE_BG_MAP = {
    night: 'assets/images/ui/cin_deadline_bg.webp',
    boardroom: 'assets/images/ui/event_boardroom.webp',
    signing: 'assets/images/ui/cin_signing_bg.webp',
    morning: 'assets/images/ui/prologue_morning_press.webp',
    stadium: 'assets/images/ui/title_bg.webp'
  };

  let _state = null;
  let _seqCounter = 0;
  let _eventsBound = false;
  let _streamTimer = null;
  let _streamDone = true;
  let _activeBgSlot = 'a';
  let _currentBgUrl = '';
  let _ambientRaf = null;
  let _ambientMode = 'off';

  function escHtml(v) {
    if (typeof escapeCommHtml === 'function') return escapeCommHtml(v);
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function cleanLabel(raw) {
    return String(raw || '')
      .replace(/（[^）]*）/g, '')
      .replace(/\([^)]*\)/g, '')
      .replace(/[「」【】\[\]]/g, '')
      .trim();
  }

  function getDivCodeSafe() {
    if (typeof getDivisionCode === 'function' && typeof gameState !== 'undefined') {
      const div = typeof getPlayerDivision === 'function' ? getPlayerDivision() : (gameState.playerDivision || 'd1');
      return getDivisionCode(div);
    }
    return 'ENG-D1';
  }

  function getDateTextSafe() {
    if (typeof getJournalDateString === 'function') {
      const d = getJournalDateString();
      if (d) return d;
    }
    if (typeof gameState !== 'undefined' && gameState.season) {
      return `Season ${gameState.season}`;
    }
    return '2026/07/01';
  }

  function clearStream() {
    if (_streamTimer) {
      clearTimeout(_streamTimer);
      _streamTimer = null;
    }
  }

  function completeStreamNow() {
    clearStream();
    _streamDone = true;
    const el = document.getElementById('gm-ce-stream-text');
    if (el) {
      el.querySelectorAll('.gm-stream-ch').forEach(sp => sp.classList.add('is-shown'));
    }
    const tapEl = document.getElementById('gm-ce-tap-hint');
    if (tapEl) {
      tapEl.textContent = 'TAP';
      tapEl.classList.add('is-ready');
    }
  }

  function startStream(fullText) {
    clearStream();
    const text = String(fullText || '');
    const el = document.getElementById('gm-ce-stream-text');
    if (!el) {
      _streamDone = true;
      return;
    }
    const chars = Array.from(text);
    el.innerHTML = chars.map(ch => `<span class="gm-stream-ch">${escHtml(ch)}</span>`).join('');
    const spans = Array.from(el.querySelectorAll('.gm-stream-ch'));

    const reduced = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || chars.length === 0) {
      completeStreamNow();
      return;
    }

    _streamDone = false;
    const tapEl = document.getElementById('gm-ce-tap-hint');
    if (tapEl) {
      tapEl.textContent = '';
      tapEl.classList.remove('is-ready');
    }

    let idx = 0;
    const step = () => {
      if (!el.isConnected || !_state) {
        clearStream();
        _streamDone = true;
        return;
      }
      const chunk = chars[idx] === '。' || chars[idx] === '、' ? 1 : 2;
      const nextIdx = Math.min(chars.length, idx + chunk);
      for (let i = idx; i < nextIdx; i++) {
        if (spans[i]) spans[i].classList.add('is-shown');
      }
      idx = nextIdx;
      if (idx >= chars.length) {
        _streamDone = true;
        _streamTimer = null;
        const tEl = document.getElementById('gm-ce-tap-hint');
        if (tEl) {
          tEl.textContent = 'TAP';
          tEl.classList.add('is-ready');
        }
        return;
      }
      const lastCh = chars[idx - 1];
      const delay = lastCh === '。' ? 130 : (lastCh === '、' || lastCh === '―' ? 68 : 20);
      _streamTimer = setTimeout(step, delay);
    };
    _streamTimer = setTimeout(step, 90);
  }

  function setBackground(bgKey) {
    const nextUrl = CE_BG_MAP[bgKey] || '';
    const layerA = document.getElementById('gm-ce-bg-a');
    const layerB = document.getElementById('gm-ce-bg-b');
    if (!layerA || !layerB) return;
    if (!nextUrl) {
      _currentBgUrl = '';
      layerA.classList.remove('is-active');
      layerB.classList.remove('is-active');
      return;
    }
    if (_currentBgUrl === nextUrl) return;
    _currentBgUrl = nextUrl;
    const incoming = _activeBgSlot === 'a' ? layerB : layerA;
    const outgoing = _activeBgSlot === 'a' ? layerA : layerB;
    _activeBgSlot = _activeBgSlot === 'a' ? 'b' : 'a';
    incoming.style.transition = 'none';
    incoming.style.backgroundImage = `url("${nextUrl}")`;
    incoming.classList.remove('is-active');
    void incoming.offsetWidth;
    incoming.style.transition = '';
    incoming.classList.add('is-active');
    outgoing.classList.remove('is-active');
  }

  function triggerScreenFlash() {
    const veil = document.getElementById('gm-ce-flash-veil');
    if (!veil) return;
    veil.classList.add('is-flashing');
    setTimeout(() => veil.classList.remove('is-flashing'), 60);
    if (typeof SoundEngine !== 'undefined' && SoundEngine && typeof SoundEngine.playCameraShutter === 'function') {
      SoundEngine.playCameraShutter(2);
    }
  }

  function startAmbient(mode) {
    _ambientMode = mode || 'off';
    const canvas = document.getElementById('gm-ce-ambient-canvas');
    if (!canvas) return;
    if (_ambientMode === 'off') {
      stopAmbient();
      return;
    }
    if (_ambientRaf) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const particles = Array.from({ length: 38 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      len: 0.024 + Math.random() * 0.04,
      spd: 0.006 + Math.random() * 0.011,
      r: 0.8 + Math.random() * 1.5,
      alpha: 0.08 + Math.random() * 0.16,
      phase: i * 0.7
    }));

    const loop = (ts) => {
      if (!_state || _ambientMode === 'off') {
        _ambientRaf = null;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        return;
      }
      const w = canvas.clientWidth || window.innerWidth || 375;
      const h = canvas.clientHeight || window.innerHeight || 812;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.clearRect(0, 0, w, h);
      if (_ambientMode === 'rain') {
        ctx.strokeStyle = 'rgba(186, 214, 245, 0.16)';
        ctx.lineWidth = 1;
        for (const p of particles) {
          p.y += p.spd * 1.35;
          p.x -= p.spd * 0.14;
          if (p.y > 1.05) { p.y = -0.05; p.x = Math.random(); }
          if (p.x < -0.05) p.x = 1.02;
          ctx.beginPath();
          ctx.moveTo(p.x * w, p.y * h);
          ctx.lineTo((p.x - 0.008) * w, (p.y + p.len) * h);
          ctx.stroke();
        }
      } else {
        const t = ts * 0.001;
        for (const p of particles) {
          p.y -= p.spd * 0.08;
          if (p.y < -0.03) { p.y = 1.03; p.x = Math.random(); }
          const dx = p.x * w + Math.sin(t * 0.7 + p.phase) * 10;
          ctx.fillStyle = `rgba(210, 232, 255, ${p.alpha})`;
          ctx.beginPath();
          ctx.arc(dx, p.y * h, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      _ambientRaf = requestAnimationFrame(loop);
    };
    _ambientRaf = requestAnimationFrame(loop);
  }

  function stopAmbient() {
    _ambientMode = 'off';
    if (_ambientRaf) {
      cancelAnimationFrame(_ambientRaf);
      _ambientRaf = null;
    }
    const canvas = document.getElementById('gm-ce-ambient-canvas');
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  function sync3DStage(step) {
    const mountEl = document.getElementById('gm-ce-press-3d-mount');
    if (!mountEl) return;
    if (!step || step.type !== 'press3d') {
      mountEl.classList.add('hidden');
      if (typeof GmPress3D !== 'undefined' && typeof GmPress3D.unmount === 'function') {
        GmPress3D.unmount();
      }
      return;
    }
    mountEl.classList.remove('hidden');
    if (typeof GmPress3D !== 'undefined') {
      const club = step.club || (typeof getPlayerClub === 'function' ? getPlayerClub() : null);
      const gmName = (typeof gameState !== 'undefined' && gameState.gmName) || 'L. Vance';
      if (!GmPress3D.isMounted()) {
        GmPress3D.mount(mountEl, {
          club,
          gmName,
          divCode: step.divCode || getDivCodeSafe(),
          mood: step.mood || 'normal',
          questionIndex: step.questionIndex || 0
        });
      } else {
        GmPress3D.focusQuestion(step.questionIndex || 0, {
          flash: true,
          flashCount: step.mood === 'celebration' ? 9 : 5
        });
      }
    }
  }

  function closeSequence() {
    clearStream();
    stopAmbient();
    if (typeof GmPress3D !== 'undefined' && typeof GmPress3D.unmount === 'function') {
      GmPress3D.unmount();
    }
    const modal = document.getElementById('gm-cinema-event-modal');
    if (modal) modal.classList.add('hidden');
    const cb = _state && typeof _state.onClose === 'function' ? _state.onClose : null;
    _state = null;

    if (typeof flushNextGmModalOrUnlock === 'function') {
      flushNextGmModalOrUnlock();
    } else if (typeof setBodyModalLock === 'function') {
      setBodyModalLock(false);
    }
    if (typeof renderAll === 'function') renderAll();
    if (typeof saveGameToStorage === 'function') saveGameToStorage(false);
    if (cb) setTimeout(() => cb(), 0);
  }

  function buildOfficialContractHtml(opts = {}) {
    const docLabel = opts.docLabel || 'OFFICIAL CONTRACT';
    const docCode = opts.docCode || `DOC-${String(opts.dateText || getDateTextSafe()).replace(/[^0-9]/g, '').slice(0, 8) || '20260701'}`;
    const clubName = opts.clubName || '';
    const divCode = opts.divCode || getDivCodeSafe();
    const dateText = String(opts.dateText || getDateTextSafe()).replace(/\//g, '.');
    const title = opts.title || '公式契約書';
    const partySubtitle = opts.partySubtitle || `${clubName} · ${divCode}`;
    const avatarHtml = opts.avatarHtml || '';
    const rows = Array.isArray(opts.rows) ? opts.rows : [];
    const note = opts.note || '';
    const clubSealText = opts.clubSealText || 'OFFICIAL';
    const signerLabel = opts.signerLabel || '署名';
    const signerName = opts.signerName || 'L. Vance';
    const signatureBoxId = opts.signatureBoxId || 'gm-ce-signature-box';

    const articlesHtml = rows.map((r, i) => `
      <div class="gm-ct-article-row">
        <span class="gm-ct-art-no mono">第${i + 1}条</span>
        <span class="gm-ct-art-label">${escHtml(r.label)}</span>
        <span class="gm-ct-art-val mono ${r.accent ? 'is-accent' : ''}">${escHtml(r.value)}</span>
      </div>
    `).join('');

    return `
      <article class="gm-contract-document" aria-label="公式契約書">
        <header class="gm-ct-letterhead">
          <div class="gm-ct-lh-left">
            <span class="gm-ct-doc-type mono">${escHtml(docLabel)}</span>
            <span class="gm-ct-club-line">${escHtml(partySubtitle)}</span>
          </div>
          <div class="gm-ct-lh-right mono">
            <span>${escHtml(docCode)}</span>
            <span>${escHtml(dateText)}</span>
          </div>
        </header>

        <div class="gm-ct-title-block">
          ${avatarHtml ? `<div class="gm-ct-avatar-badge">${avatarHtml}</div>` : ''}
          <div class="gm-ct-title-text">
            <h3 class="gm-ct-title">${escHtml(title)}</h3>
            <div class="gm-ct-preamble">以下の条件をもって、当クラブとの正式契約を締結する。</div>
          </div>
        </div>

        <div class="gm-ct-articles">
          ${articlesHtml}
        </div>

        ${note ? `<p class="gm-ct-clause-note">${escHtml(note)}</p>` : ''}

        <div class="gm-ct-sign-area" id="${escHtml(signatureBoxId)}">
          <div class="gm-ct-seal-col">
            <span class="gm-ct-sign-caption mono">クラブ承認印</span>
            <div class="gm-ct-seal-stamp mono" aria-hidden="true">
              <span class="gm-ct-seal-top">SEALED</span>
              <span class="gm-ct-seal-code">${escHtml(clubSealText)}</span>
            </div>
          </div>
          <div class="gm-ct-sig-col">
            <span class="gm-ct-sign-caption mono">${escHtml(signerLabel)}</span>
            <div class="gm-ct-sig-line-wrap">
              <svg class="gm-ct-sig-svg" viewBox="0 0 180 38" aria-hidden="true">
                <path class="gm-ct-sig-path" d="M8,28 C22,6 34,32 46,16 C56,4 62,29 76,21 C90,13 102,27 118,14 C130,5 142,25 172,17" />
              </svg>
              <span class="gm-ct-signer-name mono">${escHtml(signerName)}</span>
            </div>
          </div>
        </div>
      </article>
    `;
  }

  function buildMorningNewspaperHtml(opts = {}) {
    const edition = opts.edition || '最終版';
    const divCode = opts.divCode || getDivCodeSafe();
    const dateText = String(opts.dateText || getDateTextSafe()).replace(/\//g, '.');
    const issueNo = opts.issueNo || (1840 + (typeof gameState !== 'undefined' ? ((gameState.season || 1) * 38 + (gameState.currentWeek || 1)) : 1));
    const kicker = opts.kicker || '一面';
    const kickerTone = opts.kickerTone === 'danger' ? 'is-danger' : (opts.kickerTone === 'gold' ? 'is-gold' : '');
    const subKicker = opts.subKicker || '';
    const headline = opts.headline || '';
    const byline = opts.byline || `${divCode}担当・本紙取材班`;
    const lead = opts.lead || '';
    const photoBg = opts.photoBg || 'assets/images/ui/title_bg.webp';
    const photoOverlayHtml = opts.photoOverlayHtml || '';
    const photoCaption = opts.photoCaption || '';
    const deltas = Array.isArray(opts.deltas) ? opts.deltas : [];
    const sideNotes = Array.isArray(opts.sideNotes) ? opts.sideNotes : [];
    const indexPages = Array.isArray(opts.indexPages) && opts.indexPages.length > 0
      ? opts.indexPages
      : ['2面 詳報', '4面 戦術分析', '6面 次節展望'];
    const earText = opts.earText || '3面 市場詳報 / 6面 順位表';

    const deltasHtml = deltas.length > 0
      ? `<div class="gm-np-deltas mono"><span class="gm-np-deltas-head">本紙指標</span>${deltas.map(d => `<span class="gm-np-delta-item">${escHtml(d.label)}<strong class="${d.pos ? 'is-pos' : 'is-neg'}">${escHtml(d.val)}</strong></span>`).join('')}</div>`
      : '';

    const notesHtml = sideNotes.length > 0
      ? `<div class="gm-np-notes-grid">${sideNotes.map(n => `
          <div class="gm-np-note-col">
            <div class="gm-np-note-head">
              <span class="gm-np-note-tag">${escHtml(n.tag || '寸評')}</span>
              <span class="gm-np-note-source">${escHtml(n.source || '')}</span>
            </div>
            <p class="gm-np-note-body">${escHtml(n.body || '')}</p>
          </div>
        `).join('')}</div>`
      : '';

    const indexHtml = `<footer class="gm-np-index-bar mono">${indexPages.map(p => `<span>${escHtml(p)}</span>`).join('<span class="gm-np-index-sep">|</span>')}</footer>`;

    const photoHtml = (photoOverlayHtml || photoCaption) ? `
      <figure class="gm-np-photo-frame">
        <div class="gm-np-photo-img">
          <div class="gm-np-photo-bg" style="background-image: url('${photoBg}');" aria-hidden="true"></div>
          <div class="gm-np-halftone" aria-hidden="true"></div>
          ${photoOverlayHtml ? `<div class="gm-np-photo-subject">${photoOverlayHtml}</div>` : ''}
        </div>
        ${photoCaption ? `<figcaption class="gm-np-photo-caption">${escHtml(photoCaption)}　写真・本紙特写</figcaption>` : ''}
      </figure>
    ` : '';

    return `
      <article class="gm-newspaper-sheet" aria-label="スポーツ紙一面">
        <div class="gm-np-fold-crease" aria-hidden="true"></div>
        <div class="gm-np-top-folio mono">
          <span>第${escHtml(issueNo)}号 · ${escHtml(edition)}</span>
          <span>${escHtml(dateText)}</span>
          <span>定価 £1.50</span>
        </div>
        <header class="gm-np-masthead">
          <div class="gm-np-brand-block">
            <span class="gm-np-brand-title">DAILY FOOTBALL</span>
            <span class="gm-np-brand-sub mono">${escHtml(divCode)} 専門スポーツ朝刊</span>
          </div>
          <div class="gm-np-ear-box mono">
            <span class="gm-np-ear-label">きょうの紙面</span>
            <span class="gm-np-ear-val">${escHtml(earText)}</span>
          </div>
        </header>

        <div class="gm-np-kicker-row">
          <span class="gm-np-kicker-stamp ${kickerTone}">${escHtml(kicker)}</span>
          ${subKicker ? `<span class="gm-np-sub-kicker">${escHtml(subKicker)}</span>` : ''}
        </div>

        <h3 class="gm-np-headline">${escHtml(headline)}</h3>

        <div class="gm-np-content-grid ${photoHtml ? 'has-photo' : ''}">
          ${photoHtml}
          <div class="gm-np-article-col">
            <div class="gm-np-byline mono">${escHtml(byline)}</div>
            <p class="gm-np-lead">${escHtml(lead)}</p>
          </div>
        </div>

        ${notesHtml}
        ${deltasHtml}
        ${indexHtml}
      </article>
    `;
  }

  function renderCurrentStep(opts = {}) {
    if (!_state) return;
    const step = _state.steps[_state.index];
    if (!step) {
      closeSequence();
      return;
    }

    const modalEl = document.getElementById('gm-cinema-event-modal');
    const headerEl = document.getElementById('gm-ce-header');
    const footerEl = document.getElementById('gm-ce-footer');
    const titleEl = document.getElementById('gm-ce-title');
    const stepEl = document.getElementById('gm-ce-step');
    const nextBtn = document.getElementById('btn-gm-ce-next');
    const bodyEl = document.getElementById('gm-ce-body');
    if (!bodyEl) return;

    const phaseAttr = step.type === 'press3d' ? 'press' : 'prologue';
    if (modalEl) {
      modalEl.setAttribute('data-onb-phase', phaseAttr);
      const isTapReady = step.type === 'narrative' || (step.type === 'press3d' && Boolean(step.spoken));
      modalEl.setAttribute('data-narrative-tap', isTapReady ? '1' : '0');
    }

    // 1. 背景＋非スライド文字ストリーミングページ（タップ送り）
    if (step.type === 'narrative') {
      clearStream();
      sync3DStage(step);
      setBackground(step.bg || 'boardroom');
      startAmbient(step.ambient || 'dust');
      if (headerEl) headerEl.classList.add('hidden');
      if (footerEl) footerEl.classList.add('hidden');
      const alignCls = step.align === 'upper' ? 'is-align-upper' : '';
      bodyEl.innerHTML = `
        <div class="gm-prologue-stage-inner ${alignCls}">
          <div class="gm-prologue-float-text">
            <div class="gm-prologue-eyebrow mono">${escHtml(step.eyebrow || '')}</div>
            <h3 class="gm-prologue-title">${escHtml(step.title || '')}</h3>
            <p class="gm-prologue-stream-text" id="gm-ce-stream-text"></p>
            <div class="gm-prologue-tap-row">
              <span class="gm-prologue-tap-hint mono" id="gm-ce-tap-hint"></span>
            </div>
          </div>
        </div>
      `;
      startStream(step.body || '');
      return;
    }

    // 2. 公式契約書＆直筆サイン・押印演出
    if (step.type === 'contract') {
      clearStream();
      sync3DStage(step);
      setBackground(step.bg || 'signing');
      startAmbient('dust');
      if (headerEl) headerEl.classList.add('hidden');
      if (footerEl) footerEl.classList.remove('hidden');
      if (nextBtn) {
        nextBtn.textContent = step.buttonLabel || '契約書に署名する';
        nextBtn.disabled = false;
      }
      const contractHtml = buildOfficialContractHtml({
        docLabel: step.docLabel || 'OFFICIAL CONTRACT',
        docCode: step.docCode || '',
        clubName: step.clubName || '',
        divCode: step.divCode || getDivCodeSafe(),
        dateText: step.dateText || getDateTextSafe(),
        title: step.title || '公式契約書',
        partySubtitle: step.subtitle || '',
        avatarHtml: step.avatarHtml || '',
        rows: step.rows || [],
        note: step.note || '',
        clubSealText: step.clubSealText || 'CLUB',
        signerLabel: step.signerLabel || '当事者署名',
        signerName: step.signerName || 'L. Vance',
        signatureBoxId: 'gm-ce-signature-box'
      });

      bodyEl.innerHTML = `
        <div class="gm-morning-paper-wrap">
          ${contractHtml}
        </div>
      `;
      if (typeof renderAvatarCanvases === 'function') renderAvatarCanvases(bodyEl);
      return;
    }

    // 3. 一人称視点3D記者会見（横並び円形方針3択 → 1タップ浮き上がり＋意図確認 → 再タップ発言＆反応）
    if (step.type === 'press3d') {
      clearStream();
      stopAmbient();
      setBackground('');
      if (!opts.keepPress3DCamera) {
        sync3DStage(step);
      }
      const armedIdx = typeof step.armedIdx === 'number' ? step.armedIdx : -1;
      const selectedIdx = typeof step.selectedIdx === 'number' ? step.selectedIdx : -1;
      const isSpoken = Boolean(step.spoken && selectedIdx >= 0);
      const selectedChoice = selectedIdx >= 0 ? (step.choices || [])[selectedIdx] : null;

      if (headerEl) headerEl.classList.remove('hidden');
      if (footerEl) footerEl.classList.add('hidden');
      if (titleEl) titleEl.textContent = step.headerTitle || '記者会見';
      if (stepEl) stepEl.textContent = step.stepLabel || '';

      const renderImpactPairs = (items) => (Array.isArray(items) && items.length > 0)
        ? items.map(it => `<span class="gm-press-meta-pair"><span class="gm-press-meta-label">${escHtml(it.label)}</span><span class="gm-press-meta-val ${it.tone ? `is-${it.tone}` : ''}">${escHtml(it.text)}</span></span>`).join('')
        : '';

      let dockHtml = '';
      if (isSpoken && selectedChoice) {
        const selToneCls = selectedChoice.tone === 'bold'
          ? 'is-bold'
          : (selectedChoice.tone === 'calm' ? 'is-calm' : '');
        const impactPairsHtml = renderImpactPairs(selectedChoice.impactItems)
          || '<span class="gm-press-meta-label">影響なし</span>';
        dockHtml = `
          <div class="gm-press-reaction ${selToneCls}" role="status" aria-live="polite">
            <p class="gm-press-speech-quote">「${escHtml(selectedChoice.label || '')}」</p>
            <div class="gm-press-reaction-foot mono">
              <div class="gm-press-reaction-meta-inline">${impactPairsHtml}</div>
              <span class="gm-prologue-tap-hint is-ready">TAP</span>
            </div>
          </div>
        `;
      } else {
        const orbsHtml = (step.choices || []).map((c, idx) => {
          const isArmed = idx === armedIdx;
          const isDim = armedIdx >= 0 && !isArmed;
          const toneVal = c.tone || (c.bold ? 'bold' : 'normal');
          const iconSvg = getPressOrbIconSvg(c.icon || 'mic');
          return `
            <button type="button" class="gm-press-orb ${isArmed ? 'is-armed' : ''} ${isDim ? 'is-dimmed' : ''}" data-ce-press-idx="${idx}" data-ce-press-tone="${toneVal}" aria-pressed="${isArmed ? 'true' : 'false'}">
              <span class="gm-press-orb-circle">
                <span class="gm-press-orb-ico">${iconSvg}</span>
                <span class="gm-press-orb-name">${escHtml(c.orbLabel || c.stance || '')}</span>
              </span>
              <span class="gm-press-orb-cue mono">${isArmed ? `${getPressOrbIconSvg('mic_sm')}<span>発言</span>` : ''}</span>
            </button>
          `;
        }).join('');

        dockHtml = `
          <div class="gm-press-orb-row ${armedIdx >= 0 ? 'has-armed' : ''}" role="group" aria-label="発言方針">
            ${orbsHtml}
          </div>
        `;
      }

      const qKey = `ce_${_state.seqId || 0}_${_state.index}`;
      const existingLayout = bodyEl.querySelector('.gm-pov-press-layout');
      const existingDock = existingLayout && existingLayout.dataset.pressQKey === qKey
        ? existingLayout.querySelector('.gm-pov-answer-dock')
        : null;

      if (existingDock) {
        if (isSpoken) {
          existingDock.innerHTML = dockHtml;
        } else {
          const existingOrbRow = existingDock.querySelector('.gm-press-orb-row');
          if (existingOrbRow) {
            existingOrbRow.classList.toggle('has-armed', armedIdx >= 0);
            existingOrbRow.querySelectorAll('.gm-press-orb').forEach(btn => {
              const btnIdx = Number(btn.dataset.cePressIdx);
              const isArmed = btnIdx === armedIdx;
              const isDim = armedIdx >= 0 && !isArmed;
              btn.classList.toggle('is-armed', isArmed);
              btn.classList.toggle('is-dimmed', isDim);
              btn.setAttribute('aria-pressed', isArmed ? 'true' : 'false');
              const cueEl = btn.querySelector('.gm-press-orb-cue');
              if (cueEl) {
                cueEl.innerHTML = isArmed ? `${getPressOrbIconSvg('mic_sm')}<span>発言</span>` : '';
              }
            });
          } else {
            existingDock.innerHTML = dockHtml;
          }
        }
        return;
      }

      bodyEl.innerHTML = `
        <div class="gm-pov-press-layout" data-press-q-key="${escHtml(qKey)}">
          <div class="gm-pov-question-hud">
            <div class="gm-press-media mono">
              <span class="gm-press-media-name">${escHtml(step.mediaName || 'デイリー・フットボール')}</span>
              <span class="gm-press-media-role">${escHtml(step.reporterLabel || '番記者')}</span>
            </div>
            <p class="gm-press-question">「${escHtml(step.question || '')}」</p>
          </div>
          <div class="gm-pov-window-spacer" aria-hidden="true"></div>
          <div class="gm-pov-answer-dock">
            ${dockHtml}
          </div>
        </div>
      `;
      return;
    }

    // 4. 理事会緊急招集：短期公約選択（3択）
    if (step.type === 'pledge_pick') {
      clearStream();
      sync3DStage(step);
      setBackground(step.bg || 'boardroom');
      startAmbient('dust');
      const selectedIdx = typeof step.selectedIdx === 'number' ? step.selectedIdx : -1;
      if (headerEl) headerEl.classList.add('hidden');
      if (footerEl) footerEl.classList.remove('hidden');
      if (nextBtn) {
        nextBtn.textContent = step.buttonLabel || 'この公約で理事会と合意する';
        nextBtn.disabled = selectedIdx < 0;
      }

      const listHtml = (step.options || []).map((opt, idx) => {
        const isSel = idx === selectedIdx;
        return `
          <button type="button" class="gm-ce-pledge-opt ${isSel ? 'is-selected' : ''}" data-ce-pledge-idx="${idx}" aria-pressed="${isSel ? 'true' : 'false'}">
            <span class="gm-ce-pledge-title">${escHtml(opt.title)}</span>
            <span class="gm-ce-pledge-meta mono">${escHtml(opt.meta)}</span>
          </button>
        `;
      }).join('');

      bodyEl.innerHTML = `
        <div class="gm-ce-crisis-panel">
          <div class="gm-ce-crisis-box">
            <div class="gm-ce-crisis-eyebrow mono">${escHtml(step.eyebrow || '理事会緊急招集')}</div>
            <h3 class="gm-prologue-title" style="margin:0 0 8px; font-size:19px;">${escHtml(step.title || '')}</h3>
            <p class="gm-contract-letter">${escHtml(step.body || '')}</p>
          </div>
          <div class="gm-ce-pledge-list" role="radiogroup" aria-label="短期公約の選択">
            ${listHtml}
          </div>
        </div>
      `;
      return;
    }

    // 5. 翌朝スポーツ紙一面（本物の新聞紙面レイアウト）
    if (step.type === 'morning') {
      clearStream();
      sync3DStage(step);
      setBackground(step.bg || 'morning');
      startAmbient('dust');
      if (headerEl) headerEl.classList.add('hidden');
      if (footerEl) footerEl.classList.remove('hidden');
      if (nextBtn) {
        nextBtn.textContent = step.buttonLabel || '閉じる';
        nextBtn.disabled = false;
      }

      const paperHtml = buildMorningNewspaperHtml({
        edition: step.edition || '最終版',
        divCode: step.divCode || getDivCodeSafe(),
        dateText: step.dateText || getDateTextSafe(),
        kicker: step.kicker || '一面',
        kickerTone: step.kickerTone || '',
        subKicker: step.subKicker || '',
        headline: step.headline || '',
        byline: step.byline || '',
        lead: step.lead || '',
        photoBg: step.photoBg || 'assets/images/ui/title_bg.webp',
        photoOverlayHtml: step.photoOverlayHtml || '',
        photoCaption: step.photoCaption || '',
        deltas: step.deltas || [],
        sideNotes: step.sideNotes || [],
        indexPages: step.indexPages || null,
        earText: step.earText || ''
      });

      bodyEl.innerHTML = `
        <div class="gm-morning-paper-wrap">
          ${paperHtml}
        </div>
      `;
      if (typeof renderAvatarCanvases === 'function') renderAvatarCanvases(bodyEl);
    }
  }

  function advanceStep() {
    if (!_state || _state.isAnimating) return;
    const step = _state.steps[_state.index];
    if (!step) {
      closeSequence();
      return;
    }

    if (step.type === 'narrative') {
      if (!_streamDone) {
        completeStreamNow();
        return;
      }
      _state.index += 1;
      renderCurrentStep();
      return;
    }

    if (step.type === 'contract') {
      const sigBox = document.getElementById('gm-ce-signature-box');
      const nextBtn = document.getElementById('btn-gm-ce-next');
      const reduced = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (typeof step.onSign === 'function') step.onSign();
      if (sigBox && !reduced) {
        _state.isAnimating = true;
        sigBox.classList.add('is-signed');
        if (nextBtn) nextBtn.disabled = true;
        setTimeout(() => {
          if (!_state) return;
          triggerScreenFlash();
          _state.isAnimating = false;
          _state.index += 1;
          renderCurrentStep();
        }, 620);
        return;
      }
      triggerScreenFlash();
      _state.index += 1;
      renderCurrentStep();
      return;
    }

    if (step.type === 'press3d') {
      const idx = typeof step.selectedIdx === 'number' ? step.selectedIdx : -1;
      if (idx < 0) return;
      const choice = (step.choices || [])[idx];
      if (typeof step.onCommit === 'function') {
        const dynamicNext = step.onCommit(choice, idx);
        if (dynamicNext && _state.steps[_state.index + 1] && _state.steps[_state.index + 1].type === 'morning') {
          Object.assign(_state.steps[_state.index + 1], dynamicNext);
        }
      }
      triggerScreenFlash();
      _state.index += 1;
      renderCurrentStep();
      return;
    }

    if (step.type === 'pledge_pick') {
      const idx = typeof step.selectedIdx === 'number' ? step.selectedIdx : -1;
      if (idx < 0) return;
      const opt = (step.options || [])[idx];
      if (typeof step.onSelectCommit === 'function') {
        const dynamicNext = step.onSelectCommit(opt, idx);
        if (dynamicNext && _state.steps[_state.index + 1] && _state.steps[_state.index + 1].type === 'morning') {
          Object.assign(_state.steps[_state.index + 1], dynamicNext);
        }
      }
      _state.index += 1;
      renderCurrentStep();
      return;
    }

    if (step.type === 'morning') {
      _state.index += 1;
      renderCurrentStep();
    }
  }

  function bindEvents() {
    if (_eventsBound) return;
    _eventsBound = true;
    const modal = document.getElementById('gm-cinema-event-modal');
    const bodyEl = document.getElementById('gm-ce-body');
    const nextBtn = document.getElementById('btn-gm-ce-next');

    if (nextBtn) {
      nextBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        advanceStep();
      });
    }

    if (bodyEl) {
      bodyEl.addEventListener('click', (e) => {
        if (!_state || _state.isAnimating) return;
        const step = _state.steps[_state.index];
        if (!step) return;

        const pressBtn = e.target.closest('[data-ce-press-idx]');
        if (pressBtn && step.type === 'press3d') {
          if (step.spoken) return;
          const idx = Number(pressBtn.dataset.cePressIdx);
          if (step.armedIdx !== idx) {
            step.armedIdx = idx;
            renderCurrentStep({ keepPress3DCamera: true });
            return;
          }
          step.selectedIdx = idx;
          step.spoken = true;
          step.nextReadyAt = Date.now() + 280;
          if (typeof GmPress3D !== 'undefined' && GmPress3D.isMounted()) {
            const c = (step.choices || [])[idx];
            const tone = (c && c.tone) || (c && (c.bold || idx === 0) ? 'bold' : 'normal');
            GmPress3D.onAnswerSelected(tone);
          }
          renderCurrentStep({ keepPress3DCamera: true });
          return;
        }

        const pledgeBtn = e.target.closest('[data-ce-pledge-idx]');
        if (pledgeBtn && step.type === 'pledge_pick') {
          step.selectedIdx = Number(pledgeBtn.dataset.cePledgeIdx);
          renderCurrentStep();
          return;
        }
      });
    }

    if (modal) {
      const activePointers = new Map();
      let suppressClickUntil = 0;

      const canTapAdvance = (target) => {
        if (!_state || _state.isAnimating) return false;
        const step = _state.steps[_state.index];
        if (!step) return false;
        if (step.type === 'narrative') {
          return !(target && target.closest && target.closest('button'));
        }
        if (step.type === 'press3d' && step.spoken) {
          if (Date.now() < (step.nextReadyAt || 0)) return false;
          return !(target && target.closest && target.closest('button'));
        }
        return false;
      };

      modal.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (!canTapAdvance(e.target)) {
          activePointers.delete(e.pointerId);
          return;
        }
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      });

      modal.addEventListener('pointerup', (e) => {
        const start = activePointers.get(e.pointerId);
        activePointers.delete(e.pointerId);
        if (!start) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (!canTapAdvance(e.target)) return;
        if (Math.abs(e.clientX - start.x) >= 24 || Math.abs(e.clientY - start.y) >= 24) return;
        suppressClickUntil = Date.now() + 450;
        if (e.cancelable) e.preventDefault();
        advanceStep();
      });

      const cancelPointer = (e) => {
        activePointers.delete(e.pointerId);
      };
      modal.addEventListener('pointercancel', cancelPointer);
      modal.addEventListener('pointerleave', cancelPointer);

      modal.addEventListener('click', (e) => {
        if (Date.now() < suppressClickUntil) return;
        if (!canTapAdvance(e.target)) return;
        advanceStep();
      });
    }
  }

  function openSequence(steps, options = {}) {
    const modal = document.getElementById('gm-cinema-event-modal');
    if (!modal || !Array.isArray(steps) || steps.length === 0) {
      if (typeof options.onClose === 'function') options.onClose();
      return false;
    }
    const hasInteractiveStep = steps.some(st => st && (st.type === 'press3d' || st.kind === 'press3d' || st.type === 'pledge_pick' || st.kind === 'pledge_pick'));
    const cinMode = (typeof appSettings !== 'undefined' && appSettings && appSettings.cinematicMode) ? appSettings.cinematicMode : 'all';
    if (!hasInteractiveStep && cinMode === 'off') {
      if (typeof options.onClose === 'function') options.onClose();
      return false;
    }
    bindEvents();
    _currentBgUrl = '';
    _state = {
      seqId: ++_seqCounter,
      steps,
      index: 0,
      isAnimating: false,
      onClose: options.onClose || null
    };
    modal.classList.remove('hidden');
    if (typeof setBodyModalLock === 'function') setBodyModalLock(true);
    renderCurrentStep();
    return true;
  }

  // ==========================================================================
  // 案A：節目の「一人称3D記者会見」
  // ==========================================================================
  function detectPressMood(scenario) {
    const text = `${(scenario && scenario.category) || ''} ${(scenario && scenario.title) || ''} ${(scenario && scenario.triggerType) || ''}`;
    if (/優勝|戴冠|昇格|連勝|勝利|撃破|受賞|戴冠|大勝|celebration/i.test(text)) return 'celebration';
    if (/連敗|敗戦|降格|危機|不振|解任|大敗|crisis/i.test(text)) return 'crisis';
    return 'normal';
  }

  function getPressOrbIconSvg(kind) {
    const k = String(kind || 'mic');
    if (k === 'mic_sm') {
      return '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><line x1="12" y1="18" x2="12" y2="21"/></svg>';
    }
    const base = 'viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
    switch (k) {
      case 'bolt':
        return `<svg ${base}><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`;
      case 'sprout':
        return `<svg ${base}><path d="M12 21V9"/><path d="M12 13C12 8.5 8.5 6 4 6c0 4.5 2.5 7 8 7z"/><path d="M12 10C12 6.5 15 4 19 4c0 3.5-2 6-7 6z"/></svg>`;
      case 'scale':
        return `<svg ${base}><line x1="12" y1="3" x2="12" y2="20"/><line x1="6" y1="20" x2="18" y2="20"/><line x1="4" y1="7" x2="20" y2="7"/><path d="M4 7l-2 6h6l-2-6z"/><path d="M20 7l-2 6h6l-2-6z"/></svg>`;
      case 'shield':
        return `<svg ${base}><path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z"/></svg>`;
      case 'handshake':
        return `<svg ${base}><circle cx="9" cy="12" r="5"/><circle cx="15" cy="12" r="5"/></svg>`;
      case 'flame':
        return `<svg ${base}><path d="M12 3c2.8 3.2 5 6 5 9.5a5 5 0 0 1-10 0c0-2 .8-3.7 2-5 .3 1.4 1.2 2.2 2.2 2.2.8-2.3.8-4.4.8-6.7z"/></svg>`;
      case 'crown':
        return `<svg ${base}><path d="M3 17l2-9 5 4 2-6 2 6 5-4 2 9H3z"/><line x1="4" y1="20" x2="20" y2="20"/></svg>`;
      case 'target':
        return `<svg ${base}><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1"/></svg>`;
      default:
        return `<svg ${base}><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><line x1="12" y1="18" x2="12" y2="21"/><line x1="8" y1="21" x2="16" y2="21"/></svg>`;
    }
  }

  function toCompactOrbLabel(stance) {
    const s = String(stance || '').trim();
    if (s.length <= 6) return s;
    const compactMap = [
      [/新監督の哲学を全面支持/, '哲学を支持'],
      [/目標達成への現実路線/, '現実路線'],
      [/選手との融合・結束を重視/, '結束重視'],
      [/守備連携の構築重視/, '守備連携'],
      [/最終ラインの競争歓迎/, 'DF競争歓迎'],
      [/守備戦術の浸透重視/, '守備浸透'],
      [/中盤の心臓に指名/, '中盤の軸'],
      [/中盤の競争と厚み/, '中盤の競争'],
      [/システム適応を重視/, '戦術適応'],
      [/攻撃連携の融合重視/, '攻撃連携'],
      [/サポーターと歓喜共有/, '歓喜を共有'],
      [/チームの団結を称賛/, '団結を称賛'],
      [/補強・見直し示唆/, '補強・見直し'],
      [/手応えと上積み強調/, '上積み強調'],
      [/さらなる躍進を約束/, '躍進を約束'],
      [/責任を受け止め改善/, '責任と改善'],
      [/現有戦力への信頼/, '現有信頼']
    ];
    for (const [re, rep] of compactMap) {
      if (re.test(s)) return rep;
    }
    return s.replace(/を全面支持|を重視|を強調|を宣言|を約束|を称賛/g, '').slice(0, 7);
  }

  function toPressIntentText(c, stance) {
    const lead = String((c && c.newsLead) || '').trim();
    if (lead) {
      return lead
        .replace(/打ち出した。?$/, '打ち出す。')
        .replace(/明言した。?$/, '明言する。')
        .replace(/発表した。?$/, '発表する。')
        .replace(/示した。?$/, '示す。')
        .replace(/訴えた。?$/, '訴える。')
        .replace(/語った。?$/, '語る。')
        .replace(/寄せた。?$/, '寄せる。')
        .replace(/向けた。?$/, '向ける。')
        .replace(/膨らませた。?$/, '膨らませる。')
        .replace(/ねぎらった。?$/, 'ねぎらう。')
        .replace(/約束した。?$/, '約束する。')
        .replace(/強調した。?$/, '強調する。')
        .replace(/宣言した。?$/, '宣言する。')
        .replace(/伝えた。?$/, '伝える。');
    }
    return `${stance || 'この方針'}を前面に出して見解を伝える。`;
  }

  function pickPressOrbIconKey(stance, tone) {
    const s = String(stance || '');
    if (/育成|若手/.test(s)) return 'sprout';
    if (/財務|規律|現実|冷静|引き締め|基盤/.test(s)) return 'scale';
    if (/擁護|保護|信頼|感謝|土台|守備|守護神/.test(s)) return 'shield';
    if (/融合|結束|連携|団結|共有|協調|サポーター/.test(s)) return 'handshake';
    if (/覇権|躍進|王|エース|次冠|野心|超え/.test(s)) return 'crown';
    if (/厳格|危機|リベンジ|刷新|結果|競争/.test(s)) return 'flame';
    if (/即戦力|補強|攻|哲学/.test(s)) return 'bolt';
    if (tone === 'bold') return 'bolt';
    if (tone === 'calm') return 'shield';
    return 'target';
  }

  function buildPress3DChoicePresentation(c, mood, idx) {
    const eff = (c && c.effects) || {};
    const stance = cleanLabel((c && c.stance) || '');
    const board = Number(eff.board || 0);
    const fansPct = Number(eff.fansPct || 0);
    const chem = Number(eff.chem || 0);

    const isBold = fansPct >= 1.5 || board <= -1 || (idx === 0 && fansPct >= 1.2);
    const isCalm = !isBold && (chem >= 3 || (board >= 2 && fansPct <= 1.0));
    const tone = isBold ? 'bold' : (isCalm ? 'calm' : 'normal');

    let reactionTag = '記者陣がメモ';
    let reaction = '';
    if (mood === 'celebration') {
      if (tone === 'bold') {
        reactionTag = 'フラッシュ集中';
        reaction = '言葉が落ちた瞬間、カメラのフラッシュが一斉に弾けた。高揚感に包まれた会場から大きな拍手が湧き上がる。';
      } else if (tone === 'calm') {
        reactionTag = '温かい拍手';
        reaction = '浮き足立たない言葉に、番記者たちが揃って頷いた。チームへの敬意がにじむ受け答えが心地よい余韻を残す。';
      } else {
        reactionTag = '祝福ムード';
        reaction = '和やかな空気のなか、記者陣が次々とペンを走らせた。翌朝の一面を飾る見出しが確かな輪郭を帯びていく。';
      }
    } else if (mood === 'crisis') {
      if (tone === 'bold') {
        reactionTag = '場内ざわめく';
        reaction = '踏み込んだ一言に記者席が一瞬ざわめいた。最前列から立て続けにシャッター音が響き、速報のキーボード音が走る。';
      } else if (tone === 'calm') {
        reactionTag = '静かな説得力';
        reaction = '張り詰めていた空気がわずかに緩んだ。正面から現状を見据える姿勢に、最前列の記者も静かに頷きながらメモを取る。';
      } else {
        reactionTag = '緊張が続く';
        reaction = '厳しい視線が注がれるなか、記者陣は一言も聞き漏らすまいと録音マイクを前へ傾けた。';
      }
    } else {
      if (tone === 'bold') {
        reactionTag = 'フラッシュ集中';
        reaction = '力強い宣言にカメラのシャッターが一斉に重なった。記者席のあちこちで速報見出しを打ち込む音が響き渡る。';
      } else if (tone === 'calm') {
        reactionTag = '納得の空気';
        reaction = '落ち着いた語り口に会場が静かに聴き入った。現場とクラブの軸を見据えた発言に、番記者が大きく頷く。';
      } else {
        reactionTag = '堅実な手応え';
        reaction = '現実的かつ筋の通った言葉に記者陣が素早くメモを取った。手堅いクラブ運営への信頼が伝わる一幕となった。';
      }
    }

    const impactItems = [];
    if (board !== 0) {
      impactItems.push({ label: '理事会', text: `${board > 0 ? '+' : ''}${board}`, tone: board > 0 ? 'pos' : 'neg' });
    }
    if (fansPct !== 0) {
      impactItems.push({ label: 'ファン', text: `${fansPct > 0 ? '+' : ''}${fansPct.toFixed(1)}%`, tone: fansPct > 0 ? 'pos' : 'neg' });
    }
    if (chem !== 0) {
      const moraleDelta = Math.round(chem * 2);
      impactItems.push({ label: '士気', text: `${moraleDelta > 0 ? '+' : ''}${moraleDelta}`, tone: moraleDelta > 0 ? 'pos' : 'neg' });
    }

    return {
      stance,
      orbLabel: toCompactOrbLabel(stance),
      icon: pickPressOrbIconKey(stance, tone),
      intent: toPressIntentText(c, stance),
      label: c.speech || stance || '',
      reaction,
      reactionTag,
      impactItems,
      tone,
      bold: isBold,
      rawChoice: c
    };
  }

  function openPress3D(scenario, options = {}) {
    if (!scenario || !Array.isArray(scenario.choices) || scenario.choices.length === 0) return false;
    const club = (typeof getPlayerClub === 'function' ? getPlayerClub() : null);
    const mood = options.mood || detectPressMood(scenario);
    const divCode = getDivCodeSafe();
    const dateStr = scenario.dateLabel || getDateTextSafe();
    const mediaMeta = typeof buildPressConfReporterMeta === 'function'
      ? buildPressConfReporterMeta(scenario)
      : { outlet: 'デイリー・フットボール', moodLabel: '番記者' };

    const moodRoleLabel = mood === 'celebration' ? '祝福ムード' : (mood === 'crisis' ? '緊迫ムード' : (mediaMeta.moodLabel || 'クラブ番記者'));

    const pressStep = {
      type: 'press3d',
      club,
      divCode,
      mood,
      questionIndex: mood === 'celebration' ? 0 : (mood === 'crisis' ? 2 : 1),
      headerTitle: cleanLabel(scenario.category || '記者会見'),
      stepLabel: cleanLabel(scenario.title || ''),
      mediaName: mediaMeta.outlet || 'デイリー・フットボール',
      reporterLabel: moodRoleLabel,
      question: scenario.question || '',
      buttonLabel: '翌朝の一面を見る',
      choices: scenario.choices.map((c, idx) => buildPress3DChoicePresentation(c, mood, idx)),
      onCommit: (picked) => {
        const choice = picked && picked.rawChoice ? picked.rawChoice : null;
        if (!choice) return null;
        const eff = choice.effects || {};
        const deltas = [];
        if (club) {
          if (typeof eff.board === 'number' && eff.board !== 0) {
            club.boardConfidence = clamp(Math.round((club.boardConfidence ?? 75) + eff.board), 0, 100);
            if (club.boardConfidence <= 10 && typeof gameState !== 'undefined' && !gameState.isSeasonOver && !gameState.isGameOver) {
              gameState.pendingBoardCrisis = true;
            }
            deltas.push({ label: '理事会評価', val: `${eff.board > 0 ? '+' : ''}${eff.board}`, pos: eff.board > 0 });
          }
          if (typeof eff.fansPct === 'number' && eff.fansPct !== 0) {
            const baseFans = Math.max(1000, club.supporters || 50000);
            const fanDelta = Math.round(baseFans * (eff.fansPct / 100));
            if (typeof adjustClubSupporters === 'function') adjustClubSupporters(club, fanDelta);
            else club.supporters = Math.max(1000, baseFans + fanDelta);
            deltas.push({ label: 'ファン支持', val: `${eff.fansPct > 0 ? '+' : ''}${eff.fansPct.toFixed(1)}%`, pos: eff.fansPct > 0 });
          }
          if (typeof eff.chem === 'number' && eff.chem !== 0) {
            const moraleDelta = Math.round(eff.chem * 2);
            (club.players || []).forEach(pl => {
              if (!pl || pl.isRetired || (pl.loanStatus && pl.loanStatus.isLoanOut)) return;
              pl.morale = clamp(Math.round((typeof pl.morale === 'number' ? pl.morale : 75) + moraleDelta), 10, 99);
            });
            if (typeof calculateClubChemistryAndFamiliarity === 'function') calculateClubChemistryAndFamiliarity(club);
            deltas.push({ label: '選手士気', val: `${moraleDelta > 0 ? '+' : ''}${moraleDelta}`, pos: moraleDelta > 0 });
          }
          if (typeof addNewsItem === 'function') {
            addNewsItem({
              category: '記者会見',
              headline: choice.newsHeadline || scenario.title,
              lead: choice.newsLead || `「${choice.speech}」`,
              highlight: true,
              clubId: club.id
            });
          }
          if (typeof addDailyLog === 'function') {
            addDailyLog(`記者会見：${choice.stance} — ${choice.newsHeadline || scenario.title}`);
          }
          if (typeof generateEventSnsReactions === 'function') {
            generateEventSnsReactions('press_conference', {
              club,
              headline: choice.newsHeadline || scenario.title,
              stance: choice.stance || ''
            });
          }
        }
        const emblemHtml = club && typeof getClubEmblemSvg === 'function' ? getClubEmblemSvg(club, 48) : '';
        return {
          divCode,
          dateText: dateStr,
          kicker: mood === 'celebration' ? '歓喜' : (mood === 'crisis' ? '緊急' : '会見'),
          kickerTone: mood === 'crisis' ? 'danger' : (mood === 'celebration' ? 'gold' : ''),
          subKicker: cleanLabel(scenario.category || '記者会見'),
          headline: choice.newsHeadline || scenario.title || '記者会見',
          byline: `${club ? club.name : divCode}番・本紙特派員`,
          lead: choice.newsLead || `「${choice.speech}」と語った。`,
          photoBg: 'assets/images/ui/title_bg.webp',
          photoOverlayHtml: emblemHtml,
          photoCaption: `${club ? club.name : ''} 公式会見場`,
          sideNotes: [
            {
              tag: '本紙寸評',
              source: 'フットボール部デスク',
              body: choice.hint || `${cleanLabel(choice.stance || '会見発言')}の姿勢が鮮明に表れた一幕となった。`
            },
            {
              tag: '現地の声',
              source: 'スタジアム前・地元ファン',
              body: mood === 'crisis'
                ? '厳しい状況だからこそ、次の試合でピッチ上の答えを見せてほしい。'
                : '堂々とした言葉に手応えを感じた。次節もスタンドから後押ししたい。'
            }
          ],
          deltas,
          indexPages: ['2面 会見一問一答', '4面 戦術検証', '6面 次節展望'],
          earText: '2面 会見全文 / 4面 寸評'
        };
      }
    };

    const morningStep = {
      type: 'morning',
      bg: 'morning',
      meta: `${divCode} · ${dateStr}`,
      headline: scenario.title || '記者会見',
      lead: '',
      buttonLabel: '会見を閉じる'
    };

    return openSequence([pressStep, morningStep], { onClose: options.onClose });
  }

  // ==========================================================================
  // 案B1：シーズン終了の「全画面エピローグ」
  // ==========================================================================
  function openSeasonEpilogue(ctx = {}, onClose) {
    const club = ctx.club || (typeof getPlayerClub === 'function' ? getPlayerClub() : null);
    if (!club) {
      if (typeof onClose === 'function') onClose();
      return false;
    }
    const seasonNum = Number(ctx.season || (typeof gameState !== 'undefined' ? gameState.season : 1));
    const divCode = ctx.divCode || getDivCodeSafe();
    const rank = Number(ctx.rank || 1);
    const gmName = (typeof gameState !== 'undefined' && gameState.gmName) || 'L. Vance';
    const isChampion = rank === 1;
    const isPromoted = Boolean(ctx.promoted);
    const isRelegated = Boolean(ctx.relegated);
    const midAppt = ctx.midSeasonAppointment && ctx.midSeasonAppointment.clubId === club.id ? ctx.midSeasonAppointment : null;

    const sortedScorers = [...(club.players || [])]
      .filter(p => p && !p.isRetired)
      .sort((a, b) => ((b.seasonGoals || 0) - (a.seasonGoals || 0)) || ((b.seasonApps || 0) - (a.seasonApps || 0)));
    const keyPlayer = sortedScorers[0] || null;
    const keyLine = keyPlayer
      ? `ピッチ上でチームを牽引したのは${keyPlayer.fullName || keyPlayer.name}だった。シーズン${keyPlayer.seasonGoals || 0}得点の働きでスタンドを沸かせ続けた。`
      : '主力から若手まで総力戦で長いリーグ戦を戦い抜いた。';

    const outcomeTitle = isChampion
      ? `${divCode} 頂点に立つ`
      : (isPromoted
        ? '悲願の昇格を掴み取る'
        : (isRelegated
          ? '苦渋の降格、再起を誓う'
          : (midAppt
            ? `途中就任の試練を越えて 第${rank}位`
            : `${divCode} 第${rank}位で完走`)));

    let page1Body;
    if (midAppt) {
      const rankDiff = (midAppt.joinedRank || rank) - rank;
      const climbText = rankDiff > 0
        ? `就任時の${midAppt.joinedRank}位から${rankDiff}つ順位を押し上げ、最終${rank}位でシーズンを終えた。`
        : `就任時の${midAppt.joinedRank}位から苦しい戦いを凌ぎ切り、最終${rank}位でシーズンを終えた。`;
      page1Body = `第${midAppt.joinedWeek || 1}節の緊急就任から始まった難しい後半戦が幕を閉じた。${club.name}の立て直しを託された${gmName}は、${climbText}${keyLine}`;
    } else {
      page1Body = isChampion
        ? `長いシーズンの幕が降りた。${club.name}は${divCode}の頂点に立ち、スタジアムは歓喜の渦に包まれた。${keyLine} ${gmName}が築き上げた編成は、最高の結果で結実した。`
        : (isPromoted
          ? `最終節の笛が鳴った瞬間、${club.name}の昇格が決まった。${keyLine} ${gmName}が託された命題を果たし、クラブは新たなステージへ足を踏み入れる。`
          : (isRelegated
            ? `厳しい現実が突きつけられた。${club.name}は${divCode}第${rank}位に沈み、カテゴリーを落とすこととなった。${keyLine} 痛みを糧に、再び這い上がるための再設計が始まる。`
            : `全日程を終え、${club.name}は${divCode}第${rank}位でシーズンを締めくくった。${keyLine} 歓喜も悔しさも刻まれた1年が、次の挑戦への土台となる。`));
    }

    const pledgeText = midAppt
      ? `シーズン途中の緊急登板を乗り越え、いよいよ来季から自らの手で編成と戦術をゼロから描く本格始動を迎える。`
      : (ctx.pledgeEval && ctx.pledgeEval.summaryText
        ? `就任時に掲げた公約は${ctx.pledgeEval.achievedCount}/${ctx.pledgeEval.totalCount}達成。${ctx.pledgeEval.summaryText}`
        : `クラブの現在地を見極め、次なるシーズンに向けた強化方針を固める時期が来た。`);
    const fundsText = typeof formatMoney === 'function' ? formatMoney(club.funds || 0) : '£20.0M';
    const page2Body = `${pledgeText} 現在の保有資金は${fundsText}、理事会評価は${Math.round(club.boardConfidence || 70)}。スタンドの期待を胸に、${gmName}は次季の設計図を開いた。`;

    const headline = isChampion
      ? `${club.name}が${divCode}制覇　${gmName}体制で歓喜の戴冠`
      : (isPromoted
        ? `${club.name}が昇格決定　新ステージへ躍進`
        : (isRelegated
          ? `${club.name}無念の降格　フロント再建が急務に`
          : `${club.name}は${divCode}${rank}位で閉幕　次季へ向けオフ突入`));

    const emblemHtml = typeof getClubEmblemSvg === 'function' ? getClubEmblemSvg(club, 50) : '';
    return openSequence([
      {
        type: 'narrative',
        bg: isChampion || isPromoted ? 'morning' : 'stadium',
        ambient: isRelegated ? 'rain' : 'dust',
        align: 'upper',
        eyebrow: `Season ${seasonNum} エピローグ`,
        title: outcomeTitle,
        body: page1Body
      },
      {
        type: 'narrative',
        bg: 'boardroom',
        ambient: 'dust',
        align: 'upper',
        eyebrow: 'シーズン総括と次季への展望',
        title: `${club.name} 経営総括`,
        body: page2Body
      },
      {
        type: 'morning',
        bg: 'morning',
        edition: `Season ${seasonNum} 総括号`,
        divCode,
        kicker: isChampion ? '戴冠' : (isPromoted ? '昇格' : (isRelegated ? '降格' : '総括')),
        kickerTone: isRelegated ? 'danger' : (isChampion || isPromoted ? 'gold' : ''),
        subKicker: `${club.name} 最終順位 ${rank}位`,
        headline,
        byline: `${divCode}総括班・本紙編集局`,
        lead: `${club.name}のSeason ${seasonNum}が幕を閉じた。${pledgeText}`,
        photoBg: 'assets/images/ui/title_bg.webp',
        photoOverlayHtml: emblemHtml,
        photoCaption: `${club.name} Season ${seasonNum} 閉幕`,
        sideNotes: [
          {
            tag: '本紙総括',
            source: '担当記者',
            body: `最終順位${rank}位、保有資金${fundsText}で1年を完了。オフの編成が来季の命運を握る。`
          },
          {
            tag: 'クラブ首脳',
            source: 'フロント関係者談',
            body: isChampion || isPromoted
              ? '現場とフロントが一丸となった成果だ。来季はさらに高い基準へ挑む。'
              : '課題を洗い出し、夏の市場で明確な上積みを図る方針に変わりはない。'
          }
        ],
        indexPages: ['2面 全成績記録', '5面 選手採点', '8面 夏市場展望'],
        earText: '2面 全記録 / 5面 選手採点',
        buttonLabel: 'オフシーズンへ進む'
      }
    ], { onClose });
  }

  // ==========================================================================
  // 案B2：他クラブ「GM引き抜きオファー受諾」フル就任フロー
  // ==========================================================================
  function openTransferAppointmentCinema(ctx = {}, onClose) {
    const nextClub = ctx.nextClub || (typeof getPlayerClub === 'function' ? getPlayerClub() : null);
    if (!nextClub) {
      if (typeof onClose === 'function') onClose();
      return false;
    }
    const prevClubName = ctx.prevClubName || '前所属クラブ';
    const divCode = ctx.divCode || getDivCodeSafe();
    const gmName = (typeof gameState !== 'undefined' && gameState.gmName) || 'L. Vance';
    const targetClean = cleanLabel(nextClub.targetLabel || '上位進出');
    const emblemHtml = typeof getClubEmblemSvg === 'function' ? getClubEmblemSvg(nextClub, 42) : '';
    const isRescue = Boolean(ctx.isMidSeasonRescue);
    const isRestart = Boolean(ctx.isOffseasonRestart);
    const joinedWeek = ctx.joinedWeek || 1;
    const joinedRank = ctx.joinedRank || 1;
    const remainingWeeks = ctx.remainingWeeks || 0;

    const introEyebrow = isRescue ? '緊急オファー' : (isRestart ? '再起の扉' : '深夜のオファー');
    const introTitle = isRescue
      ? `${nextClub.name} からの火消し要請`
      : (isRestart ? `${nextClub.name} で再び挑む` : `${nextClub.name} からの電撃招聘`);
    const introBody = isRescue
      ? `${prevClubName}を離れ失意の中にあった${gmName}のもとへ、シーズン第${joinedWeek}節時点で${joinedRank}位に沈む${nextClub.name}の会長から緊急の電話が入った。「残り${remainingWeeks}試合、この危機を立て直せるのは君しかいない」。再起を懸けた火消し役としての挑戦が始まる。`
      : (isRestart
        ? `${prevClubName}での苦い退任からオフの充電期間を経て、${nextClub.name}の首脳陣が再び${gmName}に白羽の矢を立てた。「過去の経験すべてを糧に、このクラブを押し上げてほしい」。新シーズン開幕へ向けた再出発が決まった。`
        : `${prevClubName}での確かな手腕は、他クラブの首脳陣の目にも留まっていた。深夜に届いた電話の主は${nextClub.name}の会長。「我々の新たな時代を君に託したい」。新たな挑戦への扉が開かれた。`);

    const contractNote = isRescue
      ? `シーズン第${joinedWeek}節（現在${joinedRank}位）からの途中就任として、当クラブの立て直しおよびフットボール部門の統括権限を委任する。`
      : (isRestart
        ? `新体制の再出発にあたり、当クラブの強化編成およびフットボール部門の統括権限を委任する。`
        : `${prevClubName}での実績を評価し、当クラブの強化編成およびフットボール部門の統括権限を委任する。`);

    const pressQuestion = isRescue
      ? `${gmName}新GM、第${joinedWeek}節・${joinedRank}位という苦しい状況での電撃就任となりました。残り${remainingWeeks}試合、まずはどこから手を付けますか？`
      : (isRestart
        ? `${gmName}新GM、${prevClubName}退任を経ての再起となります。新天地${nextClub.name}でどのようなクラブを築いていきますか？`
        : `${gmName}新GM、電撃就任おめでとうございます。${nextClub.name}で最初に何を変えていきたいですか？`);

    const newsKicker = isRescue ? '緊急就任' : (isRestart ? '再起就任' : '電撃就任');
    const newsHeadline = isRescue
      ? `${nextClub.name}、火消し役として${gmName}GMを緊急招聘`
      : (isRestart
        ? `${gmName}氏が${nextClub.name}で再出発「結果で応える」`
        : `${nextClub.name}に${gmName}新GMが電撃就任`);
    const newsLead = isRescue
      ? `第${joinedWeek}節時点で${joinedRank}位に低迷する${nextClub.name}が、${gmName}氏の途中就任を発表。「`
      : (isRestart
        ? `${prevClubName}退任後に休養していた${gmName}氏が${nextClub.name}の新GMに就任。「`
        : `${prevClubName}を離れ新天地へ移った${gmName}氏が就任会見に臨み、「`);

    return openSequence([
      {
        type: 'narrative',
        bg: 'night',
        ambient: 'rain',
        eyebrow: introEyebrow,
        title: introTitle,
        body: introBody
      },
      {
        type: 'contract',
        bg: 'signing',
        docLabel: isRescue ? 'EMERGENCY GM CONTRACT' : 'GENERAL MANAGER CONTRACT',
        docCode: `GM-${String(nextClub.code || nextClub.abbr || nextClub.shortName || nextClub.id || 'CLB').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4)}`,
        clubName: nextClub.name,
        divCode,
        clubSealText: String(nextClub.code || nextClub.abbr || nextClub.shortName || divCode || 'CLUB').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4),
        avatarHtml: emblemHtml,
        title: isRescue ? 'GM 途中就任契約書' : 'GM 就任契約書',
        subtitle: `${nextClub.name} · ${divCode}`,
        rows: isRescue
          ? [
              { label: '就任者', value: gmName },
              { label: '所属', value: `${nextClub.name} / ${divCode}` },
              { label: '就任時点', value: `第${joinedWeek}節・${joinedRank}位（残${remainingWeeks}試合）` },
              { label: '暫定目標', value: targetClean, accent: true }
            ]
          : [
              { label: '就任者', value: gmName },
              { label: '所属', value: `${nextClub.name} / ${divCode}` },
              { label: '今季目標', value: targetClean, accent: true }
            ],
        note: contractNote,
        signerLabel: '新GM 署名',
        signerName: gmName,
        buttonLabel: '署名して就任会見へ'
      },
      {
        type: 'press3d',
        club: nextClub,
        divCode,
        mood: isRescue ? 'crisis' : 'normal',
        questionIndex: 0,
        headerTitle: `${nextClub.name} ${isRescue ? '緊急就任会見' : '就任会見'}`,
        stepLabel: isRescue ? '途中就任' : (isRestart ? '再起デビュー' : '新天地デビュー'),
        mediaName: 'デイリー・フットボール',
        reporterLabel: 'クラブ番記者',
        question: pressQuestion,
        buttonLabel: '翌朝の一面を見る',
        choices: isRescue
          ? [
              {
                label: 'まずは守備と規律を立て直し、確実に勝ち点を拾う',
                reaction: '現実的な再建策に記者席から納得の声が上がった。',
                bold: false,
                stance: '現実主義・立て直し',
                boardDelta: 3,
                moraleDelta: 3
              },
              {
                label: '今の順位は本来の力ではない。ここから一気に巻き返す',
                reaction: '強気な巻き返し宣言にフラッシュが一斉に焚かれた。',
                bold: true,
                stance: '逆襲宣言',
                boardDelta: 2,
                moraleDelta: 5
              },
              {
                label: '来季を見据え、若手と現有戦力の見極めから始める',
                reaction: '中長期的な視点にフロント陣も頷いている。',
                bold: false,
                stance: '来季見据えた再編',
                boardDelta: 2,
                moraleDelta: 2
              }
            ]
          : [
              {
                label: '即座に競争力を高め、目標の達成を最優先する',
                reaction: '強気な所信表明に会場からフラッシュが一斉に焚かれた。',
                bold: true,
                stance: '即戦力・勝負宣言',
                boardDelta: 3,
                moraleDelta: 4
              },
              {
                label: 'クラブの土台を見極め、持続的に勝てる組織を作る',
                reaction: '落ち着いた語り口に地元記者が大きく頷いた。',
                bold: false,
                stance: '堅実再建宣言',
                boardDelta: 2,
                moraleDelta: 2
              },
              {
                label: '若手と発掘力を活かし、新時代の象徴を育てる',
                reaction: '未来志向の言葉にサポーターの期待が高まっている。',
                bold: false,
                stance: '育成刷新宣言',
                boardDelta: 1,
                moraleDelta: 3
              }
            ],
        onCommit: (picked) => {
          if (picked && nextClub) {
            nextClub.boardConfidence = clamp(Math.round((nextClub.boardConfidence ?? 75) + (picked.boardDelta || 0)), 0, 100);
          }
          return {
            divCode,
            dateText: getDateTextSafe(),
            kicker: newsKicker,
            kickerTone: isRescue ? 'danger' : 'gold',
            subKicker: `${nextClub.name} 新体制`,
            headline: newsHeadline,
            byline: `${divCode}担当・本紙特派員`,
            lead: `${newsLead}${picked ? picked.label : ''}」と新体制の指針を掲げた。`,
            photoBg: 'assets/images/ui/cin_signing_bg.webp',
            photoOverlayHtml: emblemHtml,
            photoCaption: isRescue ? `緊急登板 ${nextClub.name} へ着任` : `新天地 ${nextClub.name} へ着任`,
            sideNotes: [
              {
                tag: '本紙解説',
                source: '移籍・人事担当',
                body: isRescue
                  ? `残り${remainingWeeks}試合での緊急登板。まずはロッカールームの立て直しと残留確保が至上命題となる。`
                  : `${prevClubName}での経験を胸に挑む新天地。最初の移籍市場での動きに視線が集中している。`
              }
            ],
            deltas: picked ? [{ label: '理事会評価', val: `+${picked.boardDelta}`, pos: true }] : [],
            indexPages: ['2面 就任会見全文', '3面 戦力診断', '5面 クラブ分析'],
            earText: '2面 会見全文 / 3面 戦力診断'
          };
        }
      },
      {
        type: 'morning',
        bg: 'morning',
        meta: `${divCode} · ${getDateTextSafe()}`,
        headline: newsHeadline,
        lead: '',
        buttonLabel: isRescue ? '引き継ぎ報告へ' : '新クラブハウスへ'
      }
    ], { onClose });
  }

  // ==========================================================================
  // 案C：大型補強・新監督就任の「契約書サイン＆翌朝一面」
  // ==========================================================================
  function openSigningCinema(ctx = {}, onClose) {
    const club = ctx.club || (typeof getPlayerClub === 'function' ? getPlayerClub() : null);
    if (!club) {
      if (typeof onClose === 'function') onClose();
      return false;
    }
    const divCode = getDivCodeSafe();
    const dateStr = getDateTextSafe();
    const gmName = (typeof gameState !== 'undefined' && gameState.gmName) || 'L. Vance';
    const curSym = typeof getCurrencySymbol === 'function' ? getCurrencySymbol() : '£';

    if (ctx.kind === 'manager' && ctx.manager) {
      const mgr = ctx.manager;
      const avatarHtml = typeof getManagerAvatarHtml === 'function' ? getManagerAvatarHtml(mgr, 'avatar-md', 48) : '';
      const tacticLabel = ctx.tacticLabel || mgr.preferredTactic || 'バランス';
      return openSequence([
        {
          type: 'contract',
          bg: 'signing',
          docLabel: 'FIRST TEAM MANAGER CONTRACT',
          docCode: `MGR-${String(club.code || club.abbr || club.shortName || club.id || 'CLB').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4)}`,
          clubName: club.name,
          divCode,
          dateText: dateStr,
          clubSealText: String(club.code || club.abbr || club.shortName || divCode || 'CLUB').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4),
          avatarHtml,
          title: 'トップチーム監督 契約書',
          subtitle: `${club.name} · ${divCode}`,
          rows: [
            { label: '監督', value: `${mgr.name} / ${mgr.nationality || ''} ${mgr.age || 45}歳` },
            { label: '契約条件', value: `週給 ${curSym}${mgr.weeklyWage || 50}k / ${mgr.contractYears || 3}年契約` },
            { label: '基本方針', value: `${mgr.preferredFormation || '4-3-3'} / ${tacticLabel}`, accent: true }
          ],
          note: `当クラブトップチームの指揮およびチーム編成に関する協議権限を委任する。`,
          signerLabel: '契約当事者 署名',
          signerName: `${gmName}  ×  ${mgr.name}`,
          buttonLabel: '契約書に署名する'
        },
        {
          type: 'morning',
          bg: 'morning',
          divCode,
          dateText: dateStr,
          kicker: '新監督',
          subKicker: `${club.name} 新体制`,
          headline: `${club.name}新監督に${mgr.name}氏が正式就任`,
          byline: `${club.name}番・本紙取材班`,
          lead: `${club.name}は新指揮官として${mgr.name}氏と${mgr.contractYears || 3}年契約を締結した。得意の${mgr.preferredFormation || '4-3-3'}と${tacticLabel}でチーム刷新へ挑む。`,
          photoBg: 'assets/images/ui/cin_signing_bg.webp',
          photoOverlayHtml: avatarHtml,
          photoCaption: `${mgr.name} 新監督`,
          sideNotes: [
            {
              tag: '戦術解説',
              source: '元代表・本紙評論家',
              body: `${mgr.preferredFormation || '4-3-3'}と${tacticLabel}が既存戦力へどこまで噛み合うかが序盤戦の焦点となる。`
            },
            {
              tag: 'クラブ談話',
              source: 'フロント関係者',
              body: `${gmName}GMが掲げる中長期の強化方針と一致した人選。全面的なバックアップを行う。`
            }
          ],
          indexPages: ['2面 新監督プロフィール', '4面 予想布陣', '6面 日程'],
          earText: '2面 経歴 / 4面 予想布陣',
          buttonLabel: '閉じる'
        }
      ], { onClose });
    }

    // 大型選手獲得
    const pl = ctx.player;
    if (!pl) {
      if (typeof onClose === 'function') onClose();
      return false;
    }
    const ovr = typeof getPlayerOverallRating === 'function' ? getPlayerOverallRating(pl) : (pl.ovr || 80);
    const avatarHtml = typeof getPlayerAvatarHtml === 'function' ? getPlayerAvatarHtml(pl, club, 'avatar-md', 48) : '';
    const feeText = ctx.dealType === 'free_agent'
      ? `${curSym}0 フリー移籍`
      : (typeof formatMoney === 'function' ? formatMoney(ctx.fee || 0) : `${curSym}${ctx.fee || 0}k`);
    const years = pl.contractYears || ctx.years || 4;
    const pos = pl.primaryPosition || pl.pos || 'FW';

    const tierPraise = ovr >= 84
      ? '欧州屈指の実力者'
      : (ovr >= 80 ? 'リーグトップクラスの実力者' : '即戦力クラスの注目株');

    return openSequence([
      {
        type: 'contract',
        bg: 'signing',
        docLabel: 'PLAYER REGISTRATION AGREEMENT',
        docCode: `REG-${String(club.code || club.abbr || club.shortName || club.id || 'CLB').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4)}`,
        clubName: club.name,
        divCode,
        dateText: dateStr,
        clubSealText: String(club.code || club.abbr || club.shortName || divCode || 'CLUB').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4),
        avatarHtml,
        title: '選手登録契約書',
        subtitle: `${club.name} · ${divCode}`,
        rows: [
          { label: '契約選手', value: `${pl.fullName || pl.name} / ${pos}`, accent: true },
          { label: '移籍金', value: feeText },
          { label: '契約条件', value: `週給 ${curSym}${pl.wage || 40}k / ${years}年 / #${pl.squadNumber || '-'}` }
        ],
        note: `当クラブの登録選手として、公式戦およびチーム活動に関する諸規程を遵守する。`,
        signerLabel: '当事者 署名',
        signerName: `${gmName}  ×  ${pl.name}`,
        buttonLabel: '契約書に署名する'
      },
      {
        type: 'morning',
        bg: 'morning',
        divCode,
        dateText: dateStr,
        kicker: (() => {
          const feeNum = Number(fee) || 0;
          const ageNum = Number(pl.age) || 24;
          if (feeNum >= 50000) return '大型補強';
          if (ageNum <= 21) return '逸材確保';
          const kickers = ['移籍成立', '完全移籍', '電撃獲得', '待望の補強'];
          const seed = String(pl.id || pl.name || '').split('').reduce((a, c) => a + c.charCodeAt(0), 0);
          return kickers[seed % kickers.length];
        })(),
        kickerTone: 'gold',
        subKicker: `${club.name} 戦力強化`,
        headline: (() => {
          const feeNum = Number(fee) || 0;
          const ageNum = Number(pl.age) || 24;
          const pFull = pl.fullName || pl.name;
          if (feeNum >= 50000) return `${club.name}、${pFull}を大型補強　${feeText}で決着`;
          if (ageNum <= 21) return `${club.name}が逸材${pFull}を確保　未来を託す契約`;
          const variants = [
            `${club.name}、${pFull}の完全移籍を発表　新戦力合流`,
            `${club.name}が${pos}の${pFull}を獲得　戦力強化へ前進`,
            `${club.name}、待望の${pFull}獲得が決定　${years}年契約`,
            `${club.name}が${pFull}を電撃獲得　加入が正式決定`
          ];
          const seed = String(pl.id || pl.name || '').split('').reduce((a, c) => a + c.charCodeAt(0), 0);
          return variants[seed % variants.length];
        })(),
        byline: '移籍市場担当・本紙特派員',
        lead: `${club.name}は${feeText}で${pos}の${pl.fullName || pl.name}を獲得し、${years}年契約を結んだ。${gmName}GMが仕掛けた大型補強により、今季の戦力図が大きく塗り替わる。`,
        photoBg: 'assets/images/ui/cin_signing_bg.webp',
        photoOverlayHtml: avatarHtml,
        photoCaption: `背番号 #${pl.squadNumber || '-'}　${pl.name}`,
        sideNotes: [
          {
            tag: '市場解説',
            source: '本紙移籍担当',
            body: `${tierPraise}を${feeText}で確保。${club.name}の本気度がライバル各クラブへ強く印象づけられた。`
          },
          {
            tag: '現地の声',
            source: '練習場前・地元サポーター',
            body: `まさに欲しかったポジションの主軸級。デビュー戦のスタジアムは満員になるはずだ。`
          }
        ],
        indexPages: ['2面 移籍交渉の裏側', '3面 選手能力詳細', '5面 予想先発'],
        earText: '2面 交渉舞台裏 / 3面 詳細',
        buttonLabel: '閉じる'
      }
    ], { onClose });
  }

  // ==========================================================================
  // 案D：理事会の緊急招集（解任危機・赤字警告の「短期公約」面談＆回収）
  // ==========================================================================
  function openBoardCrisisSummit(club, reason = 'confidence', onClose) {
    const targetClub = club || (typeof getPlayerClub === 'function' ? getPlayerClub() : null);
    if (!targetClub) {
      if (typeof onClose === 'function') onClose();
      return false;
    }
    const gmName = (typeof gameState !== 'undefined' && gameState.gmName) || 'L. Vance';
    const divCode = getDivCodeSafe();
    const dateStr = getDateTextSafe();
    const isFinance = reason === 'finance';
    const fundsText = typeof formatMoney === 'function' ? formatMoney(targetClub.funds || 0) : '£0';

    const narrativeTitle = isFinance ? '緊急財務会議 最後通牒' : '緊急理事会 信任の瀬戸際';
    const narrativeBody = isFinance
      ? `クラブの保有資金は${fundsText}まで落ち込み、経営陣の危機感は限界に達していた。会長は重い口調で告げる。「このままではクラブの存続が危うい。次の5試合で立て直しの道筋を示してもらいたい」。`
      : `不振が続き、理事会評価は${Math.round(targetClub.boardConfidence || 30)}まで急落した。静まり返った会議室で会長が口を開く。「これ以上の猶予はない。次の5試合で明確な結果を示せなければ、体制の刷新を検討せざるを得ない」。`;

    const thirdOption = isFinance
      ? {
          type: 'finance_recover',
          title: '5試合以内にクラブ資金を黒字へ戻す',
          meta: '期限 5試合  /  達成 +14  /  未達 -14',
          targetValue: 0
        }
      : {
          type: 'youth_3',
          title: '5試合で21歳以下の若手を延べ3名起用する',
          meta: '期限 5試合  /  達成 +12  /  未達 -12',
          targetValue: 3
        };

    const options = [
      {
        type: 'points_9',
        title: '次の5試合で勝ち点9以上を奪う',
        meta: '期限 5試合  /  達成 +14  /  未達 -14',
        targetValue: 9
      },
      {
        type: 'wins_3',
        title: '次の5試合で3勝以上を挙げる',
        meta: '期限 5試合  /  達成 +14  /  未達 -14',
        targetValue: 3
      },
      thirdOption
    ];

    return openSequence([
      {
        type: 'narrative',
        bg: 'boardroom',
        ambient: 'rain',
        eyebrow: '理事会緊急招集',
        title: narrativeTitle,
        body: narrativeBody
      },
      {
        type: 'pledge_pick',
        bg: 'boardroom',
        eyebrow: isFinance ? '財務立て直し公約' : '進退を懸けた短期公約',
        title: '短期公約の提示',
        body: `${gmName}GMの進退を懸けた5試合が始まる。達成すれば信頼を回復し、未達なら厳しい処分が下される。`,
        options,
        buttonLabel: 'この公約で理事会と合意する',
        onSelectCommit: (opt) => {
          if (!opt || typeof gameState === 'undefined') return null;
          const pledge = {
            active: true,
            season: gameState.season || 1,
            clubId: targetClub.id,
            reason,
            type: opt.type,
            title: opt.title,
            targetValue: opt.targetValue,
            matchesTarget: 5,
            matchesPlayed: 0,
            pointsEarned: 0,
            winsEarned: 0,
            u21Apps: 0,
            createdDate: dateStr
          };
          gameState.gmShortTermPledge = pledge;
          if (!gameState.gmCinemaFlags || typeof gameState.gmCinemaFlags !== 'object') {
            gameState.gmCinemaFlags = {};
          }
          gameState.gmCinemaFlags[`crisisSummitS${gameState.season || 1}`] = true;

          if (typeof addJournalEntry === 'function') {
            addJournalEntry({
              category: 'club',
              title: `理事会緊急公約：${opt.title}`,
              detail: `期限5試合の進退を懸けた公約を理事会と合意`
            });
          }
          if (typeof addNewsItem === 'function') {
            addNewsItem({
              category: 'クラブ',
              headline: `${targetClub.name}緊急理事会　${gmName}GMに5試合の猶予`,
              lead: `理事会との緊急面談で「${opt.title}」を公約。今後の5試合が大きな分岐点となる。`,
              highlight: true,
              clubId: targetClub.id
            });
          }
          const emblemHtml = typeof getClubEmblemSvg === 'function' ? getClubEmblemSvg(targetClub, 48) : '';
          return {
            divCode,
            dateText: dateStr,
            kicker: '緊急事態',
            kickerTone: 'danger',
            subKicker: `${targetClub.name} 理事会通告`,
            headline: `${targetClub.name}緊急理事会　${gmName}GMに5試合の最終通告`,
            byline: `${targetClub.name}番・本紙取材班`,
            lead: `緊迫した緊急理事会の末、${gmName}GMは「${opt.title}」を掲げて続投の猶予を得た。次節からの5試合が命運を分ける。`,
            photoBg: 'assets/images/ui/event_boardroom.webp',
            photoOverlayHtml: emblemHtml,
            photoCaption: '緊迫のクラブ本部会議室',
            sideNotes: [
              {
                tag: '本紙取材',
                source: 'クラブ関係者談',
                body: `理事会内部の空気は極めて厳しい。期限の5試合で明確な結果を示せるかがすべてだ。`
              }
            ],
            indexPages: ['2面 緊急理事会詳報', '4面 次5試合日程', '6面 順位表'],
            earText: '2面 理事会詳報 / 4面 日程',
            buttonLabel: 'クラブハウスへ戻る'
          };
        }
      },
      {
        type: 'morning',
        bg: 'morning',
        meta: `${divCode} · ${dateStr}`,
        headline: `${targetClub.name}緊急理事会`,
        lead: '',
        buttonLabel: 'クラブハウスへ戻る'
      }
    ], { onClose });
  }

  function maybeTriggerBoardCrisisSummit(club) {
    if (typeof gameState === 'undefined' || !club || gameState.isGameOver || gameState.isSeasonOver) return false;
    if (typeof isFastForwardingSeason !== 'undefined' && isFastForwardingSeason) return false;
    if (gameState.gmShortTermPledge && gameState.gmShortTermPledge.active) return false;
    if (!gameState.gmCinemaFlags || typeof gameState.gmCinemaFlags !== 'object') {
      gameState.gmCinemaFlags = {};
    }
    const seasonKey = `crisisSummitS${gameState.season || 1}`;
    if (gameState.gmCinemaFlags[seasonKey]) return false;

    const conf = Number(club.boardConfidence ?? 75);
    const funds = Number(club.funds ?? 0);
    if (conf <= 35 && (gameState.currentWeek || 0) >= 4) {
      return openBoardCrisisSummit(club, 'confidence');
    }
    if (funds < 0 && (gameState.currentWeek || 0) >= 3) {
      return openBoardCrisisSummit(club, 'finance');
    }
    return false;
  }

  function recordMatchForShortTermPledge(matchData) {
    if (typeof gameState === 'undefined' || !gameState.gmShortTermPledge || !gameState.gmShortTermPledge.active) return false;
    const club = typeof getPlayerClub === 'function' ? getPlayerClub() : null;
    const p = gameState.gmShortTermPledge;
    if (!club || p.clubId !== club.id) return false;
    if (!matchData || matchData.isPreseason) return false;

    const pGoals = Number(matchData.playerGoals ?? matchData.myGoals ?? 0);
    const oGoals = Number(matchData.oppGoals ?? matchData.enemyGoals ?? 0);
    const pts = pGoals > oGoals ? 3 : (pGoals === oGoals ? 1 : 0);

    p.matchesPlayed = (p.matchesPlayed || 0) + 1;
    p.pointsEarned = (p.pointsEarned || 0) + pts;
    if (pts === 3) p.winsEarned = (p.winsEarned || 0) + 1;

    const u21Starters = (club.players || []).filter(pl => pl && !pl.isRetired && pl.isStarter && (pl.age || 25) <= 21).length;
    p.u21Apps = (p.u21Apps || 0) + u21Starters;

    const checkAchieved = () => {
      if (p.type === 'points_9') return p.pointsEarned >= p.targetValue;
      if (p.type === 'wins_3') return p.winsEarned >= p.targetValue;
      if (p.type === 'finance_recover') return (club.funds || 0) >= 0;
      if (p.type === 'youth_3') return p.u21Apps >= p.targetValue;
      return false;
    };

    const achieved = checkAchieved();
    const finished = achieved || p.matchesPlayed >= (p.matchesTarget || 5);
    if (!finished) return false;

    p.active = false;
    p.achieved = achieved;
    const delta = achieved ? (p.type === 'youth_3' ? 12 : 14) : (p.type === 'youth_3' ? -12 : -14);
    club.boardConfidence = clamp(Math.round((club.boardConfidence ?? 50) + delta), 5, 100);
    if (!achieved && club.boardConfidence <= 15 && !gameState.isSeasonOver && !gameState.isGameOver) {
      gameState.pendingBoardCrisis = true;
      gameState.pendingBoardCrisisReason = 'pledge_failed';
    }

    const gmName = gameState.gmName || 'L. Vance';
    const divCode = getDivCodeSafe();
    const dateStr = getDateTextSafe();
    const headline = achieved
      ? `${gmName}GMが理事会公約を達成　信任を劇的に回復`
      : `${gmName}GM、理事会公約は未達　進退問題が再燃`;
    const lead = achieved
      ? `進退を懸けた5試合の短期公約「${p.title}」を見事に達成。理事会からの信頼を大きく取り戻した。`
      : `期限の5試合を終え、公約「${p.title}」は達成ならず。理事会の視線は一層厳しさを増している。`;

    if (typeof addJournalEntry === 'function') {
      addJournalEntry({
        category: 'club',
        title: achieved ? `短期公約を達成：${p.title}` : `短期公約が未達：${p.title}`,
        detail: `${p.matchesPlayed}試合消化 / 勝点${p.pointsEarned} / 理事会評価 ${delta > 0 ? '+' : ''}${delta}`
      });
    }
    if (typeof addNewsItem === 'function') {
      addNewsItem({ category: 'クラブ', headline, lead, highlight: true, clubId: club.id });
    }

    if (typeof isFastForwardingSeason !== 'undefined' && isFastForwardingSeason) return true;

    const emblemHtml = typeof getClubEmblemSvg === 'function' ? getClubEmblemSvg(club, 48) : '';
    return openSequence([
      {
        type: 'morning',
        bg: 'morning',
        divCode,
        dateText: dateStr,
        kicker: achieved ? '信任回復' : '進退危機',
        kickerTone: achieved ? 'gold' : 'danger',
        subKicker: `${club.name} 短期公約判定`,
        headline,
        byline: `${club.name}番・本紙取材班`,
        lead,
        photoBg: 'assets/images/ui/event_boardroom.webp',
        photoOverlayHtml: emblemHtml,
        photoCaption: achieved ? '公約達成で信任回復' : '理事会評価が急落',
        sideNotes: [
          {
            tag: '本紙寸評',
            source: 'フットボール部デスク',
            body: achieved
              ? `背水の陣で公約「${p.title}」を完遂。クラブ内の動揺を一掃する価値ある結果だ。`
              : `公約「${p.title}」に届かず、フロントへの風当たりは限界に近づいている。`
          }
        ],
        deltas: [{ label: '理事会評価', val: `${delta > 0 ? '+' : ''}${delta}`, pos: delta > 0 }],
        indexPages: ['2面 5試合の軌跡', '4面 クラブ情勢', '6面 次節展望'],
        earText: '2面 詳報 / 4面 クラブ情勢',
        buttonLabel: '閉じる'
      }
    ]);
  }

  function isOpen() {
    return Boolean(_state);
  }

  global.GmCinemaEvents = {
    openSequence,
    openPress3D,
    openSeasonEpilogue,
    openTransferAppointmentCinema,
    openSigningCinema,
    openBoardCrisisSummit,
    maybeTriggerBoardCrisisSummit,
    recordMatchForShortTermPledge,
    buildOfficialContractHtml,
    buildMorningNewspaperHtml,
    getPressOrbIconSvg,
    isOpen,
    detectPressMood
  };
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
