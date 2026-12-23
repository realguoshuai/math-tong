/**
 * 数学通 v1.3.0 PWA 应用入口：路由调度、主题/音效切换、初中急救、初中数形互动微课与全屏趣味挑战调度
 */

import { openDailyChallenge, openTrapBlitz } from './components/challenge-modal.js';
import { openDiagnosticModal } from './components/diagnostic-modal.js';
import { icon } from './components/icons.js';
import { closeJuniorDrawer, initJuniorDrawer, openJuniorDrawer } from './components/junior-drawer.js';
import { openHighschoolLesson, openJuniorLesson } from './components/micro-lesson-modal.js';
import { renderPwaGuide } from './components/pwa-guide.js';
import { openScratchpad } from './components/scratchpad.js';
import { sfx } from './components/sfx.js';
import { openSkillTreeModal } from './components/skill-tree.js';
import { openSprintModal } from './components/sprint-modal.js';
import { openVariantModal } from './components/variant-gen.js';
import { initCoreData } from './data-loader.js';
import { store } from './store.js';
import { renderFormulasView } from './views/formulas.js';
import { renderProblemsView } from './views/problems.js';
import { renderProfileView } from './views/profile.js';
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

const VIEWS = {
  today: renderTodayView,
  formulas: renderFormulasView,
  problems: renderProblemsView,
  profile: renderProfileView
};

const appContext = {
  navigate(tab, params = {}) {
    if (!VIEWS[tab]) return;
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
  openJunior(juniorId = null) {
    openJuniorDrawer(juniorId);
  },
  openJuniorLesson(lessonId = null) {
    closeJuniorDrawer();
    openJuniorLesson({
      lessonId,
      onFinish: () => renderCurrent()
    });
  },
  openHighschoolLesson(lessonId = null) {
    closeJuniorDrawer();
    openHighschoolLesson({
      lessonId,
      onFinish: () => renderCurrent()
    });
  },
  openDailyChallenge(gradeId) {
    openDailyChallenge({
      gradeId: gradeId || store.getState().activeGrade || 'g1',
      onFinish: () => renderCurrent()
    });
  },
  openTrapBlitz(gradeId) {
    openTrapBlitz({
      gradeId: gradeId || store.getState().activeGrade || 'g1',
      onFinish: () => renderCurrent()
    });
  },
  openScratchpad(clearOld = false) {
    openScratchpad(clearOld);
  },
  openDiagnostic(viewReportOnly = false) {
    openDiagnosticModal({
      ctx: appContext,
      viewReportOnly,
      onFinish: () => renderCurrent()
    });
  },
  openSprint() {
    openSprintModal({
      ctx: appContext,
      onFinish: () => renderCurrent()
    });
  },
  openSkillTree() {
    openSkillTreeModal({
      ctx: appContext,
      onFinish: () => renderCurrent()
    });
  },
  openVariant(opts = {}) {
    openVariantModal({
      ...opts,
      onFinish: () => renderCurrent()
    });
  },
  toast: showToast
};

async function renderCurrent(params = {}) {
  const renderer = VIEWS[currentTab] || renderTodayView;
  try {
    await renderer(viewRoot, appContext, params);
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
  initJuniorDrawer();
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
    openJuniorDrawer(null);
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
      openJuniorDrawer(pill.dataset.juniorId);
    }
  });

  await initCoreData();
  appContext.navigate('today');
}

bootstrap();
