import os, sys, pathlib, json
sys.stdout.reconfigure(encoding='utf-8')
from playwright.sync_api import sync_playwright

url = pathlib.Path(os.path.abspath('index.html')).as_uri()
sec_json = pathlib.Path('assets/dialogue/secretary.json').read_text(encoding='utf-8')
mgr_json = pathlib.Path('assets/dialogue/manager.json').read_text(encoding='utf-8')
errors = []

JS_VERIFY = r"""([sStr, mStr]) => {
  DialogueStore.registerPack('secretary', JSON.parse(sStr));
  DialogueStore.registerPack('manager', JSON.parse(mStr));
  setupNewGame();
  document.body.classList.remove('main-menu-active');
  document.querySelectorAll('#main-menu-screen, .main-menu-screen').forEach(el => el.classList.add('hidden'));
  const app = document.getElementById('app-container');
  if (app) { app.classList.remove('app-hidden'); app.classList.remove('hidden'); }
  if (typeof CinematicOverlay !== 'undefined' && CinematicOverlay) {
    CinematicOverlay.enqueue = (cfg, onComplete) => { if (typeof onComplete === 'function') onComplete(); return true; };
  }
  window.confirm = () => true;
  const pc = getPlayerClub();
  pc.funds = 500000;

  const closeAllGmModals = () => {
    for (let i = 0; i < 12; i++) {
      const ov = document.getElementById('gm-modal-overlay');
      if (!ov || ov.classList.contains('hidden')) break;
      const vnNext = ov.querySelector('[data-vn-page-next]');
      if (vnNext && !vnNext.classList.contains('hidden') && vnNext.offsetParent !== null) {
        vnNext.click();
      } else {
        const btn = ov.querySelector('.modal-actions .btn-primary, .modal-actions .btn');
        if (btn) btn.click();
        else break;
      }
    }
  };
  closeAllGmModals();

  // 1. 契約満了のまま新シーズン開幕
  gameState.isSeasonOver = true;
  gameState.pendingBoardCrisis = false;
  pc.manager.contractYears = 0;
  pc.manager.age = 45;
  startNextSeason();
  closeAllGmModals();

  const dutyEl = document.querySelector('[data-duty-action="open-manager-renewal-decision"]');
  const afterStart = {
    contractYears: pc.manager.contractYears,
    pendingFlag: gameState.pendingManagerRenewalDecision,
    dutyPresent: Boolean(dutyEl),
    dutyIsCritical: Boolean(dutyEl && dutyEl.classList.contains('duty-critical')),
    dutyBadge: dutyEl?.querySelector('.duty-icon-pill')?.textContent?.trim() || '',
    dutyTitle: dutyEl?.querySelector('.gm-task-title')?.textContent?.trim() || ''
  };

  // 2. 未解決のまま日程進行ブロック確認
  const blocked = advanceOneDay();
  const card = document.querySelector('#gm-modal-overlay .modal-card');
  const cr = card ? card.getBoundingClientRect() : null;
  const modalAfterBlock = {
    blocked,
    open: !document.getElementById('gm-modal-overlay').classList.contains('hidden'),
    title: document.getElementById('modal-title')?.textContent?.trim(),
    speech: document.getElementById('modal-description')?.textContent?.trim()?.slice(0, 70),
    overflowX: Boolean(cr && cr.right > window.innerWidth + 2)
  };

  // 3. パターンA: 続投する（2年延長）を選択
  const vnNext1 = document.querySelector('#gm-modal-overlay [data-vn-page-next]');
  if (vnNext1 && !vnNext1.classList.contains('hidden') && vnNext1.offsetParent !== null) vnNext1.click();
  const keepBtn = Array.from(document.querySelectorAll('#gm-modal-overlay .modal-actions button')).find(b => b.textContent.includes('続投'));
  if (keepBtn) keepBtn.click();

  const afterKeep = {
    contractYears: pc.manager.contractYears,
    pendingFlag: gameState.pendingManagerRenewalDecision,
    dutyStillPresent: Boolean(document.querySelector('[data-duty-action="open-manager-renewal-decision"]')),
    mgrReplyOpen: !document.getElementById('gm-modal-overlay').classList.contains('hidden'),
    mgrReplyTitle: document.getElementById('modal-title')?.textContent?.trim(),
    hasAvatarCanvas: Boolean(document.querySelector('#gm-modal-secretary-box canvas'))
  };
  closeAllGmModals();

  // 4. パターンB: 再度契約満了状態にして「新監督へ交代する」→ hireNewManager
  pc.manager.contractYears = 0;
  gameState.pendingManagerRenewalDecision = true;
  renderAll();
  openManagerRenewalDecisionModal();
  const vnNext2 = document.querySelector('#gm-modal-overlay [data-vn-page-next]');
  if (vnNext2 && !vnNext2.classList.contains('hidden') && vnNext2.offsetParent !== null) vnNext2.click();
  const replaceBtn = Array.from(document.querySelectorAll('#gm-modal-overlay .modal-actions button')).find(b => b.textContent.includes('交代'));
  if (replaceBtn) replaceBtn.click();
  const hireModalOpen = !document.getElementById('manager-hire-modal').classList.contains('hidden');
  const cand = (gameState.freeManagers || [])[0];
  const hired = cand ? hireNewManager(cand.id) : false;
  const afterReplace = {
    hireModalOpen,
    hired,
    pendingFlag: gameState.pendingManagerRenewalDecision,
    newMgrYears: pc.manager.contractYears,
    dutyStillPresent: Boolean(document.querySelector('[data-duty-action="open-manager-renewal-decision"]'))
  };

  return { afterStart, modalAfterBlock, afterKeep, afterReplace };
}"""

with sync_playwright() as p:
    browser = p.chromium.launch(channel='msedge', headless=True)
    for label, vp in [('PC_1280', {'width': 1280, 'height': 800}), ('MOB_390', {'width': 390, 'height': 844})]:
        page = browser.new_page(viewport=vp)
        page.route('**/*', lambda r: r.abort() if r.request.url.startswith('http') else r.continue_())
        page.on('pageerror', lambda e: errors.append(f'{label}: {e}'))
        page.goto(url, wait_until='domcontentloaded')
        page.wait_for_timeout(350)
        res = page.evaluate(JS_VERIFY, [sec_json, mgr_json])
        print(f'{label}:', json.dumps(res, ensure_ascii=False))
        page.close()
    browser.close()
print('PAGE_ERRORS:', errors)
