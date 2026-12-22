/**
 * iOS Safari “添加到主屏幕” 轻量引导条
 */

import { store } from '../store.js';

function isIosSafariNotStandalone() {
  const ua = navigator.userAgent;
  const isIos = /iP(hone|ad|od)/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  return isIos && !isStandalone;
}

export function renderPwaGuide() {
  const slot = document.getElementById('pwa-guide-slot');
  if (!slot) return;

  if (store.getState().pwaGuideDismissed || !isIosSafariNotStandalone()) {
    slot.innerHTML = '';
    return;
  }

  slot.innerHTML = `
    <div class="pwa-banner" role="region" aria-label="添加到主屏幕提示">
      <div class="pwa-banner-text">
        <strong>把「数学通」装到桌面</strong>：点 Safari 底部 <strong>分享图标</strong> → 选择 <strong>“添加到主屏幕”</strong>，离线也能刷公式，学习记录更稳固。
      </div>
      <button type="button" class="btn btn-soft btn-sm" id="btn-dismiss-pwa">知道了</button>
    </div>
  `;

  slot.querySelector('#btn-dismiss-pwa')?.addEventListener('click', () => {
    store.dismissPwaGuide();
    slot.innerHTML = '';
  });
}
