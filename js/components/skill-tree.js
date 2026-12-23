/**
 * 95 分保分通关技能树（v1.10.0）：4 层前置依赖路线图（初中地基 → 高一筑基 → 高二提档 → 新高考真题收割）
 */

import { getGaokaoReal, getHighschoolLessons, getJuniorLessons } from '../data-loader.js';
import { escapeHtml } from '../math-render.js';
import { store } from '../store.js';
import { icon } from './icons.js';
import { sfx } from './sfx.js';

const TREE_TIERS = [
  {
    tier: '第 1 阶 · 初中地基',
    sub: '扫清高中卡壳的 3 个头号初中断层',
    nodes: [
      { id: 'n-jr-alg', title: '代数变形与变号', kind: 'junior', lessonIds: ['jl-abs-distance', 'jl-ineq-mirror', 'jl-mul-area', 'jl-cross-rect', 'jl-complete-sq'] },
      { id: 'n-jr-fn', title: '斜率、抛物线与幂', kind: 'junior', lessonIds: ['jl-line-stairs', 'jl-vieta-roots', 'jl-power-ladder', 'jl-delta-elevator'] },
      { id: 'n-jr-geo', title: '勾股三角与圆相似', kind: 'junior', lessonIds: ['jl-pythagoras-trig', 'jl-circle-angle', 'jl-similar-scale'] }
    ]
  },
  {
    tier: '第 2 阶 · 高一筑基（稳拿 35 分）',
    sub: '集合、不等式、函数、复数与向量送分盘',
    nodes: [
      { id: 'n-g1-set', title: '集合与二次不等式', kind: 'hs', lessonIds: ['hl-venn-ops', 'hl-quad-ineq', 'hl-am-gm-rect'] },
      { id: 'n-g1-fn', title: '奇偶、指对与三角', kind: 'hs', lessonIds: ['hl-parity-fold', 'hl-exp-log-mirror', 'hl-trig-quadrant'] },
      { id: 'n-g1-vec', title: '平面向量与复数', kind: 'hs', lessonIds: ['hl-vector-dot', 'hl-complex-plane'] }
    ]
  },
  {
    tier: '第 3 阶 · 高二提档（冲刺 85 分）',
    sub: '直线圆、数列、导数切线与正态分布',
    nodes: [
      { id: 'n-g2-geo', title: '直线与圆位置雷达', kind: 'hs', lessonIds: ['hl-line-circle'] },
      { id: 'n-g2-seq', title: '等差等比与导数切线', kind: 'hs', lessonIds: ['hl-seq-race', 'hl-deriv-tangent'] },
      { id: 'n-g2-prob', title: '正态分布与期望重心', kind: 'hs', lessonIds: ['hl-normal-bell', 'hl-expect-seesaw'] }
    ]
  },
  {
    tier: '第 4 阶 · 新高考Ⅰ卷保分收割（95–115 分）',
    sub: '2023–2025 官方原题通关 + 选填大题稳拿',
    nodes: [
      { id: 'n-g3-conic', title: '椭圆、双曲线与解三角形', kind: 'hs', lessonIds: ['hl-ellipse-rope', 'hl-hyperbola-asym', 'hl-tri-sine-cos'] },
      { id: 'n-g3-real25', title: '2025 新高考Ⅰ卷 10 题', kind: 'real', year: 2025 },
      { id: 'n-g3-real24', title: '2024 新高考Ⅰ卷 10 题', kind: 'real', year: 2024 },
      { id: 'n-g3-real23', title: '2023 新高考Ⅰ卷 10 题', kind: 'real', year: 2023 }
    ]
  }
];

function computeNodeProgress(node, state, realList) {
  if (node.kind === 'junior') {
    const done = node.lessonIds.filter((id) => state.juniorLessonsCleared?.[id]).length;
    const total = node.lessonIds.length;
    const nextId = node.lessonIds.find((id) => !state.juniorLessonsCleared?.[id]) || node.lessonIds[0];
    return { done, total, nextId };
  }
  if (node.kind === 'hs') {
    const done = node.lessonIds.filter((id) => state.highschoolLessonsCleared?.[id]).length;
    const total = node.lessonIds.length;
    const nextId = node.lessonIds.find((id) => !state.highschoolLessonsCleared?.[id]) || node.lessonIds[0];
    return { done, total, nextId };
  }
  const yearItems = realList.filter((r) => r.year === node.year);
  const done = yearItems.filter((r) => state.drillRecords[r.id]?.right && !state.drillRecords[r.id]?.wrongActive).length;
  const nextItem = yearItems.find((r) => !state.drillRecords[r.id]?.right || state.drillRecords[r.id]?.wrongActive) || yearItems[0];
  return { done, total: yearItems.length, nextId: nextItem?.id || null };
}

