/**
 * 数学通 v1.15.0 PWA 应用入口：极简首屏壳 + 全视图/弹窗按需动态加载 + 默认静音 + KaTeX 异步回填
 */

import { icon } from './components/icons.js';
import { renderPwaGuide } from './components/pwa-guide.js';
import { sfx } from './components/sfx.js';
import { initCoreData } from './data-loader.js';
import { hydratePendingMath } from './math-render.js';
import { store } from './store.js';
import { renderTodayView } from './views/today.js';

const viewRoot = document.getElementById('view-root');
const navItems = Array.from(document.querySelectorAll('.nav-item'));
const themeBtn = document.getElementById('btn-theme-toggle');
const themeIcon = document.getElementById('theme-icon');
const soundBtn = document.getElementById('btn-sound-toggle');
const soundIcon = document.getElementById('sound-icon');
const metaThemeColor = document.getElementById('meta-theme-color');
const toastRoot = document.getElementById('toast-root');
const juniorQuickBtn = document.getElementById('btn-junior-quick');

let currentTab = 'today';
let toastTimer = null;
let juniorDrawerReady = null;

window.__hydrateMath = () => hydratePendingMath(document);
window.__openAiWithImage = (imgUrl) => {
  appContext.openAiDrawer({
    initialImage: imgUrl,
    initialPrompt: '请帮我检查草稿纸上的演算过程，指出哪一步算错或思路卡壳，用大白话教我怎么改。'
  });
};

function showToast(msg) {
  toastRoot.textContent = msg;
  toastRoot.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastRoot.classList.add('hidden');
  }, 2400);
}

function applyTheme(theme) {
  const isDark = theme === 'dark';
  document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
  themeIcon.innerHTML = icon(isDark ? 'sun' : 'moon', 17);
  metaThemeColor?.setAttribute('content', isDark ? '#0B1120' : '#F4F6FA');
}

function applySoundIcon(enabled) {
  soundIcon.innerHTML = icon(enabled ? 'volume' : 'volumeOff', 17);
  soundBtn.style.color = enabled ? 'var(--primary)' : 'var(--text-muted)';
}

async function ensureJuniorDrawer() {
  if (!juniorDrawerReady) {
    juniorDrawerReady = import('./components/junior-drawer.js').then((mod) => {
      mod.initJuniorDrawer();
      return mod;
    });
  }
  return juniorDrawerReady;
}

const VIEW_LOADERS = {
  today: async () => renderTodayView,
  formulas: async () => (await import('./views/formulas.js')).renderFormulasView,
  problems: async () => (await import('./views/problems.js')).renderProblemsView,
  profile: async () => (await import('./views/profile.js')).renderProfileView
};

const appContext = {
  navigate(tab, params = {}) {
    if (!VIEW_LOADERS[tab]) return;
    currentTab = tab;
    navItems.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    renderCurrent(params);
    window.scrollTo({ top: 0, behavior: 'instant' });
  },
  refresh() {
    renderCurrent();
  },
  async openJunior(juniorId = null) {
    const mod = await ensureJuniorDrawer();
    mod.openJuniorDrawer(juniorId);
  },
  async openJuniorLesson(lessonId = null) {
    if (juniorDrawerReady) (await juniorDrawerReady).closeJuniorDrawer();
    const { openJuniorLesson } = await import('./components/micro-lesson-modal.js');
    openJuniorLesson({
      lessonId,
      onFinish: () => renderCurrent()
    });
  },
  async openHighschoolLesson(lessonId = null) {
    if (juniorDrawerReady) (await juniorDrawerReady).closeJuniorDrawer();
    const { openHighschoolLesson } = await import('./components/micro-lesson-modal.js');
    openHighschoolLesson({
      lessonId,
      onFinish: () => renderCurrent()
    });
  },
  async openDailyChallenge(gradeId) {
    const { openDailyChallenge } = await import('./components/challenge-modal.js');
    openDailyChallenge({
      gradeId: gradeId || store.getState().activeGrade || 'g1',
      onFinish: () => renderCurrent()
    });
  },
  async openTrapBlitz(gradeId) {
    const { openTrapBlitz } = await import('./components/challenge-modal.js');
    openTrapBlitz({
      gradeId: gradeId || store.getState().activeGrade || 'g1',
      onFinish: () => renderCurrent()
    });
  },
  async openScratchpad(clearOld = false) {
    const { openScratchpad } = await import('./components/scratchpad.js');
    openScratchpad(clearOld);
  },
  async openDiagnostic(viewReportOnly = false) {
    const { openDiagnosticModal } = await import('./components/diagnostic-modal.js');
    openDiagnosticModal({
      ctx: appContext,
      viewReportOnly,
      onFinish: () => renderCurrent()
    });
  },
  async openSprint() {
    const { openSprintModal } = await import('./components/sprint-modal.js');
    openSprintModal({
      ctx: appContext,
      onFinish: () => renderCurrent()
    });
  },
  async openSkillTree() {
    const { openSkillTreeModal } = await import('./components/skill-tree.js');
    openSkillTreeModal({
      ctx: appContext,
      onFinish: () => renderCurrent()
    });
  },
  async openVariant(opts = {}) {
    const { openVariantModal } = await import('./components/variant-gen.js');
    openVariantModal({
      ...opts,
      onFinish: () => renderCurrent()
    });
  },
  async openMarbleslides(levelId = null) {
    const { openMarbleslidesModal } = await import('./components/marbleslides-modal.js');
    openMarbleslidesModal({
      levelId,
      onFinish: () => renderCurrent()
    });
  },
  async openSmartScore(opts = {}) {
    const { openSmartScoreModal } = await import('./components/smartscore-modal.js');
    openSmartScoreModal({
      ctx: appContext,
      ...opts,
      onFinish: () => renderCurrent()
    });
  },
  async openReview() {
    const { openReviewModal } = await import('./components/review-modal.js');
    openReviewModal({
      ctx: appContext,
      onFinish: () => renderCurrent()
    });
  },
  async openAiDrawer(opts = null) {
    const { openAiDrawer } = await import('./components/ai-drawer.js');
    const normalized = opts && ('initialImage' in opts || 'context' in opts || 'initialPrompt' in opts)
      ? opts
      : { context: opts };
    openAiDrawer({
      ...normalized,
      ctx: appContext
    });
  },
  async openBossRush() {
    const { openBossRushModal } = await import('./components/boss-rush-modal.js');
    openBossRushModal({
      ctx: appContext,
      onFinish: () => renderCurrent()
    });
  },
  async openSolid3D() {
    const { openSolid3DModal } = await import('./components/solid-3d-modal.js');
    openSolid3DModal({
      onFinish: () => renderCurrent()
    });
  },
  async openWrongPrint(opts = {}) {
    const { openWrongPrintSheet } = await import('./components/print-sheet.js');
    openWrongPrintSheet(opts);
  },
  async openWeeklyCard() {
    const { openWeeklyCardModal } = await import('./components/weekly-card.js');
    openWeeklyCardModal({ ctx: appContext });
  },
  async openPhotoWrong(opts = {}) {
    const { openPhotoWrongModal } = await import('./components/photo-wrong-modal.js');
    openPhotoWrongModal({
      ctx: appContext,
      ...opts,
      onFinish: () => renderCurrent()
    });
  },
  async openGraphPlotter(opts = {}) {
    const { openGraphPlotterModal } = await import('./components/graph-plotter-modal.js');
    openGraphPlotterModal({
      ...opts,
      onFinish: () => renderCurrent()
    });
  },
  toast: showToast
};

