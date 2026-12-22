/**
 * 全局「初中公式急救抽屉」组件（v3.0.0：统一 SVG 图标与清爽详情排版）
 */

import { getJuniorById, getJuniorList } from '../data-loader.js';
import { escapeHtml, renderDisplayMath, renderRichText } from '../math-render.js';
import { icon } from './icons.js';

const backdrop = document.getElementById('junior-drawer-backdrop');
const titleEl = document.getElementById('drawer-title');
const bodyEl = document.getElementById('junior-drawer-body');
const closeBtn = document.getElementById('btn-close-drawer');

function renderJuniorCardHtml(card) {
  return `
    <article class="card">
      <div class="section-head">
        <h3 class="section-title">${escapeHtml(card.title)}</h3>
        <span class="badge badge-junior">${escapeHtml(card.tag)}</span>
      </div>
      ${renderDisplayMath(card.formula)}
      <div class="detail-stack">
        <div class="detail-item">
          <div class="info-box-title">一句话记死</div>
          <div>${renderRichText(card.plainRule)}</div>
        </div>
        <div class="detail-item">
          <div class="info-box-title">10 秒小例子</div>
          <div>${renderRichText(card.microExample)}</div>
        </div>
        <div class="detail-item pitfall">
          <div class="info-box-title" style="color:var(--err-text);">防踩坑提醒</div>
          <div>${renderRichText(card.pitfall)}</div>
        </div>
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
        <button type="button" class="btn btn-soft btn-block" id="btn-show-all-junior">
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
  closeBtn?.addEventListener('click', closeJuniorDrawer);
  backdrop?.addEventListener('click', (e) => {
    if (e.target === backdrop) closeJuniorDrawer();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && backdrop && !backdrop.classList.contains('hidden')) {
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
            `<button type="button" class="junior-pill" data-junior-id="${escapeHtml(item.id)}">${icon('bolt', 13)} 初中急救：${escapeHtml(item.title)}</button>`
        )
        .join('')}
    </div>
  `;
}
