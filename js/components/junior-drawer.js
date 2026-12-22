/**
 * 全局「初中公式急救抽屉」组件
 * 支持单卡 15 秒精准急救，也支持浏览全部 12 张初中地基卡。
 */

import { getJuniorById, getJuniorList } from '../data-loader.js';
import { escapeHtml, renderDisplayMath, renderRichText } from '../math-render.js';

const backdrop = document.getElementById('junior-drawer-backdrop');
const titleEl = document.getElementById('drawer-title');
const bodyEl = document.getElementById('drawer-body');
const closeBtn = document.getElementById('btn-drawer-close');

function renderJuniorCardHtml(card) {
  return `
    <article class="card">
      <div class="section-head">
        <h3 class="section-title">${escapeHtml(card.title)}</h3>
        <span class="badge badge-junior">${escapeHtml(card.tag)}</span>
      </div>
      ${renderDisplayMath(card.formula)}
      <div class="info-box">
        <div class="info-box-title">一句话记死</div>
        <div>${renderRichText(card.plainRule)}</div>
      </div>
      <div class="info-box">
        <div class="info-box-title">10 秒小例子</div>
        <div>${renderRichText(card.microExample)}</div>
      </div>
      <div class="info-box pitfall">
        <div class="info-box-title">防踩坑提醒</div>
        <div>${renderRichText(card.pitfall)}</div>
      </div>
    </article>
  `;
}

export function openJuniorDrawer(juniorId = null) {
  const list = getJuniorList();
  if (juniorId) {
    const card = getJuniorById(juniorId);
    if (card) {
      titleEl.textContent = `初中急救：${card.title}`;
      bodyEl.innerHTML = `
        ${renderJuniorCardHtml(card)}
        <button type="button" class="btn btn-outline btn-block" id="btn-show-all-junior">
          查看全部 ${list.length} 张初中急救卡
        </button>
      `;
      bodyEl.querySelector('#btn-show-all-junior')?.addEventListener('click', () => {
        openJuniorDrawer(null);
      });
    } else {
      openJuniorDrawer(null);
      return;
    }
  } else {
    titleEl.textContent = `初中公式急救箱（共 ${list.length} 张）`;
    bodyEl.innerHTML = `
      <p class="section-hint mb-0">做高中题卡壳时随时翻看，补齐地基不丢人，看懂立刻回去继续做题。</p>
      ${list.map(renderJuniorCardHtml).join('')}
    `;
  }

  bodyEl.scrollTop = 0;
  backdrop.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

export function closeJuniorDrawer() {
  backdrop.classList.add('hidden');
  document.body.style.overflow = '';
}

export function initJuniorDrawer() {
  closeBtn.addEventListener('click', closeJuniorDrawer);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeJuniorDrawer();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !backdrop.classList.contains('hidden')) {
      closeJuniorDrawer();
    }
  });
}

export function renderJuniorPills(juniorIds = []) {
  if (!juniorIds || juniorIds.length === 0) return '';
  const items = juniorIds.map(getJuniorById).filter(Boolean);
  if (items.length === 0) return '';
  return `
    <div class="junior-pills">
      ${items
        .map(
          (item) =>
            `<button type="button" class="junior-pill" data-junior-id="${escapeHtml(item.id)}">⚡ 初中急救：${escapeHtml(item.title)}</button>`
        )
        .join('')}
    </div>
  `;
}