async function renderCurrent(params = {}) {
  const loader = VIEW_LOADERS[currentTab] || VIEW_LOADERS.today;
  try {
    const renderer = await loader();
    await renderer(viewRoot, appContext, params);
    hydratePendingMath(viewRoot);
  } catch (err) {
    viewRoot.innerHTML = `
      <div class="card empty-state">
        页面加载遇到问题：${err.message}<br>
        <button type="button" class="btn btn-soft btn-sm mt-12" id="btn-retry-view">重新加载</button>
      </div>
    `;
    viewRoot.querySelector('#btn-retry-view')?.addEventListener('click', () => renderCurrent(params));
  }
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let refreshing = false;

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || refreshing) return;
      refreshing = true;
      window.location.reload();
    });

    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('./sw.js', { updateViaCache: 'none' })
        .then((reg) => reg.update().catch(() => {}))
        .catch(() => {
          // 本地或受限环境静默跳过
        });
    });
  }
}

async function bootstrap() {
  const initialState = store.getState();
  applyTheme(initialState.theme);
  applySoundIcon(initialState.soundEnabled);
  renderPwaGuide();
  registerServiceWorker();

  themeBtn.addEventListener('click', () => {
    const next = store.getState().theme === 'dark' ? 'light' : 'dark';
    store.setTheme(next);
    applyTheme(next);
    sfx.tap();
  });

  soundBtn.addEventListener('click', () => {
    const next = !store.getState().soundEnabled;
    store.setSoundEnabled(next);
    applySoundIcon(next);
    if (next) sfx.correct();
    showToast(next ? '已开启轻音效' : '已静音（晚自习安心刷题）');
  });

  juniorQuickBtn.addEventListener('click', () => {
    sfx.tap();
    appContext.openJunior(null);
  });

  navItems.forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      appContext.navigate(btn.dataset.tab);
    });
  });

  document.addEventListener('click', (e) => {
    const hsLessonBtn = e.target.closest('[data-open-highschool-lesson]');
    if (hsLessonBtn) {
      sfx.tap();
      appContext.openHighschoolLesson(hsLessonBtn.dataset.openHighschoolLesson || null);
      return;
    }
    const lessonBtn = e.target.closest('[data-open-junior-lesson]');
    if (lessonBtn) {
      sfx.tap();
      appContext.openJuniorLesson(lessonBtn.dataset.openJuniorLesson || null);
      return;
    }
    const pill = e.target.closest('[data-junior-id]');
    if (pill) {
      sfx.tap();
      appContext.openJunior(pill.dataset.juniorId);
    }
  });

  const core = await initCoreData();
  const topSub = document.getElementById('top-subtitle');
  if (topSub && core?.catalog?.version) {
    topSub.textContent = `河南新高考 · v${core.catalog.version}`;
  }
  appContext.navigate('today');
}

bootstrap();
