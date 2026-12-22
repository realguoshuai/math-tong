/**
 * 数学通 PWA 应用入口：路由调度、主题切换、初中急救全局代理与 Service Worker 注册
 */

import { initJuniorDrawer, openJuniorDrawer } from './components/junior-drawer.js';
import { renderPwaGuide } from './components/pwa-guide.js';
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
  themeIcon.textContent = isDark ? '☀' : '☾';
  metaThemeColor?.setAttribute('content', isDark ? '#111619' : '#156158');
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
  openJunior(juniorId = null) {
    openJuniorDrawer(juniorId);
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
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // 本地开发或受限环境静默跳过
      });
    });
  }
}

async function bootstrap() {
  applyTheme(store.getState().theme);
  initJuniorDrawer();
  renderPwaGuide();
  registerServiceWorker();

  themeBtn.addEventListener('click', () => {
    const next = store.getState().theme === 'dark' ? 'light' : 'dark';
    store.setTheme(next);
    applyTheme(next);
  });

  juniorQuickBtn.addEventListener('click', () => openJuniorDrawer(null));

  navItems.forEach((btn) => {
    btn.addEventListener('click', () => appContext.navigate(btn.dataset.tab));
  });

  // 全局委托：任意页面的「初中急救胶囊」按钮点击统一弹出急救抽屉
  document.addEventListener('click', (e) => {
    const pill = e.target.closest('[data-junior-id]');
    if (pill) {
      openJuniorDrawer(pill.dataset.juniorId);
    }
  });

  await initCoreData();
  appContext.navigate('today');
}

bootstrap();