export function openSkillTreeModal({ ctx, onFinish } = {}) {
  const root = document.getElementById('challenge-modal-root');
  if (!root) return;

  const state = store.getState();
  const realList = getGaokaoReal();
  const totalLessons = getJuniorLessons().length + getHighschoolLessons().length;
  const doneLessons =
    Object.values(state.juniorLessonsCleared || {}).filter(Boolean).length +
    Object.values(state.highschoolLessonsCleared || {}).filter(Boolean).length;
  const doneReal = realList.filter((r) => state.drillRecords[r.id]?.right && !state.drillRecords[r.id]?.wrongActive).length;

  document.body.style.overflow = 'hidden';
  root.classList.remove('hidden');

  const close = () => {
    root.classList.add('hidden');
    root.innerHTML = '';
    document.body.style.overflow = '';
    if (typeof onFinish === 'function') onFinish();
  };

  root.innerHTML = `
    <div class="challenge-shell">
      <div class="challenge-top">
        <button type="button" class="close-btn" id="st-close" aria-label="关闭">${icon('x', 18)}</button>
        <div style="flex:1;min-width:0;">
          <span class="badge badge-primary">${icon('map', 13)} 95 分保分通关技能树</span>
        </div>
        <span class="section-hint num">微课 ${doneLessons}/${totalLessons} · 真题 ${doneReal}/${realList.length}</span>
      </div>
      <div class="challenge-body">
        <div class="skill-tree-wrap">
          ${TREE_TIERS.map((tier, tIdx) => {
            const nodesHtml = tier.nodes
              .map((n) => {
                const { done, total, nextId } = computeNodeProgress(n, state, realList);
                const status = done >= total && total > 0 ? 'cleared' : done > 0 ? 'active' : 'todo';
                return `
                  <button type="button" class="st-node st-${status}" data-st-kind="${n.kind}" data-st-next="${escapeHtml(nextId || '')}">
                    <span class="st-dot">${status === 'cleared' ? icon('check', 14) : icon(n.kind === 'real' ? 'trophy' : 'sparkles', 14)}</span>
                    <div class="st-node-body">
                      <div class="st-node-title">${escapeHtml(n.title)}</div>
                      <div class="st-node-sub num">${done}/${total} ${status === 'cleared' ? '已通关' : '点击继续 ›'}</div>
                    </div>
                  </button>`;
              })
              .join('');
            return `
              <div class="st-tier card">
                <div class="section-head" style="margin-bottom:6px;">
                  <h3 class="section-title" style="font-size:15px;">${escapeHtml(tier.tier)}</h3>
                </div>
                <p class="section-hint" style="margin:0 0 10px;">${escapeHtml(tier.sub)}</p>
                <div class="st-node-grid">${nodesHtml}</div>
              </div>
              ${tIdx < TREE_TIERS.length - 1 ? '<div class="st-connector" aria-hidden="true"><svg width="20" height="22" viewBox="0 0 20 22"><line x1="10" y1="0" x2="10" y2="16" stroke="currentColor" stroke-width="2" stroke-dasharray="3 3"/><polyline points="5 12 10 18 15 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></div>' : ''}
            `;
          }).join('')}
        </div>
      </div>
    </div>
  `;

  root.querySelector('#st-close')?.addEventListener('click', () => { sfx.tap(); close(); });
  root.querySelectorAll('[data-st-kind]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.tap();
      const { stKind, stNext } = btn.dataset;
      close();
      if (stKind === 'junior') ctx?.openJuniorLesson(stNext);
      else if (stKind === 'hs') ctx?.openHighschoolLesson(stNext);
      else if (stKind === 'real') ctx?.navigate('problems', { gradeId: 'g3', track: 'real', realId: stNext });
    });
  });
}
